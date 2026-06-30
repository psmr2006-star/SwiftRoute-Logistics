const bcrypt = require('bcryptjs')
const prisma = require('../config/db')
const redis = require('../config/redis')

async function getAllOrders(req, res, next) {
  try {
    const { status } = req.query
    const VALID_STATUSES = ['PENDING','ASSIGNED','PICKED_UP','IN_TRANSIT','DELIVERED','CANCELLED']
    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, error: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}` })
    }
    const orders = await prisma.order.findMany({
      where: status ? { status } : {},
      include: {
        customer: { select: { name: true, email: true } },
        agent: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    res.json({ success: true, data: orders })
  } catch (err) {
    next(err)
  }
}

async function assignAgent(req, res, next) {
  try {
    const { agentId } = req.body

    // Validate agentId present
    if (!agentId) return res.status(400).json({ success: false, error: 'agentId is required' })

    // Validate order is in PENDING state (can't re-assign active orders)
    const targetOrder = await prisma.order.findUnique({ where: { id: req.params.id }, select: { status: true } })
    if (!targetOrder) return res.status(404).json({ success: false, error: 'Order not found' })
    if (targetOrder.status !== 'PENDING') {
      return res.status(409).json({ success: false, error: `Cannot assign agent to an order with status: ${targetOrder.status}` })
    }

    // Validate assignee is actually an AGENT role user
    const agentUser = await prisma.user.findUnique({ where: { id: agentId }, select: { role: true } })
    if (!agentUser || agentUser.role !== 'AGENT') {
      return res.status(400).json({ success: false, error: 'Provided ID does not belong to an agent' })
    }

    // Block if agent has an active bundle in progress
    const activeBundle = await prisma.order.findFirst({
      where: { agentId, bundleId: { not: null }, status: { in: ['PICKED_UP', 'IN_TRANSIT'] } },
    })
    if (activeBundle) {
      return res.status(409).json({
        success: false,
        error: 'Agent has an active bundle in progress. Bundle must be fully delivered before new assignments.',
      })
    }

    // Model B: max 5 concurrent ASSIGNED orders waiting to be bundled
    const MAX_CONCURRENT = 5
    const activeCount = await prisma.order.count({
      where: { agentId, status: { in: ['ASSIGNED'] } },
    })
    if (activeCount >= MAX_CONCURRENT) {
      return res.status(409).json({
        success: false,
        error: `Agent has ${activeCount} orders waiting to be bundled (max ${MAX_CONCURRENT}).`,
      })
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000))
    const order = await prisma.order.update({
      where: { id: req.params.id },
      data: { agentId, status: 'ASSIGNED', assignedAt: new Date(), deliveryOtp: otp },
    })

    // Strip OTP from response — customer will see it via getOrder
    const { deliveryOtp, ...orderWithoutOtp } = order
    res.json({ success: true, data: orderWithoutOtp })
  } catch (err) {
    next(err)
  }
}

async function getAllAgents(req, res, next) {
  try {
    const agents = await prisma.user.findMany({
      where: { role: 'AGENT' },
      select: { id: true, name: true, email: true, phone: true },
    })
    const agentsWithLocation = await Promise.all(
      agents.map(async (agent) => {
        const raw = await redis.hgetall(`agent:location:${agent.id}`)
        const location = raw && raw.lat ? { lat: parseFloat(raw.lat), lng: parseFloat(raw.lng) } : null
        return { ...agent, location }
      })
    )
    res.json({ success: true, data: agentsWithLocation })
  } catch (err) {
    next(err)
  }
}

async function createAgent(req, res, next) {
  try {
    const { name, email, password, phone } = req.body
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, error: 'name, email, and password are required' })
    }
    if (password.trim().length < 4) {
      return res.status(400).json({ success: false, error: 'Password must be at least 4 characters' })
    }
    const passwordHash = await bcrypt.hash(password, 10)
    const agent = await prisma.user.create({
      data: { name, email, passwordHash, phone, role: 'AGENT' },
      select: { id: true, name: true, email: true, phone: true, role: true },
    })
    res.status(201).json({ success: true, data: agent })
  } catch (err) {
    next(err)
  }
}

async function getAnalytics(req, res, next) {
  try {
    const [orders, agents] = await Promise.all([
      prisma.order.findMany({
        select: { status: true, region: true, createdAt: true, agentId: true, deliveredAt: true, assignedAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.user.findMany({ where: { role: 'AGENT' }, select: { id: true, name: true } }),
    ])

    // Orders per day (last 30 days)
    const today = new Date()
    const ordersPerDay = []
    for (let i = 29; i >= 0; i--) {
      const date = new Date(today)
      date.setDate(date.getDate() - i)
      const dateStr = date.toISOString().slice(0, 10)
      const count = orders.filter(o => o.createdAt.toISOString().slice(0, 10) === dateStr).length
      const delivered = orders.filter(o => o.createdAt.toISOString().slice(0, 10) === dateStr && o.status === 'DELIVERED').length
      const cancelled = orders.filter(o => o.createdAt.toISOString().slice(0, 10) === dateStr && o.status === 'CANCELLED').length
      ordersPerDay.push({ date: dateStr, total: count, delivered, cancelled })
    }

    // Orders per region
    const regionMap = {}
    orders.forEach(o => {
      const r = o.region || 'Unknown'
      if (!regionMap[r]) regionMap[r] = { total: 0, delivered: 0, cancelled: 0 }
      regionMap[r].total++
      if (o.status === 'DELIVERED') regionMap[r].delivered++
      if (o.status === 'CANCELLED') regionMap[r].cancelled++
    })
    const ordersPerRegion = Object.entries(regionMap)
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.total - a.total)

    // Agent performance
    const agentPerf = agents.map(agent => {
      const agentOrders = orders.filter(o => o.agentId === agent.id)
      const delivered = agentOrders.filter(o => o.status === 'DELIVERED').length
      const cancelled = agentOrders.filter(o => o.status === 'CANCELLED').length
      return { id: agent.id, name: agent.name, total: agentOrders.length, delivered, cancelled }
    }).sort((a, b) => b.delivered - a.delivered)

    // Status summary
    const statusSummary = {}
    orders.forEach(o => { statusSummary[o.status] = (statusSummary[o.status] || 0) + 1 })

    res.json({ success: true, data: { ordersPerDay, ordersPerRegion, agentPerf, statusSummary, totalOrders: orders.length } })
  } catch (err) {
    next(err)
  }
}

async function getAgentDetail(req, res, next) {
  try {
    const { id } = req.params

    const agent = await prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true },
    })
    if (!agent || agent.role !== 'AGENT') return res.status(404).json({ success: false, error: 'Agent not found' })

    // Active order with full customer + order details
    const activeOrder = await prisma.order.findFirst({
      where: { agentId: id, status: { in: ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'] } },
      include: { customer: { select: { name: true, email: true, phone: true } } },
    })

    // Last 30 days orders
    const since = new Date()
    since.setDate(since.getDate() - 30)
    const history = await prisma.order.findMany({
      where: { agentId: id, createdAt: { gte: since } },
      include: { customer: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    })

    // Stats
    const allOrders = await prisma.order.findMany({ where: { agentId: id }, select: { status: true, pickupLat: true, pickupLng: true, dropLat: true, dropLng: true, createdAt: true } })
    const delivered = allOrders.filter(o => o.status === 'DELIVERED')
    const cancelled = allOrders.filter(o => o.status === 'CANCELLED')

    // Haversine distance sum
    function dist(lat1, lng1, lat2, lng2) {
      const R = 6371, dL = (lat2-lat1)*Math.PI/180, dG = (lng2-lng1)*Math.PI/180
      const a = Math.sin(dL/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dG/2)**2
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
    }
    const totalKm = Math.round(delivered.reduce((sum, o) => sum + dist(o.pickupLat, o.pickupLng, o.dropLat, o.dropLng), 0))

    // Orders per day (last 30 days)
    const ordersPerDay = []
    for (let i = 29; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i)
      const dateStr = d.toISOString().slice(0, 10)
      const dayOrders = allOrders.filter(o => o.createdAt.toISOString().slice(0, 10) === dateStr)
      const dayKm = Math.round(dayOrders.filter(o => o.status === 'DELIVERED').reduce((s, o) => s + dist(o.pickupLat, o.pickupLng, o.dropLat, o.dropLng), 0))
      ordersPerDay.push({ date: dateStr, total: dayOrders.length, delivered: dayOrders.filter(o => o.status === 'DELIVERED').length, km: dayKm })
    }

    res.json({
      success: true,
      data: {
        agent,
        activeOrder,
        history,
        stats: { total: allOrders.length, delivered: delivered.length, cancelled: cancelled.length, totalKm, successRate: allOrders.length > 0 ? Math.round(delivered.length / allOrders.length * 100) : 0 },
        ordersPerDay,
      },
    })
  } catch (err) { next(err) }
}

const VALID_STATUSES = ['PENDING','ASSIGNED','PICKED_UP','IN_TRANSIT','DELIVERED','CANCELLED']

// Admin can force-set any order to any valid status (override the normal state machine)
async function updateOrderStatus(req, res, next) {
  try {
    const { status, cancelReason } = req.body
    if (!status || !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, error: `status must be one of: ${VALID_STATUSES.join(', ')}` })
    }

    const now = new Date()
    const data = {
      status,
      ...(status === 'CANCELLED' ? { cancelledAt: now, cancelReason: cancelReason || 'Cancelled by admin' } : {}),
      ...(status === 'DELIVERED' ? { deliveredAt: now, otpVerified: true } : {}),
      ...(status === 'PICKED_UP' ? { pickedUpAt: now } : {}),
      ...(status === 'IN_TRANSIT' ? { inTransitAt: now } : {}),
    }

    const order = await prisma.order.update({
      where: { id: req.params.id },
      data,
    })
    res.json({ success: true, data: order })
  } catch (err) { next(err) }
}

module.exports = { getAllOrders, assignAgent, getAllAgents, createAgent, getAnalytics, getAgentDetail, updateOrderStatus }

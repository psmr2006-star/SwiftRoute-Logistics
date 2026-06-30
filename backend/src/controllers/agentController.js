const prisma = require('../config/db')
const { applyTransition } = require('../services/orderStateMachine')
const { v4: uuidv4 } = require('uuid')
const https = require('https')

function osrmFetch(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'SwiftRoute/1.0' } }, res => {
      let data = ''
      res.on('data', c => data += c)
      res.on('end', () => { try { resolve(JSON.parse(data)) } catch(e) { reject(e) } })
    }).on('error', reject)
  })
}

// Strip OTP from order before sending to agent — agent must get it verbally from customer
function stripOtp(order) {
  if (!order) return order
  const { deliveryOtp, ...rest } = order
  return rest
}

async function getAssignedOrders(req, res, next) {
  try {
    const orders = await prisma.order.findMany({
      where: {
        agentId: req.user.userId,
        status: { notIn: ['DELIVERED', 'CANCELLED'] },
      },
      orderBy: { assignedAt: 'asc' },
    })
    res.json({ success: true, data: orders.map(stripOtp) })
  } catch (err) {
    next(err)
  }
}

async function updateOrderStatus(req, res, next) {
  try {
    const { status } = req.body
    const order = await prisma.order.findUnique({ where: { id: req.params.id } })
    if (!order) return res.status(404).json({ success: false, error: 'Order not found' })
    if (order.agentId !== req.user.userId) return res.status(403).json({ success: false, error: 'Not your order' })

    applyTransition(order.status, status) // throws if invalid

    if (status === 'DELIVERED') {
      const { otp } = req.body
      if (!otp) return res.status(400).json({ success: false, error: 'OTP required for delivery confirmation' })
      if (order.deliveryOtp !== String(otp).trim()) return res.status(400).json({ success: false, error: 'Invalid OTP. Please check with the customer.' })
    }

    const now = new Date()
    const updated = await prisma.order.update({
      where: { id: req.params.id },
      data: {
        status,
        pickedUpAt:  status === 'PICKED_UP'  ? now : undefined,
        inTransitAt: status === 'IN_TRANSIT' ? now : undefined,
        deliveredAt: status === 'DELIVERED'  ? now : undefined,
        cancelledAt: status === 'CANCELLED'  ? now : undefined,
        otpVerified: status === 'DELIVERED'  ? true : undefined,
      },
    })
    res.json({ success: true, data: updated })
  } catch (err) {
    if (err.message && err.message.startsWith('Invalid transition')) {
      return res.status(400).json({ success: false, error: err.message })
    }
    next(err)
  }
}

async function getDashboard(req, res, next) {
  try {
    const agentId = req.user.userId

    const since = new Date()
    since.setDate(since.getDate() - 30)

    const allOrders = await prisma.order.findMany({
      where: { agentId, createdAt: { gte: since } },
      include: { customer: { select: { name: true, phone: true } } },
      orderBy: { createdAt: 'desc' },
    })

    const delivered = allOrders.filter(o => o.status === 'DELIVERED')
    const cancelled = allOrders.filter(o => o.status === 'CANCELLED')

    function dist(lat1, lng1, lat2, lng2) {
      const R = 6371, dL = (lat2-lat1)*Math.PI/180, dG = (lng2-lng1)*Math.PI/180
      const a = Math.sin(dL/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dG/2)**2
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
    }
    const totalKm = Math.round(delivered.reduce((sum, o) => sum + dist(o.pickupLat, o.pickupLng, o.dropLat, o.dropLng), 0))

    const ordersPerDay = []
    for (let i = 29; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i)
      const dateStr = d.toISOString().slice(0, 10)
      const day = allOrders.filter(o => o.createdAt.toISOString().slice(0, 10) === dateStr)
      const dayKm = Math.round(day.filter(o => o.status === 'DELIVERED').reduce((s, o) => s + dist(o.pickupLat, o.pickupLng, o.dropLat, o.dropLng), 0))
      ordersPerDay.push({ date: dateStr, delivered: day.filter(o => o.status === 'DELIVERED').length, km: dayKm })
    }

    const activeOrder = await prisma.order.findFirst({
      where: { agentId, status: { in: ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'] } },
      include: { customer: { select: { name: true, phone: true } } },
    })

    res.json({
      success: true,
      data: {
        stats: { total: allOrders.length, delivered: delivered.length, cancelled: cancelled.length, totalKm, successRate: allOrders.length > 0 ? Math.round(delivered.length / allOrders.length * 100) : 0 },
        ordersPerDay,
        activeOrder: stripOtp(activeOrder),
        recentHistory: allOrders.slice(0, 50).map(stripOtp), // for route map
      },
    })
  } catch (err) { next(err) }
}

async function createBundle(req, res, next) {
  try {
    const { orderIds } = req.body
    const agentId = req.user.userId

    if (!Array.isArray(orderIds) || orderIds.length < 1) {
      return res.status(400).json({ success: false, error: 'Provide at least 1 order to bundle' })
    }

    // Check agent has no active bundle already
    const existingBundle = await prisma.order.findFirst({
      where: {
        agentId,
        bundleId: { not: null },
        status: { in: ['PICKED_UP', 'IN_TRANSIT'] },
      },
    })
    if (existingBundle) {
      return res.status(409).json({
        success: false,
        error: 'You have an active bundle in progress. Complete all deliveries before starting a new bundle.',
      })
    }

    // Validate all orders belong to this agent and are ASSIGNED
    const orders = await prisma.order.findMany({
      where: { id: { in: orderIds }, agentId, status: 'ASSIGNED' },
    })
    if (orders.length !== orderIds.length) {
      return res.status(400).json({
        success: false,
        error: 'One or more orders are invalid, not assigned to you, or not in ASSIGNED status',
      })
    }

    // Generate bundle ID
    const bundleId = uuidv4()
    const now = new Date()

    // Mark all as PICKED_UP with bundleId + sequence
    await Promise.all(orders.map((order, idx) =>
      prisma.order.update({
        where: { id: order.id },
        data: { status: 'PICKED_UP', pickedUpAt: now, bundleId, bundleSeq: idx + 1 },
      })
    ))

    // Build optimized route: all pickups first, then all drops
    const waypoints = [
      ...orders.map((o, i) => ({ type: 'pickup', lat: o.pickupLat, lng: o.pickupLng, label: o.pickupAddress, orderId: o.id, seq: i + 1 })),
      ...orders.map((o, i) => ({ type: 'drop',   lat: o.dropLat,   lng: o.dropLng,   label: o.dropAddress,  orderId: o.id, seq: i + 1 })),
    ]

    let route = waypoints.map(w => [w.lat, w.lng]) // fallback: straight lines
    try {
      const coordStr = waypoints.map(w => `${w.lng},${w.lat}`).join(';')
      const data = await osrmFetch(
        `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`
      )
      if (data.routes?.[0]) {
        route = data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng])
      }
    } catch { /* fallback */ }

    const updatedOrders = await prisma.order.findMany({
      where: { bundleId },
      include: { customer: { select: { name: true, phone: true } } },
      orderBy: { bundleSeq: 'asc' },
    })

    res.json({
      success: true,
      data: { bundleId, route, waypoints, orders: updatedOrders.map(stripOtp) },
    })
  } catch (err) { next(err) }
}

async function getActiveBundle(req, res, next) {
  try {
    const agentId = req.user.userId

    const activeOrder = await prisma.order.findFirst({
      where: { agentId, bundleId: { not: null }, status: { in: ['PICKED_UP', 'IN_TRANSIT'] } },
    })
    if (!activeOrder) return res.json({ success: true, data: null })

    const bundleOrders = await prisma.order.findMany({
      where: { bundleId: activeOrder.bundleId },
      include: { customer: { select: { name: true, phone: true } } },
      orderBy: { bundleSeq: 'asc' },
    })

    // Build route from all orders in bundle
    const activeOnes = bundleOrders.filter(o => ['PICKED_UP','IN_TRANSIT'].includes(o.status))
    const waypoints = [
      ...activeOnes.map(o => ({ type: 'pickup', lat: o.pickupLat, lng: o.pickupLng, label: o.pickupAddress, orderId: o.id, seq: o.bundleSeq })),
      ...activeOnes.map(o => ({ type: 'drop',   lat: o.dropLat,   lng: o.dropLng,   label: o.dropAddress,  orderId: o.id, seq: o.bundleSeq })),
    ]

    let route = waypoints.map(w => [w.lat, w.lng])
    try {
      if (waypoints.length >= 2) {
        const coordStr = waypoints.map(w => `${w.lng},${w.lat}`).join(';')
        const data = await osrmFetch(
          `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`
        )
        if (data.routes?.[0]) {
          route = data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng])
        }
      }
    } catch { /* fallback */ }

    res.json({
      success: true,
      data: {
        bundleId: activeOrder.bundleId,
        orders: bundleOrders.map(stripOtp),
        route,
        waypoints,
        total: bundleOrders.length,
        remaining: activeOnes.length,
        delivered: bundleOrders.filter(o => o.status === 'DELIVERED').length,
      },
    })
  } catch (err) { next(err) }
}

// Move ALL PICKED_UP orders in the active bundle → IN_TRANSIT (bundle-level transition)
async function markBundleInTransit(req, res, next) {
  try {
    const agentId = req.user.userId

    // Find active bundle (must have PICKED_UP orders)
    const sample = await prisma.order.findFirst({
      where: { agentId, bundleId: { not: null }, status: 'PICKED_UP' },
      select: { bundleId: true },
    })
    if (!sample) {
      return res.status(404).json({ success: false, error: 'No active bundle with PICKED_UP orders found' })
    }

    // Move ALL PICKED_UP orders in this bundle to IN_TRANSIT at once
    const now = new Date()
    await prisma.order.updateMany({
      where: { bundleId: sample.bundleId, status: 'PICKED_UP' },
      data: { status: 'IN_TRANSIT', inTransitAt: now },
    })

    // Return updated bundle state
    const bundleOrders = await prisma.order.findMany({
      where: { bundleId: sample.bundleId },
      include: { customer: { select: { name: true, phone: true } } },
      orderBy: { bundleSeq: 'asc' },
    })

    res.json({
      success: true,
      data: {
        bundleId: sample.bundleId,
        orders: bundleOrders.map(stripOtp),
        total: bundleOrders.length,
        remaining: bundleOrders.filter(o => o.status === 'IN_TRANSIT').length,
        delivered: bundleOrders.filter(o => o.status === 'DELIVERED').length,
      },
    })
  } catch (err) { next(err) }
}

module.exports = { getAssignedOrders, updateOrderStatus, getDashboard, createBundle, getActiveBundle, markBundleInTransit }

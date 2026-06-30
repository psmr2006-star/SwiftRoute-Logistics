const prisma = require('../config/db')
const redis = require('../config/redis')
const { getRegion, isServiceable } = require('../services/serviceableAreas')

async function createOrder(req, res, next) {
  try {
    const { pickupAddress, pickupLat, pickupLng, dropAddress, dropLat, dropLng, packageDescription, weightKg } = req.body

    // Validate required fields
    if (!pickupAddress || typeof pickupLat !== 'number' || typeof pickupLng !== 'number') {
      return res.status(400).json({ success: false, error: 'pickupAddress, pickupLat, and pickupLng are required' })
    }
    if (!dropAddress || typeof dropLat !== 'number' || typeof dropLng !== 'number') {
      return res.status(400).json({ success: false, error: 'dropAddress, dropLat, and dropLng are required' })
    }

    // Validate both pickup and drop are serviceable
    if (!isServiceable(pickupLat, pickupLng)) {
      return res.status(400).json({ success: false, error: 'Pickup location is outside our serviceable area (Delhi NCR only)' })
    }
    if (!isServiceable(dropLat, dropLng)) {
      return res.status(400).json({ success: false, error: 'Drop location is outside our serviceable area (Delhi NCR only)' })
    }
    const region = getRegion(pickupLat, pickupLng)

    const order = await prisma.order.create({
      data: {
        customerId: req.user.userId,
        pickupAddress, pickupLat, pickupLng,
        dropAddress, dropLat, dropLng,
        packageDescription, weightKg,
        region,
      },
    })
    res.status(201).json({ success: true, data: order })
  } catch (err) {
    next(err)
  }
}

async function getOrder(req, res, next) {
  try {
    // Agents get name + phone (need to contact customer at delivery), no email
    const isAgent = req.user.role === 'AGENT'
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        customer: { select: isAgent ? { name: true, phone: true } : { name: true, phone: true, email: true } },
        agent:    { select: { name: true, phone: true } },
      },
    })
    if (!order) return res.status(404).json({ success: false, error: 'Order not found' })

    // Only the customer who placed the order or an admin can view it
    const { role, userId } = req.user
    if (role === 'CUSTOMER' && order.customerId !== userId) {
      return res.status(403).json({ success: false, error: 'Not your order' })
    }
    if (role === 'AGENT' && order.agentId !== userId) {
      return res.status(403).json({ success: false, error: 'Not your order' })
    }

    // Only return live agent location for active orders
    const ACTIVE = ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT']
    let agentLocation = null
    if (order.agentId && ACTIVE.includes(order.status)) {
      const raw = await redis.hgetall(`agent:location:${order.agentId}`)
      if (raw && raw.lat) agentLocation = { lat: parseFloat(raw.lat), lng: parseFloat(raw.lng) }
    }

    // Never expose deliveryOtp to agents — only customer and admin see it
    const showOtp = role === 'CUSTOMER' || role === 'ADMIN'
    res.json({ success: true, data: { ...order, agentLocation, deliveryOtp: showOtp ? order.deliveryOtp : undefined } })
  } catch (err) {
    next(err)
  }
}

async function getMyOrders(req, res, next) {
  try {
    const orders = await prisma.order.findMany({
      where: { customerId: req.user.userId },
      orderBy: { createdAt: 'desc' },
      include: {
        agent: { select: { name: true, phone: true } },
      },
    })
    // Strip OTP — customer gets OTP via individual order fetch (getOrder), not the list
    const stripped = orders.map(({ deliveryOtp, ...o }) => o)
    res.json({ success: true, data: stripped })
  } catch (err) {
    next(err)
  }
}

// Statuses where agent has already started physical movement — no cancellation allowed
const NO_CANCEL_AFTER = ['PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED']

async function cancelOrder(req, res, next) {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      select: { id: true, customerId: true, status: true },
    })
    if (!order) return res.status(404).json({ success: false, error: 'Order not found' })
    if (order.customerId !== req.user.userId) {
      return res.status(403).json({ success: false, error: 'Not your order' })
    }
    if (NO_CANCEL_AFTER.includes(order.status)) {
      return res.status(409).json({
        success: false,
        error: order.status === 'DELIVERED'
          ? 'Order has already been delivered'
          : order.status === 'CANCELLED'
          ? 'Order is already cancelled'
          : 'Cannot cancel — agent is already out for delivery',
      })
    }

    const updated = await prisma.order.update({
      where: { id: req.params.id },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancelReason: 'Cancelled by customer',
      },
    })
    res.json({ success: true, data: updated })
  } catch (err) { next(err) }
}

const https = require('https')

function osrmFetch(url, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'SwiftRoute/1.0' } }, res => {
      let data = ''
      res.on('data', c => data += c)
      res.on('end', () => { try { resolve(JSON.parse(data)) } catch(e) { reject(e) } })
    })
    req.on('error', reject)
    // Abort if OSRM takes too long — prevents hanging Node event loop
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`OSRM timeout after ${timeoutMs}ms`))
    })
  })
}

async function getOrderRoute(req, res, next) {
  try {
    const { role, userId } = req.user

    // Fetch the order being tracked
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      select: { id: true, agentId: true, status: true, customerId: true,
                pickupLat: true, pickupLng: true, pickupAddress: true,
                dropLat: true, dropLng: true, dropAddress: true },
    })
    if (!order) return res.status(404).json({ success: false, error: 'Order not found' })

    // Ownership checks
    if (role === 'CUSTOMER' && order.customerId !== userId) {
      return res.status(403).json({ success: false, error: 'Not your order' })
    }
    if (role === 'AGENT' && order.agentId !== userId) {
      return res.status(403).json({ success: false, error: 'Not your order' })
    }

    const ACTIVE = ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT']

    // If no agent or order not active, return simple A→B route
    if (!order.agentId || !ACTIVE.includes(order.status)) {
      const coords = `${order.pickupLng},${order.pickupLat};${order.dropLng},${order.dropLat}`
      try {
        const data = await osrmFetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`)
        const route = data.routes?.[0]?.geometry?.coordinates?.map(([lng, lat]) => [lat, lng]) || []
        return res.json({ success: true, data: { route, waypoints: [], isMultiStop: false } })
      } catch {
        return res.json({ success: true, data: { route: [[order.pickupLat, order.pickupLng], [order.dropLat, order.dropLng]], waypoints: [], isMultiStop: false } })
      }
    }

    // Get agent's current position from Redis (needed for both customer and agent routes)
    const raw = await redis.hgetall(`agent:location:${order.agentId}`)
    const agentPos = raw?.lat ? [parseFloat(raw.lat), parseFloat(raw.lng)] : null

    // Signal the simulation to restart from step 0 when customer loads/refreshes tracking
    if (role === 'CUSTOMER' && order.agentId) {
      await redis.set(`simulation:reset:${order.agentId}`, '1', 'EX', 30)
    }

    // For customer: only show their personal route, not the full bundle
    if (role === 'CUSTOMER') {
      const personalWaypoints = []

      if (agentPos) {
        // Agent live position known — route from agent to destination
        personalWaypoints.push({ type: 'agent', lat: agentPos[0], lng: agentPos[1], label: 'Agent' })
        if (order.status === 'ASSIGNED') {
          // Package not yet collected — show agent → pickup → drop
          personalWaypoints.push({ type: 'pickup', lat: order.pickupLat, lng: order.pickupLng, label: order.pickupAddress, orderId: order.id })
        }
        // Always end at drop
        personalWaypoints.push({ type: 'drop', lat: order.dropLat, lng: order.dropLng, label: order.dropAddress, orderId: order.id })
      } else {
        // Agent position not in Redis (simulation not running) — show pickup → drop road route
        personalWaypoints.push({ type: 'pickup', lat: order.pickupLat, lng: order.pickupLng, label: order.pickupAddress, orderId: order.id })
        personalWaypoints.push({ type: 'drop',   lat: order.dropLat,   lng: order.dropLng,   label: order.dropAddress,  orderId: order.id })
      }

      // Always call OSRM — never return raw straight-line points
      const coordStr = personalWaypoints.map(w => `${w.lng},${w.lat}`).join(';')
      try {
        const data = await osrmFetch(`https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`)
        const route = data.routes?.[0]?.geometry?.coordinates?.map(([lng, lat]) => [lat, lng])
                      || personalWaypoints.map(w => [w.lat, w.lng])
        return res.json({ success: true, data: { route, waypoints: personalWaypoints, isMultiStop: false } })
      } catch {
        // OSRM failed — return raw points (frontend will retry OSRM from browser)
        return res.json({ success: true, data: { route: personalWaypoints.map(w => [w.lat, w.lng]), waypoints: personalWaypoints, isMultiStop: false } })
      }
    }

    // Fetch ALL active orders for this agent
    const allActiveOrders = await prisma.order.findMany({
      where: { agentId: order.agentId, status: { in: ACTIVE } },
      orderBy: { assignedAt: 'asc' },
      select: { id: true, status: true, pickupLat: true, pickupLng: true, dropLat: true, dropLng: true,
                pickupAddress: true, dropAddress: true },
    })

    // Build ordered waypoint list:
    // 1. Agent current position (if known)
    // 2. Pickups for ASSIGNED orders (package not yet collected)
    // 3. Drops for all PICKED_UP + IN_TRANSIT orders (already have package)
    // 4. Drops for ASSIGNED orders (will collect, then deliver)
    const assignedOrders   = allActiveOrders.filter(o => o.status === 'ASSIGNED')
    const inTransitOrders  = allActiveOrders.filter(o => ['PICKED_UP','IN_TRANSIT'].includes(o.status))

    const waypoints = []

    // Agent start
    if (agentPos) {
      waypoints.push({ type: 'agent', lat: agentPos[0], lng: agentPos[1], label: 'Agent' })
    }

    // Pickups for ASSIGNED orders first
    for (const o of assignedOrders) {
      waypoints.push({ type: 'pickup', lat: o.pickupLat, lng: o.pickupLng, label: o.pickupAddress, orderId: o.id })
    }

    // Drops for already-collected orders (deliver these while passing through)
    for (const o of inTransitOrders) {
      waypoints.push({ type: 'drop', lat: o.dropLat, lng: o.dropLng, label: o.dropAddress, orderId: o.id })
    }

    // Drops for assigned orders (deliver after pickup)
    for (const o of assignedOrders) {
      waypoints.push({ type: 'drop', lat: o.dropLat, lng: o.dropLng, label: o.dropAddress, orderId: o.id })
    }

    // Need at least 2 waypoints for OSRM
    if (waypoints.length < 2) {
      return res.json({ success: true, data: {
        route: [[order.pickupLat, order.pickupLng], [order.dropLat, order.dropLng]],
        waypoints, isMultiStop: false
      }})
    }

    // Call OSRM with all waypoints
    const coordStr = waypoints.map(w => `${w.lng},${w.lat}`).join(';')
    const isMultiStop = allActiveOrders.length > 1

    try {
      const data = await osrmFetch(
        `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`
      )
      const route = data.routes?.[0]?.geometry?.coordinates?.map(([lng, lat]) => [lat, lng]) || []
      return res.json({ success: true, data: { route, waypoints, isMultiStop } })
    } catch {
      // Fallback: straight lines between waypoints
      const route = waypoints.map(w => [w.lat, w.lng])
      return res.json({ success: true, data: { route, waypoints, isMultiStop } })
    }
  } catch (err) { next(err) }
}

module.exports = { createOrder, getOrder, getMyOrders, getOrderRoute, cancelOrder }

const jwt = require('jsonwebtoken')
const { setAgentLocation, logLocation } = require('../services/locationService')
const prisma = require('../config/db')

const ACTIVE_STATUSES = ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT']

function registerSocketHandlers(io) {
  // ── Auth middleware ───────────────────────────────────────────────────────
  io.use((socket, next) => {
    const token = socket.handshake.auth.token
    if (!token) return next(new Error('No token'))
    try {
      socket.user = jwt.verify(token, process.env.JWT_SECRET)
      next()
    } catch {
      next(new Error('Invalid token'))
    }
  })

  io.on('connection', (socket) => {
    // Admin joins room to receive all agent movements
    if (socket.user.role === 'ADMIN') {
      socket.join('admin')
    }

    // Customer/admin joins a specific order room to receive live updates
    socket.on('join:order', ({ orderId }) => {
      if (!orderId) return
      socket.join(`order:${orderId}`)
    })

    // ── Agent location update (Model B: bundled deliveries) ───────────────
    //
    // Client sends ONLY coordinates — no orderId.
    // Server is the single source of truth: it looks up ALL active orders
    // for this agent and broadcasts to all their rooms simultaneously.
    // This prevents any client-side manipulation of which orders get updates.
    //
    socket.on('agent:location', async ({ lat, lng }) => {
      try {
        // Only agents can emit location
        if (socket.user.role !== 'AGENT') return

        // Validate coordinates
        if (typeof lat !== 'number' || typeof lng !== 'number') return
        if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return

        // ── Server fetches ALL active orders for this agent ───────────────
        // Client never specifies which orders receive the update — server decides
        const activeOrders = await prisma.order.findMany({
          where: {
            agentId: socket.user.userId,
            status: { in: ACTIVE_STATUSES },
          },
          select: { id: true },
        })

        // If agent has no active orders, ignore the location ping
        if (!activeOrders.length) return

        // ── Write to Redis ────────────────────────────────────────────────
        await setAgentLocation(socket.user.userId, lat, lng)

        const ts = Date.now()

        // ── Fan out to ALL active order rooms simultaneously ───────────────
        for (const order of activeOrders) {
          io.to(`order:${order.id}`).emit('location:update', { lat, lng, ts })
          // Log each order's location (fire-and-forget)
          logLocation(order.id, socket.user.userId, lat, lng).catch(() => {})
        }

        // ── Broadcast to admin dashboard ──────────────────────────────────
        io.to('admin').emit('agent:moved', {
          agentId: socket.user.userId,
          lat,
          lng,
          ts,
        })

      } catch {
        // Never crash the socket server on bad input
      }
    })

    socket.on('disconnect', () => {})
  })
}

module.exports = registerSocketHandlers

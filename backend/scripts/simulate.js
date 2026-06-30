require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') })
const { PrismaClient } = require('@prisma/client')
const { io }  = require('socket.io-client')
const jwt     = require('jsonwebtoken')
const Redis   = require('ioredis')
const https   = require('https')

const prisma  = new PrismaClient()
const redis   = new Redis(process.env.REDIS_URL || 'redis://localhost:6379')
const SECRET  = process.env.JWT_SECRET || 'change_me_in_production'
const SOCKET  = 'http://localhost:5000'

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'SwiftRoute/1.0' } }, res => {
      let data = ''
      res.on('data', c => data += c)
      res.on('end', () => { try { resolve(JSON.parse(data)) } catch(e) { reject(e) } })
    }).on('error', reject)
  })
}

async function getRoute(fromLat, fromLng, toLat, toLng) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`
    const data = await get(url)
    if (data.routes?.[0]) {
      return data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng])
    }
  } catch (e) {
    console.log('  OSRM fetch failed, using straight line:', e.message)
  }
  // Straight-line fallback with 20 interpolated points
  return Array.from({ length: 20 }, (_, i) => [
    fromLat + (toLat - fromLat) * (i / 19),
    fromLng + (toLng - fromLng) * (i / 19),
  ])
}

async function simulate() {
  // Fetch all agents
  const agents = await prisma.user.findMany({
    where: { role: 'AGENT' },
    select: { id: true, name: true },
  })

  if (!agents.length) { console.log('No agents found.'); process.exit(1) }

  console.log('\n🔍 Checking active orders for each agent...\n')

  // For each agent, find their ONE active order and build a route from it
  const agentJobs = []
  for (const agent of agents) {
    const order = await prisma.order.findFirst({
      where: {
        agentId: agent.id,
        status: { in: ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'] },
      },
    })

    if (!order) {
      console.log(`  ⏸  ${agent.name} — no active order, skipping`)
      continue
    }

    console.log(`  📦 ${agent.name} — Order #${order.id.slice(0, 8)}`)
    console.log(`     From: ${order.pickupAddress}`)
    console.log(`     To:   ${order.dropAddress}`)
    process.stdout.write(`     Fetching route...`)
    const route = await getRoute(order.pickupLat, order.pickupLng, order.dropLat, order.dropLng)
    console.log(` ${route.length} waypoints`)

    agentJobs.push({ agent, order, route, step: 0 })
  }

  if (!agentJobs.length) {
    console.log('\n⚠️  No agents have active orders. Assign orders to agents first.\n')
    await prisma.$disconnect()
    redis.disconnect()
    return
  }

  console.log(`\n🚀 Simulating ${agentJobs.length} agent(s)`)
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
  console.log('  Open http://localhost:3000 to watch live')
  console.log('  Ctrl+C to stop\n')

  // Connect each active agent as a real Socket.io client
  for (const job of agentJobs) {
    const token = jwt.sign({ userId: job.agent.id, role: 'AGENT' }, SECRET, { expiresIn: '1d' })
    job.socket = io(SOCKET, { auth: { token }, transports: ['websocket'] })
    job.socket.on('connect', () => console.log(`  ✓ ${job.agent.name} connected`))
    job.socket.on('connect_error', e => console.log(`  ✗ ${job.agent.name}: ${e.message}`))
  }

  // Wait for connections
  await new Promise(r => setTimeout(r, 2000))

  const interval = setInterval(async () => {
    for (const job of agentJobs) {
      const { agent, order, route, socket } = job

      const arrived = job.step >= route.length - 1

      // Check Redis for reset signal (set when customer refreshes their tracking page)
      const resetFlag = await redis.get(`simulation:reset:${agent.id}`)
      if (resetFlag) {
        job.step = 0
        await redis.del(`simulation:reset:${agent.id}`)
      }

      const stepIndex = Math.min(job.step, route.length - 1)
      const [lat, lng] = route[stepIndex]

      if (socket?.connected) {
        socket.emit('agent:location', { lat, lng })
      }

      await redis.hset(`agent:location:${agent.id}`, { lat, lng, timestamp: Date.now() })
      await redis.expire(`agent:location:${agent.id}`, 600)

      // Only advance if not yet arrived — wait forever at destination until reset
      if (!arrived) job.step++
    }

    // Progress line
    const info = agentJobs.map(j => {
      const arrived = j.step >= j.route.length - 1
      return `${j.agent.name.split(' ')[0]}: ${arrived ? '📍 waiting...' : `${j.step + 1}/${j.route.length}`}`
    }).join('  |  ')
    process.stdout.write(`\r  ${info}   `)

  }, 1000)

  process.on('SIGINT', async () => {
    clearInterval(interval)
    agentJobs.forEach(j => j.socket?.disconnect())
    console.log('\n\nSimulation stopped.')
    await prisma.$disconnect()
    redis.disconnect()
    process.exit(0)
  })
}

simulate().catch(console.error)

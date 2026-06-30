const redis = require('../config/redis')
const prisma = require('../config/db')

const LOCATION_TTL = 30 // seconds

async function setAgentLocation(agentId, lat, lng) {
  await redis.hset(`agent:location:${agentId}`, { lat, lng, timestamp: Date.now() })
  await redis.expire(`agent:location:${agentId}`, LOCATION_TTL)
}

async function getAgentLocation(agentId) {
  const raw = await redis.hgetall(`agent:location:${agentId}`)
  if (!raw || !raw.lat) return null
  return { lat: parseFloat(raw.lat), lng: parseFloat(raw.lng), timestamp: parseInt(raw.timestamp) }
}

async function logLocation(orderId, agentId, lat, lng) {
  await prisma.locationLog.create({ data: { orderId, agentId, lat, lng } })
}

module.exports = { setAgentLocation, getAgentLocation, logLocation }

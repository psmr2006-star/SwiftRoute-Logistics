const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')
const prisma = new PrismaClient()

const REGIONS = [
  { name: 'Central Delhi',     lat: 28.6448, lng: 77.2167, areas: ['Connaught Place','Karol Bagh','Paharganj','Rajendra Nagar','Patel Nagar'] },
  { name: 'South Delhi',       lat: 28.5244, lng: 77.1855, areas: ['Saket','Hauz Khas','Lajpat Nagar','Greater Kailash','Vasant Kunj','Malviya Nagar'] },
  { name: 'North Delhi',       lat: 28.7041, lng: 77.1025, areas: ['Rohini','Pitampura','Model Town','Ashok Vihar','Shalimar Bagh'] },
  { name: 'East Delhi',        lat: 28.6508, lng: 77.2928, areas: ['Laxmi Nagar','Mayur Vihar','Preet Vihar','Shakarpur','Geeta Colony'] },
  { name: 'West Delhi',        lat: 28.6280, lng: 77.0830, areas: ['Dwarka','Janakpuri','Rajouri Garden','Tilak Nagar','Vikaspuri'] },
  { name: 'North-East Delhi',  lat: 28.6900, lng: 77.2800, areas: ['Chandni Chowk','Civil Lines','Kashmere Gate','Dilshad Garden'] },
  { name: 'South-West Delhi',  lat: 28.5600, lng: 77.0700, areas: ['Dwarka Sector 21','Dwarka Sector 12','Palam','Uttam Nagar'] },
  { name: 'Noida',             lat: 28.5355, lng: 77.3910, areas: ['Sector 18','Sector 62','Sector 15','Sector 50','Sector 44'] },
  { name: 'Gurgaon',           lat: 28.4595, lng: 77.0266, areas: ['DLF Phase 1','Sector 29','Golf Course Road','Cyber City','MG Road'] },
  { name: 'Faridabad',         lat: 28.4089, lng: 77.3178, areas: ['Sector 15','Old Faridabad','NIT','Ballabhgarh'] },
]

const PACKAGES = [
  { desc: 'Electronics — Laptop', weight: 2.5 },
  { desc: 'Clothing Package', weight: 1.2 },
  { desc: 'Books', weight: 3.0 },
  { desc: 'Fragile — Glassware', weight: 4.0 },
  { desc: 'Food Items', weight: 0.8 },
  { desc: 'Medical Supplies', weight: 1.5 },
  { desc: 'Documents', weight: 0.3 },
  { desc: 'Shoes & Accessories', weight: 2.0 },
  { desc: 'Home Appliance', weight: 5.5 },
  { desc: 'Mobile Phone', weight: 0.5 },
  { desc: 'Grocery Items', weight: 3.5 },
  { desc: 'Sports Equipment', weight: 4.5 },
  { desc: 'Cosmetics', weight: 0.8 },
  { desc: 'Stationery', weight: 1.0 },
  { desc: 'Toys', weight: 2.2 },
]

const CANCEL_REASONS = [
  'Customer unavailable', 'Address not found',
  'Customer cancelled', 'Package damaged in transit',
  'Wrong address provided',
]

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)] }
function rand(min, max) { return min + Math.random() * (max - min) }
function daysAgo(n, hourOffset = 0) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  d.setHours(Math.floor(rand(8, 22)) + hourOffset, Math.floor(rand(0, 59)))
  return d
}
function jitter(lat, lng, km = 1.5) {
  const deg = km / 111
  return [lat + (Math.random() - 0.5) * deg, lng + (Math.random() - 0.5) * deg]
}
function randOtp() { return String(Math.floor(100000 + Math.random() * 900000)) }
function addMins(date, mins) { return new Date(date.getTime() + mins * 60000) }

async function seed() {
  console.log('🗑  Clearing all data...')
  await prisma.locationLog.deleteMany({})
  await prisma.order.deleteMany({})
  await prisma.user.deleteMany({})
  console.log('✅ Cleared\n')

  const hash = await bcrypt.hash('1234', 10)

  // Admin
  await prisma.user.create({ data: { name: 'Admin', email: 'admin', passwordHash: hash, role: 'ADMIN' } })

  // 10 Agents
  const agents = []
  for (let i = 1; i <= 10; i++) {
    const a = await prisma.user.create({
      data: { name: `Agent ${i}`, email: `agent${i}`, passwordHash: hash,
              phone: `+91 00000 1000${i}`, role: 'AGENT' }
    })
    agents.push(a)
  }
  console.log(`✅ ${agents.length} agents`)

  // 20 Customers
  const customers = []
  for (let i = 1; i <= 20; i++) {
    const c = await prisma.user.create({
      data: { name: `User ${i}`, email: `user${i}`, passwordHash: hash,
              phone: `+91 00000 2${String(i).padStart(4,'0')}`, role: 'CUSTOMER' }
    })
    customers.push(c)
  }
  console.log(`✅ ${customers.length} customers`)

  // ── Historical orders (30 days, 2–5 per customer) ─────────────────────────
  console.log('\n📦 Seeding historical orders...')
  const histOrders = []

  for (const customer of customers) {
    const count = Math.floor(rand(2, 6))
    for (let j = 0; j < count; j++) {
      const dBack = Math.floor(rand(2, 30))
      const createdAt = daysAgo(dBack)
      const pRegion = pick(REGIONS), dRegion = pick(REGIONS), pkg = pick(PACKAGES)
      const [pLat, pLng] = jitter(pRegion.lat, pRegion.lng)
      const [dLat, dLng] = jitter(dRegion.lat, dRegion.lng)
      const agent = pick(agents)
      const r = Math.random()
      let data = {
        customerId: customer.id,
        pickupAddress: `${pick(pRegion.areas)}, ${pRegion.name}`,
        pickupLat: pLat, pickupLng: pLng,
        dropAddress: `${pick(dRegion.areas)}, ${dRegion.name}`,
        dropLat: dLat, dropLng: dLng,
        packageDescription: pkg.desc, weightKg: pkg.weight,
        region: pRegion.name, createdAt,
      }
      // Historical orders: 75% delivered, 15% cancelled-after-assignment, 10% cancelled-before-assignment
      if (r < 0.75) {
        // Fully delivered
        const assignedAt  = addMins(createdAt, rand(10, 30))
        const pickedUpAt  = addMins(assignedAt, rand(15, 40))
        const inTransitAt = addMins(pickedUpAt, rand(5, 20))
        const deliveredAt = addMins(inTransitAt, rand(15, 60))
        Object.assign(data, { agentId: agent.id, status: 'DELIVERED',
          deliveryOtp: randOtp(), otpVerified: true,
          assignedAt, pickedUpAt, inTransitAt, deliveredAt })
      } else if (r < 0.90) {
        // Cancelled AFTER agent was assigned (shows up in agent's cancelled stats)
        const assignedAt = addMins(createdAt, rand(10, 30))
        Object.assign(data, { agentId: agent.id, status: 'CANCELLED',
          assignedAt, deliveryOtp: randOtp(),
          cancelledAt: addMins(assignedAt, rand(10, 60)),
          cancelReason: pick(CANCEL_REASONS) })
      } else {
        // Cancelled before assignment (no agent — system-level cancellation)
        Object.assign(data, { status: 'CANCELLED',
          cancelledAt: addMins(createdAt, rand(5, 60)),
          cancelReason: pick(CANCEL_REASONS) })
      }
      histOrders.push(data)
    }
  }

  for (let i = 0; i < histOrders.length; i += 50) {
    await prisma.order.createMany({ data: histOrders.slice(i, i + 50) })
    process.stdout.write(`\r  ${Math.min(i+50, histOrders.length)}/${histOrders.length}`)
  }
  console.log(`\n✅ ${histOrders.length} historical orders`)

  // ── Today's orders — all PENDING, unassigned, ready for admin to assign ────
  console.log('\n📋 Seeding pending orders for today...')
  const activeOrders = []

  // 20 fresh PENDING orders — admin assigns them during the demo
  for (let i = 0; i < 20; i++) {
    const customer = pick(customers)
    const pRegion = pick(REGIONS), dRegion = pick(REGIONS), pkg = pick(PACKAGES)
    const [pLat, pLng] = jitter(pRegion.lat, pRegion.lng, 1)
    const [dLat, dLng] = jitter(dRegion.lat, dRegion.lng, 1)
    activeOrders.push({
      customerId: customer.id,
      pickupAddress: `${pick(pRegion.areas)}, ${pRegion.name}`,
      pickupLat: pLat, pickupLng: pLng,
      dropAddress: `${pick(dRegion.areas)}, ${dRegion.name}`,
      dropLat: dLat, dropLng: dLng,
      packageDescription: pkg.desc, weightKg: pkg.weight,
      region: pRegion.name, status: 'PENDING',
      createdAt: daysAgo(0),
    })
  }

  await prisma.order.createMany({ data: activeOrders })
  console.log(`✅ ${activeOrders.length} active/pending orders`)

  const total = histOrders.length + activeOrders.length
  console.log(`
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  SwiftRoute — Fresh Demo Data

  ADMIN   admin      /  1234

  AGENTS  agent1-10  /  1234  (all available for assignment)

  USERS   user1-20   /  1234

  Today:     ${activeOrders.length} PENDING orders (unassigned, ready for demo)
  History:   ${histOrders.filter(o=>o.status==='DELIVERED').length} delivered, ${histOrders.filter(o=>o.status==='CANCELLED').length} cancelled
  Total:     ${total} orders
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`)
  await prisma.$disconnect()
}
seed().catch(e => { console.error(e); prisma.$disconnect(); process.exit(1) })

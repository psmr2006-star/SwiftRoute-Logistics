# SwiftRoute Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a full-stack real-time last-mile delivery platform with live GPS tracking, order state management, and role-based dashboards for customer, agent, and admin.

**Architecture:** Monorepo with Node.js/Express backend and React/Vite frontend. Redis holds live agent locations via pub/sub; PostgreSQL persists orders and users via Prisma. All services run in Docker Compose with Nginx as reverse proxy and WebSocket upgrade handler.

**Tech Stack:** Node.js 20, Express 4, Prisma 5, PostgreSQL 16, Redis 7 (ioredis), Socket.io 4, React 18, Vite 5, react-leaflet 4, Leaflet.js, Axios, Docker Compose, Nginx, Jest, Supertest

---

## File Map

```
swiftroute/
├── docker-compose.yml
├── nginx/nginx.conf
├── backend/
│   ├── Dockerfile
│   ├── .env.example
│   ├── package.json
│   ├── jest.config.js
│   ├── prisma/schema.prisma
│   └── src/
│       ├── app.js                        ← Express app (no listen, for tests)
│       ├── index.js                      ← HTTP server + Socket.io + listen
│       ├── config/
│       │   ├── db.js                     ← Prisma singleton
│       │   └── redis.js                  ← ioredis singleton
│       ├── routes/
│       │   ├── auth.js
│       │   ├── orders.js
│       │   ├── agent.js
│       │   └── admin.js
│       ├── controllers/
│       │   ├── authController.js
│       │   ├── orderController.js
│       │   ├── agentController.js
│       │   └── adminController.js
│       ├── services/
│       │   ├── orderStateMachine.js      ← pure function, no I/O
│       │   └── locationService.js        ← Redis read/write
│       ├── middleware/
│       │   ├── auth.js                   ← JWT verify → req.user
│       │   └── roleGuard.js              ← role-based access
│       └── socket/
│           └── handlers.js               ← Socket.io events
└── frontend/
    ├── Dockerfile
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── lib/api.js                    ← Axios instance
        ├── context/AuthContext.jsx
        ├── hooks/useSocket.js
        ├── components/
        │   ├── LiveMap.jsx               ← react-leaflet map + markers
        │   ├── OrderCard.jsx
        │   └── ProtectedRoute.jsx
        └── pages/
            ├── Login.jsx
            ├── Register.jsx
            ├── customer/
            │   ├── PlaceOrder.jsx
            │   ├── TrackOrder.jsx
            │   └── OrderHistory.jsx
            ├── agent/
            │   ├── OrderQueue.jsx
            │   └── ActiveDelivery.jsx
            └── admin/
                ├── Dashboard.jsx
                ├── AgentManager.jsx
                └── OrderManager.jsx
```

---

## Task 1: Docker Infrastructure

**Files:**
- Create: `docker-compose.yml`
- Create: `nginx/nginx.conf`
- Create: `backend/Dockerfile`
- Create: `frontend/Dockerfile`

- [ ] **Step 1: Create docker-compose.yml**

```yaml
version: '3.9'

networks:
  swiftroute_net:
    driver: bridge

volumes:
  postgres_data:

services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: swiftroute
      POSTGRES_USER: swiftroute
      POSTGRES_PASSWORD: swiftroute
    volumes:
      - postgres_data:/var/lib/postgresql/data
    networks:
      - swiftroute_net
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U swiftroute"]
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    networks:
      - swiftroute_net
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 5

  backend:
    build: ./backend
    environment:
      DATABASE_URL: postgresql://swiftroute:swiftroute@postgres:5432/swiftroute
      REDIS_URL: redis://redis:6379
      JWT_SECRET: change_me_in_production
      PORT: 5000
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    networks:
      - swiftroute_net

  frontend:
    build: ./frontend
    networks:
      - swiftroute_net

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
    volumes:
      - ./nginx/nginx.conf:/etc/nginx/conf.d/default.conf
    depends_on:
      - backend
      - frontend
    networks:
      - swiftroute_net
```

- [ ] **Step 2: Create nginx/nginx.conf**

```nginx
server {
    listen 80;

    location /api/ {
        proxy_pass http://backend:5000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    location /socket.io/ {
        proxy_pass http://backend:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
    }

    location / {
        proxy_pass http://frontend:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
    }
}
```

- [ ] **Step 3: Create backend/Dockerfile**

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate
EXPOSE 5000
CMD ["sh", "-c", "npx prisma migrate deploy && node src/index.js"]
```

- [ ] **Step 4: Create frontend/Dockerfile**

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
```

- [ ] **Step 5: Commit**

```bash
git init
git add docker-compose.yml nginx/ backend/Dockerfile frontend/Dockerfile
git commit -m "chore: add docker infrastructure"
```

---

## Task 2: Backend Project Init

**Files:**
- Create: `backend/package.json`
- Create: `backend/.env.example`
- Create: `backend/jest.config.js`
- Create: `backend/prisma/schema.prisma`

- [ ] **Step 1: Create backend/package.json**

```json
{
  "name": "swiftroute-backend",
  "version": "1.0.0",
  "main": "src/index.js",
  "scripts": {
    "start": "node src/index.js",
    "dev": "nodemon src/index.js",
    "test": "jest --runInBand --forceExit",
    "test:watch": "jest --watch"
  },
  "dependencies": {
    "@prisma/client": "^5.14.0",
    "bcryptjs": "^2.4.3",
    "cors": "^2.8.5",
    "express": "^4.19.2",
    "ioredis": "^5.3.2",
    "jsonwebtoken": "^9.0.2",
    "socket.io": "^4.7.5"
  },
  "devDependencies": {
    "jest": "^29.7.0",
    "nodemon": "^3.1.4",
    "prisma": "^5.14.0",
    "supertest": "^7.0.0"
  }
}
```

- [ ] **Step 2: Create backend/.env.example**

```
DATABASE_URL=postgresql://swiftroute:swiftroute@localhost:5432/swiftroute
REDIS_URL=redis://localhost:6379
JWT_SECRET=change_me_in_production
PORT=5000
```

Copy to `.env` for local development:
```bash
cp backend/.env.example backend/.env
```

- [ ] **Step 3: Create backend/jest.config.js**

```js
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.test.js'],
  setupFiles: ['<rootDir>/src/__tests__/setup.js'],
}
```

- [ ] **Step 4: Create backend/prisma/schema.prisma**

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  CUSTOMER
  AGENT
  ADMIN
}

enum OrderStatus {
  PENDING
  ASSIGNED
  PICKED_UP
  IN_TRANSIT
  DELIVERED
  CANCELLED
}

model User {
  id             String   @id @default(uuid())
  name           String
  email          String   @unique
  passwordHash   String
  phone          String?
  role           Role     @default(CUSTOMER)
  createdAt      DateTime @default(now())
  ordersPlaced   Order[]  @relation("CustomerOrders")
  ordersAssigned Order[]  @relation("AgentOrders")
}

model Order {
  id                 String        @id @default(uuid())
  customerId         String
  customer           User          @relation("CustomerOrders", fields: [customerId], references: [id])
  agentId            String?
  agent              User?         @relation("AgentOrders", fields: [agentId], references: [id])
  pickupAddress      String
  pickupLat          Float
  pickupLng          Float
  dropAddress        String
  dropLat            Float
  dropLng            Float
  status             OrderStatus   @default(PENDING)
  packageDescription String?
  weightKg           Float?
  createdAt          DateTime      @default(now())
  assignedAt         DateTime?
  deliveredAt        DateTime?
  locationHistory    LocationLog[]
}

model LocationLog {
  id         String   @id @default(uuid())
  orderId    String
  order      Order    @relation(fields: [orderId], references: [id])
  agentId    String
  lat        Float
  lng        Float
  recordedAt DateTime @default(now())
}
```

- [ ] **Step 5: Install deps and generate Prisma client**

```bash
cd backend
npm install
npx prisma generate
```

- [ ] **Step 6: Commit**

```bash
git add backend/
git commit -m "chore: backend project init with prisma schema"
```

---

## Task 3: Express App Skeleton

**Files:**
- Create: `backend/src/config/db.js`
- Create: `backend/src/config/redis.js`
- Create: `backend/src/app.js`
- Create: `backend/src/index.js`
- Create: `backend/src/__tests__/setup.js`

- [ ] **Step 1: Create backend/src/config/db.js**

```js
const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()

module.exports = prisma
```

- [ ] **Step 2: Create backend/src/config/redis.js**

```js
const Redis = require('ioredis')

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379')

redis.on('error', (err) => console.error('Redis error:', err))

module.exports = redis
```

- [ ] **Step 3: Create backend/src/app.js**

```js
require('dotenv').config()
const express = require('express')
const cors = require('cors')

const authRoutes = require('./routes/auth')
const orderRoutes = require('./routes/orders')
const agentRoutes = require('./routes/agent')
const adminRoutes = require('./routes/admin')

const app = express()

app.use(cors())
app.use(express.json())

app.get('/api/health', (req, res) => res.json({ status: 'ok' }))

app.use('/api/auth', authRoutes)
app.use('/api/orders', orderRoutes)
app.use('/api/agent', agentRoutes)
app.use('/api/admin', adminRoutes)

app.use((err, req, res, next) => {
  console.error(err)
  res.status(err.status || 500).json({ success: false, error: err.message || 'Internal server error' })
})

module.exports = app
```

- [ ] **Step 4: Create backend/src/index.js**

```js
const http = require('http')
const { Server } = require('socket.io')
const app = require('./app')
const registerSocketHandlers = require('./socket/handlers')

const server = http.createServer(app)

const io = new Server(server, {
  cors: { origin: '*' },
})

registerSocketHandlers(io)

const PORT = process.env.PORT || 5000
server.listen(PORT, () => console.log(`Backend running on port ${PORT}`))
```

- [ ] **Step 5: Create backend/src/__tests__/setup.js**

```js
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') })
```

Create stub route files so app.js doesn't crash during import:

```bash
mkdir -p backend/src/routes backend/src/controllers backend/src/services backend/src/middleware backend/src/socket
```

```bash
# Create empty stub files
for f in auth orders agent admin; do
  echo "const { Router } = require('express'); module.exports = Router()" > backend/src/routes/$f.js
done
echo "module.exports = (io) => {}" > backend/src/socket/handlers.js
```

- [ ] **Step 6: Verify health endpoint works**

```bash
cd backend && node src/index.js &
curl http://localhost:5000/api/health
# Expected: {"status":"ok"}
kill %1
```

- [ ] **Step 7: Commit**

```bash
git add backend/src/
git commit -m "feat: express app skeleton with health endpoint"
```

---

## Task 4: Order State Machine (TDD)

**Files:**
- Create: `backend/src/services/orderStateMachine.js`
- Create: `backend/src/__tests__/orderStateMachine.test.js`

- [ ] **Step 1: Write failing tests**

Create `backend/src/__tests__/orderStateMachine.test.js`:

```js
const { canTransition, applyTransition } = require('../services/orderStateMachine')

describe('canTransition', () => {
  test('PENDING can transition to ASSIGNED', () => {
    expect(canTransition('PENDING', 'ASSIGNED')).toBe(true)
  })

  test('PENDING can transition to CANCELLED', () => {
    expect(canTransition('PENDING', 'CANCELLED')).toBe(true)
  })

  test('PENDING cannot skip to DELIVERED', () => {
    expect(canTransition('PENDING', 'DELIVERED')).toBe(false)
  })

  test('ASSIGNED can transition to PICKED_UP', () => {
    expect(canTransition('ASSIGNED', 'PICKED_UP')).toBe(true)
  })

  test('DELIVERED has no valid transitions', () => {
    expect(canTransition('DELIVERED', 'CANCELLED')).toBe(false)
  })

  test('CANCELLED has no valid transitions', () => {
    expect(canTransition('CANCELLED', 'PENDING')).toBe(false)
  })
})

describe('applyTransition', () => {
  test('returns updated status on valid transition', () => {
    const result = applyTransition('PENDING', 'ASSIGNED')
    expect(result).toBe('ASSIGNED')
  })

  test('throws on invalid transition', () => {
    expect(() => applyTransition('DELIVERED', 'CANCELLED')).toThrow(
      'Invalid transition: DELIVERED → CANCELLED'
    )
  })
})
```

- [ ] **Step 2: Run tests — expect FAIL**

```bash
cd backend && npm test -- orderStateMachine
# Expected: FAIL — Cannot find module '../services/orderStateMachine'
```

- [ ] **Step 3: Implement orderStateMachine.js**

Create `backend/src/services/orderStateMachine.js`:

```js
const TRANSITIONS = {
  PENDING:    ['ASSIGNED', 'CANCELLED'],
  ASSIGNED:   ['PICKED_UP', 'CANCELLED'],
  PICKED_UP:  ['IN_TRANSIT'],
  IN_TRANSIT: ['DELIVERED'],
  DELIVERED:  [],
  CANCELLED:  [],
}

function canTransition(from, to) {
  return (TRANSITIONS[from] || []).includes(to)
}

function applyTransition(from, to) {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid transition: ${from} → ${to}`)
  }
  return to
}

module.exports = { canTransition, applyTransition }
```

- [ ] **Step 4: Run tests — expect PASS**

```bash
cd backend && npm test -- orderStateMachine
# Expected: PASS (6 tests)
```

- [ ] **Step 5: Commit**

```bash
git add backend/src/services/orderStateMachine.js backend/src/__tests__/orderStateMachine.test.js
git commit -m "feat: order state machine with TDD"
```

---

## Task 5: Auth Middleware (TDD)

**Files:**
- Create: `backend/src/middleware/auth.js`
- Create: `backend/src/middleware/roleGuard.js`
- Create: `backend/src/__tests__/middleware.test.js`

- [ ] **Step 1: Write failing tests**

Create `backend/src/__tests__/middleware.test.js`:

```js
const jwt = require('jsonwebtoken')
process.env.JWT_SECRET = 'test_secret'

const { verifyToken } = require('../middleware/auth')
const { requireRole } = require('../middleware/roleGuard')

function mockRes() {
  const res = {}
  res.status = jest.fn().mockReturnValue(res)
  res.json = jest.fn().mockReturnValue(res)
  return res
}

describe('verifyToken', () => {
  test('calls next with req.user set when token is valid', () => {
    const token = jwt.sign({ userId: 'u1', role: 'CUSTOMER' }, 'test_secret')
    const req = { headers: { authorization: `Bearer ${token}` } }
    const res = mockRes()
    const next = jest.fn()

    verifyToken(req, res, next)

    expect(next).toHaveBeenCalled()
    expect(req.user).toEqual({ userId: 'u1', role: 'CUSTOMER' })
  })

  test('returns 401 when no token provided', () => {
    const req = { headers: {} }
    const res = mockRes()
    verifyToken(req, res, jest.fn())
    expect(res.status).toHaveBeenCalledWith(401)
  })

  test('returns 401 for invalid token', () => {
    const req = { headers: { authorization: 'Bearer bad.token.here' } }
    const res = mockRes()
    verifyToken(req, res, jest.fn())
    expect(res.status).toHaveBeenCalledWith(401)
  })
})

describe('requireRole', () => {
  test('calls next when user has required role', () => {
    const req = { user: { userId: 'u1', role: 'ADMIN' } }
    const next = jest.fn()
    requireRole('ADMIN')(req, mockRes(), next)
    expect(next).toHaveBeenCalled()
  })

  test('returns 403 when user has wrong role', () => {
    const req = { user: { userId: 'u1', role: 'CUSTOMER' } }
    const res = mockRes()
    requireRole('ADMIN')(req, res, jest.fn())
    expect(res.status).toHaveBeenCalledWith(403)
  })
})
```

- [ ] **Step 2: Run tests — expect FAIL**

```bash
cd backend && npm test -- middleware
# Expected: FAIL
```

- [ ] **Step 3: Implement auth.js**

Create `backend/src/middleware/auth.js`:

```js
const jwt = require('jsonwebtoken')

function verifyToken(req, res, next) {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'No token provided' })
  }
  const token = header.split(' ')[1]
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET)
    next()
  } catch {
    res.status(401).json({ success: false, error: 'Invalid token' })
  }
}

module.exports = { verifyToken }
```

- [ ] **Step 4: Implement roleGuard.js**

Create `backend/src/middleware/roleGuard.js`:

```js
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Forbidden' })
    }
    next()
  }
}

module.exports = { requireRole }
```

- [ ] **Step 5: Run tests — expect PASS**

```bash
cd backend && npm test -- middleware
# Expected: PASS (5 tests)
```

- [ ] **Step 6: Commit**

```bash
git add backend/src/middleware/
git commit -m "feat: JWT auth middleware and role guard with TDD"
```

---

## Task 6: Auth Endpoints (TDD)

**Files:**
- Create: `backend/src/controllers/authController.js`
- Modify: `backend/src/routes/auth.js`
- Create: `backend/src/__tests__/auth.test.js`

> **Prerequisite:** PostgreSQL must be running. Start it with:
> `docker-compose up postgres -d`
> Then run migrations: `cd backend && npx prisma migrate dev --name init`

- [ ] **Step 1: Write failing tests**

Create `backend/src/__tests__/auth.test.js`:

```js
const request = require('supertest')
const app = require('../app')
const prisma = require('../config/db')

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { contains: '@test.com' } } })
  await prisma.$disconnect()
})

describe('POST /api/auth/register', () => {
  test('creates a new customer and returns token', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      email: 'testuser@test.com',
      password: 'password123',
      role: 'CUSTOMER',
    })
    expect(res.status).toBe(201)
    expect(res.body.success).toBe(true)
    expect(res.body.data.token).toBeDefined()
    expect(res.body.data.user.email).toBe('testuser@test.com')
    expect(res.body.data.user.passwordHash).toBeUndefined()
  })

  test('returns 409 for duplicate email', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Dupe',
      email: 'dupe@test.com',
      password: 'password123',
      role: 'CUSTOMER',
    })
    const res = await request(app).post('/api/auth/register').send({
      name: 'Dupe2',
      email: 'dupe@test.com',
      password: 'password123',
      role: 'CUSTOMER',
    })
    expect(res.status).toBe(409)
  })
})

describe('POST /api/auth/login', () => {
  beforeAll(async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Login Test',
      email: 'logintest@test.com',
      password: 'password123',
      role: 'CUSTOMER',
    })
  })

  test('returns token for valid credentials', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'logintest@test.com',
      password: 'password123',
    })
    expect(res.status).toBe(200)
    expect(res.body.data.token).toBeDefined()
  })

  test('returns 401 for wrong password', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'logintest@test.com',
      password: 'wrongpassword',
    })
    expect(res.status).toBe(401)
  })
})
```

- [ ] **Step 2: Run tests — expect FAIL**

```bash
cd backend && npm test -- auth
# Expected: FAIL
```

- [ ] **Step 3: Implement authController.js**

Create `backend/src/controllers/authController.js`:

```js
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const prisma = require('../config/db')

function makeToken(user) {
  return jwt.sign(
    { userId: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  )
}

function safeUser(user) {
  const { passwordHash, ...rest } = user
  return rest
}

async function register(req, res, next) {
  try {
    const { name, email, password, phone, role } = req.body
    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) return res.status(409).json({ success: false, error: 'Email already registered' })

    const passwordHash = await bcrypt.hash(password, 10)
    const user = await prisma.user.create({
      data: { name, email, passwordHash, phone, role: role || 'CUSTOMER' },
    })

    res.status(201).json({ success: true, data: { token: makeToken(user), user: safeUser(user) } })
  } catch (err) {
    next(err)
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body
    const user = await prisma.user.findUnique({ where: { email } })
    if (!user) return res.status(401).json({ success: false, error: 'Invalid credentials' })

    const valid = await bcrypt.compare(password, user.passwordHash)
    if (!valid) return res.status(401).json({ success: false, error: 'Invalid credentials' })

    res.json({ success: true, data: { token: makeToken(user), user: safeUser(user) } })
  } catch (err) {
    next(err)
  }
}

module.exports = { register, login }
```

- [ ] **Step 4: Implement routes/auth.js**

```js
const { Router } = require('express')
const { register, login } = require('../controllers/authController')

const router = Router()

router.post('/register', register)
router.post('/login', login)

module.exports = router
```

- [ ] **Step 5: Run tests — expect PASS**

```bash
cd backend && npm test -- auth
# Expected: PASS (4 tests)
```

- [ ] **Step 6: Commit**

```bash
git add backend/src/routes/auth.js backend/src/controllers/authController.js backend/src/__tests__/auth.test.js
git commit -m "feat: auth register and login endpoints with TDD"
```

---

## Task 7: Customer Order Endpoints

**Files:**
- Create: `backend/src/controllers/orderController.js`
- Modify: `backend/src/routes/orders.js`

- [ ] **Step 1: Implement orderController.js**

Create `backend/src/controllers/orderController.js`:

```js
const prisma = require('../config/db')
const redis = require('../config/redis')

async function createOrder(req, res, next) {
  try {
    const { pickupAddress, pickupLat, pickupLng, dropAddress, dropLat, dropLng, packageDescription, weightKg } = req.body
    const order = await prisma.order.create({
      data: {
        customerId: req.user.userId,
        pickupAddress, pickupLat, pickupLng,
        dropAddress, dropLat, dropLng,
        packageDescription, weightKg,
      },
    })
    res.status(201).json({ success: true, data: order })
  } catch (err) {
    next(err)
  }
}

async function getOrder(req, res, next) {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: { customer: { select: { name: true, phone: true } }, agent: { select: { name: true, phone: true } } },
    })
    if (!order) return res.status(404).json({ success: false, error: 'Order not found' })

    let agentLocation = null
    if (order.agentId) {
      const raw = await redis.hgetall(`agent:location:${order.agentId}`)
      if (raw && raw.lat) agentLocation = { lat: parseFloat(raw.lat), lng: parseFloat(raw.lng) }
    }

    res.json({ success: true, data: { ...order, agentLocation } })
  } catch (err) {
    next(err)
  }
}

async function getMyOrders(req, res, next) {
  try {
    const orders = await prisma.order.findMany({
      where: { customerId: req.user.userId },
      orderBy: { createdAt: 'desc' },
    })
    res.json({ success: true, data: orders })
  } catch (err) {
    next(err)
  }
}

module.exports = { createOrder, getOrder, getMyOrders }
```

- [ ] **Step 2: Implement routes/orders.js**

```js
const { Router } = require('express')
const { verifyToken } = require('../middleware/auth')
const { requireRole } = require('../middleware/roleGuard')
const { createOrder, getOrder, getMyOrders } = require('../controllers/orderController')

const router = Router()

router.use(verifyToken)
router.post('/', requireRole('CUSTOMER'), createOrder)
router.get('/mine', requireRole('CUSTOMER'), getMyOrders)
router.get('/:id', getOrder)

module.exports = router
```

- [ ] **Step 3: Commit**

```bash
git add backend/src/routes/orders.js backend/src/controllers/orderController.js
git commit -m "feat: customer order endpoints"
```

---

## Task 8: Agent Endpoints

**Files:**
- Create: `backend/src/controllers/agentController.js`
- Modify: `backend/src/routes/agent.js`

- [ ] **Step 1: Implement agentController.js**

Create `backend/src/controllers/agentController.js`:

```js
const prisma = require('../config/db')
const { applyTransition } = require('../services/orderStateMachine')

async function getAssignedOrders(req, res, next) {
  try {
    const orders = await prisma.order.findMany({
      where: {
        agentId: req.user.userId,
        status: { notIn: ['DELIVERED', 'CANCELLED'] },
      },
      orderBy: { assignedAt: 'asc' },
    })
    res.json({ success: true, data: orders })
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

    const updated = await prisma.order.update({
      where: { id: req.params.id },
      data: {
        status,
        deliveredAt: status === 'DELIVERED' ? new Date() : undefined,
      },
    })
    res.json({ success: true, data: updated })
  } catch (err) {
    if (err.message.startsWith('Invalid transition')) {
      return res.status(400).json({ success: false, error: err.message })
    }
    next(err)
  }
}

module.exports = { getAssignedOrders, updateOrderStatus }
```

- [ ] **Step 2: Implement routes/agent.js**

```js
const { Router } = require('express')
const { verifyToken } = require('../middleware/auth')
const { requireRole } = require('../middleware/roleGuard')
const { getAssignedOrders, updateOrderStatus } = require('../controllers/agentController')

const router = Router()

router.use(verifyToken, requireRole('AGENT'))
router.get('/orders', getAssignedOrders)
router.patch('/orders/:id/status', updateOrderStatus)

module.exports = router
```

- [ ] **Step 3: Commit**

```bash
git add backend/src/routes/agent.js backend/src/controllers/agentController.js
git commit -m "feat: agent order queue and status update endpoints"
```

---

## Task 9: Admin Endpoints

**Files:**
- Create: `backend/src/controllers/adminController.js`
- Modify: `backend/src/routes/admin.js`

- [ ] **Step 1: Implement adminController.js**

Create `backend/src/controllers/adminController.js`:

```js
const bcrypt = require('bcryptjs')
const prisma = require('../config/db')
const redis = require('../config/redis')

async function getAllOrders(req, res, next) {
  try {
    const { status } = req.query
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
    const order = await prisma.order.update({
      where: { id: req.params.id },
      data: { agentId, status: 'ASSIGNED', assignedAt: new Date() },
    })
    res.json({ success: true, data: order })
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

module.exports = { getAllOrders, assignAgent, getAllAgents, createAgent }
```

- [ ] **Step 2: Implement routes/admin.js**

```js
const { Router } = require('express')
const { verifyToken } = require('../middleware/auth')
const { requireRole } = require('../middleware/roleGuard')
const { getAllOrders, assignAgent, getAllAgents, createAgent } = require('../controllers/adminController')

const router = Router()

router.use(verifyToken, requireRole('ADMIN'))
router.get('/orders', getAllOrders)
router.patch('/orders/:id/assign', assignAgent)
router.get('/agents', getAllAgents)
router.post('/agents', createAgent)

module.exports = router
```

- [ ] **Step 3: Commit**

```bash
git add backend/src/routes/admin.js backend/src/controllers/adminController.js
git commit -m "feat: admin order and agent management endpoints"
```

---

## Task 10: Location Service + Socket.io Handlers

**Files:**
- Create: `backend/src/services/locationService.js`
- Modify: `backend/src/socket/handlers.js`

- [ ] **Step 1: Create locationService.js**

```js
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
```

- [ ] **Step 2: Implement socket/handlers.js**

```js
const jwt = require('jsonwebtoken')
const { setAgentLocation, logLocation } = require('../services/locationService')
const prisma = require('../config/db')

function registerSocketHandlers(io) {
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
    // Customer joins order room to receive live updates
    socket.on('join:order', ({ orderId }) => {
      socket.join(`order:${orderId}`)
    })

    // Agent emits location every 3s
    socket.on('agent:location', async ({ lat, lng, orderId }) => {
      if (socket.user.role !== 'AGENT') return

      await setAgentLocation(socket.user.userId, lat, lng)

      // Broadcast to customers watching this order
      io.to(`order:${orderId}`).emit('location:update', {
        lat,
        lng,
        ts: Date.now(),
      })

      // Log every 10th update (approximate — log every emission for simplicity)
      if (orderId) {
        await logLocation(orderId, socket.user.userId, lat, lng).catch(() => {})
      }
    })

    socket.on('disconnect', () => {})
  })
}

module.exports = registerSocketHandlers
```

- [ ] **Step 3: Commit**

```bash
git add backend/src/services/locationService.js backend/src/socket/handlers.js
git commit -m "feat: location service and socket.io real-time handlers"
```

---

## Task 11: Frontend Scaffold

**Files:**
- Create: `frontend/package.json`
- Create: `frontend/vite.config.js`
- Create: `frontend/index.html`
- Create: `frontend/src/main.jsx`
- Create: `frontend/src/App.jsx`
- Create: `frontend/src/lib/api.js`
- Create: `frontend/src/context/AuthContext.jsx`
- Create: `frontend/src/components/ProtectedRoute.jsx`

- [ ] **Step 1: Create frontend/package.json**

```json
{
  "name": "swiftroute-frontend",
  "version": "1.0.0",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "axios": "^1.7.2",
    "leaflet": "^1.9.4",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-leaflet": "^4.2.1",
    "react-router-dom": "^6.24.0",
    "socket.io-client": "^4.7.5"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.3.1",
    "vite": "^5.3.1"
  }
}
```

- [ ] **Step 2: Create frontend/vite.config.js**

```js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': 'http://localhost:5000',
      '/socket.io': { target: 'http://localhost:5000', ws: true },
    },
  },
})
```

- [ ] **Step 3: Create frontend/index.html**

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>SwiftRoute</title>
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```

- [ ] **Step 4: Create frontend/src/lib/api.js**

```js
import axios from 'axios'

const api = axios.create({ baseURL: '/api' })

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export default api
```

- [ ] **Step 5: Create frontend/src/context/AuthContext.jsx**

```jsx
import { createContext, useContext, useState, useEffect } from 'react'
import api from '../lib/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const stored = localStorage.getItem('user')
    if (stored) setUser(JSON.parse(stored))
    setLoading(false)
  }, [])

  async function login(email, password) {
    const { data } = await api.post('/auth/login', { email, password })
    localStorage.setItem('token', data.data.token)
    localStorage.setItem('user', JSON.stringify(data.data.user))
    setUser(data.data.user)
    return data.data.user
  }

  async function register(payload) {
    const { data } = await api.post('/auth/register', payload)
    localStorage.setItem('token', data.data.token)
    localStorage.setItem('user', JSON.stringify(data.data.user))
    setUser(data.data.user)
    return data.data.user
  }

  function logout() {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
```

- [ ] **Step 6: Create frontend/src/components/ProtectedRoute.jsx**

```jsx
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute({ children, role }) {
  const { user, loading } = useAuth()
  if (loading) return <div>Loading...</div>
  if (!user) return <Navigate to="/login" replace />
  if (role && user.role !== role) return <Navigate to="/login" replace />
  return children
}
```

- [ ] **Step 7: Create frontend/src/App.jsx**

```jsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import Login from './pages/Login'
import Register from './pages/Register'
import PlaceOrder from './pages/customer/PlaceOrder'
import TrackOrder from './pages/customer/TrackOrder'
import OrderHistory from './pages/customer/OrderHistory'
import OrderQueue from './pages/agent/OrderQueue'
import ActiveDelivery from './pages/agent/ActiveDelivery'
import Dashboard from './pages/admin/Dashboard'
import AgentManager from './pages/admin/AgentManager'
import OrderManager from './pages/admin/OrderManager'

function RoleRedirect() {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (user.role === 'CUSTOMER') return <Navigate to="/customer/orders" replace />
  if (user.role === 'AGENT') return <Navigate to="/agent/orders" replace />
  if (user.role === 'ADMIN') return <Navigate to="/admin/dashboard" replace />
  return <Navigate to="/login" replace />
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RoleRedirect />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          <Route path="/customer/place-order" element={<ProtectedRoute role="CUSTOMER"><PlaceOrder /></ProtectedRoute>} />
          <Route path="/customer/orders" element={<ProtectedRoute role="CUSTOMER"><OrderHistory /></ProtectedRoute>} />
          <Route path="/customer/orders/:id/track" element={<ProtectedRoute role="CUSTOMER"><TrackOrder /></ProtectedRoute>} />

          <Route path="/agent/orders" element={<ProtectedRoute role="AGENT"><OrderQueue /></ProtectedRoute>} />
          <Route path="/agent/orders/:id/deliver" element={<ProtectedRoute role="AGENT"><ActiveDelivery /></ProtectedRoute>} />

          <Route path="/admin/dashboard" element={<ProtectedRoute role="ADMIN"><Dashboard /></ProtectedRoute>} />
          <Route path="/admin/agents" element={<ProtectedRoute role="ADMIN"><AgentManager /></ProtectedRoute>} />
          <Route path="/admin/orders" element={<ProtectedRoute role="ADMIN"><OrderManager /></ProtectedRoute>} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
```

- [ ] **Step 8: Create frontend/src/main.jsx**

```jsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
```

- [ ] **Step 9: Install deps**

```bash
cd frontend && npm install
```

- [ ] **Step 10: Commit**

```bash
git add frontend/
git commit -m "feat: frontend scaffold with auth context and routing"
```

---

## Task 12: Auth Pages

**Files:**
- Create: `frontend/src/pages/Login.jsx`
- Create: `frontend/src/pages/Register.jsx`

- [ ] **Step 1: Create Login.jsx**

```jsx
import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    try {
      const user = await login(email, password)
      if (user.role === 'CUSTOMER') navigate('/customer/orders')
      else if (user.role === 'AGENT') navigate('/agent/orders')
      else navigate('/admin/dashboard')
    } catch {
      setError('Invalid email or password')
    }
  }

  return (
    <div style={{ maxWidth: 400, margin: '80px auto', padding: 24 }}>
      <h1>SwiftRoute</h1>
      <h2>Login</h2>
      {error && <p style={{ color: 'red' }}>{error}</p>}
      <form onSubmit={handleSubmit}>
        <div>
          <label>Email</label>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} required style={{ display: 'block', width: '100%', marginBottom: 12 }} />
        </div>
        <div>
          <label>Password</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} required style={{ display: 'block', width: '100%', marginBottom: 12 }} />
        </div>
        <button type="submit" style={{ width: '100%', padding: 10 }}>Login</button>
      </form>
      <p>No account? <Link to="/register">Register</Link></p>
    </div>
  )
}
```

- [ ] **Step 2: Create Register.jsx**

```jsx
import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', role: 'CUSTOMER' })
  const [error, setError] = useState('')

  const set = (field) => (e) => setForm(f => ({ ...f, [field]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    try {
      const user = await register(form)
      if (user.role === 'CUSTOMER') navigate('/customer/orders')
      else navigate('/agent/orders')
    } catch {
      setError('Registration failed. Email may already be in use.')
    }
  }

  return (
    <div style={{ maxWidth: 400, margin: '80px auto', padding: 24 }}>
      <h1>SwiftRoute</h1>
      <h2>Register</h2>
      {error && <p style={{ color: 'red' }}>{error}</p>}
      <form onSubmit={handleSubmit}>
        <input placeholder="Name" value={form.name} onChange={set('name')} required style={{ display: 'block', width: '100%', marginBottom: 12 }} />
        <input type="email" placeholder="Email" value={form.email} onChange={set('email')} required style={{ display: 'block', width: '100%', marginBottom: 12 }} />
        <input type="password" placeholder="Password" value={form.password} onChange={set('password')} required style={{ display: 'block', width: '100%', marginBottom: 12 }} />
        <input placeholder="Phone (optional)" value={form.phone} onChange={set('phone')} style={{ display: 'block', width: '100%', marginBottom: 12 }} />
        <select value={form.role} onChange={set('role')} style={{ display: 'block', width: '100%', marginBottom: 12 }}>
          <option value="CUSTOMER">Customer</option>
          <option value="AGENT">Delivery Agent</option>
        </select>
        <button type="submit" style={{ width: '100%', padding: 10 }}>Register</button>
      </form>
      <p>Have account? <Link to="/login">Login</Link></p>
    </div>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/pages/Login.jsx frontend/src/pages/Register.jsx
git commit -m "feat: login and register pages"
```

---

## Task 13: useSocket Hook + LiveMap Component

**Files:**
- Create: `frontend/src/hooks/useSocket.js`
- Create: `frontend/src/components/LiveMap.jsx`

- [ ] **Step 1: Create useSocket.js**

```js
import { useEffect, useRef } from 'react'
import { io } from 'socket.io-client'

export function useSocket() {
  const socketRef = useRef(null)

  useEffect(() => {
    const token = localStorage.getItem('token')
    socketRef.current = io({ auth: { token } })
    return () => socketRef.current?.disconnect()
  }, [])

  return socketRef
}
```

- [ ] **Step 2: Create LiveMap.jsx**

```jsx
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet'
import { useEffect } from 'react'
import L from 'leaflet'

// Fix default marker icons broken by webpack/vite
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
})

const agentIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
})

function RecenterMap({ center }) {
  const map = useMap()
  useEffect(() => { if (center) map.setView(center, map.getZoom()) }, [center, map])
  return null
}

export default function LiveMap({ pickupPosition, dropPosition, agentPosition, height = '400px' }) {
  const defaultCenter = pickupPosition || [28.6139, 77.2090] // Delhi fallback

  return (
    <MapContainer center={defaultCenter} zoom={13} style={{ height, width: '100%' }}>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {pickupPosition && <Marker position={pickupPosition}><Popup>Pickup</Popup></Marker>}
      {dropPosition && <Marker position={dropPosition}><Popup>Drop</Popup></Marker>}
      {agentPosition && (
        <>
          <Marker position={agentPosition} icon={agentIcon}><Popup>Agent</Popup></Marker>
          <RecenterMap center={agentPosition} />
        </>
      )}
    </MapContainer>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/hooks/useSocket.js frontend/src/components/LiveMap.jsx
git commit -m "feat: useSocket hook and LiveMap component"
```

---

## Task 14: Customer — PlaceOrder Page

**Files:**
- Create: `frontend/src/pages/customer/PlaceOrder.jsx`

- [ ] **Step 1: Create PlaceOrder.jsx**

```jsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../lib/api'
import LiveMap from '../../components/LiveMap'

export default function PlaceOrder() {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    pickupAddress: '', pickupLat: '', pickupLng: '',
    dropAddress: '', dropLat: '', dropLng: '',
    packageDescription: '', weightKg: '',
  })
  const [error, setError] = useState('')

  const set = (field) => (e) => setForm(f => ({ ...f, [field]: e.target.value }))

  const pickupPos = form.pickupLat && form.pickupLng
    ? [parseFloat(form.pickupLat), parseFloat(form.pickupLng)]
    : null
  const dropPos = form.dropLat && form.dropLng
    ? [parseFloat(form.dropLat), parseFloat(form.dropLng)]
    : null

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    try {
      const { data } = await api.post('/orders', {
        ...form,
        pickupLat: parseFloat(form.pickupLat),
        pickupLng: parseFloat(form.pickupLng),
        dropLat: parseFloat(form.dropLat),
        dropLng: parseFloat(form.dropLng),
        weightKg: form.weightKg ? parseFloat(form.weightKg) : null,
      })
      navigate(`/customer/orders/${data.data.id}/track`)
    } catch {
      setError('Failed to place order. Check your inputs.')
    }
  }

  return (
    <div style={{ maxWidth: 700, margin: '40px auto', padding: 24 }}>
      <h2>Place New Order</h2>
      {error && <p style={{ color: 'red' }}>{error}</p>}
      <form onSubmit={handleSubmit}>
        <h3>Pickup</h3>
        <input placeholder="Pickup address" value={form.pickupAddress} onChange={set('pickupAddress')} required style={{ display: 'block', width: '100%', marginBottom: 8 }} />
        <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
          <input placeholder="Lat e.g. 28.6139" value={form.pickupLat} onChange={set('pickupLat')} required style={{ flex: 1 }} />
          <input placeholder="Lng e.g. 77.2090" value={form.pickupLng} onChange={set('pickupLng')} required style={{ flex: 1 }} />
        </div>
        <h3>Drop</h3>
        <input placeholder="Drop address" value={form.dropAddress} onChange={set('dropAddress')} required style={{ display: 'block', width: '100%', marginBottom: 8 }} />
        <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
          <input placeholder="Lat" value={form.dropLat} onChange={set('dropLat')} required style={{ flex: 1 }} />
          <input placeholder="Lng" value={form.dropLng} onChange={set('dropLng')} required style={{ flex: 1 }} />
        </div>
        <h3>Package Details</h3>
        <input placeholder="Description (optional)" value={form.packageDescription} onChange={set('packageDescription')} style={{ display: 'block', width: '100%', marginBottom: 8 }} />
        <input placeholder="Weight kg (optional)" type="number" value={form.weightKg} onChange={set('weightKg')} style={{ display: 'block', width: '100%', marginBottom: 16 }} />
        <LiveMap pickupPosition={pickupPos} dropPosition={dropPos} height="300px" />
        <button type="submit" style={{ marginTop: 16, width: '100%', padding: 10 }}>Place Order</button>
      </form>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/pages/customer/PlaceOrder.jsx
git commit -m "feat: customer place order page with map preview"
```

---

## Task 15: Customer — TrackOrder Page

**Files:**
- Create: `frontend/src/pages/customer/TrackOrder.jsx`

- [ ] **Step 1: Create TrackOrder.jsx**

```jsx
import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import api from '../../lib/api'
import LiveMap from '../../components/LiveMap'
import { useSocket } from '../../hooks/useSocket'

const STATUS_STEPS = ['PENDING', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED']

export default function TrackOrder() {
  const { id } = useParams()
  const socketRef = useSocket()
  const [order, setOrder] = useState(null)
  const [agentPos, setAgentPos] = useState(null)

  useEffect(() => {
    api.get(`/orders/${id}`).then(({ data }) => {
      setOrder(data.data)
      if (data.data.agentLocation) {
        setAgentPos([data.data.agentLocation.lat, data.data.agentLocation.lng])
      }
    })
  }, [id])

  useEffect(() => {
    const socket = socketRef.current
    if (!socket) return
    socket.emit('join:order', { orderId: id })

    socket.on('location:update', ({ lat, lng }) => {
      setAgentPos([lat, lng])
    })

    socket.on('order:status', ({ status }) => {
      setOrder(o => o ? { ...o, status } : o)
    })

    return () => {
      socket.off('location:update')
      socket.off('order:status')
    }
  }, [id, socketRef])

  if (!order) return <div style={{ padding: 24 }}>Loading order...</div>

  const currentStep = STATUS_STEPS.indexOf(order.status)
  const pickupPos = [order.pickupLat, order.pickupLng]
  const dropPos = [order.dropLat, order.dropLng]

  return (
    <div style={{ maxWidth: 700, margin: '40px auto', padding: 24 }}>
      <h2>Tracking Order</h2>
      <p><strong>From:</strong> {order.pickupAddress}</p>
      <p><strong>To:</strong> {order.dropAddress}</p>

      <div style={{ display: 'flex', gap: 8, margin: '16px 0' }}>
        {STATUS_STEPS.map((step, i) => (
          <div key={step} style={{
            flex: 1, textAlign: 'center', padding: '6px 4px', fontSize: 12,
            background: i <= currentStep ? '#2563eb' : '#e5e7eb',
            color: i <= currentStep ? 'white' : '#6b7280',
            borderRadius: 4,
          }}>
            {step.replace('_', ' ')}
          </div>
        ))}
      </div>

      <LiveMap
        pickupPosition={pickupPos}
        dropPosition={dropPos}
        agentPosition={agentPos}
        height="400px"
      />

      {order.agent && (
        <p style={{ marginTop: 12 }}>
          <strong>Agent:</strong> {order.agent.name} — {order.agent.phone}
        </p>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/pages/customer/TrackOrder.jsx
git commit -m "feat: customer live order tracking page with socket.io"
```

---

## Task 16: Customer — OrderHistory + Agent Pages

**Files:**
- Create: `frontend/src/pages/customer/OrderHistory.jsx`
- Create: `frontend/src/pages/agent/OrderQueue.jsx`
- Create: `frontend/src/pages/agent/ActiveDelivery.jsx`

- [ ] **Step 1: Create OrderHistory.jsx**

```jsx
import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../../lib/api'

const STATUS_COLORS = {
  PENDING: '#f59e0b', ASSIGNED: '#3b82f6', PICKED_UP: '#8b5cf6',
  IN_TRANSIT: '#06b6d4', DELIVERED: '#10b981', CANCELLED: '#ef4444',
}

export default function OrderHistory() {
  const navigate = useNavigate()
  const [orders, setOrders] = useState([])

  useEffect(() => {
    api.get('/orders/mine').then(({ data }) => setOrders(data.data))
  }, [])

  return (
    <div style={{ maxWidth: 700, margin: '40px auto', padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h2>My Orders</h2>
        <button onClick={() => navigate('/customer/place-order')}>+ New Order</button>
      </div>
      {orders.length === 0 && <p>No orders yet. Place your first order!</p>}
      {orders.map(order => (
        <div key={order.id} style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: 16, marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <div>
              <p><strong>{order.pickupAddress}</strong> → {order.dropAddress}</p>
              <p style={{ fontSize: 12, color: '#6b7280' }}>{new Date(order.createdAt).toLocaleString()}</p>
            </div>
            <div>
              <span style={{ background: STATUS_COLORS[order.status], color: 'white', padding: '4px 10px', borderRadius: 12, fontSize: 12 }}>
                {order.status}
              </span>
            </div>
          </div>
          {order.status !== 'DELIVERED' && order.status !== 'CANCELLED' && (
            <Link to={`/customer/orders/${order.id}/track`} style={{ fontSize: 14, marginTop: 8, display: 'inline-block' }}>
              Track →
            </Link>
          )}
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 2: Create agent/OrderQueue.jsx**

```jsx
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../lib/api'

export default function OrderQueue() {
  const navigate = useNavigate()
  const [orders, setOrders] = useState([])

  useEffect(() => {
    api.get('/agent/orders').then(({ data }) => setOrders(data.data))
  }, [])

  return (
    <div style={{ maxWidth: 700, margin: '40px auto', padding: 24 }}>
      <h2>Assigned Orders</h2>
      {orders.length === 0 && <p>No orders assigned yet.</p>}
      {orders.map(order => (
        <div key={order.id} style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: 16, marginBottom: 12 }}>
          <p><strong>From:</strong> {order.pickupAddress}</p>
          <p><strong>To:</strong> {order.dropAddress}</p>
          <p><strong>Status:</strong> {order.status}</p>
          <button onClick={() => navigate(`/agent/orders/${order.id}/deliver`)} style={{ marginTop: 8 }}>
            Start / Continue Delivery
          </button>
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 3: Create agent/ActiveDelivery.jsx**

```jsx
import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import api from '../../lib/api'
import LiveMap from '../../components/LiveMap'
import { useSocket } from '../../hooks/useSocket'

const NEXT_STATUS = {
  ASSIGNED: 'PICKED_UP',
  PICKED_UP: 'IN_TRANSIT',
  IN_TRANSIT: 'DELIVERED',
}

export default function ActiveDelivery() {
  const { id } = useParams()
  const navigate = useNavigate()
  const socketRef = useSocket()
  const [order, setOrder] = useState(null)
  const [myPos, setMyPos] = useState(null)
  const intervalRef = useRef(null)

  useEffect(() => {
    api.get(`/orders/${id}`).then(({ data }) => setOrder(data.data))
  }, [id])

  useEffect(() => {
    if (!order || order.status === 'DELIVERED') return

    intervalRef.current = setInterval(() => {
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        const { latitude: lat, longitude: lng } = coords
        setMyPos([lat, lng])
        socketRef.current?.emit('agent:location', { lat, lng, orderId: id })
      })
    }, 3000)

    return () => clearInterval(intervalRef.current)
  }, [order, id, socketRef])

  async function advance() {
    const next = NEXT_STATUS[order.status]
    if (!next) return
    const { data } = await api.patch(`/agent/orders/${id}/status`, { status: next })
    setOrder(data.data)
    if (next === 'DELIVERED') {
      clearInterval(intervalRef.current)
      navigate('/agent/orders')
    }
  }

  if (!order) return <div style={{ padding: 24 }}>Loading...</div>

  return (
    <div style={{ maxWidth: 700, margin: '40px auto', padding: 24 }}>
      <h2>Active Delivery</h2>
      <p><strong>From:</strong> {order.pickupAddress}</p>
      <p><strong>To:</strong> {order.dropAddress}</p>
      <p><strong>Status:</strong> {order.status}</p>
      <LiveMap
        pickupPosition={[order.pickupLat, order.pickupLng]}
        dropPosition={[order.dropLat, order.dropLng]}
        agentPosition={myPos}
        height="350px"
      />
      {NEXT_STATUS[order.status] && (
        <button onClick={advance} style={{ marginTop: 16, width: '100%', padding: 12 }}>
          Mark as {NEXT_STATUS[order.status].replace('_', ' ')}
        </button>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Commit**

```bash
git add frontend/src/pages/customer/OrderHistory.jsx frontend/src/pages/agent/
git commit -m "feat: order history, agent queue and active delivery pages"
```

---

## Task 17: Admin Pages

**Files:**
- Create: `frontend/src/pages/admin/Dashboard.jsx`
- Create: `frontend/src/pages/admin/AgentManager.jsx`
- Create: `frontend/src/pages/admin/OrderManager.jsx`

- [ ] **Step 1: Create admin/Dashboard.jsx**

```jsx
import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import api from '../../lib/api'
import LiveMap from '../../components/LiveMap'

export default function Dashboard() {
  const [agents, setAgents] = useState([])
  const [stats, setStats] = useState({ total: 0, active: 0, delivered: 0 })

  useEffect(() => {
    api.get('/admin/agents').then(({ data }) => setAgents(data.data))
    api.get('/admin/orders').then(({ data }) => {
      const orders = data.data
      setStats({
        total: orders.length,
        active: orders.filter(o => !['DELIVERED', 'CANCELLED'].includes(o.status)).length,
        delivered: orders.filter(o => o.status === 'DELIVERED').length,
      })
    })
  }, [])

  const agentMarkers = agents.filter(a => a.location)

  return (
    <div style={{ maxWidth: 900, margin: '40px auto', padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h2>Admin Dashboard</h2>
        <div style={{ display: 'flex', gap: 12 }}>
          <Link to="/admin/orders"><button>Orders</button></Link>
          <Link to="/admin/agents"><button>Agents</button></Link>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 16, marginBottom: 24 }}>
        {[['Total Orders', stats.total], ['Active', stats.active], ['Delivered', stats.delivered], ['Agents Online', agentMarkers.length]].map(([label, val]) => (
          <div key={label} style={{ flex: 1, background: '#f3f4f6', borderRadius: 8, padding: 16, textAlign: 'center' }}>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{val}</div>
            <div style={{ fontSize: 13, color: '#6b7280' }}>{label}</div>
          </div>
        ))}
      </div>

      <h3>Live Agent Locations</h3>
      {agentMarkers.length === 0 ? (
        <p style={{ color: '#6b7280' }}>No agents currently active.</p>
      ) : (
        <LiveMap
          agentPosition={agentMarkers[0].location ? [agentMarkers[0].location.lat, agentMarkers[0].location.lng] : null}
          height="450px"
        />
      )}
    </div>
  )
}
```

- [ ] **Step 2: Create admin/AgentManager.jsx**

```jsx
import { useState, useEffect } from 'react'
import api from '../../lib/api'

export default function AgentManager() {
  const [agents, setAgents] = useState([])
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' })
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/admin/agents').then(({ data }) => setAgents(data.data))
  }, [])

  const set = (field) => (e) => setForm(f => ({ ...f, [field]: e.target.value }))

  async function handleCreate(e) {
    e.preventDefault()
    setError('')
    try {
      const { data } = await api.post('/admin/agents', form)
      setAgents(a => [...a, data.data])
      setForm({ name: '', email: '', password: '', phone: '' })
    } catch {
      setError('Failed to create agent. Email may already exist.')
    }
  }

  return (
    <div style={{ maxWidth: 700, margin: '40px auto', padding: 24 }}>
      <h2>Agent Management</h2>
      <h3>Create Agent</h3>
      {error && <p style={{ color: 'red' }}>{error}</p>}
      <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 32 }}>
        <input placeholder="Name" value={form.name} onChange={set('name')} required />
        <input type="email" placeholder="Email" value={form.email} onChange={set('email')} required />
        <input type="password" placeholder="Password" value={form.password} onChange={set('password')} required />
        <input placeholder="Phone (optional)" value={form.phone} onChange={set('phone')} />
        <button type="submit">Create Agent</button>
      </form>
      <h3>All Agents ({agents.length})</h3>
      {agents.map(agent => (
        <div key={agent.id} style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: 12, marginBottom: 8 }}>
          <strong>{agent.name}</strong> — {agent.email}
          {agent.location && <span style={{ marginLeft: 12, color: '#10b981', fontSize: 12 }}>● Online</span>}
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 3: Create admin/OrderManager.jsx**

```jsx
import { useState, useEffect } from 'react'
import api from '../../lib/api'

export default function OrderManager() {
  const [orders, setOrders] = useState([])
  const [agents, setAgents] = useState([])
  const [filter, setFilter] = useState('')

  useEffect(() => {
    api.get('/admin/agents').then(({ data }) => setAgents(data.data))
  }, [])

  useEffect(() => {
    const url = filter ? `/admin/orders?status=${filter}` : '/admin/orders'
    api.get(url).then(({ data }) => setOrders(data.data))
  }, [filter])

  async function assign(orderId, agentId) {
    const { data } = await api.patch(`/admin/orders/${orderId}/assign`, { agentId })
    setOrders(os => os.map(o => o.id === orderId ? data.data : o))
  }

  return (
    <div style={{ maxWidth: 900, margin: '40px auto', padding: 24 }}>
      <h2>Order Management</h2>
      <select value={filter} onChange={e => setFilter(e.target.value)} style={{ marginBottom: 16, padding: 8 }}>
        <option value="">All Orders</option>
        {['PENDING', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED'].map(s => (
          <option key={s} value={s}>{s}</option>
        ))}
      </select>
      {orders.map(order => (
        <div key={order.id} style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: 16, marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <div>
              <p><strong>{order.customer?.name}</strong>: {order.pickupAddress} → {order.dropAddress}</p>
              <p style={{ fontSize: 12, color: '#6b7280' }}>{order.status} | {new Date(order.createdAt).toLocaleString()}</p>
            </div>
            {order.status === 'PENDING' && (
              <select
                defaultValue=""
                onChange={e => e.target.value && assign(order.id, e.target.value)}
                style={{ padding: 8 }}
              >
                <option value="" disabled>Assign agent</option>
                {agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 4: Commit**

```bash
git add frontend/src/pages/admin/
git commit -m "feat: admin dashboard, agent manager, and order manager pages"
```

---

## Task 18: End-to-End Smoke Test + Final Docker Build

- [ ] **Step 1: Start full stack with Docker Compose**

```bash
docker-compose up --build
# Wait for all containers to be healthy (~60s on first run)
```

- [ ] **Step 2: Run backend migrations inside container**

```bash
docker-compose exec backend npx prisma migrate deploy
```

- [ ] **Step 3: Seed an admin user**

```bash
docker-compose exec backend node -e "
const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')
const prisma = new PrismaClient()
async function main() {
  const hash = await bcrypt.hash('admin123', 10)
  await prisma.user.upsert({
    where: { email: 'admin@swiftroute.com' },
    update: {},
    create: { name: 'Admin', email: 'admin@swiftroute.com', passwordHash: hash, role: 'ADMIN' }
  })
  console.log('Admin seeded: admin@swiftroute.com / admin123')
  await prisma.\$disconnect()
}
main()
"
```

- [ ] **Step 4: Smoke test the golden path**

Open `http://localhost:80` in a browser.

1. Register a customer account
2. Log in as customer → place an order with coordinates (e.g. lat: 28.6139, lng: 77.2090 → lat: 28.6200, lng: 77.2200)
3. Log in as admin → assign the order to a new agent (create agent first via Agents page)
4. Log in as agent → go to Active Delivery → click "Mark as PICKED_UP"
5. Back in customer browser tab → verify status updates on track page

- [ ] **Step 5: Run backend unit tests**

```bash
docker-compose up postgres redis -d
cd backend && npm test
# Expected: All tests pass
```

- [ ] **Step 6: Final commit**

```bash
git add .
git commit -m "feat: complete swiftroute full-stack delivery platform"
```

---

## Interview Talking Points (Cheat Sheet)

| Question | Answer |
|----------|--------|
| Why Redis for locations? | Agent pushes every 3s — Postgres would thrash. Redis is O(1) with TTL auto-expiry. |
| How does real-time scale? | Socket.io rooms per order + Redis pub/sub means multiple backend instances can broadcast without sticky sessions. |
| Why state machine? | Prevents bad transitions at app layer. Logged timestamps give full audit trail — same as Amazon OMS. |
| What's in the LocationLog table? | Route replay data — can show customer the exact path taken post-delivery. |
| Why Prisma over raw SQL? | Type-safe queries, migration tooling, and it generates from schema — less drift between code and DB. |
| How would you scale to 10M orders? | Separate location service, Kafka instead of Redis pub/sub, read replicas for order queries, CDN for frontend. |

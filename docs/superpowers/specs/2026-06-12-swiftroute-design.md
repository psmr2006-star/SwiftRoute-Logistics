# SwiftRoute — Real-Time Last-Mile Delivery Platform
**Design Spec** | 2026-06-12

## Context

Resume project for IIT Ropar placement drives targeting top recruiters: Amazon, Flipkart, Walmart, Zomato, Google, DE Shaw. Built full-stack with Node.js + React.js, containerized with Docker. Demonstrates: real-time systems, event-driven architecture, state machines, maps, system design thinking.

---

## Architecture

5-container Docker Compose stack on a shared bridge network (`swiftroute_net`):

| Container | Image | Role |
|-----------|-------|------|
| `frontend` | node:20-alpine → nginx | Serves React (Vite) build |
| `backend` | node:20-alpine | Express REST API + Socket.io |
| `postgres` | postgres:16-alpine | Persistent data (ACID) |
| `redis` | redis:7-alpine | Live locations + pub/sub |
| `nginx` | nginx:alpine | Reverse proxy, WebSocket upgrades |

Nginx routes: `/api/*` → backend:5000, `/` → frontend:3000. WebSocket upgrade headers configured in nginx.conf.

```
React (3 role views)
        │
      nginx :80
     /        \
 frontend    /api → backend :5000
                  ├── PostgreSQL :5432  (orders, users, agents)
                  └── Redis :6379       (agent locations, pub/sub)
```

---

## Actors & Features

### Customer
- Register / Login (JWT)
- Place order: pickup address + drop address + package details
- Live tracking page: map with agent marker moving in real-time
- Order status timeline: pending → assigned → picked_up → in_transit → delivered
- Order history

### Delivery Agent
- Login (account created by admin)
- View assigned orders queue
- Accept order → mark picked up → mark delivered
- Continuously emits GPS coordinates via Socket.io (every 3s)

### Admin
- Dashboard: all active deliveries on a single live map
- Metrics: orders today, avg delivery time, agent utilization
- Agent management: create, activate, deactivate
- Order management: assign agent, cancel order

---

## Order State Machine

```
[PENDING] → [ASSIGNED] → [PICKED_UP] → [IN_TRANSIT] → [DELIVERED]
                ↓
           [CANCELLED]
```

Invalid transitions rejected at the API layer (controller-level guard). Each valid transition emits a `order:status` Socket.io event to the order's room.

---

## Data Models

### PostgreSQL (via Prisma ORM)

```prisma
model User {
  id            String   @id @default(uuid())
  name          String
  email         String   @unique
  passwordHash  String
  phone         String?
  role          Role     // CUSTOMER | AGENT | ADMIN
  createdAt     DateTime @default(now())
  ordersPlaced  Order[]  @relation("CustomerOrders")
  ordersAssigned Order[] @relation("AgentOrders")
}

model Order {
  id                 String      @id @default(uuid())
  customerId         String
  customer           User        @relation("CustomerOrders", fields: [customerId], references: [id])
  agentId            String?
  agent              User?       @relation("AgentOrders", fields: [agentId], references: [id])
  pickupAddress      String
  pickupLat          Float
  pickupLng          Float
  dropAddress        String
  dropLat            Float
  dropLng            Float
  status             OrderStatus @default(PENDING)
  packageDescription String?
  weightKg           Float?
  createdAt          DateTime    @default(now())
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

enum Role         { CUSTOMER AGENT ADMIN }
enum OrderStatus  { PENDING ASSIGNED PICKED_UP IN_TRANSIT DELIVERED CANCELLED }
```

### Redis (in-memory, no persistence needed)

```
agent:location:{agentId}   HASH  { lat, lng, timestamp }   TTL: 30s
```

Location written by backend on every `agent:location` socket event. Read by admin dashboard and order tracking endpoint.

---

## API Design

### Auth
```
POST /api/auth/register   { name, email, password, phone, role }
POST /api/auth/login      { email, password } → { token }
```

### Orders — Customer
```
POST   /api/orders              { pickupAddress, pickupLat, pickupLng, dropAddress, dropLat, dropLng, ... }
GET    /api/orders/:id          → order + current agent { lat, lng } from Redis
GET    /api/orders/mine         → paginated order history
```

### Orders — Agent
```
GET    /api/agent/orders              → assigned orders queue
PATCH  /api/agent/orders/:id/status  { status: PICKED_UP | IN_TRANSIT | DELIVERED }
```

### Admin
```
GET    /api/admin/orders              → all orders, filterable by status/date
GET    /api/admin/agents              → all agents + live location from Redis
POST   /api/admin/agents              → create agent account
PATCH  /api/admin/agents/:id          → activate / deactivate
PATCH  /api/admin/orders/:id/assign  { agentId }
```

### WebSocket Events
```
Client → Server:
  agent:location   { lat, lng }           (agent app emits every 3s)
  join:order       { orderId }            (customer joins order room)

Server → Client:
  location:update  { lat, lng, ts }       (broadcast to order room)
  order:status     { status, timestamp }  (broadcast to order room)
```

Flow: Agent emits location → backend writes to Redis → publishes to Redis pub/sub channel → Socket.io subscriber broadcasts to order room → customer map updates.

---

## Project Structure

```
swiftroute/
├── docker-compose.yml
├── nginx/
│   └── nginx.conf
├── backend/
│   ├── Dockerfile
│   ├── .env.example
│   ├── prisma/
│   │   └── schema.prisma
│   └── src/
│       ├── index.js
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
│       │   ├── orderStateMachine.js
│       │   └── locationService.js
│       ├── middleware/
│       │   ├── auth.js          ← JWT verify
│       │   └── roleGuard.js     ← role-based access
│       └── socket/
│           └── handlers.js      ← Socket.io event handlers
└── frontend/
    ├── Dockerfile
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── context/
        │   └── AuthContext.jsx
        ├── hooks/
        │   └── useSocket.js
        ├── pages/
        │   ├── customer/
        │   │   ├── PlaceOrder.jsx
        │   │   ├── TrackOrder.jsx   ← Leaflet map + live marker
        │   │   └── OrderHistory.jsx
        │   ├── agent/
        │   │   ├── OrderQueue.jsx
        │   │   └── ActiveDelivery.jsx
        │   └── admin/
        │       ├── Dashboard.jsx    ← all agents on one map
        │       ├── AgentManager.jsx
        │       └── OrderManager.jsx
        └── components/
            ├── LiveMap/
            │   └── LiveMap.jsx
            └── OrderCard/
                └── OrderCard.jsx
```

---

## Tech Stack

| Layer | Technology | Rationale |
|-------|-----------|-----------|
| Frontend framework | React 18 + Vite | Fast HMR, modern ecosystem |
| Maps | Leaflet.js + react-leaflet | Free, no API key, OSM tiles |
| Frontend state | React Context + useReducer | Sufficient scope, no Redux overhead |
| Backend framework | Node.js + Express | JS across stack, fast iteration |
| WebSockets | Socket.io | Built-in rooms, reconnect, WS fallback |
| ORM | Prisma | Type-safe queries, migration tooling |
| Database | PostgreSQL 16 | ACID guarantees for order state |
| Cache / Pub-Sub | Redis 7 | Sub-ms location reads, decoupled broadcast |
| Auth | JWT (jsonwebtoken) + bcrypt | Stateless, scales horizontally |
| Containerization | Docker + Docker Compose | One-command startup, reproducible env |
| Reverse proxy | Nginx | WS upgrade headers, static file serving |

---

## Interview Talking Points

1. **Why Redis for locations, not PostgreSQL?** Agent location updates arrive every 3s per agent. Writing each to Postgres would thrash the DB with high-frequency inserts on data that's immediately stale. Redis holds only the latest coordinates per agent in-memory with a TTL — reads are O(1).

2. **How does real-time scale?** Each order is a Socket.io room. Agent location publishes to a Redis pub/sub channel; any backend instance subscribed to that channel broadcasts to the room. This means the architecture supports horizontal scaling of the backend (multiple Node processes behind nginx) without sticky sessions.

3. **Why model orders as a state machine?** Prevents invalid transitions at the application layer (e.g. jumping from PENDING to DELIVERED). Every transition is logged with a timestamp, giving a full audit trail — exactly how Amazon OMS tracks order lifecycle.

4. **Why Docker Compose?** Zero-config onboarding. Any interviewer can `docker-compose up` and see the full system running. It also demonstrates understanding of service networking, environment isolation, and production-like deployment.

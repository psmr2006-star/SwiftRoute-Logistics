# SwiftRoute — Real-Time Last-Mile Delivery Platform

A full-stack logistics platform built with Node.js, React, PostgreSQL, Redis, and Socket.io. Features live GPS tracking, bundled delivery runs, OTP-based delivery confirmation, and a comprehensive admin dashboard.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite + Tailwind CSS |
| Backend | Node.js + Express + Socket.io |
| Database | PostgreSQL 16 (via Prisma ORM) |
| Cache / Pub-Sub | Redis 7 |
| Maps | Leaflet.js + OpenStreetMap (free, no API key) |
| Routing | OSRM public API (free, no API key) |
| Containerisation | Docker Compose |
| Reverse Proxy | Nginx |

---

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and running
- Ports **3000** (dev) or **3001** (prod) free on your machine

---

## Quick Start (Recommended — Docker Dev Mode)

```bash
# 1. Clone / unzip the project
cd swiftroute

# 2. First-time build (takes ~2 min, installs all deps)
make dev-build

# 3. Open the app
open http://localhost:3000
```

On startup the backend automatically:
1. Runs database migrations
2. Seeds all demo data (users, agents, orders)
3. Starts with hot-reload (Vite HMR + nodemon)

**From second run onwards:**
```bash
make dev        # starts instantly, no rebuild needed
```

---

## Production Mode (Single command)

```bash
make prod       # builds optimised frontend, serves via Nginx

open http://localhost:3001
```

---

## All Make Commands

```bash
make dev-build    # First-time dev setup (rebuilds Docker images)
make dev          # Start dev server (hot-reload, no rebuild)
make prod         # Production build + serve
make down         # Stop all containers
make simulate     # Start live agent movement simulation
make logs         # Tail backend logs
```

### Windows — `make` not available?

`make` is a Unix tool. On Windows use one of these alternatives:

**Option A — WSL (recommended)**
```bash
# Install WSL from Microsoft Store, then run the same commands:
wsl
make dev-build
```

**Option B — Run docker-compose commands directly**
```bash
# dev-build
docker-compose -f docker-compose.yml -f docker-compose.dev.yml up --build

# dev (after first build)
docker-compose -f docker-compose.yml -f docker-compose.dev.yml up

# prod
docker-compose up --build

# down
docker-compose -f docker-compose.yml -f docker-compose.dev.yml down

# simulate
docker-compose -f docker-compose.yml -f docker-compose.dev.yml exec backend npm run simulate

# logs
docker-compose -f docker-compose.yml -f docker-compose.dev.yml logs -f backend
```

**Option C — Install make via Chocolatey**
```bash
choco install make
# then use make commands normally
```

---

## Testing with Multiple Users Simultaneously

To demo the full flow (admin assigns → agent bundles → customer tracks) you need **3 separate login sessions** at the same time. Browsers share cookies so logging in as a different user in the same browser will log you out of the first.

**Recommended setup:**

| Role | Browser / Window |
|------|-----------------|
| Admin | Chrome (normal window) |
| Agent | Chrome (Incognito) → `Cmd+Shift+N` / `Ctrl+Shift+N` |
| Customer | Firefox (or another browser) |

**Or use Chrome profiles:**
1. Click your avatar top-right in Chrome → **Add** → create 3 profiles
2. Each profile has its own independent login session

**Or use browser extensions** like [SessionBox](https://sessionbox.io) that allow multiple simultaneous sessions per tab.

---

## Demo Credentials

All passwords are `1234`.

### Admin
| Username | Password |
|----------|----------|
| `admin` | `1234` |

### Agents (All agents start free — admin assigns orders during demo)
| Username | Password | Phone |
|----------|----------|-------|
| `agent1` | `1234` | +91 00000 10001 |
| `agent2` | `1234` | +91 00000 10002 |
| `agent3` | `1234` | +91 00000 10003 |
| `agent4` | `1234` | +91 00000 10004 |
| `agent5` | `1234` | +91 00000 10005 |
| `agent6` – `agent10` | `1234` | Available for assignment |

### Customers
| Username | Password |
|----------|----------|
| `user1` – `user20` | `1234` |

---

## Full Demo Walkthrough

### Step 1 — Admin assigns orders

1. Login as `admin` / `1234`
2. Go to **Orders** → filter by `PENDING`
3. Click any pending order → assign it to an agent (e.g. `agent3`)
4. Repeat to assign 2–3 orders to the same agent
5. Go to **Agents** → click `Agent 3` → see their live monitor

### Step 2 — Agent bundles and picks up

1. Open a new tab → login as `agent3` / `1234`
2. Go to **Order Queue**
3. You'll see all ASSIGNED orders with checkboxes
4. Select 2–3 orders → click **Start Bundle**
5. The BundleDelivery page opens with:
   - Optimised multi-stop route on the map
   - All orders listed as Picked Up
6. Click **Start Delivery Run** → all orders move to In Transit

### Step 3 — Live tracking (customer view)

1. Open another tab → login as the customer whose order was assigned (e.g. `user3`)
2. Go to **My Orders** → click an active order
3. You'll see:
   - Live map with the agent's route
   - A → B route to **only** their destination
   - Delivery OTP displayed prominently
4. Start the simulation in a terminal:
   ```bash
   make simulate
   ```
5. Watch the agent dot move along the actual road route in real time

### Step 4 — Deliver each package

1. Back in the agent tab (BundleDelivery page)
2. For each In Transit order, click **Deliver This Package**
3. An OTP input appears — enter the OTP shown on the customer's screen
4. Click **Confirm Delivery** → order moves to Delivered
5. Repeat for each order until bundle is complete

### Step 5 — Admin analytics

1. Back in admin tab → **Analytics**
2. See:
   - Orders per day chart (30 days)
   - Region breakdown (Delhi NCR)
   - Agent performance table
3. Click any agent row → **Agent Monitor** page
   - Live map showing agent's GPS
   - All their active order details
   - 30-day route history map
   - Orders/day and KM/day charts

---

## Architecture

```
Browser
  │
  ├── http://localhost:3000 (dev)  ← Vite dev server
  │   └── /api/* → backend:5000   ← Vite proxy
  │
  └── http://localhost:3001 (prod) ← Nginx reverse proxy
      ├── /api/*       → backend:5000
      ├── /socket.io/  → backend:5000  (WebSocket upgrade)
      └── /*           → frontend static files

Backend (Node.js + Express)
  ├── REST API   → PostgreSQL via Prisma
  ├── Socket.io  → Redis pub/sub for real-time fan-out
  └── OSRM API   → Road route calculation

PostgreSQL — persistent data (orders, users, agents)
Redis       — live agent GPS positions (TTL 10 min)
```

### Real-Time Flow

```
Agent app emits:  agent:location { lat, lng }
                         ↓
Socket.io server queries DB for ALL agent's active orders
                         ↓
Broadcasts location:update → each order's room
                         ↓
Customer watching Order #701 sees their dot move
Customer watching Order #702 sees same dot on their own map
Admin dashboard  sees all agent dots on the fleet map
```

---

## Key Features

### For Customers
- **Place orders** by dropping pins directly on the map — click to set Pickup (A) then Drop (B), addresses auto-fill via reverse geocoding, serviceable zones shown as overlays (Delhi NCR only)
- **Live tracking** — see agent's GPS dot moving on your route in real time, route drawn via OSRM (real roads)
- **Delivery OTP** — 6-digit code shown on your order page, share it verbally with the agent at delivery
- **Order history** — active and past orders separated, full timeline stepper (placed → assigned → picked up → in transit → delivered) with exact timestamps per step

### For Agents
- **Order Queue** — see all assigned orders with multi-select checkboxes
- **Bundle Delivery** — select multiple orders, start one optimised delivery run
  - Phase 1: All orders → Picked Up (bundle created)
  - Phase 2: **Start Delivery Run** → all → In Transit (bundle level)
  - Phase 3: Deliver each individually with OTP confirmation (order level)
- **My Dashboard** — KPIs, orders/day chart, km covered, 30-day route history map

### For Admin
- **Live Dashboard** — fleet map with all agent positions updating live, KPI cards, recent orders, order status breakdown
- **Order Management** — assign agents to pending orders, view/filter all orders, click any order for full detail
- **Agent Monitor** — click any agent → live GPS map + active order + customer details + 30-day performance charts + route history map
- **Analytics** — orders per day bar chart, region breakdown with progress bars, agent performance leaderboard
- **Agent Management** — create new agent accounts

### General
- **Dark / Light mode** — toggle in the sidebar (bottom left). Remembers your preference. Defaults to system theme.
- **Responsive layout** — works on large screens; optimised for desktop demo use

---

## Business Rules

| Rule | Details |
|------|---------|
| Serviceable area | Delhi NCR only (10 zones) — orders outside are rejected |
| Bundle constraint | Agent cannot start a new bundle while one is active |
| Max assigned orders | Agent can have up to 5 ASSIGNED orders waiting to bundle |
| OTP delivery | Customer sees OTP → reads it to agent → agent types it to confirm delivery |
| Agent cannot self-cancel | Agents can only advance orders forward, not cancel |
| Role security | Self-registration always creates CUSTOMER — agents created by admin only |

---

## Running the Simulation

The simulation moves agents along real Delhi road routes so the tracking demo works without a real phone:

```bash
# In a separate terminal while dev is running
make simulate
```

Output:
```
🗺️  Fetching OSRM road routes...
  Agent 3: 142 road waypoints

🚀 SwiftRoute Live Simulation
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Agent 3 → Order #701aca6c
  Open http://localhost:3000 to watch live
  Ctrl+C to stop

  Agent 3: step 12/142
```

**Prerequisites for simulation to show movement:**
The simulation only moves agents who have **active orders** (ASSIGNED, PICKED_UP, or IN_TRANSIT). The seed data pre-assigns 2–3 orders to `agent1` through `agent5`. To see movement:

1. Login as `agent3` / `1234` → Order Queue
2. Select all ASSIGNED orders → **Start Bundle** → **Start Delivery Run**
3. Orders are now IN_TRANSIT
4. Run `make simulate` in a new terminal
5. Open the customer's tracking page or the admin dashboard → watch the dot move

If the simulation prints `No agents have active orders` — go back to step 2 and ensure at least one agent has IN_TRANSIT or PICKED_UP orders.

The simulation:
- Fetches actual road routes from OSRM for each agent's active order
- Connects to Socket.io as each agent using a JWT (same as the real app)
- Emits GPS updates every 1 second — server validates ownership and status before broadcasting
- Updates Redis so the admin dashboard cold-load also shows the agent as online
- Loops the route continuously so the demo keeps running indefinitely
- `Ctrl+C` to stop cleanly

---

## Project Structure

```
swiftroute/
├── docker-compose.yml          # Production stack (5 services)
├── docker-compose.dev.yml      # Dev override (hot-reload, volume mounts)
├── Makefile                    # make dev, make prod, make simulate
├── nginx/
│   └── nginx.conf              # Reverse proxy config
├── backend/
│   ├── Dockerfile
│   ├── src/
│   │   ├── controllers/        # authController, orderController, agentController, adminController
│   │   ├── routes/             # auth, orders, agent, admin
│   │   ├── middleware/         # JWT auth, role guard
│   │   ├── services/           # orderStateMachine, locationService, serviceableAreas
│   │   └── socket/             # Socket.io handlers (location fan-out)
│   ├── prisma/
│   │   ├── schema.prisma       # DB schema (User, Order, LocationLog)
│   │   └── seed.js             # Demo data (runs on every startup)
│   └── scripts/
│       └── simulate.js         # Agent movement simulation
└── frontend/
    ├── Dockerfile              # Production (multi-stage nginx)
    ├── Dockerfile.dev          # Dev (Vite dev server)
    └── src/
        ├── components/         # LiveMap, MultiStopMap, OrderCard, OrderStepper, Icons
        ├── context/            # AuthContext, ThemeContext
        ├── hooks/              # useSocket, useSmoothedPosition
        └── pages/
            ├── admin/          # Dashboard, Orders, Agents, Analytics, AgentMonitor, OrderDetail
            ├── agent/          # OrderQueue, BundleDelivery, ActiveDelivery, AgentDashboard
            └── customer/       # OrderHistory, PlaceOrder, TrackOrder, OrderDetail
```

---

## Environment Variables

The backend reads from `backend/.env`. Default values work out of the box with Docker Compose:

```env
DATABASE_URL=postgresql://swiftroute:swiftroute@postgres:5432/swiftroute
REDIS_URL=redis://redis:6379
JWT_SECRET=change_me_in_production
PORT=5000
```

> **Note:** Change `JWT_SECRET` before deploying to any public environment.

---

## Resetting Demo Data

To wipe everything and start fresh:

```bash
# While dev containers are running
docker-compose -f docker-compose.yml -f docker-compose.dev.yml exec backend node prisma/seed.js
```

This clears all users, orders, and location logs, then reseeds with the standard demo dataset.

---

## Troubleshooting

**Page stuck loading / blank after a reseed**
The browser has a stale JWT from the old session. Run this in the browser console:
```js
localStorage.clear(); location.reload()
```
Then log in again with fresh credentials.

**Simulation says "No agents have active orders"**
The simulation only runs for agents with PICKED_UP or IN_TRANSIT orders. Go to the agent's Order Queue, select orders, click **Start Bundle**, then **Start Delivery Run**. Then rerun `make simulate`.

**Port already in use error**
```bash
make down       # stop all containers first
make dev        # then start again
```

**`make dev-build` fails with "Cannot connect to Docker daemon"**
Docker Desktop is not running. Open it from Applications and wait for the whale icon to stop animating in the menu bar.

**Frontend changes not reflecting**
In dev mode, Vite HMR handles this automatically. If it's stuck, hard-refresh: `Cmd + Shift + R` (Mac) or `Ctrl + Shift + R` (Windows).

**Backend changes not reflecting**
In dev mode, nodemon watches the `src/` directory and restarts automatically on any `.js` file save.

**`make dev-build` required after:**
- Adding new npm packages (`package.json` changed)
- Changing `prisma/schema.prisma` (new fields need client regeneration)
- Changing `Dockerfile`

**`make dev` is enough for:**
- Any `.js` or `.jsx` source file changes
- Seed script changes (run seed manually via `make simulate` or exec into container)
- Tailwind / CSS changes

---

## Interview Talking Points

| Question | Answer |
|----------|--------|
| Why Redis for GPS? | Agent emits every second. Writing to PostgreSQL would thrash the DB. Redis holds the latest position in-memory with a TTL — reads are O(1). |
| How does real-time scale? | Each order is a Socket.io room. Server fans out to all relevant rooms. Multiple backend instances could share Redis pub/sub — no sticky sessions needed. |
| Why model orders as a state machine? | Prevents invalid transitions at the app layer. Logged timestamps give full audit trail — same pattern Amazon uses for order lifecycle. |
| What's the bundle model? | Agent picks up N packages in one run. GPS broadcasts to all N order rooms simultaneously. Each customer only sees their own route. Delivery is confirmed per-order via OTP. |
| How is OTP secure? | OTP is never sent to the agent via API. Agent gets it verbally from the customer at the door. Backend validates the string before marking delivered. |
| Why Docker Compose? | Zero-config onboarding. `make dev` and the full stack is running. Shows understanding of service networking, volume mounts, and environment isolation. |

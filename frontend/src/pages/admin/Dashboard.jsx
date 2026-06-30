import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import api from '../../lib/api'
import LiveMap from '../../components/LiveMap'
import Layout from '../../components/Layout'
import { useSocket } from '../../hooks/useSocket'
import { IconTruck, IconCheck, IconUsers, IconPackage, IconMapPin } from '../../components/Icons'

const STATUS_CONFIG = {
  PENDING:    { bg: 'var(--badge-pending-bg)',   text: 'var(--badge-pending-text)',   dot: '#FBBF24' },
  ASSIGNED:   { bg: 'var(--badge-assigned-bg)',  text: 'var(--badge-assigned-text)',  dot: '#60A5FA' },
  PICKED_UP:  { bg: 'var(--badge-pickup-bg)',    text: 'var(--badge-pickup-text)',    dot: '#C084FC' },
  IN_TRANSIT: { bg: 'var(--badge-transit-bg)',   text: 'var(--badge-transit-text)',   dot: '#5BBFAD' },
  DELIVERED:  { bg: 'var(--badge-delivered-bg)', text: 'var(--badge-delivered-text)', dot: '#34D399' },
  CANCELLED:  { bg: 'var(--badge-cancelled-bg)', text: 'var(--badge-cancelled-text)', dot: '#F87171' },
}

function KpiCard({ label, value, sub, Icon, chipBg, chipText, progress }) {
  return (
    <div className="bg-[var(--color-surface)] rounded-2xl shadow-card px-5 py-4 flex flex-col justify-between gap-3">
      {/* Top row — icon + label */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: chipBg, color: chipText }}>
          <Icon className="w-4 h-4" />
        </div>
        <p className="text-xs font-semibold text-ink-secondary uppercase tracking-widest leading-tight">{label}</p>
      </div>

      {/* Number */}
      <div>
        <p className="font-display text-3xl text-ink leading-none tracking-tight">{value}</p>
        {sub && <p className="text-xs text-ink-muted mt-1">{sub}</p>}
      </div>

      {/* Progress bar */}
      {progress !== undefined && (
        <div className="h-1 rounded-full bg-[var(--color-border)] overflow-hidden">
          <div className="h-full rounded-full transition-all duration-700"
            style={{ width: `${Math.min(progress, 100)}%`, background: chipText }} />
        </div>
      )}
    </div>
  )
}

export default function Dashboard() {
  const [orders, setOrders]   = useState([])
  const [agents, setAgents]   = useState([])
  const [loading, setLoading] = useState(true)
  // Live location map: agentId → { lat, lng }
  const [liveLocations, setLiveLocations] = useState({})
  const socketRef = useSocket()

  useEffect(() => {
    Promise.all([
      api.get('/admin/orders'),
      api.get('/admin/agents'),
    ]).then(([ordersRes, agentsRes]) => {
      const agentData = agentsRes.data.data
      setOrders(ordersRes.data.data)
      setAgents(agentData)
      // Seed initial locations from Redis snapshot
      const initial = {}
      agentData.forEach(a => {
        if (a.location) initial[a.id] = { lat: a.location.lat, lng: a.location.lng }
      })
      setLiveLocations(initial)
      setLoading(false)
    })
  }, [])

  // Subscribe to live agent movements via Socket.io
  useEffect(() => {
    const socket = socketRef.current
    if (!socket) return
    socket.on('agent:moved', ({ agentId, lat, lng }) => {
      setLiveLocations(prev => ({ ...prev, [agentId]: { lat, lng } }))
    })
    return () => socket.off('agent:moved')
  }, [socketRef])

  const total     = orders.length
  const pending   = orders.filter(o => o.status === 'PENDING').length
  const active    = orders.filter(o => ['ASSIGNED','PICKED_UP','IN_TRANSIT'].includes(o.status)).length
  const delivered = orders.filter(o => o.status === 'DELIVERED').length
  const onlineAgents  = agents.filter(a => liveLocations[a.id])
  const successRate   = total > 0 ? Math.round((delivered / total) * 100) : 0

  const statusBreakdown = ['PENDING','ASSIGNED','PICKED_UP','IN_TRANSIT','DELIVERED','CANCELLED']
    .map(s => ({ status: s, count: orders.filter(o => o.status === s).length, ...STATUS_CONFIG[s] }))
    .filter(s => s.count > 0)

  const recentOrders = [...orders]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 8)

  if (loading) return (
    <Layout>
      <div className="flex items-center justify-center h-64">
        <div className="w-5 h-5 border-2 border-brand-teal border-t-transparent rounded-full animate-spin" />
      </div>
    </Layout>
  )

  return (
    <Layout>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display text-3xl text-ink">Dashboard</h1>
          <p className="text-sm text-ink-secondary mt-0.5">Live operations overview</p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/orders" className="btn-secondary text-xs py-2 px-4">View Orders</Link>
          <Link to="/admin/agents" className="btn-primary text-xs py-2 px-4">Manage Agents</Link>
        </div>
      </div>

      {/* KPI row — 4 equal cards */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <KpiCard label="Total Orders" value={total} sub={`${active} active right now`}
          Icon={IconPackage} chipBg="var(--chip-blue-bg)" chipText="var(--chip-blue-text)"
          progress={total > 0 ? 100 : 0} />
        <KpiCard label="Active Now" value={active} sub={`${pending} pending assignment`}
          Icon={IconTruck} chipBg="var(--chip-amber-bg)" chipText="var(--chip-amber-text)"
          progress={total > 0 ? (active / total) * 100 : 0} />
        <KpiCard label="Delivered" value={delivered} sub={`${successRate}% success rate`}
          Icon={IconCheck} chipBg="var(--chip-teal-bg)" chipText="var(--chip-teal-text)"
          progress={successRate} />
        <KpiCard label="Agents Online" value={`${onlineAgents.length}/${agents.length}`} sub="Live GPS active"
          Icon={IconUsers} chipBg="var(--chip-purple-bg)" chipText="var(--chip-purple-text)"
          progress={agents.length > 0 ? (onlineAgents.length / agents.length) * 100 : 0} />
      </div>

      {/* Main grid — map left (big), data right */}
      <div className="grid grid-cols-5 gap-5 mb-5">

        {/* Live map — 3/5 width, tall */}
        <div className="col-span-3 bg-[var(--color-surface)] rounded-2xl shadow-card overflow-hidden flex flex-col">
          <div className="px-5 py-4 shadow-[0_1px_0_0_var(--color-border)] flex items-center justify-between shrink-0">
            <div>
              <h2 className="font-semibold text-ink text-sm">Live Agent Map</h2>
              <p className="text-xs text-ink-muted mt-0.5">{onlineAgents.length} agent{onlineAgents.length !== 1 ? 's' : ''} active</p>
            </div>
            {onlineAgents.length > 0 && (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-teal bg-[var(--chip-teal-bg)] px-3 py-1.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-brand-teal animate-pulse" style={{ color: 'var(--chip-teal-text)' }} />
                Live
              </div>
            )}
          </div>
          <div className="flex-1 min-h-[480px]">
            {onlineAgents.length > 0
              ? <LiveMap
                  agentMarkers={onlineAgents.map(a => ({
                    lat: liveLocations[a.id].lat,
                    lng: liveLocations[a.id].lng,
                    name: a.name,
                  }))}
                  height="100%"
                />
              : (
                <div className="h-full flex flex-col items-center justify-center gap-3">
                  <IconMapPin className="w-10 h-10 text-ink-muted opacity-30" />
                  <p className="text-sm text-ink-muted">No agents online</p>
                  <p className="text-xs text-ink-muted">Run the simulation to see live tracking</p>
                </div>
              )
            }
          </div>
        </div>

        {/* Right column — 2/5 width */}
        <div className="col-span-2 flex flex-col gap-5">

          {/* Recent Orders */}
          <div className="bg-[var(--color-surface)] rounded-2xl shadow-card flex-1 flex flex-col overflow-hidden">
            <div className="px-5 py-4 shadow-[0_1px_0_0_var(--color-border)] flex items-center justify-between shrink-0">
              <h2 className="font-semibold text-ink text-sm">Recent Orders</h2>
              <Link to="/admin/orders" className="text-xs text-brand-teal font-semibold hover:text-brand-tealDark">View all →</Link>
            </div>
            <div className="divide-y divide-[var(--color-border)] overflow-auto">
              {recentOrders.length === 0 && (
                <p className="text-sm text-ink-muted text-center py-10">No orders yet</p>
              )}
              {recentOrders.map(order => {
                const cfg = STATUS_CONFIG[order.status]
                return (
                  <Link key={order.id} to={`/admin/orders/${order.id}`} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-cream/40 transition-colors block" style={{ textDecoration: 'none' }}>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-mono text-ink-muted">#{order.id.slice(0, 8)}</p>
                      <p className="text-sm font-medium text-ink truncate mt-0.5">{order.pickupAddress}</p>
                      <p className="text-xs text-ink-muted truncate">→ {order.dropAddress}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span style={{ background: cfg.bg, color: cfg.text }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap">
                        <span style={{ background: cfg.dot }} className="w-1.5 h-1.5 rounded-full" />
                        {order.status.replace('_', ' ')}
                      </span>
                      {order.agent && <span className="text-xs text-ink-muted">{order.agent.name}</span>}
                    </div>
                  </Link>
                )
              })}
            </div>
          </div>

          {/* Status breakdown + Agents side by side */}
          <div className="grid grid-cols-2 gap-4">
            {/* Status breakdown */}
            <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-4">
              <h2 className="font-semibold text-ink text-xs uppercase tracking-widest mb-3">Status</h2>
              <div className="space-y-2">
                {statusBreakdown.map(({ status, count, dot }) => (
                  <div key={status} className="flex items-center gap-2">
                    <span style={{ background: dot }} className="w-2 h-2 rounded-full shrink-0" />
                    <span className="text-xs text-ink-secondary flex-1 truncate">{status.replace('_', ' ')}</span>
                    <span className="text-xs font-bold text-ink tabular-nums">{count}</span>
                  </div>
                ))}
                {statusBreakdown.length === 0 && <p className="text-xs text-ink-muted">No data</p>}
              </div>
            </div>

            {/* Agents */}
            <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-semibold text-ink text-xs uppercase tracking-widest">Agents</h2>
                <Link to="/admin/agents" className="text-xs text-brand-teal font-semibold">Manage →</Link>
              </div>
              <div className="space-y-2.5">
                {agents.slice(0, 5).map(agent => (
                  <Link key={agent.id} to={`/admin/agents/${agent.id}`} className="flex items-center gap-2 hover:opacity-75 transition-opacity" style={{ textDecoration: 'none' }}>
                    <div className="w-6 h-6 rounded-full bg-[var(--chip-teal-bg)] flex items-center justify-center font-bold text-xs shrink-0"
                      style={{ color: 'var(--chip-teal-text)' }}>
                      {agent.name[0]}
                    </div>
                    <p className="text-xs font-medium text-ink truncate flex-1">{agent.name.split(' ')[0]}</p>
                    <span className="flex items-center gap-1 text-xs font-medium"
                      style={{ color: liveLocations[agent.id] ? '#34D399' : 'var(--color-ink-muted)' }}>
                      <span className="w-1.5 h-1.5 rounded-full"
                        style={{ background: liveLocations[agent.id] ? '#34D399' : 'var(--color-ink-muted)',
                                 animation: liveLocations[agent.id] ? 'agentPulse 2s ease-out infinite' : 'none' }} />
                      {liveLocations[agent.id] ? 'Live' : 'Off'}
                    </span>
                  </Link>
                ))}
                {agents.length === 0 && <p className="text-xs text-ink-muted">No agents</p>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  )
}

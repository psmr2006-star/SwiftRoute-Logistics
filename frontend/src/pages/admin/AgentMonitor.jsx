import { useState, useEffect } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import api from '../../lib/api'
import Layout from '../../components/Layout'
import LiveMap from '../../components/LiveMap'
import RouteHistoryMap from '../../components/RouteHistoryMap'
import { useSocket } from '../../hooks/useSocket'
import { IconArrowLeft, IconTruck, IconCheck, IconRoute, IconSpeed, IconMapPin } from '../../components/Icons'

const STATUS_CONFIG = {
  PENDING:    { bg: 'var(--badge-pending-bg)',   text: 'var(--badge-pending-text)',   label: 'Pending' },
  ASSIGNED:   { bg: 'var(--badge-assigned-bg)',  text: 'var(--badge-assigned-text)',  label: 'Assigned' },
  PICKED_UP:  { bg: 'var(--badge-pickup-bg)',    text: 'var(--badge-pickup-text)',    label: 'Picked Up' },
  IN_TRANSIT: { bg: 'var(--badge-transit-bg)',   text: 'var(--badge-transit-text)',   label: 'In Transit' },
  DELIVERED:  { bg: 'var(--badge-delivered-bg)', text: 'var(--badge-delivered-text)', label: 'Delivered' },
  CANCELLED:  { bg: 'var(--badge-cancelled-bg)', text: 'var(--badge-cancelled-text)', label: 'Cancelled' },
}

export default function AgentMonitor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const socketRef = useSocket()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [agentPos, setAgentPos] = useState(null)
  const [tab, setTab] = useState('live') // 'live' | 'history'

  useEffect(() => {
    api.get(`/admin/agents/${id}`).then(({ data }) => {
      setData(data.data)
      setLoading(false)
    })
  }, [id])

  // Subscribe to this agent's live movement
  useEffect(() => {
    const socket = socketRef.current
    if (!socket) return
    socket.on('agent:moved', ({ agentId, lat, lng }) => {
      if (agentId === id) setAgentPos([lat, lng])
    })
    return () => socket.off('agent:moved')
  }, [id, socketRef])

  if (loading || !data) return (
    <Layout>
      <div className="flex items-center justify-center h-64">
        <div className="w-5 h-5 border-2 border-brand-teal border-t-transparent rounded-full animate-spin" />
      </div>
    </Layout>
  )

  const { agent, activeOrder, history, stats, ordersPerDay } = data
  const cfg = activeOrder ? STATUS_CONFIG[activeOrder.status] : null

  return (
    <Layout>
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button onClick={() => navigate('/admin/agents')}
          className="p-2 rounded-xl hover:bg-[var(--color-surface)] transition-colors">
          <IconArrowLeft className="w-5 h-5 text-ink-secondary" />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[var(--chip-teal-bg)] flex items-center justify-center font-bold text-sm"
              style={{ color: 'var(--chip-teal-text)' }}>
              {agent.name.split(' ')[1] || agent.name[0]}
            </div>
            <div>
              <h1 className="font-display text-2xl text-ink">{agent.name}</h1>
              <p className="text-xs text-ink-secondary">{agent.email} · {agent.phone}</p>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold ml-2"
              style={{ background: agentPos ? 'var(--chip-teal-bg)' : 'var(--color-border)', color: agentPos ? 'var(--chip-teal-text)' : 'var(--color-ink-muted)' }}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: agentPos ? 'var(--color-teal)' : 'var(--color-ink-muted)', animation: agentPos ? 'agentPulse 2s infinite' : 'none' }} />
              {agentPos ? 'Live' : 'Offline'}
            </div>
          </div>
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Total Orders',   value: stats.total,       Icon: IconTruck,  chipBg: 'var(--chip-blue-bg)',   chipText: 'var(--chip-blue-text)' },
          { label: 'Delivered',      value: stats.delivered,   Icon: IconCheck,  chipBg: 'var(--chip-teal-bg)',   chipText: 'var(--chip-teal-text)' },
          { label: 'Success Rate',   value: `${stats.successRate}%`, Icon: IconSpeed, chipBg: 'var(--chip-purple-bg)', chipText: 'var(--chip-purple-text)' },
          { label: 'Total KM',       value: `${stats.totalKm} km`, Icon: IconRoute, chipBg: 'var(--chip-amber-bg)',  chipText: 'var(--chip-amber-text)' },
        ].map(({ label, value, Icon, chipBg, chipText }) => (
          <div key={label} className="bg-[var(--color-surface)] rounded-2xl shadow-card px-5 py-4">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center mb-3"
              style={{ background: chipBg, color: chipText }}>
              <Icon className="w-4 h-4" />
            </div>
            <p className="font-display text-3xl text-ink leading-none">{value}</p>
            <p className="text-xs font-semibold text-ink-secondary mt-1.5 uppercase tracking-widest">{label}</p>
          </div>
        ))}
      </div>

      {/* Tab switcher */}
      <div className="flex gap-1 p-1 bg-[var(--color-surface)] rounded-xl shadow-card mb-5 w-fit">
        {[['live', 'Live Tracking'], ['history', 'Route History']].map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)}
            className="px-5 py-2 rounded-lg text-sm font-medium transition-all"
            style={{
              background: tab === key ? 'var(--color-teal)' : 'transparent',
              color: tab === key ? 'white' : 'var(--color-ink-secondary)',
            }}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'live' && (
        <div className="grid grid-cols-5 gap-5">
          {/* Live map — 3/5 */}
          <div className="col-span-3 bg-[var(--color-surface)] rounded-2xl shadow-card overflow-hidden">
            <div className="px-5 py-3.5 shadow-[0_1px_0_0_var(--color-border)] flex items-center justify-between">
              <h2 className="font-semibold text-ink text-sm">Live Position</h2>
              {agentPos && (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-teal">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-teal animate-pulse" />
                  Updating live
                </div>
              )}
            </div>
            <div style={{ height: 440 }}>
              <LiveMap
                agentPosition={agentPos}
                pickupPosition={activeOrder ? [activeOrder.pickupLat, activeOrder.pickupLng] : null}
                dropPosition={activeOrder ? [activeOrder.dropLat, activeOrder.dropLng] : null}
                height="100%"
              />
            </div>
          </div>

          {/* Active order + recent — 2/5 */}
          <div className="col-span-2 flex flex-col gap-4">
            {/* Active order */}
            <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-5">
              <h2 className="font-semibold text-ink text-sm mb-4">Active Order</h2>
              {activeOrder ? (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-mono text-ink-muted">#{activeOrder.id.slice(0,8)}</span>
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold"
                      style={{ background: cfg?.bg, color: cfg?.text }}>
                      {cfg?.label}
                    </span>
                  </div>
                  <div className="space-y-2 mb-4">
                    <div className="flex gap-2">
                      <div className="w-5 h-5 rounded-full bg-[var(--chip-teal-bg)] flex items-center justify-center text-xs font-bold shrink-0 mt-0.5"
                        style={{ color: 'var(--chip-teal-text)' }}>A</div>
                      <div>
                        <p className="text-xs text-ink-muted">Pickup</p>
                        <p className="text-sm font-medium text-ink">{activeOrder.pickupAddress}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <div className="w-5 h-5 rounded-full bg-pastel-peach flex items-center justify-center text-xs font-bold shrink-0 mt-0.5"
                        style={{ color: '#C2622A' }}>B</div>
                      <div>
                        <p className="text-xs text-ink-muted">Drop</p>
                        <p className="text-sm font-medium text-ink">{activeOrder.dropAddress}</p>
                      </div>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-[var(--color-border)]">
                    <p className="text-xs font-semibold text-ink-secondary uppercase tracking-wide mb-2">Customer</p>
                    <p className="text-sm font-semibold text-ink">{activeOrder.customer?.name}</p>
                    <p className="text-xs text-ink-secondary">{activeOrder.customer?.phone}</p>
                    <p className="text-xs text-ink-secondary">{activeOrder.customer?.email}</p>
                  </div>
                  {activeOrder.packageDescription && (
                    <div className="mt-3 pt-3 border-t border-[var(--color-border)]">
                      <p className="text-xs text-ink-muted">Package: {activeOrder.packageDescription}</p>
                      {activeOrder.weightKg && <p className="text-xs text-ink-muted">{activeOrder.weightKg} kg</p>}
                    </div>
                  )}
                  {activeOrder.deliveryOtp && (
                    <div className="mt-3 pt-3 border-t border-[var(--color-border)]">
                      <p className="text-xs font-semibold text-ink-secondary mb-1">Delivery OTP</p>
                      <p className="font-display text-xl tracking-widest" style={{ color: 'var(--chip-amber-text)' }}>
                        {activeOrder.deliveryOtp}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-6">
                  <IconTruck className="w-8 h-8 text-ink-muted opacity-30 mx-auto mb-2" />
                  <p className="text-sm text-ink-muted">No active order</p>
                </div>
              )}
            </div>

            {/* Daily chart */}
            <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-5 flex-1">
              <h2 className="font-semibold text-ink text-sm mb-4">Orders / Day (30d)</h2>
              <ResponsiveContainer width="100%" height={140}>
                <BarChart data={ordersPerDay} barSize={6}>
                  <XAxis dataKey="date" tick={{ fontSize: 9, fill: 'var(--color-ink-muted)' }}
                    tickFormatter={d => d.slice(8)} interval={4} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: 'var(--color-ink-muted)' }} axisLine={false} tickLine={false} width={20} />
                  <Tooltip contentStyle={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 11 }} />
                  <Bar dataKey="delivered" name="Delivered" fill="#5B9E8F" radius={[3,3,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-5">
          {/* Route history map */}
          <div className="bg-[var(--color-surface)] rounded-2xl shadow-card overflow-hidden">
            <div className="px-5 py-3.5 shadow-[0_1px_0_0_var(--color-border)]">
              <h2 className="font-semibold text-ink text-sm">Route History — Last 30 Days</h2>
              <p className="text-xs text-ink-muted mt-0.5">{history.length} orders · each line is one delivery route</p>
            </div>
            <div style={{ height: 400 }}>
              <RouteHistoryMap orders={history} height="400px" />
            </div>
          </div>

          {/* Order list */}
          <div className="bg-[var(--color-surface)] rounded-2xl shadow-card overflow-hidden">
            <div className="px-5 py-3.5 shadow-[0_1px_0_0_var(--color-border)]">
              <h2 className="font-semibold text-ink text-sm">Order Timeline</h2>
            </div>
            <div className="divide-y divide-[var(--color-border)] max-h-96 overflow-auto">
              {history.map(order => {
                const c = STATUS_CONFIG[order.status]
                return (
                  <div key={order.id} className="px-5 py-3 flex items-center gap-4">
                    <div className="text-xs text-ink-muted w-24 shrink-0">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-ink truncate">{order.pickupAddress}</p>
                      <p className="text-xs text-ink-muted truncate">→ {order.dropAddress}</p>
                    </div>
                    <span className="text-xs text-ink-secondary shrink-0">{order.customer?.name}</span>
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold shrink-0"
                      style={{ background: c?.bg, color: c?.text }}>{c?.label}</span>
                  </div>
                )
              })}
              {history.length === 0 && <p className="text-sm text-ink-muted text-center py-10">No orders in last 30 days</p>}
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}

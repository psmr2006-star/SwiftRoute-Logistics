import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import api from '../../lib/api'
import Layout from '../../components/Layout'
import RouteHistoryMap from '../../components/RouteHistoryMap'
import { IconTruck, IconCheck, IconRoute, IconSpeed } from '../../components/Icons'

const STATUS_CONFIG = {
  ASSIGNED:   { bg: 'var(--badge-assigned-bg)',  text: 'var(--badge-assigned-text)',  label: 'Assigned' },
  PICKED_UP:  { bg: 'var(--badge-pickup-bg)',    text: 'var(--badge-pickup-text)',    label: 'Picked Up' },
  IN_TRANSIT: { bg: 'var(--badge-transit-bg)',   text: 'var(--badge-transit-text)',   label: 'In Transit' },
}

export default function AgentDashboard() {
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/agent/dashboard').then(({ data }) => { setData(data.data); setLoading(false) })
  }, [])

  if (loading || !data) return (
    <Layout>
      <div className="flex items-center justify-center h-64">
        <div className="w-5 h-5 border-2 border-brand-teal border-t-transparent rounded-full animate-spin" />
      </div>
    </Layout>
  )

  const { stats, ordersPerDay, activeOrder, recentHistory } = data
  const activeCfg = activeOrder ? STATUS_CONFIG[activeOrder.status] : null

  return (
    <Layout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display text-3xl text-ink">My Dashboard</h1>
          <p className="text-sm text-ink-secondary mt-0.5">Your delivery performance — last 30 days</p>
        </div>
        {activeOrder && (
          <button onClick={() => navigate(`/agent/orders/${activeOrder.id}/deliver`)} className="btn-primary">
            Continue Active Order
          </button>
        )}
      </div>

      {/* Active order banner */}
      {activeOrder && (
        <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-4 mb-5 flex items-center gap-4">
          <div className="w-2 h-12 rounded-full bg-brand-teal shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-ink-secondary uppercase tracking-wide mb-0.5">Active Order</p>
            <p className="text-sm font-semibold text-ink truncate">{activeOrder.pickupAddress} → {activeOrder.dropAddress}</p>
            <p className="text-xs text-ink-secondary">{activeOrder.customer?.name} · {activeOrder.customer?.phone}</p>
          </div>
          <span className="px-3 py-1.5 rounded-full text-xs font-semibold shrink-0"
            style={{ background: activeCfg?.bg, color: activeCfg?.text }}>
            {activeCfg?.label}
          </span>
          <div className="text-center shrink-0 px-3 py-2 rounded-xl" style={{ background: 'var(--chip-teal-bg)' }}>
            <p className="text-xs font-semibold" style={{ color: 'var(--chip-teal-text)' }}>Ask customer</p>
            <p className="text-xs" style={{ color: 'var(--chip-teal-text)', opacity: 0.8 }}>for OTP</p>
          </div>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Total Deliveries', value: stats.delivered, Icon: IconCheck, chipBg: 'var(--chip-teal-bg)',   chipText: 'var(--chip-teal-text)' },
          { label: 'Total Orders',     value: stats.total,     Icon: IconTruck, chipBg: 'var(--chip-blue-bg)',   chipText: 'var(--chip-blue-text)' },
          { label: 'Success Rate',     value: `${stats.successRate}%`, Icon: IconSpeed, chipBg: 'var(--chip-purple-bg)', chipText: 'var(--chip-purple-text)' },
          { label: 'Total KM Covered', value: `${stats.totalKm} km`, Icon: IconRoute, chipBg: 'var(--chip-amber-bg)',  chipText: 'var(--chip-amber-text)' },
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

      <div className="grid grid-cols-5 gap-5 mb-5">
        {/* Charts */}
        <div className="col-span-2 flex flex-col gap-4">
          <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-5">
            <h2 className="font-semibold text-ink text-sm mb-4">Deliveries per Day</h2>
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={ordersPerDay} barSize={8}>
                <XAxis dataKey="date" tick={{ fontSize: 9, fill: 'var(--color-ink-muted)' }}
                  tickFormatter={d => d.slice(8)} interval={4} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 9, fill: 'var(--color-ink-muted)' }} axisLine={false} tickLine={false} width={20} />
                <Tooltip contentStyle={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 11 }} />
                <Bar dataKey="delivered" name="Delivered" fill="#5B9E8F" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-5">
            <h2 className="font-semibold text-ink text-sm mb-4">KM Covered per Day</h2>
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={ordersPerDay} barSize={8}>
                <XAxis dataKey="date" tick={{ fontSize: 9, fill: 'var(--color-ink-muted)' }}
                  tickFormatter={d => d.slice(8)} interval={4} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 9, fill: 'var(--color-ink-muted)' }} axisLine={false} tickLine={false} width={24} />
                <Tooltip contentStyle={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 11 }} />
                <Bar dataKey="km" name="KM" fill="#7B68B5" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Route history map */}
        <div className="col-span-3 bg-[var(--color-surface)] rounded-2xl shadow-card overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 shadow-[0_1px_0_0_var(--color-border)] shrink-0">
            <h2 className="font-semibold text-ink text-sm">Route History — Last 30 Days</h2>
            <p className="text-xs text-ink-muted mt-0.5">{recentHistory.length} orders · each line is one delivery</p>
          </div>
          <div className="flex-1 min-h-[340px]">
            <RouteHistoryMap orders={recentHistory} height="100%" />
          </div>
        </div>
      </div>

      {/* Recent orders */}
      <div className="bg-[var(--color-surface)] rounded-2xl shadow-card overflow-hidden">
        <div className="px-5 py-4 shadow-[0_1px_0_0_var(--color-border)] flex items-center justify-between">
          <h2 className="font-semibold text-ink text-sm">Recent Orders</h2>
          <Link to="/agent/orders" className="text-xs text-brand-teal font-semibold">Active queue →</Link>
        </div>
        <div className="divide-y divide-[var(--color-border)] max-h-72 overflow-auto">
          {recentHistory.slice(0, 20).map(order => {
            const sc = { DELIVERED: { bg: 'var(--badge-delivered-bg)', text: 'var(--badge-delivered-text)', label: 'Delivered' }, CANCELLED: { bg: 'var(--badge-cancelled-bg)', text: 'var(--badge-cancelled-text)', label: 'Cancelled' }, IN_TRANSIT: { bg: 'var(--badge-transit-bg)', text: 'var(--badge-transit-text)', label: 'In Transit' }, PICKED_UP: { bg: 'var(--badge-pickup-bg)', text: 'var(--badge-pickup-text)', label: 'Picked Up' }, ASSIGNED: { bg: 'var(--badge-assigned-bg)', text: 'var(--badge-assigned-text)', label: 'Assigned' } }
            const c = sc[order.status]
            return (
              <div key={order.id} className="px-5 py-3 flex items-center gap-4">
                <p className="text-xs text-ink-muted w-24 shrink-0">{new Date(order.createdAt).toLocaleDateString()}</p>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-ink truncate">{order.pickupAddress} → {order.dropAddress}</p>
                  {order.customer?.name && <p className="text-xs text-ink-muted">{order.customer.name} · {order.customer.phone}</p>}
                </div>
                {c && <span className="px-2.5 py-1 rounded-full text-xs font-semibold shrink-0" style={{ background: c.bg, color: c.text }}>{c.label}</span>}
              </div>
            )
          })}
        </div>
      </div>
    </Layout>
  )
}

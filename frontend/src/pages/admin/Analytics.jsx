import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts'
import api from '../../lib/api'
import Layout from '../../components/Layout'

const REGION_COLORS = ['#5B9E8F','#7B68B5','#E8845A','#4A90D9','#E8607A','#34D399','#FBBF24','#60A5FA','#C084FC','#F87171']

export default function Analytics() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/admin/analytics').then(({ data }) => { setData(data.data); setLoading(false) })
  }, [])

  if (loading || !data) return (
    <Layout>
      <div className="flex items-center justify-center h-64">
        <div className="w-5 h-5 border-2 border-brand-teal border-t-transparent rounded-full animate-spin" />
      </div>
    </Layout>
  )

  const { ordersPerDay, ordersPerRegion, agentPerf, statusSummary, totalOrders } = data

  const successRate = totalOrders > 0
    ? Math.round(((statusSummary.DELIVERED || 0) / totalOrders) * 100)
    : 0

  return (
    <Layout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display text-3xl text-ink">Analytics</h1>
          <p className="text-sm text-ink-secondary mt-0.5">Historical performance — last 30 days</p>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-5 gap-4 mb-6">
        {[
          { label: 'Total Orders',   value: totalOrders,                    color: 'var(--chip-blue-text)',   bg: 'var(--chip-blue-bg)' },
          { label: 'Delivered',      value: statusSummary.DELIVERED || 0,   color: 'var(--chip-teal-text)',   bg: 'var(--chip-teal-bg)' },
          { label: 'Pending',        value: statusSummary.PENDING || 0,     color: 'var(--chip-amber-text)',  bg: 'var(--chip-amber-bg)' },
          { label: 'Cancelled',      value: statusSummary.CANCELLED || 0,   color: 'var(--chip-red-text)',    bg: 'var(--chip-red-bg)' },
          { label: 'Success Rate',   value: `${successRate}%`,              color: 'var(--chip-purple-text)', bg: 'var(--chip-purple-bg)' },
        ].map(({ label, value, color, bg }) => (
          <div key={label} className="bg-[var(--color-surface)] rounded-2xl shadow-card p-5">
            <p className="font-display text-3xl text-ink leading-none">{value}</p>
            <p className="text-xs font-semibold text-ink-secondary mt-2 uppercase tracking-widest">{label}</p>
            <div className="h-1 rounded-full mt-3" style={{ background: bg }}>
              <div className="h-full w-full rounded-full" style={{ background: color, opacity: 0.6 }} />
            </div>
          </div>
        ))}
      </div>

      {/* Orders per day chart */}
      <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-6 mb-5">
        <h2 className="font-semibold text-ink text-sm mb-6">Orders per Day (Last 30 Days)</h2>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={ordersPerDay} barSize={12} barGap={2}>
            <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'var(--color-ink-muted)' }}
              tickFormatter={d => d.slice(5)} interval={4} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 10, fill: 'var(--color-ink-muted)' }} axisLine={false} tickLine={false} width={28} />
            <Tooltip
              contentStyle={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 12, fontSize: 12 }}
              labelFormatter={d => `Date: ${d}`}
            />
            <Bar dataKey="delivered" name="Delivered" fill="#5B9E8F" radius={[4,4,0,0]} />
            <Bar dataKey="cancelled" name="Cancelled" fill="#F87171" radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-3 gap-5 mb-5">
        {/* Region breakdown */}
        <div className="col-span-2 bg-[var(--color-surface)] rounded-2xl shadow-card p-5">
          <h2 className="font-semibold text-ink text-sm mb-5">Orders by Region</h2>
          <div className="space-y-3">
            {ordersPerRegion.slice(0, 10).map((r, i) => {
              const pct = totalOrders > 0 ? Math.round((r.total / totalOrders) * 100) : 0
              return (
                <div key={r.name} className="flex items-center gap-3">
                  <span className="text-xs font-medium text-ink w-36 shrink-0 truncate">{r.name}</span>
                  <div className="flex-1 h-2 rounded-full bg-[var(--color-border)] overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-700"
                      style={{ width: `${pct}%`, background: REGION_COLORS[i % REGION_COLORS.length] }} />
                  </div>
                  <span className="text-xs font-bold text-ink w-8 text-right tabular-nums">{r.total}</span>
                  <span className="text-xs text-ink-muted w-10 text-right tabular-nums">{pct}%</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Status pie */}
        <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-5">
          <h2 className="font-semibold text-ink text-sm mb-4">Status Breakdown</h2>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={[
                { name: 'Delivered',  value: statusSummary.DELIVERED  || 0, color: '#5B9E8F' },
                { name: 'Cancelled',  value: statusSummary.CANCELLED  || 0, color: '#F87171' },
                { name: 'Active',     value: (statusSummary.IN_TRANSIT || 0) + (statusSummary.PICKED_UP || 0) + (statusSummary.ASSIGNED || 0), color: '#FBBF24' },
                { name: 'Pending',    value: statusSummary.PENDING    || 0, color: '#8A9BAB' },
              ]} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value">
                {[{ color: '#5B9E8F' },{ color: '#F87171' },{ color: '#FBBF24' },{ color: '#8A9BAB' }].map((e, i) => (
                  <Cell key={i} fill={e.color} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12 }} />
              <Legend iconSize={8} iconType="circle" wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Agent performance */}
      <div className="bg-[var(--color-surface)] rounded-2xl shadow-card overflow-hidden">
        <div className="px-5 py-4 shadow-[0_1px_0_0_var(--color-border)]">
          <h2 className="font-semibold text-ink text-sm">Agent Performance</h2>
        </div>
        <div className="divide-y divide-[var(--color-border)]">
          {agentPerf.map((agent, i) => {
            const rate = agent.total > 0 ? Math.round((agent.delivered / agent.total) * 100) : 0
            return (
              <Link key={agent.id} to={`/admin/agents/${agent.id}`} className="px-5 py-3.5 flex items-center gap-4 hover:bg-cream/40 transition-colors" style={{ textDecoration: 'none' }}>
                <span className="text-xs text-ink-muted w-5 tabular-nums">{i + 1}</span>
                <div className="w-7 h-7 rounded-full bg-[var(--chip-teal-bg)] flex items-center justify-center font-bold text-xs shrink-0"
                  style={{ color: 'var(--chip-teal-text)' }}>
                  {agent.name.split(' ')[1] || agent.name[0]}
                </div>
                <span className="text-sm font-medium text-ink flex-1">{agent.name}</span>
                <div className="flex items-center gap-6 text-xs tabular-nums">
                  <span className="text-ink-secondary">{agent.total} orders</span>
                  <span style={{ color: '#5B9E8F' }}>{agent.delivered} delivered</span>
                  <span style={{ color: '#F87171' }}>{agent.cancelled} cancelled</span>
                  <div className="w-20 h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${rate}%`, background: rate > 70 ? '#5B9E8F' : rate > 40 ? '#FBBF24' : '#F87171' }} />
                  </div>
                  <span className="font-semibold text-ink">{rate}%</span>
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </Layout>
  )
}

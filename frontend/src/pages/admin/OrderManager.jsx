import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../lib/api'
import Layout from '../../components/Layout'

const STATUS_CONFIG = {
  PENDING:    { bg: 'var(--badge-pending-bg)',   text: 'var(--badge-pending-text)' },
  ASSIGNED:   { bg: 'var(--badge-assigned-bg)',  text: 'var(--badge-assigned-text)' },
  PICKED_UP:  { bg: 'var(--badge-pickup-bg)',    text: 'var(--badge-pickup-text)' },
  IN_TRANSIT: { bg: 'var(--badge-transit-bg)',   text: 'var(--badge-transit-text)' },
  DELIVERED:  { bg: 'var(--badge-delivered-bg)', text: 'var(--badge-delivered-text)' },
  CANCELLED:  { bg: 'var(--badge-cancelled-bg)', text: 'var(--badge-cancelled-text)' },
}

export default function OrderManager() {
  const navigate = useNavigate()
  const [orders, setOrders]   = useState([])
  const [agents, setAgents]   = useState([])
  const [filter, setFilter]   = useState('')
  const [search, setSearch]   = useState('')

  useEffect(() => { api.get('/admin/agents').then(({ data }) => setAgents(data.data)) }, [])
  useEffect(() => {
    const url = filter ? `/admin/orders?status=${filter}` : '/admin/orders'
    api.get(url).then(({ data }) => setOrders(data.data))
  }, [filter])

  // Client-side search by order ID or customer name
  const filtered = search.trim()
    ? orders.filter(o =>
        o.id.toLowerCase().includes(search.toLowerCase()) ||
        (o.customer?.name || '').toLowerCase().includes(search.toLowerCase()) ||
        (o.customer?.email || '').toLowerCase().includes(search.toLowerCase())
      )
    : orders

  const [assignError, setAssignError] = useState('')

  async function assign(orderId, agentId, selectEl) {
    setAssignError('')
    try {
      const { data } = await api.patch(`/admin/orders/${orderId}/assign`, { agentId })
      setOrders(os => os.map(o => o.id === orderId
        ? { ...o, ...data.data, customer: o.customer, agent: agents.find(a => a.id === agentId) }
        : o))
    } catch (err) {
      const msg = err.response?.data?.error || 'Assignment failed'
      setAssignError(msg)
      if (selectEl) selectEl.value = '' // reset dropdown
      setTimeout(() => setAssignError(''), 4000)
    }
  }

  return (
    <Layout>
      {assignError && (
        <div className="mb-4 px-4 py-3 rounded-xl text-sm font-medium"
          style={{ background: 'var(--badge-cancelled-bg)', color: 'var(--badge-cancelled-text)' }}>
          ⚠ {assignError}
        </div>
      )}

      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="font-display text-3xl text-ink">Orders</h1>
          <p className="text-ink-secondary text-sm mt-1">
            {filtered.length}{filtered.length !== orders.length ? ` of ${orders.length}` : ''} order{orders.length !== 1 ? 's' : ''}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="text"
            placeholder="Search by order ID or customer..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="input-field w-72 py-2"
          />
          <select value={filter} onChange={e => setFilter(e.target.value)} className="input-field w-auto">
            <option value="">All Status</option>
            {['PENDING','ASSIGNED','PICKED_UP','IN_TRANSIT','DELIVERED','CANCELLED'].map(s => (
              <option key={s} value={s}>{s.replace('_', ' ')}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {filtered.length === 0 && (
          <div className="col-span-2 card text-center py-12">
            <p className="text-ink-secondary text-sm">
              {search ? `No orders matching "${search}"` : 'No orders match the selected filter'}
            </p>
          </div>
        )}
        {filtered.map(order => {
          const cfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.PENDING
          return (
            <div key={order.id} onClick={() => navigate('/admin/orders/' + order.id)} className="bg-[var(--color-surface)] rounded-2xl shadow-card hover:shadow-card-hover transition-all duration-200 p-5 flex flex-col gap-3 cursor-pointer">
              {/* Top: ID + status */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-ink-muted font-mono">#{order.id.slice(0, 8)}</span>
                  {order.customer && <span className="text-xs font-semibold text-ink">· {order.customer.name}</span>}
                </div>
                <span style={{ background: cfg.bg, color: cfg.text }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold">
                  {order.status.replace('_', ' ')}
                </span>
              </div>

              {/* Addresses */}
              <div>
                <p className="text-sm font-semibold text-ink">{order.pickupAddress}</p>
                <p className="text-sm text-ink-secondary mt-0.5">↓ {order.dropAddress}</p>
              </div>

              {/* Meta */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs text-ink-muted">
                  <span>{new Date(order.createdAt).toLocaleDateString()}</span>
                  {order.agent && <span className="text-brand-teal font-medium">· {order.agent.name}</span>}
                </div>
                {order.status === 'PENDING' && agents.length > 0 && (
                  <select defaultValue=""
                    onClick={e => e.stopPropagation()}
                    onChange={e => { if (e.target.value) assign(order.id, e.target.value, e.target) }}
                    className="text-xs border border-[var(--color-border)] rounded-xl px-3 py-1.5 bg-[var(--color-surface)] text-ink focus:outline-none focus:ring-2">
                    <option value="" disabled>Assign agent</option>
                    {agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </Layout>
  )
}

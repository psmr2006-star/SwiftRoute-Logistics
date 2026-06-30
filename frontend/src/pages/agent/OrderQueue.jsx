import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../lib/api'
import Layout from '../../components/Layout'
import { IconTruck, IconBox, IconCheck } from '../../components/Icons'

const STATUS_CONFIG = {
  ASSIGNED:   { bg: 'var(--badge-assigned-bg)',  text: 'var(--badge-assigned-text)',  label: 'Assigned' },
  PICKED_UP:  { bg: 'var(--badge-pickup-bg)',    text: 'var(--badge-pickup-text)',    label: 'Picked Up' },
  IN_TRANSIT: { bg: 'var(--badge-transit-bg)',   text: 'var(--badge-transit-text)',   label: 'In Transit' },
}

export default function OrderQueue() {
  const navigate = useNavigate()
  const [orders, setOrders]       = useState([])
  const [selected, setSelected]   = useState(new Set())
  const [loading, setLoading]     = useState(true)
  const [bundling, setBundling]   = useState(false)
  const [error, setError]         = useState('')

  useEffect(() => {
    api.get('/agent/orders').then(({ data }) => { setOrders(data.data); setLoading(false) })
  }, [])

  const assignedOrders   = orders.filter(o => o.status === 'ASSIGNED')
  const activeOrders     = orders.filter(o => ['PICKED_UP','IN_TRANSIT'].includes(o.status))

  function toggleSelect(id) {
    setSelected(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  function selectAll() {
    setSelected(new Set(assignedOrders.map(o => o.id)))
  }

  function clearSelect() { setSelected(new Set()) }

  async function pickUpBundle() {
    if (!selected.size) return
    setBundling(true)
    setError('')
    try {
      const { data } = await api.post('/agent/bundle', { orderIds: [...selected] })
      // Navigate to bundle delivery view
      navigate('/agent/bundle/active', { state: { bundleData: data.data } })
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to start bundle')
      setBundling(false)
    }
  }

  if (loading) return (
    <Layout>
      <div className="flex items-center justify-center h-64">
        <div className="w-5 h-5 border-2 border-brand-teal border-t-transparent rounded-full animate-spin" />
      </div>
    </Layout>
  )

  return (
    <Layout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display text-3xl text-ink">Order Queue</h1>
          <p className="text-ink-secondary text-sm mt-1">
            {assignedOrders.length} to pick up · {activeOrders.length} in progress
          </p>
        </div>
        <button onClick={() => navigate('/agent/dashboard')} className="btn-secondary text-sm">
          My Dashboard
        </button>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 rounded-xl text-sm font-medium"
          style={{ background: 'var(--badge-cancelled-bg)', color: 'var(--badge-cancelled-text)' }}>
          {error}
        </div>
      )}

      {/* ── ASSIGNED orders — selectable for bundle pickup ─────────── */}
      {assignedOrders.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-semibold text-ink-secondary uppercase tracking-widest">
              Ready to Pick Up — {assignedOrders.length}
            </h2>
            <div className="flex items-center gap-2">
              {selected.size > 0 && (
                <button onClick={clearSelect} className="text-xs text-ink-secondary hover:text-ink px-3 py-1.5 rounded-lg border border-[var(--color-border)] transition-colors">
                  Clear
                </button>
              )}
              <button onClick={selectAll} className="text-xs text-brand-teal font-semibold hover:text-brand-tealDark px-3 py-1.5 rounded-lg border border-brand-teal/30 bg-[var(--chip-teal-bg)] transition-colors">
                Select All
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4">
            {assignedOrders.map(order => {
              const isSelected = selected.has(order.id)
              return (
                <div key={order.id}
                  onClick={() => toggleSelect(order.id)}
                  className="bg-[var(--color-surface)] rounded-2xl shadow-card p-4 cursor-pointer transition-all duration-150 select-none"
                  style={{
                    outline: isSelected ? '2px solid var(--color-teal)' : '2px solid transparent',
                    transform: isSelected ? 'scale(0.99)' : 'scale(1)',
                  }}>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2.5">
                      {/* Checkbox */}
                      <div className="w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-all"
                        style={{
                          background: isSelected ? 'var(--color-teal)' : 'transparent',
                          borderColor: isSelected ? 'var(--color-teal)' : 'var(--color-border)',
                        }}>
                        {isSelected && <IconCheck className="w-3 h-3 text-white" />}
                      </div>
                      <span className="text-xs text-ink-muted font-mono">#{order.id.slice(0,8)}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold"
                      style={{ background: STATUS_CONFIG.ASSIGNED.bg, color: STATUS_CONFIG.ASSIGNED.text }}>
                      Assigned
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-ink leading-snug">{order.pickupAddress}</p>
                  <p className="text-xs text-ink-secondary mt-1 flex items-center gap-1">
                    <span className="text-ink-muted">↓</span>{order.dropAddress}
                  </p>
                  {order.packageDescription && (
                    <p className="text-xs text-ink-muted mt-2">{order.packageDescription} · {order.weightKg} kg</p>
                  )}
                </div>
              )
            })}
          </div>

          {/* Bundle pickup CTA */}
          {selected.size > 0 && (
            <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-ink">
                  {selected.size} order{selected.size > 1 ? 's' : ''} selected for pickup
                </p>
                <p className="text-xs text-ink-secondary mt-0.5">
                  All will be marked as Picked Up simultaneously
                </p>
              </div>
              <button
                onClick={pickUpBundle}
                disabled={bundling}
                className="btn-primary flex items-center gap-2 shrink-0"
              >
                <IconBox className="w-4 h-4" />
                {bundling ? 'Picking up...' : `Pick Up ${selected.size > 1 ? 'Bundle' : 'Order'}`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── IN PROGRESS orders ─────────────────────────────────────── */}
      {activeOrders.length > 0 && (
        <div>
          <h2 className="text-xs font-semibold text-ink-secondary uppercase tracking-widest mb-3">
            In Progress — {activeOrders.length}
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {activeOrders.map(order => {
              const cfg = STATUS_CONFIG[order.status]
              const ACTION = { PICKED_UP: 'Mark In Transit →', IN_TRANSIT: 'Complete Delivery →' }
              return (
                <div key={order.id}
                  onClick={() => navigate(`/agent/orders/${order.id}/deliver`)}
                  className="bg-[var(--color-surface)] rounded-2xl shadow-card p-4 cursor-pointer hover:shadow-card-hover hover:-translate-y-0.5 transition-all duration-150">
                  {/* Status accent line */}
                  <div className="h-0.5 w-full mb-3 rounded-full"
                    style={{ background: order.status === 'IN_TRANSIT' ? '#5BBFAD' : '#C084FC' }} />
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs text-ink-muted font-mono">#{order.id.slice(0,8)}</span>
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold"
                      style={{ background: cfg.bg, color: cfg.text }}>{cfg.label}</span>
                  </div>
                  <p className="text-sm font-semibold text-ink leading-snug">{order.pickupAddress}</p>
                  <p className="text-xs text-ink-secondary mt-1 flex items-center gap-1">
                    <span className="text-ink-muted">↓</span>{order.dropAddress}
                  </p>
                  <div className="mt-3 flex items-center justify-center gap-1.5 w-full py-2 rounded-xl text-xs font-semibold"
                    style={{ background: 'var(--color-teal)', color: 'white' }}>
                    <IconTruck className="w-3.5 h-3.5" />
                    {ACTION[order.status]}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {orders.length === 0 && (
        <div className="bg-[var(--color-surface)] rounded-2xl shadow-card text-center py-16">
          <div className="w-12 h-12 rounded-xl bg-[var(--chip-teal-bg)] flex items-center justify-center mx-auto mb-4">
            <IconTruck className="w-6 h-6" style={{ color: 'var(--chip-teal-text)' }} />
          </div>
          <h3 className="font-display text-xl text-ink mb-2">No active orders</h3>
          <p className="text-ink-secondary text-sm">New assignments will appear here</p>
        </div>
      )}
    </Layout>
  )
}

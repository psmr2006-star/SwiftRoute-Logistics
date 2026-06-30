import { useState, useEffect } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import api from '../../lib/api'
import Layout from '../../components/Layout'
import MultiStopMap from '../../components/MultiStopMap'
import OrderStepper from '../../components/OrderStepper'
import { useSocket } from '../../hooks/useSocket'
import { useSmoothedPosition } from '../../hooks/useSmoothedPosition'
import { IconArrowLeft } from '../../components/Icons'

const STATUS_CONFIG = {
  PENDING:    { bg: 'var(--badge-pending-bg)',   text: 'var(--badge-pending-text)',   label: 'Pending',    dot: '#FBBF24' },
  ASSIGNED:   { bg: 'var(--badge-assigned-bg)',  text: 'var(--badge-assigned-text)',  label: 'Assigned',   dot: '#60A5FA' },
  PICKED_UP:  { bg: 'var(--badge-pickup-bg)',    text: 'var(--badge-pickup-text)',    label: 'Picked Up',  dot: '#C084FC' },
  IN_TRANSIT: { bg: 'var(--badge-transit-bg)',   text: 'var(--badge-transit-text)',   label: 'In Transit', dot: '#5BBFAD' },
  DELIVERED:  { bg: 'var(--badge-delivered-bg)', text: 'var(--badge-delivered-text)', label: 'Delivered',  dot: '#34D399' },
  CANCELLED:  { bg: 'var(--badge-cancelled-bg)', text: 'var(--badge-cancelled-text)', label: 'Cancelled',  dot: '#F87171' },
}

export default function AdminOrderDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const socketRef = useSocket()
  const [order, setOrder]   = useState(null)
  const [agents, setAgents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError]   = useState('')
  const [rawAgentPos, setRawAgentPos] = useState(null)
  const agentPos = useSmoothedPosition(rawAgentPos, 850)

  useEffect(() => {
    Promise.all([
      api.get(`/orders/${id}`),
      api.get('/admin/agents'),
    ]).then(([orderRes, agentsRes]) => {
      const o = orderRes.data.data
      setOrder(o)
      setAgents(agentsRes.data.data)
      // Only show live agent position for active orders
      const active = ['ASSIGNED','PICKED_UP','IN_TRANSIT'].includes(o.status)
      if (active && o.agentLocation) setRawAgentPos([o.agentLocation.lat, o.agentLocation.lng])
      setLoading(false)
    })
  }, [id])

  useEffect(() => {
    const socket = socketRef.current
    if (!socket) return
    socket.emit('join:order', { orderId: id })
    socket.on('location:update', ({ lat, lng }) => setRawAgentPos([lat, lng]))
    socket.on('order:status', ({ status }) => setOrder(o => o ? { ...o, status } : o))
    return () => { socket.off('location:update'); socket.off('order:status') }
  }, [id, socketRef])

  async function assign(agentId) {
    setError('')
    try {
      const { data } = await api.patch(`/admin/orders/${id}/assign`, { agentId })
      setOrder(o => ({ ...o, ...data.data }))
    } catch (err) {
      setError(err.response?.data?.error || 'Assignment failed')
    }
  }

  async function changeStatus(status) {
    setError('')
    try {
      const { data } = await api.patch(`/admin/orders/${id}/status`, { status })
      setOrder(o => ({ ...o, ...data.data }))
    } catch (err) {
      setError(err.response?.data?.error || 'Status update failed')
    }
  }

  if (loading) return (
    <Layout>
      <div className="flex items-center justify-center h-64">
        <div className="w-5 h-5 border-2 border-brand-teal border-t-transparent rounded-full animate-spin" />
      </div>
    </Layout>
  )

  if (!order) return <Layout><p className="text-ink-muted">Order not found</p></Layout>

  const cfg      = STATUS_CONFIG[order.status] || STATUS_CONFIG.PENDING
  const isActive = ['ASSIGNED','PICKED_UP','IN_TRANSIT'].includes(order.status)

  return (
    <Layout>
      {/* Header */}
      <div className="flex items-center gap-3 mb-5">
        <button onClick={() => navigate('/admin/orders')}
          className="p-2 rounded-xl hover:bg-[var(--color-surface)] transition-colors">
          <IconArrowLeft className="w-5 h-5 text-ink-secondary" />
        </button>
        <div className="flex-1">
          <h1 className="font-display text-2xl text-ink">Order #{order.id.slice(0, 8)}</h1>
          <p className="text-xs text-ink-muted mt-0.5">{new Date(order.createdAt).toLocaleString()}</p>
        </div>
        <span className="px-4 py-2 rounded-full text-sm font-semibold"
          style={{ background: cfg.bg, color: cfg.text }}>
          <span style={{ background: cfg.dot }} className="inline-block w-2 h-2 rounded-full mr-2" />
          {cfg.label}
        </span>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 rounded-xl text-sm font-medium"
          style={{ background: 'var(--badge-cancelled-bg)', color: 'var(--badge-cancelled-text)' }}>
          {error}
        </div>
      )}

      {/* Map */}
      <div className="bg-[var(--color-surface)] rounded-2xl shadow-card overflow-hidden mb-4">
        <div className="px-5 py-3 shadow-[0_1px_0_0_var(--color-border)] flex items-center justify-between">
          <h2 className="font-semibold text-ink text-sm">Live Tracking Map</h2>
          {agentPos && isActive && (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-teal">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-teal animate-pulse" />
              Agent location live
            </div>
          )}
        </div>
        <div style={{ height: 420 }}>
          <MultiStopMap
            orderId={id}
            agentPosition={isActive ? agentPos : null}
            height="100%"
          />
        </div>
      </div>

      {/* Horizontal stepper */}
      <div className="mb-5">
        <OrderStepper order={order} />
      </div>

      {/* 3-column info grid — stretch so all columns share same height */}
      <div className="grid grid-cols-3 gap-4 items-stretch">

        {/* Route */}
        <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-5 h-full">
          <h2 className="text-xs font-semibold text-ink-secondary uppercase tracking-widest mb-4">Route</h2>
          <div className="space-y-4">
            <div className="flex gap-3">
              <div className="w-6 h-6 rounded-full bg-[var(--chip-teal-bg)] flex items-center justify-center font-bold text-xs shrink-0 mt-0.5"
                style={{ color: 'var(--chip-teal-text)' }}>A</div>
              <div className="min-w-0">
                <p className="text-xs text-ink-muted mb-0.5">Pickup</p>
                <p className="text-sm font-semibold text-ink">{order.pickupAddress}</p>
                <p className="text-xs text-ink-muted font-mono mt-0.5">{order.pickupLat?.toFixed(4)}, {order.pickupLng?.toFixed(4)}</p>
              </div>
            </div>
            <div className="ml-3 w-px h-3 bg-[var(--color-border)]" />
            <div className="flex gap-3">
              <div className="w-6 h-6 rounded-full bg-pastel-peach flex items-center justify-center font-bold text-xs shrink-0 mt-0.5"
                style={{ color: '#C2622A' }}>B</div>
              <div className="min-w-0">
                <p className="text-xs text-ink-muted mb-0.5">Drop</p>
                <p className="text-sm font-semibold text-ink">{order.dropAddress}</p>
                <p className="text-xs text-ink-muted font-mono mt-0.5">{order.dropLat?.toFixed(4)}, {order.dropLng?.toFixed(4)}</p>
              </div>
            </div>
          </div>
          {order.region && (
            <p className="text-xs text-ink-muted mt-4 pt-3 border-t border-[var(--color-border)]">
              Region: {order.region}
            </p>
          )}
        </div>

        {/* Package + OTP */}
        <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-5 h-full">
          <h2 className="text-xs font-semibold text-ink-secondary uppercase tracking-widest mb-4">Package</h2>
          <div className="space-y-3">
            {order.packageDescription && (
              <div className="flex justify-between items-center">
                <span className="text-xs text-ink-muted">Description</span>
                <span className="text-xs font-semibold text-ink">{order.packageDescription}</span>
              </div>
            )}
            {order.weightKg && (
              <div className="flex justify-between items-center">
                <span className="text-xs text-ink-muted">Weight</span>
                <span className="text-xs font-semibold text-ink">{order.weightKg} kg</span>
              </div>
            )}
            {order.otpVerified !== undefined && (
              <div className="flex justify-between items-center">
                <span className="text-xs text-ink-muted">OTP Verified</span>
                <span className="text-xs font-semibold" style={{ color: order.otpVerified ? '#34D399' : 'var(--color-ink-muted)' }}>
                  {order.otpVerified ? 'Yes' : 'No'}
                </span>
              </div>
            )}
          </div>

          {order.deliveryOtp && (
            <div className="mt-4 pt-4 border-t border-[var(--color-border)]">
              <p className="text-xs text-ink-muted mb-1">Delivery OTP</p>
              <p className="font-display text-2xl tracking-[0.25em]" style={{ color: 'var(--color-teal)' }}>
                {order.deliveryOtp}
              </p>
            </div>
          )}

          {/* Admin status override */}
          <div className="mt-4 pt-4 border-t border-[var(--color-border)]">
            <p className="text-xs font-semibold text-ink-secondary uppercase tracking-wide mb-2">Override Status</p>
            <select
              defaultValue=""
              onChange={e => { if (e.target.value) changeStatus(e.target.value); e.target.value = '' }}
              className="input-field text-xs"
            >
              <option value="" disabled>Change status to...</option>
              {['PENDING','ASSIGNED','PICKED_UP','IN_TRANSIT','DELIVERED','CANCELLED']
                .filter(s => s !== order.status)
                .map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)
              }
            </select>
          </div>

          {/* Assign agent for pending */}
          {order.status === 'PENDING' && agents.length > 0 && (
            <div className="mt-4 pt-4 border-t border-[var(--color-border)]">
              <p className="text-xs text-ink-muted mb-2">Assign Agent</p>
              <select defaultValue=""
                onChange={e => e.target.value && assign(e.target.value)}
                className="input-field text-xs">
                <option value="" disabled>Select agent</option>
                {agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
          )}
        </div>

        {/* Customer + Agent — flex column so they stretch to match Route/Package height */}
        <div className="flex flex-col gap-3">
          <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-5 flex-1">
            <h2 className="text-xs font-semibold text-ink-secondary uppercase tracking-widest mb-3">Customer</h2>
            {order.customer ? (
              <div>
                <p className="text-sm font-semibold text-ink">{order.customer.name}</p>
                <p className="text-xs text-ink-secondary mt-1">{order.customer.email}</p>
                <p className="text-xs text-ink-secondary">{order.customer.phone}</p>
              </div>
            ) : <p className="text-xs text-ink-muted">—</p>}
          </div>

          <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-5 flex-1">
            <h2 className="text-xs font-semibold text-ink-secondary uppercase tracking-widest mb-3">Agent</h2>
            {order.agent ? (
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[var(--chip-teal-bg)] flex items-center justify-center font-bold text-sm"
                    style={{ color: 'var(--chip-teal-text)' }}>
                    {order.agent.name[0]}
                  </div>
                  <div>
                    <Link to={`/admin/agents/${order.agentId}`}
                      className="text-sm font-semibold hover:text-brand-teal transition-colors"
                      style={{ color: 'var(--color-ink)' }}>
                      {order.agent.name}
                    </Link>
                    <p className="text-xs text-ink-secondary">{order.agent.phone}</p>
                  </div>
                </div>
                {isActive && agentPos && (
                  <div className="flex items-center gap-1.5 text-xs font-medium text-brand-teal mt-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-teal animate-pulse" />
                    Moving live
                  </div>
                )}
              </div>
            ) : <p className="text-xs text-ink-muted">No agent assigned</p>}
          </div>
        </div>
      </div>
    </Layout>
  )
}

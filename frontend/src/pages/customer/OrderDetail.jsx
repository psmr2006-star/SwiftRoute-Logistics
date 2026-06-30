import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import api from '../../lib/api'
import Layout from '../../components/Layout'
import MultiStopMap from '../../components/MultiStopMap'
import OrderStepper from '../../components/OrderStepper'
import { useSocket } from '../../hooks/useSocket'
import { useSmoothedPosition } from '../../hooks/useSmoothedPosition'
import { IconArrowLeft } from '../../components/Icons'

const CANCELLABLE = ['PENDING', 'ASSIGNED']

const STATUS_CONFIG = {
  PENDING:    { bg: 'var(--badge-pending-bg)',   text: 'var(--badge-pending-text)',   label: 'Pending',    dot: '#FBBF24' },
  ASSIGNED:   { bg: 'var(--badge-assigned-bg)',  text: 'var(--badge-assigned-text)',  label: 'Assigned',   dot: '#60A5FA' },
  PICKED_UP:  { bg: 'var(--badge-pickup-bg)',    text: 'var(--badge-pickup-text)',    label: 'Picked Up',  dot: '#C084FC' },
  IN_TRANSIT: { bg: 'var(--badge-transit-bg)',   text: 'var(--badge-transit-text)',   label: 'In Transit', dot: '#5BBFAD' },
  DELIVERED:  { bg: 'var(--badge-delivered-bg)', text: 'var(--badge-delivered-text)', label: 'Delivered',  dot: '#34D399' },
  CANCELLED:  { bg: 'var(--badge-cancelled-bg)', text: 'var(--badge-cancelled-text)', label: 'Cancelled',  dot: '#F87171' },
}

export default function OrderDetail() {
  const { id } = useParams()
  const socketRef = useSocket()
  const [order, setOrder]     = useState(null)
  const [loading, setLoading] = useState(true)
  const [rawAgentPos, setRawAgentPos] = useState(null)
  const agentPos = useSmoothedPosition(rawAgentPos, 850)

  useEffect(() => {
    api.get(`/orders/${id}`).then(({ data }) => {
      const o = data.data
      setOrder(o)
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
  async function cancelOrder() {
    if (!window.confirm('Are you sure you want to cancel this order?')) return
    try {
      await api.delete(`/orders/${id}`)
      setOrder(o => ({ ...o, status: 'CANCELLED', cancelReason: 'Cancelled by customer' }))
    } catch (err) {
      alert(err.response?.data?.error || 'Cannot cancel this order')
    }
  }

  return (
    <Layout>
      {/* Header */}
      <div className="flex items-center gap-3 mb-5">
        <Link to="/customer/orders" className="p-2 rounded-xl hover:bg-[var(--color-surface)] transition-colors">
          <IconArrowLeft className="w-5 h-5 text-ink-secondary" />
        </Link>
        <div className="flex-1">
          <h1 className="font-display text-2xl text-ink">Order #{order.id.slice(0, 8)}</h1>
          <p className="text-xs text-ink-muted mt-0.5">{new Date(order.createdAt).toLocaleString()}</p>
        </div>
        <div className="flex items-center gap-2">
          {CANCELLABLE.includes(order.status) && (
            <button onClick={cancelOrder}
              className="px-4 py-2 rounded-full text-sm font-semibold transition-colors"
              style={{ background: 'var(--badge-cancelled-bg)', color: 'var(--badge-cancelled-text)' }}>
              Cancel Order
            </button>
          )}
          <span className="px-4 py-2 rounded-full text-sm font-semibold"
            style={{ background: cfg.bg, color: cfg.text }}>
            <span style={{ background: cfg.dot }} className="inline-block w-2 h-2 rounded-full mr-2" />
            {cfg.label}
          </span>
        </div>
      </div>

      {/* Map */}
      <div className="bg-[var(--color-surface)] rounded-2xl shadow-card overflow-hidden mb-4">
        <div className="px-5 py-3 shadow-[0_1px_0_0_var(--color-border)] flex items-center justify-between">
          <h2 className="font-semibold text-ink text-sm">Delivery Map</h2>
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

      {/* 3-column info grid */}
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
              </div>
            </div>
            <div className="ml-3 w-px h-3 bg-[var(--color-border)]" />
            <div className="flex gap-3">
              <div className="w-6 h-6 rounded-full bg-pastel-peach flex items-center justify-center font-bold text-xs shrink-0 mt-0.5"
                style={{ color: '#C2622A' }}>B</div>
              <div className="min-w-0">
                <p className="text-xs text-ink-muted mb-0.5">Drop</p>
                <p className="text-sm font-semibold text-ink">{order.dropAddress}</p>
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
              <div className="flex justify-between">
                <span className="text-xs text-ink-muted">Description</span>
                <span className="text-xs font-semibold text-ink">{order.packageDescription}</span>
              </div>
            )}
            {order.weightKg && (
              <div className="flex justify-between">
                <span className="text-xs text-ink-muted">Weight</span>
                <span className="text-xs font-semibold text-ink">{order.weightKg} kg</span>
              </div>
            )}
          </div>

          {order.deliveryOtp && order.status !== 'DELIVERED' && (
            <div className="mt-4 pt-4 border-t border-[var(--color-border)]">
              <p className="text-xs text-ink-muted mb-1">Delivery OTP — share with agent</p>
              <p className="font-display text-2xl tracking-[0.25em]" style={{ color: 'var(--color-teal)' }}>
                {order.deliveryOtp}
              </p>
            </div>
          )}
        </div>

        {/* Agent — stretch to match Route/Package height */}
        <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-5 h-full">
          <h2 className="text-xs font-semibold text-ink-secondary uppercase tracking-widest mb-3">Delivery Agent</h2>
          {order.agent ? (
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-full bg-[var(--chip-teal-bg)] flex items-center justify-center font-bold"
                  style={{ color: 'var(--chip-teal-text)' }}>
                  {order.agent.name[0]}
                </div>
                <div>
                  <p className="text-sm font-semibold text-ink">{order.agent.name}</p>
                  {order.agent.phone && <p className="text-xs text-ink-secondary">{order.agent.phone}</p>}
                </div>
              </div>
              {isActive && agentPos && (
                <div className="flex items-center gap-2 text-xs font-medium text-brand-teal">
                  <span className="w-2 h-2 rounded-full bg-brand-teal animate-pulse" />
                  Moving — location live
                </div>
              )}
              {order.status === 'DELIVERED' && (
                <div className="flex items-center gap-2 text-xs font-medium" style={{ color: '#34D399' }}>
                  <span className="w-2 h-2 rounded-full" style={{ background: '#34D399' }} />
                  Delivered successfully
                </div>
              )}
            </div>
          ) : (
            <div>
              <p className="text-xs text-ink-muted">No agent assigned yet</p>
              <p className="text-xs text-ink-muted mt-1">You'll be notified when an agent picks up your order</p>
            </div>
          )}
        </div>
      </div>
    </Layout>
  )
}

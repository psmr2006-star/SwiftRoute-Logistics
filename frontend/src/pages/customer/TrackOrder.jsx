import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import api from '../../lib/api'
import MultiStopMap from '../../components/MultiStopMap'
import { useSocket } from '../../hooks/useSocket'
import { useSmoothedPosition } from '../../hooks/useSmoothedPosition'
import Layout from '../../components/Layout'
import { IconClipboard, IconUser, IconBox, IconTruck, IconCheckCircle } from '../../components/Icons'

const STEPS = ['PENDING','ASSIGNED','PICKED_UP','IN_TRANSIT','DELIVERED']

const STEP_META = {
  PENDING:    { label: 'Order Placed',   desc: 'Finding an agent',  Icon: IconClipboard  },
  ASSIGNED:   { label: 'Agent Assigned', desc: 'Heading to pickup', Icon: IconUser       },
  PICKED_UP:  { label: 'Picked Up',      desc: 'Package collected', Icon: IconBox        },
  IN_TRANSIT: { label: 'On the Way',     desc: 'Out for delivery',  Icon: IconTruck      },
  DELIVERED:  { label: 'Delivered',      desc: 'Package received',  Icon: IconCheckCircle},
}

export default function TrackOrder() {
  const { id } = useParams()
  const socketRef = useSocket()
  const [order, setOrder]           = useState(null)
  const [rawAgentPos, setRawAgentPos] = useState(null)

  // Smoothed position — marker glides between GPS updates over 2 seconds
  const agentPos = useSmoothedPosition(rawAgentPos, 850)

  useEffect(() => {
    api.get(`/orders/${id}`).then(({ data }) => {
      setOrder(data.data)
      if (data.data.agentLocation) {
        setRawAgentPos([data.data.agentLocation.lat, data.data.agentLocation.lng])
      }
    })
  }, [id])

  useEffect(() => {
    const socket = socketRef.current
    if (!socket) return
    socket.emit('join:order', { orderId: id })
    socket.on('location:update', ({ lat, lng }) => setRawAgentPos([lat, lng]))
    socket.on('order:status',    ({ status })   => setOrder(o => o ? { ...o, status } : o))
    return () => { socket.off('location:update'); socket.off('order:status') }
  }, [id, socketRef])

  if (!order) return (
    <Layout>
      <div className="flex items-center justify-center h-64">
        <div className="w-5 h-5 border-2 border-brand-teal border-t-transparent rounded-full animate-spin" />
      </div>
    </Layout>
  )

  const currentStep = STEPS.indexOf(order.status)
  const isDelivered = order.status === 'DELIVERED'

  return (
    <Layout>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display text-3xl text-ink">Live Tracking</h1>
          <p className="text-ink-muted font-mono text-xs mt-1">#{order.id.slice(0, 16)}</p>
        </div>
        <Link to="/customer/orders" className="btn-secondary text-sm">← Orders</Link>
      </div>

      {/* Progress stepper */}
      <div className="bg-[var(--color-surface)] rounded-2xl shadow-card px-6 py-5 mb-5">
        <div className="flex items-start">
          {STEPS.map((step, i) => {
            const meta = STEP_META[step]
            const done    = i < currentStep
            const active  = i === currentStep
            const pending = i > currentStep
            return (
              <div key={step} className="flex items-start flex-1">
                <div className="flex flex-col items-center flex-1">
                  {/* Icon circle */}
                  <div className="relative flex items-center justify-center mb-2.5">
                    {active && (
                      <div className="absolute inset-0 rounded-full animate-ping"
                        style={{ background: 'rgba(91,159,143,0.25)', transform: 'scale(1.6)' }} />
                    )}
                    <div className="relative w-10 h-10 rounded-full flex items-center justify-center transition-all duration-500"
                      style={{
                        background: done ? '#5B9E8F' : active ? '#5B9E8F' : 'var(--color-border)',
                        boxShadow: active ? '0 0 0 4px rgba(91,159,143,0.2)' : 'none',
                      }}>
                      <meta.Icon className="w-5 h-5" style={{ color: done || active ? 'white' : 'var(--color-ink-muted)' }} />
                    </div>
                  </div>

                  {/* Label + desc */}
                  <p className="text-xs font-semibold text-center leading-tight transition-colors duration-300"
                    style={{ color: done || active ? 'var(--color-ink)' : 'var(--color-ink-muted)' }}>
                    {meta.label}
                  </p>
                  <p className="text-xs text-center mt-0.5 leading-tight"
                    style={{ color: active ? 'var(--color-teal)' : 'var(--color-ink-muted)', opacity: pending ? 0.5 : 1 }}>
                    {meta.desc}
                  </p>
                </div>

                {/* Connector line */}
                {i < STEPS.length - 1 && (
                  <div className="flex-1 h-0.5 mt-5 mx-2 rounded-full overflow-hidden"
                    style={{ background: 'var(--color-border)' }}>
                    <div className="h-full rounded-full transition-all duration-700"
                      style={{
                        background: 'linear-gradient(90deg, #5B9E8F, #7DD4C4)',
                        width: i < currentStep ? '100%' : i === currentStep ? '50%' : '0%',
                      }} />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Full-width map */}
      <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-card overflow-hidden mb-5">
        <div style={{ height: '520px' }}>
          <MultiStopMap
            orderId={id}
            agentPosition={agentPos}
            height="100%"
          />
        </div>
      </div>

      {/* Info strip below map */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Route */}
        <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-card p-5">
          <p className="text-xs font-semibold text-ink-secondary uppercase tracking-widest mb-3">Route</p>
          <div className="space-y-3">
            <div className="flex gap-3 items-start">
              <div className="w-6 h-6 rounded-full bg-brand-tealLight flex items-center justify-center text-brand-tealDark font-bold text-xs shrink-0 mt-0.5">A</div>
              <div>
                <p className="text-xs text-ink-muted mb-0.5">Pickup</p>
                <p className="text-sm font-medium text-ink">{order.pickupAddress}</p>
              </div>
            </div>
            <div className="flex gap-3 items-start">
              <div className="w-6 h-6 rounded-full bg-pastel-peach flex items-center justify-center text-orange-700 font-bold text-xs shrink-0 mt-0.5">B</div>
              <div>
                <p className="text-xs text-ink-muted mb-0.5">Drop</p>
                <p className="text-sm font-medium text-ink">{order.dropAddress}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Agent */}
        <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-card p-5">
          <p className="text-xs font-semibold text-ink-secondary uppercase tracking-widest mb-3">Your Agent</p>
          {order.agent ? (
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-full bg-pastel-mint flex items-center justify-center text-brand-tealDark font-bold text-sm">
                  {order.agent.name[0]}
                </div>
                <div>
                  <p className="font-semibold text-ink">{order.agent.name}</p>
                  {order.agent.phone && <p className="text-xs text-ink-secondary">{order.agent.phone}</p>}
                </div>
              </div>
              {order.deliveryOtp && !isDelivered && (
                <div className="mt-3 p-3 rounded-xl" style={{ background: 'var(--chip-amber-bg)' }}>
                  <p className="text-xs font-semibold mb-1" style={{ color: 'var(--chip-amber-text)' }}>
                    Delivery OTP — share with agent
                  </p>
                  <p className="font-display text-2xl tracking-widest" style={{ color: 'var(--chip-amber-text)' }}>
                    {order.deliveryOtp}
                  </p>
                </div>
              )}
              {agentPos && !isDelivered && (
                <div className="flex items-center gap-2 text-xs font-medium text-brand-teal">
                  <span className="w-2 h-2 rounded-full bg-brand-teal animate-pulse" />
                  Location updating live
                </div>
              )}
              {isDelivered && (
                <div className="flex items-center gap-2 text-xs font-medium text-green-600">
                  <span className="w-2 h-2 rounded-full bg-green-500" />
                  Delivered successfully
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-ink-muted">Waiting for agent assignment...</p>
          )}
        </div>
      </div>
    </Layout>
  )
}

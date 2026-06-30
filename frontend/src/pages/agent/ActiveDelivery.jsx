import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import api from '../../lib/api'
import MultiStopMap from '../../components/MultiStopMap'
import { useSocket } from '../../hooks/useSocket'
import Layout from '../../components/Layout'
import { IconArrowLeft, IconTruck, IconMapPin, IconUser } from '../../components/Icons'

const NEXT_STATUS = { ASSIGNED: 'PICKED_UP', PICKED_UP: 'IN_TRANSIT', IN_TRANSIT: 'DELIVERED' }

const STATUS_CONFIG = {
  ASSIGNED:   { bg: 'var(--badge-assigned-bg)',  text: 'var(--badge-assigned-text)',  label: 'Assigned' },
  PICKED_UP:  { bg: 'var(--badge-pickup-bg)',    text: 'var(--badge-pickup-text)',    label: 'Picked Up' },
  IN_TRANSIT: { bg: 'var(--badge-transit-bg)',   text: 'var(--badge-transit-text)',   label: 'In Transit' },
  DELIVERED:  { bg: 'var(--badge-delivered-bg)', text: 'var(--badge-delivered-text)', label: 'Delivered' },
}

export default function ActiveDelivery() {
  const { id } = useParams()
  const navigate = useNavigate()
  const socketRef = useSocket()
  const [order, setOrder] = useState(null)
  const [myPos, setMyPos]  = useState(null)
  const [loading, setLoading] = useState(false)
  const [otp, setOtp]         = useState('')
  const [otpError, setOtpError] = useState('')
  const intervalRef = useRef(null)

  useEffect(() => {
    api.get(`/orders/${id}`).then(({ data }) => setOrder(data.data))
  }, [id])

  useEffect(() => {
    if (!order || order.status === 'DELIVERED') return
    intervalRef.current = setInterval(() => {
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        const { latitude: lat, longitude: lng } = coords
        setMyPos([lat, lng])
        socketRef.current?.emit('agent:location', { lat, lng })
      })
    }, 3000)
    return () => clearInterval(intervalRef.current)
  }, [order, id, socketRef])

  async function advance() {
    const next = NEXT_STATUS[order.status]
    if (!next) return
    if (next === 'DELIVERED' && otp.length !== 6) {
      setOtpError('Enter the 6-digit OTP from the customer')
      return
    }
    setLoading(true)
    setOtpError('')
    try {
      const { data } = await api.patch(`/agent/orders/${id}/status`, {
        status: next,
        ...(next === 'DELIVERED' ? { otp } : {}),
      })
      setOrder(data.data)
      if (next === 'DELIVERED') {
        clearInterval(intervalRef.current)
        navigate('/agent/orders')
      }
    } catch (err) {
      setOtpError(err.response?.data?.error || 'Failed to update status')
    } finally {
      setLoading(false)
    }
  }

  if (!order) return (
    <Layout>
      <div className="flex justify-center h-64 items-center">
        <div className="w-5 h-5 border-2 border-brand-teal border-t-transparent rounded-full animate-spin" />
      </div>
    </Layout>
  )

  const next = NEXT_STATUS[order.status]
  const cfg  = STATUS_CONFIG[order.status] || STATUS_CONFIG.ASSIGNED

  return (
    <Layout>
      {/* Header */}
      <div className="flex items-center gap-3 mb-5">
        <Link to="/agent/orders" className="p-2 rounded-xl hover:bg-[var(--color-surface)] transition-colors">
          <IconArrowLeft className="w-5 h-5 text-ink-secondary" />
        </Link>
        <div className="flex-1">
          <h1 className="font-display text-2xl text-ink">Active Delivery</h1>
          <p className="text-ink-muted font-mono text-xs mt-0.5">#{order.id.slice(0, 16)}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="px-3 py-1.5 rounded-full text-sm font-semibold"
            style={{ background: cfg.bg, color: cfg.text }}>
            {cfg.label}
          </span>
          <div className="flex items-center gap-1.5 bg-[var(--chip-teal-bg)] px-3 py-1.5 rounded-full">
            <span className="w-2 h-2 rounded-full bg-brand-teal animate-pulse" />
            <span className="text-xs font-semibold text-brand-teal">GPS Active</span>
          </div>
        </div>
      </div>

      {/* Main layout — map left, info right, both full height */}
      <div className="grid grid-cols-3 gap-5">

        {/* Map — 2/3 width */}
        <div className="col-span-2 bg-[var(--color-surface)] rounded-2xl shadow-card overflow-hidden" style={{ minHeight: 520 }}>
          <MultiStopMap orderId={id} agentPosition={myPos} height="100%" />
        </div>

        {/* Right panel — 1/3 width, fills same height */}
        <div className="flex flex-col gap-4">

          {/* Customer */}
          <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-5">
            <h3 className="text-xs font-semibold text-ink-secondary uppercase tracking-widest mb-3">Customer</h3>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[var(--chip-teal-bg)] flex items-center justify-center font-bold text-sm shrink-0"
                style={{ color: 'var(--chip-teal-text)' }}>
                {(order.customer?.name || 'C')[0]}
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">{order.customer?.name || '—'}</p>
                {order.customer?.phone && (
                  <p className="text-xs text-ink-secondary mt-0.5">{order.customer.phone}</p>
                )}
              </div>
            </div>
          </div>

          {/* Route */}
          <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-5">
            <h3 className="text-xs font-semibold text-ink-secondary uppercase tracking-widest mb-4">Route</h3>
            <div className="space-y-4">
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-[var(--chip-teal-bg)] flex items-center justify-center font-bold text-xs shrink-0 mt-0.5"
                  style={{ color: 'var(--chip-teal-text)' }}>A</div>
                <div>
                  <p className="text-xs text-ink-muted mb-0.5">Pickup from</p>
                  <p className="text-sm font-semibold text-ink">{order.pickupAddress}</p>
                </div>
              </div>
              <div className="ml-3 w-px h-3 bg-[var(--color-border)]" />
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-pastel-peach flex items-center justify-center font-bold text-xs shrink-0 mt-0.5"
                  style={{ color: '#C2622A' }}>B</div>
                <div>
                  <p className="text-xs text-ink-muted mb-0.5">Deliver to</p>
                  <p className="text-sm font-semibold text-ink">{order.dropAddress}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Package */}
          {order.packageDescription && (
            <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-5">
              <h3 className="text-xs font-semibold text-ink-secondary uppercase tracking-widest mb-3">Package</h3>
              <p className="text-sm font-medium text-ink">{order.packageDescription}</p>
              {order.weightKg && <p className="text-xs text-ink-muted mt-1">{order.weightKg} kg</p>}
            </div>
          )}

          {/* Action — grows to fill remaining height */}
          <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-5 flex-1 flex flex-col justify-end">
            {next === 'DELIVERED' && (
              <div className="mb-4">
                <label className="block text-xs font-semibold text-ink-secondary uppercase tracking-wide mb-2">
                  Customer OTP
                </label>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="_ _ _ _ _ _"
                  value={otp}
                  onChange={e => { setOtp(e.target.value.replace(/\D/g, '')); setOtpError('') }}
                  className="input-field text-center text-2xl tracking-[0.4em] font-bold placeholder:text-base placeholder:tracking-[0.2em] placeholder:font-normal placeholder:text-ink-muted"
                />
                {otpError && (
                  <p className="text-xs mt-2 text-center" style={{ color: 'var(--badge-cancelled-text)' }}>
                    {otpError}
                  </p>
                )}
              </div>
            )}
            {otpError && next !== 'DELIVERED' && (
              <p className="text-xs mb-3 text-center" style={{ color: 'var(--badge-cancelled-text)' }}>
                {otpError}
              </p>
            )}
            {next ? (
              <button onClick={advance} disabled={loading}
                className="btn-primary w-full flex justify-center items-center gap-2 py-3 text-sm">
                <IconTruck className="w-4 h-4" />
                {loading ? 'Updating...' : `Mark as ${next.replace('_', ' ')}`}
              </button>
            ) : (
              <div className="text-center py-4">
                <p className="text-sm font-semibold" style={{ color: '#34D399' }}>Delivery Complete</p>
                <Link to="/agent/orders" className="text-xs text-brand-teal mt-2 block">← Back to Queue</Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  )
}

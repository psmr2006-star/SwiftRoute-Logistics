import { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import api from '../../lib/api'
import Layout from '../../components/Layout'
import { useSocket } from '../../hooks/useSocket'
import { IconArrowLeft, IconTruck, IconCheck } from '../../components/Icons'

function makePickupIcon(seq) {
  return L.divIcon({ className: '', html: `<div style="width:34px;height:34px;background:#5B9E8F;border:3px solid white;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 3px 10px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;"><span style="transform:rotate(45deg);font-size:12px;font-weight:800;color:white;font-family:sans-serif;">P${seq}</span></div>`, iconSize:[34,34], iconAnchor:[17,34], popupAnchor:[0,-36] })
}
function makeDropIcon(seq) {
  return L.divIcon({ className: '', html: `<div style="width:34px;height:34px;background:#E8452A;border:3px solid white;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 3px 10px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;"><span style="transform:rotate(45deg);font-size:12px;font-weight:800;color:white;font-family:sans-serif;">D${seq}</span></div>`, iconSize:[34,34], iconAnchor:[17,34], popupAnchor:[0,-36] })
}
function makeAgentIcon() {
  return L.divIcon({ className: '', html: `<style>@keyframes ap{0%{transform:scale(1);opacity:.5}100%{transform:scale(2.6);opacity:0}}</style><div style="position:relative;width:48px;height:48px;"><div style="position:absolute;inset:0;background:rgba(91,159,143,.3);border-radius:50%;animation:ap 1.8s ease-out infinite;"></div><div style="position:absolute;inset:5px;background:#5B9E8F;border:3px solid white;border-radius:50%;box-shadow:0 4px 14px rgba(91,158,143,.6);display:flex;align-items:center;justify-content:center;"><svg width="20" height="20" viewBox="0 0 24 24" fill="white"><path d="M19 7c0-1.1-.9-2-2-2h-3v2h3v2.65L13.52 14H10V9H6c-2.21 0-4 1.79-4 4v3h2c0 1.66 1.34 3 3 3s3-1.34 3-3h4.48L19 10.35V7zM7 17c-.55 0-1-.45-1-1h2c0 .55-.45 1-1 1z"/><path d="M5 6h5v2H5zm14 7c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3zm0 4c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1z"/></svg></div></div>`, iconSize:[48,48], iconAnchor:[24,24], popupAnchor:[0,-26] })
}

function FitAll({ positions }) {
  const map = useMap()
  useEffect(() => {
    if (positions.length >= 2) {
      try { map.fitBounds(L.latLngBounds(positions), { padding: [55,55], maxZoom: 14 }) } catch {}
    }
  }, [])
  return null
}

const agentIcon = makeAgentIcon()

const STATUS_CFG = {
  PICKED_UP:  { bg: 'var(--badge-pickup-bg)',    text: 'var(--badge-pickup-text)',    label: 'Picked Up' },
  IN_TRANSIT: { bg: 'var(--badge-transit-bg)',   text: 'var(--badge-transit-text)',   label: 'In Transit' },
  DELIVERED:  { bg: 'var(--badge-delivered-bg)', text: 'var(--badge-delivered-text)', label: 'Delivered' },
  CANCELLED:  { bg: 'var(--badge-cancelled-bg)', text: 'var(--badge-cancelled-text)', label: 'Cancelled' },
}
const NEXT = { PICKED_UP: 'IN_TRANSIT', IN_TRANSIT: 'DELIVERED' }
const NEXT_LABEL = { PICKED_UP: 'Mark In Transit', IN_TRANSIT: 'Deliver' }

export default function BundleDelivery() {
  const navigate = useNavigate()
  const location = useLocation()
  const socketRef = useSocket()
  const intervalRef = useRef(null)

  const [bundle, setBundle] = useState(location.state?.bundleData || null)
  const [myPos, setMyPos] = useState(null)
  const [actionOrder, setActionOrder] = useState(null)
  const [otp, setOtp] = useState('')
  const [otpError, setOtpError] = useState('')
  const [loading, setLoading] = useState(false)

  // Load bundle from API if not in state
  useEffect(() => {
    if (!bundle) {
      api.get('/agent/bundle/active').then(({ data }) => {
        if (data.data) setBundle(data.data)
        else navigate('/agent/orders')
      })
    }
  }, [])

  // GPS broadcasting
  useEffect(() => {
    intervalRef.current = setInterval(() => {
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        setMyPos([coords.latitude, coords.longitude])
        socketRef.current?.emit('agent:location', { lat: coords.latitude, lng: coords.longitude })
      })
    }, 3000)
    return () => clearInterval(intervalRef.current)
  }, [socketRef])

  // Bundle-level: move ALL PICKED_UP → IN_TRANSIT at once
  async function startDeliveryRun() {
    setLoading(true)
    setOtpError('')
    try {
      await api.patch('/agent/bundle/transit')
      const { data } = await api.get('/agent/bundle/active')
      if (data.data) setBundle(data.data)
    } catch (err) {
      setOtpError(err.response?.data?.error || 'Failed to start delivery run')
    } finally {
      setLoading(false)
    }
  }

  // Order-level: deliver one order with OTP
  async function deliverOrder(order) {
    if (otp.length !== 6) {
      setOtpError('Enter 6-digit OTP from customer')
      return
    }
    setLoading(true)
    setOtpError('')
    try {
      await api.patch(`/agent/orders/${order.id}/status`, { status: 'DELIVERED', otp })
      setOtp('')
      setActionOrder(null)
      const { data } = await api.get('/agent/bundle/active')
      if (data.data) setBundle(data.data)
      else navigate('/agent/orders') // all delivered
    } catch (err) {
      setOtpError(err.response?.data?.error || 'Invalid OTP')
    } finally {
      setLoading(false)
    }
  }

  if (!bundle) return (
    <Layout>
      <div className="flex justify-center h-64 items-center">
        <div className="w-5 h-5 border-2 border-brand-teal border-t-transparent rounded-full animate-spin" />
      </div>
    </Layout>
  )

  const allPositions = [
    myPos,
    ...(bundle.waypoints || []).map(w => [w.lat, w.lng]),
  ].filter(Boolean)

  const pickedUpOrders  = bundle.orders.filter(o => o.status === 'PICKED_UP')
  const inTransitOrders = bundle.orders.filter(o => o.status === 'IN_TRANSIT')
  const completedOrders = bundle.orders.filter(o => ['DELIVERED','CANCELLED'].includes(o.status))

  // Bundle phase: all PICKED_UP = at pickup area; any IN_TRANSIT = delivery run started
  const allPickedUp   = pickedUpOrders.length > 0 && inTransitOrders.length === 0
  const deliveringNow = inTransitOrders.length > 0

  return (
    <Layout>
      {/* Header */}
      <div className="flex items-center gap-3 mb-5">
        <button onClick={() => navigate('/agent/orders')} className="p-2 rounded-xl hover:bg-[var(--color-surface)] transition-colors">
          <IconArrowLeft className="w-5 h-5 text-ink-secondary" />
        </button>
        <div className="flex-1">
          <h1 className="font-display text-2xl text-ink">Bundle Delivery</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {bundle.delivered}/{bundle.total} delivered · {bundle.remaining} remaining
          </p>
        </div>
        <div className="flex items-center gap-1.5 bg-[var(--chip-teal-bg)] px-3 py-1.5 rounded-full">
          <span className="w-2 h-2 rounded-full bg-brand-teal animate-pulse" />
          <span className="text-xs font-semibold text-brand-teal">GPS Active</span>
        </div>
      </div>

      {/* Progress bar — compact inline with header */}
      <div className="flex items-center gap-4 mb-4 bg-[var(--color-surface)] rounded-2xl shadow-card px-5 py-3">
        <span className="text-xs font-semibold text-ink-secondary uppercase tracking-widest shrink-0">Progress</span>
        <div className="flex-1 h-2 rounded-full bg-[var(--color-border)] overflow-hidden">
          <div className="h-full rounded-full bg-brand-teal transition-all duration-500"
            style={{ width: `${(bundle.delivered / bundle.total) * 100}%` }} />
        </div>
        <span className="text-xs font-bold text-ink shrink-0">{bundle.delivered}/{bundle.total}</span>
      </div>

      {/* Full-height grid — fills remaining viewport */}
      <div className="grid grid-cols-3 gap-5" style={{ height: 'calc(100vh - 230px)' }}>
        {/* Map — fills full height */}
        <div className="col-span-2 bg-[var(--color-surface)] rounded-2xl shadow-card overflow-hidden">
          <MapContainer center={myPos || [28.6139, 77.2090]} zoom={12} style={{ height: '100%', width: '100%' }}>
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            {allPositions.length >= 2 && <FitAll positions={allPositions} />}

            {/* Route — white outline + colored */}
            {bundle.route?.length > 1 && (
              <>
                <Polyline positions={bundle.route} pathOptions={{ color: 'white', weight: 10, opacity: 0.5 }} />
                <Polyline positions={bundle.route} pathOptions={{ color: '#7C3AED', weight: 6, opacity: 0.9, dashArray: '12 5', lineCap: 'round' }} />
              </>
            )}

            {/* Waypoint markers */}
            {(bundle.waypoints || []).map((w, i) => {
              if (w.type === 'agent') return null
              const isCompleted = bundle.orders.find(o => o.id === w.orderId && ['DELIVERED','CANCELLED'].includes(o.status))
              if (isCompleted) return null
              const icon = w.type === 'pickup' ? makePickupIcon(w.seq) : makeDropIcon(w.seq)
              return (
                <Marker key={`${w.type}-${i}`} position={[w.lat, w.lng]} icon={icon}>
                  <Popup>
                    <div style={{ fontSize: 12 }}>
                      <strong style={{ color: w.type === 'pickup' ? '#5B9E8F' : '#E8452A' }}>
                        {w.type === 'pickup' ? `Pickup #${w.seq}` : `Drop #${w.seq}`}
                      </strong>
                      <div style={{ marginTop: 2 }}>{w.label}</div>
                    </div>
                  </Popup>
                </Marker>
              )
            })}

            {myPos && (
              <Marker position={myPos} icon={agentIcon}>
                <Popup><strong style={{ fontSize: 12 }}>You</strong></Popup>
              </Marker>
            )}
          </MapContainer>
        </div>

        {/* Order list + bundle-level action — fills same height as map, scrolls internally */}
        <div className="flex flex-col gap-3 overflow-y-auto"
          style={{ height: '100%', paddingRight: 2 }}>

          {/* PHASE 1: All packages collected — start the delivery run */}
          {allPickedUp && (
            <div className="bg-[var(--color-surface)] rounded-2xl shadow-card p-4">
              <p className="text-sm font-semibold text-ink mb-1">All packages collected</p>
              <p className="text-xs text-ink-secondary mb-3">
                You have {pickedUpOrders.length} package{pickedUpOrders.length > 1 ? 's' : ''} ready. Start your delivery run to begin dropping them off.
              </p>
              {otpError && <p className="text-xs mb-2" style={{ color: 'var(--badge-cancelled-text)' }}>{otpError}</p>}
              <button onClick={startDeliveryRun} disabled={loading}
                className="btn-primary w-full flex justify-center items-center gap-2">
                <IconTruck className="w-4 h-4" />
                {loading ? 'Starting...' : 'Start Delivery Run'}
              </button>
            </div>
          )}

          {/* PHASE 2: In transit — deliver each order with OTP */}
          {deliveringNow && (
            <div className="px-1 py-0.5">
              <h2 className="text-xs font-semibold text-ink-secondary uppercase tracking-widest">
                Deliver Each Package
              </h2>
            </div>
          )}

          {bundle.orders.map(order => {
            const cfg    = STATUS_CFG[order.status]
            const isDone = ['DELIVERED','CANCELLED'].includes(order.status)
            const isDelivering = order.status === 'IN_TRANSIT'
            const isActive = actionOrder?.id === order.id

            return (
              <div key={order.id}
                className="bg-[var(--color-surface)] rounded-2xl shadow-card p-4 transition-all"
                style={{ opacity: isDone ? 0.5 : 1 }}>

                {/* Header */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    {isDone
                      ? <div className="w-6 h-6 rounded-full bg-[var(--chip-teal-bg)] flex items-center justify-center">
                          <IconCheck className="w-3.5 h-3.5" style={{ color: 'var(--chip-teal-text)' }} />
                        </div>
                      : <div className="w-6 h-6 rounded-full bg-brand-teal flex items-center justify-center text-xs font-bold text-white">
                          {order.bundleSeq}
                        </div>
                    }
                    <span className="text-xs text-ink-muted font-mono">#{order.id.slice(0,8)}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold"
                    style={{ background: cfg?.bg, color: cfg?.text }}>{cfg?.label}</span>
                </div>

                {/* Customer */}
                <p className="text-xs font-semibold text-ink">{order.customer?.name}</p>
                {order.customer?.phone && <p className="text-xs text-ink-muted">{order.customer.phone}</p>}

                {/* Addresses */}
                <div className="mt-2 space-y-1">
                  <p className="text-xs text-ink-secondary truncate">↑ {order.pickupAddress}</p>
                  <p className="text-xs text-ink-secondary truncate">↓ {order.dropAddress}</p>
                </div>

                {/* Deliver action — only for IN_TRANSIT orders */}
                {isDelivering && (
                  <div className="mt-3">
                    {isActive ? (
                      <div>
                        <input type="text" maxLength={6} placeholder="_ _ _ _ _ _"
                          value={otp}
                          onChange={e => { setOtp(e.target.value.replace(/\D/g,'')); setOtpError('') }}
                          className="input-field text-center text-xl tracking-[0.4em] font-bold py-2 mb-2 placeholder:text-sm placeholder:tracking-[0.15em] placeholder:font-normal placeholder:text-ink-muted" />
                        {otpError && <p className="text-xs mb-2 text-center" style={{ color: 'var(--badge-cancelled-text)' }}>{otpError}</p>}
                        <div className="flex gap-2">
                          <button onClick={() => { setActionOrder(null); setOtp(''); setOtpError('') }}
                            className="btn-secondary text-xs py-2 flex-1">Cancel</button>
                          <button onClick={() => deliverOrder(order)} disabled={loading}
                            className="btn-primary text-xs py-2 flex-1">
                            {loading ? '...' : 'Confirm Delivery'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button onClick={() => { setActionOrder(order); setOtp(''); setOtpError('') }}
                        className="btn-primary w-full text-xs py-2 flex items-center justify-center gap-1.5">
                        <IconCheck className="w-3.5 h-3.5" />
                        Deliver This Package
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </Layout>
  )
}

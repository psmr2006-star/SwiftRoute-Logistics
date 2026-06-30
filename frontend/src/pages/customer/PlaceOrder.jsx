import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  MapContainer, TileLayer, Marker, Popup,
  Polyline, Circle, useMapEvents, useMap,
} from 'react-leaflet'
import L from 'leaflet'
import api from '../../lib/api'
import Layout from '../../components/Layout'

// ── Serviceable areas ─────────────────────────────────────
const SERVICEABLE_AREAS = [
  { name: 'Central Delhi',    lat: 28.6448, lng: 77.2167, radiusKm: 6  },
  { name: 'South Delhi',      lat: 28.5244, lng: 77.1855, radiusKm: 8  },
  { name: 'North Delhi',      lat: 28.7041, lng: 77.1025, radiusKm: 7  },
  { name: 'East Delhi',       lat: 28.6508, lng: 77.2928, radiusKm: 5  },
  { name: 'West Delhi',       lat: 28.6280, lng: 77.0830, radiusKm: 6  },
  { name: 'North-East Delhi', lat: 28.6900, lng: 77.2800, radiusKm: 5  },
  { name: 'South-West Delhi', lat: 28.5600, lng: 77.0700, radiusKm: 5  },
  { name: 'Noida',            lat: 28.5355, lng: 77.3910, radiusKm: 10 },
  { name: 'Gurgaon',          lat: 28.4595, lng: 77.0266, radiusKm: 12 },
  { name: 'Faridabad',        lat: 28.4089, lng: 77.3178, radiusKm: 8  },
]

// ── Icons ────────────────────────────────────────────────
function makePinIcon(label, bg, textColor = '#fff') {
  return L.divIcon({
    className: '',
    html: `<div style="
      width:32px;height:32px;
      background:${bg};
      border:3px solid white;
      border-radius:50% 50% 50% 0;
      transform:rotate(-45deg);
      box-shadow:0 3px 10px rgba(0,0,0,0.25);
      display:flex;align-items:center;justify-content:center;
    ">
      <span style="transform:rotate(45deg);font-size:12px;font-weight:800;color:${textColor};font-family:sans-serif;">${label}</span>
    </div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -34],
  })
}

const pickupIcon = makePinIcon('A', '#5B9E8F')
const dropIcon   = makePinIcon('B', '#E8845A')

// ── Map click handler ────────────────────────────────────
function ClickHandler({ step, onPlace }) {
  useMapEvents({
    click(e) {
      if (step === 'pickup' || step === 'drop') {
        onPlace([e.latlng.lat, e.latlng.lng])
      }
    },
  })
  return null
}

// ── Fly to position ──────────────────────────────────────
function FlyTo({ position }) {
  const map = useMap()
  useEffect(() => {
    if (position) map.flyTo(position, 14, { duration: 1.2 })
  }, [position])
  return null
}

// ── Reverse geocode via Nominatim ────────────────────────
async function reverseGeocode(lat, lng) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
      { headers: { 'Accept-Language': 'en' } }
    )
    const data = await res.json()
    return data.display_name?.split(',').slice(0, 3).join(', ') || `${lat.toFixed(4)}, ${lng.toFixed(4)}`
  } catch {
    return `${lat.toFixed(4)}, ${lng.toFixed(4)}`
  }
}

// ── Fetch road route via OSRM ─────────────────────────────
async function fetchRoute(from, to) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`
    const res = await fetch(url)
    const data = await res.json()
    if (data.routes?.[0]) {
      return data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng])
    }
  } catch {}
  return [from, to]
}

// ── Main component ────────────────────────────────────────
export default function PlaceOrder() {
  const navigate = useNavigate()
  const [step, setStep] = useState('pickup') // 'pickup' | 'drop' | 'confirm'
  const [pickup, setPickup] = useState(null)   // { pos: [lat,lng], address: '' }
  const [drop, setDrop]     = useState(null)
  const [route, setRoute]   = useState([])
  const [myLocation, setMyLocation] = useState(null)
  const [form, setForm] = useState({ description: '', weight: '' })
  const [loading, setLoading] = useState(false)
  const [geoLoading, setGeoLoading] = useState(false)
  const [error, setError] = useState('')
  const mapCenter = myLocation || [28.6139, 77.2090]

  // Ask for geolocation on mount
  useEffect(() => {
    if (navigator.geolocation) {
      setGeoLoading(true)
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          setMyLocation([coords.latitude, coords.longitude])
          setGeoLoading(false)
        },
        () => setGeoLoading(false),
        { timeout: 8000 }
      )
    }
  }, [])

  // Fetch route when both pins placed
  useEffect(() => {
    if (pickup && drop) {
      fetchRoute(pickup.pos, drop.pos).then(setRoute)
    }
  }, [pickup, drop])

  async function handlePlace(pos) {
    if (step === 'pickup') {
      const address = await reverseGeocode(pos[0], pos[1])
      setPickup({ pos, address })
      setDrop(null)
      setRoute([])
      setStep('drop')
    } else if (step === 'drop') {
      const address = await reverseGeocode(pos[0], pos[1])
      setDrop({ pos, address })
      setStep('confirm')
    }
  }

  function reset() {
    setPickup(null)
    setDrop(null)
    setRoute([])
    setStep('pickup')
    setError('')
  }

  async function handleSubmit() {
    if (!pickup || !drop) return
    setLoading(true)
    setError('')
    try {
      const { data } = await api.post('/orders', {
        pickupAddress: pickup.address,
        pickupLat: pickup.pos[0],
        pickupLng: pickup.pos[1],
        dropAddress: drop.address,
        dropLat: drop.pos[0],
        dropLng: drop.pos[1],
        packageDescription: form.description || null,
        weightKg: form.weight ? parseFloat(form.weight) : null,
      })
      navigate(`/customer/orders/${data.data.id}/track`)
    } catch {
      setError('Failed to place order. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const STEPS = {
    pickup:  { label: 'Click on the map to set Pickup (A)', color: '#5B9E8F', step: 1 },
    drop:    { label: 'Now click to set Drop location (B)', color: '#E8845A', step: 2 },
    confirm: { label: 'Route ready — confirm your order',   color: '#6B7B8A', step: 3 },
  }
  const current = STEPS[step]

  return (
    <Layout>
      <div className="mb-6">
        <h1 className="font-display text-3xl text-ink">Place New Order</h1>
        <p className="text-ink-secondary text-sm mt-1">Drop pins on the map to set your pickup and delivery points</p>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-3 mb-5">
        {[
          { n: 1, label: 'Set Pickup', done: !!pickup },
          { n: 2, label: 'Set Drop',   done: !!drop },
          { n: 3, label: 'Confirm',    done: false },
        ].map(({ n, label, done }, i) => (
          <div key={n} className="flex items-center gap-2">
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
              done ? 'bg-brand-teal text-white' :
              current.step === n ? 'bg-ink text-white ring-4 ring-ink/20' :
              'bg-cream text-ink-muted border border-[var(--color-border)]'
            }`}>
              {done ? '✓' : n}
            </div>
            <span className={`text-xs font-medium ${current.step === n ? 'text-ink' : 'text-ink-muted'}`}>{label}</span>
            {i < 2 && <div className={`w-8 h-px ${done ? 'bg-brand-teal' : 'bg-border'}`} />}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Map — takes 2/3 */}
        <div className="lg:col-span-2">
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-card overflow-hidden">
            {/* Map toolbar */}
            <div className="px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-2 h-2 rounded-full animate-pulse" style={{ background: current.color }} />
                <span className="text-sm font-medium text-ink">{current.label}</span>
              </div>
              <div className="flex items-center gap-2">
                {pickup && (
                  <button onClick={reset} className="text-xs text-ink-secondary hover:text-ink border border-[var(--color-border)] rounded-lg px-3 py-1.5 hover:bg-cream transition-colors">
                    Reset pins
                  </button>
                )}
                <button
                  onClick={() => {
                    setGeoLoading(true)
                    navigator.geolocation.getCurrentPosition(
                      ({ coords }) => { setMyLocation([coords.latitude, coords.longitude]); setGeoLoading(false) },
                      () => setGeoLoading(false)
                    )
                  }}
                  className="text-xs text-brand-teal border border-brand-teal/30 bg-brand-tealLight/50 rounded-lg px-3 py-1.5 hover:bg-brand-tealLight transition-colors font-medium flex items-center gap-1.5"
                >
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                  </svg>
                  {geoLoading ? 'Locating...' : 'My location'}
                </button>
              </div>
            </div>

            {/* Map */}
            <div style={{ height: '480px' }}>
              <MapContainer center={mapCenter} zoom={12} style={{ height: '100%', width: '100%' }}
                zoomControl={true}>
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

                <ClickHandler step={step} onPlace={handlePlace} />
                {myLocation && <FlyTo position={myLocation} />}

                {/* My location dot */}
                {myLocation && (
                  <Marker position={myLocation} icon={L.divIcon({
                    className: '',
                    html: `<div style="width:14px;height:14px;background:#4A90D9;border:3px solid white;border-radius:50%;box-shadow:0 0 0 4px #4A90D940"></div>`,
                    iconSize: [14, 14], iconAnchor: [7, 7],
                  })}>
                    <Popup><span style={{ fontSize: 12 }}>Your location</span></Popup>
                  </Marker>
                )}

                {/* Pickup pin */}
                {pickup && (
                  <Marker position={pickup.pos} icon={pickupIcon}
                    eventHandlers={{ click: () => { setPickup(null); setDrop(null); setRoute([]); setStep('pickup') } }}>
                    <Popup><div style={{ fontSize: 12 }}><strong>Pickup</strong><br />{pickup.address}</div></Popup>
                  </Marker>
                )}

                {/* Drop pin */}
                {drop && (
                  <Marker position={drop.pos} icon={dropIcon}
                    eventHandlers={{ click: () => { setDrop(null); setRoute([]); setStep('drop') } }}>
                    <Popup><div style={{ fontSize: 12 }}><strong>Drop</strong><br />{drop.address}</div></Popup>
                  </Marker>
                )}

                {/* Route polyline */}
                {route.length > 1 && (
                  <Polyline positions={route} pathOptions={{ color: '#5B9E8F', weight: 4, opacity: 0.75 }} />
                )}

                {/* Serviceable area circles */}
                {SERVICEABLE_AREAS.map(area => (
                  <Circle key={area.name} center={[area.lat, area.lng]} radius={area.radiusKm * 1000}
                    pathOptions={{ color: '#5B9E8F', fillColor: '#5B9E8F', fillOpacity: 0.06, weight: 1.5, dashArray: '4 4' }}>
                    <Popup><span style={{ fontSize: 12, fontWeight: 600 }}>{area.name}</span></Popup>
                  </Circle>
                ))}
              </MapContainer>
            </div>

            {/* Map hint */}
            <div className="px-4 py-2.5 bg-cream/60 border-t border-[var(--color-border)]">
              <p className="text-xs text-ink-muted">
                {step === 'pickup' && 'Click anywhere on the map to place your pickup pin (A)'}
                {step === 'drop'   && 'Now click to place your drop destination pin (B)'}
                {step === 'confirm' && 'Click a pin to reposition it · Green line shows the delivery route'}
              </p>
            </div>
          </div>
        </div>

        {/* Right panel — 1/3 */}
        <div className="space-y-4">

          {/* Location summary */}
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-card p-5">
            <h3 className="text-xs font-semibold text-ink-secondary uppercase tracking-wide mb-4">Route Details</h3>
            <div className="space-y-4">
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-brand-tealLight flex items-center justify-center text-brand-tealDark font-bold text-xs shrink-0 mt-0.5">A</div>
                <div className="flex-1">
                  <p className="text-xs font-semibold text-ink-secondary mb-0.5">Pickup</p>
                  {pickup
                    ? <p className="text-sm text-ink leading-snug">{pickup.address}</p>
                    : <p className="text-sm text-ink-muted italic">Click map to set pickup</p>
                  }
                </div>
              </div>
              {pickup && (
                <div className="ml-3 w-px h-6 bg-border" />
              )}
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-pastel-peach flex items-center justify-center text-orange-700 font-bold text-xs shrink-0 mt-0.5">B</div>
                <div className="flex-1">
                  <p className="text-xs font-semibold text-ink-secondary mb-0.5">Drop</p>
                  {drop
                    ? <p className="text-sm text-ink leading-snug">{drop.address}</p>
                    : <p className="text-sm text-ink-muted italic">{pickup ? 'Click map to set drop' : 'Set pickup first'}</p>
                  }
                </div>
              </div>
            </div>
          </div>

          {/* Package details — only show when both pins placed */}
          {step === 'confirm' && (
            <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-card p-5">
              <h3 className="text-xs font-semibold text-ink-secondary uppercase tracking-wide mb-4">Package Details</h3>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">Description</label>
                  <input
                    placeholder="e.g. Electronics, Clothing..."
                    value={form.description}
                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    className="input-field text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">Weight (kg)</label>
                  <input
                    type="number"
                    placeholder="0.0"
                    value={form.weight}
                    onChange={e => setForm(f => ({ ...f, weight: e.target.value }))}
                    className="input-field text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Place order button */}
          {step === 'confirm' && (
            <div>
              {error && <p className="text-xs text-red-600 mb-3 px-1">{error}</p>}
              <button
                onClick={handleSubmit}
                disabled={loading}
                className="btn-primary w-full py-3.5 flex justify-center items-center gap-2 text-base"
              >
                {loading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Placing order...
                  </>
                ) : 'Place Order'}
              </button>
              <p className="text-xs text-ink-muted text-center mt-2">
                Your order will be assigned to an available agent
              </p>
            </div>
          )}

          {/* Tips card */}
          {step !== 'confirm' && (
            <div className="bg-pastel-mint/50 rounded-2xl border border-brand-teal/20 p-4">
              <p className="text-xs font-semibold text-brand-tealDark mb-2">Tips</p>
              <ul className="text-xs text-ink-secondary space-y-1.5">
                <li>· Use "My location" to jump to your current position</li>
                <li>· Click the A or B pin to reposition it</li>
                <li>· Zoom in for more precise placement</li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </Layout>
  )
}

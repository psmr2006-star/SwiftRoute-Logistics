import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import { useEffect, useState } from 'react'
import L from 'leaflet'
import api from '../lib/api'

function makePickupIcon(seq) {
  return L.divIcon({
    className: '',
    html: `<div style="
      width:36px;height:36px;
      background:#5B9E8F;
      border:3px solid white;
      border-radius:50% 50% 50% 0;
      transform:rotate(-45deg);
      box-shadow:0 3px 10px rgba(0,0,0,0.3);
      display:flex;align-items:center;justify-content:center;
    ">
      <span style="transform:rotate(45deg);font-size:12px;font-weight:800;color:white;font-family:sans-serif;">${seq || 'P'}</span>
    </div>`,
    iconSize: [36, 36], iconAnchor: [18, 36], popupAnchor: [0, -38],
  })
}

function makeDropIcon(seq) {
  return L.divIcon({
    className: '',
    html: `<div style="
      width:36px;height:36px;
      background:#E8452A;
      border:3px solid white;
      border-radius:50% 50% 50% 0;
      transform:rotate(-45deg);
      box-shadow:0 3px 10px rgba(0,0,0,0.3);
      display:flex;align-items:center;justify-content:center;
    ">
      <span style="transform:rotate(45deg);font-size:12px;font-weight:800;color:white;font-family:sans-serif;">${seq || 'D'}</span>
    </div>`,
    iconSize: [36, 36], iconAnchor: [18, 36], popupAnchor: [0, -38],
  })
}

function makeAgentIcon() {
  return L.divIcon({
    className: '',
    html: `<style>@keyframes agentPulse{0%{transform:scale(1);opacity:.5}100%{transform:scale(2.6);opacity:0}}</style>
    <div style="position:relative;width:48px;height:48px;">
      <div style="position:absolute;inset:0;background:rgba(91,159,143,.3);border-radius:50%;animation:agentPulse 1.8s ease-out infinite;"></div>
      <div style="position:absolute;inset:5px;background:#5B9E8F;border:3px solid white;border-radius:50%;box-shadow:0 4px 14px rgba(91,158,143,.6);display:flex;align-items:center;justify-content:center;">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><path d="M19 7c0-1.1-.9-2-2-2h-3v2h3v2.65L13.52 14H10V9H6c-2.21 0-4 1.79-4 4v3h2c0 1.66 1.34 3 3 3s3-1.34 3-3h4.48L19 10.35V7zM7 17c-.55 0-1-.45-1-1h2c0 .55-.45 1-1 1z"/><path d="M5 6h5v2H5zm14 7c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3zm0 4c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1z"/></svg>
      </div>
    </div>`,
    iconSize: [48, 48], iconAnchor: [24, 24], popupAnchor: [0, -26],
  })
}

const agentIcon = makeAgentIcon()

function FitAll({ positions }) {
  const map = useMap()
  useEffect(() => {
    if (positions.length >= 2) {
      try { map.fitBounds(L.latLngBounds(positions), { padding: [55, 55], maxZoom: 14 }) } catch {}
    }
  }, [])
  return null
}

function RecenterAgent({ pos }) {
  const map = useMap()
  useEffect(() => { if (pos) map.setView(pos, map.getZoom()) }, [pos])
  return null
}

// Frontend OSRM fallback — called when backend returns only 2 raw points
async function fetchRoadRoute(points) {
  try {
    const coords = points.map(p => `${p[1]},${p[0]}`).join(';')
    const res  = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`,
      { signal: AbortSignal.timeout(7000) }
    )
    const data = await res.json()
    if (data.routes?.[0]) {
      return data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng])
    }
  } catch {}
  return points // last resort: straight line
}

export default function MultiStopMap({ orderId, agentPosition, height = '400px' }) {
  const [routeData, setRouteData] = useState(null)

  useEffect(() => {
    if (!orderId) return
    api.get(`/orders/${orderId}/route`).then(async ({ data }) => {
      const rd = data.data
      // If backend returned a 2-point fallback (OSRM timed out), retry from frontend
      if (rd?.route?.length === 2) {
        const roadRoute = await fetchRoadRoute(rd.route)
        setRouteData({ ...rd, route: roadRoute })
      } else {
        setRouteData(rd)
      }
    }).catch(() => {})
  }, [orderId])

  const defaultCenter = agentPosition || [28.6139, 77.2090]

  const allPositions = [
    agentPosition,
    ...(routeData?.waypoints || []).map(w => [w.lat, w.lng]),
  ].filter(Boolean)

  return (
    <MapContainer center={defaultCenter} zoom={12} style={{ height, width: '100%' }}>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

      {allPositions.length >= 2 && <FitAll positions={allPositions} />}

      {/* Route polyline — thick, high contrast */}
      {routeData?.route?.length > 1 && (
        <>
          {/* White outline for contrast against map */}
          <Polyline
            positions={routeData.route}
            pathOptions={{ color: 'white', weight: 10, opacity: 0.6 }}
          />
          {/* Colored line on top */}
          <Polyline
            positions={routeData.route}
            pathOptions={{
              color: routeData.isMultiStop ? '#7C3AED' : '#0EA5E9',
              weight: 6,
              opacity: 0.92,
              dashArray: routeData.isMultiStop ? '12 5' : null,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
        </>
      )}

      {/* Waypoint markers */}
      {routeData?.waypoints?.map((w, i) => {
        if (w.type === 'agent') return null
        const icon = w.type === 'pickup'
          ? makePickupIcon(w.seq)
          : makeDropIcon(w.seq)
        return (
          <Marker key={`${w.type}-${i}`} position={[w.lat, w.lng]} icon={icon}>
            <Popup>
              <div style={{ fontSize: 13, minWidth: 140 }}>
                <div style={{ fontWeight: 700, color: w.type === 'pickup' ? '#5B9E8F' : '#E8452A', marginBottom: 4 }}>
                  {w.type === 'pickup' ? `Pickup ${w.seq || ''}` : `Drop ${w.seq || ''}`}
                </div>
                <div style={{ color: '#374151' }}>{w.label}</div>
              </div>
            </Popup>
          </Marker>
        )
      })}

      {/* Agent marker */}
      {agentPosition && (
        <>
          <Marker position={agentPosition} icon={agentIcon}>
            <Popup><div style={{ fontSize: 13, fontWeight: 700 }}>Delivery Agent</div></Popup>
          </Marker>
          <RecenterAgent pos={agentPosition} />
        </>
      )}
    </MapContainer>
  )
}

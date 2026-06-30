import { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, useMap } from 'react-leaflet'
import { useEffect, useState } from 'react'
import L from 'leaflet'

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

// Custom icon factory using inline SVG div icons
function makePinIcon(label, bg, textColor = '#fff') {
  return L.divIcon({
    className: '',
    html: `<div style="
      width:36px;height:36px;
      background:${bg};
      border:3px solid white;
      border-radius:50% 50% 50% 0;
      transform:rotate(-45deg);
      box-shadow:0 3px 10px rgba(0,0,0,0.3);
      display:flex;align-items:center;justify-content:center;
    ">
      <span style="
        transform:rotate(45deg);
        font-size:12px;font-weight:800;
        color:${textColor};font-family:sans-serif;
        line-height:1;
      ">${label}</span>
    </div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 36],
    popupAnchor: [0, -38],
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
    iconSize: [48, 48],
    iconAnchor: [24, 24],
    popupAnchor: [0, -26],
  })
}

function makeMultiAgentIcon(color, initials) {
  return L.divIcon({
    className: '',
    html: `<div style="position:relative;width:32px;height:32px;">
      <div style="
        position:absolute;inset:0;
        background:${color}33;
        border-radius:50%;
        animation:pulse 2s ease-out infinite;
      "></div>
      <div style="
        position:absolute;inset:4px;
        background:${color};
        border:2px solid white;
        border-radius:50%;
        box-shadow:0 2px 6px ${color}66;
        display:flex;align-items:center;justify-content:center;
        font-size:9px;font-weight:700;color:white;font-family:sans-serif;
      ">${initials}</div>
    </div>
    <style>
      @keyframes pulse {
        0% { transform: scale(0.8); opacity: 0.7; }
        100% { transform: scale(2.4); opacity: 0; }
      }
    </style>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -18],
  })
}

const pickupPinIcon = makePinIcon('A', '#5B9E8F')
const dropPinIcon   = makePinIcon('B', '#E8452A')
const agentDotIcon  = makeAgentIcon()

const AGENT_COLORS = ['#5B9E8F', '#7B68B5', '#E8845A', '#4A90D9', '#E8607A']

function RecenterMap({ center }) {
  const map = useMap()
  useEffect(() => { if (center) map.setView(center, map.getZoom()) }, [center, map])
  return null
}

function FitBounds({ positions }) {
  const map = useMap()
  useEffect(() => {
    if (positions.length >= 2) {
      try {
        map.fitBounds(L.latLngBounds(positions), { padding: [50, 50], maxZoom: 14 })
      } catch {}
    }
  }, [])
  return null
}

async function fetchRoute(from, to) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`
    const res = await fetch(url)
    const data = await res.json()
    if (data.routes?.[0]) {
      return data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng])
    }
  } catch {}
  // Fallback: straight line
  return [from, to]
}

export default function LiveMap({
  pickupPosition,
  dropPosition,
  agentPosition,
  agentMarkers = [],
  height = '400px',
  showServiceableAreas = false,
}) {
  const [routeCoords, setRouteCoords] = useState([])

  useEffect(() => {
    if (pickupPosition && dropPosition) {
      fetchRoute(pickupPosition, dropPosition).then(setRouteCoords)
    }
  }, [
    pickupPosition?.[0], pickupPosition?.[1],
    dropPosition?.[0], dropPosition?.[1],
  ])

  const allPositions = [
    pickupPosition,
    dropPosition,
    agentPosition,
    ...agentMarkers.map(a => [a.lat, a.lng]),
  ].filter(Boolean)

  const defaultCenter = pickupPosition
    || (agentMarkers[0] ? [agentMarkers[0].lat, agentMarkers[0].lng] : [28.6139, 77.2090])

  return (
    <MapContainer center={defaultCenter} zoom={12} style={{ height, width: '100%' }}>
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; OpenStreetMap'
      />

      {allPositions.length >= 2 && <FitBounds positions={allPositions} />}

      {/* Road route polyline — thick with white outline for contrast */}
      {routeCoords.length > 1 && (
        <>
          <Polyline
            positions={routeCoords}
            pathOptions={{ color: 'white', weight: 10, opacity: 0.6 }}
          />
          <Polyline
            positions={routeCoords}
            pathOptions={{ color: '#5B9E8F', weight: 6, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }}
          />
        </>
      )}

      {/* Pickup pin (A) */}
      {pickupPosition && (
        <Marker position={pickupPosition} icon={pickupPinIcon}>
          <Popup><strong style={{ fontSize: 12 }}>Pickup</strong></Popup>
        </Marker>
      )}

      {/* Drop pin (B) */}
      {dropPosition && (
        <Marker position={dropPosition} icon={dropPinIcon}>
          <Popup><strong style={{ fontSize: 12 }}>Drop</strong></Popup>
        </Marker>
      )}

      {/* Single agent — customer tracking (animated pulse) */}
      {agentPosition && (
        <>
          <Marker position={agentPosition} icon={agentDotIcon}>
            <Popup><strong style={{ fontSize: 12 }}>Delivery Agent</strong></Popup>
          </Marker>
          <RecenterMap center={agentPosition} />
        </>
      )}

      {/* Multiple agents — admin dashboard */}
      {agentMarkers.map((agent, i) => {
        const color = AGENT_COLORS[i % AGENT_COLORS.length]
        const initials = agent.name.split(' ').map(w => w[0]).join('').slice(0, 2)
        return (
          <Marker
            key={`${agent.name}-${i}`}
            position={[agent.lat, agent.lng]}
            icon={makeMultiAgentIcon(color, initials)}
          >
            <Popup>
              <div style={{ fontSize: 12 }}>
                <strong>{agent.name}</strong>
                <div style={{ color: '#6b7280', marginTop: 2 }}>● Online</div>
              </div>
            </Popup>
          </Marker>
        )
      })}

      {/* Serviceable area circles */}
      {showServiceableAreas && SERVICEABLE_AREAS.map(area => (
        <Circle key={area.name} center={[area.lat, area.lng]} radius={area.radiusKm * 1000}
          pathOptions={{ color: '#5B9E8F', fillColor: '#5B9E8F', fillOpacity: 0.06, weight: 1.5, dashArray: '4 4' }}>
          <Popup><span style={{ fontSize: 12, fontWeight: 600 }}>{area.name}</span></Popup>
        </Circle>
      ))}
    </MapContainer>
  )
}

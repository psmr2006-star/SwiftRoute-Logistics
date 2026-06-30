import { MapContainer, TileLayer, Polyline, Popup, Marker } from 'react-leaflet'
import L from 'leaflet'

const ROUTE_COLORS = [
  '#5B9E8F','#7B68B5','#E8845A','#4A90D9','#E8607A',
  '#34D399','#FBBF24','#60A5FA','#C084FC','#F87171',
]

function makeDot(color) {
  return L.divIcon({
    className: '',
    html: `<div style="width:8px;height:8px;background:${color};border:1.5px solid white;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,0.3)"></div>`,
    iconSize: [8, 8], iconAnchor: [4, 4],
  })
}

export default function RouteHistoryMap({ orders, height = '400px' }) {
  // Only orders with coordinates
  const routed = orders.filter(o => o.pickupLat && o.dropLat)
  if (!routed.length) return (
    <div style={{ height }} className="flex items-center justify-center bg-cream rounded-xl">
      <p className="text-sm text-ink-muted">No route history available</p>
    </div>
  )

  const center = [routed[0].pickupLat, routed[0].pickupLng]

  return (
    <MapContainer center={center} zoom={11} style={{ height, width: '100%' }}>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {routed.slice(0, 50).map((order, i) => {
        const color = ROUTE_COLORS[i % ROUTE_COLORS.length]
        const pickup = [order.pickupLat, order.pickupLng]
        const drop   = [order.dropLat, order.dropLng]
        return (
          <div key={order.id}>
            <Polyline positions={[pickup, drop]}
              pathOptions={{ color, weight: 2, opacity: 0.5 }} />
            <Marker position={pickup} icon={makeDot(color)}>
              <Popup>
                <div style={{ fontSize: 11 }}>
                  <strong>{order.pickupAddress}</strong>
                  <br />→ {order.dropAddress}
                  <br /><span style={{ color: '#6b7280' }}>{new Date(order.createdAt).toLocaleDateString()}</span>
                </div>
              </Popup>
            </Marker>
          </div>
        )
      })}
    </MapContainer>
  )
}

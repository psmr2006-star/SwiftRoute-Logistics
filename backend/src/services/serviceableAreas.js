// Delhi NCR serviceable zones
const REGIONS = [
  { name: 'Central Delhi',     lat: 28.6448, lng: 77.2167, radiusKm: 6  },
  { name: 'South Delhi',       lat: 28.5244, lng: 77.1855, radiusKm: 8  },
  { name: 'North Delhi',       lat: 28.7041, lng: 77.1025, radiusKm: 7  },
  { name: 'East Delhi',        lat: 28.6508, lng: 77.2928, radiusKm: 5  },
  { name: 'West Delhi',        lat: 28.6280, lng: 77.0830, radiusKm: 6  },
  { name: 'North-East Delhi',  lat: 28.6900, lng: 77.2800, radiusKm: 5  },
  { name: 'South-West Delhi',  lat: 28.5600, lng: 77.0700, radiusKm: 5  },
  { name: 'Noida',             lat: 28.5355, lng: 77.3910, radiusKm: 10 },
  { name: 'Gurgaon',           lat: 28.4595, lng: 77.0266, radiusKm: 12 },
  { name: 'Faridabad',         lat: 28.4089, lng: 77.3178, radiusKm: 8  },
]

function distanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLng = (lng2 - lng1) * Math.PI / 180
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLng/2)**2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
}

function getRegion(lat, lng) {
  for (const r of REGIONS) {
    if (distanceKm(lat, lng, r.lat, r.lng) <= r.radiusKm) return r.name
  }
  return null
}

function isServiceable(lat, lng) {
  return getRegion(lat, lng) !== null
}

module.exports = { REGIONS, getRegion, isServiceable }

import { cameraGroups } from '../src/plan.mjs'
import { endpoints } from './model.mjs'

// The crop and the camera use the same group boundaries, including detours.
export function satelliteTarget(doc, trip, index, scope) {
  const { first, last } = cameraGroups(trip)[index]
  const group = scope === 'group'
  const start = group ? first : index
  const legs = group ? trip.legs.slice(first, last + 1) : [trip.legs[index]]
  const whole = group || scope === 'route'
  const points = legs.flatMap((leg, i) => {
    const pins = endpoints(doc, trip, start + i)
    if (!whole || leg.mode === 'flight') return pins
    const line = leg.line?.coordinates
    if (!Array.isArray(line) || line.length < 2) throw Error('bounds')
    return [pins[0], ...line, pins[1]]
  })
  const bounds = cropBounds(points, whole ? 'route' : scope)
  // The framing margin is optional for reuse, unlike the actual line (including detours).
  return { legs, bounds, coverage: whole ? extent(points) : bounds }
}

export function covers(bounds, [west, south, east, north]) {
  return !!bounds && bounds[0] <= west && bounds[1] <= south && bounds[2] >= east && bounds[3] >= north
}

export function sameCrop(a, b) {
  return a.year === b.year && a.clouds === b.clouds && a.bounds.every((v, i) => v === b.bounds[i])
}

export function compatible(image, request) {
  return image.year === request.year && image.clouds <= request.clouds
}

// Prefer the requested settings and framing, then the finest available scale.
// Different seasons/filters are still useful, but require an explicit choice.
export function matchingImages(images, request) {
  const { bounds, coverage = bounds } = request
  const rank = (image) => (compatible(image, request) ? 0 : 4) +
    (sameCrop(image, request) ? 0 : covers(image.bounds, bounds) ? 1 : 2)
  return images.filter((image) => covers(image.bounds, coverage))
    .sort((a, b) => rank(a) - rank(b) || a.metres - b.metres || a.clouds - b.clouds)
}

// North-up CRS84 crops: the globe samples longitude and latitude directly.
const metresPerDegree = 111195
const eastScale = (lat) => metresPerDegree * Math.cos(lat * Math.PI / 180)

function extent(points) {
  let west = 180, south = 90, east = -180, north = -90
  for (const p of points) {
    if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite) ||
        Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90) throw Error('bounds')
    west = Math.min(west, p[0])
    east = Math.max(east, p[0])
    south = Math.min(south, p[1])
    north = Math.max(north, p[1])
  }
  return [west, south, east, north]
}

export function cropBounds(points, scope) {
  if (!Array.isArray(points) || points.length < 2) throw Error('bounds')
  const selected = scope === 'arrival' ? points.slice(-1) : scope === 'departure' ? points.slice(0, 1) : points
  const [west, south, east, north] = extent(selected)
  const x = (west + east) / 2, y = (south + north) / 2
  const dx = (east - west) * eastScale(y), dy = (north - south) * metresPerDegree
  const span = scope === 'route' ? Math.max(2000, dx * 1.6, dy * 1.6) : 20000
  const w = span / (2 * eastScale(y)), h = span / (2 * metresPerDegree)
  return [x - w, y - h, x + w, y + h].map((n) => Number(n.toFixed(6)))
}

export function cropSize(bounds) {
  if (!Array.isArray(bounds) || bounds.length !== 4 || !bounds.every(Number.isFinite)) throw Error('bounds')
  const [west, south, east, north] = bounds
  if (west < -180 || east > 180 || south < -90 || north > 90 || east <= west || north <= south) throw Error('bounds')
  const w = (east - west) * eastScale((north + south) / 2)
  const h = (north - south) * metresPerDegree
  if (Math.max(w, h) > 1200000 || Math.min(w, h) < 100) throw Error('bounds')
  const metres = Math.max(10, w / 2500, h / 2500)
  return { width: Math.round(w / metres), height: Math.round(h / metres), metres }
}

export function setSatellite(doc, leg, layer) {
  const old = leg.layer
  if (layer) {
    doc.maps.layers ??= {}
    const id = layer.file.split('/').at(-1).slice(0, -4)
    leg.layer = `s2-${id}`
    doc.maps.layers[leg.layer] = [{ file: layer.file, bounds: layer.bounds }]
    const credit = `Contains modified Copernicus Sentinel data ${layer.year}`
    if (!doc.credits.includes(credit)) doc.credits += `\n${credit}`
  } else delete leg.layer
  if (old) pruneSatelliteLayers(doc)
}

// Removing a stop or trip must not leave a dependency on an unused local PNG.
export function pruneSatelliteLayers(doc) {
  const used = new Set(doc.trips.flatMap((trip) => trip.legs.map((leg) => leg.layer)))
  for (const id of Object.keys(doc.maps.layers ?? {})) {
    if (/^s2-[a-f0-9]{64}$/.test(id) && !used.has(id)) delete doc.maps.layers[id]
  }
}

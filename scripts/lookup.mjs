import { distance } from '../src/plan.mjs'
import { isLanguage } from '../src/languages.mjs'

const profiles = { car: 'car-fast', bicycle: 'trekking', train: 'rail' }
const valid = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) &&
  Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90

// No background requests or autocomplete. Keep a small, in-memory cache and
// limit public services to one request per second per service per Studio.
export function createLookup(request = fetch) {
  const cache = new Map()
  const last = new Map()
  async function get(endpoint, params) {
    const url = new URL(endpoint)
    url.search = new URLSearchParams(params).toString()
    if (cache.has(url.href)) return cache.get(url.href)
    if (Date.now() - (last.get(url.host) ?? 0) < 1100) throw Error('rate')
    last.set(url.host, Date.now())
    const response = await request(url, {
      headers: { 'User-Agent': 'LocalItineraryEditor/1.0 (interactive route preview)' },
      signal: AbortSignal.timeout(25000), redirect: 'error',
    })
    if (response.status === 429) throw Error('rate')
    if (!response.ok) throw Error(response.status === 400 ? 'route' : 'offline')
    const text = await response.text()
    if (text.length > 8_000_000) throw Error('size')
    let data
    try { data = JSON.parse(text) } catch { throw Error('route') }
    if (cache.size >= 16) cache.delete(cache.keys().next().value)
    cache.set(url.href, data)
    return data
  }

  return async function lookup({ query, language, mode, from, to }) {
    if (query !== undefined) {
      if (typeof query !== 'string' || !query.trim() || query.length > 200) throw Error('name')
      const items = await get(process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org/search', {
        q: query.trim(), format: 'jsonv2', addressdetails: 1, limit: 5,
        'accept-language': isLanguage(language) ? language : 'en',
      })
      if (!Array.isArray(items)) throw Error('offline')
      return items.slice(0, 5).map((item) => ({
        address: item.display_name,
        coordinates: [parseFloat(item.lon), parseFloat(item.lat)],
        flag: item.address?.country_code,
      })).filter((item) => valid(item.coordinates) && typeof item.address === 'string')
    }
    if (!valid(from) || !valid(to) || distance(from, to) === 0) throw Error('coordinates')
    let points
    if (mode === 'ferry') {
      const data = await get('https://overpass-api.de/api/interpreter', {
        data: `[out:json][timeout:20];way[route=ferry](around:3000,${from[1]},${from[0]});out geom;`,
      })
      // Only accept mapped sailings whose two terminals match the requested
      // ports. Do not substitute a car route or invent a line across water.
      let best = Infinity
      for (const way of data.elements ?? []) {
        const line = way.geometry?.map((p) => [p?.lon, p?.lat])
        if (!line || line.length < 2 || !line.every(valid)) continue
        for (const path of [line, line.toReversed()]) {
          const a = distance(from, path[0])
          const b = distance(to, path.at(-1))
          if (a <= 3 && b <= 3 && a + b < best) {
            points = path
            best = a + b
          }
        }
      }
    } else {
      if (typeof mode !== 'string' || !Object.hasOwn(profiles, mode)) throw Error('mode')
      const data = await get('https://brouter.de/brouter', {
        lonlats: `${from.join(',')}|${to.join(',')}`, profile: profiles[mode],
        alternativeidx: 0, format: 'geojson',
      })
      const line = data.features?.find((f) => f.geometry?.type === 'LineString')
      points = line?.geometry.coordinates?.map((p) => [p[0], p[1]])
    }
    if (!points || points.length < 2 || !points.every(valid) ||
        distance(from, points[0]) > 3 || distance(to, points.at(-1)) > 3) throw Error('route')
    // Connect any snap to the network to the exact user-selected place.
    const coordinates = [from]
    for (const point of [...points, to]) {
      if (distance(coordinates.at(-1), point) > 0) coordinates.push(point)
    }
    if (coordinates.length > 20000) throw Error('size')
    return { type: 'LineString', coordinates }
  }
}

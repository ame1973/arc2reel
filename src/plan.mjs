import { filmTheme } from './themes.mjs'
import { isLanguage, isLabel, label as localize, languages } from './languages.mjs'

// Two frames per 0.1 s timing step, independent of the final export rate.
export const previewFps = 20
export const formats = {
  '9:16': [1080, 1920],
  '4:5': [1080, 1350],
  '1:1': [1080, 1080],
  '16:9': [1920, 1080],
}

// Timings in Studio are decimal seconds. Convert each value once, before summing.
function secondsToFrames(seconds, fps, field, min = 0) {
  check(
    Number.isSafeInteger(seconds * 10) && typeof seconds === 'number' &&
      seconds >= min && Number.isSafeInteger(Math.round(seconds * fps)),
    `${field}: expected a duration of at least ${min}s in 0.1s steps`,
  )
  return Math.round(seconds * fps)
}
export const R = 6371.0088 // Mean Earth radius in kilometres
const rad = Math.PI / 180
const modes = new Map([
  ['flight', 'F'],
  ['car', 'C'],
  ['train', 'T'],
  ['ferry', 'B'],
  ['bicycle', 'V'],
])

// Haversine distance between [longitude, latitude] pairs in degrees.
export function distance([x, y], [u, v]) {
  const s =
    Math.sin(((v - y) * rad) / 2) ** 2 +
    Math.cos(y * rad) * Math.cos(v * rad) * Math.sin(((u - x) * rad) / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(Math.max(0, 1 - s)))
}

function check(ok, message) {
  if (!ok) throw new Error(message)
}

const isObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const positive = (n) => Number.isInteger(n) && n > 0
const name = (s) => typeof s === 'string' && s.trim().length > 0
const flag = (s) => name(s) && /^[a-z]{2}$/.test(s)
const coord = (p) =>
  Array.isArray(p) &&
  p.length === 2 &&
  p.every(Number.isFinite) &&
  Math.abs(p[0]) <= 180 &&
  Math.abs(p[1]) <= 90

function checkPlate(plate) {
  const bounds = plate?.bounds
  check(name(plate?.file), 'Missing map file')
  check(
    Array.isArray(bounds) &&
      bounds.length === 4 &&
      coord(bounds.slice(0, 2)) &&
      coord(bounds.slice(2)) &&
      bounds[2] > bounds[0] &&
      bounds[3] > bounds[1],
    'Invalid map bounds: ' + plate.file,
  )
}

function checkMaps(maps) {
  check(name(maps?.base), 'Missing maps.base')
  checkPlate(maps.detail)
  const layers = maps.layers ?? {}
  check(isObject(layers), 'Expected maps.layers to be an object')
  for (const [key, list] of Object.entries(layers)) {
    check(
      name(key) && Array.isArray(list) && list.length >= 1 && list.length <= 3,
      'Expect 1–3 textures per layer: ' + key,
    )
    list.forEach(checkPlate)
  }
}

function checkPlaces(places) {
  check(isObject(places), 'Expected places to be an object')
  for (const [key, place] of Object.entries(places)) {
    check(
      name(key) && isLabel(place?.name) && flag(place.flag) &&
        coord(place.coordinates) && (place.pin == null || coord(place.pin)),
      'Invalid place: ' + key,
    )
  }
}

function checkRoute(leg, from, to, label) {
  if (leg.mode === 'flight') {
    const arc = leg.arc ?? 0.15
    check(Number.isFinite(arc) && arc >= 0, 'Invalid arc: ' + label)
  } else {
    const points = leg.line?.coordinates
    check(
      leg.line?.type === 'LineString' &&
        Array.isArray(points) &&
        points.length >= 2 &&
        points.every(coord) &&
        points.some((point) => distance(points[0], point) > 0),
      'Missing or invalid LineString: ' + label,
    )
    check(
      distance(from, points[0]) < 0.02 && distance(to, points.at(-1)) < 0.02,
      'Line must match station pins within 20 m: ' + label,
    )
  }

  check(!Object.hasOwn(leg, 'ferry'), 'Use a separate ferry leg: ' + label)
}

// Every leg in a continuous shot points to the same inclusive range. The
// editor uses trip-local indices; the renderer uses global timeline indices.
export function cameraGroups(trip, offset = 0) {
  let group
  return trip.legs.map((leg, i) => {
    if (!i || !leg.shareCamera) group = { first: offset + i, last: offset + i }
    else group.last = offset + i
    return group
  })
}

// Compile JSON into a frame plan shared by the CLI and the browser bundle.
function checkCamera(settings, path) {
  if (settings === undefined) return
  check(isObject(settings) && ['auto', 'follow', 'fixed', 'cinematic', 'panorama', 'custom'].includes(settings.mode), `Invalid ${path}.mode`)
  if (settings.mode === 'custom') {
    check(coord(settings.center), `Invalid ${path}.center`)
    check(Number.isFinite(settings.zoom) && settings.zoom >= 1 && settings.zoom <= 100000, `Invalid ${path}.zoom`)
    check(Number.isFinite(settings.tilt) && settings.tilt >= 0 && settings.tilt <= 65, `Invalid ${path}.tilt`)
  }
}

export function compile(doc) {
  check(isObject(doc), 'Expected an itinerary object')
  for (const key of ['openingTitle', 'closingTitle']) {
    check(doc[key] === undefined || isLabel(doc[key]), `Invalid ${key}`)
  }
  check(doc.detailedRecap === undefined || typeof doc.detailedRecap === 'boolean', 'Invalid detailedRecap')
  filmTheme(doc.theme)
  checkCamera(doc.camera, 'camera')
  const { places, maps } = doc
  const { showPreviousRoute = false } = doc
  check(typeof showPreviousRoute === 'boolean' || showPreviousRoute === 'group', 'Invalid showPreviousRoute')
  const outputFps = doc.fps ?? 30
  const ratio = doc.aspectRatio ?? '9:16'
  check(outputFps === 30 || outputFps === 60, 'Expected 30 or 60 fps')
  const fps = doc.draft === true ? previewFps : outputFps
  check(typeof ratio === 'string' && Object.hasOwn(formats, ratio), 'Invalid aspectRatio')
  // All supported dimensions remain even at 40% for H.264 previews.
  const [width, height] = formats[ratio].map((n) => doc.draft === true ? n * 0.4 : n)
  const introFrames = secondsToFrames(doc.intro, fps, 'intro', 1)
  const outroFrames = secondsToFrames(doc.outro, fps, 'outro', 1.3)
  let cursor = introFrames
  check(positive(doc.year), 'Invalid year')
  check(
    doc.language == null || isLanguage(doc.language),
    'Invalid language: use ' + Object.keys(languages).join(', '),
  )
  check(coord(doc.overview), 'Invalid overview: expected [longitude, latitude]')
  check(name(doc.credits), 'Missing credits')
  checkMaps(maps)
  checkPlaces(places)
  const known = (id) => name(id) && Object.hasOwn(places, id)
  check(Array.isArray(doc.trips) && doc.trips.length > 0, 'Missing trips')
  const regions = doc.trips.map((trip, i) => {
    check(Array.isArray(trip?.legs) && trip.legs.length, `Expected stops in trips[${i}]`)
    check(known(trip.from), `Unknown departure: trips[${i}].from`)
    const codes = trip.legs.map((leg, index) => {
      check(known(leg?.to), `Unknown destination: trips[${i}].legs[${index}]`)
      return places[leg.to].flag
    })
    const code = trip.region ?? codes[0]
    check(trip.region == null || trip.legs.some((leg) => leg.to !== trip.from && places[leg.to].flag === code), `Unknown region: trips[${i}]`)
    return code
  })
  const counts = Object.fromEntries(regions.map((code) => [code, 0]))
  check(Object.keys(counts).length <= 5, 'At most five trip regions fit on the cover')
  const pin = (key) => places[key].pin ?? places[key].coordinates
  const legs = []
  const visited = new Set()
  let km = 0

  const trips = doc.trips.map((trip, i) => {
    const location = `trips[${i}]`
    check(isObject(trip), 'Invalid trip: ' + location)
    const { dates, color } = trip
    const region = regions[i]
    const title = localize(trip.title, doc.language)
    check(isLabel(trip.title) && name(dates), 'Missing title or dates: ' + location)
    check(
      name(color) && /^#[\da-f]{6}$/i.test(color),
      'Invalid color: ' + location,
    )
    let from = trip.from
    const cameras = cameraGroups(trip, legs.length)
    const list = trip.legs.map((leg, index) => {
      const path = `${location}.legs[${index}]`
      check(leg.shareCamera === undefined || typeof leg.shareCamera === 'boolean', `Invalid ${path}.shareCamera`)
      check(index > 0 || !leg.shareCamera, `${path}.shareCamera needs a preceding leg in this trip`)
      checkCamera(leg.camera, `${path}.camera`)
      const camera = cameras[index]
      const historyStart = showPreviousRoute === 'group' ? camera.first
        : showPreviousRoute && index > 0 ? legs.length - 1 : legs.length
      const to = leg?.to
      const label = `${path} (${from} → ${to})`
      const mode = modes.get(leg.mode)
      check(mode, 'Invalid mode: ' + label)
      check(from !== to, 'Invalid stop: ' + label)
      const move = secondsToFrames(leg.moveSeconds, fps, `${path}.moveSeconds`, 0.1)
      const hold = secondsToFrames(leg.holdSeconds, fps, `${path}.holdSeconds`)
      check(
        (leg.title == null || isLabel(leg.title)) &&
          (leg.note == null || leg.note === '' || isLabel(leg.note)),
        'Invalid title or note: ' + label,
      )
      check(
        leg.layer == null ||
          (name(leg.layer) && Object.hasOwn(maps.layers ?? {}, leg.layer)),
        'Unknown layer: ' + label,
      )
      const d = distance(places[from].coordinates, places[to].coordinates)
      check(
        d > 0 && distance(pin(from), pin(to)) > 0,
        'Identical locations: ' + label,
      )
      checkRoute(leg, pin(from), pin(to), label)

      // Keep separate snapshots for the counter before and after arrival.
      const before = { ...counts }
      if (index === 0) counts[region]++
      const planned = {
        i,
        index,
        id: legs.length,
        a: from,
        b: to,
        mode,
        d,
        km,
        dates,
        color,
        title: localize(leg.title, doc.language) ?? title,
        counts: before,
        arrived: { ...counts },
        hold,
        move,
        start: cursor,
        arrive: cursor + move,
        end: cursor + move + hold,
        arc: leg.arc ?? 0.15,
        line: leg.line,
        layer: leg.layer,
        note: localize(leg.note, doc.language),
        camera,
        view: leg.camera ?? doc.camera ?? { mode: 'auto' },
        historyStart,
      }
      cursor = planned.end
      if (to !== trip.from) visited.add(to)
      km += d
      legs.push(planned)
      from = to
      return planned
    })
    return { from: trip.from, title, dates, region, color, list }
  })
  const outroStart = cursor
  const totalFrames = cursor + outroFrames
  check(Number.isSafeInteger(totalFrames), 'Invalid duration')
  return {
    fps,
    width,
    height,
    counts,
    legs,
    trips,
    visited,
    total: km,
    palette: trips.map((trip) => trip.color),
    introFrames,
    outroFrames,
    totalFrames,
    outroStart,
  }
}

// Keep the full plan for counters, camera transitions and route history.
// Only the composition clock and the encoder see a shorter duration.
export function previewRange(plan, selection = 'all') {
  if (selection === 'all') return { offset: 0, length: plan.totalFrames }
  const match = typeof selection === 'string' && /^(trip|leg|frame):(\d+)$/.exec(selection)
  check(match, 'Invalid preview selection')
  const index = Number(match[2])
  if (match[1] === 'frame') {
    check(index < plan.totalFrames, 'Invalid preview frame')
    return { offset: index, length: 1 }
  }
  const list = match[1] === 'trip' ? plan.trips[index]?.list : [plan.legs[index]]
  check(list?.[0], 'Invalid preview segment')
  const offset = list[0].start
  return { offset, length: list.at(-1).end - offset }
}

// Count destination IDs, not translated names. Returning home is a leg
// (and contributes distance) but not another destination visit.
export function recap(legs, trips, places) {
  const modes = {}, visits = new Map(), flags = new Set()
  let longest = trips[0], max = -1, total = 0
  for (const trip of trips) {
    const km = trip.list.reduce((sum, leg) => sum + leg.d, 0)
    if (km > max) { max = km; longest = trip }
  }
  for (const { i, b, mode, d } of legs) {
    modes[mode] ??= { count: 0, km: 0 }
    modes[mode].count++
    modes[mode].km += d
    total += d
    if (b !== trips[i].from) {
      visits.set(b, (visits.get(b) ?? 0) + 1)
      flags.add(places[b].flag)
    }
  }
  const [favorite, times] = [...visits].sort((a,b) => b[1]-a[1])[0]
  return { modes, flags: [...flags], favorite, times, longest: longest.title, km: max, laps: total / (2 * Math.PI * R) }
}

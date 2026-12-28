export const fps = 30
export const R = 6371.0088 // Mean Earth radius in kilometres
const rad = Math.PI / 180
const modes = new Map([
  ['flight', 'F'],
  ['car', 'C'],
  ['train', 'T'],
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

function readCities(input) {
  check(isObject(input), 'Expected cities to be an object')
  const cities = Object.create(null)
  for (const [key, city] of Object.entries(input)) {
    check(
      name(key) &&
        name(city?.en) &&
        flag(city.flag) &&
        coord(city.coordinates) &&
        (city.pin == null || coord(city.pin)),
      'Invalid city: ' + key,
    )
    // The renderer uses [English label, latitude, longitude, flag].
    const [lon, lat] = city.coordinates
    cities[key] = [city.en, lat, lon, city.flag]
  }
  return cities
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
        points.every(coord),
      'Missing or invalid LineString: ' + label,
    )
    check(
      distance(from, points[0]) < 0.02 && distance(to, points.at(-1)) < 0.02,
      'Line must match station pins within 20 m: ' + label,
    )
  }

  const { ferry } = leg
  if (ferry != null) {
    check(
      leg.mode === 'car' &&
        Array.isArray(ferry) &&
        ferry.length === 2 &&
        ferry.every(Number.isInteger) &&
        ferry[0] >= 0 &&
        ferry[0] < ferry[1] &&
        ferry[1] < leg.line.coordinates.length,
      'Invalid ferry indices: ' + label,
    )
  }
}

function timeLegs(legs, start, end) {
  const free = legs.filter((leg) => leg.move == null)
  const minimum = 10
  const reserve = legs.reduce(
    (sum, leg) => sum + leg.hold + (leg.move ?? minimum),
    0,
  )
  const remaining = end - start - reserve
  check(
    remaining >= 0 && (free.length || remaining === 0),
    `Timeline budget mismatch: ${end - start} frames available, ${reserve} reserved. Adjust seconds or remove explicit frames.`,
  )
  const weight = (leg) => Math.sqrt(leg.d) * (leg.mode === 'F' ? 1 : 2.2)
  const sum = free.reduce((total, leg) => total + weight(leg), 0)
  let part = 0
  let used = 0
  let frame = start
  for (const leg of legs) {
    if (leg.move == null) {
      // Round cumulative proportions so the final frame is exact.
      part += (remaining * weight(leg)) / sum
      leg.move = minimum + Math.round(part) - used
      used = Math.round(part)
    }
    leg.cameraMove ??= leg.move
    leg.start = frame
    leg.arrive = frame + leg.move
    leg.end = leg.arrive + leg.hold
    frame = leg.end
  }
  check(frame === end, 'Frame rounding error')
}

function duration(seconds, field, minimum) {
  const frames = Math.round(fps * seconds)
  check(
    Number.isFinite(seconds) && frames >= minimum && frames <= 60 * fps,
    `Invalid ${field}: expected seconds rounding to ${minimum}–${60 * fps} frames`,
  )
  return frames
}

// Compile JSON into a frame plan shared by the CLI and the browser bundle.
export function compile(doc) {
  check(isObject(doc), 'Expected an itinerary object')
  const { home, regions, maps } = doc
  const introFrames = duration(doc.intro, 'intro', 30)
  const outroFrames = duration(doc.outro, 'outro', 38)
  const totalFrames = duration(doc.seconds, 'seconds', 1)
  const outroStart = totalFrames - outroFrames
  check(positive(doc.year), 'Invalid year')
  check(
    doc.language == null || ['en', 'zh-TW'].includes(doc.language),
    'Invalid language: use en or zh-TW',
  )
  check(coord(doc.overview), 'Invalid overview: expected [longitude, latitude]')
  check(name(doc.credits), 'Missing credits')
  checkMaps(maps)
  check(isObject(regions), 'Expected regions to be an object')
  const codes = Object.keys(regions)
  check(
    codes.length >= 1 &&
      codes.length <= 3 &&
      codes.every((code) => flag(code) && name(regions[code])),
    'Use 1–3 regions with two-letter flags',
  )
  const counts = Object.fromEntries(codes.map((code) => [code, 0]))
  const cities = readCities(doc.cities)
  check(name(home) && cities[home], 'Missing or unknown home city')
  check(Array.isArray(doc.trips) && doc.trips.length > 0, 'Missing trips')
  const pin = (key) => doc.cities[key].pin ?? doc.cities[key].coordinates
  const legs = []
  const places = new Set()
  let km = 0

  const trips = doc.trips.map((trip, i) => {
    const location = `trips[${i}]`
    check(isObject(trip), 'Invalid trip: ' + location)
    const { title, dates, region, color } = trip
    check(name(title) && name(dates), 'Missing title or dates: ' + location)
    check(codes.includes(region), 'Unknown region: ' + location)
    check(
      name(color) && /^#[\da-f]{6}$/i.test(color),
      'Invalid color: ' + location,
    )
    check(trip.hold == null || positive(trip.hold), 'Invalid hold: ' + location)
    check(
      Array.isArray(trip.legs) &&
        trip.legs.length >= 2 &&
        trip.legs.at(-1)?.to === home,
      'Each trip must return home: ' + location,
    )
    let from = home
    const list = trip.legs.map((leg, index) => {
      const path = `${location}.legs[${index}]`
      const to = leg?.to
      check(name(to) && cities[to], 'Unknown destination: ' + path)
      const label = `${path} (${from} → ${to})`
      const mode = modes.get(leg.mode)
      check(mode, 'Invalid mode: ' + label)
      check(
        from !== to && (to !== home || index === trip.legs.length - 1),
        'Invalid stop: ' + label,
      )
      const hold = leg.hold ?? trip.hold ?? 15
      check(
        positive(hold) &&
          [leg.frames, leg.cameraFrames].every((n) => n == null || positive(n)),
        'Invalid timing: ' + label,
      )
      check(
        (leg.title == null || name(leg.title)) &&
          (leg.note == null || typeof leg.note === 'string'),
        'Invalid title or note: ' + label,
      )
      check(
        leg.layer == null ||
          (name(leg.layer) && Object.hasOwn(maps.layers ?? {}, leg.layer)),
        'Unknown layer: ' + label,
      )
      const d = distance(doc.cities[from].coordinates, doc.cities[to].coordinates)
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
        title: leg.title ?? title,
        counts: before,
        arrived: { ...counts },
        hold,
        move: leg.frames,
        cameraMove: leg.cameraFrames,
        arc: leg.arc ?? 0.15,
        line: leg.line,
        layer: leg.layer,
        note: leg.note,
        ferry: leg.ferry,
      }
      if (to !== home) places.add(to)
      km += d
      legs.push(planned)
      from = to
      return planned
    })
    return { title, dates, region, color, list }
  })
  timeLegs(legs, introFrames, outroStart)
  return {
    cities,
    counts,
    legs,
    trips,
    places,
    total: km,
    palette: trips.map((trip) => trip.color),
    introFrames,
    outroFrames,
    totalFrames,
    outroStart,
  }
}

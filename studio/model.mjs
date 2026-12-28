import { compile } from '../src/plan.mjs'

export function toStudio(input) {
  const { fps } = compile(input)
  return structuredClone({ ...input, fps, aspectRatio: input.aspectRatio ?? '9:16', language: input.language ?? 'en' })
}

export function flagNames(flags, locale) {
  const names = new Intl.DisplayNames([locale], { type: 'region', fallback: 'none' })
  return Object.fromEntries(flags.map(({ code, name }) => [
    code, names.of(code.toUpperCase()) || name,
  ]).sort((a, b) => a[1].localeCompare(b[1], locale)))
}

// Regions are trip counters, not extra waypoints. The first stop is the
// default; a cross-border trip can count another country on that route.
export function syncRegions(doc) {
  for (const trip of doc.trips) {
    const codes = trip.legs.filter((leg) => leg.to !== trip.from)
      .map((leg) => doc.places[leg.to].flag)
    if (!codes.includes(trip.region)) delete trip.region
  }
}

export function newLeg(to) {
  return { to, mode: 'flight', moveSeconds: 1.5, holdSeconds: 0.5 }
}

export function choicesFor(doc, trip, index, inserting = false) {
  const previous = index ? trip.legs[index - 1].to : trip.from
  const next = trip.legs[inserting ? index : index + 1]?.to
  return Object.keys(doc.places).filter((key) => key !== previous && key !== next)
}

export function endpoints(doc, trip, index) {
  const from = index ? trip.legs[index - 1].to : trip.from
  return [from, trip.legs[index].to].map((key) => doc.places[key].pin ?? doc.places[key].coordinates)
}

const straightLines = new WeakSet()

export function directLine(doc, trip, index) {
  const leg = trip.legs[index]
  const points = endpoints(doc, trip, index)
  leg.line = { type: 'LineString', coordinates: structuredClone(points) }
  straightLines.add(leg.line)
}

// Only rebuild illustrative straight segments. Never overwrite imported tracks.
export function refreshLines(doc) {
  for (const trip of doc.trips) {
    trip.legs.forEach((leg, i) => {
      if (trip.from && leg.mode !== 'flight' && straightLines.has(leg.line)) {
        directLine(doc, trip, i)
      }
    })
  }
}

export function removePlace(doc, key, replacement) {
  if (replacement === key || (replacement && !Object.hasOwn(doc.places, replacement))) {
    throw Error('Invalid replacement')
  }
  delete doc.places[key]
  for (const trip of doc.trips) {
    if (trip.from === key) trip.from = replacement ?? ''
    let previous = trip.from
    trip.legs = trip.legs.filter((leg) => {
      if (leg.to === key) leg.to = replacement
      if (!leg.to || previous === leg.to) return false
      previous = leg.to
      return true
    })
  }
  refreshLines(doc)
  syncRegions(doc)
}

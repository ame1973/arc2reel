import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile, distance, R } from '../src/plan.mjs'
const demo = (suffix = '') =>
  JSON.parse(readFileSync(new URL(`../examples/demo${suffix}.json`, import.meta.url)))

// Isolate the Korea loop and use a short, fixed budget for timing tests.
function sample() {
  const doc = demo('.zh-TW')
  doc.seconds = 9
  doc.trips = [doc.trips[0]]
  doc.trips[0].hold = 13
  delete doc.regions.jp
  return doc
}

test('English and Chinese demos animate the same two round trips', () => {
  const en = demo()
  const zh = demo('.zh-TW')
  assert.equal(en.language, 'en')
  assert.equal(zh.language, 'zh-TW')
  const plan = compile(en)
  assert.equal(plan.totalFrames, 600)
  assert.equal(plan.places.size, 5)
  assert.equal(plan.legs.length, 7)
  assert.deepEqual(plan.counts, { kr: 1, jp: 1 })
  assert.deepEqual(plan.legs[5].ferry, [10, 11])
  const timeline = (doc) =>
    compile(doc).legs.map((leg) => ({
      ...leg,
      a: doc.cities[leg.a],
      b: doc.cities[leg.b],
      title: Boolean(leg.title),
      note: Boolean(leg.note),
    }))
  assert.deepEqual(timeline(en), timeline(zh))
})

test('language is optional but must be supported when specified', () => {
  const doc = demo()
  delete doc.language
  assert.doesNotThrow(() => compile(doc))
  assert.throws(() => compile({ ...doc, language: 'invalid' }), /language/)
})

test('shorter arc across the antimeridian', () => {
  assert.ok(
    Math.abs(distance([179, 0], [-179, 0]) - (2 * Math.PI * R) / 180) < 1e-8,
  )
})
test('homecoming, cumulative distance, holds and exact duration', () => {
  const p = compile(sample())
  assert.deepEqual(p.counts, { kr: 1 })
  assert.equal(p.places.size, 3)
  assert.equal(p.legs[0].counts.kr, 0)
  assert.equal(p.legs[0].arrived.kr, 1)
  assert.equal(p.legs[0].start, 60)
  assert.equal(p.legs.at(-1).end, 210)
  assert.equal(p.totalFrames, 270)
  assert.equal(p.total, p.legs.at(-1).km + p.legs.at(-1).d)
  for (const [i, l] of p.legs.entries()) {
    assert.equal(l.arrive + l.hold, l.end)
    if (i > 0) assert.equal(l.start, p.legs[i - 1].end)
  }
})
test('same city on two trips counts once, region twice', () => {
  const d = sample()
  d.seconds = 18
  d.trips.push(structuredClone(d.trips[0]))
  const p = compile(d)
  assert.equal(p.places.size, 3)
  assert.equal(p.counts.kr, 2)
})
test('mixed explicit timing and proportional movement', () => {
  const d = sample()
  d.trips[0].legs[1].frames = 22
  const p = compile(d)
  assert.equal(p.legs[1].move, 22)
  assert.equal(p.legs.at(-1).end, p.outroStart)
})
test('transport is explicit and ground lines are required', () => {
  for (const key of ['line', 'mode']) {
    const d = sample()
    delete d.trips[0].legs[1][key]
    assert.throws(() => compile(d))
  }
})
test('bad station pins and out-of-range ferry indices are rejected', () => {
  const d = sample()
  d.trips[0].legs[2].ferry = [1, 3]
  assert.deepEqual(compile(d).legs[2].ferry, [1, 3])
  d.trips[0].legs[2].ferry = [1, 200]
  assert.throws(() => compile(d), /ferry/)
  delete d.trips[0].legs[2].ferry
  d.cities['大田'].pin = [0, 0]
  assert.throws(() => compile(d), /pins/)
})
test('open trip, missing layer, impossible budget', () => {
  const a = sample()
  a.trips[0].legs.pop()
  assert.throws(() => compile(a), /return home/)
  const b = sample()
  b.trips[0].legs[1].layer = 'missing'
  assert.throws(() => compile(b), /layer/)
  const c = sample()
  c.seconds = 5
  assert.throws(() => compile(c), /budget/)
})
test('a detour changes the line but not city-to-city kilometres', () => {
  const d = sample(),
    km = compile(d).total
  d.trips[0].legs[1].line.coordinates.splice(2, 0, [129.4, 35.54])
  assert.equal(compile(d).total, km)
})

test('round trip uses default holds and splits the free frames evenly', () => {
  const doc = JSON.parse(
    readFileSync(new URL('../examples/round-trip.json', import.meta.url)),
  )
  const plan = compile(doc)
  assert.equal(plan.totalFrames, 210)
  assert.deepEqual(plan.legs.map((leg) => leg.move), [30, 30])
  assert.deepEqual(plan.legs.map((leg) => leg.hold), [15, 15])
  assert.equal(plan.legs[1].end, plan.outroStart)
})

test('explicit frames must exactly fill the available budget', () => {
  const doc = sample()
  const legs = doc.trips[0].legs
  for (const leg of legs) leg.frames = 24
  assert.throws(() => compile(doc), /150 frames available, 148 reserved/)
  legs[0].hold = 15
  assert.equal(compile(doc).legs[3].end, 210)
})

test('reject malformed documents before rendering', () => {
  for (const [field, value] of [
    ['cities', null],
    ['regions', []],
    ['seconds', '9'],
    ['intro', 0.9],
    ['outro', 1],
    ['seconds', 61],
    ['overview', [31, 125]],
  ]) {
    assert.throws(
      () => compile({ ...sample(), [field]: value }),
      new RegExp(field),
    )
  }
  const doc = sample()
  doc.maps.detail.bounds = [132, 32, 124, 41]
  assert.throws(() => compile(doc), /bounds: korea.jpg/)
})

test('invalid leg fields identify the offending trip and leg', () => {
  for (const patch of [
    { mode: 'bus' },
    { to: ['首爾'] },
    { note: {} },
    { title: 12 },
    { ferry: '12' },
    { hold: 0 },
  ]) {
    const doc = sample()
    Object.assign(doc.trips[0].legs[2], patch)
    assert.throws(() => compile(doc), /trips\[0\]\.legs\[2\]/)
  }
})

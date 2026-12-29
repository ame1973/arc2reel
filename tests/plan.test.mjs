import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile, distance, R } from '../src/plan.mjs'
const demo = (suffix = '') =>
  JSON.parse(readFileSync(new URL(`../examples/demo${suffix}.json`, import.meta.url)))

test('the one-minute world example has five Singapore round trips and airport-to-airport flights', () => {
  const doc = JSON.parse(readFileSync(new URL('../examples/world.json', import.meta.url)))
  // Satellite close-ups in the published film must not require private files in a fresh checkout.
  assert.doesNotMatch(JSON.stringify(doc.maps), /sentinel-2\/|private\//)
  for (const language of ['en', 'zh-TW']) {
    for (const draft of [false, true]) {
      const plan = compile({ ...doc, language, draft })
      assert.equal(plan.totalFrames, 60 * plan.fps)
      assert.equal(plan.trips.length, 5)
      assert.deepEqual(plan.counts, { jp: 1, au: 1, us: 1, es: 1, za: 1 })
      assert.equal(plan.legs.length, 22)
      assert.equal(plan.visited.size, 14)
      for (const { from, list } of plan.trips) {
        assert.equal(from, 'Singapore')
        assert.equal(list.at(-1).b, 'Singapore')
        for (const { a, b, mode, note } of list) {
          if (mode !== 'F') continue
          const codes = [doc.places[a].iata, doc.places[b].iata]
          for (const code of codes) assert.match(code, /^[A-Z]{3}$/)
          assert.equal(note, codes.join(' → '))
        }
      }
      assert.deepEqual(new Set(plan.legs.map((leg) => leg.mode)), new Set('FTCBV'))
      assert.equal(plan.legs[0].title, language === 'en' ? 'Kyushu by sea' : '九州海岸行')
      assert.deepEqual(plan.trips[0].list.slice(2, 5).map(({ mode, b }) => [mode, b]), [
        ['V', 'KumamotoPort'], ['B', 'ShimabaraPort'], ['C', 'Fukuoka'],
      ])
    }
  }
})

test('a sixth distinct region exceeds the compact counter but another visit does not', () => {
  const doc = JSON.parse(readFileSync(new URL('../examples/world.json', import.meta.url)))
  const another = structuredClone(doc.trips[1])
  doc.trips.push(another)
  assert.equal(compile(doc).counts.au, 2)
  another.region = 'nz'
  assert.throws(() => compile(doc), /five trip regions/)
})

test('release smoke test stays within 100 draft frames and exercises air and ground travel', () => {
  const input = JSON.parse(readFileSync(new URL('../.github/render-smoke.json', import.meta.url)))
  const plan = compile(input)
  assert.equal(input.language, 'zh-TW')
  assert.deepEqual([plan.width, plan.height, plan.fps, plan.totalFrames], [432, 768, 20, 100])
  assert.deepEqual(plan.legs.map((leg) => leg.mode), ['F', 'T'])
})

// Isolate the Korea loop.
function sample() {
  const doc = demo('.zh-TW')
  doc.trips = [doc.trips[0]]
  return doc
}

test('English and Chinese demos animate the same two round trips', () => {
  const en = demo()
  const zh = demo('.zh-TW')
  assert.equal(en.language, 'en')
  assert.equal(zh.language, 'zh-TW')
  const plan = compile(en)
  assert.equal(plan.totalFrames, 600)
  assert.equal(plan.visited.size, 7)
  assert.equal(plan.legs.length, 9)
  assert.deepEqual(plan.counts, { kr: 1, jp: 1 })
  assert.deepEqual(plan.legs.slice(5, 8).map((leg) => leg.mode), ['C', 'B', 'C'])
  const timeline = (doc) =>
    compile(doc).legs.map((leg) => ({
      ...leg,
      a: doc.places[leg.a].coordinates,
      b: doc.places[leg.b].coordinates,
      title: Boolean(leg.title),
      note: Boolean(leg.note),
    }))
  assert.deepEqual(timeline(en), timeline(zh))
})

test('showPreviousRoute draws only the preceding leg of the same trip', () => {
  const doc = demo()
  doc.showPreviousRoute = true
  const previous = (input) => compile(input).legs.map((leg) => leg.historyStart < leg.id ? leg.historyStart : null)
  assert.deepEqual(previous(doc), [null, 0, 1, 2, null, 4, 5, 6, 7])
  const none = Array(9).fill(null)
  doc.showPreviousRoute = false
  assert.deepEqual(previous(doc), none)
  delete doc.showPreviousRoute
  assert.deepEqual(previous(doc), none)
  assert.throws(() => compile({ ...doc, showPreviousRoute: 'false' }), /showPreviousRoute/)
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
  assert.equal(p.visited.size, 3)
  assert.equal(p.legs[0].counts.kr, 0)
  assert.equal(p.legs[0].arrived.kr, 1)
  assert.equal(p.legs[0].start, 60)
  assert.equal(p.legs.at(-1).end, 306)
  assert.equal(p.totalFrames, 366)
  assert.equal(p.total, p.legs.at(-1).km + p.legs.at(-1).d)
  for (const [i, l] of p.legs.entries()) {
    assert.equal(l.arrive + l.hold, l.end)
    if (i > 0) assert.equal(l.start, p.legs[i - 1].end)
  }
})
test('same place on two trips counts once, region twice', () => {
  const d = sample()
  d.trips.push(structuredClone(d.trips[0]))
  const p = compile(d)
  assert.equal(p.visited.size, 3)
  assert.equal(p.counts.kr, 2)
})
test('changing a leg only shifts later start times', () => {
  const d = sample()
  const before = compile(d)
  d.trips[0].legs[1].moveSeconds = 0.7
  const p = compile(d)
  assert.equal(p.legs[1].move, 21)
  assert.equal(p.totalFrames, before.totalFrames - 21)
  assert.equal(p.legs[2].move, before.legs[2].move)
  assert.equal(p.legs.at(-1).end, p.outroStart)
})
test('transport is explicit and ground lines are required', () => {
  for (const key of ['line', 'mode']) {
    const d = sample()
    delete d.trips[0].legs[1][key]
    assert.throws(() => compile(d))
  }
})
test('bad station pins and mixed transport are rejected', () => {
  const d = sample()
  d.trips[0].legs[2].ferry = [1, 3]
  assert.throws(() => compile(d), /ferry/)
  delete d.trips[0].legs[2].ferry
  d.places.Daejeon.pin = [0, 0]
  assert.throws(() => compile(d), /pins/)
})
test('open trips are allowed, missing layers and times are not', () => {
  const a = sample()
  a.trips[0].legs.pop()
  assert.equal(compile(a).legs.at(-1).b, 'Seoul')
  const b = sample()
  b.trips[0].legs[1].layer = 'missing'
  assert.throws(() => compile(b), /layer/)
  const c = sample()
  delete c.trips[0].legs[0].moveSeconds
  assert.throws(() => compile(c), /moveSeconds/)
})
test('a detour changes the line but not place-to-place kilometres', () => {
  const d = sample(),
    km = compile(d).total
  d.trips[0].legs[1].line.coordinates.splice(2, 0, [129.4, 35.54])
  assert.equal(compile(d).total, km)
})

test('round trip uses explicit movement and arrival times', () => {
  const doc = JSON.parse(
    readFileSync(new URL('../examples/round-trip.json', import.meta.url)),
  )
  const plan = compile(doc)
  assert.equal(plan.totalFrames, 210)
  assert.deepEqual(plan.legs.map((leg) => leg.move), [30, 30])
  assert.deepEqual(plan.legs.map((leg) => leg.hold), [15, 15])
  assert.equal(plan.legs[1].end, plan.outroStart)
})

test('a cross-border trip can count any visited destination region', () => {
  const doc = sample()
  const trip = doc.trips[0]
  trip.legs.at(-1).to = 'Nagasaki'
  assert.deepEqual(compile(doc).counts, { kr: 1 })
  trip.region = 'jp'
  assert.deepEqual(compile(doc).counts, { jp: 1 })
  trip.region = 'fr'
  assert.throws(() => compile(doc), /region/)
})

test('reject malformed documents before rendering', () => {
  for (const [field, value] of [
    ['places', null],
    ['year', '2026'],
    ['intro', '9'],
    ['intro', 0.9],
    ['outro', 1],
    ['outro', 2.01],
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
    { holdSeconds: -0.1 },
    { moveSeconds: 0 },
    { holdSeconds: 0.05 },
  ]) {
    const doc = sample()
    Object.assign(doc.trips[0].legs[2], patch)
    assert.throws(() => compile(doc), /trips\[0\]\.legs\[2\]/)
  }
})

test('globe themes change styling only and reject unknown presets', async () => {
  const { themes, filmTheme } = await import('../src/themes.mjs')
  const doc = JSON.parse(readFileSync('examples/demo.json'))
  assert.equal(filmTheme(), themes.natural)
  for (const theme of Object.keys(themes)) assert.deepEqual(compile({ ...doc, theme }), compile(doc))
  for (const theme of ['bad', null, 'constructor']) assert.throws(() => compile({ ...doc, theme }))
})

test('recap counts destination IDs and transport legs, not home arrivals or unused places', async () => {
  const { recap } = await import('../src/plan.mjs')
  const doc = demo()
  doc.trips = [doc.trips[0], structuredClone(doc.trips[0])]
  const { legs, trips, total } = compile(doc)
  const result = recap(legs, trips, doc.places)
  assert.equal(result.times, 2)
  assert.notEqual(result.favorite, trips[0].from)
  assert.deepEqual(result.flags, ['kr'])
  assert.equal(result.modes.F.count, 4)
  assert.ok(Math.abs(result.km * 2 - total) < 0.001)
  assert.ok(Math.abs(result.laps * 2 * Math.PI * R - total) < 0.001)
  assert.throws(() => compile({ ...doc, detailedRecap: 'yes' }))
  assert.throws(() => compile({ ...doc, closingTitle: {} }))
})

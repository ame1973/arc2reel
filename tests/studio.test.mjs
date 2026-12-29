import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { compile } from '../src/plan.mjs'
import { captions, placeName, label, languages, movieTitle } from '../src/languages.mjs'
import { createStudio, validateJob } from '../scripts/studio.mjs'
import { choicesFor, directLine, flagNames, refreshLines, removePlace, toStudio } from '../studio/model.mjs'

const demo = JSON.parse(readFileSync(new URL('../examples/demo.json', import.meta.url)))

test('localized demo plans preserve routes and translate captions and metadata', () => {
  const original = compile(demo)
  const titles = new Set()
  for (const language of Object.keys(languages)) {
    const doc = { ...demo, language }
    const plan = compile(doc)
    assert.equal(plan.total, original.total)
    assert.deepEqual(plan.legs.map((l) => l.end), original.legs.map((l) => l.end))
    assert.equal(plan.legs[1].note, doc.trips[0].legs[1].note[language])
    assert.equal(plan.legs.at(-1).title, doc.trips[1].legs.at(-1).title[language])
    assert.deepEqual(plan.counts, original.counts)
    assert.ok(captions(language).modes.B)
    titles.add(movieTitle(doc))
  }
  assert.equal(titles.size, 6)
  assert.equal(placeName({ ...demo, language: 'ja' }, 'Seoul'), 'ソウル')
  assert.equal(placeName({ ...demo, language: 'fr' }, 'Busan'), 'Busan')
  assert.equal(label({ en: 'Spring' }, 'es'), 'Spring')
  assert.equal(label('Original', 'fr'), 'Original')
})

test('invalid translations cannot reach the composition', () => {
  const doc = structuredClone(demo)
  doc.places.Taipei.name.ja = 42
  assert.throws(() => compile(doc), /Invalid place/)
  doc.places.Taipei.name.ja = '台北'
  doc.trips[0].title = { fr: 'Voyage' }
  assert.throws(() => compile(doc), /title/)
})

test('preview and render use one itinerary language and the complete timeline', () => {
  for (const action of ['preview', 'render']) {
    assert.equal(validateJob({ action, config: demo }), action === 'preview' ? 400 : 600)
    assert.throws(() => validateJob({ action, config: demo, languages: ['en', 'fr'] }))
    assert.throws(() => validateJob({ action, config: { ...demo, language: ['fr'] } }))
  }
  assert.throws(() => validateJob({ action: 'other', config: demo }))
  for (const aspectRatio of ['9:16', '4:5', '1:1', '16:9']) {
    const full = compile({ ...demo, aspectRatio })
    const draft = compile({ ...demo, aspectRatio, draft: true })
    assert.equal(draft.width, full.width * 0.4)
    assert.equal(draft.height, full.height * 0.4)
    assert.equal(draft.fps, 20)
    assert.equal(draft.totalFrames / draft.fps, full.totalFrames / full.fps)
  }
})

test('preview renders two frames per tenth without changing export timing or job progress totals', () => {
  for (const fps of [30, 60]) {
    const config = toStudio({ ...demo, fps })
    config.trips[0].legs[0].moveSeconds = 0.1
    config.trips[0].legs[0].holdSeconds = 0
    const draft = compile({ ...config, draft: true })
    const full = compile(config)
    assert.equal(draft.legs[0].move, 2)
    assert.equal(full.fps, fps)
    assert.equal(validateJob({ action: 'preview', config }), draft.totalFrames)
    assert.equal(validateJob({ action: 'render', config }), full.totalFrames)
    const times = (plan) => plan.legs.map((leg) => [leg.arrive / plan.fps, leg.end / plan.fps])
    assert.deepEqual(times(draft), times(full))
  }
})

test('Studio sums tenths at both output rates', () => {
  const doc = toStudio(demo)
  assert.deepEqual(doc, demo)
  doc.trips = [doc.trips[0]]
  doc.trips[0].legs = [{ mode: 'flight', to: 'Busan', moveSeconds: 1.7, holdSeconds: 0 }]
  for (const fps of [30, 60]) {
    const plan = compile({ ...doc, fps, aspectRatio: '16:9' })
    assert.deepEqual([plan.width, plan.height], [1920, 1080])
    assert.equal(plan.totalFrames, 5.7 * fps)
    assert.equal(plan.legs[0].hold, 0)
  }
  doc.trips[0].legs[0].holdSeconds = 60.1
  assert.equal(compile(doc).totalFrames, 1974)
  doc.trips[0].legs[0].moveSeconds = 1.25
  assert.throws(() => compile(doc), /moveSeconds/)
  assert.throws(() => compile({ ...demo, fps: 25 }), /fps/)
  assert.throws(() => compile({ ...demo, aspectRatio: '2:1' }), /aspectRatio/)
})

test('ferry and bicycle legs follow a line, with distinct localized labels', () => {
  const doc = toStudio(demo)
  const trip = doc.trips[0]
  trip.legs[1].mode = 'ferry'
  trip.legs[2].mode = 'bicycle'
  directLine(doc, trip, 2)
  const plan = compile(doc)
  assert.equal(plan.legs[1].mode, 'B')
  assert.equal(plan.legs[2].mode, 'V')
  assert.equal(plan.legs[2].line.coordinates.length, 2)
  for (const code of Object.keys(languages)) {
    const { B, V, C } = captions(code).modes
    assert.ok(B && V && C && new Set([B, V, C]).size === 3)
  }
  trip.legs[1].ferry = [0, 1]
  assert.throws(() => compile(doc), /separate ferry leg/)
})

test('each trip has its own departure without an implicit transfer or rewritten return', () => {
  const doc = toStudio(demo)
  const [first, second] = doc.trips
  second.from = 'Seoul'
  assert.equal(choicesFor(doc, second, 0).includes('Seoul'), false)
  assert.equal(choicesFor(doc, second, 0).includes('Taipei'), true)
  const plan = compile(doc)
  assert.equal(first.from, 'Taipei')
  assert.equal(plan.legs.length, 9)
  assert.equal(plan.legs[4].a, 'Seoul')
  assert.equal(plan.legs[4].historyStart, 4)
  assert.equal(plan.legs.at(-1).b, 'Taipei')
  assert.equal(plan.visited.size, 8)
  assert.doesNotMatch(movieTitle(doc), /from Taipei/)
  second.from = 'unknown'
  assert.throws(() => compile(doc), /trips\[1\]\.from/)
})

test('the editor can remove destinations, replace departures and edit the return leg', () => {
  const doc = toStudio(demo)
  const trip = doc.trips[0]
  assert.ok(choicesFor(doc, trip, 3).includes('Taipei'))
  assert.ok(!choicesFor(doc, trip, 1, true).includes('Busan'))
  doc.places.start = structuredClone(doc.places.Taipei)
  removePlace(doc, 'Taipei', 'start')
  assert.deepEqual(doc.trips.map((trip) => trip.from), ['start', 'start'])
  assert.equal(trip.legs.at(-1).to, 'start')
  removePlace(doc, 'Seoul')
  assert.ok(!trip.legs.some((leg) => leg.to === 'Seoul'))
  assert.ok(!Object.hasOwn(doc.places, 'Seoul'))
  assert.doesNotThrow(() => compile(doc))
})

test('only editor-generated straight lines follow endpoint changes automatically', () => {
  const doc = toStudio(demo)
  const trip = doc.trips[1]
  const crossing = structuredClone(trip.legs[2].line)
  assert.equal(crossing.coordinates.length, 2)
  directLine(doc, trip, 1)
  doc.places.ShimabaraPort.coordinates = [130.37, 32.74]
  refreshLines(doc)
  assert.deepEqual(trip.legs[1].line.coordinates.at(-1), doc.places.ShimabaraPort.coordinates)
  assert.deepEqual(trip.legs[2].line, crossing)
  assert.throws(() => compile(doc), /station pins/)
  directLine(doc, trip, 2)
  assert.doesNotThrow(() => compile(doc))
})

test('studio serves only public editor resources and rejects foreign requests', async (t) => {
  const server = createStudio().listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}`
  const page = await fetch(base)
  assert.match(await page.text(), /ArcToReel Studio/)
  for (const path of ['/private/trip.json', '/package.json', '/.work/studio/input.json']) {
    assert.equal((await fetch(base + path)).status, 404)
  }
  const logo = await fetch(base + '/assets/logo.svg')
  assert.equal(logo.headers.get('content-type'), 'image/svg+xml')
  const flags = await (await fetch(base + '/flags.json')).json()
  const names = flagNames(flags.filter((f) => /^[a-z]{2}$/.test(f.code)), 'en')
  assert.equal(names.fr, 'France')
  const image = await fetch(base + '/flags/fr.svg')
  assert.equal(image.headers.get('content-type'), 'image/svg+xml')
  assert.equal((await fetch(base + '/flags/../../../package.json')).status, 404)
  const world = await (await fetch(base + '/examples/world.json')).json()
  assert.equal(world.trips[0].from, 'Singapore')
  for (const name of ['demo', 'world']) {
    for (const suffix of ['', '.zh-TW']) {
      const clip = await fetch(`${base}/docs/${name}-preview${suffix}.mp4`, { headers: { range: 'bytes=0-31' } })
      assert.equal(clip.status, 206)
      assert.equal((await clip.arrayBuffer()).byteLength, 32)
    }
  }
  const submit = (origin) => fetch(base + '/api/jobs', {
    method: 'POST', headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'render', config: demo, languages: [] }),
  })
  assert.equal((await submit('https://example.invalid')).status, 403)
  assert.equal((await submit(base)).status, 400)
})

test('preview scopes preserve absolute positions and never trim exports', async () => {
  const { previewRange } = await import('../src/plan.mjs')
  const plan = compile({ ...demo, draft: true })
  const list = plan.trips[1].list
  assert.deepEqual(previewRange(plan, 'trip:1'), { offset: list[0].start, length: list.at(-1).end - list[0].start })
  const job = (selection) => validateJob({ action: 'preview', config: demo, selection })
  assert.equal(job('leg:1'), plan.legs[1].move + plan.legs[1].hold)
  assert.equal(job('frame:399'), 1)
  for (const key of ['frame:400', 'leg:-1', 'trip:2', 'bad', 0]) assert.throws(() => job(key))
  assert.throws(() => validateJob({ action: 'render', config: demo, selection: 'trip:1' }))
})

test('undo coalesces typing, branches after undo and restores unfinished drafts', async () => {
  const { history, recent, remember } = await import('../studio/history.mjs')
  const doc = toStudio(demo)
  const edits = history()
  edits.reset(doc)
  doc.year = 2
  edits.record(doc, 'year')
  doc.year = 2030
  edits.record(doc, 'year')
  assert.equal(edits.move(-1).year, demo.year)
  assert.equal(edits.move(1).year, 2030)
  edits.move(-1)
  doc.trips = []
  edits.record(doc)
  assert.equal(edits.available(1), false)
  const storage = { getItem() { return this.value }, setItem(_, value) { this.value = value } }
  for (let i = 0; i < 7; i++) remember(storage, i, 'new', edits.current())
  assert.deepEqual(recent(storage).map((draft) => draft.id), [6, 5, 4, 3, 2])
  assert.deepEqual(JSON.parse(recent(storage)[0].state).doc.trips, [])
})

test('map edits wrap the dateline and preserve both halves of a track', async () => {
  const { movePin, splitRoute, wrap } = await import('../studio/map.mjs')
  assert.equal(wrap(181), -179)
  const doc = toStudio(demo)
  const trip = doc.trips[0]
  const index = trip.legs.findIndex((leg) => leg.mode !== 'flight')
  const track = trip.legs[index].line.coordinates
  doc.places.new = { name:'Stop', flag:'kr', coordinates:[127,36] }
  splitRoute(doc,trip,index,1,'new')
  movePin(doc,'new',[127,37])
  assert.deepEqual(trip.legs[index].line.coordinates.at(-1), [127,37])
  assert.deepEqual(trip.legs[index+1].line.coordinates.slice(1),track.slice(1))
  compile(doc)
})

test('target duration uses exact tenths and does not change pauses or short invalid requests', async () => {
  const { retime } = await import('../studio/timeline.mjs')
  const doc = toStudio(demo)
  const before = structuredClone(doc)
  assert.equal(retime(doc, 2), false)
  assert.deepEqual(doc, before)
  for (const seconds of [60, 14.7, 120]) {
    assert.ok(retime(doc, seconds))
    const plan = compile(doc)
    assert.equal(plan.totalFrames / plan.fps, seconds)
    assert.deepEqual(plan.legs.map((l) => l.hold), compile(before).legs.map((l) => l.hold))
  }
})

test('timeline shows minute boundaries and snaps relative dragging to tenths', async () => {
  const { timecode, dragTime } = await import('../studio/timeline.mjs')
  assert.equal(timecode(59.96), '1:00.0')
  assert.equal(timecode(125.7), '2:05.7')
  assert.equal(dragTime(1.2, 24, 48), 1.7)
  assert.equal(dragTime(1.2, -300, 48), 0.1)
})

test('map fits across the dateline and zooms around the pointer', async () => {
  const { frameMap, project, locate, zoomAt } = await import('../studio/map-geometry.mjs')
  const view = frameMap([[179,12],[-179,13]],600,400)
  assert.equal(view.x,-180)
  assert.ok(view.scale > 100)
  const point = [210,118]
  const pin = locate(point,view,600,400)
  const zoomed = zoomAt(view,point,2,600,400)
  const [x,y] = project(pin,zoomed,600,400)
  assert.ok(Math.hypot(x-point[0],y-point[1]) < 1e-8)
})

test('map splits wrapped lines for picking and keeps labels clear of neighbours', async () => {
  const { labelBox, nearestSegment, segments } = await import('../studio/map-geometry.mjs')
  const pieces = segments([[358,50],[2,50]],360,360)
  assert.equal(pieces.length,2)
  const lines = [{entry:1,pieces}]
  for (const x of [1,359]) assert.equal(nearestSegment(lines,[x,50]).i,1)
  assert.equal(nearestSegment(lines,[180,50]),undefined)
  const first = labelBox(120,80,66,300,160,[])
  const other = labelBox(125,80,66,300,160,[first])
  assert.ok(other.right < first.x)
})

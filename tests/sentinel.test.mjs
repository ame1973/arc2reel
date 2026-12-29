import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import sharp from 'sharp'
import { createSentinel } from '../scripts/sentinel.mjs'
import { once } from 'node:events'
import { createStudio } from '../scripts/studio.mjs'
import { compile } from '../src/plan.mjs'
import { cropBounds, cropSize, matchingImages, satelliteTarget, setSatellite } from '../studio/satellite.mjs'

const auth = { clientId: 'demo', clientSecret: 'private fixture' }
const input = { bounds: [0, 0, 0.01, 0.01], year: 2024, clouds: 20, consent: true }
const png = async (alpha) => new Response(await sharp({ create: {
  width: 111, height: 111, channels: 4, background: { r: 40, g: 75, b: 20, alpha },
} }).png().toBuffer(), { headers: { 'Content-Type': 'image/png' } })
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 's2-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('the route crop includes detours; closeups target 10 m and long legs scale down', () => {
  const line = [[1, 30], [1.5, 31], [2, 30]]
  const box = cropBounds(line, 'route')
  assert.ok(box[0] < 1 && box[1] < 30 && box[2] > 2 && box[3] > 31)
  assert.ok(cropSize(box).metres > 10)
  assert.equal(cropSize(box).height, 2500)
  const close = cropBounds(line, 'arrival')
  assert.equal((close[0] + close[2]) / 2, 2)
  assert.deepEqual(cropSize(close), { width: 2000, height: 2000, metres: 10 })
  assert.throws(() => cropSize(cropBounds([[179, 0], [-179, 0]], 'route')), /bounds/)
})

test('consent, credentials and valid parameters required before contacting CDSE', async (t) => {
  const options = { directory: temp(t), auth, request: () => assert.fail('unexpected request') }
  const download = createSentinel(options)
  await assert.rejects(download({ ...input, consent: false }), /consent/)
  await assert.rejects(download({ ...input, bounds: [0, 0, 0, 1] }), /bounds/)
  await assert.rejects(download({ ...input, year: 2015 }), /settings/)
  await assert.rejects(download({ ...input, clouds: 101 }), /settings/)
  await assert.rejects(createSentinel({ ...options, auth: {} })(input), /setup/)
})

test('CDSE requests use only the crop and filters; verified imagery is cached and reusable', async (t) => {
  const directory = temp(t)
  const calls = []
  const request = async (url, init) => {
    calls.push({ url, init })
    return calls.length === 1 ? Response.json({ access_token: 'fixture', expires_in: 3600 }) : png(1)
  }
  const download = createSentinel({ directory, request, auth })
  const layer = await download({ ...input, trips: ['sensitive'] })
  assert.equal(layer.cached, false)
  assert.match(layer.file, /^sentinel-2\/[a-f0-9]{64}\.png$/)
  assert.equal(calls[0].init.body.get('grant_type'), 'client_credentials')
  assert.equal(calls[1].url, 'https://sh.dataspace.copernicus.eu/process/v1')
  assert.equal(calls[1].init.headers.Authorization, 'Bearer fixture')
  assert.doesNotMatch(calls[1].init.body, /sensitive|private fixture/)
  const payload = JSON.parse(calls[1].init.body)
  assert.deepEqual(payload.input.bounds.bbox, input.bounds)
  assert.equal(payload.input.data[0].type, 'sentinel-2-l2a')
  assert.equal(payload.input.data[0].dataFilter.maxCloudCoverage, 20)
  assert.equal((await download(input)).cached, true)
  assert.equal(calls.length, 2)
  await download({ ...input, year: 2023 })
  assert.equal(calls.length, 3)
  const doc = JSON.parse(readFileSync(new URL('../examples/round-trip.json', import.meta.url)))
  const [a, b] = doc.trips[0].legs
  setSatellite(doc, a, layer)
  setSatellite(doc, b, layer)
  assert.equal(compile(doc).legs[0].layer, a.layer)
  assert.equal(doc.credits.match(/Copernicus/g).length, 1)
  setSatellite(doc, a, null)
  assert.equal(doc.maps.layers[b.layer][0].file, layer.file)
  setSatellite(doc, b, null)
  assert.deepEqual(doc.maps.layers, {})
})

test('quota errors, missing pixels and invalid response types never replace the cache', async (t) => {
  const directory = temp(t)
  for (const [response, reason] of [
    [new Response('secret', { status: 429 }), /quota/],
    [new Response('secret'), /image/],
    [await png(0), /empty/],
  ]) {
    const request = async (url) => url.includes('identity.') ? Response.json({ access_token: 'x' }) : response
    await assert.rejects(createSentinel({ directory, request, auth })(input), reason)
  }
  assert.deepEqual(readdirSync(directory), [])
})

test('local matching checks all route points, not the framing margin or mere intersection', () => {
  const trip = { from: 'a', legs: [{ mode: 'car', to: 'b', line: { coordinates: [[1, 1], [1.5, 2], [2, 1]] } }] }
  const doc = { places: { a: { coordinates: [1, 1] }, b: { coordinates: [2, 1] } } }
  const target = { ...input, ...satelliteTarget(doc, trip, 0, 'route') }
  const small = { ...input, bounds: [1, 0.9, 2, 2] }
  const partial = { ...small, bounds: [0, 0, 2.1, 1.9] }
  const old = { ...input, year: 2021, bounds: target.bounds }
  const exact = { ...old, year: input.year }
  const wide = { ...input, bounds: [0, 0, 3, 3] }
  assert.deepEqual(matchingImages([{}, old, partial, small, wide, exact], target), [exact, wide, small, old])
  const endpoint = satelliteTarget(doc, trip, 0, 'arrival')
  assert.deepEqual(matchingImages([small, wide], endpoint), [wide])
})

test('library survives restart, reuses larger images offline and only replaces verified files', async (t) => {
  const directory = temp(t)
  const request = async (url) => url.includes('identity.') ? Response.json({ access_token: 'x', expires_in: 3600 }) : png(1)
  const first = await createSentinel({ auth, directory, request })({ ...input, trips: ['private itinerary'] })
  const offline = createSentinel({ directory, auth: {} })
  const [image] = await offline.list()
  assert.equal(image.file, first.file)
  assert.ok(image.bytes > 0 && image.saved > 0)
  assert.equal(image.width, 111)
  assert.equal(image.clouds, 20)
  const smaller = { ...input, bounds: [0.002, 0.001, 0.008, 0.008] }
  const reused = await offline(smaller)
  assert.equal(reused.cached, true)
  assert.deepEqual(reused.bounds, input.bounds)
  assert.equal(reused.file, first.file)
  await assert.rejects(offline({ ...smaller, clouds: 5 }), /setup/)
  await assert.rejects(offline({ ...smaller, bounds: [0, 0, 0.02, 0.01] }), /setup/)
  const refresh = createSentinel({ auth, directory, request: async () => new Response('private', { status: 429 }) })
  await assert.rejects(refresh({ ...input, force: true }), /quota/)
  assert.deepEqual(await offline.list(), [image])
  const sidecar = offline.path(image.file).replace(/\.png$/, '.json')
  assert.doesNotMatch(readFileSync(sidecar, 'utf8'), /private|consent|trips/)
  rmSync(sidecar)
  assert.equal((await offline.list())[0].bounds, undefined)
  assert.deepEqual(await offline.list([smaller.bounds, input.bounds]), [image])
  writeFileSync(sidecar, JSON.stringify(smaller))
  assert.equal((await offline.list())[0].bounds, undefined)
  assert.equal((await offline(input)).cached, true)
  assert.deepEqual(await offline.list(), [image])
  await assert.rejects(offline.remove('../image.png'), /file/)
  await offline.remove(image.file)
  assert.deepEqual(readdirSync(directory), [])
})

test('background jobs survive client disconnect, report transfer bytes and deduplicate queued work', async (t) => {
  const directory = temp(t)
  const data = new Uint8Array(await (await png(1)).arrayBuffer())
  let controller, requests = 0
  const request = async (url) => {
    if (url.includes('identity.')) return Response.json({ access_token: 'test', expires_in: 3600 })
    requests++
    const body = new ReadableStream({ start(stream) { controller = stream; stream.enqueue(data.subarray(0, 10)) } })
    return new Response(body, { headers: { 'Content-Type': 'image/png', 'Content-Length': data.length } })
  }
  const server = createStudio(createSentinel({ directory, auth, request })).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}`
  const send = (path, body, origin = base) => fetch(`${base}/api/sentinel${path}`, {
    method: 'POST', headers: { origin, 'content-type': 'application/json', connection: 'close' }, body: JSON.stringify(body),
  })
  async function until(check) {
    for (let i = 0; i < 100; i++) {
      const jobs = await (await fetch(`${base}/api/sentinel/jobs`)).json()
      if (check(jobs)) return jobs
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    assert.fail('job did not reach expected phase')
  }
  const task = { ...input, background: true }
  assert.equal((await send('', { ...task, consent: false })).status, 400)
  assert.equal((await send('', task, 'https://example.invalid')).status, 403)
  const accepted = await send('', task)
  assert.equal(accepted.status, 202)
  const job = await accepted.json()
  const { file } = job.image
  assert.equal((await (await send('', task)).json()).id, job.id)
  const queued = await (await send('', { ...task, bounds: [0, 0, 0.005, 0.005] })).json()
  assert.equal(queued.phase, 'queued')
  const [first] = await until(([item]) => item.bytes === 10)
  assert.equal(first.phase, 'transfer')
  assert.equal(first.total, data.length)
  assert.equal((await send('/delete', { file })).status, 409)
  controller.enqueue(data.subarray(10))
  controller.close()
  const jobs = await until((list) => list.every((item) => item.phase === 'done'))
  assert.equal(jobs[1].result.cached, true)
  assert.equal(requests, 1)
  const library = await (await send('/library', {})).json()
  assert.deepEqual(library.map((item) => item.file), [file])
  for (const prefix of ['/', '/thumb/']) {
    assert.equal((await fetch(base + prefix + file)).headers.get('content-type'), 'image/png')
  }
  assert.equal((await send('/delete', { file }, 'https://example.invalid')).status, 403)
  assert.equal((await send('/delete', { file })).status, 200)
  assert.deepEqual(await (await send('/library', {})).json(), [])
})

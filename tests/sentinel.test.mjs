import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import sharp from 'sharp'
import { createSentinel } from '../scripts/sentinel.mjs'
import { compile } from '../src/plan.mjs'
import { cropBounds, cropSize, setSatellite } from '../studio/satellite.mjs'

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

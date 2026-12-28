import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { previewCache, previewKey } from '../scripts/preview-cache.mjs'

const demo = JSON.parse(readFileSync(new URL('../examples/demo.json', import.meta.url)))

test('preview keys ignore export fps but track timeline, language, route and map settings', () => {
  const key = previewKey(demo)
  assert.ok(key)
  assert.equal(previewKey({ ...demo, fps: 60 }), key)
  for (const patch of [{ language: 'fr' }, { intro: 1.5 }, { showPreviousRoute: false }, { aspectRatio: '1:1' }]) {
    assert.notEqual(previewKey({ ...demo, ...patch }), key)
  }
  const doc = structuredClone(demo)
  doc.maps.layers = { close: [{ ...doc.maps.detail }] }
  doc.trips[0].legs[1].layer = 'close'
  assert.notEqual(previewKey(doc), key)
  doc.maps.layers.close[0].file = 'missing-preview-fixture.png'
  assert.equal(previewKey(doc), null)
})

test('only completed previews with unchanged MP4 and credits are reused', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'preview-cache-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const video = join(dir, 'preview.mp4')
  const credits = join(dir, 'credits.txt')
  const cache = previewCache(new Map([['/video', video], ['/credits', credits]]))
  const job = { phase: 'verify', result: { url: '/video', credits: '/credits' } }
  writeFileSync(video, 'video')
  writeFileSync(credits, 'credits')
  cache.remember('key', job)
  assert.equal(cache.get('key'), undefined)
  job.phase = 'done'
  cache.remember('key', job)
  assert.equal(cache.get('key'), job)
  writeFileSync(video, 'modified video')
  assert.equal(cache.get('key'), undefined)
  cache.remember('key', job)
  rmSync(credits)
  assert.equal(cache.get('key'), undefined)
})

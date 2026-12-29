import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { cameraGroups, compile } from '../src/plan.mjs'
import { insertStop, removePlace, removeStop } from '../studio/model.mjs'
import { satelliteTarget, setSatellite } from '../studio/satellite.mjs'

const demo = () => JSON.parse(readFileSync(new URL('../examples/demo.json', import.meta.url)))

test('a fixed shot spans car, ferry and car without merging legs or changing timings', () => {
  for (const options of [{ draft: true }, { fps: 30 }, { fps: 60, aspectRatio: '16:9' }]) {
    const doc = { ...demo(), ...options }
    const grouped = compile(doc)
    const shot = grouped.legs.slice(5, 8)
    assert.deepEqual(shot.map((leg) => leg.mode), ['C', 'B', 'C'])
    assert.deepEqual(shot[0].camera, { first: 5, last: 7 })
    assert.ok(shot.every((leg) => leg.camera === shot[0].camera))
    assert.deepEqual(grouped.legs.map((leg) => leg.historyStart), [0, 1, 2, 3, 4, 5, 5, 5, 8])
    for (const leg of doc.trips[1].legs) delete leg.shareCamera
    const independent = compile(doc)
    assert.equal(grouped.total, independent.total)
    assert.equal(grouped.totalFrames, independent.totalFrames)
    assert.deepEqual(grouped.counts, independent.counts)
    const timings = (plan) => plan.legs.map(({ start, arrive, end }) => [start, arrive, end])
    assert.deepEqual(timings(grouped), timings(independent))
    assert.ok(independent.legs.every(({ camera }) => camera.first === camera.last))
  }
})

test('camera links cannot cross trips and an unchecked link starts another shot', () => {
  const doc = demo()
  const trip = doc.trips[1]
  for (const invalid of [true, 'false', 1, null]) {
    trip.legs[0].shareCamera = invalid
    assert.throws(() => compile(doc), /trips\[1\]\.legs\[0\]\.shareCamera/)
  }
  trip.legs[0].shareCamera = false
  trip.legs[2].shareCamera = false
  const plan = compile(doc)
  assert.deepEqual(plan.legs[5].camera, { first: 5, last: 5 })
  assert.deepEqual(plan.legs[6].camera, { first: 6, last: 7 })
  assert.equal(plan.legs[7].historyStart, 6)
})

test('insertion, deletion and place removal keep shot boundaries inside the trip', () => {
  const doc = demo()
  const trip = doc.trips[1]
  insertStop(trip, 2, 'Seoul')
  assert.deepEqual(cameraGroups(trip)[2], { first: 1, last: 4 })
  removeStop(trip, 2)
  assert.deepEqual(cameraGroups(trip)[2], { first: 1, last: 3 })
  removePlace(doc, 'ShimabaraPort')
  assert.deepEqual(cameraGroups(trip)[1], { first: 1, last: 2 })
  removeStop(trip, 1)
  assert.deepEqual(cameraGroups(trip)[1], { first: 1, last: 1 })
})

test('a single group crop covers detours, applies one layer and leaves adjacent flights alone', () => {
  const doc = demo()
  const trip = doc.trips[1]
  const target = satelliteTarget(doc, trip, 2, 'group')
  assert.deepEqual(target.legs, trip.legs.slice(1, 4))
  assert.deepEqual(satelliteTarget(doc, trip, 1, 'group').bounds, target.bounds)
  assert.deepEqual(satelliteTarget(doc, trip, 3, 'group').bounds, target.bounds)
  const [west, south, east, north] = target.bounds
  const layer = { file: `sentinel-2/${'a'.repeat(64)}.png`, bounds: target.bounds, year: 2025 }
  for (const leg of target.legs) {
    for (const [x, y] of leg.line.coordinates) assert.ok(x > west && x < east && y > south && y < north)
    setSatellite(doc, leg, layer)
  }
  const keys = Object.keys(doc.maps.layers)
  assert.equal(keys.length, 1)
  assert.deepEqual(compile(doc).legs.slice(4).map((leg) => leg.layer), [undefined, keys[0], keys[0], keys[0], undefined])
  assert.equal(satelliteTarget(doc, trip, 2, 'route').legs.length, 1)
  insertStop(trip, 2, 'Seoul')
  assert.equal(trip.legs[2].layer, keys[0])
  removeStop(trip, 2)
  for (const leg of target.legs) setSatellite(doc, leg, null)
  assert.deepEqual(doc.maps.layers, {})
})

test('leg cameras override the film default without breaking shared shot boundaries', () => {
  const doc = demo()
  for (const mode of ['auto', 'cinematic', 'follow', 'fixed', 'panorama']) {
    doc.camera = { mode }
    assert.equal(compile(doc).legs[1].view.mode,mode)
  }
  const custom = { mode: 'custom', center:[130,33], tilt:25, zoom:12 }
  doc.trips[0].legs[1].camera = custom
  const plan = compile(doc)
  assert.deepEqual(plan.legs[1].view, custom)
  assert.equal(plan.legs[0].view.mode, 'panorama')
  assert.equal(plan.legs[5].camera, plan.legs[7].camera)
  for (const bad of [{ tilt:90 },{ zoom:0 },{ center:[-190,0] },{ mode:'unknown' }]) {
    doc.camera = { ...custom, ...bad }
    assert.throws(() => compile(doc), /camera/)
  }
})

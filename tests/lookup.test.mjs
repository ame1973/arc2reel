import assert from 'node:assert/strict'
import test from 'node:test'
import { createLookup } from '../scripts/lookup.mjs'

const from = [1, 2]
const to = [1.5, 2.1]
const mid = [1.2, 2]

test('name lookup returns candidates in longitude-first order and caches a repeated query', async () => {
  let calls = 0
  const lookup = createLookup(async (url) => {
    calls++
    assert.equal(url.searchParams.get('q'), 'Example & Station')
    assert.equal(url.searchParams.get('accept-language'), 'ja')
    assert.equal(url.searchParams.has('trips'), false)
    return Response.json([
      { display_name: 'Station A', lon: '1', lat: '2', address: { country_code: 'fr' } },
      { display_name: 'Station B', lon: '1.5', lat: '2.1' },
      { display_name: 'Invalid', lon: '1', lat: '91' },
    ])
  })
  const input = { query: ' Example & Station ', language: 'ja', trips: ['private'] }
  const results = await lookup(input)
  assert.equal(results.length, 2)
  assert.deepEqual(results[0], { address: 'Station A', coordinates: from, flag: 'fr' })
  assert.deepEqual(results[1].coordinates, to)
  assert.deepEqual(await lookup(input), results)
  await assert.rejects(lookup({ query: 'Another' }), /rate/)
  assert.equal(calls, 1)
})

test('transport profiles use only endpoints, discard elevation and restore exact pins', async () => {
  for (const [mode, profile] of Object.entries({ car: 'car-fast', bicycle: 'trekking', train: 'rail' })) {
    const snap = [1.001, 2]
    const lookup = createLookup(async (url) => {
      assert.equal(url.hostname, 'brouter.de')
      assert.equal(url.searchParams.get('profile'), profile)
      assert.equal(url.searchParams.get('lonlats'), '1,2|1.5,2.1')
      const geometry = { type: 'LineString', coordinates: [snap, [...mid, 10], mid, to] }
      return Response.json({ features: [{ geometry }] })
    })
    assert.deepEqual(await lookup({ mode, from, to }), {
      type: 'LineString', coordinates: [from, snap, mid, to],
    })
  }
})

test('ferry lookup selects a matching direct sailing, in either direction', async () => {
  const way = (line) => ({ geometry: line.map(([lon, lat]) => ({ lon, lat })) })
  const lookup = createLookup(async (url) => {
    assert.equal(url.hostname, 'overpass-api.de')
    assert.match(url.searchParams.get('data'), /way\[route=ferry\]\(around:3000,2,1\)/)
    return Response.json({ elements: [way([from, mid]), way([to, mid, from])] })
  })
  const line = await lookup({ mode: 'ferry', from, to })
  assert.deepEqual(line.coordinates, [from, mid, to])
  await assert.rejects(lookup({ mode: 'ferry', from, to: [5, 5] }), /route/)
})

test('invalid input and flights make no online requests; no invented route on failure', async () => {
  const lookup = createLookup(() => assert.fail('Unexpected network request'))
  await assert.rejects(lookup({ query: ' ' }), /name/)
  await assert.rejects(lookup({ mode: 'flight', from, to }), /mode/)
  await assert.rejects(lookup({ mode: 'train', from, to: from }), /coordinates/)
  await assert.rejects(lookup({ mode: 'car', from: [181, 0], to }), /coordinates/)
  const offline = createLookup(async () => new Response(null, { status: 503 }))
  await assert.rejects(offline({ mode: 'train', from, to }), /offline/)
  const empty = createLookup(async () => Response.json({ features: [] }))
  await assert.rejects(empty({ mode: 'bicycle', from, to }), /route/)
})

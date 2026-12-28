import assert from 'node:assert/strict'
import test from 'node:test'
import { frameWriter } from '../scripts/frame-writer.mjs'

test('parallel frames reach the encoder in order, respecting backpressure', async () => {
  const written = []
  const gate = Promise.withResolvers()
  const accept = frameWriter(async (buffer) => {
    written.push(buffer)
    if (buffer === 'first') await gate.promise
  })
  const third = accept('third', 2)
  const first = accept('first', 0)
  const second = accept('second', 1)
  assert.deepEqual(written, ['first'])
  await assert.rejects(accept('duplicate', 1), /Duplicate frame/)
  gate.resolve()
  await Promise.all([first, second, third])
  assert.deepEqual(written, ['first', 'second', 'third'])
  await assert.rejects(accept('duplicate', 0), /Duplicate frame/)
})

test('an encoder error releases all waiting frame callbacks', async () => {
  const accept = frameWriter(async () => { throw Error('encoder stopped') })
  const writes = [accept('late', 1), accept('early', 0)]
  await Promise.all(writes.map((p) => assert.rejects(p, /encoder stopped/)))
  await assert.rejects(accept('last', 2), /encoder stopped/)
})

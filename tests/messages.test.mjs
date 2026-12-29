import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { interfaceLocale, relabel, traditional, translate } from '../studio/messages.mjs'

test('interface language is independent of film language and treats substitutions as text', () => {
  assert.equal(interfaceLocale('zh-HK'), 'zh-TW')
  assert.equal(interfaceLocale('ja'), 'en')
  assert.equal(translate('zh-TW', 'Trip {}', 2), '第 2 趟')
  assert.equal(translate('en', 'Trip {}', '$&'), 'Trip $&')
  assert.equal(relabel('Saved locally 14:25', 'en', 'zh-TW'), '本機已儲存 14:25')
  assert.equal(relabel('English', 'en', 'zh-TW'), 'English')
})

test('Studio messages and accessible labels have translations with matching slots', () => {
  const root = new URL('../studio/', import.meta.url)
  for (const file of readdirSync(root).filter((name) => /\.(mjs|html)$/.test(name))) {
    if (file === 'messages.mjs') continue
    const source = readFileSync(new URL(file, root), 'utf8')
    for (const [,key] of source.matchAll(/(?:\bt\('|data-(?:message|label)=")([^'"]+)['"]/g)) {
      assert.ok(Object.hasOwn(traditional,key), `${file}: ${key}`)
      assert.equal(key.includes('{}'),traditional[key].includes('{}'), key)
    }
  }
})

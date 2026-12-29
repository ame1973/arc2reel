import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import test from 'node:test'
import { compile } from '../src/plan.mjs'

const root = resolve(import.meta.dirname, '..')
const read = (file) => readFileSync(join(root, file), 'utf8')
const scripts = JSON.parse(read('package.json')).scripts

function filesIn(folder, pattern) {
  return readdirSync(join(root, folder), { recursive: true })
    .filter((file) => pattern.test(file))
    .map((file) => join(folder, file))
}

const docs = [
  ...readdirSync(root).filter((file) => file.endsWith('.md')),
  ...filesIn('docs', /\.md$/),
]

test('source and examples use spaces, LF and a final newline', () => {
  const files = ['src', 'scripts', 'tests', 'examples', 'studio'].flatMap((dir) =>
    filesIn(dir, /\.(mjs|cjs|jsx|json|html|css)$/),
  )
  for (const file of files) {
    const text = read(file)
    assert.doesNotMatch(text, /\r|\t| +$/m, file)
    assert.ok(text.endsWith('\n'), file)
  }
})

test('project guides link to their translation and existing local files', () => {
  for (const file of docs) {
    const other = file.endsWith('.zh-TW.md')
      ? file.replace(/\.zh-TW\.md$/, '.md')
      : file.replace(/\.md$/, '.zh-TW.md')
    const links = []
    const targets = /(?:\]\(|<(?:video|img)\b[^>]*?\bsrc=")([^"\s)#]+)/g
    for (const [, target] of read(file).matchAll(targets)) {
      if (/^[a-z]+:/i.test(target)) continue
      const path = resolve(root, dirname(file), target)
      assert.ok(existsSync(path), `${file}: broken link to ${target}`)
      links.push(relative(root, path))
    }
    assert.ok(links.includes(other), `${file}: missing link to ${other}`)
  }
})

test('translations share code samples and refer to real npm scripts', () => {
  const blocks = (text) => text.match(/```[\s\S]*?```/g) ?? []
  for (const file of docs) {
    const text = read(file)
    for (const [, script] of text.matchAll(/npm run ([\w:-]+)/g)) {
      assert.ok(Object.hasOwn(scripts, script), `${file}: unknown ${script}`)
    }
    if (file.endsWith('.zh-TW.md')) continue
    const translated = read(file.replace(/\.md$/, '.zh-TW.md'))
    assert.deepEqual(blocks(text), blocks(translated), file)
  }
})

test('itinerary snippets compile when applied to the demo', () => {
  const guide = read('docs/itinerary.md')
  const snippets = [...guide.matchAll(/```json\n([\s\S]*?)```/g)]
  const [legs, maps] = snippets.map(([, json]) => JSON.parse(json))
  const doc = JSON.parse(read('examples/demo.zh-TW.json'))
  doc.trips[1].legs.splice(1, 3, ...legs)
  doc.trips[0].legs[2].layer = 'seoul'
  doc.maps = maps
  const grouped = compile(doc).legs.slice(5, 8)
  assert.deepEqual(grouped.map((leg) => leg.mode), ['C', 'B', 'C'])
  assert.ok(grouped.every((leg) => leg.camera.first === 5 && leg.camera.last === 7))
})

test('film settings examples compile with bundled maps in both documented languages', () => {
  for (const name of ['cinematic', 'recap']) {
    const doc = JSON.parse(read(`examples/${name}.json`))
    assert.ok(existsSync(join(root, 'assets', doc.maps.base)))
    assert.ok(existsSync(join(root, 'assets', doc.maps.detail.file)))
    assert.equal(doc.maps.layers, undefined)
    for (const language of ['en', 'zh-TW']) {
      const plan = compile({ ...doc, language })
      if (name === 'cinematic') {
        assert.deepEqual(plan.legs.map((leg) => leg.view.mode), ['cinematic', 'fixed'])
      } else {
        assert.ok(doc.openingTitle[language] && doc.closingTitle[language])
        assert.equal(doc.detailedRecap, true)
        assert.equal(plan.visited.size, 2)
      }
    }
  }
})

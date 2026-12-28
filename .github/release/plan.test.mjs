import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { plan } from './plan.mjs'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'release-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  git('init', '-q', '-b', 'master')
  git('config', 'user.name', 'Release fixture')
  git('config', 'user.email', 'fixture@example.invalid')
  git('config', 'commit.gpgSign', 'false')
  const commit = (message) => {
    git('commit', '-q', '--allow-empty', '-m', message)
    return git('rev-parse', 'HEAD')
  }
  const releases = []
  const publish = (tag, options) => {
    git('tag', tag)
    releases.push({ tag_name: tag, ...options })
  }
  const inspect = () => plan({ root, repository: 'fixture/example', releases, revision: git('rev-parse', 'HEAD') })
  return { git, commit, publish, inspect }
}

test('first releasable change starts at 1.0.0; reruns do not bump a published revision', async (t) => {
  const { commit, publish, inspect } = fixture(t)
  commit('ci: set up automation')
  assert.equal(await inspect(), null)
  commit('feat: add a route')
  const first = await inspect()
  assert.equal(first.version, '1.0.0')
  assert.deepEqual(await inspect(), first)
  publish('v1.0.0')
  assert.equal(await inspect(), null)
  for (const type of ['docs', 'test', 'ci', 'chore', 'refactor', 'build', 'style']) commit(`${type}: internal`)
  assert.equal(await inspect(), null)
})

test('use the highest increment and generate notes only for changes since the stable release', async (t) => {
  const { commit, publish, inspect } = fixture(t)
  commit('feat: old change')
  publish('v1.9.0')
  commit('fix: earlier fix')
  publish('v1.10.0')
  commit('perf: reduce render time')
  assert.equal((await inspect()).version, '1.10.1')
  commit('fix(ui): repair layout (#12)')
  commit('docs: internal notes')
  commit('feat: add a vehicle')
  const result = await inspect()
  assert.equal(result.version, '1.11.0')
  assert.match(result.notes, /compare\/v1\.10\.0\.\.\.v1\.11\.0/)
  assert.match(result.notes, /repair layout/)
  assert.match(result.notes, /add a vehicle/)
  assert.doesNotMatch(result.notes, /earlier fix|old change|internal notes/)
  commit('feat(api)!: replace the input schema')
  assert.equal((await inspect()).version, '2.0.0')
})

test('skip drafts, prereleases, unpublished tags and unrelated histories', async (t) => {
  const { commit, publish, git, inspect } = fixture(t)
  commit('feat: baseline')
  publish('v1.0.0')
  git('checkout', '-qb', 'other')
  commit('feat: unrelated')
  publish('v3.0.0')
  git('checkout', '-q', 'master')
  commit('fix: correct the frame count')
  publish('v1.1.0', { draft: true })
  publish('v1.2.0', { prerelease: true })
  publish('v1.3.0-rc.1')
  git('tag', 'v2.1.0')
  assert.equal((await inspect()).version, '1.0.1')
  commit('refactor: replace fields\n\nBREAKING CHANGE: rename fields')
  assert.equal((await inspect()).version, '2.0.0')
})

test('a reverted feature cancels out and an unfinished tag cannot move', async (t) => {
  const { commit, publish, git, inspect } = fixture(t)
  commit('feat: baseline')
  publish('v1.0.0')
  const hash = commit('feat: temporary change')
  commit(`revert: feat: temporary change\n\nThis reverts commit ${hash}.`)
  assert.equal(await inspect(), null)
  commit('fix: correct a label')
  git('tag', 'v1.0.1')
  assert.equal((await inspect()).version, '1.0.1')
  commit('docs: clarify labels')
  await assert.rejects(inspect(), /belongs to another revision/)
})

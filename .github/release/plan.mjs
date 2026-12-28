import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, writeFileSync } from 'node:fs'
import { cwd, env } from 'node:process'
import { analyzeCommits } from '@semantic-release/commit-analyzer'
import { generateNotes } from '@semantic-release/release-notes-generator'

const stable = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const preset = { preset: 'conventionalcommits', presetConfig: {} }

function nextVersion(base, type) {
  if (!base) return '1.0.0'
  const parts = base.slice(1).split('.').map(BigInt)
  const index = ['major', 'minor', 'patch'].indexOf(type)
  assert.ok(index >= 0, 'Expected a stable version increment')
  parts[index]++
  return parts.fill(0n, index + 1).join('.')
}

export async function plan({ releases, repository, revision, root = cwd() }) {
  const git = (...args) => execFileSync('git', args, {
    cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
  }).trim()
  assert.equal(git('rev-parse', 'HEAD'), revision, 'Unexpected checkout')

  // Only published stable releases in this history are valid baselines.
  const published = new Set(releases.filter((r) => !r.draft && !r.prerelease).map((r) => r.tag_name))
  const tags = git('tag', '--merged', revision, '--sort=-version:refname', '--list', 'v*').split('\n')
  const base = tags.find((tag) => stable.test(tag) && published.has(tag))
  const range = base ? `refs/tags/${base}..${revision}` : revision
  const fields = git('log', '--no-show-signature', '--format=%H%x00%B%x00', range).split('\0')
  const commits = []
  for (let i = 0; i + 1 < fields.length; i += 2) {
    commits.push({ hash: fields[i].trim(), message: fields[i + 1].trim() })
  }
  const context = { cwd: root, commits, logger: { log() {} } }
  const type = await analyzeCommits(preset, context)
  if (!type) return null

  const version = nextVersion(base, type)
  const tag = `v${version}`
  assert.ok(!published.has(tag), 'Version already published on a different history')
  if (git('tag', '--list', tag)) {
    assert.equal(git('rev-parse', `refs/tags/${tag}`), revision, 'Version tag belongs to another revision')
  }
  const date = new Date(git('show', '-s', '--format=%cI', revision)).toISOString().slice(0, 10)
  const notes = await generateNotes({
    ...preset, writerOpts: { finalizeContext: (data) => ({ ...data, date }) },
  }, {
    ...context,
    options: { repositoryUrl: `https://github.com/${repository}` },
    lastRelease: base ? { gitTag: base, gitHead: git('rev-parse', `refs/tags/${base}^{commit}`) } : {},
    nextRelease: { version, gitTag: tag, gitHead: revision },
  })
  return { version, notes }
}

if (import.meta.main) {
  const repository = env.GITHUB_REPOSITORY
  const pages = JSON.parse(execFileSync('gh', [
    'api', '--paginate', '--slurp', `repos/${repository}/releases?per_page=100`,
  ], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }))
  assert.ok(Array.isArray(pages) && pages.every(Array.isArray), 'Invalid release history')
  const result = await plan({ repository, revision: env.GITHUB_SHA, releases: pages.flat() })
  if (result) {
    writeFileSync('release-notes.md', result.notes)
    appendFileSync(env.GITHUB_OUTPUT, `version=${result.version}\n`)
  }
  appendFileSync(env.GITHUB_STEP_SUMMARY, result ? `## Planned v${result.version}\n\n${result.notes}\n` : 'No releasable changes.\n')
}

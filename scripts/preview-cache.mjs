import { createHash } from 'node:crypto'
import { statSync } from 'node:fs'
import { mapFiles, overlayFiles } from './render-assets.mjs'

function fingerprint(paths) {
  const hash = createHash('sha256')
  for (const path of paths) {
    const stat = statSync(path, { throwIfNoEntry: false })
    if (!stat?.isFile()) return null
    hash.update(JSON.stringify([path, stat.size, stat.mtimeMs, stat.ctimeMs]))
  }
  return hash.digest('hex')
}

// Preview rate is fixed, so changing only the final export FPS is a cache hit.
export function previewKey(config, selection = 'all') {
  const maps = mapFiles(config, '.work/studio/input.json')
  const assets = fingerprint([...maps.values(), ...overlayFiles(config).values()])
  if (!assets) return null
  return createHash('sha256')
    .update(JSON.stringify({ ...config, draft: true, fps: undefined }))
    .update(assets)
    .update(selection)
    .digest('hex')
}

// Reuse only verified files from this server session. Keep the original job
// and download URLs intact; dropping a cache entry never deletes user files.
export function previewCache(files) {
  const entries = new Map()
  const outputs = ({ result }) => fingerprint([files.get(result.url), files.get(result.credits)])
  return {
    get(key) {
      const entry = entries.get(key)
      if (!entry) return
      entries.delete(key)
      if (outputs(entry.job) !== entry.stamp) return
      entries.set(key, entry)
      return entry.job
    },
    remember(key, job) {
      if (!key || job.phase !== 'done') return
      const stamp = outputs(job)
      if (!stamp) return
      entries.set(key, { job, stamp })
      if (entries.size > 8) entries.delete(entries.keys().next().value)
    },
  }
}

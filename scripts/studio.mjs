import { createServer } from 'node:http'
import { createReadStream, statSync, mkdirSync, writeFileSync, unlinkSync, rmSync, readFileSync } from 'node:fs'
import { pipeline } from 'node:stream'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { extname } from 'node:path'
import { createLookup } from './lookup.mjs'
import { createSentinel, sentinelQueue } from './sentinel.mjs'
import { previewCache, previewKey } from './preview-cache.mjs'
import { compile, previewRange } from '../src/plan.mjs'

const host = '127.0.0.1'
const types = {
  '.jpg': 'image/jpeg', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.mjs': 'text/javascript',
  '.json': 'application/json', '.mp4': 'video/mp4', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8',
}
const assets = new Map([
  ['/', 'studio/index.html'],
  ['/flags.json', 'node_modules/flag-icons/country.json'],
  ...[
    'studio/satellite-library.mjs', 'studio/satellite-jobs.mjs', 'studio/controls.mjs', 'studio/satellite-dialog.mjs', 'studio/satellite.mjs',
    'studio/messages.mjs', 'studio/timeline.mjs', 'studio/map.mjs', 'studio/map-geometry.mjs', 'assets/earth.jpg', 'assets/korea.jpg',
    'studio/history.mjs', 'studio/app.mjs', 'studio/editor.mjs', 'studio/model.mjs', 'studio/style.css',
    'src/themes.mjs', 'src/plan.mjs', 'src/languages.mjs', 'assets/NotoSansTC.ttf', 'assets/logo.svg',
    'examples/demo.json', 'examples/round-trip.json', 'examples/world.json',
    'docs/demo-preview.mp4', 'docs/demo-preview.zh-TW.mp4',
    'docs/world-preview.mp4', 'docs/world-preview.zh-TW.mp4',
  ].map((file) => ['/' + file, file]),
])

function serve(req, res, file) {
  const { size } = statSync(file)
  const headers = { 'Content-Type': types[extname(file)], 'Accept-Ranges': 'bytes' }
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '')
  const start = range ? Number(range[1]) : 0
  const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1
  if (start > end) return res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end()
  if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`
  headers['Content-Length'] = end - start + 1
  res.writeHead(range ? 206 : 200, headers)
  pipeline(createReadStream(file, { start, end }), res, () => {})
}

export function validateJob({ action, config, languages, selection }) {
  if (!['preview', 'render'].includes(action)) throw Error('Unknown action')
  if (languages !== undefined) throw Error('Choose a single language in the itinerary')
  if (selection !== undefined && action !== 'preview') throw Error('Cannot trim an export')
  return previewRange(compile({ ...config, draft: action === 'preview' }), selection).length
}

async function invoke(args, progress) {
  const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] })
  let errors = ''
  child.stderr.on('data', (data) => { errors = (errors + data).slice(-6000) })
  child.stdout.on('data', (data) => {
    for (const match of String(data).matchAll(/(\d+) frames/g)) progress?.(Number(match[1]))
  })
  const [code] = await once(child, 'close')
  if (code !== 0) {
    const reason = errors.split('\n').find((line) => /Error:|^AssertionError/.test(line))
    throw Error(reason || errors.trim().slice(-500) || 'Render failed')
  }
}

// Reuse the CLI lock and encoder. Neither input paths nor output paths come from the browser.
async function processJob(job, { action, config, selection }, files, stills) {
  mkdirSync('.work/studio', { recursive: true })
  const language = config.language ?? 'en'
  const name = `studio-${job.id}-${language}`
  const input = `.work/studio/${name}.json`
  job.language = language
  job.frame = 0
  const draft = action === 'preview'
  const still = selection?.startsWith('frame:')
  writeFileSync(input, JSON.stringify({ ...config, draft }), { flag: 'wx', mode: 0o600 })
  try {
    if (still) {
      const frame = Number(selection.slice(6))
      const folder = `.work/studio/${name}`
      const url = `/media/${name}/still.png`
      try {
        await invoke(['scripts/run.mjs', 'still', input, String(frame)])
        stills.set(url, readFileSync(`${folder}/frame-${String(frame).padStart(4, '0')}.png`))
        if (stills.size > 8) stills.delete(stills.keys().next().value)
        job.result = { language, url, frame }
        job.phase = 'done'
      } finally { rmSync(folder, { recursive: true, force: true }) }
      return
    }
    const clip = selection ? [selection] : []
    await invoke(['scripts/run.mjs', 'render', input, ...clip], (n) => { job.frame = n })
    job.phase = 'verify'
    await invoke(['scripts/verify.mjs', input, '', ...clip])
    const url = `/media/${name}/${name}.mp4`
    const credits = `/media/${name}/credits.txt`
    files.set(url, `out/${name}/${name}.mp4`)
    files.set(credits, `out/${name}/credits.txt`)
    job.result = { language, url, credits }
    job.phase = 'done'
  } finally {
    unlinkSync(input)
  }
}

async function readRequest(req) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > 2 * 1024 * 1024) throw Error('Maximum itinerary size: 2 MiB')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export function createStudio(sentinel = createSentinel()) {
  const downloads = sentinelQueue(sentinel)
  const lookup = createLookup()
  const jobs = new Map()
  const files = new Map(assets)
  const stills = new Map()
  const previews = previewCache(files)
  let busy = false
  return createServer(async (req, res) => {
    const send = (code, value) => res.writeHead(code, {
      'Content-Type': 'application/json',
    }).end(JSON.stringify(value))
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
    const authority = `${host}:${req.socket.localPort}`
    if (req.headers.host !== authority ||
        (req.headers.origin && req.headers.origin !== `http://${authority}`)) {
      return send(403, { error: 'Use the local Studio address' })
    }
    try {
      if (req.method === 'GET') {
        if (/^\/sentinel-2\/[a-f0-9]{64}\.png$/.test(req.url)) {
          return serve(req, res, sentinel.path(req.url.slice(1)))
        }
        const thumb = /^\/thumb\/(sentinel-2\/[a-f0-9]{64}\.png)$/.exec(req.url)
        if (thumb) {
          try {
            const image = await sentinel.thumbnail(thumb[1])
            return res.writeHead(200, { 'Content-Type': 'image/png' }).end(image)
          } catch { return send(404, { error: 'image' }) }
        }
        if (req.url === '/api/sentinel/jobs') return send(200, downloads.jobs)
        if (stills.has(req.url)) return res.writeHead(200, { 'Content-Type': 'image/png' }).end(stills.get(req.url))
        if (files.has(req.url)) return serve(req, res, files.get(req.url))
        const flag = /^\/flags\/([a-z]{2})\.svg$/.exec(req.url)
        if (flag) return serve(req, res, `node_modules/flag-icons/flags/4x3/${flag[1]}.svg`)
        if (jobs.has(req.url)) return send(200, jobs.get(req.url))
      }
      if (req.method !== 'POST' || !['/api/jobs', '/api/lookup', '/api/sentinel', '/api/sentinel/library', '/api/sentinel/delete'].includes(req.url)) return send(404, { error: 'Not found' })
      if (!req.headers.origin || req.headers['content-type'] !== 'application/json') {
        return send(403, { error: 'Expected same-origin JSON' })
      }
      const data = await readRequest(req)
      if (req.url === '/api/sentinel/library') {
        try { return send(200, await sentinel.list(data.hints)) }
        catch { return send(400, { error: 'library' }) }
      }
      if (req.url === '/api/sentinel/delete') {
        if (busy || downloads.pending.has(data.file)) return send(409, { error: 'busy' })
        await sentinel.remove(data.file)
        return send(200, { deleted: true })
      }
      if (req.url === '/api/sentinel') {
        if (data.background === true) return send(202, downloads.enqueue(data))
        return send(200, await sentinel(data))
      }
      if (req.url === '/api/lookup') return send(200, await lookup(data))
      const total = validateJob(data)
      const key = data.action === 'preview' && !data.selection?.startsWith('frame:')
        ? previewKey(data.config, data.selection) : null
      const cached = key && previews.get(key)
      if (cached) return send(200, { ...cached, cached: true })
      if (busy) return send(409, { error: 'Renderer busy. Wait for the current job.' })
      const job = { id: randomUUID(), phase: data.action, total }
      jobs.set(`/api/jobs/${job.id}`, job)
      busy = true
      processJob(job, data, files, stills)
        .then(() => previews.remember(key, job))
        .catch((error) => {
          job.error = error.message
          job.phase = 'error'
        }).finally(() => { busy = false })
      send(202, job)
    } catch (error) {
      send(400, { error: error.message })
    }
  })
}

if (process.argv[1] === import.meta.filename) {
  const port = Number(process.env.PORT || 4173)
  createStudio().listen(port, host, () => console.log(`ArcToReel Studio: http://${host}:${port}`))
}

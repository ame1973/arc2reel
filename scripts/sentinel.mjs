import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import sharp from 'sharp'
import { compatible, cropSize, matchingImages } from '../studio/satellite.mjs'

const authUrl = 'https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token'
const processUrl = 'https://sh.dataspace.copernicus.eu/process/v1'
const evalscript = `//VERSION=3
function setup() {
  return {input: ['B04', 'B03', 'B02', 'dataMask'], output: {bands: 4}}
}
function evaluatePixel(s) {
  return [2.5 * s.B04, 2.5 * s.B03, 2.5 * s.B02, s.dataMask]
}`

function credentials() {
  const file = '.env.sentinel'
  const local = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {}
  return {
    clientId: process.env.CDSE_CLIENT_ID || local.CDSE_CLIENT_ID,
    clientSecret: process.env.CDSE_CLIENT_SECRET || local.CDSE_CLIENT_SECRET,
  }
}

async function readImage(response, width, height, progress) {
  const total = Number(response.headers.get('content-length')) || null
  progress('transfer', 0, total)
  if (response.headers.get('content-type')?.split(';')[0] !== 'image/png') throw Error('image')
  const chunks = []
  let bytes = 0
  for await (const chunk of response.body) {
    bytes += chunk.length
    if (bytes > 32 * 1024 * 1024) throw Error('image')
    chunks.push(chunk)
    progress('transfer', bytes, total)
  }
  progress('verify')
  const png = Buffer.concat(chunks)
  const image = sharp(png, { limitInputPixels: width * height })
  const info = await image.metadata()
  if (info.format !== 'png' || info.width !== width || info.height !== height || !info.hasAlpha) throw Error('image')
  const pixels = await image.raw().toBuffer()
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) return png
  throw Error('empty')
}

// Keep the original request serialization stable: its digest also identifies pre-library PNGs.
function describe({ bounds, year, clouds }) {
  const { width, height, metres } = cropSize(bounds)
  if (!Number.isInteger(year) || year < 2017 || year > new Date().getUTCFullYear() ||
      !Number.isInteger(clouds) || clouds < 0 || clouds > 100) throw Error('settings')
  const timeRange = { from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` }
  const dataFilter = { timeRange, mosaickingOrder: 'leastCC', maxCloudCoverage: clouds }
  const body = JSON.stringify({
    input: {
      bounds: { bbox: bounds, properties: { crs: 'http://www.opengis.net/def/crs/OGC/1.3/CRS84' } },
      data: [{ type: 'sentinel-2-l2a', dataFilter }],
    },
    output: { width, height, responses: [{ identifier: 'default', format: { type: 'image/png' } }] },
    evalscript,
  })
  const name = createHash('sha256').update(body).digest('hex') + '.png'
  const image = { file: `sentinel-2/${name}`, bounds, year, clouds, width, height, metres }
  return { image, body }
}

function prepare(input) {
  if (input?.consent !== true) throw Error('consent')
  return describe(input)
}

async function atomicWrite(target, data) {
  const temp = `${target}.${randomUUID()}.tmp`
  try {
    await writeFile(temp, data, { flag: 'wx', mode: 0o600 })
    await rename(temp, target)
  } finally {
    await rm(temp, { force: true })
  }
}

export function createSentinel({ request = fetch, directory = 'private/sentinel-2', auth = credentials() } = {}) {
  let token, expires, busy = false
  async function post(url, headers, body) {
    const response = await request(url, {
      method: 'POST', headers, body, redirect: 'error', signal: AbortSignal.timeout(90000),
    })
    if (response.status === 429) throw Error('quota')
    if (response.status === 401 || response.status === 403 || !response.ok && url === authUrl) {
      token = null
      throw Error('auth')
    }
    if (!response.ok) throw Error('service')
    return response
  }
  async function accessToken() {
    if (token && Date.now() < expires) return token
    const response = await post(authUrl, { 'Content-Type': 'application/x-www-form-urlencoded' },
      new URLSearchParams({ grant_type: 'client_credentials', client_id: auth.clientId, client_secret: auth.clientSecret }))
    const data = await response.json()
    if (!data.access_token) throw Error('auth')
    expires = Date.now() + (data.expires_in - 60) * 1000
    token = data.access_token
    return token
  }
  async function download(input, progress = () => {}) {
    const { image, body } = prepare(input)
    const { file, width, height } = image
    if (busy) throw Error('busy')
    busy = true
    try {
      progress('checking')
      if (input.force !== true) {
        const images = await list()
        const exact = images.find((entry) => entry.file === file)
        if (exact && !exact.bounds) {
          await remember(image)
          return { ...image, cached: true }
        }
        const match = matchingImages(images, image).find((entry) => compatible(entry, image))
        if (match) return { ...match, cached: true }
      }
      if (!auth.clientId || !auth.clientSecret) throw Error('setup')
      progress('auth')
      const access = await accessToken()
      progress('processing')
      const response = await post(processUrl, {
        Authorization: `Bearer ${access}`, 'Content-Type': 'application/json', Accept: 'image/png',
      }, body)
      const png = await readImage(response, width, height, progress)
      progress('saving')
      await mkdir(directory, { recursive: true, mode: 0o700 })
      // Commit the PNG last. A failed refresh leaves the previous image usable.
      await remember(image)
      await atomicWrite(path(file), png)
      return { ...image, cached: false }
    } catch (error) {
      // Never expose OAuth responses, local paths or provider error bodies.
      if (['setup', 'auth', 'quota', 'empty', 'image', 'service'].includes(error.message)) throw error
      throw Error('service', { cause: error })
    } finally {
      busy = false
    }
  }
  function path(file) {
    if (typeof file !== 'string' || !/^sentinel-2\/[a-f0-9]{64}\.png$/.test(file)) throw Error('file')
    return join(directory, file.slice('sentinel-2/'.length))
  }
  const metadata = (file) => path(file).replace(/\.png$/, '.json')
  const remember = (image) => atomicWrite(metadata(image.file), JSON.stringify(image))

  async function list(hints = []) {
    let entries
    try {
      entries = await readdir(directory, { withFileTypes: true })
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw Error('library', { cause: error })
    }
    const files = new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name))
    const images = []
    const unknown = new Map()
    for (const name of files) {
      if (!/^[a-f0-9]{64}\.png$/.test(name)) continue
      const file = `sentinel-2/${name}`
      const info = await stat(path(file), { throwIfNoEntry: false })
      if (!info?.size) continue
      const entry = { file, bytes: info.size, saved: info.mtimeMs }
      images.push(entry)
      try {
        if (files.has(name.replace(/\.png$/, '.json'))) {
          const { image } = describe(JSON.parse(await readFile(metadata(file), 'utf8')))
          if (image.file === file) Object.assign(entry, image)
        }
      } catch { /* A missing or damaged sidecar must not hide other images. */ }
      if (!entry.bounds) unknown.set(file, entry)
    }
    // Old files contain no georeferencing. Only recover settings if the original
    // request hash matches a candidate crop from the open itinerary exactly.
    for (const bounds of hints.slice(0, 256)) {
      if (!unknown.size) break
      try { cropSize(bounds) } catch { continue }
      for (let year = new Date().getUTCFullYear(); year >= 2017; year--) {
        for (const clouds of [5, 20, 50, 100]) {
          const { image } = describe({ bounds, year, clouds })
          if (!unknown.has(image.file)) continue
          Object.assign(unknown.get(image.file), image)
          unknown.delete(image.file)
          await remember(image)
        }
      }
    }
    return images.sort((a, b) => b.saved - a.saved)
  }

  async function remove(file) {
    const target = path(file)
    try {
      await rm(target, { force: true })
      await rm(metadata(file), { force: true })
    } catch { throw Error('library') }
  }

  async function thumbnail(file) {
    return sharp(path(file), { limitInputPixels: 2500 ** 2 })
      .resize(300, 300, { fit: 'inside', withoutEnlargement: true }).png().toBuffer()
  }
  return Object.assign(download, { list, remove, path, thumbnail })
}

// One worker per Studio. Closing a dialog or losing a client connection never
// restarts a paid request. Retain a bounded history for reconnecting browsers.
export function sentinelQueue(download) {
  const jobs = []
  const pending = new Map()
  async function drain() {
    for (const [file, job] of pending) {
      try {
        const update = (phase, bytes, total) => Object.assign(job, { phase, bytes, total })
        job.result = await download({ ...job.image, force: job.force, consent: true }, update)
        job.phase = 'done'
      } catch (error) {
        job.phase = 'error'
        job.error = error.message
      }
      pending.delete(file)
    }
  }
  function enqueue(input) {
    const { image } = prepare(input)
    if (pending.has(image.file)) return pending.get(image.file)
    if (pending.size >= 16) throw Error('busy')
    const job = { id: randomUUID(), image, phase: 'queued', force: input.force === true }
    pending.set(image.file, job)
    jobs.push(job)
    if (jobs.length > 32) jobs.shift()
    if (pending.size === 1) void drain()
    return job
  }
  return { jobs, enqueue, pending }
}

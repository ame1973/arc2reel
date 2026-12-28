import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import sharp from 'sharp'
import { cropSize } from '../studio/satellite.mjs'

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

async function readImage(response, width, height) {
  if (response.headers.get('content-type')?.split(';')[0] !== 'image/png') throw Error('image')
  const chunks = []
  let bytes = 0
  for await (const chunk of response.body) {
    bytes += chunk.length
    if (bytes > 32 * 1024 * 1024) throw Error('image')
    chunks.push(chunk)
  }
  const png = Buffer.concat(chunks)
  const image = sharp(png, { limitInputPixels: width * height })
  const info = await image.metadata()
  if (info.format !== 'png' || info.width !== width || info.height !== height || !info.hasAlpha) throw Error('image')
  const pixels = await image.raw().toBuffer()
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) return png
  throw Error('empty')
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
  return async function download({ bounds, year, clouds, consent }) {
    if (consent !== true) throw Error('consent')
    const { width, height } = cropSize(bounds)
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
    const target = join(directory, name)
    const result = { file: `sentinel-2/${name}`, bounds, year }
    if (existsSync(target)) return { ...result, cached: true }
    if (!auth.clientId || !auth.clientSecret) throw Error('setup')
    if (busy) throw Error('busy')
    busy = true
    try {
      const response = await post(processUrl, {
        Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json', Accept: 'image/png',
      }, body)
      const png = await readImage(response, width, height)
      await mkdir(directory, { recursive: true, mode: 0o700 })
      const temp = join(directory, `${randomUUID()}.tmp`)
      try {
        await writeFile(temp, png, { flag: 'wx', mode: 0o600 })
        await rename(temp, target)
      } finally {
        await rm(temp, { force: true })
      }
      return { ...result, cached: false }
    } catch (error) {
      // Never expose OAuth responses, local paths or provider error bodies.
      if (['auth', 'quota', 'empty', 'image', 'service'].includes(error.message)) throw error
      throw Error('service', { cause: error })
    } finally {
      busy = false
    }
  }
}

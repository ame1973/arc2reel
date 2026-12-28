import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import sharp from 'sharp'
import { compile, fps } from '../src/plan.mjs'
const require = createRequire(import.meta.url)
const [action, source = 'examples/demo.json', ...requested] =
  process.argv.slice(2)
if (!['check', 'preview', 'render'].includes(action))
  throw Error('Use check, preview or render')
const config = JSON.parse(fs.readFileSync(source, 'utf8'))
const plan = compile(config)
const { legs, places, total, totalFrames, introFrames, counts } = plan
const stem = path.parse(source).name
if (!/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u.test(stem))
  throw Error('Use a simple filename without spaces')
const out = path.resolve('out', stem)
const work = path.resolve('.work/arctoreel')
const pub = path.join(work, 'public')
const local = path.resolve(path.dirname(source), 'maps')
const maps = fs.existsSync(local) ? local : path.resolve('assets')
const files = new Map()
for (const name of [
  config.maps.base,
  config.maps.detail.file,
  ...Object.values(config.maps.layers ?? {})
    .flat()
    .map((m) => m.file),
]) {
  if (!/^(?:[\w-]+\/)*[\w-]+\.(?:jpg|png|webp)$/.test(name))
    throw Error('Invalid texture name ' + name)
  const file = path.join(maps, name)
  const { width, height } = await sharp(file).metadata()
  if (
    name === config.maps.base
      ? width !== height * 2 || height > 8192
      : Math.max(width, height) > 8192
  )
    throw Error('Invalid texture dimensions ' + name)
  files.set(name, file)
}
for (const flag of [
  ...Object.keys(counts),
  ...Object.values(config.cities).map((c) => c.flag),
])
  files.set(
    flag + '.svg',
    path.resolve('node_modules/flag-icons/flags/4x3', flag + '.svg'),
  )
files.set('NotoSansTC.ttf', path.resolve('assets/NotoSansTC.ttf'))
for (const f of files.values()) fs.accessSync(f, fs.constants.R_OK)
console.log({
  trips: config.trips.length,
  places: places.size,
  legs: legs.length,
  km: total,
  counts,
  frames: totalFrames,
  seconds: totalFrames / fps,
})
if (action === 'check') process.exit(0)
const shots = [
  ...new Set(
    requested.length
      ? requested.map(Number)
      : [
          Math.floor(introFrames / 2),
          ...['F', 'T', 'C']
            .map((mode) => legs.find((l) => l.mode === mode))
            .filter(Boolean)
            .map((l) => l.start + Math.floor(l.move / 2)),
          ...legs
            .filter((leg) => leg.ferry)
            .map((leg) => leg.start + Math.floor(leg.move * 0.55)),
          legs[0].arrive + Math.floor(legs[0].hold * 0.4),
          totalFrames - 1,
        ],
  ),
].sort((a, b) => a - b)
if (shots.some((n) => !Number.isInteger(n) || n < 0 || n >= totalFrames))
  throw Error('Invalid frame selection')
// Acquire the lock before writing anything shared, including the credits.
fs.mkdirSync(work, { recursive: true })
try {
  fs.mkdirSync(path.join(work, 'busy'))
} catch (error) {
  if (error.code !== 'EEXIST') throw error
  throw new Error(
    'Renderer busy. Wait for the other job or, if it stopped unexpectedly, clear .work/arctoreel after confirming no job is running.',
    { cause: error },
  )
}
let browser, encoder, bundleDir
try {
  fs.mkdirSync(out, { recursive: true })
  fs.writeFileSync(path.join(out, 'credits.txt'), config.credits + '\n')
  fs.rmSync(pub, { recursive: true, force: true })
  fs.writeFileSync(path.join(work, 'input.json'), JSON.stringify(config))
  for (const [name, from] of files) {
    const dest = path.join(pub, name)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.copyFileSync(from, dest)
  }
  try {
    os.networkInterfaces()
  } catch {
    os.networkInterfaces = () => ({
      lo: [{ address: '127.0.0.1', family: 'IPv4', internal: true }],
    })
  }
  const { bundle } = require('@remotion/bundler')
  const {
    renderFrames,
    selectComposition,
    openBrowser,
  } = require('@remotion/renderer')
  bundleDir = await bundle({
    rspack: true,
    entryPoint: path.resolve('src/Main.jsx'),
    publicDir: pub,
    enableCaching: false,
  })
  const chromiumOptions = { gl: 'swangle' }
  browser = await openBrowser('chrome', { chromiumOptions })
  const opts = {
    serveUrl: bundleDir,
    chromiumOptions,
    puppeteerInstance: browser,
    timeoutInMilliseconds: 135000,
  }
  const composition = await selectComposition({ ...opts, id: 'ArcToReel' })
  const movie = action === 'render'
  const output = path.join(out, stem + '.mp4')
  let exited,
    expected = 0,
    failed
  if (movie) {
    const seconds = String(totalFrames / fps)
    const args = [
      '-nostdin',
      '-y',
      '-hide_banner',
      '-v',
      'warning',
      '-threads',
      '2',
      '-framerate',
      String(fps),
      '-f',
      'image2pipe',
      '-c:v',
      'png',
      '-i',
      'pipe:0',
      '-f',
      'lavfi',
      '-i',
      'anullsrc=channel_layout=stereo:sample_rate=48000:duration=' + seconds,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-t',
      seconds,
      '-filter_threads',
      '2',
      '-vf',
      'scale=1080:1920:flags=lanczos+accurate_rnd+full_chroma_int:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,setsar=1',
      '-r',
      String(fps),
      '-c:v',
      'libx264',
      '-threads:v',
      '3',
      '-preset',
      'medium',
      '-crf',
      '16',
      '-maxrate',
      '34M',
      '-bufsize',
      '60M',
      '-g',
      '60',
      '-profile:v',
      'high',
      '-level:v',
      '4.1',
      '-pix_fmt',
      'yuv420p',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-color_range',
      'tv',
      '-c:a',
      'aac',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-b:a',
      '128k',
      '-metadata',
      config.language === 'en'
        ? `title=My ${config.year} travels from ${config.cities[config.home].en}`
        : `title=我的 ${config.year} 飛了 ${config.trips.length} 趟`,
      '-metadata',
      'comment=' + config.credits,
      '-movflags',
      '+faststart',
      output,
    ]
    encoder = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'inherit'] })
    exited = once(encoder, 'close').catch((err) => {
      failed = err
      return [-1]
    })
    encoder.stdin.on('error', (e) => {
      failed = e
    })
  }
  await renderFrames({
    ...opts,
    composition,
    ...(movie ? {} : { frames: shots }),
    concurrency: 1,
    inputProps: {},
    outputDir: null,
    imageFormat: 'png',
    onFrameBuffer: async (buffer, n) => {
      if (!movie) {
        fs.writeFileSync(
          path.join(out, 'frame-' + String(n).padStart(4, '0') + '.png'),
          buffer,
        )
        return
      }
      if (failed) throw failed
      if (n !== expected++) throw Error('Unexpected frame ' + n)
      if (!encoder.stdin.write(buffer)) await once(encoder.stdin, 'drain')
    },
    onStart: () => {},
    onFrameUpdate: (n) => {
      if (n % 30 === 0) console.log(n, 'frames')
    },
  })
  if (movie) {
    encoder.stdin.end()
    const [code] = await exited
    if (failed || code !== 0 || expected !== totalFrames)
      throw failed ?? Error('Encoder failed, code ' + code)
  }
  console.log(movie ? output : out)
} finally {
  if (encoder?.exitCode === null) encoder.kill()
  try {
    // Remotion initiates page cleanup asynchronously after the final frame.
    if (browser) await new Promise((resolve) => setTimeout(resolve, 350))
    await browser?.close({ silent: true })
  } finally {
    if (bundleDir) fs.rmSync(bundleDir, { recursive: true, force: true })
    fs.rmSync(work, { recursive: true, force: true })
  }
}

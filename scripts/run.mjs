import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import sharp from 'sharp'
import { frameWriter } from './frame-writer.mjs'
import { mapFiles, overlayFiles } from './render-assets.mjs'
import { movieTitle } from '../src/languages.mjs'
import { compile, previewRange } from '../src/plan.mjs'
const require = createRequire(import.meta.url)
const [action, source = 'examples/demo.json', ...requested] =
  process.argv.slice(2)
if (!['check', 'preview', 'render', 'still'].includes(action))
  throw Error('Use check, preview or render')
const config = JSON.parse(fs.readFileSync(source, 'utf8'))
const plan = compile(config)
const selection = action === 'render' && config.draft ? requested.shift() : undefined
const { length: totalFrames } = previewRange(plan, selection)
const { legs, visited, total, introFrames, counts, fps, width, height } = plan
const stem = path.parse(source).name
if (!/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u.test(stem))
  throw Error('Use a simple filename without spaces')
const out = path.resolve(action === 'still' ? '.work/studio' : 'out', stem)
const work = path.resolve('.work/arctoreel')
const pub = path.join(work, 'public')
const files = mapFiles(config, source)
let largestMap = 0
for (const [name, file] of files) {
  const { width, height } = await sharp(file).metadata()
  largestMap = Math.max(largestMap, width * height)
  if (
    name === config.maps.base
      ? width !== height * 2 || height > 8192
      : Math.max(width, height) > 8192
  )
    throw Error('Invalid texture dimensions ' + name)
}
for (const [name, file] of overlayFiles(config)) files.set(name, file)
for (const f of files.values()) fs.accessSync(f, fs.constants.R_OK)
console.log({
  trips: config.trips.length,
  places: visited.size,
  legs: legs.length,
  km: total,
  counts,
  frames: totalFrames,
  seconds: totalFrames / fps,
  fps, width, height,
})
if (action === 'check') process.exit(0)
const shots = [
  ...new Set(
    requested.length
      ? requested.map(Number)
      : [
          Math.floor(introFrames / 2),
          ...['F', 'T', 'C', 'B', 'V']
            .map((mode) => legs.find((l) => l.mode === mode))
            .filter(Boolean)
            .map((l) => l.start + Math.floor(l.move / 2)),
          legs[0].arrive + Math.floor(legs[0].hold * 0.4),
          totalFrames - 1,
        ],
  ),
].sort((a, b) => a - b)
if (action !== 'render' && shots.some((n) => !Number.isInteger(n) || n < 0 || n >= totalFrames))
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
  fs.writeFileSync(path.join(work, 'input.json'), JSON.stringify({ ...config, previewSelection: selection }))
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
  const draft = movie && config.draft === true
  // WebGL tabs each retain their own textures. Limit parallelism on small
  // machines and for projects with large satellite maps.
  const concurrency = draft && largestMap <= 4096 * 4096
    ? Math.max(1, Math.min(4, Math.floor(os.availableParallelism() / 3), Math.floor(os.freemem() / 2 ** 30)))
    : 1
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
      draft ? 'mjpeg' : 'png',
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
      `scale=${width}:${height}:flags=lanczos+accurate_rnd+full_chroma_int:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,setsar=1`,
      '-r',
      String(fps),
      '-c:v',
      'libx264',
      '-threads:v',
      '3',
      '-preset',
      config.draft ? 'veryfast' : 'medium',
      '-crf',
      config.draft ? '24' : '16',
      '-maxrate',
      '34M',
      '-bufsize',
      '60M',
      '-g',
      String(2 * fps),
      '-profile:v',
      'high',
      '-level:v',
      fps === 60 ? '4.2' : '4.1',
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
      'title=' + movieTitle(config),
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
    concurrency,
    inputProps: {},
    outputDir: null,
    ...(draft ? { imageFormat: 'jpeg', jpegQuality: 93 } : { imageFormat: 'png' }),
    onFrameBuffer: movie
      ? frameWriter(async (buffer) => {
          if (failed) throw failed
          if (!encoder.stdin.write(buffer)) await once(encoder.stdin, 'drain')
          expected++
        })
      : (buffer, n) => {
          fs.writeFileSync(
            path.join(out, 'frame-' + String(n).padStart(4, '0') + '.png'),
            buffer,
          )
        },
    onStart: () => {},
    onFrameUpdate: (n) => {
      if (n % fps === 0) console.log(n, 'frames')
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

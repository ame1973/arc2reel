import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { previewFps } from '../src/plan.mjs'

const run = (command, args) => execFileSync(command, args, { stdio: 'inherit' })
const verify = (input, movie) => run(process.execPath, ['scripts/verify.mjs', input, movie])

// Studio only needs the two Korea/Kyushu MP4s. Manual CI jobs also
// produce downloadable images in out/ without changing docs/.
const [action, example, language] = process.argv.slice(2)
if (!action) {
  for (const suffix of ['', '.zh-TW']) {
    const name = `demo${suffix}`
    previews(`examples/${name}.json`, name, `docs/demo-preview${suffix}`, { images: false })
  }
} else {
  if (action !== '--render' || !['demo', 'world'].includes(example) || !['en', 'zh-TW'].includes(language)) {
    throw Error('Usage: npm run preview:docs -- --render <demo|world> <en|zh-TW>')
  }
  const name = `render-${example}-${language}`
  const suffix = language === 'en' ? '' : '.zh-TW'
  const world = example === 'world'
  const source = world ? 'examples/world.json' : `examples/demo${suffix}.json`
  const config = { ...JSON.parse(readFileSync(source, 'utf8')), language }
  const input = `.work/render-demos/${name}.json`
  mkdirSync('.work/render-demos', { recursive: true })
  writeFileSync(input, JSON.stringify(config))
  run(process.execPath, ['scripts/run.mjs', 'render', input])
  verify(input, `out/${name}/${name}.mp4`)

  // The longer world preview uses Studio's draft dimensions and frame rate.
  const previewInput = world ? `.work/render-demos/${name}-preview.json` : input
  if (world) writeFileSync(previewInput, JSON.stringify({ ...config, draft: true }))
  mkdirSync(`out/${name}/docs`, { recursive: true })
  previews(previewInput, name, `out/${name}/docs/${example}-preview${suffix}`, { world })
}

function previews(config, name, target, { world = false, images = true }) {
  const source = `out/${name}/${name}.mp4`
  const preview = `out/${name}/preview`
  const input = ['-nostdin', '-v', 'error', '-y', '-i', source]

  run('ffmpeg', [
    ...input,
    ...(world ? ['-vf', `fps=${previewFps},scale=432:768:flags=lanczos`] : []),
    '-c:v', 'libx264', '-crf', '24', '-threads:v', '4',
    '-c:a', 'copy', '-movflags', '+faststart', `${preview}.mp4`,
  ])
  verify(config, `${preview}.mp4`)
  if (!images) return renameSync(`${preview}.mp4`, `${target}.mp4`)

  const frames = world ? [245, 318, 780, 889, 1215, 1292] : [30, 85, 145, 420]
  const select = frames.map((frame) => `eq(n,${frame})`).join('+')
  const size = world ? '540:960' : '432:768'
  const filter = `select='${select}',scale=${size}:flags=lanczos,tile=${frames.length}x1:padding=8:color=0x15243b`
  run('ffmpeg', [
    ...input, '-vf', filter, '-frames:v', '1', '-q:v', '2', '-update', '1', `${preview}.jpg`,
  ])
  run('ffmpeg', [
    '-nostdin', '-v', 'error', '-y', '-i', `${preview}.mp4`, '-an',
    '-vf', 'fps=12,scale=324:576:flags=lanczos',
    '-c:v', 'libwebp_anim', '-quality', '74', '-loop', '0', `${preview}.webp`,
  ])
  for (const ext of ['mp4', 'jpg', 'webp']) {
    renameSync(`${preview}.${ext}`, `${target}.${ext}`)
  }
}

import { execFileSync } from 'node:child_process'
import { renameSync } from 'node:fs'

// The two demos share one timeline: overview, flight, train, ferry.
const frames = [30, 85, 145, 420]
const select = frames.map((frame) => `eq(n,${frame})`).join('+')
const filter = `select='${select}',scale=432:768:flags=lanczos,tile=4x1:padding=8:color=0x15243b`
const run = (command, args) => execFileSync(command, args, { stdio: 'inherit' })

for (const suffix of ['', '.zh-TW']) {
  const name = `demo${suffix}`
  const source = `out/${name}/${name}.mp4`
  const preview = `out/${name}/preview`
  const target = `docs/demo-preview${suffix}`
  const input = ['-nostdin', '-v', 'error', '-y', '-i', source]

  // Keep the full length, resolution, silent audio and attribution metadata.
  run('ffmpeg', [
    ...input,
    '-c:v',
    'libx264',
    '-crf',
    '24',
    '-threads:v',
    '4',
    '-c:a',
    'copy',
    '-movflags',
    '+faststart',
    `${preview}.mp4`,
  ])
  run(process.execPath, [
    'scripts/verify.mjs',
    `examples/${name}.json`,
    `${preview}.mp4`,
  ])
  run('ffmpeg', [
    ...input,
    '-vf',
    filter,
    '-frames:v',
    '1',
    '-q:v',
    '2',
    '-update',
    '1',
    `${preview}.jpg`,
  ])
  // Animated fallback for Markdown hosts that strip video players.
  run('ffmpeg', [
    '-nostdin',
    '-v',
    'error',
    '-y',
    '-i',
    `${preview}.mp4`,
    '-an',
    '-vf',
    'fps=12,scale=324:576:flags=lanczos',
    '-c:v',
    'libwebp_anim',
    '-quality',
    '74',
    '-loop',
    '0',
    `${preview}.webp`,
  ])
  for (const ext of ['mp4', 'jpg', 'webp']) {
    renameSync(`${preview}.${ext}`, `${target}.${ext}`)
  }
}

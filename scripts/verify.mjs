import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { compile, fps } from '../src/plan.mjs'
const source = process.argv[2] ?? 'examples/demo.json'
const name = path.parse(source).name
const movie = path.resolve(
  process.argv[3] ?? path.join('out', name, name + '.mp4'),
)
const plan = compile(JSON.parse(fs.readFileSync(source, 'utf8')))
const { streams, format } = JSON.parse(
  execFileSync('ffprobe', [
    '-v',
    'error',
    '-show_streams',
    '-show_format',
    '-of',
    'json',
    movie,
  ]),
)
assert.equal(streams.length, 2)
const v = streams.find((s) => s.codec_type === 'video'),
  a = streams.find((s) => s.codec_type === 'audio')
assert.deepEqual(
  [v.codec_name, v.width, v.height, v.pix_fmt, v.avg_frame_rate, +v.nb_frames],
  ['h264', 1080, 1920, 'yuv420p', fps + '/1', plan.totalFrames],
)
assert.deepEqual([a.codec_name, a.channels, +a.sample_rate], ['aac', 2, 48000])
const seconds = plan.totalFrames / fps
for (const s of [format, v, a])
  assert.ok(Math.abs(+s.duration - seconds) < 0.002)
const common = ['-nostdin', '-v', 'error', '-xerror', '-i', movie]
const pcm = execFileSync(
  'ffmpeg',
  [...common, '-map', '0:a:0', '-f', 's16le', '-'],
  { maxBuffer: 16 * 1024 * 1024 },
)
assert.ok(
  pcm.length >= Math.floor(seconds * 48000) * 4 - 192 &&
    pcm.every((b) => b === 0),
  'Audio missing or non-silent',
)
const black = execFileSync(
  'ffmpeg',
  [
    ...common,
    '-an',
    '-vf',
    'blackframe=amount=98:threshold=32,metadata=mode=print:key=lavfi.blackframe.pblack:file=-',
    '-f',
    'null',
    '-',
  ],
  { encoding: 'utf8' },
)
assert.ok(!black.includes('pblack'), 'Black frame detected')
console.log(
  'Verified',
  movie,
  seconds,
  's,',
  v.nb_frames,
  'frames, H.264 1080×1920 30 fps, silent stereo AAC, no black frames',
)

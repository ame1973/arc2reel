import config from '../.work/arctoreel/input.json'
import { compile } from './plan.mjs'
export { config }
export { R } from './plan.mjs'
export const {
  fps,
  width,
  height,
  counts,
  legs,
  trips,
  visited,
  total,
  palette,
  introFrames,
  outroFrames,
  totalFrames,
  outroStart,
} = compile(config)

import config from '../.work/arctoreel/input.json'
import { compile } from './plan.mjs'
export { config }
export { R } from './plan.mjs'
export const {
  cities,
  counts,
  legs,
  trips,
  places,
  total,
  palette,
  introFrames,
  outroFrames,
  totalFrames,
  outroStart,
} = compile(config)

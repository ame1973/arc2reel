import { filmTheme } from './themes.mjs'
import config from '../.work/arctoreel/input.json'
import { compile, previewRange } from './plan.mjs'
export { config }
export const theme = filmTheme(config.theme)
export { R } from './plan.mjs'
const plan = compile(config)
export const clip = previewRange(plan, config.previewSelection)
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
} = plan

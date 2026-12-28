import { config } from './trips.mjs'
import { unit } from './Globe'

export function stationPoint(name) {
  const ll = config.cities[name].pin ?? config.cities[name].coordinates
  return unit(...ll)
}
export function groundPath(l) {
  const section = l
  const samples = section.line.coordinates.map(([lon, lat]) => unit(lon, lat))
  const cumulative = [0]
  for (let i = 1; i < samples.length; i++)
    cumulative.push(cumulative[i - 1] + samples[i - 1].angleTo(samples[i]))
  const fractions = cumulative.map((k) => k / cumulative.at(-1))
  const path = (t) => {
    if (t <= 0) return samples[0].clone()
    if (t >= 1) return samples.at(-1).clone()
    const i = fractions.findIndex((f) => f >= t)
    return samples[i - 1]
      .clone()
      .lerp(
        samples[i],
        (t - fractions[i - 1]) / (fractions[i] - fractions[i - 1]),
      )
      .normalize()
  }
  const ferry = section.ferry?.map((i) => fractions[i])
  return { samples, fractions, path, ferry, a: samples[0], b: samples.at(-1) }
}

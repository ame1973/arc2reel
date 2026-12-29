// Fixed shader IDs; never interpolate itinerary strings into GLSL.
export const themes = {
  natural: { id: 0, accent: '#ffce75', ice: '#c2d9ee', ink: '#08172d', stroke: 1, glow: 0.4 },
  midnight: { id: 1, accent: '#7cf4ff', ice: '#b3dafa', ink: '#050e27', stroke: 1.18, glow: 0.85 },
  minimal: { id: 2, accent: '#fff1a9', ice: '#e3f8ff', ink: '#142d40', stroke: 0.88, glow: 0 },
  vintage: { id: 3, accent: '#ffd099', ice: '#ffebcf', ink: '#35241c', stroke: 1.06, glow: 0.1 },
  atlas: { id: 4, accent: '#ffdf89', ice: '#d0eee9', ink: '#10283a', stroke: 0.96, glow: 0.16 },
  pastel: { id: 5, accent: '#ffd2e7', ice: '#fae8ff', ink: '#332846', stroke: 1.12, glow: 0.28 },
}
export function filmTheme(name = 'natural') {
  if (typeof name !== 'string' || !Object.hasOwn(themes, name)) throw Error('Unknown film theme')
  return themes[name]
}

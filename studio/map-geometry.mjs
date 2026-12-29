export const wrap = (lon) => lon - 360 * Math.floor((lon + 180) / 360)
const latitude = (lat) => Math.max(-90, Math.min(90, lat))

// Fit the shortest occupied longitude arc, including trips crossing ±180°.
export function frameMap(points, width, height) {
  const minScale = Math.min(width / 360, height / 180)
  if (!points.length) return { x: 0, y: 0, scale: minScale }
  let south = 90, north = -90
  const longitudes = points.map(([lon, lat]) => {
    south = Math.min(south, lat)
    north = Math.max(north, lat)
    return lon
  }).sort((a, b) => a - b)
  let gap = longitudes[0] + 360 - longitudes.at(-1), start = longitudes[0]
  for (let i = 1; i < longitudes.length; i++) {
    const size = longitudes[i] - longitudes[i - 1]
    if (size > gap) { gap = size; start = longitudes[i] }
  }
  const span = 360 - gap
  return {
    x: wrap(start + span / 2), y: (north + south) / 2,
    scale: Math.max(minScale, Math.min(width * 0.69 / span, height * 0.63 / (north - south), points.length === 1 ? 24 : 50000)),
  }
}

export function project([lon, lat], { x, y, scale }, width, height) {
  return [width / 2 + wrap(lon - x) * scale, height / 2 - (lat - y) * scale]
}
export function locate([u, v], { x, y, scale }, width, height) {
  return [wrap(x + (u - width / 2) / scale), latitude(y - (v - height / 2) / scale)]
}
export function zoomAt(view, point, factor, width, height) {
  const [lon, lat] = locate(point, view, width, height)
  const scale = Math.max(Math.min(width / 360, height / 180), Math.min(view.scale * factor, 100000))
  return { x: wrap(lon - (point[0] - width / 2) / scale), y: latitude(lat + (point[1] - height / 2) / scale), scale }
}

// Each visible piece keeps its original vertex index so a hit can split the source line.
export function segments(path, period, width) {
  const pieces = []
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i-1], [u, v] = path[i]
    const delta = u - x
    const shift = Math.abs(delta) > period / 2 ? Math.sign(delta) * period : 0
    for (const offset of shift ? [0, shift] : [0]) {
      const a = x + offset, b = u + offset - shift
      if (Math.min(a,b) <= width && Math.max(a,b) >= 0) pieces.push({ x:a, y, u:b, v, i })
    }
  }
  return pieces
}
export function nearestSegment(lines, [px, py], limit = 14) {
  let match
  for (const { entry, pieces } of lines) {
    for (const { x, y, u, v, i } of pieces) {
      const dx = u-x, dy = v-y
      const ratio = ((px-x)*dx + (py-y)*dy) / (dx*dx + dy*dy || 1)
      const f = Math.min(1, Math.max(0, ratio))
      const distance = Math.hypot(px-x-dx*f, py-y-dy*f)
      if (distance < limit) { limit = distance; match = { entry, i } }
    }
  }
  return match
}

export function labelBox(u, v, size, width, height, used) {
  for (const [x,y] of [[u+12,v-11], [u-12-size,v-11], [u-size/2,v-35], [u-size/2,v+13]]) {
    const right = x+size, bottom = y+22
    if (x < 3 || right > width-3 || y < 3 || bottom > height-3) continue
    if (!used.some((b) => x < b.right+2 && right+2 > b.x && y < b.bottom+2 && bottom+2 > b.y)) {
      return { x, y, right, bottom }
    }
  }
}

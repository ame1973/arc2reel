import * as T from 'three'
import { config, legs, R, fps, theme } from './trips.mjs'
import { camera, unit, screen, rad, clamp, ease, mix } from './Globe'
import { Vehicle, Sign } from './Graphics'
import { stationPoint, groundPath } from './ground-path'
const rate = fps / 30
export const point = stationPoint
const cache = new Map()
export function track(l) {
  if (cache.has(l)) return cache.get(l)
  if (l.mode !== 'F') {
    const rec = groundPath(l)
    cache.set(l, rec)
    return rec
  }
  const a = point(l.a),
    b = point(l.b),
    angle = a.angleTo(b),
    axis = a.clone().cross(b).normalize()
  const arc = l.arc
  const path = (t) =>
    a
      .clone()
      .applyAxisAngle(axis, angle * t)
      .multiplyScalar(1 + angle * arc * 4 * t * (1 - t))
  const rec = {
    a,
    b,
    path,
    samples: Array.from({ length: 101 }, (_, i) => path(i / 100)),
  }
  cache.set(l, rec)
  return rec
}
function offset(cam, x, y) {
  cam.setViewOffset(
    1080,
    1920,
    cam.view.offsetX + x,
    cam.view.offsetY + y,
    1080,
    1920,
  )
  return cam
}
function getBounds(cam, samples) {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
  for (const sample of samples) {
    const [x, y] = screen(sample, cam)
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  return {
    w: right - left,
    h: bottom - top,
    x: (right + left) / 2,
    y: (bottom + top) / 2,
  }
}
// A shared shot is independent of playback order and the density of any
// one route. Fit all projected samples, including bends and elevated arcs.
const shots = new Map()
function fixedPose({ first, last }) {
  if (!shots.has(first)) {
    const samples = legs.slice(first, last + 1).flatMap((leg) => track(leg).samples)
    const low = [Infinity, Infinity, Infinity]
    const high = [-Infinity, -Infinity, -Infinity]
    for (const { x, y, z } of samples) {
      low[0] = Math.min(low[0], x)
      low[1] = Math.min(low[1], y)
      low[2] = Math.min(low[2], z)
      high[0] = Math.max(high[0], x)
      high[1] = Math.max(high[1], y)
      high[2] = Math.max(high[2], z)
    }
    const target = new T.Vector3(...low.map((v, i) => (v + high[i]) / 2)).normalize()
    if (!target.length()) target.copy(samples[0]).normalize()
    let range = Math.max(0.00001, 3 * Math.hypot(...high.map((v, i) => v - low[i])))
    let cam, bounds
    for (let j = 0; j < 8; j++) {
      cam = camera({ target, range, tilt: 26, focusY: 924 })
      bounds = getBounds(cam, samples)
      // The centred overlay is 1080 × 1920 at every output aspect ratio.
      range = Math.max(0.00001, range * Math.max(bounds.w / 844, bounds.h / 604))
    }
    shots.set(first, offset(cam, bounds.x - 540, bounds.y - 924))
  }
  // follow() sets frame-specific satellite uniforms on the returned camera.
  return shots.get(first).clone()
}
export function pose(l, t) {
  // Explicit shared shots always win over individual or film presets.
  const { mode, center, zoom, tilt: angle } = l.view
  if (l.camera.first !== l.camera.last || mode === 'fixed') return fixedPose(l.camera)
  if (mode === 'custom') return camera({ target: unit(...center), range: 4 / zoom, tilt: angle, focusY: 924 })
  if (mode !== 'auto') {
    const position = track(l).path(t)
    const target = position.clone().normalize()
    const elevation = position.length() - 1
    const distance = clamp(l.d / R, 0.00008, 1.3)
    if (mode === 'panorama') return camera({ target, range: 3.65, tilt: 0, focusY: 960 })
    if (mode === 'follow') {
      // Look directly down on elevated flights so the vehicle stays centred.
      return camera({ target, range: distance * 0.86 + elevation, tilt: l.mode === 'F' ? 0 : 32, focusY: 924 })
    }
    // A smooth pullback peaks halfway along the actual track, including bends.
    const lift = Math.sin(Math.PI * t) ** 2
    return camera({ target, range: distance * (0.56 + 1.9 * lift) + elevation,
      tilt: l.mode === 'F' ? 18 * (1 - lift) : 40 - 24 * lift, focusY: 924 })
  }
  const { a, b, samples } = track(l)
  const flight = l.mode === 'F'
  // Travel a short way over the great circle, with an ease-in at takeoff and settling at arrival.
  const bow = flight ? 4 * t * (1 - t) : 0
  const target = flight
    ? track(l)
        .path(0.5 + 0.235 * (t - 0.5))
        .normalize()
    : a
        .clone()
        .lerp(b, 0.5 + 0.09 * (t - 0.5))
        .normalize()
  const tilt = flight ? 48 - 1.6 * bow : 26,
    focusY = 924
  let range = (l.d / R) * 3
  const maxW = flight ? 741 + 92 * bow : 800 - 80 * clamp((l.d - 75) / 200),
    maxH = flight ? 570 + 68 * bow : 613
  let cam, bounds
  for (let j = 0; j < 6; j++) {
    cam = camera({ target, range, tilt, focusY })
    bounds = getBounds(cam, samples)
    range *= Math.max(bounds.w / maxW, bounds.h / maxH)
  }
  const dx = screen(b, cam)[0] - screen(a, cam)[0],
    dy = screen(b, cam)[1] - screen(a, cam)[1]
  if (flight) {
    const p = screen(track(l).path(t), cam)
    const [ax, ay] = screen(a, cam)
    // Blend the projected plane's position with the chord to avoid tilting into the arc.
    const sx = dx * 0.215 * (t - 0.5) + 0.085 * (p[0] - ax - dx * t)
    const sy = dy * 0.215 * (t - 0.5) + 0.085 * (p[1] - ay - dy * t)
    return offset(cam, bounds.x - 540 + sx, bounds.y - focusY + sy)
  }
  return offset(
    cam,
    bounds.x - 540 + dx * 0.09 * (t - 0.5),
    bounds.y - focusY + dy * 0.09 * (t - 0.5),
  )
}
// Pull back for journeys that extend beyond the overview hemisphere.
const centre = unit(...config.overview)
const globalView = legs.some(({ a, b }) =>
  centre.angleTo(point(a)) > Math.PI / 2 || centre.angleTo(point(b)) > Math.PI / 2)
export const wide = (f = 0) =>
  camera(globalView ? {
    target: unit(config.overview[0] + 48 * f, config.overview[1]),
    range: 3.55 + 0.18 * f,
    tilt: 0,
    focusY: 970,
  } : {
    target: unit(config.overview[0] + 1.4 * f, config.overview[1]),
    range: 1.13 + 0.085 * f,
    tilt: 43 + 3 * f,
    focusY: 982,
  })
export function transition(c1, c2, anchor, t) {
  // Interpolate around the shared station in camera space, with a logarithmic dolly.
  const p1 = screen(anchor, c1),
    p2 = screen(anchor, c2)
  const z1 = -anchor.clone().applyMatrix4(c1.matrixWorldInverse).z,
    z2 = -anchor.clone().applyMatrix4(c2.matrixWorldInverse).z
  // A deliberately off-centre custom view can put the anchor behind the lens.
  if (z1 <= 0 || z2 <= 0) return t < 0.5 ? c1 : c2
  const z = Math.exp(mix(Math.log(z1), Math.log(z2), t))
  const cam = c1.clone()
  cam.quaternion.slerp(c2.quaternion, t)
  cam.near = z * 0.054
  const x = mix(p1[0], p2[0], t),
    y = mix(p1[1], p2[1], t)
  cam.setViewOffset(
    1080,
    1920,
    mix(c1.view.offsetX, c2.view.offsetX, t),
    mix(c1.view.offsetY, c2.view.offsetY, t),
    1080,
    1920,
  )
  const ray = new T.Vector3(x / 540 - 1, 1 - y / 960, 0.5).applyMatrix4(
    cam.projectionMatrixInverse,
  )
  cam.position
    .copy(anchor)
    .add(ray.multiplyScalar(z / ray.z).applyQuaternion(cam.quaternion))
  cam.updateMatrixWorld(true)
  return cam
}
// Smooth acceleration and deceleration around a longer constant-speed land section.
function road(t) {
  t = clamp(t)
  const a = 0.21,
    ramp = (q) =>
      (q - (a / Math.PI) * Math.sin((q * Math.PI) / a)) / (2 * (1 - a))
  if (t < a) return ramp(t)
  if (t > 1 - a) return 1 - ramp(1 - t)
  return (t - a / 2) / (1 - a)
}
export function travel(l, elapsed) {
  const t = clamp(elapsed / l.move)
  return l.mode === 'F' ? ease(t) : road(t)
}
function satellite(l) {
  return l?.layer ?? null
}
export function follow(l, elapsed) {
  const u = travel(l, elapsed),
    arr = elapsed - l.move
  let cam = pose(l, u),
    start = satellite(l),
    stop = start,
    blend = 0
  const next = legs[l.id + 1],
    prev = legs[l.id - 1]
  const leavesShot = l.id === l.camera.last && next?.a === l.b
  const entersShot = l.id === l.camera.first && prev?.b === l.a
  // Finish an incoming pan before a fixed shot begins if the previous stop
  // has a hold. Without a hold use the first few frames of the movement.
  const overlap = (before, after) => before.hold && after.camera.first !== after.camera.last
    ? 0 : Math.min(4 * rate, after.move * 0.19)
  if (leavesShot && arr > l.hold * 0.42) {
    const t = ease(
      (arr - l.hold * 0.42) /
        (l.hold * 0.58 + overlap(l, next)),
    )
    stop = satellite(next)
    blend = t
    cam = transition(cam, pose(next, 0), point(l.b), t)
  } else if (entersShot && elapsed < overlap(prev, l)) {
    const t = ease(
      (elapsed + prev.hold * 0.58) /
        (prev.hold * 0.58 + overlap(prev, l)),
    )
    start = satellite(prev)
    blend = t
    cam = transition(pose(prev, 1), cam, point(l.a), t)
  }
  cam.userData = {
    region: start || stop,
    weight: start ? (stop ? 1 : 1 - blend) : stop ? blend : 0,
  }
  return cam
}
// SVG sits above the globe, so test the line of sight against the unit sphere.
// An elevated flight can still be visible beyond the surface horizon.
function visible(p, { position: eye }) {
  const horizon = Math.sqrt(Math.max(0, eye.length() ** 2 - 1) * Math.max(0, p.length() ** 2 - 1))
  return eye.x * p.x + eye.y * p.y + eye.z * p.z + horizon >= 1 - 1e-9
}
function trace(l, t, cam, overview = false) {
  const { samples, path, fractions } = track(l)
  const n = fractions ? fractions.findIndex((f) => f >= t) : Math.ceil(t * 100)
  let d = '', command = 'M'
  for (const p of samples.slice(0, n).concat([path(t)])) {
    if (overview && (!visible(p, cam) || p.clone().applyMatrix4(cam.matrixWorldInverse).z >= -cam.near)) {
      command = 'M'
      continue
    }
    const [x, y] = screen(p, cam)
    d += command + x.toFixed(2) + ',' + y.toFixed(2)
    command = 'L'
  }
  return d
}
// Walk back from the shared stop. A distant flight may pass behind the
// zoomed-in camera; projecting it through the near plane draws false streaks.
function previousTrace(leg, cam) {
  const { samples } = track(leg)
  const points = []
  for (let i = samples.length - 1; i >= 0; i--) {
    const p = samples[i]
    if (p.clone().applyMatrix4(cam.matrixWorldInverse).z >= -cam.near) break
    const [x, y] = screen(p, cam)
    points.push(`${x.toFixed(2)},${y.toFixed(2)}`)
    if (x < -16 || x > 1096 || y < -16 || y > 1936) break
  }
  return points.length > 1 ? 'M' + points.join('L') : ''
}
function Line({ d, c, flight, width, opacity = 1 }) {
  width *= theme.stroke
  return (
    <g
      opacity={opacity}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={flight ? undefined : width > 4 ? '17 15' : '6 6'}
    >
      <path d={d} stroke="#031425" strokeWidth={width + 5} opacity=".58" />
      <path
        d={d}
        stroke={c}
        strokeWidth={width * 2.8}
        opacity={theme.glow}
        filter="url(#glow)"
      />
      <path d={d} stroke={c} strokeWidth={width} />
      {flight && (
        <path d={d} stroke="white" strokeWidth={width * 0.31} opacity=".72" />
      )}
    </g>
  )
}
const Defs = () => (
  <defs>
    <filter
      id="glow"
      x="-50%"
      y="-100%"
      width="200%"
      height="300%"
      filterUnits="userSpaceOnUse"
    >
      <feGaussianBlur stdDeviation="7" />
    </filter>
  </defs>
)
function Dot({ p, c, r = 9, ring = false }) {
  return (
    <g transform={`translate(${p[0]} ${p[1]})`}>
      {ring && (
        <>
          <circle r={r * 2.8} fill={c} opacity=".23" />
          <circle r={r * 2} stroke={c} strokeWidth="2.5" fill="none" />
        </>
      )}
      <circle r={r + 2} fill="#03172e" />
      <circle r={r} fill="white" />
      <circle r={r * 0.69} fill={c} />
    </g>
  )
}
export function AllRoutes({ cam, alpha = 1 }) {
  const departures = new Set(config.trips.map((trip) => trip.from))
  const stations = new Map()
  legs.forEach((l) => stations.set(l.b, l.color))
  return (
    <svg
      width="1080"
      height="1920"
      style={{ position: 'absolute', opacity: alpha }}
    >
      <Defs />
      {legs.map((l) => (
        <Line
          key={l.id}
          d={trace(l, 1, cam, true)}
          c={l.color}
          flight={l.mode === 'F'}
          width={l.mode === 'F' ? 5 : 3}
        />
      ))}
      {Array.from(stations).map(([b, c]) =>
        !departures.has(b) && visible(point(b), cam) ? (
          <Dot key={b} p={screen(point(b), cam)} c={c} r={5} />
        ) : null,
      )}
      {Array.from(departures).filter((id) => visible(point(id), cam)).map((id) => (
        <Dot key={id} p={screen(point(id), cam)} c="#ffcf70" r={12} ring />
      ))}
    </svg>
  )
}
export function current(l, t, cam) {
  const { path } = track(l),
    [x, y] = screen(path(t), cam)
  const dt = l.mode === 'F' ? 0.0004 : 0.034
  const [xa, ya] = screen(path(t - dt), cam),
    [xb, yb] = screen(path(t + dt), cam)
  return { x, y, angle: Math.atan2(yb - ya, xb - xa) / rad + 90 }
}
export function Live({ l, cam, elapsed }) {
  const c = l.color,
    flight = l.mode === 'F',
    u = travel(l, elapsed),
    stay = elapsed - l.move
  const p = current(l, u, cam),
    origin = screen(point(l.a), cam),
    dest = screen(point(l.b), cam)
  const size = flight ? 88 : 64 + 12 * clamp(l.d / 250),
    r = flight ? 11 : 9
  const visited = Array.from(new Set(legs.slice(0, l.id).map((k) => k.b)))
    .filter((n) => n !== l.a && n !== l.b && visible(point(n), cam))
    .map((n) => screen(point(n), cam))
    .filter(
      ([x, y]) =>
        x > 42 &&
        x < 1038 &&
        y > 552 &&
        y < 1303 &&
        Math.hypot(x - p.x, y - p.y) > size * 0.6,
    )
  const vis = ease((stay + rate) / (3 * rate)) * ease((l.hold * 0.73 - stay) / (3 * rate))
  const keep = l.id < l.camera.last && legs[l.id + 1].historyStart <= l.id
  const opacity = keep ? 1 : 1 - ease((stay - l.hold * 0.44) / Math.max(1, l.hold * 0.4))
  const panorama = l.view.mode === 'panorama' && l.camera.first === l.camera.last
  const crop = l.view.mode !== 'auto'
  const history = legs.slice(panorama ? 0 : l.historyStart, l.id)
  const show = (v) => !crop || (visible(v, cam) && v.clone().applyMatrix4(cam.matrixWorldInverse).z < -cam.near)
  return (
    <>
      <svg width={1080} height={1920} style={{ position: 'absolute' }}>
        <Defs />
        {history.map((previous) => (
          <Line
            key={previous.id}
            d={panorama ? trace(previous, 1, cam, true) : previousTrace(previous, cam)}
            c={previous.color}
            width={4}
            flight={previous.mode === 'F'}
            opacity={0.65}
          />
        ))}
        {visited.map((p, i) => (
          <Dot key={i} p={p} c="#99b3cd" r={5} />
        ))}
        <g opacity={opacity}>
          <Line
            d={trace(l, 1, cam, crop)}
            c="#e3f4ff"
            width={flight ? 3 : 3.6}
            flight={flight}
            opacity={0.46}
          />
          <Line
            d={trace(l, u, cam, crop)}
            c={c}
            width={flight ? 7.5 : 6.2}
            flight={flight}
          />
          {show(point(l.a)) && <Dot p={origin} c={c} r={r} />}
        </g>
        {show(point(l.b)) && <Dot p={dest} c={c} r={r} ring={stay < 0} />}
        {show(track(l).path(u)) && <Vehicle
          {...p}
          mode={l.mode}
          color={c}
          size={l.mode === 'B' || l.mode === 'V' ? 88 : size}
        />}
      </svg>
      {vis > 0 && show(point(l.b)) && (
        <Sign
          name={l.b}
          x={dest[0]}
          y={dest[1]}
          c={c}
          opacity={vis}
          route={track(l).samples.map((p) => screen(p, cam))}
        />
      )}
    </>
  )
}

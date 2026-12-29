import { placeName } from '../src/languages.mjs'
import { cameraGroups, formats } from '../src/plan.mjs'
import { button, el, options, pick } from './controls.mjs'
import { endpoints, insertStop } from './model.mjs'

export const wrap = (x) => x - 360 * Math.floor((x + 180) / 360)
const valid = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)
const route = (doc, trip, i) => {
  const leg = trip.legs[i]
  const line = leg.line?.coordinates
  return leg.mode !== 'flight' && Array.isArray(line) && line.length >= 2 && line.every(valid)
    ? line : endpoints(doc, trip, i)
}
export function movePin(doc, key, point) {
  const place = doc.places[key]
  place[place.pin ? 'pin' : 'coordinates'] = point
  for (const trip of doc.trips) trip.legs.forEach((leg, i) => {
    const points = leg.line?.coordinates
    if (!Array.isArray(points) || points.length < 2) return
    if ((i ? trip.legs[i - 1].to : trip.from) === key) points[0] = [...point]
    if (leg.to === key) points[points.length - 1] = [...point]
  })
}
export function splitRoute(doc, trip, index, vertex, key) {
  const leg = trip.legs[index]
  const points = route(doc, trip, index)
  const pin = doc.places[key].coordinates
  insertStop(trip, index, key)
  const first = trip.legs[index]
  first.mode = leg.mode
  first.moveSeconds = Math.max(1, Math.floor(leg.moveSeconds * 5)) / 10
  leg.moveSeconds = Math.max(1, Math.round((leg.moveSeconds - first.moveSeconds) * 10)) / 10
  if (leg.layer) first.layer = leg.layer
  if (leg.mode !== 'flight') {
    first.line = { type: 'LineString', coordinates: [...points.slice(0, vertex), [...pin]] }
    leg.line = { type: 'LineString', coordinates: [[...pin], ...points.slice(vertex)] }
  }
}

const views = new WeakMap()
export function mapEditor(root, doc, t, addPlace, refresh, seek) {
  const canvas = el('canvas')
  canvas.width = 900
  canvas.height = 500
  const ctx = canvas.getContext('2d')
  const base = new Image()
  const status = el('p', '', 'hint')
  const select = el('select')
  select.setAttribute('aria-label', t('Focus route', '聚焦路段'))
  const legs = []
  const choices = { all: t('All places', '所有地點') }
  doc.trips.forEach((trip, n) => {
    if (!trip.from) return
    const groups = cameraGroups(trip)
    trip.legs.forEach((leg, i) => {
      const from = i ? trip.legs[i - 1].to : trip.from
      choices[`l${legs.length}`] = `${n + 1}.${i + 1} ${placeName(doc, from)} → ${placeName(doc, leg.to)}`
      legs.push({ trip, i, leg, group: groups[i] })
    })
  })
  options(select, choices, views.get(doc)?.selection ?? 'all')
  let focus, drag, mode = 'move', x = 0, y = 0, scale = 2.5, marks = [], lines = []
  const project = ([lon, lat]) => [450 + wrap(lon - x) * scale, 250 - (lat - y) * scale]
  const locate = ([u, v]) => [wrap(x + (u - 450) / scale), Math.max(-90, Math.min(90, y + (250 - v) / scale))]
  const pin = (p) => p.pin ?? p.coordinates
  const points = ({ trip, i }) => route(doc, trip, i).filter(valid)
  function fit() {
    views.set(doc, { selection: select.value })
    focus = legs[Number(select.value.slice(1))]
    const list = focus ? points(focus) : Object.values(doc.places).map(pin).filter(valid)
    if (!list.length) return paint()
    const origin = list[0][0]
    let w = 0, e = 0, s = 90, n = -90
    for (const [lon, lat] of list) {
      const dx = wrap(lon - origin)
      w = Math.min(w, dx); e = Math.max(e, dx)
      s = Math.min(s, lat); n = Math.max(n, lat)
    }
    x = wrap(origin + (w + e) / 2); y = (n + s) / 2
    scale = Math.max(2.5, Math.min(700 / (e - w), 350 / (n - s), 50000))
    paint()
  }
  function box(left, top, width, height, color) {
    ctx.strokeStyle = color
    ctx.lineWidth = 3
    ctx.setLineDash([10, 6])
    ctx.strokeRect(left, top, width, height)
    ctx.setLineDash([])
  }
  function paint() {
    ctx.fillStyle = '#08172d'; ctx.fillRect(0, 0, 900, 500)
    if (base.naturalWidth) for (const shift of [-360, 0, 360]) {
      ctx.drawImage(base, 450 + (shift - 180 - x) * scale, 250 + (y - 90) * scale, 360 * scale, 180 * scale)
    }
    marks = []; lines = []
    for (const entry of legs) {
      const active = focus === entry
      const path = points(entry).map(project)
      if (!path.length) continue
      lines.push({ entry, path })
      ctx.beginPath()
      path.forEach(([u, v], i) => {
        if (!i || Math.abs(u - path[i - 1][0]) > 180 * scale) ctx.moveTo(u, v)
        else ctx.lineTo(u, v)
        if (active && i && i < path.length - 1) marks.push({ u, v, i })
      })
      ctx.strokeStyle = 'white'; ctx.lineWidth = active ? 9 : 5; ctx.stroke()
      ctx.strokeStyle = active ? '#ba611b' : '#1374c4'; ctx.lineWidth = active ? 6 : 3; ctx.stroke()
      if (active) for (const { bounds: [w,s,e,n] } of doc.maps.layers?.[entry.leg.layer] ?? []) {
        box(...project([w,n]), (e-w)*scale, (n-s)*scale, '#ffc875')
      }
    }
    if (focus) {
      // A planar guide, not a projection of the tilted 3D camera.
      const [a,b] = formats[doc.aspectRatio]
      let w = Infinity, e = -Infinity, s = -Infinity, n = Infinity
      for (const { entry, path } of lines) if (entry.group === focus.group) {
        for (const [u,v] of path) { w = Math.min(w,u); e = Math.max(e,u); s = Math.max(s,v); n = Math.min(n,v) }
      }
      const h = Math.max(64, s-n, (e-w)*b/a) * 1.25
      box((w+e-h*a/b)/2, (n+s-h)/2, h*a/b, h, 'white')
    }
    for (const {u,v} of marks) { ctx.fillStyle = 'white'; ctx.fillRect(u-4,v-4,8,8) }
    ctx.font = 'bold 20px system-ui'; ctx.lineWidth = 5; ctx.strokeStyle = '#08172d'
    const labels = []
    for (const [key, place] of Object.entries(doc.places)) {
      if (!valid(pin(place))) continue
      const [u,v] = project(pin(place))
      marks.push({ u, v, key })
      ctx.beginPath(); ctx.arc(u,v,10,0,Math.PI*2); ctx.stroke(); ctx.fillStyle = 'white'; ctx.fill()
      if (labels.some(([a,b]) => Math.abs(a-u)<150 && Math.abs(b-v)<25)) continue
      labels.push([u,v])
      const name = placeName(doc,key)
      const width = ctx.measureText(name).width
      const behind = Object.values(doc.places).some((other) => {
        if (!valid(pin(other))) return false
        const [a,b] = project(pin(other))
        return a > u && a < u+width+24 && Math.abs(b-v)<20
      })
      const left = behind || u + width + 14 > 900 ? u-width-14 : u+14
      ctx.strokeText(name,left,v+7); ctx.fillText(name,left,v+7)
    }
  }
  const position = (event) => [event.offsetX * 900 / canvas.clientWidth, event.offsetY * 500 / canvas.clientHeight]
  const hit = ([u,v]) => marks.findLast((m) => Math.hypot(u-m.u,v-m.v) < 14)
  canvas.onpointerdown = (event) => {
    const start = position(event)
    drag = { start, x, y, mark: mode === 'move' && hit(start) }
    canvas.setPointerCapture(event.pointerId)
  }
  canvas.onpointermove = (event) => {
    const p = position(event)
    const name = hit(p)?.key
    status.textContent = `${name ? placeName(doc,name) + ' · ' : ''}${locate(p).map((v) => v.toFixed(5)).join(', ')}`
    if (!drag) return
    const dx = p[0]-drag.start[0], dy = p[1]-drag.start[1]
    if (!drag.moved && Math.hypot(dx,dy)<4) return
    drag.moved = true
    if (drag.mark) {
      if (drag.mark.key) movePin(doc, drag.mark.key, locate(p))
      else focus.leg.line.coordinates[drag.mark.i] = locate(p)
    } else {
      x = wrap(drag.x-dx/scale); y = Math.max(-90, Math.min(90,drag.y+dy/scale))
    }
    paint()
  }
  canvas.onpointercancel = () => { if (drag?.moved && drag.mark) refresh(); drag = null }
  canvas.onpointerup = (event) => {
    const last = drag
    drag = null
    if (!last || last.moved) { if (last?.mark) refresh(); return }
    const p = position(event)
    if (mode === 'add') return addPlace(locate(p))
    let best = 22, match
    for (const { entry, path } of lines) {
      if (focus && entry !== focus) continue
      for (let i = 1; i < path.length; i++) {
        const [u,v] = path[i-1], dx = path[i][0]-u, dy = path[i][1]-v
        if (Math.abs(dx)>180*scale) continue
        const f = Math.max(0,Math.min(1, ((p[0]-u)*dx+(p[1]-v)*dy)/(dx*dx+dy*dy)))
        const d = Math.hypot(p[0]-u-dx*f,p[1]-v-dy*f)
        if (d < best) { best = d; match = { entry, i } }
      }
    }
    if (!match) return
    const {entry,i} = match
    if (mode === 'stop') addPlace(locate(p), (key) => splitRoute(doc,entry.trip,entry.i,i,key))
    else if (mode === 'bend' && entry.leg.mode !== 'flight') {
      const line = structuredClone(route(doc,entry.trip,entry.i))
      line.splice(i,0,locate(p))
      entry.leg.line = { type:'LineString', coordinates:line }
      refresh()
    } else { select.value = `l${legs.indexOf(entry)}`; fit() }
  }
  select.onchange = fit
  const tools = el('div', null, 'tools')
  const zoom = (k) => { scale = Math.min(100000, Math.max(2.5,scale*k)); paint() }
  tools.append(pick(t('Map tool','地圖工具'), {
    move:t('Drag pins or bends','拖曳圖釘或轉折點'), add:t('Add place','新增地點'),
    stop:t('Insert stop on route','點路線插入站點'), bend:t('Bend ground route','點地面路線加轉折'),
  },mode,(v) => { mode = v }), button('−',()=>zoom(0.5)),button('+',()=>zoom(2)),button(t('Fit','置中'),fit),
  button(t('Camera preview','預覽鏡頭'),()=>seek(Math.max(0,legs.indexOf(focus)))))
  root.classList.add('mapPanel')
  root.append(select, tools, canvas, status, el('p',t('Select a leg to edit bends. White: approximate framing. Gold: imagery bounds. Flights are schematic.','選取路段後可拖曳轉折點。白框為估計取景，金框為衛星圖範圍。航線為示意。'),'hint'))
  base.onload = paint
  base.src = '/assets/earth.jpg'
  fit()
}

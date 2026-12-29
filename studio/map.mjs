import { placeName } from '../src/languages.mjs'
import { cameraGroups, formats } from '../src/plan.mjs'
import { button, el, options } from './controls.mjs'
import { endpoints, insertStop } from './model.mjs'

export { wrap } from './map-geometry.mjs'
import { frameMap, labelBox, locate, nearestSegment, project, segments, zoomAt } from './map-geometry.mjs'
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

const pin = (p) => p.pin ?? p.coordinates
const activeColor = '#e37218'
const routeColor = '#159dbc'
const navy = '#08172d'

function drawPins(ctx, pins, width, height, focus) {
  ctx.font = '600 13px system-ui, Noto, sans-serif'
  ctx.textBaseline = 'middle'
  const used = pins.map(({u,v}) => ({x:u-8, y:v-8, right:u+8, bottom:v+8}))
  // Keep labels clear of the zoom stack and coordinate readout.
  used.push({ x:width-60, y:0, right:width, bottom:128 }, { x:0, y:height-38, right:width, bottom:height })
  for (const {u,v,active} of [...pins].reverse()) {
    ctx.fillStyle = active ? activeColor : routeColor
    ctx.beginPath()
    ctx.arc(u,v,active ? 7 : 5,0,2*Math.PI)
    ctx.lineWidth = 2.5
    ctx.strokeStyle = 'white'
    ctx.stroke()
    ctx.fill()
  }
  for (const {u,v,name,active} of pins) {
    if (focus && !active) continue
    const size = Math.min(ctx.measureText(name).width + 14, width * 0.6)
    const label = labelBox(u,v,size,width,height,used)
    if (!label) continue
    used.push(label)
    ctx.fillStyle = '#06162de0'
    ctx.fillRect(label.x,label.y,size,22)
    ctx.fillStyle = 'white'
    ctx.fillText(name,label.x+7,label.y+11,size-14)
  }
}

export function mapEditor(root, doc, t, addPlace, refresh, seek, view, go) {
  const canvas = el('canvas')
  const ctx = canvas.getContext('2d')
  const base = new Image()
  const detail = new Image()
  const stage = el('div',null,'mapStage')
  const status = el('output')
  status.setAttribute('aria-live','off')
  const note = el('p',null,'hint')
  note.setAttribute('role','status')
  const select = el('select')
  select.setAttribute('aria-label', t('Focus route'))
  const legs = []
  const choices = { all: t('All places') }
  doc.trips.forEach((trip, n) => {
    if (!trip.from) return
    const groups = cameraGroups(trip)
    trip.legs.forEach((leg, i) => {
      const from = i ? trip.legs[i-1].to : trip.from
      const id = legs.length
      choices[`l${id}`] = `${n+1}.${i+1} ${placeName(doc,from)} → ${placeName(doc,leg.to)}`
      legs.push({ trip, i, leg, id, from, group:groups[i] })
    })
  })
  const state = view.map ??= { mode:'browse' }
  const selected = legs.find((entry) => entry.leg === view.leg) ?? legs[view.index]
  let focus = state.all ? null : selected
  let width, height, drag, marks = [], lines = []
  const points = ({trip,i}) => route(doc,trip,i).filter(valid)
  const toScreen = (p) => project(p,state.camera,width,height)
  const toGeo = (p) => locate(p,state.camera,width,height)
  const key = () => focus ? `l${focus.id}` : 'all'
  const controls = el('div',null,'mapControls')
  const tools = el('div',null,'mapTools')
  const zoomBar = el('div',null,'zoomBar')
  const footer = el('div',null,'mapFooter')
  const preview = button(t('Camera preview'), () => seek(focus.id), 'primary seek')
  const toTimeline = button(t('Timeline'), () => go('trips'))
  const guides = button(t('Framing'), () => { state.guides = !state.guides; update(); fit() })
  const previous = button('‹', () => choose(legs[focus.id-1]))
  const next = button('›', () => choose(legs[focus ? focus.id+1 : 0]))
  previous.setAttribute('aria-label', t('Previous leg'))
  next.setAttribute('aria-label', t('Next leg'))
  const overview = button(t('All places'), () => choose(null))
  options(select,choices,key())
  select.onchange = () => choose(legs[Number(select.value.slice(1))])
  controls.append(select,previous,next,overview)
  const modes = {
    browse: [t('Browse'), t('Drag to pan. Select a route to focus it.')],
    move: [t('Move pins'), t('Drag pins or bends')],
    add: [t('Add place'), t('Click the map to place a new pin.')],
    stop: [t('Insert stop'), t('Insert stop on route')],
    bend: [t('Add bend'), t('Bend ground route')],
  }
  for (const [mode,[name,hint]] of Object.entries(modes)) {
    const tool = button(name, () => { state.mode = mode; update(); paint() })
    tool.dataset.mode = mode
    tool.title = hint
    tools.append(tool)
  }
  tools.setAttribute('role','group')
  tools.setAttribute('aria-label',t('Map tool'))
  const zoom = (factor,p = [width/2,height/2]) => {
    state.camera = zoomAt(state.camera,p,factor,width,height)
    paint()
  }
  const plus = button('+', () => zoom(2))
  const minus = button('−', () => zoom(0.5))
  plus.setAttribute('aria-label',t('Zoom in'))
  minus.setAttribute('aria-label',t('Zoom out'))
  zoomBar.append(plus, minus, button(t('Fit'),fit))
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label',t('Map'))
  stage.append(canvas,zoomBar,status)
  footer.append(guides,toTimeline,preview)
  root.classList.add('mapPanel')
  root.append(controls,tools,stage,note,footer)

  function choose(entry) {
    focus = entry
    state.all = !entry
    if (focus) {
      view.index = focus.id
      view.leg = focus.leg
    }
    select.value = key()
    update()
    fit()
  }
  function update() {
    previous.disabled = !focus?.id
    next.disabled = !legs.length || focus?.id === legs.length-1
    overview.hidden = !focus
    preview.hidden = guides.hidden = !focus
    guides.setAttribute('aria-pressed', !!state.guides)
    const canBend = focus ? focus.leg.mode !== 'flight' : legs.some(({leg}) => leg.mode !== 'flight')
    if ((state.mode === 'bend' && !canBend) || (state.mode === 'stop' && !legs.length)) state.mode = 'browse'
    for (const tool of tools.children) {
      const mode = tool.dataset.mode
      tool.setAttribute('aria-pressed', state.mode === mode)
      tool.disabled = (mode === 'bend' && !canBend) || (mode === 'stop' && !legs.length)
    }
    canvas.dataset.mode = state.mode
    note.textContent = modes[state.mode][1]
    if (state.guides && focus) note.textContent += ' ' + t('White: estimated framing. Gold: imagery bounds.')
    status.textContent = focus ? `${(focus.leg.moveSeconds + focus.leg.holdSeconds).toFixed(1)} s` : `${legs.length} ${t('legs')}`
  }
  function fit() {
    const list = focus ? (state.guides ? legs.filter((e) => e.group === focus.group).flatMap(points) : points(focus))
      : Object.values(doc.places).map(pin).filter(valid)
    state.camera = frameMap(list,width,height)
    if (focus && state.guides) {
      const [w,h] = formats[doc.aspectRatio]
      state.camera.scale *= Math.min(1,width/height*h/w,height/width*w/h)
    }
    state.key = key()
    paint()
  }
  function drawGuides() {
    const box = (x,y,w,h,color) => {
      ctx.strokeStyle = color
      ctx.lineWidth = 2
      ctx.setLineDash([7,5])
      ctx.strokeRect(x,y,w,h)
      ctx.setLineDash([])
    }
    const [a,b] = formats[doc.aspectRatio]
    let w = Infinity, e = -Infinity, s = -Infinity, n = Infinity
    for (const { entry,path } of lines) if (entry.group === focus.group) {
      for (const [u,v] of path) { w = Math.min(w,u); e = Math.max(e,u); s = Math.max(s,v); n = Math.min(n,v) }
    }
    if (!Number.isFinite(w)) return
    const h = Math.max(40,s-n,(e-w)*b/a)*1.25
    box((w+e-h*a/b)/2,(n+s-h)/2,h*a/b,h,'white')
    for (const { bounds:[west,south,east,north] } of doc.maps.layers?.[focus.leg.layer] ?? []) {
      box(...toScreen([west,north]),(east-west)*state.camera.scale,(north-south)*state.camera.scale,'#ffc875')
    }
  }
  function paint() {
    const {x,y,scale} = state.camera
    ctx.fillStyle = navy
    ctx.fillRect(0,0,width,height)
    const period = 360*scale
    if (base.naturalWidth) {
      for (const shift of [-360,0,360]) {
        ctx.drawImage(base,width/2+(shift-180-x)*scale,height/2+(y-90)*scale,period,period/2)
      }
      // Bundled regional crop uses an equirectangular 124–132° E, 32–41° N grid.
      if (detail.naturalWidth && scale > 20) {
        const [u,v] = toScreen([124,41])
        ctx.drawImage(detail,u,v,8*scale,9*scale)
      }
      ctx.fillStyle = '#04192e44'
      ctx.fillRect(0,0,width,height)
    }
    marks = []
    lines = []
    for (const entry of legs) {
      const path = points(entry).map(toScreen)
      lines.push({ entry,path,pieces:segments(path,period,width) })
    }
    // Draw the active route last even when the return follows the same line.
    lines.sort((a,b) => Number(a.entry === focus)-Number(b.entry === focus))
    for (const { entry,path,pieces } of lines) {
      const active = entry === focus
      ctx.globalAlpha = focus && !active ? 0.34 : 1
      ctx.lineCap = 'round'
      ctx.beginPath()
      for (const {x,y,u,v} of pieces) { ctx.moveTo(x,y); ctx.lineTo(u,v) }
      ctx.strokeStyle = navy
      ctx.lineWidth = active ? 7 : 5
      ctx.stroke()
      ctx.strokeStyle = active ? activeColor : routeColor
      ctx.lineWidth = active ? 4 : 2.5
      ctx.stroke()
      if (active && state.mode === 'move') {
        for (let i = 1; i < path.length-1; i++) {
          const [u,v] = path[i]
          if (u >= 0 && u <= width && v >= 0 && v <= height) marks.push({ u,v,i })
        }
      }
    }
    ctx.globalAlpha = 1
    if (focus && state.guides) drawGuides()
    for (const {u,v} of marks) { ctx.fillStyle = 'white'; ctx.fillRect(u-3,v-3,6,6) }
    const pins = []
    for (const [key,place] of Object.entries(doc.places)) {
      if (!valid(pin(place))) continue
      const [u,v] = toScreen(pin(place))
      if (u < 0 || v < 0 || u > width || v > height) continue
      const active = focus && (key === focus.from || key === focus.leg.to)
      pins.push({key,u,v,active,name:placeName(doc,key)})
    }
    pins.sort((a,b) => Number(!!b.active)-Number(!!a.active))
    drawPins(ctx,pins,width,height,focus)
    marks.push(...pins)
  }
  function resize() {
    const ratio = Math.min(2,window.devicePixelRatio)
    width = canvas.clientWidth
    height = canvas.clientHeight
    canvas.width = Math.round(width*ratio)
    canvas.height = Math.round(height*ratio)
    ctx.setTransform(ratio,0,0,ratio,0,0)
    if (state.key !== key() || state.width !== width || state.height !== height) fit()
    else paint()
    state.width = width
    state.height = height
  }
  const position = (e) => [e.offsetX,e.offsetY]
  function hit([x,y]) {
    let nearest, limit = 15
    for (const mark of marks) {
      const d = Math.hypot(x-mark.u,y-mark.v)
      if (d < limit) { limit = d; nearest = mark }
    }
    return nearest
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    const start = position(e)
    const mark = state.mode === 'move' && hit(start)
    const original = mark && (mark.key ? pin(doc.places[mark.key]) : focus.leg.line.coordinates[mark.i])
    drag = { start, camera:state.camera, mark, original }
    canvas.setPointerCapture(e.pointerId)
  }
  function move(mark,point) {
    if (mark.key) movePin(doc,mark.key,point)
    else focus.leg.line.coordinates[mark.i] = point
  }
  canvas.onpointermove = (e) => {
    if (!e.isPrimary) return
    const p = position(e)
    const name = hit(p)?.key
    status.textContent = `${name ? placeName(doc,name)+' · ' : ''}${toGeo(p).map((v) => v.toFixed(5)).join(', ')}`
    if (!drag) return
    const dx = p[0]-drag.start[0], dy = p[1]-drag.start[1]
    if (!drag.moved && Math.hypot(dx,dy)<4) return
    drag.moved = true
    if (drag.mark) {
      const {u,v} = drag.mark
      move(drag.mark,toGeo([u+dx,v+dy]))
    } else {
      const [x,y] = locate([width/2-dx,height/2-dy],drag.camera,width,height)
      state.camera = { ...drag.camera,x,y }
    }
    paint()
  }
  canvas.onpointercancel = (e) => {
    if (!e.isPrimary) return
    if (drag?.moved && drag.mark) move(drag.mark,drag.original)
    drag = null
    paint()
  }
  canvas.onpointerup = (event) => {
    if (!event.isPrimary) return
    const last = drag
    drag = null
    if (!last || last.moved) { if (last?.mark) refresh(); return }
    const p = position(event)
    if (state.mode === 'add') return addPlace(toGeo(p))
    const editing = state.mode === 'stop' || state.mode === 'bend'
    const match = nearestSegment(lines.filter(({entry}) => (!editing || !focus || entry === focus) &&
      (state.mode !== 'bend' || entry.leg.mode !== 'flight')),p)
    if (!match) {
      if (editing) note.textContent = t('Click closer to the route or zoom in.')
      return
    }
    const {entry,i} = match
    if (state.mode === 'stop') addPlace(toGeo(p), (key) => {
      splitRoute(doc,entry.trip,entry.i,i,key)
      view.leg = entry.trip.legs[entry.i]
      view.index = entry.id
    })
    else if (state.mode === 'bend') {
      const line = structuredClone(route(doc,entry.trip,entry.i))
      line.splice(i,0,toGeo(p))
      entry.leg.line = { type:'LineString', coordinates:line }
      state.mode = 'move'
      view.leg = entry.leg
      view.index = entry.id
      state.all = false
      state.key = `l${entry.id}`
      refresh()
    } else choose(entry)
  }
  canvas.onwheel = (event) => {
    if (drag || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    zoom(event.deltaY < 0 ? 1.3 : 1/1.3,position(event))
  }
  canvas.onkeydown = (event) => {
    if (drag || event.ctrlKey || event.metaKey || event.altKey) return
    const actions = { '+': () => zoom(2), '=': () => zoom(2), '-': () => zoom(0.5), Home:fit, Escape:() => choose(null) }
    if (Object.hasOwn(actions,event.key)) { event.preventDefault(); actions[event.key]() }
  }
  update()
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  base.onload = paint
  base.src = '/assets/earth.jpg'
  detail.onload = paint
  detail.src = '/assets/korea.jpg'
  return () => {
    observer.disconnect()
    base.onload = detail.onload = null
    root.classList.remove('mapPanel')
  }
}

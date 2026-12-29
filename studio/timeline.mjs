import { compile } from '../src/plan.mjs'
import { placeName } from '../src/languages.mjs'
import { el, button } from './controls.mjs'

// Allocate whole tenths by cumulative rounding. Reserve the minimum move
// for every leg and keep pauses and titles at their chosen length.
export function retime(doc, seconds) {
  const plan = compile(doc)
  const budget = seconds * 10
  const fixed = plan.legs.reduce((sum, leg) => sum + leg.hold, plan.introFrames + plan.outroFrames)
  const extra = budget - Math.round(fixed * 10 / plan.fps) - plan.legs.length
  if (!Number.isSafeInteger(budget) || extra < 0) return false
  const speed = { F: 800, T: 160, C: 80, B: 40, V: 20 }
  const weights = plan.legs.map((leg) => Math.sqrt(1 + leg.d / speed[leg.mode]))
  const total = weights.reduce((a,b) => a+b, 0)
  let used = 0, sum = 0
  plan.legs.forEach(({i,index}, id) => {
    sum += weights[id]
    const next = Math.round(extra * (sum / total))
    doc.trips[i].legs[index].moveSeconds = (1 + next - used) / 10
    used = next
  })
  return true
}

const collapsed = new WeakSet()
export function tripTools(doc, trip, index, card, t, refresh, heading) {
  const tools = el('div', null, 'tripTools')
  function move(from, to) {
    const [item] = doc.trips.splice(from, 1)
    doc.trips.splice(to, 0, item)
    refresh()
  }
  const handle = button(t('⠿ Move'), () => {})
  handle.draggable = true
  handle.ondragstart = (e) => {
    e.dataTransfer.setData('application/x-trip', String(index))
    e.dataTransfer.setDragImage(heading, 12, 12)
  }
  card.ondragover = (e) => { if (e.dataTransfer.types.includes('application/x-trip')) e.preventDefault() }
  card.ondrop = (e) => {
    const source = e.dataTransfer.getData('application/x-trip')
    if (!source || !doc.trips[Number(source)]) return
    e.preventDefault()
    move(Number(source), index)
  }
  const fold = button('', () => {
    if (collapsed.has(trip)) collapsed.delete(trip)
    else collapsed.add(trip)
    toggle()
  })
  function toggle() {
    const closed = collapsed.has(trip)
    card.classList.toggle('folded', closed)
    fold.textContent = closed ? t('Expand') : t('Collapse')
    fold.setAttribute('aria-expanded', !closed)
  }
  toggle()
  tools.append(fold, handle)
  if (index) tools.append(button(t('↑ Up'), () => move(index,index-1)))
  if (index+1 < doc.trips.length) tools.append(button(t('↓ Down'), () => move(index,index+1)))
  tools.append(button(t('Duplicate'), () => {
    doc.trips.splice(index+1,0,structuredClone(trip))
    refresh()
  }))
  card.append(tools)
}

// Keep selection outside the itinerary: navigation is not a document edit.
export function timecode(seconds) {
  const ticks = Math.round(seconds * 10)
  return `${Math.floor(ticks / 600)}:${String(Math.floor(ticks / 10) % 60).padStart(2,'0')}.${ticks % 10}`
}

export function dragTime(start, pixels, scale) {
  return Math.max(1, Math.round((start + pixels / scale) * 10)) / 10
}

export function timeline(root, doc, t, refresh, seek, view, go, changed) {
  const panel = el('section', null, 'timeline')
  const tools = el('div', null, 'timeTools')
  const duration = el('strong')
  const target = el('input')
  target.type = 'number'
  target.step = '0.1'
  target.min = 0
  target.value = view.target ?? 60
  target.setAttribute('aria-label', t('Target duration (s)'))
  target.oninput = () => { view.target = target.value; note.textContent = '' }
  const note = el('p', null, 'hint')
  note.setAttribute('role','status')
  const fit = button(t('Fit to duration'), () => {
    if (retime(doc, target.valueAsNumber)) refresh()
    else note.textContent = t('Allow 0.1 s per leg plus titles and stays. Use 0.1 s steps.')
  })
  const budget = el('div', null, 'timeBudget')
  budget.append(target, el('span','s'), fit)
  tools.append(el('h3', t('Timeline')), duration, budget)
  const reel = el('div', null, 'reel')
  const detail = el('div')
  const inspect = el('div',null,'timing')
  panel.append(tools, note, reel, detail, inspect)
  root.append(panel)

  function select(leg, focus) {
    if (view.map) view.map.all = false
    view.index = leg.id
    view.leg = doc.trips[leg.i].legs[leg.index]
    if (focus) {
      render()
      panel.querySelector(focus)?.focus({ preventScroll:true })
    }
  }
  let plan
  function editTime(label,key,min) {
    const wrap = el('label',label)
    const input = el('input')
    input.type = 'number'
    input.name = key
    input.min = min
    input.step = 0.1
    input.oninput = () => {
      const value = input.valueAsNumber
      if (!Number.isSafeInteger(value * 10) || !input.validity.valid) {
        note.textContent = t('Use 0.1 s steps. Minimum: {} s.',min)
        return
      }
      const {i,index} = plan.legs[view.index]
      const row = root.querySelectorAll('.trip')[i].querySelectorAll('.leg')[index]
      row.querySelector(`[name="${key}"]`).value = value.toFixed(1)
      view.leg[key] = value
      changed(input)
    }
    input.onblur = () => {
      input.value = view.leg[key].toFixed(1)
      note.textContent = ''
    }
    wrap.append(input)
    inspect.append(wrap)
  }
  editTime(t('Travel (s)'), 'moveSeconds',0.1)
  editTime(t('Stay (s)'), 'holdSeconds',0)
  const preview = button(t('Preview frame'), () => seek(view.index), 'primary seek')
  inspect.append(button(t('Details'), () => {
    const { i,index } = plan.legs[view.index]
    const card = root.querySelectorAll('.trip')[i]
    if (card.classList.contains('folded')) card.querySelector('.tripTools button').click()
    const row = card.querySelectorAll('.leg')[index]
    row.querySelector('details').open = true
    row.querySelector('summary').focus({ preventScroll:true })
    row.scrollIntoView({ block:'start' })
  }),button(t('Map'), () => go('map')),preview)
  function render() {
    const { fps, legs, trips, totalFrames } = plan
    const selected = legs[view.index]
    const trip = trips[selected.i]
    const stamp = (frame) => timecode(frame / fps)
    const span = (start, end) => `${stamp(start)} – ${stamp(end)}`
    duration.textContent = stamp(totalFrames)
    reel.replaceChildren()
    const section = (node, length) => {
      node.style.flex = `${length} 1 0`
      reel.append(node)
    }
    for (const item of trips) {
      const first = item.list[0], last = item.list.at(-1)
      const tab = button('', () => select(first, '[aria-pressed=true]'))
      tab.append(el('b',first.i+1),el('span',item.title))
      tab.title = `${item.title} · ${span(first.start,last.end)}`
      tab.setAttribute('aria-label',tab.title)
      tab.setAttribute('aria-pressed', item === trip)
      section(tab,last.end-first.start)
    }
    for (const [text,frames,first] of [[t('Intro'), plan.introFrames,true], [t('Outro'),plan.outroFrames,false]]) {
      const end = el('span',text)
      end.title = `${text} · ${frames/fps} s`
      section(end,frames)
      if (first) reel.prepend(end)
    }

    const head = el('div',null,'timeTools')
    const picker = el('select')
    picker.setAttribute('aria-label', t('Focus route'))
    for (const leg of legs) {
      const name = `${leg.i+1}.${leg.index+1}  ${placeName(doc,leg.a)} → ${placeName(doc,leg.b)}`
      picker.add(new Option(name,leg.id,false,leg === selected))
    }
    picker.onchange = () => select(legs[picker.value], '.timeTools select')
    const step = (delta, label) => {
      const next = legs[selected.id+delta]
      const control = button(delta < 0 ? '‹' : '›', () => select(next, `.step${delta}`), `step${delta}`)
      control.setAttribute('aria-label',label)
      control.title = label
      control.disabled = !next
      return control
    }
    head.append(picker,step(-1,t('Previous leg')),step(1,t('Next leg')))
    const track = el('div',null,'track')
    const range = el('span',span(selected.start,selected.end),'timeSpan')
    const info = el('div',null,'timeInfo')
    info.append(range,el('span',t('Drag an edge to retime. Stripes mark stays.'),'hint'))
    detail.replaceChildren(head,track,info)
    for (const input of inspect.querySelectorAll('input')) {
      if (document.activeElement !== input) input.value = view.leg[input.name].toFixed(1)
    }
    const seconds = (trip.list.at(-1).end-trip.list[0].start)/fps
    const scale = Math.max(24,(track.clientWidth-1)/seconds)
    const names = { F:t('Flight'), T:t('Train'), C:t('Car'), B:t('Ferry'), V:t('Bicycle') }
    for (const leg of trip.list) {
      const active = leg === selected
      const block = el('div',null,'segment')
      block.classList.toggle('current',active)
      const clip = button('', () => select(leg,'.current button'))
      const destination = placeName(doc,leg.b)
      const sub = el('small')
      clip.append(el('strong',destination),sub)
      clip.title = `${names[leg.mode]} · ${destination} · ${span(leg.start,leg.end)}`
      clip.setAttribute('aria-pressed',active)
      const grip = el('span',null,'grip')
      grip.title = t('Travel seconds')
      const move = leg.move/fps, hold = leg.hold/fps
      function size(value) {
        block.style.flex = `${value+hold} 1 ${(value+hold)*scale}px`
        block.style.setProperty('--stay',`${hold/(value+hold)*100}%`)
        sub.textContent = `${(value+hold).toFixed(1)} s · ${names[leg.mode]}`
      }
      size(move)
      grip.onpointerdown = (event) => {
        if (event.button !== 0 || !event.isPrimary) return
        grip.setPointerCapture(event.pointerId)
        const start = event.clientX
        // Freeze neighbours for the duration of a drag, including short legs.
        const widths = Array.from(track.children, (node) => node.offsetWidth)
        Array.from(track.children).forEach((node,i) => {
          node.style.flex = 'none'
          node.style.width = `${widths[i]}px`
        })
        let value = move
        block.classList.add('dragging')
        grip.onpointermove = (e) => {
          value = dragTime(move,e.clientX-start,scale)
          size(value)
          block.style.flex = 'none'
          block.style.width = `${widths[leg.index] + (value-move)*scale}px`
          duration.textContent = timecode(totalFrames/fps+value-move)
          range.textContent = `${destination} · ${value.toFixed(1)} s + ${hold.toFixed(1)} s`
          if (active) inspect.querySelector('input').value = value.toFixed(1)
        }
        grip.onpointercancel = render
        grip.onpointerup = () => {
          select(leg)
          if (move === value) return render()
          view.leg.moveSeconds = value
          refresh()
        }
      }
      block.append(clip,grip)
      track.append(block)
    }
    const current = track.querySelector('.current')
    track.scrollLeft = current.offsetLeft - (track.clientWidth-current.offsetWidth)/2
  }
  panel.update = (next) => {
    plan = next
    fit.disabled = !plan
    inspect.hidden = reel.hidden = !plan
    note.textContent = plan ? '' : t('Complete your itinerary to edit timing.')
    if (!plan) { detail.replaceChildren(); duration.textContent = ''; return }
    const match = plan.legs.find((leg) => doc.trips[leg.i].legs[leg.index] === view.leg)
    select(match ?? plan.legs[view.index] ?? plan.legs[0])
    render()
  }
}

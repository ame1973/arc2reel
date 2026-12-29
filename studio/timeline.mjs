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
export function tripTools(doc, trip, index, card, t, refresh) {
  const tools = el('div', null, 'tripTools')
  function move(from, to) {
    const [item] = doc.trips.splice(from, 1)
    doc.trips.splice(to, 0, item)
    refresh()
  }
  const handle = button(t('⠿ Move', '⠿ 拖曳'), () => {})
  handle.draggable = true
  handle.ondragstart = (e) => e.dataTransfer.setData('application/x-trip', String(index))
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
    fold.textContent = closed ? t('Expand','展開') : t('Collapse','摺疊')
    fold.setAttribute('aria-expanded', !closed)
  }
  toggle()
  tools.append(fold, handle)
  if (index) tools.append(button(t('↑ Up','↑ 上移'), () => move(index,index-1)))
  if (index+1 < doc.trips.length) tools.append(button(t('↓ Down','↓ 下移'), () => move(index,index+1)))
  tools.append(button(t('Duplicate','複製'), () => {
    doc.trips.splice(index+1,0,structuredClone(trip))
    refresh()
  }))
  card.append(tools)
}

export function timeline(root, doc, t, refresh, seek) {
  const panel = el('section', null, 'timeline')
  const tools = el('div', null, 'tools')
  const target = el('input')
  target.type = 'number'; target.step = '0.1'; target.min = 0; target.value = '60'
  target.setAttribute('aria-label', t('Target duration (s)','目標秒數'))
  const note = el('p', null, 'hint')
  const track = el('div', null, 'track')
  const fit = button(t('Fit to duration','自動分配時長'), () => {
    if (retime(doc,target.valueAsNumber)) refresh()
    else note.textContent = t('Allow 0.1 s per leg plus titles and stays. Use 0.1 s steps.', '請保留片頭尾、停留及每段至少 0.1 秒，並以 0.1 秒為單位。')
  })
  tools.append(el('h3', t('Timeline','時間軸')),target,el('span','s'),fit)
  panel.append(tools,track,note)
  root.append(panel)
  panel.update = (plan) => {
    fit.disabled = !plan
    track.replaceChildren()
    if (!plan) { note.textContent = t('Complete your itinerary to edit timing.', '完成行程後可編輯時間軸。'); return }
    const { fps } = plan
    note.textContent = t('Select a leg to preview. Drag its right edge to change travel time. Stripes mark stays.', '點路段預覽，拖曳右緣調整移動時間。斜紋為停留時間。')
    const segment = (length) => {
      const box = el('div',null,'segment')
      box.style.width = `${length / fps * 54}px`
      track.append(box)
      return box
    }
    segment(plan.introFrames).textContent = t('Intro','片頭')
    for (const leg of plan.legs) {
      const box = segment(leg.end-leg.start)
      const title = `${leg.i+1}.${leg.index+1} ${placeName(doc,leg.b)}`
      const text = button(title, () => seek(leg.id))
      text.title = `${title} · ${(leg.start/fps).toFixed(1)}–${(leg.end/fps).toFixed(1)} s`
      const bar = el('span')
      bar.style.width = `${100*leg.hold/(leg.end-leg.start)}%`
      const resize = el('input')
      resize.type = 'range'; resize.min = 0.1; resize.max = Math.max(60,leg.move/fps*2); resize.step = 0.1
      resize.value = leg.move/fps
      resize.setAttribute('aria-label', `${title} · ${t('Travel seconds','移動秒數')}`)
      const apply = (value) => { doc.trips[leg.i].legs[leg.index].moveSeconds = value; refresh() }
      resize.onchange = () => apply(resize.valueAsNumber)
      // The visible grip uses relative pointer travel; the native range supports keys.
      const grip = el('span','⋮','grip')
      grip.onpointerdown = (e) => {
        grip.setPointerCapture(e.pointerId)
        const start = e.clientX
        let value = leg.move/fps
        grip.onpointermove = (event) => {
          value = Math.max(1, Math.round((leg.move/fps + (event.clientX-start)/54)*10))/10
          box.style.width = `${(value+leg.hold/fps)*54}px`
          note.textContent = `${title} · ${value.toFixed(1)} s`
        }
        grip.onpointerup = () => apply(value)
        grip.onpointercancel = () => panel.update(plan)
      }
      box.append(text,bar,grip,resize)
    }
    segment(plan.outroFrames).textContent = t('Outro','片尾')
  }
}

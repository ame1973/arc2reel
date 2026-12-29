import { snapshot, restore } from './model.mjs'

// Use immutable snapshots: editor controls mutate the document in place.
export function history() {
  const states = []
  let index = -1, group
  function record(doc, field) {
    const next = snapshot(doc)
    if (states[index] === next) return
    states.length = index + 1
    if (field && field === group) states[index] = next
    else states[++index] = next
    group = field
    while (index > 0 && (states.length > 60 || states.reduce((n, s) => n + s.length, 0) > 12000000)) {
      states.shift()
      index--
    }
  }
  return {
    record,
    reset(doc) { index = -1; group = null; record(doc) },
    available(step) { return !!states[index + step] },
    move(step) {
      if (!states[index + step]) return
      group = null
      index += step
      return restore(states[index])
    },
    current() { return states[index] },
  }
}

const key = 'arctoreel:recent:1'
export function recent(storage) {
  return JSON.parse(storage.getItem(key) || '[]')
}
export function remember(storage, id, title, state) {
  const entry = { id, title, state, time: Date.now() }
  const entries = [entry, ...recent(storage).filter((item) => item.id !== id)].slice(0, 5)
  while (entries.length > 1 && JSON.stringify(entries).length > 2100000) entries.pop()
  storage.setItem(key, JSON.stringify(entries))
  return entries
}
export function forget(storage) {
  storage.removeItem(key)
}

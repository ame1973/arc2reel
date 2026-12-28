// Never parse user-supplied names or labels as HTML.
export function el(tag, text, className) {
  const item = document.createElement(tag)
  if (text != null) item.textContent = text
  if (className) item.className = className
  return item
}

export function button(text, action, style) {
  const item = el('button', text, style)
  item.type = 'button'
  item.onclick = action
  return item
}

export function options(select, choices, current) {
  select.replaceChildren()
  for (const [key, title] of Object.entries(choices)) {
    select.add(new Option(title, key, false, key === current))
  }
}

export function grid(...children) {
  const row = el('div', null, 'grid')
  row.append(...children)
  return row
}

export function pick(title, values, current, update) {
  const wrapper = el('label', title)
  const select = el('select')
  options(select, values, current)
  select.onchange = () => update(select.value)
  wrapper.append(select)
  return wrapper
}

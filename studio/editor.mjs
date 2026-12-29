import { timeline, tripTools } from './timeline.mjs'
import { mapEditor } from './map.mjs'
import { captions, label, placeName } from '../src/languages.mjs'
import { cameraGroups, formats } from '../src/plan.mjs'
import { choicesFor, directLine, endpoints, insertStop, refreshLines, removePlace, removeStop, syncRegions } from './model.mjs'

import { button, el, grid, pick } from './controls.mjs'
import { openSatellite } from './satellite-dialog.mjs'
import { pruneSatelliteLayers } from './satellite.mjs'

function flag(code, countries) {
  const img = el('img', null, 'flag')
  img.src = `/flags/${code}.svg`
  img.alt = countries[code] ?? code
  return img
}

function promptDialog(title, body, cancel, submit, accept) {
  const dialog = el('dialog', null, 'placeDialog')
  const form = el('form')
  const bar = el('div', null, 'tools')
  const ok = el('button', submit, 'primary')
  bar.append(button(cancel, () => dialog.close()), ok)
  form.append(el('h2', title), ...body, bar)
  form.onsubmit = (event) => {
    event.preventDefault()
    if (accept() !== false) dialog.close()
  }
  dialog.append(form)
  dialog.onclose = () => dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
}

const expanded = new WeakSet()

export function edit(doc, tab, t, changed, redraw, countries, go, seek, view) {
  const root = document.querySelector('#editor')
  root.replaceChildren()
  root.classList.remove('mapPanel')
  const keys = Object.keys(doc.places)
  const locale = doc.language
  const placeOptions = (list) => Object.fromEntries(list.map((key) => [key, placeName(doc, key)]))
  const cancel = t('Cancel')
  function refresh() {
    pruneSatelliteLayers(doc)
    syncRegions(doc)
    refreshLines(doc)
    changed()
    redraw()
  }
  function field(title, value, update, type = 'text', draft = false) {
    const wrapper = el('label', title)
    const input = el('input')
    input.type = type
    if (type === 'number') input.step = 'any'
    input.value = value ?? ''
    input.oninput = () => {
      input.setCustomValidity('')
      update(type === 'number' ? (input.value ? Number(input.value) : null) : input.value)
      if (!draft) changed(input)
    }
    wrapper.append(input)
    return wrapper
  }
  function seconds(title, obj, key, minimum) {
    const wrapper = field(title, obj[key]?.toFixed(1), (v) => { obj[key] = v }, 'number')
    const input = wrapper.lastChild
    input.name = key
    input.step = '0.1'
    input.min = minimum
    input.required = true
    input.onchange = () => {
      if (!input.value) return
      obj[key] = Math.max(minimum, Math.round(input.valueAsNumber * 10) / 10)
      input.value = obj[key].toFixed(1)
      changed()
    }
    return wrapper
  }
  function text(title, obj, key) {
    const original = obj[key]
    return field(title, label(original, locale), (v) => {
      if (!v && !obj.legs && key !== 'name') delete obj[key]
      else if (typeof original === 'object' && original) obj[key] = { ...original, [locale]: v }
      else obj[key] = v
    })
  }
  function country(place, draft = false) {
    const img = flag(place.flag, countries)
    const wrapper = pick(t('Country / region'), countries, place.flag, (value) => {
      place.flag = value
      img.src = `/flags/${value}.svg`
      img.alt = countries[value]
      if (!draft) refresh()
    })
    const box = el('div', null, 'flagSelect')
    box.append(img, wrapper.lastChild)
    wrapper.append(box)
    return wrapper
  }
  function coordinates(place, draft = false) {
    return [t('Longitude'), t('Latitude')].map((title, i) => {
      const wrapper = field(title, place.coordinates[i], (value) => {
        place.coordinates[i] = value
        if (!draft) refreshLines(doc)
      }, 'number', draft)
      const input = wrapper.lastChild
      input.required = true
      input.max = i ? 90 : 180
      input.min = -Number(input.max)
      return wrapper
    })
  }
  function lookupError(error) {
    const message = {
      name: t('Enter a short place name first.'),
      rate: t('Please wait before trying again.'),
      coordinates: t('Check your two endpoints.'),
      size: t('Route too large. Try shorter legs.'),
      route: t('No matching route. Try a nearby road, station or terminal.'),
    }
    return message[error.message] ?? t('Lookup unavailable. Try again or enter coordinates manually.')
  }
  async function lookup(data) {
    const response = await fetch('/api/lookup', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    const value = await response.json()
    if (!response.ok) throw Error(value.error)
    return value
  }
  function attribute() {
    const source = '© OpenStreetMap contributors · https://www.openstreetmap.org/copyright'
    if (!doc.credits.includes(source)) doc.credits += `\n${source}`
  }
  function searchPlaces(name, apply) {
    const container = el('div', null, 'searchPlaces')
    const results = el('div', null, 'matches')
    results.setAttribute('role', 'status')
    const find = button(t('Find coordinates'), async () => {
      const query = name.lastChild.value.trim()
      if (!query) {
        results.textContent = lookupError(Error('name'))
        return
      }
      if (!confirm(t('Send “{}” to OpenStreetMap Nominatim? Do not send private addresses.', query))) return
      find.disabled = true
      results.textContent = t('Searching…')
      try {
        const items = await lookup({ query, language: locale })
        if (!container.isConnected || query !== name.lastChild.value.trim()) return
        results.textContent = items.length ? '© OpenStreetMap contributors' : t('No results. Add the town or country.')
        for (const item of items) {
          const match = button(`${item.address} · ${item.coordinates.join(', ')}`, () => {
            results.replaceChildren()
            apply(item)
          })
          if (Object.hasOwn(countries, item.flag)) match.prepend(flag(item.flag, countries))
          results.append(match)
        }
      } catch (error) { results.textContent = lookupError(error) }
      finally { find.disabled = false }
    }, 'lookup')
    name.lastChild.addEventListener('input', () => results.replaceChildren())
    container.append(find, results)
    return container
  }
  function addPlace(location, insert) {
    const place = { name: '', flag: doc.places[keys[0]]?.flag ?? 'tw', coordinates: location ?? [null, null] }
    const name = field(t('Place name'), '', (v) => { place.name = v.trim() }, 'text', true)
    name.lastChild.required = true
    name.lastChild.placeholder = t('Landmark, building, station or town')
    const fields = el('div')
    const update = () => fields.replaceChildren(country(place, true), grid(...coordinates(place, true)))
    update()
    let found = false
    const search = searchPlaces(name, (item) => {
      place.coordinates = item.coordinates
      if (Object.hasOwn(countries, item.flag)) place.flag = item.flag
      found = true
      update()
    })
    promptDialog(t('Add place'), [name, search, fields], cancel, t('Add place'), () => {
      if (!place.name) return false
      const key = crypto.randomUUID()
      doc.places[key] = place
      insert?.(key)
      if (found) attribute()
      refresh()
    })
  }
  function deletePlace(key) {
    const used = doc.trips.filter((trip) => trip.from === key || trip.legs.some((leg) => leg.to === key))
    const departure = used.some((trip) => trip.from === key)
    const others = placeOptions(keys.filter((n) => n !== key))
    const body = []
    let replacement
    if (used.length) {
      const affected = used.map((trip) => label(trip.title, locale)).join(', ')
      body.push(el('p', `${t('Affected trips')}：${affected}`))
      body.push(el('p', t('Adjacent duplicates will merge. Check ground routes after this change.'), 'hint'))
      if (keys.length > 1) {
        replacement = departure ? Object.keys(others)[0] : ''
        const values = departure ? others : { '': t('Remove related stops'), ...others }
        body.push(pick(departure ? t('New starting point') : t('Replace with'), values, replacement, (v) => { replacement = v }))
      }
    }
    promptDialog(`${t('Remove')} ${placeName(doc, key)}?`, body, cancel, t('Remove'), () => {
      removePlace(doc, key, replacement || undefined)
      refresh()
    })
  }
  if (tab === 'map') return mapEditor(root, doc, t, addPlace, refresh, seek, view, go)
  if (tab === 'places') {
    const heading = el('div', null, 'heading')
    heading.append(el('h3', t('Your places')), button(t('+ Add place'), () => addPlace(), 'add'))
    root.append(heading, el('p', t('Add any landmark, building, station or town. The first destination sets the trip region.'), 'hint'))
    for (const key of keys) {
      const place = doc.places[key]
      const name = text(t('Place name'), place, 'name')
      const search = searchPlaces(name, (match) => {
        place.coordinates = match.coordinates
        if (Object.hasOwn(countries, match.flag)) place.flag = match.flag
        attribute()
        refresh()
      })
      const del = button('×', () => deletePlace(key), 'remove')
      del.title = `${t('Remove place')} · ${placeName(doc, key)}`
      del.setAttribute('aria-label', del.title)
      const row = grid(name, country(place), ...coordinates(place), del)
      row.append(search)
      row.classList.add('placeRow')
      root.append(row)
    }
    const next = button(t('Next: itinerary →'), () => go('trips'), 'wide')
    next.disabled = keys.length < 2
    root.append(next)
    return
  }

  function cameraEditor(parent, owner, center) {
    const local = owner !== doc
    const modes = {
      ...(local ? { inherit: t('Film default') } : {}),
      auto: t('Automatic'), follow: t('Follow vehicle'),
      fixed: t('Fixed route'), cinematic: t('Cinematic'),
      panorama: t('Panorama · retain routes'), custom: t('Custom'),
    }
    const controls = el('div')
    function adjust() {
      controls.replaceChildren()
      const view = owner.camera
      if (view?.mode !== 'custom') return
      controls.append(grid(...coordinates({ coordinates: view.center })),grid(
        field(t('Zoom (1–100000)'),view.zoom,(v)=>{ view.zoom = v },'number'),
        field(t('Tilt (0–65°)'),view.tilt,(v)=>{ view.tilt = v },'number'),
      ))
    }
    parent.append(pick(t('Camera'), modes, owner.camera?.mode ?? (local ? 'inherit' : 'auto'), (mode) => {
      if (mode === 'inherit') delete owner.camera
      else owner.camera = mode === 'custom' ? { mode, center:[...center], tilt:20, zoom:3 } : { mode }
      adjust()
      changed()
    }),controls)
    adjust()
  }

  function legDetails(trip, leg, index) {
    const details = el('details')
    details.open = expanded.has(leg)
    details.ontoggle = () => {
      if (details.open) expanded.add(leg)
      else expanded.delete(leg)
    }
    details.append(el('summary', t('Details')))
    const settings = grid(text(t('Leg title'), leg, 'title'), text(t('Note'), leg, 'note'))
    details.append(settings)
    cameraEditor(details, leg, doc.places[leg.to].coordinates)
    if (leg.mode === 'flight') {
      settings.append(field(t('Arc'), leg.arc, (v) => { leg.arc = v }, 'number'))
    } else {
      const line = el('label', t('Route · [longitude, latitude]'))
      const area = el('textarea')
      area.value = JSON.stringify(leg.line?.coordinates ?? [])
      area.oninput = () => {
        let points
        try { points = JSON.parse(area.value) } catch { points = null }
        leg.line = { type: 'LineString', coordinates: points }
        changed(area)
      }
      line.append(area)
      const message = el('p', '', 'hint')
      message.setAttribute('role', 'status')
      const calculate = button(t('Calculate route'), async () => {
        const [from, to] = endpoints(doc, trip, index)
        const service = leg.mode === 'ferry' ? 'Overpass' : 'BRouter'
        const prompt = t('Send these endpoints to {}? The new route replaces the current line.', service)
        if (!confirm(`${prompt}\n${from.join(', ')} → ${to.join(', ')}`)) return
        const original = area.value
        calculate.disabled = true
        message.textContent = t('Finding route…')
        try {
          const path = await lookup({ mode: leg.mode, from, to })
          if (!details.isConnected) return
          if (original !== area.value) {
            message.textContent = t('Route changed. Calculate again.')
            return
          }
          leg.line = path
          area.value = JSON.stringify(path.coordinates)
          attribute()
          changed()
          message.textContent = `${path.coordinates.length} ${t('points')} · © OpenStreetMap contributors`
        } catch (error) { message.textContent = lookupError(error) }
        finally { calculate.disabled = false }
      }, 'primary')
      const actions = el('div', null, 'routeOptions')
      actions.append(calculate, button(t('Use straight line'), () => {
        directLine(doc, trip, index)
        refresh()
      }))
      details.append(line, actions, message)
    }
    const satellite = button(leg.layer
      ? t('Satellite layer · Edit')
      : t('Get Sentinel-2 imagery'), () => {
      openSatellite(doc, trip, index, t, refresh)
    }, 'lookup satellite')
    details.append(satellite)
    return details
  }
  function tripCard(trip, index) {
    const card = el('section', null, 'trip')
    card.style.setProperty('--route', trip.color)
    const top = el('div', null, 'tripHead')
    const title = text(t('Title'), trip, 'title')
    const heading = el('strong', null, 'tripName')
    const updateHeading = () => {
      const name = title.lastChild.value.trim() || t('Untitled trip')
      heading.textContent = `${t('Trip {}', index + 1)} · ${name}`
    }
    updateHeading()
    title.lastChild.addEventListener('input', updateHeading)
    top.append(heading)
    top.append(el('span', `${trip.legs.length} ${t('legs')}`, 'hint'))
    top.append(button(t('Remove trip'), () => {
      if (!confirm(t('Remove this trip and its stops?'))) return
      doc.trips.splice(index, 1)
      refresh()
    }, 'removeTrip'))
    const color = field(t('Color'), trip.color, (v) => {
      trip.color = v
      card.style.setProperty('--route', v)
    }, 'color')
    const fields = grid(title, field(t('Dates'), trip.dates, (v) => { trip.dates = v }), color)
    fields.classList.add('tripFields')
    card.append(top)
    tripTools(doc, trip, index, card, t, refresh, heading)
    card.append(fields)
    const regions = new Set(trip.legs.filter((leg) => leg.to !== trip.from).map((leg) => doc.places[leg.to].flag))
    if (regions.size > 1) {
      const choices = Object.fromEntries([...regions].map((code) => [code, countries[code]]))
      card.append(pick(t('Count this trip towards'), choices, trip.region ?? [...regions][0], (v) => { trip.region = v; refresh() }))
    }
    const route = el('div', null, 'route')
    const origins = placeOptions(keys)
    if (!trip.from) origins[''] = t('Select a place…')
    const origin = pick(t('Starting point'), origins, trip.from, (value) => {
      if (trip.legs[0]?.to === value) {
        if (!confirm(t('This is also the first stop. Remove that duplicate leg?'))) {
          origin.lastChild.value = trip.from
          return
        }
        removeStop(trip, 0)
      }
      trip.from = value
      refresh()
    })
    origin.classList.add('origin')
    route.append(origin)
    if (!trip.from) {
      card.append(route)
      root.append(card)
      return
    }
    function insert(i) {
      const choices = choicesFor(doc, trip, i, true)
      let to = choices[0]
      if (!to) return
      const destination = pick(t('Destination'), placeOptions(choices), to, (v) => { to = v })
      promptDialog(t('Add stop'), [destination], cancel, t('Add stop'), () => {
        insertStop(trip, i, to)
        refresh()
      })
    }
    const groups = cameraGroups(trip)
    trip.legs.forEach((leg, i) => {
      const row = el('div', null, 'leg')
      const { first, last } = groups[i]
      if (first !== last) {
        row.classList.add('inShot')
        if (first === i) {
          row.classList.add('shotStart')
          const count = last - first + 1
          const heading = el('div', t('Fixed camera · {} legs', count), 'shotLabel')
          heading.append(button(t('Group imagery'), () => openSatellite(doc, trip, i, t, refresh), 'lookup'))
          row.append(heading)
        }
        if (last === i) row.classList.add('shotEnd')
      }
      const modes = {
        flight: t('Flight'), train: t('Train'), car: t('Car'),
        ferry: t('Ferry'), bicycle: t('Bicycle'),
      }
      const vehicle = pick(t('Transport'), modes, leg.mode, (v) => {
        leg.mode = v
        if (v === 'flight') delete leg.line
        else if (!leg.line) directLine(doc, trip, i)
        refresh()
      })
      const place = pick(t('Destination'), placeOptions(choicesFor(doc, trip, i)), leg.to, (v) => {
        leg.to = v
        refresh()
      })
      const remove = button('×', () => {
        removeStop(trip, i)
        const previous = i ? trip.legs[i - 1].to : trip.from
        if (trip.legs[i]?.to === previous) removeStop(trip, i)
        refresh()
      }, 'remove')
      remove.title = `${t('Remove stop')} · ${placeName(doc, leg.to)}`
      remove.setAttribute('aria-label', remove.title)
      const actions = el('div', null, 'legActions')
      if (choicesFor(doc, trip, i, true).length) {
        actions.append(button(t('+ Insert before'), () => insert(i), 'add'))
      }
      if (i > 0) {
        const share = el('label', null, 'shareCamera')
        const toggle = el('input')
        toggle.type = 'checkbox'
        toggle.checked = leg.shareCamera === true
        toggle.onchange = () => {
          if (toggle.checked) leg.shareCamera = true
          else delete leg.shareCamera
          refresh()
          root.querySelectorAll('.trip')[index].querySelectorAll('.leg')[i]
            .querySelector('.shareCamera input').focus({ preventScroll: true })
        }
        share.append(toggle, t('Share camera with previous leg'))
        actions.append(share)
      }
      actions.append(legDetails(trip, leg, i))
      row.append(place, vehicle,
        seconds(t('Travel (s)'), leg, 'moveSeconds', 0.1),
        seconds(t('Stay (s)'), leg, 'holdSeconds', 0), remove, actions)
      route.append(row)
    })
    card.append(route, button(t('+ Add stop'), () => insert(trip.legs.length), 'add'))
    root.append(card)
  }
  if (tab === 'trips') {
    if (keys.length < 2) {
      root.append(button(t('Add places first'), () => go('places'), 'wide'))
      return
    }
    timeline(root, doc, t, refresh, seek, view, go, changed)
    root.append(el('p', t('Choose a starting point for each trip. Add it again as the last stop for a round trip.'), 'hint'))
    doc.trips.forEach(tripCard)
    root.append(button(t('+ Add trip'), () => {
      doc.trips.push({ from: '', title: captions(doc.language).trip(doc.trips.length + 1), dates: '01.01 – 01.02', color: '#198c98', legs: [] })
      refresh()
    }, 'wide'))
    root.append(button(t('Next: film settings →'), () => go('film'), 'wide'))
    return
  }

  root.append(el('h3', t('Video format')))
  const ratios = Object.fromEntries(Object.entries(formats).map(([ratio, dims]) => [ratio, `${ratio}   ·   ${dims.join(' × ')}`]))
  root.append(grid(
    pick(t('Aspect ratio'), ratios, doc.aspectRatio, (v) => { doc.aspectRatio = v; changed() }),
    pick(t('Frame rate'), { 30: '30 fps', 60: '60 fps' }, String(doc.fps), (v) => {
      doc.fps = Number(v)
      changed()
    }),
  ))
  root.append(pick(t('Globe theme'), {
    natural: t('Natural Earth'), midnight: t('Midnight'),
    minimal: t('Minimal'), vintage: t('Vintage'),
    atlas: t('Atlas'), pastel: t('Pastel'),
  }, doc.theme ?? 'natural', (v) => { doc.theme = v; changed() }))
  cameraEditor(root, doc, doc.overview)
  root.append(el('p',t('Shared shots stay fixed. Override other shots in leg details.'),'hint'))
  const history = doc.showPreviousRoute === 'group' ? 'group' : doc.showPreviousRoute ? 'show' : 'hide'
  root.append(pick(t('Completed routes'), {
    hide: t('Hide'),
    show: t('Previous leg in this trip'),
    group: t('All completed legs in this camera group'),
  }, history, (v) => {
    doc.showPreviousRoute = v === 'group' ? 'group' : v === 'show'
    changed()
  }))
  root.append(el('h3', t('Opening and closing')))
  const opening = text(t('Opening title'), doc, 'openingTitle')
  const closing = text(t('Closing title'), doc, 'closingTitle')
  const copy = captions(locale)
  function showDefaults() {
    const validYear = Number.isInteger(doc.year) && doc.year > 0
    opening.lastChild.placeholder = validYear ? copy.cover(doc.year, doc.trips.length).join('') : ''
    closing.lastChild.placeholder = validYear ? copy.end(doc.year + 1) : ''
  }
  showDefaults()
  root.append(grid(opening, closing), el('p', t('Leave titles blank to use the suggested text in the film language.'), 'hint'))
  root.append(pick(t('Closing statistics'), {
    classic:t('Trip totals'), detailed:t('Travel recap · modes and highlights'),
  },doc.detailedRecap ? 'detailed' : 'classic',(v) => { doc.detailedRecap = v === 'detailed'; changed() }))
  root.append(grid(
    field(t('Year'), doc.year, (v) => { doc.year = v; showDefaults() }, 'number'),
    seconds(t('Intro (s)'), doc, 'intro', 1),
    seconds(t('Outro (s)'), doc, 'outro', 1.3),
  ))
  root.append(el('p', t('Total duration includes every leg, pause, intro and outro.'), 'hint'))
  root.append(el('h3', t('Overview centre')))
  root.append(grid(...coordinates({ coordinates: doc.overview })))
  const credits = el('label', t('Credits'))
  const area = el('textarea')
  area.value = doc.credits
  area.oninput = () => { doc.credits = area.value; changed() }
  credits.append(area)
  root.append(credits)
  root.append(el('p', t('Use JSON for pins and map layers. Maps load from assets/.'), 'hint'))
}

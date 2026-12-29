import { timeline, tripTools } from './timeline.mjs'
import { mapEditor } from './map.mjs'
import { label, placeName } from '../src/languages.mjs'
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

export function edit(doc, tab, t, changed, redraw, countries, go, seek) {
  const root = document.querySelector('#editor')
  root.replaceChildren()
  root.classList.remove('mapPanel')
  const keys = Object.keys(doc.places)
  const locale = doc.language
  const placeOptions = (list) => Object.fromEntries(list.map((key) => [key, placeName(doc, key)]))
  const cancel = t('Cancel', '取消')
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
    const wrapper = pick(t('Country / region', '國家／地區'), countries, place.flag, (value) => {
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
    return [t('Longitude', '經度'), t('Latitude', '緯度')].map((title, i) => {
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
      name: t('Enter a short place name first.', '請先填寫地點名稱。'),
      rate: t('Please wait before trying again.', '查詢過於頻繁，請稍候再試。'),
      coordinates: t('Check your two endpoints.', '請檢查兩端的座標。'),
      size: t('Route too large. Try shorter legs.', '路線太長，請分成較短路段。'),
      route: t('No matching route. Try a nearby road, station or terminal.', '查無相符路線，請改用附近道路、車站或碼頭。'),
    }
    return message[error.message] ?? t('Lookup unavailable. Try again or enter coordinates manually.', '查詢服務暫時無法使用，請稍後再試或手動輸入。')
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
    const find = button(t('Find coordinates', '查詢經緯度'), async () => {
      const query = name.lastChild.value.trim()
      if (!query) {
        results.textContent = lookupError(Error('name'))
        return
      }
      if (!confirm(t(`Send “${query}” to OpenStreetMap Nominatim? Do not send private addresses.`, `要將「${query}」送到 OpenStreetMap Nominatim 查詢嗎？請勿傳送私人地址。`))) return
      find.disabled = true
      results.textContent = t('Searching…', '查詢中…')
      try {
        const items = await lookup({ query, language: locale })
        if (!container.isConnected || query !== name.lastChild.value.trim()) return
        results.textContent = items.length ? '© OpenStreetMap contributors' : t('No results. Add the town or country.', '查無結果，請加上所在地或國家名稱。')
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
    const name = field(t('Place name', '地點名稱'), '', (v) => { place.name = v.trim() }, 'text', true)
    name.lastChild.required = true
    name.lastChild.placeholder = t('Landmark, building, station or town', '景點、建築、車站或城鎮')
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
    promptDialog(t('Add place', '新增地點'), [name, search, fields], cancel, t('Add place', '新增地點'), () => {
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
      body.push(el('p', `${t('Affected trips', '受影響的旅程')}：${affected}`))
      body.push(el('p', t('Adjacent duplicates will merge. Check ground routes after this change.', '相鄰重複站點會合併。變更後請檢查地面路線。'), 'hint'))
      if (keys.length > 1) {
        replacement = departure ? Object.keys(others)[0] : ''
        const values = departure ? others : { '': t('Remove related stops', '一併移除相關站點'), ...others }
        body.push(pick(departure ? t('New starting point', '新出發地') : t('Replace with', '替代地點'), values, replacement, (v) => { replacement = v }))
      }
    }
    promptDialog(`${t('Remove', '移除')} ${placeName(doc, key)}?`, body, cancel, t('Remove', '移除'), () => {
      removePlace(doc, key, replacement || undefined)
      refresh()
    })
  }
  if (tab === 'map') return mapEditor(root, doc, t, addPlace, refresh, seek)
  if (tab === 'places') {
    const heading = el('div', null, 'heading')
    heading.append(el('h3', t('Your places', '旅程地點')), button(t('+ Add place', '＋ 新增地點'), () => addPlace(), 'add'))
    root.append(heading, el('p', t('Add any landmark, building, station or town. The first destination sets the trip region.', '地點可以是景點、建築、車站或城鎮。每趟依首個目的地的旗幟統計國家／地區，跨國旅程可另選。'), 'hint'))
    for (const key of keys) {
      const place = doc.places[key]
      const name = text(t('Place name', '地點名稱'), place, 'name')
      const search = searchPlaces(name, (match) => {
        place.coordinates = match.coordinates
        if (Object.hasOwn(countries, match.flag)) place.flag = match.flag
        attribute()
        refresh()
      })
      const del = button('×', () => deletePlace(key), 'remove')
      del.title = `${t('Remove place', '移除地點')} · ${placeName(doc, key)}`
      del.setAttribute('aria-label', del.title)
      const row = grid(name, country(place), ...coordinates(place), del)
      row.append(search)
      row.classList.add('placeRow')
      root.append(row)
    }
    const next = button(t('Next: itinerary →', '下一步：旅程 →'), () => go('trips'), 'wide')
    next.disabled = keys.length < 2
    root.append(next)
    return
  }

  function cameraEditor(parent, owner, center) {
    const local = owner !== doc
    const modes = {
      ...(local ? { inherit: t('Film default', '沿用影片設定') } : {}),
      auto: t('Automatic','自動'), follow: t('Follow vehicle','跟隨交通工具'),
      fixed: t('Fixed route','固定鏡頭'), cinematic: t('Cinematic','電影運鏡'),
      panorama: t('Panorama · retain routes','全景・保留足跡'), custom: t('Custom','自訂'),
    }
    const controls = el('div')
    function adjust() {
      controls.replaceChildren()
      const view = owner.camera
      if (view?.mode !== 'custom') return
      controls.append(grid(...coordinates({ coordinates: view.center })),grid(
        field(t('Zoom (1–100000)','縮放（1–100000）'),view.zoom,(v)=>{ view.zoom = v },'number'),
        field(t('Tilt (0–65°)','傾角（0–65°）'),view.tilt,(v)=>{ view.tilt = v },'number'),
      ))
    }
    parent.append(pick(t('Camera','鏡頭'), modes, owner.camera?.mode ?? (local ? 'inherit' : 'auto'), (mode) => {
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
    details.append(el('summary', t('Details', '細節')))
    const settings = grid(text(t('Leg title', '路段標題'), leg, 'title'), text(t('Note', '備註'), leg, 'note'))
    details.append(settings)
    cameraEditor(details, leg, doc.places[leg.to].coordinates)
    if (leg.mode === 'flight') {
      settings.append(field(t('Arc', '弧高'), leg.arc, (v) => { leg.arc = v }, 'number'))
    } else {
      const line = el('label', t('Route · [longitude, latitude]', '路線 · [經度, 緯度]'))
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
      const calculate = button(t('Calculate route', '自動計算路線'), async () => {
        const [from, to] = endpoints(doc, trip, index)
        const service = leg.mode === 'ferry' ? 'Overpass' : 'BRouter'
        const prompt = t(
          `Send these endpoints to ${service}? The new route replaces the current line.`,
          `要將下列端點座標送至 ${service} 嗎？成功時會取代路線。`,
        )
        if (!confirm(`${prompt}\n${from.join(', ')} → ${to.join(', ')}`)) return
        const original = area.value
        calculate.disabled = true
        message.textContent = t('Finding route…', '路線查詢中…')
        try {
          const path = await lookup({ mode: leg.mode, from, to })
          if (!details.isConnected) return
          if (original !== area.value) {
            message.textContent = t('Route changed. Calculate again.', '路線已變更，請重新計算。')
            return
          }
          leg.line = path
          area.value = JSON.stringify(path.coordinates)
          attribute()
          changed()
          message.textContent = `${path.coordinates.length} ${t('points', '個座標')} · © OpenStreetMap contributors`
        } catch (error) { message.textContent = lookupError(error) }
        finally { calculate.disabled = false }
      }, 'primary')
      const actions = el('div', null, 'routeOptions')
      actions.append(calculate, button(t('Use straight line', '使用直線示意'), () => {
        directLine(doc, trip, index)
        refresh()
      }))
      details.append(line, actions, message)
    }
    const satellite = button(leg.layer
      ? t('Satellite layer · Edit', '衛星圖層 · 編輯')
      : t('Get Sentinel-2 imagery', '下載 Sentinel-2 衛星圖'), () => {
      openSatellite(doc, trip, index, t, refresh)
    }, 'lookup satellite')
    details.append(satellite)
    return details
  }
  function tripCard(trip, index) {
    const card = el('section', null, 'trip')
    card.style.setProperty('--route', trip.color)
    tripTools(doc, trip, index, card, t, refresh)
    const top = el('div', null, 'tripHead')
    top.append(el('strong', t(`Trip ${index + 1}`, `第 ${index + 1} 趟`)))
    top.append(el('span', `${trip.legs.length} ${t('legs', '個路段')}`, 'hint'))
    top.append(button(t('Remove trip', '移除旅程'), () => {
      if (!confirm(t('Remove this trip and its stops?', '移除這趟旅程與所有站點？'))) return
      doc.trips.splice(index, 1)
      refresh()
    }, 'removeTrip'))
    const color = field(t('Color', '顏色'), trip.color, (v) => {
      trip.color = v
      card.style.setProperty('--route', v)
    }, 'color')
    const fields = grid(text(t('Title', '標題'), trip, 'title'), field(t('Dates', '日期'), trip.dates, (v) => { trip.dates = v }), color)
    fields.classList.add('tripFields')
    card.append(top, fields)
    const regions = new Set(trip.legs.filter((leg) => leg.to !== trip.from).map((leg) => doc.places[leg.to].flag))
    if (regions.size > 1) {
      const choices = Object.fromEntries([...regions].map((code) => [code, countries[code]]))
      card.append(pick(t('Count this trip towards', '這趟計入哪個國家／地區'), choices, trip.region ?? [...regions][0], (v) => { trip.region = v; refresh() }))
    }
    const route = el('div', null, 'route')
    const origins = placeOptions(keys)
    if (!trip.from) origins[''] = t('Select a place…', '請選擇地點…')
    const origin = pick(t('Starting point', '出發地'), origins, trip.from, (value) => {
      if (trip.legs[0]?.to === value) {
        if (!confirm(t('This is also the first stop. Remove that duplicate leg?', '出發地與第一站相同，要移除重複的第一段嗎？'))) {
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
      const destination = pick(t('Destination', '目的地'), placeOptions(choices), to, (v) => { to = v })
      promptDialog(t('Add stop', '新增站點'), [destination], cancel, t('Add stop', '新增站點'), () => {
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
          const heading = el('div', t(`Fixed camera · ${count} legs`, `共用固定鏡頭 · ${count} 個路段`), 'shotLabel')
          heading.append(button(t('Group imagery', '群組衛星圖'), () => openSatellite(doc, trip, i, t, refresh), 'lookup'))
          row.append(heading)
        }
        if (last === i) row.classList.add('shotEnd')
      }
      const modes = {
        flight: t('Flight', '飛機'), train: t('Train', '火車'), car: t('Car', '汽車'),
        ferry: t('Ferry', '渡輪'), bicycle: t('Bicycle', '自行車'),
      }
      const vehicle = pick(t('Transport', '交通'), modes, leg.mode, (v) => {
        leg.mode = v
        if (v === 'flight') delete leg.line
        else if (!leg.line) directLine(doc, trip, i)
        refresh()
      })
      const place = pick(t('Destination', '目的地'), placeOptions(choicesFor(doc, trip, i)), leg.to, (v) => {
        leg.to = v
        refresh()
      })
      const remove = button('×', () => {
        removeStop(trip, i)
        const previous = i ? trip.legs[i - 1].to : trip.from
        if (trip.legs[i]?.to === previous) removeStop(trip, i)
        refresh()
      }, 'remove')
      remove.title = `${t('Remove stop', '移除站點')} · ${placeName(doc, leg.to)}`
      remove.setAttribute('aria-label', remove.title)
      const actions = el('div', null, 'legActions')
      if (choicesFor(doc, trip, i, true).length) {
        actions.append(button(t('+ Insert before', '＋ 在前面插入'), () => insert(i), 'add'))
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
        share.append(toggle, t('Share camera with previous leg', '與上一段共用鏡頭'))
        actions.append(share)
      }
      actions.append(legDetails(trip, leg, i))
      row.append(place, vehicle,
        seconds(t('Travel (s)', '移動（秒）'), leg, 'moveSeconds', 0.1),
        seconds(t('Stay (s)', '停留（秒）'), leg, 'holdSeconds', 0), remove, actions)
      route.append(row)
    })
    card.append(route, button(t('+ Add stop', '＋ 新增站點'), () => insert(trip.legs.length), 'add'))
    root.append(card)
  }
  if (tab === 'trips') {
    if (keys.length < 2) {
      root.append(button(t('Add places first', '請先新增地點'), () => go('places'), 'wide'))
      return
    }
    root.append(el('p', t('Choose a starting point for each trip. Add it again as the last stop for a round trip.', '每趟旅程可選不同的出發地。需要往返時，最後一站請再選一次出發地。'), 'hint'))
    timeline(root, doc, t, refresh, seek)
    doc.trips.forEach(tripCard)
    root.append(button(t('+ Add trip', '＋ 新增旅程'), () => {
      doc.trips.push({ from: '', title: t('New trip', '新旅程'), dates: '01.01 – 01.02', color: '#198c98', legs: [] })
      refresh()
    }, 'wide'))
    root.append(button(t('Next: film settings →', '下一步：影片設定 →'), () => go('film'), 'wide'))
    return
  }

  root.append(el('h3', t('Video format', '影片格式')))
  const ratios = Object.fromEntries(Object.entries(formats).map(([ratio, dims]) => [ratio, `${ratio}   ·   ${dims.join(' × ')}`]))
  root.append(grid(
    pick(t('Aspect ratio', '畫面比例'), ratios, doc.aspectRatio, (v) => { doc.aspectRatio = v; changed() }),
    pick(t('Frame rate', '幀率'), { 30: '30 fps', 60: '60 fps' }, String(doc.fps), (v) => {
      doc.fps = Number(v)
      changed()
    }),
  ))
  root.append(pick(t('Globe theme', '地球主題'), {
    natural: t('Natural Earth', '自然地球'), midnight: t('Midnight', '午夜'),
    minimal: t('Minimal', '簡約'), vintage: t('Vintage', '復古'),
    atlas: t('Atlas', '地圖集'), pastel: t('Pastel', '粉彩'),
  }, doc.theme ?? 'natural', (v) => { doc.theme = v; changed() }))
  cameraEditor(root, doc, doc.overview)
  root.append(el('p',t('Shared shots stay fixed. Override other shots in leg details.','共用鏡頭保持固定，其他路段可在細節中個別設定。'),'hint'))
  const history = doc.showPreviousRoute === 'group' ? 'group' : doc.showPreviousRoute ? 'show' : 'hide'
  root.append(pick(t('Completed routes', '已完成的路徑'), {
    hide: t('Hide', '隱藏'),
    show: t('Previous leg in this trip', '同一趟旅程的上一段'),
    group: t('All completed legs in this camera group', '目前鏡頭群組內的所有已完成路徑'),
  }, history, (v) => {
    doc.showPreviousRoute = v === 'group' ? 'group' : v === 'show'
    changed()
  }))
  root.append(el('h3', t('Opening and closing', '片頭與片尾')))
  root.append(grid(text(t('Opening title', '片頭標題'),doc,'openingTitle'),text(t('Closing title','片尾標題'),doc,'closingTitle')))
  root.append(pick(t('Closing statistics','片尾統計'), {
    classic:t('Trip totals','旅程總計'), detailed:t('Travel recap · modes and highlights','旅行回顧・交通與足跡'),
  },doc.detailedRecap ? 'detailed' : 'classic',(v) => { doc.detailedRecap = v === 'detailed'; changed() }))
  root.append(grid(
    field(t('Year', '年份'), doc.year, (v) => { doc.year = v }, 'number'),
    seconds(t('Intro (s)', '片頭（秒）'), doc, 'intro', 1),
    seconds(t('Outro (s)', '片尾（秒）'), doc, 'outro', 1.3),
  ))
  root.append(el('p', t('Total duration includes every leg, pause, intro and outro.', '總長由所有路段的移動、停留、片頭與片尾自動加總。'), 'hint'))
  root.append(el('h3', t('Overview centre', '總覽中心')))
  root.append(grid(...coordinates({ coordinates: doc.overview })))
  const credits = el('label', t('Credits', '素材署名'))
  const area = el('textarea')
  area.value = doc.credits
  area.oninput = () => { doc.credits = area.value; changed() }
  credits.append(area)
  root.append(credits)
  root.append(el('p', t('Use JSON for pins and map layers. Maps load from assets/.', '可在 JSON 中修改路線端點和地圖圖層。地圖從 assets/ 讀取。'), 'hint'))
}

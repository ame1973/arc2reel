import { placeName } from '../src/languages.mjs'
import { cameraGroups } from '../src/plan.mjs'
import { button, el, pick } from './controls.mjs'
import { covers, cropSize, satelliteTarget } from './satellite.mjs'
import { openSatellite } from './satellite-dialog.mjs'
import { active, confirmDownload, jobError, pollJobs, post, progress, startDownload, watchJobs } from './satellite-jobs.mjs'

// Calculate each route envelope once, even if the library contains many images.
function itineraryAreas(doc, t) {
  const areas = []
  doc.trips.forEach((trip, n) => {
    if (!trip.from) return
    const groups = cameraGroups(trip)
    trip.legs.forEach((leg, index) => {
      const { first, last } = groups[index]
      const from = index ? trip.legs[index - 1].to : trip.from
      const label = (to) => `${n + 1}.${index + 1}  ${placeName(doc, from)} → ${placeName(doc, to)}`
      function add(scope, title) {
        try {
          const { bounds, coverage } = satelliteTarget(doc, trip, index, scope)
          cropSize(bounds)
          areas.push({ trip, index, scope, title, bounds, coverage })
        } catch { /* A long flight may only support endpoint crops. */ }
      }
      if (first === index && first !== last) add('group', `${label(trip.legs[last].to)} (${t('group', '群組')})`)
      add('route', label(leg.to))
      add('departure', `${label(leg.to)} (${t('start', '起點')})`)
      add('arrival', `${label(leg.to)} (${t('end', '終點')})`)
    })
  })
  return areas
}

export function satelliteLibrary(root, doc, t, refresh) {
  const areas = itineraryAreas(doc, t)
  const layers = Object.values(doc.maps.layers ?? {}).flat()
  const hints = [...layers.filter((layer) => layer.file.startsWith('sentinel-2/')), ...areas].map((item) => item.bounds)
  const heading = el('div', null, 'heading')
  heading.append(el('h3', t('Sentinel-2 library', 'Sentinel-2 影像庫')), button(t('Refresh', '重新整理'), () => { reload(); pollJobs() }, 'lookup'))
  const tasks = el('div')
  const message = el('p', '', 'hint')
  message.setAttribute('role', 'status')
  const list = el('div')
  const status = el('p', '', 'hint')
  root.append(heading, el('p', t('Local true-colour imagery. Select a route to check coverage or download a new crop.',
    '本機真彩色衛星影像。選擇路段來檢查涵蓋範圍或下載新影像。'), 'hint'))
  function choose(options, image) {
    const row = el('div', null, 'areaChoice')
    const title = image ? t(`Covers ${options.length} areas`, `可套用範圍（${options.length}）`) : t('Itinerary area', '行程範圍')
    const field = pick(title, options.map((area) => area.title), '0', () => {})
    row.append(field, button(image ? t('Review', '預覽套用') : t('Check coverage', '檢查涵蓋範圍'), () => {
      const { trip, index, scope } = options[field.lastChild.value]
      openSatellite(doc, trip, index, t, refresh, { scope, file: image?.file })
    }, image ? 'lookup' : 'primary'))
    return row
  }
  if (areas.length) root.append(choose(areas))
  else root.append(el('p', t('Add a leg in Itinerary to download imagery.', '請在旅程新增路段後再下載影像。'), 'hint'))
  root.append(tasks, message, status, list)

  async function change(image, remove, force = true) {
    if (remove) {
      if (!confirm(t('Delete this local PNG and its metadata? Saved itineraries using it will need the file again.',
        '確定要刪除此本機 PNG 和影像資料嗎？其他使用此圖的已儲存行程將需要重新取得檔案。'))) return
    } else if (!confirmDownload(image, force, t)) return
    message.textContent = ''
    try {
      if (remove) {
        await post('/delete', { file: image.file })
        await reload()
      } else await startDownload(image, force)
    } catch (error) { message.textContent = jobError(error.message, t) }
  }

  function entry(image) {
    const { file, bounds, clouds, year, width, height, saved, bytes } = image
    const inUse = doc.maps.base === file || doc.maps.detail.file === file || layers.some((layer) => layer.file === file)
    const row = el('article', null, 'satelliteEntry')
    const view = el('a')
    view.href = '/' + file
    view.target = '_blank'
    view.rel = 'noreferrer'
    const thumb = el('img')
    thumb.loading = 'lazy'
    thumb.alt = t('Open full PNG', '開啟原圖 PNG')
    thumb.src = '/thumb/' + file
    view.append(thumb)
    const info = el('div')
    if (bounds) {
      const [west, south, east, north] = bounds
      info.append(el('strong', `${year} · ${t('Max cloud', '雲量上限')} ${clouds}%`),
        el('p', `${width} × ${height} px · ≈ ${Math.round(image.metres)} m/px`, 'hint'),
        el('p', `${t('Longitude', '經度')} ${west} – ${east}°`, 'hint'),
        el('p', `${t('Latitude', '緯度')} ${south} – ${north}°`, 'hint'))
    } else {
      info.append(el('strong', t('Unknown coverage', '範圍未知')),
        el('p', t('Open the original itinerary to identify this older image.', '請匯入原行程以比對這張舊版影像。'), 'hint'))
    }
    info.append(el('p', `${new Date(saved).toLocaleString(doc.language)} · ${(bytes / 1048576).toFixed(2)} MB`, 'hint'))
    row.append(view, info)
    const options = areas.filter(({ coverage }) => covers(bounds, coverage))
    if (options.length) row.append(choose(options, image))
    const tools = el('div', null, 'tools')
    const save = el('a', t('Save PNG', '另存 PNG'))
    save.download = file.split('/').at(-1)
    save.href = view.href
    tools.append(save)
    if (bounds) tools.append(button(t('Download again', '重新下載'), () => change(image, false), 'lookup'))
    if (inUse) tools.append(el('span', t('In use · remove layer before deleting', '使用中，請先移除圖層再刪除'), 'hint'))
    else tools.append(button(t('Delete', '刪除'), () => change(image, true), 'removeTrip'))
    row.append(tools)
    return row
  }

  let revision = 0
  async function reload() {
    const version = ++revision
    try {
      const images = await post('/library', { hints })
      if (version !== revision) return
      status.textContent = images.length
        ? t(`Saved locally: ${images.length}`, `本機已儲存 ${images.length} 張`)
        : t('No images saved yet. Choose a route above to get started.', '尚無本機影像。請從上方選擇路段開始下載。')
      list.replaceChildren(...images.map(entry))
    } catch { status.textContent = jobError('library', t) }
  }
  let lastDone
  const stop = watchJobs((jobs) => {
    const done = jobs.findLast((job) => job.phase === 'done')?.id ?? ''
    if (lastDone !== done) {
      if (lastDone !== undefined && done) message.textContent = t('Image ready. Review coverage before applying.', '影像已就緒。請先預覽涵蓋範圍再套用。')
      void reload()
    }
    lastDone = done
    tasks.replaceChildren()
    const latest = new Map(jobs.map((job) => [job.image.file, job]))
    for (const job of latest.values()) {
      if (job.phase === 'done') continue
      const item = el('div', null, 'satelliteTask')
      item.append(el('p', `${job.image.year} · ☁ ≤ ${job.image.clouds}% · ${job.image.bounds.join(', ')}`, 'hint'))
      if (active(job)) item.append(progress(job, t))
      else item.append(el('p', jobError(job.error, t)), button(t('Retry', '重試'), () => change(job.image, false, job.force), 'lookup'))
      tasks.append(item)
    }
  })
  void pollJobs()
  return stop
}

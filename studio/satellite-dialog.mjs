import { placeName } from '../src/languages.mjs'
import { button, el, grid, pick } from './controls.mjs'
import { cameraGroups } from '../src/plan.mjs'
import { compatible, cropSize, matchingImages, sameCrop, satelliteTarget, setSatellite } from './satellite.mjs'
import { active, confirmDownload, jobError, pollJobs, post, progress, startDownload, watchJobs } from './satellite-jobs.mjs'

export function openSatellite(doc, trip, index, t, refresh, initial = {}) {
  const leg = trip.legs[index]
  const from = index ? trip.legs[index - 1].to : trip.from
  const { first, last } = cameraGroups(trip)[index]
  const grouped = first !== last
  const title = el('p')
  const label = (start, end) => `${placeName(doc, start)} → ${placeName(doc, end)}`
  const dialog = el('dialog', null, 'satelliteDialog')
  const year = new Date().getUTCFullYear()
  const years = Array.from({ length: year - 2016 }, (_, i) => String(year - i))
  const area = pick(t('Coverage'), {
    ...(grouped ? { group: t('Camera group · {} legs', last - first + 1) } : {}),
    route: t('Whole leg'),
    departure: t('Start · 20 km'),
    arrival: t('End · 20 km'),
  }, initial.scope ?? (grouped ? 'group' : leg.mode === 'flight' ? 'arrival' : 'route'), update)
  const date = pick(t('Year'), Object.fromEntries(years.map((y) => [y, y])),
    String(Math.min(year, Math.max(2017, doc.year))), update)
  const cloud = pick(t('Max cloud'), { 5: '5%', 20: '20%', 50: '50%', 100: '100%' }, '20', update)
  const settings = grid(area, date, cloud)
  const dimensions = el('p', '', 'hint')
  const status = el('p', '', 'hint')
  status.setAttribute('role', 'status')
  const preview = el('div')
  const actions = el('div', null, 'tools')
  const load = button(t('Download imagery'), download, 'primary')
  const matches = el('div')
  const transfer = el('div')
  const note = el('p', '', 'hint')
  let targets, input, jobId, force, loading = false
  let revision = 0
  const currentLayer = () => {
    const key = targets[0].layer
    if (key && targets.every((item) => item.layer === key)) {
      const layer = doc.maps.layers[key][0]
      if (/^sentinel-2\/[a-f0-9]{64}\.png$/.test(layer.file)) return layer
    }
  }
  const remove = button('', () => apply(null), 'removeTrip')
  async function update(preferred) {
    const version = ++revision
    load.disabled = true
    input = null
    matches.replaceChildren()
    status.textContent = note.textContent = ''
    preview.replaceChildren()
    const scope = area.lastChild.value
    const group = scope === 'group'
    title.textContent = group ? label(first ? trip.legs[first - 1].to : trip.from, trip.legs[last].to) : label(from, leg.to)
    targets = group ? trip.legs.slice(first, last + 1) : [leg]
    remove.textContent = group ? t('Remove group imagery') : t('Remove layer')
    remove.hidden = !targets.some((item) => item.layer)
    const current = currentLayer()
    let target
    try {
      target = satelliteTarget(doc, trip, index, scope)
      const { bounds } = target
      const { width, height, metres } = cropSize(bounds)
      dimensions.textContent = `${width} × ${height} px · ≈ ${Math.round(metres)} m/px · PNG · ${bounds.join(', ')}`
      input = { bounds, year: Number(date.lastChild.value), clouds: Number(cloud.lastChild.value) }
    } catch {
      dimensions.textContent = t('Check the route or choose a smaller area away from the date line.')
      if (current) showImage(current, true)
      return
    }
    status.textContent = t('Checking local images…')
    try {
      const hints = [input.bounds]
      if (current) hints.push(current.bounds)
      const images = await post('/library', { hints })
      if (version !== revision || !dialog.open) return
      const available = matchingImages(images, { ...target, ...input })
      const exact = available.some((item) => sameCrop(item, input))
      force = available.some((item) => compatible(item, input))
      load.classList.toggle('primary', !available.length)
      load.textContent = exact ? t('Download again') : available.length
        ? t('Download new crop') : t('Download imagery')
      if (!loading) status.textContent = ''
      if (available.length) {
        const labels = available.map((item) => `${item.year} · ☁ ≤ ${item.clouds}% · ${Math.round(item.metres)} m/px${item.file === current?.file ? t(' · In use') : ''}`)
        const select = (key) => {
          const item = available[key]
          showImage(item, item.file === current?.file)
          note.textContent = `${item.width} × ${item.height} px · ${item.bounds.join(', ')}` + (!compatible(item, input)
            ? t(' · Different year or cloud limit') : '')
        }
        const selected = Math.max(0, available.findIndex((item) => item.file === preferred))
        matches.append(pick(t('Local coverage ({}) · no quota needed', available.length), labels, String(selected), select))
        select(selected)
      } else if (current) {
        note.textContent = t('Current layer · does not cover this selection or lacks metadata.')
        showImage(current, true)
      }
      load.disabled = loading
    } catch {
      if (version !== revision) return
      status.textContent = jobError('library', t)
      if (current) showImage(current, true)
    }
  }
  function apply(layer) {
    if (targets.length > 1 && targets.some((item) => item.layer)) {
      if (!confirm(t('Change imagery for every leg in this group?'))) return
    }
    for (const target of targets) setSatellite(doc, target, layer)
    dialog.close()
    refresh()
  }
  function showImage(layer, current) {
    const image = el('img')
    image.alt = t('Sentinel-2 true colour')
    const save = el('a', t('Save PNG'))
    save.download = layer.file.split('/').at(-1)
    save.href = image.src = '/' + layer.file
    const bar = el('div', null, 'tools')
    bar.append(save)
    if (!current) {
      const caption = targets.length > 1 ? t('Apply to group')
        : leg.layer ? t('Replace layer') : t('Apply to leg')
      const use = button(caption, () => apply(layer), 'primary')
      use.disabled = true
      image.onload = () => { use.disabled = false }
      bar.append(use)
    }
    image.onerror = () => {
      if (preview.contains(image)) preview.replaceChildren(el('p', t('Local image missing. Download again.')))
    }
    preview.replaceChildren(image, bar)
  }
  function lock(value) {
    loading = value
    settings.inert = matches.inert = load.disabled = value
    if (!value) transfer.replaceChildren()
  }
  async function download() {
    if (!confirmDownload(input, force, t)) return
    lock(true)
    try {
      jobId = await startDownload(input, force)
    } catch (error) {
      lock(false)
      status.textContent = jobError(error.message, t)
    }
  }
  function jobsChanged(jobs) {
    if (!input || (!jobId && loading)) return
    const job = jobId ? jobs.find((item) => item.id === jobId) : jobs.find((item) =>
      active(item) && sameCrop(item.image, input))
    if (!job && !jobId) return
    if (job && active(job)) {
      jobId = job.id
      lock(true)
      transfer.replaceChildren(progress(job, t))
      status.textContent = t('You can close this window. Follow the download in Sentinel-2.')
      return
    }
    jobId = null
    lock(false)
    if (job?.result) void update(job.result.file)
    else {
      status.textContent = jobError(job?.error, t)
      if (job?.error === 'setup') help.open = true
    }
  }
  const help = el('details')
  const link = el('a', t('Create a Copernicus OAuth client'))
  link.href = 'https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Overview/Authentication.html'
  link.target = '_blank'
  link.rel = 'noreferrer'
  help.append(el('summary', t('First download: connect Copernicus')), link,
    el('p', t('In the project root, put the following in .env.sentinel and restart Studio. Never share this file.'), 'hint'),
    el('pre', 'CDSE_CLIENT_ID=…\nCDSE_CLIENT_SECRET=…'))
  actions.append(remove, button(t('Close'), () => dialog.close()), load)
  dialog.append(el('h2', 'Sentinel-2 L2A'), title,
    el('p', t('True colour · up to 10 m/px. Larger areas use a coarser scale. Cloud estimates apply to whole scenes.'), 'hint'),
    settings, dimensions, matches, note, preview, transfer, status, help, actions)
  document.body.append(dialog)
  dialog.showModal()
  void update(initial.file)
  const stop = watchJobs(jobsChanged)
  void pollJobs()
  dialog.onclose = () => { stop(); dialog.remove() }
}

import { interfaceLocale, interfaces, translate, relabel } from './messages.mjs'
import { compile, formats, previewFps } from '/src/plan.mjs'
import { languages, placeName } from '/src/languages.mjs'
import { active, pollJobs, progress, watchJobs } from './satellite-jobs.mjs'
import { satelliteLibrary } from './satellite-library.mjs'
import { edit } from './editor.mjs'
import { options, button, el } from './controls.mjs'
import { history, recent, remember, forget } from './history.mjs'
import { toStudio, flagNames, restore } from './model.mjs'

const $ = (id) => document.getElementById(id)
const preference = 'arctoreel:interface'
let locale = interfaceLocale(navigator.language)
try { locale = interfaceLocale(localStorage.getItem(preference) || locale) } catch { /* use browser language */ }
const t = (key, value) => translate(locale, key, value)
options($('uiLanguage'), interfaces, locale)
$('uiLanguage').onchange = () => {
  const old = locale
  locale = $('uiLanguage').value
  try { localStorage.setItem(preference, locale) } catch { /* session only */ }
  // Translate existing status labels without changing the film or restarting playback.
  for (const item of document.querySelectorAll('#caption, #status, #saved, #stage span, #results a')) {
    item.textContent = relabel(item.textContent, old, locale)
  }
  draw()
}
let doc
let view = {}
let tab = 'places'
let flags = []
let busy = false
let valid = false
let dirty = false
let exampleFilm = false
let closePanel
let downloads = []

function showDownloads() {
  const line = $('downloads')
  line.replaceChildren()
  if (!downloads.length || tab === 'sentinel') return
  const caption = `Sentinel-2 (${downloads.length})`
  line.append(button(caption, () => { tab = 'sentinel'; draw() }, 'lookup'), progress(downloads[0], t))
}
watchJobs((jobs) => {
  downloads = jobs.filter(active)
  showDownloads()
})
void pollJobs()

function display(url, caption, ratio = '9:16', fps = 30) {
  $('caption').textContent = caption
  $('format').textContent = `${ratio} / ${fps} fps`
  const media = el('video')
  media.controls = true
  media.playsInline = true
  media.muted = true
  media.autoplay = !url.startsWith('/docs/')
  media.src = url
  $('stage').classList.toggle('landscape', ratio === '16:9')
  $('stage').replaceChildren(media)
}

function initialPreview(sample) {
  if (sample && ['en', 'zh-TW'].includes(doc.language)) {
    const suffix = doc.language === 'zh-TW' ? '.zh-TW' : ''
    display(`/docs/${sample}-preview${suffix}.mp4`, t('Example film'), '9:16', sample === 'world' ? previewFps : 30)
    return
  }
  $('stage').classList.toggle('landscape', doc.aspectRatio === '16:9')
  $('stage').replaceChildren(el('span', t('Preview the video to see your route')))
  $('caption').textContent = t('Video preview')
}

let background = false
let timer, pending = false, revision = 0
function autoFrame() {
  clearTimeout(timer)
  pending = false
  if ($('scope').value !== 'still' || !$('live').checked || !valid) return
  timer = setTimeout(() => {
    if (busy) pending = true
    else run('preview')
  }, 550)
}
function clock() {
  $('clock').textContent = `${(Number($('frame').value) / previewFps).toFixed(2)} s`
}
$('frame').oninput = () => { clock(); autoFrame() }
$('scope').onchange = () => { actions(); autoFrame() }
$('live').onchange = autoFrame
function ranges(plan) {
  const choices = { all: t('Full film'), still: t('Still frame') }
  for (const [i, trip] of plan.trips.entries()) {
    choices[`trip:${i}`] = `${i + 1} · ${trip.title}`
    for (const leg of trip.list) {
      choices[`leg:${leg.id}`] = `${i + 1}.${leg.index + 1}  ${placeName(doc, leg.a)} → ${placeName(doc, leg.b)}`
    }
  }
  options($('scope'), choices, $('scope').value)
  $('frame').max = Math.round(plan.totalFrames / plan.fps * previewFps) - 1
  clock()
}
function actions() {
  const still = $('scope').value === 'still'
  $('scrub').hidden = !still
  $('scope').disabled = !valid || busy
  $('preview').textContent = still ? t('Preview frame') : t('▷ Preview video')
  $('render').disabled = $('preview').disabled = busy || !valid
  document.querySelectorAll('.seek').forEach((control) => { control.disabled = busy || !valid })
  historyControls()
  $('save').textContent = valid ? t('Save JSON') : t('Save draft')
  $('render').textContent = busy ? t('Working…') :
    t('Render video')
}

function validate() {
  const [width, height] = formats[doc.aspectRatio]
  $('resolution').textContent = `MP4 · ${width} × ${height} · ${doc.fps} fps`
  if (!$('stage').querySelector('video')) $('format').textContent = `${doc.aspectRatio} / ${previewFps} fps`
  try {
    if (Object.keys(doc.places).length < 2) throw Error(t('Add at least two places.'))
    if (doc.trips.some((trip) => !trip.from)) throw Error(t('Choose a starting point for each trip.'))
    if (!doc.trips.length || doc.trips.some((trip) => !trip.legs.length)) {
      throw Error(t('Add a trip and a destination.'))
    }
    const plan = compile(doc)
    ranges(plan)
    document.querySelector('.timeline')?.update(plan)
    valid = true
    $('problem').textContent = ''
    $('summary').textContent = [
      `${doc.trips.length} ${t(doc.trips.length === 1 ? 'trip' : 'trips')}`,
      `${plan.visited.size} ${t(plan.visited.size === 1 ? 'place' : 'places')}`,
      `${Math.round(plan.total).toLocaleString(locale)} km`,
      `${(plan.totalFrames / plan.fps).toFixed(1)} ${t('seconds')}`,
    ].join('   /   ')
  } catch (error) {
    valid = false
    document.querySelector('.timeline')?.update(null)
    $('summary').textContent = t('Check the itinerary')
    $('problem').textContent = error.message.includes('station pins')
      ? t('Route endpoints changed. Check the coordinates or use a straight line in Details. ') + error.message
      : error.message
  }
  actions()
}

const edits = history()
let project, entries = [], saveTimer, unsaved = false
function historyControls() {
  const locked = busy && !background
  $('undo').disabled = locked || !edits.available(-1)
  $('redo').disabled = locked || !edits.available(1)
  $('recent').disabled = locked || !entries.length
  options($('recent'), {
    '': t('Recent drafts…'),
    ...Object.fromEntries(entries.map((item) => [item.id, `${item.title} · ${new Date(item.time).toLocaleString(locale)}`])),
    clear: t('Clear local drafts'),
  }, '')
}
function flush() {
  clearTimeout(saveTimer)
  if (!unsaved) return
  try {
    const title = doc.trips[0]?.title
    const name = typeof title === 'string' ? title : title?.[doc.language] ?? title?.en ?? ''
    entries = remember(localStorage, project, `${doc.year} ${name}`, edits.current())
    $('saved').textContent = t('Saved locally ') + new Date().toLocaleTimeString(locale)
    unsaved = false
    historyControls()
  } catch { $('saved').textContent = t('Draft not saved. Download JSON.') }
}
function schedule() {
  unsaved = true
  clearTimeout(saveTimer)
  $('saved').textContent = t('Saving…')
  saveTimer = setTimeout(flush, 350)
  historyControls()
}
window.addEventListener('pagehide', flush)
document.addEventListener('visibilitychange', () => { if (document.hidden) flush() })
function step(direction) {
  if (!edits.available(direction) || (busy && !background)) return
  doc = edits.move(direction)
  changed()
  draw()
}
$('undo').onclick = () => step(-1)
$('redo').onclick = () => step(1)
document.addEventListener('keydown', (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || document.querySelector('dialog[open]')) return
  const key = event.key.toLowerCase()
  if (!['z', 'y'].includes(key)) return
  event.preventDefault()
  step(key === 'y' || event.shiftKey ? 1 : -1)
})
function resume(item) {
  const data = restore(item.state)
  load(data, false, item.id)
  $('saved').textContent = t('Draft restored')
}
$('recent').onchange = () => {
  const id = $('recent').value
  $('recent').value = ''
  if (id === 'clear') {
    if (!confirm(t('Delete all drafts from this browser?'))) return
    forget(localStorage)
    clearTimeout(saveTimer)
    unsaved = false
    entries = []
    $('saved').textContent = ''
    historyControls()
  } else if (id && canReplace()) {
    flush()
    const item = entries.find((item) => item.id === id)
    if (item) resume(item)
  }
}
function changed(field) {
  exampleFilm = false
  edits.record(doc, field)
  schedule()
  revision++
  dirty = true
  $('caption').textContent = t('Previous preview · refresh to update')
  validate()
  autoFrame()
}

function seek(index) {
  if (!valid || busy) return
  const leg = compile({ ...doc, draft: true }).legs[index]
  if (!leg) return
  $('scope').value = 'still'
  $('frame').value = leg.start + Math.floor(leg.move / 2)
  clock()
  actions()
  run('preview')
  if (window.innerWidth <= 815) $('stage').scrollIntoView({ block:'center' })
}

function draw() {
  document.documentElement.lang = locale
  document.querySelectorAll('[data-label]').forEach((item) => item.setAttribute('aria-label', t(item.dataset.label)))
  document.querySelectorAll('[data-message]').forEach((item) => {
    item.textContent = t(item.dataset.message)
  })
  options($('template'), {
    '': t('Load example…'),
    world: t('5 trips from Singapore · 60 s'),
    demo: t('Korea & Kyushu · 20 s'),
    'round-trip': t('Two flights'),
  }, '')
  $('tabs').replaceChildren()
  for (const [key, text] of Object.entries({
    places: t('1. Places'), trips: t('2. Itinerary'),
    film: t('3. Film settings'), map: t('Map'), sentinel: 'Sentinel-2', json: 'JSON',
  })) {
    const b = button(text, () => {
      if (key === 'json') {
        $('raw').value = JSON.stringify(doc, null, 2)
        $('parseError').textContent = ''
        $('source').showModal()
      } else {
        tab = key
        draw()
      }
    })
    b.setAttribute('aria-pressed', key === tab)
    $('tabs').append(b)
  }
  closePanel?.()
  closePanel = null
  showDownloads()
  if (tab === 'sentinel') {
    $('editor').replaceChildren()
    closePanel = satelliteLibrary($('editor'), doc, t, () => { changed(); draw() })
  } else {
    const countries = flagNames(flags, document.documentElement.lang)
    closePanel = edit(doc, tab, t, changed, draw, countries, (page) => {
      tab = page
      draw()
      $('tabs').scrollIntoView({ block: 'nearest' })
    }, seek, view)
  }
  options($('language'), languages, doc.language)
  $('uiLanguage').disabled = $('language').disabled = busy && !background
  $('language').onchange = () => {
    const sample = exampleFilm
    doc.language = $('language').value
    changed()
    exampleFilm = sample
    if (sample || !$('stage').querySelector('video')) initialPreview(sample)
    draw()
  }
  $('downloads').inert = $('editor').inert = $('tabs').inert = busy && !background
  $('import').disabled = $('template').disabled = busy && !background
  validate()
}

function load(data, example = false, restoredId) {
  const selected = doc?.language
  const next = restoredId ? data : toStudio(data)
  flush()
  unsaved = false
  $('saved').textContent = ''
  doc = next
  view = {}
  project = restoredId ?? crypto.randomUUID()
  revision++
  $('scope').value = 'all'
  autoFrame()
  if (example && selected) doc.language = selected
  edits.reset(doc)
  if (!example && !restoredId) schedule()
  tab = 'places'
  dirty = !example
  $('results').replaceChildren()
  $('status').textContent = ''
  exampleFilm = example === 'demo' || example === 'world' ? example : null
  initialPreview(exampleFilm)
  draw()
}

async function request(url, init) {
  const response = await fetch(url, init)
  const data = await response.json()
  if (!response.ok) throw Error(data.error)
  return data
}

function canReplace() {
  return !dirty || confirm(t('Replace the current itinerary?'))
}
$('template').onchange = async (event) => {
  const name = event.target.value
  event.target.value = ''
  if (name && canReplace()) {
    try { load(await request(`/examples/${name}.json`), name) }
    catch (error) { $('status').textContent = error.message }
  }
}
$('import').onclick = () => $('file').click()
$('file').onchange = async (event) => {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file || !canReplace()) return
  try {
    const input = JSON.parse(await file.text())
    if (input.studioDraft === 1) {
      const draft = restore(input.state)
      // Only accept editable draft shapes; compilation may still fail.
      if (!Object.hasOwn(formats, draft.aspectRatio) || !Object.hasOwn(languages, draft.language) || !draft.places || !draft.maps) throw Error('Invalid draft')
      load(draft, false, crypto.randomUUID())
      schedule()
    } else load(input)
  }
  catch (error) { $('status').textContent = error.message }
}
$('save').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(valid ? doc : { studioDraft: 1, state: edits.current() }, null, 2)], { type: 'application/json' }))
  const a = el('a')
  a.href = url
  a.download = `${valid ? 'itinerary' : 'draft'}-${doc.year}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  dirty = false
}
$('cancel').onclick = () => $('source').close()
$('apply').onclick = () => {
  try {
    doc = toStudio(JSON.parse($('raw').value))
    changed()
    draw()
    $('source').close()
  } catch (error) { $('parseError').textContent = error.message }
}

function result(item, preview) {
  const { aspectRatio, fps } = doc
  exampleFilm = false
  const download = el('a', '↓ MP4')
  download.download = item.url.split('/').at(-1)
  download.href = item.url
  const credits = el('a', t('Credits'))
  credits.href = item.credits
  credits.download = 'credits.txt'
  const view = () => display(item.url, languages[item.language], aspectRatio, preview ? previewFps : fps)
  const row = el('div', null, 'result')
  row.append(button('▷  ' + languages[item.language], view), download, credits)
  $('results').append(row)
  view()
}

async function run(action) {
  if (!valid || busy) return
  clearTimeout(timer)
  pending = false
  const scope = $('scope').value
  const selection = action !== 'preview' ? undefined : scope === 'still' ? `frame:${$('frame').value}` : scope
  const still = selection?.startsWith('frame:')
  const version = revision
  background = still
  busy = true
  const preview = action === 'preview'
  $('status').textContent = t('Preparing…')
  $('progress').hidden = false
  $('progress').removeAttribute('value')
  if (still) actions()
  else draw()
  try {
    let job = await request('/api/jobs', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: doc, action, selection }),
    })
    $('results').replaceChildren()
    while (true) {
      if (job.error) throw Error(job.error)
      if (job.phase === 'done') break
      const phase = job.phase === 'verify' ? t('Verifying') : preview ? t('Previewing') : t('Rendering')
      $('status').textContent = `${phase} · ${languages[job.language]}`
      $('progress').value = job.frame / job.total
      await new Promise((resolve) => setTimeout(resolve, 700))
      job = await request(`/api/jobs/${job.id}`)
    }
    if (still) {
      $('status').textContent = ''
      if (version !== revision || selection !== `frame:${$('frame').value}`) return
      const image = el('img')
      image.src = job.result.url
      image.alt = $('caption').textContent = t('Still frame') + ` · ${$('clock').textContent}`
      $('format').textContent = doc.aspectRatio
      $('stage').classList.toggle('landscape', doc.aspectRatio === '16:9')
      $('stage').replaceChildren(image)
      exampleFilm = false
      return
    }
    result(job.result, preview)
    if (preview) $('caption').textContent = $('scope').selectedOptions[0].text
    const previewStatus = job.cached
      ? t('Preview · reused verified video')
      : t('Preview · reduced resolution')
    $('status').textContent = preview ? previewStatus : t('Verified · saved in out/')
  } catch (error) {
    $('status').textContent = error.message
    return
  } finally {
    busy = background = false
    $('progress').hidden = true
    if (still) {
      actions()
      if (pending) autoFrame()
    } else draw()
  }
}
$('preview').onclick = () => run('preview')
$('render').onclick = () => run('render')
try {
  flags = (await request('/flags.json')).filter(({ code }) => /^[a-z]{2}$/.test(code))
  try { entries = recent(localStorage) } catch { entries = [] }
  if (entries.length && confirm(t('Restore last local draft?') + ` ${entries[0].title}`)) resume(entries[0])
  else load(await request('/examples/demo.json'), 'demo')
}
catch (error) { $('problem').textContent = error.message }

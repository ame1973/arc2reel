import { compile, formats, previewFps } from '/src/plan.mjs'
import { languages } from '/src/languages.mjs'
import { active, pollJobs, progress, watchJobs } from './satellite-jobs.mjs'
import { satelliteLibrary } from './satellite-library.mjs'
import { edit } from './editor.mjs'
import { options, button, el } from './controls.mjs'
import { toStudio, flagNames } from './model.mjs'

const $ = (id) => document.getElementById(id)
let chinese = false
const t = (english, zh) => chinese ? zh : english
let doc
let tab = 'places'
let flags = []
let busy = false
let valid = false
let dirty = false
let exampleFilm = false
let closeLibrary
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
    display(`/docs/${sample}-preview${suffix}.mp4`, t('Example film', '範例影片'), '9:16', sample === 'world' ? previewFps : 30)
    return
  }
  $('stage').classList.toggle('landscape', doc.aspectRatio === '16:9')
  $('stage').replaceChildren(el('span', t('Preview the video to see your route', '按預覽影片以查看行程')))
  $('caption').textContent = t('Video preview', '影片預覽')
}

function actions() {
  $('render').disabled = $('preview').disabled = busy || !valid
  $('save').disabled = !valid
  $('render').textContent = busy ? t('Working…', '處理中…') :
    t('Render video', '生成影片')
}

function validate() {
  const [width, height] = formats[doc.aspectRatio]
  $('resolution').textContent = `MP4 · ${width} × ${height} · ${doc.fps} fps`
  if (!$('stage').querySelector('video')) $('format').textContent = `${doc.aspectRatio} / ${previewFps} fps`
  try {
    if (Object.keys(doc.places).length < 2) throw Error(t('Add at least two places.', '請先新增至少兩個地點。'))
    if (doc.trips.some((trip) => !trip.from)) throw Error(t('Choose a starting point for each trip.', '請為每趟旅程選擇出發地。'))
    if (!doc.trips.length || doc.trips.some((trip) => !trip.legs.length)) {
      throw Error(t('Add a trip and a destination.', '請新增旅程並加入目的地。'))
    }
    const plan = compile(doc)
    valid = true
    $('problem').textContent = ''
    $('summary').textContent = [
      `${doc.trips.length} ${t(doc.trips.length === 1 ? 'trip' : 'trips', '趟')}`,
      `${plan.visited.size} ${t(plan.visited.size === 1 ? 'place' : 'places', '個地點')}`,
      `${Math.round(plan.total).toLocaleString()} km`,
      `${(plan.totalFrames / plan.fps).toFixed(1)} ${t('seconds', '秒')}`,
    ].join('   /   ')
  } catch (error) {
    valid = false
    $('summary').textContent = t('Check the itinerary', '請檢查行程設定')
    $('problem').textContent = error.message.includes('station pins')
      ? t('Route endpoints changed. Check the coordinates or use a straight line in Details. ', '路段端點已改變。請在細節中更新座標或改用直線示意。') + error.message
      : error.message
  }
  actions()
}

function changed() {
  dirty = true
  $('caption').textContent = t('Previous preview · refresh to update', '行程已修改，請重新預覽')
  validate()
}

function draw() {
  chinese = doc.language.startsWith('zh')
  document.documentElement.lang = chinese ? 'zh-TW' : 'en'
  document.querySelectorAll('[data-en]').forEach((item) => {
    item.textContent = t(item.dataset.en, item.dataset.zh)
  })
  options($('template'), {
    '': t('Load example…', '載入範例…'),
    world: t('5 trips from Singapore · 60 s', '新加坡出發的五趟旅行 · 60 秒'),
    demo: t('Korea & Kyushu · 20 s', '韓國與九州 · 20 秒'),
    'round-trip': t('Two flights', '搭機往返'),
  }, '')
  $('tabs').replaceChildren()
  for (const [key, text] of Object.entries({
    places: t('1. Places', '1. 地點'), trips: t('2. Itinerary', '2. 旅程'),
    film: t('3. Film settings', '3. 影片設定'), sentinel: 'Sentinel-2', json: 'JSON',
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
  closeLibrary?.()
  closeLibrary = null
  showDownloads()
  if (tab === 'sentinel') {
    $('editor').replaceChildren()
    closeLibrary = satelliteLibrary($('editor'), doc, t, () => { changed(); draw() })
  } else {
    const countries = flagNames(flags, document.documentElement.lang)
    edit(doc, tab, t, changed, draw, countries, (page) => {
      tab = page
      draw()
      $('tabs').scrollIntoView({ block: 'nearest' })
    })
  }
  options($('language'), languages, doc.language)
  $('language').disabled = busy
  $('language').onchange = () => {
    doc.language = $('language').value
    chinese = doc.language.startsWith('zh')
    changed()
    if (exampleFilm || !$('stage').querySelector('video')) initialPreview(exampleFilm)
    draw()
  }
  $('downloads').inert = $('editor').inert = $('tabs').inert = busy
  $('import').disabled = $('template').disabled = busy
  validate()
}

function load(data, example = false) {
  const selected = doc?.language
  doc = toStudio(data)
  if (example && selected) doc.language = selected
  chinese = doc.language.startsWith('zh')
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
  return !dirty || confirm(t('Replace the current itinerary?', '要取代目前的行程嗎？'))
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
  try { load(JSON.parse(await file.text())) }
  catch (error) { $('status').textContent = error.message }
}
$('save').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }))
  const a = el('a')
  a.href = url
  a.download = `itinerary-${doc.year}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  dirty = false
}
$('cancel').onclick = () => $('source').close()
$('apply').onclick = () => {
  try {
    load(JSON.parse($('raw').value))
    $('source').close()
  } catch (error) { $('parseError').textContent = error.message }
}

function result(item, preview) {
  const { aspectRatio, fps } = doc
  exampleFilm = false
  const download = el('a', '↓ MP4')
  download.download = item.url.split('/').at(-1)
  download.href = item.url
  const credits = el('a', t('Credits', '署名'))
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
  busy = true
  const preview = action === 'preview'
  $('status').textContent = t('Preparing…', '準備中…')
  $('progress').hidden = false
  $('progress').removeAttribute('value')
  draw()
  try {
    let job = await request('/api/jobs', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: doc, action }),
    })
    $('results').replaceChildren()
    while (true) {
      if (job.error) throw Error(job.error)
      if (job.phase === 'done') break
      const phase = job.phase === 'verify' ? t('Verifying', '驗證中') : preview ? t('Previewing', '預覽中') : t('Rendering', '渲染中')
      $('status').textContent = `${phase} · ${languages[job.language]}`
      $('progress').value = job.frame / job.total
      await new Promise((resolve) => setTimeout(resolve, 700))
      job = await request(`/api/jobs/${job.id}`)
    }
    result(job.result, preview)
    const previewStatus = job.cached
      ? t('Preview · reused verified video', '預覽影片 · 已重用驗證過的影片')
      : t('Preview · reduced resolution', '預覽影片 · 低解析度')
    $('status').textContent = preview ? previewStatus : t('Verified · saved in out/', '驗證完成，已存入 out/')
  } catch (error) {
    $('status').textContent = error.message
  } finally {
    busy = false
    $('progress').hidden = true
    draw()
  }
}
$('preview').onclick = () => run('preview')
$('render').onclick = () => run('render')
try {
  flags = (await request('/flags.json')).filter(({ code }) => /^[a-z]{2}$/.test(code))
  load(await request('/examples/demo.json'), 'demo')
}
catch (error) { $('problem').textContent = error.message }

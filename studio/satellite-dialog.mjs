import { placeName } from '../src/languages.mjs'
import { button, el, grid, pick } from './controls.mjs'
import { endpoints } from './model.mjs'
import { cropBounds, cropSize, setSatellite } from './satellite.mjs'

export function openSatellite(doc, trip, index, t, refresh) {
  const leg = trip.legs[index]
  const from = index ? trip.legs[index - 1].to : trip.from
  const pins = endpoints(doc, trip, index)
  const dialog = el('dialog', null, 'satelliteDialog')
  const year = new Date().getUTCFullYear()
  const years = Array.from({ length: year - 2016 }, (_, i) => String(year - i))
  const area = pick(t('Coverage', '影像範圍'), {
    route: t('Whole leg', '整段路線'),
    departure: t('Start · 20 km', '起點周圍 20 公里'),
    arrival: t('End · 20 km', '終點周圍 20 公里'),
  }, leg.mode === 'flight' ? 'arrival' : 'route', update)
  const date = pick(t('Year', '年份'), Object.fromEntries(years.map((y) => [y, y])),
    String(Math.min(year, Math.max(2017, doc.year))), update)
  const cloud = pick(t('Max cloud', '雲量上限'), { 5: '5%', 20: '20%', 50: '50%', 100: '100%' }, '20', update)
  const settings = grid(area, date, cloud)
  const dimensions = el('p', '', 'hint')
  const status = el('p', '', 'hint')
  status.setAttribute('role', 'status')
  const preview = el('div')
  const actions = el('div', null, 'tools')
  const load = button(t('Download imagery', '下載影像'), download, 'primary')
  let bounds
  function update() {
    status.textContent = ''
    preview.replaceChildren()
    try {
      const scope = area.lastChild.value
      const points = scope === 'route' && leg.mode !== 'flight' ? leg.line?.coordinates : pins
      bounds = cropBounds(points, scope)
      const { width, height, metres } = cropSize(bounds)
      dimensions.textContent = `${width} × ${height} px · ≈ ${Math.round(metres)} m/px · PNG · ${bounds.join(', ')}`
      load.disabled = false
    } catch {
      dimensions.textContent = t('Check the route or choose a smaller area away from the date line.', '請檢查路線，或選擇較小且不跨越換日線的範圍。')
      load.disabled = true
    }
  }
  function apply(layer) {
    setSatellite(doc, leg, layer)
    dialog.close()
    refresh()
  }
  function showImage(layer, current) {
    const image = el('img')
    image.alt = t('Sentinel-2 true colour', 'Sentinel-2 真彩色影像')
    const save = el('a', t('Save PNG', '另存 PNG'))
    save.download = layer.file.split('/').at(-1)
    save.href = image.src = '/' + layer.file
    const bar = el('div', null, 'tools')
    bar.append(save)
    if (!current) {
      const use = button(leg.layer ? t('Replace layer', '取代圖層') : t('Apply to leg', '套用到路段'), () => apply(layer), 'primary')
      use.disabled = true
      image.onload = () => { use.disabled = false }
      bar.append(use)
    }
    image.onerror = () => {
      if (preview.contains(image)) preview.replaceChildren(el('p', t('Local image missing. Download again.', '找不到本機影像，請重新下載。')))
    }
    preview.replaceChildren(image, bar)
  }
  async function download() {
    const year = Number(date.lastChild.value), clouds = Number(cloud.lastChild.value)
    const message = t('Send these bounds and filters to Copernicus Data Space if not cached? This uses your processing quota.',
      '若本機沒有快取，是否將以下範圍及條件傳送至 Copernicus Data Space？此操作會使用帳戶處理額度。')
    if (!confirm(`${message}\n${bounds.join(', ')}\n${year} · ☁ ≤ ${clouds}%`)) return
    load.disabled = true
    settings.inert = true
    status.textContent = t('Fetching satellite imagery…', '正在取得衛星影像…')
    try {
      const response = await fetch('/api/sentinel', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bounds, year, clouds, consent: true }),
      })
      const data = await response.json()
      if (!response.ok) throw Error(data.error)
      if (!dialog.open) return
      status.textContent = data.cached ? t('From local cache', '已從本機快取載入') : t('Downloaded · check cloud cover before applying', '已下載，套用前請檢查雲量')
      showImage(data, false)
    } catch (error) {
      const messages = {
        setup: t('Set up Copernicus access below, then restart Studio.', '請依下方說明設定 Copernicus 憑證，然後重啟 Studio。'),
        auth: t('Check your Copernicus OAuth credentials and permissions.', '請檢查 Copernicus OAuth 憑證與權限。'),
        quota: t('Rate or quota limit reached. Try later.', '已達查詢或額度限制，請稍後再試。'),
        busy: t('Another image is downloading.', '另一張影像正在下載。'),
        empty: t('No data. Try a different year or allow more cloud.', '沒有可用影像，請改選年份或提高雲量上限。'),
      }
      status.textContent = messages[error.message] ?? t('Download failed. Try again later.', '下載失敗，請稍後再試。')
      if (error.message === 'setup') help.open = true
    } finally {
      settings.inert = false
      load.disabled = false
    }
  }
  const help = el('details')
  const link = el('a', t('Create a Copernicus OAuth client', '建立 Copernicus OAuth 用戶端'))
  link.href = 'https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Overview/Authentication.html'
  link.target = '_blank'
  link.rel = 'noreferrer'
  help.append(el('summary', t('First download: connect Copernicus', '首次下載：連接 Copernicus')), link,
    el('p', t('In the project root, put the following in .env.sentinel and restart Studio. Never share this file.', '在專案根目錄新增 .env.sentinel，填入以下兩項後重啟 Studio。請勿分享此檔案。'), 'hint'),
    el('pre', 'CDSE_CLIENT_ID=…\nCDSE_CLIENT_SECRET=…'))
  update()
  if (leg.layer) {
    const layer = doc.maps.layers[leg.layer][0]
    if (/^sentinel-2\/[a-f0-9]{64}\.png$/.test(layer.file)) showImage(layer, true)
    actions.append(button(t('Remove layer', '移除圖層'), () => apply(null), 'removeTrip'))
  }
  actions.append(button(t('Close', '關閉'), () => dialog.close()), load)
  dialog.append(el('h2', 'Sentinel-2 L2A'), el('p', `${placeName(doc, from)} → ${placeName(doc, leg.to)}`),
    el('p', t('True colour · up to 10 m/px. Larger areas use a coarser scale. Cloud estimates apply to whole scenes.',
      '真彩色影像，最高約 10 公尺／像素。範圍愈大，解析度愈低。雲量為整幅影像的估算。'), 'hint'),
    settings, dimensions, preview, status, help, actions)
  dialog.onclose = () => dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
}

import { el } from './controls.mjs'

export async function post(path, data) {
  const response = await fetch('/api/sentinel' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
  const result = await response.json()
  if (!response.ok) throw Error(result.error)
  return result
}

export function confirmDownload({ bounds, year, clouds }, force, t) {
  const message = force
    ? t('Download a fresh crop from Copernicus Data Space? This uses quota and replaces any identical crop in all itineraries.',
      '要從 Copernicus Data Space 重新下載嗎？將使用帳戶額度，並取代所有行程中相同範圍與設定的影像。')
    : t('Send these bounds and filters to Copernicus Data Space if not cached? This uses your processing quota.',
      '若無本機影像，是否將以下範圍及條件傳送至 Copernicus Data Space？此操作會使用帳戶處理額度。')
  return confirm(`${message}\n${bounds.join(', ')}\n${year} · ☁ ≤ ${clouds}%`)
}

export function jobError(code, t) {
  const messages = {
    setup: t('Set up Copernicus access and restart Studio.', '請設定 Copernicus 憑證，然後重啟 Studio。'),
    auth: t('Check your Copernicus OAuth credentials and permissions.', '請檢查 Copernicus OAuth 憑證與權限。'),
    quota: t('Rate or quota limit reached. Try later.', '已達查詢或額度限制，請稍後再試。'),
    busy: t('Studio is busy. Try again later.', 'Studio 忙碌中，請稍後再試。'),
    empty: t('No data. Try a different year or allow more cloud.', '沒有可用影像，請改選年份或提高雲量上限。'),
    library: t('Cannot access local imagery. Check file permissions.', '無法存取本機影像，請檢查檔案權限。'),
  }
  return messages[code] ?? t('Download failed. Try again later.', '下載失敗，請稍後再試。')
}

export function progress(job, t) {
  const phases = {
    queued: t('Queued', '排隊中'), checking: t('Checking local images', '比對本機影像中'),
    auth: t('Connecting', '連線中'), processing: t('Preparing imagery', '處理衛星影像中'),
    transfer: t('Downloading', '下載中'), verify: t('Checking PNG', '驗證 PNG 中'), saving: t('Saving', '儲存中'),
  }
  const row = el('div', null, 'satelliteProgress')
  const bar = el('progress')
  const name = phases[job.phase]
  bar.setAttribute('aria-label', `Sentinel-2 · ${name}`)
  let text = name
  if (job.total > 0) {
    bar.value = Math.min(job.bytes / job.total, 1)
    text += ` ${Math.floor(bar.value * 100)}%`
  } else if (job.bytes) text += ` ${(job.bytes / 1048576).toFixed(1)} MB`
  row.append(el('span', text), bar)
  return row
}

export const active = (job) => !['done', 'error'].includes(job.phase)
let jobs = []
let timer, version = 0
const listeners = new Set()
export function watchJobs(listener) {
  listeners.add(listener)
  listener(jobs)
  return () => listeners.delete(listener)
}

// Poll once at startup and while there is work, not once per dialog or image.
export async function pollJobs() {
  clearTimeout(timer)
  const current = ++version
  try {
    const response = await fetch('/api/sentinel/jobs')
    if (!response.ok) throw Error('jobs')
    const next = await response.json()
    if (current !== version) return
    jobs = next
  } catch {
    if (current === version) timer = setTimeout(pollJobs, 3000)
    return
  }
  if (jobs.some(active)) timer = setTimeout(pollJobs, 650)
  for (const listener of listeners) listener(jobs)
}

export async function startDownload({ bounds, year, clouds }, force) {
  const job = await post('', { bounds, year, clouds, force, background: true, consent: true })
  void pollJobs()
  return job.id
}

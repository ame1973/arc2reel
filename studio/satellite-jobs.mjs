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
    ? t('Download a fresh crop from Copernicus Data Space? This uses quota and replaces any identical crop in all itineraries.')
    : t('Send these bounds and filters to Copernicus Data Space if not cached? This uses your processing quota.')
  return confirm(`${message}\n${bounds.join(', ')}\n${year} · ☁ ≤ ${clouds}%`)
}

export function jobError(code, t) {
  const messages = {
    setup: t('Set up Copernicus access and restart Studio.'),
    auth: t('Check your Copernicus OAuth credentials and permissions.'),
    quota: t('Rate or quota limit reached. Try later.'),
    busy: t('Studio is busy. Try again later.'),
    empty: t('No data. Try a different year or allow more cloud.'),
    library: t('Cannot access local imagery. Check file permissions.'),
  }
  return messages[code] ?? t('Download failed. Try again later.')
}

export function progress(job, t) {
  const phases = {
    queued: t('Queued'), checking: t('Checking local images'),
    auth: t('Connecting'), processing: t('Preparing imagery'),
    transfer: t('Downloading'), verify: t('Checking PNG'), saving: t('Saving'),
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

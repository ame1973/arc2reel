import fs from 'node:fs'
import path from 'node:path'

// The preview cache and renderer must resolve the exact same source files.
export function mapFiles(config, source) {
  const local = path.resolve(path.dirname(source), 'maps')
  const maps = fs.existsSync(local) ? local : path.resolve('assets')
  const files = new Map()
  for (const name of [
    config.maps.base,
    config.maps.detail.file,
    ...Object.values(config.maps.layers ?? {}).flat().map((m) => m.file),
  ]) {
    if (!/^(?:[\w-]+\/)*[\w-]+\.(?:jpg|png|webp)$/.test(name))
      throw Error('Invalid texture name ' + name)
    const satellite = /^sentinel-2\/[a-f0-9]{64}\.png$/.test(name)
    const file = path.join(satellite ? 'private' : maps, name)
    if (satellite && !fs.existsSync(file)) {
      throw Error(`Missing ${name}. Download it again in Studio or remove the layer.`)
    }
    files.set(name, file)
  }
  return files
}

export function overlayFiles(config) {
  const files = new Map([['NotoSansTC.ttf', path.resolve('assets/NotoSansTC.ttf')]])
  for (const { flag } of Object.values(config.places)) {
    files.set(flag + '.svg', path.resolve('node_modules/flag-icons/flags/4x3', flag + '.svg'))
  }
  return files
}

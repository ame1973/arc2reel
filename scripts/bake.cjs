const sharp = require('sharp'),
  topo = require('topojson-client'),
  atlas = require('world-atlas/countries-50m.json')
sharp.cache(false)
sharp.concurrency(3)
const width = 16384,
  height = 8192
;(async () => {
  const lines = topo.mesh(
    atlas,
    atlas.objects.countries,
    (a, b) => a !== b,
  ).coordinates
  let path = '',
    splits = 0
  for (const line of lines) {
    let last = null
    for (const [lon, lat] of line) {
      const cut = last === null || Math.abs(lon - last) > 180
      if (cut && last !== null) splits++
      path +=
        (cut ? 'M' : 'L') +
        (((lon + 180) * width) / 360).toFixed(2) +
        ' ' +
        (((90 - lat) * height) / 180).toFixed(2)
      last = lon
    }
  }
  console.log('borders', lines.length, 'cuts', splits)
  const overlay = Buffer.from(
    `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><path d="${path}" stroke="white" fill="none" stroke-opacity=".20" stroke-width="1" stroke-linejoin="round"/></svg>`,
  )
  const raw = await sharp(process.argv[2] || 'october.jpg')
    .toColourspace('srgb')
    .resize(width, height, { fit: 'fill', kernel: 'lanczos3' })
    .removeAlpha()
    .raw()
    .toBuffer()
  for (let i = 0; i < raw.length; i += 3) {
    const gray =
      (raw[i] * 0.2126 + raw[i + 1] * 0.7152 + raw[i + 2] * 0.0722) * 0.12
    for (let j = i; j < i + 3; j++)
      raw[j] = Math.round(0.88 * (gray + raw[j] * 0.88))
  }
  console.log(
    await sharp(raw, { raw: { width, height, channels: 3 } })
      .composite([{ input: overlay }])
      .jpeg({ quality: 97, chromaSubsampling: '4:4:4' })
      .toFile(process.argv[3] || 'earth.jpg'),
  )
})()

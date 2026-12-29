// Shared by the CLI, the browser editor and the Remotion composition.
export const languages = {
  en: 'English',
  'zh-TW': '繁體中文',
  'zh-CN': '简体中文',
  ja: '日本語',
  es: 'Español',
  fr: 'Français',
}

export function isLanguage(code) {
  return typeof code === 'string' && Object.hasOwn(languages, code)
}

export function isLabel(value) {
  const text = (s) => typeof s === 'string' && s.trim().length > 0
  return text(value) || (
    value != null && typeof value === 'object' && !Array.isArray(value) &&
    text(value.en) && Object.entries(value).every(([code, s]) => isLanguage(code) && text(s))
  )
}

export function label(value, code) {
  if (typeof value === 'string' || value == null) return value
  return value[code ?? 'en'] ?? value.en
}

export function placeName(doc, key) {
  return label(doc.places[key].name, doc.language)
}

const chinese = (simplified) => ({
  modes: simplified
    ? { F: '飞机', T: '火车', C: '汽车', B: '渡轮', V: '自行车' }
    : { F: '飛機', T: '火車', C: '汽車', B: '渡輪', V: '自行車' },
  trip: (n) => `第 ${n} 趟`,
  trips: () => '趟',
  places: () => simplified ? '个地点' : '個地點',
  distance: simplified ? '已行公里' : '累計公里',
  cover: (year, n) => [`${year}，我出${simplified ? '发' : '發'}了 `, n, ' 趟'],
  subtitle: (place, n, places) => simplified
    ? `从${place}出发，走访 ${places} 个地点`
    : `從${place}出發，走訪 ${places} 個地點`,
  end: (year) => simplified ? `${year}，再出发` : `${year}，繼續看世界`,
})

const copy = {
  en: {
    modes: { F: 'Flight', T: 'Train', C: 'Car', B: 'Ferry', V: 'Bicycle' },
    trip: (n) => `Trip ${n}`,
    trips: (n) => n === 1 ? 'trip' : 'trips',
    places: (n) => n === 1 ? 'place' : 'places',
    distance: 'Distance so far',
    cover: (year) => ['My ', year, ' travels'],
    subtitle: (place, n) => `${n} ${copy.en.trips(n)} from ${place}`,
    end: (year) => `See you in ${year}`,
  },
  'zh-TW': chinese(false),
  'zh-CN': chinese(true),
  ja: {
    modes: { F: '飛行機', T: '列車', C: '車', B: 'フェリー', V: '自転車' },
    trip: (n) => `${n} 回目`,
    trips: () => '回',
    places: () => 'か所',
    distance: '総移動距離',
    cover: (year) => ['', year, ' 年の旅'],
    subtitle: (place, n) => `${place}から出発 · ${n} 回の旅`,
    end: (year) => `また ${year} 年に会いましょう`,
  },
  es: {
    modes: { F: 'Vuelo', T: 'Tren', C: 'Coche', B: 'Ferry', V: 'Bicicleta' },
    trip: (n) => `Viaje ${n}`,
    trips: (n) => n === 1 ? 'viaje' : 'viajes',
    places: (n) => n === 1 ? 'lugar' : 'lugares',
    distance: 'Distancia recorrida',
    cover: (year) => ['Mis viajes de ', year, ''],
    subtitle: (place, n) => `${n} ${copy.es.trips(n)} desde ${place}`,
    end: (year) => `Nos vemos en ${year}`,
  },
  fr: {
    modes: { F: 'Vol', T: 'Train', C: 'Voiture', B: 'Ferry', V: 'Vélo' },
    trip: (n) => `Voyage ${n}`,
    trips: (n) => n === 1 ? 'voyage' : 'voyages',
    places: (n) => n === 1 ? 'lieu' : 'lieux',
    distance: 'Distance parcourue',
    cover: (year) => ['Mes voyages en ', year, ''],
    subtitle: (place, n) => `${n} ${copy.fr.trips(n)} au départ de ${place}`,
    end: (year) => `À bientôt en ${year}`,
  },
}

export function captions(language) {
  return copy[language ?? 'en']
}

export function movieTitle(doc) {
  const { language, year, trips } = doc
  const first = trips[0].from
  if (trips.some((trip) => trip.from !== first)) return captions(language).cover(year, trips.length).join('')
  if (!language || language === 'en') return `My ${year} travels from ${placeName(doc, first)}`
  return captions(language).cover(year, trips.length).join('')
}

const recapLabels = {
  en: ['Around Earth', 'Longest trip', 'Most visited', 'Regions'],
  'zh-TW': ['環繞地球', '最長旅程', '最常到訪', '國家／地區'],
  'zh-CN': ['环绕地球', '最长旅程', '最常到访', '国家／地区'],
  ja: ['地球一周', '最長の旅', '最多訪問', '国・地域'],
  es: ['Vueltas al mundo', 'Viaje más largo', 'Más visitado', 'Regiones'],
  fr: ['Tours du monde', 'Plus long voyage', 'Plus visité', 'Régions'],
}
export function recapCopy(language = 'en') {
  const [laps, longest, favorite, regions] = recapLabels[language]
  return { laps, longest, favorite, regions }
}

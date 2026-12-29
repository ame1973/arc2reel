import React from 'react'
import { Img, staticFile } from 'remotion'
import {
  config,
  legs,
  theme,
  trips,
  palette,
  visited,
  total,
  counts,
} from './trips.mjs'
import { clamp } from './Globe'
import { recap } from './plan.mjs'
import { label, recapCopy, captions, placeName as localizedPlace } from './languages.mjs'
const { ink: base, ice, accent: gold } = theme
const regionNames = new Intl.DisplayNames([config.language ?? 'en'], { type: 'region' })
const copy = captions(config.language)
const placeName = (key) => localizedPlace(config, key)
const latin = ['en', 'es', 'fr'].includes(config.language ?? 'en')
export const format = (n) =>
  Number.isFinite(n) ? Math.round(n).toLocaleString(config.language ?? 'en-US') : '—'
const Flag = ({ id, w = 46 }) => (
  <Img
    src={staticFile(id + '.svg')}
    style={{
      width: w,
      height: w * 0.75,
      display: 'block',
      borderRadius: 5,
      boxShadow: '0 0 0 1.5px #ffffff44',
    }}
  />
)
export function Vehicle({ mode, color: c, x, y, angle, size }) {
  return (
    <g
      transform={`translate(${x} ${y}) rotate(${mode === 'F' || mode === 'C' ? angle : 0}) scale(${size / 100})`}
    >
      <g
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="white"
        style={{
          filter:
            'drop-shadow(0px 3px 5px #00101e) drop-shadow(0px 0px 5px ' +
            c +
            ')',
        }}
      >
        {mode === 'V' ? (
          <g fill="none" stroke="white" strokeWidth="6">
            <circle cx="-28" cy="12" r="18" />
            <circle cx="28" cy="12" r="18" />
            <path d="M-28 12L-13 -12H18L-3 12H-28M-3 12L-17 -24M28 12L14 -27H27" />
            <path d="M-25 -24H-10M-3 12L4 20" stroke={c} strokeWidth="7" />
            <circle cx="-3" cy="12" r="3" fill={base} strokeWidth="3" />
          </g>
        ) : mode === 'B' ? (
          <g>
            <path
              d="M-44 4H-35V-15H15L27 -4H45L29 19H-32Z"
              stroke={c}
              strokeWidth="4"
            />
            <path
              d="M-25 -15V-31H5L14 -15Z"
              fill="white"
              stroke={c}
              strokeWidth="4"
            />
            <path
              d="M-17 -23H1 M-25 -5H-17 M-6 -5H2 M-30 9H28"
              stroke={base}
              strokeWidth="5"
            />
            <path
              d="M-42 30Q-32 22 -21 30T0 30T21 30T42 30"
              fill="none"
              stroke="white"
              strokeWidth="5"
            />
          </g>
        ) : mode === 'F' ? (
          <g>
            <path
              d="M0 -48 Q6 -47 7 -36 L8 -15 L42 7 Q46 10 45 18 L8 8 L6 33 L18 42 L18 48 L0 44 L-18 48 L-18 42 L-6 33 L-8 8 L-45 18 Q-46 10 -42 7 L-8 -15 L-7 -36 Q-6 -47 0 -48Z"
              stroke={c}
              strokeWidth="3.7"
            />
            <path d="M-4 -32 Q0 -36 4 -32 L4 -28 Q0 -30 -4 -28Z" fill={base} />
          </g>
        ) : mode === 'T' ? (
          <g>
            <path
              d="M-18 28L-32 45 M18 28L32 45 M-26 40H26"
              fill="none"
              stroke={c}
              strokeWidth="7"
            />
            <rect
              x="-34"
              y="-44"
              width="68"
              height="76"
              rx="17"
              stroke={c}
              strokeWidth="4"
            />
            <rect x="-26" y="-26" width="52" height="30" rx="7" fill={base} />
            <path d="M0 -26V4" stroke="white" strokeWidth="4" />
            <path d="M-10 -35H10" stroke={base} strokeWidth="5" />
            <circle cx="-18" cy="18" r="6.4" fill={base} />
            <circle cx="18" cy="18" r="6.4" fill={base} />
          </g>
        ) : (
          <g>
            <path
              d="M-33 -6L-25 -20Q-22 -24 -28 -26L-36 -22Z M33 -6L25 -20Q22 -24 28 -26L36 -22Z"
              stroke={c}
              strokeWidth="3"
            />
            <rect
              x="-27"
              y="-46"
              width="54"
              height="92"
              rx="15"
              stroke={c}
              strokeWidth="4"
            />
            <path
              d="M-22 -17Q0 -26 22 -17L16 -2Q0 -7 -16 -2Z M-16 20Q0 23 16 20L21 31Q0 37 -21 31Z M-22 -10L-18 0V16L-22 23Z M22 -10L18 0V16L22 23Z"
              fill={base}
            />
            <path
              d="M-18 -37L-10 -39 M18 -37L10 -39 M-18 38L-11 40 M18 38L11 40"
              stroke={c}
              strokeWidth="4"
            />
          </g>
        )}
      </g>
    </g>
  )
}
export function labelPosition(name, x, y, route) {
  const width = placeName(name).length * (latin ? 31 : 49)
  const w = Math.min(948, Math.max(276, width + 164))
  const h = 104
  const choices = [
    [0, -1],
    [0, 1],
    [1, 0],
    [-1, 0],
    [1, -1],
    [-1, -1],
    [1, 1],
    [-1, 1],
  ]
  let best
  for (const [dx, dy] of choices) {
    const left = clamp(
      x - w / 2 + dx * (w / 2 + (dy === 0 ? 110 : 62)),
      66,
      1014 - w,
    )
    const top = clamp(
      y - h / 2 + dy * (h / 2 + (dx === 0 ? 104 : 60)),
      553,
      1294 - h,
    )
    const tx = clamp(x, left + 20, left + w - 20),
      ty = clamp(y, top + 16, top + h - 16)
    const d = Math.hypot(tx - x, ty - y)
    const edgex = clamp(x, left, left + w),
      edgey = clamp(y, top, top + h)
    if (Math.hypot(edgex - x, edgey - y) < 75) continue
    const gap = Math.min(
      ...route.map(([a, b]) =>
        Math.hypot(a - clamp(a, left, left + w), b - clamp(b, top, top + h)),
      ),
    )
    const score =
      Math.min(gap, 94) * 4 -
      Math.abs(d - 118) -
      (dx && dy ? 17 : 0) -
      (dx ? 4 : 0)
    if (!best || score > best.score)
      best = {
        score,
        left,
        top,
        w,
        h,
        tx,
        ty,
        ax: x + ((tx - x) * 28) / d,
        ay: y + ((ty - y) * 28) / d,
      }
  }
  return best
}
export function Sign({ name, x, y, c, opacity, route }) {
  const { flag } = config.places[name]
  const { left, top, w, h, tx, ty, ax, ay } = labelPosition(name, x, y, route)
  return (
    <div style={{ position: 'absolute', inset: 0, opacity }}>
      <svg width="1080" height="1920" style={{ position: 'absolute' }}>
        <path
          d={`M${ax} ${ay} L${tx} ${ty}`}
          stroke="#06122d"
          strokeWidth={7}
          opacity=".45"
        />
        <path d={`M${ax} ${ay} L${tx} ${ty}`} stroke={c} strokeWidth={3} />
      </svg>
      <div
        style={{
          position: 'absolute',
          left,
          top,
          width: w,
          height: h,
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 21,
          background: '#071528f7',
          border: '2px solid ' + c,
          borderRadius: 24,
          boxShadow: '0 8px 34px #00101f99',
        }}
      >
        <Flag id={flag} w={62} />
        <div style={{
          maxWidth: w - 120,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          fontSize: Math.min(49, Math.max(28, (w - 132) / (placeName(name).length * (latin ? 0.63 : 1)))),
          fontWeight: 820,
          lineHeight: 1.15,
        }}>
          {placeName(name)}
        </div>
      </div>
    </div>
  )
}
const row = { display: 'flex', alignItems: 'center' }
const panel = {
  position: 'absolute',
  left: 62,
  right: 62,
  borderRadius: 36,
  border: '1.5px solid #d8edff4a',
  background: 'linear-gradient(120deg,#091b33f5,#051025ee)',
  boxShadow: '0 12px 60px #020a1840',
}
const Center = ({ y, children, style }) => (
  <div
    style={{
      position: 'absolute',
      top: y,
      width: '100%',
      textAlign: 'center',
      ...style,
    }}
  >
    {children}
  </div>
)
export function Regions({ data }) {
  const regions = Object.keys(counts)
  if (regions.length > 3) {
    return (
      <div style={{ ...row, justifyContent: 'space-between', height: 66 }}>
        {regions.map((id) => (
          <div key={id} style={{ ...row, gap: 10, fontSize: 35, fontWeight: 750 }}>
            <Flag id={id} w={42} />
            <span style={{ fontSize: 26, color: ice }}>{id.toUpperCase()}</span>
            {data[id]}
          </div>
        ))}
      </div>
    )
  }
  return (
    <div
      style={{
        ...row,
        justifyContent: regions.length === 1 ? 'center' : 'space-between',
        height: 66,
      }}
    >
      {regions.map((id, i) => (
        <React.Fragment key={id}>
          {i !== 0 && (
            <div style={{ width: 1.5, height: 38, background: '#c0dfff45' }} />
          )}
          <div style={{ ...row, gap: 12, minWidth: 0 }}>
            <Flag id={id} />
            <span style={{ fontSize: 32, fontWeight: 580, overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {regionNames.of(id.toUpperCase())}
            </span>
            <span style={{ fontSize: 39, fontWeight: 800, marginLeft: 4 }}>
              {data[id]}
              <span
                style={{
                  fontSize: 25,
                  color: ice,
                  fontWeight: 520,
                  marginLeft: 7,
                }}
              >
                {copy.trips(data[id])}
              </span>
            </span>
          </div>
        </React.Fragment>
      ))}
    </div>
  )
}
export const Shade = ({ cover }) => (
  <div
    style={{
      position: 'absolute',
      inset: '0 -1200px',
      background: cover
        ? 'linear-gradient(180deg,#01081a33,transparent 33%,transparent 54%,#01091dd9 79%,#01081b 100%)'
        : 'linear-gradient(180deg,#010b20f5 0%,#010b20ed 12%,#031129bc 23%,#02112823 36%,#03132a16 60%,#011024ac 79%,#02091df5)',
    }}
  />
)
export function Head({ l, progress, themeOpacity }) {
  const c = l.color
  const from = placeName(l.a)
  const to = placeName(l.b)
  const letters = from.length + to.length
  const size = Math.min(82, 770 / (letters * (latin ? 0.63 : 1)))
  return (
    <div style={{ position: 'absolute', top: 220, left: 70, right: 70 }}>
      <div style={{ ...row, gap: 12 }}>
        {palette.map((p, i) => (
          <div
            key={i}
            style={{
              height: 7,
              borderRadius: 9,
              flex: 1,
              position: 'relative',
              background: i < l.i ? p : '#b8d8ff44',
            }}
          >
            {i === l.i && (
              <div
                style={{
                  width: Math.max(4, progress * 100) + '%',
                  height: '100%',
                  borderRadius: 9,
                  background: c,
                }}
              />
            )}
          </div>
        ))}
      </div>
      <div
        style={{
          ...row,
          marginTop: 26,
          justifyContent: 'space-between',
          fontSize: 32,
          fontWeight: 650,
        }}
      >
        <div style={{ ...row, gap: 18 }}>
          <span
            style={{
              padding: '5px 20px 8px',
              borderRadius: 15,
              color: base,
              background: c,
              fontSize: 31,
              fontWeight: 800,
            }}
          >
            {copy.trip(l.i + 1)}
          </span>
          <span
            style={{
              color: c,
              fontWeight: 640,
              maxWidth: 510,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              fontSize: 36,
              opacity: themeOpacity,
            }}
          >
            {l.title}
          </span>
        </div>
        <span
          style={{
            color: '#e4efff',
            fontSize: 30,
            whiteSpace: 'nowrap',
            letterSpacing: 1,
          }}
        >
          {l.dates}
        </span>
      </div>
      <div
        style={{
          ...row,
          gap: 36,
          fontSize: size,
          height: 100,
          fontWeight: 820,
          lineHeight: 1.21,
          marginTop: 24,
        }}
      >
        {from}
        <svg width="85" height="46">
          <path
            d="M3 23H78M58 3L79 23L58 43"
            fill="none"
            stroke={c}
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {to}
      </div>
      <div
        style={{
          color: ice,
          marginTop: 11,
          fontSize: 31,
          fontWeight: 500,
          letterSpacing: 1,
        }}
      >
        {`${copy.modes[l.mode]}  ·  ${format(l.d)} km`}
        {l.note && (
          <span
            style={{
              float: 'right',
              fontSize: 27,
              fontWeight: 680,
              letterSpacing: 0,
              color: c,
            }}
          >
            {l.note}
          </span>
        )}
      </div>
    </div>
  )
}
export function Foot({ l, km, arrived }) {
  return (
    <div
      style={{
        ...panel,
        top: 1331,
        height: 267,
        boxSizing: 'border-box',
        padding: '25px 41px 20px',
      }}
    >
      <div style={{ ...row, justifyContent: 'space-between', height: 110 }}>
        <div>
          <div style={{ fontSize: 34, fontWeight: 720 }}>
            {copy.distance}
          </div>
        </div>
        <div
          style={{
            ...row,
            alignItems: 'baseline',
            gap: 15,
            fontSize: 83,
            fontWeight: 820,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {format(km)}
          {Number.isFinite(km) && (
            <span style={{ fontSize: 37, color: l.color, fontWeight: 650 }}>
              km
            </span>
          )}
        </div>
      </div>
      <div style={{ height: 1, background: '#d7edff40', margin: '16px 0' }} />
      <Regions data={arrived ? l.arrived : l.counts} />
    </div>
  )
}
function Stripe() {
  return (
    <div style={{ ...row, justifyContent: 'center', gap: 10 }}>
      {palette.map((c, i) => (
        <div
          key={i}
          style={{ width: 46, height: 6, borderRadius: 6, background: c }}
        />
      ))}
    </div>
  )
}
const summary = recap(legs, trips, config.places)
const words = recapCopy(config.language)
const titleFit = (text, max) => text ? {
  fontSize: Math.max(28, Math.min(max, 934 / Array.from(text).length)),
  overflow: 'hidden', textOverflow: 'ellipsis', padding: '0 54px',
} : { fontSize: max }

function Highlights() {
  const { modes, flags, favorite, times, longest, km, laps } = summary
  const clip = { overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }
  return (
    <>
      <Center y={452} style={{ fontSize: 36, color: ice }}>
        {words.laps} × {laps.toLocaleString(config.language ?? 'en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </Center>
      <div style={{ ...panel, top: 1050, padding: '22px 34px', fontSize: 30 }}>
        <div style={{ ...row, gap: 17, marginBottom: 15 }}>
          <strong>{flags.length} {words.regions}</strong>
          {flags.slice(0, 10).map((id) => <Flag key={id} id={id} w={43} />)}
          {flags.length > 10 && `+${flags.length - 10}`}
        </div>
        {[[words.longest, longest, `${format(km)} km`],
          ...(times > 1 ? [[words.favorite, placeName(favorite), `× ${times}`]] : []),
        ].map(([key, text, value]) => (
          <div key={key} style={{ ...row, gap: 22, lineHeight: 1.5 }}>
            <span style={{ color: ice }}>{key}</span>
            <strong style={{ ...clip, flex: 1 }}>{text}</strong>
            <span style={{ color: gold }}>{value}</span>
          </div>
        ))}
        <div style={{ ...row, marginTop: 20, borderTop: '1px solid #ffffff55', paddingTop: 16 }}>
          {Object.entries(modes).map(([mode, info]) => (
            <div key={mode} style={{ flex: 1, textAlign: 'center', fontSize: 26 }}>
              <div>{copy.modes[mode]} × {info.count}</div>
              <div style={{ color: gold }}>{format(info.km)} km</div>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
export function Cover({ end }) {
  const opening = label(config.openingTitle, config.language)
  const closing = label(config.closingTitle, config.language)
  const departures = [...new Set(trips.map((trip) => trip.from))]
  const first = departures[0]
  const single = departures.length === 1
  const [before, highlight, after] = copy.cover(config.year, trips.length)
  if (!end)
    return (
      <>
        <Center y={273}>
          <Stripe />
        </Center>
        <Center
          y={320}
          style={{ ...titleFit(opening, config.language === 'fr' ? 80 : 93), fontWeight: 870, letterSpacing: -1 }}
        >
          {opening ?? <>{before}<span style={{ color: gold }}>{highlight}</span>{after}</>}
        </Center>
        <Center
          y={465}
          style={{
            fontSize: 36,
            color: ice,
            letterSpacing: 1.1,
            fontWeight: 500,
          }}
        >
          {single ? copy.subtitle(placeName(first), trips.length, visited.size)
            : `${trips.length} ${copy.trips(trips.length)} · ${visited.size} ${copy.places(visited.size)}`}
        </Center>
        <Center y={1433}>
          <div
            style={{
              ...row,
              justifyContent: 'center',
              gap: 22,
              fontWeight: 720,
              fontSize: 45,
            }}
          >
            {departures.slice(0, 4).map((id) => (
              <Flag key={id} id={config.places[id].flag} w={64} />
            ))}
            {single && placeName(first)}
            {departures.length > 4 && `+${departures.length - 4}`}
          </div>
        </Center>
        <Center
          y={1531}
          style={{
            fontSize: 27,
            color: ice,
            letterSpacing: 5,
            fontWeight: 500,
          }}
        >
          {trips[0].dates.split(' ')[0]}&ensp;—&ensp;
          {trips.at(-1).dates.split(' ').at(-1)}
        </Center>
      </>
    )
  return (
    <>
      <Center y={224} style={{ fontSize: 59, fontWeight: 760 }}>
        {trips.length} {copy.trips(trips.length)} <span style={{ color: gold }}>·</span>{' '}
        {visited.size} {copy.places(visited.size)}
      </Center>
      <Center
        y={305}
        style={{ fontSize: 111, fontWeight: 850, letterSpacing: -2 }}
      >
        {Number.isFinite(total) ? (
          <>
            {format(total)}{' '}
            <span style={{ fontSize: 51, color: gold, letterSpacing: 0 }}>
              km
            </span>
          </>
        ) : (
          <span style={{ fontSize: 80 }}>—</span>
        )}
      </Center>

      {config.detailedRecap ? <Highlights /> : (
        <div style={{ ...panel, top: 1280, padding: '21px 41px' }}>
          <Regions data={counts} />
        </div>
      )}
      <Center y={1425} style={{ fontWeight: 800, ...titleFit(closing, config.language === 'ja' ? 53 : 64) }}>
        {closing ?? copy.end(config.year + 1)}
      </Center>
      <Center
        y={1528}
        style={{
          fontSize: 33,
          fontWeight: 500,
          color: ice,
          letterSpacing: 1.3,
        }}
      >
        {single ? `${placeName(first)} · ${config.year}` : config.year}
      </Center>
    </>
  )
}

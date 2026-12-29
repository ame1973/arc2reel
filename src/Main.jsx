import { useState, useLayoutEffect } from 'react'
import {
  Composition,
  registerRoot,
  useCurrentFrame,
  AbsoluteFill,
  staticFile,
  delayRender,
  continueRender,
  cancelRender,
} from 'remotion'
import { Globe, ease } from './Globe'
import {
  fps,
  width,
  height,
  legs,
  trips,
  introFrames,
  outroFrames,
  outroStart,
  clip,
} from './trips.mjs'
import {
  AllRoutes,
  Live,
  follow,
  wide,
  pose,
  point,
  transition,
  travel,
} from './scene'
import { Head, Foot, Cover, Shade } from './Graphics'
const rate = fps / 30
let loaded
function Fonts() {
  const [handle] = useState(() => delayRender('Noto Sans TC'))
  useLayoutEffect(() => {
    loaded ??= new FontFace(
      'Noto Sans TC',
      'url(' + staticFile('NotoSansTC.ttf') + ')',
      { weight: '100 900' },
    )
      .load()
      .then((f) => document.fonts.add(f))
    loaded.then(() => continueRender(handle)).catch(cancelRender)
  }, [])
  return null
}
function Frame({ f }) {
  const overview = f < introFrames || f >= outroStart
  let l, e, cam
  if (overview) {
    const closing = f >= outroStart
    const w = wide(
      closing
        ? ease((f - outroStart) / (outroFrames + 30 * rate))
        : 1 - ease(f / introFrames),
    )
    const t = closing
      ? 1 - ease((f - outroStart) / (38 * rate))
      : ease((f - (introFrames - 22 * rate)) / (22 * rate))
    cam =
      t === 0
        ? w
        : transition(
            w,
            pose(closing ? legs.at(-1) : legs[0], closing ? 1 : 0),
            point(closing ? legs.at(-1).b : legs[0].a),
            t,
          )
  } else {
    l = legs.find((k) => f >= k.start && f < k.end)
    e = f - l.start
    cam = follow(l, e)
  }
  const op = overview
    ? f >= outroStart
      ? ease((f - outroStart) / (27 * rate))
      : 1 - ease((f - (introFrames - 18 * rate)) / (18 * rate))
    : 1
  return (
    <AbsoluteFill
      style={{
        // Keep the original safe area centred; the globe fills the wider viewport.
        width: 1080,
        height: 1920,
        left: (width - 1080) / 2,
        top: (height - 1920) / 2,
        transform: `scale(${height / 1920})`,
        background: '#030c20',
        color: 'white',
        fontFamily: '"Noto Sans TC"',
        whiteSpace: 'nowrap',
        fontKerning: 'normal',
      }}
    >
      <Fonts />
      <Globe cam={cam} />
      <Shade cover={overview} />
      {overview ? (
        <>
          <AllRoutes cam={cam} alpha={op} />
          <AbsoluteFill style={{ opacity: op }}>
            <Cover end={f >= outroStart} />
          </AbsoluteFill>
        </>
      ) : (
        <>
          <Live l={l} elapsed={e} cam={cam} />
          <Head
            l={l}
            progress={
              (l.index + Math.min(1, e / l.move)) / trips[l.i].list.length
            }
            themeOpacity={
              l.index > 0 && legs[l.id - 1].title !== l.title
                ? ease(e / (4 * rate))
                : legs[l.id + 1]?.i === l.i && legs[l.id + 1].title !== l.title
                  ? ease((l.move + l.hold - e) / (4 * rate))
                  : 1
            }
          />
          <Foot l={l} km={l.km + travel(l, e) * l.d} arrived={e >= l.move} />
        </>
      )}
    </AbsoluteFill>
  )
}
const Film = () => <Frame f={useCurrentFrame() + clip.offset} />
registerRoot(() => (
  <Composition
    fps={fps}
    width={width}
    height={height}
    id="ArcToReel"
    component={Film}
    durationInFrames={clip.length}
  />
))

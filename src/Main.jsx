import React, { useState, useLayoutEffect } from 'react'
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
import { fps } from './plan.mjs'
import {
  legs,
  trips,
  config,
  introFrames,
  outroFrames,
  outroStart,
  totalFrames,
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
  let l,
    e,
    cam,
    overview = f < introFrames || f >= outroStart
  if (overview) {
    const closing = f >= outroStart
    const w = wide(
      closing
        ? ease((f - outroStart) / (outroFrames + 30))
        : 1 - ease(f / introFrames),
    )
    const t = closing
      ? 1 - ease((f - outroStart) / 38)
      : ease((f - (introFrames - 22)) / 22)
    cam =
      t === 0
        ? w
        : transition(
            w,
            pose(closing ? legs.at(-1) : legs[0], closing ? 1 : 0),
            point(config.home),
            t,
          )
  } else {
    l = legs.find((k) => f >= k.start && f < k.end)
    e = f - l.start
    cam = follow(l, e)
  }
  let op = overview
    ? f >= outroStart
      ? ease((f - outroStart) / 27)
      : 1 - ease((f - (introFrames - 18)) / 18)
    : 1
  return (
    <AbsoluteFill
      style={{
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
                ? ease(e / 4)
                : legs[l.id + 1]?.i === l.i && legs[l.id + 1].title !== l.title
                  ? ease((l.move + l.hold - e) / 4)
                  : 1
            }
          />
          <Foot l={l} km={l.km + travel(l, e) * l.d} arrived={e >= l.move} />
        </>
      )}
    </AbsoluteFill>
  )
}
const Film = () => <Frame f={useCurrentFrame()} />
registerRoot(() => (
  <Composition
    fps={fps}
    width={1080}
    height={1920}
    id="ArcToReel"
    component={Film}
    durationInFrames={totalFrames}
  />
))

import { useLayoutEffect, useRef } from 'react'
import { delayRender, continueRender, cancelRender, staticFile } from 'remotion'
import * as T from 'three'
import { config, width, height, theme } from './trips.mjs'
const viewport = 1920 * width / height
const clusters = config.maps.layers ?? {}
export const rad = Math.PI / 180
export const unit = (lon, lat) =>
  new T.Vector3(
    Math.cos(lat * rad) * Math.cos(lon * rad),
    Math.sin(lat * rad),
    -Math.cos(lat * rad) * Math.sin(lon * rad),
  )
export const geo = (v) => [
  Math.atan2(-v.z, v.x) / rad,
  Math.asin(v.y / v.length()) / rad,
]
export const mix = (x, y, t) => x + (y - x) * t
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(x, b))
export const ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x))
export function camera({ target, range, tilt, focusY, fov = 52 }) {
  const [lon, lat] = geo(target)
  const cam = new T.PerspectiveCamera(fov, 1080 / 1920, range * 0.1, 6)
  const north = unit(lon, lat + 90)
  cam.position
    .copy(target)
    .addScaledVector(target, range * Math.cos(tilt * rad))
    .addScaledVector(north, -range * Math.sin(tilt * rad))
  cam.up.copy(north)
  cam.lookAt(target)
  cam.setViewOffset(1080, 1920, 0, 960 - focusY, 1080, 1920)
  cam.updateMatrixWorld(true)
  return cam
}
export function screen(v, cam) {
  const p = v.clone().project(cam)
  return [540 * (1 + p.x), 960 * (1 - p.y)]
}
const vs = `
varying vec2 texUV;
varying vec3 vPos;
varying vec3 vNormalWorld;
void main() {
  texUV=uv;
  vNormalWorld=normal;
  vec4 p=modelViewMatrix*vec4(position,1.);
  vPos=p.xyz;
  gl_Position=projectionMatrix*p;
}`
const fs = `
uniform sampler2D east;
uniform sampler2D west;
uniform sampler2D localMap;
uniform vec4 detailRect;
uniform float texelsPerDegree;
uniform sampler2D sat0,sat1,sat2;
uniform vec4 rect0,rect1,rect2;
uniform float weight;
uniform int layers;
vec3 overlayMap(sampler2D image,vec4 rect,vec2 ll,vec3 base){
 vec2 uv=(ll-rect.xy)/rect.zw;
 vec2 edge=min(uv,vec2(1.)-uv);
 vec4 c=texture2D(image,uv);
 // A mosaic can have missing tiles inside its bounds. Use a coarser alpha
 // sample to feather those seams without softening the detailed RGB image.
 float coverage=texture2D(image,uv,4.).a;
 float valid=smoothstep(.003,.085,min(edge.x,edge.y))*c.a;
 return mix(base,c.rgb,valid*smoothstep(.45,1.,coverage));
}
varying vec2 texUV;
varying vec3 vPos;
varying vec3 vNormalWorld;
void main(){
  vec3 N=normalize(vNormalWorld);
  float mu=max(0.,dot(N,normalize(cameraPosition-N)));
  vec3 base=texUV.x>=.5?texture2D(east,vec2(texUV.x*2.-1.,texUV.y)).rgb:texture2D(west,vec2(texUV.x*2.,texUV.y)).rgb;
  // Both October images use the same geographic UV. Blend only near the
  // edge of the local crop and where the global pixels are already subpixel.
  vec2 ll=texUV*vec2(360.,180.)-vec2(180.,90.);
  vec2 uvLocal=(ll-detailRect.xy)/detailRect.zw;
  vec2 edge=min(uvLocal,vec2(1.)-uvLocal)*detailRect.zw;
  float footprint=max(length(dFdx(ll)),length(dFdy(ll)))*texelsPerDegree;
  float cover=smoothstep(.04,1.45,min(edge.x,edge.y))*(1.-smoothstep(.65,1.7,footprint));
  vec3 detail=texture2D(localMap,uvLocal).rgb;
  base=mix(base,detail,cover);
  const int styleId = ${theme.id};
  float light = dot(base,vec3(.299,.587,.114));
  float land = smoothstep(-.055,.01,base.g-base.b);
  if(styleId==1){
    // Warm highlights suggest illuminated settlements, not measured lights.
    float lights = smoothstep(.44,.79,light)*land;
    base=mix(vec3(.008,.03,.105),vec3(.06,.21,.34),land*light*1.6)+lights*vec3(1.,.63,.27);
  }else if(styleId==2){
    base=mix(vec3(.31,.61,.75),vec3(.84,.88,.78),smoothstep(.25,.75,land));
  }else if(styleId==3){
    float paper=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453);
    base=mix(vec3(.22,.20,.17),vec3(.96,.8,.51),light)+paper*.042;
  }else if(styleId==4){
    vec2 grid=abs(fract(ll/10.+.5)-.5)*10.;
    float rule=1.-smoothstep(.01,.075,min(grid.x,grid.y));
    base=mix(vec3(.06,.26,.39),vec3(.6,.71,.47),land)*(.65+light)+rule*.18;
  }else if(styleId==5){
    base=mix(vec3(.52,.57,.83),vec3(.98,.72,.72),land)*(.75+light*.55);
  }
  if(weight>0.0001){
   vec3 sat=overlayMap(sat0,rect0,ll,base);
   if(layers>1)sat=overlayMap(sat1,rect1,ll,sat);
   if(layers>2)sat=overlayMap(sat2,rect2,ll,sat);
   base=mix(base,sat,weight);
  }
  float limb=pow(1.-mu,3.);
  vec3 color=base*mix(.64,1.,smoothstep(.0,.59,mu))+vec3(.011,.028,.067);
  vec3 haze=styleId==3 ? vec3(.87,.62,.35) : styleId==5 ? vec3(.85,.63,.91) : vec3(.16,.49,.86);
  color=mix(color,haze,limb*.87);
  color+=vec3(.40,.54,.58)*pow(1.-mu,14.);
  gl_FragColor=vec4(color,1.);
}`
const skyVS = `varying vec2 coord;
void main(){coord=position.xy; gl_Position=vec4(position.xy,1.,1.);}`
const skyFS = `
uniform mat4 inverseProjection;
uniform mat3 rotationWorld;
varying vec2 coord;
float random(vec2 x){vec3 p3=fract(x.xyx*vec3(.1031,.1030,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float stars(vec2 p,float size){
 vec2 cell=floor(p/size);float v=random(cell);
 vec2 center=vec2(random(cell+8.),random(cell+19.))*.8+.1;
 float r=length((fract(p/size)-center)*size);
 return smoothstep(.47,1.,v)*exp(-r*r/(.35+v*v*v*size*.035));
}
void main(){
 vec3 d=normalize(rotationWorld*(inverseProjection*vec4(coord,1.,1.)).xyz);
 vec3 c=cameraPosition;
 float closest=length(cross(c,d));
 float gap=max(0.,closest-1.);
 vec3 bg=vec3(.007,.019,.055)+.014*(coord.y+1.)*vec3(.2,.58,.96);
 vec2 p=vec2(atan(-d.z,d.x),asin(d.y))*2050.;
 bg+=vec3(.8,.88,1.)*(stars(p,19.)*.46+stars(p+9.,48.)*.97+stars(p-33.,11.)*.21);
 bg+=vec3(.025,.17,.42)*exp(-gap*13.)+vec3(.15,.44,.69)*exp(-gap*100.);
 const int styleId = ${theme.id};
 if(styleId==1) bg*=vec3(.55,.74,1.15);
 if(styleId==2) bg=vec3(.10,.19,.28)+.035*coord.y;
 if(styleId==3) bg=vec3(.15,.095,.06)+bg.b*.23;
 if(styleId==4) bg=vec3(.025,.105,.14)+bg*.25;
 if(styleId==5) bg=vec3(.16,.11,.25)+bg.b*vec3(.57,.29,.53);
 gl_FragColor=vec4(bg,1.);
}`
async function build(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    preserveDrawingBuffer: true,
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
  })
  renderer.setSize(width, height, false)
  const scene = new T.Scene()
  const sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      vertexShader: skyVS,
      fragmentShader: skyFS,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        inverseProjection: { value: new T.Matrix4() },
        rotationWorld: { value: new T.Matrix3() },
      },
    }),
  )
  sky.frustumCulled = false
  sky.renderOrder = -1
  scene.add(sky)
  async function readLocal(name) {
    const im = new Image()
    im.src = staticFile(name)
    await im.decode()
    console.log('Decoded local map', name, im.naturalWidth, im.naturalHeight)
    return im
  }
  const src = await readLocal(config.maps.base)
  // Keep the 16K texels intact on WebGL devices limited to 8192 per texture.
  async function half(x) {
    const bitmap = await createImageBitmap(
      src,
      x,
      0,
      src.naturalHeight,
      src.naturalHeight,
      { imageOrientation: 'flipY', colorSpaceConversion: 'none' },
    )
    const tex = new T.Texture(bitmap)
    tex.flipY = false
    tex.minFilter = T.LinearFilter
    tex.generateMipmaps = false
    tex.needsUpdate = true
    renderer.initTexture(tex)
    bitmap.close()
    return tex
  }
  const east = await half(src.naturalHeight),
    west = await half(0)
  const localBlob = await readLocal(config.maps.detail.file)
  const localImage = await createImageBitmap(localBlob, {
    imageOrientation: 'flipY',
    colorSpaceConversion: 'none',
  })

  const localMap = new T.Texture(localImage)
  localMap.flipY = false
  localMap.generateMipmaps = true
  localMap.minFilter = T.LinearMipmapLinearFilter
  localMap.needsUpdate = true
  renderer.initTexture(localMap)
  localImage.close()
  const [westD, southD, eastD, northD] = config.maps.detail.bounds
  const extra = {
    texelsPerDegree: { value: src.naturalWidth / 360 },
    detailRect: {
      value: new T.Vector4(westD, southD, eastD - westD, northD - southD),
    },
    weight: { value: 0 },
    layers: { value: 0 },
  }
  for (let i = 0; i < 3; i++) {
    extra['sat' + i] = { value: null }
    extra['rect' + i] = { value: new T.Vector4(0, 0, 1, 1) }
  }
  let loaded = null
  function unload() {
    for (let i = 0; i < 3; i++) {
      const u = extra['sat' + i]
      u.value?.dispose()
      u.value = null
    }
    loaded = null
  }
  async function updateRegion(region) {
    unload()
    const files = clusters[region]
    for (let i = 0; i < files.length; i++) {
      const {
        file: name,
        bounds: [x, y, x1, y1],
      } = files[i]
      const image = await readLocal(name)
      const bm = await createImageBitmap(image, {
        imageOrientation: 'flipY',
        colorSpaceConversion: 'none',
        premultiplyAlpha: 'none',
      })
      const tex = new T.Texture(bm)
      tex.flipY = false
      tex.generateMipmaps = true
      tex.minFilter = T.LinearMipmapLinearFilter
      tex.needsUpdate = true
      renderer.initTexture(tex)
      bm.close()
      extra['sat' + i].value = tex
      extra['rect' + i].value.set(x, y, x1 - x, y1 - y)
    }
    extra.layers.value = files.length
    loaded = region
  }
  const sphere = new T.Mesh(
    new T.SphereGeometry(1, 1024, 512),
    new T.ShaderMaterial({
      vertexShader: vs,
      fragmentShader: fs,
      uniforms: {
        ...extra,
        east: { value: east },
        west: { value: west },
        localMap: { value: localMap },
      },
    }),
  )

  scene.add(sphere)
  // Cull batches of 16 x 16 facets conservatively, preserving the original sphere vertices and winding.
  const geo = sphere.geometry,
    idx = geo.index.array.slice(),
    blocks = []
  const pt = new T.Vector3(),
    frustum = new T.Frustum(),
    pv = new T.Matrix4()
  for (let y = 0; y < 512; y += 16)
    for (let x = 0; x < 1024; x += 16) {
      const box = new T.Box3(),
        rows = []
      for (let dy = 0; dy <= 16; dy++) {
        for (let dx = 0; dx <= 16; dx++)
          box.expandByPoint(
            pt.fromBufferAttribute(
              geo.attributes.position,
              (y + dy) * 1025 + x + dx,
            ),
          )
        if (dy === 16) continue
        const k = y + dy,
          stride = k === 0 || k === 511 ? 3 : 6
        const i = k === 0 ? 0 : 3072 + (k - 1) * 6144
        rows.push(idx.subarray(i + x * stride, i + (x + 16) * stride))
      }
      blocks.push({ box: box.expandByScalar(0.0001), rows })
    }
  geo.computeBoundingSphere()
  geo.index.setUsage(T.DynamicDrawUsage)
  function visibleSphere(cam) {
    frustum.setFromProjectionMatrix(
      pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
    )
    let n = 0
    for (const b of blocks)
      if (frustum.intersectsBox(b.box)) {
        for (const row of b.rows) {
          geo.index.array.set(row, n)
          n += row.length
        }
      }
    geo.setDrawRange(0, n)
    geo.index.clearUpdateRanges()
    geo.index.addUpdateRange(0, n)
    geo.index.needsUpdate = true
    // Every ray in the viewport hits if all corners are strictly inside the disc.
    sky.visible = false
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        pt.set(x, y, 0).unproject(cam).sub(cam.position).normalize()
        if (
          pt.dot(cam.position) >= 0 ||
          pt.cross(cam.position).length() > 0.9995
        )
          sky.visible = true
      }
  }
  let last = ''

  return {
    async paint(cam) {
      const { region, weight = 0 } = cam.userData
      const sig = JSON.stringify([
        cam.matrixWorld.elements,
        cam.projectionMatrix.elements,
        region,
        weight,
      ])
      if (last === sig) return
      last = sig
      // Expand the frustum symmetrically without moving the projected route.
      if (viewport !== 1080) {
        cam = cam.clone()
        cam.setViewOffset(viewport, 1920, cam.view.offsetX, cam.view.offsetY, viewport, 1920)
      }
      visibleSphere(cam)
      if (region && region !== loaded) await updateRegion(region)
      extra.weight.value = region ? weight : 0
      sky.material.uniforms.inverseProjection.value.copy(
        cam.projectionMatrixInverse,
      )
      sky.material.uniforms.rotationWorld.value.setFromMatrix4(cam.matrixWorld)
      renderer.render(scene, cam)
      if (renderer.getContext().isContextLost())
        throw Error('WebGL lost context')
    },
    dispose() {
      for (const o of [sphere, sky]) {
        o.geometry.dispose()
        o.material.dispose()
      }
      unload()
      east.dispose()
      west.dispose()
      localMap.dispose()
      renderer.dispose()
    },
  }
}
export function Globe({ cam }) {
  const canvas = useRef(null),
    job = useRef()
  useLayoutEffect(() => {
    if (!job.current) job.current = build(canvas.current)
    const handle = delayRender('Local globe textures', {
      timeoutInMilliseconds: 120000,
    })
    job.current
      .then(async (r) => {
        await r.paint(cam)
        continueRender(handle)
      })
      .catch(cancelRender)
  }, [cam])
  return (
    <canvas
      ref={canvas}
      width={width}
      height={height}
      style={{ position: 'absolute', width: viewport, height: 1920, left: (1080 - viewport) / 2 }}
    />
  )
}

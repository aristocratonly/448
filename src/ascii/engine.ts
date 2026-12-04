import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

/* ------------------------------------------------------------------ */
/*  Models                                                             */
/* ------------------------------------------------------------------ */

export const MODELS = {
  phone: { url: 'models/phone.glb', bytes: 607_000, tilt: 0.3 },
  laptop: { url: 'models/laptop.glb', bytes: 830_000, tilt: 0.38 },
  keyboard: { url: 'models/keyboard.glb', bytes: 2_600_000, tilt: 0.75 },
  camera: { url: 'models/camera.glb', bytes: 391_000, tilt: 0.15 },
} as const
export type ModelName = keyof typeof MODELS

interface LoadedModel {
  /** pivot centred on the origin, unit bounding sphere */
  pivot: THREE.Group
  tilt: number
  /** bbox corners at every reachable rotation: [x, y, z] triples */
  hull: Float32Array
}

const loaded = new Map<ModelName, LoadedModel>()
const loadProgress = new Map<ModelName, number>()
const progressListeners = new Set<(p: number) => void>()
let loadAll: Promise<void> | null = null

const totalBytes = Object.values(MODELS).reduce((s, m) => s + m.bytes, 0)
function emitProgress() {
  let done = 0
  for (const [k, v] of loadProgress) done += v * MODELS[k].bytes
  const p = done / totalBytes
  progressListeners.forEach((l) => l(p))
}
export function onLoadProgress(l: (p: number) => void) {
  progressListeners.add(l)
  return () => void progressListeners.delete(l)
}
export const isLoaded = () => loaded.size === Object.keys(MODELS).length

const SHADE = new THREE.MeshLambertMaterial({ color: 0xffffff })

function prepare(scene: THREE.Object3D, tilt: number): LoadedModel {
  scene.updateMatrixWorld(true)
  let skinned = false
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) skinned = true
    m.frustumCulled = false
    // we only need geometry: one shared shading material, drop textures
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    mats.forEach((x) => x.dispose())
    m.material = SHADE
  })
  const box = new THREE.Box3().setFromObject(scene, skinned)
  const sphere = box.getBoundingSphere(new THREE.Sphere())
  scene.position.sub(sphere.center)
  const inner = new THREE.Group()
  inner.add(scene)
  inner.scale.setScalar(1 / sphere.radius)
  const pivot = new THREE.Group()
  pivot.add(inner)
  pivot.updateMatrixWorld(true)
  // sample the box corners over every yaw and the tilt range the pointer can reach,
  // so the camera can frame the model tightly without ever cropping it
  const b = new THREE.Box3().setFromObject(pivot, skinned)
  const corners: THREE.Vector3[] = []
  for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) corners.push(new THREE.Vector3(x, y, z))
  const out: number[] = []
  const e = new THREE.Euler()
  const v = new THREE.Vector3()
  for (const dt of [-0.3, -0.15, 0, 0.15, 0.3])
    for (let k = 0; k < 24; k++) {
      e.set(tilt + dt, (k / 24) * Math.PI * 2, 0, 'XYZ')
      for (const c of corners) {
        v.copy(c).applyEuler(e)
        out.push(v.x, v.y, v.z)
      }
    }
  return { pivot, tilt, hull: new Float32Array(out) }
}

export function loadModels() {
  if (loadAll) return loadAll
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  loadAll = Promise.all(
    (Object.keys(MODELS) as ModelName[]).map(
      (name) =>
        new Promise<void>((resolve) => {
          loadProgress.set(name, 0)
          loader.load(
            MODELS[name].url,
            (g) => {
              loaded.set(name, prepare(g.scene, MODELS[name].tilt))
              loadProgress.set(name, 1)
              emitProgress()
              resolve()
            },
            (e) => {
              loadProgress.set(name, e.total ? e.loaded / e.total : Math.min(0.95, e.loaded / MODELS[name].bytes))
              emitProgress()
            },
            () => {
              // a broken model must not block the site
              loadProgress.set(name, 1)
              emitProgress()
              resolve()
            },
          )
        }),
    ),
  ).then(() => undefined)
  return loadAll
}

/* ------------------------------------------------------------------ */
/*  Shared offscreen renderer                                          */
/* ------------------------------------------------------------------ */

let gl: THREE.WebGLRenderer | null = null
let target: THREE.WebGLRenderTarget | null = null
let pixels = new Uint8Array(4)
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50)
const FOV = 28
// hard key light from the upper left, a weaker fill from the right: strong
// contrast between faces is what makes the shape readable in characters
const keyLight = new THREE.DirectionalLight(0xffffff, 2.1)
keyLight.position.set(-3, 4, 3)
const fillLight = new THREE.DirectionalLight(0xffffff, 0.7)
fillLight.position.set(4, -1, 2)
const rimLight = new THREE.DirectionalLight(0xffffff, 1.6)
rimLight.position.set(1, 2, -4)
scene.add(new THREE.AmbientLight(0xffffff, 0.08), keyLight, fillLight, rimLight)

function renderer() {
  if (gl) return gl
  gl = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power' })
  gl.setPixelRatio(1)
  gl.setClearColor(0x000000, 0)
  return gl
}

/**
 * Renders a model into a brightness grid of cols x rows cells.
 * The camera keeps the whole unit sphere in view, so the model is
 * never cropped at any rotation.
 */
function renderModel(name: ModelName, out: Float32Array, cols: number, rows: number, aspect: number, rot: { x: number; y: number }, power: number) {
  const m = loaded.get(name)
  if (!m) {
    out.fill(0)
    return
  }
  const r = renderer()
  const SS = 2
  const w = cols * SS
  const h = rows * SS
  if (!target || target.width !== w || target.height !== h) {
    target?.dispose()
    target = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true })
    pixels = new Uint8Array(w * h * 4)
  }
  scene.add(m.pivot)
  m.pivot.rotation.set(m.tilt + rot.x, rot.y, 0, 'XYZ')
  camera.aspect = aspect
  const vHalf = THREE.MathUtils.degToRad(FOV / 2)
  const hHalf = Math.atan(Math.tan(vHalf) * aspect)
  const tv = Math.tan(vHalf)
  const th = Math.tan(hHalf)
  let dist = 0
  const hull = m.hull
  for (let i = 0; i < hull.length; i += 3) {
    const need = Math.max(Math.abs(hull[i]) / th, Math.abs(hull[i + 1]) / tv) + hull[i + 2]
    if (need > dist) dist = need
  }
  camera.position.set(0, 0, dist * 1.08)
  camera.lookAt(0, 0, 0)
  camera.updateProjectionMatrix()
  r.setRenderTarget(target)
  r.clear()
  r.render(scene, camera)
  r.readRenderTargetPixels(target, 0, 0, w, h, pixels)
  r.setRenderTarget(null)
  scene.remove(m.pivot)

  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let lum = 0
      let cover = 0
      for (let sy = 0; sy < SS; sy++) {
        // render targets are bottom-up
        const py = h - 1 - (cy * SS + sy)
        for (let sx = 0; sx < SS; sx++) {
          const i = (py * w + cx * SS + sx) * 4
          const a = pixels[i + 3]
          if (a > 0) {
            cover++
            lum += pixels[i] / 255
          }
        }
      }
      let v = 0
      if (cover) {
        v = Math.pow(lum / cover, 1 / 1.25)
        v = 0.16 + v * 0.84
        v *= cover / (SS * SS) * 0.5 + 0.5
      }
      out[cy * cols + cx] = v
    }
  }
  // outline: cells where brightness jumps (silhouette, panel seams) get lifted,
  // so flat faces still show their edges
  for (let cy = rows - 1; cy >= 0; cy--) {
    for (let cx = cols - 1; cx >= 0; cx--) {
      const i = cy * cols + cx
      const v = out[i]
      const l = cx > 0 ? out[i - 1] : 0
      const u = cy > 0 ? out[i - cols] : 0
      const e = Math.max(Math.abs(v - l), Math.abs(v - u))
      out[i] = (v > 0 && e > 0.22 ? Math.min(1, Math.max(v, 0.55 + e * 0.6)) : v) * power
    }
  }
}

/* ------------------------------------------------------------------ */
/*  Text rasteriser                                                    */
/* ------------------------------------------------------------------ */

function rasterText(text: string, out: Float32Array, cols: number, rows: number, cellW: number, cellH: number, fill = 0.86, align: 'left' | 'center' = 'center') {
  const S = 2
  const W = Math.max(1, Math.round(cols * cellW * S))
  const H = Math.max(1, Math.round(rows * cellH * S))
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d', { willReadFrequently: true })!
  const lines = text.split('\n')
  const fam = '"JetBrains Mono", ui-monospace, monospace'
  x.font = `800 100px ${fam}`
  const widest = Math.max(...lines.map((l) => x.measureText(l).width))
  const lh = 1.0
  const size = Math.min((W * fill) / (widest / 100), (H * fill) / (lines.length * lh))
  x.font = `800 ${size}px ${fam}`
  x.fillStyle = '#fff'
  x.textAlign = align
  x.textBaseline = 'middle'
  const ax = align === 'left' ? cellW * S * 0.5 : W / 2
  lines.forEach((l, i) => x.fillText(l, ax, H / 2 + (i - (lines.length - 1) / 2) * size * lh + size * 0.04))
  const img = x.getImageData(0, 0, W, H).data
  const cw = W / cols
  const ch = H / rows
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let s = 0
      let n = 0
      const x0 = Math.floor(cx * cw)
      const x1 = Math.floor((cx + 1) * cw)
      const y0 = Math.floor(cy * ch)
      const y1 = Math.floor((cy + 1) * ch)
      for (let y = y0; y < y1; y += 2)
        for (let xx = x0; xx < x1; xx += 2) {
          s += img[(y * W + xx) * 4 + 3]
          n++
        }
      out[cy * cols + cx] = n ? s / n / 255 : 0
    }
  }
}

/* ------------------------------------------------------------------ */
/*  Image rasteriser                                                   */
/* ------------------------------------------------------------------ */

const images = new Map<string, HTMLImageElement>()
function getImage(url: string) {
  let img = images.get(url)
  if (!img) {
    img = new Image()
    img.decoding = 'async'
    img.src = url
    images.set(url, img)
  }
  return img.complete && img.naturalWidth ? img : null
}
export const preloadImage = (url: string) => void getImage(url)

/**
 * Screenshots become characters by their contrast against the page
 * background, so dark and light interfaces both read as lines of text.
 * The image is fitted whole (contain) and gets a thin frame.
 */
function rasterImage(img: HTMLImageElement, out: Float32Array, cols: number, rows: number, cellW: number, cellH: number, fill = 0.94) {
  out.fill(0)
  const W = cols * cellW
  const H = rows * cellH
  const ar = img.naturalWidth / img.naturalHeight
  let w = W * fill
  let h = w / ar
  if (h > H * fill) {
    h = H * fill
    w = h * ar
  }
  const c0 = Math.round((W - w) / 2 / cellW)
  const r0 = Math.round((H - h) / 2 / cellH)
  const cw = Math.max(1, Math.round(w / cellW))
  const ch = Math.max(1, Math.round(h / cellH))
  // sample at 4x4 per cell; small UI text is thinner than a cell, so mix the
  // strongest contrast in the cell with the average instead of averaging alone
  const S = 4
  const cv = document.createElement('canvas')
  cv.width = cw * S
  cv.height = ch * S
  const x = cv.getContext('2d', { willReadFrequently: true })!
  x.drawImage(img, 0, 0, cv.width, cv.height)
  const d = x.getImageData(0, 0, cv.width, cv.height).data
  const px = new Float32Array(cv.width * cv.height)
  for (let i = 0; i < px.length; i++) px[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255
  // per cell: mean brightness and the spread inside the cell (text, icons)
  const mean = new Float32Array(cw * ch)
  const spread = new Float32Array(cw * ch)
  for (let y = 0; y < ch; y++)
    for (let xx = 0; xx < cw; xx++) {
      let lo = 1
      let hi = 0
      let sum = 0
      for (let sy = 0; sy < S; sy++)
        for (let sx = 0; sx < S; sx++) {
          const v = px[(y * S + sy) * cv.width + xx * S + sx]
          sum += v
          if (v < lo) lo = v
          if (v > hi) hi = v
        }
      mean[y * cw + xx] = sum / (S * S)
      spread[y * cw + xx] = hi - lo
    }
  // flat areas of any colour stay empty; text and the borders between
  // areas (local contrast against the neighbourhood) become characters
  for (let y = 0; y < ch; y++)
    for (let xx = 0; xx < cw; xx++) {
      const r = r0 + y
      const c = c0 + xx
      if (r < 0 || r >= rows || c < 0 || c >= cols) continue
      let nsum = 0
      let n = 0
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const yy = y + dy
          const xc = xx + dx
          if (yy < 0 || yy >= ch || xc < 0 || xc >= cw) continue
          nsum += mean[yy * cw + xc]
          n++
        }
      const local = Math.abs(mean[y * cw + xx] - nsum / n)
      const diff = Math.max(spread[y * cw + xx] * 0.85, local * 2.2)
      let v = diff < 0.09 ? 0 : Math.min(1, 0.22 + Math.pow(diff, 0.75) * 1.25)
      if (y === 0 || y === ch - 1 || xx === 0 || xx === cw - 1) v = Math.max(v, 0.32)
      out[r * cols + c] = v
    }
}

/* ------------------------------------------------------------------ */
/*  Glyph atlas                                                        */
/* ------------------------------------------------------------------ */

export const THEMES = {
  amber: { dim: '#5a4520', amber: '#f2b134', hot: '#fff1cf' },
  green: { dim: '#1d5a2c', amber: '#4cff7a', hot: '#e6ffec' },
  white: { dim: '#46464c', amber: '#d9d9de', hot: '#ffffff' },
} as const
export type ThemeName = keyof typeof THEMES
export const PALETTE: { dim: string; amber: string; hot: string } = { ...THEMES.amber }
/** Recolours every ASCII canvas. */
export function setPalette(name: ThemeName) {
  Object.assign(PALETTE, THEMES[name])
  atlas.rebuild()
}
const RAMP = ' .,:;-=+*cxoO#%@'
const SCRAMBLE = '!<>-_\\/[]{}=+*^?#%&$01'
const LEVELS = 8

function mix(a: string, b: string, t: number) {
  const p = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
  const A = p(a)
  const B = p(b)
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`
}
function levelColor(t: number) {
  // dim brown → amber → near white
  return t < 0.7 ? mix(PALETTE.dim, PALETTE.amber, t / 0.7) : mix(PALETTE.amber, PALETTE.hot, (t - 0.7) / 0.3)
}

class Atlas {
  canvas = document.createElement('canvas')
  cw = 0
  ch = 0
  key = ''
  private last: [number, number, number] = [8, 13, 1]
  rebuild() {
    this.key = ''
    this.build(...this.last)
  }
  build(cellW: number, cellH: number, dpr: number) {
    const key = `${cellW}|${cellH}|${dpr}`
    if (key === this.key) return
    this.key = key
    this.last = [cellW, cellH, dpr]
    this.cw = Math.ceil(cellW * dpr)
    this.ch = Math.ceil(cellH * dpr)
    const chars = RAMP + SCRAMBLE
    this.canvas.width = this.cw * chars.length
    this.canvas.height = this.ch * (LEVELS + 1)
    const x = this.canvas.getContext('2d')!
    x.clearRect(0, 0, this.canvas.width, this.canvas.height)
    x.font = `700 ${cellH * dpr * 0.92}px "JetBrains Mono", ui-monospace, monospace`
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    for (let l = 0; l <= LEVELS; l++) {
      x.fillStyle = l === LEVELS ? PALETTE.hot : levelColor(l / (LEVELS - 1))
      for (let i = 0; i < chars.length; i++) x.fillText(chars[i], i * this.cw + this.cw / 2, l * this.ch + this.ch / 2 + dpr * 0.5)
    }
  }
}
const atlas = new Atlas()

/* ------------------------------------------------------------------ */
/*  Views                                                              */
/* ------------------------------------------------------------------ */

export type Source =
  | { kind: 'model'; name: ModelName; spin?: number; yaw?: number; power?: number; swing?: number }
  | { kind: 'text'; text: string; fill?: number; align?: 'left' | 'center' }
  | { kind: 'image'; url: string; fill?: number }
  | { kind: 'none' }

const same = (a: Source, b: Source) => JSON.stringify(a) === JSON.stringify(b)

export interface ViewOptions {
  /** target number of columns across the canvas width */
  density?: number
  minCell?: number
  maxCell?: number
  /** pointer makes text cells scramble and models follow the pointer */
  interactive?: boolean
}

export class AsciiView {
  private ctx: CanvasRenderingContext2D
  private cols = 0
  private rows = 0
  private cellW = 8
  private cellH = 13
  private cssW = 0
  private cssH = 0
  private cur: Float32Array = new Float32Array(0)
  private prev: Float32Array = new Float32Array(0)
  private noise: Float32Array = new Float32Array(0)
  private source: Source = { kind: 'none' }
  private prevSource: Source = { kind: 'none' }
  private textCache = new Map<string, Float32Array>()
  private transAt = -1e9
  private transDur = 900
  private ro: ResizeObserver
  private visible = true
  private io: IntersectionObserver
  private pointer = { x: -1e3, y: -1e3, inside: false }
  private drag = { on: false, x: 0, vy: 0, yaw: 0 }
  private yawOffset = 0
  private tiltOffset = 0
  private born = performance.now()
  private power = 1
  private flicker = 0
  dead = false

  constructor(
    private canvas: HTMLCanvasElement,
    private opts: ViewOptions = {},
  ) {
    this.ctx = canvas.getContext('2d')!
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(canvas)
    this.io = new IntersectionObserver(([e]) => (this.visible = e.isIntersecting))
    this.io.observe(canvas)
    if (opts.interactive) {
      canvas.addEventListener('pointermove', this.onMove)
      canvas.addEventListener('pointerleave', this.onLeave)
      canvas.addEventListener('pointerdown', this.onDown)
      window.addEventListener('pointerup', this.onUp)
    }
    this.resize()
    views.add(this)
    ensureLoop()
  }

  private onMove = (e: PointerEvent) => {
    const r = this.canvas.getBoundingClientRect()
    this.pointer.x = e.clientX - r.left
    this.pointer.y = e.clientY - r.top
    this.pointer.inside = true
    if (this.drag.on) {
      const dx = e.clientX - this.drag.x
      this.drag.x = e.clientX
      this.drag.yaw += dx * 0.012
      this.drag.vy = dx * 0.012
    }
  }
  private onLeave = () => {
    this.pointer.inside = false
    this.pointer.x = this.pointer.y = -1e3
  }
  private onDown = (e: PointerEvent) => {
    if (this.source.kind !== 'model') return
    this.drag.on = true
    this.drag.x = e.clientX
    this.canvas.setPointerCapture?.(e.pointerId)
  }
  private onUp = () => {
    this.drag.on = false
  }

  resize() {
    const r = this.canvas.getBoundingClientRect()
    if (!r.width || !r.height) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.cssW = r.width
    this.cssH = r.height
    const density = this.opts.density ?? 120
    const cw = Math.max(this.opts.minCell ?? 5, Math.min(this.opts.maxCell ?? 10, r.width / density))
    this.cellW = Math.round(cw * 2) / 2
    this.cellH = Math.round(this.cellW * 1.7)
    this.cols = Math.max(4, Math.floor(r.width / this.cellW))
    this.rows = Math.max(4, Math.floor(r.height / this.cellH))
    this.canvas.width = Math.round(r.width * dpr)
    this.canvas.height = Math.round(r.height * dpr)
    const n = this.cols * this.rows
    this.cur = new Float32Array(n)
    this.prev = new Float32Array(n)
    this.noise = new Float32Array(n)
    for (let i = 0; i < n; i++) this.noise[i] = Math.random()
    this.textCache.clear()
    atlas.build(this.cellW, this.cellH, dpr)
    this.dpr = dpr
  }
  private dpr = 1

  /** Switch to a new source with a character dissolve. */
  set(src: Source, dur = 900) {
    if (same(src, this.source)) return
    this.prevSource = this.source
    this.source = src
    this.transAt = performance.now()
    this.transDur = dur
  }
  /** 0..1 brightness multiplier, with optional flicker amount. */
  setPower(p: number, flicker = 0) {
    this.power = p
    this.flicker = flicker
  }

  private fill(src: Source, out: Float32Array, now: number) {
    if (src.kind === 'none') {
      out.fill(0)
      return
    }
    if (src.kind === 'image') {
      const img = getImage(src.url)
      if (!img) {
        out.fill(0)
        return
      }
      const key = `img|${src.url}|${src.fill ?? 0.94}`
      let c = this.textCache.get(key)
      if (!c) {
        c = new Float32Array(this.cols * this.rows)
        rasterImage(img, c, this.cols, this.rows, this.cellW, this.cellH, src.fill)
        this.textCache.set(key, c)
      }
      out.set(c)
      return
    }
    if (src.kind === 'text') {
      const key = `${src.text}|${src.fill ?? 0.86}|${src.align}`
      let c = this.textCache.get(key)
      if (!c) {
        c = new Float32Array(this.cols * this.rows)
        rasterText(src.text, c, this.cols, this.rows, this.cellW, this.cellH, src.fill, src.align)
        this.textCache.set(key, c)
      }
      out.set(c)
      return
    }
    const t = (now - this.born) / 1000
    const spin = src.spin ?? 0.35
    // swing: rock around a three-quarter view instead of spinning all the way round
    const base = src.swing ? Math.sin(t * spin) * src.swing : t * spin
    const rot = { x: this.tiltOffset, y: (src.yaw ?? 0) + base + this.yawOffset + this.drag.yaw }
    renderModel(src.name, out, this.cols, this.rows, (this.cols * this.cellW) / (this.rows * this.cellH), rot, src.power ?? 1)
  }

  frame(now: number, dt: number) {
    if (!this.visible || !this.cols) return
    // pointer steers models a little; drag spins them with inertia
    if (this.opts.interactive && this.source.kind === 'model') {
      const tx = this.pointer.inside ? (this.pointer.x / this.cssW - 0.5) * 0.9 : 0
      const ty = this.pointer.inside ? (this.pointer.y / this.cssH - 0.5) * 0.5 : 0
      const k = 1 - Math.exp(-dt * 4)
      this.yawOffset += (tx - this.yawOffset) * k
      this.tiltOffset += (ty - this.tiltOffset) * k
      if (!this.drag.on) {
        this.drag.yaw += this.drag.vy
        this.drag.vy *= Math.exp(-dt * 3)
      }
    }

    const tp = Math.min(1, (now - this.transAt) / this.transDur)
    this.fill(this.source, this.cur, now)
    if (tp < 1) this.fill(this.prevSource, this.prev, now)

    const { ctx, cols, rows, dpr } = this
    const cw = this.cellW * dpr
    const ch = this.cellH * dpr
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    const nRamp = RAMP.length
    const pcx = this.pointer.x / this.cellW
    const pcy = this.pointer.y / this.cellH
    const hover = this.opts.interactive && (this.source.kind === 'text' || this.source.kind === 'image') && this.pointer.inside
    let power = this.power
    if (this.flicker > 0 && Math.random() < this.flicker) power *= Math.random() * 0.5
    const tick = Math.floor(now / 70)
    const isText = this.source.kind === 'text'
    const ts = now / 1000

    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const i = cy * cols + cx
        const nz = this.noise[i]
        let v = this.cur[i]
        let scramble = false
        if (tp < 1) {
          // each cell flips from old to new at its own moment, with a short scramble
          const e = tp * 1.3 - nz * 0.3
          const old = this.prev[i]
          if (e < 0) v = old
          else if (e < 0.12) {
            if (v > 0.05 || old > 0.05) scramble = true
            v = Math.max(v, old)
          }
        }
        if (hover) {
          const dx = cx - pcx
          const dy = (cy - pcy) * 1.7
          const d2 = dx * dx + dy * dy
          if (d2 < 36) {
            const k = 1 - d2 / 36
            if (v > 0.05 && ((nz * 997 + tick) | 0) % 3 === 0) scramble = true
            else v = Math.max(v, k * 0.25 * ((nz * 13 + tick) % 2 < 1 ? 1 : 0))
          }
        }
        if (isText && v > 0) {
          // slow diagonal light band so the letters feel lit, not flat
          const band = Math.sin(cx * 0.09 - cy * 0.16 - ts * 1.4)
          v *= 0.74 + 0.26 * (band * 0.5 + 0.5) + (band > 0.93 ? 0.25 : 0)
        }
        v *= power
        if (v < 0.06 && !scramble) continue
        let gi: number
        let li: number
        if (scramble) {
          gi = nRamp + (((nz * 9973) | 0) + tick) % SCRAMBLE.length
          li = LEVELS
        } else {
          const c = Math.min(1, v)
          gi = Math.max(1, Math.min(nRamp - 1, Math.round(c * (nRamp - 1))))
          li = Math.min(LEVELS - 1, Math.floor(c * LEVELS))
        }
        ctx.drawImage(atlas.canvas, gi * atlas.cw, li * atlas.ch, atlas.cw, atlas.ch, Math.round(cx * cw), Math.round(cy * ch), atlas.cw, atlas.ch)
      }
    }
  }

  dispose() {
    this.dead = true
    views.delete(this)
    this.ro.disconnect()
    this.io.disconnect()
    this.canvas.removeEventListener('pointermove', this.onMove)
    this.canvas.removeEventListener('pointerleave', this.onLeave)
    this.canvas.removeEventListener('pointerdown', this.onDown)
    window.removeEventListener('pointerup', this.onUp)
  }
}

const views = new Set<AsciiView>()
let looping = false
let last = 0
function ensureLoop() {
  if (looping) return
  looping = true
  last = performance.now()
  const step = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    views.forEach((v) => v.frame(now, dt))
    if (views.size) requestAnimationFrame(step)
    else looping = false
  }
  requestAnimationFrame(step)
}

/** Waits for the mono font so the glyph atlas is drawn with it. */
let fontsPromise: Promise<void> | null = null
export const fontsReady = () =>
  (fontsPromise ??= Promise.all([document.fonts.load('700 16px "JetBrains Mono"'), document.fonts.load('800 16px "JetBrains Mono"')])
    .catch(() => undefined)
    .then(() => {
      atlas.key = ''
      views.forEach((v) => v.resize())
    }))

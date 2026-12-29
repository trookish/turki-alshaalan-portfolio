import { createTimeline } from 'animejs'
import { AsciiRenderer } from './renderer'
import type { RGB } from './renderer'
import { isMotionReduced, onMotionChange } from '../../lib/motion'
import { getShape, POINTS } from './shapes'
import type { ShapeName } from './shapes'

/** Which shape each section carries, in page order. Tint walks green → violet → amber. */
const STOPS: { id: string; shape: ShapeName; tint: number; tilt?: number }[] = [
  { id: 'home', shape: 'laptop', tint: 0.1 },
  { id: 'about', shape: 'code', tint: 0.15 },
  { id: 'projects', shape: 'rocket', tint: 0.5 },
  { id: 'experience', shape: 'lens', tint: 0.08 },
  { id: 'education', shape: 'cap', tint: 0.2, tilt: 0.35 },
  { id: 'skills', shape: 'network', tint: 0.55 },
  { id: 'certifications', shape: 'medal', tint: 0.85 },
  { id: 'achievements', shape: 'trophy', tint: 1 },
  { id: 'contact', shape: 'plane', tint: 0.12, tilt: 0.25 },
]

export interface SceneHandle {
  dispose: () => void
  setPaused: (paused: boolean) => void
  refreshPalette: () => void
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const smooth = (x: number) => x * x * (3 - 2 * x)

function cssColor(name: string): RGB {
  const hex = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const n = parseInt(hex.slice(1), 16)
  return Number.isFinite(n) ? [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] : [0.3, 0.87, 0.5]
}

export function startAsciiScene(canvas: HTMLCanvasElement, heroImage: string): SceneHandle | null {
  const created = AsciiRenderer.create(canvas)
  if (!created) return null
  const renderer: AsciiRenderer = created

  let paused = false
  let raf = 0
  let last = 0
  let time = 0
  let scroll = window.scrollY
  let velocity = 0
  let lastMove = 0
  let vw = 1
  let vh = 1
  let cellAspect = 1.8
  let hero: Uint8Array | null = null
  let heroHeight = 1
  let depth = new Float32Array(1)
  // Pixel ratio cap. Steps down once or twice on graphics chips that cannot keep up while scrolling.
  let sharpness = 1.5
  let slow = 0
  let box = [0, 0, 0, 0]
  const pointer = { x: -9, y: -9, tx: -9, ty: -9, power: 0 }

  // One seedable offset per point: scatters samples mid-morph so shapes dissolve, not stretch.
  const noise = new Float32Array(POINTS * 4)
  for (let i = 0; i < noise.length; i++) {
    const s = Math.sin(i * 127.1 + 311.7) * 43758.5453
    noise[i] = (s - Math.floor(s)) * 2 - 1
  }

  // ---- Scroll timeline: anime.js, with page pixels as its clock ----
  const state = { morph: 0, x: 0.5, y: 0.23, size: 0.15, glow: 1 }
  let timeline: ReturnType<typeof createTimeline> | null = null

  function buildTimeline() {
    timeline?.revert()
    const wide = vw >= 1024
    const size = wide ? 0.29 : 0.24
    Object.assign(state, { morph: 0, x: 0.5, y: wide ? (vh < 760 ? 0.18 : 0.23) : 0.19, size: wide ? (vh < 760 ? 0.09 : 0.13) : 0.16, glow: 1 })
    const tl = createTimeline({ autoplay: false, defaults: { ease: 'inOut(2)' } })
    let cursor = 1
    const to = (px: number, params: Record<string, number>) => {
      const start = cursor
      const end = Math.max(start + 1, px)
      tl.add(state, { ...params, duration: end - start }, start)
      cursor = end
    }
    const pageMax = Math.max(1, document.documentElement.scrollHeight - vh)
    STOPS.slice(1).forEach((stop, k) => {
      const el = document.getElementById(stop.id)
      if (!el) return
      const top = el.getBoundingClientRect().top + window.scrollY
      const gap = el.previousElementSibling?.classList.contains('ascii-gap') ? (el.previousElementSibling as HTMLElement).offsetHeight : 0
      const center = top - gap / 2 - vh / 2
      // Hold the previous shape until its section is nearly gone, take centre stage in the gap,
      // then stay centred and dim so the text stays readable.
      cursor = Math.max(cursor, center - vh * 0.62)
      to(Math.min(center, pageMax - vh * 0.3), { morph: k + 1, x: 0.5, y: 0.5, size: size * 1.1, glow: 1 })
      cursor += vh * 0.06
      to(Math.min(center + vh * 0.55, pageMax), { x: 0.5, y: 0.5, size, glow: 0.22 })
    })
    timeline = tl
  }

  // ---- Hero landscape: the site's own pixel art, read as brightness ----
  const image = new Image()
  image.decoding = 'async'
  image.onload = () => { sampleHero(); request() }
  image.src = heroImage

  function sampleHero() {
    if (!image.naturalWidth) return
    const el = document.getElementById('home')
    heroHeight = Math.max(1, el?.offsetHeight ?? vh)
    const rows = Math.max(1, Math.round((heroHeight / vh) * renderer.rows))
    const c = document.createElement('canvas')
    c.width = renderer.cols
    c.height = rows
    const g = c.getContext('2d', { willReadFrequently: true })
    if (!g) return
    const scale = Math.max(vw / image.naturalWidth, heroHeight / image.naturalHeight)
    const w = (image.naturalWidth * scale * c.width) / vw
    const h = (image.naturalHeight * scale * rows) / heroHeight
    g.drawImage(image, (c.width - w) / 2, (rows - h) * 0.7, w, h)
    const px = g.getImageData(0, 0, c.width, rows).data
    const out = new Uint8Array(c.width * rows)
    for (let i = 0; i < out.length; i++) {
      const v = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.6 + px[i * 4 + 2] * 0.1
      out[i] = v
    }
    // Stretch between the sky and the brightest stone, so the sky stays empty.
    const sorted = Uint8Array.from(out).sort()
    const low = sorted[Math.floor(sorted.length * 0.5)] + 2
    const high = Math.max(low + 1, sorted[Math.floor(sorted.length * 0.995)])
    for (let i = 0; i < out.length; i++) out[i] = Math.pow(clamp01((out[i] - low) / (high - low)), 0.8) * 255
    hero = out
  }

  function resize() {
    vw = document.documentElement.clientWidth
    vh = window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, sharpness)
    renderer.resize(vw, vh, vw < 640 ? 5.5 : vw < 1600 ? 7 : 8, dpr)
    cellAspect = (vh / renderer.rows) / (vw / renderer.cols)
    depth = new Float32Array(renderer.cols * renderer.rows)
    sampleHero()
    buildTimeline()
    request()
  }

  function refreshPalette() {
    renderer.setPalette([cssColor('--c-green'), cssColor('--c-ai'), cssColor('--c-game')])
    request()
  }

  function paint() {
    const { grid, cols, rows } = renderer
    grid.fill(0)
    depth.fill(-1e9)
    timeline?.seek(Math.max(0, scroll), true)

    // Landscape, scrolling with the page and dissolving as it leaves.
    const heroLeft = 1 - clamp01(scroll / (heroHeight * 0.85))
    if (hero && heroLeft > 0) {
      const shift = Math.round((scroll / vh) * rows * 0.75)
      const hRows = hero.length / cols
      // The scenery steps aside for the shape in front of it.
      const clearX = (Math.min(vw, vh * 1.25) * state.size * 1.15 * cols) / vw
      const clearY = (Math.min(vw, vh * 1.25) * state.size * 1.05 * rows) / vh
      for (let y = 0; y < rows; y++) {
        const sy = y + shift
        if (sy >= hRows) break
        for (let x = 0; x < cols; x++) {
          const v = hero[sy * cols + x]
          if (v < 8) continue
          if (Math.abs(x - state.x * cols) < clearX && Math.abs(y - state.y * rows) < clearY) continue
          const wave = 0.8 + 0.2 * Math.sin(x * 0.18 + time * 0.9 + Math.sin(sy * 0.23 + time * 0.5) * 2)
          const n = noise[(x * 31 + sy * 17) % noise.length] * 0.5 + 0.5
          if (n > heroLeft * 1.5) continue
          const i = (y * cols + x) * 4
          grid[i] = v * wave
          grid[i + 2] = (34 + v * 0.4) * heroLeft
        }
      }
    }

    // Shape: morph sample-by-sample between two neighbours.
    const m = Math.min(STOPS.length - 1, Math.max(0, state.morph))
    const ia = Math.floor(m)
    const ib = Math.min(STOPS.length - 1, ia + 1)
    const f = m - ia
    const A = getShape(STOPS[ia].shape).data
    const B = getShape(STOPS[ib].shape).data
    const tint = STOPS[ia].tint + (STOPS[ib].tint - STOPS[ia].tint) * f
    const tilt = (STOPS[ia].tilt ?? 0.12) * (1 - f) + (STOPS[ib].tilt ?? 0.12) * f
    // A full turn per morph lands every shape facing the reader again.
    const yaw = Math.sin(time * 0.45) * 0.55 + smooth(f) * Math.PI * 2
    const pitch = tilt + Math.sin(time * 0.31) * 0.1 + clamp01(Math.abs(velocity) / 3000) * 0.25 * Math.sign(velocity)
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
    const R = Math.min(vw, vh * 1.25) * state.size
    const ux = (R / vw) * cols
    const uy = (R / vh) * rows
    const ox = state.x * cols
    const oy = state.y * rows + Math.sin(time * 0.8) * 0.5
    const glow = state.glow
    const px = pointer.x * cols
    const py = pointer.y * rows
    const burst = Math.sin(f * Math.PI)
    box = [cols, rows, 0, 0]
    for (let i = 0; i < POINTS; i++) {
      const k = i * 6
      const j = i * 4
      const local = smooth(clamp01(f * 1.7 - (noise[j + 3] * 0.5 + 0.5) * 0.7))
      const sc = burst * 0.55
      const x0 = A[k] + (B[k] - A[k]) * local + noise[j] * sc
      const y0 = A[k + 1] + (B[k + 1] - A[k + 1]) * local + noise[j + 1] * sc
      const z0 = A[k + 2] + (B[k + 2] - A[k + 2]) * local + noise[j + 2] * sc
      const nx0 = A[k + 3] + (B[k + 3] - A[k + 3]) * local
      const ny0 = A[k + 4] + (B[k + 4] - A[k + 4]) * local
      const nz0 = A[k + 5] + (B[k + 5] - A[k + 5]) * local
      const x1 = x0 * cy + z0 * sy
      const z1 = -x0 * sy + z0 * cy
      const y1 = y0 * cp - z1 * sp
      const z2 = y0 * sp + z1 * cp
      const persp = 3.4 / (3.4 - z2)
      const gx = Math.round(ox + x1 * persp * ux)
      const gy = Math.round(oy - y1 * persp * uy)
      if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue
      const cell = gy * cols + gx
      if (z2 < depth[cell]) continue
      depth[cell] = z2
      if (gx < box[0]) box[0] = gx
      if (gy < box[1]) box[1] = gy
      if (gx > box[2]) box[2] = gx
      if (gy > box[3]) box[3] = gy
      const nx1 = nx0 * cy + nz0 * sy
      const nz1 = -nx0 * sy + nz0 * cy
      const ny1 = ny0 * cp - nz1 * sp
      const nz2 = ny0 * sp + nz1 * cp
      const flat = Math.abs(nz2)
      const light = Math.max(0, nx1 * -0.45 + ny1 * 0.6 + nz2 * 0.66)
      let lum = 0.17 + Math.pow(light, 1.3) * 0.82 + Math.pow(1 - flat, 3) * 0.16
      lum *= 0.75 + 0.25 * clamp01((z2 + 1) / 2)
      const g = cell * 4
      grid[g] = clamp01(lum) * 255
      grid[g + 1] = clamp01(tint + (light - 0.5) * 0.12) * 255
      grid[g + 2] = clamp01(glow * (0.55 + lum * 0.6)) * 255
    }

    // Close pinholes between samples: an empty cell with filled neighbours takes their average.
    if (burst < 0.4) {
      for (let pass = 0; pass < 2; pass++) {
        for (let y = Math.max(1, box[1]); y < Math.min(rows - 1, box[3] + 1); y++) {
          for (let x = Math.max(1, box[0]); x < Math.min(cols - 1, box[2] + 1); x++) {
            const c = y * cols + x
            if (depth[c] > -1e8) continue
            let n = 0, lum = 0, hue = 0, alpha = 0, z = 0
            for (const d of [c - 1, c + 1, c - cols, c + cols]) {
              if (depth[d] < -1e8) continue
              n++
              lum += grid[d * 4]; hue += grid[d * 4 + 1]; alpha += grid[d * 4 + 2]; z += depth[d]
            }
            if (n < 3) continue
            grid[c * 4] = lum / n
            grid[c * 4 + 1] = hue / n
            grid[c * 4 + 2] = alpha / n
            depth[c] = z / n
          }
        }
      }
    }

    // Pointer ripple: a soft lens that brightens whatever is under it.
    if (pointer.power > 0.02) {
      const rad = 9
      for (let y = Math.max(0, Math.floor(py - rad)); y < Math.min(rows, py + rad); y++) {
        for (let x = Math.max(0, Math.floor(px - rad * 2)); x < Math.min(cols, px + rad * 2); x++) {
          const d = Math.hypot((x - px) / cellAspect, y - py) / rad
          if (d >= 1) continue
          const g = (y * cols + x) * 4
          const a = (1 - d) * (1 - d) * pointer.power
          const ring = 0.5 + 0.5 * Math.sin(d * 9 - time * 5)
          grid[g] = Math.max(grid[g], ring * a * 150)
          grid[g + 2] = Math.min(255, Math.max(grid[g + 2] * (1 + a * 0.6), a * 110))
        }
      }
    }
    renderer.draw()
  }

  function frame(now: number) {
    raf = 0
    if (paused || document.hidden) { last = 0; return }
    const still = isMotionReduced()
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60
    const target = window.scrollY
    const moving = Math.abs(target - scroll) > 0.4 || pointer.power > 0.03
    if (moving) lastMove = now
    // Full frame rate while things move; the idle turntable only needs ~24 fps.
    if (last && now - lastMove > 400 && now - last < 40) { request(); return }
    if (last && moving && sharpness > 1) {
      const ms = now - last
      slow = Math.max(0, slow + (ms > 24 && ms < 200 ? 1 : -0.4))
      if (slow > 10) {
        slow = 0
        sharpness = sharpness > 1.25 ? 1.2 : 1
        queueResize()
      }
    }
    last = now
    const prev = scroll
    scroll = still ? target : scroll + (target - scroll) * (1 - Math.exp(-dt * 11))
    if (Math.abs(target - scroll) < 0.4) scroll = target
    velocity += ((scroll - prev) / dt - velocity) * Math.min(1, dt * 8)
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 10)
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 10)
    pointer.power = Math.max(0, pointer.power - dt * 0.7)
    if (!still) time += dt
    paint()
    if (!still) request()
  }
  function request() {
    if (!raf && !paused && !document.hidden) raf = requestAnimationFrame(frame)
  }

  const onScroll = () => request()
  const onPointer = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || isMotionReduced()) return
    pointer.tx = e.clientX / vw
    pointer.ty = e.clientY / vh
    if (pointer.x < -1) { pointer.x = pointer.tx; pointer.y = pointer.ty }
    pointer.power = 1
  }
  const onVisible = () => { last = 0; request() }
  let settle = 0
  const queueResize = () => { window.clearTimeout(settle); settle = window.setTimeout(resize, 120) }
  // Phones fire resize when the address bar hides; only a new width or a big change matters.
  const onResize = () => {
    if (document.documentElement.clientWidth !== vw || Math.abs(window.innerHeight - vh) > 140) queueResize()
  }
  // Filters, fonts and images change the page height, which moves every scroll stop.
  let pageHeight = 0
  const observer = new ResizeObserver(() => {
    const h = document.body.scrollHeight
    if (Math.abs(h - pageHeight) < 4) return
    pageHeight = h
    window.clearTimeout(settle)
    settle = window.setTimeout(() => { buildTimeline(); request() }, 120)
  })

  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('pointermove', onPointer, { passive: true })
  window.addEventListener('resize', onResize)
  document.addEventListener('visibilitychange', onVisible)
  const stopMotion = onMotionChange(onVisible)
  observer.observe(document.body)
  refreshPalette()
  resize()
  // Glyphs are baked from the web font, so bake again once it is really there.
  void document.fonts?.load('600 16px "JetBrains Mono"').then(() => { if (raf || !paused) resize() })

  return {
    setPaused(next) {
      paused = next
      last = 0
      if (!next) request()
    },
    refreshPalette,
    dispose() {
      paused = true
      cancelAnimationFrame(raf)
      window.clearTimeout(settle)
      observer.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVisible)
      stopMotion()
      image.onload = null
      timeline?.revert()
      renderer.dispose()
    },
  }
}

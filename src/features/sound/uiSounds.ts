/**
 * Interface sounds, made in the browser: short sine notes and a touch of filtered noise.
 * Nothing downloads. All notes come from one scale, so quick clicks never clash.
 */
export type UiSound = 'hover' | 'tap' | 'nav' | 'open' | 'close' | 'on' | 'off'

interface Note {
  /** Start and end pitch in Hz. */
  from: number
  to?: number
  at?: number
  length: number
  peak: number
}

const SOUNDS: Record<UiSound, { notes: Note[]; tick?: number }> = {
  hover: { notes: [{ from: 1175, length: 0.035, peak: 0.012 }] },
  tap: { notes: [{ from: 587, to: 440, length: 0.07, peak: 0.07 }], tick: 0.035 },
  nav: { notes: [{ from: 440, length: 0.08, peak: 0.05 }, { from: 659, at: 0.045, length: 0.12, peak: 0.045 }], tick: 0.02 },
  open: { notes: [{ from: 392, length: 0.12, peak: 0.05 }, { from: 587, at: 0.05, length: 0.14, peak: 0.045 }, { from: 784, at: 0.1, length: 0.2, peak: 0.035 }] },
  close: { notes: [{ from: 587, length: 0.09, peak: 0.045 }, { from: 392, at: 0.05, length: 0.14, peak: 0.045 }] },
  on: { notes: [{ from: 523, length: 0.07, peak: 0.05 }, { from: 784, at: 0.06, length: 0.13, peak: 0.05 }] },
  off: { notes: [{ from: 523, length: 0.07, peak: 0.05 }, { from: 349, at: 0.06, length: 0.13, peak: 0.05 }] },
}

let ctx: AudioContext | null = null
let out: AudioNode | null = null
let noise: AudioBuffer | null = null

/** Browsers only allow sound after a click, tap or key press; call this from one. */
export function unlockSound() {
  if (!ctx) {
    if (!('AudioContext' in window)) return
    ctx = new AudioContext({ latencyHint: 'interactive' })
    // Rounds off the top end so nothing sounds sharp on laptop speakers.
    const soften = ctx.createBiquadFilter()
    soften.type = 'lowpass'
    soften.frequency.value = 3200
    soften.connect(ctx.destination)
    out = soften
    noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.03), ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  if (ctx.state === 'suspended') void ctx.resume()
}

function envelope(c: AudioContext, start: number, peak: number, length: number): GainNode {
  const gain = c.createGain()
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.006)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.006 + length)
  if (out) gain.connect(out)
  return gain
}

export function playUi(name: UiSound) {
  // A hover before the first click has no permission to sound yet.
  if (!ctx || !out || (name === 'hover' && ctx.state !== 'running')) return
  const sound = SOUNDS[name]
  const now = ctx.currentTime + 0.005
  // A hair of pitch variation keeps repeated clicks from sounding mechanical.
  const drift = 0.98 + Math.random() * 0.04
  for (const note of sound.notes) {
    const start = now + (note.at ?? 0)
    const osc = ctx.createOscillator()
    osc.frequency.setValueAtTime(note.from * drift, start)
    if (note.to) osc.frequency.exponentialRampToValueAtTime(note.to * drift, start + note.length)
    osc.connect(envelope(ctx, start, note.peak, note.length))
    osc.start(start)
    osc.stop(start + note.length + 0.03)
  }
  if (sound.tick) {
    const src = ctx.createBufferSource()
    src.buffer = noise
    src.connect(envelope(ctx, now, sound.tick, 0.018))
    src.start(now)
  }
}

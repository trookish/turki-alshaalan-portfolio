/**
 * Point-sampled 3D shapes for the ASCII scene. Every shape has exactly POINTS samples with a
 * surface normal, so any shape can morph into any other by interpolating sample i to sample i.
 */
export const POINTS = 6000

export interface Shape {
  /** x, y, z, nx, ny, nz per point */
  data: Float32Array
}

export type ShapeName =
  | 'laptop' | 'code' | 'rocket' | 'lens' | 'cap' | 'network' | 'medal' | 'trophy' | 'plane'

type Vec = [number, number, number]
type Sampler = (r: () => number) => [Vec, Vec]
interface Part { area: number; sample: Sampler }

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

const TAU = Math.PI * 2
const norm = (v: Vec): Vec => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const rot = (v: Vec, ax: number, ay: number, az: number): Vec => {
  let [x, y, z] = v
  let c = Math.cos(ax), s = Math.sin(ax)
  ;[y, z] = [y * c - z * s, y * s + z * c]
  c = Math.cos(ay); s = Math.sin(ay)
  ;[x, z] = [x * c + z * s, -x * s + z * c]
  c = Math.cos(az); s = Math.sin(az)
  ;[x, y] = [x * c - y * s, x * s + y * c]
  return [x, y, z]
}

/** Move and rotate a part. */
function at(part: Part, p: Vec, r: Vec = [0, 0, 0]): Part {
  return {
    area: part.area,
    sample: (rand) => {
      const [v, n] = part.sample(rand)
      const q = rot(v, ...r)
      return [[q[0] + p[0], q[1] + p[1], q[2] + p[2]], rot(n, ...r)]
    },
  }
}

const box = (w: number, h: number, d: number): Part => {
  const faces = [w * h, w * h, w * d, w * d, h * d, h * d]
  const total = faces.reduce((a, b) => a + b, 0)
  return {
    area: total,
    sample: (r) => {
      let k = r() * total
      let f = 0
      while (f < 5 && k > faces[f]) k -= faces[f++]
      const u = r() - 0.5, v = r() - 0.5
      const s = f % 2 ? -1 : 1
      if (f < 2) return [[u * w, v * h, (s * d) / 2], [0, 0, s]]
      if (f < 4) return [[u * w, (s * h) / 2, v * d], [0, s, 0]]
      return [[(s * w) / 2, u * h, v * d], [s, 0, 0]]
    },
  }
}

const ellipsoid = (rx: number, ry: number, rz: number): Part => ({
  area: 4 * Math.PI * Math.pow((Math.pow(rx * ry, 1.6) + Math.pow(rx * rz, 1.6) + Math.pow(ry * rz, 1.6)) / 3, 1 / 1.6),
  sample: (r) => {
    const z = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - z * z)
    const d: Vec = [q * Math.cos(a), z, q * Math.sin(a)]
    return [[d[0] * rx, d[1] * ry, d[2] * rz], norm([d[0] / rx, d[1] / ry, d[2] / rz])]
  },
})

/** Surface of revolution about Y through [radius, y] points, listed top to bottom. */
function lathe(profile: [number, number][]): Part {
  const segs = profile.slice(1).map((b, i) => {
    const a = profile[i]
    return { a, b, area: Math.PI * (a[0] + b[0]) * Math.hypot(b[0] - a[0], b[1] - a[1]) }
  })
  const total = segs.reduce((n, s) => n + s.area, 0)
  return {
    area: total,
    sample: (r) => {
      let k = r() * total
      let i = 0
      while (i < segs.length - 1 && k > segs[i].area) k -= segs[i++].area
      const { a, b } = segs[i]
      const t = r(), t2 = r() * TAU
      const rad = a[0] + (b[0] - a[0]) * t
      const ny = b[0] - a[0], nr = a[1] - b[1]
      return [[rad * Math.cos(t2), a[1] + (b[1] - a[1]) * t, rad * Math.sin(t2)], norm([nr * Math.cos(t2), ny, nr * Math.sin(t2)])]
    },
  }
}

const torus = (R: number, q: number, arc = TAU): Part => ({
  area: arc * R * TAU * q,
  sample: (r) => {
    const a = r() * arc, b = r() * TAU
    const n: Vec = [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)]
    return [[R * Math.cos(a) + n[0] * q, R * Math.sin(a) + n[1] * q, n[2] * q], n]
  },
})

/** Straight rod between two points. */
function rod(a: Vec, b: Vec, q: number, weight = 1): Part {
  const d: Vec = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len = Math.hypot(...d)
  const w = norm(d)
  const h: Vec = Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const u = norm([w[1] * h[2] - w[2] * h[1], w[2] * h[0] - w[0] * h[2], w[0] * h[1] - w[1] * h[0]])
  const v: Vec = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]]
  return {
    area: len * TAU * q * weight,
    sample: (r) => {
      const t = r(), g = r() * TAU, c = Math.cos(g), s = Math.sin(g)
      const n: Vec = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s]
      return [[a[0] + d[0] * t + n[0] * q, a[1] + d[1] * t + n[1] * q, a[2] + d[2] * t + n[2] * q], n]
    },
  }
}

/** Flat triangle, lit from both sides. */
function tri(a: Vec, b: Vec, c: Vec): Part {
  const e: Vec = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const f: Vec = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const x: Vec = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
  const n = norm(x)
  return {
    area: Math.hypot(...x) / 2,
    sample: (r) => {
      let u = r(), v = r()
      if (u + v > 1) { u = 1 - u; v = 1 - v }
      return [[a[0] + e[0] * u + f[0] * v, a[1] + e[1] * u + f[1] * v, a[2] + e[2] * u + f[2] * v], n]
    },
  }
}

const weighted = (part: Part, k: number): Part => ({ ...part, area: part.area * k })

const PARTS: Record<ShapeName, () => Part[]> = {
  // An open laptop with a prompt on it: the one tool every role here shares
  laptop: () => {
    const screen = (part: Part, x: number, y: number, k = 1) => weighted(at(part, [x, 0.32 + y, 0]), k)
    return [
      screen(box(1.78, 0.1, 0.1), 0, 0.56), screen(box(1.78, 0.1, 0.1), 0, -0.56),
      screen(box(0.1, 1.2, 0.1), -0.86, 0), screen(box(0.1, 1.2, 0.1), 0.86, 0),
      weighted(rod([-0.6, 0.62, 0], [-0.36, 0.42, 0], 0.055), 1.8),
      weighted(rod([-0.36, 0.42, 0], [-0.6, 0.22, 0], 0.055), 1.8),
      screen(box(0.36, 0.09, 0.09), -0.02, -0.12, 1.6),
      screen(box(0.42, 0.08, 0.08), 0.38, 0.24, 1.5),
      screen(box(0.26, 0.08, 0.08), 0.46, 0.06, 1.5),
      weighted(at(box(1.9, 0.08, 0.62), [0, -0.38, 0.3], [0.12, 0, 0]), 0.8),
    ]
  },
  code: () => {
    const bar = (a: [number, number], b: [number, number]) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      return at(box(len + 0.12, 0.17, 0.26), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0], [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])])
    }
    return [
      bar([-0.5, 0.55], [-1.05, 0]), bar([-1.05, 0], [-0.5, -0.55]),
      bar([0.5, 0.55], [1.05, 0]), bar([1.05, 0], [0.5, -0.55]),
      bar([0.2, 0.75], [-0.2, -0.75]),
    ]
  },
  rocket: () => [
    lathe([[0.02, 1.15], [0.16, 0.95], [0.29, 0.62], [0.34, 0.2], [0.33, -0.3], [0.24, -0.62], [0.16, -0.66], [0.24, -0.84]]),
    weighted(at(torus(0.14, 0.045), [0, 0.42, 0.32], [-0.15, 0, 0]), 2.5),
    ...[0, 1, 2].map((i) => {
      const a = (i / 3) * TAU + 0.5
      const p = (r: number, y: number): Vec => [Math.cos(a) * r, y, Math.sin(a) * r]
      return weighted(tri(p(0.28, 0.02), p(0.72, -0.8), p(0.24, -0.55)), 1.6)
    }),
    weighted(lathe([[0.17, -0.9], [0.13, -1.05], [0.02, -1.35]]), 0.8),
  ],
  // Quality assurance: a magnifier with a tick inside
  lens: () => [
    at(torus(0.62, 0.095), [-0.14, 0.22, 0]),
    weighted(at(rod([0.32, -0.24, 0], [0.98, -0.9, 0], 0.115), [0, 0, 0]), 1.2),
    weighted(rod([-0.42, 0.2, 0], [-0.2, -0.02, 0], 0.065), 1.8),
    weighted(rod([-0.2, -0.02, 0], [0.2, 0.46, 0], 0.065), 1.8),
  ],
  cap: () => [
    at(box(1.35, 0.07, 1.35), [0, 0.3, 0], [0, Math.PI / 4, 0]),
    lathe([[0.5, 0.26], [0.52, -0.16], [0.46, -0.24]]),
    weighted(rod([0, 0.35, 0], [0.86, 0.33, 0.12], 0.025), 2.5),
    weighted(rod([0.86, 0.33, 0.12], [0.88, -0.28, 0.13], 0.025), 2.5),
    weighted(at(ellipsoid(0.075, 0.17, 0.075), [0.88, -0.42, 0.13]), 2.5),
  ],
  network: () => {
    const layers = [3, 5, 5, 2]
    const nodes = layers.map((n, l) => Array.from({ length: n }, (_, i): Vec => [
      (l - 1.5) * 0.66, (i - (n - 1) / 2) * 0.4, Math.sin(i * 2.1 + l * 1.3) * 0.34,
    ]))
    const parts: Part[] = nodes.flat().map((p) => weighted(at(ellipsoid(0.105, 0.105, 0.105), p), 2.4))
    for (let l = 0; l < 3; l++) for (const a of nodes[l]) for (const b of nodes[l + 1]) parts.push(rod(a, b, 0.009, 1.1))
    return parts
  },
  medal: () => [
    at(lathe([[0.001, 0.09], [0.5, 0.09], [0.55, 0.04], [0.55, -0.04], [0.5, -0.09], [0.001, -0.09]]), [0, -0.32, 0], [Math.PI / 2, 0, 0]),
    weighted(at(torus(0.4, 0.035), [0, -0.32, 0.1]), 1.6),
    ...Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * TAU + Math.PI / 2
      const s = 0.62, p = (g: number, r: number): Vec => [Math.cos(g) * r, -0.32 + Math.sin(g) * r, 0.14]
      return weighted(tri(p(a, 0.3), p(a + s, 0.12), p(a - s, 0.12)), 3)
    }),
    at(box(0.24, 0.95, 0.05), [-0.24, 0.58, -0.02], [0, 0, 0.42]),
    at(box(0.24, 0.95, 0.05), [0.24, 0.58, 0.02], [0, 0, -0.42]),
  ],
  trophy: () => [
    lathe([[0.56, 0.82], [0.55, 0.45], [0.42, 0.1], [0.18, -0.14], [0.08, -0.24], [0.08, -0.5], [0.24, -0.6], [0.26, -0.68]]),
    at(torus(0.29, 0.05, Math.PI), [0.52, 0.46, 0], [0, 0, -Math.PI / 2]),
    at(torus(0.29, 0.05, Math.PI), [-0.52, 0.46, 0], [0, 0, Math.PI / 2]),
    at(box(0.72, 0.26, 0.72), [0, -0.82, 0]),
    weighted(torus(0.001, 0.001), 0.001),
  ],
  plane: () => [
    tri([1.05, 0.3, 0], [-0.95, 0.38, 0.62], [-0.62, 0.12, 0.08]),
    tri([1.05, 0.3, 0], [-0.95, 0.38, -0.62], [-0.62, 0.12, -0.08]),
    tri([1.05, 0.3, 0], [-0.62, 0.12, 0.08], [-0.78, -0.42, 0]),
    tri([1.05, 0.3, 0], [-0.62, 0.12, -0.08], [-0.78, -0.42, 0]),
  ],
}

const cache = new Map<ShapeName, Shape>()

export function getShape(name: ShapeName): Shape {
  const hit = cache.get(name)
  if (hit) return hit
  const parts = PARTS[name]()
  const total = parts.reduce((n, p) => n + p.area, 0)
  const rand = rng(name.length * 7919 + name.charCodeAt(0) * 131)
  const data = new Float32Array(POINTS * 6)
  let i = 0
  let acc = 0
  parts.forEach((part, k) => {
    acc += part.area
    const end = k === parts.length - 1 ? POINTS : Math.min(POINTS, Math.round((acc / total) * POINTS))
    for (; i < end; i++) {
      const [p, n] = part.sample(rand)
      data.set([p[0], p[1], p[2], n[0], n[1], n[2]], i * 6)
    }
  })
  const shape = { data }
  cache.set(name, shape)
  return shape
}

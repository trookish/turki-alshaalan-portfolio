/**
 * Geometry, textures and cloth for the fighters. Everything is generated, so the game ships no
 * model files and still builds in node for the tests.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** Merge [geometry, position, rotation, scale] pieces into one buffer. */
export function fuse(pieces) {
    const list = pieces.map(([geometry, position, rotation, scale]) => {
        const g = geometry.index ? geometry.toNonIndexed() : geometry;
        for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(key)) g.deleteAttribute(key);
        _p.set(...(position || [0, 0, 0]));
        _q.setFromEuler(_e.set(...(rotation || [0, 0, 0])));
        _s.set(...(scale || [1, 1, 1]));
        g.applyMatrix4(_m.compose(_p, _q, _s));
        if (g !== geometry) geometry.dispose();
        return g;
    });
    const merged = mergeGeometries(list, false);
    list.forEach((g) => g.dispose());
    return merged;
}

/** Turned (lathed) plate from [radius, y] points, top to bottom, with a smooth surface. */
export function turned(points, segments = 18) {
    const curve = new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y)));
    // Lathe normals point outward when the profile climbs.
    return new THREE.LatheGeometry(curve.getPoints(points.length * 3).reverse().map((p) => new THREE.Vector2(Math.max(0.001, p.x), p.y)), segments);
}

/** Tapered horn, tassel or bar swept along a curve. */
export function ribbon(points, radius, taper = 0.25) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const steps = 14;
    const sides = 7;
    const g = new THREE.TubeGeometry(curve, steps, radius, sides, false);
    const pos = g.attributes.position;
    for (let i = 0; i <= steps; i++) {
        const c = curve.getPointAt(i / steps);
        const symmetric = points[0][0] === -points[points.length - 1][0] && points[0][0] !== 0;
        const k = symmetric ? 1 - 0.35 * Math.abs(i / steps - 0.5) * 2 : 1 - (1 - taper) * Math.pow(i / steps, 1.4);
        for (let j = 0; j <= sides; j++) {
            const n = i * (sides + 1) + j;
            _p.fromBufferAttribute(pos, n).sub(c).multiplyScalar(k).add(c);
            pos.setXYZ(n, _p.x, _p.y, _p.z);
        }
    }
    g.computeVertexNormals();
    return g;
}

/** Breastplate with a keeled front, a drawn-in waist and room for the ribcage. */
export function cuirass(isBoss) {
    const g = turned([[0.105, 0.6], [0.165, 0.56], [0.205, 0.46], [0.204, 0.36], [0.18, 0.24], [0.155, 0.14], [0.168, 0.1]], 32);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        let z = pos.getZ(i) * 0.8;
        const chest = Math.exp(-Math.pow((y - 0.4) / 0.13, 2));
        if (z > 0) {
            z *= 1 + 0.16 * chest;
            z += Math.exp(-Math.pow(x / 0.035, 2)) * (isBoss ? 0.03 : 0.02);          // keel
            z -= Math.exp(-Math.pow((Math.abs(x) - 0.1) / 0.02, 2)) * 0.007 * chest;    // fluting
        } else z *= 1 + 0.08 * chest;
        pos.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
}

/** Slightly bowed plate, for tassets. */
export function plateCurve(w, h, bow) {
    const g = new THREE.BoxGeometry(w, h, 0.012, 8, 4, 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const taper = 1 - 0.22 * (0.5 - y / h);
        pos.setXYZ(i, x * taper, y - Math.pow(Math.abs(x) / w, 2) * 0.05, pos.getZ(i) - x * x * (bow / (w * w)) * 0.45);
    }
    g.computeVertexNormals();
    return g;
}

export function drape(w, h) {
    const g = new THREE.PlaneGeometry(w, h, 8, 4);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        pos.setZ(i, Math.cos((x / w) * Math.PI * 3) * 0.008 - x * x * 1.4);
    }
    g.computeVertexNormals();
    return g;
}

/** Diamond-section blade; the Warden's is notched like a sword that has met many shields. */
export function bladeShape(width, reach, notched) {
    const rows = 26;
    const positions = [];
    const uvs = [];
    const ring = (i) => {
        const t = i / rows;
        const y = -0.07 - t * (reach - 0.07);
        let w = width * (1 - 0.32 * t);
        if (t > 0.86) w *= Math.max(0.001, 1 - (t - 0.86) / 0.14);
        const bite = notched && i > 3 && i < rows - 4 ? ((i * 7) % 5 === 0 ? 0.76 : 1) : 1;
        const d = 0.011 * (notched ? 1.5 : 1) * (1 - 0.5 * t) * (t > 0.86 ? Math.max(0.05, 1 - (t - 0.86) / 0.14) : 1);
        return [[-w * bite, y, 0], [0, y, d], [w, y, 0], [0, y, -d]];
    };
    for (let i = 0; i < rows; i++) {
        const a = ring(i);
        const b = ring(i + 1);
        for (let k = 0; k < 4; k++) {
            const n = (k + 1) % 4;
            for (const v of [a[k], b[k], b[n], a[k], b[n], a[n]]) {
                positions.push(...v);
                uvs.push(v[0] * 4, v[1]);
            }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return g;
}

const bowZ = (x, y) => 0.045 - x * x * 1.35 - y * y * 0.12;

export function shieldFace(outline) {
    const points = new THREE.CatmullRomCurve3(outline.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'catmullrom', 0.25).getPoints(40);
    const rings = 5;
    const positions = [];
    const uvs = [];
    const at = (r, i) => {
        const p = points[i % 40];
        const k = r / rings;
        return [p.x * k, p.y * k];
    };
    const push = ([x, y], back) => { positions.push(x, y, bowZ(x, y) - (back ? 0.018 : 0)); uvs.push(x + 0.5, y + 0.5); };
    for (const back of [false, true]) {
        for (let r = 0; r < rings; r++) {
            for (let i = 0; i < 40; i++) {
                const q = [at(r, i), at(r + 1, i), at(r + 1, i + 1), at(r, i + 1)];
                const order = back ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
                for (const n of order) push(q[n], back);
            }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    // The outline runs clockwise, so make sure the front really faces forward.
    if (g.attributes.normal.getZ(300) < 0) {
        const n = g.attributes.normal;
        for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i += 3) {
            const a = [p.getX(i), p.getY(i), p.getZ(i)];
            p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1));
            p.setXYZ(i + 1, ...a);
        }
    }
    return g;
}

export function shieldRim(outline) {
    const curve = new THREE.CatmullRomCurve3(outline.map(([x, y]) => new THREE.Vector3(x, y, bowZ(x, y) - 0.008)), true, 'catmullrom', 0.25);
    return new THREE.TubeGeometry(curve, 48, 0.014, 6, true);
}

// ---------------------------------------------------------------- textures

function hash(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
}
/** Value noise that tiles every `n` cells. */
function noise(u, v, n) {
    const x = u * n;
    const y = v * n;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const h = (a, b) => hash((a + n) % n, (b + n) % n);
    const top = h(ix, iy) + (h(ix + 1, iy) - h(ix, iy)) * sx;
    const bottom = h(ix, iy + 1) + (h(ix + 1, iy + 1) - h(ix, iy + 1)) * sx;
    return top + (bottom - top) * sy;
}
function texture(size, fn, { srgb = false } = {}) {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const c = fn(x / size, y / size, x, y);
            for (let k = 0; k < 4; k++) data[(y * size + x) * 4 + k] = Math.round(Math.min(1, Math.max(0, c[k])) * 255);
        }
    }
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
}

let steel = null;
/** Hammered, scratched plate: a normal map and a matching roughness map. */
export function steelMaps() {
    if (steel) return steel;
    const size = 128;
    const height = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const u = x / size;
            const v = y / size;
            height[y * size + x] = noise(u, v, 8) * 0.55 + noise(u, v, 20) * 0.3 + noise(u, v, 64) * 0.12;
        }
    }
    for (let k = 0; k < 46; k++) {       // scratches
        let x = hash(k, 1) * size;
        let y = hash(k, 2) * size;
        const a = hash(k, 3) * Math.PI * 2;
        const length = 10 + hash(k, 4) * 34;
        for (let i = 0; i < length; i++) {
            height[(((y | 0) + size) % size) * size + (((x | 0) + size) % size)] -= 0.16;
            x += Math.cos(a);
            y += Math.sin(a);
        }
    }
    const h = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
    steel = {
        normal: texture(size, (_u, _v, x, y) => {
            const dx = (h(x - 1, y) - h(x + 1, y)) * 1.6;
            const dy = (h(x, y - 1) - h(x, y + 1)) * 1.6;
            const l = Math.hypot(dx, dy, 1);
            return [dx / l * 0.5 + 0.5, dy / l * 0.5 + 0.5, 1 / l * 0.5 + 0.5, 1];
        }),
        rough: texture(size, (u, v, x, y) => {
            const r = 0.62 + noise(u, v, 12) * 0.38 + (0.5 - h(x, y)) * 0.25;
            return [1, r, 1, 1];
        }),
    };
    steel.normal.repeat.set(2, 2);
    steel.rough.repeat.set(2, 2);
    return steel;
}

/** Woven cloth with a torn hem cut out through alpha. */
export function clothTexture(color, tatter) {
    const c = color.clone().convertLinearToSRGB();
    const t = texture(128, (u, v) => {
        const weave = 0.86 + 0.14 * Math.sin(u * 400) * Math.sin(v * 400);
        const dirt = 0.72 + noise(u, v, 9) * 0.5;
        const hem = v;                                                  // 0 at the hem
        const tear = (noise(u, 0.3, 16) * 0.6 + noise(u, 0.7, 40) * 0.4) * tatter;
        const hole = tatter > 0.2 && hem < 0.5 && noise(u, v, 13) > 0.83 ? 0 : 1;
        const singe = 0.35 + 0.65 * Math.min(1, Math.max(0, (hem - tear) * 5));
        const k = weave * dirt * (tatter > 0.2 ? singe : 1);
        return [c.r * k, c.g * k, c.b * k, hem < tear ? 0 : hole];
    }, { srgb: true });
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
}

let stone = null;
/** Worn flagstone: chipped, pitted, with polished patches that catch the moon. */
export function stoneMaps() {
    if (stone) return stone;
    const size = 256;
    const height = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const u = x / size;
            const v = y / size;
            const crack = Math.pow(1 - Math.abs(noise(u, v, 7) * 2 - 1), 14);
            height[y * size + x] = noise(u, v, 6) * 1.1 + noise(u, v, 18) * 0.4 + noise(u, v, 60) * 0.14 - crack * 0.35;
        }
    }
    const h = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
    stone = {
        normal: texture(size, (_u, _v, x, y) => {
            const dx = (h(x - 1, y) - h(x + 1, y)) * 1.9;
            const dy = (h(x, y - 1) - h(x, y + 1)) * 1.9;
            const l = Math.hypot(dx, dy, 1);
            return [dx / l * 0.5 + 0.5, dy / l * 0.5 + 0.5, 1 / l * 0.5 + 0.5, 1];
        }),
        rough: texture(size, (u, v) => {
            const damp = Math.min(1, Math.max(0, (noise(u, v, 4) * 0.7 + noise(u, v, 11) * 0.3 - 0.42) * 2.4));
            return [1, 0.9 - damp * 0.3, 1, 1];
        }),
    };
    stone.normal.repeat.set(4, 4);
    stone.rough.repeat.set(1.5, 1.5);
    return stone;
}

/** Unit block with knocked-off corners and uneven faces, for masonry. */
export function hewnBox() {
    const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const edges = [x, y, z].filter((c) => Math.abs(c) > 0.49).length;
        const j = hash(x * 3.1 + y * 7.7, z * 5.3 + x) - 0.5;
        const k = (edges === 3 ? 0.87 : edges === 2 ? 0.965 : 1.03) + j * 0.07;
        p.setXYZ(i, x * k, y * k, z * k);
    }
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    return flat;
}

let blobMap = null;
export function blobTexture() {
    blobMap ??= texture(64, (u, v) => {
        const d = Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 2);
        return [1, 1, 1, Math.pow(1 - d, 1.4)];
    });
    return blobMap;
}

/** Adds a coloured edge light so dark armour separates from a dark arena. */
export function withRim(material, color, strength) {
    const uniforms = { rimColor: { value: new THREE.Color(color) }, rimStrength: { value: strength } };
    material.userData.rim = uniforms;
    material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform vec3 rimColor;\nuniform float rimStrength;')
            .replace('#include <opaque_fragment>', `
                float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.2);
                outgoingLight += rimColor * rim * rimStrength * (0.45 + 0.55 * clamp(normal.y * 0.5 + 0.6, 0.0, 1.0));
                #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => 'rim';
    return material;
}

// ---------------------------------------------------------------- cloth

const COLS = 9;
const ROWS = 11;

/**
 * Verlet cape. It lives in world space, so running, rolling and spinning drag it naturally, and it
 * slides over the back and legs instead of cutting through them.
 */
export function createCape({ root, anchor, material, halfTop, halfHem, length, scale }) {
    const count = COLS * ROWS;
    const now = new Float32Array(count * 3);
    const old = new Float32Array(count * 3);
    const local = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);
    const index = [];
    const restX = new Float32Array(ROWS);
    for (let r = 0; r < ROWS; r++) {
        const k = r / (ROWS - 1);
        restX[r] = ((halfTop + (halfHem - halfTop) * k) * 2 / (COLS - 1)) * scale;
        for (let c = 0; c < COLS; c++) {
            uv[(r * COLS + c) * 2] = c / (COLS - 1);
            uv[(r * COLS + c) * 2 + 1] = 1 - k;
            if (r && c) {
                const a = r * COLS + c;
                index.push(a, a - COLS, a - 1, a - 1, a - COLS, a - COLS - 1);
            }
        }
    }
    const restY = (length / (ROWS - 1)) * scale;
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(local, 3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'cape-cloth';
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    root.add(mesh);

    const inverse = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const at = new THREE.Vector3();
    const front = new THREE.Vector3();
    const was = new THREE.Vector3();
    const drift = [0, 0, 0];      // how far the shoulders moved this step
    let ceiling = Infinity;
    const colliders = [];
    let ready = false;
    let time = 0;

    const pin = (c) => {
        const x = (c / (COLS - 1)) * 2 - 1;
        // The top edge wraps from shoulder to shoulder around the back of the neck.
        return v.set(x * halfTop, 0.012 * (1 - x * x), -0.045 * (1 - x * x) + 0.03 * x * x).applyMatrix4(anchor.matrixWorld);
    };

    function hang() {
        for (let c = 0; c < COLS; c++) {
            pin(c);
            for (let r = 0; r < ROWS; r++) {
                const i = (r * COLS + c) * 3;
                now[i] = old[i] = v.x;
                now[i + 1] = old[i + 1] = Math.max(0.03, v.y - r * restY);
                now[i + 2] = old[i + 2] = v.z;
            }
        }
        ready = true;
    }

    function link(a, b, rest) {
        const ia = a * 3;
        const ib = b * 3;
        const dx = now[ib] - now[ia];
        const dy = now[ib + 1] - now[ia + 1];
        const dz = now[ib + 2] - now[ia + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5;
        const wa = a < COLS ? 0 : 1;
        const wb = b < COLS ? 0 : 1;
        if (!(wa + wb)) return;
        const k = (d - rest) / d / (wa + wb);
        now[ia] += dx * k * wa; now[ia + 1] += dy * k * wa; now[ia + 2] += dz * k * wa;
        now[ib] -= dx * k * wb; now[ib + 1] -= dy * k * wb; now[ib + 2] -= dz * k * wb;
    }

    function step(h) {
        time += h;
        const gust = 0.9 + Math.sin(time * 0.9) * 0.5 + Math.sin(time * 2.3 + 1) * 0.3;
        for (let i = COLS; i < count; i++) {
            const k = i * 3;
            const flutter = Math.sin(time * 3.1 + i * 0.37) * 0.8;
            const ax = 1.1 * gust + flutter * 0.35;
            const az = 0.6 * gust + flutter * 0.4;
            for (let n = 0; n < 3; n++) {
                const x = now[k + n];
                let vel = (x - old[k + n]) * 0.965 + drift[n] * 0.019;
                if (vel > 0.4) vel = 0.4; else if (vel < -0.4) vel = -0.4;
                old[k + n] = x;
                now[k + n] = x + vel + (n === 1 ? -12 : n === 0 ? ax : az) * h * h;
            }
        }
        for (let pass = 0; pass < 4; pass++) {
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    const i = r * COLS + c;
                    if (r) link(i - COLS, i, restY);
                    if (c && r) link(i - 1, i, restX[r]);
                    if (c && r) link(i - COLS - 1, i, Math.hypot(restX[r], restY));
                }
            }
            for (let i = COLS; i < count; i++) {
                const k = i * 3;
                for (const s of colliders) {
                    const dx = now[k] - s.x;
                    const dy = now[k + 1] - s.y;
                    const dz = now[k + 2] - s.z;
                    const d2 = dx * dx + dy * dy + dz * dz;
                    if (d2 < s.r * s.r) {
                        const d = Math.sqrt(d2) || 1e-5;
                        const push = s.r / d;
                        now[k] = s.x + dx * push;
                        now[k + 1] = s.y + dy * push;
                        now[k + 2] = s.z + dz * push;
                    }
                }
                // It hangs behind the back: a sudden stop may lift it, but never through the chest.
                const ahead = (now[k] - at.x) * front.x + (now[k + 1] - at.y) * front.y + (now[k + 2] - at.z) * front.z
                    - (0.03 + 0.022 * Math.floor(i / COLS)) * scale;
                if (ahead > 0) {
                    now[k] -= front.x * ahead; now[k + 1] -= front.y * ahead; now[k + 2] -= front.z * ahead;
                    old[k] += (now[k] - old[k]) * 0.4; old[k + 1] += (now[k + 1] - old[k + 1]) * 0.4; old[k + 2] += (now[k + 2] - old[k + 2]) * 0.4;
                }
                if (now[k + 1] > ceiling) { now[k + 1] = ceiling; old[k + 1] = ceiling; }
                if (now[k + 1] < 0.025) { now[k + 1] = 0.025; old[k] += (now[k] - old[k]) * 0.5; old[k + 2] += (now[k + 2] - old[k + 2]) * 0.5; }
            }
        }
    }

    return {
        mesh,
        /** @param {{ node: THREE.Object3D, offset: number[], radius: number }[]} bodies spheres the cloth slides over */
        update(dt, bodies) {
            root.updateWorldMatrix(true, true);
            pin(COLS >> 1);
            at.setFromMatrixPosition(anchor.matrixWorld);
            front.setFromMatrixColumn(anchor.matrixWorld, 2).normalize();
            const mid = (COLS >> 1) * 3;
            if (!ready || Math.hypot(now[mid] - v.x, now[mid + 1] - v.y, now[mid + 2] - v.z) > 1.4 * scale) hang();
            colliders.length = 0;
            for (const b of bodies) {
                v.set(...b.offset).applyMatrix4(b.node.matrixWorld);
                colliders.push({ x: v.x, y: v.y, z: v.z, r: b.radius * scale });
            }
            const steps = dt > 0.02 ? 2 : 1;
            // Part of the air travels with him, so speed streams the cloth out behind and not over his head.
            for (let n = 0; n < 3; n++) drift[n] = ready && was.lengthSq() ? (at.getComponent(n) - was.getComponent(n)) / steps : 0;
            if (Math.hypot(drift[0], drift[1], drift[2]) > 0.4) drift[0] = drift[1] = drift[2] = 0;
            was.copy(at);
            ceiling = anchor.matrixWorld.elements[5] > 0.25 * scale ? at.y + 0.05 * scale : Infinity;
            for (let s = 1; s <= steps; s++) {
                for (let c = 0; c < COLS; c++) {
                    pin(c);
                    const i = c * 3;
                    now[i] += (v.x - now[i]) * (s / steps);
                    now[i + 1] += (v.y - now[i + 1]) * (s / steps);
                    now[i + 2] += (v.z - now[i + 2]) * (s / steps);
                }
                if (dt > 0) step(dt / steps);
            }
            inverse.copy(root.matrixWorld).invert();
            for (let i = 0; i < count; i++) {
                v.set(now[i * 3], now[i * 3 + 1], now[i * 3 + 2]).applyMatrix4(inverse).toArray(local, i * 3);
            }
            position.needsUpdate = true;
            geometry.computeVertexNormals();
        },
    };
}

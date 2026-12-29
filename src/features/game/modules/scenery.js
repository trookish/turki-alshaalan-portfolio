/**
 * The living ruin around the arena: ground, walls, statues, graves, trees, cloth, grass, candles, crows,
 * leaves and sky. Everything solid stands outside the ring; inside it there is only low grass and leaves.
 *
 * Repeated things are instanced and share materials. Wind on cloth, grass, chains and branches runs in the
 * vertex shader from one clock; only the crows and the loose leaves are moved on the CPU.
 */
import * as THREE from 'three';
import { clothTexture, fuse, hewnBox, ribbon, turned } from './armor.js';
import { fireMaterial } from './fire.js';

const TAU = Math.PI * 2;

export function buildScenery(scene, { isMobile = false, reducedMotion = false, lite = false } = {}) {
    const group = new THREE.Group();
    group.name = 'living-ruin';
    scene.add(group);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let seed = 4177;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const between = (a, b) => a + (b - a) * random();
    const some = (full, light, phone) => (isMobile ? phone : lite ? light : full);
    const polar = (angle, radius) => ({ x: Math.cos(angle) * radius, z: Math.sin(angle) * radius });
    const wind = { time: { value: 0 }, gust: { value: 0 } };

    /** Lambert surface moved by the wind; `move` edits `transformed` and can read `t`, `g` and `phase`. */
    const windy = (options, key, move) => {
        const material = new THREE.MeshLambertMaterial(options);
        material.onBeforeCompile = (shader) => {
            shader.uniforms.windTime = wind.time;
            shader.uniforms.windGust = wind.gust;
            shader.vertexShader = shader.vertexShader
                .replace('#include <common>', '#include <common>\nuniform float windTime, windGust;')
                .replace('#include <begin_vertex>', `#include <begin_vertex>
                float t = windTime; float g = 1.0 + windGust;
                float phase = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.53;
                ${move}`);
        };
        material.customProgramCacheKey = () => `wind-${key}`;
        return material;
    };
    const mesh = (name, geometry, material) => {
        const object = new THREE.Mesh(geometry, material);
        object.name = name;
        group.add(object);
        return object;
    };
    const batch = (name, geometry, material, list, tint = null, vary = 0.3) => {
        const object = new THREE.InstancedMesh(geometry, material, list.length);
        object.name = name;
        list.forEach((p, i) => {
            dummy.position.set(p.x || 0, p.y || 0, p.z || 0);
            dummy.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ');
            const s = p.s ?? 1;
            dummy.scale.set(p.sx ?? s, p.sy ?? s, p.sz ?? s);
            dummy.updateMatrix();
            object.setMatrixAt(i, dummy.matrix);
            if (tint !== null || p.tint !== undefined) object.setColorAt(i, color.set(p.tint ?? tint).multiplyScalar(1 - vary / 2 + random() * vary));
        });
        object.computeBoundingSphere();
        group.add(object);
        return object;
    };
    /** Rotation that turns an object's +Z toward the middle of the ring. */
    const inward = (p) => Math.atan2(-p.x, -p.z);

    // ---------------------------------------------------------------- ground
    const rolling = (x, z) => Math.sin(x * 0.21 + 1.3) * Math.cos(z * 0.17) * 0.5 + Math.sin(x * 0.07 - z * 0.09) * 0.8;
    const groundAt = (x, z) => {
        const r = Math.hypot(x, z);
        const rise = Math.min(1, Math.max(0, (r - 15.2) / 2.6));
        return -0.34 + rise * 0.26 + rolling(x, z) * Math.min(1, Math.max(0, (r - 19) / 16));
    };
    const ground = new THREE.RingGeometry(15.1, 82, isMobile ? 56 : 88, isMobile ? 12 : 20).rotateX(-Math.PI / 2);
    {
        const p = ground.attributes.position;
        const tint = new Float32Array(p.count * 3);
        const moss = new THREE.Color(0x39402f);
        for (let i = 0; i < p.count; i++) {
            // Rings are spaced tightly near the arena and stretch toward the hills.
            const r0 = Math.hypot(p.getX(i), p.getZ(i));
            const k = Math.pow(Math.max(0, r0 - 15.1) / 66.9, 2.1);
            const r = 15.1 + k * 66.9;
            const x = p.getX(i) / r0 * r;
            const z = p.getZ(i) / r0 * r;
            p.setXYZ(i, x, groundAt(x, z), z);
            const patch = Math.sin(x * 0.9 + z * 0.4) * Math.sin(z * 0.7 - x * 0.3) * 0.5 + 0.5;
            color.set(0x2b3133).lerp(moss, patch * 0.7).multiplyScalar(0.75 + random() * 0.4);
            color.toArray(tint, i * 3);
        }
        ground.setAttribute('color', new THREE.BufferAttribute(tint, 3));
        ground.computeVertexNormals();
    }
    mesh('burial-ground', ground, new THREE.MeshLambertMaterial({ vertexColors: true }));

    // ---------------------------------------------------------------- masonry in the middle distance
    const stone = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const block = isMobile ? new THREE.BoxGeometry(1, 1, 1) : hewnBox();
    const bricks = [];
    // Broken chapel walls: courses with a window gap and a ragged top. The bays toward the moon and the tree stay open.
    for (const [angle, radius, width, height] of [[0.26, 27, 7, 8], [0.95, 30, 8, 6], [1.62, 26, 6, 9], [2.35, 29, 9, 7], [3.05, 26, 6, 6], [3.7, 28, 7, 10], [5.55, 28, 7, 9]]) {
        const at = polar(angle, radius);
        const turn = inward(at);
        const across = { x: Math.cos(turn), z: -Math.sin(turn) };
        for (let row = 0; row < height; row++) {
            for (let c = 0; c < width; c++) {
                const u = (c + 0.5 + (row % 2) * 0.35) / width - 0.5;
                const window = Math.abs(u) < 0.17 && row >= 2 && row <= 5;
                const ragged = height * (0.62 + 0.38 * Math.sin(c * 1.9 + angle * 7));
                if (window || row > ragged) continue;
                bricks.push({ x: at.x + across.x * u * width * 1.25, z: at.z + across.z * u * width * 1.25, y: groundAt(at.x, at.z) + row * 0.98 + 0.2,
                    ry: turn + between(-0.04, 0.04), sx: 1.3, sy: 0.98, sz: 1.05 });
            }
        }
    }
    // Drums of a fallen column, and steps down from the ring.
    for (const [angle, radius, turn] of [[0.52, 21.4, 0.4], [2.6, 21.6, 1.9], [4.2, 22.4, 2.6]]) {
        const at = polar(angle, radius);
        for (let i = 0; i < 4; i++) bricks.push({ x: at.x + Math.cos(turn) * i * 1.12, z: at.z - Math.sin(turn) * i * 1.12, y: 0.3, ry: turn, rx: i * 0.7, sx: 1.0, sy: 0.95, sz: 0.95 });
    }
    batch('ruined-walls', block, stone, bricks, 0x59636c);

    // Hooded sentinels leaning on their swords. The broken ones have lost the head and one shoulder.
    const plinth = () => [new THREE.BoxGeometry(1.5, 0.7, 1.5), [0, 0.35, 0]];
    const robe = () => [turned([[0.24, 2.55], [0.42, 2.3], [0.4, 1.9], [0.36, 1.5], [0.5, 0.95], [0.62, 0.7]], isMobile ? 8 : 12), [0, 0, 0], null, [1, 1, 0.82]];
    const oldSword = () => [new THREE.BoxGeometry(0.13, 1.35, 0.05), [0, 1.38, 0.52]];
    const whole = fuse([plinth(), robe(), oldSword(),
        [new THREE.BoxGeometry(0.52, 0.09, 0.09), [0, 2.02, 0.52]],
        [new THREE.SphereGeometry(0.23, 10, 8), [0, 2.72, 0.05], null, [0.95, 1.2, 1.05]],
        [new THREE.ConeGeometry(0.33, 0.62, 9), [0, 2.88, -0.05], [-0.25, 0, 0]],
        [new THREE.CapsuleGeometry(0.115, 0.6, 3, 7), [-0.3, 2.13, 0.27], [-0.95, 0, 0.42]],
        [new THREE.CapsuleGeometry(0.115, 0.6, 3, 7), [0.3, 2.13, 0.27], [-0.95, 0, -0.42]],
    ]);
    const broken = fuse([plinth(), oldSword(),
        [turned([[0.02, 2.24], [0.3, 2.16], [0.4, 1.9], [0.36, 1.5], [0.5, 0.95], [0.62, 0.7]], isMobile ? 8 : 12), [0, 0, 0], [0.05, 0, 0.07], [1, 1, 0.82]],
        [new THREE.CapsuleGeometry(0.115, 0.6, 3, 7), [0.3, 2.0, 0.27], [-0.95, 0, -0.42]],
        [new THREE.SphereGeometry(0.24, 9, 7), [0.95, 0.12, 0.75], [0.6, 0.3, 1.2], [0.95, 1.2, 1.05]],
        [new THREE.BoxGeometry(0.5, 0.34, 0.4), [-0.95, 0.12, 0.5], [0.3, 0.6, 0.2]],
    ]);
    const statueAt = [0, 1, 2, 3, 4, 5].map((i) => {
        const p = polar(i * TAU / 6, 17.35);
        return { ...p, y: groundAt(p.x, p.z) - 0.05, ry: inward(p), rz: between(-0.03, 0.03), s: 1.22 };
    });
    batch('sentinel-statues', whole, stone, [statueAt[0], statueAt[2], statueAt[3], statueAt[5]], 0x6d7780, 0.12);
    batch('broken-statues', broken, stone, [statueAt[1], statueAt[4]], 0x69737b, 0.12);

    // ---------------------------------------------------------------- graves and the weapons of those who came before
    const taken = statueAt.concat([0, 1, 2, 3, 4, 5].map((i) => polar(i * TAU / 6 + Math.PI / 6, 16.7)), Array.from({ length: 12 }, (_, i) => polar(i * TAU / 12, 19)));
    const clear = (x, z, gap) => taken.every((p) => Math.hypot(p.x - x, p.z - z) > gap);
    const scatter = (count, inner, outer, gap, make) => {
        const list = [];
        for (let tries = 0; list.length < count && tries < count * 12; tries++) {
            const p = polar(random() * TAU, inner + (outer - inner) * Math.pow(random(), 1.3));
            if (!clear(p.x, p.z, gap)) continue;
            list.push({ ...p, y: groundAt(p.x, p.z), ...make(p) });
            if (gap > 0.9) taken.push(p);
        }
        return list;
    };
    const slab = fuse([[new THREE.BoxGeometry(0.62, 0.8, 0.15), [0, 0.38, 0]], [new THREE.CylinderGeometry(0.31, 0.31, 0.15, 12, 1, false, 0, Math.PI), [0, 0.78, 0], [Math.PI / 2, Math.PI / 2, 0]]]);
    const cross = fuse([[new THREE.BoxGeometry(0.17, 1.35, 0.14), [0, 0.62, 0]], [new THREE.BoxGeometry(0.68, 0.16, 0.13), [0, 0.95, 0]], [new THREE.BoxGeometry(0.6, 0.2, 0.4), [0, 0.06, 0]]]);
    const lean = (p) => ({ ry: inward(p) + between(-0.5, 0.5), rx: between(-0.2, 0.16), rz: between(-0.18, 0.18), s: between(0.85, 1.25) });
    const slabs = scatter(some(26, 22, 14), 16.4, 25, 1.25, lean);
    const crosses = scatter(some(17, 14, 9), 16.6, 26, 1.25, lean);
    batch('gravestones', slab, stone, slabs, 0x606a71);
    batch('grave-crosses', cross, stone, crosses, 0x5a646c);

    const metal = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x0a0d12 });
    const relic = fuse([
        [new THREE.BoxGeometry(0.075, 1.05, 0.022), [0, 0.5, 0]], [new THREE.BoxGeometry(0.34, 0.05, 0.05), [0, 1.03, 0]],
        [new THREE.CylinderGeometry(0.02, 0.022, 0.24, 6), [0, 1.17, 0]], [new THREE.SphereGeometry(0.036, 6, 5), [0, 1.31, 0]],
    ]);
    const relics = scatter(some(34, 28, 18), 15.85, 22, 0.55, () => ({ ry: random() * TAU, rx: between(-0.34, 0.34), rz: between(-0.3, 0.3), s: between(0.85, 1.2), tint: random() < 0.25 ? 0x6b4a34 : 0x737d86 }));
    batch('forsaken-swords', relic, metal, relics);
    const spear = fuse([[new THREE.CylinderGeometry(0.022, 0.026, 2.5, 5), [0, 1.2, 0]], [new THREE.ConeGeometry(0.06, 0.32, 4), [0, 2.6, 0]]]);
    batch('spears', spear, metal, scatter(some(12, 10, 7), 16.15, 21.5, 0.6, () => ({ ry: random() * TAU, rx: between(-0.3, 0.3), rz: between(-0.26, 0.26), tint: 0x5c4c3e })));

    // ---------------------------------------------------------------- dead trees and roots
    const limb = (points, radius, taper) => [ribbon(points, radius, taper)];
    const tree = fuse([
        limb([[0, -0.3, 0], [0.12, 1.2, 0.05], [-0.1, 2.6, 0.1], [0.25, 4.2, -0.1]], 0.3, 0.3),
        limb([[0, 1.9, 0.05], [0.7, 2.8, 0.3], [1.5, 3.3, 0.2], [2.1, 4.3, 0.5]], 0.13, 0.12),
        limb([[-0.05, 2.4, 0.1], [-0.8, 3.3, -0.2], [-1.4, 4.4, 0.0], [-2.2, 4.8, -0.3]], 0.12, 0.12),
        limb([[0.1, 3.5, 0], [0.5, 4.5, -0.6], [0.4, 5.4, -1.0], [0.9, 6.2, -1.1]], 0.1, 0.1),
        limb([[0.15, 3.9, -0.05], [-0.2, 4.9, 0.4], [-0.7, 5.7, 0.6], [-0.6, 6.6, 0.9]], 0.09, 0.1),
        limb([[1.5, 3.3, 0.2], [2.0, 3.3, -0.3], [2.7, 3.7, -0.5]], 0.05, 0.1),
        limb([[-1.4, 4.4, 0], [-1.6, 5.2, 0.4], [-2.1, 5.8, 0.5]], 0.05, 0.1),
    ]);
    const trees = [[0.27, 22.6, 1.0], [0.78, 24.5, 1.15], [1.83, 22.2, 0.92], [2.62, 25, 1.2], [3.4, 22.8, 1.0], [4.02, 24.6, 1.1], [5.5, 23.4, 1.1], [5.98, 26, 1.25]]
        .slice(0, some(8, 7, 5)).map(([angle, radius, s]) => { const p = polar(angle, radius); return { ...p, y: groundAt(p.x, p.z), ry: random() * TAU, s }; });
    batch('dead-trees', tree, windy({ color: 0xffffff }, 'branch', `
        float sway = max(0.0, transformed.y - 1.8) * 0.014 * g;
        transformed.x += sin(t * 0.9 + phase) * sway + sin(t * 2.7 + phase + transformed.x) * sway * 0.35;
        transformed.z += cos(t * 0.7 + phase * 1.3) * sway;`), trees, 0x3a3532, 0.2);
    // Roots have crept over the coping; flat enough to walk across.
    const root = fuse([
        limb([[0, 0, 0], [0.12, 0.02, 0.8], [-0.15, 0.01, 1.6], [0.1, -0.02, 2.5]], 0.075, 0.12),
        limb([[0.05, 0.0, 0.7], [0.5, 0.01, 1.2], [0.6, -0.01, 1.9]], 0.045, 0.12),
        limb([[-0.1, 0.0, 1.4], [-0.55, 0.0, 1.8], [-0.7, -0.02, 2.4]], 0.035, 0.12),
    ]);
    batch('creeping-roots', root, stone, Array.from({ length: some(13, 11, 7) }, (_, i) => {
        const p = polar(i * 0.483 + 0.3, 15.0);
        return { ...p, y: 0.05, ry: inward(p) + between(-0.5, 0.5), rx: 0.012, s: between(0.8, 1.15) };
    }), 0x393430, 0.2);

    // ---------------------------------------------------------------- grass
    const tuft = new THREE.BufferGeometry();
    {
        const at = [];
        const tint = [];
        const normal = [];
        for (let i = 0; i < 7; i++) {
            const a = i * 2.4;
            const r = 0.05 + (i % 3) * 0.035;
            const x = Math.cos(a) * r;
            const z = Math.sin(a) * r;
            const w = 0.016;
            const h = 0.55 + ((i * 5) % 7) * 0.075;
            at.push(x - Math.sin(a) * w, 0, z + Math.cos(a) * w, x + Math.sin(a) * w, 0, z - Math.cos(a) * w, x + Math.cos(a) * h * 0.32, h, z + Math.sin(a) * h * 0.32);
            tint.push(0.35, 0.35, 0.35, 0.35, 0.35, 0.35, 1.1, 1.1, 1.0);
            normal.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
        }
        tuft.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
        tuft.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
        tuft.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    }
    const grassMaterial = windy({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide }, 'grass', `
        float bend = transformed.y * transformed.y * 0.32 * g;
        float wave = sin(t * 1.7 + phase * 1.4) * 0.6 + sin(t * 3.9 + phase * 2.7) * 0.25 + 0.35;
        transformed.x += wave * bend; transformed.z += wave * bend * 0.55;`);
    const meadow = Array.from({ length: some(1400, 900, 360) }, () => {
        const p = polar(random() * TAU, 15.45 + Math.pow(random(), 1.7) * 15);
        // Trodden short beside the ring, so no blade leans into the camera's space.
        const s = between(0.55, 1.35) * (Math.hypot(p.x, p.z) < 16.3 ? 0.42 : 1);
        return { ...p, y: groundAt(p.x, p.z) - 0.02, ry: random() * TAU, sx: s * 1.3, sy: s, sz: s * 1.3, tint: random() < 0.3 ? 0x6f6a48 : 0x4f5c45 };
    });
    batch('dead-grass', tuft, grassMaterial, meadow);
    // Short blades in the joints of the paving, thicker toward the edge.
    const joints = [6.7, 9, 11.4, 13.7];
    const sprigs = Array.from({ length: some(170, 130, 60) }, () => {
        const ring = joints[Math.floor(Math.pow(random(), 0.5) * joints.length)];
        const p = polar(random() * TAU, ring + between(-0.04, 0.04));
        const s = between(0.12, 0.26);
        return { ...p, y: 0, ry: random() * TAU, sx: s * 1.7, sy: s, sz: s * 1.7, tint: 0x5b6549 };
    });
    batch('paving-grass', tuft, grassMaterial, sprigs);

    // ---------------------------------------------------------------- banners
    const clothColor = new THREE.Color(0xb9b2a6);
    const bannerCloth = new THREE.PlaneGeometry(1.5, 4.2, 6, isMobile ? 9 : 14).translate(0, -2.1, 0);
    const bannerMap = clothTexture(clothColor, 0.42);
    const banner = windy({ color: 0xffffff, map: bannerMap, alphaTest: 0.5, side: THREE.DoubleSide }, 'banner', `
        float drop = -transformed.y / 4.2;
        float w1 = sin(t * 1.5 + phase + drop * 4.2) * 0.26 + sin(t * 3.4 + phase * 2.0 + drop * 8.0 + transformed.x * 1.6) * 0.09;
        transformed.z += (w1 + 0.12) * drop * g; transformed.x += sin(t * 1.1 + phase + drop * 2.0) * 0.16 * drop * g;
        transformed.y += drop * drop * 0.16 * g;`);
    const poles = [];
    const banners = [0, 1, 2, 3, 4, 5].map((i) => {
        const p = polar(i * TAU / 6 + Math.PI / 6, 18.02);
        const turn = inward(p);
        poles.push({ ...p, y: 5.75, ry: turn, sx: 1.95, sy: 0.07, sz: 0.07 });
        return { ...p, y: 5.75, ry: turn, sy: between(0.86, 1.08), tint: i % 2 ? 0x54606f : 0x7a2620 };
    });
    batch('torn-banners', bannerCloth, banner, banners, null, 0.15);
    batch('banner-poles', block, metal, poles, 0x4b4238);

    // ---------------------------------------------------------------- chains with lanterns, hung from the standing arches
    const chainLength = 4.4;
    const links = [];
    for (let i = 0; i < (isMobile ? 12 : 22); i++) {
        const y = -(i + 0.5) * chainLength / (isMobile ? 12 : 22);
        links.push([new THREE.TorusGeometry(0.075, 0.02, 4, 7), [0, y, 0], [0, i % 2 ? Math.PI / 2 : 0, 0], [0.75, isMobile ? 2.4 : 1.35, 0.75]]);
    }
    const chain = fuse([...links,
        [new THREE.ConeGeometry(0.24, 0.2, 6), [0, -chainLength - 0.06, 0]], [new THREE.CylinderGeometry(0.2, 0.15, 0.06, 6), [0, -chainLength - 0.52, 0]],
        ...[0, 1, 2, 3, 4, 5].map((i) => [new THREE.BoxGeometry(0.02, 0.4, 0.02), [Math.cos(i * TAU / 6) * 0.17, -chainLength - 0.34, Math.sin(i * TAU / 6) * 0.17]])]);
    const swing = `
        float a1 = (sin(t * 1.05 + phase) * 0.07 + sin(t * 0.43 + phase * 2.0) * 0.04) * g;
        float reach = -transformed.y; transformed.x += sin(a1) * reach; transformed.y += (1.0 - cos(a1)) * reach;`;
    const hung = [0, 2, 3, 4, 6, 7, 8, 10, 11].filter((i) => i % 4 !== 1).slice(0, some(8, 8, 5)).map((i) => ({ ...polar(i * TAU / 12 + TAU / 24, 18.5), y: 9.6 }));
    batch('hanging-chains', chain, windy({ color: 0xffffff }, 'chain', swing), hung, 0x4a4d52);
    const lantern = windy({ color: 0x000000, emissive: new THREE.Color(0xff9a3c).multiplyScalar(1.7) }, 'chain', swing);
    batch('lantern-lights', new THREE.SphereGeometry(0.085, 8, 6).scale(1, 1.5, 1).translate(0, -chainLength - 0.36, 0), lantern, hung);

    // ---------------------------------------------------------------- candles
    const candles = [];
    const cluster = (cx, cz, base, count, spread) => {
        for (let i = 0; i < count; i++) {
            const a = random() * TAU;
            const r = Math.sqrt(random()) * spread;
            const height = between(0.12, 0.42);
            candles.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, y: base, h: height, w: between(0.8, 1.3) });
        }
    };
    const pools = [];
    statueAt.forEach((p) => {
        // In front of each sentinel, on the ground and on the plinth.
        const k = 1 - 1.3 / 17.35;
        cluster(p.x * k, p.z * k, groundAt(p.x * k, p.z * k), some(9, 8, 5), 0.75);
        pools.push({ x: p.x * k, z: p.z * k, y: groundAt(p.x * k, p.z * k) + 0.07, s: 4.6 });
    });
    slabs.slice(0, some(9, 7, 4)).forEach((p) => {
        const r = Math.hypot(p.x, p.z);
        const k = 1 - 0.45 / r;
        cluster(p.x * k, p.z * k, groundAt(p.x * k, p.z * k), 3, 0.24);
        pools.push({ x: p.x * k, z: p.z * k, y: groundAt(p.x * k, p.z * k) + 0.07, s: 2.4 });
    });
    batch('candles', new THREE.CylinderGeometry(0.036, 0.045, 1, 7).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x3a1f0c }),
        candles.map((c) => ({ x: c.x, y: c.y, z: c.z, sx: c.w, sy: c.h, sz: c.w })), 0xb8a88c, 0.2);
    const candleFire = fireMaterial({ billboard: true, tile: 0.35, power: 2.2, tint: 0xffd9a0 });
    batch('candle-flames', new THREE.PlaneGeometry(0.13, 0.28).translate(0, 0.1, 0), candleFire, candles.map((c) => ({ x: c.x, y: c.y + c.h - 0.02, z: c.z })));
    const glowMaterial = new THREE.ShaderMaterial({
        uniforms: { time: wind.time },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `uniform float time; varying vec2 vUv; varying float vK;
void main(){ vUv = uv; vec4 p = instanceMatrix * vec4(position, 1.0); float s = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z;
  vK = 0.82 + 0.1 * sin(time * 7.3 + s) + 0.08 * sin(time * 12.7 + s * 2.0); gl_Position = projectionMatrix * modelViewMatrix * p; }`,
        fragmentShader: `varying vec2 vUv; varying float vK;
void main(){ float d = max(0.0, 1.0 - length(vUv - 0.5) * 2.0); gl_FragColor = vec4(vec3(1.0, 0.46, 0.14) * d * d * 0.34 * vK, 1.0); }`,
    });
    batch('candle-glow', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glowMaterial, pools).renderOrder = 1;

    // ---------------------------------------------------------------- sky
    const sky = mesh('night-sky', new THREE.SphereGeometry(135, 32, 16), new THREE.ShaderMaterial({
        uniforms: { time: wind.time }, side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float time; varying vec3 vD;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec3 d = normalize(vD);
  float up = max(d.y, 0.0);
  vec3 low = vec3(0.0103, 0.0185, 0.0343);
  vec3 c = mix(low, vec3(0.0035, 0.0065, 0.016), smoothstep(0.02, 0.6, up));
  float moon = max(0.0, dot(d, normalize(vec3(-31.0, 33.0, -55.0))));
  float gold = max(0.0, dot(d, normalize(vec3(30.0, 22.0, -96.0))));
  vec2 q = d.xz / (up + 0.22);
  float cloud = n(q * 1.3 + time * 0.021) * 0.55 + n(q * 2.9 - time * 0.013) * 0.29${isMobile ? '' : ' + n(q * 6.3 + time * 0.03) * 0.16'};
  float cover = smoothstep(${isMobile ? '0.36, 0.7' : '0.44, 0.78'}, cloud) * smoothstep(0.0, 0.16, up);
  vec2 sp = d.xz / (up + 0.35) * 70.0;
  float pick = h(floor(sp));
  vec2 off = fract(sp) - 0.5 - (vec2(fract(pick * 731.0), fract(pick * 397.0)) - 0.5) * 0.6;
  float star = step(0.985, pick) * smoothstep(0.13, 0.0, length(off)) * smoothstep(0.08, 0.35, up) * (0.4 + fract(pick * 977.0));
  c += vec3(0.5, 0.58, 0.7) * star * (1.0 - cover) * (0.6 + 0.4 * sin(time * 2.0 + d.x * 90.0));
  vec3 lit = vec3(0.016, 0.024, 0.04) + vec3(0.16, 0.2, 0.27) * pow(moon, 14.0) + vec3(0.2, 0.11, 0.03) * pow(gold, 9.0);
  c = mix(c, lit * (0.55 + cloud * 0.8), cover * 0.85);
  c += vec3(0.07, 0.09, 0.13) * pow(moon, 40.0);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }));
    sky.renderOrder = 1;      // after the stonework, so only the open sky is ever shaded
    sky.frustumCulled = false;

    // ---------------------------------------------------------------- crows
    const crowCount = some(11, 9, 6);
    const crowBody = fuse([
        [new THREE.SphereGeometry(0.1, 8, 6), [0, 0, 0], [0.35, 0, 0], [0.85, 0.85, 1.75]],
        [new THREE.SphereGeometry(0.062, 7, 6), [0, 0.085, 0.16], null, [0.95, 1, 1.15]],
        [new THREE.ConeGeometry(0.022, 0.1, 5), [0, 0.078, 0.255], [Math.PI / 2 + 0.12, 0, 0]],
        [new THREE.BoxGeometry(0.075, 0.012, 0.2), [0, -0.05, -0.22], [0.35, 0, 0]],
        [new THREE.CylinderGeometry(0.008, 0.008, 0.1, 4), [-0.035, -0.12, 0.02]], [new THREE.CylinderGeometry(0.008, 0.008, 0.1, 4), [0.035, -0.12, 0.02]],
    ]);
    const wingGeometry = new THREE.BufferGeometry();
    wingGeometry.setAttribute('position', new THREE.Float32BufferAttribute([
        0, 0, 0.09, 0, 0, -0.11, 0.26, 0.02, 0.1, 0, 0, -0.11, 0.25, 0.01, -0.13, 0.26, 0.02, 0.1,
        0.26, 0.02, 0.1, 0.25, 0.01, -0.13, 0.52, 0, -0.03, 0.25, 0.01, -0.13, 0.47, 0, -0.17, 0.52, 0, -0.03], 3));
    wingGeometry.computeVertexNormals();
    const feather = new THREE.MeshLambertMaterial({ color: 0x14161b, emissive: 0x05070a, side: THREE.DoubleSide });
    const bodies = new THREE.InstancedMesh(crowBody, feather, crowCount);
    const wings = new THREE.InstancedMesh(wingGeometry, feather, crowCount * 2);
    bodies.name = 'crows';
    wings.name = 'crow-wings';
    for (const m of [bodies, wings]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; group.add(m); }

    // Heads, headstones, capitals and the coping itself.
    const perches = [];
    for (const i of [0, 2, 3, 5]) perches.push({ x: statueAt[i].x, y: statueAt[i].y + 3.98, z: statueAt[i].z });
    for (const i of [1, 4]) perches.push({ x: statueAt[i].x, y: statueAt[i].y + 2.86, z: statueAt[i].z });
    for (const p of crosses.slice(0, 6)) perches.push({ x: p.x, y: p.y + 1.3 * p.s + 0.14, z: p.z });
    for (let i = 0; i < 7; i++) { const p = polar(i * 0.93 + 0.55, 14.6); perches.push({ x: p.x, y: 0.19, z: p.z }); }
    const crows = Array.from({ length: crowCount }, (_, i) => {
        const spot = (i * 5 + 1) % perches.length;
        const at = perches[spot];
        return { spot, x: at.x, y: at.y, z: at.z, heading: inward(at) + between(-1, 1), look: 0, mode: 0, t: between(4, 26), vx: 0, vy: 0, vz: 0,
            angle: 0, radius: 18, height: 8, turn: i % 2 ? 1 : -1, flap: random() * 6, delay: 0, bank: 0 };
    });
    const free = (spot) => crows.every((c) => c.spot !== spot);
    function takeOff(c, fromX, fromZ, delay) {
        if (c.mode !== 0 || c.delay > 0) return;
        c.delay = delay;
        const dx = c.x - fromX;
        const dz = c.z - fromZ;
        const l = Math.hypot(dx, dz) || 1;
        c.vx = dx / l * 3.2;
        c.vz = dz / l * 3.2;
    }
    function moveCrow(c, i, dt) {
        if (c.mode === 0) {
            // Perched: look about, hop round, leave now and then without any reason.
            c.t -= dt;
            if (c.delay > 0) {
                c.delay -= dt;
                if (c.delay <= 0) { c.mode = 1; c.t = between(6, 13); c.vy = 3.4; c.spot = -1; c.radius = between(17, 23); c.height = between(6.5, 11); }
            } else if (c.t <= 0) takeOff(c, 0, 0, 0.01);
            c.look = Math.sin(clock * 0.7 + i * 2.1) * 0.5 + (Math.sin(clock * 2.3 + i) > 0.86 ? 0.6 : 0);
        } else {
            c.t -= dt;
            let tx;
            let ty;
            let tz;
            if (c.mode === 1) {
                // Circle high over the ruin, then pick somewhere empty to land.
                c.angle = Math.atan2(c.z, c.x) + c.turn * 0.5;
                tx = Math.cos(c.angle) * c.radius;
                tz = Math.sin(c.angle) * c.radius;
                ty = c.height + Math.sin(clock * 0.6 + i) * 0.8;
                if (c.t <= 0) {
                    const spot = Math.floor(random() * perches.length);
                    if (free(spot)) { c.spot = spot; c.mode = 2; }
                }
            } else {
                const p = perches[c.spot];
                const away = Math.hypot(p.x - c.x, p.z - c.z);
                tx = p.x; tz = p.z; ty = p.y + Math.min(3, away * 0.35);
                if (away < 0.16 && Math.abs(c.y - p.y) < 0.2) { c.mode = 0; c.x = p.x; c.y = p.y; c.z = p.z; c.vx = c.vy = c.vz = 0; c.t = between(9, 34); c.bank = 0; }
            }
            if (c.mode !== 0) {
                const dx = tx - c.x;
                const dy = ty - c.y;
                const dz = tz - c.z;
                const d = Math.hypot(dx, dy, dz) || 1;
                const speed = c.mode === 2 ? Math.min(5.5, 0.7 + d * 1.6) : 5.5;
                const steer = Math.min(1, dt * (c.mode === 2 ? 4 : 1.8));
                c.vx += (dx / d * speed - c.vx) * steer;
                c.vy += (dy / d * speed - c.vy) * steer;
                c.vz += (dz / d * speed - c.vz) * steer;
                c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
                const want = Math.atan2(c.vx, c.vz);
                let off = want - c.heading;
                off -= Math.round(off / TAU) * TAU;
                c.heading += off * Math.min(1, dt * 7);
                c.bank += (Math.max(-0.6, Math.min(0.6, -off * 1.4)) - c.bank) * Math.min(1, dt * 5);
                // Hard beats while climbing, long glides while circling.
                c.flap += dt * (c.vy > 0.6 || c.mode === 2 ? 17 : 6 + 5 * Math.max(0, Math.sin(clock * 0.8 + i)));
            }
        }
        const flying = c.mode !== 0;
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(flying ? -Math.max(-0.5, Math.min(0.6, c.vy * 0.12)) : 0, c.heading + (flying ? 0 : c.look), c.bank, 'YXZ');
        dummy.scale.setScalar(1.35);
        dummy.updateMatrix();
        bodies.setMatrixAt(i, dummy.matrix);
        base.copy(dummy.matrix);
        const beat = flying ? Math.sin(c.flap) * 0.75 + 0.12 : 0;
        for (let side = 0; side < 2; side++) {
            const s = side ? -1 : 1;
            wing.position.set(s * 0.055, 0.045, 0.02);
            if (flying) { wing.rotation.set(0, 0, s * beat); wing.scale.set(s, 1, 1); }
            else { wing.rotation.set(0.35, s * 1.42, s * -0.5, 'YXZ'); wing.scale.set(s * 0.52, 1, 0.7); }
            wing.updateMatrix();
            wings.setMatrixAt(i * 2 + side, wing.matrix.premultiply(base));
        }
    }
    const wing = new THREE.Object3D();
    const base = new THREE.Matrix4();

    // ---------------------------------------------------------------- loose leaves
    const leafCount = some(150, 110, 54);
    const leafShape = new THREE.BufferGeometry();
    leafShape.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.09, -0.045, 0.012, 0, 0, 0, -0.08, 0, 0, 0.09, 0, 0, -0.08, 0.045, 0.012, 0], 3));
    leafShape.computeVertexNormals();
    const leaves = new THREE.InstancedMesh(leafShape, new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, emissive: 0x120a04 }), leafCount);
    leaves.name = 'drifting-leaves';
    leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    leaves.frustumCulled = false;
    group.add(leaves);
    const leaf = Array.from({ length: leafCount }, (_, i) => {
        const p = polar(random() * TAU, Math.sqrt(random()) * 17);
        leaves.setColorAt(i, color.set([0x8a5a2c, 0x6e3f22, 0x93743a, 0x54402c][i % 4]).multiplyScalar(between(0.7, 1.1)));
        return { x: p.x, z: p.z, y: random() < 0.75 ? 0.03 : between(0.5, 4), vx: 0, vy: 0, vz: 0, a: random() * TAU, b: random() * TAU, spin: between(-1, 1), s: between(0.9, 1.6), light: between(0.6, 1.3) };
    });
    const actors = [];
    function moveLeaves(dt, fighters) {
        for (let n = 0; n < (fighters ? fighters.length : 0); n++) {
            const f = fighters[n];
            const a = actors[n] ||= { x: f.x, z: f.z, vx: 0, vz: 0 };
            const dx = f.x - a.x;
            const dz = f.z - a.z;
            const far = Math.hypot(dx, dz) > 1.5;
            a.vx = far ? 0 : dx / dt;
            a.vz = far ? 0 : dz / dt;
            a.x = f.x;
            a.z = f.z;
        }
        const breeze = 0.55 + Math.sin(clock * 0.31) * 0.35 + Math.sin(clock * 0.83 + 2) * 0.25;
        for (let i = 0; i < leafCount; i++) {
            const l = leaf[i];
            const down = l.y <= 0.035;
            // A gust travels across the floor in a front, so leaves stir in patches.
            const front = Math.sin(l.x * 0.35 + l.z * 0.22 - clock * 0.9);
            const push = Math.max(0, front - (down ? 0.45 : -0.6)) * breeze * l.light * (down ? 5 : 2.4);
            l.vx += push * dt;
            l.vz += push * 0.55 * dt;
            if (down && front > 0.93 && l.light > 0.95) l.vy += 5.5 * dt * breeze;
            for (let n = 0; n < actors.length; n++) {
                const a = actors[n];
                const dx = l.x - a.x;
                const dz = l.z - a.z;
                const d2 = dx * dx + dz * dz;
                const rush = Math.hypot(a.vx, a.vz);
                if (d2 > 0.9 || rush < 1.5 || l.y > 1.2) continue;
                l.vx += (a.vx * 0.3 + dx * 2.4) * dt * 9;
                l.vz += (a.vz * 0.3 + dz * 2.4) * dt * 9;
                l.vy += rush * dt * 2.2;
            }
            const drag = Math.exp(-dt * (down ? 5 : 1.5));
            l.vx *= drag;
            l.vz *= drag;
            l.vy = (l.vy - 2.3 * dt) * Math.exp(-dt * 2.2);
            l.x += (l.vx + (down ? 0 : Math.sin(clock * 2.3 + i) * 0.35)) * dt;
            l.z += (l.vz + (down ? 0 : Math.cos(clock * 1.9 + i * 1.7) * 0.35)) * dt;
            l.y += l.vy * dt;
            if (l.y < 0.03) { l.y = 0.03; if (l.vy < 0) l.vy = 0; }
            const r2 = l.x * l.x + l.z * l.z;
            if (r2 > 17.5 * 17.5) {
                // Blown out: a new one falls in from the windward trees.
                const p = polar(Math.PI + 0.5 + between(-1.2, 1.2), 16.5);
                l.x = p.x; l.z = p.z; l.y = between(1.5, 4.5); l.vx = 1; l.vz = 0.5; l.vy = 0;
            }
            const speed = Math.abs(l.vx) + Math.abs(l.vz) + Math.abs(l.vy) * 2;
            if (l.y > 0.05) { l.a += l.spin * dt * (1 + speed * 1.6); l.b += dt * (0.8 + speed * 1.8) * l.light; } else l.b += (Math.round(l.b / Math.PI) * Math.PI - l.b) * Math.min(1, dt * 8);
            placeLeaf(i);
        }
        leaves.instanceMatrix.needsUpdate = true;
    }
    function placeLeaf(i) {
        const l = leaf[i];
        dummy.position.set(l.x, l.y, l.z);
        dummy.rotation.set(l.b, l.a, 0, 'YXZ');
        dummy.scale.setScalar(l.s);
        dummy.updateMatrix();
        leaves.setMatrixAt(i, dummy.matrix);
    }

    // ---------------------------------------------------------------- frame
    let clock = 0;
    let kick = 0;

    /** A heavy blow or a roar at (x, z): leaves jump away from it, cloth snaps, and crows may bolt. */
    function disturb(x, z, radius, power = 1, crowsToo = false) {
        if (reducedMotion) return;
        kick = Math.min(2.2, kick + power * 0.9);
        for (let i = 0; i < leafCount; i++) {
            const l = leaf[i];
            const dx = l.x - x;
            const dz = l.z - z;
            const d = Math.hypot(dx, dz);
            if (d > radius) continue;
            const f = (1 - d / radius) * power * l.light;
            l.vx += dx / (d || 1) * f * 7;
            l.vz += dz / (d || 1) * f * 7;
            l.vy += f * 5.5;
        }
        for (let i = 0; i < crowCount; i++) {
            const c = crows[i];
            const near = Math.hypot(c.x - x, c.z - z) < radius * 1.6;
            if (crowsToo || near) takeOff(c, x, z, 0.05 + ((i * 7) % crowCount) * 0.06);
        }
    }

    function update(dt, fighters) {
        if (reducedMotion || !Number.isFinite(dt) || dt <= 0) return;
        const step = Math.min(dt, 0.1);
        clock += step;
        kick *= Math.exp(-step * 1.3);
        wind.time.value = clock;
        // Rolling gusts, plus whatever the fight just threw at the cloth.
        wind.gust.value = Math.sin(clock * 0.27) * 0.3 + Math.sin(clock * 0.71 + 1.4) * 0.22 + kick;
        candleFire.uniforms.time.value = clock * 0.8;
        for (let i = 0; i < crowCount; i++) {
            const c = crows[i];
            if (c.mode === 0 && fighters) for (let n = 0; n < fighters.length; n++) if (Math.hypot(c.x - fighters[n].x, c.z - fighters[n].z) < 3.4) takeOff(c, fighters[n].x, fighters[n].z, 0.08);
            moveCrow(c, i, step);
        }
        bodies.instanceMatrix.needsUpdate = true;
        wings.instanceMatrix.needsUpdate = true;
        moveLeaves(step, fighters);
    }
    // First placement, also the still picture when motion is reduced.
    for (let i = 0; i < crowCount; i++) moveCrow(crows[i], i, 0);
    for (let i = 0; i < leafCount; i++) { if (reducedMotion) leaf[i].y = 0.03; placeLeaf(i); }
    group.updateMatrixWorld(true);
    return { group, update, disturb, setReducedMotion(value) { reducedMotion = Boolean(value); } };
}

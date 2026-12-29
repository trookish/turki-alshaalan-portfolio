/**
 * Souls-like Battle Game - Engine Module
 * Renderer, scene, camera rig, arena environment, lighting.
 * Desktop: filmic tone mapping, moon shadows, environment reflections, bloom.
 * Mobile: same scene with smaller shadow maps and no post-processing.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { hewnBox, stoneMaps } from './armor.js';
import { fireMaterial } from './fire.js';
import { buildScenery } from './scenery.js';

export const ARENA_RADIUS = 14;

/** Direction the moonlight travels from (unit vector toward the moon). */
const MOON_DIR = new THREE.Vector3(-12, 22, -9).normalize();

/**
 * Procedural RGBA texture without a canvas, so node tests can build the scene.
 * `fn(u, v)` returns [r, g, b, a] in 0..1 with u, v in 0..1.
 */
export function makeDataTexture(size, fn) {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const [r, g, b, a] = fn((x + 0.5) / size, (y + 0.5) / size);
            const i = (y * size + x) * 4;
            data[i] = Math.round(Math.min(1, Math.max(0, r)) * 255);
            data[i + 1] = Math.round(Math.min(1, Math.max(0, g)) * 255);
            data[i + 2] = Math.round(Math.min(1, Math.max(0, b)) * 255);
            data[i + 3] = Math.round(Math.min(1, Math.max(0, a)) * 255);
        }
    }
    const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.needsUpdate = true;
    return texture;
}

/** Soft radial falloff (white, alpha fades to the rim). */
export function makeGlowTexture(size = 64, power = 2.2) {
    return makeDataTexture(size, (u, v) => {
        const d = Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 2);
        const a = Math.pow(1 - d, power);
        return [1, 1, 1, a];
    });
}

/** Construct the environment without a canvas, DOM, or WebGL context. */
export function buildArena(scene, { isMobile = false, reducedMotion = false, lite = false } = {}) {
    const group = new THREE.Group();
    group.name = 'ashen-cathedral';
    scene.add(group);
    const floor = new THREE.Mesh(
        new THREE.CylinderGeometry(ARENA_RADIUS + 0.35, ARENA_RADIUS + 0.65, 0.6, isMobile ? 64 : 96),
        new THREE.MeshLambertMaterial({ color: 0x293139 }),
    );
    floor.name = 'arena-foundation';
    floor.position.y = -0.32;
    floor.receiveShadow = true;
    floor.updateMatrix();
    group.add(floor);

    // All repeated masonry shares buffers and materials. No image textures or shadows.
    const stone = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const paleStone = new THREE.MeshLambertMaterial({ color: 0x6a6862 });
    const darkStone = new THREE.MeshLambertMaterial({ color: 0x414b56 });
    const bronze = new THREE.MeshLambertMaterial({ color: 0x9b8153, emissive: 0x37220d, emissiveIntensity: 0.18 });
    const mortar = new THREE.LineBasicMaterial({ color: 0x252c33, transparent: true, opacity: 0.66 });
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let seed = 173;
    const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    const mesh = (name, geometry, material, x = 0, y = 0, z = 0) => {
        const object = new THREE.Mesh(geometry, material);
        object.name = name;
        object.position.set(x, y, z);
        group.add(object);
        return object;
    };
    const batch = (name, geometry, material, placements, tint) => {
        const object = new THREE.InstancedMesh(geometry, material, placements.length);
        object.name = name;
        placements.forEach((p, i) => {
            dummy.position.set(p.x || 0, p.y || 0, p.z || 0);
            dummy.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0, p.order || 'XYZ');
            dummy.scale.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
            dummy.updateMatrix();
            object.setMatrixAt(i, dummy.matrix);
            if (tint) object.setColorAt(i, color.set(tint).multiplyScalar(0.78 + random() * 0.38));
        });
        object.instanceMatrix.needsUpdate = true;
        if (object.instanceColor) object.instanceColor.needsUpdate = true;
        object.computeBoundingSphere();
        group.add(object);
        return object;
    };
    const ring = (name, inner, outer, material, y = 0.015) => mesh(name,
        new THREE.RingGeometry(inner, outer, isMobile ? 80 : 128).rotateX(-Math.PI / 2), material, 0, y);
    const box = isMobile ? new THREE.BoxGeometry(1, 1, 1) : hewnBox();
    // Desktop paving is worn and damp, so it carries highlights from the moon and the fires.
    const maps = isMobile ? null : stoneMaps();
    // The floor fills half the screen: laptop graphics get the cheaper highlight model.
    const damp = (color, bump) => new THREE.MeshPhongMaterial({
        color, normalMap: maps.normal, specularMap: maps.rough, normalScale: new THREE.Vector2(bump, bump), specular: 0x2c3440, shininess: 26,
    });
    const paving = maps && lite ? damp(0xffffff, 0.55) : maps ? new THREE.MeshStandardMaterial({
        color: 0xffffff, normalMap: maps.normal, roughnessMap: maps.rough, normalScale: new THREE.Vector2(0.55, 0.55), metalness: 0.05, envMapIntensity: 0.7,
    }) : stone;
    const sigilStone = maps && lite ? damp(0x49535f, 0.45) : maps ? new THREE.MeshStandardMaterial({
        color: 0x49535f, normalMap: maps.normal, roughnessMap: maps.rough, normalScale: new THREE.Vector2(0.45, 0.45), metalness: 0.08, envMapIntensity: 0.8,
    }) : darkStone;

    // Wedge-shaped flagstones leave real, dark radial grout lines between courses.
    const courses = [2.5, 4.5, 6.7, 9, 11.4, 13.7];
    for (let course = 0; course < courses.length - 1; course++) {
        const count = 24 + course * 8;
        const angle = Math.PI * 2 / count;
        const geometry = new THREE.RingGeometry(courses[course] + 0.025, courses[course + 1] - 0.025,
            3, 1, 0.003, angle - 0.006).rotateX(-Math.PI / 2);
        batch(`radial-paving-${course}`, geometry, paving,
            Array.from({ length: count }, (_, i) => ({ ry: i * angle + (course % 2) * angle / 2, y: 0.002 })),
            course % 2 ? 0x5f5d5a : 0x55524f).receiveShadow = true;
    }
    mesh('sigil-stone', new THREE.CircleGeometry(2.48, 64).rotateX(-Math.PI / 2), sigilStone, 0, 0.003).receiveShadow = true;
    ring('sigil-outer-inlay', 2.35, 2.39, bronze);
    ring('sigil-inner-inlay', 1.62, 1.65, bronze);
    ring('processional-inlay', 8.95, 9.015, bronze);
    ring('perimeter-inlay', 13.68, 13.78, bronze);
    ring('raised-border', 13.8, 14.35, paleStone, -0.01).receiveShadow = true;
    ring('outer-step', 14.36, 15.15, darkStone, -0.17);
    ring('ash-apron', 15.16, 17.5, darkStone, -0.36);

    // An eight-point pilgrim seal, deliberately worn rather than an emissive neon disc.
    const sigilVertices = [];
    for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const radius = i % 2 ? 1.7 : 2.23;
        const toPoint = (r, angle) => [Math.cos(angle) * r, 0.025, Math.sin(angle) * r];
        sigilVertices.push(...toPoint(0.45, a - 0.15), ...toPoint(radius, a), ...toPoint(0.45, a + 0.15));
        sigilVertices.push(...toPoint(0.45, a + 0.15), ...toPoint(radius, a), ...toPoint(0.77, a + 0.025));
    }
    const sigilGeometry = new THREE.BufferGeometry();
    sigilGeometry.setAttribute('position', new THREE.Float32BufferAttribute(sigilVertices, 3));
    sigilGeometry.computeVertexNormals();
    // Reversed winding keeps this horizontal etching facing the overhead light.
    sigilGeometry.scale(1, 1, -1);
    mesh('central-sigil', sigilGeometry, bronze);

    const cracks = [];
    for (let i = 0; i < (isMobile ? 60 : 100); i++) {
        const a = random() * Math.PI * 2;
        const radius = 2.8 + random() * 10.5;
        let x = Math.cos(a) * radius;
        let z = Math.sin(a) * radius;
        for (let j = 0; j < 3; j++) {
            const nx = x + (random() - 0.5) * 0.48;
            const nz = z + (random() - 0.5) * 0.48;
            cracks.push(x, 0.012, z, nx, 0.012, nz);
            x = nx;
            z = nz;
        }
    }
    const crackGeometry = new THREE.BufferGeometry();
    crackGeometry.setAttribute('position', new THREE.Float32BufferAttribute(cracks, 3));
    const crackLines = new THREE.LineSegments(crackGeometry, mortar);
    crackLines.name = 'weathered-cracks';
    group.add(crackLines);

    const edgeBlocks = [];
    const buttresses = [];
    const plinths = [];
    const capitals = [];
    const shafts = [];
    const archStones = [];
    const archAccents = [];
    for (let i = 0; i < 40; i++) {
        const a = i * Math.PI * 2 / 40;
        edgeBlocks.push({ x: Math.cos(a) * 14.55, z: Math.sin(a) * 14.55, y: -0.06,
            ry: -a, sx: 0.55, sy: 0.18, sz: 2.13 });
    }
    batch('perimeter-coping', box, stone, edgeBlocks, 0x7a7d79);

    // A roofless nave surrounds (never obstructs) the combat space. Broken alternation
    // and open bays also keep the bounded camera's eye clear of opaque walls.
    for (let i = 0; i < 12; i++) {
        const a = i * Math.PI * 2 / 12;
        const x = Math.cos(a) * 19;
        const z = Math.sin(a) * 19;
        const height = i % 3 === 0 ? 8.6 : 6.1 + random() * 1.9;
        buttresses.push({ x, z, y: height / 2 - 0.2, ry: -a, sx: 1.35, sy: height, sz: 1.55 });
        plinths.push({ x, z, y: 0.3, ry: -a, sx: 2.25, sy: 0.75, sz: 2.2 });
        capitals.push({ x, z, y: height - 0.16, ry: -a, sx: 1.64, sy: 0.35, sz: 1.8 });
        shafts.push({ x: x * 0.95, z: z * 0.95, y: height * 0.48, sy: height * 0.92 });
        // A stone ogive, assembled from shared voussoirs along a pointed curve.
        // Every fourth arch is fractured at its apex, exposing the night sky.
        const bayA = a + Math.PI / 12;
        const bx = Math.cos(bayA) * 18.7;
        const bz = Math.sin(bayA) * 18.7;
        const tangentX = -Math.sin(bayA);
        const tangentZ = Math.cos(bayA);
        for (const side of [-1, 1]) {
            for (let segment = 0; segment < 8; segment++) {
                if (i % 4 === 1 && segment > 4) continue;
                const t = (segment + 0.5) / 8;
                const offset = side * 4.15 * (1 - t * t);
                const rise = 5.7 + t * 4.3;
                const slope = side * -8.3 * t / 4.3;
                // Each stone is as long as its piece of the curve, so the arch reads as one built thing.
                const span = Math.hypot(8.3 * t, 4.3) / 8 * 1.07;
                const p = { x: bx + tangentX * offset, z: bz + tangentZ * offset, y: rise,
                    ry: -bayA, rx: Math.atan(slope), order: 'YXZ', sx: 0.56, sy: span, sz: 0.68 };
                archStones.push(p);
                archAccents.push({ ...p, x: p.x * 0.977, z: p.z * 0.977, sx: 0.17, sz: 0.27 });
            }
        }
    }
    batch('cathedral-buttresses', box, stone, buttresses, 0x67717b);
    batch('buttress-plinths', box, stone, plinths, 0x717981);
    batch('fractured-capitals', box, stone, capitals, 0x788089);
    batch('clustered-columns', new THREE.CylinderGeometry(0.25, 0.34, 1, 7), darkStone, shafts);
    batch('pointed-arches', box, stone, archStones, 0x7c8791);
    batch('arch-mouldings', box, paleStone, archAccents);

    const rubble = [];
    for (let i = 0; i < (isMobile ? 54 : 90); i++) {
        const a = random() * Math.PI * 2;
        const radius = 17.3 + random() * 5.8;
        const scale = 0.25 + random() * 0.68;
        rubble.push({ x: Math.cos(a) * radius, z: Math.sin(a) * radius, y: scale * 0.25 - 0.1,
            rx: random() * 0.7, ry: random() * Math.PI, rz: random() * 0.5,
            sx: scale * 1.65, sy: scale * 0.65, sz: scale });
    }
    batch('fallen-masonry', box, stone, rubble, 0x68747c);

    const farRuins = [];
    const mountains = [];
    for (let i = 0; i < 22; i++) {
        const a = i / 22 * Math.PI * 2;
        const radius = 37 + random() * 9;
        const height = 5 + random() * 15;
        farRuins.push({ x: Math.cos(a) * radius, z: Math.sin(a) * radius,
            y: height / 2 - 1, ry: -a, sx: 2 + random() * 2, sy: height, sz: 2.4 });
        mountains.push({ x: Math.cos(a + 0.11) * 64, z: Math.sin(a + 0.11) * 64,
            y: 4, ry: random() * Math.PI, sx: 10 + random() * 10, sy: 16 + random() * 14, sz: 13 });
    }
    batch('distant-ruined-spires', box, darkStone, farRuins);
    batch('mountain-silhouettes', new THREE.ConeGeometry(1, 1, 5),
        new THREE.MeshBasicMaterial({ color: 0x263341 }), mountains);

    // Cold blue night with a warm golden counter-light, the classic Lands Between split.
    scene.background = new THREE.Color(0x1a2534);
    scene.fog = new THREE.Fog(0x1a2534, 22, 88);
    const hemi = new THREE.HemisphereLight(0x8fa6c4, 0x4a3c30, 0.9);
    group.add(hemi);
    const moonlight = new THREE.DirectionalLight(0xc9dcff, 2.2);
    moonlight.name = 'moonlight';
    moonlight.position.copy(MOON_DIR).multiplyScalar(30);
    group.add(moonlight);
    group.add(moonlight.target);
    const warmRim = new THREE.DirectionalLight(0xf0b46e, 1.1);
    warmRim.name = 'erdtree-rim';
    warmRim.position.set(14, 9, 18);
    group.add(warmRim);
    const moon = mesh('moon', new THREE.SphereGeometry(3.4, 20, 12),
        new THREE.MeshBasicMaterial({ color: 0xd5e0e5, fog: false }), -31, 33, -55);
    // A translucent shell supplies a restrained halo without bloom/postprocessing.
    mesh('moon-halo', new THREE.SphereGeometry(4.2, 16, 10),
        new THREE.MeshBasicMaterial({ color: 0x92abc6, transparent: true, opacity: 0.07, depthWrite: false, fog: false }),
        moon.position.x, moon.position.y, moon.position.z);

    const braziers = Array.from({ length: 6 }, (_, i) => {
        const a = i / 6 * Math.PI * 2 + Math.PI / 6;
        return { x: Math.cos(a) * 16.7, z: Math.sin(a) * 16.7, y: 0.64 };
    });
    const iron = new THREE.MeshLambertMaterial({ color: 0x393d43 });
    batch('brazier-feet', box, darkStone, braziers.map((p) => ({ ...p, y: 0.06, sx: 1.05, sy: 0.28, sz: 1.05 })));
    batch('brazier-stems', new THREE.CylinderGeometry(0.16, 0.28, 1.28, 8), iron, braziers);
    batch('brazier-bowls', new THREE.CylinderGeometry(0.59, 0.22, 0.35, 10), iron,
        braziers.map((p) => ({ ...p, y: 1.35 })));
    batch('brazier-rims', new THREE.TorusGeometry(0.56, 0.048, 4, 12).rotateX(-Math.PI / 2), bronze,
        braziers.map((p) => ({ ...p, y: 1.54 })));
    const fireGeometry = new THREE.PlaneGeometry(1.25, 1.9);
    fireGeometry.translate(0, 0.86, 0);
    const flameMaterial = fireMaterial({ billboard: true, tile: 0.7, power: 1.5 });
    const coreMaterial = fireMaterial({ billboard: true, tile: 0.7, power: 1.5, tint: 0xffe0a8 });
    const flamePlacements = braziers.map((p) => ({ ...p, y: 1.51 }));
    const flames = batch('brazier-flames', fireGeometry, flameMaterial, flamePlacements);
    const cores = batch('brazier-fire-cores', fireGeometry, coreMaterial,
        flamePlacements.map((p) => ({ ...p, sx: 0.62, sy: 0.7, sz: 0.62 })));
    flames.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    cores.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Per-pixel lights are the dearest thing on a phone GPU; the brazier fire is emissive anyway.
    const torches = (isMobile ? [] : [1, 4]).map((index) => {
        const torch = new THREE.PointLight(0xffac5b, 17, 14, 1.5);
        torch.position.set(braziers[index].x, 2.2, braziers[index].z);
        group.add(torch);
        return torch;
    });

    const ashCount = isMobile ? 78 : 150;
    const emberCount = isMobile ? 36 : 60;
    const count = ashCount + emberCount;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        const a = random() * Math.PI * 2;
        const r = Math.sqrt(random()) * 16;
        const base = i * 3;
        if (i < ashCount) {
            positions[base] = Math.cos(a) * r;
            positions[base + 1] = 0.15 + random() * 3.6;
            positions[base + 2] = Math.sin(a) * r;
            color.set(0xa8b4c1).multiplyScalar(0.55 + random() * 0.4);
        } else {
            const brazier = braziers[(i - ashCount) % braziers.length];
            positions[base] = brazier.x + (random() - 0.5) * 0.65;
            positions[base + 1] = 1.7 + random() * 2.1;
            positions[base + 2] = brazier.z + (random() - 0.5) * 0.65;
            color.set(0xffb564);
        }
        color.toArray(colors, base);
        phases[i] = random() * Math.PI * 2;
    }
    const basePositions = positions.slice();
    const ashGeometry = new THREE.BufferGeometry();
    const ashAttribute = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
    ashGeometry.setAttribute('position', ashAttribute);
    ashGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    // Include the small animated drift in the culling bound once, not every frame.
    ashGeometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), 20);
    // Round, soft motes: an unmapped PointsMaterial draws hard squares near the lens.
    const ash = new THREE.Points(ashGeometry, new THREE.PointsMaterial({
        vertexColors: true, size: 0.07, map: makeGlowTexture(32, 1.6), alphaTest: 0.01,
        transparent: true, opacity: 0.7, depthWrite: false,
    }));
    ash.name = 'pooled-ash-and-embers';
    group.add(ash);

    let time = 0;
    function update(dt) {
        if (reducedMotion || !Number.isFinite(dt) || dt <= 0) return;
        time += Math.min(dt, 0.1);
        flameMaterial.uniforms.time.value = time;
        coreMaterial.uniforms.time.value = time * 1.3 + 7;
        for (let i = 0; i < braziers.length; i++) {
            const p = flamePlacements[i];
            const sway = Math.sin(time * 4.8 + i * 1.9);
            dummy.position.set(p.x, p.y, p.z);
            dummy.rotation.set(0, time * 0.18 + i, sway * 0.075);
            dummy.scale.set(1 + sway * 0.08, 1 + Math.sin(time * 6.2 + i) * 0.15, 1);
            dummy.updateMatrix();
            flames.setMatrixAt(i, dummy.matrix);
            dummy.scale.multiplyScalar(0.65);
            dummy.updateMatrix();
            cores.setMatrixAt(i, dummy.matrix);
        }
        flames.instanceMatrix.needsUpdate = true;
        cores.instanceMatrix.needsUpdate = true;
        torches.forEach((torch, i) => { torch.intensity = 17 + Math.sin(time * 4.2 + i * 2.1) * 1.2; });
        for (let i = 0; i < count; i++) {
            const base = i * 3;
            const phase = phases[i];
            positions[base] = basePositions[base] + Math.sin(time * 0.22 + phase) * 0.24;
            positions[base + 2] = basePositions[base + 2] + Math.cos(time * 0.17 + phase) * 0.18;
            positions[base + 1] = i < ashCount
                ? basePositions[base + 1] + Math.sin(time * 0.26 + phase) * 0.1
                : 1.65 + ((basePositions[base + 1] - 1.65 + time * 0.52) % 2.4);
        }
        ashAttribute.needsUpdate = true;
    }
    group.updateMatrixWorld(true);
    return { group, update, moonlight, hemi, setReducedMotion(value) { reducedMotion = Boolean(value); } };
}

/**
 * Light shafts, ground mist, and the distant golden tree. Kept separate from
 * the arena so the arena's obstacle test stays about real stone.
 */
export function buildAtmosphere(scene, { isMobile = false, reducedMotion = false } = {}) {
    const group = new THREE.Group();
    group.name = 'atmosphere';
    scene.add(group);
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);

    // --- Moon shafts: vertex-coloured open cones, bright at the top, dark at the floor. ---
    const shaftHeight = 26;
    const shaftGeometry = new THREE.CylinderGeometry(0.9, 2.6, shaftHeight, 18, 6, true);
    const shaftColors = [];
    const sp = shaftGeometry.attributes.position;
    for (let i = 0; i < sp.count; i++) {
        const k = (sp.getY(i) + shaftHeight / 2) / shaftHeight;    // 0 floor .. 1 sky
        const fade = Math.pow(k, 0.9) * (1 - Math.pow(1 - k, 6) * 0.85);
        shaftColors.push(0.34 * fade, 0.42 * fade, 0.55 * fade);
    }
    shaftGeometry.setAttribute('color', new THREE.Float32BufferAttribute(shaftColors, 3));
    // Fades where the cone turns edge-on, so a shaft reads as light in dust and not as a solid.
    const shaftMaterial = new THREE.ShaderMaterial({
        uniforms: { opacity: { value: 0.3 } },
        vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `varying vec3 vC; varying float vF;
void main(){
  vC = color;
  vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vec3 n = normalize((modelViewMatrix * instanceMatrix * vec4(normal, 0.0)).xyz);
  vF = pow(abs(dot(n, normalize(-p.xyz))), 2.2) * smoothstep(1.5, 7.0, -p.z);
  gl_Position = projectionMatrix * p;
}`,
        fragmentShader: 'uniform float opacity; varying vec3 vC; varying float vF; void main(){ gl_FragColor = vec4(vC * vF * opacity, 1.0); }',
    });
    const shaftFeet = [[0.6, -0.4, 1.15], [-4.2, 3.4, 0.75], [5.1, -4.6, 0.7], [-6.8, -5.8, 0.55]];
    const shafts = new THREE.InstancedMesh(shaftGeometry, shaftMaterial, shaftFeet.length);
    shafts.name = 'moon-shafts';
    const q = new THREE.Quaternion().setFromUnitVectors(up, MOON_DIR);
    shaftFeet.forEach(([x, z, s], i) => {
        dummy.position.set(x, 0, z).addScaledVector(MOON_DIR, shaftHeight / 2 * 0.98);
        dummy.quaternion.copy(q);
        dummy.scale.set(s, 1, s);
        dummy.updateMatrix();
        shafts.setMatrixAt(i, dummy.matrix);
    });
    shafts.computeBoundingSphere();
    shafts.renderOrder = 3;
    group.add(shafts);

    // Pools of moonlight where the shafts meet the floor.
    const glowTexture = makeGlowTexture(64, 1.6);
    const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: glowTexture, color: 0x6f86a8, transparent: true, opacity: 0.55,
            blending: THREE.AdditiveBlending, depthWrite: false }), shaftFeet.length);
    pools.name = 'moon-pools';
    shaftFeet.forEach(([x, z, s], i) => {
        dummy.position.set(x, 0.03, z);
        dummy.quaternion.identity();
        dummy.scale.set(s * 6.5, 1, s * 5.2);
        dummy.updateMatrix();
        pools.setMatrixAt(i, dummy.matrix);
    });
    group.add(pools);

    // --- Ground mist: soft noisy sheets drifting just above the paving. ---
    let seed = 911;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const blobs = Array.from({ length: 14 }, () => [random(), random(), 0.08 + random() * 0.16]);
    const mistTexture = makeDataTexture(isMobile ? 64 : 128, (u, v) => {
        let density = 0;
        for (const [bx, by, r] of blobs) {
            const d = Math.hypot(u - bx, v - by) / r;
            density += Math.exp(-d * d);
        }
        const edge = Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2);
        return [0.72, 0.78, 0.86, Math.min(1, density * 0.55) * Math.pow(edge, 1.3)];
    });
    const mistCount = isMobile ? 6 : 10;
    const mistMaterial = new THREE.MeshBasicMaterial({
        map: mistTexture, color: 0x7d8ea6, transparent: true, opacity: isMobile ? 0.16 : 0.2, depthWrite: false,
    });
    const mist = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mistMaterial, mistCount);
    mist.name = 'ground-mist';
    mist.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mist.renderOrder = 2;
    const mistSeeds = Array.from({ length: mistCount }, (_, i) => ({
        a: (i / mistCount) * Math.PI * 2 + random(),
        r: 3 + random() * 9,
        y: 0.12 + random() * 0.45,
        s: 9 + random() * 8,
        spin: (random() - 0.5) * 0.05,
    }));
    group.add(mist);

    // --- The golden tree: a distant beacon framed by the broken arches. ---
    const treeGold = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe7b456).multiplyScalar(0.34), fog: false });
    const trunkStrands = [];
    for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        for (let s = 0; s < 3; s++) {
            const twist = a + s * 0.7;
            trunkStrands.push({ x: Math.cos(twist) * (2.2 - s * 0.4), y: 6 + s * 12, z: Math.sin(twist) * (2.2 - s * 0.4),
                rx: Math.sin(twist) * 0.22, rz: -Math.cos(twist) * 0.22, s: 1 - s * 0.22 });
        }
    }
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.55, 0.9, 13, 6), treeGold, trunkStrands.length);
    trunk.name = 'golden-tree-trunk';
    // Leaves are soft points of light gathered into boughs, so the crown reads as foliage, not discs.
    const leafCount = isMobile ? 420 : 1100;
    const leafAt = new Float32Array(leafCount * 3);
    const leafTint = new Float32Array(leafCount * 3);
    const boughs = Array.from({ length: 16 }, () => {
        const a = random() * Math.PI * 2;
        const r = Math.sqrt(random()) * 17;
        return [Math.cos(a) * r, 40 + (random() - 0.4) * 10 - r * 0.35, Math.sin(a) * r * 0.6];
    });
    for (let i = 0; i < leafCount; i++) {
        const bough = boughs[i % boughs.length];
        const spread = () => (random() + random() + random() - 1.5) * 8;
        const x = bough[0] + spread() * 1.3;
        const y = bough[1] + spread() * 0.6;
        leafAt.set([x, y, bough[2] + spread()], i * 3);
        const glow = 0.25 + random() ** 3 * 0.9;
        leafTint.set([glow, glow * 0.62, glow * 0.22], i * 3);
    }
    const leaves = new THREE.BufferGeometry();
    leaves.setAttribute('position', new THREE.BufferAttribute(leafAt, 3));
    leaves.setAttribute('color', new THREE.BufferAttribute(leafTint, 3));
    const canopy = new THREE.Points(leaves, new THREE.PointsMaterial({
        map: glowTexture, size: 2.6, vertexColors: true, fog: false, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    canopy.name = 'golden-tree-canopy';
    const treeRoot = new THREE.Group();
    treeRoot.position.set(30, -6, -96);
    treeRoot.lookAt(0, -6, 0);
    const placeAll = (mesh, list) => list.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rx || 0, p.ry || random() * 3, p.rz || 0);
        dummy.scale.setScalar(p.s);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
    });
    placeAll(trunk, trunkStrands);
    trunk.computeBoundingSphere();
    treeRoot.add(trunk, canopy);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture, color: 0xffb54a, transparent: true, opacity: 0.32,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    halo.name = 'golden-tree-halo';
    halo.position.set(0, 36, 0);
    halo.scale.set(95, 80, 1);
    treeRoot.add(halo);
    group.add(treeRoot);

    let time = 0;
    function update(dt) {
        if (reducedMotion || !Number.isFinite(dt) || dt <= 0) return;
        time += Math.min(dt, 0.1);
        for (let i = 0; i < mistCount; i++) {
            const m = mistSeeds[i];
            const a = m.a + time * 0.018;
            dummy.position.set(Math.cos(a) * m.r, m.y + Math.sin(time * 0.3 + i) * 0.05, Math.sin(a) * m.r);
            dummy.rotation.set(0, m.a + time * m.spin, 0);
            dummy.scale.set(m.s, 1, m.s * 0.8);
            dummy.updateMatrix();
            mist.setMatrixAt(i, dummy.matrix);
        }
        mist.instanceMatrix.needsUpdate = true;
        shaftMaterial.uniforms.opacity.value = (isMobile ? 0.34 : 0.42) * (0.85 + Math.sin(time * 0.6) * 0.15);
        halo.material.opacity = 0.5 + Math.sin(time * 0.4) * 0.06;
    }
    update(1 / 60);
    group.updateMatrixWorld(true);
    return { group, update, setReducedMotion(value) { reducedMotion = Boolean(value); } };
}

/** Night-sky reflection probe so steel armour reads as steel, not grey plastic. */
function buildEnvironment(renderer) {
    const envScene = new THREE.Scene();
    const sky = new THREE.SphereGeometry(10, 32, 16);
    const colors = [];
    const p = sky.attributes.position;
    const top = new THREE.Color(0x0d1626);
    const horizon = new THREE.Color(0x4a5d78);
    const ground = new THREE.Color(0x231c16);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) / 10;
        if (y >= 0) c.copy(horizon).lerp(top, Math.pow(y, 0.6));
        else c.copy(horizon).lerp(ground, Math.min(1, -y * 3));
        colors.push(c.r, c.g, c.b);
    }
    sky.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    envScene.add(new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const blob = (color, intensity, pos, size) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 8),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }));
        m.position.copy(pos);
        envScene.add(m);
    };
    blob(0xdde8ff, 4, MOON_DIR.clone().multiplyScalar(8.5), 1.1);       // moon
    blob(0xffb85a, 2.6, new THREE.Vector3(3.5, 1.2, -8.5), 2.2);          // golden tree
    blob(0xff8a3a, 1.8, new THREE.Vector3(8, 0.4, 3), 0.9);               // brazier glow
    blob(0xff8a3a, 1.8, new THREE.Vector3(-7, 0.4, 5), 0.9);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = pmrem.fromScene(envScene, 0.035);
    pmrem.dispose();
    envScene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    return target;
}

// ---------- Camera solver (pure math; shared by the live rig and tests) ----------
const SOLVER_FOV = 55;
const FIGHTER_HALF = 0.95;
const FIGHTER_HEIGHT = 3.2;
const EYE_RADIUS_LIMIT = 15.15;     // float-safe budget inside the decorative masonry
const solverCamera = new THREE.PerspectiveCamera(SOLVER_FOV, 1, 0.12, 140);
const _solvePoint = new THREE.Vector3();
const _solveEye = new THREE.Vector3();
const _solveLook = new THREE.Vector3();
const _cornerScratch = [];

function fighterCorners(pos) {
    _cornerScratch.length = 0;
    for (const x of [-FIGHTER_HALF, FIGHTER_HALF]) {
        for (const z of [-FIGHTER_HALF, FIGHTER_HALF]) {
            for (const y of [0, FIGHTER_HEIGHT]) {
                _cornerScratch.push([pos.x + x, pos.y + y, pos.z + z]);
            }
        }
    }
    return _cornerScratch;
}

/** Worst normalized corner violation; every corner inside the frame scores < 1. */
function framingViolation(position, look, aspect, fighters) {
    solverCamera.aspect = aspect;
    solverCamera.updateProjectionMatrix();
    solverCamera.position.copy(position);
    solverCamera.lookAt(look);
    solverCamera.updateMatrixWorld(true);
    let worst = 0;
    for (const fighter of fighters) {
        for (const [x, y, z] of fighterCorners(fighter)) {
            _solvePoint.set(x, y, z).project(solverCamera);
            worst = Math.max(worst, Math.abs(_solvePoint.x) / 0.85, Math.abs(_solvePoint.y) / 0.83, Math.abs(_solvePoint.z));
        }
    }
    return worst;
}

/**
 * Aspect-aware camera targets that frame the fighters and keep the eye inside
 * the arena's masonry. Locked cameras look along the boss -> player axis so
 * camera-relative movement orientation never flips.
 */
export function solveCameraTargets({ playerPos, bossPos, aspect, locked = true, playerHeading = 0, hint = null }) {
    const safeAspect = Number.isFinite(aspect) && aspect > 0.1 ? aspect : 16 / 10;
    const back = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const fighters = [];
    let sep = 0;
    if (locked && bossPos) {
        back.set(playerPos.x - bossPos.x, 0, playerPos.z - bossPos.z);
        sep = back.length();
        if (sep < 1e-4) back.set(0, 0, 1); else back.divideScalar(sep);
        mid.set((playerPos.x + bossPos.x) / 2, playerPos.y, (playerPos.z + bossPos.z) / 2);
        fighters.push(playerPos, bossPos);
    } else {
        back.set(-Math.sin(playerHeading), 0, -Math.cos(playerHeading));
        mid.copy(playerPos);
        fighters.push(playerPos);
    }
    // The eye slides along `back` from the midpoint; the look target stays on the
    // same axis line, so (eye - look) keeps pointing boss -> player exactly.
    const dot = mid.x * back.x + mid.z * back.z;
    const span = dot * dot + EYE_RADIUS_LIMIT * EYE_RADIUS_LIMIT - (mid.x * mid.x + mid.z * mid.z);
    const sMax = Math.max(0.8, -dot + Math.sqrt(Math.max(0.25, span)));
    const wantedLook = Math.min(2.4, 0.18 * sep);
    const lookOffsets = [...new Set([0, wantedLook, Math.min(4, 0.38 * sep)])].sort((a, b) => a - b);
    const heights = [2.7, 3.2, 3.8, 4.4, 5, 5.8, 6.8, 8, 9.6, 11.6, 14, 17, 21, 27, 34, 41];
    const spans = [3, 4, 5, 6.2, 7.5, 9, 10.5, 12, 13.5];
    const candidates = [];
    const costOf = (h, s, lookOff) => Math.abs(h - 2.9) * 1.1 + Math.abs(s - 4.6) + Math.abs(lookOff - wantedLook);
    for (const h of heights) {
        for (const s of spans) {
            for (const lookOff of lookOffsets) {
                const sEff = Math.min(s, sMax);
                if (sEff <= lookOff + 0.8) continue;
                candidates.push({
                    h, s: sEff, lookOff,
                    // Prefer a low over-the-shoulder eye (souls framing); the violation
                    // check below still rejects anything that clips a fighter.
                    cost: costOf(h, sEff, lookOff),
                });
            }
        }
    }
    if (hint && Number.isFinite(hint.h) && Number.isFinite(hint.s)) {
        // Hysteresis, not stickiness: the last framing wins ties so the eye does not
        // hunt, but a clearly tighter shot takes over once the fighters close in.
        const s = Math.min(hint.s, sMax);
        const lookOff = hint.lookOff || 0;
        candidates.push({ h: hint.h, s, lookOff, cost: costOf(hint.h, s, lookOff) - 0.75 });
    }
    candidates.sort((a, b) => a.cost - b.cost);
    let best = null;
    let bestViolation = Infinity;
    for (const candidate of candidates) {
        _solveEye.copy(mid).addScaledVector(back, candidate.s);
        _solveEye.y = Math.min(42, Math.max(2.6, playerPos.y + candidate.h));
        _solveLook.copy(mid).addScaledVector(back, candidate.lookOff);
        _solveLook.y = playerPos.y + 1.5;
        const violation = framingViolation(_solveEye, _solveLook, safeAspect, fighters);
        if (violation < 1) {
            return {
                position: _solveEye.clone(),
                look: _solveLook.clone(),
                hint: { h: candidate.h, s: candidate.s, lookOff: candidate.lookOff },
            };
        }
        if (violation < bestViolation) {
            bestViolation = violation;
            best = { h: candidate.h, s: candidate.s, lookOff: candidate.lookOff, eye: _solveEye.clone(), look: _solveLook.clone() };
        }
    }
    if (!best) {
        // Degenerate geometry: frame from above the midpoint rather than crash.
        return {
            position: new THREE.Vector3(mid.x, Math.min(42, Math.max(4, playerPos.y + 8)), mid.z),
            look: new THREE.Vector3(mid.x, playerPos.y + 1.5, mid.z),
            hint: null,
        };
    }
    return {
        position: best.eye,
        look: best.look,
        hint: { h: best.h, s: best.s, lookOff: best.lookOff },
    };
}

/** @param {{ reduced: () => boolean, onChange: (fn: () => void) => () => void }} motion */
export function createEngine(canvas, isMobile, motion) {
    // ---------- Renderer ----------
    const renderer = new THREE.WebGLRenderer({
        canvas,
        // The desktop path smooths edges in the post target; asking twice only burns fill rate.
        antialias: false,
        powerPreference: 'high-performance',
        stencil: false,
    });
    // Quality tiers, highest first. The governor below steps down when frames run long.
    //   3 bloom + MSAA target, 2048 shadows | 2 bloom, 1024 shadows | 1 no bloom | 0 half-rate small shadows
    const MAX_TIER = isMobile ? 1 : 3;
    // Laptop graphics share memory with the CPU: skip the tier they would only be demoted from mid-scene.
    const gl = renderer.getContext?.();
    const gpu = gl?.getExtension?.('WEBGL_debug_renderer_info');
    const integrated = Boolean(gpu) && /Intel(?!.*Arc)|SwiftShader|Basic Render|Radeon\(TM\) Graphics/i.test(String(gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL)));
    let tier = integrated ? Math.min(MAX_TIER, 2) : MAX_TIER;
    canvas.dataset.quality = String(tier);
    const dprCaps = [1, isMobile ? 1.25 : 1.5, 1.5, 1.75];
    const shadowSizes = [512, isMobile ? 512 : 1024, 1024, 2048];
    let dprScale = 1;
    // Shared-memory graphics are bound by pixels, so they get a pixel budget rather than a ratio.
    const pixelBudget = integrated && !isMobile ? 0.8e6 : Infinity;
    const applyPixelRatio = (area = 1) => {
        const ratio = Math.min(window.devicePixelRatio || 1, dprCaps[tier], Math.sqrt(pixelBudget / area));
        renderer.setPixelRatio(ratio * dprScale);
    };
    applyPixelRatio();
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Filmic response: highlights roll off instead of clipping, so fire and steel glints bloom.
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    // r18x folded soft PCF into PCFShadowMap; softness comes from shadow.radius.
    renderer.shadowMap.type = THREE.PCFShadowMap;

    // ---------- Scene & atmosphere ----------
    const scene = new THREE.Scene();
    let reducedMotion = motion.reduced();
    const arena = buildArena(scene, { isMobile, reducedMotion, lite: integrated });
    const atmosphere = buildAtmosphere(scene, { isMobile, reducedMotion });

    const scenery = buildScenery(scene, { isMobile, reducedMotion, lite: integrated });

    // Moonlight casts the fighters' shadows across the paving (the stone itself never casts).
    const moon = arena.moonlight;
    moon.castShadow = true;
    moon.shadow.mapSize.set(shadowSizes[tier], shadowSizes[tier]);
    const sc = moon.shadow.camera;
    sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 4; sc.far = 70;
    sc.updateProjectionMatrix();
    moon.shadow.bias = -0.0006;
    moon.shadow.normalBias = 0.03;
    moon.shadow.radius = 3;

    let envTarget = null;
    try {
        envTarget = buildEnvironment(renderer);
        scene.environment = envTarget.texture;
        scene.environmentIntensity = 0.85;
    } catch {
        envTarget = null;
    }

    const camera = new THREE.PerspectiveCamera(SOLVER_FOV, 16 / 10, 0.12, 170);
    camera.position.set(0, 5.8, 8);

    // ---------- Post: bloom on desktop only (mobile keeps the direct path) ----------
    let composer = null;
    let bloom = null;
    let useComposer = false;
    if (!isMobile) {
        try {
            const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: tier >= 3 ? 4 : 0 });
            composer = new EffectComposer(renderer, target);
            composer.addPass(new RenderPass(scene, camera));
            bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.62, 0.55, 0.82);
            composer.addPass(bloom);
            composer.addPass(new OutputPass());
            useComposer = true;
        } catch {
            composer = null;
        }
    }

    // ---------- Camera rig ----------
    const camRig = {
        mode: 'lock', // 'lock' | 'free'
        pos: new THREE.Vector3(0, 5.8, 8),
        look: new THREE.Vector3(0, 1.5, 0),
        shakeX: 0,
        shakeY: 0,
        shakeZ: 0,
        _hint: null,
        _desiredPos: new THREE.Vector3(),
        _desiredLook: new THREE.Vector3(),
    };

    function updateCamera(dt, playerPos, playerHeading, bossPos, locked) {
        const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 1 / 60;
        const stiffness = 1 - Math.pow(0.0015, safeDt); // frame-rate independent damping
        const solution = solveCameraTargets({
            playerPos,
            bossPos,
            aspect: camera.aspect,
            locked: Boolean(locked && bossPos),
            playerHeading,
            hint: camRig._hint,
        });
        camRig._hint = solution.hint;
        camRig._desiredPos.copy(solution.position);
        camRig._desiredLook.copy(solution.look);
        camRig.pos.lerp(camRig._desiredPos, stiffness);
        camRig.look.lerp(camRig._desiredLook, stiffness);
        applyView(SOLVER_FOV);
    }

    /** Hands the lens to a cinematic; the fight camera later eases on from wherever it ends. */
    function setView(position, look, fov) {
        camRig.pos.copy(position);
        camRig.look.copy(look);
        camRig._hint = null;
        applyView(fov);
    }

    function applyView(fov) {
        if (Math.abs(camera.fov - fov) > 0.01) {
            camera.fov = Math.abs(camera.fov - fov) < 0.4 ? fov : camera.fov + (fov - camera.fov) * 0.35;
            camera.updateProjectionMatrix();
        }
        const shakeScale = reducedMotion ? 0 : 1;
        const shakeX = camRig.shakeX * shakeScale;
        const shakeY = camRig.shakeY * shakeScale;
        const shakeZ = camRig.shakeZ * shakeScale;
        camera.position.set(camRig.pos.x + shakeX, camRig.pos.y + shakeY, camRig.pos.z + shakeZ);
        camera.lookAt(camRig.look.x + shakeX * 0.5, camRig.look.y + shakeY * 0.5, camRig.look.z);
    }

    // ---------- Resize ----------
    function resize() {
        const parent = canvas.parentElement;
        const w = (parent ? parent.clientWidth : canvas.clientWidth) || 1;
        const h = (parent ? parent.clientHeight : canvas.clientHeight) || 1;
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        applyPixelRatio(w * h);
        renderer.setSize(w, h, false);
        if (composer) {
            composer.setPixelRatio(renderer.getPixelRatio());
            composer.setSize(w, h);
        }
        camera.aspect = w / Math.max(h, 1);
        camera.updateProjectionMatrix();
    }
    const onWindowResize = () => resize();
    const stopMotion = motion.onChange(() => {
        reducedMotion = motion.reduced();
        arena.setReducedMotion(reducedMotion);
        atmosphere.setReducedMotion(reducedMotion);
        scenery.setReducedMotion(reducedMotion);
    });
    window.addEventListener('resize', onWindowResize);
    resize();

    // ---------- Quality governor ----------
    // Steps DOWN only (never back up), so a struggling device settles once instead of flapping and
    // recompiling shaders mid-fight. Each step removes the costliest remaining feature.
    function applyTier(next) {
        tier = next;
        canvas.dataset.quality = String(tier);
        // Nothing here may change a shader: a rebuild mid-fight costs far more than the feature saves.
        if (bloom) bloom.enabled = tier >= 2;
        if (composer) {
            for (const target of [composer.renderTarget1, composer.renderTarget2]) {
                const samples = tier >= 3 ? 4 : 0;
                if (target.samples === samples) continue;
                target.samples = samples;
                target.dispose();
            }
        }
        if (moon.shadow.mapSize.x !== shadowSizes[tier]) {
            moon.shadow.mapSize.set(shadowSizes[tier], shadowSizes[tier]);
            moon.shadow.map?.dispose();
            moon.shadow.map = null;
        }
        resize();
    }
    // Leaky bucket: each frame slower than ~28 fps adds to it (more for bigger stalls), every smooth
    // frame drains it. A lone hitch decays away; a sustained run of slow frames fills it quickly.
    const SLOW_MS = 36;
    const BUCKET_LIMIT = 12;
    let warmup = 2500;            // ms; shader compilation and first uploads are not representative
    let bucket = 0;
    let average = 16;
    // Fewer pixels only help when the GPU is the bottleneck. If a cut buys nothing, it is undone for good.
    let trial = null;
    let pixelsHelp = true;
    function updatePerformance(frameSeconds) {
        if (!Number.isFinite(frameSeconds) || frameSeconds <= 0) return;
        if (warmup > 0) { warmup -= Math.min(frameSeconds * 1000, 400); return; }
        const ms = Math.min(frameSeconds * 1000, 250);   // one tab-switch stall must not look like a trend
        average += (Math.min(ms, 80) - average) * 0.05;
        if (trial && (trial.left -= ms) <= 0) {
            if (average > trial.average * 0.93 && average > SLOW_MS) {
                pixelsHelp = false;
                dprScale = trial.scale;
                resize();
            }
            trial = null;
        }
        bucket = Math.max(0, bucket + (ms > SLOW_MS ? 1 + ms / 50 : -0.1));
        if (bucket < BUCKET_LIMIT || trial) return;
        bucket = 0;
        // Bloom and shadows cost little next to resolution, so sharpness goes first and atmosphere last.
        const floor = tier > 0 ? 0.72 : 0.55;
        if (tier === 3) applyTier(2);
        else if (pixelsHelp && dprScale > floor) {
            trial = { scale: dprScale, average, left: 2500 };
            dprScale = Math.max(floor, dprScale - 0.14);
            resize();
        } else if (tier > 0) applyTier(tier - 1);
        warmup = 800;
    }

    // ---------- Per-frame environment animation ----------
    function updateEnvironment(dt, fighters) {
        arena.update(dt);
        atmosphere.update(dt);
        scenery.update(dt, fighters);
    }

    let frame = 0;
    /** Builds every shader the fight can need, hidden effects included, while the menu is up. */
    function prewarm() {
        const target = useComposer ? composer.readBuffer : null;
        renderer.setRenderTarget(target);
        const ready = renderer.compileAsync(scene, camera);
        renderer.setRenderTarget(null);
        return ready;
    }

    function render() {
        renderer.shadowMap.autoUpdate = tier > 0 || (frame++ & 1) === 0;
        if (useComposer) composer.render();
        else renderer.render(scene, camera);
    }

    /** Scale bloom for dramatic beats (phase change, killing blow). */
    function setBloomBoost(amount) {
        if (bloom && useComposer) bloom.strength = 0.62 + Math.max(0, amount);
    }

    function getStats() {
        const info = renderer.info;
        return {
            drawCalls: info.render.calls,
            triangles: info.render.triangles,
            pixelRatio: renderer.getPixelRatio(),
            tier,
        };
    }

    return {
        renderer, scene, camera,
        prewarm, updateCamera, setView, updateEnvironment, render, resize, camRig,
        getStats, updatePerformance, arena, atmosphere, scenery, setBloomBoost, disturb: scenery.disturb,
        dispose() {
            window.removeEventListener('resize', onWindowResize);
            stopMotion();
            composer?.dispose();
            envTarget?.dispose();
            const disposed = new Set();
            scene.traverse((object) => {
                if (object.isInstancedMesh) object.dispose();
                if (object.geometry && !disposed.has(object.geometry)) {
                    disposed.add(object.geometry);
                    object.geometry.dispose();
                }
                const materials = Array.isArray(object.material) ? object.material : (object.material ? [object.material] : []);
                for (const material of materials) {
                    if (disposed.has(material)) continue;
                    disposed.add(material);
                    for (const value of Object.values(material)) {
                        if (value && value.isTexture && !disposed.has(value)) {
                            disposed.add(value);
                            value.dispose();
                        }
                    }
                    material.dispose();
                }
            });
            renderer.dispose();
        },
    };
}

/** Clamp a position vector to stay inside the arena. */
export function clampToArena(pos, radius = ARENA_RADIUS - 1.1) {
    const d = Math.hypot(pos.x, pos.z);
    if (d > radius) {
        const s = radius / d;
        pos.x *= s;
        pos.z *= s;
    }
}
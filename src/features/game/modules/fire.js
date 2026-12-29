/** Procedural fire shared by the braziers, the cinder waves and the eruptions. */
import * as THREE from 'three';

const NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return vn(p) * 0.55 + vn(p * 2.1 + 3.7) * 0.3 + vn(p * 4.3 + 9.1) * 0.15; }`;

/**
 * @param {{ billboard?: boolean, tile?: number, taper?: number, power?: number, tint?: number }} [options]
 * billboard turns instanced planes to the camera; tile repeats the flame tongues across the surface.
 */
export function fireMaterial({ billboard = false, tile = 1, taper = 1, power = 1, tint = 0xffffff } = {}) {
    return new THREE.ShaderMaterial({
        uniforms: {
            time: { value: 0 }, opacity: { value: 1 }, power: { value: power }, tint: { value: new THREE.Color(tint) },
        },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: `
varying vec2 vUv; varying float vSeed;
void main(){
  vUv = uv;
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
  #endif
  vSeed = fract(m[3].x * 0.37 + m[3].z * 0.73) * 40.0;
  ${billboard ? `
  vec4 base = viewMatrix * vec4(m[3].xyz, 1.0);
  vec3 upView = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  base.xyz += vec3(1.0, 0.0, 0.0) * position.x * length(m[0].xyz) + upView * position.y * length(m[1].xyz);
  gl_Position = projectionMatrix * base;` : `
  gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.0);`}
}`,
        fragmentShader: `
uniform float time, opacity, power; uniform vec3 tint;
varying vec2 vUv; varying float vSeed;
${NOISE}
void main(){
  float y = vUv.y;
  float x = (vUv.x - 0.5) * 2.0;
  float n = fbm(vec2(vUv.x * 3.0 * ${tile.toFixed(2)} + vSeed, y * 2.4 - time * 2.1 + vSeed));
  float edge = 1.0 - smoothstep(0.0, 1.0, abs(x) * mix(1.0, 1.0 + y * 1.4, ${taper.toFixed(2)}));
  float body = edge * 1.25 + n * 1.1 - y * 1.45 - 0.32;
  float a = smoothstep(0.0, 0.55, body) * smoothstep(0.0, 0.06, y);
  vec3 c = mix(vec3(0.85, 0.1, 0.02), vec3(1.0, 0.42, 0.08), smoothstep(0.05, 0.5, body));
  c = mix(c, vec3(1.0, 0.86, 0.5), smoothstep(0.45, 1.0, body));
  gl_FragColor = vec4(c * tint * power * a * opacity, a * opacity);
}`,
    });
}

/** Draws the Warden's live hazards from combat's plain data. */
export class HazardView {
    constructor(scene, isMobile) {
        this.waves = Array.from({ length: isMobile ? 3 : 6 }, () => {
            // A bowed wall of fire, open side toward the caster.
            const geometry = new THREE.CylinderGeometry(1.25, 1.05, 1.25, 20, 1, true, -0.8, 1.6);
            geometry.translate(0, 0.62, -0.85);
            const mesh = new THREE.Mesh(geometry, fireMaterial({ tile: 2.2, taper: 0, power: 2.1 }));
            mesh.visible = false;
            mesh.frustumCulled = false;
            mesh.renderOrder = 6;
            scene.add(mesh);
            return mesh;
        });
        const ring = new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2);
        this.marks = Array.from({ length: 6 }, () => {
            const mark = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({
                color: new THREE.Color(0xff4a1a).multiplyScalar(2), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
            }));
            const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1, 4, 22, 1, true).translate(0, 2, 0), fireMaterial({ tile: 2.6, taper: 0, power: 2.4 }));
            mark.visible = pillar.visible = false;
            pillar.renderOrder = 6;
            scene.add(mark, pillar);
            return { mark, pillar, burst: 0 };
        });
        this.time = 0;
    }

    /** @param {number} x @param {number} z @param {number} radius */
    burst(x, z, radius) {
        const item = this.marks.reduce((a, b) => (a.burst <= b.burst ? a : b));
        item.burst = 0.55;
        item.pillar.position.set(x, 0, z);
        item.pillar.userData.radius = radius;
    }

    /** @param {number} dt @param {{ kind: string, x: number, z: number, heading?: number, age: number, placed?: boolean }[]} hazards @param {number} fuse @param {number} waveLife */
    update(dt, hazards, fuse, waveLife) {
        this.time += dt;
        const waves = hazards.filter((h) => h.kind === 'wave');
        this.waves.forEach((mesh, i) => {
            const h = waves[i];
            mesh.visible = Boolean(h);
            if (!h) return;
            mesh.position.set(h.x, 0, h.z);
            mesh.rotation.y = h.heading ?? 0;
            const grow = Math.min(1, h.age * 7);
            const fade = Math.min(1, (waveLife - h.age) * 4);
            mesh.scale.set(grow, grow * (0.85 + fade * 0.25), grow);
            mesh.material.uniforms.time.value = this.time * 1.6;
            mesh.material.uniforms.opacity.value = Math.max(0, fade);
        });
        const marks = hazards.filter((h) => h.kind === 'eruption' && h.placed);
        this.marks.forEach((item, i) => {
            const h = marks[i];
            item.mark.visible = Boolean(h);
            if (h) {
                const k = Math.min(1, h.age / fuse);
                const s = 1.45 * (1.35 - 0.35 * k);
                item.mark.position.set(h.x, 0.05, h.z);
                item.mark.scale.set(s, 1, s);
                item.mark.material.opacity = (0.3 + k * 0.7) * (0.7 + 0.3 * Math.sin(this.time * 26));
            }
            item.burst = Math.max(0, item.burst - dt);
            item.pillar.visible = item.burst > 0;
            if (item.burst > 0) {
                const k = 1 - item.burst / 0.55;
                const r = (item.pillar.userData.radius || 1.4) * (0.7 + 0.4 * k);
                item.pillar.scale.set(r, 0.35 + Math.sin(Math.min(1, k * 1.5) * Math.PI / 2) * 0.85, r);
                item.pillar.material.uniforms.time.value = this.time * 2;
                item.pillar.material.uniforms.opacity.value = Math.pow(1 - k, 0.7);
            }
        });
    }
}

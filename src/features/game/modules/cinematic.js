/**
 * Camera direction. A shot is a pure function of its own 0..1 progress, so a scene can be played,
 * skipped or tested without a renderer. `cue` fires once when its moment passes.
 */
import * as THREE from 'three';

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const out = (x) => 1 - Math.pow(1 - x, 3);
const mix = (a, b, k) => a + (b - a) * k;

/**
 * @param {{ x: number, z: number }} boss
 * @param {{ x: number, z: number }} player
 * @param {() => { position: THREE.Vector3, look: THREE.Vector3 }} gameplayView where the fight camera will be
 */
export function introScene(boss, player, gameplayView) {
    const B = new THREE.Vector3(boss.x, 0, boss.z);
    const around = (angle, radius, y) => [B.x + Math.sin(angle) * radius, y, B.z + Math.cos(angle) * radius];
    const last = { position: new THREE.Vector3(), look: new THREE.Vector3() };
    return {
        shots: [
            {   // The ruin: down from the moonlit arches to the figure in the middle.
                duration: 3.6,
                fov: (p) => mix(50, 36, ease(p)),
                view: (p) => [[mix(-6.5, -1.5, ease(p)), mix(11, 1.5, ease(p)), mix(13, 5.6, ease(p))], [B.x, mix(4.2, 1.0, ease(p)), B.z]],
            },
            {   // The Warden, kneeling: a slow arc round the helm until the eyes light.
                duration: 3.3,
                fov: () => 26,
                view: (p) => {
                    const [x, y, z] = around(mix(1.0, 0.3, ease(p)), mix(3.9, 3.1, p), mix(1.0, 1.75, p));
                    return [[x, y, z], [B.x, mix(1.3, 1.78, p), B.z + 0.25]];
                },
            },
            {   // He stands. Low lens, so he keeps on rising.
                duration: 2.3,
                fov: (p) => mix(38, 46, ease(p)),
                view: (p) => {
                    const [x, y, z] = around(mix(-0.55, -0.22, ease(p)), mix(3.1, 4.3, ease(p)), 0.38);
                    return [[x, y, z], [B.x, mix(1.2, 2.0, ease(p)), B.z]];
                },
            },
            {   // The roar and the name.
                duration: 2.7,
                fov: (p) => mix(56, 44, out(p)),
                view: (p) => {
                    const [x, y, z] = around(mix(0.2, 0.08, p), mix(4.4, 5.6, out(p)), mix(1.0, 1.5, p));
                    return [[x, y, z], [B.x, 1.8, B.z]];
                },
            },
            {   // Sweep back over the player's shoulder and hand over control.
                duration: 1.7,
                fov: (p) => mix(44, 55, ease(p)),
                view: (p) => {
                    const g = gameplayView();
                    const k = ease(p);
                    const from = around(0.08, 5.6, 1.5);
                    const swing = Math.sin(k * Math.PI) * 2.6;
                    last.position.set(mix(from[0], g.position.x, k) + swing, mix(from[1], g.position.y, k), mix(from[2], g.position.z, k));
                    last.look.set(mix(B.x, g.look.x, k), mix(1.8, g.look.y, k), mix(B.z, g.look.z, k));
                    return [last.position.toArray(), last.look.toArray()];
                },
            },
        ],
        cues: [
            [0.5, 'line1'], [3.4, 'lineOff'], [4.0, 'line2'], [5.9, 'eyes'], [6.85, 'lineOff'],
            [6.9, 'rise'], [8.1, 'ignite'], [9.25, 'roar'], [9.6, 'title'], [11.7, 'titleOff'], [11.9, 'ready'],
        ],
    };
}

/** Short reveal while the Warden roars into a new phase. */
export function phaseScene(boss, heading, phase) {
    const side = phase === 2 ? 1 : -1;
    return {
        shots: [{
            duration: 1.35,
            fov: (p) => mix(40, 50, out(p)),
            view: (p) => {
                const a = heading + side * mix(0.75, 0.2, ease(p));
                const r = mix(3.0, 4.4, out(p));
                return [[boss.x + Math.sin(a) * r, mix(0.5, 1.0, p), boss.z + Math.cos(a) * r], [boss.x, 1.85, boss.z]];
            },
        }],
        cues: [],
    };
}

/** The killing blow, orbiting the fall. */
export function deathScene(boss, heading) {
    return {
        shots: [{
            duration: 3.6,
            fov: (p) => mix(34, 46, ease(p)),
            view: (p) => {
                const a = heading + mix(0.95, -0.35, ease(p));
                return [[boss.x + Math.sin(a) * mix(3.3, 5.4, p), mix(0.7, 2.3, ease(p)), boss.z + Math.cos(a) * mix(3.3, 5.4, p)], [boss.x, mix(1.4, 0.4, ease(p)), boss.z]];
            },
        }],
        cues: [],
    };
}

export class Director {
    constructor() {
        this.scene = null;
        this.time = 0;
        this.position = new THREE.Vector3();
        this.look = new THREE.Vector3();
        this.fov = 55;
        this.onCue = null;
        this.onEnd = null;
    }

    get playing() { return this.scene !== null; }
    get duration() { return this.scene ? this.scene.shots.reduce((n, s) => n + s.duration, 0) : 0; }

    /**
     * @param {{ shots: any[], cues: any[] }} scene
     * @param {{ onCue?: ((cue: string) => void) | null, onEnd?: (() => void) | null }} [handlers]
     */
    play(scene, { onCue = null, onEnd = null } = {}) {
        this.scene = scene;
        this.time = 0;
        this.cue = 0;
        this.onCue = onCue;
        this.onEnd = onEnd;
        this.update(0);
    }

    /** Ends now. Cues that have not fired are dropped; the caller sets the end state in onEnd. */
    stop() {
        if (!this.scene) return;
        this.scene = null;
        const end = this.onEnd;
        this.onEnd = this.onCue = null;
        end?.();
    }

    update(dt) {
        if (!this.scene) return;
        this.time += dt;
        const { shots, cues } = this.scene;
        while (this.scene && this.cue < cues.length && cues[this.cue][0] <= this.time) this.onCue?.(cues[this.cue++][1]);
        let t = this.time;
        let shot = shots[shots.length - 1];
        let p = 1;
        for (const s of shots) {
            if (t < s.duration) { shot = s; p = clamp01(t / s.duration); break; }
            t -= s.duration;
        }
        const [eye, look] = shot.view(p);
        this.position.set(...eye);
        this.look.set(...look);
        this.fov = shot.fov(p);
        if (this.time >= this.duration) this.stop();
    }
}

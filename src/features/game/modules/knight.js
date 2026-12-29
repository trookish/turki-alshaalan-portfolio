/**
 * Souls-like Battle Game - Knight Rig
 * Procedural plate-armoured knight (geometry and cloth live in armor.js, poses in moves.js). Hierarchy:
 *   root → spin (somersault / spin-slash yaw) → body (hip position) → pelvis (legs) + upper (torso/head/arms)
 *
 * A frame is built in layers:
 *   1. a keyed pose for the state; attacks play hips first, then shoulders, arm and blade;
 *   2. the difference to the last pose, which decays, so a cancel answers at once and still flows;
 *   3. momentum from how the root really moves (lean, bank, flinch) and springs on blade, head and cloth;
 *   4. the joints: hands and feet are placed by two-bone solvers. Feet are planted in the world and step when
 *      the stance leaves them behind; tuck states (roll, knockdown, kneel, leap, death) fold the legs directly.
 */
import * as THREE from 'three';
import {
    blobTexture, bladeShape, clothTexture, createCape, cuirass, drape, fuse, plateCurve, ribbon,
    shieldFace, shieldRim, steelMaps, turned, withRim,
} from './armor.js';
import { attackKeys, BOSS, GROUPS, HERO, POSE_KEYS, STAND as legH } from './moves.js';

const torsoH = 0.62;
const headH = 0.3;
const thigh = 0.34;
const shin = 0.30;
const upperArm = 0.29;
const foreArm = 0.262;   // elbow to the middle of the grip
const ankleY = 0.09;     // resting ankle height (puts a sole on the floor)
const maxReach = 0.6395;
const freeGlide = 0.12;  // seconds to fold the legs into / out of a direct chain

function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
function easeOut(x) { return 1 - (1 - x) * (1 - x); }
function easeInOut(x) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }
function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }
function easeInOutSine(x) { return 0.5 - 0.5 * Math.cos(Math.PI * x); }
function lerp(a, b, t) { return a + (b - a) * t; }
function approach(x, target, step) { return x < target ? Math.min(target, x + step) : Math.max(target, x - step); }
function wrapAngle(x) { return x - Math.round(x / (Math.PI * 2)) * Math.PI * 2; }

// States whose first frames matter for gameplay: the previous pose lets go faster.
const HARD_STATES = new Set(['attack', 'dead', 'guardbroken', 'knockdown', 'stanceBreak', 'roar', 'stagger']);
const QUICK = new Set(['roll', 'backstep', 'parry']);
const STRIKE = ['chamber', 'contact', 'follow', 'settle'];
const TURNS = ['spinX', 'spinY', 'bladeY', 'bladeX', 'bladeZ'];
const FOOT_KEYS = ['stepLX', 'stepLZ', 'stepRX', 'stepRZ', 'liftL', 'liftR', 'toeL', 'toeR'];

/** A value that chases its target with a little momentum. */
class Spring {
    constructor(stiffness, damping) {
        this.k = stiffness;
        this.c = damping;
        this.x = null;
        this.v = 0;
    }

    step(target, dt) {
        if (this.x === null || dt <= 0) { this.x ??= target; return this.x; }
        const h = dt / 3;
        for (let i = 0; i < 3; i++) {
            this.v += ((target - this.x) * this.k - this.v * this.c) * h;
            this.x += this.v * h;
        }
        return this.x;
    }
}

export function createKnight({ color = 0x4ade80, darkColor = 0x1a1d1f, scale = 1, isBoss = false } = {}) {
    // Per-rig materials; geometry of one bone and one material is merged into one draw.
    const steel = steelMaps();
    const metal = (hex, roughness, metalness, bump) => withRim(new THREE.MeshStandardMaterial({
        color: hex, metalness, roughness, normalMap: steel.normal, roughnessMap: steel.rough,
        normalScale: new THREE.Vector2(bump, bump),
    }), isBoss ? 0xe8885c : 0x9fc4ff, isBoss ? 0.2 : 0.36);
    const armorMat = metal(isBoss ? 0x35353a : 0x8b949b, isBoss ? 0.55 : 0.46, 0.88, isBoss ? 0.42 : 0.35);
    const edgeMat = metal(isBoss ? 0x7d6a55 : 0xb9a06a, 0.42, 0.9, 0.35);
    const darkMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(darkColor).lerp(new THREE.Color(0x1d1e21), 0.65), metalness: 0.35, roughness: 0.85,
        normalMap: steel.normal, normalScale: new THREE.Vector2(1.4, 1.4),
    });
    const accent = new THREE.Color(isBoss ? 0x3a0d0b : 0x24324a).lerp(new THREE.Color(color), isBoss ? 0.08 : 0.06);
    const clothMat = withRim(new THREE.MeshStandardMaterial({
        color: accent, side: THREE.DoubleSide, roughness: 0.95, metalness: 0,
    }), isBoss ? 0xff5a24 : 0x9fc4ff, 0.28);
    const capeMat = clothMat.clone();
    withRim(capeMat, isBoss ? 0xff5a24 : 0x9fc4ff, 0.3);
    capeMat.color.set(0xffffff);
    capeMat.map = clothTexture(accent, isBoss ? 0.3 : 0.1);
    capeMat.alphaTest = 0.5;
    const visorMat = new THREE.MeshBasicMaterial({ color: isBoss ? new THREE.Color(0xff5a1c).multiplyScalar(2.6) : 0x050607 });
    const bladeMat = metal(isBoss ? 0x55565c : 0xcfd8de, 0.3, 0.95, 0.25);

    const group = (name, parent, x = 0, y = 0, z = 0) => {
        const node = new THREE.Group();
        node.name = name;
        node.position.set(x, y, z);
        parent?.add(node);
        return node;
    };
    /** One mesh from many shapes: [geometry, position, rotation, scale]. */
    const part = (name, parent, material, pieces, origin = null) => {
        const node = new THREE.Mesh(fuse(pieces), material);
        node.name = name;
        if (origin) {
            node.geometry.translate(-origin[0], -origin[1], -origin[2]);
            node.position.set(...origin);
        }
        node.castShadow = true;
        parent.add(node);
        return node;
    };

    const root = group('knight');
    const spin = group('spin', root);
    const body = group('hips', spin, 0, legH);
    const pelvis = group('pelvis', body);      // carries the legs, so the hips can turn under the chest
    const upper = group('upper', body);
    const bulk = isBoss ? 1.16 : 1;

    // --- Torso: a waisted cuirass over mail, faulds and tassets ---
    part('mail', upper, darkMat, [
        [turned([[0.10, 0.62], [0.15, 0.55], [0.165, 0.3], [0.145, 0.12], [0.175, 0], [0.215, -0.2], [0.21, -0.23]], 20), [0, 0, 0], null, [bulk * 1.06, 1, 0.8]],
    ]);
    const torso = part('breastplate', upper, armorMat, [
        [cuirass(isBoss), [0, 0, 0]],
        [turned([[0.168, 0.13], [0.2, 0.05], [0.196, 0.045]], 24), [0, 0, 0], null, [1, 1, 0.82]],
        [turned([[0.186, 0.07], [0.216, -0.015], [0.212, -0.02]], 24), [0, 0, 0], null, [1, 1, 0.82]],
        [turned([[0.202, 0.005], [0.236, -0.085], [0.232, -0.09]], 24), [0, 0, 0], null, [1, 1, 0.82]],
    ]);
    torso.scale.set(bulk, 1, isBoss ? 1.1 : 1);
    part('trim', upper, edgeMat, [
        [new THREE.TorusGeometry(0.158, 0.013, 6, 28), [0, 0.135, 0], [Math.PI / 2, 0, 0], [bulk, 0.84, 1]],
        [new THREE.TorusGeometry(0.112, 0.016, 6, 24), [0, 0.6, 0], [Math.PI / 2, 0, 0], [1, 0.86, 1]],
        [turned([[0.085, 0.67], [0.1, 0.62], [0.135, 0.565], [0.13, 0.56]], 20), [0, 0, 0], null, [1, 1, 0.86]],
        [new THREE.CylinderGeometry(0.034, 0.034, 0.03, 12), [0, 0.135, 0.142], [Math.PI / 2, 0, 0]],
    ]);
    for (const side of [-1, 1]) {
        part('tasset', upper, armorMat, [
            [plateCurve(0.17, 0.2, 0.13), [side * 0.145 * bulk, -0.14, 0.085], [-0.2, side * 0.42, side * 0.1]],
            [plateCurve(0.15, 0.13, 0.11), [side * 0.155 * bulk, -0.255, 0.115], [-0.28, side * 0.42, side * 0.12]],
        ]);
    }
    const tabard = group('tabard', upper, 0, 0.04, 0.178);
    part('tabard-upper', tabard, clothMat, [[drape(0.17, 0.24), [0, -0.12, 0]]]);
    const tabardTip = group('tabard-tip', tabard, 0, -0.235, 0);
    part('tabard-hem', tabardTip, clothMat, [[drape(0.185, 0.25), [0, -0.12, 0.004]]]);

    // --- Head ---
    const head = group('head', upper, 0, torsoH + headH / 2 + 0.01);
    if (isBoss) {
        part('helmet', head, armorMat, [
            [turned([[0.002, 0.2], [0.05, 0.175], [0.096, 0.1], [0.112, 0.01], [0.108, -0.07], [0.09, -0.14], [0.07, -0.15]], 24), [0, 0, 0], null, [1, 1, 1.12]],
            [new THREE.ConeGeometry(0.1, 0.17, 4, 1), [0, -0.085, 0.075], [Math.PI - 0.25, Math.PI / 4, 0], [0.82, 1, 0.6]],
            [new THREE.BoxGeometry(0.02, 0.2, 0.05), [0, 0.07, 0.112], [-0.32, 0, 0]],
        ]);
    } else {
        part('helmet', head, armorMat, [
            [turned([[0.002, 0.185], [0.045, 0.168], [0.09, 0.105], [0.108, 0.02], [0.105, -0.06], [0.088, -0.135], [0.078, -0.14]], 24), [0, 0, 0], null, [1, 1, 1.12]],
            [turned([[0.012, 0.13], [0.05, 0.05], [0.086, -0.03], [0.09, -0.04]], 18), [0, -0.04, 0.075], [Math.PI / 2 + 0.12, 0, 0], [1, 1, 0.86]],
            [new THREE.TorusGeometry(0.105, 0.008, 5, 24, Math.PI), [0, 0.07, 0], [0, Math.PI / 2, 0], [1.14, 1.12, 1]],
        ]);
    }
    const visor = part('visor', head, visorMat, isBoss ? [
        [new THREE.BoxGeometry(0.06, 0.013, 0.02), [-0.042, 0.022, 0.116], [0, -0.42, -0.24]],
        [new THREE.BoxGeometry(0.06, 0.013, 0.02), [0.042, 0.022, 0.116], [0, 0.42, 0.24]],
    ] : [
        [new THREE.TorusGeometry(0.112, 0.0085, 5, 20, 1.7), [0, 0.02, 0.006], [Math.PI / 2, 0, Math.PI / 2 - 0.85], [1.12, 1, 1]],
    ], [0, 0.02, 0.12]);
    const plume = group('plume', head, 0, 0.17, -0.03);
    part('crest', plume, clothMat, isBoss ? [
        [ribbon([[0, 0, 0], [0, 0.02, -0.12], [0, -0.1, -0.24], [0, -0.3, -0.28]], 0.034)],
        [ribbon([[0.03, 0, 0], [0.07, 0.0, -0.11], [0.1, -0.13, -0.2], [0.09, -0.32, -0.22]], 0.024)],
        [ribbon([[-0.03, 0, 0], [-0.07, 0.0, -0.11], [-0.1, -0.13, -0.2], [-0.09, -0.32, -0.22]], 0.024)],
    ] : [
        [ribbon([[0, -0.02, 0.02], [0, 0.1, -0.03], [0, 0.1, -0.16], [0, -0.05, -0.27], [0, -0.2, -0.29]], 0.036)],
    ]);
    if (isBoss) {
        for (const side of [-1, 1]) {
            part(`horn-${side}`, head, edgeMat, [
                [ribbon([[side * 0.085, 0.08, 0], [side * 0.2, 0.12, -0.03], [side * 0.29, 0.27, -0.05], [side * 0.25, 0.46, 0.03]], 0.034, 0.05)],
                [ribbon([[side * 0.2, 0.125, -0.03], [side * 0.3, 0.13, 0.03], [side * 0.35, 0.21, 0.09]], 0.02, 0.05)],
                [ribbon([[side * 0.285, 0.26, -0.05], [side * 0.37, 0.32, -0.08], [side * 0.4, 0.43, -0.07]], 0.017, 0.05)],
            ], [side * 0.2, 0.19, -0.025]);
        }
        part('crown', head, edgeMat, [
            [new THREE.TorusGeometry(0.108, 0.013, 6, 28), [0, 0.095, 0], [Math.PI / 2, 0, 0], [1, 1.12, 1]],
            ...[-1.1, -0.55, 0, 0.55, 1.1].map((a) => [
                new THREE.ConeGeometry(0.018, a === 0 ? 0.2 : 0.13, 4), [Math.sin(a) * 0.113, a === 0 ? 0.185 : 0.155, Math.cos(a) * 0.126], [0.16 * Math.cos(a), 0, -0.16 * Math.sin(a)],
            ]),
        ]);
    }

    // --- Limbs ---
    const limbs = {};
    const thick = isBoss ? 1.16 : 1;
    const shoulderX = isBoss ? 0.29 : 0.232;
    for (const [side, sign] of [['L', -1], ['R', 1]]) {
        const leg = group(`hip-${side}`, pelvis, sign * (isBoss ? 0.12 : 0.1));
        leg.rotation.order = 'ZXY';
        part(`cuisses-${side}`, leg, armorMat, [
            [turned([[0.075, 0.02], [0.096, -0.05], [0.094, -0.16], [0.074, -0.29], [0.07, -0.3]], 18), [0, 0, 0], null, [thick, 1, thick * 1.08]],
        ]);
        const knee = group(`knee-${side}`, leg, 0, -0.34, 0);
        part(`poleyn-${side}`, knee, edgeMat, [
            [new THREE.SphereGeometry(0.076, 16, 10), [0, 0.0, 0.014], null, [thick * 0.96, thick * 0.92, thick]],
            [new THREE.ConeGeometry(0.052, 0.05, 14), [0, 0.0, 0.088 * thick], [Math.PI / 2, 0, 0]],
            [new THREE.CylinderGeometry(0.046, 0.046, 0.012, 12), [sign * 0.074 * thick, 0, 0], [0, 0, Math.PI / 2]],
        ]);
        part(`greave-${side}`, knee, armorMat, [
            [turned([[0.06, -0.035], [0.071, -0.1], [0.064, -0.18], [0.048, -0.265], [0.056, -0.29]], 18), [0, 0, -0.004], null, [thick, 1, thick * 1.14]],
        ]);
        const foot = group(`ankle-${side}`, knee, 0, -0.30, 0);
        foot.rotation.order = 'XZY';
        part(`sabatons-${side}`, foot, armorMat, [
            [new THREE.SphereGeometry(0.07, 14, 8), [0, -0.018, 0.0], null, [0.86 * thick, 0.88, 1.05]],
            [new THREE.SphereGeometry(0.07, 14, 8), [0, -0.044, 0.085], null, [0.84 * thick, 0.56, 1.5]],
            [new THREE.ConeGeometry(0.045, 0.12, 10), [0, -0.054, 0.2], [Math.PI / 2, 0, 0], [thick, 1, 0.56]],
            [new THREE.BoxGeometry(0.095, 0.018, 0.27), [0, -0.077, 0.05]],
        ]);

        const arm = group(`shoulder-${side}`, upper, sign * shoulderX, 0.53, 0);
        const big = isBoss ? (sign < 0 ? 1.42 : 1.22) : 1;
        const cap = () => new THREE.SphereGeometry(0.115, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
        part(`pauldron-${side}`, arm, armorMat, [
            [cap(), [sign * 0.018, -0.01, 0], [0, 0, -sign * 0.32], [big, big * 0.98, big * 1.04]],
            [cap(), [sign * 0.036, -0.058, 0], [0, 0, -sign * 0.4], [big * 0.92, big * 0.84, big * 0.98]],
            [cap(), [sign * 0.046, -0.104, 0], [0, 0, -sign * 0.46], [big * 0.82, big * 0.72, big * 0.88]],
        ]);
        part(`pauldron-lame-${side}`, arm, edgeMat, isBoss ? [
            [new THREE.TorusGeometry(0.114, 0.009, 5, 24), [sign * 0.014, -0.028, 0], [Math.PI / 2, -sign * 0.32, 0], [big, big * 1.04, 1]],
            ...[-0.5, 0.1, 0.7].slice(0, sign < 0 ? 3 : 1).map((a) => [
                new THREE.ConeGeometry(0.024, 0.17, 6), [sign * (0.07 + 0.03 * Math.cos(a)), 0.12, Math.sin(a) * 0.1], [a * 0.55, 0, -sign * 0.6],
            ]),
        ] : [
            [new THREE.TorusGeometry(0.114, 0.009, 5, 24), [sign * 0.014, -0.028, 0], [Math.PI / 2, -sign * 0.32, 0], [big, big * 1.04, 1]],
        ]);
        part(`rerebrace-${side}`, arm, darkMat, [
            [turned([[0.05, 0.02], [0.062, -0.09], [0.056, -0.2], [0.046, -0.29]], 14), [0, 0, 0], null, [thick, 1, thick]],
        ]);
        const elbow = group(`elbow-${side}`, arm, 0, -0.29, 0);
        part(`couter-${side}`, elbow, edgeMat, [
            [new THREE.SphereGeometry(0.058, 14, 10), [0, 0, -0.006], null, [thick, thick, thick]],
            [new THREE.ConeGeometry(0.044, 0.05, 12), [sign * 0.056 * thick, 0, -0.01], [0, 0, -sign * Math.PI / 2]],
        ]);
        part(`vambrace-${side}`, elbow, armorMat, [
            [turned([[0.05, -0.035], [0.057, -0.08], [0.046, -0.185], [0.062, -0.212], [0.058, -0.218]], 16), [0, 0, 0], null, [thick, 1, thick]],
        ]);
        // A closed fist around the grip rather than a mitten block.
        part(`gauntlet-${side}`, elbow, darkMat, [
            [new THREE.SphereGeometry(0.05, 12, 8), [0, -0.246, 0], null, [0.94 * thick, 0.86, thick]],
            ...[0, 1, 2, 3].map((i) => [
                new THREE.CapsuleGeometry(0.0145, 0.05, 3, 6), [sign * -0.012, -0.226 - i * 0.022, 0.04], [0, 0, Math.PI / 2], [thick, thick, thick],
            ]),
            [new THREE.CapsuleGeometry(0.016, 0.035, 3, 6), [sign * -0.046, -0.235, 0.014], [0.5, 0, 0.2]],
        ]);
        limbs[`leg${side}`] = leg;
        limbs[`knee${side}`] = knee;
        limbs[`foot${side}`] = foot;
        limbs[`arm${side}`] = arm;
        limbs[`elbow${side}`] = elbow;
    }
    const { elbowR, elbowL } = limbs;

    // --- Sword: an arming sword for the player, a runed greatsword for the Warden ---
    const reach = isBoss ? 1.34 : 0.96;
    const width = isBoss ? 0.078 : 0.044;
    const sword = group('sword', elbowR, 0, -0.262, 0);
    part('grip', sword, darkMat, [
        [new THREE.CylinderGeometry(0.0165, 0.019, isBoss ? 0.26 : 0.17, 10), [0, isBoss ? 0.075 : 0.035, 0]],
    ]);
    part('crossguard', sword, edgeMat, [
        [ribbon([[-0.16 * bulk, -0.085, 0], [-0.09, -0.058, 0], [0, -0.054, 0], [0.09, -0.058, 0], [0.16 * bulk, -0.085, 0]], 0.016)],
        [new THREE.SphereGeometry(0.03, 12, 8), [0, -0.056, 0], null, [1, 0.8, 0.9]],
        [new THREE.SphereGeometry(0.03, 12, 8), [0, isBoss ? 0.215 : 0.13, 0], null, [1, 1.05, 0.7]],
    ]);
    const blade = part('blade', sword, bladeMat, [[bladeShape(width, reach, isBoss), [0, 0, 0]]]);
    const runeMat = new THREE.MeshBasicMaterial({ color: isBoss ? new THREE.Color(0xff4a14).multiplyScalar(1.6) : 0x5f6b74 });
    part('blade-ridge', sword, runeMat, isBoss
        ? Array.from({ length: 7 }, (_, i) => [new THREE.BoxGeometry(0.012, 0.075 - (i % 2) * 0.03, 0.03), [(i % 2 ? 1 : -1) * 0.008, -0.2 - i * 0.125, 0], [0, 0, (i % 2 ? 1 : -1) * 0.35]])
        : [[new THREE.BoxGeometry(0.007, 0.56, 0.0215), [0, -0.38, 0]]]);
    // Weapon-trail anchors, children of the sword at the blade root and tip.
    const bladeBase = group('blade-base', sword, 0, -0.08, 0);
    const bladeTip = group('blade-tip', sword, 0, -reach, 0);

    // A flask in the sword hand, shown only while drinking.
    const flask = part('flask', elbowR, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa63a).multiplyScalar(1.5) }), [
        [turned([[0.012, 0.075], [0.014, 0.045], [0.036, 0.015], [0.034, -0.025], [0.012, -0.036]], 12), [-0.02, -0.262, 0.075], [-0.5, 0, 0.25]],
    ]);
    flask.castShadow = false;
    flask.visible = false;

    // --- Shield: curved, with a beaten rim ---
    const shield = group('shield', elbowL, -0.03, -0.14, isBoss ? 0.1 : 0.095);
    const outline = isBoss
        ? [[0, 0.3], [0.13, 0.22], [0.24, 0.26], [0.21, 0.02], [0.15, -0.2], [0, -0.42], [-0.15, -0.2], [-0.21, 0.02], [-0.24, 0.26], [-0.13, 0.22]]
        : [[0, 0.3], [0.13, 0.285], [0.225, 0.24], [0.23, 0.08], [0.18, -0.14], [0, -0.42], [-0.18, -0.14], [-0.23, 0.08], [-0.225, 0.24], [-0.13, 0.285]];
    part('shield-face', shield, isBoss ? armorMat : clothMat, [[shieldFace(outline), [0, 0, 0]]]);
    part('shield-rim', shield, edgeMat, [
        [shieldRim(outline)],
        [new THREE.SphereGeometry(0.052, 14, 8), [0, 0.03, 0.045], null, [1, 1, 0.7]],
        ...(isBoss
            ? [[new THREE.ConeGeometry(0.03, 0.15, 8), [0, 0.03, 0.12], [Math.PI / 2, 0, 0]]]
            : [[new THREE.BoxGeometry(0.02, 0.5, 0.012), [0, -0.03, 0.047]], [new THREE.BoxGeometry(0.33, 0.02, 0.012), [0, 0.1, 0.038]]]),
    ]);

    // --- Cape: a small cloth simulation pinned across the shoulders ---
    const cape = group('cape', upper, 0, 0.545, -0.125);
    part('cape-clasp', cape, edgeMat, [
        [new THREE.SphereGeometry(0.026, 10, 8), [-shoulderX * 0.78, 0.02, 0.05]],
        [new THREE.SphereGeometry(0.026, 10, 8), [shoulderX * 0.78, 0.02, 0.05]],
    ]);
    const capeTip = group('cape-tip', cape, 0, -0.4, -0.015);
    const cloth = createCape({ root, anchor: cape, material: capeMat, halfTop: shoulderX * 0.86, halfHem: isBoss ? 0.42 : 0.3, length: isBoss ? 1.12 : 0.98, scale });

    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false, map: blobTexture() });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), shadowMat);
    blob.name = 'contact-shadow';
    blob.position.set(0, 0.018, 0);
    blob.rotation.x = -Math.PI / 2;
    if (isBoss) blob.scale.set(1.3, 1.6, 1); // cover the wide heavy stance
    blob.castShadow = false;
    root.add(blob);
    root.scale.setScalar(scale);
    // Heavier fighters take longer steps, breathe slower and let go of a pose later.
    const S = isBoss ? BOSS : HERO;
    const GUARD = S.guard;
    const tempo = isBoss ? 0.7 : 1;
    const hipWidth = isBoss ? 0.12 : 0.1;
    const track = hipWidth + (isBoss ? 0.07 : 0.015);

    const rig = {
        root, spin, body, pelvis, upper, head, torso, sword, shield, blade, blob, plume, visor, runes: runeMat, cloth, flask,
        ...limbs, cape, capeTip, tabard, tabardTip, bladeTip, bladeBase,
        _prevState: 'idle',
        _lastT: 0,
        _ease: 1,
        _easeTime: 0.12,
        _freeAmt: 0,
    };
    const tgt = { ...GUARD };
    const last = { ...GUARD };
    /** Pose left over from the last transition; it decays to zero on top of the new pose. */
    const offset = Object.fromEntries(POSE_KEYS.map((k) => [k, 0]));
    const scratch = { chamber: { ...GUARD }, contact: { ...GUARD }, follow: { ...GUARD }, settle: { ...GUARD } };

    // Springs that carry momentum past the keyed pose.
    const springs = {
        bladeY: new Spring(isBoss ? 1700 : 2600, isBoss ? 56 : 74), bladeX: new Spring(isBoss ? 1700 : 2600, isBoss ? 56 : 74),
        headX: new Spring(300, 26), headY: new Spring(260, 24),
        leanX: new Spring(90, isBoss ? 11 : 13), leanZ: new Spring(90, isBoss ? 11 : 13),
        hitX: new Spring(isBoss ? 120 : 190, isBoss ? 13 : 16), hitZ: new Spring(isBoss ? 120 : 190, isBoss ? 13 : 16),
        plumeX: new Spring(110, 6.5), plumeZ: new Spring(90, 6),
        tabX: new Spring(130, 9), tabZ: new Spring(110, 8),
        reach: new Spring(400, 40),
    };
    const capeBodies = [
        { node: upper, offset: [0, 0.42, -0.005], radius: isBoss ? 0.235 : 0.215 },
        { node: upper, offset: [0, 0.2, -0.005], radius: isBoss ? 0.215 : 0.19 },
        { node: upper, offset: [0, -0.03, -0.01], radius: isBoss ? 0.27 : 0.235 },
        { node: limbs.kneeL, offset: [0, 0.12, 0], radius: 0.12 },
        { node: limbs.kneeR, offset: [0, 0.12, 0], radius: 0.12 },
        { node: limbs.kneeL, offset: [0, -0.12, 0], radius: 0.1 },
        { node: limbs.kneeR, offset: [0, -0.12, 0], radius: 0.1 },
    ];

    // ---------------------------------------------------------------- pose blending

    function setPose(src) { for (let i = 0; i < POSE_KEYS.length; i++) tgt[POSE_KEYS[i]] = src[POSE_KEYS[i]]; }
    function mix(a, b, k, out = tgt) {
        for (let i = 0; i < POSE_KEYS.length; i++) out[POSE_KEYS[i]] = lerp(a[POSE_KEYS[i]], b[POSE_KEYS[i]], k);
    }
    function toward(keys, pose, k) { for (let i = 0; i < keys.length; i++) tgt[keys[i]] += (pose[keys[i]] - tgt[keys[i]]) * k; }

    /** Walks a list of [time, pose, ease] keys. */
    function playTrack(keys, p) {
        let i = 0;
        while (i < keys.length - 2 && p >= keys[i + 1][0]) i++;
        const [from, a] = keys[i];
        const [to, b, ease] = keys[i + 1];
        const k = clamp01((p - from) / (to - from));
        mix(a, b, ease === 'out' ? easeOutCubic(k) : ease === 'in' ? k * k : easeInOut(k));
    }

    // ---------------------------------------------------------------- attacks

    /** Wind-up order: the hips load first, the blade is dragged up last. */
    function windUp(def, w) {
        const each = (keys, lagBy) => {
            const k = clamp01(w * 1.18 - lagBy);
            // The Warden hauls his weapon up and then keeps leaning on it; the player snaps to the chamber.
            const e = isBoss ? easeInOut(clamp01(k / 0.8)) * 0.93 + 0.07 * k : easeOutCubic(k);
            for (let i = 0; i < keys.length; i++) tgt[keys[i]] = lerp(GUARD[keys[i]], def.chamber[keys[i]], e);
        };
        each(GROUPS.hips, 0);
        each(GROUPS.torso, 0.05);
        each(GROUPS.arm, 0.1);
        each(GROUPS.blade, 0.16);
    }

    /** Strike order: hips, shoulders, arm, edge. A curve through the contact pose keeps the blade out in front. */
    function strikeAt(def, u, weight = 1) {
        const each = (keys, k) => {
            const a = (2 * k - 1) * (k - 1);
            const m = 4 * k * (1 - k);
            const b = k * (2 * k - 1);
            for (let i = 0; i < keys.length; i++) {
                const n = keys[i];
                const v = def.chamber[n] * a + def.contact[n] * m + def.follow[n] * b;
                tgt[n] += (v - tgt[n]) * weight;
            }
        };
        each(GROUPS.hips, clamp01(u * 1.3));
        each(GROUPS.torso, clamp01(u * 1.15));
        each(GROUPS.arm, u);
        each(GROUPS.blade, Math.pow(u, 1.1));
    }

    function poseAttack(opts, t) {
        const type = opts.attackType || 0;
        const charge = clamp01(opts.charge || 0);
        const windup = clamp01(opts.windup || 0);
        const hold = Math.max(0, opts.hold || 0);
        const progress = clamp01(opts.progress || 0);
        const recover = clamp01(opts.recover || 0);
        const early = clamp01(opts.early || 0);
        const air = clamp01(opts.air || 0);
        let def = attackKeys(isBoss, type, opts.move);
        if (!isBoss && charge > 0 && (type === 2 || type === 7)) {
            // A charged heavy grows from the one-handed overhead into the two-handed one.
            const light = attackKeys(false, 2);
            const full = attackKeys(false, 7);
            const k = easeInOut(charge);
            for (const n of STRIKE) mix(light[n], full[n], k, scratch[n]);
            scratch.impact = full.impact;
            def = scratch;
        }

        if (def.air && air > 0 && recover <= 0) {
            // Leap: spring out of the crouch, hang with the blade overhead, come down behind it.
            if (air < 0.62) mix(def.chamber, def.air, easeOutCubic(air / 0.3 > 1 ? 1 : air / 0.3));
            else {
                const k = clamp01((air - 0.62) / 0.36);
                mix(def.air, def.contact, clamp01(k * 2));
                if (k > 0.5) mix(def.contact, def.follow, (k - 0.5) * 2);
                tgt.freeLegs = k > 0.45 ? 0 : 1;
            }
            return;
        }

        if (recover > 0) {
            // The weight of the swing drags on, settles, and only then does he gather himself.
            const drag = isBoss ? 0.42 : 0.3;
            mix(def.follow, def.settle, easeOut(clamp01(recover / drag)));
            const start = drag * 0.65;
            const k = (recover - start) / (1 - start);
            toward(GROUPS.hips, GUARD, easeInOut(clamp01(k * 1.2)));
            toward(GROUPS.torso, GUARD, easeInOut(clamp01(k * 1.1)));
            toward(GROUPS.arm, GUARD, easeInOut(clamp01(k)));
            toward(GROUPS.blade, GUARD, easeInOut(clamp01(k)));
            return;
        }

        const u0 = (opts.land ? 0.85 : 0.52) * early * early;
        if (progress > 0 || (windup <= 0 && hold <= 0.001)) {
            strikeAt(def, u0 + (1 - u0) * easeOut(clamp01(progress / def.impact)));
            if (def.spin) tgt.spinY = -Math.PI * 2 * Math.sin(clamp01(progress) * Math.PI / 2);
            return;
        }
        if (hold > 0.001) {
            // Held swing: the chamber creeps further back and strains against itself.
            const drift = clamp01(hold / 1.2);
            setPose(def.chamber);
            tgt.handRZ -= 0.05 * drift;
            tgt.bladeX += 0.12 * drift * (tgt.bladeX > 0 ? 1 : -1);
            tgt.bodyZ -= 0.05 * drift;
            tgt.bodyY -= 0.03 * drift;
            tgt.upperZ += Math.sin(t * 5.2) * 0.009 * (0.3 + 0.7 * drift);
            tgt.handRY += Math.sin(t * 6.1) * 0.005 * (0.3 + 0.7 * drift);
        } else {
            windUp(def, windup);
            tgt.handRY += Math.sin(t * 34) * 0.006 * charge;
        }
        if (early > 0) strikeAt(def, u0, clamp01(early * 2.5));
    }

    // ---------------------------------------------------------------- gait

    let gaitPhase = 0;       // 0..1; the shield-side foot lands at 0
    let gaitYaw = 0;         // hips turn into the line of travel while the chest keeps facing the opponent
    let gaitOn = false;
    const footPitch = { L: 0, R: 0 };
    const STYLES = isBoss
        ? [[0.6, 0.18, 0.64, 0.06, 0.01, 0.03], [1.6, 0.3, 0.58, 0.1, 0.02, 0.045], [2.6, 0.38, 0.48, 0.13, 0.032, 0.045], [4.1, 0.46, 0.38, 0.19, 0.045, 0.035]]
        : [[0.6, 0.13, 0.62, 0.055, 0.006, 0.014], [2, 0.215, 0.52, 0.1, 0.012, 0.016], [3, 0.27, 0.55, 0.11, 0.016, 0.014], [4.2, 0.34, 0.35, 0.19, 0.026, 0.012], [6.4, 0.43, 0.27, 0.27, 0.04, 0.01]];
    const style = { stride: 0, duty: 0, lift: 0, bounce: 0, sway: 0 };
    function gaitStyle(speed) {
        let i = 0;
        while (i < STYLES.length - 2 && speed > STYLES[i + 1][0]) i++;
        const a = STYLES[i];
        const b = STYLES[i + 1];
        const k = clamp01((speed - a[0]) / (b[0] - a[0]));
        style.stride = lerp(a[1], b[1], k);
        style.duty = lerp(a[2], b[2], k);
        style.lift = lerp(a[3], b[3], k);
        style.bounce = lerp(a[4], b[4], k);
        style.sway = lerp(a[5], b[5], k);
    }

    function poseGait(dt, opts, legsOnly = false) {
        // World speed to rig speed: a foot on the ground has to travel exactly as fast as the floor does.
        const speed = Math.max(0.3, opts.moveSpeed || 0) / scale;
        let mx = opts.moveX || 0;
        let mz = opts.moveZ ?? (mx ? 0 : 1);
        const magnitude = Math.hypot(mx, mz) || 1;
        mx /= magnitude;
        mz /= magnitude;
        const angle = Math.atan2(mx, mz);
        const backward = Math.abs(angle) > 1.9;
        const turn = backward ? angle - Math.sign(angle) * Math.PI : angle;
        gaitStyle(speed);
        const stride = style.stride * (backward ? 0.86 : 1);
        if (!gaitOn) {
            // Step off with the rear foot, from wherever the stance left it.
            gaitPhase = feet.L.z >= feet.R.z ? style.duty * 0.35 : style.duty * 0.35 + 0.5;
            gaitYaw = turn;
        }
        gaitYaw += clamp(turn - gaitYaw, -9 * dt, 9 * dt);
        gaitPhase = (gaitPhase + dt * speed * style.duty / (2 * stride)) % 1;
        const hipYaw = clamp(gaitYaw, -0.95, 0.95) * 0.85;
        const cos = Math.cos(hipYaw);
        const sin = Math.sin(hipYaw);

        for (let n = 0; n < 2; n++) {
            const side = n ? 'R' : 'L';
            const sign = n ? 1 : -1;
            const phase = (gaitPhase + n * 0.5) % 1;
            let along;
            let lift = 0;
            let heel = 0;
            let pitch = 0;
            if (phase < style.duty) {
                const k = phase / style.duty;
                along = lerp(0.85, -1.15, k) * stride;
                heel = 0.09 * Math.pow(clamp01((k - 0.5) / 0.5), 2.4) * Math.min(1, stride / 0.3);
                pitch = -0.3 * clamp01(1 - k * 6) * Math.min(1, stride / 0.3);
            } else {
                const k = (phase - style.duty) / (1 - style.duty);
                // Leaves and lands already moving with the ground, so the foot is drawn back into its landing.
                const carry = 0.4 * -2 * (1 - style.duty) / style.duty;
                const k2 = k * k;
                const k3 = k2 * k;
                along = ((2 * k3 - 3 * k2 + 1) * -1.15 + (k3 - 2 * k2 + k) * carry + (3 * k2 - 2 * k3) * 0.85 + (k3 - k2) * carry) * stride;
                lift = Math.sin(Math.pow(Math.min(1, k * 1.02), 0.8) * Math.PI) * style.lift;
                heel = 0.09 * clamp01(1 - k * 3) * Math.min(1, stride / 0.3);
                pitch = (0.55 * Math.sin(clamp01(k * 1.5) * Math.PI) - 0.3 * clamp01(k * 3 - 2)) * Math.min(1, stride / 0.3);
            }
            if (backward) { heel *= 0.4; pitch *= -0.4; }
            tgt[`step${side}X`] = sign * (track * cos - hipWidth) + mx * along;
            tgt[`step${side}Z`] = -sign * track * sin + mz * along;
            tgt[`lift${side}`] = lift + Math.max(0, -pitch) * 0.075;
            tgt[`heel${side}`] = heel;
            tgt[`toe${side}`] = hipYaw * 1.05 + sign * 0.08;
            footPitch[side] = pitch;
        }

        const wave = Math.cos(gaitPhase * Math.PI * 2);                                    // +1 as the shield-side foot lands
        const stance = (gaitPhase - style.duty / 2) * Math.PI * 2;                         // 0 at mid-stance of that foot
        const fast = clamp01((speed - (isBoss ? 1.9 : 2)) / (isBoss ? 1.3 : 1.8));
        const sprinting = !isBoss && !legsOnly ? clamp01((speed - 4.6) / 1.2) * clamp01(mz * 1.5) : 0;
        if (!legsOnly) {
            const bodyKeys = GROUPS.torso;
            const carry = backward ? 0 : fast;
            for (const keys of [bodyKeys, GROUPS.arm, GROUPS.blade]) {
                for (let i = 0; i < keys.length; i++) {
                    const n = keys[i];
                    tgt[n] = lerp(lerp(S.walk[n], S.run[n], carry), S.sprint[n], sprinting);
                }
            }
            tgt.bodyY = lerp(lerp(S.walk.bodyY, S.run.bodyY, carry), S.sprint.bodyY, sprinting);
            if (backward) tgt.upperX -= 0.1;
        }
        const power = Math.min(1, stride / 0.36);
        tgt.bodyY -= Math.cos(stance * 2) * style.bounce;
        tgt.bodyX = -Math.cos(stance) * style.sway;
        tgt.hipX = 0.06 + 0.08 * fast;
        tgt.hipY = hipYaw + wave * 0.17 * power * mz;
        tgt.hipZ = -Math.cos(stance) * (isBoss ? 0.075 : 0.05);
        const arms = legsOnly ? 0.25 : 1;
        tgt.upperY += (hipYaw * 0.05 - wave * (isBoss ? 0.12 : 0.11) * power) * arms;
        tgt.upperZ += (Math.cos(stance) * (isBoss ? 0.06 : 0.025) - mx * (0.05 + 0.05 * fast)) * arms;
        tgt.upperX += Math.cos(stance * 2 - 0.7) * (isBoss ? 0.03 : 0.018) * power * arms;
        tgt.headY = clamp(-tgt.upperY * 0.85, -0.6, 0.6);
        tgt.headZ = -tgt.upperZ * 0.7;
        tgt.headX -= Math.cos(stance * 2 - 1.1) * 0.02 * power * arms;
        // Arms swing against the legs; the blade follows its hand a beat late.
        const pump = (isBoss ? 0.07 : 0.06 + 0.09 * sprinting) * power * arms;
        tgt.handRZ += wave * pump;
        tgt.handRY += Math.cos(stance * 2 - 0.9) * 0.02 * power * arms;
        tgt.handLZ -= wave * pump * 0.5;
        tgt.handLY += Math.cos(stance * 2 - 0.9) * 0.015 * power * arms;
        tgt.bladeX += Math.cos(stance * 2 - 1.8) * 0.05 * power * arms;
        tgt.bladeY -= wave * 0.06 * power * arms;
    }

    // ---------------------------------------------------------------- idle

    let life = isBoss ? 1.7 : 0;       // runs through every state, so breathing never restarts
    const bump = (at, from, length) => { const k = clamp01((at - from) / length); return Math.sin(k * Math.PI) ** 2; };

    function breathe(amount) {
        const b = Math.sin(life * 2.05 * tempo);
        tgt.upperX += b * (isBoss ? 0.032 : 0.016) * amount;
        tgt.bodyY += b * (isBoss ? 0.009 : 0.006) * amount;
        tgt.handRY += b * (isBoss ? 0.016 : 0.009) * amount;
        tgt.handLY += b * (isBoss ? 0.016 : 0.009) * amount;
        tgt.headX -= b * (isBoss ? 0.02 : 0.01) * amount;
    }

    function poseIdle() {
        setPose(GUARD);
        breathe(1);
        const shift = Math.sin(life * 0.83 * tempo);
        const slow = Math.sin(life * 0.47 * tempo + 1);
        tgt.bodyX += shift * (isBoss ? 0.035 : 0.02);
        tgt.hipZ += shift * (isBoss ? 0.05 : 0.035);
        tgt.upperZ -= shift * (isBoss ? 0.045 : 0.025);
        tgt.upperY += slow * (isBoss ? 0.07 : 0.045);
        tgt.headY += slow * (isBoss ? -0.02 : 0.03);
        if (isBoss) {
            // He tests the weight of the sword, lets it drop, and rolls his neck while he looks at you.
            const at = life % 7.4;
            const heft = bump(at, 1.8, 1.5);
            const crack = bump(at, 4.6, 0.9) - bump(at, 5.3, 1.1);
            tgt.handRY += heft * 0.16;
            tgt.bladeX += heft * 0.5;
            tgt.bladeY -= heft * 0.35;
            tgt.upperY += heft * 0.1;
            tgt.headZ += crack * 0.3;
            tgt.headX -= Math.abs(crack) * 0.08;
            tgt.upperZ += crack * 0.05;
            tgt.handLY -= crack * 0.03;
        } else {
            // Small readiness habits: a turn of the wrist, a shield brought back up, a bounce on the toes.
            const at = life % 8.2;
            const wrist = bump(at, 2.6, 1.0);
            const raise = bump(at, 5.4, 0.9);
            tgt.bladeX += wrist * 0.5;
            tgt.bladeY -= wrist * 0.55;
            tgt.bladeZ += wrist * 1.1;
            tgt.handRY += wrist * 0.05;
            tgt.handLY += raise * 0.06;
            tgt.handLZ += raise * 0.03;
            tgt.bodyY -= raise * 0.025;
            tgt.heelR += raise * 0.02;
        }
    }

    // ---------------------------------------------------------------- one-off states

    function poseRoll(p) {
        // Dive over the shoulder, a tight ball that turns on the floor, up onto the feet and into the guard.
        const into = easeInOut(clamp01(p / 0.24));
        const out = easeInOut(clamp01((p - 0.66) / 0.3));
        const ball = into * (1 - out);
        mix(GUARD, S.tuck, ball);
        tgt.spinX = Math.PI * 2 * easeInOutSine(clamp01((p - 0.06) / 0.8));
        tgt.pivot = lerp(0.88, 0.44, ball);
        tgt.bodyY = tgt.pivot - lerp(0.88 - GUARD.bodyY, 0.2, ball);
        tgt.freeLegs = p < 0.76 ? 1 : 0;
        const land = clamp01((p - 0.76) / 0.24);
        tgt.bodyY -= 0.11 * Math.sin(land * Math.PI);
        tgt.upperX += 0.28 * Math.sin(land * Math.PI);
    }

    function poseHeal(dt, opts, p) {
        const walking = Math.max(0, opts.moveSpeed || 0) > 0.3;
        if (walking) poseGait(dt, opts);
        else { setPose(GUARD); breathe(0.6); }
        const up = p < 0.2 ? easeInOut(p / 0.2) : p < 0.72 ? 1 : 1 - easeInOut(clamp01((p - 0.72) / 0.28));
        const drink = bump(p, 0.24, 0.44);
        toward(GROUPS.arm, S.heal, up);
        toward(GROUPS.blade, S.heal, up);
        toward(GROUPS.torso, S.heal, up);
        tgt.headX -= 0.2 * drink;
        tgt.upperX -= 0.07 * drink;
        tgt.handRY += 0.03 * drink + Math.sin(life * 9) * 0.005 * drink;
        // The empty flask is shaken off and the shoulders drop: the breath after the drink.
        const relief = bump(p, 0.7, 0.3);
        tgt.bodyY -= 0.03 * relief;
        tgt.upperX += 0.08 * relief;
        flask.visible = up > 0.25;
    }

    function poseVictory(t) {
        if (t < 2.4) mix(GUARD, S.salute, easeInOut(clamp01((t - 0.8) / 1.2)));
        else mix(S.salute, S.raised, easeInOut(clamp01((t - 2.8) / 1.1)));
        breathe(1.2);
    }

    // ---------------------------------------------------------------- feet

    const feet = {
        L: { x: 0, z: 0, wx: 0, wz: 0, yaw: 0, fromX: 0, fromZ: 0, fromYaw: 0, fromLift: 0, lift: 0, t: 1, time: 0.2, height: 0, offX: 0, offZ: 0, offLift: 0 },
        R: { x: 0, z: 0, wx: 0, wz: 0, yaw: 0, fromX: 0, fromZ: 0, fromYaw: 0, fromLift: 0, lift: 0, t: 1, time: 0.2, height: 0, offX: 0, offZ: 0, offLift: 0 },
    };
    let planted = false;     // false until the feet have a place in the world
    let footMode = 'stand';
    let footBlend = 0;

    /**
     * Where each foot really is. Walking follows the gait; every other grounded state keeps the soles where they
     * stand in the world and takes a proper step when the stance has moved too far away from them.
     */
    function placeFeet(state, moving, dt) {
        const heading = root.rotation.y;
        const cos = Math.cos(heading);
        const sin = Math.sin(heading);
        const folded = tgt.freeLegs > 0.5 || rig._freeAmt > 0.6;
        // Gait and hops place the feet relative to the body; the last footprint fades out of them.
        const mode = folded ? 'fold' : state === 'backstep' ? 'hop' : moving ? 'gait' : 'stand';
        const entered = mode !== footMode;
        footMode = mode;
        footBlend = entered ? 1 : Math.max(0, footBlend - dt / 0.17);
        for (let n = 0; n < 2; n++) {
            const side = n ? 'R' : 'L';
            const f = feet[side];
            const other = feet[n ? 'L' : 'R'];
            const gx = (n ? hipWidth : -hipWidth) + tgt[`step${side}X`];
            const gz = tgt[`step${side}Z`];
            const yaw = tgt[`toe${side}`];
            // This foot's old world position, seen from where the body is now.
            const ox = (f.wx - root.position.x) / scale;
            const oz = (f.wz - root.position.z) / scale;
            const seenX = ox * cos - oz * sin;
            const seenZ = ox * sin + oz * cos;
            if (!planted) {
                f.x = gx; f.z = gz; f.lift = tgt[`lift${side}`]; f.yaw = yaw; f.t = 1;
            } else if (mode !== 'stand') {
                if (entered) { f.offX = seenX - gx; f.offZ = seenZ - gz; f.offLift = f.lift - tgt[`lift${side}`]; f.fromYaw = f.yaw - yaw; }
                const k = footBlend * footBlend * (3 - 2 * footBlend);
                f.x = gx + f.offX * k;
                f.z = gz + f.offZ * k;
                f.lift = Math.max(0, tgt[`lift${side}`] + f.offLift * k);
                f.yaw = yaw + f.fromYaw * k;
                f.t = 1;
            } else {
                f.x = seenX;
                f.z = seenZ;
                const gap = Math.hypot(gx - f.x, gz - f.z);
                if (f.t >= 1) {
                    const due = gap > 0.055 || Math.abs(yaw - f.yaw) > 0.7;
                    if (f.lift > 0.015 || gap > 0.3 || (due && other.t >= 0.72)) {
                        f.t = 0;
                        f.time = state === 'attack' || state === 'stagger' || state === 'parry' ? (isBoss ? 0.17 : 0.11) : isBoss ? 0.27 : 0.17;
                        f.fromX = f.x; f.fromZ = f.z; f.fromYaw = f.yaw; f.fromLift = f.lift;
                        f.height = clamp(0.02 + gap * 0.22, 0.02, 0.065);
                    }
                }
                if (f.t < 1) {
                    f.t = Math.min(1, f.t + dt / f.time);
                    const k = easeInOutSine(f.t);
                    f.x = lerp(f.fromX, gx, k);
                    f.z = lerp(f.fromZ, gz, k);
                    f.yaw = lerp(f.fromYaw, yaw, k);
                    f.lift = f.fromLift * (1 - k) + Math.sin(f.t * Math.PI) * f.height;
                } else f.lift = 0;
                const stretch = Math.hypot(gx - f.x, gz - f.z);
                if (stretch > 0.42) { const k = 0.42 / stretch; f.x = gx + (f.x - gx) * k; f.z = gz + (f.z - gz) * k; }
            }
            f.wx = root.position.x + (f.x * cos + f.z * sin) * scale;
            f.wz = root.position.z + (-f.x * sin + f.z * cos) * scale;
        }
        gaitOn = moving;
        planted = true;
    }

    /** Points of the body that can touch the floor, with their thickness. */
    const touch = [
        [head, 0, 0.02, 0, 0.13], [upper, 0, 0.5, -0.1, 0.09], [upper, 0, 0.2, -0.08, 0.09], [upper, 0, 0.4, 0.1, 0.09], [body, 0, -0.03, 0, 0.17], [upper, 0, -0.2, 0.1, 0.04],
        [limbs.armL, 0, 0, 0, 0.11], [limbs.armR, 0, 0, 0, 0.11], [elbowL, 0, 0, 0, 0.07], [elbowR, 0, 0, 0, 0.07],
        [limbs.kneeL, 0, 0, 0.02, 0.075], [limbs.kneeR, 0, 0, 0.02, 0.075], [limbs.footL, 0, -0.03, 0, 0.06], [limbs.footR, 0, -0.03, 0, 0.06],
        [limbs.footL, 0, -0.06, 0.2, 0.025], [limbs.footR, 0, -0.06, 0.2, 0.025],
    ];
    const touchAt = new THREE.Vector3();
    /** Sets a tumbling or fallen body down on the stone: never through it, never hovering over it. */
    function restOnFloor() {
        const down = clamp01(Math.abs(Math.sin(tgt.spinX / 2)) * 6);
        if (down <= 0) return;
        root.updateWorldMatrix(true, false);
        spin.updateWorldMatrix(false, true);
        let low = Infinity;
        for (let i = 0; i < touch.length; i++) {
            const p = touch[i];
            touchAt.set(p[1], p[2], p[3]).applyMatrix4(p[0].matrixWorld);
            low = Math.min(low, (touchAt.y - root.position.y) / scale - p[4]);
        }
        spin.position.y -= low * down;
    }

    const pelvisQ = new THREE.Quaternion();
    const legQ = new THREE.Quaternion();
    const footQ = new THREE.Quaternion();
    const foldQ = new THREE.Quaternion();
    const tmpQ = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const legV = new THREE.Vector3();
    const FEET_ORDER = 'YXZ';

    /** Lowers the hips until both planted feet are in reach, so a long stance bends the knees instead of sliding. */
    function hipLimit() {
        let limit = 10;
        for (let n = 0; n < 2; n++) {
            const f = n ? feet.R : feet.L;
            const heel = n ? tgt.heelR : tgt.heelL;
            legV.set(n ? hipWidth : -hipWidth, 0, 0).applyQuaternion(pelvisQ);
            const flat = Math.hypot(f.x - tgt.bodyX - legV.x, f.z - tgt.bodyZ - legV.z);
            limit = Math.min(limit, ankleY + heel + f.lift + Math.sqrt(Math.max(0.05, maxReach * maxReach - flat * flat)) - legV.y);
        }
        return limit;
    }

    function applyLegs(state) {
        const f = rig._freeAmt;
        for (let n = 0; n < 2; n++) {
            const side = n ? 'R' : 'L';
            const foot = n ? feet.R : feet.L;
            const heel = n ? tgt.heelR : tgt.heelL;
            legV.set(n ? hipWidth : -hipWidth, 0, 0).applyQuaternion(pelvisQ);
            legV.set(foot.x - tgt.bodyX - legV.x, ankleY + heel + foot.lift - tgt.bodyY - legV.y, foot.z - tgt.bodyZ - legV.z);
            legV.applyQuaternion(tmpQ.copy(pelvisQ).invert());
            const vertical = Math.hypot(legV.x, legV.y);
            const reach = clamp(Math.hypot(vertical, legV.z), 0.10, maxReach);
            const kneeIk = Math.PI - Math.acos(clamp((thigh * thigh + shin * shin - reach * reach) / (2 * thigh * shin), -1, 1));
            const hipIk = -Math.atan2(legV.z, vertical) - Math.acos(clamp((thigh * thigh + reach * reach - shin * shin) / (2 * thigh * reach), -1, 1));
            const lateral = Math.atan2(legV.x, -legV.y) * (1 - f);
            const fold = tgt[`leg${side}X`];
            const bend = tgt[`kneeF${side}`];
            const leg = limbs[`leg${side}`];
            const knee = limbs[`knee${side}`];
            leg.rotation.set(lerp(hipIk, fold, f), 0, lateral);
            knee.rotation.x = lerp(kneeIk, bend, f);
            // Sole orientation is set in the world, then brought back through the leg.
            const pitch = Math.asin(clamp(heel / 0.17, 0, 0.9)) + (gaitOn ? footPitch[side] * (1 - footBlend) : foot.lift * 2.2);
            footQ.setFromEuler(euler.set(pitch, foot.yaw, 0, FEET_ORDER));
            legQ.copy(pelvisQ).multiply(leg.quaternion).multiply(knee.quaternion).invert();
            footQ.premultiply(legQ);
            if (f > 0) footQ.slerp(foldQ.setFromEuler(euler.set(-fold - bend + tgt[`ankleF${side}`], 0, 0, 'XYZ')), f);
            limbs[`foot${side}`].quaternion.copy(footQ);
        }
    }

    // ---------------------------------------------------------------- arms

    const upperQ = new THREE.Quaternion();
    const armQ = new THREE.Quaternion();
    const foreQ = new THREE.Quaternion();
    const heldQ = new THREE.Quaternion();
    const shoulderAt = new THREE.Vector3();
    const reachV = new THREE.Vector3();
    const elbowWas = { L: new THREE.Vector3(), R: new THREE.Vector3() };
    const poleV = new THREE.Vector3();
    const axisX = new THREE.Vector3();
    const axisY = new THREE.Vector3();
    const axisZ = new THREE.Vector3();
    const basis = new THREE.Matrix4();
    const handAt = new THREE.Vector3();
    // The sword is modelled along -Y with its edge along X; poses speak of a blade along +Z with its edge along Y.
    const bladeFrame = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
        new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)));

    /** Two-bone arm: puts the hand on its target with the elbow out and down, or forward when the arm is raised. */
    function solveArm(side, x, y, z) {
        const sign = side === 'R' ? 1 : -1;
        const arm = limbs[`arm${side}`];
        const elbow = limbs[`elbow${side}`];
        shoulderAt.copy(arm.position).applyQuaternion(upperQ);
        reachV.set(x, y, z).sub(shoulderAt);
        const wanted = reachV.length();
        const d = clamp(wanted, 0.16, upperArm + foreArm - 0.004);
        reachV.multiplyScalar(1 / (wanted || 1));
        const raised = clamp01((y - shoulderAt.y + 0.05) / 0.3);
        poleV.set(sign * lerp(0.45, 0.6, raised), lerp(-0.55, -0.2, raised), lerp(-0.7, 0.75, raised)).applyQuaternion(upperQ);
        // The last elbow direction steadies the solve when the arm passes close to its own hint.
        poleV.addScaledVector(elbowWas[side], 0.5);
        poleV.addScaledVector(reachV, -poleV.dot(reachV)).normalize();
        elbowWas[side].copy(poleV);
        const cosA = clamp((upperArm * upperArm + d * d - foreArm * foreArm) / (2 * upperArm * d), -1, 1);
        const sinA = Math.sqrt(1 - cosA * cosA);
        // The bone runs along its own -Y; the hinge folds the forearm toward +Z.
        axisY.copy(reachV).multiplyScalar(-cosA).addScaledVector(poleV, -sinA);
        axisZ.copy(reachV).multiplyScalar(sinA).addScaledVector(poleV, -cosA);
        axisX.crossVectors(axisY, axisZ);
        armQ.setFromRotationMatrix(basis.makeBasis(axisX, axisY, axisZ));
        arm.quaternion.copy(tmpQ.copy(upperQ).invert()).multiply(armQ);
        const bend = Math.PI - Math.acos(clamp((upperArm * upperArm + foreArm * foreArm - d * d) / (2 * upperArm * foreArm), -1, 1));
        elbow.rotation.set(-bend, 0, 0);
        foreQ.copy(armQ).multiply(elbow.quaternion);
        handAt.copy(reachV).multiplyScalar(d).add(shoulderAt);
    }

    function applyArms(dt) {
        upperQ.copy(upper.quaternion);
        solveArm('R', tgt.handRX, tgt.handRY, tgt.handRZ);
        const upright = Math.abs(tgt.spinX) < 0.02;
        const yaw = springs.bladeY.step(tgt.bladeY, dt);
        let pitch = springs.bladeX.step(tgt.bladeX, dt);
        if (upright) {
            // Point above the paving: solved, not searched, because the hand is already placed.
            const low = (0.04 - tgt.bodyY - handAt.y) / reach;
            if (pitch < Math.PI / 2) pitch = Math.max(pitch, Math.asin(clamp(low, -1, 1)));
        }
        heldQ.setFromEuler(euler.set(-pitch, yaw, tgt.bladeZ, 'YXZ')).multiply(bladeFrame);
        sword.quaternion.copy(foreQ).invert().multiply(heldQ);

        solveArm('L', tgt.handLX, tgt.handLY, tgt.handLZ);
        heldQ.setFromEuler(euler.set(-tgt.shieldX, tgt.shieldY, tgt.shieldZ, 'YXZ'));
        shield.quaternion.copy(foreQ).invert().multiply(heldQ);
        // Strapped to the outside of the forearm whichever way the arm turns.
        shield.position.set(0, 0, isBoss ? 0.1 : 0.085).applyQuaternion(shield.quaternion);
        shield.position.y -= 0.15;
    }

    // ---------------------------------------------------------------- body motion and cloth

    const motion = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, ax: 0, az: 0, spinX: 0, spinY: 0, upperX: 0, upperZ: 0, ready: false };
    /** Reads how the whole body is really moving, in its own frame. */
    function readMotion(dt) {
        const dx = root.position.x - motion.x;
        const dz = root.position.z - motion.z;
        const turn = wrapAngle(root.rotation.y - motion.yaw);
        motion.x = root.position.x;
        motion.z = root.position.z;
        motion.yaw = root.rotation.y;
        if (!motion.ready || Math.hypot(dx, dz) > 1.2 * scale) {
            // Placed somewhere else (retry, a new fight): forget the old footprints and momentum.
            motion.ready = true;
            motion.vx = motion.vz = motion.ax = motion.az = 0;
            planted = false;
            return 0;
        }
        if (dt <= 0) return 0;
        const cos = Math.cos(motion.yaw);
        const sin = Math.sin(motion.yaw);
        const vx = (dx * cos - dz * sin) / dt / scale;
        const vz = (dx * sin + dz * cos) / dt / scale;
        const soft = Math.min(1, dt * 14);
        motion.ax += ((vx - motion.vx) / dt - motion.ax) * soft;
        motion.az += ((vz - motion.vz) / dt - motion.az) * soft;
        motion.vx = vx;
        motion.vz = vz;
        return turn / dt;
    }

    /** A blow lands: the torso gives way along (x, z), in the fighter's own frame, then recovers. */
    rig.flinch = (x, z, amount = 1) => {
        const l = Math.hypot(x, z) || 1;
        springs.hitX.v += (z / l) * 3.4 * amount;
        springs.hitZ.v -= (x / l) * 3.4 * amount;
    };

    // ---------------------------------------------------------------- frame

    rig.pose = function pose(state, t, dt, opts = {}) {
        const step = clamp(dt || 0, 0, 0.05);
        const progress = clamp01(opts.progress || 0);
        life += step;
        const turning = readMotion(step);
        flask.visible = false;
        footPitch.L = footPitch.R = 0;
        let moving = false;

        switch (state) {
            case 'run':
                setPose(GUARD);
                poseGait(step, opts);
                moving = true;
                break;
            case 'attack': poseAttack(opts, t); break;
            case 'roll': poseRoll(progress); break;
            case 'heal':
                poseHeal(step, opts, progress);
                moving = Math.max(0, opts.moveSpeed || 0) > 0.3;
                break;
            case 'block':
                setPose(S.block);
                breathe(0.7);
                if ((opts.moveSpeed || 0) > 0.3) { poseGait(step, opts, true); moving = true; }
                break;
            case 'victory': poseVictory(t); break;
            case 'roar':
                playTrack(S.roar, progress);
                {
                    const shaking = clamp01((progress - 0.34) / 0.08) * clamp01((0.86 - progress) / 0.1);
                    tgt.upperX += Math.sin(t * 31) * 0.012 * shaking;
                    tgt.headX += Math.sin(t * 37 + 1) * 0.02 * shaking;
                    tgt.headZ += Math.sin(t * 23) * 0.03 * shaking;
                    tgt.handRY += Math.sin(t * 29) * 0.008 * shaking;
                    tgt.handLY += Math.sin(t * 27 + 2) * 0.008 * shaking;
                }
                break;
            case 'stanceBreak':
                playTrack(S.stanceBreak, progress);
                breathe(1.7 * clamp01(progress * 6) * clamp01((0.95 - progress) * 6));
                break;
            case 'dead': case 'stagger': case 'guardbroken': case 'parry': case 'backstep': case 'knockdown':
                playTrack(S[state], progress);
                break;
            default: poseIdle(); break;
        }

        // A new state, or the same state started again (the next swing of a chain).
        const restarted = t < rig._lastT - 1e-4 && (state === 'attack' || state === 'stagger' || state === 'roll');
        rig._lastT = t;
        if (state !== rig._prevState || restarted) {
            rig._easeTime = state === 'victory' ? 0.6 : QUICK.has(state) ? 0.1 : HARD_STATES.has(state) ? (isBoss ? 0.18 : 0.12) : isBoss ? 0.3 : 0.2;
            rig._prevState = state;
            rig._ease = 0;
            for (let i = 0; i < POSE_KEYS.length; i++) offset[POSE_KEYS[i]] = last[POSE_KEYS[i]] - tgt[POSE_KEYS[i]];
            // Whole turns are not a difference: a finished somersault or spin starts from zero.
            for (const k of TURNS) offset[k] -= Math.round(offset[k] / (Math.PI * 2)) * Math.PI * 2;
            offset.pivot = 0;
            offset.freeLegs = 0;
            // The feet have their own transitions.
            for (const k of FOOT_KEYS) offset[k] = 0;
        }
        if (rig._ease < 1) {
            rig._ease = Math.min(1, rig._ease + step / rig._easeTime);
            const left = 1 - easeInOutSine(rig._ease);
            for (let i = 0; i < POSE_KEYS.length; i++) tgt[POSE_KEYS[i]] += offset[POSE_KEYS[i]] * left;
        }

        // Momentum: lean into a start, rock back on a stop, bank into a turn, buckle under a blow.
        const free = state === 'idle' || state === 'run' || state === 'block' || state === 'heal' ? 1 : 0;
        const rush = Math.hypot(motion.vx, motion.vz);
        const leanX = springs.leanX.step(free * clamp(motion.az * 0.009, -0.17, 0.2), step);
        const leanZ = springs.leanZ.step(free * clamp(-motion.ax * 0.007 - turning * Math.min(rush, 4) * 0.012, -0.16, 0.16), step);
        const hitX = springs.hitX.step(0, step);
        const hitZ = springs.hitZ.step(0, step);
        // `last` stays free of the additive motion, so a transition never counts it twice.
        for (let i = 0; i < POSE_KEYS.length; i++) last[POSE_KEYS[i]] = tgt[POSE_KEYS[i]];
        tgt.upperX += leanX + hitX;
        tgt.upperZ += leanZ + hitZ;
        tgt.headX -= leanX * 0.5 - hitX * 0.7;
        tgt.headZ -= leanZ * 0.5 - hitZ * 0.5;
        tgt.bodyZ += hitX * 0.16 - leanX * 0.1;
        tgt.bodyX -= hitZ * 0.16;
        tgt.handRY -= Math.abs(hitX) * 0.12;
        tgt.handLZ += hitX * 0.2;
        tgt.handRZ += hitX * 0.12;

        // Fold the leg chain in and out of tuck states without snapping the joints.
        rig._freeAmt = approach(rig._freeAmt, clamp01(tgt.freeLegs) > 0.5 ? 1 : 0, step / freeGlide);

        // --- Apply to the scene graph ---
        placeFeet(state, moving, step);
        pelvisQ.setFromEuler(euler.set(tgt.hipX, tgt.hipY, tgt.hipZ, 'YXZ'));
        const over = springs.reach.step(Math.max(0, tgt.bodyY - hipLimit()), step);
        tgt.bodyY -= Math.max(0, over) * (1 - rig._freeAmt);
        spin.position.y = tgt.pivot;
        spin.rotation.set(tgt.spinX, tgt.spinY, 0);
        body.position.set(tgt.bodyX, tgt.bodyY - tgt.pivot, tgt.bodyZ);
        pelvis.quaternion.copy(pelvisQ);
        upper.rotation.set(tgt.upperX, tgt.upperY, tgt.upperZ);
        head.rotation.set(springs.headX.step(tgt.headX, step), springs.headY.step(tgt.headY, step), tgt.headZ);
        applyLegs(state);
        applyArms(step);
        restOnFloor();
        blob.material.opacity = clamp01(tgt.blobOp);

        // Plume, tabard and cape trail whatever the body just did.
        const spinVel = step > 0 ? wrapAngle(tgt.spinY - motion.spinY) / step : 0;
        const tumbleVel = step > 0 ? wrapAngle(tgt.spinX - motion.spinX) / step : 0;
        const nod = step > 0 ? (tgt.upperX - motion.upperX) / step : 0;
        const rock = step > 0 ? (tgt.upperZ - motion.upperZ) / step : 0;
        motion.spinY = tgt.spinY;
        motion.spinX = tgt.spinX;
        motion.upperX = tgt.upperX;
        motion.upperZ = tgt.upperZ;
        const wind = Math.sin(life * 2.1) * 0.05 + Math.sin(life * 5.3) * 0.03;
        plume.rotation.x = clamp(springs.plumeX.step(-tgt.upperX * 0.6 - motion.vz * 0.05 - nod * 0.06 - tumbleVel * 0.03 + wind, step), -0.75, 0.9);
        plume.rotation.z = clamp(springs.plumeZ.step(-tgt.upperZ * 0.8 + motion.vx * 0.06 - rock * 0.06 + turning * 0.05 + wind * 0.7, step), -0.7, 0.7);
        const yawLag = clamp(spinVel * 0.16, -0.9, 0.9);
        const tumbleLag = clamp(tumbleVel * 0.05, -0.8, 0.8);
        capeTip.rotation.x = -tgt.upperX * 0.5 - (tgt.bodyY - legH) * 1.9 + tgt.capeX + tumbleLag * 0.5 + wind;
        capeTip.rotation.y = -tgt.upperY * 0.55 + yawLag;
        // The skirt hangs plumb, blows back with speed and is lifted by the leading thigh.
        const thighUp = Math.max(0, -Math.min(limbs.legL.rotation.x, limbs.legR.rotation.x) - 0.35);
        const hang = springs.tabX.step(-tgt.upperX * 0.85 + motion.vz * 0.05 - nod * 0.03 + tgt.tabX * 0.5 + wind * 0.8, step);
        tabard.rotation.x = clamp(Math.min(hang, -0.05 - thighUp * 0.42), -1.1, 0.02);
        tabard.rotation.z = clamp(springs.tabZ.step(-tgt.upperZ * 0.9 + motion.vx * 0.05 + turning * 0.04, step), -0.35, 0.35);
        tabardTip.rotation.x = clamp(hang * 0.5 + thighUp * 0.38 + tumbleLag * 0.35 + wind, -0.6, 0.9);
        const tumble = Math.abs(Math.sin(tgt.spinX / 2));
        if (tumble > 0.04) {
            // Caught between the thighs and the chest while the body is off its feet.
            const k = Math.min(1, (tumble - 0.04) * 7);
            tabard.rotation.x = lerp(tabard.rotation.x, state === 'roll' ? -0.9 : 0, k);
            tabardTip.rotation.x = lerp(tabardTip.rotation.x, state === 'roll' ? -1.3 : 0.1, k);
        } else {
            // In a deep crouch the hem folds along the floor instead of going through it.
            const top = tgt.upperX + tabard.rotation.x;
            const room = tgt.bodyY + 0.04 * Math.cos(tgt.upperX) - 0.178 * Math.sin(tgt.upperX) - 0.235 * Math.cos(top) - 0.02;
            if (room < 0.25) tabardTip.rotation.x = Math.min(tabardTip.rotation.x, -Math.acos(clamp(room / 0.25, -0.2, 1)) - top);
        }
        tabardTip.rotation.z = tabard.rotation.z * 0.6;
        cloth.update(step, capeBodies);
    };

    return rig;
}

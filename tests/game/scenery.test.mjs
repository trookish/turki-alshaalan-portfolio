import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { buildScenery } from '../../src/features/game/modules/scenery.js';

const CAMERA_LIMIT = 15.15;     // the eye never leaves this radius
const LOOSE = new Set(['crows', 'crow-wings', 'drifting-leaves']);
const FLAT_LIGHT = new Set(['night-sky']);

function build(options) {
    const scene = new THREE.Scene();
    return { scene, scenery: buildScenery(scene, options) };
}

test('nothing solid stands in the ring or between the camera and the fighters', () => {
    for (const isMobile of [true, false]) {
        const { scenery } = build({ isMobile });
        const matrix = new THREE.Matrix4();
        const point = new THREE.Vector3();
        let triangles = 0;
        let draws = 0;
        scenery.group.traverse((object) => {
            if (!object.isMesh) return;
            draws++;
            assert.equal(object.castShadow, false);
            const positions = object.geometry.attributes.position;
            assert.ok(positions.array.every(Number.isFinite), `${object.name} has invalid vertices`);
            const count = object.isInstancedMesh ? object.count : 1;
            triangles += (object.geometry.index?.count ?? positions.count) / 3 * count;
            for (let i = 0; i < count; i++) {
                if (object.isInstancedMesh) object.getMatrixAt(i, matrix); else matrix.identity();
                assert.ok(matrix.elements.every(Number.isFinite), `${object.name} instance ${i} is invalid`);
                if (LOOSE.has(object.name) || FLAT_LIGHT.has(object.name)) continue;
                for (let v = 0; v < positions.count; v++) {
                    point.fromBufferAttribute(positions, v).applyMatrix4(matrix);
                    if (point.y > 0.3) assert.ok(Math.hypot(point.x, point.z) > CAMERA_LIMIT, `${object.name} rises to ${point.y.toFixed(2)} inside the ring`);
                }
            }
        });
        assert.ok(draws <= 32, `${draws} draws`);
        assert.ok(triangles < (isMobile ? 45000 : 95000), `${triangles} triangles`);
    }
});

test('crows bolt from a roar and come back to perch', () => {
    const { scene, scenery } = build({});
    const crows = scene.getObjectByName('crows');
    const heights = () => Array.from({ length: crows.count }, (_, i) => crows.instanceMatrix.array[i * 16 + 13]);
    scenery.update(1 / 60, []);
    const before = heights();
    scenery.disturb(0, 0, 13, 1.2, true);
    for (let i = 0; i < 180; i++) scenery.update(1 / 60, []);
    const risen = heights().filter((y, i) => y > before[i] + 1).length;
    assert.ok(risen >= crows.count * 0.7, `${risen} of ${crows.count} crows took off`);
    let landed = false;
    for (let i = 0; i < 60 * 40 && !landed; i++) {
        scenery.update(1 / 60, []);
        landed = heights().filter((y) => y < 5.2).length >= crows.count * 0.5;
    }
    assert.ok(landed, 'the crows must settle again');
    assert.ok(crows.instanceMatrix.array.every(Number.isFinite));
});

test('reduced motion holds the ruin still, blows included', () => {
    const { scene, scenery } = build({ reducedMotion: true });
    const names = ['crows', 'crow-wings', 'drifting-leaves'];
    const snapshot = () => names.map((n) => scene.getObjectByName(n).instanceMatrix.array.slice());
    const still = snapshot();
    scenery.disturb(0, 0, 13, 1.2, true);
    for (let i = 0; i < 30; i++) scenery.update(1 / 60, [{ x: i, z: 0 }]);
    assert.deepEqual(snapshot(), still);
    scenery.setReducedMotion(false);
    for (const dt of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 1 / 30]) scenery.update(dt, [{ x: 0, z: 0 }]);
    assert.notDeepEqual(snapshot(), still);
});

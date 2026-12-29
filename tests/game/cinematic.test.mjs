import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Director, deathScene, introScene, phaseScene } from '../../src/features/game/modules/cinematic.js';

const view = () => ({ position: new THREE.Vector3(0, 3, 9), look: new THREE.Vector3(0, 1.5, 1) });
const boss = { x: 0, z: -5.5 };
const player = { x: 0, z: 5.5 };

test('the intro plays every cue in order and hands over at the fight camera', () => {
    const d = new Director();
    const cues = [];
    let ended = 0;
    d.play(introScene(boss, player, view), { onCue: (c) => cues.push(c), onEnd: () => ended++ });
    const total = d.duration;
    assert.ok(total > 8 && total < 16, `a boss intro, not a film (${total}s)`);
    let frames = 0;
    while (d.playing && frames++ < 60 * 30) {
        d.update(1 / 60);
        assert.ok([...d.position.toArray(), ...d.look.toArray(), d.fov].every(Number.isFinite));
        assert.ok(d.position.y > 0.2, 'the lens never goes under the floor');
        assert.ok(d.position.distanceTo(new THREE.Vector3(boss.x, 1, boss.z)) > 1.8, 'the lens never enters the Warden');
    }
    assert.equal(ended, 1);
    assert.deepEqual(cues, introScene(boss, player, view).cues.map((c) => c[1]));
    assert.ok(d.position.distanceTo(view().position) < 0.05, 'no jump into gameplay');
    assert.ok(Math.abs(d.fov - 55) < 0.5);
});

test('skipping ends once and drops the remaining cues', () => {
    const d = new Director();
    const cues = [];
    let ended = 0;
    d.play(introScene(boss, player, view), { onCue: (c) => cues.push(c), onEnd: () => ended++ });
    d.update(1);
    d.stop();
    d.stop();
    d.update(5);
    assert.equal(ended, 1);
    assert.deepEqual(cues, ['line1']);
});

test('the phase reveal fits inside the roar', () => {
    const d = new Director();
    d.play(phaseScene(boss, 0, 2));
    assert.ok(d.duration <= 1.4);
    d.play(deathScene(boss, 0));
    d.update(0.5);
    assert.ok(d.playing);
});

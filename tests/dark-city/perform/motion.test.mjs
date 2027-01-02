// node --test tests/dark-city/perform/motion.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness, THREE } from './harness.mjs';
import { KIT } from '../../../games/dark-city/js/perform/music.js';

const H = await harness();
const finite = (f, what) => { for (const b of f.bones) assert.ok(b.quaternion.toArray().every(Number.isFinite), `${what}: ${b.name}`); };

test('every take exists, is sound and keeps the head near where cameras expect it', async () => {
  for (const id of ['man', 'woman']) {
    const f = await H.make(id);
    for (const [name, n] of Object.entries(f.anims.takes)) {
      let first = null;
      for (let i = 0; i < n; i++) {
        const c = f.clip(i ? `${name}_${i}` : name, 'act'); assert.ok(c, `${name} ${i}`);
        if (c.loop) {
          f.teleport(); H.run(f, { pose: name, take: i }, 0.3); finite(f, c.name); assert.equal(f.cur, c);
          const h = f.bone('head'); if (!first) first = h; else assert.ok(h.distanceTo(first) < 0.35, `${c.name} head ${h.distanceTo(first).toFixed(2)} away`);
          if (!c.lie) for (const b of ['footL', 'footR']) assert.ok(f.bone(b).y > -0.02, `${c.name} ${b}`);
        } else {
          f.teleport(); H.run(f, {}, 0.2); const d = f.act(name, { take: i }); assert.equal(f.acting.c, c);
          H.run(f, {}, d * 0.5); finite(f, c.name); H.run(f, {}, d * 0.5);
          if (c.hold) assert.ok(f.bone('head').y < 0.6, `${c.name} ends down`);
          f.acting = null;
        }
      }
    }
    f.dispose();
  }
});

test('poses keep their heads in place', async () => {
  const f = await H.make('man');
  // [share of height, metres forward] as in core/actor.js
  for (const [p, k, z] of [['sitSlump', 0.54, 0.29], ['sleepStand', 0.84, 0.1], ['cower', 0.73, 0.2], ['playPiano', 0.67, 0.06], ['tuneStrain', 0.83, 0.16], ['float', 1.16, -0.02], ['floatTune', 1.2, 0.13], ['lie', 0.15, -0.75]]) {
    f.teleport(); H.run(f, { pose: p, take: 0 }, 0.3); const h = f.bone('head');
    assert.ok(Math.hypot(h.y - k * f.height, h.z - z) < 0.25, `${p}: ${h.toArray().map(v => v.toFixed(2))}`);
  }
  f.dispose();
});

test('musicians keep their hands on their instruments', async () => {
  const near = (f, h, at, d) => { const e = f.bone(h).distanceTo(new THREE.Vector3(...at)); assert.ok(e < d, `${f.curName} ${h} ${e.toFixed(2)} off`); };
  for (const id of ['musician', 'woman']) {
    const f = await H.make(id, { pose: 'playGuitar' });
    near(f, 'handR', KIT.guitar.strum, 0.08); near(f, 'handL', KIT.guitar.fret, 0.12);
    H.run(f, { pose: 'playBass' }, 1); near(f, 'handR', KIT.bass.pluck, 0.1); near(f, 'handL', KIT.bass.fret, 0.12);
    H.run(f, { pose: 'playPiano' }, 1); assert.ok(Math.abs(f.bone('handR').y - KIT.piano.y) < 0.06);
    H.run(f, { pose: 'playDrums' }, 1); finite(f, 'drums'); assert.equal(f.slots.implied?.id, 'stick'); assert.equal(f.slots.pad?.bone, 'handL');
    f.dispose();
  }
});

test('combat acts release promptly', async () => {
  const f = await H.make('john');
  f.act('tuneBurst'); H.run(f, {}, 0.35); assert.ok(f.bone('handL').distanceTo(f.bone('handR')) > 0.8, 'arms flung open');
  f.dispose();
});

test('extras at a band stand take up the right instruments', async () => {
  const cr = await H.cast.crowd(2, { kind: ['musician', 'man'], seed: 3, exact: true, still: 1, pose: 'idle', area: [0, 0, 1, 1] });
  const [d, g] = cr.figures; d.root.position.set(1, 0, 0); g.root.position.set(3, 0, 0);
  d.update(0.1, { pose: 'playPiano' }); g.update(0.1, { pose: 'playAccordion' });
  const root = new THREE.Group(); root.add(cr.root); H.R.scene.add(root);
  await H.perform.attach({ root, kit: { marks: { drums: { p: [1, 0, 0] }, guitar: { p: [3, 0, 0] } } } });
  assert.equal(d.curName, 'playDrums'); assert.equal(g.curName, 'playGuitar');
  H.run(d, { pose: 'playPiano', asleep: true }, 0.2); assert.equal(d.curName, 'sitSlump');
  H.perform.clear(); cr.dispose(); root.removeFromParent();
});

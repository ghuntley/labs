// The rooftop bullet-time orbit: close framing, rounds that skim the body, and a clean hand-back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { autoplay } from '../../../games/the-matrix/core/headless.js';
import { project } from '../../../games/the-matrix/core/layout.js';
import { local, sub, dot, norm, madd, len } from '../../../games/the-matrix/core/util.js';
import { POSE, orbitCam, orbitRounds } from '../../../games/the-matrix/acts/rescue/orbit.js';
import { TUNE } from '../../../games/the-matrix/acts/rescue/tuning.js';

const O = [0, 0, 0], from = local(O, 0, 0.2, 1.5, 9.3);
// Distance from a point to the line a round flies along.
const off = (r, p) => { const v = sub(p, r.at); return len(madd(v, r.dir, -dot(v, r.dir))); };

test('the orbit frames Neo closely', () => {
  for (let u = 0.2; u <= 1; u += 0.05) {
    const cam = orbitCam(O, 0, u), d = len(sub(cam.pos, cam.look));
    const tall = 2 * d * Math.tan(cam.fov * Math.PI / 360);
    assert.ok(tall > 1.1 && tall < 1.6, `${tall.toFixed(2)} m of frame at ${u.toFixed(2)}`);
    assert.ok(d > 1.5, 'the lens stays clear of the coat');
  }
  // Side on near the end, knees to head span much of the width.
  const cam = orbitCam(O, 0, 0.95), x = b => project({ cam }, local(O, 0, ...POSE[b]), 1280, 720)[0];
  assert.ok(Math.abs(x('head') - x('kneeL')) > 1280 * 0.4);
});

test('rounds skim the body without passing through it', () => {
  const rounds = orbitRounds(O, 0, from);
  assert.ok(rounds.length >= 6);
  for (const r of rounds) {
    for (const b of ['head', 'chest', 'hips', 'kneeL', 'kneeR']) assert.ok(off(r, local(O, 0, ...POSE[b])) > 0.2, `round at ${r.u} hits ${b}`);
    const [x, y, z] = POSE.handUp;
    if (r.u < 0.55) assert.ok(off(r, local(O, 0, -x, y, z)) > 0.15, `round at ${r.u} hits the raised left hand`);
    if (r.u > 0.7) assert.ok(off(r, local(O, 0, x, y, z)) > 0.15, `round at ${r.u} hits the raised right hand`);
    assert.ok(Math.min(off(r, local(O, 0, ...POSE.head)), off(r, local(O, 0, ...POSE.chest))) < 0.8, `round at ${r.u} passes too far away`);
  }
  for (const r of rounds.filter(r => Math.abs(r.at[0]) < 0.4)) assert.ok(off(r, local(O, 0, ...POSE.chest)) < 0.5, `round at ${r.u} flies high`);
});

test('live trails keep clear of the lens', () => {
  for (const asp of [16 / 9, 4 / 3, 0.7, 0.46]) for (let i = 0; i <= 100; i++) {
    const u = i / 100, cam = orbitCam(O, 0, u, asp);
    for (const r of orbitRounds(O, 0, from)) {
      const s = (u - r.u) * TUNE.orbitSec * TUNE.orbitRoundMps;
      if (s < -TUNE.orbitRoundLeadM || s > TUNE.orbitRoundPastM || dot(sub(cam.pos, r.at), r.dir) > s) continue;
      assert.ok(off(r, cam.pos) > 0.2, `trail through the lens at ${u} on ${asp.toFixed(2)}`);
    }
  }
});

test('the orbit plays out in the chapter and hands everything back', async () => {
  let t = 0, most = 0, hidden = false, after = null, parted = 0;
  const res = await autoplay('bullet-time', { beat: 1, single: true, each(g) {
    if (g.cam.custom?.orbit) {
      t += 1 / 30;
      const live = g.combat.bullets.filter(b => b.alive && b.staged); most = Math.max(most, live.length);
      for (const b of live) assert.ok(len(norm(b.vel)) > 0.9 && b.harmless);
      hidden ||= !g.actor('trinity').visible;
    } else if (t && !after) after = { shown: g.actor('trinity').visible, left: g.combat.bullets.filter(b => b.alive).length, roll: g.cam.roll, clip: g.actor('neo').act?.clip, litter: [...g.emitters.values()].every(e => e.o.on !== false), coat: g.actor('neo').fx.coatPart };
    if (t) parted = g.actor('neo').fx.coatPart || 0;
  } });
  assert.ok(!res.error, String(res.error));
  assert.ok(Math.abs(t - TUNE.orbitSec) < 0.2, `orbit lasted ${t}`);
  assert.ok(most >= 3 && most <= 7, `${most} rounds at once`);
  assert.ok(hidden);
  assert.deepEqual(after, { shown: true, left: 0, roll: 0, clip: 'matrix_dodge', litter: true, coat: 1 });
  assert.equal(parted, 0, 'the coat is let go');
});

test('the held arch matches the points the camera and rounds are fitted to', async () => {
  const { fakeFig } = await import('../anim/harness.mjs');
  const { Poser } = await import('../../../games/the-matrix/acts/rescue/view/pose.js');
  const { arch, archDriver } = await import('../../../games/the-matrix/acts/rescue/view/arch.js');
  const fig = fakeFig(POSE.height / 1.8), P = new Poser(fig);
  const at = (n, off) => { const v = P.at(n, off); return [-v.x, v.y, v.z]; };
  const bones = { hips: 'hips', chest: 'upperChest', head: 'head', kneeL: 'shinL', kneeR: 'shinR', footL: 'footL', footR: 'footR', };
  for (const u of [0.1, 0.45, 1]) {
    arch(P, u);
    for (const b in bones) {
      const d = len(sub(at(bones[b], b === 'head' ? [0, 0.08, 0.02] : undefined), POSE[b]));
      assert.ok(d < 0.15, `${b} is ${d.toFixed(2)} m off at ${u}`);
    }
    // The raised arm is the one away from the camera.
    const late = u > 0.7, flip = v => (late ? v : [-v[0], v[1], v[2]]);
    assert.ok(len(sub(at(late ? 'handR' : 'handL'), flip(POSE.handUp))) < 0.15, `raised hand off at ${u}`);
    assert.ok(len(sub(at(late ? 'handL' : 'handR'), flip(POSE.handLow))) < 0.3, `low hand off at ${u}`);
    assert.equal(orbitCam(O, 0, u).pos[0] > 0, late);
    assert.ok(at('head')[1] < at('hips')[1] - 0.05, 'the head hangs below the hips');
    assert.ok(at('upperChest')[1] >= at('hips')[1] - 0.02, 'the back arches over');
  }
  // It eases in with the clip and lets go afterwards, leaving the animator's pose untouched.
  const f2 = fakeFig(1), a = { data: { arch: { u: 0.5 } }, act: { clip: 'matrix_dodge', t: 1.2, dur: 2.4 } };
  const f = { fig: f2, an: { update() {} } }, V = { figs: new Map([[a, f]]) }, drive = archDriver(V);
  drive(0.03); f.an.update(0.03, a, {});
  assert.ok(f2.bones.hips.position.y < 0.7);
  a.act = { clip: 'knockdown', t: 0, dur: 1 };
  for (let i = 0; i < 30; i++) { drive(0.03); f.an.update(0.03, a, {}); }
  assert.equal(f2.bones.hips.position.y, 0.98);
});

test('rounds keep clear of both arms while they trade places', async () => {
  const { fakeFig } = await import('../anim/harness.mjs');
  const { Poser } = await import('../../../games/the-matrix/acts/rescue/view/pose.js');
  const { arch } = await import('../../../games/the-matrix/acts/rescue/view/arch.js');
  const P = new Poser(fakeFig(POSE.height / 1.8)), rounds = orbitRounds(O, 0, from);
  for (let i = 0; i <= 200; i++) {
    const u = i / 200; arch(P, u);
    for (const c of ['L', 'R']) {
      const [sh, el, wr] = ['upperArm', 'foreArm', 'hand'].map(n => P.at(n + c));
      const tip = wr.clone().addScaledVector(wr.clone().sub(el).normalize(), 0.15);
      for (const [a, b] of [[sh, el], [el, wr], [wr, tip]]) for (let k = 0; k <= 4; k++) {
        const p = a.clone().lerp(b, k / 4).toArray();
        for (const r of rounds) {
          const s = (u - r.u) * TUNE.orbitSec * TUNE.orbitRoundMps;
          if (s < -TUNE.orbitRoundLeadM || s > TUNE.orbitRoundPastM || dot(sub(p, r.at), r.dir) > s) continue;
          assert.ok(off(r, p) > 0.1, `round from ${r.u} crosses arm ${c} at ${u}`);
        }
      }
    }
  }
});

test('the coat falls clear of his legs in the arch', async () => {
  const { load } = await import('../cast/harness.mjs');
  const { archOver } = await import('../../../games/the-matrix/acts/rescue/view/arch.js');
  const cast = await load(2); await cast.preload?.(['neo:coat']);
  const fig = cast.create('neo:coat', { hero: true });
  const p = fig.cloth?.pieces?.find(q => q.drape && q.d.opens);
  assert.ok(p, 'Neo wears an open coat');
  const f = { fig, an: { update() {} } }, O = archOver(f, () => ({ w: 1, u: 0.3 }));
  // Cast with its own parting is left to it.
  assert.equal(Object.hasOwn(fig.cloth, 'targets'), !O.parted);
  fig.setEffect('coatPart', 1);
  f.an.update(0.03, {}, {}); fig.teleport();
  for (let i = 0; i < 10; i++) { f.an.update(0.03, {}, {}); fig.update(0.03, { dist: 2 }); }
  const [L, R] = fig.cloth.legs, mid = (L.hip[2] + R.hip[2]) / 2, D = p.drape;
  for (const c of [1, D.C - 2]) for (let r = D.r0 + 3; r < D.R; r++) {
    const z = p.x[(r * D.C + c) * 3 + 2] - mid;
    assert.ok(z < 0.1, `coat edge ${z.toFixed(2)} m ahead of the hips`);
  }
  O.off(); assert.ok(!Object.hasOwn(fig.cloth, 'targets'));
  fig.dispose(); cast.dispose?.();
});

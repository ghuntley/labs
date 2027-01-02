// Every effect runs, draws something, stays finite and cleans up after itself.
//   node --test tests/spaceballs/fx/fx.test.mjs
import '../tools/fresh.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { bench, drawn, stage } from './bench.mjs';
import * as V0 from '../../../games/spaceballs/js/core/vocab.js';
import { extra } from '../../../games/spaceballs/js/fx/ids.js';
import { BURSTS } from '../../../games/spaceballs/js/fx/bursts.js';
import { EMIT } from '../../../games/spaceballs/js/fx/emitters.js';
import { FXT } from '../../../games/spaceballs/js/fx/tuning.js';

const FX = [...V0.FX, ...extra.FX], EM = [...V0.EMITTERS, ...extra.EMITTERS];
const idle = B => { const F = B.fx.fx; return F.seqs.length + F.vol.live.size + B.R.fxLights.length + B.R.flashes.length + F.parts.glow.length + F.parts.soft.length + F.parts.icon.length; };

test('every id has a recipe', () => {
  for (const n of FX) assert.ok(BURSTS[n], `fx ${n}`);
  for (const n of EM) assert.ok(EMIT[n], `emitter ${n}`);
  for (const n of Object.keys(BURSTS)) assert.ok(FX.includes(n), `${n} missing from ids.js`);
  for (const n of Object.keys(EMIT)) assert.ok(EM.includes(n), `${n} missing from ids.js`);
});

for (const [set, scale, k] of [['studio', 1, 1], ['space', 30, 0.5], ['desert', 0.15, 0.3]]) {
  test(`one-shots in ${set} at scale ${scale}`, async () => {
    const B = await stage(set, k), { g } = B, a = g.spawn('a', 'starr', [0, 0, 0]), b = g.spawn('b', 'helmet', [2, 0, 0]);
    for (const n of FX) {
      let most = 0;
      g.fx(n, { at: [0, 1, 0], scale });
      g.fx(n, { at: a, to: b, scale, color: 0x40a0ff, dur: 0.6 });
      g.fx(n, { at: [1, 0, 1], to: [3, 0.5, 1], dir: [0, 1, 0], scale, color: [1, 0.5, 0.2] });
      B.tick(1, 1 / 30, () => { most = Math.max(most, drawn(B.fx, n)); });
      assert.ok(most > 0, `${n} drew nothing`);
      B.tick(16, 0.2);
      assert.equal(idle(B), 0, `${n} left something behind`);
    }
  });
  test(`emitters in ${set} at scale ${scale}`, async () => {
    const B = await stage(set, k), { g } = B, a = g.spawn('a', 'starr', [0, 0, 0]), ship = g.prop('ship', { model: 'eagle5', at: [0, 3, 5] });
    for (const n of EM) {
      let most = 0;
      const es = [g.emitter(n, [0, 1, 0], { scale }), g.emitter(n, a, { to: ship, scale, color: 0xff40a0 }), g.emitter(n, ship, { off: [0, 0, -4], scale })];
      B.tick(1.5, 1 / 30, () => { ship.z += 0.3; es[0].k = 0.5; most = Math.max(most, drawn(B.fx, n)); });
      assert.ok(most > 0, `${n} drew nothing`);
      es.forEach(e => e.stop());
      B.tick(16, 0.2);
      assert.equal(idle(B), 0, `${n} left something behind`);
      assert.equal(B.fx.live.size + B.fx.dying.length, 0);
    }
  });
}

test('clearing mid-effect releases everything', async () => {
  const B = await stage('studio');
  for (const n of FX) B.g.fx(n, { at: [0, 1, 0], to: [4, 1, 0] });
  for (const n of EM) B.g.emitter(n, [0, 1, 0]);
  B.tick(0.1); B.fx.clear();
  assert.equal(idle(B), 0);
  B.R.q.fx = 0.5; B.fx.setQuality(); B.tick(0.2); B.fx.clear();
  assert.equal(idle(B), 0);
});

test('screen flashes obey the flash setting and stay under three a second', async () => {
  const B = await stage('studio'), F = B.fx.fx;
  B.V.opts.flash = 0; B.V.opts.motion = 0;
  F.kick(1, 1, 1); F.shock({ x: 0, y: 0, z: 0 }, 5);
  assert.equal(F.screen.flash + F.screen.aberr + F.screen.shocks.length, 0);
  B.V.opts.flash = 1;
  let n = 0; for (let i = 0; i < 60; i++) { F.screen.flash = 0; F.kick(0.3); if (F.screen.flash > 0) n++; F.time += 1 / 60; }
  assert.ok(n <= 3 && FXT.flashGapS >= 1 / 3, `${n} flashes`);
});

test('the baseline interface still answers', async () => {
  const B = await stage('studio'), F = B.fx.fx, p = B.R.cam.position.clone().set(0, 1, 0), q = p.clone().set(2, 1, 0);
  F.emit(0, 1, 0, { k: 2 }); F.emit(0, 1, 0, { soft: true }); F.burst(p); F.puff(p); F.glowAt(p, 0xffffff); F.wave(p, 0xffffff); F.explode(p); F.beam(p, q); F.bolt(p, q);
  F.emitter('fire', 0, 0, 0); F.emitter('mist', 0, 0, 0); F.setWeather('rain'); F.decal('d', 0, 0, 0, 2, 0.5);
  B.tick(0.5); assert.ok(drawn(B.fx) > 0 && F.add.p && F.soft.p);
  B.fx.clear(); assert.equal(idle(B), 0);
});

test('every effect staged in the film', async () => {
  const { autoplay } = await import('../../../games/spaceballs/js/core/run.js');
  const { content, loadChapter, CHAPTERS } = await import('../../../games/spaceballs/js/core/content.js');
  let count = 0;
  for (const c of CHAPTERS) {
    const { ch, lines } = await loadChapter(c.id), B = bench(0.5);
    let last = 0;
    const step = g => { const dt = Math.min(0.25, g.time - last); if (dt < 0.1) return; last = g.time; const C = g.cam; B.R.cam.position.set(C.pos.x, C.pos.y, C.pos.z); B.R.cam.lookAt(C.at.x, C.at.y, C.at.z); B.R.cam.updateMatrixWorld(); B.fx.update(dt, g); drawn(B.fx, `${c.id}/${g.scene?.id}`); };
    const g = await autoplay(ch, { ...content, plays: { ...content.plays, ...(ch.plays || {}) }, lines, load: B.load, onEvent: (e, g) => { if (e.type === 'fx') { count++; try { B.fx.play(e); } catch (err) { err.message = `${c.id}/${g.scene?.id} ${e.name}: ${err.message}`; throw err; } } B.fx.event(e, g); step(g); } });
    assert.deepEqual(g.errors.map(String), [], c.id);
    assert.equal(B.fx.warned.size, 0, [...B.fx.warned].join());
  }
  console.log(`${count} effects replayed`);
});

test('zaps mashed onto one target share their lights', async () => {
  const B = await stage('studio');
  for (let i = 0; i < 6; i++) { B.g.fx('zap', { at: [0, 1, 0], to: [3, 1, 0], dur: 0.25 }); B.tick(0.03); }
  assert.ok(B.R.fxLights.length > 0 && B.R.fxLights.length <= 2, `${B.R.fxLights.length} lights`);
});

test('a fast smoke trail stays unbroken through long frames', async () => {
  const B = await stage('desert'), ship = B.g.prop('ship', { model: 'eagle5', at: [-40, 20, 0] });
  B.g.emitter('smoke', ship, { scale: 1.5, now: true }); B.tick(0.1);
  B.fx.fx.parts.soft.length = 0;
  for (let i = 0; i < 5; i++) { ship.x += 16; B.tick(0.2, 0.2); }
  const xs = B.fx.fx.parts.soft.map(p => p.x).sort((a, b) => a - b);
  assert.ok(xs.length > 20);
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] < 6, `gap of ${xs[i] - xs[i - 1]}`);
});

test('flash lights end with their set and burn out while no frame is drawn', async () => {
  const B = await stage('space'), F = B.fx.fx, p = { x: 0, y: 0, z: 0 };
  B.g.fx('shockwave', { at: [0, 0, 0], scale: 400 }); B.tick(0.1);
  assert.ok(B.R.flashes.length > 0);
  await B.g.stage('studio', { cut: true }); B.tick(0.05);
  assert.equal(B.R.flashes.length, 0, 'a flash followed the cut');

  F.light(p, 0xffffff, 10, 10, 0.5);
  B.fx.update(0.2, B.g); B.fx.update(0.2, B.g); // two undrawn frames
  B.fx.update(0.05, B.g); B.R.updateLights(0.05, B.V.focus); // then a drawn one, counted once
  assert.equal(B.R.flashes.length, 1); assert.ok(Math.abs(B.R.flashes[0].life - 0.05) < 1e-6);
  B.fx.update(0.1, B.g);
  assert.equal(B.R.flashes.length, 0);

  F.light(p, 0xffffff, 10, 10, 0.5); B.fx.event({ type: 'skipped' });
  assert.equal(B.R.flashes.length, 0);
  B.R.flashLight(p, 0xffffff, 10, 10, 0.5); B.R.updateLights(0, B.V.focus); B.R.updateLights(0.6, B.V.focus);
  assert.equal(B.R.flashes.length, 0, 'the renderer still ages flashes on its own');
});

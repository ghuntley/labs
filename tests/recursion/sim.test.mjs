// Feel and rules of walking, dialogue and each set piece.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compileAll } from './story/compile.mjs';
import { Game, IDLE } from '../../games/recursion/core/game.js';
import { makeEngine } from '../../games/recursion/core/engines.js';
import { T, FEEL } from '../../games/recursion/core/tuning.js';
import { autoQuality, lowerTier, renderScale, QUALITY, Governor } from '../../games/recursion/js/gfx/quality.js';

const all = compileAll(), games = all.flatMap(c => c.scenes.flatMap(s => s.steps.filter(st => st.k === 'game')));
const find = id => games.find(g => g.id === id);
const run = (o, sec, inp = IDLE, dt = T.stepSec) => { for (let t = 0; t < sec - 1e-9; t += dt) (o.step && o.kind ? o.step : o.update).call(o, dt, typeof inp === 'function' ? inp(o) : inp); };
const open = (ch = 1, scene = 1, step = 1) => { const g = new Game(all[ch - 1], { scene, step }); g.begin(); g.drain(); return g; };

test('every set piece can be won, with and without assists', () => {
  for (const st of games) for (const assist of [false, true]) {
    const e = makeEngine(st, { assist }); let t = 0;
    while (!e.done && t < 240) { e.step(T.stepSec, e.bot()); t += T.stepSec; assert.ok(e.progress >= 0 && e.progress <= 1 && e.score >= 0); }
    assert.ok(e.done, `${st.id} not finished`); assert.ok(e.score > 0, st.id);
    assert.equal(e.ev.filter(v => v.type === 'cue' && v.line.at !== undefined).length, st.cues.length, st.id);
  }
});

test('walking starts quickly, stops sooner and ignores frame rate', () => {
  const dist = [];
  for (const hz of [30, 60, 144]) {
    const g = open(); g.p.x = 0; g.p.z = 12; const z0 = g.p.z;
    run(g, T.accelSec + 1 / hz, { wz: -1 }, 1 / hz); assert.ok(Math.abs(g.p.speed - T.walkMps) < 1e-6);
    run(g, 1, { wz: -1 }, 1 / hz); run(g, T.stopSec + 1 / hz, IDLE, 1 / hz); assert.equal(g.p.speed, 0);
    dist.push(z0 - g.p.z);
  }
  assert.ok(Math.max(...dist) - Math.min(...dist) < 0.2, dist.join());
  assert.ok(T.stopSec < T.accelSec);
});

test('a press just before arriving is buffered, an early one is not', () => {
  for (const [lead, want] of [[0.1, true], [0.5, false]]) {
    const g = open(), s = g.spots[0]; run(g, 0.5);
    g.spots = [s]; g.p.x = s.x + T.reachM + 0.3 + lead * T.walkMps; g.p.z = s.z; g.p.speed = T.walkMps; g.p.dir = -Math.PI / 2; g.p.yaw = g.p.dir;
    g.update(T.stepSec, { wx: -1, act: true }); run(g, 0.8, { wx: -1 });
    assert.equal(s.done, want, `lead ${lead}`);
  }
});

test('clues in the other timeline need echo sight', () => {
  let hit = null;
  for (const c of all) c.scenes.forEach((s, i) => s.steps.forEach((st, k) => { if (!hit && st.spots?.some(p => p.layer === 'echo' && p.kind === 'need')) hit = [c.n, i, k]; }));
  const g = open(...hit), s = g.spots.find(p => p.layer === 'echo' && p.kind === 'need');
  assert.ok(g.canEcho && !g.visible(s)); run(g, 0.5);
  g.p.x = s.x; g.p.z = s.z; assert.notEqual(g.focus(), s);
  g.update(T.stepSec, { echo: true }); assert.ok(g.echo && g.visible(s));
  g.update(T.stepSec, { act: true }); assert.ok(s.done);
});

test('dialogue waits for its voice, and choices ignore carried-over presses', () => {
  const g = new Game(all[0], { voice: () => 5 }); g.begin(); const l = g.line;
  run(g, 5.2); assert.equal(g.line, l); run(g, 1, { wait: true }); assert.equal(g.line, l); run(g, 0.1); assert.notEqual(g.line, l);
  g.manual = true; const m = g.line; run(g, 20); assert.equal(g.line, m);
  g.skipTalk(); assert.equal(g.mode, 'explore');
  const h = open(1, 1, 4); h.skipTalk(); assert.equal(h.mode, 'choose');
  h.update(T.stepSec, { pick: 1 }); assert.equal(h.mode, 'choose');
  run(h, T.choiceGuardSec); h.update(T.stepSec, { pick: 1 }); assert.equal(h.mode, 'say');
});

test('wrong deductions lock briefly and reveal a hint', () => {
  const e = makeEngine(find('ann')), r = e.opts.findIndex(o => o.right), w = e.opts.findIndex(o => !o.right);
  e.step(0.01, { pick: r }); assert.ok(!e.solved, 'guard');
  run(e, T.choiceGuardSec); e.step(0.01, { pick: w }); assert.ok(e.opts[w].out && e.hint);
  e.step(0.01, { pick: r }); assert.ok(!e.solved, 'locked');
  run(e, T.wrongLockSec); e.step(0.01, { pick: r }); assert.ok(e.solved); assert.equal(e.score, T.ptsRight - T.ptsWrong);
});

test('the sorting clock waits for the voice and then runs out', () => {
  const e = makeEngine(find('check')); run(e, 30, { speaking: true }); assert.equal(e.left, 1);
  run(e, T.sortSec + 0.1); assert.ok(e.ev.some(v => v.type === 'late'));
});

test('intrusions cost memory; true fragments need their sparks', () => {
  const e = makeEngine(find('fishing')), b = e.bits.find(b => !b.fake), f = e.bits.find(b => b.fake);
  e.x = b.x; e.z = b.z; e.step(0.01, {}); assert.ok(!b.taken);
  for (const s of e.sparks.filter(s => s.b === b)) { e.x = s.x; e.z = s.z; e.step(0.01, {}); }
  e.x = b.x; e.z = b.z; e.step(0.01, {}); assert.ok(b.taken);
  run(e, 2.1); const before = e.count; e.x = f.x; e.z = f.z; e.step(0.01, {}); assert.ok(f.taken && e.misses === 1 && e.count <= before);
});

test('runs forgive near misses and grant mercy after a hit', () => {
  const e = makeEngine(find('drive')), M = e.M;
  const put = (s, x) => ({ k: 'o', s, x, v: 0 });
  e.items = [put(50, (M.obs + M.body) * 0.9), put(100, 0), put(110, 0)]; e.idx = 0; e.x = 0;
  run(e, 8); assert.equal(e.misses, 1); assert.ok(e.ev.some(v => v.type === 'near'));
  e.step(0.01, { act: true }); assert.ok(e.boost > 0);
});

test('rhythm presses count only inside the window, once a beat', () => {
  const e = makeEngine(find('pry'));
  e.step(0.05, { act: true }); assert.equal(e.misses, 1);
  e.t = (0.5 - e.window + 0.02) * T.beatSec; e.step(0.001, { act: true }); const f = e.f; assert.ok(f > 0);
  e.step(0.001, { act: true }); assert.equal(e.f, f);
  const h = makeEngine(find('embody')); run(h, 20, { hold: true }); assert.ok(h.done, 'holding works for those who cannot tap');
});

test('being seen rewinds to the save point and eases the next try', () => {
  const e = makeEngine(find('floor17')), g = e.guards[0], s0 = e.sight;
  e.p.x = g.x + Math.sin(g.yaw) * 0.8; e.p.z = g.z + Math.cos(g.yaw) * 0.8;
  run(e, T.noticeSec * 0.5); assert.ok(e.alert > 0.3 && !e.caught);
  run(e, T.noticeSec); assert.ok(e.caught > 0 && e.ghosts.length === 1);
  run(e, T.rewindSec + 0.1); assert.ok(e.ev.some(v => v.type === 'rewind')); assert.ok(e.sight < s0);
});

test('feel switches and graphics tiers behave', () => {
  for (const v of Object.values(FEEL)) assert.equal(typeof v, 'boolean');
  assert.equal(autoQuality({ gpu: 'SwiftShader' }), 'min'); assert.equal(autoQuality({ gpu: 'Mali-G52', mobile: true }), 'low'); assert.equal(lowerTier('low'), 'low');
  assert.ok(renderScale(QUALITY.low, 4000, 3000, 2) * 4000 < 2000);
  for (const q of ['low', 'medium', 'high', 'ultra']) assert.ok(QUALITY[q].pom && QUALITY[q].ao && QUALITY[q].dof && QUALITY[q].bloom && QUALITY[q].vol, q);
  const gov = new Governor(); let r; for (let i = 0; i < 200 && !r; i++) r = gov.sample(0.05 + (i % 2) * 0.02); assert.equal(r, 'resize');
});

test('lines spoken during a set piece play out even when it opens the scene', () => {
  const g = open(6, 0, 1), heard = []; g.auto = true;
  for (let i = 0; i < 60 * 120 && g.mode === 'game'; i++) { g.update(T.stepSec); for (const e of g.drain()) if (e.type === 'cue') heard.push(e.line); }
  assert.notEqual(g.mode, 'game'); assert.equal(heard.length, find('fishing').bits.filter(b => b.line).length);
  const h = open(6, 0, 1); h.auto = true; while (!h.closing) h.update(T.stepSec); h.auto = false; h.cueQ.push({ ...h.cue });
  const first = h.cue; h.update(T.stepSec, { act: true }); assert.ok(h.cue && h.cue !== first, 'a press moves on one line');
  h.skipTalk(); run(h, 1); assert.notEqual(h.mode, 'game');
});

test('a fade that closes a scene is seen before the next begins', () => {
  const g = open(7, 3, 2); g.manual = true;
  while (!g.fx.fade) g.advance();
  assert.equal(g.mode, 'say'); assert.ok(g.held);
  run(g, 1); assert.equal(g.mode, 'say'); run(g, 0.6); assert.equal(g.mode, 'end');
  const h = open(7, 3, 2); h.skipTalk(); assert.equal(h.mode, 'end');
});

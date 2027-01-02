// Act 1 rules: coverage, mechanics timing, alternate choices, skipping and walkable routes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { World } from '../../../games/the-matrix/core/world.js';
import { autoplay, makeEnv } from '../../../games/the-matrix/core/headless.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { sets, chapters } from '../../../games/the-matrix/acts/awakening/index.js';
import { A } from '../../../games/the-matrix/acts/awakening/tuning.js';
import * as play from '../../../games/the-matrix/acts/awakening/play.js';
import { Runner, findLeap, findVault, route } from '../../../games/the-matrix/acts/awakening/run.js';
import { perceive } from '../../../games/the-matrix/acts/awakening/stealth.js';
import { DRAW, SCREENS, fmt, device } from '../../../games/the-matrix/acts/awakening/hud.js';
import { ROUTE } from '../../../games/the-matrix/acts/awakening/sets/roofs.js';
import { chatter, bark, hush } from '../../../games/the-matrix/acts/awakening/lib.js';
import { auditVoices } from './voices.mjs';

const IDS = Object.keys(chapters);
const DT = 1 / 60;

// A sandbox game with one custom set.
async function sandbox(def = {}, o = {}) {
  const env = makeEnv(); env.sets = { ...env.sets, box: { id: 'box', bounds: [-50, -50, -50, 50, 50, 50], floor: 0, colliders: [], anchors: {}, ...def } };
  const g = new Game(env, { headless: true, quiet: true, ...o });
  await g.start({ id: 'box', lines: {}, beats: [{ id: 'b', set: 'box', run: () => new Promise(() => {}) }] });
  await g.advance(2);
  return g;
}
// Step until the promise settles, calling drive(input, state) first each step. Returns {value, t}.
async function run(g, p, drive = () => {}, max = 120) {
  let done = false, value; p.then(v => { done = true; value = v; });
  let t = 0;
  while (!done && t < max) { drive(g.input, g.ui.activity, t); g.step(DT); await flush(); t += DT; }
  g.input.clear();
  return { value, t, done };
}

test('beats cover every second of each chapter without gaps', async () => {
  for (const id of IDS) {
    const ch = await loadChapter(id), span = CHAPTERS.find(c => c.id === id).film;
    let at = span[0];
    for (const b of ch.beats) { assert.equal(b.film[0], at, `${id}/${b.id} starts where the last ended`); assert.ok(b.film[1] > at); at = b.film[1]; }
    assert.equal(at, span[1], `${id} ends with its chapter`);
  }
});

test('every set has a view and its models exist', () => {
  for (const s of Object.values(sets)) {
    assert.equal(typeof s.view, 'function', s.id);
    for (const a of s.assets) assert.ok(existsSync(new URL(`../../../games/the-matrix/${a}`, import.meta.url)), a);
  }
});

test('lafayette keeps the shared anchors, props and variants', () => {
  const L = sets.lafayette;
  for (const a of ['start', 'door', 'side_door', 'window', 'center', 'chair_a', 'chair_b', 'phone', 'a', 'b', 'c', 'd', 'e', 'f']) assert.ok(L.anchors[a], a);
  for (const p of ['chair_a', 'chair_b', 'phone', 'curtains']) assert.ok(L.props[p], p);
  for (const v of ['night', 'day', 'bricked']) assert.ok(L.variants[v], v);
  const w = new World({ ...L, colliders: [...L.colliders, ...L.variants.day.colliders] });
  for (const a of ['door', 'window', 'phone', 'a', 'b', 'c', 'd', 'e', 'f']) assert.ok(!w.collide([...L.anchors[a].slice(0, 3)], 0.3), `${a} is clear`);
});

test('a swipe fills in its stated time and drains when released', async () => {
  const g = await sandbox();
  const p = play.swipe(g, { dir: [0, 1], sec: 1, drain: 0.5 });
  await run(g, p, i => { i.my = 1; }, 0.5);
  assert.ok(Math.abs(g.ui.activity.v - 0.5) < 0.03);
  await run(g, p, i => { i.my = 0; }, 0.5);
  assert.ok(Math.abs(g.ui.activity.v - 0.25) < 0.03);
  const r = await run(g, p, i => { i.my = 1; });
  assert.ok(r.done && Math.abs(r.t - 0.75) < 0.05);
});

test('the possessed keyboard types on any key and finishes by itself', async () => {
  const g = await sandbox();
  let p = play.possessed(g, 'abcdef');
  await run(g, p, i => i.tap('reload'), DT);
  assert.equal(g.ui.activity.n, 2);
  assert.ok((await run(g, p, i => i.tap('jump'))).done);
  p = play.possessed(g, 'abc');
  const r = await run(g, p);
  assert.ok(r.done && Math.abs(r.t - (3 * A.keysIdleSec + A.keysTailSec)) < 0.2);
});

test('pills need a side and a full hold', async () => {
  const g = await sandbox();
  const p = play.pills(g);
  assert.ok(!(await run(g, p, i => i.press('interact'), 2)).done);
  const r = await run(g, p, i => { i.mx = -1; i.press('interact'); });
  assert.equal(r.value, 'blue'); assert.ok(Math.abs(r.t - A.pillHoldSec) < 0.05);
});

test('every mechanic completes under its autopilot at full length', async () => {
  const g = await sandbox({}, { auto: true });
  const a = g.spawn('x', 'neo', [0, 0, 0]);
  for (const f of [() => play.trace(g), () => play.swipe(g, {}), () => play.struggle(g, {}), () => play.timing(g, { n: 2 }), () => play.rhythm(g, { n: 3 }), () => play.focus(g, { eye: [0, 1.6, 0], at: [0, 1.6, 5] }), () => play.spots(g, { spots: [{ xy: [0.3, 0.2] }] }), () => play.climb(g, a, [0, 8, 0]), () => play.sign(g), () => play.extract(g), () => play.signalLock(g),
    () => play.lookAround(g, [0, 1.6, 0], 0, [{ at: [3, 2, 3], label: 'x' }]), () => play.ledge(g, { onMove() {} })]) {
    const r = await run(g, f(), () => {}, 60); assert.ok(r.done, String(f));
  }
});

test('the ledge ends in a slip for a careless or idle player', async () => {
  const g = await sandbox();
  assert.equal((await run(g, play.ledge(g, { onMove() {} }), i => { i.mx = 1; })).value, 'slip');
  assert.equal((await run(g, play.ledge(g, { onMove() {} }), () => {}, A.ledgeGiveUpSec + 2)).value, 'slip');
});

const roofs = { floor: null, colliders: [{ min: [-5, -20, -20], max: [5, 0, 0] }, { min: [-5, -20, 6], max: [5, 0, 30] }, { min: [-2, 0, 15], max: [2, 1, 15.5], tag: 'vault' }] };

test('leaps and vaults are found ahead of the runner', () => {
  const w = new World(roofs);
  assert.equal(findLeap(w, [0, 0, -10], [0, 0, 1]), null);
  const L = findLeap(w, [0, 0, -1], [0, 0, 1]);
  assert.ok(L && Math.abs(L.gap - 6) < 0.6 && L.to[2] > 6);
  assert.equal(findLeap(w, [0, 0, -1], [0, 0, 1], 4), null);
  assert.ok(findVault(w, [0, 0, 14.3], [0, 0, 1]).to[2] > 15.5);
});

test('coyote time and jump buffering forgive mistimed presses', async () => {
  const g = await sandbox(roofs), a = g.spawn('x', 'trinity', [0, 0, -3]);
  const off = () => { const r = new Runner(g, a, { leaps: false }); r.reset([0, 0, -1, 0]); while (r.grounded) r.step(DT, 0, 1, false); return r; };
  let r = off(); for (let t = 0; t < A.coyoteMs / 2000; t += DT) r.step(DT, 0, 1, false);
  r.step(DT, 0, 1, true); assert.ok(r.vy > 0, 'late jump still counts');
  r = off(); for (let t = 0; t < A.coyoteMs / 1000 + 0.05; t += DT) r.step(DT, 0, 1, false);
  r.step(DT, 0, 1, true); assert.ok(r.vy < 0, 'too late is too late');
  r = new Runner(g, a); r.reset([0, 0, -10, 0]); r.step(DT, 0, 0, true);
  let top = 0; while (!(r.vy < 0 && a.pos[1] < 0.3)) { r.step(DT, 0, 0, false); top = Math.max(top, a.pos[1]); }
  assert.ok(Math.abs(top - A.jumpHeightM) < 0.15, `apex ${top}`);
  r.step(DT, 0, 0, true); for (let i = 0; i < 8; i++) r.step(DT, 0, 0, false);
  assert.ok(r.vy > 0, 'early press is buffered');
});

test('a free jump shows a take-off, an airborne pose and a landing', async () => {
  const g = await sandbox(roofs), a = g.spawn('x', 'trinity', [0, 0, -10]);
  const r = new Runner(g, a, { leaps: false }); r.reset([0, 0, -10, 0]);
  a.anim('land'); r.step(DT, 0, 0, true);
  assert.equal(a.act?.clip, 'jump_start'); assert.equal(a.base, 'fall');
  while (!r.grounded) { assert.equal(a.base, 'fall'); r.step(DT, 0, 0, false); }
  assert.equal(a.act?.clip, 'land'); assert.equal(a.base, 'idle');
  r.reset([0, 0, -1, 0]); while (r.grounded) r.step(DT, 0, 1, false);
  for (let t = 0; t < A.fallPoseDelaySec + 2 * DT; t += DT) r.step(DT, 0, 1, false);
  assert.equal(a.base, 'fall', 'stepping off an edge falls promptly');
});

test('the rooftop route can be run without sprinting or falling', async () => {
  const g = await sandbox(); await g.stage('awk-roofs'); await g.advance(1);
  const R = route([...ROUTE.slice(0, 16), [4, 0, 132]]), a = g.spawn('x', 'trinity', R.at(0).pos);
  const r = new Runner(g, a, { onFall: () => assert.fail('fell at ' + a.pos) });
  for (let t = 0; t < 120 && R.project(a.pos) < R.len - 2; t += DT) {
    const p = R.at(R.project(a.pos) + 3).pos; r.step(DT, p[0] - a.pos[0], p[2] - a.pos[2], !!r.leap && r.leap.edge < 1.5);
  }
  assert.ok(R.project(a.pos) >= R.len - 2, 'stuck at ' + a.pos); assert.ok(r.leaps >= 3);
});

test('partitions hide a crouching player from guards', () => {
  const w = new World({ colliders: [{ min: [-3, 0, 2], max: [3, 1.45, 2.1] }] }), guard = { pos: [0, 0, 0], yaw: 0 };
  assert.equal(perceive(w, guard, { pos: [0, 0, 3] }, true), 0);
  assert.ok(perceive(w, guard, { pos: [0, 0, 3] }, false) > 0);
  assert.equal(perceive(w, guard, { pos: [0, 0, -5] }, false), 0);
  assert.ok(perceive(w, guard, { pos: [0, 0, -1.2] }, true) > 0, 'heard up close');
});

test('standing still loses the chase and the race', async () => {
  for (const beat of [1, 5]) {
    const r = await autoplay('rooftops', { beat, single: true, limit: 90, each(g) { if (g.cine) g.skip(); if (g.ui.activity?.kind === 'chase') { g.auto = false; g.input.clear(); } } });
    assert.equal(r.state, 'failed', r.beat);
  }
});

test('the chase and the race can be won without sprinting', async () => {
  for (const beat of [1, 5]) {
    let won = false;
    const r = await autoplay('rooftops', { beat, single: true, limit: 120, each(g) {
      if (g.cine) g.skip();
      const s = g.ui.activity; if (s?.kind !== 'chase') { g.auto = true; return; }
      // Drive by hand so the autopilot's protection is off.
      const t = g.tasks.find(t => t.kind === 'activity'); g.auto = false; t.bot(g.input, t); g.input.down.sprint = false;
      if (s.prog > 0.95) won = true;
    } });
    assert.ok(won && r.beats.length === 1, `beat ${beat}: ${r.reason}`);
  }
});

test('following Morpheus through the cubicles works for a real player', async () => {
  for (const difficulty of [0, 1, 2]) {
    const r = await autoplay('metacortex', { beat: 3, single: true, difficulty, limit: 150, each(g) {
      if (g.cine) g.skip();
      const t = g.tasks.find(t => t.kind === 'activity'); g.input.mx = g.input.my = 0;
      if (t && g.ui.activity?.kind === 'stealth') { g.auto = false; t.bot(g.input, t); } else g.auto = true;
    } });
    assert.equal(r.beats.length, 1, `difficulty ${difficulty}: ${r.reason}`);
  }
});

test('walking upright into the agents gets Neo caught', async () => {
  const r = await autoplay('metacortex', { beat: 3, single: true, limit: 90, each(g) {
    if (g.cine) g.skip();
    if (g.ui.activity?.kind === 'stealth') { g.auto = false; const s = g.actor('smith'); if (g.ui.activity.t > 1) { g.player.crouch = false; g.player.pos = [s.pos[0] + Math.sin(s.yaw) * 0.8, 0, s.pos[2] + Math.cos(s.yaw) * 0.8]; } }
  } });
  assert.equal(r.state, 'failed');
});

// The same chapter with the autopilot answering choices differently.
async function picking(id, pick) {
  const ch = await loadChapter(id);
  return { ...ch, beats: ch.beats.map(b => ({ ...b, run(g) { const choose = Game.prototype.choose.bind(g); g.choose = (opts, o = {}) => choose(opts, { ...o, auto: pick(opts) }); return b.run(g); } })) };
}

for (const id of IDS) test(`${id}: alternate replies and skipped cutscenes still finish`, async () => {
  const seen = new Map();
  const r = await autoplay(await picking(id, opts => { const k = JSON.stringify(opts), n = seen.get(k) || 0; seen.set(k, n + 1); return n === 0 ? opts.length - 1 : 0; }), { quick: true, limit: 200, each(g) { if (g.cine) g.skip(); } });
  assert.equal(r.state, 'done', JSON.stringify(r.stuck || r.reason || r.error?.stack)); assert.deepEqual(r.warnings, []);
});

test('the blue pill plays its ending and returns to the choice', async () => {
  let n = 0, last = null;
  const r = await autoplay('red-pill', { beat: 3, single: true, quick: true, each(g) {
    const s = g.ui.activity; if (s?.kind !== 'pills') return;
    if (s !== last) { last = s; n++; }
    if (n === 1) { g.auto = false; g.input.mx = -1; g.input.press('interact'); } else g.auto = true;
  } });
  assert.equal(n, 2); assert.ok(r.said.includes('blue.1')); assert.equal(r.beats.length, 1);
});

test('walking away from the car returns to the choice', async () => {
  let n = 0;
  const r = await autoplay(await picking('adams-street', () => (n++ === 0 ? 1 : 0)), { beat: 2, single: true, quick: true });
  assert.ok(r.said.includes('gone.1')); assert.equal(r.beats.length, 1);
});

test('story and hard difficulty are both completable', async () => {
  for (const difficulty of [0, 2]) for (const id of ['rooftops', 'metacortex']) {
    const r = await autoplay(id, { quick: true, difficulty, limit: 200 }); assert.equal(r.state, 'done', `${id} @${difficulty}`);
  }
});

test('players spawn inside their set and clear of geometry', async () => {
  const bad = new Set();
  for (const id of IDS) {
    let checked = '';
    await autoplay(id, { quick: true, limit: 200, each(g) {
      const p = g.player; if (!p || g.loading || !g.world) return;
      const b = g.world.bounds, key = `${g.beat}:${g.setId}`;
      if (p.pos[0] < b[0] || p.pos[0] > b[3] || p.pos[2] < b[2] || p.pos[2] > b[5]) bad.add(`${id} ${key} outside bounds`);
      if (checked !== key && p.mode === 'ground') { checked = key; if (g.world.collide([...p.pos], 0.15, 1.2)) bad.add(`${id} ${key} inside geometry at ${p.pos.map(v => v.toFixed(1))}`); }
    } });
  }
  assert.deepEqual([...bad], []);
});

test('marks named after characters place those characters on the mark', async () => {
  const want = { interrogation: ['smith', 'brown', 'jones', 'neo'], trace: ['smith', 'brown', 'jones'] };
  for (const [id, beat] of [['interrogation', 1], ['trace', 2]]) {
    let ok = false;
    await autoplay(id, { beat, single: true, limit: 60, each(g) {
      if (ok || !g.line) return; ok = true;
      for (const n of want[id]) { const a = g.actor(n), m = g.anchor(n); assert.ok(Math.hypot(a.pos[0] - m[0], a.pos[2] - m[2]) < 0.3, `${id}: ${n}`); }
    } });
    assert.ok(ok);
  }
});

// Flood fill over walkable floor; returns a predicate for whether a point can be approached.
function reachable(w, from) {
  const S = 0.4, key = (i, j) => i + ',' + j, seen = new Set([key(0, 0)]), q = [[0, 0, from[1]]];
  for (let n = 0; n < q.length && n < 40000; n++) {
    const [i, j, y] = q[n];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj, k = key(a, b); if (seen.has(k)) continue;
      const x = from[0] + a * S, z = from[2] + b * S, B = w.bounds;
      if (x < B[0] || x > B[3] || z < B[2] || z > B[5]) continue;
      const gr = w.ground(x, y, z, 0.45); if (!gr || Math.abs(gr.y - y) > 0.5 || w.collide([x, gr.y, z], 0.25)) continue;
      seen.add(k); q.push([a, b, gr.y]);
    }
  }
  return (p, r) => { const R = Math.ceil(r / S), ci = Math.round((p[0] - from[0]) / S), cj = Math.round((p[2] - from[2]) / S); for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) if (seen.has(key(ci + i, cj + j)) && Math.hypot(from[0] + (ci + i) * S - p[0], from[2] + (cj + j) * S - p[2]) <= r) return true; return false; };
}

test('every walking objective can be reached on foot', async () => {
  const bad = [];
  for (const id of IDS) {
    const ch = await loadChapter(id);
    const check = (g, t, r) => { if (t == null || !g.player) return; const p = g.where(t).pos; if (!reachable(g.world, g.player.pos)(p, r)) bad.push(`${id}/${ch.beats[g.beat].id}: ${JSON.stringify(t)}`); };
    const wrapped = { ...ch, beats: ch.beats.map(b => ({ ...b, run(g) {
      const P = Game.prototype;
      g.reach = (t, o = {}) => { check(g, t, o.r ?? 1.5); return P.reach.call(g, t, o); };
      g.interact = (t, l, o = {}) => { check(g, t, o.r ?? 1.8); return P.interact.call(g, t, l, o); };
      g.interactAny = (m, o = {}) => { for (const k in m) check(g, m[k].at, m[k].r ?? o.r ?? 1.8); return P.interactAny.call(g, m, o); };
      return b.run(g);
    } })) };
    await autoplay(wrapped, { quick: true, limit: 200 });
  }
  assert.deepEqual(bad, []);
});

// ---------------------------------------------------------------- background dialogue
async function voices(dur = 1) {
  const g = await sandbox();
  g.lines = Object.fromEntries(['a.1', 'a.2', 'a.3', 'b.1', 'b.2', 'c.1'].map(id => [id, { who: 'narrator', text: id, dur }]));
  const log = []; g.tap = e => { if (e.type === 'line') log.push(e.line.id); if (e.type === 'lineEnd' && e.line.t < e.line.dur - 0.01) log.push('cut ' + e.line.id); };
  return { g, log };
}

test('a chatter handle resolves only after the whole exchange', async () => {
  const { g, log } = await voices();
  const h = chatter(g, ['a.1', 0.5, 'a.2', 'a.3']);
  assert.ok(h.speaking && h.left > 3.5);
  const r = await run(g, h);
  assert.deepEqual(log, ['a.1', 'a.2', 'a.3']); assert.ok(h.over && r.t > 3.5); assert.deepEqual(r.value, log);
});

test('cancelling chatter drops queued lines and lets the current one finish', async () => {
  const { g, log } = await voices();
  const h = chatter(g, 'a'); await run(g, h, () => {}, 0.3);
  const r = await run(g, h.cancel());
  assert.ok(r.done && r.t > 0.6); await run(g, g.say('c.1'));
  await run(g, g.wait(3));
  assert.deepEqual(log, ['a.1', 'c.1']);
});

test('a started exchange inside chatter survives cancelling', async () => {
  const { g, log } = await voices();
  const h = chatter(g, [['a.1', 'a.2'], ['b.1', 'b.2']]); await run(g, h, () => {}, 0.3);
  await run(g, h.cancel());
  assert.deepEqual(log, ['a.1', 'a.2']);
});

test('chatter handles queue in order and never talk over each other', async () => {
  const { g, log } = await voices(0.5);
  g.say('c.1');
  const a = chatter(g, ['a.1', 'a.2']), b = chatter(g, ['b.1']), c = chatter(g, ['a.3']);
  c.cancel();
  assert.equal(bark(g, 'b.2'), null);
  await run(g, hush(g));
  assert.deepEqual(log, ['c.1', 'a.1', 'a.2', 'b.1']);
  a.push('a.3'); a.swap('b.2'); await run(g, a);
  assert.deepEqual(log.slice(4), ['a.3', 'b.2']);
  assert.ok(bark(g, 'c.1'));
});

test('meters under dialogue last as long as the speech', async () => {
  const { g } = await voices(2);
  for (const f of [talk => play.swipe(g, { sec: 1, talk }), talk => play.focus(g, { eye: [0, 1.6, 0], at: [0, 1.6, 5], sec: 1, talk }), talk => play.pills(g, { talk }), talk => play.lookAround(g, [0, 1.6, 0], 0, [{ at: [0, 1.6, 3], label: 'x' }], { talk })]) {
    const talk = chatter(g, ['a.1']);
    const r = await run(g, f(talk), i => { i.mx = g.ui.activity?.kind === 'pills' ? 1 : 0; i.press('interact'); });
    assert.ok(r.done && talk.over && r.t >= 2, String(f));
  }
});

// Lines that must be heard in full however quickly the player moves on.
const MUST = { 'adams-street': ['lose.1', 'nolose.1', 'clear.1'], metacortex: ['office2.1', 'boss.4'], 'red-pill': ['pills.4', 'matrix.2', 'dream.2', 'arrest.2'] };
for (const id of IDS) test(`${id}: no line is cut off with long voice takes or a hurried player`, async () => {
  for (const o of [{ scale: 1.5 }, { scale: 1.5, hurry: 6 }, { scale: 2, hurry: 3, alt: true }]) {
    const r = await auditVoices(id, o);
    assert.equal(r.state, 'done', JSON.stringify(r.stuck || r.reason || r.error?.stack)); assert.deepEqual(r.cut, []); assert.deepEqual(r.warnings, []);
    for (const l of MUST[id] || []) assert.ok(r.said.includes(l), `${l} was not heard`);
  }
});

test('chapters start background dialogue only through chatter handles', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of [...IDS, 'play', 'stealth', 'run']) {
    const src = readFileSync(new URL(`../../../games/the-matrix/acts/awakening/${f}.js`, import.meta.url), 'utf8');
    assert.ok(!/wait:\s*false|until\(\(\) => !g\.line/.test(src), `${f} bypasses chatter`);
  }
});

test('prompts name the right control for each device', () => {
  device({ input: { device: 'touch' } }); assert.equal(fmt('{interact}'), 'Use');
  device({ input: { device: 'keys' } }); assert.equal(fmt('Hold {interact}'), 'Hold E');
});

test('overlay and activity painters run against a stub canvas', async () => {
  const grad = { addColorStop() {} };
  const c = new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? t => ({ width: String(t).length * 8 }) : /Gradient/.test(k) ? () => grad : () => {}, set: (o, k, v) => (o[k] = v, true) });
  const g = await sandbox({}, { auto: true });
  for (const k in SCREENS) SCREENS[k](c, 1280, 720, { t0: 0, lines: ['a', 'b'], text: 'T', title: 'T', sub: 's' }, g);
  const a = g.spawn('x', 'neo', [0, 0, 0]);
  for (const f of [() => play.trace(g), () => play.possessed(g, 'hello'), () => play.swipe(g, { label: 'x' }), () => play.tap(g, 'x'), () => play.struggle(g, { label: 'x' }), () => play.timing(g, { label: 'x' }), () => play.rhythm(g, { label: 'x', n: 2 }), () => play.focus(g, { label: 'x', eye: [0, 1.6, 0], at: [0, 1.6, 5] }), () => play.spots(g, { label: 'x', spots: [{ xy: [0.3, 0.2], label: 'y' }] }), () => play.climb(g, a, [0, 2, 0]), () => play.sign(g), () => play.extract(g), () => play.signalLock(g),
    () => play.lookAround(g, [0, 1.6, 0], 0, [{ at: [3, 2, 3], label: 'x' }]), () => play.ledge(g, { onMove() {} }), () => play.pills(g)]) {
    let i = 0; await run(g, f(), (inp, s) => { if (s && i++ % 10 === 0) for (const [w, h] of [[1280, 720], [390, 800]]) s.draw(c, w, h, s, g); });
  }
  DRAW.chase(c, 1280, 720, { t: 1, danger: 0.5, gap: 0.2, aim: 0.5, prompt: 'Leap' }, g);
  DRAW.stealth(c, 1280, 720, { t: 1, det: 0.5, dir: 1, go: 'GO', crouch: true, label: 'x' }, g);
});

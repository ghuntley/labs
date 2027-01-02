// Tests for the finale act: coverage, shared layouts, routes, dialogue timing, mechanics and flight.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, flush, lineSeconds } from '../../../games/the-matrix/core/game.js';
import { autoplay, makeEnv } from '../../../games/the-matrix/core/headless.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { sets } from '../../../games/the-matrix/acts/finale/index.js';
import * as S from '../../../games/the-matrix/acts/finale/lib/stage.js';
import * as P from '../../../games/the-matrix/acts/finale/lib/play.js';
import { polyline, pursuer, hurt } from '../../../games/the-matrix/acts/finale/lib/chase.js';
import { cityPlan, collidersOf, course, bakeShade, roofAt, HERO_BOXES, SUN } from '../../../games/the-matrix/acts/finale/lib/city-plan.js';
import { squid, flock, kill } from '../../../games/the-matrix/acts/finale/lib/swarm.js';
import { keyName, pressName } from '../../../games/the-matrix/acts/finale/lib/screens.js';
import { worldOf, walk, badAnchors } from './walk.mjs';

const { T } = S;
const mine = CHAPTERS.filter(c => c.act === 'finale');
const LINES = Object.fromEntries(['a', 'b', 'c', 'd'].map(k => [k, { who: 'tank', text: 'Line ' + k, dur: 1, vo: true }]));

// A one-beat game in the hotel corridor.
async function harness(run, o = {}) {
  const g = new Game(makeEnv(o.env), { headless: true, quiet: true, ...o }), out = { said: [] };
  g.tap = e => { if (e.type === 'line') out.said.push(e.line.id); };
  await g.start({ id: 't', lines: LINES, beats: [{ id: 'a', set: 'hotel', async run(g) { S.begin(g); out.hero = g.hero('neo', [0, 0, -10, 0]); out.r = await run(g, out); out.done = true; await g.wait(1e6); } }] });
  const step = async (sec, each) => { for (let i = 0; i < Math.round(sec * 60); i++) { each?.(g.input, i, g.ui.activity); g.step(1 / 60); await flush(); } };
  await step(0.05);
  return { g, out, step, s: () => g.ui.activity };
}

test('beats cover each chapter without gaps', async () => {
  assert.equal(mine.length, 5);
  for (const c of mine) {
    const { beats } = await loadChapter(c.id);
    assert.equal(beats[0].film[0], c.film[0], c.id); assert.equal(beats.at(-1).film[1], c.film[1], c.id);
    beats.forEach((b, i) => { assert.ok(b.film[1] > b.film[0]); if (i) assert.equal(b.film[0], beats[i - 1].film[1], `${c.id}/${b.id}`); });
  }
});

test('shared sets keep their contract anchors, props and variants', () => {
  const H = sets.hotel, W = sets.sewer;
  for (const a of ['start', 'window', 'lift', 'hall_mid', 'hall_far', 'door_out', 'door_in', 'ambush', 'body', 'desk', 'room_mid', 'cop1', 'cop2', 'cop3', 'cop4', 'agent1', 'agent2', 'agent3']) assert.ok(H.anchors[a], a);
  for (const p of ['door303', 'table', 'chair', 'phone', 'laptop']) assert.ok(H.props[p], p);
  for (const v of ['night', 'day', 'escape']) assert.ok(H.variants[v], v);
  assert.deepEqual(H.anchors.door_out.slice(0, 3), [0.4, 0, 0.5]);
  assert.deepEqual(H.anchors.desk.slice(0, 3), [5.5, 0, 3.2]);
  assert.deepEqual(H.props.door303.pos, [1.4, 0, 0.5]);
  for (const a of ['start', 'ship', 'ahead', 'behind', 'above', 'side', 'below']) assert.ok(W.anchors[a], a);
  assert.equal(W.props.ship.model, 'neb');
  assert.equal(W.variants.landed.anchors.ship[1], -12); assert.ok(W.variants.attack);
});

test('anchors stand on clear ground', () => {
  for (const id of ['hotel', 'fin-subway', 'fin-street', 'fin-tenement', 'fin-city']) assert.deepEqual(badAnchors(worldOf(sets[id]), ['granny']), [], id);
  assert.deepEqual(badAnchors(worldOf(sets.hotel, 'escape')), []);
});

test('every authored route can be walked', () => {
  const st = sets['fin-street'].route;
  const R = [
    ['fin-subway', '', ['start', 'mid', [-1, 0, 30], 'stairs', 'stairs_top']],
    ['fin-street', '', st.street], ['fin-street', '', [[0, 0.12, -9.5], ...st.detour, ...st.back]], ['fin-street', '', st.market],
    ['fin-tenement', '', sets['fin-tenement'].route], ['fin-tenement', 'outside', [[32.8, 0, 11], 'alley1', 'alley2', 'alley_end']],
    ['hotel', '', ['window', 'door_out', 'door_in', 'room_mid']], ['hotel', '', ['window', 'lift']],
    ['hotel', 'escape', ['alley_start', 'alley_mid', 'yard', ...sets.hotel.variants.escape.climb, 'door_out']],
  ];
  for (const [id, v, r] of R) assert.equal(walk(worldOf(sets[id], v), r), null, `${id} ${v}`);
});

// ------------------------------------------------------------------ whole chapters
// Plays a chapter and records every line that was cut short.
async function listen(id, k = 1, o = {}) {
  const ch = await loadChapter(id), cut = [], said = [];
  const g = new Game(makeEnv(k === 1 ? {} : { voice: (c, l) => lineSeconds(ch.lines[l].text) * k }), { headless: true, auto: true, quiet: true, ...o });
  let cur = null, beat = '';
  const end = () => { if (cur && cur.t < cur.dur - 0.1) cut.push(`${beat}/${cur.id} ${cur.t.toFixed(1)} of ${cur.dur.toFixed(1)}s`); cur = null; };
  g.tap = e => {
    if (e.type === 'beat') beat = e.id;
    else if (e.type === 'line') { cur = e.line; said.push(e.line.id); }
    else if (e.type === 'lineEnd' && e.line === cur) end();
    else if (e.type === 'beatDone') end();
  };
  await g.start(ch, 0);
  while (g.state === 'play' && g.realTime < 1200) { g.step(1 / 30); await flush(); o.each?.(g); }
  assert.ifError(g.error); assert.deepEqual(g.errors, []); assert.equal(g.state, 'done', `${id} stuck in ${beat}: ${g.ui.objective}`);
  assert.equal(g.finStuck, undefined);
  return { cut, said, g };
}

for (const c of mine) {
  test(`${c.id}: no line is cut short at full speed`, async () => { assert.deepEqual((await listen(c.id)).cut, []); });
  if (c.id !== 'the-one') test(`${c.id}: no line is cut short when takes run 1.5x long`, async () => { assert.deepEqual((await listen(c.id, 1.5)).cut, []); });
  test(`${c.id}: finishes with every cutscene skipped`, async () => {
    const r = await autoplay(c.id, { autoSkip: true, limit: 300, seed: 3 });
    assert.ifError(r.error); assert.deepEqual(r.warnings, []); assert.equal(r.state, 'done', JSON.stringify(r.stuck)); assert.equal(r.game.finStuck, undefined);
  });
  test(`${c.id}: alternate replies play through`, async () => {
    const r = await autoplay(c.id, { quick: true, limit: 200, each(g) { if (g.ui.choices) g.input.choice = g.ui.choices.items.length - 1; } });
    assert.ifError(r.error); assert.deepEqual(r.warnings, []); assert.equal(r.state, 'done');
  });
}

test('fire-escape stairs survive several seeds and step sizes', async () => {
  for (const seed of [1, 2, 5]) for (const o of [{ autoSkip: true }, { autoSkip: true, dt: 1 / 60 }, { difficulty: 2, autoSkip: true }]) {
    const r = await autoplay('fire-escape', { seed, beat: 0, single: true, limit: 60, ...o });
    assert.equal(r.beats.length, 1, `${seed} ${JSON.stringify(o)} ${r.reason || ''}`); assert.deepEqual(r.warnings, []);
  }
});

test('holding forward is enough to climb the switchback stairs and the fire escape', async () => {
  for (const b of [0, 4]) {
    const g = new Game(makeEnv(), { headless: true, auto: true, quiet: true });
    await g.start(await loadChapter('fire-escape'), b);
    while (g.state === 'play' && g.beat === b && g.realTime < 60) { if (g.cam.mode === 'custom') { g.auto = false; g.input.mx = 0; g.input.my = 1; } g.step(1 / 30); await flush(); }
    assert.equal(g.beat, b + 1, `stuck at ${g.player?.pos}`);
  }
});

test('actors who share a name with their anchor still spawn on it', async () => {
  for (const [id, beat, who] of [['chase', 2, 'suit'], ['fire-escape', 1, 'granny']]) {
    const g = new Game(makeEnv(), { headless: true, auto: true, quiet: true });
    await g.start(await loadChapter(id), beat); await g.advance(3);
    const a = g.actor(who), p = g.setDef.anchors[who];
    assert.ok(S.dist(a.pos, p) < 0.5, `${who} at ${a.pos}`);
  }
});

// Prompts must name a control the touch player actually has.
test('activity prompts name one of their own touch buttons', async () => {
  const ctx = new Proxy(function () {}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === Symbol.toPrimitive ? () => 0 : ctx), apply: () => ctx, set: () => true });
  const bad = new Set(), seen = new Set();
  for (const c of mine) await listen(c.id, 1, { each(g) {
    const a = g.ui.activity; if (!a?.draw) return;
    const key = `${g.beat}:${a.kind}:${(g.ui.touch || []).join()}`; if (seen.has(c.id + key) || a.t < 0.5) return; seen.add(c.id + key);
    g.input.device = 'touch';
    g.input.namer = x => { if (x !== 'move' && !(g.ui.touch || []).includes(x)) bad.add(`${c.id}/${key} names ${x}`); return x; };
    a.draw(ctx, 1280, 720, a, g);
    g.input.namer = null; g.input.device = 'keys';
  } });
  assert.ok(seen.size > 15); assert.deepEqual([...bad], []);
});

test('keyName follows the bound control', () => {
  const g = { input: { label: a => ({ interact: 'Use', attack: 'LMB' })[a] } };
  assert.equal(keyName(g, 'interact'), 'Use'); assert.equal(keyName(g, 'attack'), 'Click');
  assert.equal(pressName(g, 'interact', 'Tap'), 'Tap Use'); assert.equal(pressName(g, 'attack', 'Tap'), 'Click'); assert.equal(pressName(g, 'attack', 'press'), 'click');
});

// ------------------------------------------------------------------ chatter
test('chatter queues lines in order', async () => {
  const h = await harness(g => S.chatter(g, 'a', 0.5, 'b'));
  await h.step(1.3); assert.deepEqual(h.out.said, ['a']);
  await h.step(2); assert.deepEqual(h.out.said, ['a', 'b']); assert.ok(h.out.done);
});

test('quiet drops the queue and any pending delay', async () => {
  const h = await harness(async g => { S.chatter(g, 1, 'a', 'b'); await g.wait(0.3); S.quiet(g); await g.say('c'); });
  await h.step(4); assert.deepEqual(h.out.said, ['c']);
  const k = await harness(async g => { S.chatter(g, 'a', 'b'); await g.wait(0.3); S.quiet(g); });
  await k.step(4); assert.deepEqual(k.out.said, ['a']); assert.equal(k.g.line, null);
});

test('heard lets queued lines finish and skips pauses', async () => {
  const h = await harness(async g => { S.chatter(g, 5, 'a', 'b'); await S.heard(g); });
  await h.step(2.6); assert.deepEqual(h.out.said, ['a', 'b']); assert.ok(h.out.done);
});

test('a scripted line waits for chatter instead of cutting it', async () => {
  let at = 0;
  const h = await harness(async g => { S.chatter(g, 'a'); await g.wait(0.2); const t = g.realTime; await g.say('b'); at = g.realTime - t; });
  await h.step(3); assert.deepEqual(h.out.said, ['a', 'b']); assert.ok(at > 1.7, String(at));
});

test('chatter does not outlive its context', async () => {
  const h = await harness(async g => { S.chatter(g, 0.5, 'a'); S.begin(g); });
  await h.step(2); assert.deepEqual(h.out.said, []);
});

test('asides are dropped when there is no room', async () => {
  const h = await harness(async g => { assert.equal(S.aside(g, 'a', 0.5), false); assert.equal(S.aside(g, 'b', 2), true); assert.equal(S.aside(g, 'c', 2), false); });
  await h.step(0.1); assert.deepEqual(h.out.said, ['b']);
});

// ------------------------------------------------------------------ mechanics
test('struggle fills with taps and drains without them', async () => {
  const h = await harness(g => P.struggle(g, { from: 0.5 }));
  await h.step(1); assert.ok(Math.abs(h.s().v - (0.5 - T.struggleDrainPerSec)) < 0.03);
  await h.step(3, (i, n) => { if (n % 6 === 0) i.tap('attack'); }); assert.ok(h.out.done);
});

test('hold fills in its stated time and drains on release', async () => {
  const h = await harness(g => P.holdOn(g, { sec: 1 }));
  await h.step(0.5, i => i.press('interact')); assert.ok(Math.abs(h.s().v - 0.5) < 0.08);
  h.g.input.release('interact'); await h.step(0.2); assert.ok(h.s().v < 0.35);
  await h.step(1.2, i => i.press('interact')); assert.ok(h.out.done);
});

test('parry grades timing and honours the input buffer', async () => {
  const res = [];
  const h = await harness(g => P.parry(g, { n: 2, hit: (i, perfect) => res.push(perfect) }));
  await h.step(5, (i, n, s) => { if (s?.ph === 'wind' && s.u > s.W * 0.7) i.tap('attack'); });
  assert.deepEqual(res, [true, true]); assert.equal(h.out.r.perfect, 2);
  let hits = 0;
  const k = await harness(g => P.parry(g, { n: 1, hit: () => hits++ }));
  let sent = false; await k.step(1.5, (i, n, s) => { if (!sent && s?.ph === 'gap' && s.u > 0.6 - T.inputBufferSec / 3) { sent = true; i.tap('attack'); } });
  assert.equal(hits, 1);
});

test('seek locks after dwelling on the target', async () => {
  const h = await harness(g => P.seek(g, { targets: [{ x: 0.5, y: 0.5 }] }));
  await h.step(T.aimLockSec * 0.6, i => { i.ax = 0.5; i.ay = 0.5; }); assert.ok(!h.out.done);
  await h.step(T.aimLockSec * 0.6, i => { i.ax = 0.5; i.ay = 0.5; }); assert.ok(h.out.done);
});

test('heartbeat counts presses on the beat only', async () => {
  const h = await harness(g => P.heartbeat(g, { n: 2 }));
  const at = t => (i, n, s) => { if (s && Math.abs(s.t - t) < 0.009) i.tap('attack'); };
  await h.step(0.8, at(T.beatPeriodSec / 2)); assert.equal(h.s().beats, 0);
  await h.step(0.4, at(T.beatPeriodSec)); assert.equal(h.s().beats, 1);
  await h.step(1.2, at(T.beatPeriodSec * 2)); assert.ok(h.out.done);
});

test('idle players are carried through timed mechanics', async () => {
  for (const run of [g => P.steady(g, {}), g => P.seek(g, { targets: [{ x: 0.9, y: 0.9 }] }), g => P.heartbeat(g, {})]) {
    const h = await harness(run); for (let i = 0; i < 60 * 50 && !h.out.done; i += 1) { h.g.step(1 / 20); if (i % 10 === 0) await flush(); }
    await flush(); assert.ok(h.out.done);
  }
});

// ------------------------------------------------------------------ pursuit and machines
test('polyline measures and projects', () => {
  const R = polyline({ where: p => ({ pos: p }) }, [[0, 0, 0], [0, 0, 10], [10, 0, 10]]);
  assert.equal(R.len, 20); assert.deepEqual(R.at(15), [5, 0, 10]); assert.equal(R.project([4, 0, 11], 10), 14);
});

test('a pursuer closes in and hurts a player who stands still', async () => {
  let C;
  const h = await harness(async g => { S.play(g); C = pursuer(g, S.npc(g, 'smith', 'smith', [0, 0, -2, Math.PI])); await g.wait(1e6); });
  const hp = h.out.hero.hp; await h.step(6);
  assert.ok(C.dist() < 3); assert.ok(h.out.hero.hp < hp);
  hurt(h.g, 1e4); assert.equal(h.g.state, 'failed');
});

test('a held pursuer neither shoots nor strikes, and attacks again once released', async () => {
  let C, shots = 0;
  const h = await harness(async g => {
    S.play(g); g.on('fx', e => { if (e.name === 'muzzle') shots++; });
    C = pursuer(g, S.arm(S.npc(g, 'smith', 'smith', [0, 0, -2, Math.PI]), 'deagle')); C.hold = 99; await g.wait(1e6);
  });
  const p = h.out.hero, hp = p.hp;
  await h.step(6); assert.equal(shots, 0); assert.equal(p.hp, hp);
  C.a.place([0, 0, -9]); await h.step(4); assert.equal(p.hp, hp); assert.equal(C.hold > 80, true);
  C.a.place([0, 0, 0]); C.trail = [[...p.pos]]; C.hold = 0; C.cool = 0;
  await h.step(0.2); assert.equal(shots, 1);
});

test('chase damage stops at the health floor of a fight that cannot be lost', async () => {
  const h = await harness(async g => { S.play(g); await g.wait(1e6); }), p = h.out.hero;
  p.hpFloor = p.maxHp * 0.4; hurt(h.g, 1e4);
  assert.equal(p.hp, p.hpFloor); assert.equal(h.g.state, 'play');
  p.hp = p.maxHp * 0.3; hurt(h.g, 10); assert.equal(p.hp, p.maxHp * 0.3);
  p.hpFloor = 0; hurt(h.g, 1e4); assert.equal(h.g.state, 'failed');
});

test('pursuers hold their fire while Neo duels Jones in the market', async () => {
  const ch = await loadChapter('chase'), b = ch.beats.findIndex(x => x.id === 'market');
  const g = new Game(makeEnv(), { headless: true, auto: true, quiet: true, autoSkip: true });
  let shots = 0, before = 0, low = 1, fought = 0;
  await g.start(ch, b);
  const dueling = () => g.player?.hpFloor > 0;
  g.on('fx', e => { if (e.name !== 'muzzle' || !e.o.actor?.data?.chaser) return; if (dueling()) shots++; else before++; });
  while (g.state === 'play' && g.beat === b && g.realTime < 90) {
    if (dueling()) { g.auto = false; fought += 1 / 30; low = Math.min(low, g.player.hp / g.player.maxHp); }
    else if (fought) break;
    g.step(1 / 30); await flush();
  }
  assert.ok(fought > 10, `duel lasted ${fought}`); assert.ok(before > 0, 'pursuers fire on the way in');
  assert.equal(shots, 0); assert.ok(low >= 0.4 - 1e-6, `lowest health ${low}`);
});

test('sentinels steer to their goal and fall when killed', async () => {
  let p;
  const h = await harness(async g => { p = squid(g, [0, 20, 0], { wob: 0 }); p.sq.to = [0, 20, 30]; flock(g, [p]); });
  await h.step(4); assert.ok(Math.abs(p.pos[2] - 30) < 2);
  kill(p, 0); await h.step(3); assert.equal(p.pos[1], 0); assert.equal(p.data.mode, 'dead');
});

// ------------------------------------------------------------------ city and flight
test('the flight course clears every roof', () => {
  const plan = cityPlan(), boxes = [...HERO_BOXES, ...plan.filter(m => !m.deco).map(m => m.b)], C = course(plan);
  for (const p of C) assert.ok(p[1] > roofAt(boxes, p[0], p[2], 8) + 10, `ring ${p} is inside a building`);
  const w = worldOf(sets['fin-city']);
  for (let i = 1; i < C.length; i++) assert.ok(w.clear(C[i - 1], C[i], 'cam'), `leg ${i} is blocked`);
  for (const m of plan) for (const c of collidersOf(m)) assert.ok([...(c.min || c.cyl), ...(c.max || [])].every(Number.isFinite));
});

test('baked shade falls away from the sun and spares the plaza', () => {
  const b = bakeShade(cityPlan(), SUN, 512), k = (x, z) => Math.floor((z + b.ext) / (2 * b.ext) * b.n) * b.n + Math.floor((x + b.ext) / (2 * b.ext) * b.n), at = (x, z) => b.S[k(x, z)];
  assert.ok(at(14, 14) < 1);
  // the round tower at (58, -58) is 112 m tall; the sun is in the west
  assert.ok(at(85, -55) > 60); assert.ok(at(58, -58) < b.H[k(58, -58)]);
});

test('flight reaches the end even with no input', async () => {
  const ch = await loadChapter('flight'), g = new Game(makeEnv(), { headless: true, auto: true, quiet: true });
  await g.start(ch, 2); let t = 0;
  while (g.state === 'play' && g.realTime < 400) {
    g.auto = g.ui.activity?.kind !== 'fly'; if (!g.auto) t += 1 / 30;
    g.step(1 / 30); await flush();
  }
  assert.equal(g.state, 'done'); assert.ok(t < 150, `took ${t}s`);
});

test('tight frontal close-ups are loosened and wider shots are left alone', () => {
  const span = (o, f) => 2 * Math.tan(f * Math.PI / 360) * Math.hypot(o[0], o[2]);
  const a = S.loosen([0.05, 0, 0.9], [0, -0.05, 0], 30), b = S.loosen([-0.1, 0, 1.1], [0, -0.05, 0], 30);
  assert.ok(span(a.off, a.fov) > span([0.05, 0, 0.9], 30) * 1.1 && span(a.off, a.fov) <= T.closeMinSpanM);
  assert.ok(Math.atan2(a.off[0], a.off[2]) > T.closeMinAngleRad * 0.8 && b.off[0] < 0);
  assert.ok(span(a.off, a.fov) < span(b.off, b.fov));
  assert.deepEqual(S.loosen([0.4, -0.3, 3.5], [0, 0, 0], 36), { off: [0.4, -0.3, 3.5], look: [0, 0, 0], fov: 36 });
});

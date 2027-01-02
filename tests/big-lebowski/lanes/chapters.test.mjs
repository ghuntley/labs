import test from 'node:test';
import assert from 'node:assert/strict';
import { Director } from '../../../games/big-lebowski/js/core/director.js';
import { prepare, loadChapter, loadLayout } from '../../../games/big-lebowski/js/core/load.js';
import { chapterIndex } from '../../../games/big-lebowski/js/core/chapters.js';
import { pilot, playOut } from '../../../games/big-lebowski/js/core/pilot.js';
import { SFX } from '../../../games/big-lebowski/js/core/cues.js';
import { MOVES } from '../../../games/big-lebowski/js/core/moves.js';
import * as games from '../../../games/big-lebowski/js/acts/lanes/games.js';
import * as art from '../../../games/big-lebowski/js/acts/lanes/art.js';
import { Brawl, brawl } from '../../../games/big-lebowski/js/acts/lanes/brawl.js';
import { K } from '../../../games/big-lebowski/js/acts/lanes/tuning.js';
import { talk, part, bench, decide, onBone, travelled } from '../../../games/big-lebowski/js/acts/lanes/lib.js';

const B = K.brawl;
const L = { in: 1, h: 5, b: [-30, -30, 30, 30], c: [], f: [], a: { start: [0, 0, 0, 0], side: [2, 0, 0, 0] } };
const LINES = `
#a
walter [angry | lecturing at length]: This is a fairly long speech about rules and regulations and the sanctity of the foul line.
>dude [irritated | cutting in]: Walter.
+donny [innocent | over him]: What line?
#b
dude [calm | simply]: Sure.
`;
// A canvas context that accepts anything.
const ctx = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? () => ({ width: 10 }) : () => ({ addColorStop() {} })), set: (o, k, v) => ((o[k] = v), true) });

function scene(run, o = {}) {
  const ev = [];
  const g = new Director(prepare({ id: 't', n: 1, i: 0, title: 'T' }, { lines: LINES, scenes: [{ set: 'alley', cast: { walter: 'side', franz: ['side', 'idle'] }, run }] }), 0, L, { on: (e, x) => { ev.push([e, x]); if (e === 'sfx') assert.ok(SFX.includes(x.n), x.n); } }, o);
  g.ev = ev; return g.start();
}
function play(make, { input, limit = 200, opts } = {}) {
  let res; const g = scene(function* (g) { res = yield make(g); }, opts), c = ctx();
  let t = 0, n = 0;
  while (g.mode === 'play' && t < limit) {
    g.update(1 / 60, input ? input(g, t) : pilot(g, { pace: Infinity })); t += 1 / 60;
    if (g.hud.track?.draw && n++ % 20 === 0) g.hud.track.draw(c, 400, 44, {});
    if (g.hud.panel?.art) g.hud.panel.art(c, 480, 320, g.hud.panel.v);
    if (typeof g.cam === 'function') { const v = g.cam(1 / 60, g, null); assert.ok([...v.pos, ...v.at, v.fov].every(Number.isFinite)); }
    for (const id in g.cast) { const a = g.cast[id]; assert.ok(MOVES[a.anim], a.anim); if (a.over) assert.ok(MOVES[a.over], a.over); }
  }
  assert.equal(g.mode, 'end', 'game finished');
  return { res, g, t };
}
const rng = (s = 7) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

// ------------------------------------------------------------------ small games
const timed = {
  endure: g => games.endure(g, { say: 'a' }), along: g => games.along(g, { say: 'a' }), smother: g => games.smother(g, {}),
  poker: g => games.poker(g, { say: 'a' }), swirl: g => games.swirl(g, { say: 'a' }), breathe: g => games.breathe(g, { say: 'a' }),
  tug: g => games.tug(g, { left: 'L', right: 'R', draw: art.sheet }),
  stroll: g => games.stroll(g, { path: [[0, 0], [0, 6]], with: [['walter', 1, 0]], say: 'a' }),
};
for (const [name, make] of Object.entries(timed)) test(`${name} rewards play and forgives idling`, () => {
  const good = play(make), idle = play(make, { input: () => ({}) });
  assert.equal(good.res.misses, 0);
  assert.ok(good.res.q >= idle.res.q);
});
test('work, holdFor and gather finish', () => {
  assert.equal(play(g => games.work(g, { n: 6, art: art.zero })).res.hits, 1);
  assert.equal(play(g => games.holdFor(g, { sec: 1 })).res.hits, 1);
  const got = [];
  play(g => games.gather(g, { items: ['a', 'b', 'c'], onPick: (g, i) => got.push(i) }));
  assert.deepEqual(got, [0, 1, 2]);
  // mashing still gets through
  const got2 = [];
  play(g => games.gather(g, { items: ['a', 'b'], onPick: (g, i) => got2.push(i) }), { input: () => ({ press: true }) });
  assert.deepEqual(got2, [0, 1]);
});
test('smother: holding forever cramps the hands', () => {
  const r = play(g => games.smother(g, {}), { input: () => ({ held: true }) });
  assert.ok(r.res.misses > 0);
});
test('swirl answers a circling stick', () => {
  const r = play(g => games.swirl(g, { sec: 6 }), { input: (g, t) => ({ x: Math.cos(t * 8), y: Math.sin(t * 8) }) });
  assert.equal(r.res.perfect, 1);
});
test('tug goes the way it is pushed', () => {
  assert.equal(play(g => games.tug(g, { left: 'L', right: 'R' }), { input: () => ({ x: 1 }) }).res.side, 1);
  assert.equal(play(g => games.tug(g, { left: 'L', right: 'R' }), { input: () => ({ x: -1 }) }).res.side, -1);
});

// ------------------------------------------------------------------ staging helpers
test('talk runs each step on its line and keeps interruptions', () => {
  const seen = [];
  const { g } = play(g => talk(g, 'a', { 0: () => seen.push(0), 1: () => seen.push(1), 2: () => seen.push(2), end: () => seen.push(3) }));
  assert.deepEqual(seen, [0, 1, 2, 3]);
  assert.ok(g.ev.some(([e, x]) => e === 'judge' && /Cut in/.test(x.label)));
  assert.equal(part(g, 'a', 1).filter(e => e.k === 'say').length, 2);
});
test('decide remembers its answer across a resume', () => {
  let out;
  const run = function* (g) { out = yield decide(g, ['b'], function* () { return 1; }); g.mark('m'); yield 0.1; };
  const { g } = play(run);
  out = -1;
  const r = scene(function* (g) { out = yield decide(g, ['b'], function* () { return 0; }); g.mark('m'); }, { until: 0, picks: g.picks });
  assert.equal(out, 1); assert.ok(r);
});
test('bench seats sit on the horseshoe', () => {
  const [x, z] = bench(0); assert.ok(Math.abs(x - 0.85) < 1e-6 && Math.abs(z - 8.82) < 0.01);
});
test('insert cameras work without a figure', () => {
  const g = scene(function* () { yield 5; });
  for (const bone of ['head', 'hands', 'handR']) { const v = onBone('walter', bone, [0.5, 0, 1], 0.6)(1 / 60, g, null); assert.ok([...v.pos, ...v.at, v.fov].every(Number.isFinite)); }
  assert.equal(travelled(0), 0); assert.ok(travelled(1) > 1 && travelled(1) < 2); assert.equal(travelled(9), 2.6);
});
test('every document paints', () => {
  for (const k in art) for (const v of [0, 0.5, 1]) art[k](ctx(), 480, 320, v, { moved: true, day: 'SAT' });
});

// ------------------------------------------------------------------ the brawl
const fight = (pol, o = {}) => { const S = new Brawl({ rand: rng(), ...o }); const ev = []; while (!S.over) { S.update(1 / 60, pol(S)); ev.push(...S.events.splice(0)); } return { S, ev }; };

test('brawl: a swing moves the bag at once and momentum carries on', () => {
  const S = new Brawl({ rand: rng() }); S.foe.wait = 99; S.foe.x = 4;
  S.update(1 / 30, { swing: true });
  assert.ok(S.bag.speed > 2, 'responds immediately');
  while (S.sw.drive) S.update(1 / 60, {});
  S.update(0.05, {});
  assert.ok(S.bag.speed > 2, 'keeps moving after the drive ends');
  for (let i = 0; i < 180; i++) S.update(1 / 60, {});
  assert.ok(S.bag.speed < 0.5, 'settles');
  assert.ok(Math.hypot(S.bag.x - S.me.x, S.bag.y - B.pivotM, S.bag.z - S.me.z) <= B.armM + 0.01);
});
test('brawl: chained swings are faster', () => {
  const S = new Brawl({ rand: rng() }); S.foe.wait = 99;
  const peak = () => { let m = 0; S.foe.x = S.me.x + 4; S.update(1 / 60, { swing: true }); for (let i = 0; i < 32; i++) { S.foe.x = S.me.x + 4; S.foe.z = S.me.z; S.update(1 / 60, {}); m = Math.max(m, S.bag.speed); } return m; };
  const a = peak(); peak(); const c = peak();
  assert.ok(c > a * 1.2, `${a} -> ${c}`);
});
test('brawl: every kick is telegraphed', () => {
  const { ev } = fight(() => ({}));
  let warned = false;
  for (const e of ev) { if (e.k === 'warn') warned = true; if (e.k === 'kick') { assert.ok(warned); warned = false; } }
  assert.ok(B.warnMinSec >= 0.5 && B.flyWarnSec >= B.warnSec);
  assert.ok(new Set(ev.filter(e => e.k === 'warn').map(e => e.kind)).size === 3);
});
test('brawl: dodging avoids the kick', () => {
  const S = new Brawl({ rand: rng() }); S.foe.wait = 0;
  while (S.foe.st !== 'warn' || S.foe.warn - S.foe.t > 0.1) S.update(1 / 60, {});
  S.update(1 / 60, { dodge: true });
  for (let i = 0; i < 60; i++) S.update(1 / 60, {});
  assert.equal(S.stats.hurt, 0); assert.equal(S.stats.dodges, 1); assert.ok(S.open);
});
test('brawl: skilled play beats mashing, and nobody gets stuck', () => {
  const good = fight(S => S.auto()).S, mash = fight(S => { const d = S.dist; return { mx: (S.foe.x - S.me.x) / d, mz: (S.foe.z - S.me.z) / d, swing: S.sw.t > 0.5 }; }).S, idle = fight(() => ({})).S;
  assert.equal(good.stats.hurt, 0);
  assert.ok(good.t > 12 && good.t < 50, `took ${good.t}`);
  assert.ok(mash.t > good.t);
  assert.ok(idle.t <= B.maxSec + 0.1);
  assert.ok(fight(S => S.auto(), { ease: 1.5, assist: true }).S.t < 60);
});
test('brawl: the same at any frame rate', () => {
  const run = dt => { const S = new Brawl({ rand: rng() }); for (let i = 0; i < Math.round(6 / dt); i++) S.update(dt, { mx: 0.5 }); return S.t; };
  assert.ok(Math.abs(run(1 / 30) - run(1 / 60)) < 0.05);
});
test('brawl: the fight drifts back side-on to the camera', () => {
  const S = new Brawl({ rand: rng(), axis: 0, me: { x: -1, z: 0 }, foe: { x: 1, z: 0 } }); S.foe.wait = 99;
  for (let i = 0; i < 600; i++) S.update(1 / 60, {});
  assert.ok(Math.abs(Math.sin(S.bearing())) < 0.75, `bearing ${S.bearing()}`);
});
test('brawl runs inside a scene', () => {
  const { res, g } = play(g => brawl(g, { foe: 'franz', at: [0, 0], lines: { start: 'b' } }));
  assert.ok(res.hits > 0); assert.equal(g.state.brawl, null);
});

// ------------------------------------------------------------------ pacing
for (const id of ['tied', 'over-the-line', 'quintana', 'shabbos', 'stranger', 'nihilists']) test(`${id}: paced for play`, async () => {
  const ch = await loadChapter(chapterIndex(id)); let total = 0;
  for (let si = 0; si < ch.scenes.length; si++) {
    const g = new Director(ch, si, await loadLayout(ch.scenes[si].set), {});
    let last = 0, worst = 0;
    playOut(g, { pace: Infinity, each(g) { if (g.game || g.free || g.ask || g.cueS || g.doc_) last = g.time; worst = Math.max(worst, g.time - last); } });
    assert.ok(worst < 90, `${ch.scenes[si].id}: ${worst.toFixed(0)} s without play`);
    total += g.time;
  }
  assert.ok(total > 170 && total < 400, `${total.toFixed(0)} s`);
});

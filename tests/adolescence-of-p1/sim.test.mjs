// Every challenge can be won, the story plays through, and the feel rules hold.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../../games/adolescence-of-p1/js/story/index.js';
import { Game } from '../../games/adolescence-of-p1/core/game.js';
import { KINDS, makeChallenge, controls } from '../../games/adolescence-of-p1/core/play.js';
import { IDLE } from '../../games/adolescence-of-p1/core/challenge.js';
import { T, FEEL } from '../../games/adolescence-of-p1/core/tuning.js';
import { LAYOUTS, free, moveBody, findPath } from '../../games/adolescence-of-p1/core/layouts.js';
import { winner } from '../../games/adolescence-of-p1/core/puzzles.js';

const DT = T.stepSec;
const run = (c, sec, inp = IDLE) => { for (let t = 0; t < sec - 1e-9; t += DT) c.step(DT, typeof inp === 'function' ? inp(c) : { ...IDLE, ...inp }); return c; };
const press = (c, o) => c.step(DT, { ...IDLE, ...o });
const types = c => c.events.splice(0).map(e => e.type);
const playOut = c => { for (let i = 0; i < 60 * 180 && c.state === 'play'; i++) { c.step(DT, c.bot()); c.events.length = 0; assert.ok(c.progress >= 0 && c.progress <= 1); } return c; };
const all = Object.entries(KINDS).flatMap(([k, K]) => Object.keys(K.levels).map(l => [k, l]));

test('every challenge can be won on several seeds and with assists', () => {
  for (const [k, l] of all) for (const o of [{}, { seed: 11 }, { assist: true }, { fails: 3 }]) {
    const c = playOut(makeChallenge(k, l, o));
    assert.equal(c.state, 'won', `${k}:${l} ${JSON.stringify(o)} ${c.why}`); assert.ok(!c.beaten && !c.caught, `${k}:${l}`);
    assert.ok(c.score > 0 && Number.isInteger(c.score), `${k}:${l}`);
    const h = c.hud(); assert.ok(Array.isArray(h.bars)); for (const b of h.bars) assert.ok(b.max > 0 && Number.isFinite(b.v));
    const ctl = controls(k, l); assert.ok(ctl.keys && ctl.touch);
  }
  assert.throws(() => makeChallenge('core', 'nope'));
});

test('doing nothing never wins, except where the story decides', () => {
  for (const [k, l] of all) {
    const c = run(makeChallenge(k, l), 90);
    if ((k === 'core' && c.L.doomed) || (k === 'brawl' && l !== 'wall')) assert.equal(c.state, 'won', `${k}:${l}`);
    else assert.notEqual(c.state, 'won', `${k}:${l}`);
    if (c.state === 'lost') assert.ok(c.why.length > 5);
  }
});

// Start a game at the first step that matches.
function at(f, o = {}) {
  for (const [ci, c] of CHAPTERS.entries()) for (const [si, s] of c.scenes.entries()) {
    const i = s.steps.findIndex(f);
    if (i >= 0) { const g = new Game(CHAPTERS, { chapter: ci, scene: si, at: { step: i }, ...o }); while (g.mode === 'say' || g.mode === 'cue') g.next(); g.events.length = 0; return g; }
  }
  throw new Error('no such step');
}

test('the autopilot plays the whole story from the first line to the last', () => {
  const g = new Game(CHAPTERS, { auto: true }); let ended = 0;
  for (let i = 0; i < CHAPTERS.length; i++) {
    assert.equal(g.ci, i);
    for (let t = 0; t < 900 && g.mode !== 'end'; t += 1 / 30) { g.update(1 / 30, { hold: 0.2 }); for (const e of g.events.splice(0)) if (e.type === 'chapterEnd') ended++; }
    assert.equal(g.mode, 'end', `stuck in ${g.sc.id} (${g.mode})`); g.advance();
  }
  assert.equal(ended, CHAPTERS.length); assert.equal(g.ci, CHAPTERS.length - 1);
});

test('skipping every objective still reaches the end', () => {
  const g = new Game(CHAPTERS, { quick: true });
  for (let i = 0; i < CHAPTERS.length; i++) {
    for (let n = 0; n < 500 && g.mode !== 'end'; n++) { if (g.mode === 'ask') g.choose(g.ask.opts.length - 1); else if (g.mode === 'say') g.skipTalk(); else g.skip(); }
    assert.equal(g.mode, 'end', g.sc.id); g.advance();
  }
});

test('dialogue waits for a press, or moves on after its voice', () => {
  const g = new Game(CHAPTERS); while (g.mode !== 'say') g.next();
  const l = g.line; g.update(0.05, { aP: true }); assert.equal(g.line, l, 'a stray press is ignored');
  for (let i = 0; i < 100; i++) g.update(0.2); assert.equal(g.line, l);
  g.voiceLen = () => 2; g.update(0.01); assert.notEqual(g.line, l);
  assert.equal(g.hold(l), 2 + T.voiceGapSec);
});

test('a lost challenge can be retried more gently or skipped', () => {
  const g = at(s => s.play === 'console');
  g.chal.lose('x'); for (let i = 0; i < 80; i++) g.update(DT); assert.equal(g.mode, 'failed');
  g.update(DT, { aP: true }); for (let i = 0; i < 30; i++) g.update(DT, { aP: true });
  assert.equal(g.mode, 'play'); assert.ok(g.chal.hard < 1);
  assert.equal(makeChallenge('console', 'shift', { fails: 50 }).hard, 1 - T.adaptMax);
  g.skip(); assert.ok(g.skipped); assert.equal(g.score, 0);
});

test('lines spoken over play are never dropped', () => {
  const g = at(s => s.play && s.during.length > 1), want = g.step.during;
  g.chal.win(); for (let i = 0; i < 100 && g.mode === 'play'; i++) g.update(DT);
  assert.equal(g.line, want[0]);
});

test('walking starts and stops promptly and respects walls', () => {
  const g = at(s => s.walk && !s.stealth), me = g.me;
  let yaw = 0; for (; yaw < 6.3; yaw += 0.2) if ([1, 2, 3].every(d => free(g.L, me.x + Math.sin(yaw) * d, me.z + Math.cos(yaw) * d, 0.4))) break;
  const go = (sec, my) => { for (let t = 0; t < sec; t += DT) g.update(DT, { my, camYaw: yaw }); };
  go(T.accelSec + 0.03, 1); assert.ok(Math.abs(Math.hypot(me.vx, me.vz) - T.walkMps) < 0.01);
  go(T.stopSec + 0.03, 0); assert.equal(me.vx + me.vz, 0);
  for (const [name, L] of Object.entries(LAYOUTS)) {
    const m = Object.values(L.marks).find(q => free(L, q[0], q[1], 0.4)); if (!m) continue;
    for (let a = 0; a < 6; a++) { const p = { x: m[0], z: m[1] }; moveBody(L, p, Math.sin(a) * 80, Math.cos(a) * 80, T.bodyRadiusM); assert.ok(free(L, p.x, p.z, T.bodyRadiusM - 0.01), name); }
  }
});

test('every objective on foot can be reached', () => {
  for (const [ci, c] of CHAPTERS.entries()) for (const [si, s] of c.scenes.entries()) s.steps.forEach((q, i) => {
    if (!q.walk) return;
    const g = new Game(CHAPTERS, { chapter: ci, scene: si, at: { step: i }, quick: true }); while (g.mode !== 'walk') g.next();
    for (const it of g.walk.items) {
      const p = g.itemPos(it), path = findPath(g.L, g.me.x, g.me.z, p.x, p.z), me = { x: g.me.x, z: g.me.z };
      for (const [x, z] of path) for (let n = 0; n < 600 && Math.hypot(x - me.x, z - me.z) > 0.1; n++) { const d = Math.hypot(x - me.x, z - me.z), k = Math.min(d, 0.1) / d; moveBody(g.L, me, (x - me.x) * k, (z - me.z) * k, T.bodyRadiusM); }
      assert.ok(Math.hypot(p.x - me.x, p.z - me.z) < T.reachM, `${s.id}: ${it.at}`);
    }
  });
});

test('being seen sends you back to the start', () => {
  const g = at(s => s.stealth), W = g.walk, w = g.watchers[0];
  W.grace = 0; w.pause = 99; w.a.yaw = 0;
  let spot; for (let a = 0; a < 6.3 && !spot; a += 0.3) { w.a.yaw = a; const x = w.a.x + Math.sin(a) * 2, z = w.a.z + Math.cos(a) * 2; if (free(g.L, x, z) && g.sees(w, x, z)) spot = [x, z]; }
  [g.me.x, g.me.z] = spot; const seen = [];
  for (let i = 0; i < 60 * 3; i++) { if (!seen.includes('caught')) [g.me.x, g.me.z] = spot; g.update(DT); seen.push(...types(g)); }
  assert.deepEqual(seen.filter(t => t === 'noticed' || t === 'caught'), ['noticed', 'caught']);
  assert.equal(g.me.x, W.from[0]); assert.equal(W.tries, 1);
});

test('the spark: burst, buffer, mercy and a last sliver', () => {
  const c = makeChallenge('core', 'crysto'); c.sweeps = [];
  run(c, T.sparkAccelSec + 0.03, { mx: 1 }); assert.ok(Math.abs(c.p.vx - T.sparkMps) < 0.01);
  press(c, { bP: true }); assert.deepEqual(types(c).filter(t => t === 'burst'), ['burst']);
  c.hurt('x', 0, 0); assert.equal(c.hp, c.maxHp, 'bursting is safe');
  c.cool = 0.1; press(c, { bP: true }); run(c, 0.12); assert.ok(types(c).includes('burst'), 'an early press is kept');
  c.cool = 0.4; press(c, { bP: true }); run(c, 0.5); assert.ok(!types(c).includes('burst'), 'a very early press is dropped');
  run(c, 1); c.hurt('x', 0, 0); c.hurt('x', 0, 0); assert.equal(c.hp, c.maxHp - 1); assert.ok(c.stop > 0);
  const t = c.t; press(c, { bP: true }); assert.equal(c.t, t, 'hit stop'); run(c, 0.12); assert.ok(types(c).includes('burst'));
  let n = 0; while (c.state === 'play') { c.mercy = c.safe = 0; c.hurt('x', 0, 0); n++; }
  assert.equal(n, c.maxHp, 'one extra hit is forgiven'); assert.equal(c.state, 'lost');
  const calm = makeChallenge('core', 'birth'); for (let i = 0; i < 20; i++) { calm.mercy = 0; calm.hurt('x', 0, 0); } assert.equal(calm.hp, 1);
});

test('the spark: cells drift in, sweeps hold off and watchers warn first', () => {
  const c = makeChallenge('core', 'crysto'), cell = c.cells.find(q => q.on);
  c.p.x = cell.x + 2; c.p.z = cell.z; run(c, 0.5); assert.ok(!cell.on);
  const s = makeChallenge('core', 'rider'); run(s, 2, { mx: 0.2 }); assert.ok(s.sweeps.every(q => !q.live)); run(s, 1); assert.ok(s.sweeps.every(q => q.live));
  const w = makeChallenge('core', 'library'), f = w.watchers[0]; run(w, 2.1); w.p.x = f.x + 3; w.p.z = f.z;
  run(w, 0.1); assert.equal(f.st, 'wind'); run(w, T.watchWindSec - 0.2); assert.equal(f.st, 'wind'); run(w, 0.2); assert.equal(f.st, 'lunge');
});

test('scuffles: one attacker at a time, and a dodge opens a counter', () => {
  const c = makeChallenge('brawl', 'ibm');
  for (let i = 0; i < 400; i++) { c.step(DT); assert.ok(c.foes.filter(f => f.st === 'wind').length <= 1); }
  const b = makeChallenge('brawl', 'burke'), f = b.foes[0];
  while (!(f.st === 'wind' && f.stT > f.windT - 0.1)) b.step(DT);
  press(b, { bP: true }); run(b, 0.2); assert.ok(types(b).includes('evade')); assert.equal(b.hp, b.maxHp);
  run(b, 0.3); f.x = b.p.x + 1.2; f.z = b.p.z; press(b, { aP: true }); run(b, 0.1); assert.equal(f.hp, f.max - T.strikeDmg * 2);
});

test('tumblers forgive misses by widening the gate', () => {
  const c = run(makeChallenge('tumbler', 'zero'), 1), r = c.rings[0], w = r.win;
  r.a = r.gate + 2; press(c, { aP: true }); assert.equal(c.lives, c.max - 1); assert.ok(r.win > w);
  press(c, { aP: true }); assert.equal(c.lives, c.max - 1, 'a double press counts once');
  run(c, 0.5); r.a = r.gate; press(c, { aP: true }); assert.equal(c.i, 1);
});

test('a doomed tumbler keeps its verdict until the end', () => {
  const c = makeChallenge('tumbler', 'tricks'); c.i = 1; assert.equal(c.hud().note, 'LO');
  playOut(c); assert.ok(c.rejected); assert.equal(c.hud().note, 'Access denied');
  const m = makeChallenge('net', 'centers'); assert.equal(m.hud().bars[0].label, 'Exposure'); m.heat = 101; run(m, 0.1); assert.equal(m.why, m.L.say.lost);
});

test('traces always have a findable answer', () => {
  for (const l of Object.keys(KINDS.trace.levels)) for (let seed = 1; seed < 20; seed++) {
    const c = makeChallenge('trace', l, { seed });
    for (c.round = 0; c.round < c.L.rounds; c.round++) {
      c.deal();
      if (c.L.mode === 'odd') { const look = k => `${k.g}${k.rot}${k.mark}`, base = look(c.cards.find(k => !k.odd)); assert.equal(c.cards.filter(k => look(k) !== base).length, c.per); }
      if (c.L.mode === 'pair') assert.equal(new Set(c.cards.map(k => k.g + k.shape)).size, new Set(c.cards.map(k => k.shape)).size * (c.L.words ? 2 : 1));
    }
  }
  const c = makeChallenge('trace', 'billing'); for (const k of c.cards.filter(k => !k.odd).slice(0, T.traceLives)) c.pickCard(k.i);
  assert.equal(c.state, 'lost');
});

test('the map queues moves, defends purges and punishes greed', () => {
  const c = makeChallenge('net', 'spread'), [a, b] = c.options();
  c.choose(a.i); c.choose(b.i); assert.deepEqual(c.queue, [b.i]);
  run(c, T.netClaimSec * 2 + 0.2); assert.ok(a.own && b.own);
  a.purge = 2; c.choose(a.i); assert.equal(a.purge, 0);
  b.purge = 0.1; run(c, 0.2); assert.ok(!b.own);
  c.heat = 101; run(c, 0.1); assert.equal(c.state, 'lost');
});

test('the matchboxes learn', () => {
  assert.equal(winner([1, 1, 1, 0, 0, 0, 0, 0, 0]).w, 1); assert.equal(winner([1, 2, 1, 1, 2, 2, 2, 1, 1]).w, 3);
  let early = 0, late = 0;
  for (let seed = 1; seed <= 6; seed++) { const c = makeChallenge('beads', 'ttt', { seed }); const r = Array.from({ length: 600 }, () => c.trainOne()); early += r.slice(0, 100).filter(w => w === 1).length; late += r.slice(-100).filter(w => w === 1).length; }
  assert.ok(late < early * 0.8, `${early} -> ${late}`);
});

test('feel switches turn their patterns off', () => {
  const keep = { ...FEEL };
  try {
    for (const k in FEEL) FEEL[k] = false;
    const c = makeChallenge('core', 'crysto', { fails: 3 }); assert.equal(c.hard, 1);
    c.hurt('x', 0, 0); assert.equal(c.stop, 0);
    for (const [k, l] of [['core', 'library'], ['brawl', 'ibm'], ['tumbler', 'code']]) assert.equal(playOut(makeChallenge(k, l)).state, 'won');
  } finally { Object.assign(FEEL, keep); }
});

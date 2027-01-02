import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS } from '../../games/cryptonomicon/core/story.js';
import { createMission, isArena } from '../../games/cryptonomicon/core/games/index.js';
import { Arena, yard, walker, walk } from '../../games/cryptonomicon/core/games/arena.js';
import { CELL } from '../../games/cryptonomicon/core/games/tunnel.js';
import { Nav, collide, free } from '../../games/cryptonomicon/core/nav.js';
import { T } from '../../games/cryptonomicon/core/tuning.js';
import * as C from '../../games/cryptonomicon/core/crypto.js';
import { rng } from '../../games/cryptonomicon/core/util.js';

const find = (mode, kind, arg) => { const d = MISSIONS.find(m => m.mode === mode && m.kind === kind && (!arg || m.arg === arg)); assert.ok(d, `${mode}:${kind}:${arg}`); return d; };
const make = (mode, kind, arg, o) => createMission(find(mode, kind, arg), o);
const run = (m, secs = 400, input) => { for (let i = 0; i < secs * 60 && !m.over; i++) { m.update(T.stepS, input ? input(m) : m.auto(T.stepS)); m.events.length = 0; } return m; };
const name = d => `${d.ch} ${d.mode}:${d.kind}:${d.arg}`;

test('ciphers match their published test vectors', () => {
  assert.equal(C.enigma('AAAAA', [0, 0, 0]), 'BDZGO');
  assert.equal(C.enigma(C.enigma('WETTERBERICHT', [3, 4, 21]), [3, 4, 21]), 'WETTERBERICHT');
  assert.equal(C.solStream(C.freshDeck(), 10), 'DWJXHYRFDG');
  assert.equal(C.vigenere('ATTACKATDAWN', 'LEMON'), 'LXFOPVEFRNHR');
  assert.equal(C.vigenere('LXFOPVEFRNHR', 'LEMON', -1), 'ATTACKATDAWN');
  assert.equal(C.shift('XYZ', 3), 'ABC');
  for (const a of C.A) for (const k of 'AMZ') assert.equal(C.padSub(C.padAdd(a, k), k), a);
  const key = C.substKey(rng(4)); assert.ok([...key].every((c, i) => c !== C.A[i]));
  assert.equal(new Set(Object.values(C.MORSE)).size, 26); assert.equal(new Set(Object.values(C.BAUDOT)).size, 26);
  assert.equal(C.zetaDigits(2, 6), '164493');
});

test('every operation can be won, on both difficulties', () => {
  for (const d of MISSIONS) for (const o of [{}, { easy: true, attempt: 1 }, { attempt: 2 }]) {
    if (isArena(d) && o.attempt === 2) continue;
    const m = createMission(d, { ...o, autoGap: 0.05 });
    assert.ok(m.title && m.help, name(d));
    assert.ok(m.progress >= 0 && m.progress < 1, `${name(d)} starts at ${m.progress}`);
    run(m);
    assert.equal(m.status, 'won', `${name(d)} ${JSON.stringify(o)}: ${m.reason}`);
    assert.equal(m.progress, 1, name(d)); assert.ok(m.score >= 100 && m.stars >= 1 && m.stars <= 3, name(d));
  }
});

test('shortened courses used by the flow test can be won', () => {
  for (const d of MISSIONS.filter(d => d.mode === 'drive')) assert.equal(run(createMission(d, { short: true })).status, 'won', name(d));
});

test('hints move puzzles forward and cost points', () => {
  for (const d of MISSIONS) {
    const m = createMission(d); if (!m.solve) continue;
    assert.ok(m.hint(), name(d));
    for (let i = 0; i < 200 && !m.over; i++) { m.hint(); for (let k = 0; k < 30; k++) m.update(T.stepS, {}); m.events.length = 0; }
    run(m);
    assert.ok(m.over, name(d));
    if (m.status === 'won' && m.hints > 3) assert.ok(m.stars < 3, name(d));
  }
  const m = make('cipher', 'subst'); m.update(T.hintAfterS + 1, {}); assert.ok(m.wantsHint);
});

test('careless play loses', () => {
  let m = make('cipher', 'traffic'); while (!m.over) m.act('strike', false); assert.equal(m.status, 'lost'); assert.ok(m.reason);
  m = make('cipher', 'traffic'); while (!m.over) m.act('pass'); assert.equal(m.status, 'lost');
  m = make('haven', 'build', 'cash'); while (!m.over) m.act('issue', 50); assert.equal(m.status, 'lost');
  m = make('tunnel', 'survey'); m.act('tool', 'site'); m.act('tap', m.sites[(m.good1 + 1) % 3]); assert.equal(m.status, 'lost');
  m = make('tunnel', 'flood', 'escape'); while (!m.over) m.act('swim', 'go'); assert.equal(m.status, 'lost');
  m = run(createMission(MISSIONS.find(d => d.mode === 'task' && createMission(d).ui === 'rhythm')), 120, () => ({})); assert.equal(m.status, 'lost');
  m = run(make('field', 'plant', 'stage'), 120, () => ({})); assert.equal(m.status, 'lost');
  m = run(make('field', 'assault', 'ruins'), 300, () => ({})); assert.equal(m.status, 'lost');
  m = run(make('drive', 'plane', 'spotted'), 100, () => ({ mx: 1 })); assert.equal(m.status, 'lost');
  assert.equal(m.score, 0); assert.equal(m.stars, 0);
});

test('tunnelling charges for rock and punishes water', () => {
  const m = make('tunnel', 'dig', 'incline'), i = [...m.g.keys()].find(i => m.canDig(i) && m.g[i] !== CELL.WATER), b = m.budget, c = m.cost(i);
  assert.ok(m.act('tap', i)); assert.equal(m.budget, b - c); assert.equal(m.g[i], CELL.DUG);
  assert.ok(!m.act('tap', i));
});

test('paths go around walls', () => {
  const set = { bounds: { x0: -10, x1: 10, z0: -10, z1: 10 }, cols: [{ x: 0, z: 0, hw: 6, hd: 0.5, c: 1, s: 0 }], spawn: { x: 0, z: 5 } };
  const nav = new Nav(set), path = nav.path({ x: 0, z: 5 }, { x: 0, z: -5 });
  assert.ok(path.length > 1 && path.some(p => Math.abs(p.x) > 6));
  const p = collide(set, { x: 0, z: 0.4 }); assert.ok(free(set, p.x, p.z, 0.3));
});

// ---------------------------------------------------------------- feel
const fight = (o = {}, arg = 'raider') => { const m = new Arena(find('field', arg === 'brawl' ? 'brawl' : 'assault', arg), { set: yard(), ...o }); m.waveT = 1e9; m.allies = []; m.p.mercy = 0; return m; };

test('movement reaches speed and stops within its timing', () => {
  const set = yard(), p = walker(0, 20);
  for (let t = 0; t < T.accelS + 0.02; t += T.stepS) walk(set, p, 1, 0, T.runMps, T.stepS);
  assert.ok(Math.abs(p.vx - T.runMps) < 1e-6);
  for (let t = 0; t < T.stopS + 0.02; t += T.stepS) walk(set, p, 0, 0, T.runMps, T.stepS);
  assert.equal(p.vx, 0);
});

test('mercy frames, last stand and no one-hit deaths', () => {
  const m = fight();
  assert.ok(m.hurt(10, 'x')); assert.ok(!m.hurt(10, 'x')); assert.equal(m.p.hp, 90);
  run(m, T.mercyS + 0.05, () => ({})); assert.ok(m.hurt(500, 'x')); assert.equal(m.p.hp, 5);
  run(m, T.mercyS + 0.05, () => ({})); m.hurt(4, 'x'); assert.equal(m.p.hp, 5 - 4 * T.lastStandMul);
});

test('a roll avoids damage and an early press is buffered', () => {
  const m = fight(); m.update(T.stepS, { rollP: true }); assert.ok(m.p.roll > 0); assert.ok(!m.hurt(10, 'x'));
  while (m.p.rollCd > T.bufferS / 2) m.update(T.stepS, {});
  m.update(T.stepS, { rollP: true }); run(m, T.bufferS, () => ({})); assert.ok(m.p.roll > 0, 'buffered roll fired');
});

test('enemies wind up, take turns and miss their first shots', () => {
  const m = fight(); const foes = [0, 1, 2, 3, 4].map(i => { const f = m.spawnFoe({ x: -8 + i * 4, z: m.p.z - 12 }, 'rifle'); f.cd = 0; return f; });
  let wind = 0, first = 0;
  for (let i = 0; i < 60 * 6; i++) {
    m.update(T.stepS, {});
    assert.ok(foes.filter(f => f.st === 'wind').length <= T.attackTokens);
    for (const e of m.events.splice(0)) {
      if (e.type === 'wind' && !wind) wind = m.t;
      if (e.type === 'shot') { if (!first) first = m.t; if (foes.find(f => f.id === e.id).shots <= T.foeGraceShots) assert.ok(!e.hit); }
    }
  }
  assert.ok(first - wind >= T.foeWindupS - 0.05);
});

test('melee strikes pull toward a nearby opponent', () => {
  const m = fight({}, 'brawl'), f = m.spawnFoe({ x: m.p.x, z: m.p.z - 3 }); f.cd = 9;
  m.update(T.stepS, { fireP: true, aim: Math.PI }); assert.ok(f.hp < f.max); assert.ok(Math.hypot(f.x - m.p.x, f.z - m.p.z) < 2.5);
});

test('health returns after a pause and retries get gentler', () => {
  const m = fight(); m.hurt(40, 'x'); run(m, T.regenDelayS - 0.2, () => ({})); assert.equal(m.p.hp, 60);
  run(m, 2, () => ({})); assert.ok(m.p.hp > 60);
  assert.ok(fight({ attempt: 2 }).pressure < m.pressure); assert.ok(fight({ easy: true }).pressure < m.pressure);
});

test('a press too early is dropped and the dead cannot act', () => {
  const m = fight(); m.update(T.stepS, { rollP: true });
  while (m.p.roll > 0) m.update(T.stepS, {});
  m.update(T.stepS, { rollP: true }); run(m, T.rollCooldownS, () => ({})); assert.ok(m.p.roll <= 0);
  m.p.hp = 5; m.p.mercy = 0; m.hurt(50, 'x'); assert.equal(m.status, 'lost');
  const x = m.p.x; m.update(T.stepS, { mx: 1, rollP: true }); assert.equal(m.p.x, x);
});

test('rhythm hits count just inside the window and not outside it', () => {
  const d = MISSIONS.find(d => d.mode === 'task' && createMission(d).ui === 'rhythm');
  for (const [off, hit] of [[-0.01, 1], [0.01, 0]]) { const m = createMission(d), n = m.notes[0]; m.t = n.t - m.win_ - off; m.act('hit', n.lane); assert.equal(m.hits, hit); }
});

test('walking covers the same ground at 30, 60 and 144 fps', () => {
  const set = yard(); const go = hz => { const p = walker(-20, 22); for (let i = 0; i < hz * 2; i++) walk(set, p, 1, 0, T.runMps, 1 / hz); return p.x + 20; };
  assert.ok(Math.abs(go(30) - go(144)) < 0.15 && Math.abs(go(60) - go(144)) < 0.1);
});

test('cribs can be dragged along the whole message', () => {
  for (const d of MISSIONS) { const m = createMission(d); if (m.ui !== 'crib') continue;
    assert.equal(m.c1.length, m.c2.length, d.arg); assert.ok(m.want >= 0);
    for (let i = 0; i <= m.max; i++) { m.act('to', i); assert.match(m.frag, /^[A-Z]+$/); } }
});

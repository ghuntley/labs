import test from 'node:test';
import assert from 'node:assert/strict';
import { C, chapters, index } from './load.mjs';
import { T, F, DIFFICULTY } from '../../games/stormlight/core/tuning.js';
import { HEROES, HERO, ABILITIES, FOES, TALENTS } from '../../games/stormlight/core/data.js';
import * as R from '../../games/stormlight/core/rpg.js';
import { World, noInput } from '../../games/stormlight/core/sim.js';
import { makeLayout, ENV_IDS, inside } from '../../games/stormlight/core/layout.js';
import { Mission } from '../../games/stormlight/core/mission.js';
import { autoplay, fightInput } from '../../games/stormlight/core/bot.js';
import { Arena, LocalHub, pack } from '../../games/stormlight/core/arena.js';
import * as S from '../../games/stormlight/core/shared.js';
import { stormlight } from '../../services/realtime/stormlight.mjs';

const field = (hero = 'kaladin', o = {}) => {
  const L = makeLayout('plains', 1); L.solids = []; L.start = { x: 0, z: 0 };
  const w = new World(L, { seed: 3 }); w.setPlayer(R.derive(R.newSave(), C, hero, 0, o), { yaw: 0 }); return w;
};
const run = (w, sec, inp = noInput(), dt = 1 / 60) => { for (let t = 0; t < sec - 1e-9; t += dt) w.step(dt, inp); };
const press = (w, k, extra = {}) => w.step(1 / 60, { ...noInput(), ...extra, hit: { [k]: true } });
const dummy = (w, z = 1.8, o = {}) => w.foe('soldier', 0, z, { hold: true, hpMul: 20, ...o });

test('saves validate the same way on client and server', () => {
  const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
  const server = stormlight(exact, (n, a, b = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= a && n <= b).slots.auto[1];
  const d = R.newSave(); index.forEach((_, i) => R.setDone(d, i));
  for (const h of HEROES) { R.gainXp(d, C, h.id, 500, 1e6); R.autoSpend(d, C, h.id, 500); }
  assert.equal(R.countDone(d), index.length);
  assert.ok(JSON.stringify(d).length < 3000, 'fits the 3 KB save limit');
  for (const [v, ok] of [[R.newSave(), true], [d, true], [{ ...d, extra: 1 }, false], [{ ...d, spheres: -1 }, false], [{ ...d, done: '!!' }, false], [{ ...d, h: [] }, false], [null, false]]) {
    assert.equal(R.validSave(v), ok); assert.equal(server(v), ok);
  }
});

test('every arc has a path and every chapter belongs to one', () => {
  for (const h of HEROES) {
    assert.ok(C.arcs[h.id].length >= 15, h.id);
    for (const [id] of h.ideals) assert.ok(C.at[id] !== undefined, `${h.id} ${id}`);
    for (const kit of h.kits) for (const a of kit) assert.ok(ABILITIES[a], a);
  }
  for (const c of index) if (c.id !== 'ed-prologue') assert.ok(c.arcs.some(a => C.arcs[a].includes(C.at[c.id])), c.id);
});

test('progression: levels, points, talents, gear and oaths', () => {
  const d = R.newSave(), at = C.at['ob-010'];
  assert.ok(R.heroState(d, C, 'kaladin', at).level > R.heroState(d, C, 'kaladin', 0).level, 'jumping ahead grants experience');
  assert.equal(C.idealAt('kaladin', 0), 0); assert.equal(C.idealAt('kaladin', at), 3); assert.equal(C.idealAt('kaladin', 502), 4);
  const before = R.derive(d, C, 'kaladin', at), pts = R.heroState(d, C, 'kaladin', at).points;
  for (let i = 0; i < pts; i++) assert.ok(R.spend(d, C, 'kaladin', at, 0));
  assert.ok(!R.spend(d, C, 'kaladin', at, 0)); assert.ok(R.derive(d, C, 'kaladin', at).dmg > before.dmg);
  assert.ok(!R.learn(d, C, 'kaladin', at, 1)); assert.ok(R.learn(d, C, 'kaladin', at, 0)); assert.ok(R.learn(d, C, 'kaladin', at, 1));
  R.respec(d, 'kaladin'); assert.equal(R.heroState(d, C, 'kaladin', at).points, pts);
  const wi = index.findIndex(c => c.rw?.[1] === 'weapon');
  assert.ok(!R.equip(d, C, 'kaladin', wi)); R.setDone(d, wi); assert.ok(R.equip(d, C, 'kaladin', wi)); assert.ok(R.derive(d, C, 'kaladin', at).dmg > before.dmg);
  d.spheres = 100; assert.ok(R.temper(d, 'kaladin')); assert.ok(R.buyTonic(d)); d.spheres = 0; assert.ok(!R.buyTonic(d));
  assert.ok(R.gainXp(d, C, 'kaladin', at, 5000) > 0); assert.ok(R.validSave(d)); assert.equal(TALENTS.length, 9);
});

test('layouts keep a clear start and stay inside their bounds', () => {
  for (const e of ENV_IDS) for (let s = 0; s < 3; s++) { const L = makeLayout(e, s); assert.ok(inside(L, L.start.x, L.start.z)); assert.ok(L.solids.every(o => Math.hypot(o.x - L.start.x, o.z - L.start.z) > o.r + 1), e); assert.deepEqual(makeLayout(e, s).solids, L.solids); }
});

test('movement is frame-rate independent and stops quickly', () => {
  const go = hz => { const w = field(); run(w, 1, { ...noInput(), mz: 1 }, 1 / hz); return w; };
  const a = go(30), b = go(144); assert.ok(Math.abs(a.p.z - b.p.z) < 0.3); assert.ok(a.p.z > T.runSpeed * 0.85);
  run(b, 0.2); assert.equal(b.p.vz, 0);
});

test('light attacks land fast, chain, and buffer inside the window only', () => {
  const w = field(), f = dummy(w); press(w, 'light'); assert.equal(w.p.st, 'attack');
  run(w, T.lightWindupSec + 0.03); assert.ok(f.hp < f.maxHp);
  run(w, 0.1); press(w, 'light'); run(w, 0.2); assert.equal(w.p.combo, 2);
  const v = field(); dummy(v); press(v, 'heavy'); v.p.cancelAt = 5; v.p.dur = 5; press(v, 'light'); assert.ok(v.p.queued); run(v, T.bufferSec + 0.05); assert.equal(v.p.queued, null);
});

test('dodging grants invulnerability and has a cooldown', () => {
  const w = field(), f = dummy(w); press(w, 'dodge', { mx: 1 }); assert.equal(w.hurt(w.p, 20, f), 0); assert.ok(w.p.perfect); w.slow = 0;
  run(w, 0.4); assert.ok(w.p.x > 2); press(w, "dodge"); assert.ok(w.p.dodgeT <= 0, "still cooling down");
  run(w, 1); press(w, 'dodge'); assert.ok(w.p.dodgeT > 0);
});

test('a well-timed block parries; a held block only softens', () => {
  const hold = { ...noInput(), held: { block: true } };
  let w = field(), f = dummy(w); run(w, T.parrySec - 0.05, hold); assert.equal(w.hurt(w.p, 20, f), 0); assert.ok(f.stun > 0);
  w = field(); f = dummy(w); run(w, T.parrySec + 0.1, hold); const n = w.hurt(w.p, 20, f); assert.ok(n > 0 && n < 10);
});

test('mercy time, no one-hit kills, tonics', () => {
  const w = field(), f = dummy(w); w.hurt(w.p, 1e6, f); assert.ok(!w.p.dead && w.p.hp > 0); assert.equal(w.hurt(w.p, 10, f), 0);
  press(w, 'tonic'); assert.equal(w.p.tonics, 2); assert.ok(w.p.hp > w.p.maxHp * 0.4);
  w.p.hp = w.p.maxHp; run(w, 1.1); press(w, 'tonic'); assert.equal(w.p.tonics, 2); assert.ok(w.events.some(e => e.type === 'refuse'));
});

test('attack tokens limit simultaneous attackers and telegraphs are readable', () => {
  const w = field(); w.god = true; for (let i = 0; i < 6; i++) w.foe('soldier', Math.cos(i) * 3, Math.sin(i) * 3);
  let most = 0; for (let i = 0; i < 600; i++) { w.step(1 / 60); most = Math.max(most, w.tokens(false)); for (const a of w.foes) if (a.st === 'windup') assert.ok(a.windup >= T.telegraphMinSec); }
  assert.ok(most > 0 && most <= DIFFICULTY[1].tokens);
});

test('every ability can be cast and every foe can fight', () => {
  for (const [id, A] of Object.entries(ABILITIES)) {
    const w = field(); w.S.kit = [{ id, ...A }, ...w.S.kit.slice(1)]; w.p.hp = w.p.maxHp / 2; dummy(w, 2.5, { hold: false });
    assert.ok(w.cast(w.p, 0, 0, 1, 1), id); assert.ok(w.p.cds[0] > 0); assert.ok(!w.cast(w.p, 0, 0, 1, 1)); run(w, 8);
    assert.ok(Number.isFinite(w.p.x + w.p.hp + w.p.light), id);
  }
  for (const k of Object.keys(FOES)) { const w = field(); w.god = true; w.foe(k, 0, 10); run(w, 12); assert.ok(w.events.some(e => e.type === 'telegraph'), k); }
});

test('feel switches turn patterns off', () => {
  F.hitStop = false; const w = field(); dummy(w); press(w, 'light'); run(w, 0.12); assert.equal(w.stop, 0); F.hitStop = true;
});

test('missions: failure retries the same beat with gentler foes, skipping advances', () => {
  const ch = chapters['wok-067'], m = new Mission(ch, C, R.newSave(), { arc: 'all', from: 7 });
  while (m.ui) m.act('skip'); assert.equal(m.phase, 'play'); const hp = m.w.foes[0].maxHp;
  m.w.kill(m.w.p); m.step(1 / 60); assert.equal(m.phase, 'failed'); assert.ok(m.why);
  m.retry(); assert.equal(m.i, 7); assert.equal(m.phase, 'play'); assert.ok(m.w.foes[0].maxHp < hp); assert.equal(m.w.p.hp, m.w.p.maxHp);
  m.skip(); assert.equal(m.phase, 'done');
});

test('swearing an oath raises the Ideal mid-chapter', () => {
  const m = new Mission(chapters['wok-067'], C, R.newSave(), { arc: 'kaladin' }); while (m.beat.type !== 'oath') m.skip();
  assert.equal(m.w.S.ideal, 1); while (m.ui?.kind === 'lines') m.act('skip');
  m.act('hold', T.oathHoldSec / 2); assert.equal(m.ui.kind, 'hold'); m.act('hold', T.oathHoldSec); assert.equal(m.w.S.ideal, 2); assert.ok(m.w.S.kit.some(a => a.id === 'lash'));
});

test('debates reject weak answers and accept the sound one', () => {
  const m = new Mission(chapters['wok-006'], C, R.newSave(), { arc: 'all' }); m.interact({ kind: 'goal' }); while (m.ui?.kind === 'lines') m.act('skip');
  assert.equal(m.ui.kind, 'debate'); const bad = m.ui.options.findIndex(o => !o.good); m.act('pick', bad); assert.equal(m.ui.tried.length, 1); assert.ok(m.ui.reply);
  m.act('pick', m.ui.options.findIndex(o => o.good)); assert.equal(m.g.round, 1);
});

test('a sample of chapters across all books plays to the end', () => {
  for (let i = 0; i < index.length; i += 23) { const m = autoplay(new Mission(chapters[index[i].id], C, R.newSave(), { arc: 'all', quick: true }), { limit: 600 }); assert.equal(m.phase, 'done', `${m.ch.id} ${m.beat?.type}`); }
});

test('each kind of objective completes at full length', () => {
  const seen = new Set();
  for (const c of index) chapters[c.id].beats.forEach((b, i) => {
    const k = b.type + (b.skill || ''); if (seen.has(k) || ['boss', 'duel'].includes(b.type)) return; seen.add(k);
    const m = new Mission(chapters[c.id], C, R.newSave(), { arc: 'all', from: i }); m.w.god = true;
    autoplay(m, { limit: 240, onStep: m => { if (m.i > i) m.phase = 'done'; } }); assert.ok(m.i > i, `${c.id} ${k}`);
  });
  assert.ok(seen.size > 25);
});

test('shared world: unity, aid limits, arena waves and validation', () => {
  const h = new LocalHub(); const p = pack({ x: 0, y: 0, z: 5, yaw: 7, hp: 50, maxHp: 100 });
  assert.ok(S.validState({ p, h: 3, z: S.zoneOf(639, 19), n: 6, q: Array(6).fill([3, 99999, 400]) }));
  assert.ok(JSON.stringify({ p: [-3000, -500, -3000, -314, 255, 100, 255], h: 12, z: 20000, n: 9999999, q: Array(6).fill([3, 99999, 400]) }).length <= 256);
  assert.ok(!S.validState({ p, h: 3, z: 1, n: 1, q: [[9, 0, 0]] })); assert.ok(!S.validState({ p, h: 3, z: 1, n: 1, q: [] }, { n: 2 }));
  h.op(S.OP.AID); h.op(S.OP.AID); h.step(0.1, p, 50); assert.equal(h.w.log.length, 1);
  for (let i = 0; i < 40; i++) h.op(S.OP.KILL); h.step(0.1, p, 50); assert.equal(h.w.surges, 1); assert.ok(h.w.surge > h.now);
  for (let i = 0; i < 400; i++) h.step(0.1, p, 50); assert.equal(h.w.surge, 0);
  for (let i = 0; i < 80; i++) h.step(0.1, p, S.NET.arena); assert.ok(h.w.arena.foes.length > 0);
  const f = h.w.arena.foes[0]; h.op(S.OP.HIT, f[0], 400); h.step(0.1, p, S.NET.arena); assert.ok(!h.w.arena.foes.includes(f)); assert.ok(h.w.arena.score[0][1] > 0);
  h.step(0.2, p, 50); assert.equal(h.w.arena.on, 0);
});

test('the Oathgate can be held for several waves and eventually falls', () => {
  const a = new Arena(C, R.newSave(), 'kaladin'), mem = {}; let over = null;
  for (let i = 0; i < 30 * 900 && !over; i++) { a.step(1 / 30, a.wave < 3 ? fightInput(a.w, noInput(), mem) : noInput()); over = a.events.find(e => e.type === 'arenaOver'); a.events.length = 0; }
  assert.ok(over && over.wave >= 3 && over.score > 0);
  assert.ok(HERO[a.hero]);
});

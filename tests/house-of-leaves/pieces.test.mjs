import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, noInput } from '../../games/house-of-leaves/js/sim.js';
import { Pilot } from '../../games/house-of-leaves/js/pilot.js';
import { T, BOSSES } from '../../games/house-of-leaves/js/tuning.js';
import * as D from '../../games/house-of-leaves/js/story/dsl.js';
import * as P from '../../games/house-of-leaves/js/pieces.js';
import * as Fight from '../../games/house-of-leaves/js/combat.js';
import { SCENES } from '../../games/house-of-leaves/js/story/index.js';
import { buildLevel, HUNG } from '../../games/house-of-leaves/js/maps.js';
import * as Save from '../../games/house-of-leaves/js/save.js';
import { pages } from '../../games/house-of-leaves/js/hud.js';

const DT = 1 / 60;
const yard = buildLevel(D.arena({ span: 40 }), 'yard');
const scene = (steps, o = {}) => ({ ...D.scene('yard', { who: 'navy', map: D.arena(), steps: [...steps, D.wait('Wait', 0, 999, { r: 0.01 })], mods: { noSupply: true }, ...o }), key: 'yard', id: 0, ch: 0, k: 0 });
const make = (steps, o, s) => { const g = new Sim(scene(steps, s), { level: yard, ...o }); g.events.length = 0; return g; };
const run = (g, sec, I = {}) => { const ev = []; for (let i = 0; i < Math.round(sec / DT); i++) { g.update(DT, { ...noInput(), ...(typeof I === 'function' ? I(g) : I) }); ev.push(...g.events.splice(0)); } return ev; };
const press = (g, a, I = {}) => run(g, DT, { [a]: true, ...I });
const has = (ev, t) => ev.some(e => e.type === t);
const go = (g, q, dx = 0, dz = 0) => { g.place(q.x + dx, q.z + dz); g.events.length = 0; };
const C = [1, 0, 0];

test('a tape measures in feet and inches as it is walked out', () => {
  assert.equal(P.inches('32 ft 9¾ in'), 393.75); assert.equal(P.feet(393.75), '32 ft 9¾ in'); assert.equal(P.feet(120), '10 ft 0 in');
  const g = make([D.measure('Measure', [1, 0, 8], [1, 0, -8], '25 ft 0 in')]), s = g.step;
  go(g, s.obj); press(g, 'use'); assert.ok(s.on);
  go(g, s.obj, 0, -8); run(g, DT); assert.ok(s.k > 0.4 && s.k < 0.7, String(s.k));
  go(g, s.pos); assert.ok(has(run(g, DT), 'measured')); assert.equal(s.state, 'done');
});

test('work in rhythm rewards timing and never blocks', () => {
  const g = make([D.rhythm('Haul', C, 'crank', 9)]), s = g.step;
  go(g, s.obj, 1); press(g, 'use'); assert.ok(s.on && g.p.work === 'crank');
  const at = off => { s.clock = P.period(s) * 2 + off; s.hitBeat = -1; s.missAt = undefined; g.events.length = 0; P.use(g, s.obj); return g.events.find(e => e.type === 'beat').grade; };
  assert.equal(at(0), 'perfect'); assert.equal(at(T.beatPerfectMs / 1000 + 0.02), 'good'); assert.equal(at(-(T.beatGoodMs / 1000 - 0.02)), 'good');
  assert.equal(at(T.beatGoodMs / 1000 + 0.05), 'miss');
  const got = s.got; P.use(g, s.obj); assert.equal(s.got, got, 'mashing earns nothing');
  run(g, DT); run(g, 0.1, { mx: 1 }); assert.ok(!s.on && g.p.st === 'move', 'walking away lets go');
  // missing every beat still finishes
  const h = make([D.rhythm('Haul', C, 'crank', 2)]), t = h.step; go(h, t.obj, 1); press(h, 'use');
  for (let i = 0; i < 20 && t.state !== 'done'; i++) { t.clock = P.period(t) * (i + 1.5); t.missAt = undefined; P.use(h, t.obj); }
  assert.equal(t.state, 'done');
  const a = make([D.rhythm('Haul', C, 'crank', 2)], { autoBeat: true }); go(a, a.step.obj, 1); press(a, 'use'); run(a, 4); assert.equal(a.steps[0].state, 'done');
});

test('a guide waits for you and talks along the way', () => {
  const g = make([D.lead('Follow', 'lude', [[1, 0, 15], [1, 0, -15]], { mid: ['Lude: One.', 'Lude: Two.'] })]), s = g.step;
  go(g, s.npc, 0, 2); run(g, 1); assert.ok(s.said >= 1);
  go(g, s.npc, 15, 15); run(g, 1); const z = s.npc.z; run(g, 1); assert.ok(Math.abs(s.npc.z - z) < 0.5, 'waits');
  const pilot = new Pilot({ skip: true }); run(g, 20, q => pilot.input(q, DT)); assert.equal(s.state, 'done');
});

test('carrying fills your hands', () => {
  const g = make([D.carry('Carry', 'wax', [1, 0, 5], [1, 0, -10])]), s = g.step;
  go(g, s.npc, 1); run(g, DT); assert.equal(g.p.carry, s); assert.ok(s.npc.carried);
  press(g, 'strike'); press(g, 'dodge'); assert.equal(g.p.st, 'move');
  run(g, 0.5, { mz: -1 }); assert.ok(Math.abs(g.p.speed - T.carryMps) < 0.2); assert.equal(s.npc.z, g.p.z);
  go(g, s.pos); run(g, DT); assert.equal(s.state, 'done'); assert.ok(!g.p.carry && !s.npc.carried);
  const h = make([D.carry('Carry', null, [1, 0, 5], [1, 0, -10], { load: 'cardboard' })]); go(h, h.step.obj); press(h, 'use'); assert.ok(h.p.carry);
});

test('the kitchen window breaks in its frame and Daisy ends up outside', () => {
  const sc = SCENES.find(s => s.key === 'XIII.4'), g = new Sim(sc, { god: true }), o = g.steps[1].objs[0], daisy = g.steps[0].npc;
  assert.ok(o.glazed && !g.L.pruned && !g.L.reach(o.glazed.x, o.glazed.z));
  g.remoteStep(0); go(g, o); g.trigger('strike', () => true); assert.ok(!o.done && o.hp === 1);
  g.trigger('strike', () => true); assert.ok(o.done); assert.ok(!g.L.roomAt(daisy.x, daisy.z).out);
  g.remoteStep(2); assert.ok(g.L.roomAt(daisy.x, daisy.z).out);
  const h = new Sim(sc, { resume: g.snapshot() }), d2 = h.npcs.find(n => n.who === 'daisy'); assert.ok(h.L.roomAt(d2.x, d2.z).out);
});

test('a photograph needs a steady moment', () => {
  const g = make([D.frame('Shoot', null, [[C, 'Click.', null, { subject: [0, 2, -5] }]])]), o = g.step.objs[0];
  go(g, o, 0, 6); run(g, DT, { mz: -1 }); press(g, 'use', { mz: -1 }); assert.ok(g.framing);
  run(g, 0.3, { mz: -1 }); assert.ok(g.framing, 'a held direction does not cancel');
  run(g, DT); run(g, DT, { mx: 1 }); assert.ok(!g.framing && !o.done);
  run(g, 0.2); press(g, 'flash'); assert.ok(g.framing);
  assert.ok(!has(run(g, T.frameSec - 0.1), 'photo')); assert.ok(has(run(g, 0.2), 'photo')); assert.ok(o.done);
});

test('hidden things call out and can be revealed', () => {
  const g = make([D.seek('Find', 'keys', [C])]), o = g.step.objs[0];
  go(g, o, 0, 14); assert.ok(o.hidden); assert.ok(has(run(g, 2), 'seekPulse'));
  press(g, 'call'); run(g, 0.2); assert.ok(o.seen > g.t);
  const h = make([D.seek('Find', 'keys', [C])]); h.step.t = T.seekGiveUpSec; run(h, 0.1); assert.ok(h.step.objs[0].seen > h.t);
});

test('being seen sends you back, but never for ever', () => {
  const g = make([D.sneak('Slip past', [1, 0, -15])]); const s = g.step, f = s.watch; assert.ok(f);
  for (let i = 1; i <= 3; i++) {
    s.grace = 0; f.rest = 99; g.place(f.x, f.z + 1.5); f.yaw = Math.atan2(g.p.x - f.x, g.p.z - f.z);
    assert.ok(has(run(g, 1.5), 'caught'), 'caught ' + i);
  }
  assert.equal(s.watch, null); assert.ok(g.p.hp > 0);
});

test('a staged conversation holds the scene until it has been heard', () => {
  const g = make([D.beat('Talk', C, ['Karen: Stay.', 'Navidson: I will.'])]);
  go(g, g.step.pos); run(g, 0.1); assert.ok(g.staged); assert.ok(g.npcs.some(n => n.who === 'karen'));
  const z = g.p.z; run(g, 0.3, { mz: 1 }); assert.equal(g.p.z, z);
  press(g, 'use'); run(g, 0.1); press(g, 'use'); run(g, 1); assert.ok(!g.staged); assert.equal(g.steps[0].state, 'done');
});

test('a perfect dodge opens a counter, and a dodge leads into a lunge', () => {
  const g = make([]), a = yard.path[1]; go(g, a); g.p.yaw = 0;
  const f = g.spawn('shade', a.x, a.z + 2, { id: 1 }); f.st = 'move'; f.cd = 99; f.hp = f.maxHp = 999;
  g.p.hp = 50; press(g, 'dodge', { mx: 1 }); g.hurt(10, f); run(g, 1.2);
  assert.ok(g.p.riposte > 0); press(g, 'strike'); assert.equal(g.p.act, 4);
  const ev = run(g, 0.3); assert.ok(ev.some(e => e.type === 'hit' && e.riposte)); assert.ok(g.p.hp >= 50 + T.riposteHeal);
  run(g, 1.5); press(g, 'dodge', { mx: -1 }); run(g, T.dodgeMs / 1000 + 0.05); press(g, 'strike'); assert.equal(g.p.act, 3);
});

test('each great foe has its own attacks, all avoidable', () => {
  const kinds = new Set(SCENES.flatMap(s => s.steps.filter(t => t.bossName).map(t => t.kind || 'minotaur')));
  assert.ok(kinds.size >= 5);
  for (const k in BOSSES) {
    const B = Fight.bossDef(k);
    for (const mode of new Set([...B.near, ...B.far, ...(B.later || [])])) {
      const g = make([], { god: true }), a = yard.path[1]; go(g, a);
      const f = g.spawn('boss', a.x, a.z + 5, { id: 1, kind: k }); f.mode = mode; f.wind = 1; f.yaw = Math.PI; g.setSt(f, 'wind'); g.aimTele(f);
      assert.ok(has(run(g, 1.2), 'foeAct'), `${k} ${mode}`); run(g, 2.5);
    }
  }
  // a rolling wave is passed through with a dodge
  for (const dodge of [false, true]) {
    const g = make([]), a = yard.path[1]; go(g, a);
    g.waves.push({ x: a.x, z: a.z + 4, y: 0, r: 2, max: 16, v: 9, dmg: 10, src: { x: a.x, z: a.z + 4 } });
    if (dodge) { run(g, 0.1); press(g, 'dodge', { mz: 1 }); }
    run(g, 0.6); assert.equal(g.p.hp < 100, !dodge);
  }
});

test('great foes last, give relief, and start afresh after a fall', () => {
  // gifts still help: foes take on only part of the strength
  assert.equal(Fight.giftScale({}, true), 1); assert.equal(Fight.giftScale({ grit: 5 }, true), 1);
  const k = Fight.giftScale({ edge: 5 }, true); assert.ok(k > 1 && k < 2 && Fight.giftScale({ edge: 5 }, false) < k);
  const g = make([D.boss('Face it', C, 'It', { kind: 'minotaur' })]); go(g, g.step.pos);
  g.wave(g.step); const f = g.bossFoe; f.st = 'move'; f.cd = 99;
  g.damage(f, f.maxHp * 0.6); assert.ok(has(run(g, 0.2), 'phase'));
  assert.equal(g.drops.filter(d => d.relief).length, 2); assert.ok(g.foes.some(m => m.minion));
  f.cd = 0; run(g, 1); assert.ok(BOSSES.minotaur.later.includes(f.mode), f.mode);
  g.p.inv = 0; g.hurt(999, null); run(g, T.soloDownSec + 0.1);
  assert.ok(!g.foes.some(m => m.minion) && !g.drops.some(d => d.relief));
  // long enough to show its moves
  for (const s of SCENES) {
    const i = s.steps.findIndex(t => t.bossName); if (i < 0) continue;
    const h = new Sim(s, { god: true, quick: true }), A = new Pilot({ skip: true, gap: 0.2 });
    if (i) h.remoteStep(i - 1);
    h.place(h.step.pos.x, h.step.pos.z + 3);
    let t = 0, acts = 0;
    while (h.si === i && t < 120) { h.update(1 / 30, A.input(h, 1 / 30)); t += 1 / 30; for (const e of h.events.splice(0)) if (e.type === 'foeAct' && e.f.D.boss) acts++; }
    assert.ok(h.si !== i && acts >= 4, `${s.key}: ${acts} attacks in ${t.toFixed(0)}s`);
  }
});

test('pictures hang on walls, work is done against them, and every photograph has a subject', () => {
  for (const s of SCENES) {
    if (!s.steps.some(t => t.frame || t.wall || HUNG.has(t.prop)) && !s.map.props?.some(p => HUNG.has(p[0]))) continue;
    const g = new Sim(s, { quick: true, god: true }), L = g.L;
    for (const p of L.props) if (p.placed && HUNG.has(p.name)) assert.ok(p.wallMounted || p.stand, `${s.key} ${p.name} floats`);
    for (const t of g.steps) {
      if (t.wall) { assert.ok(t.obj.on, `${s.key}: ${t.text} has no wall`); assert.ok(L.reach(t.obj.x, t.obj.z) && L.findPath(L.start.x, L.start.z, t.obj.x, t.obj.z), s.key); }
      if (t.frame) for (const o of t.objs) {
        const S = P.subjectOf(g, o);
        assert.ok(o.subject || S.who || S.q || o.prop, `${s.key}: ${t.text} frames nothing`);
        if (String(o.subject).startsWith('@')) assert.equal(S.who?.length, o.subject.split(' ').length, s.key);
        g.place(o.x, o.z); g.useObj(o); const e = g.framing.eye;
        if (e && !S.shaft) assert.ok(L.at(e.x, e.z) >= 0 && Math.hypot(e.x - S.x, e.z - S.z) > 1, `${s.key}: ${t.text}`);
        g.framing = null; g.setSt(g.p, 'move');
      }
    }
  }
});

test('the floor gives fair warning before it gives way', () => {
  const g = make([D.go('Run', [1, 0, -18], { hazard: 1 })]); go(g, yard.path[1]);
  assert.ok(has(run(g, 2.1), 'hazard')); assert.equal(g.p.hp, 100);
  run(g, T.hazardWarnSec + 0.1); assert.equal(g.p.hp, 100 - T.hazardDmg);
});

test('your place inside a scene survives leaving', () => {
  const d = Save.withPlace(Save.blankSave(), 3, 1, { si: 2, mask: 5, x: 12.3, z: 45.6, hp: 70, flares: 3 }, { from: 0, score: 900, kills: 4, deaths: 1, time: 80, assisted: true });
  assert.ok(Save.validSave(d)); assert.ok(Save.started(d));
  const pl = Save.placeOf(d); assert.deepEqual(pl.snap, { si: 2, mask: 5, x: 12.3, z: 45.6, hp: 70, flares: 3 }); assert.equal(pl.run.score, 900); assert.ok(pl.run.assisted && pl.run.from === 0);
  assert.equal(Save.placeOf(Save.finishChapter(d, 3, 10, true)), null);
  // resume every scene partway and finish it
  for (const s of SCENES) {
    const n = Math.floor(s.steps.length / 2); if (!n) continue;
    const g = new Sim(s, { quick: true, god: true }); g.remoteStep(n - 1);
    const q = g.target(); if (q) g.place(q.x + 3, q.z + 3);
    const snap = g.snapshot(), h = new Sim(s, { quick: true, god: true, resume: snap });
    assert.ok(h.si >= n, s.key); assert.equal(h.stats.score, 0, s.key);
    const pilot = new Pilot({ skip: true, gap: 0.05 }); let t = 0;
    while (!h.done && t < 300) { h.update(1 / 30, pilot.input(h, 1 / 30)); h.events.length = 0; t += 1 / 30; }
    assert.ok(h.done, `${s.key} resumed at ${n}: stuck on ${h.step?.text}`);
  }
});

test('the stair and the hall have no sudden drops', () => {
  for (const s of SCENES.filter(s => s.map.kind === 'spiral' || s.map.great)) {
    const L = buildLevel(s.map, s.key);
    for (let j = 0; j < L.h - 1; j++) for (let i = 0; i < L.w - 1; i++) {
      if (L.at(i, j) < 0) continue;
      for (const [a, b] of [[1, 0], [0, 1]]) if (L.at(i + a, j + b) >= 0) assert.ok(Math.abs(L.floor(i + 0.5, j + 0.5) - L.floor(i + a + 0.5, j + b + 0.5)) < 1.3, `${s.key} cliff at ${i},${j}`);
    }
    for (const p of L.path) assert.ok(L.findPath(L.start.x, L.start.z, p.x, p.z), s.key);
    for (const q of L.pits || []) { assert.ok(L.at(q.x, q.z) < 0); assert.ok(L.sight(q.x - q.r - 2, q.z, q.x + q.r + 2, q.z)); }
  }
});

test('long lines are broken into screens that fit the edge', () => {
  const t = 'The first sentence runs on for a while. The second one follows it, with a clause, and then another clause; finally a third sentence closes the thought.';
  const out = pages(t, 70); assert.ok(out.length >= 3); assert.ok(out.every(p => p.length <= 70)); assert.equal(out.join(' '), t);
  assert.deepEqual(pages('Short.', 70), ['Short.']);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { compile, outputs } from './compile.mjs';
import { T } from '../../games/eisenhorn/core/tuning.js';
import { Sim } from '../../games/eisenhorn/core/sim.js';
import { Ride } from '../../games/eisenhorn/core/ride.js';
import { Purge } from '../../games/eisenhorn/core/purge.js';
import { bot } from '../../games/eisenhorn/core/bot.js';
import { Probe, Deduce, Rite, GUARDS, RITE_KIND } from '../../games/eisenhorn/core/mind.js';
import { layoutKind } from '../../games/eisenhorn/core/layout.js';
import { flatten, isRide, context, seedHistory, scaleFor } from '../../games/eisenhorn/core/campaign.js';
import { fresh } from '../../games/eisenhorn/core/save.js';
import { Cues } from '../../games/eisenhorn/js/cues.js';
import { SFX } from '../../games/eisenhorn/js/synth.js';

const dt = T.stepSec;
const order = flatten(JSON.parse(outputs()['index.json']));
const beats = compile().flatMap(b => b.chapters).flatMap((c, idx) => c.beats.map((b, i) => ({ b, i, idx, id: `${c.id}.${i}` })));
const step = (s, sec, inp = {}) => { for (let i = 0; i < Math.round(sec / dt); i++) s.update(dt, inp); };
const has = (s, t) => s.events.some(e => e.type === t);

function arena(o = {}, beat = {}) {
  const s = new Sim({ type: 'fight', env: 'cathedral', mood: 'cold', goal: 'test', foes: [[['thug', 1]]], ...beat }, { seed: 't', ...o });
  s.L.obs = []; s.external = true; s.p.x = s.p.z = 0; s.p.yaw = Math.PI;
  s.dummy = (kind = 'brute', d = 1.8, x = 0) => s.spawn(kind, x, -d, { puppet: () => {}, hp: 1000, max: 1000 });
  return s;
}

test('every scene in the omnibus can be won by a scripted player', () => {
  const lost = [];
  for (const { b, i, idx, id } of beats) {
    if (layoutKind(b) === 'stage') continue;
    const save = fresh(); seedHistory(save, idx, order.length);
    const ctx = context(order, idx, i, save);
    const o = { seed: id, save, gifts: ctx.gifts, scale: scaleFor(idx, order.length), limp: ctx.limp };
    const s = isRide(b) ? new Ride(b, o) : new Sim(b, o);
    for (let n = 0; n < 60 * 200 && !s.done && !s.failed; n++) { s.update(dt, bot(s)); s.events.length = 0; }
    if (!s.done) lost.push(`${id} ${s.cause || 'timeout'}`);
    else assert.ok(s.score > 0 && Number.isFinite(s.p.x + s.p.z), id);
  }
  assert.deepEqual(lost, []);
});

test('movement reaches full speed and stops within the tuned times', () => {
  const s = arena();
  step(s, T.accelSec + 0.03, { mx: 1 }); assert.ok(Math.abs(s.p.speed - T.runSpeedMps) < 0.01);
  step(s, T.stopSec + 0.03); assert.equal(s.p.speed, 0);
});

test('strikes land after their lead, chain into a combo and pull toward a foe', () => {
  const s = arena(), f = s.dummy('thug', 3.5);
  s.press('strike'); assert.equal(s.p.st, 'strike');
  step(s, T.combo[0].leadMs / 1000 - 0.03); assert.equal(f.hp, 1000);
  step(s, 0.06); assert.ok(f.hp < 1000); assert.ok(s.p.z < -0.5, 'lunge closes the gap');
  // an early press is buffered
  s.press('strike'); assert.ok(s.buf);
  step(s, 0.3); assert.equal(s.p.act, 1);
  step(s, 1.2); s.press('strike'); assert.equal(s.p.act, 0, 'combo resets');
});

test('dodging grants invulnerability, perfect timing and a cooldown', () => {
  const s = arena(); s.p.will = 0;
  s.press('dodge'); assert.equal(s.hurt(20, null, 'x'), false);
  assert.ok(has(s, 'perfect')); assert.equal(s.p.will, T.perfectWill); assert.ok(s.slow > 0); s.slow = 0;
  step(s, 0.4); assert.equal(s.p.st, 'move'); assert.equal(s.tryAct('dodge'), false);
  step(s, T.dodgeCooldownMs / 1000); assert.ok(s.tryAct('dodge'));
});

test('a perfect dodge opens a riposte', () => {
  const blow = riposte => { const s = arena(), f = s.dummy('thug', 1.8); if (riposte) { s.press('dodge'); s.hurt(20, null, 'x'); s.slow = 0; step(s, 0.35); Object.assign(s.p, { x: 0, z: 0, yaw: Math.PI, vx: 0, vz: 0 }); } s.press('strike'); step(s, 0.2); return 1000 - f.hp; };
  assert.ok(Math.abs(blow(true) / blow(false) - T.ripostePow) < 0.01);
  const s = arena(); s.press('dodge'); s.hurt(20, null, 'x'); s.slow = 0; step(s, T.riposteMs / 1000 + 0.1); assert.equal(s.p.riposte, 0);
});

test('leaning on forbidden power fills Peril within a fight', () => {
  const s = arena({ save: { rad: 50, trust: 60, perks: {} } }); s.p.forbidCd = 0;
  for (let i = 0; i < 4 && !has(s, 'backlash'); i++) { s.press('forbid'); step(s, s.p.forbidCd + 0.4); }
  assert.ok(has(s, 'peril') && has(s, 'backlash'));
});

test('mercy frames, last stand and defeat', () => {
  const s = arena();
  assert.ok(s.hurt(15, null, 'x')); assert.ok(!s.hurt(15, null, 'x'));
  step(s, 0.6); s.hurt(5000, null, 'x'); assert.equal(s.p.hp, 1);
  step(s, 0.6); s.hurt(50, null, 'Brute'); step(s, 2);
  assert.ok(s.failed); assert.equal(s.cause, 'Brute');
});

test('the pistol empties and reloads; blades turn bolts aside', () => {
  const s = arena(), f = s.dummy('thug', 10);
  for (let i = 0; i < T.magSize; i++) { s.press('shoot'); step(s, T.shotCooldownMs / 1000 + 0.02); }
  assert.ok(has(s, 'reload')); assert.ok(f.hp < 1000 - T.magSize * 8);
  step(s, T.reloadMs / 1000); assert.equal(s.p.ammo, T.magSize);
  s.bolt(f, 0, 10); s.bolts[0].z = -2; s.press('strike'); step(s, 0.12);
  assert.ok(has(s, 'deflect'));
});

test('the Will stuns a crowd and the runestaff chains', () => {
  const s = arena({ gifts: { staff: true } });
  const a = s.dummy('thug', 5), far = s.dummy('thug', 14);
  s.press('will');
  assert.equal(a.st, 'stun'); assert.ok(far.hp < 1000); assert.ok(s.p.will < T.willMax);
  assert.equal(s.tryAct('will'), false);
  const n = arena({}, { mode: 'null' }); n.dummy(); assert.equal(n.tryAct('will'), false); assert.equal(n.tryAct('forbid'), false);
});

test('forbidden power heals, corrupts, summons and can backfire', () => {
  const s = arena({ gifts: { daemon: true } }); const f = s.dummy('thug', 4);
  s.p.hp = 50; s.p.forbidCd = 0; s.press('forbid'); step(s, 1);
  assert.ok(f.hp < 1000 && s.p.hp > 50 && s.radGain > 0); assert.ok(s.allies.some(a => a.summon));
  for (let i = 0; i < 6; i++) { s.p.forbidCd = 0; s.press('forbid'); step(s, 1); }
  assert.ok(s.radGain <= T.forbidRadCapPerBeat); assert.ok(has(s, 'backlash'));
});

test('a slain Titan holds the scene while it falls', () => {
  const { b, id } = beats.find(x => x.b.boss?.arch === 'titan');
  const s = new Sim(b, { seed: id }); s.god = true;
  s.wave = s.waves.length - 1; s.foes = []; s.spawnBoss();
  assert.ok(s.boss); s.kill(s.boss, 'forbid'); s.slow = s.stop = 0;
  step(s, T.titanFallMs / 1000 - 0.2); assert.ok(!s.done);
  step(s, 0.5); assert.ok(s.done);
});

test('foes telegraph and only a few attack at once', () => {
  const s = arena(); s.god = true;
  for (let i = 0; i < 10; i++) s.spawn(i % 2 ? 'thug' : 'gunman', Math.sin(i) * 6, Math.cos(i) * 6);
  let winds = 0;
  for (let i = 0; i < 600; i++) {
    s.update(dt, {});
    assert.ok(s.tokens.m <= T.meleeTokens && s.tokens.r <= T.rangedTokens);
    for (const e of s.events.splice(0)) if (e.type === 'wind') { winds++; assert.ok(e.f.windT >= T.foeWindMinMs * 0.8 / 1000); }
  }
  assert.ok(winds > 3);
});

test('investigation: hidden evidence needs sight', () => {
  const s = new Sim({ type: 'search', env: 'study', mood: 'cold', goal: 'g', clues: [{ t: 'a', d: 'b' }, { t: 'c', d: 'd', h: 1 }] });
  const [a, h] = s.clues;
  Object.assign(s.p, { x: h.x, z: h.z }); assert.ok(!h.seen);
  s.press('will'); assert.ok(h.seen); step(s, 0.5); s.press('use'); assert.ok(h.got);
  Object.assign(s.p, { x: a.x, z: a.z }); step(s, 0.7); s.press('use'); step(s, 0.1);
  assert.ok(s.done); assert.equal(s.score, T.clueScore + T.hiddenScore + T.beatScore);
});

test('resuming restores evidence and settles finished scenes', () => {
  const beat = { type: 'search', env: 'study', mood: 'cold', goal: 'g', clues: [{ t: 'a', d: 'b' }, { t: 'c', d: 'd', h: 1 }, { t: 'e', d: 'f' }] };
  const s = new Sim(beat); s.holdSearch = true;
  Object.assign(s.p, { x: s.clues[2].x, z: s.clues[2].z }); s.press('use'); assert.equal(s.clueMask, 4);
  const r = new Sim(beat); r.holdSearch = true; r.restoreClues(s.clueMask);
  assert.deepEqual([r.clueMask, r.found, r.score, r.done, r.cluesLeft], [4, 1, s.score, false, 1]);
  const all = new Sim(beat); all.holdSearch = true; all.restoreClues(7); assert.ok(all.done);
  assert.equal(all.score, 2 * T.clueScore + T.hiddenScore + T.beatScore);
  for (const { b, i, idx, id } of beats) {
    if (isRide(b)) continue;
    const f = new Sim(b, { seed: id, gifts: context(order, idx, i, fresh()).gifts });
    if (f.kind === 'stage') continue;
    f.settle(); step(f, 1);
    assert.ok(f.done && !f.failed && !f.foes.length && f.clues.every(c => c.got), id);
    assert.ok(Number.isFinite(f.p.x) && Number.isFinite(f.p.z), id);
  }
});

test('stealth: being seen raises the alarm; a blow from behind is silent', () => {
  const mk = () => { const s = new Sim({ type: 'sneak', env: 'manor', mood: 'night', goal: 'g', foes: [[['soldier', 2]]] }); s.L.obs = []; const f = s.foes[0]; s.foes = [f]; Object.assign(f, { x: 0, z: 0, yaw: 0, wait: 99 }); return [s, f]; };
  let [s, f] = mk(); Object.assign(s.p, { x: 0, z: 3 }); step(s, 2);
  assert.ok(s.combat && has(s, 'alarm'));
  [s, f] = mk(); Object.assign(s.p, { x: 0, z: -1.5 }); s.press('strike');
  assert.equal(f.st, 'dead'); assert.ok(!s.combat);
});

test('pursuit is lost by standing still', () => {
  const s = new Sim({ type: 'run', mode: 'pursue', env: 'slum', mood: 'night', goal: 'g' });
  step(s, 60); assert.ok(s.failed);
});

test('interrogation rewards reading the guard and punishes force', () => {
  const b = beats.find(x => x.b.levers?.length >= 4).b;
  const good = new Probe(b, { seed: 1 }), bad = new Probe(b, { seed: 1 });
  while (!good.done) { const l = good.left.find(l => good.rate(l.k) === 'good') || good.left[0]; good.use(l.i, 1); if (good.broken) good.confess(); }
  while (!bad.done) { if (bad.locked) bad.calm(); const l = bad.left.find(l => bad.rate(l.k) === 'bad') || bad.left[0]; bad.use(l.i, 0.2); }
  assert.ok(good.broken && good.score > bad.score);
  const f = new Probe(b, { seed: 2 }); f.force(); assert.ok(f.rad >= T.radProbe && f.trust < 0);
  assert.equal(new Probe(b, { canForce: false }).force(), null);
  const l = new Probe(b, { seed: 3 }); l.tension = 99; l.guard = Object.keys(GUARDS).find(g => GUARDS[g].hard === l.left[0].k);
  l.use(0, 0); assert.ok(l.locked); assert.equal(l.use(1), null); l.calm(); assert.ok(!l.locked);
  for (const { b, id } of beats) if (b.type === 'probe') { const P = new Probe(b, { seed: id }); while (!P.done) { if (P.locked) P.calm(); assert.ok(P.use(P.left[0].i, 0.5), id); } }
});

test('wrong deductions cost points', () => {
  const qs = [{ q: 'q', a: ['y', 'n'], why: 'w' }, { q: 'r', a: ['y', 'n'], why: 'w' }];
  const D = new Deduce(qs);
  const at = ok => D.q.opts.findIndex(o => o.ok === ok);
  assert.equal(D.answer(at(true)).pts, T.deduceScore); assert.ok(D.next());
  assert.ok(!D.answer(at(false)).ok); assert.equal(D.answer(at(true)).pts, T.deduceScore - T.deducePenalty); assert.ok(!D.next());
});

test('every rite can be completed and mistakes never soft-lock', () => {
  for (const mode of Object.keys(RITE_KIND)) {
    const R = new Rite({ mode, goal: 'g', clues: [{ t: 'a', d: '' }, { t: 'b', d: '' }] });
    for (let i = 0; i < 60 * 60 && !R.done; i++) {
      R.update(dt, { target: R.zone, tx: R.zone, ty: R.zy });
      if (R.kind === 'pulse' && R.ring >= 1) R.strike();
      if (R.kind === 'seq' && !R.showing) R.glyph(R.seq[R.pos]);
    }
    assert.ok(R.done && R.score > 0, mode);
  }
  for (const mode of ['resist', 'seance', 'bind']) { const R = new Rite({ mode, goal: 'g' }); for (let i = 0; i < 60 * 120 && !R.done; i++) R.update(dt, {}); assert.ok(R.done, mode); }
});

test('the offline Purge escalates until it overwhelms', () => {
  const s = new Purge(11);
  for (let i = 0; i < 60 * 600 && !s.failed; i++) { s.update(dt, bot(s, 0.4)); s.events.length = 0; }
  assert.ok(s.cleared >= 2, `cleared ${s.cleared}`); assert.ok(s.failed);
});

test('every sound cue names a real sound', () => {
  for (const [n, f] of Object.entries(SFX)) { const a = f(); assert.ok(a.length > 100 && a.every(Number.isFinite), n); }
  const cues = new Cues(); let n = 0;
  const kinds = new Set();
  for (const { b, id } of beats) {
    const k = layoutKind(b) + (b.boss?.arch || '') + (b.mode || ''); if (k === 'stage' || kinds.has(k)) continue; kinds.add(k);
    const s = isRide(b) ? new Ride(b, { seed: id }) : new Sim(b, { seed: id, gifts: { staff: true, daemon: true } }); s.useForbid = true; s.god = k.includes('daemon');
    for (let i = 0; i < 60 * 12 && !s.done && !s.failed; i++) { s.update(dt, bot(s, 0.6)); for (const c of cues.frame(s, s.events.splice(0), dt)) { assert.ok(SFX[c.name], c.name); n++; } }
  }
  assert.ok(n > 200);
});

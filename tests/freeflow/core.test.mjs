import test from 'node:test';
import assert from 'node:assert/strict';
import { dbz, newCore, autoplay } from './helpers.mjs';
import { compilePack, setup, addEncounter } from '../../games/freeflow/engine/js/content.js';
import { CTRL, ST, BTN, STAGE } from '../../games/freeflow/engine/js/consts.js';
import { RULES, RULE_SWITCHES, DIFFICULTY } from '../../games/freeflow/engine/js/tuning.js';

// A bare sandbox: one hero, some dummies, flat ground.
const pack = compilePack({
  id: 't',
  moves: {
    jab: { damage: 10, startup: 0.05, recover: 0.3, cancel: 0.15, hitstop: 0 },
    kick: { damage: 20, flags: ['launch'], knock: 30, hitstop: 0 },
    smash: { damage: 20, flags: ['slam', 'guardbreak'], knock: 40, crater: 6 },
    riposte: { kind: 'counter' },
    fin: { kind: 'finisher', flags: ['launch'] },
    bolt: { kind: 'blast', damage: 5, cost: 10 },
    ray: { kind: 'beam', damage: 50, cost: 40, startup: 0.3 },
    foe: { damage: 10, windup: 0.6 },
    red: { damage: 10, windup: 0.6, flags: ['unblockable'] },
    slowbolt: { kind: 'blast', damage: 10, speed: 20, cost: 0 },
  },
  fighters: {
    hero: { hp: 200, kiStart: 1, moves: { light: 'jab', smash: 'smash', counter: 'riposte', finisher: 'fin', blast: 'bolt', beam: 'ray' } },
    bag: { hp: 1000, moves: { ai: 'foe' } },
    weak: { hp: 15, moves: { ai: 'foe' } },
    walker: { hp: 100, flies: false, moves: { light: 'jab' } },
  },
  arenas: { flat: { radius: 100, terrain: { grid: 65, size: 256, hills: { height: 0 } }, props: [{ kind: 'pillar', x: 0, z: 40, hp: 20 }] } },
  encounters: { box: { arena: 'flat', player: 'hero', stages: [{ until: 'never' }] } },
});
const core = newCore();
const id = (c, n) => c.names.fighter.indexOf(n), mv = n => pack.names.move.indexOf(n);
function box(foes = [], rules = {}, o = {}) {
  setup(core, pack, 'box', { rules: { introTimeSec: 0, firstAttackDelaySec: 0, ...rules }, ...o });
  return foes.map(([x, z, d = 'bag', ctrl = CTRL.dummy, y = 0]) => { const i = core.spawn(id(pack, d), 1, ctrl, x, y, z, Math.PI); core.publish(); return i; });
}
const H = () => core.fighters[0];
const steps = (sec, inp = {}) => { const ev = []; for (let i = 0; i < Math.round(sec * 60); i++) { core.input(0, inp); core.step(1); ev.push(...core.events()); } return ev; };
const press = (b, inp = {}, after = 0.5) => { core.input(0, { ...inp, pressed: b }); core.step(1); return [...core.events(), ...steps(after, inp)]; };
const has = (ev, t) => ev.some(e => e.type === t);

test('every tuning rule maps onto the core', () => {
  for (const k in RULES) assert.ok(core.ruleKey[k], k);
  assert.equal(new Set(Object.values(core.ruleKey)).size, core.layout.rules.length, 'no core rule is left unset');
  for (const s of Object.values(RULE_SWITCHES)) for (const k in s) assert.ok(k in RULES);
  for (const d of DIFFICULTY) for (const k in d.rules) assert.ok(k in RULES);
  assert.throws(() => core.write('move', 0, { nope: 1 }));
});

test('a directional strike picks the foe in that direction and closes the gap', () => {
  const [east, west] = box([[4, 0], [-4, 0]]);
  assert.equal(core.cmd('select', 0, 0, 1, 0, 0), east);
  assert.equal(core.cmd('select', 0, 0, -1, 0, 0), west);
  const ev = press(BTN.strike, { mx: -1 }, 0.02);
  assert.equal(H().state, ST.lunge); assert.equal(H().target, west); assert.ok(has(ev, 'lunge'));
  steps(RULES.lungeMaxSec);
  assert.ok(core.fighters[west].hp < 1000 && core.fighters[east].hp === 1000);
  assert.ok(H().x < -2.5);
});

test('strikes reach foes above and below in the air', () => {
  box([], {}, { heroes: [{ def: 'hero', y: 40 }] });
  core.cmd('combo', 0, 0, RULES.flowAt);
  const t = core.spawn(id(pack, 'bag'), 1, CTRL.dummy, 6, 52, 0); core.publish();
  assert.equal(H().flying, 1);
  press(BTN.strike, { mx: 1 }, 0.7);
  assert.ok(core.fighters[t].hp < 1000); assert.ok(H().y > 48);
});

test('flow extends reach after three hits and the combo times out', () => {
  const far = (RULES.reachOpenM + RULES.reachFlowM) / 2;
  box([[far, 0], [far, 2]]);
  assert.equal(core.cmd('select', 0, 0, 1, 0, 0), -1);
  core.cmd('combo', 0, 0, RULES.flowAt);
  assert.ok(core.cmd('select', 0, 0, 1, 0, 0) > 0);
  steps(RULES.comboTimeoutSec - 0.1); assert.equal(H().combo, RULES.flowAt);
  const ev = steps(0.2); assert.equal(H().combo, 0); assert.ok(has(ev, 'comboBreak'));
});

test('a press during recovery is buffered, and one press too early in hitstun is dropped', () => {
  box([[1.2, 0]]);
  press(BTN.strike, {}, 0.2);
  const ev = press(BTN.strike, {}, RULES.chainGapSec + 0.2);
  assert.equal(ev.filter(e => e.type === 'hit').length, 1, 'buffered follow-up lands');
  assert.equal(H().combo, 2);
  core.cmd('stun', 0, 0, 1.0);
  press(BTN.strike, {}, RULES.bufferTimeSec + 0.1);
  assert.ok(!has(steps(1.2), 'swing'));
  // clearing input (pause) forgets a queued press
  press(BTN.strike, {}, 0.2); core.input(0, { pressed: BTN.strike }); core.step(1); core.cmd('clearInput', 0);
  assert.ok(!has(steps(0.6), 'swing'));
});

test('one rhythmic press is critical; mashing is not', () => {
  box([[1.2, 0]]);
  core.cmd('combo', 0, 0, 5);
  const beat = RULES.chainGapSec + 0.1;
  press(BTN.strike, {}, beat);
  const c0 = H().crits;
  press(BTN.strike, {}, beat);
  assert.equal(H().crits, c0 + 1);
  core.input(0, { pressed: BTN.strike }); core.step(1);
  for (let i = 0; i < 4; i++) { core.input(0, { pressed: BTN.strike }); core.step(1); }
  steps(0.1); const c1 = H().crits;
  assert.ok(has(steps(beat), 'hit'));
  assert.equal(H().crits, c1);
});

test('counters answer telegraphed attacks; late ones are perfect', () => {
  let [a] = box([[2, 0, 'bag', CTRL.crowd]]);
  core.cmd('force', a, mv('foe'), 1, 0, 0, 0); steps(0.05);
  assert.equal(H().threat, 1);
  let ev = press(BTN.counter, {}, 0.6);
  assert.equal(ev.find(e => e.type === 'counter').v, 0); assert.equal(H().hp, 200); assert.ok(core.fighters[a].hp < 1000);

  [a] = box([[1.2, 0, 'bag', CTRL.crowd]]);
  core.cmd('force', a, mv('foe'), 1, 0, 0, 0); steps(0.05);
  for (let i = 0; i < 60 && core.fighters[a].telegraph > RULES.perfectWindowSec - 0.03; i++) steps(1 / 60);
  ev = press(BTN.counter, {}, 0.3);
  assert.equal(ev.find(e => e.type === 'counter').v, 1); assert.equal(H().perfects, 1);
});

test('countering nothing whiffs and breaks the combo', () => {
  box([[5, 0]]); core.cmd('combo', 0, 0, 6);
  const ev = press(BTN.counter, {}, 0.1);
  assert.ok(has(ev, 'whiff')); assert.equal(H().combo, 0);
  box([[5, 0]], { generousCounter: 1 }); core.cmd('combo', 0, 0, 6);
  press(BTN.counter, {}, 0.1); assert.equal(H().combo, 6);
});

test('unblockable attacks ignore counters but can be evaded', () => {
  let [a] = box([[1.2, 0, 'bag', CTRL.crowd]]);
  core.cmd('force', a, mv('red'), 1, 0, 0, 0); steps(0.05);
  assert.equal(H().threat, 2);
  assert.ok(!has(press(BTN.counter, {}, 0.1), 'counter'));
  [a] = box([[1.2, 0, 'bag', CTRL.crowd]]);
  core.cmd('force', a, mv('red'), 1, 0, 0, 0); steps(0.05);
  for (let i = 0; i < 60 && core.fighters[a].telegraph > 0.15; i++) steps(1 / 60);
  const ev = press(BTN.evade, {}, 0.8);
  assert.ok(has(ev, 'perfect')); assert.equal(H().hp, 200);
});

test('evade invulnerability covers its window', () => {
  const [a] = box([[3, 0]]);
  const hit = () => { core.scratch(mv('foe'), 1, 0); return core.cmd('damage', a, 0, -1, 0, 0, 10); };
  press(BTN.evade, { mz: 1 }, RULES.evadeIframesSec - 0.08);
  assert.equal(hit(), 0);
  steps(0.15); assert.equal(hit(), 1);
});

test('crowds respect attack tokens', () => {
  box(Array.from({ length: 8 }, (_, i) => [Math.sin(i) * 6, Math.cos(i) * 6, 'bag', CTRL.crowd]), { meleeTokens: 2, dmgTaken: 0 });
  let most = 0, attacks = 0;
  for (let i = 0; i < 600; i++) { const ev = steps(1 / 60); attacks += ev.filter(e => e.type === 'telegraph').length; most = Math.max(most, core.world.tokens_used); }
  assert.ok(attacks > 3); assert.ok(most <= 2, `tokens ${most}`);
});

test('finishers unlock with combo credit and spend it', () => {
  const [a] = box([[2, 0, 'weak']]); core.cmd('maxHp', a, 0, 60, 1);
  assert.ok(has(press(BTN.special, {}, 0.1), 'refuse'));
  core.cmd('combo', 0, 0, RULES.finisherAt); core.publish();
  assert.equal(H().finisher_ready, 1);
  const ev = press(BTN.special, {}, 2);
  assert.ok(has(ev, 'finisher') && has(ev, 'ko')); assert.equal(H().finishers, 1); assert.equal(H().finisher_ready, 0);
});

test('tap fires a bolt, hold fires a beam, and empty reserves refuse', () => {
  box([[0, 20]]);
  assert.ok(has(press(BTN.ki, {}, 0.5), 'fire')); assert.ok(H().ki < 100);
  let ev = press(BTN.ki, { held: BTN.ki }, RULES.beamHoldSec - 0.06);
  assert.ok(!has(ev, 'beamCharge'));
  ev = steps(0.1, { held: BTN.ki }); assert.ok(has(ev, 'beamCharge'));
  ev = steps(1); assert.ok(has(ev, 'beamFire') && has(ev, 'hit'));
  steps(2); core.cmd('vitals', 0, 0, 200, 0, 0);
  assert.equal(press(BTN.ki, {}, 0.1).find(e => e.type === 'refuse').v, 2);
});

test('incoming bolts can be deflected', () => {
  const [a] = box([[0, 12, 'bag', CTRL.crowd]]);
  core.cmd('aiDelay', a, 0, 99); core.cmd('force', a, mv('slowbolt'), 0, 0, 0, 0);
  steps(0.35);
  assert.ok(has(press(BTN.counter, {}, 1.2), 'deflect'));
  assert.equal(H().hp, 200); assert.ok(core.fighters[a].hp < 1000);
});

test('flight, landing and fighters who cannot fly', () => {
  box();
  assert.ok(has(steps(1, { my: 1 }), 'takeoff')); assert.ok(H().y > 10);
  steps(1); const y = H().y; steps(1); assert.ok(Math.abs(H().y - y) < 0.5, 'hovers');
  assert.ok(has(steps(4, { my: -1 }), 'land')); assert.equal(H().flying, 0);
  box([], {}, { player: id(pack, 'walker') });
  steps(1, { my: 1 }); assert.equal(H().flying, 0);
});

test('movement does not depend on how steps are batched', () => {
  box(); steps(1, { mx: 1 }); const x = H().x;
  box(); core.input(0, { mx: 1 }); core.step(60); assert.equal(H().x, x);
});

test('destruction: craters deform terrain and props break', () => {
  box();
  const h0 = core.height(10, 10);
  core.cmd('crater', 0, 0, 10, 0, 10, 12); core.publish();
  assert.ok(core.height(10, 10) < h0 - 1); assert.equal(core.world.craters, 1);
  core.cmd('breakProp', 0, 1, 1, 0, 0); core.publish();
  assert.equal(core.props[0].alive_mask, 1); assert.ok(core.debris.some(d => d.active));
  box(); assert.equal(core.height(10, 10), h0, 'reset restores the ground');
  // a body hurled into a pillar breaks it
  const [a] = box([[0, 30]]);
  core.cmd('launch', a, 0, 0, 2, 50, 1); const ev = steps(1);
  assert.ok(has(ev, 'break'));
});

test('fighters stay inside the arena', () => {
  box(); steps(8, { mx: 1, my: 0.5, held: BTN.boost });
  assert.ok(Math.hypot(H().x, H().z) <= 100.01);
});

test('the same seed replays the same fight', () => {
  const run = () => { const r = autoplay(dbz, 'ginyu', { core, seed: 11, limit: 15 }); return [r.hero.score, r.hero.x, r.hero.hp, JSON.stringify(r.counts)]; };
  assert.deepEqual(run(), run());
});

test('every showcase fight can be won on autopilot', () => {
  for (const e of ['ginyu', 'juniors', 'duel']) {
    const r = autoplay(dbz, e, { core, seed: 2, limit: 400 });
    assert.equal(r.outcome, 1, e); assert.ok(r.hero.score > 1000);
    assert.ok(r.counts.counter > 0 && r.counts.hit > 20);
  }
});

test('the duel plays every staged beat and resumes from checkpoints', () => {
  const beats = new Set(); let formed = false;
  const r = autoplay(dbz, 'duel', { core, seed: 4, limit: 400, onEvent: (e, c) => { if (e.type === 'beat') beats.add(e.v); if (e.type === 'transformed') formed = true; } });
  for (const k of ['opening', 'crater', 'standoff', 'pursuit', 'finale']) assert.ok(beats.has(STAGE[k]), k);
  assert.ok(formed); assert.equal(r.stages.length, dbz.encounters.duel.stages.length);
  dbz.encounters.duel.meta.forEach((m, i) => {
    if (!i || !m.flags?.includes('checkpoint')) return;
    setup(core, dbz, 'duel', { stage: i, ctrl: CTRL.auto });
    const rival = core.live().find(f => f.team === 1);
    assert.ok(rival && rival.hp < rival.max_hp, `checkpoint ${i}`);
  });
});

test('an idle player loses, and the standoff waits for input', () => {
  setup(core, dbz, 'juniors', { rules: { dmgTaken: 5 } });
  for (let i = 0; i < 240 && !core.world.outcome; i++) { core.step(60); core.events(); }
  assert.equal(core.world.outcome, 2);
  const k = dbz.encounters.duel.meta.findIndex(m => m.kind === 'standoff');
  setup(core, dbz, 'duel', { stage: k });
  steps(5); assert.equal(core.world.beat, 1);
  assert.ok(has(press(BTN.charge, {}, 0.1), 'transform'));
});

test('runtime encounters validate like any other', () => {
  assert.throws(() => addEncounter(pack, 'x', { arena: 'flat', player: 'nobody', stages: [{}] }), /unknown fighter/);
});

test('holding through a beam struggle wins it without mashing', () => {
  const [foe] = box([[0, 30, 'hero', CTRL.dummy]]);
  core.cmd('force', foe, mv('ray'), 0, 0, 0, 0); core.cmd('force', 0, mv('ray'), 0, 0, 0, foe);
  const ev = steps(8, { held: BTN.strike });
  assert.ok(has(ev, 'clashStart'));
  assert.equal(ev.find(e => e.type === 'clashEnd')?.a, 0);
});

test('a led stage carries the fight down among the spires and breaks them', () => {
  const k = dbz.encounters.duel.meta.findIndex(m => m.flags?.includes('lead'));
  let low = 0, n = 0, broke = 0;
  for (const seed of [1, 2]) autoplay(dbz, 'duel', { core, seed, stage: 1, limit: 200,
    onEvent: (e, c) => { if (e.type === 'break' && c.world.stage === k) broke++; },
    until: c => { const f = c.fighters[0]; if (c.world.stage === k && c.world.stage_t > 2) { n++; if (f.y - c.height(f.x, f.z) < 60) low++; } return c.world.stage > k; } });
  assert.ok(n > 10 && low / n > 0.7, `${low}/${n}`);
  assert.ok(broke > 0);
});

// The free-flow brawl: rhythm, spacing, paired moves, knockdowns, vaults,
// beatdowns and the crowd. Ranges follow measurements of brawler footage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dbz, starter, newCore, loadKit } from './helpers.mjs';
import { compilePack, setup, PackError } from '../../games/freeflow/engine/js/content.js';
import { CTRL, ST, BTN } from '../../games/freeflow/engine/js/consts.js';
import { RULES, FEEL } from '../../games/freeflow/engine/js/tuning.js';
import { CHOREO_NAMES, choreoFor, sample, pointOn, pathAt, frameOf, toPair, AIM, reachOf } from '../../games/freeflow/engine/js/clips.js';
import { REF_RIG, Rig, LIMBS } from '../../games/freeflow/engine/js/rig.js';
import { Pose, TRACKS } from '../../games/freeflow/engine/js/anim.js';
import { MoveBook } from '../../games/freeflow/engine/js/poses.js';
import { Animator, leadTime } from '../../games/freeflow/engine/js/animator.js';
import { CameraRig, SHOTS } from '../../games/freeflow/engine/js/camera.js';
import { buildCharacter } from '../../games/freeflow/engine/js/character.js';
import { resolveLook } from '../../games/freeflow/engine/js/scene.js';

const kit = {
  light: ['jab', 'cross', 'hook', 'behind'], heavy: ['near', 'far', 'sky'], stun: 'daze', beatdown: ['b1', 'b2'], ender: 'end',
  counter: 'catch', multi: 'twin', finisher: 'slam', floor: 'stomp', smash: 'smash',
};
const src = {
  id: 'flow',
  moves: {
    jab: { anim: 'jab' }, cross: { anim: 'cross' }, hook: { anim: 'hook' }, behind: { anim: 'backfist', minTurn: 100, weight: 50 },
    _power: { abstract: true, damage: 20, toss: 3, startup: 0.22, active: 0.08, recover: 0.6 },
    near: { extends: '_power', anim: 'roundhouse', maxRange: 3, domain: 'ground' },
    far: { extends: '_power', anim: 'flyingKick', minRange: 3, domain: 'ground' },
    sky: { extends: '_power', anim: 'airRound', domain: 'air' },
    throw: { extends: '_power', anim: 'shoulderThrow' },
    daze: { anim: 'stunSweep', flags: ['daze', 'guardbreak'], stun: 3, damage: 2, knock: 1 },
    b1: { anim: 'pummel', flags: ['quick'], startup: 0.1, cancel: 0.16, recover: 0.3, damage: 5, knock: 0.5 },
    b2: { extends: 'b1', anim: 'pummelHook' },
    end: { extends: '_power', anim: 'enderUpper', flags: ['execute'], damage: 40 },
    catch: { kind: 'counter', anim: 'catchStrike', damage: 20 },
    twin: { kind: 'counter', anim: 'twinThrow', damage: 20 },
    slam: { kind: 'finisher', anim: 'bodySlam', damage: 100 },
    stomp: { anim: 'stomp', knock: 0 },
    smash: { anim: 'hammer', flags: ['launch'], knock: 30, versus: 'duel' },
    foe: { anim: 'thugSwing', windup: 0.68, startup: 0.12 },
  },
  fighters: {
    hero: { hp: 500, moves: kit },
    boxer: { hp: 500, moves: { light: kit.light } },
    bag: { hp: 1000, moves: { ai: 'foe' } },
    weak: { hp: 60, moves: { ai: 'foe' } },
    rival: { hp: 1000, boss: 'duelist', moves: { ai: 'foe' } },
  },
  arenas: { flat: { radius: 100, terrain: { grid: 65, size: 256, hills: { height: 0 } } } },
  encounters: {
    box: { arena: 'flat', player: 'hero', stages: [{ until: 'never' }] },
    last: { arena: 'flat', player: 'hero', stages: [{ spawn: [{ fighter: 'weak', count: 1, around: 4 }] }] },
  },
};
const pack = compilePack(src);
const core = newCore();
const F = i => core.fighters[i], H = () => F(0);
const mv = n => pack.names.move.indexOf(n), name = i => pack.names.move[i];
function box(foes = [], rules = {}, o = {}) {
  setup(core, pack, 'box', { rules: { introTimeSec: 0, firstAttackDelaySec: 0, ...rules }, ...o });
  return foes.map(([x, z, d = 'bag', ctrl = CTRL.dummy, y = 0]) => {
    const i = core.spawn(pack.names.fighter.indexOf(d), 1, ctrl, x, y, z, Math.atan2(-x, -z));
    core.cmd('aiDelay', i, 0, 99); core.publish(); return i;
  });
}
const steps = (sec, inp = {}, each) => { const ev = []; for (let i = 0; i < Math.round(sec * 60); i++) { core.input(0, inp); core.step(1); for (const e of core.events()) ev.push({ ...e, t: core.world.time }); each?.(); } return ev; };
const press = (b, inp = {}, after = 0.5, each) => { core.input(0, { ...inp, pressed: b }); core.step(1); const ev = core.events().map(e => ({ ...e, t: core.world.time })); each?.(); return [...ev, ...steps(after, {}, each)]; };
const until = (fn, max = 5, each) => { const ev = []; for (let i = 0; i < max * 60 && !fn(ev); i++) ev.push(...steps(1 / 60, {}, each)); assert.ok(fn(ev), 'condition reached'); return ev; };
const has = (ev, t) => ev.some(e => e.type === t), find = (ev, t) => ev.find(e => e.type === t), all = (ev, t) => ev.filter(e => e.type === t);
const gap = (a, b) => Math.hypot(F(a).x - F(b).x, F(a).z - F(b).z);
const toward = i => { const l = gap(0, i) || 1; return { mx: (F(i).x - H().x) / l, mz: (F(i).z - H().z) / l }; };
const within = (v, lo, hi, what) => assert.ok(v >= lo && v <= hi, `${what}: ${v} outside ${lo}..${hi}`);
const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const ring = (n, r, d = 'bag', ctrl = CTRL.dummy) => Array.from({ length: n }, (_, i) => [Math.sin(i / n * 6.283) * r, Math.cos(i / n * 6.283) * r, d, ctrl]);

test('a leap is one motion that lands exactly at contact', () => {
  const [a] = box([[0, 5]], { reachOpenM: 6 });
  const ev = press(BTN.strike, { mz: 1 }, 0);
  const s = find(ev, 'swing');
  assert.equal(H().state, ST.lunge); assert.ok(H().clock < 0, 'the clock counts up to contact');
  within(H().travel, 3.8, 4.5, 'travel'); within(s.w, 0.3, 0.5, 'leap time'); within(H().travel / s.w, 8, 13, 'leap speed');
  const act = H().act;
  const hit = find(until(e => has(e, 'hit')), 'hit');
  within(hit.t - s.t, s.w - 0.04, s.w + 0.04, 'contact on arrival');
  assert.equal(H().act, act, 'leap and strike are one action');
  within(gap(0, a), pack.moveList[hit.mv].contact - 0.05, pack.moveList[hit.mv].contact + 0.1, 'spacing');
  within(Math.abs(Math.cos(F(a).yaw - H().yaw) + 1), 0, 0.1, 'victim faces the attacker');
});

test('strikes keep a steady beat and never freeze', () => {
  const foes = box(ring(8, 4, 'bag', CTRL.crowd));
  const times = []; let frozen = 0;
  core.cmd('combo', 0, 0, 3);
  for (let n = 0; n < 16; n++) {
    const t = foes.filter(i => F(i).state === ST.free).sort((a, b) => Math.abs(gap(0, a) - 4) - Math.abs(gap(0, b) - 4))[0];
    const ev = press(BTN.strike, toward(t), 0);
    ev.push(...until(e => has(e, 'hit'), 3, () => { if (H().frozen > 0) frozen++; }));
    times.push(find(ev, 'hit').t);
    steps(0.3);
  }
  const iv = times.slice(1).map((t, i) => t - times[i]);
  assert.equal(frozen, 0);
  within(Math.min(...iv), RULES.chainGapSec, 2, 'shortest gap');
  within(median(iv), 0.6, 1.05, 'median gap');
});

test('tempo scales the beat', () => {
  const run = tempo => { box([[0, 1]], { tempo }); press(BTN.strike, {}, 0.2); const t0 = core.world.time; return find(press(BTN.strike, {}, 1.5), 'hit').t - t0; };
  assert.ok(run(1.5) < run(1) - 0.1);
});

test('moves are chosen by distance, angle and domain, without repeats', () => {
  const pick = (foe, combo, o) => { box([foe], { flowHeavy: 1 }, o); core.cmd('combo', 0, 0, combo); return name(find(press(BTN.strike, { mx: Math.sign(foe[0]), mz: Math.sign(foe[1]) }, 0), 'swing').mv); };
  assert.equal(pick([0, 2], 5), 'near');
  assert.equal(pick([0, 6], 5), 'far');
  assert.equal(pick([0, -1.5], 0), 'behind', 'a turn favours turning moves');
  assert.notEqual(pick([0, 1.5], 0), 'behind');
  assert.equal(pick([0, 2, 'bag', CTRL.dummy, 30], 5, { heroes: [{ def: 'hero', y: 30 }] }), 'sky');

  box([[0, 1.2]], {}, { player: 'boxer' });
  const seen = [];
  for (let i = 0; i < 12; i++) { core.cmd('place', 0, 0, 0, 0.9, 0, 0); core.cmd('place', 1, 0, 0, 0.9, 1.2, Math.PI); seen.push(name(find(press(BTN.strike, { mz: 1 }, 0.8), 'swing').mv)); }
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1]);
  assert.equal(new Set(seen).size, 3);
});

test('with the stick at rest the next strike moves to a fresh foe', () => {
  const [a, b] = box([[0, 1.2], [1.2, 1.8]]);
  assert.equal(find(press(BTN.strike, { mz: 1 }, 0.6), 'hit').b, a);
  assert.equal(find(press(BTN.strike, {}, 0.6), 'hit').b, b);
});

test('a press before the last blow lands is not critical', () => {
  box([[0, 4]]); core.cmd('combo', 0, 0, 5);
  press(BTN.strike, { mz: 1 }, 0.05);
  const hits = all(press(BTN.strike, {}, 1.5), 'hit');
  assert.equal(hits.length, 2);
  assert.equal(hits[0].w & 1, 1); assert.equal(hits[1].w & 1, 0);
});

test('power strikes throw the victim a few metres in a low arc', () => {
  const [a] = box([[0, 2]]); core.cmd('combo', 0, 0, 5);
  press(BTN.strike, { mz: 1 }, 0); until(e => has(e, 'launched'));
  const z0 = F(a).z, y0 = F(a).y, t0 = core.world.time; let top = 0;
  assert.ok(F(a).toss >= 0);
  const thud = find(until(e => has(e, 'thud'), 2, () => { top = Math.max(top, F(a).y - y0); }), 'thud');
  within(F(a).z - z0, 2.4, 4, 'knockback'); within(thud.t - t0, 0.4, 0.7, 'flight time'); within(top, 0.1, 0.8, 'arc');
  assert.equal(F(a).state, ST.down);
  steps(RULES.downTimeSec - 0.2); assert.equal(F(a).state, ST.down);
  assert.equal(name(find(press(BTN.strike, toward(a), 0), 'swing').mv), 'stomp', 'a downed foe takes a floor strike');
  steps(RULES.getupTimeSec + 1.5); assert.equal(F(a).state, ST.free); assert.equal(F(a).flying, 0);
});

test('a counter takes hold of the attacker and carries both along one path', () => {
  const [a] = box([[0, 3.5, 'bag', CTRL.crowd]]);
  core.cmd('force', a, mv('foe'), 1, 0, 0, 0); steps(1 / 60);
  within(F(a).telegraph, 0.7, 0.9, 'warning');
  steps(0.4); assert.ok(gap(0, a) < 3, 'the attacker closes in during the warning');
  const ev = press(BTN.counter, {}, 0);
  assert.ok(has(ev, 'counter') && has(ev, 'grab'));
  assert.equal(H().pair, 1); assert.equal(F(a).pair, 2); assert.equal(F(a).partner, 0); assert.equal(F(a).state, ST.victim);
  const clip = pack.choreo.get('catchStrike');
  until(() => H().pair_u >= 0.5);
  const k = pathAt(clip.path, H().pair_u);
  within(gap(0, a), Math.hypot(k.x - k.ax, k.z - k.az) - 0.05, Math.hypot(k.x - k.ax, k.z - k.az) + 0.05, 'on the path');
  const t0 = core.world.time - H().pair_u * clip.dur;
  const rest = until(e => has(e, 'launched'));
  within(find(rest, 'launched').t - t0, 0.5, 1.0, 'catch to release');
  within(1000 - F(a).hp, 19, 21, 'damage is shared over the blows');
  assert.equal(H().hp, 500);
});

test('every marked blow of a paired move lands', () => {
  const [a] = box([[0, 2]]); core.cmd('combo', 0, 0, RULES.finisherAt);
  const clip = pack.choreo.get('bodySlam');
  const ev = press(BTN.special, {}, 3);
  assert.equal(all(ev, 'hit').length, clip.hits.length + 1);
  within(clip.dur, 1.4, 2.1, 'takedown length');
  assert.equal(F(a).state, ST.dead);
  assert.equal(pack.moveList[mv('throw')].active, pack.choreo.get('shoulderThrow').dur, 'inherited timing does not squash a grapple');
});

test('one counter answers two attackers at once', () => {
  const [a, b] = box([[3, 0, 'bag', CTRL.crowd], [-3, 0, 'bag', CTRL.crowd]]);
  for (const i of [a, b]) core.cmd('force', i, mv('foe'), 1, 0, 0, 0);
  steps(0.3);
  const ev = press(BTN.counter, {}, 0.3);
  assert.equal(find(ev, 'counter').w, 1); assert.equal(name(find(ev, 'grab').mv), 'twin');
  assert.ok(F(a).pair === 2 && F(b).pair === 2 && F(a).pair_side === -F(b).pair_side);
  assert.ok(F(a).x * F(b).x < 0, 'one on each side');
  const rest = steps(1.5);
  assert.equal(all(rest, 'launched').length, 2); assert.equal(H().hp, 500);
});

test('a takedown under way cannot be cancelled, and a counter pressed meanwhile is dropped', () => {
  box([[0, 5], [0, -4]]); core.cmd('combo', 0, 0, RULES.finisherAt);
  press(BTN.special, { mz: 1 }, 0.05);
  assert.equal(H().state, ST.lunge);
  const ev = press(BTN.counter, {}, 3);
  assert.ok(has(ev, 'grab') && has(ev, 'ko') && !has(ev, 'whiff'));
});

test('evading toward a foe vaults over them', () => {
  const [a] = box([[0, 3]]);
  const y0 = H().y; let top = 0;
  const ev = press(BTN.evade, { mz: 1 }, 0);
  assert.equal(find(ev, 'evade').v, 1); assert.ok(F(a).flags & 256, 'the foe ducks');
  within(H().dur, 0.65, 0.85, 'vault time');
  steps(0.2, {}, () => { top = Math.max(top, H().y - y0); });
  const rest = press(BTN.counter, {}, 0.7, () => { top = Math.max(top, H().y - y0); });
  assert.ok(!has(rest, 'whiff'), 'a stray counter mid-vault is ignored');
  within(top, 1.0, 2, 'clearance'); within(H().z - F(a).z, 1.5, 2.1, 'lands beyond');
  assert.equal(H().flying, 0); assert.equal(H().grounded, 1);
  box([[0, 3]], { vaultTimeSec: 0 });
  assert.equal(find(press(BTN.evade, { mz: 1 }, 0), 'evade').v, 0);
});

test('a stun opens a rapid beatdown that ends in a knockout', () => {
  const [a] = box([[0, 2, 'weak']]); core.cmd('maxHp', a, 0, 500, 1);
  const ev = press(BTN.heavy, { mz: 1 }, 0.8);
  assert.equal(find(ev, 'stun').w, 1); assert.equal(F(a).dazed, 1);
  const out = [];
  for (let i = 0; i < RULES.beatdownHits + 3 && !has(out, 'ko'); i++) out.push(...press(BTN.strike, {}, 0.2));
  out.push(...steps(1));
  const [open, close] = all(out, 'beatdown');
  assert.equal(open.w, 0); assert.equal(close.w, 1); assert.equal(close.v, RULES.beatdownHits);
  const hits = all(out, 'hit').filter(e => name(e.mv).startsWith('b'));
  assert.equal(hits.length, RULES.beatdownHits);
  for (let i = 1; i < hits.length; i++) within(hits[i].t - hits[i - 1].t, 0.22, 0.32, 'beatdown pace');
  assert.ok(has(out, 'ko'), 'the closing blow executes');
  assert.equal(H().beat, 0);
});

test('against a rival the heavy button keeps its smash', () => {
  box([[0, 2, 'rival']]);
  assert.equal(name(find(press(BTN.heavy, { mz: 1 }, 0), 'swing').mv), 'smash');
});

test('the crowd holds a loose ring and attacks now and then', () => {
  const foes = box(ring(8, 9, 'bag', CTRL.crowd), { dmgTaken: 0 });
  steps(4);
  const before = foes.map(i => [F(i).x, F(i).z]);
  for (const i of foes) within(gap(0, i), RULES.ringMinM - RULES.ringSlackM - 0.1, RULES.ringMaxM + RULES.ringSlackM + 0.5, 'ring');
  steps(2);
  assert.ok(median(foes.map((i, k) => Math.hypot(F(i).x - before[k][0], F(i).z - before[k][1]))) < 1.5, 'waiting foes mostly stand');
  for (const i of foes) core.cmd('aiDelay', i, 0, 0);
  const at = [...new Set(all(steps(30), 'telegraph').map(e => e.t))];
  within(median(at.slice(1).map((t, i) => t - at[i])), 1.2, 6, 'attack cadence');
});

test('a bunched crowd fans out around the hero', () => {
  const foes = box(Array.from({ length: 6 }, (_, i) => [(i % 3 - 1) * 1.2, 8 + (i > 2 ? 1.2 : 0), 'bag', CTRL.crowd]));
  steps(12);
  const a = foes.map(i => Math.atan2(F(i).x - H().x, F(i).z - H().z)).sort((x, y) => x - y);
  const gaps = a.map((v, i) => (i ? v - a[i - 1] : v + Math.PI * 2 - a.at(-1)));
  assert.ok(Math.max(...gaps) < 3.6, `widest gap ${Math.max(...gaps)}`);
  for (const i of foes) for (const j of foes) if (i < j) assert.ok(gap(i, j) > 0.9, 'nobody stands inside another');
});

test('two attackers sometimes come together', () => {
  const foes = box(ring(6, 4, 'bag', CTRL.crowd), { pairChance: 1 });
  for (const i of foes) core.cmd('aiDelay', i, 0, 0);
  assert.equal(all(until(e => has(e, 'telegraph')), 'telegraph').length, 2);
});

test('the last blow of a fight is announced before it lands', () => {
  setup(core, pack, 'last', { rules: { introTimeSec: 0 } });
  until(() => core.live().some(f => f.team === 1 && f.state === ST.free));
  const a = core.live().find(f => f.team === 1).i;
  core.cmd('combo', 0, 0, 4);
  const ev = press(BTN.strike, toward(a), 1.5);
  assert.ok(find(ev, 'lastStand').t < find(ev, 'finalBlow').t);
  assert.equal(core.world.slowmo, 0, 'slow motion belongs to presentation');
});

test('the same choreography carries into the air', () => {
  const up = { heroes: [{ def: 'hero', y: 30 }] };
  let [a] = box([[0, 6, 'bag', CTRL.dummy, 32]], {}, up); core.cmd('combo', 0, 0, 5);
  press(BTN.strike, { mz: 1 }, 0); until(e => has(e, 'launched'));
  assert.ok(F(a).flags & 1024, 'thrown through the air');
  steps(1); assert.equal(F(a).flying, 1); assert.equal(F(a).state, ST.free); assert.equal(H().flying, 1);
  [a] = box([[0, 3, 'bag', CTRL.crowd, 30]], {}, up);
  core.cmd('force', a, mv('foe'), 1, 0, 0, 0); steps(0.3);
  assert.ok(has(press(BTN.counter, {}, 1.5), 'grab')); assert.equal(H().flying, 1);
  [a] = box([[0, 2, 'bag', CTRL.dummy, 30]], {}, up);
  const ev = [...press(BTN.heavy, { mz: 1 }, 0.8), ...press(BTN.strike, {}, 0.3)];
  assert.ok(has(ev, 'beatdown'));
});

test('diving at a foe on the floor puts the hero back on foot', () => {
  const [a] = box([[0, 4]], {}, { heroes: [{ def: 'hero', y: 6 }] });
  assert.equal(H().flying, 1);
  assert.ok(has(press(BTN.strike, { mz: 1 }, 1), 'hit'));
  assert.equal(H().flying, 0); assert.ok(H().y < 1.1 && F(a).y < 1.1);
});

test('ground brawls in the showcase stay on the ground and keep time', () => {
  for (const [enc, seed] of [['ginyu', 3], ['juniors', 2]]) {
    setup(core, dbz, enc, { ctrl: CTRL.auto, seed, rules: { dmgTaken: 0.2 } });
    const iv = [], dists = []; let last = -9, air = 0, frozen = 0, n = 0;
    for (; n < 60 * 25 && core.world.stage === 0; n++) {
      core.step(1); if (H().flying) air++; if (H().frozen > 0) frozen++;
      for (const e of core.events()) {
        const m = dbz.moveList[e.mv];
        if (e.type !== 'hit' || e.a !== 0 || m?.kind !== 'melee' || m.paired || m.flags.includes('quick')) continue;
        const t = core.world.time; if (t - last < 1.5) iv.push(t - last); last = t;
      }
      if (n % 30 === 0 && n > 180) for (const f of core.live()) if (f.team === 1 && f.state === ST.free) dists.push(gap(0, f.i));
    }
    assert.equal(air, 0, enc); assert.ok(frozen / n < 0.02, enc);
    within(median(iv), 0.6, 1.05, `${enc} beat`); within(median(dists), 2.5, 6.5, `${enc} ring`);
  }
});

// ---------- choreography ----------
const K = choreoFor();
const finite = P => P.q.every(Number.isFinite) && P.root.every(Number.isFinite);

test('every built-in clip samples cleanly, mirrored or not', () => {
  const P = new Pose();
  for (const n of Object.values(CHOREO_NAMES).flat()) for (const c of [K.get(n), K.get(n + '~')]) {
    for (const tr of c.pair ? [c.a, c.v] : [c.tr]) {
      const t0 = tr[0].t, t1 = tr[tr.length - 1].t;
      for (let i = 0; i <= 12; i++) {
        sample(tr, t0 + (t1 - t0) * i / 12, REF_RIG, P); assert.ok(finite(P), c.name);
        for (const j of ['head', 'handL', 'handR', 'footL', 'footR']) { const p = REF_RIG.joint(P, j); assert.ok(p[1] > -0.25 && Math.hypot(...p) < 3.2, `${c.name} ${j} at ${p.map(v => v.toFixed(2))}`); }
      }
    }
    for (const r of [c.react, c.fall]) if (r) assert.ok(K.has(r), `${c.name}: ${r}`);
  }
  for (const n in K.poses) assert.ok(finite(REF_RIG.solve(K.poses[n])), n);
});

test('strikes reach their mark at the spacing they ask for', () => {
  const victim = REF_RIG.solve(K.stance('brace'));
  for (const n of CHOREO_NAMES.strikes) {
    const c = K.get(n);
    assert.ok(c.start < 0 && c.end > 0.3, n);
    within(c.contact, 0.55, 1.2, `${n} contact`);
    if (['groundPound', 'stomp', 'stunSweep', 'stunPalm'].includes(n)) continue;
    const aim = pointOn(REF_RIG, victim, c.aim);
    const off = Math.hypot(c.point[0] + aim[0], c.point[1] - aim[1], c.point[2] - (c.contact - aim[2]));
    assert.ok(off < reachOf(c.limb) + AIM[c.aim][2] + 0.45, `${n} misses ${c.aim} by ${off.toFixed(2)}`);
  }
  const m = K.get('cross~'), c = K.get('cross');
  assert.equal(m.limb, 'handL'); assert.ok(Math.abs(m.point[0] + c.point[0]) < 1e-6);
});

test('grips in paired moves are within reach', () => {
  const A = new Pose(), V = new Pose();
  for (const n of CHOREO_NAMES.pairs) {
    const c = K.get(n);
    assert.equal(c.path[0].u, 0); assert.ok(c.path.at(-1).u > 0.99, n);
    for (const g of c.grips) for (const q of [0.1, 0.5, 0.9]) {
      const t = g.from + (g.to - g.from) * q, k = pathAt(c.path, t / c.dur);
      sample(c.a, t, REF_RIG, A); sample(c.v, t, REF_RIG, V);
      const [me, other, who, whom] = g.who === 'a' ? [A, V, 'a', 'v'] : [V, A, 'v', 'a'];
      const root = toPair(frameOf(k, who), REF_RIG.joint(me, TRACKS[LIMBS[g.limb].a]));
      const goal = toPair(frameOf(k, whom), pointOn(REF_RIG, other, g.on));
      if (g.other) goal[0] = -goal[0]; // the second victim stands mirrored
      const d = Math.hypot(root[0] - goal[0], root[1] - goal[1], root[2] - goal[2]);
      assert.ok(d < 1.05, `${n}: ${g.limb} to ${g.on} is ${d.toFixed(2)} m at ${t.toFixed(2)}`);
    }
  }
});

test('the solver puts a hand where it is asked', () => {
  const P = new Pose().copy(REF_RIG.solve(K.stance('guard')));
  const s = REF_RIG.joint(P, 'upperArmR'), goal = [s[0] + 0.1, s[1] - 0.1, s[2] + 0.4];
  REF_RIG.reach(P, 'handR', goal);
  const h = REF_RIG.joint(P, 'handR');
  assert.ok(Math.hypot(h[0] - goal[0], h[1] - goal[1], h[2] - goal[2]) < 0.01);
  const c = K.get('cross');
  assert.ok(Math.abs(leadTime(c, -0.4, 0.4) - c.start) < 1e-6, 'the wind-up fills the approach');
  assert.equal(leadTime(c, 0.2, 0.4), 0.2);
});

test('packs can add choreography and hear about mistakes', () => {
  const withAnims = (anims, moves = {}) => compilePack({ ...src, anims, moves: { ...src.moves, ...moves } });
  const c = withAnims({
    low: { base: 'guard', at: [0, 0.6, 0] },
    poke: { limb: 'handR', aim: 'chest', toss: 2, keys: [[-0.2, 'low'], [0, { base: 'low', R: [0, 1.2, 0.6] }, 'in'], [0.5, 'settle']] },
    shove: { path: [[0, 0, 0, 0.8, 180], [0.5, 0, 0, 1.2, 180]], a: [[0, 'guard'], [0.5, { base: 'guard', R: { w: [0, 1.3, 0.9] } }]], v: [[0, 'swing'], [0.5, 'thrown']], grips: [['a', 'handL', 'chest', 0, 0.3]] },
  }, { poke: { anim: 'poke' }, shove: { kind: 'counter', anim: 'shove' } });
  const poke = c.moveList.find(m => m.id === 'poke'), shove = c.moveList.find(m => m.id === 'shove');
  assert.ok(poke.contact > 0.6 && poke.toss === 2); assert.ok(shove.paired && shove.active === 0.5);
  assert.equal(c.keys.length, pack.keys.length + 2);
  const bad = (anims, re, moves) => assert.throws(() => withAnims(anims, moves), e => e instanceof PackError && re.test(e.message), String(re));
  bad({ x: { keys: [] } }, /needs a list of keys/);
  bad({ x: { keys: [[0, 'nope']] } }, /unknown pose "nope"/);
  bad({ x: { keys: [[1, 'guard'], [0, 'guard']] } }, /time order/);
  bad({ x: { keys: [[0, 'guard', 'wobble']] } }, /unknown easing/);
  bad({ x: { keys: [[0, { at: [0, 1, 0], L: 'up' }]] } }, /"L" is malformed/);
  bad({ x: { limb: 'tail', keys: [[0, 'guard']] } }, /unknown limb/);
  bad({ x: { path: [[0, 0, 0, 1, 0]], a: [], v: [] } }, /at least two keys/);
  bad({ x: { path: [[0, 0, 0, 1, 0], [1, 0, 0, 1, 0]], a: [[0, 'guard']], v: [[0, 'guard']], grips: [['a', 'handL', 'moon']] } }, /grips are/);
  bad({}, /unknown knockdown/, { y: { fall: 'nope' } });
  bad({}, /only applies to a paired/, { y: { release: 'down' } });
  bad({}, /unknown value "sea"/, { y: { domain: 'sea' } });
});

test('bodies meet on screen: contact and grips line up through a brawl', async () => {
  const { body, anims } = await loadKit();
  const c = starter, book = new MoveBook(anims, c.pack.anims, c.choreo), models = {}, an = [];
  setup(core, c, 'siege', { ctrl: CTRL.auto, seed: 5, rules: { dmgTaken: 0.2 } });
  const ctx = { content: c, alt: 0, ground: 0, secondary: false, other: j => an[j] };
  let touched = 0, gripped = 0, paired = 0, lying = 0; const misses = [];
  for (let i = 0; i < 30 * 30; i++) {
    core.step(2);
    const hits = core.events().filter(e => e.type === 'hit' && e.a === 0);
    const live = core.live().sort((p, q) => (p.i === 0) - (q.i === 0));
    for (const f of live) {
      const d = c.fighters[f.def];
      const model = models[f.def] ??= { ch: buildCharacter(body, resolveLook(c, d), 2) };
      if (an[f.i]?.uid !== f.uid) { an[f.i] = new Animator(book, model, d.stats.height, f.uid); an[f.i].uid = f.uid; }
      const m = an[f.i].update(f, [f.x, f.y, f.z], 1 / 30, ctx);
      if (i % 15 === 0) assert.ok(m.every(Number.isFinite));
      if (f.pair === 2) paired++; if (f.state === ST.down) lying++;
    }
    for (const f of live) if (an[f.i].pairClip && an[f.i].grip(a => an[a.pairRole === 2 ? a.partner : live.find(o => o.pair === 2 && o.partner === f.i)?.i])) gripped++;
    for (const e of hits) {
      const A = an[0], B = an[e.b], m = c.moveList[e.mv];
      if (!A.clip || A.clip.pair || m.kind !== 'melee' || !LIMBS[A.clip.limb] || ['groundPound', 'stunSweep'].includes(A.clip.name.replace('~', ''))) continue;
      const h = A.point(A.clip.limb), g = B.point(A.clip.aim);
      misses.push(Math.hypot(h[0] - g[0], h[1] - g[1], h[2] - g[2])); touched++;
    }
  }
  assert.ok(touched > 8 && paired > 0 && gripped > 0 && lying > 0, JSON.stringify({ touched, paired, gripped, lying }));
  within(median(misses), 0.05, 0.25, 'limb to mark');
  assert.ok(new Rig(Object.values(models)[0].ch).hipH > 0.5);
});

test('the brawl camera frames the hero from above and behind', () => {
  const R = { cam: {} }, cam = new CameraRig(R);
  const f = { flying: 0, vx: 0, vy: 0, vz: 0, yaw: 0, state: ST.free, combo: 5, pair: 0 };
  const me = [0, 0.9, 0], foes = ring(6, 4).map(([x, z]) => [x, 0.9, z]);
  const run = (sec, extra = {}) => { for (let i = 0; i < sec * 60; i++) cam.update(1 / 60, 1 / 60, { me, f, foes, lock: null, core: null, aspect: 16 / 9, ...extra }); };
  const view = () => {
    const d = R.cam.target.map((v, i) => v - R.cam.pos[i]), L = Math.hypot(...d), fw = d.map(v => v / L);
    const up = [-fw[0] * fw[1], 1 - fw[1] * fw[1], -fw[2] * fw[1]], ul = Math.hypot(...up);
    const y = p => { const r = p.map((v, i) => v - R.cam.pos[i]), z = r.reduce((s, v, i) => s + v * fw[i], 0); return 0.5 - r.reduce((s, v, i) => s + v * up[i] / ul, 0) / z / Math.tan(R.cam.fov * Math.PI / 360) / 2; };
    return { pitch: -Math.asin(fw[1]) * 180 / Math.PI, dist: Math.hypot(...me.map((v, i) => v - R.cam.pos[i])), y: y(me), h: y([0, 0, 0]) - y([0, 1.8, 0]) };
  };
  run(2);
  const v = view();
  within(v.pitch, 15, 28, 'pitch'); within(v.dist, 5, 6.8, 'distance'); within(v.y, 0.55, 0.7, 'height in frame'); within(v.h, 0.28, 0.38, 'size in frame');
  const y0 = cam.yaw; cam.swing([1, 0, 0], 1); run(1); assert.equal(cam.yaw, y0, 'short steps hold the frame');
  cam.swing([1, 0, 0], 4.5); run(1.5); within((cam.yaw - y0) * 180 / Math.PI, 25, 75, 'swing');
  cam.push(FEEL.camPushTakedown, 2, [0, 0, 1]); run(1.5, { partner: [0, 0.9, 1] });
  within(cam.dist / (FEEL.camDistM + 6 * FEEL.camCrowdPullM), 0.6, 0.78, 'push in');
  run(2); within(view().dist, v.dist - 0.2, v.dist + 0.2, 'back out');
  cam.cut('final', 1, SHOTS.final(() => me, () => [0, 0.9, 1]), { hard: true }); run(0.1);
  assert.ok(view().dist < 4 && view().h > 0.55, 'the last blow is a close-up');
  // A hero leaping down at the last foe stays in frame, whichever side the shot is taken from.
  for (const side of [1, -1]) {
    const A = [0, 2.2, -2.5], B = [0, 0.9, 0];
    cam.cut('final', 1, SHOTS.final(() => A, () => B, { side, landed: () => false }), { hard: true }); run(0.05);
    const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], unit = p => p.map(v => v / Math.hypot(...p));
    const crs = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const fw = unit(R.cam.target.map((v, i) => v - R.cam.pos[i])), rt = unit(crs(fw, R.cam.up)), up = crs(rt, fw), k = Math.tan(R.cam.fov * Math.PI / 360);
    const at = p => { const r = p.map((v, i) => v - R.cam.pos[i]), z = dot(r, fw); return [dot(r, rt) / z / k / (16 / 9), dot(r, up) / z / k]; };
    const [pa, pb] = [at(A), at(B)];
    for (const p of [pa, pb]) assert.ok(Math.abs(p[0]) < 0.8 && Math.abs(p[1]) < 0.6, JSON.stringify(p));
    assert.ok(Math.abs(pa[1] - pb[1]) < 0.6, 'the tilt levels the pair');
  }
});

test('a deliberate turn by hand takes over the brawl camera for a while', () => {
  const cam = new CameraRig({ cam: {} });
  const f = { flying: 0, vx: 0, vy: 0, vz: 0, yaw: 0, state: ST.free, combo: 5, pair: 0 };
  const me = [0, 0.9, 0], foes = ring(6, 4).map(([x, z]) => [x, 0.9, z]);
  const run = (sec, extra = {}) => { for (let i = 0; i < sec * 60; i++) cam.update(1 / 60, 1 / 60, { me, f, foes, lock: null, core: null, aspect: 16 / 9, ...extra }); };
  const turn = () => { const a = cam.yaw + Math.PI / 2; cam.swing([Math.sin(a), 0, Math.cos(a)], 4.5); };
  run(1);
  cam.look(0.01, 0.005); turn(); assert.ok(cam.swingLeft !== 0, 'a tremor leaves automatic swings alone');
  run(2);
  const y0 = cam.yaw, r = cam.right; cam.look(0.5, 0);
  assert.ok(cam.forward[0] * r[0] + cam.forward[2] * r[2] > 0.4, 'looking right turns right');
  const y1 = cam.yaw; turn(); run(1); assert.equal(cam.yaw, y1); assert.notEqual(y1, y0);
  cam.look(0, -3); assert.ok(cam.pitch < 0, 'on the ground the view stays above the floor');
  run(4); within(-cam.pitch * 180 / Math.PI, 15, 28, 'pitch settles back');
  turn(); assert.ok(cam.swingLeft !== 0, 'automatic swings resume');
  run(1, { lock: [0, 0.9, 8] }); const y2 = cam.yaw; cam.look(0.5, 0.2); assert.equal(cam.yaw, y2, 'a locked camera holds its target');
});

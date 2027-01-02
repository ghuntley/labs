// Every combat verb is reachable by touch, and narrow screens frame the fight.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, open } from './harness.mjs';
import { play } from './players.mjs';
import { KITS } from '../../../games/the-matrix/core/vocab.js';
import { project, thumbH } from '../../../games/the-matrix/core/layout.js';
import { TUNE } from '../../../games/the-matrix/combat/tuning.js';
import { MAX_PADS, touchPads, touchFor, touchHint, tapLock, asked } from '../../../games/the-matrix/combat/touch.js';
import { aspectOf, tallness } from '../../../games/the-matrix/combat/camera.js';
import * as ML from '../../../games/the-matrix/combat/melee.js';

const TT = TUNE.touch, LOW = { colliders: [{ box: [0, 0.55, 1.5, 4, 1.1, 0.5] }] };

async function phone(o = { fight: open() }) {
  const h = await setup(o);
  h.g.input.device = 'touch'; h.g.input.assist = o.assist ?? true; h.g.opts.assist = o.assist ?? true; h.g.opts.autoMash = true;
  await h.run(0.05);
  h.pads = () => h.g.ui.touch || h.c.hud.touch;
  // press only what is on screen
  h.press = async (k, wait = 0, kind) => {
    const b = touchFor(h.c, k, kind, h.pads()); assert.ok(b && h.pads().includes(b), `no button for ${k} in ${h.pads()}`);
    await h.tap(b, wait);
  };
  h.hold = async (k, sec) => { assert.ok(h.pads().includes(k), `no button ${k}`); h.g.input.press(k); await h.run(sec); h.g.input.release(k); await h.run(1 / 60); };
  return h;
}
const threaten = async (h, e, move = 'cross') => { h.c.command(e, move); assert.ok(await h.until(() => e.f.tele && e.f.tele.left < 0.4, 3)); };

test('every kit fits in eight buttons, armed or not', async () => {
  for (const kit of [...Object.keys(KITS).filter(k => KITS[k].includes('melee')), ['melee', 'block'], ['guns', 'dodge'], ['melee', 'block', 'dodge', 'counter', 'stopbullets', 'onehand']]) {
    for (const weapon of [undefined, 'rifle']) for (const assist of [true, false]) {
      const h = await phone({ kit, assist, fight: open({ weapon, weapons: weapon ? ['shotgun'] : undefined, asks: 'throw' }) });
      h.g.ui.prompt = { action: 'interact', label: 'Use' }; await h.run(0.05);
      const L = h.c.hud.touch;
      assert.ok(L.length <= MAX_PADS && L.length > 0, `${kit}: ${L}`); assert.equal(new Set(L).size, L.length);
      assert.ok(L.includes('interact'));
      if (h.g.can('melee') || h.c.hud.armed) assert.equal(L[0], 'attack');
      if (h.g.can('dodge')) assert.ok(L.includes('dodge'));
      if (h.g.can('block') && !h.c.hud.armed) assert.ok(L.includes('counter'));
      if (h.g.can('counter')) assert.ok(touchFor(h.c, 'counter', undefined, L), `${kit} can counter`);
      if (h.g.can('focus')) assert.ok(L.includes('focus'));
      if (h.g.can('finisher')) assert.ok(touchFor(h.c, 'special', 'finisher', L));
    }
  }
});

test('buttons hold still while a scripted prompt comes and goes', async () => {
  const h = await phone({ fight: open({ weapon: 'rifle' }) });
  const before = h.pads().join();
  h.g.ui.prompt = { action: 'special', label: 'Stunt' }; await h.run(0.05);
  const during = h.pads(); assert.equal(during.join(), before + ',special');
  h.g.ui.prompt = null; await h.run(0.5); assert.equal(h.pads().join(), during.join());
});

test('strikes, counters, blocks, dodges and grabs work by touch', async () => {
  const h = await phone({ kit: 'trainee', fight: open() }); const e = h.dummy({ hp: 2000 });
  await h.hold('attack', 1); assert.ok(h.c.counts.light >= 2, 'holding keeps striking');
  await h.run(1); await h.press('heavy', 1.5); assert.equal(h.c.counts.heavy, 1);
  e.place([h.p.pos[0], 0, h.p.pos[2] + 1.3]); h.c.interrupt(e);
  await threaten(h, e); await h.press('counter', 2); assert.equal(h.c.counts.counter, 1);
  h.g.input.press('counter'); await h.run(0.4); assert.ok(h.p.f.blocking); h.g.input.release('counter'); await h.run(0.1);
  await h.press('dodge', 1); assert.ok(h.c.counts.dodge >= 1);
  ML.startGrab(h.c, e, h.p); await h.hold('attack', 2.5); assert.equal(h.c.counts.breakFree, 1);
});

test('throws and disarms are reachable without a spare button', async () => {
  let h = await phone({ kit: 'fighter', fight: open() }); h.dummy({ at: [0, 0, 1.9] });
  h.g.setMove(0, -1); await h.press('heavy'); h.g.setMove(0, 0); await h.run(1); assert.equal(h.c.counts.throw, 1);
  h = await phone({ kit: 'fighter', fight: open() }); h.dummy({ type: 'cop', at: [0, 0, 1.6] });
  await h.press('heavy', 1); assert.equal(h.c.counts.disarm, 1);
  // a fight that asks for throws offers them on a button of their own
  h = await phone({ kit: 'fighter', fight: { foes: [{ type: 'thug', at: [0, 0, 1.5], hp: 900, hold: true, wait: 99 }], goal: { throw: 1 } } });
  assert.ok(asked(h.c, 'throw')); await h.run(0.2);
  assert.ok(h.c.hud.prompts.some(q => q.kind === 'throw'));
  await h.press('special', 1.5); assert.equal(h.result, 'done');
});

test('finishers, bullet time and the powers of the One work by touch', async () => {
  let h = await phone(); h.dummy({ hp: 100 }).hp = 10; h.dummy({ at: [8, 0, 8] });
  await h.press('special', 3, 'finisher'); assert.equal(h.c.counts.finisher, 1);
  await h.press('focus', 0.2); assert.ok(h.c.focusing); await h.press('focus', 0.2); assert.ok(!h.c.focusing);
  h = await phone({ kit: 'one', fight: open() }); const e = h.dummy({ type: 'agent', at: [0, 0, 5] }); e.hp = e.maxHp * 0.4;
  await h.press('special', 0, 'absorb'); assert.ok(await h.until(() => !e.alive, 5));
  await h.run(1.5); await h.press('special', 0.6, 'push'); assert.equal(h.of('repel').length, 1);
  h.g.input.press('jump'); await h.run(1); h.g.input.release('jump'); assert.equal(h.p.mode, 'fly');
  await h.run(0.1); assert.ok(h.pads().includes('dodge'));
  h.g.input.press('dodge'); await h.until(() => h.p.mode === 'ground', 5); h.g.input.release('dodge'); assert.equal(h.p.mode, 'ground');
});

test('guns fire, reload, swap and are picked up by touch', async () => {
  const h = await phone({ fight: open({ weapon: 'pistol' }) }); const e = h.dummy({ type: 'soldier', at: [6, 0, -8], hp: 5000 });
  await h.hold('attack', 1); assert.ok(h.p.f.shots > 1 && e.hp < 5000, 'assisted fire finds a target behind');
  await h.press('reload', 1.5); assert.equal(h.p.f.reload, 0);
  h.c.addPickup('shotgun', [0.5, 0, 0.5]); await h.run(0.2);
  await h.press('interact', 0.6); assert.equal(h.p.weapon, 'shotgun');
  await h.press('swap', 0.6); assert.notEqual(h.p.weapon, 'shotgun');
});

test('with a gun in hand, heavy counters, disarms and finishes', async () => {
  let h = await phone({ fight: open({ weapon: 'rifle' }) }); let e = h.dummy({ hp: 2000 });
  assert.ok(!h.pads().includes('counter'));
  await threaten(h, e); await h.press('counter', 1.5); assert.equal(h.c.counts.counter, 1);
  h = await phone({ fight: open({ weapon: 'rifle' }) }); h.dummy({ type: 'cop', at: [0, 0, 1.5] });
  await h.press('heavy', 1.2); assert.equal(h.c.counts.disarm, 1);
  h = await phone({ fight: open({ weapon: 'rifle' }) }); h.dummy({ hp: 100 }).hp = 10;
  await h.press('special', 3, 'finisher'); assert.equal(h.c.counts.finisher, 1);
});

test('a dive may follow a moment after firing stops', async () => {
  const h = await phone({ fight: open({ weapon: 'dual_smg' }) });
  await h.hold('attack', 0.3); await h.run(TT.diveGraceSec - 0.2); await h.press('dodge'); assert.equal(h.p.f.state, 'dive');
  await h.run(4); await h.press('dodge'); assert.equal(h.p.f.state, 'dodge');
});

test('without assists an aim button toggles aiming', async () => {
  const h = await phone({ assist: false, fight: open({ weapon: 'rifle' }) });
  await h.press('aim', 0.2); assert.ok(h.p.f.aiming); await h.press('aim', 0.2); assert.ok(!h.p.f.aiming);
  await h.press('aim', 0.2); h.c.enc.end(); await h.run(0.1); assert.ok(!h.p.f.aimToggle);
});

test('headshot goals are met by assisted fire', async () => {
  const h = await phone({ fight: { weapon: 'pistol', foes: [{ type: 'soldier', n: 3, at: [[0, 0, 10], [3, 0, 11], [-3, 0, 12]], hold: true, wait: 99 }], goal: { headshot: 2 } } });
  h.g.input.press('attack'); assert.ok(await h.until(() => h.result === 'done', 5));
});

test('cover is taken and left by touch, armed or bare-handed', async () => {
  for (const weapon of ['rifle', undefined]) {
    const h = await phone({ set: LOW, fight: open({ weapon }) }); h.dummy({ type: 'soldier', at: [0, 0, 12], hp: 2000 });
    h.g.cam.yaw = 0; await h.run(0.3);
    assert.ok(h.c.hud.prompts.some(q => q.kind === 'cover' && q.action === 'dodge'));
    await h.press('dodge', 0.5); assert.ok(h.p.f.shelter);
    if (weapon) { h.g.input.press('attack'); await h.run(0.3); assert.ok(h.p.f.shelter.peek); h.g.input.release('attack'); await h.run(1); }
    await h.press('dodge', 0.2); assert.ok(!h.p.f.shelter);
  }
});

test('the stick sprints, and dodging onward at a sprint slides', async () => {
  let h = await phone({});
  h.g.input.my = 1; await h.run(TT.runAfterSec - 0.1); assert.ok(!h.p.f.sprinting);
  await h.run(0.6); assert.ok(h.p.f.sprinting);
  h.g.input.tap('dodge'); await h.run(0.1); assert.equal(h.p.f.state, 'slide');
  h.g.input.my = 0; await h.run(1.5); assert.ok(!h.p.f.sprinting);
  // a gentle push never sprints
  h.g.input.my = 0.6; await h.run(2); assert.ok(!h.p.f.sprinting);
  h = await phone({ set: { colliders: [{ box: [1, 3, 20, 0.5, 6, 60] }] } });
  h.g.input.my = 1; await h.run(1.2); h.g.input.tap('jump'); await h.run(0.5); assert.equal(h.of('wallrun').length, 1);
  // keyboards keep their own sprint key
  h = await setup(); h.g.input.my = 1; await h.run(2); assert.ok(!h.p.f.sprinting);
});

test('tapping an opponent locks on and lets go', async () => {
  const h = await phone(); const e = h.dummy({ at: [1, 0, 5] }); await h.run(0.5);
  const at = a => project(h.g, a.chest, 390, 844), [x, y] = at(e);
  assert.ok(!tapLock(h.c, x + 200, y, at));
  assert.ok(tapLock(h.c, x + 10, y, at)); assert.equal(h.p.f.lock, e);
  await h.run(0.5); const [x2, y2] = at(e); assert.ok(tapLock(h.c, x2, y2, at)); assert.equal(h.p.f.lock, null);
});

test('hints name the buttons touch players have', async () => {
  const h = await phone({ fight: open({ weapon: 'rifle' }) });
  h.g.hint('{counter} parries, {heavy} disarms.', 5); await h.run(0.05);
  assert.equal(h.g.ui.hint, '{heavy} parries, {heavy} disarms.');
  assert.equal(h.c.key('counter'), 'Heavy'); assert.equal(h.c.key('attack'), 'Fire');
  h.g.hint('Press {special} for a stunt.', 5); await h.run(0.05); assert.ok(h.pads().includes('special')); assert.match(h.g.ui.hint, /\{special\}/);
  assert.equal(touchHint(h.c, '{sprint} to sprint, {jump} to vault'), 'Push the {move} fully to sprint, {jump} to vault');
  assert.equal(touchHint(h.c, 'Now hold {sprint}.'), 'Now push the {move} fully.');
  h.g.input.namer = a => `<${a}>`; await h.run(0.05); assert.equal(h.g.input.label('counter'), '<heavy>'); assert.equal(h.g.input.label('sprint'), '<move>');
});

test('outside fights an armed hero keeps their buttons, and scripts keep theirs', async () => {
  const h = await phone({ hero: { weapon: 'pistol' } });
  assert.equal(h.g.ui.touch, null); await h.run(TT.roamAfterSec + 0.1);
  assert.ok(h.g.ui.touch.includes('attack'));
  h.g.ui.prompt = { action: 'interact', label: 'Open' }; await h.run(0.05); assert.equal(h.g.ui.touch.at(-1), 'interact');
  h.g.ui.prompt = null;
  const own = h.g.ui.touch = ['crouch']; await h.run(0.2); assert.equal(h.g.ui.touch, own);
  h.g.ui.touch = null; await h.run(TT.roamAfterSec + 0.1); assert.ok(h.g.ui.touch);
  h.g.input.device = 'keys'; await h.run(0.05); assert.equal(h.g.ui.touch, null);
  const k = await phone({}); await k.run(2); assert.equal(k.g.ui.touch, null);
});

// ---------------------------------------------------------------- framing
const TALL = [[390, 844], [820, 1180]];
async function framed(w, hgt, o = {}) { const h = await phone({ fight: open(), ...o }); h.g.aspect = w / hgt; return h; }
const inside = (q, w, hgt, m = 0) => q[2] > 0 && q[0] > w * m && q[0] < w * (1 - m) && q[1] > 0 && q[1] < hgt;

test('the camera reads g.aspect and leaves wide screens alone', async () => {
  assert.equal(aspectOf({ aspect: 0.5 }), 0.5); assert.equal(tallness(16 / 9), 0); assert.equal(tallness(390 / 844), 1);
  const a = await setup({ fight: open() }), b = await setup({ fight: open() }); b.g.aspect = 21 / 9;
  for (const h of [a, b]) { h.dummy({ at: [0, 0, 4] }); h.dummy({ at: [3, 0, 4] }); await h.run(2); }
  assert.deepEqual(a.g.cam.pos, b.g.cam.pos); assert.equal(a.g.cam.fov, b.g.cam.fov);
});

test('upright screens keep a duel and a group in frame, above the thumbs', async () => {
  for (const [w, hgt] of TALL) {
    let h = await framed(w, hgt); const e = h.dummy({ type: 'master', at: [1, 0, 3] }); h.c.lockOn(e); await h.run(2.5);
    for (const a of [h.p, e]) assert.ok(inside(project(h.g, a.chest, w, hgt), w, hgt, 0.12), `duel at ${w}x${hgt}`);
    assert.ok(project(h.g, h.p.pos, w, hgt)[1] < hgt - thumbH(hgt), 'feet clear of the thumbs');
    h = await framed(w, hgt); const L = [[0, 0, 4], [2.2, 0, 4.5], [-2.2, 0, 5]].map(at => h.dummy({ at })); await h.run(3);
    for (const a of [h.p, ...L]) assert.ok(inside(project(h.g, a.chest, w, hgt), w, hgt), `group at ${w}x${hgt}`);
    h = await framed(w, hgt, { fight: open({ weapon: 'rifle' }) }); h.dummy({ type: 'soldier', at: [0, 0, 14] }); await h.run(2);
    assert.ok(inside(project(h.g, h.p.chest, w, hgt), w, hgt, 0.15)); assert.ok(project(h.g, h.p.pos, w, hgt)[1] < hgt - thumbH(hgt) + 20);
  }
});

test('backed against a wall on an upright screen, the hero stays in frame', async () => {
  const [w, hgt] = TALL[0], set = { colliders: [{ box: [0, 2, -1.5, 30, 4, 0.5] }] };
  // the player holds the camera against the wall
  let h = await framed(w, hgt, { set, fight: open({ duel: false }) });
  h.dummy({ at: [-2.5, 0, 2.5] }); h.dummy({ at: [-3, 0, 3.5] });
  await h.run(2, i => { h.g.input.lookX = i % 2 ? 0.001 : -0.001; });
  assert.ok(h.g.cam.curDist < 2); assert.ok(inside(project(h.g, h.p.chest, w, hgt), w, hgt, 0.1), 'hero in frame');
  // left alone, the camera swings along the wall to find room
  h = await framed(w, hgt, { set, fight: open({ duel: false }) });
  const e = h.dummy({ at: [-1.2, 0, 1.6] }); await h.run(3);
  assert.ok(h.g.cam.curDist > 2.5, `room ${h.g.cam.curDist}`);
  for (const a of [h.p, e]) assert.ok(inside(project(h.g, a.chest, w, hgt), w, hgt, 0.05));
});

test('on a wide screen too, an idle camera leaves a post that hides the hero', async () => {
  const h = await phone({ set: { colliders: [{ cyl: [0, 0, -2.5, 0.2, 6] }] }, fight: open({ duel: false }) });
  h.dummy({ at: [0, 0, 2.5] }); await h.run(3);
  assert.ok(h.g.cam.curDist > 3 && h.g.world.clear(h.g.cam.pos, h.p.chest, 'cam'), `room ${h.g.cam.curDist}`);
});

test('a grab is seen from the side', async () => {
  for (const [w, hgt] of [[1280, 720], TALL[0]]) {
    const h = await framed(w, hgt), e = h.foe({ type: 'master', at: [0, 0, 1.2] }); await h.run(0.05);
    ML.startGrab(h.c, e, h.p); await h.run(0.8);
    const [p, q] = [h.p, e].map(a => project(h.g, a.chest, w, hgt));
    assert.ok(inside(p, w, hgt) && inside(q, w, hgt)); assert.ok(Math.abs(p[0] - q[0]) > hgt * (w > hgt ? 0.12 : 0.05), `apart ${p[0] - q[0]}`);
  }
});

test('cinematic inserts keep both fighters in an upright frame', async () => {
  const [w, hgt] = TALL[0], h = await framed(w, hgt); const e = h.dummy({ at: [0, 0, 1.4] }); await h.run(1);
  for (let i = 0; i < 2; i++) {
    assert.ok(h.c.cine(h.p, e, { force: true, dur: 1 }));
    for (let k = 0; k < 4; k++) { await h.run(0.2); for (const a of [h.p, e]) assert.ok(inside(project(h.g, a.chest, w, hgt), w, hgt, 0.05)); }
    await h.run(1);
  }
});

test('on touch the camera brings opponents round from behind', async () => {
  for (const weapon of [undefined, 'rifle']) {
    const h = await framed(390, 844, { fight: open({ weapon, duel: false }) });
    const e = h.dummy({ type: weapon ? 'soldier' : 'thug', at: [3, 0, weapon ? -10 : -5] });
    assert.ok(await h.until(() => inside(project(h.g, e.chest, 390, 844), 390, 844), 6), `found with ${weapon || 'fists'}`);
  }
});

test('a player with only touch buttons wins fights on an upright screen', async () => {
  const ch = (weapon, foes) => ({ id: 't', lines: {}, beats: [{ id: 'b', set: 'construct', async run(g) { g.hero('neo', [0, 0, 0, 0], { kit: 'hero', weapon }); await g.fight({ foes }); } }] });
  for (const c of [ch(undefined, [{ type: 'thug', n: 3, at: [[-3, 0, 6], [3, 0, 6], [0, 0, -6]] }]), ch('dual_pistol', [{ type: 'cop', n: 3, at: [[-4, 0, 12], [6, 0, -10], [10, 0, 2]] }])]) {
    const r = await play(c, 'touch', { aspect: 390 / 844, limit: 90, difficulty: 0 });
    assert.ok(r.won, `won in ${r.time}`); assert.deepEqual(r.missed, {});
  }
});

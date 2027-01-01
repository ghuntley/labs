// Movement, forgiveness and combat timing, checked in code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { T, F, ROLES, FOES, gravity, jumpV } from '../../games/inception/js/tuning.js';
import { Solids, makeBody, moveBody, walk, setGravity, stuck, unstick, getU, getV, setUV } from '../../games/inception/js/physics.js';
import { Hero, noInput } from '../../games/inception/js/hero.js';
import { toU, toV, wX, wY, UX, UY } from '../../games/inception/js/util.js';

const DT = 1 / T.stepHz;
const box = (x0, y0, x1, y1, o = {}) => ({ x0, y0, x1, y1, ...o });
const floor = (x0 = -50, x1 = 50) => box(x0, -10, x1, 0);

function rig(boxes = [floor()], { x = 0, y = 0, role = 0, foes = [] } = {}) {
  const S = new Solids(boxes), h = new Hero(role), env = { S, foes, gmul: 1 };
  h.place(x, y);
  const r = { S, h, env, ev: [] };
  r.step = (o = {}, n = 1) => { for (let i = 0; i < n; i++) { h.update(DT, { ...noInput(), ...o }, env); r.ev.push(...h.out.splice(0)); } return r; };
  r.secs = (s, o = {}) => r.step(o, Math.round(s / DT));
  r.saw = t => r.ev.filter(e => e.type === t);
  r.step({}, 5); r.ev.length = 0;
  return r;
}
const without = (flag, fn) => { F[flag] = false; try { fn(); } finally { F[flag] = true; } };

test('gravity frames round-trip', () => {
  for (let g = 0; g < 4; g++) {
    assert.equal(wX(g, toU(g, 3, -7), toV(g, 3, -7)), 3);
    assert.equal(wY(g, toU(g, 3, -7), toV(g, 3, -7)), -7);
  }
});

test('running reaches full speed and stops inside the tuned times', () => {
  const r = rig();
  r.step({ x: 1 }); assert.ok(getU(r.h.b) > 0, 'moves on the first step');
  r.secs(T.accelS, { x: 1 }); assert.ok(Math.abs(getU(r.h.b) - T.runMps) < 1e-6);
  r.secs(T.stopS + DT); assert.equal(getU(r.h.b), 0);
  r.secs(0.2, { x: 1 }); r.secs(T.accelS / T.turnMul + DT, { x: -1 });
  assert.ok(getU(r.h.b) < 0, 'turning around is quicker than starting');
});

function apex(r, hold) {
  let top = 0, t = 0, tTop = 0; const y0 = r.h.fy;
  r.step({ jumpP: true, jump: true });
  for (let i = 0; i < 200 && !r.h.b.ground; i++) {
    t += DT; r.step({ jump: t < hold });
    if (r.h.fy - y0 > top) { top = r.h.fy - y0; tTop = t; }
  }
  return { top, tTop, t };
}

test('a held jump reaches the designed height; a tap is a short hop; falling is faster', () => {
  assert.ok(Math.abs(jumpV() ** 2 / (2 * gravity()) - T.jumpHeightM) < 1e-9);
  const full = apex(rig(), 9), hop = apex(rig(), 0);
  assert.ok(Math.abs(full.top - T.jumpHeightM) < 0.35, `apex ${full.top}`);
  assert.ok(Math.abs(full.tTop - T.jumpApexS) < 0.08, `time to apex ${full.tTop}`);
  assert.ok(hop.top < full.top * 0.6 && hop.top > 0.6, `hop ${hop.top}`);
  assert.ok(full.t - full.tTop < full.tTop, 'descent is shorter than ascent');
});

function offLedge(delay) {
  const r = rig([floor(-20, 0)], { x: -1 });
  while (r.h.b.ground) r.step({ x: 1 });
  r.secs(delay, { x: 1 });
  r.step({ x: 1, jumpP: true, jump: true });
  return r.saw('jump')[0];
}
test('coyote time forgives a late jump', () => {
  assert.equal(offLedge(T.coyoteMs / 1000 - 0.05).air, false);
  assert.equal(offLedge(T.coyoteMs / 1000 + 0.06).air, true);
  without('coyote', () => assert.equal(offLedge(0.05).air, true));
});

function earlyJump(lead) {
  const r = rig();
  r.h.place(0, 6); r.h.air = 0;
  while (r.h.fy > 0 && -getV(r.h.b) * lead < r.h.fy) r.step();
  r.step({ jumpP: true, jump: true });
  r.secs(lead + 0.15, { jump: true });
  return r.saw('jump').length;
}
test('an early jump press is buffered until landing', () => {
  assert.equal(earlyJump(T.jumpBufferMs / 1000 - 0.05), 1);
  assert.equal(earlyJump(T.jumpBufferMs / 1000 + 0.12), 0);
  without('jumpBuffer', () => assert.equal(earlyJump(0.08), 0));
  // with an air jump in hand, a press just above the floor still spends the ground jump
  const r = rig(); r.h.place(0, 5);
  while (r.h.fy > 0.8) r.step();
  r.step({ jumpP: true, jump: true }); r.secs(0.1, { jump: true });
  assert.equal(r.saw('jump')[0].air, false); assert.equal(r.h.air, T.airJumps);
});

test('one air jump, refilled on landing', () => {
  const r = rig();
  r.step({ jumpP: true, jump: true }); r.secs(0.3, { jump: true });
  r.step({ jumpP: true, jump: true }); r.secs(0.3, { jump: true });
  r.step({ jumpP: true, jump: true });
  assert.deepEqual(r.saw('jump').map(e => e.air), [false, true]);
  r.secs(2); assert.equal(r.h.air, T.airJumps);
});

test('small steps are walked up, near-miss ledges are caught and corners nudge aside', () => {
  const r = rig([floor(), box(3, 0, 10, 0.35)]);
  r.secs(1, { x: 1 }); assert.ok(r.h.x > 5 && Math.abs(r.h.fy - 0.35) < 0.01);
  const wall = rig([floor(), box(3, 0, 10, 1)]);
  wall.secs(1, { x: 1 }); assert.ok(wall.h.x < 3);

  const ledge = () => { const q = rig([floor(0, 20)]); q.h.place(-0.5, -0.4); q.secs(0.3, { x: 1 }); return q; };
  const c = ledge(); assert.ok(c.h.b.ground && Math.abs(c.h.fy) < 0.01, 'caught the ledge');
  without('ledgeCatch', () => assert.ok(ledge().h.fy < -1));

  const corner = () => { const q = rig([floor(), box(0.2, 2.6, 6, 4)]); q.step({ jumpP: true, jump: true }); q.secs(0.35, { jump: true }); return q; };
  assert.ok(corner().h.fy > 2, 'slid past the corner');
  without('cornerNudge', () => assert.ok(corner().h.fy < 1));
});

test('bodies fall and walk in all four directions', () => {
  const S = new Solids([box(-12, -12, 12, -10), box(-12, 10, 12, 12), box(-12, -10, -10, 10), box(10, -10, 12, 10)]);
  for (let g = 0; g < 4; g++) {
    const b = makeBody(0, 0, g);
    for (let i = 0; i < 180; i++) { walk(b, 0, DT); moveBody(S, b, DT); }
    assert.ok(b.ground, `landed under g=${g}`);
    assert.ok(Math.abs(-(b.x * UX[g] + b.y * UY[g]) - (10 - b.hh)) < 0.01);
    const x0 = b.x, y0 = b.y;
    for (let i = 0; i < 30; i++) { walk(b, 1, DT); moveBody(S, b, DT); }
    assert.ok(toU(g, b.x - x0, b.y - y0) > 3);
    setGravity(S, b, (g + 1) % 4); assert.ok(!stuck(S, b));
  }
  const b = makeBody(0, -10.2); assert.ok(unstick(S, b) && !stuck(S, b));
});

test('one-way ledges pass from below, hold from above and let go on demand', () => {
  const r = rig([floor(), box(-3, 1.7, 3, 2, { one: 0 })]);
  r.env.canDrop = () => true;
  r.step({ jumpP: true, jump: true }); r.secs(1.2, { jump: true });
  assert.ok(Math.abs(r.h.fy - 2) < 0.01);
  r.step({ y: -1, jumpP: true }); r.secs(1);
  assert.ok(Math.abs(r.h.fy) < 0.01);
});

test('fast bodies do not tunnel and rays stop at walls', () => {
  const S = new Solids([box(5, -5, 5.1, 5)]);
  const b = makeBody(0, 0); setUV(b, 60, 0);
  for (let i = 0; i < 10; i++) { setUV(b, 60, 0); moveBody(S, b, 0.05); }
  assert.ok(b.x < 5);
  assert.ok(Math.abs(S.ray(0, 0, 1, 0, 20) - 5) < 1e-6);
  assert.ok(!S.clear(0, 0, 10, 0) && S.clear(0, 0, 4, 0));
});

test('the three-hit combo chains, buffers and resets', () => {
  const r = rig();
  for (let i = 0; i < 4; i++) { r.step({ strikeP: true }); r.secs(0.25); }
  assert.deepEqual(r.saw('swing').map(e => e.n), [0, 1, 2, 0]);
  r.secs(1 + T.comboWindowS); r.step({ strikeP: true });
  assert.equal(r.saw('swing').at(-1).n, 0);
  // a press during the first swing's wind-up is remembered
  const q = rig(); q.step({ strikeP: true }); q.step({ strikeP: true }); q.secs(0.3);
  assert.equal(q.saw('swing').length, 2);
  assert.ok(T.strikes[0].activeS / 2 < 0.05, 'the blow lands almost at once');
});

test('strikes turn toward and close on a nearby foe', () => {
  const r = rig(undefined, { foes: [{ id: 1, x: -2.2, y: 0.85 }] });
  r.step({ strikeP: true }); r.secs(0.1);
  assert.equal(r.h.face, -1); assert.deepEqual(r.saw('strike')[0].hits, [1]);
  const q = rig(undefined, { foes: [{ id: 2, x: 3.4, y: 0.85 }] });
  q.step({ strikeP: true }); q.secs(0.15);
  assert.deepEqual(q.saw('strike')[0].hits, [2]);
});

test('dodging through a blow is a perfect dodge; dodges cancel strikes', () => {
  const r = rig();
  r.step({ strikeP: true }); r.step({ dashP: true });
  assert.equal(r.h.st, 'dash');
  r.h.cd.skill = 5;
  assert.equal(r.h.hurt(20, 5, 1, 'x'), false);
  r.step(); assert.equal(r.saw('perfect').length, 1);
  assert.equal(r.h.cd.dash, 0); assert.ok(r.h.cd.skill <= 3);
  r.secs(1);
  assert.equal(r.h.hurt(20, 5, 1, 'x'), true);
  assert.equal(r.h.hurt(20, 5, 1, 'x'), false, 'mercy frames');
  r.secs(T.mercyS + 0.05);
  assert.equal(r.h.hurt(20, 5, 1, 'x'), true);
});

test('one blow cannot fell a healthy thief, and health returns out of combat', () => {
  const r = rig();
  r.h.hurt(999, 5, 1, 'x'); assert.equal(r.h.hp, 1);
  r.secs(T.regenDelayS - 0.1); assert.equal(r.h.hp, 1);
  r.secs(1.1); assert.ok(Math.abs(r.h.hp - (1 + T.regenPerS)) < 0.5);
  r.h.hurt(999, 5, 1, 'Subsecurity'); r.step();
  assert.equal(r.h.st, 'dead'); assert.equal(r.saw('down')[0].cause, 'Subsecurity');
});

test('skills and totems respect cooldowns and say no out loud', () => {
  ROLES.forEach((R, i) => {
    const r = rig(undefined, { role: i });
    r.step({ skillP: true }); r.secs(0.5); r.step({ skillP: true });
    assert.equal(r.saw('skill').length, 1); assert.equal(r.saw('deny')[0].what, 'skill');
    r.secs(R.cd); r.step({ skillP: true }); assert.equal(r.saw('skill').length, 2);
  });
  const r = rig(); r.step({ totemP: true }); r.step({ totemP: true });
  assert.equal(r.saw('totem').length, 1); assert.equal(r.saw('deny')[0].what, 'totem');
});

test('every attack is telegraphed long enough to answer', () => {
  for (const [k, D] of Object.entries(FOES)) { assert.ok(D.wind >= 0.4, k); assert.ok(D.rec > T.strikes[0].recS, k); }
  assert.ok(T.hurtHalfWM < T.bodyHalfWM && T.hurtHalfHM < T.bodyHalfHM, 'hurtbox is kinder than the body');
  assert.ok(T.dashIFramesS >= T.dashS);
});

test('movement holds its shape at 30, 60 and 144 steps a second', () => {
  const measure = hz => {
    const S = new Solids([floor()]), h = new Hero(0), env = { S, foes: [] }, dt = 1 / hz;
    h.place(0, 0);
    const go = (s, o) => { for (let i = 0; i < Math.round(s * hz); i++) h.update(dt, { ...noInput(), ...o }, env); };
    go(0.2, {}); go(1, { x: 1 });
    const x = h.x; let top = 0;
    h.update(dt, { ...noInput(), jumpP: true, jump: true }, env);
    for (let i = 0; i < hz; i++) { h.update(dt, { ...noInput(), jump: true }, env); top = Math.max(top, h.fy); }
    return { x, top };
  };
  const base = measure(60);
  for (const hz of [30, 144]) { const m = measure(hz); assert.ok(Math.abs(m.x - base.x) < 0.25, `${hz}Hz run ${m.x}`); assert.ok(Math.abs(m.top - base.top) < 0.25, `${hz}Hz jump ${m.top}`); }
});

test('queued presses are dropped on pause and on death', () => {
  const r = rig();
  r.step({ strikeP: true }); r.step({ strikeP: true });
  r.h.clearInput(); r.secs(0.5);
  assert.equal(r.saw('swing').length, 1);
});

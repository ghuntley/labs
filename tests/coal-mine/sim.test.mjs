import test from 'node:test';
import assert from 'node:assert/strict';
import { Shift, berth } from '../../games/coal-mine/js/sim.js';
import { Bot, run } from '../../games/coal-mine/js/bot.js';
import { Crew } from '../../games/coal-mine/js/crew.js';
import { T, F } from '../../games/coal-mine/js/tuning.js';
import * as M from '../../games/coal-mine/js/mine.js';
import * as P from '../../games/coal-mine/js/pit.js';
import * as C from '../../games/coal-mine/js/coal.js';
import * as K from '../../games/coal-mine/js/pack.js';
import { fresh, validSave } from '../../games/coal-mine/js/career.js';
import { LINES, line } from '../../games/coal-mine/js/lines.js';

const dt = T.stepSec;
function shift(save = {}, seed = 3) {
  const log = [];
  const g = new Shift({ save: { ...fresh(), ...save }, seed, fx: (t, d) => log.push({ t, ...d }) });
  g.log = log;
  g.saw = (t) => log.filter((e) => e.t === t);
  return g;
}
const idle = (g, sec, inp = {}) => { for (let i = 0; i < Math.round(sec / dt); i++) g.step({ mx: 0, mz: 0, ...inp }, dt); };
const put = (g, x, z, yaw = 0) => Object.assign(g.p, { x, z, y: M.floorAt(x, z), yaw, vx: 0, vz: 0 });
const atFace = (g, i = 0, out = 1.3) => { const f = M.FACES[i]; put(g, f.x + f.nx * out, f.z + f.nz * out, Math.atan2(f.nx, f.nz)); };
function load(g, shapes, grade = 0) {
  for (const shape of shapes) { const s = K.findSpot(g.pack, shape); assert.ok(s); K.place(g.pack, C.encode({ shape, grade }), s.o, s.x, s.y); }
  g.refresh();
  return g.load.kg;
}
function swing(g, charge, aim) {
  const h = g.hew;
  const c = aim || g.cleat(h.slot);
  h.u = h.aimU = c.u; h.v = h.aimV = c.v;
  g.press('work');
  let n = 0;
  while (h.phase === 'lift' && h.charge < charge && n++ < 600) g.step({ work: true }, dt);
  while (h.phase !== 'recover' && h.phase !== 'hang' && h.phase !== 'lodged' && n++ < 900) g.step({}, dt);
  const hit = g.saw('hit').at(-1);
  idle(g, T.recoverSec + 0.3);
  return hit;
}

test('the plan of the workings is connected and every face is reachable', () => {
  for (const f of M.FACES) {
    const x = f.x + f.nx * 1.2, z = f.z + f.nz * 1.2;
    assert.ok(M.sdf(x, z) < -T.bodyRadiusM, `stand at face ${f.id}`);
    const pts = M.pathTo(M.SPAWN.x, M.SPAWN.z, x, z);
    let [ax, az] = [M.SPAWN.x, M.SPAWN.z];
    for (const [bx, bz] of pts) {
      for (let i = 0; i <= 10; i++) assert.ok(M.sdf(ax + ((bx - ax) * i) / 10, az + ((bz - az) * i) / 10) < 0, `path to face ${f.id}`);
      [ax, az] = [bx, bz];
    }
    assert.ok(f.y < 0, 'the coal is always downhill');
  }
  for (const s of M.SLOTS) assert.ok(M.sdf(s.dx, s.dz) < 0);
  for (const [name, s] of Object.entries(M.STATIONS)) {
    const q = M.collide({ x: s.use[0], z: s.use[1] }, T.bodyRadiusM);
    assert.ok(Math.hypot(q.x - s.use[0], q.z - s.use[1]) < 0.3, name);
  }
  for (const s of M.SLOTS) for (const sh of C.SHAPES) {
    const b = berth(s.id, C.encode({ shape: sh.id, grade: 0 }));
    assert.ok(b.w <= 1.18 && b.v + b.h / 2 < M.FACES[s.face].h && b.v - b.h / 2 > 0);
  }
});

test('a scripted collier hews, packs, hauls and is paid', () => {
  const g = shift();
  const bot = new Bot(g, { face: 0, kg: 14 });
  assert.ok(run(g, bot, 240, (g) => g.stats.loads > 0));
  for (const t of ['squareup', 'lift', 'hit', 'hang', 'break', 'heaved', 'pack', 'stow', 'packed', 'unload', 'paid']) assert.ok(g.saw(t).length, t);
  assert.ok(g.time > 45, `the first load should take real labour, took ${g.time}`);
  assert.ok(g.stats.swings >= 10);
  assert.ok(g.save.scrip > 0 && g.save.kg >= 14 && validSave(g.save));
  assert.equal(g.world.kg, Math.round(g.stats.kg * 10));
});

test('the same seed plays the same shift', () => {
  const play = () => { const g = shift({}, 9); run(g, new Bot(g, { face: 1 }), 90); return JSON.stringify([g.stats, g.world, g.p]); };
  assert.equal(play(), play());
});

test('every district can be worked and hauled home', () => {
  for (const face of [3, 5, 6, 8]) {
    const g = shift({ kg: 400, loads: 5, pick: 2, harness: 2, frame: 1, boots: 1 });
    atFace(g, face, 2);
    const bot = new Bot(g, { face, kg: 5 });
    assert.ok(run(g, bot, 300, (g) => g.stats.loads > 0), `face ${face} stuck at ${g.p.x},${g.p.z} ${g.mode}`);
  }
});

test('strike quality follows the release, and the cleat pays more', (t) => {
  F.lodging = false; F.dulling = false; t.after(() => { F.lodging = F.dulling = true; });
  const one = (charge, off) => {
    const g = shift(); atFace(g); g.enterFace(0); g.target(0);
    const c = g.cleat(0), b = berth(0, g.world.slots[0][0]);
    const far = b.cells.reduce((a, q) => (Math.hypot(q.u - c.u, q.v - c.v) > Math.hypot(a.u - c.u, a.v - c.v) ? q : a));
    return swing(g, charge, off ? far : c);
  };
  const perfect = one(0.8), clean = one(0.72), fair = one(0.5), weak = one(0.15), off = one(0.72, true);
  assert.deepEqual([perfect.q, clean.q, fair.q, weak.q], ['perfect', 'clean', 'fair', 'weak']);
  assert.ok(perfect.dmg > clean.dmg && clean.dmg > fair.dmg && fair.dmg > weak.dmg);
  assert.ok(clean.cleat && !off.cleat && clean.dmg > off.dmg);
  assert.equal(clean.dmg, T.dmgClean * T.cleatMult);
  assert.equal(off.dmg, T.dmgClean);
});

test('the clean window and recovery last as long as tuned', () => {
  const g = shift(); atFace(g); g.enterFace(0);
  g.press('work');
  let t = 0, open = 0;
  while (g.hew.charge < T.cleanTo) { g.step({ work: true }, dt); t += dt; if (g.hew.charge >= T.cleanFrom) open += dt; }
  assert.ok(Math.abs(t - T.liftSec * T.cleanTo) < 2 * dt);
  assert.ok(open > 0.15, 'a human can hit the window');
  g.step({}, dt);
  assert.equal(g.hew.phase, 'down');
  let d = 0; while (g.hew.phase === 'down') { g.step({}, dt); d += dt; }
  assert.ok(Math.abs(d - T.downswingSec) < 2 * dt);
});

test('an early press is remembered briefly, and only briefly', () => {
  for (const [early, want] of [[0.15, 'lift'], [0.5, 'ready']]) {
    const g = shift(); atFace(g); g.enterFace(0);
    Object.assign(g.hew, { phase: 'recover', t: T.recoverSec - early, rec: T.recoverSec, stop: 0 });
    g.press('work');
    idle(g, early + 0.05, { work: true });
    assert.equal(g.hew.phase, want);
  }
});

test('overholding strains, rock glances, a lodged pick can be wrenched free', () => {
  const g = shift(); atFace(g); g.enterFace(0);
  g.press('work');
  idle(g, T.liftSec + T.overholdSec + 0.4, { work: true });
  assert.equal(g.saw('hit')[0].q, 'strained');
  idle(g, 1);
  swing(g, 0.75, { u: 0.6, v: 2.2 });
  assert.equal(g.saw('glance').length, 1);
  Object.assign(g.hew, { phase: 'lodged', wrench: T.wrenches, t: 0, side: 0 });
  for (let i = 0; i < T.wrenches; i++) { idle(g, 0.3, { mx: i % 2 ? -1 : 1 }); }
  assert.equal(g.saw('freed').length, 1);
});

test('walking into the face does not drag the aim away', () => {
  const g = shift(); atFace(g);
  idle(g, 0.1, { mz: 1 });
  g.press('work');
  const v = g.hew.aimV;
  idle(g, 0.5, { mz: 1 });
  assert.equal(g.hew.aimV, v);
  idle(g, 0.05);
  idle(g, 0.2, { mz: 1 });
  assert.ok(g.hew.aimV > v);
});

test('heavier loads walk slower and tire faster', () => {
  const walk = (shapes) => {
    const g = shift({ loads: 3 }); g.assist.steady = true;
    put(g, 0.3, -16, Math.PI); load(g, shapes);
    idle(g, 4, { mz: 1, camYaw: Math.PI });
    return g;
  };
  const empty = walk([]), mid = walk([20]), heavy = walk([20, 26]);
  assert.ok(empty.stats.walked > mid.stats.walked && mid.stats.walked > heavy.stats.walked);
  assert.ok(heavy.stats.walked < empty.stats.walked * 0.6);
  assert.ok(heavy.p.wind < empty.p.wind);
  assert.ok(heavy.speedCap() >= T.minSpeedMps);
});

test('an empty collier starts and stops promptly', () => {
  const g = shift();
  idle(g, T.startSec + 0.05, { mz: 1, camYaw: 0 });
  assert.ok(g.p.speed > T.walkMps * 0.95);
  idle(g, T.stopSec + 0.05);
  assert.equal(g.p.speed, 0);
});

test('bracing rights a tipping load; neglect spills it', () => {
  const make = () => { const g = shift({ loads: 3 }); put(g, 0.3, -12, Math.PI); load(g, [20, 9, 4]); g.p.mercy = 0; g.p.lean = 0.7; return g; };
  const a = make(); idle(a, 0.6, { braceL: true });
  assert.ok(a.p.lean < 0.4);
  const b = make(); const before = b.load.count;
  idle(b, 2, { braceR: true });
  assert.equal(b.mode, 'fall');
  assert.ok(b.load.count < before && b.world.drops.length === before - b.load.count);
  assert.ok(b.saw('fall')[0].why);
  idle(b, T.fallSec + T.riseSec);
  assert.equal(b.mode, 'walk');
  assert.ok(b.p.mercy > 0);
  // spilled coal can be fetched again
  const bot = new Bot(b, { kg: 999 });
  assert.ok(run(b, bot, 30, (g) => g.load.count === before));
});

test('careful bracing gets a full load home; a lopsided one pulls sideways', () => {
  for (let seed = 1; seed <= 3; seed++) {
    const g = shift({ loads: 3 }, seed); atFace(g, 1, 2); load(g, [20, 9]);
    const bot = new Bot(g); bot.phase = 'home';
    assert.ok(run(g, bot, 120, (g) => g.stats.loads > 0));
    assert.equal(g.stats.falls, 0);
  }
  const g = shift({ loads: 3, frame: 1 }); put(g, 0.3, -14, Math.PI);
  K.place(g.pack, C.encode({ shape: 26, grade: 0 }), 1, 3, 0); g.refresh();
  assert.ok(g.load.cx > 0.3);
  idle(g, 1.5, { mz: 1, camYaw: Math.PI });
  assert.ok(g.p.lean > 0.05);
});

test('held jobs need holding, accept taps, and can be abandoned', () => {
  const make = () => { const g = shift(); g.loose.push(C.encode({ shape: 20, grade: 0 })); g.discard(0); idle(g, 0.1); assert.equal(g.focus.kind, 'lump'); return g; };
  let g = make();
  g.press('work'); idle(g, 0.05, { work: true }); idle(g, 3);
  assert.equal(g.mode, 'walk');
  g.press('work'); idle(g, 0.5, { work: true }); idle(g, 0.1, { mz: 1 });
  assert.equal(g.mode, 'walk');
  g = make();
  for (let i = 0; i < 20 && g.mode !== 'pack'; i++) { g.press('work'); idle(g, 0.05, { work: true }); idle(g, 0.2); }
  assert.equal(g.mode, 'pack');
  g = make(); g.assist.autoHold = true; g.press('work'); idle(g, 5);
  assert.equal(g.mode, 'pack');
  g.closePack();
  assert.equal(g.world.drops.length, 1, 'unstowed coal goes back on the floor');
});

test('knapping, splitting, resting, tea and the grindstone', () => {
  const g = shift(); g.assist.autoHold = true;
  g.loose.push(C.encode({ shape: 26, grade: 1, dirt: 1 })); g.discard(0); idle(g, 0.1);
  g.press('alt'); idle(g, 3);
  assert.equal(C.decode(g.world.drops[0][1]).dirt, 0);
  idle(g, 0.1); g.press('alt'); idle(g, 3);
  assert.equal(g.world.drops.length, 2);
  g.world.drops.length = 0;
  load(g, [20]);
  g.press('frame'); idle(g, 2);
  assert.ok(g.dropped && g.carried === 0);
  g.press('frame'); idle(g, 3);
  assert.ok(!g.dropped && g.carried > 0);
  g.press('tea'); assert.equal(g.mode, 'walk');
  g.p.wind = 10; g.press('tea'); idle(g, 2.5);
  assert.ok(g.p.wind > 70 && g.brews === 0);
  put(g, ...M.STATIONS.stone.use); g.edge = 0.3; idle(g, 0.1);
  assert.equal(g.focus.kind, 'stone');
  g.press('work'); idle(g, 4);
  assert.equal(g.edge, 1);
});

test('pay, promotion, gates and the store', () => {
  const g = shift({ kg: 30 }); g.assist.autoHold = true;
  const gate = M.GATES[0];
  const push = () => { put(g, gate.x - gate.ux * 2, gate.z - gate.uz * 2); idle(g, 3, { mz: 1, camYaw: Math.atan2(-gate.ux, -gate.uz) }); return (g.p.x - gate.x) * gate.ux + (g.p.z - gate.z) * gate.uz; };
  assert.ok(push() < 0 && g.saw('gate').length);
  load(g, [26, 20]);
  put(g, ...M.STATIONS.scale.use); idle(g, 0.1);
  g.press('work'); idle(g, 8);
  const paid = g.saw('paid')[0];
  assert.equal(paid.pay, paid.base + paid.bonus - paid.levy);
  assert.equal(g.saw('promoted')[0].rank, 1);
  assert.ok(push() > 1);
  put(g, ...M.STATIONS.store.use); idle(g, 0.1);
  g.press('work'); assert.equal(g.mode, 'shop');
  g.save.scrip = 100;
  assert.ok(g.purchase('frame'));
  assert.equal(g.pack.tier, 1);
  assert.equal(g.save.scrip, 40);
  g.closeMenu(); assert.equal(g.mode, 'walk');
});

test('the Company crew works the same pit and can be helped', () => {
  const g = shift({ kg: 50, loads: 3 });
  const crew = new Crew(g, 7);
  const tick = (sec, until) => { for (let i = 0; i < sec * 60; i++) { crew.fill(3); crew.update(dt); g.mates = crew.list; g.step({}, dt); if (until?.()) return true; } return false; };
  tick(1);
  const m = crew.list.find((m) => m.state === 'home');
  assert.ok(m);
  m.willFall = false;
  put(g, m.x + 0.5, m.z); tick(0.1);
  assert.equal(g.focus.kind, 'help');
  g.press('work');
  const z0 = g.p.z;
  tick(12);
  assert.ok(g.p.z > z0 + 5, 'walks alongside');
  assert.ok(g.saw('share').some((e) => e.why === 'shoulder'));
  g.press('work');
  m.state = 'down'; m.t = 0; m.act = 'fall'; tick(0.1);
  g.assist.autoHold = true; g.press('work'); tick(1.5);
  assert.equal(crew.helpUp(g.saw('helpup')[0].id), m);
  put(g, 0, 3);
  assert.ok(tick(400, () => g.works >= 1), 'crew fills a wagon');
  for (const o of crew.list) assert.ok(M.sdf(o.x, o.z) < 0.1);
  assert.ok(P.faceOpen(g.world, 0), 'the first face is left for the newcomer');
});

test('crew works change the going', () => {
  const r = M.ROADS.find((r) => r.surf === M.SURF.mud), x = (r.A[0] + r.B[0]) / 2, z = (r.A[2] + r.B[2]) / 2;
  assert.equal(M.surfaceAt(x, z, 0), M.SURF.mud);
  assert.equal(M.surfaceAt(x, z, 1), M.SURF.plank);
  const s = M.ROADS.find((r) => r.surf === M.SURF.steps);
  const g = shift({ kg: 400, loads: 3 }); g.world.wagons = g.wagonsSeen = 3;
  put(g, s.B[0] - s.ux, s.B[2] - s.uz); load(g, [26]);
  idle(g, 1, { mz: 1, camYaw: Math.atan2(s.ux, s.uz) });
  assert.equal(g.act, 'ride');
});

test('random mashing never breaks the simulation', () => {
  const g = shift({ kg: 400, loads: 3 }), r = C.rng(4);
  atFace(g, 3); load(g, [20, 9]);
  const acts = ['work', 'work', 'work', 'use', 'alt', 'pack', 'frame', 'tea', 'next', 'back'];
  let inp = {};
  for (let i = 0; i < 60 * 120; i++) {
    if (i % 20 === 0) inp = { mx: Math.round(r() * 2 - 1), mz: Math.round(r() * 2 - 0.6), camYaw: r() * 6, work: r() < 0.6, braceL: r() < 0.2, braceR: r() < 0.2 };
    if (r() < 0.05) g.press(acts[Math.floor(r() * acts.length)]);
    if (g.mode === 'pack') { g.autoStow(); g.closePack(); }
    g.closeMenu();
    g.step(inp, dt);
    assert.ok(Number.isFinite(g.p.x + g.p.z + g.p.lean + g.p.wind));
    assert.ok(g.p.wind >= 0 && g.p.wind <= 100 && Math.abs(g.p.lean) <= 1.2);
  }
  assert.ok(M.sdf(g.p.x, g.p.z) < 0);
});

test('every remark the interface asks for exists', async () => {
  const { readFileSync } = await import('node:fs');
  const src = ['ui/hud.js', 'main.js'].map((f) => readFileSync(new URL(`../../games/coal-mine/js/${f}`, import.meta.url), 'utf8')).join('');
  const asked = [...src.matchAll(/remark\('(\w+)'/g)].map((m) => m[1]);
  assert.ok(asked.length > 20);
  for (const k of asked) assert.ok(LINES[k], k);
  assert.notEqual(line('haul', () => 0), line('haul', () => 0));
});

test('tapping also levers a loose lump out', () => {
  const g = shift(); atFace(g); g.enterFace(0);
  g.world.slots[g.hew.slot][1] = 5;
  swing(g, 0.8);
  assert.equal(g.hew.phase, 'hang');
  idle(g, 1);
  assert.equal(g.saw('break').length, 0);
  for (let i = 0; i < 30 && !g.saw('break').length; i++) { g.press('work'); idle(g, 0.2); }
  assert.equal(g.saw('break').length, 1);
});

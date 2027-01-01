import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../games/bloodcraft/src/realm.js';
import * as H from '../../games/bloodcraft/src/hero.js';
import { Game, JUMP_V } from '../../games/bloodcraft/src/game.js';
import { Pilot } from '../../games/bloodcraft/src/pilot.js';
import { CLASSES, QUESTS, NPCS, NODES, itemName } from '../../games/bloodcraft/src/data.js';
import { T } from '../../games/bloodcraft/src/tuning.js';
import { stick } from '../../games/bloodcraft/src/input.js';
import { solids, collide } from '../../games/bloodcraft/src/world.js';

function make(cls = 0, lvl = 1) {
  const h = H.newHero(cls, 5); h.lvl = lvl;
  const ev = []; const g = new Game(h, (t, d) => ev.push([t, d]), { seed: 4, realm: { roamers: 0 } });
  g.ev = ev; g.saw = (t) => ev.filter((e) => e[0] === t).map((e) => e[1]);
  return g;
}
const run = (g, s, fps = 60) => { for (let i = 0; i < Math.round(s * fps); i++) g.update(1 / fps); };
function engage(g, kind = 'wolf', d = 2.5) {
  const m = g.mobs.find((x) => x.kind === kind);
  g.place(m.x + d, m.z, -Math.PI / 2); g.input.camYaw = -Math.PI / 2; g.setTarget(m.i); run(g, 0.05);
  return m;
}

test('content is consistent and reachable', () => {
  const ids = new Set(QUESTS.map((q) => q.id)), npcs = new Set(NPCS.map((n) => n.id));
  for (const q of QUESTS) {
    assert.ok(npcs.has(q.giver) && npcs.has(q.end), q.id);
    for (const r of q.req || []) assert.ok(ids.has(r));
    for (const k of q.goal.kill || []) assert.ok(R.KINDS[k]);
    if (q.goal.gather) assert.ok(NODES[q.goal.gather].at.length >= q.goal.n);
  }
  const spots = [...NPCS.map((n) => [n.x, n.z]), ...Object.values(NODES).flatMap((n) => n.at), ...R.SPAWNS.map((s) => [s.x, s.z])];
  for (const [x, z] of spots) {
    assert.ok(R.openness(x, z) > 2, `${x},${z} inside`);
    assert.ok(!solids.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 0.5), `${x},${z} clear`);
  }
  for (const c of CLASSES) { assert.equal(c.abilities.length, 5); assert.ok(c.abilities.some((a) => a.lvl === 1 && (a.price || a.cost))); }
  for (let c = 0; c < 4; c++) assert.ok(CLASSES[c].abilities.some((a) => a.lvl <= 4 && (a.kick || a.hit === R.HIT.KICK || a.hit === R.HIT.STUN)), 'every class can interrupt by the marsh');
});

test('items survive packing and reject nonsense', () => {
  for (let s = 0; s < 5; s++) for (let r = 0; r < 5; r++) {
    const it = { ...H.makeItem(s, r, 12, 63), inf: 3, rank: 3 };
    assert.deepEqual(H.unpackItem(H.packItem(it)), it); assert.ok(H.validItem(H.packItem(it)));
    assert.ok(itemName(it, s % 4).length > 3);
  }
  for (const bad of [-1, 1.5, 7, 2 ** 20, '3', null]) assert.equal(H.validItem(bad), false);
});

test('rarity raises power and infusion spends ichor up to rank 3', () => {
  assert.ok(H.itemScore(H.makeItem(0, 3, 5)) > H.itemScore(H.makeItem(0, 1, 5)));
  const h = H.newHero(0), it = h.gear[0], base = H.stats(h);
  assert.equal(H.infuse(h, it, 1), 'poor');
  h.ichor = 1000;
  for (let i = 0; i < 3; i++) assert.equal(H.infuse(h, it, 1), 'ok');
  assert.equal(H.infuse(h, it, 1), 'maxed');
  assert.ok(H.stats(h).leech > base.leech && h.ichor < 1000);
});

test('a full pack salvages the weakest item', () => {
  const h = H.newHero(1);
  for (let i = 0; i < H.BAG_MAX; i++) assert.equal(H.giveItem(h, H.makeItem(0, 1, 3)), 'bag');
  assert.equal(H.giveItem(h, H.makeItem(0, 0, 1)), 'salvage');
  assert.equal(H.giveItem(h, H.makeItem(0, 4, 9)), 'bag');
  assert.equal(h.bag.length, H.BAG_MAX);
  assert.ok(H.equip(h, H.BAG_MAX - 1)); assert.equal(h.gear[0].rarity, 4);
});

test('saves round-trip, fit the slot and migrate the first schema', () => {
  const full = { last: 2, h: [0, 1, 2, 3].map((c) => { const h = H.newHero(c, 63); Object.assign(h, { lvl: 10, ichor: 99999, kills: 999999, bosses: 99999, best: 99999, seen: 31 });
    h.gear = [0, 1, 2, 3, 4].map((s) => ({ ...H.makeItem(s, 4, 12, 63), inf: 3, rank: 3 })); h.bag = Array(12).fill(h.gear[4]); h.quests = h.quests.map(() => 99); return H.encodeHero(h); }) };
  assert.ok(H.validSave(full)); assert.ok(JSON.stringify(full).length < 3000);
  assert.deepEqual(H.encodeHero(H.decodeHero(full.h[1])), full.h[1]);
  const old = { cls: 0, lv: 6, xp: 10, gold: 50, essence: 3, hp: 100, quest: 2, qn: 1, kills: 40, harvests: 3, boss: 1, gear: [1, 2], infuse: 1, x: 0, z: 0 };
  assert.equal(H.SAVE_FORMAT.version(old), 1);
  const mig = H.migrate(old); assert.ok(H.validSave(mig)); assert.equal(mig.h[0].l, 6); assert.equal(H.SAVE_FORMAT.version(mig), 2);
  assert.ok(!H.validSave({ ...full, name: 'x' })); assert.ok(!H.validSave({ last: 0, h: [full.h[0], full.h[0]] }));
});

test('movement is frame-rate independent and quick to start and stop', () => {
  const d = [30, 60, 144].map((fps) => { const g = make(); g.place(8, 100); g.input.camYaw = Math.PI; g.input.x = 1; run(g, 1, fps); const moved = Math.abs(g.p.x - 8); g.input.x = 0; run(g, 0.15, fps); assert.ok(g.p.speed < 0.01); return moved; });
  assert.ok(Math.max(...d) - Math.min(...d) < 0.35, d.join());
  assert.ok(d[1] > T.runSpeedMps * 0.9);
});

test('jump reaches its tuned height; buffering works just inside and not outside the window', () => {
  const g = make(); const y0 = g.p.y; let top = 0;
  g.jump(); for (let i = 0; i < 60; i++) { g.update(1 / 120); top = Math.max(top, g.p.y - y0); }
  assert.ok(Math.abs(top - T.jumpHeightM) < 0.08, String(top));
  const tryBuffer = (early) => {
    const g = make(); g.jump(); g.update(1 / 240);
    // find time to land
    const probe = make(); probe.jump(); let n = 0; do { probe.update(1 / 240); n++; } while (!probe.p.ground);
    const at = n - Math.round((early / 1000) * 240);
    for (let i = 1; i < n + 10; i++) { if (i === at) g.jump(); g.update(1 / 240); }
    return g.counts.jumps;
  };
  assert.equal(tryBuffer(T.jumpBufferMs - 30), 2);
  assert.equal(tryBuffer(T.jumpBufferMs + 60), 1);
  assert.ok(JUMP_V > 0);
});

test('buffers are cleared by pause and death', () => {
  const g = make(); g.jump(); g.p.queue = { i: 0, t: g.t }; g.clearInput();
  assert.equal(g.p.jumpBuf, -1); assert.equal(g.p.queue, null);
  g.jump(); g.die(1); assert.equal(g.p.jumpBuf, -1);
});

test('abilities queue inside the window and are refused outside it', () => {
  const g = make(2, 5); engage(g, 'stag');
  assert.ok(g.use(0)); assert.equal(g.counts.casts, 1);
  assert.equal(g.use(0), false, 'too early'); assert.equal(g.saw('refuse').length, 1);
  run(g, T.gcdSec - T.queueWindowMs / 1000 + 0.05);
  assert.ok(g.use(0)); assert.ok(g.p.queue);
  run(g, 0.4); assert.equal(g.counts.casts, 2);
});

test('costs, cooldowns, locks and blood prices', () => {
  const g = make(2, 1); engage(g, 'stag');
  assert.equal(g.use(1), false); assert.match(g.saw('refuse').at(-1).text, /essence/);
  assert.equal(g.use(4), false); assert.match(g.saw('refuse').at(-1).text, /level 5/);
  g.use(0); assert.ok(g.p.ess >= 20);
  const w = make(0, 5), hp = w.p.hp;
  assert.ok(w.use(4)); assert.ok(Math.abs(hp - w.p.hp - 0.12 * w.st.maxHp) < 1e-6);
  run(w, 1.1); assert.equal(w.use(4), false);
  w.p.cds[4] = 0; w.p.hp = 5; assert.equal(w.use(4), false, 'cannot pay with your last drop');
});

test('every ability of every class executes', () => {
  for (let c = 0; c < 4; c++) for (let i = 0; i < 5; i++) {
    const g = make(c, 10); g.muster(); const m = engage(g, 'twins', 3);
    g.strike(m, 0.1); g.p.ess = 100; g.p.hp = g.st.maxHp * 0.6;
    assert.ok(g.use(i), `${c}/${i}`); run(g, 2);
    assert.equal(g.counts.casts, 1);
  }
});

test('out-of-range presses run you in; tab cycles targets', () => {
  const g = make(0, 3); const m = engage(g, 'wolf', 12);
  g.setTarget(-1); g.tab(); assert.ok(g.target >= 0);
  const first = g.target; g.tab(); assert.notEqual(g.target, first);
  g.setTarget(m.i); assert.ok(g.use(0)); run(g, 2.5); assert.equal(g.counts.casts, 1);
});

test('sidestep avoids damage during its window only', () => {
  const g = make(1, 5), m = engage(g, 'golem', 2);
  assert.ok(g.dodge()); assert.ok(g.pose().flags & 1);
  assert.equal(g.dodge(), false);
  run(g, T.dodgeIFrameSec + 0.05); assert.equal(g.pose().flags & 1, 0);
  assert.ok(R.dist(g.p, m) > 0);
});

test('one heavy blow cannot fell a healthy hero twice', () => {
  const g = make(1, 5); g.damage(1e6, 3, 'slam');
  assert.ok(g.p.alive); assert.equal(Math.round(g.p.hp), 1);
  g.damage(1e6, 3, 'slam'); assert.ok(!g.p.alive);
  assert.match(g.cause, /Crushing Slam/);
  assert.equal(g.respawn(), false); run(g, T.respawnDelaySec + 0.1); assert.ok(g.respawn()); assert.equal(g.p.hp, g.st.maxHp);
});

test('lost ichor can be recovered', () => {
  const g = make(); g.hero.ichor = 100; g.place(-40, 60); g.die(1);
  assert.equal(g.hero.ichor, 80); run(g, 3); g.respawn(); g.place(-40, 60); run(g, 0.1); assert.equal(g.hero.ichor, 100);
});

test('quests: accept, progress, turn in, level up', () => {
  const g = make(1, 1);
  assert.equal(g.marker('provost'), 'open'); assert.equal(g.turnIn(0), false);
  g.talk(NPCS[0]); g.confirmDialog(); assert.equal(g.qs(0), 'active');
  for (let i = 0; i < 5; i++) g.onKill(g.mobs[1 + i], 0);
  assert.equal(g.qs(0), 'ready'); assert.equal(g.marker('ranger'), 'ready');
  assert.ok(g.turnIn(0)); assert.ok(g.hero.lvl >= 2); assert.ok(g.saw('levelUp').length);
});

test('sealing a pact alone calls companions first', () => {
  const g = make(3, 7); assert.ok(g.sealPact()); run(g, 0.2);
  assert.equal(g.allies().length, 3); assert.ok(g.pactOn); assert.equal(g.counts.pacts, 1);
});

test('stick dead zone and collision', () => {
  assert.deepEqual(stick(0.05, 0.05), { x: 0, y: 0 });
  const s = stick(1, 0); assert.equal(s.x, 1);
  const o = solids[0], p = collide({ x: o.x + 0.1, z: o.z }); assert.ok(Math.hypot(p.x - o.x, p.z - o.z) >= o.r);
});

test('attaching to another realm never replays old kills or wounds', () => {
  const g = make(0, 5), link = g.link, m = engage(g, 'wolf');
  R.hitMob(link.r, link.r.heroes.get(1), link.r.mobs[m.i], 1e5); link.r.heroes.get(1).hurt = 500;
  g.attach(link); run(g, 0.2);
  assert.equal(g.counts.kills, 0); assert.equal(g.saw('hurt').length, 0);
});

for (let c = 0; c < 4; c++) test(`${CLASSES[c].name} can finish the campaign in one sitting`, () => {
  const g = new Game(H.newHero(c, 1), () => {}, { seed: 21 + c }), pilot = new Pilot(g);
  let deaths = 0; g.emit = (t) => { if (t === 'died') deaths++; };
  while (g.t < 1500 && !pilot.finished) { pilot.update(0.05); g.update(0.05); }
  assert.ok(pilot.finished, `stuck at ${JSON.stringify(g.objective())}`);
  assert.ok(g.hero.bosses >= 1 && g.hero.lvl >= 9);
  assert.ok(g.t > 360 && g.t < 1200, `took ${g.t}s`);
  assert.ok(deaths <= 3); assert.ok(!pilot.warps);
  assert.ok(H.validHero(H.encodeHero(g.hero)));
});

test('the healer can interrupt from casting range', () => {
  const g = make(3, 6), m = engage(g, 'acolyte', 24), r = g.link.r, rm = r.mobs[m.i];
  g.strike(m, 0.1); rm.cast = { kind: 'hex', t0: r.t, dur: 3, interrupt: true, on: 1 }; run(g, 0.15);
  assert.ok(g.use(3)); assert.equal(g.counts.interrupts, 1);
});

test('falling closes any open conversation', () => {
  const g = make(); g.talk(NPCS[0]); g.die(1);
  assert.equal(g.dialog, null); assert.equal(g.saw('dialog').at(-1), null);
});

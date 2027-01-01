import test from 'node:test';
import assert from 'node:assert/strict';
import { Battle, CAUSES } from '../../games/bending-sim/js/battle.js';
import { Bot, BREACH } from '../../games/bending-sim/js/bot.js';
import { Guide, resolve, nudgeFor } from '../../games/bending-sim/js/guide.js';
import { MAPS, SKIRMISH } from '../../games/bending-sim/js/maps.js';
import { W, H, M, DT, RXI, idx } from '../../games/bending-sim/js/sim.js';
import { SURGE, FROST, RAISE, CLEAVE, BLAZE, SMELT, GALE, VORTEX } from '../../games/bending-sim/js/bend.js';
import { R, B, G, F, TECH, UNITS, UNIT_IDS } from '../../games/bending-sim/js/tuning.js';
import { arena, play, cast, box, pond } from './lab.mjs';

const dist = (b, u) => Math.hypot(u.x - b.temple.x, u.y - b.temple.y);
const hold = u => { u.stun = 1e9; return u; };
const kinds = b => b.events.map(e => e.k);

test('a stroke spends chi at once and chi returns after a short rest', () => {
  const b = arena(), p = b.players.get(0);
  assert.ok(b.press(0, GALE, 60, 40));
  assert.equal(p.chi, B.chiMax - TECH[GALE].tap);
  assert.ok(kinds(b).includes('cast'));
  play(b, 1);
  assert.ok(Math.abs(p.chi - (B.chiMax - TECH[GALE].tap - TECH[GALE].cost)) < 0.5);
  b.release(0);
  const left = p.chi;
  play(b, B.chiDelayS - 0.1);
  assert.equal(p.chi, left);
  play(b, 1.1);
  assert.ok(Math.abs(p.chi - (left + B.chiPerS)) < 1);
});

test('even the briefest tap lasts a minimum stroke', () => {
  const b = arena(), p = b.players.get(0);
  b.press(0, FROST, 60, 40); b.release(0);
  play(b, B.minStrokeS - 0.1);
  assert.ok(p.s);
  play(b, 0.2);
  assert.equal(p.s, null);
});

test('a press just before chi is ready is buffered; one far too early is refused', () => {
  const b = arena(), p = b.players.get(0);
  p.chi = TECH[RAISE].tap - B.chiPerS * 0.1; p.idle = 9;
  assert.equal(b.press(0, RAISE, 60, 40), false);
  play(b, 0.2);
  assert.ok(p.s, 'buffered press fires');
  b.release(0, true);
  p.chi = 0; p.idle = 0; b.events.length = 0;
  b.press(0, RAISE, 60, 40);
  play(b, B.bufferS + 0.1);
  assert.equal(p.s, null);
  assert.ok(b.events.some(e => e.k === 'refuse' && e.why === 'chi'));
});

test('the buffer respects release, cancellation and the end of the battle', () => {
  const near = () => { const b = arena(), p = b.players.get(0); p.chi = TECH[RAISE].tap - 0.5; p.idle = 9; b.press(0, RAISE, 60, 40); return [b, p]; };
  let [b, p] = near(); b.release(0); play(b, 0.2);
  assert.ok(p.s, 'a tap released early still fires'); play(b, 0.5); assert.equal(p.s, null);
  [b, p] = near(); b.release(0, true); play(b, 0.3);
  assert.equal(b.stats.strokes, 0);
  [b, p] = near(); b.finish(false, 'fallen'); play(b, 0.3);
  assert.equal(b.stats.strokes, 0);
  [b, p] = near(); p.chi = TECH[RAISE].tap - B.chiPerS * (B.bufferS + 0.15); play(b, 0.6);
  assert.equal(b.stats.strokes, 0, 'just outside the window');
});

test('running dry ends the stroke', () => {
  const b = arena(), p = b.players.get(0);
  p.chi = 20; b.press(0, SMELT, 60, 40); play(b, 1);
  assert.equal(p.s, null); assert.ok(p.chi >= 0 && kinds(b).includes('empty'));
});

test('invaders march on the temple and wound it', () => {
  const b = arena(); b.hold = false; b.waveT = 0.1;
  play(b, 40);
  assert.ok(b.wave >= 1 && b.temple.hp < 100 && b.stats.leaked > 0);
  assert.ok(kinds(b).includes('wave') && kinds(b).includes('leak'));
});

test('a raised wall turns the column aside', () => {
  const b = arena();
  const before = b.nav.dist[b.nav.cell(80, 40)];
  cast(b, RAISE, [[60, 28], [60, 52]], 2.5);
  b.nav.build();
  assert.ok(b.nav.dist[b.nav.cell(80, 40)] > before + 3);
  const route = b.nav.route(80, 40);
  assert.ok(route.some(([x, y]) => Math.abs(x - 60) < 6 && Math.abs(y - 40) > 10));
  const u = b.spawn('grunt', 70, 40);
  play(b, 25);
  assert.ok(u.dead || dist(b, u) < 15, 'finds a way round');
});

test('walled in completely, invaders dig through, sappers fastest', () => {
  const through = kind => {
    const b = arena({ shape: s => box(58, 0, 62, H, i => { s.h[i] = 11; s.mat[i] = M.ROCK; }) });
    const u = b.spawn(kind, 66, 40); u.off2 = 1;
    let t = 0; while (u.x > 56 && t < 90) { b.step(); t += DT; }
    return t;
  };
  const g = through('grunt'), s = through('sapper');
  assert.ok(g < 90 && s < g * 0.6, `${g} ${s}`);
});

test('the world itself kills: deep water, lava, fire, steam and lightning', () => {
  const kill = (setup, kind = 'grunt') => { const b = arena(); const u = hold(b.spawn(kind, 64, 40)); setup(b.sim, u, b); play(b, 8, () => setup.keep?.(b.sim)); return u; };
  const around = fn => s => box(58, 34, 70, 46, i => { s.own[i] = 0; fn(s, i); });
  assert.equal(kill(around((s, i) => { s.h[i] = 2; s.w[i] = 3.5; })).cause, 'drown');
  assert.equal(kill(around((s, i) => { s.h[i] = 5; s.lava[i] = 1; s.t[i] = R.lavaDeg; })).cause, 'lava');
  assert.equal(kill(around((s, i) => { s.veg[i] = 1; s.fire[i] = 1; })).cause, 'burn');
  const steam = () => {}; steam.keep = s => s.steam.fill(6);
  assert.equal(kill(steam).cause, 'scald');
  const bolt = kill((s, u) => { u.wet = 6; s.strike(74, 40, 0); });
  assert.ok(bolt.dead && bolt.cause === 'shock', 'lightning arcs to soaked invaders');
});

test('mud mires invaders and drags a colossus down', () => {
  const walk = wet => { const b = arena(); if (wet) b.sim.moist.fill(1); const u = b.spawn('grunt', 80, 40); u.off2 = 1; u.off = 0; play(b, 4); return 80 - u.x; };
  assert.ok(walk(true) < walk(false) * 0.6);
  const b = arena(); b.sim.moist.fill(1); const g = b.spawn('golem', 80, 40); play(b, 4);
  assert.ok(g.hp < g.max && g.cause === 'mud');
});

test('soaked invaders freeze faster, and frozen ones shatter through armour', () => {
  const time = wet => { const b = arena(); const u = hold(b.spawn('shield', 64, 40)); if (wet) u.wet = 6; b.press(0, FROST, 64, 40); let t = 0; while (u.frozen <= 0 && t < 5) { b.step(); t += DT; } return t; };
  assert.ok(time(true) < time(false) * 0.6);
  const b = arena(); play(b, 2);
  const u = hold(b.spawn('shield', 64, 40));
  b.press(0, RAISE, 64, 40); b.step(); b.release(0, true);
  assert.ok(u.max - u.hp < 15, 'armour shrugs off a raw pillar');
  b.chill(u, 2, 0);
  b.press(0, RAISE, u.x, u.y); b.step();
  assert.ok(u.dead && u.cause === 'shatter' && b.seen.has(RXI.shatter));
});

test('each invader asks its own question', () => {
  const b = arena();
  const brand = hold(b.spawn('brand', 40, 40));
  cast(b, BLAZE, [[40, 40]], 1.5);
  assert.equal(brand.hp, brand.max, 'cinder adepts ignore fire');
  const kite = b.spawn('kite', 80, 20);
  b.press(0, RAISE, 80, 20); b.step(); b.release(0, true);
  assert.equal(kite.hp, kite.max, 'earth cannot reach a flyer');
  b.chill(kite, 2, 0); play(b, 1.5);
  assert.ok(kite.dead, 'frozen flyers fall');
  const golem = b.spawn('golem', 80, 60);
  b.press(0, VORTEX, 80, 60); play(b, 1); b.release(0, true);
  assert.ok(!golem.air, 'a colossus is too heavy to lift');
});

test('pillars toss invaders and wind hurls them off the edge of the world', () => {
  const b = arena();
  const u = b.spawn('grunt', 64, 40);
  b.press(0, RAISE, 64.5, 40); b.step(); b.release(0, true);
  assert.ok(u.air);
  const v = b.spawn('grunt', 64, 8);
  cast(b, GALE, [[64, 14], [64, 2]], 1.2);
  play(b, 1);
  assert.ok(v.dead && v.cause === 'fling' && kinds(b).includes('ringout'));
});

test('a wave drawn from a lake hits far harder than conjured water', () => {
  const hit = shape => { const b = arena({ shape }); const u = hold(b.spawn('shield', 62, 40)); cast(b, SURGE, [[52, 40], [70, 40]], 1.2); return u.max - u.hp; };
  assert.ok(hit(pond(30, 25, 55, 55, 3)) > hit(undefined) * 3);
});

test('foundries fall to consequences far faster than to raw bending', () => {
  const raw = arena(); cast(raw, BLAZE, [[110, 40]], 3);
  const wet = arena(); wet.sim.disc(110, 40, 10, j => { wet.sim.w[j] = 2.5; wet.sim.own[j] = 0; });
  play(wet, 3, () => wet.sim.disc(110, 40, 9, j => { wet.sim.w[j] = 2.5; }));
  const lost = b => b.forges[0].max - b.forges[0].hp;
  assert.ok(lost(wet) > lost(raw) * 4);
  assert.ok(wet.forges[0].tally.flood > 100);
  for (const [kind, fn] of [['lava', (s, j) => { s.lava[j] = 0.5; s.t[j] = 1200; }], ['fire', (s, j) => { s.veg[j] = 1; s.fire[j] = 1; }], ['mud', (s, j) => { s.moist[j] = 1; }]]) {
    const b = arena(); play(b, 2, () => b.sim.disc(110, 40, 9, j => { if (!b.sim.lock[j]) fn(b.sim, j); }));
    assert.ok(b.forges[0].tally[kind] > 5, kind);
  }
});

test('freezing a foundry and then burning it causes thermal shock', () => {
  const b = arena(), f = b.forges[0];
  cast(b, FROST, [[110, 40]], 1.2);
  assert.ok(f.chillMark > 0 && kinds(b).includes('primed'));
  cast(b, BLAZE, [[110, 40]], 1.2);
  assert.ok(kinds(b).includes('fshock') && f.tally.shock >= G.fShock * 0.9);
});

test('a broken plate raises a ward, hardens against its cause and calls a reprisal', () => {
  const b = arena(), f = b.forges[0];
  b.hurtForge(f, 1e6, 'flood', 0);
  assert.equal(f.plate, 1); assert.ok(!f.dead && Math.abs(f.hp - 800) < 0.01);
  assert.equal(f.resist, 'flood'); assert.ok(f.ward > 0 && b.queue.length > 0);
  b.hurtForge(f, 100, 'lava', 0);
  assert.ok(Math.abs(f.hp - 800) < 0.01, 'the ward holds');
  f.ward = 0.1; play(b, 0.4);
  assert.ok(kinds(b).includes('unward'));
  b.hurtForge(f, 100, 'flood', 0);
  assert.ok(Math.abs(800 - f.hp - 100 * G.weakMul * G.resistMul) < 0.01);
});

test('razing every foundry wins with stars; a fallen temple loses', () => {
  const b = arena(), f = b.forges[0];
  b.byCause.drown = 2;
  for (let i = 0; i < 3; i++) { f.ward = 0; b.hurtForge(f, 1e6, 'lava', 0); }
  b.step();
  assert.ok(b.over.won && b.over.why === 'razed' && b.over.stars === 3 && b.score > 2000);
  assert.equal(b.press(0, BLAZE, 50, 50), false);
  const l = arena(); l.temple.hp = 0; l.step();
  assert.ok(!l.over.won && l.over.stars === 0);
  const d = arena({}, { limit: 1 }); play(d, 1.1);
  assert.equal(d.over.why, 'dawn');
});

test('chaining different reactions builds harmony, and Ascension makes bending free', () => {
  const b = arena(), p = b.players.get(0); play(b, 2);
  assert.equal(b.tryAscend(0), false);
  b.reaction(RXI.steam, 50, 40, 0); const one = b.harmony;
  b.reaction(RXI.ice, 50, 40, 0);
  assert.equal(b.combo, 2); assert.ok(b.harmony - one > one, 'variety pays more');
  play(b, B.comboWindowS * 1.5 + 0.1);
  assert.equal(b.combo, 0);
  b.addHarmony(500);
  assert.ok(kinds(b).includes('ready') && b.tryAscend(0));
  cast(b, SMELT, [[50, 40], [70, 40]], 2);
  assert.equal(p.chi, B.chiMax);
  b.press(0, RAISE, 50, 60);
  assert.equal(b.sim.rocks.length, 3, 'ascended pillars hurl boulders');
  b.release(0, true);
  play(b, B.ascendS);
  assert.ok(b.ascend === 0 && kinds(b).includes('descend'));
});

test('lava erupts when heaved or when smelt is held still', () => {
  const b = arena();
  cast(b, SMELT, [[60, 40]], G.eruptHoldS + 0.6);
  assert.ok(kinds(b).includes('lob'));
  b.events.length = 0; b.players.get(0).chi = 100;
  b.press(0, RAISE, 60, 40);
  assert.ok(b.events.filter(e => e.k === 'lob' && e.kind === 1).length >= 4);
});

test('two benders working different elements together resonate', () => {
  const b = arena(); b.addPlayer(1);
  const u = b.spawn('shield', 62, 42);
  b.press(0, FROST, 60, 40); b.press(1, SURGE, 62, 40); play(b, 0.5);
  assert.equal(b.stats.links, 0, 'the same element does not resonate');
  b.press(1, GALE, 62, 40); play(b, 0.5);
  assert.equal(b.stats.links, 1);
  assert.ok(u.hp < u.max && b.players.get(1).score >= 50);
  play(b, 1);
  assert.equal(b.stats.links, 1, 'once per cooldown');
});

test('the sandbox has no foundries, no cost and no end', () => {
  const b = arena({}, { mode: 'sandbox' });
  cast(b, SMELT, [[50, 40], [70, 40]], 6);
  b.spawn('grunt', 20, 40); play(b, 3);
  assert.ok(!b.forges.length && !b.over && b.players.get(0).chi === 100 && b.temple.hp === 100);
});

test('relaxed play gives a sturdier temple and smaller waves', () => {
  const a = arena(), r = arena({}, { assist: 1.5 });
  assert.ok(r.temple.max > a.temple.max && r.waveSpec(0).length < a.waveSpec(0).length);
});

test('the same seed and strokes replay the same battle', () => {
  const once = () => { const b = new Battle(MAPS[1], { seed: 4, first: 1 }); b.addPlayer(0); const bot = new Bot(b, 0, { skill: 1 }); play(b, 15, () => { bot.update(DT); b.events.length = 0; }); return [b.score, b.kills, b.sim.checksum()]; };
  assert.deepEqual(once(), once());
});

test('every foundry has a road to the temple and every wave is valid', () => {
  for (const def of [...MAPS, SKIRMISH]) {
    const b = new Battle(def, { seed: 1 });
    for (const f of b.forges) {
      const d = b.nav.dist[b.nav.cell(f.x, f.y)], crow = Math.hypot(f.x - b.temple.x, f.y - b.temple.y) / 2;
      assert.ok(d < crow * 3, `${def.id} ${f.name} route ${d}`);
    }
    for (let n = 0; n < 12; n++) for (const k of b.waveSpec(n)) assert.ok(UNITS[k]);
    if (def.goal) assert.ok(['react', 'burn', ...CAUSES].includes(def.goal.kind));
    for (const t of def.teaches) assert.ok(TECH[t]);
  }
  assert.equal(new Set(MAPS.flatMap(m => m.waves.flat().filter(k => typeof k === 'string'))).size, UNIT_IDS.length);
});

test('the weak points in each valley really do bring the land down on a foundry', () => {
  for (const id of ['reedwater', 'cinderfall', 'confluence']) {
    for (const [fi, tech, pts, dur] of BREACH[id]) {
      const b = new Battle(MAPS.find(m => m.id === id), { seed: 1, ward: 0 }); b.hold = true; b.addPlayer(0);
      cast(b, tech, pts, dur);
      play(b, 20);
      const f = b.forges[fi];
      assert.ok((f.tally[f.hint] || 0) > 150, `${id} ${f.name}: ${JSON.stringify(f.tally)}`);
    }
  }
});

test('the first lessons work as taught, even with a hurried stroke', () => {
  const b = new Battle(MAPS[0], { seed: 1 }); b.hold = true; b.addPlayer(0);
  const g = MAPS[0].guide[0];
  cast(b, g.tech, g.path, 1);
  play(b, 15);
  assert.ok((b.forges[0].tally.flood || 0) > 200, JSON.stringify(b.forges[0].tally));
  const e = new Battle(MAPS[1], { seed: 1 }); e.hold = true; e.addPlayer(0);
  const [g0, g1] = MAPS[1].guide;
  assert.equal(resolve(e, g1), null, 'the gale lesson waits for fire');
  cast(e, g0.tech, g0.path, 1.2); play(e, 2);
  const r = resolve(e, g1);
  assert.ok(r && r.path.length === 2);
});

test('guidance advances when followed and nudges an idle player', () => {
  const b = new Battle(MAPS[0], { seed: 1 }); b.hold = true; b.addPlayer(0);
  const g = new Guide(b);
  assert.equal(g.update(0.1), null);
  play(b, 3);
  assert.equal(g.update(0.1).tech, CLEAVE);
  g.cast(CLEAVE);
  for (let i = 0; i < 20; i++) g.update(0.1);
  assert.equal(g.left.length, 2);
  g.skip();
  for (let i = 0; i < 40; i++) g.update(0.1);
  let n = null; for (let t = 0; t < F.hintAfterS + 1; t += 0.5) n = g.update(0.5);
  assert.ok(n && n.text.includes(b.forges[0].name));
  for (const hint of ['flood', 'fire', 'lava', 'shatter', 'mud']) for (const resist of ['', 'flood', 'shock']) for (const w of [undefined, b]) assert.ok(TECH[nudgeFor({ ...b.forges[0], hint, resist }, w).tech]);
});

test('an autopilot can free the first valley, and doing nothing loses it', () => {
  const b = new Battle(MAPS[0], { seed: 1 }); b.addPlayer(0);
  const bot = new Bot(b, 0, { skill: 0.8, seed: 1 });
  while (!b.over && b.t < 240) { bot.update(DT); b.step(); b.events.length = 0; }
  assert.ok(b.over?.won, `t=${b.t} hp=${b.temple.hp}`);
  const idle = new Battle(MAPS[0], { seed: 1 }); idle.addPlayer(0);
  while (!idle.over && idle.t < 300) { idle.step(); idle.events.length = 0; }
  assert.equal(idle.over?.why, 'fallen');
});

test('units stay inside the valley', () => {
  const b = new Battle(MAPS[5], { seed: 2 }); b.hold = true; b.addPlayer(0);
  UNIT_IDS.forEach((k, i) => b.spawn(k, 20 + i * 14, 30 + (i % 3) * 12));
  cast(b, VORTEX, [[30, 40], [90, 40]], 3);
  for (const u of b.units) assert.ok(u.x >= 0 && u.x <= W && u.y >= 0 && u.y <= H && Number.isFinite(u.hp) && idx(u.x, u.y) >= 0);
});

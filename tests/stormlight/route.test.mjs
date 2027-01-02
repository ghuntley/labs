// How objectives are read and staged, and the mechanics built on that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { C, chapters, index } from './load.mjs';
import * as R from '../../games/stormlight/core/route.js';
import { T, F } from '../../games/stormlight/core/tuning.js';
import { FOES } from '../../games/stormlight/core/data.js';
import { Mission } from '../../games/stormlight/core/mission.js';
import { World, noInput } from '../../games/stormlight/core/sim.js';
import { makeLayout, ENV_IDS, inside } from '../../games/stormlight/core/layout.js';
import { autoplay, botInput, steer } from '../../games/stormlight/core/bot.js';
import { newSave, derive } from '../../games/stormlight/core/rpg.js';
import { dist, rng, yawTo, angDiff } from '../../games/stormlight/core/util.js';
import { parsePack } from '../../games/stormlight/js/assets.js';

const make = (id, from, o = {}) => new Mission(chapters[id], C, newSave(), { arc: 'all', from, ...o });
const play = (id, from, o) => { const m = make(id, from, o); if (m.phase === 'go') m.interact({ kind: 'goal' }); while (m.ui?.kind === 'lines') m.act('skip'); m.w.god = true; return m; };
const run = (m, sec, inp = noInput()) => { for (let t = 0; t < sec - 1e-9; t += 1 / 30) m.step(1 / 30, typeof inp === 'function' ? inp(m) : inp); };
const press = (m, k) => m.step(1 / 30, { ...noInput(), hit: { [k]: true } });
const seen = (m, type) => m.events.filter(e => e.type === type);
const put = (a, x, z) => Object.assign(a, { x, z, vx: 0, vz: 0 });
const each = (types, f) => { for (const i of C.arcs.all) { const ch = chapters[index[i].id]; ch.beats.forEach((b, k) => { if (types.includes(b.type)) f(ch, b, k); }); } };

test('names say how many foes there are', () => {
  for (const n of ['Palace guards', 'Enemy spearmen', 'Fused', 'Night watch', 'Deathspren', 'Pack of midnight beasts']) assert.equal(R.headcount('soldier', n), 0, n);
  for (const n of ['Assassin in White', 'Lone parshman guard', 'Constable', 'Relis', 'The Pursuer']) assert.equal(R.headcount('soldier', n), 1, n);
  assert.equal(R.headcount('chasmfiend', 'Chasmfiends'), 1);
  assert.deepEqual(R.listed('Relis, Elit and Jakamav'), ['Relis', 'Elit', 'Jakamav']);
  assert.equal(R.headcount('shardbearer', 'Relis, Elit and Jakamav'), 3);
  assert.deepEqual(R.listed('Rin and the new guards'), []);
});

test('every landmark is a real model', async () => {
  const b = readFileSync(new URL('../../games/stormlight/assets/props.slk', import.meta.url));
  const P = await parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  for (const m of [...R.LANDMARKS, 'cart']) assert.ok(P.models[m], m);
  assert.equal(R.landmark('Campfire', true), 'fire'); assert.equal(R.landmark('The hearth', false), 'brazier');
  assert.equal(R.landmark('Hearthstone', true), null); assert.equal(R.landmark('The far side', true), null);
  assert.equal(R.landmark("The captain's post", true, 'ship'), null); assert.equal(R.landmark('Camp gates', true), null); assert.equal(R.landmark('The stilted shanties', true, 'chasm'), null);
});

test('objectives are read the way they are written', () => {
  const cast = { Adolin: { look: 'officer' }, Taffa: { look: 'commoner_f' }, Seeli: { look: 'child' } };
  assert.equal(R.escortKind({ obj: 'Follow Took home', npc: 'Took' }), 'follow');
  assert.equal(R.escortKind({ obj: 'Drag Dabbid to safety', npc: 'Dabbid' }), 'help');
  assert.equal(R.escortKind({ obj: 'Escort the grain wagon to the square' }), 'haul');
  assert.equal(R.escortKind({ obj: 'Haul timber into the lumberyard', target: 'The timber pile' }), 'carry');
  assert.equal(R.chaseKind({ obj: 'Follow the departing Radiants', target: 'The Radiants' }), 'follow');
  assert.equal(R.chaseKind({ obj: 'Pursue Szeth through the stormwall', target: 'Szeth', foe: 'assassin' }), 'pursue');
  assert.equal(R.chaseKind({ obj: 'Find Tien on the battlefield', target: 'Tien' }), 'reach');
  assert.ok(R.isDash({ obj: 'Charge through the burning field' })); assert.ok(!R.isDash({ obj: 'Hold on through the highstorm' }));
  assert.equal(R.hazardFor({ obj: 'Leave the den' }, 'day', 'tavern'), null); assert.equal(R.hazardFor({ obj: 'Outride the highstorm' }, 'day', 'plains'), 'storm');
  assert.equal(R.drill({ obj: 'Learn to ride' }), 'timing'); assert.equal(R.drill({ obj: 'Practice drawing in Stormlight' }), 'hold'); assert.equal(R.drill({ obj: 'Coach the men at spear practice' }), 'spar');
  assert.equal(R.heading('Carry Teft to the Edgedancer clinic'), 'The Edgedancer clinic');
  assert.equal(R.company({ type: 'explore', obj: 'Follow Adolin into the tunnel' }, 'Kaladin', cast).guide, 'Adolin');
  assert.deepEqual(R.company({ type: 'escort', obj: 'Lead Taffa and Seeli toward the river', npc: 'Taffa' }, 'Dalinar', cast).with, ['Taffa', 'Seeli']);
  assert.deepEqual(R.company({ type: 'explore', obj: 'Arrive at the market to meet Adolin' }, 'Shallan', cast).meet, ['Adolin']);
  assert.deepEqual(R.company({ type: 'stealth', obj: 'Sneak up on Adolin', npc: 'Adolin', foeName: 'Adolin' }, 'Shallan', cast).with, []);
});

test('routes stay on the ground and never double back', () => {
  for (const env of ENV_IDS) for (let s = 0; s < 4; s++) {
    const L = makeLayout(env, s % 3), from = { ...L.start }, pts = R.route(L, rng(s), from, 90);
    assert.ok(pts.length >= 1 && pts.length <= 3, env);
    for (const p of pts) assert.ok(inside(L, p.x, p.z), env);
    if (R.area(L) < 500) assert.equal(pts.length, 1, env);
    else if (!L.def.corridor) assert.ok(R.lengthOf(from, pts) > 30, `${env} ${R.lengthOf(from, pts)}`);
    let a = from; for (let k = 0; k + 1 < pts.length; k++) { assert.ok(Math.abs(angDiff(yawTo(a, pts[k]), yawTo(pts[k], pts[k + 1]))) < 2.4, env); a = pts[k]; }
  }
  const mid = R.along({ x: 0, z: 0 }, [{ x: 0, z: 10 }, { x: 10, z: 10 }], 15); assert.equal(mid.x, 5); assert.equal(mid.z, 10);
});

test('cover blocks sight', () => {
  const L = { solids: [{ model: 'pillar', x: 0, z: 5, r: 1 }, { model: 'table', x: 5, z: 0, r: 1 }] };
  assert.equal(R.sightLine(L, 0, 0, 0, 1, 10), 4);
  assert.ok(!R.canSee(L, { x: 0, z: 0 }, { x: 0, z: 8 })); assert.ok(R.canSee(L, { x: 0, z: 0 }, { x: 0, z: 3 })); assert.ok(R.canSee(L, { x: 0, z: 0 }, { x: 8, z: 0 }));
});

test('long roads are walked one turn at a time', () => {
  const m = play('wok-025', 0), g = m.g, p = m.w.p; assert.ok(g.route.length > 1); assert.equal(g.marks[0].kind, 'via');
  const end = g.route.at(-1); assert.ok(Math.abs(m.left() - R.lengthOf(p, g.route)) < 1e-6);
  put(p, end.x, end.z); run(m, 0.1); assert.equal(m.phase, 'play', 'the end only counts after the turns');
  for (const q of g.route) { put(p, q.x, q.z); run(m, 0.1); }
  assert.equal(seen(m, 'via').length, g.route.length - 1); assert.notEqual(m.g.stage, 'main');
});

test('companions keep up, guides wait, loads move only while attended', () => {
  let m = play('wok-019', 2); assert.deepEqual(m.g.party.map(a => a.name).sort(), ['Seeli', 'Taffa']);
  run(m, 3, m => botInput(m)); for (const a of m.g.party) assert.ok(dist(a, m.w.p) < 6);

  m = play('wok-036', 2); const guide = m.g.guide; assert.equal(guide.name, 'Jasnah');
  run(m, 8); assert.ok(m.g.waiting); assert.ok(dist(guide, m.w.p) < T.guideWaitM + 2);

  m = play('wok-017', 4); run(m, 1, { ...noInput(), mz: -1, held: { sprint: true } });
  assert.ok(Math.hypot(m.w.p.vx, m.w.p.vz) <= T.runSpeed * T.helpSpeedMult + 0.01);

  m = play('ob-048', 0); const c = m.g.cart; run(m, 1); assert.ok(c.d > 5);
  put(m.w.p, c.x + 15, c.z); const d = c.d; run(m, 1); assert.equal(c.d, d); assert.equal(m.status(), 'Stay with the load');
});

test('whoever is sought waits at the end of the road', () => {
  const m = play('wok-066', 2); assert.equal(m.g.host.name, 'Sadeas'); assert.ok(!m.g.party?.length); assert.ok(dist(m.g.host, m.g.route.at(-1)) < 4);
  assert.deepEqual(play('ob-056', 0).g.party.map(a => a.name), ['Jasnah', 'Navani']);
  const s = play('wok-014', 2); assert.equal(s.w.actors.filter(a => a.name === 'Gaz').length, 1);
});

test('pursuers cannot be fought and warn before they strike', () => {
  const m = play('wok-001', 3), g = m.g; assert.equal(g.hunters.length, T.escapeFoes);
  const f = g.hunters[0]; assert.equal(m.w.hurt(f, 100, m.w.p), 0);
  run(m, 3); const z = m.w.zones; assert.ok(seen(m, 'telegraph').length > 0);
  for (const q of z) assert.ok(q.warn >= T.telegraphMinSec);
  const c = play('wor-070', 0), h = c.g.hunters[0]; assert.equal(c.g.hunters.length, 1);
  let close = 99; run(c, 3.5, m => { const inp = noInput(); steer(m.w, m.g.goal, inp); inp.held.sprint = true; close = Math.min(close, dist(h, m.w.p)); return inp; });
  assert.ok(close < 10, `the pursuer keeps up with a sprinting hero (${close})`);
  const calm = play('wok-048', 5); assert.ok(calm.g.calm && !calm.g.haz);
});

test('stealth: grace, cover, distraction and one forgiven slip', () => {
  const m = play('wok-023', 2), g = m.g, p = m.w.p, f = g.guards[0]; m.w.L.solids = [];
  assert.equal(g.guards.length, 3); assert.equal(m.lureName(), 'Send Syl');
  for (const o of g.guards.slice(1)) put(o, 500, 500).wait = 1e9;
  const face = () => { f.wait = 1e9; f.vx = f.vz = 0; put(p, f.x, f.z + 5); f.yaw = 0; };
  const stare = sec => { for (let t = 0; t < sec; t += 1 / 30) { face(); m.step(1 / 30); } };
  stare(T.stealthGraceSec - 0.2); assert.equal(g.alert, 0, 'grace period');
  m.w.L.solids = [{ model: 'pillar', x: f.x, z: f.z + 2.5, r: 0.8 }]; stare(2); assert.equal(g.alert, 0, 'hidden behind cover');
  m.w.L.solids = []; stare(0.5); assert.ok(g.alert > 0 && f.sees);
  assert.equal(m.focus().kind, 'lure'); press(m, 'interact'); assert.ok(f.lured > 0); assert.equal(m.focus(), null);
  stare(1.5); assert.equal(g.alert, 0, 'a distracted watcher sees nothing');
  f.lured = 0; stare(T.stealthNoticeSec * 2); assert.equal(seen(m, 'slip').length, 1); assert.equal(m.phase, 'play');
  stare(T.stealthNoticeSec * 2); assert.equal(m.phase, 'failed');
  assert.equal(play('wor-007', 1).g.guards.length, 1, 'one watcher in a small room');
  assert.equal(play('wor-061', 3).lureName(), 'Toss a stone'); assert.equal(play('wor-070', 1).lureName(), 'Toss a stone');
  assert.equal(play('wor-015', 2).lureName(), 'Illusion');
});

test('named raiders are held off; crowds come in waves', () => {
  const m = play('wor-056', 5), g = m.g; assert.deepEqual(g.raiders.map(f => f.name), ['Relis', 'Elit', 'Jakamav']);
  assert.equal(g.ward.name, 'Renarin'); assert.match(m.status(), /^Hold/);
  run(m, 5.2); const f = g.raiders[0]; assert.ok(f.siege); f.hp -= f.maxHp * 0.1; run(m, 0.1); assert.ok(!f.siege, 'striking draws a raider off');
  g.t = g.holdFor; run(m, 0.1); assert.ok(m.i > 5 || m.g.stage === 'after');
  const w = play('wok-001', 2); w.g.ward.hp = w.g.ward.maxHp / 2; for (const e of w.w.foes) w.w.kill(e); run(w, 0.1);
  assert.equal(w.g.wave, 2); assert.ok(Math.abs(w.g.ward.hp / w.g.ward.maxHp - (0.5 + T.wardMend)) < 0.01);
});

test('shelter mends, large hosts bring reinforcements, champions grow furious', () => {
  let m = play('wok-004', 2); run(m, 2.7); assert.ok(m.g.safe); m.w.p.hp = m.w.p.maxHp / 2; put(m.w.p, m.g.safe.x, m.g.safe.z); run(m, 0.05);
  assert.ok(m.w.p.hp > m.w.p.maxHp / 2); assert.equal(seen(m, 'shelter').length, 1);
  m = play('wok-prologue', 3); const total = m.w.foes.length + m.g.more.n; assert.equal(m.status(), `${total} remaining`);
  for (const f of m.w.foes) m.w.kill(f); run(m, 0.1); assert.ok(m.w.foes.length > 0 && !m.g.more);
  m = play('wok-prologue', 5); const b = m.g.boss; b.hp = b.maxHp * (T.furyAt - 0.05); run(m, 0.1); assert.ok(b.fury); assert.equal(seen(m, 'fury').length, 1);
  for (let k = 0; k < 3; k++) { m.w.zones = []; m.w.windup(b, m.w.p, 'quake'); assert.ok(m.w.zones.length > 4); assert.ok(m.w.zones.every(z => z.warn >= T.telegraphMinSec)); }
  m.w.kill(b); run(m, 0.1); assert.equal(m.w.zones.length, 0);
});

test('a parry or perfect dodge opens a short window to counter', () => {
  const field = () => { const L = makeLayout('plains', 1); L.solids = []; L.start = { x: 0, z: 0 }; const w = new World(L, { seed: 3 }); w.setPlayer({ ...derive(newSave(), C, 'kaladin', 0), crit: 0 }, { yaw: 0 }); return [w, w.foe('soldier', 0, 1.8, { hold: true, hpMul: 50, fixed: true })]; };
  const hit = (w, f) => { const hp = f.hp; w.step(1 / 60, { ...noInput(), hit: { light: true } }); for (let i = 0; i < 20; i++) w.step(1 / 60); return hp - f.hp; };
  let [w, f] = field(); const plain = hit(w, f);
  [w, f] = field(); w.perfectDodge(); w.slow = 0; assert.ok(Math.abs(hit(w, f) / plain - T.riposteMult) < 0.01); assert.ok(w.events.some(e => e.type === 'riposte')); assert.ok(w.p.riposte <= 0);
  [w, f] = field(); w.perfectDodge(); w.slow = 0; for (let t = 0; t < T.riposteSec + 0.1; t += 1 / 60) w.step(1 / 60); assert.ok(Math.abs(hit(w, f) - plain) < 0.01);
});

test('unheard narration carries into the next conversation', () => {
  const road = [['Yalb', 'One.'], ['', 'Two.']]; let owed = [];
  const o = { owed: () => { const r = owed; owed = []; return r; } };
  const m = play('wok-003', 2, o); owed = road; m.finish();
  assert.equal(m.ui.lead, 2); assert.deepEqual(m.ui.lines, [...road, ...m.beat.after]);
  m.act('next'); m.act('next'); m.act('next'); assert.equal(m.snapshot().line, 1, 'bookmarks count only the conversation itself');
  const r = make('wok-003', 0, { resume: m.snapshot() }); assert.deepEqual(r.ui.lines[r.ui.i], m.ui.lines[m.ui.i]);
  // before leaving a scene, and before an objective that opens without words
  const a = play('wok-i1', 0, o); owed = road; a.finish(); assert.equal(a.i, 0); assert.deepEqual(a.ui.lines.slice(0, 2), road);
  const d = make('wor-033', 2, o); owed = road; d.interact({ kind: 'goal' }); assert.deepEqual(d.ui.lines, road); d.act('skip'); assert.equal(d.ui.kind, 'debate');
  // a line barked in the same instant is handed over too
  let fresh = []; const f = play('wok-067', 5, { owed: m => { fresh = m.events.filter(e => e.type === 'bark').flatMap(e => e.lines); return fresh; } });
  f.events.length = 0; f.finish(); assert.equal(f.i, 6); assert.equal(f.ui.lead, 1); assert.deepEqual(f.ui.lines[0], chapters['wok-067'].beats[5].after[0]);
  // within one scene it keeps flowing
  const s = play('wok-008', 4, o); owed = road; s.finish(); assert.equal(s.i, 5); assert.equal(owed, road);
});

test('lessons spar only when they are about fighting, with one partner of each name', () => {
  const m = play('wok-049', 3); assert.ok(m.g.spar); const names = m.w.foes.map(f => f.name); assert.equal(new Set(names).size, names.length);
  const r = play('wor-025', 0); assert.equal(r.ui.kind, 'game'); assert.equal(r.w.foes.length, 0);
});

test('every journey, escape and pursuit can be finished', () => {
  each(['explore', 'escort', 'escape', 'chase', 'stealth', 'fly'], (ch, b, k) => {
    const m = make(ch.id, k); m.w.god = true;
    autoplay(m, { limit: 120, onStep: m => { if (m.i > k) m.phase = 'done'; } });
    assert.ok(m.i > k && !m.gaveUp, `${ch.id}:${k} ${b.type} ${b.obj}`);
  });
  each(['defend'], (ch, b, k) => { const m = play(ch.id, k); if (FOES[b.foe]?.ai === 'giant' || R.headcount(b.foe, b.foeName, m.cast)) assert.ok(m.g.holdFor, ch.id); });
});

test('the older, shorter staging still works with routes switched off', () => {
  F.routes = false;
  try { for (const [id, k] of [['wok-036', 2], ['ob-048', 0], ['wok-001', 3], ['wok-023', 2], ['ob-113', 1], ['wok-001', 1], ['ob-050', 0]]) { const m = play(id, k); autoplay(m, { limit: 120, onStep: m => { if (m.i > k) m.phase = 'done'; } }); assert.ok(m.i > k, id); } }
  finally { F.routes = true; }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, noInput } from '../../games/house-of-leaves/js/sim.js';
import { Pilot } from '../../games/house-of-leaves/js/pilot.js';
import { T, FOES, BOSSES, PERKS } from '../../games/house-of-leaves/js/tuning.js';
import * as D from '../../games/house-of-leaves/js/story/dsl.js';
import { CHAPTERS, SCENES, sceneById, TOTAL_PAGES } from '../../games/house-of-leaves/js/story/index.js';
import { CAST } from '../../games/house-of-leaves/js/cast.js';
import { LOOKS } from '../../games/house-of-leaves/js/gfx/looks.js';
import { buildLevel, anchor } from '../../games/house-of-leaves/js/maps.js';
import * as Save from '../../games/house-of-leaves/js/save.js';
import { LIM } from '../../games/house-of-leaves/core/net.js';
import { autoQuality, Governor, lowerTier, TIERS, QUALITY } from '../../games/house-of-leaves/js/gfx/quality.js';

const DT = 1 / 60;
const yard = buildLevel(D.arena({ span: 30 }), 'yard');
function ring(o = {}, s = {}) {
  const sc = { ...D.scene('yard', { who: 'navy', map: D.arena(), steps: [D.wait('Wait', 0, 999, { r: 0.01 })], mods: { noSupply: true }, ...s }), key: 'yard', id: 0, ch: 0, k: 0 };
  const g = new Sim(sc, { level: yard, ...o });
  const a = anchor(yard, 1); g.place(a.x, a.z); g.p.yaw = 0; g.events.length = 0;
  return g;
}
const run = (g, sec, I = {}) => { const ev = []; for (let i = 0; i < Math.round(sec / DT); i++) { g.update(DT, { ...noInput(), ...I }); ev.push(...g.events.splice(0)); } return ev; };
const press = (g, a, I = {}) => run(g, DT, { [a]: true, ...I });
const foe = (g, k = 'shade', d = 1.5) => { const f = g.spawn(k, g.p.x, g.p.z + d, { id: 100 + g.foes.length }); f.st = 'move'; f.cd = 99; return f; };
const has = (ev, t) => ev.some(e => e.type === t);

test('the book is whole: every chapter from the introduction to the appendices', () => {
  const nums = CHAPTERS.map(c => c.num);
  for (const n of ['0', 'I', 'V', 'IX', 'X', 'XIII', 'XX', 'XXI', 'XXIII', 'Ex', 'A1', 'A2', 'A3', 'A4', 'A5']) assert.ok(nums.includes(n), n);
  assert.equal(nums.filter(n => /^[IVX]+$/.test(n)).length, 23);
  assert.ok(CHAPTERS.length <= LIM.chapters && PERKS.length <= LIM.perks);
  for (const c of CHAPTERS) {
    assert.ok(c.title && c.src && c.blurb && c.part, c.num);
    assert.ok(c.scenes.length >= 1 && c.scenes.length <= 8 && c.pages <= 40, c.num);
  }
  for (const s of SCENES) {
    assert.equal(sceneById(s.id), s); assert.ok(s.id <= LIM.scenes);
    assert.ok(CAST[s.who], s.key); assert.ok(LOOKS[s.look], `${s.key} look ${s.look}`);
    assert.ok(s.steps.length >= 1 && s.steps.length <= 15, s.key);
    for (const n of s.notes) assert.equal(n.split('|').length, 2, n);
    for (const w of [...s.with, ...s.cast.map(c => c[0])]) assert.ok(CAST[w], `${s.key} ${w}`);
    for (const st of s.steps) {
      for (const k of ['who', 'join', 'npc', 'leave']) for (const w of [].concat(st[k] || [])) assert.ok(CAST[w], `${s.key} ${w}`);
      if (st.bossName) assert.ok(BOSSES[st.kind || 'minotaur'], `${s.key} ${st.kind}`);
      for (const it of st.items || []) if (it.npc) assert.ok(CAST[it.npc], `${s.key} ${it.npc}`);
      for (const f of [st.foes, st.ambush, st.chaser].filter(Boolean).flatMap(D.parseFoes).flat()) assert.ok(FOES[f], `${s.key} ${f}`);
    }
  }
});

test('levels are the same for everyone', () => {
  const s = SCENES.find(s => s.map.kind === 'maze');
  const a = buildLevel(s.map, s.key), b = buildLevel(s.map, s.key);
  assert.deepEqual(a.path.map(p => [p.x, p.z]), b.path.map(p => [p.x, p.z]));
  assert.equal(a.props.length, b.props.length);
});

test('every scene can be finished', () => {
  for (const s of SCENES) {
    const g = new Sim(s, { quick: true, god: true }), P = new Pilot({ skip: true, gap: 0.05 });
    assert.ok(g.nid <= LIM.obj, s.key);
    let t = 0;
    while (!g.done && t < 400) { g.update(1 / 30, P.input(g, 1 / 30)); g.events.length = 0; t += 1 / 30; }
    assert.ok(g.done, `${s.key} ${s.title}: stuck on ${g.step?.text}`);
    assert.ok(Math.abs(g.p.x) * 10 < LIM.coord && Math.abs(g.p.z) * 10 < LIM.coord, s.key);
  }
});

test('movement answers at once and stops quickly', () => {
  const g = ring();
  run(g, T.accelSec + 0.03, { mz: 1 }); assert.ok(Math.abs(g.p.vz - T.runMps) < 0.01);
  run(g, T.stopSec + 0.03); assert.equal(g.p.vz, 0);
  run(g, 0.3, { mz: 1, sprint: true }); assert.ok(Math.abs(g.p.vz - T.sprintMps) < 0.01);
});

test('strikes land after their lead, freeze briefly and chain', () => {
  const g = ring(), f = foe(g); f.hp = f.maxHp = 999;
  press(g, 'strike'); assert.equal(g.p.st, 'strike');
  run(g, T.combo[0].leadMs / 1000 - 2 * DT); assert.equal(f.hp, 999);
  run(g, 3 * DT); assert.equal(f.hp, 999 - T.combo[0].dmg); assert.ok(g.stop > 0);
  // pressed early, remembered
  run(g, 0.1); press(g, 'strike'); run(g, 0.2); assert.equal(g.p.act, 1);
  run(g, 0.15); press(g, 'strike'); run(g, 0.3); assert.equal(g.p.act, 2);
  run(g, 2); press(g, 'strike'); assert.equal(g.p.act, 0);
});

test('a strike turns toward a nearby foe', () => {
  const g = ring(), f = foe(g, 'shade', 2.5); f.x += 1.2;
  press(g, 'strike'); assert.ok(Math.abs(g.p.yaw - Math.atan2(f.x - g.p.x, f.z - g.p.z)) < 0.05);
});

test('dodging avoids harm, and a late dodge is rewarded', () => {
  const g = ring(), f = foe(g); g.p.charge = 0;
  press(g, 'dodge', { mx: 1 }); assert.equal(g.p.st, 'dodge');
  assert.equal(g.hurt(20, f), false); assert.equal(g.stats.perfect, 1); assert.ok(g.slow > 0 && g.p.charge >= T.perfectCharge);
  run(g, 2); assert.equal(g.p.st, 'move');
});

test('harm has mercy, a last stand, and falling sends you back', () => {
  const g = ring(), f = foe(g);
  assert.ok(g.hurt(10, f)); assert.equal(g.hurt(10, f), false); assert.equal(g.p.hp, 90);
  run(g, T.mercyMs / 1000 + 0.05); g.p.hp = 15; g.hurt(10, f); assert.ok(Math.abs(g.p.hp - (15 - 10 * T.lastStandMul)) < 1e-6);
  g.p.inv = 0; g.hurt(500, f); assert.equal(g.p.st, 'down');
  assert.ok(has(run(g, T.soloDownSec + 0.1), 'respawn')); assert.equal(g.p.hp, g.p.maxHp);
  run(g, 2.2); g.hurt(10, null); assert.equal(g.p.hp, 90, 'no hidden help in ranked play');
  const e = ring({ adapt: true }); e.stats.deaths = 2; e.hurt(10, null); assert.ok(e.p.hp > 90, 'eases after a fall when assisted');
  const w = ring({ perks: { ward: 1 } }); w.hurt(500, null); assert.ok(w.p.hp > 0 && w.p.st !== 'down');
});

test('flash stuns and exposes; armour yields to light', () => {
  const g = ring(), f = foe(g, 'keeper', 4);
  g.damage(f, 10); const plain = f.maxHp - f.hp; f.hp = f.maxHp;
  press(g, 'flash', { aim: 0 }); assert.ok(has(run(g, 0.15), 'flash'));
  assert.equal(f.st, 'stun'); assert.ok(f.exposed > 0); assert.ok(g.p.charge < 55);
  const before = f.hp; g.damage(f, 10); assert.ok(before - f.hp > plain * 3);
  run(g, 0.5); g.p.charge = 0; assert.ok(has(press(g, 'flash'), 'deny'));
});

test('calling reveals and flares burn', () => {
  const g = ring({}, { notes: ['a|b', 'c|d', 'e|f'] }), f = foe(g, 'echo', 12);
  const hidden = g.objs.find(o => o.hidden); hidden.x = g.p.x + 3; hidden.z = g.p.z;
  press(g, 'call'); run(g, 0.2); assert.ok(f.seen && f.exposed > 0 && hidden.seen > g.t);
  run(g, 0.6); assert.ok(has(press(g, 'call'), 'deny'));
  const h = ring(), s = foe(h, 'keeper', 5);
  press(h, 'flare', { aim: 0 }); run(h, 3); assert.equal(h.p.flares, T.flaresStart - 1); assert.ok(s.hp < s.maxHp);
});

test('every foe telegraphs long enough and only a few attack at once', () => {
  for (const [k, d] of Object.entries(FOES)) assert.ok(d.wind >= 0.5, k);
  const g = ring({ god: true });
  for (let i = 0; i < 6; i++) { const f = g.spawn('shade', g.p.x + Math.cos(i) * 3, g.p.z + Math.sin(i) * 3, { id: i }); f.st = 'move'; }
  let most = 0; for (let i = 0; i < 300; i++) { run(g, DT); most = Math.max(most, g.foes.filter(f => f.st === 'wind').length); }
  assert.ok(most >= 1 && most <= T.meleeTokens, String(most));
});

test('the Growl cannot be killed', () => {
  const g = ring(), f = foe(g, 'beast'); g.damage(f, 1e6, { melee: true }); assert.ok(!f.dead && has(g.events, 'immune'));
});

test('choices branch and lines queue in order', () => {
  const g = ring({}, { intro: ['One.', 'Tom: Two.'], steps: [D.choose('Pick', 1, 'Which?', [['A', 'Left.'], ['B', 'Right.', 'flare']])] });
  run(g, DT); assert.equal(g.line.text, 'One.');
  g.skipLine(); run(g, DT); assert.equal(g.line.who, 'Tom');
  g.useObj(g.step.obj); assert.ok(g.choice); run(g, DT, { pick: 1 }); run(g, DT);
  assert.equal(g.line.text, 'Right.'); assert.ok(g.ending); assert.equal(g.p.flares, 4);
  run(g, 12); assert.ok(g.done);
});

test('progress is kept compactly and validly', () => {
  let d = Save.blankSave(); assert.ok(!Save.started(d));
  for (const c of CHAPTERS) {
    for (let i = 0; i < c.pages; i++) d = Save.withPage(d, c.i, i);
    d = Save.finishChapter(d, c.i, 1000 + c.i, c.i % 2 === 0);
    const o = Save.offer(d, c.i); if (o.length) d = Save.withPerk(d, o[0].id);
    assert.ok(Save.validSave(d));
  }
  assert.equal(Save.pageCount(d), TOTAL_PAGES); assert.equal(Save.cleared(d), CHAPTERS.length);
  assert.ok(JSON.stringify(d).length < 1024);
  for (let i = 0; i < 9; i++) d = Save.withPerk(d, 'ward'); assert.equal(Save.perksOf(d).ward, 1);
  d = Save.finishChapter(d, 0, 5, false); assert.equal(Save.doneOf(d, 0), 2); assert.ok(d.best >= 1000);
  assert.equal(Save.foundIn(d, SCENES[0]).size, SCENES[0].notes.length);
  assert.deepEqual(Save.bookmark({ ...d, at: 47, sc: 7 }).c, CHAPTERS.length - 1);
  assert.match(Save.describe(d), /chapters/);
});

test('graphics tiers suit the device and step down under load', () => {
  assert.equal(autoQuality({ mobile: true }), 'low'); assert.equal(autoQuality({ mobile: true, gpu: 'Apple GPU' }), 'medium'); assert.equal(autoQuality({ mobile: true, gpu: 'Mali-G52' }), 'low'); assert.equal(autoQuality({ gpu: 'ANGLE (SwiftShader)' }), 'min'); assert.equal(autoQuality({ gpu: 'NVIDIA', cores: 8 }), 'high');
  for (let i = 1; i < TIERS.length; i++) assert.ok(QUALITY[TIERS[i]].maxPx > QUALITY[TIERS[i - 1]].maxPx);
  assert.equal(lowerTier('min'), 'min');
  const gov = new Governor(); let out; for (let i = 0; i < 2000 && out !== 'lower'; i++) out = gov.sample(1 / 15);
  assert.equal(out, 'lower');
  const cap = new Governor(); for (let i = 0; i < 3000; i++) assert.notEqual(cap.sample(1 / 30), 'lower');
  assert.ok(cap.capped && cap.dyn === 1);
});

test('timing windows hold at their edges and across step rates', () => {
  // a press too early in a long recovery is forgotten
  const g = ring(); g.setSt(g.p, 'hurt'); g.p.stT = -0.5; press(g, 'strike'); run(g, 1); assert.equal(g.p.comboT > 5, true);
  // mercy ends on time
  const h = ring(); h.hurt(5, null); run(h, T.mercyMs / 1000 - 0.05); assert.equal(h.hurt(5, null), false); run(h, 0.1); assert.equal(h.hurt(5, null), true);
  // falling clears the buffer
  const k = ring(); k.p.buf = 'strike'; k.p.bufT = 1; k.hurt(999, null); assert.equal(k.p.buf, null);
  const far = hz => { const s = ring(), z = s.p.z; for (let i = 0; i < hz; i++) s.update(1 / hz, { ...noInput(), mz: 1 }); return s.p.z - z; };
  assert.ok(Math.abs(far(30) - far(144)) < 0.15);
});

test('a runner keeps their feet on the spiral stair', () => {
  const g = new Sim(SCENES.find(s => s.key === 'XI.1'), { god: true }), S = g.L.spiral;
  g.queue.length = 0; g.line = null; g.foes.length = 0;
  g.place(...S.at(0.6, 13.5)); run(g, 0.1);
  const y0 = g.p.y;
  for (let i = 0; i < 90; i++) {
    const [x, z] = S.at(S.tOf(g.p.x, g.p.z) - 0.06, 13.5), dx = x - g.p.x, dz = z - g.p.z, d = Math.hypot(dx, dz);
    run(g, DT, { mx: dx / d, mz: dz / d, sprint: true });
    assert.ok(Math.abs(g.p.y - g.L.floor(g.p.x, g.p.z)) < 0.02, `feet ${g.p.y - g.L.floor(g.p.x, g.p.z)} m off the stair`);
  }
  assert.ok(g.p.y - y0 > 1.5, 'climbed');
});

test('the story can show, hide, move and pose the people in a scene', () => {
  let seen = 0;
  for (const s of SCENES) {
    const fx = s.steps.flatMap(t => [t.fx, t.after, ...(t.items || []).map(i => i.fx), ...(t.opts || []).map(o => o.fx)]).flat().filter(f => /^(show|hide|pose|move):/.test(f || ''));
    if (!fx.length) continue;
    const g = new Sim(s);
    for (const f of fx) {
      const [k, who, arg] = f.split(':'), n = g.npcs.find(n => n.who === who); assert.ok(n, `${s.key}: ${f}`);
      g.effect(f, g.step); seen++;
      if (k === 'show') assert.ok(!n.hidden && !n.gone, f); else if (k === 'hide') assert.ok(n.gone, f); else if (k === 'pose') assert.equal(n.st, arg);
    }
  }
  assert.ok(seen > 10);
  const g = new Sim(SCENES.find(s => s.key === 'A4.1')), doe = g.npcs[0];
  g.remoteStep(0); g.update(0.1, noInput()); assert.ok(!doe.hidden && doe.y < 0 && doe.speed > 0);
  for (let i = 0; i < 100; i++) g.update(0.1, noInput());
  assert.ok(!doe.wade && doe.y === 0 && doe.x < g.L.waterX);
});

test('large things a scene sets aside keep clear of the ways in', () => {
  for (const s of SCENES) for (const [name, at, , , , po] of s.map.props || []) {
    if (po?.aside === undefined) continue;
    const L = buildLevel(s.map, s.key), r = anchor(L, at).room, b = L.props.find(p => p.placed && p.name === name).box;
    assert.ok(!r.doors.some(d => d.x + d.w / 2 + 1 > b.x0 && d.x - d.w / 2 - 1 < b.x1 && d.z + d.d / 2 + 1 > b.z0 && d.z - d.d / 2 - 1 < b.z1), `${s.key}: ${name}`);
  }
});

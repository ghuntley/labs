import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from './play.mjs';
import { CHAPTERS, PARTS } from '../../games/service-model/js/story/index.js';
import * as D from '../../games/service-model/js/story/dsl.js';
import { CAST, VOICES } from '../../games/service-model/js/story/cast.js';
import { script } from '../../games/service-model/js/story/script.js';
import { Game, noInput } from '../../games/service-model/js/sim.js';
import { Pilot, regions, waypoint, wayAhead } from '../../games/service-model/js/pilot.js';
import { buildWorld, WORLD_IDS } from '../../games/service-model/js/world/index.js';
import { T, F } from '../../games/service-model/js/tuning.js';
import { R } from '../../games/service-model/js/rules.js';
import { LOOKS } from '../../games/service-model/js/gfx/looks.js';
import { BOTS, PROPS, KITS } from '../../games/service-model/js/gfx/manifest.js';

const W = buildWorld('services');
const arena = (steps, o = {}, extra = {}) => new Game(D.chapter({ id: 't', at: 'services', start: [0, 40, 0], noExtras: true, steps, ...extra }), W, o);
const run = (g, s, I = {}, dt = 1 / 60) => { for (let t = 0; t < s - 1e-9; t += dt) g.update(dt, { ...noInput(), ...I }); };
const press = (g, k, I = {}) => g.update(1 / 60, { ...noInput(), ...I, [k]: true });
const far = () => D.go([0, -20], 'far');

test('the whole book is present, in order', () => {
  assert.equal(CHAPTERS.length, R.chapters);
  assert.deepEqual(CHAPTERS.filter(c => /^\d/.test(c.n)).map(c => +c.n), Array.from({ length: 31 }, (_, i) => i + 1));
  assert.equal(CHAPTERS.at(-1).n, 'E');
  let page = 0;
  for (const c of CHAPTERS) {
    assert.ok(PARTS[c.part] && c.title && c.blurb, c.id);
    assert.ok(c.pages[0] >= page && c.pages[1] >= c.pages[0], c.id); page = c.pages[1];
    assert.equal(c.rec.length, 4, c.id);
    assert.ok(c.steps.length < R.steps);
    for (const s of c.steps) assert.ok(s.pg >= c.pages[0] && s.pg <= c.pages[1], `${c.id} step on page ${s.pg}`);
    const seen = new Set([...c.steps, ...c.rec].map(s => s.pg));
    for (let n = c.pages[0]; n <= c.pages[1]; n++) assert.ok(seen.has(n), `${c.id}: nothing from page ${n}`);
  }
  assert.ok(WORLD_IDS.length <= R.districts);
});

for (const c of CHAPTERS) test(`${c.id} ${c.title} can be played to the end`, () => {
  const { g } = play(c);
  assert.ok(g.done); assert.ok(g.score > 0 && g.score <= R.maxScore); assert.ok(g.grade >= 1 && g.grade <= 5);
});

test('every chapter resumes from any step', () => {
  for (const c of CHAPTERS) for (let i = 1; i < c.steps.length; i++) {
    const g = new Game(c, buildWorld(c.at), { from: i, idx: c.idx });
    assert.ok(g.si >= i, `${c.id}:${i}`);
    for (const a of [g.p, ...g.actors.values()]) assert.ok(Number.isFinite(a.x + a.y + a.z + a.yaw), `${c.id}:${i} ${a.id}`);
  }
});

test('records can be reached', () => {
  for (const c of CHAPTERS) {
    const w = buildWorld(c.at), g = new Game(c, w, { idx: c.idx });
    for (const r of g.records) {
      const [x, z] = w.G.free(r.x, r.z);
      assert.ok(Math.hypot(x - r.x, z - r.z) < T.reachM, `${c.id} record ${r.title} is buried`);
      assert.ok(regions(w)(x, z) >= 0, `${c.id} record ${r.title} is outside the world`);
    }
  }
});

test('speakers, bodies, props and looks all exist', () => {
  for (const [k, K] of Object.entries(CAST)) if (!K.body.startsWith('h:')) assert.ok(BOTS[K.body], k);
  const prop = k => assert.ok(PROPS[k] || KITS.world.models[k], 'prop ' + k);
  for (const c of CHAPTERS) {
    for (const l of script(c)) assert.ok(['N', 'C', 'I', 'R'].includes(l.kind) || CAST[l.kind] || VOICES[l.kind], `${c.id}: ${l.who}`);
    if (c.look) assert.ok(LOOKS[c.look], c.look);
    const txt = JSON.stringify([c.setup, c.steps]);
    for (const m of txt.matchAll(/["';>] ?look (\w+)/g)) assert.ok(LOOKS[m[1]], m[1]);
    for (const m of txt.matchAll(/["';>] ?hold \w+ (\w+)/g)) prop(m[1]);
    for (const s of c.steps) { if (s.prop) prop(s.prop); if (s.item) prop(s.item); }
  }
});

test('movement starts quickly, stops sooner and is frame-rate independent', () => {
  const dist = [30, 60, 144].map(hz => { const g = arena([far()]); run(g, 1, { y: 1 }, 1 / hz); return g.p.z - 40; });
  assert.ok(Math.abs(dist[0] - dist[2]) < 0.1, String(dist));
  assert.ok(dist[1] > T.jogMps * 0.85);
  const g = arena([far()]); run(g, T.accelS + 0.02, { y: 1 }); assert.ok(Math.hypot(g.p.vx, g.p.vz) > T.jogMps * 0.98);
  run(g, T.stopS + 0.02); assert.equal(Math.hypot(g.p.vx, g.p.vz), 0);
});

test('sidesteps are buffered inside the window only', () => {
  const total = T.dodgeS + T.dodgeCooldownS;
  for (const [early, fires] of [[T.bufferMs / 2000, true], [T.bufferMs / 1000 + 0.15, false]]) {
    const g = arena([far()]); press(g, 'dodgeP'); assert.equal(g.p.dodgeN, 1);
    run(g, total - early - 1 / 60); press(g, 'dodgeP'); run(g, early + 0.1);
    assert.equal(g.p.dodgeN, fires ? 2 : 1);
  }
});

test('damage respects mercy, the sidestep and the last sliver', () => {
  const g = arena([D.endure(60, 'hold')]);
  assert.ok(g.hurt(20)); assert.ok(!g.hurt(20)); assert.equal(g.p.hp, 80);
  run(g, T.mercyS + 0.2); press(g, 'dodgeP'); assert.ok(!g.hurt(20));
  run(g, 1); assert.ok(g.hurt(500)); assert.equal(g.p.hp, 5);
  run(g, T.mercyS + 0.2); g.p.hp = 5; g.hurt(50); assert.ok(g.down);
  run(g, T.retryS + 1.2); assert.ok(!g.down); assert.equal(g.p.hp, T.maxHp); assert.ok(g.pressure < 1);
});

test('the first shot misses and blasts are telegraphed', () => {
  const g = arena([D.endure(60, 'hold', { blasts: 1 })]);
  g.fire(null); const h = g.hazards[0];
  assert.ok(Math.hypot(h.x - g.p.x, h.z - g.p.z) > h.r); assert.ok(h.warn >= 0.8);
  g.blast(g.p.x, g.p.z); run(g, T.blastWarnS - 0.1); assert.equal(g.p.hp, 100); run(g, 0.3); assert.ok(g.p.hp < 100);
});

test('pursuers keep up in an escape and lunge across the path', () => {
  const chase = dodge => {
    const g = arena([D.flee([0, -5], 'run', { foes: [['librarian', [0, 50], 1]] }), far()]);
    let lunged = 0;
    for (let i = 0; i < 60 * 12 && g.si === 0; i++) {
      const a = g.S.foes[0].foe, I = { ...noInput(), y: -1 };
      if (a.wind && a.st === 'wind') { lunged++; if (dodge && a.wind - a.t < 0.3) { I.x = 1; I.dodgeP = true; } }
      g.update(1 / 60, I);
    }
    return { lunged, hits: g.stats.hits, si: g.si };
  };
  const careless = chase(false), careful = chase(true);
  assert.ok(careless.lunged > 0 && careless.hits > 0, JSON.stringify(careless));
  assert.equal(careful.hits, 0); assert.equal(careful.si, 1);
});

test('chores pay for timing', () => {
  const g = arena([D.chore([0, 40], 'polish', 2), far()]);
  run(g, 0.05); press(g, 'useP'); assert.ok(g.chore); run(g, 0.3);
  const C = g.chore; C.ph = C.c + C.w; run(g, 1 / 60); press(g, 'useP'); assert.equal(C.res, 'miss');
  run(g, 0.4); C.ph = C.c + C.w * 0.4; press(g, 'useP'); assert.equal(C.res, 'good');
  run(g, 0.4); C.ph = C.c; press(g, 'useP'); assert.equal(g.stats.perfect, 1); assert.equal(g.chore, null);
});

test('wrong answers return to the question', () => {
  const g = arena([D.ask('I: Which?', [['right', 'I: Yes.'], ['wrong', 'I: No.']], { fixed: true }), far()]);
  run(g, 0.3); g.update(0.02, { ...noInput(), pick: 1 }); assert.ok(g.dlg);
  g.skipAll(); assert.ok(g.ask.opts[1].out);
  run(g, 0.3); g.update(0.02, { ...noInput(), pick: 0 }); g.skipAll();
  assert.equal(g.stats.right, 1); assert.equal(g.goalText, 'far');
});

test('voiced lines last as long as their recording', () => {
  const lines = 'N: One line here.\nC: And another.';
  const g = arena([D.say(lines), far()], { voice: () => 3 });
  run(g, 3); assert.equal(g.dlg.i, 0); run(g, 0.5); assert.equal(g.dlg.i, 1);
  run(g, 0.2); press(g, 'useP'); assert.equal(g.dlg, null);
  const h = arena([D.say(lines), far()], { voice: () => 3, follow: false }); run(h, 5); assert.equal(h.dlg.i, 0);
  const u = arena([D.say(lines), far()]); run(u, 8); assert.equal(u.dlg.i, 0);
  const b = arena([D.bark('N: A parting word.')], { voice: () => 2 }); run(b, 1); assert.ok(!b.done); run(b, 2); assert.ok(b.done);
});

test('commendation multiplies points and assists soften harm', () => {
  const g = arena([far()], { commend: () => true, assist: 1 });
  g.add(100); assert.equal(g.score, 150); g.hurt(20); assert.equal(g.p.hp, 90);
  assert.equal(typeof F.buffer, 'boolean');
});

test('the guide leads through doors between areas', () => {
  const g = arena([far()], {}, { start: 'yard', setup: 'off nodiag' });
  const s = W.spots.c1; assert.equal(waypoint(g, s.x, s.z).door.a, 'diagdoor');
  assert.ok(new Pilot().input(g, 0.016));
});

test('a remark still being spoken finishes before the next conversation', () => {
  const g = arena([D.go([0, 40], 'here', { bark: 'N: First remark.\nN: Second remark.' }), D.say('C: Afterwards.'), far()], { voice: () => 3 });
  g.stepT = 0; g.S.tg[0].x += 50; run(g, 1); g.S.tg[0].x = g.p.x; run(g, 0.1);
  assert.equal(g.dlg.line.text, 'First remark.'); assert.ok(g.dlg.t >= 1);
  assert.ok(!g.events.some(e => e.type === 'line'));
  run(g, 2.5); assert.equal(g.dlg.line.text, 'Second remark.');
  run(g, 3.4); assert.equal(g.dlg.line.text, 'Afterwards.');
});

test('collision is the same with and without geometry', () => {
  const sig = w => JSON.stringify([w.G.solids.map(s => [s.x, s.z, s.hw, s.hd]), Object.keys(w.spots), w.extras.length]);
  for (const id of WORLD_IDS) assert.equal(sig(buildWorld(id, { geo: true, det: 0 })), sig(buildWorld(id)), id);
});

test('a bookmark restores position, half-done errands, conversation and tallies', async () => {
  const { capture, restore, resumeStep } = await import('../../games/service-model/js/bookmark.js');
  const steps = [D.say('C: One.\nC: Two.\nC: Three.'), D.gather([[0, 36], [2, 36], [-2, 36]], 'gather'), D.carry([0, 38], [0, 30], 'cube', 'carry', { say: 'C: Done.' }), far()];
  const ch = D.chapter({ id: 't', at: 'services', start: [0, 40, 0], noExtras: true, steps });
  const again = g => { const b = JSON.parse(JSON.stringify(capture(g))); const n = new Game(ch, W, { from: b.st, score: g.score }); assert.ok(restore(n, b)); return n; };
  const g = new Game(ch, W, {}); g.advance();
  let n = again(g); assert.equal(n.dlg.line.text, 'Two.'); assert.deepEqual(n.events.filter(e => e.type === 'line').map(e => e.text), ['Two.']);
  g.skipAll(); g.reach(g.S.tg[1]); g.place(g.p, [1, 39, 0.5]); g.add(50, 100); g.stats.good = 2;
  n = again(g); assert.equal(n.S.got, 1); assert.ok(n.S.tg[1].done); assert.ok(Math.abs(n.p.x - 1) < 0.01 && Math.abs(n.p.z - 39) < 0.01);
  assert.equal(n.max, 100); assert.equal(n.earned, 50); assert.equal(n.stats.good, 2);
  g.reach(g.S.tg[0]); g.reach(g.S.tg[2]); g.reach(g.S.tg[0]);
  n = again(g); assert.equal(n.p.carry, 'cube'); assert.equal(n.S.tg[0].stage, 1);
  g.reach(g.S.tg[0]); assert.equal(resumeStep(g), 3);
  n = again(g); assert.equal(n.si, 3);
  assert.equal(restore(n, { ch: 't', st: 3, id: 'stale' }), false);
  assert.equal(restore(n, { ...capture(n), at: [1e9, 1e9, 0] }), true); assert.ok(Math.abs(n.p.x) < 100);
});

test('every chapter can be bookmarked and resumed anywhere', async () => {
  const { capture, restore } = await import('../../games/service-model/js/bookmark.js');
  for (const c of CHAPTERS) {
    const w = buildWorld(c.at), g = new Game(c, w, { idx: c.idx, god: true, auto: true }), P = new Pilot({ read: 0.5 });
    for (let i = 0; i < 30 * 60 && !g.done; i++) {
      g.update(1 / 30, P.input(g, 1 / 30)); g.events.length = 0;
      if (i % 97 === 50) { const b = JSON.parse(JSON.stringify(capture(g))); if (!b) continue; const n = new Game(c, w, { idx: c.idx, from: b.st, score: g.score }); assert.ok(restore(n, b), `${c.id}:${b.st}`); assert.ok(Number.isFinite(n.p.x + n.p.y + n.p.z)); }
    }
  }
});

test('escapes and guided walks know the way ahead', () => {
  const g = arena([D.flee([0, -5], 'run', { foes: [['librarian', [0, 50], 1]] }), far()]);
  run(g, 0.1);
  assert.ok(Math.abs(Math.abs(wayAhead(g)) - Math.PI) < 0.4);
  assert.equal(wayAhead(arena([far()])), null);
  let n = 0, found = 0;
  for (const c of CHAPTERS) c.steps.forEach((s, i) => {
    if (s.t !== 'follow' && s.t !== 'flee') return;
    const h = new Game(c, buildWorld(c.at), { idx: c.idx, from: i, god: true }), P = new Pilot({ read: 0.1 });
    for (let k = 0; k < 3000 && h.si === i && (h.locked || h.S?.phase !== 'main'); k++) h.update(1 / 30, P.input(h, 1 / 30));
    const w = wayAhead(h); n++;
    if (w !== null) { assert.ok(Number.isFinite(w)); found++; }
  });
  assert.ok(n > 15 && found >= n - 2, `${found} of ${n}`);
});

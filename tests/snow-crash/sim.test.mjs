import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { compile, render } from './story/build.mjs';
import * as C from '../../games/snow-crash/core/campaign.js';
import { MODES, create, isAction } from '../../games/snow-crash/core/game.js';
import { emptyInput } from '../../games/snow-crash/core/sim.js';
import { Bot } from '../../games/snow-crash/core/bot.js';
import { T, FEEL } from '../../games/snow-crash/core/tuning.js';
import { AREAS, layout, findPath, free } from '../../games/snow-crash/core/levels.js';
import { ROUTES } from '../../games/snow-crash/core/track.js';
import { blankSave, validSave, NET } from '../../games/snow-crash/core/net.js';

const H = 1 / 60;
const inp = o => ({ ...emptyInput(), ...o });
const press = (k, o) => inp({ [k]: true, ['p' + k]: true, ...o });
const run = (g, s, I = inp({})) => { for (let i = 0; i < Math.round(s * 60); i++) g.update(H, typeof I === 'function' ? I(g) : I); };
function playOut(g, max = 300) { const b = new Bot(); b.gap = 0.3; while (!g.over && g.t < max) { g.update(H, b.read(g, H)); g.events.length = 0; } return g; }
const all = C.CHAPTERS.flatMap(c => c.beats.map((b, i) => ({ c, b, i })));
const find = f => { const x = all.find(({ b }) => f(b)); return o => C.startBeat(x.c.n, x.i, o); };

test('the compiled story matches its source and covers every chapter', () => {
  const src = readFileSync(new URL('./story/story.txt', import.meta.url), 'utf8');
  assert.equal(readFileSync(new URL('../../games/snow-crash/story/chapters.js', import.meta.url), 'utf8'), render(compile(src)), 'run node tests/snow-crash/story/build.mjs');
  assert.equal(C.CHAPTERS.length, 71); assert.ok(C.BEATS <= NET.maxBeat);
  let page = 0;
  C.CHAPTERS.forEach((c, i) => {
    assert.equal(c.n, i + 1); assert.ok(c.title && C.POV[c.pov] && C.ACTS[c.act]); assert.ok(c.beats.length >= 1 && c.beats.length <= 10);
    for (const b of c.beats) {
      assert.ok(MODES[b.mode] && b.goal && b.lines.length, `${c.n} ${b.mode}`);
      if (['drive', 'skate', 'boat', 'fly'].includes(b.mode)) assert.ok(ROUTES[b.set], b.set);
      if (b.mode === 'explore' || b.mode === 'hound') assert.ok(AREAS[b.set], b.set);
      for (const [p, who, text] of b.lines) { assert.ok(p >= page - 3 && p <= 306 && who && text.length > 1, `${c.n}: ${text}`); page = Math.max(page, p); }
    }
  });
  assert.ok(page >= 304);
  assert.deepEqual(new Set(C.CHAPTERS.map(c => c.pov)), new Set(['hiro', 'yt', 'fido', 'jason', 'mom', 'enzo']));
});

test('every set and cast member named in the story exists', () => {
  const sets = readFileSync(new URL('../../games/snow-crash/js/world/sets.js', import.meta.url), 'utf8');
  const cast = readFileSync(new URL('../../games/snow-crash/js/world/cast.js', import.meta.url), 'utf8');
  const body = id => { id = id.replace(/bw$/, '').replace('juanitaw', 'juanita'); return new RegExp(`\\b${id}: \\['(\\w+)'`).exec(cast)?.[1] || id; };
  for (const { b, c } of all) {
    if (['drive', 'skate', 'boat', 'fly'].includes(b.mode)) continue;
    assert.match(sets, new RegExp(`\\n  ${b.set}\\(S`), `set ${b.set}`);
    for (const id of [b.p.pov || c.pov, ...(b.p.cast && b.p.cast !== 'none' ? b.p.cast.split(',') : []), ...(b.p.follow ? [b.p.follow] : [])])
      if (id !== 'fido') assert.ok(existsSync(new URL(`../../games/snow-crash/assets/cast/${body(id)}.bin`, import.meta.url)), `cast ${id}`);
  }
});

test('a scripted player wins every scene, in full and shortened', () => {
  for (const { c, i, b } of all) for (const quick of [false, true]) {
    const g = playOut(C.startBeat(c.n, i, { quick }));
    assert.equal(g.state, 'won', `${c.n}.${i} ${b.mode} ${quick ? 'quick' : ''}: ${g.why || g.progress}`);
    assert.ok(g.score > 0 && g.score < 20000, `${c.n}.${i} score ${g.score}`);
    assert.ok(g.pose().every(Number.isFinite)); assert.equal(g.verbs().length, 3); assert.ok(Array.isArray(g.hud().meters));
    if (!g.manualLines) assert.equal(g.said, g.lines.length);
  }
});

test('fights stay winnable on every difficulty', () => {
  for (const { c, i, b } of all) if (['duel', 'shoot', 'hound'].includes(b.mode) || b.p.foes) for (const diff of ['story', 'hard']) assert.equal(playOut(C.startBeat(c.n, i, { diff })).state, 'won', `${c.n}.${i} ${diff}`);
});

test('the simulation is deterministic and holds up at 30 and 144 Hz', () => {
  const mk = find(b => b.mode === 'duel');
  const a = playOut(mk()), b = playOut(mk()); assert.equal(a.score, b.score); assert.equal(a.t, b.t);
  for (const hz of [30, 144]) for (const m of ['drive', 'skate', 'explore', 'duel', 'shoot']) {
    const g = find(x => x.mode === m)({ quick: true, god: true }), bot = new Bot();
    while (!g.over && g.t < 60) g.update(1 / hz, bot.read(g, 1 / hz));
    assert.equal(g.state, 'won', `${m} at ${hz} Hz`);
  }
});

test('every area connects its start to its exit', () => {
  for (const k in AREAS) { const L = layout(k); assert.ok(free(L, L.start.x, L.start.z, 0.3), k); assert.ok(findPath(L, L.start.x, L.start.z, L.exit.x, L.exit.z).length >= 1); }
});

// ---------------------------------------------------------------- feel
const skater = () => { const g = create({ mode: 'skate', set: 'canyon', p: { traffic: 0 }, goal: 't', lines: [] }); g.obs = []; run(g, 0.5); return g; };
const apex = (g, hold) => { let top = 0; g.update(H, press('b')); for (let i = 0; i < 120 && g.me.air; i++) { g.update(H, inp({ b: i < hold })); top = Math.max(top, g.me.y); } return top; };

test('jump height follows tuning and a tap gives a shorter hop', () => {
  const full = apex(skater(), 200), tap = apex(skater(), 2);
  assert.ok(Math.abs(full - T.jumpHeightM) < 0.45, `apex ${full}`); assert.ok(tap < full * 0.75);
});
test('a jump pressed just before landing is kept, an early one is dropped', () => {
  for (const [early, kept] of [[T.jumpBufferMs / 1000 - 0.05, true], [T.jumpBufferMs / 1000 + 0.15, false]]) {
    const g = skater(); g.me.air = true; g.me.vy = -10; g.me.y = 10 * early * 0.95; g.coyote = 0; g.events.length = 0;
    g.update(H, press('b')); run(g, early + 0.1);
    assert.equal(g.events.some(e => e.type === 'jump'), kept);
  }
});
test('coyote time allows a late jump and never a double jump', () => {
  for (const [late, ok] of [[0.05, true], [0.2, false]]) {
    const g = skater(); g.me.air = true; g.me.y = 5; run(g, late); g.events.length = 0; g.update(H, press('b'));
    assert.equal(g.events.some(e => e.type === 'jump'), ok);
  }
  const g = skater(); g.update(H, press('b')); g.events.length = 0; g.update(H, press('b')); assert.ok(!g.events.some(e => e.type === 'jump'));
});

const walker = () => { const g = find(b => b.mode === 'explore' && b.p.foes && b.p.goal === 'escape')(); g.foes = []; g.marks = []; return g; };
test('actions buffer briefly and are cleared on pause and death', () => {
  const g = walker(); g.me.dashCd = 0.15; g.update(H, press('b')); run(g, 0.2); assert.ok(g.events.some(e => e.type === 'dash'));
  const h = walker(); h.me.dashCd = 0.4; h.update(H, press('b')); run(h, 0.5); assert.ok(!h.events.some(e => e.type === 'dash'));
  const k = walker(); k.me.dashCd = 0.1; k.update(H, press('b')); k.clearInput(); run(k, 0.2); assert.ok(!k.events.some(e => e.type === 'dash'));
  k.buf = 'a'; k.lose('x'); assert.equal(k.buf, null);
});
test('movement starts at once and stops quickly', () => {
  const g = walker(); g.update(H, inp({ y: 1 })); assert.ok(g.me.v > 0);
  run(g, T.accelS + 0.05, inp({ y: 1 })); assert.ok(Math.abs(g.me.v - T.runMps) < 0.1);
  run(g, T.decelS + 0.05); assert.equal(g.me.v, 0);
});
test('mercy time, the last sliver and one-hit protection', () => {
  const g = walker(); assert.ok(g.hurt(10, 'x')); assert.ok(!g.hurt(10, 'x')); run(g, T.mercyMs / 1000 + 0.05); assert.ok(g.hurt(10, 'x'));
  g.mercy = 0; g.hp = 100; g.hurt(500, 'x'); assert.equal(g.hp, 5); assert.equal(g.state, 'play');
  g.mercy = 0; g.hp = 15; g.hurt(10, 'x'); assert.ok(Math.abs(g.hp - (15 - 10 * T.lastSliverScale)) < 1e-6);
  g.mercy = 0; g.hurt(50, 'Gone'); assert.equal(g.state, 'lost'); assert.equal(g.why, 'Gone');
  assert.ok(C.startBeat(11, 1, { fails: 2 }).ease > 0 && C.startBeat(11, 1, { fails: 99 }).ease === T.retryEaseMax);
});

function duel() { const g = C.startBeat(11, 1); const f = g.foes[0]; f.x = 0; f.z = 0; g.me.x = 0; g.me.z = 1.8; f.t = 99; run(g, 0.1); f.x = 0; f.z = 0; f.vx = f.vz = 0; return [g, f]; }
function incoming(g, f, move, lead) { f.x = g.me.x; f.z = g.me.z - 1.8; f.a = 0; g.windup(f, move); f.t = lead; }
test('parry works inside its window only', () => {
  let [g, f] = duel(); incoming(g, f, 'cut', T.parryWindowMs / 1000 - 0.06); g.update(H, press('c')); run(g, 0.3);
  assert.ok(g.events.some(e => e.type === 'parry')); assert.equal(g.hp, 100);
  [g, f] = duel(); incoming(g, f, 'cut', T.parryWindowMs / 1000 + 0.15); g.update(H, press('c')); run(g, 0.5);
  assert.ok(!g.events.some(e => e.type === 'parry')); assert.ok(g.hp < 100);
  [g, f] = duel(); incoming(g, f, 'heavy', 0.1); g.update(H, press('c')); run(g, 0.2, inp({ c: true }));
  assert.ok(g.hp < 100, 'red attacks ignore guard');
  [g, f] = duel(); incoming(g, f, 'heavy', 0.1); g.update(H, press('b', { x: 1 })); run(g, 0.2); assert.equal(g.hp, 100);
});
test('enemy wind-ups are readable and only one attacks at a time', () => {
  const g = find(b => b.p.foe === 'boarders')({ god: true });
  for (let i = 0; i < 60 * 20; i++) { g.update(H, inp({})); for (const e of g.events.splice(0)) if (e.type === 'telegraph') assert.ok(e.f.T >= 0.3); assert.ok(g.foes.filter(f => f.st === 'wind').length <= T.attackTokens); }
  assert.ok(T.foeTelegraphS >= 0.35 && FEEL.tokens);
});
test('mashing cannot outrun the strike recovery', () => {
  const [g, f] = duel(); let n = 0;
  for (let i = 0; i < 120; i++) { f.t = 99; f.hp = 1e6; g.update(H, i % 4 ? inp({}) : press('a')); n += g.events.splice(0).filter(e => e.type === 'swing').length; }
  assert.ok(n >= 3 && n <= 9, `${n} swings in 2 s`);
});
test('the first enemy shot misses', () => {
  const g = find(b => b.mode === 'shoot')();
  let shot; for (let i = 0; i < 60 * 20 && !shot; i++) { g.update(H, inp({})); shot = g.events.splice(0).find(e => e.type === 'foeShot'); }
  assert.ok(shot.miss); assert.equal(g.hp, 100);
});
test('near misses pay and the pizza clock can run out', () => {
  const g = find(b => b.mode === 'drive' && typeof b.p.clock === 'number')(); g.clock = 1799.9; run(g, 0.2); assert.equal(g.state, 'lost');
  const h = find(b => b.mode === 'drive' && b.set === 'strip')(); h.obs = []; const c = h.cars[0]; h.cars = [c];
  Object.assign(c, { s: h.me.s + 20, x: h.me.x + c.hw + h.me.hw + 0.5, v: 5, v0: 5 }); h.me.v = 40; run(h, 1, inp({ y: 1 }));
  assert.ok(h.events.some(e => e.type === 'near'));
});

test('dialogue advances on a press, skips on a hold, and research offers choices', () => {
  const g = find(b => b.mode === 'talk')(); run(g, 0.3); g.update(H, press('a')); assert.equal(g.i, 1);
  run(g, T.skipHoldS + 0.1, inp({ c: true })); assert.equal(g.state, 'won');
  const r = find(b => b.mode === 'research' && !b.p.kind)();
  while (r.open) { run(r, 0.2); r.update(H, press('a')); }
  assert.ok(r.choices.length >= 1); r.update(H, inp({ pick: 0 })); assert.ok(r.open);
});
test('puzzle mistakes cost chances and tiles can be undone', () => {
  const g = find(b => b.p.kind === 'turfnet')(); g.update(H, inp({ pick: (g.ans + 1) % 3 })); assert.ok(g.hp < 100);
  const t = find(b => b.p.kind === 'tablet')(), was = t.tiles[0]; t.update(H, inp({ pick: 0 })); t.update(H, press('b')); assert.equal(t.tiles[0], was);
});

test('campaign addressing, stars and checkpoints', () => {
  for (let i = 0; i < C.BEATS; i++) assert.equal(C.beatId(...C.fromId(i)), i);
  assert.equal(C.fromId(C.BEATS), null); assert.equal(C.nextBeat(71, 1), null); assert.deepEqual(C.nextBeat(1, 1), [2, 0]);
  assert.equal(C.stars({}), 3); assert.equal(C.stars({ skips: 1 }), 1); assert.equal(C.stars({ fails: 1 }), 2);
  let d = C.complete(blankSave(), 1, 1234.4, 3); d = C.complete(d, 1, 10, 1);
  assert.ok(validSave(d)); assert.equal(C.starOf(d, 1), 3); assert.equal(d.best, 1234); assert.equal(d.ch, 2);
  d = C.ranRace(d, 5000, true); assert.ok(validSave(d)); assert.ok(validSave(C.complete(d, 71, 5e9, 2)));
  assert.ok(isAction('duel') && !isAction('talk'));
});

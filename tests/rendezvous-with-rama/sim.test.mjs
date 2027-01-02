import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { source } from './compile.mjs';
import { ACTS, CHAPTERS, BEATS, MODE_NAMES, chapterModes, blank, validSave, isDone, countDone, resumeAt, mark, record, recordSurvey, describe, bookmark, openBookmark } from '../../games/rendezvous-with-rama/js/campaign.js';
import { Game, NO_INPUT, readTime } from '../../games/rendezvous-with-rama/js/sim.js';
import { Bot } from '../../games/rendezvous-with-rama/js/bot.js';
import { T, FEEL } from '../../games/rendezvous-with-rama/js/tuning.js';
import { MODES, SURVEY_BEAT } from '../../games/rendezvous-with-rama/js/modes/index.js';
import { turnToward } from '../../games/rendezvous-with-rama/js/modes/base.js';
import { PEOPLE } from '../../games/rendezvous-with-rama/js/modes/walk.js';
import { buildLevel, collide } from '../../games/rendezvous-with-rama/js/levels.js';
import { W, gAt, gravityAt, coriolis, domeZ, domeR, floorR, stairR, stairS, toXYZ, frame, frameAt, fallStep } from '../../games/rendezvous-with-rama/js/world.js';
import { spoken, textOf } from '../../games/rendezvous-with-rama/js/lines.js';
import { TRACKS } from '../../games/rendezvous-with-rama/js/tracks.js';
import { FX, cuesFor, scoreFor } from '../../games/rendezvous-with-rama/js/audio.js';
import { hintFor, layoutFor } from '../../games/rendezvous-with-rama/js/hud.js';
import { pages, pageAt } from '../../games/rendezvous-with-rama/js/subs.js';
import { DEFAULT_KEYS, shapeStick } from '../../games/rendezvous-with-rama/js/input.js';
import { LOOKS, SEAS } from '../../games/rendezvous-with-rama/js/gfx/looks.js';
import { QUALITY, LEVELS, pickQuality, safer, Governor } from '../../games/rendezvous-with-rama/js/quality.js';

const game = f => new URL(`../../games/rendezvous-with-rama/${f}`, import.meta.url);
const asset = f => game('assets/' + f);
const TITLES = 'Spaceguard|Intruder|Rama and Sita|Rendezvous|First EVA|Committee|Two Wives|Through the Hub|Reconnaissance|Descent into Darkness|Men, Women and Monkeys|The Stairway of the Gods|The Plain of Rama|Storm Warning|The Edge of the Sea|Kealakekua|Spring|Dawn|A Warning from Mercury|Book of Revelation|After the Storm|To Sail the Cylindrical Sea|NY, Rama|Dragonfly|Maiden Flight|The Voice of Rama|Electric Wind|Icarus|First Contact|The Flower|Terminal Velocity|The Wave|Spider|His Excellency Regrets|Special Delivery|Biot Watcher|Missile|General Assembly|Command Decision|Saboteur|Hero|Temple of Glass|Retreat|Space Drive|Phoenix|Interlude'.split('|');
const ROOMS = ['bridge', 'cabin', 'cabin2', 'lab', 'scope', 'council', 'lock'];
const SETS = ['earth', 'orrery', 'deep', 'pole', 'bomb', 'eclipse', 'sun', 'hub', 'stairs', 'air', 'sea', 'cliff'];

const find = (mode, kind) => { const b = BEATS.find(b => b.mode === mode && (!kind || b.o.kind === kind || b.set === kind)); assert.ok(b, `${mode} ${kind}`); return b; };
const I = o => ({ ...NO_INPUT, ...o });
const run = (g, sec, inp = NO_INPUT, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.step(1 / hz, typeof inp === 'function' ? inp(g) : inp); };
const right = g => g.choice.l.a.findIndex(a => a.ok), wrong = g => g.choice.l.a.findIndex(a => !a.ok);
const hush = g => { g.skip(); while (g.choice) { g.choose(right(g)); g.skip(); } };
const make = (mode, kind, o) => { const g = new Game(find(mode, kind), o); hush(g); g.events.length = 0; return g; };
function play(g, { limit = 300, hz = 60, until = () => false, ...o } = {}) {
  const b = new Bot({ skip: true, dwell: 0, ...o });
  for (let i = 0; i < limit * hz && !g.done && !g.failed && !until(g); i++) { g.step(1 / hz, b.input(g, 1 / hz)); g.events.length = 0; }
  g.bot = b; return g;
}
const why = g => `${g.beat.i} ${g.mode} ${g.beat.set} ${g.o.kind || ''}: ${g.failed || 'stuck at ' + g.next?.id}`;
const J = o => JSON.parse(JSON.stringify(o));
const effects = o => (Array.isArray(o) ? o.flatMap(effects) : o && typeof o === 'object' ? (o.fx ? [o.fx] : Object.values(o).flatMap(effects)) : []);

test('story.js matches its sources', () => assert.ok(readFileSync(game('js/story.js'), 'utf8') === source(), 'run node tests/rendezvous-with-rama/compile.mjs'));

test('all forty-six chapters of the book are present, in order', () => {
  assert.deepEqual(CHAPTERS.map(c => c.title), TITLES);
  CHAPTERS.forEach((c, i) => {
    assert.equal(c.n, i + 1); assert.ok(c.pov && c.blurb && ACTS[c.act], c.title);
    assert.ok(c.beats.length && c.lines.length > 3 && chapterModes(c).length, c.title);
    for (const n of c.notes) assert.ok(n.title && n.text && c.beats[n.b], c.title);
  });
  assert.ok(CHAPTERS.filter(c => c.beats.some(b => b.mode !== 'talk')).length >= 45, 'nearly every chapter has something to do');
  for (const m of Object.keys(MODES)) assert.ok(BEATS.some(b => b.mode === m), m);
});

test('scenes are well formed and their assets exist', () => {
  assert.ok(BEATS.length < SURVEY_BEAT.i);
  const models = new Set();
  for (const f of ['ships', 'craft', 'props', 'suit', 'beasts']) {
    const b = inflateRawSync(readFileSync(asset(f + '.bin')));
    assert.equal(b.toString('latin1', 0, 4), 'RMA1');
    for (const k in JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4))).models) models.add(k);
  }
  const src = ['js/view.js', ...readdirSync(game('js/gfx')).map(f => 'js/gfx/' + f)].map(f => readFileSync(game(f), 'utf8')).join('\n');
  for (const [, k] of src.matchAll(/\b(?:spawn|put|flatten|instances|craft)\((?:[\w.]+, )?'(\w+)'/g)) assert.ok(models.has(k), `model ${k}`);
  for (const [, f] of src.matchAll(/\b(?:tex|data|pack|loadModels)\('([\w/]+\.(?:webp|bin))'/g)) assert.ok(existsSync(asset(f)), f);
  for (const p of PEOPLE) for (const x of ['.bin', '.webp', '_n.webp']) assert.ok(existsSync(asset(`cast/${p}${x}`)), p + x);
  for (const r of ROOMS) assert.ok(existsSync(asset(`room_${r}.bin`)) && existsSync(asset(`lm_${r}.webp`)), r);
  const synth = readFileSync(game('js/audio.js'), 'utf8');
  for (const b of [...BEATS, SURVEY_BEAT]) {
    const id = `${b.i} ${b.goal}`;
    assert.ok(MODES[b.mode] && MODE_NAMES[b.mode] && b.goal, id);
    assert.ok(TRACKS[scoreFor(b)], id);
    if (b.o.light) assert.ok(LOOKS[b.o.light], id);
    if (b.o.sea) assert.ok(SEAS[b.o.sea], id);
    const L = buildLevel(b.set, b.o);
    assert.ok(L || ROOMS.includes(b.set) || SETS.includes(b.set), id);
    for (const p of L?.props || []) assert.ok(models.has(p.k), `${id}: ${p.k}`);
    for (const c of b.o.cast || []) assert.ok(PEOPLE.has(c) || models.has(c), `${id}: ${c}`);
    assert.equal(new Set(b.tasks.map(t => t.id)).size, b.tasks.length, id);
    assert.ok(b.tasks.length <= 16 && (b.mode === 'talk') === !b.tasks.length, id);
    for (const fx of effects([b.intro, b.tasks, b.outro, b.radio])) if (fx !== 'flare') assert.ok(FX[fx] && synth.includes(`case '${FX[fx]}'`), `${id}: ${fx}`);
    const g = new Game(b);
    assert.ok(Number.isFinite(g.m.p.x + g.m.p.y + g.m.p.z), id);
    if (b.mode !== 'talk') for (const d of ['keys', 'touch', 'pad']) { const h = hintFor(g, d, DEFAULT_KEYS); assert.ok(h && !h.includes('undefined'), id); }
  }
  for (const t in TRACKS) assert.ok(existsSync(asset(`audio/${t}.mp3`)), t);
});

test('every line has a direction and every question one right answer', () => {
  for (const c of CHAPTERS) for (const l of c.lines) {
    assert.ok(l.m, `no mood: ${textOf(l)}`); assert.doesNotMatch(textOf(l), /[{}[\]|]/);
    if (l.a) { assert.ok(l.a.length >= 2 && l.a.length <= 6); assert.equal(l.a.filter(a => a.ok).length, 1, l.q); }
  }
});

test('the whole book can be played from start to finish', () => {
  let save = blank(), total = 0;
  for (const c of CHAPTERS) {
    let score = 0, finds = 0;
    for (const b of c.beats) {
      const g = play(new Game(b), { wrong: true });
      assert.ok(g.done, why(g)); assert.equal(g.bot.hops, 0, `${why(g)}: the way is blocked`);
      assert.ok(g.required.every(t => t.done));
      score += g.score; finds += g.stats.finds; total += g.playT;
    }
    assert.ok(score + T.ptsChapter <= T.maxScore);
    save = record(save, c.ci, score + T.ptsChapter, finds);
    assert.ok(validSave(save));
    if (CHAPTERS[c.ci + 1]) assert.equal(resumeAt(save), CHAPTERS[c.ci + 1].first);
  }
  assert.equal(countDone(save), 46);
  assert.ok(total > 15 * 60, 'a substantial amount of play');
});

test('every scene can be finished with assists, and the survey too', () => {
  for (const b of BEATS) { const g = play(new Game(b, { assist: true, fails: 2, seed: 2 })); assert.ok(g.done, why(g)); }
  const s = play(new Game(SURVEY_BEAT), { limit: 400 }); assert.ok(s.done, why(s)); assert.equal(s.stats.tasks, 12);
});

test('optional discoveries can be reached', () => {
  for (const b of BEATS) for (const o of b.tasks.filter(t => t.opt)) {
    const g = new Game(b); hush(g); const t = g.task(o.id), m = g.m;
    if (b.mode === 'scan') { run(g, 4, () => { turnToward(m.p, t, 1); return NO_INPUT; }); assert.ok(t.done, o.id); continue; }
    let ok = false;
    for (let a = 0; a < 6.3 && !ok; a += 0.4) for (const k of [0.3, 0.6, 0.85]) {
      const q = { x: t.x + Math.sin(a) * t.reach * k, y: b.mode === 'eva' ? t.y : 0, z: t.z + Math.cos(a) * t.reach * k };
      collide(m.L, q, b.mode === 'eva' ? 0.5 : T.bodyR, b.mode === 'eva');
      if (b.mode === 'walk') q.y = m.L.ground(q.x, q.z);
      if (!m.L.noWalk?.(q.x, q.z) && Math.hypot(q.x - t.x, q.z - t.z, b.mode === 'eva' ? q.y - t.y : 0) < t.reach && Math.abs(q.y - t.y) < 12) { ok = true; break; }
    }
    assert.ok(ok, `${b.i}: ${o.id}`);
  }
});

test('with every line kept, the story is heard in full and flows between scenes', () => {
  let carried = 0;
  for (const c of CHAPTERS) {
    const heard = new Set(); let carry = null, carryAt = 0;
    for (const b of c.beats) {
      const g = new Game(b, { dur: l => textOf(l).length / 13, title: !b.bi, pace: true, carryOn: b.bi < c.beats.length - 1, carry, carryAt });
      const bot = new Bot({ dwell: 1 });
      const take = () => { for (const e of g.events) if (e.type === 'line') heard.add(e.l); g.events.length = 0; };
      take();
      for (let i = 0; i < 30 * 1200 && !g.done && !g.failed; i++) { g.step(1 / 30, bot.input(g, 1 / 30)); take(); }
      assert.ok(g.done, why(g));
      carry = g.carry; carryAt = g.carryAt; if (carry) carried++;
    }
    const skip = new Set();
    for (const b of c.beats) for (const t of b.tasks) if (t.opt) for (const l of spoken({ beats: [{ intro: [...t.say, ...(t.after || [])], tasks: [], outro: [] }] })) skip.add(l);
    for (const l of c.lines) for (const a of l.a || []) if (!a.ok) for (const r of a.r) skip.add(r);
    for (const l of c.lines) assert.ok(heard.has(l) || skip.has(l), `chapter ${c.n} never says: ${textOf(l)}`);
  }
  assert.ok(carried > 10);
});

test('a saved point inside any scene can be resumed', () => {
  let n = 0;
  for (const b of BEATS) {
    for (const stop of [g => g.t > 3, g => g.progress > 0.5 || g.phase === 'end']) {
      const g = play(new Game(b, { title: !b.bi }), { until: stop, skip: false, dwell: 0.5 });
      if (g.done) continue;
      const snap = g.snapshot(); if (!snap) continue;
      const r = { ci: b.ci, score: 300, stats: { tasks: 2, finds: 1, answers: 0, perfect: 0 }, whole: true, heard: [b.ch.lines[1]] };
      const open = openBookmark(J(bookmark(r, b.i, snap)), b.i);
      assert.equal(open.run.score, 300); assert.equal(open.run.heard[0], b.ch.lines[1]);
      const h = new Game(b, { resume: open.snap }); n++;
      assert.deepEqual(h.order, g.order); assert.equal(h.score, g.score);
      if (g.line && g.line.v !== undefined && !g.queue.some(q => q.again)) assert.equal(h.line, g.line);
      if (b.mode === 'walk' && !g.m.glide) assert.ok(Math.hypot(h.m.p.x - g.m.p.x, h.m.p.z - g.m.p.z) < 0.1, why(g));
      for (const e of h.events) if (e.type === 'fx') assert.deepEqual(cuesFor(h, e), [], 'old effects stay quiet');
      play(h); assert.ok(h.done, 'resumed ' + why(h));
    }
  }
  assert.ok(n > 150);
  assert.equal(openBookmark(null, 0), null); assert.equal(openBookmark({ i: 3, goal: 'x', stats: {}, heard: [] }, 3), null);
  assert.equal(new Game(SURVEY_BEAT).snapshot(), null);
});

test('saves are validated', () => {
  assert.ok(validSave(blank()));
  const s = recordSurvey(record(blank(), 40, 1200, 2), 900);
  assert.ok(isDone(s, 40) && !isDone(s, 39) && !isDone(s, 10)); assert.equal(s.at, CHAPTERS[41].first); assert.equal(s.finds, 2); assert.equal(s.survey, 900);
  assert.equal(mark(s, 7).at, 7); assert.match(describe(s), /1\/46 chapters/);
  for (const bad of [null, [], { ...s, x: 1 }, { ...s, at: -1 }, { ...s, best: 1e9 }, { ...s, done: [1] }, { ...s, finds: 1.5 }]) assert.ok(!validSave(bad));
});

test('dialogue, questions and trimming', () => {
  const g = new Game(find('talk', 'council'), { dur: () => 5 });
  assert.ok(g.blocked && g.voiced); assert.equal(g.lineDur, 5 + T.lineGapS);
  const l = g.line; run(g, 5); assert.equal(g.line, l); run(g, 0.5); assert.notEqual(g.line, l);
  g.skip(); assert.ok(g.choice, 'skipping stops at a question');
  g.advance(); g.skip(); assert.ok(g.choice);
  const w = wrong(g); g.choose(w); g.skip(); assert.ok(g.choice?.tried.has(w), 'the question returns');
  g.choose(right(g)); assert.equal(g.stats.answers, 0, 'no credit after a wrong guess');
  hush(g); run(g, 1); assert.ok(g.done);
  const m = new Game(find('talk', 'council'), { manual: true }), first = m.line; run(m, 30); assert.equal(m.line, first);
  assert.ok(readTime('x') >= 1.8 && readTime('x'.repeat(900)) <= 14);
  const b = make('walk', 'paris', { keep: false });
  for (const t of b.required) b.complete(t);
  assert.ok(b.queue.length <= T.wrapLines + b.beat.outro.length + 1);
  const k = make('walk', 'paris'); for (const t of k.required) k.complete(t);
  assert.ok(k.backlog > b.backlog);
});

// ---------------------------------------------------------------- physics
test('Rama has the book’s dimensions and spin gravity', () => {
  assert.equal(W.len, 50000); assert.equal(W.R, 8000); assert.equal(W.period, 240);
  assert.ok(Math.abs(gAt(W.R) - 0.56) < 0.02); assert.equal(gravityAt(0), 0); assert.ok(gAt(W.ladderR) < 0.06);
  assert.equal(W.seaR - W.R, 50); assert.equal(W.seaR - W.southR, 500); assert.equal(W.sea1 - W.sea0, 10000);
  assert.equal(W.stairs.length, 3); assert.equal(W.valleys.length, 3); assert.equal(W.pits.length, 3); assert.equal(W.towns.length, 6);
  for (const r of [1000, 3000, 7000]) { assert.ok(Math.abs(domeR(domeZ(r)) - r) < 1); assert.ok(Math.abs(stairR(stairS(r)) - r) < 1e-6); }
  assert.equal(floorR(10000), W.R);
  for (const turned of [false, true]) {
    const F = frame(1.1, W.R, 9000, turned), p = toXYZ(1.2, 7000, 9500), q = F.toWorld(F.toLocal(p));
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(p[i] - q[i]) < 1e-6);
  }
  const c = coriolis(3, 4); assert.ok(Math.abs(c[0] * 3 + c[1] * 4) < 1e-12, 'Coriolis does no work');
  // a body dropped from rest falls outward and curves
  const p = [0, -4000, 0], v = [0, 0, 0];
  for (let i = 0; i < 6000 && Math.hypot(p[0], p[1]) < W.R; i++) fallStep(p, v, 0.05);
  assert.ok(Math.hypot(p[0], p[1]) >= W.R && Math.abs(p[0]) > 500);
});

// ---------------------------------------------------------------- feel
const field = o => { const g = make('walk', 'camp', o); g.m.L.cols = []; Object.assign(g.m.p, { x: 0, y: 0, z: 0, yaw: 0 }); return g; };

test('walking is quick to start, quicker to stop and independent of frame rate', () => {
  const d = [30, 60, 144].map(hz => { const g = field(); run(g, 1, I({ my: 1 }), hz); return -g.m.p.z; });
  assert.ok(Math.max(...d) - Math.min(...d) < 0.15, d.join());
  const g = field(); run(g, T.accelS + 0.02, I({ my: 1 })); assert.ok(g.m.p.speed > T.walkMs * 0.95);
  run(g, T.stopS + 0.03); assert.equal(g.m.p.speed, 0);
  assert.deepEqual(shapeStick(0.1, 0.05), [0, 0]); assert.ok(Math.abs(shapeStick(1, 0)[0] - 1) < 1e-9);
});

test('jumps under spin gravity: height, variable height, drift, coyote time and buffering', () => {
  const jump = hold => { const g = field(); let top = 0, t = 0; g.step(1 / 60, I({ altP: true, alt: true })); while (!g.m.p.ground && t < 10) { g.step(1 / 60, I({ alt: hold })); top = Math.max(top, g.m.p.y); t += 1 / 60; } return { top, t, x: g.m.p.x }; };
  const full = jump(true), tap = jump(false);
  assert.ok(Math.abs(full.top - T.jumpSpeedMs ** 2 / (2 * 5.5)) < 0.1, String(full.top));
  assert.ok(tap.top < full.top * 0.8); assert.ok(Math.abs(full.x) > 0.01, 'Coriolis drift');
  FEEL.coriolis = false; assert.equal(jump(true).x, 0); FEEL.coriolis = true;

  const ledge = wait => { const g = field(); g.step(1 / 60); g.m.L.ground = () => -20; run(g, wait); g.step(1 / 60, I({ altP: true, alt: true })); return g.m.p.vy > 0; };
  assert.ok(ledge(T.coyoteMs / 1000 - 0.05)); assert.ok(!ledge(T.coyoteMs / 1000 + 0.1));
  const early = wait => { const g = field(); Object.assign(g.m.p, { y: 4 * wait, vy: -4, ground: false }); g.step(1 / 60, I({ altP: true, alt: true })); run(g, wait + 0.1, I({ alt: true })); return g.m.p.vy > 0; };
  assert.ok(early(0.06)); assert.ok(!early(0.4));
});

test('an action pressed just early still counts, and the buffer clears when speech holds play', () => {
  const press = wait => {
    const g = field(), t = g.next; Object.assign(t, { x: 0, y: 1.5, z: -10, who: null, reach: 3 });
    g.step(1 / 60, I({ actP: true })); run(g, wait); g.m.p.z = -9; g.step(1 / 60); return t.done;
  };
  assert.ok(press(0.08)); assert.ok(!press(T.actionBufferMs / 1000 + 0.1));
  const g = field(); g.buf = g.m.jbuf = 0.1; g.say([{ t: 'Wait.' }], true); g.step(1 / 60); assert.equal(g.buf + g.m.jbuf, 0);
  g.buf = g.m.jbuf = 0.1; g.fail('x'); assert.equal(g.buf + g.m.jbuf, 0);
});

test('observing takes a steady look, and flares burn out', () => {
  const g = make('scan', 'cam'), t = g.next, look = () => { turnToward(g.m.p, t, 9); return NO_INPUT; };
  run(g, T.scanHoldS * 0.8, look); assert.ok(!t.done); run(g, T.scanHoldS * 0.3, look); assert.ok(t.done);
  const f = make('scan', 'flare'); assert.ok(!f.m.lit);
  f.step(1 / 60, I({ actP: true })); run(f, 1); assert.ok(f.m.lit);
  run(f, T.flareLifeS + 1, () => { f.m.p.pitch = 1.5; f.m.p.yaw = f.m.yaw0 + 3; return NO_INPUT; }); assert.ok(!f.m.lit);
  f.step(1 / 60, I({ actP: true })); run(f, 1); assert.ok(f.m.lit);
});

test('on the stairway gravity grows with the descent and the spin pulls sideways', () => {
  const g = make('stairs', 'slide'), g0 = gAt(g.m.r);
  run(g, 3, I({ my: 1 })); assert.ok(gAt(g.m.r) > g0); assert.ok(g.m.x < -0.1);
  run(g, 10, I({ my: 1, run: true })); assert.ok(!g.m.clean, 'ignoring the drift throws you off');
  const c = make('stairs', 'climb'); run(c, 15, I({ my: 1, run: true })); assert.ok(c.events.some(e => e.type === 'winded'));
  const w = new Game(BEATS.find(b => b.o.wind)); hush(w); run(w, 5.2, I({ my: 1 }));
  assert.ok(w.events.some(e => e.type === 'gustwarn') && !w.events.some(e => e.type === 'gust'), 'gusts are announced');
  run(w, 3, I({ my: 1, act: true })); assert.ok(w.events.some(e => e.why === 'Held fast'));
});

test('weight returns away from the axis in flight', () => {
  const sink = r => { const g = make('fly', 'cross'); g.m.pos = [0, -r, 10000]; g.m.dir = [0, 0, 1]; g.m.up = [0, 1, 0]; run(g, 2); return g.m.r - r; };
  assert.ok(sink(5000) > sink(800) * 4);
});

test('the wrecked sky-bike spirals past the burning Horns and comes down on land', () => {
  const g = make('fly', 'crash'); let seen = 0;
  while (g.phase === 'play' && g.t < 120) { g.step(1 / 60, NO_INPUT); if (g.fx.has('crown') && !g.fx.has('calm') && Math.abs(g.m.aim([0, 0, 45000]).yaw) < 0.5) seen += 1 / 60; }
  assert.ok(seen > 2, `the crown is in view for ${seen}s`); assert.ok(g.t > 20, 'a long fall'); assert.ok(g.task('land').done);
  const f = make('fly', 'crash'); run(f, 60, I({ mx: 0, my: 1 })); assert.ok(f.m.pos[2] > W.sea1);
  const F = frameAt(0.4, [1500, -3000, 9000]), o = F.toLocal([1500, -3000, 9000]), b = F.toWorld(F.toLocal([10, 20, 30]));
  assert.ok(Math.hypot(...o) < 1e-6 && Math.hypot(b[0] - 10, b[1] - 20, b[2] - 30) < 1e-6);
});

test('careless play loses the dangerous set pieces', () => {
  const u = make('ship', 'umbra'); run(u, 30); assert.match(u.failed, /overheated/);
  const d = make('ship', 'dock'); Object.assign(d.m.p, { x: d.m.goal.x, z: d.m.goal.z }); run(d, 40, I({ act: true })); assert.match(d.failed, /Hard landing/);
  const w = make('sail', 'wave'); Object.assign(w.m.p, { x: 330, z: 40, yaw: 0 }); w.complete('sound1'); w.complete('sound2'); run(w, 20); assert.match(w.failed, /beam on/);
  const s = make('sail', 'wave'); s.complete('sound1'); s.complete('sound2'); run(s, 20); assert.match(s.failed, /shallows/);
  const f = make('fall'); f.step(1 / 60, I({ actP: true })); run(f, 40, I({ mx: -1 })); assert.match(f.failed, /sideways/);
  const st = make('fly', 'storm'); st.complete('halt'); hush(st); run(st, 60, g => { g.m.stam = 1; g.m.pos = [0, -500, 41000]; return I({ run: true }); }); assert.match(st.failed, /spar/);
});

test('repeated failure and assists ease a scene, up to a limit', () => {
  const e = o => new Game(find('ship', 'dock'), o).ease;
  assert.equal(e({}), 1); assert.ok(e({ fails: 1 }) > 1); assert.equal(e({ fails: 9 }), e({ fails: T.failMercy })); assert.ok(e({ assist: true }) > 1);
  const g = make('walk', 'paris'); run(g, T.hintAfterS + 1); assert.ok(g.events.some(x => x.type === 'hint'));
  g.aid(); assert.equal(g.boost, T.aidS);
});

test('instruments', () => {
  const o = make('rig', 'order'); o.m.pick(1); assert.equal(o.m.miss, 1); o.m.pick(0); assert.ok(!o.tasks[0].done, 'a short lockout follows a mistake');
  run(o, T.orderPenaltyS + 0.05); o.m.pick(0); assert.ok(o.tasks[0].done);
  const c = make('rig', 'crank'); c.complete('stuck'); hush(c); run(c, 2, I({ mx: 1 })); assert.equal(c.next.k, 0); run(c, 5, I({ mx: -1 })); assert.equal(c.phase, 'end');
  const t = make('rig', 'throw'); t.complete('aim'); hush(t); run(t, 0.2, I({ act: true })); run(t, 0.1); assert.ok(t.m.flight < 0); run(t, 1.05, I({ act: true })); run(t, 3.5); assert.equal(t.stats.perfect, 1);
});

test('graphics tiers suit the device and adapt', () => {
  assert.equal(pickQuality('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))'), 'min');
  assert.equal(pickQuality('Mali-G52', true), 'low'); assert.equal(pickQuality('Apple GPU', true), 'medium'); assert.equal(pickQuality('NVIDIA GeForce RTX 4070'), 'high');
  assert.equal(safer('medium', 1), 'low'); assert.equal(safer('low', 3), 'min'); assert.equal(safer('high'), 'high');
  for (let i = 1; i < LEVELS.length; i++) assert.ok(QUALITY[LEVELS[i]].maxPx > QUALITY[LEVELS[i - 1]].maxPx);
  const g = new Governor(), seen = new Set(); for (let i = 0; i < 600; i++) seen.add(g.sample(0.05));
  assert.ok(seen.has('scale') && seen.has('tier'));
  const c = new Governor(26); for (let i = 0; i < 900; i++) assert.equal(c.sample(1 / 30), null);
});

test('long lines are shown a page at a time, losing nothing', () => {
  for (const max of [50, 80, 120]) for (const c of CHAPTERS) for (const l of c.lines) {
    if (!l.t) continue;
    const P = pages(l.t, max);
    assert.equal(P.map(p => p.t).join(' '), l.t);
    P.forEach((p, i) => { assert.ok(p.t.length > 0 && p.t.length <= max, p.t); assert.equal(pageAt(P, p.at + 1e-9), i); });
  }
  assert.equal(pages('One two three. Four five six seven', 24)[0].t, 'One two three.');
});

test('words stay off the middle of the view', () => {
  assert.deepEqual([layoutFor(390, 844), layoutFor(844, 390), layoutFor(820, 1180), layoutFor(1180, 820), layoutFor(1920, 1080)], ['tall', 'short', 'tall', 'wide', 'wide']);
  for (const f of ['js/hud.js', 'js/view.js', 'js/main.js', ...readdirSync(game('js/gfx')).map(f => 'js/gfx/' + f)]) assert.doesNotMatch(readFileSync(game(f), 'utf8'), /fillText|strokeText/, f);
});

test('the player may wander and keep finding things while a scene winds down', () => {
  const g = field(); for (const t of g.required) g.complete(t);
  assert.ok(g.phase === 'end' && g.roam); run(g, 0.5, I({ my: 1 })); assert.ok(g.m.p.z < -1);
  const p = make('walk', 'paris'); for (const t of p.required) p.complete(t);
  const o = p.tasks.find(t => t.opt); assert.ok(p.complete(o)); assert.equal(p.stats.finds, 1); assert.equal(p.phase, 'end');
  const s = make('sail', 'cross'); s.complete(s.next); assert.ok(!s.roam);
});

test('the telescope closes in, levels the horizon and lingers while the subject is described', () => {
  const g = make('scan', 'scope'), m = g.m, t = g.task('crane');
  turnToward(m.p, t, 9); run(g, 1.2); assert.ok(m.zoomed && m.fov < 6);
  assert.ok(Math.abs(m.roll) > 0.8, 'the eyepiece turns');
  // steering up in the eyepiece moves the gaze toward the axis
  const r0 = Math.hypot(t.x, t.y), before = { ...m.p }; run(g, 0.2, I({ my: 1 }));
  const f = [-Math.sin(m.p.yaw) * Math.cos(m.p.pitch), Math.sin(m.p.pitch), -Math.cos(m.p.yaw) * Math.cos(m.p.pitch)];
  const k = (t.z - m.p.z) / f[2]; assert.ok(Math.hypot(m.p.x + f[0] * k, m.p.y + f[1] * k) < r0 - 50);
  Object.assign(m.p, before); run(g, 1.5); assert.ok(t.done && g.line);
  run(g, 1.5); assert.ok(m.zoomed, 'still on the subject');
  g.skip(); run(g, 0.5); assert.ok(!m.zoomed);
});

test('every scene can be finished with only the controls a touch screen shows', () => {
  for (const b of [...BEATS, SURVEY_BEAT]) {
    if (b.mode === 'talk') continue;
    const g = new Game(b, { seed: 3 }), bot = new Bot({ skip: true, dwell: 0 }), m = g.m, dt = 1 / 30; let a = 0;
    g.assistAim = true;
    for (let i = 0; i < 400 * 30 && !g.done && !g.failed; i++) {
      const want = bot.input(g, dt), P = m.pad, t = g.next; let inp = { ...NO_INPUT };
      if (g.phase === 'play' && !g.blocked && t) {
        if (P.rig) {
          const drag = (px, py = 0) => ({ ...NO_INPUT, px, py, drag: true });
          if (m.kind === 'order') inp.pick = want.pick;
          else if (m.kind === 'tune') inp = drag(t.goal * 2 - 1);
          else if (m.kind === 'steady') inp = drag(m.band);
          else if (m.kind === 'trace') inp = drag(want.px, want.py);
          else if (m.kind === 'crank') { a -= want.mx * 4 * dt; inp = drag(Math.cos(a) * 0.7, Math.sin(a) * 0.7); }
          else if (m.kind === 'throw') inp = t.id === 'aim' ? drag(m.goal) : want.act ? drag(0) : inp;
        } else {
          [inp.mx, inp.my] = shapeStick(want.mx, want.my, 0.1, 1.2);
          if (g.mode === 'walk' || g.mode === 'eva') { inp.lx = want.lx; inp.ly = want.ly; }
          if (P.act) { inp.act = want.act || want.actP; inp.actP = want.actP; }
          if (P.alt) { inp.alt = want.alt || want.altP; inp.altP = want.altP; }
          inp.run = g.mode === 'walk' ? want.run : !!P.run && want.run;
        }
      }
      g.step(dt, inp); g.events.length = 0;
    }
    assert.ok(g.done, why(g));
  }
});

test('finding a view turns the eye toward it, unless the player looks away', () => {
  const b = BEATS.find(b => b.o.at === 'pit'), s = new Game(b); hush(s);
  const t = s.task('rim'); Object.assign(s.m.p, { x: t.x, z: t.z + 4, yaw: 0, pitch: 0 });
  s.complete(t); run(s, 2);
  assert.ok(s.m.p.pitch < -0.3 && s.m.p.z < t.z);
  const u = s.task('ramps'); Object.assign(s.m.p, { x: u.x, z: u.z + 3, pitch: 0 }); s.complete(u);
  run(s, 0.1, I({ lx: 0.01 })); run(s, 1); assert.equal(s.m.p.pitch, 0);
});

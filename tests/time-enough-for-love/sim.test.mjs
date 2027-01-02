import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { load, compile, lines } from './compile.mjs';
import { CHAPTERS, SCENES, MODE_NAMES, KINDS, blank, validSave, record, recordCross, isDone, countDone, resumeAt, chapter, moveTo, validMark } from '../../games/time-enough-for-love/js/campaign.js';
import { Game, NO_INPUT, layoutFor } from '../../games/time-enough-for-love/js/sim.js';
import { ROAD, CROSSING, courseOf, roadNeeds } from '../../games/time-enough-for-love/js/journey.js';
import { APPROACHES, TEMPERS, SKINS } from '../../games/time-enough-for-love/js/modes.js';
import { Bot } from '../../games/time-enough-for-love/js/bot.js';
import { T, SURFACES } from '../../games/time-enough-for-love/js/tuning.js';
import { CAST, dress } from '../../games/time-enough-for-love/js/cast.js';
import { COURSES } from '../../games/time-enough-for-love/js/courses.js';
import { SETS } from '../../games/time-enough-for-love/js/sets.js';
import { LOOKS, lookFor } from '../../games/time-enough-for-love/js/looks.js';
import { TRACKS } from '../../games/time-enough-for-love/js/tracks.js';
import { VOICES } from '../../games/time-enough-for-love/js/voices.js';

const G = '../../games/time-enough-for-love/';
const asset = f => new URL(`${G}assets/${f}`, import.meta.url);
const BOOK = load();
const scene = id => { const [c, s] = id.split('.').map(Number); return BOOK[c - 1].scenes[s - 1]; };
const make = (id, o) => new Game(scene(id), { ch: +id.split('.')[0], skipBarks: true, ...o });
const I = o => ({ ...NO_INPUT, ...o });
const run = (g, sec, inp = NO_INPUT, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.step(1 / hz, typeof inp === 'function' ? inp(g) : inp); };
function play(g, limit = 400, o) { const b = new Bot(g, o); for (let i = 0; i < limit * 60 && !g.done; i++) { g.step(1 / 60, b.think(1 / 60)); g.events.length = 0; } g.bot = b; return g; }
// Skip ahead to the first game or choice in a scene.
function reach(id, kind, o) {
  const g = make(id, o), b = new Bot(g, { talkS: 0 });
  for (let i = 0; i < 60 * 200; i++) { if (g.kind === kind || (kind === 'play' && g.mode && g.mode !== g.idle)) { g.events.length = 0; return g; } g.step(1 / 60, b.think(1 / 60)); }
  assert.fail(`${id} never reached ${kind}`);
}
const flat = steps => steps.flatMap(s => (s.t === 'explore' ? [s, ...s.spots.flatMap(p => flat(p.steps))] : [s]));

test('compiled story matches its sources', async () => {
  for (const [f, text] of Object.entries(compile(BOOK))) assert.equal(readFileSync(new URL(`${G}js/story/${f}`, import.meta.url), 'utf8'), text, f);
  assert.equal((await chapter(0)).title, BOOK[0].title);
});

test('every chapter has something to play', () => {
  assert.deepEqual(BOOK.map(c => c.n), Array.from({ length: 14 }, (_, i) => i + 1));
  assert.equal(SCENES.length, 54);
  for (const n of [3, 6, 7, 8, 9]) assert.equal(CHAPTERS[n - 1].kind, 'tale');
  for (const c of BOOK) assert.ok(c.scenes.some(s => s.steps.some(x => ['play', 'explore', 'parley'].includes(x.t))), `chapter ${c.n} has nothing to play`);
  assert.ok(BOOK.flatMap(c => c.scenes.flatMap(s => s.steps)).filter(s => s.resist).length >= 3);
});

test('scenes are well formed and their assets exist', () => {
  assert.ok(SCENES.length <= 120);
  for (const c of CHAPTERS) assert.ok(KINDS[c.kind]);
  for (const s of SCENES) assert.ok(MODE_NAMES[s.kind], s.id);
  const models = new Set(['recorder', 'goose', 'wing', 'accordion', 'blanket']), audio = readFileSync(new URL(`${G}js/audio.js`, import.meta.url), 'utf8');
  for (const c of BOOK) {
    for (const l of lines(c)) assert.ok(CAST[l.w]?.name, `speaker ${l.w}`);
    for (const s of c.scenes) {
      assert.ok(SETS.includes(s.set), s.set); assert.ok(LOOKS[s.mood], s.mood); assert.ok(TRACKS[s.music], s.music); assert.ok(CAST[s.me]?.body, s.me);
      if (s.body) assert.ok(existsSync(asset(`cast/${s.body}.bin`)), s.body);
      const g = new Game(s, { ch: c.n });
      assert.ok(lookFor(s.mood, g.L).key);
      const seen = L => { for (const it of L.items) if (!it.prim) models.add(it.m); for (const o of L.crowd) assert.ok(existsSync(asset(`cast/${o.body}.bin`)), o.body); };
      seen(g.L);
      for (const a of s.cast) { assert.ok(CAST[a.w]?.body, a.w); if (a.body) assert.ok(existsSync(asset(`cast/${a.body}.bin`)), a.body); if (!g.onRoad) assert.ok(g.L.marks[a.at], `${s.title}: ${a.at}`); }
      for (const x of flat(s.steps)) {
        if (x.t === 'explore') for (const p of x.spots) { assert.ok(g.L.marks[p.at], `${s.title}: ${p.at}`); if (p.who) assert.ok(g.who(p.who), `${s.title}: ${p.who}`); }
        if (x.t === 'parley') {
          assert.ok(TEMPERS[x.temper] && (g.who(x.with) || x.with === 'minerva'), `${s.title}: ${x.with}`);
          assert.ok(x.need <= x.rounds.length);
          for (const r of x.rounds) { assert.ok(r.o.some(o => o.g > 0) && r.o.length >= 2); for (const o of r.o) assert.ok(APPROACHES[o.a]); }
        }
        if (x.t === 'play') {
          assert.ok(x.goal);
          if (ROAD.has(x.k)) { assert.ok(COURSES[courseOf(x)], x.course); seen(layoutFor(s, x, 1)); const n = roadNeeds(x); n.models.forEach(m => models.add(m)); for (const w of n.bodies) assert.ok(CAST[w]?.body, w); }
          else if (x.k === 'sneak') assert.ok(CAST[g.L.sneak.who] && g.L.sneak.tasks.length >= x.n);
          else if (x.k === 'rite') { assert.ok(SKINS[x.skin], x.skin); if (x.kind === 'weave') assert.equal(SKINS[x.skin][3]?.length, 4); }
          else if (x.k === 'duel') { models.add(x.gear); assert.ok(CAST[x.foe]); }
          else assert.fail(x.k);
          if (x.mate) assert.ok(CAST[x.mate]);
        }
        if (x.t === 'do') {
          assert.ok(['cam', 'sfx', 'mood', 'walk', 'move', 'show', 'hide', 'leave', 'pose', 'glow', 'fade', 'land'].includes(x.c), x.c);
          if (x.c === 'mood') assert.ok(LOOKS[x.a[0]]);
          if (x.c === 'sfx') assert.ok(audio.includes(`case '${x.a[0]}':`), x.a[0]);
          if (['walk', 'move', 'show', 'hide', 'leave', 'pose', 'glow'].includes(x.c)) assert.ok(g.who(x.a[0]), `${s.title}: ${x.a[0]}`);
        }
      }
    }
  }
  for (const C of Object.values(COURSES)) for (const [k] of C.surf || []) assert.ok(SURFACES[k]);
  for (const m of roadNeeds(CROSSING.steps[0]).models) models.add(m);
  for (const m of models) assert.ok(existsSync(asset(`kit/${m}.bin`)), m);
  for (const [w, c] of Object.entries(CAST)) if (c.body) assert.ok(existsSync(asset(`cast/${dress(w).body}.bin`)), c.body);
  for (const t in TRACKS) assert.ok(existsSync(asset(`audio/${t}.mp3`)), t);
});

test('every spoken line has a voice in its chapter', () => {
  BOOK.forEach((c, i) => {
    const f = CHAPTERS[i].f, tab = VOICES[f] || {}, size = statSync(asset(`voice/${f}.bin`)).size;
    for (const l of [...lines(c), ...c.notes.map(n => ({ id: n.v, x: n.title }))]) { const v = tab[l.id]; assert.ok(v, `${f}: no voice for "${l.x}"`); assert.ok(v[0] + v[1] <= size && v[2] > 0.2 && v[2] < 40); }
  });
});

test('the whole book can be played from start to finish', () => {
  let save = blank();
  for (const s of SCENES) {
    const g = play(make(s.id), 400, { all: true });
    assert.ok(g.done, `${s.id} ${s.title} not finished in ${g.kind} at ${g.progress.toFixed(2)}`);
    assert.ok(!g.bot.warped, `${s.id}: a spot could not be walked to`);
    assert.ok(g.score >= 0 && g.score <= T.maxScore);
    if (g.played) assert.ok(g.score > 0, s.id);
    assert.ok(Number.isFinite(g.p.x + g.p.y + g.p.z));
    save = record(save, s.i, g.score, g.stats);
  }
  assert.ok(validSave(save)); assert.equal(countDone(save), SCENES.length); assert.equal(resumeAt(save), SCENES.length - 1);
  assert.ok(isDone(save, 0) && !isDone(blank(), 0));
  assert.equal(recordCross(recordCross(save, 900), 400).cross, 900);
});

test('the wagon train can be finished alone', () => {
  const g = play(new Game(CROSSING, { ch: 8 }));
  assert.ok(g.done && g.score > 0);
});

test('dialogue advances by itself, waits when told to, and can be skipped', () => {
  const g = make('2.1'); run(g, 0.1);
  const first = g.talk.l; run(g, g.talk.dur + T.gapS + 0.1); assert.notEqual(g.talk.l, first);
  const m = make('2.1', { auto: false }); run(m, 30); assert.equal(m.talk.l, first);
  m.skipTalk(); assert.equal(m.kind, 'choice');
});

test('talk rewards judgement, counts leaked wisdom and lets a poor showing be retried', () => {
  const g = reach('2.1', 'choice'), P = g.parley, b = new Bot(g, { talkS: 0 });
  const settle = () => { for (let i = 0; i < 600 && !g.choice && g.parley; i++) g.step(1 / 60, b.think(1 / 60)); };
  assert.ok(P.tell.length > 10);
  assert.ok(P.useInsight()); assert.ok(!P.useInsight());
  for (let i = 0; i < 4; i++) { g.choose(g.choice.opts.find(o => o.g < 0).i); settle(); }
  assert.equal(g.stats.leaks, 4);
  assert.equal(g.choice.k, 'again'); g.choose(0); settle();
  assert.equal(g.choice.k, 'parley'); assert.equal(P.score, 0);
  for (let i = 0; i < 4; i++) { g.choose(g.choice.opts.find(o => o.g > 0).i); settle(); }
  assert.equal(g.parley, null); assert.ok(g.score >= T.scoreParley);
});

test('urging the team on counts inside the window and not outside it', () => {
  const g = reach('8.2', 'play'), m = g.mode; m.started = true; m.windy = false;
  const at = (off, beat = 1 / 60) => { m.beat = 10 + off / T.heaveBeatS - beat / T.heaveBeatS; m.beatN = Math.floor(m.beat); m.heaved = -1; g.events.length = 0; g.step(beat, I({ actP: true })); return g.events.find(e => e.type === 'heave' || e.type === 'miss'); };
  assert.equal(at(0).perfect, true);
  assert.equal(at(T.heaveWindowS - 0.03).type, 'heave'); assert.equal(at(-T.heaveWindowS + 0.03).type, 'heave');
  assert.equal(at(T.heaveWindowS + 0.05).type, 'miss');
  assert.equal(at(0.05, 1 / 144).type, 'heave');
});

test('a wagon covers the same ground at any frame rate', () => {
  const go = hz => { const g = reach('8.2', 'play'); run(g, 6, I({ mz: 1 }), hz); return g.mode.d; };
  const a = go(30), b = go(60), c = go(144);
  assert.ok(a > 15 && Math.abs(a - b) / b < 0.04 && Math.abs(c - b) / b < 0.04, `${a} ${b} ${c}`);
});

test('thirst, gullies and lopers have teeth, and failure restarts at a checkpoint', () => {
  const g = reach('8.2', 'play'), m = g.mode; m.started = true; m.windy = false;
  const c = m.K.crev.find(c => c.x0 < c.gapX && c.x1 > c.gapX);
  m.off = c.gapX + (c.gapX > 0 ? -11 : 11); m.d = c.d + m.off * c.tilt - 3; m.v = 5; m.h = m.bend(m.d);
  run(g, 1.2, I({ mz: 1 })); assert.ok(m.fall > 0 || m.hp < 100); assert.ok(g.events.some(e => e.type === 'fall'));
  run(g, T.fallS + 0.2); assert.ok(m.d < c.d);
  m.cp = 20; m.hp = 1; m.inv = 0; run(g, 3, I({ mz: -1 }));
  assert.ok(g.failed); g.retry(); assert.equal(g.failed, null); assert.equal(m.hp, 100); assert.ok(Math.abs(m.d - 20) < 1);
  const loss = brace => { m.hp = 100; m.windy = true; m.gust = { st: 'blow', t: 2, dir: 1 }; run(g, 1.5, I({ alt: brace })); return 100 - m.hp; };
  assert.ok(loss(true) < loss(false) * 0.6);
  m.hp = 40; m.rations = 1; g.step(1 / 60, I({ useP: true })); assert.ok(m.hp > 70); assert.equal(m.rations, 0);
});

test('standing still loses a chase', () => {
  const g = reach('11.1', 'play'); g.step(1 / 60, I({ mz: 1 })); run(g, 30, I({ mz: -1 }));
  assert.ok(g.failed); g.forgo(); run(g, 0.1); assert.ok(!g.failed && !g.mode);
});

test('duel strikes are buffered and dodges avoid harm', () => {
  const g = reach('3.2', 'duel'), m = g.mode, f = m.crew[0];
  f.x = g.p.x; f.z = g.p.z - 1.5; m.token = 99;
  g.step(1 / 60, I({ actP: true })); run(g, T.strikeS * 0.6 - 0.1 + T.hitStopMs / 1000);
  const key = g.p.key; g.step(1 / 60, I({ actP: true })); run(g, 0.15);
  assert.ok(g.p.key > key, 'buffered strike came out');
  run(g, 1); m.first = false; m.inv = 0;
  Object.assign(f, { st: 'wind', stT: 0, wind: 0.3, x: g.p.x, z: g.p.z - 1.5, yaw: 0 });
  run(g, 0.2); g.step(1 / 60, I({ altP: true, mx: 1 })); run(g, 0.3);
  assert.equal(m.hp, T.duelHp);
});

test('crouching hides you from watchers', () => {
  const g = reach('2.3', 'play'), m = g.mode, a = m.crew[0];
  Object.assign(a, { x: 0, z: -8, yaw: 0, pause: 99 }); Object.assign(g.p, { x: 0, z: -0.5 });
  m.creep = false; assert.ok(m.sees(a) > 0); m.creep = true; assert.equal(m.sees(a), 0);
});

test('moving under a flare is punished and freezing is not', () => {
  const g = reach('14.2', 'play'), m = g.mode; m.started = true; run(g, 2, I({ mz: 1 }));
  const loss = freeze => { m.hp = 100; m.seen = 0; m.caught = false; m.hazards = []; m.gust = { st: 'blow', t: 2.5, dir: 1 }; run(g, 2, I({ mz: 1, alt: freeze })); return 100 - m.hp; };
  assert.equal(loss(true), 0); assert.ok(loss(false) > 10);
});

test('flight answers the stick, rewards rings and punishes collisions', () => {
  const g = reach('6.1', 'play'), m = g.mode;
  run(g, 1, I({ mx: 1, mz: 1 })); assert.ok(m.off > 8 && m.up > 5);
  g.step(1 / 60, I({ altP: true, mx: -1 })); assert.ok(m.roll > 0 && m.inv > 0); run(g, 1);
  const gt = m.gates.find(q => !q.got); Object.assign(m, { d: gt.d - 1, off: gt.off, up: gt.up, vy: 0, steer: 0 }); run(g, 0.1); assert.ok(gt.ok);
  const b = m.K.obs[0]; Object.assign(m, { d: b.d - 3, off: b.off, up: b.up, inv: 0 }); run(g, 0.1); assert.ok(m.hp < 100);
});

test('a bookmark inside any scene resumes there and the scene can still be finished', () => {
  for (const s of SCENES) {
    const g = make(s.id, { quick: 3 }), b = new Bot(g, { talkS: 0.05 });
    const stop = 0.3 + (s.i % 5) * 0.12;
    for (let i = 0; i < 60 * 200 && !g.done && g.progress < stop; i++) { g.step(1 / 60, b.think(1 / 60)); g.events.length = 0; }
    const mark = g.bookmark(); if (!mark) continue;
    const saved = JSON.parse(JSON.stringify({ ...mark, i: s.i, id: s.id }));
    assert.ok(validMark(saved), s.id);
    const r = make(s.id, { quick: 3, manual: true });
    assert.ok(r.restore(saved), `${s.id} did not restore`);
    assert.ok(r.top >= g.top, `${s.id} went back`);
    assert.equal(r.score, g.score);
    if (g.parley && r.parley) assert.equal(r.parley.score, g.parley.score, s.id);
    if (g.explore && r.explore) assert.deepEqual(r.explore.spots.map(x => x.done), g.explore.spots.map(x => x.done), s.id);
    if (mark.road) assert.ok(Math.abs(r.mode.d - Math.min(mark.road.d, r.mode.K.len - 50)) < 1, s.id);
    r.o.manual = false;
    assert.ok(play(r, 300).done, `${s.id} stuck after resuming`);
  }
});

test('bookmarks keep choices and reject nonsense', () => {
  const g = reach('2.1', 'choice'), b = new Bot(g, { talkS: 0 });
  g.choose(g.choice.opts.find(o => o.g > 0).i);
  for (let i = 0; i < 600 && !g.choice; i++) g.step(1 / 60, b.think(1 / 60));
  const r = make('2.1'); assert.ok(r.restore(g.bookmark()));
  assert.equal(r.parley.i, 1); assert.equal(r.parley.score, 1);
  const t = make('2.1'); run(t, 0.1); t.advance(); t.advance();
  const u = make('2.1'); assert.ok(u.restore(t.bookmark())); assert.equal(u.talk.l, t.talk.l); assert.equal(u.events[0].type, 'line');
  assert.ok(!make('2.1').restore({ top: 9999, log: [] })); assert.ok(!make('2.1').restore(null));
  assert.ok(!validMark({ i: 0, id: '9.9', top: 1, log: [] }));
  const d = moveTo(blank(), 40); assert.ok(validSave(d)); assert.equal(resumeAt(d), 40);
});

test('staged moments leave everyone where the story needs them', () => {
  const until = (id, f) => { const g = make(id, { quick: 4 }), b = new Bot(g, { talkS: 0 }); g.step(1 / 60); for (let i = 0; i < 60 * 100 && !f(g); i++) g.step(1 / 60, b.think(1 / 60)); assert.ok(f(g), id); return g; };
  const a = until('3.3', g => g.mode?.k === 'rite'); assert.ok(!a.L.course && !a.p.hidden && !a.who('officer').hidden);
  const m = make('5.3'); run(m, 0.1); assert.ok(m.who('minerva').hidden);
  assert.ok(!until('5.3', g => g.mode).who('minerva').hidden);
  const w = until('14.3', g => g.p.pose === 'lie'); assert.ok(w.stage.boom);
  const r = until('9.4', g => g.mood === 'dawn'); assert.ok(r.who('montgomery').hidden);
  const c = until('1.2', g => g.choice); assert.equal(c.p.pose, 'seated'); assert.equal(c.p.yaw, c.L.marks.seat1.yaw);
});

test('latecomers to the wagon train arrive beside the leader', () => {
  const g = new Game(CROSSING, { ch: 8 }); g.step(1 / 60); const m = g.mode;
  for (let d = 50; d < m.K.len - 60; d += 7) {
    const at = m.at(d, m.safeOff(d), {});
    m.beside(at.x, at.z);
    assert.ok(Math.hypot(g.p.x - at.x, g.p.z - at.z) < T.companyM, `too far at ${d}`);
  }
});

test('holding forward the whole way still wins a chase', () => {
  const g = reach('11.1', 'play'), b = new Bot(g);
  for (let i = 0; i < 60 * 120 && g.mode && !g.failed; i++) g.step(1 / 60, { ...b.think(1 / 60), mz: 1, actP: false });
  assert.equal(g.failed, null); assert.equal(g.mode, null);
});

test('a line begun on the move is finished before the next', () => {
  const r = reach('11.1', 'play', { skipBarks: false }), m = r.mode;
  r.barks = [{ ...m.s.barks[0], at: 0 }, { ...m.s.barks[1] || m.s.barks[0], at: 0.99 }];
  run(r, 0.1); assert.ok(r.bark);
  r.cleared(); run(r, 0.1); assert.equal(r.kind, 'wait');
  run(r, r.barkT + 0.1); assert.equal(r.kind, 'talk');
});

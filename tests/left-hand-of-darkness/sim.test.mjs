import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { load, compile, lines } from './compile.mjs';
import { CHAPTERS, SCENES, MODE_NAMES, KINDS, blank, validSave, record, recordCross, isDone, countDone, resumeAt, chapter, moveTo, validMark } from '../../games/left-hand-of-darkness/js/campaign.js';
import { Game, NO_INPUT } from '../../games/left-hand-of-darkness/js/sim.js';
import { ROAD, CROSSING, courseOf } from '../../games/left-hand-of-darkness/js/journey.js';
import { APPROACHES, TEMPERS, SKINS } from '../../games/left-hand-of-darkness/js/modes.js';
import { Bot } from '../../games/left-hand-of-darkness/js/bot.js';
import { T, SURFACES } from '../../games/left-hand-of-darkness/js/tuning.js';
import { CAST, dress } from '../../games/left-hand-of-darkness/js/cast.js';
import { COURSES } from '../../games/left-hand-of-darkness/js/courses.js';
import { SETS } from '../../games/left-hand-of-darkness/js/sets.js';
import { LOOKS } from '../../games/left-hand-of-darkness/js/looks.js';
import { TRACKS } from '../../games/left-hand-of-darkness/js/tracks.js';
import { VOICES } from '../../games/left-hand-of-darkness/js/voices.js';

const G = '../../games/left-hand-of-darkness/';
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

test('every chapter and every page of the story has a scene', () => {
  assert.deepEqual(BOOK.map(c => c.n), Array.from({ length: 20 }, (_, i) => i + 1));
  const pages = new Set();
  for (const c of BOOK) for (const s of c.scenes) { const [a, b = a] = String(s.pages).split('-').map(Number); for (let p = a; p <= b; p++) pages.add(p); }
  for (let p = 15; p <= 361; p++) assert.ok(pages.has(p), `page ${p} is missing`);
  for (const n of [2, 4, 9, 12, 17]) assert.equal(CHAPTERS[n - 1].kind, 'tale');
  for (const c of BOOK) assert.ok(c.scenes.some(s => s.steps.some(x => ['play', 'explore', 'parley'].includes(x.t))), `chapter ${c.n} has nothing to play`);
});

test('scenes are well formed and their assets exist', () => {
  assert.ok(SCENES.length <= 120);
  for (const c of CHAPTERS) assert.ok(KINDS[c.kind]);
  for (const s of SCENES) assert.ok(MODE_NAMES[s.kind], s.id);
  const models = new Set();
  for (const c of BOOK) {
    for (const l of lines(c)) assert.ok(CAST[l.w]?.name, `speaker ${l.w}`);
    for (const s of c.scenes) {
      assert.ok(SETS.includes(s.set), s.set); assert.ok(LOOKS[s.mood], s.mood); assert.ok(TRACKS[s.music], s.music); assert.ok(CAST[s.me]?.body, s.me);
      if (s.body) assert.ok(existsSync(asset(`cast/${s.body}.bin`)), s.body);
      const g = new Game(s, { ch: c.n });
      for (const it of g.L.items) if (!it.prim) models.add(it.m);
      for (const a of s.cast) { assert.ok(CAST[a.w]?.body, a.w); if (a.body) assert.ok(existsSync(asset(`cast/${a.body}.bin`)), a.body); if (!g.onRoad) assert.ok(g.L.marks[a.at], `${s.title}: ${a.at}`); }
      for (const x of flat(s.steps)) {
        if (x.t === 'explore') for (const p of x.spots) { assert.ok(g.L.marks[p.at], `${s.title}: ${p.at}`); if (p.who) assert.ok(g.who(p.who), `${s.title}: ${p.who}`); }
        if (x.t === 'parley') {
          assert.ok(TEMPERS[x.temper] && g.who(x.with), `${s.title}: ${x.with}`);
          assert.ok(x.need <= x.rounds.length);
          for (const r of x.rounds) { assert.ok(r.o.some(o => o.g > 0) && r.o.length >= 2); for (const o of r.o) assert.ok(APPROACHES[o.a]); }
        }
        if (x.t === 'play') {
          assert.ok(x.goal);
          if (ROAD.has(x.k)) assert.ok(COURSES[courseOf(x)], x.course);
          else if (x.k === 'rite') assert.ok(SKINS[x.skin], x.skin);
          else assert.ok(['sneak', 'duel'].includes(x.k), x.k);
          if (x.mate) assert.ok(CAST[x.mate]);
        }
        if (x.t === 'do') {
          assert.ok(['cam', 'sfx', 'keystone', 'mood', 'walk', 'move', 'show', 'hide', 'pose', 'prop', 'glow', 'unglow', 'fade', 'land', 'sink', 'brink', 'flee'].includes(x.c), x.c);
          if (x.c === 'mood') assert.ok(LOOKS[x.a[0]]);
          if (['walk', 'move', 'show', 'hide', 'pose', 'glow'].includes(x.c)) assert.ok(g.who(x.a[0]), `${s.title}: ${x.a[0]}`);
        }
      }
    }
  }
  for (const C of Object.values(COURSES)) { for (const m of [...(C.obs?.[0] || []), ...(C.side?.[0] || []), C.far, C.goal]) if (m && m !== 'border') models.add(m); for (const [k] of C.surf || []) assert.ok(SURFACES[k]); }
  for (const m of models) assert.ok(existsSync(asset(`kit/${m}.bin`)), m);
  for (const [w, c] of Object.entries(CAST)) if (c.body) assert.ok(existsSync(asset(`cast/${dress(w).body}.bin`)), c.body);
  for (const t in TRACKS) assert.ok(existsSync(asset(`audio/${t}.mp3`)), t);
});

test('every spoken line has a voice in its chapter', () => {
  BOOK.forEach((c, i) => {
    const f = CHAPTERS[i].f, tab = VOICES[f] || {}, size = statSync(asset(`voice/${f}.bin`)).size;
    for (const l of lines(c)) { const v = tab[l.id]; assert.ok(v, `${f}: no voice for "${l.x}"`); assert.ok(v[0] + v[1] <= size && v[2] > 0.2 && v[2] < 40); }
  });
});

test('every spoken line has its own direction and every speaker a cast voice', () => {
  const read = f => readFileSync(new URL(`./voice/${f}`, import.meta.url), 'utf8');
  const moods = new Set([...read('moods.py').matchAll(/^    '(\w+)': \('/gm)].map(m => m[1]));
  const dir = new Map([...read('direction.txt').matchAll(/^(\w{10}) (\w+?)[123][^|]*\| *(\S[^/]*)/gm)].map(m => [m[1], m[2]]));
  const cast = new Set([...read('cast.py').matchAll(/'(\w+)': (?:\('|')/g)].map(m => m[1]));
  for (const c of BOOK) for (const l of lines(c)) { assert.ok(moods.has(dir.get(l.id)), `no direction for ${l.id} "${l.x}"`); assert.ok(cast.has(l.w), `no voice cast for ${l.w}`); }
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

test('the shared crossing can be finished alone', () => {
  const g = play(new Game(CROSSING, { ch: 18 }));
  assert.ok(g.done && g.score > 0);
});

test('dialogue advances by itself, waits when told to, and can be skipped', () => {
  const g = make('1.5'); run(g, 0.1);
  const first = g.talk.l; run(g, g.talk.dur + T.gapS + 0.1); assert.notEqual(g.talk.l, first);
  const m = make('1.5', { auto: false }); run(m, 30); assert.equal(m.talk.l, first);
  m.skipTalk(); assert.equal(m.kind, 'choice');
});

test('parley rewards judgement and lets a poor showing be retried', () => {
  const g = reach('1.3', 'choice'), P = g.parley, b = new Bot(g, { talkS: 0 });
  const settle = () => { for (let i = 0; i < 600 && !g.choice && g.parley; i++) g.step(1 / 60, b.think(1 / 60)); };
  assert.ok(P.tell.length > 10);
  assert.ok(P.useInsight()); assert.ok(!P.useInsight());
  for (let i = 0; i < 3; i++) { g.choose(g.choice.opts.find(o => o.g < 0).i); settle(); }
  assert.equal(g.choice.k, 'again'); g.choose(0); settle();
  assert.equal(g.choice.k, 'parley'); assert.equal(P.score, 0);
  for (let i = 0; i < 3; i++) { g.choose(g.choice.opts.find(o => o.g > 0).i); settle(); }
  assert.equal(g.parley, null); assert.ok(g.score >= T.scoreParley);
});

test('heaving counts inside the window and not outside it', () => {
  const g = reach('18.3', 'play'), m = g.mode; m.started = true; m.windy = false;
  const at = (off, beat = 1 / 60) => { m.beat = 10 + off / T.heaveBeatS - beat / T.heaveBeatS; m.beatN = Math.floor(m.beat); m.heaved = -1; g.events.length = 0; g.step(beat, I({ actP: true })); return g.events.find(e => e.type === 'heave' || e.type === 'miss'); };
  assert.equal(at(0).perfect, true);
  assert.equal(at(T.heaveWindowS - 0.03).type, 'heave'); assert.equal(at(-T.heaveWindowS + 0.03).type, 'heave');
  assert.equal(at(T.heaveWindowS + 0.05).type, 'miss');
  assert.equal(at(0.05, 1 / 144).type, 'heave');
});

test('hauling covers the same ground at any frame rate', () => {
  const go = hz => { const g = reach('7.3', 'play'); run(g, 6, I({ mz: 1 }), hz); return g.mode.d; };
  const a = go(30), b = go(60), c = go(144);
  assert.ok(a > 15 && Math.abs(a - b) / b < 0.04 && Math.abs(c - b) / b < 0.04, `${a} ${b} ${c}`);
});

test('cold, crevasses and gusts have teeth, and failure restarts at a checkpoint', () => {
  const g = reach('19.1', 'play'), m = g.mode; m.started = true; m.windy = false;
  const c = m.K.crev.find(c => c.x0 < c.gapX && c.x1 > c.gapX);
  m.off = c.gapX + (c.gapX > 0 ? -9 : 9); m.d = c.d + m.off * c.tilt - 3; m.v = 5; m.h = m.bend(m.d);
  run(g, 1.2, I({ mz: 1 })); assert.ok(m.fall > 0 || m.hp < 100); assert.ok(g.events.some(e => e.type === 'fall'));
  run(g, T.fallS + 0.2); assert.ok(m.d < c.d);
  m.cp = 20; m.hp = 1; m.inv = 0; run(g, 3, I({ mz: -1 }));
  assert.ok(g.failed); g.retry(); assert.equal(g.failed, null); assert.equal(m.hp, 100); assert.ok(Math.abs(m.d - 20) < 1);
  const loss = brace => { m.hp = 100; m.windy = true; m.gust = { st: 'blow', t: 2, dir: 1 }; run(g, 1.5, I({ alt: brace })); return 100 - m.hp; };
  assert.ok(loss(true) < loss(false) * 0.6);
  m.hp = 40; m.rations = 1; g.step(1 / 60, I({ useP: true })); assert.ok(m.hp > 70); assert.equal(m.rations, 0);
});

test('standing still loses a chase', () => {
  const g = reach('2.1', 'play'); g.step(1 / 60, I({ mz: 1 })); run(g, 30, I({ mz: -1 }));
  assert.ok(g.failed); g.forgo(); run(g, 0.1); assert.ok(!g.failed && !g.mode);
});

test('duel strikes are buffered and dodges avoid harm', () => {
  const g = reach('9.4', 'play'), m = g.mode, f = m.crew[0];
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
  const g = reach('15.2', 'play'), m = g.mode, a = m.crew[0];
  Object.assign(a, { x: 0, z: 0, yaw: 0, pause: 99 }); Object.assign(g.p, { x: 0, z: 10 });
  m.creep = false; assert.ok(m.sees(a) > 0); m.creep = true; assert.equal(m.sees(a), 0);
});

test('a rite meant to fail still moves the story on', () => {
  const g = reach('18.4', 'play'); assert.ok(g.mode.s.fail);
  const b = new Bot(g); let fell = false;
  for (let i = 0; i < 60 * 30 && g.mode; i++) { g.step(1 / 60, b.think(1 / 60)); fell ||= g.events.some(e => e.type === 'collapse'); }
  assert.ok(fell && !g.mode);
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
  const g = reach('1.5', 'choice'), b = new Bot(g, { talkS: 0 });
  g.choose(g.choice.opts.find(o => o.g > 0).i);
  for (let i = 0; i < 600 && !g.choice; i++) g.step(1 / 60, b.think(1 / 60));
  const r = make('1.5'); assert.ok(r.restore(g.bookmark()));
  assert.equal(r.parley.i, 1); assert.equal(r.parley.score, 1);
  const t = make('1.5'); run(t, 0.1); t.advance(); t.advance();
  const u = make('1.5'); assert.ok(u.restore(t.bookmark())); assert.equal(u.talk.l, t.talk.l); assert.equal(u.events[0].type, 'line');
  assert.ok(!make('1.5').restore({ top: 9999, log: [] })); assert.ok(!make('1.5').restore(null));
  assert.ok(!validMark({ i: 0, id: '9.9', top: 1, log: [] }));
  const d = moveTo(blank(), 40); assert.ok(validSave(d)); assert.equal(resumeAt(d), 40);
});

test('staged moments leave everyone where the story needs them', () => {
  const g = make('19.7', { quick: 4 }), b = new Bot(g, { talkS: 0 });
  for (let i = 0; i < 60 * 100 && g.cam?.k !== 'mourn'; i++) g.step(1 / 60, b.think(1 / 60));
  assert.equal(g.after.mate.pose, 'lie'); assert.equal(g.p.pose, 'kneel');
  const c = make('19.1', { quick: 4 }), cb = new Bot(c, { talkS: 0 });
  for (let i = 0; i < 60 * 100 && c.mode?.k !== 'rite'; i++) c.step(1 / 60, cb.think(1 / 60));
  assert.ok(c.hanging && c.chasm && c.hanging.y < c.chasm.y);
  // the sledge rests on the lip as it tips, and settles flat once drawn clear
  const sl = c.after.sl, S = c.L.surface || c.L.height;
  assert.ok(sl.tilt > 0 && Math.abs(sl.y - (sl.z - c.chasm.lip) * Math.sin(sl.tilt) - S(sl.x, sl.z)) < 0.01);
  c.heave(1); assert.equal(sl.tilt, 0); assert.ok(sl.z - 1.4 > c.chasm.lip);
});

test('latecomers to the crossing arrive beside the leader', () => {
  const g = new Game(CROSSING, { ch: 18 }); g.step(1 / 60); const m = g.mode;
  for (let d = 50; d < m.K.len - 60; d += 7) {
    const at = m.at(d, m.safeOff(d), {});
    m.beside(at.x, at.z);
    assert.ok(Math.hypot(g.p.x - at.x, g.p.z - at.z) < T.companyM, `too far at ${d}`);
  }
});

test('holding forward the whole way still wins a chase', () => {
  const g = reach('2.1', 'play'), b = new Bot(g);
  for (let i = 0; i < 60 * 120 && g.mode && !g.failed; i++) g.step(1 / 60, { ...b.think(1 / 60), mz: 1, actP: false });
  assert.equal(g.failed, null); assert.equal(g.mode, null);
});

test('a line begun on the move is finished before the next', () => {
  const r = reach('19.1', 'play', { skipBarks: false }), m = r.mode;
  r.barks = [{ ...m.s.barks[0], at: 0 }, { ...m.s.barks[1] || m.s.barks[0], at: 0.99 }];
  run(r, 0.1); assert.ok(r.bark);
  r.cleared(); run(r, 0.1); assert.equal(r.kind, 'wait');
  run(r, r.barkT + 0.1); assert.equal(r.kind, 'talk');
});

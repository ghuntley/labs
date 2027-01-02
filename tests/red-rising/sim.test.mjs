import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { load, compile, lines, steps, EMOS } from './compile.mjs';
import { CHAPTERS, SCENES, MODE_NAMES, partName, blank, validSave, record, recordCross, isDone, countDone, resumeAt, chapter, moveTo, validMark } from '../../games/red-rising/js/campaign.js';
import { Game, NO_INPUT, layoutFor } from '../../games/red-rising/js/sim.js';
import { ROAD, CROSSING, courseOf } from '../../games/red-rising/js/journey.js';
import { TEMPERS, SKINS, walk } from '../../games/red-rising/js/modes.js';
import { Bot } from '../../games/red-rising/js/bot.js';
import { T, SURFACES } from '../../games/red-rising/js/tuning.js';
import { CAST, CROWDS, ALIAS, HOUSE, dress, mountOf } from '../../games/red-rising/js/cast.js';
import { COURSES } from '../../games/red-rising/js/courses.js';
import { SETS } from '../../games/red-rising/js/sets.js';
import { LOOKS, lookFor } from '../../games/red-rising/js/looks.js';
import { TRACKS } from '../../games/red-rising/js/tracks.js';
import { VOICES } from '../../games/red-rising/js/voices.js';
import { faceEdges, FAR, BIAS } from '../../games/red-rising/js/gfx/edges.js';
import { DEPTH } from '../../games/red-rising/js/gfx/relief.js';

const G = '../../games/red-rising/';
const asset = f => new URL(`${G}assets/${f}`, import.meta.url);
const BOOK = load();
const scene = id => { const [c, s] = id.split('.').map(Number); return BOOK[c - 1].scenes[s - 1]; };
const make = (id, o) => new Game(scene(id), { ch: +id.split('.')[0], skipBarks: true, ...o });
const I = o => ({ ...NO_INPUT, ...o });
const run = (g, sec, inp = NO_INPUT, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.step(1 / hz, typeof inp === 'function' ? inp(g) : inp); };
function play(g, limit = 500, o) { const b = new Bot(g, o); for (let i = 0; i < limit * 60 && !g.done; i++) { g.step(1 / 60, b.think(1 / 60)); g.events.length = 0; } g.bot = b; return g; }
// Skip ahead to the first game or choice of a kind in a scene.
function reach(id, kind, o) {
  const g = make(id, o), b = new Bot(g, { talkS: 0 });
  for (let i = 0; i < 60 * 200; i++) {
    const live = g.mode && g.mode !== g.idle;
    if (g.kind === kind || (kind === 'play' && live)) { g.events.length = 0; return g; }
    if (live && kind !== 'choice') g.forgo();
    g.step(1 / 60, b.think(1 / 60));
  }
  assert.fail(`${id} never reached ${kind}`);
}
const has = (g, type) => g.events.some(e => e.type === type);
const clear = m => { m.K.obs = []; m.gates = []; m.items = []; m.windy = false; m.C = { ...m.C, hazard: null }; m.started = true; return m; };

test('compiled story matches its sources', async () => {
  for (const [f, text] of Object.entries(compile(BOOK))) assert.equal(readFileSync(new URL(`${G}js/story/${f}`, import.meta.url), 'utf8'), text, f);
  assert.equal((await chapter(0)).title, BOOK[0].title);
});

test('every chapter is told in order and has something to play', () => {
  assert.deepEqual(BOOK.map(c => c.n), Array.from({ length: 44 }, (_, i) => i + 1));
  let last = 1;
  for (const c of BOOK) {
    const pages = c.scenes.flatMap(s => [s.p0, s.p1]);
    const a = Math.min(...pages), b = Math.max(...pages);
    assert.ok(a >= last && a - last <= 2, `chapter ${c.n} starts on page ${a} after ${last}`);
    last = b;
    assert.ok(c.about);
    assert.ok(c.scenes.some(s => [...steps(s.steps)].some(x => ['play', 'explore', 'parley'].includes(x.t))), `chapter ${c.n} has nothing to play`);
  }
  assert.ok(last >= 448);
});

test('scenes are well formed and their assets exist', () => {
  assert.ok(SCENES.length <= 120);
  for (const c of CHAPTERS) assert.ok(partName(c));
  for (const s of SCENES) assert.ok(MODE_NAMES[s.kind], s.id);
  const models = new Set(), bodies = new Set(), beasts = new Set();
  const audio = readFileSync(new URL(`${G}js/audio.js`, import.meta.url), 'utf8');
  const see = (g, a) => { if (a.beast) beasts.add(a.beast); else bodies.add(dress(a.who, a.body, g.ch, g.scene.set).body); if (a.horse) beasts.add(a.horse); if (a.gear) models.add(a.gear); };
  const look = (L, mood) => {
    for (const it of L.items) if (!it.prim) models.add(it.m);
    for (const b of L.beasts) beasts.add(b.k);
    for (const t of L.traffic || []) models.add(t[0]);
    const o = lookFor(mood, L);
    for (const sky of [o.sky, o.ibl]) if (sky && sky !== 'grad') assert.ok(existsSync(asset(`sky/${sky}.webp`)), sky);
    for (const t of [L.ground?.a, L.ground?.b]) if (t) assert.ok(existsSync(asset(`tex/${t}.webp`)), t);
  };
  for (const c of BOOK) {
    for (const l of lines(c)) { assert.ok(CAST[l.w]?.name, `speaker ${l.w}`); assert.ok(EMOS.includes(l.e)); if (l.as) assert.ok(ALIAS[l.as], l.as); }
    for (const s of c.scenes) {
      assert.ok(SETS.includes(s.set), s.set); assert.ok(LOOKS[s.mood] || LOOKS['u_' + s.mood], s.mood); assert.ok(TRACKS[s.music], s.music);
      if (s.crowd) assert.ok(CROWDS[s.crowd], s.crowd);
      const g = new Game(s, { ch: c.n }); look(g.L, s.mood);
      for (const a of g.actors) { see(g, a); assert.ok(Number.isFinite(a.x + a.y + a.z), s.title); if (g.L.high) assert.ok(a.y > -5, `${s.title}: ${a.who} fell through the floor`); }
      for (const a of s.cast) { const [w, al] = a.w.split('.'); assert.ok(CAST[w]?.body, a.w); if (al || a.as) assert.ok(ALIAS[al || a.as]); assert.ok(g.L.marks[a.at], `${s.title}: ${a.at}`); }
      for (const x of steps(s.steps)) {
        if (x.t === 'explore') for (const p of x.spots) { assert.ok(g.L.marks[p.at], `${s.title}: ${p.at}`); if (p.who) assert.ok(g.who(p.who), `${s.title}: ${p.who}`); }
        if (x.t === 'parley') {
          assert.ok(TEMPERS[x.with] && (x.remote || g.who(x.with)), `${s.title}: ${x.with}`);
          assert.ok(x.need <= x.rounds.length);
          for (const r of x.rounds) assert.ok(r.o.some(o => o.g > 0) && r.o.length >= 2);
        }
        if (x.t === 'play') {
          assert.ok(x.goal, s.title);
          if (ROAD.has(x.k)) assert.ok(COURSES[courseOf(x)], x.course);
          else if (x.k === 'rite') assert.ok(SKINS[x.skin], x.skin);
          else assert.ok(['sneak', 'fight', 'drill'].includes(x.k), x.k);
          if (x.k === 'sneak') assert.ok(g.L.sneak?.routes.length, `${s.title} has no patrols`);
          for (const w of [x.boss, x.race, ...String(x.with || '').split(','), ...String(x.allies || '').split(',')]) if (w) assert.ok(CAST[w], w);
          if (x.foe) assert.ok(HOUSE[x.foe] || CAST[x.foe], x.foe);
          const q = new Game(s, { ch: c.n }); q.startPlay(x); look(q.L, s.mood);
          if (q.mode.k === 'fight') for (let w = 0; w < q.mode.waves; w++) { q.mode.wave = w; q.mode.spawn(); q.actors.forEach(a => see(q, a)); }
          q.actors.forEach(a => see(q, a)); for (const p of q.mode.props || []) models.add(p.m);
        }
        if (x.t === 'do') {
          assert.ok(['cam', 'sfx', 'fall', 'wake', 'mood', 'show', 'hide', 'move', 'walk', 'pose', 'fade'].includes(x.c), x.c);
          if (x.c === 'mood') assert.ok(LOOKS[x.a[0]]);
          if (x.c === 'sfx') assert.ok(audio.includes(`case '${x.a[0]}'`), x.a[0]);
          if (['walk', 'move', 'show', 'hide', 'pose', 'fall'].includes(x.c)) assert.ok(g.who(x.a[0]), `${s.title}: ${x.a[0]}`);
          if (x.c === 'walk') assert.ok(g.L.marks[x.a[1]], `${s.title}: ${x.a[1]}`);
        }
      }
    }
  }
  look(layoutFor(CROSSING, CROSSING.steps[0], 1, 40), CROSSING.mood);
  for (const C of Object.values(COURSES)) for (const [k] of C.surf || []) assert.ok(SURFACES[k]);
  for (const m of [...models, 'cache', 'shield']) assert.ok(existsSync(asset(`kit/${m}.bin`)), m);
  for (const C of Object.values(CROWDS)) C.bodies.forEach(b => bodies.add(b));
  for (const b of [...bodies, 'redA', 'soldier', 'lancer']) assert.ok(existsSync(asset(`cast/${b}.bin`)), b);
  for (const b of [...beasts, mountOf('x')]) assert.ok(existsSync(asset(`beast/${b}.bin`)), b);
  for (const t in TRACKS) assert.ok(existsSync(asset(`audio/${t}.mp3`)), t);
});

test('every spoken line has a voice in its chapter', () => {
  BOOK.forEach((c, i) => {
    const f = CHAPTERS[i].f, tab = VOICES[f] || {}, size = statSync(asset(`voice/${f}.bin`)).size;
    for (const l of lines(c)) { const v = tab[l.id]; assert.ok(v, `${f}: no voice for "${l.x}"`); assert.ok(v[0] + v[1] <= size && v[2] > 0.2 && v[2] < 40); }
  });
});

test('the whole book can be played from start to finish', () => {
  let save = blank();
  for (const s of SCENES) {
    const g = play(make(s.id), 500, { all: true });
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

test('the shared siege can be won alone', () => {
  const g = play(new Game(CROSSING, { ch: 40 }));
  assert.ok(g.done && g.score > 0 && g.stats.foes > 0);
});

test('dialogue advances by itself, waits when told to, and can be skipped', () => {
  const g = make('13.1'); run(g, 0.1);
  const first = g.talk.l; run(g, g.talk.dur + T.gapS + 0.1); assert.notEqual(g.talk.l, first);
  const m = make('13.1', { auto: false }); run(m, 30); assert.equal(m.talk.l, first);
  m.skipTalk(); assert.equal(m.kind, 'choice');
});

test('parley rewards judgement and lets a poor showing be retried', () => {
  const g = reach('15.1', 'choice'), P = g.parley, b = new Bot(g, { talkS: 0 });
  const settle = () => { for (let i = 0; i < 600 && !g.choice && g.parley; i++) g.step(1 / 60, b.think(1 / 60)); };
  assert.ok(P.tell.length > 10);
  assert.ok(P.useInsight()); assert.ok(!P.useInsight());
  for (let i = 0; i < 3; i++) { g.choose(g.choice.opts.find(o => o.g <= 0).i); settle(); }
  assert.equal(g.choice.k, 'again'); g.choose(0); settle();
  assert.equal(g.choice.k, 'parley'); assert.equal(P.score, 0);
  for (let i = 0; i < 3; i++) { g.choose(g.choice.opts.find(o => o.g > 0).i); settle(); }
  assert.equal(g.parley, null); assert.ok(g.score >= T.scoreParley);
});

test('the clawDrill fills on the vein, overheats when pushed and warns of gas', () => {
  const g = reach('1.2', 'drill'), m = g.mode; m.gasT = 99;
  const follow = o => () => I({ px: m.vein(m.depth), py: 0, ...o });
  run(g, 2.5, follow({})); const slow = m.haul; assert.ok(slow > 0);
  run(g, 2, follow({ act: true })); assert.ok(m.haul - slow > slow * 1.4); assert.ok(m.heat > 0.4);
  run(g, 2, follow({ act: true })); assert.ok(has(g, 'overheat'));
  run(g, T.overheatS + 0.1, follow({}));
  m.gid = 1; m.gasT = 0; g.step(1 / 60, follow({})()); assert.ok(has(g, 'gas'));
  const before = m.haul, q = m.gas[0]; run(g, T.gasWarnS + 0.05, I({ px: q.x, py: 0 }));
  assert.ok(has(g, 'hurt') && m.haul < before);
});

test('walking reaches full speed and stops within the tuned times', () => {
  for (const hz of [30, 60, 144]) {
    const g = reach('2.3', 'explore'), p = g.p, dt = 1 / hz;
    for (let t = 0; t < T.accelS + dt; t += dt) walk(g, p, dt, 0, 1, p.yaw, T.walkMps);
    assert.ok(Math.abs(p.speed - T.walkMps) < 0.01);
    for (let t = 0; t < T.stopS + dt; t += dt) walk(g, p, dt, 0, 0, p.yaw, T.walkMps);
    assert.ok(p.speed < 0.01);
  }
});

test('climbing counts inside the window and not outside it', () => {
  const g = reach('35.3', 'climb'), m = clear(g.mode);
  const at = (off, beat = 1 / 60) => { m.beat = 10 + off / T.climbBeatS - beat / T.climbBeatS; m.beatN = Math.floor(m.beat); m.heaved = -1; g.events.length = 0; g.step(beat, I({ actP: true })); return g.events.find(e => e.type === 'heave' || e.type === 'miss'); };
  assert.equal(at(0).perfect, true);
  assert.equal(at(T.climbWindowS - 0.03).type, 'heave'); assert.equal(at(-T.climbWindowS + 0.03).type, 'heave');
  assert.equal(at(T.climbWindowS + 0.05).type, 'miss');
  assert.equal(at(0.05, 1 / 144).type, 'heave');
});

test('an overhang stops a climb until it is gone around', () => {
  const g = reach('35.3', 'climb'), m = g.mode, b = m.K.obs[0]; m.windy = false; m.started = true;
  m.d = b.d - 3; m.off = b.off; run(g, 3, I({ mz: 1 }));
  assert.ok(has(g, 'blocked') && m.d <= b.d - 2 + 1e-6);
  m.off = b.off > 0 ? b.off - 3 : b.off + 3; run(g, 3, I({ mz: 1 })); assert.ok(m.d > b.d);
});

test('courses cover the same ground at any frame rate', () => {
  for (const [id, k] of [['21.1', 'foot'], ['30.2', 'ride'], ['42.1', 'fly'], ['1.2', 'drop']]) {
    const go = hz => { const g = reach(id, k), m = clear(g.mode); run(g, 6, I({ mz: 1 }), hz); return m.d; };
    const a = go(30), b = go(60), c = go(144);
    assert.ok(a > 15 && Math.abs(a - b) / b < 0.04 && Math.abs(c - b) / b < 0.04, `${id}: ${a} ${b} ${c}`);
  }
});

test('jumps clear bars, forgive a late press and are buffered', () => {
  const trial = lead => {
    const g = reach('21.1', 'foot'), m = clear(g.mode); m.v = m.pace; m.d = 20; m.off = 0;
    m.K.obs = [{ d: 20 + m.pace * 1, off: 0, hw: 2, r: 2, bar: true }];
    let t = 0, done = false;
    run(g, 2, () => { t += 1 / 60; const hit = !done && lead !== null && t >= 1 - lead; done ||= hit; return I({ actP: hit }); });
    return has(g, 'vault') ? 'vault' : has(g, 'hurt') ? 'hurt' : 'none';
  };
  assert.equal(trial(0.3), 'vault');
  assert.equal(trial(-T.coyoteMs / 2000), 'vault');
  assert.equal(trial(-0.4), 'hurt');
  assert.equal(trial(null), 'hurt');
  const g = reach('21.1', 'foot'), m = clear(g.mode);
  g.step(1 / 60, I({ actP: true })); let top = 0, air = 0;
  while (m.hop > 0) { top = Math.max(top, m.hop); air += 1 / 60; g.step(1 / 60); }
  assert.ok(Math.abs(top - T.jumpM) < 0.15, `apex ${top}`);
  g.step(1 / 60, I({ actP: true })); run(g, air - 0.1); g.events.length = 0;
  g.step(1 / 60, I({ actP: true })); run(g, 0.2); assert.ok(has(g, 'jump'), 'buffered jump came out');
});

test('hazards warn before they land, and failure restarts at a checkpoint', () => {
  const g = reach('31.1', 'foot'), m = g.mode; m.K.obs = []; m.started = true; m.join(60); m.hid = 1; m.hzT = 0; m.inv = 0;
  g.step(1 / 60); assert.ok(has(g, 'warn'));
  const hz = m.hazards[0]; assert.ok(hz.warn >= 1);
  run(g, hz.warn + 0.1, () => { m.off = hz.off; m.d = hz.d - m.v * (hz.warn - hz.t); return NO_INPUT; });
  assert.ok(has(g, 'impact') && m.hp < 100);
  m.cp = 40; m.hp = 1; m.inv = 0; m.hurt(10, 'Test');
  assert.equal(g.failed, 'Test'); g.retry(); assert.equal(g.failed, null); assert.equal(m.hp, 100); assert.ok(Math.abs(m.d - 40) < 1);
  m.inv = 0; m.hurt(500, 'Test'); assert.ok(!g.failed && m.hp > 0, 'no one-hit loss from full health');
});

test('dawdling loses a chase, and holding forward wins it', () => {
  const g = reach('24.1', 'foot'); g.step(1 / 60, I({ mz: 1 })); run(g, 40, I({ mz: -1 }));
  assert.ok(g.failed); g.forgo(); run(g, 0.1); assert.ok(!g.failed && !g.mode);
  for (const id of ['24.1', '38.1', '21.2']) {
    const r = reach(id, 'foot'), b = new Bot(r);
    for (let i = 0; i < 60 * 120 && r.mode && !r.failed; i++) r.step(1 / 60, { ...b.think(1 / 60), mz: 1, altP: false });
    assert.equal(r.failed, null, id); assert.equal(r.mode, null, id);
  }
});

test('strikes are buffered, dodges avoid harm and heavy blows break guards', () => {
  const g = reach('31.1', 'fight'), m = g.mode, f = m.boss;
  const near = () => Object.assign(f, { x: g.p.x, z: g.p.z - 1.5, yaw: 0, kx: 0, kz: 0 });
  near(); f.cool = 99;
  g.step(1 / 60, I({ actP: true })); run(g, T.comboS[0] * T.cancelFrac - 0.1 + T.hitStopMs / 1000);
  const key = g.p.key; g.step(1 / 60, I({ actP: true })); run(g, 0.15);
  assert.ok(g.p.key > key, 'buffered strike came out'); assert.equal(m.combo, 1);
  run(g, 1); m.first = false; m.inv = 0; near();
  Object.assign(f, { mv: 'strike', flurry: 0 }); m.windUp(f); assert.ok(f.wind >= 0.6);
  run(g, f.wind - 0.1); g.step(1 / 60, I({ altP: true, mx: 1 })); run(g, 0.3);
  assert.equal(m.hp, T.hp); assert.ok(has(g, 'perfect'));
  run(g, 1.5); m.counter = 0; near(); Object.assign(f, { st: 'guard', stT: 0, cool: 99 });
  const hp = f.hp; g.step(1 / 60, I({ actP: true })); run(g, 0.6); assert.equal(f.hp, hp); assert.ok(has(g, 'block'));
  near(); Object.assign(f, { st: 'guard', stT: 0 }); g.step(1 / 60, I({ useP: true })); run(g, 0.8);
  assert.ok(f.hp < hp && has(g, 'break'));
  m.fury = 100; near(); g.step(1 / 60, I({ useP: true })); assert.ok(has(g, 'fury') && m.fury < 100);
});

test('only a few foes attack at once', () => {
  const g = reach('43.2', 'fight'), m = g.mode; g.god = true; let most = 0;
  run(g, 20, () => { most = Math.max(most, m.alive.filter(a => a.st === 'wind' || a.st === 'close').length); return NO_INPUT; });
  assert.ok(most >= 1 && most <= T.tokens, `${most} at once`);
});

test('crouching hides you from watchers and a thrown stone turns their heads', () => {
  const g = reach('26.3', 'sneak'), m = g.mode, a = m.crew.find(c => c.pts);
  g.L.blocked = () => false; g.L.cover = [];
  Object.assign(a, { x: g.p.x, z: g.p.z - 9, yaw: 0, pause: 99 });
  m.creep = false; assert.ok(m.sees(a) > 0); m.creep = true; assert.equal(m.sees(a), 0);
  g.step(1 / 60, I({ useP: true, yaw: Math.PI / 2 })); assert.ok(m.lure && a.lureT > 0);
  g.step(1 / 60, I({ useP: true })); assert.ok(has(g, 'deny'));
});

test('a duel meant to be lost still moves the story on', () => {
  const g = reach('33.1', 'fight'); assert.ok(g.mode.s.lose);
  const b = new Bot(g);
  for (let i = 0; i < 60 * 90 && g.mode; i++) g.step(1 / 60, b.think(1 / 60));
  assert.ok(!g.mode && !g.failed); assert.equal(g.p.pose, 'kneel');
});

test('staged moments leave everyone where the story needs them', () => {
  const g = reach('14.2', 'ride', { quick: 4 }), b = new Bot(g, { talkS: 0 });
  for (let i = 0; i < 60 * 60 && g.mode; i++) g.step(1 / 60, b.think(1 / 60));
  assert.equal(g.p.pose, 'ground'); assert.ok(!g.L.course);
  const o = g.who('mustang'); assert.ok(o.horse && !o.hidden && Math.hypot(o.x - g.p.x, o.z - g.p.z) < 6);
  const s = reach('41.2', 'fight'); assert.ok(s.p.air && s.p.y > 40 && s.mode.boss.y === s.p.y);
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
    if (mark.road) assert.ok(Math.abs(r.mode.d - Math.min(mark.road.d, Math.max(0, r.mode.K.len - r.mode.pace * 5))) < 1, s.id);
    r.o.manual = false;
    assert.ok(play(r, 300).done, `${s.id} stuck after resuming`);
  }
});

test('bookmarks keep choices and reject nonsense', () => {
  const g = reach('13.1', 'choice'), b = new Bot(g, { talkS: 0 });
  g.choose(g.choice.opts.find(o => o.g > 0).i);
  for (let i = 0; i < 600 && !g.choice; i++) g.step(1 / 60, b.think(1 / 60));
  const r = make('13.1'); assert.ok(r.restore(g.bookmark()));
  assert.equal(r.parley.i, 1); assert.equal(r.parley.score, 1);
  const t = make('13.1'); run(t, 0.1); t.advance();
  const u = make('13.1'); assert.ok(u.restore(t.bookmark())); assert.equal(u.talk.l, t.talk.l); assert.equal(u.events[0].type, 'line');
  assert.ok(!make('13.1').restore({ top: 9999, log: [] })); assert.ok(!make('13.1').restore(null));
  assert.ok(!validMark({ i: 0, id: '9.9', top: 1, log: [] }));
  const d = moveTo(blank(), 40); assert.ok(validSave(d)); assert.equal(resumeAt(d), 40);
});

test('latecomers to the siege arrive beside the leader', () => {
  const g = new Game(CROSSING, { ch: 40 }); g.step(1 / 60); const m = g.mode;
  for (let d = 50; d < m.K.len - 90; d += 7) {
    const at = m.at(d, m.safeOff(d), {});
    m.beside(at.x, at.z);
    assert.ok(Math.hypot(g.p.x - at.x, g.p.z - at.z) < T.companyM, `too far at ${d}`);
  }
});

test('a line begun on the move is finished before the next', () => {
  const r = reach('21.1', 'foot', { skipBarks: false }), m = r.mode;
  r.barks = [{ ...m.s.barks[0], at: 0 }, { ...m.s.barks[1], at: 0.99 }];
  run(r, 0.1); assert.ok(r.bark);
  r.cleared(); run(r, 0.1); assert.equal(r.kind, 'wait');
  assert.ok(r.cut()); assert.equal(r.kind, 'wait', 'a press left over from play is ignored');
  run(r, r.barkT + 0.1); assert.equal(r.kind, 'talk');
  // also when a staging cue comes first, or the scene ends there
  for (const id of ['19.2', '4.1']) {
    const q = reach(id, 'play', { skipBarks: false });
    q.barks = [{ ...q.mode.s.barks[0], at: 0 }]; run(q, 0.1); assert.ok(q.bark);
    q.cleared(); run(q, 0.1); assert.ok(q.linger && q.kind === 'wait', id);
    run(q, T.lingerGraceS); assert.ok(q.cut()); assert.ok(!q.bark);
  }
});

test('with the recorded voices every scene finishes and no line is cut short', () => {
  for (const s of SCENES) {
    const tab = VOICES[s.ch.f] || {}, dur = l => tab[l.id]?.[2] || 0;
    const g = make(s.id, { skipBarks: false, dur }), b = new Bot(g, { talkS: 1e9 });
    let until = 0, said = '';
    for (let i = 0; i < 60 * 900 && !g.done; i++) {
      if (g.failed) g.retry();
      if (g.choice) g.choose((g.choice.opts.find(o => o.g > 0) || g.choice.opts.at(-1)).i);
      g.step(1 / 60, b.think(1 / 60));
      for (const e of g.events.splice(0)) {
        if (e.type === 'line' || e.type === 'done') assert.ok(until - g.t < 0.8, `${s.id} cuts "${said}"`);
        if (e.type === 'line') until = 0;
        if (e.type === 'bark') { until = g.t + dur(e.l); said = e.l.x; }
      }
    }
    assert.ok(g.done, `${s.id} not finished`);
  }
});

test('relief maps exist and outer edges of a box are found for silhouette clipping', () => {
  for (const t in DEPTH) for (const s of ['', '_n', '_h']) assert.ok(existsSync(asset(`tex/${t}${s}.webp`)), t + s);
  // two faces meeting at an outer corner, then at an inner one
  const corner = flip => {
    const pos = [0, 1, 0, 1, 1, 0, 1, 2, 0, 0, 2, 0, 1, 1, 0, 1, 1, flip, 1, 2, flip, 1, 2, 0];
    const uv = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], nrm = new Array(24).fill(0);
    return faceEdges(pos, nrm, uv, [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  };
  const out = corner(-1), inn = corner(1);
  assert.equal(out[2], BIAS + 1); assert.equal(out[6], BIAS); assert.equal(out[0], FAR);
  assert.ok(inn.every(v => v === FAR));
});

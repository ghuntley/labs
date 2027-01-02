import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { source, compile } from './compile.mjs';
import { ACTS, ERAS, BATTLE, BATTLE_START, CHAPTERS, BEATS, MODE_NAMES, chapterModes, blank, validSave, isDone, countDone, resumeAt, mark, record, recordSurvey, describe, bookmark, openBookmark } from '../../games/the-dark-forest/js/campaign.js';
import { Game, NO_INPUT, readTime } from '../../games/the-dark-forest/js/sim.js';
import { Bot } from '../../games/the-dark-forest/js/bot.js';
import { T, FEEL } from '../../games/the-dark-forest/js/tuning.js';
import { MODES, SURVEY_BEAT, TITLE_BEAT } from '../../games/the-dark-forest/js/modes/index.js';
import { aimAt, faceTo } from '../../games/the-dark-forest/js/modes/base.js';
import { FIELD } from '../../games/the-dark-forest/js/modes/command.js';
import { SET_NAMES, lookName, buildLayout } from '../../games/the-dark-forest/js/places.js';
import { lookFor } from '../../games/the-dark-forest/js/looks.js';
import { FLIGHTS, flightPath, road } from '../../games/the-dark-forest/js/courses.js';
import { dress, heroOf } from '../../games/the-dark-forest/js/cast.js';
import { MODELS, BODIES } from '../../games/the-dark-forest/js/manifest.js';
import { DECALS } from '../../games/the-dark-forest/js/world.js';
import { EXTRAS, SKIES as MORE_SKIES } from '../../games/the-dark-forest/js/areas/index.js';
import { spoken, textOf } from '../../games/the-dark-forest/js/lines.js';
import { TRACKS } from '../../games/the-dark-forest/js/tracks.js';
import { FX, cuesFor, scoreFor } from '../../games/the-dark-forest/js/audio.js';
import { hintFor, layoutFor } from '../../games/the-dark-forest/js/hud.js';
import { pages, pageAt } from '../../games/the-dark-forest/js/subs.js';
import { DEFAULT_KEYS, shapeStick } from '../../games/the-dark-forest/js/input.js';
import { QUALITY, LEVELS, pickQuality, safer, Governor } from '../../games/the-dark-forest/js/quality.js';

const game = f => new URL(`../../games/the-dark-forest/${f}`, import.meta.url);
const asset = f => game('assets/' + f);
const src = f => readFileSync(game(f), 'utf8');
const idOf = b => `${b.ch.n}.${b.bi}`;
const drawn = () => ['js/gfx', 'js/areas'].flatMap(d => readdirSync(game(d), { recursive: true }).filter(f => f.endsWith('.js')).map(f => `${d}/${f}`));

const find = (mode, kind) => { const b = BEATS.find(b => b.mode === mode && (!kind || b.o.kind === kind || b.set === kind)); assert.ok(b, `${mode} ${kind}`); return b; };
const I = o => ({ ...NO_INPUT, ...o });
const run = (g, sec, inp = NO_INPUT, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.step(1 / hz, typeof inp === 'function' ? inp(g) : inp); };
const right = g => g.choice.l.a.findIndex(a => a.ok), wrong = g => g.choice.l.a.findIndex(a => !a.ok);
const hush = g => { g.skip(); while (g.choice) { g.choose(right(g)); g.skip(); } };
const start = (b, o) => { const g = new Game(b, o); hush(g); g.events.length = 0; return g; };
const make = (mode, kind, o) => start(find(mode, kind), o);
const saw = (g, type) => g.events.some(e => e.type === type);
function play(g, { limit = 300, hz = 60, until = () => false, ...o } = {}) {
  const b = new Bot({ skip: true, dwell: 0, ...o });
  for (let i = 0; i < limit * hz && !g.done && !g.failed && !until(g); i++) { g.step(1 / hz, b.input(g, 1 / hz)); g.events.length = 0; }
  g.bot = b; return g;
}
const why = g => `${idOf(g.beat)} ${g.mode} ${g.beat.set} ${g.o.kind || ''}: ${g.failed || 'stuck at ' + g.next?.id}`;
const J = o => JSON.parse(JSON.stringify(o));
const effects = o => (Array.isArray(o) ? o.flatMap(effects) : o && typeof o === 'object' ? (o.fx ? [o.fx] : Object.values(o).flatMap(effects)) : []);

test('story.js matches its sources', () => assert.ok(src('js/story.js') === source(), 'run node tests/the-dark-forest/compile.mjs'));

test('the whole book is present, in order, with the Doomsday Battle at its heart', () => {
  assert.equal(CHAPTERS.length, 32);
  assert.equal(CHAPTERS[0].title, 'The Ant and the Axioms'); assert.equal(CHAPTERS.at(-1).title, 'Seeds of Love');
  CHAPTERS.forEach((c, i) => {
    assert.equal(c.n, i + 1); assert.ok(c.pov && c.blurb && ACTS[c.act] && ERAS[c.act], c.title);
    assert.ok(c.beats.length && c.lines.length > 3 && chapterModes(c).length, c.title);
    assert.ok(c.beats.some(b => b.mode !== 'talk'), `${c.title} has something to do`);
    for (const n of c.notes) assert.ok(n.title && n.text && c.beats[n.b], c.title);
  });
  for (const m of Object.keys(MODES)) if (m !== 'title') assert.ok(BEATS.some(b => b.mode === m), m);
  // every part of the novel feeds the script
  const parts = new Set();
  for (const c of compile(true).chapters) for (const b of c.beats) { assert.ok(b.src?.length, `no source for ${b.goal}`); for (const s of b.src) parts.add(s.split('.')[0]); }
  assert.deepEqual([...parts].sort(), ['0', '1', '2', '3', '4', '5', '6', '7']);
  assert.equal(ACTS[BATTLE.act], 'The Doomsday Battle');
  assert.equal(BEATS[BATTLE_START].mode, 'fly', 'the shortcut opens with the fleet');
  for (const b of BEATS) for (const t of b.tasks) assert.ok(!/[|{}]/.test(t.label), `markup in ${t.label}`);
  const battle = CHAPTERS.filter(c => c.act === BATTLE.act).flatMap(c => c.beats.map(b => b.mode));
  for (const m of ['fly', 'guard', 'command', 'eva', 'scan']) assert.ok(battle.includes(m), m);
});

test('scenes are well formed and their assets exist', () => {
  assert.ok(BEATS.length < SURVEY_BEAT.i);
  const synth = src('js/audio.js'), gfx = ['js/view.js', ...drawn()].map(src).join('\n');
  const extras = new Set([...EXTRAS.map(k => [k, k]), ...src('js/gfx/scenery.js').matchAll(/case '(\w+)'/g), ...src('js/gfx/extras.js').matchAll(/^ {2}(\w+)\(v/gm)].map(m => m[1]));
  const body = m => assert.ok(BODIES[m] && existsSync(asset(`cast/${m}.bin`)) && existsSync(asset(`cast/${m}.webp`)), m);
  for (const [, k] of gfx.matchAll(/\bcraft\((?:v|this), '(\w+)',/g)) assert.ok(MODELS[k], `model ${k}`);
  for (const [, f] of gfx.matchAll(/\b(?:tex|pack|bytes)\('([\w/]+\.(?:webp|bin))'/g)) assert.ok(existsSync(asset(f)), f);
  for (const F of Object.values(FLIGHTS)) for (const k of [F.craft, F.wing?.m, F.escort, F.foe, ...(F.rocks?.m || [])]) if (k) assert.ok(MODELS[k], k);
  for (const k of ['ant', 'antleg', 'spider', 'hunter', 'flycar', 'robot', 'turret', 'lifeboat', 'target', 'claw', 'mantis']) assert.ok(MODELS[k], k);
  body('crew'); body('eva');
  for (const b of [...BEATS, SURVEY_BEAT, TITLE_BEAT]) {
    const id = `${idOf(b)} ${b.goal}`;
    assert.ok(MODES[b.mode] && SET_NAMES.includes(b.set), id);
    assert.notEqual(lookFor(b.set, lookName(b)), lookFor('nowhere'), `${id}: no lighting of its own`);
    const g = new Game(b), L = g.m.L;
    if (L.env.env) assert.ok(existsSync(asset(L.env.env.includes('/') ? `${L.env.env}.bin` : `env/${L.env.env}.bin`)), L.env.env);
    if (MORE_SKIES[L.env.sky]) assert.ok(existsSync(asset(MORE_SKIES[L.env.sky].file)), L.env.sky);
    for (const it of L.items) assert.ok(Number.isFinite(it.x + it.y + it.z), `${id}: ${it.m}`);
    for (const e of L.extras) { assert.ok(extras.has(e.k), `${id}: ${e.k}`); if (typeof e.m === 'string') assert.ok(MODELS[e.m], e.m); if (e.k === 'planet') assert.ok(existsSync(asset(`tex/${e.tex}.webp`)), e.tex); }
    for (const d of L.decals) assert.ok(DECALS.includes(d.k), d.k);
    if (b === TITLE_BEAT) continue;
    assert.ok(MODE_NAMES[b.mode] && b.goal, id);
    assert.ok(TRACKS[scoreFor(b)], id);
    assert.ok(synth.includes(`${L.amb}: [`), `${id}: ambience ${L.amb}`);
    if (g.m.V) assert.ok(MODELS[g.m.V.m], g.m.V.m);
    if (b.mode === 'fly' && b.ci >= 0) assert.equal(FLIGHTS[b.o.kind].way.length, b.tasks.length, id);
    for (const c of [heroOf(b), ...(b.o.cast || []), ...(L.extraCast || []), ...L.crowd.map(c => c.model)]) { const d = dress(c, b); assert.ok(d.body !== 'civ1' || c === 'civ1', `${id}: no body for ${c}`); body(d.body); }
    if (g.m.hero) assert.ok(!g.m.cast.some(c => c.id === g.m.hero.id), `${id}: ${g.m.hero.id} stands twice`);
    assert.equal(new Set(b.tasks.map(t => t.id)).size, b.tasks.length, id);
    assert.ok(b.tasks.length <= 16 && (b.mode === 'talk') === !b.tasks.length, id);
    for (const fx of effects([b.intro, b.tasks, b.outro, b.radio])) assert.ok(FX[fx] && synth.includes(`case '${FX[fx]}'`), `${id}: ${fx}`);
    assert.ok(Number.isFinite(g.m.p.x + g.m.p.y + g.m.p.z), id);
    if (b.mode !== 'talk') for (const d of ['keys', 'touch', 'pad']) { const h = hintFor(g, d, DEFAULT_KEYS); assert.ok(h && !h.includes('undefined'), id); }
  }
  for (const t in TRACKS) assert.ok(existsSync(asset(`audio/${t}.mp3`)), t);
  for (const [set, look] of [['ascent', 'orbit'], ['elevator', 'orbit'], ['sphere', 'stars'], ['graveyard', 'dawn'], ['meadow', 'dusk']]) assert.notEqual(lookFor(set, look), lookFor(set), `${set}.${look}`);
});

test('every line has a direction and every question one right answer', () => {
  for (const c of CHAPTERS) for (const l of c.lines) {
    assert.ok(l.m, `no mood: ${textOf(l)}`); assert.doesNotMatch(textOf(l), /[{}[\]|]/);
    if (l.a) { assert.ok(l.a.length >= 2 && l.a.length <= 6); assert.equal(l.a.filter(a => a.ok).length, 1, l.q); }
  }
});

test('the whole book can be played from start to finish, and every verb makes a sound', () => {
  let save = blank(), total = 0;
  const synth = src('js/audio.js'), quiet = new Set(['score', 'line', 'hush', 'choice', 'begin', 'hint', 'done']), heard = new Set();
  for (const c of CHAPTERS) {
    let score = 0, finds = 0;
    for (const b of c.beats) {
      const g = new Game(b), bot = new Bot({ skip: true, dwell: 0, wrong: true });
      for (let i = 0; i < 300 * 60 && !g.done && !g.failed; i++) {
        g.step(1 / 60, bot.input(g, 1 / 60));
        for (const e of g.events) {
          if (quiet.has(e.type) || heard.has(e.type)) continue; heard.add(e.type);
          const cues = cuesFor(g, e); assert.ok(cues.length || e.type === 'wrap', `${e.type} is silent`);
          for (const [n] of cues) assert.ok(synth.includes(`case '${n}'`), n);
        }
        g.events.length = 0;
      }
      assert.ok(g.done, why(g)); assert.equal(bot.hops, 0, `${why(g)}: the way is blocked`);
      assert.ok(g.required.every(t => t.done));
      score += g.score; finds += g.stats.finds; total += g.playT;
    }
    assert.ok(score + T.ptsChapter <= T.maxScore);
    save = record(save, c.ci, score + T.ptsChapter, finds);
    assert.ok(validSave(save));
    if (CHAPTERS[c.ci + 1]) assert.equal(resumeAt(save), CHAPTERS[c.ci + 1].first);
  }
  assert.equal(countDone(save), 32);
  assert.ok(total > 15 * 60, 'a substantial amount of play');
});

test('every scene can be finished with assists and after failures', () => {
  for (const b of BEATS) { const g = play(new Game(b, { assist: true, fails: 2, seed: 2 }), { hz: 30 }); assert.ok(g.done, why(g)); }
  for (const b of BEATS.filter(b => ['fly', 'guard', 'command', 'forest'].includes(b.mode))) for (const seed of [1, 3, 5]) { const g = play(new Game(b, { seed, fails: seed % 3 }), { hz: 30 }); assert.ok(g.done, `${why(g)} seed ${seed}`); }
});

test('optional discoveries can be reached', () => {
  for (const b of BEATS) for (const o of b.tasks.filter(t => t.opt)) {
    const g = start(b), t = g.task(o.id), m = g.m;
    if (b.mode === 'eva') { Object.assign(m.p, { x: t.x, y: t.y, z: t.z }); m.bound(); assert.ok(Math.hypot(m.p.x - t.x, m.p.y - t.y, m.p.z - t.z) < t.reach, o.id); continue; }
    assert.equal(b.mode, 'walk');
    let ok = false;
    for (let a = 0; a < 6.3 && !ok; a += 0.4) for (const k of [0.3, 0.6, 0.85]) {
      const q = m.L.confine({ x: t.x + Math.sin(a) * t.reach * k, z: t.z + Math.cos(a) * t.reach * k }, T.bodyR);
      if (Math.hypot(q.x - t.x, q.z - t.z) < t.reach && !m.L.blocked(q.x, q.z, 0.2)) { ok = true; break; }
    }
    assert.ok(ok, `${idOf(b)}: ${o.id}`);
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
      const g = play(new Game(b, { title: !b.bi }), { until: stop, skip: false, dwell: 0.5, hz: 30 });
      if (g.done) continue;
      const snap = g.snapshot(); if (!snap) continue;
      const r = { ci: b.ci, score: 300, stats: { tasks: 2, finds: 1, answers: 0, perfect: 0 }, whole: true, heard: [b.ch.lines[1]] };
      const open = openBookmark(J(bookmark(r, b.i, snap)), b.i);
      assert.equal(open.run.score, 300); assert.equal(open.run.heard[0], b.ch.lines[1]);
      const h = new Game(b, { resume: open.snap }); n++;
      assert.deepEqual(h.order, g.order); assert.equal(h.score, g.score);
      if (g.line && g.line.v !== undefined && !g.queue.some(q => q.again)) assert.equal(h.line, g.line);
      if (b.mode === 'walk') assert.ok(Math.hypot(h.m.p.x - g.m.p.x, h.m.p.z - g.m.p.z) < 0.1, why(g));
      for (const e of h.events) if (e.type === 'fx') assert.deepEqual(cuesFor(h, e), [], 'old effects stay quiet');
      play(h, { hz: 30 }); assert.ok(h.done, 'resumed ' + why(h));
    }
  }
  assert.ok(n > 150, String(n));
  assert.equal(openBookmark(null, 0), null); assert.equal(openBookmark({ i: 3, goal: 'x', stats: {}, heard: [] }, 3), null);
  assert.equal(new Game(SURVEY_BEAT).snapshot(), null);
});

test('saves are validated', () => {
  assert.ok(validSave(blank()));
  const s = recordSurvey(record(blank(), 30, 1200, 2), 900);
  assert.ok(isDone(s, 30) && !isDone(s, 29) && !isDone(s, 0)); assert.equal(s.at, CHAPTERS[31].first); assert.equal(s.finds, 2); assert.equal(s.survey, 900);
  assert.equal(mark(s, 7).at, 7); assert.match(describe(s), /1\/32 chapters/);
  for (const bad of [null, [], { ...s, x: 1 }, { ...s, at: -1 }, { ...s, best: 1e9 }, { ...s, done: [1] }, { ...s, finds: 1.5 }]) assert.ok(!validSave(bad));
});

test('dialogue, questions and trimming', () => {
  const g = new Game(find('talk', 'plane'), { dur: () => 5 });
  assert.ok(g.blocked && g.voiced); assert.equal(g.lineDur, 5 + T.lineGapS);
  const l = g.line; run(g, 5); assert.equal(g.line, l); run(g, 0.5); assert.notEqual(g.line, l);
  g.skip(); assert.ok(g.choice, 'skipping stops at a question');
  g.advance(); g.skip(); assert.ok(g.choice);
  const w = wrong(g); g.choose(w); g.skip(); assert.ok(g.choice?.tried.has(w), 'the question returns');
  g.choose(right(g)); assert.equal(g.stats.answers, 0, 'no credit after a wrong guess');
  hush(g); run(g, 1); assert.ok(g.done);
  const m = new Game(find('talk', 'plane'), { manual: true }), first = m.line; run(m, 30); assert.equal(m.line, first);
  assert.ok(readTime('x') >= 1.8 && readTime('x'.repeat(900)) <= 14);
  const b = make('walk', 'shipyard', { keep: false });
  for (const t of b.required) b.complete(t);
  assert.ok(b.queue.length <= T.wrapLines + b.beat.outro.length + 1);
  const k = make('walk', 'shipyard'); for (const t of k.required) k.complete(t);
  assert.ok(k.backlog > b.backlog);
});

// ---------------------------------------------------------------- on foot
const field = (kind = 'deck', o) => {
  const g = make('walk', kind, o), L = g.m.L;
  L.solids = []; L.shape = L.path = L.circle = null; L.area(-100, 100, -100, 100); L.ground = () => 0; L.grid = null; L.indoor = false;
  g.m.cast = []; Object.assign(g.m.p, { x: 0, y: 0, z: 0, yaw: 0 });
  for (const t of g.tasks) Object.assign(t, { x: 60, z: 60, who: null });
  return g;
};

test('walking is quick to start, quicker to stop and independent of frame rate', () => {
  const d = [30, 60, 144].map(hz => { const g = field(); run(g, 1, I({ my: 1 }), hz); return -g.m.p.z; });
  assert.ok(Math.max(...d) - Math.min(...d) < 0.15, d.join());
  const g = field(); run(g, T.accelS + 0.02, I({ my: 1 })); assert.ok(g.m.p.speed > T.walkMs * 0.95);
  run(g, T.stopS + 0.03); assert.equal(g.m.p.speed, 0);
  assert.deepEqual(shapeStick(0.1, 0.05), [0, 0]); assert.ok(Math.abs(shapeStick(1, 0)[0] - 1) < 1e-9);
});

test('an action pressed just early still counts, and the buffer clears when speech holds play', () => {
  const press = wait => {
    const g = field(), t = g.next; Object.assign(t, { x: 0, z: -10, reach: 3 });
    g.step(1 / 60, I({ actP: true })); run(g, wait); g.m.p.z = -9; g.step(1 / 60); return t.done;
  };
  assert.ok(press(0.08)); assert.ok(!press(T.actionBufferMs / 1000 + 0.1));
  const g = field(); g.buf = g.m.jbuf = 0.1; g.say([{ t: 'Wait.' }], true); g.step(1 / 60); assert.equal(g.buf + g.m.jbuf, 0);
  g.buf = g.m.jbuf = 0.1; g.fail('x'); assert.equal(g.buf + g.m.jbuf, 0);
});

test('hazards warn before they strike, can be dodged, and never trap the player', () => {
  const hazard = () => { const g = field('hazard'); const t = g.tasks.find(t => t.a.hazard); for (const q of g.required) { if (q === t) break; g.complete(q); } hush(g); g.events.length = 0; Object.assign(t, { x: 0, z: 0 }); g.step(1 / 60); return [g, t]; };
  let [g, t] = hazard();
  assert.ok(saw(g, 'alarm') && g.m.haz);
  run(g, T.hazardWarnS - 0.1); assert.ok(!saw(g, 'strike'), 'a fair warning');
  g.step(1 / 60, I({ mx: 1, altP: true })); assert.ok(saw(g, 'dodge') && g.m.safe > 0);
  run(g, 0.3); assert.ok(t.done); assert.equal(g.stats.perfect, 1);
  [g, t] = hazard(); run(g, T.hazardWarnS + 0.1); assert.ok(saw(g, 'stumble') && !t.done);
  assert.ok(g.m.haz.dur > T.hazardWarnS, 'the next warning is longer');
  run(g, 10); assert.ok(t.done); assert.equal(g.stats.perfect, 0);
  // a dodge pressed just before it is ready still happens
  [g] = hazard(); g.m.haz = null; for (const q of g.tasks) q.x = 60;
  g.m.dashCd = 0.1; g.step(1 / 60, I({ altP: true })); run(g, 0.15); assert.ok(g.m.dash > 0);
});

test('the player may wander and keep finding things while a scene winds down', () => {
  const g = field(); for (const t of g.required) g.complete(t);
  assert.ok(g.phase === 'end' && g.roam); run(g, 0.5, I({ my: 1 })); assert.ok(g.m.p.z < -1);
  const o = g.tasks.find(t => t.opt); assert.ok(g.complete(o)); assert.equal(g.stats.finds, 1); assert.equal(g.phase, 'end');
  const s = make('drive'); s.complete(s.next); assert.ok(!s.roam);
});

test('weightless drift carries momentum and settles', () => {
  const g = make('eva', 'station'), p = g.m.p;
  run(g, 1, I({ alt: true })); assert.ok(p.vy > 1); const v = p.vy;
  run(g, 0.2); assert.ok(p.vy > v * 0.5 && p.vy < v);
  run(g, 4); assert.ok(Math.abs(p.vy) < 0.05);
  run(g, 0.5, I({ up: -1 })); assert.ok(p.vy < 0);
});

test('the ant climbs, slips when it lets go and holds on', () => {
  const g = make('crawl'), m = g.m; run(g, 0.5, I({ my: 1 })); assert.ok(m.p.y > 2);
  g.complete('web'); hush(g); const t = g.next; Object.assign(m.p, { x: t.x, y: t.y }); g.step(1 / 60); assert.ok(m.quake);
  run(g, 1); assert.ok(Math.abs(m.p.y - t.y) < 0.5, 'a moment of grace');
  run(g, 1); assert.ok(m.p.y < t.y - 1 && saw(g, 'stumble'));
  run(g, T.crawlGripS * 1.5 + 0.1, I({ act: true })); assert.ok(t.done); assert.equal(g.stats.perfect, 0);
});

test('observing takes a steady look, lingers, and can be guided', () => {
  const g = make('scan', 'sky'), t = g.next, look = () => { aimAt(g.m.p, t); return NO_INPUT; };
  run(g, T.scanHoldS, look); assert.ok(!t.done); run(g, T.scanHoldS * 0.3, look); assert.ok(t.done);
  run(g, 1); assert.equal(g.m.subject, t, 'still on the subject');
  g.skip(); run(g, 1); assert.equal(g.m.linger, null);
  run(g, 4.5); assert.match(g.m.prompt, /Hold/);
  run(g, 4, I({ act: true })); assert.ok(g.tasks[1].done);
});

// ---------------------------------------------------------------- journeys
test('roads and flight paths are continuous and stop in order', () => {
  for (const b of BEATS.filter(b => b.mode === 'drive')) {
    const C = road(b.set, b.tasks.length);
    assert.equal(C.stops.length, b.tasks.length);
    for (let i = 1; i < C.stops.length; i++) assert.ok(C.stops[i] > C.stops[i - 1]);
    for (let d = 0; d < C.len; d += 10) { assert.ok(Math.abs(C.x(d + 10) - C.x(d)) < 10); assert.ok(Number.isFinite(C.height(C.x(d) + 50, -d))); }
  }
  for (const F of Object.values(FLIGHTS)) {
    const P = flightPath(F.way);
    F.way.forEach((w, i) => { const q = P.at(P.marks[i]); assert.ok(Math.hypot(q.x - w[0], q.y - w[1], q.z - w[2]) < 1e-6); });
  }
  const g = make('drive', 'car'); run(g, 2, I({ my: 1 })); assert.ok(g.m.v > 10);
  run(g, 0.5, I({ alt: true })); assert.ok(g.m.v < 12);
  const a = make('drive', 'car'); run(a, 2, I({ auto: true })); assert.ok(a.m.v > 10, 'touch drives by itself');
  const s = make('drive', 'sail'); run(s, 3); assert.ok(s.m.v > 3, 'the wind carries the boat');
});

test('flight: steering, boost, roll and mercy after a hit', () => {
  const g = make('fly', 'swarm'), m = g.m; m.rocks = [];
  run(g, 0.5, I({ mx: 1 })); assert.ok(m.bank < -0.2 && m.yr < 0);
  const v = m.v; run(g, 1.5, I({ run: true })); assert.ok(m.v > v && m.fuel < 0.7);
  g.step(1 / 60, I({ altP: true })); assert.ok(m.rollT > 0);
  m.hurt(0.2, 'x'); assert.equal(m.hp, 1, 'untouchable mid-roll');
  run(g, 0.5); m.hurt(0.2, 'x'); m.hurt(0.2, 'x'); assert.ok(Math.abs(m.hp - 0.8) < 1e-9, 'one hit at a time');
  run(g, 7); assert.ok(m.hp > 0.8, 'the hull mends');
  g.aid(); assert.equal(m.hp, 1);
  m.safe = 0; m.hurt(5, 'Gone'); assert.equal(g.failed, 'Gone');
  const d = [30, 60, 144].map(hz => { const f = make('fly', 'launch'); run(f, 2, I({ mx: 0.5 }), hz); return f.m.p.x; });
  assert.ok(Math.max(...d) - Math.min(...d) < 6, d.join());
});

test('the droplet shows its line before it strikes', () => {
  const strike = dodge => {
    const g = make('fly', 'escape2'), m = g.m; m.rocks = []; m.ships = [];
    g.complete('r1'); g.complete('r2'); hush(g); Object.assign(m.p, { x: g.tasks[1].x, y: g.tasks[1].y, z: g.tasks[1].z }); aimAt(m.p, g.next);
    for (let i = 0; i < 60 * 12 && !m.strikes.length; i++) g.step(1 / 60, NO_INPUT);
    assert.ok(saw(g, 'incoming') && !saw(g, 'dragon'));
    const s = m.strikes[0]; assert.ok(s.lead >= 1.5);
    run(g, s.lead + 0.05, dodge ? I({ my: s.up }) : NO_INPUT);
    assert.ok(saw(g, 'dragon')); return g;
  };
  assert.ok(strike(false).m.hp < 1); const g = strike(true); assert.equal(g.m.hp, 1); assert.ok(saw(g, 'evaded'));
});

test('the Doomsday Run can be flown alone with wingmen, and shares one field', () => {
  const a = new Game(SURVEY_BEAT, { seed: 1 }), b = new Game(SURVEY_BEAT, { seed: 2 });
  assert.deepEqual(a.tasks.map(t => [t.x, t.y, t.z]), b.tasks.map(t => [t.x, t.y, t.z]));
  play(a, { limit: 400 }); assert.ok(a.done, why(a)); assert.equal(a.stats.tasks, 12); assert.ok(a.m.aiGot > 0); assert.ok(a.score <= T.maxScore);
  b.peers = 1; play(b, { limit: 400, hz: 30 }); assert.ok(b.done, why(b)); assert.ok(!b.m.aiGot, 'wingmen stand down for live crewmates');
});

// ---------------------------------------------------------------- the battle
test('gunnery: heat, salvo, and a line that can be overwhelmed', () => {
  const g = make('guard', 'debris'), m = g.m;
  run(g, 1 / T.guardHeatPerS + 0.1, I({ act: true })); assert.ok(m.hot, 'held fire overheats');
  run(g, 2); assert.ok(!m.hot);
  run(g, 3); const f = m.foes[0]; f.hp = 4; aimAt(m.p, f);
  g.step(1 / 60, I({ altP: true })); assert.ok(f.dead && m.salvo > 0);
  g.events.length = 0; g.step(1 / 60, I({ altP: true })); assert.ok(saw(g, 'deny'));
  const idle = make('guard', 'debris'); run(idle, 90); assert.match(idle.failed, /overwhelmed/);
});

test('every weapon can be brought to bear on the droplet', () => {
  const g = make('guard', 'intercept'), m = g.m, on = o => () => { aimAt(m.p, m.drop); return I(o); };
  assert.equal(m.weapon, 'laser');
  run(g, T.guardLaserS + 0.5, on({ act: true })); assert.equal(m.weapon, 'rail'); hush(g);
  run(g, 1);
  g.step(1 / 60, on({ actP: true })()); g.step(1 / 60, on({ actP: true })()); assert.equal(m.shells.length, 1, 'the railgun must recharge');
  run(g, T.guardRailLeadS + 0.05); assert.ok(saw(g, 'clang'));
  for (let i = 0; i < 6 && m.weapon === 'rail'; i++) { run(g, T.guardRailCooldownS + 0.05); g.step(1 / 60, on({ actP: true })()); run(g, 0.3); }
  assert.equal(m.weapon, 'all'); hush(g);
  play(g); assert.ok(g.done);
});

test('scattering the fleet saves more ships than leaving it packed', () => {
  const good = play(make('command')), idle = make('command'); run(idle, 120); hush(idle); run(idle, 3);
  assert.ok(good.done && idle.phase !== 'play', 'the battle moves on regardless');
  assert.ok(good.m.saved > idle.m.saved + 10, `${good.m.saved} against ${idle.m.saved}`);
  const g = make('command'); run(g, 0.5, I({ drag: true, wx: 100, wz: -50 })); assert.ok(Math.abs(g.m.p.x - 100) < 1 && g.m.pushing);
  run(g, 5, I({ mx: 1 })); assert.equal(g.m.p.x, FIELD.w);
});

test('in the forest, moving in sight is fatal and standing still is safe', () => {
  const g = make('forest'), m = g.m, h = m.hunters[0];
  for (const q of m.hunters) assert.ok(m.L.cover.every(c => Math.hypot(c.x - q.x, c.z - q.z) > 4), 'no hunter stands inside a tree');
  m.hunters = [h]; m.L.cover = []; m.L.solids = []; m.L.grid = null;
  Object.assign(h, { x: 0, z: -12 }); Object.assign(m.p, { x: 0, z: -2, yaw: 0 });
  const watched = o => () => { h.yaw = faceTo(m.p.x - h.x, m.p.z - h.z); return I(o); };
  run(g, 2, watched({})); assert.equal(m.seen, 0);
  run(g, 0.5, watched({ mx: 1 })); assert.ok(m.seen > 0 && saw(g, 'alarm'));
  run(g, 2, watched({})); assert.equal(m.seen, 0);
  m.L.cover = [{ x: (h.x + m.p.x) / 2, z: (h.z + m.p.z) / 2 }]; assert.ok(m.hidden(h), 'trunks give cover'); m.L.cover = [];
  run(g, 4, () => watched({ mx: Math.sin(g.t * 3) > 0 ? 1 : -1, run: true })()); assert.ok(m.caught >= 1);
  assert.ok(Math.hypot(m.p.x - m.back.x, m.p.z - m.back.z) < 12);
  g.complete('hide'); g.complete('fire'); g.cue('strike'); assert.ok(m.camper.gone && !m.prey.gone);
});

test('repeated failure and assists ease a scene, up to a limit', () => {
  const e = o => new Game(find('guard', 'debris'), o).ease;
  assert.equal(e({}), 1); assert.ok(e({ fails: 1 }) > 1); assert.equal(e({ fails: 9 }), e({ fails: T.failMercy })); assert.ok(e({ assist: true }) > 1);
  FEEL.mercy = false; assert.equal(e({ fails: 2 }), 1); FEEL.mercy = true;
  const g = make('walk', 'deck'); run(g, T.hintAfterS + 1); assert.ok(saw(g, 'hint'));
  g.aid(); assert.equal(g.boost, T.aidS);
});

test('instruments', () => {
  const o = make('rig', 'order'); o.m.pick(1); assert.equal(o.m.miss, 1); o.m.pick(0); assert.ok(!o.tasks[0].done, 'a short lockout follows a mistake');
  run(o, T.orderPenaltyS + 0.05); o.m.pick(0); assert.ok(o.tasks[0].done);
  const j = make('rig', 'judge'); j.m.pick(0); assert.equal(j.m.miss, 1); run(j, T.judgePenaltyS + 0.05); run(j, 0.1, I({ mx: 1 })); assert.ok(j.tasks[0].done);
  const t = make('rig', 'tune'); t.m.val = t.next.goal; run(t, T.tuneHoldS - 0.1); assert.ok(!t.tasks[0].done); run(t, 0.2); assert.ok(t.tasks[0].done); assert.equal(t.stats.perfect, 1);
  const c = make('rig', 'charge'); run(c, 0.5, I({ act: true })); run(c, 0.1); assert.ok(!c.tasks[0].done && saw(c, 'warn'));
  run(c, T.chargeS * 1.1, I({ act: true })); assert.ok(!c.tasks[0].done, 'overcharging fails'); run(c, 1);
  run(c, T.chargeS * (T.chargeLo + T.chargeHi) / 2, I({ act: true })); run(c, 0.1); assert.ok(c.tasks[0].done);
  const a = make('rig', 'align'); run(a, 1.5, I({ drag: true, px: 0, py: 0 })); assert.ok(a.tasks[0].done);
  const p = make('rig', 'pulse'), m = p.m, tap = off => { m.beat = Math.ceil(m.beat + 0.5) + off / m.period; p.step(1 / 240, I({ actP: true })); };
  tap(m.win + 0.05); assert.equal(m.hits, 0); tap(m.win - 0.05); assert.equal(m.hits, 1); tap(-(m.win - 0.05)); assert.equal(m.hits, 2);
  p.step(1 / 240, I({ actP: true })); assert.equal(m.hits, 2, 'one hit to a beat');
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
});

test('words stay off the middle of the view', () => {
  assert.deepEqual([layoutFor(390, 844), layoutFor(844, 390), layoutFor(820, 1180), layoutFor(1180, 820), layoutFor(1920, 1080)], ['tall', 'short', 'tall', 'wide', 'wide']);
  for (const f of ['js/hud.js', 'js/view.js', 'js/main.js', ...drawn()]) assert.doesNotMatch(src(f), /fillText|strokeText/, f);
});

test('places are built the same way every time', () => {
  const b = find('walk', 'bunker'), sig = L => JSON.stringify([L.items.map(i => [i.m, i.x, i.z]), L.decals.length]);
  assert.equal(sig(buildLayout(b)), sig(buildLayout(b)));
});

test('every scene can be finished with only the controls a touch screen shows', () => {
  for (const b of [...BEATS, SURVEY_BEAT]) {
    if (b.mode === 'talk') continue;
    const g = new Game(b, { seed: 3 }), bot = new Bot({ skip: true, dwell: 0 }), m = g.m, dt = 1 / 30;
    g.assistAim = true;
    for (let i = 0; i < 400 * 30 && !g.done && !g.failed; i++) {
      const want = bot.input(g, dt), P = m.pad, t = g.next; let inp = { ...NO_INPUT };
      if (g.phase === 'play' && !g.blocked && t) {
        if (P.rig) {
          const drag = (px, py = 0) => ({ ...NO_INPUT, px, py, drag: true });
          if (m.cards) inp.pick = want.pick;
          else if (m.kind === 'tune') inp = drag(t.goal * 2 - 1);
          else if (m.kind === 'steady') inp = drag(m.band);
          else if (m.kind === 'trace') inp = drag(want.px, want.py);
          else if (m.kind === 'align') inp = drag(0, 0);
          else if (want.act || want.actP) inp = drag(0);
        } else {
          [inp.mx, inp.my] = shapeStick(want.mx, want.my, 0.1, 1.2);
          if (P.look) { inp.lx = want.lx; inp.ly = want.ly; }
          const auto = g.mode === 'drive' && !m.V.sail, far = ['walk', 'forest', 'crawl'].includes(g.mode);
          if (auto) { inp.auto = true; if (want.my < 0) { inp.alt = true; inp.my = 0; } }
          if (P.act && !auto) { inp.act = want.act || want.actP; inp.actP = want.actP; }
          if (P.alt) { inp.alt = inp.alt || want.alt || want.altP; inp.altP = want.altP; }
          inp.run = (far || !!P.run) && want.run;
        }
      }
      g.step(dt, inp); g.events.length = 0;
    }
    assert.ok(g.done, why(g));
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { all } from './story/compile.mjs';
import { CHAPTERS, SCENES, SPEAKERS, sceneById, loadScene, loadRun, linesOf, blank, validSave, record, recordRun, isDone, countDone, resumeAt, chapterDone, bookmark, started } from '../../games/diaspora/js/campaign.js';
import { Game, NO_INPUT, modelsIn } from '../../games/diaspora/js/sim.js';
import { ENGINES, makeWeb, route, fits, integrate, gravity } from '../../games/diaspora/js/engines.js';
import { CHALLENGES } from '../../games/diaspora/js/challenges.js';
import { Bot } from '../../games/diaspora/js/bot.js';
import { T, FEEL, DIFFICULTY } from '../../games/diaspora/js/tuning.js';
import { CAPTION, LOOKS } from '../../games/diaspora/js/cast.js';
import { TRACKS } from '../../games/diaspora/js/tracks.js';
import { buildLayout } from '../../games/diaspora/js/places.js';
import { N, PH } from '../../games/diaspora/js/net.js';
import { rng } from '../../games/diaspora/js/util.js';
import { cuesFor } from '../../games/diaspora/js/audio.js';

const game = f => new URL(`../../games/diaspora/${f}`, import.meta.url);
const asset = f => game(`assets/${f}`);
const BOOK = all();
const ALL = await Promise.all(SCENES.map(s => loadScene(s.i)));
const RUN = await loadRun();
const layouts = {};
const make = (id, o = {}) => { const s = ALL[sceneById(id).i]; return new Game(s, { layout: layouts[s.key] ||= buildLayout(s.set, s), ...o }); };
const I = o => ({ ...NO_INPUT, ...o });
const run = (g, sec, inp = NO_INPUT, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.step(1 / hz, typeof inp === 'function' ? inp(g) : inp); };
const has = (g, type) => g.events.some(e => e.type === type);
function play(g, limit = 600, o = {}) { const b = new Bot(g, { talkS: 0.05, ...o }); for (let i = 0; i < limit * 60 && !g.done; i++) { g.step(1 / 60, b.think(1 / 60)); g.events.length = 0; } g.bot = b; return g; }
function until(g, f) { const b = new Bot(g, { talkS: 0.05 }); for (let i = 0; i < 60000 && !f(g) && !g.done; i++) g.step(1 / 60, b.think(1 / 60)); assert.ok(f(g), 'reached'); g.events.length = 0; return g; }
// Jump straight to a step of a scene.
function at(id, step, o) { const g = make(id, o); g.resume({ step }); if (g.game) until(g, g => g.phase === 'play'); g.events.length = 0; return g; }
const walk = (body, f) => { for (const b of body) { if (b.opts) b.opts.forEach(o => walk(o.body, f)); else f(b); } };
const commands = s => { const out = []; for (const st of s.steps) { if (st.body) walk(st.body, b => b.c && out.push(b)); for (const sp of st.spots || []) walk(sp.body, b => b.c && out.push(b)); } return out; };

test('compiled chapters match their sources', () => {
  for (const { ch } of BOOK) assert.ok(readFileSync(game(`story/ch${ch.n}.js`), 'utf8').includes(JSON.stringify(ch)), `chapter ${ch.n} is stale: run node tests/diaspora/story/compile.mjs`);
  assert.equal(CHAPTERS.length, 20);
  for (const c of CHAPTERS) assert.ok(c.title && c.where && c.blurb && c.scenes.length);
});

test('every line is directed and voiced', () => {
  const cast = JSON.parse(readFileSync(new URL('./voice/cast.json', import.meta.url)));
  const alias = { think: 'yat', earth: 'pao', han: 'her', clone: 'orl', liana2: 'lia' };
  for (const { ch, lines } of BOOK) {
    const index = JSON.parse(readFileSync(asset(`voice/ch${ch.n}.json`), 'utf8')), size = statSync(asset(`voice/ch${ch.n}.bin`)).size;
    for (const l of lines) {
      assert.ok(l.note, `no direction for: ${l.t}`);
      assert.ok(cast[alias[l.w] || l.w], `no voice for ${l.w}`);
      assert.ok(!/[{}[\]<>]/.test(l.t), l.t);
      const e = index[l.v]; assert.ok(e, `no recording for: ${l.t}`);
      const [off, len, dur, env] = e;
      assert.ok(off >= 0 && len > 500 && off + len <= size);
      assert.ok(dur > 0.3 && dur < 32 && Math.abs(env.length - dur * 25) < 3, `${l.t}: ${dur}s`);
      assert.ok(dur > l.t.length * 0.025 && dur < l.t.length * 0.25 + 4, `${l.t}: ${dur}s does not fit its length`);
    }
    const clips = Object.values(index);
    assert.equal(new Set(clips.map(c => c[0])).size, clips.length, `chapter ${ch.n}: every line has its own recording`);
  }
});

test('scenes are well formed and their assets exist', () => {
  assert.equal(new Set(SCENES.map(s => s.key)).size, SCENES.length); assert.ok(SCENES.length <= 120);
  const kit = new Set(readdirSync(asset('kit')).map(f => f.replace(/\.bin$/, '')));
  const audio = readFileSync(game('js/audio.js'), 'utf8'), kinds = new Set();
  for (const s of [...ALL, RUN]) {
    const g = s.run ? new Game(s) : make(s.key), L = g.L, who = new Set(['yat', ...s.cast.map(c => c.who)]);
    assert.ok(!L.unknown && L.env.sky, `${s.key}: no place ${s.set}`);
    assert.ok(TRACKS[s.music], `${s.key}: music ${s.music}`);
    assert.ok(new RegExp(`\\b${L.amb}: \\[`).test(audio), `${s.set}: ambience ${L.amb}`);
    const mark = m => assert.ok(L.marks[m] || who.has(m), `${s.key}: no mark ${m}`);
    mark(s.play.at); s.cast.forEach(c => mark(c.at));
    for (const { c, a } of commands(s)) {
      if (c === 'show') who.add(a[0]);
      if (['hide', 'pose'].includes(c)) assert.ok(who.has(a[0]), `${s.key}: ${a[0]}`);
      if (c === 'sfx') assert.ok(CAPTION[a[0]] && audio.includes(`case '${a[0]}'`), a[0]);
    }
    for (const st of s.steps) {
      for (const sp of st.spots || []) { mark(sp.at); assert.ok(sp.label); }
      if (st.chase) assert.ok(who.has(st.chase.who));
      if (st.k === 'game') {
        assert.ok(ENGINES[st.engine] && st.title && (s.run || CHALLENGES[st.id]), st.id); kinds.add(st.engine);
        if (st.engine === 'fly') assert.ok(L.flight && (L.flight.id === st.id || st.id === 'road'), `${s.key}: no course for ${st.id}`);
      }
    }
    for (const m of [...modelsIn(s), ...L.crowd.map(c => c.model)]) { const o = LOOKS[m]; assert.ok(o, m); if (o.body) assert.ok(existsSync(asset(`cast/${o.body}.bin`)) && existsSync(asset(`cast/${o.body}.webp`)), m); }
    for (const m of [...L.items.filter(i => !i.prim).map(i => i.m), ...L.needs, ...(L.flight ? [L.flight.rock] : []), ...(L.flight?.fleet ? [L.flight.fleet.m] : [])]) assert.ok(kit.has(m), `${s.set}: no model ${m}`);
    for (const l of linesOf(s)) assert.ok(l.w in SPEAKERS, l.w);
  }
  assert.equal(kinds.size, 6);
  for (const t in TRACKS) assert.ok(existsSync(asset(`audio/${t}.mp3`)), t);
  assert.ok(!buildLayout('title').unknown);
});

test('the whole book can be played from start to finish', () => {
  let save = blank();
  for (const s of ALL) {
    const g = play(make(s.key), 600, { secrets: true });
    assert.ok(g.done, `${s.key} not finished in ${g.mode}`);
    assert.ok(!g.bot.rescued, `${s.key}: a place could not be reached on foot`);
    assert.ok(g.score >= T.scoreClear && g.score <= T.maxScore);
    const heard = new Set(g.heard.map(l => l.v));
    for (const st of s.steps) for (const c of [...(st.cues || []), ...(st.chase?.at || [])]) assert.ok(heard.has(c.v), `${s.key}: cue never heard: ${c.t}`);
    save = record(save, s.i, g.score, g.stats); assert.ok(validSave(save));
  }
  assert.equal(countDone(save), SCENES.length); assert.equal(resumeAt(save), SCENES.length - 1);
  assert.equal(chapterDone(save, CHAPTERS[0]), CHAPTERS[0].scenes.length);
});

test('challenges can be won on every difficulty', () => {
  for (const difficulty of ['story', 'hard']) for (const s of ALL) if (s.steps.some(st => st.k === 'game')) assert.ok(play(make(s.key, { difficulty, quick: 4 })).done, `${s.key} on ${difficulty}`);
});

test('saves are validated', () => {
  assert.ok(validSave(blank())); assert.ok(isDone(record(blank(), 91, 10), 91)); assert.ok(!isDone(record(blank(), 91, 10), 90));
  for (const d of [null, [], {}, { ...blank(), at: 128 }, { ...blank(), best: -1 }, { ...blank(), done: [0] }, { ...blank(), x: 1 }, { ...blank(), total: 1.5 }]) assert.ok(!validSave(d));
  assert.equal(record(blank(), 0, 1e9).best, T.maxScore);
  assert.equal(recordRun(recordRun(blank(), 500), 200).run, 500);
});

test('dialogue waits for the voice, advances, branches and skips', () => {
  const g = make('2-oak', { voiceLen: () => 3 });
  const first = g.line; assert.equal(g.talk.dur, 3);
  run(g, 3 + T.lineGapS - 0.1); assert.equal(g.line, first);
  run(g, 0.2); assert.notEqual(g.line, first);
  g.auto = false; const held = g.line; run(g, 10); assert.equal(g.line, held);
  g.advance(); assert.notEqual(g.line, held);
  g.skipTalk(); assert.ok(g.done);
  const k = at('3-leave', 1, { auto: false });
  run(k, 5); assert.ok(k.talk.ask); k.choose(9); assert.ok(k.talk.ask);
  const want = k.talk.ask.opts[1].body.find(b => b.t); k.choose(1); run(k, 3); assert.equal(k.line, want);
});

test('movement answers quickly at any frame rate', () => {
  const dist = [];
  for (const hz of [30, 60, 144]) {
    const g = at('3-atlanta', 1); g.placeAt(g.p, 4, 20, Math.PI); const x = g.p.x, z = g.p.z;
    run(g, T.accelS + 0.05, I({ mz: 1, yaw: Math.PI }), hz); assert.ok(g.p.speed > T.runMps * 0.9, `speed at ${hz}`);
    run(g, 0.5, I({ mz: 1, yaw: Math.PI }), hz); run(g, T.stopS + 0.1, NO_INPUT, hz); assert.ok(g.p.speed < 0.05);
    dist.push(Math.hypot(g.p.x - x, g.p.z - z));
  }
  assert.ok(Math.max(...dist) - Math.min(...dist) < 0.3, dist.join());
});

test('an early press is remembered briefly and a stray one is refused', () => {
  const g = at('3-foundry', 1);
  g.step(1 / 60, I({ actP: true })); run(g, T.bufferMs / 1000 + 0.05); assert.ok(has(g, 'deny'));
  const sp = g.target, q = g.spotPos(sp);
  g.placeAt(g.p, q.x + 4, q.z); g.step(1 / 60, I({ actP: true }));
  g.placeAt(g.p, q.x + 1.2, q.z); g.step(1 / 60); assert.ok(sp.done);
});

test('dashing is buffered, cools down and is safe', () => {
  const g = at('3-atlanta', 1);
  g.step(1 / 60, I({ altP: true, mz: 1, yaw: Math.PI })); assert.ok(has(g, 'dash')); assert.ok(g.mercy > 0);
  g.events.length = 0; g.step(1 / 60, I({ altP: true })); assert.ok(has(g, 'deny') && !has(g, 'dash'));
  run(g, T.dashCooldownS - 0.15); g.events.length = 0;
  g.step(1 / 60, I({ altP: true })); run(g, 0.2); assert.ok(has(g, 'dash'), 'buffered');
});

test('some places exist only in another slice', () => {
  const g = at('11-hyper', 1), sp = g.spots.find(s => s.slice !== g.st.slice), q = g.spotPos(sp);
  g.placeAt(g.p, q.x + 1, q.z); g.step(1 / 60, I({ actP: true }));
  assert.ok(!sp.done && g.events.some(e => e.type === 'nudge' && e.slice));
  while (g.st.slice !== sp.slice) g.step(1 / 60, I({ altP: true }));
  g.step(1 / 60, I({ actP: true })); assert.ok(sp.done);
});

test('rushing hurries time along only while held', () => {
  const g = at('8-garden', 1), sp = g.target, q = g.spotPos(sp);
  g.placeAt(g.p, q.x + 1, q.z); run(g, 0.5); assert.equal(sp.t, 0);
  run(g, 1, I({ sprint: true })); assert.ok(sp.frac > 0 && has(g, 'rush'));
  run(g, sp.rush + 0.1, I({ sprint: true })); assert.ok(sp.done);
});

test('lightning warns before it strikes and can be dodged', () => {
  const g = at('5-storm', 1);
  run(g, T.stormGraceS - 0.2); assert.ok(!has(g, 'warn'));
  run(g, 0.3); assert.ok(has(g, 'warn') && !has(g, 'strike'));
  run(g, T.stormWarnS); assert.ok(has(g, 'strike') && has(g, 'hurt'));
  const h = at('5-storm', 1); run(h, T.stormGraceS + T.stormWarnS - 0.1); h.step(1 / 60, I({ altP: true })); run(h, 0.15); assert.ok(has(h, 'strike') && !has(h, 'hurt'));
});

test('flight: rings forgive, hits cost, barriers yield to a shift', () => {
  const g = at('1-seed', 1), G = g.game, q = G.gates[0];
  G.d = q.d - 0.1; G.x = q.ox + q.r * 1.2; G.y = q.oy; g.step(1 / 60); assert.ok(has(g, 'gate'), 'generous ring');
  const o = G.obs[0]; assert.ok(o.d > G.gates[1].d, 'grace before the first obstacle');
  G.d = o.d - 0.1; G.x = o.ox; G.y = o.oy; g.step(1 / 60);
  assert.ok(has(g, 'hurt')); assert.equal(G.lives, G.maxLives - 1); assert.ok(g.stopT > 0);
  g.step(1 / 60, I({ altP: true })); run(g, 0.2); assert.ok(has(g, 'dash'), 'a press during hit stop is kept');
  G.lives = 1; G.mercy = 0; G.dash = 0; G.hurt(G.obs[1]); g.step(1 / 60); run(g, 0.2);
  assert.equal(g.phase, 'lost'); assert.equal(G.why, CHALLENGES.seed.hit);
  g.retry(); assert.ok(g.game.lenient > G.lenient && g.game.lives > G.maxLives);

  const m = at('9-macro', 1), M = m.game, w = M.obs[0];
  M.d = w.d - 0.1; M.slice = w.slice; m.step(1 / 60, I({ altP: true })); assert.ok(has(m, 'shift') && !has(m, 'hurt'));
});

test('pushes are announced', () => {
  const g = at('2-art', 1); run(g, T.pushEveryS - T.pushWarnS / 2);
  assert.ok(has(g, 'warn') && !has(g, 'shove') && g.game.warn()); run(g, T.pushWarnS); assert.ok(has(g, 'shove'));
});

test('tuning locks in on the resonance and reveals it in time', () => {
  const g = at('9-plain', 1), G = g.game;
  g.step(1 / 60, I({ actP: true })); assert.ok(has(g, 'deny'));
  assert.ok(!G.reveal); run(g, T.tuneRevealS + 0.1); assert.ok(G.reveal);
  G.x = G.tx; G.y = G.ty; run(g, 2); assert.ok(!G.solved, 'wrong plane');
  g.step(1 / 60, I({ altP: true })); run(g, T.tuneLockS, I({ act: true })); assert.ok(G.solved && has(g, 'locked'));
  run(g, G.rest + 0.1); assert.equal(G.k, 1);
  run(g, 1, I({ px: 0.5, py: -0.5 })); assert.ok(Math.hypot(G.x - 0.5, G.y + 0.5) < 0.01);
});

test('orbits hold in three dimensions and fail in five', () => {
  const b = { x: 1, y: 0, vx: 0, vy: 1 }; for (let i = 0; i < 600; i++) integrate(b, 2, 1 / 60);
  assert.ok(Math.abs(Math.hypot(b.x, b.y) - 1) < 0.01); assert.equal(gravity(2, 4), 1 / 16);
  const g = at('15-hall', 3), G = g.game; run(g, 0.5); g.step(1 / 60, I({ actP: true })); assert.ok(G.flying);
  run(g, 7); assert.ok(has(g, 'crash'));
  const h = at('16-approach', 1); run(h, 60); assert.equal(h.phase, 'lost');
});

test('every web of minds can be crossed', () => {
  for (let i = 0; i < 60; i++) {
    const W = makeWeb(rng(i + 1), 4 + (i % 4), 3 + (i % 2), { marks: 1 + (i % 3), shift: i % 2 });
    const p = route(W, 0, W.marks); assert.equal(p.at(-1), W.goal); for (const m of W.marks) assert.ok(p.includes(m));
  }
  const g = at('3-tree', 1), G = g.game, n = route(G.W, 0, G.left)[0];
  g.step(1 / 60, I({ tile: n })); assert.equal(G.at, n);
  g.step(1 / 60, I({ undoP: true })); assert.equal(G.at, 0); assert.equal(G.used, 0);
  g.step(1 / 60, I({ tile: G.W.goal })); assert.ok(has(g, 'deny'));
  g.step(1 / 60, I({ helpP: true })); assert.equal(G.hint, n);
  const f = at('13-insight', 0); run(f, T.bridgeFadeS + 0.2); assert.ok(has(f, 'miss'));
});

test('exactly one tile fits each gap', () => {
  const g = at('11-heart', 1), G = g.game;
  while (!G.over) {
    if (!G.solved) {
      assert.equal(G.opts.filter(o => fits(o, G.needs)).length, 1);
      const bad = G.opts.findIndex(o => !fits(o, G.needs));
      if (G.k === 0 && G.holes === G.total) { g.step(1 / 60, I({ pick: bad })); assert.ok(has(g, 'wrong')); run(g, T.tileWrongS + 0.05); }
      g.step(1 / 60, I({ pick: G.opts.findIndex(o => fits(o, G.needs)) }));
    } else g.step(1 / 60);
  }
  assert.equal(G.over, 'won');
});

test('the Long Pursuit can be flown alone with companions', () => {
  const g = new Game(RUN), b = new Bot(g); let end = null;
  for (let i = 0; i < 400 * 60 && !end; i++) { g.step(1 / 60, b.think(1 / 60)); end = g.events.find(e => e.type === 'runEnd'); g.events.length = 0; }
  assert.ok(end && !end.live && end.held >= 4 && end.score > 0 && end.score <= N.maxRun, JSON.stringify(end));
  g.game.again(); g.step(1 / 60); assert.equal(g.game.R.lv, 1); assert.equal(g.game.R.ph, PH.gather);
});

test('momentum helps and every verb has a sound', () => {
  const g = at('16-approach', 1); g.game.grip = 0.3; g.encourage(); assert.ok(g.game.grip > 0.5 && g.courage === T.courageS);
  const audio = readFileSync(game('js/audio.js'), 'utf8');
  for (const type of ['go', 'steady', 'shove', 'shift', 'in', 'out', 'warn', 'miss', 'right', 'locked', 'wrong', 'gate', 'pick', 'hop', 'launch', 'crash', 'hurt', 'dash', 'lost', 'courage', 'held', 'through', 'slipped', 'strike']) {
    const c = cuesFor(g, { type, streak: 1, node: 1, slice: 1 }); assert.ok(c.length, type); for (const [n] of c) assert.ok(audio.includes(`case '${n}'`), n);
  }
  assert.ok(Object.keys(FEEL).length && Object.keys(DIFFICULTY).length === 3);
});

test('play resumes from a bookmark anywhere in the story', () => {
  assert.ok(!started(blank())); assert.ok(started(bookmark(blank(), 5))); assert.ok(started(bookmark(blank(), 0)));
  for (const s of ALL) {
    const g = make(s.key, { quick: 4 }), b = new Bot(g, { talkS: 0.05 }), marks = new Map();
    while (!g.done) {
      g.step(1 / 60, b.think(1 / 60)); g.events.length = 0;
      if (g.done) break;
      const m = g.bookmark, k = `${m.step}:${m.spots}:${m.line > 3}`;
      if (!marks.has(k) && (!g.talk || g.line)) marks.set(k, { m, line: g.line, tags: { ...g.st.tags } });
    }
    for (const { m, line, tags } of marks.values()) {
      assert.ok(validSave(bookmark(blank(), s.i, m)));
      const r = make(s.key, { quick: 4 }); r.resume(m);
      assert.equal(r.si, m.step, `${s.key} resumes at step ${m.step}`);
      assert.equal(r.bookmark.spots, m.spots);
      if (m.line && line) assert.equal(r.line, line, `${s.key} resumes on the same line`);
      assert.deepEqual(r.st.tags, tags);
      assert.ok(r.events.length || (r.talk && !r.line));
      assert.ok(Number.isFinite(r.p.x) && Number.isFinite(r.p.z));
    }
    const last = [...marks.values()].pop();
    if (last) { const r = make(s.key, { quick: 4 }); r.resume(last.m); assert.ok(play(r).done, `${s.key} finishes after resuming`); }
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { compileAll, lines, SPEAKERS } from './story/compile.mjs';
import { CHAPTERS, SCENES, sceneById, loadScene, linesOf, blank, validSave, record, isDone, countDone, resumeAt, chapterDone, bookmark, started } from '../../games/wrinkle-in-time/js/campaign.js';
import { Game, NO_INPUT, modelsIn } from '../../games/wrinkle-in-time/js/sim.js';
import { ENGINES, makeFold, trace } from '../../games/wrinkle-in-time/js/engines.js';
import { Bot } from '../../games/wrinkle-in-time/js/bot.js';
import { T, FEEL, DIFFICULTY } from '../../games/wrinkle-in-time/js/tuning.js';
import { CAPTION, GIFTS, subtitle } from '../../games/wrinkle-in-time/js/cast.js';
import { TRACKS } from '../../games/wrinkle-in-time/js/tracks.js';
import { LOOKS } from '../../games/wrinkle-in-time/js/looks.js';
import { buildLayout } from '../../games/wrinkle-in-time/js/places.js';
import { decode } from '../../games/wrinkle-in-time/js/pack.js';
import { AnimLib, Pose, TI } from '../../games/wrinkle-in-time/js/anim.js';
import { qrot, add, madd } from '../../games/wrinkle-in-time/js/math.js';
import { rng } from '../../games/wrinkle-in-time/js/util.js';
import { cuesFor } from '../../games/wrinkle-in-time/js/audio.js';

const game = f => new URL(`../../games/wrinkle-in-time/${f}`, import.meta.url);
const asset = f => game(`assets/${f}`);
const ALL = await Promise.all(SCENES.map(s => loadScene(s.i)));
const layouts = {};
const make = (id, o = {}) => { const s = ALL[sceneById(id).i]; return new Game(s, { layout: layouts[s.set + s.look] ||= buildLayout(s.set, s.look), ...o }); };
const I = o => ({ ...NO_INPUT, ...o });
const run = (g, sec, inp = NO_INPUT, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.step(1 / hz, typeof inp === 'function' ? inp(g) : inp); };
function play(g, limit = 600, o = {}) { const b = new Bot(g, { talkS: 0.05, ...o }); for (let i = 0; i < limit * 60 && !g.done; i++) { g.step(1 / 60, b.think(1 / 60)); g.events.length = 0; } g.bot = b; return g; }
function until(g, f) { const b = new Bot(g, { talkS: 0.05 }); for (let i = 0; i < 60000 && !f(g) && !g.done; i++) g.step(1 / 60, b.think(1 / 60)); assert.ok(f(g), 'reached'); g.events.length = 0; return g; }
const at = (id, kind, o) => until(make(id, o), g => g.game && g.phase === 'play' && (!kind || g.def.id === kind || g.game.kind === kind));
const walk = (body, f) => { for (const b of body) { if (b.opts) b.opts.forEach(o => walk(o.body, f)); else f(b); } };
const commands = s => { const out = []; for (const st of s.steps) { if (st.body) walk(st.body, b => b.c && out.push(b)); for (const sp of st.spots || []) walk(sp.body, b => b.c && out.push(b)); } return out; };

test('compiled chapters match their sources', () => {
  for (const ch of compileAll()) assert.ok(readFileSync(game(`story/ch${ch.n}.js`), 'utf8').includes(JSON.stringify(ch)), `chapter ${ch.n} is stale: run node tests/wrinkle-in-time/story/compile.mjs`);
});

test('every page of the book has a place in the game', () => {
  const pages = new Set();
  for (const ch of compileAll()) {
    for (const l of lines(ch)) for (let p = l.p; p <= (l.q || l.p); p++) pages.add(p);
    for (const s of ch.scenes) for (const st of s.steps) if (st.pages) for (let p = st.pages[0]; p <= (st.pages[1] || st.pages[0]); p++) pages.add(p);
  }
  for (let p = 1; p <= 198; p++) assert.ok(pages.has(p), `page ${p} is missing`);
  assert.equal(Math.max(...pages), 198);
  assert.equal(CHAPTERS.length, 12);
});

test('every line is directed and voiced', () => {
  const cast = JSON.parse(readFileSync(new URL('./voice/cast.json', import.meta.url)));
  const alias = { think: 'meg', taken: 'cw', it: 'red' };
  for (const ch of compileAll()) {
    const index = JSON.parse(readFileSync(asset(`voice/ch${ch.n}.json`), 'utf8')), size = statSync(asset(`voice/ch${ch.n}.bin`)).size;
    for (const l of lines(ch)) {
      assert.ok(l.dir.note, `no direction for: ${l.t}`);
      assert.ok(cast[alias[l.w] || l.w], `no voice for ${l.w}`);
      assert.ok(!/[{}[\]<>]/.test(l.t), l.t);
      const e = index[l.v]; assert.ok(e, `no recording for: ${l.t}`);
      const [off, len, dur, env] = e;
      assert.ok(off >= 0 && len > 500 && off + len <= size);
      assert.ok(dur > 0.3 && dur < 30 && Math.abs(env.length - dur * 25) < 3, `${l.t}: ${dur}s`);
    }
  }
});

test('scenes are well formed and their assets exist', () => {
  assert.equal(new Set(SCENES.map(s => s.id)).size, SCENES.length); assert.ok(SCENES.length <= 60);
  const kit = new Set();
  for (const f of readdirSync(asset('kit')).filter(f => f.endsWith('.bin'))) { const b = gunzipSync(readFileSync(asset('kit/' + f))); for (const k in decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)).models) kit.add(k); }
  const audio = readFileSync(game('js/audio.js'), 'utf8'), kinds = new Set();
  for (const s of ALL) {
    const g = make(s.id), L = g.L, who = new Set(['meg', ...s.cast.map(c => c.who)]);
    assert.ok(LOOKS[`${s.set}.${s.look}`] || LOOKS[s.set], `${s.id}: look ${s.set}.${s.look}`);
    assert.ok(TRACKS[s.music], `${s.id}: music ${s.music}`);
    const mark = m => assert.ok(L.marks[m] || who.has(m), `${s.id}: no mark ${m}`);
    mark(s.play.at); s.cast.forEach(c => mark(c.at)); (s.lead?.path || []).forEach(mark);
    for (const { c, a } of commands(s)) {
      if (c === 'show') { who.add(a[0]); mark(a[2]); }
      if (['go', 'move', 'put'].includes(c)) { assert.ok(who.has(a[0]), `${s.id}: ${a[0]}`); mark(a[1]); }
      if (['hide', 'pose', 'act'].includes(c)) assert.ok(who.has(a[0]), `${s.id}: ${a[0]}`);
      if (c === 'follow') for (const w of a) assert.ok(who.has(w), `${s.id}: ${w}`);
      if (c === 'music') assert.ok(TRACKS[a[0]], a[0]);
      if (c === 'sfx') { assert.ok(CAPTION[a[0]] && audio.includes(`case '${a[0]}'`), a[0]); }
      if (c === 'gift') assert.ok(GIFTS[a[0]]);
      if (c === 'cam' && a[0] !== 'off') assert.ok(L.cams[a[0]], a[0]);
      if (c === 'look') assert.ok(LOOKS[`${s.set}.${a[0]}`] || LOOKS[s.set]);
      if (c === 'fx' && ['shimmer', 'vanish', 'transform'].includes(a[0])) assert.ok(L.marks[a[1]], a[1]);
      if (c === 'fx' && a[0] === 'vision' && a[1] !== 'off') assert.ok(L.cams[a[1]], a[1]);
    }
    for (const st of s.steps) {
      for (const sp of st.spots || []) { mark(sp.at); assert.ok(sp.label); }
      if (st.k === 'game') { assert.ok(ENGINES[st.engine] && st.tip && st.title, st.id); kinds.add(st.engine); if (st.engine === 'quiz') assert.ok(st.asks.length >= 2); for (const [w, m] of Object.entries(st.cfg.stage || {})) { assert.ok(who.has(w) && L.marks[m], `${st.id}: ${w} at ${m}`); } }
    }
    for (const m of [...modelsIn(s), ...L.crowd.map(c => c.model)]) assert.ok(existsSync(asset(`cast/${m}.bin`)) && existsSync(asset(`cast/${m}.webp`)), m);
    for (const it of L.items) if (!it.prim) assert.ok(kit.has(it.m), `${s.set}: no model ${it.m}`);
    for (const l of linesOf(s)) assert.ok(l.w in SPEAKERS);
  }
  assert.equal(kinds.size, 6);
  for (const t in TRACKS) assert.ok(existsSync(asset(`audio/${t}.mp3`)), t);
});

test('the whole book can be played from start to finish', () => {
  let save = blank();
  for (const s of SCENES) {
    const g = play(make(s.id), 600, { secrets: true });
    assert.ok(g.done, `${s.id} not finished in ${g.mode}`);
    assert.ok(!g.bot.rescued, `${s.id}: a place could not be reached on foot`);
    assert.ok(g.score >= T.scoreClear && g.score <= T.maxScore);
    const heard = new Set(g.heard.map(l => l.v));
    for (const st of g.scene.steps) for (const c of st.cues || []) assert.ok(heard.has(c.v), `${s.id}: cue never heard: ${c.t}`);
    save = record(save, s.i, g.score, g.stats); assert.ok(validSave(save));
  }
  assert.equal(countDone(save), SCENES.length); assert.equal(resumeAt(save), SCENES.length - 1);
  assert.equal(chapterDone(save, CHAPTERS[0]), CHAPTERS[0].scenes.length);
});

test('challenges can be won on every difficulty', () => {
  for (const difficulty of ['story', 'hard']) for (const s of ALL) if (s.steps.some(st => st.k === 'game')) assert.ok(play(make(s.id, { difficulty, quick: 4 })).done, `${s.id} on ${difficulty}`);
});

test('saves are validated', () => {
  assert.ok(validSave(blank())); assert.ok(isDone(record(blank(), 31, 10), 31));
  for (const d of [null, [], {}, { ...blank(), at: 64 }, { ...blank(), best: -1 }, { ...blank(), done: [0] }, { ...blank(), x: 1 }, { ...blank(), total: 1.5 }]) assert.ok(!validSave(d));
  assert.equal(record(blank(), 0, 1e9).best, T.maxScore);
});

test('dialogue waits for the voice, advances, branches and skips', () => {
  const g = make('attic', { voiceLen: () => 3 });
  const first = g.line; assert.equal(g.talk.dur, 3);
  run(g, 3 + T.lineGapS - 0.1); assert.equal(g.line, first);
  run(g, 0.2); assert.notEqual(g.line, first);
  g.auto = false; const held = g.line; run(g, 10); assert.equal(g.line, held);
  g.advance(); assert.notEqual(g.line, held);
  g.skipTalk(); assert.equal(g.mode, 'walk');
  const k = until(make('kitchen', { auto: false }), g => g.talk?.ask);
  run(k, 5); assert.ok(k.talk.ask); k.choose(9); assert.ok(k.talk.ask);
  const want = k.talk.ask.opts[1].body[0]; k.choose(1); assert.equal(k.line, want);
  assert.notEqual(subtitle({ w: 'which', t: 'Listen children, there is much' }), 'Listen children, there is much');
});

test('movement answers quickly at any frame rate', () => {
  const dist = [];
  for (const hz of [30, 60, 144]) {
    const g = until(make('woods'), g => g.mode === 'walk'); const x = g.p.x, z = g.p.z;
    run(g, T.accelS + 0.05, I({ mz: 1, yaw: g.p.yaw }), hz); assert.ok(g.p.speed > T.runMps * 0.9, `speed at ${hz}`);
    run(g, 0.5, I({ mz: 1, yaw: g.p.yaw }), hz); run(g, T.stopS + 0.1, NO_INPUT, hz); assert.ok(g.p.speed < 0.05);
    dist.push(Math.hypot(g.p.x - x, g.p.z - z));
  }
  assert.ok(Math.max(...dist) - Math.min(...dist) < 0.3, dist.join());
});

test('an early press is remembered briefly and a stray one is refused', () => {
  const g = until(make('uriel'), g => g.mode === 'walk');
  g.step(1 / 60, I({ actP: true })); assert.ok(g.buf > 0);
  run(g, T.bufferMs / 1000 + 0.05); assert.ok(g.events.some(e => e.type === 'deny'));
  const sp = g.target, q = g.spotPos(sp);
  g.step(1 / 60, I({ actP: true })); g.placeAt(g.p, q.x, q.z); g.step(1 / 60);
  assert.ok(sp.done, 'buffered press lands');
});

test('holding steady: forgiveness, loss, gentler retries', () => {
  const g = at('kitchen', 'hold'), G = g.game;
  run(g, 2); assert.equal(G.progress, 0, 'waits for the player');
  run(g, 0.1, I({ act: true })); assert.ok(G.started);
  run(g, 1, I({ act: true })); run(g, 0.2, I({ act: true }));
  G.grip = 1; G.outT = 0; G.v = 1; G.c = 0.3; run(g, T.holdMercyS * 0.8, I({ act: true })); assert.equal(G.grip, 1);
  run(g, 20, I({ act: true })); assert.equal(g.phase, 'lost'); assert.ok(G.why);
  const z = G.zone; g.retry(); assert.ok(g.game.zone > z); assert.equal(g.fails, 1);
  g.skipGame(); assert.ok(!g.game);
});

test('rhythm windows, grace and losing', () => {
  const g = at('hill', 'bounce'), G = g.game, n = G.notes[0];
  G.t = n.t - T.hitWindowMs / 1000 + 0.03; G.step(1 / 60, I({ actP: true })); assert.equal(n.st, 1);
  const m = G.notes[1]; G.t = m.t; G.step(1 / 60, I({ actP: true })); assert.ok(g.events.some(e => e.type === 'note' && e.perfect));
  G.t = G.notes[2].t + 0.5; G.step(1 / 60, NO_INPUT); assert.equal(G.notes[2].st, -1); assert.equal(G.misses, 1);
  run(g, 40); assert.equal(g.phase, 'lost');
  const o = at('hall', 'tables'), R = o.game; R.t = R.lead; R.step(1 / 60, I({ actP: true })); assert.equal(R.misses, 1, 'tapping on the enemy beat costs');
  const thaw = at('frozen', 'thaw'); run(thaw, 60); assert.notEqual(thaw.phase, 'lost');
});

test('questions', () => {
  const g = at('lab', 'quiz'), G = g.game;
  G.answer(1); assert.equal(G.lives, G.maxLives - 1); run(g, 0.6); G.answer(1); assert.equal(G.lives, G.maxLives - 1);
  G.answer(0); run(g, T.quizRightS + 0.1); assert.equal(G.k, 1);
  run(g, 60); assert.equal(g.phase, 'lost');
  const s = at('den', 'name'); s.game.answer(1); run(s, 60); assert.equal(s.phase, 'play');
});

test('flight and breath', () => {
  const g = at('flight'), G = g.game;
  run(g, 1, I({ mx: 1, mz: 1 })); assert.ok(G.x > 10 && G.y > 5);
  run(g, 0.5, I({ act: true })); assert.ok(G.speed > G.cruise);
  G.d = G.len * 0.7; run(g, 1); assert.ok(G.thin && G.air < 1); const a = G.air; run(g, 0.5, I({ act: true })); assert.ok(G.air > a);
  run(g, 10); assert.equal(g.phase, 'lost');
});

test('gathering: dash, mercy, hit stop', () => {
  const g = at('vision', 'lights'), G = g.game;
  g.step(1 / 60, I({ actP: true, mx: 1 })); assert.ok(G.dash > 0);
  G.hurt(1, 0, 'x'); assert.equal(G.lives, G.maxLives, 'safe while dashing');
  run(g, 1); G.hurt(1, 0, 'x'); assert.equal(G.lives, G.maxLives - 1); assert.ok(g.stopT > 0);
  G.hurt(1, 0, 'x'); assert.equal(G.lives, G.maxLives - 1, 'mercy');
  for (let i = 0; i < 9; i++) { G.mercy = 0; G.hurt(1, 0, 'x'); } run(g, 0.2); assert.equal(g.phase, 'lost');
});

test('every fold can be solved, undone and helped', () => {
  for (let s = 1; s < 60; s++) for (const n of [3, 4, 5]) {
    const F = makeFold(rng(s * 7 + n), n); assert.ok(!trace(F).done);
    for (const t of F.tiles) if (t.sol !== null) t.rot = t.sol;
    assert.ok(trace(F).done);
  }
  const g = at('lesson', 'fold'), G = g.game, r = G.F.tiles[0].rot;
  g.step(1 / 60, I({ tile: 0 })); assert.equal(G.F.tiles[0].rot, (r + 1) % 4);
  g.step(1 / 60, I({ altP: true })); assert.equal(G.F.tiles[0].rot, r);
  for (let i = 0; i < 20 && !G.solved; i++) g.step(1 / 60, I({ helpP: true })); assert.ok(G.solved);
});

test('courage from others helps', () => {
  const g = at('kitchen', 'hold'), h = g.game.half; g.game.grip = 0.2; g.encourage();
  assert.ok(g.game.half > h && g.game.grip > 0.2 && g.game.boost > 1);
  run(g, T.courageS + 0.1); assert.equal(g.courage, 0);
  assert.ok(DIFFICULTY.story.window > DIFFICULTY.normal.window && FEEL.buffer);
});

test('events make sound', () => {
  const g = at('kitchen', 'hold');
  for (const type of ['go', 'steady', 'shove', 'beat', 'note', 'miss', 'right', 'wrong', 'gate', 'pick', 'hurt', 'dash', 'lost', 'courage']) assert.ok(cuesFor(g, { type, streak: 1 }).length, type);
  assert.deepEqual(cuesFor(make('attic'), { type: 'beat' }), []);
});

test('play resumes from a bookmark anywhere in the story', () => {
  assert.ok(!started(blank())); assert.ok(started(bookmark(blank(), 5)));
  for (const s of ALL) {
    const g = make(s.id), b = new Bot(g, { talkS: 0.05 }), marks = new Map();
    while (!g.done) {
      g.step(1 / 60, b.think(1 / 60)); g.events.length = 0;
      if (g.done) break;
      const m = g.bookmark, k = `${m.step}:${m.spots}:${m.line > 3}`;
      if (!marks.has(k) && (!g.talk || g.line)) marks.set(k, { m, line: g.line, look: g.st.look, music: g.st.music, tags: { ...g.st.tags } });
    }
    for (const { m, line, look, music, tags } of marks.values()) {
      assert.ok(validSave(bookmark(blank(), s.i, m)));
      const r = make(s.id); r.resume(m);
      assert.equal(r.si, m.step, `${s.id} resumes at step ${m.step}`);
      assert.equal(r.bookmark.spots, m.spots);
      if (m.line && line) assert.equal(r.line, line, `${s.id} resumes on the same line`);
      assert.equal(r.st.look, look); assert.equal(r.st.music, music); assert.deepEqual(r.st.tags, tags);
      assert.ok(r.events.length || (r.talk && !r.line));
      assert.ok(Number.isFinite(r.p.x) && Number.isFinite(r.p.z));
    }
    const last = [...marks.values()].pop();
    if (last) { const r = make(s.id, { quick: 4 }); r.resume(last.m); assert.ok(play(r).done, `${s.id} finishes after resuming`); }
  }
});

test('people stand upright with their feet planted', () => {
  const b = gunzipSync(readFileSync(asset('anims.bin'))), lib = new AnimLib(decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))), P = new Pose();
  const dir = (n, v) => qrot(P.world(TI[n]), v);
  const foot = (S, sg) => madd(madd(add(P.root, dir('hips', [0.118 * sg, -0.005, -0.012])), dir('thigh' + S, [0, -1, 0]), 0.46), dir('shin' + S, [0, -1, 0]), 0.46);
  for (const c of ['idle', 'talk', 'fold', 'hold']) {
    lib.sample(c, 0, P); const first = foot('L', 1);
    for (let t = 0; t < lib.clips[c].dur; t += 0.37) {
      lib.sample(c, t, P);
      const l = foot('L', 1), r = foot('R', -1), up = dir('upperChest', [0, 1, 0]), face = dir('upperChest', [0, 0, 1]);
      assert.ok(Math.hypot(l[0] - r[0], l[2] - r[2]) < 0.4, `${c}: feet too far apart`);
      for (const f of [l, r]) assert.ok(Math.abs(f[1] - 0.077) < 0.01, `${c}: foot off the floor`);
      assert.ok(Math.hypot(l[0] - first[0], l[2] - first[2]) < 0.01, `${c}: foot slides`);
      assert.ok(up[1] > 0.98 && Math.abs(face[0]) < 0.2, `${c}: stooped or turned away`);
    }
  }
});

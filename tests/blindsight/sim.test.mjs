import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { compileAll, lines, SPEAKERS, PAGES } from './story/compile.mjs';
import { CHAPTERS, SCENES, sceneById, loadScene, linesOf, blank, validSave, record, isDone, countDone, resumeAt, chapterDone, bookmark, started, LIMITS } from '../../games/blindsight/js/campaign.js';
import { Game, NO_INPUT, modelsIn, FX } from '../../games/blindsight/js/sim.js';
import { ENGINES, GEAR, GLYPHS } from '../../games/blindsight/js/engines.js';
import { glyph, glyphName } from '../../games/blindsight/js/glyphs.js';
import { Bot } from '../../games/blindsight/js/bot.js';
import { T, FEEL, DIFFICULTY } from '../../games/blindsight/js/tuning.js';
import { CAPTION, CREW, crewOf } from '../../games/blindsight/js/cast.js';
import { TRACKS } from '../../games/blindsight/js/tracks.js';
import { LOOKS } from '../../games/blindsight/js/looks.js';
import { buildLayout } from '../../games/blindsight/js/places.js';
import { decode } from '../../games/blindsight/js/pack.js';
import { AnimLib, Pose, TI } from '../../games/blindsight/js/anim.js';
import { qrot, add, madd } from '../../games/blindsight/js/math.js';
import { dist2 } from '../../games/blindsight/js/util.js';
import { cuesFor } from '../../games/blindsight/js/audio.js';

const game = f => new URL(`../../games/blindsight/${f}`, import.meta.url);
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
const span = (set, [a, b = a]) => { for (let p = a; p <= b; p++) set.add(p); };

test('compiled chapters match their sources', () => {
  for (const ch of compileAll()) assert.ok(readFileSync(game(`story/ch${ch.n}.js`), 'utf8').includes(JSON.stringify(ch)), `chapter ${ch.n} is stale: run node tests/blindsight/story/compile.mjs`);
});

test('every page of the book has a place in the game', () => {
  const pages = new Set();
  for (const ch of compileAll()) {
    for (const l of lines(ch)) span(pages, [l.p, l.q || l.p]);
    for (const s of ch.scenes) { for (const f of s.files) span(pages, f.p); for (const st of s.steps) if (st.pages) span(pages, st.pages); }
  }
  for (const [a, b] of PAGES) for (let p = a; p <= b; p++) assert.ok(pages.has(p), `page ${p} is missing`);
  assert.equal(CHAPTERS.length, 14);
});

test('every line is directed and voiced', () => {
  const cast = JSON.parse(readFileSync(new URL('./voice/cast.json', import.meta.url)));
  const alias = Object.fromEntries([.../^VOICE = (.*)$/m.exec(readFileSync(new URL('./voice/direct.py', import.meta.url), 'utf8'))[1].matchAll(/'(\w+)': '(\w+)'/g)].map(m => [m[1], m[2]]));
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
  assert.equal(new Set(SCENES.map(s => s.id)).size, SCENES.length); assert.ok(SCENES.length <= LIMITS.at + 1);
  const kit = new Set();
  for (const f of readdirSync(asset('kit'))) { const b = gunzipSync(readFileSync(asset('kit/' + f))); for (const k in decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)).models) kit.add(k); }
  const audio = readFileSync(game('js/audio.js'), 'utf8'), holo = readFileSync(game('js/gfx/holo.js'), 'utf8'), kinds = new Set(), ids = new Set();
  const known = new Set(['go', 'move', 'follow', 'put', 'show', 'hide', 'pose', 'act', 'wait', 'sfx', 'music', 'holo', 'tag', 'crew', 'view', 'fade', 'finale', 'fx']);
  for (const s of ALL) {
    const g = make(s.id), L = g.L, who = new Set(['siri', ...s.cast.map(c => c.who)]);
    assert.ok(LOOKS[`${s.set}.${s.look}`] || LOOKS[s.set], `${s.id}: look ${s.set}.${s.look}`);
    assert.ok(TRACKS[s.music], `${s.id}: music ${s.music}`);
    assert.ok(audio.includes(` ${L.amb}: [`), `${s.id}: ambience ${L.amb}`);
    assert.ok(s.steps.length <= LIMITS.step);
    const mark = m => assert.ok(L.marks[m] || who.has(m), `${s.id}: no mark ${m}`);
    const proj = h => assert.ok(L.holo && holo.includes(`case '${h}'`), `${s.id}: holo ${h}`);
    if (s.opt.holo) proj(s.opt.holo);
    mark(s.play); s.cast.forEach(c => mark(c.at));
    for (const { c, a } of commands(s)) {
      assert.ok(known.has(c), `${s.id}: unknown command ${c}`);
      if (c === 'show') { who.add(a[0]); mark(a[2]); }
      if (['go', 'move', 'put'].includes(c)) { assert.ok(who.has(a[0]), `${s.id}: ${a[0]}`); mark(a[1]); }
      if (['hide', 'pose', 'act'].includes(c)) assert.ok(who.has(a[0]), `${s.id}: ${a[0]}`);
      if (c === 'follow') for (const w of a) assert.ok(who.has(w), `${s.id}: ${w}`);
      if (c === 'music') assert.ok(TRACKS[a[0]], a[0]);
      if (c === 'sfx') { assert.ok(CAPTION[a[0]] && audio.includes(`case '${cuesFor(g, { type: 'sfx', n: a[0] })[0][0]}'`), a[0]); }
      if (c === 'fx') assert.ok(a[0] in FX, a[0]);
      if (c === 'view' && a[0] !== 'off') assert.ok(L.views[a[0]], a[0]);
      if (c === 'tag') assert.ok(a[0] in g.st.tags, a[0]);
      if (c === 'crew') assert.ok(CREW[a[0]], a[0]);
      if (c === 'holo' && a[0] !== 'off') proj(a[0]);
    }
    for (const f of s.files) assert.ok(f.title && f.text.length > 20);
    for (const st of s.steps) {
      assert.ok((st.spots?.length || 0) <= 10 && (st.body?.length || 0) <= LIMITS.line);
      for (const sp of st.spots || []) { mark(sp.at); assert.ok(sp.label); }
      for (const b of st.body || []) for (const o of b.opts || []) for (const k in o.fx || {}) assert.ok(CREW[k], k);
      if (st.k !== 'game') continue;
      assert.ok(ENGINES[st.engine] && st.title && !ids.has(st.id), st.id); kinds.add(st.engine); ids.add(st.id);
      if (st.engine === 'read' || st.engine === 'synth') { assert.ok(st.asks.length >= 1 && st.words.length >= 2, st.id); for (const q of st.asks) assert.ok(q.q && q.a.length >= 2 && new Set(q.a).size === q.a.length); }
      if (st.engine === 'read') { assert.ok(st.words.length >= st.cfg.tells, st.id); for (const w of st.cfg.who) assert.ok(who.has(w) || L.views[w] || L.holo, `${st.id}: ${w}`); }
      if (st.engine === 'fly') assert.equal(L.flight?.course, st.cfg.course, st.id);
      if (st.engine === 'dive') {
        const D = st.cfg.mode === 'drone' ? buildLayout('rorschach', 'a') : L; assert.ok(D.net && D.shelters.length);
        for (const c of st.cfg.crew || []) assert.ok(who.has(c) && crewOf(c), c);
        for (const [k, m, label] of st.cfg.tasks) { assert.ok(label); if (k === 'calm') assert.ok(who.has(m) && crewOf(m), m); else assert.ok(D.marks[m], `${st.id}: ${m}`); }
      }
    }
    for (const m of [...modelsIn(s), ...L.crowd.map(c => c.model)]) assert.ok(existsSync(asset(`cast/${m}.bin`)) && existsSync(asset(`cast/${m}.webp`)), m);
    for (const it of L.items) if (!it.prim) assert.ok(kit.has(it.m), `${s.set}: no model ${it.m}`);
    for (const l of linesOf(s)) assert.ok(l.w in SPEAKERS);
  }
  assert.equal(kinds.size, Object.keys(ENGINES).length);
  for (const t in TRACKS) assert.ok(existsSync(asset(`audio/${t}.mp3`)), t);
});

test('the whole book can be played from start to finish', () => {
  let save = blank(), swayed = false;
  for (const s of SCENES) {
    const g = play(make(s.id, { crew: save }), 600, { secrets: true });
    assert.ok(g.done, `${s.id} not finished in ${g.mode}`);
    assert.ok(!g.bot.rescued, `${s.id}: a place could not be reached on foot`);
    assert.ok(g.score >= T.scoreClear && g.score <= T.maxScore);
    const heard = new Set(g.heard.map(l => l.v));
    for (const st of g.scene.steps) for (const c of st.cues || []) assert.ok(heard.has(c.v), `${s.id}: cue never heard: ${c.t}`);
    save = record(save, s.i, g.score, g.stats, g.crew); assert.ok(validSave(save));
    if (save.bates !== T.crewStart) swayed = true;
  }
  assert.ok(swayed && save.gear > 0, 'crew and gear carry through the story');
  assert.equal(countDone(save), SCENES.length); assert.equal(resumeAt(save), SCENES.length - 1);
  assert.equal(chapterDone(save, CHAPTERS[0]), CHAPTERS[0].scenes.length);
});

test('challenges can be won on every difficulty', () => {
  for (const difficulty of ['story', 'hard']) for (const s of ALL) if (s.steps.some(st => st.k === 'game')) assert.ok(play(make(s.id, { difficulty, quick: 4 })).done, `${s.id} on ${difficulty}`);
});

test('saves are validated', () => {
  assert.ok(validSave(blank())); assert.ok(isDone(record(blank(), 65, 10), 65));
  for (const d of [null, [], {}, { ...blank(), at: 90 }, { ...blank(), best: -1 }, { ...blank(), done: [0] }, { ...blank(), x: 1 }, { ...blank(), total: 1.5 }, { ...blank(), gang: 101 }]) assert.ok(!validSave(d));
  assert.equal(record(blank(), 0, 1e9).best, T.maxScore);
  const d = record(blank(), 3, 10, {}, { bio: 140, gang: 33.7, bates: 50, gear: 5 });
  assert.deepEqual([d.bio, d.gang, d.bates, d.gear], [100, 33, 50, 5]); assert.equal(record(d, 4, 10).gear, 5);
});

test('dialogue waits for the voice, advances, branches and skips', () => {
  const g = make('yard', { voiceLen: () => 3 });
  const first = g.line; assert.equal(g.talk.dur, 3);
  run(g, 3 + T.lineGapS - 0.1); assert.equal(g.line, first);
  run(g, 0.2); assert.notEqual(g.line, first);
  g.auto = false; const held = g.line; run(g, 10); assert.equal(g.line, held);
  g.advance(); assert.notEqual(g.line, held);
  g.skipTalk(); assert.equal(g.mode, 'walk');
  const k = until(make('briefing', { auto: false }), g => g.talk?.ask);
  run(k, 5); assert.ok(k.talk.ask); k.choose(9); assert.ok(k.talk.ask);
  const o = k.talk.ask.opts[0], before = { ...k.crew }; k.choose(0); assert.equal(k.line, o.body[0]);
  for (const [c, d] of Object.entries(o.fx)) assert.equal(k.crew[c], before[c] + d);
  k.sway('bio', -500); assert.equal(k.crew.bio, T.crewMin);
});

test('movement answers quickly at any frame rate', () => {
  const dist = [];
  for (const hz of [30, 60, 144]) {
    const g = until(make('yard'), g => g.mode === 'walk'); const x = g.p.x, z = g.p.z, q = g.spotPos(g.target), yaw = Math.atan2(q.x - x, q.z - z);
    run(g, T.accelS + 0.05, I({ mz: 1, yaw }), hz); assert.ok(g.p.speed > T.runMps * g.L.speed * 0.9, `speed at ${hz}`);
    run(g, 0.5, I({ mz: 1, yaw }), hz); run(g, T.stopS + 0.1, NO_INPUT, hz); assert.ok(g.p.speed < 0.05);
    dist.push(Math.hypot(g.p.x - x, g.p.z - z));
  }
  assert.ok(Math.max(...dist) - Math.min(...dist) < 0.3, dist.join());
});

test('an early press is remembered briefly and a stray one is refused', () => {
  const g = until(make('crypt'), g => g.mode === 'walk');
  const sp = g.target, q = g.spotPos(sp);
  const far = Object.values(g.L.marks).find(m => g.spots.every(s => dist2(g.spotPos(s), m) > 6)); g.placeAt(g.p, far.x, far.z);
  g.step(1 / 60, I({ actP: true })); assert.ok(g.buf > 0);
  run(g, T.bufferMs / 1000 + 0.05); assert.ok(g.events.some(e => e.type === 'deny'));
  g.step(1 / 60, I({ actP: true })); g.clearInput(); assert.equal(g.buf, 0, 'pausing forgets it');
  g.step(1 / 60, I({ actP: true })); g.placeAt(g.p, q.x + 0.6, q.z); g.step(1 / 60);
  assert.ok(sp.done, 'buffered press lands');
});

test('holding steady: forgiveness, loss, gentler retries', () => {
  const g = at('yard', 'hold'), G = g.game;
  run(g, 2); assert.equal(G.progress, 0, 'waits for the player');
  run(g, 0.1, I({ act: true })); assert.ok(G.started);
  run(g, 1, I({ act: true })); run(g, 0.2, I({ act: true }));
  G.grip = 1; G.outT = 0; G.v = 1; G.c = 0.3; run(g, T.holdMercyS * 0.8, I({ act: true })); assert.equal(G.grip, 1);
  run(g, 20, I({ act: true })); assert.equal(g.phase, 'lost'); assert.ok(G.why);
  const z = G.zone; g.retry(); assert.ok(g.game.zone > z); assert.equal(g.fails, 1);
  g.skipGame(); assert.ok(!g.game);
});

test('reading topology: catch tells, ignore noise, conclude', () => {
  const g = at('yard', 'read'), G = g.game;
  run(g, 0.7); assert.ok(!G.tell);
  g.step(1 / 60, I({ actP: true })); run(g, 0.15); assert.equal(G.got, 1, 'an early press is kept');
  run(g, 4); assert.ok(G.misses >= 1, 'a missed tell slips past'); assert.equal(g.phase, 'play');
  until(g, () => G.q);
  assert.equal(g.ctl, 'choose'); assert.equal(G.q.notes.length, 3);
  G.answer(1); assert.equal(G.lives, G.maxLives - 1); run(g, 0.6); G.answer(1); assert.equal(G.lives, G.maxLives - 1);
  G.answer(0); run(g, T.quizRightS + 0.1); assert.equal(g.phase, 'outro');
  const h = at('tour', 'read'), H = h.game; H.spawn(); H.tell.decoy = true;
  h.step(1 / 60, I({ actP: true })); assert.equal(H.got, 0); assert.equal(H.misses, 1);
});

test('synthesis weighs every piece of evidence first', () => {
  const g = at('briefing', 'synth'), G = g.game;
  for (let i = 0; i < 3; i++) { assert.ok(G.q.weigh); g.step(1 / 60, I({ pick: G.q.opts[0].i })); run(g, T.weighS + 0.05); }
  assert.equal(G.q.notes.length, 3); assert.ok(!G.q.weigh);
  for (let i = 0; i < 6 && g.phase === 'play'; i++) { G.answer(1); run(g, 0.6); G.answer(2); run(g, 0.6); G.answer(0); run(g, 1.3); }
  assert.equal(g.phase, 'lost');
});

test('signals are found by strength and locked', () => {
  const g = at('comet', 'tune'), G = g.game, s = G.tg;
  g.step(1 / 60, I({ aim: [-s.x, -s.y] })); const weak = G.sig;
  g.step(1 / 60, I({ aim: [s.x * 0.8 + 0.1, s.y * 0.8] })); assert.ok(G.sig > weak);
  run(g, 0.5, I({ aim: [s.x, s.y] })); const slow = G.lock; assert.ok(slow > 0);
  run(g, 0.3, I({ aim: [s.x, s.y], act: true })); assert.ok(G.lock - slow > slow * 0.9, 'holding locks faster');
  run(g, 1, I({ aim: [s.x, s.y], act: true })); assert.equal(G.got, 1);
  run(g, T.tuneGuideS + 2); assert.ok(G.guide > 0, 'a late hint');
  run(g, 0.3, I({ mx: 1 })); assert.ok(G.avx > 0);
});

test('blindsight rewards reaching for the unseen', () => {
  const g = at('first', 'catch'), G = g.game;
  g.step(1 / 60, I({ actP: true })); assert.equal(G.tries, 0, 'nothing to reach for yet');
  run(g, T.blindWaitS + 0.1, I({ aim: [G.tg.x, G.tg.y] })); assert.ok(G.pull > 0.9);
  g.step(1 / 60, I({ aim: [G.tg.x, G.tg.y], actP: true })); assert.equal(G.got, 1);
  run(g, T.blindWaitS + 0.1); g.step(1 / 60, I({ aim: [-G.tg.x || 0.9, -G.tg.y], actP: true })); assert.equal(G.lives, G.maxLives - 1);
  const s = at('night', 'saccade'), S = s.game; assert.ok(S.seen);
  run(s, 0.7); s.step(1 / 60, I({ mx: 1 })); assert.ok(S.moved && !S.seen, 'it moves while the eyes move');
  const w = at('lesson', 'will'), W = w.game; run(w, 40); assert.equal(W.over, 'won');
});

test('gunnery: hits, cooldown, buffer and breaches', () => {
  const g = at('guns2', 'guard'), G = g.game; G.spawn(); G.spawn(); G.spawnT = 99;
  const f = G.foes[0]; g.step(1 / 60, I({ aim: [f.x, f.y], actP: true })); assert.equal(G.got, 1); assert.ok(g.stopT > 0);
  const h = G.foes[0]; run(g, T.guardCooldownS - 0.1, I({ aim: [h.x, h.y] }));
  g.step(1 / 60, I({ aim: [h.x, h.y], actP: true })); run(g, 0.2, () => I({ aim: [h.x, h.y] })); assert.equal(G.got, 2, 'a buffered shot fires');
  G.spawn(); G.foes[0].t = G.foes[0].life; run(g, 0.1); assert.equal(G.lives, G.maxLives - 1);
  const c = at('guns', 'guard'); run(c, 20); assert.equal(c.phase, 'play', 'calibration cannot be lost');
});

test('patterns: every symbol is drawn and every round has one answer', () => {
  for (const [set, n] of [['glyph', GLYPHS], ['kluver', 6], ['shape', 8], ['cube', 2]]) {
    const seen = new Set(); for (let i = 0; i < n; i++) { seen.add(glyph([set, i])); assert.ok(glyphName([set, i])); } assert.equal(seen.size, n);
  }
  for (const s of ALL) for (const st of s.steps) if (st.engine === 'room') {
    const g = at(s.id, st.id), G = g.game;
    for (let i = 0; i < 12; i++) { const q = G.q; assert.equal(q.opts.filter(o => o.i === 0).length, 1); assert.equal(new Set(q.opts.map(o => JSON.stringify(o.g || o.t))).size, q.opts.length, st.id); if (q.show) assert.ok(glyph(q.show)); G.got = i % G.n; G.next(); }
  }
  const g = at('rosetta', 'rosetta'), G = g.game; run(g, G.limit + 0.1); assert.equal(G.lives, G.maxLives - 1); assert.equal(G.rival, 1);
  const f = at('golem', 'goodbye'); run(f, 10, I({ pick: 1 })); assert.notEqual(f.phase, 'lost');
});

test('preparation steadies the crew and fits gear', () => {
  const g = at('orders', 'prep1'), G = g.game, was = g.crew.bates;
  g.step(1 / 60, I({ pick: 2 })); g.step(1 / 60, I({ pick: 3 })); assert.ok(!G.q.opts.some(o => o.i === 3)); g.step(1 / 60, I({ pick: 4 }));
  run(g, T.outroS + 0.2); assert.equal(g.crew.bates, was + T.crewPrep); assert.equal(g.crew.gear, GEAR[0][0] | GEAR[1][0]);
  const a = at('first', 'dive').game, b = at('first', 'dive', { crew: { bates: 100, gear: 15 } }).game;
  assert.ok(b.doseK < a.doseK && b.stamS > a.stamS && b.nerveK < a.nerveK && b.warnS > a.warnS);
  assert.ok(b.crew.find(c => c.k === 'bates').nerve > a.crew.find(c => c.k === 'bates').nerve);
});

test('flight: gates, boost and hazards', () => {
  const g = at('wave1'), G = g.game;
  run(g, 1, I({ mx: 1, mz: 1 })); assert.ok(G.x > 10 && G.y > 5);
  run(g, 0.5, I({ act: true })); assert.ok(G.speed > G.cruise);
  const q = G.next; G.d = q.d - 0.1; G.x = q.ox + q.r * 1.2; G.y = q.oy; G.vx = G.vy = 0; g.step(1 / 60); assert.equal(q.st, 1, 'gates forgive');
  const h = G.haz.find(h => !h.st); G.d = h.d - 0.1; G.x = h.ox; G.y = h.oy; g.step(1 / 60); assert.equal(G.lives, G.maxLives - 1); assert.ok(g.stopT > 0 && G.mercy > 0);
});

test('inside Rorschach: work, surges, shelter, nerves and sonar', () => {
  const g = at('first', 'dive'), G = g.game, q = G.goal;
  g.placeAt(g.p, q.x + 1, q.z); run(g, 0.5); assert.ok(G.near && G.near.work === 0);
  run(g, T.workS + 0.1, I({ act: true })); assert.equal(G.ti, 1); assert.ok(g.st.tags.bell);
  G.surgeT = G.warnS + 0.05; run(g, 0.1); assert.equal(G.phase, 'warn');
  run(g, G.warnS + 0.1); assert.equal(G.phase, 'surge'); assert.ok(G.safe);
  let d = G.dose; run(g, 1); const safe = G.dose - d;
  const m = g.L.marks.p1; g.placeAt(g.p, m.x, m.z); d = G.dose; run(g, 1); assert.ok(G.dose - d > safe * 5, 'exposure hurts');
  run(g, T.surgeS); assert.equal(G.phase, 'calm');
  const c = G.crew[0], was = g.crew[c.k]; c.nerve = 0.2; g.step(1 / 60); assert.ok(c.down); assert.equal(g.crew[c.k], was + T.crewFalter);
  g.placeAt(g.p, c.a.x, c.a.z); run(g, T.calmS + 0.2, I({ act: true })); assert.ok(!c.down);
  g.step(1 / 60, I({ altP: true })); assert.ok(G.ping >= 0); run(g, 0.5); g.step(1 / 60, I({ altP: true })); assert.ok(G.ping > 0.4, 'sonar cools down');
  G.dose = 0.9999; run(g, 0.2); assert.equal(g.phase, 'lost');
  g.retry(); assert.equal(g.crew[c.k], was); assert.ok(!g.st.tags.bell && dist2(g.p, g.L.marks.entry) < 1, 'a retry starts over');
});

test('a drone flies elsewhere and brings the eye home', () => {
  const g = at('orders', 'drone'); assert.ok(g.L.net && g.L !== g.homeL);
  g.game.dose = 0.9999; run(g, 0.1); assert.equal(g.phase, 'outro', 'losing the drone is part of the story');
  run(g, T.outroS + 0.2); assert.equal(g.L, g.homeL); assert.ok(g.actors.some(a => a !== g.p && !a.hidden));
});

test('hunters give chase and can be outrun', () => {
  const g = at('chase', 'flee'), G = g.game; run(g, T.foeGraceS - 0.2); assert.ok(G.foes.every(f => !f.live));
  run(g, 40); assert.equal(g.phase, 'lost');
});

test('every passage of Rorschach can be drifted through', () => {
  for (const id of 'abcd') {
    const L = buildLayout('rorschach', id), N = L.net;
    for (const a of N.list) for (const b of N.list) {
      if (a === b || ((a.i + b.i) % 3 && !a.adj.some(e => e.to === b))) continue;
      const p = { x: a.x + 0.7, z: a.z + 0.4 }; let n = 0, path;
      while (dist2(p, b) > 1.5 && n++ < 1500) {
        if (n % 8 === 1) path = N.route(p.x, p.z, b.x, b.z);
        const w = path.find(w => dist2(w, p) > 0.8) || path.at(-1), l = dist2(w, p) || 1, x0 = p.x, z0 = p.z;
        p.x += (w.x - x0) / l * 0.12; p.z += (w.z - z0) / l * 0.12; N.slide(p, x0, z0, T.bodyRadiusM);
      }
      assert.ok(dist2(p, b) <= 1.5, `${id}: stuck between ${a.k} and ${b.k}`);
    }
  }
});

test('telemetry from others helps', () => {
  const g = at('yard', 'hold'), h = g.game.half; g.game.grip = 0.2; g.encourage();
  assert.ok(g.game.half > h && g.game.grip > 0.2 && g.game.boost > 1);
  run(g, T.courageS + 0.1); assert.equal(g.courage, 0);
  assert.ok(DIFFICULTY.story.window > DIFFICULTY.normal.window && FEEL.buffer);
});

test('events make sound', () => {
  const g = at('yard', 'hold'), audio = readFileSync(game('js/audio.js'), 'utf8');
  for (const type of ['go', 'steady', 'shove', 'tell', 'caught', 'miss', 'right', 'wrong', 'weigh', 'locked', 'shot', 'gate', 'graze', 'hurt', 'falter', 'calmed', 'surgewarn', 'surge', 'sonar', 'lost', 'courage']) {
    const c = cuesFor(g, { type, streak: 1, hit: true }); assert.ok(c.length, type);
    for (const [n] of c) assert.ok(audio.includes(`case '${n}'`), n);
  }
  for (const n in FX) for (const [s] of cuesFor(g, { type: 'fx', n, v: 1 })) assert.ok(audio.includes(`case '${s}'`), s);
});

test('play resumes from a bookmark anywhere in the story', () => {
  assert.ok(!started(blank())); assert.ok(started(bookmark(blank(), 5)));
  for (const s of ALL) {
    const g = make(s.id), b = new Bot(g, { talkS: 0.05 }), marks = new Map();
    while (!g.done) {
      g.step(1 / 60, b.think(1 / 60)); g.events.length = 0;
      if (g.done) break;
      const m = g.bookmark, k = `${m.step}:${m.spots}:${m.line > 2}`;
      if (!marks.has(k) && (!g.talk || g.line)) marks.set(k, { m, line: g.line, dark: g.st.dark, holo: g.st.holo, on: { ...g.st.on }, music: g.st.music, tags: { ...g.st.tags } });
    }
    for (const { m, line, dark, holo, on, music, tags } of marks.values()) {
      assert.ok(validSave(bookmark(blank(), s.i, m)));
      const r = make(s.id); r.resume(m);
      assert.equal(r.si, m.step, `${s.id} resumes at step ${m.step}`);
      assert.equal(r.bookmark.spots, m.spots);
      if (m.line && line && !s.steps[m.step].body.slice(0, m.line).some(b => b.opts)) assert.equal(r.line, line, `${s.id} resumes on the same line`);
      assert.equal(r.st.dark, dark); assert.equal(r.st.holo, holo); assert.deepEqual(r.st.on, on); assert.equal(r.L === r.homeL, !r.game?.drone); assert.equal(r.st.music, music); assert.deepEqual(r.st.tags, tags);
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

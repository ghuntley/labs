import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { compileAll, lines, SPEAKERS, VOICE, MOODS, BEATS } from './story/compile.mjs';
import { CHAPTERS, SCENES, sceneById, loadScene, linesOf, blank, validSave, record, isDone, countDone, resumeAt, chapterDone, bookmark, started, chapterName, LIMITS } from '../../games/hitchhikers-guide/js/campaign.js';
import { Game, NO_INPUT, modelsIn } from '../../games/hitchhikers-guide/js/sim.js';
import { ENGINES, COURSES, course, makeFold, trace } from '../../games/hitchhikers-guide/js/engines.js';
import { Bot } from '../../games/hitchhikers-guide/js/bot.js';
import { T, FEEL, DIFFICULTY } from '../../games/hitchhikers-guide/js/tuning.js';
import { CAPTION, GIFTS, pages } from '../../games/hitchhikers-guide/js/cast.js';
import { TRACKS } from '../../games/hitchhikers-guide/js/tracks.js';
import { LOOKS } from '../../games/hitchhikers-guide/js/looks.js';
import { buildLayout } from '../../games/hitchhikers-guide/js/places.js';
import { decode } from '../../games/hitchhikers-guide/js/pack.js';
import { AnimLib, Pose, TI } from '../../games/hitchhikers-guide/js/anim.js';
import { qrot, add, madd } from '../../games/hitchhikers-guide/js/math.js';
import { faceEdges, FAR, JOINED } from '../../games/hitchhikers-guide/js/edges.js';
import { ALBEDO, SKIES } from '../../games/hitchhikers-guide/js/gfx/baked.js';
import { rng } from '../../games/hitchhikers-guide/js/util.js';
import { cuesFor } from '../../games/hitchhikers-guide/js/audio.js';

const game = f => new URL(`../../games/hitchhikers-guide/${f}`, import.meta.url);
const asset = f => game(`assets/${f}`);
const ALL = await Promise.all(SCENES.map(s => loadScene(s.i)));
const layouts = {};
const layout = (set, look) => (layouts[set + '.' + look] ||= buildLayout(set, look));
const make = (id, o = {}) => { const s = ALL[sceneById(id).i]; return new Game(s, { layout: layout(s.set, s.look), ...o }); };
const src = f => readFileSync(game(f), 'utf8');
const cases = f => new Set([...src(f).matchAll(/case '([a-z0-9]+)'/g)].map(m => m[1]));
const unpack = f => { const b = gunzipSync(readFileSync(asset(f))); return decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const I = o => ({ ...NO_INPUT, ...o });
const run = (g, sec, inp = NO_INPUT, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.step(1 / hz, typeof inp === 'function' ? inp(g) : inp); };
function play(g, limit = 600, o = {}) { const b = new Bot(g, { talkS: 0.05, ...o }); for (let i = 0; i < limit * 60 && !g.done; i++) { g.step(1 / 60, b.think(1 / 60)); g.events.length = 0; } g.bot = b; return g; }
function until(g, f) { const b = new Bot(g, { talkS: 0.05 }); for (let i = 0; i < 60000 && !f(g) && !g.done; i++) g.step(1 / 60, b.think(1 / 60)); assert.ok(f(g), 'reached'); g.events.length = 0; return g; }
const at = (id, kind, o) => until(make(id, o), g => g.game && g.phase === 'play' && (!kind || g.def.id === kind || g.game.kind === kind));
const walk = (body, f) => { for (const b of body) { if (b.opts) b.opts.forEach(o => walk(o.body, f)); else f(b); } };
const commands = s => { const out = []; for (const st of s.steps) { if (st.body) walk(st.body, b => b.c && out.push(b)); for (const sp of st.spots || []) walk(sp.body, b => b.c && out.push(b)); } return out; };

test('compiled chapters match their sources', () => {
  for (const ch of compileAll()) assert.ok(readFileSync(game(`story/ch${ch.n}.js`), 'utf8').includes(JSON.stringify(ch)), `chapter ${ch.n} is stale: run node tests/hitchhikers-guide/story/compile.mjs`);
});

// Paragraphs in each chapter of the book. The prologue opens with its title page.
const PARAS = [19, 159, 59, 86, 61, 116, 64, 126, 12, 82, 10, 97, 78, 73, 48, 8, 55, 103, 36, 32, 90, 31, 64, 4, 65, 84, 4, 56, 32, 72, 23, 100, 67, 40, 29, 8];

test('every paragraph of the book has a place in the game', () => {
  const seen = PARAS.map(() => new Set());
  const mark = ([c, a, b]) => { assert.ok(a >= 0 && b < PARAS[c], `no paragraph ${c}.${b}`); for (let i = a; i <= b; i++) seen[c].add(i); };
  for (const ch of compileAll()) {
    for (const l of lines(ch)) mark(l.dir.src);
    for (const s of ch.scenes) for (const st of s.steps) if (st.src) mark(st.src);
  }
  PARAS.forEach((n, c) => { for (let i = c ? 0 : 2; i < n; i++) assert.ok(seen[c].has(i), `paragraph ${c}.${i} is missing`); });
  assert.equal(CHAPTERS.length, PARAS.length);
  assert.equal(chapterName(CHAPTERS[0]), 'Prologue'); assert.equal(chapterName(CHAPTERS[35]), 'Chapter 35');
});

test('every line is directed and voiced', () => {
  const cast = JSON.parse(readFileSync(new URL('./voice/cast.json', import.meta.url)));
  for (const ch of compileAll()) {
    const index = JSON.parse(readFileSync(asset(`voice/ch${ch.n}.json`), 'utf8')), size = statSync(asset(`voice/ch${ch.n}.bin`)).size;
    for (const l of lines(ch)) {
      assert.ok(MOODS.includes(l.m), `no direction for: ${l.t}`);
      assert.ok(cast[VOICE[l.w] || l.w], `no voice for ${l.w}`);
      assert.ok(!/[{}[\]<>*]|\/\//.test(l.t), l.t);
      const e = index[l.v]; assert.ok(e, `no recording for: ${l.t}`);
      const [off, len, dur, env] = e;
      assert.ok(off >= 0 && len > 500 && off + len <= size);
      assert.ok(dur > 0.25 && dur < 40 && Math.abs(env.length - dur * 25) < 3, `${l.t}: ${dur}s`);
    }
  }
});

test('scenes are well formed and their assets exist', () => {
  assert.equal(new Set(SCENES.map(s => s.id)).size, SCENES.length); assert.ok(SCENES.length <= LIMITS.at + 1);
  const kit = new Set(), sounds = cases('js/audio.js'), kinds = new Set(), ids = new Set();
  for (const f of readdirSync(asset('kit'))) for (const k in unpack('kit/' + f).models) kit.add(k);
  const body = m => assert.ok(existsSync(asset(`cast/${m}.bin`)) && existsSync(asset(`cast/${m}.webp`)), m);
  for (const s of ALL) {
    const g = make(s.id), L = g.L, who = new Set([s.play.who || s.play.model, ...s.cast.map(c => c.who)]);
    assert.ok(LOOKS[`${s.set}.${s.look}`] || LOOKS[s.set], `${s.id}: look ${s.set}.${s.look}`);
    assert.ok(TRACKS[s.music], `${s.id}: music ${s.music}`);
    assert.ok(s.steps.length <= LIMITS.step + 1);
    const mark = m => assert.ok(L.marks[m] || who.has(m), `${s.id}: no mark ${m}`);
    mark(s.play.at); s.cast.forEach(c => mark(c.at)); (s.lead?.path || []).forEach(mark);
    for (const { c, a } of commands(s)) {
      if (c === 'show') { who.add(a[0]); mark(a[2]); }
      if (['go', 'move', 'put'].includes(c)) { assert.ok(who.has(a[0]), `${s.id}: ${a[0]}`); mark(a[1]); }
      if (['hide', 'pose', 'act'].includes(c)) assert.ok(who.has(a[0]), `${s.id}: ${a[0]}`);
      if (c === 'follow') for (const w of a) assert.ok(who.has(w), `${s.id}: ${w}`);
      if (c === 'lead' && a.length) { assert.ok(who.has(a[0]), `${s.id}: ${a[0]}`); a.slice(1).forEach(mark); }
      if (c === 'music') assert.ok(TRACKS[a[0]] || a[0] === 'none', a[0]);
      if (c === 'sfx') { assert.ok(CAPTION[a[0]] && sounds.has(a[0] === 'click' ? 'switch' : a[0]), a[0]); }
      if (c === 'warp') assert.ok(sounds.has(a[0] || 'improb'), a[0]);
      if (c === 'gift') assert.ok(GIFTS[a[0]]);
      if (c === 'cam' && a[0] !== 'off') assert.ok(L.cams[a[0]], a[0]);
      if (c === 'look') assert.ok(LOOKS[`${s.set}.${a[0]}`], a[0]);
      if (c === 'on' || c === 'off') assert.ok(a[0] in (L.tags || {}), `${s.id}: ${a[0]}`);
      if (c === 'fx') assert.ok(['dark', 'freeze', 'gas', 'wobble', 'shake', 'flash'].includes(a[0]), a[0]);
    }
    for (const st of s.steps) {
      if (st.body) assert.ok(st.body.length <= LIMITS.line);
      for (const sp of st.spots || []) { mark(sp.at); assert.ok(sp.label); }
      if (st.k !== 'game') continue;
      assert.ok(ENGINES[st.engine] && st.title && (st.tip || st.engine === 'quiz'), st.id); kinds.add(st.engine);
      assert.ok(!ids.has(st.id), `two challenges named ${st.id}`); ids.add(st.id);
      if (st.engine === 'quiz') assert.ok(st.asks.length >= 2);
      if (st.engine === 'fly') assert.ok(COURSES[st.cfg.course] && L.flight?.course === st.cfg.course, st.id);
      if (st.engine === 'mix') for (const r of st.cfg.rounds) assert.ok(r.need.length >= 2 && r.need.length + (r.decoy || []).length <= 8, `${st.id}: ${r.name}`);
      for (const [w, m] of Object.entries(st.cfg.stage || {})) assert.ok(who.has(w) && L.marks[m], `${st.id}: ${w} at ${m}`);
    }
    modelsIn(s).forEach(body);
    for (const l of linesOf(s)) assert.ok(l.w in SPEAKERS);
  }
  assert.equal(kinds.size, Object.keys(ENGINES).length);
  for (const t in TRACKS) assert.ok(existsSync(asset(`audio/${t}.mp3`)), t);
  for (const k in layouts) for (const c in layouts[k].cams) if (c.startsWith('game:')) assert.ok(ids.has(c.slice(5)), c);

  // everything a place is built from
  const extras = cases('js/gfx/scenery.js'), plain = cases('js/gfx/materials.js'), dress = src('js/gfx/dress.js'), audio = src('js/audio.js');
  const decals = JSON.parse(/DECALS = (\[.*?\])/.exec(dress)[1].replace(/'/g, '"'));
  const mat = m => assert.ok(ALBEDO[m] || plain.has(m) || m === 'plain', `no surface ${m}`);
  const style = c => assert.ok(dress.includes(`\n  ${c.style}: [`), `no clutter ${c.style}`);
  layout('cosmos', 'title');
  for (const [k, L] of Object.entries(layouts)) {
    for (const it of L.items) { if (it.prim) mat(it.m); else assert.ok(kit.has(it.m), `${k}: no model ${it.m}`); assert.ok(Number.isFinite(it.x + it.y + it.z), k); }
    for (const e of L.extras) {
      assert.ok(extras.has(e.k) || e.k === 'gild', `${k}: ${e.k}`);
      for (const m of [].concat(e.m || [])) assert.ok(kit.has(m), `${k}: no model ${m}`);
      if (e.mat) mat(e.mat); if (e.style) style(e); if (e.model) body(e.model);
      if (e.tex) assert.ok(existsSync(asset(`tex/${e.tex}.webp`)), e.tex);
    }
    for (const d of L.decals) assert.ok(decals.includes(d.k), d.k);
    L.clutter.forEach(style); L.greebles.forEach(q => mat(q.mat || 'paint'));
    for (const c of L.crowd) body(c.model);
    if (L.terrain) for (const m of ['a', 'b', 'rock', 'far']) if (L.terrain[m]) assert.ok(ALBEDO[L.terrain[m]], L.terrain[m]);
    assert.ok(new RegExp(`\\b${L.amb}: \\[`).test(audio), `${k}: ambience ${L.amb}`);
    for (const [n, m] of Object.entries(L.marks)) {
      if (m.seat !== undefined || m.y !== undefined || L.float) continue;
      const q = L.confine({ x: m.x, z: m.z }, 0.28); assert.ok(Math.hypot(q.x - m.x, q.z - m.z) <= 0.05, `${k}: ${n} is blocked`);
    }
  }
  for (const m of ['towel', 'transport', 'drone', 'fish', 'hoop', 'key', 'doughnut', 'biro', 'dish', 'cell', 'boat', 'aircar', 'scooter', 'heart', 'warship1', 'warship2', 'petunias', 'seastack', 'missile', 'asteroid', 'debris']) assert.ok(kit.has(m), m);
});

test('every place is lit by a photographed sky or probe, and every surface has its maps', () => {
  for (const [k, o] of Object.entries(LOOKS)) {
    assert.ok(SKIES[o.sky] || o.env, `${k} has no HDRI lighting`);
    assert.ok(existsSync(asset(SKIES[o.sky] ? `tex/sky_${o.sky}.webp` : `tex/env_${o.env}.webp`)), k);
    assert.ok((o.bloom ?? 0.07) <= 0.15, `${k}: bloom stays subtle`);
  }
  const table = /const SURF = \{([\s\S]*?)\n\};/.exec(src('js/gfx/materials.js'))[1];
  for (const [, n, row] of table.matchAll(/([a-z0-9]+): \[([^\]]+)\]/g)) {
    assert.ok(ALBEDO[n] && existsSync(asset(`tex/${n}.webp`)) && existsSync(asset(`tex/${n}_n.webp`)), n);
    if (row.split(',').length > 4) assert.ok(existsSync(asset(`tex/${n}_h.webp`)), `${n} has no relief`);
  }
});

test('flat faces know their borders, so relief can cut the silhouette', () => {
  const P = [0, 1, 0, 2, 1, 0, 2, 3, 0, 0, 3, 0], N = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], UV = [0, 0, 2, 0, 2, 2, 0, 2], idx = [0, 1, 2, 0, 2, 3];
  assert.deepEqual([...faceEdges(P, N, UV, idx).slice(0, 4)], [0, 0, 2, 2]);
  assert.deepEqual([...faceEdges(P, N, UV, idx, { cut: false }).slice(0, 4)], [JOINED, JOINED, JOINED + 2, JOINED + 2]);
  assert.equal(faceEdges(P, N, UV, idx, { floor: 1.5 })[1], FAR, 'a wall standing on the floor keeps its foot');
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
  assert.ok(validSave(blank())); assert.ok(isDone(record(blank(), 69, 10), 69));
  for (const d of [null, [], {}, { ...blank(), at: 90 }, { ...blank(), best: -1 }, { ...blank(), done: [0] }, { ...blank(), x: 1 }, { ...blank(), total: 1.5 }]) assert.ok(!validSave(d));
  assert.equal(record(blank(), 0, 1e9).best, T.maxScore);
});

test('dialogue waits for the voice, advances, branches and skips', () => {
  const g = make('morning', { voiceLen: () => 3 });
  until(g, g => g.line);
  const first = g.line, gap = g.talk.gap; assert.equal(g.talk.dur, 3);
  run(g, 3 + gap - g.talk.t - 0.1); assert.equal(g.line, first);
  run(g, 0.2); assert.notEqual(g.line, first);
  until(g, g => g.line);
  g.auto = false; const held = g.line; run(g, 10); assert.equal(g.line, held);
  g.advance(); assert.notEqual(g.line, held);
  g.skipTalk(); assert.equal(g.mode, 'walk');
  const k = until(make('pub', { auto: false, quick: 4 }), g => g.talk?.ask);
  run(k, 5); assert.ok(k.talk.ask); k.choose(9); assert.ok(k.talk.ask);
  const want = k.talk.ask.opts[1].body[0]; k.choose(1); assert.equal(k.line, want);
});

test('comic timing: retorts cut in, punchlines wait', () => {
  const g = make('pub'), L = (w, t, b) => ({ w, t, b });
  const plain = g.gap(L('ford', 'We should leave now.'), L('arthur', 'I would rather finish my tea first.'));
  assert.equal(plain, T.lineGapS);
  assert.ok(g.gap(L('ford', 'Are you coming?'), L('arthur', 'I would rather finish my tea first.')) < plain);
  assert.ok(g.gap(L('ford', 'Well, actually...'), L('arthur', 'No.')) < T.replyGapS);
  assert.equal(g.gap(L('ford', 'x'), L('arthur', 'y', BEATS['~'])), BEATS['~']);
  assert.ok(BEATS['>'] < T.cutInS && BEATS['~'] > T.narrGapS && BEATS['~~'] > BEATS['~']);
  assert.ok(ALL.flatMap(linesOf).filter(l => l.b !== undefined).length > 100, 'beats are marked throughout');
});

test('long subtitles break into even parts', () => {
  const t = 'Man assumed he was cleverer than dolphins because he had invented the wheel, New York and wars, while dolphins merely splashed about enjoying themselves. The dolphins believed they were cleverer than man, for exactly the same reasons.';
  assert.deepEqual(pages(t, 1), [t]);
  for (const n of [2, 3, 4]) { const q = pages(t, n); assert.equal(q.length, n); assert.equal(q.join(' '), t); for (const x of q) assert.ok(x.length < t.length / n * 1.7, x); }
  assert.ok(pages(t, 2)[0].endsWith('themselves.'));
});

test('movement answers quickly at any frame rate', () => {
  const dist = [];
  for (const hz of [30, 60, 144]) {
    const g = until(make('unveil'), g => g.mode === 'walk'); const x = g.p.x, z = g.p.z, top = T.runMps * g.L.speed;
    run(g, T.accelS * g.L.speed + 0.05, I({ mz: 1, yaw: Math.PI }), hz); assert.ok(g.p.speed > top * 0.9, `speed at ${hz}`);
    run(g, 0.5, I({ mz: 1, yaw: Math.PI }), hz); run(g, T.stopS * g.L.speed + 0.1, NO_INPUT, hz); assert.ok(g.p.speed < 0.05);
    dist.push(Math.hypot(g.p.x - x, g.p.z - z));
  }
  assert.ok(Math.max(...dist) - Math.min(...dist) < 0.3, dist.join());
});

test('an early press is remembered briefly and a stray one is refused', () => {
  const g = until(make('unveil'), g => g.mode === 'walk');
  g.step(1 / 60, I({ actP: true })); assert.ok(g.buf > 0);
  run(g, T.bufferMs / 1000 + 0.05); assert.ok(g.events.some(e => e.type === 'deny'));
  const sp = g.target, q = g.spotPos(sp);
  g.step(1 / 60, I({ actP: true })); g.placeAt(g.p, q.x, q.z); g.step(1 / 60);
  assert.ok(sp.done, 'buffered press lands');
});

test('a guide walks ahead and waits for the player', () => {
  const g = until(make('corridor'), g => g.mode === 'walk'), a = g.byId[g.lead.who], z = a.z;
  run(g, 12); assert.ok(Math.abs(a.z - z) > 1);
  assert.ok(Math.hypot(a.x - g.p.x, a.z - g.p.z) < T.leadWaitM + 4);
});

test('keeping your nerve: forgiveness, loss, gentler retries', () => {
  const g = at('mud', 'hold'), G = g.game;
  run(g, 2); assert.equal(G.progress, 0, 'waits for the player');
  run(g, 0.1, I({ act: true })); assert.ok(G.started);
  run(g, 1, I({ act: true })); run(g, 0.2, I({ act: true }));
  G.grip = 1; G.outT = 0; G.v = 1; G.c = 0.3; run(g, T.holdMercyS * 0.8, I({ act: true })); assert.equal(G.grip, 1);
  run(g, 20, I({ act: true })); assert.equal(g.phase, 'lost'); assert.ok(G.why);
  const z = G.zone; g.retry(); assert.ok(g.game.zone > z); assert.equal(g.fails, 1);
  g.skipGame(); assert.ok(!g.game);
});

test('rhythm windows, grace and losing', () => {
  const g = at('pub', 'pints'), G = g.game, n = G.notes[0];
  G.t = n.t - T.hitWindowMs / 1000 + 0.03; G.step(1 / 60, I({ actP: true })); assert.equal(n.st, 1);
  const m = G.notes[1]; G.t = m.t; G.step(1 / 60, I({ actP: true })); assert.ok(g.events.some(e => e.type === 'note' && e.perfect));
  G.t = G.notes[2].t + 0.5; G.step(1 / 60, NO_INPUT); assert.equal(G.notes[2].st, -1); assert.equal(G.misses, 1);
  run(g, 60); assert.equal(g.phase, 'lost');
  const o = at('poetry', 'verse'), R = o.game; R.t = R.lead; R.step(1 / 60, I({ actP: true })); assert.equal(R.misses, 1, 'bracing on the beat of the poem costs');
});

test('questions are answered aloud', () => {
  const g = at('poetry', 'critique'), G = g.game, settle = () => { for (let i = 0; i < 3000 && G.wait > 0; i++) g.step(1 / 60); };
  G.answer(1); assert.equal(G.lives, G.maxLives - 1); settle(); G.answer(1); assert.equal(G.lives, G.maxLives - 1);
  G.answer(0); run(g, 0.1); assert.ok(g.cue, 'the answer is spoken'); settle(); assert.equal(G.k, 1);
  run(g, 200); assert.equal(g.phase, 'lost');
  const s = at('mud', 'plans'); s.game.answer(1); run(s, 60); assert.equal(s.phase, 'play');
});

test('flight, boost and collisions', () => {
  const g = at('evade'), G = g.game;
  run(g, 1, I({ mx: 1, mz: 1 })); assert.ok(G.x > 10 && G.y > 5);
  run(g, 0.5, I({ act: true })); assert.ok(G.speed > G.cruise);
  assert.ok(G.rocks.length > 5);
  const hit = o => { G.mercy = 0; g.stopT = 0; G.d = o.d - 0.1; G.x = o.ox; G.y = o.oy; G.vx = G.vy = 0; g.step(1 / 60); };
  hit(G.rocks[0]); assert.equal(G.lives, G.maxLives - 1); assert.ok(g.stopT > 0 && G.slow > 0);
  for (const o of G.rocks.slice(1, 6)) if (g.phase === 'play') hit(o);
  run(g, 0.2); assert.equal(g.phase, 'lost');
  const sea = at('sea').game; run(sea.g, 1, I({ mz: 1 })); assert.equal(sea.y, 0, 'boats stay on the water');
  assert.ok(course('fall', 2000, 2000).y < course('fall', 0, 2000).y - 800, 'the whale falls');
});

test('grabbing and dodging: dash, mercy, hit stop', () => {
  const g = at('seafront', 'unreason'), G = g.game;
  g.step(1 / 60, I({ actP: true, mx: 1 })); assert.ok(G.dash > 0);
  G.hurt(1, 0, 'x'); assert.equal(G.lives, G.maxLives, 'safe while dashing');
  run(g, 1); G.hurt(1, 0, 'x'); assert.equal(G.lives, G.maxLives - 1); assert.ok(g.stopT > 0);
  G.hurt(1, 0, 'x'); assert.equal(G.lives, G.maxLives - 1, 'mercy');
  for (let i = 0; i < 9; i++) { G.mercy = 0; G.hurt(1, 0, 'x'); } run(g, 0.2); assert.equal(g.phase, 'lost');
  const b = at('cops', 'barrage', { quick: 4 }); b.game.picks = []; b.game.pend = 99;
  run(b, T.firstGraceS - 0.1); assert.equal(b.game.strikes.length, 0);
  run(b, 0.3); assert.ok(b.game.strikes.length && b.game.strikes[0].warn > 0.8, 'blasts are warned of');
});

test('building in order: the list is shown, covered, and shown again after a slip', () => {
  const g = at('pub', 'gargle'), G = g.game, want = () => G.items.findIndex(i => i.i === G.n), wrong = () => G.items.findIndex(i => i.i < 0);
  assert.ok(G.open); run(g, G.showMax + 0.1); assert.ok(!G.open);
  g.step(1 / 60, I({ pick: wrong() })); assert.ok(G.open); assert.equal(G.n, 0); assert.equal(G.misses, 1);
  run(g, T.mixPeekS + 0.1); assert.ok(!G.open);
  g.step(1 / 60, I({ helpP: true })); assert.ok(G.open);
  const n = G.R.need.length; for (let i = 0; i < n; i++) g.step(1 / 60, I({ pick: want() }));
  assert.equal(G.done, n); run(g, T.foldDoneS + 0.1); assert.equal(G.lv, 1);
  const s = at('pub', 'gargle', { difficulty: 'story' }); run(s, 20); assert.ok(s.game.open, 'story mode keeps the list in view');
});

test('lines left over after a quick win carry on as dialogue', () => {
  const g = at('pub', 'gargle', { voiceLen: () => 6 }), G = g.game, cues = g.def.cues, si = g.si;
  run(g, 0.5); const first = g.cue.line;
  G.win(); run(g, T.outroS + 0.1);
  assert.ok(!g.game && g.talk, 'the finished puzzle makes way');
  assert.equal(g.line, first); assert.ok(g.talk.t > T.outroS, 'the line under way is not restarted');
  assert.ok(g.events.some(e => e.type === 'line' && e.kept) && !g.events.some(e => e.type === 'cue' && !e.line && !e.kept));
  assert.equal(g.si, si + 1); assert.equal(g.bookmark.line, 0);
  for (const c of cues) { assert.equal(g.line, c); g.advance(); }
  assert.equal(g.line, g.scene.steps[si + 1].body[0]);
  g.advance(); g.advance();
  const r = make('pub'); r.resume(g.bookmark); assert.equal(r.si, g.si);
  // with nothing to follow, the same step holds them
  const s = ALL.find(s => s.steps.some((st, i) => st.k === 'game' && st.engine !== 'fly' && st.cues.length > 1 && s.steps[i + 1]?.k !== 'talk'));
  if (s) {
    const def = s.steps.find((st, i) => st.k === 'game' && st.engine !== 'fly' && st.cues.length > 1 && s.steps[i + 1]?.k !== 'talk');
    const h = at(s.id, def.id, { voiceLen: () => 6 }), n = h.si; h.game.win(); run(h, T.outroS + 0.1);
    assert.ok(h.talk?.after); assert.equal(h.bookmark.step, n); assert.equal(h.bookmark.line, 0);
    h.skipTalk(); assert.ok(h.si > n);
  }
});

test('aligning rings: they lock when let go in place', () => {
  const g = at('fleet', 'sensomatic'), G = g.game, r = G.ring, a = r.a;
  run(g, 0.2, I({ mx: 1 })); assert.ok(r.a !== a);
  run(g, 0.5); g.step(1 / 60, I({ actP: true })); assert.ok(g.events.some(e => e.type === 'deny'));
  g.step(1 / 60, I({ tile: 1 })); assert.equal(G.cur, 1);
  const q = G.ring; g.step(1 / 60, I({ spin: -q.a, drag: true })); run(g, 0.2, I({ drag: true })); assert.ok(!q.lock, 'held while dragging');
  g.step(1 / 60); assert.ok(q.lock); assert.notEqual(G.cur, 1);
  g.step(1 / 60, I({ helpP: true })); run(g, 1.5); assert.equal(G.rings.filter(x => x.lock).length, 2);
  const c = at('tunnels', 'brains', { quick: 4 }).game; c.advance(); const [one, two] = c.rings, b = two.a; c.spin(0.2 * -Math.sign(one.a)); assert.notEqual(two.a, b, 'later rings are coupled');
});

test('every circuit can be solved, undone and helped', () => {
  for (let s = 1; s < 60; s++) for (const n of [3, 4, 5]) {
    const F = makeFold(rng(s * 7 + n), n); assert.ok(!trace(F).done);
    for (const t of F.tiles) if (t.sol !== null) t.rot = t.sol;
    assert.ok(trace(F).done);
  }
  const g = at('lab', 'fold'), G = g.game, r = G.F.tiles[0].rot;
  g.step(1 / 60, I({ tile: 0 })); assert.equal(G.F.tiles[0].rot, (r + 1) % 4);
  g.step(1 / 60, I({ altP: true })); assert.equal(G.F.tiles[0].rot, r);
  for (let i = 0; i < 20 && !G.solved; i++) g.step(1 / 60, I({ helpP: true })); assert.ok(G.solved);
});

test('a towel shared by others helps', () => {
  const g = at('mud', 'hold'), h = g.game.half; g.game.grip = 0.2; g.encourage();
  assert.ok(g.game.half > h && g.game.grip > 0.2 && g.game.boost > 1);
  run(g, T.courageS + 0.1); assert.equal(g.courage, 0);
  assert.ok(DIFFICULTY.story.window > DIFFICULTY.normal.window && FEEL.buffer);
});

test('events make sound', () => {
  const g = at('mud', 'hold');
  for (const type of ['go', 'steady', 'shove', 'beat', 'note', 'miss', 'right', 'wrong', 'gate', 'pick', 'hurt', 'dash', 'lost', 'courage', 'mix', 'turn']) assert.ok(cuesFor(g, { type, streak: 1 }).length, type);
  assert.deepEqual(cuesFor(make('morning'), { type: 'beat' }), []);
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
  const lib = new AnimLib(unpack('anims.bin')), P = new Pose();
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

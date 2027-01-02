import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { compileAll, lines, barks, MOODS } from './story/compile.mjs';
import { SPEAKERS } from './story/speakers.mjs';
import * as C from '../../games/live-free-or-die/js/campaign.js';
import { Story } from '../../games/live-free-or-die/js/story.js';
import { MISSIONS, ENGINES, FAMILY, createMission, autoplay } from '../../games/live-free-or-die/js/sim/index.js';
import { IDLE } from '../../games/live-free-or-die/js/sim/base.js';
import { T, DIFFICULTY } from '../../games/live-free-or-die/js/tuning.js';
import { TRACKS } from '../../games/live-free-or-die/js/tracks.js';
import { face, FACES } from '../../games/live-free-or-die/js/faces.js';
import { cuesFor } from '../../games/live-free-or-die/js/audio.js';
import { shapeStick, DEFAULT_KEYS } from '../../games/live-free-or-die/js/input.js';
import { controlsFor } from '../../games/live-free-or-die/js/hud.js';
import { rng } from '../../games/live-free-or-die/js/util.js';
import { decodeModel } from '../../games/live-free-or-die/js/gfx/assets.js';
import { QUALITY, LEVELS } from '../../games/live-free-or-die/js/gfx/renderer.js';
import { LOOKS } from '../../games/live-free-or-die/js/gfx/stage.js';
import { PLATES, ROOMS, isPlate } from '../../games/live-free-or-die/js/scenes/common.js';

const { CHAPTERS, SCENES, IDS } = C;
const game = f => new URL(`../../games/live-free-or-die/${f}`, import.meta.url);
const asset = f => game(`assets/${f}`);
const src = f => readFileSync(game(`js/${f}`), 'utf8');
const ALL = await Promise.all(SCENES.map(s => C.loadScene(s.i)));
const BARKS = await C.loadChapter(0);
const I = o => ({ ...IDLE, ...o });
const run = (g, sec, inp = IDLE, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.step(1 / hz, typeof inp === 'function' ? inp(g) : inp); return g; };
const bot = (m, sec, hz = 30) => run(m, sec, g => g.drive(1 / hz), hz);
const story = (key, o = {}, step = 0) => { const g = new Story(ALL[C.sceneById(key).i], { barks: BARKS, ...o }); g.start(step); return g; };
const sounds = new Set([...src('audio.js').matchAll(/case '(\w+)'/g)].map(m => m[1]));
const commands = s => s.steps.flatMap(st => (st.body || []).filter(b => b.c));
// Number of scenes in each chapter of the novel, prologue to epilogue.
const BOOK = [13, 6, 20, 12, 10, 5, 3, 18, 4, 1, 6, 3, 4, 5, 3, 1, 3, 5, 42, 2, 5, 6, 4, 4, 4, 2, 5, 5, 4, 12, 1];

test('compiled chapters match their sources', () => {
  const stale = f => `${f} is stale: run node tests/live-free-or-die/story/compile.mjs`;
  for (const ch of compileAll()) assert.ok(readFileSync(game(`story/c${ch.n}.js`), 'utf8').includes(JSON.stringify(ch)), stale(`c${ch.n}`));
  assert.ok(readFileSync(game('story/c0.js'), 'utf8').includes(JSON.stringify(barks())), stale('c0'));
});

test('every scene of the novel has a place in the game', () => {
  const seen = new Set();
  for (const ch of compileAll()) for (const l of lines(ch)) {
    const [a, x] = l.dir.src.split('.').map(Number), y = l.dir.src2 ? +l.dir.src2.split('.')[1] : x;
    assert.ok(x >= 1 && y <= BOOK[a], l.dir.src);
    for (let i = x; i <= y; i++) seen.add(`${a}.${i}`);
  }
  BOOK.forEach((n, a) => { for (let i = 1; i <= n; i++) assert.ok(seen.has(`${a}.${i}`), `book scene ${a}.${i} is missing`); });
  assert.equal(CHAPTERS.length, 28);
});

test('every line has a speaker, a voice, a mood and a face', () => {
  const cast = new Set(readFileSync(new URL('./voice/cast.txt', import.meta.url), 'utf8').split('\n').filter(r => r.trim() && r[0] !== '#').map(r => r.split('|')[0]));
  const moods = src('../../../tests/live-free-or-die/voice/moods.py');
  for (const m of MOODS) assert.ok(moods.includes(`'${m}':`), m);
  for (const f of FACES) assert.ok(existsSync(asset(`f/${f}.webp`)), f);
  const all = [...ALL.flatMap(C.linesOf), ...Object.values(BARKS).flat()];
  assert.ok(all.length > 1000);
  for (const l of all) {
    assert.ok(cast.has(SPEAKERS[l.w].voice), `no voice for ${l.w}`); assert.ok(MOODS.includes(l.m));
    assert.ok(!/[{}[\]<>|]/.test(l.t), l.t); assert.ok(l.t.length > 0 && l.t.length < 320, l.t);
    if (l.w !== 'n') assert.ok(face(l.w), `no face for ${l.w}`);
  }
});

test('scenes are well formed and their assets exist', () => {
  assert.equal(new Set(SCENES.map(s => s.id)).size, SCENES.length); assert.ok(SCENES.length <= 120 && IDS.length <= 96);
  for (const p of [...PLATES, ...ROOMS]) assert.ok(existsSync(asset(`p/${p}.webp`)), p);
  for (const t in TRACKS) assert.ok(existsSync(asset(`audio/${t}.mp3`)), t);
  const staged = s => isPlate(s) || LOOKS[s] || ['fabber', 'wreck', 'troybay', 'summit'].includes(s);
  const played = [];
  for (const s of ALL) {
    assert.ok(staged(s.set), `${s.key}: ${s.set}`); assert.ok(TRACKS[s.music], `${s.key}: ${s.music}`); assert.ok(s.steps.length <= C.LIMITS.step);
    for (const b of commands(s)) {
      if (b.c === 'set') assert.ok(staged(b.a[0]), b.a[0]); else if (b.c === 'music') assert.ok(TRACKS[b.a[0]], b.a[0]);
      else for (const [n] of cuesFor({ type: 'stage', n: b.c })) assert.ok(sounds.has(n), `no sound for ${n}`);
    }
    for (const st of s.steps) {
      if (st.k === 'talk') { assert.ok(st.body.length <= C.LIMITS.line); for (const q of st.body.filter(b => b.opts)) assert.ok(q.ask && q.opts.length > 1 && q.opts.every(o => o.body.length)); }
      else { assert.ok(MISSIONS[st.id], st.id); played.push(st.id); for (const k in st.cues) assert.ok(['start', 'push', 'half', 'late', 'win', 'lose'].includes(k), k); }
    }
  }
  assert.deepEqual([...played].sort(), [...IDS].sort(), 'every mission is played exactly once');
  for (const f of readdirSync(asset('m'))) {
    const m = decodeModel(new Uint8Array(inflateRawSync(readFileSync(asset(`m/${f}`)))));
    assert.ok(m.meshes.length && m.meshes[0].index.length > 30, f);
    if (f !== 'rocks.bin') assert.ok(m.marks.radius > 0, f);
  }
  for (const f of readdirSync(game('js/scenes'))) {
    const code = src(`scenes/${f}`);
    for (const [, list] of code.matchAll(/need\(\[([^\]]*)\]/g)) for (const [, n] of list.matchAll(/'(\w+)'/g)) assert.ok(existsSync(asset(`m/${n}.bin`)), n);
    for (const [, list] of code.matchAll(/pbrSets\(([^)]*)\)/g)) for (const [, n] of list.matchAll(/'(\w+)'/g)) for (const k of 'anh') assert.ok(existsSync(asset(`t/${n}_${k}.webp`)), n);
  }
  for (const d of Object.values(MISSIONS)) { assert.ok(ENGINES[d.kind] && FAMILY[d.kind]); if (d.ship) assert.ok(existsSync(asset(`m/${d.ship}.bin`))); }
});

test('every mission can be won, and its panel, marks and sounds hold together', () => {
  const cues = Object.fromEntries(ALL.flatMap(s => s.steps.filter(st => st.cues).map(st => [st.id, Object.keys(st.cues)])));
  for (const id of IDS) {
    const m = createMission(id), heard = new Set(); let n = 0;
    for (const dev of ['keys', 'touch', 'pad']) assert.ok(controlsFor(m, dev, DEFAULT_KEYS).length > 10);
    while (!m.over && m.t < 900) {
      m.step(1 / 30, m.drive(1 / 30));
      for (const e of m.events.splice(0)) {
        if (e.type === 'cue') heard.add(e.name);
        if (e.type === 'bark' && !e.g.startsWith('deal.')) assert.ok(BARKS[e.g], `no bark ${e.g}`);
        for (const [s] of cuesFor(e)) assert.ok(sounds.has(s), `no sound ${s}`);
      }
      if (n++ % 45) continue;
      const h = m.hud(); assert.equal(typeof h.goal, 'string'); assert.ok(!/NaN|undefined|Infinity|\[object/.test(JSON.stringify(h)), `${id}: ${JSON.stringify(h).slice(0, 300)}`);
      for (const k of [...(h.meters || []), ...(h.goals || [])]) assert.ok(k.v >= 0 && k.v <= 1, `${id} ${k.label}`);
      for (const k of m.marks()) assert.ok(Number.isFinite(k.x + k.y + k.z), `${id} mark`);
      const p = m.pose(); assert.ok(Number.isFinite(p.x + p.y + p.z + p.yaw)); assert.ok(m.progress >= 0 && m.progress <= 1);
    }
    assert.equal(m.state, 'won', `${id}: ${m.why}`);
    assert.ok(m.stars >= 1 && m.stars <= 3 && m.score >= T.scoreBase && m.score <= C.LIMITS.best);
    for (const k of cues[id]) if (k !== 'win' && k !== 'lose') assert.ok(heard.has(k), `${id} never says its ${k} line`);
  }
});

test('missions stay winnable on other seeds and difficulties', () => {
  for (const id of IDS) for (const [difficulty, seed] of [['story', 5], ['normal', 77], ['hard', 9]]) {
    const m = autoplay(id, { difficulty, seed }); assert.equal(m.state, 'won', `${id} on ${difficulty}: ${m.why}`);
  }
});

test('random play never breaks a mission', () => {
  for (const id of IDS) {
    const m = createMission(id, { seed: 3 }), r = rng(11); let inp = IDLE;
    for (let i = 0; i < 30 * 120 && !m.over; i++) {
      if (i % 10 === 0) {
        inp = I({ x: r.range(-1, 1), y: r.range(-1, 1), a: r() < 0.5, b: r() < 0.3, c: r() < 0.3, aP: r() < 0.5, bP: r() < 0.3, press: r() < 0.4, aim: r() < 0.5 ? { x: r.range(-1, 1), y: r.range(-1, 1) } : null, touch: r() < 0.5, auto: true });
        const h = m.hud(), A = (h.actions || []).filter(a => !a.off), K = m.marks().filter(k => k.id !== undefined);
        if (A.length && r() < 0.7) { const a = r.pick(A); m.act(a.id, a.arg); }
        else if (K.length) m.pick(r.pick(K).id);
        if (h.tabs?.length && r() < 0.3) { const t = r.pick(h.tabs); if (!t.off) { if (t.act) m.act(t.act, t.id); else m.pick(t.id); } }
      }
      m.step(1 / 30, i % 10 ? { ...inp, aP: false, bP: false, press: false } : inp); m.events.length = 0;
      assert.ok(m.progress >= 0 && m.progress <= 1, id);
    }
    assert.ok(!/NaN|undefined/.test(JSON.stringify(m.hud())), id);
    if (m.state === 'lost') assert.ok(m.why.length > 5, id);
  }
});

test('the whole book can be played from start to finish', () => {
  let d = C.blank(), said = 0;
  for (const s of ALL) {
    const g = new Story(s, { bot: true, talkS: 0.05, flow: 0.1, barks: BARKS }); g.start();
    for (let i = 0; i < 30 * 1200 && !g.done; i++) { g.step(1 / 30); said += g.events.filter(e => e.type === 'line' || e.type === 'speak').length; g.events.length = 0; }
    assert.ok(g.done, s.key); assert.equal(g.results.length, SCENES[s.i].play.length, s.key);
    for (const r of g.results) d = C.award(d, r.id, r.stars, r.score);
    d = C.record(d, s.i);
  }
  assert.ok(C.validSave(d)); assert.equal(C.countDone(d), SCENES.length); assert.ok(C.allStars(d) > IDS.length * 2); assert.ok(said > 900);
  assert.equal(C.chapterDone(d, CHAPTERS[0]), CHAPTERS[0].scenes.length);
});

test('saves are validated', () => {
  assert.ok(C.validSave(C.blank())); assert.ok(!C.started(C.blank())); assert.ok(C.started(C.bookmark(C.blank(), 0, 0, 2)));
  for (const bad of [null, [], {}, { ...C.blank(), at: -1 }, { ...C.blank(), x: 1 }, { ...C.blank(), stars: '9' }, { ...C.blank(), done: [1] }]) assert.ok(!C.validSave(bad));
  let d = C.award(C.award(C.blank(), 'tub', 3, 2000), 'tub', 1, 1e9);
  assert.equal(C.starsOf(d, 'tub'), 3); assert.equal(d.best, C.LIMITS.best); assert.ok(C.validSave(d));
  d = C.record(d, 70); assert.ok(C.isDone(d, 70) && !C.isDone(d, 69)); assert.equal(C.resumeAt(d), 71);
  assert.equal(C.recordFree(C.recordFree(d, 50), 20).free, 50); assert.match(C.describe(d), /1\/84/);
});

test('dialogue waits for the voice, advances, branches and skips', () => {
  const g = story('1.skywatch', { voiceLen: () => 3 }), first = g.line;
  assert.equal(g.dur, 3 + T.lineGapS);
  run(g, 3); assert.equal(g.line, first); run(g, 0.5); assert.notEqual(g.line, first);
  g.auto = false; const held = g.line; run(g, 10); assert.equal(g.line, held);
  g.skip(); assert.equal(g.mode, 'play'); assert.equal(g.phase, 'brief'); assert.ok(!g.events.some(e => e.type === 'line'));
  const k = story('2.porch', { auto: false }); k.skip(); assert.ok(k.ask);
  run(k, 5); assert.ok(k.ask); assert.ok(!k.choose(9));
  const want = k.ask.opts[1].body[0]; assert.ok(k.choose(1)); assert.equal(k.line, want);
  const s = story('1.tribute'); s.skip(); assert.equal(s.set, 'warroom');
});

test('a mission briefs, speaks, ends, retries more gently and carries on', () => {
  const g = story('2.woods', { voiceLen: () => 1 }, 1);
  run(g, 2); assert.equal(g.m.t, 0, 'nothing moves behind the briefing');
  g.go(); run(g, 0.1); assert.ok(g.cue && g.events.some(e => e.type === 'speak'));
  const hurt = g.m.hurt; g.m.lose('Test'); run(g, T.retryDelayS + 0.1); assert.equal(g.phase, 'over');
  g.retry(); assert.equal(g.phase, 'go'); assert.ok(g.m.hurt < hurt);
  assert.ok(createMission('firewood', { tries: 99 }).hurt >= 1 - T.retryEaseMax - 1e-9);
  g.m.win(1); run(g, T.outroS - 0.2); assert.equal(g.phase, 'outro'); run(g, 0.4); assert.equal(g.phase, 'over');
  g.proceed(); assert.equal(g.mode, 'talk'); assert.equal(g.results[0].stars, 3);
});

test('play resumes from a bookmark anywhere in the story', () => {
  for (const s of ALL) s.steps.forEach((st, i) => {
    const g = new Story(s, { auto: false }); g.start(i);
    if (st.k === 'talk') { g.advance(); g.advance(); if (g.mode !== 'talk' || g.si !== i) return; }
    const b = g.bookmark, h = new Story(s, { auto: false }); h.start(b.step, b.line);
    assert.equal(h.line, g.line, s.key); assert.equal(h.set, g.set, s.key); assert.equal(h.m?.id, g.m?.id);
  });
});

test('negotiation rewards reading the other side', () => {
  const press = stance => { const m = createMission('deal1'); m.p.stance = stance; const o = m.p.offer; m.act('press'); return [m.p.offer - o, 100 - m.p.patience]; };
  const [g1, c1] = press('eager'), [g2, c2] = press('proud'); assert.ok(g1 > g2 * 2 && c1 < c2);
  const m = createMission('deal1'); m.lev = 0;
  assert.ok(!m.act('bluff')); assert.ok(!m.act('close')); assert.ok(m.events.some(e => e.type === 'deny'));
  m.act('read'); assert.ok(m.p.known && m.lev > 0);
  m.p.patience = 50; m.act('give'); assert.ok(m.p.patience > 50);
  const brute = createMission('deal1'); for (let i = 0; i < 40; i++) { brute.p.stance = 'proud'; brute.act('press'); } assert.equal(brute.state, 'lost');
});

test('markets: small lots warm the room, samples raise prices, haste draws notice', () => {
  const a = createMission('auction'); a.act('size', 1); a.act('reserve', 0); a.act('open'); run(a, 20, IDLE, 20); assert.ok(a.heat > 1 && a.total > 0);
  const h = createMission('market1'), d = h.d[1], p0 = h.price(d); h.pick(1); h.act('sample'); assert.ok(h.price(d) > p0);
  h.act('dump'); assert.ok(d.glut > 0 && h.cash > 0);
  const l = createMission('land'); const c = l.p.find(p => p.kind === 'corp'); l.pick(c.i); l.act('buy'); assert.ok(c.own && l.heat > 0);
  l.act('next'); assert.ok(!l.p[l.sel].own); const heat = l.heat; l.act('wait'); assert.ok(l.heat < heat);
});

test('industry: beams melt rock, tugs haul it, sales move prices', () => {
  const m = createMission('industry1'), r = m.rocks[0]; r.beams = r.tugs = 0; for (const q of m.rocks) q.beams = q.tugs = 0;
  m.pick('r0'); m.act('beam', 1); m.act('beam', 1); m.act('tug', 1);
  run(m, 40, IDLE, 20); assert.ok(r.molten && r.mass < r.max); assert.equal(r.beams, 1, 'one beam keeps it liquid');
  m.res.metal = 200; const p = m.price.metal, cr = m.res.cr; m.act('sell', 'metal'); assert.ok(m.price.metal < p && m.res.cr > cr);
  m.res.cr = 5000; m.res.pgm = 50; const b = m.beams; m.act('build', 'mirrors'); assert.equal(m.beams, b); m.act('build', 'collector'); assert.equal(m.beams, b + 1);
  m.res.cr = 0; assert.ok(!m.act('build', 'tug'));
});

test('the Open Frontier runs a full shift and answers shared raids', () => {
  const m = createMission('free', { seed: 4 }); m.shared = {}; m.raidT = 1; run(m, 5, IDLE, 20); assert.equal(m.raiders.length, 0);
  m.callRaid(1); run(m, 0.5, IDLE, 20); assert.ok(m.raiders.length > 0);
  m.act('give'); assert.ok(m.events.some(e => e.type === 'given'));
  m.win(1); assert.ok(!m.over); m.act('end'); assert.ok(!m.over); m.act('end'); assert.equal(m.state, 'won'); assert.equal(m.score, m.worth);
  const full = autoplay('free', { seed: 2, hz: 15 }); assert.ok(full.t >= 479 && full.score > 10000 && full.score <= C.LIMITS.free);
});

test('forge work forgives a brief slip and warns before a gust', () => {
  const t = createMission('peel'); t.cx = -t.tx; t.cy = -t.ty; t.cx = t.tx > 0 ? -0.9 : 0.9;
  run(t, T.forgeGraceS - 0.05, I({ a: true })); assert.equal(t.strain, 0); run(t, 1, I({ a: true })); assert.ok(t.strain > 0);
  const p = createMission('comet'); run(p, 2 - T.forgeGustWarnS + 0.1); assert.ok(p.next); assert.equal(p.stats.Gusts, 0); run(p, T.forgeGustWarnS); assert.equal(p.stats.Gusts, 1);
  const h = createMission('heat1'); run(h, 30, I({ a: true }), 20); assert.ok(h.strain > 0 || h.state === 'lost', 'a still beam overheats');
  const s = createMission('spin'); run(s, 20, I({ a: true }), 20); assert.equal(s.state, 'lost');
  const b = createMission('billiards'); for (let k = 0; k < b.shots.length; k++) { b.k = k; b.setup(); let best = 9; for (let a = -0.26; a < 0.26; a += 0.002) { const q = b.solve(b.mid + a); if (q) best = Math.min(best, Math.abs(Math.atan2(Math.sin(q.out - b.goalA), Math.cos(q.out - b.goalA)))); } assert.ok(best < 0.03, `shot ${k}`); }
});

test('timing windows, buffering and hit stop', () => {
  const c = createMission('firewood'), at = e => { c.ph = 0.5 + e / (c.period / 2); };
  at(T.chopPerfectS * 0.5); c.step(1e-6, I({ aP: true })); assert.equal(c.perfect, 1);
  c.cool = T.inputBufferS * 0.5; c.act('chop'); assert.equal(c.buf, 1); c.buf = 0;
  c.cool = T.inputBufferS * 1.5; c.act('chop'); assert.equal(c.buf, 0);
  c.cool = 0; at(T.chopWindowS * 0.9); c.act('chop'); assert.equal(c.n, 2); assert.equal(c.perfect, 1);
  c.cool = 0; at(T.chopWindowS * 1.2); c.act('chop'); assert.equal(c.n, 2); assert.equal(c.combo, 0);
  const g = story('2.woods', { brief: false }, 1); g.m.ph = 0.5; g.step(1 / 60, I({ aP: true })); assert.equal(g.stop, T.hitStopS);
  const t0 = g.m.t; g.step(1 / 60); assert.equal(g.m.t, t0);
  const v = createMission('vda'); for (const s of v.segs) { s.ph = 0; v.act('lock'); } assert.ok(v.firing && v.controls.aim);
});

test('flight answers quickly at any frame rate', () => {
  const fly = hz => { const m = createMission('ascent'); m.rocks = []; run(m, 0.25, I({ x: 1 }), hz); assert.ok(Math.abs(m.p.vyaw) > T.flyTurnRadS * 0.85); run(m, 1, I({ x: 1, a: true }), hz); return m.p; };
  const a = fly(30), b = fly(144); assert.ok(Math.abs(a.yaw - b.yaw) < 0.06 && Math.hypot(a.x - b.x, a.z - b.z) < 12);
  assert.deepEqual(shapeStick(0.1, 0.05), [0, 0]); assert.ok(Math.abs(shapeStick(1, 0)[0] - 1) < 1e-9);
});

test('flight combat: mercy, dodge, telegraph and rate of fire', () => {
  const m = createMission('tub');
  m.damage(10); m.damage(10); assert.equal(m.hp, 90, 'mercy after a hit');
  run(m, T.flyMercyS + 0.05); m.step(1 / 60, I({ bP: true })); m.damage(10); assert.equal(m.hp, 90, 'safe while dodging');
  run(m, T.flyDodgeCdS - T.inputBufferS / 2); m.step(1 / 60, I({ bP: true })); run(m, T.inputBufferS); assert.ok(m.dodge > 0, 'an early dodge is remembered');
  m.hp = 20; m.dodge = 0; m.mercy = 0; m.damage(50); assert.equal(m.hp, 5, 'the last sliver holds once');
  const n = createMission('tub'); let warned = -1, fired = -1;
  while (fired < 0 && n.t < 10) { n.step(1 / 60); for (const e of n.events.splice(0)) { if (e.type === 'telegraph') warned = n.t; if (e.n === 'enemyfire') fired = n.t; } }
  assert.ok(warned > 0 && fired - warned > T.flyTelegraphS - 0.05);
  n.step(1 / 60, I({ a: true })); n.step(1 / 60, I({ a: true })); assert.equal(n.ammo, n.def.ammo - 1);
});

test('battle: focus beats idling, heat locks arrays, Troy fires', () => {
  const burn = focus => { const m = createMission('sapl1'); m.wave = 99; const e = m.spawn('cruiser', 0, -300); if (focus) m.pick(e.i); run(m, 3, IDLE, 30); return e.shMax - e.sh; };
  assert.ok(burn(true) > burn(false) * 1.8);
  const m = createMission('sapl1'); m.spawn('dread', 0, -400).sh = 1e6;
  run(m, 1 / T.cmdHeatPerS + 0.5, IDLE, 20); assert.ok(m.arrays.some(a => a.lock > 0));
  assert.ok(m.act('vent')); assert.ok(m.arrays.every(a => a.lock === 0)); assert.ok(!m.act('vent'));
  m.spawn('raider'); m.act('next'); const f = m.focus; m.act('next'); assert.ok(f && m.focus !== f);
  const t = createMission('troy'), e = t.spawn('dread', 0, -300); t.act('lance'); run(t, 1, IDLE, 30); assert.ok(e.hp < e.max, 'the lance pierces shields'); assert.ok(!t.act('lance'));
});

test('operations: cover hides a crew and strikes are announced', () => {
  const m = createMission('smuggle'), u = m.u, e = m.eyes[0]; Object.assign(e, { x: u.x, z: u.z, wait: 99 });
  m.act('hide'); run(m, 1); assert.equal(u.seen, 0); m.act('hide'); run(m, 1); assert.ok(u.seen > 0.2);
  const s = createMission('evade'); run(s, 3.1); if (s.strikes.length) assert.ok(s.strikes[0].t > T.opsStrikeWarnS - 0.2);
});

test('survey and engineering puzzles are solvable and never strand the player', () => {
  for (const id of IDS) {
    const m = createMission(id);
    if (m.kind === 'outfit') for (let k = 0; k < m.def.plans.length; k++) { m.k = k; m.load(); assert.ok(m.sol, `${id} plan ${k}`); assert.ok(m.met() < Object.keys(m.bp.need).length, `${id} plan ${k} starts solved`); }
    if (m.kind === 'route') for (let k = 0; k < m.def.levels.length; k++) {
      m.k = k; m.load(); const used = new Set();
      for (const l of m.lines) { assert.equal(l.sol[0], l.a); assert.equal(l.sol.at(-1), l.b); assert.ok(m.turns(l.sol) >= m.bends); l.sol.forEach((c, i) => { assert.ok(!used.has(c) && !m.block.has(c)); used.add(c); if (i) assert.ok(m.adj(l.sol[i - 1], c)); }); }
    }
  }
  const o = createMission('refit'); o.act('fit', 1); o.act('undo'); assert.equal(o.pickd[0], 0); assert.ok(!o.act('test'));
  const l = createMission('research'), need = new Set([...l.closure(l.key), l.key.i]);
  for (let i = 0; i < 60 && !l.over; i++) { const q = l.L.filter(q => l.can(q) && q.cost <= l.pts).sort((a, b) => need.has(a.i) - need.has(b.i))[0]; if (q) l.act('go', q.i); else l.act('rest'); }
  assert.ok(l.over, 'wandering off ends one way or the other');
  const t = createMission('track'); [t.cx, t.cy] = t.truth(t.k); t.act('look'); assert.equal(t.errs.length, 1); assert.ok(!t.act('look'));
});

test('help from other crews strengthens every kind of mission', () => {
  for (const id of IDS) { const m = bot(createMission(id), 3); const g = m.boost; m.aid(); assert.ok(m.boost > g); bot(m, 2); m.hud(); }
});

test('quality scales down for weaker devices', () => {
  for (let i = 1; i < LEVELS.length; i++) for (const k of ['maxPx', 'pom', 'vol', 'dof', 'fx', 'shadow']) assert.ok(QUALITY[LEVELS[i]][k] >= QUALITY[LEVELS[i - 1]][k], k);
  assert.ok(QUALITY.low.pom > 0); assert.ok(DIFFICULTY.story.hurt < 1 && DIFFICULTY.hard.hurt > 1);
});

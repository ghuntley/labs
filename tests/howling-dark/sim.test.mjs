import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { source, compile, lines, plain, EMOTIONS, VERBS, PROPS, CUES } from './compile.mjs';
import { CHAPTERS, ACTS, VERB_NAMES, blank, validSave, record, checkpoint, isDone, countDone, resumeAt, resumeStep, leading, resumeMark, started, renownFor } from '../../games/howling-dark/js/campaign.js';
import { Game, NO_INPUT, FIGHTS, MEET, STATS, foesOf, castOf, beats } from '../../games/howling-dark/js/sim.js';
import { TALENTS, ALL_TALENTS, ARTS, MAX_RANK, rankAt, rankOf, points, learn, autoBuild, perks, spent } from '../../games/howling-dark/js/rpg.js';
import { Struggle, Steady, Cipher, Chart, Glyph, Druaja, Deduce, BOARDS } from '../../games/howling-dark/js/trials.js';
import { arenaChapter, wave } from '../../games/howling-dark/js/arena.js';
import { rng } from '../../games/howling-dark/js/util.js';
import { Bot } from '../../games/howling-dark/js/bot.js';
import { T, DIFFICULTY, FOES } from '../../games/howling-dark/js/tuning.js';
import { CAST, BEARING, CLUES, STANCE, GESTURE, guise, heroBody } from '../../games/howling-dark/js/cast.js';
import { PLACES, buildLayout } from '../../games/howling-dark/js/places.js';
import { TRACKS } from '../../games/howling-dark/js/tracks.js';
import { inflate, decode } from '../../games/howling-dark/js/pack.js';

const asset = f => new URL(`../../games/howling-dark/assets/${f}`, import.meta.url);
const make = (n, step = 0, o = {}) => new Game(CHAPTERS[n - 1], { instant: true, step, ...o });
const through = g => { for (let i = 0; i < 50 && g.talk; i++) { g.skipTalk(); if (g.line?.menu) g.choose(g.line.opts.findIndex(o => !o.locked && !o.used && (o.c.ok ?? true))); } return g; };
const act = (n, step = 0, o) => { const g = through(make(n, step, o)); g.events.length = 0; return g; };
const run = (g, sec, inp = NO_INPUT, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.step(1 / hz, typeof inp === 'function' ? inp(g) : inp); };
const I = o => ({ ...NO_INPUT, ...o });
function play(g, limit = 600, hz = 30, o) {
  const b = new Bot(g, o);
  for (let i = 0; i < limit * hz && !g.done && !g.failed; i++) { g.step(1 / hz, b.think(1 / hz)); g.events.length = 0; }
  return g;
}
const steps = CHAPTERS.flatMap(c => c.steps.map((s, i) => ({ ...s, n: c.n, i })));
const first = (k, f = () => true) => steps.find(s => s.k === k && f(s));
const at = (k, f, o) => { const s = first(k, f); return act(s.n, s.i, o); };
const meet = (k, f, o) => { const s = first(k, f); const g = make(s.n, s.i, o); g.visit(g.marks[0]); for (let i = 0; i < 20; i++) { g.skipTalk(); if (g.line?.menu !== 'choice') break; g.choose(g.line.opts.findIndex(o => !o.locked)); } return g; };
const bit = id => TALENTS.find(t => t.id === id).bit;
// An open fight with one passive foe in reach.
function spar(o, type = 'som') {
  const g = act(5, 0, o); g.allies = []; g.waveT = 99;
  const f = g.spawnFoe(type, 0, 1); f.cd = 99; f.hp = f.maxHp = 500; Object.assign(f, { x: g.p.x, z: g.p.z - 1.5, yaw: 0 });
  return { g, f };
}

test('story.js matches its sources', () => assert.ok(readFileSync(new URL('../../games/howling-dark/js/story.js', import.meta.url), 'utf8') === source(), 'run node tests/howling-dark/compile.mjs'));

test('all eighty chapters and every page of the book have a place', () => {
  assert.equal(CHAPTERS.length, 80);
  const pages = new Set();
  CHAPTERS.forEach((c, i) => {
    assert.equal(c.n, i + 1); assert.ok(c.title && c.sum && c.steps.length, c.title);
    for (const s of c.steps) { assert.ok(s.pg[0] >= c.pages[0] && s.pg[1] <= c.pages[1] && s.pg[0] <= s.pg[1], `${c.n}: ${s.o}`); for (let p = s.pg[0]; p <= s.pg[1]; p++) pages.add(p); }
  });
  for (let p = 1; p <= 656; p++) assert.ok(pages.has(p), `page ${p} is missing`);
  assert.equal(Math.max(...pages), 656);
  assert.equal(ACTS[0].from, 0); assert.equal(ACTS.at(-1).to, 80);
  ACTS.forEach((a, i) => i && assert.equal(a.from, ACTS[i - 1].to));
});

test('steps are well formed and their assets exist', async () => {
  const clips = decode(await inflate(readFileSync(asset('anim.bin')))).meta.clips;
  const models = new Set(['shard', 'mote', 'highmatter', 'ceramic', 'stunner', 'practice', 'lance', 'baton', 'hand', 'chair', 'eyedrone', 'spider', 'spiderleg', 'spiderfoot', 'brethren', 'nahute', 'segment']);
  for (const s of steps) {
    const at = `${s.n}.${s.i} ${s.k}`;
    assert.ok(VERB_NAMES[s.k] && s.o && s.at, at); assert.ok(PLACES.includes(s.env), at);
    assert.ok(existsSync(asset(`cast/${heroBody(s.play || 'hadrian', s.n)}.bin`)), at);
    for (const f of foesOf(s)) assert.ok(FOES[f], at);
    if (MEET.has(s.k) || ['chase', 'defend', 'follow'].includes(s.k)) assert.ok(castOf(s).includes(s.a[0]), at);
    if (s.k === 'ask') assert.ok(+s.a[1] >= 1 && +s.a[1] <= s.items.length && s.items.length <= 5, at);
    if (s.k === 'deduce') assert.ok(s.items.some(i => i.ok) && s.items.every(i => !i.ok || i.pair.length === 2), at);
    if (s.items) assert.ok(s.items.length <= 15, at);
    for (const x of [...s.pre, ...s.post]) if (x.c) assert.ok(x.v && x.c.filter(c => !c.need).length >= 2, at);
    if (s.k === 'debate') assert.ok(s.items.filter(i => i.ok).length >= +s.a[1] && s.items.length <= 6, at);
    if (s.k === 'quiz') for (const q of s.items) assert.ok(q.c.some(c => c.ok) && q.c.length >= 2 && q.c.length <= 6, at);
    if (s.k === 'search') assert.ok(s.items.length > 0, at);
    for (const x of [...s.pre, ...s.post]) if (x.c) assert.ok(x.c.length >= 2 && x.c.length <= 6 && x.q, at);
    for (const id of castOf(s)) { const b = guise(id, s.n, s.env).body; if (b) assert.ok(existsSync(asset(`cast/${b}.bin`)), b); }
  }
  for (const id of PLACES) {
    const L = buildLayout(id);
    assert.ok(TRACKS[L.music], id);
    for (const it of L.items) if (!it.prim) models.add(it.m);
    for (const m of L.movers) models.add(m.m);
    for (const e of L.extrasCast) { assert.ok(CAST[e.id], e.id); if (e.idle) assert.ok(clips[e.idle], e.idle); }
    for (const p of [L.spawn, ...L.stops]) { const q = L.confine({ ...p }, 0.4); assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < 0.05, `${id}: blocked stop`); }
  }
  for (const c of Object.values(CAST)) {
    if (c.body) for (const x of ['.bin', '.webp', '_n.webp']) assert.ok(existsSync(asset(`cast/${c.body}${x}`)), c.body);
    if (c.arm) models.add(c.arm); if (c.model) models.add(c.model); if (c.idle) assert.ok(clips[c.idle], c.idle);
  }
  for (const c of [...Object.values(BEARING), ...Object.values(STANCE), ...Object.values(GESTURE)]) assert.ok(clips[c], c);
  for (const p of PROPS) if (p !== 'memory') models.add(CLUES[p]);
  for (const c of CUES) assert.ok(STANCE[c] || GESTURE[c] || ['lie', 'fall', 'rise', 'stand', 'draw', 'sheathe', 'enter', 'leave'].includes(c), c);
  for (const v of VERBS) assert.ok(VERB_NAMES[v], v);
  for (const c of CHAPTERS) assert.ok(c.lore.length < 30 && c.steps.length < 64);
  for (const m of models) assert.ok(existsSync(asset(`kit/${m}.bin`)), m);
  for (const t in TRACKS) assert.ok(existsSync(asset(`audio/${t}.mp3`)), t);
});

test('every line of narration and dialogue is directed and voiced', () => {
  for (const k of ['mercy', 'guile', 'valor', 'none']) assert.ok(CHAPTERS.at(-1).end[k].v, k);
  for (const c of compile()) {
    const vo = CHAPTERS[c.n - 1].vo, size = statSync(asset(`voice/${String(c.n).padStart(2, '0')}.bin`)).size;
    assert.ok(vo, `chapter ${c.n} has no voices`);
    for (const l of lines(c)) {
      assert.ok(CAST[l.w], l.w); assert.ok(EMOTIONS.includes(l.e), l.e); assert.ok(/[.?!]["']?$/.test(plain(l.t)), `unfinished: ${l.t}`);
      const e = vo[l.v]; assert.ok(e, `${c.n}: "${l.t}" is not voiced`);
      assert.ok(e[0] >= 0 && e[1] > 200 && e[0] + e[1] <= size && e[2] > 150 && e[2] < 40000, `${c.n}: ${l.t}`);
    }
  }
});

test('the whole book can be played from start to finish', () => {
  let save = blank(), found = 0;
  for (const c of CHAPTERS) {
    const g = play(new Game(c, { instant: true, talents: save.tal, rank: rankOf(save.total), art: ARTS[c.i % 3].id, virtues: save }), 900, 30, { lore: true, wrong: true });
    assert.ok(g.done, `chapter ${c.n} stopped at ${g.si} (${g.kind}): ${g.failed || 'timeout'}`);
    assert.ok(g.score >= T.scoreClear && g.score <= T.maxScore); found += g.stats.lore;
    save = record(save, c.i, g.score, g.stats); save.tal = autoBuild(save.total, save.tal, leading(save) || 'valor');
    assert.ok(validSave(save));
  }
  assert.ok(found > CHAPTERS.reduce((n, c) => n + c.lore.length, 0) * 0.9, 'memories lie within reach');
  assert.equal(countDone(save), 80); assert.equal(resumeAt(save), 79); assert.ok(leading(save));
  assert.equal(rankOf(save.total), MAX_RANK, 'a full life reaches the last rank'); assert.ok(rankAt(MAX_RANK) > save.total * 0.6, 'but not too soon');
});

test('fights can be won on every difficulty', () => {
  for (const difficulty of Object.keys(DIFFICULTY)) for (const { n, i } of ['fight', 'defend', 'duel', 'boss', 'survive'].flatMap(k => steps.filter(s => s.k === k).filter((s, j, a) => j === 0 || j === a.length - 1).slice(0, k === 'fight' ? 2 : 1))) {
    const g = make(n, i, { difficulty }), b = new Bot(g);
    for (let k = 0; k < 200 * 30 && g.si === i && !g.failed; k++) { g.step(1 / 30, b.think(1 / 30)); g.events.length = 0; }
    assert.ok(!g.failed && (g.si > i || g.done), `${n}.${i} on ${difficulty}: ${g.failed || 'timeout'}`);
  }
});

test('doing nothing loses dangerous steps, and the doomed duel always ends', () => {
  for (const { n, i } of ['fight', 'defend', 'duel', 'boss'].map(k => first(k))) { const g = act(n, i); run(g, 150, NO_INPUT, 30); assert.ok(g.failed, `${n}.${i}`); assert.ok(!g.done); }
  const s = first('doom'), g = act(s.n, s.i); run(g, T.doomS + 2, NO_INPUT, 30);
  assert.ok(!g.failed && (g.si > s.i || g.phase === 'post' || g.done));
});

test('saves are validated', () => {
  assert.ok(validSave(blank()));
  const s = record(blank(), 40, 1200, { lore: 2, guile: 3 });
  assert.ok(isDone(s, 40) && !isDone(s, 39)); assert.equal(s.at, 41); assert.equal(leading(s), 'guile');
  const c = checkpoint(s, 41, 2, { mercy: 1 }); assert.equal(resumeStep(c), 2); assert.equal(c.mercy, 1); assert.ok(isDone(c, 40));
  assert.ok(!started(blank()) && started(checkpoint(blank(), 0, 0)));
  for (const bad of [null, [], { ...s, x: 1 }, { ...s, mark: [1, 2] }, { ...s, tal: 1 << 15 }, { ...s, art: 3 }, { ...s, at: -1 }, { ...s, best: 1e9 }, { ...s, done: [1] }, { ...s, lore: 1.5 }]) assert.ok(!validSave(bad));
});

test('dialogue advances by itself, waits for the voice and stops for choices', () => {
  const o = steps.find(s => s.k === 'here' && s.pre.length > 2 && s.pre[0].v && !s.pre[0].c && s.pre[1].v && !s.pre[1].c);
  const g = make(o.n, o.i); assert.ok(g.talk);
  const z = g.p.z; run(g, 0.5, I({ mz: 1 })); assert.equal(g.p.z, z);
  g.hold = true; run(g, g.talk.len + 1); assert.equal(g.talk.i, 0, 'a spoken line is never cut short');
  g.hold = false; run(g, 0.1); assert.ok(!g.talk || g.talk.i === 1);
  const m = make(o.n, o.i, { auto: false }); run(m, 30); assert.equal(m.talk.i, 0);
  const s = steps.find(s => s.pre.some(x => x.c && !x.c[0].need) && !MEET.has(s.k));
  const q = make(s.n, s.i); q.skipTalk(); assert.equal(q.line.menu, 'choice');
  run(q, 20); q.advance(); assert.equal(q.line.menu, 'choice');
  const v = q.line.opts[0].g; q.choose(0); assert.equal(q.stats[v], 1);
});

test('an opening aside is heard however the chapter begins', () => {
  for (const c of CHAPTERS.filter(c => c.open).filter((c, i) => i % 6 === 0)) {
    const g = new Game(c, { instant: true }), b = new Bot(g); let heard = false;
    for (let i = 0; i < 200 * 30 && !heard && !g.done; i++) { g.step(1 / 30, b.think(1 / 30)); heard = g.events.some(e => e.l?.v === c.open.v); g.events.length = 0; }
    assert.ok(heard, `chapter ${c.n}`);
  }
});

test('what is left unsaid on arrival is said before going on', () => {
  const s = first('go', s => s.mid?.length > 1), g = act(s.n, s.i);
  run(g, 1.5); assert.ok(g.bark); const now = g.bark; g.events.length = 0;
  g.visit(g.marks[0]);
  assert.equal(g.line, now); assert.ok(g.talk.t > 0.3 && g.events.find(e => e.type === 'line').again, 'the line under way carries on');
  assert.ok(g.talk.q.includes(s.mid.at(-1)));
  const h = new Game(g.ch, { step: g.si, resume: resumeMark(checkpoint(blank(), g.ch.i, g.si, {}, g.snapshot())) }); h.enter();
  assert.equal(h.line, now);
  // a memory found just before the end of a chapter is still heard
  for (const c of CHAPTERS.filter((_, i) => i % 10 === 3)) {
    const w = new Game(c, { instant: true }), b = new Bot(w, { lore: true }), got = new Set(), heard = new Set();
    for (let i = 0; i < 600 * 30 && !w.done; i++) { w.step(1 / 30, b.think(1 / 30)); for (const e of w.events) { if (e.type === 'lore') got.add(e.l.v); else if (e.l?.v) heard.add(e.l.v); } w.events.length = 0; if (w.failed) w.retry(); }
    for (const v of got) assert.ok(heard.has(v), `chapter ${c.n}`);
  }
});

test('debates and quizzes forgive wrong answers', () => {
  const d = meet('debate', s => s.a[1] === '2'); assert.equal(d.line.menu, 'debate');
  const bad = d.line.opts.findIndex(o => !o.c.ok); d.choose(bad); d.skipTalk();
  assert.ok(d.line.opts[bad].used); d.choose(bad); assert.equal(d.debate.miss, 1);
  for (let k = 0; k < 6 && d.line?.menu; k++) { d.choose(d.line.opts.findIndex(o => o.c.ok && !o.used)); d.skipTalk(); }
  assert.equal(d.stats.right, 2);
  const q = meet('quiz', s => s.items.length > 1); assert.equal(q.line.menu, 'quiz');
  q.choose(q.line.opts.findIndex(o => !o.c.ok)); q.choose(q.line.opts.findIndex(o => o.c.ok));
  assert.equal(q.stats.right, 0, 'no credit after a wrong guess'); assert.equal(q.quiz, 1);
});

test('virtues carry into play', () => {
  assert.equal(make(5, 0, { virtues: { mercy: 10 } }).p.maxHp, T.playerHp + 10 * T.mercyHp);
  assert.ok(at('focus', undefined, { virtues: { guile: 10 } }).focus.win > at('focus').focus.win);
});

test('focus timing and its safety net', () => {
  const many = s => +s.a[0] > 1;
  const hit = off => { const g = at('focus', many); g.focus.t = T.focusPeriodS * 0.75 + off; g.step(1e-6, I({ actP: true })); return [g.focus.got, g.stats.perfect]; };
  assert.deepEqual(hit(0), [1, 1]); assert.deepEqual(hit(T.focusWindowS - 0.02), [1, 0]); assert.deepEqual(hit(-T.focusWindowS - 0.03), [0, 0]);
  const g = at('focus', many);
  for (let i = 0; i <= T.focusMisses; i++) { g.focus.t = 0.1; g.step(1e-3, I({ actP: true })); }
  assert.equal(g.focus.got, 1);
});

test('movement is quick to start, quicker to stop and independent of frame rate', () => {
  const walk = () => at('go', s => s.env === 'arslan');
  const d = [30, 60, 144].map(hz => { const g = walk(); const z = g.p.z; run(g, 1, I({ mz: 1 }), hz); return z - g.p.z; });
  assert.ok(Math.max(...d) - Math.min(...d) < 0.15, d.join());
  const g = walk(); run(g, T.accelS + 0.02, I({ mz: 1 })); assert.ok(g.p.speed > T.runMps * 0.8);
  run(g, T.stopS + 0.03); assert.equal(g.p.speed, 0);
});

test('actions buffer briefly and the buffer clears on pause and death', () => {
  const g = act(5); g.step(1 / 60, I({ dodgeP: true })); assert.equal(g.p.act, 'roll');
  run(g, T.rollS + T.rollCooldownS - 0.1); g.step(1 / 60, I({ dodgeP: true })); const k = g.p.key; run(g, 0.2); assert.ok(g.p.key > k && g.p.act === 'roll');
  g.step(1 / 60, I({ dodgeP: true })); run(g, 1); assert.equal(g.p.act, null, 'an early press expires');
  const s = spar({ art: 'tempest' }).g; s.p.resolve = T.resolveMax; s.step(1 / 60, I({ artP: true })); s.step(1 / 60, I({ specialP: true }));
  run(s, 0.6); assert.ok(s.p.cd > 0, 'a shot pressed during an art follows it');
  g.buffer = { c: 'act', t: g.t }; g.clearInput(); assert.equal(g.buffer, null);
  g.buffer = { c: 'act', t: g.t }; g.fail('x'); assert.equal(g.buffer, null);
});

test('strikes chain and land on time', () => {
  const g = act(5); g.waveT = 99; const f = g.spawnFoe('som', 0, 1); f.cd = 99; f.hp = f.maxHp = 500;
  Object.assign(f, { x: g.p.x, z: g.p.z - 1.5 });
  g.step(1 / 60, I({ actP: true })); assert.equal(g.p.combo, 0);
  run(g, T.strikeLeadS + 0.02); assert.equal(f.hp, 500 - T.comboDamage[0]); assert.ok(g.stopT > 0);
  run(g, 0.3); g.step(1 / 60, I({ actP: true })); assert.equal(g.p.combo, 1);
});

test('a parry inside the window opens a riposte; an early one does not', () => {
  const duel = lead => {
    const g = act(5); g.waveT = 99; const f = g.spawnFoe('som', 0, 1); Object.assign(f, { x: g.p.x, z: g.p.z - 1.5, yaw: 0 });
    g.windUp(f, 'cut', g.p); f.stT = f.wind - lead; g.step(1 / 60, I({ altP: true })); run(g, lead + 0.05); return { g, f };
  };
  const good = duel(0.15); assert.equal(good.g.p.hp, 100); assert.ok(good.f.open > 0); assert.equal(good.g.stats.perfect, 1);
  const early = duel(T.parryWindowS + 0.1); assert.ok(early.g.p.hp < 100);
});

test('mercy frames, last stand and perfect dodges', () => {
  const g = act(5);
  assert.ok(g.hurt(500, 'x')); assert.equal(g.p.hp, 1);
  assert.ok(!g.hurt(5, 'x')); g.p.inv = 0; g.p.hp = 100;
  g.tryRoll({ x: 0, z: 0, m: 0 }); assert.ok(!g.hurt(5, 'x'));
  g.perfect(); assert.equal(g.stats.perfect, 1);
  g.p.sinceRoll = 1; g.lastPerfect = -9; g.perfect(); assert.equal(g.stats.perfect, 1);
});

test('only a few foes attack at once', () => {
  for (const s of steps.filter(s => s.k === 'fight').slice(0, 4)) {
    const g = act(s.n, s.i); g.god = true; let most = 0;
    run(g, 15, g => { most = Math.max(most, g.foes.filter(f => !f.D.gun && (f.st === 'wind' || f.st === 'strike')).length); return NO_INPUT; }, 30);
    assert.ok(most > 0 && most <= T.meleeTokens, `${s.n}.${s.i}: ${most}`);
  }
});

test('failure eases the step and any step can be skipped', () => {
  const g = act(5); g.fail('x'); g.retry(); assert.ok(g.ease < 1 && g.fighting && g.p.hp === g.p.maxHp);
  for (let i = 0; i < 20 && !g.done; i++) g.skipStep(); assert.ok(g.done);
  assert.ok(FIGHTS.size === 6);
});

// ------------------------------------------------------------------ growth
test('ranks and talents', () => {
  assert.equal(rankOf(0), 1); assert.equal(rankOf(rankAt(2) - 1), 1); assert.equal(rankOf(rankAt(2)), 2); assert.equal(rankOf(1e9), MAX_RANK);
  assert.equal(TALENTS.length, MAX_RANK - 1); assert.equal(ALL_TALENTS, 32767);
  const xp = rankAt(4);
  assert.equal(learn(0, 0, 'poise'), 0); assert.equal(learn(xp, 0, 'breath'), 0, 'deeper talents need the first');
  let m = learn(xp, 0, 'poise'); m = learn(xp, m, 'breath'); m = learn(xp, m, 'shield');
  assert.equal(spent(m), 3); assert.equal(points(xp, m), 0); assert.equal(learn(xp, m, 'edge'), m);
  for (const g of ['mercy', 'guile', 'valor']) { assert.equal(spent(autoBuild(xp, 0, g)), 3); assert.equal(autoBuild(1e9, 0, g), ALL_TALENTS); }
  assert.ok(perks(ALL_TALENTS).hp > perks(0).hp && perks(ALL_TALENTS).dmg > perks(0).dmg);
  assert.ok(renownFor(blank(), 40) > 0 && renownFor(blank(), 0) === 0 && renownFor(record(blank(), 39, 500), 40) === 500);
  const g = act(5); g.setBuild(bit('poise'), 1, 'quiet'); assert.equal(g.p.maxHp, T.playerHp + 20); assert.equal(g.art.id, 'quiet');
});

test('some answers open only to those who have earned them', () => {
  const s = steps.find(s => !MEET.has(s.k) && s.pre.find(x => x.c)?.c.some(c => c.need)) || steps.find(s => s.pre.find(x => x.c)?.c.some(c => c.need));
  const open = v => { const g = make(s.n, s.i, { virtues: v }); if (MEET.has(s.k)) g.visit(g.marks[0]); g.skipTalk(); return g; };
  const g = open({}), i = g.line.opts.findIndex(o => o.need), o = g.line.opts[i];
  assert.ok(o.locked); g.choose(i); assert.equal(g.line.menu, 'choice');
  const h = open({ [o.g]: o.need }); assert.ok(!h.line.opts[i].locked); h.choose(i); assert.equal(h.stats[o.g], 1);
});

test('questions may be asked in any order and left once enough are heard', () => {
  const g = meet('ask', s => +s.a[1] < s.items.length); assert.equal(g.line.menu, 'ask');
  const need = g.hub.need;
  for (let k = 0; k < need; k++) { assert.ok(!g.line.opts.some(o => o.leave)); g.choose(g.line.opts.findLastIndex(o => !o.used)); g.skipTalk(); }
  g.choose(g.line.opts.findIndex(o => o.leave)); assert.ok(!g.hub);
});

test('insight strikes out a weak argument once', () => {
  const g = meet('debate', undefined, { talents: bit('insight') });
  assert.ok(g.insight()); assert.ok(!g.insight());
  const o = g.line.opts.filter(o => o.used); assert.equal(o.length, 1); assert.ok(!o[0].c.ok);
  assert.ok(!meet('debate').insight());
});

// ------------------------------------------------------------------ combat
test('holding strike gathers a heavy blow that breaks a guard', () => {
  const { g, f } = spar({}, 'brute');
  g.step(1 / 60, I({ actP: true, act: true }));
  run(g, 1, I({ act: true })); assert.equal(g.p.act, 'charge'); assert.ok(g.p.full);
  const hp = f.hp; g.step(1 / 60); assert.ok(g.p.heavy); run(g, 0.2);
  assert.ok(hp - f.hp >= T.heavyDamage - 1); assert.equal(f.st, 'stun');
  const b = spar(); b.g.step(1 / 60, I({ actP: true, act: true })); run(b.g, 0.4, I({ act: true })); run(b.g, 0.1); assert.ok(!b.g.p.heavy, 'an early release does nothing');
});

test('the shield turns gunfire until spent and then recharges', () => {
  const g = act(5); assert.equal(g.absorb(10), 0); assert.equal(g.p.shield, T.shieldHp - 10);
  assert.equal(g.absorb(T.shieldHp), 10); assert.equal(g.p.shield, 0);
  g.waveT = 99; run(g, T.shieldDelayS + 1); assert.ok(g.p.shield > 5);
});

test('each art spends a full measure of resolve', () => {
  for (const a of ARTS) {
    const { g, f } = spar({ art: a.id });
    g.step(1 / 60, I({ artP: true })); assert.ok(g.events.some(e => e.type === 'deny'));
    g.p.resolve = T.resolveMax; g.p.hp = 30; g.step(1 / 60, I({ artP: true }));
    assert.equal(g.p.resolve, 0);
    if (a.id === 'stillness') { assert.ok(Math.abs(g.p.hp - 80) < 1); assert.equal(f.st, 'stun'); }
    if (a.id === 'quiet') { assert.equal(g.foeTime, T.artQuietScale); run(g, T.artQuietS + 0.1); assert.equal(g.foeTime, 1); }
    if (a.id === 'tempest') assert.equal(f.hp, 500 - T.artTempestDamage);
  }
});

test('talents change the fight', () => {
  const { g } = spar({ talents: bit('undying') }); g.p.hp = 10;
  g.hurt(50, 'x'); assert.ok(!g.failed && g.p.hp === 40); g.p.inv = 0; g.p.hp = 10; g.hurt(50, 'x'); assert.ok(g.failed);
  const b = spar({ talents: bit('arc') }), o = b.g.spawnFoe('som', 0, 1); Object.assign(o, { x: b.f.x + 2, z: b.f.z });
  b.g.stun(Math.PI); assert.ok(o.hp < o.maxHp && b.f.hp < 500);
});

test('flurries chain, sweeps and barrages can be dodged', () => {
  const { g, f } = spar(); g.windUp(f, 'flurry', g.p); run(g, f.wind + 0.05); assert.equal(f.st, 'wind'); assert.equal(f.chain, 0);
  const b = spar(); b.g.windUp(b.f, 'sweep', b.g.p); b.f.stT = b.f.wind - 0.1; b.g.step(1 / 60, I({ altP: true })); run(b.g, 0.2); assert.ok(b.g.p.hp < 100, 'sweeps cannot be parried');
  const c = spar(); c.g.windUp(c.f, 'barrage', c.g.p); run(c.g, c.f.wind + 0.05); assert.equal(c.g.hazards.length, 3);
});

test('the Pit sends ever harder waves', () => {
  const r = rng(3);
  for (let n = 1; n < 60; n++) for (const f of wave(n, r).list) assert.ok(FOES[f] && foesOf(arenaChapter().steps[0]).includes(f), f);
  const g = new Game(arenaChapter(), { instant: true }), b = new Bot(g); g.god = true;
  for (let i = 0; i < 200 * 30 && g.pit.n < 3; i++) { g.step(1 / 30, b.think(1 / 30)); g.events.length = 0; }
  assert.equal(g.pit.n, 3); assert.ok(g.score > 0 && !g.done);
});

// ------------------------------------------------------------------ trials
const solve = (t, sec = 60) => { for (let i = 0; i < sec * 30 && !t.done; i++) { const inp = I({}); t.auto(1 / 30, inp); t.step(1 / 30, inp); } return t.done; };

test('every puzzle can be solved', () => {
  for (let seed = 1; seed < 40; seed++) for (const ease of [0.8, 1, 1.6]) {
    assert.ok(solve(new Cipher({ seed, ease })), `cipher ${seed}`);
    const c = new Chart({ seed, ease }); assert.ok(c.best.p.includes(c.beacon)); assert.ok(solve(c), `chart ${seed}`);
  }
  BOARDS.forEach((b, i) => { const d = new Druaja({ board: i }); assert.ok(solve(d), `druaja ${i}`); });
  assert.ok(solve(new Glyph({ seed: 4 })));
  assert.ok(solve(new Struggle(2, {}))); assert.ok(solve(new Steady(2, {})));
  const c = new Chart({ seed: 2 }); c.press(c.goal); assert.equal(c.path.length, 1, 'no skipping ahead');
  const d = new Deduce([{ ok: true, pair: ['a', 'b'], more: [] }, { ok: false, pair: ['c'], more: [] }], {});
  const ix = t => d.clues.findIndex(q => q.t === t);
  d.press(ix('a')); d.press(ix('c')); assert.equal(d.miss, 1); d.press(ix('a')); d.press(ix('b')); assert.ok(d.done);
});

test('trials of the hand ease for those who struggle', () => {
  const s = new Struggle(1, {}); let t = 0;
  while (!s.done && t < 60) { s.step(1 / 30, I({ actP: Math.round(t * 30) % 20 === 0 })); t += 1 / 30; }
  assert.ok(s.done, 'slow pressing still wins in time');
  const k = new Steady(1, {}); const b = k.band; for (let i = 0; i < 20 * 30; i++) k.step(1 / 30, I({})); assert.ok(k.band > b);
});

test('a guide waits for a straggler', () => {
  const g = at('follow', s => s.env === 'arslan'); run(g, 15, NO_INPUT, 30);
  assert.ok(g.guide.wait || g.guide.end); assert.equal(g.phase, 'act');
});

test('staging cues move the cast', () => {
  const g = make(first('here').n, first('here').i);
  g.cue({ cue: 'kneel', who: g.p.who }); assert.equal(g.p.stance, 'kneel'); g.cue({ cue: 'rise', who: g.p.who }); assert.equal(g.p.stance, null);
  g.cue({ fx: 'dark' }); assert.equal(g.dim, 1); g.cue({ fx: 'light' }); assert.equal(g.dim, 0);
  g.cue({ cue: 'fall', who: 'valka' }); assert.equal(g.find('valka').stance, 'down');
  g.cue({ cue: 'leave', who: 'valka' }); assert.ok(!g.find('valka'));
  assert.ok([...beats(steps.flatMap(s => s.pre))].some(b => b.cue));
});

// ------------------------------------------------------------------ bookmarks
test('a bookmark picks up exactly where play stopped', () => {
  const sig = g => [g.si, g.phase, g.line ? (g.line.menu || '') + (g.line.t || g.line.q) : '-', g.marks.filter(m => m.done).length, g.stats.mercy, g.stats.guile, g.stats.valor, g.stats.right, g.stats.lore].join('|');
  const seen = new Set(); let n = 0;
  for (const c of CHAPTERS) {
    const fresh = c.steps.map(s => s.k).filter(k => !seen.has(k)); if (!fresh.length) continue; fresh.forEach(k => seen.add(k));
    const g = new Game(c, { instant: true }), b = new Bot(g, { lore: true, wrong: true }); let last = '';
    for (let i = 0; i < 600 * 30 && !g.done && !g.failed; i++) {
      g.step(1 / 30, b.think(1 / 30)); g.events.length = 0; if (g.done) break;
      const key = `${g.si}:${g.ops.length}:${g.adv >> 1}`; if (key === last) continue; last = key;
      const save = JSON.parse(JSON.stringify(checkpoint(blank(), c.i, g.si, {}, g.snapshot())));
      assert.ok(validSave(save) && JSON.stringify(save).length < 3000);
      const h = new Game(c, { step: resumeStep(save), resume: resumeMark(save) }); h.enter(); n++;
      assert.equal(sig(h), sig(g), `${c.n}.${g.si} ${g.kind}`);
      if (g.talk) assert.ok(Math.hypot(g.p.x - h.p.x, g.p.z - h.p.z) < 6, `${c.n}.${g.si} ${g.kind} moved`);
    }
  }
  assert.ok(n > 100);
});

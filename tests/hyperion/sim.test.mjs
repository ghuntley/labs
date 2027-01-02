import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { source } from './compile.mjs';
import { CHAPTERS, SCENES, FRONT, MODE_NAMES, sceneById, blank, validSave, record, isDone, countDone, resumeAt, entries } from '../../games/hyperion/js/campaign.js';
import { Game, NO_INPUT, VEHICLES, groupStops } from '../../games/hyperion/js/sim.js';
import { Bot } from '../../games/hyperion/js/bot.js';
import { T, DIFFICULTY } from '../../games/hyperion/js/tuning.js';
import { CAST } from '../../games/hyperion/js/cast.js';
import { SONGS } from '../../games/hyperion/js/songs.js';
import { TRACKS } from '../../games/hyperion/js/tracks.js';

const asset = f => new URL(`../../games/hyperion/assets/${f}`, import.meta.url);
const make = (id, o) => new Game(sceneById(id), o);
const run = (g, sec, inp = NO_INPUT, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.step(1 / hz, typeof inp === 'function' ? inp(g) : inp); };
const I = o => ({ ...NO_INPUT, ...o });
function play(g, limit = 300) { const b = new Bot(g); for (let i = 0; i < limit * 60 && !g.done && !g.failed; i++) { g.step(1 / 60, b.think(1 / 60)); g.events.length = 0; } return g; }

test('story.js matches its sources', () => assert.equal(readFileSync(new URL('../../games/hyperion/js/story.js', import.meta.url), 'utf8'), source()));

test('every page of the book has a place in the game', () => {
  const pages = new Set(SCENES.flatMap(entries).map(b => b.p));
  for (let p = 1; p <= 625; p++) assert.ok(pages.has(p), `page ${p} is missing`);
  assert.equal(Math.max(...pages), 625);
  assert.ok(FRONT.length > 0);
  for (const id of ['priest', 'soldier', 'poet', 'scholar', 'detective', 'consul', 'epilogue']) assert.ok(CHAPTERS.some(c => c.id === id), id);
});

test('scenes are well formed and their assets exist', () => {
  assert.equal(new Set(SCENES.map(s => s.id)).size, SCENES.length);
  assert.ok(SCENES.length <= 120);
  const models = new Set();
  for (const s of SCENES) {
    assert.ok(MODE_NAMES[s.mode], s.id); assert.ok(s.o.goal, s.id);
    for (const w of [s.who, ...(s.o.cast || []), ...(s.o.foes || []), ...(s.o.allies || []), ...(s.o.follow || []), s.o.boss, s.mode === 'flight' ? null : s.o.target].filter(Boolean)) assert.ok(CAST[w]?.body, `${s.id}: ${w}`);
    for (const b of s.beats) {
      if (b.s) assert.ok(CAST[b.s], `${s.id}: speaker ${b.s}`);
      if (b.opts) assert.ok(b.opts.length >= 2 && b.opts.every(o => o.length === 2 && o[0] && o[1]), s.id);
      if (b.quiz) assert.equal(b.quiz.length, 3, s.id);
    }
    if (s.mode === 'flight') assert.ok(VEHICLES[s.o.vehicle], s.id);
    if (s.mode === 'rhythm') assert.ok(SONGS[s.o.song].notes.length >= s.o.notes, s.id);
    const g = new Game(s);
    for (const it of g.L.items) if (!it.prim) models.add(it.m);
    for (const m of g.L.movers) if (m.m !== 'ember') models.add(m.m);
    assert.ok(Number.isFinite(g.p.x + g.p.y + g.p.z), s.id);
  }
  for (const v of Object.values(VEHICLES)) { if (v.m) models.add(v.m); for (const [m] of v.rocks) models.add(m); }
  for (const m of models) assert.ok(existsSync(asset(`kit/${m}.bin`)), m);
  for (const c of Object.values(CAST)) if (c.body) assert.ok(existsSync(asset(`cast/${c.body}.bin`)), c.body);
  for (const t in TRACKS) assert.ok(existsSync(asset(`audio/${t}.mp3`)), t);
});

test('the whole book can be played from start to finish', () => {
  let save = blank();
  for (const s of SCENES) {
    const g = play(new Game(s));
    assert.ok(g.done, `${s.id} (${s.mode}) not finished: ${g.failed || 'timeout'} at ${g.progress.toFixed(2)}`);
    assert.ok(g.score >= T.scoreClear && g.score <= T.maxScore);
    save = record(save, s.i, g.score, g.stats);
    assert.ok(validSave(save));
  }
  assert.equal(countDone(save), SCENES.length);
  assert.equal(resumeAt(save), SCENES.length - 1);
});

test('action scenes can be won on every difficulty', () => {
  for (const difficulty of Object.keys(DIFFICULTY)) for (const id of ['flame', 'woods', 'qom', 'bressia', 'harvest', 'reentry', 'desert', 'tail', 'chase', 'gate']) {
    const g = play(make(id, { difficulty })); assert.ok(g.done, `${id} on ${difficulty}: ${g.failed}`);
  }
});

test('doing nothing loses the dangerous scenes', () => {
  for (const id of ['agincourt', 'qom', 'bressia', 'desert', 'chase', 'tail', 'gate', 'reentry']) {
    const g = make(id); run(g, 200); assert.ok(g.failed, id); assert.ok(!g.done);
  }
});

test('saves are validated', () => {
  assert.ok(validSave(blank()));
  const s = record(blank(), 40, 1200, { lore: 2, kills: 3 });
  assert.ok(isDone(s, 40) && !isDone(s, 39)); assert.equal(s.at, 41); assert.equal(s.deeds, 3);
  for (const bad of [null, [], { ...s, x: 1 }, { ...s, at: -1 }, { ...s, best: 1e9 }, { ...s, done: [1] }, { ...s, lore: 1.5 }]) assert.ok(!validSave(bad));
});

test('dialogue, choices and deductions', () => {
  const g = make('holopit');
  assert.equal(groupStops(g.beats).flat().length, g.beats.length);
  g.visit(g.next); assert.ok(g.talk);
  const before = { ...g.p }; run(g, 0.5, I({ mz: 1 })); assert.equal(g.p.z, before.z);
  const q = make('village'), st = q.stops.find(s => s.beats.some(b => b.quiz));
  q.visit(st); q.skipTalk(); assert.ok(q.line.quiz);
  q.advance(); assert.ok(q.line.quiz && !q.talk.reply, 'a question must be answered');
  assert.equal(q.choose(1), false); assert.equal(q.choose(1), false); assert.equal(q.choose(0), true);
  assert.equal(q.stats.quiz, 0, 'no credit after a wrong guess');
  assert.ok(!q.open(q.stops.at(-1)), 'the last clue waits for the others');
});

test('movement is quick to start, quicker to stop and independent of frame rate', () => {
  const d = [30, 60, 144].map(hz => { const g = make('olympus'); const z = g.p.z; run(g, 1, I({ mz: 1 }), hz); return z - g.p.z; });
  assert.ok(Math.max(...d) - Math.min(...d) < 0.15, d.join());
  const g = make('olympus'); run(g, T.accelS + 0.02, I({ mz: 1 })); assert.ok(g.p.speed > T.runMps * 0.8);
  run(g, T.stopS + 0.03); assert.equal(g.p.speed, 0);
});

test('actions buffer briefly and the buffer clears on pause and death', () => {
  const g = make('ciceros'); g.step(1 / 60, I({ dodgeP: true })); assert.equal(g.p.act, 'roll');
  run(g, T.rollS + T.rollCooldownS - 0.1); g.step(1 / 60, I({ dodgeP: true })); const k = g.p.key; run(g, 0.2); assert.ok(g.p.key > k && g.p.act === 'roll');
  g.step(1 / 60, I({ dodgeP: true })); run(g, 1); assert.equal(g.p.act, null, 'an early press expires');
  g.buffer = { c: 'act', t: g.t }; g.clearInput(); assert.equal(g.buffer, null);
  g.buffer = { c: 'act', t: g.t }; g.fail('x'); assert.equal(g.buffer, null);
});

test('mercy frames, last stand and perfect dodges', () => {
  const g = make('ciceros');
  assert.ok(g.hurt(500, 'x')); assert.equal(g.p.hp, 1);
  assert.ok(!g.hurt(5, 'x')); g.p.inv = 0; g.p.hp = 100;
  g.tryRoll({ x: 0, z: 0, m: 0 }); assert.ok(!g.hurt(5, 'x'));
  g.perfect(); assert.equal(g.stats.perfect, 1);
  g.p.sinceRoll = 1; g.lastPerfect = -9; g.perfect(); assert.equal(g.stats.perfect, 1);
});

test('only a few foes attack at once', () => {
  const g = make('harvest'); g.god = true; let most = 0;
  run(g, 20, g => { most = Math.max(most, g.foes.filter(f => f.kind === 'melee' && f.st === 'wind').length); return NO_INPUT; });
  assert.ok(most <= T.meleeTokens);
});

test('rhythm windows', () => {
  const hit = off => { const g = make('balcony'), n = g.notes[0]; g.clockR = n.t + off; g.step(1e-6, I({ lanes: [n.lane] })); return n.st; };
  assert.equal(hit(0), 2); assert.equal(hit(T.hitWindowS - 0.02), 1); assert.equal(hit(-T.hitWindowS - 0.02), 0); assert.equal(hit(T.hitWindowS + 0.02), -1);
});

test('repeated failure eases the scene', () => { assert.ok(make('woods', { fails: 3 }).ease < make('woods').ease); });

test('a scene left partway resumes where it was', () => {
  const spoken = b => b.t.length / 14;
  for (const s of SCENES) {
    const g = new Game(s, { spoken }), b = new Bot(g, { talkS: 0.05 });
    let snap = null;
    for (let i = 0; i < 200 * 60 && !g.done && !g.failed; i++) {
      g.step(1 / 60, b.think(1 / 60)); g.events.length = 0;
      if (g.progress > 0.45 || (g.closed && g.talk)) { snap = JSON.parse(JSON.stringify(g.snapshot())); break; }
    }
    if (!snap) continue;
    const h = new Game(s, { spoken, resume: snap, layout: g.L });
    if (g.stops.length) {
      assert.deepEqual(h.stops.map(x => x.done), g.stops.map(x => x.done), s.id);
      assert.ok(Math.hypot(h.p.x - g.p.x, h.p.z - g.p.z) < 1.5, `${s.id} position`);
      assert.equal(h.score, g.score);
    }
    if (g.talk && (g.mode === 'talk' || g.stops.length || g.closed)) assert.equal(h.line, g.line, `${s.id} line`);
    if (g.mode === 'trek' && !g.closed && !g.talk) assert.ok(Math.abs(h.along - g.along) < 0.02, s.id);
    if (g.mode === 'flight' && !g.closed && !g.talk) assert.ok(Math.abs(h.dist - g.dist) < 0.1, s.id);
    assert.ok(play(h).done, `${s.id} finishes after resuming: ${h.failed}`);
  }
  for (const id of ['table', 'keats', 'flame', 'liftoff', 'agincourt']) for (const bad of [{}, { line: 999, stops: 'x', pos: [NaN, 1], dist: 'a', wave: 99, stop: 50, score: -5 }]) assert.ok(play(make(id, { resume: bad })).done);
});

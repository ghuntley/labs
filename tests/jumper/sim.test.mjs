import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { compileAll, lines, steps, CAST, KINDS } from './story/compile.mjs';
import { CHAPTERS, SCENES, sceneById, loadScene, loadChapter, linesOf, blank, validSave, record, recordRelay, isDone, countDone, resumeAt, chapterDone, bookmark, started, describe } from '../../games/jumper/js/campaign.js';
import { Game, NO_INPUT, setOf } from '../../games/jumper/js/sim.js';
import { TASKS } from '../../games/jumper/js/tasks.js';
import { Bot } from '../../games/jumper/js/bot.js';
import { T, FEEL, DIFFICULTY } from '../../games/jumper/js/tuning.js';
import { lookOf, peerLook, crowdFor, ITEMS, davyBody } from '../../games/jumper/js/cast.js';
import { TRACKS } from '../../games/jumper/js/tracks.js';
import { LOOKS } from '../../games/jumper/js/looks.js';
import { SET_IDS, level, hasSet } from '../../games/jumper/js/sets.js';
import { SIZES } from '../../games/jumper/js/sizes.js';
import { dress } from '../../games/jumper/js/dress.js';
import { shellOf, FAR } from '../../games/jumper/js/shell.js';
import { RELIEF } from '../../games/jumper/js/gfx/relief.js';
import { cuesFor } from '../../games/jumper/js/audio.js';
import { hintFor, CAPTION, pointFor } from '../../games/jumper/js/hud.js';
import { DEFAULT_KEYS, shapeStick } from '../../games/jumper/js/input.js';

const file = f => new URL(`../../games/jumper/${f}`, import.meta.url);
const asset = f => file(`assets/${f}`);
const BOOK = compileAll();
const ALL = await Promise.all(SCENES.map(s => loadScene(s.i)));
const make = (key, o = {}) => { const s = sceneById(key), { scene, next } = ALL[s.i]; return new Game(scene, { ch: s.ch.n, next, ...o }); };
const I = o => ({ ...NO_INPUT, ...o });
const run = (g, sec, inp = NO_INPUT, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.step(1 / hz, typeof inp === 'function' ? inp(g) : inp); };
// The autopilot may teleport itself when stuck. Here that counts against the level.
function honest(g, b) {
  const blink = g.blink.bind(g), think = b.think.bind(b); let inside = false; g.cheats = [];
  g.blink = (...a) => { if (inside) g.cheats.push(g.task?.goal); return blink(...a); };
  b.think = dt => { inside = true; try { return think(dt); } finally { inside = false; } };
  return b;
}
function play(g, limit = 400, o = {}) { const b = honest(g, new Bot(g, { talkS: 0.02, pause: 0.1, ...o })); for (let i = 0; i < limit * 60 && !g.done; i++) { g.step(1 / 60, b.think(1 / 60)); g.events.length = 0; } g.bot = b; return g; }
// Start a scene at its first task of a kind.
function at(key, kind, o = {}) {
  const s = sceneById(key), from = ALL[s.i].scene.steps.findIndex(st => st.k === kind);
  assert.ok(from >= 0, `${key} has no ${kind}`);
  const g = make(key, { from, ...o }); g.step(1 / 60); assert.equal(g.task?.k, kind); g.events.length = 0; return g;
}
// An empty stage for measuring one rule at a time.
const stage = (task, o = {}, set = 'tarmac') => { const g = new Game({ title: 'test', set, look: 'day', at: 'start', steps: [{ goal: 'Test', cues: [], ...task }, { w: 'N', m: 'calm', t: 'Done.' }] }, { ch: 20, ...o }); g.step(1 / 60); g.events.length = 0; return g; };
const until = (g, f, inp = NO_INPUT) => { for (let i = 0; i < 1200 && !f(); i++) g.step(1 / 60, inp); assert.ok(f(), 'timed out'); };
const types = g => g.events.splice(0).map(e => e.type);

test('compiled chapters match their sources', () => {
  for (const ch of BOOK) assert.ok(readFileSync(file(`story/c${ch.n}.js`), 'utf8').includes(JSON.stringify(ch)), `chapter ${ch.n} is stale: run node tests/jumper/story/compile.mjs`);
});

test('every chapter of the novel is playable', () => {
  assert.deepEqual(CHAPTERS.map(c => c.n), Array.from({ length: 20 }, (_, i) => i + 1));
  assert.equal(new Set(CHAPTERS.map(c => c.part)).size, 7);
  assert.ok(SCENES.length <= 180, 'the save holds 180 scenes');
  for (const ch of BOOK.slice(1)) {
    assert.ok(ch.about && ch.scenes.length >= 4);
    assert.ok(ch.scenes.some(s => [...steps(s.steps)].some(st => st.k)), `chapter ${ch.n} has nothing to play`);
  }
  for (const k of KINDS) assert.ok(TASKS[k], k);
  assert.ok(ALL.every(a => a.scene.steps.length < 255));
});

test('every line is directed and voiced', () => {
  const cast = JSON.parse(readFileSync(new URL('./voice/cast.json', import.meta.url)));
  for (const ch of BOOK) {
    const index = JSON.parse(readFileSync(asset(`voice/ch${ch.n}.json`), 'utf8')), size = statSync(asset(`voice/ch${ch.n}.bin`)).size;
    for (const l of lines(ch)) {
      assert.ok(cast[CAST[l.w][1]], `no voice for ${l.w}`);
      assert.ok(!/[{}[\]<>]/.test(l.t), l.t);
      const e = index[l.v]; assert.ok(e, `no recording for: ${l.t}`);
      const [off, len, dur, env] = e;
      assert.ok(off >= 0 && len > 400 && off + len <= size);
      assert.ok(dur > 0.2 && dur < 30 && Math.abs(env.length - dur * 25) < 3, `${l.t}: ${dur}s`);
    }
  }
});

test('the adaptation keeps to its content limits', () => {
  const text = BOOK.map(c => JSON.stringify(c)).join('\n');
  assert.ok(!/\b(kiss\w*|sex\w*|naked|nude|rape\w*|girlfriend|boyfriend|lover|virgin\w*|condom\w*|suicid\w*|make love|making love|in love)\b/i.test(text), text.match(/\b(kiss\w*|sex\w*|naked|nude|rape\w*|girlfriend|boyfriend|lover|virgin\w*|condom\w*|suicid\w*|make love|making love|in love)\b/i)?.[0]);
});

test('scenes are well formed and their assets exist', () => {
  const body = b => assert.ok(existsSync(asset(`cast/${b}.bin`)) && existsSync(asset(`cast/${b}.webp`)), `no body ${b}`);
  const model = m => assert.ok(SIZES[m] && existsSync(asset(`kit/${m}.bin`)), `no model ${m}`);
  const sfx = readFileSync(file('js/audio.js'), 'utf8');
  for (const id of SET_IDS) {
    const L = level(id);
    for (const p of [...L.props, ...L.movers]) model(p.m);
    crowdFor(id).forEach(body); body(lookOf(L.watcher).body);
    assert.ok(L.marks[L.home], `${id} home`);
    for (const [n, m] of Object.entries(L.marks)) assert.ok(m.air || L.floorAt(m.x, m.y, 0.6, 1), `${id}.${n} floats`);
    const d = dress(L, 1, () => 12);
    for (const p of d.props) model(p.m);
    for (const c of d.decals) assert.ok(c.cell >= 0 && c.cell < 16 && c.w > 0 && Number.isFinite(c.x + c.y + c.z));
    assert.deepEqual(dress(L, 1, () => 12).decals, d.decals);
  }
  for (const it of Object.values(ITEMS)) if (it.m) model(it.m);
  for (let i = 0; i < 6; i++) body(peerLook(i).body);
  for (const k in TRACKS) assert.ok(existsSync(asset(`audio/${k}.mp3`)));
  for (const k in RELIEF) assert.ok(existsSync(asset(`tex/${k}_h.webp`)) && existsSync(asset(`tex/${k}_n.webp`)), k);
  for (const s of SCENES) {
    const sc = ALL[s.i].scene, L = level(setOf(sc));
    assert.ok(LOOKS[sc.look], `${s.key} look ${sc.look}`); assert.ok(sc.music === 'none' || TRACKS[sc.music], `${s.key} music ${sc.music}`);
    assert.ok(L.marks[sc.at], `${s.key} at ${sc.at}`);
    body(davyBody(s.ch.n, L.id, sc.title));
    const g = make(s.key);
    for (const st of steps(sc.steps)) {
      if (st.c === 'cast') { body(lookOf(st.who).body); assert.ok(!L.place(st.at, g.p).auto, `${s.key}: ${st.at}`); }
      if (st.c === 'sfx') { assert.ok(sfx.includes(`case '${st.a[0]}'`), st.a[0]); assert.ok(CAPTION[st.a[0]], st.a[0]); }
      if (st.c === 'look') assert.ok(LOOKS[st.a[0]], st.a[0]);
      if (st.ask) assert.ok(st.opts.length >= 2 && st.opts.length <= 4);
      if (!st.k) continue;
      for (const a of String(st.at || '').split(',').filter(Boolean)) assert.ok(!L.place(a, g.p).auto, `${s.key}: ${st.k} at ${a}`);
      for (const i of String(st.items || st.item || '').split(',').filter(Boolean)) assert.ok(st.person || ITEMS[i], `${s.key}: item ${i}`);
      if (st.k === 'fetch' && st.from) assert.ok(g.dest(st.from, st).set, `${s.key}: from ${st.from}`);
      if (st.to) { const d = g.dest(st.to, st); assert.ok(d.set || st.to === 'photo', `${s.key}: to ${st.to}`); }
      if (st.k === 'escape' && !['truck', 'alarm'].includes(st.from)) body(lookOf(st.from).body);
      if (st.who) for (const w of st.who.split(',')) body(lookOf(w).body);
    }
  }
  assert.ok(hasSet('harbor'));
});

test('the whole book can be played from start to finish', () => {
  let jumps = 0, fails = 0;
  for (const s of SCENES) {
    const g = play(make(s.key));
    assert.ok(g.done, `${s.key} ${s.title} stuck in ${g.task?.k}: ${g.task?.goal}`);
    assert.deepEqual(g.cheats, [], s.key);
    assert.ok(g.score >= 0 && g.score <= 50000); assert.equal(g.progress, 1);
    jumps += g.stats.jumps; fails += g.stats.fails;
  }
  assert.ok(jumps > 300, `teleporting is the heart of play (${jumps})`);
  assert.ok(fails < 10, `${fails} failures`);
});

test('other choices and other difficulties finish too', () => {
  for (const s of SCENES) {
    const sc = ALL[s.i].scene;
    if (sc.steps.some(st => st.ask)) assert.ok(play(make(s.key), 400, { pick: 3 }).done, s.key);
    if (sc.steps.some(st => ['sneak', 'drop', 'take', 'escape', 'evade', 'haunt', 'bait', 'catch'].includes(st.k))) for (const difficulty of ['story', 'hard']) assert.ok(play(make(s.key, { difficulty })).done, `${s.key} on ${difficulty}`);
  }
});

test('every task can be finished with one jump button and no pointer', () => {
  for (const s of SCENES) {
    const g = make(s.key, { difficulty: 'story' }), b = new Bot(g, { talkS: 0.02, pause: 0.2 });
    honest(g, b);
    let cool = 0;
    for (let i = 0; i < 60 * 400 && !g.done; i++) {
      const t = g.task; cool -= 1 / 60;
      let inp;
      if (t?.k === 'sneak' && !t.sleeper) { g.diff = DIFFICULTY.normal; inp = I({ jump: cool <= 0 }); } else { g.diff = DIFFICULTY.story; inp = { ...b.think(1 / 60) }; }
      if (inp.jump && t?.k === 'sneak') cool = 0.4;
      if (inp.aim) { const dx = inp.aim.x - g.p.x; inp.aim = null; b.path = null; if (cool <= 0) { cool = 0.4; inp.jump = true; inp.mx = Math.abs(dx) > 1 ? Math.sign(dx) : 0; } }
      g.step(1 / 60, inp); g.events.length = 0;
      assert.ok(!(g.task?.t > 60), `${s.key}: ${g.task?.goal}`);
    }
    assert.ok(g.done, s.key); assert.deepEqual(g.cheats, [], s.key);
  }
});

test('the same inputs give the same story', () => {
  const a = play(make('16-4')), b = play(make('16-4'));
  assert.equal(a.score, b.score); assert.equal(a.t, b.t); assert.deepEqual(a.stats, b.stats);
});

test('saves are validated', () => {
  let d = blank(); assert.ok(validSave(d)); assert.ok(!started(d));
  d = record(d, 0, 500, { jumps: 4 }); assert.ok(validSave(d) && isDone(d, 0) && !isDone(d, 1));
  assert.equal(d.at, 1); assert.equal(d.jumps, 4); assert.equal(chapterDone(d, 0), 1);
  d = record(d, SCENES.length - 1, 1e9); assert.ok(validSave(d)); assert.equal(resumeAt(d), SCENES.length - 1); assert.equal(countDone(d), 2);
  d = recordRelay(d, 900, 5); assert.equal(recordRelay(d, 100, 2).relay, 900); assert.equal(d.saved, 5);
  assert.ok(started(bookmark(blank(), 3, 2))); assert.match(describe(d), /Chapter 20/);
  for (const bad of [null, [], {}, { ...blank(), at: -1 }, { ...blank(), step: 1.5 }, { ...blank(), x: 1 }, { ...blank(), done: [1] }]) assert.ok(!validSave(bad));
  assert.equal(sceneById('3').key, '3-1'); assert.ok(!sceneById('nope'));
});

test('dialogue waits for the voice, advances, branches and skips', () => {
  let held = true;
  const g = make('1-1', { dur: () => 2, hold: () => held }); g.step(1 / 60);
  const first = g.talk.l; assert.equal(g.mode, 'talk');
  run(g, 3); assert.equal(g.talk.l, first, 'waits while the voice speaks');
  held = false; run(g, 0.1); assert.notEqual(g.talk.l, first);
  g.auto = false; const second = g.talk.l; run(g, 10); assert.equal(g.talk.l, second);
  g.advance(); assert.ok(types(g).includes('hush'));
  g.skipTalk(); assert.equal(g.mode, 'play'); assert.equal(g.task.k, 'escape');
  const s = SCENES.find(s => ALL[s.i].scene.steps.some(st => st.ask)), i = ALL[s.i].scene.steps.findIndex(st => st.ask);
  const c = make(s.key, { from: i }); c.step(1 / 60); assert.equal(c.mode, 'choice');
  c.choose(9); assert.equal(c.mode, 'choice');
  const want = c.ask.opts[1].body.find(x => x.t); c.choose(1); assert.equal(c.talk.l, want);
});

test('movement answers quickly at any frame rate', () => {
  const dist = [];
  for (const hz of [30, 60, 144]) {
    const g = stage({ k: 'go', at: 'start' }); g.task.q = { x: 45, y: 0 }; g.put(g.p, -40, 0);
    run(g, T.accelS + 0.04, I({ mx: 1 }), hz); assert.ok(g.p.vx > T.runMps * 0.99);
    run(g, 1, I({ mx: 1 }), hz); dist.push(g.p.x);
    run(g, T.stopS + 0.04, NO_INPUT, hz); assert.equal(g.p.vx, 0);
  }
  assert.ok(Math.max(...dist) - Math.min(...dist) < 0.2);
  assert.deepEqual(shapeStick(0.1, 0.05), [0, 0]); assert.ok(Math.abs(shapeStick(1, 0)[0] - 1) < 1e-9);
});

const roam = o => { const g = stage({ k: 'go', at: 'start' }, o); g.task.q = { x: 48, y: 0 }; g.task.noJump = false; g.put(g.p, -40, 0); return g; };

test('a jump lands where aimed, within range and in sight', () => {
  const g = roam();
  g.step(1 / 60, I({ aim: { x: -32, y: 0.5 } })); assert.ok(Math.abs(g.p.x + 32) < 0.01); assert.equal(g.stats.jumps, 1);
  run(g, 0.5); g.events.length = 0;
  g.step(1 / 60, I({ aim: { x: 10, y: 0.5 } })); assert.equal(g.events[0].why, 'Too far');
  g.step(1 / 60, I({ aim: { x: -31.5, y: 0.5 } })); assert.equal(g.events.at(-1).why, 'Too close');
  g.step(1 / 60, I({ aim: { x: -25, y: 40 } })); assert.equal(g.events.at(-1).why, 'Nowhere to land');
  g.step(1 / 60, I({ jump: true, mx: -1 })); assert.ok(g.p.x < -34, 'one press hops the way held');
  const L = level('library'); assert.ok(!L.sight(-4, 0, -4, 4.7), 'no seeing through a ceiling');
});

test('an early press is remembered briefly', () => {
  for (const [early, want] of [[T.bufferS - 0.05, 2], [T.bufferS + 0.1, 1]]) {
    const g = roam(); g.p.cd = early;
    g.step(1 / 60, I({ aim: { x: -34, y: 0.5 } })); g.stats.jumps = 1; run(g, 0.6);
    assert.equal(g.stats.jumps, want);
  }
  const g = roam(); g.p.cd = 0.1; g.step(1 / 60, I({ jump: true })); g.clearInput(); run(g, 0.5); assert.equal(g.stats.jumps, 0, 'pausing drops it');
  FEEL.buffer = false; const h = roam(); h.p.cd = 0.1; h.step(1 / 60, I({ jump: true })); run(h, 0.5); FEEL.buffer = true; assert.equal(h.stats.jumps, 0);
});

test('aim is pulled to goals and quick jumps chain', () => {
  const g = roam(); g.task.q = { x: -30, y: 0 };
  assert.equal(g.target(-28.5, 1).x, -30);
  const c = roam();
  for (let i = 0; i < 3; i++) { c.step(1 / 60, I({ aim: { x: c.p.x + 5, y: 0.5 } })); run(c, 0.4); }
  assert.equal(c.chain, 3); assert.ok(c.score > 0);
  run(c, T.chainS + 0.1); c.step(1 / 60, I({ aim: { x: c.p.x + 5, y: 0.5 } })); assert.equal(c.chain, 1);
});

test('Davy learns to aim in the third chapter', () => {
  assert.ok(!make('2-1').canHop); assert.ok(!make('3-1').canHop); assert.ok(make('4-1').canHop);
  const g = at('1-2', 'go'); assert.ok(g.task.noJump);
  g.step(1 / 60, I({ jump: true })); assert.equal(g.events[0].why, g.task.why);
});

test('recall needs the button held, and fades when let go', () => {
  const g = at('1-4', 'recall');
  run(g, T.recallS * 0.6, I({ recall: true })); assert.ok(g.p.charge > 0.5);
  run(g, 0.5); assert.equal(g.p.charge, 0); assert.ok(g.task);
  run(g, T.recallS + 0.05, I({ recall: true })); assert.ok(!g.task || g.task.gone);
});

test('the first jump happens straight off the bed', () => {
  const g = make('1-1'); g.step(1 / 60);
  assert.equal(g.p.pose, 'sit'); assert.equal(g.p.lift, g.p.mark.bed); assert.equal(g.p.z, g.p.mark.z);
  g.skipTalk(); assert.equal(g.task.k, 'escape'); assert.equal(g.p.pose, 'sit', 'stays on the bed');
  g.step(1 / 60, I({ jump: true })); assert.ok(types(g).includes('escape')); assert.equal(g.p.pose, ''); assert.equal(g.p.lift, 0);
  const h = at('1-1', 'escape'); run(h, 0.2, I({ mx: 1 })); assert.equal(h.p.pose, '', 'moving gets him up'); assert.equal(h.p.z, 0);
});

test('escaping: time to react, failure named, gentler retries', () => {
  const first = at('1-1', 'escape'); run(first, 12); assert.equal(first.stats.fails, 0, 'the first escape cannot fail');
  const g = at('3-1', 'escape');
  g.step(1 / 60, I({ jump: true })); assert.equal(g.stats.perfect, 1);
  const h = at('3-1', 'escape'); run(h, T.escapeMinS); assert.equal(h.mode, "play");
  until(h, () => h.mode === "lost"); assert.ok(h.task.lost);
  run(h, T.retryS + 0.1); assert.equal(h.mode, 'play');
  const k0 = h.k; for (let i = 0; i < 60 * 40 && h.stats.fails < T.skipAfter; i++) h.step(1 / 60);
  run(h, 3); assert.ok(h.k < k0); assert.equal(h.mode, 'lost', 'waits for a choice after repeated failures');
  h.forgo(); assert.ok(!h.task); assert.ok(h.score >= 0);
  const s = at('3-1', 'escape', { difficulty: 'story' }); run(s, 12); assert.equal(s.stats.fails, 0);
});

test('watchers give warning and grace', () => {
  for (const s of SCENES) ALL[s.i].scene.steps.forEach((st, i) => {
    if (!['sneak', 'drop', 'scatter', 'take', 'haunt', 'evade', 'bait'].includes(st.k)) return;
    const g = make(s.key, { from: i }); g.step(1 / 60); run(g, T.graceS);
    assert.equal(g.stats.fails, 0, `${s.key} ${st.k} punishes too soon`);
  });
  const g = at('10-1', 'sneak'), a = g.task.foes[0];
  g.put(g.p, a.x - a.dir * 9, a.y);
  assert.ok(g.task.barred(g.task.q), 'the watcher guards the way at first');
  g.step(1 / 60, I({ aim: { x: a.x + a.dir * 2, y: a.y + 0.2 } })); assert.equal(g.stats.jumps, 0);
  a.face = a.dir; assert.ok(!g.task.barred(g.task.q)); a.face = -a.dir;
  g.put(g.p, a.x + a.face * 3, a.y); g.task.t = 5;
  run(g, 0.3); assert.ok(a.alert > 0 && a.alert < 1); assert.ok(types(g).includes('notice'));
  g.step(1 / 60, I({ act: true })); run(g, 1.5); assert.equal(g.mode, 'play'); assert.equal(a.alert, 0);
  until(g, () => g.stats.fails >= 1);
  g.aid = T.aidS; assert.ok(g.range > T.sneakRangeM);
});

test('reflex drills measure the reaction', () => {
  const g = at('16-7', 'drill'), t = g.task;
  g.step(1 / 60, I({ jump: true })); assert.ok(types(g).includes('deny'));
  until(g, () => t.open > 0);
  run(g, 0.2); g.step(1 / 60, I({ jump: true })); assert.equal(g.stats.perfect, 1);
  run(g, 2); until(g, () => t.open > 0);
  run(g, T.drillWindowS + 0.05); assert.equal(t.n, 1);
});

test('falling: too soon is refused, in time is rewarded', () => {
  const g = at('12-3', 'fall'), t = g.task;
  g.step(1 / 60, I({ jump: true })); until(g, () => !g.p.ground);
  g.step(1 / 60, I({ jump: true })); assert.ok(types(g).includes('deny'));
  until(g, () => t.D.y - g.p.y > t.need + 0.5);
  g.step(1 / 60, I({ jump: true })); assert.ok(g.p.ground); assert.equal(t.n, 1);
});

test('taking hold of someone who resists means getting behind them', () => {
  const g = at('11-2', 'take'), t = g.task;
  g.step(1 / 60); assert.equal(t.prompt, '');
  g.step(1 / 60, I({ jump: true })); g.step(1 / 60); assert.ok(t.isBehind(t.a) && t.prompt);
  g.step(1 / 60, I({ act: true })); run(g, 2); assert.ok(t.held);
  g.step(1 / 60, I({ jump: true })); assert.ok(t.gone);
});

test('visits to other places wait for the world to load', () => {
  const g = at('20-8', 'fetch', { manual: true });
  run(g, 1, I({ recall: true })); assert.ok(g.loading && g.away); assert.equal(g.L.id, 'hawaii');
  const t = g.t; run(g, 1); assert.equal(g.t, t); g.loaded();
  play(g); assert.ok(g.loading && !g.away); g.loaded(); play(g); assert.ok(g.done);
});

test('events make sound and every task has a hint', () => {
  const g = roam();
  for (const type of ['arrive', 'escape', 'focus', 'deny', 'pick', 'use', 'deliver', 'taskDone', 'perfect', 'marked', 'notice', 'wind', 'grab', 'took', 'signal', 'lost', 'rescued']) assert.ok(cuesFor(g, { type }).length, type);
  assert.ok(cuesFor(g, { type: 'jump', a: g.p, kind: 'hop' }).length);
  const seen = new Set();
  for (const s of SCENES) ALL[s.i].scene.steps.forEach((st, i) => {
    if (!st.k || seen.has(st.k)) return; seen.add(st.k);
    const h = make(s.key, { from: i }); h.step(1 / 60);
    for (const dev of ['keys', 'touch', 'pad']) { const t = hintFor(h, dev, DEFAULT_KEYS); assert.ok(t && !/undefined/.test(t), `${st.k} ${dev}`); }
    assert.ok(['aim', 'act', 'recall'].includes(pointFor(h.task)));
  });
  assert.ok(DIFFICULTY.story.safe);
});

test('play resumes from a bookmark anywhere in the story', () => {
  for (const s of SCENES) {
    const n = ALL[s.i].scene.steps.length;
    for (const from of new Set([Math.floor(n / 3), Math.floor(n * 2 / 3)])) {
      if (!from) continue;
      const g = make(s.key, { from }); assert.equal(g.score, 0); g.step(1 / 60);
      assert.ok(g.done || g.bookmark >= from); assert.ok(Number.isFinite(g.p.x + g.p.y));
      assert.ok(play(g).done, `${s.key} from ${from}`);
    }
  }
  assert.ok(linesOf(ALL[0].scene).length > 3);
});

test('surfaces know their open edges', () => {
  // two faces of a box meeting at a right angle
  const P = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, -1, 1, 1, -1, 1, 1, 0];
  const N = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0];
  const UV = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1];
  const { edge, shell } = shellOf(P, N, UV, [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  assert.equal(edge[2], 1); assert.equal(edge[6], 0); assert.equal(edge[0], FAR);
  assert.ok(shell[0] > 0 && shell[0] < 0.5); assert.equal(shell[1], 0);
});

test('the rescue dispatcher has a line for every call', async () => {
  assert.ok((await loadChapter(0)).scenes[0].steps.length >= 14);
});

test('Act pressed just before arriving still counts', () => {
  for (const [early, want] of [[0.1, true], [0.4, false]]) {
    const g = stage({ k: 'use', at: 'start' }), t = g.task; g.put(g.p, -20, 0); t.q = t.spot = { x: -10, y: 0 };
    g.step(1 / 60, I({ act: true })); run(g, early); g.put(g.p, -10, 0); run(g, 0.1);
    assert.equal(types(g).includes('use'), want);
  }
});

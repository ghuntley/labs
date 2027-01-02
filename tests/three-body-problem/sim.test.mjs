import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { source } from './compile.mjs';
import * as C from '../../games/three-body-problem/js/campaign.js';
import { Game, NO_INPUT } from '../../games/three-body-problem/js/sim.js';
import { BEATS, MORSE, morseAt, LINKS, TABLE } from '../../games/three-body-problem/js/beats.js';
import * as O from '../../games/three-body-problem/js/orbit.js';
import { SKIES } from '../../games/three-body-problem/js/gfx/heavens.js';
import { Bot } from '../../games/three-body-problem/js/bot.js';
import { T, DIFFICULTY } from '../../games/three-body-problem/js/tuning.js';
import { layoutOf, buildSet } from '../../games/three-body-problem/js/world/sets.js';
import { NAMES, UNSEEN, bodyOf } from '../../games/three-body-problem/js/cast.js';
import { TRACKS } from '../../games/three-body-problem/js/tracks.js';
import { VOICES } from '../../games/three-body-problem/js/voices.js';

const { CHAPTERS, SCENES, CHOICES, sceneById, walk } = C;
const asset = f => new URL(`../../games/three-body-problem/assets/${f}`, import.meta.url);
const make = (id, o) => { const s = sceneById(id); const g = new Game(s, layoutOf(s), o); g.noIntro = true; return g; };
const I = o => ({ ...NO_INPUT, ...o });
const run = (g, sec, inp = NO_INPUT, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.step(1 / hz, typeof inp === 'function' ? inp(g) : inp); };
// A game standing at the n-th beat of a kind.
function at(id, k, n = 0, o = {}) {
  const s = sceneById(id), i = s.beats.map((b, j) => (b.k === k ? j : -1)).filter(j => j >= 0)[n];
  assert.ok(i !== undefined, `${id} has no ${k}`);
  const g = make(id, { ...o, beat: i }); g.step(1 / 60); assert.equal(g.beat?.k, k); return g;
}
function play(g, o = {}, limit = 400, hz = 30) {
  const b = new Bot(g, { talkS: 0.05, gap: 0.1, ...o }), fails = [];
  for (let i = 0; i < limit * hz && !g.done; i++) { g.step(1 / hz, b.think(1 / hz)); for (const e of g.events) if (e.type === 'fail') fails.push(e.why); g.events.length = 0; }
  g.failures = fails; return g;
}
const picksFor = f => CHOICES.reduce((p, b) => { const i = b.items.findIndex(f); return i < 0 ? p : C.withPick(p, b.n, i); }, '');
const has = k => it => (it.set || []).some(s => s === k || s.startsWith(k + '+'));

test('story.js matches its sources', () => assert.equal(readFileSync(new URL('../../games/three-body-problem/js/story.js', import.meta.url), 'utf8'), source()));

// Paragraphs in each chapter of the novel.
const PARAS = [84, 131, 75, 148, 51, 176, 149, 45, 95, 94, 117, 67, 94, 30, 62, 143, 136, 53, 82, 24, 70, 69, 50, 49, 45, 79, 69, 17, 18, 71, 131, 69, 199, 39, 14];
test('all 35 chapters of the book are present and every paragraph is accounted for', () => {
  const span = p => { const [a, b = a] = p.split('-').map(Number); return [a, b]; };
  const dir = new URL('./story/', import.meta.url), seen = new Set(); let next = 1;
  readdirSync(dir).sort().forEach((f, i) => {
    const c = CHAPTERS[i], [a, b] = span(c.pages); assert.equal(a, next, c.id); next = b + 1; let cur = null;
    for (const l of readFileSync(new URL(f, dir), 'utf8').split('\n')) {
      if (l[0] === '%') { const m = /^% (\d+):(\d+(?:-\d+)?)$/.exec(l.trim()); assert.ok(m, l); cur = [+m[1], ...span(m[2])]; assert.ok(cur[0] >= a && cur[0] <= b && cur[2] <= PARAS[cur[0] - 1], l); }
      else if (cur && l.trim() && l[0] !== '@') for (let p = cur[1]; p <= cur[2]; p++) seen.add(`${cur[0]}:${p}`);
    }
  });
  assert.equal(next, 36);
  PARAS.forEach((n, c) => { for (let p = 1; p <= n; p++) assert.ok(seen.has(`${c + 1}:${p}`), `misses ${c + 1}:${p}`); });
});

test('scenes are well formed and every mark they name exists', () => {
  assert.equal(new Set(SCENES.map(s => s.key)).size, SCENES.length);
  assert.ok(SCENES.length <= 90 && CHOICES.length <= C.MAX_PICKS);
  for (const s of SCENES) {
    const S = buildSet(s), L = S.L, cast = new Set([s.who, ...Object.keys(L.cast)]);
    assert.ok(s.beats.length < 255 && L.spots.start, s.key);
    for (const c of s.o.cast || []) { const [i, a] = c.split('@'); cast.add(i); assert.ok(L.spots[a], `${s.key}: ${a}`); }
    const need = n => assert.ok(L.spots[n] || cast.has(n), `${s.key}: missing ${n}`);
    if (s.o.music !== 'none') assert.ok(TRACKS[s.o.music], s.o.music);
    if (L.sky) assert.ok(SKIES[L.sky], L.sky);
    if (s.o.follow) assert.ok(cast.has(s.o.follow), s.key);
    const spoke = new Set();
    walk(s.beats, b => {
      if (b.w) { assert.ok(b.w in NAMES, b.w); spoke.add(b.w); }
      if (b.c === 'show' || b.c === 'hide') assert.ok(S.layers[b.a[0]], `${s.key}: layer ${b.a[0]}`);
      if (b.c === 'sky') assert.ok(SKIES[b.a[0]], b.a[0]);
      if (b.c === 'enter') { cast.add(b.a[0]); if (b.a[1] !== 'behindyou') need(b.a[1]); }
      if (b.c === 'move') need(b.a[1]);
      if (b.c === 'look') need(b.a[0]);
      if (b.c === 'music' && b.a[0] !== 'none') assert.ok(TRACKS[b.a[0]]);
      if (!b.k) return;
      assert.ok(BEATS[b.k], b.k); assert.ok(b.g, `${s.key}: ${b.k} has no goal`);
      if (['use', 'go', 'trek'].includes(b.k)) need(b.arg);
      if (b.target) need(b.target);
      if (b.k === 'link') { need('proj'); assert.ok(LINKS[b.kind], b.kind); }
      if (b.k === 'tune' || b.k === 'orbit') need(b.k);
      if (b.k === 'trek') assert.ok(L.shelters?.length, s.key);
      if (b.k === 'find' || b.k === 'sketch') for (const i of b.items) { need(i.at); assert.ok(i.label); }
      if (b.k === 'choice') { assert.ok(b.items.length <= 8 && b.items.filter(i => !i.mute && !i.if).length >= 1, b.g); }
      if (b.k === 'deduce') assert.ok(b.items.some(i => !i.bad), b.g);
    });
    // a few voices are heard from afar, over a telephone or in a message
    for (const w of spoke) assert.ok(UNSEEN.includes(w) || cast.has(w) || ['yeold', 'shen', 'listener/post:ye'].some(x => x === w || x === `${s.key}:${w}`), `${s.key}: ${w} speaks unseen`);
    for (const id of [...cast]) { const body = bodyOf(id, s); if (body) assert.ok(existsSync(asset(`cast/${body}.bin`)), body); }
    for (const e of L.extras) assert.ok(existsSync(asset(`cast/${e.body}.bin`)), e.body);
  }
  for (const t of Object.keys(TRACKS)) assert.ok(existsSync(asset(`music/${t}.mp3`)), t);
});

test('voice packs match their index', () => {
  for (const [ch, idx] of Object.entries(VOICES)) {
    const size = statSync(asset(`voice/${ch}.bin`)).size, ids = new Set();
    for (const s of CHAPTERS.find(c => c.id === ch).scenes) walk(s.beats, b => { if (b.w) ids.add(b.id); });
    for (const [id, [o, n, d]] of Object.entries(idx)) { assert.ok(ids.has(id), `${ch}/${id}`); assert.ok(o + n <= size && d > 0.1 && d < 60); }
  }
});

test('every condition refers to a flag some earlier choice can set', () => {
  const set = new Set();
  const check = (c, where) => { for (const part of c.split(',')) { const m = /^!?([a-z_]+)/.exec(part.trim()); assert.ok(m && set.has(m[1]), `${where}: ${c}`); } };
  for (const s of SCENES) walk(s.beats, b => {
    if (b.if) check(b.if, s.key);
    for (const it of b.items || []) if (it.if) check(it.if, s.key);
    for (const it of b.items || []) for (const f of it.set || []) set.add(f.replace(/[+-]\d+$/, ''));
  });
});

test('the whole book can be played from start to finish', () => {
  let picks = '';
  for (const s of SCENES) {
    const g = play(make(s.key, { picks }));
    assert.ok(g.done, `${s.key} stuck at ${g.beat?.k} ${g.beat?.goal}`);
    assert.deepEqual(g.failures, [], s.key);
    assert.ok(g.score > 0 || !s.beats.some(b => b.k)); assert.ok(g.score < C.LIMITS.best);
    picks = g.picks;
  }
  assert.ok(C.validSave(C.record(C.blank(), SCENES.length - 1, 100, 3, picks)));
});

test('other paths through the choices also finish', () => {
  for (const seed of [3, 11]) {
    let picks = '';
    for (const s of SCENES) { if (!s.choices.length && !JSON.stringify(s.beats).includes('"if"')) continue; const g = play(make(s.key, { picks }), { pick: 1, seed }); assert.ok(g.done, s.key); picks = g.picks; }
  }
});

test('action scenes can be won on every difficulty', () => {
  for (const difficulty of Object.keys(DIFFICULTY)) for (const id of ['kingwen/waste', 'bugs/highway', 'pool/flat', 'redcoast6/nightshift', 'guzheng/canal', 'sophon/collider']) {
    const g = play(make(id, { difficulty })); assert.ok(g.done, `${id} on ${difficulty}`);
  }
});

test('any beat can be resumed from or skipped', () => {
  for (const s of SCENES) s.beats.forEach((b, i) => {
    if (!b.k || b.if) return;
    const g = make(s.key, { beat: i }); g.step(1 / 60);
    assert.equal(g.beat?.k, b.k, `${s.key}:${i}`);
    assert.ok(Number.isFinite(g.p.x + g.p.y + g.p.z));
    g.skipBeat(); assert.notEqual(g.beat?.b, b, `${s.key}:${i} ${b.k}`);
  });
});

test('saves are validated and bounded', () => {
  let d = C.blank(); assert.ok(C.validSave(d)); assert.ok(!C.hasProgress(d));
  d = C.checkpoint(d, 5, 12, '123'); assert.ok(C.validSave(d) && C.hasProgress(d)); assert.equal(C.resumeAt(d), 5);
  d = C.record(d, 5, 1e9, 4, '123'); assert.ok(C.validSave(d)); assert.equal(d.at, 6); assert.equal(d.beat, 0); assert.ok(C.isDone(d, 5)); assert.equal(C.countDone(d), 1);
  const last = SCENES.length - 1; assert.equal(C.record(d, last, 1, 0, '').at, last); assert.ok(C.isDone(C.record(d, last, 1, 0, ''), last));
  for (const bad of [null, [], { ...d, at: -1 }, { ...d, picks: '9' }, { ...d, picks: 'x'.repeat(3) }, { ...d, picks: '1'.repeat(97) }, { ...d, extra: 1 }, { ...d, done: [1] }]) assert.ok(!C.validSave(bad));
});

test('choices wait out a grace period, and the moment waits when the clock runs out', () => {
  const g = at('madness/stage', 'choice'), B = g.beat;
  assert.equal(g.choose(0), false, 'too early');
  run(g, B.limit + 0.1);
  assert.equal(g.beat, B); assert.equal(B.limit, 0); assert.ok(g.events.some(e => e.type === 'timeout'));
  assert.ok(g.choose(1)); assert.equal(C.chosen(g.picks, B.b.n), 1); assert.equal(g.flags.called_out, 1);
  assert.equal(at('madness/stage', 'choice', 0, { timer: 0 }).beat.limit, 0);
  assert.ok(at('madness/stage', 'choice', 0, { timer: 2 }).beat.limit > B.b.secs * 1.9);
});

test('consequences carry forward and replaying rewinds them', () => {
  const picks = picksFor(has('offered_trip'));
  assert.equal(C.flagsAt(picks).offered_trip, 1); assert.equal(C.flagsAt(picks, 0).offered_trip, undefined);
  assert.ok(C.echoes(CHOICES[0], 0) > 0);
  const heard = p => { const g = make('ruins/ruins', { picks: p }), b = new Bot(g, { talkS: 0, gap: 0 }), out = []; for (let i = 0; i < 6000 && !g.done; i++) { g.step(1 / 30, b.think(1 / 30)); for (const e of g.events) if (e.type === 'line') out.push(e.b); g.events.length = 0; } return out; };
  assert.ok(heard(picks).some(b => b.if === 'offered_trip')); assert.ok(!heard('').some(b => b.if === 'offered_trip'));
});

test('standing changes how later scenes play', () => {
  const base = make('ruins/ruins');
  for (const p of C.PERKS) assert.ok(Object.keys(C.STANDING).some(k => C.test(p.if, C.flagsAt(picksFor(has(k))))), `${p.id} can be earned`);
  assert.ok(make('ruins/ruins', { picks: picksFor(has('reason')) }).window > base.window);
  assert.ok(make('ruins/ruins', { picks: picksFor(has('shi')) }).pressure < base.pressure);
  assert.ok(at('guzheng/briefing', 'choice', 0, { picks: picksFor(has('heart')) }).beat.limit > at('guzheng/briefing', 'choice').beat.limit);
  const ends = [{}, { heart: 10 }, { reason: 10 }, { doubt: 6, heart: 3 }, { heart: 8, reason: 8 }].map(f => C.verdict(f)[0]);
  assert.equal(new Set(ends).size, ends.length);
});

test('particular decisions change particular moments', () => {
  for (const x of C.FATES) {
    const s = sceneById(x.scene), picks = picksFor(has(x.if));
    assert.ok(s && picks, x.if);
    const from = CHOICES.find(b => b.items.some(has(x.if))); assert.ok(from.scene <= s.i, `${x.if} is decided too late`);
    const g = at(x.scene, x.beat, 0, { picks }), plain = at(x.scene, x.beat);
    assert.ok(g.events.some(e => e.type === 'fate'), x.if);
    assert.equal(plain.fate, 1); assert.equal(Math.sign(g.fate - 1), Math.sign(x.k - 1), x.if);
    if (x.k < 1) { const h = play(make(x.scene, { picks })); assert.ok(h.done, x.if); }
  }
});

test('every decision a choice records matters somewhere', () => {
  const used = new Set(C.FATES.map(x => x.if));
  const note = c => { for (const part of (c || '').split(',')) { const m = /^!?([a-z_]+)/.exec(part.trim()); if (m) used.add(m[1]); } };
  for (const s of SCENES) walk(s.beats, b => { note(b.if); for (const it of b.items || []) note(it.if); });
  const idle = new Set();
  for (const b of CHOICES) for (const it of b.items) for (const f of it.set || []) if (!/[+-]\d+$/.test(f) && !used.has(f)) idle.add(f);
  assert.deepEqual([...idle], []);
});

test('wrong deductions are struck out', () => {
  const g = at('shooter/home', 'deduce'), B = g.beat; run(g, 0.5);
  const bad = B.opts.find(o => o.it.bad); g.choose(bad.i); g.skipTalk(); run(g, 0.5);
  assert.equal(g.beat, B); assert.equal(g.choose(bad.i), false);
  assert.ok(g.choose(B.opts.find(o => !o.it.bad).i)); assert.equal(g.stats.right, 0);
});

test('notes are kept, and another observer can point out a clue', () => {
  const g = at('shooter/home', 'find'), t = g.beat.targets[0];
  assert.equal(g.share(g.clueId(t)), t); assert.ok(t.shared); assert.ok(!g.beat.targets[1].shared);
  assert.equal(g.share(31), null);
  const h = play(make('shooter/home')); assert.ok(h.facts.length > 0); assert.equal(h.stats.kept, h.facts.length);
});

test('the crowd holds Ye back however hard she pushes', () => {
  const g = at('madness/stage', 'go'), B = g.beat; assert.ok(B.b.blocked);
  run(g, 3); assert.equal(g.beat, B, 'standing still does nothing');
  let near = Infinity;
  run(g, T.blockedS + 0.5, g => { if (g.beat === B) near = Math.min(near, g.dist(B.dest)); return I({ mz: 1, yaw: Math.atan2(B.dest.x - g.p.x, B.dest.z - g.p.z) }); });
  assert.notEqual(g.beat, B); assert.ok(near > B.keep - 0.5);
});

test('movement starts quickly, stops sooner and ignores frame rate', () => {
  const dist = hz => { const g = at('madness/campus', 'go'); const z = g.p.z; run(g, 2, I({ mz: 1, yaw: Math.PI }), hz); return z - g.p.z; };
  const d = [30, 60, 144].map(dist); assert.ok(d[0] > 3); assert.ok(Math.max(...d) - Math.min(...d) < 0.15, d.join());
  assert.ok(T.stopS < T.accelS);
  const g = at('madness/campus', 'go'); run(g, T.accelS + 0.05, I({ mz: 1, yaw: Math.PI }));
  assert.ok(g.p.speed > T.walkMps * g.L.speed * 0.95); run(g, T.stopS + 0.05); assert.ok(g.p.speed < 0.01);
});

test('clicking a mark walks there and uses it', () => {
  const g = at('madness/ruan', 'find'), t = g.beat.targets[0];
  g.touch(t); run(g, 15); assert.ok(t.done);
});

test('quick actions buffer early presses and forgive misses', () => {
  const g = at('rebellion/standoff', 'act'), B = g.beat;
  g.step(1 / 60, I({ actP: true })); assert.ok(!B.queued, 'far too early');
  run(g, B.ready - T.qteBufferS / 2); g.step(1 / 60, I({ actP: true })); run(g, T.qteBufferS);
  assert.ok(B.hit >= 0); assert.equal(g.stats.perfect, 1);
  const m = at('rebellion/standoff', 'act'); run(m, 0.5 + m.beat.win + 0.1);
  assert.equal(m.fails, 1); assert.ok(m.beat.win > T.qteWindowS, 'the window widens');
  const auto = at('rebellion/standoff', 'act', 0, { autoAct: true }); run(auto, 4); assert.notEqual(auto.beat?.k, 'act');
});

test('a solemn press takes time, and a tap is enough to begin it', () => {
  const g = at('redcoast6/reply', 'press'), B = g.beat;
  run(g, 2); assert.equal(B.prog, 0);
  g.step(1 / 60, I({ actP: true, act: true })); run(g, T.pressSolemnS * 0.5); assert.ok(B.prog > 0.4 && B.prog < 0.6);
  run(g, T.pressSolemnS * 0.6); assert.notEqual(g.beat, B);
});

test('the Chaotic Era kills those who stand in the open, and shelter restores them', () => {
  const g = at('kingwen/waste', 'trek'), B = g.beat;
  run(g, 1); assert.equal(B.life, 1, 'a moment of grace');
  run(g, 4); assert.ok(B.life < 1);
  const fire = B.shelters.find(q => q.kind === 'fire'); g.place(g.p, fire); const low = B.life; run(g, 0.5); assert.ok(g.beat !== B || B.life > low);
  const h = at('kingwen/waste', 'trek'); let n = 0; while (!h.failed && n++ < 3000) h.step(1 / 60);
  assert.ok(h.failed); run(h, T.retryS + 0.1); assert.ok(!h.failed); assert.equal(h.beat.life, 1); assert.ok(h.ease < 1);
  const m = at('kingwen/waste', 'trek', 2); m.beat.life = 1; const seen = [];
  run(m, T.trekPhaseS + 0.2, g => { g.beat.life = 1; for (const e of g.events.splice(0)) seen.push(e.type); return NO_INPUT; });
  assert.ok(seen.indexOf('warn') >= 0 && seen.indexOf('warn') < seen.indexOf('phase'), 'warning comes first');
  assert.equal(m.sky, 'giant'); assert.ok(m.beat.targets.filter(t => t.shelter && t.seen).every(t => t.shelter === 'shade'));
});

test('the drive can be lost and retried, with mercy between knocks', () => {
  const g = at('bugs/highway', 'drive'); let n = 0, hits = [];
  while (!g.failed && n++ < 6000) { const o = g.beat.obs.find(o => !o.hit && o.s > g.beat.s); g.step(1 / 60, I({ mx: o ? Math.sign(o.x - g.beat.x) : 0 })); for (const e of g.events.splice(0)) if (e.type === 'hurt') hits.push(g.t); }
  assert.ok(g.failed); for (let i = 1; i < hits.length; i++) assert.ok(hits[i] - hits[i - 1] >= T.mercyS - 0.05);
  run(g, T.retryS + 0.1); assert.ok(!g.failed); assert.equal(g.beat.hp, T.hpMax);
});

test('Morse digits are distinct and read back from the flashes', () => {
  assert.equal(new Set(MORSE).size, 10);
  MORSE.forEach((code, d) => {
    let out = '', on = 0; const dt = T.morseUnitS / 10;
    const len = [...code].reduce((n, c) => n + (c === '-' ? 4 : 2), 0); for (let t = dt / 2; t < (len + 3) * T.morseUnitS; t += dt) { if (morseAt(d, t).on) on++; else if (on) { out += on > 20 ? '-' : '.'; on = 0; } }
    assert.equal(out, code);
  });
  const g = at('flicker/miyunlab', 'morse'), B = g.beat;
  g.choose(5); g.choose(6); assert.ok(B.helped); assert.equal(B.typed, '');
  for (const d of B.code) g.choose(+d);
  assert.notEqual(g.beat, B);
});

test('logic gates answer by their rules', () => {
  const g = at('newton/qinhall', 'gates'), B = g.beat; run(g, 0.5);
  const wrong = 1 - B.want; g.choose(wrong); assert.equal(B.got, 0); assert.equal(g.choose(wrong), false);
  for (let i = 0; i < B.n; i++) { g.choose(B.want); run(g, 1.6); }
  assert.notEqual(g.beat, B); assert.equal(B.got, B.n);
});

test('the receiver locks only when both dials agree', () => {
  const g = at('redcoast2/monitor', 'tune'), B = g.beat;
  run(g, 3); assert.equal(B.got, 0);
  g.step(1 / 60, I({ aim: { x: 0, y: 0, drag: true, dx: (B.tx - B.x) / 0.9, dy: 0 } }));
  assert.ok(B.in); run(g, T.tuneLockS + 0.1); assert.equal(B.got, 1);
});

test('the same shot falls the same way until the laws break', () => {
  const shoot = (n, off = 0) => { const g = at('pool/flat', 'pool', n), B = g.beat; B.a = B.line + off; g.step(1 / 60, I({ actP: true, act: true })); run(g, 0.05); const path = []; run(g, 1, () => { path.push(B.ball.x, B.ball.y); return NO_INPUT; }); run(g, T.poolSettleS); return { g, B, path }; };
  const a = shoot(0), b = shoot(1); assert.equal(a.B.got, 1); assert.deepEqual(a.path, b.path);
  assert.equal(shoot(0, 0.3).B.tries, 1);
  const c = shoot(3); assert.equal(c.B.got, 1, 'chaos counts however it falls'); assert.notDeepEqual(c.path, a.path);
  const g = at('pool/flat', 'pool'), B = g.beat, x = B.cue.x + Math.cos(B.line), y = B.cue.y + Math.sin(B.line);
  g.step(1 / 60, I({ aim: { x: x / TABLE.w, y: y / TABLE.h, drag: true, dx: 0, dy: 0 } })); assert.ok(B.true, 'pointing at the cloth aims');
});

test('strings are made fast only inside the band', () => {
  const hit = off => { const g = at('guzheng/canal', 'zither'), B = g.beat; B.cool = 0; B.x = B.at + off; g.step(1e-4, I({ actP: true })); run(g, 0.15); return [B.got, g.stats.perfect, B.band]; };
  assert.deepEqual(hit(0).slice(0, 2), [1, 1]); assert.deepEqual(hit(T.zitherBand - 0.02).slice(0, 2), [1, 0]);
  const miss = hit(T.zitherBand + 0.05); assert.equal(miss[0], 0); assert.ok(miss[2] > T.zitherBand, 'the band widens');
});

test('gravity is deterministic, keeps a pair together and makes three bodies chaotic', () => {
  const P = O.advance(O.pair(0.45), 5); assert.ok(Math.abs(Math.hypot(P.b[0].x, P.b[0].y) - 0.45) < 0.03);
  const a = O.advance(O.randomTrio(4), 2), b = O.advance(O.randomTrio(4), 2); assert.equal(a.b[0].x, b.b[0].x);
  assert.equal(O.lifetime(O.eight(), 10), 10);
  const g = at('pendulum/monument', 'orbit'), B = g.beat; g.step(1 / 60, I({ actP: true })); assert.equal(B.st, 'watch');
  run(g, 8, NO_INPUT, 30); assert.ok(B.gap > 0.02, `diverged by ${B.gap}`);
});

test('suns are placed by tapping and keep apart', () => {
  const g = at('copernicus/gothic', 'orbit'), B = g.beat;
  for (let i = 0; i < 3; i++) g.step(1 / 60, I({ aim: { x: 0.2, y: 0.1, up: true } }));
  assert.equal(B.st, 'watch'); assert.equal(B.sys[0].b.length, 4);
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(Math.hypot(B.pts[i][0] - B.pts[j][0], B.pts[i][1] - B.pts[j][1]) > 0.3);
});

test('evolving orbits rewards the longest lived', () => {
  const g = at('problem/temple', 'orbit', 1), B = g.beat; assert.equal(g.choose(0), false);
  run(g, 1); g.choose(B.best); assert.equal(B.got, 1); assert.equal(g.stats.perfect, 1);
});

test('tracking forgives a brief slip', () => {
  const g = at('mozi/summit', 'track'), B = g.beat, m = B.motes[0];
  run(g, 2, () => I({ aim: { x: m.x, y: m.y } })); const got = B.got; assert.ok(got > 1.9);
  run(g, T.trackGraceS * 0.8, I({ aim: { x: 1, y: -1 } })); assert.equal(B.got, got);
  run(g, 2, I({ aim: { x: 1, y: -1 } })); assert.ok(B.got < got);
});

test('missed lights in flight come round again', () => {
  const g = at('redcoast5/signal', 'fly'), B = g.beat;
  run(g, 8, I({ mx: 1, mz: 1 })); assert.ok(g.events.some(e => e.type === 'orbMiss')); assert.equal(B.orbs.length, B.n);
});

test('every instrument can be performed for the player', () => {
  for (const s of SCENES) s.beats.forEach((b, i) => {
    if (!['act', 'hold', 'aim', 'play'].includes(BEATS[b.k]?.mode)) return;
    const g = make(s.key, { beat: i, autoAct: true }); g.step(1 / 30); const B = g.beat;
    for (let n = 0; n < 60 * 30 && !g.done && (g.beat === B || g.stack.length > 1); n++) { if (g.line) g.advance(true); g.step(1 / 30); g.events.length = 0; }
    assert.notEqual(g.beat, B, `${s.key} ${b.k}`); assert.ok(B.prog > 0.99 || g.beat !== B);
  });
});

test('the countdown runs, stops and gives way to words', () => {
  const g = make('shooter/lab'), s0 = g.count.s; run(g, 2); assert.ok(g.count.s < s0 - 1.9);
  g.command({ c: 'count', a: ['stop'] }); const s1 = g.count.s; run(g, 1); assert.equal(g.count.s, s1);
  g.command({ c: 'count', a: ['bugs'] }); assert.ok(g.count.text); g.command({ c: 'count', a: ['off'] }); assert.equal(g.count, null);
});

test('holding steady works with one button', () => {
  const g = at('spring/hut', 'hold'); run(g, 12, I({ act: true })); assert.notEqual(g.beat?.k, 'hold');
});

test('lines advance on their own or wait for the player', () => {
  const g = make('madness/campus'); g.step(1 / 60); const l = g.line; assert.ok(l);
  g.advance(); assert.equal(g.line, l, 'guarded against a stray press');
  run(g, l.dur + T.lineGapS + 0.1); assert.notEqual(g.line, l);
  const m = make('madness/campus', { autoAdvance: false }); run(m, 20); assert.equal(m.line.b, l.b);
  m.skipTalk(); assert.equal(m.beat.k, 'go');
  assert.ok(make('madness/stage').upcoming().length > 0);
});

test('play can resume on the very line that was being spoken', () => {
  for (const s of SCENES) {
    const g = make(s.key), b = new Bot(g, { talkS: 0, gap: 0.1 }), marks = [];
    for (let i = 0; i < 12000 && !g.done; i++) {
      g.step(1 / 30, b.think(1 / 30));
      for (const e of g.events) if (e.type === 'line' && g.bookmark > 0) marks.push([g.bookmark, e.b]);
      g.events.length = 0;
    }
    marks.forEach(([i, line], n) => {
      if (n % 3) return;
      const h = make(s.key, { beat: i, picks: g.picks }); run(h, 3, NO_INPUT, 10);
      for (let k = 0; k < 50 && !h.line; k++) h.step(0.1);
      assert.ok(h.line || h.beat || h.done, `${s.key}:${i}`);
      if (s.beats[i] === line) assert.ok(h.log[0] === line, `${s.key}:${i}`);
    });
  }
});

test('a line waits while its voice is on the way', () => {
  const g = make('madness/campus', { durOf: () => 2 }); g.step(1 / 60); const l = g.line; l.held = true;
  run(g, 3); assert.equal(g.line, l); g.advance(); assert.notEqual(g.line, l, 'but can still be skipped');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { source } from './compile.mjs';
import * as C from '../../games/antimemetics/js/campaign.js';
import { Game, NO_INPUT } from '../../games/antimemetics/js/sim.js';
import { BEATS } from '../../games/antimemetics/js/beats.js';
import { Bot } from '../../games/antimemetics/js/bot.js';
import { T, DIFFICULTY } from '../../games/antimemetics/js/tuning.js';
import { layoutOf } from '../../games/antimemetics/js/world/sets.js';
import { NAMES, bodyOf } from '../../games/antimemetics/js/cast.js';
import { TRACKS } from '../../games/antimemetics/js/tracks.js';
import { VOICES } from '../../games/antimemetics/js/voices.js';

const { CHAPTERS, SCENES, CHOICES, sceneById, walk } = C;
const asset = f => new URL(`../../games/antimemetics/assets/${f}`, import.meta.url);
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

test('story.js matches its sources', () => assert.equal(readFileSync(new URL('../../games/antimemetics/js/story.js', import.meta.url), 'utf8'), source()));

test('every chapter of the book is present and covers its pages', () => {
  assert.equal(CHAPTERS.length, 18);
  const span = p => { const [a, b = a] = p.split('-').map(Number); return [a, b]; };
  const dir = new URL('./story/', import.meta.url);
  readdirSync(dir).sort().forEach((f, i) => {
    const c = CHAPTERS[i], [a, b] = span(c.pages), seen = new Set(); let cur = null;
    for (const l of readFileSync(new URL(f, dir), 'utf8').split('\n')) {
      if (l[0] === '%') cur = span(l.slice(1).trim());
      else if (cur && l.trim() && l[0] !== '@') for (let p = cur[0]; p <= cur[1]; p++) seen.add(p);
    }
    for (let p = a; p <= b; p++) assert.ok(seen.has(p), `${c.id} misses page ${p}`);
    assert.equal(seen.size, b - a + 1, c.id);
  });
});

test('scenes are well formed and every mark they name exists', () => {
  assert.equal(new Set(SCENES.map(s => s.key)).size, SCENES.length);
  assert.ok(SCENES.length <= 90 && CHOICES.length <= C.MAX_PICKS);
  for (const s of SCENES) {
    const L = layoutOf(s), cast = new Set([s.who, ...Object.keys(L.cast)]);
    assert.ok(s.beats.length < 255 && L.spots.start, s.key);
    for (const c of s.o.cast || []) { const [i, a] = c.split('@'); cast.add(i); assert.ok(L.spots[a], `${s.key}: ${a}`); }
    const need = n => assert.ok(L.spots[n] || cast.has(n), `${s.key}: missing ${n}`);
    if (s.o.music !== 'none') assert.ok(TRACKS[s.o.music], s.o.music);
    walk(s.beats, b => {
      if (b.w) assert.ok(b.w in NAMES, b.w);
      if (b.c === 'enter') { cast.add(b.a[0]); if (b.a[1] !== 'behindyou') need(b.a[1]); }
      if (b.c === 'move') need(b.a[1]);
      if (b.c === 'look') need(b.a[0]);
      if (b.c === 'music' && b.a[0] !== 'none') assert.ok(TRACKS[b.a[0]]);
      if (!b.k) return;
      assert.ok(BEATS[b.k], b.k); assert.ok(b.g, `${s.key}: ${b.k} has no goal`);
      if (['use', 'go', 'flee', 'sneak', 'swim'].includes(b.k)) need(b.arg);
      if (b.target) need(b.target);
      if (b.k === 'find' || b.k === 'sketch') for (const i of b.items) { need(i.at); assert.ok(i.label); }
      if (b.k === 'choice') { assert.ok(b.items.length <= 8 && b.items.filter(i => !i.mute && !i.if).length >= 1, b.g); }
      if (b.k === 'deduce') assert.ok(b.items.some(i => !i.bad), b.g);
    });
    for (const id of [...cast]) { const body = bodyOf(id, s); if (body) assert.ok(existsSync(asset(`cast/${body}.bin`)), body); }
    for (const e of L.extras) assert.ok(existsSync(asset(`cast/${e.body}.bin`)), e.body);
  }
  for (const t of [...Object.keys(TRACKS), 'concerto']) assert.ok(existsSync(asset(`music/${t}.mp3`)), t);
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
  assert.ok(C.validSave(C.record(C.blank(), 70, 100, 3, picks)));
});

test('other paths through the choices also finish', () => {
  for (const seed of [3, 11]) {
    let picks = '';
    for (const s of SCENES) { if (!s.choices.length && !JSON.stringify(s.beats).includes('"if"')) continue; const g = play(make(s.key, { picks }), { pick: 1, seed }); assert.ok(g.done, s.key); picks = g.picks; }
  }
});

test('action scenes can be won on every difficulty', () => {
  for (const difficulty of Object.keys(DIFFICULTY)) for (const id of ['intro/b8', 'where/stairs', 'ojai/house', 'hatered/street', 'wild/limo', 'tombstone/lock']) {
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
  assert.equal(C.record(d, 70, 1, 0, '').at, 70);
  for (const bad of [null, [], { ...d, at: -1 }, { ...d, picks: '9' }, { ...d, picks: 'x'.repeat(3) }, { ...d, picks: '1'.repeat(97) }, { ...d, extra: 1 }, { ...d, done: [1] }]) assert.ok(!C.validSave(bad));
});

test('choices wait out a grace period, then the clock decides', () => {
  const g = at('prelude/archive', 'choice'), B = g.beat;
  assert.equal(g.choose(0), false, 'too early');
  assert.ok(!B.opts.some(o => o.it.mute));
  run(g, B.limit + 0.1);
  assert.equal(C.chosen(g.picks, B.b.n), B.mute); assert.equal(g.flags.clerk_none, 1);
  const free = at('prelude/archive', 'choice', 0, { timer: 0 }); run(free, 30); assert.equal(free.beat.k, 'choice');
  assert.ok(at('prelude/archive', 'choice', 0, { timer: 2 }).beat.limit > B.limit * 1.9);
  const i = CHOICES.findIndex(b => !b.items.some(it => it.mute)), s = SCENES[CHOICES[i].scene];
  const w = at(s.key, 'choice', s.beats.filter(b => b.k === 'choice').indexOf(CHOICES[i])); run(w, 30);
  assert.equal(w.beat.k, 'choice', 'without a scripted silence the moment waits'); assert.ok(w.choose(w.beat.opts[0].i));
});

test('consequences carry forward and replaying rewinds them', () => {
  const picks = picksFor(has('clerk_warn'));
  assert.equal(C.flagsAt(picks).clerk_warn, 1); assert.equal(C.flagsAt(picks, 0).clerk_warn, undefined);
  assert.ok(C.echoes(CHOICES[0], 0) > 0);
  const heard = p => { const g = make('epilogue/vault', { picks: p }), out = []; for (let i = 0; i < 4000 && !g.done; i++) { g.step(1 / 30, (g.bot ||= new Bot(g, { talkS: 0, gap: 0 })).think(1 / 30)); for (const e of g.events) if (e.type === 'line') out.push(e.b); g.events.length = 0; } return out; };
  assert.ok(heard(picks).some(b => b.if === 'clerk_warn')); assert.ok(!heard('').some(b => b.if === 'clerk_warn'));
  // an earned answer
  const b = CHOICES.find(b => b.items.some(it => it.if === 'promised')), s = SCENES[b.scene], n = s.beats.filter(x => x.k === 'choice').indexOf(b);
  assert.ok(at(s.key, 'choice', n, { picks: picksFor(has('promised')) }).beat.opts.some(o => o.earned));
  assert.ok(!at(s.key, 'choice', n).beat.opts.some(o => o.earned));
});

test('standing changes how later scenes play', () => {
  const base = make('tombstone/north');
  assert.ok(make('tombstone/north', { picks: picksFor(has('duty')) }).window > base.window);
  assert.ok(make('tombstone/north', { picks: picksFor(has('adam')) }).factLife > base.factLife);
  assert.ok(make('tombstone/north', { picks: picksFor(has('lee')) }).pressure <= base.pressure);
  assert.ok(make('tombstone/north', { picks: picksFor(it => has('lee')(it) || has('oli')(it) || has('ives')(it)) }).pressure < base.pressure);
  assert.ok(at('tombstone/garden', 'choice', 0, { picks: picksFor(has('heart')) }).beat.limit > at('tombstone/garden', 'choice').beat.limit);
  assert.ok(make('green/vault', { picks: picksFor(has('mahlo')) }).doses > make('green/vault').doses);
  assert.notEqual(C.verdict({ heart: 10 })[0], C.verdict({ duty: 10 })[0]);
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
  const g = at('induction/office', 'deduce'), B = g.beat; run(g, 0.5);
  const bad = B.opts.find(o => o.it.bad); g.choose(bad.i); g.skipTalk(); run(g, 0.5);
  assert.equal(g.beat, B); assert.equal(g.choose(bad.i), false);
  assert.ok(g.choose(B.opts.find(o => !o.it.bad).i)); assert.equal(g.stats.right, 0);
});

test('memories fade unless written down, and wipes spare only paper', () => {
  const g = at('prelude/archive', 'find');
  const a = g.learn('a', true), b = g.learn('b', true), c = g.learn('c', false);
  a.life = 5; assert.ok(g.jot()); assert.ok(a.kept);
  run(g, g.factLife + 1, NO_INPUT, 10);
  assert.ok(b.lost && !a.lost && !c.lost);
  g.takeDose(true); const d = g.learn('d', true); run(g, 10, NO_INPUT, 10); assert.equal(d.life, g.factLife, 'mnestics hold memories');
  g.wipe(); assert.ok(c.lost && d.lost && !a.lost);
  g.notes = 0; g.learn('e'); assert.equal(g.jot(), false);
});

test('hidden things need a mnestic, or a colleague', () => {
  const g = at('induction/office', 'find'); g.dose = 0; run(g, 0.1);
  const t = g.beat.targets[0]; assert.ok(!t.seen); g.touch(t); assert.ok(!t.done);
  g.share(g.clueId(t)); run(g, 0.1); assert.ok(t.seen); assert.ok(!g.beat.targets[1].seen);
  g.doses = 0; g.step(1 / 60, I({ altP: true })); run(g, 0.1); assert.ok(g.beat.targets[1].seen, 'never locked away');
});

test('movement starts quickly, stops sooner and ignores frame rate', () => {
  const dist = hz => { const g = at('immemorial/forest', 'go'); const z = g.p.z; run(g, 2, I({ mz: 1, yaw: Math.PI }), hz); return z - g.p.z; };
  const d = [30, 60, 144].map(dist); assert.ok(d[0] > 3); assert.ok(Math.max(...d) - Math.min(...d) < 0.15, d.join());
  assert.ok(T.stopS < T.accelS);
  const g = at('immemorial/forest', 'go'); run(g, T.accelS + 0.05, I({ mz: 1, yaw: Math.PI }));
  assert.ok(g.p.speed > T.walkMps * g.L.speed * 0.95); run(g, T.stopS + 0.05); assert.ok(g.p.speed < 0.01);
});

test('clicking a mark walks there and uses it', () => {
  const g = at('prelude/archive', 'find'), t = g.beat.targets[0];
  g.touch(t); run(g, 15); assert.ok(t.done);
});

test('quick actions buffer early presses and forgive misses', () => {
  const g = at('induction/office', 'act'), B = g.beat;
  g.step(1 / 60, I({ actP: true })); assert.ok(!B.queued, 'far too early');
  run(g, B.ready - T.qteBufferS / 2); g.step(1 / 60, I({ actP: true })); run(g, T.qteBufferS);
  assert.ok(B.hit >= 0); assert.equal(g.stats.perfect, 1);
  const m = at('induction/office', 'act'); run(m, 0.5 + m.beat.win + 0.1);
  assert.equal(m.fails, 1); assert.ok(m.beat.win > T.qteWindowS, 'the window widens');
  const auto = at('induction/office', 'act', 0, { autoAct: true }); run(auto, 4); assert.notEqual(auto.beat?.k, 'act');
});

test('fights buffer strikes, grant mercy and can be lost and retried', () => {
  const g = at('ojai/house', 'fight'), B = g.beat, f = B.foe;
  g.step(1 / 60, I({ actP: true })); run(g, T.strikeS - T.strikeBufferS / 2); g.step(1 / 60, I({ actP: true }));
  assert.ok(g.buf > 0); g.clearInput(); assert.equal(g.buf, 0);
  let n = 0; while (!g.failed && n++ < 6000) g.step(1 / 60);
  assert.ok(g.failed); assert.ok(f.hp <= f.max);
  run(g, T.retryS + 0.1); assert.ok(!g.failed); assert.equal(g.beat.hp, T.hpMax); assert.ok(g.ease < 1);
});

test('standing still in a chase or moving while watched fails', () => {
  const g = at('intro/b8', 'flee'); run(g, 10); assert.ok(g.stats.fails > 0);
  const s = at('hatered/street', 'sneak'); s.beat.st = 'watch'; s.beat.st_t = 10;
  run(s, 3, g => I({ mz: 1, yaw: Math.sin(g.t * 3) > 0 ? 0 : Math.PI })); assert.ok(s.stats.fails > 0);
});

test('rhythm windows', () => {
  const hit = off => { const g = at('hatered/stage', 'rhythm'), B = g.beat, n = B.notes[0]; B.clock = n.t + off - 1 / 60; g.step(1 / 60, I({ lanes: [n.lane] })); return n.st; };
  assert.equal(hit(0), 2); assert.equal(hit(T.rhythmGoodS - 0.02), 1); assert.equal(hit(-(T.rhythmGoodS + 0.03)), 0);
});

test('holding steady works with one button', () => {
  const g = at('induction/office', 'hold'); run(g, 12, I({ act: true })); assert.notEqual(g.beat?.k, 'hold');
});

test('lines advance on their own or wait for the player', () => {
  const g = make('prelude/archive'); g.step(1 / 60); const l = g.line; assert.ok(l);
  g.advance(); assert.equal(g.line, l, 'guarded against a stray press');
  run(g, l.dur + T.lineGapS + 0.1); assert.notEqual(g.line, l);
  const m = make('prelude/archive', { autoAdvance: false }); run(m, 20); assert.equal(m.line.b, l.b);
  m.skipTalk(); assert.equal(m.beat.k, 'use');
  assert.ok(make('induction/office').upcoming().length > 0);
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
  const g = make('prelude/archive', { durOf: () => 2 }); g.step(1 / 60); const l = g.line; l.held = true;
  run(g, 3); assert.equal(g.line, l); g.advance(); assert.notEqual(g.line, l, 'but can still be skipped');
});

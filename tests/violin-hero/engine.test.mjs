import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { T, LEVELS, FEEL } from '../../games/violin-hero/js/tuning.js';
import { SONGS } from '../../games/violin-hero/js/songs.js';
import { compile, parseMelody, parseChords, pitch } from '../../games/violin-hero/js/score.js';
import { buildChart, starsFor } from '../../games/violin-hero/js/chart.js';
import { Engine, HIT, MISS, PENDING, SKIP } from '../../games/violin-hero/js/engine.js';
import { Bot } from '../../games/violin-hero/js/bot.js';
import { lessonChart, lessonText, LESSON } from '../../games/violin-hero/js/lesson.js';
import { SETLIST } from '../../games/violin-hero/js/quartet.js';
import { BANK } from '../../games/violin-hero/js/bank.js';
import * as R from '../../games/violin-hero/js/records.js';

// A hand-made chart for exercising single rules.
function chart(list, level = 2, extra = {}) {
  const notes = list.map((n, i) => ({ i, lane: 0, lane2: -1, len: 0, kind: 'bow', hand: false, from: -1, vib: false, acc: false, phrase: -1, x: [], tied: false, head: -1, dir: 1, p: 69, src: i, srcEnd: i, sec: 0, ...n }));
  return { id: 't', level, L: LEVELS[level], manual: true, notes, phrases: [], owner: [], par: 1000, spb: 0.5, length: 60, ...extra };
}
const eng = (list, o = {}, level = 2, extra) => { const ev = []; const e = new Engine(chart(list, level, extra), { on: x => ev.push(x), ...o }); e.ev = ev; e.update(0); return e; };
const W = T.goodSec;

test('notation parses pitches, ties, chords and rejects broken bars', () => {
  assert.equal(pitch('A4'), 69); assert.equal(pitch('Bb3'), 58); assert.equal(pitch('F#5'), 78);
  const m = parseMelody("A4:1 C5:.5~ r:.5 E5+A4:2! | -:2 r:2 |");
  assert.equal(m.notes.length, 3); assert.ok(m.notes[1].slur); assert.equal(m.notes[2].d, 4); assert.deepEqual(m.notes[2].x, [69]); assert.ok(m.notes[2].grand);
  assert.throws(() => parseMelody('A4:3 |'));
  assert.throws(() => parseMelody('H4:1'));
  const c = parseChords('Dm | A7/C# . G .');
  assert.equal(c.len, 8); assert.equal(c.chords[1].bass, 1); assert.equal(c.chords[1].d, 2);
});

// The backing tracks were rendered from this harmony. Re-render before changing it.
const RENDERED = { daybreak: '48d03daee0', tango: 'f0848fadf8', neon: '3de48b8faf', reel: 'e2ed1a64d6', inferno: 'cf6dd6c809' };
test('every piece compiles, stays on the violin and matches its recording and setlist slot', () => {
  assert.equal(SONGS.length, SETLIST.length);
  SONGS.forEach((s, i) => {
    const sc = compile(s);
    assert.equal(SETLIST[i][0], s.id); assert.equal(SETLIST[i][1], Math.round(sc.length * 1000));
    const f = new URL(`../../games/violin-hero/assets/${s.id}.mp3`, import.meta.url);
    assert.ok(existsSync(f)); assert.ok(Math.abs(statSync(f).size * 8 / 80000 - sc.length) < 6, 'recording length');
    const h = createHash('sha1').update(JSON.stringify([s.bpm, sc.chords.map(c => [c.b, c.d, c.sym]), sc.sections.map(x => [x.style, x.b, x.energy])])).digest('hex').slice(0, 10);
    assert.equal(h, RENDERED[s.id], `${s.id} harmony changed since rendering`);
    sc.lead.forEach((n, k) => {
      for (const p of [n.p, ...n.x]) assert.ok(p >= 55 && p <= 96, `${s.id} pitch ${p}`);
      const nx = sc.lead[k + 1]; if (nx) assert.ok(nx.t >= n.t + n.dur - 1e-6);
    });
  });
  for (const kind of ['a', 's', 'p']) assert.ok(BANK.z.filter(z => z[0] === kind).length >= 8);
});

test('charts are ordered, playable and grow with difficulty', () => {
  for (const s of SONGS) {
    const sc = compile(s); let prev = 0;
    LEVELS.forEach((L, l) => {
      const c = buildChart(sc, l), id = `${s.id}/${L.id}`;
      assert.ok(c.notes.length >= prev * 0.95, id); prev = c.notes.length;
      assert.ok(c.phrases.length >= 4, id);
      assert.ok(c.notes.some(n => n.vib), `${id} has vibrato`);
      assert.equal(c.notes.some(n => n.hand), L.handBow > 0, id);
      const used = new Set();
      c.notes.forEach((n, i) => {
        assert.equal(n.i, i); assert.ok(n.lane >= 0 && n.lane <= 3); used.add(n.lane);
        assert.ok(n.dir === 1 || n.dir === -1);
        if (n.lane2 >= 0) assert.equal(Math.abs(n.lane2 - n.lane), 1);
        const nx = c.notes[i + 1];
        if (nx) { assert.ok(nx.t > n.t, id); assert.ok(n.t + n.len <= nx.t + 1e-6, `${id} overlap at ${n.t}`); }
        if (n.kind === 'turn') { const p = c.notes[n.from]; assert.ok(p.tied); assert.equal(p.lane, n.lane); assert.equal(n.dir, -p.dir); }
        if (n.kind === 'slur') { const p = c.notes[n.from]; assert.equal(n.from, i - 1); assert.equal(n.dir, p.dir); assert.ok(!n.hand); }
        assert.ok(n.len <= L.turnSec * 1.6 + sc.spb, `${id} stroke too long`);
      });
      assert.equal(used.size, 4, id);
      for (const p of c.phrases) for (let i = p.a; i <= p.z; i++) assert.equal(c.notes[i].phrase, p.id);
    });
  }
});

function play(c, o = {}, b = {}, fps = 60) {
  const e = new Engine(c, o), bot = new Bot(e, b);
  for (let t = -1; t < c.length + 1; t += 1 / fps) { bot.update(t); e.update(t); }
  e.finish(); return e;
}
test('a flawless player full-combos every chart in both bowing styles', () => {
  for (const s of SONGS) for (let l = 0; l < 4; l++) for (const auto of [false, true]) {
    const c = buildChart(compile(s), l), e = play(c, { auto }, {}, 30), r = e.result();
    assert.ok(r.full, `${s.id}/${l}/${auto}: ${r.counts.miss} missed`);
    assert.equal(r.holdsDone, r.holds); assert.equal(r.stars, 5); assert.equal(r.strays, 0);
    assert.ok(r.score < R.MAX_SCORE); assert.ok(r.crescendos >= 1);
  }
});
test('results do not depend on frame rate', () => {
  const c = buildChart(compile(SONGS[1]), 2);
  const [a, b, d] = [30, 60, 144].map(f => play(c, {}, { crescendo: false }, f).result());
  assert.equal(a.hits, d.hits); assert.ok(Math.abs(a.score - d.score) / d.score < 0.01); assert.ok(Math.abs(b.score - d.score) / d.score < 0.01);
});
test('doing nothing ends the show, except with no-fail', () => {
  const c = buildChart(compile(SONGS[0]), 2);
  const e = new Engine(c); for (let t = 0; t < c.length; t += 0.1) e.update(t);
  assert.ok(e.failed && e.over);
  const f = new Engine(c, { noFail: true }); for (let t = 0; t < c.length; t += 0.1) f.update(t);
  f.finish(); assert.ok(!f.failed); assert.equal(f.result().stars, 0); assert.equal(f.score, 0);
});

test('timing windows: just inside and just outside', () => {
  const at = (err) => { const e = eng([{ t: 1 }], { auto: true }); e.press(0, 1 + err); e.update(2); return e.notes[0].st === HIT ? e.notes[0].grade : 'miss'; };
  assert.equal(at(0), 'perfect'); assert.equal(at(T.perfectSec - 0.002), 'perfect'); assert.equal(at(-T.perfectSec + 0.002), 'perfect');
  assert.equal(at(T.perfectSec + 0.003), 'great'); assert.equal(at(-(T.greatSec + 0.003)), 'good');
  assert.equal(at(W - 0.002), 'good'); assert.equal(at(-W + 0.002), 'good');
  assert.equal(at(W + 0.01), 'miss'); assert.equal(at(-W - 0.01), 'miss');
});
test('wrong string does not score; a stray right after a hit is forgiven', () => {
  const e = eng([{ t: 1 }, { t: 1.5 }], { auto: true });
  e.press(2, 1); assert.equal(e.notes[0].st, PENDING); assert.equal(e.stats.strays, 1);
  e.press(0, 1.01); e.press(3, 1.03); assert.equal(e.stats.strays, 1); assert.equal(e.combo, 1);
});
test('true bowing needs the string and the right direction', () => {
  const mk = (lv = 2) => eng([{ t: 1, hand: true, dir: 1, lane: 2 }], {}, lv);
  let e = mk(); e.press(2, 0.9); e.update(0.95); assert.equal(e.notes[0].st, PENDING);
  e.bow(1, 1); assert.equal(e.notes[0].grade, 'perfect');
  e = mk(); e.press(2, 0.9); e.bow(-1, 1); assert.equal(e.notes[0].st, PENDING); assert.ok(e.ev.some(x => x.type === 'wrongWay'));
  e.bow(1, 1.05); assert.equal(e.notes[0].st, HIT);
  e = mk(1); e.press(2, 0.9); e.bow(-1, 1); assert.equal(e.notes[0].st, HIT, 'either way on Medium');
  e = mk(); e.press(1, 0.9); e.bow(1, 1); e.update(1.5); assert.equal(e.notes[0].st, MISS);
  assert.equal(e.ev.find(x => x.type === 'miss').why, 'finger');
  e = mk(); e.press(2, 0.9); e.update(1.5); assert.equal(e.ev.find(x => x.type === 'miss').why, 'bow');
});
test('finger and bow may land slightly apart, in either order', () => {
  let e = eng([{ t: 1, hand: true }]); e.bow(1, 1); e.press(0, 1 + T.bowBufferSec - 0.01);
  assert.equal(e.notes[0].st, HIT); assert.equal(e.notes[0].err, 0);
  e = eng([{ t: 1, hand: true }]); e.bow(1, 0.95); e.update(0.95 + T.bowBufferSec + 0.01); e.press(0, 1.06); assert.equal(e.notes[0].st, PENDING);
  e = eng([{ t: 1, hand: true }]); e.press(0, 0.95); e.release(0, 0.98); e.bow(1, 1); assert.equal(e.notes[0].st, HIT);
  e = eng([{ t: 1, hand: true }]); e.press(0, 0.7); e.release(0, 0.8); e.bow(1, 1); e.update(1.5); assert.equal(e.notes[0].st, MISS);
});
test('slurs need only a finger; grand strokes need only the bow', () => {
  const e = eng([{ t: 1, hand: true }, { t: 1.2, lane: 1, kind: 'slur', from: 0 }, { t: 2, kind: 'open', hand: true, dir: -1 }]);
  e.press(0, 1); e.bow(1, 1); e.press(1, 1.2); assert.equal(e.notes[1].st, HIT); assert.equal(e.stats.slurs, 1);
  e.bow(-1, 2); assert.equal(e.notes[2].st, HIT);
  const q = eng([{ t: 1, kind: 'open', hand: true }], { auto: true }); q.press(3, 1); assert.equal(q.notes[0].st, HIT);
});
test('sustains pay over time, forgive an early lift and allow a quick regrab', () => {
  const run = lift => { const e = eng([{ t: 1, len: 1 }], { auto: true }); e.press(0, 1); e.update(lift); e.release(0, lift); e.update(3); return e; };
  const full = run(2.1), near = run(2 - T.releaseGraceSec + 0.02), early = run(1.4);
  assert.equal(full.stats.holdsDone, 1); assert.equal(near.stats.holdsDone, 1); assert.equal(early.stats.holdsDone, 0);
  assert.equal(full.score, T.perfectPoints + 2 * T.holdPointsPerBeat + T.holdDoneBonus);
  assert.ok(early.score < near.score && early.combo === 1);
  const e = eng([{ t: 1, len: 1 }], { auto: true }); e.press(0, 1); e.release(0, 1.3); e.update(1.35); e.press(0, 1.3 + T.regrabSec - 0.02); e.update(2.5);
  assert.equal(e.stats.holdsDone, 1); assert.equal(e.stats.strays, 0);
});
test('bow changes continue a sustain in both styles', () => {
  const list = [{ t: 1, len: 1, tied: true, hand: true }, { t: 2, len: 1, kind: 'turn', from: 0, head: 0, dir: -1, hand: true }];
  let e = eng(list); e.press(0, 1); e.bow(1, 1); e.update(1.9); e.bow(-1, 2); e.update(3.2);
  assert.equal(e.stats.turns, 1); assert.equal(e.stats.holdsDone, 2);
  e = eng(list, { auto: true }); e.press(0, 1); e.update(1.9); e.release(0, 1.9); e.press(0, 2); e.update(3.2);
  assert.equal(e.stats.turns, 1); assert.equal(e.stats.holdsDone, 2);
  e = eng(list); e.press(0, 1); e.bow(1, 1); e.update(2.5); assert.equal(e.notes[1].st, MISS);
});
test('double stops', () => {
  let e = eng([{ t: 1, lane: 2, lane2: 1 }], { auto: true }); e.press(1, 1); e.press(2, 1.03); assert.equal(e.notes[0].grade, 'perfect');
  e = eng([{ t: 1, lane: 2, lane2: 1 }], { auto: true }); e.press(1, 1); e.update(1 + T.chordGraceSec + 0.01); assert.equal(e.notes[0].grade, 'good');
  e = eng([{ t: 1, lane: 2, lane2: 1, hand: true }]); e.press(1, 0.9); e.press(2, 0.9); e.bow(1, 1); assert.equal(e.notes[0].st, HIT);
});
test('vibrato charges crescendo only on marked sustains', () => {
  const go = (vib, on, o) => { const e = eng([{ t: 1, len: 1.5, vib }], { auto: true, ...o }); e.press(0, 1); e.vibrato(on, 1); for (let t = 1; t < 3; t += 0.02) e.update(t); return e; };
  assert.ok(go(true, true).charge > 0.05); assert.equal(go(true, false).charge, 0); assert.equal(go(false, true).charge, 0);
  assert.ok(go(true, true).score > go(true, false).score); assert.ok(go(true, false, { autoVib: true }).charge > 0.05);
});
test('crescendo: earned by clean phrases, refused when low, doubles and expires', () => {
  const list = [0, 1, 2, 3, 4, 5].map(i => ({ t: 1 + i * 0.5, phrase: i < 3 ? 0 : 1 }));
  const phrases = [{ id: 0, a: 0, z: 2 }, { id: 1, a: 3, z: 5 }];
  let e = eng([...list, { t: 5 }], { auto: true }, 2, { phrases });
  assert.equal(e.crescendo(0.5), false); assert.ok(e.ev.some(x => x.type === 'refuse'));
  for (const n of list) { e.press(0, n.t); e.release(0, n.t + 0.1); }
  assert.ok(e.ready); assert.ok(e.crescendo(4)); assert.equal(e.mult, T.crescendoMult);
  const s = e.score; e.press(0, 5); assert.equal(e.score - s, T.perfectPoints * 2);
  e.update(5 + T.crescendoBeats * 0.5); assert.ok(!e.cresc); assert.ok(e.ev.some(x => x.type === 'crescEnd'));
  e = eng(list, { auto: true }, 2, { phrases });
  for (const n of list.slice(1)) { e.press(0, n.t); e.release(0, n.t + 0.1); }
  assert.equal(e.charge, T.phraseCharge);
});
test('multiplier climbs with the streak and resets on a miss', () => {
  const list = Array.from({ length: 40 }, (_, i) => ({ t: 1 + i * 0.3 }));
  const e = eng(list, { auto: true });
  for (let i = 0; i < 30; i++) { e.press(0, list[i].t); e.release(0, list[i].t + 0.1); }
  assert.equal(e.mult, 4); e.update(list[31].t); assert.equal(e.mult, 1); assert.equal(e.maxCombo, 30);
});
test('input after the end, while cleared, or for skipped notes is inert', () => {
  const e = eng([{ t: 1, len: 1 }, { t: 3 }], { auto: true });
  e.press(0, 1); e.clear(); assert.equal(e.holds.length, 0); assert.deepEqual(e.down, [0, 0, 0, 0]);
  e.release(0, 1.2); assert.equal(e.combo, 1);
  e.finish(); const s = e.score; e.press(0, 3); e.bow(1, 3); assert.equal(e.crescendo(3), false); assert.equal(e.score, s);
  const late = new Engine(chart([{ t: 1 }, { t: 5 }]), { auto: true, startAt: 3 });
  assert.equal(late.notes[0].st, SKIP); late.press(0, 5); late.finish();
  assert.equal(late.result().total, 1); assert.equal(late.counts.miss, 0); assert.equal(late.result().full, false);
});
test('feel switches can be turned off', () => {
  FEEL.timingTiers = false;
  try { const e = eng([{ t: 1 }], { auto: true }); e.press(0, 1); assert.equal(e.notes[0].grade, 'great'); } finally { FEEL.timingTiers = true; }
});

test('the warm-up teaches every technique and can be finished', () => {
  for (const manual of [true, false]) {
    const { sc, chart: c } = lessonChart(manual);
    assert.ok(play(c, { auto: !manual, noFail: true }).result().full);
    for (const k of ['pizz', 'bow', 'turn', 'slur', 'open']) assert.ok(c.notes.some(n => n.kind === k), k);
    for (const name of LESSON.form) for (const touch of [true, false]) assert.equal(lessonText(name, { manual, touch, k: { s0: 'A', s1: 'S', s2: 'D', s3: 'F', bowL: 'J', bowR: 'K', vib: 'Space' } }).length, 2);
    assert.ok(sc.length < 60);
  }
});

test('records accumulate and validate', () => {
  const res = { score: 5000, stars: 3, hits: 100, maxCombo: 40, full: false, failed: false };
  let r = R.bank(R.blank(), { song: 1, level: 2, res });
  assert.ok(R.validRecord(r)); assert.deepEqual(R.bestOf(r, 1, 2), { score: 5000, stars: 3 });
  r = R.bank(r, { song: 1, level: 2, res: { ...res, score: 10, stars: 1 } }); assert.equal(R.bestOf(r, 1, 2).score, 5000);
  r = R.bank(r, { song: 0, level: 0, res: { ...res, failed: true } }); assert.equal(R.bestOf(r, 0, 0).score, 0);
  r = R.bank(r, { song: 0, level: 0, res, live: true, won: true }); assert.equal(r.wins, 1); assert.equal(r.plays, 4);
  assert.ok(!R.validRecord({ ...r, extra: 1 })); assert.ok(!R.validRecord({ ...r, stars: '9' }));
  assert.equal(R.rankFor(0).name, 'Busker'); assert.equal(R.rankFor(100).next, null);
  assert.equal(starsFor(0, 100), 0); assert.equal(starsFor(100, 100), 5);
});

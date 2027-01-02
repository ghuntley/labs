// node --test tests/shrek-2/anim/act.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOODS } from '../../../games/shrek-2/core/ids.js';
import { scoreOf, lipsAt, blankVisemes, shapesOf, topOf, Lips, VISEMES, stressAt } from '../../../games/shrek-2/anim/speech.js';
import { GESTURES, SETS, MOOD_SETS, FLAVOUR, CUES } from '../../../games/shrek-2/anim/talk.js';
import { moodOf } from '../../../games/shrek-2/anim/life.js';
import { BANK } from '../../../games/shrek-2/anim/motion.js';
import { ANIM } from '../../../games/shrek-2/anim/tuning.js';
import { C } from '../../../games/shrek-2/anim/body.js';
import { nodeStage } from './node.mjs';

const { S } = await nodeStage(['shrek', 'fiona', 'charming', 'harold', 'puss', 'donkey']);
const one = (ref, p) => { S.clear(); const a = S.add(ref, [0, 0, 0, 0], p); S.step(1 / 30, 5); return a; };
const run = sec => S.step(1 / 30, Math.round(sec * 30));
const say = (a, text, mood = 'cheerful', o = {}) => { S.g.say({ id: o.id || 't', who: a.char, actor: a.id, text, mood, power: 0.8, ...o }, { wait: false }); return a.line; };
const TEXT = 'Look over there! The whole kingdom is waiting for us, and we cannot be late again.';

test('every mood has captured phrases and known gestures', () => {
  for (const m of Object.keys(MOODS)) {
    const f = moodOf(m).f;
    assert.ok(SETS[f], f);
    for (const s of 'mf') assert.ok(BANK.clips[`talk_${f}_${s}4`], `${f} ${s}`);
  }
  for (const l of [...Object.values(SETS), ...Object.values(MOOD_SETS), ...Object.values(FLAVOUR), ...Object.values(CUES).flat()]) for (const g of l) assert.ok(GESTURES[g], g);
  assert.ok(Object.keys(GESTURES).length > 60);
});

test('lines are read for stress, meaning and direction', () => {
  const s = scoreOf({ id: 'a', text: 'No, stop! Why would you do that?', dur: 3, dir: 'Whispering, then a nervous laugh.' });
  assert.equal(s.clauses.length, 3); assert.ok(s.ask && s.shout && s.laugh);
  assert.ok(s.dir.hush && s.dir.shy);
  assert.deepEqual(s.words.slice(0, 3).map(w => w.cue), ['no', 'stop', 'ask']);
  for (let i = 1; i < s.words.length; i++) assert.ok(s.words[i].t >= s.words[i - 1].end - 1e-9);
  assert.ok(s.end <= 3);
  assert.ok(stressAt(s, s.peak[0]) > stressAt(s, s.peak[0] - 0.5) || s.peak[0] < 0.5);
  // Recorded timing wins.
  const r = scoreOf({ id: 'b', text: 'Hello there, friend.', dur: 3, words: [[0.5, 'Hello'], [1, 'there'], [2, 'friend.']], beats: [[2.1, 0.9]] });
  assert.equal(r.words[1].t, 1); assert.equal(r.beats.length, 1); assert.equal(r.beats[0][2].w, 'friend');
  for (const text of ['', '...', '?!', '42']) assert.ok(scoreOf({ text, dur: 1 }).beats.length);
});

test('mouth shapes blend and lips close on m, b and p', () => {
  assert.equal(shapesOf('moon')[0], 'M'); assert.ok(shapesOf('fish').startsWith('F') && shapesOf('fish').endsWith('C')); assert.equal(shapesOf('think')[0], 'T');
  const s = scoreOf({ id: 'c', text: 'Mama bought a purple boat for two.', dur: 3 }), w = blankVisemes();
  let blended = 0, shut = 0, open = 0;
  for (let t = 0; t < 3; t += 0.01) {
    const o = lipsAt(s, t, w), sum = VISEMES.reduce((a, k) => a + w[k], 0);
    assert.ok(sum <= 1.001, `sum ${sum}`);
    if (VISEMES.filter(k => w[k] > 0.15).length > 1) blended++;
    if (w.M > 0.7) { shut++; assert.ok(o < 0.4); }
    open = Math.max(open, o);
  }
  assert.ok(blended > 20 && shut > 3 && open > 0.6, `${blended} ${shut} ${open}`);
  lipsAt(s, 3.2, w); assert.ok(VISEMES.every(k => w[k] < 0.05));
});

test('each kind of face rig gets the shapes it understands', () => {
  const line = { id: 'd', text: 'Oh my, what a wonderful morning.', t: 0.3, dur: 2.5 }, s = scoreOf(line), a = { line, mouth: 0.5 };
  let got;
  const rich = { mouth(o, v, w, st) { got = { o, v, w: w && { ...w }, st }; } }, L2 = new Lips(rich);
  L2.update(1 / 60, a, s, 0.4); assert.ok(got.w && got.st === 0.4 && VISEMES.some(k => got.w[k] > 0));
  line.visemes = { ...blankVisemes(), O: 0.7, U: 0.2 }; line.viseme = 'O';
  L2.update(1 / 60, a, s, 0.4); assert.equal(got.w.O, 0.7); assert.equal(got.v, 'O');
  L2.update(1 / 60, { line: null, mouth: 0 }, s, 0); assert.equal(got.o, 0);
  const old = { faceRig: { visW: {} }, mouth(o, v) { got = { o, v }; this.faceRig.visObj = v; } }, L1 = new Lips(old);
  L1.update(1 / 60, a, s, 0); assert.ok(got.v.O > 0.5);
  delete line.visemes; line.viseme = 'A';
  for (let i = 0; i < 10; i++) L1.update(1 / 60, a, s, 0);
  assert.ok(got.v.A > 0.2 && got.o > 0.2);
  const plain = { mouth(o, v) { got = { o, v }; } }; new Lips(plain).update(1 / 60, { line: { ...line, viseme: undefined }, mouth: 0.3 }, s, 0);
  assert.equal(typeof got.v, 'string');
});

test('gestures land on stressed words', () => {
  const a = one('charming'), d = S.driver(a);
  const L = say(a, TEXT, 'excited');
  L.beats = [[0.8, 0.9], [2.4, 1], [4, 0.8]]; L.dur = 5;
  S.step();
  const items = d.act.plan.items;
  assert.equal(items.length, 3);
  items.forEach((it, i) => { assert.ok(Math.abs(it.t - L.beats[i][0]) < 0.1); assert.ok(it.t0 < it.t, 'prepares ahead of the word'); });
});

test('performances vary with mood and character and repeat exactly', () => {
  const plan = (ref, mood, id = 'p') => { const a = one(ref); say(a, TEXT, mood, { id }); S.step(); return S.driver(a).act.plan.items.map(i => i.name || i.clip.name).join(); };
  assert.equal(plan('shrek', 'angry'), plan('shrek', 'angry'));
  const seen = new Set();
  for (const m of ['angry', 'cheerful', 'smug', 'sad', 'panicked', 'grandiose', 'confused', 'tender']) for (const r of ['shrek', 'fiona']) for (const g of plan(r, m).split(',')) if (g) seen.add(g);
  assert.ok(seen.size > 20, `${seen.size} gestures`);
  let lively = 0, quiet = 0;
  for (let i = 0; i < 6; i++) { lively += plan('fiona', 'excited', 'i' + i).split(',').filter(Boolean).length; quiet += plan('fiona', 'bored', 'i' + i).split(',').filter(Boolean).length; }
  assert.ok(lively > quiet, `${lively} vs ${quiet}`);
});

test('every gesture and mood plays cleanly in every posture', () => {
  for (const [ref, pose] of [['shrek', 'idle'], ['puss', 'sit'], ['harold', 'sit_table'], ['fiona', 'talk'], ['charming', 'lie']]) {
    const a = one(ref, { pose }), d = S.driver(a);
    for (const m of Object.keys(MOODS)) { say(a, 'Oh no! Stop that, you enormous fool. Ha! Why?', m, { id: m }); S.step(0.1, 6); assert.ok(d.P.v.every(Number.isFinite), `${ref} ${m}`); }
    if (pose !== 'idle') continue;
    say(a, TEXT, 'calm'); S.step();
    for (const g of Object.keys(GESTURES)) { d.act.plan.items = [{ t: 0.3, t0: 0, t1: 9, pre: 0.3, post: 9, s: 1, side: -1, name: g, clip: null, rate: 1, amp: 1, arms: 0 }]; S.step(0.05); assert.ok(d.P.v.every(Number.isFinite), g); }
  }
  ANIM.on.mocap = false;
  try { const a = one('shrek'); say(a, TEXT, 'angry'); run(1); assert.ok(S.driver(a).act.plan.items.every(i => i.name)); } finally { ANIM.on.mocap = true; }
});

test('listeners react', () => {
  S.clear(); const a = S.add('shrek', [0, 0, 0, 0]), b = S.add('fiona', [0, 0, 2, Math.PI]); a.lookAt(b); b.lookAt(a); run(0.5);
  const d = S.driver(b); let reacted = false, felt = 0;
  for (let i = 0; i < 3 && !reacted; i++) {
    say(a, 'Enough! I am leaving this castle right now, and nobody will stop me!', 'furious', { id: 'r' + i });
    for (let k = 0; k < 90; k++) { S.step(); if (d.act.re) reacted = true; felt = Math.max(felt, ...Object.values(d.life.mug.w), 0); }
  }
  assert.ok(d.life.listen > 0.8 && reacted && felt > 0.2, `${d.life.listen} ${reacted} ${felt}`);
  S.g.hush(); run(4); assert.ok(d.life.listen < 0.05 && d.act.lw < 0.05);
});

test('feeling evolves over a line and lingers after it', () => {
  const a = one('fiona'), F = S.driver(a).life.mug;
  const L = say(a, 'I will find him, wherever he has gone, and I will bring him home tonight.', 'determined');
  run(0.5); const early = F.w.focus; run(L.dur - 1.2); const late = F.w.focus;
  assert.ok(late > early, `${early} -> ${late}`);
  S.g.hush(); run(0.4); assert.ok(F.w.focus > 0.1, 'lingers');
  run(3); assert.ok(!F.w.focus, 'fades');
  const q = one('donkey'); say(q, TEXT, 'excited'); run(1); assert.ok(Object.keys(S.driver(q).life.face).length > 2);
});

test('heads stay near where cameras expect them while talking', () => {
  const a = one('charming'), e0 = [...S.anim.eyes(a)];
  for (const m of ['furious', 'panicked', 'grandiose', 'grieving']) {
    say(a, TEXT, m, { power: 1, id: m });
    for (let i = 0; i < 40; i++) { S.step(0.05); const e = S.anim.eyes(a); assert.ok(Math.hypot(e[0] - e0[0], e[1] - e0[1], e[2] - e0[2]) < 0.4, m); assert.ok(Math.abs(S.driver(a).P.v[C.turn]) < 0.8); }
  }
});

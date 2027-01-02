// Conversation: choice of takes, gestures on stressed words, listening and faces.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rig, loadAnim } from './harness.mjs';
import { stresses } from '../../../games/the-matrix/anim/act.js';
import { FACES } from '../../../games/the-matrix/core/vocab.js';
import { TUNE } from '../../../games/the-matrix/anim/tuning.js';

const A = await loadAnim(), C = A.lib.clips;
const withRig = async (o, fn) => { const r = await rig(o); try { await fn(r); } finally { r.done(); } };
const line = (o = {}) => ({ who: 'tank', text: 'Listen to me, this is the most important thing you will ever learn. You have to believe it, every single word.', emo: 'determined', int: 0.9, dur: 6, ...o });
const miss = an => { const c = an.upClip, t = an.upT % c.dur; return Math.min(...c.m.beats.map(b => Math.min(Math.abs(b - t), c.dur - Math.abs(b - t)))); };

test('stressed words are found in a line', () => {
  const S = stresses(line({ text: 'Is it really impossible?', dur: 2 }));
  assert.ok(S.ask && S.list.length >= 1 && S.list.at(-1).t > 0.9);
  assert.deepEqual(stresses({ dur: 1 }).list, []);
});

test('conversation varies and lands on stressed words', () => withRig({ cast: 'tank' }, async r => {
  r.step(0.2); const seen = []; let off = 0, n = 0;
  for (let i = 0; i < 8; i++) {
    r.g.say(line({ emo: i < 4 ? 'neutral' : 'determined' }), { actor: 'a' }); r.step(0.05);
    const L = r.a.speaking; seen.push(r.an.upClip.name);
    for (const s of stresses(L).list) if (s.t > 0.25) { r.step(s.t - L.t); if (miss(r.an) < 0.15) off++; n++; }
    r.g.endLine(); r.step(1);
  }
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1]);
  assert.ok(off / n > 0.45, `only ${off}/${n} stresses met`);
}));

test('every conversational loop knows its beats', () => {
  const l = Object.values(C).filter(c => /^(sit_)?talk/.test(c.name));
  assert.ok(l.length > 50 && l.filter(c => c.m.beats?.length).length > l.length * 0.9);
});

test('listeners take part', () => withRig({ cast: 'tank' }, r => {
  const o = r.add('b', 'mouse', [0, 0, 1.5, Math.PI]), q = r.add('c', 'dozer', [1, 0, 1.5, Math.PI], { data: { listen: false } });
  o.a.look(r.a); q.a.look(r.a); r.step(0.3);
  r.g.say(line({ emo: 'amused' }), { actor: 'a' }); r.step(4.5);
  assert.ok(o.an.lisW > 0.5 && /^listen/.test(o.an.lisClip.name)); assert.ok(!q.an.lisW);
  assert.ok(o.fig.face.smile > 0.1, 'a smile is answered');
  r.g.endLine(); r.step(0.5); assert.ok(o.an.lisW > 0.3, 'held through a pause');
  assert.ok(r.fig.face.smile > 0.05, 'feeling lingers');
  r.step(5); assert.ok(o.an.lisW === 0 && !r.fig.face.smile);
}));

test('richer faces get finer channels', () => withRig({ cast: 'tank' }, r => {
  const o = r.add('b', 'mouse', [3, 0, 0, 0]); r.fig.faceChannels = {}; r.a.data.fidget = false;
  r.step(0.2); r.g.say(line(), { actor: 'a' });
  let emph = 0, shade = 0; r.after = () => { emph = Math.max(emph, r.fig.face.emphasis || 0); shade = Math.max(shade, r.fig.face.resolve || 0); };
  r.step(6.5); r.after = null; r.step(3);
  assert.ok(emph > 0.3 && shade > 0.3);
  assert.deepEqual(Object.keys(r.fig.face).filter(k => k !== 'blink'), []);
  r.g.say(line(), { actor: 'b' }); r.step(3);
  for (const k in o.fig.face) assert.ok(k === 'blink' || FACES.includes(k), k);
}));

test('weight shifts from leg to leg while the feet stay', () => withRig({ cast: 'tank' }, r => {
  r.a.data.glance = false; r.step(0.5); r.an.pf.shiftT = 0.1; const f = r.at('footL');
  r.step(2); assert.ok(Math.abs(r.an.pf.shift) > 0.8);
  const g = r.at('footL'); assert.ok(Math.hypot(f[0] - g[0], f[2] - g[2]) < 0.03);
  assert.ok(TUNE.weightShiftM > 0);
}));

// Performed motion keeps the contract of the clips it replaces.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadAnim, scene } from './harness.mjs';
import { META } from '../../../games/the-matrix/anim/clips.gen.js';

const read = f => JSON.parse(readFileSync(resolve(import.meta.dirname, f), 'utf8'));
const FROZEN = read('sources/frozen.json'), USED = read('sources/used.json'), TAKES = read('gen/takes.json');
const A = await loadAnim(), C = A.lib.clips;

test('gameplay metadata of released clips is unchanged', () => {
  for (const [n, m] of Object.entries(FROZEN)) {
    assert.ok(META[n], `${n} is gone`);
    for (const k of ['dur', 'loop', 'hold', 'upper', 'root', 'hits', 'move', 'travel', 'path', 'reach', 'at', 'limb', 'cancel', 'pair', 'pose', 'events', 'start', 'end', 'kind', 'turn', 'dir', 'throws', 'speed'])
      assert.deepEqual(META[n][k], m[k], `${n}.${k}`);
  }
});

test('most fighting motion is performed', () => {
  const fam = Object.keys(USED).filter(n => /^(jab|cross|hook|uppercut|kick_|hit_|stagger|death_|knockdown|fight_idle)/.test(n));
  const done = fam.filter(n => USED[n] !== 'keyed');
  assert.ok(done.length > fam.length * 0.9, `${done.length}/${fam.length}`);
});

test('every source in use is credited', () => {
  const credits = readFileSync(resolve(import.meta.dirname, '../../../games/the-matrix/assets/anim/CREDITS.md'), 'utf8').toLowerCase();
  const NAME = { ual: 'quaternius', cmu: 'cmu', ardy: 'ardy', kimodo: 'kimodo', '100style': '100style', decimo: 'decimo', hhtools: 'hhtools', openloong: 'openloong', overarm: 'overarm' };
  for (const s of new Set(Object.values(USED))) if (s !== 'keyed') assert.ok(credits.includes(NAME[s] || s), `no credit for ${s}`);
  for (const [n, t] of Object.entries(TAKES)) assert.ok(t.prompt, n);
});

test('second takes match the move they stand in for', () => {
  let n = 0;
  for (const c of Object.values(C)) {
    if (!c.m.of) continue; n++;
    const o = C[c.m.of]; assert.ok(o, c.name);
    assert.ok(Math.abs(o.dur - c.dur) < 0.002, c.name); assert.deepEqual(c.m.hits, o.m.hits, c.name);
    if (o.m.hit) { assert.equal(c.m.hit[0][0], o.m.hit[0][0]); assert.ok(Math.hypot(...[1, 2, 3].map(i => c.m.hit[0][i] - o.m.hit[0][i])) < 0.06, c.name); }
  }
  assert.ok(n >= 5);
});

test('repeated strikes in a fight vary', async () => {
  const s = await scene('string:cross');
  try {
    await s.step(0.6); const an = s.an(s.S.a), seen = new Set();
    for (let i = 0; i < 6; i++) seen.add(an.retake('cross', C.cross).name);
    assert.ok(seen.size > 1);
  } finally { s.done(); }
});

test('most acting is performed', () => {
  const fam = Object.keys(USED).filter(n => /^(idle_|sit_|talk|listen|shrug|wave|point|stand_up|kneel)/.test(n));
  const done = fam.filter(n => USED[n] !== 'keyed');
  assert.ok(done.length > fam.length * 0.9, `${done.length}/${fam.length}`);
});

test('heavy blows still throw the body about', async () => {
  const { Pose, Skel, B } = await import('../../../games/the-matrix/anim/skeleton.js');
  const sk = new Skel(), p = new Pose();
  // least travel of the head and of the hands, close to what the first release showed
  const LEAST = { hit_heavy: [0.6, 0.62], hit_heavy_v4: [0.6, 0.62], hit_heavy2: [0.34, 0.8], hit_heavy3: [0.28, 0.75], stagger: [0.55, 0.7], stagger_v4: [0.55, 0.7], stagger2: [0.4, 0.8], stagger3: [0.32, 0.85], guard_break: [0.5, 0.72] };
  for (const [n, [head, hands]] of Object.entries(LEAST)) {
    const c = C[n], at = i => { sk.fk(c.frame(i, p)); return [B.head, B.handL, B.handR].map(b => Array.from(sk.wp.subarray(b * 3, b * 3 + 3))); };
    const z = at(0), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); let h = 0, a = 0;
    for (let i = 1; i < c.n; i++) { const q = at(i); h = Math.max(h, d(q[0], z[0])); a = Math.max(a, (d(q[1], z[1]) + d(q[2], z[2])) / 2); }
    assert.ok(h >= head && a >= hands, `${n}: head ${h.toFixed(2)}, hands ${a.toFixed(2)}`);
  }
});

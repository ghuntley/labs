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

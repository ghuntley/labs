// Shot subjects, lip sync, contact hooks, and what saves and recordings depend on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { Game } from '../../games/the-hangover/js/core/game.js';
import { makeHost } from '../../games/the-hangover/js/core/autoplay.js';
import { loadChapter } from '../../games/the-hangover/js/core/registry.js';
import { CHAPTERS } from '../../games/the-hangover/js/core/chapters.js';
import { lines } from '../../games/the-hangover/js/core/lines.js';
import { hash } from '../../games/the-hangover/js/core/math.js';
import { subjectOf, inFrame } from '../../games/the-hangover/js/core/subject.js';
import { VISEMES, estimateTrack, decodeTrack, sampleLips, speakLips, wordsOf, coarse } from '../../games/the-hangover/js/core/lips.js';
import { VOICED } from '../../games/the-hangover/js/sound/voices.js';
import { areasOf } from './owners.mjs';

const L = lines('# hi\nstu (panicked 3): Maybe my brother found the car. Who knows!\n');
async function game() {
  const g = new Game(makeHost(), { quiet: true, aspect: 16 / 9 });
  await g.start({ id: 'wake-up', lines: L, scenes: [{ id: 'one', title: 'One', place: 'yard', run: async g => {
    g.lead('phil', [0, 0, 0, 0]); g.add('stu', [1.5, 0, 0, 0]); g.cam.chase(); await g.until(() => false);
  } }] }, 0);
  await g.run(2);
  return g;
}

test('free play has no shot subject', async () => {
  const g = await game();
  assert.equal(subjectOf(g), null);
});

test('a framed shot names its subject and carries its light', async () => {
  const g = await game(), stu = g.find('stu');
  g.cam.frame(stu, 'close', { light: 'side' });
  let s = subjectOf(g);
  assert.equal(s.actor, stu); assert.equal(s.kind, 'close'); assert.equal(s.light, 'side');
  g.cam.shot({ from: [1.5, 1.6, 6], at: [1.5, 1.2, 0], fov: 40 });
  s = subjectOf(g);
  assert.equal(s.actor, stu); assert.equal(s.light, undefined); assert.ok(s.cast.includes(g.me));
  assert.ok(['full', 'wide'].includes(s.kind), s.kind);
  g.cam.frame(stu, 'close', { light: false }); assert.equal(subjectOf(g), null);
  g.shotLight = { key: 0.5 }; g.cam.frame(stu, 'medium'); assert.deepEqual(subjectOf(g).base, { key: 0.5 });
  g.shotLight = false; assert.equal(subjectOf(g), null);
  g.cam.manual(() => {}, 0, { subject: 'phil', light: true }); g.cam.pos = [0, 1.6, 2]; g.cam.look = [0, 1.6, 0];
  assert.equal(subjectOf(g).actor, g.me);
});

test('screen positions agree with the camera', () => {
  const f = inFrame({ aspect: 2 }, [-1, 1, 5], [0, 0, 0], [0, 0, 5], 90);
  assert.ok(Math.abs(f.x - 0.1) < 1e-6 && Math.abs(f.y - 0.2) < 1e-6);
  assert.equal(inFrame({}, [0, 0, -1], [0, 0, 0], [0, 0, 5], 50), null);
});

test('hands and partners reach the animator', async () => {
  const g = await game(), stu = g.find('stu');
  g.me.play('hug', { with: 'stu' }); assert.equal(g.me.act.with, stu);
  g.me.grip('R', stu, { part: 'shoulderL' }); assert.equal(g.me.ik.R.on, stu); assert.equal(g.me.ik.R.part, 'shoulderL');
  g.me.grip('L', [0, 1, 0.5]); assert.deepEqual(g.me.ik.L.at, [0, 1, 0.5]);
  g.me.grip('R', null); assert.equal(g.me.ik.R, undefined);
});

function sweep(tr) {
  const s = sampleLips(tr, 0), top = { open: 0, shut: 0, stress: 0 };
  for (let t = 0; t < tr.sec; t += 0.01) {
    sampleLips(tr, t, s);
    const sum = VISEMES.reduce((a, v) => a + s.w[v], 0);
    assert.ok(Math.abs(sum - 1) < 1e-3, `weights sum to ${sum}`);
    for (const k of ['open', 'wide', 'round', 'shut', 'loud', 'stress']) { assert.ok(s[k] >= 0 && s[k] <= 1, k); if (k in top) top[k] = Math.max(top[k], s[k]); }
  }
  return top;
}

test('lip sync estimated from text', () => {
  const tr = estimateTrack(L['hi.1'].text, 3);
  assert.equal(tr.words.length, 8); assert.equal(tr.phrases.length, 2); assert.ok(tr.beats.length >= 2);
  const top = sweep(tr);
  assert.ok(top.open > 0.5 && top.shut > 0.7 && top.stress > 0.6, JSON.stringify(top));
  const end = sampleLips(tr, 3.5); assert.equal(end.vis, 'sil'); assert.ok(end.open < 0.01 && !end.speaking);
  assert.deepEqual(wordsOf('Well-known — fact… ok'), ['Well', 'known', 'fact', 'ok']);
  assert.equal(coarse('PP'), 'mm');
  const line = { text: 'Hello', t: 0.2, sec: 1 }; assert.equal(speakLips(line).aligned, false);
});

test('lip sync aligned to recordings', async () => {
  const dir = new URL('../../games/the-hangover/assets/sound/lips/', import.meta.url);
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) {
    const ch = f.replace('.json', ''), D = JSON.parse(readFileSync(new URL(f, dir), 'utf8')), { lines: all } = await loadChapter(ch);
    let n = 0;
    for (const [id, d] of Object.entries(D)) {
      const sec = VOICED[ch][id][2], tr = decodeTrack(d, all[id].text, sec);
      assert.equal(d.w.length / 6, wordsOf(all[id].text).length, `${ch}/${id}: ${all[id].text}`);
      assert.ok(Math.abs(tr.segs.at(-1).t1 - sec) < 0.1, `${ch}/${id}`);
      assert.ok(tr.segs.every(s => s.v), id);
      if (n++ < 2) sweep(tr);
    }
  }
});

// Saves count scenes and photos by position, and every line has a recording.
const FROZEN = JSON.parse(readFileSync(new URL('./frozen.json', import.meta.url), 'utf8'));
for (const c of CHAPTERS) {
  if (process.env.ONLY && !areasOf(process.env.ONLY).includes(c.act)) continue;
  test(`${c.id}: scenes, photos, clues and lines stay put`, async () => {
    const F = FROZEN[c.id], ch = await loadChapter(c.id);
    assert.deepEqual(ch.scenes.map(s => s.id), F.scenes, 'scene ids and order');
    assert.deepEqual((ch.photos || []).map(p => p.id).slice(0, F.photos.length), F.photos, 'photo ids and order');
    for (const k of F.clues) assert.ok(ch.clues.some(x => x.id === k), `clue ${k}`);
    const now = Object.fromEntries(Object.entries(ch.lines).map(([k, l]) => [k, `${l.who}:${(hash(l.text) & 0xffffff).toString(36)}`]));
    assert.deepEqual(now, F.lines, 'line ids, speakers and text');
  });
}

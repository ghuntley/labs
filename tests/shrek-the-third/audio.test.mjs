// Every sound the vocabulary promises exists, and every line has a voice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as V from '../../games/shrek-the-third/core/vocab.js';
import { KNOWN } from '../../games/shrek-the-third/core/known.js';
import { createAudio } from '../../games/shrek-the-third/audio/index.js';
import { SCORE } from '../../games/shrek-the-third/audio/score.js';
import { BANK, BEDS } from '../../games/shrek-the-third/audio/bank.js';
import { PACKS } from '../../games/shrek-the-third/audio/packs.js';
import { TEMPO } from '../../games/shrek-the-third/audio/extra.js';
import { AMB, STEPS } from '../../games/shrek-the-third/audio/mix.js';
import { CAPTIONS } from '../../games/shrek-the-third/app/captions.js';
import { packs, readPack } from './tools/lines.mjs';
import { GAME } from './tools/lib.mjs';

const file = p => join(GAME, 'assets/audio', p);

test('every cue has a recording at its advertised tempo', () => {
  for (const id of KNOWN.MUSIC) if (id !== 'none') { assert.ok(SCORE[id], id); assert.ok(existsSync(file(`music/${id}.mp3`)), id); }
  for (const [id, bpm] of Object.entries(TEMPO)) assert.equal(bpm % SCORE[id][1] === 0 || SCORE[id][1] % bpm === 0, true, `${id} tempo`);
});
test('every effect and ambience exists', () => {
  for (const id of KNOWN.SFX) assert.ok(BANK[id]?.length, `effect ${id}`);
  for (const id of Object.keys(CAPTIONS)) assert.ok(BANK[id], id);
  for (const s of V.SURFACES) assert.ok(BANK[STEPS[s]], `steps on ${s}`);
  for (const b of ['core', 'more']) assert.ok(existsSync(file(`sfx-${b}.mp3`)));
  for (const id of KNOWN.AMBIENCE) {
    if (id === 'none') continue; const A = AMB[id]; assert.ok(A, id);
    for (const [b] of A.beds) { assert.ok(BEDS[b] > 5, b); assert.ok(existsSync(file(`amb/${b}.mp3`))); }
    for (const [s] of A.spots || []) assert.ok(BANK[s], `${id}: ${s}`);
  }
});
test('the runtime is harmless without a sound device', async () => {
  const a = createAudio();
  a.setVolumes({ master: 1 }); a.music('title'); a.intensity(1); a.ambience('forest'); a.sfx('coin'); a.sfx('gallop', { loop: true, key: 'k' }); a.sfx('gallop', { stop: 'k' });
  a.say('x', { id: 'a.1', t: 0 }); a.stopVoice(); a.pause(true); a.pause(false); a.update(0.1, { pos: [0, 0, 0], fwd: [0, 0, 1] }, {}); a.stopAll();
  await a.loadChapter('nothing'); assert.equal(a.voiceDur('nothing', 'a.1'), 0); assert.equal(a.mouth({ id: 'a.1', t: 0 }), null);
  assert.ok(a.locate('music', 'title').dur > 10); assert.ok(a.locate('sfx', 'coin').dur > 0); assert.ok(a.locate('ambience', 'forest'));
});
test('every line is voiced', { skip: !PACKS.length && !process.env.S3_STRICT && 'voices not packed yet' }, async () => {
  const missing = [];
  for (const p of packs()) {
    const L = await readPack(p); if (!Object.keys(L).length) continue;
    if (!PACKS.includes(p.id)) { missing.push(p.id); continue; }
    const idx = JSON.parse(readFileSync(file(`voice/${p.id}.json`), 'utf8')), size = statSync(file(`voice/${p.id}.mp3`)).size;
    for (const id of Object.keys(L)) {
      const e = idx[id]; if (!e) { missing.push(`${p.id}/${id}`); continue; }
      assert.ok(e[0] + e[1] <= size && e[2] > 0.1 && e[3].length === e[4].length, `${p.id}/${id}`);
      if (e[5]) assert.ok(e[5].v.length === e[3].length && e[5].s.length === e[3].length && e[5].p.length === e[3].length && e[5].w.every(w => w[1] <= w[2] && w[2] <= e[2] + 0.05), `lips ${p.id}/${id}`);
    }
  }
  assert.deepEqual(missing, []);
});

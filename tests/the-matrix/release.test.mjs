// Plays every chapter once at full speed with the recorded voice lengths. Checks that it finishes
// cleanly, that every line is voiced and heard out, and that overlay text keeps to the edges.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { CHAPTERS } from '../../games/the-matrix/core/chapters.js';
import { loadChapter } from '../../games/the-matrix/core/registry.js';
import { PAR } from '../../games/the-matrix/core/par.js';
import { audit } from './tools/overlay.mjs';
import { chapterLines, EXTRA } from './tools/lines.mjs';

const DIR = join(import.meta.dirname, '../../games/the-matrix/assets/audio/voice');
const voiced = existsSync(DIR), scored = Object.keys(PAR).length > 0;
const pack = id => (existsSync(join(DIR, id + '.json')) ? JSON.parse(readFileSync(join(DIR, id + '.json'), 'utf8')).lines : {});

test('every line has a recording', { skip: !voiced && 'voices not integrated yet' }, async () => {
  const missing = [];
  for (const c of [...CHAPTERS, ...EXTRA]) { const p = pack(c.id); for (const id in await chapterLines(c)) if (!p[id]) missing.push(`${c.id}/${id}`); }
  assert.deepEqual(missing, []);
});

test('every chapter has a par score', { skip: !scored && 'par not measured yet' }, () => {
  assert.deepEqual(CHAPTERS.filter(c => !(PAR[c.id] > 0)).map(c => c.id), []);
});

for (const c of CHAPTERS) {
  test(`${c.id}: full run, voiced and laid out`, async () => {
    const ch = await loadChapter(c.id), p = pack(c.id), cut = [], asleep = [];
    let cur = null;
    const end = g => { if (cur && !g.skipping && cur.t < cur.dur - 0.4 && cur.t < cur.dur * 0.8) cut.push(`${ch.beats[g.beat].id}: ${cur.id} cut at ${cur.t.toFixed(1)} of ${cur.dur.toFixed(1)} s`); cur = null; };
    const r = await audit(ch, {
      every: 1, env: { voice: (k, id) => (k === c.id ? p[id]?.[1] || 0 : 0) },
      tap: (e, g) => {
        if (e.type === 'line' && e.line.actorRef?.face === 'sleep') asleep.push(`${ch.beats[g.beat].id}: ${e.line.id} spoken with eyes shut`);
        if (e.type === 'line' && !e.line.bark) { end(g); cur = e.line; } else if ((e.type === 'lineEnd' && e.line === cur) || e.type === 'lineStop' || e.type === 'chapterDone') end(g); },
    });
    const g = r.game;
    assert.ifError(g.error);
    assert.equal(r.state, 'done', `stopped in ${ch.beats[g.beat].id}: ${g.failReason || g.ui.objective}`);
    assert.deepEqual(g.errors, []);
    assert.deepEqual(cut, []);
    assert.deepEqual(asleep, []);
    assert.deepEqual(r.found.map(f => `${f.what} ${f.beat} ${f.src} ${f.view} "${f.text}" @ ${f.at}`), []);
    // The beats account for the chapter's whole span of the film.
    const spans = ch.beats.map(b => b.film).filter(Boolean).sort((a, b) => a[0] - b[0]);
    let at = c.film[0], covered = 0;
    for (const [a, b] of spans) { const s = Math.max(a, at), e = Math.min(b, c.film[1]); if (e > s) { covered += e - s; at = e; } }
    assert.ok(covered >= 0.9 * (c.film[1] - c.film[0]), `beats cover ${covered} of ${c.film[1] - c.film[0]} s`);
  });
}

test('scenes entered midway open with the music they would inherit', async () => {
  const { CUES } = await import('../../games/the-matrix/core/cues.js'), { Game } = await import('../../games/the-matrix/core/game.js'), { makeEnv } = await import('../../games/the-matrix/core/headless.js');
  for (const [id, cues] of Object.entries(CUES)) {
    const ch = await loadChapter(id);
    for (const [beat, [music]] of Object.entries(cues)) {
      const i = ch.beats.findIndex(b => b.id === beat); assert.ok(i > 0, `${id}/${beat}`);
      const g = new Game(makeEnv(), { headless: true, auto: true, quiet: true });
      await g.start(ch, i); assert.equal(g.musicId, music, `${id}/${beat}`); g.stop();
    }
  }
});

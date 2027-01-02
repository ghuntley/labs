import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, openSync, readSync, closeSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as C from '../../../games/the-hangover/js/core/catalog.js';
import { CHAPTERS } from '../../../games/the-hangover/js/core/chapters.js';
import { loadChapter } from '../../../games/the-hangover/js/core/registry.js';
import { createSound, hasVoice } from '../../../games/the-hangover/js/sound/index.js';
import { BANK } from '../../../games/the-hangover/js/sound/bank.js';
import { SCORE } from '../../../games/the-hangover/js/sound/score.js';
import { VOICED } from '../../../games/the-hangover/js/sound/voices.js';
import { STEP, SCATTER, FOLEY, IDLE, ENGINE, roomFor, ROOMS } from '../../../games/the-hangover/js/sound/mix.js';
import { MOOD, build, fromGame } from './voice/script.mjs';

const root = fileURLToPath(new URL('../../../games/the-hangover/', import.meta.url));
const size = f => statSync(root + 'assets/sound/' + f).size;
function head(f, at) { const fd = openSync(root + 'assets/sound/' + f, 'r'), b = Buffer.alloc(2); readSync(fd, b, 0, 2, at); closeSync(fd); return b[0] === 0xff && (b[1] & 0xe0) === 0xe0; }

test('every effect, held sound and bed exists', () => {
  for (const s of C.SOUNDS) if (s !== 'step' && s !== 'step_run') assert.ok(BANK.shots[s]?.length, s);
  for (const g of C.GROUNDS) assert.ok(BANK.shots[STEP[g]], g);
  for (const h of C.HUMS) assert.ok(BANK.loops[h], h);
  for (const a of C.AMBIENCE) if (a !== 'none') { assert.ok(BANK.beds[a], a); assert.ok(size(`amb/${a}.mp3`) > 10000); }
  const all = [...Object.values(BANK.shots).flat(), ...Object.values(BANK.loops)], n = size('fx.mp3');
  for (const [at, len, sec] of all) { assert.ok(at + len <= n && sec > 0.05); assert.ok(head('fx.mp3', at)); }
  for (const k of BANK.core) assert.ok(BANK.shots[k], k);
  for (const [a, l] of Object.entries(SCATTER)) { assert.ok(BANK.beds[a]); for (const [s] of l) assert.ok(BANK.shots[s], s); }
  const clipOk = k => { const [w, c] = k.split('.'); return c ? C.CREATURES[w].clips.includes(c) : !!C.CLIPS[k]; };
  for (const [k, [s]] of [...Object.entries(FOLEY), ...Object.entries(IDLE)]) { assert.ok(clipOk(k), k); assert.ok(BANK.shots[s], s); }
  for (const v of Object.keys(C.VEHICLES)) assert.ok(ENGINE[v], v);
  for (const a of C.AMBIENCE) assert.ok(ROOMS[roomFor({ amb: a })]);
});

test('every cue has a score cut to whole bars', () => {
  for (const m of C.MUSIC) {
    if (m === 'none') continue;
    const [sec, stems] = SCORE[m]; assert.ok(size(`music/${m}.mp3`) > 50000, m);
    if (stems > 1) assert.ok(size(`music/${m}-hi.mp3`) > 50000, m);
    const bars = sec * C.TEMPO[m] / 240; assert.ok(Math.abs(bars - Math.round(bars)) < 0.01, m);
  }
});

test('every speaker and mood has a voice direction', async () => {
  const cast = JSON.parse(readFileSync(new URL('./voice/cast.json', import.meta.url)));
  for (const m of C.MOODS) assert.ok(MOOD[m], m);
  for (const w of [...Object.keys(C.PEOPLE), ...Object.keys(C.VOICES), ...C.EXTRA_VOICES]) if (!['man', 'woman', 'kid', 'teen'].includes(w)) assert.ok(cast[w], w);
  for (const l of build(await fromGame())) assert.ok(cast[l.parts[0].who]);
});

test('every line is voiced', async () => {
  const missing = [];
  for (const c of CHAPTERS) {
    const ch = await loadChapter(c.id), v = VOICED[c.id] || {};
    if (Object.keys(v).length) {
      const n = size(`voice/${c.id}.mp3`);
      for (const [id, [at, len, sec, mouth]] of Object.entries(v)) { assert.ok(at + len <= n && sec > 0.1, id); assert.ok(head(`voice/${c.id}.mp3`, at), id); assert.ok(Math.abs(mouth.length - sec * 25) < 3, id); }
    }
    for (const [id, l] of Object.entries(ch.lines || {})) if (!hasVoice(c.id, id, l.text)) missing.push(`${c.id}/${id}`);
  }
  assert.deepEqual(missing.slice(0, 20), [], `${missing.length} lines have no recording`);
});

test('timing and mouth shapes work without audio', () => {
  const s = createSound({});
  assert.equal(s.length('nope', 'x'), 0); assert.equal(s.mouth({ id: 'x', t: 0 }), null); assert.equal(s.locate('nope', 'x'), null);
  s.music('title'); s.play('win'); s.loop('engine').stop(); s.speak('nope', { id: 'x' }); s.pause(true); s.stopAll();
  const ch = Object.keys(VOICED)[0]; if (!ch) return;
  const id = Object.keys(VOICED[ch])[0], sec = s.length(ch, id); assert.ok(sec > 0); assert.equal(s.locate(ch, id).sec, sec);
  let top = 0; const line = { id, chapter: ch, t: 0 };
  for (; line.t < sec; line.t += 0.02) { const m = s.mouth(line); assert.ok(m >= 0 && m <= 1); top = Math.max(top, m); }
  assert.ok(top > 0.5); line.t = sec + 1; assert.equal(s.mouth(line), 0); assert.equal(line.viseme, 'rest');
});

test('credits name the voice model', () => assert.match(readFileSync(root + 'assets/sound/CREDITS.md', 'utf8'), /Built with Fish Audio/));

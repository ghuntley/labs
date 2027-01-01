import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { ATLAS } from '../../games/asi-factory/js/atlas.js';
import { BUILDINGS, ERAS } from '../../games/asi-factory/js/data.js';
import { SONGS } from '../../games/asi-factory/js/synth.js';

const dir = new URL('../../games/asi-factory/', import.meta.url);
const read = f => readFileSync(new URL(f, dir), 'utf8');
const code = readdirSync(new URL('js/', dir)).map(f => read('js/' + f)).join('\n');

test('every building and ship has a sprite', () => {
  for (const b of BUILDINGS) if (b.id !== 'core') assert.ok(ATLAS[b.id], b.id);
  for (const n of ['core0', 'core1', 'core2', 'core3', 'miner_top', 'ship_swarm', 'ship_frigate', 'ship_colossus', 'foe_swarm', 'foe_frigate', 'foe_colossus']) assert.ok(ATLAS[n], n);
});

test('every sound cue and song the game asks for exists', () => {
  const cues = new Set([...read('js/synth.js').matchAll(/case '(\w+)'/g)].map(m => m[1]));
  const used = [...code.matchAll(/cue\((?:[\w.]+ \? )?'(\w+)'(?: : '(\w+)')?/g)].flatMap(m => m.slice(1)).filter(Boolean);
  assert.ok(used.length > 30);
  for (const c of used) assert.ok(cues.has(c), c);
  for (const s of ['title', 'war', ...ERAS.map((_, i) => 'e' + i)]) assert.ok(SONGS[s], s);
});

test('the download stays small and self-contained', () => {
  let total = 0;
  for (const sub of ['', 'js/', 'assets/']) for (const f of readdirSync(new URL(sub, dir))) { const st = statSync(new URL(sub + f, dir)); if (st.isFile()) total += st.size; }
  assert.ok(total < 2e6, `${total} bytes`);
  assert.doesNotMatch(read('index.html') + read('style.css') + code, /(src|href)=["']https?:|url\(["']?https?:|import\(?\s*["']https?:/);
});

// node --test tests/trainspotting/voice/voice.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';

const root = new URL('../../../games/trainspotting/', import.meta.url);
const mod = p => import(new URL('js/' + p, root).href);
const { VOICED } = await mod('audio/voiced.js');
const { parsePack } = await mod('audio/voice.js');
const { CHAPTERS } = await mod('campaign.js');
const { PEOPLE } = await mod('core/roster.js');
const { MOODS } = await mod('core/moods.js');
const { parseLines, allLines } = await mod('core/lines.js');
const here = f => new URL(f, import.meta.url);
const pack = id => { const b = readFileSync(new URL(`assets/voice/${id}.bin`, root)); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

test('every speaker has a voice and every mood a direction', () => {
  const refs = JSON.parse(readFileSync(here('refs/refs.json'), 'utf8')), direct = readFileSync(here('direct.py'), 'utf8');
  for (const who of Object.keys(PEOPLE)) { assert.ok(refs[who], who); assert.ok(existsSync(here(`refs/${who}.flac`)), who); }
  for (const m of Object.keys(MOODS)) assert.ok(direct.includes(`'${m}': M(`), m);
});

test('listed chapters have well-formed packs', () => {
  const dir = new URL('assets/voice/', root), files = existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.bin')) : [];
  assert.deepEqual(files.map(f => f.slice(0, -4)).sort(), [...VOICED].sort());
  let bytes = 0;
  for (const id of VOICED) {
    assert.ok(CHAPTERS.some(c => c.id === id), id);
    const p = pack(id), u = new Uint8Array(p.buf); bytes += statSync(new URL(`${id}.bin`, dir)).size;
    for (const [k, [off, len, cs]] of Object.entries(p.index)) {
      assert.ok(len > 100 && cs > 5 && p.base + off + len <= u.length, `${id}/${k}`);
      assert.ok(u[p.base + off] === 0xff && (u[p.base + off + 1] & 0xe0) === 0xe0, `${id}/${k} is MP3`);
      const kbps = len * 8 / (cs * 10); assert.ok(cs < 100 || (kbps > 8 && kbps < 80), `${id}/${k} at ${kbps} kbps`);
    }
  }
  assert.ok(bytes < 30e6, `voices take ${bytes} bytes`);
});

test('recorded chapters cover their dialogue', async () => {
  for (const id of VOICED) {
    const p = pack(id), L = allLines(parseLines((await CHAPTERS.find(c => c.id === id).lines()).default));
    const missing = L.filter(l => !p.index[l.key]);
    // A few lines edited after recording fall back to subtitles until they are recorded again.
    if (missing.length) console.log(`${id}: ${missing.length} lines without a recording (${missing.slice(0, 5).map(l => l.id).join(' ')})`);
    assert.ok(missing.length <= L.length * 0.1, `${id} is missing ${missing.length} of ${L.length} lines`);
  }
});

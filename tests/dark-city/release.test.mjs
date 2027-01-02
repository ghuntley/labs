// What ships: every line voiced, every file stamped, nothing fetched from elsewhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { SCRIPTS, lines } from '../../games/dark-city/js/story/index.js';
import { parsePack } from '../../games/dark-city/js/app/voice.js';
import { images } from '../../games/dark-city/js/story/content.js';
import { stamped } from './stamp.mjs';

const G = new URL('../../games/dark-city/', import.meta.url);
const list = d => readdirSync(new URL(d, G), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? list(d + e.name + '/') : [d + e.name]));

test('every line of every chapter has its recording', () => {
  assert.equal(readdirSync(new URL('assets/voice/', G)).length, SCRIPTS.length);
  for (const id of SCRIPTS) {
    const b = readFileSync(new URL(`assets/voice/${id}.bin`, G)), pk = parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    const all = Object.values(lines(id)).flat();
    assert.equal(Object.keys(pk.index).length, new Set(all.map(l => l.key)).size, `${id} holds stale recordings`);
    for (const l of all) {
      const e = pk.index[l.key]; assert.ok(e, `unvoiced in ${id}: ${l.text}`);
      const [off, len, cs] = e, at = pk.base + off;
      assert.ok(len > 400 && at + len <= b.length && b[at] === 0xff && (b[at + 1] & 0xe0) === 0xe0, `bad clip: ${l.text}`);
      assert.ok(cs > 15 && cs < 9000, `odd length ${cs}: ${l.text}`);
    }
  }
});

test('scripts, styles and assets carry current stamps', () => {
  for (const [f, now, want] of stamped()) assert.ok(now === want, `${f} is stale: run node tests/dark-city/stamp.mjs`);
});

test('pictures exist and assets stay within budget', () => {
  for (const e of Object.values(images)) for (const f of [].concat(typeof e === 'object' && !Array.isArray(e) ? [e.src, e.tall, e.wide, e.seen].flat().filter(Boolean) : e)) assert.ok(existsSync(new URL('assets/' + f, G)), f);
  const files = list('assets/');
  for (const f of files) assert.ok(!/\.(blend|blend1|wav|psd|exe|py)$/.test(f), `${f} does not belong in the game`);
  const mb = files.reduce((n, f) => n + statSync(new URL(f, G)).size, 0) / 1e6;
  assert.ok(mb < 160, `${mb.toFixed(0)} MB of assets`);
});

test('the game asks nothing of other sites', () => {
  for (const f of list('js/').filter(f => f.endsWith('.js') && !f.includes('/vendor/'))) {
    const s = readFileSync(new URL(f, G), 'utf8');
    assert.ok(!/(fetch|import|src\s*=|url\()\s*\(?\s*['"`]https?:/.test(s), `${f} reaches outside`);
    assert.ok(!/\(\?<[=!]/.test(s), `${f} uses a regex lookbehind`);
  }
});

test('every picture entry resolves for any frame and for visions', async () => {
  const { IMAGES, imageFor } = await import('../../games/dark-city/js/view/art.js');
  for (const k in images) for (const [a, v] of [[0.7, false], [1.5, false], [0, true]]) for (const n of [k, k + '#1']) {
    const f = imageFor(n, 5, a, v); assert.ok(typeof f?.src === 'string' && existsSync(new URL('assets/' + f.src, G)), `${n} at ${a}`);
  }
  IMAGES._t = { tall: ['a', 'b'], wide: 'c', seen: 'd' };
  assert.equal(imageFor('_t', 1, 0.5).src, 'b'); assert.equal(imageFor('_t', 1, 2).src, 'c');
  assert.equal(imageFor('_t', 0, 0, true).src, 'd'); assert.equal(imageFor('_t#0', 0, 0, true).src, 'c');
  delete IMAGES._t;
});

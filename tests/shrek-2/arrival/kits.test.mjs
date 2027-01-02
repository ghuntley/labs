// Baked kits stay within budget and use only material families the runtime knows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { stages } from '../../../games/shrek-2/acts/arrival/index.js';

const dir = new URL('../../../games/shrek-2/assets/arrival/', import.meta.url);
const src = readFileSync(new URL('../../../games/shrek-2/acts/arrival/art/mat.js', import.meta.url), 'utf8');
const block = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
const known = new Set([...block('export const FAM', '// Families registered').matchAll(/(\w+): \['/g)].map(m => m[1]));
for (const m of block('const SPECIAL', ']);').matchAll(/'(\w+)'/g)) known.add(m[1]);
const kits = readdirSync(dir).filter(f => f.endsWith('.glb'));
const gltf = f => { const b = readFileSync(new URL(f, dir)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); };

test('kit materials are known families', () => {
  for (const f of kits) for (const m of gltf(f).materials) assert.ok(known.has(m.name), `${f}: ${m.name}`);
});
test('stages name kits that exist', () => {
  for (const s of Object.values(stages)) for (const a of s.assets || []) if (a.startsWith('assets/arrival/')) assert.ok(statSync(new URL(a.slice(15), dir)).size > 0, a);
});
test('assets fit in 24 MB', () => {
  const size = d => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(new URL(e.name + '/', d)) : statSync(new URL(e.name, d)).size), 0);
  const mb = size(dir) / 2 ** 20; assert.ok(mb <= 24, `${mb.toFixed(1)} MB`);
});

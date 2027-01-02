// The fleet's models and the assets of the battle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const G = new URL('../../../games/the-dark-forest/', import.meta.url);
const { MODELS } = await import(new URL('js/areas/space/models.js', G));
const { BASE } = await import(new URL('js/manifest.js', G));
const head = k => { const b = gunzipSync(readFileSync(new URL(`assets/${k}.bin`, G))); return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4))); };

test('rebuilt craft keep their size, their drives and their marks', () => {
  for (const [n, m] of Object.entries(MODELS)) {
    if (!BASE[n]) { assert.ok(n.startsWith('space_'), n); continue; }
    const o = BASE[n], len = a => a[6] - a[3];
    assert.ok(Math.abs(len(m) / len(o) - 1) < 0.25, `${n} length ${len(m)} vs ${len(o)}`);
    const now = head(m[0]).models[n], was = head('kit/' + o[0]).models[n];
    if (n.startsWith('far')) continue;
    for (const k in was.marks || {}) if (!k.startsWith('eng')) assert.ok(now.marks?.[k], `${n} lost ${k}`);
    if (Object.keys(was.marks || {}).some(k => k.startsWith('eng'))) assert.ok(now.meta?.eng?.length, `${n} has no drive`);
  }
});

test('the battle has its flipbooks and the area keeps to its budget', () => {
  for (const f of ['blast', 'burst', 'vapour', 'plating', 'fuel', 'flame']) assert.ok(existsSync(new URL(`assets/space/${f}.webp`, G)), f);
  let total = 0;
  const walk = d => { for (const f of readdirSync(d, { withFileTypes: true })) { const p = new URL(f.name + (f.isDirectory() ? '/' : ''), d); if (f.isDirectory()) walk(p); else { const s = statSync(p).size; assert.ok(s < 10e6, f.name); assert.match(f.name, /\.(bin|webp)$|CREDITS\.txt/); total += s; } } };
  walk(new URL('assets/space/', G));
  assert.ok(total < 12.5e6, `${total} bytes`);
});

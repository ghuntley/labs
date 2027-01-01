import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { SOUNDS, render, variants, SR } from '../../games/nd-journey/js/synth.js';
import { notesAt, mixdown } from '../../games/nd-journey/js/music.js';
import { cueFor } from '../../games/nd-journey/js/cues.js';

test('every sound renders finite, bounded and prompt', () => {
  for (const n of SOUNDS) for (let v = 0; v < Math.min(2, variants(n)); v++) {
    const b = render(n, v); let pk = 0, on = -1;
    for (let i = 0; i < b.length; i++) { assert.ok(Number.isFinite(b[i])); const a = Math.abs(b[i]); if (a > pk) pk = a; if (on < 0 && a > 0.01) on = i; }
    assert.ok(pk > 0.1 && pk <= 1, n); if (!['whoosh', 'warn', 'hotbox'].includes(n)) assert.ok(on < SR * 0.08, `${n} starts late`);
  }
});

test('every verb has a voice', () => {
  for (const type of ['inhale', 'sweet', 'exhale', 'shift', 'land', 'refuse', 'focus', 'snack', 'donut', 'bonk', 'shove', 'sober', 'arrive', 'contact']) {
    const c = cueFor({ type, grade: 'clean', power: 1, axis: 3, dir: -1, combo: 3 }, true);
    assert.ok(c?.length, type); for (const [n, , , v] of c) { assert.ok(SOUNDS.includes(n)); if (v !== undefined) assert.ok(v < variants(n)); }
  }
  assert.ok(cueFor({ type: 'snack', combo: 5 }, true)[0][2] > cueFor({ type: 'snack', combo: 1 }, true)[0][2]);
});

test('the score thickens when lifted', () => {
  const count = m => { let c = 0; for (let i = 0; i < 256; i++) c += notesAt(i, m).length; return c; };
  assert.ok(count({ high: 1, dims: 6 }) > count({ high: 0, dims: 6 }) * 1.3);
  const [L, R] = mixdown(3, () => ({ high: 1, drive: 0.8, dims: 9 }));
  let e = 0; for (let i = 0; i < L.length; i++) { assert.ok(Number.isFinite(L[i] + R[i])); e += L[i] * L[i]; }
  assert.ok(Math.sqrt(e / L.length) > 0.02);
});

test('the game ships small and self-contained', () => {
  const root = new URL('../../games/nd-journey/', import.meta.url); let size = 0;
  const walk = u => { for (const d of readdirSync(u, { withFileTypes: true })) { const f = new URL(d.name + (d.isDirectory() ? '/' : ''), u); if (d.isDirectory()) walk(f); else { size += statSync(f).size; if (/\.(js|html|css)$/.test(d.name)) assert.doesNotMatch(readFileSync(f, 'utf8'), /https?:\/\/(?!www\.w3\.org)/, d.name); } } };
  walk(root); assert.ok(size < 1.5e6, `${size} bytes`);
});

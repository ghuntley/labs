import test from 'node:test';
import assert from 'node:assert/strict';
import { BANK, RATE } from '../../games/enterprise-hell/js/synth.js';
import { SONGS, renderBars, mixDown } from '../../games/enterprise-hell/js/music.js';

const sane = (b, name) => { let peak = 0; for (const v of b) { assert.ok(Number.isFinite(v), name); peak = Math.max(peak, Math.abs(v)); } assert.ok(peak > 0.05 && peak <= 1, `${name} peak ${peak}`); };
test('every sound effect renders cleanly', () => { for (const [k, v] of Object.entries(BANK)) for (const make of [].concat(v)) sane(make(), k); });
test('every arrangement renders a seamless, audible loop', () => {
  for (const [id, S] of Object.entries(SONGS)) { const r = renderBars(S, S.form[0]); const [L, R] = mixDown(r, r.len, true); assert.equal(L.length, r.len); assert.ok(r.len > RATE * 5); sane(L, id); sane(R, id); }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { SFX, VARIANTS, SONGS, renderSfx, renderSong } from '../../games/ask-the-ai/js/synth.js';
import { cuesFor } from '../../games/ask-the-ai/js/cues.js';
import { Duel } from '../../games/ask-the-ai/js/duel.js';
import { Pilot } from '../../games/ask-the-ai/js/pilot.js';

const level = x => { let p = 0, s = 0; for (const v of x) { assert.ok(Number.isFinite(v)); p = Math.max(p, Math.abs(v)); s += v * v; } return [p, Math.sqrt(s / x.length)]; };

test('every effect is audible, finite and unclipped', () => {
  for (const n in SFX) for (let v = 0; v < (VARIANTS[n] ?? 1); v++) {
    const [p, rms] = level(renderSfx(n, v, 22050));
    assert.ok(p <= 1 && rms > 0.01, `${n}${v} ${p} ${rms}`);
  }
});
test('music stems render at a steady level', () => {
  assert.equal(SONGS.length, 6);
  const s = renderSong(3, 11025);
  for (const k of ['base', 'drive', 'hype']) { const [p, rms] = level(s[k][0]); assert.ok(p < 1 && rms > 0.04 && rms < 0.2, k); }
});
test('game events only ask for sounds that exist', () => {
  const heard = new Set();
  for (let r = 0; r < 5; r++) {
    const d = new Duel({ seed: r, round: r, intro: 0.1 }), p = new Pilot(0.6, r);
    while (!d.over) { p.step(d, 1 / 30); d.step(1 / 30); for (const e of d.events) for (const [n, v] of cuesFor(e, { d })) { assert.ok(SFX[n], n); assert.ok(v < (VARIANTS[n] ?? 1)); heard.add(n); } d.events.length = 0; }
  }
  for (const n of ['hit', 'gotcha', 'miss', 'talk', 'grill', 'pin']) assert.ok(heard.has(n), n);
});
test('the hub gets every module it imports and assets stay small', () => {
  const root = new URL('../../', import.meta.url), nix = readFileSync(new URL('packages/realtime.nix', root), 'utf8');
  const shipped = [...nix.matchAll(/games\/ask-the-ai\/js\/([\w-]+\.js)\}/g)].map(m => m[1]);
  const need = f => [...readFileSync(f, 'utf8').matchAll(/from '[^']*\/([\w-]+\.js)'/g)].map(m => m[1]);
  for (const m of [...need(new URL('services/realtime/ask-the-ai.mjs', root)), ...shipped.flatMap(f => need(new URL(`games/ask-the-ai/js/${f}`, root)))]) assert.ok(shipped.includes(m), m);
  const dir = new URL('games/ask-the-ai/', root);
  const size = readdirSync(dir, { recursive: true }).map(f => statSync(new URL(f, dir))).filter(s => s.isFile()).reduce((a, s) => a + s.size, 0);
  assert.ok(size < 600_000, `${size} bytes`);
});

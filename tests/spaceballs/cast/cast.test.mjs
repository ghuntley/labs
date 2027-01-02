// Every character and costume has a body, and each body carries what the scenes ask of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { load, rig } from '../anim/harness.mjs';
import { CAST, HELD } from '../../../games/spaceballs/js/core/vocab.js';
import { ROSTER, LOCAL, pick } from '../../../games/spaceballs/js/cast/roster.js';
import { extra } from '../../../games/spaceballs/js/cast/ids.js';
import { STYLES } from '../../../games/spaceballs/js/anim/styles.js';
import { HOLDS } from '../../../games/spaceballs/js/anim/holds.js';

const dir = new URL('../../../games/spaceballs/assets/cast/', import.meta.url);
const all = [...Object.values(ROSTER), ...Object.values(LOCAL)].flatMap(r => Object.values(r).flatMap(e => e.mix || [e]));
const files = [...new Set(all.map(e => e.b))];
const meta = async b => (await load(`cast/${b}.bin`)).meta;
const bones = m => (m.extra || []).map(x => x[0]);

test('every character and costume has its own entry and files', () => {
  for (const [k, d] of Object.entries(CAST)) for (const c of d.c) assert.ok(ROSTER[k]?.[c], `${k}:${c}`);
  for (const b of files) for (const s of ['.bin', '.webp', '_n.webp']) assert.ok(existsSync(new URL(b + s, dir)), b + s);
  for (const f of readdirSync(dir)) if (f.endsWith('.bin') && f !== 'props.bin') assert.ok(files.includes(f.slice(0, -4)), `unused ${f}`);
  assert.equal(pick('nobody', '').b.startsWith('extra'), true);
  assert.equal(pick('guest', 'b', 0.5, 'diner').b, 'regular'); assert.equal(pick('guest', 'b', 0.5, 'chapel').b, 'guest_b');
});

test('bodies are sound and their manners exist', async () => {
  for (const b of files) {
    const m = await meta(b);
    assert.equal(m.J.length, 78, b); assert.ok(m.J.every(Number.isFinite) && m.h > 0.3 && m.n < 65536, b);
    if (m.style) assert.ok(STYLES[m.style], `${b}: style ${m.style}`);
    assert.ok(m.shapes?.includes('aa') || m.lampTalk, `${b} can talk`);
    (m.extra || []).forEach(([n, p], i) => assert.ok(p < 26 + i, `${b}.${n}`));
  }
});

test('state channels have something to move', async () => {
  const need = { helmet: ['visor', 'hat', 'tongue'], gunner: ['visor'], barf: ['tail0', 'earL0', 'tongue'], vespa: ['frizz', 'locks'], dot: ['beacon'], skroob: ['tongue'], starr_guard: ['hat'], barf_guard: ['hat', 'under'], alien: ['hat'] };
  for (const [b, l] of Object.entries(need)) { const has = bones(await meta(b)); for (const n of l) assert.ok(has.includes(n), `${b} lacks ${n}`); }
});

test('every held prop is modelled and has a grip', async () => {
  const m = (await load('cast/props.bin')).meta, ids = Object.keys(m.props);
  for (const h of [...HELD, ...extra.HELD]) { assert.ok(ids.includes(h), `prop ${h}`); assert.ok(HOLDS[h], `hold ${h}`); }
});

test('odd bodies take every kind of motion', async () => {
  for (const [k, b] of [['pizza', 'pizza'], ['alien', 'alien'], ['dink', 'dink'], ['bear', 'bear'], ['ape', 'ape_b'], ['vinnie', 'vinnie']]) {
    const R = await rig(k, b); R.a.talk = { t: 0, dur: 9, text: 'Hello there.' };
    for (const l of ['idle', 'sit', 'ride', 'dance', 'lie', 'cheer']) { R.a.loop = l; R.step(0.3, 0.1); }
    R.a.loop = 'idle'; R.a.speed = 1.5; R.step(0.3, 0.1); R.a.speed = 0; R.a.held.L = 'hat';
    for (const n of ['laugh', 'kick', 'twirl', 'cheerOnce', 'flex', 'knock']) { R.do(n); R.step(0.5, 0.1); assert.ok(R.an.cur.q.every(Number.isFinite), `${b} ${n}`); R.a.act = null; R.a.loop = 'idle'; }
  }
});

// The same decoding as js/cast/body.js, which needs three.js.
function unzig(a, ch, T = Int16Array) {
  const n = a.length / 2, per = n / ch, out = new T(n);
  for (let c = 0; c < ch; c++) { let v = 0; for (let i = 0; i < per; i++) { const j = c * per + i, z = a[j] | (a[n + j] << 8); v = (v + ((z >>> 1) ^ -(z & 1))) << 16 >> 16; out[i * ch + c] = v; } }
  return out;
}
// Share of edges that border a single triangle once vertices at one place are joined.
function openEdges(P, I) {
  const id = new Map(), w = v => { const k = `${P[v * 3]},${P[v * 3 + 1]},${P[v * 3 + 2]}`; if (!id.has(k)) id.set(k, id.size); return id.get(k); };
  const E = new Map();
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = w(I[t + k]), b = w(I[t + (k + 1) % 3]); if (a === b) continue;
    const e = a < b ? a * 65536 + b : b * 65536 + a; E.set(e, (E.get(e) || 0) + 1);
  }
  let o = 0; for (const c of E.values()) if (c === 1) o++;
  return o / E.size;
}

test('coarser meshes for crowds have no cracks', async () => {
  for (const b of ['guest', 'guestf', 'crew', 'trooper', 'dink', 'regular', 'starr']) {
    const pk = await load(`cast/${b}.bin`), m = pk.meta, L = unzig(pk.u8(m.lod), 1, Uint16Array);
    assert.ok(L.length === m.lop && L.length < m.op / 2 && L.every(i => i < m.n), b);
    const open = openEdges(unzig(pk.u8(m.p), 3), L);
    assert.ok(open < 0.15, `${b}: ${(open * 100).toFixed(0)}% of edges open`);
  }
});

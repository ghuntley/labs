// Lighter versions of the bodies that fill crowds: index lists into each body's own vertices.
// node tests/three-body-problem/art/crowd.mjs   (needs ffmpeg to read the textures' alpha)
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { simplify } from './simplify.mjs';

const G = new URL('../../../games/three-body-problem/', import.meta.url);
const { parsePack } = await import(new URL('js/gfx/assets.js', G));
const { decodeBody } = await import(new URL('js/gfx/actors.js', G));
const { SCENES } = await import(new URL('js/campaign.js', G));
const { layoutOf } = await import(new URL('js/world/sets.js', G));
const file = f => fileURLToPath(new URL('assets/' + f, G));
const pack = f => { const b = inflateSync(readFileSync(file(f))); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const bones = pack('anim.bin').meta.bones;

// Triangle budgets, finest first. js/gfx/crowd.js picks three of these for each quality tier.
const LEVELS = [2200, 1100, 520, 260];
// Every body's texture is laid out alike (figure.py): clothes on the left, the face beside them, hair and trimmings around that.
const region = (u, v, ff) => (v > 1 ? 2 : u < 0.5 ? (ff ? 1 : 0) : u < 0.875 && v < 0.75 ? (ff ? 0 : 1) : 2);

function pieces(T, pos, cut) {
  const id = new Map(), par = [], key = v => `${Math.round(pos[v * 3] * 500)},${Math.round(pos[v * 3 + 1] * 500)},${Math.round(pos[v * 3 + 2] * 500)}`;
  const find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  const of = v => { const k = key(v); let i = id.get(k); if (i === undefined) { i = par.length; par.push(i); id.set(k, i); } return i; };
  for (let i = 0; i < T.length; i += 3) { const a = find(of(T[i])); par[find(of(T[i + 1]))] = a; par[find(of(T[i + 2]))] = find(a); }
  const by = new Map();
  for (let i = 0; i < T.length; i += 3) {
    const r = find(of(T[i])); let p = by.get(r); if (!p) by.set(r, p = { T: [], lo: [9, 9, 9], hi: [-9, -9, -9], cut: 0 });
    for (let j = 0; j < 3; j++) { const v = T[i + j]; p.T.push(v); for (let k = 0; k < 3; k++) { p.lo[k] = Math.min(p.lo[k], pos[v * 3 + k]); p.hi[k] = Math.max(p.hi[k], pos[v * 3 + k]); } }
    if (cut(T[i], T[i + 1], T[i + 2])) p.cut++;
  }
  return [...by.values()].map(p => ({ ...p, size: Math.hypot(p.hi[0] - p.lo[0], p.hi[1] - p.lo[1], p.hi[2] - p.lo[2]), card: p.cut * 3 > p.T.length * 0.1 }));
}

function levels(name) {
  const pk = pack(`cast/${name}.bin`), ah = pk.meta.ah || 1, { pos, nor, uv, ji, idx } = decodeBody(pk), n = pos.length / 3;
  const limb = bones.map(b => (/^(ua|fa|hand|fing)/.test(b) ? (b.endsWith('L') ? 1 : 2) : /^(th|sh|ft|toe)/.test(b) ? (b.endsWith('L') ? 3 : 4) : /^(head|jaw)/.test(b) ? 5 : 0));
  const part = new Uint8Array(n); for (let i = 0; i < n; i++) part[i] = limb[ji[i * 4]];
  const px = execFileSync('ffmpeg', ['-v', 'error', '-i', file(`cast/${name}.webp`), '-vf', 'scale=512:256', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']);
  const alpha = v => px[(Math.min(255, uv[v * 2 + 1] * 256 | 0) * 512 + Math.min(511, uv[v * 2] * 512 | 0)) * 4 + 3];
  const R = [[], [], []];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    R[region((uv[a * 2] + uv[b * 2] + uv[c * 2]) / 3, (uv[a * 2 + 1] + uv[b * 2 + 1] + uv[c * 2 + 1]) / 3 * ah, pk.meta.ff)].push(a, b, c);
  }
  const gear = pieces(R[2], pos, (a, b, c) => alpha(a) < 128 || alpha(b) < 128 || alpha(c) < 128).filter(p => p.size > 0.05);
  const total = gear.reduce((s, p) => s + p.size, 0) || 1, gs = gear.length ? Math.min(0.25, 0.08 + total * 0.12) : 0;
  const body = simplify(pos, R[0], LEVELS.map(g => g * (0.66 - gs * 0.5)), { part, uv, nor });
  const head = simplify(pos, R[1], LEVELS.map(g => g * (0.36 - gs * 0.3)), { part, uv, nor });
  const out = LEVELS.map((_, i) => [...body[i], ...head[i]]);
  for (const p of gear) {
    // cut-out hair keeps its shape up close and is left off from afar
    if (p.card) { if (p.T.length / 3 < 700) out[0].push(...p.T); continue; }
    const k = p.size / total, L = simplify(pos, p.T, LEVELS.map((g, i) => Math.max([24, 16, 12, 8][i], g * gs * k)), { part, nor, free: true });
    L.forEach((l, i) => { if (p.size > [0, 0.08, 0.12, 0.25][i]) out[i].push(...l); });
  }
  return out;
}

const names = [...new Set(SCENES.flatMap(s => layoutOf(s).crowd || []))].sort();
const meta = {}, blobs = []; let off = 0;
for (const name of names) {
  const L = levels(name);
  meta[name] = L.map(l => {
    // differences from the index before, which compress well
    const a = Uint16Array.from(l, (v, i) => (v - (i ? l[i - 1] : 0)) & 65535);
    const b = Buffer.from(a.buffer), r = [off, a.length], pad = (4 - b.length % 4) % 4;
    blobs.push(b, Buffer.alloc(pad)); off += b.length + pad; return r;
  });
  console.log(name, L.map(l => l.length / 3).join(' '));
}
let h = JSON.stringify(meta); h += ' '.repeat((4 - h.length % 4) % 4);
const head = Buffer.alloc(8); head.write('SNC1'); head.writeUInt32LE(h.length, 4);
const z = deflateSync(Buffer.concat([head, Buffer.from(h), ...blobs]), { level: 9 });
writeFileSync(file('crowd.bin'), z); console.log('crowd.bin', z.length >> 10, 'KB');

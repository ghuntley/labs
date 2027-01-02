// What attire knows about the figure it dresses: its surface, cage and coverage cells.
import { BONES, BONE } from '../core/rig.js';
import { measure, mapper, owners, cells, covered, unpackCage, COV_CELLS, cellT } from './fit.js';

const cache = new WeakMap();
export const COV_BYTES = Math.ceil(COV_CELLS / 8);

/** Skin plus any fixed clothing of a figure, as one surface in bind space. */
function surface(fig) {
  const b = fig.body; if (!b?.pos) return null;
  const parts = [{ pos: b.pos, index: b.index, j: b.skinIndex, w: b.skinWeight }];
  for (const p of fig.locked || []) {
    const A = p.src?.attributes; if (!A) continue;
    const [s, c] = p.src.lods[0];
    parts.push({ pos: A.position.array, index: p.src.index.subarray(s, s + c), j: A.skinIndex.array, w: A.skinWeight.array });
  }
  if (parts.length === 1) return { pos: b.pos, index: b.index, skinIndex: b.skinIndex, skinWeight: b.skinWeight, skin: b.pos.length / 3 };
  const nv = parts.reduce((n, p) => n + p.pos.length / 3, 0), ni = parts.reduce((n, p) => n + p.index.length, 0);
  const pos = new Float32Array(nv * 3), index = new Uint32Array(ni), skinIndex = new Uint16Array(nv * 4), skinWeight = new Float32Array(nv * 4);
  let o = 0, io = 0;
  for (const p of parts) {
    const k = p.w instanceof Uint8Array ? 1 / 255 : 1;
    pos.set(p.pos, o * 3); skinIndex.set(p.j, o * 4); for (let i = 0; i < p.w.length; i++) skinWeight[o * 4 + i] = p.w[i] * k;
    for (let i = 0; i < p.index.length; i++) index[io + i] = p.index[i] + o;
    o += p.pos.length / 3; io += p.index.length;
  }
  return { pos, index, skinIndex, skinWeight, skin: b.pos.length / 3 };
}

export function cageOf(pk, prefix = '') {
  const m = pk.meta[prefix ? prefix + 'cage' : 'cage'], b = pk.arrays[prefix + 'cage'];
  return m && b ? unpackCage(m, b) : null;
}

/** Per-figure fitting data, shared by figures made from one asset. `given` is a cage measured offline. */
export function wearer(fig, given) {
  const key = fig.asset || fig;
  let W = cache.get(key);
  if (W && (!given || W.given)) return W;
  const body = surface(fig), own = owners(fig.meta?.extra || []);
  W = { body, own, given: !!given, cage: given || (body && body.pos.length > 300 ? measure(body, fig.joints, own) : null), maps: new Map(), fits: new Map() };
  W.cells = () => W._cells ||= (body && W.cage ? cells(body, W.cage, own) : null);
  cache.set(key, W); return W;
}

export function assetOwners(M) { return [...BONES.keys(), ...(M.extra || []).map(e => e[1])]; }

export function mapperFor(W, a, pad) {
  if (!W.cage || !a.meta.cage) return null;
  const k = a.file + ':' + pad;
  if (!W.maps.has(k)) W.maps.set(k, mapper(a.cage ||= cageOf(a.pk), W.cage, { pad }));
  return W.maps.get(k);
}

/** Refits a garment asset. Returns { pos, map(x,y,z,out,sim,i), radius(bone) }. */
export function fitWear(fig, a, W = wearer(fig), pad = 0) {
  const M = mapperFor(W, a, pad); if (!M) return { pos: a.pos, map: null };
  const key = a.file + ':' + pad; if (W.fits.has(key)) return W.fits.get(key);
  const own = assetOwners(a.meta), sims = [];
  for (const s of a.meta.sims || []) for (let i = 0; i < s.rows * s.cols; i++) sims[s.base + i] = M.weights(s.j, s.w, i, own);
  const trunk = Float32Array.of(1, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  const pos = M.apply(a.pos, a.j, a.w, own, b => sims[b] || trunk);
  const r = {
    pos,
    map: (x, y, z, out, d, i) => (typeof d === 'string' ? M.one(M.cageOf(BONE[d] ?? 0), x, y, z, out) : M.blend(d ? sims[d.base + i] : trunk, x, y, z, out)),
    radius: n => M.ratio[M.cageOf(BONE[n] ?? 0)],
  };
  W.fits.set(key, r); return r;
}

/** Mask over the figure's skin vertices hidden by the visible items of `parts`. */
export function coverMask(W, parts) {
  const C = W.cells(); if (!C) return null;
  const n = W.body.skin, mask = new Uint8Array(n); let any = false;
  for (const p of parts) {
    const bits = p.asset?.pk.arrays.cover; if (!bits) continue;
    p.items.forEach((id, k) => {
      if (p.hidden.has(id)) return; const off = k * COV_BYTES, cut = p.short?.[id] ? 1.9 - 0.3 * p.short[id] : 9;
      for (let i = 0; i < n; i++) if (!mask[i] && covered(bits, off, C[i]) && (cut > 8 || cellT(C[i]) < cut)) { mask[i] = 1; any = true; }
    });
  }
  return any ? mask : null;
}

/** Vertices used by each item of an asset. */
export function itemVerts(a) {
  if (a._iv) return a._iv;
  return (a._iv = a.meta.lods[0].map(([s, c]) => Uint32Array.from(new Set(a.idx.subarray(s, s + c)))));
}

/** Draws long sleeves and trouser hems up a little, as on outgrown clothes. amount 0..1; at most a quarter of the forearm or shin. */
export function shorten(pos, joints, verts, amount, arms, legs) {
  const k = 0.25 * Math.min(1, Math.max(0, amount)); if (!k) return;
  const j = (n, c) => joints[BONE[n] * 3 + c];
  for (const s of 'LR') {
    const sg = s === 'L' ? 1 : -1;
    if (arms) {
      const e = Math.abs(j('fa' + s, 0)), L = Math.abs(j('hand' + s, 0)) - e, y = j('fa' + s, 1);
      for (const i of verts) { const x = pos[i * 3] * sg; if (x > e && Math.abs(pos[i * 3 + 1] - y) < L * 0.8) pos[i * 3] = sg * (e + (x - e) * (1 - k)); }
    }
    if (legs) {
      const e = j('sh' + s, 1), L = e - j('ft' + s, 1);
      for (const i of verts) { const y = pos[i * 3 + 1]; if (y < e && pos[i * 3] * sg >= 0 && Math.abs(pos[i * 3]) < L) pos[i * 3 + 1] = e - (e - y) * (1 - k * 0.8); }
    }
  }
}

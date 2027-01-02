// Pieces modelled ahead of time by the scripts in tests/dark-city/act5/. Each is split by finish as `piece/slot`
// and stamped into the modeller, so that it merges with everything else of that finish.
// Where a bundle is missing, `has` says no and callers draw their plain stand-ins.
import * as assets from '../../../core/assets.js';

const undo = (a, n, k) => { const o = new Uint16Array(n); let v = 0; for (let i = 0; i < n; i++) o[i] = v = (v + a[k * n + i]) & 0xffff; return o; };

export function arrays(pk, name) {
  const r = pk.meshes[name], V = pk.v, k = r.k, P = V[k + 'p'], N = V[k + 'n'], U = V[k + 'u'], C = V[k + 'c'], A = V[k + 'a'];
  const n = P.length / 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  for (let j = 0; j < 3; j++) { const q = undo(P, n, j); for (let i = 0; i < n; i++) { pos[i * 3 + j] = r.lo[j] + q[i] * r.sc[j]; nor[i * 3 + j] = N[j * n + i] / 127; } }
  const uv = new Float32Array(n * 2);
  if (U) for (let j = 0; j < 2; j++) { const q = undo(U, n, j); for (let i = 0; i < n; i++) uv[i * 2 + j] = r.u0[j] + q[i] * r.us[j]; }
  let col = null, ao = null, idx = V[k + 'i'];
  if (C) { col = new Float32Array(n * 3); for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) col[i * 3 + j] = C[j * n + i] / 255; }
  if (A) { ao = new Float32Array(n); for (let i = 0; i < n; i++) ao[i] = A[i] / 255; }
  if (idx instanceof Uint16Array) idx = undo(idx, idx.length, 0);
  return { n, pos, nor, uv, col, ao, idx };
}

// Normals of a turned solid: each ring of vertices shares one slope, pointing straight out from the axis.
function round({ n, pos, nor }) {
  const out = new Float32Array(n * 3), rings = new Map(), key = i => Math.round(pos[i * 3 + 1] * 2e4) + ':' + Math.round(Math.hypot(pos[i * 3], pos[i * 3 + 2]) * 2e4) + ':' + (nor[i * 3 + 1] < -0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], z = pos[i * 3 + 2], r = Math.hypot(x, z) || 1, k = key(i), q = rings.get(k) || [0, 0];
    q[0] += (nor[i * 3] * x + nor[i * 3 + 2] * z) / r; q[1] += nor[i * 3 + 1]; rings.set(k, q);
  }
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], z = pos[i * 3 + 2], r = Math.hypot(x, z) || 1, [h, y] = rings.get(key(i));
    out[i * 3] = h * x / r; out[i * 3 + 1] = y; out[i * 3 + 2] = h * z / r;
  }
  return out;
}

const NONE = { has: () => false, size: () => [1, 1, 1], slots: () => [], stamp: () => false, put: () => false };

// Wraps an unpacked bundle. Full detail is kept for `high` and up; below that only pieces marked `hero` get it.
export function wrap(pk, level = 3) {
  const by = {}, memo = new Map();
  for (const n in pk.meshes) {
    const light = n.endsWith('~'), [p, s] = (light ? n.slice(0, -1) : n).split('/');
    const e = ((by[p] ||= {})[s] ||= {}); e[light ? 'lo' : 'hi'] = n;
  }
  const get = n => { let a = memo.get(n); if (!a) memo.set(n, (a = arrays(pk, n))); return a; };
  const K = {
    meta: pk,
    has: p => !!by[p],
    size: p => pk.size?.[p] || [1, 1, 1],
    slots: p => Object.keys(by[p] || {}),
    // slots: { slot: 'material' | [material, tint, k, uv] | { pic: [material, uv], k } | null }. Unnamed slots keep the current finish.
    // o: dark (how far occlusion darkens), hero, light (force the lighter twin), uvk (scale of UVs in metres), off ([u, v] shift),
    // turned (a slot turned about Y, whose normals are made exact for close views).
    stamp(m, p, slots = {}, o = {}) {
      const parts = by[p]; if (!parts) return false;
      const dark = o.dark ?? 0.4, prev = m.cur?.name, col0 = m.col, occ0 = m.occ;
      const light = o.light ?? (level < 2 || (level < 3 && !o.hero));
      const uk = o.uvk ?? 1, uu = Array.isArray(uk) ? uk[0] : uk, uvv = Array.isArray(uk) ? uk[1] : uk, ou = o.off?.[0] || 0, ov = o.off?.[1] || 0;
      for (const s in parts) {
        const f = s in slots ? slots[s] : slots['*'];
        let R = null;
        if (f === null) continue;
        if (f === undefined) { if (!prev) continue; m.use(prev); m.col = col0; }
        else if (typeof f === 'string') m.use(f);
        else if (f.pic) { m.m(f.pic[0], f.tint, f.k ?? 1); R = f.pic[1]; }
        else m.m(f[0], f[1], f[2] ?? 1);
        const e = parts[s], a = get((light && e.lo) || e.hi || e.lo), { pos, uv, col, idx } = a, turned = s === o.turned, ao = R || turned ? null : a.ao, nor = turned ? (a.round ||= round(a)) : a.nor;
        const glow = !!m.cur.info.glow, s0 = m.cur.n, base = m.col; m.cellUV = R;
        for (let i = 0; i < a.n; i++) {
          const j = i * 3, v = ao ? ao[i] : 1;
          if (col) m.col = [base[0] * col[j], base[1] * col[j + 1], base[2] * col[j + 2]];
          m.occ = glow || !ao ? occ0 : Math.max(occ0, (1 - v) * dark);
          const u = R ? R[0] + uv[i * 2] * (R[2] - R[0]) : uv[i * 2] * uu + ou, w = R ? R[1] + uv[i * 2 + 1] * (R[3] - R[1]) : uv[i * 2 + 1] * uvv + ov;
          m.v(pos[j], pos[j + 1], pos[j + 2], nor[j], nor[j + 1], nor[j + 2], u, w, 1000, 1000, 1000, 1000, 0.004, 0, glow ? 1 : 1 - dark * (1 - v));
        }
        m.col = base;
        for (let i = 0; i < idx.length; i += 3) m.t(s0 + idx[i], s0 + idx[i + 1], s0 + idx[i + 2]);
      }
      if (prev) m.use(prev);
      m.col = col0; m.occ = occ0;
      return true;
    },
    // Stands a piece at (x, y, z). o: s, rx, rz and those of stamp.
    put(m, p, x, y, z, yaw = 0, slots, o = {}) {
      if (!by[p]) return false;
      m.push(x, y, z, yaw, o.rx || 0, o.rz || 0, o.s ?? 1); K.stamp(m, p, slots, o); m.pop();
      return true;
    },
  };
  return K;
}

export async function kit(S, name) {
  if (S.bare) return NONE;
  try { return wrap(await assets.pack(`act5/${name}.bin`), S.lv); } catch (e) { console.warn('act5 kit', name, e?.message); return NONE; }
}
export const noKit = NONE;

// Whether a modeller has the modelled piece `p`.
export const has = (m, p) => !!m.kit?.has(p);
// Stamps the modelled piece `p` if there is one. Returns whether it did.
export const put = (m, p, x, y, z, yaw, slots, o) => !!m.kit?.put(m, p, x, y, z, yaw, slots, o);
// A glow for a slot.
export const lit = (c, k = 1, name = 'glow') => [name, c, k];
// A picture cell [material, uv] for a slot.
export const pic = (cell, k = 1, tint) => (cell ? { pic: cell, k, tint } : null);

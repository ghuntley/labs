// Reads the `pom` and `finish` settings authors put on materials. Pure functions.
import { TUNE } from './tuning.js';
import { LIB, LIB_OTHER } from './library.js';

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const num = (v, d) => (v === undefined || v === null || v === '' || !Number.isFinite(+v) ? d : +v);

// glTF extras may carry objects as JSON text and booleans as 0 or 1.
export function parse(v) {
  if (typeof v !== 'string') return v;
  const s = v.trim(); if (!s) return undefined;
  try { return JSON.parse(s); } catch { return /^(off|no|none)$/i.test(s) ? false : /^(on|yes)$/i.test(s) ? true : undefined; }
}
const off = v => v === false || v === 0 || v === null;

// -> {depth, lo, hi, shadow, cut} or null
export function pomOf(raw, base = null, scale = 1) {
  const v = parse(raw);
  if (off(v)) return null;
  if (v === undefined && !(base?.depth > 0)) return null;
  const b = base || { depth: TUNE.defaultDepthM, lo: 0, hi: 1, shadow: TUNE.defaultShadow, cut: true };
  const o = typeof v === 'number' ? { depth: v } : v && typeof v === 'object' ? v : {};
  let depth = num(o.depth, NaN);
  if (Number.isNaN(depth)) depth = (b.depth > 0 ? b.depth : TUNE.defaultDepthM) * clamp(scale, TUNE.scaleFollow[0], TUNE.scaleFollow[1]);
  if (!(depth > 0)) return null;
  const sil = parse(o.silhouette);
  return {
    depth: Math.min(depth, TUNE.maxDepthM), lo: b.lo, hi: b.hi,
    shadow: clamp(num(o.shadow, b.shadow ?? TUNE.defaultShadow)),
    cut: sil === undefined ? (base ? !!b.cut || depth >= 0.008 && !base.depth : true) : !off(sil),
    asked: v !== undefined,
  };
}

export function libPom(id, raw, scale = 1) { return pomOf(raw, LIB[id] || LIB_OTHER, scale); }

// Whether relief of this depth is worth marching on tier T. Authors may keep `pom` set on
// surfaces they do not want marched, only so the packed normal is decoded.
export const worthMarching = (pom, T) => !!pom && !!T.on && pom.depth >= T.minDepthM * 0.999;

// Distance at which relief of this depth has faded out.
export function reachOf(depth, T) {
  const cap = T.fadeM * clamp(depth / TUNE.deepM, 1, TUNE.deepReach);
  return clamp(depth * TUNE.depthReach, Math.min(TUNE.minReachM, T.fadeM), cap);
}

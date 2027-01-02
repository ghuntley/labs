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

// Shares of a surface lying below each of the levels `levelsOf` returns.
export const LEVEL_SHARES = [0.1, 0.35, 0.65, 0.95];
// Heights below which those shares of a map lie. `d` holds bytes, 255 being the top.
export function levelsOf(d) {
  const hist = new Uint32Array(256), step = Math.max(1, Math.floor(d.length / 16384)); let n = 0;
  for (let i = 0; i < d.length; i += step) { hist[d[i]]++; n++; }
  let i = 0, acc = hist[0];
  return LEVEL_SHARES.map(s => { while (acc < s * n && i < 255) acc += hist[++i]; return i / 255; });
}

// Builds an arena's heightfield and prop layout from its description.
import { makeNoise, rng, smooth, lerp, clamp } from './noise.js';

export const PROP_KINDS = { spire: 1, mesa: 2, pillar: 3, tree: 4, dome: 5, boulder: 6, tower: 7, tile: 8, crystal: 9, wall: 10 };

/** Returns height(x, z) in metres. Valid outside the simulated square too. */
export function heightFn(t = {}) {
  const n = makeNoise(t.seed ?? 1);
  const hills = t.hills ?? {}, m = t.mountains ?? {}, flats = t.flats ?? [], ch = t.channel, isl = t.islands, ter = t.terrace;
  const hs = hills.scale ?? 120, ha = hills.height ?? 4;
  const ms = m.scale ?? 400, mh = m.height ?? 0, m0 = m.start ?? 150, m1 = m.end ?? 400;
  const base = t.base ?? 0;
  return (x, z) => {
    const r = Math.hypot(x, z);
    let h = base + (hills.erode ? n.erode(x / hs, z / hs, 5) : n.fbm(x / hs, z / hs, 4)) * ha;
    if (isl) {
      const s = isl.scale ?? 90;
      const v = n.fbm(x / s + 40, z / s - 20, 4) + (isl.bias ?? 0);
      const land = smooth(isl.shore ?? 0.0, (isl.shore ?? 0) + (isl.edge ?? 0.12), v);
      h = lerp(-(isl.depth ?? 12), (isl.height ?? 6) + n.fbm(x / 40, z / 40, 3) * ha, land) + base;
    }
    for (const f of flats) {
      const d = Math.hypot(x - f.x, z - f.z) + (f.wobble ? n(x / 30, z / 30) * f.wobble : 0);
      const k = 1 - smooth(f.r, f.r + (f.edge ?? f.r * 0.5), d);
      if (k > 0) h = lerp(h, (f.h ?? 0) + n(x / 25, z / 25) * (f.rough ?? 0.3), k);
    }
    if (mh > 0) {
      let mask = smooth(m0, m1, r + n.fbm(x / 200, z / 200, 2) * (m.wobble ?? 60));
      if (ch) {
        // A winding valley cut through the range.
        const a = (ch.angle ?? 0) * Math.PI / 180, u = x * Math.cos(a) - z * Math.sin(a), v = x * Math.sin(a) + z * Math.cos(a);
        const c = Math.sin(v / (ch.wave ?? 220)) * (ch.meander ?? 60) + n(v / 150, 3.3) * 40;
        mask *= smooth(ch.width ?? 60, (ch.width ?? 60) * 2.2, Math.abs(u - c));
      }
      if (mask > 0) {
        const wx = x + n(x / 300, z / 300) * 60, wz = z + n(x / 300 + 9, z / 300) * 60;
        let e = n.ridge(wx / ms, wz / ms, 6);
        e = Math.pow(clamp(e, 0, 1.4), m.sharp ?? 1.3);
        if (m.erode) e = Math.max(0, e + n.erode(x / (ms * 0.45), z / (ms * 0.45), 6) * m.erode * (0.3 + e));
        let add = e * mh * mask + mask * (m.lift ?? 0);
        if (ter) { const q = add / ter, fl = Math.floor(q); add = lerp(add, (fl + smooth(0.55, 1, q - fl)) * ter, m.terraceMix ?? 0.6); }
        h += add;
      }
    }
    if (t.detail) h += n.fbm(x / 14, z / 14, 2) * t.detail;
    return h;
  };
}

export function buildHeights(t = {}) {
  const n = t.grid ?? 193, size = t.size ?? 480, fn = heightFn(t), out = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out[j * n + i] = fn((i / (n - 1) - 0.5) * size, (j / (n - 1) - 0.5) * size);
  return { n, size, heights: out, fn };
}

const PROP_DEFAULTS = {
  spire: { radius: 4, height: 30, segs: 5, hp: 60, taper: 0.25 }, mesa: { radius: 9, height: 26, segs: 4, hp: 140, taper: 0.8 },
  pillar: { radius: 1.6, height: 12, segs: 4, hp: 40, taper: 0.9 }, tree: { radius: 1.2, height: 11, segs: 2, hp: 15, taper: 1 },
  dome: { radius: 6, height: 7, segs: 1, hp: 60, taper: 0.6 }, boulder: { radius: 3, height: 4, segs: 1, hp: 40, taper: 0.7 },
  tower: { radius: 7, height: 50, segs: 6, hp: 120, taper: 1 }, tile: { radius: 3, height: 1.2, segs: 1, hp: 30, taper: 1 },
  crystal: { radius: 2.5, height: 14, segs: 3, hp: 40, taper: 0.3 }, wall: { radius: 4, height: 8, segs: 2, hp: 60, taper: 1 },
};

/** Expands explicit props and seeded scatter rules into one list. */
export function buildProps(arena, fn) {
  const out = [], r = rng((arena.terrain?.seed ?? 1) + 77);
  const add = (kind, x, z, o = {}, s = 1) => {
    const d = PROP_DEFAULTS[kind]; if (!d) throw new Error(`Unknown prop kind "${kind}"`);
    out.push({ kind, x, z, y: o.y ?? 0, radius: (o.radius ?? d.radius) * s, height: (o.height ?? d.height) * s * (o.stretch ?? 1), segs: o.segs ?? d.segs,
      hp: o.hp ?? d.hp, taper: o.taper ?? d.taper, yaw: o.yaw ?? r() * 6.283, solid: o.solid ?? 1, style: o.style, seed: Math.floor(r() * 1e6) });
  };
  for (const p of arena.props ?? []) add(p.kind, p.x, p.z, p, p.scale ?? 1);
  const water = arena.water?.level ?? -1e9;
  for (const g of arena.scatter ?? []) {
    let placed = 0;
    for (let tries = 0; placed < g.count && tries < g.count * 30; tries++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(lerp((g.min ?? 0) ** 2, (g.max ?? 150) ** 2, r()));
      const x = (g.x ?? 0) + Math.cos(a) * d, z = (g.z ?? 0) + Math.sin(a) * d;
      const s = r.range(g.scale?.[0] ?? 0.7, g.scale?.[1] ?? 1.3), st = r.range(g.stretch?.[0] ?? 0.85, g.stretch?.[1] ?? 1.2);
      const h = fn(x, z);
      if (h < water + 0.5 && !g.wet) continue;
      if (g.maxGround !== undefined && h > g.maxGround) continue;
      if ((g.avoid ?? []).some(v => Math.hypot(x - v.x, z - v.z) < v.r)) continue;
      const rad = (g.radius ?? PROP_DEFAULTS[g.kind]?.radius ?? 2) * s;
      if (out.some(o => Math.hypot(o.x - x, o.z - z) < o.radius + rad + (g.gap ?? 6))) continue;
      add(g.kind, x, z, { ...g, stretch: st }, s); placed++;
    }
  }
  return out;
}

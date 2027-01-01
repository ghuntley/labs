// The few materials of the whole game: basalt, sandstone, bronze, cobalt cloth, steel.
import { noise, billows, clamp, mix, ease, blend, hex, scale, cells, cells2, hash, fract } from './kit.mjs';
const { abs, sin, floor, max, min } = Math;

export const AMBER = hex(0xff8a1e), EMBER = hex(0xffc060), COAL = hex(0x8a2a08);

const B0 = hex(0x3c3e43), B1 = hex(0x58585c), B2 = hex(0x6a625a), BD = hex(0x17171a), BE = hex(0x8a8782), DUST = hex(0x8c7258), LICHEN = hex(0x6a6a40), RUST = hex(0x5e4638);

/**
 * Basalt. o.cut: carved groove 0..1. o.glow: rune light 0..1. o.edge: worn edge 0..1. o.hollow: 0..1.
 * o.crack: how much glowing fracture. o.tone shifts the colour.
 */
export function basalt(p, n, o = {}) {
  const [x, y, z] = p, cut = o.cut ?? 0, glow = o.glow ?? 0, edge = o.edge ?? 0, hollow = o.hollow ?? 0;
  const big = billows(x * 1.1 + 3, y * 1.1, z * 1.1, 3), mid = billows(x * 4.5 + 11, y * 4.5, z * 4.5, 3), fine = noise(x * 55, y * 55, z * 55), grit = noise(x * 130, y * 130, z * 130);
  const warp = billows(x * 1.6 + 3, y * 1.2, z * 1.6, 4);
  const crack = (1 - ease(0, 0.008, abs(warp - 0.5))) * ease(0.52, 0.62, billows(x * 1.2 + 9, y * 1.2, z * 1.2, 2));
  const [, cb2, cid2] = cells(x * 7 + mid * 0.8, y * 5 + mid, z * 7);
  const facet = (cid2 - 0.5);
  const pore = ease(0.78, 0.88, noise(x * 34 + 5, y * 34, z * 34));
  const streak = ease(0.55, 0.8, billows(x * 6, y * 0.6, z * 6, 3)) * (1 - abs(n[1]));
  const chisel = (o.chisel ?? 0.5) * (sin((x * 0.7 + y + z * 0.4) * 70 + mid * 16) * 0.5 + 0.5) * ease(0.42, 0.6, mid);
  let c = blend(B0, B1, ease(0.3, 0.7, big));
  c = blend(c, B2, ease(0.5, 0.75, mid) * 0.45);
  c = blend(c, RUST, ease(0.6, 0.75, billows(x * 2.2 + 70, y * 1.6, z * 2.2, 3)) * 0.35);
  c = scale(c, 0.9 + 0.16 * fine + 0.08 * (grit - 0.5) + facet * 0.1);
  if (o.tone) c = [c[0] * o.tone[0], c[1] * o.tone[1], c[2] * o.tone[2]];
  const wear = clamp(edge * (0.5 + 0.9 * mid));
  c = blend(c, BE, wear * 0.55);
  c = blend(c, BD, clamp(cut * 0.75 + crack * 0.8 + pore * 0.4 + streak * 0.35 + hollow * 0.6));
  const up = ease(0.55, 0.95, n[1] + (mid - 0.5) * 0.7);
  const dust = up * ease(0.4, 0.7, big + (mid - 0.5)) * (o.dust ?? 0.4);
  c = blend(c, DUST, dust * 0.55);
  const lich = ease(0.64, 0.7, billows(x * 4 + 90, y * 4, z * 4, 3)) * ease(0.2, 0.7, n[1]) * (o.lichen ?? 0.4);
  c = blend(c, LICHEN, lich * 0.6);
  if (o.foot) c = blend(c, scale(DUST, 0.7), ease(0.9, 0.1, y + (mid - 0.5) * 0.6) * o.foot);
  let r = 0.7 + 0.16 * fine - wear * 0.28 + dust * 0.15 + cut * 0.1;
  let h = (mid - 0.5) * 0.025 + facet * 0.008 * ease(0, 0.1, cb2) + (fine - 0.5) * 0.003 + (grit - 0.5) * 0.0015 + chisel * 0.002 - crack * 0.025 - pore * 0.006 - cut * (o.deep ?? 0.035);
  let g = glow;
  if (o.crack) {
    const w2 = abs(billows(x * 1.3 + 21, y * 1.0, z * 1.3, 4) - 0.5), mask = ease(0.62 - o.crack * 0.25, 0.7 - o.crack * 0.25, billows(x * 1.1 + 51, y * 1.1, z * 1.1, 2));
    const hot = (1 - ease(0.002, 0.012, w2)) * mask, halo = (1 - ease(0.0, 0.05, w2)) * mask;
    c = blend(c, COAL, halo * 0.45); h -= hot * 0.03; g = max(g, hot * 0.85);
  }
  if (o.halo) c = blend(c, hex(0x7a3a14), o.halo * 0.5);
  if (g > 0.01) { c = blend(c, blend(AMBER, EMBER, ease(0.6, 1, g) * (0.4 + 0.5 * fine)), ease(0.05, 0.5, g)); r = mix(r, 0.5, g); }
  return { c, r: clamp(r, 0.3, 1), m: 0, h, o: 1 - 0.45 * crack - 0.35 * cut - 0.4 * hollow, g: g > 0.01 ? g * (o.power ?? 0.6) : 0 };
}

/** Molten core in the joints: dark crust with a few glowing seams. */
export function slag(p, n, power = 0.55) {
  const [x, y, z] = p, w = billows(x * 3, y * 3, z * 3, 3), [, cb, id] = cells(x * 4.5 + w * 1.5, y * 4.5, z * 4.5 + w);
  const hot = (1 - ease(0.0, 0.07, cb)) * ease(0.35, 0.55, w), warm = (1 - ease(0.0, 0.2, cb)) * ease(0.35, 0.55, w);
  const c = blend(blend(scale(hex(0x2a2424), 0.8 + id * 0.4), hex(0x6a2a10), warm * 0.7), AMBER, hot);
  return { c, r: 0.85, m: 0, h: ease(0, 0.2, cb) * 0.02 + w * 0.02, g: hot * power };
}

const BR = hex(0xb98a48), BRO = hex(0x5e4126), BRG = hex(0x4f7a68);
export function bronze(p, n, o = {}) {
  const [x, y, z] = p, s = billows(x * 9, y * 9, z * 9, 3), f = noise(x * 120, y * 120, z * 120), sc = noise(x * 20, y * 300, z * 20);
  const old = clamp(ease(0.42, 0.65, s) + (o.cut ?? 0) - (o.edge ?? 0) * 0.6), g = ease(0.6, 0.72, s + (o.cut ?? 0) * 0.2) * (o.patina ?? 0.6);
  let c = blend(blend(o.color ?? BR, BRO, old * 0.8), BRG, g);
  c = scale(c, 0.92 + 0.14 * f);
  return { c, r: 0.3 + 0.35 * old + 0.1 * sc, m: 1 - 0.7 * g, h: s * 0.004 + f * 0.0006 - (o.cut ?? 0) * 0.01 };
}

const S0 = hex(0xc49a6c), S1 = hex(0xd9b88c), S2 = hex(0xa8744c), SD = hex(0x5a3e2a), SE = hex(0xe6cfa8), MOSS = hex(0x6b6a34), SAND = hex(0xcfa878);
/** Sandstone with strata. */
export function sandstone(p, n, o = {}) {
  const [x, y, z] = p, cut = o.cut ?? 0, edge = o.edge ?? 0, k = o.k ?? 1;
  const big = billows(x * 0.8 * k + 5, y * 0.8 * k, z * 0.8 * k, 3), mid = billows(x * 4 * k, y * 4 * k + 3, z * 4 * k, 3), fine = noise(x * 45 * k, y * 45 * k, z * 45 * k), grit = noise(x * 110 * k, y * 110 * k, z * 110 * k);
  const strata = sin(y * 9 + big * 6 + mid * 1.5) * 0.5 + 0.5, strata2 = noise(x * 0.6, y * 14 + big * 2, z * 0.6);
  const crack = (1 - ease(0, 0.012, abs(billows(x * 1.3 * k + 3, y * 1.0 * k, z * 1.3 * k, 4) - 0.5))) * ease(0.5, 0.6, billows(x * 0.9 + 9, y * 0.9, z * 0.9, 2)) * (o.cracks ?? 1);
  const pit = ease(0.72, 0.84, noise(x * 16 * k, y * 16 * k, z * 16 * k));
  const streak = ease(0.55, 0.8, billows(x * 5, y * 0.5, z * 5, 3)) * (1 - abs(n[1]));
  let c = blend(S0, S1, ease(0.35, 0.7, big));
  c = blend(c, S2, clamp(strata * 0.25 + ease(0.5, 0.8, strata2) * 0.35 + ease(0.55, 0.75, mid) * 0.3) * (o.strata ?? 1));
  if (o.tone) c = [c[0] * o.tone[0], c[1] * o.tone[1], c[2] * o.tone[2]];
  c = scale(c, 0.9 + 0.16 * fine + 0.08 * (grit - 0.5));
  c = blend(c, SE, clamp(edge * (0.4 + mid)) * 0.5);
  c = blend(c, SD, clamp(cut * 0.65 + crack * 0.7 + pit * 0.35 + streak * 0.35 + (o.hollow ?? 0) * 0.6));
  const moss = ease(0.4, 0.85, n[1] + (big - 0.5) * 1.4) * ease(0.5, 0.65, mid) * (o.moss ?? 0.5);
  c = blend(c, MOSS, moss * 0.8);
  if (o.foot) c = blend(c, blend(SD, SAND, 0.45), ease(1.2, 0, y + (mid - 0.5)) * o.foot);
  return { c, r: 0.84 + 0.12 * fine - edge * 0.15, m: 0, h: ((mid - 0.5) * 0.03 + strata2 * 0.006 + fine * 0.003 + grit * 0.0015 - crack * 0.02 - pit * 0.01) / k - cut * (o.deep ?? 0.03), o: 1 - 0.5 * crack - 0.3 * cut - 0.3 * (o.hollow ?? 0) };
}

const C0 = hex(0x1d3f9e), C1 = hex(0x2c58c4), CD = hex(0x0f1f55);
export function cloth(p, n, o = {}) {
  const [x, y, z] = p, fold = o.fold ?? 0;
  const big = billows(x * 6, y * 6, z * 6, 3), weave = (sin(x * 900 + z * 700) * sin(y * 900)) * 0.5 + 0.5, f = noise(x * 200, y * 200, z * 200);
  let c = blend(o.c0 ?? C0, o.c1 ?? C1, ease(0.3, 0.7, big));
  c = scale(c, 0.9 + 0.12 * weave + 0.1 * (f - 0.5));
  c = blend(c, o.cd ?? CD, clamp(-fold) * 0.7);
  c = scale(c, 1 + max(fold, 0) * 0.25);
  if (o.dirt) c = blend(c, hex(0x6a5440), clamp(o.dirt * (0.5 + big)) * 0.6);
  return { c, r: 0.88 + 0.08 * f, m: 0, h: weave * 0.0005 + (big - 0.5) * 0.004 + (o.h ?? 0), o: 1 - clamp(-fold) * 0.35 };
}

export function steel(p, n, o = {}) {
  const [x, y, z] = p, s = billows(x * 14, y * 14, z * 14, 3), sc = noise(x * 400, y * 30, z * 400), f = noise(x * 250, y * 250, z * 250);
  let c = blend(o.color ?? hex(0xa8b0bc), hex(0x5c6270), ease(0.45, 0.7, s) * 0.6 + (o.cut ?? 0) * 0.6);
  c = scale(c, 0.94 + 0.1 * f);
  if (o.edge) c = blend(c, hex(0xd8dde4), o.edge * 0.6);
  return { c, r: (o.r ?? 0.3) + 0.2 * ease(0.4, 0.7, s) + 0.08 * sc, m: o.m ?? 0.9, h: s * 0.0015 + sc * 0.0003 - (o.cut ?? 0) * 0.004 };
}
export function leather(p, n, o = {}) {
  const [x, y, z] = p, s = billows(x * 20, y * 20, z * 20, 3), [, cb] = cells(x * 120, y * 120, z * 120);
  return { c: scale(blend(o.color ?? hex(0x4a3022), hex(0x2a1a12), ease(0.4, 0.7, s)), 0.85 + 0.3 * ease(0, 0.2, cb)), r: 0.6 + 0.2 * s, m: 0, h: ease(0, 0.2, cb) * 0.001 };
}

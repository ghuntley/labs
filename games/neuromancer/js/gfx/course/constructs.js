// The architecture of cyberspace. Each builder returns geometry standing on y=0.
import * as THREE from '../three.js';
import { Solid } from './solid.js';
import { rng } from '../../../core/util.js';

const TAU = Math.PI * 2;

// A corporate tower: podium, setbacks, fins, lit bands and a crown. About 20 wide, 80 tall.
export function tower(seed, kind = seed % 4) {
  const r = rng(seed * 31 + 7), S = new Solid(); let id = 0; const nx = (em = 0) => S.set(1, em, (id++) * 0.37 % 1);
  const W = r.range(14, 22), D = r.range(12, 20), H = r.range(60, 100);
  nx(); S.box(0, 0, 0, W * 1.35, 6, D * 1.35, 'b', 0.5, 1); nx(0.6); S.box(0, 6, 0, W * 1.36, 0.4, D * 1.36, 'bt');
  if (kind === 0) { // stepped slab
    let y = 6, w = W, d = D; const n = r.int(3, 5);
    for (let i = 0; i < n; i++) {
      const h = H / n * r.range(0.7, 1.2); nx(); S.box(0, y, 0, w, h, d, 'b', 0.55, 1);
      nx(0.8); S.box(0, y + h - 1.2, 0, w + 0.3, 0.5, d + 0.3, 'bt');
      nx(); for (const sx of [-1, 1]) for (const sz of [-1, 1]) S.box(sx * w / 2, y, sz * d / 2, 1.4, h + 1.5, 1.4);
      y += h; w *= r.range(0.7, 0.88); d *= r.range(0.75, 0.92);
    }
    nx(); S.prism(0, y, 0, 0.8, 0, r.range(10, 25), 4); nx(1); S.box(0, y + 4, 0, 1.6, 1.6, 1.6, '');
  } else if (kind === 1) { // finned monolith
    nx(); S.box(0, 6, 0, W * 0.8, H, D * 0.8, 'b', 0.5, 1);
    const n = 5; nx();
    for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * W * 0.9, h = H * r.range(0.75, 1.1); for (const s of [-1, 1]) S.box(x, 6, s * D * 0.45, 1.0, h, D * 0.2, 'b', 0.5, 1); }
    for (let i = 0; i < 4; i++) { const z = (i / 3 - 0.5) * D * 0.8; for (const s of [-1, 1]) S.box(s * W * 0.45, 6, z, W * 0.16, H * r.range(0.5, 1), 1.0, 'b', 0.5, 1); }
    nx(0.7); for (let y = 16; y < H; y += r.range(10, 22)) S.box(0, y, 0, W * 0.82, 0.6, D * 0.82, 'bt');
    nx(); S.box(0, H + 6, 0, W * 0.5, 5, D * 0.5); nx(1); S.box(0, H + 11, 0, 1, 8, 1);
  } else if (kind === 2) { // clustered prisms
    const n = r.int(4, 7);
    for (let i = 0; i < n; i++) { const a = i / n * TAU, q = i ? W * 0.35 : 0, w = i ? r.range(5, 9) : W * 0.55, h = i ? H * r.range(0.35, 0.9) : H * 1.1, x = Math.cos(a) * q, z = Math.sin(a) * q;
      nx(); S.box(x, 6, z, w, h, w, 'b', 0.45, 1); nx(0.9); S.box(x, 6 + h, z, w * 0.7, 0.8, w * 0.7); if (r() < 0.5) { nx(0.5); S.box(x, 6 + h * 0.2, z + w / 2, 0.5, h * 0.7, 0.3, 'bt'); } }
  } else { // hexagonal stack with a floating crown
    const R = W * 0.55; nx(); S.prism(0, 6, 0, R, R * 0.8, H * 0.6, 6, 0, true, 0.5, 1); nx(0.8); S.prism(0, 6 + H * 0.6, 0, R * 0.82, R * 0.82, 1, 6, 0, false);
    nx(); S.prism(0, 7 + H * 0.6, 0, R * 0.6, R * 0.55, H * 0.3, 6, 0.5, true, 0.6, 1);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; S.at(Math.sin(a) * R * 0.95, 6, Math.cos(a) * R * 0.95, a, s => { nx(); s.box(0, 0, 0, 1.2, H * 0.4, 3, 'b', 0.5, 1); }); }
    nx(0.3); S.prism(0, H + 4, 0, 0, R * 0.5, 6, 6, 0, false); nx(); S.prism(0, H + 10, 0, R * 0.5, 0, 12, 6);
  }
  // clutter on the podium
  for (let i = 0; i < 8; i++) { nx(r() < 0.2 ? 0.6 : 0); const s = r.range(1, 3); S.box(r.range(-0.6, 0.6) * W, 6, (r() < 0.5 ? -1 : 1) * D * r.range(0.52, 0.62), s, s * r.range(0.5, 1.5), s); }
  return S.build();
}

// Low blocks that carpet the ground between towers.
export function blocks(seed) {
  const r = rng(seed * 13 + 1), S = new Solid();
  for (let i = 0; i < 14; i++) { const w = r.range(4, 12), h = r.range(2, 14) * (r() < 0.2 ? 2 : 1), d = r.range(4, 12), x = Math.round(r.range(-25, 25) / 5) * 5, z = Math.round(r.range(-25, 25) / 5) * 5;
    S.set(1, 0, r()); S.box(x, 0, z, w, h, d, 'b', 0.4, 1); if (r() < 0.4) { S.set(1, 0.7, r()); S.box(x, h, z, w * 0.6, 0.3, d * 0.6); } }
  return S.build();
}

// The stepped pyramid of the Fission Authority. Base 200, height 150.
export function ziggurat(steps = 9, base = 200, H = 150) {
  const S = new Solid(), r = rng(4); let y = 0;
  const run = base * 0.84 / steps / 2;
  for (let i = 0; i < steps; i++) {
    const t = i / steps, w = base * (1 - t * 0.84), h = H / steps * (1.2 - t * 0.4), ins = h * 0.12;
    // battered wall, a recessed band of light, and an overhanging cornice
    S.set(1, 0, i * 0.1); S.prism(0, y, 0, w * 0.7071, (w - ins * 2) * 0.7071, h * 0.74, 4, Math.PI / 4, false, 0.4, 1);
    const w2 = w - ins * 2;
    S.set(1, 0.9, 0); S.box(0, y + h * 0.74, 0, w2 - 2, h * 0.14, w2 - 2, 'bt');
    S.set(1, 0, i * 0.1 + 0.05); S.box(0, y + h * 0.88, 0, w2 + 1.5, h * 0.12, w2 + 1.5, '');
    for (let k = 0; k < 4; k++) S.at(0, y, 0, k * Math.PI / 2, s => {
      const n = Math.max(2, Math.floor(w / 16)), sw = base * 0.09;
      for (let j = 0; j < n; j++) {
        const x = (j + 0.5) / n * (w - 12) - (w - 12) / 2; if (Math.abs(x) < sw * 0.5 + 6) continue;
        s.set(1, 0, r()); s.box(x, 0, w / 2 - ins * 0.3, 2.4, h * 0.76, ins * 2 + 1.5, 'b', 0.45, 1);
        if (r() < 0.45) { s.set(1, r.range(0.25, 0.6)); s.at(x + w / n / 2, h * 0.12, w / 2 - ins * 0.1, 0, q => q.box(0, 0, 0, r.range(1, 4), h * r.range(0.25, 0.5), 0.6, 'bt'), -Math.atan2(ins, h * 0.74)); }
      }
      // processional stair between balustrades
      s.set(1, 0.12, 0.5); const m = 8, L = run + ins;
      for (let j = 0; j < m; j++) { const dd = L * (1 - j / m); s.box(0, j * h / m, w2 / 2 + dd / 2 - 1, sw, h / m, dd + 2); }
      for (const q of [-1, 1]) { s.set(1, 0, 0.7); s.box(q * (sw / 2 + 1.5), 0, w / 2 + run * 0.3, 3, h * 0.7, run * 0.9, 'b', 0.5, 1); s.set(1, 0.8); s.box(q * (sw / 2 + 1.5), h * 0.7, w / 2 + run * 0.3, 3.2, 0.8, run * 0.9); }
    });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const c = w * 0.05 + 3; S.set(1, 0, 0.3); S.box(sx * (w / 2 - c * 0.3), y, sz * (w / 2 - c * 0.3), c, h * 1.15, c, 'b', 0.5, 1); S.set(1, 0.5); S.prism(sx * (w / 2 - c * 0.3), y + h * 1.15, sz * (w / 2 - c * 0.3), c * 0.6, 0, c * 1.3, 4, Math.PI / 4); }
    y += h;
  }
  const w = base * 0.13; S.set(1, 0, 0.9); S.box(0, y, 0, w, w * 0.7, w, 'b', 0.6, 1); S.set(1, 1.3); S.box(0, y + w * 0.12, 0, w * 1.02, w * 0.42, w * 0.4, 'bt'); S.box(0, y + w * 0.12, 0, w * 0.4, w * 0.42, w * 1.02, 'bt');
  S.set(1, 0, 0.2); S.box(0, y + w * 0.7, 0, w * 1.15, w * 0.12, w * 1.15, ''); S.set(1, 0.5); S.prism(0, y + w * 0.82, 0, w * 0.55, 0, w * 1.8, 4, Math.PI / 4);
  const g = S.build(); g.userData.top = y + w * 2.4; return g;
}

// A bank vault cube: framed faces around an inset core. Unit 10, centred.
export function vault(n = 10) {
  const S = new Solid(), h = n / 2, t = n * 0.12;
  S.set(0.8, 0.35, 0.2); S.box(0, -h * 0.86, 0, n * 0.86, n * 0.86, n * 0.86, '');
  S.set(1, 0, 0.6);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const o = h - t / 2; S.box(a * o, -h, b * o, t, n, t, ''); S.box(0, a * o - t / 2, b * o, n - 2 * t, t, t, ''); S.box(a * o, b * o - t / 2, 0, t, t, n - 2 * t, ''); }
  return S.build();
}

// Floating module: a core wrapped in offset plates. About 10 across, centred.
export function module_(seed) {
  const r = rng(seed * 7 + 3), S = new Solid(); S.set(1, 0, 0.1); S.box(0, -4, 0, 8, 8, 8, '');
  for (let i = 0; i < 6; i++) S.at(0, 0, 0, (i % 4) * Math.PI / 2, s => {
    const k = r.int(1, 3); for (let j = 0; j < k; j++) { const w = r.range(2, 6), h = r.range(2, 6), d = r.range(0.5, 2.5); s.set(1, r() < 0.25 ? 0.8 : 0, r()); s.box(r.range(-2, 2), r.range(-3.5, 3.5 - h), 4 + d / 2, w, h, d, ''); }
  }, i === 4 ? Math.PI / 2 : i === 5 ? -Math.PI / 2 : 0);
  return S.build();
}

// Art deco slab in the manner of the RCA Building, crowned with a sunburst. 24 wide, 130 tall.
export function deco() {
  const S = new Solid();
  const tiers = [[30, 0, 22, 16], [26, 22, 60, 13], [22, 60, 88, 11], [18, 88, 104, 9.5], [13, 104, 114, 8], [9, 114, 120, 6.5]];
  tiers.forEach(([w, y0, y1, d], i) => {
    S.set(1, 0, i * 0.13); S.box(0, y0, 0, w, y1 - y0, d, 'b', 0.6, 1);
    S.set(1, 0.9); S.box(0, y1 - 0.6, 0, w + 0.4, 0.6, d + 0.4, 'bt');
    // continuous piers
    const n = Math.floor(w / 2.6); S.set(1, 0.12, 0.5);
    for (let j = 0; j <= n; j++) { const x = (j / n - 0.5) * w; for (const s of [-1, 1]) S.box(x, y0, s * (d / 2 + 0.25), 0.7, y1 - y0 + (j % 2 ? 1.5 : 0.5), 0.7, 'b', 0.7, 1); }
    const m = Math.floor(d / 2.6); for (let j = 1; j < m; j++) { const z = (j / m - 0.5) * d; for (const s of [-1, 1]) S.box(s * (w / 2 + 0.25), y0, z, 0.7, y1 - y0 + 1, 0.7, 'b', 0.7, 1); }
    if (i < 3) for (const s of [-1, 1]) { S.set(1, 0, 0.7); S.box(s * (w / 2 + 2), y0, 0, 4, (y1 - y0) * 0.55, d * 0.7, 'b', 0.6, 1); S.set(1, 0.8); S.box(s * (w / 2 + 2), y0 + (y1 - y0) * 0.55, 0, 4.2, 0.5, d * 0.72); }
  });
  S.set(1, 0.2); S.prism(0, 120, 0, 5, 2.5, 8, 8); S.prism(0, 128, 0, 2.5, 0, 26, 8);
  S.set(1, 1.2);
  for (let k = 0; k < 2; k++) S.at(0, 124, 0, k * Math.PI / 2, s => { for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI, L = i % 2 ? 9 : 14; s.at(0, 0, 0, 0, q => q.prism(0, 3, 0, 0.5, 0, L, 4), 0, a - Math.PI / 2); } });
  for (let i = 0; i < 3; i++) { S.set(1, 0.8); S.prism(0, 121 + i * 3, 0, 6 - i * 1.3, 6 - i * 1.3, 0.5, 8, 0, false); }
  return S.build();
}

// Crystal spire cluster. About 12 wide, 80 tall.
export function spire(seed, n = 5, H = 80) {
  const r = rng(seed * 3 + 11), S = new Solid();
  for (let i = 0; i < n; i++) { const h = i ? H * r.range(0.25, 0.7) : H, w = (i ? r.range(1.5, 3.5) : 5) * H / 80, a = r() * TAU, tilt = i ? r.range(0.08, 0.3) : 0;
    S.at(Math.cos(a) * w * (i ? 1.5 : 0), 0, Math.sin(a) * w * (i ? 1.5 : 0), a, s => s.at(0, 0, 0, 0, q => { q.set(1, 0, r()); q.prism(0, -2, 0, w, w * 0.8, h * 0.75, 6, r(), false, 0.5, 1); q.set(1, 0.15, r()); q.prism(0, h * 0.75 - 2, 0, w * 0.8, 0, h * 0.25, 6, 0); }, tilt)); }
  return S.build();
}

// Precise interlocking frames of Swiss banking. 30 across.
export function bank(seed) {
  const r = rng(seed + 50), S = new Solid(); let y = 0; const n = r.int(3, 6);
  for (let i = 0; i < n; i++) {
    const w = r.range(14, 30) * (1 - i * 0.08), h = r.range(8, 18), t = 1.6;
    S.at(r.range(-3, 3), y, r.range(-3, 3), (i % 2) * Math.PI / 4 * (seed % 2), s => {
      s.set(1, 0, r()); s.box(0, 0, 0, w, t, w, ''); s.box(0, h - t, 0, w, t, w, '');
      for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(a * (w / 2 - t / 2), t, b * (w / 2 - t / 2), t, h - 2 * t, t, 'bt');
      s.set(0.9, 0.25, r()); const c = w * r.range(0.35, 0.6); s.box(0, t + (h - 2 * t) * 0.15, 0, c, (h - 2 * t) * 0.7, c, '');
      s.set(1, 0, r()); for (let j = 1; j < 6; j++) for (const b of [-1, 1]) s.box((j / 6 - 0.5) * w, t, b * (w / 2 - 0.3), 0.4, h - 2 * t, 0.4, 'bt');
    });
    y += h;
  }
  return S.build();
}

// An arch of Kuang's growth spanning x, 100 wide and 70 tall.
export function arch(seed, W = 100, H = 70) {
  const r = rng(seed), S = new Solid();
  const path = (k, o, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = Math.PI * t; return [-Math.cos(a) * W / 2 * k, Math.sin(a) ** 0.8 * H * k + o, 1.6 - Math.sin(a) * 0.9]; });
  S.set(1, 0, 0.1); S.sweep(path(1, 0), 4, 6);
  for (let i = 0; i < 4; i++) { const k = 1 + (i - 1.5) * 0.07, z = (i - 1.5) * 5 + r.range(-1, 1); S.at(0, 0, z, 0, s => { s.set(1, i % 2 ? 0.5 : 0.1, r()); s.sweep(path(k, 0, 32), 1.2, 1.2); }); }
  // ribs and hanging tendrils
  const P = path(1, 0, 20);
  for (let i = 2; i < 19; i += 2) { const [x, y] = P[i]; S.set(1, 0.5, r()); S.box(x, y - 2.5, 0, 0.8, 5, 14, ''); }
  for (let i = 3; i < 18; i += 2) { const [x, y] = P[i], L = r.range(5, 18); S.set(1, 0.3, r()); S.at(x, y - 2, r.range(-3, 3), 0, s => s.prism(0, 0, 0, 0.9, 0, L, 4), Math.PI); }
  for (const s of [-1, 1]) { S.set(1, 0, 0.4); S.prism(s * W / 2, -5, 0, 12, 6, 16, 6); S.set(1, 0.8); S.prism(s * W / 2, 11, 0, 6.3, 6.3, 1, 6, 0, false); }
  return S.build();
}

// Black monolith with a knife edge. 16 x 90 x 6.
export function monolith(seed) {
  const r = rng(seed + 90), S = new Solid(), w = r.range(14, 24), h = r.range(70, 120), d = r.range(10, 16);
  S.set(1, 0, r()); S.box(0, 0, 0, w, h * 0.7, d, 'b', 0.5, 1);
  S.set(1, 0, r()); S.prism(0, h * 0.7, 0, w * 0.7071, w * 0.7071 * 0.55, h * 0.3, 4, Math.PI / 4, false, 1, 1, d / w);
  S.set(1, 0, r()); S.prism(0, h, 0, w * 0.7071 * 0.55, 0, h * 0.25, 4, Math.PI / 4, false, 1, 1, d / w);
  S.set(1, 1); S.box(-w * 0.22, h * 0.08, 0, 0.4, h * 0.55, d + 0.2, 'bt'); S.box(w * 0.3, h * 0.3, 0, 0.25, h * 0.3, d + 0.2, 'bt');
  S.set(1, 0.7); S.box(0, h * 0.7 - 0.5, 0, w + 0.3, 0.5, d + 0.3, 'bt');
  // flanking blades
  for (const s of [-1, 1]) { const bh = h * r.range(0.3, 0.6); S.set(1, 0, r()); S.box(s * (w / 2 + 2.5), 0, 0, 3, bh, d * 1.2, 'b', 0.5, 1); S.prism(s * (w / 2 + 2.5), bh, 0, 2.12, 0, 10, 4, Math.PI / 4, false, 1, 1, d * 0.4); }
  for (let i = 0; i < 5; i++) { S.set(1, r() < 0.3 ? 0.6 : 0, r()); S.box(r.range(-0.4, 0.4) * w, r.range(0.05, 0.6) * h, 0, r.range(2, 5), r.range(0.6, 4), d + r.range(0.6, 2), ''); }
  return S.build();
}

// Jumbled academic halls. 40 across.
export function campus(seed) {
  const r = rng(seed + 200), S = new Solid();
  for (let i = 0; i < 9; i++) S.at(r.range(-18, 18), i > 5 ? r.range(10, 25) : 0, r.range(-18, 18), r.range(-0.5, 0.5) + (r() < 0.5 ? 1.57 : 0), s => {
    const w = r.range(8, 22), h = r.range(6, 22), d = r.range(6, 14), k = r(); s.set(1, 0, r());
    if (k < 0.4) { s.box(0, 0, 0, w, h, d, '', 0.5, 1); s.set(1, 0.1, r()); s.prism(0, h, 0, w * 0.72, 0, h * 0.5, 4, Math.PI / 4, false, 1, 1, d / w); }
    else if (k < 0.6) { s.prism(0, 0, 0, w * 0.4, w * 0.4, h, 10, 0, false, 0.5, 1); s.set(1, 0.1, r()); s.lathe(Array.from({ length: 7 }, (_, j) => [Math.cos(j / 6 * 1.5708) * w * 0.42, Math.sin(j / 6 * 1.5708) * w * 0.35]), 12, 0, h, 0); }
    else if (k < 0.8) { s.box(0, h * 0.6, 0, w, h * 0.4, d, ''); for (let j = 0; j < 6; j++) for (const q of [-1, 1]) s.box((j / 5 - 0.5) * w * 0.9, 0, q * d * 0.4, 1, h * 0.6, 1, 'bt'); s.set(1, 0.5); s.box(0, 0, 0, w * 0.5, h * 0.6, d * 0.4, 'bt'); }
    else { s.box(0, 0, 0, w * 0.4, h * 2, w * 0.4, 'b', 0.5, 1); s.set(1, 0.6); s.prism(0, h * 2, 0, w * 0.3, 0, h, 4, Math.PI / 4); }
  }, r.range(-0.06, 0.06), r.range(-0.06, 0.06));
  return S.build();
}

// Stacked, twisting resort terraces. 24 wide, 70 tall.
export function terrace(seed) {
  const r = rng(seed + 300), S = new Solid(), n = r.int(10, 16), tw = r.range(0.05, 0.16);
  for (let i = 0; i < n; i++) { const t = i / n, w = 22 * (1 - t * 0.55) * (1 + 0.12 * Math.sin(t * 9)); S.at(0, i * 5, 0, i * tw, s => { s.set(1, 0, r()); s.prism(0, 0, 0, w * 0.6, w * 0.6, 1.4, 8, 0, true, 1, 1, 0.7); s.set(0.7, 0.3, r()); s.prism(0, 1.4, 0, w * 0.48, w * 0.48, 3.6, 8, 0, false, 0.6, 0.8, 0.7); }); }
  S.set(1, 1); S.prism(0, n * 5, 0, 1, 0, 18, 6);
  return S.build();
}

// A ring made of segments, in the xy plane.
export function hoop(R = 50, w = 3, d = 4, n = 48, gaps = 0) {
  const S = new Solid();
  if (!gaps) { S.sweep(Array.from({ length: n + 1 }, (_, i) => [Math.cos(i / n * TAU) * R, Math.sin(i / n * TAU) * R]), w, d); return S.build(); }
  for (let g = 0; g < gaps; g++) { const m = Math.ceil(n / gaps); S.set(1, g % 2 ? 0.6 : 0, g / gaps); S.sweep(Array.from({ length: m + 1 }, (_, i) => { const a = (g + 0.08 + 0.84 * i / m) / gaps * TAU; return [Math.cos(a) * R, Math.sin(a) * R]; }), w, d); }
  return S.build();
}

export function sphere(n = 32) { return new Solid().ball(0, 0, 0, 1, n, n * 0.6 | 0).build(); }
export function cube(s = 1) { return new Solid().box(0, -s / 2, 0, s, s, s, '').build(); }
export function slab(w, h, d) { return new Solid().box(0, -h / 2, 0, w, h, d, '').build(); }
export function gem(r = 1, h = 1.6, n = 6) { const S = new Solid(); S.prism(0, 0, 0, r, 0, h, n); S.prism(0, -h, 0, 0, r, h, n, 0, false); return S.build(); }
export function needle(h = 40, r = 0.8) { const S = new Solid(); S.prism(0, 0, 0, r, r * 0.5, h * 0.6, 4, 0, false, 0.6, 1); S.set(1, 0.5); S.prism(0, h * 0.6, 0, r * 0.5, 0, h * 0.4, 4); return S.build(); }
export function poly(detail = 1) { return new Solid().geo(new THREE.IcosahedronGeometry(1, detail)).build(); }

// Branching glass growth for the exponential forest.
export function growth(seed) {
  const r = rng(seed + 400), S = new Solid();
  const br = (s, len, w, depth) => { s.set(1, depth === 0 ? 0.6 : 0.1, r()); s.prism(0, 0, 0, w, depth ? w * 0.6 : 0, len, 4, 0, false); if (depth) for (let i = 0; i < 2; i++) s.at(0, len * 0.92, 0, r() * TAU, q => q.at(0, 0, 0, 0, z => br(z, len * 0.68, w * 0.62, depth - 1), r.range(0.3, 0.6))); };
  br(S, 16, 1.3, 4); return S.build();
}

// Media card with a bevelled frame. 8 x 12.
export function card() {
  const S = new Solid(); S.set(1, 0, 0.3); S.box(0, -6, 0, 8, 12, 0.3, ''); S.set(1, 1);
  for (const s of [-1, 1]) { S.box(0, s * 6 - 0.15, 0, 8.3, 0.3, 0.5, ''); S.box(s * 4, -6, 0, 0.3, 12, 0.5, ''); }
  return S.build();
}

// Cheap distant skyline piece.
export function far_(seed) {
  const r = rng(seed + 500), S = new Solid();
  for (let i = 0; i < 5; i++) { const w = r.range(15, 40), h = r.range(40, 160); S.set(1, 0, r()); const x = r.range(-60, 60), z = r.range(-60, 60); S.box(x, 0, z, w, h, w, 'b', 0.4, 1); S.set(1, 1); S.box(x, h, z, w * 0.5, 3, w * 0.5); }
  return S.build();
}
// A bridge spanning x, 100 long, deck at y=0.
export function bridge(w = 100) {
  const S = new Solid(); S.set(1, 0, 0.2); S.box(0, -1.5, 0, w, 3, 6, ''); S.set(1, 1); S.box(0, -2, 0, w, 0.5, 1.5, '');
  S.set(1, 0.1, 0.5); S.sweep(Array.from({ length: 17 }, (_, i) => { const t = i / 16; return [(t - 0.5) * w, 1.5 + Math.sin(t * Math.PI) * 12]; }), 1.2, 1.5);
  for (let i = 1; i < 12; i++) { const t = i / 12; S.set(1, 0.4); S.box((t - 0.5) * w, 1.5, 0, 0.4, Math.sin(t * Math.PI) * 12, 0.4, 'bt'); }
  return S.build();
}
// A frame of thin struts: one cell of a lattice, 10 across, centred.
export function frame(n = 10, t = 0.3) {
  const S = new Solid(), o = n / 2 - t / 2;
  for (const a of [-1, 1]) for (const b of [-1, 1]) { S.box(a * o, -n / 2, b * o, t, n, t, ''); S.box(0, a * o - t / 2, b * o, n, t, t, ''); S.box(a * o, b * o - t / 2, 0, t, t, n, ''); }
  return S.build();
}
// A cluster of spheres on stalks, like a molecule. About 30 across, standing on y=0.
export function cluster(seed) {
  const r = rng(seed + 600), S = new Solid(), P = [[0, 14, 0, 9]];
  for (let i = 0; i < 9; i++) { const q = P[r.int(0, P.length - 1)], rad = r.range(3, 7), a = r() * TAU, e = r.range(-0.3, 1.1), d = q[3] + rad + r.range(0, 5);
    const p = [q[0] + Math.cos(a) * Math.cos(e) * d, Math.max(rad, q[1] + Math.sin(e) * d), q[2] + Math.sin(a) * Math.cos(e) * d, rad]; P.push(p);
    const A = new THREE.Vector3(q[0], q[1], q[2]), B = new THREE.Vector3(p[0], p[1], p[2]), dir = B.clone().sub(A), L = dir.length();
    const m = new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()), new THREE.Vector3(1, 1, 1));
    S.M = m; S.set(0.8, 0.6, r()); S.prism(0, 0, 0, 0.6, 0.6, L, 6, 0, false); S.M = null; }
  for (const p of P) { S.set(1, 0, r()); S.ball(p[0], p[1], p[2], p[3], p[3] > 6 ? 16 : 12, p[3] > 6 ? 10 : 8); }
  S.set(1, 0.2); S.prism(0, 0, 0, 8, 3, 8, 8, 0, false, 0.5, 1);
  return S.build();
}
// A stepped stack of server slabs. 30 wide.
export function stack(seed) {
  const r = rng(seed + 700), S = new Solid(); let y = 0, w = 30;
  for (let i = 0; i < 7; i++) { const h = r.range(4, 9); S.set(1, 0, r()); S.box(0, y, 0, w, h, w * 0.7, 'b', 0.5, 1); S.set(1, 0.9); S.box(0, y + h, 0, w * 0.94, 0.8, w * 0.66, 'bt'); y += h + 0.8; w *= r.range(0.78, 0.95); }
  S.set(1, 1); S.prism(0, y, 0, 1, 0, 14, 4);
  return S.build();
}
// A wall segment of maze, 40 long in z, 30 tall.
export function mazeWall(seed) {
  const r = rng(seed + 800), S = new Solid(); let z = -20;
  while (z < 20) { const l = Math.min(20 - z, r.pick([5, 10, 10, 15])), h = r.pick([10, 15, 20, 30, 40]); S.set(1, 0, r()); S.box(0, 0, z + l / 2, 5, h, l, 'b', 0.5, 1); if (r() < 0.4) { S.set(1, 0, r()); S.box(r.pick([-5, 5]), r.pick([5, 10, 15]), z + l / 2, 5, 5, 5, ''); } z += l; }
  return S.build();
}
// A ladder of ownership: rungs climbing between two rails, 80 tall.
export function ladder() {
  const S = new Solid(); S.set(1, 0.3);
  for (const s of [-1, 1]) S.box(s * 6, 0, 0, 1.2, 80, 1.2);
  for (let i = 0; i < 16; i++) { S.set(1, 0.8, i / 16); S.box(0, 3 + i * 5, 0, 12, 0.6, 0.6, ''); }
  return S.build();
}
// The Bell Europa sigil: a bell inside a double ring, 80 across, in xy.
export function bell() {
  const S = new Solid(), ring = (R, w, n = 64, a0 = 0, a1 = TAU) => S.sweep(Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [Math.cos(a) * R, Math.sin(a) * R]; }), w, w);
  S.set(1, 1); ring(40, 2.2); ring(35, 0.8);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; S.at(Math.cos(a) * 45, Math.sin(a) * 45, 0, 0, s => { s.set(1, 1); s.box(0, -1.6, 0, 3.2, 3.2, 2, ''); }, 0, a + Math.PI / 4); }
  const half = [[0, 24], [5, 23], [10, 19], [12.5, 12], [13.5, 2], [16, -8], [22, -14], [22, -17]];
  S.set(1, 1); S.sweep([...half.slice().reverse().map(([x, y]) => [-x, y]), ...half.slice(1), [-22, -17]], 2.6, 2.6);
  S.sweep(Array.from({ length: 13 }, (_, i) => { const a = Math.PI + i / 12 * Math.PI; return [Math.cos(a) * 5, -20 + Math.sin(a) * 5]; }), 2, 2);
  S.box(0, -8, 0, 30, 1.6, 1.6, ''); S.box(0, 24, 0, 2.4, 6, 2.4, '');
  return S.build();
}
// A monumental portal: two pylons and a lintel around an opening 60 wide and 60 tall.
export function portal() {
  const S = new Solid();
  for (const s of [-1, 1]) { S.set(1, 0, 0.2); S.box(s * 40, 0, 0, 20, 80, 20, 'b', 0.5, 1); S.box(s * 54, 0, 0, 10, 50, 14, 'b', 0.5, 1); S.set(1, 1); S.box(s * 29.8, 4, 0, 0.8, 60, 12, 'bt'); S.box(s * 40, 10, 10.1, 2, 60, 0.5, 'bt'); S.set(1, 0.3); S.prism(s * 40, 80, 0, 12, 0, 30, 4, Math.PI / 4); }
  S.set(1, 0, 0.6); S.box(0, 64, 0, 62, 12, 16, ''); S.set(1, 1); S.box(0, 63.4, 0, 60, 0.8, 12, ''); S.box(0, 69, 8.1, 50, 1.5, 0.5, '');
  return S.build();
}

// Physically based surfaces for the shapes the shared library has no material for: wet chitin,
// corrugated hose, worn iron, membrane and rough ground. Each kind is a tileable set of maps
// generated once: base colour, normal, and occlusion / roughness / metalness packed in r, g, b.
// Kinds with real relief pack their height into the normal map's blue channel, which the shared
// parallax renderer (relief/) reads through `material.userData.pom`.
import * as THREE from '../../../vendor/three.module.min.js';
import * as TX from './tex.js';

const sat = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const fr = v => v - Math.floor(v);
// Noise fields sit around 0.5 with a narrow spread.
const wide = v => sat((v - 0.5) * 2.6 + 0.5);

const TAU = Math.PI * 2;
const hash = (i, j, s = 0) => { let h = Math.imul(i + 374761, 668265263) ^ Math.imul(j + s * 7919, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Fields are only needed while a set bakes, so they stay out of the shared cache.
const field = (seed, N, oct, base) => TX.noiseField(N, seed, oct, base);

// Tileable cells: distance to the nearest and second nearest point, and the nearest cell's id.
function cells(N, P, seed) {
  const r = TX.rng(seed), pts = Float32Array.from({ length: P * P * 2 }, () => 0.15 + r() * 0.7), f1 = new Float32Array(N * N), f2 = new Float32Array(N * N), id = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N * P, y = j / N * P, cx = x | 0, cy = y | 0; let a = 9, b = 9, w = 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      const c = ((cy + v + P) % P) * P + ((cx + u + P) % P), dx = cx + u + pts[c * 2] - x, dy = cy + v + pts[c * 2 + 1] - y, d = dx * dx + dy * dy;
      if (d < a) { b = a; a = d; w = c; } else if (d < b) b = d;
    }
    f1[j * N + i] = Math.sqrt(a); f2[j * N + i] = Math.sqrt(b); id[j * N + i] = hash(w, seed);
  }
  return { f1, f2, id };
}
// Bilinear lookup in a wrapped field.
const look = (F, N, u, v) => {
  const x = fr(u) * N, y = fr(v) * N, i = x | 0, j = y | 0, i1 = (i + 1) % N, j1 = (j + 1) % N, s = x - i, t = y - j;
  return mix(mix(F[j * N + i], F[j * N + i1], s), mix(F[j1 * N + i], F[j1 * N + i1], s), t);
};
// A field smeared along u (or v), for brushed metal, grain and runs.
function smear(F, N, R, gain = 2, alongV = false) {
  const out = new Float32Array(N * N), at = (i, j) => (alongV ? ((i + N * 4) % N) * N + j : j * N + ((i + N * 4) % N));
  for (let j = 0; j < N; j++) {
    let acc = 0; for (let i = -R; i <= R; i++) acc += F[at(i, j)];
    for (let i = 0; i < N; i++) { out[at(i, j)] = 0.5 + (acc / (2 * R + 1) - 0.5) * gain; acc += F[at(i + R + 1, j)] - F[at(i - R, j)]; }
  }
  return out;
}

// Each recipe fills o = [r, g, b, height, occlusion, roughness, metalness]. Colour and roughness are
// multipliers around 0.5, so one set serves several tints and finishes. `relief` is the depth of the
// height field as a share of one tile.
const KINDS = {
  // Grown shell: overlapping scutes in staggered courses, each ribbed along its length, parted by
  // deep seams and crossed here and there by a cord.
  chitin: { depth: 5, relief: 0.022, finish: 'organic', make(N) {
    const a = field(41, N, 5, 4), b = field(42, N, 4, 16), c = field(43, N, 3, 3);
    return (u, v, k, o) => {
      const wu = u + (c[k] - 0.5) * 0.22, wv = v + (c[k] - 0.5) * 0.12 + Math.sin(u * TAU * 4) * 0.012;
      const cols = 4, rows = 3, cu = wu * cols, ci = Math.floor(cu), fu = cu - ci;
      const cv = wv * rows + hash(((ci % cols) + cols) % cols, 3), cj = Math.floor(cv), fv = cv - cj;
      const id = hash(((ci % cols) + cols) % cols, ((cj % rows) + rows) % rows, 5);
      const edge = Math.min(fu, 1 - fu) * 1.3, seam = ss(0, 0.09, edge);
      // each scute rises toward its lip and tucks under the next
      const lip = ss(0, 0.06, fv) * (0.35 + 0.65 * fv) * ss(1, 0.96, fv);
      const dome = Math.sin(fu * Math.PI);
      const ribs = 0.5 + 0.5 * Math.cos(fu * TAU * (3 + (id * 3 | 0)));
      const cord = Math.pow(Math.max(0, Math.sin((u * 2 + v + (c[k] - 0.5) * 1.2) * TAU)), 12) * ss(0.45, 0.6, a[k]);
      const n = wide(a[k]), f = wide(b[k]);
      const h = Math.max(seam * (0.25 + lip * 0.45 + dome * 0.2 + ribs * 0.12 * dome) + f * 0.05, cord * 0.95);
      const col = 0.5 + (n - 0.5) * 0.3 + (id - 0.5) * 0.14 + (ribs - 0.5) * 0.06 - (1 - seam) * 0.12;
      o[0] = col * (1 + (f - 0.5) * 0.12); o[1] = col; o[2] = col * (1 - (f - 0.5) * 0.08);
      o[3] = h; o[4] = 0.35 + 0.65 * ss(0.05, 0.7, h); o[5] = 0.5 + (h - 0.5) * 0.35 + (f - 0.5) * 0.3 - ss(0.55, 0.8, n) * 0.2; o[6] = 1;
    };
  } },
  // Corrugated rubber: eight ribs per tile along v.
  hose: { depth: 7, relief: 0.025, finish: 'plastic', make(N) {
    const a = field(45, N, 4, 4), b = field(46, N, 3, 32);
    return (u, v, k, o) => {
      const rib = Math.pow(0.5 + 0.5 * Math.sin(v * Math.PI * 16), 0.7), n = wide(a[k]), f = wide(b[k]);
      o[0] = o[1] = o[2] = 0.5 + (n - 0.5) * 0.25 + (rib - 0.5) * 0.12;
      o[3] = rib * 0.85 + f * 0.1; o[4] = 0.4 + 0.6 * rib; o[5] = 0.5 + (0.5 - rib) * 0.3 + (n - 0.5) * 0.25; o[6] = 1;
    };
  } },
  // Machined iron with brushed streaks, scratches and grime that dulls the metal.
  iron: { depth: 2.5, relief: 0, finish: 'metal', make(N) {
    const a = field(47, N, 5, 4), c = field(49, N, 3, 8), streak = smear(field(48, N, 3, 64), N, N >> 4);
    return (u, v, k, o) => {
      const brush = wide(streak[k]), n = wide(a[k]), grime = ss(0.55, 0.8, n * 0.7 + wide(c[k]) * 0.3);
      const scratch = ss(0.985, 1, 1 - Math.abs(look(c, N, u * 2 + v, v) - 0.5) * 4) * 0.5;
      o[0] = 0.5 + (brush - 0.5) * 0.1 - grime * 0.15; o[1] = 0.5 + (brush - 0.5) * 0.1 - grime * 0.18; o[2] = 0.5 + (brush - 0.5) * 0.1 - grime * 0.2;
      o[3] = brush * 0.3 + grime * 0.3 - scratch * 0.4; o[4] = 1 - grime * 0.25; o[5] = 0.5 + (brush - 0.5) * 0.2 + grime * 0.35 - scratch * 0.2; o[6] = 1 - grime * 0.8;
    };
  } },
  // Armour plating: staggered panels with bevelled seams, bolt heads and the odd slotted vent.
  plating: { depth: 6, relief: 0.015, finish: 'metal', make(N) {
    const a = field(71, N, 5, 4), streak = smear(field(72, N, 3, 64), N, N >> 4), c = field(73, N, 3, 8);
    return (u, v, k, o) => {
      const rows = 4, cv = v * rows, cj = Math.floor(cv), fv = cv - cj, cols = cj % 2 ? 2 : 3, cu = u * cols + cj * 0.37, ci = Math.floor(cu), fu = cu - ci;
      const id = hash(((ci % cols) + cols) % cols, cj, 9), W = 1 / cols, H = 1 / rows;
      const ex = Math.min(fu, 1 - fu) * W, ey = Math.min(fv, 1 - fv) * H, e = Math.min(ex, ey);
      const face = ss(0.002, 0.009, e);
      const bx = (fr(fu * W / 0.06 + 0.5) - 0.5) * 0.06, by = ey - 0.018, bolt = ex > 0.012 ? 1 - ss(0.003, 0.006, Math.hypot(bx, by)) : 0;
      const vent = id > 0.7 && fu > 0.25 && fu < 0.75 && fv > 0.3 && fv < 0.7 ? ss(0.3, 0.5, Math.abs(fr(fu * 14) - 0.5) * 2) : 0;
      const inset = id < 0.25 ? 1 - ss(0.002, 0.005, Math.abs(e - 0.04)) : 0;
      const brush = wide(streak[k]), n = wide(a[k]), grime = ss(0.5, 0.8, n * 0.7 + wide(c[k]) * 0.3) * 0.8 + (1 - ss(0, 0.03, e)) * 0.4;
      const h = face * (0.6 + id * 0.2) + bolt * 0.2 - vent * 0.5 - inset * 0.3 + brush * 0.03;
      const col = 0.5 + (id - 0.5) * 0.16 + (brush - 0.5) * 0.08 - grime * 0.15 - (1 - face) * 0.2 - vent * 0.25 + (1 - ss(0.008, 0.014, e)) * face * 0.12;
      o[0] = col; o[1] = col * (1 - grime * 0.06); o[2] = col * (1 - grime * 0.12);
      o[3] = h; o[4] = 0.3 + 0.7 * ss(0, 0.6, h); o[5] = 0.5 + (brush - 0.5) * 0.2 + grime * 0.3 + (id - 0.5) * 0.15; o[6] = 1 - sat(grime) * 0.7;
    };
  } },
  // Stretched skin of a pod: soft swellings crossed by veins.
  membrane: { depth: 3, relief: 0.008, finish: 'organic', make(N) {
    const a = field(51, N, 5, 4), b = field(52, N, 4, 12), c = cells(N, 6, 53), d = cells(N, 14, 54);
    const E1 = c.f1.map((x, i) => c.f2[i] - x), E2 = d.f1.map((x, i) => d.f2[i] - x);
    return (u, v, k, o) => {
      const wu = u + (a[k] - 0.5) * 0.5, wv = v + (b[k] - 0.5) * 0.3;
      const vein = Math.max(1 - ss(0, 0.09, look(E1, N, wu, wv)), 0.5 * (1 - ss(0, 0.07, look(E2, N, wu, wv))));
      const n = wide(a[k]), f = wide(b[k]);
      o[0] = 0.5 + (n - 0.5) * 0.3 - vein * 0.2; o[1] = 0.5 + (n - 0.5) * 0.3 - vein * 0.3; o[2] = 0.5 + (n - 0.5) * 0.3 - vein * 0.25;
      o[3] = n * 0.5 + f * 0.2 + vein * 0.3; o[4] = 1 - vein * 0.3; o[5] = 0.5 + (f - 0.5) * 0.4 + vein * 0.2; o[6] = 1;
    };
  } },
  // Pale skin with fine pores and mottling.
  flesh: { depth: 1.5, relief: 0, finish: 'organic', make(N) {
    const a = field(55, N, 4, 6), b = field(56, N, 3, 48);
    return (u, v, k, o) => {
      const n = wide(a[k]), f = wide(b[k]);
      o[0] = 0.5 + (n - 0.5) * 0.1; o[1] = 0.5 + (n - 0.5) * 0.25; o[2] = 0.5 + (n - 0.5) * 0.25;
      o[3] = f * 0.6 + n * 0.4; o[4] = 0.85 + 0.15 * f; o[5] = 0.5 + (f - 0.5) * 0.3 + (n - 0.5) * 0.3; o[6] = 1;
    };
  } },
  // Trodden, clotted soil with embedded stones and damp hollows.
  soil: { depth: 4, relief: 0.014, finish: 'ground', make(N) {
    const a = field(62, N, 5, 4), b = field(63, N, 4, 16), c = cells(N, 9, 64), d = cells(N, 26, 65), e = field(66, N, 4, 8);
    return (u, v, k, o) => {
      const wu = u + (a[k] - 0.5) * 0.5 + (e[k] - 0.5) * 0.3, wv = v + (e[k] - 0.5) * 0.4 + (b[k] - 0.5) * 0.1;
      const n = wide(a[k]), f = wide(b[k]), ridge = 1 - Math.abs(wide(e[k]) * 2 - 1);
      const clod = (1 - ss(0.05, 0.8, look(c.f1, N, wu, wv))) * ss(0.2, 0.7, n * 0.6 + ridge * 0.4), stone = d.id[k] > 0.85 ? 1 - ss(0.2, 0.45, d.f1[k]) : 0, grit = 1 - ss(0.1, 0.7, d.f1[k]);
      const h = clod * 0.3 + grit * 0.07 + stone * 0.2 + n * 0.35 + ridge * 0.2 + f * 0.12;
      const col = 0.5 + (n - 0.5) * 0.3 + (clod - 0.3) * 0.12 + (f - 0.5) * 0.12 + stone * (d.id[k] - 0.85) * 1.2;
      o[0] = col; o[1] = col * 0.97; o[2] = col * 0.94;
      o[3] = h; o[4] = 0.55 + 0.45 * sat(h * 1.5); o[5] = 0.5 + (h - 0.45) * 0.35 - ss(0.6, 0.85, 1 - n) * 0.2; o[6] = 1;
    };
  } },
  // Sludge: heavy runs drawn out along v, clotted lumps and glossy wet hollows.
  gunk: { depth: 3.5, relief: 0.04, finish: 'organic', make(N) {
    const a = field(81, N, 4, 4), runs = smear(field(82, N, 3, 8), N, N >> 3, 3, true), fine = smear(field(83, N, 2, 24), N, N >> 4, 2.4, true), c = cells(N, 7, 84);
    return (u, v, k, o) => {
      const wu = u + (a[k] - 0.5) * 0.3, run = ss(0.1, 0.9, wide(look(runs, N, wu, v))), f = wide(look(fine, N, wu, v)), n = wide(a[k]);
      const lump = (1 - ss(0, 0.6, look(c.f1, N, wu, v))) * ss(0.4, 0.75, n);
      const h = run * 0.55 + lump * 0.3 + n * 0.25 + f * 0.05;
      const col = 0.5 + (run - 0.5) * 0.22 + (n - 0.5) * 0.25 + lump * 0.08;
      o[0] = col * (1 + lump * 0.15); o[1] = col; o[2] = col * (0.94 - lump * 0.12);
      o[3] = h; o[4] = 0.5 + 0.5 * ss(0.1, 0.8, h); o[5] = 0.5 + (h - 0.5) * 0.4 + lump * 0.2; o[6] = 1;
    };
  } },
  // Asphalt: packed aggregate in binder, with a few tar-sealed cracks.
  asphalt: { depth: 2.5, relief: 0.006, finish: 'ground', make(N) {
    const a = field(91, N, 5, 4), b = field(92, N, 3, 48), c = cells(N, 36, 93), d = cells(N, 5, 94);
    const E = d.f1.map((x, i) => d.f2[i] - x);
    return (u, v, k, o) => {
      const stone = 1 - ss(0.2, 0.65, c.f1[k]), n = wide(a[k]), f = wide(b[k]);
      const crack = (1 - ss(0.01, 0.035, look(E, N, u + (a[k] - 0.5) * 0.4 + (b[k] - 0.5) * 0.03, v))) * ss(0.45, 0.6, n);
      const col = mix(0.5 + (n - 0.5) * 0.2 + (c.id[k] - 0.5) * 0.22 * stone + (f - 0.5) * 0.15, 0.3, crack);
      o[0] = o[1] = o[2] = col;
      o[3] = mix(stone * 0.55 + f * 0.15 + n * 0.3, 0.5, crack); o[4] = 0.6 + 0.4 * Math.max(stone, crack); o[5] = 0.5 + (n - 0.5) * 0.2 - stone * 0.1 - crack * 0.35; o[6] = 1;
    };
  } },
  // Furrowed bark running along v.
  bark: { depth: 6, relief: 0.04, finish: 'wood', make(N) {
    const a = field(95, N, 4, 4), r = smear(field(96, N, 3, 16), N, N >> 3, 2.8, true), f0 = smear(field(97, N, 3, 40), N, N >> 4, 2.4, true);
    return (u, v, k, o) => {
      const w = (a[k] - 0.5) * 0.6 + (r[k] - 0.5) * 0.5, q = Math.abs(Math.sin((u * 9 + w) * Math.PI)), q2 = Math.abs(Math.sin((u * 17 + w * 1.7 + 0.3) * Math.PI));
      const ridge = ss(0.1, 0.8, q * 0.75 + q2 * 0.25 + (wide(r[k]) - 0.5) * 0.5), f = wide(f0[k]), n = wide(a[k]);
      const col = 0.5 + (ridge - 0.6) * 0.3 + (f - 0.5) * 0.2 + (n - 0.5) * 0.2;
      o[0] = col; o[1] = col; o[2] = col * 0.97;
      o[3] = ridge * 0.75 + f * 0.25; o[4] = 0.4 + 0.6 * ridge; o[5] = 0.5 + (f - 0.5) * 0.2; o[6] = 1;
    };
  } },
  // One strap leaf across the tile: midrib along v, side veins and a paler edge.
  leaf: { depth: 2, relief: 0, finish: 'organic', make(N) {
    const a = field(101, N, 4, 6);
    return (u, v, k, o) => {
      const x = Math.abs(u - 0.5) * 2, rib = 1 - ss(0.02, 0.08, x), vein = 1 - ss(0.03, 0.12, Math.abs(fr(v * 14 - x * 2.5) - 0.5));
      const n = wide(a[k]), col = 0.5 + (n - 0.5) * 0.2 + rib * 0.18 + vein * 0.06 + ss(0.8, 1, x) * 0.1 - (1 - ss(0, 0.3, v)) * 0.12;
      o[0] = col * (1 + rib * 0.15); o[1] = col; o[2] = col * (1 - rib * 0.2);
      o[3] = rib * 0.6 + vein * 0.25 + n * 0.15; o[4] = 0.7 + 0.3 * ss(0, 0.4, v); o[5] = 0.5 + (n - 0.5) * 0.3 + rib * 0.2; o[6] = 1;
    };
  } },
  // Handmade paper: cloudy pulp crossed by long fibres.
  paper: { depth: 1.2, relief: 0, finish: 'fabric', make(N) {
    const a = field(111, N, 5, 4), b = field(112, N, 3, 32), f1 = smear(field(113, N, 2, 64), N, N >> 5, 3), f2 = smear(field(114, N, 2, 64), N, N >> 5, 3, true);
    return (u, v, k, o) => {
      const n = wide(a[k]), f = wide(b[k]), fib = Math.max(ss(0.7, 0.9, wide(f1[k])), ss(0.72, 0.92, wide(f2[k])));
      const col = 0.5 + (n - 0.5) * 0.12 + (f - 0.5) * 0.06 - fib * 0.06;
      o[0] = col; o[1] = col; o[2] = col * 0.98;
      o[3] = n * 0.5 + f * 0.3 + fib * 0.2; o[4] = 1; o[5] = 0.5 + (f - 0.5) * 0.2; o[6] = 1;
    };
  } },
  // Ripples on still liquid.
  ripple: { depth: 2, relief: 0, finish: null, make(N) {
    const a = field(57, N, 4, 6), b = field(58, N, 3, 16);
    return (u, v, k, o) => {
      const n = wide(a[k]), f = wide(b[k]);
      o[0] = o[1] = o[2] = 0.5 + (n - 0.5) * 0.4;
      o[3] = n * 0.7 + f * 0.3; o[4] = 1; o[5] = 0.5 + (f - 0.5) * 0.5; o[6] = 1;
    };
  } },
};

function data(arr, N, srgb) {
  const t = new THREE.DataTexture(arr, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}
const toSrgb = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const byte = v => Math.round(sat(v) * 255);

// Bake a tileable set from fn(u, v, k, o). Returns {map, nrm, orm}.
// With `height` the normal map's blue channel holds the height field, stretched over 0..1.
// Roughness in a generated set averages ROUGH, so a material can scale it up or down.
const ROUGH = 0.6;
export function bake(N, fn, depth = 3, height = false, spread = 0) {
  const A = new Uint8Array(N * N * 4), B = new Uint8Array(N * N * 4), C = new Uint8Array(N * N * 4), H = new Float32Array(N * N), o = [0.5, 0.5, 0.5, 0, 1, 0.5, 1];
  const lut = Uint8Array.from({ length: 1024 }, (_, i) => byte(toSrgb(i / 1023)));
  const enc = v => lut[Math.round(sat(v) * 1023)];
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, p = k * 4; fn(i / N, j / N, k, o);
    A[p] = enc(o[0]); A[p + 1] = enc(o[1]); A[p + 2] = enc(o[2]); A[p + 3] = 255;
    H[k] = o[3]; if (o[3] < lo) lo = o[3]; if (o[3] > hi) hi = o[3];
    C[p] = byte(o[4]); C[p + 1] = byte(spread ? ROUGH * (1 + (o[5] - 0.5) * spread) : o[5]); C[p + 2] = byte(o[6]); C[p + 3] = 255;
  }
  if (height) {
    // Clip the outermost percent so a few stray peaks do not flatten everything else.
    const bins = new Uint32Array(256), w = 255 / Math.max(1e-6, hi - lo); for (let k = 0; k < H.length; k++) bins[((H[k] - lo) * w) | 0]++;
    const at = q => { let acc = 0; for (let i = 0; i < 256; i++) { acc += bins[i]; if (acc >= q * H.length) return lo + i / w; } return hi; };
    const l2 = at(0.01), h2 = at(0.99); if (h2 > l2) { lo = l2; hi = h2; }
  }
  const s = depth * N / 256, span = 1 / Math.max(1e-6, hi - lo);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const p = (j * N + i) * 4;
    const dx = (H[j * N + ((i + 1) % N)] - H[j * N + ((i + N - 1) % N)]) * s, dy = (H[((j + 1) % N) * N + i] - H[((j + N - 1) % N) * N + i]) * s, l = Math.hypot(dx, dy, 1);
    B[p] = byte(0.5 - dx / l * 0.5); B[p + 1] = byte(0.5 - dy / l * 0.5); B[p + 2] = byte(height ? (H[j * N + i] - lo) * span : 0.5 + 0.5 / l); B[p + 3] = 255;
  }
  return { map: data(A, N, true), nrm: data(B, N, false), orm: data(C, N, false) };
}

export const PBR_KINDS = Object.keys(KINDS);
export const hasRelief = kind => KINDS[kind].relief > 0;
// Map size per tier. `fine` asks for twice the texels where the camera comes close. Phones on
// `medium` skip that, which saves baking time and three quarters of the memory.
let handheld = false;
const sizeFor = (detail, fine) => (detail < 1 ? 128 : fine && detail >= (handheld ? 3 : 2) ? 512 : 256);
export function maps(kind, detail = 2, fine = false) {
  const N = sizeFor(detail, fine), K = KINDS[kind];
  return TX.once(`pbr:${kind}:${N}`, () => bake(N, K.make(N), K.depth, K.relief > 0, K.spread ?? 1.4));
}
// The same maps repeating every `tile` metres. Clones share their pixels.
function tiled(kind, detail, tu, tv, fine) {
  const T = maps(kind, detail, fine);
  return TX.once(`pbr:${kind}:${sizeFor(detail, fine)}:${tu}:${tv}`, () => Object.fromEntries(Object.entries(T).map(([k, t]) => { const c = t.clone(); c.repeat.set(1 / tu, 1 / tv); return [k, c]; })));
}

// Name a plain material and say how the shared finish treats it (`false` leaves it alone).
export function named(m, name, finish) { m.name = name; if (finish !== undefined) m.userData.finish = finish; return m; }

// Mark a material for parallax occlusion mapping. Its normal map must carry height in blue.
export function relief(m, depth, o = {}) { if (depth > 0) m.userData.pom = { depth: +depth.toFixed(4), ...o }; return m; }

// ---------------------------------------------------------------- applying them
// Add GLSL to a standard material after the stock chunk of each stage, which all stay in place.
//   {key, uniforms, vpars, vnormal, vert, pars, surf, normal, emit, light, out, post, fog}
// `surf` may change diffuseColor, roughnessFactor and metalnessFactor; pbP, pbO and pbU are the
// object-space position and normal and the mesh UVs. `vnormal` runs before the normal is transformed.
export function extend(m, hook) {
  const u = { ...(hook.uniforms || {}) };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    const after = (src, c, code) => (code ? src.replace(`#include <${c}>`, () => `#include <${c}>\n${code}\n`) : src);
    let v = after(sh.vertexShader, 'common', `varying vec3 pbP; varying vec3 pbO; varying vec2 pbU;\n${hook.vpars || ''}`);
    v = after(v, 'beginnormal_vertex', hook.vnormal);
    v = after(v, 'begin_vertex', `pbP=position; pbO=objectNormal; pbU=uv;\n${hook.vert || ''}`);
    let f = after(sh.fragmentShader, 'common', `varying vec3 pbP; varying vec3 pbO; varying vec2 pbU;\n${hook.pars || ''}`);
    f = after(f, 'metalnessmap_fragment', hook.surf);
    if (hook.unpack) f = f.replace('#include <normal_fragment_maps>', () => THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.z = sqrt(max(1.0 - dot(mapN.xy, mapN.xy), 0.05));\nmapN.xy *= normalScale;') + `\n${hook.normal || ''}\n`);
    else f = after(f, 'normal_fragment_maps', hook.normal);
    f = after(f, 'emissivemap_fragment', hook.emit);
    f = after(f, 'aomap_fragment', hook.light);
    if (hook.out) f = f.replace('#include <opaque_fragment>', () => `${hook.out}\n#include <opaque_fragment>`);
    f = after(f, 'opaque_fragment', hook.post);
    if (hook.fog) f = f.replace('#include <fog_fragment>', () => hook.fog);
    sh.vertexShader = v; sh.fragmentShader = f;
  };
  // The key follows the source, so an edited shader never reuses an old program.
  let h = 5381; const src = Object.values(hook).filter(x => typeof x === 'string').join('');
  for (let i = 0; i < src.length; i++) h = (h * 33 + src.charCodeAt(i)) | 0;
  const key = `tr-pbr-${hook.key}-${(h >>> 0).toString(36)}`;
  m.customProgramCacheKey = () => key;
  return m;
}

// Whether the shared surface finish (relief/) scatters light itself. Set by stage().
let shared = false;
export const useRenderer = (R, q) => { handheld = !!q?.handheld; const X = R?.ext; shared = typeof X?.finish === 'function' && X.live?.sss !== undefined && !R.debug?.nofinish; };

// Light passing through thin stuff: sun and lamps behind the surface glow through it, tinted by
// its colour, and wrap a little past the terminator. Evaluated after the renderer's own lighting
// from the same lights. `pbSSS` may be scaled per pixel in `surf`, `normal` or `emit`.
// Used only where the shared surface finish offers no scattering of its own.
const SCATTER = `#if defined(MX_LIT) && !defined(MX_LITE) && !defined(MX_SSS)
{ float sk=pbSss.w*pbSSS;
  if(sk>0.){ vec3 wp=mxWorldPos, N=mxWorldN, Vw=normalize(cameraPosition-wp), acc=vec3(0.);
    if(MX_SUNC.r+MX_SUNC.g+MX_SUNC.b>0.){ vec3 L=MX_SUN.xyz; float nl=dot(N,L), vis=mxSunVis;
      #ifdef MX_SHADOW
      if(nl<-.05&&receiveShadow&&MX_SUN.w>.5) vis=mxSunShadow(wp+L*.05,-N);
      #endif
      acc+=MX_SUNC.rgb*vis*(.35*saturate(-nl)+.6*pow(saturate(dot(Vw,-normalize(L+N*.3))),4.)+.15*saturate(1.-abs(nl))); }
    int cell=MX_LIGHTS.x>.5?mxCell(wp):-1;
    if(cell>=0){ vec4 ids=vec4(0.);
      for(int j=0;j<MXN(8);j++){ if(j>=int(MX_LIGHTS.y)*4) break;
        if((j&3)==0) ids=mxCellFetch(cell+(j>>2));
        float fid=ids.x; ids=ids.yzwx; if(fid<.5) break;
        int li=int(fid)-1; vec4 A=mxLd(li,0); vec3 Lw=A.xyz-wp; float d2=dot(Lw,Lw); if(d2>A.w*A.w) continue;
        vec4 B=mxLd(li,1); if((int(B.w+.5)&4)!=0) continue;
        vec4 C=mxLd(li,2); vec3 L=Lw*inversesqrt(max(d2,1e-6));
        float att=mxAttenL(li,d2,A.w,.2); if(C.w>-1.5) att*=smoothstep(C.w,mxLd(li,3).x,dot(-L,C.xyz));
        float nl=dot(N,L);
        acc+=B.rgb*att*(.3*saturate(.4-nl*.6)+.6*pow(saturate(dot(Vw,-normalize(L+N*.3))),4.)); } }
    reflectedLight.directDiffuse+=acc*material.diffuseColor*pbSss.rgb*(sk*RECIPROCAL_PI); } }
#endif
`;
function scatterHook(hook, k, tint = 0xffffff, gain = 1) {
  const c = new THREE.Color(tint).multiplyScalar(gain);
  return { ...hook, key: (hook.key || 'plain') + '-sss', uniforms: { ...(hook.uniforms || {}), pbSss: { value: new THREE.Vector4(c.r, c.g, c.b, k) } },
    pars: `uniform vec4 pbSss; float pbSSS=1.;\n${hook.pars || ''}`, light: `${hook.light || ''}\n${SCATTER}` };
}
// Hand scattering to the shared finish when it is there. It takes at most 1, so strength asked
// for beyond that is added by our own pass.
function addScatter(m, k, tint, gain = 1, hook = {}, detail = 2) {
  const idle = () => (hook.key ? extend(m, { ...hook, pars: `float pbSSS=1.;\n${hook.pars || ''}` }) : m);
  if (shared) {
    const want = k * gain, take = Math.min(1, want);
    m.userData.finish = { ...m.userData.finish, sss: +take.toFixed(2) };
    return want - take > 0.25 && detail > 0 ? extend(m, scatterHook(hook, want - take, tint, 1)) : idle();
  }
  return detail > 0 ? extend(m, scatterHook(hook, k, tint, gain)) : idle();
}
// Give any standard material subsurface scattering. `gain` strengthens it for very thin sheets.
export function scatter(m, k, { kind = 'organic', thin, tint, gain = 1, hook = {}, detail = 2, ...more } = {}) {
  m.userData.finish = { kind, ...(m.userData.finish || {}), ...more, sss: k, ...(thin === undefined ? {} : { thin }) };
  return addScatter(m, k, tint, gain, hook, detail);
}

// Strap leaves (dress.py `leafspray`), lit through from behind.
export const foliage = (S, color = 0x3e5a30, gain = 1.2) => surface('leaf', { color, rough: 0.5, detail: S.tier, side: THREE.DoubleSide, finish: { sss: 0.8, thin: 1 }, through: 0xd8f080, gain, name: 'leaf' });

// A standard material carrying the maps of `kind`, read through UVs in metres. `color` and `rough`
// are the averages that result.
//   tile    metres covered by one repeat, or [u, v]
//   pom     relief depth in metres; defaults to the kind's own, scaled by the tile. 0 turns it off.
//           `cut: false` keeps silhouettes whole. Relief too shallow to show on the tier is dropped.
//   finish  overrides for the shared surface finish; `finish.sss` adds subsurface scattering,
//           tinted by `through` and scaled by `gain`
//   fine    bake at twice the resolution from `medium` up
//   hook    see extend()
export function surface(kind, { color = 0x808080, rough = 0.5, metal = 0, tile = 1, bump = 1, ao = 1, pom, cut = true, finish, through, gain = 1, detail = 2, fine = false, name = kind, hook = {}, ...rest } = {}) {
  const K = KINDS[kind], [tu, tv] = Array.isArray(tile) ? tile : [tile, tile], T = tiled(kind, detail, tu, tv, fine);
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(2), roughness: rough / ROUGH, metalness: metal, map: T.map, normalMap: T.nrm, roughnessMap: T.orm,
    normalScale: new THREE.Vector2(bump, bump), ...(ao > 0 ? { aoMap: T.orm, aoMapIntensity: ao } : {}), ...(metal > 0 ? { metalnessMap: T.orm } : {}), ...rest });
  m.name = 'pbr_' + name;
  m.userData.avg = new THREE.Color(color).toArray();
  if (K.relief > 0) {
    const d = rest.transparent ? 0 : pom ?? K.relief * Math.min(tu, tv), least = [Infinity, 0.008, 0.004, 0.002, 0.0015][Math.min(4, detail)];
    if (d >= least) relief(m, d, cut ? {} : { silhouette: false });
    // Without marching the packed blue channel still has to be read as height, not as z.
    else hook = { ...hook, key: (hook.key || 'plain') + '-z', unpack: true };
  }
  if (!rest.transparent) m.userData.finish = finish === false || !(K.finish || finish) ? false : { kind: K.finish || 'organic', ...finish };
  else if (finish) m.userData.finish = { kind: K.finish || 'organic', ...finish };
  const sss = finish?.sss || 0;
  if (sss > 0) return addScatter(m, sss, through, gain, hook, detail);
  return hook.key ? extend(m, hook) : m;
}

// Translucent output that keeps reflections at full strength: the body covers `pbCover` of what lies
// behind, while highlights and light from within are added on top. Mostly opaque films should write
// depth, or screen-space occlusion from whatever lies behind them shows through.
export const FILM = {
  params: { transparent: true, forceSinglePass: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor },
  pars: 'float pbCover=1.; float pbSpec=1.; float pbDiff=1.; float pbKeep=1.;\n',
  post: `{ vec3 sp=totalSpecular*pbSpec;
  float nv=saturate(dot(normal,normalize(vViewPosition))); float f=.04+.96*pow(1.-nv,5.);
  float a=pbCover+(1.-pbCover)*f*min(pbSpec,1.);
  gl_FragColor=vec4(min(totalDiffuse*pbCover*pbDiff+sp+totalEmissiveRadiance,vec3(100.))*pbKeep,a*pbKeep); }`,
  fog: `#if defined(MX_FOG_ON) && defined(MX_LITE)
{ vec4 fg=mxFogLite(vMxFogD); gl_FragColor.rgb=mix(gl_FragColor.rgb,fg.rgb*gl_FragColor.a,fg.a); }
#elif defined(MX_FOG_ON)
if(MX_FOG0.x>0.){ vec4 fg=mxFog(vMxFogW); gl_FragColor.rgb=mix(gl_FragColor.rgb,fg.rgb*gl_FragColor.a,fg.a); }
#endif`,
};

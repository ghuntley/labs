// The great face of Neptune over the door of his kingdom. Drawn facing +Z with its back at z = 0.
import { PI, TAU, H, arc, spline, lerp, fbm } from './geo.js';
import { col } from './kit.js';
import { lump, dome, smax, sstep, along, relief, lock } from './sculpt.js';
import { bulbWord, bulbs } from './bulbs.js';

export const MOUTH = { w: 2.5, h: 3.3 };   // half width and height of the doorway
export const EYE = [1.8, 6.7];
const SKIN = 'idol', HAIR = 'idol#6a6448', GILT = 'idol#a08a50';

const brow = along([[0.3, 6.95], [1.0, 7.4], [1.9, 7.85], [2.9, 7.95], [3.6, 7.5]]);
const lid = along([[0.85, 6.45], [1.6, 7.05], [2.75, 7.25]]);
const under = along([[0.9, 6.35], [1.7, 6.15], [2.7, 7.0]]);
const fold = along([[0.95, 5.3], [1.6, 4.7], [2.1, 4.0]]);
const frown = along([[0.22, 7.2], [0.32, 7.9], [0.28, 8.5]]);

// Half width of the head at height y.
const halfW = y => 4.4 * Math.sqrt(Math.max(0, 1 - ((y - 6.3) / 4.3) ** 2)) + (y < 6.3 ? (6.3 - y) * 0.25 : 0);
const lipY = x => MOUTH.h + 0.3 - 0.55 * (x / MOUTH.w) ** 2;

// The carved surface of the face.
export function faceZ(X, y) {
  const x = Math.abs(X);
  const w = Math.max(0.5, halfW(y)), q = Math.min(1, x / w);
  let z = 1.8 * Math.sqrt(1 - q * q) * sstep(10.8, 9.2, y) * (0.55 + 0.45 * sstep(3, 6, y));
  z += 0.4 * lump(x, y, 1.3, 8.6, 1.8, 1.1);                           // forehead
  z = smax(z, z + 0.7 * brow.ridge(x, y, t => 0.55 - 0.25 * t), 0.15); // heavy brow
  z -= 0.22 * frown.ridge(x, y, 0.15);
  z -= 0.05 * Math.max(0, Math.sin((y - 8.3 + 0.15 * Math.cos(x * 1.5)) * 14)) * lump(x, y, 0, 8.8, 2.2, 0.7); // furrows
  z -= 0.75 * lump(x, y, 1.8, 6.75, 1.4, 0.9, 0.3);                    // socket
  z += 0.25 * lid.ridge(x, y, 0.17) + 0.18 * under.ridge(x, y, 0.16);
  z += 0.6 * lump(x, y, 2.4, 5.5, 1.3, 0.95, 0.25);                    // cheekbone
  z -= 0.22 * fold.ridge(x, y, 0.22);
  // nose
  const t = sstep(7.2, 4.9, y), nw = lerp(0.34, 0.8, t), nh = lerp(0.4, 1.35, t) * sstep(4.45, 4.95, y) * sstep(7.6, 7.0, y);
  const nq = x / nw;
  let n = nq < 1 ? nh * Math.sqrt(1 - nq * nq) : 0;
  n = smax(n, 1.35 * dome(x, y, 0, 5.05, 0.66, 0.52, 0.6), 0.2);
  n = smax(n, 0.8 * dome(x, y, 0.72, 4.95, 0.48, 0.38, 0.6), 0.15);
  n -= 0.4 * lump(x, y, 0.4, 4.72, 0.22, 0.13);
  z += n;
  z += 0.3 * lump(x, y, 0, 4.0, 2.6, 0.7);                             // muzzle
  z += 0.02 * fbm(X * 1.3, y * 1.3, 3, 2);
  return Math.max(0, z);
}
const on = (x, y, o = 0) => [x, y, faceZ(x, y) + o];

export function idolFinish(D) {
  D.def('idol', 'plaster', { grime: 1.4, rough: 0.5, bump: 1.2, scale: 1.5 }, 0x8a8060);
}

export function neptune(D, g) {
  // the face itself
  g.m(SKIN);
  relief(g, -5.2, 2.6, 5.2, 10.8, g.n(110, 40), g.n(88, 32), faceZ, {
    reach: 0.4, contrast: 1.5,
    skip: (x, y, z) => z < 0.02 || (Math.abs(x) < MOUTH.w && y < lipY(x) - 0.1),
    tone: (x, y) => 0.9 + 0.25 * fbm(x * 0.9, y * 0.2, 8, 2),
  });
  // mass behind, so that the head has sides
  g.m('idol*0.6');
  g.ext([[-5, 0], [-MOUTH.w, 0], [-MOUTH.w, 3], [MOUTH.w, 3], [MOUTH.w, 0], [5, 0], [5, 6], ...arc(0, 6.3, 4.4, 0.1, PI - 0.1, 16), [-5, 6]], -1.5, 0.02, { caps: 'f' });

  // eyes
  const eyeMat = D.lampMat('eyes');
  for (const s of [-1, 1]) g.at(s * EYE[0], EYE[1], faceZ(EYE[0], EYE[1]) + 0.1, { rz: s * 0.34, ry: s * 0.22 }, () => {
    const E = (u, v) => { const c = Math.max(0, Math.sin(u * PI)); return [(u - 0.5) * 1.8, (v - 0.5) * 0.85 * c ** 0.75, 0.2 * c * Math.sin(v * PI)]; };
    g.use(col('eyes', 0x48ff58, 1.8), () => g.surf(14, 6, E, { out: [0, 0, 1], k: (i, j) => 0.25 + 1.1 * Math.sin(i / 6 * PI) * Math.sin(j / 14 * PI) ** 1.5 }));
    const rim = [...Array.from({ length: 12 }, (_, i) => E(i / 12, 1)), ...Array.from({ length: 12 }, (_, i) => E(1 - i / 12, 0))];
    g.use('idol*0.8', () => g.tube(rim, 0.09, { closed: true, seg: 6 }));
    g.halo(0, 0, 0.35, 2.0, 0x50ff60, 0.18);
  });

  g.both(() => {
    // brows in swept locks
    g.m(HAIR);
    for (let i = 0; i < 4; i++) {
      const o = i * 0.14;
      lock(g, spline([on(0.35 + o, 7.05 + o * 0.6, 0.05), on(1.1 + o, 7.6 + o * 0.5, 0.15), on(2.0 + o, 8.0 + o * 0.4, 0.18), on(3.0 + o, 8.05 + o * 0.3, 0.15), on(3.7 + o * 1.2, 7.8 + o * 1.2, 0.1), [4.4 + o, 8.0 + o * 2, 0.6]], g.n(4, 2)), 0.2, 0.06);
    }
    // moustache rolling out over the mouth and curling up
    for (let i = 0; i < 4; i++) {
      const o = i * 0.2, w = 0.12 * Math.sin(i * 2);
      lock(g, spline([[0.0, 4.5 - o * 1.2, 2.25 - i * 0.08], [0.8, 4.45 - o * 1.2 + w, 2.4 - i * 0.1], [1.6, 4.15 - o * 1.1, 2.25 - i * 0.1], [2.4, 3.75 - o * 0.8 + w, 1.95 - i * 0.05], [3.1 + o, 3.6 - o * 0.6, 1.7], [3.7 + o, 3.95 - o * 0.4, 1.5], [3.75 + o, 4.5 - o * 0.4, 1.4], [3.4 + o, 4.6 - o * 0.4, 1.4]], g.n(5, 2)), 0.24, 0.07, { swell: 0.45, flat: 1, twist: 14 });
    }
    // hair from the temples
    for (let i = 0; i < 5; i++) {
      const y = 9.3 - i * 0.75;
      lock(g, spline([on(2.7 + i * 0.15, y, 0.05), [3.8 + i * 0.1, y + 0.1, 1.0], [4.5 + i * 0.08, y - 0.5, 0.9], [4.6 + i * 0.12, y - 1.3, 0.8], [5.1 + i * 0.1, y - 1.8, 0.6], [5.4 + i * 0.1, y - 1.5, 0.5]], g.n(4, 2)), 0.36, 0.1, { swell: 0.3 });
    }
    // the beard: long waves falling either side of the doorway, each ending in a curl
    g.m('idol*0.5'); g.cb(3.8, 0, 0.3, 2.6, 4.8, 1.2, { skip: 'db' });
    g.m(HAIR);
    for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 5; i++) {
      const x = 2.85 + i * 0.52 + layer * 0.25, top = 4.6 - layer * 1.9 + 0.2 * Math.sin(i * 3), len = 2.3 + 0.3 * Math.sin(i * 1.7 + layer), z = 1.35 - i * 0.1 - layer * 0.05 + (layer ? 0.12 : 0);
      const pts = [];
      for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push([x + Math.sin(t * 7 + i) * 0.16, top - t * len, z + 0.12 * Math.sin(t * 5 + i * 2)]); }
      const e = pts[12]; for (let k = 1; k <= 8; k++) { const a = k / 8 * 5, rr = 0.24 * (1 - k / 11); pts.push([e[0] + 0.24 - Math.cos(a) * rr, Math.max(0.15, e[1] - Math.sin(a) * rr), e[2] + 0.05]); }
      lock(g, g.lo ? pts.filter((_, k) => k % 2 === 0) : pts, 0.3, 0.1, { swell: 0.25, flat: 0.85, twist: 8, seg: g.hi ? 9 : 6 });
    }
    // fins for ears
    g.m(GILT);
    g.at(4.4, 6.6, 0.5, { ry: 0.5 }, () => {
      const P = (u, v) => { const a = lerp(-0.9, 1.1, u), R = (1.9 + 0.5 * Math.sin(u * PI)) * v * (1 - 0.12 * Math.abs(Math.sin(u * PI * 5)) * v); return [Math.cos(a) * R, Math.sin(a) * R, 0.08 * Math.cos(u * PI * 10) * v]; };
      g.surf(g.n(30, 10), 4, P, { both: true, out: [0, 0, 1] });
      if (!g.min) for (let i = 0; i <= 5; i++) g.tube([0, 0.5, 1.05].map(v => P(i / 5, v)), [0.08, 0.06, 0.01], { seg: 5 });
    });
  });

  // the upper lip and a row of worn teeth
  g.m('idol#7a5a48');
  g.tube(Array.from({ length: 17 }, (_, i) => { const x = lerp(-2.7, 2.7, i / 16); return [x, lipY(x) + 0.12, 1.75 - 0.3 * (x / 2.7) ** 2]; }), t => 0.12 + 0.12 * Math.sin(t * PI), { seg: 8 });
  g.m('idol#a09878');
  for (let i = -5; i <= 5; i++) {
    if (!i) continue;
    const x = i * 0.42 - Math.sign(i) * 0.21, y = lipY(x) - 0.05 - 0.04 * Math.sin(i * 5), w = 0.19, z = 1.55 - 0.3 * (x / 2.7) ** 2;
    g.ext([[x - w, y + 0.5], [x + w, y + 0.5], [x + w * 0.9, y + 0.05], ...arc(x, y + 0.05, w * 0.9, 0, -PI, 6, 0.14)], z - 0.3, z, { bev: 0.05 });
  }
  g.m('idol*0.4'); g.box(-MOUTH.w, 3.0, -1.5, MOUTH.w, 4.0, 1.3, { skip: 'tb' });

  // crown of shells
  g.m(GILT);
  g.tube(arc(0, 0, 1, 0.15, PI - 0.15, 24).map(([a, b]) => [a * 3.95, 9.0 + b * 0.5, b * 1.85 + 0.1]), 0.22, { seg: 8, bump: g.hi ? (t, a) => 1 + 0.15 * Math.sin(t * 160 + a * 2) : undefined });
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.36, s = 1.6 - Math.abs(i) * 0.24;
    g.at(Math.sin(a) * 3.75, 9.1 + Math.cos(a) * 0.5, Math.cos(a) * 1.7 + 0.1, { ry: a * 0.9, rz: -a * 0.7, rx: -0.15 }, () => scallop(g, s));
  }
  // waves breaking at the foot of the beard
  g.m('idol#5c6450');
  g.both(() => {
    for (let i = 0; i < 3; i++) {
      const pts = []; for (let k = 0; k <= 16; k++) { const t = k / 16, a = t * TAU * 1.3, rr = 0.9 * (1 - t * 0.8) * (1 - i * 0.2); pts.push([5.7 + i * 0.8 + Math.cos(a + PI) * rr, 1.0 - i * 0.2 + Math.sin(a + PI) * rr, 0.9 - i * 0.2]); }
      lock(g, pts, 0.3 - i * 0.05, 0.08, { flat: 1.2 });
    }
  });
  return { eyeMat };
}

// An upright scallop shell hinged at the origin.
export function scallop(g, s) {
  const ribs = g.hi ? 9 : 5;
  const P = (u, v) => { const a = lerp(-1.15, 1.15, u), rib = Math.cos(u * ribs * TAU), R = s * v * (1 + 0.04 * rib); return [Math.sin(a) * R, Math.cos(a) * R, s * 0.28 * Math.sin(v * PI * 0.85) * Math.cos(a * 0.8) + rib * s * 0.035 * v]; };
  g.surf(ribs * (g.hi ? 4 : 2), g.n(6, 3), P, { both: true, out: [0, 0, 1], k: (i, j) => 0.7 + 0.3 * (i / 6) + 0.15 * Math.cos(j / (ribs * (g.hi ? 4 : 2)) * ribs * TAU) });
}

// The name in bulbs, arched over the head.
export function marquee(D, g, y = 4.2, R = 8.6, z = 1.2) {
  const pitch = 0.125, word = bulbWord("NEPTUNE'S KINGDOM", pitch, 1.3);
  const place = ([x, h]) => { const a = x / R, r = R + h; return [Math.sin(a) * r, y + Math.cos(a) * r]; };
  const span = word.width / 2 / R + 0.04;
  // backing band and its stays
  g.m('paint#1c2018');
  const band = (r0, r1) => [...arc(0, y, r1, H - span, H + span, 32), ...arc(0, y, r0, H + span, H - span, 32)];
  g.ext(band(R - 0.25, R + 1.0), z - 0.25, z - 0.05);
  g.m(GILT);
  for (const r of [R - 0.27, R + 1.02]) g.tube(arc(0, y, r, H - span, H + span, 32).map(([a, b]) => [a, b, z - 0.05]), 0.06, { seg: 6 });
  g.m('paint#1c2018');
  for (let i = -3; i <= 3; i++) { const a = i / 3 * span * 0.9; g.beam([Math.sin(a) * R, y + Math.cos(a) * R, z - 0.2], [Math.sin(a) * R * 0.9, y + Math.cos(a) * R - 1.5, -0.5], 0.1, 0.1, { bev: 0 }); }
  const pts = word.map(b => { const [x, yy] = place(b); return [...g.w(x, yy, z), b[2] / 17]; });
  for (let i = -4; i <= 4; i++) { const a = i / 4 * span * 0.9; g.halo(Math.sin(a) * (R + 0.4), y + Math.cos(a) * (R + 0.4), z + 0.3, 2.2, 0xffb050, 0.07); }
  return bulbs(D, pts, { r: 0.048, color: 0xffb860, k: 6 });
}

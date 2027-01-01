// The hero roadster, lofted from cross-sections. Faces +x, about 2.4 long.
import * as THREE from 'three';
import { Kit } from './geo.js';

export const PAINTS = ['#c8102e', '#1558c0', '#f0a010', '#0f9c84', '#eeeae2'];
const PI = Math.PI;

// Smooth interpolation through keyframes [[x, ...values]].
function curve(keys) {
  return (x) => {
    let i = 0;
    while (i < keys.length - 2 && x > keys[i + 1][0]) i++;
    const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(keys.length - 1, i + 2)];
    const t = Math.min(1, Math.max(0, (x - k1[0]) / (k2[0] - k1[0])));
    return k1.slice(1).map((_, j) => {
      const a = k0[j + 1], b = k1[j + 1], c = k2[j + 1], d = k3[j + 1];
      return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    });
  };
}
const AX = 0.74, WR = 0.215;
// x, half width, sill, shoulder, crown
const PROFILE = curve([
  [-1.2, 0.30, 0.30, 0.44, 0.47], [-1.16, 0.44, 0.24, 0.52, 0.56], [-1.05, 0.50, 0.19, 0.56, 0.60], [-0.75, 0.545, 0.16, 0.57, 0.60],
  [-0.45, 0.515, 0.15, 0.53, 0.565], [-0.1, 0.50, 0.145, 0.51, 0.55], [0.25, 0.505, 0.145, 0.51, 0.555], [0.55, 0.535, 0.15, 0.52, 0.53],
  [0.78, 0.54, 0.15, 0.50, 0.49], [1.0, 0.50, 0.15, 0.42, 0.41], [1.14, 0.42, 0.17, 0.34, 0.335], [1.21, 0.28, 0.21, 0.28, 0.285], [1.23, 0.12, 0.235, 0.255, 0.26],
]);
function section(x) {
  const [w, sill, sh, cr] = PROFILE(x);
  // wheel arch cut
  let arch = 0;
  for (const a of [-AX, AX]) { const d = Math.abs(x - a) / (WR + 0.03); if (d < 1) arch = Math.sqrt(1 - d * d); }
  const low = sill + Math.min(1, arch * 1.15) * (WR * 2 + 0.025 - sill);
  const lowY = Math.min(low, sh - 0.06);
  // cockpit recess
  const open = Math.max(0, Math.min(1, Math.min((x + 0.52) / 0.08, (0.3 - x) / 0.08)));
  const dip = open * 0.2;
  const top = (f) => { // f 0 centre .. 1 edge
    const base = cr + (sh - cr) * f * f;
    const fender = Math.exp(-(((f - 0.78) / 0.16) ** 2)) * 0.035 * Math.min(1, Math.abs(x) * 1.6);
    return base + fender;
  };
  const inner = w * (arch > 0 ? 0.62 : 0.86);
  const half = [
    [0, sill], [inner * 0.9, sill], [inner, sill + (lowY - sill) * 0.5 + 0.001], [inner + (w * 0.93 - inner) * 0.5, lowY],
    [w * 0.95, lowY + (sh - lowY) * 0.08], [w * 0.995, lowY + (sh - lowY) * 0.4], [w, lowY + (sh - lowY) * 0.68], [w * 0.975, sh - (sh - lowY) * 0.08],
    [w * 0.92, top(0.92)], [w * 0.84, top(0.84)], [w * 0.78, top(0.78) - dip * 0.15], [w * 0.72, top(0.72) - dip], [w * 0.5, top(0.5) - dip], [w * 0.25, top(0.25) - dip],
  ];
  const pts = [...half, [0, top(0) - dip]];
  for (let i = half.length - 1; i > 0; i--) pts.push([-half[i][0], half[i][1]]);
  return { x, pts, top, w };
}

function sheet(nu, nv, fn) {
  const P = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) P.push(...fn(i / nu, j / nv));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const both = (k, g, color) => {
  k.add(g, color);
  const f = g.clone(), ix = f.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
  f.computeVertexNormals(); k.add(f, color);
};

export function carGeos(paint = PAINTS[0]) {
  const chassis = new Kit(), wheels = new Kit(), body = new Kit(), trim = new Kit(), driver = new Kit();
  chassis.metal().box(2.0, 0.08, 0.62, 0, 0.13, 0, '#4a525c', 0.03);
  for (const x of [-AX, AX]) chassis.ccyl(0.035, 0.9, x, WR, 0, '#8a939e', 'z', 8);
  chassis.box(0.36, 0.18, 0.36, 0.62, 0.2, 0, '#9aa5b1', 0.04).box(0.5, 0.1, 0.5, -0.1, 0.2, 0, '#39424e', 0.03);

  for (const x of [-AX, AX]) for (const s of [-1, 1]) {
    wheels.push(x, WR, s * 0.44, s > 0 ? 0 : PI);
    // tyre with rounded shoulders (lathe around y, then turned to z)
    wheels.push(0, 0, 0, 0, PI / 2);
    wheels.surf(0.8, 0).lathe([[0.13, -0.085], [0.185, -0.09], [0.208, -0.07], [WR, -0.04], [WR, 0.04], [0.208, 0.07], [0.185, 0.09], [0.14, 0.088]], 0, 0, 0, '#1c1d21', 28);
    wheels.surf(0.25, 0.9).lathe([[0.145, 0.088], [0.14, 0.07], [0.13, 0.0], [0.0, 0.0]], 0, 0, 0, '#3a3e46', 24);
    wheels.torus(0.142, 0.012, 0, 0.085, 0, '#e6e9ee', 'y', 28);
    wheels.cyl(0.035, 0.04, 0.03, 0, 0.06, 0, '#e6e9ee', 12);
    for (let i = 0; i < 5; i++) for (const o of [-0.13, 0.13]) { wheels.push(0, 0.07, 0, (i / 5) * PI * 2 + o); wheels.cbox(0.12, 0.018, 0.018, 0.085, 0, 0, '#dfe3e8', 0, 0, 0.12); wheels.pop(); }
    wheels.surf(0.4, 0.3).cbox(0.05, 0.03, 0.09, -0.09, 0.03, 0.04, '#f0b020', 0, 0.5, 0);
    wheels.pop(); wheels.pop();
  }

  // body shell
  const N = 72, secs = [];
  for (let i = 0; i <= N; i++) { const u = i / N; secs.push(section(-1.2 + 2.43 * u)); }
  body.surf(0.32, 0.35).loft(secs, paint);

  // twin stripes hugging the deck
  trim.surf(0.3, 0.2);
  for (const s of [-1, 1]) for (const [x0, x1] of [[0.36, 1.17], [-1.15, -0.56]]) {
    const g = sheet(24, 1, (u, v) => { const x = x0 + (x1 - x0) * u, S = section(x), z = s * (0.045 + v * 0.075); return [x, S.top(Math.abs(z) / S.w) + 0.006, z]; });
    both(trim, g, '#f6f3ea');
  }
  // cockpit tub
  trim.surf(0.75, 0);
  both(trim, sheet(10, 6, (u, v) => { const x = -0.47 + u * 0.74, S = section(x), z = (v - 0.5) * 1.36 * S.w; return [x, S.top(Math.abs(z) / S.w) - 0.185, z]; }), '#2b2224');
  for (const s of [-1, 1]) {
    trim.surf(0.55, 0).box(0.3, 0.07, 0.25, -0.2, 0.37, s * 0.18, '#b9773f', 0.03);
    trim.cbox(0.09, 0.34, 0.25, -0.37, 0.56, s * 0.18, '#b9773f', 0, 0, 0.22, 0.04);
    trim.cbox(0.07, 0.1, 0.15, -0.415, 0.77, s * 0.18, '#a5683a', 0, 0, 0.22, 0.03);
    for (const o of [-1, 1]) trim.cbox(0.1, 0.26, 0.05, -0.34, 0.54, s * 0.18 + o * 0.125, '#8f5a30', 0, 0, 0.22, 0.02);
    // headrest fairing
    trim.surf(0.32, 0.35).ball(0.13, -0.66, 0.585, s * 0.18, paint, 2.1, 0.62, 0.95, 2);
  }
  trim.surf(0.6, 0.1).box(0.14, 0.16, 0.7, 0.2, 0.42, 0, '#26262b', 0.04);
  trim.box(0.4, 0.1, 0.08, -0.05, 0.38, 0, '#26262b', 0.02);
  trim.surf(0.5, 0.2).push(0.07, 0.6, 0.18, 0, 0, 0.45).torus(0.085, 0.014, 0, 0, 0, '#17171a', 'x', 18).cbox(0.015, 0.02, 0.16, 0, 0, 0, '#555').pop();
  // wraparound windscreen
  const ws = (u, v) => { const a = (u - 0.5) * 2, z = a * (0.43 - v * 0.07); const x = 0.36 - a * a * 0.2 - v * 0.2 + (1 - a * a) * 0.03; return [x, 0.53 + v * 0.2 - a * a * 0.03 * v, z]; };
  trim.surf(0.06, 0.9); both(trim, sheet(16, 4, ws), '#41627e');
  trim.surf(0.25, 0.9);
  const edge = (f, n = 12) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  trim.pipe(edge((u) => ws(u, 1)), 0.012, '#d8dce2');
  for (const u of [0, 1]) trim.pipe(edge((v) => ws(u, v), 4), 0.014, '#d8dce2');
  // lights and brightwork
  for (const s of [-1, 1]) {
    trim.surf(0.2, 0.5).ball(0.1, 1.06, 0.375, s * 0.33, '#15161a', 1.0, 0.42, 0.95, 1);
    trim.glow(2.4).ball(0.07, 1.1, 0.385, s * 0.335, '#fff1d6', 0.9, 0.36, 0.9, 1);
    trim.glow(2.0).cbox(0.04, 0.035, 0.26, -1.185, 0.455, s * 0.25, '#ff2030', 0, s * 0.25, 0);
    trim.surf(0.25, 0.9).ccyl(0.032, 0.1, -1.17, 0.25, s * 0.2, '#d0d4da', 'x', 12).ccyl(0.032, 0.1, -1.17, 0.25, s * 0.28, '#d0d4da', 'x', 12);
    trim.surf(0.32, 0.35).ball(0.05, 0.2, 0.6, s * 0.53, paint, 0.9, 0.65, 1.3, 1);
    trim.beam([0.2, 0.53, s * 0.47], [0.2, 0.59, s * 0.52], 0.02, '#222');
    trim.surf(0.5, 0.2).box(0.95, 0.035, 0.04, 0, 0.135, s * 0.485, '#1a1b1f', 0.01);
    trim.surf(0.3, 0.8).box(0.1, 0.015, 0.012, -0.12, 0.46, s * 0.503, '#ddd', 0);
  }
  trim.surf(0.5, 0.2).ball(0.2, 1.17, 0.215, 0, '#121316', 0.35, 0.22, 1.5, 1);
  trim.box(0.3, 0.02, 0.8, 1.02, 0.15, 0, '#17181c', 0.01);
  trim.box(0.12, 0.08, 0.7, -1.13, 0.2, 0, '#17181c', 0.02);
  trim.surf(0.32, 0.35).cbox(0.12, 0.025, 0.86, -1.12, 0.585, 0, paint, 0, 0, -0.25, 0.01); // ducktail
  trim.surf(0.5, 0).box(0.02, 0.07, 0.2, -1.205, 0.34, 0, '#f4f0e0', 0);

  // driver
  const suit = '#eeeeea', z = 0.18;
  driver.surf(0.7, 0);
  driver.ball(0.15, -0.25, 0.56, z, suit, 0.72, 1.15, 1.0, 2);
  driver.ball(0.1, -0.26, 0.69, z, suit, 0.8, 0.6, 1.55, 1);
  driver.surf(0.4, 0.3).torus(0.085, 0.022, -0.25, 0.745, z, '#9aa0aa', 'y', 16);
  driver.surf(0.5, 0.1).box(0.05, 0.09, 0.12, -0.15, 0.56, z, '#c9ccd2', 0.015);
  driver.glow(1.2).box(0.01, 0.02, 0.03, -0.123, 0.61, z - 0.025, '#40e0ff', 0).box(0.01, 0.02, 0.03, -0.123, 0.61, z + 0.025, '#ff5040', 0);
  driver.push(-0.245, 0.86, z, 0.25);
  driver.surf(0.25, 0.1).ball(0.135, 0, 0, 0, '#fbfbf8', 1.05, 1, 0.97, 3);
  driver.surf(0.08, 1.0).add(new THREE.SphereGeometry(0.128, 24, 16, -PI * 0.36 + PI, PI * 0.72, PI * 0.28, PI * 0.36), '#f0a83a', 0.022, 0.005, 0, 1.05, 1, 1);
  driver.surf(0.4, 0.2);
  for (const s of [-1, 1]) driver.ccyl(0.035, 0.03, 0, 0, s * 0.13, '#ff7a2e', 'z', 12);
  driver.pop();
  // left arm on the wheel, right arm lounging on the door
  const limb = (a, b, c) => {
    driver.surf(0.7, 0).pipe([a, b, c], 0.042, suit, 8);
    driver.ball(0.046, ...b, suit, 1, 1, 1, 1);
    driver.surf(0.5, 0).ball(0.045, ...c, '#d9dbe0', 1.15, 0.9, 1, 1);
  };
  limb([-0.25, 0.68, z - 0.14], [-0.1, 0.57, z - 0.15], [0.06, 0.62, z - 0.07]);
  limb([-0.25, 0.68, z + 0.14], [-0.2, 0.6, z + 0.31], [0.0, 0.585, z + 0.33]);
  driver.surf(0.6, 0).torus(0.044, 0.012, -0.25, 0.66, z + 0.165, '#ff7a2e', 'z', 10);

  return { chassis: chassis.build(), wheels: wheels.build(), body: body.build(), trim: trim.build(), driver: driver.build() };
}

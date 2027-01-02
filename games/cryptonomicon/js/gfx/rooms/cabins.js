// Vehicle interiors: airliners, transports, trains and the Underground.
import { M, F, P, G, PI, velvet, tube, grid, curtain, fine } from './kit.js';
import * as A from './pictures.js';

const nb = { bevel: 0 }, both = f => { f(-1); f(1); };

// Sweeps a profile [[x, y], ...] along z.
function sweep(b, prof, z0, z1, mat, o = {}) {
  const n = prof.length - 1;
  grid(b, mat, (u, v) => { const f = u * n, i = Math.min(n - 1, Math.floor(f)), t = f - i; return [prof[i][0] + (prof[i + 1][0] - prof[i][0]) * t, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * t, z0 + (z1 - z0) * v]; }, n, o.nv || 1, { su: 2, sv: z1 - z0, relief: 0, ...o });
}

export function airliner(S) {
  const b = S.b, first = S.v.kind === 'first', w = 3.2, z0 = -8, z1 = 8;
  const skin = F('lining', { alb: 0.42 }), trim = F('lining', { alb: 0.3, color: 0xd8d8dc }), gap = P(0x6a6a6c, 0.8);
  both(s => {
    const mir = pts => { const q = pts.map(([x, y]) => [x * s, y]); return s > 0 ? q : q.reverse(); };
    // overhead bins with a rounded door
    const prof = [[3.0, 1.82], [2.2, 1.82], [1.95, 1.86], [1.8, 1.96], [1.74, 2.1], [1.76, 2.26], [1.84, 2.4], [1.9, 2.75]];
    sweep(b, mir(prof), z0, z1, skin, { back: true, nv: 4 });
    for (const z of [z0, z1]) b.prism(skin, [...prof.map(([x, y]) => [x * s, y]), [s * 3.3, 2.9], [s * 3.3, 1.82]], 0.04, 0, 0, z);
    for (let z = z0 + 1.6; z < z1; z += 1.6) {
      tube(b, gap, prof.slice(1, 7).map(([x, y]) => [s * (x - 0.004), y - 0.004, z]), 0.004, { n: 8, m: 3 });
      if (fine()) b.box(trim, 0.03, 0.05, 0.22, s * 1.745, 2.0, z - 0.8, nb);
    }
    // passenger service strip and reading lights
    b.box(trim, 0.4, 0.02, z1 - z0, s * 2.5, 1.805, 0, nb);
    if (fine()) for (let z = -7; z < 6; z += first ? 2.2 : 1.25) for (let i = 0; i < 3; i++) b.cyl(i === 1 && (z * 7 | 0) % 2 ? G(0xfff0d0, 1.5) : gap, 0.025, 0.01, s * (2.38 + i * 0.12), 1.798, z, { n: 8 });
    // cove light
    b.box(G(0xfff0d8, 1.1), 0.05, 0.03, z1 - z0, s * 1.8, 2.42, 0, nb);
    // dado and sidewall joints
    b.box(trim, 0.06, 0.75, 20, s * (w - 0.03), 0, 0); b.box(gap, 0.07, 0.03, 20, s * (w - 0.035), 0.75, 0, nb);
    if (fine()) for (let z = -8.5 + 0.55; z < 9; z += 1.1) { if (S.rr() < 0.25) b.box(trim, 0.02, 0.2, 0.3, s * (w - 0.07), 1.17, z - 0.55, nb); }
  });
  // ceiling panels
  sweep(b, [[-1.3, 2.62], [-0.7, 2.74], [0, 2.78], [0.7, 2.74], [1.3, 2.62]], z0, z1, skin, { nv: 4 });
  if (fine()) for (let z = z0; z <= z1; z += 2) tube(b, gap, [[-1.3, 2.615, z], [-0.7, 2.735, z], [0, 2.775, z], [0.7, 2.735, z], [1.3, 2.615, z]], 0.005, { n: 8, m: 3 });
  // bulkheads
  for (const e of [-1, 1]) b.at(0, 0, e * 9.3, e < 0 ? 0 : PI, () => {
    const wall = first ? M.walnut : F('lining', { alb: 0.3, color: 0xc8ccd8 });
    both(s => { b.box(wall, 2.4, 3, 0.12, s * 2.0, 0, 0); if (e < 0) A.screenbox(b, 's_net', 0.8, 0.6, s * 2.0, 1.6, 0.1, 0, { k: 0.6 }); });
    b.box(wall, 1.6, 1.0, 0.12, 0, 2.05, 0);
    A.screenbox(b, 'g_exit', 0.5, 0, 0, 2.2, 0.1, 0, { d: 0.03 });
    const c = velvet(first ? 0x6a4a40 : 0x3a4460, 0.1);
    both(s => curtain(b, c, 0.8, 2.03, s * 0.4, 0.02, 0, { tie: s > 0 ? 0.5 : 0, side: s, amp: 0.04, two: true }));
  });
}


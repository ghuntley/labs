// Vehicle interiors: airliners, transports, trains and the Underground.
import { M, F, P, G, PI, H, velvet, cloth, hide, tube as hose, grid, curtain, fine, soft, ring, ball, lathe, cylz, brass, iron, black, seg } from './kit.js';
import * as A from './pictures.js';
import { pic, lay } from './art.js';
import * as Fu from './furniture.js';
import * as Mc from './machines.js';
import { rib } from './hull.js';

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
      hose(b, gap, prof.slice(1, 7).map(([x, y]) => [s * (x - 0.004), y - 0.004, z]), 0.004, { n: 8, m: 3 });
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
  if (fine()) for (let z = z0; z <= z1; z += 2) hose(b, gap, [[-1.3, 2.615, z], [-0.7, 2.735, z], [0, 2.775, z], [0.7, 2.735, z], [1.3, 2.615, z]], 0.005, { n: 8, m: 3 });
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


// Military transport: frames, stringers, webbing seats and freight.
export function transport(S) {
  const b = S.b, r = S.rr, w = 2.3, y0 = 1.2, rise = 1.6, fire = S.v.kind === 'fire';
  const al = Fu.enamel(0x8a9068, 0.16), at = (a, i = 0.05) => [Math.cos(a) * (w - i), y0 + Math.sin(a) * (rise - i)];
  for (let z = -9; z <= 9; z += 1.2) rib(b, al, z, w, y0, rise, 0.09, 0.05);
  for (let i = 1; i < 10; i++) { const [x, y] = at(i / 10 * PI, 0.03); b.rod(al, [x, y, -10], [x, y, 10], 0.02, { n: 4 }); }
  for (let j = 0; j < (fine() ? 5 : 2); j++) { const [x, y] = at(1.9 + j * 0.04, 0.13); b.rod(P(j === 2 ? 0x6a1a14 : 0x151515, 0.6), [x, y, -10], [x, y, 10], 0.015, { n: 4 }); }
  { const [x, y] = at(1.2, 0.2); Mc.pipe(b, M.steel, [x, y, -10], [x, y, 10], 0.09, 2.4); }
  const canvas = cloth(0x7a7450, 0.14), web = cloth(0x9a8a60, 0.16), pack = cloth(0x5a5a40, 0.1);
  both(s => {
    b.box(canvas, 0.5, 0.04, 14, s * 1.95, 0.5, 0, nb);
    b.rod(M.steel, [s * 1.7, 0.52, -7], [s * 1.7, 0.52, 7], 0.025, { n: 8 }); b.rod(M.steel, [s * 2.2, 0.52, -7], [s * 2.2, 0.52, 7], 0.025, { n: 8 });
    b.rod(M.steel, [s * 2.22, 0.9, -7], [s * 2.22, 0.9, 7], 0.02);
    for (let z = -7; z <= 7.01; z += 1.4) { b.rod(M.steel, [s * 1.72, 0, z], [s * 1.72, 0.52, z], 0.02); b.rod(M.steel, [s * 1.72, 0.05, z], [s * 2.2, 0.5, z], 0.015); }
    for (let z = -6.65; z < 7; z += 0.7) {
      b.box(canvas, 0.03, 0.36, 0.55, s * 2.2, 0.54, z, nb);
      if (fine()) { b.box(web, 0.45, 0.01, 0.05, s * 1.95, 0.54, z + 0.1, { ry: r.range(-0.4, 0.4), bevel: 0 }); b.box(M.steel, 0.05, 0.015, 0.06, s * 1.9, 0.545, z + 0.1, nb); }
      const q = r();
      if (q < 0.25) soft(b, pack, 0.4, 0.4, 0.45, s * 1.95, 0.02, z, { r: 0.1, n: 2, ry: r() });
      else if (q < 0.4) { lathe(b, Fu.enamel(0x5a6040, 0.1), [[0.17, 0], [0.15, 0.04], [0.14, 0.1], [0.08, 0.16], [0, 0.17]], s * 1.95, 0.54, z, { n: 12 }); }
      else if (q < 0.5) cylz(b, pack, 0.16, 0.7, s * 1.95, 0.16, z, { n: 10 });
    }
    // static line
    b.rod(M.steel, [s * 0.6, 2.55, -9], [s * 0.6, 2.55, 9], 0.008, { n: 4 });
  });
  // freight under netting
  for (const [x, z, sz] of [[0.9, -8.6, 1.1], [1.0, -7.6, 0.8], [-1.0, 8.6, 1.0]]) {
    Mc.crate(b, sz, sz * 0.8, sz * 0.8, x, 0, z, r.range(-0.1, 0.1)); Mc.crate(b, sz * 0.7, sz * 0.5, sz * 0.6, x, sz * 0.8, z, 0.2, { mat: Fu.enamel(0x5a6040, 0.1), edge: iron(), label: false });
    S.solid(x, z, sz, sz * 0.8, 0, true);
    if (fine()) for (const d of [-0.3, 0.3]) b.rod(web, [x + d, sz * 1.3, z], [x + d * 2, 0, z + 0.7], 0.012, { n: 3 });
  }
  // bulkhead to the flight deck
  b.at(0, 0, -9.75, 0, () => {
    b.box(al, 1.0, 2.1, 0.08, 0, 0, 0.05); b.box(black(), 0.8, 1.95, 0.02, 0, 0.05, 0.1, nb);
    curtain(b, pack, 0.5, 1.9, -0.18, 0.08, 0.16, { amp: 0.04, tie: 0.4, side: -1 });
    both(s => { b.box(al, 0.7, 0.6, 0.15, s * 1.2, 1.2, 0.08); pic(b, 'm_radio', 0.6, 0.45, s * 1.2, 1.28, 0.16, { mode: 'led' }); });
    ball(b, G(0xff3020, 3), 0.05, 0.7, 2.0, 0.12, { n: 8 }); ball(b, G(0x30ff60, fire ? 0.3 : 2), 0.05, 0.85, 2.0, 0.12, { n: 8 });
  });
  for (const l of S.lamps) Mc.bulbCage(b, l.x, 2.72, l.z, l.color, 1.2);
  if (fine()) for (let z = -6; z <= 6; z += 1.5) both(s => ring(b, M.steel, 0.04, 0.008, s * 1.2, 0.01, z, { flat: true, n: 8, m: 3 }));
}

// Underground carriage of the thirties.
export function tube(S) {
  const b = S.b, r = S.rr, w = 2.3, y0 = 1.2, rise = 1.6;
  const moq = F('plaid', { alb: 0.12, desat: 0.35, grime: 0.03, scale: 0.5 }), wood = M.walnut, cream = F('hull', { color: 0xe0d0a8, alb: 0.3, metal: 0, grime: 0.03 });
  both(s => {
    for (let z = -7; z <= 7; z += 3.5) {
      const x = s * 1.95;
      b.box(wood, 0.55, 0.36, 2.6, x, 0, z, { k: 0.8 });
      for (let i = 0; i < 4; i++) { const zz = z - 0.96 + i * 0.64; soft(b, moq, 0.55, 0.14, 0.62, x - s * 0.03, 0.36, zz, { r: 0.05, n: 3, puff: 0.015 }); soft(b, moq, 0.14, 0.62, 0.62, s * 2.18, 0.48, zz, { r: 0.05, n: 3, rz: -s * 0.12 }); }
      both(e => { b.box(wood, 0.6, 0.75, 0.06, x, 0, z + e * 1.33); b.box(wood, 0.5, 0.9, 0.04, s * 2.05, 0.75, z + e * 1.33, nb); if (fine()) b.box(P(0x8a9090, 0.1, 0.6), 0.36, 0.6, 0.05, s * 2.05, 0.95, z + e * 1.33, nb); });
      if (r() < 0.5) b.at(x, 0.525, z + r.range(-0.8, 0.8), r() * 3, () => lay(b, 'news', 0.3, 0.4));
    }
    // grab rail and straps
    b.rod(brass(), [s * 1.25, 2.2, -8.5], [s * 1.25, 2.2, 8.5], 0.02, { n: 8 });
    for (let z = -8.4; z <= 8.5; z += 1.75) { b.rod(brass(), [s * 1.25, 2.2, z], [s * 1.25, 2.6, z], 0.015); if (Math.round((z + 8.4) / 1.75) % 2 === 0) b.rod(brass(), [s * 1.6, 0, z], [s * 1.25, 2.2, z], 0.02, { n: 8 }); }
    if (fine()) for (let z = -8; z <= 8; z += 0.9) { b.rod(hide(0x5a3a28, 0.08), [s * 1.25, 2.2, z], [s * 1.25, 2.02, z], 0.01, { n: 4 }); ring(b, P(0x2a1a14, 0.4), 0.05, 0.012, s * 1.25, 1.97, z, { n: 10, m: 4 }); }
    // advertisements in the cove
    const ads = ['p_quiet', 'p_mask', 'p_ship', 'p_dance', 'atlantic', 'europe'];
    for (let z = -8.5, i = 0; z < 9; z += 1.0, i++) {
      const a = 0.62, x = Math.cos(a) * (w - 0.04), y = y0 + Math.sin(a) * (rise - 0.04);
      b.push(s * x, y, z, -s * H, 0.75); pic(b, ads[(i + (s > 0 ? 3 : 0)) % ads.length], 0.8, 0.5, 0, -0.25, 0.02, { sub: [0, 0.2, 1, 0.7], k: 0.8 }); b.pop();
    }
    b.box(wood, 0.05, 0.06, 20, s * 2.27, 1.05, 0, nb); b.box(wood, 0.06, 0.06, 20, s * 2.12, 1.78, 0, nb);
  });
  for (let z = -9; z <= 9; z += 2) rib(b, cream, z, w, y0, rise, 0.04, 0.08, 1.2);
  for (const e of [-1, 1]) b.at(0, 0, e * 9.75, e < 0 ? 0 : PI, () => {
    b.box(Fu.enamel(0x8a2a24, 0.12), 4.6, 1.3, 0.06, 0, 0, 0.03);
    b.box(wood, 1.0, 2.2, 0.1, 0, 0, 0.06); b.box(P(0x101418, 0.1, 0.6), 0.6, 0.8, 0.02, 0, 1.2, 0.115, nb); b.box(brass(), 0.04, 0.2, 0.05, 0.38, 1.0, 0.13, nb);
    both(s => { A.framed(b, s > 0 ? 'europe' : 'p_dance', s * 1.4, 1.6, 0.07, 0, 0.8, { style: 'wood' }); });
  });
  for (const l of S.lamps) { b.cyl(brass(), 0.12, 0.08, 0, 2.7, l.z, { n: 12 }); ball(b, G(0xffe0b0, 2), 0.16, 0, 2.62, l.z, { sy: 0.7, n: seg(14, 8) }); }
}

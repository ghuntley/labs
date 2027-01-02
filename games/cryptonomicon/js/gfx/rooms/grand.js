// Architecture and furnishing of lobbies, halls, airports, churches and castles.
import { M, F, P, G, PI, H, velvet, cloth, hide, paint, lathe, ball, ring, cylz, tube, soft, grid, frame, archPts, archivolt, curtain, brass, iron, chrome, black, fine, seg } from './kit.js';
import { walls, spans } from './fitout.js';
import { column, pilaster, coffers, entablature, arcade, archHead, niche, archPic, portal, lift, lattice, hangingLamp, balustrade } from './arch.js';
import { put, on, piece, plant } from './set.js';
import { pic, disc } from './art.js';
import * as A from './pictures.js';
import * as Fu from './furniture.js';

const nb = { bevel: 0 }, both = f => { f(-1); f(1); };
const plaster = (c = 0xfff0dc, a = 0.42) => paint(c, a);
const sign = (b, n, w, x, y, z, ry = 0, o = {}) => A.screenbox(b, n, w, 0, x, y, z, ry, { mode: 'lit', k: 1, d: 0.04, ...o });

// ------------------------------------------------------------------ lobby
export function lobby(S) {
  const b = S.b, h = S.ceil, tokyo = S.place === 'tokyo', lifts = S.place === 'elevator';
  const trim = plaster(0xfff0dc, 0.44), wood = tokyo ? M.ebony : M.walnut;
  coffers(S, tokyo ? M.ebony : trim, 2.5, 0.3, { line: tokyo ? null : M.gilt, skip: x => Math.abs(Math.abs(x) - 5) < 0.5 });
  entablature(S, trim, 0.7, { dentils: !tokyo, line: tokyo ? wood : M.gilt });
  both(s => {
    for (const z of [-3, 4]) column(S, M.marble, s * 5, z, h, 0.45, { drop: 2.2, cap: tokyo ? M.marble : M.gilt, base: M.darkmarble, leaves: !tokyo });
    arcade(S, trim, s * 5, [-9.55, -3, 4, 9.55], h - 2.2, 1.5, h, { line: tokyo ? wood : M.gilt, r: 0.55 });
  });
  walls(S, (b, W) => {
    if (W.k === 'n') {
      if (lifts) { for (const x of [-6, -2, 2, 6]) lift(b, x); A.wallclock(b, 0, 4.4, 0.02, 0, 0.5); for (const x of [-4, 4]) A.framed(b, S.deal(S.taste.art), x, 4.4, 0.02, 0, 1.8, { style: 'gilt' }); return; }
      // back of the reception desk
      b.box(wood, 13, 3.2, 0.3, 0, 0, 0.15);
      for (let i = -2; i <= 2; i++) { if (!i) continue; pic(b, Math.abs(i) === 1 ? 'keyrack' : 'mail', 2.2, 1.1, i * 2.6, 1.4, 0.31); frame(b, wood, 2.2, 1.1, 0.08, 0.08, i * 2.6, 1.95, 0.3); }
      b.box(wood, 13.3, 0.2, 0.45, 0, 3.2, 0.22);
      sign(b, 'g_recep', 2.2, 0, 2.3, 0.36, 0, { mat: wood });
      for (const x of [-4.5, 4.5]) { A.wallclock(b, x, 4.6, 0.02, 0, 0.45); pilaster(b, trim, x * 1.6, 0, h - 0.7, 0.7); }
      for (const x of [-2.6, 2.6]) pilaster(b, trim, x, 3.4, h - 4.1, 0.5);
      niche(b, tokyo ? M.ebony : F('damask', { color: 0xc8a880, alb: 0.22, grime: 0 }), tokyo ? wood : M.gilt, 0, 3.45, 4.2, 2.8, 'round', { rise: 0.9 });
    } else if (W.k === 's') {
      portal(b, 0, 2.8, 3.4, { pediment: !tokyo, sur: trim });
      for (const x of [-5.5, 5.5]) { lift(b, x); }
    } else {
      for (const o of W.holes) {
        archHead(b, S.shellOf.wall, o, 'round', trim);
        if (!tokyo) both(s => curtain(b, velvet(0x7a5a40, 0.14), 0.8, o.h + 0.9, o.x + s * (o.w / 2 + 0.35), 0.3, 0.25, { tie: 0.35, side: s, amp: 0.06, folds: 5 }));
      }
      for (const [a, c] of spans(W.len, W.holes)) if (c - a > 3) { const m = (a + c) / 2; A.framed(b, S.deal(S.taste.art), m, 3.4, 0.02, 0, 2, { style: tokyo ? 'thin' : 'gilt' }); }
    }
  });
  if (lifts) A.rug(S, 'ushak', 0, -4, H, 4, 5.4);
  both(s => {
    plant(S, s * 8.8, -8, 1.9); plant(S, s * 3.2, 8.2, 1.7); plant(S, s * 9.2, 3, 1.6);
    A.rug(S, s > 0 ? 'tekke' : 'ushak', s * 7.6, 0.5, 0, 3.2, 4.2);
    if (!lifts) on(S, 'r_vase', s * 5.6, 1.115, -7, 0, 1.3);
    put(S, 'r_console', s * 9.6, -3, -s * H, 1.1) && on(S, 'r_brassvase', s * 9.6, 1.04, -3, 0, 0.9);
  });
  if (!lifts) piece(S, 3.6, -4.6, 0.3, [1.1, 1.9, 0.6], luggage);
}
function luggage(b) {
  b.box(velvet(0x7a3a34, 0.1), 1.1, 0.06, 0.6, 0, 0.2, 0);
  both(s => { b.cyl(brass(), 0.02, 1.5, s * 0.52, 0.2, 0, { n: 6 }); both(t => ball(b, black(), 0.07, s * 0.45, 0.1, t * 0.22, { n: 8 })); });
  tube(b, brass(), [[-0.52, 1.7, 0], [0, 1.95, 0], [0.52, 1.7, 0]], 0.02, { n: 8 });
  soft(b, hide(0x6a4a30, 0.1), 0.7, 0.25, 0.45, -0.1, 0.26, 0, { r: 0.04 }); soft(b, hide(0x3a4a5a, 0.1), 0.55, 0.22, 0.4, -0.12, 0.51, 0, { r: 0.04, ry: 0.2 }); soft(b, hide(0x2a2a2a, 0.06), 0.25, 0.6, 0.42, 0.38, 0.26, 0, { r: 0.04 });
}

// ------------------------------------------------------------------ palace
export function palace(S) {
  const b = S.b, h = S.ceil, tile = F('iznik', { alb: 0.2, grime: 0, scale: 1.6 }), trim = plaster(0xfff0d8, 0.44), zs = [-10.5, -3.5, 3.5, 10.5];
  const wood = F('veneer', { alb: 0.08, grime: 0, rough: 1.2 });
  coffers(S, trim, 2.75, 0.4, { line: M.gilt, t: 0.4, skip: x => Math.abs(Math.abs(x) - 8.5) < 0.6 });
  entablature(S, trim, 0.9, { line: M.gilt, dentils: true });
  both(s => {
    for (const z of zs) column(S, M.marble, s * 8.5, z, h, 0.5, { drop: 3.6, cap: M.gilt, base: M.darkmarble, volutes: false });
    both(e => b.box(trim, 0.6, 3.6, 3.2, s * 8.5, h - 3.6, e * 12.5));
    arcade(S, trim, s * 8.5, zs, h - 3.6, 2.7, h, { kind: 'ogee', line: M.gilt, r: 0.6, d: 0.6, t: 0.22, key: false });
    for (const z of [-7, 0, 7]) hangingLamp(b, s * 8.5, 4.2, z, h - 0.9, 1.5);
  });
  walls(S, (b, W) => {
    for (const o of W.holes) {
      archHead(b, S.shellOf.wall, o, 'ogee', M.gilt);
      lattice(b, wood, o.w, 1.6, o.x, o.y, -0.1, 0.26);
      both(s => curtain(b, velvet(0x6a3a40, 0.12), 1.0, o.h + 1.2, o.x + s * (o.w / 2 + 0.5), 0.3, 0.3, { tie: 0.4, side: s, amp: 0.08, folds: 6 }));
    }
    if (W.k === 'n') {
      niche(b, tile, M.gilt, 0, 0.5, 5, 7, 'ogee', { t: 0.3, rise: 3 });
      niche(b, M.darkmarble, M.gilt, 0, 1.2, 3, 5, 'ogee', { t: 0.12, rise: 2, z: 0.05 });
      for (const x of [-5, 5, -8.6, 8.6]) { const w = Math.abs(x) > 6 ? 2 : 2.6; niche(b, Math.abs(x) > 6 ? wood : tile, M.marble, x, 1.6, w, 5.4, 'ogee', { t: 0.2 }); if (Math.abs(x) > 6) lattice(b, M.gilt, w - 0.3, 3.4, x, 1.8, 0.1, 0.3); }
      for (const x of [-5, 5]) A.hanging(b, 'lily', x, 3.6, 0.06, 0, 1.9, { rod: M.gilt });
    }
    if (W.k === 's') { portal(b, 0, 3.2, 4.4, { sur: M.marble, line: M.gilt, mat: wood }); niche(b, tile, M.gilt, 0, 4.9, 3.2, 2.8, 'ogee', { rise: 2.2 }); for (const x of [-5.5, 5.5]) { niche(b, tile, M.marble, x, 1.6, 3, 5.4, 'ogee', { t: 0.2 }); A.hanging(b, 'prayer', x, 3.6, 0.06, 0, 2.2, { rod: M.gilt }); } }
  });
  // dais and throne
  b.box(M.marble, 6.6, 0.25, 3.6, 0, 0, -12); b.box(M.gilt, 6.04, 0.05, 3.04, 0, 0.44, -12, nb);
  A.rug(S, 'prayer', 0, -12, H, 2.6, 3.5, { y: 0.512, fringe: false });
  b.at(0, 0.5, -12.3, 0, () => throne(b));
  both(s => {
    piece(S, s * 3.9, -12.5, 0, [0.6, 2.2, 0.6], b => { lathe(b, brass(), [[0.3, 0], [0.3, 0.08], [0.08, 0.3], [0.05, 1.6], [0.1, 1.7]], 0, 0, 0, { n: 12 }); hangingLamp(b, 0, 2.1, 0, 2.6, 0.9); });
    for (const z of [-7, 0, 7]) plant(S, s * 10.2, z + 2.4, 2);
    on(S, 'r_brassvase', s * 2.5, 0.5, -11, 0, 1.6);
  });
  on(S, 'r_tea', 0, 0.8, -1, H, 1.2);
}
function throne(b) {
  const v = velvet(0x7a2a30, 0.1);
  b.box(M.gilt, 1.1, 0.45, 0.9, 0, 0, 0); soft(b, v, 0.9, 0.16, 0.8, 0, 0.45, 0.03);
  const pts = [[-0.55, 0], [0.55, 0], ...archPts(1.1, 0.8, 12, 'ogee').reverse().map(([x, y]) => [x, y + 1.2])];
  b.prism(M.gilt, pts, 0.14, 0, 0.4, -0.42);
  b.prism(v, pts.map(([x, y]) => [x * 0.78, y * 0.85 + 0.15]), 0.06, 0, 0.4, -0.33);
  both(s => { b.box(M.gilt, 0.14, 0.35, 0.85, s * 0.52, 0.45, 0); ball(b, M.gilt, 0.1, s * 0.52, 0.85, 0.4); });
  ball(b, M.gilt, 0.09, 0, 2.48, -0.42);
}

// ------------------------------------------------------------------ ballroom
export function ballroom(S) {
  const b = S.b, h = S.ceil, old = S.era === 40, trim = plaster(0xfff0dc, 0.42), zs = [-10.5, -3.5, 3.5, 10.5];
  coffers(S, trim, 2.75, 0.35, { line: M.gilt });
  entablature(S, trim, 0.8, { line: M.gilt, dentils: true });
  both(s => {
    for (const z of zs) column(S, M.marble, s * 8.5, z, h, 0.5, { drop: 0.8, cap: M.gilt, leaves: true });
    b.box(trim, 1.3, 0.8, 28, s * 8.5, h - 0.8, 0); b.box(M.gilt, 1.34, 0.08, 28, s * 8.5, h - 0.8, 0, nb);
  });
  walls(S, (b, W) => {
    if (W.k === 'n') { // proscenium
      const v = velvet(0x7a3a36, 0.1);
      both(s => { b.box(trim, 1.2, 7.6, 1.2, s * 7, 0, 0.6); b.box(M.gilt, 1.3, 0.3, 1.3, s * 7, 6.6, 0.62); curtain(b, v, 2.6, 6, s * 5.2, 0.8, 0.9, { tie: 0.6, tieAt: 0.3, side: s, amp: 0.12, folds: 10, two: true }); });
      b.box(trim, 15.2, 1.4, 1.2, 0, 6.9, 0.6); b.box(M.gilt, 15.3, 0.15, 1.3, 0, 6.9, 0.62);
      for (let i = -2; i <= 2; i++) curtain(b, v, 2.6, 0.9, i * 2.56, 6.0, 1.05, { scallop: 0.4, amp: 0.06, folds: 10 });
      if (old) for (let i = -5; i <= 5; i++) b.prism(cloth([0x8a3a34, 0xe0d8c8, 0x3a4a70][(i + 6) % 3], 0.25), [[-0.3, 0], [0.3, 0], [0, -0.6]], 0.01, i * 1.1, 6.85, 1.3);
    } else if (W.k === 's') { portal(b, -3, 2.8, 3.6, { pediment: true, sur: trim }); A.framed(b, old ? 'delphi' : 'tropic', -3, 6.2, 0.02, 0, 3, { style: 'gilt' }); }
    else for (const o of W.holes) { archHead(b, S.shellOf.wall, o, 'round', M.gilt); }
  });
  // band on the stage
  b.at(0, 0.8, -12, 0, () => {
    piano(b, -3, 0.2);
    for (let i = 0; i < 4; i++) { const x = 0.5 + i * 1.2; b.box(old ? paint(0xe0d0b0, 0.4) : M.ebony, 0.7, 0.7, 0.05, x, 0, 1.0); b.cyl(iron(), 0.012, 1.1, x, 0, 0.6, { n: 5 }); b.box(black(), 0.45, 0.3, 0.02, x, 1.05, 0.6, { rx: -0.4 }); }
    cylz(b, paint(0xe8e0d0, 0.4), 0.35, 0.4, 2.5, 0.36, -0.6, { n: 18 }); b.cyl(brass(), 0.25, 0.01, 3.2, 1.1, -0.6, { n: 14 }); b.cyl(chrome(), 0.01, 1.1, 3.2, 0, -0.6, { n: 5 });
    b.cyl(chrome(), 0.012, 1.5, 0, 0, 1.3, { n: 6 }); ball(b, chrome(), 0.05, 0, 1.55, 1.3, { sy: 1.4 });
  });
  // inlaid dance floor
  const ringM = M.ebony;
  for (const r of [3.6]) { grid(b, ringM, (u, v) => { const a = u * PI * 2, rr = r + v * 0.12; return [Math.cos(a) * rr, 0.006, Math.sin(a) * rr + 1]; }, 48, 1, { su: 20, sv: 0.2, relief: 0 }); }
  both(s => { plant(S, s * 9.8, -12.8, 2); plant(S, s * 10, 13, 1.8); });
}
function piano(b, x, z) {
  b.at(x, 0, z, 0.5, () => {
    const m = P(0x0c0c0c, 0.15);
    b.prism(m, [[-0.75, -0.8], [0.75, -0.8], [0.75, -0.3], [0.3, 0.4], [0.1, 1.1], [-0.4, 1.3], [-0.75, 1.0]], 0.3, 0, 0.85, 0, { rx: -H });
    for (const [a, c] of [[-0.6, 0.65], [0.6, 0.65], [-0.3, -1.0]]) b.cyl(m, 0.06, 0.7, a, 0, c, { n: 8 });
    b.box(P(0xd8d4c8, 0.3), 1.3, 0.03, 0.16, 0, 0.74, 0.88, nb); b.box(m, 0.8, 0.5, 0.35, 0, 0, 1.4);
  });
}

// ------------------------------------------------------------------ airport
export function airport(S) {
  const b = S.b, h = S.ceil, p = S.place, kin = p === 'kinakuta', naia = p === 'naia';
  const clad = kin ? M.marble : naia ? F('limestone', { alb: 0.32, grime: 0.03 }) : F('brushed', { color: 0xd8dce0, alb: 0.4, metal: 0.5, rough: 1.2, grime: 0 });
  const beam = kin ? M.gilt : F('lining', { alb: 0.4, color: 0xe8ecf0 }), dark = F('brushed', { color: 0x808890, alb: 0.12, metal: 0.6, grime: 0 });
  for (let z = -12; z <= 12; z += 6) {
    // truss
    if (kin) { b.box(beam, 26, 0.4, 0.5, 0, h - 0.5, z); }
    else {
      b.box(beam, 26, 0.16, 0.3, 0, h - 1.2, z); b.box(beam, 26, 0.16, 0.3, 0, h - 0.3, z);
      if (fine()) for (let x = -12; x < 12; x += 1.5) b.rod(beam, [x, h - 1.05, z], [x + 0.75, h - 0.28, z], 0.04, { n: 5 }), b.rod(beam, [x + 0.75, h - 0.28, z], [x + 1.5, h - 1.05, z], 0.04, { n: 5 });
    }
    both(s => {
      const x = s * 8; S.post(x, z, 0.5);
      if (kin) { column(S, clad, x, z, h, 0.42, { drop: 0.5, cap: M.gilt, solid: false, flutes: 12, volutes: false }); return; }
      b.cyl(clad, 0.42, h - 1.2, x, 0, z, { n: seg(24, 12) }); b.cyl(dark, 0.46, 0.5, x, 0, z, { n: seg(24, 12) });
      if (fine()) for (const y of [2.5, 4.5]) b.cyl(dark, 0.425, 0.03, x, y, z, { n: 24, open: true });
      b.cyl(beam, 0.42, 0.5, x, h - 1.7, z, { r2: 0.7, n: 16 });
    });
  }
  // hanging wayfinding
  const g1 = S.v.customs ? 'g_customs' : naia ? 'g_immig' : 'g_gates';
  A.screenbox(b, g1, 4.4, 0, 0, 4.6, -9, 0, { hang: 2.9, two: true, d: 0.2 });
  A.screenbox(b, naia && !S.v.customs ? 'g_ocw' : 'g_exit', 3.6, 0, -5, 4.6, 9, 0, { hang: 3, two: true, d: 0.2 });
  A.screenbox(b, 'flights', 3.2, 1.6, 5, 4.6, -3, 0, { hang: 2.6, two: true, d: 0.25 });
  walls(S, (b, W) => {
    if (W.k === 'n') { // curtain wall mullions
      for (const o of W.holes) { for (let i = 1; i < 4; i++) b.box(dark, 0.08, o.h, 0.16, o.x - o.w / 2 + i * o.w / 4, o.y, -0.1, nb); for (let j = 1; j < 4; j++) b.box(dark, o.w, 0.08, 0.14, o.x, o.y + j * o.h / 4, -0.1, nb); }
      return;
    }
    b.box(dark, W.len, 0.15, 0.04, 0, 0, 0.02, nb);
    b.box(clad, W.len, 0.5, 0.3, 0, 6.4, 0.15);
    if (fine()) for (let x = -W.len / 2 + 1.5; x < W.len / 2; x += 1.5) b.box(dark, 0.02, 6.2, 0.01, x, 0.15, 0.005, nb);
    if (W.k === 'w') { // check-in hall: local x = -z
      for (let i = 0; i < 4; i++) { const x = 9 - i * 6; A.screenbox(b, 's_gui', 0.9, 0.6, x + 1.1, 2.0, 1.2, 0.9); b.box(dark, 0.05, 0.6, 0.05, x + 1.1, 1.11, 1.15, nb); b.box(black(), 0.7, 0.3, 1.0, x - 2.4, 0, 1.0); b.box(M.steel, 0.8, 0.05, 1.1, x - 2.4, 0, 1.0, nb); }
    }
    if (W.k === 'e') { // shops under the boards
      for (let i = 0; i < 4; i++) {
        const x = -9 + i * 6;
        if (kin && (i === 1 || i === 2)) continue;
        b.box(dark, 5, 3.2, 0.3, x, 0, 0.15); b.box(P(0x2a2622, 0.8), 4.6, 2.6, 0.02, x, 0.1, 0.31, nb);
        for (let j = 0; j < 3; j++) for (let q = -1; q <= 1; q += 2) pic(b, (i + j) % 2 ? 'goods' : 'bottles', 2.2, 0.8, x + q * 1.12, 0.2 + j * 0.82, 0.33, { mode: 'glow', k: 0.35, flip: q > 0 });
        for (const q of [-2.3, 0, 2.3]) b.box(dark, 0.06, 2.6, 0.06, x + q, 0.1, 0.36, nb);
        b.box(F('lining', { alb: 0.2, color: [0xc06050, 0x5070a0, 0x609070, 0xc0a050][i] }), 5, 0.5, 0.4, x, 2.75, 0.2);
      }
      if (kin) A.framed(b, 'horses', 0, 4.2, 0.05, 0, 7.5, { style: 'gilt', t: 0.35 });
    }
    if (W.k === 's') for (const x of [-6, 0, 6]) { b.box(dark, 3.4, 3, 0.2, x, 0, 0.1); both(s => b.box(P(0x40505c, 0.1, 0.8), 1.5, 2.7, 0.05, x + s * 0.78, 0, 0.22, nb)); A.screenbox(b, 'g_exit', 1.6, 0, x, 3.4, 0.1, 0); }
  });
  // queue barriers and bins
  if (naia || S.v.customs) for (const x of [-6, -2, 2, 6]) { for (let z = -9; z <= -7; z += 2) { b.cyl(chrome(), 0.025, 0.95, x, 0, z, { n: 8 }); b.cyl(chrome(), 0.15, 0.03, x, 0, z, { n: 12 }); } b.box(cloth(0x30406a, 0.12), 0.01, 0.06, 2, x, 0.85, -8, nb); }
  both(s => { for (const z of [-6, 6]) { const x = s * 8.9; if (S.free(x, z + 0.9, 0.3)) { b.cyl(M.steel, 0.25, 0.8, x, 0, z + 0.9, { n: 14 }); b.cyl(black(), 0.2, 0.02, x, 0.8, z + 0.9, { n: 12 }); } } plant(S, s * 11.5, -13.8, 2); plant(S, s * 11.5, 13.8, 2); plant(S, s * 3.2, 13.8, 1.8); });
  for (const [x, z, r] of [[-2.6, 9.5, 0.4], [2.8, -10.5, 2]]) if (!S.v.customs || z > 0) piece(S, x, z, r, [0.6, 1, 1], trolley);
}
function trolley(b) {
  b.box(M.steel, 0.55, 0.03, 0.9, 0, 0.2, 0, nb);
  both(s => { b.rod(chrome(), [s * 0.27, 0.2, -0.45], [s * 0.27, 1.0, -0.6], 0.015); both(t => cylz(b, black(), 0.07, 0.04, s * 0.25, 0.07, t * 0.35, { ax: 'x', n: 8 })); });
  cylz(b, P(0x8a2a20, 0.5), 0.02, 0.56, 0, 1.0, -0.6, { ax: 'x', n: 6 });
  soft(b, hide(0x3a4a6a, 0.1), 0.45, 0.6, 0.28, 0, 0.23, -0.2, { r: 0.04 }); soft(b, hide(0x5a4a3a, 0.1), 0.45, 0.25, 0.4, 0, 0.23, 0.2, { r: 0.04 });
}

// ------------------------------------------------------------------ church
export function church(S) {
  const b = S.b, { w, d, h } = S.shellOf, k = S.v.kind, grand = k === 'grand', stone = grand || S.v.castle, m = stone ? M.stone : plaster(0xf0e8d8, 0.36), line = stone ? M.stone : M.walnut;
  const wh = h * 0.45, wy = h * 0.3, names = ['glass2', 'glass', 'glass3'];
  walls(S, (b, W) => {
    if (W.k === 'w' || W.k === 'e') {
      const cnt = Math.max(1, Math.floor(d / 5.5));
      for (let i = 0; i < cnt; i++) {
        const x = -d / 2 + (i + 0.5) * d / cnt, rise = 1.15, real = W.k === 'w', z = real ? -0.2 : 0.03;
        if (real) archHead(b, S.shellOf.wall, { x, y: wy, w: 1.8, h: wh }, 'point', line);
        else { niche(b, black(), line, x, wy, 1.8, wh, 'point', { rise, t: 0.16 }); }
        for (let j = 0; j < 2; j++) archPic(b, names[(i + j + (real ? 0 : 1)) % 3], 0.84, wh - 0.25 - (real ? 0.1 : 0), 0.7, x + (j - 0.5) * 0.9, wy, real ? z : 0.06, { mode: 'glow', k: 0.9, kind: 'point' });
        b.box(line, 0.08, wh - 0.3, 0.1, x, wy, real ? -0.12 : 0.08, nb); b.box(line, 2.3, 0.14, 0.25, x, wy - 0.14, 0.1);
      }
      if (stone) { b.box(m, W.len, 0.2, 0.2, 0, wy - 0.6, 0.1); for (let i = 0; i <= cnt; i++) { const x = -d / 2 + i * d / cnt; if (Math.abs(x) < d / 2 - 0.5) pilaster(b, m, x, 0, h - (grand ? 4 : 0.5), 0.7, 0.3); } }
      else for (let i = 1; i < cnt; i++) pilaster(b, m, -d / 2 + i * d / cnt, 0, h, 0.5, 0.15);
    }
    if (W.k === 's') { if (stone && Fu.scans()) b.raw('r_castledoor', 0, 0, 0.15, 0, grand ? 1.6 : 1.2); else portal(b, 0, 2.2, 3, { sur: line, pediment: true }); if (grand) { b.push(0, 8.5, 0.05); disc(b, 'roundel', 1.8, 0, 0, 0, { mode: 'glow', k: 0.8 }); ring(b, m, 1.9, 0.2, 0, 0, 0); b.pop(); } }
    if (W.k === 'n' && !grand && k !== 'organ') { niche(b, black(), line, 0, 3, 2.4, 4, 'point', { rise: 1.5 }); for (let j = -1; j <= 1; j++) archPic(b, names[j + 1], 0.76, j ? 3.3 : 3.9, 0.6, j * 0.8, 3, 0.06, { mode: 'glow', k: 0.9, kind: 'point' }); }
  });
  if (grand) {
    // ribbed barrel vault
    const y0 = h - 4.2, rise = 4.1, n = seg(20, 10), prof = u => { const a = u * PI; return [Math.cos(a) * w / 2, y0 + Math.sin(a) * rise]; };
    grid(b, m, (u, v) => { const [x, y] = prof(u); return [x, y, -d / 2 + v * d]; }, n, 8, { su: w * 1.3, sv: d, back: true, relief: 0.5 });
    const cnt = Math.max(1, Math.floor(d / 5.5));
    for (let i = 0; i <= cnt; i++) { const z = -d / 2 + i * d / cnt; if (Math.abs(z) > d / 2 - 0.5) continue; b.at(0, 0, z, 0, () => archivolt(b, m, w - 0.7, rise - 0.35, 0.4, 0.6, 0, y0, 0, { n })); }
    if (fine()) for (const u of [0.25, 0.5, 0.75]) { const [x, y] = prof(u); b.box(m, 0.3, 0.3, d, x * 0.985, y - 0.3, 0); }
    for (const s of [-1, 1]) b.box(m, 0.6, 0.4, d, s * (w / 2 - 0.3), y0 - 0.4, 0);
    retablo(S, -d / 2);
  } else if (!stone) { // king-post trusses
    for (let z = -d / 2 + 3; z < d / 2; z += 4.4) b.at(0, 0, z, 0, () => { b.box(M.walnut, w, 0.3, 0.25, 0, h - 1.8, 0); b.box(M.walnut, 0.22, 1.5, 0.22, 0, h - 1.5, 0); both(s => { b.rod(M.walnut, [s * (w / 2 - 0.1), h - 3.2, 0], [s * (w / 2 - 1.5), h - 1.75, 0], 0.1, { n: 4 }); b.rod(M.walnut, [0, h - 1.5, 0], [s * 2.2, h - 0.05, 0], 0.09, { n: 4 }); }); });
  }
  // sanctuary
  const zc = -d / 2 + 5.2;
  if (k !== 'organ') both(s => { b.at(s * (w / 4 + 0.6), 0, zc - 0.15, 0, () => balustrade(b, grand ? M.marble : line, w / 2 - 3.2, 0, 0, 0, 0.85)); });
  both(s => Fu.candelabra(b, s * 2.2, 0.3, -d / 2 + 3.2, 1.5));
  if (k !== 'organ') { // pulpit
    b.at(-w / 2 + (grand ? 2.2 : 1.4), 0, zc + 1.2, 0.6, () => { const pm = grand ? M.walnut : line; b.cyl(pm, 0.25, 1.4, 0, 0, 0, { n: 10 }); b.cyl(pm, 0.3, 0.5, 0, 1.3, 0, { r2: 0.8, n: 8 }); b.cyl(pm, 0.8, 1.0, 0, 1.8, 0, { n: 8 }); b.cyl(pm, 0.86, 0.08, 0, 2.8, 0, { n: 8 }); if (grand) { b.cyl(pm, 1.0, 0.15, 0, 4.6, 0, { n: 8 }); b.cyl(pm, 0.9, 0.8, 0, 4.75, 0, { r2: 0.05, n: 8 }); b.box(pm, 0.8, 2, 0.1, 0, 2.8, -0.75); } });
    S.post(-w / 2 + (grand ? 2.2 : 1.4), zc + 1.2, 0.8);
  }
}
function retablo(S, z) {
  const b = S.b, g = F('brushed', { color: 0xc0a070, alb: 0.22, metal: 0.8, rough: 1.3, grime: 0.05, macro: 0.2, age: 0.6 }), names = ['madonna', 'throne', 'virgin', 'nativity', 'adoration', 'virgin', 'madonna', 'nativity', 'throne'];
  b.at(0, 0.3, z + 0.3, 0, () => {
    b.box(M.walnut, 10, 8.6, 0.5, 0, 0, 0); b.box(M.darkmarble, 10.4, 1.0, 0.8, 0, 0, 0.1);
    for (let j = 0; j < 3; j++) {
      const y = 1.1 + j * 2.5;
      b.box(g, 10.4, 0.25, 0.9, 0, y + 2.2, 0.2); b.box(M.walnut, 10.2, 0.12, 0.8, 0, y + 2.08, 0.2);
      for (let i = -1; i <= 1; i++) {
        const x = i * 3.2, nm = names[j * 3 + i + 1];
        b.box(M.ebony, 2.5, 2.05, 0.1, x, y, 0.28);
        archPic(b, nm, 1.7, 1.9, 0.6, x, y + 0.08, 0.34, { k: 1 });
        if (fine()) archivolt(b, g, 1.7, 0.6, 0.1, 0.08, x, y + 1.38, 0.36);
      }
      for (const x of [-4.8, -1.6, 1.6, 4.8]) { b.cyl(g, 0.14, 2.1, x, y, 0.5, { n: 10 }); if (fine() > 1) for (let t = 0; t < 6; t++) ring(b, g, 0.15, 0.03, x, y + 0.25 + t * 0.32, 0.5, { flat: true, n: 10, m: 4, rx: 0.3 }); }
    }
    b.prism(g, archPts(6, 1.6, 14), 0.5, 0, 8.6, 0.1);
    b.push(0, 9.3, 0.37); disc(b, 'roundel', 0.6, 0, 0, 0, { k: 1.3 }); b.pop();
    both(s => { lathe(b, g, [[0.3, 0], [0.35, 0.3], [0.1, 0.8], [0, 1.3]], s * 4.6, 8.6, 0.2, { n: 10 }); });
  });
}

// ------------------------------------------------------------------ castle
export function castle(S) {
  const b = S.b, { w, d, h } = S.shellOf;
  for (let z = -d / 2 + 2.5; z < d / 2; z += 3.6) both(s => { b.rod(M.walnut, [s * (w / 2 - 0.1), h - 2, z], [s * (w / 2 - 1.8), h - 0.3, z], 0.14, { n: 4 }); b.box(M.stone, 0.4, 0.4, 0.4, s * (w / 2 - 0.2), h - 2.4, z); });
  walls(S, (b, W) => {
    for (const o of W.holes) archHead(b, S.shellOf.wall, o, 'point', M.stone);
    if (W.k === 's') { if (Fu.scans()) b.raw('r_castledoor', 0, 0, 0.15, 0, 1.2); else portal(b, 0); A.hanging(b, 'banner3', -4, 3.4, 0.02, 0, 1.2); A.hanging(b, 'banner3', 4, 3.4, 0.02, 0, 1.2); }
    if (W.k === 'n') A.hanging(b, 'banner3', -4.5, 3.6, 0.02, 0, 1.3);
  });
  put(S, 'r_commode', -6.5, -1.5, H, 1.2) && Fu.candelabra(b, -6.5, 1.45, -1.5, 0.7);
  for (const z of [-1.6, 1.6]) Fu.candelabra(b, 0, 0.795, z, 0.55);
  // woodpile by the hearth
  piece(S, -3.2, -7.4, 0, [1.2, 0.8, 0.6], b => { for (let j = 0; j < 4; j++) for (let i = 0; i < 6 - j; i++) cylz(b, 'bark', 0.09, 0.6, -0.5 + i * 0.19 + j * 0.09, 0.1 + j * 0.17, 0, { n: 7 }); });
}

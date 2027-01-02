// The public baths: an oval pool under a domed rotunda, ringed by an arcade, with changing rooms to the east.
import * as THREE from '../../../vendor/three.js';
import { scene } from '../lib/scene.js';
import { block, room, partition, hole, u as wu } from '../lib/plan.js';
import { roomPalette, gallery, sconce, leaf, shutDoor, bowlLight, radiator, wearRoom } from '../lib/room.js';
import { SEC, run, casing, shell, onWall, column, pipe, q3, bar, archway, TAU, PI } from '../lib/parts.js';
import { loadFonts, fill, text, lin as grad, disc, ring, clockFace, blotches, aged, columns, board } from '../lib/paint.js';
import { N, S as SOUTH, E, W, held } from '../../../sets/common.js';
import { lerp } from '../../../core/util.js';

const HALL = [-9, -12, 9, 8], CHG = [9.3, -9, 15, 8];
const PC = -3, PW = 5.0, PD = 6.0, WL = -0.25;     // the pool
const AW = 6.9, AD = 7.4, SPRING = 3.3, ENT = 5.3; // the arcade
const oval = (a, w, d, y = 0) => [Math.sin(a) * w, y, PC + Math.cos(a) * d];
// columns in degrees round the oval; the wide bays face the doors and the bench
const COLS = [18, 40, 60, 100, 122, 145, 168, 192, 215, 238, 260, 282, 304, 324, 342].map(d => d * PI / 180);
const SCREENED = new Set([5, 7, 9, 11]);
const FAR = -6.4, GATE = 1.3, FLANK = 1.1; // the far doorway and the grilles beside it
const SWIM = [4.0, -1.3], EDGE = [5.5, -1.8];
// A camera standing `back` metres behind the point (x, z) on the wall, looking through it at the pair.
const through = (z, back, y = 1.6, at = [4.7, 0.75, -1.5]) => { const dx = 9.15 - at[0], dz = z - at[2], l = Math.hypot(dx, dz); return [9.15 + dx / l * back, y, z + dz / l * back]; };
export const VIEW = {
  swim: SWIM, edge: EDGE, ladder: [PW - 0.1, 0.2, -3.1],
  grille: through(FAR - 0.05, 1.7, 1.75),
  spy: through(4.1, 1.1, 1.7),
  hide: [10.0, 0, 5.05, -2.4],
  hide2: [9.7, 0, FAR - 0.75, -0.8],
};

export default base => ({
  ...base,
  mats: ['tile', 'tileWhite', 'tileGreen', 'marble', 'plaster', 'wood'],
  props: ['doctorBag', 'bucket'],
  env: { ground: 0, probe: [0, 2.5, PC] },
  lookOpts: { fog: 0.01, haze: 0.6, lamps: 0.7, exposure: 1.1, amb: [0.11, 0.12, 0.1], gnd: [0.05, 0.07, 0.06], envTint: [1, 1.02, 0.95] },
  build(k, o) {
    k.world.ground = 0;
    room(k, HALL, 8, { e: [[4, 1.8, 2.8], [FAR, GATE, 2.6]] }, { t: 0.3 });
    room(k, CHG, 3.4, { w: false });
    k.bounds = [-9.5, -2, -12.5, 15.5, 13, 8.5];
    // the pool keeps walkers out
    const n = 16;
    for (let i = 0; i < n; i++) { const z = (i + 0.5) / n * 2 * PD - PD, hw = PW * Math.sqrt(Math.max(0, 1 - ((Math.abs(z) - PD / n) / PD) ** 2)); k.block(0, -2, PC + z, hw * 2, 4, 2 * PD / n, { walk: false }); }
    for (const a of COLS) { const [x, , z] = oval(a, AW, AD); block(k, x, 0, z, 0.5, 5, 0.5, { cam: false }); }
    for (const i of SCREENED) { const p = oval(COLS[i], AW, AD), q = oval(COLS[i + 1], AW, AD); k.block((p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2, Math.hypot(q[0] - p[0], q[2] - p[2]), 3, 0.15, { yaw: Math.atan2(-(q[2] - p[2]), q[0] - p[0]) }); }
    // benches
    block(k, 0.8, 0, 7.45, 3.4, 0.45, 0.5); block(k, -8.55, 0, -3, 0.5, 0.45, 1.8); block(k, 4.5, 0, -11.5, 1.8, 0.45, 0.5);
    // changing rooms
    block(k, 12, 0, -1, 0.9, 2.1, 4, { cam: true });
    partition(k, 9.3, 1.5, 11, 1.5, 2.3); partition(k, 13, 1.5, 15, 1.5, 2.3);
    block(k, 10.6, 0, -2, 0.45, 0.45, 1.7); block(k, 13.2, 0, 4, 0.45, 0.45, 1.7);
    block(k, 14.55, 0, -4.6, 0.8, 2.1, 5.1); block(k, 14.55, 0, 4.2, 0.8, 2.1, 5.1);
    block(k, 12.6, 0, -8.5, 0.8, 0.9, 0.6);

    k.thing('ladder', { at: [PW - 0.1, -1.4, -3.1], yaw: W, show: !o.noLadder, lift: 1.6, size: 0.6 });
    held(k, 'dose', 'syringe', 0.6, 0.46, 7.35, 0.3, { s: 1.6, show: false });
    k.item('bag', 'doctorBag', 10.6, 0.455, -2.3, W);
    k.thing('case', { at: [10.6, 0.455, -1.7], yaw: W, show: false, lift: 0.08, size: 0.3 });
    k.item('bucket', 'bucket', 10.3, 0, -7.6, 0, { turn: [0, 0, 1.5], move: [0, 0.15, 0] });

    k.mark('benchS', 0, 7.3, N); k.mark('benchS2', 1.2, 7.3, N);
    k.mark('start', 12, 7, N); k.mark('hallIn', -5, 7, N); k.mark('swim', SWIM[0], SWIM[1], E, WL - 1.1); k.mark('swimFar', -3.2, -5.8, E, WL - 1.1); k.mark('edge', EDGE[0], EDGE[1], W); k.mark('edge2', 5.4, 0.3, W - 0.5); k.mark('edge3', 5.75, -4.2, W);
    k.mark('peek1', 9.9, 4, W); k.mark('peek2', 10.2, -0.6, W); k.mark('bagF', 10.0, -2.4, E); k.mark('grille', 9.9, FAR, W); k.mark('hideout', 13.3, -3, W); k.mark('gap', 12, 1.5, N);
    k.mark('deck', -3, 5, N); k.mark('deck2', -1.5, 5.6, W - 0.5); k.mark('deck3', 2.5, 5, W); k.mark('cornerNE', 7.5, -10.5, -0.8); k.mark('patrolA', 8.0, -9); k.mark('patrolB', 8.0, 5);
    k.mark('leave', 12, 7.2, SOUTH); k.mark('bather1', -7.6, 4.5, 0.5); k.mark('bather2', -8.0, -6, SOUTH);
    k.shot('wide', [-1.6, 3.4, 6.4], [1.8, 1.6, -5], { fov: 64, to: [-1.0, 2.4, 5.2], dur: 7 });
    k.shot('pool', [1.6, 0.4, 1.0], [4.7, 0.75, -1.6], { fov: 50 });
    k.shot('grille', VIEW.grille, [4.7, 0.75, -1.5], { fov: 38 });
    k.shot('main', [0, 2.2, 6.8], [0, 2, -6], { fov: 60 });
    scene(k, S => draw(S, o));
  },
});

// A pierced screen in the Moorish manner.
function latticeTex(S) {
  return S.tex(256, 256, (x, w, h, r) => {
    fill(x, '#3a2a1c', 0, 0, w, h); blotches(x, w, h, r, 20, '120,90,50', 0.4);
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000';
    const c = 64;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const cx = i * c + c / 2, cy = j * c + c / 2;
      x.beginPath(); for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, R = k % 2 ? 17 : 27; x.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); } x.fill();
      for (const [dx, dy] of [[0, 0], [c, 0], [0, c], [c, c]]) { x.beginPath(); const px = i * c + dx, py = j * c + dy; x.moveTo(px, py - 15); x.lineTo(px + 15, py); x.lineTo(px, py + 15); x.lineTo(px - 15, py); x.fill(); }
    }
    x.globalCompositeOperation = 'source-over';
  }, { repeat: true });
}
function screen(b, x, y, w, h, z = 0, open = false) {
  if (open === 'lit') { b.glow(0xc8b080, 0.35); b.face(x, y + h / 2, z - 0.04, w, h); }
  b.use('teak');
  if (open && b.level > 0) { // turned spindles, for the grille the camera looks through
    const nx = Math.round(w / 0.24), ny = Math.round(h / 0.24), cw = w / nx, ch = h / ny;
    for (let i = 1; i < nx; i++) b.box(x - w / 2 + i * cw, y, z, 0.018, h, 0.02, { bev: 0 });
    for (let j = 1; j < ny; j++) b.box(x, y + j * ch - 0.009, z, w, 0.018, 0.02, { bev: 0 });
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const cx = x - w / 2 + (i + 0.5) * cw, cy = y + (j + 0.5) * ch; b.extrude([[cx, cy - ch / 2], [cx + cw / 2, cy], [cx, cy + ch / 2], [cx - cw / 2, cy]], 0.02, z - 0.01, { holes: [[[cx, cy - ch * 0.42], [cx + cw * 0.42, cy], [cx, cy + ch * 0.42], [cx - cw * 0.42, cy]]] }); }
  } else { b.use('lattice'); b.face(x, y + h / 2, z, w, h, { uv: [0, 0, w / 0.8, h / 0.8] }); }
  b.use('teak');
  for (const s of [-1, 1]) b.box(x + s * w / 2, y, z, 0.08, h, 0.08);
  for (const yy of [y, y + h - 0.08]) b.box(x, yy, z, w + 0.08, 0.08, 0.08);
}
const farHoles = (R, s) => [hole(R, s, FAR, GATE, 0, 2.6, 0), ...[-1, 1].map(k => hole(R, s, FAR + k * (GATE / 2 + 0.15 + FLANK / 2), FLANK, 0.5, 2.5, 0))];
function farGate(b, g, z) {
  const W2 = GATE + 0.3 + FLANK * 2;
  b.use('cope'); casing(b, g, W2, 0, 2.6, { depth: 0, t: 0.14, d: 0.06 });
  if (z !== undefined) {
    for (const k of [-1, 1]) screen(b, g + k * (GATE / 2 + 0.15 + FLANK / 2), 0.5, FLANK, 2.0, z, true);
    screen(b, g, 2.15, GATE, 0.45, z, true);
    // one leaf of the gate stands half shut
    b.at(g + GATE / 2, 0, z, -0.35, () => screen(b, -0.3, 0.1, 0.6, 2.0, 0, true));
  }
}
// Cloth hanging from a peg.
function hung(b, x, top, z, w, h, r) {
  const ph = r() * 6, lean = (r() - 0.5) * 0.08;
  b.grid(b.seg(14, 6), b.level > 1 ? 8 : 3, (u, v) => {
    const t = 1 - v, s = Math.min(1, 0.12 + t * 4) * (0.85 + t * 0.25), f = Math.sin(u * 16 + ph + t * 2);
    return [x + (u - 0.5) * w * s + lean * t, top - t * h - Math.abs(u - 0.5) * 0.12 * (1 - t) + Math.sin(u * 7 + ph) * 0.03 * t, z + f * 0.035 * (0.4 + t) + Math.sin(u * PI) * 0.06 * Math.min(1, t * 5), 0.65 + 0.35 * (f * 0.5 + 0.5), u * w, v * h];
  });
}
// A slatted bench with cast ends, facing +z.
function slats(b, L = 1.7, back = true) {
  b.use('slat');
  for (let i = 0; i < 5; i++) b.box(0, 0.42, -0.18 + i * 0.09, L, 0.035, 0.075);
  if (back) for (let i = 0; i < 4; i++) b.box(0, 0.55 + i * 0.1, -0.24 - i * 0.02, L, 0.08, 0.03, { rx: -0.2 });
  b.use('iron');
  for (const s of [-1, 1]) { const x = s * (L / 2 - 0.15); b.box(x, 0, 0.15, 0.04, 0.42, 0.04); b.box(x, 0, -0.18, 0.04, 0.42, 0.04); b.box(x, 0.39, 0, 0.04, 0.04, 0.45); if (back) { b.beam([x, 0.4, -0.24], [x, 0.95, -0.34], 0.04); b.tube(q3([x, 0.7, -0.28], [x, 0.72, 0.25], [x, 0.42, 0.18], 6), 0.02); } }
}

async function draw(S, o) {
  const b = S.b, r = S.r;
  await loadFonts();
  roomPalette(S, {
    tile: ['tile', 0xb0a488, { grime: 0.8, scale: [3, 1.5] }], tileW: ['plaster', 0xb4a888, { grime: 1 }], band: ['tileGreen', 0x2c4a40], floor: ['terrazzo', 0x5e5a50, { wet: 0.6, rough: 0.3 }], cfloor: ['tile', 0x6a665a, { wet: 0.4, scale: 2 }],
    basin: ['tileGreen', 0x3a9890, { scale: 1, emit: 0x0a4840, emitK: 0.4, emitTex: 1 }], cope: ['marble', 0x8a8478, { seam: false, wet: 0.5 }],
    col: ['marble', 0x4a4c48, { seam: false, scale: 2 }], plaster: ['plaster', 0xb0a488, { grime: 1 }], dome: ['plaster', 0x9a9078, { grime: 1.2 }],
    teak: ['woodDark', 0x3a2618], slat: ['wood', 0x6a4a30], towel: ['fabric', 0xc8c4b8, { side: 'double' }], robe: ['fabric', 0x6a5a50, { side: 'double' }], canvas: ['fabric', 0xa89878, { side: 'double' }],
    cubicle: ['woodPainted', 0x4a5a50],
  });
  const lt = latticeTex(S);
  S.def('lattice', S.paint(lt, { cut: 0.5, side: THREE.DoubleSide, rough: 0.6, kind: 'wood' }));
  const A = await gallery(S, {
    dial: [256, 256, (x, w) => clockFace(x, w / 2, w / 2, w / 2 - 2, { time: [10, 52], roman: true })],
    rules: [192, 256, (x, w, h, r) => { aged(x, w, h, r); text(x, 'NOTICE', w / 2, 30, 28, { font: 'serif', color: '#222' }); text(x, 'TO BATHERS', w / 2, 58, 16, { font: 'serif', color: '#222' }); columns(x, 20, 80, w - 40, 150, r, { n: 1, gap: 10 }); }],
    men: [256, 64, board('GENTLEMEN', { bg: '#1e2e2a', fg: '#d8c8a0', font: 'serif' })],
    exit: [192, 64, board('WAY OUT', { bg: '#5a1a14', fg: '#f0e0c0', font: 'geo' })],
    clere: [512, 128, (x, w, h, r) => { fill(x, '#15181a', 0, 0, w, h); for (let i = 0; i < 4; i++) { const cx = 64 + i * 128, k = 0.6 + r() * 0.4; x.fillStyle = grad(x, 0, 10, 0, 120, `rgba(230,240,220,${k})`, `rgba(150,170,150,${k})`); x.beginPath(); x.moveTo(cx - 46, 118); x.lineTo(cx - 46, 56); x.arc(cx, 56, 46, PI, 0); x.lineTo(cx + 46, 118); x.fill(); fill(x, '#15181a', cx - 3, 0, 6, h); fill(x, '#15181a', cx - 50, 60, 100, 5); fill(x, '#15181a', cx - 50, 90, 100, 5); } }],
    mosaic: [512, 512, (x, w) => { const c = w / 2; for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? 'rgba(10,60,70,.8)' : 'rgba(200,230,210,.5)'; x.beginPath(); x.moveTo(c, c); x.arc(c, c, i % 2 ? 240 : 170, i / 16 * TAU, (i + 1) / 16 * TAU); x.fill(); } ring(x, c, c, 245, 'rgba(10,50,60,.9)', 14); ring(x, c, c, 120, 'rgba(10,50,60,.9)', 10); disc(x, c, c, 50, 'rgba(220,240,220,.7)'); }],
  });
  S.def('lit', S.glowMat(0xffffff, 1.1, { map: A.tex, vertexColors: true }));
  S.def('mosaic', S.paint(A.tex, { alpha: true, lit: 0.25, litColor: 0x60c0b0 }));

  hall(S, b, A);
  changing(S, b, A);
  S.faceLight({ i: 2.5, range: 5, color: 0xd8f0e0 });
}

// ---------------------------------------------------------------- the bathing hall
function hall(S, b, A) {
  const r = S.r, [x0, z0, x1, z1] = HALL;
  const ringPts = (w, d, n = 64) => Array.from({ length: n }, (_, i) => { const p = oval(i / n * TAU, w, d); return [p[0], p[2]]; });
  // deck with an oval opening
  b.use('floor'); b.prism([[x0, z0], [x1 + 0.3, z0], [x1 + 0.3, z1], [x0, z1]], -0.3, 0.3, { holes: [ringPts(PW, PD)] });
  // coping and basin
  const sz = PD / PW;
  b.use('cope'); b.lathe(0, 0, PC, [[PW + 0.45, 0], [PW + 0.42, 0.06], [PW + 0.1, 0.08], [PW, 0.04], [PW - 0.02, -0.05]], { n: 72, sz });
  b.use('band'); b.lathe(0, 0.004, PC, [[PW + 0.9, 0], [PW + 0.6, 0]], { n: 72, sz: (PD + 0.75) / (PW + 0.75) });
  b.use('basin'); b.lathe(0, 0, PC, [[PW, -1.8], [PW, 0]], { n: 64, sz, inside: true });
  b.at(0, -1.8, PC, 0, () => b.disc(0, 0, 0, PW, 48), 0, 0, [1, 1, sz]);
  b.use('mosaic'); b.at(0, -1.79, PC, 0, () => { const uv = A.uv('mosaic'), c0 = b.v(0, 0, 0, 0, 1, 0, (uv[0] + uv[2]) / 2, (uv[1] + uv[3]) / 2); for (let i = 0; i <= 32; i++) { const a = i / 32 * TAU; b.v(Math.cos(a) * 3.2, 0, Math.sin(a) * 3.2, 0, 1, 0, lerp(uv[0], uv[2], 0.5 + Math.cos(a) / 2), lerp(uv[1], uv[3], 0.5 + Math.sin(a) / 2)); if (i) b.t(c0, c0 + i, c0 + i + 1); } });
  // lamps under the water
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU, p = oval(a, PW - 0.03, PD - 0.03, -0.9); b.glow(0x80fff0, 3); b.at(p[0], p[1], p[2], a + PI, () => b.medal(0, 0, 0, 0.16, 12)); }
  const water = S.water('pool', 0, WL, PC, PW * 2, PD * 2, { shape: 'round', depth: 1.55, glow: 0.22, agitation: 0.3 });

  // spouts on the far side
  for (const a of [PI - 0.5, PI + 0.5]) {
    const p = oval(a, PW + 0.3, PD + 0.3), q = oval(a, PW - 0.9, PD - 0.9, WL);
    b.at(p[0], 0, p[2], a + PI, () => { b.use('cope'); b.lathe(0, 0, 0, [[0.25, 0], [0.2, 0.2], [0.12, 0.5], [0.2, 0.7], [0, 0.8]], { n: 12 }); b.use('brass'); b.tube(q3([0, 0.6, 0.05], [0, 0.75, 0.4], [0, 0.6, 0.5], 6), 0.04); });
    const s = oval(a, PW - 0.2, PD - 0.2, 0.6);
    S.emit('pour', s[0], s[1], s[2], { dir: [q[0] - s[0], 0.1, q[2] - s[2]], size: 0.06, min: 1 });
    S.spill(q[0], WL + 0.02, q[2], 1.4, 1.4, 0xc0fff0, 0.25);
  }

  // ---- the arcade
  const asz = AD / AW;
  for (let i = 0; i < COLS.length; i++) {
    const a = COLS[i], a2 = COLS[(i + 1) % COLS.length], p = oval(a, AW, AD), q = oval(a2, AW, AD);
    b.use('col'); b.at(p[0], 0, p[2], a, () => column(b, 0, 0, 0, 0.24, SPRING, { square: true }));
    // arch between neighbours
    const L = Math.hypot(q[0] - p[0], q[2] - p[2]), yaw = Math.atan2(-(q[2] - p[2]), q[0] - p[0]), span_ = L - 0.5, rise = Math.min(1.4, span_ / 2);
    b.at((p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2, yaw, () => {
      const R = (span_ * span_ / 4 + rise * rise) / (2 * rise), cy = SPRING + rise - R, t = Math.asin(span_ / 2 / R);
      const curve = Array.from({ length: 13 }, (_, j) => { const th = t - 2 * t * j / 12; return [Math.sin(th) * R, cy + Math.cos(th) * R]; });
      b.use('plaster'); b.extrude([[-L / 2, SPRING], [-span_ / 2, SPRING], ...curve.slice().reverse(), [span_ / 2, SPRING], [L / 2, SPRING], [L / 2, ENT], [-L / 2, ENT]], 0.5, -0.25);
      b.use('cope'); for (const s of [-1, 1]) bar(b, curve.map(c => [c[0] * 1.04, c[1] + 0.06, s * 0.26]), 0.14, 0.06, { up: [0, 0, s] });
      b.box(0, SPRING + rise - 0.05, 0, 0.25, 0.4, 0.6);
      if (SCREENED.has(i)) { screen(b, 0, 0.3, span_ - 0.1, SPRING - 0.4); b.use('teak'); b.box(0, 0, 0, span_, 0.3, 0.12); }
    });
  }
  // entablature, clerestory and dome
  b.use('cope'); b.lathe(0, 0, PC, [[AW + 0.3, ENT - 0.15], [AW - 0.55, ENT - 0.15], [AW - 0.6, ENT + 0.05], [AW - 0.6, ENT + 0.25], [AW - 0.4, ENT + 0.4]], { n: 72, sz: asz, inside: true });
  b.lathe(0, 0, PC, [[AW + 0.3, ENT - 0.15], [AW + 0.45, ENT + 0.05], [AW + 0.45, ENT + 0.5]], { n: 72, sz: asz });
  const uv = A.uv('clere'), segs = 16;
  b.use('lit');
  for (let i = 0; i < segs; i++) b.grid(4, 1, (u, v) => { const p = oval((i + u) / segs * TAU, AW - 0.4, (AW - 0.4) * asz, ENT + 0.4 + v * 1.3); return [p[0], p[1], p[2], 1, lerp(uv[0], uv[2], u), lerp(uv[1], uv[3], v)]; }, { flip: true });
  const D0 = ENT + 1.7, DH = 4.2, DR = AW - 0.4;
  b.use('cope'); b.lathe(0, D0, PC, [[DR, 0], [DR - 0.15, 0.1], [DR, 0.25]], { n: 72, sz: asz, inside: true });
  const dome = t => [DR * Math.cos(t * 1.45), D0 + 0.25 + DH * Math.sin(t * 1.45)];
  b.use('dome'); b.lathe(0, 0, PC, Array.from({ length: 13 }, (_, i) => dome(i / 12)), { n: 64, sz: asz, inside: true });
  b.use('plaster');
  for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * TAU; bar(b, Array.from({ length: 11 }, (_, j) => { const [rr, y] = dome(j / 10); return oval(a, rr - 0.08, (rr - 0.08) * asz, y - 0.05); }), 0.22, 0.18, { up: (j, p) => [-p[0], D0 - p[1], PC - p[2]], scale: [1, 0.5] }); }
  for (const t of [0.35, 0.7]) { const [rr, y] = dome(t); b.lathe(0, y, PC, [[rr, -0.1], [rr - 0.12, 0], [rr - 0.05, 0.12]], { n: 64, sz: asz, inside: true }); }
  // lantern
  const [lr, ly] = dome(1);
  b.use('cope'); b.lathe(0, ly, PC, [[lr + 0.1, -0.1], [lr, 0], [lr, 1.2]], { n: 24, sz: asz, inside: true });
  b.glow(0xd8f0e0, 2); b.at(0, ly + 1.1, PC, 0, () => b.disc(0, 0, 0, lr, 24, -1), 0, 0, [1, 1, asz]);
  // ambulatory ceiling
  b.use('plaster'); b.push(0, ENT + 0.5, 0, 0, PI / 2); b.extrude([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], 0.01, 0, { holes: [ringPts(AW + 0.4, (AW + 0.4) * asz, 48)], back: false }); b.pop();

  // ---- walls
  const H = ENT + 0.5, e = (c, w, y0, y1) => hole(HALL, 'e', c, w, y0, y1, 0);
  shell(b, HALL, H, { e: [e(4, 1.8, 0, 2.8), ...farHoles(HALL, 'e')] }, { wall: 'tileW', dado: ['tile', 2.4], depth: 0.3 });
  for (const s of ['n', 's', 'e', 'w']) onWall(b, HALL, s, L => {
    const gaps = s === 'e' ? [[wu(HALL, 'e', 4), 1.8, 0, 2.8], ...farHoles(HALL, 'e')] : [];
    b.use('band'); run(b, L, 2.4, SEC.rail(0.14, 0.04), gaps); run(b, L, 0, SEC.skirt(0.2, 0.03), gaps); run(b, L, 3.9, SEC.rail(0.1, 0.03));
    b.use('cope'); run(b, L, H, SEC.cornice(0.35, 0.3));
    for (const c of { n: [-7.5, -2, 2, 7.5], w: [-10.5, -6, 2.5, 6.5], s: [-7.5, -2.5, 3.2, 7.5], e: [-10.5, -2.6, 1.5, 6.8] }[s]) { b.use('cope'); b.box(wu(HALL, s, c), 0, 0.08, 0.5, H - 0.3, 0.16, { skip: 'kb' }); }
  });
  // blind arcading on the north wall, with the clock
  onWall(b, HALL, 'n', () => {
    for (const x of [-4, 0, 4]) {
      b.use('cope'); bar(b, archway(2.6, 4.2, 1.3, 12).slice(1).concat([[-1.3, 0]]).map(p => [p[0] + x, p[1], 0.08]), 0.2, 0.16, { up: [0, 0, 1] });
      if (x) screen(b, x, 0.3, 2.3, 2.6, 0.05, 'lit');
    }
    b.use('brass'); b.hoop(0, 3.3, 0.1, 0.55, 0.06, { n: 32 });
    b.use(A.mat); const d = A.uv('dial'), c0 = b.v(0, 3.3, 0.1, 0, 0, 1, (d[0] + d[2]) / 2, (d[1] + d[3]) / 2);
    for (let i = 0; i <= 24; i++) { const t = i / 24 * TAU; b.v(Math.cos(t) * 0.52, 3.3 + Math.sin(t) * 0.52, 0.1, 0, 0, 1, lerp(d[0], d[2], 0.5 + Math.cos(t) / 2), lerp(d[1], d[3], 0.5 + Math.sin(t) / 2)); if (i) b.t(c0, c0 + i, c0 + i + 1); }
  });
  onWall(b, HALL, 'w', L => { for (const x of [-8.25, -1.75, 4.5].map(c => wu(HALL, 'w', c))) { b.use('cope'); bar(b, archway(2.4, 3.8, 1.2, 12).slice(1).concat([[-1.2, 0]]).map(p => [p[0] + x, p[1], 0.08]), 0.18, 0.16, { up: [0, 0, 1] }); screen(b, x, 0.4, 2.1, 2.2, 0.05, 'lit'); } });
  // entrance
  onWall(b, HALL, 's', () => {
    const x = wu(HALL, 's', -5);
    b.use('cope'); casing(b, x, 2.0, 0, 2.8, { depth: 0, t: 0.2, d: 0.1 });
    for (const s of [-1, 1]) b.at(x + s * 0.5, 0, 0.04, 0, () => leaf(b, 1.0, 2.8, { mat: 'teak', glass: 1.2, both: false }));
    b.use(A.mat); b.face(x, 3.4, 0.03, 1.2, 0.4, { uv: A.uv('exit') });
    b.face(wu(HALL, 's', 4), 1.7, 0.01, 0.45, 0.6, { uv: A.uv('rules') });
    screen(b, wu(HALL, 's', 0.8), 1.2, 3.6, 2.2, 0.06, 'lit');
  });
  onWall(b, HALL, 'e', () => {
    const x = wu(HALL, 'e', 4), g = wu(HALL, 'e', FAR);
    b.use('cope'); casing(b, x, 1.8, 0, 2.8, { depth: 0, t: 0.18, d: 0.08 }); farGate(b, g, -0.15);
    b.use(A.mat); b.face(x, 3.35, 0.03, 1.4, 0.35, { uv: A.uv('men') });
  });
  // sconces
  const sc = [];
  for (const [s, c] of [['n', -2], ['n', 2], ['n', -7.5], ['n', 7.5], ['w', -6], ['w', 2.5], ['w', -10.5], ['s', -2.5], ['s', 3.2], ['e', -10.5], ['e', -2.6], ['e', 6.8]]) onWall(b, HALL, s, () => sc.push(sconce(b, wu(HALL, s, c), 2.9, { globe: true, glow: 0xffe0b0, k: 2.5 })), 0, 0.16);
  sc.forEach((p, i) => { S.halo(p[0], p[1], p[2], 0.8, 0xffd8a0, 0.25); if (i % 2 === 0) S.light(p[0], p[1], p[2], { color: 0xffd8a8, intensity: 18, range: 8, min: i % 4 ? 2 : 0 }); });

  b.at(0, 0, 7.4, N, () => slats(b, 1.7)); b.at(1.7, 0, 7.4, N, () => slats(b, 1.6)); b.at(-8.5, 0, -3, E, () => slats(b)); b.at(4.5, 0, -11.45, SOUTH, () => slats(b));
  S.prop('towel', -8.4, 0.46, -2.6, 0.4, { min: 1 }); S.prop('towel', 4.8, 0.46, -11.4, 1, { min: 1 }); S.prop('slippers', -8.0, 0, -3.4, 0.8, { min: 1 });
  for (let i = 0; i < 10; i++) { const p = oval(r() * TAU, PW + 1 + r() * 2, PD + 1 + r() * 1.5); if (Math.abs(p[0]) < 8.5 && p[2] > -11.5 && p[2] < 7.5) S.decal(i % 3 ? 'puddle' : 'footprints', p[0], 0.006, p[2], 1 + r() * 1.2); }
  wearRoom(S, HALL, H, { floor: 0, walls: 10, wallKinds: ['leak', 'stain', 'grime'], sides: ['n', 'w', 's'] });

  // the ladder
  const rails = S.into('ladder', q => {
    q.use('chrome');
    for (const s of [-0.28, 0.28]) q.tube([[s, 0, 0.05], [s, 2.0, 0.05], [s, 2.25, -0.15], [s, 2.1, -0.45], [s, 1.45, -0.5]], 0.025, { bend: 0.15 });
    for (let i = 0; i < 4; i++) q.box(0, 0.3 + i * 0.3, 0.07, 0.56, 0.03, 0.1);
  });
  const lad = S.thing('ladder'); let shown = lad.show;
  // drawn up out of its sockets and folded away
  S.bind('ladder', v => { const up = Math.min(1, v / 0.6), go = Math.max(0, (v - 0.6) / 0.4); rails.position.set(Math.sin(v * 90) * 0.015 * (1 - go), up * up * 1.3, up * 0.5); rails.rotation.set(up * 0.5, go * 3, Math.sin(v * 40) * 0.08); rails.scale.set(1 - go * 0.95, 1 - go * 0.9, 1 - go * 0.95); });
  S.on(() => { if (shown && !lad.show) { S.burst('splash', [lad.pos[0] - 0.2, WL, lad.pos[2]], { scale: 0.8 }); S.burst('glassDust', [lad.pos[0] - 0.5, lad.v > 0.5 ? 2.2 : 0.3, lad.pos[2]], { scale: 1 }); water?.ripple?.([lad.pos[0] - 0.3, WL, lad.pos[2]], 2); } shown = lad.show; });

  // ---- light and air
  S.light(0, ly + 0.5, PC, { target: [0, 0, PC], color: 0xe0ecd8, intensity: 420, range: 22, angle: 0.6, penumbra: 0.8, shadow: true, priority: 3, vol: 0.4 });
  S.shaft([0, ly, PC], { dir: [0, -1, 0], length: ly, radius: 3.2, radius0: 0.8, color: 0xc8f0e0, intensity: 0.14 });
  for (const [x, z] of [[-2.5, -5], [2.5, -5], [-2.5, 0], [2.5, 0]]) S.light(x, 0.5, z, { color: 0x50d0c0, intensity: 9, range: 7, cast: false, haze: 0.3 });
  for (const a of [3.6, 4.3, 5.0]) { const p = oval(a, AW - 0.4, AD - 0.4, ENT + 1.0); S.shaft(p, { dir: [-p[0] * 0.12, -0.75, (PC - p[2]) * 0.12 + 0.2], length: 9, radius: 1.3, radius0: 0.6, color: 0xd8e8d0, intensity: 0.1 }); }
  S.light(0, 3.2, 5.6, { color: 0xffe0b8, intensity: 24, range: 9 });
  S.light(6.6, 3, -1.5, { color: 0xe8e8d0, intensity: 12, range: 7, min: 1 });
  S.light(0, ENT + 1, PC, { color: 0xe0dcc0, intensity: 40, range: 10, cast: false });
  S.emit('steam', 0, WL + 0.2, PC, { size: 9, rate: 0.6 });
  S.emit('caustics', 0, 3, PC, { size: 12 });
  S.emit('drips', -7.5, 5, -6, { size: 1, min: 2 });
  // whoever is in the water stirs it
  let acc = 0;
  S.on(dt => { acc += dt; if (acc < 1.3) return; acc = 0; for (const a of S.g.actors.values()) if (a.show && /tread|swim/.test(a.pose || '')) water?.ripple?.([a.p[0], WL, a.p[2]], 0.8); });
}

// ---------------------------------------------------------------- changing rooms
function changing(S, b, A) {
  const r = S.r, H = 3.4, w = (c, wd, y0, y1) => hole(CHG, 'w', c, wd, y0, y1, 0);
  shell(b, CHG, H, { w: [w(4, 1.8, 0, 2.8), ...farHoles(CHG, 'w')] }, { wall: 'tileW', dado: ['tile', 1.6], floor: 'cfloor', ceil: 'plaster', depth: 0 });
  for (const s of ['n', 's', 'e', 'w']) onWall(b, CHG, s, L => {
    const gaps = s === 'w' ? [[wu(CHG, 'w', 4), 1.8, 0, 2.8], ...farHoles(CHG, 'w')] : [];
    if (s === 'w') { farGate(b, wu(CHG, 'w', FAR)); b.use('cope'); casing(b, wu(CHG, 'w', 4), 1.8, 0, 2.8, { depth: 0, t: 0.14, d: 0.06 }); }
    b.use('band'); run(b, L, 1.6, SEC.rail(0.1, 0.03), gaps); run(b, L, 0, SEC.skirt(0.15, 0.03), gaps);
    b.use('plaster'); run(b, L, H, SEC.cornice(0.2, 0.16));
  });
  // threshold
  b.use('cope'); b.box(9.15, -0.05, 4, 0.4, 0.06, 1.8); b.box(9.15, -0.05, FAR, 0.4, 0.06, GATE);
  // cubicles down the middle and along the east wall
  const cubicles = (x, z, yaw, n, d = 0.9) => b.at(x, 0, z, yaw, () => {
    const L = n * 1.0;
    b.use('cubicle'); b.box(0, 0, -d / 2 + 0.03, L, 2.1, 0.06);
    for (let i = 0; i <= n; i++) b.box(-L / 2 + i, 0.15, 0, 0.05, 1.95, d);
    b.box(0, 2.05, 0, L + 0.1, 0.08, d + 0.06);
    for (let i = 0; i < n; i++) {
      const cx = -L / 2 + 0.5 + i, open = r() < 0.4 ? r.range(0.4, 1.3) : 0;
      b.use('cubicle'); b.at(cx - 0.46, 0, d / 2 - 0.03, -open, () => { b.box(0.46, 0.3, 0, 0.9, 1.6, 0.04); for (let j = 0; j < 6; j++) b.box(0.46, 1.3 + j * 0.08, 0.025, 0.6, 0.03, 0.02, { bev: 0 }); b.use('brass'); b.ball(0.8, 1.1, 0.05, 0.025, { rows: 3, n: 6 }); });
      if (open) { b.use(r() < 0.5 ? 'towel' : 'robe'); hung(b, cx, 1.8, -d / 2 + 0.15, 0.45, 0.9, r); b.use('slat'); b.box(cx, 0.42, -d / 2 + 0.25, 0.9, 0.04, 0.35); }
    }
  });
  cubicles(12, -1, W, 4); cubicles(14.55, -4.6, W, 5, 0.8); cubicles(14.55, 4.2, W, 5, 0.8);
  // half walls topped with lattice
  for (const [a, c] of [[9.3, 11], [13, 15]]) { b.use('tile'); b.box((a + c) / 2, 0, 1.5, c - a, 2.3, 0.2); b.use('band'); b.box((a + c) / 2, 2.3, 1.5, c - a + 0.04, 0.08, 0.26); b.at((a + c) / 2, 0, 1.5, 0, () => screen(b, 0, 2.38, c - a - 0.1, 1.0)); }
  b.at(10.6, 0, -2, E, () => slats(b, 1.7, false)); b.at(13.2, 0, 4, W, () => slats(b, 1.7, false));
  // peg rails with coats and towels
  const pegs = (s, c, L) => onWall(b, CHG, s, () => {
    const x = wu(CHG, s, c); b.use('slat'); b.box(x, 1.75, 0.02, L, 0.14, 0.04);
    for (let i = 0; i < L / 0.45; i++) {
      const px = x - L / 2 + 0.25 + i * 0.45; b.use('brass'); b.tube([[px, 1.82, 0.04], [px, 1.8, 0.12], [px, 1.86, 0.15]], 0.012);
      const k = r(); if (k < 0.35) { b.use('towel'); hung(b, px, 1.84, 0.12, 0.34, 0.7, r); } else if (k < 0.7) { b.use('robe'); b.tint(r.pick([0xffffff, 0x806050, 0x506070, 0x404040, 0xa08060])); hung(b, px, 1.84, 0.15, 0.46, 1.05, r); b.grey(1); }
    }
  });
  pegs('w', -1.4, 2.6); pegs('n', 11.5, 3.5); pegs('w', 6.9, 1.6); pegs('s', 10.3, 1.4);
  onWall(b, CHG, 's', () => { shutDoor(b, wu(CHG, 's', 12), 1.0, 2.2, { mat: 'teak', glass: 1.1 }); b.use(A.mat); b.face(wu(CHG, 's', 12), 2.7, 0.02, 0.9, 0.3, { uv: A.uv('exit') }); });
  onWall(b, CHG, 'w', () => { b.use(A.mat); b.face(wu(CHG, 'w', 1.0) + 1.2, 2.1, 0.01, 0.36, 0.48, { uv: A.uv('rules') }); });
  onWall(b, CHG, 'n', () => { radiator(b, wu(CHG, 'n', 13.8) - 0.2, 0.14, 0.8); });
  // linen cart
  b.at(12.6, 0, -8.5, 0.2, () => { b.use('iron'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(sx * 0.35, 0.08, sz * 0.25, 0.015, 0.85, { n: 5 }); b.use('canvas'); b.lathe(0, 0.3, 0, [[0.3, 0], [0.42, 0.6]], { n: 8, sz: 0.7 }); b.lathe(0, 0.3, 0, [[0.42, 0.6], [0.3, 0]], { n: 8, sz: 0.7 }); b.use('towel'); b.ball(0, 0.85, 0, 0.3, { sy: 0.5, rows: 4 }); });
  b.use('iron'); pipe(b, [[9.5, 3.1, -9], [9.5, 3.1, 8]], 0.05); pipe(b, [[9.7, 3.2, -9], [9.7, 3.2, 8]], 0.03);
  S.prop('towelstack', 13.2, 0.46, 3.5, 1.4, { min: 1, s: 0.8 }); S.prop('clothes', 13.2, 0.46, 4.3, 0.5, { min: 1 });
  S.prop('towel', 10.6, 0.46, -1.3, 0.2, { min: 1, s: 0.7 });
  S.clutter('bath', [9.6, -7.8, 14, 7.8], { density: 0.25, edges: 0.8 });
  wearRoom(S, CHG, H, { floor: 6, kinds: ['puddle', 'stain', 'footprints'], walls: 6, wallKinds: ['leak', 'stain'], sides: ['n', 's'] });

  // the doctor's case of syringes, opened beside his bag
  S.into('case', q => {
    q.use('teak'); q.box(0, 0, 0, 0.42, 0.05, 0.28); q.at(0, 0.05, -0.14, 0, () => q.box(0, 0, 0, 0.42, 0.28, 0.03), -0.25);
    q.use('robe'); q.tint(0x305040); q.box(0, 0.05, 0, 0.38, 0.005, 0.24, { bev: 0 });
    for (let i = 0; i < 7; i++) { const x = -0.15 + i * 0.05; q.use('brass'); q.rod([x, 0.07, -0.1], [x, 0.07, 0.06], 0.014, { n: 8, bottom: true }); q.torus(x, 0.07, -0.11, 0.015, 0.004, { n: 8, m: 4 }); q.use('chrome'); q.rod([x, 0.07, 0.06], [x, 0.07, 0.12], 0.003, { n: 4 }); q.glow(0x80e0c0, 0.6); q.rod([x, 0.075, -0.04], [x, 0.075, 0.03], 0.0145, { n: 8 }); }
  });

  for (const z of [-4, 5]) { bowlLight(b, 12, H, z, { r: 0.25, drop: 0.35, glow: 0xffe0b0, k: 2 }); S.light(12, H - 0.6, z, { color: 0xffdcb0, intensity: 16, range: 9 }); }
  // light through the lattice
  S.through(9.15, 1.6, FAR, [1, -0.4, 0.35], { size: [3, 2], gobo: 'bars', slats: 10, color: 0x90e0d0, intensity: 120, back: 5, beam: 0.15, len: 4 });
  S.light(9.8, 2.2, 4, { color: 0x90d8c8, intensity: 6, range: 5, min: 1 });
  S.emit('steam', 13, 0.2, -6.5, { size: 1.5, rate: 0.3, min: 2 });
}

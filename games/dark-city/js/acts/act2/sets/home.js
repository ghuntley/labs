// The Murdochs' apartment: one room in sea green, a kitchen under pressed tin, and a bathroom off to the west.
import { scene } from '../lib/scene.js';
import { block, room, hold, hole, u as wu } from '../lib/plan.js';
import { roomPalette, gallery, hang, rugMat, rug, roomShade, floorPatch, ceilPatch, outside, windowIn, windowLight, shutDoor, leaf, radiator, sconce, tableLamp, bowlLight, rose, vent, lightSwitch, shelves, wearRoom } from '../lib/room.js';
import { SEC, run, casing, drape, shell, onWall, panel, framed, pendant, q3, books, bottle, jar, cup, plate, sheets, TAU, PI } from '../lib/parts.js';
import { loadFonts, fill, text, rad, disc, clockFace, aged } from '../lib/paint.js';
import { N, S as SOUTH, E, W } from '../../../sets/common.js';

const R = [-4, -3.5, 4, 3.5], BATH = [-6.7, 0.3, -4.2, 3], H = 3.2;
const WN = -0.9, WE = 0.5, DOOR = 1.5, BD = 1.5; // windows, front door, bathroom door
const TOP = 0.9, TX = -1.7, TZ = -1.1;
const BEAM = 0.25; // the beam that marks off the kitchen
export const STREET = { car: [WN + 1.0, -6, -11] };

export default base => ({
  ...base,
  mats: ['wallpaper', 'parquet', 'plaster', 'woodDark', 'tile', 'woodPainted'],
  props: ['bed', 'sofa', 'chair', 'wardrobe', 'stove', 'fridge', 'armchair', 'sink', 'toilet', 'bathtub', 'phone'],
  env: { probe: [0, 1.6, 0.5] },
  lookOpts: { lampCast: 0.5, lampCol: [1, 0.82, 0.55], haze: 0.3, vol: 0.6, exposure: 1.05, olive: 0.6 },
  build(k, o) {
    const bare = !!o.bare;
    if (bare) k.vary({ lookOpts: { haze: 0.5, vol: 0.9, amb: [0.07, 0.09, 0.1], neglect: 1 } });
    k.world.ground = 0;
    room(k, R, H, { w: [[BD, 1.0, 2.2]] }, { t: 0.2 });
    room(k, BATH, 2.9, { e: false });
    k.bounds = [-7, 0, -3.8, 4.3, H + 0.2, 3.8];
    hold(k, 'sink', -6.4, 1.6, E); hold(k, 'bathtub', -5.4, 0.75, E); hold(k, 'toilet', -6.3, 2.55, E);
    k.thing('car', { at: STREET.car, yaw: E, show: false }, bare ? null : t => t.car('police', 0, 0, 0, { y: 0, lights: 1 }));

    if (!bare) {
      hold(k, 'bed', 2.95, -2.4, SOUTH); block(k, 1.85, 0, -3.25, 0.5, 0.65, 0.4);
      block(k, TX, 0, TZ, 0.85, 0.76, 0.85);
      block(k, -3.7, 0, -1.95, 0.6, 0.9, 1.7); hold(k, 'stove', -3.65, -0.7, E); hold(k, 'fridge', -3.6, -3.15, E);
      block(k, 3.72, 0, 2.45, 0.5, TOP, 1.3);
      k.thing('photo', { at: [3.62, TOP, 2.25], yaw: W - 0.25, lift: 0.16, size: 0.25 });
      k.item('phone', 'phone', 3.68, TOP, 2.8, W);
      hold(k, 'sofa', -1.2, 3.0, N); hold(k, 'wardrobe', 0.85, -3.18, SOUTH);
      hold(k, 'armchair', 1.5, -1.6, -1.2); block(k, -2.6, 0, 3.1, 0.35, 1.5, 0.35); block(k, 2.6, 0, 3.15, 0.35, 1.8, 0.35, { cam: false });
      block(k, -3.8, 0, 3.0, 0.35, 1.9, 0.8, { cam: false });
      k.mark('seatA', TX, TZ - 0.8, SOUTH); k.mark('seatB', TX + 0.8, TZ, W);
      k.thing('card', { at: [TX + 0.1, 0.775, TZ - 0.2], yaw: 0.2, show: false, lift: 0.02, size: 0.15 });
    }
    k.mark('start', DOOR, 2.7, N); k.mark('door', DOOR, 2.9, SOUTH); k.mark('bath', -4.8, BD, E); k.mark('bathOut', -3.2, 1.4, E); k.mark('mid', 0.2, 0.4, -2.2); k.mark('near', -0.9, 0.6, 1.4); k.mark('near2', 0.3, 0.5, W);
    k.mark('window', WN, -2.9, N); k.mark('windowE', 3.3, WE, E); k.mark('byphoto', 2.9, 2.2, E); k.mark('seatA2', TX, TZ - 0.8, SOUTH); k.mark('g1', -2, -1.5, 0.8); k.mark('g2', 2.5, -1, -0.8); k.mark('pics', -2.3, 2.0, SOUTH);
    if (!bare) { k.mark('window', WN + 0.1, -2.95, N); k.mark('pics', -1.2, 2.1, SOUTH); }
    k.shot('wide', [3.5, 2.6, 3.0], [-1.5, 0.9, -1.5], { fov: 62 });
    k.shot('main', [-3.0, 2.3, -0.1], [2, 1, 1.5], { fov: 60 });
    scene(k, S => draw(S, bare));
  },
});

// A scrolled bracket under a beam, in the XY plane.
function corbel(b, x, y, s = 1, z = 0) {
  const pts = [[0, 0], [0.5, 0], [0.5, -0.06], [0.36, -0.1], [0.3, -0.2], [0.16, -0.26], [0.12, -0.4], [0.05, -0.5], [0, -0.55]].map(p => [x + p[0] * s, y + p[1]]);
  b.extrude(pts, 0.14, z - 0.07, { bev: 0.01 });
}
// A chest of drawers facing +z.
function chest(b, w, h, d, rows = 3, cols = 1, mat = 'woodDark') {
  b.use(mat); b.box(0, 0.12, 0, w, h - 0.15, d); b.box(0, h - 0.03, 0.01, w + 0.05, 0.03, d + 0.04);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), 0.02, 0.12, { r2: 0.035, n: 8 });
  const rh = (h - 0.2) / rows, cw = (w - 0.06) / cols;
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const x = -w / 2 + 0.03 + cw * (j + 0.5), y = 0.15 + i * rh;
    b.use(mat); b.box(x, y + 0.01, d / 2 + 0.008, cw - 0.02, rh - 0.02, 0.02);
    b.use('brass'); for (const s of cw > 0.6 ? [-0.25, 0.25] : [0]) b.ball(x + s * cw, y + rh / 2, d / 2 + 0.035, 0.016, { rows: 3, n: 6 });
  }
}
// A kitchen chair with a slatted back.
function chair(b) {
  b.use('oak');
  b.box(0, 0.42, 0, 0.42, 0.035, 0.42);
  for (const sx of [-1, 1]) { b.box(sx * 0.18, 0, 0.18, 0.04, 0.42, 0.04); b.beam([sx * 0.18, 0, -0.22], [sx * 0.18, 0.95, -0.24], 0.04); b.box(sx * 0.18, 0.15, -0.02, 0.02, 0.03, 0.4, { bev: 0 }); }
  b.box(0, 0.84, -0.235, 0.42, 0.11, 0.03); b.box(0, 0.56, -0.23, 0.36, 0.04, 0.025);
  for (const x of [-0.09, 0, 0.09]) b.box(x, 0.6, -0.232, 0.05, 0.24, 0.015, { bev: 0 });
}

async function draw(S, bare) {
  const b = S.b, r = S.r, g = bare ? 1.3 : 0.5;
  roomPalette(S, {
    wall: ['wallpaper', bare ? 0x5a6a64 : 0x4e6e66, { grime: g }], kwall: ['plaster', 0x6a8078, { grime: g + 0.3 }], floor: ['parquet', 0x6a4a30, { grime: g }], lino: ['terrazzo', 0x5e5c50, { grime: g }],
    lid: ['plaster', 0xa8a894, { grime: g }], trim: ['woodDark', { grime: g }], oak: ['wood', 0x7a5434], cab: ['woodPainted', 0x7a948a, { grime: 0.4 }],
    top: ['matte', 0x3a4440, { rough: 0.35 }], splash: ['tile', 0xb8b8a0, { scale: [2, 1] }], btile: ['tile', 0xa8b8b0, { scale: [2, 1] }], bfloor: ['tileWhite', 0x90988c],
    drape: ['fabric', 0x9a7a68, { side: 'double', sheen: 0.6, trans: 0.4 }], linen: ['fabric', 0x8a8672, { side: 'double' }], quilt: ['fabric', 0x7a5a3a, { side: 'double', sheen: 0.5 }],
    stuff: ['matte', 0xffffff, { rough: 0.5 }], enamel: ['enamel', 0xc8c4b0], rad: ['iron', 0x8a8a78, { metal: 0.3 }],
  });
  await Promise.all([loadFonts(), outside(S, { k: 0.7 }), S.surfaces({ tin: ['tin', 0.6, { alt: 'plaster', color: 0xb8b8a8, kind: 'paint', rough: 0.6, metal: 0.3 }] }), !bare && rugMat(S, 'rug', 0x807868)]);
  const stage = (kind, seed) => [kind, { filter: 'grayscale(1) contrast(1.25) brightness(.95)', over: (x, w, h) => { x.fillStyle = rad(x, w / 2, h * 0.4, h * 0.15, h * 0.7, 'rgba(0,0,0,0)', 'rgba(0,0,0,.75)'); x.fillRect(0, 0, w, h); if (seed) text(x, 'Always, E.', w * 0.62, h * 0.86, h * 0.09, { font: 'hand', italic: true, color: '#e8e0d0' }); } }];
  const A = await gallery(S, {
    dial: [128, 128, (x, w) => clockFace(x, w / 2, w / 2, w / 2 - 2, { time: [11, 20] })],
    ...(bare ? {} : {
      wed: [320, 400, 'couple'],
      emma: [256, 320, stage('emma', 1)], p1: [192, 240, stage('portrait#2')], p2: [192, 240, stage('portrait#4')], p3: [160, 200, stage('portrait#5')],
      land: [384, 256, 'painting#1'], flowers: [256, 256, 'painting#4'],
      poster: [256, 384, (x, w, h, r) => { aged(x, w, h, r, '#1c2a2a'); x.strokeStyle = '#c8a860'; x.lineWidth = 4; x.strokeRect(12, 12, w - 24, h - 24); text(x, 'THE', w / 2, 50, 22, { font: 'deco', color: '#c8a860' }); text(x, 'LIMBO', w / 2, 100, 64, { font: 'deco', color: '#e0c080', max: w - 50 }); text(x, 'ROOM', w / 2, 150, 40, { font: 'deco', color: '#e0c080' }); for (let i = 0; i < 9; i++) { x.strokeStyle = 'rgba(200,168,96,.5)'; x.lineWidth = 2; x.beginPath(); x.moveTo(w / 2, 290); x.lineTo(w / 2 + Math.cos(PI + i / 8 * PI) * 100, 290 + Math.sin(PI + i / 8 * PI) * 100); x.stroke(); } text(x, 'EMMA MURDOCH', w / 2, 320, 24, { font: 'geo', color: '#e8dcc0', max: w - 50 }); text(x, 'NIGHTLY', w / 2, 350, 16, { font: 'geo', color: '#c8a860', track: 6 }); }],
      music: [160, 200, (x, w, h, r) => { aged(x, w, h, r); for (let s = 0; s < 5; s++) { for (let i = 0; i < 5; i++) fill(x, '#444', 12, 24 + s * 34 + i * 4, w - 24, 1); for (let i = 0; i < 9; i++) disc(x, 22 + i * 14, 26 + s * 34 + r() * 14, 2.5, '#222'); } }],
      card: [128, 80, (x, w, h, r) => { aged(x, w, h, r, '#e8e0cc'); text(x, 'DR. D. P. SCHREBER', w / 2, 30, 12, { font: 'serif', color: '#222', max: w - 16 }); fill(x, '#555', 30, 48, 68, 2); fill(x, '#555', 40, 58, 48, 2); }],
      cal: [128, 176, (x, w, h, r) => { aged(x, w, h, r); fill(x, '#3a5a50', 0, 0, w, 60); for (let i = 0; i < 30; i++) fill(x, '#555', 10 + (i % 7) * 16, 75 + Math.floor(i / 7) * 18, 10, 10); }],
    }),
  });

  // ---------------------------------------------------------------- shell
  const holes = { n: [hole(R, 'n', WN, 1.4, 0.85, 2.65)], e: [hole(R, 'e', WE, 1.3, 0.85, 2.65)], w: [hole(R, 'w', BD, 1.0, 0, 2.2)] };
  b.shade = roomShade(R, H, 0.4);
  b.use('floor'); floorPatch(b, [R[0], BEAM, R[2], R[3]]); floorPatch(b, [0.1, R[1], R[2], BEAM]);
  b.use('lino'); floorPatch(b, [R[0], R[1], 0.1, BEAM]);
  b.use('brass'); b.box(-1.95, 0, BEAM, 4.1, 0.008, 0.04, { bev: 0 }); b.box(0.1, 0, -1.62, 0.04, 0.008, 3.75, { bev: 0 });
  b.use('lid'); ceilPatch(b, [R[0], BEAM, R[2], R[3]], H); ceilPatch(b, [0.1, R[1], R[2], BEAM], H);
  b.use('tin'); ceilPatch(b, [R[0], R[1], 0.1, BEAM], H - 0.02);
  shell(b, R, H, holes, { wall: 'wall', trim: 'trim', skirt: 0.2, cornice: 0.22, corniceMat: 'lid', rail: 2.75, depth: 0.2 });
  b.shade = null;
  // the kitchen walls are painted over
  b.use('kwall');
  onWall(b, R, 'n', () => { const a = -4, c = 0.1, w0 = WN - 0.7, w1 = WN + 0.7; b.wallf(a, 0.004, w0, 0.004, 0, 2.98); b.wallf(w1, 0.004, c, 0.004, 0, 2.98); b.wallf(w0, 0.004, w1, 0.004, 0, 0.85); b.wallf(w0, 0.004, w1, 0.004, 2.65, 2.98); });
  onWall(b, R, 'w', () => b.wallf(-BEAM, 0.004, 3.5, 0.004, 0, 2.98));
  // beams on brackets frame the kitchen
  b.use('lid');
  b.box(-1.95, H - 0.3, BEAM, 4.1, 0.3, 0.24); b.box(0.1, H - 0.3, (R[1] + BEAM) / 2, 0.24, 0.3, BEAM - R[1]);
  b.mould([[R[0], BEAM + 0.12], [0.22, BEAM + 0.12], [0.22, R[1]]], H - 0.3, SEC.cap(0.08, 0.04));
  corbel(b, R[0], H - 0.3, 1, BEAM);
  b.at(0.1, 0, R[1], -PI / 2, () => corbel(b, 0, H - 0.3, 1));
  b.box(0.1, H - 0.42, BEAM, 0.34, 0.12, 0.34); b.lathe(0.1, H - 0.6, BEAM, [[0, 0], [0.06, 0.06], [0.04, 0.1], [0.12, 0.18]], { n: 12 });
  b.use('lid'); rose(b, 1.2, H, 1.4, 0.35);

  // windows
  let wn, we;
  onWall(b, R, 'n', () => { wn = windowIn(b, WN, 1.4, 0.85, 2.65, { view: false, frame: 'cab', nx: 2, ny: 2, blinds: bare ? 0 : 0.3, drapes: !bare, cw: 0.4, bot: 0.75, open: 1.05, tie: 0.3 }); radiator(b, WN, 0.14, 0.9, 0.6, 'rad'); });
  onWall(b, R, 'e', () => { we = windowIn(b, wu(R, 'e', WE), 1.3, 0.85, 2.65, { frame: 'trim', nx: 2, ny: 2, blinds: bare ? 0.85 : 0.55, drapes: !bare, cw: 0.45, bot: 0.05, valance: true }); radiator(b, wu(R, 'e', WE), 0.14, 0.8, 0.6, 'rad'); });
  street(S, b);

  // doors
  onWall(b, R, 's', () => {
    const x = wu(R, 's', DOOR); shutDoor(b, x, 0.95, 2.15, { mat: 'trim' });
    b.use('brass'); b.hoop(x, 1.55, 0.05, 0.012, 0.006, { n: 8, m: 4 }); b.box(x + 0.38, 1.4, 0.05, 0.1, 0.05, 0.02);
    lightSwitch(b, x - 0.75); vent(b, wu(R, 's', -3.2), 2.45);
  });
  // the bathroom door stands open against the wall
  b.at(-4.22, 0, BD + 0.5, PI + 0.12, () => b.at(0.48, 0, 0, 0, () => leaf(b, 0.96, 2.15, { mat: 'trim' })));
  b.use('trim'); b.box(-4.1, -0.02, BD, 0.3, 0.03, 1.0);

  bathroom(S, b, bare);
  if (bare) emptied(S, b, A); else lived(S, b, A);

  // ---------------------------------------------------------------- light
  if (bare) {
    windowLight(S, we, { gobo: 'blinds', slats: 14, color: 0x90b0c8, intensity: 260, beam: 0.3, side: 0.3, drop: 0.45, len: 6 });
    windowLight(S, wn, { color: 0x80a0b8, intensity: 160, beam: 0.25, side: -0.3, drop: 0.5, shadow: false });
    S.light(-5.2, 2.3, BD, { color: 0xa0c8d8, intensity: 10, range: 6 });
    S.emit('motes', 1.5, 1.4, 0.5, { size: 3 });
    S.faceLight({ i: 2.5, color: 0xb0c8e0 });
  } else {
    windowLight(S, wn, { color: 0x90b8c0, intensity: 110, beam: 0.12, side: 0.25, drop: 0.6, len: 4 });
    windowLight(S, we, { gobo: 'blinds', slats: 10, color: 0x90b0c0, intensity: 90, beam: 0.12, side: -0.2, drop: 0.5, shadow: false, min: 1 });
    S.faceLight({ i: 2.2, color: 0xffd8b0, when: g => g.cam.shot?.face !== false });
  }
}

// What lies below the north window.
function street(S, b) {
  const [cx, cy, cz] = STREET.car, r = S.r;
  S.palette({ road: ['asphalt', 0x2a2c2c, { wet: 0.8 }], kerb: ['paving', 0x4a4a48, { wet: 0.6 }], opp: ['brickDark', 0x3a3430] });
  b.use('road'); b.flat(WN, cy, -12, 44, 18);
  b.use('kerb'); b.box(WN, cy, -6.0, 44, 0.15, 4.6); b.box(WN, cy, -18.5, 44, 0.15, 3);
  b.glow(0x807860, 0.15); for (let i = -6; i < 6; i++) b.flat(WN + i * 3.5, cy + 0.01, -13.2, 1.8, 0.12);
  // our own front, seen from within the reveal
  b.use('opp'); b.wallf(WN - 20, -3.75, WN - 0.7, -3.75, cy, 8); b.wallf(WN + 0.7, -3.75, WN + 20, -3.75, cy, 8); b.wallf(WN - 0.7, -3.75, WN + 0.7, -3.75, cy, 0.85); b.wallf(WN - 0.7, -3.75, WN + 0.7, -3.75, 2.65, 8);
  b.use('outside'); b.face(WN, 6, -20, 44, 20, { uv: [0, 0.1, 1, 0.8] });
  for (const s of [-1, 1]) { b.at(WN + s * 22, 0, -12, -s * PI / 2, () => b.face(0, 4, 0, 18, 24, { uv: [0.2, 0, 0.6, 1] })); }
  b.glow(0x05080a, 1); b.flat(WN, 16, -12, 44, 18, { down: true });
  // a lamp on the kerb
  for (const lx of [cx - 7, cx + 8]) {
    b.use('iron'); b.cyl(lx, cy, -8, 0.07, 4.5, { n: 8 }); b.tube(q3([lx, cy + 4.5, -8], [lx, cy + 5, -8.4], [lx, cy + 4.8, -9.2], 5), 0.04);
    b.glow(0xffc080, 4); b.ball(lx, cy + 4.7, -9.2, 0.16, { rows: 4 });
    S.halo(lx, cy + 4.7, -9.2, 1.6, 0xffb870, 0.5);
    S.spill(lx, cy + 0.02, -11, 12, 10, 0xffb870, 0.16);
  }
  // the houses opposite
  b.use('opp'); b.wallf(WN - 22, -19.9, WN + 22, -19.9, cy, cy + 3.2);
  for (let i = -5; i <= 5; i++) if (r() < 0.6) { b.glow(r.pick([0xffb060, 0xffd090, 0xc08040]), 0.5 + r() * 0.6); b.face(WN + i * 3.6, cy + 1.6, -19.85, 2.4, 1.8); }
  // the car that waited
  const car = S.node('car');
  S.spill(0, 0.03, 4.5, 2.6, 5, 0xffe0b0, 0.35, { parent: car });
  S.spill(0, 0.02, 0, 9, 10, 0xffb870, 0.2, { parent: car });
  const cl = S.light(-1.5, 4, 0, { color: 0xffc890, intensity: 90, range: 10, parent: car, min: 1 });
  const ct = S.thing('car'); S.on(() => { cl.obj.visible = ct.show; });
}

function bathroom(S, b, bare) {
  shell(b, BATH, 2.9, { e: [hole(BATH, 'e', BD, 1.0, 0, 2.2, 0)] }, { wall: 'kwall', dado: ['btile', 1.5], floor: 'bfloor', ceil: 'lid', depth: 0 });
  onWall(b, BATH, 'e', () => { b.use('trim'); casing(b, wu(BATH, 'e', BD), 1.0, 0, 2.2, { depth: 0 }); });
  for (const s of ['n', 's', 'w']) onWall(b, BATH, s, L => { b.use('top'); run(b, L, 1.5, SEC.rail(0.05, 0.02)); });
  S.prop('sink', -6.4, 0, 1.6, E); S.prop('bathtub', -5.4, 0, 0.75, E); S.prop('toilet', -6.3, 0, 2.55, E);
  S.prop('wallMirror', -6.69, 1.25, 1.6, E, { reflect: false });
  b.use('chrome'); b.rod([-6.6, 2.0, 1.2], [-4.4, 2.0, 1.2], 0.012);
  if (!bare) {
    b.use('linen'); drape(b, -6.2, 0.5, 1.2, 0.7, 1.48, { folds: 6 });
    onWall(b, BATH, 's', () => { b.use('chrome'); b.rod([-0.5, 1.2, 0.08], [0.3, 1.2, 0.08], 0.012); b.use('quilt'); drape(b, -0.1, 0.7, 0.1, 0.5, 0.52, { folds: 4, amp: 0.02 }); });
    S.prop('mat', -5.6, 0, 1.6, 0.2, { min: 1 });
    b.glow(0xffe8c8, 2.5); b.ball(-5.4, 2.8, 1.6, 0.12, { rows: 4 });
    S.light(-5.3, 2.5, 1.6, { color: 0xffe0c0, intensity: 6, range: 6 });
  } else { b.glow(0xc0e0ff, 2); b.ball(-5.4, 2.8, 1.6, 0.06, { rows: 4 }); }
}

// ---------------------------------------------------------------- furnished
function lived(S, b, A) {
  const r = S.r;
  // kitchen run along the west wall
  onWall(b, R, 'w', () => {
    const x = wu(R, 'w', -1.95), w = 1.7;
    b.use('cab'); b.box(x, 0.1, 0.28, w, 0.76, 0.56); b.use('void'); b.box(x, 0, 0.25, w, 0.1, 0.5, { bev: 0 });
    for (let i = 0; i < 4; i++) { const cx = x - w / 2 + (i + 0.5) * w / 4; b.use('cab'); b.box(cx, 0.7, 0.57, 0.4, 0.13, 0.02); b.box(cx, 0.13, 0.57, 0.4, 0.54, 0.02); panel(b, cx, 0.2, 0.58, 0.28, 0.4, 0.01); b.use('chrome'); b.box(cx, 0.76, 0.595, 0.12, 0.015, 0.02); b.box(cx + (i % 2 ? -0.17 : 0.17), 0.5, 0.595, 0.015, 0.1, 0.02); }
    b.use('top'); b.box(x, 0.86, 0.31, w + 0.02, 0.04, 0.62);
    b.use('splash'); b.face(x - 0.4, 1.2, 0.01, w + 0.8, 0.6, { uv: [0, 0, w + 0.8, 0.6] });
    // sink and tap
    b.use('enamel'); b.box(x - 0.3, 0.9, 0.32, 0.6, 0.02, 0.45); b.use('top'); b.box(x - 0.3, 0.921, 0.33, 0.48, 0.002, 0.34, { bev: 0 });
    b.use('chrome'); b.tube([[x - 0.3, 0.92, 0.1], [x - 0.3, 1.15, 0.1], [x - 0.3, 1.15, 0.25], [x - 0.3, 1.1, 0.27]], 0.014, { bend: 0.05 }); for (const s of [-1, 1]) b.cyl(x - 0.3 + s * 0.1, 0.92, 0.1, 0.02, 0.06, { n: 8 });
    // cupboards above
    b.use('cab'); b.box(x, 1.5, 0.17, w, 0.8, 0.34); b.box(x, 2.3, 0.19, w + 0.06, 0.05, 0.38);
    for (let i = 0; i < 4; i++) { const cx = x - w / 2 + (i + 0.5) * w / 4; b.use('cab'); b.box(cx, 1.53, 0.35, 0.4, 0.74, 0.02); panel(b, cx, 1.62, 0.36, 0.28, 0.56, 0.01); b.use('chrome'); b.box(cx + (i % 2 ? -0.17 : 0.17), 1.6, 0.375, 0.015, 0.1, 0.02); }
    b.glow(0xffe0b0, 1.5); b.box(x, 1.48, 0.25, 1.2, 0.02, 0.04, { bev: 0 });
    // things on the counter
    b.use('stuff');
    for (let i = 0; i < 3; i++) { b.tint([0xc8b890, 0x8a3a2a, 0x4a6a5a][i]); jar(b, x + 0.3 + i * 0.16, 0.9, 0.12, 0.22 - i * 0.04, 0.065); }
    b.tint(0x2a4a2a); bottle(b, x + 0.15, 0.9, 0.15); b.tint(0xd8d0c0); bottle(b, x + 0.75, 0.9, 0.35, 0.24); b.grey(1);
    b.use('porcelain'); for (let i = 0; i < 4; i++) plate(b, x + 0.45, 0.9 + i * 0.015, 0.38); cup(b, x - 0.75, 0.9, 0.4); cup(b, x + 0.1, 0.9, 0.45);
    b.use('oak'); b.box(x + 0.05, 0.9, 0.3, 0.25, 0.02, 0.35, { yaw: 0.2 });
    b.use('linen'); drape(b, x - 0.3, 0.5, 0.62, 0.3, 0.3, { folds: 3, amp: 0.015 });
    // shelf over the stove
    const sx = wu(R, 'w', -0.6);
    b.use('oak'); b.box(sx, 1.6, 0.13, 0.8, 0.03, 0.26);
    b.use('stuff'); for (let i = 0; i < 6; i++) { b.tint(r.pick([0x8a6a3a, 0x6a2a20, 0xb8a888, 0x3a5a4a])); if (i % 2) jar(b, sx - 0.32 + i * 0.13, 1.63, 0.13, 0.1 + r() * 0.08); else bottle(b, sx - 0.32 + i * 0.13, 1.63, 0.13, 0.22); } b.grey(1);
    b.use('chrome'); b.rod([sx - 0.35, 1.4, 0.04], [sx + 0.35, 1.4, 0.04], 0.01);
    for (let i = 0; i < 4; i++) { b.use(i % 2 ? 'copper' : 'iron'); const px = sx - 0.27 + i * 0.18; b.box(px, 1.25, 0.05, 0.02, 0.15, 0.01, { bev: 0 }); b.rod([px, 1.18, 0.03], [px, 1.18, 0.08], 0.08, { bottom: true, n: 12 }); }
    // bookshelf by the sofa
    shelves(b, wu(R, 'w', 3.0), 0.8, 1.9, 0.32, 5, (cx, y, z, ww, gap, i) => { b.use('stuff'); if (i === 2) { books(b, cx - 0.2, y, z, 0.4, r); b.tint(0x3a6a6a); b.lathe(cx + 0.2, y, z, [[0.05, 0], [0.1, 0.1], [0.04, 0.22], [0.06, 0.26]], { n: 12 }); b.grey(1); } else books(b, cx, y, z, ww, r); }, { mat: 'trim' });
  });
  S.prop('stove', -3.65, 0, -0.7, E); S.prop('fridge', -3.6, 0, -3.15, E);
  // kettle
  b.use('chrome'); b.lathe(-3.6, 0.91, -0.6, [[0.1, 0], [0.11, 0.06], [0.07, 0.14], [0.02, 0.16], [0, 0.18]], { n: 14 }); b.tube([[-3.5, 0.96, -0.6], [-3.45, 1.04, -0.6]], 0.015); b.use('rubber'); b.tube(q3([-3.66, 1.05, -0.6], [-3.6, 1.2, -0.6], [-3.54, 1.05, -0.6], 6), 0.01);

  onWall(b, R, 'n', () => {
    // clock and calendar
    b.use('cab'); framed(b, A.mat, A.uv('dial'), -2.35, 1.95, 0.01, 0.34, 0.34, { t: 0.03 });
    b.use(A.mat); b.face(-2.35, 1.35, 0.012, 0.26, 0.36, { uv: A.uv('cal') });
    hang(b, A, 'land', 2.95, 1.85, 1.0, { frame: 'trim', t: 0.05 });
  });

  // the table
  b.at(TX, 0, TZ, 0, () => {
    b.use('oak'); b.cyl(0, 0.73, 0, 0.5, 0.035, { n: 28, bottom: true }); b.lathe(0, 0, 0, [[0.3, 0], [0.3, 0.04], [0.08, 0.12], [0.06, 0.4], [0.09, 0.5], [0.06, 0.73]], { n: 14 });
    b.use('linen'); b.disc(0, 0.77, 0, 0.51, 28);
    b.grid(b.seg(56, 16), 3, (u, v) => { const a = u * TAU, f = Math.sin(a * 14), k = 1 - v, rr = 0.51 + k * (0.03 + f * 0.02); return [Math.sin(a) * rr, 0.77 - k * 0.25, Math.cos(a) * rr, 0.85 + 0.15 * f, u * 3, v * 0.25]; });
    b.use('porcelain'); for (const [x, z] of [[-0.15, -0.3], [0.3, 0.1]]) { plate(b, x, 0.772, z, 0.07); cup(b, x, 0.78, z); }
    b.use('stuff'); b.tint(0x6a2a20); b.lathe(-0.2, 0.772, 0.15, [[0.06, 0], [0.1, 0.06], [0.08, 0.12], [0.03, 0.14], [0.01, 0.17], [0, 0.17]], { n: 14 }); b.tube([[-0.12, 0.82, 0.15], [-0.05, 0.9, 0.15]], 0.015); b.grey(1);
  });
  for (const [x, z, y] of [[TX, TZ - 0.8, SOUTH], [TX + 0.8, TZ, W], [TX - 0.8, TZ + 0.05, E + 0.15]]) b.at(x, 0, z, y, () => chair(b));
  S.prop('vase', TX - 0.32, 0.772, TZ - 0.05, 0, { s: 0.7 }); S.prop('ashtray', TX + 0.15, 0.772, TZ + 0.28, 0, { min: 1 });
  S.into('card', q => { q.use(A.mat); q.flat(0, 0.004, 0, 0.13, 0.08, { uv: A.uv('card') }); }, { shadow: false });
  const pl = pendant(b, TX, H, TZ, 1.15, { mat: 'cab', r: 0.24, glow: 0xffd8a0, k: 4 });
  S.light(pl[0], pl[1] - 0.05, pl[2], { target: [TX, 0, TZ], color: 0xffcc90, intensity: 12, range: 7, angle: 1.0, penumbra: 0.7, shadow: true, priority: 2 });
  S.light(TX, 2.3, TZ, { color: 0xffc890, intensity: 3, range: 5, min: 1 });
  S.halo(pl[0], pl[1], pl[2], 0.5, 0xffc080, 0.3);
  S.light(-3.3, 1.4, -2.0, { color: 0xffd8a8, intensity: 3, range: 3, min: 1 });

  // sleeping corner
  S.prop('bed', 2.95, 0, -2.4, SOUTH, { variant: 'plain', color: 0x7a5a3a });
  b.at(1.85, 0, -3.25, 0, () => chest(b, 0.48, 0.62, 0.4, 2));
  const bl = tableLamp(b, 1.8, 0.62, -3.3, { s: 0.9 });
  S.light(bl[0], bl[1], bl[2] + 0.15, { color: 0xffb870, intensity: 5, range: 5 }); S.halo(bl[0], bl[1], bl[2], 0.4, 0xffb060, 0.25);
  S.prop('books', 1.95, 0.62, -3.15, 0.3, { min: 1, s: 0.7 });
  S.prop('wardrobe', 0.85, 0, -3.18, SOUTH);
  S.prop('hatbox', 0.8, 2.0, -3.18, 0.3, { min: 1 });
  S.prop('slippers', 2.0, 0, -2.2, 1.2, { min: 1 });

  // sitting corner
  rug(b, 0.2, 1.2, 3.0, 2.1);
  S.prop('sofa', -1.2, 0, 3.0, N, { color: 0x6a5a3a });
  S.prop('armchair', 1.5, 0, -1.6, -1.2, { color: 0x7a3a2a });
  b.use('brass'); b.lathe(-2.6, 0, 3.1, [[0.16, 0], [0.15, 0.03], [0.02, 0.08], [0.015, 1.35]], { n: 12 });
  const fl = tableLamp(b, -2.6, 1.1, 3.1, { s: 1.3 });
  S.light(fl[0], fl[1] + 0.1, fl[2] - 0.2, { color: 0xffb870, intensity: 9, range: 7 }); S.halo(fl[0], fl[1], fl[2], 0.6, 0xffb060, 0.3);
  S.prop('coatRack', 2.6, 0, 3.15, 0.4);
  S.prop('plant', 3.6, 0, -0.75, 0, { min: 1, s: 0.8 });
  S.prop('shoes', 2.3, 0, 3.25, 2.8, { variant: 'heels', min: 1 });

  onWall(b, R, 's', () => {
    const x = wu(R, 's', -1.2);
    hang(b, A, 'emma', x, 1.75, 0.42, { gilt: true, t: 0.05 });
    hang(b, A, 'p1', x - 0.62, 1.85, 0.3, { frame: 'trim' }); hang(b, A, 'p2', x + 0.62, 1.85, 0.3, { frame: 'trim' });
    hang(b, A, 'p3', x - 0.6, 1.35, 0.2, { frame: 'brass', t: 0.02 }); hang(b, A, 'music', x + 0.62, 1.36, 0.22, { frame: 'trim', t: 0.02 });
    hang(b, A, 'poster', wu(R, 's', 0.35), 1.65, 0.5, { frame: 'trim', t: 0.03 });
    const p = sconce(b, wu(R, 's', 2.4), 1.8);
    S.light(p[0], p[1], p[2] - 0.2, { color: 0xffc080, intensity: 5, range: 5 }); S.halo(p[0], p[1], p[2], 0.35, 0xffc080, 0.25);
  });
  onWall(b, R, 'w', () => {
    const p = sconce(b, wu(R, 'w', 2.25), 2.2);
    S.light(p[0] + 0.2, p[1], p[2], { color: 0xffc080, intensity: 5, range: 5, min: 1 }); S.halo(p[0], p[1], p[2], 0.35, 0xffc080, 0.25);
  });

  // the dresser with the wedding photograph
  b.at(3.72, 0, 2.45, W, () => {
    chest(b, 1.3, TOP, 0.5, 3, 2);
    b.use('linen'); b.flat(0, TOP + 0.003, 0, 1.0, 0.32);
    b.use('trim'); b.box(0.5, TOP, -0.1, 0.16, 0.08, 0.12); b.use('brass'); b.box(0.5, TOP + 0.04, -0.038, 0.03, 0.02, 0.005);
  });
  S.prop('radio', -3.8, 1.93, 3.0, E, { variant: 'cathedral', min: 1 });
  S.into('photo', q => {
    q.at(0, 0, 0, 0, () => { framed(q, A.mat, A.uv('wed'), 0, 0.17, -0.01, 0.22, 0.275, { frame: 'brass', t: 0.025, d: 0.025 }); q.use('trim'); q.box(0, 0.01, -0.015, 0.26, 0.32, 0.01, { bev: 0 }); }, -0.15);
    q.use('trim'); q.beam([0, 0.2, -0.05], [0, 0, -0.13], 0.04, 0.01);
  });
  onWall(b, R, 'e', () => {
    hang(b, A, 'flowers', wu(R, 'e', 2.45), 1.75, 0.6, { gilt: true, t: 0.06 });
    const p = sconce(b, wu(R, 'e', 1.6), 1.75);
    S.light(p[0] - 0.3, p[1] - 0.2, p[2] + 0.3, { color: 0xffc890, intensity: 4, range: 4 }); S.halo(p[0], p[1], p[2], 0.35, 0xffc080, 0.25);
  });
  const cl = bowlLight(b, 1.2, H - 0.03, 1.4, { r: 0.22, drop: 0.35, k: 1.2 });
  S.light(cl[0], cl[1] - 0.1, cl[2], { color: 0xffd0a0, intensity: 7, range: 8 });
  S.prop('newspaper', -0.8, 0.46, 2.95, 0.4, { min: 2 });
  S.prop('bookpile', -3.4, 0, 3.2, 0.3, { min: 1 });
  wearRoom(S, R, H, { floor: 4, walls: 3, a: 0.4, kinds: ['scuff', 'stain'], wallKinds: ['stain', 'crack'] });
}

// ---------------------------------------------------------------- stripped
function emptied(S, b, A) {
  const r = S.r;
  // paler patches where pictures and furniture stood
  S.def('ghost', S.paint(S.tex(64, 64, (x, w, h) => { x.filter = 'blur(3px)'; fill(x, 'rgba(190,200,180,.5)', 6, 6, w - 12, h - 12); }), { alpha: true, opacity: 0.22, rough: 0.9 }));
  const mark = (s, c, y, w, h, hook = true) => onWall(b, R, s, () => { const x = wu(R, s, c); b.use('ghost'); b.face(x, y, 0.008, w, h, { uv: [0, 0, 1, 1] }); if (hook) { b.use('iron'); b.box(x, y + h / 2 - 0.08, 0.015, 0.01, 0.02, 0.03, { bev: 0 }); } });
  mark('s', -1.2, 1.75, 0.55, 0.65); mark('s', -0.58, 1.85, 0.4, 0.48); mark('s', -1.82, 1.85, 0.4, 0.48); mark('s', 0.35, 1.65, 0.6, 0.85); mark('s', -1.2, 0.5, 2.0, 0.8, false);
  mark('n', 2.95, 1.85, 1.15, 0.8); mark('n', 0.85, 1.05, 1.25, 2.0, false); mark('n', 2.95, 0.6, 1.6, 1.0, false); mark('e', 2.45, 1.75, 0.75, 0.75); mark('e', 2.45, 0.5, 1.35, 0.9, false);
  mark('w', -2.0, 1.9, 1.85, 0.85, false); mark('w', 2.85, 1.0, 0.95, 1.9, false);
  onWall(b, R, 'w', () => {
    const x = wu(R, 'w', -2.0);
    b.use('splash'); b.face(x - 0.4, 1.2, 0.01, 2.6, 0.6, { uv: [0, 0, 2.6, 0.6] });
    b.use('copper'); for (const s of [-0.1, 0.1]) b.rod([x - 0.3 + s, 0.55, 0], [x - 0.3 + s, 0.55, 0.12], 0.012);
    b.use('iron'); b.rod([x - 0.3, 0.45, 0], [x - 0.3, 0.45, 0.15], 0.025);
    b.use('rubber'); b.tube(q3([x + 0.5, 2.0, 0.01], [x + 0.6, 1.5, 0.1], [x + 0.45, 1.3, 0.05], 6), 0.006);
  });
  // curtain poles left behind
  onWall(b, R, 'n', () => { b.use('brass'); b.rod([WN - 1.1, 2.88, 0.12], [WN + 1.1, 2.88, 0.12], 0.018); });
  // dust shadows on the floor
  for (const [x, z, s] of [[2.9, -2.3, 2.2], [-1.2, 2.9, 2], [0.2, 1.2, 2.6], [TX, TZ, 1.4]]) S.decal('stain', x, 0.005, z, s, { opacity: 0.6 });
  wearRoom(S, R, H, { floor: 10, walls: 10, a: 0.7 });
  b.use('paper'); sheets(b, -2.6, 0, 2.4, 0.6, 5, r); sheets(b, 3.0, 0, -2.6, 0.5, 4, r);
  S.prop('newspaper', 3.2, 0, 2.6, 0.7, { min: 1 }); S.prop('scraps', -3.2, 0, -2.6, 0, { min: 1 });
  // a bare bulb swinging
  const sw = S.part(q => { q.use('rubber'); q.cyl(0, -0.7, 0, 0.006, 0.7, { n: 4 }); q.use('brass'); q.cyl(0, -0.74, 0, 0.018, 0.05, { n: 8 }); q.glow(0xffe0b0, 5); q.ball(0, -0.78, 0, 0.035, { rows: 5 }); }, { at: [0.4, H, 0.6], shadow: false });
  const L = S.light(0.4, H - 0.85, 0.6, { color: 0xffd8a8, intensity: 7, range: 8, dynamic: true, flicker: 0.08 });
  S.on((dt, t) => { const a = Math.sin(t * 1.7) * 0.08 * S.motion; sw.rotation.z = a; L.obj.position.set(0.4 + Math.sin(a) * 0.85, H - 0.85, 0.6); });
}

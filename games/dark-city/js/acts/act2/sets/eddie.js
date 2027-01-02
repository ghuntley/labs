// Walenski's home: Kate's tidy front room, and behind a locked door the attic Eddie has covered in scrawl.
import { scene } from '../lib/scene.js';
import { block, room, hold, hole, u as wu } from '../lib/plan.js';
import { roomPalette, gallery, image, hang, rugMat, rug, roomShade, floorPatch, ceilPatch, outside, windowIn, windowLight, shutDoor, leaf, radiator, sconce, lightSwitch, crate, wearRoom } from '../lib/room.js';
import { casing, shell, onWall, books, sheets, TAU, PI } from '../lib/parts.js';
import { loadFonts, FONT, fill, rad, disc, ring, blotches, speckle, streaks, vignette, aged, spiral, scrawl, columns } from '../lib/paint.js';
import { N, S as SOUTH, E, W } from '../../../sets/common.js';
import { rng } from '../../../core/util.js';

const FRONT = [-3, 0.1, 3, 4], DEN = [-2.6, -5.2, 2.6, -0.1], H = 2.9;
const KNEE = 1.9, RIDGE = 1.3, TOP = 3.1; // the attic: knee walls, then slopes up to a flat crown
const LAMP = [1.2, 0.42, -3.3];

export default base => ({
  ...base,
  mats: ['wallpaper', 'carpetWorn', 'floorboards', 'woodDark', 'plasterWorn'],
  props: ['sofa', 'tableRound', 'bedSingle', 'armchair', 'fireplace'],
  env: { probe: [0, 1.5, -2.5] },
  lookOpts: { lampCast: 0.5, lampCol: [1, 0.8, 0.45], haze: 0.5, vol: 0.8, exposure: 1.1, olive: 0.8, amb: [0.09, 0.09, 0.06] },
  build(k) {
    k.world.ground = 0;
    room(k, FRONT, H, { n: [[0, 1.0, 2.15]] }, { t: 0.2 });
    room(k, DEN, TOP, { s: false });
    k.bounds = [-3.3, 0, -5.5, 3.3, 3.3, 4.3];
    k.thing('door', { at: [0, 0, 0], yaw: SOUTH, solid: [1.0, 2.15, 0.2], solidWhen: 'off', lift: 1.2, size: 0.8 });
    k.thing('spin', { at: [0, TOP, -2.6] });
    hold(k, 'sofa', -2.5, 2.2, E); hold(k, 'tableRound', 2.1, 2.6); block(k, -2.6, 0, 3.6, 0.35, 1.5, 0.35); hold(k, 'armchair', 2.3, 1.0, -1.2);
    block(k, -2.6, 0, 0.4, 0.45, 0.65, 0.4);
    // the den
    hold(k, 'bedSingle', 1.95, -4.1, SOUTH);
    block(k, 2.35, 0, -0.75, 0.5, 1.3, 1.0);            // hearth
    block(k, -2.3, 0, -3.0, 0.5, 0.8, 0.9);             // desk
    hold(k, 'filing', -2.3, -0.6, E);
    block(k, LAMP[0], 0, LAMP[2], 0.4, 0.42, 0.4);
    k.mark('start', 0.5, 3.2, N); k.mark('kate', -1.2, 1.6, 0.8); k.mark('atDoor', 0, 0.8, N); k.mark('in', 0, -1, N); k.mark('eddie', -1.2, -4.75, N); k.mark('eddie2', -0.5, -3.1, 0.3);
    k.mark('wallN', 0.5, -4.5, N); k.mark('wallE', 1.9, -2.2, E); k.mark('wallW', -1.9, -1.7, W);
    k.shot('wide', [2.0, 2.0, -0.5], [-1.2, 1.1, -4.4], { fov: 66 });
    k.shot('spin', [0, 1.3, -2.6], [0, TOP, -2.62], { fov: 80 });
    scene(k, S => draw(S));
  },
});

// ---------------------------------------------------------------- Eddie's hand
const INK = ['40,55,110', '35,45,90', '55,70,130', '40,40,55', '70,55,45'];
const WORDS = ['WHY', 'NO EXIT', 'REMEMBER', 'WHO AM I', 'MIDNIGHT', '12:00', 'THEY WATCH', 'NOT REAL', 'WHERE', 'SHELL BEACH', 'AGAIN', 'CIRCLES', 'NO WAY OUT', 'SLEEP', 'WHO?', 'DREAMING'];

// Capitals scrawled in chalk, each letter its own way.
function hand(x, s, cx, cy, size, r, o = {}) {
  x.save(); x.translate(cx, cy); x.rotate(o.rot || 0);
  x.font = `${o.weight || 'bold'} ${size}px ${o.font || FONT.hand}`; x.textBaseline = 'middle'; x.textAlign = 'center'; x.lineJoin = 'round'; x.lineCap = 'round';
  const adv = [...s].map(c => x.measureText(c).width * (o.track || 1.05)), L = adv.reduce((a, b) => a + b, 0);
  let px = -L / 2;
  [...s].forEach((c, i) => {
    const m = px + adv[i] / 2; px += adv[i];
    const arc = o.arc ? (m / L) * o.arc : 0, y = o.arc ? (m / L) ** 2 * size * 2.5 * Math.sign(o.arc) : 0;
    x.save(); x.translate(m, y + (r() - 0.5) * size * 0.12); x.rotate(arc + (r() - 0.5) * 0.18); x.scale(0.85 + r() * 0.2, 1 + r() * 0.25);
    for (let k = 0; k < 3; k++) { x.strokeStyle = `rgba(${o.c || INK[0]},${(o.a || 0.8) * (k ? 0.4 : 0.8)})`; x.lineWidth = size * (o.lw || 0.045); x.strokeText(c, (r() - 0.5) * size * 0.06, (r() - 0.5) * size * 0.06); }
    x.fillStyle = `rgba(${o.c || INK[0]},${(o.a || 0.8) * 0.35})`; x.fillText(c, 0, 0);
    x.restore();
  });
  x.restore();
}
function coil(x, cx, cy, R, r, o = {}) {
  const c = o.c || r.pick(INK), turns = o.turns || 3 + r() * 4, ph = r() * 6, dir = r() < 0.5 ? 1 : -1;
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (let k = 0; k < (o.passes || 2); k++) { x.strokeStyle = `rgba(${c},${(o.a || 0.7) * (k ? 0.45 : 1)})`; x.lineWidth = (o.lw || Math.max(1.5, R * 0.04)) * (k ? 0.6 : 1); spiral(x, cx + k * R * 0.02, cy + k * R * 0.015, R * (1 - k * 0.03), turns, { ph, dir, wob: R * 0.04, r, sq: o.sq || 0.9 + r() * 0.15 }); }
}
function stroke(x, pts, c, lw, r, passes = 2) {
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (let k = 0; k < passes; k++) { x.strokeStyle = c; x.lineWidth = lw * (k ? 0.6 : 1); x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0] + (r() - 0.5) * lw, p[1] + (r() - 0.5) * lw)); x.stroke(); }
}
// A tall figure in a long coat and hat.
function figure(x, cx, by, h, r, c = '20,22,35') {
  const w = h * 0.16;
  x.fillStyle = `rgba(${c},.6)`; x.beginPath(); x.moveTo(cx - w * 0.7, by - h * 0.8); x.lineTo(cx + w * 0.7, by - h * 0.8); x.lineTo(cx + w * 1.1, by - h * 0.08); x.lineTo(cx - w * 1.1, by - h * 0.08); x.fill();
  for (let i = 0; i < 14; i++) { const t = r() * 2 - 1; stroke(x, [[cx + t * w * 0.7, by - h * 0.8], [cx + t * w * 1.15, by - h * (0.05 + r() * 0.1)]], `rgba(${c},.5)`, h * 0.02, r, 1); }
  disc(x, cx, by - h * 0.87, h * 0.065, 'rgba(200,195,180,.85)'); ring(x, cx, by - h * 0.87, h * 0.065, `rgba(${c},.8)`, h * 0.015);
  disc(x, cx - h * 0.025, by - h * 0.875, h * 0.012, `rgb(${c})`); disc(x, cx + h * 0.025, by - h * 0.875, h * 0.012, `rgb(${c})`);
  fill(x, `rgba(${c},.9)`, cx - h * 0.12, by - h * 0.93, h * 0.24, h * 0.025); fill(x, `rgba(${c},.9)`, cx - h * 0.065, by - h, h * 0.13, h * 0.08);
}
function palm(x, cx, by, h, r, c = '25,30,45') {
  const tx = cx + (r() - 0.5) * h * 0.3, ty = by - h, col = `rgba(${c},.7)`;
  stroke(x, [[cx, by], [cx + (tx - cx) * 0.3, by - h * 0.5], [tx, ty]], col, h * 0.05, r);
  for (let i = 0; i < 7; i++) { const a = -PI + i / 6 * PI, L = h * (0.3 + r() * 0.15); stroke(x, [[tx, ty], [tx + Math.cos(a) * L * 0.6, ty + Math.sin(a) * L * 0.5 - L * 0.1], [tx + Math.cos(a) * L, ty + Math.sin(a) * L * 0.3 + L * 0.35]], col, h * 0.03, r); }
}
function dial(x, cx, cy, R, r) {
  const col = `rgba(${r.pick(INK)},.7)`;
  ring(x, cx, cy, R, col, R * 0.08); ring(x, cx + 2, cy + 1, R * 0.97, col, R * 0.04);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; stroke(x, [[cx + Math.cos(a) * R * 0.8, cy + Math.sin(a) * R * 0.8], [cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95]], col, R * 0.05, r, 1); }
  stroke(x, [[cx - R * 0.05, cy - R * 0.55], [cx, cy], [cx + R * 0.04, cy - R * 0.78]], col, R * 0.08, r);
}
// A wall's worth of obsession.
function madness(imgs, seed, extra) {
  return (x, w, h) => {
    const r = rng(seed), u = Math.min(w, h);
    fill(x, '#a08a58', 0, 0, w, h);
    blotches(x, w, h, r, 60, '90,70,30', 0.25, 0.3); blotches(x, w, h, r, 30, '200,180,130', 0.2, 0.3); speckle(x, w, h, r, 2500, '60,45,20', 0.2, 3); streaks(x, w, h, r, 25, '60,45,20', 0.15);
    const n = Math.round(w * h / 60000);
    // under-layers of writing
    for (let i = 0; i < n; i++) { x.save(); x.translate(r() * w, r() * h); x.rotate((r() - 0.5) * 0.5); scrawl(x, 0, 0, 120 + r() * 160, 60 + r() * 100, r, { color: r() < 0.3 ? 'rgba(235,230,215,.45)' : 'rgba(40,35,40,.4)', gap: 11 + r() * 6 }); x.restore(); }
    for (const im of imgs) if (im) { x.globalAlpha = 0.55; x.drawImage(im, r() * w * 0.5, r() * h * 0.3, w * 0.6, w * 0.6 * im.height / im.width); x.globalAlpha = 1; }
    for (let i = 0; i < n * 1.5; i++) coil(x, r() * w, r() * h, 20 + r() * 60, r, { a: 0.5 });
    for (let i = 0; i < n * 0.5; i++) palm(x, r() * w, h * (0.4 + r() * 0.6), 80 + r() * 120, r);
    for (let i = 0; i < n * 0.4; i++) dial(x, r() * w, r() * h, 25 + r() * 35, r);
    for (let i = 0; i < n * 0.5; i++) figure(x, r() * w, h * (0.4 + r() * 0.6), 70 + r() * 90, r);
    for (let i = 0; i < n * 0.7; i++) hand(x, r.pick(WORDS), r() * w, r() * h, 18 + r() * 22, r, { rot: (r() - 0.5) * 0.5, c: r() < 0.25 ? '235,230,215' : r.pick(INK), a: 0.55 });
    for (let i = 0; i < n; i++) { x.save(); x.translate(r() * w, r() * h); x.rotate((r() - 0.5) * 0.8); scrawl(x, 0, 0, 100 + r() * 120, 50 + r() * 80, r, { color: 'rgba(240,235,220,.5)', gap: 13, lw: 2 }); x.restore(); }
    extra?.(x, w, h, r);
    vignette(x, w, h, 0.35);
  };
}

async function draw(S) {
  const b = S.b, r = S.r;
  roomPalette(S, {
    wall: ['wallpaper', 0x8a6a58, { grime: 0.8 }], carpet: ['carpetWorn', 0x5a4a3a], lid: ['plaster', 0x9a9080, { grime: 1 }], trim: ['woodDark', { grime: 0.8 }],
    boards: ['floorboards', 0x5a4632, { grime: 1.5 }], beam: ['wood', 0x4a3a2a, { grime: 1.5 }], hearth: ['stone', 0x3a3430, { grime: 1.5 }], stuff: ['matte', 0xffffff, { rough: 0.6 }],
    drape: ['fabric', 0x6a4a3a, { side: 'double', sheen: 0.5, trans: 0.3 }], sheetc: ['fabric', 0x8a8070, { side: 'double' }],
  });
  const imgs = S.lv ? await Promise.all([0, 1, 2].map(i => image(`pictures/scrawl${i}.webp`))) : [];
  await Promise.all([loadFonts(), outside(S, { k: 0.5 }), rugMat(S, 'rug', 0x706858)]);
  const A = await gallery(S, {
    wed: [256, 180, ['couple', { filter: 'sepia(.8) blur(1px)' }]], land: [256, 170, 'painting#3'],
    city: [512, 384, ['citymap', { over: (x, w, h) => { const q = rng(4); for (let i = 0; i < 7; i++) { const a = q() * w, c = q() * h; stroke(x, [[a, c], [w / 2 + (q() - 0.5) * 200, h / 2 + (q() - 0.5) * 150], [q() * w, q() * h]], 'rgba(150,20,20,.8)', 4, q, 1); } for (let i = 0; i < 6; i++) ring(x, 60 + q() * (w - 120), 50 + q() * (h - 100), 18 + q() * 20, 'rgba(150,20,20,.85)', 4); coil(x, w / 2, h / 2, 150, q, { c: '20,20,30', a: 0.6, lw: 5, turns: 4 }); } }]],
    transit: [512, 400, ['map', { over: (x, w, h) => { const q = rng(9); coil(x, w / 2, h / 2 + 20, 170, q, { c: '150,20,20', a: 0.8, lw: 7, turns: 5 }); hand(x, 'CIRCLES', w / 2, h - 40, 50, q, { c: '20,20,30', rot: -0.08 }); } }]],
    n0: [192, 256, 'news#0'], n1: [192, 256, 'news#1'], n2: [192, 256, 'news#2'], n3: [192, 256, 'news#3'],
    f0: [128, 160, ['portrait#1', { over: (x, w, h) => { const q = rng(1); stroke(x, [[10, 10], [w - 10, h - 10]], 'rgba(160,20,20,.9)', 6, q); stroke(x, [[w - 10, 10], [10, h - 10]], 'rgba(160,20,20,.9)', 6, q); } }]],
    f1: [128, 160, ['portrait#3', { over: (x, w, h) => coil(x, w / 2, h * 0.4, 45, rng(2), { c: '160,20,20', a: 0.9, lw: 5 }) }]],
    s0: [128, 160, (x, w, h, q) => { aged(x, w, h, q); coil(x, w / 2, h / 2, 55, q, { a: 0.9 }); }],
    s1: [128, 160, (x, w, h, q) => { aged(x, w, h, q); scrawl(x, 10, 10, w - 20, h - 20, q, { gap: 12 }); }],
    s2: [128, 160, (x, w, h, q) => { aged(x, w, h, q); figure(x, w / 2, h - 15, 130, q); }],
    s3: [128, 160, (x, w, h, q) => { aged(x, w, h, q); columns(x, 12, 14, w - 24, h - 28, q, { n: 1, gap: 8 }); ring(x, w / 2, 70, 30, 'rgba(160,20,20,.8)', 3); }],
  });
  // one painted sheet for every surface of the den
  const M = await gallery(S, {
    n: [1024, 610, madness([imgs[0]], 11, (x, w, h, q) => { coil(x, w * 0.27, h * 0.55, 150, q, { a: 0.7, lw: 8, turns: 7, passes: 3 }); hand(x, 'NO EXIT', w * 0.6, h * 0.2, 64, q, { rot: -0.06 }); })],
    s: [1024, 610, madness([imgs[1]], 12, (x, w, h, q) => { hand(x, 'REMEMBER', w * 0.25, h * 0.5, 60, q, { rot: 0.1 }); coil(x, w * 0.78, h * 0.55, 110, q, { a: 0.7, lw: 6 }); })],
    e: [1024, 720, madness([imgs[2]], 13, (x, w, h, q) => {
      // the figures in long coats, at the spot the player examines (u = 0.59)
      const cx = w * 0.59; x.fillStyle = rad(x, cx, h * 0.72, 20, 220, 'rgba(170,145,95,.9)', 'rgba(170,145,95,0)'); x.fillRect(cx - 240, h * 0.4, 480, h * 0.6);
      coil(x, cx, h * 0.68, 140, q, { a: 0.7, lw: 9, turns: 6, passes: 3 });
      for (let i = -2; i <= 2; i++) figure(x, cx + i * 58, h * 0.95 - Math.abs(i) * 8, 170 - Math.abs(i) * 22, q);
      hand(x, 'WE ARE LIVING', cx, h * 0.5, 40, q, { arc: 0.5, c: '30,40,90', a: 1 }); hand(x, 'IN AN ILLUSION', cx, h * 0.58, 38, q, { arc: 0.4, c: '30,40,90', a: 1 });
    })],
    w: [1024, 720, madness([imgs[0], imgs[2]], 14, (x, w, h, q) => { coil(x, w * 0.8, h * 0.6, 140, q, { a: 0.7, lw: 8, turns: 7, passes: 3 }); hand(x, 'MIDNIGHT', w * 0.5, h * 0.25, 56, q, { rot: 0.05 }); })],
    c: [512, 1000, madness([], 15, (x, w, h) => { x.fillStyle = rad(x, w / 2, h / 2, 100, 260, 'rgba(160,138,88,.95)', 'rgba(160,138,88,0)'); x.fillRect(0, 0, w, h); })],
  }, { name: 'mad', w: 2048, rough: 0.92, mat: { kind: 'plaster', finish: { grime: 1 } } });

  front(S, b, A);
  den(S, b, A, M);
  S.faceLight({ i: 2.4, color: 0xffd0a0 });
}

function front(S, b, A) {
  const holes = { n: [hole(FRONT, 'n', 0, 1.0, 0, 2.15)], w: [hole(FRONT, 'w', 2.2, 1.3, 1.0, 2.4)] };
  b.shade = roomShade(FRONT, H, 0.4);
  b.use('carpet'); floorPatch(b, FRONT); b.use('lid'); ceilPatch(b, FRONT, H);
  shell(b, FRONT, H, holes, { wall: 'wall', trim: 'trim', skirt: 0.18, cornice: 0.16, rail: 2.5, depth: 0.2 });
  b.shade = null;
  let win;
  onWall(b, FRONT, 'w', () => { win = windowIn(b, wu(FRONT, 'w', 2.2), 1.3, 1.0, 2.4, { drapes: true, bot: 0.3, open: 0.6, frame: 'trim' }); });
  windowLight(S, win, { color: 0x90a8c0, intensity: 80, beam: 0.12, shadow: false, min: 1 });
  onWall(b, FRONT, 's', () => { shutDoor(b, wu(FRONT, 's', 0.5), 0.95, 2.15, { mat: 'trim', glass: 1.3 }); lightSwitch(b, wu(FRONT, 's', -0.3)); hang(b, A, 'land', wu(FRONT, 's', -1.6), 1.7, 0.8, { frame: 'trim' }); });
  onWall(b, FRONT, 'e', () => { hang(b, A, 'wed', wu(FRONT, 'e', 1.8), 1.7, 0.5, { frame: 'brass', t: 0.03 }); radiator(b, wu(FRONT, 'e', 3.4), 0.14, 0.7); });
  onWall(b, FRONT, 'n', () => { const p = sconce(b, -1.1, 1.8); S.light(p[0], p[1], p[2] + 0.2, { color: 0xffc080, intensity: 5, range: 5 }); S.halo(p[0], p[1], p[2], 0.35, 0xffc080, 0.25); });
  rug(b, 0, 2.1, 2.4, 1.7);
  S.prop('sofa', -2.5, 0, 2.2, E, { variant: 'poor' }); S.prop('armchair', 2.3, 0, 1.0, -1.2, { variant: 'poor' });
  S.prop('tableRound', 2.1, 0, 2.6); S.prop('plate', 2.05, 0.76, 2.55, 0, { variant: 'meal' }); S.prop('cup', 2.3, 0.76, 2.75, 0, { min: 1 });
  S.prop('lampFloor', -2.6, 0, 3.6, 0, { variant: 'poor' }); S.light(-2.5, 1.5, 3.4, { color: 0xffb870, intensity: 8, range: 7 });
  S.prop('coatRack', -0.6, 0, 3.7, 0.5, { min: 1 });
  S.prop('nightstand', -2.6, 0, 0.4, SOUTH, { variant: 'poor' }); S.prop('radio', -2.6, 0.65, 0.4, 0.3, { variant: 'poor', min: 1 });
  wearRoom(S, FRONT, H, { floor: 3, walls: 4, a: 0.5 });

  // the door to the den opens inward
  const piv = S.group([-0.5, 0, 0], S.node('door'));
  S.part(q => q.at(0.5, 0, 0, 0, () => { leaf(q, 0.98, 2.13, { mat: 'trim' }); q.use('brass'); q.box(0.4, 1.25, 0.03, 0.06, 0.08, 0.02);}), { parent: piv });
  S.bind('door', v => { piv.rotation.y = v * 1.65; });
  b.use('trim'); b.box(0, -0.02, 0, 1.0, 0.03, 0.3);
  const under = S.spill(0, 0.01, 0.35, 1.2, 0.5, 0xffb060, 0.25);
  if (under) S.bind('door', v => { under.visible = v < 0.2; });
}

function den(S, b, A, M) {
  const r = S.r, [x0, z0, x1, z1] = DEN, D = z1 - z0, Wd = x1 - x0;
  b.use('boards'); floorPatch(b, DEN);
  // gable ends
  const gable = (key, z, s, polys) => {
    const uv = M.uv(key), V = p => b.v(p[0], p[1], z, 0, 0, s, uv[0] + (uv[2] - uv[0]) * ((s > 0 ? p[0] - x0 : x1 - p[0]) / Wd), uv[1] + (uv[3] - uv[1]) * (p[1] / TOP));
    b.use('mad');
    for (const pts of polys) { const ids = pts.map(V); for (let i = 1; i < ids.length - 1; i++) b.t(ids[0], ids[i], ids[i + 1]); }
  };
  gable('n', z0, 1, [[[x0, 0], [x1, 0], [x1, KNEE], [RIDGE, TOP], [-RIDGE, TOP], [x0, KNEE]]]);
  gable('s', z1, -1, [[[x0, 0], [-0.5, 0], [-0.5, TOP], [-RIDGE, TOP], [x0, KNEE]], [[0.5, 0], [x1, 0], [x1, KNEE], [RIDGE, TOP], [0.5, TOP]], [[-0.5, 2.15], [0.5, 2.15], [0.5, TOP], [-0.5, TOP]]]);
  // knee wall and slope as one continuous sheet on each side
  const run_ = Math.hypot(2.6 - RIDGE, TOP - KNEE), tot = KNEE + run_;
  for (const [key, s] of [['e', 1], ['w', -1]]) {
    const uv = M.uv(key), za = s > 0 ? z0 : z1, zb = s > 0 ? z1 : z0, vm = uv[1] + (uv[3] - uv[1]) * KNEE / tot;
    b.use('mad');
    b.quad([s * 2.6, 0, za], [s * 2.6, 0, zb], [s * 2.6, KNEE, zb], [s * 2.6, KNEE, za], { uv: [uv[0], uv[1], uv[2], vm] });
    b.quad([s * 2.6, KNEE, za], [s * 2.6, KNEE, zb], [s * RIDGE, TOP, zb], [s * RIDGE, TOP, za], { uv: [uv[0], vm, uv[2], uv[3]] });
    b.use('beam');
    for (const z of [z0 + 0.4, z0 + 1.7, z1 - 0.9, z1 - 0.15]) { b.beam([s * 2.56, KNEE - 0.02, z], [s * (RIDGE - 0.02), TOP - 0.04, z], 0.07, 0.1); }
    b.box(s * 2.58, 0, (z0 + z1) / 2, 0.04, 0.14, D);
  }
  b.use('mad'); b.flat(0, TOP, (z0 + z1) / 2, RIDGE * 2, D, { down: true, uv: M.uv('c') });
  b.use('beam'); for (const s of [-1, 1]) b.box(s * RIDGE, TOP - 0.1, (z0 + z1) / 2, 0.1, 0.1, D);
  b.box(0, 0, z0 + 0.02, Wd, 0.14, 0.04);
  onWall(b, DEN, 's', () => { b.use('trim'); casing(b, 0, 1.0, 0, 2.15, { depth: 0 }); });

  // the great spiral overhead
  const sp = S.tex(1024, 1024, (x, w) => { const q = rng(77); coil(x, w / 2, w / 2, 480, q, { c: '30,40,90', a: 0.9, lw: 22, turns: 8, passes: 3, sq: 1 }); coil(x, w / 2, w / 2, 300, q, { c: '120,25,20', a: 0.45, lw: 8, turns: 5, sq: 1 }); }, { cap: S.tier(256, 512, 1024) });
  S.def('coil', S.paint(sp, { alpha: true, rough: 0.9 }));
  const coilM = S.part(q => { q.use('coil'); q.flat(0, 0, 0, 2.5, 2.5, { down: true, uv: [0, 0, 1, 1] }); }, { at: [0, TOP - 0.01, -2.6], shadow: false });
  let whirl = 0; const th = S.thing('spin');
  S.on(dt => { whirl += dt * th.v * 0.5 * S.motion; coilM.rotation.y = whirl; });

  // pinned papers
  const pin = (key, x, y, w, roll = 0, z = 0.012) => b.at(x, y, z, 0, () => { b.use(A.mat); b.face(0, 0, 0, w, w / A.aspect(key), { uv: A.uv(key) }); if (b.level > 1) { b.use('stuff'); b.tint(0xa02020); b.ball(0, w / A.aspect(key) / 2 - 0.02, 0.005, 0.008, { rows: 2, n: 5 }); } }, 0, roll);
  const litter = ['n0', 'n1', 'n2', 'n3', 's0', 's1', 's2', 's3', 's1', 'f0', 'f1'];
  const scatter = (a, c, y0, y1, n, skip) => { for (let i = 0; i < n * (S.lo ? 0.5 : 1); i++) { const x = r.range(a, c), y = r.range(y0, y1); if (skip?.(x, y)) continue; pin(r.pick(litter), x, y, r.range(0.16, 0.28), r.range(-0.2, 0.2), 0.01 + i * 0.0008); } };
  onWall(b, DEN, 'n', () => {
    pin('city', 0.5, 1.55, 1.3, 0.02, 0.03);
    scatter(-0.6, 2.2, 0.9, 2.3, 16, (x, y) => Math.abs(x - 0.5) < 0.75 && Math.abs(y - 1.55) < 0.6);
    // red thread between the pins
    b.use('stuff'); b.tint(0x901818);
    const P = [[0.1, 1.8], [0.8, 1.7], [0.5, 1.3], [1.5, 2.0], [-0.4, 1.2], [1.6, 1.1], [0.9, 1.25]];
    for (let i = 0; i < P.length - 1; i++) b.tube([[P[i][0], P[i][1], 0.045], [P[i + 1][0], P[i + 1][1], 0.045]], 0.004, { n: 3 });
  });
  onWall(b, DEN, 'w', () => { const x = wu(DEN, 'w', -1.7); pin('transit', x, 1.3, 1.0, -0.03, 0.03); scatter(-2.3, 2.3, 0.9, 1.75, 14, (px, y) => Math.abs(px - x) < 0.6); });
  onWall(b, DEN, 'e', () => { const x = wu(DEN, 'e', -2.2); scatter(-2.3, 2.3, 0.9, 1.75, 12, px => Math.abs(px - x) < 0.9); });
  onWall(b, DEN, 's', () => scatter(-2.3, 2.3, 1.0, 2.2, 8, px => Math.abs(px) < 0.8));

  // hearth
  b.at(2.6, 0, -0.75, W, () => {
    b.use('hearth'); b.box(0, 0, 0.2, 1.1, 1.2, 0.4); b.use('void'); b.face(0, 0.45, 0.405, 0.6, 0.7);
    b.use('beam'); b.box(0, 1.2, 0.25, 1.3, 0.06, 0.5);
    b.use('stuff'); b.tint(0xc8bca0); for (const [x, h] of [[-0.4, 0.15], [-0.3, 0.1], [0.35, 0.2]]) { b.cyl(x, 1.26, 0.25, 0.025, h, { n: 8 }); }
    b.grey(1); b.glow(0xffb050, 5); for (const [x, h] of [[-0.4, 0.15], [-0.3, 0.1], [0.35, 0.2]]) b.ball(x, 1.29 + h, 0.25, 0.012, { sy: 1.8, rows: 3 });
  });
  S.light(2.2, 1.6, -0.75, { color: 0xffa850, intensity: 3, range: 4, flicker: 'candle', min: 1 });

  // desk buried in files
  b.at(-2.3, 0, -3.0, E, () => { b.use('beam'); b.box(0, 0.74, 0, 1.0, 0.04, 0.55); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 0.45, 0, sz * 0.23, 0.05, 0.74, 0.05); b.use('stuff'); books(b, -0.25, 0.78, -0.15, 0.4, r); });
  S.prop('files', -2.3, 0.78, -2.75, 1.3); S.prop('papers', -2.2, 0.78, -3.2, 0.4, { variant: 'evidence', min: 1 }); S.prop('bottle', -2.4, 0.78, -3.35, 0, { min: 1 });
  S.prop('filing', -2.3, 0, -0.6, E, { variant: 'poor' }); S.prop('files', -2.3, 1.35, -0.6, 1.2, { variant: 'box', min: 1 });
  S.prop('bedSingle', 1.95, 0, -4.1, SOUTH, { variant: 'poor' });
  S.prop('files', 1.9, 0.55, -3.6, 0.5, { min: 1 });

  // the lamp on a crate, low in the room
  crate(b, LAMP[0], 0, LAMP[2], 0.42, 0.3, 'beam');
  b.use('brass'); b.cyl(LAMP[0], 0.42, LAMP[2], 0.08, 0.03, { n: 10 });
  b.glow(0xffd8a0, 2.2); b.ball(LAMP[0], 0.6, LAMP[2], 0.16, { rows: 8 });
  S.halo(LAMP[0], 0.6, LAMP[2], 0.7, 0xffc080, 0.35);
  S.light(LAMP[0], 0.85, LAMP[2], { color: 0xffc080, intensity: 12, range: 8, shadow: true, priority: 2 });
  // and a bulb overhead
  const sw = S.part(q => { q.use('rubber'); q.cyl(0, -0.5, 0, 0.006, 0.5, { n: 4 }); q.glow(0xffd8a0, 4); q.ball(0, -0.55, 0, 0.035, { rows: 5 }); }, { at: [0.3, TOP, -0.9], shadow: false });
  const high = S.light(0.3, TOP - 0.65, -0.9, { color: 0xffc890, intensity: 7, range: 7, dynamic: true });
  S.light(-0.8, 2.2, -3.8, { color: 0xffc890, intensity: 5, range: 5, min: 1 });
  S.on((dt, t) => { const a = Math.sin(t * 2.1) * (0.03 + th.v * 0.3) * S.motion; sw.rotation.z = a; high.obj.position.set(0.3 + Math.sin(a) * 0.65, TOP - 0.65, -0.9); });

  // paper everywhere
  b.use(A.mat); b.grey(0.6); sheets(b, -0.6, 0, -3.6, 1.3, S.lo ? 12 : 30, r, { uv: i => A.uv(litter[i % 9]) }); sheets(b, 0.8, 0, -1.6, 0.9, S.lo ? 6 : 14, r, { uv: i => A.uv(litter[(i + 3) % 9]) }); b.grey(1);
  S.clutter('office', [-2.4, -5, 2.4, -0.4], { count: 14, edges: 0.7, items: ['paperball', 'sheets', 'folders', 'filebox', 'bookpile', 'newspaper', 'bottleDown', 'cardboard'] });
  S.decal('stain', 0, 0.005, -2.5, 2); S.decal('grime', -1.5, 0.005, -4.5, 1.5);
  S.emit('motes', 0, 1.5, -2.6, { size: 3, min: 1 });
}

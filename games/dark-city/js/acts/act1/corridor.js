// The sixth floor corridor: a caged lift at the far end and the stair door halfway down.
import { define, N, S, E, W } from './set.js';
import { room, PR, C, door, leaf, windowIn, sconce, radiator, framed, beams, railing, swingDoor } from './arch.js';
import { ART, text, fill, blob, speckle } from './art.js';
import { liftCar, liftFront, liftGate, halos, cones } from './pieces.js';

const H = 3.2, X = 1.25, Z0 = -14, Z1 = 9, SZ = 2;
const WOOD = ['woodDark', { color: 0x2e2018, wear: 1.2 }];
const TEAL = ['plaster', { color: 0x2f4a4a, grime: 1.4 }];
const GILT = ['brass', { color: 0x8a6c3a }];
const LAMP = 0xffd8a0;

export const HALL = { Z0, SZ, d614: 6.5, lift: [0, Z0 - 1.2] };

const look = { amb: [0.05, 0.075, 0.078], gnd: [0.03, 0.04, 0.04], envI: 0.2, lamps: 1, lampCast: 0.3, lampCol: [1, 0.88, 0.7], meter: 0.011, exp: 1.6, sat: 0.9, con: 1.16, olive: 0.4,
  shadow: [0.78, 1.06, 1.14], mid: [0.92, 1.07, 1.0], high: [1.0, 1.03, 0.98], haze: 1.0, vol: 1.3, fog: 0.02, fogCol: [0.01, 0.018, 0.018], rim: [0.08, 0.11, 0.12], fill: [0.065, 0.075, 0.075], vig: 1.0 };

export default define({ look: 'dim', lookOpts: look, env: { probe: [0, 1.6, -2], map: 'dim' }, mats: ['plaster', 'woodDark', 'paneling', 'carpet', 'brass'] }, (s, k) => {
  const west = [[-11.5, 608], [-7.5, 610], [-3.5, 611], [0.5, 612], [HALL.d614, 614]], east = [[-10, 607], [-6, 609], [-2, 613], [6, 615]];
  for (const [, n] of [...west, ...east]) s.pic('n' + n, 128, 80, (g, w, h) => { g.fillStyle = '#c8c0a8'; g.beginPath(); g.ellipse(w / 2, h / 2, 60, 37, 0, 0, 7); g.fill(); g.strokeStyle = '#6a5a40'; g.lineWidth = 3; g.stroke(); text(g, String(n), w / 2, h / 2 + 3, 40, { font: 'serif', color: '#1e1814' }); }, 'cut');
  s.pic('exit', 256, 96, (g, w, h) => { fill(g, w, h, '#1a0604'); text(g, 'STAIRS', w / 2, h / 2 + 4, 70, { font: 'cond', color: '#ff6040', glow: '#ff3010', blur: 14, max: w * 0.85 }); }, 'lit');
  s.pic('floor6', 128, 128, (g, w, h) => { text(g, '6', w / 2, h / 2 + 6, 120, { font: 'deco', color: 'rgba(200,190,160,.55)' }); }, 'clear');
  s.pic('view', 384, 384, ART.city({ density: 0.2, signs: [['BAR', '#ff6040', 0.6, 0.5]] }), 'lit');
  s.pic('runner', 128, 512, (g, w, h, r) => { fill(g, w, h, '#4a1e1a'); g.fillStyle = '#8a6a3a'; for (const x of [8, w - 14]) g.fillRect(x, 0, 6, h); g.fillStyle = '#2a1210'; for (const x of [18, w - 22]) g.fillRect(x, 0, 4, h); g.strokeStyle = '#7a5a34'; g.lineWidth = 3; for (let y = 32; y < h; y += 64) { g.beginPath(); g.moveTo(w / 2, y - 24); g.lineTo(w / 2 + 26, y); g.lineTo(w / 2, y + 24); g.lineTo(w / 2 - 26, y); g.closePath(); g.stroke(); g.fillStyle = '#6a4a2a'; g.fillRect(w / 2 - 5, y - 5, 10, 10); } speckle(g, w, h, r, 2500, 'rgba(0,0,0,.2)', 2); for (let i = 0; i < 5; i++) blob(g, w / 2, r() * h, 50, 'rgba(20,12,8,.4)'); });
  s.photo('art0', 'painting2', 256, 150); s.photo('art1', 'painting3', 256, 170); s.photo('art2', 'painting6', 160, 200);
  s.sheetOpts = { lit: { k: 1.6 } };

  // ---------------------------------------------------------------- shell
  const R = room(s, -X, Z0, X, Z1, { h: H, wall: TEAL, floor: ['carpetWorn', { color: 0x3a2a26 }], ceil: ['plaster', { color: 0x5e645c, grime: 1.6 }], trim: WOOD,
    dado: { h: 1.15, mat: ['paneling', { color: 0x2e2018 }], panels: 0.6 }, skirtH: 0.22, crownH: 0.22, crownD: 0.18, picture: 2.7,
    gaps: { n: [{ at: 0, w: 1.7, h: 2.4, casing: false, reveal: WOOD }], e: [{ at: SZ, w: 1.3, h: 2.35, pass: true }], s: [{ at: 0, w: 1.1, h: 1.6, y: 1.0 }], w: [{ at: HALL.d614, w: 1.0, h: 2.25, reveal: WOOD }] } });
  s.g(b => {
    for (let z = Z0 + 0.5; z + 4.4 < Z1; z += 4.4) b.lie('runner', 0, 0.006, z + 2.2, 1.1, 4.4, 0, { k: 0.8 });
    beams(b, -X, Z0, X, Z1, H, 4, { alongX: true, mat: ['plaster', { color: 0x56605a, grime: 1.5 }], w: 0.3, d: 0.22 });
    // pilasters under the beams
    b.use(TEAL); for (let i = 1; i < 6; i++) { const z = Z0 + (Z1 - Z0) * i / 6; for (const q of [-1, 1]) { if (q > 0 && Math.abs(z - SZ) < 1) continue; if (q < 0 && Math.abs(z - HALL.d614) < 0.8) continue; b.box(q * (X - 0.04), 1.2, z, 0.08, H - 1.4, 0.3, { bev: 0.01 }); } }
  });

  // ---------------------------------------------------------------- doors and lamps
  const glows = [];
  const hang = (w, z, n) => w.on(z, b => door(b, { mat: WOOD, num: 'n' + n, numW: 0.16, numH: 0.1, transom: 0.3, k: n % 3 ? 0.12 : 0.4, glow: 0xffc880, bars: 2 }));
  for (const [z, n] of west) if (n !== 614) hang(R.w, z, n);
  for (const [z, n] of east) hang(R.e, z, n);
  // 614 stands ajar on darkness
  R.w.on(HALL.d614, b => { b.use(WOOD); b.frame(PR.casing(0.12, 0.04), 0, 1.125, 0, 1.0, 2.25, { open: true }); b.use(['plaster', { color: 0x3a4038 }]); b.at(0, 0, -0.2, 0, () => { b.face(0, 1.3, -1.6, 3, 2.6); b.flat(0, 2.6, -0.8, 3, 1.6, { down: true }); for (const q of [-1, 1]) b.at(q * 1.5, 0, -0.8, -q * Math.PI / 2, () => b.face(0, 1.3, 0, 1.6, 2.6)); b.use(['carpet', { color: 0x2a2a24 }]); b.flat(0, 0, -0.8, 3, 1.6); b.glow(0xc8e8d0, 5); b.ball(0.4, 2.1, -1.3, 0.04, { seg: 8 }); }); });
  swingDoor(s, 'd614leaf', -X - 0.1, HALL.d614 + 0.5, E, (b, w) => { leaf(b, w, 2.23, { mat: WOOD }); b.card('n614', 0, 1.68, 0.03, 0.16, 0.1); }, { w: 1.0, v: 0.3, dir: 1 });
  s.light(-X - 1.3, 2.0, HALL.d614, 3, 0xc8e8d0, 4, { cast: false });

  const lamps = [[R.w, -13], [R.e, -12.2], [R.w, -9.5], [R.e, -8], [R.w, -5.5], [R.e, -4], [R.w, -1.5], [R.e, 4], [R.w, 3.6], [R.e, 8]];
  lamps.forEach(([w, z], i) => {
    const dead = i === 5;
    w.on(z, b => sconce(b, 0, 2.05, { kind: 'tulip', glow: dead ? 0x403830 : LAMP, k: dead ? 0.3 : 2.6 }));
    if (dead) return;
    const p = w.p(z, 2.2, 0.2); glows.push([...p, 0.5, LAMP, 1]);
    if (i % 2 === 0 || i === 7) w.light(z, 2.25, 0.45, 5.5, LAMP, 7, { flicker: i === 4 ? 0.35 : 0, priority: i === 0 || i === 7 ? 1 : 0 });
  });
  R.w.on(-5.5, b => framed(b, 'art0', 0, 1.62, 0.7, 0.41, { mat: GILT, gilt: true, fw: 0.05 }));
  R.e.on(-8, b => framed(b, 'art1', 0, 1.62, 0.6, 0.4, { mat: WOOD, fw: 0.05 }));
  R.w.on(3.6, b => framed(b, 'art2', 0, 1.6, 0.36, 0.45, { mat: WOOD, fw: 0.04 }));
  R.e.on(-4, b => radiator(b, 0, 0.8, 0.6, { z: 0.12 }));
  R.w.on(-1.5, b => { // a narrow hall table
    b.use(WOOD); b.box(0, 0.78, 0.16, 0.8, 0.04, 0.3); for (const q of [-0.36, 0.36]) b.box(q, 0, 0.27, 0.04, 0.78, 0.04); b.box(0, 0.68, 0.16, 0.74, 0.1, 0.26);
    C.gloss(b, 0x3a5a5a); b.lathe(0.15, 0.82, 0.16, [[0.05, 0], [0.08, 0.1], [0.04, 0.22], [0.05, 0.26]], { seg: 10 });
  });
  k.block(-X + 0.15, 0, -1.5, 0.3, 0.8, 0.8);
  s.puts([['shoes', X - 0.25, 0, -5.2, W + 0.2], ['shoes', -X + 0.25, 0, -10.6, E - 0.3, 'poor']]);
  s.bit('tray', -X + 0.3, 0, -4.4, 1.6); s.bit('newspaper', X - 0.3, 0, -1.2, 0.3);

  // ---------------------------------------------------------------- the lift
  R.n.on(0, b => {
    liftFront(b, 1.7, 2.4, { trim: WOOD, metal: GILT });
    liftCar(b, 1.9, 2.5, 2.0, { wood: ['woodDark', { color: 0x4a3424 }], metal: GILT, glow: 0xe8f0e0 });
    for (const q of [-1, 1]) sconce(b, q * 1.14, 2.0, { kind: 'tube', glow: LAMP, k: 2 });
  });
  k.thing('gate', { at: [0, 0, Z0], yaw: S, size: 0.8, lift: 1.2 }, t => t.draw(liftGate(s, 1.7, 2.4, { mat: GILT, needle: -0.3, from: 1.2 })));
  s.slab(-1.1, Z0 - 2.3, 1.1, Z0);
  s.light(0, 2.2, Z0 - 1.9, 7, 0xe0ecd8, 7, { priority: 3, cast: false });
  k.thing('spill', { at: [0, 0, Z0], lamp: true }, t => t.light(0, 2.3, -1.6, { type: 'spot', target: [0, 0.5, 6], color: 0xd8e8d8, intensity: 35, range: 16, angle: 0.6, penumbra: 0.5, shadow: true, priority: 3, cast: false }));
  s.hook(c => {
    const cn = cones(c, [[[0, 1.3, Z0 - 0.5], [0, 0.9, Z0 + 7], 0.8, 1.8, 0xd8e8d8, 1]], { k: 0.018 });
    halos(c, glows, { k: 0.1 });
    return { update(dt, t) { cn.update(dt, t); cn.set(c.game.things.spill?.v || 0); } };
  }, 1);
  s.emit('motes', 0, 1.5, Z0 + 3, [2, 2.5, 5]);

  // ---------------------------------------------------------------- window at the near end
  R.s.on(0, b => { windowIn(b, 1.1, 1.6, 1.0, { mat: WOOD, view: 'view', back: 2, blinds: 0.6, tilt: 0.7, rows: 1 }); radiator(b, 0, 0.8, 0.6); });
  R.s.beam(0, 1.8, [1.1, 1.6], 'blinds', 160, 0x90b0c0, { drop: 0.5, slant: 0.2, slats: 12, shadow: false, shaft: { length: 5, intensity: 0.4 } });

  // ---------------------------------------------------------------- the stairwell
  const x0 = X + 0.2, x1 = 4.2, x2 = 8.6, drop = 2.6, za = SZ - 1.3, zb = SZ + 1.3;
  const WELL = ['plaster', { color: 0x46524e, grime: 1.6 }];
  s.slab(X - 0.1, za, x1, zb);
  k.stairs(x2, -drop, SZ - 0.6, 1.4, x2 - x1, drop, W, null);
  s.slab(x2, za, x2 + 1.5, zb, -drop);
  k.world.ground = -drop - 5;
  for (const [x, z, w, d] of [[(x0 + x2 + 1.5) / 2, za - 0.1, 9, 0.2], [(x0 + x2 + 1.5) / 2, zb + 0.1, 9, 0.2], [x2 + 1.6, SZ, 0.2, 3]]) s.solid(x, -drop, z, w, drop + H, d);
  k.block((x1 + x2) / 2, -drop, SZ + 0.15, x2 - x1, drop + 1.2, 0.1); k.block(x1 + 0.05, 0, SZ + 0.72, 0.1, 1.2, 1.15);
  s.lid(x0, za, x2 + 1.5, zb, H);
  s.g(b => {
    const L = x2 + 1.5 - x0, cx = x0 + L / 2;
    b.use(WELL);
    b.face(cx, (H - drop) / 2, za, L, H + drop); b.at(cx, 0, zb, N, () => b.face(0, (H - drop) / 2, 0, L, H + drop));
    b.at(x2 + 1.5, 0, SZ, W, () => { b.face(0, (H - drop) / 2, 0, 2.6, H + drop); b.with(['glassFrosted', { emit: 0x90b0c0, emitK: 0.5, color: 0x607078 }], () => b.face(0, 1.2, 0.01, 0.9, 1.6)); });
    b.at(x0, 0, SZ, E, () => { for (const q of [-1, 1]) b.face(q * 0.975, H / 2, 0, 0.65, H); b.face(0, (H + 2.35) / 2, 0, 1.3, H - 2.35); b.use(WOOD); b.frame(PR.casing(0.1, 0.03), 0, 1.175, 0, 1.3, 2.35, { open: true }); });
    b.use(['plaster', { color: 0x2a3a38, grime: 1.5 }]); b.face(cx, 0.6, za + 0.005, L, 1.2); b.at(cx, 0, zb - 0.005, N, () => b.face(0, 0.6, 0, L, 1.2));
    b.use(WELL); b.flat(cx, H, SZ, L, 2.6, { down: true });
    b.use(['concrete', { color: 0x55544e }]); b.box((x0 + x1) / 2, -0.3, SZ, x1 - x0, 0.3, 2.6, { bev: 0 }); b.flat(x2 + 0.75, -drop, SZ, 1.5, 2.6);
    const n = 14;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; b.use(['wood', { color: 0x4a3a2c }]); b.box(x1 + t * (x2 - x1), -((i + 1) / n) * drop - 0.05 + 0.09, SZ - 0.6, (x2 - x1) / n + 0.02, 0.05, 1.4, { bev: 0 }); b.use(['concrete', { color: 0x55544e }]); b.box(x1 + t * (x2 - x1) - 0.15, -((i + 1) / n) * drop - 0.05, SZ - 0.6, 0.03, 0.2, 1.4, { bev: 0 }); }
    // the flight continuing below
    b.use(['concrete', { color: 0x44443e }]); for (let i = 0; i < n; i++) b.box(x2 - (i + 0.5) / n * (x2 - x1), -drop - ((i + 1) / n) * drop - 0.2, SZ + 0.72, (x2 - x1) / n, 0.2, 1.15, { bev: 0 });
    b.use(WELL); b.box(x1 - 0.1, -drop * 2, SZ, 0.2, drop * 2, 2.6, { bev: 0 });
    for (const z of [za, zb]) b.at(cx, 0, z, z > SZ ? N : 0, () => b.face(0, -drop * 1.5, 0, L, drop));
    railing(b, [x1, 0, SZ + 0.12], [x2, -drop, SZ + 0.12], 0.95, { pitch: 0.3, every: 5 }); railing(b, [x1, 0, SZ + 0.12], [x1, 0, zb], 0.95, { pitch: 0.2 });
    b.card('floor6', 2.8, 1.9, za + 0.01, 0.6, 0.6);
    b.use('rubber'); b.cyl(3, 2.7, SZ, 0.008, 0.5, { seg: 4 }); b.glow(0xffc890, 5); b.ball(3, 2.66, SZ, 0.05, { seg: 8 });
    b.glow(0xffc890, 4); b.ball(x2 + 1.4, -0.4, SZ, 0.06, { seg: 8 });
  });
  s.light(3, 2.5, SZ, 4, 0xffc088, 7); s.light(x2 + 0.6, -0.6, SZ, 3.5, 0xffb080, 7);
  swingDoor(s, 'stairDoor', X + 0.1, SZ - 0.64, W, (b, w) => { leaf(b, w, 2.33, { mat: WOOD, rows: [[0.22, 1.0]] }); b.with(['glassFrosted', { emit: 0xffc890, emitK: 0.35, color: 0x8a8068 }], () => { b.face(0, 1.65, 0.026, w - 0.4, 0.8); b.face(0, 1.65, -0.026, w - 0.4, 0.8, { two: true }); }); }, { w: 1.28, v: 1, dir: 1, swing: 1.57 });
  R.e.on(SZ, b => { b.use('iron'); b.box(0, 2.55, 0.06, 0.7, 0.3, 0.12); b.card('exit', 0, 2.7, 0.125, 0.64, 0.24); });
  R.e.light(SZ, 2.6, 0.5, 2.5, 0xff4020, 4, { cast: false });

  for (const [w, z, y] of [[R.w, -6.5, 2.5], [R.e, 0, 2.4], [R.w, 5, 2.6], [R.e, -11.5, 2.3]]) w.decal('leak', z, y, 1.1);
  s.decal('stain', 0, H - 0.004, -6, 2, { n: [0, -1, 0] }); s.decal('grime', 0.2, 0.01, 2, 1.5);

  // ---------------------------------------------------------------- places
  s.marks([['start', -0.4, 6.3, N], ['d614', -0.6, 6.5, E], ['lift', 0, Z0 - 0.7, S], ['lift2', -0.5, Z0 - 1.3, S], ['lift3', 0.5, Z0 - 1.4, S], ['lift4', 0.35, Z0 - 0.6, S], ['stairDoorAt', 0.6, SZ, E], ['landing', 3.6, SZ - 0.6, E], ['stairs', 6.6, SZ - 0.6, E, -drop * (2.4 / 4.4)]]);
  k.shot('lift', [0.7, 1.25, -7.5], [0, 1.35, Z0], { fov: 36, to: [0.5, 1.3, -8.6], dur: 5 });
  k.shot('long', [-0.7, 1.65, 8.4], [0.1, 1.3, -10], { fov: 46 });
  k.bounds = [-X, -drop, Z0 - 2.3, x2 + 1.5, H, Z1];
  s.inherit();
});

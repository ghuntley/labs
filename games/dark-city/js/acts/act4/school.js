// A classroom remembered: afternoon sun through tall windows, rows of iron-framed desks,
// and on the teacher's table a model of the engine that turns the world.
import { rng, clamp, lerp, smooth } from '../../core/util.js';
import { model, part, THREE, TAU, PI, H, glow, light, mesh, card, image, picMat, paint, many, stag, backOut, motion } from './build.js';
import { seascape } from './shaders.js';
import * as A from './arch.js';
import { engine } from './machine.js';
import { N, S, E, W, hull, collide, lampAt, spot, deco, pic, thingOf, dial } from './kit.js';

const X = 5, Z = 5, RH = 3.8;
const WOOD = ['wood', { color: 0x7a5a40, wear: 1.1 }], DARKW = ['woodDark', { color: 0x5a3a24 }], IRON = ['painted', { color: 0x2a3a30, seam: false }], WALL = ['plaster', { color: 0xc8c0a4, grime: 0.6 }];
const WINS = [-3.1, 0, 3.1];
const DESKS = [[-2.8, 0.6], [-1.2, 0.6], [1.2, 0.6], [2.8, 0.6], [-2.0, 2.4], [2.0, 2.4]];
const FIXED = [[-3.9, 3.3], [-4.1, 1.7]];
const ENG = [-2.3, -3.0];

// A school desk with its seat, facing -z.
function desk(m, i) {
  m.box(WOOD, 0.7, 0.04, 0.48, 0, 0.74, -0.1, { rx: 0.12 });
  m.box(WOOD, 0.7, 0.03, 0.12, 0, 0.77, -0.39); m.cyl(0x101018, 0.025, 0.01, 0.25, 0.785, -0.39, { seg: 10 });
  m.box(WOOD, 0.64, 0.02, 0.4, 0, 0.6, -0.12); m.box(WOOD, 0.64, 0.14, 0.02, 0, 0.68, -0.32);
  m.box(WOOD, 0.42, 0.035, 0.36, 0, 0.45, 0.42); m.box(WOOD, 0.42, 0.22, 0.03, 0, 0.75, 0.62, { rx: 0.1 });
  for (const s of [-1, 1]) {
    const x = s * 0.3;
    m.tube(IRON, [[x, 0, -0.4], [x, 0.3, -0.25], [x, 0.72, -0.3]], 0.018, { seg: 6, cuts: 8 }); m.tube(IRON, [[x, 0, 0.1], [x, 0.3, -0.2], [x, 0.7, 0.08]], 0.018, { seg: 6, cuts: 8 });
    m.tube(IRON, [[x * 0.6, 0, 0.25], [x * 0.6, 0.43, 0.35], [x * 0.6, 0.43, 0.55], [x * 0.6, 0.85, 0.64]], 0.016, { seg: 6, cuts: 10 }); m.rod(IRON, [x * 0.6, 0, 0.62], [x * 0.6, 0.43, 0.52], 0.016);
    m.rod(IRON, [x * 0.6, 0.03, -0.4], [x * 0.6, 0.03, 0.62], 0.015);
  }
  const cols = [0x8a2a20, 0x2a4a7a, 0x3a6a40, 0xa07a30];
  m.box(cols[i % 4], 0.22, 0.03, 0.28, -0.12, 0.775, -0.1, { rx: 0.12, ry: 0.1 * (i - 2) });
  m.box(0xe8e0cc, 0.2, 0.01, 0.26, 0.15, 0.765, -0.08, { rx: 0.12, ry: -0.15, bevel: 0 });
  m.box(cols[(i + 1) % 4], 0.25, 0.05, 0.3, 0.1, 0.635, -0.12);
}

export default function school(k) {
  k.vary({ look: 'memory', mats: ['wood', 'woodDark', 'plaster', 'floorboards', 'paneling'],
    lookOpts: { sun: [26, 250], sunI: 5, sunCol: [1.0, 0.86, 0.68], inFill: 0.3, lamps: 1, vol: 1.2, fog: 0.012, fogCol: [0.25, 0.22, 0.18], fogMax: 0.3, meter: 0.11, sat: 1.05, con: 1.18, memory: 0.25, tint: [1.02, 1.0, 0.97] },
    env: { probe: [0, 1.6, 0] } });
  hull(k, -X, -Z, X, Z, RH);
  const T = thingOf(k, model);
  dial(k, 'grip', 0); dial(k, 'wrong', 0);
  model(k, room, { seed: 5 });

  DESKS.forEach(([x, z], i) => T('desk' + i, { at: [x, 0, z], lift: 0.6, size: 0.6, solid: [0.75, 0.8, 1.0], solidWhen: 'off' }, (m, c) => {
    const g = part(m, p => p.at(0, -0.5, 0, 0, () => desk(p, i)), 0, 0.5, 0);
    const r = rng(i + 11), h = r.range(0.7, 1.3), ph = r() * 6, tx = r.range(-0.4, 0.4), tz = r.range(-0.4, 0.4);
    return { update(dt, t) { const v = smooth(c.thing.v), w = c.game.things.wrong.v; g.position.set(Math.sin(t * 0.5 + ph) * 0.3 * v, 0.5 + (h + Math.sin(t * 1.1 + ph) * 0.12) * v, Math.cos(t * 0.4 + ph) * 0.3 * v); g.rotation.set(tx * v + Math.sin(t + ph) * 0.1 * v, (t * 0.3 + ph) * v + w * t * 2, tz * v); } };
  }));

  // the model engine on its stand
  collide(k, ENG[0], 0, ENG[1], 1.1, 0.8, 1.1, { cam: false });
  for (const [x, z] of FIXED) collide(k, x, 0, z + 0.1, 0.7, 0.8, 1.0, { cam: false });
  T('engineM', { at: [ENG[0], 0.8, ENG[1]], lift: 0.8, size: 0.8, show: false }, (m, c) => {
    const E2 = engine(m, c, 0.4, 1.35, { color: 0x70b8ff, k: 2.2, beam: 1.2, beamK: 0.3 });
    const L = light(c, { pos: [0.3, 0.9, 0.5], color: 0x70a8ff, intensity: 0, range: 7, cast: false, haze: 0.3 });
    const n = m.n_(40), bits = many(c, new THREE.OctahedronGeometry(0.015), glow(0x90c8ff, 3), n, { shadow: false });
    return { update(dt, t) {
      const v = c.thing.v, grip = c.game.things.grip.v, surge = c.game.task?.surge ? 1 : 0, s = Math.max(0.001, v >= 1 ? 1 : backOut(clamp(v, 0, 1)));
      E2.root.scale.set(s, s * (0.4 + 0.6 * v), s); E2.root.rotation.y = (1 - v) * 4;
      E2.update(dt, t, 0.6 + grip * 3 + surge * 4);
      L.set({ intensity: c.thing.show ? v * (4 + grip * 10 + surge * 8 * motion(c)) : 0 });
      for (let i = 0; i < n; i++) { const u = (t * 0.3 + i / n) % 1, a = i * 2.4 + t * (1 + grip * 3), R = (0.7 - u * 0.4) * (1 + grip * 0.6); bits.put(i, Math.cos(a) * R, u * 2, Math.sin(a) * R, 0, 0, 0, v * (0.5 + grip)); } bits.done();
    } };
  });

  const d = k.prop('desk', 2.6, -3.5, S); k.on(d, 'books', -0.45, 0, 0.2); k.on(d, 'papers', 0.1, 0.05, -0.1); k.on(d, 'lampDesk', 0.5, -0.2, 0.4, { state: { on: 0 } });
  deco(k, 'chair', 2.6, -4.2, S);
  k.prop('bookshelf', X - 0.2, -3.2, W); k.prop('bookshelf', X - 0.2, -2.1, W); k.prop('cabinet', X - 0.25, 3.6, W);
  k.prop('clockWall', 0, -Z + 0.02, S, { y: 2.95, variant: 'station', s: 1.2 });
  pic(k, 'citymap', X, 1.9, 0.6, W, 1.8, 1.2);
  pic(k, 'painting#2', -2.5, 2.0, Z, N, 1.2, 0.9); pic(k, 'slideSign', 2.8, 2.0, Z, N, 1.0, 0.75);
  for (let i = 0; i < 4; i++) pic(k, 'guide#' + i, [-4.2, -1.3, 1.3, 4.2][i], 1.6 + (i % 2) * 0.15, Z, N, 0.36, 0.48);
  deco(k, 'plant', -4.5, 4.5, 0); deco(k, 'trash', 3.7, -4.5, 0, { s: 0.6 });
  k.emit('motes', -2, 1.8, 0, { size: [5, 3, 8], rate: 0.8 });
  lampAt(k, 1.5, 3, 0.5, 8, { range: 12, color: 0xffe0b8, haze: 0 });
  lampAt(k, -3.5, 1.0, 0, 5, { range: 8, color: 0xffd8a8, haze: 0 });
  spot(k, [1, 3.4, 0.5], [0, 1.4, -3.2], 10, { range: 9, angle: 0.6, color: 0xffe8d0, haze: 0 });

  k.mark('start', 0, 4.2, N); k.mark('teacher', -0.6, -3.6, 0.2); k.mark('front', 0, -1.4, N);
  k.shot('main', [4.2, 2.6, 4.4], [-1.2, 1.1, -2.5], { fov: 58 });
}

async function room(m, c) {
  const [chalk, chart] = await Promise.all([image(c, 'chalk', { fallback: 'chalk', aspect: 2.8 }), image(c, 'chart', { fallback: 'map', aspect: 1 })]);
  const cm = picMat(c, chalk, { rough: 0.95 }), hm = picMat(c, chart);
  const put = (mat, w, h, x, y, z, ry, cr) => { const me = mesh(c, card(w, h, cr), mat, x, y, z); me.rotation.y = ry; me.castShadow = false; return me; };
  const gaps = WINS.map(z => [z, 1.7, 2.3, 0.95]);
  A.shell(m, -X, -Z, X, Z, RH, { wall: WALL, floor: ['floorboards', { color: 0x7a5c44 }], ceil: ['plaster', 0xe0d4b8], th: 0.3, w: gaps, each(L, side) {
    m.mould(DARKW, A.PROF.skirt(0.2, 0.04), -L / 2, L / 2, 0, 0, { caps: false });
    m.span(['paneling', { color: 0x5e4430 }], -L / 2, 0, 0, L / 2, 0.9, 0.02, { bevel: 0 });
    m.mould(DARKW, A.PROF.rail(0.07, 0.05), -L / 2, L / 2, 0.88, 0.01, { caps: false });
    m.mould(['plaster', 0xe0d4b8], A.PROF.cornice(0.25, 0.2), -L / 2, L / 2, RH, 0, { caps: false });
    m.mould(DARKW, A.PROF.rail(0.05, 0.03), -L / 2, L / 2, 3.35, 0, { caps: false });
    if (side === 'w') for (const z of WINS) {
      A.windowFrame(m, 1.7, 2.3, 0.95, { x: z, z: -0.15, pane: false, mat: ['woodPainted', 0xe8e0cc], cols: 3, rows: 4, sash: true });
      A.radiator(m, z, 1.2, 0.6);
      m.box(['fabric', 0xd8c8a0], 1.7, 0.35 + (z + 3) * 0.06, 0.02, z, 3.25 - (0.35 + (z + 3) * 0.06) / 2, 0.08); m.cyl(WOOD, 0.04, 1.8, z, 3.27, 0.08, { axis: 'x' });
    }
    if (side === 'n') {
      A.frameOn(m, DARKW, 0.3, 1.85, 4.6, 1.64, 0.09);
      m.box(DARKW, 4.8, 0.04, 0.12, 0.3, 0.95, 0.07); for (let i = 0; i < 5; i++) m.box(0xf0f0e8, 0.08, 0.015, 0.015, -1 + i * 0.5, 0.98, 0.08, { bevel: 0 }); m.box(0x504030, 0.14, 0.04, 0.06, 1.6, 0.99, 0.08);
      // a second, smaller board
      A.frameOn(m, DARKW, 3.9, 1.85, 1.3, 1.3, 0.07);
    }
    if (side === 's') { A.wallDoor(m, 0, { mat: DARKW, glass: glow(0xffe8c0, 0.6), transom: glow(0xffe8c0, 0.5) }); A.frameOn(m, DARKW, 2.5, 2.0, 1.2, 0.9); A.frameOn(m, DARKW, -2.8, 2.0, 1.0, 0.75); }
    if (side === 'e') { A.frameOn(m, DARKW, -0.6, 1.9, 1.8, 1.2); }
  } });
  put(cm, 4.6, 1.64, 0.3, 1.85, -Z + 0.02, 0);
  put(cm, 1.3, 1.3, 3.9, 1.85, -Z + 0.02, 0, [0, 0, 0.357, 1]);
  // hanging chart on the west pier side of the board, and the planets
  m.cyl(DARKW, 0.03, 1.1, -3.6, 2.95, -Z + 0.06, { axis: 'x' }); m.cyl(DARKW, 0.03, 1.1, -3.6, 1.05, -Z + 0.06, { axis: 'x' });
  put(hm, 0.95, 1.9, -3.6, 2.0, -Z + 0.05, 0, [0, 0, 0.5, 1]);
  put(hm, 1.4, 1.05, X - 0.03, 2.0, 2.5, -H, [0.52, 0.02, 0.46, 0.345]);
  // alphabet frieze over the board
  for (let i = 0; i < 20; i++) { const col = i % 4, row = Math.floor(i / 4), u = (512 + col * 128 + 6) / 1024, v = 1 - (row * 90 + 90) / 1024; put(hm, 0.36, 0.25, X - 0.03, 3.1, 4.3 - i * 0.45, -H, [u, v, 116 / 1024, 80 / 1024]); }
  // outside: a sea that never was
  const sea = seascape(c, { r: 300, level: -6, sun: [-0.9, 0.45, -0.3], gain: 1.0 }); sea.u.uDay.value = 1;
  m.noShadow(() => { for (let i = 0; i < 9; i++) { const z = -30 + i * 8 + m.r() * 4, x = -22 - m.r() * 15; m.cyl(['bark', 0x6a5040], 0.3, 9, x, -6, z, { r2: 0.2, seg: 6 }); for (let j = 0; j < 6; j++) m.box(['foliage', 0x4a7a3a], 3.2, 0.08, 0.8, x + Math.cos(j) * 1.4, 2.8, z + Math.sin(j) * 1.4, { ry: -j, rz: -0.3, bevel: 0 }); } });

  A.beams(m, DARKW, -X, -Z, X, Z, RH, 2.5, { alongX: true, w: 0.22, h: 0.25 });
  for (const [x, z] of [[-2.2, -1.2], [2.2, -1.2], [-2.2, 2.4]]) A.schoolLamp(m, x, RH, z, 0.5, { off: true });
  for (const [x, z] of FIXED) m.at(x, 0, z, 0, () => desk(m, 3));
  // stand for the engine
  m.at(ENG[0], 0, ENG[1], 0, () => { m.cyl(DARKW, 0.6, 0.06, 0, 0.74, 0, { seg: 24 }); m.lathe(DARKW, [[0.4, 0], [0.4, 0.06], [0.12, 0.15], [0.08, 0.5], [0.14, 0.7], [0.3, 0.74]], 0, 0, 0); m.ring('brass', 0.6, 0.015, 0, 0.78, 0, { flat: true }); });
  // globe
  const gt = paint(c, 256, 128, (x, w, h, r) => { x.fillStyle = '#5a8aa8'; x.fillRect(0, 0, w, h); x.fillStyle = '#d8c090'; for (let i = 0; i < 40; i++) { const cx = [50, 70, 150, 170, 210][i % 5] + (r() - 0.5) * 40, cy = [45, 85, 50, 80, 95][i % 5] + (r() - 0.5) * 30; x.beginPath(); x.arc(cx, cy, 6 + r() * 10, 0, TAU); x.fill(); } x.strokeStyle = 'rgba(0,0,0,.2)'; for (let i = 0; i < w; i += 21) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } });
  m.at(4.2, 0, -4.2, 0, () => { m.lathe(DARKW, [[0.25, 0], [0.2, 0.05], [0.04, 0.2], [0.04, 0.9], [0.08, 0.95]], 0, 0, 0, { seg: 12 }); m.ring('brass', 0.3, 0.012, 0, 1.25, 0, { arc: PI * 1.2, rz: -1.9 }); });
  const globe = mesh(c, new THREE.SphereGeometry(0.27, 24, 16), picMat(c, gt, { rough: 0.5 }), 4.2, 1.25, -4.2); globe.rotation.z = 0.4;
  m.ball(0xb02a20, 0.04, 2.95, 0.8, -3.25, { seg: 10 }); // an apple for the teacher

  // loose pages that rise with the desks
  const n = m.n_(36), r = rng(8), pages = many(c, new THREE.PlaneGeometry(0.21, 0.28), ['paper', { color: 0xe8e0cc, side: 'double' }], n, { shadow: false });
  const P = Array.from({ length: n }, (_, i) => ({ d: DESKS[i % 6], a: r() * 6, R: r.range(0.5, 2.5), h: r.range(1, 3), s: r.range(0.3, 0.8), i }));
  const cold = light(c, { pos: [0, 3, 0], color: 0x5080ff, intensity: 0, range: 14, cast: false, haze: 0.5 });
  const T = c.game.things; let was = false;
  return { update(dt, t) {
    sea.u.uT.value = t;
    const g = T.grip.v, w = T.wrong.v;
    globe.rotation.y += dt * (0.1 + g * 3 + w * 8);
    pages.mesh.visible = g > 0.02;
    if (pages.mesh.visible) { P.forEach((p, i) => { const u = smooth(stag(g, i % 12, 12, 0.7)), a = p.a + t * p.s * (1 + w * 3); pages.put(i, lerp(p.d[0], ENG[0] + 2 + Math.cos(a) * p.R, u), lerp(0.8, p.h + Math.sin(t + i) * 0.2, u), lerp(p.d[1], ENG[1] + 2.5 + Math.sin(a) * p.R, u), -H + u * (t + i), u * a, u * Math.sin(t * 2 + i)); }); pages.done(); }
    cold.set({ intensity: w * 25 });
    const on = w > 0.5;
    if (on !== was) { was = on; c.R.setLook('memory', on ? { ...c.kit.def.lookOpts, sunI: 0.8, sunCol: [0.4, 0.65, 1], inFill: 0.08, tint: [0.7, 0.92, 1.25], meter: 0.02, sat: 1.0, memory: 0, fogCol: [0.02, 0.04, 0.08] } : c.kit.def.lookOpts, 0); }
  } };
}

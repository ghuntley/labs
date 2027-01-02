// The places of the story. Each set names where its cast stands (k.stage) and
// which way the camera looks (k.yaw, by default from +x,+z). Tall scenery stays behind the cast.
import * as THREE from 'three';
import { fbm2, archPts } from './kit.js';
import { land, spread, woods, meadow, crag, cliff, room, drape, picture, hanging, runner, tiled, dais, arcWall, vault, rib, skyline, city, stringLights, pool, sea, planet, waterfall, shaft, beams, glowPool, firefront, holoPanel, mist, drift, flock, sm, view, depthOf } from './scenery.js';
import { model } from './models.js';
import { decorBoard } from './board.js';
import { rng, TAU } from '../util.js';

const PI = Math.PI;
const GREEN = 'grass', SAND = 'sand', GOLD = '#c9a04e:gold', IRON = '#2a2a2e:metal', DARKWOOD = 'walnut:#a09088';

export function building(k, x, z, w, d, h, o = {}) {
  const wall = o.wall || 'plaster:#e0d4c0', y = o.y || 0, lit = o.lit ?? (k.dark || k.mood === 'empire' || k.mood === 'gold' || k.mood === 'grey' ? 1 : 0);
  k.at(x, y, z, o.ry || 0, () => {
    k.box(wall, 0, -1, 0, w, h + 1, d);
    if (o.flat) { k.box(o.roof || 'concrete', 0, h, 0, w + 0.3, 0.3, d + 0.3); k.box(wall, 0, h + 0.3, d / 2, w + 0.3, 0.5, 0.25); k.box(wall, w / 2, h + 0.3, 0, 0.25, 0.5, d); k.box(wall, -w / 2, h + 0.3, 0, 0.25, 0.5, d); }
    else { k.roof(o.roof || 'slate', 0, h, 0, w + 0.8, o.rh || d * 0.45, d + 0.8); k.box(o.trim || '#4a3a2c', 0, h + (o.rh || d * 0.45) - 0.08, 0, w + 0.9, 0.16, 0.2, { ao: false }); }
    const rows = Math.max(1, Math.floor(h / 3)), trim = o.trim || '#4a3a2c', R = rng(Math.abs(x * 31 + z * 17 + w) | 0);
    // ornament that breaks the outline: its own stream of chance, so the windows stay as they were
    const G = rng(Math.abs(x * 13 + z * 71 + h * 7) | 0), ornate = k.near(0, 0, 0, Math.max(w, d)) && (k.q?.clutter ?? 1) > 0, rich = ornate && k.detail;
    if (ornate) {
      if (o.flat) {
        const top = h + 0.3;
        k.box(trim, 0, h + 0.8, d / 2, w + 0.45, 0.1, 0.4, { ao: false }); // coping
        if (G() < 0.6) { const cx = G.r(-w / 3, w / 3), cz = G.r(-d / 3, 0); k.box('brick:#a09088', cx, top, cz, 0.8, 1.8, 0.7, { ao: false }); k.bit(trim, cx, top + 1.8, cz, 0.95, 0.12, 0.85); for (const s of [-0.2, 0.2]) k.cyl('#8a5040', cx + s, top + 1.9, cz, 0.1, 0.35, { seg: 8, loose: true, bev: 0 }); }
        if (G() < 0.4) { const cx = G.r(-w / 4, w / 4); for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) k.bit(IRON, cx + a, top, b - 0.8, 0.08, 1, 0.08); k.cyl('timber', cx, top + 1, -0.8, 0.9, 1.5, { seg: 12, bev: 0 }); k.cyl('#3a3a3e', cx, top + 2.5, -0.8, 1.0, 0.5, { r1: 0.05, seg: 12, bev: 0 }); }
        else if (G() < 0.6) { const cx = G.r(-w / 3, w / 3); k.box('metal:#808080', cx, top, -0.5, 1.3, 0.8, 1, { ao: false }); k.cyl(IRON, cx, top + 0.8, -0.5, 0.35, 0.15, { seg: 10, bev: 0, loose: true }); }
        if (G() < 0.5) { const cx = G.r(-w / 2.5, w / 2.5), H = G.r(2, 4); k.bit(IRON, cx, top, -1.5, 0.05, H, 0.05); for (let i = 0; i < 3; i++) k.bit(IRON, cx, top + H - 0.3 - i * 0.35, -1.5, 1 - i * 0.25, 0.03, 0.03); }
        if (rich) for (let u = -w / 2 + 0.4; u < w / 2 - 0.2; u += 0.6) k.bit(trim, u, h - 0.55, d / 2 + 0.08, 0.22, 0.25, 0.18); // dentils
        k.cyl(IRON, w / 2 - 0.45, 0, d / 2 + 0.1, 0.06, h - 0.3, { seg: 6, bev: 0, loose: true, cast: false }); // downpipe
      } else {
        const rh = o.rh || d * 0.45;
        if (G() < 0.75) { const cx = G.r(-w / 3, w / 3), cz = -d * 0.18; k.box('blocks:#908880', cx, h, cz, 0.8, rh + 0.9, 0.8, { ao: false }); k.bit('blocks:#706860', cx, h + rh + 0.9, cz, 1.0, 0.15, 1.0); k.cyl('#7a4a3a', cx, h + rh + 1.05, cz, 0.14, 0.4, { seg: 8, bev: 0, loose: true }); }
        for (const s of [-1, 1]) k.bit(trim, 0, h - 0.12, s * (d / 2 + 0.4), w + 0.85, 0.16, 0.08); // fascia
        if (rich) {
          for (let u = -w / 2; u <= w / 2 + 0.01; u += 0.8) k.bit(trim, u, h - 0.2, d / 2 + 0.18, 0.1, 0.14, 0.4); // rafter tails
        }
      }
    }
    const pane = () => (R() < (o.dark ?? (lit ? 0.35 : 0.9)) ? 'pic:pane:#3a4654:0.5' : `pic:window:${o.tint || '#ffffff'}:${((o.glow || 1.3) * (0.6 + R() * 0.5)).toFixed(1)}`);
    k.box(trim, 0, h - 0.3, 0, w + 0.25, 0.3, d + 0.25); k.box('blocks:#807870', 0, -1, 0, w + 0.15, 1.6, d + 0.15);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const q = o.quoin || 'blocks:#a09890';
      if (rich && sz > 0) { // alternating quoin stones, laid nearly flush
        for (let v = 0.6, i = 0; v < h - 0.75; v += 0.5, i++) { const a = i % 2 ? 0.75 : 0.45, b = i % 2 ? 0.45 : 0.75; k.bit(q, sx * (w / 2 + 0.06 - a / 2), v, d / 2 + 0.06 - b / 2, a, 0.45, b); }
      } else k.box(q, sx * w / 2, 0, sz * d / 2, 0.4, h, 0.4);
    }
    for (let r = 1; r < rows; r++) k.box(trim, 0, r * 3 + 0.3, 0, w + 0.12, 0.12, d + 0.12);
    const shutters = !o.flat && G() < 0.6 ? G.pick(['#3e5a4a', '#4a5a70', '#6a3a2e', '#5a4a36']) : null;
    const face = (len, off, ry, door) => k.at(Math.sin(ry) * off, 0, Math.cos(ry) * off, ry, () => {
      const n = Math.max(1, Math.floor(len / 2.6));
      for (let r = 0; r < rows; r++) for (let c = 0; c < n; c++) {
        const wx = (c - (n - 1) / 2) * (len / n), wy = 1 + r * 3;
        if (r === 0 && c === (n >> 1) && door) { k.box('walnut', wx, 0, 0.06, 1.3, 2.3, 0.1); k.box(trim, wx, 2.3, 0.1, 1.7, 0.2, 0.25); for (const s of [-1, 1]) k.box(trim, wx + s * 0.72, 0, 0.08, 0.14, 2.3, 0.16); k.box('blocks', wx, -0.2, 0.4, 1.9, 0.35, 0.7); continue; }
        k.add(pane(), new THREE.PlaneGeometry(1, 1.4).translate(0, 0.7, 0), { x: wx, y: wy, z: 0.03 });
        k.box(trim, wx, wy - 0.12, 0.08, 1.3, 0.12, 0.2); k.box(trim, wx, wy + 1.4, 0.06, 1.25, 0.14, 0.15);
        for (const s of [-1, 1]) k.box(trim, wx + s * 0.55, wy, 0.04, 0.1, 1.4, 0.1);
        if (rich) {
          k.bit(trim, wx, wy, 0.05, 0.05, 1.4, 0.05); k.bit(trim, wx, wy + 0.85, 0.05, 1, 0.05, 0.05);
          if (shutters) for (const s of [-1, 1]) k.bit(shutters, wx + s * 0.88, wy, 0.04, 0.5, 1.4, 0.05);
          else if (o.flat && r > 0 && G() < 0.18) { // a little iron balcony
            k.bit('concrete:#908880', wx, wy - 0.25, 0.4, 1.8, 0.12, 0.8, { cast: true }); k.bit(IRON, wx, wy + 0.7, 0.78, 1.8, 0.04, 0.04);
            for (let b = -4; b <= 4; b++) k.bit(IRON, wx + b * 0.22, wy - 0.13, 0.78, 0.025, 0.83, 0.025);
            for (const s of [-1, 1]) k.bit(IRON, wx + s * 0.88, wy + 0.7, 0.4, 0.04, 0.04, 0.8);
          }
        }
      }
    });
    face(w, d / 2, 0, o.door !== false); face(d, w / 2, PI / 2); face(d, w / 2, -PI / 2);
  });
}
function ikrohHouse(k, x, z, ry, s = 1, snow) {
  const roof = snow ? 'snow' : 'slate:#8090a0';
  k.at(x, 0, z, ry, () => {
    building(k, 0, 0, 12, 7, 6.5, { wall: 'sandstone:#f0e6d8', roof, rh: 3.5, lit: 1, dark: 0.4 });
    building(k, 7.5, -1, 5, 6, 4.5, { wall: 'sandstone:#f0e6d8', roof, lit: 1 });
    k.put('turret', -6.5, 0, 2.5, 0, 1.05); k.put('turret', 5.5, 0, -3, 0, 0.8); k.put('turret', 10, 0, 1.5, 0, 0.6);
    k.box('blocks', -1, 6, -1.5, 1, 4.5, 1); k.box('blocks', 3, 6, -1, 0.8, 4, 0.8);
  }, s);
}
function table(k, x, z, chairs = 4, name = 'gametable') {
  k.put(name, x, 0, z);
  for (let i = 0; i < chairs; i++) { const a = i / chairs * TAU + 0.4; k.put('chair', x + Math.sin(a) * 1.15, 0, z + Math.cos(a) * 1.15, a + PI); }
}
function seats(k, r, n, a0 = 0, span = TAU) { for (let i = 0; i < n; i++) { const a = a0 + span * (i + 0.5) / n; k.put('highseat', Math.cos(a) * r, 0, Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a)), 1, { tint: ['#7a1a24', '#1a3a6a', '#6a5a1a', '#2a5a3a'][i % 4] }); } }
/** A board for dressing, with a plinth. */
function miniBoard(k, x, y, z, r, seed = 1, theme = 0, o = {}) {
  decorBoard(k, x, y, z, r, seed, theme, o);
  const hex = q => Array.from({ length: 6 }, (_, i) => [x + Math.cos(i * PI / 3) * q, z + Math.sin(i * PI / 3) * q]);
  if (!o.holo) { k.prism(o.rim || DARKWOOD, hex(r + 0.35), y, 0.22 * r / 6.5 + 0.08, { holes: [hex(r - 0.25)] }); k.prism(GOLD, hex(r + 0.4), y + 0.22 * r / 6.5 + 0.06, 0.04, { holes: [hex(r + 0.3)] }); }
}
function brazier(k, x, z, y = 0, light = true) { k.put('brazier', x, y, z); k.fire(x, y + 1.1, z, 0.6, light); }
function candles(k, x, z, light = true) { k.put('candelabra', x, 0, z); if (light) k.lamp(x, 2.4, z, '#ffb870', 10, 9, true); }
function lamp(k, x, z, ry = 0, c = '#ffc890', y = 0) { k.put('lampost', x, y, z, ry); k.lamp(x + Math.sin(ry) * 0.7, y + 3.4, z + Math.cos(ry) * 0.7, c, 16, 12); }
function floorlamp(k, x, z, i = 8) { k.put('floorlamp', x, 0, z); k.lamp(x, 1.9, z, '#ffc890', i, 8); }
function banner(k, x, y, z, ry, s, tint) { k.put('wallbanner', x, y, z, ry, s, { tint }); }
const face = (x, z, tx = 0, tz = 0) => Math.atan2(tx - x, tz - z);
/** Layout helper for sets shot from yaw 0: (right, back) -> [x, z]. */
function front(k, yaw = 0) { k.yaw = yaw; return (r, b) => view(r, b, yaw); }
function put(k, name, [x, z], ry = 0, s = 1, o, dy = 0) { return k.put(name, x, (k.height ? k.height(x, z) : 0) + dy, z, ry, s, o); }
function chandelier(k, x, y, z, s = 1, light = true) {
  k.beam(GOLD, [x, y + 1.5 * s, z], [x, y + 8, z], 0.03);
  for (let r = 0; r < 3; r++) {
    const R = (1.6 - r * 0.5) * s, n = 12 - r * 3; k.torus(GOLD, x, y + r * 0.6 * s, z, R, 0.05, { seg: 32 });
    for (let i = 0; i < n; i++) { const a = i / n * TAU, cx = x + Math.cos(a) * R, cz = z + Math.sin(a) * R; k.cyl('#e8e0c8', cx, y + r * 0.6 * s, cz, 0.03, 0.22, { seg: 5 }); k.ball('glow:#ffc070:4', cx, y + r * 0.6 * s + 0.28, cz, 0.06, { seg: 6, rings: 4 }); if (i % 3 === 0) k.beam(GOLD, [cx, y + r * 0.6 * s, cz], [x, y + (r * 0.6 + 0.7) * s, z], 0.02, { seg: 4 }); }
  }
  if (light) k.lamp(x, y - 0.5, z, '#ffc880', 40, 20, true);
}
/** Banks of tiered seating around a round hall. */
export function tiers(k, r0, n, a0, a1, o = {}) {
  const step = o.step || 1.1, rise = o.rise || 0.55, y0 = o.y || 0;
  for (let i = 0; i < n; i++) {
    const r = r0 + i * step, h = (i + 1) * rise, seg = Math.ceil((a1 - a0) * r / 1.2);
    const g = new THREE.CylinderGeometry(r, r, h, seg, 1, true, PI / 2 - a1, a1 - a0), idx = g.index.array;
    for (let j = 0; j < idx.length; j += 3) { const t = idx[j]; idx[j] = idx[j + 2]; idx[j + 2] = t; }
    const N = g.attributes.normal, uv = g.attributes.uv; for (let j = 0; j < N.count; j++) { N.setXYZ(j, -N.getX(j), 0, -N.getZ(j)); uv.setXY(j, uv.getX(j) * (a1 - a0) * r / 3.5, uv.getY(j) * h / 3.5); }
    k.add(o.wall || 'blocks:#908880', g, { y: y0 + h / 2, uv: 'keep', shape: { kind: 'arc', r, a0, a1, pad: step, test: (px, _, pz) => { const d = Math.hypot(px, pz); if (d < r || d > r + step) return false; let a = Math.atan2(pz, px); while (a < a0) a += TAU; return a <= a1; } } });
    k.add(o.top || o.wall || 'blocks:#908880', new THREE.RingGeometry(r, r + step, seg, 1, -a1, a1 - a0).rotateX(-PI / 2), { y: y0 + h, ao: false, shape: { kind: 'flat', test: (px, _, pz) => { const d = Math.hypot(px, pz); return d >= r && d <= r + step; } } });
    if (o.seat) {
      const m = Math.floor((a1 - a0) * r / 0.9);
      for (let j = 0; j < m; j++) { if (j % 12 === 11) continue; const a = a0 + (a1 - a0) * (j + 0.5) / m; k.box(o.seat, Math.cos(a) * (r + step * 0.7), y0 + h, Math.sin(a) * (r + step * 0.7), 0.7, 0.75, 0.14, { ry: -a - PI / 2, ao: false, cast: false }); k.box(o.seat, Math.cos(a) * (r + step * 0.5), y0 + h, Math.sin(a) * (r + step * 0.5), 0.7, 0.4, 0.45, { ry: -a - PI / 2, ao: false, cast: false }); }
    }
  }
}
/** A distant shore or mountain wall. */
function shore(k, key, o = {}) {
  const yaw = k.yaw ?? PI / 4, d = o.d || 90, w = o.w || 260, H = o.h || 20, y = o.y || -5;
  const g = new THREE.PlaneGeometry(w, 60, 80, 16).rotateX(-PI / 2), P = g.attributes.position, C = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const u = P.getX(i), v = -P.getZ(i) + 30, n = fbm2(u * 0.03 + (o.seed || 0), v * 0.05), ridge = 1 - Math.abs(fbm2(u * 0.015 + 7, 3.3) * 2 - 1);
    const h = sm(0, 30, v) * H * (0.35 + 0.9 * ridge * (0.6 + n)) - 2; P.setY(i, h);
    const s = 0.7 + 0.5 * n, snow = o.snow ? sm(H * 0.6, H * 0.9, h) * 2 : 0; C.set([s + snow, s + snow, s + snow * 1.1], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals();
  const [x, z] = view(o.x || 0, d + 30, yaw); k.add(key, g, { x, y, z, ry: yaw, ao: false, uvs: 3, cast: false, shape: { kind: 'sheet' } });
}

export const SETS = {
  // ------------------------------------------------------------ Chiark
  desert: { name: 'The desert shoot', mood: 'desert', open: true, weather: 'dust', r: 16, music: 'tense', sky: { ridge: 1.3 }, build(k) {
    const V = front(k, 0.3), back = (x, z) => depthOf(x, z, 0.3);
    land(k, SAND, 22, { amp: 1.6, flat: 5, yaw: 0.3, hills: 8, shape: (x, z, y) => y + (Math.sin(x * 0.25 + z * 0.18 + fbm2(x * 0.1, z * 0.1) * 3) * 0.5 + 0.5) * 1.6 * sm(5, 14, Math.hypot(x, z)) + sm(20, 60, back(x, z)) * 2 });
    for (const [r, b, rad, h, top] of [[-17, 28, 3.5, 8, 0.6], [-23, 34, 5, 6, 0.7], [16, 32, 3, 10, 0.55], [22, 38, 6, 7, 0.75], [4, 80, 16, 16, 0.8], [-45, 75, 18, 20, 0.8], [50, 80, 20, 14, 0.85], [8, 14, 1.3, 1.8, 0.6], [-8.5, 12, 1.6, 1.2, 0.7]]) { const [x, z] = V(r, b); crag(k, 'rock:#e0b890', x, k.height(x, z) - 0.5, z, rad, h, { top }); }
    const ok = (x, z) => back(x, z) > -3 || Math.hypot(x, z) < 6;
    spread(k, ['boulder', 'boulder2'], 16, { r0: 4, r1: 20, s0: 0.6, s1: 1.7, ok });
    spread(k, ['scrub', 'drygrass', 'drygrass'], 90, { r0: 3, r1: 30, clump: 0.4, s0: 0.6, s1: 1.2 });
    for (const [r, b, a] of [[-2.6, 2.5, 1], [2.8, 3.4, 2.5], [1.2, 5.5, 4], [-4.5, 5, 0.3]]) put(k, 'missile', V(r, b), a, 1.5, undefined, 0.12);
    put(k, 'crates', V(5.5, 7), 0.4, 0.7); put(k, 'sandbags', V(-5, 6.5), 0.8);
    for (let i = 0; i < 4; i++) { const [x, z] = V(0, 30); drift(k, 'missile', { x, z, y: 9 + i * 0.7, r: 16 + i, sp: 0.3, ph: i * 0.12, s: 2.5, tint: '#ff4030', shadow: false }); }
    k.fx = fx => fx.stream(3, () => { const [x, z] = V((Math.random() - 0.5) * 8, 3 + Math.random() * 3); fx.alpha.add(x, 0.2, z, 0.3, 0.8, 0, 4, 0.3, 1.6, 0.25, 0.22, 0.2, 0.25, 1); });
  } },
  club: { name: 'The club house shore', mood: 'gold', open: true, r: 14, music: 'calm', sky: { arc: 0.7, ridge: 0.5 }, build(k) {
    const V = front(k, 0), coast = (x, z) => -z + x * 0.25 - 5;
    land(k, SAND, 22, { amp: 0.5, flat: 4, yaw: 0, hills: 0, shape: (x, z, y) => y - sm(0, 12, coast(x, z)) * 3 + sm(8, 30, -x) * 2.5, col: (x, z) => { const w = 1 - 0.4 * sm(0, 5, coast(x, z)); return [w, w, w]; } });
    sea(k, -0.9, '#1d5a6a');
    k.at(-9, 0.3, -3, 1.0, () => { building(k, 0, -2, 10, 6, 3.6, { wall: 'plaster:#f0e6d0', flat: true, roof: 'planks' }); k.box('planks', 0, -1.5, 3, 11, 1.7, 4); for (let i = -5; i <= 5; i += 2.5) k.cyl('walnut', i, 0.2, 4.8, 0.1, 3); k.box('planks:#c8a888', 0, 3.2, 3, 11, 0.12, 4.4); drape(k, '#b85a3a:cloth', 0, 2.85, 5.2, 11, 0.35, { folds: 14, amp: 0.03 }); });
    for (const [x, z, s] of [[-6.5, -8, 1], [-13, 1, 1.1], [-4.5, -10, 0.8], [-15, -8, 1.2], [-20, -3, 1], [-11, -12, 0.9], [9.5, -3, 1]]) put(k, 'palm', [x, z], x, s);
    table(k, 4, -1.5, 3, 'rtable'); k.put('daybed', -3.6, 0, -2.6, 0.8); k.put('daybed', 5.5, 0, 1.5, -1.2);
    shore(k, 'wild', { d: 110, h: 14, x: 60, w: 200, y: -1 });
    drift(k, 'sailboat', { x: 15, z: -45, y: -1, r: 14, sp: 0.03, tint: '#c04030' }); drift(k, 'clipper', { x: -10, z: -80, y: -1, r: 20, sp: 0.015, s: 0.8 }); flock(k, 5, { y: 8, z: -10 });
    for (let i = 0; i < 3; i++) drift(k, 'drone', { x: 0, z: -6, y: 3 + i * 0.6, r: 5 + i * 2, sp: 0.2 - i * 0.3, ph: i * 2, tint: '#80c0ff' });
    k.sunOff = 10; k.sunEl = 4; k.stage = [0, 0.5];
  } },
  balcony: { name: 'A balcony over the lake', mood: 'night', open: true, r: 10, music: 'calm', sky: { arc: 1, ridge: 0.6 }, build(k) {
    front(k, 0);
    k.box('flag:#b0a8a0', 0, -0.6, 4, 30, 0.6, 16); k.box('blocks:#807870', 0, -8, 4, 30, 7.4, 16);
    k.balustrade('marble:#b0a898', [-15, 0, -3.8], [15, 0, -3.8]);
    k.at(-7.5, 0, 0, PI / 2, () => { k.wall('plaster:#c8b8a0', 0, 0, 14, 7, 0.4, 0, [-4, 0, 4].map(x => ({ x, w: 2, h: 3.6, y: 0.3, arch: true }))); k.box('glow:#ffb070:0.7', 0, 0, -0.4, 14, 5, 0.1); });
    table(k, -4.5, -1.5, 2); candles(k, -6.3, -3); k.put('topiary', 4.5, 0, -3); k.put('topiary', 8, 0, -3); k.put('flowers', 6.2, 0, -3.2);
    sea(k, -7, '#0a1a2c'); shore(k, 'rock:#505868', { d: 100, h: 12, y: -7 });
    skyline(k, ['tower'], 6, { y: -8, d0: 90, d1: 120, a0: -PI * 0.8, span: PI * 0.6, s0: 0.7, s1: 1.1 }); k.fog = [30, 260];
    k.lamp(-5, 3, 0, '#ffb070', 18, 12); k.height = () => 0; k.sunOff = -12; k.sunEl = 9; k.stage = [0.5, -1]; k.pitch = 0.1;
  } },
  university: { name: 'The university hall', mood: 'hall', r: 13, music: 'court', crowd: ['student', 'vossle', 'ren', 'dreltram', 'fors'], over: { sunI: 2.4 }, build(k) {
    room(k, 20, 16, { h: 8, floor: 'oak', wall: 'plaster:#e6d8c0', wainscot: 'oak:#e0d0c0', wainH: 1.2, trim: '#8a6a48:satin', winN: [{ x: -6, w: 2, h: 4.2, y: 2.2, arch: true }, { x: 6, w: 2, h: 4.2, y: 2.2, arch: true }], winW_: [{ x: -4.5, w: 2, h: 4.2, y: 2.2, arch: true }, { x: 4.5, w: 2, h: 4.2, y: 2.2, arch: true }], glass: 'glow:#5a70a0:0.5', ceil: 'oak:#807060', pilaster: 'oak' });
    hanging(k, 'tapestry', 0, 2, -7.98, 5.6, 4.2); hanging(k, 'tapestry', -9.98, 2, 0, 4.8, 3.6, PI / 2, '#e0d0c0'); hanging(k, 'battle', 12.5, 2.2, -7.98, 4.4, 2.8);
    for (const x of [-3.8, 3.8, 9.5]) k.column('oak', x, -7.6, 8, 0.28);
    for (const z of [-2.9, 2.9, 7]) k.column('oak', -9.6, z, 8, 0.28);
    for (let i = 0; i < 6; i++) k.box('oak:#a08870', -8 + i * 4, 7.5, 5, 0.4, 0.5, 26, { cast: false });
    table(k, -5.5, -4.5, 3); table(k, 5, -5, 3); table(k, -6.5, 2.5, 3); table(k, 9, -1, 2, 'cardtable'); table(k, 1, -6, 2, 'cardtable');
    k.mat('rug', -0.5, -0.5, 5, 3.5);
    k.put('bookcase', -9.7, 0, -7, PI / 2); k.put('statue', -8.8, 0, -6.8, 0.8, 1.2); k.put('potplant', 8, 0, -7.2, 0, 1.6); k.put('potplant', -9.2, 0, 6, 1, 1.6);
    for (let i = 0; i < 3; i++) drift(k, 'tray', { x: -2, z: -3, y: 1.3, r: 3 + i * 1.2, sp: 0.12 - i * 0.2, ph: i * 2 });
    for (let i = 0; i < 5; i++) { const x = -7 + i * 4, z = -4 + (i % 2) * 3; k.ball('glow:#ffd8a0:2.2', x, 5.2, z, 0.3); if (i % 2 === 0) k.lamp(x, 4.6, z, '#ffd0a0', 26, 16); }
    k.stage = [0, 0]; k.crowdAt = [[-3.5, -5.5], [3, -4], [-5, 0], [5.5, -2], [-1.5, -4.5]];
  } },
  ikroh: { name: 'Ikroh', mood: 'grey', open: true, weather: 'rain', r: 16, music: 'calm', sky: { arc: 0.6, ridge: 1.6 }, build(k, o) {
    front(k, 0); const snow = o.snow, edge = (x, z) => -z - 7 + x * 0.15 - Math.max(0, -x - 4) * 1.5;
    land(k, snow ? 'snow' : GREEN, 22, { amp: 1, flat: 6, yaw: 0, hills: 6, shape: (x, z, y) => y - sm(0, 6, edge(x, z)) * 14 + sm(14, 40, -x) * 8, vary: snow ? 0 : 0.25 });
    ikrohHouse(k, -13, -9, 0.75, 1, snow);
    k.cyl(snow ? 'snow:#c8d0dc' : 'flag', 0, -0.3, 0, 4.2, 0.33, { seg: 40 });
    sea(k, -10, snow ? '#1a2a3a' : '#2a4650'); shore(k, snow ? 'snow:#a0a8b8' : 'wild:#8090a0', { d: 80, h: 34, y: -10, snow: !snow, w: 320 });
    const dry = (x, z, y) => y > -0.4 && Math.hypot(x + 13, z + 9) > 10 && z < 3;
    spread(k, snow ? ['pine_snow'] : ['pine', 'tree', 'tree2'], 22, { r0: 8, r1: 30, ok: dry });
    woods(k, snow ? ['pine_snow'] : ['pine', 'treefar'], 40, { yaw: 0, ok: (x, z, y) => y > -0.4 && x < -8 });
    for (let i = 0; i < 40; i++) { const x = -10 + i * 2.2 + (i % 3), z = -(7 - x * 0.15) - 3 - (i % 4) * 1.2; k.many(snow ? 'pine_snow' : 'pine', x, k.height(x, z) - 0.5, z, i, 0.9 + (i % 5) * 0.15, { shadow: false }); }
    if (!snow) { spread(k, ['bush', 'bush_flower', 'fern'], 22, { r0: 5, r1: 16, ok: dry }); meadow(k, ['grass', 'wildflowers', 'grass'], 120, { r0: 4.5, ok: (x, z, y) => y > -0.3 }); k.put('cannon', 6.5, 0, -5, PI + 0.9, 0.7); }
    k.box('blocks:#a09890', -3.4, 0, -3.6, 2, 0.45, 0.6, { ry: 0.5 }); k.box('blocks:#a09890', -3.4, 0.45, -3.6, 2.2, 0.1, 0.7, { ry: 0.5 });
    for (let i = 0; i < 14; i++) { const x = -4 + i * 2, z = -(7 - x * 0.15) + 0.3; k.box('blocks', x, k.height(x, z) - 0.8, z, 2.05, 1.5, 0.5, { ry: 0.15 }); }
    k.lamp(-6, 3, -5, '#ffb870', 25, 14);
    if (!snow && k.mood === 'grey') mist(k, 8, { b0: 20, b1: 70, y: -6, w: 50, col: '#a0a8b0', a: 0.3, tall: 2, yaw: 0 });
    k.fog = [40, 320]; k.beast = [3.2, 2.6]; k.wide = { at: [-4, -5], size: 8, y: 3.5, pitch: 0.16 }; k.pitch = 0.13;
  } },
  lounge: { name: 'The lounge at Ikroh', mood: 'room', r: 10, music: 'calm', build(k, o) {
    const night = o.night;
    k.over = night ? { sunC: '#ffc890', sunI: 1.7, envI: 0.7, exp: 1.3, rim: [0.7, 0.45, 0.25], key: 0.25 } : { sunC: '#fff0d8', sunI: 3, envI: 1.1, exp: 1.15, rim: [0.5, 0.45, 0.4] };
    room(k, 13, 11, { h: 4.6, floor: 'parquet:#c8b8a8', wall: 'plaster:#b8a890', wainscot: 'panel', wainH: 1.3, trim: '#3a2418:satin', winN: [{ x: -4, w: 1.9, h: 2.8, y: 1.2, arch: true }, { x: 4, w: 1.9, h: 2.8, y: 1.2, arch: true }], winW_: [{ x: -3, w: 1.9, h: 2.8, y: 1.2, arch: true }, { x: 3, w: 1.9, h: 2.8, y: 1.2, arch: true }], glass: night ? 'glow:#2a3c66:0.6' : 'glow:#d8e8f0:1.3', drape: 'jacquard:#c0a0a0', ceil: 'walnut:#807060' });
    for (let i = 0; i < 6; i++) k.box(DARKWOOD, -5 + i * 2.6, 4.3, 6, 0.25, 0.3, 23, { cast: false });
    k.put('hearth', 0, 0, -5.05, 0, 0.9); k.fire(0, 0.25, -4.95, 0.5); k.box('flag', 0, 0, -4.2, 3.6, 0.03, 1.4);
    picture(k, 'painting', 0, 2.4, -4.72, 1.5, 1.1);
    k.mat('rug', 0, -0.6, 5.4, 3.8);
    k.put('couch', -3.5, 0, -1.2, PI / 2 - 0.2, 1, { tint: '#3c3a48' }); k.put('couch', 3.4, 0, -2.6, -PI / 2 + 0.5, 1, { tint: '#3c3a48' });
    k.put('gametable', -1.6, 0, -3.2, 0, 0.9);
    k.put('bookcase', -6.25, 0, 0, PI / 2, 1.1); k.put('bookcase', 6.6, 0, -5.25, 0, 1.1); k.put('bookcase', 9, 0, -5.25, 0, 1.1);
    k.put('armchair', 2.2, 0, -4.3, -0.5, 1.05); k.put('cabinet', -6, 0, 6, PI / 2, 0.8);
    k.put('bust', 1.05, 1.87, -5.05, 0.3, 0.9); k.put('vase', -1.05, 1.87, -5.05, 0, 0.8);
    floorlamp(k, -5.6, -4.6, night ? 10 : 3); k.put('sidetable', -3.6, 0, 0.9); k.put('sidetable', 4.6, 0, -3.9); k.put('potplant', 5.6, 0, -4.8, 0, 1.3);
    k.put('sconce', -2.2, 2.3, -5.5); k.put('sconce', 2.2, 2.3, -5.5);
    if (night) { k.lamp(0, 1.2, -3.6, '#ff9040', 16, 10, true); k.lamp(1, 3.8, 1, '#ffc890', 10, 12); glowPool(k, 0, 0.04, -3.4, 5, 4, '#ff8030', 0.25); }
    else beams(k, '#fff0d0', 0.12, 7);
    k.stage = [0.2, 0.2]; k.spacing = 0.9;
  } },
  study: { name: 'Gurgeh\'s balcony', mood: 'night', open: true, over: { sunI: 1.7 }, r: 9, music: 'mystery', sky: { arc: 1, ridge: 1.5 }, build(k) {
    front(k, 0);
    k.cyl('flag:#a8a8b0', 0, -0.6, 1, 6, 0.6, { seg: 64 }); k.cyl('sandstone:#a0a0a8', 0, -14, 1, 5.6, 13.4, { r1: 5.9, seg: 48 });
    for (let i = 0; i < 20; i++) { const a = PI * 0.85 + i / 20 * PI * 1.3, b = a + PI * 1.3 / 20; k.rail(IRON, [Math.cos(a) * 5.85, 0, 1 + Math.sin(a) * 5.85], [Math.cos(b) * 5.85, 0, 1 + Math.sin(b) * 5.85], 1, { gap: 0.5, r: 0.025 }); }
    // the house wall on the left with lit doors
    k.at(-6.5, 0, 0, PI / 2 - 0.5, () => { k.box('sandstone:#a0a0a8', 0, -14, -3, 12, 24, 6); for (const x of [-2, 1.5]) { k.wallShape('glow:#ffb870:0.8', archPts(x, 0.05, 1.8, 3.2, true), 0, 0, 0.02, 0.04); k.box('#2a1c14', x, 0, 0.06, 0.08, 3.1, 0.06); k.box('#2a1c14', x, 2.2, 0.06, 1.8, 0.08, 0.06); } });
    k.put('desk', -3.6, 0, -1.6, 1.1, 1); k.put('chair', -2.9, 0, -1.2, -2);
    holoPanel(k, 3.0, 1.6, -2.4, 1.6, 0.9, -0.6, '#70b0ff', 0.8); holoPanel(k, 3.9, 1.45, -1.2, 0.9, 0.55, -1.1, '#70b0ff', 0.55);
    k.lamp(2.6, 1.8, -1.6, '#6090ff', 8, 7); k.lamp(-4.5, 2.2, -1, '#ffb870', 12, 9);
    sea(k, -14, '#0c1a2c'); shore(k, 'rock:#404a60', { d: 70, h: 30, y: -14, w: 300 });
    for (let i = 0; i < 50; i++) { const a = PI + (i / 50) * PI, d = 18 + (i * 7.3) % 20; if (Math.abs(Math.cos(a)) < 0.45) continue; k.many('pine', Math.cos(a) * d, -14 + (i % 3), Math.sin(a) * d, i, 1.3 + (i % 4) * 0.3, { shadow: false }); }
    k.fog = [30, 260];
    k.height = () => 0; k.stage = [0, -1]; k.pitch = 0.1; k.sunOff = -8; k.sunEl = 10; k.deep = -30;
  } },
  transit: { name: 'Beneath the Plate', mood: 'space', open: true, r: 12, music: 'mystery', over: { envI: 0.6, sunI: 2.6 }, build(k, o) {
    front(k, 0.25);
    k.box('paving:#a0a8b8', 0, -0.5, 3, 40, 0.5, 12); k.box('#20242c:satin', 0, -2, 3, 40, 1.5, 12);
    k.box('metal:#808890', 0, 0, -3, 40, 0.9, 0.4); k.box('glass:#80a0c0:0.08', 0, 0.9, -3, 40, 4.5, 0.05);
    for (let x = -18; x <= 18; x += 4.5) { k.box('#3a3e48:hull', x, 0, -3, 0.3, 5.4, 0.5); k.beam('#3a3e48:hull', [x, 5.3, -3], [x, 6.2, 1], 0.15, { square: true }); }
    k.box('#3a3e48:hull', 0, 5.2, -3, 40, 0.4, 0.6); k.box('glow:#80c0ff:1.5', 0, 0.02, -2.7, 40, 0.04, 0.06); k.box('glow:#ffe0b0:1.6', 0, 5.15, -2.7, 40, 0.05, 0.1);
    k.floor('#2a2e36', 0, 6, 40, 10, 6.2, { rx: PI, cast: false });
    for (const x of [-4.5, 4.5, 9]) k.put('couch', x, 0, -2.1, 0, 0.9, { tint: '#4a5a70' });
    k.put('potplant', -7.5, 0, -2.2, 0, 1.3); holoPanel(k, 7, 2.2, -2.7, 1.6, 0.9, 0, '#80c0ff', 0.7);
    // the underside of the Plate overhead
    const under = (x, z) => 26 - fbm2(x * 0.04, z * 0.04) * 22;
    k.terrain('rock:#6a6470', 320, 200, 60, under, { z: -90, flip: true, uvs: 3, col: (x, z, y) => { const v = 0.5 + (26 - y) * 0.04; return [v, v, v]; } });
    const r = rng(5); for (let i = 0; i < 70; i++) { const x = r.r(-130, 130), z = r.r(-170, -25); k.ball(i % 3 ? 'glow:#ffb060:2.5' : 'glow:#80c0ff:2.5', x, under(x, z) - 0.3, z, r.r(0.25, 0.6), { seg: 6, rings: 4 }); }
    for (let i = 0; i < 6; i++) { const x = -80 + i * 32; k.cyl('#3a3e48:hull', x, -40, -60 - (i % 2) * 30, 1.2, 70, { seg: 10 }); k.cyl('glow:#80c0ff:1', x + 1.2, -40, -60 - (i % 2) * 30, 0.1, 70, { seg: 4 }); }
    if (o.ship) { const s = k.put('limiting', -8, 1, -62, 1.25, 1.1); k.tick((dt, t) => { s.position.y = 1 + Math.sin(t * 0.4) * 0.4; }); k.lamp(10, 10, -25, '#a0c0ff', 300, 60); }
    else { drift(k, 'transit', { x: 0, z: -40, y: 3, r: 30, sp: 0.12 }); drift(k, 'transit', { x: 10, z: -60, y: -4, r: 40, sp: -0.08, ph: 2 }); }
    k.lamp(0, 4.5, 0, '#c0d8ff', 20, 14); k.lamp(-8, 4.5, 0, '#c0d8ff', 14, 12); k.height = () => 0; k.stage = [0, 0.3]; k.pitch = 0.12;
  } },
  train: { name: 'The old maglev', mood: 'day', open: true, r: 14, music: 'calm', sky: { arc: 0.6, ridge: 1.4 }, build(k) {
    // an observation carriage crossing a gorge
    front(k, 0.35);
    const RED = '#5a1e1e:satin';
    k.box('parquet', 0, -0.4, 3, 24, 0.4, 11); k.box(RED, 0, -1.6, 3, 24.4, 1.2, 11.4); k.box(GOLD, 0, -0.7, -2.72, 24.5, 0.1, 0.05);
    k.wall('panel', 0, -2.6, 24, 3.6, 0.2, 0, [-9, -6, -3, 0, 3, 6, 9].map(x => ({ x, w: 2.3, h: 1.7, y: 1.0 })));
    for (let x = -9; x <= 9; x += 3) { k.box(GOLD, x, 0.94, -2.5, 2.5, 0.06, 0.3); k.box(GOLD, x, 2.7, -2.5, 2.5, 0.06, 0.2); drape(k, 'jacquard', x - 1.3, 1, -2.42, 0.4, 1.9, { folds: 3 }); drape(k, 'jacquard', x + 1.3, 1, -2.42, 0.4, 1.9, { folds: 3 }); }
    k.box(GOLD, 0, 3.0, -2.48, 24, 0.05, 0.05);
    k.floor('oak:#a89888', 0, 3, 24, 11.4, 3.6, { rx: PI, cast: false });
    for (let x = -10.5; x <= 10.5; x += 3) { k.box(DARKWOOD, x, 3.45, 3, 0.15, 0.15, 11, { cast: false }); k.put('sconce', x, 1.9, -2.5); }
    for (const x of [-4.5, 4.5, -9, 9]) { k.put('cardtable', x, 0, -1.5, 0, 0.8); k.put('armchair', x - 1.3, 0, -1.5, PI / 2, 0.9); k.put('armchair', x + 1.3, 0, -1.5, -PI / 2, 0.9); k.put('goblets', x + 0.3, 0.63, -1.5, 0, 1.2); }
    runner(k, 0, 0.6, 1.4, 24, PI / 2, 0.015, '#c8b8b0');
    // the gorge sliding past
    const g = new THREE.Group(); k.root.add(g);
    const L = 240;
    for (let c = 0; c < 2; c++) {
      const geo = new THREE.PlaneGeometry(L, 90, 60, 20).rotateX(-PI / 2), P = geo.attributes.position, C = new Float32Array(P.count * 3), uv = geo.attributes.uv;
      for (let i = 0; i < P.count; i++) {
        const u = P.getX(i), v = -P.getZ(i) + 45, a = (u / L) * TAU, n = fbm2(Math.cos(a) * 6 + 10, Math.sin(a) * 6 + v * 0.06);
        const h = sm(5, 30, v + (n - 0.5) * 30) * (26 + n * 22) - 22; P.setY(i, h); uv.setXY(i, u / 12, v / 12 + h / 12);
        const gr = sm(4, 12, h + n * 6); C.set([1 - gr * 0.45, 0.95 + gr * 0.1, 0.9 - gr * 0.5], i * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo); m.position.set(c * L - L / 2, 0, -75); m.userData.ownGeo = true; g.add(m); (k.late ||= []).push([m, 'rock']);
    }
    const trees = new THREE.Group(); k.root.add(trees);
    for (let i = 0; i < 26; i++) { const m = model(i % 4 ? 'pine' : 'island', { shadow: false }); const isl = i % 4 === 0; m.scale.setScalar(isl ? 1.3 : 1.8 + (i % 3) * 0.4); m.rotation.y = i; m.position.set(i * 9 - 120, isl ? 6 + (i % 3) * 3 : -16, isl ? -28 - (i % 3) * 6 : -34 - (i % 5) * 3); trees.add(m); }
    k.tick(dt => { for (const m of g.children) { m.position.x -= dt * 8; if (m.position.x < -L * 1.5 + 60) m.position.x += 2 * L; } for (const m of trees.children) { m.position.x -= dt * 8; if (m.position.x < -120) m.position.x += 234; } });
    sea(k, -20, '#1c4a50'); k.height = () => 0; k.stage = [0, 0.4]; k.pitch = 0.1; k.swing = 0.6; k.lamp(0, 3, 0, '#ffd8a0', 10, 10); k.lamp(-6, 3, 0, '#ffd8a0', 8, 10);
  } },
  tronze: { name: 'Tronze', mood: 'gold', open: true, r: 15, music: 'court', sky: { arc: 0.8, ridge: 1.8 }, build(k, o) {
    // a terrace on the cliff beside the kilometre falls
    front(k, 0.2);
    k.box('flag:#c8b8a8', -6, -0.6, 6, 26, 0.6, 22); k.box('blocks:#807870', -6, -30, 6, 25.6, 29.4, 21.6);
    k.balustrade('marble:#c0b8a8', [-8, 0, -4.8], [6.8, 0, -4.8]); k.balustrade('marble:#c0b8a8', [6.8, 0, -4.8], [6.8, 0, 16]);
    cliff(k, 'rock:#9a9088', -30, -14, 60, 90, 0.5, 1, 50); cliff(k, 'rock:#8a8078', 10, -62, 130, 120, 0, 2, 60, { rough: 1.6 }); cliff(k, 'rock:#807870', 60, -30, 70, 110, -0.9, 3, 50, { rough: 1.5 });
    const glow = o.night ? 0.9 : 0.15;
    const w = waterfall(16, 110, '#a8c0d0', glow); w.position.set(-12, 5, -52); k.root.add(w);
    const w2 = waterfall(6, 100, '#a8c0d0', glow * 0.7); w2.position.set(3, 0, -50); k.root.add(w2);
    building(k, -12, -6, 9, 6, 7, { wall: 'sandstone', roof: 'slate:#708090', ry: 0.7, lit: 1 });
    for (let i = 0; i < 5; i++) building(k, -16 - i * 3 + (i % 2) * 6, -16 - i * 2, 5, 4, 4, { y: 8 + i * 5, wall: 'plaster:#e0d0b8', roof: i % 2 ? 'clayroof' : 'slate', ry: 0.5, lit: 1 });
    for (let i = 0; i < 6; i++) building(k, 14 + i * 9, -50 + (i % 2) * 3, 6, 5, 6, { y: -6 + (i % 3) * 9, wall: 'plaster:#d0c0a8', roof: 'slate', lit: 1, dark: 0.1 });
    k.put('tower', 40, -40, -40, 0, 2.2); k.box('marble:#a0a0a0', 28, 12, -44, 30, 0.8, 2.5, { ry: 0.3 });
    k.put('pergola', -6.5, 0, -1.5, 0.4, 1);
    for (const x of [-3, 2, 5.5]) k.put(x === 2 ? 'bush_flower' : 'topiary', x, 0, -4.2, 0, 0.9);
    k.put('flowers', -0.5, 0, -4.3);
    stringLights(k, [-8, 4.2, -4.5], [6.8, 4.2, -4.5], 14); stringLights(k, [-8, 4.6, -3], [6.8, 4, 3], 14);
    for (const [x, z] of [[6.8, -4.8], [6.8, 3]]) k.cyl(IRON, x, 0, z, 0.06, 4.3);
    drift(k, 'dirigible', { x: 5, z: -35, y: 14, r: 18, sp: 0.03, s: 0.6 });
    k.lamp(0, 4, -2, '#ffb070', 24, 16); k.lamp(6, 2, -4, '#80c0ff', 16, 14);
    k.fx = fx => fx.stream(6, () => fx.alpha.add(-12 + (Math.random() - 0.5) * 16, -20, -48, 0.5, 2, 1, 6, 5, 12, 0.6, 0.65, 0.7, 0.15, 1));
    k.height = () => 0; k.stage = [0.5, -1.2]; k.deep = -40; k.pitch = 0.12; k.fog = [40, 200];
  } },
  hafflis: { name: 'Hafflis\'s terrace', mood: 'night', open: true, r: 12, music: 'mystery', crowd: ['student', 'vossle', 'ren', 'dreltram', 'fors'], sky: { arc: 0.8, ridge: 1.6 }, build(k) {
    front(k, 0.15);
    k.box('flag:#b0a8a0', 0, -0.6, 2, 40, 0.6, 24); k.box('blocks:#807870', 0, -20, 2, 40, 19.4, 24);
    // stone arches over the parapet
    for (let i = -3; i <= 3; i++) { k.wall('blocks:#b0a898', i * 5, -9.5, 5, 6, 0.7, 0, [{ x: 0, w: 3.8, h: 5, y: 0.9, arch: true }]); k.many(i % 2 ? 'bush_flower' : 'bush', i * 5 + 2.5, 4.6, -9.1, i, 0.9); k.many('bush', i * 5 + 2.5, 0, -8.8, i, 0.8); }
    // the great stone table with its channel of coals
    k.box('blocks:#a09890', -3, 0, -5.6, 9, 0.8, 2); k.box('marble:#a09890', -3, 0.8, -5.6, 9.4, 0.12, 2.3); k.box('glow:#ff5010:2.2', -3, 0.92, -5.6, 8, 0.03, 0.4);
    for (let i = 0; i < 4; i++) k.fire(-6 + i * 2, 0.95, -5.6, 0.22, i % 2 === 0);
    k.beam(IRON, [-7, 1.5, -5.6], [1, 1.5, -5.6], 0.015); for (const x of [-7, 1]) k.cyl(IRON, x, 0.9, -5.6, 0.03, 0.65);
    for (let i = 0; i < 12; i++) k.ball(i % 2 ? '#8a4a2a' : '#6a8a3a', -6.6 + i * 0.65, 1.42, -5.6, 0.06, { seg: 6, rings: 4 });
    for (let i = 0; i < 6; i++) k.put('goblets', -6.5 + i * 1.4, 0.92, -4.8, i, 1.2);
    for (let i = 0; i < 5; i++) k.cyl('#8a8a90:metal', -1 + i * 0.35, 0.92, -6.4, 0.1, 0.18, { r1: 0.13, seg: 10 });
    // the Stricken game
    k.cyl('blocks', 4.5, 0, -5, 1.1, 0.8, { seg: 8 }); k.cyl('marble:#8a8480', 4.5, 0.8, -5, 1.4, 0.12, { seg: 8 });
    k.put('webframe', 4.5, 1.75, -5, 0.4, 0.22);
    const r = rng(3); for (let i = 0; i < 14; i++) k.ball(i % 2 ? 'glow:#60a0ff:2' : 'glow:#ff6050:2', 4.5 + r.i(3) * 0.45 - 0.45, 1.25 + r.i(3) * 0.5, -5 + r.i(3) * 0.45 - 0.45, 0.08, { seg: 8, rings: 6 });
    k.lamp(4.5, 2.5, -4, '#a0b0ff', 8, 7);
    for (let i = 0; i < 4; i++) stringLights(k, [-12 + i * 7, 5, -9], [-8 + i * 7, 4.2, 2], 10);
    stringLights(k, [-10, 4.4, -3], [10, 4.4, -3], 16);
    for (const x of [-10, 10]) k.cyl(IRON, x, 0, -3, 0.07, 4.5);
    k.put('instrument', 8, 0, -7, -0.6, 0.7); k.put('rtable', 8.5, 0, -3); k.put('firepit', -8.5, 0, -2, 0, 1.2); k.fire(-8.5, 0.3, -2, 0.7, false);
    cliff(k, 'rock:#707888', 0, -70, 200, 100, 0, 4, 30, { rough: 2 });
    const w = waterfall(14, 80, '#8098b0', 0.4); w.position.set(10, -10, -60); k.root.add(w);
    k.lamp(0, 4.2, -2, '#ffb070', 26, 16); k.lamp(-5, 4, -2, '#ff9060', 14, 12);
    k.height = () => 0; k.stage = [0.5, -1]; k.crowdAt = [[-5, -3.8], [2.2, -6.5], [6.8, -5.5], [-1.8, -7.6], [7, -1.5]]; k.deep = -30;
  } },
  woods: { name: 'The woods above Hassease', mood: 'storm', open: true, weather: 'rain', r: 14, music: 'tense', over: { sunI: 1.6, envI: 1 }, build(k) {
    front(k, 0);
    const path = (x, z) => Math.abs(x - Math.sin(z * 0.15) * 2.5 - z * 0.1);
    land(k, 'forest', 20, { amp: 1.6, flat: 5, yaw: 0, hills: 8, col: (x, z) => { const p = sm(2.2, 0.8, path(x, z)); return [0.75 + p * 0.6, 0.95 + p * 0.2, 0.7 + p * 0.3]; } });
    const off = (x, z) => path(x, z) > 3 && z < 2;
    spread(k, ['tree_twist', 'tree_twist', 'pine', 'tree2'], 40, { r0: 5.5, r1: 28, ok: off, s0: 1, s1: 1.5 });
    woods(k, ['pine', 'treefar', 'tree_twist'], 50, { yaw: 0, ok: (x, z) => path(x, z) > 3 });
    meadow(k, ['fern', 'grass', 'fern'], 160, { r0: 2, ok: (x, z) => path(x, z) > 1.6 });
    spread(k, ['bush'], 20, { r0: 4, r1: 20, ok: off }); spread(k, ['mossrock', 'mossrock2', 'stump'], 10, { r0: 4, r1: 16, ok: off, s0: 0.6, s1: 1 });
    mist(k, 10, { b0: 8, b1: 40, y: 1.5, col: '#707a88', a: 0.3, yaw: 0 }); k.fog = [10, 70];
  } },
  village: { name: 'Celleck', mood: 'day', open: true, r: 14, music: 'calm', crowd: ['student', 'vossle', 'ren'], sky: { arc: 0.6 }, build(k) {
    land(k, GREEN, 22, { amp: 1, flat: 13 });
    k.cyl('flag:#d0c8b8', 0, -0.4, 0, 12, 0.44, { seg: 48 }); k.torus('blocks:#a09890', 0, 0.03, 0, 6, 0.12, { seg: 64 });
    for (let i = 0; i < 13; i++) { const a = PI * 0.8 + i * 0.16; k.at(Math.cos(a) * 12.5, 0, Math.sin(a) * 12.5, -a - PI / 2, () => { k.wall('whitewall:#a8d0a8', 0, 0, 2.05, 4, 0.6, 0, [{ x: 0, w: 1.4, h: 3, y: 0.01, arch: true }]); k.box('whitewall:#90b090', 0, 0, -2.5, 2.4, 6.5, 0.5); k.box('whitewall:#a8d0a8', 0, 4, -1.2, 2.1, 2.5, 2.9); k.pic('pane:#405060:0.6', 0, 4.6, 0.27, 0.9, 1.3); k.box('whitewall', 0, 4.5, 0.3, 1.2, 0.1, 0.2); k.roof('clayroof', 0, 6.5, -1.3, 2.3, 1.3, 3.8); if (i % 2) k.box(i % 4 === 1 ? '#c05040:cloth' : '#d0a040:cloth', 0, 3.3, 0.9, 1.8, 0.06, 1.4, { rx: 0.3 }); }); }
    k.put('pavilion', -4.5, 0, -5.5, 0, 0.9); k.put('tzile', -3.8, 4.2, -4.8, 0.8, 1.1);
    k.put('fountain', 4.5, 0, -5, 0, 0.7);
    k.fx = fx => fx.stream(30, () => fx.add.add(4.5, 2.4, -5, (Math.random() - 0.5) * 1.6, 2.5, (Math.random() - 0.5) * 1.6, 0.9, 0.05, 0.04, 0.6, 0.8, 1, 0.7, 0, 0, 7));
    woods(k, ['tree', 'tree_blossom', 'treefar'], 50, { r0: 17 });
    for (const [x, z] of [[8, -3], [-8.5, 1.5]]) k.put('tree_blossom', x, 0, z, x, 0.8);
    k.put('bench', -4, 0, 1.5, 1.6, 1.2); k.put('flowers', 5, 0, -1, -0.8); k.put('flowers', -1, 0, -9);
    drift(k, 'dirigible', { x: -50, z: -50, y: 16, r: 14, sp: 0.03, s: 0.8, tint: '#c03020' }); flock(k, 6, { y: 8, r: 7 }); k.stage = [1, 1];
  } },
  apartment: { name: 'Chamlis\'s apartment', mood: 'room', over: { sunC: '#fff0d8', sunI: 2.8, envI: 1 }, r: 8, music: 'calm', build(k) {
    room(k, 11, 9, { h: 4.2, floor: 'oak', wall: 'sandstone:#f0d8b8', trim: '#e8e0d0:satin', winN: [{ x: -3, w: 2, h: 2.6, y: 0.9, arch: true }, { x: 3, w: 2, h: 2.6, y: 0.9, arch: true }], winW_: [{ x: 3, w: 1.8, h: 2.6, y: 0.9, arch: true }], glass: 'glow:#cfe8ff:1.1', ceil: 'plaster:#c0b0a0' });
    for (let i = 0; i < 40; i++) { k.ball('#f8f4ff:gloss', -5.3 + i * 0.4, 3.7, -4.47, 0.05, { seg: 8, rings: 6 }); k.ball('#f8f4ff:gloss', -5.47, 3.7, -4.3 + i * 0.4, 0.05, { seg: 8, rings: 6 }); }
    // mirrorfish tank set into the wall
    k.box('sandstone:#d8c0a0', -5.3, 0, -1, 0.5, 0.9, 3.6); k.pic('tank:#ffffff:0.9', -5.44, 0.9, -1, 3.2, 1.6, { ry: PI / 2 }); k.box('sandstone:#d8c0a0', -5.3, 2.5, -1, 0.5, 0.3, 3.6);
    for (const s of [-1, 1]) k.box('sandstone:#d8c0a0', -5.3, 0.9, -1 + s * 1.7, 0.5, 1.6, 0.2);
    for (let i = 0; i < 9; i++) { const f = k.put('fish', -5.3, 1.3, -1, 0, 0.6, { tint: '#e0f0ff', all: '#e0f0ff', shadow: false }); k.tick((dt, t) => { const a = t * 0.5 + i * 0.7; f.position.set(-5.3, 1.3 + (i % 4) * 0.28 + Math.sin(t + i) * 0.05, -1 + Math.sin(a) * 1.3); f.rotation.y = Math.cos(a) > 0 ? 0 : PI; }); }
    k.box('glass:#80d0e0:0.15', -5.1, 0.9, -1, 0.03, 1.6, 3.2); k.lamp(-4.3, 1.7, -1, '#40c0e0', 5, 6);
    k.put('bookcase', 0, 0, -4.25); k.put('armchair', 3.3, 0, -3, -0.5, 1.05); k.put('sidetable', 4.6, 0, -3.6); k.mat('rug2', 0.3, 0.3, 4.4, 3.1);
    k.put('rtable', -4.4, 0, 1.6, 0, 0.6); k.put('vase2', -4.4, 0.6, 1.6, 0, 1.5); k.put('potplant', -4.8, 0, -3.8, 0, 1.3); k.put('screen', 5.5, 0, -1.5, -1.2, 1.2);
    picture(k, 'abstract', 0, 2.7, -4.47, 1.2, 0.9); beams(k, '#fff0d8', 0.08, 6);
    k.stage = [0.3, 0.3];
  } },
  cellar: { name: 'The cellar at Ikroh', mood: 'castle', r: 8, music: 'mystery', over: { sunI: 1.6, exp: 1.35, key: 0.25 }, build(k) {
    room(k, 11, 9, { h: 4, floor: 'flag:#b0a8a0', wall: 'blocks:#a09890', winN: 0, trim: '#2a2420', ceil: 'blocks:#605850' });
    for (let i = 0; i < 5; i++) k.box(DARKWOOD, -4 + i * 2.5, 3.7, 6, 0.3, 0.3, 21, { cast: false });
    for (let i = 0; i < 5; i++) k.put('barrel', -4.7 + (i % 3) * 0.9, 0, -3.8 + (i > 2 ? 0.95 : 0), i, 1.1);
    for (let i = 0; i < 4; i++) k.put('barrel', 2.5 + i, 0, -3.8, i, 1.1);
    k.put('shelf', -5.1, 0, 0.5, PI / 2, 1.1); k.put('shelf', -5.1, 0, 2.2, PI / 2, 1.1); k.put('crates', 4.3, 0, -1.8, 0.5, 0.8); k.put('chest', -3.6, 0, 3.2, 1.2, 1.2);
    k.stairs('blocks:#a09890', 0, 0, -1.8, 1.6, 9, 0.3, 0.3, 0); k.box('glow:#ffd8a0:0.8', 0, 2.6, -4.45, 1.4, 1.3, 0.05);
    const s = shaft(1, 5, '#ffd8a0', 0.12); s.position.set(0, 3.6, -4.3); s.rotation.x = -0.7; k.root.add(s);
    k.put('lantern', -2.5, 0.9, -1.8, 0, 1.2); k.box('walnut', -2.5, 0, -1.8, 0.8, 0.9, 0.8); k.lamp(-2.3, 1.8, -1.5, '#ffa050', 18, 12, true); k.lamp(1.5, 3, 1, '#ffc890', 8, 10);
    k.stage = [0.6, 0.8];
  } },
  hills: { name: 'The hills beyond Ikroh', mood: 'day', open: true, weather: 'petals', r: 15, music: 'calm', sky: { arc: 0.7, ridge: 1.5 }, build(k) {
    front(k, 0);
    land(k, GREEN, 22, { amp: 2, flat: 5, yaw: 0, hills: 22, shape: (x, z, y) => y - sm(10, 40, -z) * 5 * (1 - sm(50, 110, -z)) + sm(8, 30, Math.abs(x)) * 3 });
    const h = k.height;
    k.put('tree_autumn', -5, h(-5, -6), -6, 0, 1.4);
    spread(k, ['tree', 'tree2', 'tree_autumn', 'pine'], 26, { r0: 10, r1: 30, ok: (x, z) => z < 0 && Math.abs(x) > 6 });
    woods(k, ['treefar', 'pine', 'tree_autumn'], 70, { yaw: 0, r1: 90 });
    meadow(k, ['grass', 'wildflowers', 'grass', 'fern'], 220, { r0: 1.8 }); spread(k, ['bush', 'bush_flower'], 16, { r0: 6, r1: 22, ok: (x, z) => z < 0 }); spread(k, ['mossrock', 'mossrock2'], 6, { r0: 6, r1: 18, ok: (x, z) => z < 0 });
    for (let i = 0; i < 4; i++) { const x = 4 + i * 1.6, z = -8 - (i % 2) * 2; k.put('feyl', x, h(x, z), z, 2 + i, 0.9); }
    drift(k, 'glider', { x: 5, z: -45, y: 16, r: 18, sp: 0.12, bank: 0.4, s: 0.7, tint: '#e04030' }); drift(k, 'island', { x: -10, z: -70, y: 18, r: 20, sp: 0.01, s: 2 });
    shore(k, 'wild:#90a0b0', { d: 130, h: 40, y: -5, snow: true, w: 360 });
  } },

  // ------------------------------------------------------------ the voyage
  space: { name: 'Deep space', mood: 'space', open: true, r: 18, music: 'voyage', vista: true, build(k, o) {
    const s = k.put('limiting', 0, 0, 0, 1.9, 1);
    k.tick((dt, t) => { s.position.y = Math.sin(t * 0.5) * 0.3; s.rotation.z = Math.sin(t * 0.3) * 0.04; });
    k.fx = fx => fx.stream(40, () => { const p = new THREE.Vector3(0, 0, -15.5).applyMatrix4(s.matrixWorld); fx.add.add(p.x, p.y, p.z, 0, 0, 0, 0.5, 1.6, 0.4, 0.6, 1.2, 4, 0.5, 0); });
    if (o.planet) { const [x, z] = view(-30, 110); const p = planet(30, o.planet, new THREE.Vector3(1, 0.35, -0.2)); p.position.set(x, 2, z); p.rotation.z = 0.3; k.root.add(p); k.tick(dt => { p.userData.spin.rotation.y += dt * 0.01; }); }
    if (o.escort) for (const d of [-1, 1]) { const [x, z] = view(d * 20, 40 + d * 8); const c = k.put('cruiser', x, d * 8, z, 1.9, 0.6); k.tick((dt, t) => { c.position.y = d * 8 + Math.sin(t * 0.4 + d) * 0.3; }); }
    if (o.gsv) { s.scale.setScalar(0.3); const [x, z] = view(9, -14); s.position.set(x, -3, z); const [gx, gz] = view(-4, 45); const g = k.put('gsv', gx, 6, gz, 1.9, 1.3); k.tick((dt, t) => { g.position.y = 6 + Math.sin(t * 0.2) * 0.2; s.position.y = -3 + Math.sin(t * 0.5) * 0.2; }); k.ball('field:#80b0ff:0.16', gx, 6, gz, 42, { sy: 0.32, seg: 32, rings: 16 }); }
    if (o.rocks) { const r = rng(3); for (let i = 0; i < 16; i++) { const [x, z] = view(r.r(-60, 60), r.r(20, 90)); k.put('asteroid', x, r.r(-10, 25), z, r() * 6, r.r(0.5, 2.5)); } }
    if (!o.planet && !o.gsv) { const [x, z] = view(40, 160); const p = planet(12, 'gas', new THREE.Vector3(1, 0.3, 0.2)); p.position.set(x, 30, z); k.root.add(p); }
    k.lamp(10, 8, 10, '#8090ff', 40, 40); k.wide = { at: [0, 0], size: o.gsv ? 16 : 13, y: 1, pitch: 0.16 };
  } },
  shipboard: { name: 'Aboard the Limiting Factor', mood: 'ship', r: 13, music: 'voyage', over: { stars: 0, envI: 0.8, sunI: 2.2, bg: ['#14181e', '#0a0c10'], fog: '#14181e' }, build(k) {
    // an old effector blister: gunmetal vault over foam-metal planking
    front(k, 0);
    tiled(k, 'deck', 0, -6, 17, 0, 4, 0, '#a0a8b4', true);
    k.at(0, 0, -6, () => {
      arcWall(k, 'metal:#70767e', 17, 3, { a0: 0, a1: TAU, skirt: '#2a2e34:hull' });
      vault(k, 'metal:#5a6068', 17, 3, { sy: 0.7 });
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; rib(k, '#3a3e46:hull', a, 16.8, 3, { sy: 0.7, w: 0.25 }); if (i % 2) k.box('glow:#a0c8ff:1.6', Math.cos(a + 0.2) * 16.9, 1.2, Math.sin(a + 0.2) * 16.9, 2.4, 0.12, 0.1, { ry: -(a + 0.2) - PI / 2 }); }
      k.torus('glow:#80b0ff:1.2', 0, 3, 0, 16.8, 0.06, { seg: 96 }); k.torus('glow:#c0d8ff:2', 0, 14.2, 0, 4, 0.15, { seg: 48 });
      k.torus('#c0a040', 0, 0.01, 0, 11.5, 0.04, { seg: 96 });
    });
    miniBoard(k, 0, 0, -10, 8.5, 4);
    k.put('console2', -5, 0, -1.5, 0.6, 1, { tint: '#60a0ff' }); holoPanel(k, -5.2, 1.9, -1.8, 1.8, 1, 0.6, '#70b0ff', 0.8);
    k.put('lounger', 5, 0, -1, -0.7, 1.1, { tint: '#5a6478' }); k.put('highseat', 3.6, 0, -3, -2.6, 1, { tint: '#3a4a6a' });
    k.lamp(0, 9, -8, '#c0d8ff', 60, 30); k.lamp(-4, 3, -1, '#60a0ff', 6, 8);
    k.height = () => 0; k.stage = [0, 1.2]; k.pitch = 0.26; k.fog = [20, 70]; k.shotK = 1.15;
  } },
  shippool: { name: 'The pool under the stars', mood: 'ship', open: true, over: { sunI: 1.5, stars: 1, nofog: 1, glow: '#3050a0', glowK: 0.5 }, r: 10, music: 'voyage', build(k) {
    front(k, 0.3);
    const D = 'paving:#c8ccd4';
    k.box(D, 0, -1.4, 6, 30, 1.4, 12); k.box(D, 0, -1.4, -10, 30, 1.4, 4); k.box(D, -11, -1.4, -4, 8, 1.4, 8); k.box(D, 11, -1.4, -4, 8, 1.4, 8);
    pool(k, 0, -4, 14, 8, { rim: '#e0e4ea:satin', col: '#1878b0' });
    k.box('glow:#60c0ff:1.5', 0, -0.9, -7.8, 13, 0.08, 0.05); k.box('glow:#60c0ff:1.5', -6.8, -0.9, -4, 0.05, 0.08, 7); k.box('glow:#60c0ff:1.5', 6.8, -0.9, -4, 0.05, 0.08, 7);
    glowPool(k, 0, -0.95, -4, 14, 8, '#40b0ff', 0.8);
    k.at(0, 0, -3, () => { arcWall(k, 'metal:#60666e', 15, 1.2, { a0: 0, a1: TAU, trim: 'glow:#80b0ff:1' }); for (let i = 0; i < 12; i++) rib(k, '#3a3e46:hull', i / 12 * TAU, 15, 1.2, { sy: 0.75, w: 0.15 }); k.disc(D, 0, 0, 15.2, -1.45); });
    k.put('lounger', -4.5, 0, 1.5, 0.9, 1.1, { tint: '#8a90a0' }); k.put('lounger', 5, 0, 1.8, -0.9, 1.1, { tint: '#8a90a0' }); k.put('lowtable', 3.8, 0, 2.6);
    for (const [x, z] of [[-9, -9], [9, -9], [-9.5, 1], [9.5, 0]]) k.put('potplant', x, 0, z, x, 1.8);
    k.lamp(0, 1.5, -4, '#40b0ff', 24, 16); k.lamp(0, 5, 2, '#c0d0ff', 12, 14); k.height = () => 0; k.stage = [0, 2.2]; k.pitch = 0.17;
  } },
  gsvpark: { name: 'Topside park, Little Rascal', mood: 'day', open: true, r: 16, music: 'voyage', crowd: ['student', 'vossle', 'ren', 'fors'], sky: { ridge: 0.8 }, build(k) {
    front(k, 0);
    const pond = (x, z) => Math.hypot(x - 9, (z + 14) * 1.4);
    land(k, GREEN, 24, { amp: 1.5, flat: 7, yaw: 0, hills: 10, shape: (x, z, y) => y * sm(6, 10, pond(x, z)) - 1.5 * sm(8, 5, pond(x, z)) });
    k.disc('water:#2a6a80', 9, -14, 8, -0.5);
    // artificial volcanoes
    for (const [x, z, s] of [[-45, -110, 30], [30, -130, 38], [80, -100, 22]]) {
      const g = new THREE.CylinderGeometry(s * 0.12, s * 1.5, s, 40, 10, true), P = g.attributes.position, C = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { const t = P.getY(i) / s + 0.5, a = Math.atan2(P.getZ(i), P.getX(i)), n = fbm2(Math.cos(a) * 3 + x, Math.sin(a) * 3 + t * 3), r = s * (0.12 + 1.5 * (1 - t) ** 1.8) * (0.9 + 0.25 * n); P.setXYZ(i, Math.cos(a) * r, t * s, Math.sin(a) * r); const w = sm(0.7, 0.85, t + (n - 0.5) * 0.3) * 2.5, gr = 1 - sm(0.1, 0.4, t); C.set([0.8 - gr * 0.3 + w, 0.75 + gr * 0.2 + w, 0.75 - gr * 0.3 + w], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals(); k.add('rock', g, { x, y: -4, z, ao: false, uvs: 3, cast: false, shape: { kind: 'sheet' } });
    }
    k.fx = fx => fx.stream(2, () => fx.alpha.add(30, 34, -130, 2, 3, 0.5, 10, 4, 14, 0.6, 0.6, 0.62, 0.3, 1));
    const dry = (x, z, y) => y > -0.3 && z < 1;
    spread(k, ['tree', 'tree2', 'tree_blossom', 'tree_alien'], 24, { r0: 9, r1: 30, ok: (x, z, y) => dry(x, z, y) && pond(x, z) > 9 && Math.abs(x + 2) > 9 });
    woods(k, ['treefar', 'tree_blossom', 'pine'], 60, { yaw: 0, ok: (x, z) => pond(x, z) > 10 && Math.abs(x + 2) > 8 - z * 0.1 });
    meadow(k, ['grass', 'wildflowers', 'grass'], 180, { ok: (x, z, y) => y > -0.2 });
    skyline(k, ['tower'], 7, { y: -5, d0: 60, d1: 90, a0: -PI * 0.85, span: PI * 0.7, s0: 1.2, s1: 2 });
    for (let i = 0; i < 4; i++) drift(k, 'plane', { x: 0, z: -35, y: 12 + i * 1.5, r: 14 + i * 2, sp: 0.35, ph: i * 0.5, bank: -0.6, s: 0.5, tint: ['#e03030', '#f0c020', '#3070e0', '#30a060'][i] });
    drift(k, 'dirigible', { x: -20, z: -70, y: 24, r: 20, sp: 0.02, s: 0.8 });
    flock(k, 8, { y: 6, r: 8, z: -8, tint: '#f0e0c0' });
    k.put('bench', -3.8, 0, -3.5, 0.5, 1.3); k.put('flowers', -5.2, 0, -4.5, 0.5); k.put('tree', -9, 0, -6, 1, 1.3);
    k.crowdAt = [[3, -7], [-1, -10], [6, -5], [-8, -9]]; k.fog = [50, 260];
  } },

  // ------------------------------------------------------------ Eä
  port: { name: 'Groasnachek shuttleport', mood: 'empire', open: true, r: 16, music: 'empire', sky: { twin: 1, ridge: 0.5 }, build(k) {
    front(k, 0.2);
    k.box('concrete:#b0a8a0', 0, -3, 10, 120, 3, 50);
    k.box('grass:#80d070', 0, 0, -2, 7, 0.03, 26, { ao: false }); runner(k, 0, -2, 2.6, 26, 0, 0.04);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.put('banner', s * 4.2, 0, 6 - i * 4, 0, 1, { tint: i % 2 ? '#8a1a1a' : '#c09020' });
    k.put('module', -12, 0, -8, 0.9, 0.9);
    for (let i = 0; i < 8; i++) k.box('glow:#ffb050:1.5', -20 + i * 6, 0, -14.5, 1, 0.1, 0.3);
    k.box('concrete:#807870', 0, 0, -15, 120, 0.6, 0.5);
    sea(k, -3, '#4a3a28');
    k.box('mud', 0, -6, -110, 400, 4, 100, { ao: false, cast: false });
    city(k, { y: -2, r0: 65, r: 170, h0: 8, h1: 30, yaw: 0.2, models: ['dome', 'spire', 'dome'], share: 0.3, s0: 1.5, s1: 2.6, ground: false, wall: '#5a4a40', ok: (x, z) => z < -70 });
    for (let i = 0; i < 30; i++) k.many('shack', -60 + i * 4.2 + (i % 3), -2, -62 - (i % 4) * 3, i * 0.3, 1.3, { tint: ['#7a5a4a', '#4a5a6a', '#6a6a4a'][i % 3], shadow: false });
    k.height = () => 0; k.stage = [0, 0]; k.fog = [50, 240]; k.sunOff = 12; k.sunEl = 7; k.pitch = 0.12;
  } },
  roof: { name: 'Roof garden, Grand Hotel', mood: 'gold', open: true, r: 12, music: 'empire', sky: { twin: 1, ridge: 0.4 }, build(k) {
    front(k, 0.25);
    k.box('paving:#d8c8b0', 0, -0.5, 4, 30, 0.5, 20); k.box('sandstone:#b0a090', 0, -40, 4, 29.6, 39.5, 19.6);
    k.box('marble:#c8b8a0', 0, 0, -6, 30.4, 1, 0.4); k.box('marble:#d8c8b0', 0, 1, -6, 30.6, 0.1, 0.6);
    for (const s of [-1, 1]) k.box('marble:#c8b8a0', s * 15, 0, 4, 0.4, 1, 20);
    k.put('module', -9, 0, -1.5, 1.2, 0.7);
    for (const [x, z] of [[6, -4.5], [11, -4], [-4, -4.8], [12, 2]]) { k.box('blocks:#a09890', x, 0, z, 2.6, 0.45, 2); k.box(GREEN, x, 0.45, z, 2.4, 0.03, 1.8); k.put('tree_blossom', x, 0.45, z, x, 0.6); k.put('bush_flower', x + 0.7, 0.45, z + 0.4, x, 0.5); }
    k.put('hedge', 8.5, 0, -1, 0, 1);
    table(k, 4, -1.5, 2, 'rtable'); k.put('flowers', 1.5, 0, -5.3);
    city(k, { y: -45, r0: 30, r: 180, h0: 15, h1: 55, yaw: 0.25, models: ['dome', 'spire', 'block3'], share: 0.2, s0: 2, s1: 3, wall: '#5a4c48' });
    drift(k, 'aircar', { x: 0, z: -40, y: 6, r: 30, sp: 0.1, tint: '#c0a040' }); flock(k, 5, { y: 4, r: 6, z: -8, tint: '#403830' });
    k.stage = [0, -2.5]; k.height = () => 0; k.fog = [50, 260]; k.deep = -60; k.pitch = 0.12; k.sunOff = 8; k.sunEl = 6;
  } },
  module: { name: 'Inside the module', mood: 'ship', open: true, over: { sunC: '#ffe8d0', sunI: 2.2, envI: 0.9, stars: 0, clouds: 0.5, dome: ['#2a1c24', '#b0603a', 0.6, '#3a2420'], fog: '#3a2a28', rim: [0.6, 0.45, 0.35] }, r: 8, music: 'mystery', build(k) {
    front(k, 0);
    k.disc('oak:#d8c8b8', 0, 0, 7.2, 0, { seg: 64, ao: false });
    const W = '#d8d2c8:satin';
    arcWall(k, W, 7, 3.4, { a0: PI * 0.9, a1: PI * 2.1, win: true, winY: 1.0, winH: 1.7, bays: 7, gap: 0.82, glass: 'glass:#c0a080:0.06', sill: '#8a8478:satin', skirt: '#6a645c:satin' });
    arcWall(k, W, 7, 3.4, { a0: PI * 0.1, a1: PI * 0.9 });
    vault(k, '#c8c2b8:satin', 7.05, 3.4, { sy: 0.25 });
    k.torus('glow:#ffd8a0:1.6', 0, 3.38, 0, 6.9, 0.04, { seg: 96 }); k.torus('glow:#ffd8a0:1.2', 0, 4.6, 0, 3, 0.05, { seg: 64 });
    k.add('pic:rug4:#b0a090', new THREE.CircleGeometry(2.6, 48).rotateX(-PI / 2), { y: 0.015, z: 0.3, ao: false });
    // a curved banquette under the windows
    for (let i = 0; i < 3; i++) { const a = -PI * 0.78 + i * 0.36; k.put('couch', Math.cos(a) * 6.1, 0, Math.sin(a) * 6.1, face(Math.cos(a), Math.sin(a)), 0.95, { tint: '#8a7460' }); }
    k.put('lowtable', -2.6, 0, -4.2, 0.5, 1.1); k.put('lounger', -4.6, 0, -0.8, 1.2, 1.1, { tint: '#a0603a' });
    // the game in holo
    k.put('holo', 3.2, 0, -3.6, 0, 0.9, { tint: '#ffb060' }); miniBoard(k, 3.2, 0.9, -3.6, 1.5, 9, 0, { holo: true });
    k.cyl('field:#ffb060:0.8', 3.2, 0.25, -3.6, 0.4, 0.7, { r1: 1.4, open: true });
    k.lamp(3.2, 2, -3.2, '#ffb060', 8, 7);
    holoPanel(k, 5.4, 1.8, -1.2, 1.8, 1.0, -1.2, '#70c0ff', 0.8);
    k.put('potplant', 1.2, 0, -6.2, 0, 1.5); k.put('potplant', -5.8, 0, 1.5, 1, 1.4); k.put('console2', 5.6, 0, 1.5, -1.6, 0.9, { tint: '#60c0ff' });
    city(k, { y: -40, r0: 40, r: 170, h0: 20, h1: 60, yaw: 0, models: ['dome', 'spire'], share: 0.15, s0: 2, s1: 3, wall: '#4a3c3a' });
    k.lamp(0, 3.8, 0, '#ffe0c0', 16, 14); k.height = () => 0; k.stage = [0, 0.3]; k.fog = [50, 240]; k.deep = -60; k.pitch = 0.17; k.sunOff = -10; k.sunEl = 3;
  } },
  palace: { name: 'The Imperial Palace', mood: 'empire', open: true, r: 18, music: 'empire', vista: true, sky: { twin: 1, ridge: 0.4 }, build(k) {
    front(k, 0.35);
    k.disc('paving:#a89888', 0, 0, 200, 0, { ao: false, cast: false });
    k.box('sandstone:#e0c8a8', 0, 0, -14, 30, 10, 10); k.box(GOLD, 0, 10, -14, 31, 0.6, 11); k.box('sandstone:#d0b898', 0, 10.6, -15, 16, 3, 8);
    for (const s of [-1, 1]) { k.box('sandstone:#d0b898', s * 24, 0, -16, 18, 7, 8); k.box(GOLD, s * 24, 7, -16, 18.6, 0.4, 8.6); for (let i = 0; i < 5; i++) k.pic('window:#ffd0a0:1.2', s * (18 + i * 3), 2, -11.95, 1.3, 3); k.put('dome', s * 26, 7.4, -16, 0, 0.6); }
    for (let i = 0; i < 11; i++) { k.put('pillar', -13.5 + i * 2.7, 0, -8.2, 0, 1.25); if (i < 10) k.wallShape('glow:#ffb860:1.2', archPts(-12.15 + i * 2.7, 2, 1.3, 5, true), 0, 0, -8.97, 0.05); }
    k.put('dome', 0, 13.5, -15, 0, 1.3);
    for (const [x, z, s] of [[-15, -14, 1.2], [15, -14, 1.2], [-9, -20, 1.3], [9, -20, 1.3], [-34, -16, 0.9], [34, -16, 0.9]]) k.put('spire', x, 0, z, 0, s);
    k.stairs('marble:#c8b8a0', 0, 0, -4.5, 12, 6, 0.25, 0.5); k.put('gate', 0, 0, 2, 0, 1.1);
    runner(k, 0, 8, 4, 25);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.put('banner', s * 5, 0, 4 + i * 4, 0, 1.3, { tint: i % 2 ? '#1a1a1a' : '#b02020' });
    k.put('groundcar', 2, 0, 9, PI, 1.1, { tint: '#401018' });
    // twelve thousand candles, or a fair impression of them
    const r = rng(12); for (let i = 0; i < 500; i++) { const s = i % 2 ? 1 : -1, x = s * r.r(7, 30), z = r.r(-6, 16); k.box('glow:#ffb050:3', x, 0.1 + (i % 3) * 0.2, z, 0.08, 0.12, 0.08); }
    for (let i = 0; i < 4; i++) brazier(k, i % 2 ? 7 : -7, i < 2 ? 0 : 10, 0, i < 2);
    city(k, { y: 0, r0: 70, r: 170, h0: 10, h1: 30, yaw: 0.35, models: ['spire', 'dome'], share: 0.4, s0: 1.5, s1: 2.5, ground: false, min: 30 });
    k.height = () => 0; k.wide = { at: [0, -8], size: 19, y: 13, pitch: 0.1 }; k.fog = [60, 260]; k.sunOff = 22;
  } },
  ballroom: { name: 'The palace ballroom', mood: 'hall', over: { sunC: '#ffd8a0' }, r: 14, music: 'court', crowd: ['lady1', 'lady2', 'minister', 'officer', 'admiral', 'colonel', 'herald'], build(k) {
    front(k, 0.3);
    room(k, 26, 22, { h: 11, floor: 'marble:#a89c90', wall: 'plaster:#c8b498', trim: GOLD, wainscot: 'marble:#a89888', wainH: 1.2, winN: [-10, -5, 5, 10].map(x => ({ x, w: 2.4, h: 6.5, y: 2, arch: true })), winW_: [-6.5, 6.5].map(x => ({ x, w: 2.4, h: 6.5, y: 2, arch: true })), glass: 'glow:#ff9040:0.6', frame: GOLD, drape: 'jacquard', ceil: 'plaster:#a08c70', pilaster: 'marble' });
    runner(k, 0, 5, 3, 30, 0, 0.015, '#d0c0b8');
    for (const x of [-12.5, -7.5, -2.6, 2.6, 7.5, 12.5, 17.5]) k.put('pillar', x, 0, -10, 0, 1.35);
    for (const z of [-9, -4, 4, 9, 14]) k.put('pillar', -12, 0, z, 0, 1.35);
    hanging(k, 'battle', -12.95, 2.5, 0, 6.4, 4, PI / 2); hanging(k, 'battle', 0, 4.6, -10.95, 4, 2.5);
    for (const x of [-7.5, 7.5]) banner(k, x + 0.01, 3.5, -9.2, 0, 1.1, '#7a1020');
    k.box('marble:#c8b8a8', 0, 0, -9.6, 6, 0.5, 2.8); k.stairs('marble:#c8b8a8', 0, 0, -7.6, 4, 2, 0.25, 0.4); k.put('throne', 0, 0.5, -9.8, 0, 1.2);
    for (const [x, z, l] of [[-3.4, -6.5, 1], [3.4, -6.5, 1], [-6, -1, 0], [6.5, -3, 1], [-9, -8, 0], [9, -8, 0]]) candles(k, x, z, !!l);
    chandelier(k, -5, 6.5, -5, 1.1); chandelier(k, 5, 6.5, -5, 1.1); chandelier(k, 0, 7, -1, 1.2, false);
    for (const x of [-9, 9]) { k.box('#b8b0a0:cloth', x, 0, -5, 1.4, 0.9, 5); k.box('jacquard', x, 0.9, -5, 0.6, 0.01, 5.02); for (let i = 0; i < 4; i++) k.put('goblets', x, 0.91, -6.8 + i * 1.2, i, 1.3); }
    k.put('statue', -11, 0, -9.5, 0.8, 1.6); k.put('statue', 11.5, 0, -9, -0.5, 1.6);
    for (let i = 0; i < 8; i++) k.box(GOLD, -12 + i * 4, 10.7, 4, 0.2, 0.3, 30, { cast: false });
    k.stage = [0, -1]; k.crowdN = 12; k.crowdAt = [[-5, -5.5], [5, -6], [-1.5, -7], [7, -8], [-7, -8], [2, -7.8], [10, -1]];
  } },
  gamehall: { name: 'The game hall', mood: 'white', r: 14, music: 'think', crowd: ['rival1', 'rival2', 'rival3', 'adjudicator'], build(k) {
    front(k, 0.3);
    room(k, 24, 24, { h: 9, floor: 'parquet', wall: 'plaster', trim: '#a8a090:satin', wainscot: 'oak:#c0b0a0', winN: 4, winW_: 4, winW: 2.4, winH: 4.5, winY: 3, arch: true, glass: 'glow:#fff4e0:1.2', ceil: 'plaster:#a09890', pilaster: 'plaster:#e0dcd4' });
    miniBoard(k, -1, 0, -4.5, 5.5, 7); k.at(-1, 0, -4.5, () => seats(k, 6.6, 7, PI * 0.95, PI * 1.1));
    for (const x of [-5.75, 0, 5.75]) banner(k, x, 3, -11.95, 0, 1.1, '#8a1a24');
    for (const z of [-5.75, 0, 5.75]) banner(k, -11.95, 3, z, PI / 2, 1.1, '#8a1a24');
    k.put('desk', 8, 0, -6, -0.6, 1.2); k.put('books', 8.2, 0.95, -6.1);
    miniBoard(k, 10, 0, -1, 1.6, 3, 3); miniBoard(k, -9, 0, 3, 1.6, 5, 3);
    beams(k, '#fff4e0', 0.07, 12);
    for (let i = 0; i < 8; i++) k.box('oak:#908070', -10 + i * 4, 8.5, 3, 0.4, 0.5, 30, { cast: false });
    k.stage = [1.5, 3.6]; k.pitch = 0.3; k.shotK = 1.1; k.crowdAt = [[-5.5, 0.5], [6.5, -0.5], [-8, -3], [6.5, -5], [-7.5, 2]];
  } },
  hole: { name: 'The Hole', mood: 'cave', r: 15, music: 'night', crowd: ['thug', 'poor', 'poor2', 'servant', 'rival2'], build(k) {
    front(k, 0);
    land(k, 'cobble:#a09890', 22, { amp: 0.3, flat: 14, yaw: 0, hills: 0, far: 60 });
    const r = rng(4);
    for (let i = 0; i < 7; i++) { const a = -PI + i / 6 * PI; cliff(k, 'chalk', Math.cos(a) * 26, Math.sin(a) * 26, 22, 40, face(Math.cos(a), Math.sin(a)), i, 34); }
    for (let i = 0; i < 40; i++) { const a = -PI * 0.9 + r() * PI * 0.8, d = 22.5; k.box(r() < 0.7 ? 'glow:#ffb060:1.3' : 'glow:#ff5090:1.3', Math.cos(a) * d, 5 + r() * 12, Math.sin(a) * d, 0.8, 1.1, 0.8, { ry: -a }); }
    k.put('gasometer', 8, 0, -17, 0, 1.1);
    for (let i = 0; i < 40; i++) { const a = i * 0.25; k.box('rust', 8 + Math.cos(a) * 7.4, i * 0.25, -17 + Math.sin(a) * 7.4, 1.6, 0.15, 2.2, { ry: -a }); }
    holoPanel(k, -7, 6.5, -16, 4, 6, 0.3, '#ffffff', 0.7, 'ad'); holoPanel(k, 0, 8, -18, 6, 3.4, 0, '#ff80c0', 1.2); holoPanel(k, 14, 7, -12, 4, 6, -0.8, '#80c0ff', 0.7, 'ad');
    const cols = ['#c03050', '#e0a020', '#2080a0', '#60a040', '#9040c0'];
    for (let i = 0; i < 9; i++) { const a = -PI * 0.95 + i * 0.32, d = i === 5 || i === 6 ? 8.5 : 11; k.put(i % 3 ? 'stall' : 'shack', Math.cos(a) * d, 0, Math.sin(a) * d, face(Math.cos(a), Math.sin(a)), 1.1, { tint: cols[i % 5] }); }
    for (let i = 0; i < 5; i++) stringLights(k, [-12, 4.5 + (i % 2), -2 - i * 2.5], [12, 5, -6 + i * 1.5 - (i % 2) * 6], 14, ['#ff4080', '#ffb040', '#40c0ff']);
    for (let i = 0; i < 5; i++) { const a = -PI * 0.85 + i * 0.42; k.put('neon', Math.cos(a) * 14, 4 + (i % 2) * 2, Math.sin(a) * 14, face(Math.cos(a), Math.sin(a)), 1.3, { tint: cols[i] }); }
    k.put('portcullis', -13, 0, -6, 1.1, 1.2);
    k.lamp(-4, 4.5, -4, '#ff5090', 30, 16); k.lamp(5, 4.5, -2, '#ffb050', 30, 16); k.lamp(0, 5, -8, '#40b0ff', 24, 16);
    k.fog = [20, 70]; k.pitch = 0.1; k.shotK = 1.1;
  } },
  nightclub: { name: 'The cerise club', mood: 'club', r: 10, music: 'night', crowd: ['lady2', 'thug', 'rival3', 'poor2', 'rival1'], dance: true, build(k) {
    room(k, 16, 14, { h: 5, floor: 'slatefloor:#a080a0', wall: 'jacquard:#c080c0', trim: '#1a1018:gloss', winN: 0, ceil: '#140a14' });
    k.mat('dance:#ffffff:0.6', 4, -1.2, 6.6, 6.6, 0.02); k.dance = [1.2, -4, 6.8, 1.6];
    k.put('bar', -3, 0, -5.5, 0, 1.3, { tint: '#ff3090' }); for (let i = 0; i < 4; i++) k.put('stool', -5 + i * 1.3, 0, -4.3);
    k.box('#1a1018:gloss', -3, 1.5, -6.9, 6, 2.2, 0.2); for (let i = 0; i < 3; i++) { k.box('glow:#ff40a0:2', -3, 1.8 + i * 0.6, -6.78, 5.6, 0.05, 0.05); for (let j = 0; j < 14; j++) k.cyl(`glow:${['#40c080', '#ffb040', '#ff4080', '#4080ff'][(i + j) % 4]}:0.8`, -5.5 + j * 0.38, 1.85 + i * 0.6, -6.75, 0.06, 0.3 + (j % 3) * 0.05, { seg: 6 }); }
    k.put('couch', -7, 0, 1, PI / 2, 1.1, { tint: '#a01848' }); k.put('couch', -7, 0, 4.5, PI / 2, 1.1, { tint: '#a01848' }); k.put('couch', -7, 0, -2.5, PI / 2, 1.1, { tint: '#a01848' });
    k.put('cardtable', -5.3, 0, 2.7, PI / 2, 0.8);
    k.cyl('#2a1a20:gloss', 10, 0, -4.5, 2, 0.4, { seg: 28 }); k.cyl('mud', 10, 0.4, -4.5, 1.8, 0.03, { seg: 28 });
    for (let i = 0; i < 3; i++) k.box(`glow:${i % 2 ? '#30c0ff' : '#ff3090'}:1.4`, -7.95, 3 + i * 0.4, 5, 0.05, 0.06, 24);
    k.put('neon', 1, 1.2, -6.9, 0, 0.9, { tint: '#30c0ff' });
    for (let i = 0; i < 3; i++) { const s = shaft(1.2, 6, i % 2 ? '#30c0ff' : '#ff3090', 0.25); s.position.set(2 + i * 2, 5, -2 + i); s.rotation.z = 0.3 - i * 0.3; k.root.add(s); k.tick((dt, t) => { s.rotation.z = Math.sin(t * 0.8 + i * 2) * 0.4; }); }
    k.stage = [-1.8, 1.5]; k.yaw = 0.35;
    k.lamp(4, 4, -1, '#ff3090', 30, 14); k.lamp(-4, 4, -3, '#9040ff', 25, 12); k.lamp(6, 3, -4, '#30c0ff', 15, 10);
  } },
  backroom: { name: 'A mirrored room', mood: 'club', over: { sunC: '#c0ffd0', bg: ['#0c1a14', '#040806'], fog: '#0c1a14', exp: 1.4, envI: 0.9 }, r: 7, music: 'tense', build(k) {
    room(k, 9, 8, { h: 3.6, floor: 'parquet:#a09090', wall: 'marble:#4a9a7a', trim: GOLD, winN: 0, ceil: '#101814' });
    for (let i = 0; i < 6; i++) { k.box(GOLD, -3.3 + i * 2.2, 0.35, -3.98, 2.1, 2.9, 0.04); k.box('#8090a0:chrome', -3.3 + i * 2.2, 0.4, -3.96, 2, 2.8, 0.04); }
    for (let i = 0; i < 5; i++) { k.box(GOLD, -4.48, 0.35, -2.6 + i * 2.6, 0.04, 2.9, 2.4); k.box('#8090a0:chrome', -4.46, 0.4, -2.6 + i * 2.6, 0.04, 2.8, 2.3); }
    k.put('couch', -1, 0, -3.2, 0, 1.05, { tint: '#6a1438' }); k.put('daybed', 3, 0, -1.5, -1.2, 1.05); k.put('lowtable', -1, 0, -2, 0, 0.8);
    k.mat('rug3', 0, 0.3, 4, 2.8); k.lamp(1, 3, 1, '#ff6080', 12, 10); k.lamp(-3, 2.5, -2, '#60ffa0', 6, 8); k.stage = [0, 0.5];
  } },
  park: { name: 'The park marquee', mood: 'day', open: true, r: 14, music: 'think', crowd: ['rival1', 'rival2', 'officer', 'lady1', 'adjudicator'], sky: { twin: 1, ridge: 0.3 }, build(k) {
    front(k, 0.3);
    land(k, GREEN, 22, { amp: 0.8, flat: 12, yaw: 0.3, hills: 5 });
    k.box('planks:#d8b890', 0, -0.2, -3, 13, 0.25, 12);
    for (const x of [-6.5, -2.2, 2.2, 6.5]) for (const z of [-9, 3]) { if (z > 0 && Math.abs(x) < 5) continue; k.cyl('#e8e0d0', x, 0, z, 0.1, 4.2); }
    // striped canopy, open at the front
    for (let i = 0; i < 14; i++) { const c = i % 2 ? '#8a1a24:cloth:2' : '#e8e0cc:cloth:2', x = -6.5 + i; k.box(c, x, 4.9, -6.2, 1, 0.04, 6.6, { rx: -0.25 }); k.box(c, x, 4.9, 0.2, 1, 0.04, 6.6, { rx: 0.25, cast: false }); k.box(c, x, 3.6, -9.4, 1, 0.55, 0.04); }
    drape(k, '#e0d8c4:cloth', -4.5, 0, -9, 4, 4.1, { folds: 8 }); drape(k, '#e0d8c4:cloth', 4.5, 0, -9, 4, 4.1, { folds: 8 });
    miniBoard(k, -0.5, 0.05, -4.5, 3.2, 11, 1); k.put('highseat', -4.4, 0, -4.5, PI / 2, 1, { tint: '#7a1a24' }); k.put('highseat', 3.4, 0, -4.5, -PI / 2, 1, { tint: '#1a3a6a' });
    for (let i = 0; i < 4; i++) k.put('banner', i < 2 ? -8.5 - i * 3 : 8.5 + (i - 2) * 3, 0, -6 - (i % 2) * 4, 0.3, 1.1, { tint: '#8a1a24' });
    spread(k, ['tree', 'tree2', 'tree_autumn'], 26, { r0: 13, r1: 30, ok: (x, z) => z < 2 }); woods(k, ['treefar', 'tree'], 50, { yaw: 0.3 });
    for (const [x, z] of [[-8, -2], [8, -2], [-8, -9], [8, -9]]) k.put('topiary', x, 0, z);
    skyline(k, ['dome', 'spire', 'block3'], 8, { y: -2, d0: 80, d1: 110, a0: -PI * 0.85, span: PI * 0.6, s0: 1.5, s1: 2.5 });
    k.stage = [0.5, 0.8]; k.pitch = 0.17; k.shotK = 1.1; k.crowdAt = [[-5, -1], [5, -1.5], [-4.5, -7.5], [4.5, -7.5]]; k.height = (x, z) => (Math.abs(x) < 6.5 && z < 3 && z > -9 ? 0.05 : 0);
  } },
  street: { name: 'A Groasnachek street', mood: 'empire', open: true, r: 14, music: 'tense', crowd: ['poor', 'servant', 'thug', 'poor2', 'rival2'], build(k, o) {
    front(k, 0.5);
    k.box('asphalt', 0, -1, 0, 200, 1, 9); k.box('paving:#a09890', 0, -1, -7, 200, 1.15, 5); k.box('paving:#a09890', 0, -1, 9, 200, 1.15, 9);
    for (let i = -60; i < 60; i += 4) k.box('#b8a880', i, 0, 0, 2, 0.01, 0.15);
    const r = rng(8);
    for (let i = -10; i < 8; i++) building(k, i * 6.2, -12.5, 6, 6, 7 + r() * 9, { wall: ['brick', 'grime', 'sandstone:#c0b098', 'brick:#c0b0a0'][(i + 12) % 4], flat: true, glow: 1.1, lit: 1 });
    for (let i = -3; i < 4; i++) lamp(k, i * 8 + 3, -5, 0, '#ffc890', 0.15);
    k.put('groundcar', -7, 0, -2.4, PI / 2, 1, { tint: '#203040' }); k.put('groundcar', 12, 0, 2.4, -PI / 2, 1, { tint: '#502018' });
    k.put('crates', 7, 0.15, -8.3, 0.3, 0.8); k.put('bin', -10, 0.15, -8.8); k.put('stall', 3, 0.15, -8, 0, 1, { tint: '#a06020' });
    k.put('neon', -3.2, 3.2, -9.4, 0, 1, { tint: '#ff6020' }); k.put('neon', 9.2, 3.5, -9.4, 0, 1, { tint: '#40c0ff' });
    if (!o.empty) {
      for (let i = 0; i < 6; i++) k.put('sign', -6 + i * 2 + r(), 0.15, -6 - r() * 2, r.r(0.1, 0.9), 1);
      k.pic('protest', -2, 2.7, -7.5, 5.4, 0.9, { ry: 0.3 }); for (const s of [-1, 1]) k.cyl('walnut', -2 + s * 2.6, 0, -7.5 - s * 0.8, 0.04, 3.7);
      for (let i = 0; i < 3; i++) k.put('barricade', 6 + i * 0.6, 0, -3 + i * 2.4, PI / 2 - 0.2);
    }
    k.height = (x, z) => (Math.abs(z) > 4.5 ? 0.15 : 0); k.stage = [0, 0.5]; k.crowdAt = [[-4, -5.5], [-1, -6.5], [1.5, -5.5], [-6, -7], [4.5, -6]]; k.fog = [25, 110]; k.pitch = 0.1;
  } },
  slum: { name: 'The lower city', mood: 'city', open: true, over: { sunI: 1.8, envI: 1.1 }, r: 14, music: 'sorrow', crowd: ['poor', 'poor2', 'poor'], build(k) {
    front(k, 0);
    land(k, 'mud', 20, { amp: 0.4, flat: 12, yaw: 0, hills: 0 });
    const r = rng(12), cols = ['#6a4a3a', '#3a4a5a', '#5a5a3a', '#6a3a3a'];
    for (let row = 0; row < 4; row++) for (let i = -5; i <= 5; i++) { const x = i * 4.6 + (row % 2) * 2 + r.r(-0.5, 0.5), z = -8 - row * 5 - Math.max(0, 3 - Math.abs(i)) * (row ? 1 : 0) + Math.abs(i) * 1.2; if (row === 0 && i === 0) continue; k.many('shack', x, 0, z, -x * 0.05 + r.r(-0.25, 0.25), r.r(1, 1.3), { tint: cols[(i + row + 8) % 4], shadow: row === 0 }); if (r() < 0.3) k.many('shack', x + 0.3, 2.7, z - 0.3, r.r(-0.3, 0.3), 0.9, { tint: cols[(i + 9) % 4], shadow: false }); }
    for (let i = 0; i < 6; i++) building(k, -25 + i * 10, -32 - (i % 2) * 3, 8, 6, 10 + (i % 3) * 4, { wall: 'grime:#908880', flat: true, glow: 0.8 });
    for (const [x, z] of [[-3.6, -2.5], [4, -3.5]]) { k.cyl('rust', x, 0, z, 0.32, 0.95, { seg: 14 }); for (const y of [0.3, 0.65]) k.torus(IRON, x, y, z, 0.33, 0.02, { seg: 14 }); k.fire(x, 1, z, 0.45); }
    spread(k, ['trash', 'barrel', 'crate'], 16, { r0: 4, r1: 9, s0: 1, s1: 1.3, ok: (x, z) => z < 0 });
    k.put('stall', -6.5, 0, -4, 0.6, 1, { tint: '#5a4a3a' });
    stringLights(k, [-9, 4, -5], [9, 4, -6], 14, ['#ff9040', '#ffc080']); stringLights(k, [-6, 4.5, -12], [7, 4.5, -11], 10, ['#ff9040', '#ffc080']);
    for (let i = 0; i < 4; i++) k.disc('water:#1a1c20', [-2, 2.5, 0.5, -5][i], [-4, -1.5, -7, 0][i], 0.8 + (i % 3) * 0.3, 0.02, { seg: 14 });
    city(k, { y: 0, r0: 50, r: 150, h0: 20, h1: 50, yaw: 0, models: ['spire', 'block3'], share: 0.2, s0: 2, s1: 3, ground: false, wall: '#2a2630', min: 20 });
    k.fog = [20, 160]; k.crowdAt = [[-5, -5.5], [2, -6.5], [6, -5], [-1.5, -8]]; k.pitch = 0.13;
  } },
  conference: { name: 'The conference centre', mood: 'white', over: { sunC: '#e0e8ff', bg: ['#1c2028', '#08090c'], fog: '#1c2028', envI: 0.7, sunI: 2.6 }, r: 13, music: 'tense', build(k) {
    front(k, 0);
    k.disc('slatefloor:#a0a8b8', 0, -4, 30, 0, { ao: false });
    k.at(0, 0, -4, () => {
      tiers(k, 10, 7, -PI * 1.15, PI * 0.15, { wall: 'concrete:#707478', seat: '#5a2028:cloth', step: 1.2, rise: 0.6 });
      arcWall(k, 'concrete:#606468', 18.5, 14, { a0: 0, a1: TAU });
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; k.box('glow:#c0d0ff:0.9', Math.cos(a) * 18.3, 6, Math.sin(a) * 18.3, 0.3, 6, 0.1, { ry: -a - PI / 2 }); }
      k.disc('#1c2028', 0, 0, 19, 14, { rx: PI, cast: false }); k.torus('glow:#d0dcff:2', 0, 12, 0, 6, 0.15, { seg: 64 });
    });
    miniBoard(k, 0, 0, -5, 5.5, 21, 2); k.put('highseat', -6.6, 0, -5, PI / 2, 1, { tint: '#5a1a20' }); k.put('highseat', 6.6, 0, -5, -PI / 2, 1, { tint: '#5a1a20' });
    for (let i = 0; i < 6; i++) { const a = -PI + 0.25 + i * 0.53; k.put('banner', Math.cos(a) * 9.3, 0, -4 + Math.sin(a) * 9.3, face(Math.cos(a), Math.sin(a)), 1.2, { tint: '#1a1a20' }); }
    const s = shaft(4, 12, '#c0d0ff', 0.08); s.position.set(0, 12, -5); k.root.add(s); k.lamp(0, 8, -4, '#d0dcff', 40, 22);
    k.height = () => 0; k.stage = [0, 2.2]; k.pitch = 0.2; k.fog = [20, 60]; k.shotK = 1.1;
  } },
  estate: { name: 'Hamin\'s island', mood: 'gold', open: true, r: 15, music: 'court', sky: { twin: 1, ridge: 0.5 }, build(k, o) {
    front(k, 0.2);
    if (o.roof) {
      k.box('marble:#c8b8a8', 0, -0.5, 3, 24, 0.5, 16); k.box('sandstone:#c8b098', 0, -12, 3, 23.6, 11.5, 15.6);
      k.balustrade('marble:#c8b8a8', [-12, 0, -4.8], [12, 0, -4.8]);
      k.put('dome', -9, 0, -1, 0, 0.4); k.put('daybed', 3.5, 0, -3, -0.3, 1.2); k.put('sofa', -3.8, 0, -2.5, 0.6, 1.3); k.mat('rug3', 0, -0.5, 5, 3.5);
      for (let i = 0; i < 4; i++) k.put('instrument', 5.5 + i * 1.1, 0, -3.8 + (i % 2) * 0.6, -0.4 + i * 0.2, 0.9 + (i % 2) * 0.2);
      brazier(k, -5.5, -4); brazier(k, 1.5, -4.2); brazier(k, 10, -4, 0, false); table(k, -2.8, -3.8, 0, 'rtable'); k.put('goblets', -2.8, 1, -3.8, 0, 1.5);
      sea(k, -14, '#14283c'); for (let i = 0; i < 30; i++) k.many(i % 3 ? 'palm' : 'tree', -40 + i * 2.8, -13, -14 - (i * 7) % 18, i, 1.5, { shadow: false });
      shore(k, 'rock:#404858', { d: 120, h: 12, y: -14 });
      k.height = () => 0; k.stage = [0, -0.8]; k.deep = -30; k.pitch = 0.12; return;
    }
    land(k, GREEN, 22, { amp: 1, flat: 8, yaw: 0.2, hills: 0, shape: (x, z, y) => y - sm(16, 26, Math.hypot(x * 0.7, z)) * 4 + sm(10, 20, -x) * 1, col: (x, z, y) => (y < -0.6 ? [2.2, 1.5, 1.6] : [1, 1, 1]) });
    sea(k, -1.5, '#1a4a5c');
    building(k, -7, -12, 13, 7, 7, { wall: 'sandstone:#f0d8b8', flat: true, roof: 'marble', ry: 0.4 });
    k.put('dome', -7, 7.3, -12, 0, 0.55); k.put('spire', -15, 0, -8, 0, 0.45); k.put('spire', 0.5, 0, -16, 0, 0.4);
    // a gantry through the treetops
    k.box('planks', 12, 5, -14, 24, 0.2, 2, { ry: -0.5 }); for (let i = 0; i < 6; i++) { const t = (i - 2.5) * 4.4; k.cyl('walnut', 12 + Math.cos(0.5) * t, -3, -14 + Math.sin(0.5) * t, 0.15, 8); }
    k.rail('walnut', [12 - Math.cos(0.5) * 12, 5.2, -14 - Math.sin(0.5) * 12 + 1], [12 + Math.cos(0.5) * 12, 5.2, -14 + Math.sin(0.5) * 12 + 1], 1);
    for (let i = 0; i < 4; i++) k.put('fence', 5 + i * 3, 0, -7, 0, 0.8);
    k.put('troshae', 9, 0, -10, 1.2, 0.8);
    spread(k, ['palm', 'tree', 'palm'], 22, { r0: 9, r1: 24, ok: (x, z, y) => Math.hypot(x + 7, z + 12) > 9 && z < 1 && y > -0.8 && !(x > 4 && x < 15 && z < -6 && z > -12) });
    spread(k, ['bush', 'bush_flower', 'fern'], 20, { r0: 6, r1: 16, ok: (x, z) => z < 0 && Math.hypot(x + 7, z + 12) > 6 });
    k.cyl('paving:#e0d0b8', 0, -0.3, 0, 4.5, 0.33, { seg: 40 }); k.add('pic:inlay:#c8b8a0', new THREE.CircleGeometry(2.2, 48).rotateX(-PI / 2), { y: 0.04, ao: false });
    k.put('statue', 3.5, 0, -5, -0.3, 1.3);
    shore(k, 'wild:#8090a0', { d: 120, h: 16, y: -2 });
    drift(k, 'aircar', { x: 0, z: -25, y: 12, r: 20, sp: 0.1, tint: '#c0a040' }); k.sunOff = 15;
  } },

  // ------------------------------------------------------------ Echronedal
  klaff: { name: 'Castle Klaff', mood: 'gold', open: true, r: 20, music: 'empire', vista: true, sky: { ridge: 0.8 }, build(k, o) {
    const burnt = o.burnt, fire = o.fire; front(k, 0.4);
    if (burnt) k.over = { sunI: 2.8, envI: 1.1, exp: 1.25 };
    land(k, burnt ? 'ash' : 'dirt', 26, { amp: 1.5, flat: 16, yaw: 0.4, hills: 4, shape: (x, z, y) => y - sm(16, 30, Math.hypot(x, z)) * 5 + sm(60, 140, depthOf(x, z, 0.4)) * 25 });
    const W = burnt ? 'castle:#a09a98' : 'castle';
    k.box(W, 0, -1, -3, 16, 10, 12); k.box(W, -1, 9, -4, 9, 8, 8); k.box(W, 0, 8.6, -3, 16.6, 0.6, 12.6);
    for (let i = 0; i < 13; i++) { k.box(W, -7.8 + i * 1.3, 9.2, 3, 0.7, 0.9, 0.5); if (i < 10) { k.box(W, 8, 9.2, -8.8 + i * 1.3, 0.5, 0.9, 0.7); k.box(W, -8, 9.2, -8.8 + i * 1.3, 0.5, 0.9, 0.7); } }
    for (const [x, z, s] of [[-8, 3, 0.9], [8, 3, 0.85], [8, -9, 1], [-8, -9, 1.05], [-1, -4, 0.8]]) k.put('keep', x, x === -1 ? 13 : 0, z, x, s, burnt ? { all: '#a09890', glow: 0 } : {});
    for (let i = 0; i < 5; i++) { const g = burnt ? '#100c0c' : 'glow:#ff9030:1.6'; k.wallShape(g, archPts(-5 + i * 2.5, 4.5, 0.8, 2.2, 'point'), 0, 0, 3.02, 0.1); k.box(g, 8.02, 4.5, -7 + i * 2, 0.1, 1.8, 0.7); }
    k.put('door', 0, 0, 3.05, 0, 1.3);
    for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, x = Math.cos(a) * 15, z = Math.sin(a) * 15 - 2; if (i === 3) continue; k.box(W, x, -2, z, 1.4, 6.5, 5, { ry: -a }); for (const s of [-1.5, 0, 1.5]) k.box(W, x - Math.sin(a) * s, 4.5, z + Math.cos(a) * s, 0.6, 0.8, 0.8, { ry: -a }); if (i % 5 === 0) k.put('keep', x, -2, z, a, 0.45, burnt ? { all: '#a09890', glow: 0 } : {}); }
    for (let i = 0; i < 9; i++) { const [x, z] = view(-14 - i * 10, 10 + i * 6.5, 0.4); k.put('viaduct', x, -9, z, 0.4 - 0.58, 1); }
    k.put('cistern', 10, 0, -4, 0, 0.7); k.put('cistern', -11, 0, 0, 0, 0.6);
    if (burnt) spread(k, ['deadtree'], 50, { r0: 20, r1: 70, s0: 1.2, s1: 2.4, mat: { shadow: false } });
    else { spread(k, ['cinderbud', 'cinderbud2'], 26, { r0: 22, r1: 40, s0: 1, s1: 1.6, ok: (x, z) => depthOf(x, z, 0.4) > -8 }); woods(k, ['cinderfar'], 160, { yaw: 0.4, r0: 30, r1: 120, s0: 1.2, s1: 2, min: -10 }); }
    if (fire) { for (let i = 0; i < 11; i++) { const [x, z] = view(-50 + i * 10, 22 + (i % 3) * 6, 0.4); k.fire(x, 2, z, 7, i % 4 === 0); } const [x, z] = view(0, 50, 0.4); firefront(k, x, -6, z, 220, 55, 0.4, 1.4); const [x2, z2] = view(0, 34, 0.4); firefront(k, x2, -4, z2, 140, 26, 0.4, 0.8); k.fire(-1, 17, -4, 3); k.fire(4, 9, 0, 2.5, false); }
    if (burnt) k.fx = fx => fx.stream(4, () => fx.alpha.add((Math.random() - 0.5) * 14, 10, (Math.random() - 0.5) * 12, 0.8, 1.5, 0.3, 7, 2, 7, 0.2, 0.2, 0.22, 0.3, 1));
    k.wide = { at: [0, -2], size: 18, y: 11, pitch: 0.14 }; k.fog = [50, 220];
  } },
  klaffhall: { name: 'The prow-hall of Klaff', mood: 'castle', r: 14, music: 'think', crowd: ['admiral', 'colonel', 'minister', 'impguard'], over: { sunC: '#ffd8a0', sunI: 2.8 }, build(k, o) {
    // a great bowled room ribbed in grey stone, high windows on the golden canopy
    front(k, 0);
    const W = o.burnt ? 'castle:#6a6464' : 'castle:#c8c4c0', cz = -5;
    if (o.burnt) k.over = { sunI: 2.2, exp: 1.3, key: 0.3 };
    k.disc(o.burnt ? 'ash' : 'flag:#a8a098', 0, cz, 24, 0, { ao: false });
    k.at(0, 0, cz, () => {
      tiers(k, 11, 5, -PI * 1.1, PI * 0.1, { wall: W, top: o.burnt ? 'ash' : 'flag:#a0a0a0', seat: o.burnt ? null : '#4a1c20:cloth', step: 1.1, rise: 0.6 });
      const glass = o.fire ? 'glow:#ff6010:2.4' : o.burnt ? 'glow:#8a80a0:0.7' : 'glow:#f0c060:1.1';
      arcWall(k, W, 16.6, 13, { a0: -PI * 1.1, a1: PI * 0.1, win: true, winY: 4.5, winH: 7, bays: 11, gap: 0.55, glass });
      arcWall(k, W, 16.6, 13, { a0: PI * 0.1, a1: PI * 0.9 });
      vault(k, o.burnt ? 'castle:#403c3c' : 'castle:#8a8684', 16.7, 13, { sy: 0.5 });
      for (let i = 0; i <= 11; i++) {
        const a = -PI * 1.1 + i / 11 * PI * 1.2; rib(k, o.burnt ? 'blocks:#504c4c' : 'blocks:#b0aca8', a, 16.3, 13, { sy: 0.5, w: 0.45 });
        if (i < 11) { const b = a + PI * 0.6 / 11, x = Math.cos(b) * 16.6, z = Math.sin(b) * 16.6; k.box(IRON, x, 4.5, z, 0.12, 7, 0.12); for (const y of [6.5, 9]) k.box(IRON, x, y, z, 3, 0.12, 0.12, { ry: -b - PI / 2 });
          if (!o.burnt && !o.fire && i % 2 === 0) { const s = shaft(2, 16, '#ffd890', 0.07); s.position.set(x, 10, cz + z); s.rotation.order = 'YXZ'; s.rotation.set(-0.8, face(x, z), 0); k.root.add(s); }
          if (!o.burnt && i % 2) banner(k, Math.cos(a) * 15.7, 6, Math.sin(a) * 15.7, face(Math.cos(a), Math.sin(a)), 1.2, '#6a0c14'); }
      }
      k.torus(IRON, 0, 3, 0, 16.4, 0.2, { seg: 64 });
    });
    if (!o.burnt) {
      miniBoard(k, 0, 0, cz, 6, 31, o.fire ? 2 : 1); k.at(0, 0, cz, () => seats(k, 7.3, 4, PI * 1.1, PI * 0.8));
      for (let i = 0; i < 5; i++) { const a = PI * 1.05 + i * 0.7; k.put('horn', Math.cos(a) * 9.5, 0, cz + Math.sin(a) * 9.5, face(Math.cos(a), Math.sin(a)), 1.3); }
      for (const [x, z] of [[-5.5, 0.5], [5.5, 0.5], [-8.5, -9], [8.5, -9]]) brazier(k, x, z);
    } else {
      const r = rng(8); for (let i = 0; i < 60; i++) k.box('#1a1614', r.r(-8, 8), 0, cz + r.r(-8, 6), r.r(0.3, 1), r.r(0.05, 0.3), r.r(0.3, 0.8), { ry: r() * 3 });
      k.torus('#3a3434', 0, 0.05, cz, 6, 0.15, { seg: 6 }); k.ball('#4a4648', 1.8, 0, 1.5, 0.5, { sy: 0.3, half: true }); k.torus(GOLD, 2.1, 0.08, 1.9, 0.05, 0.015);
      for (let i = 0; i < 3; i++) { const s = shaft(2.5, 18, '#b0a0d0', 0.1); s.position.set(-8 + i * 8, 11, cz - 13); s.rotation.x = -0.6; k.root.add(s); }
    }
    if (o.fire) { for (let i = 0; i < 12; i++) { const a = -PI + i / 11 * PI; k.fire(Math.cos(a) * 12.5, 1.2 + (i % 3) * 0.6, cz + Math.sin(a) * 12.5, 1.8, i % 4 === 1); } k.fire(-2, 0.3, cz - 1, 1.2, false); k.fire(2.5, 0.3, cz + 1, 1, false); firefront(k, 0, 2, cz - 14, 30, 10, 0, 0.8); }
    k.lamp(0, 9, cz, o.burnt ? '#b0a0d0' : '#ffd8a0', 40, 26);
    k.height = () => 0; k.stage = [0, 3.2]; k.pitch = 0.19; k.fog = [22, 70]; k.shotK = 1.15;
    k.crowdAt = [[-4.5, -0.5], [4.5, -0.8], [-7.5, -3], [7.5, -3.5], [-8.5, -7]];
  } },
  throneroom: { name: 'The throne room of Klaff', mood: 'castle', over: { sunI: 1.8, sunC: '#e0c0ff', exp: 1.3, key: 0.25 }, r: 11, music: 'empire', build(k) {
    front(k, 0);
    const W = 'castle:#8a8490';
    k.box('slatefloor', 0, -0.5, 5, 30, 0.5, 30, { ao: false });
    // a bank of raked, many-coloured windows behind the throne
    k.box(W, 0, 0, -9, 30, 1.2, 1);
    for (let i = -4; i <= 4; i++) {
      const x = i * 3.2; k.at(x, 1.2, -8.8, () => { k.add('pic:glass:#ffffff:0.8', new THREE.PlaneGeometry(2.8, 10.4).translate(0, 5.2, 0), { rx: 0.3 }); k.box(W, 1.6, 0, 1.54, 0.45, 10.6, 0.6, { rx: 0.3, ao: false, cast: false }); });
    }
    k.box(W, 0, 11, 3, 30, 0.5, 20, { cast: false, ao: false });
    for (const s of [-1, 1]) { k.box(W, s * 10, 0, 5, 1, 11, 30); for (let i = 0; i < 3; i++) { hanging(k, i % 2 ? 'tapestry' : 'battle', s * 9.45, 2.5, -5 + i * 6, 4.6, 3.4, -s * PI / 2, '#ffe0b0'); k.column(W, s * 7.5, -7 + i * 6 + 3, 11, 0.5); } }
    const cols = ['#ff3050', '#4060ff', '#ffb030', '#30c070', '#a040ff'];
    for (let i = 0; i < 7; i++) { const x = -9 + i * 3; glowPool(k, x * 0.8, 0.03, -2 + (i % 2) * 2.5, 2.6, 6, '#ffffff', 0.22, { tex: 'spill', ry: x * 0.03 }); if (i % 2 === 0) { const s = shaft(1.8, 12, cols[i % 5], 0.12); s.position.set(x, 8, -7.5); s.rotation.x = -0.7; k.root.add(s); } }
    runner(k, 0, 6, 2.6, 18, 0, 0.02, '#a0a0b0');
    k.box('blocks:#706a78', 0, 0, -6, 7, 0.6, 4); k.stairs('blocks:#706a78', 0, 0, -3.3, 5, 3, 0.2, 0.35); k.put('throne', 0, 0.6, -6.4, 0, 1.1);
    brazier(k, -4.5, -4.5); brazier(k, 4.5, -4.5);
    k.lamp(-3, 5, -3, '#ff6070', 14, 14); k.lamp(3, 5, -3, '#6080ff', 14, 14); k.lamp(0, 4, 0, '#ffc080', 10, 12);
    k.height = () => 0; k.stage = [0, 0.3]; k.pitch = 0.1; k.fog = [20, 60]; k.shotK = 1.1;
  } },
  rampart: { name: 'The walls of Klaff', mood: 'gold', open: true, r: 12, music: 'empire', sky: { ridge: 0.7 }, build(k, o) {
    const W = 'castle:#b8b4b0'; front(k, 0);
    const night = !!o.night;
    if (o.garden) {
      k.box('flag', 0, -0.6, 3, 18, 0.6, 14); k.box(W, 0, -40, 3, 17.6, 39.4, 13.6);
      k.box(W, 0, 0, -4, 18.4, 1, 0.6); k.box('blocks:#a0a0a0', 0, 1, -4, 18.6, 0.12, 0.8);
      for (const s of [-1, 1]) k.box(W, s * 9, 0, 3, 0.6, 1, 14);
      k.box(W, -13, -40, 2, 8, 52, 14); k.put('door', -8.95, 0, -0.5, PI / 2, 1); k.put('keep', -14, 0, -4, 0, 0.8);
      for (const [x, z] of [[-6, -2.6], [5.5, -2.6], [7.5, 1.5]]) { k.box('blocks', x, 0, z, 3, 0.45, 1.8); k.box('dirt', x, 0.45, z, 2.8, 0.03, 1.6); k.put('goldbush', x - 0.6, 0.45, z, x, 0.9); k.put('fronds', x + 0.7, 0.45, z + 0.2, x); k.put('tinder', x, 0.45, z + 0.5, x); }
      k.put('tree_autumn', -6.5, 0.4, -2.8, 1, 0.6);
      k.cyl('blocks', 3.6, 0, -0.6, 1.3, 0.4, { seg: 28 }); k.torus('blocks:#b0b0b0', 3.6, 0.42, -0.6, 1.22, 0.1, { seg: 28 }); k.disc('water:#2a6a70', 3.6, -0.6, 1.15, 0.42);
      for (let i = 0; i < 5; i++) drift(k, 'fish', { x: 3.6, z: -0.6, y: 1.3 + i * 0.25, r: 0.8 + i * 0.3, sp: 0.8 + i * 0.1, ph: i * 1.7, s: 1.3, bob: 0.4, tint: ['#ff8040', '#40c0ff', '#ffe040', '#ff60a0', '#60ff90'][i] });
      k.put('bench', -3.6, 0, -2.8, 0.2, 1.3);
      for (let i = 0; i < 4; i++) k.cyl('#6a6a70:metal', -8 + i * 5.3, 1, -4, 0.04, 0.5);
      k.lamp(-7, 3, 0, '#ffb080', 10, 12); k.stage = [0, -0.8]; k.door = [-8, -0.5];
    } else {
      // the machicolated summit of a tower
      k.over = { glow: '#ff3010', glowK: 0.5, dome: ['#080a14', '#3a1c20', 0.15, '#0c0a10'], clouds: 0.6, stars: 0.3, sunI: 1.6 };
      k.cyl('flag:#909098:wet', 0, -0.6, 1, 6.5, 0.6, { seg: 48 }); k.cyl(W, 0, -40, 1, 6, 39.4, { r1: 6.4, seg: 40 });
      k.at(0, 0, 1, () => {
        arcWall(k, W, 6.1, 1, { a0: 0, a1: TAU });
        for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; if (Math.sin(a) > 0.75) continue; k.box(W, Math.cos(a) * 6.3, 1, Math.sin(a) * 6.3, 1.2, 0.9, 0.45, { ry: -a - PI / 2 }); }
      });
      k.box('blocks:#909098', -3.5, 0, -2.5, 2, 0.5, 0.6, { ry: 0.8 });
      k.box(W, 4.5, 0, 3.5, 2.5, 2.6, 2.5, { ry: -0.8 }); k.box('glow:#ffa050:1.2', 3.65, 0, 2.6, 1.1, 2, 0.05, { ry: -0.8 }); k.lamp(3, 1.5, 2, '#ffa050', 10, 9);
      k.put('banner', -5, 0, 0, 0.5, 1, { tint: '#6a0c14' });
      k.put('keep', -22, -30, -22, 0, 1.5); k.put('keep', 26, -34, -30, 0, 1.6); k.box(W, 0, -30, -24, 60, 16, 4);
      firefront(k, -60, -30, -150, 260, 50, 0.3, 0.5);
      k.stage = [0, -1]; k.door = [3.4, 2.4]; k.keyI = 12;
    }
    // the sea of cinderbud crowns below
    const r = rng(2), dim = night ? { all: '#504858', leaf: '#484050' } : {};
    for (let i = 0; i < (k.detail ? 26 : 12); i++) { const x = r.r(-40, 40), z = r.r(-45, -14), s = r.r(2, 2.8); if (Math.abs(x) < 8 && z > -22) continue; k.many(i % 2 ? 'cinderbud' : 'cinderbud2', x, -s * 14 + r.r(-6, 0), z, r() * 6, s, { shadow: false, ...dim }); }
    for (let i = 0; i < (k.detail ? 220 : 100); i++) { const x = r.r(-160, 160), z = r.r(-170, -40), s = r.r(2, 3); k.many('cinderfar', x, -s * 14 + r.r(-9, -3), z, r() * 6, s, { shadow: false, ...dim }); }
    k.disc(night ? '#14100c' : '#6a5020', 0, 0, 220, -14, { ao: false, cast: false });
    k.height = () => 0; k.deep = -40; k.fog = [40, 220]; k.pitch = 0.14; k.sunOff = 10; k.sunEl = 6;
  } },
  huntrun: { name: 'The hunting run', mood: 'gold', open: true, weather: 'motes', r: 15, music: 'tense', sky: { ridge: 0.6 }, build(k) {
    front(k, 0.25);
    land(k, 'dirt', 22, { amp: 1.2, flat: 10, yaw: 0.25, hills: 8 });
    // the hourglass run narrowing into the forest
    for (let i = 0; i < 12; i++) { const z = -4 - i * 3, w = 2.2 + Math.abs(i - 6) * 0.9; for (const s of [-1, 1]) { const m = k.put('fence', s * w - 3, 0, z, PI / 2 + s * (i < 6 ? 0.29 : -0.29), 1); m.scale.y = 1.8; } }
    k.put('stand', 9, 0, -7, -0.9, 1.5, { tint: '#7a1020' }); k.put('palanquin', -8, 0, -2, 1.0, 1, { tint: '#7a1020' });
    for (let i = 0; i < 3; i++) k.put('tripod', 4 + i * 1.3, 0, -3.5 - i * 0.5, PI + 0.6, 1);
    for (const [x, z] of [[6, -11], [11, -3], [-6, -6]]) k.put('banner', x, 0, z, 0.3, 1, { tint: '#7a1020' });
    const clear = (x, z) => z < 2 && !(Math.abs(x + 3) < 9 && z > -42) && Math.hypot(x - 9, z + 7) > 6;
    spread(k, ['cinderbud', 'cinderbud2'], 30, { r0: 12, r1: 40, s0: 1, s1: 1.7, ok: clear });
    woods(k, ['cinderfar'], 120, { yaw: 0.25, r0: 30, r1: 100, s0: 1.3, s1: 2 });
    meadow(k, ['tinder', 'drygrass', 'scrub', 'drygrass'], 140, { r0: 4, ok: (x, z) => Math.abs(x + 3) > 5 || z > 0 });
    spread(k, ['goldbush'], 20, { r0: 8, r1: 25, ok: clear });
    k.fire(13, 0.2, -12, 0.8, false); k.beast = [-3, 6]; k.stage = [0, 1]; k.fog = [30, 160];
  } },
};

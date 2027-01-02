// Furnishings and set pieces built at load, so that each kind of place has its own character.
import * as THREE from './three.js';
import { wallRun } from './arch.js';

const shade = (c, k) => new THREE.Color(c).multiplyScalar(k);
const WOOD = '#a08060', DARK = '#705440';

/** A sheet of cloth hanging in folds. Local x runs across, y down from the top, z out from the wall. */
export function drape(w, h, { folds = 6, depth = 0.06, sag = 0, gather = 0, seg } = {}) {
  const nx = seg || folds * 4, ny = 6, g = new THREE.PlaneGeometry(1, 1, nx, ny), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const u = P.getX(i) + 0.5, v = 0.5 - P.getY(i);
    // gathered curtains are tied back part way down
    const pinch = gather ? 1 - gather * Math.exp(-(((v - 0.62) / 0.22) ** 2)) : 1;
    const x = (u - (gather ? 0 : 0.5)) * w * pinch - (gather ? w / 2 : 0), y = -v * h - sag * Math.sin(u * Math.PI) * (1 - v * 0.5);
    P.setXYZ(i, x, y, Math.sin(u * folds * Math.PI * 2) * depth * (0.5 + v * 0.8) / Math.max(0.5, pinch));
  }
  g.computeVertexNormals(); return g;
}
/** Hangs geometry built in wall space (x along, y up, z out) on a wall. */
export function onWall(B, W, mat, g, a, y, o, col) {
  const [x, z] = W.at(a, o); g.rotateY(W.ry); g.translate(x, y, z); B.geo(mat, g, col);
}

/** Curtains drawn back on either side of a window, under a pelmet. */
export function curtains(B, room, side, a, y, w, h, col) {
  const W = wallRun(B, room, side), top = Math.min(room.h - 0.55, y + h + 0.5), drop = top - 0.05;
  W.box('wood', a, top, w + 1.9, 0.12, 0.5, DARK);
  for (const k of [-1, 1]) {
    const g = drape(0.75, drop, { folds: 4, depth: 0.07, gather: 0.55 }); if (k > 0) { g.scale(-1, 1, 1); }
    onWall(B, W, 'cloth', g, a + k * (w / 2 + 0.5), top, 0.5, col);
  }
  onWall(B, W, 'cloth', drape(w + 1.9, 0.4, { folds: 8, depth: 0.03, sag: 0.08 }), a, top + 0.02, 0.56, shade(col, 0.8));
}

/** A framed hanging: a woven field with a border and a simple device. */
export function tapestry(B, room, side, a, y, w, h, col, trim = '#b89a58') {
  const W = wallRun(B, room, side);
  W.box('gold', a, y + h, w + 0.4, 0.06, 0.06, '#ffffff', 0.1);
  // one woven sheet, its pattern carried in the vertex colours
  const nx = 28, ny = 36, g = new THREE.PlaneGeometry(w, h, nx, ny), P = g.attributes.position, C = [], f = new THREE.Color(col), t = new THREE.Color(trim), c = new THREE.Color();
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), yy = P.getY(i), u = x / (w / 2), v = yy / (h / 2), e = Math.min(w / 2 - Math.abs(x), h / 2 - Math.abs(yy));
    const d = Math.abs(u) + Math.abs(v) * 0.9, ring = Math.abs(d - 0.55) < 0.07 || d < 0.16 || Math.abs(Math.hypot(u, v * 1.2) - 0.85) < 0.05;
    c.copy(e < 0.14 || (e > 0.2 && e < 0.26) || ring ? t : f).multiplyScalar(0.85 + 0.15 * Math.sin(v * 40) * 0.5 + (ring ? 0 : 0.1 * Math.sin(u * 9 + v * 7)));
    C.push(c.r, c.g, c.b); P.setXYZ(i, x, yy - h / 2 - (v < -0.99 ? 0.12 * (1 - Math.abs(u)) : 0), Math.sin(u * 12) * 0.012);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); onWall(B, W, 'cloth', g, a, y + h, 0.13, '#ffffff');
  for (const k of [-1, 1]) W.box('gold', a + k * (w / 2 - 0.05), y - 0.2, 0.05, 0.2, 0.05, '#ffffff', 0.1);
}

/** A painting in a gilt frame: a soft landscape under an evening sky. */
export function painting(B, room, side, a, y, w, h, R) {
  const W = wallRun(B, room, side), pal = R.pick([['#3a4a68', '#c89a68', '#4a4038', '#2a2620'], ['#4a6078', '#a8b0b0', '#50584a', '#2c3024'], ['#2a3050', '#8a6a70', '#3a3440', '#1c1a20'], ['#6a5a48', '#c8a878', '#6a5038', '#3a2c20']]).map(c => new THREE.Color(c));
  W.box('gold', a, y - 0.1, w + 0.2, h + 0.2, 0.07, '#b09060'); W.box('wood', a, y - 0.03, w + 0.06, h + 0.06, 0.08, '#40301e');
  const g = new THREE.PlaneGeometry(w, h, 16, 12), P = g.attributes.position, col = [], c = new THREE.Color(), s1 = R() * 6, s2 = R() * 6, sun = R.range(0.2, 0.8);
  for (let i = 0; i < P.count; i++) {
    const u = P.getX(i) / w + 0.5, v = P.getY(i) / h + 0.5, far = 0.45 + 0.1 * Math.sin(u * 5 + s1) + 0.05 * Math.sin(u * 13 + s2), near = 0.25 + 0.08 * Math.sin(u * 4 + s2);
    c.copy(pal[1]).lerp(pal[0], Math.min(1, Math.max(0, (v - 0.4) / 0.5))); c.lerp(new THREE.Color('#f0d8a0'), Math.max(0, 0.6 - Math.hypot(u - sun, v - 0.62) * 3));
    if (v < far) c.lerp(pal[2], 0.8); if (v < near) c.copy(pal[3]);
    c.multiplyScalar(0.75 + 0.25 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 1.4); col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); onWall(B, W, 'plain', g, a, y + h / 2, 0.085, '#ffffff');
}

/** Wall shelves crowded with jars and bottles. */
export function jars(B, room, side, a, y, w, R, rows = 3) {
  const W = wallRun(B, room, side), jar = new THREE.LatheGeometry([[0, 0], [0.07, 0], [0.09, 0.05], [0.09, 0.16], [0.05, 0.2], [0.05, 0.24], [0, 0.24]].map(p => new THREE.Vector2(...p)), 8);
  for (let r = 0; r < rows; r++) {
    const yy = y + r * 0.5; W.box('wood', a, yy, w, 0.05, 0.32, WOOD);
    for (const k of [-1, 1]) W.box('wood', a + k * (w / 2 - 0.15), yy - 0.2, 0.05, 0.2, 0.25, DARK);
    for (let x = -w / 2 + 0.15; x < w / 2 - 0.1; x += R.range(0.2, 0.32)) { if (R() < 0.15) continue; const s = R.range(0.7, 1.3); onWall(B, W, R() < 0.3 ? 'crystal' : 'plain', jar.clone().scale(s, s * R.range(0.8, 1.4), s), a + x, yy + 0.05, 0.16, R.pick(['#8a5a3a', '#6a7a6a', '#a89878', '#5a4a6a', '#7a6a40', '#4a5a6a'])); }
  }
}

/** A tall cupboard with panelled doors. */
export function cupboard(B, room, side, a, w = 1.6, h = 2.4, col = WOOD) {
  const W = wallRun(B, room, side);
  W.box('wood', a, 0, w, 0.15, 0.62, shade(col, 0.7)); W.box('wood', a, 0.15, w - 0.06, h - 0.3, 0.55, shade(col, 0.85)); W.box('wood', a, h - 0.15, w + 0.12, 0.15, 0.68, col);
  for (const k of [-1, 1]) { W.box('wood', a + k * w * 0.24, 0.25, w * 0.45, h - 0.5, 0.04, col, 0.55); W.box('wood', a + k * w * 0.24, 0.45, w * 0.3, h - 0.9, 0.03, shade(col, 1.1), 0.59, { bevel: 0.012 }); W.box('gold', a + k * 0.08, h * 0.5, 0.03, 0.14, 0.04, '#ffffff', 0.6); }
}

/** A cushioned settle against the wall. */
export function settle(B, room, side, a, col, w = 2.2) {
  const W = wallRun(B, room, side);
  W.box('wood', a, 0.1, w, 0.25, 0.8, DARK); W.box('cloth', a, 0.35, w - 0.3, 0.16, 0.7, col, 0.1, { bevel: 0.05 }); W.box('cloth', a, 0.35, w - 0.2, 0.75, 0.2, shade(col, 0.85), 0, { bevel: 0.06 });
  for (const k of [-1, 1]) { W.box('wood', a + k * (w / 2 - 0.08), 0, 0.16, 0.7, 0.8, DARK); W.box('cloth', a + k * 0.6, 0.5, 0.45, 0.4, 0.14, '#b8a888', 0.22, { bevel: 0.05 }); }
}

/** A screen of cloth on a rail, standing out from the wall. */
export function screen(B, room, side, a, len = 2.4, col = '#c8c0ac') {
  const W = wallRun(B, room, side), [x, z] = W.at(a, len / 2 + 0.1);
  const g = drape(len, 1.9, { folds: 7, depth: 0.05 }); g.rotateY(W.ry + Math.PI / 2); g.translate(x, 2.2, z); B.geo('cloth', g, col);
  W.box('iron', a, 2.2, 0.04, 0.04, len + 0.1, '#ffffff'); W.box('iron', a, 0, 0.04, 2.24, 0.04, '#ffffff', len + 0.1);
}

/** Shields and crossed spears on a wall. */
export function trophy(B, room, side, a, y, col) {
  const W = wallRun(B, room, side);
  for (const k of [-1, 1]) { const s = new THREE.CylinderGeometry(0.025, 0.025, 2.2, 6).rotateZ(k * 0.7); onWall(B, W, 'wood', s, a, y, 0.06, WOOD); }
  onWall(B, W, 'wood', new THREE.CylinderGeometry(0.45, 0.45, 0.06, 18).rotateX(Math.PI / 2), a, y, 0.12, WOOD);
  onWall(B, W, 'cloth', new THREE.CircleGeometry(0.36, 18), a, y, 0.155, col);
  onWall(B, W, 'iron', new THREE.TorusGeometry(0.45, 0.03, 5, 20), a, y, 0.15, '#ffffff');
  onWall(B, W, 'iron', new THREE.SphereGeometry(0.1, 10, 6).scale(1, 1, 0.6), a, y, 0.16, '#ffffff');
}

/** A round port of glass in a brass ring. */
export function porthole(B, room, side, a, y, r = 0.4, col = '#a8c8e8', more) {
  const W = wallRun(B, room, side); (B.openings ||= []).push({ side, a, y: y - r, w: r * 2, h: r * 2, color: col, nv: 1, nh: 1, round: true });
  if (room.inner) return room.inner.port(side, a, y, r, col, more);
  onWall(B, W, 'glow', new THREE.CircleGeometry(r, 20), a, y, 0.03, shade(col, 0.4));
  onWall(B, W, 'gold', new THREE.TorusGeometry(r, 0.07, 6, 24), a, y, 0.05, '#c0a070');
  W.box('gold', a, y - r, 0.04, r * 2, 0.04, '#c0a070', 0.03); W.box('gold', a, y - 0.02, r * 2, 0.04, 0.04, '#c0a070', 0.03);
}

/** Free stretches along a wall: calls `fn(a, i)` at each slot clear of furniture, windows and the door. */
export function slots(W, L, side, pitch, half, fn, avoid = []) {
  const R = wallRun(null, W.room, side); let i = 0;
  for (let a = -R.len + half + 0.8; a <= R.len - half - 0.8; a += 0.5) {
    const [x, z] = R.at(a, 0.8);
    if (L.solids.some(s => Math.hypot(s.x - x, s.z - z) < s.r + half + 0.5)) continue;
    if (avoid.some(v => v[0] === side && Math.abs(v[1] - a) < v[2] + half)) continue;
    fn(a, i++, R); a += Math.max(pitch, half * 2) - 0.5;
  }
  return i;
}

/** Tiered stone seating around a duelling ring. */
export function stands(B, r0, { tiers = 6, segs = 40, gaps = [], tint, h = 0.7, d = 1.3, seats = null } = {}) {
  for (let i = 0; i < segs; i++) {
    const a = ((i + 0.5) / segs) * Math.PI * 2; if (gaps.some(g => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.12)) continue;
    const ry = Math.atan2(-Math.cos(a), -Math.sin(a)), put = (mat, r, y, hh, dd, col, k = 1.02) => B.box(mat, ((Math.PI * 2 * r) / segs) * k, hh, dd, Math.cos(a) * r, y, Math.sin(a) * r, col, ry, { bevel: 0.04 });
    put('ashlar', r0, -0.5, 2.1, 0.8, '#c8bca8'); put('marble', r0, 1.6, 0.15, 1.0, '#d8d0c0');
    for (let t = 0; t < tiers; t++) {
      const r = r0 + 0.4 + d * (t + 0.5); put(t % 2 ? 'stone' : 'ashlar', r, -0.5, 1.6 + t * h, d, t % 2 ? '#b0a898' : '#c0b4a0');
      if (seats) { const n = Math.floor((Math.PI * 2 * r) / segs / 0.85); for (let k = 0; k < n; k++) { const o = ((k + 0.5) / n - 0.5) * ((Math.PI * 2) / segs); seats.push({ x: Math.cos(a + o) * (r - 0.2), y: 1.1 + t * h, z: Math.sin(a + o) * (r - 0.2), ry, row: t, seg: i }); } }
    }
    const rb = r0 + 0.8 + d * tiers, top = 1.1 + tiers * h;
    put('stone', rb, -0.5, top + 3, 0.8, '#a8a090');
    if (i % 4 === 0) { const x = Math.cos(a) * rb, z = Math.sin(a) * rb; B.box('ashlar', 1.2, top + 4.5, 1.2, x, -0.5, z, '#c8bca8', ry); B.add('banner', x, top + 4, z, ry, 1.3, tint); }
    if (i % 4 === 2) { const g = drape(3, 1.3, { folds: 6, depth: 0.04 }); g.rotateY(ry); g.translate(Math.cos(a) * (r0 - 0.45), 1.6, Math.sin(a) * (r0 - 0.45)); B.geo('cloth', g, tint || '#7a2a2a'); }
  }
}

/** A covered wagon. */
export function wagon(B, x, y, z, ry, col = '#b8a888', caged = false) {
  B.add('cart', x, y, z, ry, 1.3);
  const c = Math.cos(ry), s = Math.sin(ry), at = (lx, lz) => [x + (lx * c + lz * s) * 1.3, z + (-lx * s + lz * c) * 1.3];
  if (caged) { for (const k of [-0.9, 0.9]) { const [px, pz] = at(k, 0); B.add('bars', px, y + 1.1, pz, ry + Math.PI / 2, [1, 0.7, 1]); } for (const k of [-1.6, 1.6]) { const [px, pz] = at(0, k); B.add('bars', px, y + 1.1, pz, ry, [0.58, 0.7, 1]); } B.box('planks', 2.5, 0.1, 4.3, x, y + 3.3, z, '#806048', ry); return; }
  const g = new THREE.CylinderGeometry(1.3, 1.3, 4.2, 12, 6, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const k = 1 - 0.05 * Math.abs(Math.sin((P.getZ(i) / 4.2) * Math.PI * 3)); P.setX(i, P.getX(i) * k); P.setY(i, P.getY(i) * k * 1.3); }
  g.computeVertexNormals(); g.rotateY(ry); g.translate(x, y + 1.6, z); B.geo('cloth', g, col);
}

/** A cluster of supplies. */
export function supplies(B, R, x, y, z, n = 4) {
  for (let i = 0; i < n; i++) { const a = i * 2.4, d = i ? 1.1 + (i % 3) * 0.5 : 0; B.add(i === 0 ? R.pick(['crates', 'barrels']) : R.pick(['crate', 'barrel', 'barrel', 'crate']), x + Math.cos(a) * d * 1.3, y - 0.05, z + Math.sin(a) * d * 1.3, R() * 6, 1); }
}

/** Two bunks, one above the other, with blankets. */
export function bunk(B, room, side, a, R) {
  const W = wallRun(B, room, side), blanket = () => R.pick(['#6a5a48', '#4a5040', '#5a4040', '#50505a', '#7a6a50']);
  for (const k of [-1, 1]) for (const o of [0.1, 1.0]) W.box('wood', a + k * 1.0, 0, 0.09, 2.0, 0.09, DARK, o);
  for (const y of [0.35, 1.35]) {
    W.box('wood', a, y, 2.05, 0.1, 0.98, WOOD, 0.1); W.box('cloth', a, y + 0.1, 1.9, 0.12, 0.85, '#a89c84', 0.16, { bevel: 0.04 });
    W.box('cloth', a + 0.3, y + 0.2, 1.3, 0.06, 0.9, blanket(), 0.14, { bevel: 0.025 }); W.box('cloth', a - 0.7, y + 0.22, 0.35, 0.1, 0.55, '#c0b8a4', 0.3, { bevel: 0.04 });
  }
  W.box('wood', a, 0, 0.8, 0.3, 0.4, '#806048', 1.2);
}

/** A made cot with a pillow and folded blanket. */
export function cot(B, room, side, a, col = '#8a9aa0') {
  const W = wallRun(B, room, side), [x, z] = W.at(a, 1.25); B.add('cot', x, 0, z, W.ry, 1.1);
  W.box('cloth', a, 0.62, 0.98, 0.07, 1.4, col, 0.9, { bevel: 0.03 }); W.box('cloth', a, 0.63, 0.6, 0.12, 0.35, '#d8d4c8', 0.3, { bevel: 0.05 });
  W.box('wood', a + 0.85, 0, 0.45, 0.7, 0.45, WOOD, 0.2); W.box('plain', a + 0.85, 0.7, 0.1, 0.14, 0.1, '#c8c0b0', 0.35);
}

/** A long work table with things laid out on it. */
export function worktable(B, room, side, a, R, w = 2.4) {
  const W = wallRun(B, room, side);
  W.box('wood', a, 0.85, w, 0.08, 0.8, WOOD, 0.1); for (const k of [-1, 1]) for (const o of [0.15, 0.78]) W.box('wood', a + k * (w / 2 - 0.1), 0, 0.08, 0.85, 0.08, DARK, o);
  for (let x = -w / 2 + 0.3; x < w / 2 - 0.2; x += R.range(0.3, 0.5)) { const u = R(); if (u < 0.4) W.box('plain', a + x, 0.93, 0.12, R.range(0.12, 0.28), 0.12, R.pick(['#8a5a3a', '#6a7a6a', '#a89878']), 0.3); else if (u < 0.7) W.box('cloth', a + x, 0.93, 0.35, 0.12, 0.3, '#c8c0ac', 0.35, { bevel: 0.03 }); else W.box('plain', a + x, 0.93, 0.28, 0.08, 0.2, R.pick(['#6a2a20', '#2a3a5a', '#3a4a2a']), 0.4); }
}

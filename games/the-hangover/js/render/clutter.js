// Procedural set dressing. Small pieces are generated, scattered by theme and merged into a few meshes.
import * as THREE from '../../vendor/three.js';
import { random, hash } from '../core/math.js';
import * as geo from './geo.js';

const PI = Math.PI;
// finish -> [roughness, metalness]
const FINISH = { matte: [0.85, 0], satin: [0.5, 0], gloss: [0.18, 0], metal: [0.3, 1], leaf: [0.7, 0], glow: [0.5, 0] };

// ---- primitive kit, cached. Each returns geometry standing on y = 0.
const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const bx = (w, h, d, b = 0) => memo(`b${w},${h},${d},${b}`, () => geo.box(w, h, d, b, { base: true, seg: 1 }));
const cy = (r, h, top = r, seg = 10) => memo(`c${r},${h},${top},${seg}`, () => geo.lathe([[0, 0], [r, 0], [r, 0], [top, h], [top, h], [0, h]], seg));
const la = (k, pr, seg = 10) => memo('l' + k, () => geo.lathe(pr, seg));
const sp = (r, sx = 1, sy = 1, sz = 1, seg = 8) => memo(`s${r},${sx},${sy},${sz},${seg}`, () => { const g = new THREE.IcosahedronGeometry(r, seg > 6 ? 1 : 0); g.deleteAttribute('uv'); const m = THREE.BufferGeometryUtils.mergeVertices(g); m.computeVertexNormals(); m.scale(sx, sy, sz); return m; });
const rock = i => memo('rock' + i, () => {
  const g = new THREE.IcosahedronGeometry(1, i < 6 ? 1 : 0); g.deleteAttribute('uv'); g.deleteAttribute('normal'); const m = THREE.BufferGeometryUtils.mergeVertices(g), P = m.attributes.position, r = random(i + 5), k = [r() * 9, r() * 9, r() * 9];
  for (let j = 0; j < P.count; j++) { const x = P.getX(j), y = P.getY(j), z = P.getZ(j), s = 0.75 + 0.3 * Math.sin(x * 2.1 + k[0]) * Math.sin(y * 2.7 + k[1]) + 0.15 * Math.sin(z * 4 + x * 3 + k[2]); P.setXYZ(j, x * s * 1.2, Math.max(-0.3, y * s * 0.7), z * s); }
  const f = m.toNonIndexed(); f.computeVertexNormals(); return f;
});
const sheet = (w, d, curl = 0.01) => memo(`sh${w},${d},${curl}`, () => { const g = new THREE.PlaneGeometry(w, d, 2, 2).rotateX(-PI / 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, 0.002 + curl * (Math.abs(P.getX(i)) / w) ** 2 * 4 + (P.getZ(i) > 0 && P.getX(i) > 0 ? curl : 0)); g.computeVertexNormals(); return g; });
const blades = (n, h, spread, seed, wd = 0.012) => memo(`bl${n},${h},${spread},${seed}`, () => {
  const r = random(seed), B = new geo.Builder();
  for (let i = 0; i < n; i++) {
    const a = r() * PI * 2, o = r() * spread * 0.3, L = h * r.range(0.5, 1), lean = spread * r.range(0.4, 1.2), c = Math.cos(a), s = Math.sin(a);
    const p0 = [c * o, 0, s * o], p1 = [c * (o + lean * 0.4), L * 0.6, s * (o + lean * 0.4)], p2 = [c * (o + lean), L, s * (o + lean)], px = -s * wd, pz = c * wd, nn = [c * 0.4, 0.9, s * 0.4];
    const k = B.vert([p0[0] - px, 0, p0[2] - pz], nn, 0, 0, [0.5, 0.5, 0.5]); B.vert([p0[0] + px, 0, p0[2] + pz], nn, 1, 0, [0.5, 0.5, 0.5]);
    B.vert([p1[0] - px * 0.7, p1[1], p1[2] - pz * 0.7], nn, 0, 0.6, [0.85, 0.85, 0.85]); B.vert([p1[0] + px * 0.7, p1[1], p1[2] + pz * 0.7], nn, 1, 0.6, [0.85, 0.85, 0.85]); B.vert(p2, nn, 0.5, 1, [1.1, 1.1, 1]);
    B.i.push(k, k + 1, k + 3, k, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  return B.build();
});
const twigs = seed => memo('tw' + seed, () => {
  const r = random(seed), B = new geo.Builder(), stick = new THREE.CylinderGeometry(0.5, 1, 1, 3, 1, true).translate(0, 0.5, 0), up = new THREE.Vector3(0, 1, 0);
  const grow = (p, d, L, w, depth) => {
    const q = new THREE.Quaternion().setFromUnitVectors(up, d); B.add(stick, new THREE.Matrix4().compose(p, q, new THREE.Vector3(w, L, w)), [0.6 + depth * 0.2, 0.6 + depth * 0.2, 0.6 + depth * 0.2]);
    if (depth < 2) for (let i = 0; i < 2; i++) grow(p.clone().addScaledVector(d, L * r.range(0.6, 1)), d.clone().add(new THREE.Vector3(r.range(-0.8, 0.8), r.range(-0.1, 0.5), r.range(-0.8, 0.8))).normalize(), L * 0.65, w * 0.6, depth + 1);
  };
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + r(); grow(new THREE.Vector3(), new THREE.Vector3(Math.cos(a) * 0.7, 1, Math.sin(a) * 0.7).normalize(), 0.28, 0.012, 0); }
  return B.build();
});
const lump = seed => memo('lump' + seed, () => { // crumpled cloth
  const g = new THREE.PlaneGeometry(1, 0.8, 8, 6).rotateX(-PI / 2), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), e = Math.max(0, 1 - Math.hypot(x * 2, z * 2.5)); P.setXYZ(i, x * (0.9 + 0.1 * Math.sin(z * 9 + seed)), 0.01 + e * 0.12 * (0.6 + 0.4 * Math.sin(x * 11 + seed + z * 7)), z); }
  g.computeVertexNormals(); return g;
});

const BOTTLE = [[0, 0], [0.036, 0], [0.038, 0.01], [0.038, 0.19], [0.03, 0.23], [0.014, 0.26], [0.014, 0.31], [0, 0.31]];
const BEER = [[0, 0], [0.03, 0], [0.031, 0.13], [0.013, 0.18], [0.012, 0.23], [0, 0.23]];
const GLASS = [[0, 0], [0.035, 0], [0.04, 0.1], [0.036, 0.1], [0.03, 0.012], [0, 0.012]];
const FLUTE = [[0, 0], [0.03, 0], [0.004, 0.01], [0.004, 0.09], [0.025, 0.13], [0.028, 0.21], [0, 0.2]];
const CUP = [[0, 0], [0.03, 0], [0.045, 0.12], [0.042, 0.12], [0.028, 0.01], [0, 0.01]];
const VASE = [[0, 0], [0.05, 0], [0.08, 0.08], [0.07, 0.16], [0.035, 0.24], [0.045, 0.28], [0, 0.27]];
const BOWL = [[0, 0], [0.06, 0], [0.12, 0.05], [0.13, 0.08], [0.12, 0.08], [0.06, 0.015], [0, 0.015]];
const PLATE = [[0, 0], [0.08, 0], [0.13, 0.015], [0.13, 0.02], [0.08, 0.008], [0, 0.008]];

const WARM = ['#b8322c', '#d8a030', '#2c5aa0', '#3a8a50', '#e8e4dc', '#7a3a8a', '#e06a2a'];
const CHIP = ['#b02020', '#2040a0', '#1a1a1a', '#20804a', '#e8e8e0', '#6a2a8a', '#d8a020'];
const SOFT = ['#e8e0d0', '#c8b8a0', '#8a6a50', '#5a6a7a', '#a04a40', '#d8c8b0'];

// Each piece calls put(geometry, finish, colour, [x,y,z], rot, scale).
const PIECES = {
  bottle(put, r, o) { const c = r.pick(['#1e3a1e', '#3a2410', '#20301c', '#8a9a90']), L = o.tidy ? false : r() < 0.6; const [p, q] = L ? [[0.15, 0.038, 0], [0, 0, PI / 2]] : [[0, 0, 0], 0]; put(la('bottle', BOTTLE), 'gloss', c, p, q); put(cy(0.039, 0.08), 'matte', r.pick(['#e8dcc0', '#7a1a1a', '#c8a040']), L ? [0.09, 0.038, 0] : [0, 0.06, 0], q); },
  beer(put, r, o) { const L = !o.tidy && r() < 0.55; put(la('beer', BEER, 8), 'gloss', r.pick(['#4a2a0c', '#1e4a1e', '#5a3410']), L ? [0.1, 0.031, 0] : [0, 0, 0], L ? [0, 0, PI / 2] : 0); },
  can(put, r, o) { const L = !o.tidy && r() < 0.7, c = r.pick(WARM); put(cy(0.033, 0.12), 'metal', c, L ? [0.06, 0.033, 0] : [0, 0, 0], L ? [0, 0, PI / 2] : 0, L && r() < 0.4 ? [0.7, 0.8, 1] : 1); },
  cup(put, r, o) { const L = !o.tidy && r() < 0.6; put(la('cup', CUP), 'satin', r.pick(['#c02020', '#c02020', '#2050b0', '#f0f0f0']), L ? [0.06, 0.04, 0] : [0, 0, 0], L ? [0, 0, PI / 2 + 0.12] : 0); },
  glass(put, r, o) { const L = !o.tidy && r() < 0.4; put(la('glass', GLASS), 'gloss', '#a8b8b8', L ? [0.05, 0.04, 0] : [0, 0, 0], L ? [0, 0, PI / 2] : 0); },
  flute(put, r, o) { const L = !o.tidy && r() < 0.5; put(la('flute', FLUTE, 8), 'gloss', '#c8c0a0', L ? [0.1, 0.028, 0] : [0, 0, 0], L ? [0, 0, PI / 2] : 0); },
  mug(put, r) { put(cy(0.04, 0.095), 'gloss', r.pick(['#f0f0ea', '#304a70', '#a03030', '#303030'])); put(memo('handle', () => geo.torus(0.025, 0.007, 10, { sides: 5 })), 'gloss', '#d8d8d0', [0.045, 0.05, 0]); },
  plate(put, r) { put(la('plate', PLATE, 14), 'gloss', '#eeeae2'); if (r() < 0.6) put(sp(0.04, 1, 0.4, 1), 'matte', r.pick(['#c08040', '#a04020', '#d8b060']), [0.02, 0.015, 0]); },
  pizza(put, r) { put(bx(0.4, 0.045, 0.4, 0.005), 'matte', '#d8c8a8'); if (r() < 0.6) { put(bx(0.4, 0.008, 0.4), 'matte', '#cbb898', [0, 0.04, -0.2], [-1.9, 0, 0]); put(cy(0.16, 0.012, 0.16, 12), 'matte', '#c8782a', [0, 0.045, 0]); } },
  slice(put) { put(memo('slice', () => geo.extrude([[0, 0], [0.16, -0.06], [0.16, 0.06]], 0.012).rotateX(-PI / 2)), 'matte', '#d89a40'); },
  confetti(put, r) { for (let i = 0; i < 14; i++) put(bx(0.02, 0.002, 0.012), r() < 0.3 ? 'metal' : 'satin', r.pick(WARM), [r.range(-0.3, 0.3), 0, r.range(-0.3, 0.3)], r() * 3); },
  streamer(put, r) { put(memo('strm' + (r.int(0, 2)), () => geo.tube(Array.from({ length: 10 }, (_, i) => [i * 0.08 - 0.4, 0.006, Math.sin(i * 1.3) * 0.08]), 0.006, { sides: 3, seg: 20 })), 'satin', r.pick(WARM)); },
  balloon(put, r) { put(sp(0.14, 1, 1.1, 1, 10), 'gloss', r.pick(WARM), [0, 0.15, 0]); },
  cards(put, r) { for (let i = 0; i < r.int(3, 9); i++) put(bx(0.063, 0.001, 0.088), 'satin', r() < 0.5 ? '#f4f0e8' : r.pick(['#a02030', '#203a80']), [r.range(-0.2, 0.2), i * 0.0012, r.range(-0.2, 0.2)], r() * 3); },
  chips(put, r, o) { const n = o.tidy ? 1 : r.int(3, 8); for (let i = 0; i < n; i++) { const c = r.pick(CHIP), k = r.int(1, o.tidy ? 10 : 4), x = n > 1 ? r.range(-0.15, 0.15) : 0, z = n > 1 ? r.range(-0.15, 0.15) : 0; put(cy(0.02, 0.0035 * k, 0.02, 10), 'satin', c, [x, 0, z]); } },
  chipstack(put, r) { for (let i = 0; i < r.int(2, 5); i++) put(cy(0.02, 0.0035 * r.int(4, 16), 0.02, 10), 'satin', r.pick(CHIP), [(i % 3) * 0.045, 0, Math.floor(i / 3) * 0.045]); },
  cash(put, r) { for (let i = 0; i < r.int(1, 5); i++) put(sheet(0.155, 0.066, 0.004), 'matte', '#9aa888', [r.range(-0.2, 0.2), i * 0.002, r.range(-0.2, 0.2)], r() * 3); },
  dice(put, r) { for (let i = 0; i < 2; i++) put(bx(0.018, 0.018, 0.018, 0.003), 'gloss', '#c01818', [i * 0.04, 0, r() * 0.03], r() * 3); },
  cloth(put, r) { put(lump(r.int(0, 3)), 'matte', r.pick([...SOFT, '#f4f4f0', '#30405a', '#202020']), [0, 0, 0], 0, r.range(0.4, 0.8)); },
  towel(put) { put(bx(0.3, 0.05, 0.22, 0.02), 'matte', '#f2f0ea'); put(bx(0.28, 0.05, 0.2, 0.02), 'matte', '#ecebe4', [0.01, 0.05, 0], 0.1); },
  cushion(put, r) { put(sp(0.22, 1, 0.35, 1, 10), 'matte', r.pick(SOFT), [0, 0.07, 0], [r.range(-0.2, 0.2), 0, 0]); },
  shoe(put, r) { const c = r.pick(['#1a1410', '#4a2a18', '#a02020', '#e0e0e0']); put(sp(0.1, 1.4, 0.45, 0.5, 10), 'satin', c, [0, 0.04, 0]); put(bx(0.08, 0.07, 0.08, 0.02), 'satin', c, [-0.08, 0, 0]); },
  feathers(put, r) { for (let i = 0; i < 8; i++) put(sp(0.03, 1.6, 0.12, 0.5, 6), 'matte', '#f4f0e6', [r.range(-0.3, 0.3), 0.004, r.range(-0.3, 0.3)], r() * 3); },
  paper(put, r) { for (let i = 0; i < r.int(1, 4); i++) put(sheet(0.21, 0.297, r() < 0.5 ? 0.004 : 0.015), 'matte', r.pick(['#f2f0ea', '#f2f0ea', '#efe6c8', '#d8e4ee']), [r.range(-0.15, 0.15), i * 0.003, r.range(-0.15, 0.15)], r() * 3); },
  stack(put, r) { const h = r.range(0.01, 0.06); put(bx(0.21, h, 0.297), 'matte', '#f0eee8'); if (r() < 0.5) put(bx(0.24, 0.012, 0.31), 'matte', r.pick(['#d8b878', '#3a5a8a', '#8a3a3a']), [0, h, 0], 0.15); },
  crumple(put, r) { for (let i = 0; i < r.int(1, 3); i++) put(rock(6 + r.int(0, 2)), 'matte', '#ecebe4', [r.range(-0.1, 0.1), 0.012, r.range(-0.1, 0.1)], r() * 3, 0.035); },
  books(put, r) { let y = 0; for (let i = 0; i < r.int(1, 4); i++) { const h = r.range(0.025, 0.05), w = r.range(0.15, 0.22); put(bx(0.2, 0.04, 0.26, 0.004), 'satin', r.pick(['#6a2020', '#203a5a', '#2a4a30', '#c8a060', '#303030', '#d8d0c0']), [0, y, 0], r.range(-0.3, 0.3), [w / 0.2, h / 0.04, w / 0.2]); y += h; } },
  bookrow(put, r) { let x = -0.2; while (x < 0.2) { const w = r.range(0.025, 0.05), h = r.range(0.2, 0.28); put(bx(0.04, 0.25, 0.17), 'satin', r.pick(['#6a2020', '#203a5a', '#2a4a30', '#c8a060', '#303030', '#d8d0c0', '#8a5a2a']), [x, 0, 0], 0, [w / 0.04, h / 0.25, 1]); x += w + 0.002; } },
  pen(put, r) { put(cy(0.005, 0.14, 0.005, 5), 'gloss', r.pick(['#1a1a1a', '#2040a0', '#e0b020', '#b02020']), [0.07, 0.005, 0], [0, 0, PI / 2]); },
  folder(put, r) { put(bx(0.24, 0.015, 0.31), 'matte', r.pick(['#d8b878', '#c8a868', '#4a6a9a', '#a04a3a'])); },
  binder(put, r) { for (let i = 0; i < r.int(2, 5); i++) put(bx(0.06, 0.3, 0.26, 0.004), 'satin', r.pick(['#202830', '#284878', '#802020', '#e0e0e0', '#2a6040']), [i * 0.065 - 0.12, 0, 0]); },
  stapler(put) { put(bx(0.04, 0.015, 0.14, 0.004), 'satin', '#202020'); put(bx(0.035, 0.025, 0.13, 0.008), 'gloss', '#303030', [0, 0.03, 0], [0.12, 0, 0]); },
  vase(put, r) { put(la('vase', VASE, 12), r() < 0.3 ? 'metal' : 'gloss', r.pick(['#e8e4dc', '#2a4a6a', '#c8a050', '#3a3a3a', '#a85a3a']), [0, 0, 0], 0, r.range(0.7, 1.3)); },
  flowers(put, r, o) { put(la('vase', VASE, 12), 'gloss', o.gold ? '#d8b060' : '#dfe6e6'); const c = o.colors || ['#f8f4ee', '#f0c8d0', '#f4e4c0']; for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.03 + (i / 9) * 0.1; put(sp(0.045, 1, 0.8, 1), 'matte', r.pick(c), [Math.cos(a) * d, 0.42 - d * 0.8, Math.sin(a) * d]); } put(sp(0.13, 1, 0.6, 1), 'leaf', '#3a5a2a', [0, 0.32, 0]); },
  bowl(put, r) { put(la('bowl', BOWL, 14), r() < 0.5 ? 'metal' : 'gloss', r.pick(['#c8a050', '#e8e4dc', '#404850'])); for (let i = 0; i < 4; i++) put(sp(0.04, 1, 1, 1, 10), 'satin', r.pick(['#c03020', '#e0a020', '#80a030']), [Math.cos(i * 1.6) * 0.045, 0.06, Math.sin(i * 1.6) * 0.045]); },
  candle(put, r) { const h = r.range(0.06, 0.16); put(cy(0.035, 0.1), 'satin', '#f0e8d8', [0, 0, 0], 0, [1, h / 0.1, 1]); put(sp(0.008, 1, 1.8, 1, 6), 'glow', '#ffb050', [0, h + 0.018, 0]); },
  plant(put, r) { put(cy(0.12, 0.25, 0.16, 12), r() < 0.5 ? 'gloss' : 'matte', r.pick(['#e8e4dc', '#a85a3a', '#3a3a3a', '#c8a050'])); put(blades(16, 0.6, 0.35, r.int(1, 3), 0.04), 'leaf', r.pick(['#3a6a2a', '#4a7a30', '#2e5a2a']), [0, 0.24, 0]); },
  succulent(put, r) { put(cy(0.05, 0.08, 0.06), 'matte', '#d8d0c4'); put(blades(10, 0.1, 0.07, 4, 0.018), 'leaf', '#6a8a6a', [0, 0.075, 0]); },
  toiletries(put, r) { for (let i = 0; i < 3; i++) put(cy(0.018, 0.08, 0.016, 8), 'gloss', r.pick(['#f0f0f0', '#c8a050', '#80a0a0', '#e0c0c0']), [i * 0.05, 0, r() * 0.03]); },
  remote(put) { put(bx(0.05, 0.02, 0.18, 0.008), 'satin', '#1c1c1c'); },
  magazine(put, r) { put(bx(0.21, 0.008, 0.28), 'gloss', r.pick(WARM)); put(bx(0.15, 0.002, 0.05), 'gloss', '#f8f8f8', [0, 0.008, -0.09]); },
  ashtray(put) { put(la('ash', [[0, 0], [0.06, 0], [0.07, 0.025], [0.055, 0.025], [0.05, 0.01], [0, 0.01]], 12), 'gloss', '#6a7a80'); },
  ticket(put, r) { for (let i = 0; i < r.int(1, 4); i++) put(sheet(0.065, 0.156, 0.006), 'matte', '#f4f0e4', [r.range(-0.15, 0.15), i * 0.002, r.range(-0.15, 0.15)], r() * 3); },
  bucket(put) { put(la('bucket', [[0, 0], [0.07, 0], [0.1, 0.16], [0.095, 0.16], [0.065, 0.01], [0, 0.01]], 12), 'gloss', '#b08830'); },
  // street
  wrapper(put, r) { put(rock(6 + r.int(0, 2)), 'satin', r.pick(['#e0dcd0', '#b03a30', '#d8b030', '#3a6aa0', '#c0c0c0']), [0, 0.01, 0], 0, [0.06, 0.03, 0.05]); },
  butts(put, r) { for (let i = 0; i < 6; i++) put(bx(0.03, 0.008, 0.008), 'matte', '#d8a060', [r.range(-0.2, 0.2), 0, r.range(-0.2, 0.2)], r() * 3); },
  flyer(put, r) { for (let i = 0; i < r.int(2, 6); i++) put(sheet(0.1, 0.15, 0.006), 'satin', r.pick(['#e04080', '#f0d040', '#40a0e0', '#f0f0f0', '#f07030']), [r.range(-0.5, 0.5), i * 0.002, r.range(-0.5, 0.5)], r() * 3); },
  newspaper(put) { put(sheet(0.3, 0.38, 0.03), 'matte', '#cfcabb'); put(sheet(0.28, 0.36, 0.05), 'matte', '#c4bfae', [0.05, 0.01, 0.03], 0.5); },
  bag(put, r) { put(sp(0.3, 1, 1.05, 0.9, 10), 'gloss', r.pick(['#18181a', '#1e2420', '#18181a']), [0, 0.27, 0]); put(cy(0.05, 0.1, 0.02, 6), 'gloss', '#18181a', [0, 0.56, 0]); },
  carton(put, r) { const s = r.range(0.7, 1.4); put(bx(0.45, 0.35, 0.35, 0.008), 'matte', r.pick(['#a8845a', '#9a7a54', '#b8946a']), [0, 0, 0], 0, s); put(bx(0.46, 0.004, 0.06), 'satin', '#c8b088', [0, 0.35 * s, 0], 0, [s, 1, s]); },
  crate(put, r) { const c = r.pick(['#a02a20', '#2a5a9a', '#3a7a40', '#d8a020']); put(bx(0.4, 0.03, 0.3), 'satin', c); for (const s of [-1, 1]) { put(bx(0.4, 0.26, 0.02), 'satin', c, [0, 0, s * 0.14]); put(bx(0.02, 0.26, 0.3), 'satin', c, [s * 0.19, 0, 0]); } },
  leaves(put, r) { for (let i = 0; i < 10; i++) put(sp(0.035, 1.5, 0.1, 0.8, 6), 'matte', r.pick(['#8a6a30', '#a07a38', '#6a5a2a', '#7a7a3a']), [r.range(-0.5, 0.5), 0.005, r.range(-0.5, 0.5)], [r.range(-0.2, 0.2), r() * 3, 0]); },
  weeds(put, r) { put(blades(9, 0.22, 0.14, r.int(1, 4)), 'leaf', r.pick(['#5a7a30', '#7a8a40', '#8a8048'])); },
  // desert
  rock(put, r) { const s = r.range(0.08, 0.45) * (r() < 0.1 ? 2.2 : 1); put(rock(r.int(0, 5)), 'matte', r.pick(['#8a7058', '#9a8068', '#7a6450', '#a08a70']), [0, 0.05 * s, 0], [r.range(-0.2, 0.2), r() * 6, 0], s); },
  pebbles(put, r) { for (let i = 0; i < 7; i++) put(rock(6 + i % 3), 'matte', r.pick(['#8a7864', '#a89880', '#6e6054']), [r.range(-0.4, 0.4), 0, r.range(-0.4, 0.4)], r() * 6, r.range(0.02, 0.06)); },
  shrub(put, r) { const s = r.range(0.7, 1.6); put(twigs(r.int(1, 3)), 'matte', '#7a6650', [0, 0, 0], 0, s); for (let i = 0; i < 9; i++) { const a = r() * 6.3, d = r() * 0.25 * s; put(rock(6 + i % 3), 'leaf', r.pick(['#7a7a50', '#6a7048', '#8a8458']), [Math.cos(a) * d, r.range(0.2, 0.42) * s, Math.sin(a) * d], r() * 3, 0.11 * s); } },
  brush(put, r) { put(twigs(r.int(1, 3)), 'matte', r.pick(['#8a7458', '#6e5c48']), [0, 0, 0], 0, r.range(0.6, 1.4)); },
  tuft(put, r) { put(blades(12, 0.3, 0.2, r.int(1, 4)), 'leaf', r.pick(['#a89868', '#98885a', '#8a8a58']), [0, 0, 0], 0, r.range(0.7, 1.5)); },
  grass(put, r) { put(blades(12, 0.25, 0.15, r.int(1, 4)), 'leaf', r.pick(['#4e7a2c', '#5e8a34', '#6a8a3a']), [0, 0, 0], 0, r.range(0.7, 1.4)); },
  yucca(put, r) { put(blades(22, 0.6, 0.45, 7, 0.025), 'leaf', '#6a7a58', [0, 0, 0], 0, r.range(0.7, 1.3)); },
  cactus(put, r) { const s = r.range(0.6, 1.4), g = la('cact', [[0, 0], [0.12, 0], [0.14, 0.1], [0.13, 0.4], [0.08, 0.5], [0, 0.52]], 10); put(g, 'satin', '#5a7040', [0, 0, 0], 0, s); if (r() < 0.5) put(g, 'satin', '#56703e', [0.2 * s, 0, 0.05], 0, s * 0.6); },
  stick(put, r) { put(cy(0.015, 0.6, 0.008, 5), 'matte', '#6e5c48', [0.3, 0.015, 0], [0, 0, PI / 2], r.range(0.6, 1.4)); },
  // wedding & garden
  petals(put, r) { for (let i = 0; i < 16; i++) put(sp(0.018, 1.2, 0.15, 1, 6), 'matte', r.pick(['#fbf6f0', '#f4d0d6', '#f8e8e0', '#e8a8b4']), [r.range(-0.4, 0.4), 0.004, r.range(-0.4, 0.4)], r() * 3); },
  gift(put, r) { const s = r.range(0.6, 1.3), c = r.pick(['#f0ece4', '#c8d0d8', '#e8c8c8', '#c8b088']); put(bx(0.3, 0.2, 0.25, 0.005), 'satin', c, [0, 0, 0], 0, s); put(bx(0.305, 0.205, 0.04), 'gloss', '#c8a050', [0, 0, 0], 0, s); put(bx(0.04, 0.205, 0.255), 'gloss', '#c8a050', [0, 0, 0], 0, s); },
  lantern(put) { put(bx(0.16, 0.02, 0.16), 'metal', '#b89858'); put(cy(0.04, 0.1), 'satin', '#f4ecdc', [0, 0.02, 0]); put(sp(0.012, 1, 1.6, 1, 6), 'glow', '#ffb050', [0, 0.14, 0]); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) put(bx(0.012, 0.26, 0.012), 'metal', '#b89858', [x * 0.07, 0.02, z * 0.07]); put(cy(0.12, 0.08, 0.01, 4), 'metal', '#b89858', [0, 0.28, 0], PI / 4); },
  blooms(put, r) { put(blades(8, 0.3, 0.12, 2), 'leaf', '#4a7a2c'); const c = r.pick(['#f0f0f0', '#e8c040', '#d85a7a', '#a070c0', '#f08040']); for (let i = 0; i < 6; i++) put(sp(0.03, 1, 0.6, 1, 6), 'matte', c, [r.range(-0.1, 0.1), r.range(0.2, 0.32), r.range(-0.1, 0.1)]); },
  // garage & works
  tyre(put, r) { const n = r() < 0.4 ? r.int(2, 3) : 1; for (let i = 0; i < n; i++) put(memo('tyre', () => geo.torus(0.24, 0.1, 16, { sides: 8 }).rotateX(PI / 2)), 'matte', '#1c1c1c', [r.range(-0.03, 0.03), 0.1 + i * 0.19, 0]); },
  drum(put, r) { const c = r.pick(['#2a4a7a', '#8a2a20', '#4a5a4a', '#6a6a6a']); put(la('drum', [[0, 0], [0.29, 0], [0.29, 0.28], [0.3, 0.3], [0.29, 0.32], [0.29, 0.58], [0.3, 0.6], [0.29, 0.62], [0.29, 0.88], [0.27, 0.88], [0.27, 0.86], [0, 0.86]], 14), 'satin', c); },
  pail(put, r) { put(la('pail', [[0, 0], [0.12, 0], [0.15, 0.3], [0.14, 0.3], [0.11, 0.02], [0, 0.02]], 12), 'satin', r.pick(['#d86a20', '#e0e0e0', '#707880', '#c8a020'])); },
  oilcan(put, r) { put(bx(0.1, 0.24, 0.18, 0.015), 'gloss', r.pick(['#c8a020', '#202020', '#a02020', '#2050a0'])); put(cy(0.02, 0.03), 'satin', '#e0e0e0', [0, 0.24, 0.05]); },
  toolbox(put) { put(bx(0.5, 0.22, 0.24, 0.01), 'gloss', '#a82020'); put(bx(0.3, 0.02, 0.03), 'metal', '#b0b0b0', [0, 0.25, 0]); },
  wrench(put, r) { put(bx(0.25, 0.012, 0.03), 'metal', '#a8a8a8'); put(cy(0.03, 0.014, 0.03, 6), 'metal', '#a8a8a8', [0.13, 0, 0]); if (r() < 0.5) put(bx(0.3, 0.03, 0.03), 'matte', '#8a6a40', [0, 0, 0.15], 0.6); },
  pallet(put) { for (let i = 0; i < 6; i++) put(bx(1.2, 0.022, 0.12), 'matte', '#a08868', [0, 0.12, -0.44 + i * 0.176]); for (let i = -1; i <= 1; i++) put(bx(0.08, 0.12, 1), 'matte', '#8a7458', [i * 0.55, 0, 0]); },
  planks(put, r) { for (let i = 0; i < r.int(2, 5); i++) put(bx(1.6, 0.04, 0.14), 'matte', r.pick(['#a08868', '#8a7458', '#b09a78']), [r.range(-0.1, 0.1), i * 0.04, r.range(-0.2, 0.2)], r.range(-0.3, 0.3)); },
  bricks(put, r) { for (let i = 0; i < r.int(3, 7); i++) put(bx(0.2, 0.065, 0.1, 0.006), 'matte', r.pick(['#8a4a38', '#9a5a44', '#7a6a60']), [r.range(-0.3, 0.3), i > 4 ? 0.065 : 0, r.range(-0.3, 0.3)], r() * 3); },
  rubble(put, r) { for (let i = 0; i < 8; i++) put(rock(i % 6), 'matte', r.pick(['#8a8680', '#9a948a', '#7a7068']), [r.range(-0.4, 0.4), 0.01, r.range(-0.4, 0.4)], r() * 6, r.range(0.04, 0.14)); },
  pipe(put, r) { for (let i = 0; i < 3; i++) put(cy(0.05, 1.5, 0.05, 8), 'metal', '#8a8c8e', [0.75, 0.05 + (i === 2 ? 0.085 : 0), i === 2 ? 0.05 : i * 0.1], [0, 0, PI / 2]); },
  rag(put, r) { put(lump(2), 'matte', r.pick(['#8a2a20', '#6a6458', '#3a4a6a']), [0, 0, 0], 0, 0.35); },
  cone(put) { put(bx(0.36, 0.03, 0.36), 'matte', '#d85a18'); put(cy(0.14, 0.6, 0.025, 12), 'satin', '#e8621a', [0, 0.03, 0]); put(cy(0.098, 0.1, 0.079, 12), 'satin', '#eeeeee', [0, 0.26, 0]); },
  hubcap(put) { put(la('hub', [[0.2, 0], [0.19, 0.03], [0.1, 0.05], [0, 0.055]], 14), 'metal', '#c0c0c0'); },
};

// theme: { per: pieces per square metre, max, items: { piece: weight }, big: { piece: weight } placed sparsely at edges, decals, tidy, clump }
export const THEMES = {
  party_mess: { per: 2.2, max: 260, clump: 0.6, items: { beer: 6, bottle: 3, can: 4, cup: 6, glass: 2, flute: 2, confetti: 4, streamer: 2, cards: 2, chips: 2, cash: 1, cloth: 2, cushion: 1, shoe: 0.7, pizza: 0.7, slice: 1, feathers: 1.5, balloon: 1, plate: 1 }, decals: { spill: 2, wine: 2, stain: 2, confetti: 2 } },
  hotel: { per: 0.5, max: 40, tidy: true, edge: 0.7, items: { vase: 2, books: 3, bowl: 2, candle: 2, flowers: 1.5, towel: 1, magazine: 2, plant: 1, flute: 1, toiletries: 1 }, decals: {} },
  casino: { per: 0.8, max: 120, clump: 0.4, items: { chips: 5, chipstack: 3, ticket: 5, cards: 1.5, glass: 2, dice: 1, cash: 0.7, ashtray: 1, bucket: 0.6, cup: 1 }, decals: { stain: 1, chips_scatter: 0.5 } },
  street: { per: 0.25, max: 220, clump: 0.6, edge: 0.5, items: { wrapper: 5, crumple: 4, flyer: 3, can: 2, cup: 2, butts: 3, newspaper: 1, leaves: 2, weeds: 1.5, bottle: 0.5 }, big: { bag: 2, carton: 2, crate: 1 }, decals: { oil: 2, gum: 3, crack: 2, stain: 2, litter: 2, patch: 1, manhole: 0.4 } },
  desert: { per: 0.12, max: 320, clump: 0.5, items: { rock: 4, pebbles: 4, shrub: 3, brush: 2, tuft: 4, yucca: 0.6, cactus: 0.5, stick: 1 }, decals: { sand_drift: 2, crack2: 1, tracks: 0.5 } },
  office: { per: 1.2, max: 60, tidy: true, items: { stack: 4, folder: 4, paper: 2, pen: 4, mug: 3, binder: 1.5, stapler: 1, books: 1, succulent: 1, crumple: 0.5 }, decals: { coffee: 0.5, ring: 1 } },
  home: { per: 0.7, max: 60, tidy: true, items: { books: 3, bookrow: 1, magazine: 3, mug: 2, remote: 1.5, vase: 1.5, bowl: 1, candle: 1.5, plant: 1, cushion: 1, shoe: 1, cloth: 0.5, succulent: 1 }, decals: {} },
  wedding: { per: 0.8, max: 160, tidy: true, clump: 0.3, items: { petals: 8, candle: 2, flowers: 1.5, lantern: 1.5, flute: 1.5, gift: 0.7 }, decals: { petals: 3 } },
  garage: { per: 0.35, max: 90, edge: 0.6, clump: 0.5, items: { oilcan: 3, wrench: 3, rag: 3, pail: 2, hubcap: 1, can: 1, bricks: 1 }, big: { tyre: 3, drum: 2, toolbox: 1, carton: 2, pallet: 1 }, decals: { oil: 4, skid: 1, stain: 2, crack: 1 } },
  garden: { per: 0.5, max: 300, clump: 0.5, items: { grass: 5, blooms: 3, leaves: 1, pebbles: 1, rock: 0.5 }, decals: { leaves: 1 } },
  construction: { per: 0.2, max: 120, clump: 0.6, items: { rubble: 4, bricks: 3, planks: 1.5, pail: 1, cone: 1, pipe: 0.7 }, big: { pallet: 2, drum: 1 }, decals: { dirt: 3, dust: 2, tracks: 1 } },
  bar: { per: 3, max: 60, tidy: true, items: { bottle: 6, glass: 4, beer: 2, flute: 1 }, decals: { ring: 1 } },
  table: { per: 4, max: 30, tidy: true, items: { plate: 3, glass: 3, mug: 1, bowl: 1, candle: 1, bottle: 0.5 }, decals: {} },
  roof: { per: 0.08, max: 80, clump: 0.5, items: { pebbles: 4, rubble: 1, can: 1, crumple: 1, pail: 0.5, pipe: 0.4, leaves: 1 }, decals: { stain: 3, crack: 2, patch: 2, dirt: 2 } },
  litter: { per: 0.6, max: 200, clump: 0.5, items: { wrapper: 4, crumple: 4, can: 2, cup: 2, paper: 2, flyer: 1 }, decals: { litter: 1, stain: 1 } },
};
const ALIAS = { party: 'party_mess', mess: 'party_mess', wreck: 'party_mess', lobby: 'hotel', villa: 'hotel', city: 'street', sidewalk: 'street', road: 'street', impound: 'garage', junk: 'garage', industrial: 'garage', yard: 'garden', park: 'garden', lawn: 'garden', apartment: 'home', house: 'home', police: 'office', trash: 'litter' };
export const CLUTTER_PIECES = Object.keys(PIECES);

const pickW = (r, items) => { let t = 0; for (const k in items) t += items[k]; let v = r() * t; for (const k in items) if ((v -= items[k]) <= 0) return k; return Object.keys(items)[0]; };

export class Clutter {
  constructor(R, mats) { this.R = R; this.mats = mats; this.groups = []; this.fin = {}; }
  finish(f) {
    if (this.fin[f]) return this.fin[f];
    const [roughness, metalness] = FINISH[f];
    let m;
    if (f === 'glow') m = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(4, 3, 2.2) });
    else {
      m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness, side: f === 'leaf' || f === 'matte' ? THREE.DoubleSide : THREE.FrontSide });
      if (f === 'leaf') this.mats.treat(m, { kind: 'plant', scatter: 0.5, trans: 0.5, wear: 0, dirt: 0.2, edges: false });
      else this.mats.treat(m, { kind: f === 'metal' ? 'metal' : f === 'matte' ? 'plain' : 'plastic', wear: 0.3, dirt: 0.4, edges: false });
    }
    m.name = 'clutter-' + f; return (this.fin[f] = m);
  }

  // area: [x0, z0, x1, z1] or a list of [x, y, z] points.
  // p: { density, count, max, avoid: [[x,z,r] | [x0,z0,x1,z1]], seed, y | y(x,z), scale, only: [pieces], items, exclude, decals, edge, solids, parent, shadow }
  add(theme, area, p = {}) {
    const R = this.R, T = THEMES[theme] || THEMES[ALIAS[theme]] || (PIECES[theme] ? { per: 1, max: 200, items: { [theme]: 1 }, decals: {} } : null);
    const group = new THREE.Group(); group.name = 'clutter:' + theme;
    const handle = { obj: group, count: 0, remove: () => this.drop(group) };
    if (!T || !area) { if (!T) console.warn(`render: unknown clutter theme "${theme}"`); return handle; }
    const r = random(typeof p.seed === 'string' ? hash(p.seed) : p.seed ?? hash(theme + JSON.stringify(area)));
    const points = Array.isArray(area[0]) ? area : null;
    let [x0, z0, x1, z1] = points ? [0, 0, 1, 1] : area; if (x1 < x0) [x0, x1] = [x1, x0]; if (z1 < z0) [z0, z1] = [z1, z0];
    const W = x1 - x0, D = z1 - z0, A = W * D, q = R.q.clutter ?? 1;
    const items = { ...(p.items || (p.only ? Object.fromEntries([].concat(p.only).map(k => [k, 1])) : T.items)) };
    for (const k of p.exclude || []) delete items[k];
    for (const k in items) if (!PIECES[k]) delete items[k];
    const n = points ? points.length : Math.round(Math.min(p.max ?? T.max, p.count ?? A * T.per * (p.density ?? 1)) * (p.count && p.exact ? 1 : q));
    const fl = R.placeDef?.floor || 0, baseY = typeof p.y === 'number' ? p.y : fl, yAt = typeof p.y === 'function' ? p.y : () => baseY;
    const avoid = p.avoid || [];
    const solids = p.solids === false || baseY > fl + 0.2 ? [] : (p.solids || R.placeDef?.solids || []).filter(s => !s.ghost && (s.box || s.post));
    const free = (x, z, pad = 0.1) => {
      for (const a of avoid) {
        if (Array.isArray(a)) { if (a.length === 4) { if (x > a[0] - pad && x < a[2] + pad && z > a[1] - pad && z < a[3] + pad) return false; } else if (Math.hypot(x - a[0], z - a[1]) < (a[2] ?? 1) + pad) return false; }
        else if (a && Math.hypot(x - (a.x ?? a.pos?.[0]), z - (a.z ?? a.pos?.[2])) < (a.r ?? 1) + pad) return false;
      }
      for (const s of solids) {
        if (s.post) { if (Math.hypot(x - s.post[0], z - s.post[2]) < s.post[3] + pad) return false; continue; }
        const [cx, cy_, cz, sx, sy, sz] = s.box; if (cy_ - sy / 2 > baseY + 0.5 || cy_ + sy / 2 < baseY + 0.05) continue;
        const c = Math.cos(s.turn || 0), sn = Math.sin(s.turn || 0), dx = x - cx, dz = z - cz;
        if (Math.abs(dx * c - dz * sn) < sx / 2 + pad && Math.abs(dx * sn + dz * c) < sz / 2 + pad) return false;
      }
      return true;
    };
    const edge = p.edge ?? T.edge ?? 0, clump = p.clump ?? T.clump ?? 0;
    const centres = Array.from({ length: Math.max(1, Math.round(n / 8)) }, () => [r.range(x0, x1), r.range(z0, z1)]);
    const spot = (pad, e = edge) => {
      for (let tries = 0; tries < 8; tries++) {
        let x = r.range(x0, x1), z = r.range(z0, z1);
        if (r() < e) { const inset = Math.min(W, D) * 0.12 * r() + pad; const s = r.int(0, 3); if (s === 0) x = x0 + inset; else if (s === 1) x = x1 - inset; else if (s === 2) z = z0 + inset; else z = z1 - inset; }
        else if (r() < clump) { const c = r.pick(centres), s = Math.min(1.5, Math.sqrt(A / centres.length) * 0.4); x = Math.min(x1, Math.max(x0, c[0] + (r() + r() - 1) * s)); z = Math.min(z1, Math.max(z0, c[1] + (r() + r() - 1) * s)); }
        if (free(x, z, pad)) return [x, z];
      }
      return null;
    };

    // chunked so that long areas still cull
    const bins = new Map(), CH = 40, col = new THREE.Color();
    const o = { tidy: p.tidy ?? !!T.tidy, colors: p.colors };
    const emit = (kind, x, y, z) => {
      const M = geo.matrix([x, y, z], p.turn ?? r() * PI * 2, (p.scale ?? 1) * (o.tidy ? 1 : r.range(0.9, 1.1)));
      const ck = `${Math.floor(x / CH)},${Math.floor(z / CH)}`;
      PIECES[kind]((g, f, c, pos = [0, 0, 0], rot = 0, s = 1) => {
        const key = ck + f; let b = bins.get(key); if (!b) bins.set(key, b = { f, B: new geo.Builder() });
        col.set(c); const v = r.range(0.92, 1.05);
        b.B.add(g, new THREE.Matrix4().multiplyMatrices(M, geo.matrix(pos, rot, s)), [col.r * v, col.g * v, col.b * v]);
      }, r, o);
      handle.count++;
    };
    if (Object.keys(items).length) for (let i = 0; i < n; i++) {
      const kind = pickW(r, items);
      if (points) { const a = points[i]; emit(kind, a[0], a.length > 2 ? a[1] : yAt(a[0], a[1]), a.length > 2 ? a[2] : a[1]); continue; }
      const s = spot(0.08); if (s) emit(kind, s[0], yAt(s[0], s[1]), s[1]);
    }
    if (T.big && !points && !p.only && !p.items && p.big !== false) {
      const nb = Math.round(Math.min(14, A / 25 * (p.density ?? 1) + (A > 12 ? 1 : 0)) * Math.max(q, 0.5));
      for (let i = 0; i < nb; i++) { const s = spot(0.6, 0.9); if (s) emit(pickW(r, T.big), s[0], yAt(s[0], s[1]), s[1]); }
    }
    for (const { f, B } of bins.values()) {
      const m = new THREE.Mesh(B.build(), this.finish(f)); m.receiveShadow = true; m.castShadow = p.shadow ?? (R.q.detail >= 2 && f !== 'glow'); m.userData.hgIgnore = true; m.matrixAutoUpdate = false; group.add(m);
    }
    group.userData.decals = [];
    if (!points && p.decals !== false && T.decals && Object.keys(T.decals).length && typeof p.y !== 'function' && !p.only) {
      const nd = Math.round(Math.min(40, A * 0.08 * (p.density ?? 1) + 1) * Math.max(q, 0.4));
      for (let i = 0; i < nd; i++) { const s = spot(0.3, 0); if (s) group.userData.decals.push(R.decal(pickW(r, T.decals), [s[0], baseY, s[1]], [0, 1, 0], { opacity: r.range(0.5, 0.9) })); }
    }
    (p.parent || R.root || R.scene).add(group); this.groups.push(group);
    return handle;
  }
  flush() {}
  drop(g) { const i = this.groups.indexOf(g); if (i < 0) return; this.groups.splice(i, 1); g.removeFromParent(); for (const m of g.children) m.geometry.dispose(); for (const d of g.userData.decals || []) d?.remove(); }
  clear() { for (const g of [...this.groups]) this.drop(g); }
}

// Procedural dressing for every place: decals on floors and walls, and small loose things gathered where they would collect.
// Nothing here collides, and the same place is always dressed the same way.
import * as THREE from 'three';
import { Geo } from './geo.js';
import { mat, surface, lib, setOf, albedo } from './materials.js';
import { loadTex } from './assets.js';
import { spans } from '../../core/layout.js';
import { MODELS } from '../../core/models.js';
import { rng, hashStr, clamp } from '../../core/util.js';

const DECALS = ['crack', 'stain', 'oil', 'drips', 'moss', 'scorch', 'leaves', 'manhole', 'grate', 'hazard', 'arrow', 'scuffs', 'tag', 'poster', 'rune', 'papers'];
const D = Object.fromEntries(DECALS.map((k, i) => [k, i]));
const GLOSS = { oil: 0.15, stain: 0.6, manhole: 0.5, grate: 0.5, drips: 0.5 };

let atlas = null, dmat = null;
export async function loadDecals() { atlas ||= await loadTex('decals.webp', { srgb: true }); }

function decalMat() {
  if (dmat) return dmat;
  dmat = new THREE.MeshStandardMaterial({ map: atlas, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  return surface(dmat, 'decal', sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aDec; varying vec2 vDec;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDec = aDec;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vDec;')
      .replace('#include <map_fragment>', `#include <map_fragment>
diffuseColor.a *= vDec.x * (1.0 - smoothstep(45.0 * uReach, 70.0 * uReach, length(vViewPosition)));
if (diffuseColor.a < 0.01) discard;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vDec.y;')
      .replace('#include <fog_fragment>', '{ vec4 fg = atmosFog(vFogW, cameraPosition); gl_FragColor.rgb = mix(gl_FragColor.rgb, fg.rgb, fg.a); }');
  });
}

class Decals {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.d = []; this.i = []; }
  /** at(u, v) -> [x, y, z] for u, v in -0.5..0.5, v up the picture. */
  add(kind, at, n, { a = 1, c = [1, 1, 1], seg = 1 } = {}) {
    const id = D[kind], b = this.p.length / 3, e = 0.004;
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const u = i / seg, v = j / seg;
      this.p.push(...at(u - 0.5, v - 0.5)); this.n.push(...n); this.c.push(...c); this.d.push(a, GLOSS[kind] ?? 0.85);
      this.uv.push((id % 4 + e + u * (1 - 2 * e)) / 4, (Math.floor(id / 4) + e + (1 - v) * (1 - 2 * e)) / 4);
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const q = b + j * (seg + 1) + i; this.i.push(q, q + 1, q + seg + 2, q, q + seg + 2, q + seg + 1); }
  }
  floor(kind, x, z, s, rot, h, o = {}) {
    const c = Math.cos(rot) * s, n = Math.sin(rot) * s, lift = o.lift ?? 0.012;
    this.add(kind, (u, v) => { const px = x + u * c - v * n, pz = z - u * n - v * c; return [px, h(px, pz) + lift, pz]; }, [0, 1, 0], o);
  }
  /** On a wall facing along angle `a`. */
  wall(kind, x, y, z, a, w, h, o = {}) {
    const nx = Math.sin(a), nz = Math.cos(a);
    this.add(kind, (u, v) => [x + nz * u * w + nx * 0.012, y + v * h, z - nx * u * w + nz * 0.012], [nx, 0, nz], o);
  }
  build() {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aDec', new THREE.Float32BufferAttribute(this.d, 2)); g.setIndex(this.i); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, decalMat()); m.receiveShadow = true; m.renderOrder = 1; m.matrixAutoUpdate = false; return m;
  }
}

// ---------------------------------------------------------------- loose things, written in the prop vertex format
const hex = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
class Bits extends Geo {
  constructor() { super(1); this.q = []; this.gr = []; this.prm = [0.8, 0, 0, 1]; this.kind = 0; this.base = 0; this.tall = 0.2; }
  as(col, rough = 0.8, metal = 0, kind = 0, glow = 0) { this.col = typeof col === 'string' ? hex(col) : col; this.prm = [rough, metal, glow, 1]; this.kind = kind; return this; }
  vert(x, y, z, nx, ny, nz, u, v, s = 1) {
    const i = super.vert(x, y, z, nx, ny, nz, u, v, 1), h = clamp((this.p[i * 3 + 1] - this.base) / this.tall, 0, 1);
    this.q.push(this.prm[0], this.prm[1], this.prm[2], 0.55 + 0.45 * h); this.gr.push(this.kind, 0); return i;
  }
  build() {
    const g = super.build(); g.deleteAttribute('uv');
    g.setAttribute('aPrm', new THREE.Float32BufferAttribute(this.q, 4)); g.setAttribute('aGrain', new THREE.BufferAttribute(new Uint8Array(this.gr), 2)); return g;
  }
}
const lump = new THREE.IcosahedronGeometry(1, 0);
const shade = (c, k) => c.map(v => v * k);
const vary = (R, c, a = 0.25) => shade(c, 1 + R.range(-a, a));

// Each draws one thing at the origin of the current frame. ctx.stone is the local stone colour.
const THINGS = {
  pebble(G, R, ctx) { const n = 2 + R.int(4); for (let i = 0; i < n; i++) { const s = R.range(0.04, 0.13); G.as(vary(R, ctx.stone), 0.85, 0, 3); G.push(R.range(-0.3, 0.3), s * 0.25, R.range(-0.3, 0.3), R() * 6, R(), 0, [s * 1.3, s * 0.7, s]); G.add(lump); G.pop(); } },
  stone(G, R, ctx) { const s = R.range(0.15, 0.3); G.as(vary(R, ctx.stone), 0.9, 0, 3); G.push(0, s * 0.3, 0, R() * 6, 0.3, 0.2, [s * 1.3, s * 0.75, s]); G.add(lump); G.pop(); },
  rubble(G, R, ctx) { const n = 3 + R.int(4); for (let i = 0; i < n; i++) { const s = R.range(0.06, 0.2); G.as(vary(R, ctx.wall || ctx.stone), 0.9, 0, 3); G.push(R.range(-0.35, 0.35), 0, R.range(-0.25, 0.25), R() * 6, R.range(-0.3, 0.3), R.range(-0.3, 0.3)); G.box(0, -s * 0.2, 0, s * 1.4, s * 0.8, s); G.pop(); } },
  bricks(G, R) { for (let i = 0; i < 4; i++) { G.as(vary(R, hex('#7a3a28')), 0.9, 0, 3); G.push(R.range(-0.3, 0.3), i === 3 ? 0.07 : 0, R.range(-0.2, 0.2), R() * 6); G.box(0, 0, 0, 0.22, 0.07, 0.1); G.pop(); } },
  sticks(G, R) { for (let i = 0; i < 3; i++) { const a = R() * 6, l = R.range(0.3, 0.8), x = R.range(-0.2, 0.2), z = R.range(-0.2, 0.2), dx = Math.cos(a) * l / 2, dz = Math.sin(a) * l / 2; G.as(vary(R, hex('#4a3826')), 0.9, 0, 1); G.tube([[x - dx, 0.02, z - dz], [x + dz * 0.15, 0.04, z - dx * 0.15], [x + dx, 0.02, z + dz]], u => 0.022 - u * 0.012, 4); } },
  log(G, R) { const l = R.range(0.8, 1.6), r = R.range(0.08, 0.14); G.as(vary(R, hex('#4a3a2a')), 0.95, 0, 1); G.tube([[-l / 2, r * 0.8, 0], [0, r, 0.05], [l / 2, r * 0.7, 0]], u => r * (1 - u * 0.3), 7); G.tube([[0, r, 0.05], [0.3, r * 2.2, 0.3]], u => 0.03 - u * 0.02, 4); },
  shrooms(G, R) { const c = hex(R.pick(['#a8402a', '#c8a878', '#8a6a4a'])); for (let i = 0; i < 4; i++) { const x = R.range(-0.15, 0.15), z = R.range(-0.15, 0.15), h = R.range(0.05, 0.13); G.as('#d8ccb0', 0.7); G.cyl(x, 0, z, 0.012, 0.01, h, 5, { open: true }); G.as(vary(R, c, 0.15), 0.5); G.lathe([[h * 0.45, h * 0.9], [h * 0.3, h * 1.2], [0, h * 1.3]], 7, 0, 6.2832, { x, z, smooth: true }); } },
  can(G, R) { for (let i = 0; i < 1 + R.int(3); i++) { G.as(R.pick(['#a02020', '#2050a0', '#308040', '#b0b0b0', '#c08020']), 0.35, 0.7, 2); const lie = R() < 0.7; G.push(R.range(-0.25, 0.25), lie ? 0.033 : 0, R.range(-0.25, 0.25), R() * 6, lie ? Math.PI / 2 : 0); G.cyl(0, 0, 0, 0.033, 0.033, 0.12, 7); G.pop(); } },
  bottle(G, R) { G.as(R.pick(['#2a4a20', '#4a2a10', '#8098a0']), 0.12, 0.3); G.push(0, 0.04, 0, R() * 6, Math.PI / 2); G.lathe([[0.04, 0], [0.04, 0.16], [0.015, 0.22], [0.015, 0.28], [0, 0.28]], 7); G.pop(); },
  cup(G, R) { G.as(R.pick(['#d8d0c0', '#b03030', '#3050a0']), 0.6); const lie = R() < 0.6; G.push(0, lie ? 0.04 : 0, 0, R() * 6, lie ? 1.45 : 0); G.lathe([[0, 0], [0.03, 0], [0.045, 0.13]], 8); G.lathe([[0.043, 0.13], [0.028, 0.005]], 8); G.pop(); },
  paper(G, R) { for (let i = 0; i < 2 + R.int(3); i++) { const s = R.range(0.03, 0.05); G.as(vary(R, hex('#c8c4b8'), 0.1), 0.9); G.push(R.range(-0.3, 0.3), s * 0.8, R.range(-0.3, 0.3), R() * 6, R() * 3, 0, s); G.add(lump); G.pop(); } },
  sheet(G, R) { for (let i = 0; i < 3; i++) { G.as(vary(R, hex('#c0bcae'), 0.1), 0.9); G.push(R.range(-0.3, 0.3), 0.004 + i * 0.003, R.range(-0.3, 0.3), R() * 6); G.quad([-0.1, 0, 0.14], [0.1, 0, 0.14], [0.1, 0.01, -0.14], [-0.1, 0, -0.14]); G.pop(); } },
  books(G, R) { let y = 0; for (let i = 0, n = 2 + R.int(4); i < n; i++) { const h = R.range(0.03, 0.06); G.push(R.range(-0.02, 0.02), y, 0, R.range(-0.4, 0.4)); G.as(R.pick(['#6a1c1c', '#1c3460', '#24502a', '#7a5a1c', '#3e2448']), 0.6, 0, 5); G.box(0, 0, 0, 0.24, h, 0.17); G.as('#c8bca0', 0.9); G.box(0.006, h * 0.15, 0.004, 0.235, h * 0.7, 0.165); G.pop(); y += h; } },
  carton(G, R) { const s = R.range(0.25, 0.45); G.as(vary(R, hex('#8a6a48'), 0.15), 0.9, 0, 7); G.box(0, 0, 0, s * 1.2, s * 0.8, s); G.as('#a89878', 0.5); G.box(0, s * 0.8, 0, s * 1.21, 0.004, 0.05); },
  bag(G, R) { const s = R.range(0.2, 0.3); G.as(R.pick(['#18181a', '#1e2a22', '#20242c']), 0.35); G.lathe([[s * 0.7, 0], [s, s * 0.5], [s * 0.8, s * 1.2], [s * 0.15, s * 1.6], [s * 0.25, s * 1.8], [0, s * 1.85]], 8, 0, 6.2832, { smooth: true }); },
  plank(G, R) { for (let i = 0; i < 2; i++) { G.as(vary(R, hex('#6a5440')), 0.9, 0, 1); G.push(R.range(-0.2, 0.2), i * 0.03, R.range(-0.2, 0.2), R.range(-0.6, 0.6)); G.box(0, 0, 0, R.range(0.7, 1.3), 0.03, 0.14); G.pop(); } },
  scrap(G, R) { for (let i = 0; i < 3; i++) { G.as(vary(R, hex(R.pick(['#6a3a22', '#55585c', '#4a4038']))), 0.7, 0.5, 6); G.push(R.range(-0.4, 0.4), 0.02, R.range(-0.4, 0.4), R() * 6, R.range(-0.25, 0.25), R.range(-0.2, 0.2)); if (i) G.box(0, 0, 0, R.range(0.3, 0.7), 0.015, R.range(0.2, 0.5), { bottom: true }); else G.tube([[-0.5, 0.03, 0], [0.5, 0.03, 0]], 0.035, 6); G.pop(); } },
  tyre(G) { G.as('#161616', 0.9); G.lathe([[0.18, 0], [0.3, 0], [0.33, 0.05], [0.33, 0.15], [0.3, 0.2], [0.18, 0.2], [0.18, 0]], 12); },
  cable(G, R) { const pts = []; let x = -0.8, z = 0, a = 0; for (let i = 0; i < 10; i++) { pts.push([x, 0.015, z]); a += R.range(-0.7, 0.7); x += Math.cos(a) * 0.2; z += Math.sin(a) * 0.2; } G.as(R.pick(['#151515', '#151515', '#803018', '#1c3a70']), 0.5); G.tube(pts, 0.015, 4); },
  bone(G, R) { for (let i = 0; i < 3; i++) { G.as(vary(R, hex('#b8ac90'), 0.1), 0.7); G.push(R.range(-0.3, 0.3), 0.025, R.range(-0.3, 0.3), R() * 6); const l = R.range(0.15, 0.25); G.tube([[-l, 0, 0], [-l * 0.8, 0, 0], [l * 0.8, 0, 0], [l, 0, 0]], u => (u === 0 || u === 1 ? 0.03 : 0.016), 5); G.pop(); } },
  shards(G, R) { const c = hex(R.pick(['#8a4a2a', '#6a5a48'])); for (let i = 0; i < 6; i++) { G.as(vary(R, c, 0.15), 0.8, 0, 3); G.push(R.range(-0.3, 0.3), 0, R.range(-0.3, 0.3), R() * 6, R.range(-0.4, 0.4)); G.box(0, 0, 0, R.range(0.05, 0.12), 0.015, R.range(0.05, 0.1)); G.pop(); } },
  pot(G, R) { const s = R.range(0.7, 1.2); G.as(vary(R, hex('#8a5234'), 0.15), 0.8, 0, 3); G.lathe([[0.08, 0], [0.16, 0.12], [0.15, 0.24], [0.07, 0.32], [0.09, 0.37], [0.06, 0.36]].map(([r, y]) => [r * s, y * s]), 10, 0, 6.2832, { smooth: true }); },
  candles(G, R) { for (let i = 0; i < 3; i++) { const x = R.range(-0.12, 0.12), z = R.range(-0.12, 0.12), h = R.range(0.06, 0.2); G.as('#d8ccb0', 0.5); G.cyl(x, 0, z, 0.025, 0.025, h, 6); G.as('#ffb050', 0.5, 0, 0, 0.6); G.lathe([[0.012, h + 0.01], [0, h + 0.06]], 5, 0, 6.2832, { x, z }); } },
  coins(G, R) { for (let i = 0; i < 9; i++) { G.as('#e0b050', 0.3, 1, 2); G.cyl(R.range(-0.3, 0.3), i * 0.001, R.range(-0.3, 0.3), 0.025, 0.025, 0.006, 6); } },
  crystal(G, R) { for (let i = 0; i < 4; i++) { G.as('#60a0ff', 0.2, 0, 0, 0.12); G.push(R.range(-0.1, 0.1), -0.02, R.range(-0.1, 0.1), R() * 6, R.range(-0.6, 0.6)); G.lathe([[0.04, 0], [0.04, 0.12], [0, 0.2 + R() * 0.1]], 5); G.pop(); } },
  cone(G) { G.as('#c8501a', 0.5); G.box(0, 0, 0, 0.34, 0.03, 0.34); G.lathe([[0.13, 0.03], [0.03, 0.6], [0, 0.6]], 10); G.as('#d8d8d8', 0.4); G.lathe([[0.098, 0.22], [0.078, 0.34]], 10); },
  drift(G, R) { const s = R.range(0.4, 0.9); G.as([0.8, 0.83, 0.88], 0.8); G.push(0, -0.03, 0, 0, 0, 0, [s * 1.6, s * 0.28, s]); G.lathe([[1, -0.1], [0.7, 0.5], [0.35, 0.85], [0, 1]], 10, 0, 6.2832, { smooth: true }); G.pop(); },
  cart(G, R) { for (let i = 0; i < 3; i++) { G.push(R.range(-0.15, 0.15), i * 0.025, R.range(-0.1, 0.1), R() * 3); G.as('#1a1a1a', 0.5); G.box(0, 0, 0, 0.09, 0.024, 0.11); G.as(R.pick(['#c03030', '#3060c0', '#d0a020']), 0.5); G.box(0, 0.024, 0, 0.07, 0.002, 0.07); G.pop(); } },
  sword(G, R) { G.push(0, 0, 0, R() * 6, R.range(-0.4, 0.4), 0.2); G.as('#8a8c90', 0.45, 1, 2); G.box(0, -0.2, 0, 0.06, 0.8, 0.012); G.as('#5a4a30', 0.5, 0.8, 2); G.box(0, 0.6, 0, 0.24, 0.03, 0.04); G.as('#2a1a10', 0.7); G.box(0, 0.63, 0, 0.035, 0.18, 0.035); G.pop(); },
  ember(G, R) { for (let i = 0; i < 4; i++) { const s = R.range(0.04, 0.1); G.as(i ? '#1c1a18' : '#ff6020', 0.9, 0, 0, i ? 0 : 0.3); G.push(R.range(-0.3, 0.3), 0.02, R.range(-0.3, 0.3), R() * 6, 0, 0, [s, s * 0.6, s]); G.add(lump); G.pop(); } },
};

// What gathers where. floor/wall: decals; edge: things along walls; open: things out in the open; k: density.
const THEMES = {
  wild: { floor: ['leaves', 'moss', 'stain'], edge: ['pebble', 'sticks', 'stone'], open: ['pebble', 'sticks', 'shrooms', 'log', 'stone'], k: 1 },
  park: { floor: ['leaves', 'moss'], edge: ['pebble'], open: ['pebble', 'sticks', 'stone'], k: 0.6 },
  autumn: { floor: ['leaves', 'leaves', 'stain'], edge: ['sticks', 'pebble'], open: ['sticks', 'pebble'], road: ['crack', 'oil', 'leaves', 'manhole'], k: 0.8 },
  junk: { floor: ['oil', 'stain', 'scorch', 'stain'], edge: ['scrap', 'tyre', 'can', 'plank', 'bricks', 'scrap'], open: ['scrap', 'can', 'bottle', 'plank', 'rubble', 'can', 'bricks'], k: 1 },
  city: { floor: ['stain', 'crack', 'papers', 'grate'], wall: ['tag', 'poster', 'drips', 'grate'], edge: ['bag', 'carton', 'can', 'paper', 'cone'], open: ['paper', 'can'], road: ['manhole', 'oil', 'crack', 'grate', 'arrow'], k: 1 },
  snow: { floor: ['stain', 'papers'], wall: ['tag', 'poster', 'drips'], edge: ['drift', 'bag', 'carton', 'drift'], open: ['paper', 'scrap'], road: ['manhole', 'crack'], k: 0.8 },
  plaza: { floor: ['stain', 'grate', 'scuffs'], edge: ['paper'], open: [], k: 0.35 },
  clean: { floor: ['grate', 'scuffs'], edge: [], open: [], k: 0.25 },
  tech: { floor: ['hazard', 'grate', 'scuffs', 'oil', 'arrow'], wall: ['grate', 'drips', 'hazard'], edge: ['cable', 'carton', 'scrap'], open: ['cable'], k: 0.7 },
  barren: { floor: ['stain', 'crack'], edge: ['pebble', 'stone', 'rubble'], open: ['pebble', 'stone', 'pebble'], k: 1 },
  ash: { floor: ['scorch', 'crack', 'stain'], edge: ['rubble', 'bone'], open: ['rubble', 'bone', 'ember', 'sword', 'stone'], k: 1 },
  tomb: { floor: ['crack', 'stain', 'moss', 'rune'], wall: ['crack', 'drips', 'moss'], edge: ['rubble', 'bone', 'shards', 'pot', 'candles', 'rubble'], open: ['pebble', 'bone', 'shards'], k: 1 },
  cave: { floor: ['stain', 'moss'], edge: ['stone', 'pebble', 'rubble', 'shrooms', 'crystal'], open: ['pebble', 'stone'], k: 1.2 },
  egypt: { floor: ['crack', 'stain'], edge: ['pot', 'shards', 'rubble', 'coins'], open: ['shards', 'pebble'], k: 0.8 },
  home: { floor: ['stain', 'scuffs'], wall: [], edge: ['books', 'can', 'cart', 'paper'], open: ['cart', 'sheet'], k: 0.6 },
  den: { floor: ['stain', 'papers', 'scuffs', 'crack'], wall: ['poster', 'drips', 'crack'], edge: ['can', 'carton', 'cable', 'paper', 'bottle'], open: ['can', 'cable', 'paper'], k: 1.4 },
  study: { floor: ['scuffs', 'stain'], edge: ['books', 'books', 'sheet'], open: ['sheet'], k: 0.5 },
  grand: { floor: ['scuffs', 'rune'], edge: ['coins'], open: [], k: 0.25 },
  fun: { floor: ['scuffs', 'stain'], edge: ['cup', 'can', 'coins', 'paper'], open: ['cup', 'coins'], k: 0.6 },
  office: { floor: ['scuffs', 'grate', 'arrow'], edge: ['paper', 'cup'], open: [], k: 0.35 },
  none: { floor: [], edge: [], open: [], k: 0 },
};
const BY_ZONE = { stacks: 'junk', ludus: 'park', oregon: 'park', middletown: 'autumn', incipio: 'plaza', ioi: 'clean', falco: 'tech', neonoir: 'city', axrenox: 'city', tokusatsu: 'city', columbus: 'snow',
  syrinx: 'barren', holodeck: 'barren', chthonia: 'ash', crater: 'ash', dream: 'ash', archaide: 'none', apt: 'den', hideout: 'den', globe: 'none', dojo: 'none', invitation: 'none', grail: 'wild' };
const BY_STYLE = { tomb: 'tomb', cave: 'cave', egypt: 'egypt', home: 'home', van: 'den', bunker: 'den', library: 'study', academy: 'study', gilded: 'grand', deco: 'grand', arcade: 'fun', retro: 'fun', gym: 'fun', corp: 'office', hangar: 'tech', club: 'none', washitsu: 'none' };
const themeOf = L => THEMES[BY_ZONE[L.id] || (L.terrain?.grass ? 'wild' : L.indoor ? 'home' : 'barren')];
const roomTheme = (L, r) => THEMES[BY_ZONE[L.id] && L.indoor ? BY_ZONE[L.id] : BY_STYLE[r.style] || (/dungeon|castle|stone/.test(r.wall) ? 'tomb' : 'home')];

const TAGS = [[1, 0.2, 0.5], [0.2, 0.8, 1], [1, 0.8, 0.2], [0.5, 1, 0.4], [0.9, 0.9, 0.9]];

/** Dress a layout. `ground(x, z)` is the drawn terrain height. Returns a group. */
export function dress(L, q, ground) {
  const grp = new THREE.Group(), amount = q.clutter || 0;
  if (!amount || !atlas || L.void) return grp;
  const R = rng(hashStr(L.id + ':dress')), dec = new Decals(), chunks = new Map(), S = L.giant ? 5 : 1;
  const t = L.terrain, ctx = { stone: t && t.rock !== 'vector' ? albedo(t.rock).map(v => Math.min(0.5, v * 1.1)) : [0.2, 0.19, 0.18] };

  // hard standing laid over the ground
  const pads = [];
  for (const it of L.items) {
    if (it.tag) continue;
    if (it.k === 'plaza') pads.push({ x: it.x, z: it.z, r: it.r, y: it.y + 0.04, mat: it.mat });
    else if (it.k === 'road') pads.push({ x: it.x, z: it.z, hw: it.w / 2, hd: it.d / 2, c: Math.cos(it.a), s: Math.sin(it.a), y: it.y + 0.035, mat: it.mat, road: it });
    else if (it.k === 'box' && !it.rx && !it.rz && it.h < 1 && it.w * it.d > 4) pads.push({ x: it.x, z: it.z, hw: it.w / 2, hd: it.d / 2, c: Math.cos(it.a || 0), s: Math.sin(it.a || 0), y: it.y + it.h, mat: it.mat, box: 1 });
    else if (['rotunda', 'stadium', 'temple', 'lanes', 'dancefloor', 'water', 'academy', 'manor', 'anorak'].includes(it.k)) pads.push({ x: it.x, z: it.z, r: it.r ? it.r + 8 : it.k === 'lanes' ? 16 : it.k === 'dancefloor' ? it.w * 0.75 : it.k === 'anorak' ? 75 : 50, off: 1, ...(it.k === 'lanes' ? { r: 0, hw: it.n * it.gap / 2 + 1, hd: it.len / 2 + 4, z: it.z - it.len / 2 + 1, c: 1, s: 0 } : {}) });
    else if (it.k === 'prop' && /rug|trapdoor|telepad|spikes|disc|portal/.test(it.m)) { const b = MODELS[it.m]; pads.push({ x: it.x, z: it.z, r: Math.max(b[4] - b[1], b[6] - b[3]) * it.s * 0.6, off: 1 }); }
  }
  const inPad = (p, x, z, m = 0) => (p.hw !== undefined ? Math.abs((x - p.x) * p.c - (z - p.z) * p.s) < p.hw + m && Math.abs((x - p.x) * p.s + (z - p.z) * p.c) < p.hd + m : Math.hypot(x - p.x, z - p.z) < p.r + m);
  const padAt = (x, z) => { let best = null; for (const p of pads) if (inPad(p, x, z)) { if (p.off) return p; if (!best || p.y > best.y) best = p; } return best; };
  const base = (x, z) => { const r = L.rooms.length && L.roomAt(x, z); return r ? r.y : L.indoor ? 0 : ground(x, z); };
  const floorAt = (x, z) => { const p = padAt(x, z), b = base(x, z); return p && !p.off ? Math.max(p.y, b) : b; };
  const keep = [...Object.values(L.spots).map(s => [s.x, s.z, 1.2]), ...L.exits.map(e => [e.x, e.z, 1.8]), ...L.npcs.filter(n => n.crowd === undefined).map(n => [n.x, n.z, 1]), ...L.fx.filter(f => f.k === 'trap').map(f => [f.x, f.z, f.r + 0.5])];
  const busy = (x, z, m = 0) => keep.some(k => Math.abs(k[0] - x) < k[2] + m && Math.abs(k[1] - z) < k[2] + m);

  const thing = (kind, x, z, a = R() * 6.283, s = 1) => {
    const p = padAt(x, z); if (p?.off || busy(x, z)) return;
    const y = floorAt(x, z); if (L.blocked(x, z, y, 0.15)) return;
    if (t?.water !== undefined && y < t.water + 0.2) return;
    const key = Math.floor(x / (60 * S)) + ',' + Math.floor(z / (60 * S)); let G = chunks.get(key); if (!G) chunks.set(key, G = new Bits());
    G.base = y; G.tall = 0.25 * S * s; G.push(x, y, z, a, 0, 0, S * s); THINGS[kind](G, R, ctx); G.pop();
  };
  const mark = (kind, x, z, s, o = {}) => {
    const p = padAt(x, z); if (p?.off) return;
    for (const [u, v] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const c = padAt(x + u * s * 0.4, z + v * s * 0.4); if (c !== p && (c?.off || Math.abs(floorAt(x + u * s * 0.4, z + v * s * 0.4) - floorAt(x, z)) > (p || c ? 0.02 : 1e9))) return; }
    const soft = !p && !L.indoor && !L.roomAt(x, z);
    if (soft && t?.water !== undefined && base(x, z) < t.water + 0.3) return;
    dec.floor(kind, x, z, s, o.rot ?? R() * 6.283, floorAt, { seg: soft ? 4 : 1, lift: soft ? 0.04 * S : 0.012, a: o.a ?? R.range(0.6, 1), c: o.c || (kind === 'rune' ? [0.5, 0.45, 0.4] : [1, 1, 1]) });
  };
  const count = n => { const v = n * amount; return Math.floor(v) + (R() < v % 1 ? 1 : 0); };

  // ---- rooms
  for (const r of L.rooms) {
    const T = roomTheme(L, r); if (!T.k) continue;
    ctx.wall = albedo(r.wall).map(v => Math.min(0.6, v));
    const soft = /carpet|orange|mustard|cosmic/.test(r.floor) || setOf(r.floor) === 'carpet', area = r.w * r.d, inset = r.style === 'cave' ? 1.1 : r.style === 'tomb' ? 0.75 : r.style ? 0.8 : 0.5;
    const hung = [...L.signs, ...L.items.filter(i => i.k === 'casement' || (i.k === 'prop' && i.y > r.y + 0.5))];
    for (const side of 'nsew') {
      if (r.open?.includes(side)) continue;
      const hz = side === 'n' || side === 's', len = hz ? r.w : r.d, a = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }[side], nx = Math.sin(a), nz = Math.cos(a);
      const at = (u, d) => (hz ? [r.x + u, r.z + (side === 'n' ? -r.d / 2 : r.d / 2) + nz * d] : [r.x + (side === 'w' ? -r.w / 2 : r.w / 2) + nx * d, r.z + u]);
      for (const [u0, u1] of spans(len, r.doors[side])) {
        const l = u1 - u0; if (l < 1.5) continue;
        if (T.edge.length) for (let i = count(l / 2.6 * T.k); i--;) {
          const u = R() < 0.4 ? (R() < 0.5 ? u0 + R.range(0.6, 1.4) : u1 - R.range(0.6, 1.4)) : R.range(u0 + 0.6, u1 - 0.6), [x, z] = at(clamp(u, u0 + 0.5, u1 - 0.5), inset + R() * 0.4);
          thing(R.pick(T.edge), x, z);
        }
        if (T.wall?.length && r.h > 2.6) for (let i = count(l / 5.5 * T.k); i--;) {
          const kind = R.pick(T.wall), s = kind === 'grate' ? 0.9 : kind === 'hazard' ? 1.6 : R.range(1.4, 2.4); if (l < s + 0.4) continue;
          const y = kind === 'drips' ? Math.min(r.h, 6) - s * 0.6 - 0.5 : kind === 'moss' ? 0.6 + s / 2 : kind === 'hazard' ? 0.7 : R.range(1.3, 2.2);
          const [x, z] = at(R.range(u0 + s / 2, u1 - s / 2), 0.2);
          if (hung.some(h => Math.hypot(h.x - x, h.z - z) < (h.w || 1) / 2 + s / 2 + 0.3)) continue;
          if (r.style === 'hangar' || r.style === 'bunker') { if (kind !== 'grate' && kind !== 'hazard') continue; }
          if (kind === 'moss') { const [mx, mz] = at(R.range(u0 + s / 2, u1 - s / 2), 0.2); dec.wall(kind, mx, r.y + 0.62 + s * 0.3, mz, a, s * 1.4, s * 0.6, { a: 0.8 }); continue; }
          const lift = r.style === 'hangar' ? 0.09 : r.style === 'bunker' ? 0.06 : 0;
          dec.wall(kind, x + nx * lift, r.y + (r.style === 'hangar' ? 0.6 : Math.max(y, (r.style === 'tomb' ? 0.62 : 0.05) + s / 2)), z + nz * lift, a, s, r.style === 'hangar' ? Math.min(s, 1.1) : s, { a: R.range(0.6, 0.95), c: kind === 'tag' ? R.pick(TAGS) : undefined });
        }
      }
    }
    const spot = () => [r.x + R.range(-0.42, 0.42) * r.w, r.z + R.range(-0.42, 0.42) * r.d];
    const fl = soft ? T.floor.filter(k => k === 'stain' || k === 'papers' || k === 'scuffs') : T.floor;
    if (fl.length) for (let i = Math.min(40, count(area / 30 * T.k)); i--;) { const [x, z] = spot(), k = R.pick(fl); mark(k, x, z, Math.min(k === 'rune' ? 4 : R.range(1.2, 2.8), Math.min(r.w, r.d) * 0.6), { a: soft ? 0.35 : k === 'rune' ? 0.5 : undefined, rot: /grate|hazard|arrow/.test(k) ? R.int(4) * Math.PI / 2 : undefined }); }
    if (T.open.length) for (let i = Math.min(30, count(area / 60 * T.k)); i--;) thing(R.pick(T.open), ...spot());
  }
  ctx.wall = null;

  // ---- outdoors
  const T = themeOf(L);
  if (!L.indoor && t && T.k) {
    const lim = L.r * 0.98, inside = (x, z) => Math.hypot(x, z) < lim && !(L.rooms.length && L.roomAt(x, z));
    const anchors = [L.spawn, ...Object.values(L.spots), ...L.exits, ...L.mobs].filter(s => inside(s.x, s.z));
    // gather around whatever stands on the ground
    const hosts = L.items.filter(i => !i.tag && inside(i.x, i.z) && (i.k === 'rock' || i.k === 'tree' && i.kind !== 'fern' && i.kind !== 'bush' || i.k === 'house' || i.k === 'tower' || i.k === 'turret' || i.k === 'scaffold' || i.k === 'box' && i.h > 1.2 && i.mat !== 'glow' && i.mat !== 'glass'));
    const budget = Math.round(420 * amount * T.k), per = Math.min(1, budget / Math.max(1, hosts.length * 1.5));
    for (const h of hosts) {
      if (R() > per) continue;
      const list = T.edge.length ? T.edge : T.open; if (!list.length) break;
      if (h.k === 'rock' || h.k === 'tree' || h.k === 'turret') {
        const rad = h.k === 'rock' ? h.s * 1.15 : h.k === 'turret' ? h.r * 1.2 : 0.6 * h.s;
        for (let i = h.k === 'tree' ? 1 : 2 + R.int(2); i--;) { const a = R() * 6.283, d = rad + R.range(0.2, 1.2) * S; thing(R.pick(h.k === 'tree' ? T.open.length ? T.open : list : list), h.x + Math.cos(a) * d, h.z + Math.sin(a) * d); }
        if (h.k !== 'tree' && T.floor.length && R() < 0.5) { const a = R() * 6.283; mark(R.pick(T.floor), h.x + Math.cos(a) * (rad + 1), h.z + Math.sin(a) * (rad + 1), R.range(1.5, 3) * S); }
        continue;
      }
      const c = Math.cos(h.a || 0), s = Math.sin(h.a || 0), W = (u, v) => [h.x + u * c + v * s, h.z - u * s + v * c];
      for (let i = 2 + R.int(3); i--;) {
        const f = R.int(4), along = R.range(-0.45, 0.45), out = (h.k === 'scaffold' ? 1.2 : 0.7) + R() * 0.6;
        const [u, v] = f < 2 ? [along * h.w, (f ? 1 : -1) * (h.d / 2 + out)] : [(f === 2 ? 1 : -1) * (h.w / 2 + out), along * h.d];
        if (h.k === 'house' && f === 1 && Math.abs(u) < 2.5) continue;
        thing(R.pick(list), ...W(u, v));
      }
      if (h.k === 'tower' && T.wall && h.style !== 'spire' && h.style !== 'glass' && !L.giant) for (let f = 0; f < 4; f++) {
        if (R() > 0.6 * amount) continue;
        const len = f < 2 ? h.w : h.d, kind = R.pick(T.wall), sz = kind === 'grate' ? 1.2 : R.range(2, 3.2), al = R.range(-0.35, 0.35) * len, sg = f % 2 ? 1 : -1;
        const [u, v] = f < 2 ? [al, sg * h.d / 2] : [sg * h.w / 2, al], [x, z] = W(u, v), a = (h.a || 0) + (f < 2 ? (sg > 0 ? 0 : Math.PI) : sg * Math.PI / 2);
        const y = kind === 'drips' ? 6.5 : 0.9 + sz / 2 + (kind === 'grate' ? 1.5 : 0.2);
        dec.wall(kind, x, Math.max(h.y, 0) + y, z, a, sz, sz, { a: 0.85, c: kind === 'tag' ? R.pick(TAGS) : undefined });
      }
    }
    // roads
    for (const p of pads) if (p.road && T.road) {
      const rd = p.road;
      for (let v = -p.hd + 4; v < p.hd - 4; v += R.range(8, 18) / Math.max(0.4, amount)) {
        const k = R.pick(T.road), edge = k === 'grate' || k === 'leaves', u = edge ? (R() < 0.5 ? -1 : 1) * (p.hw - 0.8) : k === 'arrow' || k === 'manhole' ? (R() < 0.5 ? -1 : 1) * p.hw / 2 : R.range(-0.8, 0.8) * p.hw;
        const x = p.x + u * p.c + v * p.s, z = p.z - u * p.s + v * p.c; if (!inside(x, z)) continue;
        const fixed = /grate|arrow/.test(k);
        mark(k, x, z, k === 'manhole' ? 1.1 : k === 'grate' ? 1 : k === 'arrow' ? 3 : R.range(1.5, 3.5), { rot: fixed ? -rd.a + (k === 'grate' ? Math.PI / 2 : u > 0 ? Math.PI : 0) : undefined, a: k === 'arrow' ? 0.6 : undefined });
      }
    }
    // path verges
    for (const p of L.paths) {
      if (T.road && /asphalt|road/.test(p.mat)) continue;
      for (let i = 0; i < p.pts.length - 1; i++) {
        const [ax, az] = p.pts[i], [bx, bz] = p.pts[i + 1], l = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / l, dz = (bz - az) / l;
        for (let d = R() * 5; d < l; d += R.range(4, 9) * S / Math.max(0.4, amount)) {
          const o = (R() < 0.5 ? -1 : 1) * (p.w / 2 + R.range(-0.3, 1.5)), x = ax + dx * d - dz * o, z = az + dz * d + dx * o; if (!inside(x, z)) continue;
          if (T.open.length) thing(R.pick(T.open.filter(k => k !== 'log').concat(T.open[0])), x, z);
          if (T.floor.length && R() < 0.3) mark(R.pick(T.floor), x, z, R.range(1.5, 3) * S);
        }
      }
    }
    // and loosely over the places people go
    const n = Math.round(110 * amount * T.k);
    for (let i = 0; i < n; i++) {
      let x, z;
      if (anchors.length && R() < 0.75) { const s = R.pick(anchors), a = R() * 6.283, d = R.range(3, 30) * S; x = s.x + Math.cos(a) * d; z = s.z + Math.sin(a) * d; }
      else { const a = R() * 6.283, d = Math.sqrt(R()) * lim; x = Math.cos(a) * d; z = Math.sin(a) * d; }
      if (!inside(x, z)) continue;
      const p = padAt(x, z);
      if (i % 3 === 0 || !T.open.length || (p && !p.road && T === THEMES.tech)) {
        const list = p && !p.road && (T === THEMES.wild || T === THEMES.park) ? ['crack', 'stain', 'leaves'] : T.floor; if (!list.length) continue;
        const k = R.pick(list); mark(k, x, z, (k === 'grate' ? 1.2 : R.range(1.6, 3.6)) * S, { rot: /grate|hazard|arrow/.test(k) ? R.int(4) * Math.PI / 2 : undefined });
      } else if (!(p && !p.road && T.open.includes('log'))) for (let j = 1 + R.int(2); j--;) thing(R.pick(T.open), x + R.range(-1.5, 1.5) * S, z + R.range(-1.5, 1.5) * S);
    }
  }
  // soot under every fire
  for (const f of L.fx) if (f.k === 'fire' && !f.tag && f.y - floorAt(f.x, f.z) < 1.6) mark('scorch', f.x, f.z, 2.6 * Math.max(0.8, f.s), { a: 0.7 });

  for (const G of chunks.values()) { const m = new THREE.Mesh(G.build(), mat('prop')); m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; m.userData.bits = true; grp.add(m); }
  const d = dec.build(); if (d) grp.add(d);
  return grp;
}

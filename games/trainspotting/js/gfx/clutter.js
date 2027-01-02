// Small things scattered over the ground when the set was built, and the soft shadows that seat figures on it.
import * as THREE from './three.js';
import { surface, avgColor, SURF } from './materials.js';
import { Batch } from './geo.js';
import { rng } from './flora.js';

// kind: [surface, colours]
const KINDS = [
  ['stone', ['#8a8478', '#6e6a62', '#a09888']], // pebble
  ['bark', ['#6a5440', '#54443a']], // twig
  ['matte', ['#7a4a1c', '#8a5a20', '#5e3a1a', '#6a3018']], // leaf
  ['matte', ['#a39c8c', '#8f887a', '#9a9078']], // scrap
  ['soil', ['#6a5040', '#5a4434']], // clod
  ['matte', ['#4a5a24', '#5a6a2a', '#6a6a30']], // weed
  ['plaster', ['#b0a898', '#8a8478']], // chip
  ['leather', ['#5a1e1a', '#23304a', '#1f3326', '#6b4a22']], // book
  ['gloss', ['#a82a24', '#2a4a8a', '#c8a030', '#3a7a4a', '#b0b0b0']], // can
  ['matte', ['#c89050', '#d8d0c0', '#b88040']], // stub
  ['gloss', ['#c83a2a', '#d8b030', '#3a6ab0', '#7a3a8a', '#d0d0c8']], // wrapper
  ['matte', ['#c8c4b8', '#b0aa9c', '#d8d4c8']], // wad
  ['matte', ['#5a4a50', '#4e4636', '#5a5a30', '#44452a']], // sprig
];

function shape(k) {
  const R = rng(17 + k); let g;
  const lump = (sx, sy, sz, j) => { const s = new THREE.IcosahedronGeometry(1, 0), p = s.attributes.position, seen = new Map();
    for (let i = 0; i < p.count; i++) { const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; if (!seen.has(key)) seen.set(key, 1 + (R() - 0.5) * j); const f = seen.get(key); p.setXYZ(i, p.getX(i) * sx * f, p.getY(i) * sy * f + sy * 0.4, p.getZ(i) * sz * f); }
    s.computeVertexNormals(); return s; };
  const sheet = (w, l, bend, n = 3) => { const s = new THREE.PlaneGeometry(w, l, 2, n).rotateX(-Math.PI / 2), p = s.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / w, z = p.getZ(i) / l; p.setY(i, 0.004 + bend(x, z)); } s.computeVertexNormals(); return s; };
  switch (k) {
    case 0: g = lump(0.035, 0.02, 0.03, 0.4); break;
    case 1: g = new THREE.CylinderGeometry(0.006, 0.011, 0.4, 5, 1).rotateZ(Math.PI / 2).translate(0, 0.01, 0); break;
    case 2: { g = sheet(0.05, 0.08, (x, z) => Math.abs(x) * 0.02 + z * z * 0.03); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - Math.abs(p.getZ(i) / 0.04) * 0.9)); break; }
    case 3: g = sheet(0.1, 0.13, (x, z) => 0.012 * Math.sin(x * 7 + z * 5) + 0.012 + Math.max(0, x) * 0.03); break;
    case 4: g = lump(0.05, 0.025, 0.045, 0.6); break;
    case 5: { const pos = []; for (let i = 0; i < 9; i++) { const a = i * 2.4, h = 0.1 + R() * 0.14, o = 0.04 + R() * 0.08, c = Math.cos(a), s = Math.sin(a);
      pos.push(-s * 0.012, 0, c * 0.012, s * 0.012, 0, -c * 0.012, c * o, h, s * o, s * 0.012, 0, -c * 0.012, -s * 0.012, 0, c * 0.012, c * o, h, s * o); }
      g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0.2)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2).map((_, i) => pos[(i >> 1) * 3 + (i & 1)] * 4), 2));
      g.setIndex([...Array(pos.length / 3).keys()]); break; }
    case 6: g = lump(0.03, 0.015, 0.025, 0.8); break;
    case 8: { g = new THREE.CylinderGeometry(0.033, 0.033, 0.12, 8, 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i)) < 0.01) p.setX(i, p.getX(i) * 0.7); g.rotateZ(Math.PI / 2).translate(0, 0.03, 0); g.computeVertexNormals(); break; }
    case 9: g = new THREE.CylinderGeometry(0.004, 0.004, 0.028, 4, 1).rotateZ(Math.PI / 2).translate(0, 0.004, 0); break;
    case 10: g = sheet(0.09, 0.14, (x, z) => 0.015 * (1 - 4 * x * x) * (1 - 3 * z * z) + 0.004 * Math.sin(x * 20)); break;
    case 11: g = lump(0.035, 0.03, 0.035, 0.7); break;
    case 12: { const pos = []; for (let i = 0; i < 14; i++) { const a = i * 2.4, h = 0.08 + R() * 0.12, o = 0.06 + R() * 0.12, c = Math.cos(a), s = Math.sin(a), w = 0.03;
      pos.push(-s * w, 0, c * w, s * w, 0, -c * w, c * o, h, s * o, s * w, 0, -c * w, -s * w, 0, c * w, c * o, h, s * o); }
      g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0.2)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2).map((_, i) => pos[(i >> 1) * 3 + (i & 1)] * 4), 2));
      g.setIndex([...Array(pos.length / 3).keys()]); break; }
    default: g = new THREE.BoxGeometry(0.15, 0.035, 0.22).translate(0, 0.018, 0);
  }
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  const n = g.attributes.position.count, uv = Float32Array.from(g.attributes.uv.array, v => v * 0.3);
  return { pos: Float32Array.from(g.attributes.position.array), nor: Float32Array.from(g.attributes.normal.array), uv, idx: Uint16Array.from(g.index.array), n };
}
const shapes = [];

// bits: [kind, x, y, z, turn, scale] per item, already shuffled so that any prefix thins evenly.
export async function buildClutter(view, bits, vol) {
  const count = Math.floor(bits.length / 6 * (view.q.clutter ?? 1)); if (!count) return;
  const R = rng(5), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
  const cells = new Map(), size = vol ? 1e9 : 40;
  for (let i = 0; i < count; i++) {
    const o = i * 6, k = bits[o]; if (!KINDS[k]) continue; const [m, cols] = KINDS[k], s = shapes[k] || (shapes[k] = shape(k));
    C.set(cols[(R() * cols.length) | 0]).multiplyScalar(0.8 + R() * 0.4);
    const avg = SURF[m].plain ? null : avgColor(m); if (avg) C.setRGB(Math.min(8, C.r * 0.8 / avg[0]), Math.min(8, C.g * 0.8 / avg[1]), Math.min(8, C.b * 0.8 / avg[2]));
    const col = new Float32Array(s.n * 3), bake = new Float32Array(s.n * 4), edge = new Float32Array(s.n * 4).fill(160);
    for (let j = 0; j < s.n; j++) { col[j * 3] = C.r; col[j * 3 + 1] = C.g; col[j * 3 + 2] = C.b; bake[j * 4] = 0.6 + 0.4 * Math.min(1, s.pos[j * 3 + 1] * 30); bake[j * 4 + 3] = 0.5; }
    const key = vol ? 'all' : `${Math.floor(bits[o + 1] / size)},${Math.floor(bits[o + 3] / size)}`;
    if (!cells.has(key)) cells.set(key, new Batch());
    M.compose(P.set(bits[o + 1], bits[o + 2], bits[o + 3]), Q.setFromAxisAngle(Y, bits[o + 4]), S.setScalar(bits[o + 5]));
    cells.get(key).add([{ m, pos: s.pos, nor: s.nor, uv: s.uv, col, bake, edge, idx: s.idx }], M, { vol });
  }
  const grp = new THREE.Group(); grp.name = 'clutter';
  for (const b of cells.values()) for (const { m, g } of b.build()) { const me = new THREE.Mesh(g, await surface(m)); me.receiveShadow = true; me.userData.own = true; me.userData.m = m; grp.add(me); }
  view.world.add(grp);
}

// Soft occlusion under each figure and each thing standing on the ground. One instanced draw for all of them.
export class Contacts {
  constructor(max = 160) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aK', this.k);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: 'attribute vec2 aK; varying vec2 vU; varying vec2 vK; void main(){ vU = uv * 2.0 - 1.0; vK = aK; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vU; varying vec2 vK; void main(){ vec2 q = abs(vU);
        float r = mix(length(vU), pow(pow(q.x, 4.0) + pow(q.y, 4.0), 0.25), vK.y);
        float a = 1.0 - smoothstep(vK.y * 0.55, 1.0, r); a = a * a * (3.0 - 2.0 * a); gl_FragColor = vec4(0.0, 0.0, 0.0, a * vK.x); }` });
    this.mesh = new THREE.InstancedMesh(g, m, max); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 1; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.max = max; this.n = 0; this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.P = new THREE.Vector3(); this.S = new THREE.Vector3(); this.Y = new THREE.Vector3(0, 1, 0);
  }
  begin() { this.n = 0; }
  // square: 0 round, 1 a rounded box.
  add(x, y, z, w, l = w, ry = 0, k = 0.5, square = 0) {
    if (this.n >= this.max) return;
    this.mesh.setMatrixAt(this.n, this.M.compose(this.P.set(x, y + 0.02, z), this.Q.setFromAxisAngle(this.Y, ry), this.S.set(w, 1, l))); this.k.array[this.n * 2] = k; this.k.array[this.n++ * 2 + 1] = square;
  }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = this.k.needsUpdate = true; }
}

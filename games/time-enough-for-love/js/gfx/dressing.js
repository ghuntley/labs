// Draws what js/clutter.js lays out: small strewn things, decals on the ground and on bare
// walls, soft contact shadows, and shafts of light through the air indoors.
import * as THREE from './three.js';
import { patch, U, decalAtlas } from './materials.js';
import { DECALS, PAINTED } from '../clutter.js';
import { rng } from '../util.js';

// ---------------------------------------------------------------- small things
// Each shape is a handful of triangles with vertex colours. `cols` tints whole instances.
class Shape {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, col) { this.p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) this.c.push(col[0], col[1], col[2], 1); }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  // box with chamfered top edges
  box(x, y, z, w, h, d, col, bev = 0) {
    const X = w / 2, Z = d / 2, t = y + h, m = t - bev, ring = (yy, k) => [[x - X + k, yy, z + Z - k], [x + X - k, yy, z + Z - k], [x + X - k, yy, z - Z + k], [x - X + k, yy, z - Z + k]];
    const A = ring(y, 0), B = ring(m, 0), C = bev ? ring(t, bev) : B, lo = col.map(v => v * 0.8);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(A[i], A[j], B[j], B[i], lo); if (bev) this.quad(B[i], B[j], C[j], C[i], col.map(v => Math.min(1, v * 1.15))); }
    this.quad(C[0], C[1], C[2], C[3], col); return this;
  }
  lathe(prof, n, col, x = 0, z = 0) {
    for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < n; i++) {
      const at = (q, s) => [x + Math.cos(s / n * 6.2832) * prof[q][0], prof[q][1], z - Math.sin(s / n * 6.2832) * prof[q][0]];
      const sh = col.map(v => v * (0.75 + 0.25 * k / (prof.length - 1)));
      this.quad(at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i), sh);
    }
    return this;
  }
  lump(r, sy, seed, col, n = 6) {
    const R = rng(seed), ring = (y, k) => Array.from({ length: n }, (_, i) => { const a = (i + R() * 0.5) / n * 6.2832, q = r * k * R.range(0.75, 1.2); return [Math.cos(a) * q, y * r * sy * R.range(0.8, 1.2), -Math.sin(a) * q]; });
    const A = ring(-0.2, 1), B = ring(0.55, 0.8), top = [r * 0.1, r * sy, 0];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, s = col.map(v => v * R.range(0.8, 1.1)); this.quad(A[i], A[j], B[j], B[i], s.map(v => v * 0.8)); this.tri(B[i], B[j], top, s); }
    return this;
  }
  stick(a, b, w, col) {
    const d = [b[0] - a[0], b[2] - a[2]], l = Math.hypot(...d) || 1, s = [-d[1] / l * w, d[0] / l * w];
    const P = (q, k, up) => [q[0] + s[0] * k, q[1] + up * w, q[2] + s[1] * k];
    this.quad(P(a, 1, 0), P(b, 1, 0), P(b, 0, 1.4), P(a, 0, 1.4), col); this.quad(P(a, 0, 1.4), P(b, 0, 1.4), P(b, -1, 0), P(a, -1, 0), col.map(v => v * 0.8));
    return this;
  }
  blade(x, z, a, len, w, lift, col) {
    const c = Math.cos(a), s = Math.sin(a), m = [x + c * len * 0.5, lift * 0.7, z + s * len * 0.5], t = [x + c * len, lift, z + s * len];
    const L = [m[0] - s * w, m[1], m[2] + c * w], Rr = [m[0] + s * w, m[1], m[2] - c * w], o = [x, 0.01, z];
    this.tri(o, L, Rr, col.map(v => v * 0.75)); this.tri(L, t, Rr, col); return this;
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4)); g.computeVertexNormals(); return g; }
}
const W1 = [1, 1, 1], lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const SHAPES = {
  pebble: [() => new Shape().lump(0.06, 0.6, 1, W1, 5), [0x8a8078, 0x6e665e, 0xa09484, 0x7a6a5a]],
  rock: [() => new Shape().lump(0.22, 0.75, 2, W1, 7), [0x7e766c, 0x6a625a, 0x8e8272]],
  clod: [() => new Shape().lump(0.09, 0.6, 3, W1, 5), [0x4a3a2c, 0x3a2e24, 0x54443a]],
  twig: [() => new Shape().stick([-0.25, 0.01, 0], [0.25, 0.02, 0.03], 0.012, W1).stick([0.02, 0.015, 0.01], [0.18, 0.03, 0.14], 0.008, W1), [0x5a4634, 0x6e5a44, 0x4a3c30]],
  leaf: [() => { const s = new Shape(), R = rng(5); for (let i = 0; i < 5; i++) s.blade(R.range(-0.2, 0.2), R.range(-0.2, 0.2), R() * 6.28, 0.1, 0.035, 0.02, W1.map(v => v * R.range(0.6, 1))); return s; }, [0x8a5a24, 0x9a7a30, 0x6a4a24, 0x5e6a2a]],
  petal: [() => { const s = new Shape(), R = rng(6); for (let i = 0; i < 6; i++) s.blade(R.range(-0.2, 0.2), R.range(-0.2, 0.2), R() * 6.28, 0.04, 0.018, 0.012, W1); return s; }, [0xe8b0c0, 0xf0e8e0, 0xd86a80]],
  tuft: [() => { const s = new Shape(), R = rng(7); for (let i = 0; i < 7; i++) s.blade(R.range(-0.04, 0.04), R.range(-0.04, 0.04), R() * 6.28, R.range(0.1, 0.2), 0.02, R.range(0.15, 0.3), W1.map(v => v * R.range(0.7, 1.1))); return s; }, [0x5a6e2a, 0x6e7a34, 0x8a8440]],
  bloom: [() => { const s = new Shape(), R = rng(8), G = lin(0x4a6a2a); for (let i = 0; i < 4; i++) { const x = R.range(-0.12, 0.12), z = R.range(-0.12, 0.12), h = R.range(0.25, 0.45); s.tri([x - 0.01, 0, z], [x + 0.01, 0, z], [x, h, z], G); for (let k = 0; k < 5; k++) { const a = k * 1.2566; s.tri([x, h, z], [x + Math.cos(a) * 0.045, h + 0.015, z + Math.sin(a) * 0.045], [x + Math.cos(a + 1) * 0.045, h + 0.015, z + Math.sin(a + 1) * 0.045], W1); } } return s; }, [0xf0d040, 0xf4f0e8, 0xc060c0, 0xe86a40, 0x8090e8]],
  straw: [() => { const s = new Shape(), R = rng(9); for (let i = 0; i < 9; i++) { const x = R.range(-0.25, 0.25), z = R.range(-0.25, 0.25), a = R() * 6.28; s.stick([x, 0.005, z], [x + Math.cos(a) * 0.22, 0.02, z + Math.sin(a) * 0.22], 0.006, W1.map(v => v * R.range(0.7, 1))); } return s; }, [0xc8a860, 0xb89850, 0xd8c080]],
  paper: [() => { const s = new Shape(); s.quad([-0.1, 0.01, 0.14], [0, 0.03, 0.14], [0, 0.02, -0.14], [-0.1, 0.012, -0.14], W1); s.quad([0, 0.03, 0.14], [0.1, 0.015, 0.13], [0.1, 0.04, -0.14], [0, 0.02, -0.14], [0.9, 0.9, 0.9]); return s; }, [0xb0a894, 0xa09880, 0xb8b4a8]],
  scrap: [() => new Shape().lump(0.035, 0.8, 10, W1, 5), [0xb0aca0, 0xa09888]],
  cork: [() => new Shape().lathe([[0.015, 0], [0.018, 0.04], [0, 0.04]], 5, W1), [0xa08058]],
  shard: [() => { const s = new Shape(), R = rng(11); for (let i = 0; i < 4; i++) { const x = R.range(-0.15, 0.15), z = R.range(-0.15, 0.15); s.tri([x, 0.01, z], [x + 0.07, 0.02, z + 0.02], [x + 0.02, 0.035, z - 0.06], W1); } return s; }, [0xa8603a, 0x8a4a2e, 0xc08050]],
  plank: [() => new Shape().box(0, 0, 0, 0.7, 0.035, 0.12, W1, 0.008), [0x7a6448, 0x5e4c3a, 0x8a7458]],
  casing: [() => { const s = new Shape(), R = rng(12); for (let i = 0; i < 4; i++) { const x = R.range(-0.15, 0.15), z = R.range(-0.15, 0.15), a = R() * 6.28; s.stick([x, 0.005, z], [x + Math.cos(a) * 0.07, 0.005, z + Math.sin(a) * 0.07], 0.01, W1); } return s; }, [0xb08a40, 0x9a7838]],
  can: [() => new Shape().lathe([[0.05, 0], [0.05, 0.13], [0.045, 0.14], [0, 0.14]], 8, W1), [0x8a8a84, 0x7a4a30, 0x5a6a5a]],
  crate: [() => { const s = new Shape().box(0, 0, 0, 0.5, 0.4, 0.4, [0.8, 0.8, 0.8], 0.015); for (const x of [-0.22, 0.22]) s.box(x, 0, 0, 0.06, 0.41, 0.42, W1, 0.01); return s.box(0, 0.17, 0, 0.52, 0.05, 0.415, W1); }, [0x9a7a54, 0x80684a, 0xa88a60]],
  keg: [() => new Shape().lathe([[0.17, 0], [0.21, 0.25], [0.17, 0.5], [0.15, 0.5], [0, 0.48]], 10, W1).lathe([[0.205, 0.1], [0.215, 0.14]], 10, [0.3, 0.3, 0.3]).lathe([[0.215, 0.36], [0.205, 0.4]], 10, [0.3, 0.3, 0.3]), [0x8a6a48, 0x7a5c40]],
  sack: [() => new Shape().lump(0.28, 1.1, 13, W1, 8), [0xb0a080, 0x9a8a6a]],
  bucket: [() => new Shape().lathe([[0.11, 0], [0.15, 0.28], [0.135, 0.28], [0.1, 0.05], [0, 0.05]], 10, W1), [0x8a8c90, 0x7a6448]],
  jar: [() => new Shape().lathe([[0.1, 0], [0.2, 0.2], [0.18, 0.38], [0.08, 0.5], [0.1, 0.56], [0, 0.52]], 10, W1), [0xa8603a, 0xc08858, 0x4a6a80, 0x8a5a3a]],
  drum: [() => new Shape().lathe([[0.28, 0], [0.28, 0.28], [0.3, 0.3], [0.28, 0.32], [0.28, 0.58], [0.3, 0.6], [0.28, 0.62], [0.28, 0.86], [0.26, 0.88], [0, 0.87]], 12, W1), [0x5a6040, 0x7a3a2a, 0x4a5058]],
  case: [() => new Shape().box(0, 0, 0, 0.6, 0.36, 0.4, W1, 0.03).box(0, 0.16, 0, 0.62, 0.04, 0.42, [0.3, 0.3, 0.3]).box(0, 0.36, 0, 0.2, 0.03, 0.05, [0.3, 0.3, 0.3]), [0x8a949c, 0xc0c4c8, 0xb07a3a, 0x5a6a78]],
  books: [() => new Shape().box(0, 0, 0, 0.26, 0.06, 0.19, W1, 0.008).box(0.02, 0.06, 0.01, 0.22, 0.05, 0.16, [0.7, 0.9, 0.7], 0.008).box(-0.01, 0.11, 0, 0.2, 0.05, 0.15, [0.8, 0.8, 1], 0.008), [0x7a3a2a, 0x3a4a6a, 0x6a5a3a]],
  bottle: [() => new Shape().lathe([[0.04, 0], [0.04, 0.18], [0.015, 0.24], [0.015, 0.3], [0, 0.3]], 7, W1), [0x2a4a2a, 0x5a3a1a, 0x3a4a5a]],
};
const geos = {};
let bitMat = null;
function bitsMaterial() {
  if (bitMat) return bitMat;
  bitMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), 'bits', {
    vbegin: `{ vec3 ip = instanceMatrix[3].xyz; float far_ = length(ip - cameraPosition); transformed *= 1. - smoothstep(38., 55., far_); }`,
    fhead: 'uniform vec3 uBounce;',
    color: 'diffuseColor.rgb *= .8 + .4 * texture2D(uNoise, vW.xz * 3.1 + vW.y * 2.).b; diffuseColor.rgb *= 1. - uWet * .3;',
    light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * (uLoose + uBounce * .5);',
  });
  return bitMat;
}

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
export function clutterMeshes(bits, at) {
  const groups = new Map();
  for (const b of bits) { if (!SHAPES[b.k]) continue; const k = b.k + '|' + Math.floor(b.z / 80); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b); }
  const root = new THREE.Group(), mat = bitsMaterial();
  for (const [k, list] of groups) {
    const kind = k.split('|')[0], [make, cols] = SHAPES[kind];
    const im = new THREE.InstancedMesh(geos[kind] ||= make().geo(), mat, list.length);
    const lie = /^(paper|plank|leaf|straw|twig|petal)$/.test(kind);
    list.forEach((b, i) => {
      const y = at ? at(b.x, b.z) : b.y;
      let tx = 0, tz = 0;
      if (at && lie) { tx = Math.atan2(at(b.x, b.z - 0.3) - at(b.x, b.z + 0.3), 0.6); tz = Math.atan2(at(b.x + 0.3, b.z) - at(b.x - 0.3, b.z), 0.6); }
      Q.setFromEuler(E.set(tx, b.ry, tz, 'XZY'));
      im.setMatrixAt(i, M4.compose(P.set(b.x, y - 0.005, b.z), Q, S.setScalar(b.s)));
      im.setColorAt(i, C.set(cols[Math.floor(b.c * cols.length) % cols.length]));
    });
    im.receiveShadow = true; im.castShadow = false; im.computeBoundingSphere(); root.add(im);
  }
  return root;
}

// ---------------------------------------------------------------- decals
const cell = k => { const i = DECALS.indexOf(k); return [(i % 4) / 4, (3 - Math.floor(i / 4)) / 4]; };
// Multiply blending that leaves the destination alpha alone.
const MULTIPLY = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };

function sheet() { return { p: [], n: [], t: [], c: [], i: [] }; }
function grid(G, n, f, k, col) {
  // f(u, v) -> [x, y, z]; u, v in 0..1
  const o = G.p.length / 3, [cu, cv] = k ? cell(k) : [0, 0], sc = k ? 0.25 : 1;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const u = i / n, v = j / n, q = f(u, v);
    G.p.push(q[0], q[1], q[2]); G.n.push(...(G.nrm || [0, 1, 0])); G.t.push(cu + u * sc, cv + v * sc); G.c.push(...col);
    if (i < n && j < n) { const a = o + j * (n + 1) + i; G.i.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  }
}
function toGeo(G) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(G.t, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(G.c, 4)); g.setIndex(G.i);
  return g;
}
const own = (m, order) => { m.userData.own = true; m.renderOrder = order; m.matrixAutoUpdate = false; return m; };

let stainMat = null, paintMat = null, paintInMat = null, shadeMat = null;
async function decalMats() {
  const map = await decalAtlas();
  stainMat ||= new THREE.ShaderMaterial({ ...MULTIPLY, side: THREE.DoubleSide, uniforms: { map: { value: map } },
    vertexShader: 'attribute vec4 color; varying vec2 vU; varying float vA; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vA=color.a*(1.-smoothstep(40.,70.,length(w.xyz-cameraPosition))); gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vU; varying float vA; void main(){ float a=texture2D(map,vU).a*vA; gl_FragColor=vec4(mix(vec3(1.),vec3(.3,.26,.22),a),1.); }' });
  const opts = { map, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };
  paintMat ||= patch(new THREE.MeshStandardMaterial(opts), 'decal', {
    color: 'diffuseColor.a *= vAO; diffuseColor.rgb *= .85;',
    normal: 'normal = normalize((viewMatrix * vec4(vWN, 0.)).xyz);',
    light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uLoose;',
  });
  // indoors the vertex colour carries the light baked into the wall behind
  paintInMat ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { map: { value: map }, uBake: U.uBake },
    vertexShader: 'attribute vec4 color; varying vec2 vU; varying vec4 vC; void main(){ vU=uv; vC=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform sampler2D map; uniform float uBake; varying vec2 vU; varying vec4 vC; void main(){ vec4 t=texture2D(map,vU); gl_FragColor=vec4(t.rgb*.85*(vC.rgb*uBake+.12), t.a*vC.a); }' });
}

const WALLS = /^(block|store|house|bankFront|smithy|barracks|hangar|habitat|diner|shack|container|roofCottage)/;
// Finds bare stretches of wall on a model: spots with nothing standing in front of them.
function bareSpots(md, want, r, indoor) {
  const out = [];
  const faces = md.parts.flatMap(p => (p.faces || []).filter(f => Math.abs(f.n[1]) < 0.1 && Math.abs(f.v[1]) > 0.99 && f.hw > 0.7 && f.hh > 0.7 && !/^(glass|wool|cloth|sail|banner|leaf|carpet|leather)$/.test(p.name) && (!indoor || f.n[0] * f.c[0] + f.n[2] * f.c[2] < 0)).map(f => ({ ...f, p })));
  if (!faces.length) return out;
  faces.sort((a, b) => b.hw * b.hh - a.hw * a.hh);
  const tris = [];
  for (const p of md.parts) {
    const A = p.geo.attributes.position.array, I = p.geo.index.array;
    for (let i = 0; i < I.length; i += 3) tris.push([A, I[i] * 3, I[i + 1] * 3, I[i + 2] * 3]);
  }
  for (const f of faces.slice(0, 8)) {
    const n = f.n, u = [n[2], 0, -n[0]]; // rightward as seen from in front
    const y0 = Math.max(f.c[1] - f.hh, 0.9), y1 = Math.min(f.c[1] + f.hh, indoor ? 2.9 : 3.2);
    if (y1 - y0 < 1) continue;
    const plane = f.c[0] * n[0] + f.c[2] * n[2], mid = f.c[0] * u[0] + f.c[2] * u[2];
    // anything within reach in front of this wall
    const obs = [];
    for (const [A, a, b, c] of tris) {
      const da = A[a] * n[0] + A[a + 2] * n[2] - plane, db = A[b] * n[0] + A[b + 2] * n[2] - plane, dc = A[c] * n[0] + A[c + 2] * n[2] - plane;
      if (Math.max(da, db, dc) < 0.012 || Math.min(da, db, dc) > (indoor ? 1.2 : 0.5)) continue;
      const lo = Math.min(A[a + 1], A[b + 1], A[c + 1]), hi = Math.max(A[a + 1], A[b + 1], A[c + 1]);
      if (hi < y0 - 0.3 || lo > y1 + 0.3) continue;
      const sa = A[a] * u[0] + A[a + 2] * u[2] - mid, sb = A[b] * u[0] + A[b + 2] * u[2] - mid, sc = A[c] * u[0] + A[c + 2] * u[2] - mid;
      obs.push([Math.min(sa, sb, sc), Math.max(sa, sb, sc), lo, hi]);
    }
    let got = 0;
    for (let t = 0; t < 24 && got < want; t++) {
      const h = 0.45, s = r.range(-f.hw + 0.6, f.hw - 0.6), y = r.range(Math.max(y0 + h, 1.4), Math.max(Math.max(y0 + h, 1.4), Math.min(y1 - h, 2.3)));
      if (y + h > y1 + 0.01) continue;
      if (obs.some(o => o[1] > s - h && o[0] < s + h && o[3] > y - h && o[2] < y + h)) continue;
      obs.push([s - 1.5, s + 1.5, y - 2, y + 2]); got++;
      const c = [f.c[0] + u[0] * s, y, f.c[2] + u[2] * s];
      let light = null;
      const B = f.p.geo.attributes.bake;
      if (B) {
        const A = f.p.geo.attributes.position.array; let best = 1e9, bi = f.at;
        for (let i = 0; i < B.count; i++) { const d = Math.abs(A[i * 3] - c[0]) + Math.abs(A[i * 3 + 1] - c[1]) + Math.abs(A[i * 3 + 2] - c[2]); if (d < best) { best = d; bi = i; } }
        light = [B.getX(bi), B.getY(bi), B.getZ(bi)];
      }
      out.push({ c, n, u, light });
    }
  }
  return out;
}

function floorLight(md, x, z) {
  let best = 1e9, L = [0.3, 0.3, 0.3];
  for (const p of md.parts) {
    const B = p.geo.attributes.bake; if (!B) continue;
    const A = p.geo.attributes.position.array, N = p.geo.attributes.normal.array;
    for (let i = 0; i < B.count; i++) { if (N[i * 3 + 1] < 0.9 || Math.abs(A[i * 3 + 1]) > 0.05) continue; const d = Math.abs(A[i * 3] - x) + Math.abs(A[i * 3 + 2] - z); if (d < best) { best = d; L = [B.getX(i), B.getY(i), B.getZ(i)]; } }
  }
  return L;
}

export async function decalMeshes(L, plan, lib, at) {
  await decalMats();
  const stain = sheet(), paint = sheet(), root = new THREE.Group(), r = rng(L.seed + 77);
  const room = L.indoor ? lib['r_' + L.id] : null;
  for (const m of plan.marks) {
    const painted = PAINTED.has(m.k), G = painted ? paint : stain, c = Math.cos(m.ry), s = Math.sin(m.ry);
    const col = painted && room ? [...floorLight(room, m.x, m.z), m.a] : [1, 1, 1, m.a];
    const n = room ? 1 : Math.min(8, Math.max(1, Math.ceil(Math.max(m.w, m.l) / 1.5)));
    grid(G, n, (u, v) => { const lx = (u - 0.5) * m.w, lz = (0.5 - v) * m.l, x = m.x + lx * c + lz * s, z = m.z - lx * s + lz * c; return [x, (at ? at(x, z) : 0) + 0.02, z]; }, m.k, col);
  }
  const wall = plan.theme?.wall || [];
  if (wall.length) {
    let budget = room ? 5 : 24;
    const near = L.items.filter(it => !it.prim && !it.tag && lib[it.m] && (it.room || WALLS.test(it.m)) && (it.room || Math.hypot(it.x - L.cx, it.z - L.cz) < 70 || (L.course && Math.abs(it.x - L.course.cx(-it.z)) < L.course.w + 30)));
    for (const it of near) {
      if (budget <= 0) break;
      const md = lib[it.m];
      if (!md.parts.some(p => p.faces?.length)) continue;
      md.spots ||= bareSpots(md, room ? 2 : 1, rng(md.name.length * 31 + 7), !!room);
      const c = Math.cos(it.ry), s = Math.sin(it.ry), rot = v => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
      for (const sp of md.spots) {
        if (budget <= 0 || r() < (room ? 0.5 : 0.3)) continue;
        const n = rot(sp.n), u = rot(sp.u), o = rot(sp.c), q = [it.x + o[0] * it.s, it.y + o[1] * it.s, it.z + o[2] * it.s];
        // only walls that face the people looking at them
        if (!room) { const tx = L.course ? L.course.cx(-q[2]) - q[0] : L.cx - q[0], tz = L.course ? 0 : L.cz - q[2]; if (n[0] * tx + n[2] * tz < 0) continue; }
        const k = r.pick(wall), size = (k === 'enlist' || k === 'land' ? 1.0 : k === 'vent' ? 0.8 : 0.9) * r.range(0.9, 1.1), tilt = k === 'enlist' || k === 'land' ? r.range(-0.06, 0.06) : 0;
        paint.nrm = n; budget--;
        grid(paint, 1, (a, b) => { const x = (a - 0.5) * size, y = (b - 0.5) * size, X = x * Math.cos(tilt) - y * Math.sin(tilt), Y = x * Math.sin(tilt) + y * Math.cos(tilt); return [q[0] + u[0] * X + n[0] * 0.012, q[1] + Y, q[2] + u[2] * X + n[2] * 0.012]; }, k, room ? [...(sp.light || [0.3, 0.3, 0.3]), 1] : [1, 1, 1, 1]);
      }
    }
  }
  if (stain.i.length) root.add(own(new THREE.Mesh(toGeo(stain), stainMat), 2));
  if (paint.i.length) { const m = own(new THREE.Mesh(toGeo(paint), room ? paintInMat : paintMat), 3); m.receiveShadow = true; root.add(m); }
  return root;
}

// ---------------------------------------------------------------- contact shadows
const BLOB = `float blob(vec2 p, vec2 core){ vec2 d=max(abs(p)-core,0.)/(1.-core); float r=length(d); return 1.-smoothstep(0.,1.,r); }`;

// Soft darkening where standing things meet the ground.
export function shadeMesh(list, at, k = 0.5) {
  if (!list.length) return null;
  shadeMat ||= new THREE.ShaderMaterial({ ...MULTIPLY, side: THREE.DoubleSide,
    vertexShader: 'attribute vec4 color; varying vec2 vU; varying vec4 vC; void main(){ vU=uv*2.-1.; vC=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: BLOB + 'varying vec2 vU; varying vec4 vC; void main(){ float a=blob(vU,vC.xy)*vC.a; gl_FragColor=vec4(vec3(1.-a),1.); }' });
  const G = sheet();
  for (const f of list) {
    const pad = Math.min(1.2, 0.35 + Math.min(f.h, 4) * 0.2), hw = f.hw + pad, hd = f.hd + pad, c = Math.cos(f.ry), s = Math.sin(f.ry);
    const core = f.round ? [0.1, 0.1] : [Math.max(0, f.hw - pad * 0.5) / hw, Math.max(0, f.hd - pad * 0.5) / hd];
    const n = at ? Math.min(6, Math.max(1, Math.ceil(Math.max(hw, hd) / 2))) : 1;
    grid(G, n, (u, v) => { const lx = (u - 0.5) * 2 * hw, lz = (0.5 - v) * 2 * hd, x = f.x + lx * c + lz * s, z = f.z - lx * s + lz * c; return [x, (at ? at(x, z) : 0) + 0.03, z]; }, null, [core[0], core[1], 0, k]);
  }
  return own(new THREE.Mesh(toGeo(G), shadeMat), 1);
}

// The same under people, animals and vehicles, renewed every frame.
export class Contacts {
  constructor(parent, max = 96) {
    this.max = max; this.n = 0;
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.B = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.T = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('ia', this.A); g.setAttribute('ib', this.B); g.setAttribute('it', this.T); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...MULTIPLY, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 ia, ib; attribute vec2 it; varying vec2 vU; varying float vA;
        void main(){ vU=position.xz; vA=ib.w; vec2 q=position.xz*ib.xy; float c=cos(ia.w), s=sin(ia.w); vec2 o=vec2(q.x*c+q.y*s, -q.x*s+q.y*c);
          gl_Position=projectionMatrix*viewMatrix*vec4(ia.xyz+vec3(o.x, dot(o,it)+.04, o.y),1.); }`,
      fragmentShader: 'varying vec2 vU; varying float vA; void main(){ float r=length(vU); float a=(1.-smoothstep(.15,1.,r)); a=a*a*(3.-2.*a)*.6+(1.-smoothstep(0.,.6,r))*.4; gl_FragColor=vec4(vec3(1.-a*vA),1.); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(x, y, z, yaw, hw, hd, a, at) {
    if (this.n >= this.max || a <= 0.01) return;
    const i = this.n++;
    this.A.array.set([x, y, z, yaw], i * 4); this.B.array.set([hw, hd, 0, a], i * 4);
    this.T.array[i * 2] = at ? (at(x + 0.5, z) - at(x - 0.5, z)) : 0; this.T.array[i * 2 + 1] = at ? (at(x, z + 0.5) - at(x, z - 0.5)) : 0;
  }
  end() { this.g.instanceCount = this.n; this.A.needsUpdate = this.B.needsUpdate = this.T.needsUpdate = true; }
}

// ---------------------------------------------------------------- light in the air indoors
// Each shaft is a sheared box. Light enters through the face at w = 0 and travels along `dir`.
// The post chain marches view rays through these boxes, stopping at whatever stands in the way.
export const MAX_SHAFTS = 8;
function volume({ o, u, v, dir, len, spread = 0, round = false, bars = [0, 0], color, gain }) {
  return { inv: new THREE.Matrix4().makeBasis(u, v, dir.clone().multiplyScalar(len)).setPosition(o).invert(), color: new THREE.Color(color).multiplyScalar(gain), p: new THREE.Vector4(spread, round ? 1 : 0, bars[0], bars[1]), dir, o, len, r: Math.max(u.length(), v.length()) * (1 + spread) };
}

// Windows and ceiling lamps of a room, found from its glowing surfaces.
function openings(md, name) {
  const p = md.parts.find(q => q.name === name); if (!p) return [];
  const A = p.geo.attributes.position.array, Cc = p.geo.attributes.color.array, I = p.geo.index.array, out = [];
  for (let i = 0; i < I.length; i += 3) {
    const box = new THREE.Box3(); for (let k = 0; k < 3; k++) box.expandByPoint(P.fromArray(A, I[i + k] * 3));
    let hit = out.find(o => o.box.clone().expandByScalar(0.05).intersectsBox(box));
    if (!hit) { const c = I[i] * 4; out.push(hit = { box: box.clone(), col: new THREE.Color(Cc[c], Cc[c + 1], Cc[c + 2]) }); }
    hit.box.union(box);
  }
  return out;
}

export function roomShafts(L, md, look) {
  const root = [], V = (x, y, z) => new THREE.Vector3(x, y, z);
  const day = look.key === 'dayin' || look.key === 'bright' ? 1 : look.key === 'clinic' ? 0.6 : 0.35;
  for (const { box, col } of openings(md, 'pane')) {
    const c = box.getCenter(V()), s = box.getSize(V());
    const alongX = s.x > s.z, w = (alongX ? s.x : s.z) / 2, h = s.y / 2;
    const inward = alongX ? V(0, 0, -Math.sign(c.z)) : V(-Math.sign(c.x), 0, 0), side = alongX ? V(1, 0, 0) : V(0, 0, 1);
    const dir = inward.clone().multiplyScalar(0.8).addScaledVector(side, 0.25).add(V(0, -0.62, 0)).normalize();
    const len = Math.min(7, (c.y + h) / -dir.y), round = L.id === 'mars';
    root.push(volume({ o: c.addScaledVector(inward, 0.05), u: side.clone().multiplyScalar(w), v: V(0, h, 0), dir, len, spread: 0.15, round, bars: round || w > 1.4 ? [0, 0] : [2, Math.max(1, Math.round(h * 2 / 0.9))], color: col, gain: 0.5 * day / Math.max(1, w) }));
  }
  // cones under hanging lamps and ceiling panels
  const lamps = [];
  if (L.id === 'poolhall') for (const [x, z] of [[-3, -1.5], [-3, 3.5], [3, 3.5]]) for (const k of [-0.7, 0.7]) lamps.push([x, 1.86, z - k, 0.22, 1.1, 0xffd8a0, 0.6]);
  else if (L.id === 'bridge') { lamps.push([-3.4, 3.5, 0.6, 0.7, 2.8, 0x80c0ff, 0.12], [3, 3.4, 2.6, 0.5, 2.4, 0x6090ff, 0.08]); for (const l of L.lights) if (l.y > 2.4) lamps.push([l.x, 3.55, l.z, 0.4, 3, l.color, 0.08]); }
  else for (const l of L.lights) if (l.y > 2.4 && Math.abs(l.x) < L.room.room[0] - 1 && Math.abs(l.z) < L.room.room[1] - 1) lamps.push([l.x, Math.min(L.room.room[2] - 0.05, l.y + 0.3), l.z, 0.35, Math.min(l.y, 3), l.color, L.id === 'mars' ? 0.2 : 0.08]);
  for (const [x, y, z, r, len, color, gain] of lamps) root.push(volume({ o: V(x, y, z), u: V(r, 0, 0), v: V(0, 0, r), dir: V(0, -1, 0), len, spread: 2.2, round: true, color, gain }));
  return root.slice(0, MAX_SHAFTS);
}

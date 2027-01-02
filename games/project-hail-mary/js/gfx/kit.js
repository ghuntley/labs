// Set-building kit: a batcher that merges static geometry into one mesh per surface.
import * as THREE from 'three';
import { patch, atmos } from './atmos.js';
import { model, scatter, info } from './models.js';
import { loadSurfaces, noiseTex, surfaceMat, reliefOf, surfTex, UNPACK } from './surface.js';
import { chamferBox, chamferCyl, bevelFor, Solids, resolve, inPoly } from './shape.js';

export { loadSurfaces, noiseTex, surfTex, UNPACK };

/** Scanned surface. key 'name' or 'name:#tint' or 'name:#tint:wet'. Plain colours: '#rrggbb' with options. */
export function surface(key) {
  const made = surfaceMat(key); if (made) return made;
  if (mats.has(key)) return mats.get(key);
  const [name, tint, extra] = key.split(':');
  let m;
  if (name === 'glow') m = litMat(tint, +(extra || 2.5)); // lit panes and lamps: light behind a glazed face
  else if (name === 'glass') m = patch(new THREE.MeshStandardMaterial({ color: tint || '#88aacc', roughness: 0.05, metalness: 0.6, transparent: true, opacity: +(extra || 0.3), depthWrite: false, side: THREE.DoubleSide }), 'glass');
  else if (name === 'field') m = fieldMat(tint, +(extra || 1));
  else if (name === 'water') m = waterMat(tint || '#1c4a5a');
  else m = patch(new THREE.MeshStandardMaterial({ color: 0x808080, vertexColors: true }), 'none');
  m.userData.shared = true;
  mats.set(key, m); return m;
}
const mats = new Map();

/** A surface that gives off light: emissive, with a little body and a glazed sheen. */
export function litMat(col, k = 2, o = {}) {
  const c = new THREE.Color(col);
  return patch(new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(o.body ?? 0.1), emissive: c, emissiveIntensity: k, roughness: o.rough ?? 0.5, metalness: o.metal ?? 0 }), 'lit');
}

export function waterMat(col = '#1c4a5a', o = {}) {
  const m = patch(new THREE.MeshStandardMaterial({ color: col, roughness: 0.1, metalness: 0.0, transparent: true, opacity: o.opacity ?? 0.86 }), 'water', sh => {
    sh.uniforms.tNoise = { value: noiseTex() };
    sh.fragmentShader = 'uniform sampler2D tNoise; uniform float uTime;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', `
      vec2 wq = vFogW.xz;
      vec2 w1 = texture2D(tNoise, wq * 0.11 + vec2(uTime * 0.02, uTime * 0.013)).rg - 0.5, w2 = texture2D(tNoise, wq * 0.27 - vec2(uTime * 0.017, -uTime * 0.021)).rg - 0.5;
      vec2 w3 = texture2D(tNoise, wq * 0.9 + vec2(-uTime * 0.03, uTime * 0.02)).gr - 0.5;
      float wf = 0.2 / (1.0 + length(vViewPosition) * 0.03);
      vec3 wn = normalize(vec3((w1.x + w2.y + w3.x) * wf, 1.0, (w1.y + w2.x + w3.y) * wf));
      normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);`)
      .replace('#include <emissivemap_fragment>', `float wfr = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 4.0);
        totalEmissiveRadiance += diffuseColor.rgb * 0.12 + uFogCol * wfr * 0.55; diffuseColor.a = mix(diffuseColor.a, 1.0, wfr);`);
  });
  return m;
}

/** Translucent energy field. */
export function fieldMat(col = '#60c0ff', k = 1) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color(col).multiplyScalar(k) }, uTime: atmos.uTime, tNoise: { value: noiseTex() }, uA: { value: 1 } },
    vertexShader: 'varying vec3 vN, vV, vW; varying vec2 vU; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vU = uv; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uC; uniform float uTime, uA; uniform sampler2D tNoise; varying vec3 vN, vV, vW; varying vec2 vU;
      void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.5);
        float n = texture2D(tNoise, vW.xz * 0.15 + vec2(0.0, vW.y * 0.2 - uTime * 0.05)).r;
        float l = smoothstep(0.9, 1.0, sin(vW.y * 9.0 - uTime * 2.0) * 0.5 + 0.5) * 0.15;
        gl_FragColor = vec4(uC * max(0.0, 0.04 + f * 0.9 + l + (n - 0.45) * 0.2) * uA, 1.0); }` });
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n3 = new THREE.Matrix3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3(), _f = new THREE.Vector3();
const SOFT = new Set(['glow', 'glass', 'field', 'water']);

/** Batches static geometry. All calls take a surface key first. */
export class Kit {
  constructor() {
    this.b = new Map(); this.root = new THREE.Group(); this.stack = [new THREE.Matrix4()]; this.inst = new Map();
    this.detail = 1; this.lamps = []; this.fires = []; this.ticks = []; this.spots = {}; this.own = []; this.shade = 1; this.needs = new Set();
    this.pieces = []; this.solids = new Solids(); this.placed = []; this.unit = 1; this.reach = 45;
  }
  get M() { return this.stack[this.stack.length - 1]; }
  /** Geometry added inside fn casts no shadow. */
  unlit(fn) { this.noCast = true; fn(); this.noCast = false; return this; }
  /** Run fn in a transformed frame. */
  at(x, y, z, ry, fn, s = 1) {
    if (typeof ry === 'function') { fn = ry; ry = 0; }
    this.stack.push(this.M.clone().multiply(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.setScalar(s))));
    fn(); this.stack.pop(); return this;
  }
  bucket(key, lit) {
    const id = lit ? key + '|' : key; let b = this.b.get(id);
    if (!b) { this.b.set(id, b = { key, lit, p: [], n: [], uv: [], c: [], i: [], rel: reliefOf(key) }); this.needs.add(key.split(':')[0]); }
    return b;
  }
  /** Is a point near enough to the middle of the set to deserve fine work? */
  near(x, y, z, r = 0) { _v.set(x, y, z).applyMatrix4(this.M); const c = this.stage || [0, 0]; return Math.hypot(_v.x - c[0], _v.z - c[1]) - r < this.reach; }
  /** Add a BufferGeometry. o: { x,y,z, rx,ry,rz, s, sx,sy,sz, uv:'box'|'keep', ao, shape } */
  add(key, geo, o = {}) {
    const b = this.bucket(key, o.cast === false || this.noCast), base = b.p.length / 3;
    const sc = o.s ?? 1;
    const L = new THREE.Matrix4().compose(_p.set(o.x || 0, o.y || 0, o.z || 0), _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), _s.set(sc * (o.sx || 1), sc * (o.sy || 1), sc * (o.sz || 1)));
    const W = this.M.clone().multiply(L); _n3.getNormalMatrix(W);
    const P = geo.attributes.position, N = geo.attributes.normal, UV = geo.attributes.uv, C = geo.attributes.color;
    const kind = key.split(':')[0], shape = o.shape || geo.userData.shape || null, rel = b.rel, pn = shape?.pn;
    const rep = rel?.rep || 0;
    const k = 1 / ((rep || 2) * (o.uvs || 1)), keep = !o.planar && (o.uv === 'keep' || !rep);
    const flip = W.determinant() < 0, shade = o.shade ?? this.shade, col = o.col;
    const nv = P.count, track = !o.loose && !SOFT.has(kind);
    const LP = track && rel ? new Float32Array(nv * 3) : null, WP = track && rel ? new Float32Array(nv * 3) : null, WN = track && rel ? new Float32Array(nv * 3) : null;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < nv; i++) {
      _v.fromBufferAttribute(P, i); _n.fromBufferAttribute(N, i);
      if (pn) _f.set(pn[i * 3], pn[i * 3 + 1], pn[i * 3 + 2]); else _f.copy(_n);
      if (track) { lo[0] = Math.min(lo[0], _v.x); lo[1] = Math.min(lo[1], _v.y); lo[2] = Math.min(lo[2], _v.z); hi[0] = Math.max(hi[0], _v.x); hi[1] = Math.max(hi[1], _v.y); hi[2] = Math.max(hi[2], _v.z); }
      if (LP) _v.toArray(LP, i * 3);
      if (o.planar) b.uv.push(_v.x * k, -_v.z * k);
      else if (!keep) { // box projection in the piece's own scaled frame, so rotated pieces keep straight courses
        const lx = _v.x * sc * (o.sx || 1), lz = _v.z * sc * (o.sz || 1), ax = Math.abs(_f.x), ay = Math.abs(_f.y), az = Math.abs(_f.z);
        const w = _w.copy(_v).applyMatrix4(W);
        if (ay > ax && ay > az) b.uv.push(w.x * k, -w.z * k);
        else if (ax > az) b.uv.push((lz + (o.z || 0)) * k * Math.sign(_f.x || 1) * -1, w.y * k);
        else b.uv.push((lx + (o.x || 0)) * k * Math.sign(_f.z || 1), w.y * k);
      } else b.uv.push(UV ? UV.getX(i) : 0, UV ? UV.getY(i) : 0);
      _v.applyMatrix4(W); _n.applyMatrix3(_n3).normalize();
      b.p.push(_v.x, _v.y, _v.z); b.n.push(_n.x, _n.y, _n.z);
      if (WP) { _v.toArray(WP, i * 3); _n.toArray(WN, i * 3); }
      let g = shade;
      if (o.ao !== false && Math.abs(_n.y) < 0.7) g *= 0.62 + 0.38 * Math.min(1, Math.max(0, (_v.y - (this.floorY || 0)) / 1.6));
      if (C) b.c.push(C.getX(i) * g, C.getY(i) * g, C.getZ(i) * g); else if (col) b.c.push(col[0] * g, col[1] * g, col[2] * g); else b.c.push(g, g, g);
    }
    const I = geo.index;
    const n = I ? I.count : nv, i0 = b.i.length;
    for (let i = 0; i < n; i += 3) {
      const a = I ? I.getX(i) : i, c = I ? I.getX(i + 1) : i + 1, d = I ? I.getX(i + 2) : i + 2;
      if (flip) b.i.push(base + a, base + d, base + c); else b.i.push(base + a, base + c, base + d);
    }
    if (nv && (kind === 'water' || kind === 'pic' || kind === 'glow' || kind === 'glass')) this.note(kind, W, P);
    if (track && nv) {
      let solid = null;
      if (!o.planar && shape?.kind !== 'ground' && shape?.kind !== 'sheet') {
        // sheets are given a little body behind their face
        const l2 = lo.slice(), h2 = hi.slice();
        for (let a = 0; a < 3; a++) if (h2[a] - l2[a] < 0.01) { if (N.getComponent(0, a) >= 0) l2[a] -= 0.3; else h2[a] += 0.3; }
        if (shape?.kind === 'arc') { const pad = shape.pad || 0.4; l2[0] -= pad; l2[2] -= pad; h2[0] += pad; h2[2] += pad; }
        let test = shape?.test || null;
        if (shape?.kind === 'cyl') { const { r0, r1, h } = shape; test = (x, y, z) => Math.hypot(x, z) <= r0 + (r1 - r0) * (y / h + 0.5); }
        if (shape?.kind === 'ball') { const r = shape.r; test = (x, y, z) => x * x + y * y + z * z <= r * r; }
        const c = _v.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2).applyMatrix4(W);
        if (Math.hypot(c.x, c.z) - Math.max(hi[0] - lo[0], hi[2] - lo[2]) < 80) solid = this.solids.add(W, l2, h2, test, { key, shape: shape?.kind || 'mesh', flat: hi[1] - lo[1] < 0.01 });
      }
      if (rel) {
        let idx = null;
        if (I || flip) { idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = b.i[i0 + i] - base; }
        const sh = shape?.kind === 'ball' ? { kind: 'shell', max: shape.r * 0.2 } : shape;
        this.pieces.push({ b, base, nv, W, L: LP, P: WP, N: WN, I: idx, shape: sh, solid, depth: rel.depth * (o.uvs || 1), scale: o.relief ?? 1, seam: o.seam === false ? 0 : rel.seam * this.unit, wear: o.wear ?? 1, clip: o.clip });
      }
    } else if (rel) this.pieces.push({ b, base, nv, shape: null, scale: o.relief ?? 0.6, wear: 0, depth: rel.depth });
    geo.dispose();
    return this;
  }
  /** Remember where water lies and where things hang on walls, so that dressing keeps clear of them. */
  note(kind, W, P) {
    const b = new THREE.Box3().setFromBufferAttribute(P).applyMatrix4(W), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    if (kind === 'water') (this.waters ||= []).push({ x: c.x, z: c.z, y: c.y, r: Math.max(s.x, s.z) / 2 });
    else if (s.y > 0.3 && Math.max(s.x, s.z) < 30) (this.hung ||= []).push({ x: c.x, y: c.y, z: c.z, w: Math.max(s.x, s.z), h: s.y });
  }
  // deep relief draws its own broken edges; shallower finishes get a true chamfer
  fine(key, x, y, z, r) { const rel = reliefOf(key); return !!rel && rel.depth < 0.03 && this.near(x, y, z, r); }
  /** Box with its base at y. */
  box(key, x, y, z, w, h, d, o = {}) {
    const rows = h > 2 && o.ao !== false ? (h > 4 ? [0, 0.6 / h, 1.6 / h, 1] : [0, 1 / 3, 2 / 3, 1]) : [0, 1];
    const u = this.unit, bev = o.bev ?? (this.fine(key, x, y, z, Math.max(w, d) / 2) ? bevelFor(w / u, h / u, d / u) * u : 0);
    return this.add(key, chamferBox(w, h, d, bev, rows), { ...o, x, y: y + h / 2, z });
  }
  /** Small ornament: a plain block that neither blocks nor needs surveying. */
  bit(key, x, y, z, w, h, d, o = {}) { return this.add(key, new THREE.BoxGeometry(w, h, d), { loose: true, ao: false, cast: false, ...o, x, y: y + h / 2, z }); }
  cyl(key, x, y, z, r, h, o = {}) {
    const rep = reliefOf(key)?.rep, r1 = o.r1 ?? r, seg = o.seg || 20, u = this.unit;
    const bev = o.bev ?? (!o.open && this.fine(key, x, y, z, r) ? bevelFor(r * 2 / u, h / u, r * 2 / u) * u : 0);
    const k = rep ? 1 / (rep * (o.uvs || 1)) : 0;
    const g = chamferCyl(r1, r, h, seg, bev, { open: !!o.open, flutes: this.detail ? o.flutes : 0, round: r < 0.1, circ: k ? Math.max(1, Math.round(Math.PI * 2 * r * k)) : 1, vk: k || 1 / h, uk: k || 0.5 / r, ox: k ? x : 0, oz: k ? z : 0 });
    return this.add(key, g, { uv: 'keep', ...o, x, y: y + (o.rx || o.rz ? 0 : h / 2), z });
  }
  ball(key, x, y, z, r, o = {}) { return this.add(key, new THREE.SphereGeometry(r, o.seg || 16, o.rings || 10, 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI), { shape: { kind: 'ball', r }, ...o, x, y, z }); }
  lathe(key, x, y, z, prof, o = {}) { const r = Math.max(...prof.map(p => p[0])); return this.add(key, new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), o.seg || 24), { shape: { kind: 'shell', max: r * 0.2 }, ...o, x, y, z }); }
  torus(key, x, y, z, R, r, o = {}) { return this.add(key, new THREE.TorusGeometry(R, r, 8, o.seg || 32, o.arc || Math.PI * 2).rotateX(o.upright ? 0 : Math.PI / 2), { shape: { kind: 'shell', max: r * 0.25, test: () => false }, ...o, x, y, z }); }
  /** Extrude an (x,z) outline upward from y. */
  prism(key, pts, y, h, o = {}) {
    const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    for (const h of o.holes || []) s.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))));
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: !!o.bev, bevelSize: o.bev || 0, bevelThickness: o.bev || 0, bevelSegments: 1, curveSegments: 8 }).rotateX(-Math.PI / 2);
    const test = (x, _, z) => inPoly(pts, x, z) && !(o.holes || []).some(q => inPoly(q, x, z));
    return this.add(key, g, { shape: { kind: 'facets', thick: h, test }, ...o, y });
  }
  /** Extrude an (x,y) outline along z, centred on z. */
  wallShape(key, pts, x, y, z, d, o = {}) {
    const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
    for (const h of o.holes || []) s.holes.push(new THREE.Path(h.map(([a, b]) => new THREE.Vector2(a, b))));
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -d / 2);
    const test = (px, py) => inPoly(pts, px, py) && !(o.holes || []).some(q => inPoly(q, px, py));
    return this.add(key, g, { shape: { kind: 'facets', thick: d, test }, ...o, x, y, z });
  }
  /** Gabled roof, ridge along x. */
  roof(key, x, y, z, w, h, d, o = {}) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]), { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
    return this.add(key, g, { shape: { kind: 'facets', thick: h, test: (_, py, pz) => Math.abs(pz) < d / 2 * (1 - py / h) }, ...o, x, y, z, ao: false });
  }
  /** Beam between two points. */
  beam(key, a, b, r, o = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const u = this.unit, bev = o.square && this.fine(key, a[0], a[1], a[2], L) ? bevelFor(r * 2 / u, L / u, r * 2 / u) * u : 0;
    const g = o.square ? chamferBox(r * 2, L, r * 2, bev) : new THREE.CylinderGeometry(o.r1 ?? r, r, L, o.seg || 8);
    const Q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    A.lerp(B, 0.5);
    if (o.square) { // keep the box in its own frame so its edges stay known
      const e = new THREE.Euler().setFromQuaternion(Q, 'YXZ');
      return this.add(key, g, { ...o, x: A.x, y: A.y, z: A.z, rx: e.x, ry: e.y, rz: e.z, ao: false });
    }
    g.applyQuaternion(Q);
    return this.add(key, g, { shape: { kind: 'shell', max: r * 0.25, test: () => false }, ...o, x: A.x, y: A.y, z: A.z, ao: false });
  }
  /** Upright picture facing +z, base at y. */
  pic(key, x, y, z, w, h, o = {}) { return this.add('pic:' + key, new THREE.PlaneGeometry(w, h, o.wave ? 12 : 1, o.wave ? 4 : 1).translate(0, h / 2, 0), { shape: { kind: 'sheet' }, ...o, x, y, z, ao: false }); }
  /** Picture lying on the floor. */
  mat(key, x, z, w, d, y = 0.015, o = {}) { (this.mats ||= []).push({ x, z, w, d, y, ry: o.ry || 0 }); return this.add('pic:' + key, new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), { shape: { kind: 'sheet' }, ...o, x, y, z, ao: false }); }
  /** Flat floor rectangle. */
  floor(key, x, z, w, d, y = 0, o = {}) { return this.add(key, new THREE.PlaneGeometry(w, d, Math.ceil(w / 4), Math.ceil(d / 4)).rotateX(-Math.PI / 2), { ...o, x, y, z }); }
  disc(key, x, z, r, y = 0, o = {}) { return this.add(key, new THREE.CircleGeometry(r, o.seg || 48).rotateX(-Math.PI / 2), { shape: { kind: 'flat', test: (px, _, pz) => px * px + pz * pz <= r * r }, ...o, x, y, z }); }

  /** Heightfield. h(x,z) -> y; col(x,z,y) -> [r,g,b]. */
  terrain(key, w, d, n, h, o = {}) {
    const g = new THREE.PlaneGeometry(w, d, n, Math.round(n * d / w)).rotateX(-Math.PI / 2).translate(o.x || 0, 0, o.z || 0);
    const P = g.attributes.position, C = new Float32Array(P.count * 3).fill(1);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), y = h(x, z); P.setY(i, y);
      if (o.col) C.set(o.col(x, z, y), i * 3);
    }
    if (o.flip) { const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 2]; I[i + 2] = t; } }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals();
    return this.add(key, g, { ao: false, uvs: o.uvs, planar: true, cast: false });
  }

  // ---- compound helpers
  /** Wall along local x from -w/2..w/2 with arched or square openings [{x,w,h,y,arch}]. */
  wall(key, x, z, w, h, d, ry = 0, holes = [], o = {}) {
    const hs = holes.map(q => archPts(q.x, q.y ?? 0.001, q.w, q.h, q.arch));
    return this.wallShape(key, [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], x, o.y || 0, z, d, { ry, holes: hs });
  }
  column(key, x, z, h, r = 0.35, o = {}) {
    const y = o.y || 0;
    this.box(key, x, y, z, r * 2.8, r * 0.8, r * 2.8);
    this.cyl(key, x, y + r * 0.8, z, r * 1.25, r * 0.3, { r1: r * 1.08, seg: 20 });
    this.cyl(key, x, y + r * 1.1, z, r, h - r * 2.3, { r1: r * 0.85, seg: 20, flutes: o.flutes ?? 14 });
    this.cyl(key, x, y + h - r * 1.2, z, r * 0.95, r * 0.2, { seg: 20 });
    this.cyl(key, x, y + h - r, z, r * 0.9, r * 0.6, { r1: r * 1.4, seg: 16 });
    this.box(o.cap || key, x, y + h - r * 0.4, z, r * 3, r * 0.4, r * 3);
    return this;
  }
  stairs(key, x, y, z, w, n, rise = 0.2, run = 0.35, ry = 0) {
    // one solid flight, so that its flanks run unbroken
    const pts = [[-run / 2, 0]];
    for (let i = 0; i < n; i++) pts.push([i * run - run / 2, rise * (i + 1)], [i * run + run / 2, rise * (i + 1)]);
    pts.push([(n - 0.5) * run, 0]);
    return this.wallShape(key, pts, x, y, z, w, { ry: ry + Math.PI / 2 });
  }
  rail(key, a, b, h = 1, o = {}) {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / (o.gap || 1.2)));
    for (let i = 0; i <= n; i++) { const t = i / n; this.box(key, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, o.r ? o.r * 2 : 0.08, h, o.r ? o.r * 2 : 0.08); }
    this.beam(key, [a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], o.r || 0.05, { square: true });
    if (!o.single) this.beam(key, [a[0], a[1] + h * 0.5, a[2]], [b[0], b[1] + h * 0.5, b[2]], (o.r || 0.05) * 0.6, { square: true });
    return this;
  }
  /** Balustrade with turned posts. */
  balustrade(key, a, b, h = 1) {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / 0.4));
    for (let i = 0; i <= n; i++) { const t = i / n; this.lathe(key, a[0] + (b[0] - a[0]) * t, a[1] + 0.1, a[2] + (b[2] - a[2]) * t, [[0.09, 0], [0.09, 0.06], [0.06, 0.1], [0.1, 0.24], [0.09, 0.34], [0.045, 0.58], [0.05, h - 0.3], [0.08, h - 0.26], [0.08, h - 0.18]], { seg: 10 }); }
    this.beam(key, [a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.09, { square: true });
    this.beam(key, [a[0], a[1] + 0.06, a[2]], [b[0], b[1] + 0.06, b[2]], 0.09, { square: true });
    return this;
  }

  // ---- dressing
  put(name, x, y, z, ry = 0, s = 1, o = {}) {
    const m = model(name, o); m.position.set(x, y, z).applyMatrix4(this.M);
    const e = new THREE.Euler().setFromRotationMatrix(this.M, 'YXZ'); m.rotation.y = ry + e.y; m.scale.setScalar(s);
    const e2 = info(name);
    if (e2 && y > 0.8 && /banner|sconce|neon|mirror|frame|shield/.test(name)) (this.hung ||= []).push({ x: m.position.x, y: m.position.y + (e2.lo[1] + e2.hi[1]) / 2 * s, z: m.position.z, w: (e2.hi[0] - e2.lo[0]) * s, h: (e2.hi[1] - e2.lo[1]) * s });
    if (e2 && name === 'door') (this.hung ||= []).push({ x: m.position.x, y: m.position.y + 1.5 * s, z: m.position.z, w: 2 * s, h: 3 * s });
    this.root.add(m); this.placed.push({ name, x: m.position.x, y: m.position.y, z: m.position.z, ry: m.rotation.y, s, obj: m }); return m;
  }
  /** Place a model scaled to a given height. */
  fit(name, x, y, z, h, ry = 0, o = {}) { const e = info(name); return this.put(name, x, y, z, ry, e ? h / (e.hi[1] - e.lo[1]) : 1, o); }
  many(name, x, y, z, ry = 0, s = 1, o) {
    const k = name + '|' + (o ? JSON.stringify(o) : '');
    if (!this.inst.has(k)) this.inst.set(k, { name, o, list: [] });
    _v.set(x, y, z).applyMatrix4(this.M); this.inst.get(k).list.push({ x: _v.x, y: _v.y, z: _v.z, ry, s }); return this;
  }
  lamp(x, y, z, c = '#ffa860', i = 20, d = 12, flicker = false) { _v.set(x, y, z).applyMatrix4(this.M); this.lamps.push({ x: _v.x, y: _v.y, z: _v.z, c, i, d, flicker }); return this; }
  fire(x, y, z, s = 1, light = true) { _v.set(x, y, z).applyMatrix4(this.M); this.fires.push({ x: _v.x, y: _v.y, z: _v.z, s }); if (light) this.lamps.push({ x: _v.x, y: _v.y + 1, z: _v.z, c: '#ff8a3a', i: 25 * s, d: 10 + 6 * s, flicker: true }); return this; }
  obj(o) { o.applyMatrix4(this.M); this.root.add(o); return o; }
  tick(fn) { this.ticks.push(fn); return this; }
  spot(name, x, z, ry = 0, y = 0) { _v.set(x, y, z).applyMatrix4(this.M); this.spots[name] = { x: _v.x, y: _v.y, z: _v.z, ry }; return this; }

  async build() {
    for (const f of this.deferred || []) f(); this.deferred = null;
    for (const [, key] of this.late || []) this.needs.add(key.split(':')[0]);
    await Promise.all([loadSurfaces([...this.needs]), ...(this.pending || [])]);
    for (const [m, key] of this.late || []) { m.material = surface(key); m.receiveShadow = false; this.dressLate(m); }
    this.beforeBuild?.(this);
    await loadSurfaces([...this.needs]);
    this.describe();
    for (const b of this.b.values()) {
      const key = b.key;
      const g = new THREE.BufferGeometry();
      if (b.Q) { g.setAttribute('aQ', new THREE.BufferAttribute(b.Q, 4)); g.setAttribute('aEdge', new THREE.BufferAttribute(b.E, 4)); g.setAttribute('aAux', new THREE.BufferAttribute(b.X, 4)); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setIndex(b.i); g.computeBoundingSphere();
      const kind = key.split(':')[0], mesh = new THREE.Mesh(g, surface(key));
      const soft = kind === 'glow' || kind === 'glass' || kind === 'field' || kind === 'water' || (kind === 'pic' && key.split(':').length > 3);
      mesh.castShadow = !soft && kind !== 'pic' && !b.lit; mesh.receiveShadow = !soft || kind === 'water';
      if (kind === 'glass' || kind === 'field') mesh.renderOrder = 4;
      mesh.userData.ownGeo = true; mesh.userData.key = key; this.root.add(mesh);
    }
    for (const { name, o, list } of this.inst.values()) this.root.add(scatter(name, list, o));
    this.afterBuild?.(this);
    this.b.clear(); this.inst.clear(); this.pieces = [];
    return this.root;
  }
  /** Work out, now that every solid is known, which edges stand open and how each surface curves. */
  describe() {
    for (const b of this.b.values()) if (b.rel) { const n = b.p.length / 3 * 4; b.Q = new Float32Array(n); b.E = new Float32Array(n); b.X = new Float32Array(n); }
    const land = this.land, c = this.stage || [0, 0];
    for (const pc of this.pieces) {
      const { b } = pc;
      if (!pc.W) { for (let i = 0; i < pc.nv; i++) { const o = (pc.base + i) * 4; b.X[o] = 3; b.X[o + 1] = pc.scale; } continue; }
      if (pc.solid) { const bx = pc.solid.box, dx = Math.max(bx.min.x - c[0], 0, c[0] - bx.max.x), dz = Math.max(bx.min.z - c[1], 0, c[1] - bx.max.z); if (Math.hypot(dx, dz) > this.reach) { pc.clip = false; pc.seam = 0; } }
      else if (pc.shape?.kind === 'box' || pc.shape?.kind === 'cyl' || pc.shape?.kind === 'facets') pc.clip = false;
      const own = pc.solid;
      resolve(pc, b.Q, b.E, b.X, (x, y, z) => !(land && y < land(x, z) + 0.01 && (!this.edge || Math.hypot(x, z) < this.edge(Math.atan2(z, x)))) && !this.solids.hit(x, y, z, own));
    }
  }
  dressLate(m) {
    const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, nv = P.count;
    const Q = new Float32Array(nv * 4), E = new Float32Array(nv * 4), X = new Float32Array(nv * 4);
    resolve({ W: new THREE.Matrix4(), P: P.array, N: N.array, I: g.index?.array, nv, base: 0, shape: { kind: 'shell', smooth: 2, iso: true }, depth: 0.3 }, Q, E, X, () => true);
    g.setAttribute('aQ', new THREE.BufferAttribute(Q, 4)); g.setAttribute('aEdge', new THREE.BufferAttribute(E, 4)); g.setAttribute('aAux', new THREE.BufferAttribute(X, 4));
  }
  dispose() {
    for (const f of this.own) f();
    this.root.traverse(o => { if (o.userData.ownGeo) o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); });
    this.root.removeFromParent();
  }
}

export function archPts(x, y, w, h, arch) {
  const pts = [[x - w / 2, y], [x + w / 2, y]];
  if (!arch) { pts.push([x + w / 2, y + h], [x - w / 2, y + h]); return pts; }
  const r = w / 2, spring = y + h - (arch === 'point' ? w * 0.8 : r);
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, a = t * Math.PI;
    if (arch === 'point') { const u = 1 - 2 * t; pts.push([x + u * r, spring + (1 - Math.abs(u) ** 1.6) * w * 0.8]); }
    else pts.push([x + Math.cos(a) * r, spring + Math.sin(a) * r]);
  }
  return pts;
}

// cheap value noise for terrain
export function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const h = (a, b) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return (h(xi, zi) * (1 - u) + h(xi + 1, zi) * u) * (1 - v) + (h(xi, zi + 1) * (1 - u) + h(xi + 1, zi + 1) * u) * v;
}
export const fbm2 = (x, z) => noise2(x, z) * 0.55 + noise2(x * 2.1 + 7, z * 2.1 + 3) * 0.3 + noise2(x * 4.3 + 1, z * 4.3 + 9) * 0.15;

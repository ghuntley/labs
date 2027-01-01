// A small modelling kit. Shapes are baked with vertex colours into one
// geometry, so a whole kitchen or a chef's head costs a single draw call.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color(), _c2 = new THREE.Color();
const cache = new Map();
const memo = (k, f) => { let g = cache.get(k); if (!g) { g = f(); cache.set(k, g); } return g; };

export const col = c => new THREE.Color(c);
export const mix = (a, b, t) => new THREE.Color(a).lerp(_c2.set(b), t).getHex();
export const shade = (a, k) => { const c = new THREE.Color(a); c.multiplyScalar(k); return c.getHex(); };

// Rounded box with smooth normals. `seg` rings per bevel.
export function rboxGeo(w, h, d, r, seg = 2) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  return memo(`rb${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${r.toFixed(3)},${seg}`, () => {
    if (r <= 0.001) return new THREE.BoxGeometry(w, h, d);
    const n = seg * 2 + 1;
    const g = new THREE.BoxGeometry(1, 1, 1, n, n, n);
    const pos = g.attributes.position, nor = g.attributes.normal;
    const half = [w / 2 - r, h / 2 - r, d / 2 - r];
    const map = v => { // v in -0.5..0.5 on a grid of n cells -> [side, t]
      const i = Math.round((v + 0.5) * n);
      if (i <= seg) return [-1, Math.tan((1 - i / seg) * Math.PI / 4)];
      return [1, Math.tan(((i - seg - 1) / seg) * Math.PI / 4)];
    };
    for (let i = 0; i < pos.count; i++) {
      const a = [map(pos.getX(i)), map(pos.getY(i)), map(pos.getZ(i))];
      _v.set(a[0][0] * a[0][1], a[1][0] * a[1][1], a[2][0] * a[2][1]).normalize();
      nor.setXYZ(i, _v.x, _v.y, _v.z);
      pos.setXYZ(i, a[0][0] * half[0] + _v.x * r, a[1][0] * half[1] + _v.y * r, a[2][0] * half[2] + _v.z * r);
    }
    return g;
  });
}
export const sphGeo = (ws = 14, hs = 10, t0 = 0, tl = Math.PI, p0 = 0, pl = Math.PI * 2) => memo(`s${ws},${hs},${t0},${tl},${p0},${pl}`, () => new THREE.SphereGeometry(1, ws, hs, p0, pl, t0, tl));
export const cylGeo = (rt, rb, seg = 14, open = false, t0 = 0, tl = Math.PI * 2) => memo(`c${rt},${rb},${seg},${open},${t0},${tl}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg, 1, open, t0, tl));
export const torGeo = (tube, rs = 8, ts = 20, arc = Math.PI * 2) => memo(`t${tube},${rs},${ts},${arc}`, () => new THREE.TorusGeometry(1, tube, rs, ts, arc));

export class Kit {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; this.n = 0; this.stack = [new THREE.Matrix4()]; this.ao = null; this.jit = 0; this.seed = 1; }
  get M() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) {
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
    if (typeof s === 'number') _s.set(s, s, s); else _s.set(s[0], s[1], s[2]);
    this.stack.push(this.M.clone().multiply(_m.compose(_p.set(x, y, z), _q, _s)));
    return this;
  }
  pop() { this.stack.pop(); return this; }
  rand() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  // o: { x,y,z, rx,ry,rz, sx,sy,sz, c2 (top colour), flat, warp }
  add(geo, color, o = {}) {
    _e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, o.order ?? 'YXZ'); _q.setFromEuler(_e);
    const s = o.s ?? 1;
    _m.compose(_p.set(o.x ?? 0, o.y ?? 0, o.z ?? 0), _q, _s.set((o.sx ?? 1) * s, (o.sy ?? 1) * s, (o.sz ?? 1) * s));
    _m.premultiply(this.M);
    _n.getNormalMatrix(_m);
    let g = geo;
    if (o.flat) { g = geo.index ? geo.toNonIndexed() : geo.clone(); g.computeVertexNormals(); }
    const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color;
    _c.set(color);
    if (this.jit) _c.multiplyScalar(1 + (this.rand() - 0.5) * this.jit);
    const base = [_c.r, _c.g, _c.b];
    let top = null, y0 = 0, y1 = 1;
    if (o.c2 !== undefined) { const t = new THREE.Color(o.c2); top = [t.r, t.g, t.b]; g.computeBoundingBox(); y0 = g.boundingBox.min.y; y1 = g.boundingBox.max.y - y0 || 1; }
    const start = this.n;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i);
      const ly = _v.y, lx = _v.x, lz = _v.z;
      if (o.warp) o.warp(_v);
      _v.applyMatrix4(_m);
      const wy = _v.y;
      this.pos.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize();
      this.nor.push(_v.x, _v.y, _v.z);
      let r = base[0], gg = base[1], b = base[2];
      if (top) { const t = (ly - y0) / y1; r += (top[0] - r) * t; gg += (top[1] - gg) * t; b += (top[2] - b) * t; }
      if (o.paint) { const pc = o.paint(lx, ly, lz); if (pc) { _c2.set(pc); r = _c2.r; gg = _c2.g; b = _c2.b; } }
      if (C && o.keep) { r *= C.getX(i); gg *= C.getY(i); b *= C.getZ(i); }
      if (this.ao && !o.noao) { const k = this.ao(wy); r *= k; gg *= k; b *= k; }
      this.col.push(r, gg, b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(start + g.index.getX(i));
    else for (let i = 0; i < P.count; i++) this.idx.push(start + i);
    this.n += P.count;
    return this;
  }
  // Box centred at x, z with its base at y.
  box(w, h, d, x, y, z, c, r = 0.04, o) { return this.add(rboxGeo(w, h, d, r, o?.seg ?? (r > 0.08 ? 2 : 1)), c, { x, y: y + h / 2, z, ...o }); }
  // Box centred on all axes (for rotated parts).
  cbox(w, h, d, x, y, z, c, r = 0.03, o) { return this.add(rboxGeo(w, h, d, r, o?.seg ?? 1), c, { x, y, z, ...o }); }
  ball(r, x, y, z, c, o) { return this.add(sphGeo(o?.ws ?? (r < 0.06 ? 8 : r < 0.2 ? 12 : 16), o?.hs ?? (r < 0.06 ? 6 : r < 0.2 ? 8 : 12)), c, { x, y, z, s: r, ...o }); }
  dome(r, x, y, z, c, o) { return this.add(sphGeo(o?.ws ?? 16, o?.hs ?? 8, 0, Math.PI / 2), c, { x, y, z, s: r, ...o }); }
  // Cylinder with its base at y.
  cyl(rt, rb, h, x, y, z, c, o) { return this.add(cylGeo(+(rt / Math.max(rt, rb)).toFixed(3), +(rb / Math.max(rt, rb)).toFixed(3), o?.seg ?? 14, o?.open ?? false), c, { x, y: y + h / 2, z, sx: Math.max(rt, rb), sy: h, sz: Math.max(rt, rb), ...o }); }
  // Cylinder centred, for rotated parts.
  rod(r, h, x, y, z, c, o) { return this.add(cylGeo(1, o?.taper ?? 1, o?.seg ?? 10), c, { x, y, z, sx: r, sy: h, sz: r, ...o }); }
  cone(r, h, x, y, z, c, o) { return this.cyl(0.0001 * r + 0, r, h, x, y, z, c, o); }
  ring(R, tube, x, y, z, c, o) { return this.add(torGeo(+(tube / R).toFixed(3), o?.rs ?? 6, o?.ts ?? 20, o?.arc ?? Math.PI * 2), c, { x, y, z, s: R, rx: Math.PI / 2, ...o }); }
  lathe(pts, x, y, z, c, o) {
    const seg = o?.seg ?? 16;
    const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg, o?.p0 ?? 0, o?.pl ?? Math.PI * 2);
    return this.add(g, c, { x, y, z, ...o });
  }
  // A tube along points.
  tube(pts, r, c, o) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
    const g = new THREE.TubeGeometry(curve, o?.seg ?? pts.length * 4, r, o?.rs ?? 6, false);
    if (o?.taper) {
      const P = g.attributes.position, rs = (o.rs ?? 6) + 1, segs = o.seg ?? pts.length * 4;
      for (let i = 0; i <= segs; i++) {
        const ctr = curve.getPointAt(i / segs), k = o.taper(i / segs);
        for (let j = 0; j < rs; j++) { const q = i * rs + j; _v.fromBufferAttribute(P, q).sub(ctr).multiplyScalar(k).add(ctr); P.setXYZ(q, _v.x, _v.y, _v.z); }
      }
    }
    return this.add(g, c, o);
  }
  // Extruded 2D outline in XY, depth along Z, centred.
  slab(pts, depth, x, y, z, c, o) {
    const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
    const bev = o?.bev ?? Math.min(0.02, depth / 3);
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 1, curveSegments: 6 });
    g.translate(0, 0, -depth / 2);
    return this.add(g, c, { x, y, z, ...o });
  }
  // Horizontal quad.
  quad(w, d, x, y, z, c, o) { return this.add(memo('q', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), c, { x, y, z, sx: w, sz: d, ...o }); }
  // Vertical quad facing +z.
  card(w, h, x, y, z, c, o) { return this.add(memo('v', () => new THREE.PlaneGeometry(1, 1)), c, { x, y, z, sx: w, sy: h, ...o }); }

  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  mesh(mat = MAT.main, cast = true, recv = true) {
    const m = new THREE.Mesh(this.geo(), mat);
    m.castShadow = cast; m.receiveShadow = recv;
    return m;
  }
}

// Soft, toy-like shading: Lambert with a gentle rim and wrapped light.
function toy(params, rim = 0.25) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...params });
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      float rimF = 1.0 - saturate(dot(normalize(normal), normalize(vViewPosition)));
      outgoingLight += diffuseColor.rgb * (rimF * rimF * rimF) * ${rim.toFixed(2)} + diffuseColor.rgb * 0.06;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'toy' + rim;
  return m;
}
export const MAT = {
  main: toy({}),
  char: toy({}, 0.55),
  shiny: new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x555555 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  flat: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
};

export function canvasTex(w, h, draw, repeat) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d');
  draw(c, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
export function group(...kids) { const g = new THREE.Group(); for (const k of kids) if (k) g.add(k); return g; }
export function at(o, x, y, z) { o.position.set(x, y, z); return o; }

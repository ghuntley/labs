// Geometry kit: bake many coloured primitives into one vertex-coloured mesh.
import * as THREE from 'three';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
const nm = new THREE.Matrix3(), col = new THREE.Color(), col2 = new THREE.Color();
const cache = new Map();
const cached = (k, make) => { let g = cache.get(k); if (!g) { g = make(); if (g.index) g = g.toNonIndexed(); cache.set(k, g); } return g; };

// A rounded box with smooth normals, built by pushing a subdivided cube out.
function roundedBox(r, seg = 2) {
  return cached(`rb${r}:${seg}`, () => {
    const n = seg * 2 + 1;
    const g = new THREE.BoxGeometry(1, 1, 1, n, n, n);
    const p = g.attributes.position, nor = g.attributes.normal;
    const remap = a => { // cluster vertices toward the edges
      const t = a + 0.5, i = Math.round(t * n);
      const k = i <= seg ? (i / seg) : (i - seg - 1) / seg;
      const edge = r;
      if (i <= seg) return -0.5 + edge * (1 - Math.cos((k * Math.PI) / 2)) * 1 ;
      return 0.5 - edge * (1 - Math.sin((k * Math.PI) / 2));
    };
    for (let i = 0; i < p.count; i++) {
      v.set(remap(p.getX(i)), remap(p.getY(i)), remap(p.getZ(i)));
      const inner = 0.5 - r;
      sc.set(clampA(v.x, inner), clampA(v.y, inner), clampA(v.z, inner));
      const d = v.clone().sub(sc);
      if (d.lengthSq() < 1e-10) d.set(nor.getX(i), nor.getY(i), nor.getZ(i));
      d.normalize();
      p.setXYZ(i, sc.x + d.x * r, sc.y + d.y * r, sc.z + d.z * r);
      nor.setXYZ(i, d.x, d.y, d.z);
    }
    return g;
  });
}
const clampA = (a, l) => Math.max(-l, Math.min(l, a));

export const G = {
  box: () => cached('box', () => new THREE.BoxGeometry(1, 1, 1)),
  rbox: (r = 0.15) => roundedBox(r),
  ball: (w = 12, h = 8) => cached(`b${w}:${h}`, () => new THREE.SphereGeometry(0.5, w, h)),
  ico: (d = 1) => cached(`i${d}`, () => { const g = new THREE.IcosahedronGeometry(0.5, d); g.computeVertexNormals(); return g; }),
  dome: (w = 12, h = 6) => cached(`d${w}:${h}`, () => new THREE.SphereGeometry(0.5, w, h, 0, Math.PI * 2, 0, Math.PI / 2)),
  cyl: (top = 1, seg = 12, open = false) => cached(`c${top}:${seg}:${open}`, () => new THREE.CylinderGeometry(0.5 * top, 0.5, 1, seg, 1, open)),
  cone: (seg = 10) => cached(`k${seg}`, () => new THREE.ConeGeometry(0.5, 1, seg)),
  torus: (t = 0.15, arc = Math.PI * 2, rs = 8, ts = 20) => cached(`t${t}:${arc}:${rs}:${ts}`, () => new THREE.TorusGeometry(0.5, t, rs, ts, arc)),
  capsule: (len = 1, seg = 8) => cached(`cap${len}:${seg}`, () => new THREE.CapsuleGeometry(0.5, len, 4, seg)),
  disc: (seg = 20) => cached(`disc${seg}`, () => new THREE.CircleGeometry(0.5, seg)),
  custom: cached,
};

export function prism(points, depth = 1, bevel = 0) {
  const key = `p${points.join('|')}:${depth}:${bevel}`;
  return cached(key, () => {
    const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, -depth / 2);
    return g;
  });
}
export function starShape(n = 5, R = 0.5, r = 0.22) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2, k = i % 2 ? r : R; pts.push([+(Math.cos(a) * k).toFixed(3), +(Math.sin(a) * k).toFixed(3)]); }
  return pts;
}
export function lathe(key, pts, seg = 14) {
  return cached(`l${key}`, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg));
}

export class Kit {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.stack = [new THREE.Matrix4()]; this.jit = 0; this.seed = 1; }
  get top() { return this.stack[this.stack.length - 1]; }
  // Nested local frame.
  at(x, y, z, ry = 0, s = 1, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? sc.set(s, s, s) : sc.set(...s));
    this.stack.push(this.top.clone().multiply(m));
    return this;
  }
  end() { this.stack.pop(); return this; }

  // add(geometry, colour, x,y,z, sx,sy,sz, rx,ry,rz, colour2?) colour2 shades the bottom.
  add(g, c, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0, c2 = null) {
    m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), sc.set(sx, sy, sz));
    m4.premultiply(this.top);
    nm.getNormalMatrix(m4);
    col.set(c);
    if (c2 !== null) col2.set(c2); else col2.copy(col).multiplyScalar(0.78);
    const P = g.attributes.position, N = g.attributes.normal;
    if (!g.boundingBox) g.computeBoundingBox();
    const y0 = g.boundingBox.min.y, yr = Math.max(1e-5, g.boundingBox.max.y - y0);
    const flip = sx * sy * sz < 0;
    for (let i = 0; i < P.count; i++) {
      const j = flip ? i - (i % 3) + [0, 2, 1][i % 3] : i;
      const py = P.getY(j);
      v.set(P.getX(j), py, P.getZ(j)).applyMatrix4(m4);
      this.pos.push(v.x, v.y, v.z);
      v.set(N.getX(j), N.getY(j), N.getZ(j)).applyMatrix3(nm).normalize();
      this.nor.push(v.x, v.y, v.z);
      const t = (py - y0) / yr;
      this.col.push(col2.r + (col.r - col2.r) * t, col2.g + (col.g - col2.g) * t, col2.b + (col.b - col2.b) * t);
    }
    return this;
  }
  box(c, x, y, z, w, h, d, ...r) { return this.add(G.box(), c, x, y, z, w, h, d, ...r); }
  rbox(c, x, y, z, w, h, d, ...r) { return this.add(G.rbox(), c, x, y, z, w, h, d, ...r); }
  ball(c, x, y, z, w, h = w, d = w, ...r) { return this.add(G.ball(), c, x, y, z, w, h, d, ...r); }
  lo(c, x, y, z, w, h = w, d = w, ...r) { return this.add(G.ball(8, 6), c, x, y, z, w, h, d, ...r); }
  cyl(c, x, y, z, w, h, d = w, top = 1, seg = 12, ...r) { return this.add(G.cyl(top, seg), c, x, y, z, w, h, d, ...r); }
  cone(c, x, y, z, w, h, d = w, seg = 10, ...r) { return this.add(G.cone(seg), c, x, y, z, w, h, d, ...r); }
  // A cylinder stretched between two points.
  rod(c, a, b, w = 0.1, seg = 5) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
    const m = new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(w, L, w));
    this.stack.push(this.top.clone().multiply(m)); this.add(G.cyl(1, seg), c); this.stack.pop();
    return this;
  }
  get empty() { return !this.pos.length; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  mesh(mat = toon()) { const m = new THREE.Mesh(this.build(), mat); return m; }
}

// Soft two-tone lighting with a warm rim, shared by nearly everything.
let toonMat, glowMat;
export const shared = { uTime: { value: 0 }, uRim: { value: new THREE.Color('#fff1d6') }, uGloom: { value: 0 } };
export function toon() {
  if (toonMat) return toonMat;
  toonMat = makeToon({});
  return toonMat;
}
export function makeToon(opts = {}, extra) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, ...opts });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uRim = shared.uRim; sh.uniforms.uTime = shared.uTime; sh.uniforms.uGloom = shared.uGloom;
    sh.fragmentShader = 'uniform vec3 uRim; uniform float uGloom;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      float rimF = 1.0 - saturate(dot(normalize(normal), normalize(vViewPosition)));
      outgoingLight += uRim * smoothstep(0.55, 0.95, rimF) * 0.22 * (0.4 + diffuseColor.rgb);
      float lum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
      outgoingLight = mix(outgoingLight, vec3(lum) * vec3(0.82, 0.86, 1.0), uGloom);
      #include <opaque_fragment>`);
    extra?.(sh);
  };
  if (extra) mat.customProgramCacheKey = () => extra.key;
  return mat;
}
export function glow() { return glowMat ??= new THREE.MeshBasicMaterial({ vertexColors: true }); }

// Text and sign painting on canvases.
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export const FONT = '"Titan One", "Arial Black", sans-serif';
export const BODY = '"Rubik", system-ui, sans-serif';

export function fitText(g, text, maxW, size, font = FONT, weight = '') {
  g.font = `${weight} ${size}px ${font}`;
  const w = g.measureText(text).width;
  if (w > maxW) { size = Math.floor((size * maxW) / w); g.font = `${weight} ${size}px ${font}`; }
  return size;
}
export function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }

const signs = new Map();
// A cached label material. style: {bg, fg, edge, w, h, sub}
export function signTex(text, o = {}) {
  const key = text + JSON.stringify(o);
  if (signs.has(key)) return signs.get(key);
  const { bg = '#fff7e6', fg = '#2a1840', edge = '#2a1840', w = 512, h = 128, size = 76, stripe = null, r = 22 } = o;
  const t = canvasTex(w, h, g => {
    if (bg) {
      rr(g, 5, 5, w - 10, h - 10, r); g.fillStyle = bg; g.fill();
      if (stripe) {
        g.save(); g.clip(); g.fillStyle = stripe;
        for (let x = -h; x < w + h; x += 56) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 28, 0); g.lineTo(x + 28 - h * 0.6, h); g.lineTo(x - h * 0.6, h); g.fill(); }
        g.restore();
        rr(g, 22, 20, w - 44, h - 40, r * 0.6); g.fillStyle = bg; g.fill();
      }
      rr(g, 5, 5, w - 10, h - 10, r); g.lineWidth = 9; g.strokeStyle = edge; g.stroke();
    }
    const lines = text.split('\n');
    let s = size;
    for (const l of lines) s = Math.min(s, fitText(g, l, w - (stripe ? 70 : 44), Math.min(size, (h - 24) / lines.length)));
    g.font = `${s}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => {
      const y = h / 2 + (i - (lines.length - 1) / 2) * s * 1.08 + s * 0.06;
      if (!bg) { g.lineJoin = 'round'; g.lineWidth = s * 0.24; g.strokeStyle = edge; g.strokeText(l, w / 2, y); }
      g.fillStyle = fg; g.fillText(l, w / 2, y);
    });
  });
  signs.set(key, t);
  return t;
}
const plane = new THREE.PlaneGeometry(1, 1);
export function sign(text, width, o = {}) {
  const w = o.w ?? 512, h = o.h ?? 128;
  const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: signTex(text, o), transparent: true, alphaTest: 0.3, side: o.double ? THREE.DoubleSide : THREE.FrontSide, toneMapped: false }));
  m.scale.set(width, (width * h) / w, 1);
  return m;
}
export function shade(c, k) { return '#' + new THREE.Color(c).multiplyScalar(k).getHexString(); }
export function mix(a, b, t) { return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString(); }

// A small modelling kit for the human hardware left inside Rorschach, and the one material that draws it.
import * as THREE from '../three.js';
import { patch, U } from '../materials.js';
import { hub } from '../core/hub.js';
import { layers } from './rock.js';

// surface: [layer, metres per tile, roughness, metalness, colour]
export const MAT = {
  quilt: [0, 2.4, 0.85, 0, 0x8a8070], foil: [0, 1.6, 0.5, 0.5, 0x9a8a70], mesh: [1, 0.9, 0.55, 0.8, 0xb07848],
  paint: [2, 1.0, 0.55, 0.1, 0xb8b4aa], dark: [2, 1.0, 0.6, 0.3, 0x2c2e32], orange: [2, 1.0, 0.55, 0.1, 0xb85a20], yellow: [2, 1.0, 0.55, 0.1, 0xb89020],
  steel: [2, 0.8, 0.38, 1, 0x8a8c90], rubber: [3, 0.4, 0.8, 0, 0x1c1c1e], strap: [3, 0.3, 0.85, 0, 0x6a5a40], olive: [0, 0.8, 0.85, 0, 0x4e5444],
};

let tex = null;
export const kitTextures = () => tex ||= Promise.all([layers('alien/kit_a.webp', hub.level >= 2 ? 512 : 256, false), layers('alien/kit_n.webp', hub.level >= 2 ? 512 : 256, false)]).then(([a, n]) => ({ a, n })).catch(e => { tex = null; throw e; });

export function kitMaterial(tx) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  return patch(m, 'alien-kit', {
    alpha: true, rim: false, uniforms: { tKA: { value: tx.a }, tKN: { value: tx.n } },
    vhead: '\nattribute vec4 aK; varying vec4 vKit; varying vec2 vKU;', vbegin: 'vKit = aK; vKU = uv;',
    fhead: 'precision highp sampler2DArray; uniform sampler2DArray tKA, tKN; varying vec4 vKit; varying vec2 vKU; uniform float uGlow;\n',
    map: `vec3 kq = vec3(vKU, floor(vKit.x + .5)); vec3 kA = texture(tKA, kq).rgb, kN = texture(tKN, kq).rgb;
      float kGlow = vKit.w; float kWear = kA.b*step(1.5, kq.x)*step(kq.x, 2.5);
      float kMac = texture2D(uNoise, vW.xy*.4 + vW.z*.3).r;
      diffuseColor.rgb *= mix(.45, 1.25, kA.r)*(.85 + .3*kMac);`,
    color: `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5), kWear*.6*(1. - vKit.z));`,
    roughAll: `float roughnessFactor = clamp(vKit.y + (kA.g - .5)*.5 + (kMac - .5)*.2, .08, 1.);`,
    metal: `float metalnessFactor = kq.x > .5 && kq.x < 1.5 ? vKit.z*kA.b : max(vKit.z, kWear*.8);`,
    normal: `{ vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(vKU), du2 = dFdy(vKU);
      vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1); vec3 T = p2*du1.x + p1*du2.x, B = p2*du1.y + p1*du2.y;
      float inv = inversesqrt(max(max(dot(T,T), dot(B,B)), 1e-20)); vec2 t = kN.xy*2. - 1.;
      normal = normalize(normal + (T*t.x + B*t.y)*inv); }`,
    emit: `if (kGlow > 0.) totalEmissiveRadiance += vColor.rgb*kGlow*8.*uGlow;`,
    light: `reflectedLight.indirectDiffuse *= .55 + .45*kN.b;`,
  });
}

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _c = new THREE.Color();

// Rounded box with UVs in metres.
export function rbox(w, h, d, r = 0.02, seg = 2) {
  r = Math.min(r, w / 2, h / 2, d / 2) * 0.999;
  const g = new THREE.BoxGeometry(w, h, d, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const H = [w / 2, h / 2, d / 2], k = seg * 2 + 1;
  const map = (t, half) => { // t in -1..1 on k+1 lines -> positions hugging the corners
    const i = Math.round((t + 1) / 2 * k); if (i <= seg) return -half + r * (1 - Math.cos(i / seg * Math.PI / 2)) ; return half - r * (1 - Math.cos((k - i) / seg * Math.PI / 2));
  };
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)].map((c, a) => map(c / H[a], H[a]));
    const inner = q.map((c, a) => Math.max(-H[a] + r, Math.min(H[a] - r, c)));
    _v.set(q[0] - inner[0], q[1] - inner[1], q[2] - inner[2]);
    if (_v.lengthSq() > 1e-12) { _v.normalize(); n.setXYZ(i, _v.x, _v.y, _v.z); p.setXYZ(i, inner[0] + _v.x * r, inner[1] + _v.y * r, inner[2] + _v.z * r); }
    const ax = Math.abs(n.getX(i)) > 0.7 ? 0 : Math.abs(n.getY(i)) > 0.7 ? 1 : 2;
    uv.setXY(i, ax === 0 ? q[2] : q[0], ax === 1 ? q[2] : q[1]);
  }
  return g;
}

export class Kit {
  constructor() { this.P = []; this.N = []; this.T = []; this.C = []; this.K = []; this.I = []; this.n = 0; this.stack = [new THREE.Matrix4()]; }
  get M() { return this.stack[this.stack.length - 1]; }
  // Runs f inside a transform.
  at(pos, rot, f, s = 1) {
    const q = rot?.isQuaternion ? rot : new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]), 'YXZ'));
    this.stack.push(this.M.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...pos), q, new THREE.Vector3(s, s, s)))); f(this); this.stack.pop(); return this;
  }
  add(g, mat, o = {}) {
    const [layer, tile, rough, metal, col] = MAT[mat] || MAT.dark; _c.set(o.color ?? col);
    _m.copy(this.M); if (o.m) _m.multiply(o.m); _n.getNormalMatrix(_m);
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, us = (o.uv || 1) / tile, glow = (o.glow || 0) / 8;
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(_m); this.P.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(n, i).applyMatrix3(_n).normalize(); this.N.push(_v.x, _v.y, _v.z);
      this.T.push(uv ? uv.getX(i) * us : 0, uv ? uv.getY(i) * us : 0);
      const sh = o.shade ? o.shade(i) : 1; this.C.push(_c.r * sh, _c.g * sh, _c.b * sh);
      this.K.push(layer, o.rough ?? rough, o.metal ?? metal, glow);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.I.push(g.index.getX(i) + this.n); else for (let i = 0; i < p.count; i++) this.I.push(i + this.n);
    this.n += p.count; g.dispose(); return this;
  }
  box(mat, pos, size, r = 0.015, o = {}) { return this.add(rbox(size[0], size[1], size[2], r, o.seg || 1), mat, { ...o, m: place(pos, o.rot) }); }
  // cylinder along y
  cyl(mat, pos, r0, r1, h, o = {}) {
    const g = new THREE.CylinderGeometry(r1, r0, h, o.seg || 16, 1, !!o.open), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * (r0 + r1), uv.getY(i) * h);
    return this.add(g, mat, { ...o, m: place(pos, o.rot) });
  }
  lathe(mat, pos, prof, o = {}) {
    const g = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), o.seg || 20), uv = g.attributes.uv;
    let L = 0; for (let i = 1; i < prof.length; i++) L += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]);
    const R = Math.max(...prof.map(p => p[0]));
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * R, uv.getY(i) * L);
    return this.add(g, mat, { ...o, m: place(pos, o.rot) });
  }
  torus(mat, pos, R, r, o = {}) {
    const arc = o.arc || Math.PI * 2, g = new THREE.TorusGeometry(R, r, o.rs || 8, o.seg || 32, arc), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * arc * R, uv.getY(i) * Math.PI * 2 * r);
    return this.add(g, mat, { ...o, m: place(pos, o.rot) });
  }
  ball(mat, pos, r, o = {}) { const g = new THREE.SphereGeometry(r, o.seg || 12, Math.max(4, (o.seg || 12) >> 1)); if (o.s) g.scale(...o.s); return this.add(g, mat, { uv: r * 4, ...o, m: place(pos, o.rot) }); }
  tube(mat, pts, r, o = {}) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => (p.isVector3 ? p : new THREE.Vector3(...p)))), L = c.getLength();
    const g = new THREE.TubeGeometry(c, o.n || Math.max(2, Math.ceil(L * 8)), r, o.seg || 6, false), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L, uv.getY(i) * r * 6.28);
    return this.add(g, mat, o);
  }
  rod(mat, a, b, r, o = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const g = new THREE.CylinderGeometry(o.r1 ?? r, r, L, o.seg || 8, 1, false);
    return this.add(g, mat, { uv: L, ...o, m: new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)) });
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('aK', new THREE.Float32BufferAttribute(this.K, 4)); g.setIndex(this.I); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
function place(pos, rot) {
  const q = rot?.isQuaternion ? rot : new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]), 'YXZ'));
  return new THREE.Matrix4().compose(new THREE.Vector3(...pos), q, new THREE.Vector3(1, 1, 1));
}
export { U };

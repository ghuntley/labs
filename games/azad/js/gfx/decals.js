// Decals and contact shadows: flat quads laid over floors and walls, batched into one draw each.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { patch } from './models.js';
import { light } from './shade.js';

// Cells of the 4x4 atlas made by tests/azad/art/wear.py: [index, roughness, metalness]
export const DECAL = {
  grime: [0, 0.95, 0], stain: [1, 0.8, 0], crack: [2, 1, 0], crack2: [3, 1, 0], scorch: [4, 1, 0], moss: [5, 1, 0], drip: [6, 0.7, 0], leaves: [7, 0.8, 0],
  rosette: [8, 0.35, 0.8], sigil: [9, 0.5, 0.2], hazard: [10, 0.6, 0], grate: [11, 0.5, 0.6], steps: [12, 0.9, 0], ash: [13, 1, 0], puddle: [14, 0.04, 0], spall: [15, 1, 0],
};
let atlas = null;
export const loadDecals = () => tex('decals.webp', { repeat: false, flip: false }).then(t => { atlas = t; }, () => {});

export class Decals {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.S = []; this.I = []; }
  /** Lays a decal centred at p on the plane spanned by unit axes u and v. */
  put(kind, p, u, v, w, h = w, { a = 1, tint = 0xffffff } = {}) {
    const [i, r, m] = DECAL[kind], c = new THREE.Color(tint), n = this.P.length / 3;
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
    const cx = (i % 4) / 4, cy = (i >> 2) / 4, e = 0.004;
    for (const [sx, sy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      for (let k = 0; k < 3; k++) this.P.push(p[k] + u[k] * (sx - 0.5) * w + v[k] * (sy - 0.5) * h);
      this.N.push(nx, ny, nz); this.U.push(cx + e + sx * (0.25 - 2 * e), cy + e + (1 - sy) * (0.25 - 2 * e)); this.C.push(c.r, c.g, c.b, a); this.S.push(r, m);
    }
    this.I.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  floor(kind, x, z, size, rot = 0, o = {}) { const c = Math.cos(rot), s = Math.sin(rot); this.put(kind, [x, o.y ?? 0.012, z], [c, 0, -s], [-s, 0, -c], size, o.h ?? size, o); }
  /** On a wall whose outward normal points along angle ry (as Object3D.rotation.y). */
  wall(kind, x, y, z, ry, w, h = w, o = {}) { const c = Math.cos(ry), s = Math.sin(ry); this.put(kind, [x + s * 0.015, y, z + c * 0.015], [c, 0, -s], [0, 1, 0], w, h, o); }
  build() {
    if (!atlas || !this.I.length) return null;
    const g = new THREE.BufferGeometry(), at = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    at('position', this.P, 3); at('normal', this.N, 3); at('uv', this.U, 2); at('color', this.C, 4); at('aS', this.S, 2); g.setIndex(this.I);
    const m = patch(new THREE.MeshStandardMaterial({ map: atlas, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 'decal', sh => {
      sh.vertexShader = 'attribute vec2 aS; varying vec2 vS;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aS;');
      light(sh, { head: 'varying vec2 vS;' });
      sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vS.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vS.y;');
    });
    const me = new THREE.Mesh(g, m); me.receiveShadow = true; me.renderOrder = 1; me.userData.own = true; me.userData.keepMap = true;
    return me;
  }
}

// Soft darkening where things meet the floor. Multiplies what is already drawn.
const blobMat = k => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendEquation: THREE.AddEquation,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uK: { value: k } },
  vertexShader: `varying vec2 vU; varying float vA;
    void main(){ vU = uv * 2. - 1.; vA = 1.; vec4 p = vec4(position, 1.);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vA = instanceColor.r;
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * p; }`,
  fragmentShader: 'uniform float uK; varying vec2 vU; varying float vA; void main(){ float d = length(vU); float a = (1. - smoothstep(.25, 1., d)) * uK * vA; gl_FragColor = vec4(vec3(1. - a), 1.); }',
});
let quadG, shared;
const quad = () => (quadG ||= new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2));

/** One contact shadow, for something that moves. */
export function blob(r = 0.6, k = 0.55) {
  const m = new THREE.Mesh(quad(), shared ||= blobMat(k)); m.scale.set(r, 1, r); m.position.y = 0.02; m.renderOrder = 1; return m;
}
/** Many fixed contact shadows: [{x, y, z, rx, rz, ry, a}] */
export function blobs(list, k = 0.5) {
  const im = new THREE.InstancedMesh(quad(), blobMat(k), Math.max(1, list.length)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  list.forEach((b, i) => { im.setMatrixAt(i, M.compose(new THREE.Vector3(b.x, (b.y || 0) + 0.02, b.z), Q.setFromAxisAngle(up, b.ry || 0), new THREE.Vector3(b.rx, 1, b.rz ?? b.rx))); im.setColorAt(i, c.setScalar(b.a ?? 1)); });
  im.count = list.length; im.renderOrder = 1; im.computeBoundingSphere(); return im;
}

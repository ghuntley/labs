// Marks laid over surfaces (stains, cracks, posters, paint) and the soft
// contact shadows that sit under people, vehicles and props.
import * as THREE from './three.js';
import { patch, shared, TEX, FOG_GLSL } from './mats.js';
import { NOREFL } from './renderer.js';

// Same order as tests/snow-crash/art/decals.py. [name, roughness]
const CELLS = [['oil', 0.45], ['crack', 0.9], ['stain', 0.8], ['scorch', 0.95], ['manhole', 0.65], ['patch', 0.8], ['skid', 0.7], ['litter', 0.7],
  ['leaves', 0.8], ['leak', 0.7], ['rustleak', 0.85], ['poster1', 0.75], ['poster2', 0.75], ['tag', 0.6], ['hazard', 0.6], ['arrow', 0.65]];
export const DECALS = Object.fromEntries(CELLS.map(([n, r], i) => [n, { i, r }]));

const decalMat = () => shared('decal', () => {
  const m = new THREE.MeshStandardMaterial({ map: TEX.decals, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  return patch(m, 'decal', {
    vpars: 'attribute vec2 aD; varying vec2 vD;\n', vmain: 'vD = aD;', fpars: 'varying vec2 vD;\n',
    frag: [
      ['#include <color_fragment>', `#include <color_fragment>
        float dWet = uFieldP.z * step(.8, vWN.y);
        diffuseColor.rgb *= mix(1., .55, dWet);
        diffuseColor.a *= vD.x * mix(1., .7, dWet) * (1. - smoothstep(60., 110., length(vViewPosition))); if (diffuseColor.a < .01) discard;`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vD.y, .4, dWet * .7);'],
    ],
  });
});

const _c = new THREE.Color();
export class Decals {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.d = []; this.i = []; this.k = 0; }
  // A quad centred on o, spanning right vector R and up vector U (half extents).
  quad(name, o, R, U, a = 1, tint = 0xffffff) {
    const D = DECALS[name], e = 0.004, u0 = (D.i % 4) / 4 + e, v0 = (D.i >> 2) / 4 + e, u1 = u0 + 0.25 - 2 * e, v1 = v0 + 0.25 - 2 * e;
    let nx = R[1] * U[2] - R[2] * U[1], ny = R[2] * U[0] - R[0] * U[2], nz = R[0] * U[1] - R[1] * U[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    _c.set(tint);
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.p.push(o[0] + R[0] * s + U[0] * t, o[1] + R[1] * s + U[1] * t, o[2] + R[2] * s + U[2] * t);
      this.n.push(nx, ny, nz); this.u.push(s < 0 ? u0 : u1, t < 0 ? v1 : v0); this.c.push(_c.r, _c.g, _c.b); this.d.push(a, D.r);
    }
    const k = this.k; this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); this.k += 4;
  }
  // On the floor. The top of the image points along ry (the +z axis turned by ry).
  floor(name, x, y, z, w, l = w, ry = 0, a = 1, tint) {
    const fx = Math.sin(ry), fz = Math.cos(ry);
    this.quad(name, [x, y + 0.012, z], [-fz * w / 2, 0, fx * w / 2], [fx * l / 2, 0, fz * l / 2], a, tint);
  }
  // On a wall whose outward normal is (nx, nz). y is the centre.
  wall(name, x, y, z, nx, nz, w, h = w, a = 1, tint) {
    this.quad(name, [x + nx * 0.012, y, z + nz * 0.012], [nz * w / 2, 0, -nx * w / 2], [0, h / 2, 0], a, tint);
  }
  build(group) {
    if (!this.k) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aD', new THREE.Float32BufferAttribute(this.d, 2)); g.setIndex(this.i); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, decalMat()); m.receiveShadow = true; m.renderOrder = 1; m.layers.set(NOREFL); m.matrixAutoUpdate = false;
    group.add(m); return m;
  }
}

// ---------------------------------------------------------------- contact shadows
export const CONTACT = { uFog: { value: new THREE.Vector2(0.002, 0.01) }, uK: { value: 1 } };
const contactMat = () => shared('contact', () => new THREE.ShaderMaterial({
  uniforms: CONTACT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
  blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: `attribute vec4 iA; attribute vec4 iB; varying vec2 vP; varying vec4 vS; varying vec3 vV;
    void main(){
      vP = position.xy * (iB.xy + iB.z); vS = iB;
      float c = cos(iA.w), s = sin(iA.w);
      vec3 w = iA.xyz + vec3(vP.x * c + vP.y * s, .015, -vP.x * s + vP.y * c);
      vV = w - cameraPosition;
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
    }`,
  fragmentShader: FOG_GLSL + `uniform vec2 uFog; uniform float uK; varying vec2 vP; varying vec4 vS; varying vec3 vV;
    void main(){
      float r = min(min(vS.x, vS.y), .5);
      vec2 q = abs(vP) - vS.xy + r;
      float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
      float a = 1. - smoothstep(-r * .6, vS.z, d); a *= a;
      a *= vS.w * uK * (1. - fogAmt(vV, uFog.x, uFog.y)) * (1. - smoothstep(70., 120., length(vV)));
      gl_FragColor = vec4(0., 0., 0., a);
    }`,
}));

// Many soft footprints in one draw.
export class Contacts {
  constructor(max, dynamic = false) {
    this.max = max; this.n = 0; this.dynamic = dynamic;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    const A = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k); if (dynamic) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = A('iA', 4); this.B = A('iB', 4); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, contactMat()); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1.5; this.mesh.layers.set(NOREFL);
  }
  begin() { this.n = 0; }
  // Footprint of half size hw x hd, fading out over `soft` metres.
  add(x, y, z, hw, hd, ry = 0, soft = 0.5, k = 0.6) {
    if (this.n >= this.max) return;
    const i = this.n++, A = this.A.array, B = this.B.array;
    A[i * 4] = x; A[i * 4 + 1] = y; A[i * 4 + 2] = z; A[i * 4 + 3] = ry;
    B[i * 4] = hw; B[i * 4 + 1] = hd; B[i * 4 + 2] = soft; B[i * 4 + 3] = k;
  }
  end() {
    this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0;
    for (const a of [this.A, this.B]) { a.clearUpdateRanges(); if (this.n) a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); }
}

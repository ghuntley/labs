// Decals laid on floors and walls, soft contact shadows under things, and
// ground cover that follows the viewer.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { DECAL } from './world.js';
import { light, Q } from './shade.js';
import { Herd } from './models.js';
import { LOOK } from '../../core/tuning.js';

// cell, dark colour, light colour, roughness, metalness, strength, relief
const STYLE = {
  crack: ['crack', '#0c0a08', '#3a322a', .95, 0, .85, 1], crack2: ['crack2', '#0c0a08', '#3a322a', .95, 0, .85, 1],
  stain: ['stain', '#1c140c', '#3a2c1c', .8, 0, .5, 0], stain2: ['stain2', '#1c140c', '#3a2c1c', .8, 0, .5, 0],
  earth: ['stain', '#2a1e12', '#4a3a28', .95, 0, .4, 0],
  oil: ['stain', '#050505', '#141210', .25, 0, .75, 0],
  drip: ['drip', '#1a140e', '#3a3024', .7, 0, .6, 0], drip2: ['drip2', '#1a140e', '#3a3024', .7, 0, .6, 0],
  moss: ['moss', '#1a200c', '#3c4420', .95, 0, .6, 1], moss2: ['moss2', '#1a200c', '#3c4420', .95, 0, .6, 1],
  soot: ['soot', '#060504', '#1c1814', .95, 0, .85, .3], soot2: ['soot2', '#060504', '#1c1814', .95, 0, .85, .3],
  scuff: ['scuff', '#6a645c', '#b0a898', .6, 0, .35, .5],
  leaves: ['leaves', '#5a2e10', '#b08a30', .8, 0, 1, 1], grit: ['grit', '#3a322a', '#9a8c78', .9, 0, .9, 1],
  puddle: ['puddle', '#0a0c0e', '#101418', .05, 0, .55, 0], tyre: ['tyre', '#080808', '#141414', .7, 0, .6, 0],
  inlay: ['inlay', '#6a4a1c', '#d8a848', .35, 1, .9, 1], glyph: ['glyph', '#2a2016', '#6a5a44', .9, 0, .7, 1],
  hazard: ['hazard', '#141414', '#d8a818', .6, 0, .9, .3], vent: ['vent', '#08080a', '#6a6e74', .45, .8, 1, 1],
  print: ['print', '#2a2420', '#4a4038', .9, 0, .4, 1],
};
export const DECAL_KINDS = Object.keys(STYLE);

const mats = [];
function decalMat() {
  const fine = Q.level > 0 ? 1 : 0; if (mats[fine]) return mats[fine];
  const mat = mats[fine] = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, roughness: 1 });
  mat.userData.keep = true; mat.customProgramCacheKey = () => 'decal' + fine;
  mat.onBeforeCompile = sh => {
    sh.uniforms.tD = { value: tex('decals', { srgb: false, repeat: false }) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aD,aP,aQ; varying vec2 vDU; varying vec4 vD,vDP,vDQ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDU=uv; vD=aD; vDP=aP; vDQ=aQ;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tD; varying vec2 vDU; varying vec4 vD,vDP,vDQ;')
      .replace('#include <map_fragment>', `vec3 dd=texture2D(tD,vDU).rgb;
        diffuseColor=vec4(mix(vD.rgb,vDP.rgb,dd.g),dd.r*vD.a*(1.-smoothstep(60.,110.,length(vViewPosition))));
        if(diffuseColor.a<.01) discard;` + (fine ? `
        vec2 e=vec2(1./1024.,1./1280.)*1.5; float hx=texture2D(tD,vDU+vec2(e.x,0.)).b-dd.b, hy=texture2D(tD,vDU+vec2(0.,e.y)).b-dd.b;` : ''))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vDP.a;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vDQ.x;')
      .replace('#include <normal_fragment_maps>', !fine ? '' : `{ vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(vDU),s1=dFdy(vDU);
        vec3 p1=cross(q1,normal),p0=cross(normal,q0); vec3 T=p1*s0.x+p0*s1.x,B=p1*s0.y+p0*s1.y; float im=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-30));
        normal=normalize(normal-(T*hx+B*hy)*im*6.*vDQ.y); }`);
    light(sh);
  };
  return mat;
}

const _c = new THREE.Color(), _n = new THREE.Vector3(), _t = new THREE.Vector3(), _b = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3();
/** One mesh holding every decal. `h(x,z)` drapes floor decals over uneven ground. */
export function decalMesh(list, h) {
  const P = [], N = [], UV = [], D = [], Q = [], R = [], I = [];
  for (const d of list) {
    const st = STYLE[d.k]; if (!st) continue;
    const id = DECAL[st[0]], cu = (id % 4) / 4, cv = Math.floor(id / 4) / 5;
    const flat = d.n[1] > .9, drape = flat && h && !d.road;
    _n.set(...d.n).normalize();
    if (flat) { _t.set(Math.cos(d.a), 0, -Math.sin(d.a)); _b.set(-Math.sin(d.a), 0, -Math.cos(d.a)); }
    else { _t.crossVectors(_w.set(0, 1, 0), _n).normalize(); _b.crossVectors(_n, _t); _u.copy(_t); _w.copy(_b); const c = Math.cos(d.a), s = Math.sin(d.a); _t.copy(_u).multiplyScalar(c).addScaledVector(_w, s); _b.copy(_w).multiplyScalar(c).addScaledVector(_u, -s); }
    const seg = drape ? 4 : 1, o = P.length / 3, lift = drape ? .04 : .012;
    const c0 = _c.set(st[1]).toArray(), c1 = _c.set(d.c || st[2]).toArray(); if (d.c) { c1.forEach((v, i) => { c0[i] = v * .25; c1[i] = v * .8; }); }
    const y0 = drape ? h(d.x, d.z) : 0;
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const u = i / seg, v = j / seg, a = (u - .5) * d.s, b = (.5 - v) * d.sy;
      const x = d.x + _t.x * a + _b.x * b + _n.x * lift, z = d.z + _t.z * a + _b.z * b + _n.z * lift;
      let y = d.y + _t.y * a + _b.y * b + _n.y * lift; if (drape) y += h(x, z) - y0;
      P.push(x, y, z); N.push(_n.x, _n.y, _n.z); UV.push(cu + (.004 + u * .992) / 4, cv + (.004 + v * .992) / 5);
      D.push(...c0, st[5] * d.o * Math.min(1, LOOK.decals)); Q.push(...c1, st[3]); R.push(st[4], st[6], 0, 0);
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const k = o + j * (seg + 1) + i; I.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); }
  }
  if (!I.length) return null;
  const g = new THREE.BufferGeometry(), set = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  set('position', P, 3); set('normal', N, 3); set('uv', UV, 2); set('aD', D, 4); set('aP', Q, 4); set('aQ', R, 4); g.setIndex(I);
  const m = new THREE.Mesh(g, decalMat()); m.receiveShadow = true; m.renderOrder = 1; return m;
}

// ------------------------------------------------------------------ contact shadows
let blobMat;
/** Soft darkening where things meet the ground. Refilled every frame. */
export class Contacts {
  constructor(parent, max = 256, strength = 1) {
    this.max = max; this.n = 0; this.k = strength * LOOK.blobShadow;
    blobMat ||= new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute vec4 iB; attribute vec4 iS; varying vec3 vQ;
        void main(){ float c=cos(iB.w),s=sin(iB.w); vec2 p=position.xy*iS.xy; vQ=vec3(position.xy,iS.z);
          gl_Position=projectionMatrix*viewMatrix*vec4(iB.x+p.x*c+p.y*s,iB.y+iS.w,iB.z-p.x*s+p.y*c,1.); }`,
      fragmentShader: 'varying vec3 vQ; void main(){ float r=length(vQ.xy); float a=1.-smoothstep(.15,1.,r); gl_FragColor=vec4(0.,0.,0.,a*a*(3.-2.*a)*vQ.z); }',
    });
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    this.B = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.S = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iB', this.B); g.setAttribute('iS', this.S); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, blobMat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; parent.add(this.mesh);
    this.fixed = 0;
  }
  /** rx, rz: half sizes. lift: height of the thing above the floor. */
  add(x, y, z, rx, rz, ry = 0, lift = 0, k = 1) {
    if (this.n >= this.max || this.k <= 0) return;
    const reach = Math.max(rx, rz) * 2.5 + .5; if (lift > reach) return;
    const f = 1 - Math.max(lift, 0) / reach, grow = 1 + (1 - f) * .6, i = this.n++ * 4, B = this.B.array, S = this.S.array;
    B[i] = x; B[i + 1] = y; B[i + 2] = z; B[i + 3] = ry;
    S[i] = rx * grow; S[i + 1] = rz * grow; S[i + 2] = Math.min(.9, this.k * k * f * f); S[i + 3] = .02 + Math.max(rx, rz) * .01;
  }
  keep() { this.fixed = this.n; }
  begin() { this.n = this.fixed; }
  end() {
    this.g.instanceCount = this.n;
    for (const a of [this.B, this.S]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, this.n) * 4); a.needsUpdate = true; }
  }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); }
}

// ------------------------------------------------------------------ ground cover
/** Keeps the cells of ground cover near a point filled in. */
export class Cover {
  constructor(parent, plan, reach = LOOK.clutterReachM) {
    this.plan = plan; this.herd = new Herd(parent, false); this.cells = new Map(); this.near = []; this.at = ''; this.reach = reach * (plan.scale || 1); this.count = 0;
    this.eye = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3(); this.d = new THREE.Vector3();
  }
  /** culler and camera, when given, leave out cells behind the viewer. */
  update(x, z, box, culler, cam) {
    const C = this.plan.cell, key = box ? 'box' : Math.floor(x / C) + ',' + Math.floor(z / C);
    let dirty = false;
    if (key !== this.at) {
      this.at = key; dirty = true; this.near = [];
      const [x0, x1, z0, z1] = box || [x - this.reach, x + this.reach, z - this.reach, z + this.reach];
      if (this.cells.size > 600) this.cells.clear();
      for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) {
        if (!box && Math.hypot((i + .5) * C - x, (j + .5) * C - z) > this.reach + C * .5) continue;
        const k = i + ',' + j; let l = this.cells.get(k); if (!l) this.cells.set(k, l = this.plan.cover(i, j));
        if (l.length) this.near.push({ l, x: (i + .5) * C, y: l[0].y, z: (j + .5) * C });
      }
    }
    if (culler) {
      cam.getWorldDirection(this.d);
      const lens = cam.projectionMatrix.elements[0];
      if (!dirty && lens === this.lens && this.eye.distanceToSquared(cam.position) < 4 && this.dir.dot(this.d) > .995) return;
      this.eye.copy(cam.position); this.dir.copy(this.d); this.lens = lens;
    } else if (!dirty) return;
    this.herd.begin(); this.count = 0;
    for (const c of this.near) {
      if (culler && !culler.sees(c.x, c.y, c.z, C * 1.1 + 4, false)) continue;
      for (const o of c.l) { if (this.count > 2500) break; this.herd.put(o.m, o); this.count++; }
    }
    this.herd.end();
  }
  dispose() { this.herd.dispose(); }
}

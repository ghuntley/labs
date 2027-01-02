// Particles, shock rings, beams and debris.
import * as THREE from './three.js';
import { surface } from './models.js';
import { T } from '../tuning.js';

const VS = `attribute vec4 aC; attribute float aS; attribute float aK; varying vec4 vC; varying float vK; varying float vSeed; uniform float uScale;
void main(){ vC=aC; vK=aK; vSeed=fract(aK)*10.; vec4 mv=modelViewMatrix*vec4(position,1.); float z=-mv.z;
  vC.a*=smoothstep(.4,2.2,z); // nothing bursts in the lens
  gl_PointSize=clamp(aS*uScale/max(z,.1),0.,400.); gl_Position=projectionMatrix*mv; }`;
const FS = `varying vec4 vC; varying float vK; varying float vSeed;
void main(){ vec2 p=gl_PointCoord*2.-1.; float d=length(p); if(d>1.) discard;
  vec3 c=vC.rgb; float a;
  if(vK>2.5){ // a tongue of flame, cooling toward its tip
    float y=.5-p.y*.5, w=.62*(1.-y*y)*smoothstep(0.,.3,y)+.02;
    float x=p.x+sin(y*7.+vSeed*6.)*.16*y;
    float f=clamp(1.-abs(x)/w,0.,1.)*(1.-smoothstep(.55,1.,y));
    a=smoothstep(0.,.6,f); c=mix(c*vec3(.8,.35,.2),c*vec3(1.,1.5,2.2),f*f*(1.-y));
  } else a = vK<.5 ? pow(1.-d,2.) : vK<1.5 ? (1.-smoothstep(.2,1.,d))*.6 : ((1.-smoothstep(.7,1.,d))*smoothstep(.5,.8,d));
  gl_FragColor=vec4(c, vC.a*a); }`;

class Pool {
  constructor(max, additive) {
    this.max = max; this.p = [];
    const g = this.g = new THREE.BufferGeometry();
    this.P = new Float32Array(max * 3); this.C = new Float32Array(max * 4); this.S = new Float32Array(max); this.K = new Float32Array(max);
    for (const [k, a, w] of [['position', this.P, 3], ['aC', this.C, 4], ['aS', this.S, 1], ['aK', this.K, 1]]) g.setAttribute(k, new THREE.BufferAttribute(a, w).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uScale: { value: 500 } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.obj = new THREE.Points(g, this.mat); this.obj.frustumCulled = false; this.obj.renderOrder = additive ? 6 : 5;
  }
  add(o) { if (this.p.length < this.max) this.p.push(o); }
  update(dt) {
    let j = 0; const L = this.p;
    for (let i = 0; i < L.length; i++) {
      const o = L[i]; o.t += dt; if (o.t >= o.life) continue;
      const dr = Math.exp(-(o.drag || 0) * dt);
      o.vx *= dr; o.vy = o.vy * dr - (o.g || 0) * dt; o.vz *= dr;
      if (o.swirl) { const a = o.swirl * dt, c = Math.cos(a), s = Math.sin(a), x = o.x - o.cx, z = o.z - o.cz; o.x = o.cx + x * c - z * s; o.z = o.cz + x * s + z * c; }
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      const u = Math.max(0, o.t / o.life), fade = Math.min(1, u * 8) * (1 - u) * (1 - u * 0.3);
      this.P[j * 3] = o.x; this.P[j * 3 + 1] = o.y; this.P[j * 3 + 2] = o.z;
      this.C[j * 4] = o.r; this.C[j * 4 + 1] = o.gr; this.C[j * 4 + 2] = o.b; this.C[j * 4 + 3] = (o.a ?? 1) * fade;
      this.S[j] = o.s + ((o.s1 ?? o.s) - o.s) * u; this.K[j] = o.k || 0;
      L[j++] = o;
    }
    L.length = j; this.g.setDrawRange(0, j);
    for (const k in this.g.attributes) { const a = this.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, j * a.itemSize); a.needsUpdate = true; }
  }
}

const ringMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uC: { value: new THREE.Color() }, uA: { value: 1 }, uW: { value: 0.15 } },
  vertexShader: 'varying vec2 vU; void main(){ vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform vec3 uC; uniform float uA,uW; varying vec2 vU; void main(){ float d=length(vU); float a=smoothstep(1.-uW*2.,1.-uW*.3,d)*(1.-smoothstep(.96,1.,d))+(1.-smoothstep(0.,1.,d))*.12; gl_FragColor=vec4(uC*a*uA,1.); }',
});
const beamMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uC: { value: new THREE.Color() }, uA: { value: 1 }, uT: { value: 0 } },
  vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
  fragmentShader: 'uniform vec3 uC; uniform float uA,uT; varying vec2 vU; varying float vF; void main(){ float s=.7+.3*sin(vU.x*40.+uT*3.+vU.y*8.); float a=vF*vF*pow(clamp(1.-vU.y,0.,1.),1.5)*s; gl_FragColor=vec4(uC*a*uA,1.); }',
});
export function beam(color, r = 0.6, h = 6, a = 0.5) {
  const m = new THREE.Mesh(beamGeo(), beamMat()); m.scale.set(r, h, r); m.material.uniforms.uC.value.set(color); m.material.uniforms.uA.value = a; m.renderOrder = 4; return m;
}
let BG, RG;
const beamGeo = () => BG ||= new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0);
const ringGeo = () => RG ||= new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
export function ringMesh(color, w = 0.12) { const m = new THREE.Mesh(ringGeo(), ringMat()); m.material.uniforms.uC.value.set(color); m.material.uniforms.uW.value = w; m.renderOrder = 4; return m; }

/** A soft halo that always faces the eye. Set its strength through material.uniforms.uA. */
export function halo(color, r = 0.5, a = 0.3) {
  const m = new THREE.Mesh(RG2 ||= new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uC: { value: new THREE.Color(color) }, uA: { value: a }, uR: { value: r } },
    vertexShader: 'uniform float uR; varying vec2 vU; void main(){ vU=position.xy; vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.); mv.xy+=position.xy*uR; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 uC; uniform float uA; varying vec2 vU; void main(){ float d=max(1.-length(vU),0.); gl_FragColor=vec4(uC*d*d*d*uA,1.); }' }));
  m.frustumCulled = false; m.renderOrder = 4; return m;
}
let RG2;

const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

// A chipped lump about 10 cm across: an uneven, flat-faced solid in the layout
// the shared model material reads. Its colour comes from the instance.
function chip() {
  const g = new THREE.IcosahedronGeometry(0.05, 0), P = g.attributes.position, seen = new Map();
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < P.count; i++) {
    const k = [P.getX(i), P.getY(i), P.getZ(i)].map(v => v.toFixed(3)).join();
    if (!seen.has(k)) seen.set(k, 0.65 + r() * 0.6);
    const f = seen.get(k); P.setXYZ(i, P.getX(i) * f * 1.3, P.getY(i) * f * 0.7, P.getZ(i) * f);
  }
  g.computeVertexNormals(); g.deleteAttribute('uv');
  const C = new Float32Array(P.count * 4), X = new Float32Array(P.count * 4);
  for (let i = 0; i < P.count; i += 3) {
    const v = 0.55 + r() * 0.45;
    for (let j = i; j < i + 3; j++) { C.set([v, v, v, 0.6 + r() * 0.4], j * 4); X.set([0.55, 0.25, 1, 0], j * 4); }
  }
  g.setAttribute('aCol', new THREE.BufferAttribute(C, 4)); g.setAttribute('aSrf', new THREE.BufferAttribute(X, 4));
  return g;
}

export class FX {
  constructor(q) {
    this.k = q.fx; this.root = new THREE.Group();
    this.add = new Pool(Math.round(2500 * Math.max(0.4, q.fx)), true); this.smoke = new Pool(Math.round(700 * Math.max(0.4, q.fx)), false);
    this.root.add(this.smoke.obj, this.add.obj);
    this.live = []; this.debris = []; this.emitters = [];
    this.c = new THREE.Color();
  }
  n(k) { return Math.max(1, Math.round(k * this.k)); }
  col(c, gain = 1) { this.c.set(c); return { r: this.c.r * gain, gr: this.c.g * gain, b: this.c.b * gain }; }
  spark(p, color, { n = 16, speed = 4, dir = null, life = 0.5, size = 0.12, g = 6, gain = 3, up = 1 } = {}) {
    const c = this.col(color, gain);
    for (let i = 0; i < this.n(n); i++) {
      let vx = rnd(), vy = Math.random() * up + rnd(0.4), vz = rnd();
      if (dir) { vx = vx * 0.6 + dir.x; vy = vy * 0.6 + dir.y; vz = vz * 0.6 + dir.z; }
      const s = speed * (0.4 + Math.random() * 0.8);
      this.add.add({ ...c, x: p.x, y: p.y, z: p.z, vx: vx * s, vy: vy * s, vz: vz * s, t: 0, life: life * (0.5 + Math.random()), s: size * (0.6 + Math.random() * 0.8), s1: 0.01, g, drag: 1.5 });
    }
  }
  /** A gout of flame. */
  blaze(p, { n = 7, r = 0.8, size = 1.2, life = 0.75, speed = 2.2 } = {}) {
    for (let i = 0; i < this.n(n); i++) {
      const s = size * (0.6 + Math.random() * 0.7);
      this.add.add({ r: 1.9, gr: 0.45 + Math.random() * 0.3, b: 0.06, x: p.x + rnd(r), y: p.y + s * 0.35, z: p.z + rnd(r), vx: rnd(0.6), vy: speed * (0.6 + Math.random() * 0.8), vz: rnd(0.6), t: -Math.random() * 0.2, life: life * (0.6 + Math.random() * 0.7), s, s1: s * 0.4, a: 0.5, k: 3 + Math.random() * 0.9, drag: 1.5 });
    }
  }
  glow(p, color, size = 2, life = 0.3, gain = 2) { this.add.add({ ...this.col(color, gain), x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, t: 0, life, s: size, s1: size * 1.4 }); }
  puff(p, color = 0x8a8078, { n = 8, speed = 1.2, life = 1.2, size = 0.6, a = 0.35, rise = 0.5 } = {}) {
    const c = this.col(color);
    for (let i = 0; i < this.n(n); i++) { const an = Math.random() * 6.283, s = speed * (0.5 + Math.random()); this.smoke.add({ ...c, x: p.x + rnd(0.2), y: p.y + 0.1, z: p.z + rnd(0.2), vx: Math.cos(an) * s, vy: rise * Math.random(), vz: Math.sin(an) * s, t: 0, life: life * (0.6 + Math.random() * 0.6), s: size * 0.5, s1: size * 1.6, a, k: 1, drag: 2 }); }
  }
  rise(p, color, { n = 20, r = 0.6, life = 1.2, speed = 1.5, size = 0.1, swirl = 3, gain = 3 } = {}) {
    const c = this.col(color, gain);
    for (let i = 0; i < this.n(n); i++) { const an = Math.random() * 6.283, d = r * (0.4 + Math.random() * 0.6); this.add.add({ ...c, x: p.x + Math.cos(an) * d, y: p.y + Math.random() * 0.4, z: p.z + Math.sin(an) * d, cx: p.x, cz: p.z, swirl, vx: 0, vy: speed * (0.5 + Math.random()), vz: 0, t: -Math.random() * 0.3, life: life * (0.6 + Math.random() * 0.6), s: size, s1: 0.02 }); }
  }
  ring(p, color, r0 = 0.3, r1 = 2.5, life = 0.5, gain = 2) {
    const m = ringMesh(color, 0.14); m.material.uniforms.uC.value.multiplyScalar(gain); m.position.set(p.x, p.y + 0.08, p.z); this.root.add(m);
    this.live.push({ m, t: 0, life, f: u => { const e = 1 - (1 - u) ** 3; m.scale.setScalar(r0 + (r1 - r0) * e); m.material.uniforms.uA.value = 1 - u; } });
  }
  pillar(p, color, r = 0.7, h = 7, life = 0.9, gain = 1.5) {
    const m = beam(color, r, h, 1); m.material.uniforms.uC.value.multiplyScalar(gain); m.position.copy(p); this.root.add(m);
    this.live.push({ m, t: 0, life, f: u => { m.material.uniforms.uA.value = Math.sin(Math.PI * u); m.material.uniforms.uT.value = u * 3; m.scale.x = m.scale.z = r * (1 - u * 0.6); } });
  }
  /** Small chips thrown from p. `color` is one colour or a list to mix. */
  shatter(p, color, n = 14, power = 4, { dir = null, h = 0.9, size = 1, spread = 0.25 } = {}) {
    if (!this.shards) {
      this.shards = new THREE.InstancedMesh(chip(), surface({ grain: 'rock', rim: 0.3 }), 200);
      this.shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.shards.frustumCulled = false; this.shards.count = 0; this.root.add(this.shards);
      this.shards.setColorAt(0, new THREE.Color());
    }
    const mix = Array.isArray(color) ? color : [color];
    for (let i = 0; i < this.n(n); i++) {
      if (this.debris.length >= 200) this.debris.shift();
      const an = Math.random() * 6.283, s = power * (0.3 + Math.random() * 0.8), c = new THREE.Color(mix[i % mix.length]).multiplyScalar(0.7 + Math.random() * 0.5);
      const k = size * (0.35 + Math.random() ** 2 * 1.1);
      this.debris.push({ x: p.x + rnd(spread), y: p.y + 0.15 + Math.random() * h, z: p.z + rnd(spread), fl: p.y + 0.02 * k,
        vx: Math.cos(an) * s * 0.6 + (dir ? dir.x * s * 0.6 : 0), vy: s * (0.5 + Math.random() * 0.8), vz: Math.sin(an) * s * 0.6 + (dir ? dir.z * s * 0.6 : 0),
        r: Math.random() * 6, r2: Math.random() * 6, w: rnd(16), s: k, sx: 0.6 + Math.random() * 1.2, sy: 0.5 + Math.random() * 0.8, t: 0, life: T.debrisS * (0.5 + Math.random() * 0.5), c });
    }
  }
  /** Standing emitters, e.g. burning cells: [{p, kind}] */
  setEmitters(list) { this.emitters = list; }
  update(dt, cam, h) {
    const sc = h / (2 * Math.tan((cam.fov * Math.PI) / 360));
    this.add.mat.uniforms.uScale.value = this.smoke.mat.uniforms.uScale.value = sc;
    for (const e of this.emitters) {
      e.acc = (e.acc || 0) + dt * (e.rate || 14) * this.k;
      while (e.acc > 1) {
        e.acc--; const p = e.p, r = e.r || 0.6;
        if (e.kind === 'fire') {
          const big = e.big || 1, s = (0.7 + Math.random() * 0.6) * big;
          this.add.add({ r: 2.6, gr: 0.7 + Math.random() * 0.4, b: 0.12, x: p.x + rnd(r), y: p.y + s * 0.4, z: p.z + rnd(r), vx: rnd(0.2) + (e.wind || 0), vy: (0.8 + Math.random() * 1.1) * big, vz: rnd(0.2), t: 0, life: 0.5 + Math.random() * 0.5, s, s1: s * 0.35, a: 0.6, k: 3 + Math.random() * 0.9 });
          if (Math.random() < 0.15) this.smoke.add({ r: 0.05, gr: 0.045, b: 0.04, x: p.x, y: p.y + 1 * (e.big || 1), z: p.z, vx: 0.3 + (e.wind || 0), vy: 1.5 * (e.big || 1), vz: 0, t: 0, life: 2.5, s: 0.6 * (e.big || 1), s1: 2.4 * (e.big || 1), a: 0.3, k: 1 });
        } else if (e.kind === 'mote') {
          this.add.add({ ...this.col(e.color || 0xffe0b0, e.gain || 1.2), x: p.x + rnd(r), y: p.y + Math.random() * (e.h || 6), z: p.z + rnd(r), vx: rnd(0.15) + (e.wind || 0), vy: rnd(0.1) + (e.vy || 0.05), vz: rnd(0.15), t: 0, life: 5 + Math.random() * 4, s: (e.size || 0.05) * (0.5 + Math.random()), a: 0.8 });
        }
      }
    }
    this.add.update(dt); this.smoke.update(dt);
    this.live = this.live.filter(l => { l.t += dt; const u = l.t / l.life; if (u >= 1) { this.root.remove(l.m); l.m.material.dispose(); return false; } l.f(u); return true; });
    if (this.shards) {
      const M = this._m ||= new THREE.Matrix4(), Q = this._q ||= new THREE.Quaternion(), E = this._e ||= new THREE.Euler(), V = this._v ||= new THREE.Vector3(), S = this._s ||= new THREE.Vector3();
      this.debris = this.debris.filter(d => (d.t += dt) < d.life);
      this.debris.forEach((d, i) => {
        if (d.y > d.fl || d.vy > 0) { d.vy -= T.debrisG * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.r += d.w * dt; if (d.y < d.fl) { d.y = d.fl; d.vy = Math.abs(d.vy) > 2 ? -d.vy * T.debrisBounce : 0; d.vx *= 0.5; d.vz *= 0.5; d.w *= 0.5; } }
        const k = d.s * Math.min(1, (d.life - d.t) / T.debrisSinkS);
        this.shards.setMatrixAt(i, M.compose(V.set(d.x, d.y, d.z), Q.setFromEuler(E.set(d.r, d.r2 + d.r * 0.7, d.r2)), S.set(k * d.sx, k * d.sy, k))); this.shards.setColorAt(i, d.c);
      });
      this.shards.count = this.debris.length; this.shards.instanceMatrix.needsUpdate = true; this.shards.instanceColor.needsUpdate = true;
    }
  }
  clear() { this.add.p.length = 0; this.smoke.p.length = 0; this.debris = []; for (const l of this.live) { this.root.remove(l.m); l.m.material.dispose(); } this.live = []; }
}

// Bodies that are not people: a bodiless point of view, probes, Hermann's worm, Liesl's butterfly,
// and the extra limbs worn in five dimensions. Each offers the same handful of calls as a Figure.
import * as THREE from './three.js';
import { model, instance } from './kit.js';
import { makeLight } from './spells.js';
import { cu, glowMat, own, dispose, flare } from './glow.js';
import { damp } from '../util.js';

export const KIT_FOR = { worm: ['wormseg', 'wormleg', 'wormhead'], car: ['car'] };
const K = {};
export const loadThing = kind => Promise.all((KIT_FOR[kind] || []).map(async n => { K[n] = await model(n); }));

function tinted(md, c) {
  const o = instance(md);
  if (c !== undefined) for (const m of o.children) {
    if (!m.material.isMeshStandardMaterial) continue;
    const g = m.geometry.clone(), a = g.attributes.color, t = new THREE.Color(c);
    for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * t.r, a.getY(i) * t.g, a.getZ(i) * t.b);
    m.geometry = g; m.userData.own = true;
  }
  return o;
}

class Thing {
  constructor(eye) { this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.t = Math.random() * 5; this.eyeH = eye; this.thing = true; this.talk = 0; }
  set fadeOut(v) { this.body.scale.setScalar(Math.max(0.001, 1 - v)); }
  set aura(v) { this.glow = v; }
  hit() { this.shake = 1; }
  update(dt, s) { this.t += dt; this.talk = damp(this.talk, s.talk ? (s.voice ?? 0.5 + 0.5 * Math.sin(this.t * 12)) : 0, 15, dt); this.step(dt, s); }
  dispose() { dispose(this.root); }
}

class Mote extends Thing {
  constructor(o) { super(1.3); this.l = makeLight(o.c ?? 0xc0a0ff, 0.35, 2, false); this.l.position.y = 1.3; this.body.add(this.l); this.mote = true; }
  step(dt) { this.l.userData.spin.rotation.y += dt * 2.5; this.l.position.y = 1.3 + Math.sin(this.t * 2) * 0.08; }
}

class Car extends Thing {
  constructor(o) { super(0.6); this.m = tinted(K.car, o.c); this.body.add(this.m); this.m.position.y = 0.4; this.jet = flare(this.body, 0xffa060, 0.8, 0.6); this.jet.position.set(0, 0.45, -1.8); }
  step(dt, s) {
    const v = (s.speed || 0) / 8; this.m.position.y = 0.4 + Math.sin(this.t * 2.2) * 0.06 + this.talk * 0.05;
    this.m.rotation.x = damp(this.m.rotation.x, -v * 0.06 - this.talk * 0.08, 6, dt); this.m.rotation.z = Math.sin(this.t * 1.3) * 0.03;
    this.jet.material.uniforms.uA.value = 0.4 + v;
  }
}

// Hermann's Escher worm: a train of segments rearing up to a head.
class Worm extends Thing {
  constructor(o) {
    super(1.7);
    const mk = n => { const m = tinted(K[n], o.pale ? 0xc8d8ff : undefined); this.body.add(m); return m; };
    this.segs = Array.from({ length: 11 }, (_, i) => { const s = mk('wormseg'), k = 1 - Math.max(0, i - 6) * 0.13; s.scale.setScalar(k * 1.1); const l = mk('wormleg'), r = mk('wormleg'); r.scale.x = -1; return { s, l, r, k }; });
    this.head = mk('wormhead'); this.head.scale.setScalar(1.15);
  }
  step(dt, s) {
    const n = this.segs.length, mv = Math.min(1, (s.speed || 0) / 2); this.ph = (this.ph || 0) + dt * (1.5 + mv * 8);
    for (let i = 0; i < n; i++) {
      const g = this.segs[i], u = i / (n - 1), rise = Math.max(0, 1 - u * 2.6);
      const z = 0.1 - u * 3.2 + rise * 0.5, y = rise * rise * 1.0 - 0.1 * (1 - g.k), x = Math.sin(this.ph - i * 0.7) * 0.08 * (0.5 + mv) * (0.4 + u);
      const pitch = -rise * 1.1;
      g.s.position.set(x, y - Math.cos(pitch) * 0.55 * g.k + 0.55 * g.k * 0.9, z - Math.sin(pitch) * 0.55 * g.k); g.s.rotation.set(pitch, Math.cos(this.ph - i * 0.7) * 0.15, 0, 'YXZ');
      const cy = y + 0.5 * g.k;
      for (const [leg, sg] of [[g.l, 1], [g.r, -1]]) { leg.position.set(x + sg * 0.15 * g.k, cy, z); leg.scale.set(sg * g.k, g.k, g.k); leg.rotation.set(Math.sin(this.ph * 2 + i + sg) * 0.4 * (0.3 + mv + rise), 0, sg * (rise * 0.8 + (rise > 0.3 ? this.talk * 0.5 * Math.sin(this.t * 8 + i) : 0))); }
      if (!i) { this.head.position.set(x, cy + 0.25, z + 0.12); this.head.rotation.set(-0.1 + this.talk * 0.2 * Math.sin(this.t * 9), (s.look || 0) * 0.6, Math.sin(this.t * 1.5) * 0.08); }
    }
  }
}

// Liesl: a cloud of butterflies holding the shape of a person.
class Butterfly extends Thing {
  constructor() {
    super(1.6); const n = 420, seed = new Float32Array(n * 4), at = new Float32Array(n * 3), R = Math.random;
    for (let i = 0; i < n; i++) {
      const k = R(), a = R() * 6.283; let x, y, z, r;
      if (k < 0.12) { const u = R() * 2 - 1, s = Math.sqrt(1 - u * u); x = Math.cos(a) * s * 0.12; y = 1.62 + u * 0.14; z = Math.sin(a) * s * 0.12; }
      else if (k < 0.5) { y = 0.9 + R() * 0.55; r = 0.17 + 0.04 * Math.sin((y - 0.9) * 6); x = Math.cos(a) * r; z = Math.sin(a) * r * 0.65; }
      else if (k < 0.7) { const s = R() < 0.5 ? -1 : 1, u = R(); x = s * (0.24 + u * 0.12) + (R() - 0.5) * 0.08; y = 1.4 - u * 0.6; z = (R() - 0.5) * 0.08; }
      else if (k < 0.92) { const s = R() < 0.5 ? -1 : 1; y = R() * 0.9; x = s * 0.1 + Math.cos(a) * 0.07; z = Math.sin(a) * 0.07; }
      else { x = Math.cos(a) * 0.6; y = 0.5 + R() * 1.4; z = Math.sin(a) * 0.6; }
      at.set([x, y, z], i * 3); seed.set([R(), R(), R(), k > 0.92 ? 1 : 0], i * 4);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, 1, 0, -1, 1, 0, 1, 0, 0, 1, 0, 0, -1, -1, 0, -1, -1, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]);
    g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 3)); g.setAttribute('sd', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = n;
    this.m = own(this.body, g, glowMat(`varying float vH; void main(){ vec2 p=vec2(abs(vP.x),vP.z); float w=length((p-vec2(.5,.3))*vec2(1.,1.1))-.5; float w2=length((p-vec2(.35,-.45))*vec2(1.2,1.3))-.38;
      float d=min(w,w2); if(d>0.) discard; vec3 c=mix(uC,uC2,vH); c*=.5+.8*smoothstep(0.,-.3,d); c+=.6*step(.8,fract(atan(p.y,p.x)*3.))*(1.-smoothstep(-.2,0.,d)); gl_FragColor=vec4(c*uA,1.); }`, cu(0x40e080, 1.3, 0xc0ff60), {
      transparent: false, depthWrite: true, blending: THREE.NormalBlending,
      vertexShader: `attribute vec3 at; attribute vec4 sd; uniform float uTime,uK; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec3 vW; varying float vH;
        void main(){ vP=position; vUv=vec2(0.); vN=vec3(0.,0.,1.); vV=vN; vH=sd.z; float t=uTime*(.6+sd.x)+sd.y*40.;
          vec3 c=at+vec3(sin(t*1.3),sin(t*1.7+1.),cos(t*1.1))*(.03+uK*.04+sd.w*.2);
          if(sd.w>.5){ float a=uTime*.8+sd.x*6.28; c=vec3(cos(a)*.6,at.y+sin(t)*.2,sin(a)*.6); }
          float fl=sin(uTime*(14.+sd.x*8.)+sd.y*30.)*.9+.3, s=.035+sd.z*.025; vec3 p=vec3(position.x*cos(fl),abs(position.x)*sin(fl),position.z)*s;
          float yaw=sd.y*6.28+sin(t)*.8; p=vec3(p.x*cos(yaw)+p.z*sin(yaw),p.y+p.z*.6,-p.x*sin(yaw)+p.z*cos(yaw));
          vec4 w=modelMatrix*vec4(c+p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }` }));
    this.m.frustumCulled = false;
  }
  step() { this.m.material.uniforms.uK.value = this.talk; }
}

export function makeThing(o) { return new ({ mote: Mote, car: Car, worm: Worm, butterfly: Butterfly })[o.thing](o); }

// In five dimensions each traveller wears a second pair of arms and legs, seen as light folded out of view.
export function addLimbs(f, color) {
  const mat = glowMat('void main(){ float r=1.-facing(); gl_FragColor=vec4(uC*(.15+r*r*1.4)*uA,1.); }', cu(color, 0.8), { side: THREE.FrontSide });
  const limb = (len, r) => { const g = new THREE.CapsuleGeometry(r, len, 4, 10).translate(0, -len / 2, 0); const m = new THREE.Mesh(g, mat); m.userData.own = true; return m; };
  const parts = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.17, 1.22, -0.05); const a1 = limb(0.28, 0.045), a2 = limb(0.26, 0.038); a2.position.y = -0.3; arm.add(a1); a1.add(a2); f.root.add(arm);
    const leg = new THREE.Group(); leg.position.set(s * 0.14, 0.95, -0.06); const l1 = limb(0.42, 0.065), l2 = limb(0.42, 0.05); l2.position.y = -0.46; leg.add(l1); l1.add(l2); f.root.add(leg);
    parts.push({ s, arm, a2, leg, l2 });
  }
  parts[0].a2.userData.ownMat = true;
  f.limbs = (t, talk) => { for (const p of parts) { const w = Math.sin(t * 1.4 + p.s) * 0.1 + talk * 0.4; p.arm.rotation.set(-0.3 - w, 0, p.s * (0.7 + w * 0.5)); p.a2.rotation.set(-1.1 - w, 0, 0); p.leg.rotation.set(0.25, 0, p.s * 0.35); p.l2.rotation.set(0.1, 0, -p.s * 0.3); } };
  const d = f.dispose.bind(f); f.dispose = () => { for (const p of parts) { dispose(p.arm); dispose(p.leg); } d(); };
}

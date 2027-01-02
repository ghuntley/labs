// Shared drawing tools for the set pieces: glowing sprites, bolts, floor telegraphs and dressed props.
import * as THREE from '../../gfx/three.js';
import { model, instance } from '../../gfx/kit.js';
import { clamp, damp } from '../../core/util.js';

export { THREE };
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const vec = p => new THREE.Vector3(p.x, p.y, p.z);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;

// ------------------------------------------------------------ textures
const texCache = {};
function canvasTex(key, n, draw) {
  if (texCache[key]) return texCache[key];
  const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); draw(x, n);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (texCache[key] = t);
}
export const glowTex = () => canvasTex('glow', 64, (x, n) => { const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,.6)'); g.addColorStop(0.5, 'rgba(255,255,255,.15)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); });
export const starTex = () => canvasTex('star', 64, (x, n) => { x.translate(n / 2, n / 2); x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? n * 0.18 : n * 0.46, a = i * Math.PI / 5 - Math.PI / 2; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); });
export const puffTex = () => canvasTex('puff', 64, (x, n) => { for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? n * 0.16 : 0, cx = n / 2 + Math.cos(a) * r, cy = n / 2 + Math.sin(a) * r, g = x.createRadialGradient(cx, cy, 0, cx, cy, n * 0.3); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); } });

// ------------------------------------------------------------ particles: one draw call per blend mode
const PV = `attribute vec3 iPos; attribute vec3 iVel; attribute vec4 iCol; attribute vec2 iSize;
varying vec2 vUv; varying vec4 vC;
void main(){ vUv=uv; vC=iCol; vec4 mv=viewMatrix*vec4(iPos,1.);
  vec2 q=position.xy; float st=iSize.y;
  if(st>0.){ vec3 vv=(viewMatrix*vec4(iVel,0.)).xyz; vec2 ax=vv.xy; float l=length(ax); ax=l>1e-4?ax/l:vec2(1.,0.);
    mv.xy+=ax*q.x*(iSize.x+st*l)+vec2(-ax.y,ax.x)*q.y*iSize.x; }
  else mv.xy+=q*iSize.x;
  gl_Position=projectionMatrix*mv; }`;
const PF = `uniform sampler2D map; uniform float uAdd; varying vec2 vUv; varying vec4 vC;
void main(){ float a=texture2D(map,vUv).a; if(uAdd>.5) gl_FragColor=vec4(vC.rgb*a*vC.a,1.); else gl_FragColor=vec4(vC.rgb,a*vC.a); }`;

class Sparks {
  constructor(root, max, add, tex) {
    this.max = max; this.n = 0; this.P = [];
    const g = this.g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const at = (k, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.aP = at('iPos', 3); this.aV = at('iVel', 3); this.aC = at('iCol', 4); this.aS = at('iSize', 2);
    this.m = new THREE.ShaderMaterial({ vertexShader: PV, fragmentShader: PF, uniforms: { map: { value: tex }, uAdd: { value: add ? 1 : 0 } }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 20 : 19; g.instanceCount = 0; root.add(this.mesh);
  }
  add(o) { if (this.P.length < this.max) this.P.push(o); }
  update(dt) {
    const P = this.P; let j = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; p.t += dt; if (p.t >= p.life) continue;
      const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vy = p.vy * dr - p.grav * dt; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.4; }
      const u = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * u, a = p.a * (p.fadeIn ? Math.min(1, u * 5) : 1) * (1 - u * u);
      this.aP.setXYZ(j, p.x, p.y, p.z); this.aV.setXYZ(j, p.vx, p.vy, p.vz); this.aC.setXYZW(j, p.r, p.g, p.b, a); this.aS.setXY(j, s, p.st);
      P[j++] = p;
    }
    P.length = j; this.g.instanceCount = j;
    if (j) for (const a of [this.aP, this.aV, this.aC, this.aS]) a.needsUpdate = true;
  }
  dispose() { this.g.dispose(); this.m.dispose(); }
}

// ------------------------------------------------------------ bolts: camera-facing streaks with a hot core
const BV = `attribute vec3 iA; attribute vec3 iB; attribute vec4 iC; varying vec2 vUv; varying vec3 vC;
void main(){ vec3 a=(viewMatrix*vec4(iA,1.)).xyz, b=(viewMatrix*vec4(iB,1.)).xyz; vec3 d=b-a; vec3 p=mix(a,b,position.x);
  vec3 side=cross(d,p); float l=length(side); side=l>1e-5?side/l:vec3(1.,0.,0.);
  float w=max(iC.w, -p.z*.004); vec3 dn=normalize(d+1e-5);
  p+=side*position.y*w+dn*(position.x*2.-1.)*w; vUv=vec2(position.x,position.y); vC=iC.rgb; gl_Position=projectionMatrix*vec4(p,1.); }`;
const BF = `varying vec2 vUv; varying vec3 vC; void main(){ float r=abs(vUv.y); float ends=smoothstep(0.,.35,vUv.x)*smoothstep(1.,.9,vUv.x);
  float core=smoothstep(.3,0.,r)*min(1.,max(vC.r,max(vC.g,vC.b))), halo=pow(1.-r,2.5); gl_FragColor=vec4((vC*halo*2.4+vec3(1.)*core*1.6)*ends,1.); }`;
class Bolts {
  constructor(root, max = 96) {
    this.max = max; const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (k, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.A = at('iA', 3); this.B = at('iB', 3); this.C = at('iC', 4); this.n = 0; this.c = new THREE.Color();
    this.m = new THREE.ShaderMaterial({ vertexShader: BV, fragmentShader: BF, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 21; g.instanceCount = 0; root.add(this.mesh);
  }
  begin() { this.n = 0; }
  // A streak from tail a to head b.
  put(a, b, color, w = 0.08, k = 1) { if (this.n >= this.max) return; const i = this.n++; this.c.set(color); this.A.setXYZ(i, a.x, a.y, a.z); this.B.setXYZ(i, b.x, b.y, b.z); this.C.setXYZW(i, this.c.r * k, this.c.g * k, this.c.b * k, w); }
  end() { this.g.instanceCount = this.n; if (this.n) { this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true; } }
  dispose() { this.g.dispose(); this.m.dispose(); }
}

// ------------------------------------------------------------ floor telegraphs
// shape 0 disc, 1 lane (along +z), 2 cone, 3 soft marker, 4 shock ring
const DV = `varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const DF = `uniform vec3 uC; uniform float uFill, uA, uShape, uTime, uAng; varying vec2 vP;
void main(){ float a=0.; vec2 p=vP;
  if(uShape<.5){ float r=length(p); if(r>1.) discard; float ang=atan(p.y,p.x);
    float edge=smoothstep(.9,.94,r)*smoothstep(1.,.97,r); float dash=step(.5,fract(ang*3.8197+uTime*.6))*smoothstep(.8,.83,r)*smoothstep(.88,.85,r);
    float fill=step(r,uFill)*(.12+.22*r); float lip=smoothstep(.06,0.,abs(r-uFill))*.8;
    float hatch=step(.5,fract((p.x+p.y)*5.-uTime))*.08; a=edge+dash*.6+fill+lip+hatch+.08; }
  else if(uShape<1.5){ float x=abs(p.x), y=p.y*.5+.5; float edge=smoothstep(.86,.95,x); float chev=step(.6,fract(y*6.-x*.8-uTime*2.5))*.35;
    a=(edge*.9+chev+step(y,uFill)*.25+.08)*smoothstep(1.,.85,y)*smoothstep(0.,.08,y); }
  else if(uShape<2.5){ float r=length(p); float ang=abs(atan(p.x,p.y)); if(r>1.||ang>uAng) discard;
    float edge=smoothstep(uAng-.05,uAng,ang)+smoothstep(.95,.99,r); float sweep=smoothstep(.08,0.,abs(r-fract(uTime*.5)))*.25;
    a=(.32*(1.-r*.6)+edge*.5+sweep+step(r,uFill)*.3)*smoothstep(0.,.06,r); }
  else if(uShape<3.5){ float r=length(p); if(r>1.) discard; float ang=atan(p.y,p.x);
    a=smoothstep(.86,.93,r)*smoothstep(1.,.95,r)*(.55+.45*step(.3,fract(ang*1.9099+uTime*.3)))+pow(r,3.)*.35+smoothstep(.05,0.,abs(r-fract(uTime*.7)))*.3*(1.-r); }
  else { float r=length(p); if(r>1.) discard; a=smoothstep(.12,0.,abs(r-.85))*.9+smoothstep(.5,.85,r)*step(r,.85)*.15; }
  gl_FragColor=vec4(uC*(.6+a*1.4),clamp(a,0.,1.)*uA); }`;
let discGeo;
export function decal(color = 0xff3020, shape = 0) {
  discGeo ||= new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({ vertexShader: DV, fragmentShader: DF, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    uniforms: { uC: { value: new THREE.Color(color) }, uFill: { value: 0 }, uA: { value: 1 }, uShape: { value: shape }, uTime: { value: 0 }, uAng: { value: 0.5 } } });
  const o = new THREE.Mesh(discGeo, m); o.renderOrder = 5; o.u = m.uniforms; o.frustumCulled = false; return o;
}

// A soft additive sprite.
export function sprite(color, size = 1, k = 1, tex = glowTex()) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.scale.setScalar(size); s.renderOrder = 18; return s;
}
export const glowMat = (color, k = 3, o = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), ...o });
export const addMat = (color, k = 1, a = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });

// Fresnel shell for shields and auras.
export function shellMat(color, k = 1) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(color) }, uA: { value: k }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 uC; uniform float uA,uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.5); float b=.75+.25*sin(vP.y*18.-uTime*6.); gl_FragColor=vec4(uC*(f*1.6+.04)*b*uA,1.); }' });
}
// Energy flowing along a tube (uv.y along its length).
export function flowMat(color, k = 1, speed = 2) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(color) }, uA: { value: k }, uTime: { value: 0 }, uS: { value: speed } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform vec3 uC; uniform float uA,uTime,uS; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float t=uTime*uS;
      float s=sin((vUv.x*3.+vUv.y*8.-t)*6.283)*.5+.5; float s2=sin((vUv.x*-2.+vUv.y*13.-t*1.7)*6.283)*.5+.5;
      float e=smoothstep(0.,.08,vUv.y)*smoothstep(1.,.9,vUv.y);
      gl_FragColor=vec4(uC*(pow(f,1.5)*(.35+s*s2*1.6))*e*uA,1.); }` });
}

// ------------------------------------------------------------ models
const ready = new Map();
export function load(name) { return model(name.includes('/') ? name : 'play/' + name).then(m => { ready.set(name, m); return m; }).catch(() => null); }
// A group that fills with the model once loaded. Falls back to a plain shape.
export function prop(name, o = {}) {
  const g = new THREE.Group();
  const fill = md => {
    if (md) { const i = instance(md, { shadow: o.shadow ?? true }); g.add(i); g.userData.md = md; }
    else { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshStandardMaterial({ color: o.color ?? 0x888888 })); g.add(m); }
    o.then?.(g);
  };
  if (ready.has(name)) fill(ready.get(name)); else load(name).then(fill);
  if (o.s) g.scale.setScalar(o.s);
  return g;
}

// ------------------------------------------------------------ the stage every activity view builds on
export class Stage {
  constructor(V, s, g, root) {
    Object.assign(this, { V, s, g, root });
    this.q = V.R.q; this.k = this.q.fx ?? 1; this.low = !this.q.detail; this.min = V.R.level === 'min';
    this.seen = s.fxn || 0; this.t = 0; this.on = {}; this.ticks = []; this.owned = []; this.items = new Map(); this.makers = {}; this.live = []; this.anims = [];
    this.space = g.set.floor === null; this.lum = this.space || V.look?.indoors ? 1 : 0.7;
    const n = Math.round(500 * Math.max(0.4, this.k));
    this.add = new Sparks(root, n, true, glowTex()); this.soft = new Sparks(root, Math.round(n / 3), false, puffTex()); this.stars = new Sparks(root, 60, true, starTex());
    this.bolts = new Bolts(root, 128);
    this.col = new THREE.Color(); this.pools = {};
    g.playComfort = { motion: V.opts.motion ?? 1, shake: V.opts.shake ?? 1 };
    this.kick = 0; this.fovKick = 0;
  }
  get motion() { return this.V.opts.motion ?? 1; }
  get flashK() { return this.V.opts.flash ?? 1; }
  own(o) { this.owned.push(o); return o; }
  put(o, parent = this.root) { parent.add(o); return o; }
  mesh(geo, mat, parent) { this.own(geo); this.own(mat); return this.put(new THREE.Mesh(geo, mat), parent); }

  // particles
  emit(p, o = {}) {
    const c = this.col.set(o.c ?? 0xffc080), i = o.i ?? 2.5, sys = o.sys === 'soft' ? this.soft : o.sys === 'star' ? this.stars : this.add, m = sys === this.soft ? 1 : i;
    sys.add({ x: p.x, y: p.y, z: p.z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, t: 0, life: o.life || 0.5, s0: o.s0 ?? 0.2, s1: o.s1 ?? 0, r: c.r * m, g: c.g * m, b: c.b * m, a: o.a ?? 1, drag: o.drag ?? 2, grav: o.grav || 0, st: o.st || 0, floor: o.floor, fadeIn: o.fadeIn });
  }
  burst(p, o = {}) {
    const n = Math.max(2, Math.round((o.n || 14) * this.k)), sp = o.speed || 5, sc = o.scale || 1;
    for (let i = 0; i < n; i++) {
      let x = rnd(), y = rnd(), z = rnd(); const l = Math.hypot(x, y, z) || 1, v = sp * sc * (0.4 + Math.random() * 0.8);
      x /= l; y /= l; z /= l;
      if (o.dir) { x = x * 0.7 + o.dir.x; y = y * 0.7 + o.dir.y; z = z * 0.7 + o.dir.z; }
      this.emit(p, { c: Array.isArray(o.c) ? o.c[i % o.c.length] : o.c, vx: x * v + (o.vx || 0), vy: y * v + (o.up || 0) * sc + (o.vy || 0), vz: z * v + (o.vz || 0), life: (o.life || 0.45) * (0.6 + Math.random() * 0.7), s0: (o.size || 0.08) * sc, s1: (o.s1 || 0) * sc, grav: (o.grav ?? 6) * sc, drag: o.drag ?? 2.5, st: o.st ?? 0.03, i: o.i, sys: o.sys, a: o.a, floor: o.floor });
    }
  }
  glow(p, c, size = 1, life = 0.15, i = 3) { this.emit(p, { c, s0: size * 0.8, s1: size, life, i: i * 0.45 * this.lum * (0.4 + 0.6 * this.flashK) }); }
  smoke(p, o = {}) { const n = Math.max(1, Math.round((o.n || 5) * this.k)), sc = o.scale || 1; for (let i = 0; i < n; i++) this.emit({ x: p.x + rnd(0.3 * sc), y: p.y + rnd(0.3 * sc), z: p.z + rnd(0.3 * sc) }, { sys: 'soft', c: o.c ?? 0x555050, vx: rnd(sc) + (o.vx || 0), vy: (o.up ?? 1) * sc + rnd(0.5), vz: rnd(sc) + (o.vz || 0), life: (o.life || 1.2) * (0.7 + Math.random() * 0.6), s0: 0.6 * sc, s1: 1.8 * sc, a: o.a ?? 0.5, drag: 1.5, fadeIn: true }); }
  light(p, c, i = 20, range = 10, life = 0.12) { if (this.flashK > 0.05) this.V.R.flashLight?.(vec(p), c, i * 0.5 * this.flashK, range, life); }
  // An expanding ring, flat on the floor or facing the camera.
  wave(p, c, r = 3, life = 0.45, flat = true, normal) {
    const d = this.pool('wave', () => decal(0xffffff, 4)); d.u.uC.value.set(c); d.position.set(p.x, p.y, p.z);
    if (flat) d.rotation.set(0, 0, 0); else if (normal) d.quaternion.setFromUnitVectors(V3(0, 1, 0), vec(normal).normalize()); else { d.lookAt(this.V.R.cam.position); d.rotateX(Math.PI / 2); }
    this.anim(life, u => { const e = 1 - (1 - u) ** 3; d.scale.setScalar(Math.max(0.01, r * (0.15 + e))); d.u.uA.value = 1 - u; }, () => this.free('wave', d));
  }
  anim(life, fn, end) { const a = { t: 0, life, fn, end }; fn(0); this.anims.push(a); return a; }
  pool(k, make) { const P = this.pools[k] ||= []; const o = P.pop() || this.put(make()); o.visible = true; return o; }
  free(k, o) { o.visible = false; this.pools[k].push(o); }
  // Per-frame immediate decals and sprites, reused between frames.
  imm(k, make) { const L = (this.imms ||= {})[k] ||= { list: [], n: 0 }; let o = L.list[L.n]; if (!o) { o = L.list[L.n] = this.put(make()); } L.n++; o.visible = true; return o; }
  floor(p, r, c, fill = 0, shape = 0, a = 1) { const d = this.imm('d' + shape, () => decal(c, shape)); d.position.set(p.x, (p.y ?? 0) + 0.05, p.z); d.scale.set(r, 1, r); d.rotation.set(0, 0, 0); d.u.uC.value.set(c); d.u.uFill.value = fill; d.u.uA.value = a; d.u.uTime.value = this.t; return d; }
  lane(a, b, w, c, fill = 0, al = 1) { const d = this.imm('d1', () => decal(c, 1)), dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 0.1; d.position.set((a.x + b.x) / 2, a.y + 0.06, (a.z + b.z) / 2); d.rotation.set(0, Math.atan2(dx, dz), 0); d.scale.set(w, 1, l / 2); d.u.uC.value.set(c); d.u.uFill.value = fill; d.u.uA.value = al; d.u.uTime.value = this.t; return d; }
  halo(p, c, size, k = 1) { const o = this.imm('halo', () => sprite(0xffffff)); o.position.set(p.x, p.y, p.z); o.scale.setScalar(size); o.material.color.set(c).multiplyScalar(k * 0.6 * this.lum); return o; }
  bodyHit(a, k = 1) { this.V.body(a)?.hit?.(k * Math.max(0.3, this.flashK)); }
  hand(a, out = V3(), side = 'R') { const b = this.V.body(a); if (b?.worldOf) { try { return b.worldOf('hand' + side, out); } catch { /* fall through */ } } const p = a.rel(side === 'R' ? 0.25 : -0.25, a.h * 0.7, 0.4); return out.set(p.x, p.y, p.z); }

  // A pillar of light over an objective.
  pillar(p, c, r = 0.6, h = 4, k = 0.6) {
    const o = this.imm('pillar', () => { const m = new THREE.Mesh(this.own(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0)), this.own(flowMat(c, 1, -0.6))); m.renderOrder = 15; return m; });
    o.position.set(p.x, p.y, p.z); o.scale.set(r, h, r); o.material.uniforms.uC.value.set(c); o.material.uniforms.uA.value = k; o.material.uniforms.uTime.value = this.t; return o;
  }

  frame(dt) {
    const s = this.s; this.t += dt;
    this.g.playComfort.motion = this.V.opts.motion ?? 1; this.g.playComfort.shake = this.V.opts.shake ?? 1;
    for (const k in this.imms || {}) this.imms[k].n = 0;
    this.bolts.begin();
    // dressed props
    if (s.dressed) {
      for (const p of s.dressed) {
        let it = this.items.get(p);
        if (p.gone) continue;
        if (!it) { const mk = this.makers[p.o.dress] || this.makers['*']; if (!mk) continue; it = mk(p) || {}; if (it.isObject3D) it = { o: it }; if (it.o) { it.o.rotation.order = 'YXZ'; this.root.add(it.o); } this.items.set(p, it); }
        if (it.o) { it.o.visible = p.visible; if (!it.manual) { it.o.position.set(p.x, p.y, p.z); it.o.rotation.set(-p.pitch, p.yaw, p.roll, 'YXZ'); } }
        it.up?.(dt, p);
      }
      for (const [p, it] of this.items) if (p.gone) { if (it.o) this.root.remove(it.o); it.end?.(); this.items.delete(p); }
    }
    for (const e of s.fxq || []) if (e.n > this.seen) { this.seen = e.n; if (s.t - e.t < 0.5) this.on[e.k]?.(e); }
    for (const f of this.ticks) f(dt);
    const A = this.anims; this.anims = [];
    const keepA = A.filter(a => { a.t += dt; const u = Math.min(1, a.t / a.life); a.fn(u); if (u >= 1) { a.end?.(); return false; } return true; });
    this.anims = keepA.concat(this.anims);
    for (const k in this.imms || {}) { const L = this.imms[k]; for (let i = L.n; i < L.list.length; i++) L.list[i].visible = false; }
    this.bolts.end(); this.add.update(dt); this.soft.update(dt); this.stars.update(dt);
    // lens punch, applied on top of the solved camera
    if (this.fovKick > 0.01) { const cam = this.V.R.cam; if (this.motion > 0 && dt >= 0) { cam.fov += this.fovKick * this.motion; cam.updateProjectionMatrix(); } this.fovKick = damp(this.fovKick, 0, 9, dt); }
  }
  dispose() {
    for (const it of this.items.values()) it.end?.();
    this.cleanup?.();
    this.add.dispose(); this.soft.dispose(); this.stars.dispose(); this.bolts.dispose();
    for (const o of this.owned) o.dispose?.();
    this.root.traverse(o => { if (o.isSprite || (o.u && o.material)) o.material.dispose(); });
  }
}

// Wrap a builder into the { view } shape.
export const staged = build => (V, s, g, root) => {
  if (!s || !s.q) return {};
  const S = new Stage(V, s, g, root);
  build(S, s, g);
  S.frame(0);
  return { update: dt => S.frame(dt), dispose: () => S.dispose() };
};
export { clamp, damp };

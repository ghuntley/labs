// Particles, glows, markers and light pools.
import * as THREE from 'three';
import { U } from './mat.js';

const OUT = `uniform float uDirect;
vec3 outc(vec3 c){ if(uDirect<=0.0) return c; c=max(c*uDirect,0.0); c=clamp((c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14),0.0,1.0); return pow(c,vec3(1.0/2.2)); }
vec3 addc(vec3 c){ return uDirect>0.0 ? pow(clamp(c*0.6,0.0,1.0),vec3(0.8))*0.75 : c; }`;

// Camera-facing quads in one dynamic buffer.
class Quads {
  constructor(max, additive) {
    this.max = max; this.n = 0; this.parts = [];
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 12); this.col = new Float32Array(max * 16); this.ext = new Float32Array(max * 12);
    const uv = new Float32Array(max * 8), idx = new Uint16Array(max * 6);
    for (let i = 0; i < max; i++) { uv.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8); idx.set([0, 1, 2, 0, 2, 3].map(k => k + i * 4), i * 6); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('acol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aext', new THREE.BufferAttribute(this.ext, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('auv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uDirect: U.uDirect, uAdd: { value: additive ? 1 : 0 } },
      vertexShader: `attribute vec4 acol; attribute vec3 aext; attribute vec2 auv; varying vec4 vC; varying vec2 vU; varying float vK;
        void main(){ vC=acol; vU=auv; vK=aext.z; vec4 mv=viewMatrix*vec4(position,1.0);
          float c=cos(aext.y), s=sin(aext.y); vec2 o=vec2(auv.x*c-auv.y*s, auv.x*s+auv.y*c);
          mv.xy+=o*aext.x; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `${OUT} uniform float uAdd; varying vec4 vC; varying vec2 vU; varying float vK;
        void main(){ float r=length(vU); float a;
          if(vK>2.5) a=step(max(abs(vU.x),abs(vU.y)),0.8);
          else if(vK>0.5&&vK<1.5) a=pow(max(1.0-r,0.0),2.2)+pow(max(1.0-r,0.0),8.0);
          else a=smoothstep(1.0,0.1,r);
          a*=vC.a; if(a<0.004) discard;
          if(uAdd>0.5) gl_FragColor=vec4(addc(vC.rgb*a),1.0); else gl_FragColor=vec4(outc(vC.rgb),a); }`,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 21 : 20;
  }
  quad(x, y, z, size, r, g, b, a, kind = 0, rot = 0) {
    if (this.n >= this.max) return;
    const i = this.n++;
    for (let k = 0; k < 4; k++) {
      const o = (i * 4 + k) * 3, c = (i * 4 + k) * 4;
      this.pos[o] = x; this.pos[o + 1] = y; this.pos[o + 2] = z;
      this.ext[o] = size; this.ext[o + 1] = rot; this.ext[o + 2] = kind;
      this.col[c] = r; this.col[c + 1] = g; this.col[c + 2] = b; this.col[c + 3] = a;
    }
  }
  flush() {
    this.geo.setDrawRange(0, this.n * 6);
    for (const k of ['position', 'acol', 'aext']) { const at = this.geo.attributes[k]; at.clearUpdateRanges(); at.addUpdateRange(0, this.n * 4 * at.itemSize); at.needsUpdate = true; }
    this.mesh.visible = this.n > 0;
    this.n = 0;
  }
}

// Flat decals on the ground: blob shadows, light pools, skid marks.
class Flats {
  constructor(max, additive) {
    this.max = max; this.n = 0;
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 12); this.col = new Float32Array(max * 16);
    const uv = new Float32Array(max * 8), idx = new Uint16Array(max * 6);
    for (let i = 0; i < max; i++) { uv.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8); idx.set([0, 2, 1, 0, 3, 2].map(k => k + i * 4), i * 6); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('acol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('auv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uDirect: U.uDirect, uAdd: { value: additive ? 1 : 0 } }, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 acol; attribute vec2 auv; varying vec4 vC; varying vec2 vU; void main(){ vC=acol; vU=auv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }`,
      fragmentShader: `${OUT} uniform float uAdd; varying vec4 vC; varying vec2 vU; void main(){ float r=length(vU);
        if(uAdd>0.5){ float a=max(1.0-r,0.0); gl_FragColor=vec4(addc(vC.rgb*a*a*vC.a),1.0);} else { float a=smoothstep(1.0,0.25,r)*vC.a; gl_FragColor=vec4(vC.rgb,a);} }`,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 3 : 2;
  }
  add(x, y, z, hw, hl, yaw, r, g, b, a) {
    if (this.n >= this.max) return;
    const i = this.n++, c = Math.cos(yaw), s = Math.sin(yaw);
    const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < 4; k++) {
      const lx = C[k][0] * hw, lz = C[k][1] * hl, o = (i * 4 + k) * 3, q = (i * 4 + k) * 4;
      this.pos[o] = x + lx * c + lz * s; this.pos[o + 1] = y; this.pos[o + 2] = z - lx * s + lz * c;
      this.col[q] = r; this.col[q + 1] = g; this.col[q + 2] = b; this.col[q + 3] = a;
    }
  }
  flush() {
    this.geo.setDrawRange(0, this.n * 6);
    for (const k of ['position', 'acol']) { const at = this.geo.attributes[k]; at.clearUpdateRanges(); at.addUpdateRange(0, this.n * 4 * at.itemSize); at.needsUpdate = true; }
    this.mesh.visible = this.n > 0; this.n = 0;
  }
}

const R = (a = 1) => (Math.random() * 2 - 1) * a;

export class FX {
  constructor(scene, density = 1) {
    this.k = density;
    this.soft = new Quads(500, false); this.glow = new Quads(700, true);
    this.shade = new Flats(160, false); this.pool = new Flats(120, true);
    scene.add(this.soft.mesh, this.glow.mesh, this.shade.mesh, this.pool.mesh);
    this.ps = []; this.marks = [];
  }
  clear() { this.ps.length = 0; this.marks.length = 0; }
  p(o) { if (this.ps.length < 600 * Math.max(0.4, this.k)) { o.t = 0; this.ps.push(o); } }
  n(c) { return Math.max(1, Math.round(c * this.k)); }

  dust(x, y, z, n = 6, vx = 0, vz = 0, size = 0.35, col = [0.62, 0.58, 0.55]) {
    for (let i = 0; i < this.n(n); i++) this.p({ x: x + R(0.2), y: y + 0.1, z: z + R(0.2), vx: vx * 0.3 + R(1.6), vy: Math.random() * 0.8 + 0.2, vz: vz * 0.3 + R(1.6), life: 0.5 + Math.random() * 0.5, s0: size * 0.5, s1: size * 1.8, c: col, a: 0.35, drag: 3, g: -0.2 });
  }
  sparks(x, y, z, vx, vz, n = 3) {
    for (let i = 0; i < this.n(n); i++) this.p({ x, y, z, vx: vx * 0.5 + R(2.5), vy: Math.random() * 3 + 0.5, vz: vz * 0.5 + R(2.5), life: 0.2 + Math.random() * 0.3, s0: 0.05, s1: 0.015, c: [6, 2.6, 0.6], a: 1, add: true, kind: 1, g: 12, drag: 0.5 });
  }
  burst(x, y, z, col, n = 14, sp = 4) {
    for (let i = 0; i < this.n(n); i++) { const a = Math.random() * 6.283, u = R(1); this.p({ x, y, z, vx: Math.cos(a) * sp * (0.5 + Math.random() * 0.5), vy: u * sp + 1.5, vz: Math.sin(a) * sp * (0.5 + Math.random() * 0.5), life: 0.3 + Math.random() * 0.3, s0: 0.09, s1: 0.01, c: col, a: 1, add: true, kind: 1, g: 5, drag: 2 }); }
    this.p({ x, y, z, vx: 0, vy: 0, vz: 0, life: 0.2, s0: 0.4, s1: 1.1, c: col, a: 0.25, add: true, kind: 1, g: 0, drag: 0 });
  }
  debris(x, y, z, vx, vz, cols, n = 12) {
    for (let i = 0; i < this.n(n); i++) this.p({ x, y, z, vx: vx * 0.6 + R(4), vy: 2 + Math.random() * 5, vz: vz * 0.6 + R(4), life: 0.7 + Math.random() * 0.6, s0: 0.07 + Math.random() * 0.06, s1: 0.06, c: cols[i % cols.length], a: 1, kind: 3, g: 14, drag: 0.6, rot: R(3), vr: R(12), floor: y - 0.75 });
  }
  confetti(x, y, z, n = 60) {
    const cols = [[1, 0.2, 0.3], [1, 0.8, 0.1], [0.2, 0.5, 1], [0.2, 0.9, 0.5], [1, 1, 1]];
    for (let i = 0; i < this.n(n); i++) this.p({ x: x + R(1), y, z: z + R(1), vx: R(6), vy: 5 + Math.random() * 7, vz: R(6), life: 1.8 + Math.random() * 1.2, s0: 0.035, s1: 0.035, c: cols[i % 5], a: 1, kind: 3, g: 6, drag: 1.8, rot: R(3), vr: R(10) });
  }
  fizz(x, y, z, vx, vz) {
    this.p({ x: x + R(0.25), y: y + Math.random() * 0.8, z: z + R(0.25), vx: vx * 0.2 + R(0.5), vy: 0.5 + Math.random(), vz: vz * 0.2 + R(0.5), life: 0.4 + Math.random() * 0.3, s0: 0.12, s1: 0.03, c: [3, 0.9, 0.5], a: 0.9, add: true, kind: 1, g: -1, drag: 1 });
  }
  spray(x, y, z) {
    const a = Math.random() * 6.283;
    this.p({ x, y, z, vx: Math.cos(a) * 1.3, vy: 3.5, vz: Math.sin(a) * 1.3, life: 0.9, s0: 0.08, s1: 0.22, c: [0.8, 0.9, 1], a: 0.4, g: 9, drag: 0 });
  }
  mark(x, y, z, yaw) { this.marks.push({ x, y: y + 0.02, z, yaw }); if (this.marks.length > 80) this.marks.shift(); }

  update(dt, cam, light = 1) {
    const ps = this.ps; let j = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]; p.t += dt; if (p.t >= p.life) continue;
      ps[j++] = p;
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.g * dt; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      if (p.vr) p.rot += p.vr * dt;
      const u = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * u, a = p.a * (p.kind === 3 ? Math.min(1, (1 - u) * 4) : 1 - u);
      if (p.add) this.glow.quad(p.x, p.y, p.z, s, p.c[0], p.c[1], p.c[2], a, p.kind || 0);
      else this.soft.quad(p.x, p.y, p.z, s, p.c[0] * light, p.c[1] * light, p.c[2] * light, a, p.kind || 0, p.rot || 0);
    }
    ps.length = j;
    for (const m of this.marks) if (Math.abs(m.x - cam.x) < 50 && Math.abs(m.z - cam.z) < 50) this.shade.add(m.x, m.y, m.z, 0.18, 0.5, m.yaw, 0.02, 0.02, 0.02, 0.22);
  }
  flush() { this.soft.flush(); this.glow.flush(); this.shade.flush(); this.pool.flush(); }
}

// Glowing objective column.
export function makeBeacon(color = '#ffc21a') {
  const g = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true); g.translate(0, 0.5, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uDirect: U.uDirect, uTime: U.uTime, uCol: { value: new THREE.Color(color) }, uA: { value: 1 } },
    vertexShader: `varying vec2 vU; varying float vF; void main(){ vU=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `${OUT} uniform vec3 uCol; uniform float uTime,uA; varying vec2 vU; varying float vF;
      void main(){ float y=vU.y; float a=pow(1.0-y,2.0)*0.55+smoothstep(0.06,0.0,y)*0.9;
        a+=0.25*smoothstep(0.92,1.0,sin(y*18.0-uTime*4.0)*0.5+0.5)*(1.0-y);
        a*=0.35+0.65*(1.0-vF*0.7); gl_FragColor=vec4(addc(uCol*a*uA*1.3),1.0);} `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(g, mat); m.renderOrder = 15; m.frustumCulled = false;
  return m;
}
// Upright ring for sprint gates.
export function makeGate(color = '#39d0ff') {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uDirect: U.uDirect, uTime: U.uTime, uCol: { value: new THREE.Color(color) }, uA: { value: 1 } },
    vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
    fragmentShader: `${OUT} uniform vec3 uCol; uniform float uTime,uA; varying vec2 vU; void main(){ float d=step(0.5,fract(vU.x*16.0-uTime*0.8)); gl_FragColor=vec4(addc(uCol*(1.2+d*1.6)*uA),1.0);} `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const m = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.22, 8, 48), mat); m.renderOrder = 15;
  return m;
}
// Searchlight cone hanging down from the origin.
export function makeBeam() {
  const g = new THREE.CylinderGeometry(0.4, 6, 1, 24, 1, true); g.translate(0, -0.5, 0);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uDirect: U.uDirect, uA: { value: 0.3 } },
    vertexShader: `varying vec2 vU; varying float vF; void main(){ vU=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `${OUT} uniform float uA; varying vec2 vU; varying float vF; void main(){ gl_FragColor=vec4(addc(vec3(1.0,0.95,0.8)*vF*vF*uA*(0.3+0.7*vU.y)),1.0);} `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  m.renderOrder = 16; m.frustumCulled = false; return m;
}

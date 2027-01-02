// Particles, beams, decals and weather.
import * as THREE from './three.js';
import { G, FOG, NOISE, std } from './shade.js';
import { tex } from './assets.js';
import { clamp } from '../../core/util.js';

const R = () => Math.random(), rr = (a, b) => a + (b - a) * R();

// Weapon colours (linear, HDR scaled later)
export const BOLT = {
  power: [0.25, 0.85, 1.6], tri: [0.3, 0.9, 1.5], epower: [1.6, 0.35, 0.9], etri: [1.6, 0.45, 0.25], rail: [1.5, 0.9, 0.35],
  coil: [1.3, 0.5, 1.6], laser: [1.8, 0.18, 0.12], tracer: [1.6, 0.8, 0.3], shell: [1.6, 0.8, 0.35],
};

function quadGeo(max, attrs) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = {};
  for (const [n, s] of Object.entries(attrs)) { A[n] = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); A[n].setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, A[n]); }
  g.instanceCount = 0;
  return { g, A };
}
const flush = (g, A, n) => { g.instanceCount = n; for (const a of Object.values(A)) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } };

const BILL_V = `attribute vec3 iP; attribute vec4 iC; attribute vec4 iS; attribute vec3 iV; attribute vec2 iX;
varying vec2 vQ; varying vec4 vC; varying vec2 vX; varying vec3 vW; varying vec2 vR;
void main(){
  vQ=position.xy; vC=iC; vX=iX; vW=iP;
  vec4 mv=viewMatrix*vec4(iP,1.);
  float c=cos(iS.y), s=sin(iS.y); vR=vec2(c,s);
  if(iS.z>0.){ vec3 vv=(viewMatrix*vec4(iV,0.)).xyz; vec2 d=vv.xy; float l=length(d); d=l>1e-4?d/l:vec2(0.,1.);
    mv.xy+=d*position.y*iS.x*(1.+iS.z*min(l,80.)*.02)+vec2(-d.y,d.x)*position.x*iS.x; }
  else mv.xy+=mat2(c,s,-s,c)*position.xy*iS.x;
  gl_Position=projectionMatrix*mv;
  // fade sprites that crowd the lens
  vC.a*=smoothstep(iS.x*.3+1.,iS.x*1.2+6.,-mv.z);
}`;

class Parts {
  constructor(max, mat, order) {
    this.max = max; this.n = 0;
    ({ g: this.g, A: this.A } = quadGeo(max, { iP: 3, iC: 4, iS: 4, iV: 3, iX: 2 }));
    this.mesh = new THREE.Mesh(this.g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
    this.L = []; this.free = [];
  }
  add(x, y, z, o) {
    if (this.L.length >= this.max) return null;
    const p = this.free.pop() || {};
    p.x = x; p.y = y; p.z = z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
    p.t = 0; p.life = o.life || 1; p.s0 = o.s0 ?? 1; p.s1 = o.s1 ?? p.s0; p.rot = o.rot ?? R() * 6.28; p.spin = o.spin || 0;
    p.r = o.r ?? 1; p.g = o.g ?? 1; p.b = o.b ?? 1; p.a = o.a ?? 1; p.drag = o.drag || 0; p.grav = o.grav || 0;
    p.stretch = o.stretch || 0; p.cell = o.cell ?? ((R() * 16) | 0); p.heat = o.heat || 0; p.fin = o.fin ?? 0.1; p.floor = o.floor ?? -1e9; p.wind = o.wind || 0; p.cool = o.cool || 0;
    this.L.push(p); return p;
  }
  update(dt, cam) {
    const L = this.L; let w = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.t += dt;
      if (p.t >= p.life) { this.free.push(p); continue; }
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy = p.vy * d - p.grav * dt; p.vz *= d;
      p.x += (p.vx + p.wind * 3) * dt; p.y += p.vy * dt; p.z += (p.vz + p.wind) * dt;
      if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      p.rot += p.spin * dt;
      p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2;
      L[w++] = p;
    }
    L.length = w;
    if (this.sort) L.sort((a, b) => b.d - a.d);
    const { iP, iC, iS, iV, iX } = this.A;
    for (let i = 0; i < w; i++) {
      const p = L[i], k = p.t / p.life, e = 1 - (1 - k) * (1 - k);
      iP.array[i * 3] = p.x; iP.array[i * 3 + 1] = p.y; iP.array[i * 3 + 2] = p.z;
      iC.array[i * 4] = p.r; iC.array[i * 4 + 1] = p.g; iC.array[i * 4 + 2] = p.b;
      iC.array[i * 4 + 3] = p.a * Math.min(1, k / p.fin) * (this.sort ? (1 - k) * (1 - k * 0.3) : 1 - k * k);
      iS.array[i * 4] = p.s0 + (p.s1 - p.s0) * e; iS.array[i * 4 + 1] = p.rot; iS.array[i * 4 + 2] = p.stretch; iS.array[i * 4 + 3] = k;
      iV.array[i * 3] = p.vx; iV.array[i * 3 + 1] = p.vy; iV.array[i * 3 + 2] = p.vz;
      iX.array[i * 2] = p.cell; iX.array[i * 2 + 1] = p.heat < 0 ? -1 : p.heat * Math.max(0, 1 - k * (p.cool || 2.2));
    }
    flush(this.g, this.A, w);
  }
}

// Camera-facing ribbons between two points.
class Ribbons {
  constructor(max) {
    this.max = max; this.n = 0;
    ({ g: this.g, A: this.A } = quadGeo(max, { iA: 3, iB: 3, iC: 4, iS: 2 }));
    const m = new THREE.ShaderMaterial({
      uniforms: { ...G }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 iA,iB; attribute vec4 iC; attribute vec2 iS; varying vec2 vQ; varying vec4 vC; varying vec3 vW; varying float vK; varying float vLen;
        void main(){ float t=position.y*.5+.5; vec3 p=mix(iA,iB,t); vec3 d=iB-iA; vLen=length(d); vec3 toC=cameraPosition-p; float dist=length(toC);
          vec3 side=normalize(cross(d,toC)+1e-5); float w=max(min(iS.x,dist*.035),dist*.0022);
          vQ=vec2(position.x,t); vC=iC; vK=iS.y; vW=p+side*position.x*w; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
      fragmentShader: FOG + NOISE + `uniform float uTime; varying vec2 vQ; varying vec4 vC; varying vec3 vW; varying float vK; varying float vLen;
        void main(){ float x=abs(vQ.x); float core=exp(-x*x*28.); float halo=exp(-x*x*4.)*(1.-x);
          float a=vC.a; vec3 c=vC.rgb*(halo*.8+core*1.5)+vec3(core)*1.2*min(1.,vC.r+vC.g);
          if(vK>.5&&vK<1.5){ float n=sin(vQ.y*vLen*.35-uTime*60.)*.5+.5; c*=.75+.5*n; c+=vC.rgb*halo*sin(vQ.y*vLen*1.3+uTime*40.)*.3; }
          if(vK>1.5&&vK<2.5){ a*=vQ.y*vQ.y; }
          if(vK>2.5){ c=vC.rgb*(core*.8+halo*.25); a*=.55+.45*step(.5,fract(vQ.y*vLen*.08-uTime*4.)); }
          a*=smoothstep(0.,.01,vQ.y)*smoothstep(1.,.99,vQ.y);
          gl_FragColor=vec4(c*a*(1.-fogAmt(vW)*.6),1.); }`,
    });
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  add(ax, ay, az, bx, by, bz, w, r, g, b, a, k = 0) {
    const i = this.n; if (i >= this.max) return; this.n++;
    const { iA, iB, iC, iS } = this.A;
    iA.array.set([ax, ay, az], i * 3); iB.array.set([bx, by, bz], i * 3); iC.array.set([r, g, b, a], i * 4); iS.array[i * 2] = w; iS.array[i * 2 + 1] = k;
  }
  flush() { flush(this.g, this.A, this.n); this.n = 0; }
}

// Ground rings and markers that hug the terrain.
class Rings {
  constructor(max, W) {
    this.W = W; this.max = max; this.n = 0; this.seg = 48;
    const g = this.g = new THREE.BufferGeometry(), nv = max * (this.seg + 1) * 2;
    this.P = new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.C = new THREE.BufferAttribute(new Float32Array(nv * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const uv = new Float32Array(nv * 2), idx = [];
    for (let i = 0; i < max; i++) for (let s = 0; s <= this.seg; s++) {
      const v = (i * (this.seg + 1) + s) * 2; uv.set([s / this.seg, 0, s / this.seg, 1], v * 2);
      if (s < this.seg) idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
    g.setAttribute('position', this.P); g.setAttribute('col', this.C); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...G },
      vertexShader: 'attribute vec4 col; varying vec4 vC; varying vec2 vU; void main(){ vC=col; vU=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec4 vC; varying vec2 vU; void main(){ float y=vU.y; float a=vC.a<0.? (1.-abs(y*2.-1.)) : y*y*y*y*.45+.8*smoothstep(.9,.95,y)*(1.-smoothstep(.97,1.,y)); gl_FragColor=vec4(vC.rgb*a*abs(vC.a),1.); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
  }
  // soft: symmetric band; otherwise a filled disc brightening to the rim
  add(x, z, r0, r1, c, a, soft = false, arc = 1) {
    if (this.n >= this.max) return; const base = this.n++ * (this.seg + 1) * 2, P = this.P.array, C = this.C.array;
    for (let s = 0; s <= this.seg; s++) {
      const an = s / this.seg * Math.PI * 2 * arc - Math.PI / 2, cx = Math.cos(an), cz = Math.sin(an);
      for (let k = 0; k < 2; k++) {
        const r = k ? r1 : r0, px = x + cx * r, pz = z + cz * r, v = base + s * 2 + k;
        P[v * 3] = px; P[v * 3 + 1] = this.W.surf(px, pz) + 0.5; P[v * 3 + 2] = pz;
        C[v * 4] = c[0]; C[v * 4 + 1] = c[1]; C[v * 4 + 2] = c[2]; C[v * 4 + 3] = soft ? -a : a;
      }
    }
  }
  flush() { this.g.setDrawRange(0, this.n * this.seg * 6); if (this.n) { this.P.needsUpdate = this.C.needsUpdate = true; } this.mesh.visible = this.n > 0; this.n = 0; }
}

export class FX {
  static async load() { return Promise.all([tex('tex/puffs.webp', { srgb: false, data: true, repeat: false }), tex('tex/scorch.webp', { srgb: false, repeat: false })]); }
  constructor(R3, W, [puffs, scorch], dust) {
    this.R = R3; this.W = W; this.k = R3.q.fx; this.group = new THREE.Group(); R3.scene.add(this.group);
    const dc = new THREE.Color(dust); this.dust = [dc.r * 1.6, dc.g * 1.6, dc.b * 1.6];
    const smokeM = new THREE.ShaderMaterial({
      uniforms: { ...G, tP: { value: puffs } }, transparent: true, depthWrite: false, vertexShader: BILL_V,
      fragmentShader: FOG + `uniform sampler2D tP, tNoise; uniform float uTime; uniform vec3 uSunCol,uAmb; varying vec2 vQ; varying vec4 vC; varying vec2 vX; varying vec3 vW; varying vec2 vR;
        void main(){ float c=floor(vX.x+.5); vec2 uv=vQ*.5+.5; uv.y=1.-uv.y; vec2 cell=vec2(mod(c,4.),floor(c/4.));
          vec4 t=texture2D(tP,(cell+uv)/4.); float a=t.a*vC.a; if(a<.004) discard;
          if(vX.y<0.){ // spray and mist: thin, torn and evenly lit
            float w=texture2D(tNoise,uv*.8+c*.37).r; a*=smoothstep(.1,.9,w*.8+t.b*.5)*smoothstep(1.,.2,length(vQ));
            gl_FragColor=vec4(applyFog(vC.rgb*(uAmb*1.1+uSunCol*.22),vW),a); return; }
          vec2 n2=mat2(vR.x,vR.y,-vR.y,vR.x)*(t.rg*2.-1.); vec3 n=normalize(vec3(n2*1.3,.7));
          vec3 L=normalize((viewMatrix*vec4(uSunDir,0.)).xyz);
          float d=clamp(dot(n,L)*.6+.4,0.,1.);
          vec3 col=vC.rgb*(uAmb*(.8+.3*n.y)+uSunCol*d*.32);
          float h=vX.y; if(h>0.){ // fire eats through the billow along turbulent veins
            float tb=texture2D(tNoise,uv*.9+vec2(c*.173,c*.311-uTime*.25)).r*.6+texture2D(tNoise,uv*2.1+c*.71+uTime*.1).g*.4;
            float f=clamp((h*1.1-.15)*(t.b*1.1+.25)+(tb-.5)*1.5*min(1.,h*1.5)-.25,0.,1.2);
            vec3 fire=mix(vec3(.9,.12,.01),vec3(1.6,.55,.08),smoothstep(.1,.6,f)); fire=mix(fire,vec3(2.4,1.5,.6),smoothstep(.75,1.2,f));
            col=col*(1.-min(f*2.,1.))+fire*smoothstep(0.,.5,f)*1.5; a=max(a,t.a*min(1.,h*2.)*.9); }
          gl_FragColor=vec4(applyFog(col,vW),a); }`,
    });
    const glowM = new THREE.ShaderMaterial({
      uniforms: { ...G }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: BILL_V,
      fragmentShader: FOG + `varying vec2 vQ; varying vec4 vC; varying vec2 vX; varying vec3 vW;
        void main(){ float r=length(vQ); if(r>1.) discard; float a=exp(-r*r*5.)*(1.-r); vec3 c=vC.rgb*a+vec3(1.)*exp(-r*r*30.)*vX.y; gl_FragColor=vec4(c*vC.a*(1.-fogAmt(vW)*.6),1.); }`,
    });
    this.smoke = new Parts(Math.round(1400 * this.k), smokeM, 5); this.smoke.sort = true;
    this.glow = new Parts(Math.round(1200 * this.k), glowM, 7);
    this.rib = new Ribbons(400); this.rings = new Rings(24, W);
    this.group.add(this.smoke.mesh, this.glow.mesh, this.rib.mesh, this.rings.mesh);
    this.beams = []; this.waves = []; this.timers = []; this.emitters = [];
    // scorch decals
    this.decals = []; this.di = 0;
    this.dm = std({ alphaMap: scorch, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }, {
      key: 'scorch', bounce: 0.3,
      fcolor: `vec3 sc=texture2D(alphaMap,vAlphaMapUv).rgb; vec2 e=vec2(2./256.,0.); vec2 sg=vec2(texture2D(alphaMap,vAlphaMapUv+e.xy).b-sc.b,texture2D(alphaMap,vAlphaMapUv+e.yx).b-sc.b);`,
      frough: 'roughnessFactor=.95-sc.g*.3-uWet*.3;',
      fnormal: 'normal=normalize(normal+mat3(viewMatrix)*vec3(-sg.x*8.,0.,sg.y*8.));',
    });
    // alphaMap reads green; take coverage from red and tone from green instead
    const hook = this.dm.onBeforeCompile;
    this.dm.onBeforeCompile = (sh, r) => { hook(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <alphamap_fragment>', 'diffuseColor=vec4(vec3(.05,.042,.036)*(.3+sc.g*1.6),sc.r*.85);'); };
    // debris chunks
    const dg = new THREE.DodecahedronGeometry(0.5, 0); dg.scale(1.3, 0.5, 1);
    this.chunks = new THREE.InstancedMesh(dg, std({ color: 0x2a2622, roughness: 0.8, metalness: 0.4 }, { key: 'chunk' }), 160);
    this.chunks.frustumCulled = false; this.chunks.count = 0; this.group.add(this.chunks); this.cl = [];
    this.m4 = new THREE.Matrix4(); this.q4 = new THREE.Quaternion(); this.e3 = new THREE.Euler(); this.v3 = new THREE.Vector3(); this.s3 = new THREE.Vector3();
    this.flashK = 1;
    this.weather(R3.look);
  }
  cnt(n) { const v = n * this.k; return Math.floor(v) + (R() < v % 1 ? 1 : 0); }
  later(t, f) { this.timers.push({ t, f }); }
  light(x, y, z, c, p, r, l) { if (this.flashK > 0) this.R.flash(x, y, z, c, p * this.flashK, r, l); }

  // ---------- primitives
  puff(x, y, z, o) { return this.smoke.add(x, y, z, o); }
  spark(x, y, z, o) { return this.glow.add(x, y, z, o); }
  flare(x, y, z, c, s, life = 0.15, k = 4) { const m = Math.min(k, 4) * 0.6 / (1 + s / 12); this.glow.add(x, y, z, { s0: s * 0.7, s1: s, life, r: c[0] * m, g: c[1] * m, b: c[2] * m, heat: 1.5, fin: 0.01 }); }
  sparks(x, y, z, n, c, sp = 25, life = 0.6, up = 0.4) {
    for (let i = this.cnt(n); i > 0; i--) {
      const a = R() * 6.28, e = rr(-0.2, 1) + up, v = sp * rr(0.3, 1.2);
      this.glow.add(x, y, z, { vx: Math.cos(a) * v, vy: e * v, vz: Math.sin(a) * v, s0: rr(0.08, 0.16), s1: 0.05, life: life * rr(0.5, 1.3), r: c[0] * 5, g: c[1] * 5, b: c[2] * 5, grav: 18, drag: 1.2, stretch: 6, fin: 0.01 });
    }
  }
  dustPuff(x, y, z, s, o = {}) {
    const d = o.c || this.dust, v = rr(0.8, 1.2);
    return this.smoke.add(x, y, z, { vx: o.vx || 0, vy: o.vy ?? 1, vz: o.vz || 0, s0: s * 0.5, s1: s * 1.6, life: o.life || 2.2, r: d[0] * v, g: d[1] * v, b: d[2] * v, a: o.a ?? 0.35, drag: 1.5, spin: rr(-0.4, 0.4), fin: 0.15, wind: 0.5 });
  }
  smokePuff(x, y, z, s, dark = 0.08, o = {}) {
    return this.smoke.add(x, y, z, { vx: o.vx ?? rr(-1, 1), vy: o.vy ?? rr(3, 6), vz: o.vz ?? rr(-1, 1), s0: s * 0.5, s1: s * (o.grow || 2.6), life: o.life || 5, r: dark, g: dark * 0.95, b: dark * 0.92, a: o.a ?? 0.6, drag: 0.3, spin: rr(-0.3, 0.3), fin: 0.12, wind: 1, heat: o.heat || 0 });
  }
  spray(x, y, z, s, vx, vy, vz, o = {}) {
    const c = this.W.B.water ? [0.5, 0.5, 0.44] : [0.7, 0.75, 0.8];
    this.smoke.add(x, y, z, { vx, vy, vz, s0: s * 0.5, s1: s * 1.8, life: o.life || rr(0.7, 1.3), r: c[0], g: c[1], b: c[2], a: o.a ?? 0.22, drag: 1.6, grav: o.grav ?? 5, heat: -1, cell: 12 + ((R() * 4) | 0), fin: 0.2, spin: rr(-0.5, 0.5) });
  }
  fire(x, y, z, s) {
    this.smoke.add(x + rr(-s, s) * 0.4, y, z + rr(-s, s) * 0.4, { vy: rr(2, 5) * s * 0.5, vx: rr(-0.5, 0.5), vz: rr(-0.5, 0.5), s0: s, s1: s * 0.5, life: rr(0.5, 0.9), r: 0.05, g: 0.04, b: 0.03, a: 0.5, heat: 1.5, cool: 1.3, fin: 0.1, spin: 1 });
  }

  // ---------- weapons
  beam(a, b, kind, heavy) {
    const c = BOLT[kind] || BOLT.power;
    if (heavy || !['tri', 'etri', 'tracer'].includes(kind)) {
      const w = kind === 'coil' ? 1.4 : heavy ? 1.3 : 0.8;
      this.beams.push({ a: { ...a }, b: { ...b }, c, w, t: 0, life: heavy ? 0.55 : 0.35, k: 1 });
      const nearK = clamp(Math.hypot(a.x - this.R.cam.position.x, a.z - this.R.cam.position.z) / 80, 0.3, 1);
      this.flare(a.x, a.y, a.z, c, (heavy ? 5 : 3.5) * nearK, 0.16, 3);
      this.light(a.x, a.y + 1, a.z, new THREE.Color(c[0] * 0.6, c[1] * 0.6, c[2] * 0.6), (heavy ? 500 : 300) * nearK, 60, 0.3);
      // ionised trail
      const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = this.cnt(Math.min(26, L / 8));
      for (let i = 0; i < n; i++) { const t = (i + R()) / n; this.smoke.add(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, { s0: 0.6, s1: 2.6, life: rr(0.8, 1.6), r: 0.6, g: 0.65, b: 0.7, a: 0.16, vy: 0.6, vx: rr(-0.6, 0.6), vz: rr(-0.6, 0.6), spin: 0.5 }); }
      for (let i = this.cnt(4); i > 0; i--) this.smoke.add(a.x, a.y, a.z, { vx: rr(-4, 4), vy: rr(0, 3), vz: rr(-4, 4), s0: 0.6, s1: 2.5, life: 1.0, r: 0.6, g: 0.65, b: 0.7, a: 0.14, drag: 2 });
    } else {
      this.beams.push({ a: { ...a }, b: { ...b }, c, w: kind === 'tracer' ? 0.14 : 0.28, t: 0, life: 0, k: 2, bolt: true, len: Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) });
      this.flare(a.x, a.y, a.z, c, 1.5, 0.06, 4);
    }
  }
  impact(p, kind, heavy, what) {
    const c = BOLT[kind] || BOLT.power;
    if (!heavy && ['tri', 'etri', 'tracer'].includes(kind)) {
      this.flare(p.x, p.y, p.z, c, 2, 0.1, 4); this.sparks(p.x, p.y, p.z, 4, c, 16, 0.35);
      if (what === 'ground' && R() < 0.5) this.dustPuff(p.x, p.y + 0.5, p.z, 1.6, { vy: 3, life: 1.2 });
      return;
    }
    const s = heavy ? 1 : 0.6;
    this.flare(p.x, p.y, p.z, c, 14 * s, 0.4, 6);
    this.light(p.x, p.y + 3, p.z, new THREE.Color(c[0] * 0.6, c[1] * 0.6, c[2] * 0.6), 1500 * s, 90, 0.5);
    this.sparks(p.x, p.y, p.z, 30 * s, [1.4, 0.8, 0.4], 40 * s, 0.9);
    this.sparks(p.x, p.y, p.z, 12 * s, c, 30, 0.5);
    if (what === 'unit') { this.explode(p.x, p.y, p.z, 0.6 * s, { quiet: true }); return; }
    const g = this.W.surf(p.x, p.z);
    if (this.W.depth(p.x, p.z) > 0.2 && p.y - g < 3) { this.splashW(p.x, g, p.z, 1.4 * s, true); return; }
    for (let i = this.cnt(8 * s); i > 0; i--) this.smoke.add(p.x, p.y + 1, p.z, { vx: rr(-8, 8), vy: rr(2, 12), vz: rr(-8, 8), s0: 2.5 * s, s1: 8 * s, life: rr(1.5, 3), r: 0.12, g: 0.1, b: 0.09, a: 0.7, drag: 2, heat: 1.3, cool: 3, spin: 0.6, grav: -1 });
    if (p.y - g < 4) { this.scorch(p.x, p.z, 7 * s); this.wave(p.x, p.z, 22 * s, c, 0.5, 0.5); for (let i = this.cnt(8); i > 0; i--) { const a = R() * 6.28; this.dustPuff(p.x, g + 1, p.z, 4 * s, { vx: Math.cos(a) * 16, vz: Math.sin(a) * 16, life: 2.5 }); } }
  }
  muzzleSmoke(p) {
    this.flare(p.x, p.y, p.z, BOLT.shell, 5, 0.1, 5); this.light(p.x, p.y, p.z, 0xffa050, 300, 40, 0.12);
    for (let i = this.cnt(5); i > 0; i--) this.smokePuff(p.x, p.y, p.z, 2.2, 0.4, { vx: rr(-4, 4), vy: rr(0, 3), vz: rr(-4, 4), life: 1.8, a: 0.4, heat: 0.8 });
  }
  splashW(x, y, z, s, steam) {
    for (let i = this.cnt(16 * s); i > 0; i--) this.spray(x + rr(-2, 2), y, z + rr(-2, 2), 3.5 * s, rr(-5, 5) * s, rr(8, 26) * s, rr(-5, 5) * s, { life: rr(1.2, 2.2), a: 0.4, grav: steam ? 4 : 14 });
    this.wave(x, z, 16 * s, [0.3, 0.35, 0.4], 1, 0.5);
  }
  explode(x, y, z, s = 1, o = {}) {
    const g = this.W.surf(x, z), low = y - g < 6;
    if (low && this.W.depth(x, z) > 0.5 && !o.quiet) { this.splashW(x, g, z, s * 1.3); }
    if (!o.quiet) { this.flare(x, y + 3 * s, z, [1.5, 0.6, 0.2], 10 * s, 0.18, 3); this.light(x, y + 5, z, 0xff8a40, 900 * s, 50 + 30 * s, 0.6); }
    for (let i = this.cnt(12 * Math.min(s, 2)); i > 0; i--) {
      const a = R() * 6.28, v = rr(4, 14) * s;
      this.smoke.add(x + rr(-1, 1) * s, y + rr(0, 2) * s, z + rr(-1, 1) * s, { vx: Math.cos(a) * v, vy: rr(2, 16) * s, vz: Math.sin(a) * v, s0: 3.5 * s, s1: rr(8, 13) * s, life: rr(1.8, 3.6), r: 0.07, g: 0.065, b: 0.06, a: 0.85, drag: 2.4, grav: -2.5, heat: rr(0.9, 1.6), cool: rr(2.5, 5), spin: rr(-1, 1), fin: 0.03 });
    }
    if (o.quiet) return;
    this.sparks(x, y + 1, z, 22 * s, [1.5, 0.6, 0.2], 35 * Math.sqrt(s), 1.1);
    if (low) {
      this.scorch(x, z, 8 * s);
      if (s > 0.7) this.wave(x, z, 22 * s, [0.25, 0.17, 0.12], 0.5);
      for (let i = this.cnt(10 * s); i > 0; i--) { const a = R() * 6.28, v = rr(10, 22) * s; this.dustPuff(x, g + 1.5, z, 5 * s, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, life: 3, a: 0.4 }); }
      if (o.dirt) for (let i = this.cnt(10); i > 0; i--) this.smoke.add(x, g, z, { vx: rr(-7, 7), vy: rr(18, 40) * Math.sqrt(s), vz: rr(-7, 7), s0: 1.5, s1: 5 * s, life: rr(1.5, 2.6), r: this.dust[0] * 0.5, g: this.dust[1] * 0.5, b: this.dust[2] * 0.5, a: 0.8, grav: 16, drag: 1 });
      this.debris(x, y + 1, z, 8 * s, 22 * Math.sqrt(s));
    }
  }
  debris(x, y, z, n, sp, size = 1) {
    for (let i = this.cnt(n); i > 0; i--) {
      if (this.cl.length >= 160) this.cl.shift();
      const a = R() * 6.28, v = sp * rr(0.3, 1);
      this.cl.push({ x, y, z, vx: Math.cos(a) * v * 0.6, vy: v * rr(0.6, 1.3), vz: Math.sin(a) * v * 0.6, r: R() * 6, s: rr(0.3, 1.1) * size, t: 0, trail: R() < 0.4 });
    }
  }
  wave(x, z, r, c, life = 0.6, a = 1) { this.waves.push({ x, z, r, c, life, t: 0, a }); }
  scorch(x, z, s) {
    if (this.W.depth(x, z) > 0 || this.W.onBridge(x, z)) return;
    let m = this.decals[this.di];
    if (!m) { const g = new THREE.PlaneGeometry(1, 1, 5, 5); g.rotateX(-Math.PI / 2); m = this.decals[this.di] = new THREE.Mesh(g, this.dm); m.renderOrder = 2; m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); }
    this.di = (this.di + 1) % 36;
    const P = m.geometry.attributes.position, a = R() * 6.28, c = Math.cos(a), sn = Math.sin(a);
    for (let j = 0; j <= 5; j++) for (let i = 0; i <= 5; i++) { const u = (i / 5 - 0.5) * s * 2, v = (j / 5 - 0.5) * s * 2, px = x + u * c - v * sn, pz = z + u * sn + v * c; P.setXYZ(j * 6 + i, px, this.W.hRaw(px, pz) + 0.15, pz); }
    P.needsUpdate = true;
  }
  burn(x, y, z, s, life = 20, o = {}) { const e = { x, y, z, s, life, acc: 0, acc2: 0, ...o }; this.emitters.push(e); return e; }

  // ---------- weather
  weather(L) {
    const kind = L.rain ? 'rain' : this.W.biome === 'frost' ? 'snow' : L.embers ? 'ember' : L.dust ? 'dust' : null;
    if (!kind) return;
    const n = Math.round((kind === 'rain' ? 2600 * L.rain : kind === 'snow' ? 1800 : kind === 'ember' ? 260 : 500) * this.k);
    const { g, A } = quadGeo(n, { iP: 3 });
    for (let i = 0; i < n * 3; i++) A.iP.array[i] = R();
    g.instanceCount = n;
    const P = { rain: ['vec3(6.,-38.,3.)', 'vec2(.018,.55)', 'vec4(uAmb*1.3+uSunCol*.15,.16)', 0], snow: ['vec3(2.5,-3.,1.)', 'vec2(.06)', 'vec4(uAmb*1.5+uSunCol*.4,.8)', 1], ember: ['vec3(3.,2.5,1.)', 'vec2(.035)', 'vec4(4.,1.2,.2,1.)', 1], dust: ['vec3(22.,.5,6.)', 'vec2(.5,.04)', 'vec4((uAmb+uSunCol*.3)*vec3(1.,.8,.6),.18)', 0] }[kind];
    const m = new THREE.ShaderMaterial({ uniforms: { ...G }, transparent: true, depthWrite: false, blending: kind === 'ember' ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 iP; uniform float uTime; varying vec2 vQ; varying float vA;
        void main(){ vec3 B=vec3(70.,40.,70.); vec3 vel=${P[0]}; vec3 p=iP*B+vel*uTime*(.8+iP.x*.4);
          ${P[3] ? 'p.x+=sin(uTime+iP.y*40.)*1.2; p.z+=cos(uTime*.8+iP.z*40.)*1.2;' : ''}
          p=mod(p-cameraPosition,B)-B*.5; vec3 w=cameraPosition+p; vec4 mv=viewMatrix*vec4(w,1.);
          vec2 sz=${P[1]};
          ${P[3] ? 'mv.xy+=position.xy*sz;' : kind === 'rain' ? 'vec3 d=normalize((viewMatrix*vec4(vel,0.)).xyz); mv.xyz+=d*position.y*sz.y; mv.x+=position.x*sz.x;' : 'mv.xy+=position.xy*sz;'}
          vQ=position.xy; vA=smoothstep(35.,20.,length(p.xz))*smoothstep(3.,10.,-mv.z)${kind === 'ember' ? '*(.5+.5*sin(uTime*9.+iP.x*90.))' : ''}; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform vec3 uAmb,uSunCol; varying vec2 vQ; varying float vA; void main(){ vec4 c=${P[2]}; float a=${P[3] ? 'smoothstep(1.,.2,length(vQ))' : '1.-abs(vQ.x)'}; gl_FragColor=${kind === 'ember' ? 'vec4(c.rgb*a*vA,1.)' : 'vec4(c.rgb,c.a*a*vA)'}; }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 8; this.group.add(mesh);
    this.bolt = L.lightning ? 4 : 0;
  }

  update(dt) {
    const cam = this.R.cam.position;
    if (this.timers.length) { const due = []; this.timers = this.timers.filter(t => ((t.t -= dt) <= 0 ? (due.push(t), false) : true)); for (const t of due) t.f(); }
    // burning emitters
    this.emitters = this.emitters.filter(e => (e.life -= dt) > 0);
    for (const e of this.emitters) {
      const d = Math.hypot(e.x - cam.x, e.z - cam.z); if (d > (e.big ? 1400 : 500)) continue;
      const fade = Math.min(1, e.life / 5), lod = d > 250 ? 0.5 : 1;
      e.acc += dt * (e.big ? 1.6 : 5) * this.k * lod * fade; e.acc2 += dt * 12 * this.k * lod * fade;
      while (e.acc > 1) { e.acc--; if (e.big) this.smokePuff(e.x + rr(-5, 5), e.y, e.z + rr(-5, 5), 16 * e.s, 0.06, { vy: rr(9, 14), life: 16, grow: 4, a: 0.55, heat: 0.5 }); else this.smokePuff(e.x, e.y + e.s, e.z, 2.4 * e.s, 0.06, { life: 6, grow: 3.5, a: 0.6, vy: rr(4, 7) }); }
      while (e.acc2 > 1) { e.acc2--; if (!e.far && !e.noFire && d < 400) this.fire(e.x, e.y, e.z, (e.big ? 6 : 1.8) * e.s); }
    }
    if (this.bolt) {
      this.bolt -= dt;
      if (this.bolt <= 0) { this.bolt = rr(6, 14); this.strike = 1; this.onThunder?.(); }
    }
    if (this.strike > 0 || this.R.skyU.uFlash.value) {
      this.strike = Math.max(0, (this.strike || 0) - dt * 2.5);
      const f = this.strike * (0.5 + 0.5 * Math.sin(this.strike * 30)) * this.flashK;
      this.R.skyU.uFlash.value = f * 0.8; this.R.sun.intensity = this.R.sunBase + f * 3;
    }
    this.smoke.update(dt, cam); this.glow.update(dt, cam);

    // beams
    this.beams = this.beams.filter(b => {
      b.t += dt; const { a, b: e, c } = b;
      if (b.bolt) {
        const sp = 900, head = b.t * sp + 12, tail = Math.max(0, head - 28);
        if (tail > b.len) return false;
        const h = Math.min(1, head / b.len), t = tail / b.len;
        this.rib.add(a.x + (e.x - a.x) * t, a.y + (e.y - a.y) * t, a.z + (e.z - a.z) * t, a.x + (e.x - a.x) * h, a.y + (e.y - a.y) * h, a.z + (e.z - a.z) * h, b.w, c[0] * 3, c[1] * 3, c[2] * 3, 1, 2);
        return true;
      }
      const k = b.t / b.life; if (k >= 1) return false;
      const f = (1 - k) ** 2;
      this.rib.add(a.x, a.y, a.z, e.x, e.y, e.z, b.w * (0.4 + 0.6 * f) * (1 + Math.sin(b.t * 90) * 0.1), c[0] * 3, c[1] * 3, c[2] * 3, f, 1);
      return true;
    });
    this.waves = this.waves.filter(w => { w.t += dt; const k = w.t / w.life; if (k >= 1) return false; const r = w.r * (1 - (1 - k) ** 2); this.rings.add(w.x, w.z, r * 0.8, r + 1, w.c, (1 - k) * w.a, true); return true; });

    // debris
    let n = 0;
    this.cl = this.cl.filter(c => (c.t += dt) < 6);
    for (const c of this.cl) {
      if (!c.rest) {
        c.vy -= 22 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.r += dt * 8;
        const g = this.W.surf(c.x, c.z);
        if (c.y < g) { c.y = g; if (Math.abs(c.vy) < 5) c.rest = true; c.vy *= -0.3; c.vx *= 0.5; c.vz *= 0.5; c.trail = false; }
        if (c.trail && R() < dt * 25) this.smokePuff(c.x, c.y, c.z, 0.8, 0.1, { life: 1, vy: 0.5, a: 0.5, heat: 1.2 });
      }
      const s = c.s * clamp(6 - c.t, 0, 1);
      this.m4.compose(this.v3.set(c.x, c.y, c.z), this.q4.setFromEuler(this.e3.set(c.r, c.r * 0.7, 0)), this.s3.set(s, s, s));
      this.chunks.setMatrixAt(n++, this.m4);
    }
    this.chunks.count = n; if (n) this.chunks.instanceMatrix.needsUpdate = true;
    this.rib.flush(); this.rings.flush();
  }
  dispose() {
    this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    this.dm.dispose(); this.group.removeFromParent(); this.R.skyU.uFlash.value = 0; this.R.sun.intensity = this.R.sunBase;
  }
}

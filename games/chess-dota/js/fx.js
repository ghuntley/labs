// Effects: billboard particles, ground decals, beams and light pillars.
import * as THREE from 'three';
import { U } from './gfx.js';
import { F } from './tuning.js';

// Additive light is eased so stacked effects keep their colour.
const OUT = `uniform float uOut; vec3 enc(vec3 c){ return uOut>.5 ? pow(clamp(c,0.,1.),vec3(1./2.2)) : c; }
vec3 add(vec3 c){ c*=.62; float m=max(c.r,max(c.g,c.b)); c/=1.+m*.35; return uOut>.5 ? pow(clamp(c,0.,1.),vec3(.9))*.8 : c; }`;

// Sprite atlas cells: 0 glow, 1 spark, 2 smoke, 3 ring, 4 star, 5 shard, 6 streak, 7 square
function atlas() {
  const S = 64, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 2;
  const c = cv.getContext('2d');
  const at = (i, f) => { c.save(); c.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2); c.beginPath(); c.rect(-S / 2, -S / 2, S, S); c.clip(); f(); c.restore(); };
  const rad = (stops, r = 31) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(([o, a]) => g.addColorStop(o, `rgba(255,255,255,${a})`)); c.fillStyle = g; c.fillRect(-32, -32, 64, 64); };
  at(0, () => rad([[0, 1], [0.2, 0.6], [0.5, 0.18], [1, 0]]));
  at(1, () => rad([[0, 1], [0.35, 0.9], [0.6, 0.25], [1, 0]]));
  at(2, () => { let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 14; i++) { const a = R() * 6.28, d = R() * 12, x = Math.cos(a) * d, y = Math.sin(a) * d, r = 10 + R() * 9; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-32, -32, 64, 64); } });
  at(3, () => rad([[0, 0], [0.62, 0], [0.8, 1], [0.9, 0.3], [1, 0]]));
  at(4, () => { rad([[0, 1], [0.25, 0.4], [0.6, 0]]); c.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(0, -4); c.lineTo(30, 0); c.lineTo(0, 4); c.fill(); } });
  at(5, () => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -26); c.lineTo(12, 0); c.lineTo(0, 26); c.lineTo(-12, 0); c.fill(); });
  at(6, () => { c.scale(1, 0.22); rad([[0, 1], [0.4, 0.7], [1, 0]]); });
  at(7, () => { c.strokeStyle = '#fff'; c.lineWidth = 5; c.strokeRect(-22, -22, 44, 44); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(-22, -22, 44, 44); });
  const t = new THREE.CanvasTexture(cv); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
export const SP = { glow: 0, spark: 1, smoke: 2, ring: 3, star: 4, shard: 5, streak: 6, square: 7 };

function quadGeo(cap, attrs) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const out = {};
  for (const [k, n] of Object.entries(attrs)) { out[k] = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, out[k]); }
  g.instanceCount = 0;
  return [g, out];
}
function upload(g, A, n) { g.instanceCount = n; if (n) for (const k in A) { A[k].clearUpdateRanges(); A[k].addUpdateRange(0, n * A[k].itemSize); A[k].needsUpdate = true; } }

class Particles {
  constructor(scene, tex, cap, additive) {
    this.cap = cap; this.list = []; this.pool = [];
    [this.g, this.A] = quadGeo(cap, { iP: 4, iC: 4, iV: 4 });
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uOut: U.uOut }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute vec4 iP, iC, iV; varying vec2 vUv; varying vec4 vC;
      void main(){ vC=iC; float cell=iV.w; vec2 q=position.xy; vUv=(vec2(mod(cell,4.),1.-floor(cell/4.))+q*.5+.5)/vec2(4.,2.);
        vec4 mv=viewMatrix*vec4(iP.xyz,1.);
        if(cell==6.){ vec2 d=(viewMatrix*vec4(iV.xyz,0.)).xy; float l=length(d); d=l>1e-4?d/l:vec2(1.,0.); float st=1.+min(l*.25,4.); mv.xy+=(d*q.x*st+vec2(-d.y,d.x)*q.y*1.6)*iP.w; }
        else { float c=cos(iV.x),s=sin(iV.x); mv.xy+=vec2(c*q.x-s*q.y,s*q.x+c*q.y)*iP.w; }
        gl_Position=projectionMatrix*mv; }`,
      fragmentShader: OUT + `uniform sampler2D map; varying vec2 vUv; varying vec4 vC; void main(){ float a=texture2D(map,vUv).a*vC.a; ${additive ? 'gl_FragColor=vec4(add(vC.rgb*a),1.);' : 'gl_FragColor=vec4(enc(vC.rgb),a);'} }`,
    });
    this.mesh = new THREE.Mesh(this.g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 6 : 5; scene.add(this.mesh);
    this.imm = 0;
  }
  spawn() { if (this.list.length >= this.cap * 0.8) return null; const p = this.pool.pop() || {}; this.list.push(p); return p; }
  write(i, x, y, z, s, r, g, b, a, vx, vy, vz, cell) {
    const o = i * 4, P = this.A.iP.array, C = this.A.iC.array, V = this.A.iV.array;
    P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = s; C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = a; V[o] = vx; V[o + 1] = vy; V[o + 2] = vz; V[o + 3] = cell;
  }
  now(x, y, z, s, c, a, cell = 0, rot = 0, k = 1) { if (this.imm < this.cap) this.write(this.imm++, x, y, z, s, c[0] * k, c[1] * k, c[2] * k, a, rot, 0, 0, cell); }
  streak(x, y, z, s, c, a, vx, vy, vz, k = 1) { if (this.imm < this.cap) this.write(this.imm++, x, y, z, s, c[0] * k, c[1] * k, c[2] * k, a, vx, vy, vz, 6); }
  update(dt) {
    let w = 0; const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.t += dt;
      if (p.t >= p.life) { this.pool.push(p); continue; }
      if (p.t < 0) { L[w++] = p; continue; }
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy = p.vy * dr - p.grav * dt; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      if (p.grav > 0 && p.y < 0.05) { p.y = 0.05; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
      L[w++] = p;
      if (this.imm >= this.cap) continue;
      const u = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * u, a = p.a * Math.min(1, u * 12 + 0.3) * (1 - u * u);
      const f = p.fade;
      if (p.cell === 6) this.write(this.imm++, p.x, p.y, p.z, s, p.r, p.g * (1 - f * u * 0.5), p.b * (1 - f * u), a, p.vx, p.vy, p.vz, 6);
      else this.write(this.imm++, p.x, p.y, p.z, s, p.r, p.g * (1 - f * u * 0.5), p.b * (1 - f * u), a, p.rot, 0, 0, p.cell);
    }
    L.length = w;
    upload(this.g, this.A, this.imm); this.imm = 0;
  }
  clear() { this.pool.push(...this.list); this.list.length = 0; }
}

// Ground decals. shape: 0 disc, 1 ring, 2 tile, 3 telegraph circle, 4 beam strip, 5 sigil, 6 blob shadow, 7 scorch, 8 chevrons, 9 dashed ring, 10 cracks, 11 soft strip
export const D = { disc: 0, ring: 1, tile: 2, tele: 3, strip: 4, sigil: 5, blob: 6, scorch: 7, arrow: 8, dash: 9, crack: 10, soft: 11, teleStrip: 12, target: 13 };
class Decals {
  constructor(scene, cap, additive) {
    this.cap = cap; this.n = 0;
    [this.g, this.A] = quadGeo(cap, { iP: 4, iS: 4, iC: 4 });
    const mat = new THREE.ShaderMaterial({
      uniforms: { uOut: U.uOut, uTime: U.uTime, uNoise: U.uNoise }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: `attribute vec4 iP, iS, iC; varying vec2 vQ; varying vec4 vS, vC; varying vec2 vW;
      void main(){ vQ=position.xy; vS=iS; vC=iC; float c=cos(iP.w), s=sin(iP.w); vec2 l=position.xy*iS.xy; vec2 o=vec2(c*l.x-s*l.y, s*l.x+c*l.y);
        vec3 w=vec3(iP.x+o.x,iP.y,iP.z+o.y); vW=w.xz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: OUT + `uniform float uTime; uniform sampler2D uNoise; varying vec2 vQ; varying vec4 vS, vC; varying vec2 vW;
      void main(){
        int sh=int(vS.z+.5); float pr=vS.w; vec2 q=vQ; float r=length(q); float a=0.; vec3 col=vC.rgb; float ang=atan(q.y,q.x);
        float px=max(fwidth(r),.002);
        if(sh==0) a=smoothstep(1.,0.,r); 
        else if(sh==1){ float w=max(pr,.02); a=smoothstep(w+px,w-px,abs(r-(1.-w-.02))); a+=.25*smoothstep(.4,1.,r)*step(r,1.); }
        else if(sh==2){ vec2 e=abs(q); float m=max(e.x,e.y); float b=smoothstep(.80,.86,m)*smoothstep(1.,.95,m); a=b+pr*(.35+.65*m*m)*step(m,.95); }
        else if(sh==3){ float edge=smoothstep(.06+px,.03,abs(r-.95)); float fill=step(r,pr*.95); float front=smoothstep(.08,0.,abs(r-pr*.95));
          float hatch=.5+.5*sin((q.x+q.y)*vS.x*9.-uTime*8.); a=(edge+fill*(.22+.12*hatch)+front*.6+.10*step(r,.95)); }
        else if(sh==4){ float y=abs(q.y); float ends=smoothstep(1.,.85,abs(q.x)); float n=texture2D(uNoise,vec2(q.x*vS.x*.15-uTime*1.5,q.y*.2+pr)).r;
          a=(pow(max(1.-y,0.),2.)*.7+smoothstep(.3,0.,y)*.7)*ends*(.55+.8*n); }
        else if(sh==5){ float rr=r; float rings=smoothstep(.03+px,.0,abs(rr-.95))+smoothstep(.02+px,0.,abs(rr-.78))+smoothstep(.02+px,0.,abs(rr-.45));
          float t=ang+uTime*.8; float ticks=step(.5,fract(t*3.8197))*step(.80,rr)*step(rr,.92)*.7;
          float star=abs(cos((ang-uTime*.5)*4.)); float st=smoothstep(.06,0.,abs(rr-(.45+.33*pow(star,3.))));
          a=(rings+ticks+st*.8+.12*step(rr,1.)*(1.-rr*.5))*step(rr,1.); }
        else if(sh==6) a=smoothstep(1.,.2,r);
        else if(sh==7){ float n=texture2D(uNoise,vW*.4).g; a=smoothstep(1.,.3,r+(n-.5)*.6); }
        else if(sh==8){ float x=(q.x*.5+.5)*vS.x*2.; float ch=fract(x*1.2-abs(q.y)*.6-uTime*2.5); a=smoothstep(.0,.1,ch)*smoothstep(.55,.45,ch)*smoothstep(1.,.7,abs(q.y))*smoothstep(1.,.8,q.x); }
        else if(sh==9){ float w=max(pr,.006); float seg=vS.x>3.?7.6394:1.9099; a=smoothstep(w+px,max(w-px,0.),abs(r-(1.-w-.01)))*step(.4,fract(ang*seg+uTime*.3)); }
        else if(sh==10){ float n=texture2D(uNoise,vW*.25+pr).a; float n2=texture2D(uNoise,vW*.6).r; float cr=smoothstep(.05,0.,abs(n-.5))+smoothstep(.04,0.,abs(n2-.5))*.6; a=cr*smoothstep(1.,.4,r)+.5*smoothstep(.6,0.,r); }
        else if(sh==11){ a=smoothstep(1.,0.,abs(q.y))*smoothstep(1.,.6,abs(q.x)); }
        else if(sh==12){ vec2 e=(1.-abs(q))*vS.xy; float m=min(e.x,e.y); float edge=smoothstep(.14,.06,m); float along=pr<0.?abs(q.x):q.x*.5+.5; float p=abs(pr);
          float hatch=.5+.5*sin(along*vS.x*5.-uTime*10.); a=edge*.9+step(along,p)*(.2+.14*hatch)+.08+smoothstep(.05,0.,abs(along-p))*.5; }
        else if(sh==13){ float ring=smoothstep(.07+px,.03,abs(r-.8)); float t=ang+uTime*2.; float seg=step(.0,sin(t*4.)); float tick=smoothstep(.12,.0,abs(sin(t*2.)))*step(.6,r)*step(r,1.);
          a=ring*(.4+.6*seg)+tick+.15*smoothstep(.8,0.,r); }
        a*=vC.a; if(a<.003) discard;
        ${additive ? 'gl_FragColor=vec4(add(col*a),1.);' : 'gl_FragColor=vec4(enc(col),min(a,1.));'}
      }`,
    });
    this.mesh = new THREE.Mesh(this.g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 3 : 2; scene.add(this.mesh);
  }
  add(shape, x, y, z, sx, sz, rot, c, a, pr = 0, k = 1) {
    if (this.n >= this.cap || a <= 0.003) return;
    const o = this.n++ * 4, P = this.A.iP.array, S = this.A.iS.array, C = this.A.iC.array;
    P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = rot; S[o] = sx; S[o + 1] = sz; S[o + 2] = shape; S[o + 3] = pr; C[o] = c[0] * k; C[o + 1] = c[1] * k; C[o + 2] = c[2] * k; C[o + 3] = a;
  }
  flush() { upload(this.g, this.A, this.n); this.n = 0; }
}

// Vertical light: open cylinders and beams between two points.
class Beams {
  constructor(scene, cap = 96) {
    this.cap = cap; this.n = 0;
    const base = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true); base.translate(0, 0.5, 0);
    const g = this.g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal); g.setAttribute('uv', base.attributes.uv);
    this.A = {};
    for (const [k, n] of [['iA', 4], ['iB', 4], ['iC', 4]]) { this.A[k] = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, this.A[k]); }
    g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uOut: U.uOut, uTime: U.uTime, uNoise: U.uNoise }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 iA,iB,iC; varying vec2 vUv; varying vec4 vC; varying float vF, vK;
      void main(){ vec3 ax=iB.xyz-iA.xyz; float L=length(ax); vec3 d=ax/max(L,1e-4); vec3 t=normalize(abs(d.y)<.99?cross(d,vec3(0,1,0)):vec3(1,0,0)); vec3 b=cross(d,t);
        vK=iB.w; float taper = vK<.5 ? mix(1.,.7,position.y) : vK<1.5 ? 1. : mix(.6,1.3,position.y);
        vec3 o=(t*position.x+b*position.z); vec3 w=iA.xyz+ax*position.y+o*iA.w*taper; vUv=vec2(uv.x,position.y); vC=iC;
        vec3 v=normalize(cameraPosition-w); vF=abs(dot(normalize(o),v)); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: OUT + `uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv; varying vec4 vC; varying float vF, vK;
      void main(){ float n=texture2D(uNoise,vec2(vUv.x*2.,vUv.y*.5-uTime*1.2)).r; float a;
        if(vK<.5) a=pow(max(1.-vUv.y,0.),1.8)*(.1+vF*vF*.9)*(.4+n);            // pillar
        else if(vK<1.5) a=pow(vF,3.)*(.6+.8*n)*smoothstep(0.,.08,vUv.y)*smoothstep(1.,.7,vUv.y); // beam
        else a=pow(max(1.-vUv.y,0.),2.)*(1.1-vF*.8)*(.5+.8*n);                  // shock wall
        gl_FragColor=vec4(add(vC.rgb*a*vC.a),1.); }`,
    });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; scene.add(this.mesh);
  }
  add(kind, x0, y0, z0, x1, y1, z1, r, c, a, k = 1) {
    if (this.n >= this.cap || a <= 0.003) return;
    const o = this.n++ * 4, A = this.A.iA.array, B = this.A.iB.array, C = this.A.iC.array;
    A[o] = x0; A[o + 1] = y0; A[o + 2] = z0; A[o + 3] = r; B[o] = x1; B[o + 1] = y1; B[o + 2] = z1; B[o + 3] = kind; C[o] = c[0] * k; C[o + 1] = c[1] * k; C[o + 2] = c[2] * k; C[o + 3] = a;
  }
  flush() { upload(this.g, this.A, this.n); this.n = 0; }
}

const colCache = new Map();
export function rgb(hex) { let c = colCache.get(hex); if (!c) { const k = new THREE.Color(hex); c = [k.r, k.g, k.b]; colCache.set(hex, c); } return c; }

export class Fx {
  constructor(gfx, rand = Math.random) {
    this.gfx = gfx; this.rand = rand; this.k = gfx.q.fx;
    const tex = atlas(), cap = Math.round(3000 * Math.max(0.4, this.k));
    this.add = new Particles(gfx.scene, tex, cap, true);
    this.alpha = new Particles(gfx.scene, tex, Math.round(cap / 3), false);
    this.dec = new Decals(gfx.scene, 900, true);
    this.dark = new Decals(gfx.scene, 400, false);
    this.beams = new Beams(gfx.scene);
    this.timed = []; this.lights = []; this.flashK = 1;
  }
  clear() { this.add.clear(); this.alpha.clear(); this.timed.length = 0; this.lights.length = 0; }
  n(c) { return Math.max(1, Math.round(c * this.k)); }
  p(x, y, z, vx, vy, vz, life, s0, s1, c, o = {}) {
    if (!F.on.particles) return; const sys = o.alpha ? this.alpha : this.add, p = sys.spawn(); if (!p) return;
    const k = o.k ?? (o.alpha ? 1 : 2);
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = life; p.t = -(o.delay || 0); p.s0 = s0; p.s1 = s1;
    p.r = c[0] * k; p.g = c[1] * k; p.b = c[2] * k; p.a = o.a ?? 1; p.cell = o.cell ?? 0; p.drag = o.drag ?? 2; p.grav = o.grav ?? 0;
    p.rot = this.rand() * 6.28; p.spin = o.spin ?? 0; p.fade = o.fade ?? 0;
    return p;
  }
  burst(x, y, z, c, count = 12, speed = 5, o = {}) {
    const R = this.rand, n = this.n(count);
    for (let i = 0; i < n; i++) {
      const a = o.dir !== undefined ? o.dir + (R() - 0.5) * (o.spread ?? 1.5) : R() * 6.283, s = speed * (0.4 + R() * 0.8), up = (o.up ?? 0.6) * speed * (0.3 + R());
      this.p(x, y, z, Math.cos(a) * s, up, Math.sin(a) * s, (o.life ?? 0.45) * (0.6 + R() * 0.7), o.size ?? 0.12, o.end ?? 0.02, c, { cell: o.cell ?? 6, grav: o.grav ?? 9, drag: o.drag ?? 2.5, k: o.k ?? 2.5, spin: o.spin ?? 6, alpha: o.alpha, a: o.a, fade: o.fade });
    }
  }
  smoke(x, y, z, c, count = 6, size = 0.8, o = {}) {
    const R = this.rand, n = this.n(count);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, s = (o.speed ?? 1.5) * (0.3 + R());
      this.p(x + Math.cos(a) * 0.3, y + R() * 0.3, z + Math.sin(a) * 0.3, Math.cos(a) * s, (o.up ?? 0.8) * (0.5 + R()), Math.sin(a) * s, (o.life ?? 1) * (0.7 + R() * 0.6), size * 0.5, size * (1.2 + R() * 0.6), c, { alpha: true, cell: 2, a: o.a ?? 0.5, drag: 2, spin: (R() - 0.5) * 2 });
    }
  }
  rise(x, y, z, r, c, count = 10, o = {}) {
    const R = this.rand, n = this.n(count);
    for (let i = 0; i < n; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * r; this.p(x + Math.cos(a) * d, y + R() * 0.4, z + Math.sin(a) * d, 0, (o.up ?? 2) * (0.5 + R()), 0, (o.life ?? 0.9) * (0.6 + R() * 0.6), o.size ?? 0.1, 0.01, c, { cell: o.cell ?? 1, drag: 0.5, delay: R() * (o.delay ?? 0.3), k: o.k ?? 2.5 }); }
  }
  flash(x, y, z, c, size = 1.5, life = 0.25, k = 2.5) { if (this.flashK <= 0) return; this.p(x, y, z, 0, 0, 0, life, size * 0.8, size, c, { k: k * 0.6 * (0.4 + 0.6 * this.flashK), a: 0.8 }); }
  // timed ground/beam effects
  ring(x, z, r0, r1, c, life = 0.5, o = {}) { this.timed.push({ type: 'ring', x, z, y: o.y ?? 0.08, r0, r1, c, life, t: -(o.delay || 0), w: o.w ?? 0.08, k: o.k ?? 2, shape: o.shape ?? D.ring, wall: o.wall || 0 }); }
  pillar(x, z, r, h, c, life = 0.6, o = {}) { this.timed.push({ type: 'pillar', x, z, y: o.y ?? 0, r, h, c, life, t: -(o.delay || 0), k: o.k ?? 1.6 }); }
  beam(x0, y0, z0, x1, y1, z1, r, c, life = 0.3, o = {}) { this.timed.push({ type: 'beam', x0, y0, z0, x1, y1, z1, r, c, life, t: -(o.delay || 0), k: o.k ?? 2.2 }); }
  strip(x0, z0, x1, z1, w, c, life = 0.5, o = {}) { this.timed.push({ type: 'strip', x0, z0, x1, z1, w, c, life, t: -(o.delay || 0), k: o.k ?? 2, y: o.y ?? 0.1, seed: this.rand(), under: o.under }); }
  mark(shape, x, z, r, c, life, o = {}) { this.timed.push({ type: 'mark', shape, x, z, r, c, life, t: 0, a: o.a ?? 0.6, dark: o.dark ?? true, k: o.k ?? 1.5, y: o.y ?? 0.05, seed: this.rand(), rot: o.rot ?? 0 }); if (this.timed.length > 260) this.timed.shift(); }
  tile(i, j, c, life = 0.6, o = {}) { this.timed.push({ type: 'tile', x: i + 0.5, z: j + 0.5, c, life, t: -(o.delay || 0), k: o.k ?? 1.6, y: o.y ?? 0.07, fill: o.fill ?? 0.8 }); }
  light(x, y, z, c, r = 6, life = 0.4, k = 2) { if (this.lights.length > 12) this.lights.shift(); this.lights.push({ x, y, z, c, r, life, t: 0, k: k * 0.45 * (0.3 + 0.7 * this.flashK) }); }

  update(dt, focus) {
    let w = 0;
    for (const e of this.timed) {
      e.t += dt; if (e.t >= e.life) continue; this.timed[w++] = e; if (e.t < 0) continue;
      const u = e.t / e.life, inv = 1 - u, ease = 1 - inv * inv * inv;
      switch (e.type) {
        case 'ring': { const r = e.r0 + (e.r1 - e.r0) * ease; this.dec.add(e.shape, e.x, e.y, e.z, r, r, 0, e.c, inv, e.shape === D.ring ? Math.min(0.5, e.w * 2 / Math.max(r, 0.5) + 0.02) : 0, e.k); if (e.wall) this.beams.add(2, e.x, e.y, e.z, e.x, e.y + e.wall * inv, e.z, r, e.c, inv * 0.8, e.k * 0.7); break; }
        case 'pillar': this.beams.add(0, e.x, e.y, e.z, e.x, e.y + e.h * (0.6 + 0.4 * ease), e.z, e.r * (1 - u * 0.6), e.c, Math.min(1, u * 8) * inv, e.k); break;
        case 'beam': this.beams.add(1, e.x0, e.y0, e.z0, e.x1, e.y1, e.z1, e.r * (0.3 + 0.7 * inv), e.c, inv, e.k); break;
        case 'strip': { const dx = e.x1 - e.x0, dz = e.z1 - e.z0, l = Math.hypot(dx, dz);
          if (e.under) this.dark.add(D.soft, (e.x0 + e.x1) / 2, e.y - 0.02, (e.z0 + e.z1) / 2, l / 2 + 0.5, e.w * 1.5, Math.atan2(dz, dx), [e.c[0] * 0.5, e.c[1] * 0.3, e.c[2] * 0.5], inv * 0.75); this.dec.add(D.strip, (e.x0 + e.x1) / 2, e.y, (e.z0 + e.z1) / 2, l / 2 + 0.3, e.w * (0.5 + 0.5 * inv), Math.atan2(dz, dx), e.c, inv, e.seed, e.k); break; }
        case 'mark': (e.dark ? this.dark : this.dec).add(e.shape, e.x, e.y, e.z, e.r, e.r, e.rot, e.c, e.a * Math.min(1, inv * 2.5) * Math.min(1, u * 20), e.seed, e.dark ? 1 : e.k); break;
        case 'tile': this.dec.add(D.tile, e.x, e.y, e.z, 0.48, 0.48, 0, e.c, inv, e.fill, e.k); break;
      }
    }
    this.timed.length = w;
    // dynamic lights, nearest and strongest first
    w = 0; for (const l of this.lights) { l.t += dt; if (l.t < l.life) this.lights[w++] = l; } this.lights.length = w;
    const ls = this.lights.length > 6 ? [...this.lights].sort((a, b) => Math.hypot(a.x - focus.x, a.z - focus.z) - Math.hypot(b.x - focus.x, b.z - focus.z)) : this.lights;
    for (let i = 0; i < 6; i++) {
      const l = ls[i], P = U.uGlowPts.value[i];
      if (!l) { P.w = 0; continue; }
      const f = (1 - l.t / l.life) * l.k; P.set(l.x, l.y, l.z, l.r); U.uGlowCol.value[i].set(l.c[0] * f, l.c[1] * f, l.c[2] * f);
    }
    this.add.update(dt); this.alpha.update(dt); this.dec.flush(); this.dark.flush(); this.beams.flush();
  }
}

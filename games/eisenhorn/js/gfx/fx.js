// Particles, beams, ground telegraphs and weapon trails.
import * as THREE from './three.js';
import { G, FOG_GLSL } from './materials.js';

const SHAPES = { glow: 0, smoke: 1, spark: 2, ring: 3, fire: 4, flake: 5, streak: 6, blast: 8 };

class Batch {
  constructor(max, additive) {
    this.max = max; this.n = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (name, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.A = mk('iP', 4); this.B = mk('iC', 4); this.C = mk('iV', 4); this.D = mk('iS', 2);
    this.geo = g;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uNoise: G.uNoise, uTime: G.uTime, uFogC: G.uFogC, uFogS: G.uFogS, uSunD: G.uSunD, uFogP: G.uFogP },
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute vec4 iP, iC, iV; attribute vec2 iS; varying vec4 vC; varying vec2 vU; varying vec2 vS; varying vec3 vW; varying float vH;
        void main(){ vC=iC; vU=position.xy; vS=iS; vW=iP.xyz; vH=iV.y;
          vec4 mv=viewMatrix*vec4(iP.xyz,1.);
          if (iV.w>0.){ vec3 d=(viewMatrix*vec4(iV.xyz,0.)).xyz; vec2 ax=normalize(d.xy+1e-5); vec2 pe=vec2(-ax.y,ax.x);
            float L=max(length(d.xy)*iV.w, iP.w); mv.xy+=ax*position.x*L+pe*position.y*iP.w; }
          else if (iS.x==3.){ mv=viewMatrix*vec4(iP.xyz+vec3(position.x,0.,position.y)*iP.w,1.); }
          else { float c=cos(iV.x),s=sin(iV.x); mv.xy+=mat2(c,s,-s,c)*position.xy*iP.w; }
          gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime; varying vec4 vC; varying vec2 vU; varying vec2 vS; varying vec3 vW; varying float vH; ${FOG_GLSL}
        void main(){ float r=length(vU); float a; vec3 c=vC.rgb; int k=int(vS.x+.5);
          if(k==0){ a=max(1.-r,0.); a=a*a; }
          else if(k==1){ float n=texture2D(uNoise,vU*.22+vS.y).r; a=smoothstep(1.,.1,r+(n-.5)*.9)*.8; }
          else if(k==2||k==6){ a=max(1.-abs(vU.y),0.)*max(1.-abs(vU.x)*.9,0.); a*=a; if(k==6) a=max(1.-abs(vU.y),0.)*smoothstep(1.,.7,abs(vU.x)); }
          else if(k==3){ float w=clamp(.5/max(vS.y,.5),.03,.18); a=smoothstep(w,0.,abs(r-.82))+smoothstep(w*3.,0.,abs(r-.82))*.15*step(r,1.); }
          else if(k==4){ vec2 q=vU; float n=texture2D(uNoise,vec2(q.x*.3+vS.y,q.y*.2-uTime*.6+vS.y)).r; float n2=texture2D(uNoise,q*.6+vec2(vS.y,-uTime*1.1)).g;
            float m=1.-length(vec2(q.x*(1.5+q.y*.9),q.y*.95+.15)); a=smoothstep(.1,.75,m+(n+n2-1.)*1.3); c=mix(c*vec3(.8,.35,.2),c*vec3(1.2,1.5,1.6),a*a)*(.5+a); }
          else if(k==8){ // a rolling fireball that cools into smoke
            vec2 o=vec2(vS.y*7.,vS.y*3.); float n=texture2D(uNoise,vU*.28+o+vec2(0.,vH*.12)).r, n2=texture2D(uNoise,vU*.7+o.yx-vec2(vH*.1,0.)).g;
            float m=(1.-r)*1.5+(n-.5)*1.3+(n2-.5)*.6; a=smoothstep(.05,.5,m)*smoothstep(1.,.75,r);
            float h=clamp((m*.6+(n2-.5)*.9+(n-.5)*.5)*vH*1.35-(1.-vH)*.2,0.,1.6);
            vec3 hot=mix(vec3(.6,.07,.01)*c,vec3(2.4,.6,.06)*c,smoothstep(.15,.75,h)); hot=mix(hot,vec3(3.6,1.9,.5)*c,smoothstep(.95,1.6,h));
            c=mix(vec3(.05,.045,.04)*(.5+n),hot,smoothstep(.05,.4,h)); }
          else { a=smoothstep(1.,.3,r); }
          a*=vC.a; if(a<.003) discard;
          ${additive ? 'vec3 f=applyFog(vec3(1.),vW)-applyFog(vec3(0.),vW); gl_FragColor=vec4(c*a*f,1.);' : 'gl_FragColor=vec4(applyFog(c,vW),a);'} }`,
    });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 6 : 5;
  }
  push(x, y, z, s, r, g, b, a, shape, seed = 0, vx = 0, vy = 0, vz = 0, stretch = 0) {
    if (this.n >= this.max) return; const i = this.n++, A = this.A.array, B = this.B.array, C = this.C.array, D = this.D.array;
    A[i * 4] = x; A[i * 4 + 1] = y; A[i * 4 + 2] = z; A[i * 4 + 3] = s;
    B[i * 4] = r; B[i * 4 + 1] = g; B[i * 4 + 2] = b; B[i * 4 + 3] = a;
    C[i * 4] = vx; C[i * 4 + 1] = vy; C[i * 4 + 2] = vz; C[i * 4 + 3] = stretch;
    D[i * 2] = shape; D[i * 2 + 1] = seed;
  }
  flush() {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    for (const a of [this.A, this.B, this.C, this.D]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
}

// Ground decals: 0 disc, 1 ring, 2 lane, 3 cone, 4 scorch, 5 rune circle, 6 blob shadow
class Decals {
  constructor(max = 96) {
    this.max = max; this.n = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    const mk = (name, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.A = mk('iP', 4); this.B = mk('iC', 4); this.C = mk('iS', 4); this.geo = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uTime: G.uTime, uNoise: G.uNoise }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: `attribute vec4 iP,iC,iS; varying vec4 vC; varying vec2 vU; varying vec4 vS;
        void main(){ vC=iC; vU=position.xz; vS=iS; float c=cos(iP.w),s=sin(iP.w); vec2 l=position.xz*iS.xy; vec2 w=vec2(l.x*c+l.y*s,-l.x*s+l.y*c);
          gl_Position=projectionMatrix*viewMatrix*vec4(iP.x+w.x,iP.y,iP.z+w.y,1.); }`,
      fragmentShader: `uniform float uTime; uniform sampler2D uNoise; varying vec4 vC; varying vec2 vU; varying vec4 vS;
        void main(){ int k=int(vS.z+.5); float p=vS.w; float r=length(vU); float a=0.; float occ=0.;
          if(k==0){ if(r>1.)discard; float m=max(vS.x,.5); float dm=(1.-r)*m; float edge=smoothstep(.14,.05,dm); float glow=exp(-dm*2.2)*.3;
            float inside=step(r,p); float lead=smoothstep(.16,0.,abs(r-p)*m)*step(.02,p)*.5; float n=texture2D(uNoise,vU*m*.12+uTime*.05).r;
            a=edge*.85+glow+inside*(.14+.12*n)+lead+.05; }
          else if(k==1){ a=smoothstep(.12,0.,abs(r-.9))+smoothstep(.5,0.,abs(r-.9))*.15; }
          else if(k==2){ float dm=(1.-abs(vU.x))*vS.x; float e=max(smoothstep(.14,.04,dm),smoothstep(.7,1.,abs(vU.x))*.5); float t=vU.y*.5+.5;
            float ch=smoothstep(.55,.75,fract(t*vS.y*.5-abs(vU.x)*.5-uTime*2.))*.12; a=(e*.8+exp(-dm*2.5)*.2+step(t,p)*.18+ch+.04)*smoothstep(1.,.85,t); }
          else if(k==3){ float an=abs(atan(vU.x,vU.y)); if(r>1.||an>p)discard; float m=max(vS.x,.5); float de=min((1.-r)*m,(p-an)*r*m);
            a=(.22*(1.-r*.7)+smoothstep(.12,.03,de)*.4+exp(-de*2.)*.12)*smoothstep(0.,.08,r); }
          else if(k==4){ float n=texture2D(uNoise,vU*.3+p).r; occ=smoothstep(1.,.2,r+(n-.5)*.8)*vC.a; gl_FragColor=vec4(vC.rgb*occ,occ); return; }
          else if(k==5){ float an=atan(vU.y,vU.x)+uTime*.4; float ring=smoothstep(.03,0.,abs(r-.95))+smoothstep(.02,0.,abs(r-.72))+smoothstep(.02,0.,abs(r-.4));
            float tick=step(.5,fract(an*3.8197))*step(.76,r)*step(r,.9)*step(.3,fract(an*11.)); float star=0.; for(int i=0;i<4;i++){float q=float(i)*.7854+uTime*.2; vec2 d=vec2(cos(q),sin(q)); star+=smoothstep(.025,0.,abs(dot(vU,d)))*step(r,.72);} a=min(1.,ring+tick*.6+star*.7)+.08*step(r,1.); }
          else { occ=smoothstep(1.,0.,r)*vC.a; gl_FragColor=vec4(0.,0.,0.,occ); return; }
          a*=vC.a; gl_FragColor=vec4(vC.rgb*a,a*.35); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  push(k, x, z, sx, sz, yaw, c, a, p = 0, y = 0.04) {
    if (this.n >= this.max) return; const i = this.n++ * 4;
    this.A.array.set([x, y, z, yaw], i); this.B.array.set([c[0], c[1], c[2], a], i); this.C.array.set([sx, sz, k, p], i);
  }
  flush() { this.geo.instanceCount = this.n; for (const a of [this.A, this.B, this.C]) a.needsUpdate = true; }
}

// Swept ribbons for blade arcs and psychic waves.
class Ribbons {
  constructor(max = 600) {
    this.max = max; this.n = 0;
    const g = new THREE.BufferGeometry(), idx = [];
    for (let i = 0; i < max; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    g.setIndex(idx);
    const mk = (name, k) => { const a = new THREE.BufferAttribute(new Float32Array(max * 4 * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.P = mk('position', 3); this.C = mk('aC', 4); this.U = mk('aU', 3); this.geo = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uNoise: G.uNoise }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aC; attribute vec3 aU; varying vec4 vC; varying vec3 vU; void main(){ vC=aC; vU=aU; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D uNoise; varying vec4 vC; varying vec3 vU;
        void main(){ float v=vU.y; float n=texture2D(uNoise,vec2(vU.x*.35,v*.5+vU.z)).r;
          if(vU.z<-10.){ // a heavy beam: turbulent sheath around a hot core. u runs along it in metres
            float y=abs(v*2.-1.), x=vU.x;
            float n1=texture2D(uNoise,vec2(x*.06+vU.z,v*.2)).r, n2=texture2D(uNoise,vec2(x*.15+vU.z*2.,v*.7+.5)).g;
            float d=max(y+(n1-.5)*.4,0.); float core=exp(-d*d*60.), body=exp(-d*d*7.)*smoothstep(1.,.6,y);
            float a=(core*.8+body*(.1+.55*n2*n2))*vC.a; gl_FragColor=vec4(mix(vC.rgb,vec3(max(vC.r,max(vC.g,vC.b))),core*.4)*a,1.); return; }
          if(vU.z>10.){ // a psychic front: a bright crest trailing wisps
            float w=texture2D(uNoise,vec2(vU.x*1.6,v*.35+vU.z)).r, w2=texture2D(uNoise,vec2(vU.x*3.1+.3,v*.8+vU.z*1.7)).g;
            float crest=smoothstep(.72,1.,v+(w-.5)*.25)*smoothstep(1.,.9,v), wisp=pow(v,2.2)*smoothstep(.35,.75,w*.6+w2*.6)*smoothstep(1.,.85,v);
            gl_FragColor=vec4((vC.rgb*(crest*1.1+wisp*.9)+crest*crest*.25)*vC.a,1.); return; }
          float edge=smoothstep(1.,.9,v)*pow(v,3.); float body=v*v*(.25+.75*n)*smoothstep(1.,.92,v);
          float a=(edge*1.4+body*.7)*vC.a; gl_FragColor=vec4((vC.rgb+edge*edge*.6)*a,1.); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  // f(u) -> [x0, y0, z0, x1, y1, z1, alpha]; u runs 0..1 along the ribbon, v from the first point to the second
  sweep(n, c, k, seed, f, len = 1) {
    const P = this.P.array, C = this.C.array, U = this.U.array;
    const put = (i, q, u, side) => {
      P[i * 3] = q[side * 3]; P[i * 3 + 1] = q[side * 3 + 1]; P[i * 3 + 2] = q[side * 3 + 2];
      C[i * 4] = c[0] * k; C[i * 4 + 1] = c[1] * k; C[i * 4 + 2] = c[2] * k; C[i * 4 + 3] = q[6];
      U[i * 3] = u; U[i * 3 + 1] = side; U[i * 3 + 2] = seed;
    };
    let a = f(0);
    for (let i = 0; i < n && this.n < this.max; i++) {
      const u0 = i / n, u1 = (i + 1) / n, b = f(u1), o = this.n++ * 4;
      put(o, a, u0 * len, 0); put(o + 1, a, u0 * len, 1); put(o + 2, b, u1 * len, 1); put(o + 3, b, u1 * len, 0); a = b;
    }
  }
  flush() {
    this.geo.setDrawRange(0, this.n * 6); this.mesh.visible = this.n > 0;
    for (const a of [this.P, this.C, this.U]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4 * a.itemSize); a.needsUpdate = true; }
    this.n = 0;
  }
}

const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const C = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const col = C;

export class FX {
  constructor(scene, q = 1) {
    this.q = q; this.add = new Batch(Math.round(2500 * Math.max(0.4, q)), true); this.alpha = new Batch(Math.round(900 * Math.max(0.4, q)), false); this.dec = new Decals(128); this.rib = new Ribbons();
    this.group = new THREE.Group(); this.group.add(this.dec.mesh, this.alpha.mesh, this.add.mesh, this.rib.mesh); scene.add(this.group);
    this.parts = []; this.beams = []; this.marks = []; this.emitters = []; this.weather = null;
  }
  clear() { this.parts = []; this.beams = []; this.marks = []; this.emitters = []; this.weather = null; }
  n(k) { return Math.max(1, Math.round(k * this.q)); }

  // o: { x,y,z, vx,vy,vz, life, size, grow, c, a, drag, grav, shape, add, stretch }
  p(o) {
    if (this.parts.length > 2200 * Math.max(0.4, this.q)) return;
    this.parts.push({ vx: 0, vy: 0, vz: 0, life: 1, size: 0.2, grow: 0, c: [1, 1, 1], a: 1, drag: 0, grav: 0, shape: 0, add: true, stretch: 0, t: 0, seed: Math.random(), rot: Math.random() * 6, ...o });
  }
  sparks(x, y, z, c, n = 12, sp = 6, dir = null) {
    for (let i = 0; i < this.n(n); i++) {
      let vx = rnd(), vy = Math.random() * 1.2 - 0.2, vz = rnd(); if (dir) { vx = vx * 0.6 + dir[0]; vz = vz * 0.6 + dir[1]; }
      const k = sp * (0.4 + Math.random() * 0.8);
      this.p({ x, y, z, vx: vx * k, vy: vy * k, vz: vz * k, life: 0.2 + Math.random() * 0.35, size: 0.025, c: [c[0] * 4, c[1] * 4, c[2] * 4], grav: 9, drag: 2, shape: 2, stretch: 0.025 });
    }
  }
  burst(x, y, z, c, n = 14, sp = 3, size = 0.25, life = 0.6) {
    for (let i = 0; i < this.n(n * 1.3); i++) {
      const o = { x, y, z, vx: rnd(sp), vy: rnd(sp) + sp * 0.3, vz: rnd(sp), life: life * (0.5 + Math.random() * 0.7), drag: 3 };
      // fine motes among fast streaks
      if (i % 3 === 0) this.p({ ...o, vx: o.vx * 1.6, vy: o.vy * 1.6, vz: o.vz * 1.6, life: o.life * 0.7, size: size * 0.14, c: [c[0] * 4, c[1] * 4, c[2] * 4], shape: 2, stretch: 0.05 });
      else this.p({ ...o, size: size * (0.3 + Math.random() * 0.5), grow: -size * 0.4, c: [c[0] * 3, c[1] * 3, c[2] * 3] });
    }
  }
  smoke(x, y, z, n = 5, size = 1, c = [0.08, 0.075, 0.07], life = 2, rise = 1, a = 0.5) {
    for (let i = 0; i < this.n(n); i++) this.p({ x: x + rnd(size * 0.4), y: y + rnd(size * 0.2), z: z + rnd(size * 0.4), vx: rnd(0.6), vy: rise * (0.5 + Math.random()), vz: rnd(0.6), life: life * (0.7 + Math.random() * 0.6), size: size * 0.6, grow: size * 0.8, c, a, add: false, shape: 1, drag: 1 });
  }
  dust(x, z, n = 5, c = [0.3, 0.27, 0.24]) { for (let i = 0; i < this.n(n); i++) this.p({ x: x + rnd(0.3), y: 0.15, z: z + rnd(0.3), vx: rnd(1.5), vy: Math.random() * 0.6, vz: rnd(1.5), life: 0.6 + Math.random() * 0.4, size: 0.25, grow: 0.7, c, a: 0.35, add: false, shape: 1, drag: 3 }); }
  glowAt(x, y, z, c, size = 1, life = 0.2, k = 3) { this.p({ x, y, z, life, size, c: [c[0] * k, c[1] * k, c[2] * k] }); }
  ring(x, z, r, c, life = 0.5, y = 0.1) { this.p({ x, y, z, life, size: r * 0.2, grow: r / life, c: [c[0] * 2.5, c[1] * 2.5, c[2] * 2.5], shape: 3, seed: r }); }
  // Rolling fire. vz carries it along with a moving craft.
  fireball(x, y, z, r, n = 9, vz = 0, up = 1) {
    for (let i = 0; i < this.n(n); i++) {
      const a = Math.random() * 6.283, e = up ? Math.random() * 1.4 : rnd(1.2), s = r * (1 + Math.random() * 1.6);
      this.p({ x: x + rnd(r * 0.25), y: y + (up ? r * 0.3 : 0), z: z + rnd(r * 0.25), vx: Math.cos(a) * Math.cos(e) * s, vy: Math.sin(e) * s + up * r * 0.5, vz: vz + Math.sin(a) * Math.cos(e) * s,
        life: 0.9 + Math.random() * 0.7, size: r * (0.5 + Math.random() * 0.3), grow: r * 0.5, c: [1, 1, 1], shape: 8, add: false, drag: vz ? 0 : 3, heat: 1 });
    }
  }
  explode(x, y, z, r = 3, c = [1, 0.45, 0.12]) {
    this.glowAt(x, y + 0.5, z, c, r * 1.2, 0.16, 1.6);
    this.smoke(x, y + 1, z, 4, r * 0.8, undefined, 2.5, 1.5);
    this.fireball(x, y, z, r);
    this.sparks(x, y + 0.3, z, c, 18, r * 3.5);
    this.ring(x, z, r * 1.2, c, 0.4); if (y < 1) this.mark(x, z, r * 0.8);
  }
  mark(x, z, r, c = [0.01, 0.01, 0.01], a = 0.6) { this.marks.push({ x, z, r, c, a, s: Math.random() * 10 }); if (this.marks.length > 40) this.marks.shift(); }
  beam(a, b, c, w = 0.08, life = 0.12, jag = 0) { this.beams.push({ a: [...a], b: [...b], c, w, life, t: 0, jag }); }
  bolt(a, b, c, w = 0.05, life = 0.25) { this.beam(a, b, c, w, life, 1); }

  // immediate-mode draws for this frame
  sprite(x, y, z, s, c, a = 1, shape = 0, k = 1) { this.add.push(x, y, z, s, c[0] * k, c[1] * k, c[2] * k, a, shape, (x * 0.37 + z * 0.11) % 1); }
  streak(x, y, z, vx, vy, vz, w, len, c, a = 1) { const l = Math.hypot(vx, vy, vz) || 1; this.add.push(x, y, z, w, c[0], c[1], c[2], a, 6, 0, vx / l, vy / l, vz / l, len); }
  decal(k, x, z, sx, sz, yaw, c, a, p, y) { this.dec.push(k, x, z, sx, sz, yaw, c, a, p, y); }
  line(x0, z0, x1, z1, w, c, a, p = 1) { const L = Math.hypot(x1 - x0, z1 - z0); this.dec.push(2, (x0 + x1) / 2, (z0 + z1) / 2, w, L / 2, Math.atan2(x1 - x0, z1 - z0), c, a, p); }

  sweep(n, c, k, seed, f) { this.rib.sweep(n, c, k, seed, f); }

  update(dt, focus) {
    // ambient emitters
    for (const e of this.emitters) {
      if (Math.abs(e.x - focus.x) > 45 || Math.abs(e.z - focus.z) > 45) continue;
      e.acc = (e.acc || 0) + dt * e.rate * this.q;
      while (e.acc > 1) {
        e.acc--; const s = e.s || 1;
        if (e.k === 'fire') { this.p({ x: e.x + rnd(0.35 * s), y: e.y + 0.35 * s, z: e.z + rnd(0.35 * s), vy: (1.4 + Math.random()) * s, vx: rnd(0.3), vz: rnd(0.3), life: 0.45 + Math.random() * 0.45, size: (0.45 + Math.random() * 0.3) * s, grow: -0.5 * s, c: e.c || [1.8, 0.62, 0.14], a: 0.8, shape: 4, rot: 0, still: 1 }); if (Math.random() < 0.15) this.p({ x: e.x, y: e.y + 0.5, z: e.z, vx: rnd(0.8), vy: 2 + Math.random() * 2, vz: rnd(0.8), life: 1.5, size: 0.03, c: [4, 1.5, 0.3] }); if (s > 0.8 && Math.random() < 0.12) this.smoke(e.x, e.y + 1.5 * s, e.z, 1, 1.2 * s, [0.05, 0.05, 0.05], 4, 1.5, 0.35); }
        else if (e.k === 'smoke') this.smoke(e.x, e.y, e.z, 1, 2 * s, e.c || [0.06, 0.06, 0.06], 6, 2, 0.4);
        else if (e.k === 'steam') this.smoke(e.x, e.y, e.z, 1, 1 * s, e.c || [0.5, 0.55, 0.6], 3, e.rise ?? 1, 0.18);
        else if (e.k === 'motes') this.p({ x: e.x + rnd(e.r || 2), y: e.y + Math.random() * 2, z: e.z + rnd(e.r || 2), vx: rnd(0.3), vy: 0.4 + Math.random() * 0.6, vz: rnd(0.3), life: 2 + Math.random() * 2, size: 0.06 * s, c: e.c || [1, 2, 3] });
      }
    }
    const W = this.weather;
    if (W) {
      W.acc = (W.acc || 0) + dt * W.rate * this.q;
      while (W.acc > 1) {
        W.acc--; const x = focus.x + rnd(22), z = focus.z + rnd(22) - 6;
        if (W.k === 'rain') this.p({ x, y: 14, z, vx: 2, vy: -26, life: 0.55, size: 0.012, c: [0.5, 0.55, 0.65], a: 0.5, shape: 2, stretch: 0.02 });
        else if (W.k === 'snow') this.p({ x, y: 4 + Math.random() * 8, z, vx: (W.wind || 1) + rnd(0.5), vy: -1.5 - Math.random(), vz: rnd(0.5), life: 5, size: 0.035 + Math.random() * 0.03, c: [0.9, 0.95, 1], a: 0.8, shape: 5, add: false });
        else if (W.k === 'ember') this.p({ x, y: Math.random() * 3, z, vx: 1 + rnd(), vy: 1 + Math.random() * 1.5, vz: rnd(), life: 4, size: 0.035, c: W.c || [4, 1.4, 0.3] });
        else if (W.k === 'ash') this.p({ x, y: 2 + Math.random() * 8, z, vx: 1.5 + rnd(), vy: -0.6, vz: rnd(0.5), life: 6, size: 0.04, c: [0.15, 0.14, 0.13], a: 0.8, shape: 5, add: false });
        else if (W.k === 'mote') this.p({ x, y: Math.random() * 5, z, vx: rnd(0.3), vy: rnd(0.2) + 0.1, vz: rnd(0.3), life: 5, size: 0.03 + Math.random() * 0.03, c: W.c || [1, 0.9, 0.7], a: 0.7 });
        else if (W.k === 'mist') this.p({ x: focus.x + rnd(30), y: 0.8, z: focus.z + rnd(25) - 8, vx: 0.6, life: 9, size: 5, grow: 0.3, c: W.c || [0.4, 0.42, 0.45], a: W.a || 0.12, shape: 1, add: false });
      }
    }
    let j = 0;
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i]; p.t += dt; if (p.t >= p.life) continue;
      const dr = p.drag ? Math.exp(-p.drag * dt) : 1; p.vx *= dr; p.vy = p.vy * dr - p.grav * dt; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size = Math.max(0.001, p.size + p.grow * dt);
      const u = p.t / p.life, fade = p.heat ? Math.min(1, u * 14) * (1 - u * u) * 0.92 : p.shape === 1 || p.shape === 5 || p.life > 2 ? Math.min(1, u * 5) * (1 - u) : 1 - u * u;
      (p.add ? this.add : this.alpha).push(p.x, p.y, p.z, p.size, p.c[0], p.c[1], p.c[2], p.a * fade, p.shape, p.seed, p.stretch ? p.vx : p.still ? 0 : p.rot + p.t * 0.3, p.heat ? Math.max(0, 1.1 - u * 1.6) : p.vy, p.vz, p.stretch);
      this.parts[j++] = p;
    }
    this.parts.length = j;
    this.beams = this.beams.filter(b => (b.t += dt) < b.life);
    for (const b of this.beams) {
      const k = 1 - b.t / b.life, g = b.w > 0.15 ? 1.6 : 4, c = [b.c[0] * g, b.c[1] * g, b.c[2] * g];
      const seg = (a, e, w) => { const dx = e[0] - a[0], dy = e[1] - a[1], dz = e[2] - a[2], L = Math.hypot(dx, dy, dz); this.streak((a[0] + e[0]) / 2, (a[1] + e[1]) / 2, (a[2] + e[2]) / 2, dx, dy, dz, w, L / 2 + w, c, k); this.streak((a[0] + e[0]) / 2, (a[1] + e[1]) / 2, (a[2] + e[2]) / 2, dx, dy, dz, w * 4, L / 2, b.c, k * (b.w > 0.15 ? 0.2 : 0.35)); };
      if (!b.jag && b.w > 0.15) {
        // a heavy beam, laid out in the world so it holds its shape in perspective
        const dx = b.b[0] - b.a[0], dy = b.b[1] - b.a[1], dz = b.b[2] - b.a[2], L = Math.hypot(dx, dy, dz) || 1, w = b.w * 1.5 * (0.4 + 0.6 * Math.min(1, k * 2));
        const e = this.eye || { x: focus.x, y: 6, z: focus.z + 8 }, al = Math.min(1, k * 1.5);
        this.rib.sweep(16, b.c, 1.3, -20 - b.t * 2.5, u => {
          const x = b.a[0] + dx * u, y = b.a[1] + dy * u, z = b.a[2] + dz * u, ex = e.x - x, ey = e.y - y, ez = e.z - z;
          let sx = dy * ez - dz * ey, sy = dz * ex - dx * ez, sz = dx * ey - dy * ex; const m = w * (0.6 + 0.4 * Math.min(1, u * L / 2)) / (Math.hypot(sx, sy, sz) || 1);
          sx *= m; sy *= m; sz *= m;
          return [x - sx, y - sy, z - sz, x + sx, y + sy, z + sz, al * Math.min(1, (1 - u) * L / 4)];
        }, L);
      } else if (!b.jag) seg(b.a, b.b, b.w);
      else {
        const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1], b.b[2] - b.a[2]), n = Math.max(3, Math.min(12, Math.round(L * 1.2))); let prev = b.a;
        for (let i = 1; i <= n; i++) { const t = i / n, m = i === n ? 0 : 0.35; const q = [0, 1, 2].map(a => b.a[a] + (b.b[a] - b.a[a]) * t + rnd(m)); seg(prev, q, b.w); prev = q; }
      }
    }
    for (const m of this.marks) this.dec.push(4, m.x, m.z, m.r, m.r, m.s, m.c, m.a, m.s, 0.03);
    this.add.flush(); this.alpha.flush(); this.dec.flush(); this.rib.flush();
    this.add.n = this.alpha.n = this.dec.n = 0;
  }
}
export { SHAPES };

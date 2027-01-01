// Pooled particles, ground decals and beams. All instanced quads.
import * as THREE from 'three';
import { U } from './gfx.js';
import { F } from './tuning.js';

const OUT = `uniform float uOut, uExposure; vec4 outC(vec3 c,float a){ c=max(c,0.); a=clamp(a,0.,1.); if(uOut>.5){ c*=uExposure; c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.); c=pow(c,vec3(1./2.2)); } return vec4(c,a); }`;

function quads(cap, attrs) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = {};
  for (const k of attrs) { A[k] = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, A[k]); }
  g.instanceCount = 0;
  return { g, A };
}
function upload(sys, n) {
  sys.g.instanceCount = n; sys.mesh.visible = n > 0;
  if (n) for (const k in sys.A) { const a = sys.A[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
}

// shape: 0 glow, 1 smoke, 2 spark streak, 3 ring, 4 hard dot, 5 leaf/flake
class Particles {
  constructor(scene, cap, additive) {
    Object.assign(this, quads(cap, ['iP', 'iC', 'iV']));
    this.cap = cap; this.list = []; this.free = [];
    const mat = new THREE.ShaderMaterial({
      uniforms: { uOut: U.uOut, uExposure: U.uExposure, uNoise: U.uNoise, uSun: U.uSun, uSky: U.uSky },
      defines: additive ? { ADD: 1 } : {},
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute vec4 iP,iC,iV; varying vec2 vQ; varying vec4 vC; varying vec2 vS;
      void main(){ vQ=position.xy; vC=iC; vS=vec2(iV.w, fract(iP.x*.37+iP.z*.11));
        vec4 mv=viewMatrix*vec4(iP.xyz,1.);
        vec2 o=position.xy*iP.w;
        if(iV.w>1.5&&iV.w<2.5){ vec2 d=(viewMatrix*vec4(iV.xyz,0.)).xy; float l=length(d); d=l>1e-4?d/l:vec2(1,0); o=d*position.x*(iP.w+l*.5)+vec2(-d.y,d.x)*position.y*iP.w; vS.y=0.; }
        else { float a=iV.x; o=mat2(cos(a),sin(a),-sin(a),cos(a))*o; vS.y=iV.y; }
        mv.xy+=o; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: OUT + `uniform sampler2D uNoise; uniform vec3 uSun,uSky; varying vec2 vQ; varying vec4 vC; varying vec2 vS;
      void main(){ float r=length(vQ); if(r>1.) discard; float a; vec3 c=vC.rgb; float s=vS.x;
        if(s<.5){ a=1.-r; a=a*a; c*=1.+a; }
        else if(s<1.5){ float n=texture2D(uNoise,vQ*.22+vS.y).r*.6+texture2D(uNoise,vQ*.4+vS.y*1.7).g*.4; a=smoothstep(1.,.1,r+(n-.5)*.6)*smoothstep(1.,.7,r); c*= (uSky*.8+uSun*.35)*(.75+.45*(vQ.y*.5+.5)+ (n-.5)*.5); }
        else if(s<2.5){ a=smoothstep(1.,0.,abs(vQ.y))*smoothstep(1.,.3,abs(vQ.x)); }
        else if(s<3.5){ a=smoothstep(.18,0.,abs(r-.8)); }
        else if(s<4.5){ a=smoothstep(1.,.35,r); }
        else { a=smoothstep(1.,.6,length(vQ*vec2(1.,2.2))); }
        #ifdef ADD
        gl_FragColor=outC(c*a*vC.a,1.);
        #else
        gl_FragColor=outC(c,a*vC.a);
        #endif
      }`,
    });
    this.mesh = new THREE.Mesh(this.g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 6 : 5;
    scene.add(this.mesh);
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, c, a = 1, shape = 0, drag = 0, grav = 0) {
    if (this.list.length >= this.cap) return null;
    const p = this.free.pop() || {};
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.t = 0; p.life = life; p.s0 = s0; p.s1 = s1;
    p.r = c.r; p.g = c.g; p.b = c.b; p.a = a; p.shape = shape; p.drag = drag; p.grav = grav; p.rot = Math.random() * 6.28; p.seed = Math.random(); p.fadeIn = 0;
    this.list.push(p); return p;
  }
  update(dt) {
    const P = this.A.iP.array, C = this.A.iC.array, V = this.A.iV.array, L = this.list;
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.t += dt;
      if (p.t >= p.life) { this.free.push(p); continue; }
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
      p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      L[n] = p;
      const u = p.t / p.life, o = n * 4;
      P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; P[o + 3] = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u));
      C[o] = p.r; C[o + 1] = p.g; C[o + 2] = p.b;
      C[o + 3] = p.a * (p.shape === 1 || p.fadeIn ? Math.min(1, u * 6) * (1 - u) : 1 - u * u);
      if (p.shape === 2) { V[o] = p.vx * 0.06; V[o + 1] = p.vy * 0.06; V[o + 2] = p.vz * 0.06; } else { V[o] = p.rot + (p.shape === 1 ? p.t * 0.5 : p.shape === 5 ? p.t * 6 : 0); V[o + 1] = p.seed; V[o + 2] = 0; }
      V[o + 3] = p.shape; n++;
    }
    L.length = n;
    upload(this, n);
  }
  clear() { this.free.push(...this.list); this.list.length = 0; }
}

// Ground decals, refilled per frame. shape: 0 ring, 1 disc, 2 dashed ring, 3 arc progress, 4 scorch, 5 swirl, 6 arrow lane, 7 telegraph, 8 square-ish select, 9 soft blob, 10 chevrons, 11 runes
export const DS = { ring: 0, disc: 1, dash: 2, arc: 3, scorch: 4, swirl: 5, lane: 6, tele: 7, bracket: 8, blob: 9, beamline: 10, rune: 11 };
class Decals {
  constructor(scene, cap, additive) {
    Object.assign(this, quads(cap, ['iP', 'iC', 'iD']));
    this.cap = cap; this.n = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uOut: U.uOut, uExposure: U.uExposure, uNoise: U.uNoise, uTime: U.uTime },
      defines: additive ? { ADD: 1 } : {}, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: `attribute vec4 iP,iC,iD; varying vec2 vQ; varying vec4 vC; varying vec4 vD; varying float vAsp;
      void main(){ vQ=position.xy; vC=iC; vD=iD; float len=iP.w, wid=iD.w>0.?iD.w:iP.w; vAsp=len/wid;
        vec2 o=vec2(position.x*len,position.y*wid); float c=cos(iD.z),s=sin(iD.z);
        vec3 w=iP.xyz+vec3(o.x*c-o.y*s,0.,o.x*s+o.y*c); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: OUT + `uniform sampler2D uNoise; uniform float uTime; varying vec2 vQ; varying vec4 vC; varying vec4 vD; varying float vAsp;
      void main(){ float r=length(vQ), s=vD.x, k=vD.y, a=0.; float ang=atan(vQ.y,vQ.x)/6.28318+.5; vec3 c=vC.rgb;
        if(s>5.5&&s<6.5){ // lane
          float e=abs(vQ.y); float edge=smoothstep(.12,0.,abs(e-.92)); float x=(vQ.x*.5+.5);
          float ch=fract(x*vAsp*.5-uTime*1.5+e*.5); a=edge+step(.6,ch)*.35*step(e,.85)+.12; a*=smoothstep(1.,.97,abs(vQ.x)); if(k>0.) a+=step(x,k)*.25; }
        else if(s>9.5&&s<10.5){ float e=abs(vQ.y); a=smoothstep(1.,.2,e)*(.5+.5*step(.5,fract((vQ.x*.5+.5)*vAsp*.25-uTime))); }
        else { if(r>1.) discard;
          float w=k>0.?k:.08;
          if(s<.5) a=smoothstep(w,w*.4,abs(r-1.+w));
          else if(s<1.5) a=(.25+.5*r*r)*smoothstep(1.,.96,r)+smoothstep(.05,0.,abs(r-.96));
          else if(s<2.5) a=smoothstep(w,w*.4,abs(r-1.+w))*step(.45,fract(ang*24.+uTime*.3));
          else if(s<3.5){ float ring=smoothstep(.09,.05,abs(r-.88)); a=ring*(ang<k?1.:.18); }
          else if(s<4.5){ float n=texture2D(uNoise,vQ*.4+k).r; a=smoothstep(1.,.2,r+(n-.5)*.8); }
          else if(s<5.5){ float sw=sin(ang*6.28318*5.+r*14.-uTime*7.); float n=texture2D(uNoise,vec2(ang*2.+r-uTime*.3,r*.5)).g; a=(smoothstep(.2,1.,sw)*.6+n*.6)*smoothstep(1.,.7,r)+smoothstep(.06,0.,abs(r-.95)); c*=.4+r; }
          else if(s<7.5){ a=smoothstep(.05,.02,abs(r-.96))+step(r,k)*.35+.12+smoothstep(.04,0.,abs(r-k))*.8; a*=.8+.2*sin(uTime*20.); }
          else if(s<8.5){ a=smoothstep(.1,.05,abs(r-.9))*step(.35,abs(fract(ang*4.)-.5)*2.); }
          else if(s<9.5) a=smoothstep(1.,.1,r);
          else { float rr=smoothstep(.04,.0,abs(r-.95))+smoothstep(.03,0.,abs(r-.7)); float tk=step(.7,fract(ang*32.-uTime*.2))*step(.74,r)*step(r,.9); float n=texture2D(uNoise,vQ*.5+uTime*.05).b; a=rr+tk*.7+n*.5*smoothstep(1.,.3,r)+.15*(1.-r); }
        }
        a=clamp(a,0.,1.5)*vC.a;
        #ifdef ADD
        if(uOut>.5){ vec3 o=max(c*a,0.); o/=max(1.,max(o.r,max(o.g,o.b))*1.1); gl_FragColor=vec4(pow(o,vec3(.6))*.85,1.); } else gl_FragColor=vec4(max(c*a,0.),1.);
        #else
        gl_FragColor=outC(c,min(a,1.));
        #endif
      }`,
    });
    this.mesh = new THREE.Mesh(this.g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 3 : 2;
    scene.add(this.mesh);
  }
  add(shape, x, y, z, r, c, a = 1, k = 0, rot = 0, wid = 0, i = 1) {
    if (this.n >= this.cap) return;
    const o = this.n++ * 4, P = this.A.iP.array, C = this.A.iC.array, D = this.A.iD.array;
    P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = r; C[o] = c.r * i; C[o + 1] = c.g * i; C[o + 2] = c.b * i; C[o + 3] = a; D[o] = shape; D[o + 1] = k; D[o + 2] = rot; D[o + 3] = wid;
  }
  line(shape, x1, z1, x2, z2, y, wid, c, a = 1, k = 0, i = 1) {
    const dx = x2 - x1, dz = z2 - z1;
    this.add(shape, (x1 + x2) / 2, y, (z1 + z2) / 2, Math.hypot(dx, dz) / 2, c, a, k, Math.atan2(dz, dx), wid, i);
  }
  flush() { upload(this, this.n); this.n = 0; }
}

// Camera-facing ribbons between two points.
class Beams {
  constructor(scene, cap = 400) {
    Object.assign(this, quads(cap, ['iA', 'iB', 'iC']));
    this.cap = cap; this.n = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uOut: U.uOut, uExposure: U.uExposure }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 iA,iB,iC; varying vec2 vQ; varying vec4 vC; varying float vT;
      void main(){ vQ=position.xy; vC=iC; vT=iB.w; float t=position.x*.5+.5; vec3 p=mix(iA.xyz,iB.xyz,t); vec3 d=normalize(iB.xyz-iA.xyz+1e-5);
        vec3 s=normalize(cross(d,normalize(cameraPosition-p))); p+=s*position.y*iA.w; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: OUT + `varying vec2 vQ; varying vec4 vC; varying float vT;
      void main(){ float e=clamp(1.-abs(vQ.y),0.,1.); float core=pow(e,6.); float a=e*e; float t=clamp(vQ.x*.5+.5,0.,1.); a*=mix(1.,t,vT); gl_FragColor=outC((vC.rgb*a+vec3(core)*a*.8)*vC.a,1.); }`,
    });
    this.mesh = new THREE.Mesh(this.g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
    scene.add(this.mesh);
  }
  add(ax, ay, az, bx, by, bz, w, c, a = 1, taper = 0, i = 1) {
    if (this.n >= this.cap) return;
    const o = this.n++ * 4, A = this.A.iA.array, B = this.A.iB.array, C = this.A.iC.array;
    A[o] = ax; A[o + 1] = ay; A[o + 2] = az; A[o + 3] = w; B[o] = bx; B[o + 1] = by; B[o + 2] = bz; B[o + 3] = taper; C[o] = c.r * i; C[o + 1] = c.g * i; C[o + 2] = c.b * i; C[o + 3] = a;
  }
  bolt(ax, ay, az, bx, by, bz, w, c, a, R, segs = 6, jit = 0.5) {
    let px = ax, py = ay, pz = az;
    for (let i = 1; i <= segs; i++) {
      const t = i / segs, j = i === segs ? 0 : jit;
      const x = ax + (bx - ax) * t + (R() - 0.5) * j * 2, y = ay + (by - ay) * t + (R() - 0.5) * j * 2, z = az + (bz - az) * t + (R() - 0.5) * j * 2;
      this.add(px, py, pz, x, y, z, w, c, a, 0, 2); px = x; py = y; pz = z;
    }
  }
  flush() { upload(this, this.n); this.n = 0; }
}

export class Fx {
  constructor(scene, scale = 1, max = 2400) {
    this.scale = scale;
    const cap = Math.floor(max * Math.max(0.4, scale));
    this.glow = new Particles(scene, cap, true);
    this.smoke = new Particles(scene, Math.floor(cap / 2), false);
    this.dec = new Decals(scene, 700, false);
    this.lit = new Decals(scene, 500, true);
    this.beams = new Beams(scene, 900);
    this.rand = Math.random;
  }
  n(k) { if (!F.on.particles) return 0; const v = k * this.scale; return Math.floor(v) + (this.rand() < v % 1 ? 1 : 0); }
  burst(x, y, z, c, k = 10, sp = 6, life = 0.4, size = 0.12, grav = 9) {
    const R = this.rand;
    for (let i = this.n(k); i > 0; i--) {
      const a = R() * 6.283, u = R() * 0.9 + 0.1, s = sp * (0.4 + R() * 0.8);
      this.glow.add(x, y, z, Math.cos(a) * s * (1 - u * 0.5), u * s, Math.sin(a) * s * (1 - u * 0.5), life * (0.5 + R() * 0.7), size, size * 0.3, c, 1, 2, 1.5, grav);
    }
  }
  puff(x, y, z, c, k = 5, sp = 2, life = 1, size = 0.8, a = 0.5, rise = 1) {
    const R = this.rand;
    for (let i = this.n(k); i > 0; i--) {
      const an = R() * 6.283, s = sp * (0.3 + R());
      this.smoke.add(x + (R() - 0.5) * size * 0.5, y, z + (R() - 0.5) * size * 0.5, Math.cos(an) * s, rise * (0.5 + R()), Math.sin(an) * s, life * (0.6 + R() * 0.6), size * 0.5, size * (1.2 + R() * 0.6), c, a, 1, 2.5, 0);
    }
  }
  flash(x, y, z, c, size = 1, life = 0.15, a = 1) { this.glow.add(x, y, z, 0, 0, 0, life, size, size * 1.3, c, a, 0); }
  update(dt) { this.glow.update(dt); this.smoke.update(dt); }
  flush() { this.dec.flush(); this.lit.flush(); this.beams.flush(); }
  clear() { this.glow.clear(); this.smoke.clear(); }
}

// Destruction in vacuum: fireballs, molten blooms, shock fronts, sparks, cooling fragments and vapour.
import * as THREE from '../../gfx/three.js';
import { tex } from '../../gfx/assets.js';
import { U, noiseTexture } from '../../gfx/materials.js';
import { HULL, BLASTS, HEAT_GLSL } from './hull.js';

const MAPS = {};
export async function loadBattle() {
  const o = { srgb: false, repeat: false };
  [MAPS.blast, MAPS.burst, MAPS.vapour] = await Promise.all([tex('space/blast.webp', o), tex('space/burst.webp', o), tex('space/vapour.webp', o)]);
}
export const battleReady = () => !!MAPS.blast;

const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const LIGHT = { uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunK: { value: new THREE.Color(1, 1, 1) }, uAmbK: { value: new THREE.Color(0.05, 0.05, 0.06) }, uPix: { value: 0.002 } };
export { LIGHT };

function quads(max, names) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = {};
  for (const n of names) { A[n] = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, A[n]); }
  g.instanceCount = 0;
  return { g, A };
}
function upload(g, A, n) { g.instanceCount = n; for (const k in A) { const a = A[k]; a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * 4); a.needsUpdate = true; } }
function mesh(parent, g, mat, order) { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = order; m.userData.own = m.userData.ownMat = true; parent.add(m); return m; }

const BB_VERT = `attribute vec4 iP, iC, iD; uniform vec3 uSunD; uniform float uPix;
varying vec2 vQ; varying vec4 vC; varying vec4 vD; varying vec3 vL; varying vec3 vW; varying float vF;
void main(){ vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  float c=cos(iD.x), s=sin(iD.x); vec3 r=R*c+Up*s, u=Up*c-R*s, f=cross(R,Up);
  vec3 toC=cameraPosition-iP.xyz; float d=length(toC);
  vF=smoothstep(iP.w*.4,iP.w*1.6,d);
  // lean the card toward the eye so that it wraps what it engulfs
  vW=iP.xyz+(r*position.x+u*position.y)*iP.w+toC/max(d,1e-3)*min(iP.w*.35,d*.5);
  vQ=position.xy; vC=iC; vD=iD; vL=vec3(dot(uSunD,r),dot(uSunD,u),dot(uSunD,f));
  gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const BB_HEAD = `uniform sampler2D tMap; uniform vec3 uSunK, uAmbK; uniform vec4 uBP[${BLASTS}]; uniform vec3 uBC[${BLASTS}];
varying vec2 vQ; varying vec4 vC; varying vec4 vD; varying vec3 vL; varying vec3 vW; varying float vF;
${HEAT_GLSL}
vec3 blastLight(vec3 p){ vec3 c=vec3(0.); for(int i=0;i<${BLASTS};i++){ if(uBC[i].r<=0.) continue; vec3 L=uBP[i].xyz-p; float k=uBP[i].w*uBP[i].w, d=dot(L,L); c+=uBC[i]*k/(d+k*.5)*(1.-smoothstep(16.*k,64.*k,d)); } return c; }`;

// iD: rotation, frame, heat, soot
const blastFrag = (rows) => BB_HEAD + `
vec3 fr(float f, vec2 uv){ return texture2D(tMap,(vec2(mod(f,8.),${rows - 1}.-floor(f/8.))+uv)/vec2(8.,${rows}.)).rgb; }
void main(){ vec2 uv=(vQ*.5+.5)*.97+.015; float f0=floor(vD.y); vec3 s=mix(fr(f0,uv),fr(min(f0+1.,floor(f0/32.)*32.+31.),uv),vD.y-f0);
  float a=s.b*vC.a*vF; if(a<.003) discard;
  float t=pow(s.r,1.3)*vD.z*(.7+.6*s.g);
  vec3 fire=blackbody(t)*vC.rgb;
  vec3 soot=vec3(.16,.13,.12)*(uSunK*s.g*s.g*.5+uAmbK+blastLight(vW)*.25)*(1.-clamp(t*2.5,0.,1.));
  float cover=a*mix(vD.w,.55,clamp(t*1.5,0.,1.));
  gl_FragColor=vec4(min(fire*a+soot*cover,vec3(40.)),cover); }`;
// iD: rotation, tile, inner heat, -
const vapourFrag = BB_HEAD + `
void main(){ vec2 uv=(vQ*.5+.5)*.97+.015; vec2 c=vec2(mod(vD.y,4.),3.-floor(vD.y/4.)); vec2 t=(c+uv)*.25;
  vec3 A=texture2D(tMap,t).rgb, B=texture2D(tMap,t-vec2(0.,.5)).rgb;
  float a=A.b*vC.a*vF; if(a<.003) discard;
  vec3 L2=vL*vL; float lit=(vL.x>0.?A.r:B.r)*L2.x+(vL.y>0.?A.g:B.g)*L2.y+(vL.z>0.?mix(A.r,A.g,.5)*.6+.3:B.b)*L2.z;
  vec3 col=vC.rgb*(uSunK*lit*lit*.22+uAmbK*(.4+.6*A.g)*.6+min(blastLight(vW),vec3(2.))*(.15+.5*(1.-A.b*.6)));
  float e=vD.z*(1.15-A.g)*(1.-B.r*.6)*smoothstep(.1,.8,A.b); col+=blackbody(e*.75)*1.6;
  gl_FragColor=vec4(col*a,a); }`;

class Cards {
  constructor(parent, max, map, frag, order) {
    this.max = max; this.list = [];
    ({ g: this.g, A: this.A } = quads(max, ['iP', 'iC', 'iD']));
    this.mesh = mesh(parent, this.g, new THREE.ShaderMaterial({ ...PREMUL, vertexShader: BB_VERT, fragmentShader: frag, uniforms: { ...LIGHT, uBP: HULL.uBP, uBC: HULL.uBC, tMap: { value: map } } }), order);
  }
  add(o) { if (this.list.length >= this.max) this.list.shift(); this.list.push(o); return o; }
  update(dt, cam) {
    const P = this.A.iP.array, C = this.A.iC.array, D = this.A.iD.array; let n = 0;
    const L = this.list = this.list.filter(o => (o.t += dt) < o.life);
    for (const o of L) o.d = (o.x - cam.x) ** 2 + (o.y - cam.y) ** 2 + (o.z - cam.z) ** 2;
    L.sort((a, b) => b.d - a.d);
    for (const o of L) {
      if (o.t < 0) continue;
      const u = o.t / o.life; o.x += (o.vx || 0) * dt; o.y += (o.vy || 0) * dt; o.z += (o.vz || 0) * dt;
      const e = o.ease ? 1 - (1 - u) * (1 - u) : u, i = n++ * 4;
      P[i] = o.x; P[i + 1] = o.y; P[i + 2] = o.z; P[i + 3] = o.s0 + (o.s1 - o.s0) * e;
      C[i] = o.c[0]; C[i + 1] = o.c[1]; C[i + 2] = o.c[2]; C[i + 3] = (o.a ?? 1) * Math.min(1, u / (o.fin || 0.02)) * Math.min(1, (1 - u) / (o.fout || 0.3));
      D[i] = o.rot + (o.spin || 0) * o.t; D[i + 1] = o.f0 !== undefined ? o.f0 + Math.min(30.99, (o.curve ? 1 - (1 - u) ** o.curve : u) * 31) : o.tile;
      D[i + 2] = o.heat * (o.cool ? Math.max(0, 1 - u * o.cool) : 1); D[i + 3] = o.soot ?? 0.8;
    }
    upload(this.g, this.A, n); this.mesh.visible = n > 0;
  }
}

// Sparks and molten droplets, flown entirely on the GPU.
class Sparks {
  constructor(parent, max) {
    this.max = max; this.i = 0; this.time = { value: 0 }; this.dirty = false;
    ({ g: this.g, A: this.A } = quads(max, ['iP', 'iV', 'iS']));
    this.A.iP.array.fill(-1e4);
    this.g.instanceCount = max;
    this.mesh = mesh(parent, this.g, new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { uT: this.time, uPix: LIGHT.uPix },
      vertexShader: `attribute vec4 iP, iV, iS; uniform float uT, uPix; varying vec2 vQ; varying vec3 vC; ${HEAT_GLSL}
        void main(){ float t=uT-iP.w, u=t/iV.w; vQ=position.xy;
          if(t<0.||u>1.){ gl_Position=vec4(2.,2.,2.,1.); vC=vec3(0.); return; }
          float k=iS.w, dr=k>0.?(1.-exp(-k*t))/k:t, sp=k>0.?exp(-k*t):1.;
          vec3 p=iP.xyz+iV.xyz*dr; vec3 v=iV.xyz*sp;
          float d=length(cameraPosition-p), w=max(iS.x,d*uPix*.8);
          vec3 tail=p-v*iS.z; vec3 ax=p-tail; vec3 sd=cross(ax,cameraPosition-p); float sl=length(sd); sd=sl>1e-6?sd/sl:vec3(1,0,0);
          vec3 q=mix(tail,p,position.y*.5+.5)+sd*position.x*w+normalize(ax+1e-5)*position.y*w;
          float temp=iS.y*(1.-u*.85); float fl=.75+.25*sin(t*23.+iP.x*7.+iV.y);
          vC=blackbody(temp)*(1.-u*u)*min(1.,iS.x/w+.25)*fl*1.4;
          gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,
      fragmentShader: 'varying vec2 vQ; varying vec3 vC; void main(){ float a=max(1.-abs(vQ.x),0.)*(.25+.75*(vQ.y*.5+.5)); gl_FragColor=vec4(vC*a,1.); }' }), 20);
  }
  add(x, y, z, vx, vy, vz, life, size, temp, stretch = 0.05, drag = 0.3, delay = 0) {
    const i = (this.i++ % this.max) * 4, P = this.A.iP.array, Vv = this.A.iV.array, S = this.A.iS.array;
    P[i] = x; P[i + 1] = y; P[i + 2] = z; P[i + 3] = this.time.value + delay; Vv[i] = vx; Vv[i + 1] = vy; Vv[i + 2] = vz; Vv[i + 3] = life; S[i] = size; S[i + 1] = temp; S[i + 2] = stretch; S[i + 3] = drag;
    this.dirty = true;
  }
  update(dt) { this.time.value += dt; if (this.dirty) { for (const k in this.A) this.A[k].needsUpdate = true; this.dirty = false; } this.mesh.visible = this.i > 0; }
}

// Additive sprites redrawn each frame. mode 0 glow, 1 flare, 2 plume, 3 shock front, 4 halo ring, 5 tracer.
class Sprites {
  constructor(parent, max) {
    this.max = max; this.n = 0;
    ({ g: this.g, A: this.A } = quads(max, ['iP', 'iX', 'iC', 'iD']));
    this.mesh = mesh(parent, this.g, new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { uPix: LIGHT.uPix, uTime: U.uTime, tNoise: { value: noiseTexture() } },
      vertexShader: `attribute vec4 iP, iX, iC, iD; uniform float uPix; varying vec2 vQ; varying vec4 vC; varying vec4 vD; varying float vE;
        void main(){ vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
          vec3 toC=cameraPosition-iP.xyz; float d=max(length(toC),1e-3); toC/=d; float s=iP.w; vC=iC; vD=iD; vQ=position.xy; vE=0.; vec3 w;
          float mn=d*uPix*1.5; if(s<mn){ vC.a*=max(s*s/(mn*mn),.2); s=mn; }
          if(iX.w>0.){ vec3 ax=iX.xyz, sd=cross(ax,toC); float sl=length(sd); sd=sl>1e-3?sd/sl:R; vE=abs(dot(ax,toC));
            float y=position.y*.5+.5; w=iP.xyz+ax*(y*iX.w-s*.3*(1.-y))+sd*position.x*s; }
          else if(iD.x>2.5&&iD.x<4.5&&dot(iX.xyz,iX.xyz)>.5){ vec3 n=iX.xyz, t=normalize(cross(n,abs(n.y)<.9?vec3(0,1,0):vec3(1,0,0))), b=cross(n,t); w=iP.xyz+(t*position.x+b*position.y)*s; }
          else w=iP.xyz+(R*position.x+Up*position.y)*s+toC*min(iD.w,d*.5);
          gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `uniform float uTime; uniform sampler2D tNoise; varying vec2 vQ; varying vec4 vC; varying vec4 vD; varying float vE;
        void main(){ float r=length(vQ), m=vD.x; vec3 c=vC.rgb, o; float edge=smoothstep(1.,.75,r);
          if(m<.5) o=c*(exp(-r*r*14.)+exp(-r*4.)*.25)*edge;
          else if(m<1.5){ float an=atan(vQ.y,vQ.x); float rays=texture2D(tNoise,vec2(an*.8+vD.y,.3)).g; rays=pow(rays,3.)*exp(-r*5.)*.5;
            o=c*(exp(-r*r*60.)*3.+exp(-r*r*8.)*.5+exp(-r*3.)*.15+rays*1.2+exp(-abs(vQ.y)*60.)*exp(-abs(vQ.x)*2.5)*.8)*edge; }
          else if(m<2.5){ float t=vQ.y*.5+.5; float x=vQ.x/(1.-t*.55);
            float nz=texture2D(tNoise,vec2(vQ.x*.25+vD.y,t*.7-uTime*2.6)).g;
            float body=exp(-x*x*6.)*pow(1.-t,1.8)*smoothstep(0.,.08,t), core=exp(-x*x*28.)*exp(-t*5.)*smoothstep(0.,.05,t);
            float dia=.8+.2*sin(t*40.-uTime*8.);
            o=(c*body*(.65+.7*nz)*.8+mix(c,vec3(max(c.r,max(c.g,c.b))),.7)*core*1.3*dia)*smoothstep(1.,.7,abs(vQ.x))*(1.-smoothstep(.93,1.,vE)); }
          else if(m<3.5){ float an=atan(vQ.y,vQ.x); float nz=texture2D(tNoise,vec2(an*1.3+vD.y,r*.6)).r*.6+texture2D(tNoise,vec2(an*4.+vD.y,r*1.5-vD.z)).g*.4;
            float e=(r-.82)/(.05+.1*vD.z); float ring=exp(-e*e)*smoothstep(.4,.8,nz)*1.2;
            o=c*ring*smoothstep(1.,.93,r); }
          else if(m<4.5){ float e=(r-.75)/(.06+.12*vD.z); o=c*(exp(-e*e)+exp(-abs(e)*.25)*.2)*smoothstep(1.,.9,r); }
          else { float t=vQ.y*.5+.5, x=vQ.x; o=(c*exp(-x*x*8.)*.6+mix(c,vec3(max(c.r,max(c.g,c.b))),.6)*exp(-x*x*60.))*t*t*smoothstep(1.,.9,t); }
          gl_FragColor=vec4(o*vC.a,1.); }` }), 21);
  }
  add(mode, x, y, z, s, r, g, b, a = 1, ax = 0, ay = 0, az = 0, len = 0, seed = 0, k = 0, push = 0) {
    if (this.n >= this.max) return;
    const i = this.n++ * 4, P = this.A.iP.array, X = this.A.iX.array, C = this.A.iC.array, D = this.A.iD.array;
    P[i] = x; P[i + 1] = y; P[i + 2] = z; P[i + 3] = s; X[i] = ax; X[i + 1] = ay; X[i + 2] = az; X[i + 3] = len; C[i] = r; C[i + 1] = g; C[i + 2] = b; C[i + 3] = a; D[i] = mode; D[i + 1] = seed; D[i + 2] = k; D[i + 3] = push;
  }
  flush() { upload(this.g, this.A, this.n); this.mesh.visible = this.n > 0; this.n = 0; }
}

// Tumbling fragments of hull that glow and cool.
function chunkGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const h = Math.sin(v.x * 12.9 + v.y * 78.2 + v.z * 37.7) * 43758.5, k = 0.6 + 0.6 * (h - Math.floor(h));
    p.setXYZ(i, v.x * k * 1.5, v.y * k * 0.45, v.z * k);
  }
  g.computeVertexNormals(); return g;
}
class Chunks {
  constructor(parent, max) {
    this.max = max; this.list = [];
    const g = chunkGeometry();
    this.H = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iHeat', this.H);
    const mat = new THREE.ShaderMaterial({ uniforms: { ...LIGHT, uBP: HULL.uBP, uBC: HULL.uBC, tNoise: { value: noiseTexture() } },
      vertexShader: `attribute float iHeat; varying vec3 vN, vW, vO; varying float vH; void main(){ vO=position; vH=iHeat; vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(instanceMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform vec3 uSunD,uSunK,uAmbK; uniform vec4 uBP[${BLASTS}]; uniform vec3 uBC[${BLASTS}]; uniform sampler2D tNoise; varying vec3 vN,vW,vO; varying float vH; ${HEAT_GLSL}
        void main(){ vec3 n=normalize(vN); float nz=texture2D(tNoise,vO.xz*.4+vO.y*.3).r; vec3 alb=vec3(.22,.21,.2)*(.5+nz);
          vec3 c=alb*(uSunK*max(dot(n,uSunD),0.)*.32+uAmbK);
          for(int i=0;i<3;i++){ if(uBC[i].r<=0.) continue; vec3 L=uBP[i].xyz-vW; float d=length(L), k=uBP[i].w*uBP[i].w; c+=alb*uBC[i]*k/(d*d+k*.5)*max(dot(n,L/d),0.); }
          c+=blackbody(vH*(.4+1.1*nz)); gl_FragColor=vec4(c,1.); }` });
    this.mesh = new THREE.InstancedMesh(g, mat, max); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.userData.own = this.mesh.userData.ownMat = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(this.mesh);
  }
  add(o) { if (this.list.length >= this.max) this.list.shift(); this.list.push(o); }
  update(dt) {
    let n = 0;
    this.list = this.list.filter(o => (o.t += dt) < o.life);
    for (const o of this.list) {
      if (o.t < 0) continue;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      const u = o.t / o.life, s = o.s * Math.min(1, (1 - u) * 5);
      E.set(o.a + o.t * o.w, o.a * 2 + o.t * o.w * 0.7, o.a * 3); Q.setFromEuler(E); M.compose(P.set(o.x, o.y, o.z), Q, S.setScalar(s));
      this.mesh.setMatrixAt(n, M); this.H.array[n++] = o.heat * Math.max(0, 1 - u * 1.6);
    }
    this.mesh.count = n; this.mesh.visible = n > 0; if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.H.needsUpdate = true; }
  }
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), D = new THREE.Vector3();
const R = () => Math.random(), rr = (a, b) => a + (b - a) * R();
const ball = () => D.set(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).normalize();

export class Battle {
  constructor(v) {
    this.v = v; const q = v.R.q, k = this.k = Math.max(0.3, Math.min(1.2, q.fx));
    this.root = new THREE.Group(); v.root.add(this.root);
    this.vapour = new Cards(this.root, Math.round(220 * Math.max(0.5, k)), MAPS.vapour, vapourFrag, 12);
    this.fire = new Cards(this.root, Math.round(120 * Math.max(0.5, k)), MAPS.blast, blastFrag(8), 14);
    this.burst = new Cards(this.root, Math.round(60 * Math.max(0.5, k)), MAPS.burst, blastFrag(4), 15);
    this.sparks = new Sparks(this.root, Math.round(9000 * k));
    this.chunks = new Chunks(this.root, Math.round(500 * k));
    this.sp = new Sprites(this.root, Math.round(5000 * Math.max(0.5, k)));
    this.live = []; this.lights = []; this.later = []; this.queue = [];
  }
  after(t, f) { this.later.push({ t, f }); }
  get flash() { return 0.35 + 0.65 * (this.v.opts.flash ?? 1); }
  // How large something looks, to spend less on the distance.
  near(x, y, z, s) { const c = this.v.R.cam.position; return s / Math.max(1, Math.hypot(x - c.x, y - c.y, z - c.z)); }

  glow(x, y, z, s, color, i = 1, push = 0) { C.set(color); this.sp.add(0, x, y, z, s, C.r * i, C.g * i, C.b * i, 1, 0, 0, 0, 0, 0, 0, push); }
  flare(x, y, z, s, color, i = 1, seed = 0, push = 0) { C.set(color); this.sp.add(1, x, y, z, s, C.r * i, C.g * i, C.b * i, 1, 0, 0, 0, 0, seed, 0, push); }
  plume(x, y, z, dx, dy, dz, len, w, color, i = 1, seed = 0) { C.set(color); this.sp.add(2, x, y, z, w, C.r * i, C.g * i, C.b * i, 1, dx, dy, dz, len, seed); }
  tracer(x, y, z, dx, dy, dz, len, w, color, i = 1) { C.set(color); this.sp.add(5, x - dx * len, y - dy * len, z - dz * len, w, C.r * i, C.g * i, C.b * i, 1, dx, dy, dz, len); }
  ring(x, y, z, s, color, i, nx = 0, ny = 0, nz = 0, k = 0.3) { C.set(color); this.sp.add(4, x, y, z, s, C.r * i, C.g * i, C.b * i, 1, nx, ny, nz, 0, 0, k); }
  light(x, y, z, reach, c, life, delay = 0) { this.lights.push({ x, y, z, reach, c, life, t: -delay }); if (this.lights.length > 24) this.lights.shift(); }

  spray(x, y, z, n, speed, size, { life = 1.5, temp = 1, dir, cone = 1, stretch = 0.06, drag = 0.4, delay = 0, spread = 0 } = {}) {
    n = Math.ceil(n * this.k);
    for (let i = 0; i < n; i++) {
      ball(); if (dir) D.multiplyScalar(cone).add(dir).normalize();
      const sp = speed * (0.25 + R() * R() * 1.3 + 0.1);
      this.sparks.add(x + D.x * spread, y + D.y * spread, z + D.z * spread, D.x * sp, D.y * sp, D.z * sp, life * rr(0.4, 1.3), size * rr(0.5, 1.5), temp * rr(0.75, 1.15), stretch * rr(0.5, 1.5), drag, delay + R() * 0.08);
    }
  }
  debris(x, y, z, n, speed, size, { life = 6, heat = 0.8, delay = 0 } = {}) {
    n = Math.ceil(n * this.k);
    for (let i = 0; i < n; i++) { ball(); const sp = speed * rr(0.3, 1.2); this.chunks.add({ x, y, z, vx: D.x * sp, vy: D.y * sp, vz: D.z * sp, s: size * (0.25 + R() ** 3 * 1.5), t: -delay, life: life * rr(0.6, 1.2), heat: heat * rr(0.6, 1.2), a: R() * 6, w: rr(-2, 2) }); }
  }
  cloud(x, y, z, s, { life = 10, heat = 0.6, a = 0.5, c = [0.5, 0.45, 0.42], delay = 0, grow = 1.8, drift = 0.05, tile } = {}) {
    ball();
    return this.vapour.add({ x, y, z, vx: D.x * s * drift, vy: D.y * s * drift, vz: D.z * s * drift, s0: s, s1: s * grow, ease: true, t: -delay, life, c, a, rot: R() * 6.28, spin: rr(-0.05, 0.05), tile: tile ?? Math.floor(R() * 8), heat, cool: 1.3, fin: 0.15, fout: 0.5 });
  }

  // The end of a warship. s is about half its length.
  detonate(p, s, { dir, lod = 1 } = {}) {
    const { x, y, z } = p, look = this.near(x, y, z, s), fl = this.flash;
    const q = lod * (look > 0.06 ? 1 : look > 0.025 ? 0.5 : 0.2);
    // white flash and the fusion fireball
    this.live.push({ k: 1, x, y, z, s: s * 3, t: 0, life: 0.4, c: [1, 0.85, 0.7], i: 1.3 * fl, seed: R() });
    this.live.push({ k: 0, x, y, z, s: s * 3.5, t: 0, life: 1.6, c: [1, 0.55, 0.25], i: 0.35 * fl });
    this.fire.add({ x, y, z, s0: s * 1.9, s1: s * 2.5, t: 0, life: 2.4, f0: 0, curve: 1.5, c: [1.0, 0.95, 0.95], heat: 1.15, soot: 0.5, rot: R() * 6.28, spin: rr(-0.2, 0.2), fout: 0.35 });
    if (q > 0.3) for (let i = 0; i < 2; i++) { ball(); this.fire.add({ x: x + D.x * s * 0.6, y: y + D.y * s * 0.6, z: z + D.z * s * 0.6, s0: s * 1.1, s1: s * 1.7, t: -rr(0.1, 0.4), life: 1.8, f0: 0, curve: 1.4, c: [0.8, 0.75, 0.7], heat: 1.0, soot: 0.6, rot: R() * 6.28 }); }
    // shock front
    const n = dir ? D.copy(dir) : ball(); n.y += 0.8; n.normalize();
    this.live.push({ k: 3, x, y, z, s: s * 4.5, t: 0, life: 1.1, c: [1, 0.6, 0.35], i: 0.3 * fl, n: [n.x, n.y, n.z], seed: R() });
    this.light(x, y, z, s * 2.2, [3 * fl, 1.9 * fl, 1.0 * fl], 2.6);
    this.light(x, y, z, s * 1.5, [1.6, 0.45, 0.1], 6, 1);
    // the molten hull blooms outward
    const d2 = 0.9;
    this.fire.add({ x, y, z, s0: s * 1.8, s1: s * 3.4, ease: true, t: -d2, life: 5.5, f0: 32, curve: 1.3, c: [1.1, 0.9, 0.8], heat: 0.95, soot: 0.85, rot: R() * 6.28, spin: rr(-0.08, 0.08), fin: 0.06, fout: 0.4 });
    this.spray(x, y, z, 160 * q, s * 4.5, s * 0.018, { life: 1.6, temp: 1.2, stretch: 0.08, drag: 0.8 });
    this.spray(x, y, z, 220 * q, s * 1.8, s * 0.03, { life: 5, temp: 0.85, stretch: 0.12, drag: 0.35, delay: d2, spread: s * 0.4 });
    if (q > 0.3) this.debris(x, y, z, 26 * q, s * 1.6, s * 0.09, { life: 9, delay: 0.3 });
    for (let i = 0; i < (q > 0.4 ? 2 : 1); i++) { ball(); this.cloud(x + D.x * s * 0.8, y + D.y * s * 0.6, z + D.z * s * 0.8, s * 1.4, { life: rr(9, 13), delay: 2.5 + i * 0.4, heat: 0.8, a: 0.4, tile: 4 + Math.floor(R() * 4) }); }
  }
  // A breach: the droplet goes in and comes out the far side.
  breach(p, dir, s) {
    const back = dir.clone().negate();
    this.live.push({ k: 1, x: p.x, y: p.y, z: p.z, s: s * 1.6, t: 0, life: 0.3, c: [1, 0.85, 0.7], i: 2 * this.flash, seed: R() });
    this.spray(p.x, p.y, p.z, 70, s * 5, s * 0.02, { life: 0.9, temp: 1.2, dir, cone: 0.5, stretch: 0.08, drag: 1 });
    this.spray(p.x, p.y, p.z, 30, s * 2.5, s * 0.02, { life: 0.7, temp: 1.1, dir: back, cone: 0.8, stretch: 0.08, drag: 1 });
    this.light(p.x, p.y, p.z, s * 1.2, [1.0, 0.35, 0.1], 1.4);
  }
  // A lesser blast: wreckage struck, a shell bursting.
  pop(p, s, color = 0xff8a30, big = false) {
    const { x, y, z } = p; C.set(color); const c = [0.5 + C.r * 0.8, 0.5 + C.g * 0.8, 0.5 + C.b * 0.8], L = big ? 1.8 : 1;
    this.live.push({ k: 1, x, y, z, s: s * 3.2, t: 0, life: 0.3 * L, c: [C.r * 0.5 + 0.5, C.g * 0.5 + 0.5, C.b * 0.5 + 0.5], i: 3 * this.flash, seed: R() });
    this.burst.add({ x, y, z, s0: s * 1.5, s1: s * 2.3, t: 0, life: 1.3 * L, f0: 0, curve: 1.4, c, heat: 1.2, soot: 0.7, rot: R() * 6.28, spin: rr(-0.4, 0.4) });
    if (big) this.live.push({ k: 3, x, y, z, s: s * 4, t: 0, life: 0.9, c, i: 1.2, n: [0, 0, 0], seed: R() });
    this.spray(x, y, z, big ? 120 : 50, s * 4, s * 0.03, { life: 1.1 * L, temp: 1.15, stretch: 0.08, drag: 1.2 });
    this.spray(x, y, z, big ? 60 : 20, s * 1.5, s * 0.04, { life: 2.5, temp: 0.8, stretch: 0.1, drag: 0.6 });
    this.debris(x, y, z, big ? 14 : 6, s * 2, s * 0.1, { life: 3 });
    this.light(x, y, z, s * 1.8, [c[0] * 2.5, c[1] * 1.8, c[2] * 1.2], 0.8 * L);
  }
  // A burning jet venting from a stricken hull.
  vent(x, y, z, s) {
    ball(); this.burst.add({ x, y, z, vx: D.x * s, vy: D.y * s, vz: D.z * s, s0: s * 0.8, s1: s * 1.8, t: 0, life: 1.4, f0: 0, c: [1, 0.9, 0.8], heat: 1, soot: 0.6, rot: R() * 6.28, fin: 0.1 });
  }

  update(dt) {
    const v = this.v, Rr = v.R, cam = Rr.cam;
    for (const a of this.queue) a.draw(a.dt, a.now); this.queue.length = 0;
    LIGHT.uSunD.value.copy(Rr.sunDir); LIGHT.uSunK.value.copy(Rr.sun.color).multiplyScalar(Rr.sun.intensity);
    LIGHT.uAmbK.value.copy(Rr.hemi.color).multiplyScalar(Rr.hemi.intensity * 0.25 + 0.03);
    LIGHT.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(200, Rr.h || 720);
    if (this.later.length) { const due = this.later.filter(l => (l.t -= dt) <= 0); this.later = this.later.filter(l => l.t > 0); for (const l of due) l.f(); }
    this.live = this.live.filter(o => (o.t += dt) < o.life);
    for (const o of this.live) {
      const u = o.t / o.life, f = (1 - u) * (1 - u), [r, g, b] = o.c;
      if (o.k === 3) { const e = 1 - (1 - u) ** 3; this.sp.add(3, o.x, o.y, o.z, o.s * (0.15 + 0.85 * e), r * o.i, g * o.i, b * o.i, f, o.n[0], o.n[1], o.n[2], 0, o.seed, u); }
      else this.sp.add(o.k, o.x, o.y, o.z, o.s * (o.k ? 0.6 + 0.6 * u : 0.7 + 0.5 * u), r * o.i, g * o.i, b * o.i, f * Math.min(1, u * 12 + 0.3), 0, 0, 0, 0, o.seed || 0, 0, o.s * 0.3);
    }
    this.lights = this.lights.filter(l => (l.t += dt) < l.life);
    const act = [];
    for (const l of this.lights) { if (l.t < 0) continue; const u = l.t / l.life; l.k = l.life > 1e4 ? 0.8 + 0.2 * Math.sin(l.t * 0.7 + l.x) : Math.min(1, u * 15) * (1 - u) ** 2; l.w = l.k * l.c[0] * this.near(l.x, l.y, l.z, l.reach); act.push(l); }
    act.sort((a, b) => b.w - a.w);
    for (let i = 0; i < BLASTS; i++) {
      const l = act[i];
      if (l) { HULL.uBP.value[i].set(l.x, l.y, l.z, l.reach); const cool = l.t / l.life; HULL.uBC.value[i].set(l.c[0] * l.k, l.c[1] * l.k * (1 - cool * 0.4), l.c[2] * l.k * (1 - cool * 0.6)); }
      else HULL.uBC.value[i].set(0, 0, 0);
    }
    this.vapour.update(dt, cam.position); this.fire.update(dt, cam.position); this.burst.update(dt, cam.position);
    this.sparks.update(dt); this.chunks.update(dt); this.sp.flush();
  }
}

// One set of battle effects per scene.
export function battle(v) {
  if (!battleReady() || !v.root) return null;
  if (v.battle?.root.parent !== v.root) v.battle = new Battle(v);
  return v.battle;
}

// Fine debris and embers that fill the space around the eye, wrapped in a box so the field never ends.
export function drift(v, { n = 1500, box = 600, size = 0.5, heat = 0.6, vel = [0, 0, 0], stretch = 0.05, gain = 1, cool = [0.5, 0.55, 0.6] } = {}) {
  n = Math.round(n * Math.max(0.3, v.R.q.fx));
  const { g, A } = quads(n, ['iS']); for (let i = 0; i < n * 4; i++) A.iS.array[i] = Math.random(); g.instanceCount = n;
  const u = { uBox: { value: box }, uVel: { value: new THREE.Vector3(...vel) }, uRel: { value: new THREE.Vector3() }, uK: { value: new THREE.Vector4(size, heat, stretch, gain) }, uCool: { value: new THREE.Vector3(...cool) }, uTime: U.uTime, uPix: LIGHT.uPix, uOff: { value: new THREE.Vector3() } };
  const m = mesh(v.root, g, new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: u,
    vertexShader: `attribute vec4 iS; uniform float uBox,uTime,uPix; uniform vec3 uVel,uRel,uCool,uOff; uniform vec4 uK; varying vec2 vQ; varying vec3 vC; ${HEAT_GLSL}
      void main(){ vQ=position.xy; float h=fract(iS.w*7.13), h2=fract(iS.w*91.7);
        vec3 own=(vec3(h,h2,fract(iS.w*37.1))-.5)*uBox*.02;
        vec3 p=iS.xyz*uBox+uOff*(.6+.8*h)+own*uTime; p=cameraPosition+mod(p-cameraPosition+uBox*.5,uBox)-uBox*.5;
        vec3 tc=cameraPosition-p; float d=length(tc);
        float s=uK.x*(.3+1.7*h2*h2), w=max(s,d*uPix*.7);
        vec3 vel=uVel+own-uRel; vec3 ax=vel*uK.z; vec3 sd=cross(ax+vec3(1e-3,2e-3,0.),tc); sd=normalize(sd+1e-6); vec3 up=normalize(cross(tc,sd));
        vec3 q=p+ax*(position.y*.5-.5)+sd*position.x*w+up*position.y*w;
        float fade=smoothstep(uBox*.5,uBox*.3,d)*smoothstep(uBox*.04,uBox*.15,d);
        float hot=step(1.-uK.y,h); float tw=.6+.4*sin(uTime*(1.+h2*4.)+iS.x*90.);
        vC=mix(uCool*.5*tw*tw,blackbody(.35+.5*h2)*(.7+.3*tw),hot)*fade*min(1.,s/w+.2)*uK.w;
        gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }` ,
    fragmentShader: 'varying vec2 vQ; varying vec3 vC; void main(){ float a=max(1.-length(vQ*vec2(1.,.8)),0.); gl_FragColor=vec4(vC*a,1.); }' }), 18);
  const last = new THREE.Vector3(); let init = false;
  m.userData.tick = dt => {
    const c = v.R.cam.position; u.uOff.value.addScaledVector(u.uVel.value, dt);
    if (init && dt > 1e-3) { P.subVectors(c, last).divideScalar(dt); if (P.length() < 3000) u.uRel.value.lerp(P, 1 - Math.exp(-10 * dt)); }
    if (dt > 1e-3 || !init) { last.copy(c); init = true; }
  };
  return m;
}

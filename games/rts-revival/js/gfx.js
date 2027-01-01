// Renderer: shared lighting, instanced model batches, terrain, water, post.
import * as THREE from 'three';
import { N, noise, rng, segDist, ROCK } from '../core/map.js';
import { R } from '../core/rules.js';
import { FOG } from '../core/sim.js';

export const THEMES = [
  { // tropical noon
    sun: [1.0, 0.92, 0.78], sunI: 2.0, sky: [0.55, 0.7, 1.0], skyI: 0.62, ground: [0.42, 0.36, 0.28], dir: [-0.62, 0.72, 0.3],
    grass: ['#4f7f3a', '#7d9443', '#3a6a48'], sand: ['#d2bb8c', '#b89c6c'], cliff: '#8a7f72', bed: '#b8a47c',
    shallow: [0.08, 0.6, 0.58], deep: [0.02, 0.17, 0.32], abyss: [0.01, 0.09, 0.2], horizon: [0.62, 0.8, 0.92], zenith: [0.2, 0.45, 0.8],
    fogTint: [0.32, 0.42, 0.58], exposure: 0.95, trees: ['palm:0', 'palm:1', 'tree:0', 'tree:1'], glowWater: [0, 0, 0],
  },
  { // ember dusk
    sun: [1.0, 0.72, 0.5], sunI: 2.1, sky: [0.62, 0.55, 0.85], skyI: 0.85, ground: [0.5, 0.3, 0.25], dir: [0.6, 0.62, 0.45],
    grass: ['#7d7a45', '#a08a4a', '#5f6a48'], sand: ['#a08a78', '#86705f'], cliff: '#4a4046', bed: '#6a5a58',
    shallow: [0.05, 0.42, 0.45], deep: [0.03, 0.1, 0.24], abyss: [0.02, 0.05, 0.14], horizon: [0.95, 0.55, 0.38], zenith: [0.16, 0.2, 0.45],
    fogTint: [0.4, 0.34, 0.55], exposure: 1.05, trees: ['acacia:0', 'acacia:1', 'tree:2', 'acacia:2'], glowWater: [0.0, 0.12, 0.16],
  },
  { // rime morning
    sun: [1.0, 0.95, 0.92], sunI: 1.7, sky: [0.6, 0.75, 1.0], skyI: 0.7, ground: [0.45, 0.5, 0.6], dir: [-0.45, 0.7, 0.55],
    grass: ['#c9d6e0', '#aebfcd', '#7d9690'], sand: ['#9aa6b0', '#8494a2'], cliff: '#66717f', bed: '#6f8494',
    shallow: [0.25, 0.65, 0.75], deep: [0.04, 0.2, 0.34], abyss: [0.02, 0.08, 0.18], horizon: [0.75, 0.85, 0.95], zenith: [0.3, 0.5, 0.78],
    fogTint: [0.36, 0.45, 0.62], exposure: 0.92, trees: ['pine:0', 'pine:1'], glowWater: [0, 0, 0],
  },
];

export const U = {
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() },
  uGround: { value: new THREE.Color() }, uFog: { value: null }, uFogTint: { value: new THREE.Color() }, uFogOn: { value: 1 },
  uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 }, uShadowPx: { value: 1 / 2048 },
  uNoise: { value: null }, uHeight: { value: null }, uTide: { value: 0 }, uHorizon: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() },
  uOut: { value: 0 }, uExposure: { value: 1 }, uHaze: { value: 0 },
};

const COMMON = `
uniform float uTime; uniform vec3 uSunDir, uSun, uSky, uGround, uFogTint, uHorizon, uZenith;
uniform sampler2D uFog, uShadow, uNoise, uHeight; uniform mat4 uShadowM; uniform float uShadowOn, uShadowPx, uFogOn, uTide, uOut, uExposure, uHaze;
const float MAPN = ${N}.0;
`;
const FRAG = COMMON + `
float shadowAt(vec3 w, float ndl){
  if(uShadowOn<.5) return 1.;
  vec4 p=uShadowM*vec4(w,1.); vec3 c=p.xyz/p.w*.5+.5;
  if(c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.) return 1.;
  float b=.0012+.002*(1.-ndl); float s=0.;
  #ifdef SOFT
  for(int i=0;i<4;i++){ vec2 o=vec2(i==0||i==3?-.8:.8,i<2?-.8:.8)*uShadowPx*1.3; s+=step(c.z-b,texture2D(uShadow,c.xy+o).r); }
  return s*.25;
  #else
  return step(c.z-b,texture2D(uShadow,c.xy).r);
  #endif
}
vec3 lightIt(vec3 alb, vec3 n, vec3 w, float sh){
  float d=dot(n,uSunDir); float dif=max(d,0.)*.85+max(d*.5+.5,0.)*.15;
  vec3 amb=mix(uGround,uSky,n.y*.5+.5);
  return alb*(amb+uSun*dif*sh);
}
vec3 fogIt(vec3 c, vec3 w){
  if(uFogOn<.01) return c;
  vec2 uv=clamp(w.xz/MAPN,0.,1.);
  vec2 f=texture2D(uFog,uv+(texture2D(uNoise,w.xz*.05).rg-.5)*.02).rg; // r visible, g explored
  float out_=length(max(abs(w.xz-MAPN*.5)-MAPN*.5,0.));
  float l=dot(c,vec3(.3,.59,.11));
  vec3 dim=mix(vec3(l),c,.35)*uFogTint*1.25;
  vec3 dark=mix(vec3(l)*.5,c*.4,.3)*uFogTint*.9+uFogTint*.02;
  vec3 r=mix(dark,dim,f.g); r=mix(r,c,f.r);
  r=mix(r,dim,smoothstep(0.,14.,out_));
  return mix(c,r,uFogOn);
}
vec3 haze(vec3 c, vec3 w){
  float d=length(w-cameraPosition);
  return mix(c,uHorizon,clamp(smoothstep(90.,420.,d)*.85+uHaze*smoothstep(30.,160.,d),0.,.92));
}
vec4 outC(vec3 c,float a){
  c=max(c,0.);
  if(uOut>.5){ c*=uExposure; c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.); c=pow(c,vec3(1./2.2)); }
  return vec4(c,a);
}
`;

const ANIMV = `
attribute vec3 color; attribute vec3 surf; attribute vec4 anim;
attribute vec4 iTeam; attribute vec4 iAnim; attribute vec4 iExt;
uniform float uTime;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void animate(inout vec3 p, inout vec3 n){
  float ch=anim.x; if(ch<.5) return;
  vec3 q=p-anim.yzw; float ph=iAnim.x, wk=iAnim.y, at=iAnim.z, sd=iExt.x;
  if(ch<2.5){ float s=sin(ph+(ch>1.5?3.14159:0.))*wk; mat2 r=rot(s*.6); q.xy=r*q.xy; n.xy=r*n.xy; q.y+=max(0.,cos(ph+(ch>1.5?3.14159:0.)))*wk*.08; }
  else if(ch<3.5||(ch>7.5&&ch<8.5)){ float a=ch<3.5?at:at; float sw=sin(a*3.14159); mat2 r=rot(-sw*.5+sin(ph)*wk*.15+ (ch>7.5? sw*1.4:0.)); q.xy=r*q.xy; n.xy=r*n.xy; q.x+=sw*.25; }
  else if(ch<4.5){ mat2 r=rot(uTime*1.6+sd*6.); q.xz=r*q.xz; n.xz=r*n.xz; }
  else if(ch<5.5){ q.y+=sin(uTime*2.6+sd*6.28)*.07*(1.+anim.z*.5); }
  else if(ch<6.5){ float d=length(q); q.z+=sin(uTime*7.-d*4.+sd*6.)*.12*d; q.y+=sin(uTime*5.+d*3.+sd)*.04*d; }
  else if(ch<7.5){ q.x-=sin(min(at*1.5,1.)*3.14159)*.22; }
  else if(ch<10.5){ float s=(ch<9.5?1.:-1.)*sin(uTime*28.+sd*6.)*.7; mat2 r=rot(s); q.zy=r*q.zy; n.zy=r*n.zy; }
  else { mat2 r=rot(uTime*.8+sd); q.zy=r*q.zy; n.zy=r*n.zy; }
  p=q+anim.yzw;
}`;

function modelMat(soft) {
  return new THREE.ShaderMaterial({
    uniforms: U, defines: soft ? { SOFT: 1 } : {},
    vertexShader: ANIMV + `
varying vec3 vW, vN, vC; varying vec4 vS; varying vec2 vE; varying float vY;
void main(){
  vec3 p=position, n=normal; animate(p,n);
  vY=p.y;
  vec4 w=instanceMatrix*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(instanceMatrix)*n);
  vC=mix(color,color*iTeam.rgb,surf.x);
  vS=vec4(surf.y,surf.z,iAnim.w,iTeam.a); vE=iExt.yz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`,
    fragmentShader: FRAG + `
varying vec3 vW, vN, vC; varying vec4 vS; varying vec2 vE; varying float vY;
void main(){
  float edge=0.;
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
  if(vE.x>0.){ if(vY>vE.x) discard; edge=smoothstep(.22,0.,vE.x-vY)*(1.-smoothstep(.5,.9,abs(n.y))); }
  vec3 v=normalize(cameraPosition-vW);
  float ndl=max(dot(n,uSunDir),0.);
  float sh=shadowAt(vW+n*.06,ndl);
  vec3 alb=vC*(1.-vS.y*.35);
  vec3 c=lightIt(alb,n,vW,sh);
  vec3 h=normalize(v+uSunDir);
  float sp=pow(max(dot(n,h),0.),mix(16.,48.,vS.y));
  c+=uSun*sp*(.06+vS.y*.9)*sh*mix(vec3(1.),vC*1.5,vS.y);
  vec3 rf=reflect(-v,n);
  c+=vC*vS.y*mix(uGround*.6,uSky*1.6,smoothstep(-.2,.6,rf.y))*.9;
  float rim=pow(clamp(1.-dot(n,v),0.,1.),3.);
  c+=uSky*rim*.35+vC*rim*.25;
  c=mix(c,vC*(.9+vS.x*.75),min(vS.x,1.)*.8);
  c+=vC*max(vS.x-1.,0.)*.45;
  c+=vec3(1.,.95,.85)*vS.z;
  c+=vec3(.3,.8,1.)*edge*1.1;
  if(vS.w>.0){ c=mix(c,vec3(.35,.8,1.)*(.5+rim*2.),vS.w); }
  if(vE.y>.5){ float l=dot(c,vec3(.33)); c=vec3(l)*.6+uFogTint*.1; }
  c=fogIt(c,vW);
  gl_FragColor=outC(haze(c,vW),1.);
}`,
  });
}
function depthMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime }, side: THREE.DoubleSide,
    vertexShader: ANIMV + `varying float vY; varying float vClip;
void main(){ vec3 p=position,n=normal; animate(p,n); vY=p.y; vClip=iExt.y; if(iTeam.a>0.) p*=0.; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(p,1.); }`,
    fragmentShader: `varying float vY; varying float vClip; void main(){ if(vClip>0.&&vY>vClip) discard; gl_FragColor=vec4(1.); }`,
  });
}

// One instanced draw per model, refilled every frame.
export class Batch {
  constructor(gfx, g, cap = 16, shadow = true) {
    this.gfx = gfx; this.g = g; this.cap = 0; this.n = 0; this.shadow = shadow; this.alloc(cap);
  }
  alloc(cap) {
    const old = this.mesh;
    const geo = new THREE.BufferGeometry();
    for (const k in this.g.attributes) geo.setAttribute(k, this.g.attributes[k]);
    this.team = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.anim = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.ext = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iTeam', this.team); geo.setAttribute('iAnim', this.anim); geo.setAttribute('iExt', this.ext);
    const m = new THREE.InstancedMesh(geo, this.gfx.mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.count = 0; m.userData.shadow = this.shadow;
    if (old) {
      m.instanceMatrix.array.set(old.instanceMatrix.array); this.team.array.set(this.oT); this.anim.array.set(this.oA); this.ext.array.set(this.oE);
      this.gfx.scene.remove(old); old.geometry.dispose(); old.dispose();
    }
    this.oT = this.team.array; this.oA = this.anim.array; this.oE = this.ext.array;
    this.mesh = m; this.cap = cap; this.gfx.scene.add(m);
  }
  push(mat, col, ghost = 0, ph = 0, walk = 0, atk = 0, flash = 0, seed = 0, clip = 0, grey = 0) {
    if (this.n >= this.cap) this.alloc(this.cap * 2);
    const i = this.n++, o = i * 4;
    mat.toArray(this.mesh.instanceMatrix.array, i * 16);
    const t = this.oT, a = this.oA, e = this.oE;
    t[o] = col.r; t[o + 1] = col.g; t[o + 2] = col.b; t[o + 3] = ghost;
    a[o] = ph; a[o + 1] = walk; a[o + 2] = atk; a[o + 3] = flash;
    e[o] = seed; e[o + 1] = clip; e[o + 2] = grey; e[o + 3] = 0;
  }
  flush() {
    const m = this.mesh; m.count = this.n; m.visible = this.n > 0;
    if (!this.n) return;
    for (const [at, s] of [[m.instanceMatrix, 16], [this.team, 4], [this.anim, 4], [this.ext, 4]]) { at.clearUpdateRanges(); at.addUpdateRange(0, this.n * s); at.needsUpdate = true; }
  }
  dispose() { this.gfx.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}

function noiseTex() {
  const S = 256, d = new Uint8Array(S * S * 4), R = rng(5);
  const layer = (f) => { const g = new Float32Array(f * f).map(() => R()); return (x, y) => { const X = x / S * f, Y = y / S * f, i = Math.floor(X), j = Math.floor(Y); let u = X - i, v = Y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = g[(j % f) * f + i % f], b = g[(j % f) * f + (i + 1) % f], c = g[((j + 1) % f) * f + i % f], e = g[((j + 1) % f) * f + (i + 1) % f]; return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v; }; };
  const L = [4, 8, 16, 32, 64].map(layer), M = [8, 16, 32].map(layer);
  // cellular-ish caustic
  const pts = Array.from({ length: 24 }, () => [R() * S, R() * S]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4;
    d[o] = 255 * (L[0](x, y) * 0.4 + L[1](x, y) * 0.3 + L[2](x, y) * 0.2 + L[3](x, y) * 0.1);
    d[o + 1] = 255 * (M[0](x, y) * 0.5 + M[1](x, y) * 0.3 + M[2](x, y) * 0.2);
    let a = 1e9, b = 1e9;
    for (const [px, py] of pts) { let dx = Math.abs(px - x), dy = Math.abs(py - y); dx = Math.min(dx, S - dx); dy = Math.min(dy, S - dy); const q = dx * dx + dy * dy; if (q < a) { b = a; a = q; } else if (q < b) b = q; }
    d[o + 2] = 255 * Math.max(0, 1 - (Math.sqrt(b) - Math.sqrt(a)) / 14);
    d[o + 3] = 255 * (L[3](x, y) * 0.5 + L[4](x, y) * 0.5);
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// ------------------------------------------------------------------ terrain
export const PAD = 8; // skirt beyond the map
export class Terrain {
  constructor(gfx, map) {
    this.gfx = gfx; this.map = map; this.theme = THEMES[map.theme];
    const S = N + PAD * 2; this.S = S;
    // visual heights on cell centres, extended outward
    this.base = new Float32Array(S * S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = i - PAD, z = j - PAD;
      let h;
      if (x >= 0 && z >= 0 && x < N && z < N) { h = map.height[z * N + x]; if (map.kind[z * N + x] === ROCK) h = Math.max(h, 0.6) + 0.5; }
      else { const cx = Math.min(N - 1, Math.max(0, x)), cz = Math.min(N - 1, Math.max(0, z)); const d = Math.hypot(x - cx, z - cz); h = Math.min(map.height[cz * N + cx], -2.6) - d * 0.25; }
      this.base[j * S + i] = h;
    }
    // gentle blur to soften stair steps
    const b = this.base.slice();
    for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) { const o = j * S + i; this.base[o] = b[o] * 0.4 + (b[o - 1] + b[o + 1] + b[o - S] + b[o + S]) * 0.15; }
    this.h = this.base.slice();
    this.lift = new Float32Array(S * S);

    const res = gfx.q.terrain, V = S * res;
    this.res = res; this.V = V;
    const pos = new Float32Array(V * V * 3), nor = new Float32Array(V * V * 3);
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { const o = (j * V + i) * 3; pos[o] = (i + 0.5 * res) / res - PAD; pos[o + 2] = (j + 0.5 * res) / res - PAD; }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    this.hdata = new Uint16Array(S * S * 2);
    this.htex = new THREE.DataTexture(this.hdata, S, S, THREE.RGFormat, THREE.HalfFloatType);
    this.htex.magFilter = this.htex.minFilter = THREE.LinearFilter;
    U.uHeight.value = this.htex;
    this.refresh(0, 0, S - 1, S - 1);

    const T = this.theme, c = h => ({ value: new THREE.Color(h) });
    this.mat = new THREE.ShaderMaterial({
      defines: gfx.q.soft ? { SOFT: 1 } : gfx.q.lite ? { LITE: 1 } : {},
      uniforms: { ...U, g1: c(T.grass[0]), g2: c(T.grass[1]), g3: c(T.grass[2]), s1: c(T.sand[0]), s2: c(T.sand[1]), cl: c(T.cliff), bed: c(T.bed) },
      vertexShader: `varying vec3 vW, vN; void main(){ vW=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader: FRAG + `
uniform vec3 g1,g2,g3,s1,s2,cl,bed; varying vec3 vW, vN;
void main(){
  vec3 n=normalize(vN);
  vec4 a=texture2D(uNoise,vW.xz*.045), b=texture2D(uNoise,vW.xz*.31);
  #ifdef LITE
  vec4 f=b.gbar; float lift=0.;
  if(vW.y>-.2&&vW.y<1.3) lift=texture2D(uHeight,(vW.xz+${PAD}.)/${S}.).g;
  #else
  vec4 f=texture2D(uNoise,vW.xz*1.3);
  float lift=texture2D(uHeight,(vW.xz+${PAD}.)/${S}.).g;
  #endif
  float h=vW.y+(b.r-.5)*.35;
  vec3 grass=mix(g1,g2,smoothstep(.35,.65,a.r)); grass=mix(grass,g3,smoothstep(.5,.7,a.g)*.7);
  grass*=.78+.36*b.g+.2*(f.a-.5);
  float patch_=texture2D(uNoise,vW.xz*.11+.3).g; grass=mix(grass,mix(g2*.8,s2*.7,.5),smoothstep(.58,.85,patch_+(b.a-.5)*.1)*.28);
  grass=mix(grass,grass*vec3(1.12,1.08,.85),smoothstep(.5,.9,f.g*b.a*1.6)*.25);
  vec3 sand=mix(s1,s2,b.r*.8+f.a*.3);
  sand*=.95+.05*sin((vW.x*.8+vW.z*.6)*7.+b.r*14.+a.g*10.);
  float tidal=smoothstep(.75,.1,h); sand=mix(sand,sand*vec3(.74,.72,.70),tidal*.85); sand=mix(sand,cl*.9,smoothstep(.6,.75,texture2D(uNoise,vW.xz*.19).r*1.1+(f.a-.5)*.3)*tidal*.5); sand*=1.-.25*step(.8,f.a*1.15)*tidal;
  vec3 col=mix(sand,grass,smoothstep(.95,1.2,h));
  col=mix(col,bed*(.8+.4*b.g),smoothstep(-.5,-1.6,h));
  float slope=1.-n.y;
  vec3 rock=cl*(.7+.5*b.g)*(.9+.1*sin(vW.y*9.+a.r*20.));
  col=mix(col,rock,smoothstep(.16,.34,slope+(b.g-.5)*.15)*smoothstep(-.2,.3,vW.y));
  float seam=0.;
  if(lift>.01){ vec4 cc=texture2D(uNoise,vW.xz*.16); seam=smoothstep(.55,.95,cc.b); vec3 st=mix(vec3(.36,.33,.30),cl,.5)*(.7+.6*cc.g)*(.85+.3*f.a); col=mix(col,st,smoothstep(.1,.6,lift)); seam*=smoothstep(.5,1.,lift); }
  // wet band
  float wet=smoothstep(uTide+.4,uTide,vW.y);
  col*=1.-wet*.35;
  float ndl=max(dot(n,uSunDir),0.);
  float sh=shadowAt(vW,ndl);
  // drifting cloud shadow
  sh*=1.-.28*smoothstep(.5,.75,texture2D(uNoise,vW.xz*.008+uTime*.004).r);
  vec3 c=lightIt(col,n,vW,sh);
  float under=uTide-vW.y;
  #ifndef LITE
  if(under>0.){ vec2 wq=vW.xz+(a.rg-.5)*3.; float ca=texture2D(uNoise,wq*.21+vec2(uTime*.02,uTime*.013)).b*texture2D(uNoise,wq*.17-vec2(uTime*.015,-uTime*.01)).b; c+=uSun*ca*.16*smoothstep(0.,.3,under)*smoothstep(3.,.5,under); }
  #endif
  c+=vec3(.15,.75,1.)*seam*(.5+.3*sin(uTime*3.-vW.x*.5-vW.z*.5));
  gl_FragColor=outC(haze(fogIt(c,vW),vW),1.);
}`,
    });
    // Chunks share vertex buffers so off-screen ground is culled. Open seabed is left to the water.
    this.mesh = new THREE.Group();
    const CH = 16 * res;
    for (let cj = 0; cj < V - 1; cj += CH) for (let ci = 0; ci < V - 1; ci += CH) {
      const idx = [], i1 = Math.min(V - 1, ci + CH), j1 = Math.min(V - 1, cj + CH);
      for (let j = cj; j < j1; j++) for (let i = ci; i < i1; i++) { const a = j * V + i; idx.push(a, a + V, a + 1, a + 1, a + V, a + V + 1); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', this.geo.attributes.position); g.setAttribute('normal', this.geo.attributes.normal); g.setIndex(idx);
      const x0 = pos[ci * 3], z0 = pos[cj * V * 3 + 2], w = (i1 - ci) / res, d = (j1 - cj) / res;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + w / 2, 0, z0 + d / 2), Math.hypot(w, d) / 2 + 3);
      const m = new THREE.Mesh(g, this.mat); m.matrixAutoUpdate = false; this.mesh.add(m);
    }
    gfx.scene.add(this.mesh);
    this.makeWater();
  }
  sample(arr, x, z) {
    const S = this.S, fx = Math.min(S - 1.001, Math.max(0, x + PAD - 0.5)), fz = Math.min(S - 1.001, Math.max(0, z + PAD - 0.5));
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * S + i;
    return (arr[o] * (1 - u) + arr[o + 1] * u) * (1 - v) + (arr[o + S] * (1 - u) + arr[o + S + 1] * u) * v;
  }
  height(x, z) { return this.sample(this.h, x, z); }
  refresh(i0, j0, i1, j1) {
    const S = this.S, res = this.res, V = this.V, P = this.geo.attributes.position, Nn = this.geo.attributes.normal;
    const hf = THREE.DataUtils.toHalfFloat;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const o = j * S + i; this.hdata[o * 2] = hf(this.h[o]); this.hdata[o * 2 + 1] = hf(this.lift[o]); }
    this.htex.needsUpdate = true;
    const e = 0.6;
    for (let j = Math.max(0, j0 * res - 2); j < Math.min(V, (j1 + 1) * res + 2); j++) for (let i = Math.max(0, i0 * res - 2); i < Math.min(V, (i1 + 1) * res + 2); i++) {
      const o = (j * V + i) * 3, x = P.array[o], z = P.array[o + 2];
      let y = this.sample(this.h, x, z);
      if (res > 1) y += (noise(x * 0.9, z * 0.9, 4) - 0.5) * 0.12;
      P.array[o + 1] = y;
      const dx = this.sample(this.h, x + e, z) - this.sample(this.h, x - e, z), dz = this.sample(this.h, x, z + e) - this.sample(this.h, x, z - e);
      const l = Math.hypot(dx, 2 * e, dz);
      Nn.array[o] = -dx / l; Nn.array[o + 1] = 2 * e / l; Nn.array[o + 2] = -dz / l;
    }
    P.needsUpdate = true; Nn.needsUpdate = true;
  }
  // roads: [{x,z,x2,z2,k}] with k 0..1 raised
  setRoads(roads, box) {
    const S = this.S, w = R.causewayWidth;
    const i0 = Math.max(1, Math.floor(box[0] + PAD - 6)), j0 = Math.max(1, Math.floor(box[1] + PAD - 6)), i1 = Math.min(S - 2, Math.ceil(box[2] + PAD + 6)), j1 = Math.min(S - 2, Math.ceil(box[3] + PAD + 6));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const o = j * S + i, x = i - PAD + 0.5, z = j - PAD + 0.5;
      let lift = 0;
      for (const r of roads) {
        const d = segDist(x, z, r.x, r.z, r.x2, r.z2);
        if (d > w + 2) continue;
        const L = Math.hypot(r.x2 - r.x, r.z2 - r.z) || 1, along = ((x - r.x) * (r.x2 - r.x) + (z - r.z) * (r.z2 - r.z)) / (L * L);
        const k = Math.min(1, Math.max(0, r.k * 1.6 - along * 0.6));
        const edge = 1 - Math.min(1, Math.max(0, (d - w + 0.3) / 2));
        lift = Math.max(lift, k * edge * edge * (3 - 2 * edge));
      }
      const b = this.base[o], top = Math.max(b, 0.95);
      this.h[o] = b + (top - b) * lift; this.lift[o] = b < 0.9 ? lift : lift * 0.6;
    }
    this.refresh(i0, j0, i1, j1);
  }
  makeWater() {
    const T = this.theme, v3 = a => ({ value: new THREE.Vector3(...a) });
    const g = new THREE.PlaneGeometry(1400, 1400, 1, 1); g.rotateX(-PI2); g.translate(N / 2, 0, N / 2);
    this.wmat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, defines: this.gfx.q.soft ? { SOFT: 1 } : {},
      uniforms: { ...U, cS: v3(T.shallow), cD: v3(T.deep), cA: v3(T.abyss), cG: v3(T.glowWater) },
      vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: FRAG + `
uniform vec3 cS,cD,cA,cG; varying vec3 vW;
void main(){
  vec2 uv=(vW.xz+${PAD}.)/${this.S}.;
  float th=(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)?-9.:texture2D(uHeight,uv).r;
  float depth=uTide-th;
  if(depth<-.05) discard;
  vec2 p=vW.xz; float t=uTime;
  vec4 n1=texture2D(uNoise,p*.05+vec2(t*.012,t*.008)), n2=texture2D(uNoise,p*.13-vec2(t*.017,-t*.011)), n3=texture2D(uNoise,p*.4+vec2(-t*.03,t*.02));
  vec3 n=normalize(vec3((n1.g-.5)*.5+(n2.r-.5)*.45+(n3.a-.5)*.25,1.,(n1.r-.5)*.5+(n2.g-.5)*.45+(n3.g-.5)*.25));
  vec3 v=normalize(cameraPosition-vW);
  float dd=max(depth,0.);
  vec3 col=mix(cS,cD,smoothstep(.1,2.6,dd)); col=mix(col,cA,smoothstep(2.5,8.,dd));
  col*=.85+.3*n1.r;
  float sh=mix(.6,1.,shadowAt(vW,1.));
  sh*=1.-.25*smoothstep(.5,.75,texture2D(uNoise,p*.008+t*.004).r);
  vec3 c=col*(uSky*.9+uSun*.42*sh);
  float fr=.02+.4*pow(clamp(1.-dot(n,v),0.,1.),5.);
  vec3 r=reflect(-v,n);
  vec3 sky=mix(uHorizon,uZenith,smoothstep(0.,.6,r.y));
  c=mix(c,sky,fr);
  float sp=pow(max(dot(r,uSunDir),0.),220.);
  c+=uSun*min(sp*2.5,2.)*sh;
  c+=uSun*pow(max(dot(r,uSunDir),0.),24.)*.03;
  // foam
  float fn=n2.g*.6+n3.a*.6;
  float shore=smoothstep(.16,.0,dd+(fn-.6)*.22);
  float bands=smoothstep(.86,1.,sin(dd*14.-t*1.6+n1.r*8.)*.5+.5)*smoothstep(.7,.1,dd)*smoothstep(.5,.7,fn);
  float foam=clamp(shore*.9+bands*.4,0.,1.);
  float crest=smoothstep(.8,.9,n2.b*n3.g*1.5)*smoothstep(1.5,3.,dd)*.06;
  c=mix(c,(uSky*.6+uSun*.5*sh)*vec3(1.),foam*.85)+crest;
  c+=cG*(foam+bands)*1.5;
  float a=mix(.5,1.,smoothstep(0.,2.2,dd)); a=max(a,foam*.9); a*=smoothstep(-.05,.06,dd);
  a=max(a,fr);
  gl_FragColor=outC(haze(fogIt(c,vW),vW),a);
}`,
    });
    this.water = new THREE.Mesh(g, this.wmat); this.water.frustumCulled = false; this.water.renderOrder = 1;
    this.gfx.scene.add(this.water);
  }
  dispose() { this.gfx.scene.remove(this.mesh, this.water); for (const m of this.mesh.children) m.geometry.dispose(); this.mat.dispose(); this.water.geometry.dispose(); this.wmat.dispose(); this.htex.dispose(); }
}
const PI2 = Math.PI / 2;

// ------------------------------------------------------------------ post
const FSQ = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }';
class Post {
  constructor(r, samples) {
    const type = THREE.HalfFloatType;
    this.r = r;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type, samples });
    this.mips = [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false }));
    this.cam = new THREE.Camera();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false;
    const sm = (fs, u, x = {}) => new THREE.ShaderMaterial({ vertexShader: FSQ, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...x });
    this.down = sm(`uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 vU;
      vec3 s(vec2 o){ return clamp(texture2D(t,vU+o*px).rgb,0.,24.); }
      void main(){ vec3 c=s(vec2(0))*.5+(s(vec2(1,1))+s(vec2(-1,1))+s(vec2(1,-1))+s(vec2(-1,-1)))*.125;
      if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=max(l-1.5,0.)/max(l,1e-3); } gl_FragColor=vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = sm(`uniform sampler2D t; uniform vec2 px; varying vec2 vU;
      void main(){ vec3 c=vec3(0); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) c+=texture2D(t,vU+vec2(i,j)*px).rgb*float((2-abs(i))*(2-abs(j))); gl_FragColor=vec4(c/16.,1.); }`,
    { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.fin = sm(`uniform sampler2D t,b; uniform float exposure, bloom, sat, vig, flash, fade; uniform vec3 flashC; varying vec2 vU;
      void main(){ vec3 c=max(texture2D(t,vU).rgb+texture2D(b,vU).rgb*bloom,0.); c*=exposure;
      c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
      float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,sat),0.);
      vec2 q=vU-.5; c*=1.-vig*smoothstep(.3,.9,length(q));
      c+=flashC*flash; c*=1.-fade;
      gl_FragColor=vec4(pow(c,vec3(1./2.2)),1.); }`,
    { t: { value: this.rt.texture }, b: { value: this.mips[0].texture }, exposure: { value: 1 }, bloom: { value: 0.16 }, sat: { value: 1.05 }, vig: { value: 0.4 }, flash: { value: 0 }, fade: { value: 0 }, flashC: { value: new THREE.Color(1, 1, 1) } });
    this.u = this.fin.uniforms;
  }
  size(w, h) { this.rt.setSize(w, h); this.mips.forEach((m, i) => m.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)))); }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.quad, this.cam); }
  render(scene, cam) {
    const r = this.r; r.setRenderTarget(this.rt); r.render(scene, cam);
    let src = this.rt;
    this.mips.forEach((m, i) => { const u = this.down.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i ? 0 : 1; this.pass(this.down, m); src = m; });
    r.autoClear = false;
    for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; this.up.uniforms.t.value = m.texture; this.up.uniforms.px.value.set(1 / m.width, 1 / m.height); this.pass(this.up, this.mips[i - 1]); }
    r.autoClear = true;
    this.pass(this.fin, null);
  }
  dispose() { this.rt.dispose(); this.mips.forEach(m => m.dispose()); }
}

export const QUALITY = {
  min: { lite: true, scale: 0.5, maxDpr: 1, shadow: 0, post: false, terrain: 1, detail: 0.5, props: 0.3, fx: 0.3 },
  low: { lite: true, scale: 0.75, maxDpr: 1, shadow: 0, post: false, terrain: 1, detail: 0.5, props: 0.5, fx: 0.5 },
  medium: { scale: 1, maxDpr: 1.25, shadow: 1024, post: false, terrain: 1, detail: 1, props: 0.8, fx: 0.8 },
  high: { scale: 1, maxDpr: 2, shadow: 2048, post: true, soft: true, terrain: 2, detail: 1, props: 1, fx: 1, msaa: 4 },
};

export class Gfx {
  constructor(canvas, quality = 'high') {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'min' && quality !== 'high', powerPreference: 'high-performance', stencil: false });
    r.autoClear = true;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(38, 1, 1, 1600);
    U.uNoise.value ||= noiseTex();
    this.fogData = new Uint8Array(FOG * FOG * 4);
    this.fogTex = new THREE.DataTexture(this.fogData, FOG, FOG, THREE.RGBAFormat);
    this.fogTex.magFilter = this.fogTex.minFilter = THREE.LinearFilter;
    U.uFog.value = this.fogTex;
    this.dyn = 1;
    this.setQuality(quality);
    // sky dome for low cinematic angles
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 24, 12), new THREE.ShaderMaterial({
      uniforms: U, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position=p; }',
      fragmentShader: FRAG + `varying vec3 vD; void main(){ vec3 d=normalize(vD); float h=max(d.y,0.);
        vec3 c=mix(uHorizon,uZenith,pow(h,1.6)*.9+pow(h,.5)*.3);
        float s=max(dot(d,uSunDir),0.); c+=uSun*(pow(s,600.)*6.+pow(s,12.)*.12);
        if(d.y>0.){ vec2 uv=d.xz/(d.y+.08); float cl=texture2D(uNoise,uv*.08+uTime*.002).r*texture2D(uNoise,uv*.21).g; c=mix(c,mix(uHorizon,vec3(1.2),.5)+uSun*.1,smoothstep(.22,.42,cl)*smoothstep(0.,.15,d.y)*.8); }
        gl_FragColor=outC(c,1.); }`,
    }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    this.scene.add(this.sky);
  }
  setQuality(name) {
    this.qname = name; const q = this.q = QUALITY[name] || QUALITY.high;
    const hdr = this.r.extensions.has('EXT_color_buffer_float') || this.r.extensions.has('EXT_color_buffer_half_float');
    this.post?.dispose(); this.post = q.post && hdr ? new Post(this.r, q.msaa || 0) : null;
    U.uOut.value = this.post ? 0 : 1;
    this.mat?.dispose(); this.mat = modelMat(q.soft); this.dmat ||= depthMat();
    this.srt?.dispose(); this.srt = null;
    if (q.shadow) {
      this.srt = new THREE.WebGLRenderTarget(q.shadow, q.shadow, { depthBuffer: true });
      this.srt.depthTexture = new THREE.DepthTexture(q.shadow, q.shadow); this.srt.depthTexture.type = THREE.UnsignedIntType;
      U.uShadow.value = this.srt.depthTexture; U.uShadowPx.value = 1 / q.shadow;
      this.scam = new THREE.OrthographicCamera(-40, 40, 40, -40, 1, 200);
    } else U.uShadow.value = null;
    U.uShadowOn.value = q.shadow ? 1 : 0;
    if (this.w) this.resize(this.w, this.h);
  }
  setTheme(i, flip) {
    const T = this.theme = THEMES[i];
    const f = flip ? -1 : 1;
    U.uSunDir.value.set(T.dir[0] * f, T.dir[1], T.dir[2] * f).normalize();
    U.uSun.value.setRGB(...T.sun).multiplyScalar(T.sunI); U.uSky.value.setRGB(...T.sky).multiplyScalar(T.skyI); U.uGround.value.setRGB(...T.ground).multiplyScalar(0.8);
    U.uHorizon.value.setRGB(...T.horizon); U.uZenith.value.setRGB(...T.zenith); U.uFogTint.value.setRGB(...T.fogTint);
    U.uExposure.value = T.exposure; if (this.post) this.post.u.exposure.value = T.exposure;
  }
  resize(w, h) {
    this.w = w; this.h = h;
    const dpr = Math.min(window.devicePixelRatio || 1, this.q.maxDpr) * this.q.scale * this.dyn;
    this.r.setPixelRatio(dpr); this.r.setSize(w, h, false);
    const W = Math.floor(w * dpr), H = Math.floor(h * dpr);
    this.post?.size(W, H);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  render(focus, radius) {
    const r = this.r;
    if (this.srt) {
      const c = this.scam, ext = Math.ceil(radius / 8) * 8;
      if (c.right !== ext) { c.left = c.bottom = -ext; c.right = c.top = ext; c.updateProjectionMatrix(); }
      // snap to texels to stop shimmering
      c.position.copy(U.uSunDir.value).multiplyScalar(100); c.up.set(0, 0, 1); c.lookAt(0, 0, 0); c.updateMatrixWorld();
      const inv = c.matrixWorldInverse, p = focus.clone().applyMatrix4(inv), tx = ext * 2 / this.q.shadow;
      p.x = Math.round(p.x / tx) * tx; p.y = Math.round(p.y / tx) * tx; p.z += 100; p.applyMatrix4(c.matrixWorld);
      c.position.copy(p); c.updateMatrixWorld();
      U.uShadowM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      const hidden = [];
      for (const o of this.scene.children) if (o.visible && !o.userData.shadow) { o.visible = false; hidden.push(o); }
      this.scene.overrideMaterial = this.dmat;
      r.setRenderTarget(this.srt); r.render(this.scene, c);
      this.scene.overrideMaterial = null;
      for (const o of hidden) o.visible = true;
    }
    if (this.post) this.post.render(this.scene, this.cam); else { r.setRenderTarget(null); r.render(this.scene, this.cam); }
  }
}

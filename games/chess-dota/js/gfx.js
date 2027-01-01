// Renderer core: lighting shared by every material, instanced batches,
// shadow mapping and a small bloom pipeline.
import * as THREE from 'three';
import { W, H, CZ } from '../core/map.js';

export const QUALITY = {
  min: { scale: 0.5, dpr: 1, shadow: 0, post: 0, detail: 0.5, props: 0.35, fx: 0.3, lite: true },
  low: { scale: 0.75, dpr: 1, shadow: 0, post: 0, detail: 0.6, props: 0.6, fx: 0.55, lite: true },
  medium: { scale: 1, dpr: 1.25, shadow: 1024, post: 0, detail: 0.85, props: 0.8, fx: 0.8 },
  high: { scale: 1, dpr: 2, shadow: 2048, post: 4, detail: 1, props: 1, fx: 1 },
};

export function noiseTexture(n = 256) {
  const data = new Uint8Array(n * n * 4);
  let s = 1234567; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const layer = (cells) => { const g = new Float32Array(cells * cells).map(R); return (x, y) => {
    const fx = x / n * cells, fy = y / n * cells, i = Math.floor(fx), j = Math.floor(fy); let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const a = g[(j % cells) * cells + i % cells], b = g[(j % cells) * cells + (i + 1) % cells], c = g[((j + 1) % cells) * cells + i % cells], d = g[((j + 1) % cells) * cells + (i + 1) % cells];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }; };
  const chans = [[4, 8, 16, 32], [8, 16, 32, 64], [16, 32, 64, 128], [3, 6, 12, 24]].map(l => l.map(layer));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) {
    const L = chans[c]; let v = L[0](x, y) * 0.5 + L[1](x, y) * 0.27 + L[2](x, y) * 0.15 + L[3](x, y) * 0.08;
    v = Math.min(1, Math.max(0, (v - 0.5) * 1.7 + 0.5));
    data[(y * n + x) * 4 + c] = v * 255;
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export const U = {
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(-0.45, 0.8, 0.4).normalize() },
  uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 }, uShadowPx: { value: 1 / 1024 },
  uNoise: { value: null }, uFog: { value: null }, uFogOn: { value: 0 }, uOut: { value: 1 }, uExpo: { value: 1 },
  uHaze: { value: new THREE.Color(0.1, 0.1, 0.16) }, uHazeK: { value: 0 }, uStudio: { value: 0 }, uSee: { value: new THREE.Vector4(0, 0, 0, 0) },
  uGlowPts: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -50, 0, 0)) }, uGlowCol: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
};

export const COMMON = `
uniform float uTime, uShadowOn, uShadowPx, uFogOn, uOut, uExpo, uHazeK, uStudio;
uniform vec3 uSunDir, uHaze; uniform sampler2D uShadow, uNoise, uFog; uniform mat4 uShadowM;
uniform vec4 uGlowPts[6]; uniform vec3 uGlowCol[6];
const vec2 MAPSZ = vec2(${W}.0, ${H}.0);
// 0 on the Onyx side, 1 on the Ivory side
float realm(vec3 w){ return uStudio>.5 ? 1. : smoothstep(${(CZ - 7).toFixed(1)}, ${(CZ + 8).toFixed(1)}, w.z); }
`;
export const LIGHT = COMMON + `
float shadowAt(vec3 w, float ndl){
  if(uShadowOn<.5) return 1.;
  vec4 p=uShadowM*vec4(w,1.); vec3 c=p.xyz*.5+.5;
  if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return 1.;
  float b=.0015+.0025*(1.-ndl);
  #ifdef SOFT
  float s=0.;
  for(int i=0;i<4;i++){ vec2 o=vec2(i==0||i==3?-.9:.9,i<2?-.9:.9)*uShadowPx*1.2; s+=step(c.z-b,texture2D(uShadow,c.xy+o).r); }
  return s*.25;
  #else
  return step(c.z-b,texture2D(uShadow,c.xy).r);
  #endif
}
vec3 sunCol(float r){ return mix(vec3(1.25,1.12,1.55), vec3(1.75,1.55,1.28), r); }
vec3 skyCol(float r){ return mix(vec3(.30,.27,.52), vec3(.40,.47,.62), r); }
vec3 gndCol(float r){ return mix(vec3(.20,.10,.16), vec3(.36,.30,.22), r); }
vec3 glows(vec3 w, vec3 n){
  vec3 g=vec3(0.);
  #ifndef LITE
  for(int i=0;i<6;i++){ vec4 L=uGlowPts[i]; if(L.w<=0.) continue; vec3 d=L.xyz-w; float l=length(d); float a=max(0.,1.-l/L.w); g+=uGlowCol[i]*a*a*(.35+.65*max(dot(n,d/max(l,.01)),0.)); }
  #endif
  return g;
}
vec3 lit(vec3 alb, vec3 n, vec3 w, float sh){
  float r=realm(w); float d=dot(n,uSunDir);
  float dif=max(d,0.)*.8+max(d*.5+.5,0.)*.2;
  vec3 amb=mix(gndCol(r),skyCol(r),n.y*.5+.5);
  return alb*(amb+sunCol(r)*dif*sh+glows(w,n));
}
vec3 fogIt(vec3 c, vec3 w){
  if(uFogOn>.01){
    float f=texture2D(uFog,clamp(w.xz/MAPSZ,0.,1.)).r;
    float l=dot(c,vec3(.3,.59,.11));
    c=mix(c, mix(mix(vec3(l),c,.45)*vec3(.42,.46,.62), c, f), uFogOn);
  }
  if(uHazeK>0.){ float d=length(w-cameraPosition); c=mix(c,uHaze,clamp(smoothstep(28.,110.,d)*uHazeK,0.,.85)); }
  return c;
}
vec3 aces(vec3 c){ return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.); }
vec4 outC(vec3 c,float a){
  c=max(c,0.);
  if(uOut>.5) c=pow(aces(c*uExpo),vec3(1./2.2));
  return vec4(c,a);
}
`;

const ANIM = `
attribute vec4 anim; attribute vec4 iA; attribute vec4 iB;
uniform float uTime;
vec2 rot(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
void animate(inout vec3 p, inout vec3 n){
  float ch=anim.x; if(ch<.5) return;
  vec3 q=p-anim.yzw; float ph=iA.x, mv=iA.y, at=iA.z, sd=iB.x*6.283, cast_=iB.z;
  float idle=sin(uTime*2.2+sd);
  if(ch<1.5){ // right arm swing: wind back then chop forward
    float sw = at>0. ? (at<.3 ? at/.3*.9 : at<.5 ? mix(.9,-1.5,(at-.3)/.2) : mix(-1.5,0.,(at-.5)/.5)) : 0.;
    float a=sw+idle*.06+sin(ph)*mv*.12+cast_*.5;
    q.xy=rot(q.xy,a); n.xy=rot(n.xy,a); q.y+=idle*.03+cast_*.25; q.x+=at>.3&&at<.7?.15:0.;
  } else if(ch<2.5){
    float a=idle*.05-sin(ph)*mv*.12+(at>0.?sin(at*3.1416)*.35:0.)-cast_*.6;
    q.xy=rot(q.xy,a); n.xy=rot(n.xy,a); q.y-=idle*.03-cast_*.2; q.x+=at>0.?sin(at*3.1416)*.12:0.;
  } else if(ch<3.5){ float a=uTime*1.3+sd; q.xz=rot(q.xz,a); n.xz=rot(n.xz,a); q.y+=sin(uTime*2.+sd)*.06; }
  else if(ch<4.5){ q.y+=sin(uTime*2.6+sd)*.08; }
  else if(ch<5.5){ float d=max(0.,length(q)-.05); float wv=sin(uTime*5.-d*5.+q.z*4.+sd);
    q.x-=d*(.06+mv*.38)+wv*.04*d; q.y+=d*mv*.18+wv*.03*d; q.z+=sin(uTime*3.7+d*4.+sd)*.04*d; }
  else if(ch<6.5){ float h=max(q.y,0.); q.x+=sin(uTime*1.3+anim.y*.7+anim.w*.4)*.035*h; q.z+=cos(uTime*1.1+anim.w*.6)*.025*h; }
  else if(ch<7.5){ float a=uTime*1.8+sd+cast_*3.; q.xz=rot(q.xz,a); n.xz=rot(n.xz,a); q.y+=sin(uTime*3.+sd+q.x*3.)*.08; }
  else if(ch<8.5){ float a=sin(uTime*.8+sd)*.25; q.xz=rot(q.xz,a); n.xz=rot(n.xz,a); }
  else if(ch<9.5){ q.y+=sin(uTime*9.+sd)*.1*length(q); }
  else if(ch<10.5){ float a=-ph*.5-uTime*max(iB.w,0.); q.xy=rot(q.xy,a); n.xy=rot(n.xy,a); }
  else { float t = at>0. ? (at<.25 ? -at*1.2 : at<.45 ? mix(-.3,.6,(at-.25)/.2) : mix(.6,0.,(at-.45)/.55)) : 0.; q.x+=t; q.y+=idle*.03+cast_*.15; }
  p=q+anim.yzw;
}`;

const SURF = `
vec3 shadeSurf(vec3 alb, vec3 n, vec3 w, vec3 sf){
  float r=realm(w); vec3 v=normalize(cameraPosition-w);
  float ndl=max(dot(n,uSunDir),0.);
  float sh=shadowAt(w+n*.05,ndl);
  float gloss=sf.y, metal=sf.z;
  vec3 c=lit(alb*(1.-metal*.55),n,w,sh);
  vec3 sun=sunCol(r), sky=skyCol(r);
  vec3 h=normalize(v+uSunDir);
  float sp=pow(max(dot(n,h),0.),mix(12.,90.,gloss));
  vec3 specC=mix(vec3(1.),alb*1.6+.1,metal);
  c+=sun*sp*(gloss*.8+metal*1.4)*sh*specC;
  vec3 rf=reflect(-v,n);
  float fr=pow(1.-max(dot(n,v),0.),4.);
  // studio-like environment: bright sky, a soft box, dark floor
  vec3 env=mix(gndCol(r)*.8,sky*1.5,smoothstep(-.3,.5,rf.y));
  env+=sun*.55*smoothstep(.75,.95,dot(rf,normalize(vec3(.6,.5,-.5))))+sky*.8*smoothstep(.1,.0,abs(rf.y-.25));
  c+=env*mix(vec3(fr*.5+.03)*gloss, alb*(.55+fr*.6), metal)*(gloss+metal>0.01?1.:0.);
  float rim=pow(1.-max(dot(n,v),0.),3.);
  c+=mix(vec3(.55,.35,.9),vec3(.6,.7,.9),r)*rim*(.18+gloss*.35);
  c=mix(c,alb*(.6+sf.x*.9),min(sf.x,1.));
  return c;
}`;

export function modelMaterial(q, instanced) {
  const defines = {}; if (q.lite) defines.LITE = 1; if (q.post) defines.SOFT = 1;
  return new THREE.ShaderMaterial({
    uniforms: U, defines,
    vertexShader: (instanced ? ANIM : 'attribute vec4 anim; uniform float uTime;') + `
attribute vec3 color; attribute vec3 surf;
varying vec3 vW, vN, vC, vS; varying vec2 vF; varying float vSee;
void main(){
  vec3 p=position, n=normal; vSee=${instanced ? 'max(-iB.w,0.)' : '0.'};
  ${instanced ? `animate(p,n); vec4 w=instanceMatrix*vec4(p,1.); vN=normalize(mat3(instanceMatrix)*n); vF=vec2(iA.w,iB.y);`
    : `if(anim.x>5.5&&anim.x<6.5){ float h=max(p.y-anim.z,0.); p.x+=sin(uTime*1.3+anim.y*.7+anim.w*.4)*.03*h; p.z+=cos(uTime*1.1+anim.w*.6)*.02*h; }
       else if(anim.x>4.5&&anim.x<5.5){ float d=max(anim.z-p.y,0.); p.x+=sin(uTime*3.+d*3.+anim.y)*.08*d; p.z+=cos(uTime*2.6+d*3.+anim.w)*.06*d; }
       vec4 w=modelMatrix*vec4(p,1.); vN=normalize(mat3(modelMatrix)*n); vF=vec2(0.);`}
  vW=w.xyz; vC=color; vS=surf;
  gl_Position=projectionMatrix*viewMatrix*w;
}`,
    fragmentShader: LIGHT + SURF + `
uniform vec4 uSee; varying vec3 vW, vN, vC, vS; varying vec2 vF; varying float vSee;
void main(){
  ${instanced ? 'if(vSee>0.)' : 'if(uSee.w>0.&&vW.y>.9)'}{
    // screen-door cutaway keeps the player's piece visible behind scenery
    vec3 toP=uSee.xyz-cameraPosition; float L=length(toP); vec3 dir=toP/L; vec3 rel=vW-cameraPosition; float al=dot(rel,dir);
    if(al<L-1.2){ float off=length(rel-dir*al); float k=smoothstep(1.9,1.0,off)*${instanced ? 'vSee' : 'uSee.w*smoothstep(.9,1.6,vW.y)'};
      vec2 gp=mod(floor(gl_FragCoord.xy),2.); float dth=(gp.x*2.+mod(gp.x+gp.y,2.))/4.+.125; if(dth<k*.75) discard; }
  }
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
  vec3 c=shadeSurf(vC,n,vW,vS);
  ${instanced ? `vec3 v=normalize(cameraPosition-vW); float rim=pow(1.-max(dot(n,v),0.),2.);
  c+=vec3(1.,.92,.8)*vF.x*(.35+rim);
  c+=mix(vec3(.9,.6,1.),vec3(.5,.6,.8),realm(vW))*rim*rim*.35*(1.-smoothstep(.05,.3,dot(vC,vec3(.33))));
  if(vF.y>0.) c+=mix(mix(vec3(.3,.7,1.4),vec3(1.4,.9,.3),step(1.,vF.y)),vec3(1.5,.25,.15),step(2.,vF.y))*fract(vF.y)*(.12+rim*1.5);` : ''}
  gl_FragColor=outC(fogIt(c,vW),1.);
}`,
  });
}
function depthMaterial(instanced) {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: (instanced ? ANIM : '') + `void main(){ vec3 p=position,n=normal; ${instanced ? 'animate(p,n); gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(p,1.);' : 'gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(p,1.);'} }`,
    fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
  });
}

// A pool of instances of one model.
export class Batch {
  constructor(gfx, geo, cap = 8, scene = gfx.scene) {
    this.gfx = gfx; this.geo = geo; this.scene = scene; this.n = 0; this.alloc(cap);
  }
  alloc(cap) {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.dispose(); }
    const g = new THREE.BufferGeometry();
    for (const k in this.geo.attributes) g.setAttribute(k, this.geo.attributes[k]);
    g.setIndex(this.geo.index);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.a); g.setAttribute('iB', this.b);
    const m = this.mesh = new THREE.InstancedMesh(g, this.gfx.mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.count = 0; m.userData.caster = this.gfx.depthI;
    this.cap = cap; this.scene.add(m);
  }
  // iA: phase, move, attack, flash   iB: seed, aura, cast, spin
  push(m, ph = 0, mv = 0, at = 0, fl = 0, sd = 0, aura = 0, cast = 0, spin = 0) {
    if (this.n >= this.cap) {
      const om = this.mesh.instanceMatrix.array, oa = this.a.array, ob = this.b.array;
      this.alloc(this.cap * 2);
      this.mesh.instanceMatrix.array.set(om); this.a.array.set(oa); this.b.array.set(ob);
    }
    const i = this.n++;
    m.toArray(this.mesh.instanceMatrix.array, i * 16);
    const A = this.a.array, B = this.b.array, o = i * 4;
    A[o] = ph; A[o + 1] = mv; A[o + 2] = at; A[o + 3] = fl; B[o] = sd; B[o + 1] = aura; B[o + 2] = cast; B[o + 3] = spin;
  }
  flush() {
    const m = this.mesh; m.count = this.n; m.visible = this.n > 0;
    if (this.n) for (const at of [m.instanceMatrix, this.a, this.b]) { at.clearUpdateRanges(); at.addUpdateRange(0, this.n * at.itemSize); at.needsUpdate = true; }
    this.n = 0;
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.dispose(); }
}

const FSQ = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
class Post {
  constructor(r, samples) {
    this.r = r;
    const type = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type, samples });
    this.mips = [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false }));
    this.cam = new THREE.Camera();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false;
    const mk = (fs, u, extra = {}) => new THREE.ShaderMaterial({ vertexShader: FSQ, fragmentShader: 'varying vec2 vUv; uniform sampler2D t; uniform vec2 px;' + fs, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, ...u }, depthTest: false, depthWrite: false, ...extra });
    this.pre = mk(`void main(){ vec3 c=(texture2D(t,vUv+px*vec2(-1,-1)).rgb+texture2D(t,vUv+px*vec2(1,-1)).rgb+texture2D(t,vUv+px*vec2(-1,1)).rgb+texture2D(t,vUv+px*vec2(1,1)).rgb)*.25;
      c=min(c,vec3(12.)); float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(1.5,3.2,l),1.); }`);
    this.down = mk(`void main(){ vec3 c=texture2D(t,vUv).rgb*4.; c+=texture2D(t,vUv+px*vec2(-1,-1)).rgb+texture2D(t,vUv+px*vec2(1,-1)).rgb+texture2D(t,vUv+px*vec2(-1,1)).rgb+texture2D(t,vUv+px*vec2(1,1)).rgb; gl_FragColor=vec4(c/8.,1.); }`);
    this.up = mk(`void main(){ vec3 c=vec3(0.); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){ float w=(i==0?2.:1.)*(j==0?2.:1.); c+=texture2D(t,vUv+px*vec2(i,j)).rgb*w; } gl_FragColor=vec4(c/16.,1.); }`, {}, { blending: THREE.AdditiveBlending, transparent: true });
    this.fin = mk(`uniform sampler2D b; uniform float expo, vig, fade, sat; uniform vec3 tint;
      vec3 aces(vec3 c){ return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.); }
      void main(){ vec3 c=texture2D(t,vUv).rgb+texture2D(b,vUv).rgb*.11;
        c=aces(c*expo); float l=dot(c,vec3(.3,.59,.11)); c=max(mix(vec3(l),c,sat),0.);
        vec2 d=vUv-.5; c*=1.-dot(d,d)*vig; c=c*tint;
        gl_FragColor=vec4(pow(c,vec3(1./2.2))*fade,1.); }`,
    { b: { value: this.mips[0].texture }, expo: { value: 1 }, vig: { value: 0.9 }, fade: { value: 1 }, sat: { value: 1.08 }, tint: { value: new THREE.Vector3(1, 1, 1) } });
  }
  size(w, h) { this.rt.setSize(w, h); this.mips.forEach((m, i) => m.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)))); }
  pass(m, src, dst) { m.uniforms.t.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1 / src.height); this.quad.material = m; this.r.setRenderTarget(dst); this.r.render(this.quad, this.cam); }
  render(scene, cam) {
    const r = this.r; r.setRenderTarget(this.rt); r.render(scene, cam);
    this.pass(this.pre, this.rt, this.mips[0]);
    for (let i = 1; i < 5; i++) this.pass(this.down, this.mips[i - 1], this.mips[i]);
    r.autoClear = false;
    for (let i = 4; i > 0; i--) this.pass(this.up, this.mips[i], this.mips[i - 1]);
    r.autoClear = true;
    this.pass(this.fin, this.rt, null);
  }
  dispose() { this.rt.dispose(); this.mips.forEach(m => m.dispose()); }
}

export class Gfx {
  constructor(canvas, qname, preserve = false) {
    this.canvas = canvas; this.qname = QUALITY[qname] ? qname : 'medium'; this.q = QUALITY[this.qname];
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: !this.q.post && !this.q.lite, powerPreference: 'high-performance', preserveDrawingBuffer: preserve, stencil: false });
    r.setClearColor(0x0b0a12, 1);
    r.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(38, 1, 0.5, 260);
    U.uNoise.value ||= noiseTexture();
    this.mat = modelMaterial(this.q, true); this.smat = modelMaterial(this.q, false);
    this.depthI = depthMaterial(true); this.depthS = depthMaterial(false);
    this.dyn = 1; this.w = 1; this.h = 1;
    if (this.q.shadow) {
      this.srt = new THREE.WebGLRenderTarget(this.q.shadow, this.q.shadow);
      this.srt.depthTexture = new THREE.DepthTexture(this.q.shadow, this.q.shadow); this.srt.depthTexture.type = THREE.UnsignedIntType;
      this.scam = new THREE.OrthographicCamera(-10, 10, 10, -10, 1, 120);
      U.uShadow.value = this.srt.depthTexture; U.uShadowPx.value = 1 / this.q.shadow; U.uShadowOn.value = 1;
    } else U.uShadowOn.value = 0;
    this.post = this.q.post ? new Post(r, this.q.post) : null;
    U.uOut.value = this.post ? 0 : 1;
    this.focus = new THREE.Vector3(); this.extent = 16;
  }
  resize(w, h) {
    this.w = w; this.h = h;
    const dpr = Math.min(window.devicePixelRatio || 1, this.q.dpr) * this.q.scale * this.dyn;
    let pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    const cap = 2560 * 1440; if (pw * ph > cap) { const k = Math.sqrt(cap / (pw * ph)); pw = Math.round(pw * k); ph = Math.round(ph * k); }
    this.r.setPixelRatio(1); this.r.setSize(pw, ph, false);
    this.post?.size(pw, ph);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  render() {
    const r = this.r;
    if (this.srt) {
      const c = this.scam, e = this.extent;
      c.left = c.bottom = -e; c.right = c.top = e; c.updateProjectionMatrix();
      c.position.copy(U.uSunDir.value).multiplyScalar(50); c.up.set(0, 1, 0); c.lookAt(0, 0, 0); c.updateMatrixWorld();
      const p = this.focus.clone().applyMatrix4(c.matrixWorldInverse), tx = e * 2 / this.q.shadow;
      p.x = Math.round(p.x / tx) * tx; p.y = Math.round(p.y / tx) * tx; p.z = 0;
      c.position.add(p.applyMatrix4(c.matrixWorld)); c.updateMatrixWorld();
      U.uShadowM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      const swapped = [], hidden = [];
      this.scene.traverseVisible(o => { if (!o.isMesh) return; if (o.userData.caster) { swapped.push(o, o.material); o.material = o.userData.caster; } else { hidden.push(o); } });
      for (const o of hidden) o.visible = false;
      const bg = this.scene.background; this.scene.background = null;
      r.setRenderTarget(this.srt); r.render(this.scene, c);
      this.scene.background = bg;
      for (let i = 0; i < swapped.length; i += 2) swapped[i].material = swapped[i + 1];
      for (const o of hidden) o.visible = true;
    }
    if (this.post) this.post.render(this.scene, this.cam); else { r.setRenderTarget(null); r.render(this.scene, this.cam); }
  }
}

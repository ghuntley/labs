// Renderer, sky, lighting and post-processing.
import * as THREE from './three.js';
import { G, FOG, NOISE } from './shade.js';
import { tex, cfg, surfaces } from './assets.js';
import { ScreenFX, COC } from './post.js';
import { SKIES } from './baked.js';

// pom: parallax occlusion tier. screen: tier for screen-space occlusion, contact shadows, volumetrics and depth of field.
export const QUALITY = {
  min: { name: 'Minimal', scale: 0.5, maxPx: 0.2e6, shadow: 0, bloom: 0, msaa: 0, tex: 256, fx: 0.35, grass: 0, trees: 0.4, lights: 0, aniso: 1, detail: 0, pom: 0, screen: 0 },
  low: { name: 'Low', scale: 0.7, maxPx: 0.8e6, shadow: 1024, bloom: 1, msaa: 0, tex: 512, fx: 0.55, grass: 0.3, trees: 0.65, lights: 1, aniso: 2, detail: 0, pom: 1, screen: 1 },
  medium: { name: 'Medium', scale: 0.9, maxPx: 1.4e6, shadow: 2048, bloom: 1, msaa: 0, tex: 1024, fx: 0.8, grass: 0.6, trees: 0.85, lights: 2, aniso: 4, detail: 1, pom: 2, screen: 2 },
  high: { name: 'High', scale: 1, maxPx: 2.3e6, shadow: 2048, bloom: 1, msaa: 4, tex: 1024, fx: 1, grass: 1, trees: 1, lights: 4, aniso: 8, detail: 1, pom: 2, screen: 3 },
  ultra: { name: 'Ultra', scale: 1.3, maxPx: 4.5e6, shadow: 4096, bloom: 1, msaa: 4, tex: 1024, fx: 1.3, grass: 1.4, trees: 1, lights: 6, aniso: 16, detail: 1, pom: 3, screen: 3 },
};

const isMobile = () => matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
// Phones on Medium keep the lighter relief and screen-space tiers.
const MOBILE_MEDIUM = { ...QUALITY.medium, pom: 1, screen: 1 };

export function autoQuality(gl) {
  let n = '';
  try { const e = gl.getExtension('WEBGL_debug_renderer_info'); n = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* hidden */ }
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(n)) return 'min';
  const mobile = isMobile();
  if (mobile) return /Apple|Adreno.*[78]\d\d|Immortalis|Mali-G7[12]/i.test(n) ? 'medium' : 'low';
  if (/Intel(?!.*Arc)|Mali|Adreno|PowerVR/i.test(n)) return 'medium';
  return 'high';
}

// Weather and light for each sky named in the script.
export const LOOKS = {
  day: { vol: 0.0012, sky: 'day', power: 3.2, amb: 1.0, fog: 0.0009, exp: 1.0, sat: 1.05, cloud: 0.35 },
  golden: { vol: 0.0022, sky: 'golden', power: 3.6, amb: 1.0, fog: 0.0010, exp: 1.1, sat: 1.08, sun: [1, 0.72, 0.45], minEl: 0.2, cloud: 0.3, fogSun: 0.5 },
  dawn: { vol: 0.003, sky: 'dawn', power: 2.8, amb: 1.3, fog: 0.0018, exp: 1.2, sat: 1.0, sun: [1, 0.7, 0.55], minEl: 0.17, fall: 0.03, fogSun: 0.5 },
  dusk: { vol: 0.002, sky: 'dusk', power: 2.6, amb: 1.2, fog: 0.0011, exp: 1.3, sat: 1.1, sun: [1, 0.55, 0.32], minEl: 0.2, gain: 0.65, fogSun: 0.35, glow: 1.5 },
  overcast: { vol: 0.0008, sky: 'overcast', power: 1.3, amb: 1.5, fog: 0.0017, exp: 1.25, sat: 0.92, sun: [0.95, 0.97, 1], fogSun: 0.1, cloud: 0.2, gain: 1.1 },
  rain: { vol: 0.001, sky: 'storm', power: 1.2, amb: 1.3, fog: 0.002, exp: 1.3, sat: 1.0, sun: [0.8, 0.88, 1], tint: [0.75, 0.82, 0.9], gain: 0.8, wet: 1, rain: 1, fogSun: 0.05, cloud: 0 },
  storm: { vol: 0.001, sky: 'storm', power: 0.8, amb: 1.3, fog: 0.003, exp: 1.35, sat: 0.85, sun: [0.75, 0.85, 1], tint: [0.6, 0.68, 0.8], gain: 0.7, wet: 1, rain: 1.4, lightning: 1, fogSun: 0.05, cloud: 0 },
  fog: { vol: 0.004, sky: 'fog', power: 1.2, amb: 1.5, fog: 0.0052, exp: 1.25, sat: 0.85, sun: [0.95, 0.97, 1], fall: 0.035, fogSun: 0.25, cloud: 0, fogC: [0.36, 0.39, 0.42] },
  smoke: { vol: 0.003, sky: 'smoke', power: 2.6, amb: 1.2, fog: 0.0021, exp: 1.15, sat: 0.95, sun: [1, 0.68, 0.42], tint: [1.0, 0.85, 0.72], gain: 0.85, fogSun: 0.5, cloud: 0.4, embers: 1 },
  dust: { vol: 0.0025, sky: 'clear', power: 3.0, amb: 1.1, fog: 0.0026, exp: 1.0, sat: 1.0, sun: [1, 0.78, 0.55], tint: [1.15, 0.95, 0.75], minEl: 0.3, fogC: [0.62, 0.47, 0.32], fogSun: 0.4, dust: 1, cloud: 0 },
  night: { vol: 0.002, sky: 'night', power: 1.15, amb: 0.65, fog: 0.0016, exp: 1.65, sat: 0.9, sun: [0.55, 0.68, 1], tint: [0.32, 0.42, 0.7], gain: 0.32, stars: 1, fogSun: 0.15, cloud: 0, night: 1, minEl: 0.5 },
};

const col = a => new THREE.Color(a[0], a[1], a[2]);

const SKY_F = NOISE + FOG + /* glsl */`
varying vec3 vD; uniform sampler2D tSky; uniform float uRot, uGain, uStars, uCap, uFlash, uMoon; uniform vec3 uTint, uGround;
void main(){
  vec3 d=normalize(vD);
  float az=atan(d.z,d.x)-uRot; float el=asin(clamp(d.y,0.,1.));
  vec2 uv=vec2(az/6.28318+.5, 1.-(.5-el/3.14159)/(528./1024.));
  vec3 c=textureLod(tSky,uv,uCap*2.).rgb; c=min(c*c*6.,5.)*uTint*uGain;
  if(uStars>0.&&uCap<.5){ vec3 p=d*420.; vec3 i=floor(p); float h=h13(i); vec3 f=fract(p)-.5; c+=vec3(.8,.9,1.)*step(.997,h)*smoothstep(.5,.1,length(f))*uStars*(.4+fract(h*977.)*1.2)*smoothstep(.05,.3,d.y); }
  if(uMoon>0.){ // a ringed giant hanging over alien skies
    vec3 M=normalize(vec3(-uSunDir.x,.32,-uSunDir.z+.6)); float r=.16; float cs=dot(d,M);
    vec3 t=normalize(cross(M,vec3(.3,1.,0.))); vec3 b=cross(t,M); vec2 q=vec2(dot(d,t),dot(d,b))/r;
    if(cs>0.){ float l=length(q);
      vec2 rq=vec2(q.x,q.y*3.6); float rl=length(rq); float ring=smoothstep(1.35,1.45,rl)*smoothstep(2.3,2.2,rl)*(.5+.5*sin(rl*40.))*(.6+.4*sin(rl*13.));
      vec3 rc=vec3(.9,.8,.7)*(.25+uGain*.5);
      bool front=q.y<0.;
      if(!front) c=mix(c,rc,ring*.45*uMoon);
      if(l<1.){ vec3 n=t*q.x+b*q.y-M*sqrt(max(1.-l*l,1e-4)); float li=max(dot(n,normalize(uSunDir+vec3(0.,.3,0.))),0.);
        float band=.75+.25*sin(q.y*14.+sin(q.x*3.+q.y*5.)*.8); vec3 pc=vec3(.85,.7,.6)*band*li*(.5+uGain*.6);
        c=mix(c,c*.5+pc,smoothstep(1.,.97,l)*uMoon*.8); }
      if(front) c=mix(c,rc,ring*.45*uMoon); }
  }
  float s=max(dot(d,uSunDir),0.);
  c+=uFogS*(pow(s,8.)*.25)*(1.-uCap*.5);
  vec3 fc=fogCol(cameraPosition+d*1000.);
  float hz=1.-smoothstep(-.02,.22+uFogP.x*60.,d.y);
  c=mix(c,fc,clamp(hz,0.,1.)*.85);
  c=mix(c,uCap>.5?uGround:fc,smoothstep(0.,-.06,d.y));
  c+=uFlash*vec3(.6,.7,1.);
  gl_FragColor=vec4(c,1.);
}`;

const FSV = 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';

class Post {
  constructor(r, q, hdr) {
    this.r = r; this.q = q;
    const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const screen = hdr ? q.screen : 0;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type, samples: q.msaa, depthBuffer: true, ...(screen ? { depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) } : {}) });
    this.mips = q.bloom ? [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false })) : [];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.cam = new THREE.Camera();
    const mk = (f, u, extra = {}) => new THREE.ShaderMaterial({ vertexShader: FSV, fragmentShader: 'varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx;\n' + f, uniforms: { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, ...u }, depthTest: false, depthWrite: false, ...extra });
    this.down = mk(`uniform float uFirst, uThr;
      vec3 tap(vec2 uv){ vec3 c=texture2D(tSrc,uv).rgb; return any(isnan(c))||any(isinf(c))?vec3(0.):clamp(c,0.,64.); } // one bad pixel must not spread
      void main(){ vec3 c=vec3(0.);
      c+=tap(vUv)*4.; c+=tap(vUv+uPx*vec2(1,1)); c+=tap(vUv+uPx*vec2(-1,1)); c+=tap(vUv+uPx*vec2(1,-1)); c+=tap(vUv+uPx*vec2(-1,-1)); c/=8.;
      if(uFirst>.5){ c=min(c,vec3(40.)); float l=max(c.r,max(c.g,c.b)); float k=clamp(l-uThr+.5,0.,1.); c*=max(l-uThr,k*k*.5)/max(l,1e-3); }
      gl_FragColor=vec4(c,1.); }`, { uFirst: { value: 0 }, uThr: { value: 1.2 } });
    this.up = mk(`void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.); c+=texture2D(tSrc,vUv+o*uPx).rgb; } gl_FragColor=vec4(c*.25,1.); }`, {}, { blending: THREE.AdditiveBlending, transparent: true });
    this.u = { tBloom: { value: null }, uBloom: { value: q.bloom ? 0.1 : 0 }, uExp: { value: 1 }, uSat: { value: 1 }, uTime: G.uTime, uHurt: { value: 0 }, uFlash: { value: new THREE.Vector3() }, uFade: { value: 0 }, uAA: { value: q.msaa ? 0 : 1 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uDesat: { value: 0 } };
    this.fx = screen ? new ScreenFX(this, screen, mk) : null;
    if (this.fx) Object.assign(this.u, this.fx.shared, { uF: this.fx.fu.uF, tLit: { value: this.fx.a.texture }, tDof: { value: this.fx.dof.texture }, uVolC: { value: new THREE.Color() }, uLitK: { value: new THREE.Vector2(0.8, 0.45) } });
    this.comp = mk(NOISE + (this.fx ? '#define SCREEN\n' + COC + `uniform sampler2D tLit,tDof,tDepth; uniform vec3 uVolC; uniform vec2 uLitK,uNF;
      float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
      ` : '') + `uniform sampler2D tBloom; uniform float uBloom,uExp,uSat,uTime,uHurt,uFade,uAA,uDesat; uniform vec3 uFlash,uTint;
      float lu(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
      vec3 aces(vec3 c){ c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c; vec3 a=c*(c+.0245786)-.000090537; vec3 b=c*(.983729*c+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
      vec3 tm(vec2 uv){ vec3 c=texture2D(tSrc,uv).rgb; return any(isnan(c))?vec3(0.):min(c,vec3(256.)); }
      void main(){
        vec3 c=tm(vUv);
        if(uAA>.5){ vec3 n=tm(vUv+vec2(0,uPx.y)),s=tm(vUv-vec2(0,uPx.y)),e=tm(vUv+vec2(uPx.x,0)),w=tm(vUv-vec2(uPx.x,0));
          float L=lu(c),a=lu(n),b=lu(s),d=lu(e),f=lu(w); float mx=max(max(a,b),max(max(d,f),L)),mn=min(min(a,b),min(min(d,f),L));
          if(mx-mn>mx*.15){ vec2 dir=abs(a-b)>abs(d-f)?vec2(0.,1.):vec2(1.,0.); c=mix(c,(tm(vUv+dir*uPx*.5)+tm(vUv-dir*uPx*.5))*.5,.75); } }
        #ifdef SCREEN
        { vec4 L=texture2D(tLit,vUv); float z=linZ(texture2D(tDepth,vUv).x);
          if(uF.y>.001){ vec4 D=texture2D(tDof,vUv); float k=max(coc(z),D.a*.8); c=mix(c,D.rgb,smoothstep(.05,.6,k)); }
          float hi=1.-smoothstep(1.5,5.,lu(c)); // leave emissive light alone
          float edge=abs(L.a-min(z,4000.))<z*.1+1.?1.:.5;
          c*=mix(1.,mix(1.,L.r,uLitK.x)*mix(1.,L.g,uLitK.y),hi*edge);
          c+=uVolC*L.b; }
        #endif
        if(uBloom>0.) c+=texture2D(tBloom,vUv).rgb*uBloom;
        c=c*uExp*uTint+uFlash;
        float l=lu(c); c=mix(vec3(l),c,uSat*(1.-uDesat));
        c=aces(max(c,0.));
        vec2 cc=vUv-.5; float r=dot(cc,cc);
        c*=1.-smoothstep(.12,.75,r)*.45;
        c=mix(c,vec3(.5,.03,.01),uHurt*smoothstep(.08,.5,r)*.7);
        c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));
        c=(c-.5)*1.06+.5;
        c+=(h12(gl_FragCoord.xy+fract(uTime)*97.)-.5)*.018;
        gl_FragColor=vec4(c*(1.-uFade),1.);
      }`, this.u);
  }
  size(w, h) { this.rt.setSize(w, h); let a = w, b = h; for (const m of this.mips) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); m.setSize(a, b); } this.comp.uniforms.uPx.value.set(1 / w, 1 / h); this.fx?.size(w, h); }
  pass(m, src, dst) { m.uniforms.tSrc.value = src.texture; if (m !== this.comp) m.uniforms.uPx.value.set(1 / src.width, 1 / src.height); this.quad.material = m; this.r.setRenderTarget(dst); this.r.render(this.quad, this.cam); }
  render(R) {
    const r = this.r; r.autoClear = false;
    this.fx?.render(R);
    if (this.mips.length) {
      let s = this.rt; this.mips.forEach((m, i) => { this.down.uniforms.uFirst.value = i ? 0 : 1; this.pass(this.down, s, m); s = m; });
      for (let i = this.mips.length - 1; i > 0; i--) this.pass(this.up, this.mips[i], this.mips[i - 1]);
      this.u.tBloom.value = this.mips[0].texture;
    }
    this.pass(this.comp, this.rt, null); r.autoClear = true;
  }
  dispose() { this.rt.dispose(); this.mips.forEach(m => m.dispose()); this.fx?.dispose(); }
}

const _v = new THREE.Vector3(), _f = new THREE.Vector3();

export class Renderer {
  constructor(canvas, level) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.setPixelRatio(1); r.toneMapping = THREE.NoToneMapping; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.hdr = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.auto = autoQuality(r.getContext());
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(58, 1, 0.5, 5000);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x403020, 0.3); this.scene.add(this.hemi);
    this.pm = new THREE.PMREMGenerator(r);
    this.skyU = { ...G, tSky: { value: null }, uRot: { value: 0 }, uGain: { value: 1 }, uStars: { value: 0 }, uCap: { value: 0 }, uFlash: { value: 0 }, uMoon: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uGround: { value: new THREE.Color() } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww; }', fragmentShader: SKY_F }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.scene.add(this.sky);
    this.flashes = []; this.pool = []; this.lens = { focus: 25, aperture: 0.3, near: 0 }; this.dyn = 1; this.shadowR = 90;
    this.setQuality(QUALITY[level] ? level : this.auto);
  }
  async init() {
    const [n, c, w, m, S] = await Promise.all([...['noise', 'camo', 'wear'].map(n => tex(`tex/${n}.webp`, { srgb: false })), tex('tex/marks.webp', { srgb: false, data: true, repeat: false }), surfaces(this.q.detail ? 512 : 256)]);
    G.tNoise.value = n; G.tCamo.value = c; G.tWear.value = w; G.tMarks.value = m; G.tSA.value = S.A; G.tSN.value = S.N;
  }

  setQuality(level) {
    this.level = level; const q = this.q = level === 'medium' && isMobile() ? MOBILE_MEDIUM : QUALITY[level];
    this.post?.dispose(); this.post = new Post(this.r, q, this.hdr);
    cfg.aniso = Math.min(q.aniso, this.r.capabilities.getMaxAnisotropy()); cfg.pom = q.pom; cfg.lean = level === 'min';
    this.r.shadowMap.enabled = this.sun.castShadow = q.shadow > 0;
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.sun.shadow.mapSize.set(q.shadow || 512, q.shadow || 512);
    const sc = this.sun.shadow.camera, R = this.shadowR = q.shadow > 1024 ? 110 : 70;
    Object.assign(sc, { left: -R, right: R, top: R, bottom: -R, near: 10, far: 700 }); sc.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.12;
    for (const l of this.pool) this.scene.remove(l);
    this.pool = Array.from({ length: q.lights }, () => { const l = new THREE.PointLight(0xffffff, 0, 60, 1.6); this.scene.add(l); return l; });
    this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    this.dyn = 1; this.w = 0; if (this.cw) this.resize(this.cw, this.ch);
  }
  resize(w, h) {
    this.cw = w; this.ch = h;
    let s = Math.min(devicePixelRatio || 1, 2) * this.q.scale; if (w * h * s * s > this.q.maxPx) s = Math.sqrt(this.q.maxPx / (w * h));
    if (this.fixed) s = this.fixed; s *= this.dyn;
    const W = Math.max(32, Math.round(w * s)), H = Math.max(32, Math.round(h * s));
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (W === this.w && H === this.h) return;
    this.w = W; this.h = H; this.r.setSize(W, H, false); this.post.size(W, H);
  }

  async setLook(name, o = {}) {
    const L = this.look = { ...LOOKS[name] || LOOKS.day, ...o }, S = SKIES[L.sky];
    const t = await tex(`tex/sky_${L.sky}.webp`, { srgb: false }); t.wrapT = THREE.ClampToEdgeWrapping;
    const az = o.az ?? 0.8, el = Math.max(S.el, L.minEl ?? 0.2), gain = L.gain ?? 1, tint = col(L.tint || [1, 1, 1]);
    const u = this.skyU; u.tSky.value = t; u.uRot.value = az - (S.u - 0.5) * Math.PI * 2; u.uGain.value = gain; u.uTint.value.copy(tint); u.uStars.value = L.stars || 0; u.uMoon.value = o.moon || 0; u.uFlash.value = 0;
    G.uSunDir.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    const sun = col(L.sun || S.sun).lerp(new THREE.Color(1, 1, 1), L.sun ? 0 : 0.3);
    this.sun.color.copy(sun); this.sun.intensity = this.sunBase = L.power;
    const hor = L.fogC ? col(L.fogC) : col(S.hor).multiply(tint).multiplyScalar(gain), zen = col(S.zen).multiply(tint).multiplyScalar(gain);
    if (!L.fogC) hor.lerp(zen, 0.25);
    G.uFogC.value.copy(hor); G.uFogS.value.copy(sun).multiplyScalar((L.fogSun ?? 0.3) * L.power * 0.35);
    G.uFogP.value.set(L.fog * (o.fogK || 1), L.fall ?? 0.012, o.fogY ?? 0, 0.97);
    G.uSunCol.value.copy(sun).multiplyScalar(L.power);
    G.uAmb.value.copy(zen).lerp(hor, 0.5).multiplyScalar(L.amb * 1.2);
    G.uWet.value = L.wet || 0; G.uCloudShadow.value = L.cloud || 0; G.uWind.value = L.rain ? 2 : 1;
    u.uGround.value.set(o.ground ?? 0x4a4030).multiplyScalar(L.night ? 0.08 : 0.5);
    this.hemi.color.copy(zen).lerp(new THREE.Color(1, 1, 1), 0.3); this.hemi.groundColor.copy(u.uGround.value); this.hemi.intensity = L.night ? 1.1 : 0.25;
    // one diffuse bounce of sunlight off the local ground
    const gcol = o.albedo || new THREE.Color(o.ground ?? 0x4a4030);
    G.uBounce.value.copy(gcol).multiply(sun).multiplyScalar(L.power * Math.max(G.uSunDir.value.y, 0.25) * 0.32);
    G.uRim.value.copy(zen).lerp(sun, 0.5).multiplyScalar(L.night ? 0.5 : 0.12 + L.power * 0.07);
    if (L.night) G.uRim.value.setRGB(0.16, 0.22, 0.36);
    G.uMoss.value.set(...(o.settle || [0.06, 0.09, 0.025, 0.5]));
    // image based light from this sky
    const hold = new THREE.Scene(); hold.add(this.sky); u.uCap.value = 1;
    const rt = this.pm.fromScene(hold, 0.03, 0.1, 100); u.uCap.value = 0; this.scene.add(this.sky);
    this.env?.dispose(); this.env = rt; this.scene.environment = rt.texture; this.scene.environmentIntensity = L.amb * (L.night ? 2.2 : 1);
    const P = this.post.u; P.uExp.value = L.exp; P.uSat.value = L.sat; P.uTint.value.set(...(L.night ? [0.9, 0.97, 1.1] : [1, 1, 1]));
    this.post.down.uniforms.uThr.value = L.night ? 0.7 : 1.3;
    if (this.post.fx) {
      this.post.fx.u.uVol.value.set((L.vol || 0.001) * (o.fogK || 1), 0.025, o.fogY ?? 0, 0.65);
      P.uVolC.value.copy(sun).multiplyScalar(L.power * 0.3);
      P.uLitK.value.set(0.75, L.power > 2 ? 0.4 : 0.2);
    }
    return L;
  }

  flash(x, y, z, color, power, range = 60, life = 0.25) {
    if (!this.pool.length) return;
    if (this.flashes.length > 8) this.flashes.shift();
    this.flashes.push({ x, y, z, color, power, range, life, max: life });
  }

  render(dt, focus) {
    const { r, cam, sun } = this;
    G.uTime.value += dt;
    cam.updateMatrixWorld();
    if (this.q.shadow) {
      cam.getWorldDirection(_f); _f.y = 0; _f.normalize();
      _v.copy(focus).addScaledVector(_f, this.shadowR * 0.45);
      // snap in light space
      const tx = this.shadowR * 2 / this.q.shadow;
      const m = this._lm || (this._lm = new THREE.Matrix4()), mi = this._li || (this._li = new THREE.Matrix4());
      m.lookAt(G.uSunDir.value, new THREE.Vector3(), THREE.Object3D.DEFAULT_UP); mi.copy(m).invert();
      _v.applyMatrix4(mi); _v.x = Math.round(_v.x / tx) * tx; _v.y = Math.round(_v.y / tx) * tx; _v.applyMatrix4(m);
      sun.target.position.copy(_v); sun.position.copy(_v).addScaledVector(G.uSunDir.value, 350); sun.target.updateMatrixWorld();
    } else { sun.position.copy(G.uSunDir.value); sun.target.position.set(0, 0, 0); }
    this.flashes = this.flashes.filter(f => (f.life -= dt) > 0);
    const fl = this.flashes.slice().sort((a, b) => b.power * b.life / b.max - a.power * a.life / a.max);
    this.pool.forEach((l, i) => { const f = fl[i]; if (!f) { l.intensity = 0; return; } l.position.set(f.x, f.y, f.z); l.color.set(f.color); l.distance = f.range; l.intensity = f.power * (f.life / f.max); });
    r.setRenderTarget(this.post.rt); r.clear(); r.render(this.scene, cam);
    const F = this.post.fx;
    if (F) { const l = this.lens; F.fu.uF.value.set(l.focus, l.aperture, l.aperture > 0.6 ? 0.012 : 0.005, l.near); }
    this.post.render(this);
  }
}

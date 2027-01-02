// Renderer, asset loading and the HDR post chain.
import * as THREE from './three.js';
import { Post } from './post.js';
import { unpack } from '../../core/relief.js';

const base = new URL('../../assets/', import.meta.url);
const REV = '5e6bf82e'; // set by tests/foundation/stamp.mjs
export const assetUrl = name => new URL(`${name}?v=${REV}`, base).href;

// pom/self: steps of the parallax march and of its self-shadow. tex: texels per material layer.
// shadow/pcf: shadow map size and taps. ao, contact, vol, dof: samples of each screen-space pass.
export const QUALITY = {
  min: { name: 'Minimal', scale: 0.5, maxDpr: 1, bloom: 0, stars: 1500, layers: 1, msaa: 0, atmo: 4, ships: 6, seg: 24, motes: 0,
    pom: 6, self: 0, relief: 6, tex: 256, aniso: 1, shadow: 0, pcf: 0, lights: 2, decals: 4, ao: 0, contact: 0, vol: 0, dof: 0, post: 0.5, clutter: 0.25, ground: 48 },
  low: { name: 'Low', scale: 0.75, maxDpr: 1.25, bloom: 3, stars: 6000, layers: 2, msaa: 0, atmo: 6, ships: 14, seg: 40, motes: 60,
    pom: 10, self: 0, relief: 8, tex: 512, aniso: 2, shadow: 1024, pcf: 4, lights: 3, decals: 6, ao: 6, contact: 0, vol: 8, dof: 8, post: 0.5, clutter: 0.45, ground: 72 },
  medium: { name: 'Medium', scale: 1, maxDpr: 1.5, bloom: 4, stars: 14000, layers: 3, msaa: 2, atmo: 8, ships: 24, seg: 56, motes: 120,
    pom: 16, self: 4, relief: 12, tex: 512, aniso: 4, shadow: 1024, pcf: 6, lights: 4, decals: 8, ao: 8, contact: 6, vol: 12, dof: 12, post: 0.5, clutter: 0.65, ground: 96 },
  high: { name: 'High', scale: 1, maxDpr: 2, bloom: 5, stars: 26000, layers: 4, msaa: 4, atmo: 12, ships: 36, seg: 72, motes: 200,
    pom: 28, self: 8, relief: 20, tex: 1024, aniso: 8, shadow: 2048, pcf: 10, lights: 8, decals: 12, ao: 12, contact: 10, vol: 20, dof: 20, post: 0.5, clutter: 1, ground: 128 },
  ultra: { name: 'Ultra', scale: 1.25, maxDpr: 2, bloom: 6, stars: 40000, layers: 5, msaa: 4, atmo: 16, ships: 48, seg: 96, motes: 300,
    pom: 40, self: 12, relief: 28, tex: 1024, aniso: 16, shadow: 4096, pcf: 16, lights: 8, decals: 12, ao: 16, contact: 14, vol: 32, dof: 32, post: 0.5, clutter: 1.3, ground: 160 },
};

const cache = new Map();
const loader = new THREE.TextureLoader();
export function tex(name, { srgb = true, repeat = false, aniso = 4 } = {}) {
  if (!cache.has(name)) cache.set(name, new Promise((res, rej) => loader.load(assetUrl(name), t => {
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso; res(t);
  }, undefined, () => { cache.delete(name); rej(new Error('Could not load ' + name)); })));
  return cache.get(name);
}
export function dropTex(name) { const p = cache.get(name); if (p) { cache.delete(name); p.then(t => t.dispose(), () => {}); } }

const packs = new Map();
// Models built in Blender (tests/foundation/art/mesh.py).
export function loadPack(name) {
  if (!packs.has(name)) packs.set(name, (async () => {
    const r = await fetch(assetUrl(name + '.bin'));
    if (!r.ok) throw new Error('Could not load ' + name);
    return unpack(new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()));
  })().catch(e => { packs.delete(name); throw e; }));
  return packs.get(name);
}

export const FSV = `varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
export const GLSL = `
float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 equirect(vec3 d){ return vec2(atan(d.z,d.x)/6.2831853+.5, asin(clamp(d.y,-1.,1.))/3.14159265+.5); }
`;
export const U = v => ({ value: v });
export const fsMat = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: FSV, fragmentShader: `precision highp float; varying vec2 vUv; ${GLSL}\n${frag}`, uniforms, depthTest: false, depthWrite: false, ...extra });

let FS;
export function fsTri() {
  if (!FS) { FS = new THREE.BufferGeometry(); FS.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); }
  return FS;
}

export class Gfx {
  constructor(canvas, qname) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.autoClear = false; r.setClearColor(0x000000, 1);
    this.quad = new THREE.Mesh(fsTri()); this.quad.frustumCulled = false; this.cam = new THREE.Camera();
    this.dyn = 1; this.time = 0;
    this.look = { exposure: 1, bloom: 0.5, fade: 0, flash: 0, flashCol: new THREE.Color(1, 1, 1), vig: 0.35, sat: 1, tint: new THREE.Color(1, 1, 1), warp: 0, grain: 0.025, film: 0 };
    this.setQuality(qname);
  }
  setQuality(qname) {
    this.dispose();
    this.qname = qname; const q = this.q = QUALITY[qname] || QUALITY.medium;
    const ext = this.r.extensions, hdrOk = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float');
    this.hdr = hdrOk;
    const hdr = { type: hdrOk ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    const depth = new THREE.DepthTexture(4, 4); depth.type = THREE.UnsignedIntType;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { ...hdr, depthBuffer: true, samples: q.msaa, depthTexture: depth });
    this.fx = null;
    this.mips = Array.from({ length: q.bloom }, () => new THREE.WebGLRenderTarget(4, 4, hdr));
    this.down ||= fsMat(`uniform sampler2D t; uniform vec2 px; uniform float first;
      vec3 S(float x,float y){ vec3 c=texture2D(t,vUv+vec2(x,y)*px).rgb; return clamp(c,0.,60.); }
      void main(){ vec3 c=S(0.,0.)*.5+(S(-1.,-1.)+S(1.,-1.)+S(-1.,1.)+S(1.,1.))*.125;
        if(first>.5){ float b=max(c.r,max(c.g,c.b)); float s=clamp(b-.6,0.,.8); s=s*s/1.6; c*=max(s,b-1.)/max(b,1e-4); }
        gl_FragColor=vec4(c,1.); }`, { t: U(null), px: U(new THREE.Vector2()), first: U(0) });
    this.up ||= fsMat(`uniform sampler2D t; uniform vec2 px;
      void main(){ vec3 c=vec3(0.); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){ float w=(i==0?2.:1.)*(j==0?2.:1.); c+=texture2D(t,vUv+vec2(float(i),float(j))*px).rgb*w; } gl_FragColor=vec4(c/16.,1.); }`,
      { t: U(null), px: U(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true });
    this.final ||= fsMat(`uniform sampler2D t, tb; uniform float uAces,uFilm,uExp,uBloom,uFade,uFlash,uVig,uSat,uTime,uGrain,uWarp,uAspect; uniform vec3 uFlashCol,uTint;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      // ACES reference rendering and output transforms, fitted (Hill)
      vec3 acesFit(vec3 c){
        c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*(c/.6);
        c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);
      }
      void main(){
        vec2 uv=vUv, d=uv-.5;
        vec3 c;
        if(uWarp>.001){ c=vec3(0.); for(int i=0;i<10;i++){ float k=1.-float(i)*.02*uWarp; c+=texture2D(t,.5+d*k).rgb; } c/=10.; c+=vec3(.3,.5,1.)*uWarp*.25*smoothstep(.1,.7,length(d)); }
        else { float ca=dot(d,d)*.004; c=vec3(texture2D(t,uv+d*ca).r,texture2D(t,uv).g,texture2D(t,uv-d*ca).b); }
        c+=texture2D(tb,uv).rgb*uBloom;
        c=c*uExp*uTint+uFlashCol*uFlash;
        c=uAces>.5?acesFit(c):mix(aces(c), c/(1.+max(c-1.,0.)), uFilm);
        c=mix(vec3(luma(c)),c,uSat);
        vec2 v=d*vec2(uAspect,1.)/max(uAspect,1.);
        c*=1.-uVig*smoothstep(.25,.85,length(v)*1.3);
        c=pow(max(c,0.),vec3(1./2.2));
        c+=(hash(gl_FragCoord.xy+fract(uTime)*91.)-.5)*uGrain;
        gl_FragColor=vec4(c*(1.-uFade),1.);
      }`, { t: U(null), tb: U(null), uExp: U(1), uBloom: U(0), uFade: U(0), uFlash: U(0), uVig: U(.3), uSat: U(1), uTime: U(0), uGrain: U(0), uWarp: U(0), uFilm: U(0), uAces: U(0), uAspect: U(1), uFlashCol: U(new THREE.Color()), uTint: U(new THREE.Color()) });
    this.resize(this.w || innerWidth, this.h || innerHeight);
  }
  dispose() { this.rt?.depthTexture?.dispose(); this.rt?.dispose(); this.mips?.forEach(m => m.dispose()); this.post?.dispose(); this.post = null; }
  resize(w, h) {
    this.w = w; this.h = h;
    const s = Math.min(devicePixelRatio || 1, this.q.maxDpr) * this.q.scale * this.dyn;
    const W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s));
    this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.rt.setSize(W, H);
    this.pw = W; this.ph = H; this.post?.setSize(W, H);
    let mw = W, mh = H;
    for (const m of this.mips) { mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1); m.setSize(mw, mh); }
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.quad, this.cam); }
  begin() { this.fx = null; this.r.setRenderTarget(this.rt); this.r.clear(); }
  draw(scene, cam) { this.r.setRenderTarget(this.rt); this.r.render(scene, cam); }
  end(dt) {
    this.time += dt; const L = this.look;
    let base = this.rt;
    if (this.fx) { this.post ||= new Post(this); base = this.post.run(this.rt, this.fx); }
    let src = base;
    this.mips.forEach((m, i) => { const u = this.down.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i ? 0 : 1; this.pass(this.down, m); src = m; });
    for (let i = this.mips.length - 1; i > 0; i--) { const u = this.up.uniforms, m = this.mips[i]; u.t.value = m.texture; u.px.value.set(1 / m.width, 1 / m.height); this.pass(this.up, this.mips[i - 1]); }
    const u = this.final.uniforms;
    u.t.value = base.texture; u.tb.value = this.mips[0]?.texture || base.texture; u.uAces.value = this.fx ? 1 : 0; u.uBloom.value = this.mips.length ? L.bloom / this.mips.length * 1.6 : 0;
    u.uExp.value = L.exposure; u.uFade.value = L.fade; u.uFlash.value = L.flash; u.uFlashCol.value.copy(L.flashCol); u.uVig.value = L.vig; u.uSat.value = L.sat; u.uTint.value.copy(L.tint);
    u.uTime.value = this.time; u.uGrain.value = this.q.bloom ? L.grain : 0; u.uWarp.value = L.warp; u.uFilm.value = L.film; u.uAspect.value = this.w / this.h;
    this.pass(this.final, null);
  }
}

// Additive light that leaves the ambient share in alpha untouched.
export const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

// Ray-traced lighting for the world.
//
// For every texel of a top-down light field we trace rays through a height
// field that merges terrain and standing props:
//   - several shadow rays toward points on the sun's disc  -> soft visibility (alpha)
//   - cosine-weighted hemisphere rays that gather sky light and one diffuse
//     bounce of sunlight off whatever they hit               -> irradiance (rgb)
// The same integrator exists as a WebGPU compute kernel and as a WebGL 2
// fragment pass. Irradiance is stored relative to an unoccluded flat surface.

import { FS_VERT } from './gl.js';

// params: [size(m), origin, maxH, res, sunx, suny, sunz, softness, sky.rgb, bounce, ground.rgb, seed, sun.rgb, rays]
const KERNEL_GLSL = `
uniform sampler2D tH; uniform vec4 uA, uSun, uSky, uGnd, uSunC; uniform float uFrame;
in vec2 vUv; out vec4 o;
float H(vec2 p){ return textureLod(tH,(p-uA.y)/uA.x,0.).r; }
float rnd(inout uint s){ s=s*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return float((w>>22u)^w)/4294967295.; }
float march(vec3 p, vec3 d, float maxT, out float tHit){
  float t=uA.x/uA.w*1.0; float vis=1.;
  for(int i=0;i<56;i++){
    vec3 q=p+d*t; float h=q.y-H(q.xz);
    if(h<0.){ tHit=t; return 0.; }
    vis=min(vis, 16.*h/t);
    if(q.y>uA.z||t>maxT) break;
    t+=clamp(h*.5, uA.x/uA.w*.8, 30.);
  }
  tHit=-1.; return vis;
}
void main(){
  vec2 xz=uA.y+vUv*uA.x; float e=uA.x/uA.w;
  float h0=H(xz);
  vec3 n=normalize(vec3(H(xz-vec2(e,0.))-H(xz+vec2(e,0.)),2.*e,H(xz-vec2(0.,e))-H(xz+vec2(0.,e))));
  vec3 p=vec3(xz.x,h0+e*.4,xz.y)+n*e*.4;
  uint s=uint(gl_FragCoord.x)*1973u+uint(gl_FragCoord.y)*9277u+uint(uFrame)*26699u;
  float th; float sun=0.;
  vec3 L=uSun.xyz; vec3 T=normalize(cross(L,vec3(0.,0.,1.))); vec3 B=cross(L,T);
  for(int i=0;i<SUN_RAYS;i++){ vec2 j=vec2(rnd(s),rnd(s))-.5; sun+=march(p,normalize(L+(T*j.x+B*j.y)*uSun.w),900.,th); }
  sun/=float(SUN_RAYS);
  vec3 t1=normalize(cross(n,vec3(0.,0.,1.))); vec3 t2=cross(n,t1);
  vec3 acc=vec3(0.);
  for(int i=0;i<GI_RAYS;i++){
    float u1=(float(i)+rnd(s))/float(GI_RAYS), u2=rnd(s)*6.2831853; float r=sqrt(u1);
    vec3 d=normalize(t1*(r*cos(u2))+t2*(r*sin(u2))+n*sqrt(1.-u1));
    march(p,d,260.,th);
    if(th<0.) acc+=uSky.rgb;
    else {
      vec3 q=p+d*th; vec3 qn=normalize(vec3(H(q.xz-vec2(e,0.))-H(q.xz+vec2(e,0.)),2.*e,H(q.xz-vec2(0.,e))-H(q.xz+vec2(0.,e))));
      float t3; float v=march(q+qn*e*1.5+vec3(0.,e,0.),L,400.,t3);
      acc+=uGnd.rgb*(uSunC.rgb*max(dot(qn,L),0.)*v*uSky.w + uSky.rgb*.35);
    }
  }
  acc/=float(GI_RAYS);
  o=vec4(acc/max(uSky.rgb,vec3(1e-3)), sun);
}`;

const KERNEL_WGSL = `
struct U { a: vec4f, sun: vec4f, sky: vec4f, gnd: vec4f, sunc: vec4f, cfg: vec4f };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> hmap: array<f32>;
@group(0) @binding(2) var<storage, read_write> outp: array<vec4f>;
fn H(p: vec2f) -> f32 {
  let n = i32(u.cfg.x); let g = clamp((p - u.a.y) / u.a.x * f32(n) - 0.5, vec2f(0.), vec2f(f32(n) - 1.001));
  let i = vec2i(g); let f = g - vec2f(i); let k = i.y * n + i.x;
  return mix(mix(hmap[k], hmap[k+1], f.x), mix(hmap[k+n], hmap[k+n+1], f.x), f.y);
}
fn rnd(s: ptr<function, u32>) -> f32 { *s = *s * 747796405u + 2891336453u; let w = ((*s >> ((*s >> 28u) + 4u)) ^ *s) * 277803737u; return f32((w >> 22u) ^ w) / 4294967295.; }
fn nrm(p: vec2f, e: f32) -> vec3f { return normalize(vec3f(H(p - vec2f(e,0.)) - H(p + vec2f(e,0.)), 2.*e, H(p - vec2f(0.,e)) - H(p + vec2f(0.,e)))); }
// returns (visibility, hit distance or -1)
fn march(p: vec3f, d: vec3f, maxT: f32) -> vec2f {
  let e = u.a.x / u.a.w; var t = e; var vis = 1.;
  for (var i = 0; i < 64; i++) {
    let q = p + d * t; let h = q.y - H(q.xz);
    if (h < 0.) { return vec2f(0., t); }
    vis = min(vis, 16. * h / t);
    if (q.y > u.a.z || t > maxT) { break; }
    t += clamp(h * .5, e * .8, 30.);
  }
  return vec2f(vis, -1.);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let res = u32(u.a.w); let y = id.y + u32(u.cfg.w);
  if (id.x >= res || y >= res) { return; }
  let uv = (vec2f(f32(id.x), f32(y)) + .5) / u.a.w;
  let xz = u.a.y + uv * u.a.x; let e = u.a.x / u.a.w;
  let n = nrm(xz, e);
  let p = vec3f(xz.x, H(xz) + e * .4, xz.y) + n * e * .4;
  var s = id.x * 1973u + y * 9277u + u32(u.gnd.w) * 26699u;
  let L = u.sun.xyz; let T = normalize(cross(L, vec3f(0.,0.,1.))); let B = cross(L, T);
  let sunRays = i32(u.cfg.y); let giRays = i32(u.cfg.z);
  var sun = 0.;
  for (var i = 0; i < sunRays; i++) { let j = vec2f(rnd(&s), rnd(&s)) - .5; sun += march(p, normalize(L + (T*j.x + B*j.y) * u.sun.w), 900.).x; }
  sun /= f32(sunRays);
  let t1 = normalize(cross(n, vec3f(0.,0.,1.))); let t2 = cross(n, t1);
  var acc = vec3f(0.);
  for (var i = 0; i < giRays; i++) {
    let u1 = (f32(i) + rnd(&s)) / f32(giRays); let u2 = rnd(&s) * 6.2831853; let r = sqrt(u1);
    let d = normalize(t1*(r*cos(u2)) + t2*(r*sin(u2)) + n*sqrt(1.-u1));
    let m = march(p, d, 260.);
    if (m.y < 0.) { acc += u.sky.rgb; }
    else {
      let q = p + d*m.y; let qn = nrm(q.xz, e);
      let v = march(q + qn*e*1.5 + vec3f(0.,e,0.), L, 400.).x;
      acc += u.gnd.rgb * (u.sunc.rgb * max(dot(qn, L), 0.) * v * u.sky.w + u.sky.rgb * .35);
    }
  }
  acc /= f32(giRays);
  let k = y * res + id.x;
  let cur = vec4f(acc / max(u.sky.rgb, vec3f(1e-3)), sun);
  outp[k] = mix(outp[k], cur, u.sunc.w);
}`;

const BLUR_FS = `in vec2 vUv; uniform sampler2D tSrc; uniform vec2 uDir; out vec4 o;
void main(){ vec4 c=texture(tSrc,vUv)*.4; c+=(texture(tSrc,vUv+uDir)+texture(tSrc,vUv-uDir))*.24; c+=(texture(tSrc,vUv+uDir*2.)+texture(tSrc,vUv-uDir*2.))*.06; o=c; }`;

let gpu = null;
/** Returns a shared { device, pipeline } or null. Software adapters are skipped unless forced. */
export function probeWebGPU(force = false) {
  return gpu ??= (async () => {
    try {
      if (!navigator.gpu) return null;
      const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!ad || (!force && (ad.info?.isFallbackAdapter || ad.isFallbackAdapter))) return null;
      const device = await ad.requestDevice();
      const module = device.createShaderModule({ code: KERNEL_WGSL });
      const info = await module.getCompilationInfo?.();
      const err = info?.messages?.find(m => m.type === 'error'); if (err) throw new Error(err.message);
      const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'main' } });
      const h = { device, pipeline, lost: false }; device.lost.then(() => { h.lost = true; });
      return h;
    } catch (e) { console.warn('WebGPU unavailable:', e.message || e); return null; }
  })();
}

/**
 * LightField owns the traced irradiance/visibility texture.
 * backend: 'webgpu' | 'webgl' | 'off'
 */
export class LightField {
  constructor(G, { res = 256, size = 1024, giRays = 12, sunRays = 2, adapter = null } = {}) {
    this.G = G; this.res = res; this.size = size; this.origin = -size / 2; this.giRays = giRays; this.sunRays = sunRays;
    this.heights = new Float32Array(res * res); this.backend = 'webgl'; this.frame = 0; this.cpu = null; this.busy = false; this.dirty = true; this.passes = 0;
    const gl = G.gl;
    this.hres = res;
    this.hTex = G.texture(this.heights, { w: res, h: res, ifmt: gl.R16F, fmt: gl.RED, type: gl.FLOAT, data: true });
    this.rt = [G.target(res, res), G.target(res, res)];
    this.tex = this.rt[0].tex;
    this.adapter = adapter;
    this.maxH = 100;
  }
  async init() {
    if (this.adapter) {
      try { await this.initGPU(); this.backend = 'webgpu'; return this; } catch (e) { console.warn('WebGPU tracing unavailable, using WebGL', e); this.dev = null; }
    }
    this.initGL(); return this;
  }
  initGL() {
    if (this.prog) return;
    this.prog = this.G.program('trace', FS_VERT, KERNEL_GLSL, { GI_RAYS: this.giRays, SUN_RAYS: this.sunRays });
    this.blur = this.G.program('traceBlur', FS_VERT, BLUR_FS);
  }
  async initGPU() {
    if (this.adapter.lost) throw new Error('device lost');
    const dev = this.dev = this.adapter.device; this.pipe = this.adapter.pipeline;
    const n = this.res * this.res;
    this.ubuf = dev.createBuffer({ size: 96, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.hbuf = dev.createBuffer({ size: n * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.obuf = dev.createBuffer({ size: n * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    this.rbuf = dev.createBuffer({ size: n * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    this.bind = dev.createBindGroup({ layout: this.pipe.getBindGroupLayout(0), entries: [this.ubuf, this.hbuf, this.obuf].map((buffer, binding) => ({ binding, resource: { buffer } })) });
    dev.lost.then(() => { if (!this.dead) { this.dev = null; this.backend = 'webgl'; this.busy = false; this.initGL(); this.dirty = true; } });
    const gl = this.G.gl;
    this.upTex = this.G.texture(null, { w: this.res, h: this.res, ifmt: gl.RGBA16F, fmt: gl.RGBA, type: gl.FLOAT, data: true });
    this.blur = this.G.program('traceBlur', FS_VERT, BLUR_FS);
    this.cpu = new Float32Array(n * 4);
  }
  setLight({ sunDir, sunCol, sky, ground }) { this.light = { sunDir, sunCol, sky, ground }; this.dirty = true; this.passes = 0; }
  setHeights(h) {
    this.heights.set(h); let m = -1e9; for (let i = 0; i < h.length; i++) if (h[i] > m) m = h[i]; this.maxH = m + 1;
    const gl = this.G.gl; gl.bindTexture(gl.TEXTURE_2D, this.hTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.res, this.res, gl.RED, gl.FLOAT, this.heights);
    if (this.dev) this.dev.queue.writeBuffer(this.hbuf, 0, this.heights);
    this.dirty = true; this.passes = 0;
  }
  uniforms() {
    const { sunDir, sunCol, sky, ground } = this.light;
    return { a: [this.size, this.origin, this.maxH, this.res], sun: [...sunDir, 0.03], sky: [...sky, 1 / Math.PI], gnd: [...ground, this.frame], sunc: [...sunCol, 1] };
  }
  /** Run (or continue) tracing. Returns a promise when work was queued on WebGPU. */
  update(force = false) {
    if (!this.light || this.busy) return this.pending;
    const refine = this.backend === 'webgpu' && this.passes > 0 && this.passes < 6;
    if (!this.dirty && !refine && !force) return null;
    this.frame++;
    if (this.backend === 'webgpu' && this.dev) { this.dirty = false; return (this.pending = this.runGPU()); }
    this.dirty = false; this.runGL(); return null;
  }
  runGL() {
    const gl = this.G.gl, u = this.uniforms();
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    this.rt[0].bind();
    this.prog.use().all({ tH: this.hTex, uA: u.a, uSun: u.sun, uSky: u.sky, uGnd: u.gnd, uSunC: u.sunc, uFrame: this.frame % 64 });
    this.G.fullscreen();
    this.denoise(this.rt[0].tex);
    this.passes = 1;
  }
  denoise(src) {
    const e = 1 / this.res;
    this.rt[1].bind(); this.blur.use().all({ tSrc: src, uDir: [e, 0] }); this.G.fullscreen();
    this.rt[0].bind(); this.blur.use().all({ tSrc: this.rt[1].tex, uDir: [0, e] }); this.G.fullscreen();
    this.G.gl.bindFramebuffer(this.G.gl.FRAMEBUFFER, null);
  }
  async runGPU() {
    this.busy = true; const dev = this.dev;
    try {
      const u = this.uniforms(); const blend = this.passes === 0 ? 1 : 1 / (this.passes + 1);
      // Dispatch in strips so no single submission hogs the device.
      const strips = 4, rows = Math.ceil(this.res / strips / 8) * 8;
      for (let s = 0; s < strips; s++) {
        dev.queue.writeBuffer(this.ubuf, 0, new Float32Array([...u.a, ...u.sun, ...u.sky, ...u.gnd, u.sunc[0], u.sunc[1], u.sunc[2], blend, this.res, this.sunRays * 2, this.giRays, s * rows]));
        const enc = dev.createCommandEncoder(), pass = enc.beginComputePass();
        pass.setPipeline(this.pipe); pass.setBindGroup(0, this.bind); pass.dispatchWorkgroups(Math.ceil(this.res / 8), rows / 8); pass.end();
        if (s === strips - 1) enc.copyBufferToBuffer(this.obuf, 0, this.rbuf, 0, this.res * this.res * 16);
        dev.queue.submit([enc.finish()]);
      }
      await this.rbuf.mapAsync(GPUMapMode.READ);
      if (this.dead) return;
      this.cpu.set(new Float32Array(this.rbuf.getMappedRange())); this.rbuf.unmap();
      const gl = this.G.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.upTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.res, this.res, gl.RGBA, gl.FLOAT, this.cpu);
      this.needsBlur = true; this.passes++;
    } catch (e) {
      if (!this.dead) { console.warn('WebGPU tracing failed, using WebGL', e); this.dev = null; this.backend = 'webgl'; this.initGL(); this.dirty = true; }
    } finally { this.busy = false; }
  }
  /** Call at the start of a frame, outside other passes. */
  flush() {
    if (!this.needsBlur) return; this.needsBlur = false;
    const gl = this.G.gl; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    this.denoise(this.upTex);
  }
  free() {
    this.dead = true; const gl = this.G.gl;
    gl.deleteTexture(this.hTex); if (this.upTex) gl.deleteTexture(this.upTex); this.rt.forEach(r => r.free());
    for (const b of [this.ubuf, this.hbuf, this.obuf, this.rbuf]) b?.destroy();
  }
}

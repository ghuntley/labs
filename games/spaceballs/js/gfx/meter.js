// Metered exposure, worked out entirely on the GPU. The picture is reduced to a small grid of log luminance,
// weighted toward the middle and the subject's face; the extremes are trimmed and the result eases toward a
// correction within the range the place allows. Flashes hold it still.
import * as THREE from './three.js';
import { GT } from './tuning.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const METER = { key: 0.12, adapt: 0.6, range: [-0.7, 0.7] };
// Stops of correction for a mean luminance `avg` seen at exposure `exp`.
export function meterEv(avg, exp, m = METER) {
  const [lo, hi] = m.range || METER.range;
  return clamp(Math.log2((m.key ?? METER.key) / Math.max(avg * exp, 1e-5)) * (m.adapt ?? METER.adapt), lo, hi);
}
export function normMeter(m, base = METER) {
  if (m === false || m === 0) return null;
  if (m === undefined || m === null || m === true) return base;
  if (typeof m === 'number') return { ...base, key: m };
  return { ...base, ...m };
}

const W = 32, H = 18;
export class Meter {
  constructor(post, pass) {
    this.post = post;
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
    this.grid = new THREE.WebGLRenderTarget(W, H, o); this.state = [new THREE.WebGLRenderTarget(1, 1, o), new THREE.WebGLRenderTarget(1, 1, o)];
    this.i = 0; this.fresh = true; this.hold = 0;
    const U = v => ({ value: v });
    this.down = pass(`
      uniform sampler2D tSrc; uniform vec4 uFace; uniform float uVeilOn;
      void main(){
        float s=0., w=0.;
        for(int i=0;i<4;i++)for(int j=0;j<4;j++){
          vec2 uv=vUv+(vec2(float(i),float(j))-1.5)/vec2(${W * 4}.,${H * 4}.);
          vec4 c=texture2D(tSrc,uv);
          float l=luma(c.rgb); if(!(l>=0.)) l=0.;
          float k=uVeilOn>.5?mix(.15,1.,sat(c.a)):1.;
          s+=log2(clamp(l,1e-4,64.))*k; w+=k;
        }
        vec2 q=(vUv-.5)*vec2(1.3,1.6); float wt=.35+exp(-dot(q,q)*3.);
        if(uFace.w>0.){ vec2 f=(vUv-uFace.xy)/uFace.z; f.x*=1.7; wt+=uFace.w*exp(-dot(f,f)); }
        gl_FragColor=vec4(s/max(w,1e-3),wt*w/16.,0.,1.);
      }`, { tSrc: U(null), uFace: U(new THREE.Vector4()), uVeilOn: U(0) });
    // out: x correction in stops, y metered log2 luminance
    this.adapt = pass(`
      uniform highp sampler2D tGrid, tPrev; uniform vec4 uM; uniform vec4 uT;
      void main(){
        float s=0., w=0.;
        for(int y=0;y<${H};y++)for(int x=0;x<${W};x++){ vec2 g=texelFetch(tGrid,ivec2(x,y),0).rg; s+=g.x*g.y; w+=g.y; }
        float mean=s/max(w,1e-3);
        // a second pass leaves out black voids and bare lamps
        s=0.; w=0.;
        for(int y=0;y<${H};y++)for(int x=0;x<${W};x++){ vec2 g=texelFetch(tGrid,ivec2(x,y),0).rg; float k=g.y*step(mean-3.5,g.x)*step(g.x,mean+3.); s+=g.x*k; w+=k; }
        if(w>1e-3) mean=s/w;
        float want=clamp((uM.x-mean)*uM.y,uM.z,uM.w);
        float was=texelFetch(tPrev,ivec2(0),0).x; if(!(abs(was)<16.)) was=want;
        float ev;
        if(uT.z>1.5) ev=want;
        else if(uT.z>.5) ev=mix(was,want,uT.w);
        else { float d=want-was; d=sign(d)*max(abs(d)-.08,0.); ev=was+d*(d>0.?uT.x:uT.y); }
        gl_FragColor=vec4(ev,mean,want,1.);
      }`, { tGrid: U(this.grid.texture), tPrev: U(null), uM: U(new THREE.Vector4()), uT: U(new THREE.Vector4()) });
  }
  get texture() { return this.state[this.i].texture; }
  // m: { key, adapt, range }. face: [u, v, radius] or null.
  run(src, exp, m, dt, { cut = false, flash = false, face = null, veil = false } = {}) {
    if (flash) this.hold = GT.meterHoldS; else this.hold = Math.max(0, this.hold - dt);
    const held = this.hold > 0 && !this.fresh;
    if (held) return this.texture;
    if (!this.fresh && !cut && dt <= 0) return this.texture;
    const d = this.down.uniforms; d.tSrc.value = src; d.uVeilOn.value = veil ? 1 : 0;
    if (face) d.uFace.value.set(face[0], face[1], face[2], GT.meterFaceK); else d.uFace.value.w = 0;
    this.post.draw(this.down, this.grid);
    const a = this.adapt.uniforms, [lo, hi] = m.range || METER.range;
    a.uM.value.set(Math.log2((m.key ?? METER.key) / Math.max(exp, 1e-3)), m.adapt ?? METER.adapt, lo, hi);
    a.uT.value.set(1 - Math.exp(-dt * GT.meterUpPerS), 1 - Math.exp(-dt * GT.meterDownPerS), this.fresh ? 2 : cut ? 1 : 0, GT.meterCutK);
    a.tPrev.value = this.state[this.i].texture; this.i = 1 - this.i;
    this.post.draw(this.adapt, this.state[this.i]);
    this.fresh = false;
    return this.texture;
  }
  dispose() { this.grid.dispose(); this.state.forEach(t => t.dispose()); this.down.dispose(); this.adapt.dispose(); }
}

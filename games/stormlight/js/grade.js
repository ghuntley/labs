// How the frame becomes a picture: metering, local exposure, white balance, ACES and the grade of each mood.
import * as THREE from './three.js';

const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const U = v => ({ value: v });
const mk = (frag, u) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: `varying vec2 vUv; ${frag}`, uniforms: u, depthTest: false, depthWrite: false });
const LUM = 'float lumR(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); } float logL(vec3 c){ return log2(clamp(lumR(c), 0.0005, 64.0)); }';

/** Defaults for the fields this module reads from g.grade. */
export const gradeDefaults = () => ({
  key: 0.1, adapt: 0, adaptLo: 0.7, adaptHi: 1.7, guard: 3.2,
  // local exposure: how far broad shadows are lifted and broad highlights held down, and how much mid-scale detail is added
  open: 0.3, hold: 0.35, clarity: 0.2,
  balance: 0, vibrance: 0.1, toe: 0, shoulder: 0,
  shade: new THREE.Color(1, 1, 1), high: new THREE.Color(1, 1, 1), wb: new THREE.Color(1, 1, 1),
});

/** Shader code for the final pass. */
export const GRADE_PARS = `
uniform sampler2D tMeter, tNear, tBroad; uniform vec4 uLocal; uniform vec4 uTone; uniform vec3 uShadeC, uHighC, uWb;
${LUM}
// Stephen Hill's fit of the ACES reference and output transforms
vec3 aces(vec3 c){
  const mat3 I = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 O = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  vec3 v = I*(c*1.95);
  v = (v*(v + 0.0245786) - 0.000090537)/(v*(0.983729*v + 0.4329510) + 0.238081);
  return clamp(O*v, 0.0, 1.0);
}
vec3 toDisplay(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
// The broad brightness around a pixel, taken mostly from neighbours of like brightness so that edges keep no halo.
float baseAt(vec2 uv, float l, float asp){
  float s = 0.0, w = 0.0;
  for (int i = 0; i < 12; i++) {
    float f = (float(i) + 0.5)/12.0, a = float(i)*2.39996, r = sqrt(f)*0.07;
    float n = texture2D(tNear, uv + vec2(cos(a)/asp, sin(a))*r).r;
    float d = n - l, k = exp(-d*d*0.45)*(1.2 - f);
    s += n*k; w += k;
  }
  float b = texture2D(tBroad, uv).r;
  float e = (s + l*0.15)/(w + 0.15);
  return mix(e, b, 0.3*exp(-(b - l)*(b - l)*0.25));
}
vec3 expose(vec3 c, vec2 uv, float ex, float asp){
  vec4 m = texture2D(tMeter, vec2(0.25, 0.5)), bal = texture2D(tMeter, vec2(0.75, 0.5));
  float gain = m.r + log2(ex);
  if (uLocal.x + uLocal.y + uLocal.z > 0.0) {
    float l = logL(c), mid = m.b;
    float b = baseAt(uv, l, asp), o = b - mid;
    float adj = o > 0.0 ? -max(o - 0.4, 0.0)*uLocal.y : -o*uLocal.x;
    adj = clamp(adj, -1.6, 1.4);
    // mid-scale detail, eased off across hard edges
    float n = texture2D(tNear, uv).r, d = l - n;
    adj += uLocal.z*d*exp(-d*d*0.8);
    gain += adj;
  }
  return c*exp2(gain)*bal.rgb*uWb;
}
// Display-referred finishing: vibrance, contrast with a soft toe and shoulder, split toning.
vec3 finish(vec3 c, float sat, float con){
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float ch = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  c = max(mix(vec3(l), c, sat*(1.0 + uTone.z*(1.0 - ch))), 0.0);
  // contrast about middle grey on brightness, so that hues hold
  l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float x = clamp(l, 0.0, 1.0), p = 0.46;
  float y = x < p ? p*pow(x/p, con) : 1.0 - (1.0 - p)*pow((1.0 - x)/(1.0 - p), con);
  y = mix(y, (x - p)*con + p, 0.35);
  // a soft toe keeps detail in the deepest shade
  y = y < 0.05 ? 0.05*exp((y - 0.05)/0.05) : y;
  y = max(y - uTone.x, 0.0)/(1.0 - uTone.x);
  float k = 0.78; if (y > k) y = mix(y, k + (1.0 - k)*(1.0 - exp(-(y - k)/(1.0 - k))), uTone.y);
  vec3 r = c*(y/max(l, 1e-4));
  vec3 q = (c - p)*con + p - uTone.x; q = mix(0.04*exp((q - 0.04)/0.04), q, step(0.04, q))/(1.0 - uTone.x);
  c = mix(r, q, 0.45);
  c *= mix(uShadeC, uHighC, smoothstep(0.08, 0.75, y));
  return c;
}
`;
export const gradeUniforms = () => ({ tMeter: U(null), tNear: U(null), tBroad: U(null), uLocal: U(new THREE.Vector4()), uTone: U(new THREE.Vector4()), uShadeC: U(new THREE.Color(1, 1, 1)), uHighC: U(new THREE.Color(1, 1, 1)), uWb: U(new THREE.Color(1, 1, 1)) });

export class Meter {
  constructor(g) {
    this.g = g; this.i = 0;
    const hdr = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false }; this.hdr = hdr;
    this.rt = [0, 1].map(() => new THREE.WebGLRenderTarget(2, 1, { ...hdr, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    this.cells = new THREE.WebGLRenderTarget(16, 9, hdr);
    // log brightness, and colour relative to it for white balance
    this.mFirst = mk(`uniform sampler2D tSrc; uniform vec2 uPx; ${LUM}
      void main(){ vec3 s = vec3(0.0); float l = 0.0;
        for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i - (i/2)*2), float(i/2))*2.0 - 1.0; vec3 c = clamp(texture2D(tSrc, vUv + o*uPx).rgb, 0.0, 64.0); l += logL(c); s += min(c, vec3(4.0)); }
        s *= 0.25; float y = max(lumR(s), 1e-4);
        gl_FragColor = vec4(l*0.25, clamp(s.r/y, 0.0, 4.0), clamp(s.b/y, 0.0, 4.0), 1.0); }`, { tSrc: U(null), uPx: U(new THREE.Vector2()) });
    this.mDown = mk(`uniform sampler2D tSrc; uniform vec2 uPx; void main(){
      vec4 c = texture2D(tSrc, vUv + uPx*vec2(-1.0, -1.0)) + texture2D(tSrc, vUv + uPx*vec2(1.0, -1.0)) + texture2D(tSrc, vUv + uPx*vec2(-1.0, 1.0)) + texture2D(tSrc, vUv + uPx*vec2(1.0, 1.0));
      gl_FragColor = c*0.25; }`, { tSrc: U(null), uPx: U(new THREE.Vector2()) });
    // uK: key, strength, lowest and highest gain. uJ: rate, exposure, guard, balance
    this.mAdapt = mk(`uniform sampler2D tSrc, tPrev; uniform vec4 uK, uJ; uniform vec2 uSpot;
      void main(){
        float s = 0.0, w = 0.0; vec2 ch = vec2(0.0); float cw = 0.0;
        for (int i = 0; i < 16; i++) for (int j = 0; j < 9; j++) {
          vec2 uv = (vec2(float(i), float(j)) + 0.5)/vec2(16.0, 9.0); vec4 c = texture2D(tSrc, uv);
          vec2 q = (uv - uSpot)*vec2(1.3, 1.5); float k = 0.2 + exp(-dot(q, q)*6.0);
          s += c.r*k; w += k;
          float ck = k*(1.0 - smoothstep(0.6, 1.6, abs(c.g - c.b))); ch += c.gb*ck; cw += ck; }
        float mean = s/w;
        // a second look that discounts the darkest and brightest parts
        float s2 = 0.0, w2 = 0.0, top = 0.0, tw = 0.0;
        for (int i = 0; i < 16; i++) for (int j = 0; j < 9; j++) {
          vec2 uv = (vec2(float(i), float(j)) + 0.5)/vec2(16.0, 9.0); float c = texture2D(tSrc, uv).r;
          vec2 q = (uv - uSpot)*vec2(1.3, 1.5); float k = 0.2 + exp(-dot(q, q)*6.0);
          float d = c - mean, t = k*(1.0 - 0.8*smoothstep(2.0, 4.5, abs(d)));
          s2 += c*t; w2 += t; float h = smoothstep(0.5, 2.5, d); top += c*h; tw += h; }
        mean = s2/max(w2, 1e-4);
        float ex = log2(uJ.y), seen = mean + ex;
        float want = clamp((log2(uK.x) - seen)*uK.y, log2(uK.z), log2(uK.w));
        // never open up so far that the bright parts burn out
        if (tw > 1.0) { float hi = top/tw + ex; want = min(want, max(uJ.z - hi, min(want, 0.0))); }
        vec4 was = texture2D(tPrev, vec2(0.25, 0.5)), wasB = texture2D(tPrev, vec2(0.75, 0.5));
        // the eye closes faster than it opens
        float k = uJ.x >= 1.0 ? 1.0 : 1.0 - exp(-uJ.x*(want < was.r ? 2.2 : 1.2));
        float k2 = uJ.x >= 1.0 ? 1.0 : 1.0 - exp(-uJ.x*1.0);
        if (vUv.x < 0.5) { gl_FragColor = vec4(mix(was.r, want, k), exp2(seen), mix(was.b, mean, k2), 1.0); return; }
        vec2 cc = cw > 1e-3 ? ch/cw : vec2(1.0);
        vec3 avg = vec3(cc.x, max((1.0 - 0.2126*cc.x - 0.0722*cc.y)/0.7152, 0.2), cc.y);
        vec3 bal = clamp(pow(vec3(1.08, 1.0, 0.88)/max(avg, vec3(0.2)), vec3(uJ.w)), vec3(0.82), vec3(1.25));
        bal /= dot(bal, vec3(0.2126, 0.7152, 0.0722));
        gl_FragColor = vec4(mix(wasB.rgb, bal, k2), 1.0); }`, { tSrc: U(null), tPrev: U(null), uK: U(new THREE.Vector4()), uJ: U(new THREE.Vector4()), uSpot: U(new THREE.Vector2(0.5, 0.5)) });
  }
  dispose() { for (const t of this.chain || []) t.dispose(); this.chain = null; }
  run(src, dt, cut, F) {
    const g = this.g, G = g.grade, local = g.q.local > 0;
    if (!this.chain) {
      this.chain = []; let w = Math.max(32, g.W >> 2), h = Math.max(18, g.H >> 2);
      if (!local) { w = 64; h = 36; }
      for (let i = 0; i < 6; i++) this.chain.push(new THREE.WebGLRenderTarget(Math.max(4, w >> (i >> 1)), Math.max(4, h >> (i >> 1)), this.hdr));
    }
    const [a, a2, b, b2, c, c2] = this.chain, f = this.mFirst.uniforms, d = this.mDown.uniforms;
    f.tSrc.value = src.texture; f.uPx.value.set(0.25 / a.width, 0.25 / a.height); g.pass(this.mFirst, a);
    const down = (s, t) => { d.tSrc.value = s.texture; d.uPx.value.set(0.5 / t.width, 0.5 / t.height); g.pass(this.mDown, t); };
    down(a, b); down(b, c); down(c, this.cells);
    const u = this.mAdapt.uniforms, from = this.rt[this.i], to = this.rt[this.i ^= 1];
    u.tSrc.value = this.cells.texture; u.tPrev.value = from.texture; u.uK.value.set(G.key, G.adapt, G.adaptLo, G.adaptHi);
    u.uJ.value.set(cut ? 1 : g.holdMeter ? 0 : Math.min(dt, 0.5), G.exposure, G.guard, G.balance);
    u.uSpot.value.set(0.5 - (g.sx || 0), 0.5 + (g.sy || 0));
    g.pass(this.mAdapt, to);
    F.tMeter.value = to.texture;
    if (local) { F.tNear.value = g.blur(a, a2, 1.2); g.blur(c, c2, 1.5); F.tBroad.value = g.blur(c, c2, 2.5); F.uLocal.value.set(G.open * (g.dof.cine ? 0.6 : 1), G.hold, G.clarity * (g.dof.cine ? 0.4 : 1), 0); }
    else { F.tNear.value = a.texture; F.tBroad.value = c.texture; F.uLocal.value.set(0, 0, 0, 0); }
    F.uTone.value.set(G.toe, G.shoulder, G.vibrance, 0); F.uShadeC.value.copy(G.shade); F.uHighC.value.copy(G.high); F.uWb.value.copy(G.wb);
  }
  /** What the meter last saw. Stalls the GPU; for tools only. */
  read() {
    const b = new Uint16Array(8); this.g.r.readRenderTargetPixels(this.rt[this.i], 0, 0, 2, 1, b); const v = Array.from(b, x => THREE.DataUtils.fromHalfFloat(x));
    return { gain: 2 ** v[0], avg: v[1], bal: v.slice(4, 7) };
  }
}

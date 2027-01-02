// Measures the brightness of the frame on the GPU and eases exposure toward what the look asks for.
// The result stays on the GPU: one texel holding (stops, metered level, bright end, 1).
import * as THREE from '../vendor/three.module.min.js';
import { EXPOSE } from './exposure.js';
import { glf } from './glsl.js';

const W = 32, H = 18, BINS = 24, LO = -11, HI = 3;
const U = v => ({ value: v });

const CELLS = /* glsl */`
uniform sampler2D tSrc; uniform highp sampler2D tDepth; uniform vec2 uCell;
void main(){
  float s = 0.;
  for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) {
    vec2 uv = vUv + (vec2(i, j) - 1.5) * .25 * uCell;
    s += log2(clamp(luma(safe(textureLod(tSrc, uv, 0.).rgb)), 1e-4, 64.));
  }
  float sky = step(.99999, textureLod(tDepth, vUv, 0.).r);
  gl_FragColor = vec4(s / 16., sky, 0., 1.);
}`;

const ADAPT = /* glsl */`
uniform highp sampler2D tCells, tPrev;
uniform vec4 uM;   // log2 of the look's exposure, log2 target, adapt, offset in stops
uniform vec4 uL;   // lowest and highest stops, ease up, ease down
uniform vec4 uS;   // subject uv, radius, weight
uniform vec3 uJ;   // share jumped at once, aspect, share of opening-up allowed
void main(){
  vec2 hist[${BINS}]; for (int i = 0; i < ${BINS}; i++) hist[i] = vec2(0.);
  float total = 0., sub = 0., sw = 0.;
  for (int y = 0; y < ${H}; y++) for (int x = 0; x < ${W}; x++) {
    vec2 c = texelFetch(tCells, ivec2(x, y), 0).rg, uv = (vec2(x, y) + .5) / vec2(${W}., ${H}.);
    float l = c.x + uM.x;
    vec2 d = (uv - .5) * vec2(1.6, 1.8);
    float w = (1. - ${glf(EXPOSE.centre)} * smoothstep(.2, 1., length(d))) * mix(1., .5, c.y);
    int b = clamp(int((l - ${glf(LO)}) / ${glf((HI - LO) / BINS)}), 0, ${BINS - 1});
    hist[b] += vec2(w, w * l); total += w;
    if (uS.w > 0.) { float k = 1. - smoothstep(uS.z * .5, uS.z, length((uv - uS.xy) * vec2(uJ.y, 1.))); sub += l * k; sw += k; }
  }
  float lo = total * ${glf(EXPOSE.trimLo)}, hi = total * ${glf(EXPOSE.trimHi)}, acc = 0., sum = 0., n = 0., high = ${glf(LO)};
  for (int i = 0; i < ${BINS}; i++) {
    if (hist[i].x <= 0.) continue;
    float a = acc, b = acc + hist[i].x, mid = hist[i].y / hist[i].x;
    float part = max(0., min(b, hi) - max(a, lo));
    sum += mid * part; n += part;
    if (a <= total * .95 && b >= total * .95) high = mid;
    acc = b;
  }
  float level = n > 0. ? sum / n : uM.y;
  if (sw > .5) level = mix(level, sub / sw, uS.w);
  float gap = uM.y - level;
  gap = sign(gap) * max(abs(gap) - ${glf(EXPOSE.deadEv)}, 0.);
  float ev = gap * uM.z;
  if (ev > 0.) ev = min(ev, max(0., clamp(uM.y + ${glf(Math.log2(EXPOSE.highlightK))}, ${glf(Math.log2(EXPOSE.highlightMin))}, ${glf(Math.log2(EXPOSE.highlight))}) - high)) * uJ.z;
  ev = clamp(ev, uL.x, uL.y) + uM.w;
  float was = texelFetch(tPrev, ivec2(0), 0).r;
  if (!(abs(was) < 16.)) was = ev;
  was = mix(was, ev, uJ.x);
  gl_FragColor = vec4(mix(was, ev, ev > was ? uL.z : uL.w), level, high, 1.);
}`;

// The level of each part of the frame and its surroundings, for opening shadows region by region.
const AROUND = /* glsl */`
uniform highp sampler2D tCells;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); float s = 0., w = 0.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    float k = exp(-float(x * x + y * y) * .3);
    s += texelFetch(tCells, clamp(p + ivec2(x, y), ivec2(0), ivec2(${W - 1}, ${H - 1})), 0).r * k; w += k;
  }
  gl_FragColor = vec4(s / w, 0., 0., 1.);
}`;

export function createMeter({ P, draw, hdr, common }) {
  const near = { ...hdr, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
  const cells = new THREE.WebGLRenderTarget(W, H, near), out = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, near));
  const c = P(CELLS, { tSrc: U(null), tDepth: common.tDepth, uCell: U(new THREE.Vector2(1 / W, 1 / H)) });
  const around = new THREE.WebGLRenderTarget(W, H, hdr), ar = P(AROUND, { tCells: U(cells.texture) });
  const A = { tCells: U(cells.texture), tPrev: U(null), uM: U(new THREE.Vector4()), uL: U(new THREE.Vector4()), uS: U(new THREE.Vector4()), uJ: U(new THREE.Vector3()) };
  const a = P(ADAPT, A);
  let i = 0;
  const M = {
    fresh: true,
    get texture() { return out[i].texture; },
    around: around.texture,
    // f: { m, lim, exposure, dt, jump, subject: [x, y, r, w] | null, aspect, hold, around }
    run(src, f) {
      c.uniforms.tSrc.value = src; draw(c, cells);
      if (f.around) draw(ar, around);
      const m = f.m;
      A.uM.value.set(Math.log2(Math.max(f.exposure, 1e-3)), Math.log2(m.target), m.adapt, m.ev);
      A.uL.value.set(f.lim[0], f.lim[1], 1 - Math.exp(-f.dt / EXPOSE.upSec), 1 - Math.exp(-f.dt / EXPOSE.downSec));
      if (f.subject) A.uS.value.set(...f.subject); else A.uS.value.set(0, 0, 1, 0);
      A.uJ.value.set(M.fresh ? 1 : f.jump || 0, f.aspect, f.hold ?? 1);
      A.tPrev.value = out[i].texture; i = 1 - i; draw(a, out[i]);
      M.fresh = false;
      return out[i].texture;
    },
    // Stalls; for tools only.
    read(r) { const b = new Uint16Array(4); r.readRenderTargetPixels(out[i], 0, 0, 1, 1, b); const [ev, level, high] = [...b].map(THREE.DataUtils.fromHalfFloat); return { ev, level: 2 ** level, high: 2 ** high }; },
    dispose() { cells.dispose(); around.dispose(); out.forEach(t => t.dispose()); },
  };
  return M;
}

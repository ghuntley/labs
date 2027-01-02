// Meters each frame and corrects what one fixed exposure per place gets wrong: views far too dark
// or too bright, shadows veiled by haze and highlights that never get bright. Well exposed views
// pass through nearly untouched. Values are stops (log2 of luminance).
// `correct` and `remap` mirror the GLSL below so that tests can check the behaviour.

export const TONE = {
  keyLo: -3.7, keyHi: -2.2,        // average brightness left alone
  pull: 0.6, up: 1.0, down: 0.7,   // share of any excess corrected, and the most stops either way
  black: -5.0, deep: 0.6, deepMax: 0.8,   // where the shadows should sit, how far to move them there, at most
  white: -1.4, lift: 0.45, liftMax: 0.5,  // the same for highlights
  crush: -5.6, open: 0.8,          // shadows darker than this are opened up a little
  stretch: 1.5, soft: 0.25,        // steepest slope, and how it eases off far from the middle
  clarity: 0.14,                   // local contrast
  adaptSec: 1.2,
};
export const METER = [48, 28];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// avg, lo, hi: metered stops of the middle, the shadows and the highlights. k scales the whole correction.
export function correct(avg, lo, hi, k = 1, t = TONE) {
  const over = avg < t.keyLo ? t.keyLo - avg : avg > t.keyHi ? t.keyHi - avg : 0;
  const ev = clamp(over * t.pull, -t.down, t.up) * k, A = avg + ev, L = lo + ev, H = hi + ev;
  const tl = L - Math.min(Math.max(L - t.black, 0) * t.deep * k, t.deepMax);
  const th = H + Math.min(Math.max(t.white - H, 0) * t.lift * k, t.liftMax);
  const low = L < t.crush ? 1 - (1 - clamp((A - (L + (t.crush - L) * 0.5)) / (A - L), t.open, 1)) * k : clamp((A - tl) / Math.max(A - L, 0.4), 1, t.stretch);
  return { ev, mid: A, low, high: clamp((th - A) / Math.max(H - A, 0.4), 1, t.stretch) };
}
export function remap(s, c, t = TONE) {
  const d = s + c.ev - c.mid, e = ((d < 0 ? c.low : c.high) - 1) * d;
  return c.mid + d + e / (1 + Math.abs(d) * t.soft);
}

const f = v => v.toFixed(4);
export const TONE_GLSL = `
vec4 correct(vec3 e, float k){
  float over = e.x<${f(TONE.keyLo)} ? ${f(TONE.keyLo)}-e.x : e.x>${f(TONE.keyHi)} ? ${f(TONE.keyHi)}-e.x : 0.0;
  float ev = clamp(over*${f(TONE.pull)}, ${f(-TONE.down)}, ${f(TONE.up)})*k; vec3 m = e+ev;
  float tl = m.y-min(max(m.y-(${f(TONE.black)}),0.0)*${f(TONE.deep)}*k, ${f(TONE.deepMax)});
  float th = m.z+min(max(${f(TONE.white)}-m.z,0.0)*${f(TONE.lift)}*k, ${f(TONE.liftMax)});
  float low = m.y<${f(TONE.crush)} ? 1.0-(1.0-clamp((m.x-(m.y+(${f(TONE.crush)}-m.y)*0.5))/(m.x-m.y),${f(TONE.open)},1.0))*k : clamp((m.x-tl)/max(m.x-m.y,0.4),1.0,${f(TONE.stretch)});
  return vec4(ev, m.x, low, clamp((th-m.x)/max(m.z-m.x,0.4),1.0,${f(TONE.stretch)})); }
vec3 tone(vec3 c, vec4 m, float local){
  float v = dot(c, vec3(0.2126,0.7152,0.0722)); if (v<=1e-5) return c;
  float d = log2(v)+m.x-m.y, e = ((d<0.0 ? m.z : m.w)-1.0)*d;
  return c*exp2(m.x+e/(1.0+abs(d)*${f(TONE.soft)})+local); }`;

// Screen treatments asked for with g.grade(), and the film stock every frame is printed on.
import { R } from './tuning.js';

// Uniforms the composite pass needs for these.
export const gradeUniforms = THREE => {
  const V = v => ({ value: v }), C = (r = 1, g = 1, b = 1) => V(new THREE.Color(r, g, b));
  return {
    uFxA: V(new THREE.Vector4()), uFxB: V(new THREE.Vector4()), uFxC: V(new THREE.Vector4()), uFxD: V(new THREE.Vector4()),
    uShade: C(), uHigh: C(), uStock: V(new THREE.Vector4(0, 0, 0, 0)), uPivot: V(0.5), uHalo: C(1, 0.45, 0.25), uBeat: V(new THREE.Vector4()),
    tSoft: V(null), uSoft: V(0), tHalo: V(null), uFilm: V(new THREE.Vector4()), uFilmS: C(), uFilmH: C(),
  };
};

// `motion` (0..1) is the player's comfort setting.
export function applyGrades(u, f, view, dt = 0) {
  const m = view.motion ?? 1, fl = view.flashK ?? 1, v = k => Math.max(0, Math.min(1.5, f[k] || 0));
  const S = view.gradeClock ||= { t: 0, beat: 0, still: 0, held: false };
  const fever = v('fever'), freeze = v('freeze');
  // a held frame holds its grain and its wobble too
  if (freeze > 0.5) { if (!S.held) { S.held = true; S.still = S.t; } } else { S.held = false; S.t += dt * (0.25 + 0.75 * m); }
  S.beat += dt * (R.feverBeatHz + fever * R.feverBeatRiseHz);
  const ph = S.beat % 1, thump = Math.exp(-ph * 9) + 0.6 * Math.exp(-Math.max(0, ph - 0.22) * 9) * (ph > 0.22 ? 1 : 0);
  u.uFxA.value.set(v('haze'), fever * (0.6 + 0.4 * m), v('drain'), freeze);
  u.uFxB.value.set(v('warp') * m, v('underwater'), v('drunk') * (0.4 + 0.6 * m), v('mono'));
  u.uFxC.value.set(v('grain'), v('scope'), m, S.held ? S.still : S.t);
  u.uFxD.value.set(v('bleach'), v('rush') * m, v('vhs'), v('chill'));
  const rich = (view.q?.mat ?? 2) >= 2, crisp = rich ? (view.stock?.crisp || 0) * (1 - Math.min(1, v('haze') + v('underwater'))) : 0;
  u.uBeat.value.set(thump * (0.2 + 0.8 * Math.min(m, fl)), view.sea?.own ? 1 : 0, crisp, 0);
  u.uSoft.value = Math.max(v('haze'), v('drunk') * 0.8, fever * 0.5, v('underwater') * 0.5, crisp, rich && u.uFilm.value.w > 0 ? 0.01 : 0);
  // on the lowest tier only the stronger treatments have the soft copy of the frame
  if (!rich && u.uSoft.value < 0.3) u.uSoft.value = 0;
}

// Needs HEAD, COC and LIT from post.js before it.
export const GRADE = rich => `
uniform vec4 uFxA, uFxB, uFxC, uFxD, uStock, uBeat; uniform vec3 uShade, uHigh, uHalo; uniform sampler2D tSoft, tHalo; uniform float uSoft, uPivot; uniform vec4 uFilm; uniform vec3 uFilmS, uFilmH;
// uFxA: haze, fever, drain, freeze. uFxB: warp, underwater, drunk, mono. uFxC: grain, scope, motion, clock.
// uFxD: bleach, rush, vhs, chill. uStock: vibrance, toe, halation, fringe. uBeat: heartbeat, own water, crispness.
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float aspect(){ return uPx.y / uPx.x; }
// Coordinates in which the shorter side of the frame runs -0.5..0.5.
vec2 lens(vec2 uv){ float a = aspect(); return (uv - 0.5) * (a > 1.0 ? vec2(a, 1.0) : vec2(1.0, 1.0 / a)); }

// Where each treatment bends the picture.
vec2 bend(vec2 uv){
  float T = uFxC.w, M = uFxC.z, haze = uFxA.x, fever = uFxA.y, warp = uFxB.x, sea = uFxB.y, drunk = uFxB.z * M;
  vec2 q = lens(uv); float r = length(q), a = aspect(); vec2 k = a > 1.0 ? vec2(1.0 / a, 1.0) : vec2(1.0, a);
  vec2 o = vec2(0.0);
  if (warp > 0.001) { // the room breathes: a swelling lens and slow rolling waves
    float br = sin(T * 1.6) * 0.5 + 0.5;
    o -= q * (0.10 + 0.10 * br) * warp * (1.0 - smoothstep(0.0, 0.9, r));
    o += vec2(sin(q.y * 7.0 + T * 1.7 + sin(q.x * 3.0 + T)), cos(q.x * 6.0 + T * 1.3 + sin(q.y * 4.0 - T * 0.7))) * 0.016 * warp * (0.4 + r);
    float tw = sin(T * 0.8) * 0.12 * warp * (1.0 - smoothstep(0.1, 0.8, r)); o += vec2(-q.y, q.x) * tw;
  }
  if (fever > 0.001) { float w = fever * M;
    o -= q * 0.035 * uBeat.x * w;
    o += vec2(sin(q.y * 23.0 + T * 5.0), cos(q.x * 19.0 - T * 4.0)) * 0.0025 * w * smoothstep(0.15, 0.7, r); }
  if (sea > 0.001) o += vec2(sin(q.y * 11.0 + T * 1.4) + sin(q.y * 5.0 - T), cos(q.x * 9.0 + T * 1.1) + cos(q.x * 4.0 + T * 0.6)) * 0.0022 * sea * M;
  if (drunk > 0.001) { o += vec2(sin(T * 0.9), cos(T * 0.7)) * 0.012 * drunk; o -= q * 0.05 * drunk * (0.6 + 0.4 * sin(T * 1.3)); }
  if (haze > 0.001) o += vec2(sin(q.y * 4.0 + T * 0.5), cos(q.x * 3.0 + T * 0.4)) * 0.003 * haze * M;
  if (uFxD.z > 0.001) { float line = floor(uv.y * 240.0); float band = smoothstep(0.96, 1.0, sin(uv.y * 3.0 - T * 0.8));
    o.x += ((hash(vec2(line, floor(T * 25.0))) - 0.5) * 0.002 + band * 0.012 * M) * uFxD.z; }
  if (uFxC.y > 0.001) o += q * r * r * 0.25 * uFxC.y; // the curve of the glass
  return clamp(uv + o * k, 0.001, 0.999);
}

// Samples the scene, split, doubled or smeared as the treatments ask.
vec3 gather(vec2 uv){
  float T = uFxC.w, M = uFxC.z, fever = uFxA.y, drunk = uFxB.z, sea = uFxB.y;
  vec2 q = uv - 0.5; float r2 = dot(q, q);
  float fringe = uStock.w + fever * (0.006 + 0.008 * uBeat.x) + uFxB.x * 0.006 + sea * 0.004 + uFxC.y * 0.012 + uFxD.y * 0.015;
  vec3 c = texture2D(tCol, uv).rgb;
  if (fringe > 0.0005) { vec2 d = q * fringe * (0.2 + r2 * 2.5); c.r = texture2D(tCol, uv + d).r; c.b = texture2D(tCol, uv - d).b; }
  if (drunk > 0.001) { // seeing double, the two images drifting apart and together
    float s = (0.5 + 0.5 * sin(T * 0.8)) * 0.6 + 0.4; vec2 d = vec2(cos(T * 0.6), sin(T * 0.45) * 0.5) * 0.035 * drunk * s * (0.4 + 0.6 * M);
    vec3 g = texture2D(tCol, uv + d).rgb;
    ${rich ? 'g = mix(g, texture2D(tCol, uv - d * 0.6).rgb, 0.3);' : ''}
    c = mix(c, max(g, c * 0.6) * 0.5 + g * 0.5, 0.5 * min(1.0, drunk * 1.4));
  }
  if (uFxD.y > 0.001) { vec3 a = c; float e = smoothstep(0.02, 0.3, r2) * uFxD.y;
    for (int i = 1; i < ${rich ? 8 : 4}; i++) a += texture2D(tCol, uv - q * e * 0.012 * float(i)).rgb; c = a / ${rich ? 8 : 4}.0; }
  if (uFxD.z > 0.001) { vec3 s = texture2D(tCol, uv + vec2(0.006, 0.0)).rgb; float l = luma(c); c = mix(c, s * (l / max(luma(s), 1e-3)), uFxD.z * 0.8); }
  return c;
}

// Before tone mapping: crispness, diffusion, water and the glow round edges. uExp must be declared before this.
vec3 develop(vec3 c, vec2 uv, float z, vec3 bl){
  float T = uFxC.w, haze = uFxA.x, fever = uFxA.y, sea = uFxB.y, drunk = uFxB.z;
  vec2 q = lens(uv); float r = length(q);
  if (uSoft > 0.001) {
    vec3 s = texture2D(tSoft, uv).rgb; float edge = smoothstep(0.12, 0.65, r);
    ${rich ? `if (uBeat.z > 0.0) { // crispness: each patch stands out a little more from its surroundings
      float d = log2((luma(c) + 0.02) / (luma(s) + 0.02)); c *= exp2(clamp(d, -0.8, 0.8) * uBeat.z); }` : ''}
    // haze: a diffusion filter, soft at the edges and glowing in the highlights
    c = mix(c, s, min(0.75, haze * haze * 0.3 + haze * 0.5 * edge));
    c += max(s - c, 0.0) * haze * 0.35 * smoothstep(0.1, 0.8, luma(s) * uExp);
    c = mix(c, s, min(drunk, 1.0) * (0.1 + 0.5 * edge) * (0.7 + 0.3 * sin(T * 1.1)));
    c = mix(c, s, fever * 0.4 * edge);
    c = mix(c, s, sea * smoothstep(15.0, 50.0, z) * 0.5);
  }
  if (sea > 0.001) { // water drinks the red first, the more of it the further off
    vec3 tr = exp(-min(z, 60.0) * vec3(0.06, 0.01, 0.003));
    c *= mix(vec3(1.0), tr, min(sea, 1.0) * (uBeat.y > 0.5 ? 0.4 : 0.6));
  }
  c += bl * (haze * 0.3 + drunk * 0.12 + fever * 0.1 + sea * 0.1);
  c += bl * uHalo * uStock.z; // halation: red light scattered back through the film
  ${rich ? `if (uFilm.z > 0.0) { // the tight red fringe where a highlight bleeds into the dark beside it
    vec3 h = texture2D(tHalo, uv).rgb; float e = max(luma(h) - luma(c) * 0.8, 0.0); c += vec3(1.0, 0.28, 0.1) * e * uFilm.z; }
  if (uFilm.w > 0.0 && uSoft > 0.001) c = mix(c, max(c, texture2D(tSoft, uv).rgb), uFilm.w); // a breath of diffusion` : ''}
  return c;
}

// After tone mapping, in linear light.
vec3 tone(vec3 c, vec2 uv, float sat){
  float T = uFxC.w, haze = uFxA.x, fever = uFxA.y, drain = uFxA.z, freeze = uFxA.w, drunk = uFxB.z, mono = uFxB.w, sea = min(uFxB.y, 1.0);
  float l = luma(c);
  // split toning: one colour in the shadows, another in the lights
  c *= mix(mix(uShade, uHigh, smoothstep(0.02, 0.5, l)), vec3(1.0), sea);
  if (uFilm.x > 0.0) { // the print stock: green-teal in the shadows, warmth held in the mids, colour thinning toward black and white
    float t = smoothstep(0.01, 0.35, l);
    vec3 f = c * mix(uFilmS, uFilmH, t);
    float fl = luma(f); f *= l / max(fl, 1e-5);
    float keep = mix(0.72, 1.0, smoothstep(0.0, 0.08, l)) * mix(1.0, 0.8, smoothstep(0.5, 1.0, l));
    f = mix(vec3(l), f, keep);
    c = mix(c, f, uFilm.x * (1.0 - sea)); }
  // vibrance lifts middling colours most, leaves greys grey and holds back what is already loud
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), ch = (mx - mn) / max(mx, 1e-3);
  l = luma(c);
  float push = sat * (1.0 + uStock.x * smoothstep(0.08, 0.3, ch) * (1.0 - smoothstep(0.45, 0.85, ch)));
  push = mix(push, min(push, 1.0 + max(sat - 1.0, 0.0) * 0.5), smoothstep(0.65, 0.95, ch));
  c = max(mix(vec3(l), c, push), 0.0);
  if (sea > 0.001) c = mix(c, c * vec3(0.55, 0.95, 1.15) + vec3(0.0, 0.016, 0.034), sea * (uBeat.y > 0.5 ? 0.5 : 1.0));
  if (haze > 0.001) c = mix(c, c * vec3(1.06, 1.0, 0.9), min(haze, 1.0) * 0.6);
  if (drunk > 0.001) { l = luma(c); c = mix(c, max(mix(vec3(l), c, 1.2), 0.0) * vec3(1.07, 0.99, 0.93), min(drunk, 1.0) * 0.7); }
  if (fever > 0.001) { // sickly: cold teal shadows, hot skin, colours pushed and swimming
    l = luma(c); float sw = sin(T * 0.7) * 0.5 + 0.5;
    vec3 f = max(mix(vec3(l), c, 1.25), 0.0);
    f *= mix(vec3(0.72, 1.06, 1.22), vec3(1.08, 0.97, 1.0), smoothstep(0.02, 0.3, l));
    f = mix(f, f.gbr * vec3(1.2, 0.9, 1.0), 0.1 * sw * uFxC.z);
    c = mix(c, f * (1.0 + 0.1 * uBeat.x), min(1.0, fever * 1.2));
  }
  if (drain > 0.001) { // the colour goes out of the world, leaving it cold and flat; a little red lingers
    l = luma(c); float keep = smoothstep(0.05, 0.3, c.r - max(c.g, c.b)) * 0.25;
    vec3 d = mix(vec3(l), c, 0.12 + keep) * vec3(0.9, 0.98, 1.08);
    c = mix(c, d * 0.92 + 0.006, min(1.0, drain));
  }
  if (uFxD.w > 0.001) { l = luma(c); c = mix(c, mix(vec3(l), c, 0.6) * vec3(0.75, 0.98, 1.25), uFxD.w); }
  if (uFxD.x > 0.001) { l = luma(c); vec3 b = mix(vec3(l), c, 0.45); b = b * b / (b + 0.12) * 1.25; c = mix(c, b, uFxD.x); }
  if (freeze > 0.001) { // the freeze frame: a hard, sun-faded print, amber in the lights and brown in the shadows
    l = luma(c); vec3 p = mix(vec3(l), c, 0.55);
    p = p * mix(vec3(1.05, 0.82, 0.62), vec3(1.22, 1.0, 0.68), smoothstep(0.02, 0.5, l));
    c = mix(c, p * 1.05 + vec3(0.012, 0.005, 0.0), freeze * 0.85);
  }
  if (mono > 0.001) { // silver print through a red filter
    float m = dot(c, vec3(0.42, 0.48, 0.10)); c = mix(c, vec3(m) * vec3(1.0, 0.99, 0.97), mono); }
  return c;
}

// In display space.
vec3 print_(vec3 c, vec2 uv, float con){
  float haze = uFxA.x, fever = uFxA.y, drain = uFxA.z, freeze = uFxA.w, mono = uFxB.w, sea = uFxB.y, drunk = uFxB.z;
  vec2 q = lens(uv); float r = length(q);
  con *= 1.0 + freeze * 0.22 + mono * 0.2 + fever * 0.1 + uFxD.x * 0.15 - drain * 0.1 - haze * 0.04;
  // contrast about the middle grey, rolled off at both ends so that neither clips
  c = clamp(c, 0.0, 1.0);
  float pv = uPivot, ph = 1.0 - pv;
  vec3 lo = pv * pow(c / pv, vec3(con)), hi = 1.0 - ph * pow(max(1.0 - c, 0.0) / ph, vec3(con));
  // part of it on brightness alone, so that strong colour is not pushed further still
  vec3 pc = mix(lo, hi, step(pv, c));
  float pl = luma(c), ql = pl < pv ? pv * pow(pl / pv, con) : 1.0 - ph * pow((1.0 - pl) / ph, con);
  c = clamp(mix(pc, c * (ql / max(pl, 1e-3)), 0.4), 0.0, 1.0);
  if (uFilm.y > 0.0) { // a deeper toe that leaves the highlights where they are
    float y = luma(c), y2 = y * mix(1.0 - uFilm.y, 1.0, smoothstep(0.0, 0.55, y)); c *= y2 / max(y, 1e-4); }
  c = max(c - uStock.y, 0.0) / (1.0 - uStock.y);
  c += min(haze, 1.0) * min(haze, 1.0) * 0.015 * vec3(1.0, 0.9, 0.75) + drain * 0.012;
  if (freeze > 0.001) { // burnt edges and a breath of light leaking in at one side
    float burn = smoothstep(0.35, 1.0, r + (vnoise(q * 5.0) - 0.5) * 0.12);
    c *= 1.0 - burn * 0.55 * freeze;
    c += vec3(0.5, 0.16, 0.03) * smoothstep(0.75, 1.0, uv.x + (vnoise(vec2(uv.y * 3.0, 1.0)) - 0.5) * 0.2) * 0.35 * freeze;
  }
  if (fever > 0.001) c = mix(c, c * vec3(0.55, 0.12, 0.1), smoothstep(0.3, 0.95, r) * min(1.0, fever) * (0.45 + 0.4 * uBeat.x));
  if (sea > 0.001) c *= 1.0 - smoothstep(0.45, 1.1, r) * 0.25 * min(sea, 1.0);
  if (drunk > 0.001) c *= 1.0 - smoothstep(0.3, 1.0, r) * 0.45 * min(drunk, 1.0);
  if (mono > 0.001) c *= 1.0 - smoothstep(0.35, 1.0, r) * 0.4 * mono;
  if (uFxD.z > 0.001) c *= 1.0 - uFxD.z * 0.12 * (0.5 + 0.5 * sin(uv.y * 900.0));
  return c;
}

// Film grain: clumps of silver, strongest in the middle tones, renewed 24 times a second.
vec3 grain(vec3 c, vec2 uv, float base){
  float amt = base + uFxC.x * 0.075 + uFxA.w * 0.06 + uFxB.w * 0.04 + uFxA.z * 0.02 + uFxA.y * 0.025 + uFxD.x * 0.03 + uFxD.z * 0.05;
  float fr = floor(uFxC.w * 24.0); vec2 seed = vec2(fract(fr * 0.618) * 311.0, fract(fr * 0.382) * 173.0);
  float size = max(1.0, min(1.0 / uPx.x, 1.0 / uPx.y) / 720.0) * (1.2 + uFxC.x * 0.8 + uFxA.w * 0.8);
  vec2 p = uv / uPx / size + seed;
  float n = vnoise(p) - 0.5;
  ${rich ? 'n = n * 0.75 + (vnoise(p * 0.5 + 17.0) - 0.5) * 0.6;' : ''}
  float l = luma(c), w = 0.35 + 2.6 * l * (1.0 - l);
  vec3 g = vec3(n);
  ${rich ? 'g += (vec3(hash(floor(p)), hash(floor(p) + 7.1), hash(floor(p) + 3.3)) - 0.5) * 0.35 * (1.0 - uFxB.w);' : ''}
  c += g * amt * w * 1.1 * (uFxC.y > 0.5 ? 0.6 : 1.0);
  if (uFxA.w > 0.5) { // dust on the print
    vec2 cell = floor(uv / uPx / 40.0); float h = hash(cell + seed);
    if (h > 0.985) { vec2 o = fract(uv / uPx / 40.0) - 0.5 - (vec2(hash(cell), hash(cell + 3.0)) - 0.5) * 0.6; c *= mix(1.0, 0.55, 1.0 - smoothstep(0.02, 0.05, length(o))); }
  }
  return c;
}

// A rifle sight: round field, heavy posts and fine cross hairs.
vec3 sight(vec3 c, vec2 uv){
  float k = uFxC.y; if (k < 0.001) return c;
  vec2 a = lens(uv); float r = length(a), px = max(uPx.x, uPx.y);
  float field = 1.0 - smoothstep(0.435, 0.455, r);
  vec3 s = c * (1.0 - 0.6 * smoothstep(0.25, 0.45, r)) * vec3(0.97, 1.0, 0.98);
  vec2 d = abs(a); float fine = max(0.0012, px * 0.8);
  float post = smoothstep(0.16, 0.2, max(d.x, d.y));
  float w = mix(fine, 0.006, post);
  float line = 1.0 - smoothstep(w, w + px, min(d.x, d.y));
  vec2 t = abs(fract(a / 0.04 + 0.5) - 0.5) * 0.04; // range marks
  float tick = (1.0 - smoothstep(fine, fine + px, min(max(t.x, d.y - 0.007), max(t.y, d.x - 0.007)))) * (1.0 - post);
  s *= 1.0 - max(line, tick) * 0.92;
  return mix(c, s * field, k);
}
`;

// Shading for Shardplate, soldiers' steel, carapace and the marbled skin of singers.
// Pieces built by tests/stormlight/art/armoury.py carry a kind (16 and up), coordinates across
// and along each plate, and the plate's size in metres.

import * as THREE from './three.js';

export const ARMOUR_CELLS = 4;
const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** Carapace comes with the skin beneath it and the crest over the skull. */
export function outfit(parts) {
  return parts.includes('carapace') ? [...parts.filter(p => p !== 'forearms' && p !== 'upperarms').map(p => (p === 'suit' ? 'hide' : p)), 'warcrest'] : parts;
}

/** Albedo of a piece of armour. Returns [roughness, metalness] used when the full shader is off. */
export function armourTint(c, kind, slot) {
  const k = kind - 16, l = lum(c);
  if (k === 4 || k === 5) {
    // chitin: earthier and deeper than the swatch
    const s = 0.85, g = 0.75 / (1 + 1.0 * l), warm = 1 + 0.2 * Math.min(1, Math.max(0, (c.r - c.g) / Math.max(c.r, 1e-3)));
    c.setRGB((l + (c.r - l) * s) * g * 1.05 + 0.012, (l + (c.g - l) * s) * g * warm + 0.008, (l + (c.b - l) * s) * g + 0.006);
    return [0.42, 0];
  }
  if (k === 10) { const g = 0.36 / (1 + 0.8 * l), s = 0.7; c.setRGB((l + (c.r - l) * s) * g, (l + (c.g - l) * s) * g, (l + (c.b - l) * s) * g); return [0.5, 0]; }
  if (k === 6 || k === 7) return [0.15, 0];
  if (k === 8) { c.setRGB(0.05 + c.r, 0.05 + c.g, 0.055 + c.b); return [0.55, 0.6]; }
  if (k === 9) return [0.55, 0];
  if (k === 11) return slot === 4 ? [0.6, 0] : [0.85, 0];
  if (slot === 11) return [0.7, 0];
  // enamel and metal: hold back the most saturated paints
  const mx = Math.max(c.r, c.g, c.b), mn = Math.min(c.r, c.g, c.b), sat = (mx - mn) / Math.max(mx, 1e-3);
  const s = k === 2 ? 0.85 : 0.8, g = (k === 3 ? 0.95 : 0.9) / (1 + 0.5 * l) * (1 + 0.5 * sat * (1 - l));
  c.setRGB((l + (c.r - l) * s) * g + 0.02, (l + (c.g - l) * s) * g + 0.02, (l + (c.b - l) * s) * g + 0.022);
  return [k === 3 ? 0.42 : 0.32, 0.85];
}

export const armourUniforms = () => ({ uGlowC: { value: new THREE.Color() }, uPlate: { value: new THREE.Vector4(0, 0, 1, 0) } });
export function armUniforms(u, look) {
  const c = new THREE.Color(look.metal || '#8a9098'), mx = Math.max(c.r, c.g, c.b), mn = Math.min(c.r, c.g, c.b), sat = (mx - mn) / Math.max(mx, 1e-3);
  const hsl = c.getHSL({}); const gold = hsl.h > 0.07 && hsl.h < 0.16 && hsl.l > 0.2;
  u.uGlowC.value.set(look.glow || '#60c0ff');
  u.uPlate.value.set(look.aura ? 1 : 0, gold ? 0.15 : Math.min(1, Math.max(0, (sat - 0.3) * 2)), 1, 0);
}

/** Marbled singer skin. Needs vRest, uBrow, uMarble. */
export const MARBLE = `
// x: how much of the second colour, y: a fine vein, z: slow drift
vec3 bands(float ph, vec3 w, float sd) {
  float w1 = sin(ph) + 0.35 * sin(ph * 0.47 + w.z * 1.5 + sd) + 0.12 * sin(ph * 3.1 + w.x * 4.0);
  float th = (sd > 20.0 ? 0.3 : 0.7) + 0.2 * sin(sd * 3.0);
  float aa = max(fwidth(w1) * 1.2, 0.08);
  float band = smoothstep(th - aa, th + aa, w1);
  float v2 = sin(ph * 2.0 + 1.9 + 0.6 * sin(w.y * 5.0)), a2 = fwidth(v2);
  float vein = smoothstep(0.9 - a2, 0.96, v2) * smoothstep(th - 1.0, th - 0.2, w1) * (1.0 - band) * (1.0 - smoothstep(0.5, 1.5, a2));
  return vec3(band, vein, sin(ph * 0.31 + w.x) * 0.5 + 0.5);
}
vec3 marble(vec3 rest, float seed) {
  float k = 1.7 / max(uBrow, 1.0); vec3 p = rest * k; float sd = seed * 40.0;
  vec3 q = vec3(abs(p.x), p.y - 1.7, p.z);
  // on the limbs the bands wrap around the bone
  float arm = smoothstep(0.16, 0.26, q.x) * step(-0.45, q.y);
  vec3 w = q * 12.0;
  w += 0.5 * sin(w.yzx * vec3(1.3, 1.1, 1.2) + sd) + 0.22 * sin(w.zxy * vec3(2.9, 3.3, 2.7) + sd * 1.7) + 0.07 * sin(w.yzx * 8.0 + sd);
  float body = (w.x * 1.3 - w.y * 1.8 + w.z * 0.8) * 1.7;
  float limb = (w.x * 2.4 + w.y * 1.0 + w.z * 1.2) * 1.8;
  float ph = mix(body, limb, arm) + sd + 1.2 * sin(w.y * 1.1 + w.x * 0.9 + sd * 0.3);
  // the face: sweeps from the bridge of the nose out over the cheeks and up the brow
  vec3 f = q * 26.0;
  f += 0.45 * sin(f.yzx * 1.5 + sd) + 0.18 * sin(f.zxy * 3.7 + sd * 2.0) + 0.05 * sin(f.yzx * 11.0);
  float fp = (f.x * 1.1 - f.y * 1.05 + f.z * 0.5) * 2.3 + sd + 1.0 * sin(f.y * 1.2 + f.x * 0.9 + sd * 0.7);
  float hd = smoothstep(-0.24, -0.12, q.y) * (1.0 - arm);
  return mix(bands(ph, w, sd), bands(fp, f * 0.5, sd), hd);
}
vec3 marbleColor(vec3 m, float seed, float l) {
  vec3 red = mix(vec3(0.16, 0.052, 0.044), vec3(0.12, 0.044, 0.04), m.z);
  vec3 other = seed > 0.5 ? mix(vec3(0.04, 0.032, 0.034), vec3(0.06, 0.046, 0.046), m.z) : mix(vec3(0.33, 0.28, 0.25), vec3(0.28, 0.23, 0.2), m.z);
  return mix(red, other, max(m.x * 0.92, m.y * 0.45)) * l;
}`;

export const ARMOUR_PARS = `
uniform vec3 uGlowC; uniform vec4 uPlate; // x: 1 for living Plate, y: how painted, z: glow strength
float gArm = 0.0, gCoat = 0.0, gMetal = -1.0; vec3 gEmit = vec3(0.0); vec2 gBump = vec2(0.0);
float aline(float d, float w, float aa) { return 1.0 - smoothstep(w, w + aa, abs(d)); }
// A glyph of the old knights: nested arcs and rays in a unit cell.
float glyph(vec2 q, float aa) {
  float r = length(q), a = atan(q.y, q.x);
  float g = aline(r - 0.42, 0.012, aa) + aline(r - 0.34, 0.008, aa) * step(0.3, fract(a * 1.6));
  g += aline(r - 0.16, 0.012, aa);
  float ray = abs(fract(a / 6.2832 * 10.0) - 0.5) * r * 0.63;
  g += aline(ray, 0.01, aa) * step(0.18, r) * step(r, 0.32);
  vec2 d = abs(q); g += aline(d.x + d.y - 0.1, 0.012, aa);
  return clamp(g, 0.0, 1.0);
}
`;

/** Runs after the generic surface code. Inputs: kind, px, base, rgh, dn, det, relief. */
export const ARMOUR = `
if (kind > 15.5 && kind != 25.0) {
  float K = kind - 16.0; vec2 sz = max(vSurf.xy, vec2(0.01)); float sd = vCut.y;
  vec2 uv = vMapUv, m = uv * sz; float aa = max(px, 0.0006);
  float near = 1.0 - smoothstep(0.004, 0.012, px);
  vec2 e2 = min(m, sz - m); float edge = min(e2.x, e2.y), tip = sz.y - m.y, cx = m.x - sz.x * 0.5;
  vec4 mo = texture(uDetail, vec3(m * 2.3 + sd * 7.0, 14.0));
  vec3 an = abs(vRestN); vec2 wq = an.x > an.z ? vRest.zy : vRest.xy; wq += vRest.y * an.y;
  vec3 wm = texture2D(tWear, wq * 2.1 + sd).rgb;
  gArm = 1.0; dn = vec3(0.0); det = 0.5;
  bool hoop = K == 15.0 || K == 16.0;
  if (K < 3.5 || K > 11.5) {
    // ---- metal
    bool steel = K == 3.0, trim = K == 2.0;
    vec3 dt = texture(uDetail, vec3(m * (steel ? 4.0 : 2.5) + sd * 3.0, 12.0)).rgb;
    gBump = (dt.xy - 0.5) * (steel ? 0.9 : 0.35);
    base *= 0.75 + 0.5 * dt.b;
    float paint = trim || steel ? 0.0 : uPlate.y;
    gMetal = mix(0.95, 0.55, paint); rgh = (steel ? 0.4 : trim ? 0.26 : mix(0.3, 0.34, paint)) + (dt.b - 0.5) * 0.5 + (wm.r - 0.5) * 0.12;
    gCoat = trim || steel ? 0.2 : 0.6;
    float inlay = 0.0, groove = 0.0, lit = 0.0;
    float ed = hoop ? tip : edge;
    if (K != 2.0 && K != 12.0) {
      float bw = clamp(min(sz.x, sz.y) * 0.06, 0.004, 0.009);
      if (!steel) {
        // a gilded border and an engraved line inside it
        inlay = (1.0 - smoothstep(bw, bw + aa, ed)) * (hoop ? 0.7 : 1.0);
        groove = aline(ed - bw * 1.7, 0.0008, aa);
        lit = aline(ed - bw * 1.7, 0.0012, aa);
      } else groove = aline(ed - bw * 1.5, 0.001, aa);
      if (K == 1.0) {
        // filigree inside the border and a glyph at the heart
        float along = e2.x < e2.y ? m.y : m.x, y = (ed - bw * 2.9) / (bw * 0.9);
        if (abs(y) < 1.0) { float s = scroll(vec2(along / (bw * 3.6), y), aa / bw); inlay = max(inlay, s * 0.8 * near); }
        vec2 gq = (m - sz * vec2(0.5, 0.48)) / (min(sz.x, sz.y) * 0.55);
        float g = glyph(gq, aa / (min(sz.x, sz.y) * 0.55) + 0.01); inlay = max(inlay, g * 0.9); lit = max(lit, g);
      }
      if (K == 13.0 || K == 16.0) {
        // fluting that fans along the plate
        float n = max(floor(sz.x / 0.05), 3.0), f = (uv.x - 0.5) * n * (0.75 + 0.35 * uv.y);
        float fl = cos(f * 6.2832), win = smoothstep(bw * 2.5, bw * 5.0, ed) * smoothstep(0.0, 0.2, uv.y);
        relief += fl * 0.0012 * win * (0.4 + 0.6 * near); base *= 1.0 + fl * 0.06 * win;
        groove = max(groove, smoothstep(0.9, 1.0, -fl) * win * 0.3);
      }
      // edges rubbed bright
      float rub = (1.0 - smoothstep(0.0, 0.004 + wm.b * 0.006, ed)) ;
      if (steel) { base = mix(base, base * 1.4 + 0.1, rub * 0.7); rgh -= rub * 0.12; }
    }
    base = mix(base, uTrim * 1.4, inlay * 0.9); gMetal = mix(gMetal, 1.0, inlay); rgh = mix(rgh, 0.28, inlay);
    relief += inlay * 0.0008 - groove * 0.0012; base *= 1.0 - 0.55 * groove; rgh += groove * 0.2;
    rgh += wm.g * (steel ? 0.3 : 0.12);
    // living Plate shines from its seams
    gEmit += uGlowC * lit * uPlate.x * (1.6 + 0.5 * sin(uClock * 2.0 + vRest.y * 6.0));
    float low = 1.0 - smoothstep(0.05, 0.3 + wm.r * 0.3, vRest.y);
    float gr = clamp((low * 0.6 + (1.0 - vFin.x) * 0.8) * uAge.x * uAge.w * uDirt * (steel ? 1.6 : 0.8), 0.0, 0.6);
    base = mix(base, base * uGrimeC * 1.8 + uGrimeC * 0.1, gr); rgh = mix(rgh, 0.9, gr); gMetal *= 1.0 - gr * 0.8;
  } else if (K == 4.0 || K == 5.0) {
    // ---- chitin
    bool horn = K == 5.0;
    float v = uv.y, u = abs(uv.x - 0.5) * 2.0;
    vec2 cq = vec2(m.x + sd * 5.0, m.y + sd * 3.0);
    vec3 dt = texture(uDetail, vec3(cq * vec2(5.0, 4.0), 11.0)).rgb;
    gBump = (dt.xy - 0.5) * 0.6;
    // growth lines follow the free edge
    float gl = (horn ? m.y : tip + 0.3 * sz.x * u * u * 0.3) / (horn ? 0.018 : 0.014) + mo.r * 3.0;
    float ring = smoothstep(0.0, 0.7, fract(gl)) * (1.0 - smoothstep(0.8, 1.0, fract(gl)));
    float gfade = 1.0 - smoothstep(0.002, 0.006, px);
    relief += ring * 0.0007 * gfade;
    // striations fanning from the root
    float st = sin((uv.x - 0.5) * (horn ? 25.0 : 40.0) * (0.6 + 0.4 * v) + mo.g * 6.0) * 0.5 + 0.5;
    relief += st * 0.00025 * gfade;
    vec3 c0 = base * (0.9 + 0.2 * sd);
    float l0 = dot(c0, vec3(0.3, 0.6, 0.1));
    vec3 deep = c0 * vec3(0.4, 0.32, 0.32), pale = mix(c0, vec3(l0) * vec3(1.3, 1.1, 0.85), 0.6) * 1.6 + vec3(0.04, 0.03, 0.02);
    float g = clamp(v + (mo.r - 0.5) * 0.5, 0.0, 1.0);
    vec3 c = mix(deep, c0, smoothstep(0.0, 0.55, g));
    float rimw = horn ? smoothstep(0.55, 1.0, g) : (1.0 - smoothstep(0.0, 0.012 + 0.02 * mo.g, min(tip, e2.x * 1.5 + 0.004)));
    float keel = horn ? 0.0 : (1.0 - smoothstep(0.0, 0.25, u + (mo.g - 0.5) * 0.2)) * smoothstep(0.3, 0.9, v);
    c = mix(c, pale, clamp(rimw * 0.6 + keel * 0.3, 0.0, 1.0));
    c *= 0.6 + 0.8 * dt.b; c *= 0.88 + 0.12 * mix(0.5, ring, gfade) + 0.08 * (st - 0.5) * gfade;
    c = mix(c, c * 0.6, mo.b * 0.5 * (1.0 - rimw));
    c *= 0.85 + 0.3 * mo.r;
    base = c; gMetal = 0.0;
    rgh = clamp(0.38 + (dt.b - 0.5) * 0.5 + (mo.g - 0.5) * 0.2 + rimw * 0.15, 0.25, 0.8);
    gCoat = 0.2 * (1.0 - rimw);
    gScatter = vec3(0.25, 0.1, 0.05); gThrough = 0.25 * rimw + 0.05;
  } else if (K == 6.0) {
    // ---- a cut gemstone holding Stormlight
    float core = 1.0 - uv.x; float fac = fract(sin(dot(floor(vRestN * 6.0), vec3(12.9, 78.2, 37.7))) * 437.5);
    float swirl = texture(uDetail, vec3(vRest.xy * 30.0 + vec2(uClock * 0.05, 0.0), 14.0)).r;
    base = vColor.rgb * 0.15; rgh = 0.08; gMetal = 0.0; gCoat = 1.0;
    gEmit += vColor.rgb * (0.5 + 2.2 * core * core) * (0.5 + fac) * (0.6 + 0.8 * swirl) * uPlate.z;
  } else if (K == 7.0) {
    // ---- light behind the visor, brightest at the heart of each eye
    float a = 1.0 - abs(uv.y - 0.5) * 2.0, b = exp(-pow((uv.x - 0.3) * 2.6, 2.0));
    base = vec3(0.01); rgh = 0.3; gMetal = 0.0;
    gEmit += vColor.rgb * (0.5 + 3.0 * b) * smoothstep(0.0, 0.8, a) * uPlate.z;
  } else if (K == 8.0) {
    vec3 dt = texture(uDetail, vec3(wq * 9.0, 13.0)).rgb;
    base *= 0.4 + 1.6 * dt.b; relief += dt.b * 0.0015 * near; rgh = 0.6 - 0.25 * dt.b; gMetal = 0.7;
  } else if (K == 10.0) {
    vec3 dt = texture(uDetail, vec3(m * vec2(12.0, 3.0) + sd, 11.0)).rgb;
    gBump = (dt.xy - 0.5) * 0.6; base *= (0.6 + 0.8 * dt.b) * (0.8 + 0.4 * sd); base = mix(base, base * 1.5, smoothstep(0.6, 1.0, uv.y) * 0.5);
    rgh = 0.45 + (dt.b - 0.5) * 0.4; gMetal = 0.0; gScatter = vec3(0.3, 0.12, 0.06); gThrough = 0.15;
  } else if (K == 11.0) {
    vec3 dt = texture(uDetail, vec3(m * 6.0 + sd, 1.0)).rgb; gBump = (dt.xy - 0.5) * 0.8; base *= 0.6 + 0.8 * dt.b;
    float st = aline(edge - 0.006, 0.0007, aa) * step(0.4, fract((m.x + m.y) / 0.008));
    base = mix(base, base * 1.8 + 0.03, st * 0.6 * near); relief -= st * 0.0006;
    rgh = 0.6 + (dt.b - 0.5) * 0.4; gMetal = 0.0;
  }
  rgh = clamp(rgh, 0.08, 1.0);
}`;

/** Applies gBump in the frame of the plate's own coordinates. */
export const ARMOUR_N = `
if (gArm > 0.5) {
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y; float dt2 = max(dot(T, T), dot(B, B)); float sc = dt2 == 0.0 ? 0.0 : inversesqrt(dt2);
  normal = normalize(normal + (T * gBump.x - B * gBump.y) * sc);
}`;

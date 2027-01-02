// Procedural cloth prints and projected decals for the `cloth` family.
export const PRINT_PARS = /* glsl */`
float prH(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float prN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(prH(i), prH(i + vec2(1, 0)), f.x), mix(prH(i + vec2(0, 1)), prH(i + vec2(1, 1)), f.x), f.y); }
float prAA(float d, float w) { return 1.0 - smoothstep(-w, w, d); }
float prBand(float x, float duty, float w) { float f = abs(fract(x) - 0.5) * 2.0; return prAA(f - duty, w * 2.0); }
mat2 prR(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float prFlower(vec2 p, float n, float r) { float a = atan(p.y, p.x); return length(p) - r * (0.72 + 0.28 * cos(a * n)); }
// teardrop with a curled tail
float prBoteh(vec2 p) {
  p.x += 0.9 * max(p.y, 0.0) * max(p.y, 0.0) * 2.2;
  float t = clamp((p.y + 0.15) / 0.6, 0.0, 1.0);
  float r = 0.24 * (1.0 - t * t * 0.95);
  return p.y < -0.15 ? length(p - vec2(0.0, -0.15)) - 0.24 : max(abs(p.x) - r, p.y - 0.45);
}
// Returns (share of the second colour, share of the third colour). p is in pattern repeats.
vec2 prPattern(int id, vec2 p, float w) {
  vec2 c = floor(p), f = fract(p) - 0.5;
  if (id == 1) return vec2(prBand(p.x, 0.5, w), 0.0);                                   // stripes
  if (id == 2) return vec2(prBand(p.y, 0.5, w), 0.0);                                   // hoops
  if (id == 3) return vec2(prBand(p.x, 0.08, w), 0.0);                                  // pinstripe
  if (id == 4) return vec2((prBand(p.x, 0.5, w) + prBand(p.y, 0.5, w)) * 0.5, 0.0);     // gingham
  if (id == 5) {                                                                        // plaid
    float a = max(prBand(p.x, 0.4, w), prBand(p.y, 0.4, w)) * 0.6 + prBand(p.x, 0.4, w) * prBand(p.y, 0.4, w) * 0.4;
    float b = max(prBand(p.x + 0.5, 0.06, w), prBand(p.y + 0.5, 0.06, w));
    return vec2(a, b);
  }
  if (id == 6) { float k = mod(c.x + c.y, 2.0); return vec2(mix(k, 0.5, smoothstep(0.3, 0.8, w)), 0.0); }   // check
  if (id == 7) { vec2 q = p; q.x += mod(floor(q.y), 2.0) * 0.5; return vec2(prAA(length(fract(q) - 0.5) - 0.22, w), 0.0); }   // dots
  if (id == 8) {                                                                        // floral
    vec2 q = p; q.x += mod(floor(q.y), 2.0) * 0.5; vec2 i = floor(q); vec2 g = fract(q) - 0.5;
    float h = prH(i); g = prR(h * 6.28) * (g - (vec2(prH(i + 3.1), prH(i + 7.7)) - 0.5) * 0.25);
    float fl = prAA(prFlower(g, 5.0, 0.2), w), mid = prAA(length(g) - 0.06, w);
    vec2 l = abs(vec2(g.x, g.y)) - vec2(0.27, 0.0); l = prR(0.6) * l;
    float leaf = prAA(length(l * vec2(1.0, 2.2)) - 0.1, w);
    return vec2(fl * (1.0 - mid), max(leaf * (1.0 - fl), mid));
  }
  if (id == 9) {                                                                        // paisley
    vec2 q = p; q.x += mod(floor(q.y), 2.0) * 0.5; vec2 i = floor(q); vec2 g = fract(q) - 0.5;
    if (mod(i.x + i.y, 2.0) > 0.5) g.x = -g.x;
    g = prR(0.5) * g;
    float d = prBoteh(g);
    float ring = prAA(abs(d) - 0.018, w) + prAA(abs(d + 0.07) - 0.012, w);
    float core = prAA(prFlower(g - vec2(0.0, -0.15), 8.0, 0.1), w);
    float dots = prAA(length(fract(g * 9.0) - 0.5) - 0.18, w * 9.0) * prAA(abs(d - 0.07) - 0.03, w);
    return vec2(clamp(ring + dots, 0.0, 1.0), max(core, prAA(d + 0.1, w) * 0.35));
  }
  if (id == 10) {                                                                       // bandanna
    vec2 q = p; q.x += mod(floor(q.y), 2.0) * 0.5; vec2 g = fract(q) - 0.5;
    float d = prBoteh(prR(0.7) * g * 1.3) / 1.3;
    float a = prAA(abs(d) - 0.015, w) + prAA(length(g - prR(-0.7) * vec2(0.0, -0.11)) - 0.04, w);
    vec2 e = fract(q + 0.5) - 0.5;
    a += prAA(prFlower(e, 6.0, 0.11), w) * (1.0 - prAA(length(e) - 0.035, w));
    a += prAA(length(fract(q * 4.0) - 0.5) - 0.07, w * 4.0) * step(0.08, d) * step(0.2, length(e));
    return vec2(clamp(a, 0.0, 1.0), 0.0);
  }
  if (id == 11) {                                                                       // camouflage
    vec2 q = p * 2.0; float a = prN(q) * 0.65 + prN(q * 2.7 + 5.0) * 0.35, b = prN(q * 1.3 + 17.0) * 0.65 + prN(q * 3.1 + 9.0) * 0.35;
    return vec2(smoothstep(0.5, 0.52, a), smoothstep(0.56, 0.58, b));
  }
  if (id == 12) { float z = abs(fract(p.x) - 0.5); return vec2(prBand(p.y + z, 0.5, w), 0.0); }   // chevron
  if (id == 13) {                                                                       // argyle
    vec2 q = vec2(p.x + p.y * 0.7, p.x - p.y * 0.7); vec2 i = floor(q);
    return vec2(mod(i.x + i.y, 2.0), max(prBand(q.x + 0.5, 0.04, w), prBand(q.y + 0.5, 0.04, w)));
  }
  if (id == 14) {                                                                       // houndstooth
    vec2 q = floor(p * 8.0); vec2 g = mod(q, 8.0);
    float k = g.x < 4.0 && g.y < 4.0 ? 1.0 : g.x >= 4.0 && g.y >= 4.0 ? 0.0 : step(mod(q.x + q.y, 4.0), 1.5);
    return vec2(mix(k, 0.5, smoothstep(0.08, 0.25, w)), 0.0);
  }
  return vec2(0.0);
}
#ifdef A_DECAL
uniform sampler2D tDecal;
uniform vec4 uDec[16];   // per decal: centre.xyz + item, right.xyz + glow, up.xyz + depth, atlas rect
varying vec3 vBind;
// Colour and coverage of the decals at this point; glow receives emitted strength.
vec4 prDecal(float item, vec3 n, out float glow) {
  vec4 o = vec4(0.0); glow = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 c = uDec[i * 4]; if (c.w < -1.5) break;
    if (c.w > -0.5 && abs(c.w - item) > 0.5) continue;
    vec4 r = uDec[i * 4 + 1], u = uDec[i * 4 + 2], a = uDec[i * 4 + 3];
    vec3 d = vBind - c.xyz;
    vec2 q = vec2(dot(d, r.xyz) / dot(r.xyz, r.xyz), dot(d, u.xyz) / dot(u.xyz, u.xyz));
    vec3 fn = normalize(cross(r.xyz, u.xyz));
    if (abs(q.x) > 1.0 || abs(q.y) > 1.0 || abs(dot(d, fn)) > u.w || dot(n, fn) < 0.1) continue;
    vec2 t = vec2(q.x, -q.y) * 0.5 + 0.5;
    vec4 k = textureLod(tDecal, a.xy + t * a.zw, 0.0);
    o.rgb = mix(o.rgb, k.rgb, k.a); o.a = max(o.a, k.a); glow = mix(glow, r.w, k.a);
  }
  return o;
}
#endif
`;

// Forward lighting for the pit. All values linear HDR until the grade pass.

export const common = /* glsl */ `
precision highp float;
precision highp sampler2DArray;
uniform float uTime;
uniform vec3 uCam;
uniform vec4 uFog;      // rgb inscatter colour, a density
uniform vec3 uAmb;      // cold ambient
uniform sampler2D uNoise;
// One bad pixel would be smeared across the frame by the bloom.
vec3 sane(vec3 c) {
  return (any(isnan(c)) || any(isinf(c))) ? vec3(0.0) : clamp(c, 0.0, 64.0);
}
`;

export const lighting = /* glsl */ `
uniform vec4 uLP[MAXL];   // pos, range
uniform vec4 uLC[MAXL];   // colour, cone cos outer (-2 = point)
uniform vec4 uLD[MAXL];   // dir, cone cos inner
uniform int uLN;
uniform vec4 uBounce;     // rgb local bounce, a = strength of wrap

float atten(float d, float r) {
  float x = clamp(1.0 - (d * d) / (r * r), 0.0, 1.0);
  return x * x / (1.0 + d * d * 0.55);
}
// returns diffuse in dif and specular in spe
void lights(vec3 P, vec3 N, vec3 V, float rough, float spec, inout vec3 dif, inout vec3 spe) {
  float a = max(rough * rough, 0.02);
  float a2 = a * a;
  float nv = max(dot(N, V), 1e-3);
  for (int i = 0; i < MAXL; i++) {
    if (i >= uLN) break;
    vec3 L = uLP[i].xyz - P;
    float d2 = dot(L, L);
    float r = uLP[i].w;
    if (d2 > r * r) continue;
    float d = sqrt(d2);
    L /= d;
    float at = atten(d, r);
    if (uLC[i].w > -1.5) {
      float c = dot(-L, uLD[i].xyz);
      float cone = smoothstep(uLC[i].w, uLD[i].w, c);
      // a hot centre inside a broad spill, like a reflector lamp
      at *= cone * (0.35 + 0.65 * smoothstep(uLD[i].w - 0.1, 0.995, c)) + 0.012;
    }
    vec3 lc = uLC[i].rgb * at;
    float nl = dot(N, L);
    dif += lc * max(nl, 0.0);
    // wrapped back-fill approximates light bounced around the heading
    dif += lc * uBounce.a * (0.5 + 0.5 * nl) ;
    if (nl > 0.0) {
      vec3 H = normalize(L + V);
      float nh = max(dot(N, H), 0.0);
      float dd = nh * nh * (a2 - 1.0) + 1.0;
      float D = a2 / (3.14159 * dd * dd);
      float vis = 0.5 / (nl * (1.0 - a) + a + nv * (1.0 - a) + a + 1e-3) ;
      float fr = spec + (1.0 - spec) * pow(1.0 - clamp(dot(H, V), 0.0, 1.0), 5.0);
      spe += lc * min(D * vis * 0.5, 6.0) * fr * nl;
    }
  }
}
// A stand-in for the lit tunnel around a glossy surface: broken bands of
// lamplight above, darkness below. Gives each facet of coal its own value.
vec3 sheen(vec3 R, float rough, vec3 lightIn) {
  float n = texture(uNoise, R.xz * 0.35 + R.y * 0.4).r;
  float n2 = texture(uNoise, R.zy * 0.8 + 0.5).g;
  float bands = smoothstep(0.5, 0.8 - rough * 0.2, n) * 1.3 + smoothstep(0.62, 0.8, n2) * 1.0 * (1.0 - rough);
  float sky = 0.35 + 0.65 * smoothstep(-0.4, 0.8, R.y);
  return lightIn * sky * (0.12 + bands);
}
vec3 fogIt(vec3 c, vec3 P) {
  vec3 rd = P - uCam;
  float d = length(rd);
  float f = 1.0 - exp(-d * uFog.a);
  return mix(c, uFog.rgb, f);
}
`;

// ---------------------------------------------------------------- shell
export const shellVert = /* glsl */ `
in vec4 aMat; in vec4 aExt; in vec3 aBake;
out vec3 vP; out vec3 vN; out vec4 vMat; out vec4 vExt; out vec3 vBake;
void main() {
  vP = position; vN = normal; vMat = aMat; vExt = aExt; vBake = aBake;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

export const shellFrag = common + lighting + /* glsl */ `
uniform sampler2DArray uAlb; uniform sampler2DArray uNrm;
in vec3 vP; in vec3 vN; in vec4 vMat; in vec4 vExt; in vec3 vBake;
out vec4 o;

struct S { vec3 c; vec3 n; float r; };

S tri(float layer, vec3 P, vec3 N, vec3 w, float sc) {
  S s; s.c = vec3(0); s.n = vec3(0); s.r = 0.0;
  vec3 q = P * sc;
#ifdef CHEAP
  // single dominant projection
  if (w.y > w.x && w.y > w.z) { w = vec3(0, 1, 0); } else if (w.x > w.z) { w = vec3(1, 0, 0); } else { w = vec3(0, 0, 1); }
#endif
  if (w.x > 0.01) {
    vec2 uv = vec2(q.z, q.y);
    vec3 c = texture(uAlb, vec3(uv, layer)).rgb; vec3 t = texture(uNrm, vec3(uv, layer)).rgb;
    vec2 n = t.xy * 2.0 - 1.0;
    s.c += c * w.x; s.r += t.z * w.x; s.n += vec3(0, -n.y, n.x) * w.x;
  }
  if (w.y > 0.01) {
    vec2 uv = q.xz;
    vec3 c = texture(uAlb, vec3(uv, layer)).rgb; vec3 t = texture(uNrm, vec3(uv, layer)).rgb;
    vec2 n = t.xy * 2.0 - 1.0;
    s.c += c * w.y; s.r += t.z * w.y; s.n += vec3(n.x, 0, -n.y) * w.y;
  }
  if (w.z > 0.01) {
    vec2 uv = q.xy;
    vec3 c = texture(uAlb, vec3(uv, layer)).rgb; vec3 t = texture(uNrm, vec3(uv, layer)).rgb;
    vec2 n = t.xy * 2.0 - 1.0;
    s.c += c * w.z; s.r += t.z * w.z; s.n += vec3(n.x, -n.y, 0) * w.z;
  }
  return s;
}

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vP);
  vec3 w = pow(abs(N), vec3(5.0)); w /= (w.x + w.y + w.z);
  w = max(w - 0.04, 0.0); w /= (w.x + w.y + w.z);

  float macro = texture(uNoise, vP.xz * 0.045 + vP.y * 0.03).r;
  float macro2 = texture(uNoise, vP.xz * 0.21 + vec2(vP.y * 0.17, 0.3)).g;

  float isFloor = smoothstep(0.55, 0.8, N.y + (macro2 - 0.5) * 0.3) * (1.0 - smoothstep(0.25, 0.45, vExt.z));
  vec3 alb = vec3(0); vec3 pn = vec3(0); float rough = 0.0; float spec = 0.04;

  if (isFloor < 0.99) {
    float coalW = smoothstep(0.35, 0.65, vMat.x + (macro2 - 0.5) * 0.7 + (macro - 0.5) * 0.4);
    float brick = smoothstep(0.4, 0.6, vExt.x) * (1.0 - smoothstep(0.55, 0.75, -N.y));
    S s; s.c = vec3(0); s.n = vec3(0); s.r = 0.0;
    vec3 ww = w;
    if (coalW < 0.99 && brick < 0.99) {
      S r = tri(0.0, vP, N, ww, 0.36);
      s.c += r.c * (1.0 - coalW); s.n += r.n * 1.0 * (1.0 - coalW); s.r += r.r * (1.0 - coalW);
    }
    if (coalW > 0.01) {
      S r = tri(1.0, vP, N, ww, 0.55);
      s.c += r.c * 0.42 * coalW; s.n += r.n * 1.1 * coalW; s.r += r.r * coalW;
      spec = mix(0.04, 0.06, coalW);
    }
    if (brick > 0.01) {
      S r = tri(6.0, vP, N, ww, 0.62);
      s.c = mix(s.c, r.c * 0.6, brick); s.n = mix(s.n, r.n, brick); s.r = mix(s.r, r.r, brick);
    }
    alb = s.c; pn = s.n; rough = s.r;
  }
  if (isFloor > 0.01) {
    vec2 uv = vP.xz * 0.3;
    vec3 c = texture(uAlb, vec3(uv, 2.0)).rgb; vec3 t = texture(uNrm, vec3(uv, 2.0)).rgb;
#ifndef CHEAP
    // break the repeat with a second, rotated lookup
    vec2 uv2 = mat2(0.8, 0.6, -0.6, 0.8) * vP.xz * 0.27 + 0.37;
    float bm = smoothstep(0.4, 0.6, macro);
    c = mix(c, texture(uAlb, vec3(uv2, 2.0)).rgb, bm);
    t = mix(t, texture(uNrm, vec3(uv2, 2.0)).rgb, bm);
#endif
    float mud = smoothstep(0.3, 0.7, vMat.z + (macro2 - 0.5) * 0.8);
    if (mud > 0.01) {
      vec2 mu = vP.xz * 0.3;
      c = mix(c, texture(uAlb, vec3(mu, 7.0)).rgb * 1.1, mud);
      t = mix(t, texture(uNrm, vec3(mu, 7.0)).rgb, mud);
    }
    if (vExt.x > 0.01) {
      // pit bottom: worn flags under a skin of slack
      vec2 fq = vP.xz * vec2(1.1, 1.6); fq.x += floor(fq.y) * 0.5;
      vec2 ff = fract(fq), fi = floor(fq);
      float fh = fract(sin(dot(fi, vec2(12.9898, 78.233))) * 43758.5453);
      float fe = min(min(ff.x, 1.0 - ff.x) * 1.4, min(ff.y, 1.0 - ff.y));
      float grout = smoothstep(0.0, 0.05, fe + (macro2 - 0.5) * 0.04);
      vec3 rc = texture(uAlb, vec3(vP.xz * 0.23 + fh, 0.0)).rgb;
      vec3 fc = vec3(dot(rc, vec3(0.33))) * (0.55 + 0.5 * fh) * (0.35 + 0.65 * grout);
      float k = vExt.x * smoothstep(0.42, 0.62, macro2 * 0.5 + macro * 0.7 - 0.05);
      c = mix(c, fc, k); t = mix(t, vec3(0.5 + (ff - 0.5) * 0.1 * (1.0 - grout) + (t.xy - 0.5) * 0.3, 0.55 + fh * 0.3), k);
    }
    vec2 n = t.xy * 2.0 - 1.0;
    alb = mix(alb, c * 0.85, isFloor); pn = mix(pn, vec3(n.x, 0, -n.y) * 0.6, isFloor); rough = mix(rough, mix(t.z, 0.8, 0.45 * (1.0 - mud)), isFloor);
  }
  alb *= 0.7 + 0.6 * macro;
  // deep hard runs colder and darker
  alb = mix(alb, alb * vec3(0.8, 0.86, 0.95), vExt.y);

  float wet = clamp(vMat.y * (0.6 + 0.8 * macro2), 0.0, 1.0);
  // puddles in the floor
  float puddle = isFloor * smoothstep(0.56, 0.6, macro * 0.65 + macro2 * 0.35 + vMat.y * 0.12 - 0.06) * (1.0 - vExt.x);
  wet = max(wet * smoothstep(0.3, 0.8, wet + (macro2 - 0.5)), puddle);
  alb *= 1.0 - 0.45 * wet;
  rough = mix(rough, 0.16, wet * 0.85);
  rough = mix(rough, 0.04, puddle);
  pn *= 1.0 - 0.9 * puddle;
  vec3 Nb = normalize(N + pn);

  float ao = clamp(vMat.w, 0.0, 1.0);
  vec3 bake = max(vBake, 0.0);
  rough = clamp(rough, 0.0, 1.0);
  vec3 dif = uAmb * (0.6 + 0.4 * Nb.y) * ao + bake * ao;
  vec3 spe = vec3(0);
  lights(vP, Nb, V, rough, spec, dif, spe);
  // dim environment sheen so wet coal reads even between lamps
  float fres = spec + (1.0 - spec) * pow(1.0 - clamp(dot(Nb, V), 0.0, 1.0), 5.0);
  float gl = 1.0 - rough;
  spe += sheen(reflect(-V, Nb), rough, bake * 3.0 + uAmb * 3.0 + uBounce.rgb + dif * 0.12) * fres * gl * gl * 2.2;
  vec3 c = alb * dif + spe * mix(0.5, 1.0, ao);
  o = vec4(fogIt(c, vP), 1.0);
}`;

// ---------------------------------------------------------------- props & people
export const propVert = /* glsl */ `
in vec3 aCol; in vec4 aSurf; in vec3 aBake;
out vec3 vP; out vec3 vN; out vec2 vUv; out vec3 vCol; out vec4 vSurf; out vec3 vBake; out vec3 vL;
#include <skinning_pars_vertex>
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 lp = vec4(transformed, 1.0);
  vec3 ln = objectNormal;
#ifdef USE_INSTANCING
  lp = instanceMatrix * lp; ln = mat3(instanceMatrix) * ln;
#endif
  vL = position;
  vec4 wp = modelMatrix * lp;
  vP = wp.xyz; vN = normalize(mat3(modelMatrix) * ln);
  vUv = uv; vCol = aCol; vSurf = aSurf; vBake = aBake;
#ifdef USE_INSTANCING_COLOR
  vCol *= instanceColor;
#endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

export const propFrag = common + lighting + /* glsl */ `
uniform sampler2DArray uAlb; uniform sampler2DArray uNrm;
uniform vec3 uTint; uniform vec3 uGlow; uniform vec3 uDynBake; uniform float uAlpha; uniform vec4 uFlash;
uniform sampler2D uMap; uniform vec4 uCrack;
in vec3 vP; in vec3 vN; in vec2 vUv; in vec3 vCol; in vec4 vSurf; in vec3 vBake; in vec3 vL;
out vec4 o;
void main() {
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCam - vP);
  // Multisampling can extrapolate varyings past their range on thin edges.
  float layer = floor(vSurf.x + 0.5);
  vec3 alb = max(vCol, 0.0) * uTint; float rough = clamp(vSurf.y, 0.0, 2.0); float metal = clamp(vSurf.z, 0.0, 1.0); float emit = max(vSurf.w, 0.0);
  vec3 Nb = N;
#ifdef MAPPED
  vec4 tx = texture(uMap, vUv);
  if (tx.a < 0.02 && uAlpha < 0.0) discard;
  alb *= tx.rgb;
#endif
  if (layer < 7.5) {
    vec3 c = texture(uAlb, vec3(vUv, layer)).rgb;
    vec3 t = texture(uNrm, vec3(vUv, layer)).rgb;
    if (layer == 1.0) c *= 0.42;
    if (layer == 5.0) c = mix(vec3(0.2), c, 0.55) * 1.25;
    alb *= c * (layer == 5.0 ? 2.6 : (layer == 1.0 ? 1.0 : 1.6));
    rough = clamp(rough * (0.35 + t.z * 0.9), 0.05, 1.0);
#ifndef CHEAP
    vec2 n = (t.xy * 2.0 - 1.0);
    vec3 dp1 = dFdx(vP), dp2 = dFdy(vP); vec2 du1 = dFdx(vUv), du2 = dFdy(vUv);
    vec3 p2 = cross(dp2, N), p1 = cross(N, dp1);
    vec3 T = p2 * du1.x + p1 * du2.x; vec3 B = p2 * du1.y + p1 * du2.y;
    float inv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
    Nb = normalize(N + (T * n.x - B * n.y) * inv * (layer == 5.0 ? 0.45 : 0.9));
#endif
  }
  float crackGlow = 0.0;
#ifdef CRACK
  if (uCrack.x > 0.0) {
    // fractures spread outward from where the pick has been working
    vec2 q = vL.xy - uCrack.yz;
    float reach = uCrack.x * uCrack.w;
    float n1 = texture(uNoise, vL.xy * 0.23 + uCrack.yz).b, n2 = texture(uNoise, vL.xy * 0.41 + 3.7).r;
    float ridge = min(abs(n1 - 0.5), abs(n2 - 0.5) * 1.3);
    float dist = length(q) + (n2 - 0.5) * 1.5;
    float m = smoothstep(reach, reach * 0.6, dist);
    float wdt = 0.012 + 0.03 * uCrack.x * m;
    float cr = (1.0 - smoothstep(wdt * 0.4, wdt, ridge)) * m;
    float lip = (1.0 - smoothstep(wdt, wdt * 3.0, ridge)) * m;
    alb = alb * (1.0 - cr * 0.9) + vec3(0.05, 0.045, 0.04) * lip * (1.0 - cr);
    rough = mix(rough, 0.9, lip);
    Nb = normalize(Nb + vec3(n1 - 0.5, n2 - 0.5, 0.0) * lip * 2.0);
    crackGlow = cr;
  }
#endif
  vec3 bake = max(vBake, 0.0) + uDynBake;
  vec3 dif = uAmb * (0.65 + 0.35 * Nb.y) + bake * (0.75 + 0.25 * Nb.y);
  vec3 spe = vec3(0);
  float spec = mix(layer == 1.0 ? 0.055 : 0.04, 0.5, metal);
  lights(vP, Nb, V, rough, spec, dif, spe);
  float fres = spec + (1.0 - spec) * pow(1.0 - clamp(dot(Nb, V), 0.0, 1.0), 5.0);
  float gl = max(1.0 - rough, 0.0);
  spe += sheen(reflect(-V, Nb), rough, bake * 3.0 + uAmb * 4.0 + uBounce.rgb + min(dif, vec3(2.0)) * 0.05) * fres * gl * gl * (layer == 1.0 ? 1.0 : 1.2);
  spe = mix(spe, spe * alb * 2.0, metal);
#ifdef CRACK
  vec3 c = alb * dif * (1.0 - metal * 0.7) + spe + alb * emit + uGlow * (0.08 + 2.2 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0));
#else
  vec3 c = alb * dif * (1.0 - metal * 0.7) + spe + alb * emit + uGlow * (0.25 + fres * 2.0);
#endif
  c += uFlash.rgb * uFlash.a * (0.15 + 0.85 * fres + crackGlow * 2.0);
#ifdef MAPPED
  o = vec4(fogIt(c, vP), uAlpha < 0.0 ? 1.0 : tx.a * uAlpha);
#else
  o = vec4(fogIt(c, vP), 1.0);
#endif
}`;

export const output = (src) => src.replace(/o = vec4\(fogIt\(c, vP\), ([^;]*)\);/g, (_, a) => `
#ifdef DIRECT
  { vec3 m = fogIt(c, vP) * 1.6; m = clamp((m * (2.51 * m + 0.03)) / (m * (2.43 * m + 0.59) + 0.14), 0.0, 1.0); o = vec4(pow(m, vec3(0.4545)), ${a}); }
#else
  o = vec4(sane(fogIt(c, vP)), ${a});
#endif
`);

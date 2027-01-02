// Shader code for every building in the city.
import { TUNE } from './tuning.js';
import { S, MAXSURF } from './textures.js';
import { LIGHTMAP_GLSL } from './lightmap.js';

const f = v => (Number.isInteger(v) ? v.toFixed(1) : String(+v.toFixed(5)));

export const COMMON = /* glsl */`
uniform highp sampler2D tBld;
uniform vec4 uCyT;    // time, daylight, wet, night (1 - daylight)
uniform vec4 uCyK;    // window, shop, sign, glow gains
uniform vec4 uCyL;    // street glow, street glow height, sky fill, flood
uniform vec4 uCyS;    // shake, flash, motion, ground height
uniform vec3 uGlowC, uStrainC, uStreetC, uSkyC, uSkyH;
uniform vec4 uCyM;    // telescope depth, slide, ripple, morph band
uniform vec4 uCyN;    // twist step, morph swell, tremor, overshoot

float cyH1(float n){ n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
float cyH2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 cyH3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
vec4 cyB(int s, int i){ int k = s + i; return texelFetch(tBld, ivec2(k & 255, k >> 8), 0); }
vec4 cyF(int s, int i){ int k = s + i; return texelFetch(tBld, ivec2(k & 255, k >> 8), 0); }
vec3 cyCol(float c){ c = floor(c + 0.5); vec3 v = vec3(floor(c / 65536.0), mod(floor(c / 256.0), 256.0), mod(c, 256.0)) / 255.0; return v * v; }
vec2 cyRot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(p.x * c + p.y * s, p.y * c - p.x * s); }

// Order in which the incoming style takes over a point of the building, 0..1.
float cyFront(vec3 p, vec4 dim, float mode, float seed){
  float t = clamp(p.y / max(dim.y, 1.0), 0.0, 1.0);
  float a = atan(p.x, p.z) / 6.2831853 + 0.5;
  float m = mod(mode, 4.0);
  float n = cyH2(floor(vec2(a * 24.0, p.y / 3.4)) + seed);
  float v;
  if (m < 0.5) v = t * 0.8 + 0.2 * fract(a + t * 1.5);                 // rising spiral
  else if (m < 1.5) v = (1.0 - t) * 0.8 + 0.2 * fract(a - t * 1.5);    // falling spiral
  else if (m < 2.5) v = clamp(length(vec2(p.x / max(dim.x, 1.0), (p.y - dim.y * 0.35) / max(dim.y, 1.0))) * 1.25 + (p.z < 0.0 ? 0.25 : 0.0), 0.0, 1.0); // from the heart outward
  else v = clamp((p.x / max(dim.x, 1.0) + 0.5) * 0.75 + t * 0.25, 0.0, 1.0); // sweeping across
  return clamp(v * 0.88 + n * 0.12, 0.0, 1.0);
}
`;

const VARY = /* glsl */`
varying vec4 vCyP;   // position in the building, carried with the piece; w = edge heat
varying vec4 vCyN;   // normal in the same frame; w = height above base
varying vec4 vCyF;   // metres across the face, face size
varying vec4 vCyE;   // ao, wear, aux, local x
varying vec4 vCyT;   // view-space direction of +u; w = local y
flat varying vec4 vCyA; // mat, colA, colB, seed
flat varying vec4 vCyQ;
flat varying vec4 vCyR;
flat varying vec4 vCyG; // side+flags, vslot + 32*vm, bslot, order
`;

// Building record texels:
// 0 x y z yaw | 1 w h d twist | 2 kx kz ky S | 3 leanX leanZ swayX swayZ | 4 energy telescope slide tremor
// 5 glow strain damage lit | 6 G drop seed spare | 7 morph mode sprout spin | 8, 9 = 2, 6 of the incoming layer
// 10 grind nx nz dist k | 11 skewX skewZ taper spare | 12 flood rgb k | 13 twistLead ripple slidePhase morphing
// 14 frontSeed twistStep grime streetLight | 15 blackout floodReach works spare
// 16, 17 setbacks from the roof down: half width, half depth, z offset, depth below the roof (0 = none)

export function vertexHead() {
  return /* glsl */`
${COMMON}
attribute vec3 aB; attribute vec3 aC; attribute vec4 aK;
attribute vec4 i0; attribute vec4 i1; attribute vec4 i2; attribute vec4 i3; attribute vec4 i4; attribute vec4 i5;
${VARY}
float cyBack(float t, float k){ t = clamp(t, 0.0, 1.0) - 1.0; return 1.0 + (k + 1.0) * t * t * t + k * t * t; }
`;
}

export function vertexMain() {
  return /* glsl */`
{
  int bs = int(i1.w + 0.5);
  int fl = int(i2.x + 0.5);
  int vm = fl & 7;
  bool lay = (fl & 32) != 0;
  vec4 B0 = cyB(bs, 0), B1 = cyB(bs, 1), B2 = cyB(bs, lay ? 8 : 2), B3 = cyB(bs, 3), B4 = cyB(bs, 4), B5 = cyB(bs, 5);
  vec4 B6 = cyB(bs, lay ? 9 : 6), B7 = cyB(bs, 7), B11 = cyB(bs, 11), B13 = cyB(bs, 13), B14 = cyB(bs, 14);
  // B2: kx kz ky S     B6: G drop seed collar
  float H = B1.y, S = B2.w, G = B6.x, seed = B6.z;
  float mt = floor(i2.y + 0.5);
  float kind = mod(mt, 32.0), sA = mod(floor(mt / 32.0), 32.0), sB = mod(floor(mt / 1024.0), 32.0), mC = floor(mt / 32768.0);

  float yaw = i0.w, cyw = cos(yaw), syw = sin(yaw);
  // stretch of the footprint along the piece's own axes
  vec2 kxz = B2.xy;
  float kx = length(vec2(cyw * kxz.x, syw * kxz.y)), kz = length(vec2(syw * kxz.x, cyw * kxz.y));
  vec3 sz = i1.xyz;
  if ((fl & 8) != 0) sz.x *= kx;
  if ((fl & 16) != 0) sz.z *= kz;
  vec3 o = vec3(i0.x * kxz.x, i0.y, i0.z * kxz.y);

  float yRef = i0.y; // reference height used for texturing
  float ky = 1.0;
  if (vm == 0) { ky = B2.z; o.y = H + i0.y * ky; sz.y *= ky; }
  else if (vm == 1) { o.y = i0.y + B6.y; }
  else if (vm == 2) { o.y = H + i0.y; }
  else if (vm == 3) { o.y = i0.y + B6.y; sz.y = max(H + i1.y * B2.z - o.y, 0.0); }
  else if (vm == 4) { o.y = H + i0.y * B2.z; float top = H + i1.y * B2.z; sz.y = max(top - o.y, 0.0); }
  else if (vm == 5) { o.y = i0.y + B6.y; sz.y = max(min(G, H) + i1.y - o.y, 0.0); }

  vec3 P3 = i3.xyz;
  if (kind == 2.0 || (fl & 524288) != 0) { P3.x *= ((fl & 8) != 0) ? kx : 1.0; P3.yz *= ky; }
  vec3 tp = position, tn = normal, tc = aC;
  if ((fl & 65536) != 0) { tp.x = -tp.x; tn.x = -tn.x; tc.x = -tc.x; }
  vec3 l = tp * sz + tc + vec3(aB.x * P3.x, aB.y * P3.y + aB.z * P3.z, 0.0);

  // face coordinates
  vec3 an = abs(tn);
  vec4 fc; vec3 ft;
  if (an.y > 0.75) { fc = vec4(l.x + sz.x * 0.5, l.z + sz.z * 0.5, sz.x, sz.z); ft = vec3(1.0, 0.0, 0.0); }
  else if (an.x > an.z) { float sg = tn.x > 0.0 ? -1.0 : 1.0; fc = vec4(l.z * sg + sz.z * 0.5, l.y, sz.z, sz.y); ft = vec3(0.0, 0.0, sg); }
  else { float sg = tn.z > 0.0 ? 1.0 : -1.0; fc = vec4(l.x * sg + sz.x * 0.5, l.y, sz.x, sz.y); ft = vec3(sg, 0.0, 0.0); }
  float side = an.y > 0.75 ? 4.0 : an.x > an.z ? (tn.x > 0.0 ? 1.0 : 3.0) : (tn.z > 0.0 ? 0.0 : 2.0);

  // texture coordinate carried with the piece
  vec3 lref = vec3(l.x, l.y / ky, l.z);

  float energy = B4.x, tele = B4.y, slide = B4.z, trem = B4.w;
  float key = i5.w >= 0.0 ? i5.w : i5.x;
  float hk = cyH1(key * 1.37 + seed);
  float vis = 1.0, edge = 0.0;
  float tilt = i5.z;

  // ---- sprouting; a tower waiting under the street keeps its crown folded until it has risen
  float grown = B7.z;
  if (B6.w > 0.0) grown = min(grown, clamp((H - B6.w) / (B6.w * 1.5), 0.0, 1.0));
  if ((fl & 512) != 0 || (B6.w > 0.0 && vm == 2 && grown < 1.0)) {
    float st = ${f(TUNE.sproutStagger)};
    float g = clamp(grown * (1.0 + st) - i5.y * st, 0.0, 1.0);
    if (g < 1.0) {
      float e = cyBack(g, ${f(TUNE.sproutOvershoot)});
      if ((fl & 131072) != 0) tilt += (1.0 - e) * 1.5;
      else if (vm == 2) {
        // parts sharing an order rise from the deck as one body, swelling and unwinding as they come
        float ew = cyBack(clamp(g * 1.4, 0.0, 1.0), 1.2), up = max(e, 0.0);
        bool loose = (fl & 64) != 0 && i0.y < 0.5;
        float turn = loose ? (1.0 - g) * (1.0 - g) * 2.4 : 0.0;
        float wk = loose ? mix(0.25, 1.0, ew) : mix(0.6, 1.0, clamp(ew, 0.0, 1.2));
        l.xz = cyRot(l.xz * wk, turn); tn.xz = cyRot(tn.xz, turn); ft.xz = cyRot(ft.xz, turn);
        if (!loose) o.xz *= mix(0.85, 1.0, g);
        l.y *= up; o.y = H + i0.y * up;
      }
      else { l *= max(e, 0.0); }
      if (g <= 0.001) vis = 0.0;
    }
  }
  if ((fl & 1048576) != 0) {
    float g = smoothstep(i5.y * 0.4, 0.6 + i5.y * 0.4, cyB(bs, 15).z);
    if (g <= 0.001) vis = 0.0;
    if ((fl & 64) != 0) { l *= g; o.y -= (1.0 - g) * 1.5; if ((fl & 4096) == 0) l.y *= 0.8 + 0.25 * sin(B7.w * 3.0 + i5.y * 20.0); }
    else { l.xz *= mix(0.8, 1.0, g); sz.y = min(sz.y, max(H - o.y - 0.5, 0.0)); l.y = min(l.y, sz.y) ; if (g < 0.05) vis = 0.0; }
  }
  if ((fl & 4096) != 0) { float a = B7.w * (0.5 + hk) * (i5.y > 0.5 ? -1.0 : 1.0) + i5.y * 6.283; l.xz = cyRot(l.xz, a); tn.xz = cyRot(tn.xz, a); ft.xz = cyRot(ft.xz, a); }

  // ---- damage knocks loose pieces askew
  if ((fl & 16384) != 0 && B5.z > 0.0) {
    float d = clamp((B5.z - hk * 0.7) * 3.0, 0.0, 1.0);
    tilt += d * (hk - 0.35) * 0.9;
    if (B5.z > 0.55 + hk * 0.6) vis = 0.0;
  }

  if (tilt != 0.0) {
    float c = cos(tilt), s = sin(tilt);
    l.yz = vec2(l.y * c - l.z * s, l.y * s + l.z * c);
    tn.yz = vec2(tn.y * c - tn.z * s, tn.y * s + tn.z * c);
    ft.yz = vec2(ft.y * c - ft.z * s, ft.y * s + ft.z * c);
  }

  // ---- per storey motion
  float midY = o.y + sz.y * 0.5;
  float storey = floor((H - midY) / max(S, 0.5));
  float inset = 0.0;
  vec3 shift = vec3(0.0);
  vec2 tang = vec2(cyw, -syw), outw = vec2(syw, cyw);

  if (vm == 0 || vm == 4) {
    float e = (o.y - G) / max(S, 0.5);           // storeys clear of the collar
    if (vm == 4) e = (H + i0.y * B2.z - G) / max(S, 0.5);
    if (tele > 0.001 && vm == 0) {
      float span = ${f(TUNE.telescopeSpanStoreys)};
      float u = clamp((e + 0.6) / span, 0.0, 1.0);
      float prof = (1.0 - u) * (1.0 - u) - sin(u * 3.14159) * u * uCyN.w * 2.0;
      // alternate storeys ride at slightly different depths, like the tubes of a spyglass
      prof += mod(storey, 2.0) * 0.35 * (1.0 - clamp(e / 6.0, 0.0, 1.0));
      inset += tele * uCyM.x * prof;
    }
    if ((fl & 2048) != 0) {
      float g = clamp(e * 1.5 + 0.6, 0.0, 1.0);
      if ((fl & 128) == 0) { l.z *= g; if (g <= 0.0) vis = 0.0; }
    }
    if (o.y + sz.y < G - 0.01 && (fl & 128) == 0) vis = 0.0;
  }
  if (energy > 0.001 && vm != 3) {
    float ph = B13.y - storey * 0.9;
    inset -= sin(ph) * uCyM.z * energy * (vm == 1 ? 0.3 : 1.0);
    if ((fl & 256) != 0) {
      float hs = cyH1(storey * 7.13 + seed + floor(key));
      float dir = mod(storey, 2.0) * 2.0 - 1.0;
      float w = sin(B13.z + hs * 6.283 + storey * 0.7);
      w = sign(w) * smoothstep(0.15, 0.85, abs(w));   // dwell, then travel
      if (hs < 0.6) shift.xz += tang * w * dir * uCyM.y * slide;
      else shift.xz += outw * (abs(w)) * uCyM.y * 0.6 * slide;
    }
  }
  if ((fl & 8192) != 0) {
    // pushed out of the wall one after another as the storey clears the ground, or on sprout
    float g = vm == 0 ? clamp(((o.y - G) / max(S, 0.5) + 0.2 - i5.y * 0.8) * 1.4, 0.0, 1.0) : 1.0;
    g = mix(1.0, g, clamp(tele * 1.5, 0.0, 1.0));
    shift.xz -= outw * (1.0 - cyBack(g, 1.6)) * 1.2;
  }

  // ---- one style consuming another
  float morph = B7.x;
  bool big = (fl & 262144) != 0;
  if (B13.w > 0.5) {
    vec3 mp = vec3(o.x, clamp(midY, 0.0, H), o.z);
    if (vm == 2) mp = vec3(o.x * 0.15, H, o.z * 0.15);
    if (i5.w >= 0.0 && vm != 2) mp = vec3(o.x, clamp(H - (floor((H - midY) / max(S, 0.5)) + 0.5) * S, 0.0, H), o.z);
    float band = clamp(uCyM.w / max(H, 8.0), 0.12, 0.5);
    float th = cyFront(mp, B1, B7.y, B14.x);
    float pr = clamp((morph * (1.0 + band) - th) / band, 0.0, 1.0);
    edge = sin(pr * 3.14159);
    if (!big) {
      if ((fl & 1024) != 0) {
        if (lay ? pr <= 0.0 : pr >= 1.0) vis = 0.0;
        inset += lay ? (1.0 - pr) * 0.6 : pr * 0.8 + 0.02;
      } else {
        float a = lay ? pr : 1.0 - pr;
        if (a <= 0.0) vis = 0.0;
        float e = lay ? cyBack(a, 1.4) : a * a;
        if (vm == 2) { float k = max(e, 0.0); l.y *= k; l.xz *= mix(0.5, 1.0, a); o.y = H + (o.y - H) * k - (1.0 - a) * 0.5; }
        else {
          inset += (1.0 - e) * 1.6;
          vec3 c0 = vec3(0.0, sz.y * 0.5, 0.0);
          l = c0 + (l - c0) * vec3(mix(0.55, 1.0, a), mix(0.3, 1.0, a), 1.0);
        }
      }
    }
    inset -= edge * uCyN.y * (vm == 2 ? 0.0 : 1.0);
  } else if (lay) vis = 0.0;

  // to building space
  vec3 p = vec3(l.x * cyw + l.z * syw, l.y, -l.x * syw + l.z * cyw) + o;
  vec3 n = vec3(tn.x * cyw + tn.z * syw, tn.y, -tn.x * syw + tn.z * cyw);
  vec3 t3 = vec3(ft.x * cyw + ft.z * syw, ft.y, -ft.x * syw + ft.z * cyw);
  vec3 rp = vec3(lref.x * cyw + lref.z * syw, lref.y, -lref.x * syw + lref.z * cyw);
  // reference coordinate: shaft pieces hang from y = 0 at the roof
  rp += i0.xyz;
  if (vm == 3 || vm == 4) rp.y = (p.y - H) / B2.z;

  // cut at the collar
  if ((vm == 0 || vm == 4) && (fl & 128) == 0) {
    float cutY = G - 0.02;
    if (vm == 4) cutY = max(G - 0.02, -0.05);
    if (p.y < cutY) { float d = cutY - p.y; p.y = cutY; fc.y += an.y > 0.75 ? 0.0 : d; rp.y += d / B2.z; }
  }
  if (vm == 1 && (fl & 2097152) != 0) { // hung on the shaft above the street storey
    float over = o.y + sz.y - H;
    if (over > 0.0) { float k = clamp(1.0 - over / max(sz.y, 0.5), 0.0, 1.0); if ((fl & 1048576) == 0) { p.y = o.y + (p.y - o.y) * k; p.xz = mix(o.xz, p.xz, k); if (k <= 0.01) vis = 0.0; } }
  }
  if (vm == 1 && (fl & 128) == 0 && B6.y < 0.0 && p.y < -0.05) { float d = -0.05 - p.y; p.y = -0.05; fc.y += an.y > 0.75 ? 0.0 : d; rp.y += d; }

  if (B6.w > 0.0 && grown < 1.0 && (fl & 128) == 0 && vm != 2 && p.y > H) { // nothing overtops a buried tower
    float lim = H + grown * 12.0 + 0.6; if (p.y > lim) { fc.y -= p.y - lim; p.y = lim; }
  }
  float yb = p.y;
  if (inset != 0.0) {
    vec2 ins = min(abs(p.xz), vec2(max(inset, -2.0)));
    p.xz -= sign(p.xz) * (inset > 0.0 ? ins : vec2(inset) * min(abs(p.xz) * 0.5, 1.0));
  }
  p += shift;

  // ---- grinding against a neighbour
  vec4 B10 = cyB(bs, 10);
  if (B10.w > 0.001) {
    float dd = dot(p.xz, B10.xy) - B10.z;
    float near_ = smoothstep(-2.5, 0.0, dd) * B10.w;
    // only small pieces are knocked about; jittering the corners of a broad face would shear all of it
    float j = max(sz.x, max(sz.y, sz.z)) < 5.0 ? cyH2(vec2(floor(midY / 1.7), floor((o.x + o.z) / 2.3)) + floor(uCyT.x * 12.0) * step(0.01, uCyS.x)) * uCyS.x : 0.0;
    p.xz -= B10.xy * (max(dd, 0.0) * 0.85 * B10.w + near_ * j * 0.25);
  }

  // ---- body of the building: skew, taper, twist, lean, sway
  float ih = 1.0 / max(H, 1.0);
  float t = clamp(p.y * ih, 0.0, 1.0), tx = max(p.y, 0.0) * ih;
  if ((fl & 32768) == 0) {
    p.xz *= 1.0 - B11.z * t;
    p.xz += B11.xy * min(p.y, H * 1.5);
  }
  float tw = B1.w + B13.x;
  if (tw != 0.0) {
    float ty = (fl & 64) != 0 ? clamp(midY * ih, 0.0, 1.0) : t;
    float ns = max(H / max(S, 0.5), 1.0);
    float q = ty * ns, fq = floor(q);
    float stepped = (fq + smoothstep(0.0, 0.25, fract(q))) / ns;
    if ((fl & 64) != 0 || vm == 0) stepped = clamp((H - (storey + 0.5) * S) * ih, 0.0, 1.0);
    float a = tw * mix(ty, stepped, uCyN.x * B14.y);
    p.xz = cyRot(p.xz, a); n.xz = cyRot(n.xz, a); t3.xz = cyRot(t3.xz, a);
  }
  float bend = tx * (0.65 + 0.35 * tx);
  vec2 lean = B3.xy * bend * H + B3.zw * tx * tx;
  p.xz += lean;
  if (trem > 0.0) {
    float tt = uCyT.x * ${f(TUNE.tremorHz)};
    float s3 = floor(p.y / 3.4);
    p.xz += trem * uCyN.z * vec2(sin(tt + s3 * 1.7 + seed), sin(tt * 1.31 + s3 * 2.3)) * (0.4 + t);
  }

  p.xz = cyRot(p.xz, B0.w); n.xz = cyRot(n.xz, B0.w); t3.xz = cyRot(t3.xz, B0.w);
  cyPos = p + B0.xyz; cyNor = n;
  if (vis <= 0.0 || H < 0.05 || (vm >= 3 && sz.y <= 0.001)) cyPos = vec3(0.0, -9999.0, 0.0);

  float gside = side + (lay ? 8.0 : 0.0) + (big ? 16.0 : 0.0);
  vCyG = vec4(gside, aK.x + 32.0 * float(vm), float(bs), i5.y);
  vCyP = vec4(rp, edge);
  vCyN = vec4(tn.x * cyw + tn.z * syw, tn.y, -tn.x * syw + tn.z * cyw, yb);
#ifndef CY_DEPTH
  vCyF = fc;
  vCyE = vec4(aK.y, aK.z, aK.w, l.x);
  vCyT = vec4(normalize((modelViewMatrix * vec4(t3, 0.0)).xyz + 1e-6), lref.y);
  vCyA = vec4(mt, i2.z, i2.w, i5.x);
  vCyQ = i3; vCyR = i4;
  if (kind == 2.0 || (fl & 524288) != 0) vCyQ.xyz = P3;
#endif
}
`;
}

export function fragHead(level, textured) {
  const pom = level >= 4 ? 20 : level >= 3 ? 14 : level >= 2 ? 8 : 0;
  return /* glsl */`
${COMMON}
${VARY}
#define CY_Q ${level}
#define CY_POM ${textured ? pom : 0}
${textured ? '#define CY_TEX' : ''}
uniform highp sampler2DArray tAlb, tNor;
uniform sampler2D tNoise, tRooms, tSigns;
uniform vec4 uSurf[${MAXSURF}];
uniform vec4 uSurfM[${MAXSURF}];
uniform vec4 uCyW; // activity, frozen, haze, exposure trim
${LIGHTMAP_GLSL}

struct CyS { vec3 alb; float rough; float metal; vec3 nT; vec3 emit; float ao; vec3 add; float glass; };

vec3 cyNoise(vec2 p){
#ifdef CY_TEX
  return texture(tNoise, p).rgb;
#else
  return vec3(0.5);
#endif
}
float cyBox(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float cyAA(float d, float w){ return 1.0 - smoothstep(-w, w, d); }
float cyLine(float x, float w, float aa){ return cyAA(abs(x) - w, aa); }

// Signed distance to a window opening centred on x = 0, from y = 0 to y = h, half width hw.
float cyOpen(vec2 p, float hw, float h, float shape){
  vec2 c = vec2(p.x, p.y - h * 0.5);
  float d = cyBox(c, vec2(hw, h * 0.5));
  if (shape < 0.5) return d;
  if (shape < 1.5) { float r = min(hw, h); float sy = h - r; return p.y < sy ? d : (length(vec2(p.x / hw, (p.y - sy) / r)) - 1.0) * min(hw, r); }
  if (shape < 2.5) { float r = hw * 1.7; float ah = sqrt(r * r - (r - hw) * (r - hw)); float k = min(1.0, h * 0.6 / ah); float sy = h - ah * k;
    if (p.y < sy) return d; vec2 q = vec2(abs(p.x), (p.y - sy) / k); return max(length(q + vec2(r - hw, 0.0)) - r, abs(p.x) - hw) * k; }
  if (shape < 3.5) { vec2 r = vec2(hw, h * 0.5); return (length(c / r) - 1.0) * min(r.x, r.y); }
  if (shape < 4.5) { float r = hw * 2.2; float sy = h - r; return max(d, p.y > h - hw ? length(vec2(p.x, p.y - sy)) - r : -1e3); }
  float ch = min(hw, h * 0.5) * 0.45; return max(d, (abs(p.x) - hw + (p.y - h) + ch) * 0.7071);
}

// Samples a scanned surface. Returns albedo multiplier around 1.
void cySurf(int s, vec2 uv, vec2 gx, vec2 gy, vec3 vt, float fade, inout CyS o, out float hgt){
  vec4 A = uSurf[s], M = uSurfM[s];
  o.rough = A.y; o.metal = A.w; hgt = 0.5;
#ifdef CY_TEX
  vec2 t = uv * A.x, dx = gx * A.x, dy = gy * A.x;
#if CY_POM > 0
  float D = A.z * A.x * fade;
  if (D > 0.0004) {
    vec2 dir = -vt.xy / max(vt.z, 0.25) * D;
    float n = mix(float(CY_POM), float(CY_POM) * 0.4, vt.z);
    float st = 1.0 / n, lay = 0.0; vec2 duv = dir * st;
    float h = 1.0 - textureGrad(tNor, vec3(t, M.x), dx, dy).b; float ph = h;
    for (int i = 0; i < CY_POM; i++) { if (lay >= h) break; ph = h; t += duv; lay += st; h = 1.0 - textureGrad(tNor, vec3(t, M.x), dx, dy).b; }
    float a1 = h - lay, a0 = ph - lay + st; float w = clamp(a1 / (a1 - a0 + 1e-5), 0.0, 1.0);
    if (lay > 0.0) t -= duv * w;
  }
#endif
  vec3 al = textureGrad(tAlb, vec3(t, M.x), dx, dy).rgb * 4.0;
  vec3 nm = textureGrad(tNor, vec3(t, M.x), dx, dy).rgb;
  o.alb *= mix(vec3(1.0), al, M.z);
  o.nT.xy += (nm.xy * 2.0 - 1.0) * M.y;
  hgt = nm.b;
  o.rough = clamp(o.rough + (0.5 - hgt) * 0.18 * M.z + (al.g - 1.0) * 0.08, 0.05, 1.0);
  o.ao *= mix(1.0, 0.72 + 0.4 * hgt, M.z * 0.8);
#endif
}

vec3 cyRoom(float id, vec2 uv, float lod){
  vec2 cell = vec2(mod(id, 4.0), 7.0 - floor(id / 4.0));
  uv = clamp(uv, 0.01, 0.99);
#ifdef CY_TEX
  return textureLod(tRooms, (cell + uv) * vec2(0.25, 0.125), lod).rgb;
#else
  return vec3(0.42, 0.33, 0.22) * (0.6 + 0.6 * uv.y);
#endif
}

// Looks into a room. p: point on the glass relative to room centre (m). rd: ray in (x right, y up, z into room).
// R: half width, half height, depth.
vec3 cyInterior(vec2 p, vec3 rd, vec3 R, float id, float lod, float cut, float flip){
  rd.z = max(rd.z, 0.05);
  vec2 sg = vec2(rd.x >= 0.0 ? 1.0 : -1.0, rd.y >= 0.0 ? 1.0 : -1.0);
  vec2 tw = (sg * R.xy - p) / (rd.xy + sg * 1e-5);
  float tz = R.z / rd.z;
  float t = max(min(min(tw.x, tw.y), tz), 0.0);
  vec3 h = vec3(p, 0.0) + rd * t;
  vec2 q = h.xy / R.xy; q.x *= flip;
  float z = h.z / R.z;
  vec3 c = cyRoom(id, 0.5 + 0.5 * q / (1.0 + z), lod);
#if defined(CY_TEX) && CY_Q >= 1
  if (cut >= 0.0) {
    float tm = R.z * 0.45 / rd.z;
    if (tm < t) {
      vec2 m = (p + rd.xy * tm) / R.xy; m.x *= flip;
      vec2 uv = clamp(m * 0.5 + 0.5, 0.01, 0.99);
      vec2 cell = vec2(mod(cut, 4.0), 1.0 - floor(cut / 4.0));
      vec2 a = (cell + uv) * vec2(0.25, 0.125);
      float cov = textureLod(tRooms, a, min(lod, 4.0)).g;
      vec3 fc = textureLod(tRooms, a + vec2(0.0, 0.25), min(lod, 4.0)).rgb;
      c = mix(c, fc * 1.3, cov);
    }
  }
#endif
  return c;
}

// Dim surroundings mirrored in glass when the renderer gives none, and a little structure regardless.
vec3 cyEnv(vec3 r, float rough){
  float up = r.y;
  vec3 sky = mix(uSkyH, uSkyC, smoothstep(0.0, 0.6, up));
  float az = atan(r.x, r.z);
  float col = floor(az * 9.0);
  float hgt = 0.08 + 0.4 * cyH1(col + 3.0);
  float bld = 1.0 - smoothstep(hgt - 0.02 - rough * 0.3, hgt + rough * 0.3, up);
  vec2 g = vec2(az * 60.0, up * 70.0);
  float w = step(0.86, cyH2(floor(g))) * step(0.4, fract(g.x)) * step(0.4, fract(g.y)) * (1.0 - smoothstep(0.1, 0.4, rough));
  vec3 city = uSkyC * 0.35 + uStreetC * w * 0.5 * uCyT.w;
  vec3 c = mix(sky, city, bld * 0.85);
  return mix(c, uStreetC * 0.25 * uCyT.w + uSkyC * 0.2, smoothstep(0.0, -0.3, up));
}

// Soot over everything: pulls colours down and toward one another.
vec3 cyTone(vec3 c){ float l = dot(c, vec3(0.3, 0.55, 0.15)); c = mix(vec3(l), c, 0.72); return c * (0.62 / (1.0 + l * 0.9)); }
float cySpiral(vec2 p, float t){
  float r = length(p), a = atan(p.y, p.x);
  return 0.5 + 0.5 * sin(a * 2.0 + log(r + 0.5) * 9.0 - t);
}
`;
}

const WINDOW = /* glsl */`
// Globals for the fragment being shaded.
vec4 gB1, gB4, gB5, gB12, gB15;
float gSeed, gAA, gDist, gTime;
vec3 gV;      // toward the eye in (u, v, n)
vec3 gRefl;   // reflected direction, world

vec3 cyLamp(float warmth, float r){
  vec3 amber = vec3(1.0, 0.62, 0.28), gold = vec3(1.0, 0.80, 0.48), sick = vec3(0.78, 0.92, 0.58), cold = vec3(0.62, 0.78, 1.0), red = vec3(1.0, 0.32, 0.2);
  vec3 c = mix(gold, amber, r);
  if (r > 0.88) c = mix(gold, sick, 0.7); else if (r > 0.83) c = mix(gold, cold, 0.55); else if (r < 0.02) c = mix(amber, red, 0.7);
  return mix(mix(c, cold, 0.5), c, warmth);
}

// Shades the glazing of one opening.
// p: metres from bottom centre of the opening. hw, h: opening size. id: cell id. cellW, sill: for the room behind.
void cyWindow(inout CyS o, vec2 p, float hw, float h, float d, vec2 id, int fd, float cellW, float cellH, float sill, float litK){
  vec4 F1 = cyF(fd, 1), F2 = cyF(fd, 2), F5 = cyF(fd, 5), F6 = cyF(fd, 6), F7 = cyF(fd, 7);
  float type = F1.w;
  vec3 rnd = cyH3(id + gSeed * 0.731);
  vec3 rnd2 = cyH3(id * 1.31 + 17.0 + gSeed);
  // neighbours on a floor tend to share their state
  float grp = cyH2(vec2(floor(id.x / 3.0), id.y) + gSeed * 1.7);
  float lit = clamp(gB5.w * F5.x * litK, 0.0, 1.0);
  float pick = mix(rnd.x, grp, type == 1.0 ? 0.6 : 0.3);
  float on = step(pick, lit);
  if (type == 2.0 || type == 5.0) on = step(rnd.x, clamp(lit * 1.6 + 0.25 * step(0.01, gB5.w), 0.0, 1.0));
  on *= 1.0 - smoothstep(0.3, 0.9, uCyT.y) * 0.85;
  float dmg = gB5.z;
  float broken = step(rnd2.z, dmg * 0.9);
  on *= 1.0 - broken;
  // lights stutter while the building is worked
  float fl = 1.0;
  if (gB4.x > 0.05) fl = mix(1.0, 0.55 + 0.45 * step(0.3, cyH2(vec2(floor(gTime * ${f(TUNE.flickerMaxHz * 2)} + rnd.x), rnd.y * 91.0))), gB4.x * uCyS.y * step(0.6, rnd2.y));
  fl *= 1.0 - gB15.x * step(rnd2.x, gB15.x);

  vec2 uv = vec2(p.x / hw * 0.5 + 0.5, p.y / h);
  float aa = gAA;

  // ---- solid infills
  if (type == 4.0 || type == 6.0 || type == 7.0) {
    vec3 c = F2.rgb;
    if (type == 4.0) { // panelled door with a fanlight
      float fan = step(h - 0.55, p.y) * step(2.3, h);
      float dh = h - 0.55 * step(2.3, h);
      float leaves = hw > 0.7 ? 2.0 : 1.0; float lw = hw * 2.0 / leaves;
      vec2 q = vec2(mod(p.x + hw, lw) / lw, p.y / dh);
      vec2 g = vec2(q.x * 2.0, q.y * 3.0); vec2 gf = abs(fract(g) - 0.5);
      float pan = step(max(gf.x, gf.y), 0.36) * step(0.06, q.x) * step(q.x, 0.94);
      o.alb = c * (0.75 + 0.35 * pan); o.rough = 0.45; o.metal = 0.0;
      o.nT.xy += (fract(g) - 0.5) * pan * 0.5;
      float knob = cyAA(length(vec2(abs(p.x) - (leaves > 1.5 ? 0.1 : hw - 0.12) , p.y - 1.05)) - 0.035, aa);
      if (leaves < 1.5) knob = cyAA(length(vec2(p.x - hw + 0.12, p.y - 1.05)) - 0.035, aa);
      o.alb = mix(o.alb, vec3(0.6, 0.42, 0.16), knob); o.metal = knob;
      if (F7.y > 0.5 && q.y > 0.45 && q.y < 0.9 && abs(q.x - 0.5) < 0.32) fan = 1.0;
      if (fan > 0.5) {
        float bars = cyLine(fract(p.x / 0.3) - 0.5, 0.06, 0.05);
        o.alb = vec3(0.02); o.rough = 0.1;
        o.emit = cyLamp(1.0, 0.6) * uCyK.x * 0.32 * (0.5 + 0.5 * fract(p.y * 0.7)) * (1.0 - bars) * step(0.02, lit + 0.2 * step(0.01, gB5.w)) * (0.25 + 0.75 * uCyT.w) * (0.6 + 0.4 * rnd.y);
        o.glass = 1.0;
      }
      o.alb *= 1.0 - cyLine(p.y - dh, 0.04, aa);
    } else if (type == 6.0) { // roller shutter
      float s = p.y / 0.11; float sl = sin(s * 6.2832) * (1.0 - smoothstep(0.02, 0.06, aa));
      o.alb = c * (0.8 + 0.2 * sl) * (0.6 + 0.6 * cyNoise(p * 0.4 + id).g); o.rough = 0.6; o.metal = 0.3; o.nT.y += sl * 0.5;
    } else {
      o.alb *= 0.7; o.ao *= 0.8;
    }
    o.ao *= 0.55 + 0.45 * smoothstep(0.0, 0.35, -d);
    return;
  }

  // ---- glazing bars
  float fw = F2.w;
  float bar = 1.0 - cyAA(d + fw, aa);
  vec2 np = max(F1.yz, 1.0);
  vec2 g = uv * np;
  vec2 gm = (fract(g + 0.5) - 0.5) * vec2(hw * 2.0, h) / np;
  float bw = fw * 0.45;
  float inner = 0.0;
  if (np.x > 1.0 && g.x > 0.5 && g.x < np.x - 0.5) inner = max(inner, cyLine(gm.x, bw, aa));
  if (np.y > 1.0 && g.y > 0.5 && g.y < np.y - 0.5) inner = max(inner, cyLine(gm.y, bw * (type == 0.0 ? 1.5 : 1.0), aa));
  if (F1.x == 3.0 || (type == 8.0)) { // tracery
    vec2 c = vec2(p.x, p.y - h + hw);
    if (F1.x == 3.0) { c = vec2(p.x, p.y - h * 0.5); float a = atan(c.y, c.x); float r = length(c) / hw; inner = max(cyLine(r - 0.45, 0.04, aa / hw), cyLine(sin(a * 4.0) * r, 0.12, 0.05) * step(0.45, r)); }
    else if (c.y > 0.0) inner = max(inner * 0.0, max(cyLine(length(vec2(abs(c.x) - hw * 0.5, c.y)) - hw * 0.5, bw, aa), cyLine(length(c - vec2(0.0, hw * 0.75)) - hw * 0.28, bw, aa)));
  }
  // far away, bars fade to their average cover
  float cover = clamp((fw * 2.0 * (hw * 2.0 + h) + bw * 2.0 * ((np.x - 1.0) * h + (np.y - 1.0) * hw * 2.0)) / (hw * 2.0 * h), 0.0, 0.8);
  float farK = smoothstep(bw * 0.7, bw * 3.0, aa);
  bar = mix(max(bar, inner), cover, farK);

  // ---- the room
  vec3 rd = vec3(-gV.x, -gV.y, gV.z);
  float roomH = max(cellH, h + 0.4) * 0.5;
  float roomW = max(cellW * 0.5, hw + 0.3);
  if (type == 0.0 || type == 1.0) roomW = max(roomW, 1.7);
  vec2 rp = vec2(p.x, p.y + sill - roomH);
  rp.y = clamp(rp.y, -roomH + 0.05, roomH - 0.05);
  float set = F6.y;
  float rid;
  if (set < 0.5) rid = floor(rnd.z * 8.0);                       // homes
  else if (set < 1.5) rid = rnd.z < 0.7 ? 2.0 : (rnd.z < 0.85 ? 5.0 : 7.0); // offices
  else if (set < 2.5) rid = 8.0 + floor(rnd.z * 2.0);            // works
  else if (set < 3.5) rid = 10.0 + floor(rnd.z * 6.0);           // shops
  else if (set < 4.5) rid = rnd.z < 0.6 ? 6.0 : (rnd.z < 0.8 ? 0.0 : 14.0); // grand
  else rid = set - 10.0;                                          // one chosen room
  if (set < 0.5 && rnd.z > 0.2 && rnd.z < 0.3) rid = 0.0;
  float cut = rnd2.x < 0.55 ? floor(rnd2.x * 10.9) : -1.0;
  if (set > 2.5 && set < 3.5) cut = rnd2.x < 0.5 ? 6.0 + floor(rnd2.x * 4.0) : (rnd2.x < 0.7 ? 3.0 : -1.0);
  if (set > 1.5 && set < 2.5) cut = -1.0;
  float lod = clamp(log2(max(aa * 256.0 / (roomW * 2.0), 1.0)), 0.0, 5.0);
  vec3 room;
  float bright = 0.35 + 1.25 * rnd.y * rnd.y;
  vec3 lamp = cyLamp(F5.y, rnd2.y);
  if (type == 2.0 || type == 5.0) { lamp = mix(vec3(1.0, 0.86, 0.62), vec3(0.86, 1.0, 0.86), step(0.7, rnd2.y)); bright = 0.8 + 0.4 * rnd.y; }
#if CY_Q == 0
  room = vec3(0.30, 0.25, 0.18) * (0.7 + 0.5 * uv.y);
#else
  if (aa > 0.25) room = cyRoom(rid, vec2(0.5), 5.0) * (0.75 + 0.5 * uv.y);
  else room = cyInterior(rp, rd, vec3(roomW, roomH, F6.x), rid, lod, aa < 0.08 ? cut : -1.0, rnd.y > 0.5 ? 1.0 : -1.0);
#endif
  vec3 inside = room * lamp * 1.9 * bright;

  // ---- curtains, blinds, shades
  float dress = F7.x;
  vec3 cloth = vec3(0.0); float cl = 0.0; float trans = 0.0;
  if (dress > 0.0 && type != 2.0) {
    float k = fract(rnd.z * 7.31 + rnd2.x);
    vec3 cc = mix(vec3(0.50, 0.40, 0.27), vec3(0.34, 0.17, 0.11), step(0.55, fract(k * 13.0)));
    cc = mix(cc, vec3(0.24, 0.27, 0.2), step(0.8, fract(k * 29.0)));
    if (k < 0.34 * dress + (type == 1.0 ? 0.25 : 0.0)) { // venetian blind or roller shade
      float dr = fract(k * 5.7); float drop = 0.12 + 0.85 * dr * dr;
      float yb = 1.0 - drop;
      cl = step(yb, uv.y);
      float slats = type == 1.0 || fract(k * 3.3) > 0.5 ? 0.65 + 0.35 * sin(p.y * 110.0) * (1.0 - smoothstep(0.01, 0.03, aa)) : 1.0;
      cloth = vec3(0.55, 0.49, 0.37) * slats; trans = (0.22 + 0.25 * fract(k * 17.0)) * slats * (0.6 + 0.6 * (1.0 - uv.y));
      if (type != 1.0) cloth *= mix(vec3(1.0), cc * 1.8, 0.5);
    } else if (k < 0.85 * dress) { // curtains drawn to the sides
      float open_ = 0.1 + 0.28 * fract(k * 9.1);
      float sway = 0.04 * sin(uv.y * 3.0);
      float e = abs(uv.x - 0.5) - (0.5 - open_) - sway * (1.0 - uv.y);
      cl = smoothstep(-0.01, 0.01, e);
      cl = max(cl, step(0.9, uv.y) * step(0.5, fract(k * 4.4)));
      float fold = 0.7 + 0.3 * sin(p.x * 38.0);
      cloth = cc * fold; trans = 0.16 * fold;
    }
  }
  if (type == 8.0) { // stained glass
    vec2 sg = floor(vec2(p.x + p.y, p.y - p.x) * 3.0);
    vec3 sc = cyH3(sg + id); inside = mix(vec3(0.9, 0.5, 0.15), sc.x > 0.5 ? vec3(0.7, 0.12, 0.08) : vec3(0.15, 0.25, 0.7), 0.6) * 0.5;
  }
  if (type == 3.0) { // grimy works glazing, some panes painted or missing
    float pr = cyH2(floor(g) + id * 3.1);
    inside *= 0.55 + 0.6 * pr; if (pr > 0.93) { cl = 1.0; cloth = vec3(0.08); trans = 0.05; }
  }
  vec3 glowIn = mix(inside, cloth * lamp * trans * 1.6 * bright * (0.55 + 0.9 * dot(room, vec3(0.33)) + 0.3 * (1.0 - abs(uv.x - 0.5) * 2.0)), cl);
  float K = (type == 2.0 || type == 5.0) ? uCyK.y : uCyK.x;
  K *= F7.w;
  // up close the eye adapts, and the light falls off toward the edges of a wide pane
  float closeK = 1.0 - smoothstep(4.0, 30.0, gDist);
  if (type == 2.0 || type == 5.0) {
    vec2 fo = (uv - vec2(0.5, 0.62)) * vec2(1.8, 1.6); float falloff = 0.45 + 0.75 * exp(-dot(fo, fo));
    glowIn *= mix(1.0, falloff * 0.62, closeK);
    glowIn = glowIn / (1.0 + glowIn * 0.9 * closeK);
  } else K *= mix(1.0, 0.75, closeK);
  vec3 emit = glowIn * on * K * fl;
  // unlit rooms keep a trace of the street
  emit += mix(room * 0.035, cloth * 0.02, cl) * (1.0 - on) * (uStreetC * 1.5 + uSkyC) * (0.4 + uCyT.y * 3.0);

  // dirt and the shadow of the reveal
  float edgeAO = 0.6 + 0.4 * smoothstep(0.0, 0.25, -d);
  emit *= edgeAO;

  vec3 galb = mix(vec3(0.012, 0.014, 0.015), cloth * 0.16, cl * 0.8);
  float smudge = cyNoise(p * 0.7 + id * 0.37).r;
  o.alb = mix(galb, F2.rgb, bar);
  o.rough = mix(0.06 + 0.12 * smoothstep(0.45, 0.8, smudge), 0.5, bar);
  o.metal = 0.0;
  o.emit = emit * (1.0 - bar);
  o.glass = 1.0 - bar;
  o.nT = vec3((cyH3(floor(g) + id).xy - 0.5) * 0.03 * (1.0 - bar), 1.0);
  o.ao = edgeAO;

  if (F7.y > 0.5 && type != 4.0) { // iron bars
    float b = max(cyLine(fract(p.x / 0.16) - 0.5, 0.08, aa * 6.0), cyLine(uv.y - 0.5, 0.012, aa / h));
    b = mix(b, 0.18, smoothstep(0.02, 0.08, aa));
    o.alb = mix(o.alb, vec3(0.03), b); o.emit *= 1.0 - b; o.glass *= 1.0 - b; o.rough = mix(o.rough, 0.6, b);
  }
  if (broken > 0.5) {
    float shard = step(0.55, cyNoise(p * 1.3 + id).b + (-d < 0.12 ? 0.3 : 0.0));
    o.alb = mix(vec3(0.004), o.alb, max(shard * 0.5, bar * 0.3)); o.emit = vec3(0.0); o.glass *= shard * 0.4; o.rough = mix(0.9, o.rough, shard);
    // a few burn inside
    if (rnd.y > 0.72) o.emit = vec3(1.0, 0.35, 0.08) * (0.6 + 0.4 * sin(gTime * 7.0 + rnd.x * 40.0) * uCyS.y) * smoothstep(0.9, 0.0, uv.y) * dmg * 1.5;
  }
}
`;

const FACADE = /* glsl */`
// Wall with a grid of openings. cell: size of one bay and storey. c: point in the cell from its bottom left.
void cyFacade(inout CyS o, int fd, vec2 c, vec2 cell, vec2 id, vec2 uv, vec2 gx, vec2 gy, float litK, inout float hgt){
  vec4 F0 = cyF(fd, 0), F1 = cyF(fd, 1), F3 = cyF(fd, 3), F4 = cyF(fd, 4), F5 = cyF(fd, 5), F6 = cyF(fd, 6), F7 = cyF(fd, 7);
  float aa = gAA;
  float cnt = max(F5.z, 1.0);
  float gw = cell.x * F0.x;                 // width of the group of openings
  float gap = F5.w;
  float w1 = (gw - gap * (cnt - 1.0)) / cnt;
  float hw = w1 * 0.5, h = cell.y * F0.y, sill = cell.y * F0.z;
  vec2 p = vec2(c.x - cell.x * 0.5, c.y - sill);
  float sub = clamp(floor((p.x + gw * 0.5) / (w1 + gap)), 0.0, cnt - 1.0);
  vec2 q = vec2(p.x + gw * 0.5 - (sub * (w1 + gap) + hw), p.y);
  float shape = F1.x;
  float d = cyOpen(q, hw, h, shape);
  float alt = F4.w, trim = F3.w;
  float lodK = 1.0 - smoothstep(0.08, 0.3, aa);

  // ---- dressing of the wall around the openings
  if (alt > 0.5) {
    float m = 0.0; vec2 bump = vec2(0.0);
    float inCol = cyAA(abs(p.x) - gw * 0.5, aa);
    if (alt < 1.5) { // spandrel
      m = inCol * (1.0 - step(0.0, p.y) * step(p.y, h));
      vec2 s = vec2(p.x, mod(p.y - h, cell.y)); float sh = cell.y - h;
      float chev = abs(fract((abs(s.x) + s.y) * 2.2) - 0.5);
      bump = vec2(0.0, (chev - 0.25) * 1.2) * lodK;
      float fr = cyBox(vec2(s.x, s.y - sh * 0.5), vec2(gw * 0.5 - 0.08, sh * 0.5 - 0.1));
      m *= 0.75 + 0.25 * step(fr, 0.0);
      o.ao *= 1.0 - 0.35 * inCol * lodK * (1.0 - smoothstep(0.0, 0.12, gw * 0.5 - abs(p.x)));
    } else if (alt < 2.5) { // piers
      float pw = (cell.x - gw) * 0.28; float e = cell.x * 0.5 - abs(p.x);
      m = cyAA(e - pw, aa); bump.x = sign(p.x) * 0.6 * cyLine(e - pw, 0.04, aa) ;
      o.ao *= 1.0 - 0.3 * cyAA(abs(e - pw - 0.08) - 0.08, aa) * lodK;
    } else if (alt < 3.5) { // string course
      float e = c.y - 0.12; m = cyAA(abs(e) - 0.12, aa); bump.y = clamp(e / 0.12, -1.0, 1.0) * 0.7 * m;
      o.ao *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.35, cell.y - c.y)) * lodK;
    } else if (alt < 4.5) { // rustication
      float rows = floor(cell.y / 0.55 + 0.5), rh = cell.y / rows; float y = fract(c.y / rh);
      float xo = fract(c.x / 1.3 + floor(c.y / rh) * 0.5);
      float j = max(cyLine(min(y, 1.0 - y) * rh, 0.025, aa), cyLine(min(xo, 1.0 - xo) * 1.3, 0.02, aa) * 0.7) * lodK;
      o.alb *= 1.0 - 0.55 * j; o.nT.y += (y < 0.5 ? -1.0 : 1.0) * (1.0 - smoothstep(0.0, 0.07, min(y, 1.0 - y) * rh)) * 0.8 * lodK;
    } else if (alt < 5.5) { // fluted piers
      float e = abs(p.x) - gw * 0.5 - 0.1; m = step(0.0, e) * 0.999;
      bump.x = sin(c.x * 40.0) * 0.5 * (1.0 - smoothstep(0.01, 0.05, aa));
      o.alb *= 1.0 - 0.12 * m * (0.5 + 0.5 * sin(c.x * 40.0)) * lodK; m *= 0.6;
    } else if (alt < 6.5) { // diaper bond
      vec2 g = vec2(c.x + c.y, c.y - c.x) * 1.4; vec2 f2 = abs(fract(g) - 0.5);
      m = cyAA(abs(max(f2.x, f2.y) - 0.42) - 0.06, aa * 1.4) * 0.8;
    } else if (alt < 7.5) { // sunk panel
      float e = cyBox(vec2(p.x, c.y - cell.y * 0.5), vec2(gw * 0.5 + 0.25, cell.y * 0.5 - 0.25));
      m = cyAA(e, aa); o.ao *= 1.0 - 0.3 * m * (1.0 - smoothstep(0.0, 0.2, -e));
    } else { // continuous horizontal band (moderne)
      m = cyAA(abs(p.y - h * 0.5) - h * 0.5 - 0.12, aa);
    }
    if (m > 0.001) {
      CyS t = o; t.alb = cyTone(F4.rgb); t.nT = vec3(0.0, 0.0, 1.0); t.ao = 1.0; float th;
      cySurf(int(F6.z + 0.5), uv, gx, gy, gV, 0.0, t, th);
      o.alb = mix(o.alb, t.alb, m); o.rough = mix(o.rough, t.rough, m); o.metal = mix(o.metal, t.metal, m);
      o.nT.xy = mix(o.nT.xy, t.nT.xy + bump, m);
    }
  }

  // rain streaks under each sill
  float below = p.y < 0.0 ? -p.y : cell.y - p.y;
  float under = (1.0 - smoothstep(gw * 0.35, gw * 0.55, abs(p.x))) * exp(-below * 1.1) * step(0.0, below) * (p.y < 0.0 || p.y > h ? 1.0 : 0.0);
  float stk = cyNoise(vec2(uv.x * 0.23, uv.y * 0.05)).g;
  o.alb *= 1.0 - 0.35 * under * smoothstep(0.35, 0.7, stk);

  // some bays left blind
  float skip = F7.z > 0.0 ? step(cyH2(id + gSeed + 5.0), F7.z) : 0.0;

  // ---- trim
  if (trim > 0.5 && skip < 0.5) {
    float m = 0.0; vec2 bump = vec2(0.0); float sh = 0.0;
    float ax = abs(p.x), ghw = gw * 0.5;
    if (trim < 2.5 || (trim > 3.5 && trim < 5.5) || trim > 5.5) {
      float sd = cyBox(vec2(p.x, p.y + 0.07), vec2(ghw + 0.1, 0.07)); // sill
      m = cyAA(sd, aa); bump.y = 0.5 * m;
      sh = (1.0 - smoothstep(0.0, 0.3, -p.y - 0.14)) * step(p.y, -0.14) * step(ax, ghw + 0.1);
    }
    if (trim > 1.5 && trim < 2.5) { float ld = cyBox(vec2(p.x, p.y - h - 0.13), vec2(ghw + 0.12, 0.13)); float k = cyAA(ld, aa); m = max(m, k); if (k > 0.5) bump.y = (p.y - h - 0.13) * 4.0; }
    if (trim > 2.5 && trim < 3.5) { float k = cyAA(d - 0.16, aa); m = k; bump = normalize(vec2(q.x / hw, (q.y - h * 0.5) / h) + 1e-4) * 0.5 * smoothstep(0.06, 0.16, d); sh = max(sh, (1.0 - smoothstep(0.16, 0.4, d)) * 0.5); }
    if (trim > 3.5 && trim < 4.5) { // pediment
      float y = p.y - h - 0.08; float pw = ghw + 0.2;
      float pd = max(max(-y, ax - pw), y - 0.14 - (pw - ax) * 0.45);
      float k = cyAA(pd, aa); if (k > 0.5) bump = vec2(sign(p.x) * 0.3, 0.5);
      m = max(m, k); m = max(m, cyAA(d - 0.1, aa));
      sh = max(sh, (1.0 - smoothstep(0.0, 0.25, -y)) * step(y, 0.0) * step(ax, pw) * step(h, p.y));
    }
    if (trim > 4.5 && trim < 5.5) { // flat arch with keystone
      float y = p.y - h; float ld = max(max(-y, y - 0.3), ax - ghw - y * 0.5);
      float kd = max(max(-y + 0.05, y - 0.4), ax - 0.1 - y * 0.2);
      float k = cyAA(min(ld, kd), aa); m = max(m, k);
      if (k > 0.5) bump.x = (fract(p.x * 6.0 + y * sign(p.x) * 2.0) - 0.5) * 0.5 * step(0.0, kd);
    }
    vec3 tcol = F3.rgb;
    if (trim > 5.5) { // louvred shutters
      float sw = min(hw, (cell.x - gw) * 0.5 - 0.05);
      float sd = cyBox(vec2(ax - ghw - sw * 0.5 - 0.03, p.y - h * 0.5), vec2(sw * 0.5, h * 0.5));
      float k = cyAA(sd, aa);
      if (k > 0.01) { float lv = sin(p.y * 80.0) * (1.0 - smoothstep(0.01, 0.03, aa)); o.alb = mix(o.alb, cyTone(tcol) * (0.8 + 0.2 * lv), k); o.nT.y = mix(o.nT.y, lv * 0.6, k); o.rough = mix(o.rough, 0.6, k); }
      tcol = vec3(0.32, 0.3, 0.26);
    }
    o.ao *= 1.0 - 0.45 * sh * lodK; o.alb *= 1.0 - 0.3 * sh * lodK;
    if (m > 0.001) {
      CyS t = o; t.alb = cyTone(tcol); t.nT = vec3(0.0, 0.0, 1.0); t.ao = 1.0; float th;
      cySurf(int(F6.w + 0.5), uv, gx, gy, gV, 0.0, t, th);
      o.alb = mix(o.alb, t.alb, m); o.rough = mix(o.rough, t.rough, m); o.metal = mix(o.metal, t.metal, m); o.nT.xy = mix(o.nT.xy, t.nT.xy + bump * lodK, m);
    }
  }
  if (skip > 0.5) return;

  vec2 wid = id;
  float cover = cyAA(d, aa);

  if (cover <= 0.001) {
    return;
  }

  // ---- into the reveal
  CyS w = o; w.emit = vec3(0.0); w.glass = 0.0; w.add = vec3(0.0);
  float depth = F0.w;
  vec3 rd = vec3(-gV.x, -gV.y, max(gV.z, 0.08));
  vec2 hit = q + rd.xy / rd.z * depth;
  float dh = cyOpen(hit, hw, h, shape);
  float glassK = 1.0;
#if CY_Q >= 1
  glassK = cyAA(dh, aa);
  glassK = mix(glassK, 0.8, smoothstep(0.1, 0.4, aa));
#else
  hit = q;
#endif
  CyS gl = w;
  cyWindow(gl, hit, hw, h, min(dh, -0.001), wid, fd, cell.x, cell.y, sill, litK);
  if (glassK < 0.999) {
    // which side of the reveal
    vec2 sg = vec2(rd.x >= 0.0 ? 1.0 : -1.0, rd.y >= 0.0 ? 1.0 : -1.0);
    vec2 lim = vec2(sg.x * hw, sg.y > 0.0 ? h : 0.0);
    vec2 tt = abs((lim - q) / (abs(rd.xy) * sg + sg * 1e-5));
    bool sideHit = tt.x < tt.y;
    float tz = clamp(min(tt.x, tt.y) * rd.z / max(depth, 1e-3), 0.0, 1.0);
    vec3 rn = sideHit ? vec3(-sg.x, 0.0, 0.25) : vec3(0.0, -sg.y, 0.25);
    vec3 ralb = (trim > 2.5 && trim < 4.5 ? F3.rgb : o.alb) * 0.85;
    w.alb = mix(ralb, gl.alb, glassK); w.rough = mix(0.8, gl.rough, glassK); w.metal = gl.metal * glassK;
    w.nT = normalize(mix(rn, gl.nT, glassK));
    w.ao = mix(mix(0.75, 0.4, tz), gl.ao, glassK);
    // the reveal catches light from the room
    w.emit = mix(ralb * gl.emit * (0.25 + 0.5 * tz) * 1.5, gl.emit, glassK);
    w.glass = gl.glass * glassK;
  } else w = gl;
  o.alb = mix(o.alb, w.alb, cover); o.rough = mix(o.rough, w.rough, cover); o.metal = mix(o.metal, w.metal, cover);
  o.nT = mix(o.nT, w.nT, cover); o.emit = mix(o.emit, w.emit, cover); o.ao = mix(o.ao, w.ao, cover); o.glass = mix(o.glass, w.glass, cover);
}
`;

const KINDS = /* glsl */`
float cyGear(vec2 p, float r, float teeth, float a, out float shade){
  float l = length(p), an = atan(p.y, p.x) + a;
  float th = r * (1.0 + 0.08 * smoothstep(-0.3, 0.3, sin(an * teeth)));
  float rim = l - th;
  float spokes = abs(sin(an * 2.5)) ;
  shade = 0.75 + 0.1 * sin(l * 30.0 / r) + 0.25 * smoothstep(r, r * 0.8, l);
  float hole = min(min(r * 0.78 - l, l - r * 0.25), (spokes - 0.35) * l * 0.4);
  return max(rim, hole);
}

// The works inside the walls: drums, ribs, toothed wheels and a dull furnace light.
void cyMachine(inout CyS o, vec2 uv, float heat, float spin){
  vec2 cellS = vec2(3.0, 3.4);
  vec2 id = floor(uv / cellS), c = (fract(uv / cellS) - 0.5) * cellS;
  float r = cyH2(id + 3.7);
  vec3 iron = vec3(0.07, 0.065, 0.06), bronze = vec3(0.32, 0.2, 0.09);
  o.alb = iron * 0.5; o.metal = 0.8; o.rough = 0.5; o.nT = vec3(0.0, 0.0, 1.0); o.ao = 0.6;
  // back ribs
  float rib = sin(uv.x * 18.0);
  o.nT.x = rib * 0.4; o.alb *= 0.8 + 0.3 * rib;
  float glow = 0.0;
  if (r < 0.45) {
    float sh; float dirn = mod(id.x + id.y, 2.0) * 2.0 - 1.0;
    float g = cyGear(c, 1.25, 16.0, spin * dirn + r * 6.0, sh);
    float m = cyAA(g, gAA);
    o.alb = mix(o.alb, bronze * sh, m); o.rough = mix(o.rough, 0.38, m); o.ao = mix(0.35, 1.0, m);
    o.nT.xy = mix(o.nT.xy, c * 0.25, m);
    glow = (1.0 - m) * smoothstep(1.3, 0.2, length(c));
  } else if (r < 0.8) { // pistons
    float x = fract(c.x / 0.75 + 0.5) - 0.5; float k = floor(c.x / 0.75 + 0.5);
    float m = cyAA(abs(x) - 0.22, 0.02);
    float yy = sin(spin * 2.0 + k * 1.7 + r * 9.0) * 0.6;
    float head = cyAA(cyBox(vec2(x * 0.75, c.y - yy), vec2(0.3, 0.25)), gAA);
    o.alb = mix(o.alb, vec3(0.3, 0.3, 0.3), m); o.nT.x = mix(o.nT.x, x * 3.0, m); o.rough = mix(o.rough, 0.3, m);
    o.alb = mix(o.alb, bronze, head); o.ao = mix(o.ao, 1.0, max(m, head));
    glow = (1.0 - max(m, head)) * 0.5;
  } else { // louvres over the furnace
    float y = fract(c.y / 0.3); float m = step(abs(c.x), 1.2) * step(abs(c.y), 1.3);
    o.nT.y = mix(o.nT.y, (y - 0.5) * 1.5, m); glow = m * smoothstep(0.5, 0.9, y);
    o.alb = mix(o.alb, iron, m);
  }
  float fr = cyAA(min(cellS.x * 0.5 - abs(c.x), cellS.y * 0.5 - abs(c.y)) - 0.1, gAA);
  o.alb = mix(o.alb, iron * 1.4, fr); glow *= 1.0 - fr; o.ao = mix(o.ao, 1.0, fr);
  o.emit = vec3(1.0, 0.42, 0.12) * glow * heat * (0.6 + 0.4 * sin(gTime * 3.0 + r * 20.0));
}

// Distance-like measure of an Archimedean spiral groove.
float cyGroove(vec2 p, float pitch, float turns){
  float r = length(p), a = atan(p.y, p.x) / 6.2832;
  float v = r / pitch - a;
  return abs(fract(v) - 0.5) * pitch + step(turns * pitch, r) * 10.0;
}

// Surfaces of the platforms, bridges and barriers the player moves.
// mode 0 lift deck, 1 stage of a lift, 2 bridge deck, 3 sluice, 4 rack, 5/6 blind arcade, 7 seal.
void cyWorks(inout CyS o, vec4 Q, vec2 fuv, vec2 fsz, vec3 P, vec3 Nl, vec3 colA, vec3 colB, int surf, vec2 uv, vec2 gx, vec2 gy, float seed, inout float hgt){
  float mode = Q.x, aa = gAA;
  bool top = Nl.y > 0.7;
  float heat = max(gB4.x * 0.8, gB5.y * 0.45);
  float spin = cyB(int(vCyG.z + 0.5), 7).w;
  vec3 ember = vec3(1.0, 0.5, 0.16);
  float lk = 1.0 - smoothstep(0.02, 0.1, aa);
  vec2 em = min(fuv, fsz - fuv); float e = min(em.x, em.y);
  o.alb = cyTone(colA); cySurf(surf, uv, gx, gy, gV, 0.0, o, hgt);
  vec3 brass = cyTone(colB) * 1.1;
  float inlay = 0.0, glow = 0.0;
  if (mode < 0.5 || (mode > 1.5 && mode < 2.5)) {
    if (top) {
      vec2 c = fuv - fsz * 0.5;
      o.metal = 0.5; o.rough = 0.55;
      // tread plate
      vec2 g = vec2(c.x + c.y, c.x - c.y) / 0.16; vec2 gi = floor(g); vec2 gf = fract(g) - 0.5;
      if (mod(gi.x + gi.y, 2.0) > 0.5) gf = gf.yx;
      float tr = cyAA(length(gf * vec2(1.0, 3.5)) - 0.35, 0.1) * lk;
      o.nT.xy += gf * tr * 1.2; o.alb *= 1.0 + tr * 0.4;
      // border
      inlay = cyLine(e - 0.45, 0.05, aa) + cyLine(e - 0.62, 0.015, aa);
      float j = cyLine((fract(c.x / 1.5) - 0.5) * 1.5, 0.01, aa) + cyLine((fract(c.y / 1.5) - 0.5) * 1.5, 0.01, aa);
      if (mode < 0.5) {
        float R0 = min(fsz.x, fsz.y) * 0.34, r = length(c);
        float disc = cyAA(r - R0, aa);
        o.alb = mix(o.alb * (1.0 - 0.5 * min(j, 1.0) * lk), o.alb * 0.7, disc); o.nT.xy *= 1.0 - disc;
        inlay += cyLine(r - R0, 0.07, aa) + cyLine(r - R0 * 0.9, 0.02, aa);
        float a = atan(c.y, c.x);
        inlay += cyAA(abs(fract(a / 6.2832 * 24.0) - 0.5) * r * 0.26 - 0.02, aa) * step(R0 * 0.78, r) * step(r, R0 * 0.88);
        float gr = cyGroove(c, R0 * 0.2, 3.6);
        float sp = cyAA(gr - 0.035, aa);
        inlay += sp; glow = sp * (0.05 + 0.3 * heat) * (0.6 + 0.4 * sin(r * 4.0 - gTime * 3.0));
      } else {
        bool lx = fsz.x > fsz.y; vec2 q = lx ? c : c.yx;
        o.alb *= 1.0 - 0.5 * cyLine((fract(q.x / 2.0) - 0.5) * 2.0, 0.015, aa) * lk;
        float ch = abs(fract((q.x + abs(q.y) * 0.8) / 3.0) - 0.5) * 3.0;
        float chev = cyAA(ch - 0.08, aa) * step(abs(q.y), 0.9);
        inlay += chev * 0.8; glow = chev * (0.04 + 0.3 * heat);
      }
      glow += cyLine(e - 0.45, 0.05, aa) * (0.03 + 0.25 * heat);
    } else {
      // riveted fascia with a row of vents
      o.metal = 0.6; o.rough = 0.5;
      float y = fuv.y / fsz.y;
      vec2 rv = vec2((fract(fuv.x / 0.3) - 0.5) * 0.3, (abs(y - 0.5) - 0.3) * fsz.y);
      float rb = cyAA(length(rv) - 0.025, aa) * lk; o.nT.xy += rv * 20.0 * rb; o.alb *= 1.0 + rb;
      float vent = cyAA(cyBox(vec2((fract(fuv.x / 1.2) - 0.5) * 1.2, (y - 0.5) * fsz.y), vec2(0.4, 0.035)), aa) * step(0.6, em.x);
      o.alb *= 1.0 - vent * 0.9; glow = vent * (0.2 + 1.0 * heat);
    }
  } else if (mode < 1.5) {
    // one stage: machinery behind a frame of plate
    float S0 = Q.y; vec2 c = vec2(fuv.x, -P.y - Q.z);
    float row = floor(c.y / S0); float y = S0 - (c.y - row * S0);
    float n = max(1.0, floor(fsz.x / 2.6 + 0.5)), cw = fsz.x / n;
    vec2 q = vec2((fract(c.x / cw) - 0.5) * cw, y - S0 * 0.45);
    float d = cyBox(q, vec2(cw * 0.5 - 0.25, S0 * 0.5 - 0.45));
    float open_ = cyAA(d, aa);
    o.metal = 0.5; o.rough = 0.55;
    float fr = cyLine(d - 0.06, 0.05, aa); inlay = fr * 0.7;
    o.nT.xy += sign(q) * fr * 0.4;
    if (open_ > 0.0) {
      CyS r = o; vec2 mu = (q + vec2(cw * 0.5, S0 * 0.5)) / vec2(cw, S0) * vec2(3.0, 3.4) + vec2(floor(c.x / cw) + seed, row) * vec2(3.0, 3.4);
      cyMachine(r, mu, 0.05 + 1.2 * heat, spin + row);
      float sh = 0.5 + 0.5 * smoothstep(0.0, 0.4, -d);
      o.alb = mix(o.alb, mix(vec3(dot(r.alb, vec3(0.33))), r.alb, 0.6) * sh, open_); o.metal = mix(o.metal, 0.4, open_); o.rough = mix(o.rough, r.rough, open_);
      o.nT = mix(o.nT, r.nT, open_); o.ao = mix(o.ao, r.ao * sh, open_); o.emit = r.emit * open_ * sh;
    }
  } else if (mode < 3.5 || (mode > 4.5 && mode < 6.5)) {
    float S0 = Q.y, bw = Q.w; float dn = -P.y - Q.z;
    float row = floor(dn / S0), y = S0 - (dn - row * S0);
    float n = max(1.0, floor(fsz.x / bw + 0.5)), cw = fsz.x / n;
    vec2 q = vec2((fract(fuv.x / cw) - 0.5) * cw, y - 0.8);
    float hw = cw * 0.5 - 0.8, h = S0 - 1.6;
    float d = cyOpen(q, hw, h, mode < 3.5 ? 0.0 : mode < 5.5 ? 2.0 : 1.0);
    float open_ = cyAA(d, aa);
    float rnd = cyH2(vec2(floor(fuv.x / cw), row) + gSeed);
    // reveal
    float rev = cyAA(abs(d - 0.15) - 0.15, aa);
    o.alb *= 1.0 + rev * 0.25; o.nT.xy += vec2(sign(q.x), 0.3) * rev * 0.5;
    CyS r = o; r.alb = o.alb * 0.55; r.ao = 0.45 + 0.4 * smoothstep(0.0, 0.8, -d);
    if (mode < 3.5) { // sluice gate of riveted plate
      r.alb = vec3(0.06, 0.065, 0.065) * (0.7 + 0.6 * cyNoise(uv * 0.2).g); r.metal = 0.6; r.rough = 0.5;
      float rib = fract(q.y / 1.2); float rb = step(rib, 0.12);
      r.alb *= 1.0 + rb * 0.6; r.nT = vec3(0.0, rb * (rib < 0.06 ? -0.8 : 0.8), 1.0);
      r.alb = mix(r.alb, vec3(0.12, 0.05, 0.02), smoothstep(0.5, 0.8, cyNoise(vec2(uv.x * 0.5, uv.y * 0.05)).g) * 0.6);
      vec2 rv = vec2((fract(q.x / 0.25) - 0.5) * 0.25, (rib - 0.06) * 1.2); r.alb *= 1.0 + cyAA(length(rv) - 0.03, aa) * lk;
      r.emit = ember * cyLine(d + 0.04, 0.03, aa) * (0.05 + 1.2 * heat);
    } else {
      // blind tracery, some bays open on the works
      if (rnd < 0.3) { cyMachine(r, q * 1.2 + rnd * 30.0, 0.05 + 1.3 * heat, spin); }
      else {
        float mull = cyLine(q.x, 0.08, aa);
        float sub = cyOpen(vec2(abs(q.x) - hw * 0.5, q.y - 0.3), hw * 0.5 - 0.15, h - hw - 0.2, mode < 5.5 ? 2.0 : 1.0);
        float rose = length(q - vec2(0.0, h - hw * 0.85)) - hw * 0.4;
        float tr = max(max(cyLine(sub, 0.07, aa), cyLine(rose, 0.07, aa)), mull * step(q.y, h - hw * 1.3));
        r.alb = mix(r.alb, o.alb * 0.95, tr); r.ao = mix(r.ao, 0.9, tr);
        r.emit = ember * cyAA(rose, aa) * step(0.75, rnd) * (0.06 + heat) * step(0.3, fract(atan(q.y - (h - hw * 0.85), q.x) * 1.9));
      }
    }
    o.alb = mix(o.alb, r.alb, open_); o.ao = mix(o.ao, r.ao, open_); o.metal = mix(o.metal, r.metal, open_); o.rough = mix(o.rough, r.rough, open_);
    o.nT = mix(o.nT, r.nT, open_); o.emit = r.emit * open_;
    // string course
    float sc = cyAA(min(y, S0 - y) - 0.25, aa); o.alb *= 1.0 + sc * 0.3; o.nT.y += (y < 1.0 ? 0.6 : -0.6) * sc;
  } else if (mode < 4.5) { // rack
    float tth = fract(P.y / 0.2); o.alb = brass * (0.5 + 0.7 * step(0.5, tth)); o.metal = 0.8; o.rough = 0.4; o.nT = vec3(0.0, (tth - 0.5) * 1.5 * lk, 1.0);
  } else { // seal
    vec2 c = (fuv / fsz) * 2.0 - 1.0; float r = length(c), a2 = aa / fsz.x * 2.0;
    vec2 cr = cyRot(c, spin * 0.5);
    float sh; float g = cyAA(cyGear(cr, 0.86, 28.0, 0.0, sh), a2);
    float inner = cyAA(r - 0.66, a2);
    float sp = cyAA(cyGroove(cr, 0.16, 3.8) - 0.03, a2) * inner;
    o.alb = colA * 0.3; o.metal = 0.5; o.rough = 0.5;
    inlay = max(g * (1.0 - inner), sp) + cyLine(r - 0.66, 0.02, a2);
    glow = sp * (0.06 + 0.5 * heat);
    if (r > 1.0) { o.alb = brass * 0.6; inlay = 0.0; }
  }
  inlay = clamp(inlay, 0.0, 1.0);
  o.alb = mix(o.alb, brass, inlay); o.metal = mix(o.metal, 0.9, inlay); o.rough = mix(o.rough, 0.35, inlay);
  o.emit += ember * glow * mix(0.4, 1.0, uCyT.w);
  o.add += vec3(0.03, 0.025, 0.02) * inlay;
}

float cyGlyph(vec2 uv, vec4 rect){
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return -1.0;
  return texture(tSigns, rect.xy + uv * rect.zw).r * 2.0 - 1.0;
}
`;

// Shared by colour and depth passes: where a large piece has been eaten away.
const CUT = /* glsl */`
#ifdef CY_CUT
float cyCut(int bs, float gs, vec3 p, float yb, out float burn){
  burn = 0.0;
  bool lay = mod(gs, 16.0) >= 8.0, big = gs >= 16.0;
  vec4 B13 = cyB(bs, 13);
  float keep = 1.0;
  if (big && B13.w > 0.5) {
    vec4 B1 = cyB(bs, 1), B7 = cyB(bs, 7), B14 = cyB(bs, 14);
    float band = clamp(uCyM.w / max(B1.y, 8.0), 0.12, 0.5);
    vec2 q = vec2(p.x + p.z, yb);
    float th = cyFront(vec3(p.x, clamp(yb, 0.0, B1.y), p.z), B1, B7.y, B14.x);
    th += (cyH2(floor(q * vec2(1.6, 3.0))) - 0.5) * 0.05;
    float pr = (B7.x * (1.0 + band) - th) / band - 0.5;
    keep = lay ? pr : -pr;
    burn = 1.0 - smoothstep(0.0, 0.35, abs(pr));
  }
  return keep;
}
#endif
`;

export function fragBody() {
  return WINDOW + FACADE + KINDS + CUT + /* glsl */`
CyS gS;
vec3 gNw;

void cyMain(vec3 V, vec3 N, vec3 Pv){
  int bs = int(vCyG.z + 0.5);
  float gs = floor(vCyG.x + 0.5), side = mod(gs, 8.0);
  bool lay = mod(gs, 16.0) >= 8.0;
  float gv = floor(vCyG.y + 0.5); int slot = int(mod(gv, 32.0)); int vm = int(floor(gv / 32.0));
  float mt = floor(vCyA.x + 0.5);
  int kind = int(mod(mt, 32.0)); int sA = int(mod(floor(mt / 32.0), 32.0)), sB = int(mod(floor(mt / 1024.0), 32.0)); int mC = int(floor(mt / 32768.0));
  vec3 colA = cyCol(vCyA.y), colB = cyCol(vCyA.z);
  float seed = vCyA.w;
  vec4 Q = vCyQ, R4 = vCyR;

  gB1 = cyB(bs, 1); gB4 = cyB(bs, 4); gB5 = cyB(bs, 5); gB12 = cyB(bs, 12); gB15 = cyB(bs, 15);
  vec4 B2 = cyB(bs, lay ? 8 : 2), B6 = cyB(bs, lay ? 9 : 6), B14 = cyB(bs, 14);
  gSeed = B6.z; gTime = uCyT.x;

  vec3 P = vCyP.xyz; vec3 Nl = normalize(vCyN.xyz); float yb = vCyN.w; float edge = vCyP.w;
  vec2 fuv = vCyF.xy, fsz = max(vCyF.zw, vec2(1e-3));

  // tangent frame in view space
  vec3 T = vCyT.xyz - N * dot(vCyT.xyz, N);
  T = dot(T, T) > 1e-6 ? normalize(T) : normalize(cross(N, vec3(0.0, 1.0, 0.1)));
  vec3 Bt = cross(N, T);
  gV = vec3(dot(V, T), dot(V, Bt), dot(V, N));
  gDist = length(Pv);

  // texture coordinates fixed to the building
  vec3 an = abs(Nl);
  vec2 uv = an.y > 0.7 ? P.xz : (an.x > an.z ? vec2(-P.z * sign(Nl.x), P.y) : vec2(P.x * sign(Nl.z), P.y));
  if (an.y <= 0.7 && max(an.x, an.z) < 0.9) uv = fuv + seed;
  uv += gSeed * 0.37;
  vec2 gx = dFdx(uv), gy = dFdy(uv);
  vec2 fgx = dFdx(fuv), fgy = dFdy(fuv);
  gAA = max(max(length(fgx), length(fgy)) * 0.75, 1e-4);
  float burn = 0.0;
#ifdef CY_CUT
  if (cyCut(bs, gs, P, yb, burn) < 0.0) discard;
#endif

  CyS o; o.alb = colA; o.rough = 0.8; o.metal = 0.0; o.nT = vec3(0.0, 0.0, 1.0); o.emit = vec3(0.0); o.ao = 1.0; o.add = vec3(0.0); o.glass = 0.0;
  int surf = sA;
  bool onlyFront = (mC & 16) != 0;
  if (onlyFront && slot != 10 && slot != 4) kind = 0;
  if (slot == 1) { surf = sB; o.alb = colB; kind = 0; }
  else if (slot == 2) { surf = ${S.iron}; o.alb = vec3(0.045, 0.043, 0.042); kind = 0; }
  else if (slot == 3 && kind == 13) { o.alb = colB; }
  else if (slot == 3) { kind = 4; o.alb = colB; Q = vec4(R4.w > 0.0 ? R4.w : 1.5, 0.0, 0.0, 0.0); if (int(mod(mt, 32.0)) == 4) Q = vCyQ; }
  else if (slot == 5) { surf = ${S.wood}; o.alb = vec3(0.16, 0.10, 0.06); kind = 0; }
  else if (slot == 6) { surf = ${S.paint}; o.alb = vec3(0.012); kind = 0; }
  else if (slot == 7) { surf = ${S.brass}; o.alb = vec3(0.55, 0.38, 0.15); kind = 0; }
  else if (slot == 8) { surf = ${S.trim}; o.alb = vec3(0.30, 0.28, 0.24); kind = 0; }
  else if (slot == 9) { surf = ${S.roof}; o.alb = vec3(0.07, 0.068, 0.065); kind = 6; }
  else if (slot == 11) { kind = 4; o.alb = colA; if (int(mod(mt, 32.0)) != 4) Q = vec4(1.5, 0.0, 0.0, 0.0); }
  else if (slot == 12) { surf = ${S.metal}; o.alb = vec3(0.16, 0.09, 0.05); kind = 0; }
  else if (slot == 13) { surf = ${S.enamel}; o.alb = vec3(0.6, 0.58, 0.52); kind = 0; }
  else if (slot == 14) { surf = ${S.paint}; o.alb = vec3(0.35, 0.04, 0.03); kind = 0; }
  else if (slot == 15) { kind = 13; Q = vec4(0.0); }
  else if (slot == 4) { kind = 2; }
  else if (kind == 2) kind = 0;

  float hgt = 0.5;
  float night = uCyT.w;
  vec3 nz = cyNoise(uv * 0.045 + gSeed * 0.11);
  vec3 nz2 = cyNoise(uv * 0.31 + 0.5);

  bool wall = kind == 0 || kind == 1 || kind == 6 || kind == 11 || kind == 14;
  if (wall || kind == 2) o.alb = cyTone(o.alb);
  if ((kind == 1 || (mC & 64) != 0) && side > 3.5 && Nl.y > 0.0) { kind = 6; surf = ${S.roof}; o.alb = vec3(0.075, 0.072, 0.068); }
  if (wall) {
    float fade = (1.0 - smoothstep(10.0, 26.0, gDist));
    cySurf(surf, uv, gx, gy, gV, fade, o, hgt);
  }

  if (kind == 1) {
    int fd = int(Q.x + 0.5);
    bool xf = side == 1.0 || side == 3.0;
    float ncol = xf ? Q.z : Q.y;
    // facing in the building's frame, so that a lone panel and a whole mass number their windows alike
    float wf = abs(Nl.x) > abs(Nl.z) ? (Nl.x > 0.0 ? 1.0 : 3.0) : (Nl.z > 0.0 ? 0.0 : 2.0);
    int sd = int(wf);
    if ((mC & (1 << sd)) != 0) ncol = 0.0;
    float S0 = B2.w / B2.z;
    float idb = Q.w;
    float u0 = R4.x, span = fsz.x - 2.0 * u0;
    float cw = span / max(ncol, 1.0);
    float cu = (fuv.x - u0) / cw;
    vec2 cell, c, id; bool inside = ncol > 0.5 && cu >= 0.0 && cu < ncol;
    float idc = mod(idb, 64.0), idr = floor(idb / 64.0);
    if (R4.y <= 0.0) {
      float dn = (-P.y - R4.z) / S0;       // storeys below the roof
      float row = floor(dn);
      cell = vec2(cw, S0); c = vec2(fract(cu) * cw, (1.0 - fract(dn)) * S0);
      id = vec2(floor(cu) + idc + wf * 64.0, row + idr * 64.0);
      if (dn < 0.0 || fuv.y < R4.w) inside = false;
      // no half windows at the foot of a mass
      if (vm >= 3 && gB4.y < 0.3 && fuv.y - c.y * B2.z < R4.w - S0 * 0.3) inside = false;
    } else {
      float rh = (fsz.y - R4.z - R4.w) / R4.y; float rv = (fuv.y - R4.w) / rh;
      cell = vec2(cw, rh); c = vec2(fract(cu) * cw, fract(rv) * rh);
      id = vec2(floor(cu) + idc + wf * 64.0, 200.0 + floor(rv) + idr * 8.0);
      if (rv < 0.0 || rv >= R4.y) inside = false;
    }
    if (inside) cyFacade(o, fd, c, cell, id, uv, gx, gy, 1.0, hgt);
  } else if (kind == 2) {
    // glazing set in real geometry. Q: half width, bottom, top, descriptor. R4: col, row, cell w, cell h
    int fd = int(Q.w + 0.5);
    vec4 F1 = cyF(fd, 1);
    vec2 q = vec2(vCyE.w, fuv.y - Q.y);
    float h = Q.z - Q.y;
    float d = cyOpen(q, Q.x, h, F1.x);
    if (d > 0.0) { // spandrel of an arched head
      vec4 F3 = cyF(fd, 3), F6 = cyF(fd, 6);
      if (F3.w > 0.5) { o.alb = cyTone(F3.rgb); surf = int(F6.w + 0.5); }
      cySurf(surf, uv, gx, gy, gV, 0.0, o, hgt); o.ao *= 0.8;
    } else cyWindow(o, q, Q.x, h, d, R4.xy, fd, R4.z, R4.w, Q.y, 1.0);
  } else if (kind == 3) {
    // lettering. Q atlas rect. R4: style, gain, aspect, flicker seed
    float st = R4.x, gain = R4.y * uCyK.z;
    vec2 t = fuv / fsz;
    float asp = fsz.x / fsz.y, ta = max(R4.z, 0.01);
    vec2 box = vec2(0.9, 0.84); if (st == 3.0 || st == 4.0) box = vec2(1.0);
    vec2 ext = ta / asp > box.x / box.y ? vec2(box.x, box.x * asp / ta) : vec2(box.y * ta / asp, box.y);
    vec2 tuv = (t - 0.5) / ext + 0.5;
    float sd = Q.z > 0.0 ? cyGlyph(tuv, Q) : (step(abs(tuv.y - 0.5), 0.3) * step(0.3, fract(tuv.x * ta * 1.4)) * step(0.0, tuv.x) * step(tuv.x, 1.0)) - 0.5;
    float w = clamp(gAA / (fsz.y * ext.y) * 5.0, 0.02, 0.6);
    float ink = smoothstep(-w, w, sd);
    float fl = 1.0;
    if (R4.w > 0.0) { float k = cyH1(floor(gTime * ${f(TUNE.flickerMaxHz * 2)}) + R4.w * 7.0); float burst = step(0.82, cyH1(floor(gTime * 0.7) + R4.w)); fl = mix(1.0, step(0.35, k) * 0.9 + 0.1, burst * uCyS.y); }
    fl *= 1.0 - gB15.x;
    float lit = mix(0.12, 1.0, night) * fl;
    vec2 em = min(fuv, fsz - fuv); float ed = min(em.x, em.y);
    if (st < 0.5) { // neon on a dark can
      float tube = smoothstep(0.02, 0.12, sd) ; float core = smoothstep(0.1, 0.3, sd);
      float halo = exp(-max(-sd, 0.0) * 3.5) * step(-0.99, sd);
      o.alb = colB * 0.5; o.rough = 0.4; o.metal = 0.3;
      float rim = cyAA(ed - 0.05, gAA);
      o.alb = mix(o.alb, colA * 0.4, max(tube, rim));
      o.emit = (colA * (tube * 1.0 + halo * 0.22) + mix(colA, vec3(1.0), 0.6) * core * 0.5) * gain * lit;
      float border = cyLine(ed - 0.12, 0.018, gAA) * step(0.6, fsz.y);
      o.emit += mix(colA, vec3(1.0, 0.8, 0.5), 0.5) * border * gain * 0.6 * lit;
    } else if (st < 1.5) { // painted board, lit from above by hooded lamps
      cySurf(${S.paint}, uv, gx, gy, gV, 0.0, o, hgt);
      float wearK = smoothstep(0.62, 0.8, nz2.b + nz.r * 0.3);
      o.alb = mix(colB * (0.8 + 0.4 * nz.r), colA, ink * (1.0 - wearK * 0.6));
      float rim = cyLine(ed - 0.07, 0.015, gAA); o.alb = mix(o.alb, colA, rim);
      float lamps = 0.55 + 0.45 * cos(fuv.x / max(fsz.x / max(floor(fsz.x / 2.5), 1.0), 0.1) * 6.2832 + 3.14159);
      o.emit = o.alb * vec3(1.0, 0.85, 0.6) * gain * 0.9 * lit * lamps * (0.35 + 0.9 * t.y);
      o.rough = 0.55;
    } else if (st < 2.5) { // opal glass box, dark letters
      float rim = cyAA(ed - 0.06, gAA);
      float g = (1.0 - ink) * (1.0 - rim);
      o.alb = mix(vec3(0.03), colA * 0.6, g); o.rough = 0.3;
      o.emit = colA * g * gain * 0.4 * lit * (0.8 + 0.2 * nz.r) * (0.85 + 0.15 * sin(t.y * 3.14159));
    } else if (st < 3.5) { // free-standing letters
#ifdef CY_CUT
      if (sd < 0.0) discard;
#endif
      o.alb = colA * 0.5; o.rough = 0.4;
      float core = smoothstep(0.05, 0.25, sd);
      o.emit = colA * gain * lit * (0.55 + 0.6 * core);
    } else if (st < 4.5) { // painted straight on the brick, weathered
#ifdef CY_CUT
      if (ink < 0.5 || nz2.b * 0.6 + nz.r * 0.6> 0.78) discard;
#endif
      o.alb = colA * (0.55 + 0.5 * nz2.r); o.rough = 0.85;
      o.emit = colA * gain * lit * 0.3;
    } else { // channel letters studded with bulbs
      o.alb = colB * 0.4; o.rough = 0.5; o.metal = 0.4;
      float sp = max(fsz.y / 14.0, 0.06);
      vec2 bq = fract(fuv / sp) - 0.5;
      float bulb = mix(cyAA(length(bq) - 0.3, gAA / sp), 0.3, smoothstep(0.3, 1.0, gAA / sp));
      float chase = 0.75 + 0.25 * sin(fuv.x * 2.0 - gTime * 5.0 * uCyS.z);
      o.alb = mix(o.alb, colA * 0.5, ink);
      o.emit = (colA * ink * 0.35 + mix(colA, vec3(1.0, 0.9, 0.7), 0.5) * bulb * smoothstep(0.05, 0.15, sd) * 2.2 * chase) * gain * lit;
      o.emit += colA * exp(-max(-sd, 0.0) * 4.0) * step(-0.99, sd) * 0.12 * gain * lit;
    }
  } else if (kind == 4) {
    float k = Q.x, m = Q.y;
    if (m == 1.0) k *= mix(0.6, step(0.5, fract(gTime * min(Q.z, ${f(TUNE.flickerMaxHz)}) + Q.w + seed * 0.13)), uCyS.y);       // blink
    else if (m == 2.0) k *= 1.0 - 0.5 * uCyS.y * step(0.9, cyH1(floor(gTime * ${f(TUNE.flickerMaxHz * 2)}) + seed));    // failing
    else if (m == 3.0) k *= 0.65 + 0.35 * sin(gTime * Q.z + Q.w);                                 // breathe
    else if (m == 4.0) k *= step(0.02, gB5.w);
    float fr = 0.65 + 0.35 * max(gV.z, 0.0);
    o.emit = o.alb * k * uCyK.z * 0.6 * mix(0.25, 1.0, night) * fr * (1.0 - gB15.x * 0.8);
    o.alb *= 0.25; o.rough = 0.25;
    if (vCyE.z > 4.5) { // grimy wired glass over a dim stairwell
      vec2 g = vec2(vCyE.w / 0.6, fuv.y / 0.5); float pane = cyH2(floor(g) + seed);
      float soot = smoothstep(0.3, 0.75, nz2.g * 0.6 + cyNoise(fuv * 1.3 + seed).b * 0.5);
      float wire = cyLine((fract(fuv.y / 0.5) - 0.5) * 0.5, 0.012, gAA);
      o.emit *= (0.45 + 0.6 * pane) * (1.0 - 0.6 * soot) * (1.0 - wire) * (0.6 + 0.6 * fuv.y / fsz.y);
      o.alb = vec3(0.03, 0.032, 0.03); o.rough = 0.15 + soot * 0.4; o.glass = 0.7;
    }
  } else if (kind == 5) {
    vec4 B7 = cyB(bs, 7);
    cyMachine(o, fuv + seed, (0.15 + 1.6 * max(gB4.x, edge)) * max(Q.x, 0.3), B7.w);
  } else if (kind == 6) {
    // tar and gravel, patched, holding water
    vec2 pc = floor(uv / vec2(4.0, 3.0)); float pr = cyH2(pc + gSeed);
    o.alb *= 0.8 + 0.4 * pr;
    vec2 pf = abs(fract(uv / vec2(4.0, 3.0)) - 0.5);
    o.alb *= 1.0 - 0.3 * step(0.49, max(pf.x, pf.y)) * (1.0 - smoothstep(0.05, 0.2, gAA));
    float pud = smoothstep(0.56, 0.62, nz.r * 0.7 + nz2.r * 0.3 + (uCyT.z - 0.7) * 0.3) * uCyT.z * step(0.7, Nl.y);
    o.alb *= 1.0 - 0.5 * pud; o.rough = mix(o.rough, 0.06, pud); o.nT.xy *= 1.0 - pud; o.glass = pud * 0.6;
    vec2 em = min(fuv, fsz - fuv);
    if (side > 3.5) o.ao *= 0.55 + 0.45 * smoothstep(0.0, 1.5, min(em.x, em.y));
  } else if (kind == 7) { // awning canvas
    float sw = max(Q.x, 0.1); float s = fuv.x / sw;
    float str = Q.x > 0.0 ? mix(step(0.5, fract(s * 0.5)), 0.5, smoothstep(0.3, 1.0, gAA / sw)) : 0.0;
    cySurf(${S.cloth}, uv, gx, gy, gV, 0.0, o, hgt);
    o.alb *= mix(vec3(1.0), colB / max(colA, vec3(0.01)), str) * (0.7 + 0.5 * nz.r);
    o.alb = min(o.alb, vec3(0.9));
    o.nT.x += sin(fuv.x * 9.0) * 0.08;
    // scalloped valance
    if (vCyE.z > 0.5) {
#ifdef CY_CUT
      float sc = abs(fract(fuv.x / 0.3) - 0.5); if (vCyE.z - 1.0 < sc * sc * 1.2) discard;
#endif
    }
    o.emit = o.alb * uStreetC * Q.y * night * (Nl.y < -0.2 || vCyE.z > 0.5 ? 1.0 : 0.25);
    o.add += o.alb * 0.02;
  } else if (kind == 8) { // clock face, hands at midnight
    vec2 c = (fuv / fsz) * 2.0 - 1.0; float r = length(c); float a = atan(c.x, c.y);
    float aa = gAA / fsz.x * 2.0;
    float face = cyAA(r - 0.92, aa);
    float tk = abs(fract(a / 6.2832 * 12.0 + 0.5) - 0.5) * r * 0.5236;
    float mn = abs(fract(a / 6.2832 * 60.0 + 0.5) - 0.5) * r * 0.1047;
    float ink = cyAA(tk - 0.025, aa) * step(0.66, r) * step(r, 0.84) + cyAA(mn - 0.006, aa) * step(0.79, r) * step(r, 0.84);
    ink += cyLine(r - 0.86, 0.008, aa) + cyLine(r - 0.6, 0.006, aa) * 0.6;
    float hands = cyAA(cyBox(c - vec2(0.0, 0.33), vec2(0.022, 0.42)), aa) + cyAA(cyBox(c - vec2(-0.01, 0.2), vec2(0.04, 0.28)), aa) + cyAA(r - 0.06, aa);
    ink = clamp(ink + hands, 0.0, 1.0);
    vec3 dial = mix(colA, vec3(0.02), ink);
    o.alb = mix(colB, dial, face); o.metal = (1.0 - face) * 0.8; o.rough = 0.4;
    o.emit = dial * face * Q.x * uCyK.x * mix(0.2, 1.0, night) * (1.1 - r * 0.5);
  } else if (kind == 9) { // rows of bulbs
    float sp = max(Q.x, 0.05);
    vec2 n = max(floor(fsz / sp + 0.5), 1.0); vec2 g = fuv / fsz * n; vec2 bq = (fract(g) - 0.5) * fsz / n;
    float rr = min(min(fsz.x / n.x, fsz.y / n.y) * 0.32, 0.07);
    float halo = exp(-length(bq) / (rr * 2.2)) * 0.12 * step(0.3, sp);
    float b = mix(cyAA(length(bq) - rr, gAA), min(0.32, 3.14 * rr * rr / (fsz.x / n.x * fsz.y / n.y)), smoothstep(rr * 0.5, rr * 2.0, gAA));
    float idx = floor(g.x) + floor(g.y);
    float ch = Q.z > 0.0 ? mix(1.0, 0.25 + 0.75 * step(1.0, mod(idx - floor(gTime * min(Q.z, ${f(TUNE.flickerMaxHz * 3)})), 3.0)), 0.4 + 0.6 * uCyS.y) : 1.0;
    o.emit = colA * (b + halo) * ch * Q.y * uCyK.z * 0.7 * mix(0.2, 1.0, night) * (1.0 - gB15.x);
    o.alb = mix(colB, colA * 0.5, b); o.rough = 0.4; o.metal = 0.3 * (1.0 - b);
  } else if (kind == 10) { // open ironwork. Q: bar spacing, rail, pattern
    float sp = max(Q.x, 0.03); vec2 g = fuv / sp;
    float bw = Q.y > 0.0 ? Q.y : 0.012;
    float d = (abs(fract(g.x) - 0.5)) * sp - bw;
    if (Q.z == 1.0) d = min(d, abs(fract(g.y) - 0.5) * sp - bw);
    else if (Q.z == 2.0) { vec2 r2 = vec2(fuv.x + fuv.y, fuv.x - fuv.y) / sp; d = (min(abs(fract(r2.x) - 0.5), abs(fract(r2.y) - 0.5))) * sp * 0.7 - bw; }
    else if (Q.z == 3.0) { vec2 cc = (fract(vec2(g.x, fuv.y / fsz.y)) - 0.5) * vec2(sp, fsz.y); d = min(d, abs(length(cc) - sp * 0.45) - bw); }
    else if (Q.z == 4.0) { // truss
      float bay = fsz.y; vec2 cc = vec2(fract(fuv.x / bay), fuv.y / bay); float dir = mod(floor(fuv.x / bay), 2.0);
      float dg = abs((dir > 0.5 ? cc.x : 1.0 - cc.x) - cc.y) * bay * 0.7071 - bw * 1.5; d = min(dg, min(cc.x, 1.0 - cc.x) * bay - bw * 1.5); }
    vec2 em = min(fuv, fsz - fuv);
    d = min(d, (Q.z == 4.0 || Q.w > 0.0 ? min(em.x, em.y) : em.y) - max(bw * 2.5, 0.03));
    if (Q.z == 5.0) d = max(d, (fuv.y - fsz.y + 0.12 * abs(fract(g.x) - 0.5) * 2.0));
#ifdef CY_CUT
    float cov = clamp(bw * 2.0 / sp * (Q.z > 0.5 ? 2.0 : 1.2), 0.0, 1.0);
    if (gAA > sp * 0.5) { if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > cov + 0.15) discard; }
    else if (d > 0.0) discard;
#endif
    cySurf(${S.iron}, uv, gx, gy, gV, 0.0, o, hgt);
  } else if (kind == 11) { // jointed panels, rivets, flutes
    vec2 ps = max(Q.xy, vec2(0.05)); vec2 g = fuv / ps; vec2 pf = (fract(g) - 0.5) * ps; vec2 e2 = ps * 0.5 - abs(pf);
    float lk = 1.0 - smoothstep(0.03, 0.15, gAA);
    if (Q.z < 0.5) { float j = cyAA(min(e2.x, e2.y) - 0.012, gAA) * lk; o.alb *= (1.0 - 0.6 * j) * (0.9 + 0.2 * cyH2(floor(g) + seed)); o.nT.xy += sign(pf) * (1.0 - smoothstep(0.0, 0.04, e2)) * 0.6 * lk; }
    else if (Q.z < 1.5) { float j = cyAA(min(e2.x, e2.y) - 0.01, gAA) * lk; o.alb *= 1.0 - 0.5 * j;
      vec2 rv = vec2(min(e2.x, e2.y) - 0.06, (fract((e2.x < e2.y ? fuv.y : fuv.x) / 0.15) - 0.5) * 0.15); float rb = cyAA(length(rv) - 0.018, gAA) * lk; o.nT.xy += rv * 30.0 * rb; o.alb *= 1.0 + rb * 0.5; }
    else if (Q.z < 2.5) { float s = sin(g.x * 6.2832); o.nT.x += s * 0.7 * lk; o.alb *= 1.0 - 0.25 * (0.5 - 0.5 * cos(g.x * 6.2832)) * lk - 0.1; }
    else if (Q.z < 3.5) { float s = fract(g.y); o.nT.y += (s - 0.5) * 1.2 * lk; o.alb *= mix(0.8, 0.55 + 0.45 * s, lk); }
    else if (Q.z < 4.5) { // deco chevrons / sunburst relief
      vec2 c = fuv / fsz - vec2(0.5, 0.0); c.x *= fsz.x / fsz.y; float a = atan(c.x, c.y); float r = length(c);
      float ray = sin(a * 24.0); float ring = sin(r * 30.0);
      float m = r < 0.45 ? ring : ray; o.nT.xy += vec2(m * 0.5, 0.3 * m) * lk; o.alb *= 0.75 + 0.35 * m * lk; }
    else { // coffers
      float e = min(e2.x, e2.y); float m = smoothstep(0.08, 0.14, e); o.ao *= 1.0 - 0.4 * m; o.alb *= 1.0 - 0.25 * m;
      o.nT.xy -= sign(pf) * (1.0 - abs(m * 2.0 - 1.0)) * 0.8 * (e2.x < e2.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0)); }
  } else if (kind == 12) { // hoarding poster: sun, sea and a striped umbrella, or bills
    vec2 t = fuv / fsz; float asp = fsz.x / fsz.y; vec2 c = vec2(t.x * asp, t.y);
    vec3 pc;
    float v = mod(floor(Q.x), 4.0);
    if (v < 0.5) {
      pc = mix(vec3(0.75, 0.55, 0.25), vec3(0.12, 0.35, 0.6), smoothstep(0.35, 1.0, t.y));
      vec2 sc = c - vec2(asp * 0.68, 0.52); float r = length(sc);
      pc = mix(pc, vec3(0.95, 0.75, 0.3), 0.35 * step(0.5, fract(atan(sc.y, sc.x) * 3.0)) * step(0.4, t.y));
      pc = mix(pc, vec3(1.0, 0.85, 0.4), cyAA(r - 0.2, 0.005));
      if (t.y < 0.42) pc = mix(vec3(0.05, 0.2, 0.35), vec3(0.1, 0.4, 0.5), t.y / 0.42) + 0.08 * step(0.7, sin(t.y * 120.0 + sin(c.x * 9.0) * 2.0));
      if (t.y < 0.16 + 0.05 * sin(c.x * 2.0)) pc = vec3(0.8, 0.65, 0.42);
      vec2 uc = c - vec2(asp * 0.25, 0.55);
      if (abs(uc.x + uc.y * 0.2) < 0.008 && uc.y < 0.0 && uc.y > -0.45) pc = vec3(0.2, 0.15, 0.1);
      if (uc.y > 0.0 && length(uc * vec2(1.0, 1.8)) < 0.28) pc = mix(vec3(0.7, 0.1, 0.08), vec3(0.9, 0.85, 0.75), step(0.5, fract(atan(uc.x, uc.y + 0.1) * 2.5)));
    } else if (v < 1.5) {
      pc = colB; float r = length(c - vec2(asp * 0.5, 0.5));
      pc = mix(pc, colA, step(0.5, fract(r * 6.0 - atan(c.y - 0.5, c.x - asp * 0.5) / 6.2832)) * 0.8 * step(r, 0.42));
      pc = mix(pc, colA * 0.8, step(abs(t.y - 0.5), 0.04) * step(0.5, r));
    } else if (v < 2.5) {
      vec2 g = vec2(c.x * 3.0, c.y * 2.0); vec3 rr = cyH3(floor(g) + seed); vec2 bq = fract(g);
      pc = mix(vec3(0.6, 0.55, 0.42), rr * 0.5 + 0.1, step(0.5, rr.x) * 0.7);
      float lines = step(0.5, fract(bq.y * 9.0)) * step(0.15, bq.x) * step(bq.x, 0.85) * step(0.15, bq.y) * step(bq.y, 0.6);
      pc *= 1.0 - 0.6 * lines; pc = mix(pc, vec3(0.4, 0.05, 0.04), step(0.68, bq.y) * step(bq.y, 0.88) * step(0.1, bq.x) * step(bq.x, 0.9));
      if (min(bq.x, bq.y) < 0.04) pc = vec3(0.12, 0.1, 0.08);
    } else {
      pc = mix(vec3(0.5, 0.08, 0.05), vec3(0.08, 0.06, 0.06), step(t.y, 0.3));
      for (int i = 0; i < 5; i++) { float x = asp * (0.15 + 0.175 * float(i)); float hh = 0.4 + 0.4 * cyH1(float(i) + seed); if (abs(c.x - x) < asp * 0.06 && t.y < hh) pc = vec3(0.85, 0.65, 0.3) * (0.6 + 0.4 * step(0.5, fract(t.y * 20.0))); }
    }
    float age = nz.r * 0.6 + nz2.b * 0.4;
    pc *= 0.55 + 0.45 * smoothstep(0.25, 0.6, age); pc = mix(pc, vec3(dot(pc, vec3(0.33))), 0.35);
    vec2 em = min(fuv, fsz - fuv); if (min(em.x, em.y) < 0.08) pc = vec3(0.05);
    o.alb = pc * 0.8; o.rough = 0.7;
    float lamps = 0.6 + 0.4 * cos((fuv.x / 3.0) * 6.2832);
    o.emit = o.alb * vec3(1.0, 0.88, 0.7) * Q.y * night * lamps * (0.3 + t.y);
  } else if (kind == 13) {
    o.alb = vec3(0.02, 0.022, 0.024); o.rough = 0.08 + 0.1 * nz2.r; o.glass = 1.0; o.metal = 0.0;
    if (Q.z > 0.0) { // a lit room behind shaped glazing
      vec3 rr = cyH3(vec2(seed, 3.0));
      vec2 q = vec2(vCyE.w, fuv.y - fsz.y * 0.5);
      vec3 room = cyInterior(q, vec3(-gV.x, -gV.y, gV.z), vec3(max(fsz.x * 0.6, 1.6), fsz.y * 0.5, 4.0), floor(rr.x * 8.0), clamp(log2(max(gAA * 80.0, 1.0)), 0.0, 5.0), rr.y < 0.5 ? floor(rr.y * 12.0) : -1.0, 1.0);
      float cur = smoothstep(0.25, 0.5, abs(fract(q.x / 1.6 + rr.z) - 0.5)) * 0.8;
      vec3 lc = cyLamp(1.0, rr.z);
      o.emit = mix(room * lc * 1.9, lc * 0.25, cur) * Q.x * uCyK.x * mix(0.15, 1.0, night) * (1.0 - gB15.x) + room * 0.02;
      o.alb = mix(o.alb, vec3(0.12, 0.1, 0.08), cur);
    } else if (Q.x > 0.0) {
      vec2 g = fuv / max(Q.y, 0.3); vec2 gf = abs(fract(g) - 0.5); float b = step(0.46, max(gf.x, gf.y));
      o.emit = colA * Q.x * uCyK.x * (1.0 - b) * (0.5 + 0.5 * cyH2(floor(g) + seed)) * mix(0.2, 1.0, night); o.glass -= b * o.glass;
    }
  } else if (kind == 14) {
    o.alb *= 0.5;
  } else if (kind == 16) {
    cyWorks(o, Q, fuv, fsz, P, Nl, colA, colB, surf, uv, gx, gy, seed, hgt);
    if (Nl.y > 0.7) { o.rough = mix(o.rough, 0.25, uCyT.z * 0.6); o.alb *= 1.0 - 0.25 * uCyT.z; }
  }

  // ---- weather
  if (wall && o.glass < 0.5) {
    float vert = 1.0 - step(0.7, an.y);
    float grime = B14.z;
    // broad mottling hides the repeat of the scans
    o.alb *= 0.72 + 0.56 * nz.r;
    o.alb *= mix(vec3(1.0), vec3(1.08, 1.0, 0.9), nz2.r);
    // soot runs down from every ledge
    float fromTop = vm == 1 ? fsz.y - fuv.y : max(-P.y, 0.0);
    if (vm == 2 || (vm == 0 && kind == 0)) fromTop = min(fsz.y - fuv.y, 6.0);
    float run = cyNoise(vec2(uv.x * 0.11 + nz.r * 0.05, uv.y * 0.021)).g * 0.65 + cyNoise(vec2(uv.x * 0.043, uv.y * 0.013) + 0.37).g * 0.35;
    float soot = vert * smoothstep(0.47, 0.72, run + 0.12 * exp(-max(fromTop, 0.0) * 0.3)) * (0.25 + 0.75 * exp(-max(fromTop, 0.0) * 0.18));
    o.alb *= 1.0 - soot * 0.38 * grime;
    o.alb = mix(o.alb, vec3(dot(o.alb, vec3(0.3, 0.5, 0.2))), 0.18 * grime);
    // splash and filth at the foot
    float foot = (1.0 - smoothstep(0.0, 1.6 + nz.r * 1.5, yb)) * vert;
    o.alb *= 1.0 - 0.45 * foot * grime;
    o.ao *= 0.6 + 0.4 * smoothstep(-0.5, 3.0, yb);
    // worn arrises
    float wear = vCyE.y;
    if (kind == 0 && (mC & 32) == 0) { vec2 em = min(fuv, fsz - fuv); float e = min(em.x, em.y); wear = max(wear, (1.0 - smoothstep(0.0, 0.05, e)) * step(0.12, min(fsz.x, fsz.y)) * 0.8); }
    wear *= smoothstep(0.35, 0.65, nz2.b + 0.1);
    if (o.metal > 0.3) { o.alb = mix(o.alb, vec3(0.35, 0.33, 0.3), wear * 0.6); o.rough = mix(o.rough, 0.35, wear); }
    else o.alb = mix(o.alb, o.alb * 1.5 + 0.02, wear * 0.7);
    // rain darkens and polishes whatever faces the sky, and streaks the walls
    float wet = uCyT.z * (an.y > 0.7 ? (Nl.y > 0.0 ? 1.0 : 0.0) : 0.25 + 0.35 * smoothstep(0.5, 0.75, run));
    o.alb *= 1.0 - 0.35 * wet * (1.0 - o.metal);
    o.rough = mix(o.rough, min(o.rough, an.y > 0.7 ? 0.3 : 0.45), wet * 0.7);
  }
  o.ao *= vCyE.x;

  // ---- damage: scorched breaches open on rubble and darkness
  float dmg = gB5.z;
  if (dmg > 0.01 && (kind == 0 || kind == 1 || kind == 6 || kind == 11)) {
    vec2 dq = (an.y > 0.7 ? P.xz : vec2(P.x + P.z, P.y));
    float n1 = cyNoise(dq * 0.035 + gSeed).r, n2 = cyNoise(dq * 0.21).b;
    float top = clamp(yb / max(gB1.y, 1.0), 0.0, 1.0);
    float v = n1 * 0.75 + n2 * 0.25 + (hgt - 0.5) * 0.06 - (1.0 - top) * 0.12;
    float th = 0.78 - dmg * 0.36;
    float scorch = smoothstep(th - 0.12, th, v);
    o.alb *= 1.0 - 0.8 * scorch; o.emit *= 1.0 - scorch;
    // cracks running out of the breach
    float cr = abs(cyNoise(dq * 0.12 + 3.1).r - 0.5);
    o.alb *= 1.0 - 0.7 * (1.0 - smoothstep(0.0, 0.012, cr)) * smoothstep(th - 0.25, th - 0.05, v);
    if (v > th) {
      float dep = v - th;
      CyS r = o; r.alb = vec3(0.16, 0.11, 0.09); r.nT = vec3(0.0, 0.0, 1.0); r.ao = 1.0; float rh;
      cySurf(${S.rubble}, uv, gx, gy, gV, 0.0, r, rh);
      float hole = smoothstep(0.03, 0.07, dep + (rh - 0.5) * 0.04);
      // floor slabs cross the void
      float slab = step(fract(P.y / 3.4 + gV.y * 0.3), 0.09);
      vec3 deep = mix(vec3(0.006, 0.005, 0.005), r.alb * 0.25, slab);
      o.alb = mix(r.alb, deep, hole); o.nT = mix(r.nT, vec3(0.0, 0.0, 1.0), hole); o.rough = 0.95; o.metal = 0.0; o.glass = 0.0;
      o.ao = mix(0.8, 0.3, hole);
      float ember = smoothstep(0.62, 0.8, cyNoise(dq * 0.5 + vec2(0.0, -gTime * 0.05)).b) * hole * smoothstep(0.5, 0.7, n1 + 0.1);
      o.emit = vec3(1.0, 0.3, 0.06) * ember * 1.2 * dmg;
    }
  }

  // ---- the seam where matter is being remade
  vec4 B10 = cyB(bs, 10);
  if (B10.w > 0.001) edge = max(edge, smoothstep(-1.2, 0.0, dot(P.xz, B10.xy) - B10.z) * B10.w);
  float seam = max(burn, edge * 0.6);
  if (seam > 0.01 && kind != 5) {
    float n3 = cyNoise(vec2(P.x + P.z, yb) * 0.4 + gTime * 0.05).b;
    float m = smoothstep(0.35, 0.75, seam + (n3 - 0.5) * 0.8);
    if (burn > 0.01) {
      CyS r = o; r.emit = vec3(0.0);
      cyMachine(r, vec2(P.x + P.z, yb), 1.2, gTime);
      float mm = smoothstep(0.45, 0.7, burn + (n3 - 0.5) * 0.6);
      o.alb = mix(o.alb, r.alb, mm); o.metal = mix(o.metal, r.metal, mm); o.rough = mix(o.rough, r.rough, mm); o.nT = mix(o.nT, r.nT, mm); o.emit = mix(o.emit, r.emit, mm); o.glass *= 1.0 - mm;
    }
    o.emit += uStrainC * m * 0.10 * (0.5 + n3) * uCyK.w;
  }

  // ---- normal back to view space
  vec3 nT = normalize(vec3(o.nT.xy, max(o.nT.z, 0.2)));
  gNw = normalize(T * nT.x + Bt * nT.y + N * nT.z);
  gS = o;
  gS.alb = max(gS.alb, vec3(0.0));

  // ---- light the city sheds on itself
  vec3 Nw = inverseTransformDirection(gNw, viewMatrix);
  vec3 Vw = inverseTransformDirection(V, viewMatrix);
  float up = Nw.y;
  float hg = max(yb, 0.0);
  // lamps and shop windows below throw warm light up the walls; undersides catch most
  float fall = exp(-hg / uCyL.y);
  float facing = 0.55 - 0.45 * up;
  float pool = 0.65 + 0.7 * cyNoise(vec2((P.x + P.z) * 0.02 + gSeed, 0.3)).r;
  vec3 Pw = cameraPosition - Vw * gDist;
  vec4 cm = cyMap(Pw.xz + Nw.xz * 3.0);
  vec3 amb = (uStreetC * 0.45 * pool * B14.w + cm.rgb * 1.6) * uCyL.x * fall * facing * night;
  // deep between close walls less sky reaches down
  float canyon = mix(mix(0.55, 1.0, cm.a), 1.0, smoothstep(0.0, 25.0, hg));
  o.ao *= canyon; gS.ao = o.ao;
  amb += uSkyC * uCyL.z * (0.6 + 0.4 * up) * (0.5 + 0.5 * clamp(hg / 40.0, 0.0, 1.0));
  // floodlights grazing crowns and towers from their ledges
  if (gB12.w > 0.0) {
    float fy = gB1.y - hg; // below roof
    float src = gB15.y > 0.0 ? gB15.y : 14.0;
    float k = fy < src ? exp(-(src - fy) / (src * 0.55)) : 0.0;
    if (fy < 0.0) k = exp(fy / 10.0) * 0.9 + 0.25;
    float scallop = 0.55 + 0.45 * sin((P.x + P.z) * 0.9);
    amb += gB12.rgb * gB12.w * uCyL.w * k * (0.5 + 0.5 * scallop) * (0.75 - 0.6 * up) * night;
  }
  gS.add += amb;

  // ---- held by a will: light gathers on edges and seams, with a faint shimmer between
  float glow = gB5.x, strain = gB5.y;
  if (glow + strain > 0.003 && kind != 4) {
    bool flat_ = an.y > 0.7;
    vec2 sp = flat_ ? P.xz : vec2(an.x > an.z ? P.z : P.x, hg - gB1.y * 0.5);
    // lines keep a couple of pixels of width far away and stay thin up close
    float px = clamp(sqrt(length(fgx) * length(fgy)), 0.002, 0.6);
    float lw = max(0.03, px * 1.1);
    float far_ = smoothstep(12.0, 90.0, gDist);
    // the mass this point belongs to: the footprint, or a setback above it
    vec2 hc = vec2(0.0), hs = gB1.xz * 0.5; float topY = gB1.y, footY = 0.0;
    for (int i = 0; i < 2; i++) {
      vec4 tr = cyB(bs, 16 + i); if (tr.w <= 0.0) break;
      float foot = gB1.y - tr.w;
      if (hg > foot + (flat_ ? 0.3 : 0.02)) { hs = tr.xy; hc.y = tr.z; footY = foot; break; }
      topY = foot;
    }
    vec2 ce = abs(hs - abs(P.xz - hc));
    float corner = flat_ ? min(ce.x, ce.y) : (an.x > an.z ? ce.y : ce.x);
    float rimE = flat_ ? corner : min(corner, min(abs(topY - hg), abs(hg - footY)));
    // faces set well inside the outline (sides of piers, reveals) carry none of it
    if (!flat_) rimE += max((an.x > an.z ? ce.x : ce.y) - 1.0, 0.0) * 4.0;
    if (flat_ && abs(hg - topY) > 1.6) rimE = 1e3; // ledges and sills are not the roof
    float line = (1.0 - smoothstep(lw * 0.4, lw * 1.4, rimE)) + 0.10 * exp(-rimE / (0.3 + far_ * 1.0));
    // arrises of the larger mouldings, sills and piers, here and there
    vec2 em = min(fuv, fsz - fuv);
    float small = min(fsz.x, fsz.y);
    float arris = (1.0 - smoothstep(lw * 0.2, lw * 1.1, min(em.x, em.y))) * smoothstep(0.4, 1.0, small) * (1.0 - smoothstep(0.02, 0.07, px));
    if (kind == 1 || kind == 2 || kind == 6 || (mC & 32) != 0) arris *= 0.25;
    arris = max(arris, smoothstep(0.5, 1.0, vCyE.y) * 0.4 * (1.0 - smoothstep(0.02, 0.07, px)));
    float t = gTime * (0.6 + strain * 2.0) * (0.3 + 0.7 * uCyS.z);
    float sp1 = cySpiral(sp * 0.3, t * 1.6);
    float ripple = 0.5 + 0.5 * sin(length(sp) * 0.9 - t * 3.0);
    arris *= smoothstep(0.5, 0.75, nz.g * 0.6 + nz2.r * 0.5 + 0.25 * (ripple - 0.5));
    float pulse = 0.82 + 0.18 * sin(gTime * ${f(TUNE.glowPulseHz * 6.2832)});
    float travel = 0.55 + 0.45 * sin((P.x + P.z) * 0.25 + hg * 0.35 - t * 2.5);
    vec3 gc = mix(uGlowC, uStrainC, strain);
    float shimmer = smoothstep(0.6, 1.0, sp1 * 0.65 + ripple * 0.45) * (0.5 + hgt);
    float k = glow * pulse * (line * 0.55 * travel + arris * 0.12 * travel + shimmer * 0.02);
    // far off, a breath of body so the chosen mass still reads among its neighbours
    float farBody = glow * pulse * far_ * (0.035 + 0.08 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0));
    if (strain > 0.003) {
      // hairline seams open along a few floor lines and in the joints of the masonry
      float st = max(B2.w, 1.0);
      float row = floor((gB1.y - hg) / st + 0.5);
      float fl = abs((gB1.y - hg) / st - row) * st;
      float few = step(cyH1(row * 3.7 + gSeed), mix(0.6, 0.3, far_));
      float gap = few * smoothstep(0.45, 0.7, cyNoise(vec2((P.x + P.z) * 0.05 - t * 0.02, row * 0.37)).r);
      float seamL = flat_ ? 0.0 : (1.0 - smoothstep(lw * 0.3, lw, fl)) * gap;
      float joint = (1.0 - smoothstep(0.08, 0.2, hgt)) * smoothstep(0.6, 0.85, nz2.r) * (1.0 - far_) * (wall ? 1.0 : 0.0);
      float cr = (1.0 - smoothstep(0.0, 0.005 + px * 0.008, abs(cyNoise(sp * 0.09 + gSeed).r - 0.5))) * smoothstep(0.5, 0.75, nz.g) * (1.0 - far_ * 0.7);
      k += strain * (line * 0.35 + arris * 0.1 + (seamL * 0.45 + joint * 0.12 + cr * 0.3) * (0.4 + 0.6 * ripple) + shimmer * 0.02);
      farBody += strain * far_ * 0.04;
    }
    float nearK = mix(0.7, 1.3, far_);
    gS.emit += gc * min(k, 1.0) * nearK * uCyK.w * (1.0 - 0.6 * o.glass);
    gS.add += gc * farBody * uCyK.w * 1.5;
  }
  gRefl = reflect(-Vw, Nw);
}
`;
}

export const SURFACE = /* glsl */`
{
  vec3 cyV = normalize(vViewPosition);
  cyMain(cyV, normal, vViewPosition);
  diffuseColor.rgb = gS.alb;
#ifdef CY_PBR
  roughnessFactor = gS.rough; metalnessFactor = gS.metal;
#endif
  normal = gNw; nonPerturbedNormal = normalize(mix(nonPerturbedNormal, gNw, 0.5));
  totalEmissiveRadiance = gS.emit;
#ifdef CY_GFX
  gAO = gS.ao; gCav = gS.ao; gRimK = 0.25 * (1.0 - gS.glass);
#endif
}
`;

export const LIGHT = /* glsl */`
{
#if !defined(CY_GFX) || !defined(CY_PBR)
  reflectedLight.indirectDiffuse *= gS.ao;
  reflectedLight.indirectSpecular *= gS.ao;
#endif
  reflectedLight.directDiffuse *= mix(1.0, gS.ao, 0.6);
  reflectedLight.directSpecular *= mix(1.0, gS.ao, 0.6);
  reflectedLight.indirectDiffuse += gS.add * gS.alb * (1.0 - gS.metal * 0.6) * gS.ao;
  float nv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  float fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  float sm = 1.0 - smoothstep(0.1, 0.6, gS.rough);
  vec3 env = cyEnv(gRefl, gS.rough);
  reflectedLight.indirectSpecular += env * (fr * sm * 0.8 + gS.glass * 0.025) * uCyW.w * gS.ao;
  reflectedLight.indirectSpecular += (env * 0.5 + gS.add * 0.5) * gS.alb * gS.metal * (1.0 - gS.rough * 0.7) * 0.6 * gS.ao * uCyW.w;
#ifndef CY_GFX
  // a breath of rim so that masses part from the dark behind them
  reflectedLight.indirectDiffuse += uSkyC * pow(1.0 - nv, 4.0) * uCyL.z * 1.5 * (gS.alb + 0.03) * gS.ao;
#endif
}
`;

export function depthHooks() {
  return {
    depthHead: COMMON + `varying vec4 vCyP; varying vec4 vCyN; flat varying vec4 vCyG;\n` + CUT,
    depthClip: `#ifdef CY_CUT\n{ float b; if (cyCut(int(vCyG.z + 0.5), floor(vCyG.x + 0.5), vCyP.xyz, vCyN.w, b) < 0.0) discard; }\n#endif`,
  };
}

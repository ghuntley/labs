// Shared lighting for everything solid in Kesarabad.

export const common = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyCol;
uniform vec3 uGroundCol;
uniform vec3 uFogCol;
uniform vec3 uFogSun;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform float uFogDen;
uniform float uNight;
uniform float uTime;
uniform vec3 uCam;

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

vec3 skyGrad(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uZenith, pow(h, 0.42));
  float s = max(dot(d, uSunDir), 0.0);
  c += uFogSun * (pow(s, 6.0) * 0.35 + pow(s, 48.0) * 0.5) * (1.0 - h * 0.5);
  return c;
}
vec3 applyFog(vec3 c, vec3 wp) {
  vec3 v = wp - uCam;
  float d = length(v);
  vec3 dir = v / max(d, 1e-3);
  float hgt = exp(-max(wp.y, 0.0) * 0.018);
  float f = 1.0 - exp(-d * uFogDen * (0.45 + 0.55 * hgt));
  float s = max(dot(dir, uSunDir), 0.0);
  vec3 fc = uFogCol + uFogSun * pow(s, 5.0) * 0.55;
  return mix(c, fc, clamp(f, 0.0, 1.0));
}
`;

export const shadowChunk = /* glsl */ `
#ifdef SHADOWS
uniform sampler2D uShadow;
uniform mat4 uShadowMat;
uniform float uShadowTexel;
float shadowAt(vec3 wp, vec3 n) {
  vec4 sc = uShadowMat * vec4(wp + n * 0.12, 1.0);
  vec3 p = sc.xyz * 0.5 + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
  float z = p.z - 0.0012;
  float t = uShadowTexel;
  float s = 0.0;
  // bilinear percentage-closer filtering: soft edges without dither noise
  vec2 st = p.xy / t - 0.5, f = fract(st), b = (floor(st) + 0.5) * t;
  #ifdef SOFT
  vec3 wx = vec3(1.0 - f.x, 1.0, f.x), wy = vec3(1.0 - f.y, 1.0, f.y);
  for (int j = 0; j < 3; j++) {
    float row = 0.0;
    for (int i = 0; i < 3; i++) row += step(z, texture2D(uShadow, b + vec2(float(i - 1), float(j - 1)) * t).r) * (i == 0 ? wx.x : i == 1 ? wx.y : wx.z);
    s += row * (j == 0 ? wy.x : j == 1 ? wy.y : wy.z);
  }
  s *= 0.25;
  #else
  float s00 = step(z, texture2D(uShadow, b).r), s10 = step(z, texture2D(uShadow, b + vec2(t, 0.0)).r);
  float s01 = step(z, texture2D(uShadow, b + vec2(0.0, t)).r), s11 = step(z, texture2D(uShadow, b + vec2(t, t)).r);
  s = mix(mix(s00, s10, f.x), mix(s01, s11, f.x), f.y);
  #endif
  vec2 e = smoothstep(0.0, 0.08, p.xy) * smoothstep(1.0, 0.92, p.xy);
  return mix(1.0, s, e.x * e.y);
}
#else
float shadowAt(vec3 wp, vec3 n) { return 1.0; }
#endif
uniform sampler2D uLightMap;
uniform vec4 uLightRect; // x0, z0, 1/size
uniform vec4 uDyn[6];    // dynamic point lights: xyz, radius
uniform vec3 uDynCol[6];
vec3 cityLight(vec3 wp) {
  vec2 uv = (wp.xz - uLightRect.xy) * uLightRect.zw;
  vec3 l = texture2D(uLightMap, uv).rgb;
  return l * l * 3.0 * exp(-max(wp.y - 2.0, 0.0) * 0.16) * uNight;
}
vec3 dynLight(vec3 wp, vec3 n) {
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec3 d = uDyn[i].xyz - wp;
    float r = uDyn[i].w;
    float k = max(1.0 - dot(d, d) / (r * r), 0.0);
    if (k > 0.0) acc += uDynCol[i] * k * k * (0.35 + 0.65 * max(dot(n, normalize(d)), 0.0));
  }
  return acc;
}
`;

// Limb animation for instanced people and animals, and wheel spin for vehicles.
const animChunk = /* glsl */ `
#ifdef INSTANCED
attribute vec4 iPos;   // xyz, heading
attribute vec4 iRot;   // pitch, roll, scale, flash
attribute vec3 iColA;
attribute vec3 iColB;
attribute vec3 iColC;
attribute vec3 iColD;
attribute vec4 iAnim;
#endif
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
`;

export const worldVert = (kind) => /* glsl */ `
${kind !== 'static' ? '#define INSTANCED' : ''}
attribute vec3 color;
attribute vec4 surf;
uniform float uTime;
uniform float uSiren;
varying vec3 vW;
varying vec3 vN;
varying vec3 vC;
varying vec2 vUv;
varying vec4 vS;
varying float vFlash;
${animChunk}
${kind === 'person' ? /* glsl */ `
// parts: 1 torso, 2 head, 3/4 upper arms L/R, 5/6 forearms, 7/8 thighs, 9/10 shins, 11 held item, 12 skirt
// iAnim: phase, stride, pose, poseT
void limb(inout vec3 p, inout vec3 n, vec3 piv, mat3 R) { p = R * (p - piv) + piv; n = R * n; }
` : ''}
${kind === 'car' ? 'uniform vec4 uWheel[4];' : ''}
void main() {
  vec3 p = position, n = normal;
  vC = color; vUv = uv; vS = surf; vFlash = 0.0;
  float mode = surf.z;
  ${kind === 'static' ? /* glsl */ `
  if (mode == 4.0 || mode == 5.0) {
    float w = surf.w;
    float ph = uTime * (mode == 4.0 ? 1.3 : 5.0) + p.x * 0.35 + p.z * 0.27;
    p.x += sin(ph) * w * 0.12; p.z += cos(ph * 0.8) * w * 0.1;
    if (mode == 5.0) p.y += sin(ph * 1.7 + p.y) * w * 0.06;
  }
  vW = (modelMatrix * vec4(p, 1.0)).xyz; vN = n;
  ` : /* glsl */ `
  if (mode == 1.0) vC *= iColA;
  else if (mode == 6.0) vC *= iColB;
  else if (mode == 12.0) vC *= iColC;
  else if (mode == 7.0) vC *= iColD;
  `}
  ${kind === 'car' ? /* glsl */ `
  // iAnim: wheel spin, steer, brake, lights(0 off, 1 on, 2 siren) ; aux = wheel index+1, 9 = rider
  float part = surf.w;
  if (part > 0.5 && part < 4.5) {
    vec4 wc = uWheel[int(part - 0.5)];
    mat3 R = rotY(wc.w * -iAnim.y * 0.45) * rotX(iAnim.x);
    p = R * (p - wc.xyz) + wc.xyz; n = R * n;
  } else if (part > 8.5 && part < 9.5) {
    if (iRot.z < 0.0) p = vec3(0.0, -50.0, 0.0); // no rider
  } else if (part > 9.5 && part < 10.5) {
    if (mod(floor(iAnim.w / 4.0), 2.0) < 0.5) p = vec3(0.0, -50.0, 0.0); // optional extra
  } else if (part > 10.5 && part < 11.5) {
    if (mod(floor(iAnim.w / 8.0), 2.0) < 0.5) p = vec3(0.0, -50.0, 0.0);
  }
  float lights = mod(iAnim.w, 4.0);
  if (mode == 9.0) vS.x = 0.25 + iAnim.z * 3.0 + (lights > 0.5 ? 0.8 : 0.0);
  if (mode == 8.0) vS.x = lights > 0.5 ? 4.0 : 0.15;
  if (mode == 10.0 || mode == 11.0) {
    float ph = step(0.5, fract(uTime * 2.5 + (mode == 11.0 ? 0.5 : 0.0)));
    vS.x = lights > 1.5 ? 0.4 + ph * 6.0 * uSiren : 0.1;
  }
  ` : ''}
  ${kind === 'person' ? personChunk : ''}
  ${kind === 'cow' ? cowChunk : ''}
  ${kind !== 'static' ? /* glsl */ `
  mat3 W = rotY(iPos.w) * rotX(iRot.x) * rotZ(iRot.y);
  vW = W * (p * abs(iRot.z)) + iPos.xyz;
  vN = W * n;
  vFlash = iRot.w;
  ` : ''}
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}
`;

// Person rig. Joint pivots must match models.js.
const personChunk = /* glsl */ `
  {
    float part = surf.w;
    float ph = iAnim.x, st = iAnim.y, pose = floor(iAnim.z + 0.001), pt = fract(iAnim.z);
    float sw = sin(ph) * st;
    float side = (part == 3.0 || part == 5.0 || part == 7.0 || part == 9.0) ? 1.0 : -1.0; // +x is the left hand
    bool armU = part == 3.0 || part == 4.0, armL = part == 5.0 || part == 6.0 || part == 11.0;
    bool legU = part == 7.0 || part == 8.0, legL = part == 9.0 || part == 10.0;
    if (part == 11.0 && iAnim.w < 0.5) p = vec3(0.0, -50.0, 0.0);
    // negative x-rotation swings a hanging limb forward (+z)
    float hip = -sw * side * 0.75;
    float knee = max(0.0, sin(ph + 1.9 + (side > 0.0 ? 0.0 : 3.14159))) * st * 1.25;
    float sho = sw * side * 0.7;
    float elb = -0.15 - st * 0.9;
    float abd = 0.06 * side;
    float lean = st * 0.12;
    float twist = sw * 0.12;
    float drop = abs(cos(ph)) * st * 0.05 - st * 0.04;
    float headYaw = 0.0;
    if (pose == 1.0) { // seated rider / driver
      hip = -1.45; knee = 1.45; sho = -1.0; elb = -0.5; lean = 0.12; drop = 0.0; twist = 0.0;
    } else if (pose == 2.0 || pose == 3.0 || pose == 4.0) { // bat swings
      float k = pt < 0.3 ? pt / 0.3 : 1.0;
      float e = 1.0 - (1.0 - k) * (1.0 - k);
      float dir = pose == 3.0 ? -1.0 : 1.0;
      if (pose == 4.0) { // overhead smash
        sho = mix(-3.0, -1.0, e); elb = -0.2; abd = -0.25 * side; lean = mix(-0.15, 0.4, e);
      } else {
        twist = mix(-1.3, 1.2, e) * dir;
        sho = -1.45; elb = -0.25; abd = -0.35 * side; lean = 0.2;
      }
      hip = -0.4 * side; knee = 0.35;
    } else if (pose == 5.0) { // wind-up telegraph
      twist = -0.9 * pt - 0.2; lean = -0.15;
      if (side < 0.0) { sho = -2.6; elb = -0.9; } else { sho = -1.2; elb = -0.3; }
      hip = -0.35 * side; knee = 0.3;
    } else if (pose == 6.0) { // thrown / tumbling
      sho = -2.6 + sin(uTime * 20.0 + side) * 0.4; abd = 0.9 * side; hip = -0.6 + 0.5 * side; knee = 0.8; elb = -0.4;
    } else if (pose == 7.0) { // cheering / angry shake
      float s2 = sin(uTime * 14.0 + side * 2.0);
      sho = -2.7 + s2 * 0.3; abd = 0.35 * side; elb = -0.5 + s2 * 0.3;
    } else if (pose == 8.0) { // hand up: stop! / hail
      if (side < 0.0) { sho = -1.7; elb = -0.1; abd = 0.0; }
    } else if (pose == 9.0) { // airborne
      hip = side > 0.0 ? -0.9 : 0.2; knee = side > 0.0 ? 1.3 : 0.6; sho = side * 0.8 - 0.6; abd = 0.6 * side; elb = -0.6;
    } else if (pose == 10.0) { // throw
      float e = smoothstep(0.0, 0.5, pt);
      if (side < 0.0) { sho = mix(-3.6, -1.2, e); elb = -0.3; } else { sho = -0.8; }
      twist = mix(-0.7, 0.6, e); lean = 0.25 * e;
    } else if (pose == 11.0) { // sitting on a bike, leaning in
      hip = -1.25; knee = 1.75; sho = -1.05; elb = -0.25; lean = 0.42; drop = 0.0; twist = 0.0; abd = 0.12 * side;
    } else if (pose == 12.0) { // guard stance
      sho = -0.9 + sin(uTime * 5.0) * 0.08; elb = -1.3; hip = -0.3 * side; knee = 0.35; lean = 0.12; drop = -0.05;
      if (side < 0.0) sho = -0.5;
    } else if (pose == 13.0) { // carrying on the head / phone
      if (side > 0.0) { sho = -2.8; abd = 0.5; elb = -1.6; }
    } else if (pose == 14.0) { // knocked flat
      sho = -2.9; abd = 0.5 * side; hip = 0.1 * side; knee = 0.15; elb = -0.2; lean = 0.0;
    } else if (pose == 15.0) { // roll tuck
      hip = -2.0; knee = 2.2; sho = -1.2; elb = -1.2; lean = 0.9; drop = -0.35;
    } else if (pose == 16.0) { // pillion
      hip = -1.3; knee = 1.5; sho = -0.7; elb = -0.6; lean = 0.15; drop = 0.0; twist = 0.0;
    } else if (st < 0.05) {
      sho = sin(uTime * 1.7 + iPos.x) * 0.04; headYaw = sin(uTime * 0.6 + iPos.x * 3.0) * 0.5;
      drop = sin(uTime * 2.0 + iPos.z) * 0.006;
    }
    if (legU || legL) {
      vec3 hp = vec3(0.1 * side, 0.92, 0.0), kp = vec3(0.1 * side, 0.5, 0.0);
      if (legL) limb(p, n, kp, rotX(knee));
      float splay = (pose == 11.0 || pose == 16.0) ? 0.28 * side : (pose == 1.0 ? 0.1 * side : 0.0);
      limb(p, n, hp, rotZ(splay) * rotX(hip));
    } else if (part == 12.0) {
      if (pose == 1.0 || pose == 11.0 || pose == 16.0 || pose == 15.0) limb(p, n, vec3(0.0, 0.95, 0.0), rotX(-1.2));
      else p.z += (0.95 - p.y) * abs(sw) * 0.25 * sign(p.z + 1e-4);
    } else {
      if (armU || armL) {
        vec3 sp = vec3(0.21 * side, 1.42, 0.0), ep = vec3(0.23 * side, 1.14, 0.0);
        if (armL) limb(p, n, ep, rotX(elb));
        limb(p, n, sp, rotZ(abd) * rotX(sho));
      }
      if (part == 2.0) limb(p, n, vec3(0.0, 1.52, 0.0), rotY(headYaw) * rotX(-lean * 0.6));
      limb(p, n, vec3(0.0, 0.95, 0.0), rotY(twist) * rotX(lean));
    }
    p.y += drop;
  }
`;

// Cow rig: 1 body, 2 head, 3..6 legs, 7 tail. iAnim: phase, stride, sit, headDown
const cowChunk = /* glsl */ `
  {
    float part = surf.w;
    float ph = iAnim.x, st = iAnim.y, sit = iAnim.z, look = iAnim.w;
    if (part >= 3.0 && part <= 6.0) {
      float fz = part < 5.0 ? 0.55 : -0.6;
      float sx = mod(part, 2.0) < 0.5 ? 1.0 : -1.0;
      float a = sin(ph + (sx * fz > 0.0 ? 0.0 : 3.14159)) * 0.45 * st;
      vec3 piv = vec3(0.0, 0.85, fz);
      mat3 R = rotX(a * (1.0 - sit));
      p = R * (p - piv) + piv; n = R * n;
      // sitting cows fold their legs underneath
      p.y = mix(p.y, 0.95 - (0.95 - p.y) * 0.3, sit);
      p.z += sit * (fz > 0.0 ? 0.18 : 0.12) * step(p.y, 0.8);
    } else if (part == 2.0) {
      vec3 piv = vec3(0.0, 1.2, 0.7);
      float yaw = sin(uTime * 0.5 + iPos.x) * 0.35 * (1.0 - st);
      float nod = look + sin(uTime * 3.0 + iPos.z) * 0.03;
      mat3 R = rotY(yaw * (1.0 - abs(look))) * rotX(nod);
      p = R * (p - piv) + piv; n = R * n;
    } else if (part == 7.0) {
      vec3 piv = vec3(0.0, 1.36, -0.9);
      mat3 R = rotZ(sin(uTime * 2.6 + iPos.x) * 0.45);
      p = R * (p - piv) + piv; n = R * n;
    }
    p.y -= sit * 0.62;
  }
`;

export const worldFrag = (kind) => /* glsl */ `
${common}
${shadowChunk}
uniform sampler2D uAtlas;
uniform float uFlashK;
uniform vec4 uSee; // player xyz, strength
varying vec3 vW;
varying vec3 vN;
varying vec3 vC;
varying vec2 vUv;
varying vec4 vS;
varying float vFlash;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  ${kind === 'static' ? /* glsl */ `
  if (uSee.w > 0.0 && vS.z > 3.5 && vS.z < 5.5) { // thin out leaves and bunting between the lens and the player
    vec3 ax = uSee.xyz - uCam; float L = length(ax); ax /= L;
    vec3 q = vW - uCam; float t = dot(q, ax);
    if (t < L - 0.5) {
      float r = length(q - ax * max(t, 0.0));
      float k = max(smoothstep(3.2, 1.4, r), smoothstep(5.0, 2.5, length(q))) * uSee.w;
      vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
      float th = fract(dot(cell, vec2(0.25, 0.5625)) + 0.03);
      if (k * 0.9 > th) discard;
    }
  }` : ''}
  vec3 V = normalize(uCam - vW);
  float mode = floor(vS.z + 0.5);
  vec3 tex = texture2D(uAtlas, vUv).rgb;
  vec3 alb = vC * tex;
  float emit = vS.x, gloss = vS.y;
  vec3 emi = vec3(0.0);

  ${kind === 'static' ? /* glsl */ `
  if (mode == 0.0 && gloss < 0.2) {
    // plaster mottling and rising damp
    vec2 q = abs(n.y) > 0.5 ? vW.xz : vec2(vW.x + vW.z, vW.y);
    float m = hash12(floor(q * 3.0)) * 0.5 + hash12(floor(q * 0.7)) * 0.5;
    float streak = hash12(vec2(floor(q.x * 2.5), 1.0));
    alb *= 0.93 + 0.1 * m - 0.06 * streak * step(abs(n.y), 0.5);
  }
  ` : ''}
  if (mode == 2.0) { // lights that wake at dusk, each at its own hour
    float on = smoothstep(vS.w, vS.w + 0.15, uNight);
    emi = alb * emit * on + alb * emit * 0.04;
  } else if (mode == 3.0) {
    float on = step(fract(vS.w * 7.13), 0.55) * smoothstep(0.2, 0.6, uNight);
    vec3 warm = mix(vec3(1.0, 0.62, 0.28), vec3(0.75, 0.9, 1.0), step(0.7, fract(vS.w * 3.7)));
    emi = warm * on * emit;
  } else if (mode == 15.0) { // distant facades
    if (abs(n.y) < 0.5) {
      vec2 q = vec2((vW.x + vW.z) / 4.0, vW.y / 3.6), id = floor(q), f = fract(q);
      float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.3, f.y) * step(f.y, 0.8);
      float h = hash12(id + vS.w);
      alb = mix(alb, alb * 0.45, win * 0.8);
      emi = mix(vec3(1.0, 0.65, 0.3), vec3(0.8, 0.9, 1.0), step(0.85, h)) * win * step(0.6, h) * 2.2 * smoothstep(0.2, 0.7, uNight);
    }
  } else if (mode == 13.0) {
    emi = alb * emit * (0.25 + 0.75 * uNight);
  } else {
    emi = alb * emit;
  }

  float ndl = dot(n, uSunDir);
  float diff = max(ndl, 0.0);
  if (mode == 4.0) diff = max(ndl, 0.0) * 0.75 + 0.25;
  ${kind === 'person' || kind === 'cow' ? 'diff = max(ndl * 0.8 + 0.2, 0.0);' : ''}
  float sh = diff > 0.0 ? shadowAt(vW, n) : 0.0;
  vec3 amb = mix(uGroundCol, uSkyCol, n.y * 0.5 + 0.5);
  vec3 col = alb * (amb + uSunCol * diff * sh);
  if (uNight > 0.01) col += alb * cityLight(vW);
  col += alb * dynLight(vW, n);

  if (gloss > 0.15) {
    vec3 R = reflect(-V, n);
    float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
    vec3 env = R.y > 0.0 ? skyGrad(R) : mix(uHorizon * 0.5, uGroundCol * 0.6, min(1.0, -R.y * 4.0));
    // a hint of skyline in reflections
    float sky = step(0.12 + 0.1 * sin(atan(R.z, R.x) * 9.0), R.y);
    env *= mix(0.55, 1.0, sky);
    float k = mode == 14.0 ? 0.75 : mode == 3.0 ? mix(0.25, 0.9, fr) : fr * gloss + gloss * 0.06;
    if (mode == 14.0) env *= alb * 1.4;
    col = mix(col, env * (0.6 + 0.4 * sh), clamp(k, 0.0, 1.0) * (mode == 3.0 ? 1.0 - uNight * 0.5 : 1.0));
    vec3 H = normalize(V + uSunDir);
    col += uSunCol * pow(max(dot(n, H), 0.0), mix(16.0, 180.0, gloss)) * gloss * 2.5 * sh;
  }
  ${kind !== 'static' ? /* glsl */ `
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  col += (uSkyCol * 0.5 + uSunCol * 0.12) * rim * 0.6;
  ` : ''}
  col += emi;
  col = mix(col, vec3(1.6, 1.5, 1.4), vFlash * uFlashK);
  gl_FragColor = vec4(applyFog(col, vW), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const depthFrag = /* glsl */ `void main() { gl_FragColor = vec4(1.0); }`;

// Glassware and what is in it. Each glass or bottle is one smooth shell. The ray from the eye is followed through it:
// bent on entering the drink, coloured by how far it travels inside, and sent on to whatever stands behind.
import * as THREE from './three.js';
import { patch, extend, matQuality } from './materials.js';
import { airU, LAMPS } from './air.js';
import { buildVessels, liftVessels } from './vessels.js';
import { R } from './tuning.js';

const U = v => ({ value: v });
export const glassU = { tBehind: U(null), uBehind: U(new THREE.Vector4(1, 1, 0, 0)), uProj: U(new THREE.Matrix4()) };
let behind = null, taken = -1, owner = null, target = null;

// Glassware is drawn only where the scene behind it can be copied.
export const glassOn = () => matQuality.level >= 2 && !!target;
export function glassTarget(t) { target = t; taken = -1; }

// Copies the frame drawn so far, once, before the first glass is drawn over it.
function grab(r) {
  const t = r.getRenderTarget(), f = r.info.render.frame;
  if (!t || t !== target) { glassU.uBehind.value.z = 0; return; }
  if (!behind || owner !== r || behind.image.width !== t.width || behind.image.height !== t.height) {
    behind?.dispose(); behind = new THREE.FramebufferTexture(t.width, t.height); behind.type = THREE.HalfFloatType;
    behind.generateMipmaps = true; behind.minFilter = THREE.LinearMipmapLinearFilter; behind.magFilter = THREE.LinearFilter; owner = r; taken = -1;
  }
  if (taken !== f) { r.copyFramebufferToTexture(behind); taken = f; }
  glassU.tBehind.value = behind; glassU.uBehind.value.set(1 / t.width, 1 / t.height, 1, 0);
}

const VARY = 'varying vec4 vVes; varying vec4 vLvl; varying vec4 vKnd; varying vec3 vAx; varying vec3 vAy; varying vec3 vDrink;';

const PARS = `${VARY}
uniform sampler2D tBehind; uniform vec4 uBehind; uniform mat4 uProj; uniform vec4 uLampP[${LAMPS}]; uniform vec3 uLampC[${LAMPS}];
uniform vec4 uKeyP; uniform vec3 uKeyC, uKeyD; uniform float uGlow;
mat3 gM; vec3 gVP; vec3 gL0; // vessel to view, this point in view space and in the vessel
float gSeed;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
// Bubbles packed in a head: x is how near the middle of one, y its own number.
vec2 cells(vec2 p){ vec2 i = floor(p), f = fract(p); float d = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); float h = h21(i + g);
    vec2 o = g + 0.15 + 0.7 * vec2(h, fract(h * 57.3)) - f; float e = dot(o, o); if (e < d) { d = e; id = h; } }
  return vec2(sqrt(d), id); }
vec3 envAt(vec3 P, vec3 D, float rough){
#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
  if (uProbe.w > 0.5) { vec3 Ds = D + vec3(equal(D, vec3(0.0))) * 1e-4;
    vec3 t3 = max((uProbeHi - P) / Ds, (uProbeLo - P) / Ds); float t = max(min(min(t3.x, t3.y), t3.z), 0.0); D = normalize(P + D * t - uProbe.xyz); }
  return textureLod(envMap, envMapRotation * D, roughnessToMip(rough)).rgb * envMapIntensity;
#else
  return vec3(0.0);
#endif
}
vec3 gEnvK;
// What lies along a ray leaving the vessel at local point q, going local way d.
vec3 beyond(vec3 q, vec3 d, float reach, float blur){
  vec3 v = gVP + gM * (q - gL0), w = gM * d;
  vec3 env = envAt(vWPos, inverseTransformDirection(w, viewMatrix), 0.15 + blur * 0.1) * gEnvK;
  if (uBehind.z < 0.5) return env;
  vec4 c = uProj * vec4(v + w * reach, 1.0); vec2 uv = c.xy / max(c.w, 1e-3) * 0.5 + 0.5;
  vec2 e = smoothstep(-0.02, 0.06, uv) * (1.0 - smoothstep(0.94, 1.02, uv));
  float k = e.x * e.y * smoothstep(0.1, 0.5, -w.z) * step(0.0, c.w);
  vec3 s = min(textureLod(tBehind, clamp(uv, 0.002, 0.998), blur).rgb, vec3(30.0));
  return mix(env, s, k);
}
// Distance along d from p to the wall of an upright cylinder of radius r.
float wall(vec3 p, vec3 d, float r){ float a = dot(d.xz, d.xz); if (a < 1e-6) return 1e3; float b = dot(p.xz, d.xz), c = dot(p.xz, p.xz) - r * r; return max((-b + sqrt(max(b * b - a * c, 0.0))) / a, 0.0); }
float fres(float c, float f0){ return f0 + (1.0 - f0) * pow(1.0 - clamp(c, 0.0, 1.0), 5.0); }
`;

// After the lights: gE, gAO and the gathered light are known. diffuseColor was left white, so totalDiffuse is the light arriving.
const MAIN = `
{
  vec3 E = totalDiffuse; // what a white card returns here
  vec3 L0 = vVes.xyz; float r0 = max(vVes.w, 0.004), rE = r0, base = vLvl.x, fill = vLvl.y, top = vLvl.z, H = vLvl.w;
  float kind = mod(vKnd.x, 4.0), lace = vKnd.z, Rm = vKnd.w; gSeed = vKnd.y * 91.0;
  bool beer = kind > 0.5 && kind < 1.5, bottle = kind > 1.5 && kind < 2.5, cloudy = kind > 2.5;
  vec3 ax = normalize(vAx), ay = normalize(vAy); gM = mat3(ax, ay, cross(ax, ay));
  gVP = -vViewPosition; gL0 = L0;
  mat3 toL = transpose(gM);
  vec3 d = toL * normalize(gVP), n = normalize(toL * normal);
  gEnvK = uProbe.w > 0.5 ? clamp((gE + 0.05) / (uProbeE + 0.05), 0.35, 2.0) : vec3(1.0);
  if (uWear.y > 0.5 && uProbe.w < 0.5) gEnvK = (gE * RECIPROCAL_PI) / max(uProbeE, vec3(1e-3));
  // light from all round, and the main light in the vessel's frame
  vec3 amb = reflectedLight.indirectDiffuse;
  vec3 kd = vec3(0.0, 0.3, 0.0); vec3 kc = vec3(0.0);
  for (int i = 0; i < ${LAMPS}; i++) { if (uLampP[i].w <= 0.0) continue; vec3 q = uLampP[i].xyz - vWPos; float r = length(q);
    vec3 c = uLampC[i] / pow(max(r, 0.6), 1.6) * clamp(1.0 - r / uLampP[i].w, 0.0, 1.0); kc += c; kd += q / r * dot(c, vec3(0.33)); }
  if (uKeyP.w > 0.0) { float k = 1.0 - smoothstep(uKeyP.w * 0.5, uKeyP.w * 1.3, length(vWPos - uKeyP.xyz)); kc += uKeyC * k * 0.8; kd += uKeyD * dot(uKeyC, vec3(0.33)) * k; }
  vec3 kl = normalize(toL * ((viewMatrix * vec4(normalize(kd), 0.0)).xyz));
  vec3 around = amb + kc * 0.5 + (uWear.y > 0.5 ? vec3(0.0) : uSunCol * 0.12);
  float dist = length(gVP); float near = 1.0 - smoothstep(1.2, 3.5, dist);
  float ang = atan(L0.z, L0.x + 1e-7); vec2 skin = vec2(ang * Rm, L0.y); // metres round and up the outside
  bool cap = abs(n.y) > 0.95;
  if (!cap) { vec2 rd = normalize(L0.xz + 1e-6); n = normalize(vec3(rd.x * length(n.xz), n.y, rd.y * length(n.xz))); L0.xz = rd * r0; gL0 = L0; }
  float cv = clamp(dot(-d, n), 0.0, 1.0);
  float F = fres(cv, 0.04);
  vec3 sig = -log(clamp(vDrink, vec3(0.002), vec3(0.995))) / (Rm * 2.0);
  vec3 foamC = vDrink.r < 0.1 ? vec3(0.5, 0.4, 0.28) : vec3(0.62, 0.56, 0.46);
  float wob = ((vn(L0.xz * 60.0 + gSeed) - 0.5) * 0.004 + (vn(L0.xz * 400.0) - 0.5) * 0.0015 * near) * step(0.0005, top - fill);
  float yF = fill + wob, yT = top + wob * 0.6;
  bool hasFoam = top - fill > 0.0005, full = fill > 0.0;
  vec3 col = vec3(0.0); float spec = 1.0;

  vec3 p = L0, dir = d; bool inside = false;
  float lo = max(base, 0.0), hi = base < 0.0 ? H + base : H;
  float foot = base < 0.0 ? step(hi, p.y) : step(p.y, lo);

  // where the ray meets the drink
  if (full && p.y >= lo && p.y < yF && !(cap && n.y > 0.0 && yT < H - 0.001)) inside = true;
  bool inFoam = hasFoam && p.y >= yF && p.y < yT;
  bool inFoot = foot > 0.5 && !bottle;
  if (bottle && p.y < lo) inside = full;

  vec3 laceC = vec3(0.0); float laceA = 0.0;
  if (!inside && !inFoam && !inFoot) {
    // through the empty part: two thin walls, then perhaps down onto the drink
    float tw = wall(p, dir, r0);
    float surf = full ? yT : lo;
    float ts = dir.y < -1e-4 ? (surf - p.y) / dir.y : 1e3;
    if (ts < tw && ts > -1e-4) {
      p += dir * max(ts, 0.0);
      if (hasFoam) inFoam = true; else if (full) { inside = true; } else inFoot = true;
      if (inside || inFoot || inFoam) { n = vec3(0.0, 1.0, 0.0); r0 = max(length(p.xz) + 0.002, r0 * 0.9); }
    } else {
      vec3 q = p + dir * min(tw, 0.3);
      float edge = 1.0 - cv;
      // the walls thicken toward the outline and bend what is behind a little
      vec3 bend = normalize(dir - vec3(n.x, 0.0, n.z) * 0.12 * edge);
      float rim = smoothstep(0.55, 0.97, edge);
      vec3 b = beyond(q, bend, 0.5, 0.0);
      vec3 tint = bottle ? exp(-sig * 0.012) : vec3(0.93, 0.97, 0.95);
      col = b * mix(vec3(1.0), tint, min(1.0, 0.5 + rim)) * (1.0 - 0.45 * rim * rim) * 1.1;
      // light caught in the far wall
      col += around * (0.03 + 0.08 * rim) + envAt(vWPos, inverseTransformDirection(gM * reflect(dir, -normalize(vec3(q.x, 0.0, q.z) + 1e-5)), viewMatrix), 0.05) * gEnvK * 0.06;
    }
    if (!cap && lace > 0.0) { // rings of dried froth left by each mouthful
      float a = L0.y - yT;
      vec2 w = skin + vec2(gSeed, gSeed * 0.7);
      float s = L0.y * 30.0 + vn(w * vec2(25.0, 30.0)) * 2.2 + sin(ang + gSeed) * 0.8;
      float band = smoothstep(0.7, 0.97, fract(s)) * (1.0 - smoothstep(0.97, 1.0, fract(s)));
      vec2 c1 = cells(w * 500.0), c2 = cells(w * 1300.0);
      float web = smoothstep(0.45, 0.8, c1.x) * 0.6 + smoothstep(0.4, 0.8, c2.x) * 0.4;
      float patchy = smoothstep(0.4, 0.75, vn(w * vec2(30.0, 22.0) + 5.0) * 0.7 + vn(w * 90.0) * 0.3);
      float run = smoothstep(0.6, 0.9, vn(w * vec2(300.0, 25.0))) * 0.4; // drips running down
      laceA = saturate((band * 0.8 + 0.25) * (0.3 + web) * patchy + run * patchy) * lace * (1.0 - smoothstep(H - 0.035, H - 0.015, L0.y)) * smoothstep(0.0, 0.004, a);
      laceA = mix(lace * 0.06, laceA * 0.6, near);
      laceC = foamC * (amb + kc * 0.5);
    }
  }

  if (inFoam) {
    vec2 fp = (cap || n.y > 0.95) ? p.xz : skin;
    vec2 c1 = cells(fp * 420.0 + gSeed), c2 = cells(fp * 1100.0 + gSeed);
    float depth = saturate((p.y - yF) / max(yT - yF, 0.002));
    float bub = mix(0.5, smoothstep(0.75, 0.1, c1.x) * 0.6 + smoothstep(0.7, 0.1, c2.x) * 0.4, near);
    vec3 fc = foamC * (0.82 + 0.25 * bub);
    // the underside of the head is soaked with the drink
    if (n.y < 0.95) fc = mix(mix(fc, vDrink * 0.9 + 0.05, 0.6), fc, smoothstep(0.0, 0.6, depth + (bub - 0.5) * 0.4));
    float wrapL = saturate(dot(n, kl) * 0.5 + 0.5);
    col = fc * (amb * 0.9 + kc * (0.2 + 0.6 * wrapL) + max(E - amb, 0.0) * 0.3);
    if (n.y > 0.95) { float rr = length(p.xz) / r0; col *= (1.0 - 0.45 * smoothstep(0.6, 1.0, rr)) * (0.85 + 0.3 * vn(fp * 90.0 + gSeed));
      if (yT - yF < 0.014) col = mix(col, vDrink * around * 0.6, smoothstep(0.45, 0.7, vn(fp * 60.0 + gSeed)) * 0.7 * (1.0 - smoothstep(0.5, 0.9, rr))); }
    spec = n.y > 0.95 ? 0.0 : 1.0;
  } else if (inside) {
    bool fromTop = n.y > 0.95;
    vec3 t = refract(dir, n, 1.0 / 1.34);
    float ri = r0 * 0.95; vec3 o = p; if (!fromTop) o.xz *= 0.95;
    float tw = wall(o, t, ri), L = tw; int hit = 0;
    if (t.y > 1e-4) { float u = (yF - o.y) / t.y; if (u < L) { L = max(u, 0.0); hit = 1; } }
    if (t.y < -1e-4) { float u = (lo - o.y) / t.y; if (u < L) { L = max(u, 0.0); hit = 2; } }
    vec3 q = o + t * L; vec3 out_ = t; float lost = 0.0;
    if (hit == 0) {
      vec3 m = -normalize(vec3(q.x, 0.0, q.z) + 1e-6); vec3 e = refract(t, m, 1.34);
      if (dot(e, e) < 0.1) { out_ = reflect(t, m); lost = 0.6; L += ri; } else out_ = e;
    } else if (hit == 1) {
      vec3 e = refract(t, vec3(0.0, -1.0, 0.0), 1.34);
      if (hasFoam || dot(e, e) < 0.1) { out_ = reflect(t, vec3(0.0, 1.0, 0.0)); L += ri * 0.8; lost = 0.3; } else out_ = e;
    } else { out_ = normalize(vec3(t.x, t.y - 0.3, t.z)); lost = 0.25; }
    vec3 T = exp(-sig * L);
    vec3 b = beyond(q, out_, bottle ? 0.2 : 0.3, beer ? 0.6 : 0.3);
    if (hit == 1 && hasFoam) b = foamC * (amb + kc * 0.3) * 0.5;
    // the drink gathers light from the whole room behind it, and scatters a little of what falls on it
    float core = saturate(L / (ri * 2.0));
    // light focused through a cylinder gathers in a bright column down its middle
    float lens = fromTop ? 0.8 : smoothstep(0.25, 0.95, cv);
    // the column sits opposite the main light
    vec2 off = normalize(o.xz + 1e-5); float opp = dot(off, -normalize(kl.xz + 1e-4));
    float broad = dot(beyond(q, dir, 0.4, 6.0), vec3(0.3, 0.6, 0.1));
    vec3 src = mix(around, vec3(dot(around, vec3(0.3, 0.6, 0.1))), 0.5) * 0.8 + vec3(broad) * 0.6;
    vec3 gather = src * uGlow * (0.06 + 1.3 * lens * lens * lens * (0.7 + 0.45 * opp)) * (beer ? 1.15 : bottle ? 1.1 : 1.0);
    gather *= 0.6 + 0.7 * saturate((p.y - lo) / max(yF - lo, 0.01));
    float back = pow(saturate(dot(dir, kl)), 3.0);
    vec3 body = (b * (1.0 - lost) * 1.8 + gather + kc * back * 0.8) * T;
    body += vDrink * around * (beer ? 0.04 : 0.02) * (0.5 + core);
    // the dark band where the drink turns away at the edge
    if (!fromTop) body *= mix(0.3, 1.0, smoothstep(0.05, 0.55, cv));
    if (cloudy) body = vDrink * (E * 0.9 + around * 0.2);
    if (beer && near > 0.0 && !fromTop && vDrink.r > 0.1) { // streams of bubbles rising
      float acc = 0.0;
      for (int k = 0; k < 2; k++) {
        vec3 s = o + t * L * (0.25 + 0.4 * float(k));
        vec2 g = vec2((s.x + s.z * 0.7) * 220.0 + float(k) * 7.0 + gSeed, s.y * 220.0);
        float colm = floor(g.x), hc = h21(vec2(colm, gSeed));
        g.y += hc * 10.0 - uTime * (6.0 + hc * 6.0); g.y *= 0.6; vec2 id = floor(g), f = fract(g) - 0.5; float hb = h21(id + gSeed);
        f -= (vec2(fract(hb * 13.0), fract(hb * 71.0)) - 0.5) * 0.5;
        float on = step(0.8, hc) * step(0.5, hb);
        acc += on * (1.0 - smoothstep(0.04, 0.1 + 0.08 * fract(hb * 7.0), length(f * vec2(1.0, 1.66))));
      }
      body += (around + 0.03) * mix(vDrink, vec3(1.0), 0.4) * acc * 0.45 * near;
      // fine fizz under the head
      body = mix(body, foamC * around * 0.6, 0.5 * smoothstep(0.008, 0.0, yF - p.y) * near * smoothstep(0.3, 0.8, vn(skin * 700.0)));
    }
    if (fromTop) { // the surface of the drink, seen from above
      float Fs = fres(clamp(-dir.y, 0.0, 1.0), 0.02);
      body = mix(body, envAt(vWPos, inverseTransformDirection(gM * reflect(dir, n), viewMatrix), 0.05) * gEnvK, Fs);
      body += around * 0.15 * smoothstep(ri * 0.85, ri, length(p.xz)); // the meniscus
    }
    col = body;
  } else if (inFoot) {
    // a thick foot of solid glass
    if (n.y > 0.95) { // looking down into the bottom of an empty glass
      float rr = length(p.xz) / r0;
      col = beyond(p, dir, 0.05, 0.5) * vec3(0.9, 0.95, 0.93) * (1.0 - 0.5 * smoothstep(0.7, 1.0, rr)) + around * (0.04 + 0.12 * smoothstep(0.75, 0.95, rr));
      if (lace > 0.0) col = mix(col, vec3(0.5, 0.25, 0.05) * around, 0.35 * (1.0 - smoothstep(0.5, 0.9, rr)));
    } else {
    vec3 t = refract(dir, n, 1.0 / 1.5); float L = wall(p, t, r0);
    vec3 q = p + t * min(L, 0.12);
    vec3 m = -normalize(vec3(q.x, 0.0, q.z) + 1e-6); vec3 e = refract(t, m, 1.5);
    float k = 1.0; if (dot(e, e) < 0.1) { e = reflect(t, m); k = 0.5; }
    col = beyond(q, e, 0.3, 1.0) * vec3(0.85, 0.92, 0.88) * k + around * 0.1;
    if (full && !cloudy) col = mix(col, col * (vDrink * 0.8 + 0.2) + vDrink * around * 0.25, 0.6 * smoothstep(0.0, lo, p.y));
    float band = smoothstep(0.0, 0.002, abs(p.y - (base < 0.0 ? hi : lo)));
    col *= 0.55 + 0.45 * band;
    }
  }
  col = mix(col, laceC, laceA);
  // the lip of the glass catches a line of light
  if (!bottle) {
    float lip = base < 0.0 ? L0.y : H - L0.y;
    float edgeL = cap ? smoothstep(rE - 0.003, rE - 0.001, length(L0.xz)) * step(H - 0.001, L0.y) : 1.0 - smoothstep(0.0005, 0.003, lip);
    col = mix(col, col * 0.6 + around * 0.25 + envAt(vWPos, vec3(0.0, 1.0, 0.0), 0.3) * gEnvK * 0.3, edgeL * 0.6);
  }
  // reflections: the lamps drawn out tall, as in any cylinder of glass
  vec3 glint = vec3(0.0);
  if (!cap) {
    vec3 rv = reflect(normalize(gVP), normal), rw = inverseTransformDirection(rv, viewMatrix);
    for (int i = 0; i < ${LAMPS}; i++) { if (uLampP[i].w <= 0.0) continue; vec3 q = uLampP[i].xyz - vWPos; float r = length(q); q /= r;
      float hz = abs(dot(normalize(rw.xz + 1e-5), normalize(q.xz + 1e-5))); float side = step(0.0, dot(rw.xz, q.xz));
      float s = smoothstep(0.9965, 0.9995, hz) * side * (1.0 - smoothstep(0.25, 0.7, abs(rw.y - q.y)));
      glint += uLampC[i] / pow(max(r, 0.6), 1.6) * s * 2.0; }
    if (uKeyP.w > 0.0) { float k = 1.0 - smoothstep(uKeyP.w * 0.6, uKeyP.w * 1.6, length(vWPos - uKeyP.xyz));
      float hz = dot(normalize(rw.xz + 1e-5), normalize(uKeyD.xz + 1e-5));
      glint += uKeyC * k * smoothstep(0.985, 0.998, hz) * (1.0 - smoothstep(0.3, 0.9, abs(rw.y - uKeyD.y))) * 2.5; }
    // a soft window of light beside the lens, so that glass reads as glass in any room
    vec3 sw = normalize(vec3(-0.75, 0.25, 0.6));
    float st = smoothstep(0.985, 0.997, dot(normalize(rv.xz + 1e-5), normalize(sw.xz))) * (1.0 - smoothstep(0.2, 0.8, abs(rv.y - sw.y)));
    glint += around * st * (bottle ? 0.35 : 0.6) * smoothstep(0.0, 0.03, L0.y);
  }
  vec3 sp = cap && !bottle ? vec3(0.0) : min(totalSpecular, vec3(8.0)) * 1.2 + glint * (0.4 + 0.6 * near);
  outgoingLight = col * (cap && !bottle ? 1.0 : 1.0 - F) + sp * spec * (1.0 - laceA * 0.7);
}`;

let mat = null, matLevel = -1;
export function glassMaterial() {
  if (mat && matLevel === matQuality.level) return mat;
  matLevel = matQuality.level;
  const m = mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.06, metalness: 0, vertexColors: true });
  patch(m, { key: 'glassware', vol: true,
    uniforms: { ...glassU, uLampP: airU.uLampP, uLampC: airU.uLampC, uKeyP: airU.uKeyP, uKeyC: airU.uKeyC, uKeyD: airU.uKeyD, uGlow: U(R.drinkGlow) },
    vhead: `attribute vec4 aVes, aLvl, aKnd; ${VARY}`,
    vert: `vVes = aVes; vLvl = aLvl; vKnd = aKnd; vDrink = color.rgb; float fl = aKnd.x > 3.5 ? -1.0 : 1.0;
      vAx = normalize(mat3(modelViewMatrix) * vec3(1.0, 0.0, 0.0)); vAy = normalize(mat3(modelViewMatrix) * vec3(0.0, fl, 0.0));` });
  extend(m, s => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '')
      .replace('#include <shadowmap_pars_fragment>', `${PARS}\n#include <shadowmap_pars_fragment>`)
      .replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', `vec3 outgoingLight = vec3(0.0);\n${MAIN}`)
      .replace('#include <fog_fragment>', '');
  });
  m.userData.glass = true;
  return m;
}

export function glassGeometry(a) {
  const g = new THREE.BufferGeometry(), A = (k, v, n) => g.setAttribute(k, new THREE.BufferAttribute(v, n));
  A('position', a.pos, 3); A('normal', a.nor, 3); A('color', a.col, 3); A('bake', a.bake, 4); A('aVes', a.ves, 4); A('aLvl', a.lvl, 4); A('aKnd', a.knd, 4);
  g.setIndex(new THREE.BufferAttribute(a.idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

export function glassMesh(g) {
  const me = new THREE.Mesh(g, glassMaterial());
  me.renderOrder = 20; me.castShadow = false; me.receiveShadow = true; me.userData.m = 'glassware';
  me.onBeforeRender = (r, s, cam) => { grab(r); glassU.uProj.value.copy(cam.projectionMatrix); };
  return me;
}

// Swaps the modelled glasses in `groups` for real ones. Returns the groups left and the meshes to add.
export function glaze(groups) {
  if (!glassOn()) return { groups, meshes: [] };
  const { groups: rest, vessels } = liftVessels(groups);
  if (!vessels.length) return { groups, meshes: [] };
  const hi = matQuality.level >= 3, seg = hi ? 24 : 14;
  // in cells, so that those out of view are skipped
  const cellsOf = new Map();
  for (const v of vessels) { const k = `${Math.floor(v.x / 4)},${Math.floor(v.z / 4)}`; if (!cellsOf.has(k)) cellsOf.set(k, []); cellsOf.get(k).push(v); }
  return { groups: rest, vessels, meshes: [...cellsOf.values()].map(l => glassMesh(glassGeometry(buildVessels(l, seg, hi)))) };
}

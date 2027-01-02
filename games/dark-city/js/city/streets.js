// Ground, carriageways, kerbs and pavements.
import * as THREE from '../vendor/three.js';
import { rng } from '../core/util.js';
import { hostMaterial } from './host.js';
import { S, MAXSURF } from './textures.js';
import { LIGHTMAP_GLSL } from './lightmap.js';
import { stretches, roadPoint } from './streetplan.js';
import { TUNE } from './tuning.js';

const G_PLAIN = 0, G_ROAD = 1, G_CROSS = 2, G_WALK = 3, G_KERB = 4, G_PLAZA = 5;

class Geo {
  constructor() { this.p = []; this.n = []; this.g = []; this.h = []; this.i = []; }
  // quad given counter-clockwise from the visible side; each corner [x,y,z, a,b,c,type, d,e,f,g]
  quad(c, n) {
    const o = this.p.length / 3;
    for (const v of c) { this.p.push(v[0], v[1], v[2]); this.n.push(...n); this.g.push(v[3], v[4], v[5], v[6]); this.h.push(v[7] || 0, v[8] || 0, v[9] || 0, v[10] || 0); }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  flat(x0, z0, x1, z1, y, f) { this.quad([[x0, z1], [x1, z1], [x1, z0], [x0, z0]].map(([x, z]) => [x, y, z, ...f(x, z)]), [0, 1, 0]); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aG', new THREE.Float32BufferAttribute(this.g, 4)); g.setAttribute('aH', new THREE.Float32BufferAttribute(this.h, 4));
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

export const MAXGLINTS = 24;

function streetHooks(level, textured, uniforms) {
  const pom = !textured ? 0 : level >= 3 ? 12 : level >= 2 ? 6 : 0, glints = [0, 8, 12, 20, 24][level] ?? 12;
  return {
    uniforms, defines: `#define CY_HASNORMAL\n#define CY_Q ${level}\n#define CY_POM ${pom}\n#define CY_GLINTS ${Math.max(glints, 1)}\n${textured ? '#define CY_TEX' : ''}`,
    vhead: 'attribute vec4 aG; attribute vec4 aH; varying vec4 vG; varying vec4 vH; varying vec3 vW; varying vec3 vNw;',
    vafter: 'vG = aG; vH = aH; vW = transformed; vNw = normal;',
    fhead: /* glsl */`
varying vec4 vG; varying vec4 vH; varying vec3 vW; varying vec3 vNw;
uniform highp sampler2DArray tAlb, tNor; uniform sampler2D tNoise;
uniform vec4 uSurf[${MAXSURF}]; uniform vec4 uSurfM[${MAXSURF}];
uniform vec4 uCyT, uCyL, uCyW; uniform vec3 uStreetC, uSkyC, uSkyH;
uniform vec4 uGl[${MAXGLINTS}]; uniform vec4 uGlC[${MAXGLINTS}]; uniform vec4 uSt; // glints, rain, map gain, base surface
uniform mat3 uStM;
${LIGHTMAP_GLSL}
float sH1(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 sN3(vec2 p){
#ifdef CY_TEX
  return texture(tNoise, p).rgb;
#else
  return vec3(0.5);
#endif
}
float sAA(float d, float w){ return 1.0 - smoothstep(-w, w, d); }
vec3 gAlb; float gRgh; float gMet; float gOcc; float gPool; float gFilm; vec3 gNrm; vec3 gAdd; float gUp;

void sTex(int s, vec2 uv, vec2 gx, vec2 gy, vec3 vt, float fade, inout vec3 alb, out vec2 nm, out float h, out float r){
  vec4 A = uSurf[s], M = uSurfM[s]; nm = vec2(0.0); h = 0.5; r = A.y;
#ifdef CY_TEX
  vec2 t = uv * A.x, dx = gx * A.x, dy = gy * A.x;
#if CY_POM > 0
  float D = A.z * A.x * fade;
  if (D > 0.0003) {
    vec2 dir = -vt.xy / max(vt.z, 0.2) * D; float st = 1.0 / float(CY_POM), l = 0.0;
    float hh = 1.0 - textureGrad(tNor, vec3(t, M.x), dx, dy).b, ph = hh;
    for (int i = 0; i < CY_POM; i++) { if (l >= hh) break; ph = hh; t += dir * st; l += st; hh = 1.0 - textureGrad(tNor, vec3(t, M.x), dx, dy).b; }
    float a1 = hh - l, a0 = ph - l + st; if (l > 0.0) t -= dir * st * clamp(a1 / (a1 - a0 + 1e-5), 0.0, 1.0);
  }
#endif
  alb *= textureGrad(tAlb, vec3(t, M.x), dx, dy).rgb * 4.0;
  vec3 n = textureGrad(tNor, vec3(t, M.x), dx, dy).rgb; nm = n.xy * 2.0 - 1.0; h = n.b;
#endif
}`,
    surface: /* glsl */`{
  vec3 Pv = -vViewPosition; float dist = length(Pv); vec3 V = -Pv / dist;
  vec3 Vw = inverseTransformDirection(V, viewMatrix);
  int type = int(vG.w + 0.5);
  vec3 Ng = normalize(vNw); gUp = step(0.7, Ng.y);
  vec2 uv = gUp > 0.5 ? vec2(vW.x, -vW.z) : vec2(vW.x + vW.z, vW.y);
  vec2 gx = dFdx(uv), gy = dFdy(uv); float aa = max(length(gx), length(gy));
  float near_ = 1.0 - smoothstep(0.03, 0.2, aa);
  vec3 n1 = sN3(vW.xz * 0.013), n2 = sN3(vW.xz * 0.071 + 0.3), n3 = sN3(vW.xz * 0.43 + 0.7);
  int surf = ${S.asphalt}; vec3 alb = vec3(0.05, 0.049, 0.048); float poolK = 1.0, paint = 0.0; vec3 paintC = vec3(0.42, 0.40, 0.34);
  float gutter = 0.0, extraAO = 1.0; vec2 bump = vec2(0.0); gMet = 0.0; float rOver = -1.0;
  // vG: across, along, half width | vH: dist to start, dist to end, style, seed
  if (type == ${G_PLAIN}) { if (uSt.w > 0.5) { surf = ${S.cobble}; alb = vec3(0.085, 0.08, 0.074); } }
  if (type == ${G_ROAD}) {
    float a = vG.x, l = vG.y, hw = vG.z, style = vH.z; float e = hw - abs(a);
    bool alongX = mod(style, 2.0) > 0.5; float kindR = floor(style / 2.0);
    if (kindR == 1.0 || kindR == 2.0) { surf = ${S.cobble}; alb = vec3(0.09, 0.085, 0.078); if (alongX) { uv = uv.yx; gx = gx.yx; gy = gy.yx; } }
    gutter = 1.0 - smoothstep(0.0, 0.9, e);
    float ends = min(vH.x, vH.y);
    if (kindR == 0.0 || kindR == 3.0) {
      // worn centre line and crossings
      if (hw > 3.2) paint = sAA(abs(abs(a) - 0.12) - 0.05, aa) * step(4.5, ends) * (kindR == 3.0 ? 1.0 : step(0.45, fract(l / 9.0)));
      if (kindR == 0.0) paintC = vec3(0.30, 0.25, 0.14);
      if (ends < 4.5) { paint = max(sAA(abs(ends - 1.0) - 0.09, aa), sAA(abs(ends - 3.8) - 0.09, aa)) * step(0.5, e); paintC = vec3(0.26, 0.25, 0.22); }
      // tyre polish and oil down each lane
      float lane = abs(abs(a) - hw * 0.5);
      alb *= 1.0 - 0.25 * (1.0 - smoothstep(0.2, 0.7, lane)) * (0.5 + n2.r);
      poolK += 0.25 * (1.0 - smoothstep(0.1, 0.4, abs(lane - 0.8)));
      // patches
      vec2 pc = vec2(a / 2.5, l / 7.0); float pr = sH1(floor(pc) + vH.w);
      if (pr > 0.86) { vec2 pf = abs(fract(pc) - 0.5); float pm = step(max(pf.x, pf.y), 0.36); alb *= 1.0 - 0.3 * pm; poolK -= pm * 0.3; }
    }
    if (kindR == 2.0 || kindR == 3.0) { // tram rails
      float tr = abs(abs(abs(a) - min(1.9, hw * 0.5)) - 0.72);
      float rail = sAA(tr - 0.035, aa), groove = sAA(abs(tr - 0.06) - 0.025, aa) * near_;
      alb = mix(alb * (1.0 - 0.7 * groove), vec3(0.32, 0.31, 0.3), rail); gMet = rail; rOver = mix(0.8, 0.3, rail); if (rail < 0.01) rOver = -1.0;
      if (kindR == 3.0 && abs(a) < min(1.9, hw * 0.5) + 1.2) { surf = ${S.cobble}; alb = mix(vec3(0.08, 0.075, 0.07), alb, rail); paint = 0.0; }
    }
    // manholes
    float mc = floor(l / 23.0); float mh = sH1(vec2(mc, vH.w));
    vec2 mp = vec2(a - (mh - 0.5) * hw, (fract(l / 23.0) - 0.5) * 23.0);
    float mr = length(mp);
    if (mh > 0.3 && mr < 0.45 && ends > 5.0) { float cv = sAA(mr - 0.4, aa); float ring = 0.5 + 0.5 * sin(mr * 70.0); alb = mix(alb, vec3(0.05, 0.045, 0.04) * (0.7 + 0.6 * ring * near_), cv); gMet = max(gMet, cv * 0.7); if (cv > 0.5) { rOver = 0.45; bump = mp * ring * 0.8 * near_; paint = 0.0; } }
    // gutter setts and drains
    if (e < 0.45) { surf = ${S.granite}; alb = vec3(0.07, 0.068, 0.065); float j = sAA(abs(fract(l / 0.9) - 0.5) - 0.01, aa); alb *= 1.0 - 0.5 * j * near_;
      float dl = (fract(l / 31.0 + vH.w) - 0.5) * 31.0; if (abs(dl) < 0.45 && e > 0.05) { float bars = step(0.5, fract(dl / 0.07)); alb = vec3(0.012 + 0.04 * bars); gMet = 0.5 * bars; rOver = 0.6; } }
    extraAO = 0.6 + 0.4 * smoothstep(0.0, 0.5, e);
    poolK += gutter * 0.8;
  } else if (type == ${G_CROSS}) {
    if (vH.z > 0.5) { surf = ${S.cobble}; alb = vec3(0.09, 0.085, 0.078); }
    float mr = length(vG.xy); if (vH.w > 0.4 && mr < 0.5) { alb = vec3(0.045, 0.04, 0.036) * (0.7 + 0.5 * step(0.5, fract(mr * 12.0))); gMet = 0.7; rOver = 0.45; }
  } else if (type == ${G_WALK} || type == ${G_PLAZA}) {
    surf = ${S.paving}; alb = vec3(0.12, 0.115, 0.106); poolK = 0.6;
    vec2 q = vG.xy; float e = min(vH.x - abs(q.x), vH.y - abs(q.y));
    if (type == ${G_PLAZA}) { surf = ${S.cobble}; alb = vec3(0.1, 0.095, 0.088); poolK = 0.9; }
    else {
      // flags laid square to the block
      vec2 fl = q / 1.5; vec2 ff = abs(fract(fl) - 0.5) * 1.5; float jd = 0.75 - max(ff.x, ff.y);
      float id = sH1(floor(fl) + vH.w);
      alb *= 0.82 + 0.3 * id; poolK += (id - 0.5) * 0.5;
      float joint = sAA(jd - 0.008, aa) * near_; alb *= 1.0 - 0.6 * joint; extraAO = 1.0 - 0.5 * joint;
      bump = (sH1(floor(fl) + 3.1) - 0.5) * vec2(0.05, -0.04);
      if (e < 0.3) { surf = ${S.granite}; alb = vec3(0.13, 0.126, 0.12); float along = (vH.x - abs(q.x)) < (vH.y - abs(q.y)) ? q.y : q.x; alb *= (0.85 + 0.3 * sH1(vec2(floor(along / 1.2), 1.0))) * (1.0 - 0.6 * sAA(abs(fract(along / 1.2) - 0.5) * 1.2 - 0.006, aa)); poolK = 0.2; }
    }
  } else if (type == ${G_KERB}) { surf = ${S.granite}; alb = vec3(0.13, 0.126, 0.12); poolK = 0.0; extraAO = 0.55 + 0.45 * vG.y; }

  vec3 vt = gUp > 0.5 ? vec3(Vw.x, -Vw.z, Vw.y) : vec3(0.0, 0.0, 1.0);
  vec2 nm; float h, r;
  float texK = gMet;
  vec3 base = alb;
  sTex(surf, uv, gx, gy, vt, (1.0 - smoothstep(8.0, 22.0, dist)) * gUp, alb, nm, h, r);
  alb = mix(alb, base, texK); nm *= 1.0 - texK;
  if (rOver >= 0.0) r = rOver;
  alb *= 0.7 + 0.6 * n1.r; alb *= 0.85 + 0.3 * n2.r;
  // grime drifted into gutters
  alb = mix(alb, vec3(0.03, 0.027, 0.022), gutter * 0.5 * n3.r + gutter * 0.2);
  if (paint > 0.0) { float worn = smoothstep(0.3, 0.6, n3.b * 0.6 + n2.r * 0.5 + h * 0.2); paint *= mix(0.6, worn, near_); alb = mix(alb, paintC, paint * 0.85); r = mix(r, 0.6, paint); }

  // standing water
  float wet = uCyT.z * gUp;
  float lvl = n2.r * 0.55 + n1.g * 0.25 + n2.g * 0.2 + (0.5 - h) * 0.12 + (n3.r - 0.5) * 0.08;
  float thr = mix(0.80, 0.56, clamp(wet * poolK, 0.0, 1.3));
  gPool = poolK > 0.0 ? smoothstep(thr, thr + 0.035, lvl) * smoothstep(0.05, 0.4, wet) : 0.0;
  float damp_ = smoothstep(thr - 0.12, thr, lvl);
  gFilm = clamp(max(gPool, wet * (0.7 + 0.3 * damp_)), 0.0, 1.0);
  if (gUp < 0.5) gFilm = uCyT.z * 0.5;
  alb *= 1.0 - 0.45 * gFilm * (1.0 - gMet);
  r = mix(r, min(r, 0.26 + 0.2 * n3.r + (type == ${G_WALK} ? 0.1 : 0.0)), gFilm * 0.85);
  r = mix(r, 0.05, gPool);
  nm = nm * (1.0 - max(gPool, gFilm * 0.4)) + bump * (1.0 - gPool * 0.7);
#if CY_Q >= 2
  if (uSt.y > 0.0 && gPool > 0.05 && dist < 30.0) {
    for (int i = 0; i < 2; i++) { vec2 p = vW.xz * (2.6 + float(i) * 1.3) + float(i) * 7.3; vec2 id = floor(p), f = fract(p) - 0.5; float hs = sH1(id); float t = fract(uCyT.x * 1.2 + hs);
      vec2 o = f - (vec2(hs, fract(hs * 7.1)) - 0.5) * 0.4; float rr = length(o); float ring = sin((rr - t * 0.4) * 70.0) * (1.0 - smoothstep(0.0, 0.07, abs(rr - t * 0.4))) * (1.0 - t);
      nm += o / max(rr, 1e-3) * ring * 0.25 * uSt.y * gPool; }
  }
#endif
  vec4 cm = cyMap(vW.xz);
  gOcc = extraAO * mix(0.45, 1.0, cm.a) * (0.8 + 0.2 * h + 0.2 * gPool);
  gOcc = min(gOcc, 1.0);
  gAdd = cm.rgb * uSt.z * uCyT.w + uSkyC * uCyL.z * 0.5;
  vec3 Nw = gUp > 0.5 ? normalize(vec3(nm.x, 1.0, -nm.y)) : Ng;
  if (gUp > 0.5 && Ng.y < 0.999) Nw = normalize(Ng + vec3(nm.x, 0.0, -nm.y));
  gNrm = Nw; gAlb = alb; gRgh = r;
  diffuseColor.rgb = alb;
#ifdef CY_PBR
  roughnessFactor = r; metalnessFactor = gMet;
#endif
  normal = normalize((viewMatrix * vec4(mat3(uStM) * Nw, 0.0)).xyz);
#ifdef CY_GFX
  gAO = gOcc; gCav = gOcc;
#endif
}`,
    light: /* glsl */`{
#if !defined(CY_GFX) || !defined(CY_PBR)
  reflectedLight.indirectDiffuse *= gOcc; reflectedLight.indirectSpecular *= gOcc;
#endif
  reflectedLight.directDiffuse *= mix(1.0, gOcc, 0.5);
  reflectedLight.indirectDiffuse += gAdd * gAlb * gOcc;
#if CY_Q > 0
  if (gFilm > 0.02 && gUp > 0.5) {
    // lamps drawn out into long streaks on the wet road
    vec3 Vw = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
    float F = 0.02 + 0.98 * pow(1.0 - clamp(dot(gNrm, Vw), 0.0, 1.0), 5.0);
    vec3 Rf = reflect(-Vw, normalize(mix(vec3(0.0, 1.0, 0.0), gNrm, 0.6)));
    vec2 rh = normalize(Rf.xz + 1e-5);
    float gloss = mix(0.55, 1.0, gPool) * gFilm;
    float have = 0.0;
#ifdef CY_GREF
    have = uReflK.x * step(abs(dot(uReflP.xyz, gP) + uReflP.w), uReflK.y);
#endif
    vec3 acc = vec3(0.0);
    float wid = mix(0.0022, 0.0006, gPool), len = mix(0.30, 0.10, gPool);
    for (int i = 0; i < CY_GLINTS; i++) {
      if (float(i) >= uSt.x) break;
      vec3 L = uGl[i].xyz - vW; float d = length(L); L /= d;
      float hz = 1.0 - dot(rh, normalize(L.xz + 1e-5));
      float w2 = wid * (1.0 + uGl[i].w);
      if (hz > w2 * 8.0) continue;
      float dv = L.y - Rf.y;
      float s = exp(-hz / w2) * exp(-abs(dv) / (len * (dv > 0.0 ? 1.0 : 0.45)));
      acc += uGlC[i].rgb * s / (1.0 + d * d * 0.004);
    }
    reflectedLight.directSpecular += acc * (F + 0.04) * gloss * mix(1.0, 0.35, have) * uCyT.w;
#ifndef CY_GFX
    vec3 env = mix(uSkyH, uSkyC * 0.25, smoothstep(0.0, 0.5, Rf.y));
    reflectedLight.indirectSpecular += env * F * gloss * gOcc;
#endif
    reflectedLight.indirectSpecular += gAdd * 0.05 * gloss * (1.0 - have * 0.7);
  }
#endif
}`,
  };
}

export class Streets {
  constructor(R, root, T, U, map, plan, o = {}) {
    Object.assign(this, { R, root, plan, o });
    const level = R.q?.level ?? 2, y = this.y = o.ground ?? 0, r = rng(o.seed ?? 17);
    this.U = { uGl: { value: Array.from({ length: MAXGLINTS }, () => new THREE.Vector4()) }, uGlC: { value: Array.from({ length: MAXGLINTS }, () => new THREE.Vector4()) }, uSt: { value: new THREE.Vector4(0, 0, 1, o.surface === 'cobble' ? 1 : 0) }, uStM: { value: new THREE.Matrix3() } };
    const hooks = streetHooks(level, T.textured, { ...T.uniforms, ...U, ...map.uniforms, ...this.U });
    this.mat = hostMaterial(R, `street${level}${T.textured ? 't' : ''}`, hooks, { lambert: level === 0, reflect: true, units: 4 });
    this.group = new THREE.Group(); this.group.name = 'city:streets'; root.add(this.group);
    const [x0, z0, x1, z1] = plan.bounds, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;

    // open ground
    const G = new Geo(), ext = o.extent ?? 2400;
    const gb = o.groundBounds || [cx - ext / 2, cz - ext / 2, cx + ext / 2, cz + ext / 2];
    // split so that no single triangle is enormous near the middle
    const cuts = (a, b, lo, hi) => [a, ...[lo, (lo + hi) / 2, hi].filter(v => v > a && v < b), b];
    const xs = cuts(gb[0], gb[2], x0, x1), zs = cuts(gb[1], gb[3], z0, z1);
    const sunk = plan.roads.length || plan.plazas ? 0.02 : 0;
    if (o.drawGround !== false) for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) G.flat(xs[i], zs[j], xs[i + 1], zs[j + 1], y - sunk, () => [0, 0, 0, G_PLAIN]);

    // carriageways
    const kinds = {}, cob = o.cobbles ?? 0.25;
    const styleOf = rd => {
      if (rd.surface) return { asphalt: 0, cobble: 1, tram: 2, rails: 3 }[rd.surface] ?? 0;
      const key = rd.axis + rd.at; if (kinds[key] !== undefined) return kinds[key];
      const k = r(), wide = rd.width > 7;
      return (kinds[key] = k < cob ? 1 : wide && k < cob + 0.14 ? 3 : wide && k > 0.92 ? 2 : 0);
    };
    for (const rd of plan.roads) {
      const kind = styleOf(rd), hw = rd.width / 2, seed = Math.floor(r() * 100), ax = rd.axis === 'x' ? 1 : 0; rd.kind = kind;
      for (const s of stretches(rd)) {
        const [ax0, az0] = roadPoint(rd, s.from, -hw), [ax1, az1] = roadPoint(rd, s.to, hw);
        G.flat(Math.min(ax0, ax1), Math.min(az0, az1), Math.max(ax0, ax1), Math.max(az0, az1), y, (x, z) => {
          const al = ax ? x : z, ac = (ax ? z : x) - rd.at;
          return [ac, al, hw, G_ROAD, s.x0 ? al - s.from : 1e3 + (al - s.from), s.x1 ? s.to - al : 1e3 + (s.to - al), kind * 2 + ax, seed];
        });
      }
      if (rd.axis === 'x') for (const c of rd.cross) {
        const o2 = c.road, k2 = styleOf(o2), cob = (kind === 1 || kind === 2) && (k2 === 1 || k2 === 2) ? 1 : 0, sd = r();
        G.flat(c.at - c.half, rd.at - hw, c.at + c.half, rd.at + hw, y, (x, z) => [x - c.at, z - rd.at, hw, G_CROSS, 0, 0, cob, sd]);
      }
    }
    for (const p of plan.plazas || []) { const mx = (p[0] + p[2]) / 2, mz = (p[1] + p[3]) / 2; G.flat(p[0], p[1], p[2], p[3], y, (x, z) => [x - mx, z - mz, 0, G_PLAZA, (p[2] - p[0]) / 2, (p[3] - p[1]) / 2, 0, 1]); }
    this.ground = new THREE.Mesh(G.build(), this.mat);

    // pavements with a chamfered kerb
    const W = new Geo(), kh = plan.kerb, ch = Math.min(0.025, kh * 0.4);
    for (const b of plan.blocks) {
      const mx = (b[0] + b[2]) / 2, mz = (b[1] + b[3]) / 2, hx = (b[2] - b[0]) / 2, hz = (b[3] - b[1]) / 2, sd = Math.floor(r() * 100), top = y + kh;
      W.flat(b[0] + ch, b[1] + ch, b[2] - ch, b[3] - ch, top, (x, z) => [x - mx, z - mz, 0, G_WALK, hx, hz, 0, sd]);
      if (kh <= 0.005) continue;
      const C = [[b[0], b[3]], [b[2], b[3]], [b[2], b[1]], [b[0], b[1]]], N = [[0, 1], [1, 0], [0, -1], [-1, 0]];
      for (let i = 0; i < 4; i++) {
        const A = C[i], B = C[(i + 1) % 4], n = N[i], ins = p => [p[0] - Math.sign(p[0] - mx) * ch, p[1] - Math.sign(p[1] - mz) * ch];
        const a2 = ins(A), b2 = ins(B), kv = (p, yy, t) => [p[0], yy, p[1], 0, t, 0, G_KERB];
        W.quad([kv(A, y - 0.05, 0), kv(B, y - 0.05, 0), kv(B, top - ch, 1), kv(A, top - ch, 1)], [n[0], 0, n[1]]);
        W.quad([kv(A, top - ch, 1), kv(B, top - ch, 1), kv(b2, top, 1), kv(a2, top, 1)], [n[0] * 0.7071, 0.7071, n[1] * 0.7071]);
      }
    }
    this.walks = W.i.length ? new THREE.Mesh(W.build(), this.mat) : null;
    for (const m of [this.ground, this.walks]) if (m) { m.receiveShadow = (R.q?.shadows || 0) > 0; m.castShadow = false; m.matrixAutoUpdate = false; m.name = 'city:ground'; m.userData.city = true; this.group.add(m); }
    if (!G.i.length) this.ground.visible = false;
  }
  heightAt(x, z) { for (const b of this.plan.blocks) if (x > b[0] && x < b[2] && z > b[1] && z < b[3]) return this.y + this.plan.kerb; return this.y; }
  // lights: [{x,y,z,c:[r,g,b],k,size}] nearest first
  setGlints(list) {
    const n = TUNE.on.reflections ? Math.min(list.length, MAXGLINTS) : 0;
    for (let i = 0; i < n; i++) { const l = list[i]; this.U.uGl.value[i].set(l.x, l.y, l.z, l.size || 0); this.U.uGlC.value[i].set(l.rgb[0] * l.g, l.rgb[1] * l.g, l.rgb[2] * l.g, 1); }
    this.U.uSt.value.x = n;
  }
  update(rain, gain) { this.U.uSt.value.y = rain; this.U.uSt.value.z = gain; this.U.uStM.value.getNormalMatrix(this.group.matrixWorld); }
  dispose() { this.group.removeFromParent(); this.ground.geometry.dispose(); this.walks?.geometry.dispose(); this.mat.dispose(); }
}

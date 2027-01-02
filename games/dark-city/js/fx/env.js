// What the effects need to know about the renderer around them: the light in the
// scene, its fog, and a copy of the picture already drawn.
import * as THREE from '../vendor/three.js';
import { clamp, damp } from './util.js';

// Rough ambient radiance and daylight for each look, used when the scene's own lights say little.
// [r, g, b, daylight 0..1]
const LOOK_LIGHT = {
  night: [0.07, 0.085, 0.1, 0], rain: [0.08, 0.09, 0.1, 0], midnight: [0.06, 0.08, 0.11, 0], alley: [0.06, 0.07, 0.07, 0],
  interior: [0.14, 0.12, 0.09, 0], dim: [0.07, 0.07, 0.065, 0], warm: [0.2, 0.14, 0.08, 0], club: [0.12, 0.08, 0.06, 0],
  office: [0.14, 0.13, 0.1, 0], bath: [0.12, 0.16, 0.14, 0], lab: [0.08, 0.12, 0.13, 0], underworld: [0.04, 0.1, 0.13, 0],
  subway: [0.1, 0.1, 0.08, 0], aquarium: [0.06, 0.12, 0.14, 0], memory: [0.6, 0.52, 0.42, 1], flashback: [0.3, 0.28, 0.25, 0.4],
  dawn: [0.5, 0.42, 0.38, 0.8], day: [0.55, 0.62, 0.72, 1], space: [0.05, 0.06, 0.09, 0], void: [0.04, 0.04, 0.05, 0],
  rooftop: [0.07, 0.085, 0.11, 0], dream: [0.2, 0.2, 0.24, 0.3],
};

export const MAX_LIGHTS = 8;
const U = value => ({ value });
const lum = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;

function findShared(shared, names) {
  if (!shared) return null;
  for (const n of names) { const u = shared[n]; if (u && typeof u === 'object' && 'value' in u) return u; }
  return null;
}
const rgbOf = v => (v?.isColor ? [v.r, v.g, v.b] : v?.isVector3 || v?.isVector4 ? [v.x, v.y, v.z] : typeof v === 'number' ? [v, v, v] : null);

// ---------------------------------------------------------------- fog
const STD_FOG = new Set(['fogColor', 'fogDensity', 'fogNear', 'fogFar']);
function fogLink(R) {
  const C = THREE.ShaderChunk;
  const src = [C.fog_pars_vertex, C.fog_vertex, C.fog_pars_fragment, C.fog_fragment].join('\n');
  const extra = [];
  for (const m of src.matchAll(/uniform\s+(?:(?:highp|mediump|lowp)\s+)?\w+\s+([^;]+);/g))
    for (const n of m[1].split(',')) { const k = n.trim().replace(/\[.*$/, ''); if (!STD_FOG.has(k)) extra.push(k); }
  if (!extra.length) return { ok: true, u: {} };
  const pool = {};
  for (const lib of ['basic', 'standard', 'physical']) for (const k of extra) if (THREE.ShaderLib[lib]?.uniforms[k]) pool[k] = THREE.ShaderLib[lib].uniforms[k];
  for (const k of extra) if (R.shared?.[k] && 'value' in R.shared[k]) pool[k] = R.shared[k];
  if (extra.some(k => !pool[k])) {
    // ask the renderer what it would bind for one of its own materials
    try {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
      R.scene.add(mesh); R.adopt?.(mesh); mesh.removeFromParent();
      const m = mesh.material, lib = m.isMeshStandardMaterial ? THREE.ShaderLib.physical : THREE.ShaderLib.basic;
      const sh = { uniforms: THREE.UniformsUtils.clone(lib.uniforms), vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, defines: {} };
      m.onBeforeCompile?.(sh, R.renderer);
      for (const k of extra) if (sh.uniforms[k]) pool[k] = sh.uniforms[k];
      mesh.geometry.dispose();
    } catch { /* fall through to our own fog */ }
  }
  return { ok: extra.every(k => pool[k]), u: pool };
}

// ---------------------------------------------------------------- shaders
export const GLSL_COMMON = /* glsl */`
uniform float fxTime, fxGlow, fxAspect;
uniform vec3 fxAmb, fxSunCol, fxSunDir;
uniform vec4 fxFog;      // rgb, density (own fog)
uniform vec2 fxFogRange;
uniform vec4 fxLP[${MAX_LIGHTS}];
uniform vec3 fxLC[${MAX_LIGHTS}];
uniform sampler2D fxNoise;
`;
export const GLSL_LIGHT = /* glsl */`
uniform vec4 fxLD[${MAX_LIGHTS}];
#ifdef FX_CLUSTERED
/*CLUSTER*/
#endif
#ifdef FX_VOLUME
uniform highp sampler3D tVol; uniform vec3 uVolLo, uVolK; uniform vec4 uVolP, uWear;
#endif
// Light bounced about the room, where the renderer has baked it.
vec3 fxBounce(vec3 p) {
  #ifdef FX_VOLUME
  if (uWear.w > 0.0) { vec3 q = (p - uVolLo) * uVolK; if (all(greaterThan(q, vec3(0.0))) && all(lessThan(q, vec3(1.0)))) { vec3 v = texture(tVol, q).rgb; return v * v * uVolP.x * 0.318; } }
  #endif
  return vec3(0.0);
}
vec3 fxLocal(vec3 p, out vec3 dir) {
  vec3 acc = vec3(0.0); dir = vec3(0.0);
  #ifdef FX_CLUSTERED
  if (uFall.z > 0.0) {
    int base = gCell((viewMatrix * vec4(p, 1.0)).xyz);
    for (int t = 0; t < 3; t++) {
      if (float(t * 4) >= uGrid.w) break;
      vec4 ids = gCellIds(base, t); if (ids.x < 0.0) break;
      for (int j = 0; j < 4; j++) {
        if (ids[j] < 0.0) break;
        vec3 L; float d; vec3 c = gLight(int(ids[j]), p, L, d) * (0.318 * min(1.0, d * d + 0.15));
        acc += c; dir += L * (c.r + c.g + c.b);
      }
    }
  }
  #endif
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    vec4 L = fxLP[i];
    if (L.w <= 0.0) break;
    vec3 d = L.xyz - p; float d2 = dot(d, d), r2 = L.w * L.w;
    if (d2 > r2) continue;
    float w = 1.0 - (d2 * d2) / (r2 * r2);
    vec3 n = d * inversesqrt(d2 + 1e-4);
    float k = w * w / (d2 + 0.5);
    if (fxLD[i].w > -1.5) k *= smoothstep(fxLD[i].w, mix(fxLD[i].w, 1.0, 0.5), dot(-n, fxLD[i].xyz));
    vec3 c = fxLC[i] * k;
    acc += c; dir += n * (c.r + c.g + c.b);
  }
  // many lamps together should not burn smoke white
  float m = max(acc.r, max(acc.g, acc.b));
  return acc / (1.0 + m * 0.35);
}
`;
export const GLSL_DEPTH = /* glsl */`
uniform sampler2D fxScene, fxDepth;
uniform vec4 fxGrab;     // 1/w, 1/h, colour valid, depth valid
uniform vec4 fxClip;     // near, far, proj[0], proj[5]
float fxLin(float d) { float z = d * 2.0 - 1.0; return 2.0 * fxClip.x * fxClip.y / (fxClip.y + fxClip.x - z * (fxClip.y - fxClip.x)); }
float fxSceneZ(vec2 uv) { return fxLin(texture2D(fxDepth, uv).x); }
`;
// The world behind each pixel, read back out of the depth buffer.
export const GLSL_WORLD = /* glsl */`
uniform mat4 fxInvProj, fxCamW;
vec3 fxViewAt(vec2 uv, float d) { vec4 v = fxInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
vec3 fxWorldAt(vec2 uv, float d) { return (fxCamW * vec4(fxViewAt(uv, d), 1.0)).xyz; }
`;
// Will made visible: a stirred liquid surface, the light it gathers, and the bending of the picture behind.
export const GLSL_FORCE = /* glsl */`
uniform sampler2D fxFlow, fxForce; uniform float fxLdr, fxBendK, fxDay;
// xy slope, z folded vapour, w gathered light
vec4 fxLiquid(vec2 p) { vec3 f = texture2D(fxFlow, p).rgb; return vec4(f.rg * 2.0 - 1.0, f.b, texture2D(fxForce, p).r); }
// Two layers sliding across each other never repeat and never stand still.
vec4 fxStir(vec2 p, float t) {
  vec4 a = fxLiquid(p + vec2(t * 0.031, -t * 0.047));
  vec4 b = fxLiquid(vec2(p.y, -p.x) * 1.37 + vec2(-t * 0.041, t * 0.023) + 0.37);
  b.xy = vec2(-b.y, b.x);
  return vec4((a.xy + b.xy) * 0.75, a.z * 0.55 + b.z * 0.45, min(a.w, b.w) * 1.6 + (a.w + b.w) * 0.3);
}
// The picture behind, displaced by 'off' (in screen heights). Nothing nearer than z is dragged in.
vec3 fxBehind(vec2 uv, vec2 off, float z, float split) {
  off.x /= fxAspect;
  vec2 u2 = clamp(uv + off, vec2(0.001), vec2(0.999));
  if (fxGrab.w > 0.5 && fxSceneZ(u2) < z) { u2 = mix(uv, u2, 0.1); off *= 0.1; }
  vec3 c = texture2D(fxScene, u2).rgb;
  #ifdef FX_SPLIT
  if (split > 0.0) {
    vec3 c1 = texture2D(fxScene, clamp(u2 + off * split, vec2(0.001), vec2(0.999))).rgb;
    vec3 c2 = texture2D(fxScene, clamp(u2 - off * split, vec2(0.001), vec2(0.999))).rgb;
    c = vec3(mix(c.r, c1.r, 0.5), (c.g * 2.0 + c1.g + c2.g) * 0.25, mix(c.b, c2.b, 0.5));
  }
  #endif
  return c;
}
vec3 fxOut(vec3 g) { return fxLdr > 0.5 ? 1.0 - exp(-g) : g; }
// Light carried by will: mostly a lifting of what is already lit, with a little of its own.
vec3 fxSheen(vec3 bg, vec3 col, float k) {
  vec3 b = min(bg, vec3(1.5) * fxGlow);
  return col * k * fxGlow * 0.6 + b * col * k * 1.2;
}
`;

export class Env {
  constructor(R, tex, T) {
    this.R = R; this.T = T; this.tex = tex;
    this.level = R.q?.level ?? 2;
    this.fog = fogLink(R);
    this.u = {
      fxTime: U(0), fxGlow: U(1), fxAspect: U(1.7),
      fxAmb: U(new THREE.Vector3(0.1, 0.1, 0.1)), fxSunCol: U(new THREE.Vector3()), fxSunDir: U(new THREE.Vector3(0.3, 0.9, 0.3).normalize()),
      fxFog: U(new THREE.Vector4(0, 0, 0, 0)), fxFogRange: U(new THREE.Vector2(0, 0)),
      fxLP: U(Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4())), fxLC: U(Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3())), fxLD: U(Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, -1, 0, -2))),
      fxNoise: U(tex.noise), fxSmoke: U(tex.smoke), fxFire: U(tex.fire), fxWater: U(tex.water), fxDetail: U(tex.detail), fxFlow: U(tex.flow), fxForce: U(tex.force), fxCrack: U(tex.crack),
      fxInvProj: U(new THREE.Matrix4()), fxCamW: U(new THREE.Matrix4()), fxBendK: U(1), fxDay: U(0),
      fxScene: U(null), fxDepth: U(null), fxGrab: U(new THREE.Vector4(1, 1, 0, 0)), fxClip: U(new THREE.Vector4(0.1, 1000, 1, 1)),
      fxLdr: U(0),
    };
    this.amb = [0.1, 0.1, 0.1]; this.sun = [0, 0, 0]; this.day = 0; this.exposure = 1;
    this.lights = []; this.own = []; this.scanT = -1; this.fresh = true;
    this.override = null; this.look = null;
    // the full renderer publishes its lights and its baked bounce
    const S = R.shared || {};
    this.clustered = !!(R.glsl?.lights && S.tLights && S.uGrid && S.uGridZ && S.uFall && /gCellIds/.test(R.glsl.lights) && /gLight/.test(R.glsl.lights));
    this.volume = !!(S.tVol && S.uVolLo && S.uVolK && S.uVolP && S.uWear);
    this.native = !!(S.uAmbCol && S.uSunCol && S.uExposure);
    this.lightU = {};
    if (this.clustered) for (const k of ['tLights', 'uGrid', 'uGridZ', 'uFall']) this.lightU[k] = S[k];
    if (this.volume) for (const k of ['tVol', 'uVolLo', 'uVolK', 'uVolP', 'uWear']) this.lightU[k] = S[k];
    this.grab = new Grab(this);
    this.mats = new Set();
  }

  // A custom material wired to the shared uniforms, the renderer's fog and its tone mapping.
  // `blend`: 'alpha' | 'add' | 'premul' | 'none' | 'raw'
  material({ vs, fs, u = {}, blend = 'alpha', fog = true, side = THREE.FrontSide, depthTest = true, depthWrite = false, defines = {}, name = 'fx' }) {
    const useFog = fog && this.fog.ok;
    const uniforms = { ...this.u, ...u };
    if (vs.includes('fxLocal(')) {
      Object.assign(uniforms, this.lightU); defines = { ...defines };
      if (this.clustered) { defines.FX_CLUSTERED = 1; vs = vs.replace('/*CLUSTER*/', () => this.R.glsl.lights); }
      if (this.volume) defines.FX_VOLUME = 1;
    }
    if (useFog) Object.assign(uniforms, THREE.UniformsUtils.clone(THREE.UniformsLib.fog), this.fog.u);
    const add = blend === 'add', premul = blend === 'premul';
    const fogV = useFog ? '#include <fog_pars_vertex>\n' : 'varying vec3 vFxFogW;\n';
    const fogVc = useFog ? '\n#include <fog_vertex>\n' : 'vFxFogW = mvPosition.xyz;\n';
    const fogF = useFog ? '#include <fog_pars_fragment>\n' : 'varying vec3 vFxFogW;\n';
    // Fog is measured by running the renderer's own chunk on black and on white.
    const fogC = !fog ? '' : useFog ? `
#ifdef USE_FOG
{ vec4 fxKeep = gl_FragColor; vec3 fxF0, fxF1;
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
{
#include <fog_fragment>
}
  fxF0 = gl_FragColor.rgb; gl_FragColor = vec4(1.0);
{
#include <fog_fragment>
}
  fxF1 = clamp(gl_FragColor.rgb - fxF0, 0.0, 1.0);
  gl_FragColor = vec4(fxKeep.rgb * fxF1${add ? '' : premul ? ' + fxF0 * fxKeep.a' : ' + fxF0'}, fxKeep.a); }
#endif
` : `
{ float fxD = length(vFxFogW);
  float fxF = fxFogRange.y > 0.0 ? smoothstep(fxFogRange.x, fxFogRange.y, fxD) : 1.0 - exp(-fxFog.w * fxD);
  gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - fxF)${add ? '' : premul ? ' + fxFog.rgb * fxF * gl_FragColor.a' : ' + fxFog.rgb * fxF'}; }
`;
    const out = blend === 'raw' ? '' : `
#include <tonemapping_fragment>
#include <colorspace_fragment>
${fogC}`;
    const m = new THREE.ShaderMaterial({
      name, uniforms, defines, side, depthTest, depthWrite, fog: useFog, transparent: blend !== 'none',
      vertexShader: `#include <common>\n${GLSL_COMMON}\n${fog ? fogV : ''}\n${vs.replace('/*FOG*/', fog ? fogVc : '')}`,
      fragmentShader: `#include <common>\n${GLSL_COMMON}\n${fog ? fogF : ''}\n${fs.replace('/*OUT*/', out)}`,
    });
    if (add) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; }
    else if (premul) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; }
    else if (blend === 'alpha' || blend === 'raw') { m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; }
    if (side === THREE.DoubleSide) m.forceSinglePass = true;
    this.mats.add(m);
    return m;
  }

  // A material that redraws the grabbed picture. Its output is already in the target's own encoding.
  refractor(o) {
    const m = this.material({ blend: 'premul', fog: false, ...o, defines: { ...(this.level >= 3 ? { FX_SPLIT: 1 } : {}), ...(o.defines || {}) } });
    m.fragmentShader = m.fragmentShader.replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '');
    return m;
  }

  lookName() {
    const R = this.R;
    if (this.look) return this.look;
    for (const v of [R.lookName, R.look, R.look?.id, R.look?.name, R.currentLook, R.set?.look, R.setDef?.look, R.def?.look]) if (typeof v === 'string' && LOOK_LIGHT[v]) return v;
    return null;
  }
  get interior() { const R = this.R; return !!(this.override?.interior ?? R.interior ?? R.set?.interior ?? R.setDef?.interior ?? false); }

  scan() {
    this.lights.length = 0;
    if (this.native) return;
    this.R.scene.traverseVisible(o => { if (o.isLight) this.lights.push(o); });
  }

  update(dt, cam) {
    const R = this.R, u = this.u, S = R.shared || {};
    this.scanT -= dt;
    if (this.scanT <= 0 || this.fresh) { this.scan(); this.scanT = 0.5; }
    const look = LOOK_LIGHT[this.lookName()];
    const amb = [0, 0, 0]; let sun = [0, 0, 0], sunI = 0, haveAmb = false;
    const cp = cam.getWorldPosition(this._cp || (this._cp = new THREE.Vector3())), cand = this._cand || (this._cand = []); cand.length = 0;
    const fog = R.scene.fog;
    let fogL = 0;
    if (fog) {
      fogL = fog.color.r * 0.2126 + fog.color.g * 0.7152 + fog.color.b * 0.0722;
      u.fxFog.value.set(fog.color.r, fog.color.g, fog.color.b, fog.isFogExp2 ? fog.density : 0);
      u.fxFogRange.value.set(fog.near || 0, fog.isFog ? fog.far : 0);
    } else { u.fxFog.value.w = 0; u.fxFogRange.value.set(0, 0); }
    const interior = this.interior;
    let day, ex = 1;

    if (this.native) {
      const A = S.uAmbCol.value, K = S.uSunCol.value, F = S.uFillL?.value;
      ex = clamp(S.uExposure.value || 1, 0.2, 5);
      // shared values are irradiance; a white surface returns irradiance / pi. A little fill keeps smoke legible in the dark.
      const lift = 0.012 / ex;
      amb[0] = A.r / Math.PI * 1.3 + (F ? F.x * 0.5 : 0) + lift; amb[1] = A.g / Math.PI * 1.3 + (F ? F.y * 0.5 : 0) + lift; amb[2] = A.b / Math.PI * 1.3 + (F ? F.z * 0.5 : 0) + lift;
      sun = [K.r / Math.PI, K.g / Math.PI, K.b / Math.PI];
      if (S.uSunDir) u.fxSunDir.value.copy(S.uSunDir.value);
      day = S.uNight ? clamp(1 - S.uNight.value, 0, 1) * (interior ? 0.5 : 1) : look ? look[3] : 0;
      // shadowed lamps live outside the cluster table
      const LM = R.lights;
      if (this.clustered && LM) for (const pool of [LM.spots, LM.points]) for (const s of pool || []) {
        const L = s.cur; if (!L || !L.wp || !L.c) continue;
        cand.push({ x: L.wp.x, y: L.wp.y, z: L.wp.z, r: L.range || 10, c: L.c, w: 1e5, d: L.spot ? L.wd : null, cos: L.spot ? (LM.coneCos ? LM.coneCos(L) : 0.7) : -2 });
      }
      else if (LM?.cand) for (const L of LM.cand) if (L.wp && L.c && !L.obj?.userData.fxOwn) cand.push({ x: L.wp.x, y: L.wp.y, z: L.wp.z, r: L.range || 10, c: L.c, w: L.score || 1, d: L.spot ? L.wd : null, cos: L.spot ? 0.7 : -2 });
    } else {
      for (const l of this.lights) {
        if (!l.parent || l.intensity <= 0 || !l.visible) continue;
        const c = l.color, I = l.intensity;
        if (l.isAmbientLight) { amb[0] += c.r * I / Math.PI; amb[1] += c.g * I / Math.PI; amb[2] += c.b * I / Math.PI; haveAmb = true; }
        else if (l.isHemisphereLight) { const g = l.groundColor, k = I / Math.PI; amb[0] += (c.r * 0.7 + g.r * 0.3) * k; amb[1] += (c.g * 0.7 + g.g * 0.3) * k; amb[2] += (c.b * 0.7 + g.b * 0.3) * k; haveAmb = true; }
        else if (l.isDirectionalLight) {
          if (I > sunI) {
            sunI = I; sun = [c.r * I / Math.PI, c.g * I / Math.PI, c.b * I / Math.PI];
            const e = l.matrixWorld.elements, t = l.target.matrixWorld.elements;
            u.fxSunDir.value.set(e[12] - t[12], e[13] - t[13], e[14] - t[14]).normalize();
          }
        } else if ((l.isPointLight || l.isSpotLight) && !l.userData.fxOwn) {
          const e = l.matrixWorld.elements, d2 = (e[12] - cp.x) ** 2 + (e[13] - cp.y) ** 2 + (e[14] - cp.z) ** 2;
          if (d2 < 3600) {
            let d = null; if (l.isSpotLight) { const t = l.target.matrixWorld.elements; d = new THREE.Vector3(t[12] - e[12], t[13] - e[13], t[14] - e[14]).normalize(); }
            cand.push({ x: e[12], y: e[13], z: e[14], r: l.distance || 20, c: [c.r * I, c.g * I, c.b * I], w: I / (d2 + 4), d, cos: l.isSpotLight ? Math.cos(l.angle) : -2 });
          }
        }
      }
      const sd = rgbOf(findShared(S, ['uSunDir', 'sunDir'])?.value), sc = rgbOf(findShared(S, ['uSunCol', 'uSunColor', 'sunColor'])?.value);
      if (sd && Math.hypot(...sd) > 0.1) u.fxSunDir.value.set(...sd).normalize();
      if (sc && !sunI) sun = sc.map(v => v / Math.PI);
      const sa = rgbOf(findShared(S, ['uAmbient', 'uAmbCol', 'uAmbColor', 'uAmbientColor'])?.value);
      if (sa) { for (let i = 0; i < 3; i++) amb[i] = sa[i] / Math.PI; haveAmb = true; }
      if (interior) sun = sun.map(v => v * 0.25);
      day = look ? look[3] : clamp((lum(sun) - 0.35) / 0.5, 0, 1) * (interior ? 0 : 1);
      if (!look && fog && !interior && fogL < 0.08 && fog.density !== 0) day = Math.min(day, 0.2);
      if (!haveAmb || lum(amb) < 0.01) {
        const p = look || (day > 0.5 ? LOOK_LIGHT.day : interior ? LOOK_LIGHT.interior : LOOK_LIGHT.night);
        for (let i = 0; i < 3; i++) amb[i] = Math.max(amb[i], p[i]);
      } else if (day < 0.5) { for (let i = 0; i < 3; i++) amb[i] *= 0.6; sun = sun.map(v => v * 0.6); }
      ex = findShared(S, ['uExposure', 'uExp'])?.value ?? R.exposure ?? 1;
      if (typeof ex !== 'number' || !(ex > 0)) ex = 1;
      if (!this.grab.hdr && R.renderer) ex = R.renderer.toneMappingExposure || 1;
    }
    const o = this.override;
    if (o?.ambient) for (let i = 0; i < 3; i++) amb[i] = o.ambient[i];
    if (o?.sun) sun = o.sun.slice();
    if (o?.sunDir) u.fxSunDir.value.set(...o.sunDir).normalize();
    if (o?.daylight !== undefined) day = o.daylight;
    ex = clamp(o?.exposure ?? ex, 0.25, 4);

    const k = this.fresh || this.native ? 1e3 : 4;
    for (let i = 0; i < 3; i++) { this.amb[i] = damp(this.amb[i], amb[i], k, dt); this.sun[i] = damp(this.sun[i], sun[i], k, dt); }
    this.day = damp(this.day, day, k, dt); this.exposure = damp(this.exposure, ex, k, dt);
    if (dt > 0) this.fresh = false;
    const g = this.T.litGain;
    u.fxAmb.value.set(this.amb[0] * g, this.amb[1] * g, this.amb[2] * g);
    u.fxSunCol.value.set(this.sun[0] * g, this.sun[1] * g, this.sun[2] * g);
    // emissive things hold their apparent strength against exposure, and push harder by day
    u.fxDay.value = this.day;
    u.fxGlow.value = this.T.glowGain / this.exposure * (1 + this.day * 0.8) * (o?.glow ?? 1);

    for (const l of this.own) if (l.i > 0.01 && !(this.clustered && l.slot)) cand.push({ x: l.p[0], y: l.p[1], z: l.p[2], r: l.r, c: [l.c[0] * l.i, l.c[1] * l.i, l.c[2] * l.i], w: 1e6 + l.i, d: null, cos: -2 });
    cand.sort((a, b) => b.w - a.w);
    const n = this.level === 0 ? 2 : this.level === 1 ? 4 : MAX_LIGHTS;
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const l = i < n ? cand[i] : null;
      if (l) {
        u.fxLP.value[i].set(l.x, l.y, l.z, Math.max(0.5, l.r)); u.fxLC.value[i].set(l.c[0] * 0.318 * g, l.c[1] * 0.318 * g, l.c[2] * 0.318 * g);
        if (l.d) u.fxLD.value[i].set(l.d.x, l.d.y, l.d.z, l.cos); else u.fxLD.value[i].w = -2;
      } else u.fxLP.value[i].w = 0;
    }
    const e = cam.projectionMatrix.elements;
    u.fxClip.value.set(cam.near, cam.far, e[0], e[5]);
    u.fxAspect.value = e[5] / e[0];
  }

  dispose() { this.grab.dispose(); for (const m of this.mats) m.dispose(); this.mats.clear(); }
}

// ---------------------------------------------------------------- copy of the frame
// A sentinel drawn just before the first effect that needs it copies colour and depth
// out of whatever target the renderer is drawing into.
class Grab {
  constructor(env) {
    this.env = env; this.rt = null; this.frame = -1; this.key = ''; this.okColor = false; this.okDepth = false;
    this.want = false; this.wantDepth = false; this.hdr = !!env.R.q?.post; this.camera = null; 
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
    const m = new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(0.0); }',
      transparent: true, depthTest: false, depthWrite: false, colorWrite: false });
    const mk = (order, late) => {
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.name = 'fxGrab';
      o.userData.fx = true; o.raycast = () => {}; o.visible = false;
      o.onBeforeRender = (r, s, c) => this.run(r, s, c, late);
      return o;
    };
    // early: before water. late: after water, decals and glass, before distortion and smoke.
    this.mesh = mk(-1000, false); this.late = mk(9, true);
    this.group = new THREE.Group(); this.group.add(this.mesh, this.late);
  }
  request(early, late) {
    this.want = early || late; this.mesh.visible = early; this.late.visible = late;
    if (!this.want) this.env.u.fxGrab.value.z = this.env.u.fxGrab.value.w = 0;
  }

  setup(r, target, w, h) {
    this.free();
    let type = THREE.UnsignedByteType, format = THREE.RGBAFormat, dtype = THREE.UnsignedIntType, stencil = false, depth = this.wantDepth;
    if (target) {
      const t = target.texture; type = t.type; format = t.format;
      if (target.textures?.length > 1 || t.isCubeTexture || target.isWebGLCubeRenderTarget) return;
      if (type === THREE.FloatType || (type !== THREE.HalfFloatType && type !== THREE.UnsignedByteType)) type = THREE.HalfFloatType;
      if (format !== THREE.RGBAFormat) format = THREE.RGBAFormat;
      if (!target.depthBuffer) depth = false;
      stencil = !!target.stencilBuffer;
      if (target.depthTexture) dtype = target.depthTexture.type;
      if (stencil) dtype = THREE.UnsignedInt248Type;
    } else {
      depth = false; // the canvas rarely shares a depth format that can be copied
    }
    if (type === THREE.HalfFloatType && !(r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'))) return;
    const make = withDepth => {
      const o = { type, format, depthBuffer: withDepth, stencilBuffer: withDepth && stencil, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
      if (withDepth) { o.depthTexture = new THREE.DepthTexture(w, h, dtype); if (stencil) o.depthTexture.format = THREE.DepthStencilFormat; }
      if (target?.texture.internalFormat) o.internalFormat = target.texture.internalFormat;
      return new THREE.WebGLRenderTarget(w, h, o);
    };
    this.rt = make(depth);
    this.hasDepth = depth; this.checked = false;
    this.hdr = !!target && type !== THREE.UnsignedByteType;
  }

  run(r, scene, cam, late) {
    const u = this.env.u;
    if (cam !== this.camera || scene.overrideMaterial || !this.want) { u.fxGrab.value.z = u.fxGrab.value.w = 0; return; }
    const f = r.info.render.frame * 2 + (late ? 1 : 0);
    if (f === this.frame) return;
    this.frame = f;
    const gl = r.getContext(), target = r.getRenderTarget();
    const w = target ? target.width : gl.drawingBufferWidth, h = target ? target.height : gl.drawingBufferHeight;
    const key = `${w}x${h}:${target ? target.texture.type + ':' + target.samples + ':' + (target.depthTexture?.type || 0) + target.stencilBuffer : 'c'}:${this.wantDepth}`;
    if (key !== this.key) { this.key = key; try { this.setup(r, target, w, h); } catch { this.rt = null; } }
    if (!this.rt) { u.fxGrab.value.z = u.fxGrab.value.w = 0; return; }
    let src = null;
    if (target) {
      const p = r.properties.get(target);
      src = p.__webglMultisampledFramebuffer || p.__webglFramebuffer;
      if (!src || Array.isArray(src)) { u.fxGrab.value.z = u.fxGrab.value.w = 0; return; }
    }
    r.initRenderTarget(this.rt);
    const dst = r.properties.get(this.rt).__webglFramebuffer;
    const st = r.state, sc = target ? target.scissorTest : r.getScissorTest();
    if (sc) gl.disable(gl.SCISSOR_TEST);
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, src); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst);
    if (!this.checked) {
      this.checked = true;
      for (let i = 0; i < 8 && gl.getError() !== gl.NO_ERROR; i++);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      this.okColor = gl.getError() === gl.NO_ERROR;
      this.okDepth = false;
      if (this.hasDepth) { gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST); this.okDepth = gl.getError() === gl.NO_ERROR; }
    } else {
      const mask = (this.okColor ? gl.COLOR_BUFFER_BIT : 0) | (this.okDepth ? gl.DEPTH_BUFFER_BIT : 0);
      if (mask) gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, mask, gl.NEAREST);
    }
    st.bindFramebuffer(gl.FRAMEBUFFER, src);
    if (sc) gl.enable(gl.SCISSOR_TEST);
    u.fxScene.value = this.rt.texture; u.fxDepth.value = this.okDepth ? this.rt.depthTexture : null;
    u.fxGrab.value.set(1 / w, 1 / h, this.okColor ? 1 : 0, this.okDepth ? 1 : 0);
    u.fxLdr.value = target ? 0 : 1;
    const e = cam.projectionMatrix.elements; u.fxClip.value.set(cam.near, cam.far, e[0], e[5]);
    u.fxInvProj.value.copy(cam.projectionMatrixInverse); u.fxCamW.value.copy(cam.matrixWorld);
  }

  free() { if (this.rt) { this.rt.depthTexture?.dispose(); this.rt.dispose(); this.rt = null; } this.env.u.fxScene.value = this.env.u.fxDepth.value = null; this.okColor = this.okDepth = false; }
  dispose() { this.free(); this.group.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

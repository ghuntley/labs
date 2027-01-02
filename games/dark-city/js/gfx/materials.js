// Materials: the surface library, and the lighting every other lit material receives.
import * as THREE from '../vendor/three.js';
import * as assets from '../core/assets.js';
import { META } from './meta.js';
import { SURFACES, ALIASES, KINDS, KIND_ALIAS } from './surfaces.js';
import { U, solid } from './shared.js';
import * as L from './glsl.js';
import * as SG from './surface-glsl.js';
import * as L2 from './glsl2.js';
import { stockId, surfaceFiles, onSurface, meanColour, measured, needsMeasure } from './registry.js';

const inc = n => `#include <${n}>`;
const before = (s, n, code) => s.replace(inc(n), `${code}\n${inc(n)}`);
const after = (s, n, code) => s.replace(inc(n), `${inc(n)}\n${code}`);
const swap = (s, n, code) => s.replace(inc(n), code);
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'lightMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap', 'specularIntensityMap', 'specularColorMap', 'transmissionMap', 'thicknessMap', 'iridescenceMap', 'anisotropyMap'];
const DEFAULTS = { color: [1, 1, 1], edge: [0, 0, 0, 0], surf: [0, 0, 0, 0], uv: [0, 0] };

export const resolve = id => stockId(id);

function pixels(t, n = 32) {
  const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(n, n) : Object.assign(document.createElement('canvas'), { width: n, height: n });
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(t.image, 0, 0, n, n);
  return x.getImageData(0, 0, n, n).data;
}
const toColor = c => (c && c.isColor ? c.clone() : Array.isArray(c) ? new THREE.Color().setRGB(c[0], c[1], c[2]) : new THREE.Color(c));
const sideOf = s => (s === 'double' || s === 'both' ? THREE.DoubleSide : s === 'back' ? THREE.BackSide : s === 'front' ? THREE.FrontSide : s ?? THREE.FrontSide);
const keyOf = o => JSON.stringify(o, (k, v) => (v && v.isColor ? '#' + v.getHexString() : v && v.isTexture ? v.uuid : v));

// ---------------------------------------------------------------- light loop
function lightsBegin(C, o) {
  let s = THREE.ShaderChunk.lights_fragment_begin;
  const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const fn = o.std ? 'gDirect' : 'RE_Direct';
  const shade = id => (o.rshadow ? `if (gShadowId == ${id}) directLight.color *= gShadow;` : '');
  const parts = s.split(call);
  const run = `${fn}( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );`;
  const di = s.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), de = s.indexOf(call, di);
  if (di > 0 && de > 0) s = s.slice(0, de) + shade('-50') + (o.rig ? 'directLight.color *= gRigKeep(uRig[8].y);' : '') + 'if (directLight.color != vec3(0.0)) ' + run + s.slice(de + call.length);
  const pre = `
  int gBase = gCell(-vViewPosition);
  ${o.rshadow ? `if (rD > 0.003 && uOn.y > 0.0) { // the strongest light here casts the relief's shadow
    float best = 0.0; vec3 bl = vec3(0.0, 1.0, 0.0);
    #define G_TRY(ID, DIR, W) { float w_ = (W) * saturate(dot(DIR, rN) + 0.1); if (w_ > best) { best = w_; bl = DIR; gShadowId = ID; } }
    #if NUM_DIR_LIGHTS > 0
    G_TRY(-50, directionalLights[0].direction, dot(directionalLights[0].color, vec3(0.33)))
    #endif
    for (int t = 0; t < ${C.texels}; t++) { vec4 ids = gCellIds(gBase, t); if (ids.x < 0.0) break;
      for (int j = 0; j < 4; j++) { if (ids[j] < 0.0) break; int id = int(ids[j]);
        vec4 a = gL(id, 0); vec3 v = a.xyz - gP; float d = length(v); if (d >= a.w) continue;
        vec3 dir = mat3(viewMatrix) * (v / d);
        G_TRY(id, dir, dot(gL(id, 1).rgb, vec3(0.33)) * gFall(d, a.w)) } }
    if (best > 0.002) gShadow = gReliefShadow(bl);
  }` : ''}`;
  const loop = `
  if (uFall.z > 0.0) {
    for (int t = 0; t < ${C.texels}; t++) {
      vec4 ids = gCellIds(gBase, t); if (ids.x < 0.0) break;
      for (int j = 0; j < 4; j++) {
        if (ids[j] < 0.0) break;
        int id = int(ids[j]); vec3 Lw; float d;
        vec3 c = gLight(id, gP, Lw, d);
        ${o.std && o.streak ? `if (gWetK > 0.0) gStreak(id, Lw, d, geometryNormal, geometryViewDir, reflectedLight);` : ''}
        if (c.r + c.g + c.b <= 1e-5) continue;
        ${o.rshadow ? 'if (id == gShadowId) c *= gShadow;' : ''}
        ${o.ext ? `vec4 X = gqX(id);
        c *= mix(gqPool(id, d), 1.0, X.z);
        ${o.rig ? 'if (gRigW > 0.0) c *= mix(gRigKeep(uRig[8].x), 1.0, X.z);' : ''}
        float vis = 1.0;
        ${o.bake ? 'if (X.y > 0.0) vis = bkVis(X.y);' : ''}
        ${o.shade ? `if (X.x != 0.0 && receiveShadow && vis > 0.01 && ${o.through ? 'true' : 'dot(Lw, gWN) > -0.2'}${o.fig && o.bodies ? ' && !(X.x > 0.0 && gqS(int(X.x) - 1, 7).z > 0.5)' : ''}) vis = min(vis, gqLampShade(X, gP, gWN, Lw));` : ''}
        c *= vis;` : ''}
        directLight.color = c; directLight.direction = mat3(viewMatrix) * Lw; directLight.visible = true;
        ${run}
      }
    }
  }
  ${o.rig ? `if (gRigW > 0.0) {
    vec3 Lw; vec3 c = gRigKey(gP, Lw) * gRigW;
    ${o.shade ? `if (gRigB < 0.5 && uRig[3].w > 0.5) {
      vec2 sv = gqFaceShade(int(uRig[3].w) - 1, gP, gWN, 0.004 * uRig[13].z * (gHair > 0.0 ? 1.8 : 1.0));
      vec3 vis3 = vec3(mix(sv.x, sv.y, 0.6));
      if (gSkin > 0.0) {
        // light carried under the skin warms the edge of every shadow and reaches a little way past it
        float warm = gSkin * uRig[14].w;
        vis3 = mix(vis3, vec3(mix(sv.y, sqrt(sv.y), 0.6), mix(sv.x, sv.y, 0.7), mix(sv.x, sv.y, 0.4)), warm);
        vis3 = max(vis3, vec3(0.3, 0.2, 0.18) * warm * smoothstep(0.15, -0.3, dot(gWN, Lw)));
      }
      if (gHair > 0.0) vis3 = max(vis3, vec3(0.25));
      c *= mix(vec3(1.0), vis3, uRig[7].w);
    }` : ''}
    if (gRigB < 0.5 && uRig[12].z > 0.5) {
      vec3 ax = normalize(uRig[0].xyz - uRig[2].xyz), bx, by; gBasis(ax, bx, by); float cs = max(dot(-Lw, ax), 0.05);
      vec2 gq = vec2(dot(-Lw, bx), dot(-Lw, by)) / cs * uRig[13].xy;
      if (uRig[12].z < 1.5) { // slats run on past the head
        float sl = fract((gq.y * 0.5 + 0.5) * uRig[12].w);
        c *= smoothstep(0.0, 0.2, sl) * (1.0 - smoothstep(0.5, 0.7, sl));
      } else c *= gGobo(uRig[12].z, gq, uRig[12].w, 0.06);
    }
    directLight.color = c; directLight.direction = mat3(viewMatrix) * Lw; directLight.visible = true;
    vec3 s0 = reflectedLight.directSpecular;
    ${run}
    reflectedLight.directSpecular = s0 + (reflectedLight.directSpecular - s0) * (gEye > 0.0 ? 1.0 : uRig[5].w);
    ${o.fig ? `vec3 Le; vec3 ce = gRigEdge(gP, Le) * gRigW * (1.0 - uRig[12].x);
    if (ce.r + ce.g + ce.b > 1e-4) {
      // kept to the edges, as a flagged lamp would be
      float graze = 1.0 - saturate(dot(nonPerturbedNormal, geometryViewDir));
      ce *= mix(0.15, 1.0, smoothstep(0.15, 0.7, graze));
      // the head itself stands in the way of what faces from it
      ce *= mix(1.0, mix(0.12, 1.0, smoothstep(-0.3, 0.1, dot(gWN, Le))), gSkin > 0.0 ? 1.0 : 0.5);
      directLight.color = ce * (gEye > 0.0 ? 0.2 : gHair > 0.0 ? 0.7 : 1.0); directLight.direction = mat3(viewMatrix) * Le;
      ${run}
      // strands glow against a light behind them
      if (gHair > 0.0) { float th = saturate(dot(geometryViewDir, -directLight.direction) * 0.7 + 0.4); reflectedLight.directDiffuse += ce * th * th * gHair * (material.diffuseColor * 1.2 + 0.006) * 0.2; }
    }
    if (gEye > 0.0 && uRig[13].w > 0.0) {
      directLight.color = (gRigB > 0.5 ? uRig[11].rgb : uRig[3].rgb) * uRig[13].w * gRigW; directLight.direction = mat3(viewMatrix) * uRig[14].xyz;
      ${run}
    }` : ''}
  }` : ''}`;
  const begin = (o.kinds || '') + (o.rig ? `gRigBegin(gP, ${o.fig ? '1.0' : '0.0'});\n` : '') + (o.bake ? `bkBegin(gP, gWN, normalize(cameraPosition - gP), ${o.fig ? '1.0' : '0.0'});\n` : '');
  return s.replace('IncidentLight directLight;', `IncidentLight directLight;\n${begin}${pre}\n${loop}`);
}

// Streaks reach further than the pool of light under a lamp.
const STREAK = `
void gStreak(int id, vec3 L, float d, vec3 gn, vec3 gv, inout ReflectedLight rl){
  vec4 a = gL(id, 0); if (L.y <= 0.0 || d > a.w * uFall.w) return;
  vec3 V = inverseTransformDirection(gv, viewMatrix), N = inverseTransformDirection(gn, viewMatrix);
  vec3 R = reflect(-V, N);
  vec2 rh = normalize(R.xz + 1e-5), lh = normalize(L.xz + 1e-5);
  float hz = 1.0 - dot(rh, lh); if (hz > uStreak.y * 6.0) return;
  float dv = L.y - R.y;
  float s = exp(-hz / uStreak.y) * exp(-abs(dv) / (uStreak.z * (dv > 0.0 ? 1.0 : 0.5)));
  vec4 b = gL(id, 1);
  float k = 1.0 - smoothstep(a.w * 0.5, a.w * uFall.w, d);
  if (b.w > -1.5) k *= 0.5;
  float F = 0.03 + 0.97 * pow(1.0 - saturate(dot(N, V)), 5.0);
  rl.directSpecular += b.rgb * s * k * (F + 0.05) * gWetK * uStreak.x / (1.0 + d * d * 0.08);
}`;

// ---------------------------------------------------------------- the library
export class Materials {
  constructor(R, G, T, C, track) {
    Object.assign(this, { R, G, T, C, track });
    this.gen = 0; this.level = R.q.level; this.simple = this.level === 0;
    this.cache = new Map(); this.sets = new Map(); this.info = new WeakMap(); this.all = new Set();
    this.aniso = Math.min(T.aniso, R.renderer.capabilities.getMaxAnisotropy());
    this.flatN = solid(128, 128, 128); this.flatH = solid(200, 255, 128); this.metalH = solid(200, 255, 255);
    this.noOwn = U(0);
    this.maxUnits = R.renderer.capabilities.maxTextures;
    this.reflect = T.reflect ? (this.level >= 3 ? 2 : 1) : 0;
    this.ext = !this.simple;
    this.lp = L.lightPars(C) + (this.ext ? L2.extPars(C) + L2.POOL_PARS + L2.RIG_PARS : '');
    this.seam = null; this.swaps = null;
    this.unwatch = onSurface((id, was) => {
      for (const [k, m] of this.cache) if (this.info.get(m)?.name === id) this.cache.delete(k);
      const s = this.sets.get(was.tex); if (s && was.files) this.sets.delete(was.tex); // materials already handed out keep their maps
    });
  }
  // The surface `id` stands for in the present set.
  idOf(id) { const to = this.swaps?.[id]; return (to && resolve(to)) || resolve(id); }
  // Takes on the code through which light traced ahead of time reaches every surface.
  seamFor(spec) { return this.seam && spec.bake !== false ? this.seam : null; }
  // Whether a compiled-to-be shader has samplers to spare for the seam.
  seamFits(m, f) {
    let n = 2 + (this.T.atlas ? 1 : 0); // environment and the sun's shadow map
    for (const k of MAPS) if (m[k]) n++;
    for (const d of f.matchAll(/uniform\s+(?:(?:highp|mediump|lowp)\s+)?[iu]?sampler\w+\s+([^;]+);/g)) n += d[1].split(',').length;
    return n + (this.seam.units ?? 2) <= this.maxUnits;
  }
  setSeam(seam) {
    if (this.simple || (seam || null) === this.seam) return;
    this.seam = seam || null;
    if (seam) Object.assign(this.G, seam.uniforms || {});
    for (const m of this.all) m.needsUpdate = true;
  }

  // ---- textures
  load(path, o) {
    return assets.texture(path, o).then(t => { t.anisotropy = this.aniso; return t; });
  }
  loadShared() {
    if (this.simple) return Promise.resolve();
    const S = this.level >= 3 ? 1024 : 512;
    const px = async (n) => {
      const t = await assets.texture(`gfx/tex/${n}.webp`, { srgb: false, flip: false, max: S, mips: false });
      const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(t.image, 0, 0, S, S); const d = x.getImageData(0, 0, S, S).data;
      if (n === 'noise') { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; this.G.uNoise.value = t; }
      else assets.release(t);
      return d;
    };
    return Promise.all(['grime', 'weather', 'noise'].map(px)).then(layers => {
      const data = new Uint8Array(S * S * 4 * 3);
      layers.forEach((d, l) => { for (let y = 0; y < S; y++) data.set(d.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), (l * S + y) * S * 4); });
      const t = new THREE.DataArrayTexture(data, S, S, 3);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(4, this.aniso); t.needsUpdate = true;
      this.G.tWear.value.dispose(); this.G.tWear.value = t;
    }).catch(e => console.warn('gfx: wear maps', e.message));
  }
  texSet(name, S = {}) {
    let s = this.sets.get(name);
    if (s) { this.touch(s); return s; }
    const avg = META.tex[name] || [0.5, 0.5, 0.5, 0.5], decal = name === 'decals';
    const enc = v => Math.round(255 * Math.pow(v, 1 / 2.2));
    const ph = [decal ? solid(0, 0, 0, 0, true) : solid(enc(avg[0]), enc(avg[1]), enc(avg[2]), 255, true), solid(128, 128, Math.round(avg[3] * 255)), S.metalMap ? this.metalH : this.flatH];
    s = { name, S, used: this.gen, ph, a: U(ph[0]), n: U(ph[1]), h: U(ph[2]), own: [], live: false, turn: 0 };
    this.sets.set(name, s);
    this.fill(s);
    return s;
  }
  touch(s) { s.used = this.gen; if (!s.live && !this.dead) this.fill(s); }
  fill(s) {
    const { name, S } = s, decal = name === 'decals', turn = ++s.turn;
    s.live = true;
    const broad = S.hero || S.atlas || ['stone', 'tar', 'ground', 'roof', 'floor', 'plaster', 'paper'].includes(S.kind) || ['tileGreen', 'tileWhite', 'checker', 'terrazzo', 'paneling', 'parquet', 'alienStone', 'alienMetal', 'carpet', 'damask'].includes(name);
    const T = this.T;
    let cmax = decal ? (this.level >= 3 ? 0 : this.level === 2 ? 1536 : 1024) : this.level === 2 && !broad ? 512 : T.tex;
    let nmax = decal ? (this.level >= 3 ? 0 : 768) : this.level < 3 && !S.hero && (S.depth || 0) < 0.008 && !S.metalMap ? Math.min(T.ntex, 256) : T.ntex;
    if (S.hero && this.level >= 3) cmax = nmax = Math.max(cmax, 2048);
    if (S.max) { cmax = Math.min(cmax, S.max); nmax = Math.min(nmax, S.max); }
    const rep = !decal && !S.atlas;
    const put = (u, t) => { if (turn !== s.turn) { assets.release(t); return; } u.value = t; s.own.push(t); };
    const get = F => Promise.all([
      this.load(F.color, { repeat: rep, max: cmax }),
      F.normal ? this.load(F.normal, { repeat: rep, srgb: false, max: nmax }) : null,
      F.height ? this.load(F.height, { repeat: rep, srgb: false, max: nmax }) : null,
    ]);
    let job = get(surfaceFiles(name, S));
    if (S.files && S.like) job = job.catch(e => {
      console.warn('gfx:', e.message, `- ${S.like} stands in`);
      const L = SURFACES[S.like], tex = L.tex || S.like;
      return get(surfaceFiles(tex, L)).then(t => { if (META.tex[tex]) this.remean(s, META.tex[tex]); return t; });
    });
    s.ready = this.track(job.then(([a, n, h]) => {
      if (turn === s.turn && S.measure && needsMeasure(name)) {
        try {
          let r = META.tex[name][3];
          if (n) { const p = pixels(n); r = 0; for (let i = 2; i < p.length; i += 4) r += p[i]; r /= 255 * p.length / 4; }
          measured(name, [...meanColour(pixels(a)), r]); this.remean(s, META.tex[name]);
        } catch { /* keep the guess */ }
      }
      put(s.a, a); if (n) put(s.n, n); if (h) put(s.h, h);
    }).catch(e => console.warn('gfx:', e.message)));
  }
  // Brings the materials of a set of maps in line with a mean learned late.
  remean(s, avg) {
    for (const m of this.all) {
      const spec = this.info.get(m); if (spec?.set !== s || !spec.opts) continue;
      const S = SURFACES[spec.name], u = spec.uniforms, o = spec.opts;
      u.gAvg.value.set(avg[0], avg[1], avg[2]); u.gUI.value.x = avg[3];
      if (!S.plain) { u.gUA.value.w = (o.rough ?? avg[3]) - avg[3]; m.roughness = o.rough ?? avg[3]; }
      spec.albedo = this.albedo(spec.name, o); m.color.copy(spec.albedo);
    }
  }
  empty(s) {
    s.turn++; s.live = false; s.ready = Promise.resolve();
    s.a.value = s.ph[0]; s.n.value = s.ph[1]; s.h.value = s.ph[2];
    s.own.forEach(t => assets.release(t)); s.own = [];
  }
  preload(ids) {
    if (this.simple) return Promise.resolve();
    return Promise.all(ids.map(id => { const k = this.idOf(id); if (!k) return id === 'decals' ? this.texSet('decals').ready : null; const S = SURFACES[k]; return S.glass || S.mirror ? null : this.texSet(S.tex || k, S).ready; }));
  }

  // ---- patching
  // spec: { key, lib, o, uniforms, vpars, vmain, fpars, pre: {chunk: code}, post: {chunk: code}, repl: {chunk: code}, ext: [] }
  install(m, spec) {
    this.info.set(m, spec); this.all.add(m);
    m.defaultAttributeValues = DEFAULTS;
    const self = this;
    let outer = null, later = null;
    const inner = (sh, r) => { const done = self.compile(m, spec, sh, r); if (later) later.push(done); else done(); };
    // Code wrapped around onBeforeCompile afterwards still sees every #include: lighting goes in once it returns.
    const wrapped = function (sh, r) {
      const q = later = [];
      try { outer.call(this, sh, r); } finally { later = null; }
      if (sh.fragmentShader.includes('gP = cameraPosition')) for (const f of q) f(); // unless replaced wholesale
    };
    Object.defineProperty(m, 'onBeforeCompile', { configurable: true, enumerable: true,
      get: () => (outer ? wrapped : inner),
      set: fn => { if (fn === inner) outer = null; else if (fn !== wrapped) outer = fn; } });
    const key = `g${this.level}|${spec.key}|${spec.ext.map(e => e.key).join('|')}`;
    m.customProgramCacheKey = () => (self.seamFor(spec) ? key + '|' + self.seam.key : key);
    m.clone = () => this.cloneOf(m);
    m.addEventListener('dispose', () => this.all.delete(m));
    m.needsUpdate = true;
    return m;
  }
  cloneOf(m, ext) {
    const spec = this.info.get(m);
    const c = new m.constructor().copy(m);
    const uniforms = {};
    for (const k in spec.uniforms) { const u = spec.uniforms[k]; uniforms[k] = spec.sharedU?.has(k) || u.value?.isTexture ? u : U(u.value?.clone ? u.value.clone() : u.value); }
    if (spec.set) this.touch(spec.set);
    return this.install(c, { ...spec, uniforms, ext: ext || spec.ext.slice(), depth: null, dist: null, shared: null });
  }

  compile(m, spec, sh, r) {
    Object.assign(sh.uniforms, this.G, { uReflOwn: this.noOwn }, spec.uniforms);
    const std = !!m.isMeshStandardMaterial, o = spec.o;
    let v = sh.vertexShader, f = sh.fragmentShader;
    const defs = (spec.defs || []).map(d => `#define ${d}\n`).join('');
    v = defs + after(v, 'common', L.COMMON + (spec.vpars || ''));
    if (spec.vmain) v = before(v, 'project_vertex', spec.vmain);
    let pars = L.COMMON + L2.TAA_PARS + L.STATE + this.lp + (spec.fpars || '');
    f = defs + after(f, 'common', pars);
    f = before(f, 'map_fragment', `gP = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
      #ifdef FLAT_SHADED
      gWN = inverseTransformDirection(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), viewMatrix);
      #else
      gWN = inverseTransformDirection(normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), viewMatrix);
      #ifdef FLIP_SIDED
      gWN = -gWN;
      #endif
      #endif`);
    if (std) {
      f = after(f, 'lights_physical_pars_fragment', L.direct(o.sss) + (o.streak ? STREAK : '') + L.indirectPars(o) + (o.rshadow ? SG.reliefShadow(o.rshadow) : ''));
    } else f = after(f, 'lights_pars_begin', 'uniform vec3 uSkyAmb; uniform vec3 uGndAmb; uniform vec4 uRim;');
    for (const k in spec.pre || {}) f = before(f, k, spec.pre[k]);
    for (const k in spec.post || {}) f = after(f, k, spec.post[k]);
    sh.vertexShader = v; sh.fragmentShader = f;
    for (const e of spec.ext) e.fn.call(m, sh, r);
    spec.mat = m;
    return () => this.finish(spec, sh, std, o);
  }
  finish(spec, sh, std, o) {
    let f = sh.fragmentShader;
    for (const k in spec.repl || {}) f = swap(f, k, spec.repl[k]);
    // lighting goes in last, around whatever the extensions left
    const A = this.T.atlas, seam = std && this.seamFor(spec) && this.seamFits(spec.mat, f) ? this.seam : null;
    o = { ...o, ext: this.ext, rig: this.ext && std, fig: !!spec.actor, shade: !!A, bodies: !!A?.body, bake: !!seam, through: !spec.lib || !!o.sss || spec.ext.length > 0 };
    // the cast's own names for skin, eye and hair
    if (o.fig && /\bfloat\s+cSkin\b/.test(f) && /\bcEye\b/.test(f) && /\bcHair\b/.test(f)) o.kinds = 'gSkin = max(gSkin, cSkin); gEye = max(gEye, cEye); gHair = max(gHair, min(cHair, 1.0));\n';
    let more = '';
    if (A) more += L2.shadePars(A.taps, A.search || 0);
    if (seam) { more += seam.pars + '\n'; Object.assign(sh.uniforms, seam.uniforms || {}); }
    if (more) f = f.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, m => `${more}\n${m}`);
    const lb = lightsBegin(this.C, { ...o, std });
    f = swap(f, 'lights_fragment_begin', lb);
    if (std) {
      f = swap(f, 'lights_fragment_maps', THREE.ShaderChunk.lights_fragment_maps.replace(/(clearcoatRadiance|radiance) \+= getIBL\w*Radiance[^;]*;/g, ''));
      f = swap(f, 'lights_fragment_end', L.indirect(o) + inc('lights_fragment_end') + (o.rig ? L.AFTER_RIG : '') + L.AFTER);
    } else {
      f = swap(f, 'lights_fragment_end', `{ vec3 wN = inverseTransformDirection(geometryNormal, viewMatrix); irradiance += mix(uGndAmb, uSkyAmb, wN.y * 0.5 + 0.5) * gAO; }\n${inc('lights_fragment_end')}
        if (gRimK > 0.0) { float fr = 1.0 - saturate(dot(geometryNormal, geometryViewDir)); reflectedLight.indirectDiffuse += uRim.rgb * fr * fr * fr * gRimK * (0.35 + diffuseColor.rgb); }`);
    }
    if (this.R.taa) f = this.temporal(spec, f);
    if (spec.final) f = spec.final(f);
    sh.fragmentShader = f;
  }

  // Cut-out edges spread over frames, and textures sampled a little finer.
  temporal(spec, f) {
    const m = spec.mat, d = m.userData?.dither ?? !!spec.actor;
    if (d && !m.transparent) {
      const wd = (typeof d === 'number' ? d : 0.5).toFixed(3);
      f = swap(f, 'alphatest_fragment', `#ifdef USE_ALPHATEST
      if (G_TAA_ON) { float gqW = ${wd} * max(alphaTest, 0.2); if ((diffuseColor.a - alphaTest) / gqW + 0.5 <= gDither(gl_FragCoord.xy)) discard; }
      else if (diffuseColor.a < alphaTest) discard;
      #endif`);
    }
    f = swap(f, 'alphahash_fragment', `#ifdef USE_ALPHAHASH
    if (diffuseColor.a < (G_TAA_ON ? max(gDither(gl_FragCoord.xy), 1e-4) : getAlphaHashThreshold(vPosition))) discard;
    #endif`);
    const C = THREE.ShaderChunk;
    for (const n of ['map_fragment', 'normal_fragment_maps', 'roughnessmap_fragment', 'emissivemap_fragment']) if (f.includes(inc(n))) f = swap(f, n, C[n].replace(/texture2D\(\s*(\w+),\s*(\w+)\s*\)/g, 'texture( $1, $2, G_LODBIAS )'));
    return f;
  }

  // Shadow-pass twin of an extended material, so that moved vertices cast moved shadows.
  shadowMat(m, dist) {
    const spec = this.info.get(m); if (!spec || !spec.ext.length || spec.noShadowExt) return null;
    const k = dist ? 'dist' : 'depth';
    if (spec[k]) return spec[k];
    const d = dist ? new THREE.MeshDistanceMaterial() : new THREE.MeshDepthMaterial();
    d.defaultAttributeValues = DEFAULTS;
    if (m.defines) d.defines = { ...m.defines };
    const lib = m.isMeshStandardMaterial ? THREE.ShaderLib.physical : m.isMeshPhongMaterial ? THREE.ShaderLib.phong : THREE.ShaderLib.lambert;
    d.onBeforeCompile = (sh, r) => {
      const defs = (spec.defs || []).map(x => `#define ${x}\n`).join('');
      const fake = { ...sh, uniforms: sh.uniforms, shadowPass: true, defines: sh.defines };
      for (const n of ['diffuse', 'opacity', 'emissive', 'roughness', 'metalness', 'map', 'normalMap', 'normalScale', 'mapTransform', 'uvTransform']) if (lib.uniforms[n] && !sh.uniforms[n]) sh.uniforms[n] = U(lib.uniforms[n].value?.clone ? lib.uniforms[n].value.clone() : lib.uniforms[n].value);
      Object.assign(sh.uniforms, this.G, { uReflOwn: this.noOwn }, spec.uniforms);
      let v = defs + after(lib.vertexShader, 'common', L.COMMON + (spec.vpars || ''));
      if (spec.vmain) v = before(v, 'project_vertex', spec.vmain);
      fake.vertexShader = v;
      fake.fragmentShader = defs + after(lib.fragmentShader, 'common', L.COMMON + L2.TAA_PARS + L.STATE + (this.ext ? L2.RIG_PARS : '') + (spec.fpars || ''));
      const f0 = fake.fragmentShader;
      for (const e of spec.ext) e.fn.call(m, fake, r);
      v = fake.vertexShader;
      const end = v.lastIndexOf('}');
      const tail = dist ? '\n{ vec4 gw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ngw = instanceMatrix * gw;\n#endif\ngShadowW = (modelMatrix * gw).xyz; }\n' : '\ngZW = gl_Position.zw;\n';
      v = (dist ? 'varying vec3 gShadowW;\n' : 'varying vec2 gZW;\n') + v.slice(0, end) + tail + v.slice(end);
      sh.vertexShader = v;
      let f = sh.fragmentShader.replace(/vHighPrecisionZW/g, 'gZW').replace(/vWorldPosition/g, 'gShadowW');
      if (spec.shadowClip && fake.fragmentShader !== f0) f = this.clipFragment(fake.fragmentShader, dist, lib);
      sh.fragmentShader = f;
    };
    d.customProgramCacheKey = () => `gd${k}|${m.customProgramCacheKey()}`;
    d.userData.gfxShadow = true;
    m.addEventListener('dispose', () => d.dispose());
    return (spec[k] = d);
  }
  // Keeps an extension's discards in the shadow pass by running its surface code without lighting.
  clipFragment(f, dist) {
    const i = f.indexOf(inc('lights_fragment_begin'));
    const j = f.search(/#include <lights_(physical|lambert|phong)_fragment>/);
    const cut = j > 0 ? j : i;
    let body = f.slice(0, cut);
    body = body.replace(/#include <lights_\w+>/g, '').replace(/#include <(shadowmap_pars_fragment|envmap_physical_pars_fragment|transmission_pars_fragment|lightmap_pars_fragment)>/g, '');
    body = body.replace('ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );', '');
    body = body.replace(/#include <lights_fragment_maps>/, '');
    const head = dist ? 'uniform vec3 referencePosition; uniform float nearDistance; uniform float farDistance; varying vec3 gShadowW;\n' : 'varying vec2 gZW;\n';
    const out = 'gl_FragColor = vec4(1.0);';
    return head + body + `\n${out}\n}`;
  }

  // ---- library materials
  get(id, o = {}) {
    const name = this.idOf(id);
    if (!name) { if (!this.warned?.has(id)) { (this.warned ||= new Set()).add(id); console.warn(`gfx: unknown material "${id}"`); } return this.get('matte', o); }
    const k = name + keyOf(o);
    let m = this.cache.get(k);
    if (m && !o.unique) { const s = this.info.get(m)?.set; if (s) this.touch(s); return m; }
    m = this.make(name, o);
    m.name = name; m.userData.gfx = name; m.userData.lib = name;
    if (!o.unique) { this.cache.set(k, m); this.info.get(m).shared = k; }
    return m;
  }

  // Average linear albedo a material ends up with.
  albedo(name, o = {}) {
    const S = SURFACES[name] || SURFACES.matte, avg = META.tex[S.tex || name] || [0.5, 0.5, 0.5];
    let c;
    if (S.glass) c = new THREE.Color(0.02, 0.02, 0.02);
    else if (S.mirror) c = toColor(o.color ?? 0xd8dcdc);
    else if (o.color !== undefined && o.color !== null) c = toColor(o.color);
    else if (S.base !== undefined) c = toColor(S.base);
    else { c = new THREE.Color(avg[0], avg[1], avg[2]).multiplyScalar(S.gain || 1); if (S.hue) c.setRGB(c.r * S.hue[0], c.g * S.hue[1], c.b * S.hue[2]); }
    if (o.tint !== undefined) c.multiply(toColor(o.tint));
    return c;
  }

  make(name, o) {
    const S = SURFACES[name], K = KINDS[S.kind] || KINDS.chalk, texName = S.tex || name, avg = META.tex[texName] || [0.5, 0.5, 0.5, 0.5];
    const side = sideOf(o.side);
    const alb = this.albedo(name, o);
    const emit = o.emit !== undefined && o.emit !== null && o.emit !== false ? toColor(o.emit === true ? (o.color ?? 0xffffff) : o.emit) : null;
    const emitK = o.emitK ?? 1;
    if (this.simple) return this.makeSimple(name, S, o, alb, emit, emitK, side);
    if (S.glass) return this.makeGlass(o, emit, emitK);

    const T = this.T, mirror = !!S.mirror;
    const set = this.texSet(texName, S);
    const depth = o.pom === false || o.pom === 0 ? 0 : typeof o.pom === 'number' ? o.pom : S.depth || 0;
    const forced = typeof o.pom === 'number' && o.pom > 0;
    const pom = T.steps > 0 && depth > 0 && (depth >= T.pomMinM || (forced && this.level >= 2));
    const clip = pom && (o.clip ?? !!S.clip) && depth >= 0.004;
    const sss = o.sss ?? S.sss ?? 0, trans = o.trans ?? (o.sss !== undefined && !S.sss ? 0 : S.trans ?? 0);
    const recolor = S.plain || (o.color !== undefined && o.color !== null) || S.base !== undefined;
    const scale = o.scale ?? 1, sx = Array.isArray(scale) ? scale[0] : scale, sy = Array.isArray(scale) ? scale[1] : scale;
    const meanR = avg[3];
    const rough = o.rough ?? (S.plain || mirror ? S.rough : meanR);
    let metalMap = S.metalMap ? 1 : 0, metal = S.metalMap ? 1 : S.metal || 0;
    if (o.metal !== undefined) { metal = o.metal; if (!S.own && !S.files && !['rust', 'corrugated', 'alienMetal', 'wallpaper2', 'terrazzo'].includes(name)) metalMap = 0; }
    const wearK = o.wear !== undefined ? (K[3] || 0.5) * o.wear : K[3];
    const grime = o.grime ?? 1;
    let seam = o.seam === undefined ? S.seam : o.seam;
    if (seam === true) seam = S.seam || [1, 1]; else if (typeof seam === 'number') seam = [seam, seam];
    const seamW = seam ? (seam[2] || S.seamW || 0.004) : 0;
    const worn = o.worn ?? S.worn;
    const pool = o.pool ?? S.pool ?? 0;
    const dull = ['cloth', 'ground', 'leaf', 'bark'].includes(S.kind);
    const coat = this.level >= 2 ? (o.coat ?? S.coat ?? 0) : 0;
    const P = { color: alb, roughness: rough, metalness: metal, side };
    if (emit) { P.emissive = emit; P.emissiveIntensity = emitK; }
    if (o.opacity !== undefined && o.opacity < 1) Object.assign(P, { transparent: true, opacity: o.opacity, depthWrite: o.depthWrite ?? false });
    if (o.flat) P.flatShading = true;
    const m = coat ? new THREE.MeshPhysicalMaterial({ ...P, clearcoat: coat, clearcoatRoughness: 0.08 }) : new THREE.MeshStandardMaterial(P);
    const sssCol = S.kind === 'soft' ? [0.9, 0.35, 0.22] : S.kind === 'leaf' ? [0.5, 0.7, 0.2] : [0.6, 0.5, 0.4];
    const v4 = (a, b, c, d) => U(new THREE.Vector4(a, b, c, d));
    const uniforms = {
      gTA: set.a, gTN: set.n, gTH: set.h,
      gUA: v4(1 / (S.m || 1), depth, (o.bump ?? 1) * (S.bump ?? 1), S.plain ? rough : rough - meanR),
      gUB: v4(mirror ? 0.1 * grime : K[1] * Math.min(1.5, 0.4 + grime * 0.6) * (grime === 0 ? 0 : 1), mirror ? 0 : K[2] * grime, wearK, worn !== undefined ? 5 : K[4]),
      gUC: v4(K[0], metalMap, S.plain ? 1 : 0, recolor && !S.plain ? 1 : 0),
      gUD: v4(S.tone ?? 1, S.vary ?? 1, metal, K[5]),
      gUE: v4(seam ? seam[0] : 1, seam ? seam[1] : 1, seamW, pool),
      gUF: v4(o.wet ?? -1, S.rust || 0, sss, trans),
      gUG: v4(o.sheen ?? S.sheen ?? 0, depth > 0.01 || S.depth > 0.01 ? 1 : 0.35, dull ? 0.6 : 1, o.bevel ?? K[6]),
      gUH: v4(o.offset?.[0] || 0, o.offset?.[1] || 0, 1 / sx, 1 / sy),
      gUI: v4(meanR, o.emitTex ?? (emit ? 0.6 : 0), o.rim ?? (S.kind === 'soft' ? 1 : S.kind === 'cloth' || S.kind === 'leaf' ? 0.35 : 0.12), 0),
      gAvg: U(new THREE.Vector3(avg[0], avg[1], avg[2])), gWorn: U(toColor(worn ?? 0x808080)), gSssCol: U(new THREE.Vector3(...sssCol).multiplyScalar(sss * 0.6)),
    };
    const proj = o.proj || o.uv;
    const defs = [];
    if (proj === 'box' || proj === 'object' || proj === 'world' || proj === 'triplanar') defs.push('G_PROJ');
    if (proj === 'world') defs.push('G_WORLD');
    if (o.local ?? S.atlas) defs.push('G_LOCAL');
    const so = { pom, clip, steps: T.steps, reach: T.reachM, weather: T.weather, rshadow: pom && depth >= 0.004 ? T.rshadow : 0, sss: sss > 0 || trans > 0, reflect: this.reflect, streak: pool > 0 };
    if (mirror) uniforms.gUI.value.set(meanR, 0, 0, 1);
    const spec = this.libSpec(so, uniforms, defs);
    spec.set = set; spec.name = name; spec.opts = o; spec.albedo = alb; spec.sharedU = new Set(['gTA', 'gTN', 'gTH']);
    if (o.reflect) { uniforms.uReflOwn = U(1); }
    return this.install(m, spec);
  }

  libSpec(so, uniforms, defs) {
    const key = `L${so.pom ? 'p' : ''}${so.clip ? 'c' : ''}${so.rshadow ? 'r' : ''}${so.sss ? 's' : ''}${so.streak ? 'w' : ''}${so.decal ? 'd' : ''}${defs.join()}`;
    return {
      key, lib: true, o: so, uniforms, defs, ext: [],
      vpars: SG.VERT_PARS, vmain: SG.VERT_MAIN, fpars: SG.PARS + SG.RELIEF_STATE,
      pre: { color_fragment: SG.main(so) + (so.decal ? '' : SG.age(so)) },
      repl: {
        map_fragment: '', color_fragment: '',
        roughnessmap_fragment: 'float roughnessFactor = clamp(sRough, 0.04, 1.0);',
        metalnessmap_fragment: 'float metalnessFactor = saturate(sMetal);',
        normal_fragment_maps: `{ vec2 mn = sMap; float ml = dot(mn, mn); if (ml > 0.96) mn *= 0.98 / sqrt(ml);
          normal = normalize(sT * mn.x + sB * mn.y + normal * sqrt(max(0.04, 1.0 - dot(mn, mn))) + sBevel); }`,
      },
      post: {
        lights_physical_fragment: `material.specularColor *= mix(sSpec, 1.0, metalnessFactor); material.specularF90 *= mix(sSpec * (1.0 - 0.6 * smoothstep(0.5, 0.9, material.roughness)), 1.0, max(metalnessFactor, gWetK));
          #ifdef USE_CLEARCOAT
          material.clearcoat *= sCoat;
          #endif
          gAO *= mix(1.0, sAO, 0.35 + 0.35 * gUG.y); gSheen = gUG.x; gRimK = gUI.z; gGloss = gUI.w;
          ${so.sss ? 'gSSS = gSssCol; gTrans = gUF.w;' : ''}`,
      },
    };
  }

  makeSimple(name, S, o, alb, emit, emitK, side) {
    let m;
    if (S.glass) m = new THREE.MeshLambertMaterial({ color: o.color ?? 0x8899aa, transparent: true, opacity: o.opacity ?? 0.2, depthWrite: false, side: THREE.DoubleSide });
    else {
      const c = alb.clone(); if (S.metalMap || S.metal || S.mirror) c.lerp(new THREE.Color(0.3, 0.3, 0.3), 0.3).multiplyScalar(0.8);
      m = new THREE.MeshLambertMaterial({ color: c, side });
      if (o.opacity !== undefined && o.opacity < 1) Object.assign(m, { transparent: true, opacity: o.opacity });
    }
    if (emit) { m.emissive.copy(emit); m.emissiveIntensity = emitK; }
    return this.install(m, { key: 'M', lib: true, o: {}, uniforms: {}, ext: [], name, opts: o, albedo: alb,
      vpars: '#if !defined(USE_COLOR) && !defined(USE_COLOR_ALPHA)\nattribute vec3 color;\n#endif\nvarying vec3 vGCol;', vmain: 'vGCol = color;\n#ifdef USE_INSTANCING_COLOR\nvGCol *= instanceColor;\n#endif',
      fpars: 'varying vec3 vGCol;', repl: { color_fragment: 'diffuseColor.rgb *= vGCol;' } });
  }

  makeGlass(o, emit, emitK) {
    const tint = toColor(o.color ?? 0x0c1010), body = o.opacity ?? 0.08;
    const m = new THREE.MeshStandardMaterial({ color: tint.clone().multiplyScalar(o.color !== undefined ? 0.25 : 1), roughness: o.rough ?? 0.05, metalness: 0, transparent: true, depthWrite: false, side: o.side !== undefined ? sideOf(o.side) : THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, forceSinglePass: true });
    if (emit) { m.emissive.copy(emit); m.emissiveIntensity = emitK; }
    m.userData.noShadow = true;
    return this.install(m, { key: 'glass', lib: true, o: { reflect: this.reflect }, ext: [], name: 'glass', opts: o, albedo: new THREE.Color(0.02, 0.02, 0.02), defs: ['G_FOG_ADD'],
      uniforms: { gGlass: U(new THREE.Vector3(body, o.grime ?? 1, o.rough ?? 0.05)) },
      fpars: 'uniform vec3 gGlass; uniform mediump sampler2DArray tWear;',
      repl: { roughnessmap_fragment: `vec3 cg = texture(tWear, vec3((gP.xy + gP.zy) * 0.9, 0.0)).rgb;
        float roughnessFactor = gGlass.z + (smoothstep(0.5, 1.0, cg.r) * 0.12 + cg.g * 0.08) * gGlass.y;` },
      final: f => f.replace(inc('opaque_fragment'), `{ float F = 0.04 + 0.96 * pow(1.0 - saturate(dot(normal, geometryViewDir)), 5.0);
        float a = clamp(F + gGlass.x + smoothstep(0.6, 1.0, cg.r) * 0.05 * gGlass.y, 0.0, 1.0);
        gl_FragColor = vec4(totalSpecular + totalEmissiveRadiance + totalDiffuse * (0.3 + gGlass.x * 2.0), a); }`) });
  }

  // Unlit emissive for bulbs and neon.
  glow(color, k = 2, o = {}) {
    if (k && typeof k === 'object') { o = k; k = o.k ?? o.intensity ?? 2; }
    const c = toColor(color ?? 0xffffff), key = `glow${c.getHexString()}|${k}|${keyOf(o)}`;
    if (o.shared && this.cache.has(key)) return this.cache.get(key);
    const m = new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(this.simple ? Math.min(k, 1.5) : k), side: sideOf(o.side), fog: o.fog ?? true });
    if (o.map) m.map = o.map;
    if (o.opacity !== undefined && o.opacity < 1) Object.assign(m, { transparent: true, opacity: o.opacity, depthWrite: false });
    if (o.additive) Object.assign(m, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    if (o.vertexColors) m.vertexColors = true;
    m.userData.glow = true; m.userData.noShadow = true; m.name = 'glow';
    this.link(m);
    if (o.shared) this.cache.set(key, m);
    return m;
  }

  // Gives a foreign material the shared fog (and nothing else).
  link(m) {
    if (!m || this.info.has(m) || m.isRawShaderMaterial) return m;
    const G = this.G, fu = { gFogX: G.gFogX, gFogSun: G.gFogSun, gFogDir: G.gFogDir };
    if (m.isShaderMaterial) {
      if (m.fog && m.uniforms) Object.assign(m.uniforms, fu);
      if (m.uniforms) { const src = m.fragmentShader + m.vertexShader; for (const k of ['uTaa', 'uRig']) if (!m.uniforms[k] && src.includes(k)) m.uniforms[k] = G[k]; }
      this.info.set(m, { foreign: true, ext: [] }); return m;
    }
    const prev = m.onBeforeCompile, own = prev !== THREE.Material.prototype.onBeforeCompile;
    const k0 = m.customProgramCacheKey();
    const add = m.blending === THREE.AdditiveBlending;
    m.onBeforeCompile = function (s, r) { Object.assign(s.uniforms, fu); if (add) s.fragmentShader = '#define G_FOG_ADD\n' + s.fragmentShader; if (own) { prev.call(this, s, r); s.uniforms.uTaa ||= G.uTaa; s.uniforms.uRig ||= G.uRig; } };
    m.customProgramCacheKey = () => `gf${add ? 'a' : ''}|${k0}`;
    this.info.set(m, { foreign: true, ext: [] });
    m.needsUpdate = true;
    return m;
  }

  // ---- decals
  decalMat(o = {}) {
    const key = 'decal' + keyOf(o);
    if (this.cache.has(key)) return this.cache.get(key);
    const set = this.texSet('decals');
    const m = new THREE.MeshStandardMaterial({ color: toColor(o.color ?? 0xffffff), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, opacity: 1 });
    if (o.emit) { m.emissive = toColor(o.emit); m.emissiveIntensity = o.emitK ?? 1; }
    const v4 = (a, b, c, d) => U(new THREE.Vector4(a, b, c, d));
    const uniforms = { gTA: set.a, gTN: set.n, gTH: set.h, gUA: v4(1, 0, 1, o.rough ?? 0), gUB: v4(0, 0, 0, 0), gUC: v4(0, 1, 0, 0), gUD: v4(1, 1, 1, 0), gUE: v4(1, 1, 0, 0), gUF: v4(-1, 0, 0, 0),
      gUG: v4(0, 0.3, o.wet ? 1 : 0.7, 0), gUH: v4(0, 0, 1, 1), gUI: v4(0.5, 0, 0, 0), gAvg: U(new THREE.Vector3(0.5, 0.5, 0.5)), gWorn: U(new THREE.Color()), gSssCol: U(new THREE.Vector3()) };
    const spec = this.libSpec({ decal: true, reflect: o.wet ? this.reflect : 0, streak: !!o.wet }, uniforms, []);
    spec.set = set; spec.sharedU = new Set(['gTA', 'gTN', 'gTH']); spec.name = 'decal';
    this.install(m, spec); m.userData.noShadow = true; m.userData.decal = true;
    this.cache.set(key, m);
    return m;
  }

  // ---- adopted materials keep their own maps
  adoptMat(m, o = {}, ctx = {}) {
    if (!m) return m;
    const have = this.info.get(m);
    if (have) return m;
    if (m.userData?.gfx === false || m.userData?.raw) return this.link(m);
    if (!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) return this.link(m);
    const ud = m.userData || {};
    if ((o.custom || o.fx) && o.kind === undefined && !ud.finish) o = { kind: 'none', rim: 0, reserve: o.custom ? 6 : 2, ...o };
    const fin = { ...(typeof ud.finish === 'string' ? { kind: ud.finish } : ud.finish || {}), ...(typeof o.finish === 'string' ? { kind: o.finish } : o.finish || {}) };
    for (const k of ['kind', 'wear', 'grime', 'sss', 'rim', 'wet', 'sheen', 'trans', 'fill']) if (o[k] !== undefined) fin[k] = o[k];
    let kind = fin.kind; kind = KINDS[kind] || kind === 'none' ? kind : KIND_ALIAS[kind] || guessKind(m, ctx);
    const actor = !!(o.actor || ctx.skinned || fin.actor || ['character', 'actor', 'skin', 'hair'].includes(fin.kind));
    const K = KINDS[kind] || [0, 0, 0, 0, 0, 0.3, 0];
    const prev = m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ? m.onBeforeCompile : null;
    const ext = prev ? [{ key: 'own:' + m.customProgramCacheKey(), fn: prev }] : [];
    const rim = fin.rim ?? (actor ? 1 : kind === 'soft' ? 0.8 : kind === 'cloth' || kind === 'leaf' ? 0.3 : 0.1);
    const fill = fin.fill ?? (actor ? 1 : 0);
    if (!m.isMeshStandardMaterial) {
      return this.install(m, { key: `A${rim}${fill}`, o: {}, uniforms: {}, ext, noShadowExt: true, pre: { lights_fragment_begin: `gRimK = ${rim.toFixed(2)};` } });
    }
    const sss = fin.sss ?? (kind === 'soft' ? 0.8 : kind === 'leaf' ? 0.4 : 0);
    const trans = fin.trans ?? (kind === 'leaf' ? 0.4 : fin.kind === 'hair' ? 0.2 : 0);
    const sheen = fin.sheen ?? (kind === 'cloth' && !m.sheen ? 0.4 : 0);
    const maps = MAPS.filter(k => m[k]).length;
    const budget = this.maxUnits - maps - (2 + 1 + 1 + (this.T.atlas ? 1 : 0)) - (o.reserve || 0);
    const grime = this.simple || kind === 'none' ? 0 : (fin.grime ?? (actor ? 0 : 0.6));
    const wear = this.simple || kind === 'none' ? 0 : (fin.wear ?? (actor ? 0 : 0.6));
    const useWear = !this.simple && budget > 1 && (grime > 0 || wear > 0 || fin.wet);
    const pomO = typeof (o.pom ?? ud.pom) === 'number' ? { depth: o.pom ?? ud.pom } : (o.pom ?? ud.pom);
    const pom = !this.simple && pomO && pomO.depth > 0 && (m.normalMap || pomO.map) && this.T.steps > 0 && (m.map || m.normalMap);
    const reflect = this.reflect && budget > 2 && !actor && !o.lite ? this.reflect : 0;
    const so = { sss: !this.simple && (sss > 0 || trans > 0), reflect, streak: false, rshadow: 0 };
    const sssCol = kind === 'soft' ? (fin.sssColor ? toColor(fin.sssColor).toArray() : [0.9, 0.32, 0.2]) : kind === 'leaf' ? [0.5, 0.7, 0.2] : [0.6, 0.5, 0.4];
    const uniforms = { gFin: U(new THREE.Vector4(K[1] * grime, K[2] * grime, K[3] * wear, K[4])), gFin2: U(new THREE.Vector4(rim, fill, sheen, fin.wet ?? (actor ? 0 : -1))),
      gFin3: U(new THREE.Vector4(K[5], trans, K[0], pom ? pomO.depth : 0)), gSssCol: U(new THREE.Vector3(...sssCol).multiplyScalar(sss * 0.6)) };
    let fpars = 'uniform vec4 gFin, gFin2, gFin3; uniform vec3 gSssCol;' + (useWear ? 'uniform mediump sampler2DArray tWear;' : '');
    const pre = {}, post = {}, repl = {};
    let vpars = '', vmain = '';
    const edges = useWear && ctx.edges;
    if (edges) { vpars = 'attribute vec4 edge; varying vec4 vEdge;'; vmain = 'vEdge = edge;'; fpars += 'varying vec4 vEdge;'; }
    let pomKey = '';
    if (pom) {
      const src = pomO.map ? 'tPomH' : 'normalMap', ch = pomO.channel || (pomO.map ? 'r' : 'b');
      if (pomO.map) { uniforms.tPomH = U(pomO.map); fpars += 'uniform sampler2D tPomH;'; }
      const uvn = m.normalMap ? 'vNormalMapUv' : 'vMapUv';
      const steps = Math.min(this.T.steps, 16);
      pomKey = `p${src}${ch}${pomO.invert ? 'i' : ''}`;
      fpars += `vec2 gPomOff = vec2(0.0);\n#define G_H(q) (${pomO.invert ? '' : '1.0 - '}textureGrad(${src}, q, pgx, pgy).${ch})`;
      pre.map_fragment = `{
        vec2 p0 = ${uvn}, pgx = dFdx(p0), pgy = dFdy(p0); vec3 sP = -vViewPosition; float sDist = length(sP); vec3 sV = -sP / sDist; vec3 sN = normalize(vNormal);
        float D = gFin3.w * (1.0 - smoothstep(${(this.T.reachM * 0.6).toFixed(1)}, ${this.T.reachM.toFixed(1)}, sDist)) * uOn.x;
        if (D > 0.0005) {
          vec3 dpx = dFdx(sP), dpy = dFdy(sP), r1 = cross(dpy, sN), r2 = cross(sN, dpx); float det = dot(dpx, r1); det = abs(det) < 1e-14 ? 1e-14 : det;
          vec3 gu = (r1 * pgx.x + r2 * pgy.x) / det, gv = (r1 * pgx.y + r2 * pgy.y) / det; vec2 gs = max(vec2(length(gu), length(gv)), vec2(1e-6));
          float cv = max(dot(sN, sV), 0.0); vec2 slope = -vec2(dot(sV, gu / gs.x), dot(sV, gv / gs.y)) / max(cv, 0.25) * gs;
          float st = D / ${steps}.0, d = 0.0, prev = 0.0, gap = 1.0;
          for (int i = 0; i <= ${steps}; i++) { float h = G_H(p0 + slope * d) * D; if (d >= h) { d = mix(prev, d, i == 0 ? 1.0 : gap / max(gap + d - h, 1e-6)); break; } gap = h - d; prev = d; d += st; }
          gPomOff = slope * min(d, D);
        } }`;
      const C = THREE.ShaderChunk, fix = n => C[n].replace(/\bv(\w+)Uv\b/g, '(v$1Uv + gPomOff)');
      for (const n of ['map_fragment', 'roughnessmap_fragment', 'metalnessmap_fragment', 'emissivemap_fragment', 'aomap_fragment', 'alphamap_fragment']) repl[n] = fix(n);
      repl.normal_fragment_maps = pomO.map || ch !== 'b' ? fix('normal_fragment_maps') : `{ vec3 mapN; mapN.xy = texture2D(normalMap, vNormalMapUv + gPomOff).xy * 2.0 - 1.0; mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy))); mapN.xy *= normalScale; normal = normalize(tbn * mapN); }`;
    }
    // self-lit pictures and signs drawn straight into the scene: keep them from glaring
    const pic = !!(o.auto && m.emissiveMap && !m.userData?.finish && !prev);
    if (pic) post.emissivemap_fragment = 'totalEmissiveRadiance *= uOn2.w > 0.0 ? uOn2.w * min(1.0, 1.5 * uOn2.z + 0.25) : 1.0;';
    let fin3 = `gRimK = gFin2.x; gFill = gFin2.y; gSheen = gFin2.z; ${so.sss ? 'gSSS = gSssCol; gTrans = gFin3.y;' : ''}`;
    if (useWear) fin3 = `{
      vec3 an = abs(gWN); vec2 wUV = an.y > 0.7 ? gP.xz : vec2(gP.x + gP.z, gP.y);
      ${actor ? '#ifdef USE_MAP\nwUV = vMapUv * 2.0;\n#endif' : ''}
      vec3 gr = texture(tWear, vec3(wUV * 0.9, 0.0)).rgb, we = texture(tWear, vec3(wUV * 0.23, 1.0)).rgb;
      float on = uOn.z, imp = gFin.x * on, wx = gFin.y * (0.35 + uWear.x) * mix(1.0, 0.55, uWear.y) * on;
      roughnessFactor += ((gr.r - 0.5) * 0.2 + gr.g * 0.1) * imp;
      float up = smoothstep(0.5, 0.9, gWN.y);
      float g = saturate(smoothstep(0.55, 0.9, we.g) * wx * 0.5 + smoothstep(0.5, 0.85, we.r) * (1.0 - up) * wx * 0.4 * (1.0 - uWear.y));
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.58, 0.5), g); roughnessFactor = mix(roughnessFactor, 0.95, g * 0.4);
      float dust = up * imp * smoothstep(0.5, 0.9, gr.r * 0.6 + we.b * 0.5) * uWear.x * uWear.y;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.28, 0.25), dust * 0.3); roughnessFactor = mix(roughnessFactor, 0.9, dust * 0.5);
      ${edges ? `if (vEdge.x + vEdge.y + vEdge.z > 0.0 && vEdge.x >= 0.0) { float ed = min(min(vEdge.x, vEdge.y), min(vEdge.z, vEdge.w));
        float w = gFin.z * on * smoothstep(0.0, 0.3, (1.0 - ed / 0.012) - (1.0 - gr.b) * 1.1);
        if (gFin.w > 1.5 && gFin.w < 2.5) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5), w * 0.8); metalnessFactor = mix(metalnessFactor, 1.0, w); roughnessFactor = mix(roughnessFactor, 0.35, w); }
        else diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.4 + 0.03, w * 0.7); }` : `float curv = length(fwidth(nonPerturbedNormal)) / max(length(fwidth(vViewPosition)), 1e-5);
      float w = gFin.z * on * smoothstep(25.0, 80.0, curv) * smoothstep(0.4, 0.7, gr.b) * 0.6;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + 0.03, w);`}
      float wet = gFin2.w >= 0.0 ? gFin2.w : uWet;
      if (wet > 0.0) { float w = wet * ${actor ? '(0.75 + 0.25 * we.r)' : '(0.4 + 0.5 * up)'}; diffuseColor.rgb *= 1.0 - gFin3.x * w * (1.0 - metalnessFactor); roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.25), w * 0.75); }
      roughnessFactor = clamp(roughnessFactor, 0.04, 1.0);
    }` + fin3;
    else if (fin.wet) fin3 = `diffuseColor.rgb *= 1.0 - gFin3.x * gFin2.w; roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.25), gFin2.w * 0.75);` + fin3;
    const spec = { key: `A${useWear ? 'w' : ''}${edges ? 'e' : ''}${actor ? 'a' : ''}${so.sss ? 's' : ''}${reflect}${pomKey}${!useWear && fin.wet ? 'W' : ''}${pic ? 'P' : ''}`, o: so, uniforms, ext, vpars, vmain, fpars, pre, post, repl, noShadowExt: true, adopted: true, actor };
    spec.repl.lights_physical_fragment = fin3 + '\n' + inc('lights_physical_fragment');
    return this.install(m, spec);
  }

  // ---- user extensions
  extend(m, key, fn, o = {}) {
    if (typeof m === 'string') m = this.get(m);
    if (typeof fn === 'object' && fn) { o = fn; fn = o.fn || o.compile || (() => {}); }
    let spec = this.info.get(m);
    const e = { key: String(key), fn };
    let out;
    if (spec?.lib && this.simple) { // extensions expect the full set of standard chunks
      const ck = `${m.uuid}+${key}`;
      if (o.cache && this.cache.has(ck)) return this.cache.get(ck);
      out = new THREE.MeshStandardMaterial({ color: m.color, emissive: m.emissive, emissiveIntensity: m.emissiveIntensity, roughness: 0.8, side: m.side, transparent: m.transparent, opacity: m.opacity });
      out.name = m.name; out.userData = { ...m.userData };
      this.install(out, { ...spec, key: 'MS', ext: [...spec.ext, e], shared: null });
      if (o.cache) this.cache.set(ck, out);
    } else if (spec?.lib && (o.inPlace ?? !spec.shared) && !o.cache) {
      out = this.install(m, { ...spec, ext: [...spec.ext, e], depth: null, dist: null, shared: null });
    } else if (spec?.lib) {
      const ck = `${m.uuid}+${key}`;
      if (o.cache && this.cache.has(ck)) return this.cache.get(ck);
      out = this.cloneOf(m, [...spec.ext, e]);
      if (o.cache) this.cache.set(ck, out);
    } else if (spec && !spec.foreign) {
      out = o.clone ? this.cloneOf(m, [...spec.ext, e]) : this.install(m, { ...spec, ext: [...spec.ext, e], depth: null, dist: null });
    } else if (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) {
      if (spec?.foreign) return m;
      out = this.adoptMat(o.clone ? m.clone() : m, { kind: 'none', rim: 0, reserve: 6, ...o });
      const s2 = this.info.get(out);
      this.install(out, { ...s2, ext: [...s2.ext, e] });
    } else {
      const prev = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { prev.call(m, s, r); fn.call(m, s, r); }; m.customProgramCacheKey = () => String(key); m.needsUpdate = true; return m;
    }
    const s3 = this.info.get(out);
    s3.noShadowExt = o.shadow === false; s3.shadowClip = !!o.shadowClip;
    if (o.bake !== undefined) s3.bake = o.bake;
    if (o.actor !== undefined && !s3.lib) s3.actor = !!o.actor;
    if (o.uniforms) Object.assign(s3.uniforms, o.uniforms);
    out.userData.ext = key;
    this.anyExt = true;
    return out;
  }

  // Frees the maps of surfaces no recent set has drawn with. Materials held elsewhere stay valid
  // and fetch their maps again when next drawn.
  trim(keep = 1) {
    for (const [n, s] of this.sets) if (s.live && s.used <= this.gen - keep && n !== 'decals') this.empty(s);
  }
  dispose() {
    this.dead = true; this.unwatch();
    for (const s of this.sets.values()) { this.empty(s); s.ph[0].dispose(); s.ph[1].dispose(); }
    for (const m of [...this.all, ...this.cache.values()]) m.dispose();
    this.sets.clear(); this.cache.clear();
    [this.flatN, this.flatH, this.metalH, this.G.tWear.value, this.G.uNoise.value].forEach(t => t && assets.release(t));
  }
}

function guessKind(m, ctx) {
  const n = (m.name || '').toLowerCase();
  if (/skin|face|head|body|flesh|hand/.test(n) && ctx.skinned) return 'soft';
  if (/skin|flesh/.test(n)) return 'soft';
  if (/hair|brow|lash/.test(n)) return 'cloth';
  if (/eye|teeth|cornea/.test(n)) return 'none';
  if (/glass|lens/.test(n)) return 'glass';
  if (/leaf|leaves|foliage|plant/.test(n)) return 'leaf';
  if (/brass|gold|copper|bronze|chrome/.test(n)) return 'gilt';
  if (/metal|iron|steel/.test(n)) return 'metal';
  if (/wood|oak|walnut|mahog/.test(n)) return 'wood';
  if (/leather/.test(n)) return 'leather';
  if (/cloth|fabric|wool|coat|cloth|velvet|shirt|suit|dress|hat/.test(n)) return 'cloth';
  if (/stone|brick|concrete/.test(n)) return 'stone';
  if (/paper|book|page/.test(n)) return 'paper';
  if (/porcelain|ceramic|china|tile|marble/.test(n)) return 'glaze';
  if (ctx.skinned) return 'cloth';
  if (m.metalness > 0.5 && !m.metalnessMap) return 'metal';
  return 'chalk';
}

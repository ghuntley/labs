// Shared PBR material library.
import * as THREE from '../vendor/three.module.min.js';
import { TEX } from './texmanifest.js';
import { MATLIB, resolveMaterial } from './matlib.js';
import { COMMON } from './shaders.js';
import * as S from './matshader.js';
import * as X from './specialshader.js';

const FACADES = [
  // bay w, storey h, window w, window h, depth
  [3.0, 3.6, 0.72, 0.55, 5], [1.6, 3.8, 0.96, 0.78, 6], [2.6, 3.3, 0.46, 0.56, 4], [3.2, 4.0, 0.42, 0.6, 4.5], [3, 3, 1, 1, 4],
];
const SCREEN_MODES = { text: 0, noise: 1, static: 1, bars: 2, code: 3, flat: 4, map: 5 };
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const col = v => (v && v.isColor ? v.clone() : Array.isArray(v) ? new THREE.Color().setRGB(v[0], v[1], v[2], THREE.SRGBColorSpace) : new THREE.Color(v));

const to8 = v => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));

export function createMaterials(R) {
  const cache = new Map(), sets = new Map(), pending = new Set();
  // Placeholders carry the same filtering as real maps so they share driver variants.
  const stand = (r, g, b, srgb) => {
    const d = new Uint8Array(16); for (let i = 0; i < 16; i += 4) d.set([r, g, b, 255], i);
    const t = new THREE.DataTexture(d, 2, 2); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.anisotropy = Math.min(R.q.aniso, R.renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
  };
  const flatN = stand(128, 128, 128), white = stand(255, 255, 255, true), flatO = stand(255, 128, 0);

  async function loadTex(path, srgb) {
    const t = await R.assets.texture(path, { srgb, repeat: true, aniso: R.q.aniso });
    t.anisotropy = Math.min(R.q.aniso, R.renderer.capabilities.getMaxAnisotropy());
    const max = R.q.texSize, img = t.image;
    let size = img && img.width > max && max <= 512 ? max : img?.width || 0;
    // software rasterisers build a new shader variant for each mix of power-of-two and other sizes
    if (R.software && size & (size - 1)) size = THREE.MathUtils.floorPowerOfTwo(size);
    if (img && size !== img.width) {
      const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size });
      c.getContext('2d').drawImage(img, 0, 0, size, size);
      const s = new THREE.Texture(c);
      Object.assign(s, { colorSpace: t.colorSpace, wrapS: t.wrapS, wrapT: t.wrapT, anisotropy: t.anisotropy, flipY: t.flipY });
      s.needsUpdate = true; t.dispose(); return s;
    }
    return t;
  }

  function texSet(key) {
    if (!key || !TEX[key]) return null;
    let s = sets.get(key);
    if (s) return s;
    const info = TEX[key], lowQ = R.q.detail === 0;
    s = { key, info, users: [], maps: {}, ready: false };
    s.maps.c = info.maps.includes('c') ? stand(to8(info.avg[0]), to8(info.avg[1]), to8(info.avg[2]), true) : white;
    s.maps.n = info.maps.includes('n') ? flatN : null;
    s.maps.o = info.maps.includes('o') ? stand(255, Math.round(info.rough * 255), Math.round(info.metal * 255)) : null;
    sets.set(key, s);
    const want = [...info.maps].filter(m => !(lowQ && m !== 'c' && info.maps.includes('c')));
    const p = Promise.all(want.map(m => loadTex(`assets/gfx/tex/${key}_${m}.webp`, m === 'c').then(t => { t.repeat.set(1 / info.size, 1 / info.size); s.maps[m] = t; }).catch(e => console.warn('gfx: texture', key, m, e?.message || e))))
      .then(() => { s.ready = true; for (const u of s.users) bind(u, s); s.users.length = 0; pending.delete(p); });
    s.promise = p; pending.add(p);
    return s;
  }
  function bind(m, s) {
    const cfg = m.userData.mx;
    if (cfg.c && !cfg.userMap) m.map = s.maps.c;
    if (cfg.n) m.normalMap = s.maps.n;
    if (cfg.o) m.roughnessMap = s.maps.o;
  }

  function material(id, p = {}) {
    p = p || {};
    const rid = resolveMaterial(id) || 'concrete';
    const userMap = p.map && p.map.isTexture ? p.map : null;
    const key = rid + JSON.stringify(p, (k, v) => (v && v.isTexture ? 'tex:' + v.uuid : v && v.isColor ? v.getHex() : v));
    if (!p.unique && cache.has(key)) return cache.get(key);
    const m = build(rid, p, userMap);
    if (!p.unique) cache.set(key, m);
    return m;
  }

  function build(id, p, userMap) {
    const d = MATLIB[id], kind = d.kind || 'std';
    const info = d.tex ? TEX[d.tex] : null;
    const lowQ = R.q.detail === 0;
    const m = new THREE.MeshStandardMaterial();
    m.name = 'lib_' + id;
    const tint = p.tint ?? p.color;
    const base = tint !== undefined ? col(tint) : d.color ? col(d.color) : null;
    const P = new Array(48).fill(0);
    const put = (i, a = 0, b = 0, c = 0, e = 0) => { P[i * 4] = a; P[i * 4 + 1] = b; P[i * 4 + 2] = c; P[i * 4 + 3] = e; };
    const avg = info ? info.avg : [1, 1, 1];
    const hasC = !!info && info.maps.includes('c'), hasN = !!info && info.maps.includes('n') && (!lowQ || !hasC), hasO = !!info && info.maps.includes('o') && !lowQ;

    // uv scale
    const size = (info ? info.size : 1) * (p.scale ?? 1);
    let su = 1 / size, sv = 1 / size;
    if (p.repeat !== undefined) { const r = Array.isArray(p.repeat) ? p.repeat : [p.repeat, p.repeat]; su = r[0]; sv = r[1]; }
    const flip = p.flipV ? -1 : 1;
    put(0, su, sv, flip, (info?.nk ?? 1) * (d.bump ?? 1) * (p.bump ?? p.normal ?? 1));

    // colour: `tint`/`color` is the resulting mean albedo
    let desat = 0;
    if (kind === 'std' || kind === 'facade' || kind === 'mirror') {
      if (base && hasC) {
        desat = d.color && tint === undefined ? 1 : (p.keepHue ? 0 : 0.85);
        const l = lum(avg), ref = avg.map(a => a + (l - a) * desat);
        m.color.setRGB(base.r / Math.max(ref[0], 1e-3), base.g / Math.max(ref[1], 1e-3), base.b / Math.max(ref[2], 1e-3));
      } else if (base) m.color.copy(base);
      if (p.mul !== undefined) m.color.multiply(col(p.mul));
    } else if (base) m.color.copy(base);
    put(1, avg[0], avg[1], avg[2], desat);

    const rMean = info ? info.rough : 0.6;
    const rough = p.rough ?? p.roughness ?? d.rough ?? rMean;
    const rvar = d.rvar ?? (p.rough !== undefined || d.rough !== undefined ? Math.min(1, 0.4 + rough) : 1);
    const metal = p.metal ?? p.metalness ?? d.metal ?? -1;
    put(2, rough, rMean, rvar, metal);
    // Public fields carry the real averages so other systems can read them.
    m.roughness = rough; m.metalness = metal >= 0 ? metal : info?.metal ?? 0;
    if (!hasO && metal < 0) P[11] = info ? info.metal : 0;

    const grime = p.grime ?? d.grime ?? 0, wet = p.wet ?? d.wet ?? 0, wear = p.wear ?? d.wear ?? 0;
    put(3, p.macro ?? d.macro ?? 0, grime, wet, wear);
    const meanC = base ? base : new THREE.Color(avg[0], avg[1], avg[2]);
    const wc = d.wearColor ? col(d.wearColor) : meanC.clone().lerp(new THREE.Color(0.6, 0.58, 0.55), 0.35);
    put(4, wc.r, wc.g, wc.b, d.wearMetal ?? 0);
    put(5, d.porous ?? 1, p.sheen ?? d.sheen ?? 0, p.glow ?? d.glow ?? 0, p.sss ?? d.sss ?? 0);
    const off = p.offset || [0, 0];
    const outdoorish = !['carpet', 'fabric', 'paper', 'flesh'].includes(d.surf);
    put(9, off[0], off[1], p.rot ?? p.rotation ?? 0, p.wettable ?? (kind === 'std' && outdoorish ? 1 : 0));
    put(8, info?.metal ?? 0, 0, p.puddles ?? 0, p.vbake ?? 1);

    const cfg = { id, kind, c: hasC, n: hasN, o: hasO, P, surf: d.surf, avg: [meanC.r, meanC.g, meanC.b], rough, metal: metal >= 0 ? metal : info?.metal ?? 0 };
    cfg.anti = p.anti ?? d.anti ?? 0;
    cfg.world = p.uv === 'world' || p.world === true || p.triplanar === true;
    cfg.keepUv = p.repeat !== undefined || p.uv === 'mesh' || !!p.flipV || kind === 'screen';
    cfg.rot = !!(p.rot ?? p.rotation);
    cfg.glossy = rough < 0.45 || wet > 0.3 || !!d.refl || kind === 'facade' || kind === 'glass' || kind === 'water' || (kind === 'std' && outdoorish);
    cfg.refl = p.reflect ?? d.refl ?? (wet > 0.5 ? 1 : 0);
    cfg.wet = wet; cfg.wettable = P[39];
    if (P[23] > 0) cfg.sss = 1;
    if (p.vbake) cfg.vbake = 1;
    if (p.masks) cfg.masks = 1;

    const emit = p.emit ?? p.emissive;
    const emitK = p.emit_k ?? p.emitK ?? p.intensity ?? p.emissiveIntensity;

    if (kind === 'facade') {
      const F = FACADES[d.style], k = p.scale ?? 1;
      const bay = p.bay || [F[0] * k, F[1] * k], win = p.window || [F[2], F[3]];
      put(6, bay[0], bay[1], win[0], win[1]);
      put(7, p.lit ?? -1, p.glowK ?? emitK ?? 1, p.seed ?? 0, p.depth ?? F[4]);
      P[0] = P[1] = 1 / ((info ? info.size : 1)); P[22] = 0;
      if (d.style === 3) { P[0] = P[1] = 1 / 4; }
      cfg.style = d.style; cfg.anti = 0;
      if (d.style === 4) { cfg.n = cfg.o = false; P[11] = 0; P[10] = 0; P[3] = 0; m.metalness = 0; }
      P[42] = d.style;
    } else if (kind === 'glass') {
      put(6, p.dirt ?? d.dirt, p.opacity ?? d.opacity, 0, 0);
      m.transparent = true; m.depthWrite = false; m.side = THREE.DoubleSide; m.forceSinglePass = true;
      m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
      m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
      cfg.noShadow = true;
      if (!hasO) P[9] = 0.3;
    } else if (kind === 'emissive') {
      const e = col(emit ?? tint ?? d.color);
      m.color.setRGB(0.02, 0.02, 0.02); m.emissive.copy(e); m.emissiveIntensity = emitK ?? d.emitK;
      put(2, 0.5, 0.5, 0, 0); m.roughness = 0.5; m.metalness = 0; cfg.emit = [e.r * m.emissiveIntensity, e.g * m.emissiveIntensity, e.b * m.emissiveIntensity]; cfg.noShadow = true; cfg.glossy = false;
    } else if (kind === 'screen') {
      const mode = userMap ? 5 : SCREEN_MODES[p.mode ?? p.screen ?? 'text'] ?? 0;
      const e = col(emit ?? tint ?? (userMap || mode === 2 || mode === 3 ? '#ffffff' : d.color));
      m.emissive.copy(e); m.emissiveIntensity = emitK ?? (userMap ? 1.5 : d.emitK);
      put(6, mode, p.scroll ?? 0.5, 0, p.seed ?? 0);
      cfg.fit = p.fit ?? true; P[42] = cfg.fit ? 1 : 0; cfg.emit = [e.r, e.g, e.b].map(v => v * m.emissiveIntensity * 0.3);
      if (userMap) { m.map = userMap; cfg.userMap = true; cfg.c = true; }
      if (!cfg.fit && p.repeat === undefined) { P[0] = 1 / (0.4 * (p.scale ?? 1)); P[1] = P[0]; }
    } else if (kind === 'water') {
      put(2, rough, rough, 0, 0); P[3] = (info.nk ?? 1) * (d.bump ?? 1) * (p.bump ?? 1) * 2;
      if (p.opacity !== undefined && p.opacity < 1) { m.transparent = true; m.opacity = p.opacity; }
    } else if (kind === 'void') {
      cfg.noShadow = true; cfg.glossy = false; put(2, 1, 1, 0, 0); m.roughness = 1;
    }
    if (emit !== undefined && kind !== 'emissive' && kind !== 'screen') { m.emissive = col(emit); m.emissiveIntensity = emitK ?? 1; }
    if (kind !== 'glass' && kind !== 'water' && p.opacity !== undefined && p.opacity < 1) { m.transparent = true; m.opacity = p.opacity; m.depthWrite = false; }
    if (d.cutout) { m.alphaTest = 0.5; m.shadowSide = THREE.DoubleSide; }
    if (p.double ?? p.doubleSide ?? d.double) m.side = THREE.DoubleSide;
    if (p.side !== undefined) m.side = p.side;
    if (p.vertexColors) m.vertexColors = true;
    m.userData.mx = cfg; m.userData.surface = d.surf; m.userData.lib = id; m.userData.avg = cfg.avg;
    if (p.sunBaked) m.userData.sunBaked = true;

    P[40] = kind === 'std' ? cfg.anti : 0; P[41] = cfg.world || !cfg.c ? 1 : 0;
    // Above the minimal tier every ordinary surface shares one program.
    cfg.uber = !lowQ && (kind === 'std' || kind === 'emissive' || kind === 'mirror' || kind === 'facade');
    if (cfg.uber) { m.map = white; m.normalMap = flatN; m.roughnessMap = flatO; if (!cfg.o) { P[10] = 0; if (P[11] < 0) P[11] = 0; } if (!cfg.n) P[3] = 0; }
    const s = texSet(d.tex);
    if (s) { bind(m, s); if (!s.ready) s.users.push(m); }
    return m;
  }

  // ---------------------------------------------------------------- shader hooks
  function defines(m, d, q) {
    const c = m.userData.mx;
    d.MX_LIB = ''; d.MX_Q = q.detail;
    if (c.uber && m.map && m.normalMap && m.roughnessMap) {
      d.MX_TEXC = d.MX_TEXN = d.MX_TEXO = '';
      if (c.kind !== 'facade') { d.MX_UBER = ''; d.MX_SSS = ''; }
    } else {
      if (c.c && m.map) d.MX_TEXC = '';
      if (c.n && m.normalMap) d.MX_TEXN = '';
      if (c.o && m.roughnessMap) d.MX_TEXO = '';
    }
    if (c.vbake) { d.MX_VBAKE = ''; d.MX_VCOL = ''; d.MX_BAKED = ''; }
    else if (c.masks) { d.MX_MASKS = ''; d.MX_VCOL = ''; }
    if (c.kind === 'facade') d.MX_FACADE = '';
    if (c.kind === 'glass') d.MX_GLASS = '';
    if (c.kind === 'water') d.MX_WATER = '';
    if (c.kind === 'mirror') d.MX_MIRROR = '';
    if (c.kind === 'void') d.MX_VOID = '';
    if (c.kind === 'screen') d.MX_SCREEN = '';
  }
  const keyOf = m => 'L';

  function compile(m, sh) {
    const c = m.userData.mx;
    let u = uniformsOf.get(m); if (!u) uniformsOf.set(m, (u = { value: new Float32Array(c.P) }));
    sh.uniforms.mxM = u;
    let vs = sh.vertexShader, fs = sh.fragmentShader;
    vs = vs.replace('#include <common>', '#include <common>\n' + (c.vbake || c.masks ? 'attribute vec4 mxCol;\n' : '') + S.VERT_PARS)
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n' + S.VERT_MAIN);
    const k = c.kind;
    let pars = COMMON + S.FRAG_PARS, body = S.SAMPLE + S.SURFACE, nrm = S.NORMAL, post = S.POSTLIGHT, out = '', pre = '';
    if (k === 'facade') { pars += X.FACADE_PARS; body += S.WEATHER + X.FACADE; }
    else if (k === 'glass') { body += X.GLASS; out = X.GLASS_OUT; }
    else if (k === 'water') { body = S.SAMPLE + S.SURFACE + X.WATER; nrm = X.WATER_N; }
    else if (k === 'screen') { body += '\ndiffuseColor = vec4(0.01, 0.01, 0.01, opacity); roughnessFactor = mxM[2].x; metalnessFactor = 0.0;\n'; post = X.SCREEN + post; }
    else if (k === 'mirror') { pre = 'material.roughness = max(roughnessFactor, 0.02);'; }
    else if (k === 'std') body += S.WEATHER;
    if (k === 'void') {
      fs = fs.replace('#include <opaque_fragment>', `
{ float sh = 1.0;
  #ifdef MX_SHADOW
  if (MX_SUN.w > 0.5) sh = mxSunShadow(vMxW, mxNw);
  #endif
  float fd = smoothstep(8.0, 40.0, length(vViewPosition));
  outgoingLight = MX_FOG1.rgb * mix(mix(0.12, 1.0, sh), 1.0, fd) ; }
#include <opaque_fragment>`);
    }
    fs = fs.replace('#include <common>', '#include <common>\n' + pars)
      .replace('#include <map_fragment>', body)
      .replace('#include <roughnessmap_fragment>', '')
      .replace('#include <metalnessmap_fragment>', '')
      .replace('#include <normal_fragment_begin>', '#define MX_NOTBN\n#include <normal_fragment_begin>')
      .replace('#include <normal_fragment_maps>', nrm)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + pre)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + post)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + out);
    if (k === 'glass') fs = fs.replace('#include <fog_fragment>', '#if defined(MX_FOG_ON) && defined(MX_LITE)\n{ vec4 fg = mxFogLite(vMxFogD); gl_FragColor.rgb = mix(gl_FragColor.rgb, fg.rgb * gl_FragColor.a, fg.a); }\n#elif defined(MX_FOG_ON)\n{ vec4 fg = mxFog(vMxFogW); gl_FragColor.rgb = mix(gl_FragColor.rgb, fg.rgb * gl_FragColor.a, fg.a); }\n#endif');
    sh.vertexShader = vs; sh.fragmentShader = fs;
  }
  const uniformsOf = new WeakMap();

  // ---------------------------------------------------------------- metre UVs for three.js primitives
  // Stock primitives carry 0..1 UVs. They are remapped to metres in the vertex shader, per draw,
  // so the caller's geometry is never touched.
  function rebind(m) { const c = m.userData.mx; if (c.c && m.map && m.map.isDataTexture || m.normalMap === flatN) { const s = sets.get(MATLIB[c.id]?.tex); if (s && s.ready) bind(m, s); } }

  return {
    material, defines, compile, key: keyOf, rebind, uvMode: (m, g) => { const c = m.userData.mx; return c.keepUv || c.world || !c.c ? KEEP : uvModeOf(g); }, texSet,
    async load(ids) { await Promise.all((ids || []).map(id => { const r = resolveMaterial(id); return r && texSet(MATLIB[r].tex)?.promise; })); },
    settle: () => Promise.all([...pending]),
    get pending() { return pending.size; },
    // Live edits of a few parameters: R.materialParams(m, {wet, grime, lit, ...})
    params(m, p) {
      const c = m.userData.mx; if (!c) return m;
      const u = uniformsOf.get(m), P = c.P;
      const set = (i, v) => { if (v === undefined) return; P[i] = v; if (u) u.value[i] = v; };
      set(8, p.rough); if (p.rough !== undefined) m.roughness = p.rough; set(11, p.metal); if (p.metal !== undefined) m.metalness = p.metal; set(12, p.macro); set(13, p.grime); set(14, p.wet); set(15, p.wear); set(22, p.glow); set(34, p.puddles);
      if (c.kind === 'facade') { set(28, p.lit); set(29, p.glowK); }
      if (c.kind === 'glass') { set(24, p.dirt); set(25, p.opacity); }
      if (c.kind === 'screen') { if (p.mode !== undefined) set(24, SCREEN_MODES[p.mode] ?? 0); set(25, p.scroll); }
      return m;
    },
    // Clone that keeps pending texture binding.
    clone(m) {
      const n = m.clone(), c = n.userData.mx;
      if (c) { const s = sets.get(MATLIB[c.id]?.tex); if (s) { bind(n, s); if (!s.ready) s.users.push(n); } }
      return n;
    },
    info: id => { const r = resolveMaterial(id); return r ? { id: r, ...MATLIB[r], size: TEX[MATLIB[r].tex]?.size } : null; },
  };
}

// [mode, a, b, c]. 0 keep, 1 box projection, 2 cylinder (circumference, height), 3 scaled uv.
const KEEP = [0, 1, 1, 0];
const BOX = [1, 1, 1, 0];
const modes = new WeakMap();
export function uvModeOf(g) {
  let r = modes.get(g);
  if (r !== undefined) return r;
  r = KEEP;
  const t = g.type, P = g.parameters || {}, uv = g.attributes?.uv;
  if (uv && t && t.endsWith('Geometry') && t !== 'BufferGeometry' && !g.userData.mxKeepUv) {
    const TAU = Math.PI * 2;
    switch (t) {
      case 'BoxGeometry': case 'RoundedBoxGeometry': case 'PlaneGeometry': case 'CircleGeometry': case 'RingGeometry':
      case 'DodecahedronGeometry': case 'IcosahedronGeometry': case 'OctahedronGeometry': case 'TetrahedronGeometry': case 'PolyhedronGeometry': r = BOX; break;
      case 'CylinderGeometry': case 'ConeGeometry': r = [2, TAU * Math.max(P.radiusTop ?? P.radius ?? 0.5, P.radiusBottom ?? 0) * ((P.thetaLength ?? TAU) / TAU), P.height ?? P.depth ?? 1, 0]; break;
      case 'SphereGeometry': r = [3, TAU * (P.radius ?? 1), Math.PI * (P.radius ?? 1), 0]; break;
      case 'CapsuleGeometry': r = [3, TAU * (P.radius ?? 1), Math.PI * (P.radius ?? 1) + (P.height ?? P.length ?? 1), 0]; break;
      case 'TorusGeometry': r = [3, (P.arc ?? TAU) * (P.radius ?? 1), TAU * (P.tube ?? 0.4), 0]; break;
      case 'TorusKnotGeometry': r = [3, TAU * 3 * (P.radius ?? 1), TAU * (P.tube ?? 0.4), 0]; break;
      case 'LatheGeometry': { let R = 0.1, lo = 1e9, hi = -1e9; for (const q of P.points || []) { R = Math.max(R, q.x); lo = Math.min(lo, q.y); hi = Math.max(hi, q.y); } r = [3, TAU * R, Math.max(0.1, hi - lo), 0]; break; }
      case 'TubeGeometry': r = [3, P.path?.getLength?.() ?? 1, TAU * (P.radius ?? 1), 0]; break;
      case 'ShapeGeometry': case 'ExtrudeGeometry': r = [4, 1, 1, 0]; break; // already in local units
    }
    if (r !== KEEP && r[0] !== 4) {
      // UVs the author already rewrote are left alone
      const n = uv.count, st = Math.max(1, Math.floor(n / 64));
      for (let i = 0; i < n; i += st) { const u = uv.getX(i), v = uv.getY(i); if (u < -0.01 || u > 1.01 || v < -0.01 || v > 1.01) { r = KEEP; break; } }
      if (r !== KEEP && n) { const u = uv.getX(n - 1), v = uv.getY(n - 1); if (u > 1.01 || v > 1.01 || u < -0.01 || v < -0.01) r = KEEP; }
    }
  }
  modes.set(g, r);
  return r;
}

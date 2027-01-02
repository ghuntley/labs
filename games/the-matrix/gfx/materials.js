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

function solid(r, g, b, a = 255, srgb = false) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const to8 = v => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));

export function createMaterials(R) {
  const cache = new Map(), sets = new Map(), pending = new Set();
  const flatN = solid(128, 128, 128), white = solid(255, 255, 255, 255, true);

  async function loadTex(path, srgb) {
    const t = await R.assets.texture(path, { srgb, repeat: true, aniso: R.q.aniso });
    t.anisotropy = Math.min(R.q.aniso, R.renderer.capabilities.getMaxAnisotropy());
    const max = R.q.texSize, img = t.image;
    if (img && img.width > max && max <= 512) {
      const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(max, max) : Object.assign(document.createElement('canvas'), { width: max, height: max });
      c.getContext('2d').drawImage(img, 0, 0, max, max);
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
    s.maps.c = info.maps.includes('c') ? solid(to8(info.avg[0]), to8(info.avg[1]), to8(info.avg[2]), 255, true) : white;
    s.maps.n = info.maps.includes('n') ? flatN : null;
    s.maps.o = info.maps.includes('o') ? solid(255, Math.round(info.rough * 255), Math.round(info.metal * 255)) : null;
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
    const P = new Array(40).fill(0);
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
      if (d.style === 4) { cfg.n = cfg.o = false; P[11] = 0; m.metalness = 0; }
    } else if (kind === 'glass') {
      put(6, p.dirt ?? d.dirt, p.opacity ?? d.opacity, 0, 0);
      m.transparent = true; m.depthWrite = false; m.side = THREE.DoubleSide;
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
      cfg.fit = p.fit ?? true; cfg.emit = [e.r, e.g, e.b].map(v => v * m.emissiveIntensity * 0.3);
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

    const s = texSet(d.tex);
    if (s) { bind(m, s); if (!s.ready) s.users.push(m); }
    return m;
  }

  // ---------------------------------------------------------------- shader hooks
  function defines(m, d) {
    const c = m.userData.mx;
    d.MX_LIB = '';
    if (c.c && m.map) d.MX_TEXC = '';
    if (c.n && m.normalMap) d.MX_TEXN = '';
    if (c.o && m.roughnessMap) d.MX_TEXO = '';
    if (c.anti && c.kind === 'std') d.MX_ANTI = c.anti;
    if (c.world || !m.map) d.MX_WORLDUV = '';
    if (c.rot) d.MX_ROTUV = '';
    if (c.sss) d.MX_SSS = '';
    if (c.vbake) { d.MX_VBAKE = ''; d.MX_VCOL = ''; d.MX_BAKED = ''; }
    else if (c.masks) { d.MX_MASKS = ''; d.MX_VCOL = ''; }
    if (c.kind === 'facade') d.MX_FACADE = c.style;
    if (c.kind === 'glass') d.MX_GLASS = '';
    if (c.kind === 'water') d.MX_WATER = '';
    if (c.kind === 'mirror') d.MX_MIRROR = '';
    if (c.kind === 'void') d.MX_VOID = '';
    if (c.kind === 'screen') { d.MX_SCREEN = ''; if (c.fit) d.MX_SCREENFIT = ''; }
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
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  sh = mxSunShadow();
  #endif
  float fd = smoothstep(8.0, 40.0, length(vViewPosition));
  outgoingLight = MX_FOG1.rgb * mix(mix(0.12, 1.0, sh), 1.0, fd) ; }
#include <opaque_fragment>`);
    }
    fs = fs.replace('#include <common>', '#include <common>\n' + pars)
      .replace('#include <map_fragment>', body)
      .replace('#include <roughnessmap_fragment>', '')
      .replace('#include <metalnessmap_fragment>', '')
      .replace('#include <normal_fragment_maps>', nrm)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + pre)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + post)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + out);
    if (k === 'glass') fs = fs.replace('#include <fog_fragment>', '#ifdef MX_FOG_ON\n{ vec4 fg = mxFog(vMxFogW); gl_FragColor.rgb = mix(gl_FragColor.rgb, fg.rgb * gl_FragColor.a, fg.a); }\n#endif');
    sh.vertexShader = vs; sh.fragmentShader = fs;
  }
  const uniformsOf = new WeakMap();

  // ---------------------------------------------------------------- metre UVs for three.js primitives
  // Stock primitives carry 0..1 UVs. Meshes using them get a copy with UVs in metres.
  const fixed = new WeakMap();
  const PRIM = /^(Box|RoundedBox|Plane|Cylinder|Cone|Sphere|Circle|Ring|Torus|Capsule|Lathe|Shape|Extrude|Dodecahedron|Icosahedron|Octahedron|Tetrahedron|Polyhedron|TorusKnot)Geometry$/;
  function rebind(m) { const c = m.userData.mx; if (c.c && m.map && m.map.isDataTexture || m.normalMap === flatN) { const s = sets.get(MATLIB[c.id]?.tex); if (s && s.ready) bind(m, s); } }
  // Returns true when obj.geometry was replaced.
  function fitGeometry(m, obj) {
    const c = m.userData.mx, cur = obj.geometry; if (!cur || !obj.isMesh) return false;
    const g = cur.__mxSrc || cur;
    if (c.keepUv || c.world || !c.c || !PRIM.test(g.type) || g.userData.mxKeepUv || obj.isSkinnedMesh || Array.isArray(obj.material)) return false;
    const e = obj.matrixWorld.elements;
    let sx = Math.hypot(e[0], e[1], e[2]), sy = Math.hypot(e[4], e[5], e[6]), sz = Math.hypot(e[8], e[9], e[10]);
    if (obj.isInstancedMesh || !(sx > 0 && sy > 0 && sz > 0)) sx = sy = sz = 1;
    const k = `${+sx.toPrecision(3)},${+sy.toPrecision(3)},${+sz.toPrecision(3)}`;
    if (cur.__mxKey === k) return false;
    let per = fixed.get(g);
    if (!per) { fixed.set(g, (per = new Map())); g.addEventListener('dispose', () => { for (const f of per.values()) f.dispose(); }); }
    let f = per.get(k);
    if (f === undefined) {
      if (per.size > 24) { if (cur.__mxSrc) return false; f = per.values().next().value; } // animated scale: stop making variants
      else { f = metreUv(g, sx, sy, sz); f.__mxSrc = g; f.__mxKey = k; per.set(k, f); }
    }
    obj.geometry = f; return true;
  }

  return {
    material, defines, compile, key: keyOf, fitGeometry, rebind, texSet,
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

// Copy of a primitive with UVs in metres.
export function metreUv(g, sx = 1, sy = 1, sz = 1) {
  const f = g.clone(), pos = f.attributes.position, nor = f.attributes.normal, uv = f.attributes.uv, P = g.parameters || {};
  f.type = g.type; f.parameters = g.parameters;
  if (!uv || !nor) return f;
  const t = g.type;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * sx, y = pos.getY(i) * sy, z = pos.getZ(i) * sz;
    let u = uv.getX(i), v = uv.getY(i);
    if (t === 'CylinderGeometry' || t === 'ConeGeometry') {
      const r = Math.max(P.radiusTop ?? P.radius ?? 0.5, P.radiusBottom ?? 0) * (sx + sz) / 2;
      if (Math.abs(nor.getY(i)) > 0.9) { u = x; v = -z; } else { u *= 2 * Math.PI * r; v *= (P.height ?? 1) * sy; }
    } else if (t === 'SphereGeometry' || t === 'CapsuleGeometry') {
      const r = (P.radius ?? 0.5) * sx; u *= 2 * Math.PI * r; v *= Math.PI * (P.radius ?? 0.5) * sy + (P.length ?? P.height ?? 0) * sy;
    } else if (t === 'TorusGeometry' || t === 'TorusKnotGeometry') {
      u *= 2 * Math.PI * (P.radius ?? 1) * sx; v *= 2 * Math.PI * (P.tube ?? 0.4) * sx;
    } else if (t === 'LatheGeometry') {
      u *= 2 * Math.PI * Math.max(0.2, Math.hypot(x, z)); v = y;
    } else {
      const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
      if (t === 'PlaneGeometry' || t === 'CircleGeometry' || t === 'RingGeometry' || t === 'ShapeGeometry') { u = x; v = y; }
      else if (t === 'ExtrudeGeometry') { u *= sx; v *= sy; }
      else if (ny >= nx && ny >= nz) { u = x; v = nor.getY(i) > 0 ? -z : z; }
      else if (nx >= nz) { u = nor.getX(i) > 0 ? -z : z; v = y; }
      else { u = nor.getZ(i) > 0 ? x : -x; v = y; }
    }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return f;
}

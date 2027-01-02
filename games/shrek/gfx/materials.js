// The shared PBR library and adoption of custom materials.
import * as THREE from '../vendor/three.module.min.js';
import { LIBRARY } from './library.js';
import { hook, STATE, cfg } from './lighting.js';
import { VERT_HEAD, VERT_BODY, FRAG_HEAD, FRAG_MAP, FRAG_FINISH, FRAG_NORMAL, FRAG_LIGHT, POM } from './surface.js';
import { analyse } from './shape.js';
import { TUNE } from './tune.js';

// kind: [code, wear, weather, imperfect, macro, worn colour, anti-tile, sss colour]
const KINDS = {
  ground: [4, 0, .2, .5, 1, [1, 1, 1], 1],
  stone: [0, .5, .55, .5, .8, [1.3, 1.27, 1.22], 0],
  plaster: [0, .3, .6, .6, .7, [1.1, 1.08, 1.05], 1],
  wood: [1, .55, .4, .6, .6, [1.45, 1.35, 1.2], 0],
  bark: [1, 0, .25, .4, .8, [1, 1, 1], 0],
  paint: [5, .7, .35, .6, .4, [.2, .12, .06], 0],
  fibre: [1, .1, .3, .4, .7, [1.2, 1.15, 1.1], 0],
  metal: [2, .8, .35, .9, .3, [.75, .73, .7], 0],
  cloth: [3, .1, .15, .4, .4, [1.15, 1.15, 1.15], 0, [.9, .9, .9]],
  velvet: [3, 0, .05, .3, .3, [1, 1, 1], 0],
  silk: [3, 0, 0, .3, .2, [1, 1, 1], 0],
  leather: [1, .6, .2, .7, .4, [1.6, 1.45, 1.3], 0],
  paper: [3, .1, .1, .3, .2, [1, 1, 1], 0, [1, .85, .6]],
  wax: [6, 0, 0, .3, .1, [1, 1, 1], 0, [1, .7, .4]],
  bone: [0, .3, .3, .4, .3, [1.1, 1.1, 1.05], 0, [1, .8, .6]],
  clay: [0, .5, .3, .5, .4, [1.3, 1.2, 1.1], 0],
  polish: [6, .1, .1, .7, .2, [1.05, 1.05, 1.05], 0, [1, .85, .75]],
  glass: [6, 0, 0, .5, 0, [1, 1, 1], 0],
  stained: [6, 0, 0, .3, 0, [1, 1, 1], 0],
  leaf: [4, 0, 0, .3, .8, [1, 1, 1], 1, [.9, 1.1, .4]],
  skin: [6, 0, 0, .2, 0, [1, 1, 1], 0, [1, .45, .3]],
  plain: [0, .35, .3, .6, .35, [1.25, 1.22, 1.18], 0],
};
const ORGANIC = new Set(['rock', 'cliff', 'basalt', 'mud', 'dirt', 'grass', 'moss', 'forest_floor', 'sand', 'gravel', 'path', 'scorched', 'plaster', 'plaster_white', 'iron_rust', 'lava_crust', 'foliage', 'hay']);
// natural rock: [strata, share of crater glow]
const NATURAL = { basalt: [1, 1], lava_crust: [.6, 1], cliff: [0, 1], rock: [0, .8], scorched: [0, .6] };
const DEFAULT_TINT = { velvet: 0x7a1424, silk: 0xc8a050, cloth: 0xb8a888, linen: 0xd8ccb0 };
const ALIAS = { wood: 'wood_plank', stone: 'stone_wall', leaves: 'forest_floor', metal: 'iron', planks: 'wood_plank', water: 'glass', flesh: 'leather', gold_coins: 'gold', straw_roof: 'thatch' };

const vec4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });
const num = (v, d) => (v === undefined || v === null || v === '' || Number.isNaN(+v) ? d : +v);
const toColor = c => (c?.isColor ? c.clone() : Array.isArray(c) ? new THREE.Color(c[0], c[1], c[2]) : new THREE.Color(c));
const solid = (r, g, b, srgb) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; };

export function createLibrary(R) {
  const tex = new Map(), mats = new Map(), pending = new Set();
  const flatN = solid(128, 128, 160, false);
  let epoch = 0;
  const track = p => { pending.add(p); p.finally(() => pending.delete(p)).catch(() => {}); return p; };

  async function bitmap(path, cap) {
    const buf = await R.assets.bytes(path), blob = new Blob([buf], { type: 'image/webp' });
    const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
    let im; try { im = await createImageBitmap(blob, o); } catch { im = await createImageBitmap(blob); }
    if (cap && im.width > cap) {
      try { const s = await createImageBitmap(im, { ...o, resizeWidth: cap, resizeHeight: cap, resizeQuality: 'high' }); if (s.width === cap) { im.close?.(); im = s; } } catch {}
    }
    return im;
  }
  const mk = (im, srgb) => {
    const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = [1, 2, 4, 8, 8][cfg.level]; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t;
  };

  // Textures of one library entry; usable at once, filled in when loaded.
  function textures(id) {
    let e = tex.get(id);
    if (e) { e.used = epoch; return e; }
    const L = LIBRARY[id], h = parseInt(L.avg.slice(1), 16);
    e = { id, col: { value: solid(h >> 16, (h >> 8) & 255, h & 255, true) }, dat: { value: flatN }, used: epoch, ready: false, users: new Set() };
    tex.set(id, e);
    const cap = R.q.tex;
    e.promise = track(Promise.all([bitmap(`assets/gfx/tex/${id}.webp`, cap), bitmap(`assets/gfx/tex/${id}_n.webp`, cap)]).then(([a, b]) => {
      if (tex.get(id) !== e) { a.close?.(); b.close?.(); return e; }
      e.col.value.dispose(); e.col.value = mk(a, true); e.dat.value = mk(b, false); e.ready = true;
      for (const m of e.users) { m.map = e.col.value; }
      return e;
    }).catch(err => { console.warn('gfx: texture', id, err.message); return e; }));
    return e;
  }

  function patchFor(lib) {
    return sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY);
      let f = sh.fragmentShader;
      const head = FRAG_HEAD + POM;
      f = f.replace('void main() {', head + '\nvoid main() {');
      f = f.replace('#include <map_fragment>', FRAG_MAP);
      f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + FRAG_FINISH);
      f = f.replace('#include <normal_fragment_begin>', FRAG_NORMAL).replace('#include <normal_fragment_maps>', '');
      f = f.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + FRAG_LIGHT);
      if (!lib) for (const [ch, v] of [['roughnessmap_fragment', 'vRoughnessMapUv'], ['metalnessmap_fragment', 'vMetalnessMapUv'], ['emissivemap_fragment', 'vEmissiveMapUv'], ['aomap_fragment', 'vAoMapUv'], ['alphamap_fragment', 'vAlphaMapUv']])
        f = f.replace(`#include <${ch}>`, THREE.ShaderChunk[ch].replaceAll(v, `(${v} + (sUv - sUv0))`));
      sh.fragmentShader = f;
    };
  }

  function setup(m, kind, o, lib) {
    const K = KINDS[kind] || KINDS.plain, s = hook(m);
    const fin = o.finish === false || !TUNE.on.finish ? { wear: 0, weather: 0, imperfect: 0, macro: 0 } : (o.finish || {});
    const g = (k, d) => num(o[k] ?? fin[k], d);
    const sss = g('sss', o._sss || 0);
    const worn = o.worn ? toColor(o.worn).toArray() : K[5];
    const sc = o.sssColor || fin.sssColor ? toColor(o.sssColor || fin.sssColor).toArray() : K[7] || [1, .7, .5];
    Object.assign(s.uniforms, {
      sA: vec4(1, 0, 1, -1), sR: vec4(.8, 0, 0, .2),
      sF: vec4(g('wear', K[1]), g('weather', K[2]), g('imperfect', K[3]), g('moss', 0)),
      sG: vec4(g('wet', 0), sss, g('macro', K[4]), K[0]),
      sC: vec4(worn[0], worn[1], worn[2], 1),
      sS: vec4(sc[0], sc[1], sc[2], g('trans', kind === 'leaf' ? .6 : kind === 'cloth' || kind === 'paper' ? .4 : .1)),
      sM: vec4(1, 0, 0, 0), sT: vec4(kind === 'velvet' ? 1.2 : kind === 'silk' ? .5 : kind === 'cloth' ? .25 : 0, 0, 0, 0), sK: vec4(0, num(o.ember, .15), 1, num(o.facet, 0)),
    });
    s.defs.S_FINISH = o.finish !== false && TUNE.on.finish;
    s.patch = patchFor(lib); s.surf = true; s.kind = kind;
    return s;
  }
  function relief(s, depth, carve = true) {
    s.uniforms.sA.value.y = depth; s.depth = depth;
    s.defs.S_POM = depth > 0.0015 && cfg.level >= 2 && TUNE.on.pom;
    s.uniforms.sT.value.w = s.defs.S_POM && carve && depth >= 0.012 && TUNE.on.silhouette ? 1 : 0;
  }

  function resolve(id) { return LIBRARY[id] ? id : ALIAS[id] || null; }

  function material(id, p = {}) {
    p = p || {};
    const key = id + JSON.stringify(p);
    let m = mats.get(key);
    if (m) { const e = STATE.get(m)?.tex; if (e) e.used = epoch; m.userData.used = epoch; return m; }
    const lid = resolve(id), color = p.color ?? p.tint;
    if (id === 'emissive') {
      m = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: .6, emissive: toColor(p.emissive ?? color ?? 0xffffff), emissiveIntensity: num(p.glow, 2) });
      hook(m);
    } else if (id === 'mirror_glass' || id === 'mirror') {
      m = new THREE.MeshStandardMaterial({ color: toColor(color ?? 0xdfe6ea), roughness: num(p.rough, .04), metalness: 1 });
      hook(m); m.userData.mirror = true;
    } else if (!lid) {
      m = new THREE.MeshStandardMaterial({ color: toColor(color ?? 0x8a8478), roughness: num(p.rough, .8), metalness: num(p.metal, 0) });
      setup(m, 'plain', p, false);
    } else {
      const L = LIBRARY[lid], e = textures(lid);
      const glass = L.kind === 'glass';
      m = new THREE.MeshStandardMaterial({ map: e.col.value, roughness: 1, metalness: num(p.metal, L.metal || 0) });
      if (color !== undefined) m.color.copy(toColor(color)); else if (DEFAULT_TINT[lid]) m.color.set(DEFAULT_TINT[lid]);
      if (L.tintable) m.color.multiplyScalar(1.6);
      const s = setup(m, L.kind, { wet: L.wet, _sss: L.sss ?? (L.kind === 'cloth' ? .25 : 0), ...p }, true);
      e.users.add(m); s.tex = e;
      Object.assign(s.uniforms, { sCol: e.col, sDat: e.dat });
      s.defs.S_LIB = true;
      const k = num(p.scale, 1) || 1;
      s.uniforms.sA.value.set(1 / (L.tile * k), 0, num(p.bump, 1), -1);
      s.uniforms.sR.value.fromArray(L.rough);
      if (p.rough !== undefined) s.uniforms.sR.value.x = num(p.rough, L.rough[0]);
      // `pom` multiplies the default relief; `depth` (or pom.depth) sets it in metres.
      const base = L.relief * Math.min(2, Math.sqrt(k)), pom = p.pom === undefined || p.pom === true ? 1 : p.pom === false ? 0 : num(p.pom, 1);
      relief(s, num(p.depth ?? p.pom?.depth, base * pom), p.carve !== false && L.kind !== 'ground');
      s.uniforms.sT.value.z = ORGANIC.has(lid) && p.anti !== false ? 1 : 0;
      const nat = NATURAL[lid];
      if (nat || p.strata !== undefined) s.uniforms.sK.value.set(num(p.strata, nat?.[0] || 0), num(p.ember, nat?.[1] ?? 1), num(p.strataScale, 1), num(p.facet, 0));
      if (glass) { Object.assign(m, { transparent: true, opacity: num(p.opacity, .3), depthWrite: false }); m.color.multiplyScalar(.5); m.envMapIntensity = 1.5; }
      if (L.kind === 'stained') { s.uniforms.sT.value.y = num(p.glow, 1.6); m.color.multiplyScalar(.4); m.side = THREE.DoubleSide; }
      if (p.side === 'double' || p.double) m.side = THREE.DoubleSide;
      if (p.emissive !== undefined) { m.emissive.copy(toColor(p.emissive)); m.emissiveIntensity = num(p.glow, 1); }
      else if (p.glow && L.kind !== 'stained') s.uniforms.sT.value.y = num(p.glow, 1);
      if (p.vertexColors) m.vertexColors = true;
      if (p.opacity !== undefined && !glass) { m.transparent = true; m.opacity = +p.opacity; }
    }
    // baked maps named in extras (tests/shrek/gfx/bake.py)
    if (typeof p.lightmap === 'string') track(baked(m, 'lightMap', p.lightmap, num(p.lightmapIntensity, 1)));
    if (typeof p.aoMap === 'string') track(baked(m, 'aoMap', p.aoMap, num(p.aoIntensity, 1)));
    if (!lid && p.emissive !== undefined && id !== 'emissive') { m.emissive.copy(toColor(p.emissive)); m.emissiveIntensity = num(p.glow, 2); }
    m.name = id; m.userData.lib = id; m.userData.used = epoch; m.userData.shared = true;
    const st = STATE.get(m); if (st) st.shared = true;
    // A clone keeps its shading and gets uniforms of its own.
    m.clone = function () { const c = material(id, { ...p, _c: Math.random() }); c.color.copy(this.color); c.emissive.copy(this.emissive); c.emissiveIntensity = this.emissiveIntensity; c.side = this.side; c.vertexColors = this.vertexColors; return c; };
    mats.set(key, m);
    return m;
  }

  async function baked(m, slot, src, k = 1) {
    const t = src.isTexture ? src : await R.assets.texture(src, { srgb: slot === 'lightMap', flipY: false });
    t.channel = 1; t.flipY = false; m[slot] = t; m[slot + 'Intensity'] = (k ?? 1) * (slot === 'lightMap' ? Math.PI : 1); m.needsUpdate = true; return m;
  }

  function guessKind(m) {
    const n = (m.name || '').toLowerCase();
    if (/skin|flesh/.test(n)) return 'skin';
    if (/leaf|leaves|foliage|petal|grass/.test(n)) return 'leaf';
    if (/wax|candle/.test(n)) return 'wax';
    if (/cloth|fabric|wool|linen|cape|dress|shirt|tunic|banner|flag|curtain/.test(n)) return 'cloth';
    if (/velvet/.test(n)) return 'velvet';
    if (/leather/.test(n)) return 'leather';
    if (/wood|plank|timber|beam|bark/.test(n)) return 'wood';
    if (/stone|rock|brick|cobble|wall/.test(n)) return 'stone';
    if (/paper|page|parchment/.test(n)) return 'paper';
    if (/paint/.test(n)) return 'paint';
    if (m.metalness > .5) return 'metal';
    if (m.roughness < .25) return 'polish';
    return 'plain';
  }

  // Adopt a custom standard material.
  function surface(m, p = {}) {
    if (!m?.isMeshStandardMaterial) { if (m) { Object.assign(m.userData, p); hook(m); } return m; }
    const prev = STATE.get(m);
    if (prev?.shared && prev.surf) return m;
    const o = { ...m.userData, ...p };
    for (const k in p) if (!p[k]?.isTexture && k !== 'pom') m.userData[k] = p[k];
    if (p.pom) m.userData.pom = p.pom;
    const fin = o.finish && typeof o.finish === 'object' ? o.finish : {};
    const kind = o.kind || fin.kind || guessKind(m);
    const s = hook(m);
    if (typeof o.aoMap === 'string' && !m.aoMap) track(baked(m, 'aoMap', o.aoMap, num(o.aoIntensity, 1)));
    if (typeof o.lightmap === 'string' && !m.lightMap) track(baked(m, 'lightMap', o.lightmap, num(o.lightmapIntensity, 1)));
    if (o.character || kind === 'skin' || kind === 'char' || fin.kind === 'character') s.defs.GFX_CHAR = TUNE.on.rim;
    const complex = m.isMeshPhysicalMaterial && (m.anisotropy > 0 || m.clearcoatNormalMap || m.transmission > 0);
    const pom = o.pom && (typeof o.pom === 'number' ? { depth: o.pom } : o.pom);
    if (complex || m.flatShading || (s.own && !pom && !p.finish && !p.force) || (s.defs.GFX_CHAR && !pom && !p.finish && o.sss === undefined)) {
      // Keep the owner's shading; only add translucency when asked.
      const sss = num(o.sss ?? fin.sss, 0);
      if (sss > 0) addSss(m, sss, o.sssColor || fin.sssColor, kind);
      m.needsUpdate = true; return m;
    }
    const dflt = { wax: 1, leaf: .7, paper: .4, skin: .5 }[kind] || 0;
    setup(m, KINDS[kind] ? kind : 'plain', { ...o, _sss: dflt, macro: o.macro ?? fin.macro ?? (m.map ? .15 : .3) }, false);
    if (m.map && !pom) s.uniforms.sF.value.y *= .6;
    if (pom) {
      const ch = { r: [1, 0, 0, 0], g: [0, 1, 0, 0], b: [0, 0, 1, 0], a: [0, 0, 0, 1] };
      const use = t => { if (t) { s.uniforms.sHmap = { value: t }; s.defs.S_HMAP = true; s.uniforms.sM.value.fromArray(ch[pom.channel || 'r']); } else { s.defs.S_HALPHA = true; s.uniforms.sM.value.fromArray(ch[pom.channel || 'a']); } relief(s, num(pom.depth, .02), pom.carve !== false); m.needsUpdate = true; };
      if (typeof pom.map === 'string') track(R.assets.texture(pom.map, { repeat: true, flipY: m.map ? m.map.flipY : false }).then(use));
      else if (pom.map === 'normal' && m.normalMap) { pom.channel ||= 'a'; use(m.normalMap); }
      else if (pom.map?.isTexture) use(pom.map);
      else if (m.displacementMap && !pom.map) { const t = m.displacementMap; m.displacementMap = null; use(t); }
      else if (m.map) use(null);
    }
    m.needsUpdate = true;
    return m;
  }
  function addSss(m, k, col, kind) {
    const s = hook(m), c = col ? toColor(col) : new THREE.Color(...((KINDS[kind] || [])[7] || [1, .6, .4]));
    s.uniforms.sSss = { value: new THREE.Vector4(c.r, c.g, c.b, k) }; s.key = 'sss';
    s.patch = sh => { sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform vec4 sSss;\nvoid main() {').replace('#include <lights_fragment_begin>', `gSss = sSss.w; gSssCol = sSss.rgb; gTrans = ${kind === 'leaf' ? '.6' : '.15'};\n#include <lights_fragment_begin>`); };
  }

  // Per-geometry preparation: metre UVs for stock primitives and edge data for relief.
  const prepared = new WeakSet();
  function prepare(mesh) {
    const g = mesh.geometry, m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material, s = m && STATE.get(m);
    if (!g || !s?.surf || prepared.has(g) || g.userData.prepared || mesh.isSkinnedMesh) return;
    prepared.add(g);
    const P = g.attributes.position; if (!P) return;
    if (s.defs.S_LIB) fixUv(g, mesh);
    if (cfg.level < 2 || P.count > 120000 || g.attributes.gEdge) return;
    if (!g.attributes.normal) g.computeVertexNormals();
    const read = (a, n) => { if (!a) return null; if (!a.isInterleavedBufferAttribute && !a.normalized && a.array instanceof Float32Array && a.itemSize === n) return a.array; const o = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) o[i * n + k] = a.getComponent(i, k); return o; };
    let pos = read(P, 3);
    // quantized glTF positions carry their scale on the node
    const sc = mesh.scale.x;
    if (Math.abs(sc - 1) > 1e-3 && (P.normalized || !(P.array instanceof Float32Array))) pos = Float32Array.from(pos, v => v * sc);
    const idx = g.index ? g.index.array : Uint32Array.from({ length: P.count }, (_, i) => i);
    const r = analyse(pos, read(g.attributes.normal, 3), read(g.attributes.uv, 2), idx);
    if (r.any) { g.setAttribute('gEdge', new THREE.BufferAttribute(r.edge, 4)); g.setAttribute('gForm', new THREE.BufferAttribute(r.form, 2)); }
  }

  function fixUv(g, mesh) {
    const uv = g.attributes.uv, P = g.attributes.position, prm = g.parameters;
    const stock = prm && /^(Box|Plane|Cylinder|Sphere|Cone|Circle|Torus|Capsule|Dodecahedron|Icosahedron|Lathe|TorusKnot|Ring|Octahedron)/.test(g.type);
    if (uv) {
      if (!stock) return;
      let mx = 0; for (let i = 0; i < uv.count; i++) mx = Math.max(mx, uv.getX(i), uv.getY(i));
      if (mx > 1.001) return;
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    const N = g.attributes.normal, out = new Float32Array(P.count * 2), s = mesh.scale;
    if (uv && /Cylinder|Sphere|Cone|Capsule|Lathe|Torus/.test(g.type)) {
      g.computeBoundingBox(); const b = g.boundingBox.getSize(new THREE.Vector3());
      const cu = Math.PI * Math.max(b.x, b.z) * s.x, cv = (/Sphere|Torus/.test(g.type) ? Math.PI * .5 : 1) * b.y * s.y;
      for (let i = 0; i < P.count; i++) { out[i * 2] = uv.getX(i) * cu; out[i * 2 + 1] = -uv.getY(i) * cv; }
    } else for (let i = 0; i < P.count; i++) {
      const x = P.getX(i) * s.x, y = P.getY(i) * s.y, z = P.getZ(i) * s.z, ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i));
      // v runs down the image, as in glTF
      if (ay >= ax && ay >= az) { out[i * 2] = x; out[i * 2 + 1] = z; } else if (ax >= az) { out[i * 2] = -z * Math.sign(N.getX(i) || 1); out[i * 2 + 1] = -y; } else { out[i * 2] = x * Math.sign(N.getZ(i) || 1); out[i * 2 + 1] = -y; }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(out, 2));
  }

  return {
    material, surface, prepare, textures, resolve, addSss, baked, LIBRARY,
    load: ids => Promise.all((ids || []).map(resolve).filter(Boolean).map(i => textures(i).promise)),
    ready: () => Promise.all([...pending]),
    get busy() { return pending.size; },
    next() { epoch++; },
    // Frees GPU memory of what recent sets did not use. three uploads it again if it comes back.
    trim(keep = 1) {
      for (const [k, m] of mats) if (epoch - (m.userData.used || 0) > keep) { m.dispose(); if (k.includes('"_c"')) { STATE.get(m)?.tex?.users.delete(m); mats.delete(k); } }
      for (const e of tex.values()) if (epoch - e.used > keep && e.ready) { e.col.value.dispose(); e.dat.value.dispose(); }
    },
    touch(m) { const s = STATE.get(m); if (s?.tex) s.tex.used = epoch; if (m.userData?.shared) m.userData.used = epoch; },
    count: () => ({ materials: mats.size, textures: tex.size }),
    retier() { for (const m of mats.values()) { const s = STATE.get(m); if (s?.surf) { relief(s, s.depth || 0, s.kind !== 'ground'); m.needsUpdate = true; } } },
  };
}

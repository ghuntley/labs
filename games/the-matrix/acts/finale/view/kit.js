// Browser-side helpers shared by the finale sets and models.
import * as THREE from '../../../vendor/three.module.min.js';
import { RoomEnvironment } from '../../../vendor/addons/environments/RoomEnvironment.js';
import { asShadow } from './lod.js';

export const A = 'assets/finale/';
// Which maps each runtime texture ships. c colour, n normal, o ao/rough/metal, e emissive.
import { TEX } from './tex.js';
import { surfaceOf, isDetail, DETAIL, TILE, texBudgetMB, fitTextures, dressOf } from './surface.js';
import { projectUV } from './project.js';
import { isAtlas } from './extra/index.js';
export { TEX };

const mats = new Map();
// Lower tiers keep smaller copies in memory. Atlases of signs and decals get twice the usual size.
// Phones hold normal and surface maps smaller than colour, as the renderer does for its own.
function shrink(R, t, atlas, data) {
  const q = R.q;
  return R.q.detail > 2 || t.userData.shrunk ? t : cap(t, ((data && q.dataSize) || q.texSize || 1024) * (atlas ? 2 : 1));
}
function cap(t, lim) {
  const img = t.image; if (!img?.width || Math.max(img.width, img.height) <= lim) return t;
  const k = lim / Math.max(img.width, img.height), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
  t.dispose(); t.image = c; t.userData.shrunk = true; t.needsUpdate = true; return t;
}
// Hold the maps of one model to the tier's memory budget. used: Map of material -> triangles.
function fit(R, used) {
  const budget = texBudgetMB(R.q); if (!(budget < Infinity)) return;
  const seen = new Map();
  for (const [m, tris] of used) for (const [k, slot] of [['map', 'c'], ['normalMap', 'n'], ['roughnessMap', 'o'], ['emissiveMap', 'e']]) {
    const t = m[k], img = t?.image; if (!img?.width) continue;
    let e = seen.get(t);
    if (!e) seen.set(t, e = { t, name: m.userData.tex, slot, size: Math.max(img.width, img.height), aspect: Math.min(img.width, img.height) / Math.max(img.width, img.height), weight: 0 });
    e.weight += tris;
  }
  const maps = [...seen.values()]; fitTextures(maps, budget).forEach((s, i) => cap(maps[i].t, s));
}
const tex = (R, f, srgb, clamp) => R.assets.texture(`${A}tex/${f}.webp`, { srgb, repeat: !clamp, flipY: false, aniso: R.q.detail > 1 ? 8 : 2 }).then(t => shrink(R, t, clamp, !srgb));

// GPU copies of shared textures live while some set or model holds them. three.js uploads them again on reuse.
const holders = new Map(), MAPS = ['map', 'normalMap', 'roughnessMap', 'emissiveMap'];
export function lease() {
  const mine = new Set(), own = new Set();
  return {
    hold(m) { for (const k of MAPS) { const t = m?.[k]; if (t && !mine.has(t)) { mine.add(t); holders.set(t, (holders.get(t) || 0) + 1); } } return m; },
    own(m) { own.add(m); return m; },
    release() {
      for (const t of mine) { const n = holders.get(t) - 1; if (n > 0) holders.set(t, n); else { holders.delete(t); t.dispose(); } }
      for (const m of own) m.dispose();
      mine.clear(); own.clear();
    },
  };
}

const FALLBACK_PBR = { decal: [1, 0], signs: [0.6, 0], grate: [0.6, 0.5], fence: [0.6, 0.5], awning: [0.9, 0], roof: [0.9, 0], tent: [0.45, 0.6], dmatte: [0.85, 0], dpaint: [0.55, 0], dgloss: [0.25, 0], dsack: [0.3, 0], dmetal: [0.38, 0.85], diron: [0.6, 0.6], dsheet: [0.4, 0.85], dgrain: [0.6, 0], dcard: [0.9, 0], dcanvas: [0.9, 0] };

// Build (and cache) the material for a `tx_<name>__<key>` slot.
export function texMaterial(R, name, ex = {}, vc = true) {
  const key = name + JSON.stringify(ex) + vc;
  if (mats.has(key)) return mats.get(key);
  const p = (async () => {
    const maps = ex.maps || TEX[name] || 'c', clamp = !!ex.clamp || isAtlas(name);
    const lo = R.q.detail === 0;
    const [c, n, o, e] = await Promise.all([
      maps.includes('c') ? tex(R, name + '_c', true, clamp) : null,
      maps.includes('n') && !lo ? tex(R, name + '_n', false, clamp) : null,
      maps.includes('o') && !lo ? tex(R, name + '_o', false, clamp) : null,
      maps.includes('e') ? tex(R, name + '_e', true, clamp) : null,
    ]);
    const surf = ex.unlit ? null : surfaceOf(name, ex, R.q, !!n && maps.includes('p'));
    // on the minimal tier the surface maps are dropped; fall back to what they average
    const fb = !o ? FALLBACK_PBR[name] || (name.startsWith('scan_') ? [0.7, 0] : null) : null;
    const m = ex.unlit ? new THREE.MeshBasicMaterial({ map: c, vertexColors: vc }) : new THREE.MeshStandardMaterial({ map: c, vertexColors: vc, roughness: ex.rough ?? (o ? 1 : fb?.[0] ?? 0.7), metalness: ex.metal ?? (o ? 1 : fb?.[1] ?? 0) });
    m.name = 'tx_' + name; m.userData = { ...ex, tex: name };
    if (ex.color) m.color.set(ex.color);
    if (ex.gain) m.color.multiplyScalar(ex.gain);
    if (isDetail(name)) m.color.multiplyScalar(1 / DETAIL);
    const dress = dressOf(name); if (dress) m.userData.dress = dress;
    if (surf) {
      m.userData.finish = surf.finish;
      if (surf.pom) { m.userData.pom = surf.pom; if (!surf.march) m.userData.still = true; }
    }
    if (m.isMeshStandardMaterial) {
      // These maps load unflipped, so green points against v, as in glTF.
      if (n) { m.normalMap = n; const b = ex.bump ?? 1; m.normalScale.set(b, -b); }
      if (o) { m.roughnessMap = o; m.metalnessMap = o; m.aoMap = o; m.aoMapIntensity = 0.8; }
      if (e) { m.emissiveMap = e; m.emissive.set(0xffffff); m.emissiveIntensity = ex.emit_k ?? 3; }
      else if (ex.emit_k) { m.emissiveMap = c; m.emissive.set(ex.emit || 0xffffff); m.emissiveIntensity = ex.emit_k; }
      if (ex.env !== undefined) m.envMapIntensity = ex.env;
    }
    if (ex.alpha === 'test' || ex.alpha === 1) m.alphaTest = ex.cut ?? 0.5;
    else if (ex.alpha) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    if (ex.opacity !== undefined) { m.transparent = true; m.opacity = ex.opacity; }
    if (ex.double) m.side = THREE.DoubleSide;
    return m;
  })();
  mats.set(key, p); return p;
}

// True while the renderer is the engine skeleton's stand-in (flat colours, no environment).
const bareOf = new WeakMap();
export const bare = R => { if (!bareOf.has(R)) bareOf.set(R, !R.stashSet && !R.material('brick').map && !R.scene.environment); return bareOf.get(R); };

let envTex = null;
export function envMap(R) {
  if (!envTex) { const pm = new THREE.PMREMGenerator(R.renderer); envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
  return envTex;
}

const FALLBACK = { concrete: 0x77756f, concrete_dark: 0x4a4a48, concrete_rough: 0x6e6a64, asphalt: 0x3a3b3c, asphalt_wet: 0x2c2e30, pavement: 0x7d7a74, brick: 0x7a4a3a, brick_dark: 0x4e3a32, brick_painted: 0x9a9488,
  plaster: 0xa8a498, plaster_peeling: 0x8c8676, plaster_dirty: 0x77725f, wallpaper: 0x8a8068, wallpaper_old: 0x6f6a55, ceiling_tile: 0x9a9a90, carpet: 0x5a4a40, carpet_dirty: 0x4c4438, wood_floor: 0x6a4c34, wood_dark: 0x3a2a20,
  wood_light: 0x9a7a58, wood_worn: 0x6e6252, marble: 0xb8b4aa, marble_dark: 0x3a3c3a, granite: 0x6a6a68, stone_tile: 0x8a867c, tile_white: 0xc8c8bc, tile_green: 0x5a7a68, tile_dirty: 0xa8a48c, terrazzo: 0x8a8880, linoleum: 0x7a7464,
  metal_brushed: 0x9a9ea2, metal_dark: 0x34363a, metal_rust: 0x6a4430, metal_painted: 0x5a6a60, metal_grate: 0x3a3c3e, metal_diamond: 0x6a6c70, chrome: 0xc0c4c8, brass: 0xa08040, copper: 0x9a5a38, corrugated: 0x7a7c7a,
  roof_tar: 0x333333, roof_gravel: 0x666460, leather_red: 0x6a1a18, leather_black: 0x1a1a1a, fabric: 0x8a8070, fabric_dark: 0x3a3834, fabric_office: 0x4a4e52, curtain: 0x8a7a60, plastic: 0x808080, plastic_beige: 0xb0a890, rubber: 0x1c1c1c,
  cardboard: 0x8a6c48, facade_office: 0x6a7070, facade_glass: 0x4a5a60, facade_brick: 0x6a4a3c, facade_old: 0x7a7468, rock: 0x55565a, dirt: 0x4a4034, foliage: 0x3a5a30, glass_dirty: 0x6a7a74, mirror: 0xaaaaaa };
const fb = new Map();
function fallback(m) {
  if (fb.has(m.name)) return fb.get(m.name);
  const id = m.name.slice(4).split(/__|\./)[0], u = m.userData || {};
  const metal = /metal|chrome|brass|copper|mirror/.test(id);
  const o = new THREE.MeshStandardMaterial({ color: u.tint ?? FALLBACK[id] ?? 0x777777, roughness: u.rough ?? (metal ? 0.4 : 0.8), metalness: u.metal ?? (metal ? 0.7 : 0) });
  if (id.startsWith('glass')) Object.assign(o, { transparent: true, opacity: 0.3, roughness: 0.1 });
  if (u.emit) { o.emissive.set(u.emit); o.emissiveIntensity = u.emit_k ?? 2; }
  o.name = m.name; fb.set(m.name, o); return o;
}

// Desktop `high` and `ultra` afford extra dressing. Nodes flagged `rich` show only there and `lean` ones only elsewhere.
export const rich = q => q.detail >= 3 && !q.handheld;

// Load a finale glb through the renderer, bind runtime textures and collapse repeated nodes into instances.
// Returns { root, node(name), glow: {key: material}, marks, extras, inst: {name: InstancedMesh[]} }.
export async function load(R, file, o = {}) {
  const path = file.includes('/') ? file : A + file + '.glb';
  const src = await R.assets.gltf(path);
  const isBare = bare(R);
  const root = isBare ? src.scene.clone(true) : await R.loadModel(path, o.gfx);
  const extras = src.scene.userData || {};
  const glow = {}, own = new Map(), jobs = [], L = lease();
  const meshes = [], used = new Map(); root.traverse(n => { if (n.isMesh) meshes.push(n); });
  // Original material names survive in the source gltf even if the renderer renamed them.
  const srcMat = new Map(); src.scene.traverse(n => { if (n.isMesh && !Array.isArray(n.material)) srcMat.set(n.geometry, n.material); });
  for (const n of meshes) {
    const sm = srcMat.get(n.geometry) || n.material, name = sm.name || '', ex = sm.userData || {};
    const flags = { ...(n.parent?.userData || {}), ...n.userData };
    if (n.name.startsWith('col_')) { n.visible = false; continue; }
    if (flags.shade) { asShadow(n); if (!R.q.shadows) n.visible = false; continue; }
    if (isBare) { n.castShadow = !flags.noshadow; n.receiveShadow = true; }
    if (flags.noshadow) n.castShadow = false;
    if (flags.detail && R.q.detail < flags.detail) n.visible = false;
    if ((flags.rich && !rich(R.q)) || (flags.lean && rich(R.q))) { n.visible = false; continue; }
    const vc = !!n.geometry.attributes.color;
    if (name.startsWith('tx_')) {
      const t = ex.tex || name.slice(3).split('__')[0];
      if (isDetail(t) && !n.geometry.attributes.uv) projectUV(n.geometry, 1 / (TILE[t] * (ex.tile || 1)), t === 'dgrain');
      jobs.push(texMaterial(R, t, ex, vc).then(m => {
        L.hold(m); const g = n.geometry; used.set(m, (used.get(m) || 0) + (g.index ? g.index.count : g.attributes.position.count) / 3);
        if (o.own?.includes(t) || ex.own) { if (!own.has(m)) { const c = L.own(m.clone()); own.set(m, c); glow[t] = c; } n.material = own.get(m); } else n.material = m;
        if (m.transparent || m.isMeshBasicMaterial || ex.noshadow) n.castShadow = false;
        if (m.userData.still || flags.norelief) n.userData.pom = false;
        if (m.transparent) n.renderOrder = 2;
        if (isBare && m.metalness > 0.3 && !m.metalnessMap) { m.envMap = envMap(R); m.envMapIntensity = ex.env ?? 0.6; }
      }));
    } else if (name.startsWith('glow_')) {
      const k = name.slice(5);
      if (!glow[k]) { const m = new THREE.MeshStandardMaterial({ color: 0x080808, emissive: ex.glow || '#ffffff', emissiveIntensity: ex.glow_k ?? 3, roughness: 0.4 }); m.name = name; m.userData.k = ex.glow_k ?? 3; m.userData.finish = false; if (ex.double) m.side = 2; glow[k] = L.own(m); }
      n.material = glow[k]; n.castShadow = false;
    } else if (name.startsWith('glass_')) {
      if (!own.has(sm)) { const m = new THREE.MeshStandardMaterial({ color: sm.color, transparent: true, opacity: ex.glass ?? 0.25, roughness: sm.roughness ?? 0.08, metalness: 0, side: 2, depthWrite: false }); m.name = name; m.userData.finish = { kind: 'glass' }; if (isBare) m.envMap = envMap(R); own.set(sm, m); glow[name] = L.own(m); }
      n.material = own.get(sm); n.castShadow = false; n.renderOrder = 3;
    } else if (name.startsWith('pal_')) {
      const m = n.material; if (vc && !m.vertexColors) { m.vertexColors = true; m.needsUpdate = true; }
      if (isBare && m.metalness > 0.3) { m.envMap = envMap(R); m.envMapIntensity = 0.6; }
    } else if (name.startsWith('lib_') && isBare) {
      n.material = fallback(sm); if (n.material.metalness > 0.3) { n.material.envMap = envMap(R); n.material.envMapIntensity = 0.5; }
    }
  }
  await Promise.all(jobs);
  fit(R, used);
  // instances
  const inst = {};
  if (o.instance !== false) {
    root.updateMatrixWorld(true);
    const groups = new Map();
    root.traverse(n => { if (n.userData?.inst) { const k = n.parent.uuid + n.userData.inst; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(n); } });
    const inv = new THREE.Matrix4(), mm = new THREE.Matrix4();
    for (const list of groups.values()) {
      const first = list[0], parent = first.parent, name = first.userData.inst;
      if ((first.userData.detail && R.q.detail < first.userData.detail) || (first.userData.rich && !rich(R.q)) || (first.userData.lean && rich(R.q))) { for (const n of list) n.removeFromParent(); continue; }
      inv.copy(parent.matrixWorld).invert();
      const parts = []; first.traverse(c => { if (c.isMesh) parts.push(c); });
      const local = parts.map(c => new THREE.Matrix4().copy(first.matrixWorld).invert().multiply(c.matrixWorld));
      inst[name] = parts.map((c, i) => {
        const im = new THREE.InstancedMesh(c.geometry, c.material, list.length);
        list.forEach((n, j) => im.setMatrixAt(j, mm.multiplyMatrices(inv, n.matrixWorld).multiply(local[i])));
        im.castShadow = c.castShadow; im.receiveShadow = c.receiveShadow; im.renderOrder = c.renderOrder; im.name = 'inst_' + name; im.userData = { ...c.userData, inst: name };
        im.computeBoundingSphere(); parent.add(im); return im;
      });
      for (const n of list) n.removeFromParent();
    }
  }
  let marks = {}; try { marks = JSON.parse(extras.marks || '{}'); } catch {}
  const data = (k, d = []) => { try { return extras[k] ? JSON.parse(extras[k]) : d; } catch { return d; } };
  return { root, glow, marks, extras, inst, data, lights: data('lights'), node: n => root.getObjectByName(n), hold: L.hold, dispose: L.release };
}

// Soft round sprite used for halos, fog cards and flares.
const sprites = {};
export function sprite(kind = 'glow') {
  if (sprites[kind]) return sprites[kind];
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  if (kind === 'glow' || kind === 'soft') {
    const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    const st = kind === 'glow' ? [[0, 1], [0.12, 0.6], [0.35, 0.18], [1, 0]] : [[0, 0.8], [0.5, 0.35], [1, 0]];
    for (const [t, a] of st) g.addColorStop(t, `rgba(255,255,255,${a})`);
    x.fillStyle = g; x.fillRect(0, 0, S, S);
  } else if (kind === 'fog') {
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 40; i++) {
      const a = r() * 6.28, d = r() * S * 0.24, px = S / 2 + Math.cos(a) * d, py = S / 2 + Math.sin(a) * d, rr = S * (0.1 + r() * 0.16);
      const g = x.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    }
  } else if (kind === 'beam') {
    const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.4, 'rgba(255,255,255,0.3)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S); x.globalCompositeOperation = 'destination-in';
    const h = x.createLinearGradient(0, 0, S, 0); h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.5, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = h; x.fillRect(0, 0, S, S);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (sprites[kind] = t);
}

// Many camera-facing additive halos in one draw call. list: [[x,y,z,size,[r,g,b]]]
export function halos(list, o = {}) {
  const n = list.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  list.forEach((h, i) => { pos.set(h.slice(0, 3), i * 3); size[i] = h[3]; col.set(h[4] || [1, 1, 1], i * 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: sprite(o.kind || 'glow') }, k: { value: o.k ?? 1 }, scale: { value: 500 }, fogK: { value: o.fog ?? 0 } },
    vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float scale; uniform float fogK; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); float s = length(modelMatrix[0].xyz); gl_PointSize = min(size*s*scale/max(-mv.z,0.1), 900.); vC = color*exp(-fogK*max(-mv.z,0.)); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform sampler2D map; uniform float k; varying vec3 vC; void main(){ float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(vC*a*k, 1.); }',
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  });
  const p = new THREE.Points(g, m); p.renderOrder = 5; p.userData.noAO = true;
  const v = new THREE.Vector2();
  p.onBeforeRender = (r, s, cam) => { r.getDrawingBufferSize(v); m.uniforms.scale.value = v.y * 0.5 * cam.projectionMatrix.elements[5]; };
  return p;
}

// Crossed additive cards that fake a shaft of light from `from` toward `to`.
export function shaft(from, to, w0, w1, color = 0xffffff, k = 0.3) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a), L = d.length(); d.normalize();
  const u = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), v = new THREE.Vector3().crossVectors(d, u);
  const P = [], U = [], I = [];
  for (let i = 0; i < 3; i++) {
    const an = i * Math.PI / 3, s = u.clone().multiplyScalar(Math.cos(an)).addScaledVector(v, Math.sin(an)), o = P.length / 3;
    for (const [c, w, sg, uu, vv] of [[a, w0, -1, 0, 1], [a, w0, 1, 1, 1], [b, w1, 1, 1, 0], [b, w1, -1, 0, 0]]) { const p = c.clone().addScaledVector(s, sg * w / 2); P.push(p.x, p.y, p.z); U.push(uu, vv); }
    I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: sprite('beam'), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: 2, fog: false }));
  m.renderOrder = 6; m.userData.noAO = true; m.userData.L = L; return m;
}

// A light that belongs to the set. Uses the renderer's budgeted lights when available.
export function light(ctx, d) {
  const { R, root } = ctx;
  if (bare(R)) {
    const l = d.type === 'spot' ? new THREE.SpotLight(d.color ?? 0xffffff, d.intensity ?? 20, d.range ?? 20, d.angle ?? 0.6, d.penumbra ?? 0.6, 1.6) : new THREE.PointLight(d.color ?? 0xffffff, d.intensity ?? 10, d.range ?? 12, 1.6);
    l.position.fromArray(d.pos); root.add(l);
    if (l.target && d.target) { l.target.position.fromArray(d.target); root.add(l.target); }
    if (d.shadow && R.q.shadows) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.002; }
    return l;
  }
  return R.addLight(d);
}

// Keep a fixed pool of point lights on whichever sources are nearest the camera.
export function lightPool(ctx, sources, n) {
  const { R } = ctx; n = Math.max(1, Math.min(n ?? 6, R.q.lights || 2, sources.length));
  const pool = Array.from({ length: n }, (_, i) => { const s = sources[i]; const l = light(ctx, { type: 'point', ...s, shadow: false }); return { l, s, base: l?.intensity ?? s.intensity }; });
  const cam = new THREE.Vector3(); let t = 1;
  return {
    pool, sources,
    update(dt) {
      t += dt; if (t < 0.25 && dt > 0) return; t = 0;
      R.camera.getWorldPosition(cam);
      const near = sources.filter(s => !s.off).map(s => [s, (s.pos[0] - cam.x) ** 2 + (s.pos[1] - cam.y) ** 2 + (s.pos[2] - cam.z) ** 2]).sort((a, b) => a[1] - b[1]);
      pool.forEach((p, i) => {
        const s = near[i]?.[0], l = p.l?.light || p.l; if (!l) return;
        if (!s) { l.intensity = 0; return; }
        p.s = s; l.position?.fromArray(s.pos); l.color?.set?.(s.color ?? 0xffffff); if ('distance' in l) l.distance = s.range ?? 12; l.intensity = (s.intensity ?? 10) * (s.k ?? 1);
      });
    },
  };
}

// Lighting stand-in used only with the skeleton renderer, so sets can be judged before gfx lands.
export function bareEnv(ctx, o = {}) {
  const { R, root } = ctx; if (!bare(R)) return null;
  const saved = []; R.scene.traverse(n => { if ((n.isHemisphereLight || n.isDirectionalLight) && n.parent === R.scene) { saved.push([n, n.intensity, n.castShadow]); n.intensity = 0; n.castShadow = false; } });
  const prev = { env: R.scene.environment, ei: R.scene.environmentIntensity, fog: R.scene.fog };
  R.scene.environment = envMap(R); R.scene.environmentIntensity = o.env ?? 0.3;
  if (o.fog) R.scene.fog = new THREE.FogExp2(o.fog[0], o.fog[1]);
  const hemi = new THREE.HemisphereLight(o.sky ?? 0xffffff, o.ground ?? 0x202020, o.hemi ?? 0.5); root.add(hemi);
  let sun = null;
  if (o.sun) {
    sun = new THREE.DirectionalLight(o.sun.color ?? 0xffffff, o.sun.intensity ?? 2); const d = new THREE.Vector3(...o.sun.dir).normalize(), c = new THREE.Vector3(...(o.sun.at || [0, 0, 0])), r = o.sun.r ?? 30;
    sun.position.copy(c).addScaledVector(d, r * 2); sun.target.position.copy(c); root.add(sun, sun.target);
    if (R.q.shadows) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 4 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; }
  }
  const bg = o.bg !== undefined ? new THREE.Color(o.bg) : null;
  return { hemi, sun, update() { if (bg) R.scene.background = bg; R.scene.environmentIntensity = o.env ?? 0.3; },
    dispose() { for (const [n, i, c] of saved) { n.intensity = i; n.castShadow = c; } R.scene.environment = prev.env; R.scene.environmentIntensity = prev.ei; R.scene.fog = prev.fog; } };
}

// Drive self-animating models: any descendant mesh rendering pulls one update per frame.
export function autoAnimate(V, obj, tick) {
  let last = -1, manual = false, mesh = null;
  obj.traverse(n => { if (!mesh && n.isMesh) mesh = n; });
  const st = { manual: () => { manual = true; } };
  if (mesh) mesh.onBeforeRender = () => {
    if (manual) return;
    const g = V.g, now = g ? g.time : performance.now() / 1000;
    if (now === last) return; const dt = last < 0 ? 0.016 : Math.min(0.1, Math.max(0, now - last)); last = now; tick(dt);
  };
  return st;
}

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.redraw = fn => { fn(x, w, h); t.needsUpdate = true; }; return t;
}

// Per-beat presentation state written by the simulation (see ../lib/stage.js).
export const fin = g => (g.fin && g.fin.gen === g.gen ? g.fin : EMPTY);
const EMPTY = {};

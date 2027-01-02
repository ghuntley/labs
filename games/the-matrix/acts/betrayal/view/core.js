// Loading, materials and small effects shared by the act 3 views.
import * as THREE from '../../../vendor/three.module.min.js';
import { RoomEnvironment } from '../../../vendor/addons/environments/RoomEnvironment.js';
import { canvasTex, once, decalMat, trimCache, dropCached } from './decals.js';
import { surface, texCap } from './surface.js';
export { THREE, canvasTex, once };

const DIR = 'assets/betrayal/';

/** True while gfx/ is the engine skeleton's stand-in. */
export const isFallback = R => !R.stashSet && String(R.loadModel).includes('root.userData.gltf = g');
export const fxFallback = V => /decal\(kind, pos, normal, o = \{\}\) \{\}/.test(String(V.fx?.decal));

let envTex = null;
export function envMap(R) { if (!envTex) { const p = new THREE.PMREMGenerator(R.renderer); envTex = p.fromScene(new RoomEnvironment(), 0.03).texture; p.dispose(); } return envTex; }

const glowTex = () => once('glow', () => canvasTex(64, 64, (c, w) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); }));
const puffTex = () => once('puff', () => canvasTex(128, 128, c => { for (let i = 0; i < 14; i++) { const x = 34 + ((i * 37) % 60), y = 34 + ((i * 53) % 60), r = 20 + (i * 7) % 16, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); } }));
const beamTex = () => once('beam', () => canvasTex(64, 128, (c, w, h) => { const d = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = (x + .5) / w * 2 - 1, v = y / h, a = Math.exp(-u * u * 5) * Math.pow(1 - v, 1.4) * Math.min(1, v * 12); d.data.set([255, 255, 255, a * 255], (y * w + x) * 4); } c.putImageData(d, 0, 0); }, { flip: true }));
export { glowTex, puffTex, beamTex };

// ---------------------------------------------------------------- caches
// Prepared models, materials and textures are shared between sets. Entries unused for a chapter or two
// are dropped, and everything goes once the player has left act 3 for a while.
const mats = new Map(), texs = new Map(), models = new Map();
let epoch = 0, chapter = null, users = 0, idleT = 0, host = null, swept = false, hooked = null;
const IDLE_MS = 20000;

function texture(V, name, o, s) {
  if (!texs.has(name)) texs.set(name, V.assets.texture(`${DIR}tex/${name}.webp`, o).then(t => shrink(t, texCap(name, V.q, s))).catch(e => { texs.delete(name); throw e; }));
  return texs.get(name);
}
/**
 * Maps from the act 3 pack for a material built in code: `{ map, normalMap, orm }`. They live as long as
 * the model `owner` (a set or kit name) that the caller holds through `load`.
 */
export async function maps(V, name, owner, { repeat = true, own = { finish: {} } } = {}) {
  const e = models.get(owner), key = 'maps:' + name + (repeat ? '' : '!'), list = [name, name + '_n', name + '_o'];
  e?.mats.add(key);
  if (!mats.has(key)) mats.set(key, { p: Promise.resolve(null), m: { userData: {}, dispose() {} }, src: { name }, tex: list });
  const s = { ...own, own: true }, o = { flipY: false, repeat }, data = V.q.detail > 0;
  const [map, normalMap, orm] = await Promise.all([texture(V, list[0], { ...o, srgb: true }, s), data && texture(V, list[1], o, s), data && texture(V, list[2], o, s)]);
  return { map, normalMap: normalMap || null, orm: orm || null };
}
/** Keep decoded textures within the tier's limit on small devices. */
function shrink(t, max) {
  const img = t.image, big = Math.max(img?.width || 0, img?.height || 0);
  if (!max || big <= max || max > 1024) return t;
  const c = document.createElement('canvas'), k = max / big; c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
  t.dispose(); t.image = c; t.needsUpdate = true; return t;
}
const freeCanvas = t => { t.dispose(); if (t.image?.getContext) t.image.width = t.image.height = 1; };

/** Drop models unused for more than `keep` chapters, with whatever only they needed. -1 drops all that is idle. */
export function trim(keep = 1) {
  let dropped = 0;
  for (const [name, e] of models) {
    if (!e.scene || e.live > 0 || epoch - e.used <= keep) continue;
    models.delete(name); dropped++;
    e.scene.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); });
    for (const m of e.src) { m.map?.dispose(); m.dispose(); }
    host?.assets.release?.(`g:${DIR}${name}.glb`);
  }
  const want = new Set(), wantTex = new Set();
  for (const e of models.values()) for (const k of e.mats) want.add(k);
  for (const [k, e] of mats) {
    if (want.has(k) || !e.m) { for (const t of e.tex) wantTex.add(t); continue; }
    mats.delete(k);
    if (e.m.userData.kind === 'd') dropCached('d:' + e.src.name.slice(2));
    else { if (e.m.alphaMap) freeCanvas(e.m.alphaMap); if (e.m !== e.src) e.m.dispose(); }
  }
  for (const [name, p] of texs) {
    if (wantTex.has(name)) continue;
    texs.delete(name); p.then(freeCanvas, () => {}); host?.assets.release?.(`t:${DIR}tex/${name}.webp:`);
  }
  if (!models.size && !users) { trimCache(); envTex?.dispose(); envTex = null; if (keep < 0) host?.assets.release?.(`:${DIR}`); }
  return dropped;
}
export const cacheStats = () => ({ models: [...models.keys()], materials: mats.size, textures: texs.size, users });

function enter(V) {
  host = V; clearTimeout(idleT);
  // The shell sweeps between chapters, including those after this act has ended.
  if (V.assets?.onTrim && hooked !== V.assets) { hooked = V.assets; hooked.onTrim(keep => { epoch++; swept = true; chapter = null; trim(keep); }); }
  if (V.g && V.g !== chapter?.deref()) { chapter = new WeakRef(V.g); if (!swept) { epoch++; trim(V.q?.keep ?? 1); } }
  swept = false;
}
/** Hold the caches while a set is built. Returns the release. */
export function retain(V) {
  enter(V); users++;
  const held = [];
  const hold = name => { const e = models.get(name); if (e) { e.live++; held.push(e); } };
  let done = false;
  const release = () => {
    if (done) return; done = true;
    for (const e of held) { e.live--; e.used = epoch; }
    if (--users > 0) return;
    clearTimeout(idleT);
    idleT = setTimeout(() => { if (!users) { chapter = null; trim(-1); } }, IDLE_MS);
  };
  release.hold = hold;
  return release;
}

/** Clear glass: a smooth dielectric whose reflections keep their strength while the body stays clear. */
function clearGlass(fb, env) {
  if (fb) return new THREE.MeshStandardMaterial({ color: 0x889999, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.18, depthWrite: false, ...env(1) });
  const m = new THREE.MeshStandardMaterial({ color: 0x303836, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.12, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
#if !defined(MX_LITE)
{ float fr = 0.04 + 0.96 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 5.0);
  gl_FragColor = vec4(min(totalDiffuse * diffuseColor.a + totalSpecular, vec3(100.0)), diffuseColor.a + (1.0 - diffuseColor.a) * fr); }
#else
gl_FragColor.rgb *= gl_FragColor.a;
#endif`).replace('#include <fog_fragment>', `#if defined(MX_FOG_ON) && defined(MX_LITE)
{ vec4 fg = mxFogLite(vMxFogD); gl_FragColor.rgb = mix(gl_FragColor.rgb, fg.rgb * gl_FragColor.a, fg.a); }
#elif defined(MX_FOG_ON)
{ vec4 fg = mxFog(vMxFogW); gl_FragColor.rgb = mix(gl_FragColor.rgb, fg.rgb * gl_FragColor.a, fg.a); }
#endif`);
  };
  m.customProgramCacheKey = () => 'btr-glass';
  return m;
}

const hooks = new Map();
/** Let an area adjust the material made for one of its surfaces: `onSurface('shop_screens', (m, V, s) => ...)`. */
export function onSurface(tex, fn) { hooks.set(tex, fn); }

function material(V, src, hasColor, owner) {
  const u = src.userData || {}, key = src.name + (hasColor ? '' : '!'), q = V.q;
  owner.mats.add(key);
  // The full renderer supplies reflections from probes of the set itself.
  const fb = isFallback(V.R), env = k => (fb ? { envMap: envMap(V.R), envMapIntensity: k } : {});
  if (mats.has(key)) return mats.get(key).p;
  const tex = [], maps = q.detail > 0;
  const get = (name, o, s) => { tex.push(name); return texture(V, name, { flipY: false, ...o }, s); };
  // Bind colour, normal and packed occlusion/roughness/metalness, and describe the surface for relief and finish.
  const dress = async (m, s) => {
    const o = { repeat: s.repeat };
    const [c, n, r] = await Promise.all([s.map && get(s.map, { ...o, srgb: true }, s), maps && get(s.normal, o, s), maps && get(s.orm, o, s)]);
    if (c) m.map = c;
    if (n) {
      m.normalMap = n; m.normalScale.set(s.bump, -s.bump);
      m.roughnessMap = r; m.roughness = 1;
      if (s.ao) m.aoMap = r;
      if (s.metal) { m.metalnessMap = r; m.metalness = 1; } else if (s.map) m.metalness = 0;
      if (s.pom && !fb) m.userData.pom = { ...s.pom };
    }
    m.userData.finish = { ...s.finish };
    return m;
  };
  const p = (async () => {
    let m;
    switch (u.kind) {
      case 'std': {
        const s = surface(src.name, u.surf);
        if (s.unlit) {
          m = new THREE.MeshBasicMaterial({ map: await get(s.map, { repeat: s.repeat, srgb: true }, s), color: new THREE.Color(s.emitc || '#ffffff').multiplyScalar(s.unlit), vertexColors: hasColor, side: u.double ? THREE.DoubleSide : THREE.FrontSide });
          if (s.cut) m.alphaTest = s.cut;
          if (s.blend) Object.assign(m, { transparent: true, depthWrite: false });
          m.userData.glow = true;
          if (hooks.has(s.tex)) await hooks.get(s.tex)(m, V, s);
          break;
        }
        const phys = (s.coat || s.sheen) && rich(q);
        const base = { roughness: u.rough, metalness: u.metal, vertexColors: hasColor, side: u.double ? THREE.DoubleSide : THREE.FrontSide };
        m = await dress(phys ? new THREE.MeshPhysicalMaterial({ ...base, clearcoat: s.coat || 0, clearcoatRoughness: s.coatr ?? 0.1, sheen: s.sheen || 0, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.6, 0.6, 0.6) }) : new THREE.MeshStandardMaterial(base), s);
        if (s.own) {
          if (s.cut) m.alphaTest = s.cut;
          if (s.blend) { Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); m.aoMap = null; m.userData.finish = false; m.userData.blend = true; }
          if (s.opacity) Object.assign(m, { transparent: true, opacity: s.opacity, depthWrite: false });
          if (s.emit) { m.emissive.set(s.emitc || '#ffffff'); m.emissiveIntensity = s.emit; m.emissiveMap = m.map; }
        }
        if (u.tex === 'shade') {
          // Lampshade cloth, lit from inside.
          m.color.set(0xe8c8a0); m.vertexColors = false; m.emissive.set(0xffb870); m.emissiveIntensity = 0.9; m.emissiveMap = m.map;
        }
        if (u.metal > 0.3 || u.rough < 0.3) Object.assign(m, env(u.metal > 0.3 ? 0.9 : 0.5));
        if (!fb) m.shadowSide = THREE.DoubleSide;   // single-sided shells must still block the sun
        if (s.own && hooks.has(s.tex)) await hooks.get(s.tex)(m, V, s);
        break;
      }
      case 'marks': {
        m = await dress(new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: hasColor, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), { ...surface('marks.m'), ao: false });
        m.userData.finish = false;
        break;
      }
      case 'e': m = new THREE.MeshBasicMaterial({ color: new THREE.Color(u.col).multiplyScalar(u.k) }); m.userData.glow = true; break;
      case 'd': {
        m = decalMat(src.name.slice(2)); if (!hasColor && m.vertexColors) m.vertexColors = false;
        if (maps && !m.transparent && !m.emissiveMap) {
          const glossy = m.userData.gloss, [n, r] = await Promise.all([get('noise_n', { repeat: true }), get(glossy ? 'smudge_o' : 'noise_s_o', { repeat: true })]);
          m.normalMap = n; m.normalScale.set(0.5, -0.5); m.roughnessMap = r; m.roughness = 1;
        }
        break;
      }
      case 'glass': m = clearGlass(fb, env); break;
      case 'glassd': m = await dress(new THREE.MeshStandardMaterial({ color: 0x14191b, roughness: 0.1, metalness: 0, ...env(0.8) }), surface('none.d')); break;
      case 'mirror': m = new THREE.MeshStandardMaterial({ color: 0x9a9a90, roughness: 0.08, metalness: 1, ...env(1) }); m.userData.finish = false; break;
      case 'water': m = fb ? new THREE.MeshStandardMaterial({ color: 0x15191a, roughness: 0.04, metalness: 0.8, transparent: true, opacity: 0.6, depthWrite: false, ...env(1), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
        : new THREE.MeshStandardMaterial({ color: 0x0a0c0c, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); break;
      case 'puddle': {
        const alphaMap = canvasTex(128, 128, (c, w) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(0.55, '#ddd'); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(0, 0, w, w); });
        alphaMap.colorSpace = THREE.NoColorSpace;
        m = new THREE.MeshStandardMaterial({ color: 0x0a0c0c, roughness: 0.06, metalness: fb ? 0.8 : 0, transparent: true, opacity: 0.7, alphaMap, depthWrite: false, ...env(1), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); break;
      }
      case 'void': m = new THREE.MeshBasicMaterial({ color: 0x030303, side: THREE.DoubleSide }); break;
      default: m = src;
    }
    m.name = src.name; m.userData.kind = u.kind; return m;
  })();
  const e = { p, m: null, src, tex }; mats.set(key, e);
  p.then(m => { e.m = m; }, () => { if (mats.get(key) === e) mats.delete(key); });
  return p;
}

/** Share of the baked occlusion kept under the full renderer. Tiers without screen-space occlusion keep more. */
const bakeShare = V => (isFallback(V.R) ? 1 : V.q?.ao === 0 ? (V.q.gi ? 0.55 : 0.75) : 0.4);
/** Fold the baked light stored in vertex alpha into the tint. */
function foldBake(geo, k) {
  const c = geo.attributes.color; if (!c || c.itemSize < 4 || geo.userData.folded) return;
  geo.userData.folded = true;
  for (let i = 0; i < c.count; i++) {
    const f = 1 + (c.getW(i) - 1) * k;
    c.setXYZW(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f, 1);
  }
  c.needsUpdate = true;
}

/** How much small dressing a tier draws: 0 none, 1 the main layer, 2 all of it. */
export const fineLevel = q => (!q || q.detail < 1 ? 0 : q.detail < 2 || (q.handheld && q.detail < 3) ? 1 : 2);
/** True where the richer of two versions of a model is drawn: desktop high and ultra. */
export const rich = q => !!q && q.detail >= 3 && !q.handheld;

/** Load a built GLB and bind its materials. Resolves to a fresh clone. */
export async function load(V, name, release) {
  enter(V);
  let e = models.get(name);
  if (!e) {
    e = { used: epoch, live: 0, mats: new Set(), src: new Set(), scene: null };
    models.set(name, e);
    const E = e, k = bakeShare(V);
    e.p = (async () => {
      const g = await V.assets.gltf(`${DIR}${name}.glb`), jobs = [], tier = rich(V.q) ? 'hi' : 'lo', gone = [];
      // Geometry built for the other class of device leaves the tree.
      g.scene.traverse(o => { if (o.userData.tier && o.userData.tier !== tier) gone.push(o); });
      for (const o of gone) { o.removeFromParent(); o.traverse(c => { if (c.isMesh) { c.geometry.dispose(); E.src.add(c.material); } }); }
      g.scene.traverse(o => {
        if (!o.isMesh) return;
        let ns = false, baked = false, fine = 0; for (let p = o; p; p = p.parent) { if (p.userData.noshadow) ns = true; if (p.userData.btrbake) baked = true; if (p.userData.fine) fine = p.userData.fine; if (p.userData.nogi) o.userData.noGI = true; if (p.userData.norefl) o.userData.noReflect = true; }
        // Small dressing is thinned out on weaker devices.
        if (fine > fineLevel(V.q)) { o.visible = false; E.src.add(o.material); return; }
        if (baked) foldBake(o.geometry, k);
        E.src.add(o.material);
        jobs.push(material(V, o.material, !!o.geometry.attributes.color, E).then(m => {
          o.material = m; const kind = m.userData.kind;
          const glow = !!m.userData.glow;
          o.castShadow = !ns && !fine && kind === 'std' && !m.transparent && !glow; o.receiveShadow = (kind === 'std' && !glow) || kind === 'd' || kind === 'marks' || kind === 'glassd';
          if (ns || fine) o.userData.noGI = true;
          if (fine || kind === 'marks' || m.userData.blend) { o.userData.noGI = true; o.userData.pom = false; }
        }));
      });
      await Promise.all(jobs);
      scatter(g.scene, tier, fineLevel(V.q));
      for (const m of E.src) if (m.userData?.kind) { m.map?.dispose(); m.dispose(); }
      E.src.clear();
      return (E.scene = g.scene);
    })().catch(err => { if (models.get(name) === E) models.delete(name); throw err; });
  }
  e.used = epoch; release?.hold(name);
  return (await e.p).clone(true);
}
/** Turn prototype nodes that carry a list of placements into instanced meshes under the nodes they belong to. */
function scatter(scene, tier, level) {
  const protos = []; scene.traverse(o => { if (o.userData.inst) protos.push(o); });
  if (!protos.length) return;
  scene.updateMatrixWorld(true);
  const M = new THREE.Matrix4(), L = new THREE.Matrix4(), C = new THREE.Color();
  for (const p of protos) {
    const by = JSON.parse(p.userData.inst), parts = [], inv = p.matrixWorld.clone().invert();
    p.traverse(o => { if (o.isMesh && o.visible) parts.push(o); });
    for (const [grp, list] of Object.entries(by)) {
      const [base, t] = grp.split('@'), fine = /^fine(\d)/.exec(base);
      if ((t && t !== tier) || (fine && +fine[1] > level)) continue;
      let host = scene.getObjectByName(base);
      if (!host) { host = new THREE.Group(); host.name = base; scene.add(host); host.updateMatrixWorld(true); }
      const H = host.matrixWorld.clone().invert().multiply(scene.matrixWorld), tinted = list.some(a => a[12] < 1 || a[13] < 1 || a[14] < 1);
      for (const o of parts) {
        L.multiplyMatrices(inv, o.matrixWorld);
        const im = new THREE.InstancedMesh(o.geometry, o.material, list.length);
        list.forEach((a, i) => { M.set(a[0], a[3], a[6], a[9], a[1], a[4], a[7], a[10], a[2], a[5], a[8], a[11], 0, 0, 0, 1).premultiply(H).multiply(L); im.setMatrixAt(i, M); if (tinted) im.setColorAt(i, C.setRGB(a[12], a[13], a[14])); });
        im.castShadow = o.castShadow && !fine; im.receiveShadow = o.receiveShadow; im.userData = { ...o.userData, ...(fine ? { noGI: true, pom: false } : {}) };
        im.computeBoundingSphere(); im.computeBoundingBox(); host.add(im);
      }
    }
    p.removeFromParent();
  }
}

/** The movable props of one area. */
export async function kitScene(V, release, area) { return load(V, 'kit-' + area, release); }
/** A prototype from a kit wrapped in a group at the origin. */
export function proto(scene, name) { const n = scene.getObjectByName(name); const g = new THREE.Group(); if (n) { const c = n.clone(true); g.add(c); } return g; }

export const std = (color, rough = 0.6, metal = 0, o = {}) => once(`s${color}/${rough}/${metal}/${JSON.stringify(o)}`, () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...o }));
export function mesh(geo, mat, x = 0, y = 0, z = 0, parent) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (parent) parent.add(m); return m; }
/** Mark a mesh's geometry (and optionally its material) as belonging to this instance alone. */
export function own(m, mat = false) { m.userData.own = mat ? 2 : 1; return m; }
export const box = (w, h, d, mat, x, y, z, parent) => own(mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent));

export function sprite(parent, pos, color, size, opacity = 0.5, map = glowTex(), add = true) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, opacity, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
  s.position.fromArray(pos); s.scale.setScalar(size); parent.add(s); return s;
}
const DOWN = new THREE.Vector3(0, -1, 0);
/** Additive light shaft from a to b. */
export function beam(parent, a, b, w0, w1, color = 0xffffff, opacity = 0.15, n = 3) {
  const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-w0 / 2, 0, 0, w0 / 2, 0, 0, w1 / 2, -L, 0, -w1 / 2, -L, 0], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); geo.setIndex([0, 2, 1, 0, 3, 2]);
  const m = new THREE.MeshBasicMaterial({ map: beamTex(), color, opacity, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const g = new THREE.Group(); g.position.copy(A); g.quaternion.setFromUnitVectors(DOWN, D.normalize());
  for (let i = 0; i < n; i++) mesh(geo, m, 0, 0, 0, g).rotation.y = i * Math.PI / n;
  g.userData.mat = m; g.userData.geo = geo; g.userData.o = opacity; parent.add(g); return g;
}
export function dispose(o) { o.traverse(c => { if (c.userData.own) { c.geometry?.dispose(); if (c.userData.own === 2) c.material.dispose(); } if (c.isSprite) c.material.dispose(); if (c.userData.geo) { c.userData.geo.dispose(); c.userData.mat.dispose(); } }); }

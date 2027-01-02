// Scanned surfaces (CC0, packed by tests/the-matrix/training/scans.py). Models name them
// `sc_<id>` or `sc_<id>__<tag>` and carry options as glTF extras; UVs are in metres.
// Phones and lower tiers hold the maps smaller.
import * as THREE from '../../../vendor/three.module.min.js';
import { SCANS } from './scanlist.js';
import { extend, relief, scatter } from './pbr.js';
import * as TX from './tex.js';

export { SCANS };
export const scanFiles = id => ['c', 'n', 'o'].map(s => `assets/training/tex/${id}_${s}.webp`);
export const scanId = name => (name?.startsWith('sc_') ? name.slice(3).split(/__|\./)[0] : null);

// Longest edge kept for colour and for the other maps.
export function scanCaps(q = {}) {
  const t = q.detail ?? 2;
  if (t < 1) return [256, 0];
  if (t < 2) return [512, 256];
  if (q.handheld) return t < 3 ? [512, 256] : [768, 512];
  return t < 3 ? [1024, 512] : [2048, 2048];
}

const held = new Map();   // path|cap -> Promise<Texture>
let users = 0;
// Keep the maps while a set uses them; free their GPU copies when the last set goes.
export function holdScans() {
  users++; let on = true;
  return { dispose() { if (!on) return; on = false; if (--users === 0) for (const p of held.values()) p.then(t => t.dispose(), () => {}); } };
}
function shrink(t, cap) {
  const img = t.image, w = img?.width || 0; if (!cap || w <= cap || typeof document === 'undefined') return t;
  const c = document.createElement('canvas'); c.width = cap; c.height = Math.round(img.height * cap / w);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
  const s = new THREE.Texture(c); s.colorSpace = t.colorSpace; s.wrapS = s.wrapT = t.wrapS; s.flipY = t.flipY; s.anisotropy = t.anisotropy; s.needsUpdate = true;
  return s;
}
function load(A, path, srgb, cap, aniso) {
  const key = path + '|' + cap;
  if (!held.has(key)) { const p = A.texture(path, { srgb, repeat: true, flipY: false, aniso }).then(t => shrink(t, cap)); p.catch(() => held.delete(key)); held.set(key, p); }
  return held.get(key);
}
// Fetch the maps of several surfaces: {id: {c, n, o}}.
export async function loadScans(A, ids, q = {}) {
  const [cc, dc] = scanCaps(q), an = Math.min(8, q.aniso || 4), out = {};
  await Promise.all([...new Set(ids)].filter(id => SCANS[id]).map(async id => {
    const [c, n, o] = scanFiles(id);
    try {
      const [C, N, O] = await Promise.all([load(A, c, true, cc, an), dc ? load(A, n, false, dc, an) : null, dc ? load(A, o, false, Math.min(dc, 512), an) : null]);
      out[id] = { c: C, n: N, o: O };
    } catch (e) { console.warn('scan', id, e); }
  }));
  return out;
}

const json = v => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return undefined; } };

// Broad variation over the surface, so large areas do not show their repeat.
const MACRO = `{ vec2 mq=pbP.xz+vec2(pbP.y*.7,pbP.y*.4); vec4 mn=texture2D(scNoise,mq*scMacro.y);
  diffuseColor.rgb*=1.+(mn.r-.5)*scMacro.x; roughnessFactor=clamp(roughnessFactor+(mn.g-.5)*scMacro.x*.5,.04,1.); }`;

// A standard material for surface `id`.
//   tint    resulting mean colour        mul    extra multiplier
//   scale   multiplies the tile size     rough, metal   resulting means
//   rot     quarter turns are exact      pom    relief depth, 0 for none
//   macro   strength of broad variation  gltf   false for UVs with v up
export function scanMat(id, maps, o = {}, q = {}) {
  const K = SCANS[id], tier = Math.min(4, q.detail ?? 2);
  const avg = new THREE.Color(...K.avg), want = o.tint !== undefined ? new THREE.Color(o.tint) : avg.clone();
  if (o.mul !== undefined) want.multiplyScalar(o.mul);
  const m = new THREE.MeshStandardMaterial({ name: 'scan_' + (o.name || id) });
  m.userData.avg = want.toArray(); m.userData.surface = K.kind;
  const rough = o.rough ?? K.rough, metal = o.metal ?? K.metal;
  if (!maps) { m.color.copy(want); m.roughness = rough; m.metalness = metal; return m; }
  m.color.setRGB(want.r / Math.max(avg.r, 1e-3), want.g / Math.max(avg.g, 1e-3), want.b / Math.max(avg.b, 1e-3));
  const sc = o.scale ?? 1, [tu, tv] = Array.isArray(sc) ? sc.map(s => s * K.tile) : [sc * K.tile, sc * K.tile];
  const fit = t => { if (!t) return null; const c = t.clone(); c.repeat.set(1 / tu, 1 / tv); if (o.rot) c.rotation = o.rot; c.needsUpdate = true; return c; };
  m.map = fit(maps.c);
  const b = o.bump ?? 1, gl = o.gltf !== false;
  let hook = o.hook ? { ...o.hook } : {};
  if (maps.n) {
    m.normalMap = fit(maps.n); m.normalScale.set(b, gl ? -b : b);
    const O = fit(maps.o); m.roughnessMap = O; m.aoMap = O; m.aoMapIntensity = o.ao ?? 1;
    m.roughness = rough / Math.max(K.rough, 0.05);
    if (K.metal > 0.02) { m.metalnessMap = O; m.metalness = metal / K.metal; } else m.metalness = metal;
    if (K.depth > 0) {
      const d = o.pom === undefined ? K.depth * Math.min(1.6, Math.max(0.6, Math.min(tu, tv) / K.tile)) : +o.pom || 0;
      if (d >= [Infinity, 0.008, 0.004, 0.002, 0.0015][tier]) relief(m, d, o.cut === 0 || o.cut === false ? { silhouette: false } : {});
      else hook = { ...hook, key: (hook.key || 'scan') + '-z', unpack: true };
    }
  } else { m.roughness = rough; m.metalness = metal; }
  if (o.double) m.side = THREE.DoubleSide;
  if (o.vcol) m.vertexColors = true;
  const fin = json(o.finish);
  m.userData.finish = fin === false ? false : { kind: K.kind, ...(fin || {}) };
  if (o.macro > 0 && tier > 0) hook = { ...hook, key: (hook.key || 'scan') + '-m', uniforms: { ...hook.uniforms, scNoise: { value: TX.noise4() }, scMacro: { value: new THREE.Vector2(o.macro, 1 / (o.macroM || 14)) } },
    pars: `uniform sampler2D scNoise; uniform vec2 scMacro;\n${hook.pars || ''}`, surf: MACRO + (hook.surf || '') };
  if (fin?.sss > 0) return scatter(m, fin.sss, { kind: K.kind, ...fin, hook, detail: tier });
  return hook.key ? extend(m, hook) : m;
}

// Scanned props (CC0, packed by tests/the-matrix/training/scanprops.py): every prop of a set shares
// one atlas, named `sp_<set>` in the model.
export const propFiles = id => ['c', 'n', 'o'].map(s => `assets/training/props_${id}_${s}.webp`);
export const propId = name => (name?.startsWith('sp_') ? name.slice(3).split('.')[0] : null);
export async function propMat(A, id, q = {}, o = {}) {
  const [cc, dc] = scanCaps(q), an = Math.min(8, q.aniso || 4), [c, n, r] = propFiles(id);
  const get = (p, srgb, cap) => { const key = p + '|' + cap; if (!held.has(key)) { const t = A.texture(p, { srgb, flipY: false, aniso: an }).then(t => shrink(t, cap)); t.catch(() => held.delete(key)); held.set(key, t); } return held.get(key); };
  const m = new THREE.MeshStandardMaterial({ name: 'props_' + id, vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
  m.userData.finish = false; m.userData.pom = false;
  try {
    // Atlases hold many props, so they keep twice what one tiled surface would.
    const [C, N, O] = await Promise.all([get(c, true, cc * 2), dc ? get(n, false, dc * 2) : null, dc ? get(r, false, dc * 2) : null]);
    m.map = C;
    if (N) { m.normalMap = N; m.normalScale.set(1, -1); m.roughnessMap = m.metalnessMap = m.aoMap = O; m.roughness = o.rough ?? 1; m.metalness = o.metal ?? 1; }
  } catch (e) { console.warn('props', id, e); m.color.set(0x555555); }
  if (o.color !== undefined) m.color.set(o.color);
  return o.hook ? extend(m, o.hook) : m;
}

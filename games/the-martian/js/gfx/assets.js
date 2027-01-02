// Loads packed meshes and textures. REV is stamped by tests/the-martian/stamp.mjs.
import * as THREE from './three.js';
import { patch } from './shade.js';

const REV = '99fb1e45';
export const url = (p) => `assets/${p}?v=${REV}`;
const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f().catch((e) => { cache.delete(k); throw e; })); return cache.get(k); };
export const cfg = { aniso: 4, normals: true, half: false, keep: Infinity };
const loaded = new Map(); let epoch = 0;

const TYPES = { u1: Uint8Array, i1: Int8Array, u2: Uint16Array, i2: Int16Array, u4: Uint32Array, f4: Float32Array };

export async function unpack(buf) {
  const raw = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  const n = new DataView(raw).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)));
  const base = 4 + n, out = {};
  for (const k in head.bufs) { const [o, len, t] = head.bufs[k]; out[k] = new TYPES[t](raw, base + o, len); }
  head.buf = out;
  return head;
}
export const pack = (p) => once(p, async () => { const r = await fetch(url(p)); if (!r.ok) throw new Error(`${p}: ${r.status}`); return unpack(await r.arrayBuffer()); });

// decode() can reject on Safari for large images that load fine, so fall back to the load event.
export const image = (p) => once('img:' + p, async () => {
  const i = new Image(); i.src = url(p);
  try { await i.decode(); } catch {
    if (!(i.complete && i.naturalWidth)) await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error(p)); if (i.complete) i.src = url(p) + '&r=1'; });
  }
  return i;
});

// Frees the graphics memory of textures that recent scenes have not drawn. They upload again when needed.
export function sweep(root) {
  epoch++;
  if (cfg.keep === Infinity) return;
  root.traverseVisible((o) => {
    for (const m of [].concat(o.material || [])) {
      for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (loaded.has(m[k])) loaded.set(m[k], epoch);
      for (const U of [m.uniforms, m.userData.U]) if (U) for (const k in U) if (loaded.has(U[k].value)) loaded.set(U[k].value, epoch);
    }
  });
  for (const [t, at] of loaded) if (at >= 0 && epoch - at > cfg.keep) { t.dispose(); loaded.set(t, -1); }
}

export function tex(p, { srgb = true, repeat = false, cap = 2048 } = {}) {
  return once('tex:' + p, async () => {
    let src = await image(p);
    if (cfg.half && src.width >= cap) { const c = document.createElement('canvas'); c.width = src.width / 2; c.height = src.height / 2; c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); src = c; cache.delete('img:' + p); }
    const t = new THREE.Texture(src);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = cfg.aniso; t.needsUpdate = true; loaded.set(t, epoch);
    return t;
  });
}

export function geometry(P, e) {
  const b = P.buf, k = e.k, q = b[k + '.p'], n = q.length / 3;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) pos[i] = e.lo[i % 3] + (q[i] / 65535) * e.ext[i % 3];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(b[k + '.n'], 3, true));
  if (b[k + '.t']) g.setAttribute('uv', new THREE.BufferAttribute(b[k + '.t'], 2, true));
  g.setAttribute('glow', new THREE.BufferAttribute(b[k + '.g'] || new Uint8Array(n), 1, true));
  if (b[k + '.a']) g.setAttribute('occ', new THREE.BufferAttribute(b[k + '.a'], 1, true));
  if (b[k + '.j']) { g.setAttribute('skinIndex', new THREE.BufferAttribute(b[k + '.j'], 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(b[k + '.w'], 4, true)); }
  g.setIndex(new THREE.BufferAttribute(b[k + '.i'], 1));
  g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.shared = true;
  return g;
}

export async function pbr(base, normal, o = {}, look = {}) {
  const [map, orm, nrm] = await Promise.all([tex(base + '.webp'), tex(base + '_m.webp', { srgb: false }), normal && cfg.normals ? tex(base + '_n.webp', { srgb: false }) : null]);
  const m = new THREE.MeshStandardMaterial({ map, aoMap: orm, roughnessMap: orm, metalnessMap: orm, normalMap: nrm, roughness: 1, metalness: 1, ...o });
  return patch(m, { glow: 2.2, model: true, rim: 0.3, ...look });
}
// Per-model shading: thin cloth and leaves let light through.
const CLOTH = '(roughnessFactor - 0.65) * 8.0';
// Planted crops stir in the air and lean away from whoever walks through them.
const SWAY = `
#ifdef USE_INSTANCING
{ vec3 at = instanceMatrix[3].xyz; float ph = at.x * 1.7 + at.z * 2.3, bend = max(position.y, 0.0); bend *= bend * 2.0;
  vec2 away = at.xz - uBody.xz; float d = length(away);
  vec2 push = vec2(sin(uTime * 1.3 + ph), cos(uTime * 1.1 + ph * 1.3)) * 0.05 * uBody.w + away / max(d, 0.05) * (1.0 - smoothstep(0.2, 0.8, d)) * 0.5;
  vec3 lp = transpose(mat3(instanceMatrix)) * vec3(push.x, 0.0, push.y);
  transformed += lp * bend; transformed.y -= length(push) * bend * 0.3; }
#endif
`;
const LOOK = {
  farmkit: { key: 'leaf', vpars: 'uniform vec4 uBody;', vert: SWAY, sss: 0.6, trans: 1.0, scatter: [0.75, 1, 0.4], wear: 0, rim: 0.4, thin: '(diffuseColor.g - diffuseColor.r) * 30.0 + 0.2' },
  flag: { key: 'cloth', sss: 0.3, trans: 0.8, scatter: [1, 0.95, 0.9], wear: 0 },
  tent: { key: 'tent', sss: 0.4, trans: 0.35, scatter: [1, 0.85, 0.7], wear: 0.3, thin: CLOTH },
  hab: { key: 'tent', sss: 0.3, trans: 0.15, scatter: [1, 0.85, 0.7], wear: 0.4, thin: CLOTH },
  habdown: { key: 'tent', sss: 0.3, trans: 0.15, scatter: [1, 0.85, 0.7], wear: 0.4, thin: CLOTH },
  officekit: { wear: 0.6 },
};

// A model: { parts: {name: {geo, at}}, mat, marks }
export const model = (name) => once('m:' + name, async () => {
  const P = await pack(`m/${name}.bin`);
  const mat = await pbr(`m/${name}`, P.normal, name === 'farmkit' ? { side: THREE.DoubleSide } : {}, LOOK[name]);
  const parts = {};
  for (const e of P.parts) parts[e.name] = { geo: geometry(P, e), at: new THREE.Vector3(...e.at) };
  return { name, parts, mat, marks: P.marks || {} };
});

export function instance(M, show = {}, mat = M.mat) {
  const g = new THREE.Group(); g.userData.parts = {};
  for (const k in M.parts) {
    const p = M.parts[k], mesh = new THREE.Mesh(p.geo, mat);
    mesh.position.copy(p.at); mesh.castShadow = mesh.receiveShadow = true; mesh.name = k;
    if (show[k] === false) mesh.visible = false;
    g.add(mesh); g.userData.parts[k] = mesh;
  }
  g.userData.M = M;
  return g;
}
export function prop(M, name, mat = M.mat) {
  const p = M.parts[name]; if (!p) throw new Error(`no prop ${name} in ${M.name}`);
  const mesh = new THREE.Mesh(p.geo, mat); mesh.castShadow = mesh.receiveShadow = true; mesh.name = name;
  return mesh;
}
export const KIT = {};
for (const [kit, names] of Object.entries({
  habkit: 'oxygenator regulator reclaimer console chair stool bunk table med galley stores suitrack tanks hatch rig lamp crate bin',
  farmkit: 'plantA plantB sprout dead spuds sack soilbag',
  tools: 'shovel broom drill wrench carry canister card debris strut logger cairn antenna junk',
  officekit: 'desk ochair gchair conf shelf sofa station wall podium flagus crt wboard newsdesk tvcam files clutter',
  shipkit: 'bay window helm seat rectable bulkhead spool dash',
})) for (const n of names.split(' ')) KIT[n] = kit;

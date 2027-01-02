// Loading, materials and small effects shared by the act 3 views.
import * as THREE from '../../../vendor/three.module.min.js';
import { RoomEnvironment } from '../../../vendor/addons/environments/RoomEnvironment.js';
import { canvasTex, once, decalMat, trimCache } from './decals.js';
export { THREE, canvasTex, once };

const NORMALS = new Set('asphalt brick2 brick brickold cinder concrete floorc grime mosaic oldboards parquet peeling planks rust shutter tileold tin plaster pave corrugated lath'.split(' '));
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

const mats = new Map(), texs = new Map();
function texture(V, name, o) {
  if (!texs.has(name)) texs.set(name, V.assets.texture(`${DIR}tex/${name}.webp`, o).then(t => shrink(t, V.q?.texSize)).catch(e => { texs.delete(name); throw e; }));
  return texs.get(name);
}
/** Keep decoded textures within the tier's limit on small devices. */
function shrink(t, max) {
  const img = t.image, big = Math.max(img?.width || 0, img?.height || 0);
  if (!max || big <= max || max >= 1024) return t;
  const c = document.createElement('canvas'), k = max / big; c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
  t.dispose(); t.image = c; t.needsUpdate = true; return t;
}
let users = 0, trimT = 0;
/** Count live sets; once the last is gone for a while, hand GPU memory back. */
export function retain() {
  users++; clearTimeout(trimT); let done = false;
  return () => {
    if (done) return; done = true;
    if (--users > 0) return;
    trimT = setTimeout(() => {
      if (users > 0) return;
      for (const p of texs.values()) p.then(t => t.dispose(), () => {});
      for (const p of loaded.values()) p.then(s => s.traverse(o => o.geometry?.dispose()), () => {});
      trimCache();
    }, 4000);
  };
}
async function material(V, src, hasColor) {
  const u = src.userData || {}, key = src.name + (hasColor ? '' : '!'), q = V.q;
  // The full renderer supplies reflections from probes of the set itself.
  const fb = isFallback(V.R), env = k => (fb ? { envMap: envMap(V.R), envMapIntensity: k } : {});
  if (mats.has(key)) return mats.get(key);
  const p = (async () => {
    let m;
    switch (u.kind) {
      case 'std': {
        m = new THREE.MeshStandardMaterial({ roughness: u.rough, metalness: u.metal, vertexColors: hasColor, side: u.double ? THREE.DoubleSide : THREE.FrontSide });
        if (u.tex) {
          const rep = u.tex !== 'rug' && u.tex !== 'relief';
          m.map = await texture(V, u.tex, { srgb: true, repeat: rep, flipY: false });
          if (NORMALS.has(u.tex) && q.detail > 0) { m.normalMap = await texture(V, u.tex + '_n', { repeat: true, flipY: false }); m.normalScale.set(0.8, -0.8); }
        }
        if (u.metal > 0.3 || u.rough < 0.3) Object.assign(m, env(u.metal > 0.3 ? 0.9 : 0.5));
        if (!fb) m.shadowSide = THREE.DoubleSide;   // single-sided shells must still block the sun
        break;
      }
      case 'e': m = new THREE.MeshBasicMaterial({ color: new THREE.Color(u.col).multiplyScalar(u.k) }); m.userData.glow = true; break;
      case 'd': m = decalMat(src.name.slice(2)); if (!hasColor && m.vertexColors) { m = m.clone(); m.vertexColors = false; } break;
      case 'glass': m = new THREE.MeshStandardMaterial({ color: 0x889999, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.18, depthWrite: false, ...env(1) }); break;
      case 'glassd': m = new THREE.MeshStandardMaterial({ color: 0x1a2022, roughness: 0.12, metalness: 0.6, ...env(0.8) }); break;
      case 'mirror': m = new THREE.MeshStandardMaterial({ color: 0x9a9a90, roughness: 0.08, metalness: 1, ...env(1) }); break;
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
  mats.set(key, p); return p;
}

/** Load a built GLB and bind its materials. Resolves to a fresh clone. */
const loaded = new Map();
export async function load(V, name) {
  if (!loaded.has(name)) loaded.set(name, (async () => {
    const g = await V.assets.gltf(`${DIR}${name}.glb`), jobs = [];
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      jobs.push(material(V, o.material, !!o.geometry.attributes.color).then(m => {
        o.material = m; const k = m.userData.kind; let ns = false; for (let p = o; p; p = p.parent) if (p.userData.noshadow) ns = true;
        o.castShadow = !ns && k === 'std'; o.receiveShadow = k === 'std' || k === 'd';
        if (ns) o.userData.noGI = true;
      }));
    });
    await Promise.all(jobs); return g.scene;
  })().catch(e => { loaded.delete(name); throw e; }));
  return (await loaded.get(name)).clone(true);
}
/** A prototype from kit.glb wrapped in a group at the origin. */
export async function kitScene(V) { return load(V, 'kit'); }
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

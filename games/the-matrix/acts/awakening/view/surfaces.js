// Binds act 1's own physically based surfaces to loaded models. A material whose glTF extras name a `surf`
// gets base colour, normal and occlusion/roughness/metal maps from assets/awakening/tex, shared between models.
// Surfaces with relief keep height in the normal map's blue channel and are marked userData.pom.
import * as THREE from '../../../vendor/three.module.min.js';
import { SURFACES } from './surfacelist.js';

const path = n => `assets/awakening/tex/${n}.webp`;
const parse = v => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return undefined; } };

// Longest side kept on this device. Phones hold data maps smaller than colour.
function capFor(q, data, atlas) {
  const d = q?.detail ?? 2;
  if (d === 0) return 256;
  if (d === 1) return atlas ? 512 : data ? 256 : 512;
  if (q?.handheld) return atlas ? (data ? 512 : 1024) : data ? 512 : 1024;
  return 4096;
}
function shrink(t, cap) {
  const im = t.image, k = cap / Math.max(im.width, im.height); if (k >= 1 || t.userData.shrunk) return t;
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
  const x = c.getContext('2d'); if (!x) return t;
  x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
  t.image = c; t.userData.shrunk = true; t.needsUpdate = true; return t;
}

export async function surfaceMaps(R, name) {
  const S = SURFACES[name]; if (!S) return null;
  const q = R.q || {}, atlas = !!S.clamp, get = (k, srgb) => R.assets.texture(path(`${name}_${k}`), { srgb, repeat: !atlas, flipY: false, aniso: Math.min(8, q.aniso || 1) }).then(t => (S.decal && k === 'c' ? t : shrink(t, capFor(q, !srgb, atlas))));
  const lite = (q.detail ?? 2) === 0;
  const [c, n, o] = await Promise.all([get('c', true), lite ? null : get('n', false), lite ? null : get('o', false)]);
  return { S, c, n, o };
}

// Apply a surface set to a standard material. `gltf` says the UVs came from a glTF file.
export function applySurface(m, maps, o = {}) {
  const { S, c, n, o: orm } = maps;
  m.map = c;
  if (n) {
    m.normalMap = n; const b = o.bump ?? 1; m.normalScale.set(b, o.gltf === false ? b : -b);
    m.roughnessMap = m.aoMap = orm; m.roughness = o.rough ?? 1; m.aoMapIntensity = 1;
    if (S.metal) { m.metalnessMap = orm; m.metalness = 1; } else m.metalness = 0;
    // The mark also tells the renderer that blue holds height, so relief that is switched off keeps a mark with no depth.
    if (S.pom) m.userData.pom = o.pom === false || o.pom === 0 ? { depth: 0, shadow: 0, silhouette: false } : { depth: typeof o.pom === 'number' ? o.pom : S.pom, shadow: S.shadow ?? 0.7, silhouette: !!S.cut };
  } else { m.roughness = 0.8; m.metalness = 0; }
  if (o.glow) { m.emissive.copy(m.color); m.emissiveMap = c; m.emissiveIntensity = o.glow; }
  if (S.decal) {
    m.transparent = true; m.depthWrite = false; m.opacity = o.opacity ?? 1; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; m.aoMap = null;
    m.userData.finish = false;
  } else {
    const f = { ...(S.kind ? { kind: S.kind } : {}), ...(S.sss ? { sss: S.sss } : {}), ...(parse(m.userData.finish) || {}), ...(o.finish || {}) };
    if (m.userData.finish !== false && Object.keys(f).length) m.userData.finish = f;
  }
  m.needsUpdate = true;
  return m;
}

// ---------------------------------------------------------------- micro surface for flat-coloured props
// Props folded into one palette material have no usable UVs, so a shared detail map (bound as normalMap) is
// projected along the object's dominant axis. It breaks up roughness and adds fine relief and scratches.
const DETAIL_V = 'varying vec3 vAwP; varying vec3 vAwN; varying vec3 vAwX; varying vec3 vAwY;\n';
const DETAIL_VS = `
vAwP = position; vAwN = objectNormal;
vAwX = normalize((modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz); vAwY = normalize((modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
#ifdef USE_INSTANCING
vAwX = normalize((modelViewMatrix * instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz); vAwY = normalize((modelViewMatrix * instanceMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
#endif
`;
const DETAIL_F = 'uniform vec2 awDetailK; varying vec3 vAwP; varying vec3 vAwN; varying vec3 vAwX; varying vec3 vAwY;\n';
const DETAIL_R = `
vec3 awD;
{
  vec3 an = abs(vAwN), p = vAwP * awDetailK.x;
  vec2 uv = an.x > an.y && an.x > an.z ? p.zy : an.y > an.z ? p.xz : p.xy;
  vec3 t = texture2D(normalMap, uv).xyz;
  // Polished things show smudges more than relief.
  float gloss = 1.0 - smoothstep(0.25, 0.6, roughnessFactor);
  roughnessFactor = clamp(roughnessFactor + (t.z - 0.5) * mix(0.3, 0.12, gloss) * awDetailK.y, 0.05, 1.0);
  diffuseColor.rgb *= 1.0 + (t.z - 0.5) * mix(0.12, 0.03, gloss) * awDetailK.y;
  vec2 a = (t.xy * 2.0 - 1.0) * awDetailK.y * mix(0.45, 0.02, gloss);
  awD = an.x > an.y && an.x > an.z ? vec3(0.0, a.y, a.x) : an.y > an.z ? vec3(a.x, 0.0, a.y) : vec3(a.x, a.y, 0.0);
}
`;
const DETAIL_N = 'normal = normalize(normal + vAwX * awD.x + vAwY * awD.y + cross(vAwX, vAwY) * awD.z);\n';

export function addDetail(m, tex, scale = 2.2, k = 1) {
  if (m.userData.awDetail) return m;
  m.userData.awDetail = true; m.normalMap = tex;
  const U = { awDetailK: { value: new THREE.Vector2(scale, k) } };
  m.onBeforeCompile = m.awHook = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = DETAIL_V + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + DETAIL_VS);
    sh.fragmentShader = DETAIL_F + sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + DETAIL_R).replace('#include <normal_fragment_maps>', DETAIL_N);
  };
  m.customProgramCacheKey = () => 'awDetail';
  m.needsUpdate = true;
  return m;
}
export const detailMap = R => ((R.q?.detail ?? 2) > 0 && R.assets?.texture ? R.assets.texture(path('detail'), { repeat: true, aniso: 2 }).catch(() => null) : Promise.resolve(null));

// ---------------------------------------------------------------- model pass
export async function dressModel(R, root, o = {}) {
  const todo = new Map(), flat = new Set(), decals = [];
  root.traverse(n => {
    if (!n.isMesh) return;
    const m = n.material; if (!m || Array.isArray(m)) return;
    const u = m.userData;
    if (u.mx) return;
    for (const k of ['finish', 'pom', 'relief']) if (typeof u[k] === 'string') u[k] = parse(u[k]);
    if (u.surf) {
      if (SURFACES[u.surf]?.decal) decals.push(n);
      // Paper, signs, rugs and covers lie on something that already casts their shadow.
      else if (SURFACES[u.surf]?.clamp && !SURFACES[u.surf].solid && u.surf !== 'hoarding' || u.surf === 'runner' || u.surf === 'checker') n.castShadow = false;
      if (!u.surfDone && !o.bare) { if (!todo.has(u.surf)) todo.set(u.surf, new Set()); todo.get(u.surf).add(m); }
    } else if (/^pal2?$/.test(m.name) && !u.awDetail) flat.add(m);
  });
  for (const n of decals) { n.castShadow = false; n.userData.noGI = true; n.userData.noRefl = n.userData.noReflect = true; n.renderOrder = 1; }
  if (!R.assets?.texture) return root;
  await Promise.all([...[...todo].map(async ([name, mats]) => {
    let maps = null; try { maps = await surfaceMaps(R, name); } catch (e) { console.warn('surface', name, e); }
    for (const m of mats) {
      if (m.userData.surfDone) continue; m.userData.surfDone = true;
      if (maps) {
        let pom = m.userData.relief ?? maps.S.pom;
        // Shallow relief is left to the normal map on the low tier.
        if (pom && (R.q?.detail ?? 2) < 2 && pom < 0.008) pom = false;
        applySurface(m, maps, { bump: m.userData.bump, pom, rough: m.userData.gloss, opacity: m.userData.fade, glow: m.userData.glow });
      }
      else { const a = SURFACES[name]?.avg || [0.3, 0.3, 0.3]; m.color.multiply(new THREE.Color(a[0], a[1], a[2])); if (SURFACES[name]?.decal) m.visible = false; }
    }
  }), flat.size ? detailMap(R).then(t => { if (t) for (const m of flat) addDetail(m, t, o.scale, o.detail); }) : null]);
  // One palette holds paper, plastic and paint alike, so its wear stays light: a soft scuff and no chipping to bare metal.
  for (const m of flat) if (m.userData.finish === undefined) m.userData.finish = { kind: 'plastic', imperfect: 0.35, weather: 0.25, wear: 0.15, ...(o.finish || {}) };
  return root;
}

// A fresh standard material wearing one of the surface sets, for geometry built in code.
export async function surfaceMaterial(R, name, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: o.color ?? 0xffffff, side: o.side ?? THREE.FrontSide });
  let maps = null; try { maps = await surfaceMaps(R, name); } catch (e) { console.warn('surface', name, e); }
  if (maps) applySurface(m, maps, { gltf: false, ...o }); else { const a = SURFACES[name]?.avg || [0.3, 0.3, 0.3]; m.color.multiply(new THREE.Color(a[0], a[1], a[2])); m.roughness = 0.8; }
  return m;
}

// Fibre, faint creases and roughness for paper drawn on a canvas at runtime.
let grain = null;
function paperGrain() {
  if (grain) return grain;
  const N = 128, h = new Float32Array(N * N), nrm = new Uint8Array(N * N * 4), orm = new Uint8Array(N * N * 4);
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N;
    h[j * N + i] = Math.sin(u * 7 + v * 3) * 0.5 + Math.sin(v * 9 - u * 4) * 0.35 + Math.exp(-Math.abs(v - 0.5 + u * 0.04) * 60) * 0.8 + r() * 0.12;
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const at = (a, b) => h[Math.min(N - 1, Math.max(0, b)) * N + Math.min(N - 1, Math.max(0, a))], k = (j * N + i) * 4;
    const x = (at(i - 1, j) - at(i + 1, j)) * 0.8, y = (at(i, j - 1) - at(i, j + 1)) * 0.8, l = Math.hypot(x, y, 1);
    nrm.set([(x / l * 0.5 + 0.5) * 255, (y / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], k);
    orm.set([255, 255 * (0.82 + at(i, j) * 0.08), 0, 255], k);
  }
  const mk = d => { const t = new THREE.DataTexture(d, N, N); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return (grain = { n: mk(nrm), o: mk(orm) });
}
export function paperMaterial(R, map, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.85, ...o });
  if ((R.q?.detail ?? 2) > 0) { const G = paperGrain(); m.normalMap = G.n; m.roughnessMap = G.o; m.roughness = 1; }
  m.userData.finish = { sss: 0.3 };
  return m;
}

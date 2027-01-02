// Loads models built by tests/shrek/swamp/kit.py and resolves their materials.
// lib_<id>[__tag]  -> shared library material, with baked occlusion and tint from vertex colours.
// kit_<kind>       -> vertex-coloured PBR made here (paint, gloss, metal, glow, glass, leaf).
// kit_tex-<name>   -> textured PBR; textures live in assets/<realm>/tex/<name>.webp (+ _n, _r when declared).
// kit_flora        -> cards cut from nature's foliage atlas, swaying in its wind (extras: sway = plant|bush|hang|tree|still).
import * as THREE from '../../../vendor/three.module.min.js';
import { random } from '../../../engine/math.js';

const cache = new WeakMap();
const per = R => { let c = cache.get(R); if (!c) cache.set(R, c = { mats: new Map(), tex: {}, glb: new Map() }); return c; };

// Tileable value noise baked once into a small normal + roughness pair, so plain kit surfaces still have grain.
function grain(R) {
  const C = per(R); if (C.grain) return C.grain;
  const N = R.q?.level >= 2 ? 256 : 128, h = new Float32Array(N * N), r = random(5);
  for (const [cells, amp] of [[8, 0.5], [16, 0.3], [32, 0.2], [64, 0.12]]) {
    const g = Float32Array.from({ length: cells * cells }, () => r());
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / N * cells, fy = y / N * cells, i = fx | 0, j = fy | 0; let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const a = g[j * cells + i], b = g[j * cells + (i + 1) % cells], c = g[((j + 1) % cells) * cells + i], d = g[((j + 1) % cells) * cells + (i + 1) % cells];
      h[y * N + x] += amp * ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v);
    }
  }
  const nd = new Uint8Array(N * N * 4), rd = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    const l = Math.hypot(dx * 6, dy * 6, 1);
    nd.set([(0.5 - dx * 3 / l) * 255, (0.5 - dy * 3 / l) * 255, (0.5 + 0.5 / l) * 255, 255], i * 4);
    const q = 255 * Math.min(1, 0.72 + (h[i] - 0.55) * 0.9); rd.set([q, q, q, 255], i * 4);
  }
  const mk = d => { const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.repeat.set(1.5, 1.5); t.needsUpdate = true; return t; };
  return (C.grain = { n: mk(nd), r: mk(rd) });
}

function adopt(R, m, o) { try { return R.surface?.(m, o) || m; } catch { return m; } }

// A copy of a shared material that multiplies in vertex colours.
function withColors(R, src) {
  if (!src || src.vertexColors) return src;
  const C = per(R), key = 'vc' + src.uuid; if (C.mats.has(key)) return C.mats.get(key);
  const m = src.clone();
  m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey;
  if (src.defines) m.defines = { ...src.defines };
  m.userData = src.userData; m.vertexColors = true; m.needsUpdate = true;
  C.mats.set(key, m); return m;
}

export const TEXTURES = {}; // name -> { dir, n, r, alpha, glow, rough, sss, pom }

async function texMat(R, name, ex) {
  const T = TEXTURES[name] || {}, dir = `assets/${ex.dir || T.dir || 'swamp'}/tex/`;
  const load = (s, srgb) => R.assets.texture(`${dir}${name}${s}.webp`, { srgb, repeat: true, flipY: false }).catch(() => null);
  const [map, n, r] = await Promise.all([load('', true), ex.n || T.n ? load('_n') : null, ex.r || T.r ? load('_r') : null]);
  const G = grain(R);
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: ex.rough ?? T.rough ?? (r ? 1 : 0.8), metalness: ex.metal ?? T.metal ?? 0, normalMap: n || (ex.alpha ? null : G.n), roughnessMap: r || null });
  if (!n && m.normalMap) m.normalScale.set(0.3, 0.3);
  if (ex.alpha) { m.alphaTest = 0.45; m.side = THREE.DoubleSide; }
  if (ex.two) m.side = THREE.DoubleSide;
  if (ex.glow) { m.emissive = new THREE.Color(1, 1, 1); m.emissiveMap = map; m.emissiveIntensity = ex.glow; }
  if (ex.lamp) {
    // Cloth lit from inside: vertex colours carry the lamplight shining through, thicker weave holding more of it back.
    m.emissive = new THREE.Color(1, 1, 1); m.emissiveMap = map; m.emissiveIntensity = ex.lamp;
    // `lamp` with `view` is a lit room seen through a doorway: it takes no light from outside.
    const view = !!ex.view;
    const hook = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n#ifdef USE_COLOR\ndiffuseColor.rgb = diffuse * sampledDiffuseColor.rgb * ${view ? '.05' : '.8'};\n#endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#ifdef USE_COLOR
{ vec3 through = sampledDiffuseColor.rgb; float thick = dot(through, vec3(.33));
  ${R.shade ? 'float ph = gWP.x * .5 + gWP.z * .4; float fl = .92 + .06 * sin(gSun.w * 6.3 + ph) + .04 * sin(gSun.w * 11.7 + ph * 1.7);' : 'float fl = 1.;'}
  totalEmissiveRadiance = emissive * vColor.rgb * through * ${view ? '1.' : 'mix(.35, 1.5, smoothstep(.15, .6, thick))'} * fl; }
#endif`); };
    m.name = 'kit_' + name;
    const key = view ? 'kitview' : 'kitlamp';
    if (view) m.userData.noGi = true;
    if (R.shade) { R.shade(m, key, hook); return m; }
    m.onBeforeCompile = hook; m.customProgramCacheKey = () => key; return m;
  }
  if (ex.blend) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; }
  m.name = 'kit_' + name;
  if (ex.pom && r) m.userData.pom = { depth: ex.pom, map: r };
  if (ex.alpha) m.userData.noGi = true;
  return adopt(R, m, { finish: ex.glow || ex.flat ? false : ex.alpha ? { kind: 'leaf', wear: 0, weather: 0, imperfect: 0.2, sss: ex.sss || 0.5 } : { kind: ex.kind || 'stone', wear: 0.3, weather: 0.3, imperfect: 0.4, sss: ex.sss || 0 } });
}

function kitMat(R, kind, ex) {
  const G = grain(R), base = { vertexColors: true, roughness: ex.rough ?? 0.75, metalness: ex.metal ?? 0 };
  let m, fin = { kind: 'paint', wear: 0.25, weather: 0.25, imperfect: 0.5 };
  if (kind === 'glow') {
    m = new THREE.MeshStandardMaterial({ color: 0x000000, vertexColors: true, emissive: 0xffffff, emissiveIntensity: ex.glow ?? 3, roughness: 1 });
    m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance *= vColor.rgb;\n#endif'); };
    m.customProgramCacheKey = () => 'kitglow'; m.name = 'kit_glow'; m.userData.noFinish = true;
    return m;
  }
  if (kind === 'glass') { m = new THREE.MeshStandardMaterial({ ...base, roughness: 0.08, metalness: 0.1, transparent: true, opacity: ex.opacity ?? 0.35, depthWrite: false }); m.name = 'kit_glass'; return m; }
  if (kind === 'gloss') Object.assign(base, { roughness: ex.rough ?? 0.32, roughnessMap: G.r, normalMap: G.n, normalScale: new THREE.Vector2(0.15, 0.15) });
  else if (kind === 'metal') { Object.assign(base, { roughness: ex.rough ?? 0.4, metalness: 1, roughnessMap: G.r, normalMap: G.n, normalScale: new THREE.Vector2(0.25, 0.25) }); fin = { kind: 'metal', wear: 0.5, imperfect: 0.5 }; }
  else if (kind === 'leaf') { Object.assign(base, { roughness: 0.7, side: THREE.DoubleSide }); fin = { kind: 'leaf', sss: 0.6 }; }
  else Object.assign(base, { roughness: ex.rough ?? 0.85, roughnessMap: G.r, normalMap: G.n, normalScale: new THREE.Vector2(0.45, 0.45) });
  if (ex.two) base.side = THREE.DoubleSide;
  m = new THREE.MeshStandardMaterial(base); m.name = 'kit_' + kind;
  if (ex.sss) fin = { ...fin, sss: ex.sss };
  return adopt(R, m, { finish: fin });
}

const SWAY = { plant: 'grass', bush: 'bush', hang: 'vines', tree: 'oak', still: 'ivy' };
// Foliage drawn with nature's own atlas and shading. Sway and openness arrive in the second UV set.
const BREEZE = { plant: 0.14, bush: 0.1, hang: 0.35, tree: 0.6, still: 0 };
// The same for cards painted for one realm: soft two-sided light, translucency and a little wind.
async function ownFlora(R, ex) {
  const map = await R.assets.texture(`assets/${ex.dir || 'swamp'}/tex/${ex.map}.webp`, { srgb: true, flipY: false, aniso: 4 });
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, alphaTest: 0.4 });
  m.name = 'kit_leaf_' + ex.map; m.shadowSide = THREE.DoubleSide; m.userData.albedo = 0x4a6a26;
  if (R.q?.level >= 3) m.alphaToCoverage = true;
  const k = (R.q?.level ?? 2) >= 1 ? BREEZE[ex.sway] ?? 0.1 : 0;
  R.shade?.(m, 'kitflora', sh => {
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute vec4 aWind; uniform float kWind; varying float vOcc;\nvoid main() {').replace('#include <begin_vertex>', `#include <begin_vertex>
      vOcc = aWind.w;
      { vec3 wp = (modelMatrix * vec4(transformed, 1.)).xyz; float ph = dot(wp, vec3(.7, .3, .9)) + aWind.z * 3.;
        float s = aWind.x * aWind.x * kWind * (.4 + gWind.z);
        transformed.xz += gWind.xy * s * (.6 + .5 * sin(gSun.w * 1.9 + ph) + .25 * sin(gSun.w * 4.3 + ph * 1.7));
        transformed.y += s * .2 * sin(gSun.w * 3.1 + ph * 2.3); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOcc;')
      .replace('#include <map_fragment>', `vec4 sampledDiffuseColor = texture2D(map, vMapUv);
        vec2 tdx = dFdx(vMapUv * 1024.), tdy = dFdy(vMapUv * 1024.);
        sampledDiffuseColor.a *= 1. + min(max(0., .5 * log2(max(dot(tdx, tdx), dot(tdy, tdy)))), 4.) * .18;
        diffuseColor *= sampledDiffuseColor;`)
      .replace('#include <alphatest_fragment>', `if (smoothstep(.3, .9, length(vViewPosition)) <= gIgn(gl_FragCoord.xy)) discard;
        #include <alphatest_fragment>`)
      .replace('#include <normal_fragment_maps>', `normal = normalize(vNormal);
        gSss = .55; gSssCol = vec3(1.05, 1.15, .5); gTrans = .4; gWrap = .4; gOcc = mix(.3, 1., vOcc); gSelf = mix(.45, 1., vOcc);`);
  }, { kWind: { value: k } });
  return { flora: true, mat: m, depth: null, k: ex.k ?? 1, shadow: !!ex.shadow };
}
async function floraMat(R, ex) {
  if (ex.map) return ownFlora(R, ex);
  const F = R.nature?.flora; if (!F) return null;
  await F.need(['grass']);
  const M = F.material(SWAY[ex.sway] || 'bush', 'leaf', ex.tint ? { tint: ex.tint } : {});
  return { flora: true, mat: M.mat, depth: M.depth, k: ex.k ?? 1, shadow: ex.shadow ?? (ex.sway === 'tree' || ex.sway === 'bush') };
}
function dressFlora(R, n, f) {
  const g = n.geometry; n.material = f.mat;
  if (!g.attributes.aWind) {
    const P = g.attributes.position, W = g.attributes.uv1, a = new Uint8Array(P.count * 4);
    for (let i = 0; i < P.count; i++) {
      const s = W ? W.getX(i) : 0.3, o = W ? W.getY(i) : 1, ph = (Math.sin(Math.floor(P.getX(i) * 0.7) * 12.9 + Math.floor(P.getZ(i) * 0.7) * 78.2) * 437.5) % 1;
      a[i * 4] = 255 * Math.min(1, s * f.k); a[i * 4 + 1] = 255 * Math.min(1, s * 0.6); a[i * 4 + 2] = 255 * Math.abs(ph); a[i * 4 + 3] = 255 * Math.min(1, Math.max(0, o));
    }
    g.setAttribute('aWind', new THREE.BufferAttribute(a, 4, true));
  }
  if (f.depth) n.customDepthMaterial = f.depth;
  n.userData.noGi = true;
  return f.shadow && (R.q?.level ?? 2) >= 2;
}

async function resolve(R, src) {
  const C = per(R), name = src.name || '', key = name;
  const { vc, ...ex } = src.userData || {};
  const [head] = name.split('__');
  if (head.startsWith('lib_')) {
    // Asked for on every load so the shared library keeps its textures resident.
    const id = head.slice(4).split('.')[0], o = { ...ex, vertexColors: true };
    if (o.two) { o.side = 'double'; delete o.two; }
    if (/^(cloth|linen|velvet|silk)$/.test(id) && o.tint === undefined) o.tint = '#ffffff';
    try { await R.loadMaterials?.([id]); } catch {}
    return withColors(R, R.material(id, o));
  }
  if (C.mats.has(key)) return C.mats.get(key);
  const p = (async () => {
    if (head.startsWith('kit_tex-')) return texMat(R, head.slice(8), ex);
    if (head === 'kit_flora') return (await floraMat(R, ex)) || src;
    if (head.startsWith('kit_')) return kitMat(R, head.slice(4), ex);
    return src;
  })();
  C.mats.set(key, p); return p;
}

// Returns a fresh Object3D tree sharing geometry and materials.
export async function loadModel(R, path) {
  const gltf = await R.assets.gltf(path), root = gltf.scene.clone(true), jobs = [];
  root.traverse(n => {
    if (!n.isMesh) return;
    if (n.name.startsWith('col_')) { n.visible = false; return; }
    const one = async s => (n.geometry.attributes.color || /^kit_/.test(s.name) ? resolve(R, s) : (/^lib_/.test(s.name) ? R.material(s.name.slice(4).split('__')[0], s.userData) : s));
    jobs.push((async () => {
      n.material = Array.isArray(n.material) ? await Promise.all(n.material.map(one)) : await one(n.material);
      const flora = n.material.flora ? dressFlora(R, n, n.material) : true;
      const mn = [].concat(n.material)[0]?.name || '';
      n.castShadow = flora && !(n.userData.noshadow || n.parent?.userData.noshadow || /kit_glow|kit_glass/.test(mn)); n.receiveShadow = !/kit_glow/.test(mn);
    })());
  });
  await Promise.all(jobs);
  return root;
}

// Shared model factory for a node inside a prop pack: models[name] = packed('assets/swamp/props.glb', name)
export function packed(path, node, o = {}) {
  return async (V, p = {}) => {
    const C = per(V.R); let src = C.glb.get(path);
    if (!src) C.glb.set(path, src = loadModel(V.R, path));
    // assets may have been trimmed; geometry re-uploads on its own
    const root = await src, n = root.getObjectByName(node), g = new THREE.Group();
    if (!n) { console.warn('missing model', node, 'in', path); return g; }
    const c = n.clone(true); c.position.set(0, 0, 0); g.add(c);
    const u = { ...n.userData, ...(p.data || {}) };
    if (u.fit && p.size && !p.held) { const b = new THREE.Box3().setFromObject(c).getSize(new THREE.Vector3()); c.scale.setScalar(Math.min(p.size[0] / b.x, p.size[1] / b.y, p.size[2] / b.z) || 1); }
    if (u.k || o.k) c.scale.multiplyScalar(u.k || o.k);
    if (p.held && u.grip) g.userData.grip = u.grip;
    if (u.spin || p.data?.glow && o.bob !== false && u.bob) { let t = Math.random() * 6; g.userData.update = dt => { t += dt; c.rotation.y += dt * (u.spin || 1.5); if (u.bob) c.position.y = 0.15 + Math.sin(t * 3) * 0.08; }; }
    if (u.spinZ) g.userData.update = dt => { c.rotation.z += dt * u.spinZ; };
    if (u.hinge || u.lift || u.tilt || u.grow) g.userData.set = st => { if (u.hinge) c.rotation.y = u.hinge * st; if (u.tilt) c.rotation.x = u.tilt * st; if (u.lift) c.position.y = u.lift * st; if (u.grow) c.scale.setScalar(Math.max(0.01, 1 + u.grow * st)); };
    o.setup?.(g, c, V, p);
    return g;
  };
}

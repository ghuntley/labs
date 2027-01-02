// The renderer. See README.md beside this file.
import * as THREE from '../vendor/three.js';
import * as assets from '../core/assets.js';
import { tier } from '../core/quality.js';
import { clamp, damp, smooth } from '../core/util.js';
import { TUNE, TIERS } from './tuning.js';
import { makeShared, installFog, FOG_FN, solid } from './shared.js';
import { Materials, resolve } from './materials.js';
import { SURFACES, KINDS } from './surfaces.js';
import { registerSurface, registerSurfaces, hasSurface } from './registry.js';
import { LOOKS, resolveLook, mixLook } from './looks.js';
import { Sky } from './sky.js';
import { Post } from './post.js';
import { Lamps } from './lamps.js';
import { flashLimiter } from './lights.js';
import { lightPars, GOBO } from './glsl.js';
import * as geo from './geo.js';
import { makeGrid, voxelTri, solve, encode } from './bake.js';
import { decalGeometry, Shafts, Reflections, Contacts, Ripples, v3, col, visible } from './extras.js';
import { META } from './meta.js';
import { TAA_PARS, RIG_PARS } from './glsl2.js';
import { ShotRig } from './rig.js';
import { TAA } from './taa.js';
import { RIG_PRESETS } from './rigspec.js';
import { TRIMS, trimsFor, joinTrims, trimLook, addTrim, neutral, balance, ownedBy } from './trims.js';
import { refit, fitStrength, REFIT, ADAPT } from './grade.js';

export { LOOKS, SURFACES, RIG_PRESETS, TRIMS, registerSurface, registerSurfaces, hasSurface };

// ?gfx=norig,notaa,notrim,noshadows,handheld,desktop,upscale=0.7
function flags() {
  const o = {};
  try { for (const f of (new URLSearchParams(globalThis.location?.search || '').get('gfx') || '').split(',')) { if (!f) continue; const [k, v] = f.split('='); o[k] = v === undefined ? true : isNaN(+v) ? v : +v; } } catch { /* no page */ }
  return o;
}

const STOCK = new Set(['BoxGeometry', 'PlaneGeometry', 'CylinderGeometry', 'SphereGeometry', 'ConeGeometry', 'CircleGeometry', 'TorusGeometry', 'CapsuleGeometry', 'LatheGeometry', 'RingGeometry', 'IcosahedronGeometry', 'DodecahedronGeometry', 'OctahedronGeometry', 'TorusKnotGeometry', 'TubeGeometry', 'ShapeGeometry']);
const BOXKEYS = ['seg', 'skip', 'joined', 'inside', 'base', 'color', 'ao', 'offset', 'clip', 'relief', 'cuts'];
const WHITE = [1, 1, 1];
const toRGB = c => (Array.isArray(c) ? c : col(c).toArray());
const setC = (u, a, k = 1) => u.value.setRGB(a[0] * k, a[1] * k, a[2] * k);
const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : v === true ? 1 : d);

export async function createRenderer(canvas, { quality = 'medium', capture = false, settings = {} } = {}) {
  const q = typeof quality === 'object' && quality ? { ...tier(quality.name), ...quality } : tier(quality);
  const T = { ...TIERS[q.level] };
  const F = flags();
  const handheld = F.handheld ? true : F.desktop ? false : q.handheld ?? (!capture && !!globalThis.matchMedia?.('(pointer: coarse)').matches);
  if (handheld && T.atlasHandheld) T.atlas = T.atlasHandheld;
  if (q.shadows === 0 || F.noshadows) { T.spots = T.points = 0; T.atlas = null; }
  T.steps = q.pom ?? T.steps; T.msaa = q.msaa ?? T.msaa;
  const tune = JSON.parse(JSON.stringify(TUNE));
  const simple = q.level === 0;
  for (const k in tune.on) if (F['no' + k]) tune.on[k] = false;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, preserveDrawingBuffer: !!capture, powerPreference: 'high-performance' });
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const usePost = !!q.post && hdr && !simple;
  if (!hdr) { T.env = 0; T.probe = 0; T.reflect = 0; }
  if (!usePost) { T.reflect = 0; renderer.toneMapping = THREE.ACESFilmicToneMapping; }
  const useTaa = usePost && !F.notaa && (F.taa ? true : !!T.taa && !handheld && q.taa !== false);
  if (useTaa) { T.taa ||= { scale: 1, blur: 0 }; T.msaa = q.msaa = 0; T.fxaa = false; }
  renderer.shadowMap.enabled = q.shadows > 0; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  renderer.setPixelRatio(1);
  installFog();
  geo.geoQuality.bevel = T.bevel; geo.geoQuality.seg = [0.5, 0.6, 0.8, 1, 1.2][q.level];
  assets.limits.anisotropy = Math.max(1, Math.min(T.aniso, renderer.capabilities.getMaxAnisotropy()));

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 3000);
  const world = new THREE.Group(); world.name = 'world'; scene.add(world);
  scene.fog = new THREE.FogExp2(0x000000, 0.01);
  const G = makeShared();
  G.uNoise.value = solid(128, 128, 128);

  const pending = new Set();
  const track = p => { pending.add(p); const done = () => pending.delete(p); p.then(done, done); return p; };

  const R = { THREE, renderer, scene, camera, world, q, settings, capture, assets, shared: G, tune, set: null, post: null, handheld, flags: F, taa: false, taaFrame: 0, settleFrames: 0 };
  for (const k of ['shake', 'flash', 'motion']) if (settings[k] === undefined) settings[k] = 1;

  const lamps = new Lamps(R, G, T);
  const mats = new Materials(R, G, T, lamps.C, track);
  const sky = new Sky(renderer, G, T, track); scene.add(sky.mesh);
  const post = usePost ? new Post(renderer, T, G, tune, lamps.C) : null; R.post = post;
  const taa = useTaa ? (post.taa = new TAA(R, post, post.mk, T.taa)) : null;
  if (taa) { R.taa = true; R.settleFrames = tune.taaSettle; }
  const shafts = new Shafts(R), refl = new Reflections(R, G, T, mats), contacts = new Contacts(), ripples = new Ripples();
  scene.add(contacts.mesh); refl.hide = [contacts.mesh]; lamps.bodies = () => contacts.list;

  const key = new THREE.DirectionalLight(0xffffff, 0); key.name = 'key';
  scene.add(key, key.target);
  if (q.shadows) { key.castShadow = true; key.shadow.mapSize.set(q.shadows, q.shadows); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.radius = 2; }
  R.key = key; R.sky = sky.mesh;

  // ------------------------------------------------------------ hooks into drawing
  const draw = renderer.renderBufferDirect.bind(renderer);
  if (taa) { taa.vel.draw = draw; taa.vel.shapeOf = (o, m) => (mats.anyExt && !o.isSkinnedMesh ? mats.shadowMat(m, false) : null); }
  const projVar = new WeakMap();
  const autoAdopt = (m, obj) => mats.adoptMat(m, m.userData?.finish ? {} : { kind: obj.isSkinnedMesh ? undefined : 'none', reserve: 4, auto: !obj.isSkinnedMesh }, { skinned: obj.isSkinnedMesh });
  const compile = renderer.compile.bind(renderer);
  renderer.compile = (sc, cam, target) => { sc.traverse(o => { if (o.material) for (const m of [].concat(o.material)) if (m && !mats.info.has(m)) autoAdopt(m, o); }); return compile(sc, cam, target); };
  renderer.renderBufferDirect = (cam, sc, g, m, obj, group) => {
    if (sc === scene || sc === null) {
      if (m.isMeshDepthMaterial || m.isMeshDistanceMaterial) {
        if (!m.userData.gfxShadow) {
          const dist = !!m.isMeshDistanceMaterial;
          if (!(dist ? obj.customDistanceMaterial : obj.customDepthMaterial)) {
            const src = Array.isArray(obj.material) ? obj.material[group?.materialIndex ?? 0] : obj.material;
            if (src?.userData.noShadow) return; // bulbs must not box in their own light
            if (!mats.anyExt) return draw(cam, sc, g, m, obj, group);
            const d = src && mats.shadowMat(src, dist);
            if (d) {
              d.side = m.side; d.visible = m.visible;
              if (m.alphaTest > 0) { d.map = m.map; d.alphaMap = m.alphaMap; d.alphaTest = m.alphaTest; }
              if (dist) renderer.properties.get(d).light = renderer.properties.get(m).light;
              m = d;
            }
          }
        }
      } else if (sc === scene && !scene.overrideMaterial) {
        if (taa && taa.vel.on && cam === taa.cam) taa.vel.note(g, m, obj, group);
        let info = mats.info.get(m);
        if (!info) { autoAdopt(m, obj); info = mats.info.get(m); }
        if (info?.set) mats.touch(info.set);
        // stock primitives carry 0..1 UVs; lay the surface on them in metres
        if (info?.lib && info.set && !simple && !info.ext.length && !info.defs.length && STOCK.has(g.type) && !g.attributes.surf && info.opts.proj === undefined && info.opts.uv === undefined) {
          let v = projVar.get(m);
          if (!v) { v = mats.get(info.name, { ...info.opts, proj: 'box' }); projVar.set(m, v); }
          v.color.copy(m.color); v.emissive.copy(m.emissive); v.emissiveIntensity = m.emissiveIntensity; v.opacity = m.opacity;
          m = v;
        }
      }
    }
    return draw(cam, sc, g, m, obj, group);
  };

  // ------------------------------------------------------------ materials and meshes
  const shadows = q.shadows > 0;
  const casts = m => shadows && !m.userData?.noShadow && !m.transparent;
  R.material = (id, o) => mats.get(id, o || {});
  R.registerSurface = (id, def) => (id && typeof id === 'object' ? registerSurfaces(id, def) : registerSurface(id, def));
  R.hasSurface = hasSurface;
  R.glow = (color, k, o) => mats.glow(color, k, o);
  R.preload = ids => mats.preload(ids || []);
  R.ready = async () => { while (pending.size) await Promise.allSettled([...pending]); };
  R.extend = (m, k, fn, o) => mats.extend(m, k, fn, o);
  // Whether a mesh's shadow may change though the mesh stands still.
  R.movesInShader = o => { const m = Array.isArray(o.material) ? o.material[0] : o.material, s = m && mats.info.get(m); return !!o.customDepthMaterial || !!(s?.ext.length && !s.noShadowExt); };
  // Bevel for a box of this material. Where relief breaks the silhouette the box stays sharp and the shader rounds it.
  R.bevelFor = (mat, want) => {
    if (want === false || want === 0) return 0;
    const m = typeof mat === 'string' ? mats.get(mat) : mat, info = m && mats.info.get(m), S = SURFACES[info?.name];
    const asked = typeof want === 'number' ? want : undefined;
    if (!S) return asked;
    if (info.o?.clip && (asked === undefined || asked <= Math.max(0.02, info.uniforms.gUA.value.y * 1.5))) return 0;
    return asked ?? (KINDS[S.kind] || KINDS.chalk)[6];
  };
  R.mesh = (g, mat, o = {}) => {
    const m = typeof mat === 'string' ? mats.get(mat) : mat || mats.get('matte');
    const me = new THREE.Mesh(g, m);
    me.castShadow = o.shadow ?? o.castShadow ?? (shadows && casts(m)); me.receiveShadow = shadows && (o.receiveShadow ?? !m.userData?.glow);
    return me;
  };
  const boxCache = new Map();
  R.box = (w, h, d, mat, o = {}) => {
    const m = typeof mat === 'string' ? mats.get(mat) : mat || mats.get('matte');
    const bevel = R.bevelFor(m, o.bevel);
    const go = { bevel };
    for (const f of BOXKEYS) if (o[f] !== undefined) go[f] = o[f];
    const k = `${w},${h},${d},${JSON.stringify(go)}`;
    let g = boxCache.get(k);
    if (!g) { g = geo.box(w, h, d, go); g.userData.cached = true; if (boxCache.size < 4000) boxCache.set(k, g); }
    const me = R.mesh(g, m, o);
    if (o.pos) v3(o.pos, me.position);
    if (o.rot) me.rotation.set(o.rot[0], o.rot[1], o.rot[2], 'YXZ'); else if (o.yaw) me.rotation.y = o.yaw;
    if (o.parent) o.parent.add(me);
    return me;
  };
  R.geo = { box: geo.box, cylinder: geo.cylinder, plane: geo.plane, lathe: geo.lathe, extrude: geo.extrude, sphere: geo.sphere, tube: geo.tube, merge: geo.merge, place: geo.place, prepare: geo.prepare, builder: () => geo.batch(R) };

  // ------------------------------------------------------------ adopting foreign meshes
  const prepared = new WeakMap();
  const libOf = m => { const n = m?.name || '', r = /^lib_([A-Za-z0-9]+?)(?:__.*|\.\d+)?$/.exec(n) || /^lib_(.+?)(?:__.*|\.\d+)?$/.exec(n); return r && resolve(r[1]) ? r[1] : null; };
  const OPTS = ['color', 'tint', 'rough', 'metal', 'scale', 'wear', 'grime', 'wet', 'emit', 'emitK', 'pom', 'sss', 'side', 'seam', 'opacity', 'bump', 'coat', 'sheen', 'trans', 'offset', 'worn', 'clip', 'rim'];
  const metric = (g, sc) => { // are the UVs already in metres?
    const P = g.attributes.position, Uv = g.attributes.uv; if (!Uv) return false;
    const I = g.index?.array, n = I ? I.length : P.count; let a3 = 0, a2 = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i + 2 < n; i += 3 * Math.max(1, Math.floor(n / 600))) {
      const i0 = I ? I[i] : i, i1 = I ? I[i + 1] : i + 1, i2 = I ? I[i + 2] : i + 2;
      a.fromBufferAttribute(P, i0); b.fromBufferAttribute(P, i1).sub(a); c.fromBufferAttribute(P, i2).sub(a); a3 += b.cross(c).length() * sc * sc;
      a2 += Math.abs((Uv.getX(i1) - Uv.getX(i0)) * (Uv.getY(i2) - Uv.getY(i0)) - (Uv.getX(i2) - Uv.getX(i0)) * (Uv.getY(i1) - Uv.getY(i0)));
    }
    const r = Math.sqrt(a2 / Math.max(a3, 1e-12)); return r > 0.7 && r < 1.4;
  };
  R.adopt = (obj, o = {}) => {
    if (!obj) return obj;
    obj.updateMatrixWorld(true);
    let skinned = false;
    obj.traverse(c => {
      if (c.isLight) return;
      if (!c.isMesh) { if (c.material) [].concat(c.material).forEach(m => mats.link(m)); return; }
      if (c.userData.gfx === false) return;
      if (c.isSkinnedMesh) skinned = true;
      const list = [].concat(c.material), multi = Array.isArray(c.material);
      const out = list.map(m => {
        if (!m) return m;
        const id = (o.material && (typeof o.material === 'string' ? o.material : o.material[m.name])) || libOf(m);
        if (id && resolve(id)) {
          const opt = {}; for (const k of OPTS) if (m.userData?.[k] !== undefined) opt[k] = m.userData[k];
          if (typeof opt.pom === 'object' && opt.pom) opt.pom = opt.pom.depth;
          if (opt.side === undefined && m.side === THREE.DoubleSide) opt.side = THREE.DoubleSide;
          Object.assign(opt, o.opts || {});
          if (!c.isSkinnedMesh && !simple) {
            const sc = Math.round(c.matrixWorld.getMaxScaleOnAxis() * 100) / 100 || 1;
            let per = prepared.get(c.geometry); if (!per) prepared.set(c.geometry, (per = new Map()));
            const mode = o.uv || m.userData?.uv || (metric(c.geometry, sc) ? 'keep' : 'box');
            const pk = mode + sc;
            if (!c.geometry.attributes.surf) {
              if (!per.has(pk)) { const g = geo.prepare(c.geometry, { clone: true, uv: mode, scale: sc, edges: !multi }); prepared.set(g, per); per.set(pk, g); }
              c.geometry = per.get(pk);
            }
          } else if (c.isSkinnedMesh) opt.proj = 'box';
          return mats.get(id, opt);
        }
        if (/^glow/i.test(m.name || '') && m.emissive) return mats.glow(m.emissive.getHex() ? m.emissive : m.color, m.userData.emitK ?? Math.max(1.5, m.emissiveIntensity || 1));
        return mats.adoptMat(m, o, { skinned: !!c.isSkinnedMesh });
      });
      c.material = multi ? out : out[0];
      const m0 = out[0] || {};
      c.castShadow = o.shadow ?? o.castShadow ?? (casts(m0) && !c.userData.noShadow);
      c.receiveShadow = shadows && (o.receiveShadow ?? true);
    });
    if ((o.contact ?? (skinned || o.actor)) && o.contact !== false) contacts.add(obj, { body: !!(skinned || o.actor), ...(typeof o.contact === 'object' ? o.contact : typeof o.contact === 'number' ? { radius: o.contact } : {}) });
    if (o.dynamic || o.fx || skinned || o.actor) obj.userData.dynamic = true;
    return obj;
  };
  R.model = async (path, o = {}) => {
    const gl = await assets.gltf(path);
    let skinned = false; gl.scene.traverse(c => { if (c.isSkinnedMesh) skinned = true; });
    const obj = skinned ? (await import('../vendor/SkeletonUtils.js')).clone(gl.scene) : gl.scene.clone(true);
    obj.animations = gl.animations || [];
    return R.adopt(obj, o);
  };
  R.contact = (obj, o) => contacts.add(obj, o);

  // Merges static meshes marked userData.batch.
  R.batch = (root = world) => {
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), groups = new Map(), cell = R.set?.interior ? 1e9 : 48, p = new THREE.Vector3();
    const visit = (o, flag) => {
      if (!o.visible) return;
      const f = o.userData.batch ?? flag;
      const m = o.material, g = o.geometry;
      if (f && o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && m && !Array.isArray(m) && !m.transparent && !m.isShaderMaterial && !o.children.length && !o.userData.dynamic && !o.userData.mirror
        && g?.attributes.position && !Object.keys(g.morphAttributes).length && o.onBeforeRender === THREE.Object3D.prototype.onBeforeRender) {
        if (!mats.info.has(m)) autoAdopt(m, o);
        const info = mats.info.get(m), lib = info?.lib && !info.ext.length;
        p.setFromMatrixPosition(o.matrixWorld);
        const look = m.userData.glow ? `glow${m.color.toArray().join()}${m.map?.uuid || ''}${m.side}${m.fog}${m.vertexColors}` : m.uuid;
        const layout = lib || m.userData.glow ? '' : Object.keys(g.attributes).sort().map(a => a + g.attributes[a].itemSize).join() + (o.customDepthMaterial?.uuid || '');
        const k = `${look}|${layout}|${o.castShadow}|${o.receiveShadow}|${o.renderOrder}|${o.layers.mask}|${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
        if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o);
      }
      for (const c of o.children) visit(c, f);
    };
    visit(root, false);
    let merged = 0, made = 0;
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const o0 = list[0], info = mats.info.get(o0.material);
      const g = info?.lib && !info.ext.length ? geo.merge(list.map(o => {
        let src = o.geometry; const M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
        if (!src.attributes.surf) { src = geo.plain(src).applyMatrix4(M); src = geo.prepare(src, { uv: STOCK.has(o.geometry.type) ? 'box' : 'keep' }); return [src, null]; }
        return [src, M];
      })) : geo.mergeAny(list.map(o => [o.geometry, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)]));
      const me = new THREE.Mesh(g, o0.material); me.castShadow = o0.castShadow; me.receiveShadow = o0.receiveShadow; me.renderOrder = o0.renderOrder; me.layers.mask = o0.layers.mask;
      if (o0.customDepthMaterial) me.customDepthMaterial = o0.customDepthMaterial;
      if (o0.customDistanceMaterial) me.customDistanceMaterial = o0.customDistanceMaterial;
      if (list.some(o => o.userData.bake)) me.userData.bake = true;
      me.userData.own = true; me.userData.batched = list.length; me.matrixAutoUpdate = false; me.name = 'batch:' + (me.material.name || '');
      for (const o of list) o.removeFromParent();
      root.add(me); merged += list.length; made++;
    }
    return { merged, meshes: made };
  };

  // ------------------------------------------------------------ looks
  let look = resolveLook('night', {}, toRGB), from = null, to = look, blend = 1, blendS = 0, lookId = 'night', lookOver = {};
  const sunDir = new THREE.Vector3(0, 1, 0);
  let env = null, envReq = 0, probe = null, vol = null, exposure = 1;
  const interior = () => !!R.set?.interior;
  const dirOf = (L, out) => { if (L.sunDir) return v3(L.sunDir, out).normalize(); const el = L.sun[0] * Math.PI / 180, az = L.sun[1] * Math.PI / 180; return out.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)); };
  const envOpt = () => (R.set?.env && typeof R.set.env === 'object' ? R.set.env : {});

  function loadEnv(L) {
    const id = ++envReq, e = R.set?.env, name = typeof e === 'string' ? e : e?.map || e?.hdri || e?.env;
    const LL = name && META.env[name] ? { ...L, env: name } : L;
    return track(sky.env(LL, dirOf(L, new THREE.Vector3())).then(r => { if (id !== envReq || !r) return; env = r; sky.inUse = r.tex; if (!probe) scene.environment = r.tex; applyLook(); }));
  }

  // bounced light fills shadows; in a brightly lit room it must not wash them out
  function bounceGain(avg) {
    let bGain = look.bounce * tune.bounceGain;
    if (avg && interior() && look.night > 0.5) { const bl = (avg[0] * 0.2126 + avg[1] * 0.7152 + avg[2] * 0.0722) * bGain; bGain /= 1 + bl / tune.bounceCap; }
    return bGain;
  }
  function applyLook() {
    const L = look, ins = interior(), E = envOpt();
    dirOf(L, sunDir);
    let sunI = L.sunI * (ins ? L.sunIn : 1) * (1 + boost * 1.5);
    if (ins && !shadows && !simple) sunI *= 0.2;
    key.color.setRGB(...L.sunCol); key.intensity = sunI;
    G.uSunDir.value.copy(sunDir); setC(G.uSunCol, L.sunCol, sunI);
    G.uNight.value = L.night;
    const wet = E.wet ?? (ins && !L.indoor && lookOver.wet === undefined ? 0 : L.wet);
    G.uWet.value = wetOver ?? wet; G.uRain.value = rainOver ?? (ins ? 0 : L.rain);
    const ground = E.ground ?? (ins ? R.set?.bounds?.[1] ?? 0 : 0);
    G.uWear.value.set(E.wear ?? E.neglect ?? L.neglect, ins ? 1 : 0, ground, vol ? 1 : 0);
    // ambient
    const ambK = (E.ambient ?? 1) * (simple ? 2.2 : 1) * (1 + boost * 1.6);
    let fillA = [0, 0, 0];
    if (!env || simple) { const a = META.env[L.env]?.avg || [0.3, 0.3, 0.3]; fillA = a.map((c, i) => c * L.envI * Math.PI * L.envTint[i] * (simple ? 1.2 : 1)); }
    // daylight looks carry their own fill indoors, where the environment is shut out
    const dayIn = ins ? (L.inFill || 0) : 0, amb = L.amb.map((c, i) => c + L.sunCol[i] * dayIn * 0.4 + dayIn * [0.55, 0.6, 0.68][i]), gnd = L.gnd.map((c, i) => c + L.sunCol[i] * dayIn * 0.3 + dayIn * 0.15);
    setC(G.uSkyAmb, amb.map((c, i) => (c + fillA[i]) * ambK)); setC(G.uGndAmb, gnd.map((c, i) => (c + fillA[i] * 0.5) * ambK));
    const ea = env ? env.avg.map(c => c * L.envI * Math.PI) : [0, 0, 0];
    // bounced light fills shadows; in a brightly lit room it must not wash them out
    let bGain = bounceGain(vol?.avg);
    if (vol?.gain != null) bGain = vol.gain;
    bounceK = bGain * (E.bounce ?? 1);
    // without a probe the panorama lights the room diffusely; hold it near what a probe would give
    const envD = ins && T.bake && !probe ? 0.2 : 1;
    const ambAll = amb.map((c, i) => c * ambK + (probe ? 0 : ea[i] * envD) + fillA[i] + (vol ? vol.avg[i] * bounceK : 0));
    setC(G.uAmbCol, ambAll);
    // the same as radiance, for effects; never so low that smoke vanishes
    const rad = ambAll.map(c => c / Math.PI), rl = rad[0] * 0.2126 + rad[1] * 0.7152 + rad[2] * 0.0722, lift = Math.max(1, tune.fxAmbientMin / Math.max(rl, 1e-3));
    setC(G.uAmbient, rad, Math.min(lift, 4));
    if (probe) { scene.environment = probe.tex; scene.environmentIntensity = 1; G.uProbe.value.set(probe.at.x, probe.at.y, probe.at.z, 1); G.uInd.value.set(1, L.spec, 0, 0); }
    else { if (env) scene.environment = env.tex; scene.environmentIntensity = L.envI; G.uProbe.value.w = 0; G.uInd.value.set(ambK * envD * (L.ambK ?? 1), L.spec, 0, 0); }
    const bk = sunI * Math.max(0.2, sunDir.y) * 0.12;
    setC(G.uBounce, ins ? [0, 0, 0] : L.sunCol.map((c, i) => c * bk * [1, 0.92, 0.8][i]));
    G.uShape.value.x = L.fPool || 0;
    lamps.bodyGain = E.bodyShadows === false ? 0 : typeof E.bodyShadows === 'number' ? E.bodyShadows : 1;
    if (vol) { G.uVolP.value.x = vol.max * bounceK; G.uVolP.value.w = bounceK; }
    const fk = 1 + boost; G.uRim.value.set(L.rim[0] * fk, L.rim[1] * fk, L.rim[2] * fk, L.rimL); G.uFillL.value.set(L.fill[0] * fk, L.fill[1] * fk, L.fill[2] * fk, 1);
    lamps.gain = L.lamps; lamps.tint = L.lampTint; lamps.cast = L.lampCast || 0; lamps.castTo = L.lampCol || [1, 1, 1];
    lamps.cool = L.coolCast || 0; lamps.coolTo = L.coolCol || lamps.castTo; lamps.tame = L.tame || 0;
    // fog
    scene.fog.color.setRGB(...L.fogCol); scene.fog.density = L.fog; setC(G.uFogCol, L.fogCol);
    const fb = E.fogBase ?? (ins ? ground : 0);
    G.gFogX.value.set(fb, L.fogH, L.fog * 0.08, 1 + (L.fog > 0 ? L.fogMax : 0)); G.uFog.value.set(L.fog, fb, L.fogH, L.fogMax);
    G.gFogDir.value.copy(sunDir); setC(G.gFogSun, L.sunCol, ins ? 0 : sunI * (L.night > 0.5 ? 0.02 : 0.05));
    sky.set(L, sunDir);
    if (!usePost) { scene.background = L.sky === 'none' ? null : new THREE.Color().setRGB(...(L.sky === 'photo' ? L.fogCol : L.skyHor)); if (simple) sky.mesh.visible = false; }
    exposure = L.exp * (E.exposure ?? 1);
    // ground reflection on wet streets
    const wantGround = T.reflect && !ins && G.uWet.value > 0.2 && E.reflect !== false && L.sky !== 'space';
    if (wantGround) refl.setGround(ground, clamp(G.uWet.value * 1.2, 0, 1), E.reflectTol ?? 0.3); else if (E.reflect === true || typeof E.reflect === 'number') refl.setGround(ground, typeof E.reflect === 'number' ? E.reflect : 0.8); else refl.setGround(null);
    lamps.reach = G.uWet.value > 0.2 && !ins ? 1.8 : 1;
    G.uStreak.value.set(tune.streakGain * (refl.ground ? 0.6 : 1.4), 0.0015, 0.22);
    if (post) {
      const u = post.u;
      u.uSat.value = L.sat; u.uCon.value = L.con; setC(u.uTint, L.tint); setC(u.uShadowT, L.shadow); setC(u.uMidT, L.mid); setC(u.uHighT, L.high); setC(u.uLift, L.lift);
      u.uGrain.value = tune.on.grain ? L.grain : 0; u.uToe.value = L.toe || 0;
      const v = post.vol.uniforms;
      v.uSunDir.value.copy(sunDir);
      v.uFog.value.set(ins ? 0.04 : Math.min(0.012, 0.003 + L.fog * 0.5), fb, ins ? 0 : 0.05, ins ? 40 : 80); v.uOut.value = ins ? 0 : 0.6;
      const b = R.set?.bounds;
      if (ins && b) { v.uBoxLo.value.set(b[0], b[1], b[2]); v.uBoxHi.value.set(b[3], b[4], b[5]); } else { v.uBoxLo.value.setScalar(-1e5); v.uBoxHi.value.setScalar(1e5); }
      if (post.ao) { post.ao.uniforms.uGI.value = tune.on.gi ? (ins ? 0.35 : 0.25) : 0; post.ao.uniforms.uRad.value = ins ? 0.6 : 0.9; }
    }
  }
  let wetOver = null, rainOver = null, boost = 0, bounceK = 1;

  // corrections for this set and scene
  let trims = [], trimLight, liveTrim = null, fitK = 1;
  const trimmed = (id, over) => {
    const E = envOpt(), own = ownedBy(R.set, E);
    fitK = simple || !tune.on.grade ? 0 : fitStrength(own.graded);
    trims = tune.on.trim && E.trim !== false && own.graded !== true ? trimsFor(R.trims, R.set, id) : [];
    if (E.trim && E.trim !== true) trims.push(E.trim);
    const lights = trims.filter(t => t && t.light !== undefined).map(t => t.light);
    if (own.ownFaceLight) lights.push(false);
    trimLight = lights;
    const more = trims.filter(t => t.look).map(t => t.look);
    let L = resolveLook(id, more.length ? Object.assign({}, over, ...more) : over, toRGB);
    const fits = trims.filter(t => t.fit).map(t => (typeof t.fit === 'function' ? t.fit(L) : t.fit)).filter(Boolean);
    L = refit(L, fitK, fits.length || R.fitOver ? Object.assign({}, ...fits, R.fitOver) : null, R.refits);
    return trims.length ? trimLook(L, joinTrims(...trims)) : L;
  };
  R.trims = { ...TRIMS }; R.refits = { ...REFIT }; R.adapt = { ...ADAPT };
  // Lays the refit and trims on again after R.trims or R.refits changed.
  R.regrade = () => { look = to = R.lookDef = trimmed(lookId, lookOver); from = null; blend = 1; applyLook(); fresh = true; };
  // A trim over everything for as long as the set stands; null clears it.
  R.trim = t => { liveTrim = t === undefined || t === null || t === false ? null : joinTrims(t); };
  R.setLook = (id, over = {}, seconds = 0) => {
    if (typeof over === 'number') { seconds = over; over = {}; }
    if (id && typeof id === 'object') { over = id; id = over.look || lookId; }
    lookId = LOOKS[id] ? id : (id ? 'night' : lookId); lookOver = { ...(envOpt().look || {}), ...(over || {}) };
    const next = trimmed(lookId, lookOver);
    R.look = lookId; R.lookDef = next;
    if (seconds > 0) { from = look; to = next; blend = 0; blendS = seconds; }
    else { look = to = next; from = null; blend = 1; }
    const p = loadEnv(next);
    applyLook();
    return p;
  };
  // Wetness and rain laid over the look; null hands control back.
  R.setWet = (wet, rain) => { wetOver = wet ?? null; rainOver = rain ?? null; applyLook(); };

  // ------------------------------------------------------------ sets
  let setGen = 0;
  const dropBake = () => {
    if (vol) { vol.tex.dispose(); vol = null; G.tVol.value = blankVol; G.uWear.value.w = 0; G.uVolP.value.w = 0; }
    if (probe) { probe = null; sky.dropProbe(); G.uProbe.value.w = 0; scene.environment = env?.tex || null; }
  };
  const blankVol = G.tVol.value;
  R.beginSet = (def = {}) => {
    if (R.set) R.clearSet();
    R.set = def; setGen++; mats.swaps = def.env?.surfaces && typeof def.env.surfaces === 'object' ? def.env.surfaces : null; mats.gen++; wetOver = rainOver = null; liveTrim = null;
    R.setLook(def.look || (def.interior ? 'interior' : 'night'), def.lookOver || def.overrides || {});
    return R.set;
  };
  // { prepare(def), ready(def), supply(input), clear(), seam }, see js/bake/index.js and "Baked light" in README.md
  let baker = null;
  R.bakeSeam = simple ? 0 : 2;
  let seamOf = null;
  const wireSeam = () => {
    const s = baker?.seam || null; if (s === seamOf) return; seamOf = s;
    mats.setSeam(s && s.version === 2 && typeof s.pars === 'string' && !F.nobake ? { key: 'bk', units: 2, ...s } : null);
  };
  Object.defineProperty(R, 'baker', { enumerable: true, configurable: true, get: () => baker, set: b => { baker = b || null; wireSeam(); } });
  R.albedoOf = m => albedoOf(m);
  R.clearSet = () => {
    dropBake(); R.baker?.clear?.();
    world.traverse(o => { if (o.userData.own) o.geometry?.dispose(); });
    world.clear();
    lamps.clear(false, world); shafts.clear(); refl.clear(); contacts.clear(scene); ripples.list = [];
    for (const g of boxCache.values()) g.dispose(); boxCache.clear();
    R.set = null; setGen++; mats.swaps = null; rig?.clear(); taa?.clear(); trims = []; trimLight = undefined; liveTrim = null;
    if (q.level <= 2 && q.level > 0) mats.trim(2);
  };

  const albedoOf = m => {
    const info = mats.info.get(m); if (info?.albedo) return [info.albedo.r, info.albedo.g, info.albedo.b];
    const c = m.color || { r: 0.3, g: 0.3, b: 0.3 }, k = m.map ? 0.35 : 1; return [c.r * k, c.g * k, c.b * k];
  };
  function bake() {
    const def = R.set || {}, E = envOpt(), ins = interior();
    if (!T.bake || E.bake === false || def.bake === false) return;
    let b = def.bounds;
    world.updateMatrixWorld(true);
    const meshes = [];
    const visit = o => {
      if (!o.visible || o.userData.dynamic || o.userData.noBake) return;
      if (o.isMesh && !o.isSkinnedMesh && o.geometry?.attributes.position) {
        const m = Array.isArray(o.material) ? o.material[0] : o.material, info = m && mats.info.get(m);
        if (m && info && !info.foreign && !m.transparent && !(info.ext?.length && !o.userData.bake) && m.visible !== false) meshes.push(o);
      }
      for (const c of o.children) visit(c);
    };
    visit(world);
    if (!meshes.length) return;
    if (!b) { const bb = new THREE.Box3(); for (const m of meshes) bb.expandByObject(m); if (bb.isEmpty()) return; b = [...bb.min.toArray(), ...bb.max.toArray()]; }
    b = b.slice();
    if (!ins) { // outdoors, only the heart of the set at street level
      const cx = E.center?.[0] ?? (b[0] + b[3]) / 2, cz = E.center?.[2] ?? (b[2] + b[5]) / 2, r = 40;
      b = [Math.max(b[0], cx - r), Math.max(b[1], -2), Math.max(b[2], cz - r), Math.min(b[3], cx + r), Math.min(b[4], Math.max(b[1], 0) + 24), Math.min(b[5], cz + r)];
      if (b[3] - b[0] < 1 || b[4] - b[1] < 1 || b[5] - b[2] < 1) return;
    }
    const probeG = makeGrid(b, T.bake, ins ? 0.2 : 1);
    const pad = probeG.cell;
    let g = makeGrid([b[0] - pad, b[1] - pad, b[2] - pad, b[3] + pad, b[4] + pad, b[5] + pad], T.bake, ins ? 0.2 : 1);
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Matrix4(), IM = new THREE.Matrix4(), size = new THREE.Vector3();
    let budget = 400000;
    const voxelise = () => { for (const o of meshes) {
      const gm = o.geometry, P = gm.attributes.position, I = gm.index?.array, n = I ? I.length : P.count;
      if (!gm.boundingBox) gm.computeBoundingBox();
      gm.boundingBox.getSize(size).multiplyScalar(o.matrixWorld.getMaxScaleOnAxis());
      if (Math.max(size.x, size.y, size.z) < g.cell * 0.8 && !o.isInstancedMesh) continue;
      const m = Array.isArray(o.material) ? o.material[0] : o.material, c = albedoOf(m);
      const count = o.isInstancedMesh ? Math.min(o.count, 200) : 1;
      const stride = n / 3 > 20000 ? Math.ceil(n / 3 / 20000) : 1;
      for (let k = 0; k < count && budget > 0; k++) {
        if (o.isInstancedMesh) { o.getMatrixAt(k, IM); M.multiplyMatrices(o.matrixWorld, IM); } else M.copy(o.matrixWorld);
        for (let i = 0; i + 2 < n; i += 3 * stride) {
          A.fromBufferAttribute(P, I ? I[i] : i).applyMatrix4(M); B.fromBufferAttribute(P, I ? I[i + 1] : i + 1).applyMatrix4(M); C.fromBufferAttribute(P, I ? I[i + 2] : i + 2).applyMatrix4(M);
          voxelTri(g, A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z, c, stride); budget--;
        }
      }
    } };
    let skip = false;
    if (baker?.ready) try { skip = !!baker.ready(def); } catch (e) { console.warn('bake: ready failed', e); }
    if (!skip) voxelise();
    const lights = [];
    for (const L of lamps.list) {
      if (L.flash || L.dynamic || L.bounce === false || !(L.obj.intensity > 0) || !L.obj.visible) continue;
      let dyn = false; for (let p = L.obj.parent; p && p !== world; p = p.parent) if (p.userData.dynamic || p === scene) dyn = true;
      if (dyn) continue;
      lamps.world(L);
      const k = L.obj.intensity * lamps.gain * (typeof L.bounce === 'number' ? L.bounce : 1) * (L.gobo ? 0.5 : 1), cc = lamps.colour(L, []);
      const cos = L.spot ? lamps.coneCos(L) : -1, win = L.spot && L.gobo && L.size;
      // a rectangular window fills about two thirds of the cone around it
      lights.push({ p: L.wp.toArray(), c: cc.map(c => c * k), range: L.obj.distance, dir: L.spot ? L.wd.toArray() : null, cos,
        k: win ? 0.9 : 1, skip: win && (L.through || L.at) ? L.gd + 0.2 : 0, w: k * (L.spot ? (1 - cos) / 2 : 1), lamp: L });
    }
    lights.sort((a, b2) => b2.w - a.w);
    const sun = key.intensity > 0.05 ? { dir: sunDir.toArray(), c: look.sunCol.map(c => c * key.intensity) } : null;
    const opts = { interior: ins, sun, rays: q.level >= 3 ? 256 : 128, vpl: q.level >= 3 ? 48 : q.level === 2 ? 32 : 16, aoReach: ins ? 1.6 : 8 };
    // Light traced ahead of time (js/bake/) may stand in for the live solve.
    let pre = null;
    wireSeam();
    for (const L of lamps.list) L.bake = 0;
    if (baker?.supply) {
      const gain = avg => bounceGain(avg) * (E.bounce ?? 1);
      const sky = { avg: env ? env.avg.slice() : (META.env[look.env]?.avg || [0.3, 0.3, 0.3]).slice(), envI: look.envI, amb: G.uSkyAmb.value.toArray(), gnd: G.uGndAmb.value.toArray() };
      try { pre = baker.supply({ def, env: E, interior: ins, bounds: b, grid: g, meshes, lights, sun, opts, albedoOf, look, world, lamps, gain, sky, seam: mats.seam ? 2 : 0 }) || null; } catch (e) { console.warn('bake: supply failed', e); }
    }
    let res;
    if (pre?.g && pre.res) { g = pre.g; res = pre.res; } else { for (const L of lamps.list) L.bake = 0; if (skip) voxelise(); res = solve(g, lights.slice(0, q.level >= 3 ? 48 : 20), opts); }
    const enc = encode(g, res);
    const tex = new THREE.Data3DTexture(enc.data, g.nx, g.ny, g.nz); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;
    vol = { tex, max: enc.max, avg: enc.avg, g, res, gain: pre?.gain };
    G.tVol.value = tex; G.uVolLo.value.set(...g.lo); G.uVolK.value.set(1 / (g.nx * g.cell), 1 / (g.ny * g.cell), 1 / (g.nz * g.cell));
    G.uVolP.value.set(enc.max, g.cell * 0.75, pre?.ao ?? (ins ? 0.8 : 0.6), 0); G.uWear.value.w = 1;
  }
  const sampleVol = p => {
    if (!vol) return [0, 0, 0];
    const g = vol.g, i = [0, 1, 2].map((a, j) => clamp(Math.floor((p.getComponent(a) - g.lo[a]) / g.cell), 0, [g.nx, g.ny, g.nz][j] - 1)), k = (i[2] * g.ny + i[1]) * g.nx + i[0];
    return [0, 1, 2].map(c => vol.res.E[k * 3 + c] * bounceK);
  };
  function captureProbe() {
    const def = R.set || {}, E = envOpt();
    if (!T.probe || !post || E.probe === false || !(interior() || E.probe)) return;
    let b = def.bounds;
    if (!b) { if (!vol) return; const g = vol.g; b = [...g.lo, g.lo[0] + g.nx * g.cell, g.lo[1] + g.ny * g.cell, g.lo[2] + g.nz * g.cell]; }
    const at = Array.isArray(E.probe) ? v3(E.probe) : new THREE.Vector3((b[0] + b[3]) / 2, b[1] + Math.min(1.6, (b[4] - b[1]) * 0.5), (b[2] + b[5]) / 2);
    if (probe) { probe = null; applyLook(); }
    const pc = new THREE.PerspectiveCamera(120, 1, 0.1, 500); pc.position.copy(at); pc.lookAt(at.x, at.y - 0.2, at.z - 1); pc.updateMatrixWorld();
    const hidden = []; world.traverse(o => { if (o.userData.dynamic && o.visible) { o.visible = false; hidden.push(o); } });
    contacts.mesh.visible = false;
    rig?.off(); lamps.update(0, G.uTime.value, pc, true); lamps.binAll(); lamps.atlas?.begin(); placeKey(at);
    G.uReflK.value.x = 0;
    const tex = sky.probe(scene, at, T.probe);
    for (const o of hidden) o.visible = true;
    if (!tex) return;
    probe = { tex, at };
    G.uProbeLo.value.set(b[0] - 0.1, b[1] - 0.05, b[2] - 0.1); G.uProbeHi.value.set(b[3] + 0.1, b[4] + 0.1, b[5] + 0.1);
    const e = sampleVol(at); G.uProbeE.value.set(e[0] + look.amb[0], e[1] + look.amb[1], e[2] + look.amb[2]);
    applyLook(); fresh = true;
  }
  R.rebake = () => { dropBake(); applyLook(); bake(); applyLook(); captureProbe(); };
  R.endSet = async () => {
    const gen = setGen;
    scene.traverse(o => { if (o.isMesh && o.material) for (const m of [].concat(o.material)) { if (!m) continue; if (!mats.info.has(m)) autoAdopt(m, o); const s = mats.info.get(m)?.set; if (s) mats.touch(s); } });
    await R.ready();
    if (gen !== setGen) return;
    if (envOpt().batch) R.batch(world);
    for (const L of lamps.list) if (visible(L.obj, scene, true)) L.seen = true;
    for (const r of refl.list) if (visible(r.mesh, scene, true)) r.seen = true;
    for (const c of contacts.list) if (visible(c.obj, scene, true)) c.seen = true;
    if (R.baker?.prepare && T.bake) { try { await R.baker.prepare(R.set || {}); } catch (e) { console.warn('bake: prepare failed', e); } if (gen !== setGen) return; }
    try { R.rebake(); } catch (e) { console.warn('gfx: bake failed', e); }
    fresh = true;
    if (!simple && !capture) { try { renderer.setRenderTarget(post ? post.main || null : null); renderer.compile(scene, camera); } catch { /* compiled on first draw instead */ } renderer.setRenderTarget(null); }
  };

  // ------------------------------------------------------------ lights and extras
  R.light = o => lamps.add(o);
  R.flash = (pos, color, intensity, dur, range) => lamps.flash(pos, color, intensity, dur, range);
  R.shaft = o => shafts.add(o);
  R.reflector = (mesh, o) => refl.add(mesh, o);
  R.ripple = o => ripples.add(o);
  R.decal = (kind, pos, normal, size, o = {}) => {
    if (kind && typeof kind === 'object') { o = kind; ({ kind, pos, normal, size } = o); }
    if (simple) { const e = new THREE.Object3D(); v3(pos, e.position); e.name = 'decal:' + kind; if (o.parent !== null) (o.parent || world).add(e); return e; }
    const { g, wet } = decalGeometry(kind, [0, 0, 0], normal, size, { seed: o.seed ?? `${kind}${v3(pos).toArray().map(v => v.toFixed(2))}`, ...o });
    const mo = {}; if (wet) mo.wet = 1; if (o.color !== undefined) mo.color = o.color; if (o.emit) { mo.emit = o.emit; mo.emitK = o.emitK ?? 1; }
    const me = new THREE.Mesh(g, mats.decalMat(mo)); v3(pos, me.position);
    me.receiveShadow = shadows; me.renderOrder = o.order ?? 1; me.name = 'decal:' + kind; me.userData.own = true; me.userData.noBake = true;
    if (o.parent !== null) (o.parent || world).add(me);
    return me;
  };
  // Many decals in one draw: [{ kind, pos, normal, size, ...o }]
  R.decals = (list, o = {}) => {
    const grp = new THREE.Group(); grp.name = 'decals';
    if (!simple) for (const wet of [false, true]) {
      const gs = list.map(d => decalGeometry(d.kind, d.pos, d.normal, d.size, d)).filter(d => d.wet === wet).map(d => d.g);
      if (!gs.length) continue;
      const g = new THREE.BufferGeometry();
      for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { const a = new Float32Array(gs.length * 4 * s); gs.forEach((x, i) => a.set(x.attributes[k].array, i * 4 * s)); g.setAttribute(k, new THREE.BufferAttribute(a, s)); }
      g.setIndex(gs.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map(j => j + i * 4)));
      const me = new THREE.Mesh(g, mats.decalMat(wet ? { wet: 1 } : {})); me.receiveShadow = shadows; me.renderOrder = 1; me.userData.own = true; me.userData.noBake = true; grp.add(me);
    }
    if (o.parent !== null) (o.parent || world).add(grp);
    return grp;
  };
  // Light arriving near a point, for effects that shade themselves: { color:[r,g,b], dir:[x,y,z], ambient:[r,g,b] }
  R.lightAt = pos => {
    const p = v3(pos), L = lamps.dominant(p), e = sampleVol(p), a = G.uAmbCol.value;
    const out = { color: [0, 0, 0], dir: sunDir.toArray(), ambient: [a.r + e[0], a.g + e[1], a.b + e[2]] };
    if (L) { const d = Math.max(0.5, L.wp.distanceTo(p)); out.color = L.c.map(c => c / (d * d)); out.dir = L.wp.clone().sub(p).normalize().toArray(); }
    else if (key.intensity > 0) out.color = G.uSunCol.value.toArray();
    return out;
  };
  R.glsl = { lights: lightPars(lamps.C), gobo: GOBO, fog: FOG_FN, taa: TAA_PARS, rig: RIG_PARS, common: 'uniform float uTime; uniform float uWet; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmbCol; uniform vec3 uFogCol; uniform vec4 uFog;' };
  R.lights = lamps; R.reflections = refl;

  // ------------------------------------------------------------ light on faces
  let frameExp = 1, sinceCut = 0;
  // What the meter and the curve do to the light on a face, so that faces hold their level.
  const adapted = () => {
    if (!post || !look.fitK) return 1;
    const m = Math.pow(clamp(post.metered, 0.3, 2), tune.rigAdapt), h = 1 + 0.1 * (look.fHold || 0);
    return m / h;
  };
  const rig = simple ? null : new ShotRig(R, G, lamps, {
    look: () => look, env: envOpt, interior, trim: () => trimLight, exposure: () => frameExp * adapted(),
    ambient: p => { const e = sampleVol(p), a = G.uSkyAmb.value; return [a.r + e[0], a.g + e[1], a.b + e[2]]; },
  });
  // Light for the faces in shot until the set ends; null hands back to the shot.
  R.shotLight = d => { if (rig) { rig.over = d ?? undefined; rig.who = null; } };
  R.shotPresets = Object.keys(RIG_PRESETS);
  Object.defineProperty(R, 'shotInfo', { enumerable: true, get: () => rig?.info || { on: false } });

  // ------------------------------------------------------------ frame
  let cine = 0;
  const live = neutral(), N0 = neutral();
  const resetLive = () => { for (const k in N0) live[k] = Array.isArray(N0[k]) ? N0[k].slice() : N0[k]; return live; };
  let metered = false, W = 0, H = 0, OW = 0, OH = 0, fresh = true, focus = 8, time = 0, lastCalls = 0, lastTris = 0;
  const limitFlash = flashLimiter(tune.flashLimitPerS);
  R.resize = (w, h) => {
    w = Math.max(2, w || canvas.width || 1280); h = Math.max(2, h || canvas.height || 720);
    const k = Math.min(q.scale, Math.sqrt(q.maxPixels / (w * h)));
    let w2 = Math.max(2, Math.round(w * k)), h2 = Math.max(2, Math.round(h * k)), ow = w2, oh = h2;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (taa) {
      // what is drawn below the size of the screen is gathered back up to it
      let up = typeof F.upscale === 'number' ? clamp(F.upscale, 0.4, 1) : T.taa.scale;
      if (up < 1) { w2 = Math.max(2, Math.round(w2 * up)); h2 = Math.max(2, Math.round(h2 * up)); }
      else if (!capture && canvas.clientWidth > 0) {
        const dpr = Math.min(globalThis.devicePixelRatio || 1, 2), cw = canvas.clientWidth * dpr, ch = canvas.clientHeight * dpr;
        const ko = Math.min(1, Math.sqrt(q.maxPixels / (cw * ch)), (w2 * 1.7) / cw);
        if (cw * ko > w2 * 1.08) { ow = Math.round(cw * ko); oh = Math.round(ch * ko); }
      }
    }
    if (w2 === W && h2 === H && ow === OW && oh === OH) return;
    W = w2; H = h2; OW = ow; OH = oh; renderer.setSize(OW, OH, false); post?.setSize(W, H, OW, OH); refl.size(W, H);
  };

  const _f = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
  function placeKey(at) {
    const b = R.set?.bounds, ins = interior();
    let ext = envOpt().shadowRange ?? (q.shadows >= 2048 ? 36 : 24);
    _f.copy(at);
    if (ins && b) { const r = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2; if (r < 40) { ext = Math.max(4, r); _f.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2); } }
    const sc = key.shadow.camera;
    if (sc.right !== ext) { sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.near = 1; sc.far = ext * 2 + 160; sc.updateProjectionMatrix(); }
    // snap to shadow texels in the light's own frame
    const texel = ext * 2 / (q.shadows || 1024);
    _r.crossVectors(Math.abs(sunDir.y) > 0.99 ? _u.set(1, 0, 0) : _u.set(0, 1, 0), sunDir).normalize(); _u.crossVectors(sunDir, _r);
    const x = _f.dot(_r), y = _f.dot(_u);
    _f.addScaledVector(_r, Math.round(x / texel) * texel - x).addScaledVector(_u, Math.round(y / texel) * texel - y);
    key.target.position.copy(_f); key.position.copy(_f).addScaledVector(sunDir, ext + 80);
    key.updateMatrixWorld(); key.target.updateMatrixWorld();
    key.shadow.autoUpdate = key.intensity > 0.001; if (!key.shadow.map) key.shadow.needsUpdate = true;
  }

  // fade and flash without a post chain
  let veil = null;
  const drawVeil = (c, a) => {
    if (a <= 0.001) return;
    if (!veil) {
      veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Vector4() } }, transparent: true, depthTest: false, depthWrite: false,
        vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform vec4 c; void main(){ gl_FragColor = c; }' }));
      veil.frustumCulled = false; veil.userData.cam = new THREE.Camera();
    }
    veil.material.uniforms.c.value.set(c.r, c.g, c.b, a);
    const ac = renderer.autoClear; renderer.autoClear = false; renderer.render(veil, veil.userData.cam); renderer.autoClear = ac;
  };
  const srgb = (c, d, out) => { if (c === undefined || c === null) return out.setRGB(d, d, d); const k = col(c); return out.copy(k).convertLinearToSRGB(); };
  const tmpC = new THREE.Color(), tmpC2 = new THREE.Color(), focusP = new THREE.Vector3();

  function feedPost(cam) {
    const v = post.vol.uniforms, L = look;
    if (T.vol) { if (key.shadow.map && key.intensity > 0.001) { v.tShadow.value = key.shadow.map.depthTexture; v.uShadowM.value.copy(key.shadow.matrix); } else v.uSunCol.value.setRGB(0, 0, 0); }
    let n = 0, any = v.uSunCol.value.r + v.uSunCol.value.g > 0 && T.vol > 0;
    const haze = L.haze * tune.hazeGain * (envOpt().haze ?? 1);
    v.uHazeCap.value = exposure / (tune.hazeCap * (L.fCap ?? 1));
    let ns = 0;
    for (const l of lamps.live) {
      l.inVol = false;
      if (ns >= post.NSP || !l.shade || !l.spot) continue;
      const k = (l.vol ?? (l.haze ?? 1)) * L.vol * tune.shaftGain * (interior() ? 1 : 0.5) * l.shade.k;
      if (k <= 0) continue;
      const i = ns++;
      v.uSpotV.value[i] = l.shade.first;
      v.uSpotP.value[i].set(l.wp.x, l.wp.y, l.wp.z, l.range); v.uSpotC.value[i].set(l.c[0], l.c[1], l.c[2], k);
      v.uSpotD.value[i].set(l.wd.x, l.wd.y, l.wd.z, lamps.coneCos(l)); lamps.gobo(l, v.uSpotG.value[i]); any = true; l.inVol = true;
    }
    for (let i = ns; i < post.NSP; i++) v.uSpotC.value[i].w = 0;
    for (const l of lamps.cand || []) {
      if (n >= post.NL) break;
      if (l.k <= 0 || (l.inVol && l.want)) continue;
      const k = (l.haze ?? (l.dynamic ? 0.4 : 1)) * haze; if (k <= 0) continue;
      v.uLP.value[n].set(l.wp.x, l.wp.y, l.wp.z, Math.min(l.range, 14)); v.uLC.value[n].set(l.c[0], l.c[1], l.c[2], k);
      v.uLD.value[n].set(l.wd.x, l.wd.y, l.wd.z, l.spot ? lamps.coneCos(l) : -2); n++; any = true;
    }
    for (let i = n; i < post.NL; i++) v.uLC.value[i].w = 0;
    if (shafts.upload(post, cam, tune.beamGain * (L.fBeam ?? 1))) any = true;
    post.useVol = any;
  }

  R.render = (f = {}) => {
    if (!W) R.resize(canvas.clientWidth || canvas.width, canvas.clientHeight || canvas.height);
    const dt = clamp(num(f.dt, 1 / 60), 0, 0.25);
    time = typeof f.time === 'number' ? f.time : time + dt; G.uTime.value = time;
    const snapNow = fresh || !!f.cut; fresh = false;
    if (from) { blend = Math.min(1, blend + dt / blendS); look = mixLook(from, to, smooth(blend)); if (blend >= 1) { look = to; from = null; } applyLook(); }
    const on = tune.on;
    G.uOn.value.set(on.pom ? 1 : 0, on.reliefShadow ? tune.reliefShadow : 0, on.weather ? 1 : 0, on.rim ? 1 : 0);
    G.uOn2.value.set(on.bounce ? 1 : 0, on.reflect ? 1 : 0, 0, 0);
    if (!on.rim) G.uRim.value.w = 0; else G.uRim.value.w = look.rimL;

    const cam = f.camera || camera;
    cam.updateMatrixWorld();
    // focus
    let fd = f.focus;
    if (fd && typeof fd === 'object') { if (fd.isObject3D) fd.getWorldPosition(focusP); else v3(fd, focusP); fd = Math.max(0.1, -_d.copy(focusP).applyMatrix4(cam.matrixWorldInverse).z); }
    else { fd = num(fd, 0) > 0 ? fd : focus; cam.getWorldDirection(_d); focusP.copy(cam.position).addScaledVector(_d, Math.min(fd, 20)); }
    focus = snapNow ? fd : damp(focus, fd, tune.focusDampPerS, dt);

    sky.mesh.position.copy(cam.position);
    cam.getWorldDirection(_d);
    placeKey(_f.copy(cam.position).addScaledVector(_d, interior() ? 0 : 14));
    // Where no lamps are placed, lift the ambient so that the scene stays readable.
    if (look.night > 0.5 && envOpt().autoFill !== false && tune.autoFill > 0) {
      let sum = 0; const reach = interior() ? 12 : 35;
      for (const L of lamps.list) { if (L.flash || !(L.obj.intensity > 0) || !L.obj.visible) continue; lamps.world(L); const d = L.wp.distanceTo(focusP); if (d < reach) sum += Math.min(1, L.obj.intensity / (interior() ? 6 : 30)) * (1 - d / reach * 0.5); if (sum > 3) break; }
      const want = (1 - smooth(sum / (interior() ? 0.8 : 2.5))) * tune.autoFill * (look.fAuto ?? 1) * (interior() ? 1.5 : 1);
      const nb = snapNow ? want : damp(boost, want, 1.5, dt);
      if (Math.abs(nb - boost) > 0.002 || (snapNow && nb !== boost)) { boost = nb; applyLook(); }
    } else if (boost) { boost = 0; applyLook(); }
    const shot = f.shot || null, cutNow = snapNow || !!shot?.cut;
    G.uShape.value.y = on.soft ? 1 : 0;
    lamps.update(dt, time, cam, snapNow);
    const wantCine = shot ? (shot.cine ? 1 : 0) : 1;
    cine = cutNow ? wantCine : damp(cine, wantCine, 3, dt);
    frameExp = exposure * Math.max(0, num(f.post?.exposure, 1)) * (look.fPlay ? 2 ** (look.fPlay * (1 - cine)) : 1);
    if (look.fFig) { // figures in play keep more of their fill and rim
      const k = (1 + boost) * (1 + look.fFig * (1 - cine)), a = G.uFillL.value, r = G.uRim.value;
      a.set(look.fill[0] * k, look.fill[1] * k, look.fill[2] * k, 1); r.set(look.rim[0] * k, look.rim[1] * k, look.rim[2] * k, r.w);
    }
    if (rig) {
      const d0 = lamps.duck;
      rig.update(dt, time, cam, shot, cutNow);
      if (Math.abs(lamps.duck - d0) > 1e-3) lamps.reduck();
    }
    lamps.atlas?.begin();
    contacts.update(scene, on.contact);
    ripples.update(dt, cam, post);

    renderer.info.reset();
    const P = f.post || {}, S = R.settings, sFlash = clamp(num(S.flash, 1), 0, 1), sMotion = clamp(num(S.motion, 1), 0, 1), sShake = clamp(num(S.shake, 1), 0, 1);
    const fade = clamp(num(P.fade), 0, 1);
    const flash = limitFlash(clamp(num(P.flash), 0, 1), time) * sFlash * tune.flashMax;
    // trims that follow the shot: play or staged, the shot's own, and R.trim()
    const T0 = resetLive();
    for (const t of trims) { if (t.play && cine < 0.5) addTrim(T0, t.play); if (t.cine && cine >= 0.5) addTrim(T0, t.cine); }
    if (rig?.trim) addTrim(T0, rig.trim); else if (!rig && shot?.light) addTrim(T0, shot.light.trim ?? shot.light.grade);
    if (liveTrim) addTrim(T0, liveTrim);
    const exp = frameExp * 2 ** T0.ev;
    // on the scale of three's toneMappingExposure; effects follow part of what the firmer meter takes away
    const fm = post && look.fAdapt ? Math.pow(clamp(post.metered / 0.7, 0.5, 1.6), 0.5 * look.fAdapt) : 1;
    G.uExposure.value = R.exposure = exp * (post ? 1.2 * fm : 1.6);

    if (refl.rt) refl.render(cam, c => { sky.mesh.position.copy(c.position); lamps.bin(c); });
    sky.mesh.position.copy(cam.position);
    lamps.bin(cam);

    if (post) {
      const u = post.u;
      const bal = balance(T0);
      u.uSat.value = look.sat * T0.sat; u.uCon.value = look.con * T0.contrast; u.uToe.value = (look.toe || 0) + T0.black;
      u.uTint.value.setRGB(look.tint[0] * bal[0], look.tint[1] * bal[1], look.tint[2] * bal[2]);
      u.uShadowT.value.setRGB(look.shadow[0] * T0.shadows[0], look.shadow[1] * T0.shadows[1], look.shadow[2] * T0.shadows[2]);
      u.uMidT.value.setRGB(look.mid[0] * T0.mid[0], look.mid[1] * T0.mid[1], look.mid[2] * T0.mid[2]);
      u.uHighT.value.setRGB(look.high[0] * T0.highlights[0], look.high[1] * T0.highlights[1], look.high[2] * T0.highlights[2]);
      setC(post.vol.uniforms.uSunCol, look.sunCol, key.intensity * look.vol * (interior() ? 2.0 : 0.5));
      u.uExp.value = exp; u.uOlive.value = look.olive || 0; u.uKnee.value = look.knee || 0;
      G.uOn2.value.z = 1 / Math.max(0.05, exp); G.uOn2.value.w = tune.pictureGain;
      const adapt = on.adapt && look.meter > 0 && envOpt().adapt !== false;
      u.uMeter.value = adapt ? 1 : 0;
      const tc = look.fToneCol || WHITE; u.uTone.value.set(tc[0], tc[1], tc[2], look.fTone || 0); u.uCold.value = look.fCold || 0;
      const sc = look.fSplitCool || WHITE, sw = look.fSplitWarm || WHITE; u.uSplitC.value.set(sc[0], sc[1], sc[2], look.fSplit || 0); u.uSplitW.value.set(sw[0], sw[1], sw[2], look.fSplitAt || 0); u.uSplitD.value = look.fSplitDeep || 0; u.uHold.value = look.fHold || 0;
      u.uDeep.value.set((look.fDeep || 0) * (1 - 0.4 * (1 - cine)), look.fDeepAt || 0.06, look.fNeutral || 0, look.fVib || 0);
      if (adapt) {
        const a = look.fAdapt || 0, A = R.adapt, mx = (p, q) => p + (q - p) * a;
        post.meter.uniforms.uKeyM.value.set(look.meter, mx(tune.adaptStrength, A.down), mx(tune.adaptMin, A.min), mx(tune.adaptMax, A.max));
        post.meter.uniforms.uLiftK.value = mx(Math.min(0.8, tune.adaptStrength * 1.5), A.up);
        post.meter.uniforms.uLev.value.set(look.fLev || 0, A.spread, A.contrast, exp);
        post.meter.uniforms.uRate.value = snapNow || !metered ? 1 : 1 - Math.exp(-dt * tune.adaptPerS); }
      metered = adapt; u.uTime.value = time; u.uGrainT.value = Math.floor(time * tune.grainHz) % 997;
      u.uBloom.value = look.bloom * T0.bloom; u.uAO.value = look.ao; u.uGrain.value = on.grain ? look.grain * T0.grain : 0;
      u.uVig.value = look.vig * T0.vignette + num(P.vignette) * 1.2;
      u.uFade.value = fade; srgb(P.fadeColor, 0, u.uFadeCol.value);
      u.uFlash.value = flash; srgb(P.flashColor, 1, u.uFlashCol.value);
      u.uDesat.value = clamp(num(P.desat), 0, 1); u.uBlur.value = clamp(num(P.blur), 0, 1);
      u.uAb.value = clamp(num(P.aberration), 0, 1) * tune.aberrationMax * (0.4 + 0.6 * sMotion);
      u.uMem.value = clamp(Math.max(num(P.memory), look.memory || 0), 0, 1); u.uDream.value = clamp(Math.max(num(P.dream), look.dream || 0), 0, 1);
      u.uDread.value = clamp(num(P.dread), 0, 1); u.uHurt.value = clamp(num(P.hurt), 0, 1) * (0.5 + 0.5 * sFlash);
      u.uMotion.value = sMotion;
      const warp = clamp(num(P.warp), 0, 1) * (0.25 + 0.75 * sMotion);
      let wx = 0.5, wy = 0.5; const wa = P.warpAt;
      if (wa && (wa.isVector3 || wa.length >= 3)) { v3(wa, _d).project(cam); if (_d.z < 1) { wx = clamp(_d.x * 0.5 + 0.5, -0.5, 1.5); wy = clamp(_d.y * 0.5 + 0.5, -0.5, 1.5); } }
      else if (wa) { wx = num(wa[0] ?? wa.x, 0.5); wy = num(wa[1] ?? wa.y, 0.5); }
      u.uWarp.value = warp; u.uWarpP.value.set(wx, wy, tune.warpAmp, tune.warpRingsPerScreen); u.uWarpS.value = tune.warpSpeedRadS * (0.3 + 0.7 * sMotion);
      const lb = clamp(num(P.letterbox), 0, 1), asp = W / H;
      u.uBars.value = lb * (asp > 1 ? clamp((1 - asp / tune.letterboxAspect) / 2, 0.06, 0.14) : 0.08);
      const sh = clamp(num(P.shake), 0, 1) * sShake, s2 = sh * sh;
      u.uShake.value.set(s2 ? (Math.sin(time * 47) + Math.sin(time * 31.7)) * 0.5 * s2 * tune.shakeMaxFrac : 0, s2 ? (Math.sin(time * 53.3) + Math.sin(time * 27.1)) * 0.5 * s2 * tune.shakeMaxFrac : 0, s2 * Math.sin(time * 39) * tune.shakeMaxRad);
      const ap = Math.max(0, num(f.aperture));
      u.uFocus.value = focus; u.uDof.value = ap * tune.dofScale;
      if (post.ao) {
        const a = post.ao.uniforms; let c = 0;
        if (on.contact && T.contact) {
          const L = lamps.dominant(focusP);
          if (key.intensity > 0.6 || (!L && key.intensity > 0.2)) { _d.copy(sunDir).transformDirection(cam.matrixWorldInverse); a.uL.value.set(_d.x, _d.y, _d.z, 0); c = Math.min(0.5, 0.2 + key.intensity * 0.12); }
          else if (L) { _d.copy(L.wp).applyMatrix4(cam.matrixWorldInverse); a.uL.value.set(_d.x, _d.y, _d.z, 1); c = 0.4; }
        }
        a.uContact.value = c;
      }
      if (taa) {
        const fr = post.frame; fr.cut = cutNow; fr.still = !!f.still; fr.dt = dt; fr.motion = sMotion;
        if (cutNow) taa.frame = 0; else taa.frame++;
        R.taaFrame = taa.frame;
        if (on.taa) G.uTaa.value.set(1, taa.frame % 64, tune.taaLodBias + Math.log2(W / OW), (taa.frame * 0.618034) % 1); else G.uTaa.value.set(0, 0, 0, 0);
      }
      post.over.length = 0;
      for (const o of scene.children) { const m = o.material; if (o.visible && m?.isMeshBasicMaterial && m.toneMapped === false && m.depthTest === false && m.transparent) post.over.push(o); }
      post.render(scene, cam, () => { lastCalls = renderer.info.render.calls; lastTris = renderer.info.render.triangles; feedPost(cam); });
      sinceCut = cutNow ? 0 : sinceCut + 1;
      if (look.fitK) post.readMeter((capture || f.still) ? sinceCut < 3 || sinceCut % 8 === 0 : cutNow && !!rig?.info.on);
      else post.metered = 1;
    } else {
      renderer.toneMappingExposure = exp * (simple ? 1.3 : 1.6) * (1 - clamp(num(P.dread), 0, 1) * 0.25);
      renderer.setRenderTarget(null); renderer.render(scene, cam);
      lastCalls = renderer.info.render.calls; lastTris = renderer.info.render.triangles;
      drawVeil(srgb(P.flashColor, 1, tmpC), flash);
      drawVeil(srgb(P.fadeColor, 0, tmpC2), fade);
    }
  };

  R.stats = () => ({ calls: lastCalls, tris: lastTris, callsTotal: renderer.info.render.calls, lights: lamps.list.length, live: lamps.live.length, shadowed: lamps.atlas ? lamps.atlas.slots.filter(s => s.cur).length : 0, bodyShadows: lamps.atlas ? lamps.atlas.bodies.filter(s => s.cur).length : 0, rig: rig?.info.on ? rig.info.subject || 'at' : null,
    programs: renderer.info.programs?.length || 0, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, materials: mats.cache.size, width: W, height: H, look: lookId, quality: q.name });

  R.dispose = () => {
    R.clearSet(); lamps.dispose(); shafts.clear(true); refl.dispose(); contacts.dispose(); sky.dispose(); post?.dispose(); mats.dispose();
    key.shadow.map?.dispose(); blankVol.dispose(); veil?.material.dispose(); veil?.geometry.dispose();
    renderer.dispose();
  };

  await mats.loadShared();
  await R.setLook('night');
  return R;
}

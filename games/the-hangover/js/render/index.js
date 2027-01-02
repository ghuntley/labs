// Renderer for The Hangover. See README.md beside this file.
import * as THREE from '../../vendor/three.js';
import { TIERS, QUALITY, pickTier } from './tiers.js';
import { RT } from './tuning.js';
import { G, state, EXT, install, link, linkOf } from './shade.js';
import { Textures } from './textures.js';
import { Materials, color } from './materials.js';
import { prepare } from './edges.js';
import { LOOK, resolveLook, calibrate, sunDir, merge } from './looks.js';
import { Sky } from './sky.js';
import { Lights } from './lights.js';
import { Post } from './post.js';
import { Mirrors, Blobs, makeShaft } from './extras.js';
import { solve, pack, sample } from './bounce.js';
import { SURF } from './surfaces.js';
import * as geo from './geo.js';
import { Decals, DECALS } from './decals.js';
import { Clutter, THEMES } from './clutter.js';
import { ShotRig } from './shotrig.js';
import { PRESETS } from './shotlight.js';

export { TIERS, pickTier, RT as RENDER_TUNING };

const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const NOFIT = { ev: 0, wb: [1, 1, 1], sat: 1, slope: 1, toe: 0 };
const arr = c => (Array.isArray(c) ? c : (k => [k.r, k.g, k.b])(color(c)));

function blend(a, b, t) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length && typeof a[0] === 'number') return a.map((v, i) => v + (b[i] - v) * t);
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) { const o = { ...b }; for (const k in b) if (k in a) o[k] = blend(a[k], b[k], t); return o; }
  if (typeof a === 'string' && typeof b === 'string' && a[0] === '#' && b[0] === '#') return '#' + color(a).lerp(color(b), t).getHexString();
  return t < 0.5 && b !== undefined && a !== undefined && typeof b !== 'string' ? a : b;
}

// o: { tier, capture (deterministic output), assets, settings: { shake, flash, motion, dof, brightness } }
export async function createRenderer(canvas, o = {}) {
  const auto = !o.tier || o.tier === 'auto';
  let tier = QUALITY[o.tier] ? o.tier : pickTier();
  const capture = !!o.capture;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: capture, powerPreference: 'high-performance', stencil: false });
  renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 3000);
  const assets = o.assets || (await import('../ui/assets.js')).assets;
  const tex = new Textures(assets, renderer), mats = new Materials(tex);
  const sky = new Sky(renderer, tex), lights = new Lights(scene), mirrors = new Mirrors(renderer), blobs = new Blobs(scene);
  scene.add(sky.dome);
  const rig = new ShotRig(null, lights, p => lightHere(p));
  scene.fog = new THREE.FogExp2(0x888888, 0.001);

  let w = 1, h = 1, post = null, res = 1, def = {}, env = {}, look = calibrate(resolveLook('neutral')), lookId = 'neutral', underId = 'neutral';
  let from = null, to = look, mixT = 1, mixSec = 0, derived = null, envNow = null, probe = null, volume = null, built = false;
  let time = 0, frameN = 0, focus = 4, dofK = 0, cut = true, lastFlash = -1, flashGate = 1, prevFlash = 0;
  const hooks = new Set(), owned = [], shafts = [], hazes = new Set(), extraBlobs = new Set(), rimmed = new WeakSet();
  const perf = { acc: 0, n: 0, t: 0, good: 0, bad: 0, last: 0 };
  const stats = { calls: 0, tris: 0 };

  install(renderer, (obj, g, m) => {
    const info = linkOf(m)?.own?.info;
    if (!info || !obj.isMesh || Array.isArray(obj.material)) return null;
    if (info.custom && (!info.edges || !g.attributes.uv)) return null;
    return prepare(obj, g, info);
  });
  scene.onBeforeRender = (r, s, cam) => lights.upload(cam);

  const R = {
    THREE, renderer, scene, camera, assets, settings: o.settings || {}, capture, tier, q: null, root: null, geo, auto,
    get look() { return look; }, get lookId() { return lookId; }, get env() { return env; }, get placeDef() { return def; },
    sun: lights.sun, lights, tuning: RT,
    surfaces: Object.keys(SURF), looks: Object.keys(LOOK), decals: Object.keys(DECALS), themes: Object.keys(THEMES),

    setTier(t) {
      const next = QUALITY[t] ? t : t === 'auto' ? pickTier() : 'medium';
      const changed = R.q && next !== R.tier;
      // others size their own textures by q.tex; inside the renderer 0 means flat stand-ins
      R.tier = tier = next; R.q = { ...QUALITY[next], tier: next };
      if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) Object.assign(R.q, { mirror: 0, probe: 0 }); state.q = R.q.flat ? { ...R.q, tex: 0 } : R.q;
      state.gen++;
      tex.aniso = R.q.aniso;
      post?.dispose(); post = R.q.post ? new Post(renderer, R.q) : null;
      renderer.toneMapping = post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
      renderer.shadowMap.enabled = R.q.shadows > 0; renderer.shadowMap.type = THREE.BasicShadowMap; // raw depth; shade.js filters it
      lights.configure(R.q); lights.assignShadows(); rig.configure(R.q);
      res = 1; R.resize(w, h);
      if (changed) {
        mats.reset(); mats.loadShared(); sky.maps.clear();
        scene.traverse(n => { if (n.material) for (const m of [].concat(n.material)) m.needsUpdate = true; });
        apply(look, true);
      }
    },
    resize(cw, ch) {
      w = Math.max(1, cw); h = Math.max(1, ch);
      const pr = Math.min(globalThis.devicePixelRatio || 1, 2) * R.q.scale;
      const k = capture ? (o.pixelRatio || 1) : Math.min(pr, Math.sqrt(R.q.maxPixels / (w * h)));
      renderer.setPixelRatio(k); renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      sizePost();
    },

    // ---- surfaces
    loadSurfaces: ids => mats.load(ids || []),
    surface: (id, p = {}) => mats.surface(id, p),
    treat: (material, p = {}) => mats.treat(material, p),
    tune: (material, p) => mats.tune(material, p),
    texture: (path, p = {}) => tex.load(path, { srgb: true, max: R.q.tex || 256, ...p }),

    async model(path, p = {}) {
      const g = await assets.gltf(path);
      let skinned = p.skinned; if (skinned === undefined) g.scene.traverse(n => { if (n.isSkinnedMesh) skinned = true; });
      const root = skinned ? THREE.SkeletonUtils.clone(g.scene) : g.scene.clone(true);
      const waits = [], swapped = new Map();
      const conv = (src, mesh) => {
        if (!src) return src;
        const hit = /^srf_([a-z_0-9]+?)(?:__.*)?$/.exec(src.name || '');
        if (hit) {
          const params = { ...(src.userData || {}), ...(p.params?.[hit[1]] || {}), ...(p.params?.[src.name] || {}) };
          if (mesh.geometry.attributes.color && params.vertexColors === undefined) params.vertexColors = true;
          if (mesh.geometry.attributes._hg) params.vdata = true;
          delete params.name;
          const m = mats.surface(hit[1], params);
          const s = mats.sets.get(m.userData.tex); if (s && !s.loaded) waits.push(s.ready);
          mesh.geometry.userData.metres = true;
          return m;
        }
        if (swapped.has(src)) return swapped.get(src);
        const x = src.userData || {};
        let m = src;
        if (src.isMeshStandardMaterial && p.treat !== false && x.treat !== false && x.treat !== 0) {
          const t = {};
          for (const k of ['relief', 'kind', 'wear', 'dirt', 'scatter', 'scatterColor', 'trans', 'height', 'channel', 'clip', 'rim', 'local', 'dust', 'imperfections', 'wearColor', 'reflect', 'sway', 'wet']) if (x[k] !== undefined) t[k] = x[k];
          if (typeof t.height === 'string' && !t.height.startsWith('assets/')) t.height = path.replace(/[^/]*$/, '') + t.height;
          if (mesh.geometry.attributes._hg) t.vdata = true;
          if (src.transmission > 0) { m = src.clone(); m.transmission = 0; m.opacity = Math.min(m.opacity, 1 - src.transmission * 0.85); t.kind = 'glass'; }
          if (x.lightmap) waits.push(lightmap(m, x, path));
          mats.treat(m, { gltf: true, ...t, ...(p.treat || {}) });
        }
        swapped.set(src, m); return m;
      };
      const lamps = [], probes = [];
      root.traverse(n => {
        const u = n.userData || {};
        if (u.hg_light || n.isLight) lamps.push(n);
        if (u.hg_probe) probes.push(n);
        if (!n.isMesh) return;
        n.material = Array.isArray(n.material) ? n.material.map(m => conv(m, n)) : conv(n.material, n);
        const m0 = [].concat(n.material)[0];
        const noCast = u.shadow === false || u.shadow === 0 || m0?.userData.noShadow || m0?.transparent || p.shadow === false;
        n.castShadow = !noCast; n.receiveShadow = p.receive !== false;
        if (u.hg_mirror || m0?.userData.treat?.mirror) n.userData.hg_mirror = true;
      });
      await Promise.all(waits);
      root.userData.animations = g.animations;
      for (const n of lamps) adoptLamp(n, root);
      for (const n of probes) modelProbes.push(n);
      if (p.shadowOnly) root.traverse(n => { if (n.isMesh) { n.material = shadowOnly(); n.castShadow = true; } });
      return root;
    },

    // ---- building a place
    begin(d, root) {
      def = d || {}; env = { ...(def.env || {}) }; R.root = root; built = false; tex.epoch++;
      if (env.indoor === undefined && env.interior === undefined && def.indoor !== undefined) env.indoor = !!def.indoor;
      scene.add(root);
      for (const l of env.lights || []) R.light(l);
      for (const s of [...(Array.isArray(env.shafts) ? env.shafts : []), ...(env.beams || [])]) R.shaft(s);
    },
    // Lets a view adjust the environment while it builds.
    setEnv(e) { env = merge(env, e); if (built) { setLook(lookId, lastOver, 0); } else apply(current(), true); return env; },

    light(d) {
      if (d.type === 'sun' || d.type === 'dir' || d.type === 'directional') {
        const dir = d.dir || (d.pos ? (a => [d.pos[0] - a[0], d.pos[1] - a[1], d.pos[2] - a[2]])(d.at || [0, 0, 0]) : undefined);
        const prev = env.sun; R.setEnv({ sun: { ...(typeof env.sun === 'object' ? env.sun : {}), ...(dir ? { dir } : {}), ...(d.color !== undefined ? { color: d.color } : {}), ...(d.power !== undefined ? { power: d.power } : {}) } });
        return { obj: lights.sun, set(p) { R.setEnv({ sun: { ...env.sun, ...p } }); }, remove() { env.sun = prev; if (prev === undefined) delete env.sun; R.setEnv({}); } };
      }
      return lights.add(d, R.root || scene).handle;
    },
    flash(pos, col = 0xffffff, power = 20, sec = 0.2, range = 10) {
      const k = R.settings.flash ?? 1; if (k <= 0) return null;
      const l = lights.add({ pos: pos.isVector3 ? pos.toArray() : pos, color: col, power: power * k, range, life: Math.max(0.03, sec), glow: 1.5 }, scene);
      l.fade = 1; l.on = true; lights.active.push(l); return l.handle;
    },
    shaft(d) {
      if (!R.q.shafts) { const obj = new THREE.Object3D(); return { obj, set() { return this; }, remove() {} }; }
      const s = makeShaft(d, R.q); (d.parent || R.root || scene).add(s.obj); shafts.push(s); return s;
    },
    mirror(mesh, p = {}) {
      mesh.traverse(n => {
        if (!n.isMesh) return;
        let m = n.material; if (Array.isArray(m)) return;
        if (!m.userData.surface && !linkOf(m)?.own) { if (m.isMeshStandardMaterial) { if (p.rough !== undefined || m.roughness > 0.5) { m.roughness = p.rough ?? 0.08; } mats.treat(m, { kind: 'none', reflect: true }); } }
        n.receiveShadow = true;
      });
      mirrors.add(mesh, p); return mesh;
    },
    decal: (kind, pos, normal = [0, 1, 0], p = {}) => decals.add(kind, pos, normal, p),
    clutter: (theme, area, p = {}) => clutter.add(theme, area, p),
    // A patch of shimmering hot air. Returns { set(pos, k), remove() }.
    haze(pos, radius = 2, k = 1) { const e = { pos: new THREE.Vector3(...pos), radius, k }; hazes.add(e); return { set(p, s) { if (p) e.pos.set(p[0], p[1], p[2]); if (s !== undefined) e.k = s; }, remove() { hazes.delete(e); } }; },
    // A soft contact shadow that follows an object. Returns a remover.
    contact(obj, wd = 1, len = wd, a = 0.5) { const e = { obj, wd, len, a }; extraBlobs.add(e); return () => extraBlobs.delete(e); },
    // Marks an object as a character so that it takes rim light and shot lighting.
    rim(obj, k = 1) { obj.traverse(n => { if (n.isMesh) for (const m of [].concat(n.material)) { const L = m?.isMeshStandardMaterial && link(m); if (!L) continue; if (!L.rimSet) L.obj.value.x = k; if (!m.userData.shared) L.obj.value.z = 1; } }); return obj; },
    // Shot lighting from view code, over env.shotLight and g.shotLight. null clears it.
    shotLight(d) { rig.view = d ?? undefined; return rig.view; },
    get shotInfo() { return rig.info; },
    shotPresets: Object.keys(PRESETS),
    // A grade trim from view code. null clears it.
    grade(t) { rig.viewGrade = t ?? null; return rig.viewGrade; },
    // Light arriving at a point, for particles and the like: { sun: [r,g,b], dir, ambient: [r,g,b] }.
    lightAt(p) {
      const d = derived || derive(look); let a = [...d.amb];
      if (volume && p) { const s = sample(volume.v, p[0], p[1], p[2]); a = a.map((v, i) => v * (volume.floor + (1 - volume.floor) * s[3]) + s[i] * volume.gain); }
      const near = [0, 0, 0];
      if (p) for (const l of lights.active) { const dd = l.wp.distanceTo(_v.set(p[0], p[1], p[2])); if (dd < l.o.distance) { const k = l.o.intensity * (l.keep ? 1 : lights.gain ?? 1) * (1 - (dd / l.o.distance) ** 4) ** 2 / Math.max(dd * dd, 0.5), c = lights.hue(l); near[0] += c.r * k; near[1] += c.g * k; near[2] += c.b * k; } }
      const out = { sun: d.indoor ? d.sunE.map(v => v * 0.15) : d.sunE, dir: d.dir, ambient: a.map((v, i) => v + near[i] * 0.5 + d.bounce[i] * 0.5), night: look.night, indoor: d.indoor };
      if (p) for (const x of EXT) x.at?.(p, out, near);
      return out;
    },

    async end(d, root) {
      def = d || def; root ||= R.root;
      for (const c of [].concat(env.clutter || [])) if (c?.theme) R.clutter(c.theme, c.area, c);
      for (const c of env.decals || []) R.decal(c.kind, c.pos, c.normal, c);
      decals.flush(); clutter.flush();
      root.updateMatrixWorld(true);
      root.traverse(n => {
        if (n.userData.hg_mirror && !mirrors.list.some(e => e.mesh === n)) R.mirror(n, (m => (m && typeof m === 'object' ? m : {}))(parse(n.userData.hg_mirror)));
        if (n.isMesh && n.material && !Array.isArray(n.material)) {
          const m = n.material;
          if (m.userData.noShadow) n.castShadow = false;
          const info = linkOf(m)?.own?.info;
          if (info && (!info.custom || (info.edges && n.geometry.attributes.uv))) prepare(n, n.geometry, info);
        }
      });
      if (!mirrors.list.length && env.mirror !== false && R.q.mirror && R.q.detail >= 2) autoMirror(root);
      await tex.ready();
      look = to = current(); mixT = 1;
      adoptProbes();
      measurePlace(root);
      if (!def.view && look.indoor && env.roof !== false) greyRoof(root);
      autoLight();
      lights.assignShadows();
      apply(look, true);
      await tex.ready();
      built = true;
      await relight();
      if (!capture || o.warm) { try { lights.follow(camera); renderer.compile(scene, camera); } catch (e) { console.warn('render: warm-up', e.message); } }
      cut = true;
    },
    clear(root) {
      root?.removeFromParent();
      lights.clear(); mirrors.clear();
      for (const s of shafts.splice(0)) s.remove();
      for (const f of owned.splice(0)) f();
      decals.clear(); clutter.clear(); hazes.clear(); extraBlobs.clear();
      for (const x of EXT) x.clear?.();
      rig.clear(); sunSeen = null;
      dropProbe(); dropVolume(); modelProbes.length = 0; place = null; built = false; R.root = null; env = {}; def = {};
      G.hgProbe.value.w = 0;
    },
    setLook(id, over = {}, sec = 0) { setLook(id, over, sec); },
    // Re-solves bounce light and reflections after big changes to a place.
    relight: () => relight(),
    // Lets another module take part in lighting (js/bake). Besides the shader points listed in shade.js:
    //   light(ctx) -> Promise of true when it supplies the indirect light for this place, replacing the live volume
    //   bound(ctx) after environment uniforms are set; at(pos, out) adjusts R.lightAt; clear()
    extend(x) {
      EXT.push(x); state.gen++;
      scene.traverse(n => { if (n.material) for (const m of [].concat(n.material)) m.needsUpdate = true; });
      return x;
    },
    // What the renderer knows about the light of the current place.
    lighting: () => lighting(),

    render(f = {}) { frame(f); },
    before(fn) { hooks.add(fn); return () => hooks.delete(fn); },
    async ready() { await tex.ready(); if (pendingEnv) await pendingEnv; await tex.ready(); if (needRelight && built) await relight(); },
    // Lets other modules hold `ready` until their own loading is done.
    track: p => tex.track(p),
    trim() {
      const used = new Set(); scene.traverse(n => { if (n.material) for (const m of [].concat(n.material)) used.add(m); });
      mats.trim(used);
      const keep = new Set(); for (const s of mats.sets.values()) { keep.add(s.col); keep.add(s.nor); keep.add(s.h); }
      for (const m of used) for (const k of ['map', 'normalMap', 'emissiveMap']) if (m[k]) keep.add(m[k]);
      if (sky.u.tSky.value) keep.add(sky.u.tSky.value);
      if (tex.trim(1, keep)) sky.maps.clear();
      clutter.trim?.();
    },
    stats: () => ({ calls: stats.calls, tris: stats.tris, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, programs: renderer.info.programs?.length || 0, tier: R.tier, scale: +res.toFixed(2), lights: lights.active.length, lamps: lights.list.length, size: post ? [post.w, post.h] : [canvas.width, canvas.height] }),
    dispose() { R.clear(R.root); post?.dispose(); mirrors.dispose(); sky.dispose(); mats.reset(); tex.dispose(); decals.dispose(); renderer.dispose(); },
  };
  const decals = new Decals(R, tex, mats), clutter = new Clutter(R, mats); rig.attach(R); R.rig = rig;
  Object.defineProperty(R, 'post', { get: () => post });
  const _v = new THREE.Vector3();

  function sizePost() {
    if (!post) return;
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    post.setSize(Math.max(16, Math.round(s.x * res)), Math.max(16, Math.round(s.y * res)));
  }

  let shadowMat;
  const shadowOnly = () => (shadowMat ||= Object.assign(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), { userData: { hgSkip: true } }));

  async function lightmap(m, x, path) {
    const file = x.lightmap.startsWith('assets/') ? x.lightmap : path.replace(/[^/]*$/, '') + x.lightmap;
    try { const t = (await tex.load(file, { srgb: true, repeat: false, flipY: false, max: R.q.tex || 256 })).clone(); t.channel = 1; t.needsUpdate = true; m.lightMap = t; m.lightMapIntensity = (x.lightmapK ?? 4) * Math.PI; m.needsUpdate = true; } catch (e) { console.warn('render: lightmap', e.message); }
  }
  const modelProbes = [];
  const parse = v => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return {}; } };
  function adoptProbes() {
    const list = [];
    for (const n of modelProbes.splice(0)) { let top = n; while (top.parent) top = top.parent; if (top !== scene) continue; n.updateWorldMatrix(true, false); list.push({ ...parse(n.userData.hg_probe), pos: n.getWorldPosition(new THREE.Vector3()).toArray() }); }
    if (list.length) env.probes = [...[].concat(env.probes || []), ...list];
  }
  function adoptLamp(n, root) {
    let d = parse(n.userData.hg_light);
    if (n.isLight) {
      if (n.isDirectionalLight) { n.removeFromParent(); return; }
      d = { type: n.isSpotLight ? 'spot' : 'point', color: '#' + n.color.getHexString(), power: Math.min(200, n.intensity > 400 ? n.intensity / 170 : n.intensity), range: n.distance || 12, angle: n.angle, penumbra: n.penumbra, ...(d || {}) };
      const holder = new THREE.Object3D(); holder.position.copy(n.position); holder.quaternion.copy(n.quaternion); n.parent.add(holder); n.removeFromParent(); n = holder;
      d.dir = [0, 0, -1];
    }
    const l = lights.add({ ...d, pos: [0, 0, 0], parent: n, ...(d.type === 'spot' ? { dir: d.dir || [0, -1, 0] } : {}) });
    l.fixed = true; owned.push(() => lights.remove(l));
  }

  // ------------------------------------------------------------------ looks
  let lastOver = {};
  const current = () => {
    const cal = (L, id) => calibrate(!RT.on.calibrate ? { ...L, cal: false } : !RT.on.gradeFit && L.cal ? { ...L, cal: { ...L.cal, fit: 0 } } : L, id);
    const under = LOOK[lookId]?.keep ? cal(resolveLook(underId, env), underId) : null;
    return LOOK[lookId]?.keep ? resolveLook(lookId, {}, lastOver, under) : cal(resolveLook(lookId, env, lastOver), lookId);
  };
  function setLook(id, over = {}, sec = 0) {
    if (!LOOK[id]) { if (id) console.warn(`render: unknown look "${id}"`); id = 'neutral'; }
    const was = lookId; lookId = id; lastOver = over || {};
    if (!LOOK[id].keep) underId = id;
    else if (!built && def.look && LOOK[def.look] && !LOOK[def.look].keep) underId = def.look;
    to = current();
    if (sec > 0 && built) { from = look; mixT = 0; mixSec = sec; } else { look = to; mixT = 1; from = null; }
    apply(look, !sec);
    if (built && was !== id && !(LOOK[id].keep || (LOOK[was]?.keep && underId === litFor))) needRelight = true;
    if (!sec) cut = true;
  }

  // Physical quantities that follow from a look.
  function derive(L) {
    const indoor = !!L.indoor, dir = sunDir(L.sun), sc = color(L.sun.color, 0xffffff), sp = Math.max(0, L.sun.power || 0);
    if ((L.sunSat ?? 1) < 1) { const y = 0.2126 * sc.r + 0.7152 * sc.g + 0.0722 * sc.b, t = L.sunSat; sc.setRGB(y + (sc.r - y) * t, y + (sc.g - y) * t, y + (sc.b - y) * t); }
    const sunE = [sc.r * sp, sc.g * sp, sc.b * sp];
    const skyName = L.sky && (sky.has(L.sky)) ? L.sky : L.sky ? 'clear' : null;
    const envName = L.hdri || (indoor ? (L.night > 0.5 ? 'room_night' : 'room_day') : skyName || 'clear');
    const I = sky.info(envName), S = sky.info(skyName || 'clear');
    const tint = arr(L.ambientTint);
    // `ambient` 1 outdoors is the natural sky; indoors it is a fixed comfortable level
    const ambLevel = indoor ? L.ambient * 1.3 : L.ambient * 1.1;
    const ia = lum(I.avg) || 0.5;
    const amb = I.avg.map((v, i) => v / ia * ambLevel * tint[i]);
    const g = color(L.ground), ga = [g.r, g.g, g.b];
    const down = sunE.map((v, i) => v * Math.max(0, dir[1]) + amb[i]);
    const bounce = indoor ? [0, 0, 0] : ga.map((v, i) => v * down[i] * 0.8 * L.bounce);
    const groundRad = ga.map((v, i) => v * down[i] / Math.PI);
    let fog;
    if (L.fog.color) { const c = color(L.fog.color); const k = indoor ? lum(amb) / Math.PI * 1.5 + 0.02 : L.night > 0.5 ? 1 : Math.max(0.3, lum(S.hor) * L.skyK / Math.max(0.05, lum([c.r, c.g, c.b])) * 0.9); fog = [c.r * k, c.g * k, c.b * k]; if (!indoor && L.night <= 0.5) fog = fog.map(v => Math.min(v, 3)); }
    else fog = indoor ? amb.map(v => v / Math.PI) : S.hor.map((v, i) => { const l = lum(S.hor); return (l + (v - l) * L.skySat) * L.skyTint[i] * L.skyK; });
    return { indoor, dir, sunCol: sc, sunE, sp, skyName, envName, amb, ambLevel, bounce, groundRad, fog, ia };
  }

  let pendingEnv = null, envKey = '', needRelight = false, litFor = '';
  function apply(L, snap) {
    const d = derived = derive(L);
    const s = { dir: d.dir, ground: new THREE.Vector3(...d.groundRad), fog: new THREE.Vector3(...d.fog), sun: new THREE.Vector3(...d.sunE) };
    // indoors the light outside the windows is daylight whatever the room's own level
    if (d.indoor) s.ground.set(...d.groundRad).multiplyScalar(2);
    sky.set(d.skyName, L, s, R.q);
    lights.setSun(d.dir, d.sunCol, d.sp, { shadow: L.sun.shadow, soft: L.sun.soft, strength: L.sun.strength });
    lights.gain = L.lampGain ?? 1; lights.sat = L.lampSat ?? 1; G.hgCasc.value.x = L.lampFall || 0;
    G.hgAmbK.value.set(L.ambSat ?? 1, L.cal ? RT.bounceShape : 0, 1, 0);
    G.hgSunDir.value.fromArray(d.dir); G.hgSunCol.value.fromArray(d.sunE);
    scene.fog.color.setRGB(...d.fog); scene.fog.density = L.fog.density || 0;
    G.hgFog.value.set((L.fog.height || 0) + (def.floor || 0), Math.max(1e-4, L.fog.falloff ?? 0.01), L.fog.start || 0, L.fog.max ?? 1);
    G.hgFogSun.value.fromArray(d.sunE).multiplyScalar((L.fog.sun || 0) * 0.12);
    G.hgSkyK.value.set(d.indoor ? 1 : 0, L.wet || 0, L.wear ?? 1, def.floor || 0);
    G.hgWind.value.set(1, 0.35).multiplyScalar((L.wind ?? 1) * (R.settings.motion ?? 1));
    const key = `${d.envName}|${d.indoor ? '' : d.dir.map(v => v.toFixed(2)) + L.skyTint + L.ground}|${R.q.probe}`;
    if (key !== envKey) {
      envKey = key;
      const p = pendingEnv = sky.env(d.envName, L, s, R.q).then(e => { if (envKey !== key) return; envNow = e; sky.current = e; bindEnv(); }).catch(e => console.warn('render: env', e.message)).finally(() => { if (pendingEnv === p) pendingEnv = null; });
      tex.track(p);
    }
    bindEnv();
  }

  function bindEnv() {
    const d = derived, L = look; if (!d) return;
    const useProbe = probe && probe.ready;
    const e = useProbe ? probe : envNow;
    if (e) { scene.environment = e.texture; scene.environmentIntensity = 1; }
    const ia = e ? Math.max(1e-3, lum(e.avg)) : 0.5;
    // diffuse: reshape the probe's irradiance to the wanted level and hue
    const k = d.amb.map((v, i) => v / (Math.PI * Math.max(1e-3, e ? e.avg[i] : 0.5)));
    const flat = d.ambLevel / (Math.PI * ia), tint = arr(L.ambientTint);
    const keepHue = useProbe ? 0.6 : d.indoor ? 0.5 : 0.8;
    G.hgEnvK.value.set(...k.map((v, i) => v + (flat * tint[i] - v) * keepHue));
    const spec = d.indoor ? (useProbe ? L.reflect : L.reflect * d.ambLevel / (Math.PI * ia) * 1.6) : L.reflect * (e && !e.outdoor ? d.ambLevel / (Math.PI * ia) * 1.5 : Math.max(L.ambient, 0.2) * (L.night > 0.5 ? 1 : 1.1));
    G.hgSpecK.value.setScalar(spec);
    if (!d.indoor && e && !e.outdoor) G.hgSpecK.value.multiply(new THREE.Vector3(...tint));
    G.hgFill.value.fromArray(arr(L.fill));
    const vol = volume && R.q.volume;
    G.hgBounce.value.fromArray(d.bounce).multiplyScalar(vol ? 0.45 : 1);
    G.hgVolP.value.x = vol ? 1 : 0;
    G.hgCasc.value.w = Math.max(0.02, lum(d.amb) + (vol ? volume.mean : 0));
    G.hgProbe.value.w = useProbe && probe.box ? 1 : 0;
    for (const x of EXT) x.bound?.(G, d, L);
  }

  // ------------------------------------------------------------------ place analysis
  let place = null;
  function measurePlace(root) {
    const b = def.bounds || [-20, -2, -20, 20, 10, 20], floor = def.floor ?? 0;
    let x0 = b[0], z0 = b[2], x1 = b[3], z1 = b[5], top = 0;
    const walls = (def.solids || []).filter(s => s.box && !s.ghost);
    if (look.indoor && walls.length) {
      let a = [1e9, 1e9, -1e9, -1e9];
      for (const s of walls) { const [x, y, z, sx, sy, sz] = s.box, r = s.turn ? Math.hypot(sx, sz) / 2 : 0; const ex = r || sx / 2, ez = r || sz / 2; a = [Math.min(a[0], x - ex), Math.min(a[1], z - ez), Math.max(a[2], x + ex), Math.max(a[3], z + ez)]; top = Math.max(top, y + sy / 2); }
      if ((a[2] - a[0]) * (a[3] - a[1]) > 4) [x0, z0, x1, z1] = [Math.max(x0, a[0]), Math.max(z0, a[1]), Math.min(x1, a[2]), Math.min(z1, a[3])];
    }
    if (env.box) [x0, , z0, x1, top, z1] = env.box;
    const ceil = env.ceiling ?? (top > floor + 2 ? Math.min(top, floor + 14) : floor + 3.5);
    // average colours of what was built
    const acc = [0, 0, 0], fl = [0, 0, 0]; let wa = 0, wf = 0; const box = new THREE.Box3(), sz = new THREE.Vector3();
    let shiny = 0;
    root.traverse(n => {
      if (!n.isMesh || n.userData.hgIgnore || Array.isArray(n.material)) return;
      const m = n.material, c = m.userData.avg || m.color; if (!c || m.transparent) return;
      if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
      box.copy(n.geometry.boundingBox).applyMatrix4(n.matrixWorld).getSize(sz);
      const area = Math.min(400, sz.x * sz.y + sz.y * sz.z + sz.x * sz.z); if (!(area > 0)) return;
      const cc = m.map && !m.userData.avg ? [c.r * 0.6, c.g * 0.6, c.b * 0.6] : [c.r, c.g, c.b];
      const isFloor = sz.y < 0.3 && Math.abs(box.max.y - floor) < 0.3;
      for (let i = 0; i < 3; i++) { acc[i] += cc[i] * area; if (isFloor) fl[i] += cc[i] * area; }
      wa += area; if (isFloor) { wf += area; if ((m.roughness ?? 1) < 0.3) shiny += area; }
    });
    const norm = (a, k) => (k ? a.map(v => clamp(v / k, 0.08, 0.8)) : null);
    const long = !!def.road || Math.max(x1 - x0, z1 - z0) > 400;
    place = { x0, z0, x1, z1, floor, ceil, albedo: norm(acc, wa) || [0.45, 0.42, 0.38], floorAlbedo: norm(fl, wf), shiny: wf ? shiny / wf : 0, long };
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = Math.hypot(x1 - x0, z1 - z0) / 2;
    if (env.shadowRange) lights.extent = { near: Math.min(env.shadowRange, RT.shadowNearM * 1.5), far: env.shadowRange };
    else if (look.indoor && r < 26) lights.extent = { fixed: { c: new THREE.Vector3(cx, floor + 1, cz), r: Math.max(6, r) } };
    else if (look.indoor) lights.extent = { near: RT.shadowIndoorM, far: 40 };
    else if (long) lights.extent = { near: RT.shadowRoadNearM, far: RT.shadowRoadFarM };
    else lights.extent = { near: RT.shadowNearM, far: clamp(r, 25, 70) };
  }

  function autoMirror(root) {
    let best = null, ba = 6; const box = new THREE.Box3(), s = new THREE.Vector3();
    root.traverse(n => {
      if (!n.isMesh || Array.isArray(n.material) || !n.material.userData.reflect || n.isInstancedMesh) return;
      box.setFromObject(n).getSize(s); const a = s.x * s.z;
      if (s.y < 0.2 && a > ba && a < 5000) { ba = a; best = n; }
    });
    if (best) mirrors.add(best, { normal: [0, 1, 0], auto: true });
  }

  // Blockout interiors come without a ceiling; give them one so that they light like rooms.
  function greyRoof(root) {
    const P = place, g = new THREE.PlaneGeometry(P.x1 - P.x0, P.z1 - P.z0).rotateX(Math.PI / 2), m = new THREE.MeshStandardMaterial({ color: 0x8a847a, roughness: 0.9, shadowSide: THREE.DoubleSide });
    const roof = new THREE.Mesh(g, m); roof.position.set((P.x0 + P.x1) / 2, P.ceil, (P.z0 + P.z1) / 2); roof.castShadow = roof.receiveShadow = true; roof.name = 'grey-roof';
    root.add(roof); owned.push(() => { g.dispose(); m.dispose(); });
  }

  // Practicals for interiors (and night exteriors) that declare few or none.
  function autoLight() {
    lights.clear(l => l.auto);
    if (!RT.on.autoLights || env.autoLight === false || env.auto === false || !place) return;
    const L = look, mine = lights.list.filter(l => !l.life && (!l.d.parent || l.fixed));
    const P = place, area = (P.x1 - P.x0) * (P.z1 - P.z0);
    const given = mine.reduce((s, l) => s + l.o.intensity, 0);
    const col = L.lamps.color, pw = L.lamps.power * (typeof env.autoLight === 'number' ? env.autoLight : 1);
    if (L.indoor) {
      const need = area * 0.9 * pw;
      if (given > need * 0.5 && env.autoLight === undefined) return;
      if (mine.length >= 3 && env.autoLight === undefined) return;
      const W = P.x1 - P.x0, D = P.z1 - P.z0, sp = clamp(Math.sqrt(area / 6), 3.5, 9);
      const nx = Math.max(1, Math.round(W / sp)), nz = Math.max(1, Math.round(D / sp)), hgt = Math.min(P.ceil - P.floor, 6);
      const y = P.floor + hgt - Math.min(0.5, hgt * 0.15), cellA = area / (nx * nz);
      const solids = (def.solids || []).filter(s => s.box && !s.ghost);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const x = P.x0 + (i + 0.5) * W / nx, z = P.z0 + (j + 0.5) * D / nz;
        if (solids.some(s => Math.abs(s.box[0] - x) < s.box[3] / 2 && Math.abs(s.box[2] - z) < s.box[5] / 2 && Math.abs(s.box[1] - y) < s.box[4] / 2)) continue;
        const power = clamp(cellA * 0.55, 4, 60) * pw * (hgt / 3) ** 1.2 * (1 - Math.min(0.6, given / Math.max(need, 1)));
        lights.add({ type: 'spot', pos: [x, y, z], at: [x, P.floor, z], angle: 1.25, penumbra: 1, color: col, power, range: Math.max(7, sp * 1.8 + hgt), auto: true, glow: 0.15 }, R.root);
      }
    } else if (L.night > 0.5 && given < 20) {
      // a few pools of light near where the action is
      const marks = Object.values(def.marks || {}).slice(0, 40), put = [];
      for (const m of marks) { if (put.length >= 5) break; if (put.some(p => Math.hypot(p[0] - m[0], p[2] - m[2]) < 9)) continue; put.push(m); }
      if (!put.length) put.push([(P.x0 + P.x1) / 2, P.floor, (P.z0 + P.z1) / 2]);
      put.forEach((m, i) => lights.add({ pos: [m[0] + 2.5, (m[1] || 0) + 4, m[2] + 1.5], color: i % 2 ? '#ffc890' : col, power: 22 * pw, range: 16, auto: true, glow: 0.3 }, R.root));
    }
  }

  // ------------------------------------------------------------------ bounce and probes
  function dropVolume() { if (volume) { volume.tex.dispose(); volume = null; } G.hgVolP.value.x = 0; G.hgVol.value = blankVol; }
  const blankVol = G.hgVol.value;
  function dropProbe() { if (probe) { probe.rt?.dispose(); probe = null; } }

  // Reads back where sunlight lands inside a building, through the real window openings.
  function sunVisibility() {
    if (!R.q.shadows || !lights.casting) return null;
    const P = place, c = new THREE.Vector3((P.x0 + P.x1) / 2, P.floor, (P.z0 + P.z1) / 2), r = Math.min(60, Math.hypot(P.x1 - P.x0, P.z1 - P.z0) / 2 + 2);
    if (P.long || r >= 60) { const m = def.marks?.start || Object.values(def.marks || {})[0]; if (m && !look.indoor) c.set(m[0], m[1] || 0, m[2]); }
    lights.fit(lights.sun, c, r, 100);
    const N = 256, rt = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false });
    // render shadow map through a throwaway view
    const tiny = new THREE.WebGLRenderTarget(4, 4), cam = camera.clone(); cam.position.copy(c).y += 1.5; cam.lookAt(c.x + 1, c.y + 1.5, c.z); cam.updateMatrixWorld();
    const hid = hideLive(); lights.sun.shadow.needsUpdate = true;
    renderer.setRenderTarget(tiny); renderer.render(scene, cam); renderer.setRenderTarget(null); tiny.dispose(); hid();
    const sm = lights.sun.shadow.map; if (!sm) { rt.dispose(); return null; }
    const mat = new THREE.ShaderMaterial({ uniforms: { t: { value: sm.depthTexture } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: '#include <packing>\nvarying vec2 v; uniform highp sampler2D t; void main(){ gl_FragColor = packDepthToRGBA(min(texture2D(t, v).r, 0.99999)); }', depthTest: false });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; const sc = new THREE.Scene(); sc.add(q);
    renderer.setRenderTarget(rt); renderer.render(sc, cam); const px = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(rt, 0, 0, N, N, px); renderer.setRenderTarget(null);
    rt.dispose(); mat.dispose(); q.geometry.dispose();
    const depth = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) depth[i] = (px[i * 4] / 255) * (255 / 256) + (px[i * 4 + 1] / 255) / 256 + (px[i * 4 + 2] / 255) / 65536;
    const M = lights.sun.shadow.matrix.clone(), v = new THREE.Vector3(), outside = look.indoor ? 0 : 1;
    return (x, y, z) => { v.set(x, y, z).applyMatrix4(M); const i = Math.floor(v.x * N), j = Math.floor(v.y * N); if (i < 0 || j < 0 || i >= N || j >= N) return outside; return v.z - 0.004 <= depth[j * N + i] ? 1 : 0; };
  }
  let sunSeen = null;
  // Ambient light and sun visibility where a subject stands.
  function lightHere(p) {
    const d = derived; let amb = d.amb.map((v, i) => v + d.bounce[i] * 0.4 + arr(look.fill)[i]), dir = null;
    if (volume) {
      const v = volume.v, s = sample(v, p[0], p[1], p[2]);
      amb = d.amb.map((x, i) => x * (volume.floor + (1 - volume.floor) * s[3]) + s[i] * volume.gain + d.bounce[i] * 0.2 + arr(look.fill)[i]);
      const c = p.map((x, i) => clamp(Math.floor((x - v.lo[i]) / v.size[i] * v.n[i]), 0, v.n[i] - 1)), j = ((c[2] * v.n[1] + c[1]) * v.n[0] + c[0]) * 3;
      dir = [v.dir[j], v.dir[j + 1], v.dir[j + 2]];
    }
    let sun = sunSeen ? (sunSeen(p[0], p[1], p[2]) + sunSeen(p[0] + 0.15, p[1] - 0.2, p[2]) + sunSeen(p[0] - 0.15, p[1] - 0.2, p[2] + 0.1)) / 3 : null;
    if (EXT.length) { const out = { sun: d.sunE, dir: d.dir, ambient: amb, night: look.night, indoor: d.indoor, vis: sun }; for (const x of EXT) x.at?.(p, out, [0, 0, 0]); amb = out.ambient; sun = out.vis ?? sun; }
    return { amb, dir, sun };
  }
  function hideLive() {
    const hid = scene.children.filter(c => c.visible && c !== R.root && c !== lights.group && c !== sky.dome);
    for (const c of hid) c.visible = false; return () => { for (const c of hid) c.visible = true; };
  }

  async function relight() {
    needRelight = false; if (!place || !R.root) return;
    if (pendingEnv) await pendingEnv;
    const L = to; if (mixT < 1) { look = to; }
    apply(L, true); litFor = LOOK[lookId].keep ? underId : lookId;
    const d = derived, P = place, q = R.q;
    dropProbe(); dropVolume(); bindEnv();
    sunSeen = d.sp > 0 && R.q.shadows && (d.indoor || !P.long) ? sunVisibility() : null;
    let taken = false;
    if (EXT.length) {
      for (const x of EXT) if (x.light) { try { taken = (await x.light(lighting())) || taken; } catch (e) { console.warn('render: extension', e); } }
      if (place !== P) return;
    }
    if (!taken && q.volume && env.bounce !== 0 && env.volume !== false && (!P.long || env.baked)) {
      try {
        const lamps = lights.list.filter(l => !l.life && (!l.d.parent || l.fixed) && l.o.intensity > 0 && l.d.bake !== false);
        const over = lamps.length > q.lights;
        const list = lamps.map(l => { lights.world(l); const k = l.o.intensity * (lights.gain ?? 1), c = lights.hue(l); return { p: l.wp.toArray(), c: [c.r * k, c.g * k, c.b * k], r: l.o.distance, d: l.spot ? l.wd.toArray() : null, cos: Math.cos(l.o.angle), cosIn: Math.cos(l.o.angle * (1 - l.o.penumbra)), spill: over ? 0.25 * (1 - q.lights / lamps.length) + 0.1 : 0 }; });
        const extra = [].concat(env.probes || []).filter(p => p.color || p.power).map(p => { const c = color(p.color, 0xffffff), k = p.power ?? 1; return { p: p.pos, c: [c.r * k, c.g * k, c.b * k], r: p.radius ?? p.range ?? 5 }; });
        for (const wdw of env.windows || []) { const c = d.sunE.map((v, i) => v * 0.25 + d.amb[i] * 0.5); extra.push({ p: wdw.pos || wdw, c: c.map(v => v * (wdw.power ?? 1)), r: wdw.radius ?? 6 }); }
        let lo, hi;
        if (d.indoor) { lo = [P.x0, P.floor, P.z0]; hi = [P.x1, P.ceil, P.z1]; }
        else {
          const m = def.marks?.start || Object.values(def.marks || {})[0] || [(P.x0 + P.x1) / 2, 0, (P.z0 + P.z1) / 2], R2 = 45;
          const cx = P.x1 - P.x0 > 90 ? clamp(m[0], P.x0 + R2, P.x1 - R2) : 0, cz = P.z1 - P.z0 > 90 ? clamp(m[2], P.z0 + R2, P.z1 - R2) : 0;
          lo = [P.x1 - P.x0 > 90 ? cx - R2 : P.x0, P.floor, P.z1 - P.z0 > 90 ? cz - R2 : P.z0]; hi = [P.x1 - P.x0 > 90 ? cx + R2 : P.x1, P.floor + 10, P.z1 - P.z0 > 90 ? cz + R2 : P.z1];
        }
        const hasSolids = (def.solids || []).some(s => !s.ghost);
        if (d.indoor || hasSolids || list.length || extra.length) {
          const baked = typeof env.baked === 'string' ? await loadBaked(env.baked) : env.baked;
          const v = baked?.data ? revive(baked) : solve({ lo, hi, solids: def.solids, floor: P.floor, ceil: P.ceil, indoor: d.indoor, lamps: list, extra,
            sun: d.sp > 0 ? { d: d.dir, c: d.sunE } : null, sunVis: d.indoor && d.sp > 0 ? sunSeen : null,
            albedo: P.albedo, floorAlbedo: P.floorAlbedo || (d.indoor ? P.albedo : (c => [c.r, c.g, c.b])(color(L.ground))),
            spacing: d.indoor ? [0, 1.6, 1.1, 0.8][q.volume] : [0, 4, 3, 2.2][q.volume], cap: [0, 1500, 4000, 8000][q.volume], rays: q.volume < 2 ? 13 : 26, multi: L.cal ? RT.bounceMulti : 0.7 });
          const gain = (L.bounce ?? 1) * 0.8, fl = !L.cal ? 0.4 : d.indoor ? RT.openFloorIn : RT.openFloorOut;
          const pk = pack(v, gain, fl);
          const t = new THREE.Data3DTexture(pk.bytes, v.n[0], v.n[1] * 2, v.n[2]); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
          volume = { v, tex: t, gain, floor: fl, mean: pk.mean };
          G.hgVol.value = t; G.hgVolLo.value.fromArray(v.lo); G.hgVolK.value.set(1 / v.size[0], 1 / v.size[1], 1 / v.size[2]);
          G.hgVolP.value.set(1, pk.range, 0.5, 0.5 / (v.n[1] * 2));
        }
      } catch (e) { console.warn('render: bounce', e); dropVolume(); }
    }
    bindEnv();
    if (q.probe && RT.on.probe && d.indoor && env.probe !== false && env.reflections !== false) captureProbe();
    if (mixT < 1) { look = blend(from, to, mixT); apply(look); }
  }
  function lighting() {
    const d = derived || derive(look);
    const lamps = lights.list.filter(l => !l.life).map(l => {
      lights.world(l);
      const h = lights.hue(l); return { lamp: l, p: l.wp.toArray(), c: [h.r, h.g, h.b], k: l.o.intensity * (l.keep ? 1 : lights.gain ?? 1), raw: { c: [l.o.color.r, l.o.color.g, l.o.color.b], k: l.o.intensity }, r: l.o.distance, d: l.spot ? l.wd.toArray() : null,
        angle: l.o.angle, penumbra: l.o.penumbra, fixed: (!l.d.parent || !!l.fixed) && !l.d.dynamic, on: lights.visible(l), shadowed: !!l.slot, bake: l.d.bake !== false, auto: l.auto, flicker: l.flicker || 0 };
    });
    const S = sky.info(d.skyName || 'clear');
    return { R, G, def, env, root: R.root, look: to, lookId: litFor || lookId, q: R.q, place, lamps, indoor: d.indoor, night: to.night,
      sun: { dir: d.dir, c: d.sunE, power: d.sp, cast: lights.casting }, ambient: d.amb, bounce: d.bounce, ground: d.groundRad, sky: S, skyName: d.skyName, dome: sky.dome,
      geometry: n => { const info = !Array.isArray(n.material) && linkOf(n.material)?.own?.info; return info && (!info.custom || (info.edges && n.geometry.attributes.uv)) ? prepare(n, n.geometry, info) : n.geometry; },
      calib: { ambSat: to.ambSat ?? 1, lampFall: to.lampFall || 0, bounceMulti: RT.bounceMulti, openFloor: d.indoor ? RT.openFloorIn : RT.openFloorOut },
      hideLive };
  }
  async function loadBaked(path) { try { return await assets.json(path); } catch (e) { console.warn('render: baked light', e.message); return null; } }
  function revive(b) {
    const dec = s => (typeof s === 'string' ? Float32Array.from(atob(s), ch => ch.charCodeAt(0)) : Float32Array.from(s));
    let data = dec(b.data), dir = b.dir ? dec(b.dir) : new Float32Array(data.length / 4 * 3);
    if (typeof b.data === 'string') { const k = b.range || 4; data = data.map((v, i) => (i % 4 === 3 ? v / 255 : (v / 255) ** 2 * k)); if (typeof b.dir === 'string') dir = dir.map(v => v / 127.5 - 1); }
    return { n: b.n, lo: b.lo, size: b.size, data, dir };
  }

  function captureProbe() {
    const P = place, pr = (typeof env.probe === 'object' && env.probe) || [].concat(env.probes || []).find(p => p.reflect || p.box) || {};
    let pos = pr.pos;
    if (!pos) { const m = def.marks?.center || def.marks?.mid; pos = m ? [m[0], P.floor + 1.6, m[2]] : [(P.x0 + P.x1) / 2, P.floor + Math.min(1.7, (P.ceil - P.floor) / 2), (P.z0 + P.z1) / 2]; }
    const at = new THREE.Vector3(...pos), size = R.q.probe;
    const cam = new THREE.PerspectiveCamera(); cam.position.copy(at); cam.updateMatrixWorld();
    lights.update(0, cam, true); lights.follow(cam);
    const restore = hideLive(); mirrors.off();
    const sh = shafts.filter(s => s.obj.visible); sh.forEach(s => (s.obj.visible = false));
    try {
      // measure the mean so that exposure-independent scaling stays right
      const crt = new THREE.WebGLCubeRenderTarget(16, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(0.1, 500, crt); cc.position.copy(at); scene.add(cc); cc.update(renderer, scene); scene.remove(cc);
      const buf = new Uint16Array(16 * 16 * 4), avg = [0, 0, 0];
      for (let f = 0; f < 6; f++) { renderer.readRenderTargetPixels(crt, 0, 0, 16, 16, buf, f); for (let i = 0; i < 256; i++) for (let c = 0; c < 3; c++) { const v = THREE.DataUtils.fromHalfFloat(buf[i * 4 + c]); avg[c] += Number.isFinite(v) ? Math.min(v, 50) / 1536 : 0; } }
      crt.dispose();
      if (lum(avg) > 0.004) {
        const rt = sky.pmrem.fromScene(scene, 0.02, 0.1, 500, { size, position: at });
        probe = { rt, texture: rt.texture, avg, ready: true, box: true };
        const b = pr.box || [P.x0, P.floor, P.z0, P.x1, P.ceil, P.z1];
        G.hgProbe.value.set(at.x, at.y, at.z, 1); G.hgProbeLo.value.set(b[0], b[1], b[2]); G.hgProbeHi.value.set(b[3], b[4], b[5]);
        // a single box suits one room; sprawling floor plans keep a looser fit
        if (!pr.box && (P.x1 - P.x0) * (P.z1 - P.z0) > 900) probe.box = false;
      }
    } catch (e) { console.warn('render: probe', e.message); }
    renderer.setRenderTarget(null);
    sh.forEach(s => (s.obj.visible = true)); restore();
    bindEnv();
  }

  // ------------------------------------------------------------------ frame
  const _f = new THREE.Vector3(), _s = new THREE.Vector3();
  function frame(f) {
    const dt = f.dt ?? 1 / 60, fx = f.fx || {}, S = R.settings;
    time = f.time ?? time + dt; frameN++;
    G.hgTime.value = time % 3600;
    const snap = cut || !!f.cut; cut = false;
    if (mixT < 1) { mixT = Math.min(1, mixT + dt / mixSec); const e = mixT * mixT * (3 - 2 * mixT); look = mixT >= 1 ? to : blend(from, to, e); apply(look); }
    if (needRelight && built && mixT >= 1 && !pendingEnv) relight();
    for (const fn of hooks) { try { fn(f); } catch (e) { console.error(e); hooks.delete(fn); } }
    decals.flush();
    camera.updateMatrixWorld();
    const L = look, d = derived, motion = S.motion ?? 1, flashK = S.flash ?? 1;

    // lens
    const tf = f.focus > 0 ? f.focus : 4;
    focus = snap || capture && frameN < 3 ? tf : damp(focus, tf, RT.focusPullPerSec, dt);
    lights.calm = flashK;
    lights.follow(camera, focus);

    // characters
    const rimC = color(L.rim.color), rp = RT.on.rim ? L.rim.power * RT.charRim : 0;
    const rimLevel = rp * (0.25 + lum(d.amb) * 0.9 + Math.min(1, lum(d.sunE)) * 0.25);
    G.hgRim.value.set(rimC.r * rimLevel, rimC.g * rimLevel, rimC.b * rimLevel, 3.2);
    _s.fromArray(d.dir).transformDirection(camera.matrixWorldInverse);
    const side = d.sp > 0.2 ? clamp(_s.x * 2, -1, 1) : 0.7;
    G.hgRimDir.value.set(side || 0.6, 0.55, -0.45).normalize();
    G.hgRim2.value.set((side || 0.6) * 0.8, 0.8, 0.45).normalize();
    G.hgCharFill.value.fromArray(d.amb).multiplyScalar(L.charFill * 2).addScalar(L.charFill * 0.15).multiplyScalar(RT.charLift);

    // on-camera flash for snapshots
    lights.extra = L.flashbulb > 0 ? [{ wp: camera.position.clone().add(_v.set(0.1, 0.15, 0).applyQuaternion(camera.quaternion)), c: new THREE.Color(1, 0.97, 0.94), k: L.flashbulb * (focus * focus + 0.35) * (1.2 + lum(d.amb) * 0.8 + (d.indoor ? 0 : lum(d.sunE) * 0.4)), r: 30 }] : null;
    lights.update(dt, camera, snap);
    try { rig.update(f, { d, L, env, lookId }, snap, dt); } catch (e) { if (!rig.warned) { rig.warned = true; console.warn('render: shot light', e); } rig.clear(); }
    const trim = rig.grade;

    blobs.begin();
    const blobK = RT.contactShadowAlpha * (d.indoor ? 1 : d.sp > 1 && R.q.shadows ? 0.6 : 1);
    if (f.figs) for (const [a, rec] of f.figs) {
      const root = rec.fig?.root; if (!root || !root.visible) continue;
      if (!rimmed.has(root) || (frameN + (a.uid || 0)) % 45 === 0) { R.rim(root); rimmed.add(root); }
      if (!RT.on.blobs || a.ride) continue;
      const hgt = rec.fig.height || a.height || 1.7, lying = /^lie|down/.test(a.pose || '') || (a.act?.hold && a.act.done);
      let y = a.pos[1]; if (a.seat && lying) y += a.seat; else if (a.fixed && !a.seat) y = f.g?.world?.ground(a.pos[0], a.pos[1] + 0.1, a.pos[2])?.y ?? y;
      const lift = clamp(1 - (a.pos[1] - y) / 1.5, 0, 1);
      if (a.creature === 'tiger') blobs.add(a.pos[0], y, a.pos[2], 1.1, 2.5, a.heading, blobK * lift);
      else if (lying) blobs.add(a.pos[0] - Math.sin(a.heading) * 0.1, y, a.pos[2] - Math.cos(a.heading) * 0.1, 0.9, 2.1 * hgt / 1.8, a.heading, blobK * 0.8);
      else { const s = 0.55 * hgt + 0.1; blobs.add(a.pos[0], y, a.pos[2], s, s, 0, blobK * lift); }
    }
    if (RT.on.blobs && f.g?.things) for (const t of f.g.things.values()) {
      if (!t.visible || t.ride) continue;
      if (t.vehicle) { if (Math.abs(t.pos[0] - camera.position.x) + Math.abs(t.pos[2] - camera.position.z) < 120) blobs.add(t.pos[0], t.pos[1], t.pos[2], t.size[0] * 1.45, t.size[2] * 1.3, t.heading, 0.75, 1); }
    }
    for (const e of extraBlobs) { if (!e.obj.visible || !e.obj.parent) continue; e.obj.getWorldPosition(_v); blobs.add(_v.x, _v.y, _v.z, e.wd, e.len, e.obj.rotation.y, e.a); }
    blobs.end();

    renderer.info.reset();
    const fit = L.fit || NOFIT;
    const exposure = 2 ** ((L.exposure || 0) + (fx.exposure || 0) + trim.ev + fit.ev) * (o.exposure || 1);
    const bright = S.brightness ?? 1;

    // limit full-screen flashes
    let fl = clamp(fx.flash || 0, 0, 1);
    if (fl > 0.3 && prevFlash <= 0.3) { flashGate = time - lastFlash < 1 / RT.flashPerSec && time >= lastFlash ? 0.25 : 1; lastFlash = time; }
    prevFlash = fl; fl *= flashK * flashGate * RT.flashMax;

    if (!post) {
      renderer.toneMappingExposure = exposure * bright * (1 + fl * 2) * 1.1;
      renderer.setRenderTarget(null); renderer.render(scene, camera);
      stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
      return;
    }

    govern(dt);
    if (RT.on.mirror && mirrors.list.length) {
      // shadows must exist before the mirror pass borrows them
      if (!lights.sun.shadow.map && lights.sun.castShadow) { post.begin(); renderer.render(scene, camera); }
      mirrors.render(scene, camera, R.q, post.w, post.h, null, [blobs.mesh]);
    } else mirrors.off();

    post.begin(); renderer.render(scene, camera);
    stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;

    const p = post.p, u = post.u, C = post.comb.uniforms;
    const ambL = lum(d.amb), sunL = lum(d.sunE);
    p.ao = RT.on.ao ? L.ao : 0; p.gi = RT.on.gi ? L.gi * (L.bounce ?? 1) : 0;
    post.ao && (post.ao.uniforms.uRad.value = d.indoor ? 0.7 : 1.0);
    const refL = (ambL + sunL * 0.3) * 0.25 / Math.PI + 0.01;
    C.uSunShare.value.set(clamp(sunL / (sunL + ambL + 0.01), 0, 0.85), Math.max(1.5, (ambL + sunL) * 0.6), refL);
    p.contact = RT.on.contact && lights.casting && post.contact ? L.contact : 0;
    if (p.contact) post.contact.uniforms.uL.value.copy(_s);
    p.ssr = RT.on.ssr && post.ssr && !G.hgMirrorK.value.x ? (env.ssr ?? Math.max(L.wet > 0 ? L.wet : 0, 0)) : 0;
    if (p.ssr) { const s = post.ssr.uniforms; s.uFloor.value = def.floor || 0; s.uWet.value = L.wet; s.tNoise.value = G.hgNoise.value; }

    // volumetrics
    const V = post.vol.uniforms; let anyVol = false;
    const sm = lights.sun.shadow.map;
    if (RT.on.vol && R.q.vol && sm && lights.casting && L.haze > 0 && L.shafts > 0) {
      V.tShadow.value = sm.depthTexture; V.uShadowM.value.copy(lights.sun.shadow.matrix); V.uSunDir.value.fromArray(d.dir);
      V.uSunCol.value.fromArray(d.sunE).multiplyScalar(L.shafts * (d.indoor ? 0.8 : 1.0));
      V.uFog.value.set(L.haze, def.floor || 0, d.indoor ? 0 : 0.04, d.indoor ? 40 : Math.min(80, lights.extent.near * 5 || 60));
      if (d.indoor && place) { V.uLo.value.set(place.x0, place.floor, place.z0); V.uHi.value.set(place.x1, place.ceil, place.z1); V.uOut.value = 0; }
      else { V.uLo.value.set(-1e5, -1e5, -1e5); V.uHi.value.set(1e5, 1e5, 1e5); V.uOut.value = 0.6; }
      anyVol = true;
    } else V.uSunCol.value.set(0, 0, 0);
    V.tNoise.value = G.hgNoise.value; V.uTime.value = G.hgTime.value;
    const glowK = RT.on.vol ? L.glow * 0.0025 : 0;
    const near = glowK > 0 ? [...lights.active, ...lights.list.filter(l => l.slot)].filter(l => l.glow > 0).sort((a, b) => b.score - a.score) : [];
    for (let i = 0; i < post.NL; i++) {
      const l = near[i];
      if (!l) { V.uLP.value[i].w = 0; continue; }
      const k = lights.level(l) * (l.slot ? 1 : l.fade) * glowK * l.glow;
      V.uLP.value[i].set(l.wp.x, l.wp.y, l.wp.z, Math.min(l.o.distance, 12)); const hc = lights.hue(l); V.uLC.value[i].set(hc.r * k, hc.g * k, hc.b * k);
      V.uLD.value[i].set(l.wd.x, l.wd.y, l.wd.z, l.spot ? Math.cos(l.o.angle) : -2); if (k > 0.002) anyVol = true;
    }
    p.vol = anyVol;
    p.rays = 0;
    if (RT.on.vol && !d.indoor && L.rays > 0 && d.sp > 0) {
      camera.getWorldDirection(_f); const facing = _f.dot(lights.dir);
      if (facing > 0.2) { _v.copy(camera.position).addScaledVector(lights.dir, 1000).project(camera); post.rays.uniforms.uSun.value.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5); p.rays = L.rays * clamp((facing - 0.2) * 2, 0, 1); C.uRayCol.value.fromArray(d.sunE).multiplyScalar(0.12); }
    }

    // depth of field
    const userDof = S.dof === false ? 0 : +(S.dof ?? 1);
    const playing = f.g?.cam?.mode === 'chase';
    let want = (f.blur || 0) > 0 ? f.blur : playing && R.q.detail >= 2 ? RT.gameplayDof : 0;
    want *= (L.dof ?? 1) * userDof * (RT.on.dof ? 1 : 0);
    dofK = snap ? want : damp(dofK, want, RT.dofFadePerSec, dt);
    const fovK = clamp(40 / camera.fov, 0.6, 1.6);
    post.lens.uFocus.value = focus; post.lens.uDof.value = dofK > 0.01 ? dofK * 2.4 * fovK : 0;
    post.lens.uDead.value = playing && !(f.blur > 0) ? 0.6 : RT.dofDeadZone;
    post.lens.uAll.value = clamp((fx.blur || 0) + (fx.daze || 0) * 0.12, 0, 1);
    p.dofPx = RT.dofMaxPx * 2.2 * (post.lens.uAll.value > 0.3 ? 1.5 : 1);

    // grade
    u.uExp.value = exposure;
    const adaptK = RT.on.autoExposure ? L.autoExposure : 0;
    p.adapt = [L.key, adaptK, snap ? 1 : 1 - Math.exp(-RT.exposureAdaptPerSec * dt), L.adapt?.[0] ?? 1.5];
    p.adapt2 = [L.adapt?.[1] ?? 1.5, L.mono > 0.5 ? 0 : L.balance || 0, RT.balanceDead, 0];
    p.sub[3] = 0;
    if (L.cal && f.subject?.actor && f.subject.size > 0.06) {
      _v.fromArray(f.subject.eye); _v.y -= 0.15; _v.project(camera);
      if (_v.z < 1) p.sub = [_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, clamp(f.subject.size * 1.1, 0.1, 0.45), RT.meterSubject * clamp((f.subject.size - 0.06) * 8, 0, 1)];
    }
    u.uTone.value.set(Math.max(0, (L.toe || 0) + fit.toe), L.shoulder || 0, (L.slope || 1) * fit.slope, clamp((L.key || 0.16) * exposure, 0.03, 0.4));
    p.bloomAt = post.hdr ? L.bloomAt / exposure : 0.8;
    u.uBloom.value = RT.on.bloom ? L.bloom * trim.bloom * (5 / Math.max(3, post.mips.length)) : 0;
    u.uSat.value = L.sat * trim.sat * fit.sat; u.uCon.value = L.contrast * trim.contrast; u.uVig.value = L.vignette * trim.vignette + (fx.vignette || 0) * 0.9; u.uBlack.value = clamp(trim.black + (L.black || 0), -0.3, 0.3);
    u.uGrain.value = RT.on.grain ? L.grain * trim.grain : 0; u.uFringe.value = L.fringe; u.uSharp.value = R.q.fxaa ? L.sharpen * 1.5 : L.sharpen * 0.5;
    u.uTime.value = time % 1000; u.uSeed.value = motion > 0 ? Math.floor(time * 24) % 64 : 0;
    u.uTint.value.fromArray(arr(L.tint)); if (L.wb) { u.uTint.value.x *= L.wb[0]; u.uTint.value.y *= L.wb[1]; u.uTint.value.z *= L.wb[2]; } u.uTint.value.x *= fit.wb[0]; u.uTint.value.y *= fit.wb[1]; u.uTint.value.z *= fit.wb[2]; u.uTint.value.x *= trim.tint[0]; u.uTint.value.y *= trim.tint[1]; u.uTint.value.z *= trim.tint[2]; u.uLift.value.fromArray(L.lift); u.uGamma.value.fromArray(L.gamma); u.uGain.value.fromArray(L.gain); u.uShad.value.fromArray(L.shadows); u.uHigh.value.fromArray(L.highlights);
    u.uFx.value.set(clamp(Math.max(fx.daze || 0, L.daze), 0, 1.5), clamp(Math.max(fx.mono || 0, L.mono), 0, 1), fl, clamp(fx.hurt || 0, 0, 1));
    u.uFx2.value.set((fx.glare || 0) + L.glare, clamp(Math.max(fx.cctv || 0, L.cctv), 0, 1), (fx.warm || 0) + L.warm + trim.warm, L.halation);
    let nh = 0;
    if (motion > 0) for (const e of hazes) {
      if (nh >= 4) break; _v.copy(e.pos).project(camera); if (_v.z > 1 || Math.abs(_v.x) > 1.5 || Math.abs(_v.y) > 1.5) continue;
      const dist = camera.position.distanceTo(e.pos), r = e.radius / dist / Math.tan(camera.fov * Math.PI / 360) * 0.5;
      u.uHaze.value[nh++].set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, Math.max(0.01, r), e.k * motion);
    }
    u.uFx3.value.set(motion, L.flashbulb, bright, nh);
    post.finish(camera);
  }

  // Dynamic resolution, and a step down in tier if that is not enough.
  function govern(dt) {
    if (capture || !RT.on.dynamicRes || R.settings.dynamicRes === false) return;
    const now = performance.now(), ms = perf.last ? now - perf.last : 16; perf.last = now;
    if (ms > 250 || ms <= 0) return;
    perf.acc += ms; perf.n++; perf.t += ms / 1000;
    if (perf.t < RT.resSettleSec) return;
    const avg = perf.acc / perf.n, span = perf.t; perf.acc = perf.n = perf.t = 0;
    const budget = R.q.detail <= 1 ? 1000 / 30 : 1000 / 60;
    if (avg > budget * 1.3) {
      perf.good = 0;
      if (res > RT.resMin + 0.01) { res = Math.max(RT.resMin, res - RT.resStepDown); sizePost(); }
      else if ((perf.bad += span) > RT.tierDropAfterSec && auto && R.q.detail > 1) { perf.bad = 0; R.onSlow?.(TIERS[TIERS.indexOf(R.tier) - 1]); try { localStorage.setItem('hangover.slow', TIERS[TIERS.indexOf(R.tier) - 1]); } catch {} }
    } else if (avg < budget * 1.08) {
      perf.bad = 0;
      if ((perf.good += span) > RT.resRaiseAfterSec && res < 1) { perf.good = 0; res = Math.min(1, res + RT.resStepUp); sizePost(); }
    }
  }

  R.setTier(tier);
  await mats.loadShared();
  apply(look, true);
  return R;
}

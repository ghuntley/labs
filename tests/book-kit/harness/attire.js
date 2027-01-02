// Review scene for attire.  ?scene=./attire.js&body=base_m&wear=casual_jacket&light=studio
// Shots are named <view>[.<pose>[.<light>]], e.g. front, back.walk, close.idle.outdoor, q3.walk.
import { install } from '../runtime/attire/index.js';
import { Figure } from '../runtime/core/figure.js';
import { BONES, BONE } from '../runtime/core/rig.js';
import { POSES } from './attire-poses.js';

export default async (engine, P, { THREE }) => {
  const dev = '/lib/attire-dev/';
  const A = engine.assets;
  const has = u => fetch(u, { method: 'HEAD' }).then(r => r.ok, () => false);
  const attire = await install(engine, { base: P.get('src') || ((await has('/lib/attire/index.bin')) ? '/lib/attire/' : 'attire/') });
  const scene = engine.scene, cam = engine.camera, R = engine.renderer;

  // ------------------------------------------------------------ stand-in body
  async function devBody(name) {
    const pk = await A.pack(dev + name + '.bin'), a = pk.arrays, M = pk.meta;
    const fig = new Figure({ id: M.id, joints: a.rig, height: M.height, meta: { sex: M.sex > 0.5 ? 'm' : 'f', sexK: M.sex, age: M.age, ...(M.meta || {}) } });
    fig.measures = fig.meta.measures || {}; fig.landmarks = fig.meta.landmarks || {};
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(a.nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(a.joints, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(a.weights, 4, true)); g.setIndex(new THREE.BufferAttribute(a.idx, 1));
    g.morphAttributes.position = [new THREE.BufferAttribute(a.open, 3)]; g.morphTargetsRelative = true;
    const map = await A.texture(dev + M.map, { repeat: false });
    const skin = engine.impl?.lit ? engine.material('standard', { map, roughness: 0.55, character: true, sss: 0.15, wrap: 0.3 }) : new THREE.MeshPhysicalMaterial({ map, roughness: 0.52, sheen: 0.3, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.5, 0.3, 0.25), specularIntensity: 0.6 });
    const mesh = new THREE.SkinnedMesh(g, skin); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    fig.root.add(mesh); fig.root.updateMatrixWorld(true);
    const skel = new THREE.Skeleton(fig.bones); mesh.bind(skel); fig.skeleton = skel; fig.skin = mesh;
    const head = new THREE.Group(); head.position.set(-a.rig[15], -a.rig[16], -a.rig[17]); fig.bone('head').add(head);
    for (const e of M.extras) {
      const q = new THREE.BufferGeometry(), k = e.name;
      q.setAttribute('position', new THREE.BufferAttribute(a[k + '_pos'], 3)); q.setAttribute('normal', new THREE.BufferAttribute(a[k + '_nrm'], 3));
      q.setAttribute('uv', new THREE.BufferAttribute(a[k + '_uv'], 2)); q.setIndex(new THREE.BufferAttribute(a[k + '_idx'], 1));
      const t = await A.texture(dev + e.map, { repeat: false });
      const m = k === 'eyes' ? new THREE.MeshStandardMaterial({ map: t, roughness: 0.15, alphaTest: 0.5 }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      head.add(new THREE.Mesh(q, m));
    }
    fig.body = { pos: a.bpos, index: a.bidx, skinIndex: a.bj, skinWeight: a.bw, count: a.bpos.length / 3 };
    fig.hideMask = mask => {
      const out = []; for (let i = 0; i < a.idx.length; i += 3) if (!(mask[a.src[a.idx[i]]] && mask[a.src[a.idx[i + 1]]] && mask[a.src[a.idx[i + 2]]])) out.push(a.idx[i], a.idx[i + 1], a.idx[i + 2]);
      g.setIndex(out);
    };
    fig.hideSkin = c => fig.hideMask(c?.mask || []);
    return fig;
  }
  let cast = null;
  async function castBody(name) {
    if (!cast) cast = await (await import('../runtime/cast/index.js')).install(engine, { manifest: P.get('cast') || ((await has('/lib/cast/cast/cast.bin')) ? '/lib/cast/cast/cast.bin' : 'cast/cast.bin'), auto: false, strict: true });
    await cast.load([name]);
    if (!cast.has?.(name) && name === 'base_m') name = 'adult';
    return cast.create(name, { lod: 0, manual: true });
  }

  // ------------------------------------------------------------ stage
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ color: new THREE.Color(0.16, 0.16, 0.165), roughness: 0.85 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const own = !engine.impl?.setEnvironment || !!engine.embedded;
  const lights = new THREE.Group(); scene.add(lights);
  for (const c of scene.children) if (c.isLight && own) c.visible = false;
  const envs = {};
  async function envTex(n) {
    if (envs[n]) return envs[n];
    const pk = await A.pack(dev + n + '.bin'), { w, h } = pk.meta, src = pk.arrays.rgb, d = new Uint16Array(w * h * 4), one = THREE.DataUtils.toHalfFloat(1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 3, o = (y * w + x) * 4; d[o] = src[i]; d[o + 1] = src[i + 1]; d[o + 2] = src[i + 2]; d[o + 3] = one; }
    const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping;
    t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.LinearSRGBColorSpace; t.needsUpdate = true;
    return envs[n] = t;
  }
  const LIGHTS = {
    studio: { env: 'studio_small_09', k: 0.55, bg: [0.2, 0.205, 0.215], key: [[-2.2, 3.2, 2.6], 2.6, [1, 0.96, 0.9]], rim: [[2.5, 2.6, -2.5], 2.2, [0.9, 0.95, 1]], fill: [[3, 1.2, 2], 0.35, [0.9, 0.95, 1]], exp: 1 },
    outdoor: { env: 'kloofendal_48d_partly_cloudy_puresky', k: 0.8, bg: null, key: [[-3, 4, 2.5], 3.2, [1, 0.95, 0.88]], exp: 0.9 },
    dramatic: { env: 'studio_small_09', k: 0.18, bg: [0.03, 0.03, 0.035], key: [[-3, 2.4, 1.0], 3.4, [1, 0.9, 0.8]], rim: [[2.5, 2.5, -2.5], 3.5, [0.7, 0.8, 1]], exp: 1.1 },
  };
  const panos = {};
  async function pano(n) {
    if (panos[n]) return panos[n];
    const pk = await A.pack(dev + n + '.bin').catch(() => null); if (!pk) return null;
    const src = pk.arrays.rgb, rgb = new Float32Array(src.length); for (let i = 0; i < src.length; i++) rgb[i] = THREE.DataUtils.fromHalfFloat(src[i]);
    return panos[n] = { width: pk.meta.w, height: pk.meta.h, rgb };
  }
  const sun = (dir, intensity, temp = 5600, softness = 2) => ({ dir, intensity, temp, softness, range: 10 });
  const KITENV = {
    studio: async () => { const d = await pano('studio_small_09'); return { preset: 'studio', ...(d ? { hdri: { data: d, intensity: 0.7, background: false, extractSun: false } } : {}), background: [0.16, 0.165, 0.175],
      sun: sun([-0.55, 0.65, 0.6], 3.0), sun2: { dir: [0.7, 0.5, -0.7], intensity: 1.6, color: [0.85, 0.92, 1] }, gi: false }; },
    outdoor: async () => { const d = await pano('kloofendal_48d_partly_cloudy_puresky'); return d ? { preset: 'day', hdri: { data: d }, sun: sun([-0.5, 0.7, 0.5], 4, 5800, 1), fog: false, gi: false, look: 'reference' } : { preset: 'day', gi: false, fog: false, look: 'reference' }; },
    dramatic: async () => ({ preset: 'studio', sky: { type: 'studio', intensity: 0.25 }, background: [0.02, 0.02, 0.025], sun: sun([-0.85, 0.5, 0.3], 4, 4200, 1), sun2: { dir: [0.8, 0.5, -0.6], intensity: 3, color: [0.6, 0.75, 1] }, gi: false }),
    golden: async () => ({ preset: 'golden', gi: false, volumetric: false }),
    overcast: async () => ({ preset: 'overcast', gi: false, fog: false }),
  };
  let curLight = null;
  async function setLight(n) {
    if (n === curLight) return; curLight = n; const L = LIGHTS[n] || LIGHTS.studio;
    if (!own) { engine.setEnvironment({ wind: [0, 0, 0], ...(await (KITENV[n] || KITENV.studio)()) }); await engine.prepare?.(); return; }
    lights.clear();
    const t = await envTex(L.env); scene.environment = t; scene.environmentIntensity = L.k;
    scene.background = L.bg ? new THREE.Color(...L.bg) : t; scene.backgroundIntensity = L.k;
    for (const [k, s] of [['key', 1], ['rim', 0], ['fill', 0]]) {
      if (!L[k]) continue; const [p, i, c] = L[k];
      const d = new THREE.DirectionalLight(new THREE.Color(...c), i); d.position.set(...p); d.target.position.set(0, 1, 0); d.position.y += 0.5;
      if (s && engine.q.shadow) { d.castShadow = true; d.shadow.mapSize.set(2048, 2048); Object.assign(d.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 12 }); d.shadow.bias = -0.0004; d.shadow.normalBias = 0.012; d.shadow.radius = 3; }
      lights.add(d, d.target);
    }
    engine.env.exposure = L.exp;
  }

  // ------------------------------------------------------------ subject
  let fig = null, look = null, cur = '';
  async function subject(spec) {
    const key = JSON.stringify(spec); if (key === cur) return; cur = key;
    if (fig) { look?.dispose(); fig.dispose(); fig.root.removeFromParent(); }
    const who = spec.body || 'base_m';
    fig = /^(m|f|m2|f2|old)$/.test(who) ? await devBody(who) : await castBody(who); scene.add(fig.root);
    const recipe = Array.isArray(spec.recipe) ? { items: spec.recipe } : typeof spec.recipe === 'string' ? { outfit: spec.recipe } : { ...(spec.recipe || {}) };
    if (spec.wear) recipe.outfit = spec.wear;
    if (spec.hair) recipe.hair = { style: spec.hair, color: spec.hc || undefined, grey: +(spec.grey || 0), tip: spec.tip, streak: spec.streak };
    if (spec.beard) recipe.beard = { style: spec.beard };
    for (const s of ['dirt', 'wet', 'snow', 'damage', 'fray']) if (spec[s] != null) recipe[s] = +spec[s];
    if (spec.worn != null) recipe.wear = +spec.worn;
    if (spec.pattern) recipe.pattern = spec.pattern;
    if (spec.color) recipe.colors = { main: '#' + spec.color };
    if (fig.cast && (fig.meta.fitted || fig.meta.attire) && !spec.wear && !spec.hair && !spec.recipe) { await fig.ready; look = fig.attire; }
    else look = await attire.dress(fig, recipe, { lod: spec.lod != null ? +spec.lod : 0 });
    if (fig.hideMask) { const masks = await Promise.all(look.parts.filter(p => p.kind === 'wear').map(p => fetch(dev + 'hide_' + p.asset.meta.id + '.bin').then(r => r.ok ? r.arrayBuffer() : null)));
    const mask = new Uint8Array(fig.body.pos.length / 3); for (const m of masks) if (m) new Uint8Array(m).forEach((v, i) => { mask[i] |= v; });
    if (masks.some(Boolean)) fig.hideMask(mask); }
    for (const [k, v] of Object.entries(spec.set || {})) look.set(k, v);
    for (const [k, v] of Object.entries(spec.fig || {})) fig.set?.(k, v);
    if (spec.dye) for (const [k, v] of Object.entries(spec.dye)) look.dye(k, v);
    if (spec.hide) for (const k of [].concat(spec.hide)) look.show(k, false);
    window.LOOK = look; window.FIG = fig; window.ATTIRE = attire;
  }

  const VIEWS = { // yaw, target height (share of body height), frame height in metres, pitch
    front: [0, 0.5, 2.05], back: [Math.PI, 0.5, 2.05], side: [Math.PI / 2, 0.5, 2.05], q3: [0.6, 0.5, 2.05], b3: [2.5, 0.5, 2.05],
    close: [0.45, 0.76, 0.75], torso: [0.3, 0.68, 0.95], legs: [0.4, 0.27, 1.05], feet: [0.7, 0.08, 0.5],
    head: [0.5, 0.925, 0.36], headf: [0, 0.925, 0.36], heads: [1.57, 0.925, 0.36], headb: [2.6, 0.92, 0.4], bust: [0.5, 0.86, 0.62], bustb: [2.6, 0.84, 0.7],
    detail: [0.3, 0.7, 0.35],
  };
  function view(n) {
    const [yaw, ty, fh, pitch = 0.05] = VIEWS[n] || VIEWS.front, h = fig.height, k = h / 1.8;
    cam.fov = 28; cam.near = 0.05; cam.far = 100; cam.updateProjectionMatrix();
    const d = (fh * (n.startsWith('head') ? 1 : k)) / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const t = new THREE.Vector3(0, ty * h, 0);
    if (/head|bust/.test(n)) { fig.worldOf('head', t); t.y += (ty - 0.925) * h + 0.07; t.z += 0.03; }
    else t.add(new THREE.Vector3(fig.root.position.x, 0, fig.root.position.z));
    cam.position.set(t.x + Math.sin(yaw) * Math.cos(pitch) * d, t.y + Math.sin(pitch) * d, t.z + Math.cos(yaw) * Math.cos(pitch) * d); cam.lookAt(t);
  }

  const spec0 = Object.fromEntries(P.entries());
  if (spec0.recipe) spec0.recipe = JSON.parse(spec0.recipe);
  let pose = 'idle', time = 0;
  function setPose(n, t) { (POSES[n] || POSES.idle)(fig, t, THREE, BONE); }
  async function shot(name) {
    let [v, p = spec0.pose || 'idle', l = spec0.light || 'studio'] = name.split('.');
    await setLight(l); await subject(spec0);
    pose = p; time = 0; fig.root.position.set(0, 0, 0); fig.root.rotation.set(0, 0, 0);
    look.setWind(spec0.wind ? spec0.wind.split(',').map(Number) : [0, 0, 0]);
    look.setGravity(spec0.g != null ? +spec0.g : null);
    setPose(pose, 0); fig.update(0); look.reset();
    const n = POSES[pose]?.settle ?? 60;
    for (let i = 0; i < n; i++) { time += 1 / 60; setPose(pose, time); fig.update(1 / 60); }
    view(v);
    if (!own) { engine.cut?.(); engine.invalidate?.(); }
  }
  await shot(spec0.view || 'q3');
  return {
    shot, subject, view, setLight,
    async show(spec, name) { Object.keys(spec0).forEach(k => delete spec0[k]); Object.assign(spec0, spec); await shot(name); },
    update(dt) { if (!P.has('fixed') && fig) { time += dt; setPose(pose, time); fig.update(dt); } },
    stats: () => ({ ...attire.stats(), info: engine.stats && !own ? engine.stats() : { ...R.info.render } }),
  };
}

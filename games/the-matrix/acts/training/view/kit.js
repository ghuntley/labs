// Shared runtime for the training set views.
// Everything a view creates lives under `root`, and all transient state is read each frame from
// props and the beat-scoped channel object (see ../lib.js `ch`), so views can be cached and resumed.
import * as THREE from '../../../vendor/three.module.min.js';
import { RoomEnvironment } from '../../../vendor/addons/environments/RoomEnvironment.js';
import * as TX from './tex.js';
import { peek, TUNE } from '../lib.js';
import { decalMat } from './decals.js';
import { useRenderer } from './pbr.js';
import { shotRig } from './rig.js';
import { loadScreens, loadPlaque } from './screens.js';
import { loadScans, scanMat, scanId, holdScans, propMat, propId } from './scans.js';

let fallback = null;
// True while gfx/ is still the engine skeleton's stand-in renderer.
export function isFallback(R) {
  if (fallback === null) fallback = !R.stashSet && String(R.loadModel).includes('root.userData.gltf = g');
  return fallback;
}
export const fxFallback = V => !V.fx?.rubber;

let envTex = null;
function roomEnv(R) { if (!envTex) { const p = new THREE.PMREMGenerator(R.renderer); envTex = p.fromScene(new RoomEnvironment(), 0.04).texture; p.dispose(); } return envTex; }

export function screenMat(k = 1.3, tint) {
  const m = new THREE.MeshBasicMaterial({ map: TX.screenAtlas(tint), color: new THREE.Color(k, k, k) });
  m.userData.base = k; return m;
}

// Concatenate indexed geometries that share an attribute layout, keeping their raw storage.
function concat(list) {
  const out = new THREE.BufferGeometry(), g0 = list[0];
  let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  for (const key of Object.keys(g0.attributes)) {
    const a0 = g0.attributes[key], n = a0.itemSize, arr = new a0.array.constructor(nv * n); let o = 0;
    for (const g of list) {
      const a = g.attributes[key];
      if (a.isInterleavedBufferAttribute) { const s = a.data.stride, src = a.data.array; for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) arr[o++] = src[i * s + a.offset + c]; }
      else { arr.set(a.array.subarray(0, a.count * n), o); o += a.count * n; }
    }
    out.setAttribute(key, new THREE.BufferAttribute(arr, n, a0.normalized));
  }
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let o = 0, b = 0;
  for (const g of list) { const s = g.index.array; for (let i = 0; i < g.index.count; i++) idx[o++] = s[i] + b; b += g.attributes.position.count; }
  out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}
const layout = g => Object.entries(g.attributes).map(([k, a]) => `${k}${a.itemSize}${a.array.constructor.name}${a.normalized}`).sort().join();
// Fold the detail groups this tier keeps into the static mesh of the same material, so extra
// dressing costs no extra draw calls.
function foldDetail(model, keep) {
  const meshes = n => (!n ? [] : n.isMesh ? [n] : n.children.filter(c => c.isMesh));
  const host = new Map(); for (const c of meshes(model.getObjectByName('static'))) host.set(c.material, [c]);
  const groups = model.children.filter(c => /^(fine|clutter)\d/.test(c.name));
  for (const g of groups) for (const c of meshes(g)) {
    const L = host.get(c.material);
    if (!L) host.set(c.material, [c]); else if (c.geometry.index && L[0].geometry.index && layout(L[0].geometry) === layout(c.geometry)) L.push(c);
  }
  for (const [h, ...rest] of host.values()) if (rest.length) { h.geometry = keep(concat([h, ...rest].map(c => c.geometry))); for (const c of rest) c.removeFromParent(); }
  for (const g of groups) if (g.parent && !g.isMesh && !g.children.length) g.removeFromParent();
}

export async function stage(ctx, name, o = {}) {
  const { V, R, root, def, variant, q } = ctx;
  const fb = isFallback(R), letGo = TX.retain(); useRenderer(R, q);
  const S = { V, R, root, def, variant, q, fb, g: ctx.g, t: 0, lights: [], emis: {}, mats: {}, nodes: {}, ups: [], resets: [], props: {}, own: [], dim: def.env?.dim ?? 1, power: 1 };
  S.ext = {};
  S.tier = Math.min(4, q.detail ?? 2);
  S.ch = () => { const c = peek(S.g); return S.hasExt ? Object.assign(S.mix ||= {}, S.ext, c) : c; };
  S.add = (obj, parent = root) => { parent.add(obj); return obj; };
  S.keep = x => { S.own.push(x); return x; };
  S.on = f => { S.ups.push(f); return f; };
  S.onReset = f => { S.resets.push(f); };

  // Scanned surfaces for geometry built here: await S.scans(list of literal ids), then S.scan(id, {...}).
  S.scanMaps = {};
  S.scans = async ids => { if (!S.scanHold) S.scanHold = S.keep(holdScans()); return Object.assign(S.scanMaps, await loadScans(V.assets, ids, q)); };
  S.scan = (id, x) => S.keep(scanMat(id, S.scanMaps[id], x, q));
  // A picture painted for this set (tests/the-matrix/training/art.py).
  S.art = async id => { try { const t = await V.assets.texture(`assets/training/art_${id}.webp`, { srgb: true, flipY: false, aniso: 4 }); S.keep({ dispose: () => t.dispose() }); return t; } catch (e) { console.warn('art', id, e); return null; } };
  // Library materials belong to the renderer.
  const own = m => (m.userData?.mx ? m : S.keep(m));
  S.load = async (n, parent = root) => {
    const path = `assets/training/${n}.glb`;
    const src = await V.assets.gltf(path);
    let model;
    if (fb) {
      model = src.scene.clone(true);
      model.traverse(c => { if (!c.isMesh) return; const m = c.material; if (m.name.startsWith('lib_')) c.material = TX.fallbackMaterial(m.name.slice(4).split('__')[0], m.userData); c.castShadow = !c.userData.noshadow && !c.parent?.userData.noshadow; c.receiveShadow = true; });
    } else model = await R.loadModel(path);
    // Detail groups above this tier are dropped outright.
    const drop = [], atlases = new Set(), scans = new Set(), want = new Set(), props = new Set();
    model.traverse(c => {
      // `tr_below` marks stand-ins that only lower tiers draw.
      if (c.userData.mx_detail > S.tier || c.userData.tr_below <= S.tier) drop.push(c);
      else if (c.isMesh && c.material.name?.startsWith('rt_decal_')) atlases.add(c.material.name.slice(9).split('.')[0]);
      else if (c.isMesh && scanId(c.material.name)) scans.add(scanId(c.material.name));
      else if (c.isMesh && propId(c.material.name)) props.add(propId(c.material.name));
      else if (c.isMesh && c.material.name?.startsWith('rt_')) want.add(c.material.name.slice(3).split('.')[0]);
    });
    for (const c of drop) c.removeFromParent();
    const maps = scans.size ? await S.scans([...scans]) : {};
    if (props.size && !S.scanHold) S.scanHold = S.keep(holdScans());
    await Promise.all([...props].map(async id => { S.mats['sp_' + id] ||= S.keep(await propMat(V.assets, id, q, o.props)); }));
    for (const [key, make] of [['screen', loadScreens], ['plaque', loadPlaque]]) if (want.has(key) && !S.mats[key] && !o.rt?.[key]) { const m = await make(S); if (m) S.mats[key] = S.keep(m); }
    for (const a of atlases) if (!S.mats['decal_' + a]) {
      try { S.mats['decal_' + a] = S.keep(await decalMat(S, a)); } catch (e) { console.warn('decals', e); S.mats['decal_' + a] = S.keep(new THREE.MeshBasicMaterial({ visible: false })); }
    }
    model.traverse(c => {
      if (c.name) S.nodes[c.name] ||= c;
      if (!c.isMesh) return;
      const nm = c.material.name || '';
      if (propId(nm)) c.material = S.mats['sp_' + propId(nm)];
      else if (scanId(nm)) {
        const key = nm.split('.')[0], u = c.material.userData || {};
        c.material = S.mats[key] ||= S.keep(scanMat(scanId(nm), maps[scanId(nm)], { ...u, vcol: !!c.geometry.attributes.color, name: key.slice(3), ...(o.scan?.[key.slice(3)] || o.scan?.[scanId(nm)] || {}) }, q));
        c.userData.surface ||= c.material.userData.surface;
      } else if (nm.startsWith('rt_')) {
        const key = nm.slice(3).split('.')[0];
        if (key.startsWith('decal_')) { c.material = S.mats[key]; c.castShadow = false; c.receiveShadow = true; c.renderOrder = 1; c.userData.noGI = true; c.userData.pom = false; return; }
        S.mats[key] ||= own(o.rt?.[key]?.(S) || (key === 'screen' ? screenMat() : key === 'plaque' ? new THREE.MeshStandardMaterial({ map: TX.plaqueTex(), roughness: .4, metalness: .6 }) : new THREE.MeshStandardMaterial({ color: 0x444444 })));
        c.material = S.mats[key]; c.castShadow = !!o.casters?.includes(key) && !c.userData.noshadow && !c.parent?.userData.noshadow;
      } else if (nm.startsWith('em_')) {
        const key = nm.slice(3).split('.')[0];
        if (!S.emis[key]) { const e = c.material, col = e.emissive.clone(), k = e.emissiveIntensity || 1; S.emis[key] = S.keep(new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(k) })); S.emis[key].userData = { col, k }; }
        c.material = S.emis[key]; c.castShadow = false;
      } else if (nm.startsWith('ds_')) c.material.side = THREE.DoubleSide;
      else if (c.material.userData?.finish && typeof c.material.userData.finish === 'string') c.material.userData.finish = JSON.parse(c.material.userData.finish);
    });
    foldDetail(model, S.keep);
    if (parent) parent.add(model);
    return model;
  };
  S.node = n => S.nodes[n] || S.nodes[THREE.PropertyBinding.sanitizeNodeName(n)];
  S.glow = (key, f) => { const m = S.emis[key]; if (m) m.color.copy(m.userData.col).multiplyScalar(m.userData.k * f); };
  S.tintGlow = (key, col) => { const m = S.emis[key]; if (m) { m.userData.col.set(col); S.glow(key, 1); } };

  // A look override held while `on` is true, and dropped with the beat.
  S.relight = (over, on) => {
    if (fb) return; let was = false;
    const set = v => { if (v === was) return; was = v; R.setLook(S.g?.lookId || def.look, v ? over : S.g?.lookOver || {}, 0); };
    S.on((dt, rdt, g, c) => set(!!on(c, g))); S.onReset(() => set(false));
  };

  // Bind a prototype node to every prop of a kind.
  S.bind = (kind, proto, fn) => {
    const p = S.node(proto); if (!p) return;
    p.removeFromParent();
    for (const [id, d] of Object.entries(def.props || {})) if (d && d.kind === kind) { const c = p.clone(true); c.name = 'p_' + id; c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); root.add(c); S.props[id] = c; fn?.(c, id, d); }
    return p;
  };
  // Move a fixed node into a pivot at the prop's position.
  S.pivot = (id, nodeName = 'prop_' + id) => {
    const n = S.node(nodeName), d = def.props?.[id]; if (!n || !d) return null;
    const g = new THREE.Group(); g.position.fromArray(d.pos); g.rotation.y = d.yaw || 0; root.add(g); g.updateMatrixWorld(true); g.attach(n); S.props[id] = g; return g;
  };

  // ---------------------------------------------------------- lighting
  // With gfx, `env.dim` already scales every light, so ours are divided back out and `setPower` stays absolute.
  const undim = fb ? 1 : 1 / Math.max(0.05, S.dim);
  S.light = (pos, color = 0xffffff, intensity = 10, range = 12, x = {}) => {
    if (fb && S.lights.length >= Math.max(2, q.lights || 4) && !x.force) return null;
    let l;
    if (fb) {
      l = x.target ? new THREE.SpotLight(color, intensity, range, x.angle ?? 0.7, x.penumbra ?? 0.6, 1.6) : new THREE.PointLight(color, intensity, range, 1.6);
      l.position.fromArray(pos); root.add(l);
      if (x.target) { l.target.position.fromArray(x.target); root.add(l.target); }
      if (x.shadow && q.shadows) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.002; l.shadow.normalBias = 0.03; }
    } else {
      const { fixed, force, flicker, ...more } = x;
      l = R.addLight({ type: x.target ? 'spot' : 'point', pos, color, range, angle: x.angle ?? 0.7, penumbra: 0.6, shadow: false, ...more, intensity: intensity * (x.noDim ? 1 : undim), parent: root });
      if (l?.isObject3D && !l.parent) root.add(l);
    }
    if (!l) return null;
    const e = { l, base: l.intensity ?? intensity, k: 1, ...x, set(k) { e.k = k; if ('intensity' in l) l.intensity = e.base * k; else l.set?.({ intensity: e.base * k }); },
      move(px, py, pz) { const p = l.position || l.light?.position; if (p?.set) p.set(px, py, pz); else l.set?.({ pos: [px, py, pz] }); } };
    S.lights.push(e); return e;
  };
  // Ambient rig used only with the stand-in renderer; gfx lights sets from `env`.
  S.ambient = ({ sky = 0x8899aa, ground = 0x222222, hemi = 0.8, env = 0.4, sun = null, bg = null, fog = null } = {}) => {
    if (!fb) return;
    const apply = () => {
      for (const c of R.scene.children) if (c.isLight) { c.userData.tv ??= c.intensity; c.intensity = 0; c.userData.tvv ??= c.visible; c.visible = false; }
      R.scene.environment = roomEnv(R); R.scene.environmentIntensity = env * S.power;
      if (bg !== null) R.scene.background = new THREE.Color(bg);
      R.scene.fog = fog ? new THREE.FogExp2(fog[0], fog[1]) : null;
    };
    const h = new THREE.HemisphereLight(sky, ground, hemi); root.add(h); S.hemi = h; S.hemiBase = hemi;
    if (sun) {
      const d = new THREE.DirectionalLight(sun.color ?? 0xffffff, sun.i ?? 2), c = new THREE.Vector3(...(sun.at || [0, 0, 0])), r = sun.r ?? 14;
      d.position.copy(c).addScaledVector(new THREE.Vector3(...sun.dir).normalize(), r * 2); d.target.position.copy(c);
      Object.assign(d.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.5, far: r * 5 });
      if (q.shadows && sun.shadow !== false) { d.castShadow = true; d.shadow.mapSize.set(2048, 2048); d.shadow.bias = -0.0005; d.shadow.normalBias = 0.04; }
      root.add(d, d.target); S.sun = d;
    }
    apply(); S.reapply = apply;
    S.on(() => { if (R.scene.environment !== envTex || R.scene.children.some(c => c.isLight && c.visible)) apply(); });
    S.cleanup = () => { for (const c of R.scene.children) if (c.isLight && c.userData.tv !== undefined) { c.intensity = c.userData.tv; c.visible = c.userData.tvv; delete c.userData.tv; delete c.userData.tvv; } R.scene.environment = null; R.scene.fog = null; };
  };
  S.setPower = p => { S.power = p; for (const e of S.lights) if (!e.fixed) e.set(p); for (const b of S.beams) if (!b.fixed) b.set(p); for (const k in S.emis) if (!S.emis[k].userData.fixed) S.glow(k, 0.08 + 0.92 * p); if (S.hemi) { S.hemi.intensity = S.hemiBase * (0.2 + 0.8 * p); R.scene.environmentIntensity = (S.envBase ??= R.scene.environmentIntensity) * (0.15 + 0.85 * p); } };

  // ---------------------------------------------------------- dressing helpers
  S.sprite = (pos, color, size, opacity = 0.5, parent = root) => {
    if (!fb) opacity *= 0.5;
    const m = S.keep(new THREE.SpriteMaterial({ map: TX.glowTex(), color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    const s = new THREE.Sprite(m); s.position.fromArray(pos); s.scale.setScalar(size); s.userData.o = opacity; parent.add(s); return s;
  };
  S.blob = (pos, sx, sz = sx, opacity = 0.6, parent = root, yaw = 0) => {
    if (!fb && q.detail) opacity = Math.round(opacity * 5) / 10;
    const m = new THREE.Mesh(TX.once('plane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), TX.once('blobm' + opacity, () => new THREE.MeshBasicMaterial({ map: TX.blobTex(), transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    m.position.set(pos[0], pos[1] + 0.02, pos[2]); m.scale.set(sx, 1, sz); m.rotation.y = yaw; m.renderOrder = 1; parent.add(m); return m;
  };
  // Soft additive shaft from a to b.
  S.shaft = (a, b, w0, w1, color, opacity = 0.12, n = 3) => {
    if (!fb && R.addVolume) {
      const k = opacity * 8, v = R.addVolume({ type: 'cone', pos: a, target: b, r0: w0 / 2, radius: w1 / 2, color, intensity: k, soft: 0.7 });
      return { userData: { o: opacity, mat: { set opacity(o) { v.intensity = o * 8; }, get opacity() { return v.intensity / 8; } } }, set visible(on) { v.enabled = on; }, get visible() { return v.enabled; } };
    }
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const g = new THREE.Group(); g.position.copy(A); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize());
    const geo = S.keep(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute([-w0 / 2, 0, 0, w0 / 2, 0, 0, w1 / 2, -L, 0, -w1 / 2, -L, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); geo.setIndex([0, 2, 1, 0, 3, 2]);
    const m = S.keep(new THREE.MeshBasicMaterial({ map: TX.beamTex(), color, opacity, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    for (let i = 0; i < n; i++) { const p = new THREE.Mesh(geo, m); p.rotation.y = i * Math.PI / n; g.add(p); }
    g.userData.mat = m; g.userData.o = opacity; root.add(g); return g;
  };
  // A shaft of light where it enters through an opening or falls from a lamp. List the most
  // important first: lower tiers and handhelds keep only the first few. Returns {set(k)} or null.
  S.beams = [];
  // `intensity` is the brightness seen across the beam, whatever its thickness; `raw` passes it on unscaled.
  S.beam = (pos, target, { intensity = 0.5, fixed = false, raw = false, ...d } = {}) => {
    if (fb || !R.addVolume || !q.vol || S.beams.length >= [0, 2, q.handheld ? 4 : 6, 10, 12][S.tier]) return null;
    const across = d.size ? Math.sqrt(d.size[0] * d.size[1]) * Math.sqrt(d.spread ?? 1.15) : ((d.r0 ?? 0.1) + (d.radius ?? 1)) * 0.8;
    const k0 = raw ? intensity : intensity * 3 / Math.max(0.5, across);
    const v = R.addVolume({ type: d.size ? 'shaft' : 'cone', pos, target, intensity: k0, soft: 0.7, falloff: 1.1, noise: 0.5, aniso: 0.25, ...d });
    if (!v) return null;
    const b = { v, fixed, set(k) { v.intensity = k0 * k; v.enabled = k > 0.01; } };
    S.beams.push(b); return b;
  };
  S.motes = (center, size, n = 200, color = 0xffffff, sz = 0.02, opacity = 0.5) => {
    if (!fxFallback(V) && def.emitters?.some(e => e.fx === 'dust_motes')) return null;
    n = Math.round(n * (q.particles ?? 1)); if (!n) return null;
    const r = TX.rng(n), a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = center[i % 3] + (r() - .5) * size[i % 3];
    const geo = S.keep(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const p = new THREE.Points(geo, S.keep(new THREE.PointsMaterial({ map: TX.glowTex(), color, size: sz * 2, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    root.add(p); S.on(() => { p.position.set(Math.sin(S.t * .1) * .3, Math.sin(S.t * .13) * .2, Math.cos(S.t * .08) * .3); }); return p;
  };
  S.haze = (list, color, opacity = 0.1) => {
    if (!q.detail || (!fb && def.env?.interior)) return [];
    return list.map(([x, y, z, s], i) => { const m = S.keep(new THREE.SpriteMaterial({ map: TX.puffTex(), color, opacity, transparent: true, depthWrite: false, rotation: i })); const sp = new THREE.Sprite(m); sp.position.set(x, y, z); sp.scale.setScalar(s); root.add(sp); S.on(() => { m.rotation = i + S.t * 0.02; }); return sp; });
  };
  if (name) S.model = await S.load(name);

  // The engine binds any prop to a node of the same name. Rename unbound nodes so that a temporary
  // prop added by another act can never take over part of the set.
  const guard = () => root.traverse(c => { if (c !== root && c.name && !c.name.startsWith('tr:') && !(c.name.startsWith('prop_') && def.props?.[c.name.slice(5)])) c.name = 'tr:' + c.name; });
  let gen = -1, last = {};
  const reset = () => { S.ext = {}; S.mix = {}; S.hasExt = false; last = {}; for (const f of S.resets) f(); };
  // A finished or failed beat keeps its look on screen until the next one starts.
  const held = g => g.state === 'done' || g.state === 'failed' || g.state === 'error';
  const sync = g => { S.g = g; if (g.gen !== gen && !held(g)) { gen = g.gen; reset(); } };
  // World position of a point on an actor's posed skeleton (offset in the bone's rest frame).
  const _b = new THREE.Vector3();
  S.bone = (a, name, x = 0, y = 0, z = 0, out = [0, 0, 0]) => {
    const fig = a && V.figure(a), b = fig?.bones?.[name]; if (!b) return null;
    const k = (fig.height || 1.8) / 1.8; b.updateWorldMatrix(true, false);
    _b.set(x * k, y * k, z * k); b.localToWorld(_b); out[0] = _b.x; out[1] = _b.y; out[2] = _b.z; return out;
  };
  // Keep conversation shots on the posed head rather than the simulation's estimate of it.
  const fix = new THREE.Vector3(), want = new THREE.Vector3(), lookV = new THREE.Vector3(); let fixFor = null;
  const follow = (rdt, g) => {
    const c = g.cam, s = c.mode === 'shot' && c.s?.subject;
    // Leave the camera alone when a capture lens has taken it away from this shot.
    const L = s && c.s.from.look, at = c.reframer?.out && c.pos === c.reframer.out.pos ? c.reframer.raw.look : c.look, home = L && Math.hypot(at[0] - L[0], at[1] - L[1], at[2] - L[2]) < 0.5;
    if (!home || !s.a.visible) { fixFor = null; return; }
    const e = S.bone(s.a, 'head', 0, 0.08, 0.08); if (!e) return;
    // `between` frames the gap from another actor's hand to this head.
    const h = s.between && S.bone(s.between[0], s.between[1]); if (h) for (let i = 0; i < 3; i++) e[i] = (e[i] + h[i]) / 2;
    want.set(e[0] - s.eye[0], e[1] - s.eye[1], e[2] - s.eye[2]).clampLength(0, 0.7).multiplyScalar(s.k);
    if (fixFor !== s) { fixFor = s; fix.copy(want); } else fix.lerp(want, 1 - Math.exp(-3 * rdt));
    const cam = R.camera; cam.position.addScaledVector(fix, 0.5);
    lookV.set(c.look[0] + fix.x, c.look[1] + fix.y, c.look[2] + fix.z);
    // Focus on the eyes themselves; long lenses have little depth to spare.
    if (c.focusOverride === undefined && s.k >= 1) c.focus = Math.hypot(e[0] - cam.position.x, e[1] - cam.position.y, e[2] - cam.position.z);
    cam.lookAt(lookV); cam.rotateZ(c.roll * (V.settings?.motion ?? 1) + c.shake[2] * (V.settings?.shake ?? 1)); cam.updateMatrixWorld();
  };
  // A follow camera squeezed into someone's head would show only hair or coat. The engine restores visibility next frame.
  const lens = g => {
    if (g.cam.mode !== 'follow') return;
    const p = R.camera.position;
    for (const a of g.actors.values()) {
      if (!a.visible || p.y < a.pos[1] || p.y > a.pos[1] + a.height + 0.2) continue;
      if (Math.hypot(p.x - a.pos[0], p.z - a.pos[2]) < TUNE.lensClearM) { const f = V.figure(a); if (f) f.root.visible = false; }
    }
  };
  // Practicals recorded by the builder as scene extras: [[kind, x, y, z, tx, ty, tz], ...].
  S.marks = (key = 'tr_lamps') => { const v = S.model?.userData.mx?.extras?.[key] ?? S.model?.userData[key]; try { return typeof v === 'string' ? JSON.parse(v) : v || []; } catch { return []; } };
  S.shotLight = x => shotRig(S, x);
  S.done = (x = {}) => { guard(); return {
    cache: true, noPlaceholders: true, props: S.props, S,
    update(dt, rdt, g) { S.t += dt; sync(g); const c = held(g) ? last : (last = S.ch()); for (const f of S.ups) f(dt, rdt, g, c); follow(rdt, g); lens(g); S.late?.(rdt, g, c); },
    resume(g) { S.g = g; gen = g.gen; S.reapply?.(); reset(); last = S.ch(); for (const f of S.ups) f(0, 0, g, last); },
    prop: p => S.makeProp?.(p) || (p.kind === 'none' ? new THREE.Group() : null),
    dispose() { S.cleanup?.(); for (const d of S.own) d.dispose?.(); S.own.length = 0; letGo(); },
    ...x,
    // Hook calls arrive before the frame's update, so drop the previous beat's state first.
    hooks: { set(a) { sync(V.g || S.g); if (a) { Object.assign(S.ext, a); S.hasExt = true; } else reset(); }, ...x.hooks },
  }; };
  return S;
}
export { THREE, TX };

// Instance a prototype node at many transforms: [{p:[x,y,z], yaw, s, rx, rz}]
export function instances(S, proto, list, o = {}) {
  const node = typeof proto === 'string' ? S.node(proto) : proto; if (!node) return new THREE.Group();
  node.removeFromParent(); node.position.set(0, 0, 0); node.updateMatrixWorld(true);
  const g = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const mats = list.map(t => { e.set(t.rx || 0, t.yaw || 0, t.rz || 0, 'YXZ'); q.setFromEuler(e); const k = t.s ?? 1; Array.isArray(k) ? s.fromArray(k) : s.setScalar(k); return new THREE.Matrix4().compose(p.fromArray(t.p), q, s); });
  node.traverse(c => {
    if (!c.isMesh) return;
    const im = new THREE.InstancedMesh(c.geometry, c.material, list.length);
    mats.forEach((m, i) => im.setMatrixAt(i, m4.multiplyMatrices(m, c.matrixWorld)));
    im.castShadow = !!o.shadow; im.receiveShadow = o.receive ?? true; im.computeBoundingSphere(); im.computeBoundingBox();
    if (o.nogi ?? (c.userData.noGI || !o.shadow)) im.userData.noGI = true;
    g.add(im); S.keep(im);
  });
  if (o.parent !== null) (o.parent || S.root).add(g);
  return g;
}

// Jagged lightning bolt that flashes when ch.bolt changes.
export function lightning(S, o = {}) {
  const geo = S.keep(new THREE.BufferGeometry()), N = 24, pos = new Float32Array(N * 6 * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = S.keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(o.color ?? 0xbfd8ff).multiplyScalar(4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.visible = false; S.root.add(mesh);
  const light = o.light; let seen, t = 9; const fk = S.V.settings?.flash ?? 1;
  const strike = (x, y0, y1, z, w = 1.5) => {
    let px = x, pz = z;
    for (let i = 0; i < N; i++) {
      const ya = y0 + (y1 - y0) * i / N, yb = y0 + (y1 - y0) * (i + 1) / N, nx = px + (Math.random() - .5) * (y0 - y1) * 0.08, nz = pz + (Math.random() - .5) * w * 4;
      pos.set([px - w, ya, pz, px + w, ya, pz, nx + w, yb, nz, px - w, ya, pz, nx + w, yb, nz, nx - w, yb, nz], i * 18); px = nx; pz = nz;
    }
    geo.attributes.position.needsUpdate = true; t = 0;
    if (!fxFallback(S.V)) S.V.fx.spawn('lightning', { pos: [x, y0, z], to: [px, y1, pz], scale: 3, screen: false });
    if (!S.fb && o.sky) S.R.lightning?.(o.power ?? 0.5, [x - S.R.camera.position.x, 0.6, z - S.R.camera.position.z]);
    if (o.sky) o.sky.fdir.value.set(x - S.R.camera.position.x, (y0 - S.R.camera.position.y) * 0.6, z - S.R.camera.position.z).normalize();
  };
  S.onReset(() => { t = 9; seen = undefined; });
  S.on((dt, rdt, g, c) => {
    if (c.bolt !== undefined && c.bolt !== seen) { seen = c.bolt; const b = o.where(c, S.R.camera.position); strike(...b); }
    t += dt; const k = t < 0.6 ? Math.max(0, 1 - t / 0.6) * (0.6 + 0.4 * Math.sin(t * 60)) : 0;
    mesh.visible = k > 0.05 && fxFallback(S.V); mat.opacity = k;
    if (o.sky) o.sky.flash.value = k * 1.5 * fk;
    if (light) light.set((o.base ?? 0) + k * fk);
  });
  return { strike };
}

// Animated liquid surface.
export function liquid(S, { w = 10, d = 10, seg = 32, color = 0x882244, glow = 0x000000, opacity = 0.85, amp = 0.03, freq = 3, circle = false, rough = 0.08 } = {}) {
  const geo = S.keep(circle ? new THREE.CircleGeometry(w / 2, seg) : new THREE.PlaneGeometry(w, d, seg, seg)); geo.rotateX(-Math.PI / 2);
  const u = { uT: { value: 0 }, uAmp: { value: amp }, uF: { value: freq } };
  const m = S.keep(new THREE.MeshStandardMaterial({ color, emissive: glow, roughness: rough, metalness: 0, transparent: opacity < 1, opacity, side: THREE.DoubleSide }));
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'uniform float uT,uAmp,uF;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += uAmp*(sin(position.x*uF+uT*1.7)+sin(position.z*uF*1.3-uT*1.3)+sin((position.x+position.z)*uF*2.1+uT*2.3)*.5);');
    sh.fragmentShader = 'uniform float uT,uF;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 wp=vViewPosition*uF*2.; normal=normalize(normal+vec3(sin(wp.x*3.+uT*2.+sin(wp.y*2.)),cos(wp.y*3.3-uT*1.6+sin(wp.x*1.7)),0.)*.12);');
  };
  m.customProgramCacheKey = () => 'tr-liquid';
  const mesh = new THREE.Mesh(geo, m); S.root.add(mesh); S.on(dt => { u.uT.value += dt; }); mesh.userData.u = u;
  return mesh;
}

// Storm sky of the machine world: a heavy, churning deck with one cold break low on the horizon.
// Returns its uniforms: `flash`, `fdir` and `burn` are driven by the view.
export function stormSky(S, { dark = 0x04080a, lit = 0x1e343c, horizon = 0x14222a, glow = 0x70d0e0, glowK = 0.9, dir = [0.1, 0.16, 1], gap = [0.55, 0.16], cover = 0.62, scale = 1, speed = 0.012, gain = 1, r = 900, haze = 0.1, fogBelow = false } = {}) {
  const C = c => ({ value: new THREE.Color(c).multiplyScalar(gain) });
  const u = { dark: C(dark), lit: C(lit), hor: C(horizon), glow: { value: new THREE.Color(glow).multiplyScalar(glowK * gain) }, sd: { value: new THREE.Vector3(...dir).normalize() }, gapS: { value: new THREE.Vector2(...gap) },
    P: { value: new THREE.Vector3(cover, scale, gain) }, hzK: { value: new THREE.Vector2(haze, fogBelow ? 1 : 0) }, t: { value: 0 }, flash: { value: 0 }, burn: { value: 0 }, fdir: { value: new THREE.Vector3(0, .3, 1) }, tex: { value: TX.noise4() } };
  const oct = (S.q.detail ?? 2) < 2 ? 3 : 4;
  const m = S.keep(new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `uniform vec3 dark,lit,hor,glow,sd,fdir,P; uniform vec2 gapS,hzK; uniform float t,flash,burn; uniform sampler2D tex; varying vec3 vD;
    float fbm(vec2 p){ float a=.5,s=0.,n=0.; for(int i=0;i<${oct};i++){ vec4 q=texture2D(tex,p); s+=(i==0?q.a:q.g)*a; n+=a; p=mat2(1.7,1.25,-1.25,1.7)*p+vec2(.17,.31)+t*.3; a*=.52; } return s/n; }
    void main(){ vec3 d=normalize(vD); float h=max(d.y,0.);
      // angular offset from the break
      vec3 rt=normalize(cross(vec3(0.,1.,0.),sd)), up=cross(sd,rt); float fw=smoothstep(0.,.3,dot(d,sd));
      vec2 o=vec2(dot(d,rt),dot(d,up))/gapS;
      vec2 uv=d.xz/(h+.35)*.32*P.y+vec2(t,t*.4);
      vec2 w=texture2D(tex,uv*.5-t*.5).ra-.5;
      vec2 q=uv+w*.05;
      float n=fbm(q), n2=fbm(q+normalize(sd.xz+1e-4)*.02);
      o+=(vec2(n,texture2D(tex,q*1.7).g)-.5)*1.6;
      float g=fw*exp(-dot(o,o)*1.5), gw=fw*exp(-dot(o,o)*.18);
      float dens=smoothstep(1.-P.x-.2,1.-P.x+.25,n-g*.55);
      float l=clamp(.45+(n-n2)*5.+(n-.5)*.8,0.,1.);
      vec3 c=mix(dark,lit,(.15+l*.85)*(1.1-dens*.6));
      c+=glow*(gw*.04*(.3+l*1.2)+g*(1.-dens*.8)*.8);
      float f=flash*(pow(max(dot(d,normalize(fdir)),0.),8.)+.05);
      c+=vec3(.55,.8,1.)*f*(.15+(1.-dens)*.9+l*.6)*P.z;
      vec3 hz=hor+glow*gw*.04;
      c=mix(hz,c,smoothstep(0.,hzK.x,h));
      if(d.y<0.) c=mix(hz,dark,smoothstep(0.,.25,-d.y)*(1.-hzK.y));
      if(burn>0.){ float e=smoothstep(.3,.8,n*.8+l*.4); c=mix(c,mix(vec3(.04,.006,.0),vec3(1.8,.4,.05),e*e)*smoothstep(-.05,.2,h),burn); }
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  const mesh = new THREE.Mesh(S.keep(new THREE.SphereGeometry(r, 32, 16)), m); mesh.frustumCulled = false; mesh.renderOrder = -10; S.root.add(mesh);
  S.on(dt => { u.t.value += dt * speed; mesh.position.copy(S.R.camera.position); });
  return u;
}

// Drifting ash or embers around the camera.
export function drift(S, n = 500, color = 0x999999, size = 0.05, box = 30, vel = [1, -0.5, 0.3], add = false) {
  n = Math.round(n * (S.q.particles ?? 1)); if (!n) return;
  const r = TX.rng(n + 1), a = new Float32Array(n * 3).map(() => r() * box);
  const geo = S.keep(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const p = new THREE.Points(geo, S.keep(new THREE.PointsMaterial({ map: TX.glowTex(), color, size: size * 2, transparent: true, opacity: 0.7, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending })));
  p.frustumCulled = false; S.root.add(p);
  S.on(dt => { const c = S.R.camera.position; p.position.set(c.x - box / 2, c.y - box / 2, c.z - box / 2); for (let i = 0; i < n * 3; i++) { const j = i % 3; a[i] = (a[i] + vel[j] * dt * (0.6 + (i % 7) / 7) + box) % box; } geo.attributes.position.needsUpdate = true; });
  return p;
}

// Liquid surface: the fx library's when present, else our own. Returns {object, level(y), amp(a), ripple(p,k)}.
export function pool(S, o) {
  const { pos = [0, 0, 0], w = 10, d = 10, circle = false, amp = 0.03 } = o;
  if (!fxFallback(S.V) && o.fx !== false) {
    try {
      const L = S.V.fx.liquid({ kind: o.kind || 'water', shape: circle ? 'ellipse' : 'rect', pos, w, h: d, parent: S.root, persist: true, idle: amp, ...(o.fxo || {}) });
      if (L?.object) {
        S.keep(L); L.material.side = THREE.DoubleSide;
        return { object: L.object, fx: L, level(y) { L.set({ level: y }); }, amp(a) { L.set({ idle: a }); }, ripple(p, k = 1) { L.ripple(p, { strength: k }); } };
      }
    } catch (e) { console.warn('fx liquid', e); }
  }
  const mesh = liquid(S, { ...o, w, d }); mesh.position.fromArray(pos); if (circle) mesh.scale.set(1, 1, d / w);
  return { object: mesh, level(y) { mesh.position.y = pos[1] + y; }, amp(a) { mesh.userData.u.uAmp.value = a; }, ripple() {} };
}

// Daylight sky with heaped cumulus banks low over the skyline and a few drifting overhead.
export function cumulusSky(S, { top = 0x6a90a4, mid = 0xe2e8dc, bottom = 0x8a948e, shade = 0x8c9ea4, lit = 0xfffaf0, sunDir = [-0.5, 0.6, -0.4], sunCol = 0xfff0d8, cover = 0.5, gain = 1.3, speed = 0.004, r = 1500 } = {}) {
  const C = (c, k = 1) => ({ value: new THREE.Color(c).multiplyScalar(gain * k) });
  const u = { top: C(top), mid: C(mid), bot: C(bottom), shade: C(shade), lit: C(lit, 1.15), scol: C(sunCol), sd: { value: new THREE.Vector3(...sunDir).normalize() }, cover: { value: cover }, t: { value: 0 }, tex: { value: TX.noise4() } };
  const oct = (S.q.detail ?? 2) < 2 ? 4 : 5;
  const m = S.keep(new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `uniform vec3 top,mid,bot,shade,lit,scol,sd; uniform float cover,t; uniform sampler2D tex; varying vec3 vD;
    float fbm(vec2 p){ float a=.5,s=0.,n=0.; for(int i=0;i<${oct};i++){ vec4 q=texture2D(tex,p); s+=(i<2?q.a:q.g)*a; n+=a; p=mat2(1.7,1.25,-1.25,1.7)*p+vec2(.21,.43); a*=.5; } return s/n; }
    float puff(vec2 p){ float a=.55,s=0.,n=0.; for(int i=0;i<${oct};i++){ float q=texture2D(tex,p).a; s+=(1.-abs(q*2.-1.)*.9)*a; n+=a; p=mat2(1.7,1.25,-1.25,1.7)*p+vec2(.37,.11); a*=.5; } return s/n; }
    void main(){ vec3 d=normalize(vD); float h=max(d.y,0.);
      vec3 c=mix(mid,top,pow(smoothstep(0.,.75,h),.6));
      float s=max(dot(d,sd),0.); c+=scol*(pow(s,6.)*.18+pow(s,60.)*.4+smoothstep(.9993,.9997,s)*4.);
      // bank of cumulus around the horizon
      vec2 hz=normalize(d.xz+1e-5);
      vec2 b=hz*1.6+vec2(h*2.2+t,h*2.9);
      float mass=texture2D(tex,hz*.35+vec2(.37+t,.61)).r;
      float prof=h/(.06+.2*mass*cover*2.);
      float n=puff(b)*.75+fbm(b*2.3)*.25;
      float dens=smoothstep(.0,.12,n*.9-prof*.55-.18);
      vec2 b2=b+vec2(.022,.029); float n2=puff(b2)*.75+fbm(b2*2.3)*.25;
      float l=clamp(.55+(n-n2)*10.+prof*.35-.2,0.,1.);
      vec3 cc=mix(shade,lit,l); cc=mix(cc,mid,.35*(1.-smoothstep(0.,.12,h)));
      // scattered cloud overhead
      vec2 uv=d.xz/(h+.12)*.16+vec2(t*2.,t);
      float o=fbm(uv), o2=fbm(uv+sd.xz*.02);
      float od=smoothstep(1.-cover*.9,1.15-cover*.9,o)*smoothstep(.08,.3,h);
      vec3 oc=mix(shade,lit,clamp(.6+(o-o2)*8.,0.,1.));
      c=mix(c,oc,od*.9);
      c=mix(c,cc,dens*smoothstep(-.01,.02,d.y));
      if(d.y<0.) c=mix(mid,bot,smoothstep(0.,.15,-d.y));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  const mesh = new THREE.Mesh(S.keep(new THREE.SphereGeometry(r, 32, 16)), m); mesh.frustumCulled = false; mesh.renderOrder = -10; S.root.add(mesh);
  S.on(dt => { u.t.value += dt * speed; mesh.position.copy(S.R.camera.position); });
  return u;
}

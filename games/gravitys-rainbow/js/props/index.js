// Hero props and creatures. Models and baked maps come from tests/gravitys-rainbow/art/props;
// behaviour lives in ./kinds/. Interface: tests/gravitys-rainbow/CONTRACT.md.
import * as THREE from '../gfx/three.js';
import * as A from '../gfx/assets.js';
import { MANIFEST } from './manifest.js';
import { decode } from './geo.js';
import { standard, glass, fallback, blob, loadNoise } from './mat.js';
import { PT } from './tuning.js';
import { KINDS } from './kinds/index.js';
import { rng, num } from './util.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const noop = () => {};

export async function install(engine) {
  const cache = new Map(), live = new Set(); let serial = 0;

  function fetchProp(id) {
    if (cache.has(id)) return cache.get(id).ready;
    const man = MANIFEST[id], K = KINDS[id] || {}, q = engine.q, e = { id, man, K, tex: {}, mats: {}, ok: false };
    cache.set(id, e);
    const cap = Math.min(q.tex || 2048, PT.texCap[q.level] ?? 2048), jobs = new Map();
    const tex = (f, srgb, rep) => { if (!f) return null; if (!jobs.has(f)) jobs.set(f, A.texture(f.includes('/') ? f : 'props/' + f, { srgb, repeat: !!rep, max: cap, aniso: q.aniso || 1 }).then(t => (e.tex[f] = t))); return jobs.get(f); };
    e.ready = (async () => {
      try {
        const [geo] = await Promise.all([A.bytes('props/' + man.geo).then(decode),
          ...Object.values(man.cls).flatMap(d => [tex(d.c, true, d.rep), q.level > 0 ? tex(d.n, false, d.rep) : 0, tex(d.o, false, d.rep), tex(d.e, !d.mask, d.rep)]),
          ...Object.entries(man.tex || {}).map(([k, f]) => tex(f, false, true)), K.noise ? loadNoise() : 0]);
        e.geo = geo; e.q = q;
        e.extra = Object.fromEntries(Object.entries(man.tex || {}).map(([k, f]) => [k, e.tex[f]]));
        if (!K.own) for (const [cn, d] of Object.entries(man.cls)) e.mats[cn] = makeMat(e, cn, d);
        const b = man.box; e.box = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
        e.radius = e.box.getSize(new THREE.Vector3()).length() / 2; e.centre = e.box.getCenter(new THREE.Vector3());
        e.ok = true;
      } catch (err) { console.warn('prop', id, err); cache.delete(id); }
      return e;
    })();
    return e.ready;
  }
  function makeMat(e, cn, d, own) {
    const T = { c: e.tex[d.c], n: e.tex[d.n], o: e.tex[d.o], e: e.tex[d.e] }, hook = e.K.mat?.[cn] || e.K.mat?.['*'];
    const ctx = { engine, e, man: e.man, cn, d, T, q: e.q, own, extra: e.extra };
    const custom = e.K.make?.[cn];
    if (custom) return custom(ctx);
    const h = hook && (s => hook(s, ctx));
    return d.kind === 'glass' ? glass(d, e.q, h) : standard(d, T, e.q, h);
  }

  function stand(id, opts) {
    const root = new THREE.Group(); root.name = 'prop:' + id; engine.scene.add(root);
    const p = { id, root, parts: {}, play: noop, set: noop, update: noop, dispose() { root.removeFromParent(); } };
    return p;
  }

  function build(e, p, opts) {
    const { man, K } = e, q = engine.q;
    const scale = num(opts.scale, 1) || 1;
    const body = p.body = new THREE.Group(); body.scale.setScalar(scale * (K.scale?.(engine, opts) || 1)); p.root.add(body); p.scale = body.scale.x;
    p.man = man; p.e = e; p.engine = engine; p.opts = opts; p.u = {}; p.own = []; p.meshes = []; p.t = 0; p.state = {};
    p.seed = opts.seed ?? ++serial; p.R = rng(p.seed + 17);
    p.vel = new THREE.Vector3(); p.speed = 0; p.turn = 0;
    // rig
    let skel = null;
    if (man.bones) {
      const bones = man.bones.map(([n]) => { const b = new THREE.Bone(); b.name = n; return b; });
      man.bones.forEach(([n, par, x, y, z], i) => {
        const b = bones[i];
        if (par < 0) { b.position.set(x, y, z); body.add(b); } else { const o = man.bones[par]; b.position.set(x - o[2], y - o[3], z - o[4]); bones[par].add(b); }
        b.userData.rest = b.position.clone(); p.parts[n] = b;
      });
      body.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(body.matrixWorld).invert();
      skel = p.skel = new THREE.Skeleton(bones, bones.map(b => new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld).invert()));
      p.bones = bones;
    }
    for (const [n, v] of Object.entries(man.marks || {})) if (!p.parts[n]) { const o = new THREE.Object3D(); o.name = n; o.position.set(v[0], v[1], v[2]); body.add(o); p.parts[n] = o; }
    p.parts.body ||= body;
    K.pre?.(p);
    const minLod = K.minLod?.[q.level] ?? PT.minLod[q.level] ?? 0;
    p.fixedLod = opts.lod ?? (K.lod0 ? 0 : null);
    p.lod = Math.min(2, p.fixedLod ?? minLod);
    for (const [cn, lods] of Object.entries(e.geo)) {
      const d = man.cls[cn]; if ((d.detail || 0) > q.level) continue;
      const src = K.own ? makeMat(e, cn, d, p) : e.mats[cn]; if (!src) continue;
      if (K.own) p.own.push(src);
      let m;
      if (skel && lods[0].attributes.skinIndex) {
        m = new THREE.SkinnedMesh(lods[p.lod], src); m.bind(skel, new THREE.Matrix4());
        m.boundingSphere = new THREE.Sphere(e.centre.clone(), e.radius * (K.reach || 1.3));
      } else m = new THREE.Mesh(lods[p.lod], src);
      m.name = cn; m.userData.u = p.u; m.userData.src = src; m.userData.lods = lods; m.userData.d = d;
      if (d.order) m.renderOrder = d.order;
      body.add(m); p.meshes.push(m);
    }
    // light through the set
    let upd = null; const set = engine.set, size = e.box.getSize(new THREE.Vector3()).multiplyScalar(p.scale);
    for (const m of p.meshes) { const d = m.userData.d; if (d.kind === 'glass' || d.nocast || m.material.userData.noShadow) m.userData.castShadow = false; if (d.norecv) m.userData.receiveShadow = false; }
    if (opts.lit !== false && set?.attach) {
      const o = { offset: (K.lightY ?? Math.max(0.15, Math.min(1.2, e.centre.y))) * p.scale, person: false, crowd: false, occlude: !!man.blob, radius: Math.min(1.5, Math.max(size.x, size.z) * 0.4), ...(typeof K.light === 'function' ? K.light(p) : K.light) };
      try { upd = set.attach(body, o); } catch (err) { console.warn('attach', e.id, err); }
    }
    for (const m of p.meshes) {
      const src = m.userData.src;
      if (m.material !== src) p.own.push(m.material);
      if (!set?.field) fallback(m.material);
      if (m.userData.castShadow === false) m.castShadow = false;
      if (m.userData.receiveShadow === false) m.receiveShadow = false;
    }
    p.light = upd;
    if (man.blob && q.level > 0 && opts.shadow !== false) { const b = blob(size.x / p.scale * 1.25, size.z / p.scale * 1.25, man.blob * (set?.field ? 0.6 : 1)); body.add(b); p.own.push(b.geometry, b.material); p.blob = b; }
    p.k = K.init?.(p) || {};
    for (const [k, v] of Object.entries(p.pending || {})) p.set(k, v);
    if (p.pendingClip) p.play(...p.pendingClip);
    p.pending = p.pendingClip = null;
    p.last = new THREE.Vector3(); p.lastYaw = 0; p.fresh = true;
    return p;
  }

  function create(id, opts = {}) {
    opts = opts || {};
    if (!MANIFEST[id]) return stand(id, opts);
    const root = new THREE.Group(); root.name = 'prop:' + id; engine.scene.add(root);
    const p = {
      id, root, parts: {}, dead: false, pending: {}, pendingClip: null,
      play(clip, o) { if (!p.body) { p.pendingClip = [clip, o]; return p; } try { p.k.play?.(clip, o || {}); } catch (err) { warn(id, err); } return p; },
      set(k, v) { if (!p.body) { p.pending[k] = v; return p; } p.state[k] = v; try { p.k.set?.(k, v); } catch (err) { warn(id, err); } return p; },
      update(dt) { if (p.body && !p.dead) { try { tick(p, Math.min(Math.max(num(dt), 0), 0.1)); } catch (err) { warn(id, err); } } },
      dispose() {
        if (p.dead) return; p.dead = true; live.delete(p); root.removeFromParent();
        try { p.k?.dispose?.(); p.light?.dispose?.(); } catch (err) { warn(id, err); }
        for (const o of p.own || []) o.dispose?.();
        p.skel?.dispose();
      },
    };
    live.add(p);
    const e = cache.get(id);
    if (e?.ok) safeBuild(e, p, opts);
    else fetchProp(id).then(e => { if (e.ok && !p.dead) safeBuild(e, p, opts); });
    return p;
  }
  function safeBuild(e, p, opts) { try { build(e, p, opts); } catch (err) { console.warn('prop', e.id, err); p.root.clear(); p.body = null; p.k = {}; } }
  const warned = new Set();
  function warn(id, err) { if (!warned.has(id)) { warned.add(id); console.warn('prop', id, err); } }

  function tick(p, dt) {
    const r = p.root; p.t += dt;
    // motion of the root, for secondary animation
    const yaw = r.rotation.y;
    if (p.fresh || _v.subVectors(r.position, p.last).length() > PT.teleportM * Math.max(1, p.scale) * (p.e.K.jump || 1)) { p.vel.set(0, 0, 0); p.speed = 0; p.turn = 0; p.jumped = true; p.fresh = false; }
    else if (dt > 0) {
      p.jumped = false; _v.divideScalar(dt); const a = 1 - Math.exp(-12 * dt);
      p.vel.lerp(_v, a); p.speed = p.vel.length();
      let dy = (yaw - p.lastYaw) % (Math.PI * 2); if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2;
      p.turn += (dy / dt - p.turn) * a;
    }
    if (dt > 0 || p.jumped) { p.last.copy(r.position); p.lastYaw = yaw; }
    // level of detail
    if (p.fixedLod == null && engine.camera) {
      const cam = engine.camera, q = engine.q, d = Math.max(0.01, _w.copy(p.e.centre).multiplyScalar(p.scale).applyQuaternion(r.quaternion).add(r.position).distanceTo(cam.position));
      const s = p.e.radius * p.scale / (d * Math.tan((cam.fov || 60) * Math.PI / 360)) / (PT.lodBias[q.level] || 1) * (p.e.K.lodK || 1);
      const h = 1 + PT.lodHyst, t1 = PT.lod1Screen, t2 = PT.lod2Screen; let l = p.lod;
      if (l === 0 && s < t1 / h) l = 1; else if (l >= 1 && s > t1 * h) l = 0;
      if (l === 1 && s < t2 / h) l = 2; else if (l === 2 && s > t2 * h) l = s > t1 * h ? 0 : 1;
      if (p.jumped) l = s > t1 ? 0 : s > t2 ? 1 : 2;
      l = Math.max(l, p.e.K.minLod?.[q.level] ?? PT.minLod[q.level] ?? 0);
      if (l !== p.lod) { p.lod = l; for (const m of p.meshes) m.geometry = m.userData.lods[l]; }
    }
    p.k.update?.(dt);
    if (p.light && (p.jumped || !p.light.figure)) (typeof p.light === 'function' ? p.light : p.light.update)?.call(p.light);
  }

  const api = {
    ids: Object.keys(MANIFEST),
    async load(ids) { await Promise.all([].concat(ids || []).filter(i => MANIFEST[i]).map(fetchProp)); },
    create,
    update(dt) {},
    dispose() {
      for (const p of [...live]) p.dispose();
      for (const e of cache.values()) { for (const t of Object.values(e.tex)) t.dispose(); for (const m of Object.values(e.mats)) m?.dispose(); for (const l of Object.values(e.geo || {})) for (const g of l) g.dispose(); }
      cache.clear();
    },
    // for the test bench
    info: id => MANIFEST[id],
  };
  engine.services.props = api; return api;
}

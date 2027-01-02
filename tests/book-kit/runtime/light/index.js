// Baked lighting and sets. See README.md.
import * as THREE from '../three.js';
import { makeSample, hemisphereSH, luminance } from '../core/lighting.js';
import { TUNING, TIERS } from './tuning.js';
import { shape, approach, measure } from './volume.js';
import { BakedSet, loadManifest } from './set.js';
import { captureScene } from './capture.js';
import { relight } from './relight.js';
import { Grounding } from './ground.js';
export { captureScene };

const _p = new THREE.Vector3(), _t = makeSample();
const xyz = p => Array.isArray(p) || ArrayBuffer.isView(p) ? _p.set(p[0], p[1], p[2]) : _p.set(p.x, p.y, p.z);

export async function install(engine, options = {}) {
  if (engine.services.light) return engine.services.light;
  const base = options.base ?? 'light/';
  const gl = engine.backend === 'gl' ? await import('./gl/index.js') : null;
  const engineLit = !!engine.impl?.setIrradiance && (!engine.embedded || options.lighting === 'kit');
  const want = options.shading || 'auto';
  const attached = new Map(); let grounding = null;

  const api = {
    engine, options, gl, sets: [], active: null, owner: null,
    own: !!gl && (want === 'own' || (want === 'auto' && !engineLit)),
    tier: { ...(TIERS[engine.q.name] || TIERS.high), ...options.tier },
    shape: { ...TUNING.shape, ...options.shape },

    dirOf: id => (/[/.]/.test(id) ? id.replace(/set\.bin$/, '').replace(/\/?$/, '/') : base + id + '/'),

    async preload(id, variant) {
      const dir = api.dirOf(id), man = await loadManifest(dir);
      return { id: man.id, variants: Object.keys(man.variants), marks: man.marks, bounds: man.bounds, variant: variant || man.default };
    },
    async loadSet(id, o = {}) {
      const dir = api.dirOf(id), man = await loadManifest(dir);
      if (man.mode === 'relight') throw new Error(`light: ${id} is a relight bake; use relight(id, root)`);
      const s = await new BakedSet(api, dir, man, o).init(o.variant || man.default);
      return api.adopt(s);
    },
    relight: (id, root = engine.scene, o = {}) => relight(api, api.dirOf(id), root, o),
    capture: (root = engine.scene, o = {}) => captureScene(root, o),
    async solve(root = engine.scene, o = {}) {
      const { solve } = await import('./solve.js');
      return solve(api, root, o);
    },

    adopt(s) { api.sets.push(s); api.pick(); return s; },
    drop(s) { const i = api.sets.indexOf(s); if (i >= 0) api.sets.splice(i, 1); api.pick(); },
    park() { api.pick(); },
    unpark(s) { const i = api.sets.indexOf(s); if (i >= 0) { api.sets.splice(i, 1); api.sets.push(s); } api.pick(); },
    pick() {
      api.active = api.sets.findLast(s => s.active !== false) || null;
      if (api.active) engine.light = api; else if (engine.light === api) engine.light = null;
      api.touch(true);
    },
    // Attached objects resample after the light changed.
    touch(snap = false) { for (const a of attached.values()) { if (snap) a.snap = true; else a.settled = 0; if (a.rebind && a.set !== api.active) a.rebind(); } },

    // One set at a time owns the environment and the engine's volume. What was there before comes back afterwards.
    claim(s) {
      if (!api.owner) {
        const e = engine.env, impl = engine.impl || {}, sc = engine.scene;
        api.before = { env: { sunDir: e.sunDir.clone(), sunColor: e.sunColor.clone(), sunIntensity: e.sunIntensity, sky: e.sky, ground: e.ground, indoor: e.indoor, exposure: e.exposure },
          scene: { environment: sc.environment, environmentIntensity: sc.environmentIntensity, background: sc.background, backgroundIntensity: sc.backgroundIntensity },
          desc: impl.environment || engine.journal?.env || null, look: impl.look || engine.journal?.look || null, volume: impl.irradiance || engine.journal?.irradiance || null };
      }
      api.owner = s;
    },
    release(s) {
      if (api.owner !== s) return;
      api.owner = null;
      const next = api.sets.findLast(q => q !== s && q.active !== false && !q.dead && q.reclaim);
      if (next) { api.owner = next; next.reclaim(); return; }
      const b = api.before, impl = engine.impl || {}, e = engine.env; api.before = null;
      if (!b) return;
      if (!s.shading && impl.setIrradiance) {
        impl.setIrradiance(b.volume && !b.volume.solved ? b.volume : null);
        if (s.ownsEnv && b.desc && impl.setEnvironment && s.o?.restore !== false) { impl.setEnvironment(b.desc); if (b.look) impl.setLook?.(b.look); }
      }
      if (s.shading || !impl.setEnvironment) {
        const { sunDir, sunColor, ...rest } = b.env; e.sunDir.copy(sunDir); e.sunColor.copy(sunColor); Object.assign(e, rest);
        if (!engine.embedded) Object.assign(engine.scene, b.scene);
      }
    },
    setAt(p) {
      if (api.sets.length < 2) return api.active;
      let best = api.active, bd = Infinity;
      for (const s of api.sets) { if (s.active === false) continue; const d = s.bounds.distanceToPoint(p); if (d < bd) { bd = d; best = s; } }
      return best;
    },
    sample(pos, out = makeSample(), o) {
      const s = api.setAt(xyz(pos));
      if (s) return api.sampleIn(s, pos, out, o);
      hemisphereSH(engine.env.sky, engine.env.ground, out.sh); out.keys = []; out.sun = 1; out.spec = 1; out.rim = null; out.sky = 1;
      return measure(out);
    },
    sampleIn(s, pos, out = makeSample(), o = {}) {
      const L = s.L, F = L.field, p = xyz(pos);
      if (s.moved) p.applyMatrix4(s.inv);
      F.sample(p.x, p.y, p.z, out);
      if (s.moved && s.root.rotation.y) {
        const e = s.root.matrixWorld.elements, rot = (x, z) => [e[0] * x + e[8] * z, e[2] * x + e[10] * z];
        for (let c = 0; c < 3; c++) [out.sh[3 + c], out.sh[9 + c]] = rot(out.sh[3 + c], out.sh[9 + c]);
        for (const k of out.keys) { [k.dir[0], k.dir[2]] = rot(k.dir[0], k.dir[2]); k.pos = s.toWorld(k.pos).toArray(); }
        measure(out);
      }
      if (!o.raw && o.character !== false && options.shape !== false) {
        const sun = L.meta.sun, T = L.meta.shape ? { ...api.shape, ...L.meta.shape } : api.shape;
        // a bake that arrives exposed is judged at the exposure it is shown with
        const ref = L.meta.exposed ? Math.pow(F.ref, 0.35) : F.ref;
        shape(out, T, ref * (o.exposure ?? 1), sun && L.hasSun ? sun.intensity * luminance(...sun.color) : 0);
      }
      return out;
    },

    // Keeps a loose object or figure lit as it moves.
    attach(target, o = {}) {
      if (attached.has(target)) return attached.get(target);
      const fig = target.root && target.setLight ? target : null, obj = fig ? fig.root : target;
      const character = o.character ?? !!fig;
      const a = { sample: makeSample(), obj, snap: true, last: new THREE.Vector3(1e9, 0, 0), undo: [], push: null };
      const off = o.offset ? new THREE.Vector3().fromArray(o.offset.toArray ? o.offset.toArray() : o.offset) : new THREE.Vector3(0, fig ? fig.height * 0.75 : 0, 0);
      if (!o.offset && !fig) { const b = new THREE.Box3().setFromObject(obj); if (!b.isEmpty()) off.copy(b.getCenter(new THREE.Vector3())).sub(obj.getWorldPosition(new THREE.Vector3())); }
      const meshes = []; obj.traverse(m => { if (m.isMesh) meshes.push(m); });
      const matsOf = m => Array.isArray(m.material) ? m.material : [m.material];
      if (fig) a.push = x => fig.setLight(x);
      else if (!api.own && engine.impl?.lightObject) { const h = engine.impl.lightObject(obj, { sample: a.sample }); a.push = x => h.set?.(x); a.undo.push(() => h.remove?.()); }
      else {
        const kitMats = [...new Set(meshes.flatMap(matsOf))].filter(m => m?.userData.kit?.setLight);
        let binder = null, undo = [];
        a.rebind = () => {
          for (const f of undo.splice(0)) f();
          binder = null; a.set = api.active;
          const sh = a.set?.shading;
          if (sh && gl) {
            const mode = o.mode || (character ? 'sample' : 'volume');
            if (mode === 'sample') binder = sh.binder();
            const mine = new Map();
            for (const m of meshes) {
              const swap = mat => {
                if (!gl.patchable(mat) || mat.userData.kit?.setLight) return mat;
                if (!mine.has(mat)) { const c = gl.cloneMaterial(mat); if (binder) binder.bind(c); else sh.bind(c, null); mine.set(mat, c); }
                return mine.get(mat);
              };
              const was = m.material; m.material = Array.isArray(was) ? was.map(swap) : swap(was);
              undo.push(() => { m.material = was; });
            }
            undo.push(() => { for (const c of mine.values()) { sh.release(c); c.dispose(); } });
          }
        };
        a.rebind(); a.undo.push(() => { for (const f of undo.splice(0)) f(); });
        a.push = x => { binder?.set(x); for (const m of kitMats) m.userData.kit.setLight(x); };
      }
      a.o = o; a.opts = { character, raw: o.raw };
      if (o.ground ?? (character && options.ground !== false)) { const g = api.ground(target, typeof o.ground === 'object' ? o.ground : {}); a.undo.push(() => g.remove()); }
      a.step = dt => {
        const p = obj.getWorldPosition(new THREE.Vector3()).add(off), moved = p.distanceTo(a.last);
        if (!a.snap && moved < TUNING.attachMoveM && a.settled > 2 && !api.active?.fading) return;
        api.sample(p, _t, a.opts);
        if (a.snap || moved > TUNING.snapDistanceM || o.smooth === 0) { approach(a.sample, _t, 1); a.sample.keys = _t.keys.map(k => ({ ...k })); a.snap = false; }
        else approach(a.sample, _t, 1 - Math.exp(-(o.smooth || TUNING.attachSmoothPerS) * dt));
        a.settled = moved < TUNING.attachMoveM ? (a.settled || 0) + dt : 0;
        if (moved >= TUNING.attachMoveM) a.last.copy(p);
        a.push(a.sample);
      };
      a.refresh = () => { a.snap = true; a.step(0); };
      a.detach = () => { if (!attached.delete(target)) return; for (const f of a.undo) f(); };
      attached.set(target, a); a.step(0);
      return a;
    },
    detach(target) { attached.get(target)?.detach(); },
    // Soft contact shadow under a figure or object that moves over baked floors. -> { remove() }
    ground(target, o = {}) { return (grounding ||= new Grounding(api)).add(target, o); },

    // Gives any material baked light: a bake descriptor, or the active volume when omitted.
    bind(material, bake = null) {
      if (!api.own && material.userData.kit?.setBake) { material.userData.kit.setBake(bake); return material; }
      api.active?.shading?.bind(material, bake);
      return material;
    },
    uniforms: () => api.active?.shading?.u || {},
    stats() {
      const t = { sets: api.sets.length, attached: attached.size, calls: 0, tris: 0, texMB: 0, path: api.own ? 'own' : 'engine', cpuMs: +(api.cpuMs || 0).toFixed(3) };
      for (const s of api.sets) { const q = s.stats(); t.calls += q.calls || 0; t.tris += q.tris || 0; t.texMB += q.texMB || 0; }
      return t;
    },
    dispose() {
      for (const a of [...attached.values()]) a.detach();
      grounding?.dispose(); grounding = null;
      for (const s of [...api.sets]) s.dispose();
      engine.remove(system);
      if (engine.services.light === api) delete engine.services.light;
    },
  };
  const system = engine.add({
    update(dt) {
      const t0 = performance.now();
      for (const s of api.sets) if (s.active !== false) s.update?.(dt);
      for (const a of attached.values()) a.step(dt);
      const figs = options.ground !== false && api.active && engine.services.cast?.figures;
      if (figs?.size) (grounding ||= new Grounding(api)).follow(figs);
      grounding?.update(dt);
      api.cpuMs = (api.cpuMs || 0) * 0.9 + (performance.now() - t0) * 0.1;
    },
    // After a backend fallback: reload every set on the new engine.
    async rebuild(next, old) {
      const was = api.sets.map(s => ({ s, dir: s.dir, variant: s.variant, o: { ...s.o, variant: s.variant, active: s.active }, parent: s.root?.parent }));
      const fresh = await install(next, options);
      for (const w of was) {
        if (!(w.s instanceof BakedSet)) continue;
        const n = await fresh.loadSet(w.dir, { ...w.o, parent: w.parent === old.scene ? next.scene : w.parent });
        for (const [g, k] of Object.entries(w.s.groups)) n.setGroup(g, k);
        n.setIntensity(w.s.intensity);
        w.s.root.removeFromParent(); w.s.rebuilt = n;
      }
      for (const [t, a] of attached) fresh.attach(t, a.o);
      api.rebuilt = fresh;
    },
    setTier(q) { api.tier = { ...(TIERS[q.name] || TIERS.high), ...options.tier }; for (const s of api.sets) s.setTier?.(q); },
    dispose() { if (engine.services.light === api) api.dispose(); },
  });
  engine.services.light = api;
  return api;
}

// Lighting for a host that keeps its own renderer, without the kit engine:
//   const light = await embed({ renderer, scene, camera, tier: 'high' });
//   await light.relight('flat', root, { three: THREE });
export async function embed({ renderer, scene, camera, tier = 'high', base, ...options } = {}) {
  const { Engine } = await import('../core/engine.js');
  const engine = new Engine({ backend: 'gl', embedded: true, renderer, scene, camera, tier, base, impl: {} });
  const api = await install(engine, { shading: 'own', ...options });
  api.update = dt => engine.update(dt);
  return api;
}

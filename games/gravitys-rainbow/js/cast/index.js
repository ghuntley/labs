// Characters. The interface is fixed in tests/gravitys-rainbow/CONTRACT.md.
import * as THREE from '../gfx/three.js';
import { bytes } from '../gfx/assets.js';
import { loadBase, loadHead } from './base.js';
import { Textures, solid, arrayTexture } from './textures.js';
import { createShaders } from './shade.js';
import { Wardrobe } from './wardrobe.js';
import { LAYERS } from './fabrics.js';
import { ROSTER, recipe, variants } from './roster.js';
import { Actor, fitOf, CLIPS } from './actor.js';
import { Crowds } from './crowd.js';
import { TIERS, LOD } from './tuning.js';
import MOODS from './moods.js';
import * as anim from './kit/anim/index.js';
import * as face from './kit/face/index.js';
import { readPack } from './kit/core/pack.js';

const faceMaps = n => [`face/${n}.webp`, `face/${n}_n.webp`, `face/${n}_m.webp`];
const METHODS = ['place', 'play', 'move', 'lookAt', 'say', 'seek', 'stop', 'mood', 'hold'];

/** Stands in for an unknown id, or for a character created before it was loaded. */
function standIn(engine, id, height = 1.75) {
  const root = new THREE.Group(); root.name = 'cast:' + id; engine.scene.add(root);
  const calls = {}, a = { id, root, height, real: null, calls, standIn: true };
  for (const m of METHODS) a[m] = (...args) => {
    if (a.real) { a.real[m](...args); return a; }
    if (m === 'place') { root.position.set(args[0] || 0, args[1] || 0, args[2] || 0); root.rotation.y = args[3] || 0; }
    if (m === 'stop') { delete calls.say; delete calls.seek; } else calls[m] = m === 'lookAt' && args[0]?.clone ? [args[0].clone()] : args;
    return a;
  };
  a.headPos = (out = new THREE.Vector3()) => (a.real ? a.real.headPos(out) : root.getWorldPosition(out).setY(root.position.y + height * 0.93));
  a.update = dt => a.real?.update(dt);
  a.adopt = real => {
    a.real = real; real.root.visible = root.visible;
    if (root.parent) { root.parent.add(real.root); root.removeFromParent(); }
    a.root = real.root; a.height = real.height;
    for (const m of METHODS) if (calls[m]) real[m](...calls[m]);
  };
  a.dispose = () => { a.disposed = true; a.real?.dispose(); root.removeFromParent(); };
  return a;
}

export async function install(engine, o = {}) {
  const read = o.bytes || (p => bytes('cast/' + p));
  const q = engine.q || { name: 'high', level: 3, aniso: 4 };
  const tier = { ...(TIERS[q.name] || TIERS.high), ...o.tier };
  const tex = new Textures(q, tier);
  const C = { engine, tier, tex, actors: new Set(), speaker: null, read };

  // The motion and face services run on a private view of the engine, so they stay out of its own lists.
  const host = { get q() { return engine.q; }, get camera() { return engine.camera; }, get comfort() { return engine.comfort; }, services: {}, add() {}, remove() {} };
  const shared = ['head0', 'head1', 'wrinkle', 'hands', 'hands_n', 'mouth', 'eye', 'lash'].filter(n => tier.skin > 0 || !/wrinkle|lash/.test(n));
  const small = tier.skin === 0 ? 64 : tier.skin === 1 ? 128 : 0;
  const [base, wear, clips, lips, pores, marks, fabric] = await Promise.all([
    read('base.bin').then(loadBase), read('wear.bin'), read('clips.bin').then(readPack),
    read('lips.bin').then(readPack).catch(e => { console.warn('cast: no lip sync', e.message); return null; }),
    tier.skin ? tex.tile('skin/pores.webp', small, [128, 128, 128, 128]) : solid(128, 128, 128, 128),
    tier.cloth ? tex.tile('fabric/marks.webp', tier.cloth > 1 ? 0 : 256, [128, 0, 0, 128]) : solid(128, 0, 0, 128),
    tier.cloth ? tex.strip('fabric/all.webp', LAYERS.length, tier.cloth > 1 ? 0 : 128, [128, 128, 128, 128]) : arrayTexture(new Uint8Array(LAYERS.length * 4).fill(128), 1, LAYERS.length, true, 1),
    ...shared.map(n => tex.load(`skin/${n}.webp`)),
  ]);
  C.K = base; C.W = await Wardrobe.load(wear, base, tex, tier);
  C.anim = await anim.install(host, { packs: [clips] });
  C.face = await face.install(host, { packs: [], moods: MOODS });
  if (lips) C.face.add('lips', lips);
  const g = n => tex.get(`skin/${n}.webp`);
  C.shared = { head0: g('head0'), head1: g('head1'), pores, wrinkle: g('wrinkle'), hands: g('hands'), handsN: g('hands_n'), mouth: g('mouth'), eye: g('eye'), lash: g('lash'), fabric, marks, table: C.W.table.tex };
  C.shaders = createShaders(engine, tier, C.shared);
  C.crowds = new Crowds(C);

  const ready = new Map(), jobs = new Map();
  const fromOf = lod => Math.max(tier.lod, lod != null ? Math.min(2, Math.max(0, lod | 0)) : 0);
  function prepare(rec, from) {
    const key = rec.key + '|' + from;
    if (!jobs.has(key)) jobs.set(key, (async () => {
      const [head] = await Promise.all([C.K.heads[rec.face] || read(`face/${rec.face}.bin`).then(b => loadHead(C.K, rec.face, b)), ...faceMaps(rec.face).map(p => tex.load(p))]);
      const fit = fitOf(C.K, rec);
      const A = await C.W.prepare(rec, fit.body, head, fit.FP, fit.k, from);
      ready.set(key, { fit, A });
      return ready.get(key);
    })().catch(e => { jobs.delete(key); console.warn('cast: could not load', rec.id, e); return null; }));
    return jobs.get(key);
  }
  const live = (rec, from) => { const r = ready.get(rec.key + '|' + from); return r && C.W.cache.get(r.A.key) === r.A ? r : null; };
  const spawn = (rec, r, opts) => { const a = new Actor(C, rec, r.fit, r.A, opts); C.actors.add(a); return a; };

  // The set solves its light after every system has run, so faces read theirs just before the scene is drawn.
  const scene = engine.scene, before = scene.onBeforeRender;
  const pre = function (...args) { before?.apply(this, args); for (const a of C.actors) if (a.root.visible) a.solveLight(); };
  scene.onBeforeRender = pre;

  const api = {
    ids: Object.keys(ROSTER), clips: Object.keys(CLIPS), ctx: C,
    async load(ids) {
      const want = new Set(), work = [];
      for (const id of [].concat(ids || [])) {
        // co-op players are drawn one level coarser
        const from = fromOf(id === 'agent' ? 1 : null);
        for (let v = 0; v < variants(id); v++) { const rec = recipe(id, v); if (rec) { want.add(rec.key + '|' + from); work.push(prepare(rec, from)); } }
      }
      await Promise.all(work);
      // let go of what earlier scenes used
      const keep = new Set();
      for (const [key, r] of ready) if (want.has(key) || r.A.refs > 0) { r.A.t = ++C.W.clock; for (const p of [...faceMaps(r.fit.head.name), ...r.A.tex]) keep.add(p); }
      C.W.trim(want.size + LOD.keepCostumes);
      for (const [key, r] of ready) if (C.W.cache.get(r.A.key) !== r.A) { ready.delete(key); jobs.delete(key); } else for (const p of [...faceMaps(r.fit.head.name), ...r.A.tex]) keep.add(p);
      tex.trim(keep);
    },
    create(id, opts = {}) {
      opts = opts || {};
      const rec = recipe(id, opts.seed);
      if (!rec) return standIn(engine, String(id));
      const from = fromOf(opts.lod);
      const r = live(rec, from) || [0, 1, 2].map(l => live(rec, l)).find(Boolean);
      if (r) { try { return spawn(rec, r, opts); } catch (e) { console.warn('cast: could not create', id, e); return standIn(engine, id, rec.height); } }
      const s = standIn(engine, id, rec.height);
      jobs.delete(rec.key + '|' + from);
      s.loaded = prepare(rec, from).then(r2 => { if (r2 && !s.disposed && !api.disposed) s.adopt(spawn(rec, r2, opts)); return s; });
      return s;
    },
    crowd(desc) {
      try { return C.crowds.create(desc || {}); } catch (e) { console.warn('cast: crowd', e); const root = new THREE.Group(); return { root, update() {}, dispose() { root.removeFromParent(); } }; }
    },
    update(dt) { C.anim.update(dt); C.face.update(dt); },
    dispose() {
      api.disposed = true;
      for (const a of [...C.actors]) a.dispose();
      C.crowds.dispose(); C.face.dispose(); C.anim.dispose(); C.W.dispose(); C.shaders.dispose(); tex.dispose();
      for (const k in C.props || {}) C.props[k].dispose();
      if (scene.onBeforeRender === pre) scene.onBeforeRender = before;
      if (engine.services?.cast === api) delete engine.services.cast;
    },
  };
  if (engine.services) engine.services.cast = api;
  return api;
}

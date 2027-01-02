// Mirrors the simulation into the renderer, characters, effects and audio.
import * as THREE from '../vendor/three.module.min.js';
import { createRenderer } from '../gfx/index.js';
import { createCast } from '../cast/index.js';
import { createAnim } from '../anim/index.js';
import { createFx } from '../fx/index.js';
import { createCombatView } from '../combat/view.js';
import { assets } from './assets.js';
import { createDress } from '../dress/index.js';
import { createCrowds } from '../crowd/index.js';
import { createMachines, models as MACHINES } from '../machines/index.js';
import { install as installGroom } from '../groom/index.js';
import { WEAPONS } from '../core/vocab.js';
import { viewFov } from '../core/layout.js';

const _v = new THREE.Vector3();

export async function createView(canvas, o = {}) {
  const R = await createRenderer(canvas, { tier: o.tier, capture: o.capture, assets, settings: o.settings });
  if (R.q.detail < 2 || (R.q.handheld && R.q.detail < 3)) assets.capTextures(R.q.detail < 2 ? 768 : 1024);
  const [cast, anim, fx] = await Promise.all([createCast(R), createAnim(R), createFx(R)]);
  const V = {
    THREE, R, scene: R.scene, camera: R.camera, cast, anim, fx, assets, audio: o.audio, settings: o.settings || {},
    get q() { return R.q; },
    root: null, set: null, pending: new Set(), figs: new Map(), props: new Map(), emitters: new Map(), hooks: [], g: null, cuts: -1, models: {},
    figure: id => V.figs.get(typeof id === 'string' ? V.g?.actor(id) : id)?.fig || null,
    onUpdate(fn) { V.hooks.push(fn); return () => { V.hooks = V.hooks.filter(f => f !== fn); }; },
    // Shared or set-provided model factory: V.model('sentinel')
    async model(name, p) {
      const f = V.models[name] || V.g?.env.models?.[name];
      if (MACHINES[name]) try { const m = await (await MACHINES[name]())(V, p); if (m) return m; } catch (e) { fault(`machines: ${name}`, e); if (!f) throw e; }
      if (f) return (await f())(V, p); return placeholder({ kind: name, size: [1, 1, 1] });
    },
    held(id) { return WEAPONS[id] || WEAPONS[id.replace('dual_', '')] ? V.combat.weapon(id) : cast.prop(id) || V.set?.held?.(id) || null; },
    preload, loadSet, clearSet, frame,
    // Between chapters: drop the old set and let go of what earlier chapters used.
    sweep() { for (const a of [...V.figs.keys()]) dropFig(a); clearSet(); V.g = null; V.chapterOf = null; if (R.trim) R.trim(); else assets.trim(R.q.detail > 2 ? 2 : 1); cast.trim?.(); fx.trim?.(); for (const x of extras) safe('trim', () => x.trim?.()); V.dress.trim?.(R.q.keep ?? 1); },
    clearAll() { for (const a of [...V.figs.keys()]) dropFig(a); clearSet(); V.g = null; R.renderer.clear?.(); }, resize: (w, h) => R.resize(w, h),
  };
  // One broken effect or set hook must not freeze the picture.
  const faults = new Set();
  function fault(what, e) { const k = what + (e?.message || e); if (!faults.has(k)) { faults.add(k); console.error(`${what}:`, e); V.faults.push(k); } }
  function safe(what, fn) { try { fn(); } catch (e) { fault(what, e); } }
  V.faults = [];
  V.combat = await createCombatView(V);
  V.dress = await Promise.resolve().then(() => createDress(R)).catch(e => { console.warn('dress', e); return {}; });
  const plug = (name, make) => Promise.resolve().then(make).then(x => x || {}).catch(e => { fault(name, e); return {}; });
  V.crowds = await plug('crowd', () => createCrowds(R, cast, V));
  V.machines = await plug('machines', () => createMachines(V));
  const keep = [{ ...cast }, { ...cast.ctx }];
  V.groom = await plug('groom', () => Promise.resolve(installGroom(R, cast)).catch(e => { Object.assign(cast, keep[0]); if (cast.ctx) Object.assign(cast.ctx, keep[1]); throw e; }));
  const extras = [V.groom, V.crowds, V.machines];
  if (V.crowds.make) {
    const own = cast.crowd.bind(cast); V.crowds.legacy = own;
    cast.crowd = (n, o = {}) => { try { const c = V.crowds.make(n, o); if (c) return c; } catch (e) { fault('crowd', e); } return own(n, o); };
  }

  async function preload(ch) {
    const sets = (ch.sets || []).map(s => V.g?.env.sets[s] || o.sets?.[s]).filter(Boolean);
    await Promise.all([...extras.map(x => x.preload?.(ch, sets)), cast.preload(ch.cast || []), anim.preload(ch.clips || []), fx.preload(ch.fx || []), V.combat.preload(ch),
      ...sets.flatMap(s => (s.assets || []).map(a => (a.endsWith('.glb') ? assets.gltf(a) : assets.prefetch(a))))].map(p => Promise.resolve(p).catch(e => console.warn('preload', e))));
  }
  // Recently left sets stay built (hidden) so intercutting is instant. Needs R.stashSet/R.unstashSet.
  const stash = new Map();
  function drop(e) { try { e.dress?.dispose?.(); } catch (err) { console.error(err); } try { e.set?.dispose?.(); } catch (err) { console.error(err); } e.root.removeFromParent(); if (e.token !== undefined) R.dropSet?.(e.token); else R.clearSet(e.root); }
  function clearSet(keep) {
    for (const e of V.emitters.values()) e.stop(); V.emitters.clear();
    fx.clear(); V.combat.clear(); for (const x of extras) safe('clear', () => x.clear?.());
    if (V.root) {
      const e = { root: V.root, set: V.set, dress: V.dressed, props: new Map([...V.props].filter(([, p]) => !p.pr.temp)) };
      for (const p of V.props.values()) if (p.pr.temp) p.obj.removeFromParent();
      if (keep && V.key && R.stashSet && V.set?.cache && R.q.detail > 0) {
        e.token = R.stashSet(V.root) ?? null; V.root.removeFromParent(); stash.set(V.key, e);
        while (stash.size > (R.q.detail > 2 ? 2 : 1)) { const [k, old] = stash.entries().next().value; stash.delete(k); drop(old); }
      } else drop(e);
    }
    if (!keep) { for (const e of stash.values()) drop(e); stash.clear(); }
    V.root = null; V.set = null; V.dressed = null; V.key = null; V.props.clear(); V.hooks = [];
  }
  async function loadSet(g, def, p = {}) {
    const key = def.id + '/' + g.variant;
    const fresh = V.chapterOf !== g, keep = !fresh && !p.reload; V.chapterOf = g; V.g = g;
    const hit = keep ? stash.get(key) : null; if (hit) stash.delete(key); // claim it before eviction runs
    clearSet(keep);
    if (hit) {
      V.root = hit.root; V.set = hit.set; V.dressed = hit.dress; V.key = key; R.scene.add(V.root);
      await R.unstashSet(hit.token, def, V.root); R.setLook(g.lookId, g.lookOver, 0); fx.setWorld(g.world, def);
      for (const pr of g.props.values()) { const e = hit.props.get(pr.id); if (e) { e.pr = pr; e.rev = e.state = undefined; V.props.set(pr.id, e); syncProp(e); } else await addProp(pr); }
      V.set.resume?.(g); return;
    }
    const root = V.root = new THREE.Group(); root.name = 'set:' + def.id; R.scene.add(root); V.key = key;
    R.beginSet(def, g.variant); R.setLook(g.lookId, g.lookOver, 0); fx.setWorld(g.world, def);
    let S = {};
    const ctx = { V, R, THREE, root, def, variant: g.variant, g, q: R.q, opts: p, dress: V.dress, crowds: V.crowds, machines: V.machines };
    try { if (def.view) { const m = await def.view(); S = (await m.build(ctx)) || {}; } else greybox(ctx); }
    catch (e) { console.error(e); g.warn(`set ${def.id} view failed: ${e.message}`); root.clear(); greybox(ctx); S = { cache: false }; }
    V.set = S;
    for (const pr of g.props.values()) await addProp(pr);
    V.dressed = null;
    if (V.dress.apply) try { V.dressed = (await V.dress.apply(ctx, S)) || null; } catch (e) { console.error('dress:', e); }
    const more = [];
    for (const x of extras) if (x.apply) try { const h = await x.apply(ctx, S); if (h) more.push(h); } catch (e) { fault('set extra', e); }
    if (more.length) { const all = [V.dressed, ...more].filter(Boolean); V.dressed = Object.assign(Object.create(V.dressed || null), { update: (dt, rdt, g2) => { for (const h of all) h.update?.(dt, rdt, g2); }, dispose: () => { for (const h of all) h.dispose?.(); } }); }
    await R.endSet(def, root);
  }
  async function addProp(pr) {
    const home = V.root;
    let obj = V.set?.props?.[pr.id] || V.set?.prop?.(pr) || V.root?.getObjectByName('prop_' + pr.id) || V.root?.getObjectByName(pr.id);
    if (obj instanceof Promise) obj = await obj;
    if (!obj && pr.model) obj = await V.model(pr.model, pr).catch(e => { console.error(e); V.g?.warn(`model ${pr.model} failed: ${e.message}`); return null; });
    if (!obj && pr.glb) obj = await R.loadModel(pr.glb);
    if (!home || V.root !== home) return;   // the set went away while this loaded
    if (!obj) { if (pr.hidden3d || (V.set?.noPlaceholders && !pr.temp)) return; obj = placeholder(pr); }
    if (!obj.parent) V.root.add(obj);
    V.props.set(pr.id, { obj, pr, broken: false, own: !obj.userData.fixed });
    syncProp(V.props.get(pr.id));
  }
  function syncProp(e) {
    const { obj, pr } = e;
    if (e.own) { obj.position.fromArray(pr.pos); obj.rotation.set(pr.rot[0], pr.rot[1], pr.rot[2], 'YXZ'); }
    if (pr.broken && !e.broken) { e.broken = true; if (!V.set?.onBreak?.(pr, obj, e.how)) fx.shatter(obj, { surface: pr.mat, ...(e.how || {}) }); }
    else if (!pr.broken && e.broken) { e.broken = false; fx.restore?.(obj); V.set?.onRestore?.(pr, obj); obj.visible = pr.visible; }
    if (!pr.broken) obj.visible = pr.visible;
    if (pr.data !== e.data) { e.data = pr.data; obj.userData.set?.(pr.data); }
    if (e.state !== pr.state || e.rev !== pr.rev) { e.state = pr.state; e.rev = pr.rev; V.set?.onProp?.(pr, obj); }
  }
  function dropFig(a) { const f = V.figs.get(a); if (!f) return; f.an.dispose(); f.fig.dispose(); V.figs.delete(a); }
  function figFor(a) {
    let f = V.figs.get(a);
    if (f && f.costume !== a.costume) { dropFig(a); f = null; }
    if (!f) {
      const fig = cast.create(`${a.cast}:${a.costume}`, { seed: a.seed, hero: a === V.g.player, lod: a.data.lod });
      R.scene.add(fig.root); f = { fig, an: anim.bind(fig, a), costume: a.costume, held: {}, fx: {}, tp: a.teleported }; V.figs.set(a, f);
    }
    return f;
  }
  function handle(e, g) {
    const A = V.audio;
    switch (e.type) {
      case 'look': R.setLook(e.id, e.over, e.dur); break;
      case 'fx': { const p = e.o.actor ? { ...e.o, figure: V.figure(e.o.actor) } : e.o; if (!V.set?.onFx?.(e.name, p)) fx.spawn(e.name, p); break; }
      case 'emit': V.emitters.get(e.id)?.stop(); V.emitters.set(e.id, fx.emit(e.name, e.o)); break;
      case 'emitSet': V.emitters.get(e.id)?.set(e.o); break;
      case 'emitStop': V.emitters.get(e.id)?.stop(); V.emitters.delete(e.id); break;
      case 'break': { const p = V.props.get(e.prop.id); if (p) p.how = { dir: e.dir, point: e.point, force: e.force }; break; }
      case 'propAdd': { const old = V.props.get(e.prop.id); if (old) old.obj.removeFromParent(); if (V.root) { const p = addProp(e.prop).catch(err => console.error(err)).finally(() => V.pending.delete(p)); V.pending.add(p); } break; }
      case 'view': try { const r = e.fn(V, g); if (typeof r === 'function') V.hooks.push(r); } catch (err) { console.error(err); } break;
      case 'call': try { V.set?.hooks?.[e.name]?.(e.args, V); } catch (err) { console.error(err); } break;
      case 'beatReset': V.hooks = []; fx.clear(); V.combat.clear(); break;
      case 'sfx': A?.sfx(e.name, e.o); break;
      case 'music': A?.music(e.id, e); break;
      case 'intensity': A?.intensity(e.level); break;
      case 'ambience': A?.ambience(e.id, e); break;
      case 'line': A?.say(e.chapter, e.line); break;
      case 'lineEnd': case 'lineStop': A?.stopVoice(e.line); break;
    }
    V.combat.event(e, g);
    for (const x of extras) if (x.event) safe('extra event ' + e.type, () => x.event(e, g));
  }
  const ground = (x, y, z) => V.g.world.ground(x, y, z)?.y ?? y;
  function frame(g, dt, rdt, noDraw) {
    V.g = g;
    for (const e of g.drain()) safe('event ' + e.type, () => handle(e, g));
    if (g.loading) return;
    const c = g.cam, cam = R.camera, sh = V.settings.shake ?? 1, sw = V.settings.motion ?? 1;
    cam.position.set(c.pos[0] + c.shake[0] * sh, c.pos[1] + c.shake[1] * sh, c.pos[2]);
    cam.up.set(0, 1, 0); cam.lookAt(_v.fromArray(c.look)); cam.rotateZ(c.roll * sw + c.shake[2] * sh);
    const fov = viewFov(c.fov, cam.aspect);
    if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    const cut = c.cuts !== V.cuts; if (!noDraw) V.cuts = c.cuts;
    for (const a of [...V.figs.keys()]) if (a.removed || (g.actors.get(a.id) !== a && g.remotes.get(a.id) !== a)) dropFig(a);
    const ctx = { ground, camera: cam, world: g.world, g, wind: g.setDef?.env?.wind };
    for (const a of g.remotes.size ? [...g.actors.values(), ...g.remotes.values()] : g.actors.values()) {
      const f = figFor(a), fig = f.fig;
      fig.root.visible = a.visible; if (!a.visible) continue;
      fig.root.position.fromArray(a.pos); fig.root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
      if (f.tp !== a.teleported) { f.tp = a.teleported; f.an.reset(); fig.teleport(); }
      for (const s in f.held) if (f.held[s].id !== a.held[s]) { f.held[s].obj?.removeFromParent(); delete f.held[s]; }
      for (const s in a.held) if (!f.held[s]) { const obj = V.held(a.held[s]); if (obj) fig.attach(s, obj); f.held[s] = { id: a.held[s], obj }; }
      for (const k in f.fx) if (!(k in a.fx)) { fig.setEffect(k, 0); delete f.fx[k]; }
      for (const k in a.fx) if (f.fx[k] !== a.fx[k]) { f.fx[k] = a.fx[k]; fig.setEffect(k, a.fx[k]); }
      if (f.glasses !== a.glasses) { f.glasses = a.glasses; if (a.glasses != null) fig.setGlasses(a.glasses); }
      const adt = dt * a.timeScale;
      ctx.held = f.held; ctx.dist = cam.position.distanceTo(fig.root.position);
      f.an.update(adt, a, ctx); fig.update(adt, ctx);
    }
    for (const [id, e] of V.props) { if (g.props.get(id) !== e.pr) { e.obj.removeFromParent(); V.props.delete(id); } else { syncProp(e); e.obj.userData.update?.(dt, e.pr.data, e.pr); } }
    if (g.combat) safe('bullets', () => fx.bullets(g.combat.bullets, g));
    safe('combat view', () => V.combat.update(g, dt, rdt));
    if (V.set?.update) safe('set ' + g.setId, () => V.set.update(dt, rdt, g));
    if (V.dressed?.update) safe('dress', () => V.dressed.update(dt, rdt, g));
    for (const h of V.hooks) safe('view hook', () => h(dt, rdt, g));
    for (const x of extras) if (x.update) safe('extra', () => x.update(dt, rdt, g));
    safe('fx', () => fx.update(dt, rdt, cam));
    if (V.audio) safe('audio', () => V.audio.update(rdt, { pos: c.pos, fwd: c.forward }, { scale: g.scale, paused: false, g }));
    if (!noDraw) R.render({ dt, rdt, time: g.time, realTime: g.realTime, post: g.post, focus: c.focus, aperture: (c.aperture || 0) * (V.settings.dof ?? 1), cut, g, figs: V.figs });
  }
  return V;
}

function greybox({ root, def, R }) {
  const [x0, , z0, x1, , z1] = def.bounds || [-20, 0, -20, 20, 10, 20];
  if (def.floor !== null && !def.env?.void) { const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(400, x1 - x0), Math.min(400, z1 - z0)), R.material(def.look === 'construct' ? 'white' : 'floor_' + (def.floorMat || 'concrete'), def.look === 'construct' ? { color: 0xeeeeee } : {})); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, def.floor || 0, (z0 + z1) / 2); m.receiveShadow = true; root.add(m); }
  for (const c of def.colliders || []) {
    if (c.clip || c.tag === 'ceiling') continue; let m; const mat = R.material(c.mat || 'concrete');
    if (c.box) { m = new THREE.Mesh(new THREE.BoxGeometry(c.box[3], c.box[4], c.box[5]), mat); m.position.set(c.box[0], c.box[1], c.box[2]); }
    else if (c.min) { m = new THREE.Mesh(new THREE.BoxGeometry(c.max[0] - c.min[0], c.max[1] - c.min[1], c.max[2] - c.min[2]), mat); m.position.set((c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, (c.min[2] + c.max[2]) / 2); }
    else if (c.cyl) { m = new THREE.Mesh(new THREE.CylinderGeometry(c.cyl[3], c.cyl[3], c.cyl[4], 16), mat); m.position.set(c.cyl[0], c.cyl[1] + c.cyl[4] / 2, c.cyl[2]); }
    else if (c.ramp) { const [x, y, z, sx, h, sz] = c.ramp; m = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.1, Math.hypot(sz, h)), mat); m.position.set(x, y + h / 2, z); m.rotation.order = 'YXZ'; m.rotation.x = -Math.atan2(h, sz); }
    if (!m) continue; m.rotation.y = c.yaw || 0; m.castShadow = m.receiveShadow = true; root.add(m);
  }
}
function placeholder(pr) {
  const g = new THREE.Group(), [x, y, z] = pr.size || [0.5, 0.5, 0.5];
  if (pr.kind === 'gunracks' || pr.kind === 'marker') return g;
  const m = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), new THREE.MeshStandardMaterial({ color: /chair/.test(pr.kind) && pr.kind === 'armchair' ? 0x5a1010 : 0x6b5a48, roughness: 0.8 }));
  m.position.y = y / 2; m.castShadow = m.receiveShadow = true; g.add(m); return g;
}

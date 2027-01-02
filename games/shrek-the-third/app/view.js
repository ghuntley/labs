// Mirrors the simulation into the renderer, characters, effects and sound.
import * as THREE from '../vendor/three.module.min.js';
import { createRenderer } from '../gfx/index.js';
import { createFx } from '../fx/index.js';
import { createWorld } from '../world/index.js';
import { createPlayView } from '../play/view.js';
import { createCast } from './cast.js';
import { assets } from './assets.js';
import { viewFov } from '../core/layout.js';
import { SEEN } from '../core/par.js';
import { followHead } from '../core/coverage.js';
import { T } from '../core/tuning.js';

const _v = new THREE.Vector3(), _h = new THREE.Vector3(), _aim = new THREE.Vector3();

export async function createView(canvas, o = {}) {
  const R = await createRenderer(canvas, { tier: o.tier, capture: o.capture, assets, settings: o.settings });
  const [cast, fx, world] = await Promise.all([createCast(R), createFx(R), createWorld(R)]);
  const V = {
    THREE, R, scene: R.scene, camera: R.camera, cast, fx, world, assets, audio: o.audio, settings: o.settings || {},
    get q() { return R.q; },
    root: null, set: null, g: null, figs: new Map(), props: new Map(), pickups: new Map(), emitters: new Map(), hooks: [], pending: new Set(), faults: [], cuts: -1,
    figure: id => V.figs.get(typeof id === 'string' ? V.g?.actor(id) : id)?.fig || null,
    onUpdate(fn) { V.hooks.push(fn); return () => { V.hooks = V.hooks.filter(f => f !== fn); }; },
    async model(name, p) { const f = (V.g?.env.models || o.models)?.[name]; return f ? (await f())(V, p || {}) : world.prop(name, p); },
    held(id) { return V.set?.held?.(id) || world.held(id); },
    preload, loadSet, clearSet, frame, resize: (w, h) => R.resize(w, h),
    sweep() { clearAll(); R.trim?.(); cast.trim(); fx.trim?.(); world.trim?.(); },
    clearAll,
  };
  V.play = await createPlayView(V);
  const track = p => { const q = Promise.resolve(p).catch(e => console.error(e)).finally(() => V.pending.delete(q)); V.pending.add(q); return q; };
  const faults = new Set();
  const safe = (what, fn) => { try { fn(); } catch (e) { const k = what + ': ' + (e?.message || e); if (!faults.has(k)) { faults.add(k); V.faults.push(k); console.error(what, e); } } };

  async function preload(ch) {
    const sets = (ch.sets || []).map(s => o.sets?.[s]).filter(Boolean);
    const kinds = [...new Set([...(ch.props || []), ...sets.flatMap(s => [...(s.kit || []), ...Object.values(s.props || {}).map(p => p?.kind).filter(Boolean)])])];
    const who = [...new Set([...(ch.cast || []), ...(SEEN[ch.id] ? SEEN[ch.id].split(' ') : [])])];
    await Promise.all([cast.preload(who), fx.preload(ch.fx || []), world.preload(kinds), V.play.preload?.(ch),
      ...sets.flatMap(s => (s.assets || []).map(a => (a.endsWith('.glb') ? assets.gltf(a) : assets.prefetch(a))))].map(p => Promise.resolve(p).catch(e => console.warn('preload', e))));
  }
  function dropFig(a) { const f = V.figs.get(a); if (!f) return; safe('dispose', () => f.fig.dispose()); f.fig.root.removeFromParent(); V.figs.delete(a); }
  function clearSet() {
    for (const e of V.emitters.values()) e.stop(); V.emitters.clear();
    fx.clear(); V.play.clear();
    if (V.root) { safe('dress', () => V.dressed?.dispose?.()); safe('set dispose', () => V.set?.dispose?.()); V.root.removeFromParent(); R.clearSet(V.root); }
    for (const o of V.pickups.values()) o.removeFromParent();
    V.root = V.set = V.dressed = null; V.props.clear(); V.pickups.clear(); V.hooks = [];
  }
  function clearAll() { for (const a of [...V.figs.keys()]) dropFig(a); clearSet(); V.g = null; }
  async function loadSet(g, def, p = {}) {
    clearSet(); V.g = g;
    const root = V.root = new THREE.Group(); root.name = 'set:' + def.id; R.scene.add(root);
    R.beginSet(def, g.variant); R.setLook(g.lookId, g.lookOver, 0); fx.setWorld(g.world, def);
    const ctx = { V, R, THREE, root, def, variant: g.variant, g, q: R.q, opts: p, world, fx, cast, assets };
    let S = {};
    try { if (def.view) S = (await (await def.view()).build(ctx)) || {}; else blockout(ctx); }
    catch (e) { console.error(e); g.warn(`set ${def.id} view failed: ${e.message}`); root.clear(); blockout(ctx); S = {}; }
    V.set = S;
    await Promise.all([...g.props.values()].map(addProp));
    try { V.dressed = (await world.dress?.(ctx, S)) || null; } catch (e) { console.error('dress', e); }
    await R.endSet(def, root);
  }
  async function addProp(pr) {
    const home = V.root; if (!home) return;
    let obj = V.set?.props?.[pr.id] || V.set?.prop?.(pr) || home.getObjectByName('prop_' + pr.id);
    if (obj instanceof Promise) obj = await obj;
    try { if (!obj && pr.model) obj = await V.model(pr.model, pr); if (!obj && pr.glb) obj = await R.loadModel(pr.glb); } catch (e) { console.error(e); V.g?.warn(`prop ${pr.id}: ${e.message}`); }
    if (V.root !== home) return;
    if (!obj) { if (pr.invisible) return; obj = world.prop(pr.kind, { size: pr.size, tint: pr.tint, seed: pr.seed, ...(pr.look || {}) }); }
    if (!obj.parent) home.add(obj);
    const e = { obj, pr, broken: false, own: !obj.userData.fixed, base: obj.scale.x / (pr.scale || 1) };
    V.props.set(pr.id, e); sync(e);
  }
  function sync(e) {
    const { obj, pr } = e;
    if (e.own) { obj.position.fromArray(pr.pos); obj.rotation.set(pr.rot[0], pr.rot[1], pr.rot[2], 'YXZ'); if (e.k !== pr.scale) { e.k = pr.scale; obj.scale.setScalar(e.base * pr.scale); } }
    if (pr.broken && !e.broken) { e.broken = true; if (!V.set?.onBreak?.(pr, obj, e.how)) fx.shatter(obj, { surface: pr.mat, ...(e.how || {}) }); }
    else if (!pr.broken && e.broken) { e.broken = false; fx.restore?.(obj); V.set?.onRestore?.(pr, obj); }
    if (!pr.broken) obj.visible = pr.visible;
    if (e.state !== pr.state || e.rev !== pr.rev) { e.state = pr.state; e.rev = pr.rev; V.set?.onProp?.(pr, obj); obj.userData.set?.(pr.state, pr); }
  }
  function figFor(a) {
    let f = V.figs.get(a);
    if (f && f.costume !== a.costume) { dropFig(a); f = null; }
    if (!f) { const fig = cast.create(`${a.cast}:${a.costume}`, { seed: a.seed, hero: a === V.g.player, lod: a.data.lod, actor: a }); R.scene.add(fig.root); f = { fig, costume: a.costume, held: {}, tp: a.teleported }; V.figs.set(a, f); }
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
      case 'propAdd': { const old = V.props.get(e.prop.id); if (old) { old.obj.removeFromParent(); V.props.delete(e.prop.id); } track(addProp(e.prop)); break; }
      case 'view': { const r = e.fn(V, g); if (typeof r === 'function') V.hooks.push(r); else if (r?.then) track(r.then(f => { if (typeof f === 'function') V.hooks.push(f); })); break; }
      case 'call': V.set?.hooks?.[e.name]?.(e.args, V); break;
      case 'beatReset': V.hooks = []; fx.clear(); V.play.clear(); A?.stopLoops?.(); break;
      case 'sfx': A?.sfx(e.name, e.o); break;
      case 'music': A?.music(e.id, e); break;
      case 'intensity': A?.intensity(e.level); break;
      case 'ambience': A?.ambience(e.id, e); break;
      case 'line': A?.say(e.line.pack || e.chapter, e.line); break;
      case 'bark': A?.say(e.chapter, e.line); break;
      case 'lineEnd': case 'lineStop': A?.stopVoice(e.line); break;
    }
    V.play.event(e, g);
  }
  const ground = (x, y, z) => V.g.world.ground(x, y, z)?.y ?? y;
  function frame(g, dt, rdt, noDraw) {
    V.g = g;
    for (const e of g.drain()) safe('event ' + e.type, () => handle(e, g));
    if (g.loading) return;
    const c = g.cam, cam = R.camera, sh = V.settings.shake ?? 1, mo = V.settings.motion ?? 1;
    cam.position.set(c.pos[0] + c.shake[0] * sh, c.pos[1] + c.shake[1] * sh, c.pos[2]);
    cam.up.set(0, 1, 0); cam.lookAt(_v.fromArray(c.look)); cam.rotateZ(c.roll * mo + c.shake[2] * sh);
    const fov = viewFov(c.fov, cam.aspect); if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    const cut = c.cuts !== V.cuts; if (!noDraw) V.cuts = c.cuts;
    for (const a of [...V.figs.keys()]) if (a.removed || (g.actors.get(a.id) !== a && g.remotes.get(a.id) !== a)) dropFig(a);
    const ctx = { ground, camera: cam, world: g.world, g, wind: g.setDef?.env?.wind, cut, V };
    for (const a of g.remotes.size ? [...g.actors.values(), ...g.remotes.values()] : g.actors.values()) {
      const f = figFor(a), fig = f.fig; fig.root.visible = a.visible; if (!a.visible) continue;
      fig.root.position.fromArray(a.pos); fig.root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
      if (a.mount?.socket) { const h = V.figs.get(a.mount.on)?.fig.socket?.(a.mount.socket); if (h) { h.getWorldPosition(_v); fig.root.position.copy(_v); } }
      if (f.tp !== a.teleported) { f.tp = a.teleported; fig.teleport?.(); }
      for (const s in f.held) if (f.held[s].id !== a.held[s]) { f.held[s].obj?.removeFromParent(); delete f.held[s]; }
      for (const s in a.held) if (!f.held[s]) { const obj = V.held(a.held[s]); if (obj) fig.attach(s, obj); f.held[s] = { id: a.held[s], obj }; }
      ctx.held = f.held; ctx.dist = cam.position.distanceTo(fig.root.position);
      safe('figure ' + a.cast, () => fig.update(dt * a.timeScale, a, ctx));
    }
    // Keep a performed head inside a framed shot.
    const star = c.mode === 'shot' && c.subject, sf = star && V.figs.get(star)?.fig;
    let want = null;
    if (sf?.facePoint && star.visible && sf.mesh !== null) { _h.fromArray(sf.facePoint()); sf.root.localToWorld(_h); const e = star.eye; want = followHead(c.kind, [_h.x - e[0], _h.y - e[1], _h.z - e[2]], star.frame); }
    if (want) {
      if (V.aimFor !== c.s || c.cuts !== V.aimCut) { _aim.fromArray(want); V.aimFor = c.s; V.aimCut = c.cuts; } else _aim.lerp(_h.fromArray(want), 1 - Math.exp(-T.followK * rdt));
      if (_aim.lengthSq() > 1e-8) { cam.position.addScaledVector(_aim, 0.5); cam.up.set(0, 1, 0); cam.lookAt(_v.fromArray(c.look).add(_aim)); cam.rotateZ(c.roll * mo + c.shake[2] * sh); cam.updateMatrixWorld(); }
    }
    for (const [id, e] of V.props) { if (g.props.get(id) !== e.pr) { e.obj.removeFromParent(); V.props.delete(id); } else { sync(e); if (e.obj.userData.update) safe('prop', () => e.obj.userData.update(dt, e.pr.data, e.pr)); } }
    for (const [id, o] of V.pickups) if (!g.pickups.has(id)) { o.removeFromParent(); V.pickups.delete(id); }
    for (const [id, p] of g.pickups) {
      let o = V.pickups.get(id);
      if (!o) { o = V.set?.pickup?.(p) || world.prop(p.model || p.kind, { pickup: true, tint: p.tint }); o.userData.k = o.scale.x * (p.scale || 1) * (p.again ? 0.8 : 1); o.scale.setScalar(o.userData.k); R.scene.add(o); V.pickups.set(id, o); }
      o.position.set(p.pos[0], p.pos[1] + (p.vel ? 0 : Math.sin(g.time * 3 + p.pos[0]) * 0.08), p.pos[2]); o.rotation.y = g.time * 2.5 + p.pos[2];
    }
    safe('motion', () => cast.frame?.(g, dt, rdt, V));
    safe('play view', () => V.play.update(g, dt, rdt));
    if (V.set?.update) safe('set ' + g.setId, () => V.set.update(dt, rdt, g));
    if (V.dressed?.update) safe('dress', () => V.dressed.update(dt, rdt, g));
    for (const h of V.hooks) safe('view hook', () => h(dt, rdt, g));
    safe('world', () => world.update?.(dt, rdt, cam));
    safe('fx', () => fx.update(dt, rdt, cam));
    if (V.audio) safe('audio', () => V.audio.update(rdt, { pos: c.pos, fwd: c.forward }, { scale: g.scale, g }));
    if (!noDraw) R.render({ dt, rdt, time: g.time, realTime: g.realTime, post: g.post, focus: c.focus, aperture: (c.aperture || 0) * (V.settings.dof ?? 1), cut, g, figs: V.figs, cine: !!g.cine, shot: { mode: c.mode, kind: c.kind, subject: c.star, light: c.light, look: c.look, cuts: c.cuts } });
  }
  return V;
}

function blockout({ root, def, R, world }) {
  const [x0, , z0, x1, , z1] = def.bounds || [-20, 0, -20, 20, 10, 20];
  if (!def.env?.empty && (def.terrain || def.floor !== null)) root.add(world.terrain({ bounds: [x0, z0, x1, z1], height: def.terrain, y: def.floor || 0, res: def.terrain ? 96 : 1, mat: { wood: 'planks', stone: 'cobble', grass: 'grass' }[def.floorMat] || (typeof def.floorMat === 'string' ? def.floorMat : 'grass') }));
  if (def.water != null) R.addWater({ y: def.water, kind: 'sea' });
  for (const c of def.colliders || []) {
    if (c.clip || c.tag === 'ceiling') continue; let m; const mat = R.material(c.mat === 'wood' ? 'timber' : c.mat || 'stone');
    if (c.box) { m = new THREE.Mesh(new THREE.BoxGeometry(c.box[3], c.box[4], c.box[5]), mat); m.position.set(c.box[0], c.box[1], c.box[2]); }
    else if (c.min) { m = new THREE.Mesh(new THREE.BoxGeometry(c.max[0] - c.min[0], c.max[1] - c.min[1], c.max[2] - c.min[2]), mat); m.position.set((c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, (c.min[2] + c.max[2]) / 2); }
    else if (c.cyl) { m = new THREE.Mesh(new THREE.CylinderGeometry(c.cyl[3], c.cyl[3], c.cyl[4], 16), mat); m.position.set(c.cyl[0], c.cyl[1] + c.cyl[4] / 2, c.cyl[2]); }
    else if (c.ramp) { const [x, y, z, sx, h, sz] = c.ramp; m = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.1, Math.hypot(sz, h)), mat); m.position.set(x, y + h / 2, z); m.rotation.order = 'YXZ'; m.rotation.x = -Math.atan2(h, sz); }
    if (m) { m.rotation.y = c.yaw || 0; m.castShadow = m.receiveShadow = true; root.add(m); }
  }
}

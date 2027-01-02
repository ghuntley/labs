// Mirrors the simulation into the renderer, figures, effects and audio.
import * as THREE from '../vendor/three.module.min.js';
import { createRenderer } from '../gfx/index.js';
import { createCast } from '../cast/index.js';
import { createFolk } from '../folk/index.js';
import { createBeasts } from '../beasts/index.js';
import { createAnim } from '../anim/index.js';
import { createFx } from '../fx/index.js';
import { createPlayView } from '../play/view.js';
import { who } from '../core/ids.js';
import { viewFov } from '../core/layout.js';
import { assets } from './assets.js';
import { standIn } from './standin.js';
import { createReframe, drawnEyes } from './reframe.js';

const tmp = new THREE.Vector3();

export async function createView(canvas, o = {}) {
  const R = await createRenderer(canvas, { tier: o.tier, capture: o.capture, assets, settings: o.settings });
  const [cast, folk, beasts, anim, fx] = await Promise.all([createCast(R), createFolk(R), createBeasts(R), createAnim(R), createFx(R)]);
  const libs = { cast, folk, beasts }, owner = ref => libs[who(ref).def.owner] || folk;
  const people = {
    preload: refs => Promise.all(Object.values(libs).map(l => l.preload(refs.filter(r => owner(r) === l)))),
    create(ref, p) { try { return owner(ref).create(ref, p) || standIn(ref, p); } catch (e) { fault('figure ' + ref, e); return standIn(ref, p); } },
    prop: (id, p) => beasts.prop(id, p), crowd: (n, p) => folk.crowd(n, { ...p, g: V.g, world: V.g?.world, stage: V.g?.stageId, variant: V.g?.variant }),
    ready: () => Promise.all(Object.values(libs).map(l => l.ready?.())), trim() { for (const l of Object.values(libs)) l.trim?.(); },
  };
  const faults = new Set();
  const fault = (what, e) => { const k = `${what}: ${e?.message || e}`; if (!faults.has(k)) { faults.add(k); console.error(k, e); } };
  const safe = (what, fn) => { try { return fn(); } catch (e) { fault(what, e); } };

  const V = {
    THREE, R, scene: R.scene, camera: R.camera, people, anim, fx, assets, audio: o.audio, settings: o.settings || {}, faults,
    get q() { return R.q; },
    root: null, stage: null, g: null, figs: new Map(), props: new Map(), emitters: new Map(), hooks: [], pending: new Set(), cuts: -1,
    fig: id => V.figs.get(typeof id === 'string' ? V.g?.actor(id) : id)?.fig || null,
    propObj: id => V.props.get(id)?.obj || null,
    onFrame(fn) { V.hooks.push(fn); return () => { V.hooks = V.hooks.filter(f => f !== fn); }; },
    async model(name, p = {}) { const f = (V.g?.env.models || o.models)?.[name]; if (f) return (await f())(V, p); if (fx.hasModel(name)) return fx.model(name, p); V.g?.warn(`unknown model ${name}`); return block(p); },
    held: (id, p) => V.stage?.held?.(id) || people.prop(id, p),
    preload, loadStage, clearStage, frame, resize: (w, h) => R.resize(w, h),
    sweep() { for (const a of [...V.figs.keys()]) dropFig(a); clearStage(); V.g = null; R.trim?.(); assets.trim(1); people.trim(); fx.trim?.(); },
  };
  V.play = await createPlayView(V);

  async function preload(ch) {
    const stages = (ch.stages || []).map(s => o.stages?.[s]).filter(Boolean);
    const refs = [...new Set([...(ch.cast || [])])];
    await Promise.all([people.preload(refs), anim.preload(ch.moves || []), fx.preload([...(ch.fx || []), ...(ch.models || [])]), V.play.preload(ch),
      ...stages.flatMap(s => [...(s.assets || []).filter(a => a.endsWith('.glb')).map(a => assets.gltf(a)), s.materials ? R.loadMaterials(s.materials) : null])].map(p => Promise.resolve(p).catch(e => console.warn('preload', e))));
  }
  const stash = new Map();
  const drop = e => { safe('dispose', () => e.stage?.dispose?.()); e.root.removeFromParent(); R.clearStage(e.root); };
  function clearStage(keep) {
    for (const e of V.emitters.values()) e?.stop(); V.emitters.clear(); fx.clear(); V.play.clear();
    if (V.root) {
      for (const p of V.props.values()) if (p.pr.temp) p.obj.removeFromParent();
      const e = { root: V.root, stage: V.stage, props: new Map([...V.props].filter(([, p]) => !p.pr.temp)) };
      if (keep && V.stage?.cache && R.q.level > 0) { V.root.removeFromParent(); e.token = R.stashStage?.(V.root); stash.set(V.key, e); while (stash.size > 2) { const [k, old] = stash.entries().next().value; stash.delete(k); drop(old); } }
      else drop(e);
    }
    if (!keep) { for (const e of stash.values()) drop(e); stash.clear(); }
    Object.assign(V, { root: null, stage: null, key: null, hooks: [] }); V.props.clear();
  }
  async function loadStage(g, def, p = {}) {
    const key = def.id + '/' + g.variant, keep = V.g === g && !p.reload; V.g = g;
    const hit = keep && stash.get(key); if (hit) stash.delete(key);
    clearStage(keep); V.key = key;
    if (hit) {
      V.root = hit.root; V.stage = hit.stage; R.scene.add(V.root);
      if (R.unstashStage) await R.unstashStage(hit.token, def, V.root); else { R.beginStage(def, g.variant); await R.endStage(def, V.root); }
      R.setLighting(g.lighting, g.lightOver, 0); fx.setWorld(g.world, def);
      for (const pr of g.props.values()) { const e = hit.props.get(pr.id); if (e) { Object.assign(e, { pr, rev: -1 }); V.props.set(pr.id, e); sync(e); } else await addProp(pr); }
      V.stage.resume?.(g); return;
    }
    const root = (V.root = new THREE.Group()); root.name = 'stage:' + def.id; R.scene.add(root);
    R.beginStage(def, g.variant); R.setLighting(g.lighting, g.lightOver, 0); fx.setWorld(g.world, def);
    const ctx = { V, R, THREE, root, def, variant: g.variant, g, q: R.q, opts: p };
    let S = {};
    try { if (def.view) S = (await (await def.view()).build(ctx)) || {}; else greybox(ctx); }
    catch (e) { if (V.root !== root) return; console.error(e); g.warn(`stage ${def.id} view failed: ${e.message}`); root.clear(); greybox(ctx); S = {}; }
    // The player left while this stage was loading.
    if (V.root !== root) { safe('dispose', () => S.dispose?.()); return; }
    V.stage = S;
    await Promise.all([...g.props.values()].map(addProp));
    if (V.root !== root) return;
    await R.endStage(def, root);
  }
  async function addProp(pr) {
    const home = V.root; let obj; if (!home) return;
    try {
      obj = await (V.stage?.props?.[pr.id] || V.stage?.prop?.(pr) || home.getObjectByName('prop_' + pr.id));
      if (!obj && pr.model) obj = await V.model(pr.model, pr);
      if (!obj && pr.glb) obj = await R.model(pr.glb);
    } catch (e) { fault('prop ' + pr.id, e); V.g?.warn(`prop ${pr.id} failed: ${e.message}`); }
    if (V.root !== home) return;
    if (!obj) { if (pr.invisible || (V.stage?.noBlocks && !pr.temp)) return; obj = block(pr); }
    if (!obj.parent) home.add(obj);
    const e = { obj, pr, broken: false, base: obj.scale.x }; V.props.set(pr.id, e); sync(e);
  }
  function sync(e) {
    const { obj, pr } = e;
    if (!obj.userData.fixed) { obj.position.fromArray(pr.pos); obj.rotation.set(pr.rot[0], pr.rot[1], pr.rot[2], 'YXZ'); if (pr.scale !== 1 || e.scaled) { obj.scale.setScalar(e.base * pr.scale); e.scaled = true; } }
    if (pr.broken && !e.broken) { e.broken = true; if (!V.stage?.onSmash?.(pr, obj, e.how)) fx.shatter(obj, { surface: pr.surface, ...e.how }); }
    else if (!pr.broken && e.broken) { e.broken = false; fx.restore?.(obj); V.stage?.onRestore?.(pr, obj); }
    if (!pr.broken) obj.visible = pr.visible;
    if (e.rev !== pr.rev || e.state !== pr.state) { e.rev = pr.rev; e.state = pr.state; V.stage?.onProp?.(pr, obj); obj.userData.set?.(pr.state, pr); }
  }
  function dropFig(a) { const f = V.figs.get(a); if (!f) return; safe('drop', () => { f.an?.dispose(); f.fig.dispose(); }); V.figs.delete(a); }
  function figFor(a) {
    let f = V.figs.get(a); const ref = `${a.char}:${a.look}`;
    if (f && f.ref !== ref) { dropFig(a); f = null; }
    if (!f) {
      const fig = people.create(ref, { seed: a.seed, hero: a === V.g.player }); R.scene.add(fig.root);
      let an = null; if (!fig.animate) an = safe('anim bind', () => anim.bind(fig, a));
      f = { fig, an, ref, held: {}, fx: {}, warped: a.warped }; V.figs.set(a, f);
    }
    return f;
  }
  function handle(e, g) {
    const A = V.audio;
    switch (e.type) {
      case 'light': R.setLighting(e.id, e.over, e.dur); break;
      case 'fx': { const p = e.o.actor ? { ...e.o, fig: V.fig(e.o.actor) } : e.o; if (!V.stage?.onFx?.(e.name, p)) fx.spawn(e.name, p); break; }
      case 'emit': V.emitters.get(e.id)?.stop(); V.emitters.set(e.id, fx.emit(e.name, e.o)); break;
      case 'emitSet': V.emitters.get(e.id)?.set(e.o); break;
      case 'unemit': V.emitters.get(e.id)?.stop(); V.emitters.delete(e.id); break;
      case 'smash': { const p = V.props.get(e.prop.id); if (p) p.how = { dir: e.dir, point: e.point, force: e.force }; break; }
      case 'prop': { V.props.get(e.prop.id)?.obj.removeFromParent(); if (V.root) { const p = addProp(e.prop).finally(() => V.pending.delete(p)); V.pending.add(p); } break; }
      case 'view': { const r = e.fn(V, g); if (typeof r === 'function') V.hooks.push(r); else if (r?.then) { const gen = g.gen, p = r.then(f => { if (typeof f === 'function' && gen === g.gen) V.hooks.push(f); }, err => fault('view', err)).finally(() => V.pending.delete(p)); V.pending.add(p); } break; }
      case 'hook': V.stage?.hooks?.[e.name]?.(e.args, V); break;
      case 'clear': V.hooks = []; fx.clear(); V.play.clear(); break;
      case 'sound': A?.sound(e.name, e.o); break;
      case 'music': A?.music(e.id, e); break;
      case 'intensity': A?.intensity(e.level); break;
      case 'ambience': A?.ambience(e.id, e); break;
      case 'line': A?.say(e.chapter, e.line); break;
      case 'lineEnd': case 'hush': A?.hush(e.line); break;
    }
    V.play.event(e, g);
  }
  const reframe = createReframe();
  const ground = (x, y, z) => V.g.world.ground(x, y, z)?.y ?? y;
  function drawFig(a, g, dt, ctx) {
    const f = figFor(a), fig = f.fig; fig.root.visible = a.visible; if (!a.visible) return;
    fig.root.position.fromArray(a.pos); fig.root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
    if (a.size !== (f.size || 1)) { f.size = a.size; fig.root.scale.setScalar(a.size); }
    // Riders follow the mount's real socket.
    if (a.mount && typeof a.mount.seat === 'string') { const m = V.figs.get(a.mount.on)?.fig; const s = m?.socket?.(a.mount.seat); if (s && !m.root.userData.noSeat) { m.root.updateMatrixWorld(true); s.getWorldPosition(fig.root.position); fig.root.position.y += a.data.lift || 0; } }
    if (f.warped !== a.warped) { f.warped = a.warped; f.an?.reset(); fig.reset?.(); }
    for (const s in f.held) if (f.held[s].id !== a.held[s]) { f.held[s].obj?.removeFromParent(); delete f.held[s]; }
    for (const s in a.held) if (!f.held[s]) { const obj = V.held(a.held[s], { char: a.char, look: a.look, height: fig.height || a.height, socket: s }); if (obj) fig.attach(s, obj); f.held[s] = { id: a.held[s], obj }; }
    for (const k in f.fx) if (!(k in a.fx)) { fig.effect(k, 0); delete f.fx[k]; }
    for (const k in a.fx) if (f.fx[k] !== a.fx[k]) { f.fx[k] = a.fx[k]; fig.effect(k, a.fx[k]); }
    const d = dt * a.timeScale; ctx.held = f.held; ctx.dist = R.camera.position.distanceTo(fig.root.position);
    if (fig.animate) fig.animate(d, a, ctx); else f.an?.update(d, a, ctx);
    fig.update(d, ctx);
  }
  function frame(g, dt, rdt, skipDraw) {
    V.g = g;
    for (const e of g.drain()) safe('event ' + e.type, () => handle(e, g));
    if (g.loading) return;
    const c = g.cam, cam = R.camera, sh = V.settings.shake ?? 1, mo = V.settings.motion ?? 1;
    cam.position.set(c.pos[0] + c.shake[0] * sh, c.pos[1] + c.shake[1] * sh, c.pos[2]); cam.up.set(0, 1, 0); cam.lookAt(tmp.fromArray(c.look)); cam.rotateZ(c.roll * mo + c.shake[2] * sh);
    const fov = viewFov(c.fov, cam.aspect), near = Math.min(0.3, Math.max(0.02, c.focus * 0.02));
    if (V.refov || Math.abs(cam.fov - fov) > 1e-3 || Math.abs(cam.near - near) > near * 0.3) { V.refov = false; cam.fov = fov; cam.near = near; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    const cut = c.cuts !== V.cuts; if (!skipDraw) V.cuts = c.cuts;
    for (const a of [...V.figs.keys()]) if (a.gone || (g.actors.get(a.id) !== a && g.peers.get(a.id) !== a)) dropFig(a);
    const ctx = { ground, camera: cam, world: g.world, g, wind: g.stageDef?.env?.wind };
    const all = [...g.actors.values(), ...g.peers.values()];
    for (const a of all) if (!a.mount) safe('figure ' + a.char, () => drawFig(a, g, dt, ctx));
    for (const a of all) if (a.mount) safe('figure ' + a.char, () => drawFig(a, g, dt, ctx));
    let focus = c.focus;
    if (!c.lensed) focus = safe('reframe', () => reframe(V, g, rdt, cut)) ?? c.focus;
    // A close shot of a rider follows the seat as drawn.
    const sub = c.mode === 'shot' && c.shotState?.subject, sf = sub?.mount && c.focus < sub.height * 6 && V.figs.get(sub);
    if (sf && (!drawnEyes(sf) || !c.shotState.faces?.list.length)) { const p = sf.fig.root.position; cam.position.x += p.x - sub.pos[0]; cam.position.y += p.y - sub.pos[1]; cam.position.z += p.z - sub.pos[2]; cam.updateMatrixWorld(); }
    for (const [id, e] of V.props) { if (g.props.get(id) !== e.pr) { e.obj.removeFromParent(); V.props.delete(id); continue; } sync(e); if (e.obj.userData.update) safe('prop ' + id, () => e.obj.userData.update(dt, e.pr.data, e.pr)); }
    safe('play view', () => V.play.update(g, dt, rdt));
    if (V.stage?.update) safe('stage ' + g.stageId, () => V.stage.update(dt, rdt, g));
    for (const h of V.hooks) safe('view hook', () => h(dt, rdt, g));
    safe('fx', () => fx.update(dt, rdt, cam));
    if (V.audio) safe('audio', () => V.audio.update(rdt, { pos: c.pos, fwd: c.forward }, { scale: g.timeScale, g }));
    if (!skipDraw) R.render({ dt, rdt, time: g.time, clock: g.clock, post: g.post, focus, blur: (c.blur || 0) * (V.settings.dof ?? 1), cut, g, figs: V.figs });
  }
  return V;
}

const SURF = { grass: 'grass', mud: 'mud', dirt: 'dirt', wood: 'wood_worn', stone: 'flagstone', carpet: 'carpet_red', fabric: 'velvet', sand: 'sand', snow: 'snow', metal: 'iron' };
function greybox({ V, R, root, def }) {
  const [x0, , z0, x1, , z1] = def.bounds || [-30, 0, -30, 30, 10, 30], mat = s => R.material(SURF[s] || s || 'stone_wall');
  if (def.terrain) root.add(R.terrain({ bounds: [x0, z0, x1, z1], height: def.terrain, material: SURF[def.surface] || 'grass' }));
  else if (def.floor !== null) { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), mat(def.surface || 'grass')); m.position.set((x0 + x1) / 2, def.floor || 0, (z0 + z1) / 2); m.receiveShadow = true; root.add(m); }
  for (const s of V.g.world.solids) {
    if (s.def.hidden || s.tag === 'ceiling' || s.gone || String(s.id).startsWith('prop:')) continue;
    const h = s.y1 - s.y0; let m;
    if (s.kind === 'cyl') m = new THREE.Mesh(new THREE.CylinderGeometry(s.r, s.r, h, 20), mat(s.surface));
    else if (s.kind === 'ramp') { m = new THREE.Mesh(new THREE.BoxGeometry(s.hx * 2, 0.1, Math.hypot(s.hz * 2, h)), mat(s.surface)); m.rotation.order = 'YXZ'; m.rotation.x = -Math.atan2(h, s.hz * 2); }
    else m = new THREE.Mesh(new THREE.BoxGeometry(s.hx * 2, h, s.hz * 2), mat(s.surface === 'stone' ? 'stone_wall' : s.surface));
    m.position.set(s.x, s.y0 + h / 2, s.z); m.rotation.y = s.yaw; m.castShadow = m.receiveShadow = true; root.add(m);
  }
}
function block(p) {
  const g = new THREE.Group(), [x, y, z] = p.size3 || (Array.isArray(p.size) ? p.size : [0.6, 0.6, 0.6]);
  const m = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.8 })); m.position.y = y / 2; m.castShadow = m.receiveShadow = true; g.add(m); return g;
}

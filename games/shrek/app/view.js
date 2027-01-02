// Draws the simulation: sets, figures, props, effects and sound.
import * as THREE from '../vendor/three.module.min.js';
import { createRenderer } from '../gfx/index.js';
import { createNature } from '../nature/index.js';
import { createFx } from '../fx/index.js';
import { createAnimator } from '../anim/index.js';
import { createPlayView } from '../play/view.js';
import { createCast } from './cast.js';
import { sightOf } from './sight.js';
import { assets } from './assets.js';
import { viewFov } from '../engine/layout.js';
import { TUNE } from '../engine/tune.js';

export async function createView(canvas, o = {}) {
  const R = await createRenderer(canvas, { tier: o.tier, capture: o.capture, assets, settings: o.settings });
  const [cast, anim, fx, nature] = await Promise.all([createCast(R), createAnimator(R), createFx(R), createNature(R)]);
  const look = new THREE.Vector3(), tmp = new THREE.Vector3(), faults = new Set();
  const guard = (what, fn) => { try { return fn(); } catch (e) { const k = `${what}: ${e?.message || e}`; if (!faults.has(k)) { faults.add(k); V.faults.push(k); console.error(what, e); } } };

  const V = {
    THREE, R, scene: R.scene, camera: R.camera, cast, anim, fx, nature, assets, audio: o.audio, settings: o.settings || {},
    get q() { return R.q; },
    g: null, root: null, set: null, dressed: null, figures: new Map(), props: new Map(), emitters: new Map(), painters: [], pending: new Set(), faults: [], cuts: -1,
    figure: id => V.figures.get(typeof id === 'string' ? V.g?.actor(id) : id)?.fig || null,
    propObject: id => V.props.get(id)?.obj || null,
    async model(name, p = {}) {
      const f = o.models?.[name]; if (f) return (await f())(V, p);
      return (await nature.prop(name, p)) || cast.prop(name) || box(p);
    },
    onFrame(fn) { V.painters.push(fn); return () => { V.painters = V.painters.filter(x => x !== fn); }; },
    preload, load, clear, frame, resize: (w, h) => R.resize(w, h),
    sweep() { clear(); R.trim?.(); cast.trim(); fx.trim?.(); nature.trim?.(); assets.trim(R.q.level > 2 ? 2 : 1); },
  };
  V.play = await createPlayView(V);
  const track = p => { const q = Promise.resolve(p).catch(e => console.error(e)).finally(() => V.pending.delete(q)); V.pending.add(q); return q; };

  async function preload(ch) {
    const files = (ch.sets || []).flatMap(s => o.sets?.[s]?.assets || []);
    await Promise.all([cast.preload(ch.cast || []), anim.preload?.(ch.clips || []), fx.preload?.(ch.fx || []), nature.preload?.(ch), ...files.map(f => (f.endsWith('.glb') ? assets.gltf(f) : assets.prefetch(f)))].map(p => Promise.resolve(p).catch(e => console.warn('preload', e))));
  }
  function dropFigure(a) { const f = V.figures.get(a); if (!f) return; guard('figure', () => { f.an.dispose(); f.fig.dispose(); }); V.figures.delete(a); }
  function stopEmitters() { for (const e of V.emitters.values()) guard('fx', () => e.h.stop()); V.emitters.clear(); }
  function clear() {
    for (const a of [...V.figures.keys()]) dropFigure(a);
    stopEmitters(); fx.clearSet ? fx.clearSet() : fx.clear(); V.play.clear();
    V.era = (V.era || 0) + 1; for (const fn of V.painters) guard('paint', () => fn.end?.());
    if (V.root) { guard('set', () => V.set?.dispose?.()); guard('nature', () => V.dressed?.dispose?.()); V.root.removeFromParent(); R.clearSet(V.root); }
    Object.assign(V, { root: null, set: null, dressed: null, painters: [] }); V.props.clear();
  }
  async function load(g, def) {
    clear(); V.g = g;
    const root = V.root = new THREE.Group(); root.name = def.id; R.scene.add(root);
    R.beginSet(def, g.variant); R.setLight(g.lightId, g.lightOver, 0); fx.setWorld(g.world, def);
    const ctx = { V, R, THREE, root, def, variant: g.variant, g, q: R.q, world: g.world, nature, fx, cast };
    let S = {};
    try { if (def.view) S = (await (await def.view()).build(ctx)) || {}; else greybox(ctx); }
    catch (e) { console.error(e); g.warn(`set ${def.id} failed to build: ${e.message}`); root.clear(); greybox(ctx); S = {}; }
    if (V.root !== root) { guard('set', () => S.dispose?.()); return; }
    V.set = S;
    if (def.view && def.sight !== false && R.q.level > 0) guard('sight', () => {
      const W = g.world, s = sightOf(root, W, { coarse: R.q.level < 3 });
      const go = () => { if (V.root !== root) return; if (s.work(o.capture ? 1e9 : 6)) { if (s.size) W.sight = s; } else setTimeout(go, 16); }; go();
    });
    try { const D = await nature.dress(ctx, S); if (V.root !== root) { guard('nature', () => D?.dispose?.()); return; } V.dressed = D; guard('trunks', () => g.world.screen(trunks(D))); } catch (e) { console.error(e); g.warn(`nature in ${def.id}: ${e.message}`); }
    await Promise.all([...g.props.values()].map(addProp));
    if (V.root === root) await R.endSet(def, root);
  }
  async function addProp(p) {
    const home = V.root, e = { p, obj: null }; V.props.set(p.id, e);
    let obj;
    try {
      obj = await (V.set?.props?.[p.id] || V.set?.prop?.(p) || home.getObjectByName('prop_' + p.id));
      if (!obj && p.model) obj = await V.model(p.model, p);
      if (!obj && p.glb) obj = await R.model(p.glb);
    } catch (err) { console.error(err); V.g?.warn(`prop ${p.id}: ${err.message}`); }
    if (V.root !== home || V.props.get(p.id) !== e) return;
    if (!obj) { if (!p.temp && V.set?.hideMissing) return; obj = box(p); }
    if (!obj.parent) home.add(obj);
    e.obj = obj; e.base = obj.scale.x; sync(e);
  }
  function sync(e) {
    const { p, obj } = e; if (!obj) return;
    if (!obj.userData.fixed) { obj.position.fromArray(p.pos); obj.rotation.set(p.rot[0], p.rot[1], p.rot[2], 'YXZ'); obj.scale.setScalar(e.base * p.scale); }
    if (p.broken && !e.broken) { e.broken = true; if (!V.set?.onSmash?.(p, obj, p.how || {})) fx.shatter(obj, { surface: p.surface, ...p.how }); }
    else if (!p.broken && e.broken) { e.broken = false; fx.restore?.(obj); V.set?.onRestore?.(p, obj); }
    if (!p.broken) obj.visible = p.visible;
    if (e.rev !== p.rev || e.state !== p.state) { e.rev = p.rev; e.state = p.state; guard('prop', () => { V.set?.onProp?.(p, obj); obj.userData.set?.(p.state, p); }); }
  }
  function figureFor(a) {
    let f = V.figures.get(a);
    if (f && f.costume !== a.costume) { dropFigure(a); f = null; }
    if (!f) { const fig = cast.create(`${a.who}:${a.costume}`, { seed: a.seed, hero: a === V.g.player }); R.scene.add(fig.root); V.figures.set(a, f = { fig, an: anim.bind(fig, a), costume: a.costume, held: {}, fx: {}, warps: a.warps }); }
    return f;
  }
  function heldObject(f, slot, id) {
    const h = f.held[slot] = { id, obj: null }, put = obj => { if (!obj) return; if (f.held[slot] !== h) return; h.obj = obj; f.fig.attach(slot, obj); };
    const own = V.set?.held?.(id) || (!o.models?.[id] && cast.prop(id));
    if (own) put(own); else track(V.model(id, { size: [0.15, 0.15, 0.15], held: true }).then(put));
  }
  function onEvent(e, g) {
    const A = V.audio;
    switch (e.type) {
      case 'light': R.setLight(e.id, e.over, e.dur); break;
      case 'fx': { const p = e.o.actor ? { ...e.o, figure: V.figure(e.o.actor) } : e.o; if (!V.set?.onFx?.(e.name, p)) fx.spawn(e.name, p); break; }
      case 'emit': { const src = g.emitters.get(e.id); if (!src) break; const p = e.o.actor ? { ...e.o, figure: V.figure(e.o.actor) } : e.o; V.emitters.set(e.id, { h: V.set?.onEmit?.(e.name, p) || fx.emit(e.name, p), src }); break; }
      case 'reemit': V.emitters.get(e.id)?.h.set(e.o); break;
      case 'unemit': V.emitters.get(e.id)?.h.stop(); V.emitters.delete(e.id); break;
      case 'paint': { const r = e.fn(V, g), era = V.era; if (typeof r === 'function') V.painters.push(r); else if (r?.then) track(r.then(fn => { if (typeof fn !== 'function') return; if (era === V.era) V.painters.push(fn); else guard('paint', () => fn.end?.()); })); break; }
      case 'cue': V.set?.hooks?.[e.name]?.(e.args, V); break;
      case 'clear': V.era = (V.era || 0) + 1; for (const fn of V.painters) guard('paint', () => fn.end?.()); V.painters = []; fx.clear(); V.play.clear(); break;
      case 'sound': A?.sound(e.name, e.o); break;
      case 'music': A?.music(e.id, e); break;
      case 'energy': A?.energy(e.v); break;
      case 'ambience': A?.ambience(e.id); break;
      case 'line': A?.say(e.chapter, e.line); break;
      case 'lineEnd': case 'hush': A?.hush(e.line); break;
    }
    V.play.event(e, g);
  }
  const ground = (x, y, z) => V.g.world.ground(x, y, z)?.y ?? y;
  function drawActor(a, dt, ctx) {
    const f = figureFor(a), fig = f.fig;
    fig.root.visible = a.visible; if (!a.visible) return;
    fig.root.position.fromArray(a.pos); fig.root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ'); fig.root.scale.setScalar(a.size * (a.k || 1));
    if (a.mount?.socket && a.mount.snap !== false) { const c = V.figures.get(a.mount.on); if (c && (c.fig.hasSocket?.(a.mount.socket) || (c.fig.bones?.hips && !c.fig.animate && /^(shoulder|back|chest|head|hand[LR])$/.test(a.mount.socket)))) fig.root.position.copy(c.fig.socket(a.mount.socket).getWorldPosition(tmp));
      if (a.mount.socket === 'shoulder' && c.fig.girth > 0.5) { const k = c.fig.girth * a.mount.on.h * 0.06; fig.root.position.x -= Math.cos(a.mount.on.yaw) * k; fig.root.position.z += Math.sin(a.mount.on.yaw) * k; } }
    if (a.mount && !f.hung) { f.hung = true; const sk = fig.motion2?.skirt; if (sk) { const st = sk.step.bind(sk); sk.step = (h, s, w, n, fl) => st(h, s, w, n, a.mount ? a.mount.on.pos[1] : fl); } }
    if (f.warps !== a.warps) { f.warps = a.warps; f.an.reset(); fig.teleport?.(); }
    for (const s in f.held) if (f.held[s].id !== a.held[s]) { f.held[s].obj?.removeFromParent(); delete f.held[s]; }
    for (const s in a.held) if (!f.held[s]) heldObject(f, s, a.held[s]);
    for (const k in f.fx) if (!(k in a.effects)) { fig.setFx(k, 0); delete f.fx[k]; }
    for (const k in a.effects) if (f.fx[k] !== a.effects[k]) { f.fx[k] = a.effects[k]; fig.setFx(k, a.effects[k]); }
    const d = dt * a.rate; ctx.held = f.held; ctx.dist = R.camera.position.distanceTo(fig.root.position); ctx.actor = a;
    f.an.update(d, a, ctx); fig.update(d, ctx);
  }
  function frame(g, dt, rdt, skipDraw) {
    V.g = g;
    if (g.loading) return;
    for (const e of g.drain()) { if ((e.type === 'emit' || e.type === 'fx') && e.o.actor && !e.o.actor.gone) guard('actor ' + e.o.actor.who, () => figureFor(e.o.actor)); guard(e.type, () => onEvent(e, g)); }
    const c = g.cam, cam = R.camera, sh = V.settings.shake ?? 1, mo = V.settings.motion ?? 1;
    cam.position.set(c.pos[0] + c.shake[0] * sh, c.pos[1] + c.shake[1] * sh, c.pos[2]); cam.up.set(0, 1, 0); cam.lookAt(look.fromArray(c.look)); cam.rotateZ(c.roll * mo + c.shake[2] * sh);
    const fov = viewFov(c.fov, cam.aspect); if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); }
    const near = clampN(c.focus * 0.02); if (Math.abs(cam.near - near) / cam.near > 0.3) { cam.near = near; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    const cut = c.cuts !== V.cuts; if (!skipDraw) V.cuts = c.cuts;
    for (const a of V.figures.keys()) if (a.gone) dropFigure(a);
    const ctx = { ground, camera: cam, g, world: g.world, wind: g.set?.env?.wind };
    const all = [...g.actors.values(), ...g.guests.values()];
    for (const a of all) if (!a.mount) guard('actor ' + a.who, () => drawActor(a, dt, ctx));
    for (const a of all) if (a.mount) guard('actor ' + a.who, () => drawActor(a, dt, ctx));
    for (const [id, e] of V.props) { if (g.props.get(id) !== e.p) { e.obj?.removeFromParent(); V.props.delete(id); } else { sync(e); if (e.obj?.userData.update) guard('prop', () => e.obj.userData.update(dt, e.p)); } }
    if (V.root) for (const p of g.props.values()) if (!V.props.has(p.id)) track(addProp(p));
    for (const { h, src } of V.emitters.values()) { const a = src.o.actor; if (a && !src.o.free) { const p = src.o.socket && V.figure(a)?.socket(src.o.socket); const pos = p ? p.getWorldPosition(tmp).toArray() : [a.pos[0], a.pos[1] + (src.o.up || 0), a.pos[2]]; guard('fx', () => h.set({ ...src.o, pos, figure: V.figure(a) })); } }
    guard('play', () => V.play.update(g, dt, rdt));
    if (V.set?.update) guard('set ' + g.setId, () => V.set.update(dt, g, rdt));
    if (V.dressed?.update) guard('nature', () => V.dressed.update(dt, g));
    guard('nature', () => nature.update?.(dt, g));
    for (const fn of V.painters) guard('paint', () => fn(dt, g));
    guard('fx', () => fx.update(dt, rdt, cam));
    if (V.audio) guard('audio', () => V.audio.update(rdt, { pos: c.pos, fwd: c.forward }, { speed: g.speedNow, g }));
    if (!skipDraw) R.render({ dt, rdt: V.frameDt ?? rdt, time: g.time, clock: g.clock, post: g.post, focus: c.focus, blur: (g.ui.game && !g.cine ? Math.min(c.blur || 0, TUNE.playBlur) : c.blur || 0) * (V.settings.dof ?? 1), cut, g, figures: V.figures });
  }
  return V;
}
// Trunks and boulders have no colliders, but the camera should still look round them.
const girths = new Map();
function trunks(D) {
  const out = [], cells = new Set();
  for (const S of D?.grove?.sets?.values?.() || []) {
    // Tall crops and bushes: one coarse post per patch.
    if (/^(sunflowers|corn|wheat|bush|bush_red|bush_flower|hedge|bramble|reeds|cattail)$/.test(S.k)) {
      for (const it of S.items) { const h = S.h * it.s, k = Math.floor(it.x / 1.5) + ',' + Math.floor(it.z / 1.5); if (h < 1 || cells.has(k)) continue; cells.add(k); out.push([it.x, it.y, it.z, 0.7, h * 0.9]); }
      continue;
    }
    if (S.o?.far || !(S.tree || /^(boulder|spire|slab|stump)$/.test(S.k)) || S.k === 'sapling') continue;
    const key = S.k + S.v; let G = girths.get(key);
    if (!G) {
      const rs = [], lo = S.tree ? 0.8 : S.h * 0.2, hi = S.tree ? 2.6 : S.h * 0.7;
      for (const im of S.lods?.[S.minL] || []) {
        if (im.userData.giWeight < 1) continue;
        const P = im.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > lo && y < hi) rs.push(Math.hypot(P.getX(i), P.getZ(i))); }
      }
      rs.sort((a, b) => a - b);
      girths.set(key, G = { r: Math.min(S.tree ? 2 : 3, rs.length ? rs[Math.floor(rs.length * 0.6)] : 0.4), h: S.tree ? Math.min(S.h, 12) : S.h });
    }
    for (const it of S.items) if (G.r * it.s > 0.15) out.push([it.x, it.y, it.z, G.r * it.s, G.h * it.s]);
  }
  return out;
}
const clampN = v => Math.min(0.5, Math.max(0.01, v));

function box(p) { const [x, y, z] = p.size || [0.5, 0.5, 0.5], g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), new THREE.MeshStandardMaterial({ color: p.color ?? 0x9a7a58, roughness: 0.8 })); m.position.y = y / 2; m.castShadow = m.receiveShadow = true; g.add(m); return g; }
function greybox({ root, def, R }) {
  const b = def.bounds || [-40, 0, -40, 40, 10, 40];
  if (!def.terrain && def.floor !== null) { const m = new THREE.Mesh(new THREE.PlaneGeometry(b[3] - b[0], b[5] - b[2]).rotateX(-Math.PI / 2), R.material({ grass: 'grass', dirt: 'dirt', wood: 'wood_plank', stone: 'flagstone', mud: 'mud' }[def.surface] || 'grass')); m.position.set((b[0] + b[3]) / 2, def.floor || 0, (b[2] + b[5]) / 2); m.receiveShadow = true; root.add(m); }
  for (const c of def.colliders || []) {
    if (c.ghost || c.tag === 'ceiling') continue;
    const mat = R.material(c.mat || (c.surface === 'wood' ? 'wood_plank' : 'stone_wall')); let m;
    if (c.box) { m = new THREE.Mesh(new THREE.BoxGeometry(c.box[3], c.box[4], c.box[5]), mat); m.position.set(c.box[0], c.box[1], c.box[2]); }
    else if (c.min) { m = new THREE.Mesh(new THREE.BoxGeometry(c.max[0] - c.min[0], c.max[1] - c.min[1], c.max[2] - c.min[2]), mat); m.position.set((c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, (c.min[2] + c.max[2]) / 2); }
    else if (c.cyl) { m = new THREE.Mesh(new THREE.CylinderGeometry(c.cyl[3], c.cyl[3], c.cyl[4], 16), mat); m.position.set(c.cyl[0], c.cyl[1] + c.cyl[4] / 2, c.cyl[2]); }
    else if (c.ramp) { const [x, y, z, sx, h, sz] = c.ramp; m = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.2, Math.hypot(sz, h)), mat); m.position.set(x, y + h / 2, z); m.rotation.order = 'YXZ'; m.rotation.x = -Math.atan2(h, sz); }
    m.rotation.y = c.yaw || 0; m.castShadow = m.receiveShadow = true; root.add(m);
  }
}

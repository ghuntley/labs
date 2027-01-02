// Effects and cosmetic physics. See README.md for the full interface.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';
import { makeRng, vec, unit, color, clamp, sub, dist, add, surfaceOf, hashStr, SURF } from './util.js';
import { Collide } from './collide.js';
import { SceneGrab } from './grab.js';
import { Lighting } from './light.js';
import { loadGrade } from './grade.js';
import { Exposure } from './exposure.js';
import { loadTextures } from './textures.js';
import { Volumes, Sprites } from './particles.js';
import { Distortion } from './distort.js';
import { Ribbons } from './ribbons.js';
import { Bolts } from './bolts.js';
import { Screen } from './screen.js';
import { Debris } from './debris.js';
import { Physics } from './physics.js';
import { Destruction } from './destruct.js';
import { Decals } from './decals.js';
import { Bullets } from './bullets.js';
import { Blobs } from './blobs.js';
import { codeRain, CODE_GLSL } from './code.js';
import { reflective, syncRefl } from './materials.js';
import { kit } from './kit.js';
import { effects } from './effects.js';
import { blasts } from './blasts.js';
import { signature } from './signature.js';
import { emitters } from './emitters.js';
import { rope, cloth } from './soft.js';
import * as surfaces from './surfaces.js';
import { gpuCaps } from './compat.js';
import { FireVolumes } from './volume.js';
import { Wreck, MASONRY } from './wreck.js';

export { TUNE, CODE_GLSL };

// Where an effect attaches when only an actor is given.
const AT_FEET = new Set(['land_dust', 'footstep', 'ground_crack', 'dust', 'shockwave', 'splash', 'ripple', 'jack_in', 'jack_out', 'agent_morph', 'smoke_puff', 'debris', 'explosion']);
const NO_POS = new Set(['glitch', 'flash', 'jack_in', 'jack_out', 'emp', 'lightning', 'sonic_boom']);
const ALIAS = { smoke: 'smoke_puff', steam: 'steam_puff', explode: 'explosion', glass: 'glass_shatter', shatter: 'glass_shatter', spark: 'sparks', muzzle_flash: 'muzzle', casing: 'shell', zap: 'electric', shock: 'electric', morph: 'agent_morph', teleport: 'jack_in', crack: 'ground_crack', wave: 'shockwave', rings: 'sound_rings', boom: 'sonic_boom', dejavu: 'glitch', bullet_impact: 'impact', heavy: 'hit_heavy', land: 'land_dust', step: 'footstep' };

export async function createFx(R) {
  const group = new THREE.Group(); group.name = 'fx'; group.userData.character = false; group.userData.noGI = true; R.scene.add(group);
  const q = R.q || {};
  const caps = gpuCaps(R);
  const [tex, grade] = await Promise.all([loadTextures(R, caps), loadGrade(R)]);
  const ctx = {
    R, caps, group, tex, rng: makeRng(1999), col: new Collide(), grab: new SceneGrab(R), light: new Lighting(R),
    qp: 1, qd: 1, fill: 1, detail: q.detail ?? 3,
    time: 0, realTime: 0, timeScale: 1, frame: 0, wind: [0, 0, 0], wet: 0, rain: 0,
    cam: R.camera, camPos: [0, 1.6, 5], camFwd: [0, 0, -1], g: null,
    uTime: { value: 0 }, uPx: { value: 0.001 }, uAspect: { value: 16 / 9 }, uMotion: { value: 1 }, uGlint: { value: new THREE.Vector3(1, 1, 1) },
    reflMats: new Set(), tasks: [], tracked: new Set(), freezeBudget: 6, building: false, setRoot: null, stashed: new Map(),
  };
  // Lighter tiers thin particles out less than linearly, and each remaining puff carries more body.
  const setQuality = Q => {
    const p = Q.particles ?? 1, d = Q.debris ?? 1, curve = v => (v < 1 && v > 0 ? v ** TUNE.lowTierCountCurve : v);
    ctx.q = Q; ctx.qp = curve(p); ctx.qd = curve(d); ctx.detail = Q.detail ?? ctx.detail;
    ctx.fill = ctx.qp < 1 ? 1 + (1 / Math.max(ctx.qp, 0.3) - 1) * TUNE.lowTierPuffFill : 1;
    ctx.grab.allowDepth = ctx.detail >= 1; ctx.grab.allowColor = ctx.detail >= 1;
  };
  setQuality(q);
  ctx.light.skip = group; ctx.light.col = ctx.col; ctx.light.grade = grade;
  ctx.exposure = new Exposure(ctx); ctx.light.meter = ctx.exposure;
  const cap = (n, k, min) => Math.max(min, Math.round(n * clamp(k, 0.25, 1.5)));
  ctx.on = k => TUNE.enable[k] !== false;
  // Whether refraction is available. Without it, pressure effects draw a visible stand-in.
  ctx.refracts = () => ctx.detail >= 1 && ctx.on('distortion') && !(ctx.grab.failed);
  ctx.reflective = (m, k) => reflective(ctx, m, k);

  // ------------------------------------------------------------ context helpers
  const view = () => (typeof window !== 'undefined' && window.__MX__?.V?.R === R ? window.__MX__.V : null);
  const game = () => ctx.g || view()?.g || null;
  ctx.game = game; ctx.view = view; ctx.setView = () => view()?.set || null;
  ctx.floorAt = (x, y, z) => ctx.col.ground(x, y, z, 0.05);
  ctx.floorOr = p => { const f = ctx.col.ground(p[0], p[1], p[2], 0.3); return isFinite(f) ? f : p[1]; };
  ctx.camDist = p => dist(p, ctx.camPos);
  // Very short flashes would hang for seconds in deep slow motion; bound their real duration.
  ctx.flashLife = s => (ctx.timeScale < 0.5 ? Math.max(s * 0.15, Math.min(s, s * 6 * ctx.timeScale)) : s);

  const marks = [], gates = new Map();
  ctx.mark = (k, p) => { marks.push({ k, p: [p[0], p[1], p[2]], f: ctx.frame }); if (marks.length > 64) marks.shift(); };
  ctx.seen = (k, p, r = 0.05) => marks.some(m => m.k === k && ctx.frame - m.f <= 1 && dist(m.p, p) < r);
  // True while a staged blaze fills this spot.
  ctx.blaze = null;
  ctx.blazing = p => !!ctx.blaze && ctx.time < ctx.blaze.until && dist(ctx.blaze.p, p) < ctx.blaze.r;
  ctx.dup = (k, p, r) => { if (ctx.seen(k, p, r)) return true; ctx.mark(k, p); return false; };
  ctx.throttle = (k, s) => { const t = gates.get(k) ?? -1e9; if (ctx.realTime - t < s && ctx.realTime >= t) return false; gates.set(k, ctx.realTime); return true; };
  let heat = 0;
  ctx.crowd = () => { heat += 1; return clamp(1.25 - heat / 30, 0.35, 1); };
  // Dust hangs for seconds, so it builds up under fire. Each new cloud gets thinner as the air fills.
  let haze = 0;
  ctx.haze = (w = 1) => { haze += w; return clamp(1 / (1 + Math.max(0, haze - 3) / TUNE.dustBuildup), 0.4, 1); };

  // fn(dt, t) runs every frame until it returns true or dur elapses; end() always runs once.
  ctx.task = (dur, fn, end) => { const t = { t: 0, dur, fn, end, done: false }; ctx.tasks.push(t); t.stop = () => finish(t); return t; };
  const finish = t => { if (t.done) return; t.done = true; try { t.end?.(); } catch (e) { warn('task', e); } };

  const isBuilding = () => { const g = game(); if (g && 'loading' in g && view()) return !!g.loading; return ctx.building; };
  ctx.persisting = o => o?.persist ?? isBuilding();
  ctx.track = (h, persist) => { h.persist = persist ?? isBuilding(); h.owner = h.persist ? ctx.setRoot : null; ctx.tracked.add(h); return h; };
  ctx.untrack = h => { ctx.tracked.delete(h); for (const s of ctx.stashed.values()) s.delete(h); };

  ctx.figureOf = a => { const V = view(); if (!V || !a) return null; try { return V.figure(a) || null; } catch (e) { return null; } };
  ctx.resolve = t => {
    if (t == null) return null;
    if (typeof t === 'string') { const g = game(); if (!g) return null; const a = g.actor?.(t); if (a) return a.chest || a.pos; try { return [...g.where(t).pos]; } catch (e) { return null; } }
    if (t.chest && t.pos && !t.isObject3D) return [...t.chest];
    return vec(t);
  };
  ctx.muzzleOf = e => {
    // Snap to the held weapon's muzzle when the simulation's guess is close to it.
    if (!e.actor || e.o.snap === false || e.o.shooter) return null;
    const f = view()?.figs?.get(e.actor); if (!f?.held) return null;
    let best = null, bd = 0.9;
    for (const s in f.held) { const m = f.held[s].obj?.userData?.muzzle; if (!m) continue; const p = m.isObject3D ? vec(m) : Array.isArray(m) ? f.held[s].obj.localToWorld(new THREE.Vector3(...m)).toArray() : null; if (!p) continue; const d = dist(p, e.pos); if (d < bd) { bd = d; best = p; } }
    return best;
  };
  ctx.bodiesNear = (c, r) => {
    const g = game(); if (!g?.actors) return null; let out = null;
    for (const a of g.actors.values()) { if (!a.visible || Math.abs(a.pos[0] - c[0]) > r + 0.5 || Math.abs(a.pos[2] - c[2]) > r + 0.5) continue; (out ||= []).push({ x: a.pos[0], z: a.pos[2], y0: a.pos[1] + 0.3, y1: a.pos[1] + (a.height || 1.8) - 0.25, r: 0.32 }); }
    return out;
  };

  // ------------------------------------------------------------ subsystems
  ctx.vol = new Volumes(ctx, cap(TUNE.maxVolumeParticles, ctx.qp, 200));
  ctx.spr = new Sprites(ctx, cap(TUNE.maxSprites, ctx.qp, 800));
  ctx.dist = new Distortion(ctx, cap(TUNE.maxDistortions, ctx.qp, 200));
  ctx.rib = new Ribbons(ctx, cap(3000, ctx.qp, 800));
  ctx.bolts = new Bolts(ctx, cap(5000, ctx.qp, 1500));
  ctx.screen = new Screen(ctx);
  ctx.debris = new Debris(ctx);
  ctx.phys = new Physics(ctx.col);
  ctx.decals = new Decals(ctx, cap(TUNE.maxDecals, ctx.qd, 60));
  ctx.destr = new Destruction(ctx);
  ctx.bullets = new Bullets(ctx);
  ctx.blobs = new Blobs(ctx);
  ctx.vfx = new FireVolumes(ctx);
  ctx.wreck = new Wreck(ctx);
  ctx.codeRain = o => codeRain(ctx, o);
  ctx.waterSheet = () => surfaces.waterSheet(ctx);

  const propObj = col => { const id = col?.id; if (typeof id !== 'string' || !id.startsWith('prop:')) return null; const pid = id.slice(5), g = game(); return { prop: g?.props?.get(pid) || null, obj: view()?.props?.get(pid)?.obj || ctx.setRoot?.getObjectByName?.('prop_' + pid) || null }; };
  ctx.surface = e => {
    let n = e.normal, p = e.pos, hit = null;
    const h = ctx.col.probe(p, e.dir, n ? 0.12 : 0.4);
    if (h) { hit = h; if (!n) { n = h.normal; p = h.pos; } }
    if (!n) n = e.dir ? e.dir.map(v => -v) : unit(sub(ctx.camPos, p));
    const po = (hit?.col ? propObj(hit.col) : null) || (typeof e.o.prop === 'string' ? propObj({ id: 'prop:' + e.o.prop }) : null);
    return { pos: p, n, hit: !!hit, col: hit?.col || null, surf: surfaceOf(e.o.surface || e.o.mat || hit?.mat, 'concrete'), owner: e.o.obj || po?.obj || null, prop: po?.prop || null };
  };
  ctx.chipAt = (h, p, n, d, o) => {
    if (o.chip === false || !ctx.on('chipping')) return;
    if (o.obj?.isObject3D) return void ctx.destr.chip(o.obj, { point: p, normal: n, dir: d, surface: h.surf, now: o.chip === true });
    const S = SURF[h.surf]; if (!S || S.hard < 0.5 || h.surf === 'metal' || h.surf === 'glass') return;
    if (h.owner && (h.prop?.breakable || h.owner.userData?.fx?.chip)) return void ctx.destr.chip(h.owner, { point: p, normal: n, dir: d, surface: h.surf });
    // Static masonry under sustained fire still sheds the odd lump and shows a crater.
    if (!h.col || ctx.detail < 1) return;
    const key = `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)},${Math.round(p[2] * 2)}`, c = (wear.get(key) || 0) + 1; wear.set(key, c);
    if (wear.size > 400) wear.clear();
    if (c === TUNE.chipEvery * 2 || o.chip === true) {
      if (ctx.wreck.craters.gain > 0 && ctx.wreck.cfg.overlays !== false && MASONRY.has(h.surf) && h.col.type === 'box' && Math.abs(n[1]) <= 0.7) { if (ctx.throttle('lump', 0.25)) ctx.wreck.chunks(h.surf, add(p, n, 0.08), n, 2, 0.03, { speed: 3, spread: 0.4 }); return; }
      ctx.decals.add('spall', p, n, { size: 0.4, color: S.chip.map(v => v * 1.3) });
      if (ctx.throttle('lump', 0.25)) ctx.destr.chunks(add(p, n, 0.08), n, 2, 0.05, S.chip, h.surf, 3, 0.4);
    }
  };
  const wear = new Map();
  ctx.blast = (p, r, f) => { ctx.debris.blast(p, r, f); ctx.phys.blast(p, r, f); for (const h of ctx.tracked) h.blast?.(p, r, f); };
  // Boxes rain stays out of: explicit `shelter` entries plus nearby vehicles.
  ctx.shelters = list => {
    const out = [], g = game();
    const fromProp = p => { if (p?.pos && p.size) out.push({ x: p.pos[0], z: p.pos[2], yaw: p.rot?.[1] ?? p.yaw ?? 0, hx: p.size[0] / 2, hz: p.size[2] / 2, top: p.pos[1] + p.size[1] }); };
    if (list === false) return out;
    for (const s of Array.isArray(list) ? (typeof list[0] === 'number' ? [list] : list) : list ? [list] : []) {
      if (typeof s === 'string') fromProp(g?.props?.get(s));
      else if (Array.isArray(s)) out.push({ x: s[0], z: s[2], yaw: s[6] || 0, hx: s[3] / 2, hz: s[5] / 2, top: s[1] + s[4] / 2 });
      else fromProp(s);
    }
    if (g?.props) for (const p of g.props.values()) if (out.length < 4 && p.visible && !p.broken && !p.col && /^(car|truck|van|bus|vehicle|limo|taxi)$/.test(p.kind) && dist(p.pos, ctx.camPos) < 30) fromProp(p);
    return out;
  };
  // Liquid surface at or just below a point.
  ctx.liquidAt = p => { for (const h of ctx.tracked) if (h.isSurface && h.kind === 'liquid' && h.contains(p, 3)) { const y = h.world(0, 0, 0)[1]; if (y <= p[1] + 0.3) return { y, s: h }; } return null; };
  ctx.rippleSurfaces = (p, k, o) => { if (o?.noSurface) return true; for (const h of ctx.tracked) if (h.isSurface && h.kind !== 'rubber' && h.kind !== 'facade' && h.contains(p)) { h.ripple(p, { strength: k }); return true; } return false; };

  const K = kit(ctx), E = effects(ctx, K); blasts(ctx, K, E); signature(ctx, K, E);
  const M = emitters(ctx, K);
  // conveniences beyond the shared vocabulary
  E.blood_pool = e => E.blood({ ...e, o: { ...e.o, kind: 'pool' } });
  E.scorch = e => { const h = ctx.surface(e); ctx.decals.add('scorch', h.pos, h.n, { scale: e.scale }); };
  E.decal = e => { const h = ctx.surface(e); ctx.decals.add(e.o.kind || 'crack', h.pos, h.n, { ...e.o, size: typeof e.o.size === 'number' ? e.o.size : e.size?.[0], scale: e.scale }); };

  const warned = new Set();
  function warn(k, e) { if (ctx.strict) throw e; if (warned.has(k)) return; warned.add(k); console.warn(`fx: ${k}`, e); }

  function normalise(name, o) {
    let actor = o.actor || null; if (typeof actor === 'string') actor = game()?.actor?.(actor) || null;
    // `at` naming an actor means the same as `actor` without a position.
    let viaAt = false;
    if (!actor && o.at != null && !Array.isArray(o.at)) { const a = typeof o.at === 'string' ? game()?.actor?.(o.at) : o.at.chest && o.at.pos ? o.at : null; if (a) { actor = a; viaAt = true; } }
    let pos = vec(o.pos) || (o.at != null ? ctx.resolve(o.at) : null) || vec(o.point);
    const figure = o.figure || (actor ? ctx.figureOf(actor) : null);
    let feet = null, noPos = false;
    const onActor = !!actor && (viaAt || !!o.onActor || !pos || (o.onActor === undefined && !!actor.pos && dist(pos, actor.pos) < 1e-4));
    if (actor) feet = [...actor.pos]; else if (figure?.root) feet = vec(figure.root);
    if (onActor || (!pos && feet)) {
      if (AT_FEET.has(name) && !(name === 'shockwave' && o.dir)) pos = [...feet];
      else if (name === 'muzzle' || name === 'muzzle_big' || name === 'shell') pos = actor?.at ? actor.at(0.2, 1.4, 0.6) : add(feet, [0, 1.4, 0]);
      else pos = actor?.chest ? [...actor.chest] : add(feet, [0, (figure?.height || 1.8) * 0.72, 0]);
    }
    if (!pos) { if (!NO_POS.has(name)) return null; noPos = true; pos = name === 'flash' || name === 'emp' || name === 'sonic_boom' ? add(ctx.camPos, ctx.camFwd, name === 'emp' ? 30 : 4) : name === 'lightning' ? add(ctx.camPos, unit([ctx.camFwd[0], 0, ctx.camFwd[2]], [0, 0, -1]), 120) : [...ctx.camPos]; if (name === 'lightning') pos[1] = ctx.floorOr([pos[0], ctx.camPos[1], pos[2]]); }
    let dir = o.dir ? unit(o.dir, null) : null;
    const to = o.to != null ? ctx.resolve(o.to) : null;
    if (!dir && to && (name === 'muzzle' || name === 'muzzle_big' || name === 'tracer')) dir = unit(sub(to, pos), null);
    if (!dir && actor && /muzzle/.test(name)) dir = [Math.sin(actor.yaw || 0), 0, Math.cos(actor.yaw || 0)];
    let size = o.size; if (typeof size === 'number') size = [size, size, size];
    return { name, o, pos, feet, noPos, onActor, dir, to, normal: o.normal ? unit(o.normal, null) : null, scale: Number.isFinite(o.scale) && o.scale > 0 ? o.scale : 1, color: o.color != null ? color(o.color, null) : null, actor, figure, size: Array.isArray(size) ? size : null };
  }

  let events = 0; const deferred = [];
  function spawn(name, o = {}) {
    o = o || {}; const id = E[name] ? name : ALIAS[name];
    if (!id) { if (M[name]) { const h = emit(name, { ...o, persist: false }); ctx.task(o.dur || 2, () => {}, () => h.stop()); return h; } warn('unknown effect ' + name, ''); return null; }
    if (++events > TUNE.maxEventsPerFrame && /impact|tracer|shell|muzzle|spark|blood|bullet_hole|hit$/.test(id)) return null;
    // Prop.destroy() announces itself before the view shatters the object; wait a frame to avoid doubling up.
    if (o.prop && !o._late && (id === 'debris' || id === 'glass_shatter')) { deferred.push([id, { ...o, _late: true }]); return null; }
    try {
      // Events arrive before the view has moved the camera this frame.
      const sc = view()?.g?.cam; if (sc?.pos && sc.look) { ctx.camPos = [sc.pos[0], sc.pos[1], sc.pos[2]]; ctx.camFwd = unit(sub(sc.look, sc.pos), ctx.camFwd); }
      const e = normalise(id, o); if (!e) return null;
      if (!e.noPos && ctx.camDist(e.pos) > TUNE.cullDistanceM * Math.max(1, e.scale) && !/emp|lightning|explosion|sonic/.test(id)) return null;
      return E[id](e) ?? null;
    } catch (err) { warn(id, err); return null; }
  }
  ctx.spawn = spawn;

  // ------------------------------------------------------------ emitters
  const live = new Set();
  function emit(name, o = {}) {
    o = o || {};
    const object = new THREE.Object3D(); object.name = 'fx:emit:' + name;
    const make = M[name];
    const em = { name, o: { ...o }, pos: [0, 0, 0], t: 0, k: 0, seed: ctx.rng() * 10, object, impl: null, stopping: false, fade: o.fade ?? 0.4 };
    const read = () => {
      const s = em.o; em.src = s.attach || s.follow && typeof s.follow !== 'boolean' && s.follow || s.actor || (s.pos && !Array.isArray(s.pos) ? s.pos : null);
      const p = (em.src ? vec(typeof em.src === 'string' ? game()?.actor?.(em.src) || ctx.resolve(em.src) : em.src) : vec(s.pos)) || (s.at != null ? ctx.resolve(s.at) : null);
      if (p) { em.pos = s.offset ? add(p, s.offset) : p; object.position.fromArray(em.pos); if (!s.pos) em.o.pos = em.pos; }
      em.dir = s.dir ? unit(s.dir, null) : null; em.color = s.color != null ? color(s.color, null) : null;
      em.scale = s.scale > 0 ? s.scale : 1; em.rate = s.rate ?? 1;
      em.size = typeof s.size === 'number' ? [s.size, s.size, s.size] : Array.isArray(s.size) ? (s.size.length === 2 ? [s.size[0], s.size[1], 0] : s.size) : null;
      if (em.size && em.size[2] === 0 && name !== 'code_rain') em.size = [em.size[0], 1, em.size[1]];
    };
    read();
    if (o.prewarm || o.persistent || o.fade === 0) em.k = 1;
    const kill = () => { if (handle.dead) return; handle.dead = true; live.delete(em); ctx.untrack(handle); try { em.impl?.stop?.(); } catch (e) { warn(name, e); } object.removeFromParent(); };
    const handle = em.handle = {
      object, name,
      set(p = {}) { if (handle.dead) return handle; Object.assign(em.o, p); if (p.on !== undefined) em.off = !p.on; read(); try { em.impl?.set?.(p); } catch (e) { warn(name, e); } return handle; },
      stop(now) { if (handle.dead) return; if (now === true || !em.impl || em.fade <= 0 || ctx.frame === 0) kill(); else em.stopping = true; },
      get inner() { return em.impl?.inner; },
    };
    handle.remove = handle.dispose = () => kill();
    em.kill = kill;
    if (!make) { if (E[name]) { let acc = 1e9; em.impl = { update(dt) { if ((acc += dt) >= (em.o.interval || 1)) { acc = 0; if (!em.stopping) spawn(name, { ...em.o, pos: em.pos }); } } }; } else { warn('unknown emitter ' + name, ''); } }
    else {
      const n0 = group.children.length, l0 = ctx.light.held.length;
      try { em.impl = make(em); } catch (e) { warn(name, e); }
      em.nodes = group.children.slice(n0); em.lights = ctx.light.held.slice(l0);
      if (em.impl?.inner) { ctx.tracked.delete(em.impl.inner); em.inner = em.impl.inner; }
    }
    group.add(object); live.add(em); handle.em = em;
    // Set emitters (`persistent`) are stopped by the simulation itself.
    ctx.track(handle, o.persist ?? (o.persistent ? true : undefined));
    if (o.persistent && o.persist === undefined) handle.owner = null;
    return handle;
  }

  // ------------------------------------------------------------ frame
  const _s = new THREE.Vector2();
  function readCam(cam) {
    if (!cam) return; ctx.cam = cam; cam.updateMatrixWorld();
    const m = cam.matrixWorld.elements; ctx.camPos = [m[12], m[13], m[14]]; ctx.camFwd = [-m[8], -m[9], -m[10]];
    let h = 720; _s.set(0, 0);
    if (R.renderer?.getDrawingBufferSize) {
      R.renderer.getDrawingBufferSize(_s); const G = ctx.grab;
      // The grabbed size is only trusted while the canvas keeps the size it had then.
      if (G.bufH !== _s.y) { G.bufH = _s.y; G.h = 0; }
      h = G.h || _s.y || 720;
    }
    const pm = cam.projectionMatrix.elements;
    ctx.uPx.value = 2 / ((pm[5] || 1) * h);
    ctx.uAspect.value = (pm[0] > 0 && pm[5] > 0 ? pm[5] / pm[0] : cam.aspect) || (_s.y ? _s.x / _s.y : 16 / 9);
  }

  function update(dt, rdt, cam) {
    dt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0; rdt = Number.isFinite(rdt) && rdt >= 0 ? Math.min(rdt, 0.25) : dt;
    ctx.building = false;
    const g = game();
    if (g && Number.isFinite(g.scale)) ctx.timeScale = g.scale * (g.userScale ?? 1); else if (rdt > 0) ctx.timeScale = dt / rdt;
    if (g?.lookId && g.lookId !== ctx.light.look) { ctx.light.look = g.lookId; ctx.light.scanT = 0; }
    if (R.q && R.q !== ctx.q) setQuality(R.q);
    readCam(cam || R.camera);
    ctx.time += dt; ctx.realTime += rdt; ctx.uTime.value = ctx.time % 1000; ctx.frame++; events = 0; ctx.freezeBudget = 6;
    heat = Math.max(0, heat - rdt * 25); haze *= Math.exp(-Math.max(dt, rdt * 0.3) / 2.5);
    ctx.uMotion.value = 0.25 + 0.75 * clamp(R.settings?.motion ?? 1);
    ctx.grab.beginFrame();

    while (deferred.length) { const [id, o] = deferred.shift(); const p = vec(o.pos); if (p && ctx.destr.recentlyShattered(p)) continue; spawn(id, o); }

    ctx.spr.begin(); ctx.dist.begin(); ctx.rib.begin(); ctx.bolts.begin(); ctx.eruption.begin();
    ctx.exposure.update(rdt); ctx.light.update(dt, rdt, ctx.cam);
    if (ctx.frame % 30 === 1 || (ctx.reflDirty && ctx.light.warm <= 0)) { ctx.reflDirty = false; for (const m of ctx.reflMats) syncRefl(ctx, m); const L = ctx.light, e = L.exposure; ctx.uGlint.value.set(L.sky[0] + L.sun[0] + 0.1 * e, L.sky[1] + L.sun[1] + 0.1 * e, L.sky[2] + L.sun[2] + 0.1 * e); }

    ctx.rain = 0;
    for (const em of live) {
      if (!em.impl) { if (em.stopping) em.kill(); continue; }
      const target = em.stopping || em.off ? 0 : 1, st = em.fade > 0 ? Math.max(dt, rdt * 0.5) / em.fade : 1;
      em.k = target > em.k ? Math.min(1, em.k + st) : Math.max(0, em.k - st);
      if (em.stopping && em.k <= 0) { em.kill(); continue; }
      if (em.src) { const s = typeof em.src === 'string' ? game()?.actor?.(em.src) : em.src; const p = s ? vec(s) : null; if (p) { em.pos = em.o.offset ? add(p, em.o.offset) : p; em.object.position.fromArray(em.pos); } }
      else if (em.moved || em.object.position.x !== em.pos[0] || em.object.position.y !== em.pos[1] || em.object.position.z !== em.pos[2]) { if (em.o.pos || em.moved) { em.moved = true; em.pos = em.object.position.toArray(); } }
      em.t += dt;
      if (em.o.pos && em.k > 0 && FAR_CULL.has(em.name) && ctx.camDist(em.pos) > (em.o.cull || 90) * Math.max(1, em.scale)) continue;
      try { em.impl.update(em.off && em.k <= 0 ? 0 : dt, rdt); em.inner?.update(dt, rdt); } catch (e) { warn(em.name, e); em.kill(); }
    }
    ctx.wet = Math.max(ctx.baseWet || 0, ctx.rain);

    if (ctx.tasks.length) {
      const T = ctx.tasks; ctx.tasks = [];
      for (const t of T) {
        if (t.done) continue; t.t += dt; let r;
        try { r = t.fn(dt, Math.min(t.t, t.dur)); } catch (e) { warn('task', e); r = true; }
        if (r === true || t.t >= t.dur) finish(t); else ctx.tasks.push(t);
      }
    }
    for (const h of ctx.tracked) if (h.update && !h.dead) { try { h.update(dt, rdt); } catch (e) { warn('update', e); ctx.tracked.delete(h); } }

    ctx.bullets.update(dt, rdt);
    if (dt > 0) { ctx.vol.update(dt); ctx.spr.update(dt); ctx.dist.update(dt); ctx.phys.update(dt); }
    ctx.debris.update(dt); ctx.destr.update(dt); ctx.decals.update(dt); ctx.blobs.update(dt);
    ctx.bullets.draw();
    ctx.vfx.update(dt); ctx.wreck.update(dt, rdt); ctx.wreck.draw();
    ctx.vol.draw(ctx.cam || FALLBACK_CAM); ctx.light.fireGrade?.update(ctx.vol.burning > 0 || ctx.vfx.burning > 0, rdt, !!R.capture); ctx.spr.draw(); ctx.dist.draw(); ctx.rib.flush(); ctx.bolts.flush(); ctx.eruption.draw(); ctx.debris.draw();
    ctx.screen.update(dt, rdt);
  }

  function clearTransient() {
    for (const t of ctx.tasks) finish(t); ctx.tasks = []; deferred.length = 0; marks.length = 0; gates.clear(); wear.clear(); heat = 0; haze = 0; ctx.blaze = null;
    ctx.vfx.clear(); ctx.wreck.clear(); ctx.vol.clear(); ctx.spr.clear(); ctx.dist.clear(); ctx.debris.clear(); ctx.bullets.clear(); ctx.blobs.clear(); ctx.screen.clear(); ctx.light.clear(); ctx.decals.clear(false);
    ctx.rib.begin(); ctx.rib.flush(); ctx.bolts.begin(); ctx.bolts.flush(); ctx.eruption.clear();
    for (const h of [...ctx.tracked]) if (!h.persist) drop(h);
    ctx.destr.clear(false);
  }
  const drop = h => { try { (h.dispose || h.remove)?.call(h); } catch (e) { warn('dispose', e); } ctx.tracked.delete(h); };

  function park(h, on) {
    const em = h.em, nodes = em ? [em.object, ...(em.nodes || [])] : [h.object];
    if (on) { h.parked = nodes.filter(n => n?.parent === group); h.parked.forEach(n => group.remove(n)); }
    else { (h.parked || []).forEach(n => group.add(n)); h.parked = null; }
    if (!em) return;
    if (on) { live.delete(em); for (const L of em.lights || []) { const i = ctx.light.held.indexOf(L); if (i >= 0) ctx.light.held.splice(i, 1); ctx.light.dropHandle(L); } }
    else { live.add(em); for (const L of em.lights || []) if (!L.dead) { ctx.light.held.push(L); ctx.light.attach(L); } }
  }
  function leaveSet(next) {
    const root = ctx.setRoot, mine = [...ctx.tracked].filter(h => h.persist);
    // With set caching a root taken off the scene may come back, so its effects are parked beside it.
    const keep = !!(root && !root.parent && R.stashSet && mine.length && !gone.has(root));
    if (keep) {
      for (const h of mine) { ctx.tracked.delete(h); park(h, true); }
      ctx.stashed.set(root, new Set(mine));
      while (ctx.stashed.size > 3) { const [k, set] = ctx.stashed.entries().next().value; ctx.stashed.delete(k); set.forEach(drop); }
    } else mine.forEach(drop);
    for (const em of [...live]) em.kill();
    ctx.destr.clear(true); ctx.decals.clear(true); ctx.phys.clear();
    if (ctx.detail < 3) ctx.grab.release();
    const back = next && ctx.stashed.get(next);
    if (back) { ctx.stashed.delete(next); for (const h of back) if (!h.dead) { ctx.tracked.add(h); park(h, false); } }
    // The renderer tells us when a set is released for good.
    if (next && R.onDispose && !watched.has(next)) {
      watched.add(next);
      R.onDispose(() => { gone.add(next); const s = ctx.stashed.get(next); if (s) { ctx.stashed.delete(next); s.forEach(drop); } });
    }
  }
  const gone = new WeakSet(), watched = new WeakSet();

  const F = {
    group, world: null, tune: TUNE, ctx,
    names: { fx: Object.keys(E), emitters: Object.keys(M) },
    // Resolves once effects asked for along the way have their data.
    settle: () => Promise.all([...(ctx.loads || [])]),
    async preload(names) {
      const want = (names || []).some(n => /^(explosion|explode|fireball|fire|volume)/.test(n)) ? ctx.vfx.load() : null;
      if (want) await want;
      // Compile the shared programs up front so the first shot does not hitch.
      if (!R.renderer?.compile || ctx.warm || ctx.detail < 1) return; ctx.warm = true;
      try {
        const hidden = []; group.traverse(o => { if (o.isMesh && !o.visible) { hidden.push(o); o.visible = true; } });
        const par = R.renderer.extensions?.has?.('KHR_parallel_shader_compile'); const p = R.precompile ? R.precompile(group) : par && R.renderer.compileAsync ? R.renderer.compileAsync(group, R.camera, R.scene) : R.renderer.compile(group, R.camera, R.scene);
        hidden.forEach(o => (o.visible = false)); await p;
      } catch (e) { /* best effort */ }
    },
    setWorld(world, def) {
      const V = view(); let root = V?.root || null;
      if (!root) for (let i = R.scene.children.length - 1; i >= 0; i--) { const c = R.scene.children[i]; if (c.name?.startsWith('set:')) { root = c; break; } }
      clearTransient(); leaveSet(root);
      F.world = world; ctx.col.set(world); ctx.setRoot = root; ctx.def = def || {}; ctx.building = true;
      const env = def?.env || {}, w = env.wind;
      ctx.wind = Array.isArray(w) ? [w[0] || 0, w.length > 2 ? w[1] || 0 : 0, (w.length > 2 ? w[2] : w[1]) || 0] : typeof w === 'number' ? [w, 0, w * 0.3] : w && typeof w === 'object' ? (w.dir ? w.dir.map(v => v * (w.speed ?? w.strength ?? 1)) : [w.x || 0, w.y || 0, w.z || 0]) : [0, 0, 0];
      if (ctx.wind.length === 2) ctx.wind = [ctx.wind[0], 0, ctx.wind[1]];
      ctx.baseWet = ctx.wet = +(env.wet ?? env.wetness ?? 0) || 0;
      ctx.light.setWorld(def); ctx.exposure.reset(); ctx.reflDirty = true; ctx.light.look = game()?.lookId || def?.look || 'neutral';
      ctx.rng.seed(hashStr(String(def?.id || 'world')) ^ 1999); ctx.resets = 0;
      ctx.wreck.setWorld(def);
      if (env.fx?.volumes || VOLUME_SETS.test(def?.id || '')) ctx.vfx.load();
      readCam(R.camera);
    },
    spawn, emit,
    bullets(list, g) { if (g) { ctx.g = g; if (Number.isFinite(g.scale)) ctx.timeScale = g.scale * (g.userScale ?? 1); } try { ctx.bullets.sync(list); } catch (e) { warn('bullets', e); } },
    shatter(obj, o = {}) { try { return ctx.destr.shatter(obj, o || {}); } catch (e) { if (obj) obj.visible = false; warn('shatter', e); return null; } },
    restore(obj) { try { const r = ctx.destr.restore(obj); if (!r && obj) obj.visible = true; return r; } catch (e) { warn('restore', e); return false; } },
    chip(obj, o = {}) { return ctx.destr.chip(obj, o); },
    body(obj, o = {}) { return ctx.destr.body(obj, o); },
    rope: (o = {}) => rope(ctx, o),
    cloth: (o = {}) => cloth(ctx, o),
    decal(kind, pos, normal, o = {}) { const p = vec(pos); if (!p) return null; let n = normal ? unit(normal) : null; if (!n) { const h = ctx.col.probe(p, null, 0.5); n = h ? h.normal : [0, 1, 0]; } return ctx.decals.add(kind, p, n, { ...o, persist: o.persist ?? isBuilding() }); },
    codeRain: (o = {}) => codeRain(ctx, o),
    chrome: (o = {}) => surfaces.chrome(ctx, o),
    facade: (o = {}) => surfaces.facade(ctx, o),
    rubber: (o = {}) => surfaces.rubber(ctx, o),
    liquid: (o = {}) => surfaces.liquid(ctx, o),
    haze: (o = {}) => emit('haze', o),
    craters: (o = {}) => { try { return ctx.wreck.craters.create(o || {}); } catch (e) { warn('craters', e); const h = { object: new THREE.Group(), hit: () => 0, set: () => h, reset: () => h, depthAt: () => 0, remove() {}, dispose() {}, level: 0 }; return h; } },
    blast(pos, radius = 5, force = 10) { const p = vec(pos); if (p) ctx.blast(p, radius, force); },
    // Low-level access for bespoke set pieces.
    distort: o => ctx.dist.add({ ...o, pos: vec(o.pos) || [0, 0, 0], ...(o.color != null ? { color: color(o.color) } : {}), ...(o.normal ? { normal: unit(o.normal) } : {}), ...(o.axis ? { axis: unit(o.axis) } : {}) }),
    light: (pos, c, intensity = 20, dur = 0.2, range = 10) => ctx.light.flash(vec(pos), c, intensity, dur, range),
    overlay: (ch, amt = 1, dur = 1, o = {}) => ctx.screen.push(ch, amt, dur, o.color != null ? { ...o, color: color(o.color) } : o),
    setWind(w) { ctx.wind = typeof w === 'number' ? [w, 0, 0] : vec(w) || [0, 0, 0]; },
    setLighting(o) { ctx.light.override = o; ctx.light.scanT = 0; },
    register(name, fn) { E[name] = e => fn(e, K, ctx); },
    stats: () => ({ volumes: ctx.vol.count, dust: ctx.wreck.dust.count, grit: ctx.wreck.grit.count, marched: ctx.vfx.groups.length, sprites: ctx.spr.count, distortions: ctx.dist.count, debris: ctx.debris.count, bodies: ctx.phys.bodies.length, awake: ctx.phys.awake, decals: ctx.decals.count, emitters: live.size, tasks: ctx.tasks.length, bullets: ctx.bullets.map.size, grab: { color: ctx.grab.colorOk, depth: ctx.grab.depthOk } }),
    update(dt, rdt, cam) { try { update(dt, rdt, cam); } catch (e) { warn('frame', e); } },
    clear() {
      clearTransient();
      // Reseed so a replayed beat looks the same every time.
      ctx.resets = (ctx.resets || 0) + 1; ctx.rng.seed((hashStr(String(ctx.def?.id || 'world')) ^ 1999) + (game()?.beat ?? 0) * 7919);
    },
    // Frees memory that only matters while a chapter is on screen. Safe to call between chapters.
    trim() {
      clearTransient(); for (const s of ctx.stashed.values()) s.forEach(drop); ctx.stashed.clear();
      ctx.destr.clear(true); ctx.grab.release(); ctx.glitterSeeds = null; ctx.eruption.trim(); ctx.light.fireGrade?.restore(); ctx.vfx.trim(); ctx.wreck.trim();
      for (const P of [ctx.vol.pool, ctx.spr.pool]) P.free.length = 0;
    },
    dispose() {
      clearTransient(); for (const h of [...ctx.tracked]) drop(h); for (const s of ctx.stashed.values()) s.forEach(drop); ctx.stashed.clear();
      for (const em of [...live]) em.kill(); ctx.destr.clear(true); ctx.vfx.dispose(); ctx.wreck.dispose(); ctx.grab.dispose(); ctx.exposure.dispose(); ctx.light.dispose();
      group.traverse(o => { if (o.isMesh) { o.geometry?.dispose(); o.material?.dispose?.(); if (o.isInstancedMesh) o.dispose(); } }); group.removeFromParent();
      ctx.reflMats.clear(); ctx.glitterSeeds = null; ctx.blobs.geo.dispose(); ctx.eruption.trim();
      for (const k in tex) if (tex[k]?.isTexture && k !== 'glyphs') { tex[k].dispose(); tex[k].image?.close?.(); }
    },
  };
  readCam(R.camera);
  return F;
}
const FAR_CULL = new Set(['smoke', 'steam', 'sparks', 'drip', 'sprinkler', 'embers', 'flies', 'waterfall']);
// Sets whose chapters stage blasts, in case a chapter does not list them.
const VOLUME_SETS = /^gov-(lobby|shaft|air)$/;
const FALLBACK_CAM = new THREE.PerspectiveCamera();

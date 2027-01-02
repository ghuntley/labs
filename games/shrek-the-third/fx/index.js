// Effects and cosmetic physics. See README.md.
import * as THREE from '../vendor/three.module.min.js';
import { makeAtlas, S } from './atlas.js';
import { Particles, Ribbons, particleMaterial, FLAT } from './particles.js';
import { makeKit, C, norm, sub } from './kit.js';
import { R as RECIPES } from './recipes.js';
import { E as EMIT } from './emitters.js';
import { Debris, shotModels, SHOT_STYLE, SHOT_MODELS } from './debris.js';
import { makeRope, makeCloth, trimCloth, ROPE_KINDS, CLOTH_KINDS } from './soft.js';
import { Body, PHYS } from './physics.js';
import { TUNE, SURF, KIND_SURF, DECALS, PAL, anchorOf, surfaceOf } from './tuning.js';
import { SHAPES } from './visions.js';

const _v = new THREE.Vector3(), _box = new THREE.Box3(), _sz = new THREE.Vector3();
const SOCKET = { mouth: 'mouth', hand: 'handR', head: 'head' };
const NONE = { remove() {}, set() { return NONE; }, stop() {} };
const ENERGY = { magic: 1, fire: 1, frost: '#80d8ff', shadow: '#9040ff', spark: '#ffe080', holy: '#fff0b0', poison: '#80e040' };

export async function createFx(R) {
  const atlas = makeAtlas(R.q.detail === 0 ? 64 : 128), mat = particleMaterial(R, atlas);
  const max = Math.round(TUNE.maxParticles * Math.max(0.3, Math.min(1.3, R.q.particles ?? 1)));
  const root = new THREE.Group(); root.name = 'fx'; R.scene.add(root);
  const F = {
    R, root, density: R.q.particles ?? 1, flashK: R.settings?.flash ?? 1, gain: 1, autumn: 0, time: 0, keeping: false,
    smoke: new Particles(Math.round(max * 0.4), mat, 9, true, 100), fx: new Particles(max, mat, 10, false, Math.min(600, max >> 2)), decals: new Particles(TUNE.maxDecals, mat, 2, false, 0),
    rib: new Ribbons(R, TUNE.maxRibbonVerts), tasks: [], emitters: new Set(), soft: new Set(), bodies: new Set(), cam: R.camera.position, quad: new THREE.PlaneGeometry(1, 1),
    world: null, def: null,
  };
  const dmat = mat.clone(); dmat.uniforms = mat.uniforms; dmat.polygonOffset = true; dmat.polygonOffsetFactor = -2; dmat.polygonOffsetUnits = -4; F.decals.mesh.material = dmat; F.decals.mesh.userData.reactive = false;
  root.add(F.decals.mesh, F.smoke.mesh, F.fx.mesh, F.rib.mesh); R.noReflect?.(F.decals.mesh);
  const K = makeKit(F); K.F = F;
  const debris = new Debris(F), models = shotModels(R);
  let g = null, acc = 0, lastFlash = -9, sky = 0, pendingBreak = [], shotList = null, ended = [];
  const shots = new Map(), held = new Set();

  const keep = (on, fn) => { const was = F.keeping; F.keeping = F.fx.keep = F.smoke.keep = on; try { return fn(); } finally { F.keeping = F.fx.keep = F.smoke.keep = was; } };
  const game = () => g || R.game;
  const figOf = a => R.figs?.get?.(a)?.fig || null;

  // ------------------------------------------------------------ places
  F.ground = (x, y, z) => { if (!F.world) return 0; const r = F.world.ground(x, y, z, 0.6); return r ? r.y : null; };
  F.water = (x, z) => R.waterAt?.(x, z) ?? (typeof F.world?.water === 'number' ? F.world.water : null);
  // Water that actually shows at this spot: none where the ground covers it.
  F.pool = (x, y, z) => { const w = F.water(x, z); if (w == null) return null; const g = F.ground(x, Math.max(y, w), z); return g != null && g > w + 0.05 ? null : w; };
  F.surface = (x, y, z) => { const w = F.water(x, z), g = F.ground(x, y, z); return w == null ? g : g == null ? w : Math.max(w, g); };
  F.fwd = () => { R.camera.getWorldDirection(_v); return [_v.x, _v.y, _v.z]; };
  const surfAt = (x, y, z) => { const w = F.water(x, z), r = F.world?.ground(x, y, z, 0.6); if (w != null && (!r || w > r.y + 0.05) && y < w + 1) return 'water'; return surfaceOf(r?.mat, 'dirt'); };
  const isActor = o => !!o && !!o.pos && typeof o.at === 'function' && o.height !== undefined;

  function anchor(a, at, fig) {
    const h = a.height || 1.8, yaw = a.yaw || 0, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const sock = SOCKET[at] || (at && !['ground', 'body', 'back', 'top'].includes(at) ? at : null);
    if (sock) {
      const f = fig || figOf(a); let s = null;
      try { s = f?.socket?.(sock); } catch { /* figure without that socket */ }
      if (s?.isObject3D && f.root?.parent) {
        f.root.updateWorldMatrix(true, false); s.updateWorldMatrix(true, false); s.getWorldPosition(_v);
        if (Math.hypot(_v.x - a.pos[0], _v.z - a.pos[2]) < h * 1.5 + 1 && _v.y > a.pos[1] - 0.5 && _v.distanceTo(f.root.position) > 0.01) return [_v.x, _v.y + (at === 'head' ? h * 0.14 : 0), _v.z];
      }
    }
    switch (at) {
      case 'ground': return [...a.pos];
      case 'head': case 'top': { const e = a.eye; return [e[0], e[1] + h * 0.12, e[2]]; }
      case 'mouth': { const e = a.eye; return [e[0] + fx * h * 0.08, e[1] - h * 0.07, e[2] + fz * h * 0.08]; }
      case 'hand': case 'handR': return a.at(a.radius * 0.8, h * 0.62, a.radius + h * 0.2);
      case 'handL': return a.at(-a.radius * 0.8, h * 0.62, a.radius + h * 0.2);
      case 'back': return a.at(0, h * 0.4, -a.radius);
      default: return [...a.chest];
    }
  }
  // Anything that names a place -> [x, y, z]
  F.point = (t, sock) => {
    if (t == null) return null;
    if (Array.isArray(t) || ArrayBuffer.isView(t)) return t.length === 2 ? [t[0], F.ground(t[0], 100, t[1]) ?? 0, t[1]] : t;
    if (typeof t === 'function') return F.point(t(), sock);
    if (t.isVector3) return [t.x, t.y, t.z];
    if (t.isObject3D) { t.getWorldPosition(_v); return [_v.x, _v.y, _v.z]; }
    if (typeof t === 'string') { const G = game(); if (!G) return null; try { const w = G.where(t); return w.actor ? anchor(w.actor, sock || 'body') : [...w.pos]; } catch { return null; } }
    if (isActor(t)) return anchor(t, sock || 'body');
    if (t.actor || t.object) { const p = F.point(t.actor || t.object, t.socket || sock); return p && t.offset ? [p[0] + t.offset[0], p[1] + t.offset[1], p[2] + t.offset[2]] : p; }
    if (t.root?.isObject3D) return F.point((sock && t.socket?.(sock)) || t.root);
    if (t.pos) return [...(t.center && !sock ? t.center : t.pos)];
    if (t.position) return F.point(t.position);
    return null;
  };
  const vec = d => (d?.isVector3 ? [d.x, d.y, d.z] : d && d.length >= 3 ? [d[0], d[1], d[2]] : d && d.length === 2 ? [d[0], 0, d[1]] : null);

  // ------------------------------------------------------------ lights and pushes
  const colArr = c => { const v = C(c), m = Math.max(v[0], v[1], v[2], 1e-3); return [v[0] / m, v[1] / m, v[2] / m]; };
  F.light = (p, c, i, range, life, big) => {
    if (big) { if (F.flashK <= 0) return; if (F.time - lastFlash < TUNE.flashGapSec) i *= 0.3; else lastFlash = F.time; }
    R.flashLight?.([p[0], p[1], p[2]], colArr(c), i, range, life);
  };
  F.holdLight = (p, c, i, range) => {
    const l = R.addLight({ pos: [...p], color: colArr(c), intensity: i, range, flicker: 'fire', priority: 1, keep: true }), rm = l.remove;
    held.add(l); l.remove = () => { held.delete(l); return rm(); }; return l;
  };
  F.skyFlash = k => { sky = Math.max(sky, k * F.flashK); };
  F.debris = (p, s, n, o) => debris.spawn(p, s, n, o);
  F.burst = (p, rad = 5, force = 8) => {
    p = F.point(p); if (!p) return; debris.burst(p, rad, force);
    for (const h of F.bodies) { const b = h.body, d = sub(b.p, p), l = Math.hypot(...d); if (l < rad) { const f = ((force * (1 - l / rad)) / (l || 1)) * b.mass; b.push([d[0] * f, Math.abs(d[1] * f) + force * 0.4 * b.mass, d[2] * f]); } }
  };

  // ------------------------------------------------------------ decals
  F.decal = (o = {}) => {
    const D = DECALS[o.kind] || DECALS.scorch, p = F.point(o.pos || o.at); if (!p) return NONE;
    const n = o.normal ? norm(vec(o.normal)) : [0, 1, 0], at = [p[0], p[1], p[2]];
    if (n[1] > 0.7) { const gy = F.ground(p[0], p[1] + 0.3, p[2]); if (gy == null) { if (!o.normal) return NONE; } else if (!o.normal || Math.abs(p[1] - gy) < 0.5) at[1] = gy; }
    if (F.decals.count >= F.decals.cap) F.decals.drop(F.decals.list.shift());
    const two = Array.isArray(o.size), size = (two ? o.size[1] ?? o.size[0] : o.size) || (o.radius ? o.radius * 2 : D.size), life = o.life ?? o.dur ?? TUNE.decalLifeSec;
    const q = F.decals.spawn(at[0] + n[0] * 0.025, at[1] + n[1] * 0.025, at[2] + n[2] * 0.025);
    q.cell = S[D.cell]; q.s(size / 2); if (two) q.asp = o.size[0] / size;
    q.axis(FLAT, n[0], n[1], n[2]); q.rot = o.rot ?? o.yaw ?? K.r() * 6.283; q.life = Number.isFinite(life) && life > 0 ? life : 1e9;
    q.c(C(o.color || D.color), D.glow ? 2 : 1); q.a = (o.opacity ?? 1) * D.a; q.lit = D.glow ? 0 : 1; q.add = D.glow ? 1 : 0; q.fin = Math.min(0.2, 0.08 / q.life); q.fout = Math.min(0.5, 2 / q.life);
    if (o.kind === 'crack' || o.kind === 'splat') q.pop = 0.12;
    const id = (q.seed = K.r() + 1), live = () => q.seed === id && q.life > 0;
    const h = { remove() { if (live()) q.t = q.life; }, set(s = {}) { if (live()) { if (s.opacity != null) q.a = s.opacity * D.a; if (s.color) q.c(C(s.color)); if (s.size) q.s(s.size / 2); } return h; }, stop() { h.remove(); } };
    return h;
  };

  // ------------------------------------------------------------ one-shots
  function event(name, o) {
    let a = typeof o.actor === 'string' ? game()?.actor?.(o.actor) : o.actor;
    if (!isActor(a)) a = isActor(o.at) ? o.at : null;
    const at = o.socket || anchorOf[name] || 'body';
    let p = o.pos ? F.point(o.pos) : o.at != null ? F.point(o.at) : o.object ? F.point(o.object) : null, lifted = false;
    if (a) {
      const same = p && Math.abs(p[0] - a.pos[0]) < 0.01 && Math.abs(p[2] - a.pos[2]) < 0.01;
      if (!p || o.onActor || o.socket || isActor(o.at) && !o.pos || (same && (Math.abs(p[1] - a.pos[1]) < 0.01 || (at === 'head' && Math.abs(p[1] - a.pos[1] - a.height) < 0.01)))) { p = anchor(a, at, o.figure); lifted = true; }
    } else if (!p && o.prop?.pos) p = F.point(o.prop);
    p = p ? [p[0], p[1], p[2]] : [0, 1, 0];
    const off3 = o.offset ? vec(o.offset) : [0, 0, 0]; p = [p[0] + off3[0], p[1] + off3[1], p[2] + off3[2]];
    let k = typeof o.scale === 'number' && o.scale > 0 ? o.scale : 1;
    if (a && o.scale == null && lifted && name !== 'fire_breath' && name !== 'teleport') k = Math.max(0.35, Math.min(2.5, Math.sqrt(a.frame || 1) * (a.height < 1 ? 0.8 : 1)));
    const g0 = F.ground(p[0], p[1] + 0.2, p[2]), gy = g0 ?? (anchorOf[name] === 'ground' ? p[1] : p[1] - 50);
    let to = o.to != null ? F.point(o.to) : null; if (to) to = [to[0], to[1], to[2]];
    let dir = o.dir ? vec(o.dir) : typeof o.yaw === 'number' ? [Math.sin(o.yaw), 0, Math.cos(o.yaw)] : null;
    const aimed = !!dir && Math.hypot(dir[0], dir[1], dir[2]) > 1e-4;
    dir = aimed ? norm(dir) : to ? norm(sub(to, p)) : a ? [Math.sin(a.yaw), 0, Math.cos(a.yaw)] : [0, 0, 1];
    const surf = o.surface || o.mat ? surfaceOf(o.surface || o.mat) : surfAt(p[0], p[1] + 0.2, p[2]);
    let follow = () => p, att = null;
    if (a) {
      const off = sub(p, a.pos); let last = p;
      follow = () => { if (a.removed) return last; if (lifted) { const q = anchor(a, at, o.figure); last = [q[0] + off3[0], q[1] + off3[1], q[2] + off3[2]]; } else last = [a.pos[0] + off[0], a.pos[1] + off[1], a.pos[2] + off[2]]; return last; };
      att = follow;
    }
    return { o, p, k, dir, aimed, to, gy, surf, S: SURF[surf], actor: a, follow, att, lifted, rad: o.radius || o.r || 0 };
  }

  F.spawn = (name, o = {}) => {
    if (Array.isArray(o) || o.isVector3) o = { pos: o };
    const rec = RECIPES[name];
    if (!rec) { if (EMIT[name]) return emit(name, { dur: 2.5, ...o, keep: false }); return null; }
    // a breaking prop announces itself just before it shatters; wait a moment so both agree on the material
    if (typeof o.prop === 'string' && !o.resolved) { pendingBreak.push([name, o]); return null; }
    rec(K, event(name, o));
    return true;
  };

  // ------------------------------------------------------------ emitters
  const rateOf = (e, def) => (typeof def.rate === 'function' ? def.rate(e) : def.rate) * Math.max(0, e.o.rate ?? 1) * (def.fixed ? 1 : Math.max(0.25, F.density));
  const nearLight = p => (R.lights || []).some(l => !l.userData.fx && !l.isSpotLight && Math.hypot(l.position.x - p[0], l.position.y - p[1], l.position.z - p[2]) < 2.5);
  function prewarm(e, def) {
    // fill the air at once by starting particles part-way through their lives
    const n = Math.min(500, Math.floor(rateOf(e, def) * def.warm)), W = R.wind;
    for (let i = 0; i < n; i++) {
      const a = F.fx.list.length, b = F.smoke.list.length, tk = F.tasks.length; def.emit(K, e); const age = (i / n) * def.warm;
      F.tasks.length = tk;
      for (let pass = 0; pass < 2; pass++) { const L = pass ? F.smoke.list : F.fx.list; for (let j = pass ? b : a; j < L.length; j++) {
        const q = L[j]; if (age >= q.life) { q.t = q.life; continue; }
        const h = age / 6;
        for (let z = 0; z < 6; z++) { if (q.drag) { const k = Math.exp(-q.drag * h); q.vx *= k; q.vy *= k; q.vz *= k; } q.vy -= q.grav * h; q.x += (q.vx + W.x * W.z * q.wind) * h; q.y += q.vy * h; q.z += (q.vz + W.y * W.z * q.wind) * h; }
        q.t = age; if (q.y < q.floor) { if (q.bounce < 0) q.t = q.life; else q.y = q.floor - 0.001; }
      } }
    }
  }
  function emit(name, o = {}) {
    if (Array.isArray(o)) o = { pos: o };
    const known = EMIT[name], def = known || (RECIPES[name] ? { rate: 1 / Math.max(0.1, o.every || o.interval || 1), fixed: true, at: anchorOf[name] || 'body', emit: (K2, e) => F.spawn(name, { ...e.o, pos: [...e.p], actor: e.actor || undefined, onActor: !!e.actor, dur: undefined, offset: undefined }) } : EMIT.magic_motes);
    const object = new THREE.Object3D(); object.name = 'emit:' + name;
    const e = {
      name, o: { ...o }, object, t: 0, acc: def.fixed ? 1 : 0, fade: 0, seed: K.r() * 100, p: [0, 0, 0], vel: [0, 0, 0], gy: 0, dead: false, dying: -1, started: false,
      keep: !!(o.keep ?? o.persist ?? (o.persistent || R.building)),
      set(p) { Object.assign(e.o, p); read(); if (e.started && !e.dead) keep(e.keep, () => def.change?.(K, e, p || {})); if (p?.color && e.light) e.light.set({ color: p.color }); return e; },
      stop(now) { if (e.dead) return e; if (now === true || !e.started) return kill(); if (e.dying < 0) { e.dying = 0; def.stop?.(K, e); } return e; },
      remove() { return kill(); },
      aim() { if (e.dir) return e.dir; if (e.actor) return [Math.sin(e.actor.yaw), 0, Math.cos(e.actor.yaw)]; if (object.parent) { object.getWorldDirection(_v); return [_v.x, _v.y, _v.z]; } return [0, 0, 1]; },
    };
    const kill = e.kill = () => { if (e.dead) return e; e.dead = true; F.emitters.delete(e); if (e.started) def.end?.(K, e); e.light?.remove(); object.removeFromParent(); return e; };
    function read() {
      const O = e.o, who = O.actor ?? (isActor(O.at) ? O.at : null);
      e.actor = typeof who === 'string' ? game()?.actor?.(who) || null : isActor(who) ? who : null;
      const sz = O.size, num = typeof sz === 'number' && sz > 0;
      e.k = (O.scale > 0 ? O.scale : 1) * (num && !def.box && name !== 'smoke_vision' ? sz : 1);
      e.sized = Array.isArray(sz); e.rad = O.radius || 0;
      const B = def.box;
      e.box = e.sized ? (sz.length > 2 ? [sz[0], sz[1], sz[2]] : [sz[0], B?.[1] ?? 0, sz[1]]) : num && B ? [sz, B[1], sz] : e.rad && B ? [e.rad * 2, B[1], e.rad * 2] : B || [0.5, 0.5, 0.5];
      const d = O.dir ? vec(O.dir) : typeof O.yaw === 'number' ? [Math.sin(O.yaw), 0, Math.cos(O.yaw)] : null; e.dir = d && Math.hypot(...d) > 1e-5 ? norm(d) : null;
    }
    function locate(dt) {
      const O = e.o, link = O.follow?.pos || O.follow?.isObject3D || typeof O.follow === 'function' ? O.follow : O.attach || O.object; let p;
      if (object.parent) p = F.point(object);
      else if (link) p = F.point(link, O.socket || def.at);
      else if (e.actor) p = anchor(e.actor, O.socket || def.at || 'body');
      else if (O.prop?.pos) { const h = O.prop.home?.pos; p = O.pos && h ? [0, 1, 2].map(i => O.prop.pos[i] + O.pos[i] - h[i]) : O.prop.pos; }
      else p = F.point(O.pos ?? O.at);
      if (!p) p = def.follow ? [F.cam.x, F.cam.y, F.cam.z] : [0, 0, 0];
      p = [p[0], p[1], p[2]];
      if (O.offset) { p[0] += O.offset[0] || 0; p[1] += O.offset[1] || 0; p[2] += O.offset[2] || 0; }
      let gy = F.ground(p[0], p[1] + 0.5, p[2]) ?? F.water(p[0], p[2]) ?? p[1];
      // rain laid over a whole outdoor set in a gale is weather too
      const sb = F.def?.bounds, wide = e.sized && def.rain && O.follow !== false && R.look?.gale > 0.5 && sb && e.box[0] >= sb[3] - sb[0] && e.box[2] >= sb[5] - sb[2];
      if (def.follow && (!e.sized || wide || O.follow === true || O.follow === 'camera')) { // weather travels with the camera
        const f = F.fwd(), l = Math.hypot(f[0], f[2]) || 1, x = F.cam.x + (f[0] / l) * 7, z = F.cam.z + (f[2] / l) * 7;
        gy = F.ground(F.cam.x, F.cam.y, F.cam.z) ?? F.water(x, z) ?? F.cam.y - 10; const w = F.water(x, z); if (w != null && w > gy) gy = w;
        p = [x, Math.max(F.cam.y + 3, gy + e.box[1] / 2), z];
      } else if (def.box && !e.actor && !link && p[1] - gy < 0.3 && e.box[1] > 0.6) p[1] = gy + (def.lift && O.to == null ? def.lift : e.box[1] / 2 + 0.1); // an area given at floor level rests on the floor
      e.gy = gy;
      if (dt > 0 && e.started) { const k = 1 - Math.exp(-10 * dt); for (let i = 0; i < 3; i++) e.vel[i] += ((p[i] - e.p[i]) / dt - e.vel[i]) * k; }
      e.p = p; if (!object.parent) object.position.set(p[0], p[1], p[2]);
      e.to = O.to != null ? F.point(O.to, O.toSocket) : null;
    }
    e.tick = dt => {
      if (e.actor?.removed && e.dying < 0) e.stop();
      if (e.dead) return;
      if (!(e.actor?.removed)) locate(dt);
      if (!e.started) {
        e.started = true; def.init?.(K, e);
        const lo = e.o.light;
        if (def.light && lo !== false && lo !== 0 && !(lo == null && nearLight(e.p))) {
          const [c, i, r, fl] = def.light, L = typeof lo === 'object' ? lo : {}, s = Math.sqrt(e.k);
          e.light = R.addLight({ pos: [e.p[0], e.p[1] + 0.5 * e.k, e.p[2]], color: e.o.color || c, intensity: i * s * (typeof lo === 'number' ? lo : 1), range: r * s, flicker: fl, ...L });
          e.I0 = e.light.intensity; e.light.userData.fx = true;
        }
        if ((e.keep || e.o.warm) && e.o.warm !== false) { e.fade = 1; if (def.warm && def.emit) prewarm(e, def); }
      }
      e.t += dt;
      if (e.dying >= 0) { e.dying += dt; const L = def.linger || 0.4; e.fade = Math.max(0, def.linger ? 1 - Math.max(0, (e.dying - L * 0.6) / (L * 0.4)) : Math.min(e.fade, 1 - e.dying / L)); if (e.dying >= L) { kill(); return; } }
      else { e.fade = Math.min(1, e.fade + dt * 4); if (e.o.dur > 0 && e.t > e.o.dur) e.stop(); }
      const vis = e.o.visible !== false && e.actor?.visible !== false;
      if (e.light) { const l = e.lightAt || e.p, lo = e.o.lightOffset; e.light.position.set(l[0] + (lo ? lo[0] : 0), l[1] + 0.5 * e.k + (lo ? lo[1] : 0), l[2] + (lo ? lo[2] : 0)); e.light.intensity = vis ? e.I0 * e.fade * Math.min(1.5, e.o.rate ?? 1) : 0; }
      const far = (def.far || TUNE.emitterCullM) * Math.max(1, Math.sqrt(e.k)) + Math.max(e.box[0], e.box[2]) * 0.5, dx = e.p[0] - F.cam.x, dz = e.p[2] - F.cam.z;
      if (!vis) { if (e.L || e.vols) { const f = e.fade; e.fade = 0; def.tick(K, e, 0); e.fade = f; } return; }
      if (dx * dx + dz * dz > far * far) return;
      if (def.emit && e.dying < 0) { e.acc += dt * rateOf(e, def); let n = 0; while (e.acc >= 1 && n++ < 200) { e.acc--; def.emit(K, e); } if (e.acc > 1) e.acc = 0; }
      def.tick?.(K, e, dt);
    };
    read(); F.emitters.add(e);
    return e;
  }

  // ------------------------------------------------------------ projectiles
  F.lastShot = p => {
    let best = null, bd = 3;
    for (const s of shotList || []) if (s.pos) { const d = Math.hypot(s.pos[0] - p[0], s.pos[1] - p[1], s.pos[2] - p[2]) + 1; if (d < bd) { bd = d; best = s.kind; } }
    for (const v of shots.values()) if (!shotList?.includes(v.s) || v.s.alive === false) { const d = Math.hypot(...sub(v.p, p)); if (d < bd + 1) { bd = d - 1; best = v.kind; } }
    for (const v of ended) { const d = Math.hypot(...sub(v.p, p)) - 1; if (d < bd) { bd = d; best = v.kind; } }
    return best;
  };
  const dropShot = v => { if (v.mesh) { if (v.custom) v.mesh.removeFromParent(); else models.put(v.mesh); v.mesh = null; } };
  function drawShots(dt) {
    for (const v of shots.values()) v.seen = false;
    for (const s of shotList || []) {
      if (!s || s.alive === false || s.delay > 0 || !s.pos) continue;
      const id = s.id ?? s; let v = shots.get(id);
      if (!v) {
        const kind = s.kind || 'magic', en = ENERGY[kind];
        v = { s, kind, p: [...s.pos], hist: [], t: 0, acc: 0, mesh: null, k: s.scale || 1 };
        const custom = F.shotFactory?.(kind, s);
        if (custom || !en) { v.custom = !!custom; v.mesh = custom || models.get(models.has(kind) ? kind : 'rock'); if (!custom) v.mesh.scale.setScalar(v.k * 1.3); root.add(v.mesh); }
        v.col = C(s.color || (kind === 'fire' ? PAL.fire : typeof en === 'string' ? en : s.hostile === false ? '#60c8ff' : PAL.witch));
        shots.set(id, v);
        if (!v.mesh) K.flash(v.p, v.col, 0.6, 0.15);
      }
      v.seen = true; v.t += dt;
      const d = sub(s.pos, v.p); if (Math.hypot(...d) > 1e-4) v.dir = norm(d); else if (!v.dir) v.dir = s.vel && Math.hypot(...s.vel) > 0 ? norm(s.vel) : [0, 0, 1];
      v.p = [s.pos[0], s.pos[1], s.pos[2]];
      if (dt > 0 || !v.hist.length) { v.hist.push(v.p); if (v.hist.length > 14) v.hist.shift(); }
      const n = v.hist.length, [x, y, z] = v.p, k = v.k;
      const trail = (w, col, gain, style = 0, al = 1) => { if (n < 2) return; for (let i = 0; i < n; i++) K.buf.set(v.hist[i], i * 3); F.rib.strip(K.buf, n, u => w * u, u => u * al, col, gain, style, null, 2); };
      if (v.mesh) {
        v.mesh.position.set(x, y, z); const st = SHOT_STYLE[v.kind];
        if (st === 'fly') { v.mesh.lookAt(x + v.dir[0], y + v.dir[1], z + v.dir[2]); trail(0.035, s.hostile ? C('#ffc0a0') : [1, 1, 1], 1.2, 0, 0.5); }
        else { v.mesh.rotation.set(v.t * 11, v.t * 5, 0.4); if (st === 'glint') { trail(0.12, C('#90d0ff'), 2); if (K.r() < dt * 30) K.glint(v.p, C('#c0e8ff'), 0.12, 0.4); } else trail(0.07, [1, 1, 1], 0.8, 0, 0.35); }
      } else if (v.kind === 'fire') {
        K.now('glow', x, y, z, 0.9 * k, v.col, 2.5, 0.8); const c = K.now('fire1', x, y, z, 0.42 * k, v.col, 2.4, 1, 0.4); c.fire = 1.2; c.rot = v.t * 9;
        trail(0.25 * k, v.col, 3, 1); v.acc += dt * 50 * Math.max(0.4, F.density);
        while (v.acc >= 1) { v.acc--; K.flame(K.jit(v.p, 0.1), v.col, 0.32 * k, 0.1, 0.35).vy = 0.8; }
      } else {
        K.now('glow', x, y, z, 0.75 * k, v.col, 3); K.now('dot', x, y, z, 0.13 * k, [1, 1, 1], 3);
        K.now('sparkle', x, y, z, 0.45 * k, v.col, 3).rot = v.t * 10; K.now('ring', x, y, z, (0.3 + Math.sin(v.t * 20) * 0.04) * k, v.col, 2, 0.7);
        trail(0.16 * k, v.col, 3); trail(0.3 * k, v.col, 1.4, 1);
        if (K.r() < dt * 40 * F.density) K.vel(K.glint(K.jit(v.p, 0.12), v.col, 0.1, 0.45), K.dir(), 1.2);
      }
    }
    for (const [id, v] of shots) if (!v.seen) { dropShot(v); shots.delete(id); v.gone = F.time; ended.push(v); }
    if (ended.length && F.time - ended[0].gone > 0.5) ended = ended.filter(v => F.time - v.gone <= 0.5);
  }

  // ------------------------------------------------------------ destruction
  function coloursOf(obj) {
    if (obj.userData.debris) return [].concat(obj.userData.debris);
    const out = [];
    obj.traverse(n => { if (!n.isMesh || out.length > 5) return; const m = Array.isArray(n.material) ? n.material[0] : n.material; if (!m) return; const t = m.userData?.opts?.tint; if (t) out.push(t); else if (m.color && !m.userData?.lib && !m.userData?.kit && !m.map && !m.vertexColors) out.push([m.color.r, m.color.g, m.color.b]); });
    return out.length ? out : null;
  }
  function shatter(obj, o = {}) {
    if (!obj?.isObject3D) return;
    obj.getWorldPosition(_v);
    const i = pendingBreak.findIndex(([, b]) => b.pos && Math.hypot(b.pos[0] - _v.x, b.pos[2] - _v.z) < 1); const note = i >= 0 ? pendingBreak.splice(i, 1)[0] : null;
    if (o.quiet || R.building || (!obj.visible && !note)) { obj.visible = false; return; }
    obj.updateWorldMatrix(true, true); _box.setFromObject(obj); obj.visible = false;
    if (_box.isEmpty()) return;
    _box.getSize(_sz); _box.getCenter(_v);
    const given = o.surface || o.mat, own = obj.userData.surface || KIND_SURF[obj.userData.kind || obj.name];
    const surf = own && SURF[own] && (!given || given === 'wood' || (given === 'glass' && own === 'ceramic')) ? own : surfaceOf(given || own, 'wood'), sf = SURF[surf];
    const c = [_v.x, _v.y, _v.z], size = [Math.max(0.1, _sz.x), Math.max(0.1, _sz.y), Math.max(0.1, _sz.z)];
    const big = Math.max(Math.cbrt(size[0] * size[1] * size[2]), Math.max(...size) * 0.4), k = Math.max(0.4, Math.min(2.5, big)), cols = o.color ? [o.color] : coloursOf(obj);
    const force = Math.max(0.6, Math.min(2, 0.8 + (o.force || 1) * 0.25)), dir = vec(o.dir);
    const ev = event('debris', { pos: c, dir, surface: surf, scale: k, size });
    if (surf === 'glass') RECIPES.shatter(K, { ...ev, o: { ...ev.o, color: o.color } });
    else {
      debris.spawn(c, surf, Math.min(40, (sf.n || 8) * (0.6 + big * 0.6)), { k: Math.min(1.8, 0.5 + big * 0.6), size: size.map(v => v * 0.8), dir, speed: 4.5 * force, colors: cols, force: true });
      const puff = (n = 8) => K.cloud(c, n, C(sf.dust), big * 0.5, Math.max(0.4, Math.min(2.5, big * 0.8)), 1.1, 0.5);
      switch (surf) {
        case 'hay': RECIPES.straw(K, ev); break;
        case 'leaves': case 'grass': RECIPES.leaves(K, ev); break;
        case 'wood': RECIPES.splinters(K, { ...ev, o: { ...ev.o, prop: true } }); if (big > 1.5) puff(10); break;
        case 'metal': RECIPES.clang(K, ev); puff(6); break;
        case 'rubber': RECIPES.confetti(K, { ...ev, o: { count: 30, colors: cols || undefined }, aimed: false }); K.ring(c, [1, 1, 1], 0.2, 1.5 * k, 0.25); break;
        case 'paper': RECIPES.confetti(K, { ...ev, o: { count: 30, colors: cols || ['#f0e6d0', '#e0d0b0'] }, aimed: false }); break;
        case 'cloth': RECIPES.feathers(K, { ...ev, o: { count: 14 } }); puff(); break;
        case 'food': K.burstBits('dot', c, 20, () => C(cols ? K.pick(cols) : sf.chip), 0.05 * k, 5, ev.gy); F.decal({ kind: 'cream', pos: c, size: 1.2 * k, color: cols?.[0] }); break;
        default: puff(6 + Math.min(10, big * 4)); K.burstBits(surf === 'ceramic' ? 'shard' : 'rock', c, 14, C(cols?.[0] || sf.chip), 0.05 * Math.max(0.7, k), 5, ev.gy, dir);
      }
    }
    if (note && !['splinters', 'debris', 'shatter'].includes(note[0])) F.spawn(note[0], { ...note[1], resolved: true });
  }

  // ------------------------------------------------------------ bodies, ropes, cloth
  const W = { ground: F.ground, push: (p, r, h) => F.world?.push(p, r, h, Math.min(0.3, r))?.normal || null }, Wd = { ground: F.ground, push: null };
  const lasting = o => !!(o.keep ?? o.persist ?? o.persistent ?? R.building);
  function body(o = {}) {
    if (o.isObject3D) o = { object: o };
    const obj = o.object || o.mesh || null, off = new THREE.Vector3(); let r = o.radius, pos = o.pos ? [...F.point(o.pos)] : obj ? F.point(obj) : [0, 1, 0];
    const owned = !!obj && !obj.parent;
    if (obj) {
      if (owned) { root.add(obj); obj.position.set(...pos); }
      obj.updateWorldMatrix(true, true); _box.setFromObject(obj);
      if (!_box.isEmpty()) {
        _box.getSize(_sz); const lo = Math.min(_sz.x, _sz.y, _sz.z), hi = Math.max(_sz.x, _sz.y, _sz.z); r ??= Math.max(0.05, lo / 2 + (hi - lo) * 0.12);
        _box.getCenter(off); if (!o.pos) pos = [off.x, off.y, off.z]; obj.worldToLocal(off);
      }
    }
    const b = new Body({ ...o, pos, radius: r ?? 0.25 }); b.onHit = o.onHit;
    const q0 = obj ? obj.getWorldQuaternion(new THREE.Quaternion()) : null, dq = new THREE.Quaternion(), eu = new THREE.Euler(), s0 = obj?.scale.clone();
    const h = {
      body: b, object: obj, pos: b.p, vel: b.v, keep: lasting(o),
      push(v, spin) { b.push(vec(v)); if (spin) for (let i = 0; i < 3; i++) b.w[i] += spin[i]; return h; },
      set(p = {}) { if (p.pos) { const t = F.point(p.pos); for (let i = 0; i < 3; i++) b.p[i] = t[i]; } if (p.vel) for (let i = 0; i < 3; i++) b.v[i] = p.vel[i]; b.wake(); h.sync(); return h; },
      remove() { if (!F.bodies.delete(h)) return; if (obj) { obj.scale.copy(s0); if (o.dispose ?? owned) obj.removeFromParent(); } },
      stop() { h.remove(); },
      sync() {
        if (!obj) return;
        obj.quaternion.setFromEuler(eu.set(b.rot[0], b.rot[1], b.rot[2])).multiply(q0);
        if (Number.isFinite(b.life)) obj.scale.copy(s0).multiplyScalar(Math.max(0.001, Math.min(1, (b.life - b.t) / 0.4)));
        _v.copy(off).multiply(obj.scale).applyQuaternion(obj.quaternion); obj.position.set(b.p[0] - _v.x, b.p[1] - _v.y, b.p[2] - _v.z);
        const par = obj.parent; if (par && par !== root && par !== R.scene) { par.worldToLocal(obj.position); obj.quaternion.premultiply(par.getWorldQuaternion(dq).invert()); }
      },
    };
    F.bodies.add(h); h.sync();
    return h;
  }
  const adopt = (h, o) => { h.keep = lasting(o); F.soft.add(h); return h; };

  // ------------------------------------------------------------ frame
  function lighting() {
    F.flashK = R.settings?.flash ?? 1; F.density = R.q.particles ?? 1;
    const L = R.look; if (!L?.amb) return;
    F.gain = 1 / Math.pow((L.exposure || 1) * 2 ** (L.fitEv || 0), 0.75);
    const amb = L.ambient * (0.5 + 0.2 * L.interior) * 1.5, u = mat.uniforms, sunK = (L.power / Math.PI) * (L.interior > 0.5 ? 0.45 : 0.75);
    u.uLit.value.setRGB((L.amb[0] + L.ambGround[0] * 0.3) * amb, (L.amb[1] + L.ambGround[1] * 0.3) * amb, (L.amb[2] + L.ambGround[2] * 0.3) * amb);
    u.uSunL.value.setRGB(L.sun[0] * sunK, L.sun[1] * sunK, L.sun[2] * sunK);
    u.uGain.value = F.gain; F.rib.mat.uniforms.uGain.value = F.gain;
    F.autumn = R.lookEnv?.autumn ?? L.autumn ?? 0;
  }
  function runTasks(dt) {
    const T = F.tasks, n = T.length; let any = false;
    for (let i = 0; i < n; i++) {
      const t = T[i]; t.t += dt;
      const u = t.dur > 0 ? Math.min(1, t.t / t.dur) : 1;
      keep(t.keep, () => { if ((t.fn && t.fn(t.t, dt, u) === false) || t.t >= t.dur) { t.dead = any = true; t.end?.(); } });
    }
    if (any) F.tasks = F.tasks.filter(t => !t.dead);
  }
  function wipe(all) {
    for (const l of [...held]) l.remove();
    F.tasks = all ? [] : F.tasks.filter(t => t.keep);
    F.fx.clear(all); F.smoke.clear(all); F.decals.clear(true); debris.clear(); pendingBreak = [];
    for (const e of [...F.emitters]) if (all || !e.keep || e.actor) e.kill();
    for (const h of [...F.soft]) if (all || !h.keep) h.remove();
    for (const h of [...F.bodies]) if (all || !h.keep) h.remove();
    for (const v of shots.values()) dropShot(v);
    shots.clear(); shotList = null; ended = []; sky = 0; R.lightning = 0;
  }
  R.onSet?.(phase => { if (phase === 'clear') wipe(true); });

  const api = {
    async preload() {},
    setWorld(world, def) { wipe(true); F.world = world || null; F.def = def || null; g = null; K.reseed(11); F.time = 0; acc = 0; lastFlash = -9; },
    spawn: (name, o) => F.spawn(name, o || {}),
    emit: (name, o) => emit(name, o || {}),
    shots(list, G) { shotList = list; if (G) g = G; },
    shatter, restore(obj) { if (obj) obj.visible = true; },
    body,
    rope: (o = {}) => adopt(makeRope(F, o), o),
    cloth: (o = {}) => adopt(makeCloth(F, o), o),
    decal: (o, p) => F.decal(typeof o === 'string' ? { kind: o, ...p } : o || {}),
    burst: (p, r, f) => F.burst(p, r, f),
    update(dt = 1 / 60, rdt = dt, cam) {
      F.cam = (cam || R.camera).position;
      const G = game(); // particles carry on through hit stop
      if (G && rdt > 0 && G.hitStop > -0.05 && dt > 0 && dt < rdt * (G.scale || 1) * (G.userScale ?? 1) * 0.2) dt = rdt * (G.scale || 1) * TUNE.hitStopParticleRate;
      dt = Math.max(0, Math.min(dt || 0, 0.1));
      F.time += dt; lighting(); F.rib.cam.copy(F.cam);
      if (pendingBreak.length) { const l = pendingBreak; pendingBreak = []; for (const [n, o] of l) F.spawn(n, { ...o, resolved: true }); }
      for (const e of F.emitters) keep(e.keep, () => e.tick(dt));
      runTasks(dt); drawShots(dt);
      F.smoke.update(dt, F.cam, R.wind, F.time); F.fx.update(dt, F.cam, R.wind, F.time); F.decals.update(dt, F.cam, R.wind, F.time);
      for (const h of F.soft) h._pre(dt);
      acc += dt; let steps = 0;
      while (acc >= PHYS.stepSec - 1e-6 && steps < 6) {
        acc -= PHYS.stepSec; steps++;
        if (debris.list.length) debris.step(PHYS.stepSec, debris.list.length > 100 ? Wd : W);
        for (const h of F.bodies) { h.body.step(PHYS.stepSec, W); if (h.body.t >= h.body.life || h.body.p[1] < (F.world?.killY ?? -200) - 20) h.remove(); }
        for (const h of F.soft) h._step(PHYS.stepSec);
      }
      if (steps) { for (const h of F.bodies) h.sync(); for (const h of F.soft) h._draw(); }
      debris.draw();
      if (sky > 0) { sky = Math.max(0, sky - dt * 2.5); R.lightning = sky > 0 ? sky * (0.65 + 0.35 * Math.sin(sky * 18)) : 0; }
      F.decals.flush(); F.smoke.flush(); F.fx.flush(); F.rib.flush();
    },
    clear() { wipe(false); },
    trim() { wipe(true); trimCloth(); },
    // extras
    has: n => !!(RECIPES[n] || EMIT[n]),
    // Is an emitter whose name matches `re` already burning within `r` of point p?
    near(p, re, r = 1.2) { for (const e of F.emitters) { if (e.dead || e.o.follow || !re.test(e.name)) continue; const q = F.point(e.o.pos ?? e.o.at); if (q && Math.hypot(q[0] - p.x, q[1] - p.y, q[2] - p.z) < r) return true; } return false; },
    list: { fx: Object.keys(RECIPES), emitters: Object.keys(EMIT), shapes: Object.keys(SHAPES), decals: Object.keys(DECALS), shots: [...Object.keys(ENERGY), ...SHOT_MODELS], ropes: ROPE_KINDS, cloth: CLOTH_KINDS, surfaces: Object.keys(SURF) },
    stats: () => ({ particles: F.fx.count + F.smoke.count, decals: F.decals.count, debris: debris.list.length, emitters: F.emitters.size, tasks: F.tasks.length, bodies: F.bodies.size, soft: F.soft.size }),
    // fn(kind, shot) -> Object3D for custom projectile kinds, or null for the built-in look
    setShotFactory(fn) { F.shotFactory = fn; },
    root,
  };
  R.fx = api;
  return api;
}

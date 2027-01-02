// Effects and cosmetic physics. See README.md.
import * as THREE from '../vendor/three.module.min.js';
import { random, clamp } from '../engine/math.js';
import { TUNE } from './tune.js';
import { Particles } from './particles.js';
import { createKit, v, set, lit, glow, toon, smoke, rgb, STRETCH } from './kit.js';
import { BURSTS, SURF } from './bursts.js';
import { EMITTERS } from './emitters.js';
import { createPhysics } from './physics.js';
import { createRope, createCloth } from './soft.js';
import { createBridge } from './bridge.js';
import { createLava, loadLava } from './lava.js';

export { TUNE };
export const FX_NAMES = Object.keys(BURSTS), EMITTER_NAMES = Object.keys(EMITTERS);

const arr = p => (!p ? null : p.isVector3 ? [p.x, p.y, p.z] : p.isObject3D ? p.getWorldPosition(new THREE.Vector3()).toArray() : p.pos && !Array.isArray(p) ? [...p.pos] : p);
const norm = d => { d = arr(d); if (!d) return null; const l = Math.hypot(d[0], d[1], d[2]); return l > 1e-6 ? [d[0] / l, d[1] / l, d[2] / l] : null; };
const SURF_ALIAS = { sand: 'dirt', gravel: 'dirt', path: 'dirt', rock: 'stone', cobble: 'stone', marble: 'stone', hay: 'straw', forest_floor: 'leaves', snow: 'stone' };
const surfName = s => (SURF[s] ? s : SURF_ALIAS[s] || s);
const HELD = { torch: ['torch', .6], candle: ['candle', 1.2] };
const _v = new THREE.Vector3(), _b = new THREE.Box3();

export async function createFx(R) {
  const root = new THREE.Group(); root.name = 'fx'; R.scene.add(root);
  let rand = random(R.capture ? 99 : (Date.now() & 0xffff));
  const rnd = () => rand();
  const P = new Particles(R, TUNE.maxParticles[R.q.level] || 2000, rnd);
  root.add(P.mesh);
  const K = createKit(P, rnd, R);
  const quality = () => (K.q = clamp(R.q.particles ?? 1, .2, 1.5));
  quality();

  let loading = null;
  const load = () => (loading ||= Promise.resolve(R.assets?.texture('assets/fx/atlas.webp', { flipY: false, aniso: 1 })).then(t => { if (t) { t.generateMipmaps = true; P.uni.tAtlas.value = t; } }).catch(e => console.warn('fx atlas', e)));
  if (R.q.level >= 1) load();

  R.overlay = {
    object: P.mesh, active: () => TUNE.on.soft && P.mesh.visible && P.list.length > 0,
    depth(tex, w, h, near, far) { P.softOn = true; if (tex) { P.uni.tDepth.value = tex; P.uni.uSoft.value.set(1 / w, 1 / h, near, far); } else P.uni.uSoft.value.x = 0; },
  };

  let time = 0, emitters = [], timers = [], decals = [], flashes = [], expo = 1;
  const handles = new Set(), lavas = new Set(), warned = new Set(), bodies = new Map(), halos = new Map(), snuffed = new WeakMap();
  const cam = R.camera;

  const actors = () => { const g = R.g; if (!g?.actors) return []; return g.guests?.size ? [...g.actors.values(), ...g.guests.values()] : g.actors.values(); };
  const figOf = a => R.figures?.get(a)?.fig || null;
  const groundHit = (x, y, z) => F.world?.ground?.(x, y, z) || null;
  const waterAt = (x, z) => { const w = R.nature?.waterAt?.(x, z); if (w != null) return w; const q = F.world?.waterAt?.(x, z); return q && q.kind !== 'lava' && q.y !== undefined && !R.nature ? q.y : null; };
  const lavaAt = (x, z) => { for (const l of lavas) { const y = l.levelAt(x, z); if (y !== null) return y; } return null; };
  const keep = h => { handles.add(h); return h; };

  function nearestActor(x, y, z, reach = 1.5) {
    let best = null, bd = reach;
    for (const a of actors()) { if (a.gone || !a.visible) continue; const e = a.eye || a.pos, d = Math.hypot(e[0] - x, e[1] - y, e[2] - z) / Math.max(1, (a.h || 1.8) / 1.8); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  function headOf(a, out) {
    const f = figOf(a), s = f?.socket?.('head');
    if (s && f.root?.parent && f.loaded !== false) { s.getWorldPosition(_v); out[0] = _v.x; out[1] = _v.y; out[2] = _v.z; return out; }
    const e = a.eye || a.pos; out[0] = e[0]; out[1] = e[1] + (a.headSize || .25) * .6; out[2] = e[2]; return out;
  }

  // ------------------------------------------------------------ services for recipes
  const S = {
    root, get world() { return F.world; },
    drop(h) { handles.delete(h); lavas.delete(h); },
    actors, waterAt, lavaAt,
    actorsNear(x, z, r) { let out = null; for (const a of actors()) if (a.visible && !a.gone && Math.abs(a.pos[0] - x) < r && Math.abs(a.pos[2] - z) < r) (out ||= []).push(a); return out; },
    propOf(obj) { for (const p of R.g?.props?.values() || []) if (p.broken && Math.abs(p.pos[0] - obj.position.x) < .01 && Math.abs(p.pos[2] - obj.position.z) < .01) return p; return null; },
    ground(x, y, z) { const g = groundHit(x, y, z); let h = g ? g.y : F.world ? y - 50 : 0; const w = waterAt(x, z) ?? lavaAt(x, z); if (w != null && w > h && w <= y + .5) h = w; return h; },
    cast(o, d, max) { return F.world?.ray?.(o, d, max) || null; },
    windX: () => R.wind.x, windZ: () => R.wind.y,
    sunDir: () => R.lightDir || R.sunDir,
    expo: () => expo,
    flashK() {
      const k = TUNE.on.flashes ? R.settings?.flash ?? 1 : 0; if (k <= 0) return 0;
      flashes = flashes.filter(t => time - t < 1); flashes.push(time);
      return flashes.length > TUNE.flashMaxPerSec * 2 ? k * .3 : k;
    },
    light(pos, c, i, dur, range) { if (TUNE.on.lights && TUNE.on.flashes) R.flash?.(pos, Array.isArray(c) ? new THREE.Color(...c) : c, i, dur, range); },
    decal(kind, pos, n, o = {}) {
      if (pos && n[1] > .7) { const g = groundHit(pos[0], pos[1] + .1, pos[2]); if (!g && F.world) return null; const w = waterAt(pos[0], pos[2]) ?? lavaAt(pos[0], pos[2]); if (w != null && w > pos[1] - .02) return null; if (g) pos = [pos[0], g.y, pos[2]]; }
      return F.decal(kind, pos, n, o);
    },
    hazeHandle(r) {
      if (!TUNE.on.haze || !R.addHaze || R.q.level < 2) return null;
      const h = { pos: new THREE.Vector3(0, -1e4, 0), r }, off = R.addHaze(h);
      return { set(p, rr) { h.pos.set(p[0], p[1], p[2]); if (rr) h.r = rr; }, remove: off };
    },
    haze(pos, r, dur) { const h = S.hazeHandle(r); if (h) { h.set(pos); S.after(dur, h.remove, h.remove); } },
    ripple(pos, k) { if (R.nature?.waterAt?.(pos[0], pos[2]) == null) return false; R.nature.ripple(pos, k); return true; },
    chunks(surf, pos, dir, n, size) { if (!noChunks) phys.chunks(surf, pos, dir, n, size); },
    after(sec, fn, cancel) { timers.push({ t: sec, fn, cancel }); },
    spawn: (n, o) => F.spawn(n, o),
    timed(name, o, dur, done) {
      // a scene that runs its own swirl on the same actor wins
      if (o.actor && emitters.some(e => e.name === name && e.o.actor === o.actor && !e.dying)) return null;
      const h = F.emit(name, { ...o, _timed: dur }); h.E.done = done; return h;
    },
    jet(from, to, dur, s, done) {
      from = arr(from); const L = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
      const speed = Math.max(TUNE.dragonSpeedMps, L / .12);
      S.timed('dragon_fire', { pos: from, to, scale: s, speed }, dur);
      S.after(.1, done);
    },
    playing: () => !!R.g && !R.g.cine && !!R.g.player,
    // How much of a fire burst to show at a spot: less on top of a jet or a burst that just happened.
    burstShare(x, y, z) {
      const near = (a, b, c) => Math.hypot(a - x, b - y, c - z) < 3;
      let k = 1;
      if (emitters.some(e => e.end && !e.dead && near(...e.end))) k = TUNE.fireBurstOnJet;
      bursts = bursts.filter(b => time - b[3] < .8);
      if (bursts.some(b => near(b[0], b[1], b[2]))) k = Math.min(k, .35);
      bursts.push([x, y, z, time]); return k;
    },
    halo(e, sec) {
      const a = e.o.actor || nearestActor(e.x, e.y, e.z);
      if (a?.effects?.dizzy && figOf(a)?.fx?.dizzy) return;
      if (a && halos.get(a) > time) return;
      if (a) halos.set(a, time + sec * .8);
      const hs = Math.max(.22, a?.headSize || .3) * e.s, c = [e.x, e.y + hs * .6, e.z], n = 5;
      for (let i = 0; i < n; i++) {
        const p = toon(K.p('star', c[0], c[1], c[2], sec, hs * 1.1), e.c || '#ffd83a', 1.4);
        set(p, { fin: .08, fout: .2, spin: 4, soft: false });
        p.fn = q => { if (a && !a.gone) headOf(a, c); const t = q.t * 5 + i * 6.283 / n, pop = Math.min(1, q.t * 6); q.x = c[0] + Math.cos(t) * hs * 1.3 * pop; q.z = c[2] + Math.sin(t) * hs * 1.3 * pop; q.y = c[1] + hs * .3 + Math.sin(t * 2) * hs * .15; };
        p.fn(p);
      }
    },
    shaft(E) {
      if (!R.addShaft) return null;
      const d = S.sunDir(), L = E.box[1] / Math.max(.3, d.y), to = [E.x, E.gy, E.z];
      return R.addShaft({ from: [to[0] + d.x * L, to[1] + d.y * L, to[2] + d.z * L], to, r: E.box[0] * .25, color: E.c ?? undefined, intensity: E.o.intensity ?? .8, noise: .7 });
    },
    lavaBurst(p, k) { for (const l of lavas) if (l.levelAt(p[0], p[2]) !== null) { l.burst([p[0], l.y, p[2]], k); return; } },
  };
  let noChunks = false, bursts = [], clearK = 0;
  const phys = createPhysics(R, S, rnd);

  // ------------------------------------------------------------ emitters
  const kindOf = c => { if (c == null) return 0; const [r, g, b] = rgb(c); return b > r * 1.2 && b > g ? 2 : g > r * 1.2 && g > b ? 3 : 0; };
  function apply(E, o) {
    Object.assign(E.o, o);
    const p = arr(o.pos || o.at); if (p) { E.x = p[0]; E.y = p.length === 2 ? S.ground(p[0], 1e3, p[1]) : p[1]; E.z = p[p.length === 2 ? 1 : 2]; }
    if (o.scale !== undefined) E.s = o.scale || 1;
    if (o.color !== undefined) { E.c = o.color ?? null; E.kind = kindOf(E.c); if (E.lamp && E.c != null) { const c = rgb(E.c); E.lamp.color.setRGB(...c); } }
    if (o.dir !== undefined) E.dir = norm(o.dir);
    if (o.to !== undefined) E.to = arr(o.to);
    if (o.size !== undefined) E.box = typeof o.size === 'number' ? [o.size, o.size, o.size] : o.size;
  }
  function heldTip(a, slot, out) {
    const f = R.figures?.get(a), obj = f?.held?.[slot]?.obj; if (!obj?.parent) return null;
    const u = obj.userData;
    if (!u.fxTip) {
      const fl = u.flame;
      if (fl?.isObject3D) u.fxTip = fl;
      else if (Array.isArray(fl)) u.fxTip = new THREE.Vector3().fromArray(fl);
      else {
        obj.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert(), bb = new THREE.Box3();
        obj.traverse(m => { if (m.isMesh && m.geometry) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); bb.union(_b.copy(m.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))); } });
        u.fxTip = bb.isEmpty() ? new THREE.Vector3(0, 0, .5) : new THREE.Vector3((bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, bb.max.z - .03);
      }
    }
    if (u.fxTip.isObject3D) u.fxTip.getWorldPosition(out); else obj.localToWorld(out.copy(u.fxTip));
    return out;
  }
  function place(E) {
    const a = E.o.actor;
    if (a && (E.o._timed || E.o._auto) && !E.o.socket) { E.x = a.pos[0]; E.y = a.pos[1] + (E.o.up || 0); E.z = a.pos[2]; }
    if (a && E.o.socket && E.D.fire && E.name !== 'dragon_fire') { if (heldTip(a, E.o.socket, _v)) { E.x = _v.x; E.y = _v.y; E.z = _v.z; E.wait = false; } else E.wait = !!E.o._auto; }
    if (E.o.follow && !E.o.pos) {
      cam.getWorldDirection(_v); const d = Math.max(E.box[0], E.box[2]) * .3;
      E.x = cam.position.x + _v.x * d; E.z = cam.position.z + _v.z * d;
      const g = S.ground(E.x, cam.position.y + 2, E.z); E.y = g < cam.position.y - 30 ? cam.position.y - 2 : g;
    }
    if (E.o.attach?.isObject3D) { E.o.attach.getWorldPosition(_v); E.x = _v.x; E.y = _v.y; E.z = _v.z; }
    if (Math.abs(E.x - E.gx) + Math.abs(E.z - E.gz) + Math.abs(E.y - E.gyy) > .3) { E.gy = S.ground(E.x, E.y + .1, E.z); if (E.gy < E.y - 40) E.gy = E.y; E.gx = E.x; E.gz = E.z; E.gyy = E.y; }
    E.obj.position.set(E.x, E.y, E.z);
  }
  function lampFor(E) {
    const L = E.D.light; if (!L || E.o.light === false || !TUNE.on.lights || !R.addLight) return;
    // leave the lighting to an authored flickering lamp beside this fire
    if (E.o.light === undefined && E.D.fire && !E.o.actor && R.lights?.list?.some(l => l.flicker && !l.d.fx && Math.hypot(l.l.position.x - E.x, l.l.position.y - E.y - .5, l.l.position.z - E.z) < 1.8 * Math.max(1, E.s))) return;
    const c = E.c != null ? rgb(E.c) : rgb(L[0]), k = (typeof E.o.light === 'number' ? E.o.light : 1) * Math.min(4, E.s * E.s < 1 ? Math.max(.4, E.s) : E.s);
    E.lampI = L[1] * k;
    E.lamp = R.addLight({ pos: [E.x, E.y + L[3] * E.s, E.z], color: new THREE.Color(...c), intensity: E.lampI, range: L[2] * clamp(Math.sqrt(E.s), .6, 2.5), flicker: E.D.fire ? (E.name === 'candle' ? .4 : 1) : .3, dynamic: !!(E.o.actor || E.o._timed || E.D.prio), priority: E.D.prio || 1, halo: E.D.halo ?? .5, fx: true, passing: !!(E.D.prio || (E.o._timed && E.o._timed < 8) || !E.D.fire) });
  }
  function run(E, dt) {
    const D = E.D; K.keep = E.keep; K.clear = !!D.clear || (!!D.fire && !E.o.fixed && !E.o.actor && !!E.o.size) || (!!D.fire && !E.o.actor && E.name !== 'candle' ? 2 : false);
    D.tick?.(K, E, dt);
    if (D.emit && !E.dying) {
      const rate = (typeof D.rate === 'function' ? D.rate(E) : D.rate) * (E.o.rate ?? 1) * Math.max(D.fire ? .5 : .3, K.q) * E.lod;
      E.n += rate * dt; let guard = 400;
      while (E.n >= 1 && guard--) { E.n--; D.emit(K, E); }
      if (guard <= 0) E.n = 0;
    }
    K.keep = false; K.clear = false;
  }
  function begin(E) {
    E.live = true; place(E); lampFor(E);
    if (E.D.haze) E.hz0 = S.hazeHandle(E.D.haze[1] * E.s);
    K.keep = E.keep; E.D.start?.(K, E); K.keep = false;
    const warm = E.o.warm ?? (E.o.fixed || E.o.keep || E.D.ambient ? E.D.warm || 0 : E.D.fire && !E.D.tick ? .3 : 0);
    if (warm > 0 && E.D.emit) {
      // pre-run so that lasting effects are already under way when first seen
      const steps = Math.ceil(warm / .25);
      for (let i = 0; i < steps; i++) { const n0 = P.list.length; E.t += .25; run(E, .25); for (let j = n0; j < P.list.length; j++) P.list[j].pre = (steps - i) * .25; }
      for (let j = P.list.length - 1; j >= 0; j--) { const p = P.list[j]; if (!p.pre) continue; const s = p.pre; p.pre = 0; advance(p, s); if (p.t >= p.life) P.kill(j); }
    } else if (E.D.tick && E.D.ambient) for (let i = 0; i < 8; i++) run(E, 0);
  }
  function advance(p, s) {
    const n = Math.ceil(s / .1), h = s / n;
    for (let i = 0; i < n && p.t < p.life; i++) {
      p.t += h; p.fn?.(p, h, p.t / p.life);
      if (p.drag) { const k = Math.exp(-p.drag * h); p.vx *= k; p.vy *= k; p.vz *= k; }
      p.vy -= p.grav * h;
      if (p.wind) { const k = Math.min(1, p.wind * h); p.vx += (R.wind.x * 1.5 - p.vx) * k; p.vz += (R.wind.y * 1.5 - p.vz) * k; }
      p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;
      if (p.hit && p.y < p.floor) { p.y = p.floor; if (p.hit === 2) p.t = p.life; else { p.vx = p.vy = p.vz = p.grav = 0; p.fn = null; if (p.face === 5) p.face = 2; p.hit = 0; } }
    }
  }
  function finish(E) {
    if (E.dead) return; E.dead = true;
    if (E.live) E.D.stop?.(K, E);
    E.lamp?.remove(); E.hz0?.remove(); E.obj.removeFromParent();
    const i = emitters.indexOf(E); if (i >= 0) emitters.splice(i, 1);
    E.done?.();
  }

  // ------------------------------------------------------------ characters
  function watch(dt) {
    const cp = cam.position;
    for (const a of actors()) {
      if (a.gone) continue;
      let b = bodies.get(a);
      if (!b) bodies.set(a, b = { x: a.pos[0], z: a.pos[2], d: 0, held: {}, acc: 0 });
      b.seen = time;
      const far = (a.pos[0] - cp.x) ** 2 + (a.pos[2] - cp.z) ** 2 > 45 * 45;
      // held flames
      if (TUNE.on.heldFlames) {
        for (const s in b.held) if (a.held?.[s] !== b.held[s].id || !a.visible) { b.held[s].h?.stop(); delete b.held[s]; }
        for (const s in a.held || {}) {
          const id = a.held[s], H = HELD[id]; if (!H || !a.visible || a.data?.lit === false) continue;
          const own = emitters.some(e => e.o.actor === a && e.o.socket === s && !e.o._auto && e.D.fire && !e.dying);
          let h = b.held[s];
          if (own || snuffed.get(a)?.has(s)) { if (h?.h) { h.h.stop(); h.h = null; } continue; }
          if (!h) b.held[s] = h = { id, h: F.emit(H[0], { actor: a, socket: s, pos: a.pos, scale: H[1] * clamp((a.h || 1.8) / 1.8, .5, 2), _auto: true }) };
        }
      }
      if (far || !a.visible) { b.x = a.pos[0]; b.z = a.pos[2]; continue; }
      // footsteps
      const mv = Math.hypot(a.pos[0] - b.x, a.pos[2] - b.z); b.x = a.pos[0]; b.z = a.pos[2];
      if (TUNE.on.footsteps && R.q.level >= 1 && mv < 3) {
        b.d += mv; const k = clamp((a.h || 1.8) * (a.size || 1) / 1.8, .4, 5);
        if (b.d > TUNE.stepEveryM * k) {
          b.d = 0;
          if (a.grounded !== false && a.mode !== 'fly' && !a.mount && (a.speed > TUNE.stepMinSpeed * Math.sqrt(k) || k > 2.5)) F.spawn('step', { pos: [a.pos[0], a.pos[1], a.pos[2]], scale: k, surface: a.surface, dir: [-(a.dir?.[0] || 0), 0, -(a.dir?.[2] || 0)] });
        }
      }
      // body effects
      const fx = a.effects; if (!fx || !TUNE.on.bodyFx) continue;
      const h = (a.h || 1.8) * (a.size || 1), r = (a.r || .3) * (a.size || 1);
      const each = (rate, fn) => { for (let n = Math.floor(rate * dt * K.q + rnd()); n > 0; n--) { const t = rnd() * 6.283; fn(a.pos[0] + Math.cos(t) * r, a.pos[1] + rnd() * h, a.pos[2] + Math.sin(t) * r); } };
      const sc = clamp(h / 1.8, .3, 4);
      if (fx.sparkle) each(18 * fx.sparkle, (x, y, z) => set(v(glow(K.p(rnd() < .5 ? 'sparkle' : 'core', x, y, z, .9, .22 * sc, 0), '#ffe890', 5), 0, -.3, 0), { twinkle: 20, grav: .4 }));
      if (fx.magic) each(24 * fx.magic, (x, y, z) => set(v(glow(K.p(rnd() < .5 ? 'sparkle' : 'core', x, y, z, 1.1, .25 * sc, 0), '#ffc860', 5), 0, 1 * sc, 0), { twinkle: 18, turb: 2 }));
      if (fx.wet) each(8 * fx.wet, (x, y, z) => set(lit(K.p('blob', x, y, z, 1, .03 * sc), '#c8e0f0', .8), { face: STRETCH, asp: .02, grav: 9.8, floor: a.pos[1], hit: 2, fin: 0, soft: false }));
      if (fx.soot) each(3 * fx.soot, (x, y, z) => { const p = smoke(K, x, a.pos[1] + h * .8, z, 1.6, .2 * sc, .7 * sc, '#3a3634', .35); v(p, 0, .8, 0); p.drag = .5; });
      if (fx.dizzy && !figOf(a)?.fx?.dizzy && !(halos.get(a) > time)) S.halo({ x: a.pos[0], y: a.pos[1] + h, z: a.pos[2], s: 1, o: { actor: a } }, 1.5);
    }
    for (const [a, b] of bodies) if (b.seen !== time) { for (const s in b.held) b.held[s].h?.stop(); bodies.delete(a); }
  }

  // ------------------------------------------------------------ API
  const F = {
    root, world: null, tune: TUNE, particles: P, physics: phys,
    get emitters() { return emitters; },
    async preload(names = []) { await load(); if (names.some?.(n => /lava/.test(n))) await loadLava(R); },
    setWorld(world, d) { F.world = world; if (R.capture) rand = random(99); if ((d?.water || []).some(w => w.kind === 'lava') || d?.look?.lava) loadLava(R); },

    // One shot. o: { pos, dir, to, from, normal, scale, color, surface, size, actor, figure }
    spawn(name, o = {}) {
      const fn = BURSTS[name];
      if (!fn) { if (EMITTERS[name]) return S.timed(name, o, o.dur || 1.5); if (!warned.has(name)) { warned.add(name); console.warn(`fx: unknown effect ${name}`); } return; }
      let p = arr(o.pos || o.at) || (o.actor?.pos && [...o.actor.pos]); if (!p) return;
      if (p.length === 2) p = [p[0], S.ground(p[0], 1e3, p[1]), p[1]];
      if (!loading) load();
      let [x, y, z] = p, s = o.scale || 1;
      if (o.size && !o.scale && Array.isArray(o.size)) s = clamp(Math.cbrt(o.size[0] * o.size[1] * Math.max(.5, o.size[2])) / .9, .5, 4);
      if ((x - cam.position.x) ** 2 + (z - cam.position.z) ** 2 > (250 * Math.max(1, s)) ** 2) return;
      let a = o.actor, dir = norm(o.dir || o.normal);
      if (!dir && (name === 'heart_smoke' || name === 'breath_mist' || name === 'spit' || name === 'tears' || name === 'roar_wave')) {
        a ||= nearestActor(x, y, z, 2.5);
        if (a) {
          dir = [Math.sin(a.yaw), name === 'heart_smoke' ? .15 : 0, Math.cos(a.yaw)]; dir = norm(dir);
          if (name === 'heart_smoke') { const f = figOf(a); if (f?.hasSocket?.('mouth')) { f.socket('mouth').getWorldPosition(_v); x = _v.x; y = _v.y; z = _v.z; } }
        }
      }
      if (a && !o.up && Math.abs(y - a.pos[1]) < .01 && LIFT[name]) y += (a.h || 1.8) * (a.size || 1) * LIFT[name];
      const g = groundHit(x, y + .1, z); let gy = g ? g.y : F.world ? y - 50 : Math.min(0, y);
      const w = waterAt(x, z), wy = w != null && w >= gy - .05 && y < w + .6 ? w : undefined;
      let surf = surfName(o.surface || g?.surface);
      if (wy !== undefined) { gy = w; if (R.nature?.waterKind?.(x, z) === 'mud') surf = 'mud'; }
      const e = { x, y, z, s, dir, to: arr(o.to), from: arr(o.from), c: o.color ?? null, surf, gy, wy: surf === 'mud' && wy !== undefined && /dust|land|step|splash/.test(name) ? undefined : wy, o, F: S };
      if (surf === 'mud' && wy !== undefined && name === 'splash') name = 'mud_splash', e.y = wy;
      const prev = noChunks; noChunks = !!o.nochunks || (!!o.size && !!g);
      K.floor = gy; K.keep = false;
      try { (BURSTS[name] || fn)(K, e); } finally { noChunks = prev; K.floor = -1e4; }
    },

    // Lasting. o: { pos, dir, to, size, scale, color, rate, light }. Returns { object, set(o), stop() }.
    emit(name, o = {}) {
      const D = EMITTERS[name];
      const obj = new THREE.Object3D(); obj.name = 'fx:' + name;
      if (!D) {
        if (BURSTS[name]) { // a one-shot used as an emitter repeats
          let cur = { ...o }, on = true; const tick = () => { if (!on) return; F.spawn(name, cur); S.after(cur.every || 1 / (cur.rate || 1), tick); }; tick();
          return { object: obj, set(q) { Object.assign(cur, q); }, stop() { on = false; } };
        }
        if (!warned.has(name)) { warned.add(name); console.warn(`fx: unknown emitter ${name}`); }
        return { object: obj, set() {}, stop() {} };
      }
      if (!loading) load();
      const E = { name, D, o: {}, obj, x: 0, y: 0, z: 0, s: 1, c: null, kind: 0, dir: null, to: null, box: (o.follow && D.wide) || D.box || [1, 1, 1], t: 0, n: .6 + rnd() * .4, k: 1, lod: 1, F: S, gy: 0, gx: 1e9, gz: 0, gyy: 0, keep: !o._timed && !o._auto && o.keep !== false, live: false, dying: false, left: o._timed || o.dur || 0 };
      apply(E, o);
      if (o.actor && !o.pos) { E.x = o.actor.pos[0]; E.y = o.actor.pos[1] + (o.up || 0); E.z = o.actor.pos[2]; }
      if (o.actor && !o._timed && !o._auto) for (const e of [...emitters]) if (e.name === name && e.o.actor === o.actor && (e.o._timed || (e.o._auto && e.o.socket === o.socket))) finish(e);
      if (o.actor && o.socket && !o._auto) snuffed.get(o.actor)?.delete(o.socket);
      // one mouth breathes one jet at a time
      if (o.actor && D.solo) for (const e of emitters) if (e.name === name && e.o.actor === o.actor && !e.dying) { if (e.live) e.dying = true; else finish(e); }
      if (D.prio || o._timed) E.k = .05;
      obj.position.set(E.x, E.y, E.z); root.add(obj);
      emitters.push(E);
      const h = {
        object: obj, E,
        set(q = {}) { apply(E, q); if (q.on === false || q.lit === false) E.off = true; else if (q.on || q.lit) E.off = false; return h; },
        stop() {
          if (E.dead || E.dying) return;
          if (E.o.actor && E.o.socket && D.fire && !E.o._auto) { if (!snuffed.has(E.o.actor)) snuffed.set(E.o.actor, new Set()); snuffed.get(E.o.actor).add(E.o.socket); }
          if (!E.live || (!D.fade && !D.fire)) return finish(E);
          E.dying = true;
        },
      };
      h.remove = h.stop;
      return h;
    },

    // Break into physical pieces. o: { dir, force, surface, point, pieces, life }
    shatter(obj, o = {}) { phys.shatter(obj, { ...o, dir: norm(o.dir) }); },
    restore(obj) { phys.restore(obj); },
    // Cosmetic rigid body. o: { vel, spin, mass, bounce, life }
    body: (obj, o = {}) => phys.body(obj, o),
    debris: (surface, pos, o = {}) => phys.chunks(surface, arr(pos), norm(o.dir), o.count || 8, o.size || .15, o),
    // o: { from, to, kind: 'rope'|'chain'|'vine', sag, width, length, load }
    rope: (o = {}) => keep(createRope(R, S, o)),
    // o: { kind, w, h, pos, yaw, color, material, map, pin }
    cloth: (o = {}) => keep(createCloth(R, S, o)),
    // o: { from, to, width, sag } -> { object, heightAt(u), sway(amount), burn(u), drop(), set(o), reset(), remove() }
    bridge: (o = {}) => keep(createBridge(R, S, K, o)),
    // o: { y, area | disc | poly | path }
    lava(o = {}) { const h = keep(createLava(R, S, K, o)); lavas.add(h); return h; },

    decal(kind, pos, normal = [0, 1, 0], o = {}) {
      const max = TUNE.maxDecals[R.q.level]; if (!max || !TUNE.on.decals || !R.nature?.decal || !pos) return null;
      pos = arr(pos); decals = decals.filter(d => d.parent);
      const size = o.size || 2;
      if (decals.some(d => d.userData.kind === kind && Math.hypot(d.userData.at[0] - pos[0], d.userData.at[2] - pos[2]) < size * .3)) return null;
      while (decals.length >= max) decals.shift().userData.dispose?.();
      const m = R.nature.decal(kind, pos, arr(normal), { life: TUNE.decalLifeSec, ...o });
      if (!m) return null;
      m.userData.kind = kind; m.userData.at = pos; root.add(m); decals.push(m); return m;
    },

    update(dt, rdt, camera) {
      quality();
      dt = Math.min(Math.max(dt || 0, 0), .25);
      const c = camera || cam;
      // glowing sprites keep a steady brightness across moods
      const L = R.look; expo = L ? clamp(Math.pow((L.key || .2) / .2, .45) / Math.sqrt(L.exposure || 1), .45, 1.2) : 1;
      P.uni.uExpo.value = expo;
      if (dt > 0) {
        time += dt;
        for (let i = timers.length - 1; i >= 0; i--) { const t = timers[i]; if ((t.t -= dt) <= 0) { timers.splice(i, 1); t.fn(); } }
        watch(dt);
        for (const E of [...emitters]) {
          if (E.dead) continue;
          const D = E.D, far = (D.far || TUNE.cullM) * Math.max(1, E.s) + Math.max(E.box[0], E.box[2]) * .5;
          const d = E.o.follow && !E.o.pos ? 0 : Math.hypot(E.x - c.position.x, E.y - c.position.y, E.z - c.position.z);
          if (E.left && (E.left -= dt) <= 0) { E.left = 0; if (E.live) E.dying = true; else { finish(E); continue; } }
          if ((E.o._auto || E.o._timed) && E.o.actor?.gone) { finish(E); continue; }
          if (!E.live) { if (d > far && !D.prio) continue; begin(E); }
          if (d > far && !E.dying) { if (E.vol) E.vol.visible = false; continue; }
          if (E.vol) E.vol.visible = true;
          E.lod = d > 50 && !D.prio ? .5 : 1;
          E.t += dt;
          if (E.dying || E.off) { E.k -= dt / (D.fade || .3); if (E.k <= 0) { E.k = 0; if (E.dying) { finish(E); continue; } } }
          else if (E.k < 1) E.k = Math.min(1, E.k + dt / (D.fade ? .2 : .3));
          place(E);
          if (E.lamp) { E.lamp.intensity = E.wait ? 0 : E.lampI * E.k; if (!D.tick) E.lamp.position.set(E.x, E.y + D.light[3] * E.s, E.z); }
          if (E.hz0) E.hz0.set([E.x, E.k > .1 ? E.y + D.haze[0] * E.s : -1e5, E.z]);
          if ((E.k > 0 || D.tick) && !E.wait) run(E, dt);
        }
        for (const h of [...handles]) h.update(dt);
        phys.update(dt);
        P.update(dt, time);
      }
      c.updateMatrixWorld();
      // during play, big flames part in front of the hero
      const hero = R.g?.player, want = TUNE.on.clear && hero && hero.visible !== false && !hero.gone && !R.g.cine ? 1 : 0;
      clearK = dt > 0 && !R.capture ? clearK + clamp(want - clearK, -dt * TUNE.clearFadePerSec, dt * TUNE.clearFadePerSec) : want;
      const U2 = P.uni.uClear.value;
      let nk = 1;
      if (hero && clearK > 0) {
        const h = (hero.h || 1.8) * (hero.size || 1), m = hero.chest || [hero.pos[0], hero.pos[1] + h * .6, hero.pos[2]];
        U2.set(m[0], (m[1] + hero.pos[1] + h * .5) / 2, m[2], Math.max(.15, h * TUNE.clearRadius));
        // close cameras keep flame that is as far off as the hero
        nk = clamp(Math.hypot(m[0] - c.position.x, m[1] - c.position.y, m[2] - c.position.z) * .8 / TUNE.clearNearM[1], .1, 1);
        P.sight = { at: [U2.x, U2.y, U2.z], r: U2.w, k: clearK };
      } else { U2.w = 0; P.sight = null; }
      P.uni.uClear2.value.set(1 - (1 - TUNE.clearKeep) * clearK, TUNE.clearNearM[0] * nk, TUNE.clearNearM[1] * nk, 0);
      P.draw(c, time);
    },

    // Remove transient effects between scenes. Lasting handles made by a set view survive until removed.
    clear() {
      S.clearing = true;
      for (const E of [...emitters]) if (!E.keep || E.dying) finish(E);
      S.clearing = false;
      for (const t of timers) t.cancel?.(); timers = [];
      for (const b of bodies.values()) b.held = {};
      bodies.clear(); halos.clear(); bursts = [];
      P.clear(false); phys.clear(false);
      for (const d of decals) d.userData.dispose?.(); decals = [];
      R.lights?.clearFlashes?.();
      for (const h of handles) if (h.span && !h.persist) h.reset();
    },
    clearSet() {
      F.clear();
      for (const E of [...emitters]) { E.done = null; finish(E); }
      for (const h of [...handles]) h.remove();
      handles.clear(); lavas.clear(); P.clear(true); phys.clear(true); F.world = null;
    },
    trim() { phys.trim(); },
  };
  R.fx = F;
  return F;
}
// Effects aimed at an actor without a height land on the body rather than the feet.
const LIFT = { hit: .6, hit_big: .6, bonk: .85, stars: .95, sparkle: .55, magic_burst: .5, transform: .5, transform_sunset: .5, transform_sunrise: .5, transform_grand: .5, poof: .5, notes: 1, tears: .9, fairy_dust: .8, stink: .6, feathers: .6, clang: .6, hearts: 1, zzz: 1 };

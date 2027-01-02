// Effects. `play` answers g.fx(); `update` keeps g.emitters alive. See README.md.
import * as THREE from '../gfx/three.js';
import { FX, col } from './particles.js';
import { BURSTS, AT_HEAD, GREEN, GOLD } from './bursts.js';
import { EMIT } from './emitters.js';
import { G, S } from './sprites.js';
import { FXT, FXON, rand, rr, rs } from './tuning.js';

const V3 = p => (Array.isArray(p) ? new THREE.Vector3(p[0], p[1], p[2]) : new THREE.Vector3(p.x, p.y || 0, p.z));
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), fwdOf = a => (a.fwd ? V3(a.fwd) : new THREE.Vector3(Math.sin(a.yaw || 0), 0, Math.cos(a.yaw || 0)));
const finite = p => p && Number.isFinite(p.x + p.y + p.z);
const SHOTS = new Set(['laser', 'zap', 'zapGold', 'muzzle']);
const WRAPS = new Set(['beamIn', 'beamOut', 'appear', 'shimmer', 'poof', 'alarm', 'tears', 'spit']);
const LEGACY = { fire: 'fire', smoke: 'smoke', embers: 'embers', mist: 'mist', sparkle: 'glitter' };
const GUNS = /^(blaster|rifle|raygun|ring|flamer|scanner|hairdryer|shaving)$/;
const num = v => (v === true ? 1 : +v || 0);

class Live {
  constructor(F, e, def) {
    Object.assign(this, { F, e, def, o: e.o || {}, p: V3(e), prev: V3(e), vel: new THREE.Vector3(), to: new THREE.Vector3(), dir: new THREE.Vector3(0, 1, 0), len: 1, aim: false,
      s: e.scale || 1, k: 0, fade: 0, t: 0, dt: 0, tinted: e.color !== undefined && e.color !== null, who: e.on?.isActor ? e.on : null, thing: e.on?.isProp ? e.on : null, target: null, vols: [], light: null, cnt: [rand(), rand(), rand(), rand()], dead: false, seen: false });
  }
  vol(kind, c) { const m = this.F.vol.get(kind, c); this.vols.push(m); return m; }
  lamp(c, i, range) { if (this.o.light === false) return null; this.light = this.F.lamp(c, i, range); this.light?.pos.copy(this.p); return this.light; }
  // How many to spawn this frame at `rate` a second.
  n(rate, ch = 0) { const a = (this.cnt[ch] += rate * this.dt * this.F.k * Math.min(2, this.k) * (this.lod ?? 1)); const n = Math.min(60, Math.floor(a)); this.cnt[ch] = n >= 60 ? 0 : a - n; return n; }
  hit(p) { if (this.center) { this.hitD.subVectors(p, this.center).normalize(); this.hitT = 0; } }
}

export class Effects {
  constructor(V) {
    this.V = V; this.fx = new FX(V.R, V); this.live = new Map(); this.dying = []; this.own = []; this.root = this.fx.root;
    const F = this.fx; F.recipes = BURSTS; F.owner = this;
    F.litNear = (p, r) => (V.R.lights || []).some(l => l.i > 0 && l.pos.distanceTo(p) < r);
    F.jetAt = p => this.jetAt(p);
    F.wash = (c, k) => { this.washC.r += c.r * k; this.washC.g += c.g * k; this.washC.b += c.b * k; };
    F.haze = (c, k, dens = 0) => { if (k > this.hazeK) { this.hazeK = k; this.murkK = dens; col(c, this.hazeC); } };
    F.wantWarp = (kind, k, L) => { F.warp.want[kind] = Math.max(F.warp.want[kind], Math.min(1, k)); this.warpBy[kind] = L; };
    F.play = (name, L) => this.play({ name, p: L.p, on: L.who, scale: L.s, color: L.e.color, o: { at: L.who || L.p } });
    this.washC = new THREE.Color(0, 0, 0); this.hazeC = new THREE.Color(); this.hazeK = 0; this.murkK = 0; this.warpBy = {}; this.warpDir = new THREE.Vector3(0, 0, 1); this.lastCam = new THREE.Vector3(); this.camVel = new THREE.Vector3();
    this.bodies = new Map(); this.warned = new Set(); this.age = 0; this.recent = [];
  }
  async load() { await this.fx.load(); this.warm(); }
  // Compile the shared programs up front so the first blast does not hitch.
  warm() {
    const R = this.V.R, F = this.fx; if (this.warmed === F.glow || !R.r?.compile) return; this.warmed = F.glow;
    try {
      const ms = [F.glow.mesh, F.soft.mesh, F.icon.mesh, F.rib.mesh, F.scars.mesh, F.debris.kinds[0].m], was = ms.map(m => m.visible);
      ms.forEach(m => { m.visible = true; });
      const vols = R.q.detail ? ['aura', 'shell', 'column'].map(k => F.vol.get(k)) : [];
      R.r.compile(F.root, R.cam, R.scene);
      ms.forEach((m, i) => { m.visible = was[i]; }); vols.forEach(m => F.vol.put(m));
    } catch { /* warming is optional */ }
  }
  clear() {
    for (const L of this.live.values()) this.drop(L); for (const L of this.dying) this.drop(L); for (const L of this.own) this.drop(L);
    this.live.clear(); this.dying = []; this.own = []; this.bodies.forEach(b => b.light?.off()); this.bodies.clear();
    this.fx.clear(); this.age = 0; this.recent = []; this.warpBy = {};
    if (this.V.R.sky) this.V.R.sky.starDim = 1;
  }
  setQuality() { const own = this.own.map(L => L.e); this.clear(); this.fx.setQuality(); for (const e of own) this.own.push(this.make(e)); }

  // A set has been built.
  enter(B, look, g) {
    this.g = g; this.B = B;
    const def = g?.set || B?.def || {}, env = this.fx.env, id = typeof g?.look === 'string' ? g.look : g?.look?.base || '';
    env.set = g?.setId || ''; env.look = id; env.world = g?.world || null; env.room = def.room || null; env.terrain = !!def.terrain;
    env.vacuum = def.floor === null; env.indoor = !!look?.indoors || !!look?.noSky;
    env.outside = env.indoor && look?.sky === 'space' && !look?.noSky && !!def.room;
    env.sand = !!def.terrain && /desert|dune|beach|night|dusk|golden|sunset/.test(`${id} ${env.set}`);
    env.stone = /temple|chapel|palace/.test(id);
    env.groundC = this.V.R.groundC || this.V.R.placeGround || null;
    env.ground = env.vacuum || !g ? null : (x, z, y) => {
      if (env.outside && this.beyond(x, y, z)) return -Infinity;
      return g.world.ground(x, z, y);
    };
    env.space = env.vacuum;
    const w = look?.wind ?? 1; env.wind.set(0.9 * w, 0, 0.4 * w);
    this.age = 0; this.tunnels = null;
    for (const f of B?.flames || []) this.own.push(this.make({ name: f.fx, x: f.at[0], y: f.at[1], z: f.at[2], scale: f.scale ?? 1, color: f.color, o: { ...f, own: true, light: f.light ?? false }, k: 1 }));
  }
  beyond(x, y, z) { const r = this.fx.env.room; return x < r[0] - 4 || x > r[3] + 4 || z < r[2] - 4 || z > r[5] + 4 || y < r[1] - 6 || y > r[4] + 6; }
  // Effects seen through a cabin window happen in space.
  place(p) { const env = this.fx.env; env.space = env.vacuum || (env.outside && this.beyond(p.x, p.y, p.z)); }

  event(e) {
    if (e.type === 'skipped') { // drop what was mid-flight before the skip
      const F = this.fx; F.clearing = true; for (const s of F.seqs) if (s.fn) s.end?.(); F.seqs = []; F.clearing = false;
      for (const l of Object.values(F.parts)) { F.free.push(...l); l.length = 0; }
      F.R.clearFlashes?.();
    }
  }

  // ------------------------------------------------------------ finding who an effect belongs to
  resolve(t) { if (!t) return null; if (t.isActor || t.isProp) return t; return typeof t === 'string' ? this.g?.thing?.(t, true) || null : null; }
  near(p, reach = 0.5, test) {
    let best = null, bd = Infinity;
    for (const a of this.g?.actors?.values() || []) {
      if (a.feed || !a.visible || (test && !test(a))) continue;
      const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz), k = Math.max(test ? 0.8 : 0.15, a.h / 1.75);
      if (d < reach * k && p.y > a.y - 0.3 * k && p.y < a.y + a.h + 0.5 * k + (a.seat || 0) && d < bd) { bd = d; best = a; }
    }
    return best;
  }
  socket(a, name, out) {
    const b = this.V.body?.(a); if (!b?.root?.visible) return null;
    const s = b.sockets?.[name] || (name === 'muzzle' || name === 'tip' ? b.socket?.(name) : null);
    if (!s || s === b.root) return null;
    s.getWorldPosition(out);
    return Math.abs(out.x - a.x) + Math.abs(out.z - a.z) < 3 * Math.max(0.3, a.h / 1.75) && out.y > a.y - 1 ? out : null;
  }
  headOf(a, out) {
    const h = a.head;
    if (this.socket(a, 'head', out)) return out;
    return out.set(h.x, h.y, h.z);
  }
  // Where a shot really leaves: the muzzle of what is held, or the hand.
  handOf(a, p, out) {
    const held = GUNS.test(a.held?.R || '') || GUNS.test(a.held?.L || '');
    const b = this.V.body?.(a); if (!b) return null;
    const r = (held && b.sockets?.handR && this.socket(a, 'muzzle', out)) || this.socket(a, 'handR', out);
    if (!r) return null;
    return r.distanceTo(p) < Math.max(held ? 0.9 : 0, a.h * 0.6) ? r : null;
  }
  jetAt(p) {
    for (const th of this.g?.props?.values() || []) {
      const M = th.def?.marks; if (!M) continue;
      for (const n in M) if (/^ear|vent|exhaust|nozzle|stack/.test(n)) { const m = th.mark(n); if (Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z) < 0.3) return new THREE.Vector3(m.x - th.x, 0.6 * Math.hypot(m.x - th.x, m.z - th.z), m.z - th.z).normalize(); }
    }
    return null;
  }

  // ------------------------------------------------------------ one-shots
  // e: { name, p, to, on, dir, scale, color, dur, o }
  play(e) {
    if (!e || !finite(e.p)) return;
    const F = this.fx, o = e.o || {}, name = e.name;
    if (!this.g && this.V.g) this.g = this.V.g;
    let fn = BURSTS[name];
    if (!fn) {
      if (EMIT[name]) return this.brief(e);
      if (!this.warned.has(name)) { this.warned.add(name); console.warn(`fx: unknown effect ${name}`); }
      fn = BURSTS.sparks;
    }
    if (o.delay > 0) { F.after(o.delay, () => this.play({ ...e, o: { ...o, delay: 0 } })); return; }
    if ((!F.begun && F.time === 0) || this.age === 0) F.sense();
    const p = V3(e.p), to = e.to && finite(e.to) ? V3(e.to) : null, s = Math.max(0.02, e.scale || 1);
    this.place(p);
    const src = this.resolve(e.on || o.on || o.at), dst = this.resolve(o.to);
    let who = src?.isActor ? src : null; const thing = src?.isProp ? src : null;
    if (who?.feed) return;
    let keep = false;
    if (!who && !thing) {
      if (AT_HEAD.has(name) || WRAPS.has(name)) {
        who = this.near(p, 0.45);
        // a point well below the head (a knocked-down body) keeps its own height
        if (who && AT_HEAD.has(name) && p.y < who.y + who.h * 0.5 && who.head.y > who.y + who.h * 0.6) keep = true;
      } else if (SHOTS.has(name)) who = this.near(p, 0.9, a => GUNS.test(a.held?.R || '') || GUNS.test(a.held?.L || '') || !!a.act);
    }
    let hitWho = dst?.isActor ? dst : to ? this.near(to, 0.4) : null;
    if (hitWho === who) hitWho = null;
    if (SHOTS.has(name) && who && o.hand !== false) {
      // leave from the hand when the given point is the usual spot in front of the chest
      const q = this.handOf(who, p, tmp); if (q && (src === who || Math.abs(p.y - (who.y + who.h * 0.72)) < who.h * 0.12)) p.copy(q);
    }
    let dir = e.dir ? V3(e.dir) : null; if (dir) { if (dir.lengthSq() < 1e-8) dir = null; else dir.normalize(); }
    const owner = who || thing;
    const E = { name, p, to, dir, s, color: e.color ?? undefined, dur: e.dur > 0 ? e.dur : undefined, o, who, thing, hitWho, target: dst, h: who ? who.h : 1.8 * s, fwd: owner ? fwdOf(owner) : null };
    const off = keep ? p.y - who.y : 0;
    E.top = (out = new THREE.Vector3()) => (!who ? out.copy(p) : keep ? out.set(who.x, who.y + off, who.z) : this.headOf(who, out));
    E.eyes = (out = new THREE.Vector3()) => { if (!who) return out.copy(p); if (this.socket(who, 'eyes', out)) return out; const q = who.eye; return out.set(q.x, q.y, q.z); };
    E.mouth = (out = new THREE.Vector3()) => { if (!who) return out.copy(p); if (this.socket(who, 'mouth', out)) return out; const q = who.rel(0, who.eye.y - who.y - who.h * 0.05, who.h * 0.07); return out.set(q.x, q.y, q.z); };
    // g.bolt fires its own hit alongside; remember the shot so the pair reads as one
    if (to && SHOTS.has(name)) this.recent.push({ p: to, t: F.time, dir: to.clone().sub(p).normalize(), E });
    else if (!to && (name === 'sparks' || name === 'impact' || name === 'scorch' || name === 'flash')) {
      const r = this.recent.find(r => F.time - r.t < 0.05 && r.p.distanceToSquared(p) < 0.01);
      if (r) { E.paired = r.E; r.E.paired = E; if (!E.dir && name !== 'scorch') E.dir = r.dir.clone().negate(); E.who ||= r.E.hitWho; }
    }
    if (name === 'impact' || name === 'sparks') { if (!who) E.struck = this.near(p, 0.35); }
    for (const L of this.live.values()) if (L.center && L.radius && (to || p).distanceTo(L.center) < L.radius * 1.3 && /laser|zap|impact|sparks|explode/.test(name)) L.hit(to || p);
    // the inspection stage aims everything sideways; only effects that travel should care
    if (to && this.g?.ch?.id === 'dev' && Array.isArray(o.at) && Array.isArray(o.to) && !SHOTS.has(name) && !/spit|skid|lightning|pour/.test(name)) E.to = null;
    // dust thrown up beneath something large billows out around its footprint
    if (!who && /^(dust|sand|snow|debris)$/.test(name) && !F.env.space) for (const th of this.g?.props?.values() || []) {
      if (!th.def || !th.visible) continue;
      const r = Math.min(th.size[0], th.size[2]) * th.scale * 0.5;
      if (r > 0.8 && Math.hypot(th.x - p.x, th.z - p.z) < r * 0.6 && p.y < th.y + th.size[1] * th.scale * 0.5) { E.foot = r; break; }
    }
    const go = () => { try { fn(F, E); } catch (err) { this.oops(name, err); } };
    // the hit waits for its bolt
    if (!to && E.paired?.lands > 0) F.after(E.paired.lands, go); else go();
    F.env.space = !!F.env.vacuum;
  }
  oops(name, err) { if (this.strict) throw err; if (!this.warned.has(name)) { this.warned.add(name); console.error(`fx ${name}:`, err); } }
  // An emitter id played as a one-shot runs briefly.
  brief(e) {
    const L = this.make({ name: e.name, x: e.p.x, y: e.p.y, z: e.p.z, on: e.on, to: e.to, scale: e.scale || 1, color: e.color, o: e.o || {}, k: 1 });
    L.until = e.dur || 1.5; this.own.push(L);
  }

  // ------------------------------------------------------------ emitters
  make(e) {
    let def = EMIT[e.name];
    if (!def) { if (!this.warned.has(e.name)) { this.warned.add(e.name); console.warn(`fx: unknown emitter ${e.name}`); } def = EMIT.embers; }
    const L = new Live(this.fx, e, def);
    if (!finite(L.p)) L.p.set(0, 0, 0);
    L.target = this.resolve(e.to);
    this.track(L, 0);
    if (!L.target && e.to && def.hand) for (const th of this.g?.props?.values() || []) if (th.def && th.visible && Math.hypot(th.x - L.to.x, th.z - L.to.z) < Math.max(th.size[0], th.size[2]) * th.scale * 0.6 && L.to.y < th.y + th.size[1] * th.scale + 1) { L.wrap = th; break; }
    this.place(L.p);
    try { def.init?.(this.fx, L); } catch (err) { this.oops(e.name, err); L.broken = true; }
    // what is already burning when a scene opens should look established
    if (this.age < 0.1 || L.o.now) { L.fade = 1; L.prewarm = def.warm || 0; if (def.global && /warp|plaid/.test(e.name)) this.fx.warp.k[e.name] = Math.min(1, num(e.k ?? 1)); }
    return L;
  }
  drop(L) {
    if (L.dropped) return; L.dropped = true;
    try { L.def.end?.(this.fx, L); } catch (err) { this.oops(L.e.name, err); }
    for (const m of L.vols) this.fx.vol.put(m); L.vols = [];
    L.light?.off(); L.light = null;
  }
  track(L, dt) {
    const e = L.e, def = L.def, o = L.o;
    L.prev.copy(L.p);
    if (Number.isFinite(e.x + e.y + e.z)) L.p.set(e.x, e.y, e.z);
    L.s = Math.max(0.02, e.scale || 1);
    if (L.who) {
      if (def.hand && o.hand !== false) { const q = this.handOf(L.who, L.p, tmp); if (q) L.p.copy(q); }
      else if (e.name === 'siren' && this.socket(L.who, 'head', tmp)) { const b = this.V.body(L.who)?.extra?.beacon; if (b) b.getWorldPosition(L.p); else L.p.copy(tmp).y += 0.1; }
      else if (!e.off && !/aura|shield|holo|electric|transport|sandBlow/.test(e.name)) L.p.y += L.who.h * 0.6;
    } else if (def.hand && !L.hand && dt === 0 && o.hand !== false) L.hand = this.near(L.p, 1.2, a => GUNS.test(a.held?.R || '') || GUNS.test(a.held?.L || ''));
    if (L.hand && !L.hand.gone) { const q = this.handOf(L.hand, L.p, tmp); if (q) L.p.copy(q); }
    if (dt > 0) { tmp2.subVectors(L.p, L.prev); if (tmp2.length() > 50 * Math.max(1, L.s) + 20) { L.prev.copy(L.p); L.vel.set(0, 0, 0); } else L.vel.lerp(tmp2.divideScalar(dt), Math.min(1, dt * 12)); }
    else L.prev.copy(L.p);
    let to = null;
    if (e.to != null) { try { to = this.g ? this.g.cam.P(e.to) : e.to; } catch { to = null; } }
    if (to && finite(to) && (Math.abs(to.x - L.p.x) + Math.abs(to.y - L.p.y) + Math.abs(to.z - L.p.z)) > 1e-4) {
      L.to.set(to.x, to.y, to.z);
      if (L.target?.isProp && (L.target.def?.ground || (!L.target.model && !L.target.o?.mid)) && e.to === L.target) L.to.y += L.target.size[1] * L.target.scale * 0.5;
      L.dir.subVectors(L.to, L.p); L.len = L.dir.length() || 1e-3; L.dir.divideScalar(L.len); L.aim = true;
    } else if (def.reach || o.dir) {
      const r = o.dir || def.reach, on = e.on || L.hand;
      if (r === 'fwd') { if (on) L.dir.copy(fwdOf(on)); else L.dir.set(1, 0, 0); }
      else { L.dir.copy(V3(r)).normalize(); if (on && !o.world) L.dir.applyQuaternion((this._q ||= new THREE.Quaternion()).setFromEuler((this._e ||= new THREE.Euler()).set(-(on.pitch || 0), on.yaw || 0, on.roll || 0, 'YXZ'))); }
      L.len = (o.len ?? def.len ?? 3) * L.s; L.to.copy(L.p).addScaledVector(L.dir, L.len); L.aim = !!o.dir;
    }
  }
  run(L, dt) {
    if (L.broken) return;
    const F = this.fx, e = L.e, def = L.def, want = L.dead ? 0 : 1;
    L.fade = want ? Math.min(1, L.fade + dt / (L.o.fadeIn ?? FXT.fadeInS)) : Math.max(0, L.fade - dt / (L.o.fadeOut ?? FXT.fadeOutS));
    const goal = Math.max(0, num(e.k ?? 1));
    L.kk = L.kk === undefined ? goal : L.kk + (goal - L.kk) * Math.min(1, dt * 10);
    L.k = L.kk * L.fade; L.t += dt; L.dt = dt;
    if (!L.dead || !e.on?.gone) this.track(L, dt); else L.prev.copy(L.p);
    let show = L.k > 0.005 && !(e.on && e.on.visible === false && !L.dead);
    if (show && !def.global && !def.far) {
      const d = L.p.distanceTo(F.cam), lim = (L.o.cull ?? L.cull ?? FXT.cullM) * Math.max(1, L.s);
      if (d > lim) show = false; else L.lod = d > lim * 0.4 ? 0.5 : 1;
    }
    for (const m of L.vols) m.visible = show;
    if (!show) { if (L.light) L.light.i = 0; return; }
    this.place(L.p);
    try {
      if (L.prewarm) { const n = Math.ceil(L.prewarm / 0.25); L.dt = 0.25; for (let i = n; i > 0; i--) { const at = F.parts.soft.length; def.step(F, L, 0.25); for (let j = at; j < F.parts.soft.length; j++) { const q = F.parts.soft[j], a = i * 0.25; q.t += a; q.x += q.vx * a * 0.7; q.y += q.vy * a * 0.7; q.z += q.vz * a * 0.7; } } L.prewarm = 0; L.dt = dt; }
      def.step(F, L, dt);
    } catch (err) { this.oops(e.name, err); L.broken = true; for (const m of L.vols) m.visible = false; }
  }
  legacy(e, dt) {
    if (!e.L) { e.L = this.make({ name: LEGACY[e.kind] || e.kind, x: e.x, y: e.y, z: e.z, scale: e.kind === 'smoke' ? e.s * 2 : e.s, color: e.color, o: { light: false }, k: 1 }); e.L.fade = 1; this.legacyL = (this.legacyL || []).concat(e.L); }
    Object.assign(e.L.e, { x: e.x, y: e.y, z: e.z }); this.run(e.L, dt);
  }

  // ------------------------------------------------------------ called every frame with the game
  update(dt, g) {
    const F = this.fx;
    // particles keep moving through a hit stop
    if (g?.stopT > 0) dt = Math.min(0.05, dt * 6);
    dt = Math.min(dt, 0.25);
    F.begin(dt); F.begun = true;
    this.washC.setRGB(0, 0, 0); this.hazeK = 0;
    const W = F.warp.want; W.warp = W.plaid = W.speed = 0;
    if (this.recent.length) this.recent = this.recent.filter(r => F.time - r.t < 0.1);
    if (g) {
      if (this.g !== g) { this.g = g; }
      for (const [id, L] of this.live) if (g.emitters.get(id) !== L.e) { L.dead = true; this.dying.push(L); this.live.delete(id); }
      for (const [id, e] of g.emitters) { let L = this.live.get(id); if (!L) this.live.set(id, L = this.make(e)); this.run(L, dt); }
      if (FXON.bodyFx) this.watch(dt, g);
    }
    for (const L of this.own) { if (L.until !== undefined && (L.until -= dt) <= 0) L.dead = true; this.run(L, dt); }
    if (this.own.some(L => L.dead)) { this.dying.push(...this.own.filter(L => L.dead)); this.own = this.own.filter(L => !L.dead); }
    if (this.dying.length) this.dying = this.dying.filter(L => { this.run(L, dt); if (L.fade <= 0 || L.broken) { this.drop(L); return false; } return true; });
    if (this.legacyL?.length) this.legacyL = this.legacyL.filter(L => { if (F.emitters.some(e => e.L === L)) return true; this.drop(L); return false; });
    if (F.emitters.length) { for (const e of F.emitters) this.legacy(e, dt); }
    F.env.space = !!F.env.vacuum;
    this.rush(dt, g);
    if (F.storm && (this.boltT = (this.boltT ?? 3) - dt) < 0) { this.boltT = rr(4, 10); const a = rand() * 6.283; this.play({ name: 'lightning', p: { x: F.cam.x + Math.cos(a) * 60, y: F.floorAt(F.cam.x, F.cam.y, F.cam.z) || 0, z: F.cam.z + Math.sin(a) * 60 }, scale: 2, o: {} }); }
    F.screen.murkK = this.hazeK > 0 ? this.murkK : 0; F.screen.murk.copy(this.hazeC);
    if (this.hazeK > 0 && F.warp.k.plaid <= 0) { F.screen.tint.copy(this.hazeC); F.screen.tintK = this.hazeK; } else if (F.warp.k.plaid <= 0) F.screen.tintK = 0;
    F.screen.wash.copy(this.washC);
    F.update(dt);
    this.age += dt;
  }

  // Hyperspace, plaid and rushing air around the camera.
  rush(dt, g) {
    const F = this.fx, Wp = F.warp, W = Wp.want, env = F.env, cam = this.V.R.cam;
    tmp.subVectors(F.cam, this.lastCam); this.lastCam.copy(F.cam);
    if (dt > 0) { if (this.V.cut || tmp.length() > 500) this.camVel.set(0, 0, 0); else this.camVel.lerp(tmp.divideScalar(dt), Math.min(1, dt * 5)); }
    let adopted = null;
    if (g && FXON.adoptTunnels) adopted = this.adopt(g);
    if (adopted) { W.warp = Math.max(W.warp, adopted.w); W.plaid = Math.max(W.plaid, adopted.p); }
    if (!Wp.active && !(W.warp || W.plaid || W.speed)) { if (this.rushed) { this.rushed = false; F.screen.lines = 0; F.screen.tintK = 0; if (this.V.R.sky) this.V.R.sky.starDim = 1; } return; }
    const L = this.warpBy.plaid?.k > 0 ? this.warpBy.plaid : this.warpBy.warp?.k > 0 ? this.warpBy.warp : this.warpBy.speed, o = L?.o || {};
    const ship = g?.activity?.s?.ship || (L?.thing) || null;
    const d = this.warpDir;
    if (o.dir) d.copy(V3(o.dir)).normalize();
    else if (L?.e.to != null && L.aim) d.subVectors(L.to, L.p).normalize();
    else if (adopted) d.copy(adopted.dir);
    else if (ship?.fwd && ship.isProp) d.copy(V3(ship.fwd));
    else if (env.indoor) { const w = g?.set?.shots?.window || g?.set?.shots?.wind; if (w) { const a = g.pos(w.pos), b = g.pos(w.at); d.set(b.x - a.x, 0, b.z - a.z).normalize(); } else d.set(0, 0, 1); }
    else if (this.camVel.length() > 5) d.lerp(tmp.copy(this.camVel).normalize(), this.rushed ? Math.min(1, dt * 4) : 1).normalize();
    else if (!this.rushed) d.copy(F.camF);
    this.rushed = true;
    const focus = this.V.focus ? Math.max(5, this.V.focus.distanceTo(F.cam)) : 20;
    const room = env.room, ext = room ? Math.max(room[3] - room[0], room[5] - room[2]) : 20;
    const scale = o.radius || (env.indoor ? Math.max(60, ext * 3) : Math.min(1500, Math.max(80, focus * 4)));
    const sp = this.warpBy.speed;
    // streaks take on colour as the speedometer climbs toward ludicrous
    const lv = g?.screenS?.kind === 'speed' ? g.screenS.level : g?.props?.get?.('speedo')?.st?.level;
    const hue = o.hue ?? (lv >= 2 ? Math.min(1, (lv - 1) * 0.6) : undefined);
    Wp.update(dt, { cam, dir: d, scale, near: env.indoor ? ext : Math.max(2, scale * 0.05), motion: F.motionK, rate: o.rate, hue, tint: this.warpBy.warp?.e.color ?? undefined,
      rush: sp?.o.radius || (env.vacuum ? Math.max(15, focus * 1.2) : env.indoor ? 4 : 12) * (sp?.s || 1), rushTint: sp?.e.color ?? 0xd0d8e8 }, FXT);
    const K = Wp.k;
    if (this.V.R.sky) this.V.R.sky.starDim = 1 - Math.max(K.warp, K.plaid);
    F.screen.lines = K.speed * 0.5 * F.motionK;
    if (FXON.plaidWash && K.plaid > 0) {
      const t = F.time * (0.3 + 0.7 * F.motionK), k = K.plaid * (env.indoor ? 1 : 0.5);
      this.washC.r += k * (0.4 + 0.14 * Math.sin(t * 7)); this.washC.g += k * (0.14 + 0.08 * Math.sin(t * 5 + 1)); this.washC.b += k * (0.04 + 0.04 * Math.sin(t * 6 + 2));
      F.screen.tint.setRGB(1.1, 0.97, 0.9); F.screen.tintK = env.indoor ? 0.5 * k : 0;
    } else { F.screen.tintK = 0; if (K.warp > 0 && env.indoor) { this.washC.r += 0.02 * K.warp; this.washC.g += 0.03 * K.warp; this.washC.b += 0.06 * K.warp; } }
  }
  // Some sets carry a plainer tunnel of their own. Follow its levels and draw ours in its place.
  adopt(g) {
    const st = g.props?.get?.('fx')?.st; if (!st || !('warp' in st) || !this.B?.root) return null;
    if (!this.tunnels || (!this.tunnels.length && (st.warp || st.plaid || g.set.hyper) && (this.scanT = (this.scanT || 0) - 1) < 0)) {
      this.scanT = 10; this.tunnels = [];
      this.B.root.traverse(o => { if (o.isMesh && o.userData?.set && o.material?.uniforms?.uW) this.tunnels.push(o); });
    }
    for (const m of this.tunnels) {
      const u = m.material.uniforms.uW.value;
      m.layers.set(31);
      if (u.x + u.y > 0.001) { const dir = (this._ad ||= new THREE.Vector3()).set(0, 0, 1).transformDirection(m.matrixWorld); return { w: u.x > 0.05 ? Math.min(1, u.x * 1.5) : 0, p: u.y > 0.05 ? Math.min(1, u.y * 1.5) : 0, dir }; }
    }
    return null;
  }

  // ------------------------------------------------------------ touches that follow what bodies are doing
  watch(dt, g) {
    const F = this.fx;
    for (const [a, b] of this.bodies) if (a.gone || !a.visible) { b.light?.off(); this.bodies.delete(a); }
    for (const a of g.actors.values()) {
      if (a.feed || !a.visible) continue;
      const st = a.st || {}, fx = a.fx || {}, held = a.held?.R || '';
      const glow = num(st.glow), singe = Math.max(num(st.singed), num(fx.soot) * 0.6), dis = num(fx.dissolve), alarm = num(st.alarm);
      const blade = /^saber/.test(held), wisp = held === 'cigar' || held === 'mug' || held === 'torch';
      if (!(glow > 0.05 || singe > 0.05 || (dis > 0.02 && dis < 0.98) || alarm || blade || wisp)) { const b = this.bodies.get(a); if (b) { b.light?.off(); this.bodies.delete(a); } continue; }
      if (Math.hypot(a.x - F.cam.x, a.y - F.cam.y, a.z - F.cam.z) > 40) continue;
      let b = this.bodies.get(a); if (!b) this.bodies.set(a, b = { c: new THREE.Color(), dis });
      const body = this.V.body?.(a), u = a.h / 1.75, dark = a.kind === 'helmet';
      const has = n => { for (const L of this.live.values()) if (L.who === a && (!n || n.test(L.e.name))) return true; return false; };
      let lightI = 0;
      if (glow > 0.05) {
        b.c.set(dark ? GREEN : GOLD);
        const ring = held === 'ring' || a.held?.L === 'ring';
        if (ring && this.socket(a, 'tip', tmp)) {
          const fl = 0.9 + 0.1 * Math.sin(F.time * 9);
          F.dot(G.glow, tmp.x, tmp.y, tmp.z, 0.22 * u * glow * fl, b.c, 2.5, 1, 0, 1, 0, 0, 0, 0.05);
          F.dot(G.glint, tmp.x, tmp.y, tmp.z, 0.16 * u * glow, b.c, 2.5, 1, F.time * 0.5, 1, 0, 0, 0, 0.05);
          if (!body?.light) lightI = 2.5 * glow;
          if (rand() < dt * 10 * glow * F.k) F.G(G.dot, tmp.x + rs(0.05), tmp.y + rs(0.05), tmp.z + rs(0.05), { vy: 0.25, color: b.c, i: 4, s0: 0.008 * u, s1: 0, life: 0.7 });
        } else if (!has() && rand() < dt * 14 * glow * F.k) {
          const an = rand() * 6.283; F.G(G.dot, a.x + Math.cos(an) * 0.35 * u, a.y + rand() * a.h * 0.8, a.z + Math.sin(an) * 0.35 * u, { vy: 0.5 * u, color: b.c, i: 4, s0: 0.015 * u, s1: 0, life: 1.2, fade: 'hold' });
        }
      }
      if (singe > 0.05 && rand() < dt * 5 * singe * Math.max(0.5, F.k)) { this.headOf(a, tmp); F.S(S.wisp, tmp.x + rs(0.08 * u), tmp.y, tmp.z + rs(0.08 * u), { vx: rs(0.1), vy: rr(0.4, 0.7) * u, vz: rs(0.1), color: 0x4a4644, a: 0.35, s0: 0.06 * u, s1: 0.25 * u, life: 1.6, fin: 0.15, e1: 0.6, spin: rs() }); }
      if (Math.abs(dis - b.dis) > 1e-4 && dis > 0.02 && dis < 0.98 && !has() && !F.seqs.length) {
        const c = num(fx.gold) ? GOLD : 0x80c0ff;
        for (let i = F.n(dt * 60); i--;) { const an = rand() * 6.283; F.G(G.dot, a.x + Math.cos(an) * 0.25 * u, a.y + rand() * a.h, a.z + Math.sin(an) * 0.25 * u, { vy: rr(0.1, 0.5), vx: rs(0.2), vz: rs(0.2), color: c, i: 4, s0: 0.012 * u, s1: 0, life: rr(0.4, 0.9) }); }
      }
      b.dis = dis;
      if (alarm && !has(/siren|alarm/) && this.socket(a, 'head', tmp)) {
        const on = 0.5 + 0.5 * Math.sin(F.time * 12) * F.flashK; b.c.set(0xff2010);
        F.dot(G.glow, tmp.x, tmp.y + 0.1 * u, tmp.z, 0.4 * u, b.c, 1.5 * on, 1); lightI = 5 * on;
      }
      if (blade && FXON.bladeLight) {
        const h = body?.held?.R;
        if (h && !h.light && !h.o?.userData?.light && (st.blade ?? 1) > 0.1) { b.c.set(held === 'saber' ? GREEN : GOLD); h.o.localToWorld(tmp.set(0, 0.55, 0)); lightI = FXT.bladeLightI; }
      }
      if (wisp && FXON.heldFx && rand() < dt * (held === 'torch' ? 4 : 2.5) * F.k && this.socket(a, 'tip', tmp)) {
        if (held === 'torch') F.G(G.dot, tmp.x, tmp.y + 0.1, tmp.z, { vx: rs(0.3), vy: rr(0.8, 1.6), vz: rs(0.3), turb: 2, color: 0xff7020, i: 5, s0: 0.01, s1: 0, life: 0.9 });
        else F.S(S.wisp, tmp.x, tmp.y + 0.03, tmp.z, { vx: rs(0.03), vy: rr(0.15, 0.25), vz: rs(0.03), color: held === 'cigar' ? 0x9a9aa0 : 0xffffff, a: held === 'cigar' ? 0.25 : 0.12, s0: 0.02, s1: 0.1, life: 1.5, fade: 'bell', spin: rs(), turb: 0.1 });
      }
      if (lightI > 0) { b.light ||= F.lamp(b.c, 0, FXT.bladeLightRangeM); if (b.light) { b.light.pos.copy(tmp); b.light.color.copy(b.c); b.light.i = lightI; } }
      else if (b.light) { b.light.off(); b.light = null; }
    }
  }
}

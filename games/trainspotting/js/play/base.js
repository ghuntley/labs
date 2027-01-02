// What the larger shared games have in common: borrowed cast, retries, callbacks, routes and drawing helpers.
import { Game, Person, walkTo, isSeated } from '../core/director.js';
import { clamp, damp, dampAngle, wrap, dist2 } from '../core/world.js';
import { Buffer } from '../core/body.js';
import { MODELS, EXTRAS } from '../core/roster.js';
import { P } from './tuning.js';
export { Game, Person, walkTo, isSeated, clamp, damp, dampAngle, wrap, dist2, P };

export const isRef = v => typeof v === 'string' || Array.isArray(v);
export const lerp = (a, b, u) => a + (b - a) * u;
export const isGen = v => v && typeof v.next === 'function' && typeof v[Symbol.iterator] === 'function';
const KEEP = ['anim', 'gait', 'held', 'hidden', 'dy', 'tilt', 'roll', 'lockPose', 'cone', 'overlay', 'leader', 'gap', 'route', 'moodName', 'lookAt', 'fixed', 'eyes', 'haul', 'wobble'];

export class Play extends Game {
  constructor(g, o) {
    super(g, o);
    this.lent = new Map(); this.me0 = g.me; this.at0 = g.pos(g.me); this.g0 = { ...g.gradeTo }; this.i0 = g.intensity;
    this.buf = new Buffer(P.bufferMs); this.buf2 = new Buffer(P.bufferMs); this.busy = false; this.outro = -1; this.flyers = []; this.later = []; this.n = 0;
    this.reach = g.w.indoor ? P.reachM : P.reachOutM;
  }
  get me() { return this.g.me; }
  get ms() { return this.t * 1000; }
  r(a = 0, b = 1) { return a + (b - a) * this.rand(); }
  one(list) { return list[Math.floor(this.rand() * list.length) % list.length]; }

  // ---- cast
  // Borrow someone already in the scene, or bring in a model for the length of the game.
  cast(who, at, o = {}) {
    const g = this.g; let p = who instanceof Person ? who : typeof who === 'string' && !o.fresh ? g.who(who) : null;
    if (p && (p === this.me0 || o.extra && !g.cast[who])) p = null;
    if (p && (this.lent.has(p) || p.temp)) { if (!o.again && typeof who === 'string' && MODELS.includes(who)) p = null; }
    if (p) {
      if (!this.lent.has(p)) { const s = { pos: g.pos(p), free: p.b.free }; for (const k of KEEP) s[k] = p[k]; this.lent.set(p, s); }
      p.halt(); p.faceTo = null; p.hidden = false; if (at) p.place(at); if (o.anim) p.pose(o.anim); else if (!o.keep) p.pose('idle');
      return p;
    }
    const model = MODELS.includes(who) ? who : o.model || 'man';
    p = g.add(`g${g.n++}`, model, at || g.me, { extra: !!o.extra, anim: o.anim, voice: o.voice }); p.temp = true; p.fixed = true;
    this.own(p); return p;
  }
  // Keep the player's own state safe across retries.
  mine() { const p = this.me; if (!this.lent.has(p)) { const s = { pos: this.g.pos(p), free: p.b.free }; for (const k of KEEP) s[k] = p[k]; this.lent.set(p, s); } return p; }
  take(p) {
    if (!p || p === this.me) return p; const g = this.g; this.mine();
    g.me.isMe = false; g.me.b.stop(); p.isMe = true; p.halt(); g.me = p; return p;
  }

  prop(model, at, o) { return this.own(this.g.prop(model, at, o)); }
  glow(at, c = '#ffb060', s = 1, i = 1) { return this.own(this.g.emitter('glow', at, { c, s, i })); }
  light(at, c, i, r) { return this.own(this.g.light(at, c, i, r)); }

  // ---- flow
  // Runs a scene's callback. Generators, waits and lines hold the game until they finish.
  call(fn, ...args) {
    if (fn === undefined || fn === null || fn === false) return false;
    const g = this.g;
    if (typeof fn === 'string' || Array.isArray(fn) && typeof fn[0] === 'string') { g.over(fn, { now: true }); return false; }
    const v = typeof fn === 'function' ? fn(...args, this) : fn;
    if (!(isGen(v) || Array.isArray(v) || v && typeof v.check === 'function' && !v.all)) return false;
    this.busy = true; this.me.b.stop(); const cam = g.camState, self = this;
    this.own(g.fork((function* () { yield v; if (g.camState !== cam && !self.over) g.cam(cam); self.busy = false; self.buf.clear(); self.buf2.clear(); })()));
    return true;
  }
  // A line over the action, if one was given.
  bark(ref) { if (ref) this.g.bark(ref); }
  say(ref) { if (ref) return this.g.over(ref, { now: true }); }
  after(sec, fn) { this.later.push({ t: sec, fn }); }
  // Finish after a beat, so the last moment can be seen.
  finish(score, extra, sec = P.outroSec) { if (this.outro >= 0) return; this.outro = sec; this.end = { score, extra }; this.prompt = ''; }
  fail(why) { this.g.shake(0.4); this.lose(this.o.why || why); }

  update(dt, inp) {
    for (const l of this.later.slice()) if ((l.t -= dt) <= 0) { this.later.splice(this.later.indexOf(l), 1); l.fn(); }
    this.fly(dt);
    if (this.busy) return;
    if (this.outro >= 0) { this.idle?.(dt); if ((this.outro -= dt) <= 0) this.win(this.end.score, this.end.extra); return; }
    if (inp.act) this.buf.press(this.ms); if (inp.alt) this.buf2.press(this.ms);
    this.tick(dt, inp);
  }
  pilot() { return this.busy || this.outro >= 0 ? {} : this.auto() || {}; }
  auto() { return {}; }
  tick() {}
  pressed() { return this.buf.take(this.ms); }
  pressed2() { return this.buf2.take(this.ms); }

  stop() {
    const g = this.g;
    this.end_?.();
    const lost = !this.result;
    if (this.me !== this.me0 && g.cast[this.me0.id] === this.me0) this.take(this.me0);
    for (const [p, s] of this.lent) {
      for (const k of KEEP) if (k !== 'hidden' && k !== 'anim' && k !== 'held') p[k] = s[k];
      p.b.free = s.free; p.once = null; p.halt(); p.leader = s.leader; p.route = s.route;
      if (lost) { p.place(s.pos); p.anim = s.anim; p.held = s.held; p.hidden = s.hidden; }
      else { p.anim = this.keepPose || isSeated(s) && p !== this.me0 && dist2(p, s.pos) < 0.3 ? s.anim : 'idle'; if (p === this.me0 && this.constructor.seated) p.anim = s.anim; p.leader = null; p.route = null; }
      if (s.free === false && !lost) p.b.y = g.w.height(p.x, p.z, p.y + 0.3);
    }
    const back = {}; for (const k in g.gradeTo) back[k] = this.g0[k] || 0; g.grade(back, 5); g.intensity = this.i0;
  }

  // ---- places
  spot(at) { return this.g.w.free(this.g.pos(at)); }
  // Somewhere worth going when a scene names no destination.
  far(min = 6) {
    const g = this.g, w = g.w, b = w.b, me = this.me;
    for (const k of ['end', 'cross', 'far', 'halt', 'wall', 'door']) if (g.has(k)) { const p = g.pos(k); if (dist2(p, me) > (w.indoor ? 2.5 : min)) return w.free(p); }
    const c = [[b[0] + 1, b[1] + 1], [b[2] - 1, b[1] + 1], [b[0] + 1, b[3] - 1], [b[2] - 1, b[3] - 1]].map(([x, z]) => ({ x, z, y: w.height(x, z), ry: 0 })).sort((p, q) => dist2(q, me) - dist2(p, me))[0];
    const d = dist2(c, me), k = Math.min(1, 60 / (d || 1)); return w.free({ x: lerp(me.x, c.x, k), z: lerp(me.z, c.z, k), y: me.y, ry: 0 });
  }
  // n reachable points spread around.
  scatter(n, { near = this.me, r = this.g.w.indoor ? 6 : 14, gap = 1.5, min = 1.5 } = {}) {
    const w = this.g.w, out = []; let tries = 0;
    const c = { x: clamp(near.x, w.b[0] + 0.5, w.b[2] - 0.5), z: clamp(near.z, w.b[1] + 0.5, w.b[3] - 0.5) };
    while (out.length < n && tries++ < 400) {
      const a = this.r(0, 6.283), d = this.r(min, r * (1 + tries / 200)), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
      if (w.blocked(x, z, 0.4) || out.some(p => Math.hypot(p.x - x, p.z - z) < gap * (tries > 200 ? 0.4 : 1))) continue;
      const p = { x, z, y: w.height(x, z, near.y + 0.3), ry: this.r(0, 6.28) };
      if (Math.abs(p.y - near.y) > 1) continue;
      if (!w.clear(c, p, 0.5)) { const path = w.path(near, p); if (dist2(path[path.length - 1], p) > 0.8) continue; }
      out.push(p);
    }
    while (out.length < n) out.push(w.free({ x: c.x + out.length * 0.3, z: c.z, y: near.y, ry: 0 }));
    return out;
  }
  // Where to stand to reach something that may sit inside furniture.
  stand(p) { return this.g.w.blocked(p.x, p.z, 0.3) ? this.g.w.free(p, 0.35) : p; }
  nearest(list, from = this.me) { let best = null, bd = 1e9; for (const it of list) { if (it.done) continue; const d = dist2(from, it.s || it.p || it); if (d < bd) { bd = d; best = it; } } return best; }
  walk(t, run = true) { const i = walkTo(this.g, t); i.run = run; return this.unstick(i, t); }
  // If the autopilot wedges on scenery, nudge it along.
  unstick(i, t) {
    const me = this.me, u = this.stuck ||= { t: this.t, x: me.x, z: me.z };
    if (Math.hypot(me.x - u.x, me.z - u.z) > 0.5 || this.t - (u.seen ?? 0) > 0.5) { u.t = this.t; u.x = me.x; u.z = me.z; }
    u.seen = this.t;
    if (this.t - u.t > 4) { const path = this.g.w.path(me.b, t), q = path[0]; me.place({ x: lerp(me.x, q.x, 0.5), z: lerp(me.z, q.z, 0.5), y: me.y, ry: me.ry }); if (dist2(me, u) < 0.2) me.place({ x: t.x, z: t.z, y: t.y ?? me.y, ry: me.ry }); u.t = this.t; me.nav = null; }
    return i;
  }
  marks(list, small = true, h) { this.g.mark(list.map(it => ({ p: it.p || it, small, h: it.h ?? h }))); }
  follow(o = {}) { if (this.o.cam) this.g.cam(this.o.cam); else this.g.follow(o); }
  // A raised camera that keeps the player and those around them in frame, from the most open side.
  arena(others, { dist = 5, up = 2.6 } = {}) {
    const g = this.g, w = g.w, c = g.pos(this.me);
    if (!w.indoor) return this.follow({ dist, pitch: 0.3, shoulder: 0 });
    const mid = { x: clamp(c.x, w.b[0] + 1, w.b[2] - 1), z: clamp(c.z, w.b[1] + 1, w.b[3] - 1) };
    let best = this.me.ry + Math.PI, bs = -1e9;
    const choose = seen => {
      bs = -1e9;
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a), r = w.ray(mid.x, mid.z, dx, dz, dist + 2, 2.2);
        let s = r - Math.abs(wrap(a - this.me.ry - Math.PI)) * 0.3;
        if (seen) { // hanging lamps and signs have no colliders
          const L = Math.max(1.2, Math.min(dist, r - 0.6)), y = Math.min(c.y + up, Math.max(w.ceil, c.y + 2.4) - 0.25);
          for (const o of [-1.2, 0, 1.2]) { const x = c.x + dz * o, z = c.z - dx * o; s -= (1 - seen({ x, y: c.y + 1.2, z }, { x: x + dx * L, y, z: z + dz * L })) * 2.5; }
        }
        if (s > bs) { bs = s; best = a; }
      }
    };
    choose(null);
    const f = { x: c.x, z: c.z }; let R = null, looked = false;
    this.view(dt => {
      if (!looked && g.sight) { looked = true; choose(g.sight({ x: c.x, y: c.y + 1.5, z: c.z }, dist + 1.5)); g.camState.yaw = g.camYaw = wrap(best + Math.PI); }
      let x = this.me.x, z = this.me.z, n = 2; x *= 2; z *= 2;
      for (const o of others()) if (dist2(o, this.me) < 7) { x += o.x; z += o.z; n++; }
      f.x = damp(f.x, x / n, 4, dt); f.z = damp(f.z, z / n, 4, dt);
      const dx = Math.sin(best), dz = Math.cos(best), lim = Math.max(1.2, Math.min(dist, w.ray(f.x, f.z, dx, dz, dist + 0.6, 2.2) - 0.6));
      R = R === null ? lim : damp(R, lim, lim < R ? 10 : 2, dt);
      const y = Math.min(this.me.y + up, Math.max(w.ceil, this.me.y + 2.4) - 0.25);
      const m = Math.min(0.7, (w.b[2] - w.b[0]) / 6, (w.b[3] - w.b[1]) / 6);
      return { pos: [clamp(f.x + dx * R, w.b[0] + m, w.b[2] - m), y, clamp(f.z + dz * R, w.b[1] + m, w.b[3] - m)], at: [f.x, this.me.y + 0.9, f.z], fov: 58 + clamp((dist - R) * 5, 0, 14) };
    }, { yaw: wrap(best + Math.PI) });
  }
  view(fn, o = {}) { if (this.o.cam) this.g.cam(this.o.cam); else this.g.cam({ mode: 'fn', fn, ...o }); }

  // ---- loose physics for knocked-about things
  toss(p, vx, vy, vz, o = {}) { const f = { p, vx, vy, vz, sx: o.spin ?? this.r(-9, 9), sz: o.spin ?? this.r(-9, 9), floor: o.floor ?? this.g.w.height(p.x, p.z, p.y + 0.2), life: o.life ?? 1e9, rest: o.rest ?? 1.5, t: 0, sfx: o.sfx }; this.flyers.push(f); return f; }
  fly(dt) {
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i], p = f.p; f.t += dt;
      if (f.t > f.life) { p.remove(); this.flyers.splice(i, 1); continue; }
      if (f.still) continue;
      f.vy -= 14 * dt; p.x += f.vx * dt; p.y += f.vy * dt; p.z += f.vz * dt; p.rx += f.sx * dt; p.rz += f.sz * dt;
      if (this.g.w.indoor && this.g.w.collide(p, 0.1, 1.2)) { f.vx *= -0.4; f.vz *= -0.4; }
      if (p.y < f.floor) { p.y = f.floor; if (f.vy < -2.5) { f.vy *= -0.3; f.vx *= 0.6; f.vz *= 0.6; f.sx *= 0.5; f.sz *= 0.5; if (f.sfx) { this.g.sfx(f.sfx, 0.5); f.sfx = null; } } else { f.still = true; p.rx = 0; p.rz = f.rest; } }
    }
  }
}

// A polyline measured in metres.
export class Route {
  constructor(pts) {
    this.pts = pts.filter((p, i) => !i || dist2(p, pts[i - 1]) > 0.05); if (this.pts.length < 2) this.pts.push({ x: this.pts[0].x, z: this.pts[0].z - 10 });
    this.cum = [0]; for (let i = 1; i < this.pts.length; i++) this.cum.push(this.cum[i - 1] + dist2(this.pts[i - 1], this.pts[i]));
    this.len = this.cum[this.cum.length - 1];
  }
  seg(s) { let i = 0; while (i < this.pts.length - 2 && this.cum[i + 1] < s) i++; return i; }
  // Point at distance s, `off` metres to the right of travel. Extends past both ends.
  at(s, off = 0) {
    const i = this.seg(s), a = this.pts[i], b = this.pts[i + 1], l = this.cum[i + 1] - this.cum[i] || 1, fx = (b.x - a.x) / l, fz = (b.z - a.z) / l, u = s - this.cum[i];
    return { x: a.x + fx * u - fz * off, z: a.z + fz * u + fx * off, fx, fz, ry: Math.atan2(fx, fz) };
  }
  dir(s, span = 4) { const a = this.at(s - span), b = this.at(s + span), l = dist2(a, b) || 1; return { fx: (b.x - a.x) / l, fz: (b.z - a.z) / l, ry: Math.atan2(b.x - a.x, b.z - a.z) }; }
  project(p) {
    let best = { s: 0, off: 0, d: 1e9 };
    for (let i = 0; i < this.pts.length - 1; i++) {
      const a = this.pts[i], b = this.pts[i + 1], l = this.cum[i + 1] - this.cum[i] || 1, fx = (b.x - a.x) / l, fz = (b.z - a.z) / l;
      const u = clamp((p.x - a.x) * fx + (p.z - a.z) * fz, i ? 0 : -50, i < this.pts.length - 2 ? l : l + 50), off = -(p.x - a.x) * fz + (p.z - a.z) * fx;
      const d = Math.hypot(a.x + fx * u - p.x, a.z + fz * u - p.z); if (d < best.d) best = { s: this.cum[i] + u, off, d };
    }
    return best;
  }
}
export function routeTo(g, to) { const b = g.me.b; return new Route([{ x: b.x, z: b.z }, ...g.w.path(b, to)]); }

// ---- drawing (browser only)
export function ring(kit, r = 0.5, color = [2, 0.9, 0.25], w = 0.08, opacity = 0.85) {
  const { THREE } = kit, m = new THREE.Mesh(new THREE.RingGeometry(r - w, r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 6; return kit.add(m);
}
export function disc(kit, r = 1, color = [1.5, 0.2, 0.1], opacity = 0.35) {
  const { THREE } = kit, m = new THREE.Mesh(new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 5; return kit.add(m);
}
export function blob(kit, r = 0.3, opacity = 0.4) { return disc(kit, r, [0, 0, 0], opacity); }
export function halo(kit, color = [1, 0.7, 0.3], s = 1) {
  const { THREE } = kit;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(...color) }, uS: { value: s } },
    vertexShader: 'uniform float uS; varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.,0.,0.,1.); mv.xy += position.xy * uS; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uC; varying vec2 vUv; void main(){ float r = max(0.0, 1.0 - length(vUv - .5) * 2.0); gl_FragColor = vec4(uC * r * r, 1.0); }' }));
  m.frustumCulled = false; m.renderOrder = 7; return kit.add(m);
}
export function freeAll(kit) { kit.root.traverse(o => { if (o.isMesh && !o.userData.m) { o.geometry.dispose(); o.material.dispose?.(); } }); }
export { EXTRAS };
// An option that may be a bare place or a record describing one.
export const spec = (v, k = 'at') => (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Person) && !(k === 'at' && v.x !== undefined && v.at === undefined) ? { ...v } : { [k]: v });

// Walk someone toward a moving target, finding a way round furniture.
export function pursue(g, who, to, speed, dt) {
  const b = who.b, n = who.chase ||= { t: -9, pts: null };
  if (g.time - n.t > 0.6 || !n.pts) { n.t = g.time; n.pts = g.w.clear(b, to, 0.3) ? null : g.w.path(b, to); n.direct = !n.pts; if (!n.pts) n.pts = []; }
  if (n.direct) return b.toward(g.w, to, speed, dt);
  while (n.pts.length > 1 && dist2(b, n.pts[0]) < 0.35) n.pts.shift();
  const p = n.pts[0] || to; b.toward(g.w, p, speed, dt, { ghost: true, near: 0.05 }); return false;
}

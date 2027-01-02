// Puts the director's scene on screen: bodies, props, effects and the camera.
import * as THREE from '../gfx/three.js';
import { propMesh, carMesh, loadProps, isCar } from '../gfx/view.js';
import { pack, forget, cached } from '../gfx/assets.js';
import { gather, reach } from '../gfx/sight.js';
import * as Cast from '../cast/index.js';
import * as kit from './kit.js';
import bowlView from '../bowl/view.js';
import { T } from '../core/tuning.js';
import { MOODS, faceOf } from '../core/moods.js';
import { clamp, damp, dampAngle, wrap, dist2 } from '../core/world.js';
import { needs } from '../core/load.js';
import { CARS } from '../core/ext.js';
import { ACT, BUDDIES } from '../core/net.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), tmp = V(), UP = V(0, 1, 0);
const CALM = /^(idle|idle2|look|arms|listen|proud|think|nervous|sad|angry|slouch|hips|clasped)$/;
const LOW = /^(lie|recline|sitGround|lounge|bath|fall)/;
const ease = t => t * t * (3 - 2 * t);

export const preload = sc => Promise.all([pack(`sets/${sc.set}.bin`), Cast.loadRig(), ...needs(sc).models.map(Cast.load)]);

export class Stage {
  constructor(view) {
    this.v = view; this.kit = kit; this.THREE = THREE; this.opts = { shake: 1, flash: 1, motion: 1 };
    this.figs = {}; this.props = {}; this.fx = {}; this.peers = new Map(); this.assets = {}; this.mods = [];
    this.yaw = 0; this.pitch = 0.16; this.zoom = 1; this.dist = 3; this.trauma = 0; this.flashV = 0; this.fadeIn = 0;
    this.pos = V(); this.at = V(); this.pivot = V(); this.fov = T.fovDeg; this.shot = null; this.n = 0; this.cine = null; this.idleLook = 9; this.g = null;
  }

  // ------------------------------------------------------------ building
  async load(g) {
    const sc = g.sc; this.unload();
    const need = needs(sc), models = [...new Set([...need.models, ...Object.values(g.cast).filter(a => !a.o.ghost).map(a => a.model)])];
    const files = models.map(Cast.fileOf);
    for (const f of Cast.trimActors(files, this.v.q.mat > 2 ? 24 : 14)) delete this.assets[f];
    for (const k of cached('sets/')) if (k !== `sets/${sc.set}.bin`) forget(k);
    const props = [...need.props, ...Object.values(g.props).map(p => p.model), ...Object.values(g.cast).map(a => a.held).filter(Boolean)];
    const own = g.x.gfx && sc.setGfx !== false ? import(`../${g.x.gfx}`) : null;
    const [, , list, mod, dressing] = await Promise.all([loadProps(props), Cast.loadRig(), Promise.all(models.map(Cast.load)), sc.gfx ? sc.gfx() : null, own]);
    files.forEach((f, i) => { this.assets[f] = list[i]; });
    this.opts0 = { inside: sc.inside, ...(g.x.opts || {}), ...(sc.opts || {}) };
    await this.v.load(sc.set, g.look, this.insideOpts(g));
    this.g = g; this.lookName = g.look; this.insideFor = g.inside; this.seen = null; this.propN = 0;
    this.fadeIn = 1; this.snap = true; this.yaw = g.camYaw; this.pitch = g.w.indoor ? 0.12 : 0.16; this.trauma = this.flashV = 0; this.camN = -1; this.side = 1;
    Object.assign(this.v.grade, { fade: 1, flash: 0, hurt: 0, dof: 0, bars: 0, mem: 0, exp: 1, sat: 1 });
    this.mods = [bowlView(this, g)];
    if (dressing) { this.dressing = (dressing.default || dressing.make)(this, g); this.mods.push(this.dressing); }
    if (mod) { const m = (mod.default || mod.make)(this, g); this.mods.push(m); this.mod = m; }
    for (const m of this.mods) await m.load?.(this, g);
    this.sync(0);
  }
  insideOpts(g) {
    const i = g.inside; if (!i) return this.opts0;
    return typeof i === 'string' ? { ...this.opts0, inside: i } : { ...this.opts0, ins: { ...(this.opts0.ins || {}), ...i } };
  }
  unload() {
    for (const m of this.mods) m.dispose?.(this, this.g);
    for (const id in this.figs) this.figs[id].f.dispose(); for (const p of this.peers.values()) p.f?.dispose();
    this.mods = []; this.mod = null; this.dressing = null; this.g = null; this.v.clear();
    this.figs = {}; this.props = {}; this.fx = {}; this.peers = new Map(); this.shot = null; this.cutFor = null; this.partner = this.last = this.cur = this.askFor = null; this.keepSpot = false; this.glide = 0; this.fill = null; this.cine = null;
  }
  // Adds an object to the scene; it goes when the scene does.
  add(o) { this.v.dyn.add(o); return o; }
  fig(id) { const a = this.g?.who(id); return a ? this.figs[a.id]?.f || null : null; }
  obj(id) { return this.props[id]?.m || null; }

  make(model) {
    const file = Cast.fileOf(model), a = this.assets[file];
    if (!a || a.gone) { Cast.load(model).then(x => { this.assets[file] = x; }).catch(() => {}); return null; }
    const f = Cast.make(a, model); this.v.dyn.add(f.root); return f;
  }

  // ------------------------------------------------------------ events
  handle(e, x) {
    if (!this.g) return;
    switch (e) {
      case 'shake': this.trauma = Math.min(1, this.trauma + x); break;
      case 'flash': this.flashV = Math.max(this.flashV, x); break;
      case 'burst': this.v.fx.burst(x.kind, [x.x, x.y, x.z], x.n, x.s); break;
      case 'line': if (!x.bg && !x.free) this.cutFor = x; break;
      case 'cueLine': if (x.who) this.cutFor = { who: x.who, line: x.line, pre: true }; break;
      case 'judge': if (x.q === 2 && this.shot && this.g.talking) this.shot.kick = 1; break;
      case 'cue': for (const m of this.mods) m.cue?.(x.name, x.data, this, this.g); break;
      case 'use': this.v.fx.burst('glint', [x.p.x, x.p.y + 1, x.p.z], 8); break;
    }
    for (const m of this.mods) m.event?.(e, x, this, this.g);
  }

  // ------------------------------------------------------------ per frame
  look(dx, dy) { if (dx || dy) { this.yaw = wrap(this.yaw - dx); this.pitch = clamp(this.pitch + dy, T.pitchMinRad, T.pitchMaxRad); this.idleLook = 0; } }

  sync(dt) {
    const g = this.g;
    for (const t in this.v.set.tagged) for (const o of this.v.set.tagged[t]) o.visible = g.tags.has(t);
    for (const e of this.v.fx.emitters) if (e.t) { e.on = g.tags.has(e.t); if (e.obj) e.obj.visible = e.on; }
    for (const id in g.props) {
      const p = g.props[id]; let o = this.props[id];
      if (!o || o.p !== p || o.model !== p.model) {
        o?.m.removeFromParent();
        let m;
        if (p.model[0] === '@') { const k = p.model.slice(1); m = (this.mod?.build?.[k] || this.dressing?.build?.[k])?.(p, this, g) || new THREE.Group(); }
        else if (CARS.has(p.model) && !isCar(p.model)) { m = new THREE.Group(); const hold = m; loadProps([p.model]).then(() => { const c = carMesh(p.model, !!this.v.look?.lamps); hold.add(c); Object.assign(hold.userData, c.userData); }).catch(() => {}); }
        else m = isCar(p.model) ? carMesh(p.model, !!this.v.look.lamps) : propMesh(p.model);
        m.rotation.order = 'YXZ'; this.v.dyn.add(m); o = this.props[id] = { m, p, model: p.model }; this.propN++;
      }
      const m = o.m; m.visible = !p.hidden; m.position.set(p.x, p.y, p.z); m.rotation.set(p.rx, p.ry, p.rz); m.scale.setScalar(p.s);
      const c = m.userData.car;
      if (c && dt) {
        if (!g.w.indoor && !p.rx) { const fx = Math.sin(p.ry) * 1.4, fz = Math.cos(p.ry) * 1.4; m.rotation.x = -Math.atan2(g.w.height(p.x + fx, p.z + fz) - g.w.height(p.x - fx, p.z - fz), 2.8); }
        m.userData.wheels.forEach((w, i) => { w.children[0].rotation.x += p.v * dt / c.r; if (i < 2) w.rotation.y = -p.steer * 0.4; });
      }
      m.userData.update?.(dt, p, this, g);
    }
    for (const id in this.props) if (!g.props[id]) { this.props[id].m.removeFromParent(); delete this.props[id]; this.propN++; }
    for (const id in g.fx) {
      const f = g.fx[id]; let o = this.fx[id];
      if (o && o.f !== f) { this.unfx(id); o = null; }
      if (!o) {
        const fire = /fire|blaze|bonfire|torch/.test(f.k) && f.light !== false;
        o = this.fx[id] = { f, e: f.k === 'light' ? null : this.v.fx.add({ ...f }), l: fire || f.k === 'light' ? this.v.addLight([f.p[0], f.p[1] + (fire ? 0.8 : 0), f.p[2]], f.c || '#ff8a3a', f.i || 1.2 * Math.sqrt(f.s || 1), f.r || 8 + 5 * (f.s || 1), fire ? 'fire' : f.kind || 'lamp') : null };
      }
      if (o.e) { o.e.p = f.p; if (o.e.obj) o.e.obj.position.set(...f.p); } if (o.l && f.k !== 'light') o.l.p = [f.p[0], f.p[1] + 0.8, f.p[2]]; if (o.l && f.k === 'light') { o.l.p = f.p; if (f.i !== undefined) o.l.i = f.i; }
    }
    for (const id in this.fx) if (!g.fx[id]) this.unfx(id);
    for (const id in g.cast) {
      const a = g.cast[id]; let F = this.figs[id];
      if (a.o.ghost) continue;
      if (!F || F.a !== a || F.model !== a.model) {
        if (F) this.unfig(id);
        const f = this.make(a.model); if (!f) continue;
        F = this.figs[id] = { f, a, model: a.model, anim: null, held: null, over: undefined, head: V(), t: Math.random() * 5, once: 0 };
        f.root.rotation.order = 'YXZ'; this.place(F); f.update(0.016);
      }
      this.animate(F, dt);
    }
    for (const id in this.figs) if (!g.cast[id]) this.unfig(id);
  }
  unfx(id) { const o = this.fx[id]; if (o.e) this.v.fx.remove(o.e); if (o.l) this.v.removeLight(o.l); delete this.fx[id]; }
  unfig(id) { const F = this.figs[id]; F.f.root.removeFromParent(); F.f.dispose(); delete this.figs[id]; }
  place(F) { const a = F.a, b = a.b; F.f.root.position.set(b.x, b.y + a.dy, b.z); F.f.root.rotation.set(a.tilt[0], b.ry, a.tilt[1]); F.f.root.scale.setScalar(a.scale); }

  speech() { const g = this.g, s = g.dlg || g.bg; return s?.line ? s : null; }

  animate(F, dt) {
    const g = this.g, a = F.a, f = F.f, b = a.b;
    f.root.visible = !a.hidden; if (a.hidden) return;
    const jumped = a.jumped || this.snap; a.jumped = false;
    this.place(F); F.t += dt;
    if (f.animal) { f.speed = b.speed; f.anim = a.once?.anim || a.anim; f.params = a.v; f.update(dt); F.head.set(b.x, b.y + 0.3, b.z); return; }
    const sp = this.speech(), talking = !!sp && sp.who === a && sp.t < sp.dur && !sp.over;
    if (a.held !== F.held) { F.held = a.held; Cast.grip(f, a.held); F.over = undefined; }
    // a seated gesture plays over the upper body only
    const seatedAct = a.once && a.seated ? Cast.seated(a.once.anim) : null;
    const over = seatedAct || a.over || (a.once && !a.seated ? null : f.gripOver) || null;
    if (over !== F.over) { F.over = over; f.setOverlay(over ? Cast.resolve(over) : null); }

    const mood = talking ? sp.line.mood : (F.linger > 0 && F.said) || a.mood;
    if (talking) { F.said = sp.line.mood; F.linger = T.faceLingerSec; } else F.linger = (F.linger || 0) - dt;
    const k = talking || !F.said || F.linger <= 0 ? 1 : 0.5;
    if (mood !== F.mood || k !== F.k) { F.mood = mood; F.k = k; const M = faceOf(mood); for (const q in M) M[q] *= k; f.setMood(M); f.jaw = MOODS[mood]?.[4] ?? 1; if (jumped || F.anim === null) f.settleFace(); }
    f.talking = talking; f.lips = talking ? this.level : null;

    const moving = b.speed > 0.15 && !a.ride;
    let want = a.anim, restart = false;
    if (moving || (a.isMe && g.free)) want = 'move';
    else if (a.once && !a.seated) { want = a.once.anim; if (a.once.n !== F.once) { F.once = a.once.n; restart = true; } }
    else if (talking) {
      if (CALM.test(want)) { want = (MOODS[sp.line.mood] || MOODS.calm)[2]; if (want === 'shrug') want = 'talk2'; }
      else if (want === 'sit') want = Cast.sitTalk?.(sp.line.mood) || 'sitTalk';
    } else if (g.talking && want === 'idle' && sp?.who && sp.who !== a && dist2(b, sp.who.b) < 6) want = 'listen';
    f.gait = Cast.gait(a.gait);
    f.params = a.v;
    if (want === 'move') { f.move(jumped ? 0 : 0.25); f.lean = clamp(b.turn * T.leanPerRadPerSec, -T.maxLeanRad, T.maxLeanRad); }
    else {
      f.lean = 0;
      if (want !== F.anim || restart) {
        const first = F.anim === null, name = Cast.resolve(want);
        const once = a.once && !a.seated;
        f.play(name, first || jumped ? 0 : once ? 0.15 : 0.3, { restart, rate: a.rate });
        if (first && f.cur && !f.cur.loop && !once) f.t = f.cur.dur;
      } else if (f.done && !(a.once && !a.seated) && !/fall|getup/.test(want)) f.play(Cast.resolve(want), 0.3, { restart: true });
      f.rate = a.rate;
    }
    F.anim = want; f.speed = b.speed;

    // eyes
    let look = null;
    if (a.lookAt) { const o = (typeof a.lookAt === 'string' || a.lookAt.b) && g.who(typeof a.lookAt === 'string' ? a.lookAt.replace('$', '') : a.lookAt); if (o) look = this.figs[o.id]?.head; else if (a.lookAt === 'cam') look = this.v.cam.position; else if (a.lookAt !== 'none') { const p = g.pos(a.lookAt); look = (F.li ||= V()).set(p.x, p.y + (Array.isArray(a.lookAt) && a.lookAt.length > 3 ? 0 : 1.2), p.z); } }
    else if (!moving && !a.extra && !/lie|fall|fly|glide|read|aim|bowl|swim|sling/.test(want)) {
      let o = null;
      if (sp?.who && (g.talking || dist2(b, sp.who.b) < 6)) o = sp.who !== a ? sp.who : a.isMe ? this.partner : g.me.hidden ? null : (this.last && this.last !== a && !this.last.isMe && g.cast[this.last.id] ? this.last : g.me);
      else if (a.isMe && g.cueS) o = this.partner;
      else if (!a.isMe && g.free && CALM.test(a.anim) && dist2(b, g.me.b) < 4) o = g.me;
      if (o && o !== a && !o.hidden && dist2(o.b, b) < 12) look = this.figs[o.id]?.head;
    }
    f.look = look || null; f.eyesShut = a.eyes || a.anim === 'fall';

    const far = this.v.cam.position.distanceToSquared(f.root.position);
    F.acc = (F.acc || 0) + dt;
    if (far < 900 || a.isMe || F.acc > 0.06 || jumped || this.cutFor || !F.posed) { f.update(Math.min(F.acc, 0.2)); F.acc = 0; F.posed = true; f.root.updateMatrixWorld(true); f.bonePos('head', F.head); F.head.y += 0.08; }
  }

  update(dt, peers = []) {
    const g = this.g; if (!g) return;
    if (g.jumped) { g.jumped = false; this.snap = true; this.yaw = g.camYaw; this.shot = null; }
    if (g.look !== this.lookName || g.inside !== this.insideFor) { this.lookName = g.look; this.insideFor = g.inside; this.v.opts = this.insideOpts(g); this.v.relight(g.look); }
    this.sync(dt);
    if (this.cutFor) { const s = this.cutFor; this.cutFor = null; this.cut(s); }
    if (g.ask && this.askFor !== g.ask) { this.askFor = g.ask; this.cut({ who: g.ask.who || this.partner || this.nearest(), ask: true }); }
    if (g.shot && this.shotFor !== g.shot.n) { this.shotFor = g.shot.n; this.direct(g.shot); }
    if (!g.shot && !g.talking && !g.ask && this.shot) { this.shot = null; this.yaw = g.me.b.ry; this.snap = true; }
    for (const m of this.mods) m.update?.(dt, this, g);
    this.company(peers, dt); this.camera(dt); this.lights(); this.seat();
    const G = this.v.grade, q = g.grade;
    this.fadeIn = Math.max(0, this.fadeIn - dt * 2);
    G.fade = Math.max(g.fadeV, this.fadeIn);
    this.flashV = Math.max(0, this.flashV - dt * 3); G.flash = this.flashV * this.opts.flash * 0.6;
    G.hurt = damp(G.hurt, q.hurt, 4, dt); G.mem = q.mem; G.sat = q.sat; G.exp = q.exp;
    const cine = (!!g.talking && !g.talking.o.free) || !!g.cam?.bars;
    G.bars = damp(G.bars, q.bars || (cine && this.v.cam.aspect > 1.3 && !this.noBars ? 0.06 : 0), 4, dt);
    const play = !this.shot && !g.cam && !this.cine && this.v.q.mat > 1 && !this.v.indoor;
    const want = q.dof || this.dofNow || this.shot?.dof || (play ? T.playDof : 0);
    if (want) {
      const near = play && !q.dof ? 0 : 1; if (G.nearDof !== near) { G.dof = 0; G.nearDof = near; }
      G.dead = near ? 0.08 : T.playDofDead;
      G.focus = near ? this.pos.distanceTo(this.at) : this.pos.distanceTo(tmp.set(g.me.x, g.me.y + 1.2, g.me.z)) + T.playDofAheadM;
    }
    G.dof = this.cutNow ? want : damp(G.dof, want, 5, dt);
    for (const m of this.mods) m.after?.(dt, this, g);
  }

  lights() {
    const g = this.g, L = this.v.look, dark = L?.night && !this.v.indoor && (this.shot || g.game) && !this.cine;
    if (dark) {
      this.fill ||= this.v.addLight([0, 0, 0], '#ffd8b0', 0, 7, 'fill');
      const h = this.shot?.who ? this.headOf(this.shot.who) : this.at, to = V(this.pos.x - h.x, 0, this.pos.z - h.z), n = Math.min(2.2, to.length()); to.normalize();
      this.fill.off = false; this.fill.p = [h.x + to.x * n - to.z * 0.9, h.y + 0.9, h.z + to.z * n + to.x * 0.9]; this.fill.i = T.nightFill;
    } else if (this.fill) this.fill.off = true;
    const s = this.v.spot, c = g.game?.car;
    if (c && L?.lamps) { const fx = Math.sin(c.ry), fz = Math.cos(c.ry); s.position.set(c.x + fx * 2, c.y + 1, c.z + fz * 2); s.target.position.set(c.x + fx * 25, c.y - 1, c.z + fz * 25); s.intensity = 220; s.distance = 90; s.angle = 0.55; }
    else if (!this.keepSpot) s.intensity = 0;
  }

  seat() {
    const C = this.v.contacts, cam = this.v.cam.position; C.begin();
    if (this.v.q.mat) {
      const k = T.contactShadow * (this.v.indoor ? 1 : this.v.look.night ? 0.8 : 0.75);
      for (const id in this.figs) {
        const F = this.figs[id], r = F.f.root, a = F.a; if (!r.visible || a.ride || a.dy > 0.3 || a.b.air || r.position.distanceToSquared(cam) > 1600) continue;
        const y = r.position.y, s = a.scale;
        if (/^(lie|fall)/.test(a.anim)) C.add(a.x, y, a.z, 1.1 * s, 2.2 * s, a.ry, k * 0.8);
        else C.add(a.x, y, a.z, (F.f.animal ? 0.5 : 1) * s, (F.f.animal ? 0.7 : 1) * s, a.ry, k * 0.7);
      }
      for (const p of this.peers.values()) C.add(p.f.root.position.x, p.f.root.position.y, p.f.root.position.z, 1, 1, 0, k * 0.7);
      for (const id in this.props) { const m = this.props[id].m, c = m.userData.car; if (c && m.visible) C.add(m.position.x, m.position.y + 0.04, m.position.z, c.W * 1.5, c.L * 1.3, m.rotation.y, Math.min(0.8, k * 1.4)); }
    }
    C.end();
  }

  company(peers, dt) {
    const seen = new Set();
    for (const p of peers) {
      if (p.act === ACT.hidden) continue;
      seen.add(p.id); let o = this.peers.get(p.id);
      if (!o) { const f = this.make(p.model || BUDDIES[(p.id - 1) % BUDDIES.length]); if (!f) continue; f.move(0); this.peers.set(p.id, o = { f }); }
      o.f.root.position.set(p.x, p.y, p.z); o.f.root.rotation.y = p.ry; o.f.speed = Math.min(p.speed || 0, 6);
      if (p.emote > 0) { p.emote -= dt; o.f.play(Cast.resolve(p.gesture || 'wave')); } else if (p.act === ACT.talk) o.f.play('talk'); else o.f.move();
      o.f.update(dt);
    }
    for (const [id, o] of this.peers) if (!seen.has(id)) { o.f.root.removeFromParent(); o.f.dispose(); this.peers.delete(id); }
  }

  // ------------------------------------------------------------ framing
  headOf(a) { const F = this.figs[a.id]; return F && F.posed || F?.f.animal ? F.head.clone() : V(a.x, a.y + (a.seated ? 1.2 : 1.6), a.z); }
  sight(p, r) {
    const s = this.seen; if (s && s.p.distanceTo(p) + r <= s.r && s.n === this.propN) return s.tris;
    const R = Math.max(r + 2, 6); this.v.world.updateMatrixWorld(true);
    this.seen = { p: p.clone(), r: R, n: this.propN, tris: gather([this.v.world], p, R) }; return this.seen.tris;
  }
  around(sub, bearing, dist, lift = 0, { keep = [], offs, face } = {}) {
    const w = this.g.w; let best = null; const tris = this.sight(sub, dist + 1);
    for (const o of offs || [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, 3.1]) {
      const a = bearing + o, dx = Math.sin(a), dz = Math.cos(a), D = dist + 0.3;
      let r = w.indoor || !this.g.sc.open ? w.ray(sub.x, sub.z, dx, dz, D, 1.3) : D;
      if (tris.length) { const far = reach(tris, sub, tmp.set(sub.x + dx * D, sub.y + lift * D / dist, sub.z + dz * D)); if (far > 0.2) r = Math.min(r, far); }
      r = Math.max(0.4, r - 0.25);
      let score = r / dist - Math.abs(o) * 0.25;
      if (face !== undefined) score -= Math.max(0, Math.abs(wrap(a - face)) - 1.0) * 2.5;
      for (const id in this.figs) {
        const F = this.figs[id]; if (F.a.hidden || keep.includes(F.a) || dist2(F.head, sub) < 0.3) continue;
        const px = F.head.x - sub.x, pz = F.head.z - sub.z, t = px * dx + pz * dz, off = Math.abs(px * dz - pz * dx);
        if (t > 0.2 && t < r + 0.5 && off < 0.35 + 0.3 * Math.max(0, r - t)) score -= off < 0.45 ? 1.2 : 0.7;
      }
      if (!best || score > best.score) best = { score, p: V(sub.x + dx * r, sub.y + lift * r / dist, sub.z + dz * r), r };
      if (score > 0.95) break;
    }
    if (!w.indoor) best.p.y = Math.max(best.p.y, w.height(best.p.x, best.p.z) + 0.3); else best.p.y = Math.min(best.p.y, w.ceil - 0.15);
    return best;
  }
  nearest(to = this.g.me) {
    let best = null, bd = 10;
    for (const id in this.g.cast) { const a = this.g.cast[id]; if (a === to || a.hidden || a.extra || a.animal || !this.figs[id]) continue; const d = dist2(a.b, to.b) + Math.abs(wrap(Math.atan2(a.x - to.x, a.z - to.z) - to.ry)); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  turn(a, ry) { a.b.ry = ry; a.faceTo = undefined; const F = this.figs[a.id]; if (F && !F.f.animal) { this.place(F); F.f.root.updateMatrixWorld(true); F.f.bonePos('head', F.head); F.head.y += 0.08; } }
  set(s) { s.t = 0; s.drift = (this.n++ % 2 ? 1 : -1) * 0.02; this.shot = s; this.snap = true; }

  other(who) {
    const g = this.g, ok = a => a && a !== who && !a.hidden && g.cast[a.id] === a && this.figs[a.id] && dist2(a.b, who.b) < 12;
    if (who.isMe) return ok(this.partner) ? this.partner : this.nearest();
    if (ok(this.last) && (!this.last.isMe || !ok(g.me))) return this.last;
    return ok(g.me) ? g.me : this.nearest(who);
  }
  single(who, { close = false, low = false, other = this.other(who) } = {}) {
    const h = this.headOf(who), lying = /^(lie|fall)/.test(who.anim), lowish = LOW.test(who.anim);
    let bear = who.ry, gap = 3;
    if (other) { const o = this.headOf(other); gap = dist2(o, h); bear = Math.atan2(o.x - h.x, o.z - h.z); const t = wrap(bear - who.ry); if (who.seated || who.fixed) bear = who.ry + clamp(t, -1.0, 1.0); }
    const sgn = who.isMe ? -this.side : this.side, dist = lying ? 2.2 : clamp(close ? 1.5 : 2.2, 1.3, Math.max(1.5, gap + 0.4));
    const swing = other ? Math.max(0.45, Math.min(1.1, 1.2 / Math.max(0.8, gap))) : 0.4;
    const r = this.around(h, bear + sgn * swing, dist, lying ? 1.2 : low ? -0.6 : lowish ? 0.3 : 0.02, { keep: [who], face: bear, offs: [0, 0.3, -0.2, 0.6, -2 * swing, 1, -2 * swing - 0.5, -swing, 1.6, -1.6, 2.4].map(x => x * sgn) });
    return { kind: 'close', who, pos: r.p, at: h.clone().add(V(0, lying ? 0 : -0.12, 0)), fov: r.r < 1.2 ? clamp(36 * 1.5 / r.r, 40, 62) : close ? 30 : 36, dof: 0.7 };
  }
  two(a, b, wide = false) {
    const A = this.headOf(a), B = b ? this.headOf(b) : A, mid = A.clone().lerp(B, 0.5), gap = dist2(A, B), indoor = this.g.w.indoor;
    const base = b ? Math.atan2(B.x - A.x, B.z - A.z) + this.side * 1.35 : a.ry + 0.6 * this.side;
    const r = this.around(mid, base, (wide ? (indoor ? 3.4 : 6) : 2.4) + gap * 0.9, wide ? 0.3 : 0.05, { keep: [a, b], offs: [0, 0.4, -0.4, -2.7, -2.3, -3.1, 0.9, -0.9, 1.6] });
    return { kind: 'wide', pos: r.p, at: mid.add(V(0, wide ? -0.35 : -0.2, 0)), fov: clamp((wide ? 50 : 40) * Math.max(1, (2.4 + gap) / (r.r + 0.8)), 40, 70), dof: 0.3 };
  }
  direct(s) {
    const g = this.g, [a, b] = s.args.map(i => g.who(i)), who = a || g.me;
    if (s.shot === 'wide') { const p = a || (g.me.hidden ? this.nearest() || g.me : g.me); return this.set({ ...this.two(p, b || this.other(p), true), fixed: true }); }
    if (s.shot === 'two') return this.set({ ...this.two(who, b || this.other(who)), fixed: true });
    if (s.shot === 'over' && b) { const A = this.headOf(a), B = this.headOf(b), d = B.clone().sub(A).setY(0).normalize(), side = V(-d.z, 0, d.x).multiplyScalar(0.4 * this.side); return this.set({ kind: 'close', who: b, keep: a, pos: A.clone().addScaledVector(d, -0.9).add(side).add(V(0, 0.05, 0)), at: B.add(V(0, -0.1, 0)), fov: 38, dof: 0.7, fixed: true }); }
    const sh = this.single(who, { close: s.shot !== 'low', low: s.shot === 'low' });
    if (s.shot === 'punch') { sh.fov *= T.punchInFov; sh.punch = true; }
    this.set({ ...sh, fixed: true, once: s.shot === 'react' || s.shot === 'punch' });
  }
  cut(s) {
    const g = this.g; if ((g.cam && !g.cam.cut) || g.holdShot) return;
    const who = s.who && !s.who.hidden && this.figs[s.who.id] ? s.who : null;
    if (this.shot?.fixed && !this.shot.used) { this.shot.used = true; if (!s.pre) g.shot = null; else this.shot.used = false; return; }
    for (const a of [g.me, who]) if (a && a.faceTo !== undefined && !a.walker) this.turn(a, a.faceTo);
    if (who && !who.isMe) this.partner = who;
    if (who) {
      const o = this.other(who);
      if (o && !who.seated && !who.fixed && !who.walker && CALM.test(who.anim) && dist2(o.b, who.b) > 0.5) { const to = Math.atan2(o.x - who.x, o.z - who.z); if (Math.abs(wrap(to - who.ry)) > 0.9) this.turn(who, to); }
      if (!s.ask && !s.pre) { if (this.cur && this.cur !== who) this.last = this.cur; this.cur = who; }
      if (this.shot?.who === who && this.shot.kind === 'close' && !this.shot.fixed) return;
      const intense = /angry|furious|outraged|shout|menace|whisper|incredulous|deadpan|grief|scheming/.test(s.line?.mood || '');
      if (!this.shot && !s.ask && o && !g.sc.noWide) return this.set({ ...this.two(who, o, true), opener: true });
      return this.set(this.single(who, { close: !s.ask && (intense || this.n % 3 === 0), other: o }));
    }
    if (g.cam) { this.shot = null; this.snap = true; return; }
    if (this.shot?.kind === 'wide' && this.shot.t < 8) return;
    const a = g.me.hidden ? this.nearest() : g.me; if (a) this.set(this.two(a, this.other(a), true));
  }

  // ------------------------------------------------------------ camera
  point(q, h = 0) {
    if (Array.isArray(q) && q.length === 3) return V(q[0], q[1], q[2]);
    if (q?.isVector3) return q.clone();
    if (typeof q === 'function') return this.point(q(this.g), h);
    const who = typeof q === 'string' && (q[0] === '$' || !this.g.has(q)) ? this.g.who(q.replace('$', '')) : q?.b ? q : null;
    if (who) return h ? V(who.x, who.y + h, who.z) : this.headOf(who);
    const p = this.g.pos(q); return V(p.x, p.y + h, p.z);
  }
  // Resolves a scripted camera.
  scripted(C, dt) {
    const g = this.g;
    if (typeof C === 'function') { const r = C(dt, g, this); return { pos: this.point(r.pos), at: this.point(r.at), fov: r.fov || 45, roll: r.roll || 0, dof: r.dof || 0, k: r.k || 0 }; }
    const u = C.sec ? clamp(this.camT / C.sec, 0, 1) : 0, e = C.linear ? u : ease(u), L = (v, d) => (Array.isArray(v) ? v[0] + (v[1] - v[0]) * e : v ?? d);
    const fov = L(C.fov, 45);
    if (C.chase) {
      const p = g.props[C.chase] || g.who(C.chase)?.b || g.me.b, sp = clamp(Math.abs(p.v ?? p.speed ?? 0) / T.carMaxMps, 0, 1);
      this.yaw = this.snap ? p.ry : dampAngle(this.yaw, p.ry, C.k || 4, dt);
      const d = (C.dist || T.carCamDistM) + sp, pos = V(p.x - Math.sin(this.yaw) * d, p.y + (C.h || T.carCamHeightM), p.z - Math.cos(this.yaw) * d);
      if (!g.w.indoor) pos.y = Math.max(pos.y, g.w.height(pos.x, pos.z) + 0.6);
      const ah = C.ahead ?? 3; return { pos, at: V(p.x + Math.sin(this.yaw) * ah, p.y + (C.look ?? 1.1), p.z + Math.cos(this.yaw) * ah), fov: (C.fov || T.fovDeg) + sp * T.carFovAddDeg * this.opts.motion, dof: 0 };
    }
    if (C.on || C.orbit) {
      const sub = C.on || C.orbit, who = g.who(typeof sub === 'string' ? sub.replace('$', '') : sub), p = g.pos(sub);
      if (this.base === undefined) this.base = C.abs ? 0 : p.ry;
      const base = C.follow ? p.ry : this.base, a = base + L(C.a, 0.5), d = L(C.d, 3), h = L(C.h, 1.5);
      const at = C.look !== undefined ? V(p.x, p.y + L(C.look, 1.3), p.z) : who ? this.headOf(who).add(V(0, -0.15, 0)) : V(p.x, p.y + 1, p.z);
      if (C.fixedAt) { this.anchorAt ||= at.clone(); at.copy(this.anchorAt); }
      return { pos: V(p.x + Math.sin(a) * d, p.y + h, p.z + Math.cos(a) * d), at, fov, dof: C.dof ?? 0.4, roll: L(C.roll, 0), k: C.k || 0 };
    }
    const pos = this.point(C.pos, C.h ?? 1.6), at = this.point(C.at, C.look ?? (typeof C.at === 'string' && !g.has(C.at) ? 0 : 1.2));
    if (C.to) pos.lerp(this.point(C.to, C.h2 ?? C.h ?? 1.6), e);
    if (C.at2) at.lerp(this.point(C.at2, C.look2 ?? C.look ?? 1.2), e);
    return { pos, at, fov, dof: C.dof ?? 0.3, roll: L(C.roll, 0), k: C.k || 0 };
  }

  camera(dt) {
    const g = this.g, cam = this.v.cam, b = g.me.b, w = g.w, portrait = cam.aspect < 1;
    let pos, at, fov = w.indoor ? T.fovIndoorDeg : T.fovDeg, k = 0, roll = 0; this.v.clearView = false; this.dofNow = 0;
    if (g.camN !== this.camN) { const glide = g.cam?.glide && this.camN >= 0; this.camN = g.camN; this.camT = 0; this.base = undefined; this.anchorAt = null; if (glide) this.glide = 1.5; else this.snap = true; if (!g.cam) this.yaw = g.camYaw = b.ry; }
    const C = this.cine || (g.cam && !(g.cam.cut && this.shot) ? g.cam : null);
    if (C) {
      this.camT += dt; ({ pos, at, fov, roll = 0, dof: this.dofNow = 0, k = 0 } = this.scripted(C, dt));
      if (this.glide > 0) { this.glide -= dt; k = 3; }
      if (portrait && !C.keepFov) fov = Math.min(90, fov * 1.3);
    } else if (this.shot) {
      const s = this.shot; s.t += dt;
      if (s.who && this.figs[s.who.id] && !/^(lie|fall)/.test(s.who.anim)) s.at.lerp(this.headOf(s.who).add(V(0, -0.12, 0)), 1 - Math.exp(-3 * dt));
      const off = s.pos.clone().sub(s.at), m = this.opts.motion;
      off.applyAxisAngle(UP, s.drift * Math.min(s.t, 10) * m).multiplyScalar(1 - Math.min(0.08, s.t * 0.008) * m);
      pos = s.at.clone().add(off); at = s.at; fov = s.fov * (portrait ? 1.35 : 1);
      if (s.kick > 0) { s.kick = Math.max(0, s.kick - dt * 1.5); s.zoomK = damp(s.zoomK || 0, 1, 12, dt); }
      if (s.zoomK) fov *= 1 - 0.1 * s.zoomK * m;
      this.v.clearView = !w.indoor;
    } else {
      this.idleLook += dt;
      if (this.idleLook > 1.5 && b.speed > 1 && Math.abs(wrap(b.ry - this.yaw)) < 2.2) this.yaw = dampAngle(this.yaw, b.ry, T.camAutoFollowPerSec * (this.autoFollow ? 3 : 1), dt);
      const target = V(b.x + b.vx * T.lookAheadM * 0.3, b.y + T.camHeightM - (g.me.seated ? 0.4 : 0), b.z + b.vz * T.lookAheadM * 0.3);
      if (this.snap || this.pivot.distanceTo(target) > 8) this.pivot.copy(target); else { this.pivot.x = damp(this.pivot.x, target.x, T.camFollowPerSec, dt); this.pivot.z = damp(this.pivot.z, target.z, T.camFollowPerSec, dt); this.pivot.y = damp(this.pivot.y, target.y, 6, dt); }
      const want = (g.sc.camDist || (w.indoor ? T.camDistIndoorM : T.camDistM)) * this.zoom * (portrait ? 1.15 : 1);
      const dx = -Math.sin(this.yaw) * Math.cos(this.pitch), dz = -Math.cos(this.yaw) * Math.cos(this.pitch), hl = Math.hypot(dx, dz) || 1;
      const sh = T.camShoulderM * (w.indoor ? 0.7 : 1), rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
      const shOk = Math.min(sh, Math.max(0, w.ray(this.pivot.x, this.pivot.z, rx, rz, sh + 0.25, 1.5) - 0.25));
      const o = V(this.pivot.x + rx * shOk, this.pivot.y, this.pivot.z + rz * shOk);
      const free = Math.max(0.25, (w.ray(o.x, o.z, dx / hl, dz / hl, want * hl + 0.3, 1.5) - 0.3) / hl);
      let lim = Math.min(want, free);
      if (w.indoor && this.pitch > 0.05) lim = Math.min(lim, Math.max(0.3, (w.ceil - 0.15 - o.y) / Math.sin(this.pitch)));
      this.dist = this.snap ? lim : damp(this.dist, lim, lim < this.dist ? T.camCollideInPerSec : T.camCollideOutPerSec, dt);
      pos = V(o.x + dx * this.dist, o.y + Math.sin(this.pitch) * this.dist, o.z + dz * this.dist);
      if (!w.indoor) pos.y = Math.max(pos.y, w.height(pos.x, pos.z) + 0.3);
      at = o.clone().add(V(-dx * 2, -Math.sin(this.pitch) * 2, -dz * 2));
      fov += clamp((b.speed - 2.5) / 2, 0, 1) * T.fovRunAddDeg * this.opts.motion + (portrait ? T.portraitFovAddDeg : 0);
      const me = this.figs.me; if (me && !g.me.hidden) me.f.root.visible = this.dist > 0.7;
      this.v.clearView = !w.indoor;
    }
    // nobody stands in the lens or across the face being filmed
    if (C || this.shot) {
      const sub = !C && this.shot?.who, fx = at.x - pos.x, fz = at.z - pos.z, L = Math.hypot(fx, fz) || 1;
      for (const id in this.figs) {
        const F = this.figs[id]; if (F.a.hidden || F.f.animal) continue;
        let hide = pos.distanceTo(F.head) < 0.45;
        if (!hide && sub && F.a !== sub && F.a !== this.shot.keep) { const px = F.head.x - pos.x, pz = F.head.z - pos.z, t = (px * fx + pz * fz) / L, off = Math.abs(px * fz - pz * fx) / L; hide = t > -0.3 && t < L - 0.25 && off < 0.3 + t * 0.25; }
        F.f.root.visible = !hide;
      }
    }
    if (this.snap || !k) { this.pos.copy(pos); this.at.copy(at); this.fov = this.snap || C ? fov : damp(this.fov, fov, 8, dt); }
    else { const e = 1 - Math.exp(-k * dt); this.pos.lerp(pos, e); this.at.lerp(at, e); this.fov = damp(this.fov, fov, k, dt); }
    this.cutNow = this.snap; this.snap = false;
    g.camYaw = C ? Math.atan2(this.at.x - this.pos.x, this.at.z - this.pos.z) : this.yaw;
    cam.position.copy(this.pos); cam.up.set(0, 1, 0); cam.lookAt(this.at); if (roll) cam.rotateZ(roll * Math.max(0.3, this.opts.motion));
    this.trauma = Math.max(0, this.trauma - T.shakeDecayPerSec * dt);
    const s = this.trauma * this.trauma * this.opts.shake, t = this.v.time * 30;
    if (s > 0.001) { cam.position.x += Math.sin(t * 1.1) * s * T.shakeMaxM; cam.position.y += Math.sin(t * 1.7 + 1) * s * T.shakeMaxM; cam.rotateZ(Math.sin(t * 0.9 + 2) * s * T.shakeMaxRad); }
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    const f = this.shot?.who?.b || (C ? this.at : b);
    this.v.focus.set(f.x, C ? (w.indoor ? 0 : Math.min(f.y, w.height(f.x, f.z) + 2)) : f.y, f.z);
  }

  project(x, y, z, out = {}) { const p = (this._p ||= V()).set(x, y, z).project(this.v.cam); out.x = p.x * 0.5 + 0.5; out.y = -p.y * 0.5 + 0.5; out.behind = p.z > 1; return out; }
}

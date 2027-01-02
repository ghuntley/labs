// Puts the director's scene on screen: bodies, props, effects and the camera.
import * as THREE from '../gfx/three.js';
import { propMesh, carMesh, loadProps, isCar } from '../gfx/view.js';
import { pack, forget, cached } from '../gfx/assets.js';
import { gather, reach } from '../gfx/sight.js';
import * as Cast from '../cast/index.js';
import * as kit from './kit.js';
import bowlView from '../bowl/view.js';
import crowdView from '../cast/crowd/index.js';
import { manner, textTrack, perform, mouthAt, nextBeat, blankPerf, ENERGY } from '../core/speech.js';
import * as Lens from '../core/lens.js';
import { Operator } from '../core/operator.js';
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
const OWN_GRADE = new Set(['mem', 'sat', 'exp', 'hurt', 'dof', 'bars']);

export const preload = sc => Promise.all([pack(`sets/${sc.set}.bin`), Cast.loadRig(), ...needs(sc).models.map(Cast.load)]);

export class Stage {
  constructor(view) {
    this.v = view; this.kit = kit; this.THREE = THREE; this.opts = { shake: 1, flash: 1, motion: 1 };
    this.figs = {}; this.props = {}; this.fx = {}; this.peers = new Map(); this.assets = {}; this.mods = [];
    this.yaw = 0; this.pitch = 0.16; this.zoom = 1; this.dist = 3; this.trauma = 0; this.flashV = 0; this.fadeIn = 0;
    this.pos = V(); this.at = V(); this.pivot = V(); this.fov = T.fovDeg; this.shot = null; this.n = 0; this.cine = null; this.idleLook = 9; this.g = null; this.voices = null; this.tail = null;
    this.scene = this.surroundings(); this.operator = new Operator(); this.lit = { on: false, mode: 'play', subject: null, head: V(), facing: 0, others: [], size: 0, dist: 0, fov: 45, cut: false, light: null, legacy: null, n: 0 };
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
    this.g = g; this.lookName = g.look; this.insideFor = g.inside; this.seen = null; this.cells = new Map(); this.heard = null; this.propN = 0;
    for (const key in this.v.grade) if (this.passed?.has(key)) delete this.v.grade[key];
    this.passed = new Set();
    this.fadeIn = 1; this.snap = true; this.yaw = g.camYaw; this.pitch = g.w.indoor ? 0.12 : 0.16; this.trauma = this.flashV = 0; this.camN = -1; this.side = 1;
    Object.assign(this.v.grade, { fade: 1, flash: 0, hurt: 0, dof: 0, bars: 0, mem: 0, exp: 1, sat: 1 });
    this.mods = [bowlView(this, g), (this.crowd = crowdView(this, g))];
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
    this.mods = []; this.mod = null; this.dressing = null; this.crowd = null; this.tail = null; this.g = null; this.v.shot = null; this.v.clear();
    this.figs = {}; this.props = {}; this.fx = {}; this.peers = new Map(); this.shot = null; this.cutFor = null; this.partner = this.partnerFor = this.last = this.cur = this.askFor = null; this.keepSpot = false; this.glide = 0; this.axis = null; this.operator.reset(); this.camNow = null; this.fill = null; this.cine = null;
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
      case 'line': this.tail = this.heard?.overlap && this.heard !== x ? this.heard : null; this.heard = x; if (!x.bg && !x.free) this.cutFor = x; break;
      case 'hush': this.tail = null; break;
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
        F = this.figs[id] = { f, a, model: a.model, anim: null, held: null, over: undefined, head: V(), t: Math.random() * 5, once: 0, mouth: {} };
        f.perf = blankPerf(); f.scene = Object.assign(Object.create(this.scene), { id, who: a, partner: null, jumped: true, gesture: null });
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

  // What figures may ask about the world around them, for contact and footing. All in world space.
  surroundings() {
    const S = this, p = V(), q = V();
    return {
      stage: S,
      get g() { return S.g; },
      ground: (x, z, y = 1e9) => S.g.w.height(x, z, y),
      // Distance along a ray to the set's geometry, or `max`.
      probe(x, y, z, dx, dy, dz, max = 2) {
        p.set(x, y, z); const tris = S.solid(p, max);
        if (!tris.length) return max;
        return reach(tris, p, q.set(x + dx * max, y + dy * max, z + dz * max));
      },
      fig: id => S.fig(id),
      obj: id => S.obj(id),
      // Figures within r metres of a figure, nearest first.
      near(f, r = 2) {
        const o = f.root.position, out = [];
        for (const id in S.figs) { const F = S.figs[id]; if (F.f !== f && !F.a.hidden) { const d = F.f.root.position.distanceTo(o); if (d < r) out.push([d, F.f]); } }
        return out.sort((a, b) => a[0] - b[0]).map(e => e[1]);
      },
    };
  }

  // The performance of one spoken line.
  trackOf(s) {
    if (s._tr) return s._tr;
    const m = manner(s.line), real = this.voices?.track?.(s.line);
    const tr = s._tr = perform(real || textTrack(s.line.text, s.dur, m)), l = s.line;
    s._line = { key: l.key, text: l.text, mood: l.mood, note: l.note, role: l.role, how: l.how || null, energy: tr.energy, lead: tr.lead || m.lead, leadEnd: tr.leadEnd, ask: m.ask, trail: m.trail, cut: m.cut, dur: s.dur, beats: tr.beats, phrases: tr.phrases, real: tr.real };
    return tr;
  }
  clockOf(s) { const c = this.voices?.clock?.(s); return c ?? s.t; }
  // Whom a speaker is addressing.
  listener(a) {
    const g = this.g;
    if (a.lookAt && (typeof a.lookAt === 'string' || a.lookAt.b)) { const o = g.who(typeof a.lookAt === 'string' ? a.lookAt.replace('$', '') : a.lookAt); if (o) return o; }
    return a.isMe ? this.partner || this.nearest() : g.me.hidden ? (this.last && this.last !== a ? this.last : null) : (this.last && this.last !== a && !this.last.isMe && g.cast[this.last.id] ? this.last : g.me);
  }
  perform(F, sp, talking, mood, k, dt) {
    const g = this.g, a = F.a, P = F.f.perf, cue = g.cueS?.kind === 'cue' && g.cueS.who === a ? g.cueS : null;
    let state = 'idle', key = null;
    P.mood = mood || null; P.k = k;
    if (talking) {
      const tr = this.trackOf(sp), t = this.clockOf(sp);
      state = 'speak'; key = sp; P.line = sp._line; P.t = t; P.energy = tr.energy; P.heard = null;
      F.f.lips = !tr.real && this.level && sp === this.speech() ? this.level : mouthAt(tr, t, F.mouth);
      P.beat = F.f.lips.stress || 0; P.nextBeat = nextBeat(tr, t) - t;
    } else {
      F.f.lips = null; P.beat = 0; P.nextBeat = Infinity; P.line = null; P.t = 0;
      if (cue) {
        state = 'ready'; key = cue;
        if (!cue._s) { cue._s = { line: cue.line, dur: g.length(cue.line), t: 0 }; this.trackOf(cue._s); }
        P.line = cue._s._line; P.t = Math.min(0, cue.t - cue.at); P.energy = P.line.energy; P.heard = null;
      } else if (sp && sp.who !== a && !a.extra && (g.talking || (sp.who && dist2(a.b, sp.who.b) < 6)) && (!sp.who || dist2(a.b, sp.who.b) < 12)) {
        const tr = this.trackOf(sp), t = this.clockOf(sp), H = F.heard ||= {};
        state = 'listen'; key = sp;
        if (H.of !== sp) { H.of = sp; H.toMe = !!sp.who && this.listener(sp.who) === a; }
        H.who = sp.who ? this.figs[sp.who.id]?.f || null : null; H.mood = sp.line.mood; H.energy = tr.energy; H.t = t; H.dur = sp.dur; H.key = sp.line.key; H.ask = sp._line.ask;
        H.beat = mouthAt(tr, t, F.mouth).stress;
        P.heard = H; P.energy = ENERGY[mood] ?? 0.3;
      } else { P.heard = null; P.energy = ENERGY[mood] ?? 0.3; }
    }
    if (state !== P.state || key !== F.perfKey) { P.state = state; F.perfKey = key; P.since = 0; P.n++; } else P.since += dt;
  }

  animate(F, dt) {
    const g = this.g, a = F.a, f = F.f, b = a.b;
    f.root.visible = !a.hidden; if (a.hidden) return;
    const jumped = a.jumped || this.snap; a.jumped = false;
    this.place(F); F.t += dt;
    if (f.animal) { f.speed = b.speed; f.anim = a.once?.anim || a.anim; f.params = a.v; f.update(dt); F.head.set(b.x, b.y + 0.3, b.z); return; }
    let sp = this.speech();
    if (this.tail && this.tail.who === a && sp?.who !== a && this.tail.t < this.tail.dur) sp = this.tail;
    const talking = !!sp && sp.who === a && sp.t < sp.dur && !sp.over;
    if (a.held !== F.held) { F.held = a.held; Cast.grip(f, a.held); F.over = undefined; }
    // a seated gesture plays over the upper body only
    const seatedAct = a.once && a.seated ? Cast.seated(a.once.anim) : null;
    const over = seatedAct || a.over || (a.once && !a.seated ? null : f.gripOver) || null;
    if (over !== F.over) { F.over = over; f.setOverlay(over ? Cast.resolve(over) : null); }

    const mood = talking ? sp.line.mood : (F.linger > 0 && F.said) || a.mood;
    if (talking) { F.said = sp.line.mood; F.linger = T.faceLingerSec; } else F.linger = (F.linger || 0) - dt;
    const k = talking || !F.said || F.linger <= 0 ? 1 : 0.5;
    if (mood !== F.mood || k !== F.k) { F.mood = mood; F.k = k; const M = faceOf(mood); for (const q in M) M[q] *= k; f.setMood(M); f.jaw = MOODS[mood]?.[4] ?? 1; if (jumped || F.anim === null) f.settleFace(); }
    f.talking = talking; this.perform(F, sp, talking, mood, k, dt);
    const C = f.scene; C.jumped = jumped; C.partner = a.with ? this.fig(a.with) : null; C.gesture = a.once; C.extra = a.extra;

    const moving = b.speed > 0.15 && !a.ride;
    let want = a.anim, restart = false;
    if (moving || (a.isMe && g.free)) want = 'move';
    else if (a.once && !a.seated) { want = a.once.anim; if (a.once.n !== F.once) { F.once = a.once.n; restart = true; } }
    else {
      const own = Cast.acting?.(f, want, f.perf);
      if (own) want = own;
      else if (talking) {
        if (CALM.test(want)) { want = (MOODS[sp.line.mood] || MOODS.calm)[2]; if (want === 'shrug') want = 'talk2'; }
        else if (want === 'sit') want = Cast.sitTalk?.(sp.line.mood) || 'sitTalk';
      } else if (g.talking && want === 'idle' && sp?.who && sp.who !== a && dist2(b, sp.who.b) < 6) want = 'listen';
    }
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
    if (this.tail) { this.tail.t += dt; if (this.tail.t >= this.tail.dur) this.tail = null; }
    this.sync(dt);
    if (this.cutFor) { const s = this.cutFor; this.cutFor = null; this.cut(s); }
    if (g.ask && this.askFor !== g.ask) { this.askFor = g.ask; this.cut({ who: g.ask.who || this.partner || this.nearest(), ask: true }); }
    if (g.shot && this.shotFor !== g.shot.n) { this.shotFor = g.shot.n; this.direct(g.shot); }
    if (!g.shot && !g.talking && !g.ask && this.shot) { this.shot = null; this.yaw = g.me.b.ry; this.snap = true; }
    for (const m of this.mods) m.update?.(dt, this, g);
    this.company(peers, dt); this.camera(dt); this.describe(); this.lights(); this.seat();
    const G = this.v.grade, q = g.grade;
    this.fadeIn = Math.max(0, this.fadeIn - dt * 2);
    G.fade = Math.max(g.fadeV, this.fadeIn);
    this.flashV = Math.max(0, this.flashV - dt * 3); G.flash = this.flashV * this.opts.flash * 0.6;
    G.hurt = damp(G.hurt, q.hurt, 4, dt); G.mem = q.mem; G.sat = q.sat; G.exp = q.exp;
    // further grade settings belong to the renderer
    for (const key in q) if (!OWN_GRADE.has(key)) { G[key] = q[key]; this.passed.add(key); }
    this.v.comfort = this.opts;
    const cine = (!!g.talking && !g.talking.o.free) || !!g.cam?.bars;
    G.bars = damp(G.bars, q.bars || (cine && this.v.cam.aspect > 1.3 && !this.noBars ? 0.06 : 0), 4, dt);
    const play = !this.shot && !g.cam && !this.cine && this.v.q.mat > 1 && !this.v.indoor;
    const want = q.dof || this.dofNow || this.shot?.dof || (play ? T.playDof : 0);
    if (want) {
      const near = play && !q.dof ? 0 : 1; if (G.nearDof !== near) { G.dof = 0; G.nearDof = near; }
      G.dead = near ? 0.08 : T.playDofDead;
      G.focus = near ? (this.focusNow || this.pos.distanceTo(this.at)) : this.pos.distanceTo(tmp.set(g.me.x, g.me.y + 1.2, g.me.z)) + T.playDofAheadM;
    }
    G.dof = this.cutNow ? want : damp(G.dof, want, 5, dt);
    for (const m of this.mods) m.after?.(dt, this, g);
  }

  // Tells the renderer what is being filmed, so that it can light it. See `v.shot` in the contract.
  describe() {
    const g = this.g, D = this.lit, C = this.camNow, s = !C && this.shot;
    const talk = !!g.talking && !g.talking.o.free;
    D.mode = C ? (g.game && !talk && !this.cine ? 'game' : 'cine') : s ? 'cine' : 'play';
    D.on = D.mode === 'cine'; D.cut = !!this.cutNow; if (D.cut) D.n++;
    let sub = s ? s.who || null : this.subNow || null;
    if (sub && (typeof sub === 'string')) sub = g.who(sub);
    if (sub && (!sub.b || sub.hidden || !this.figs[sub.id])) sub = null;
    D.others.length = 0;
    const fwd = tmp.subVectors(this.at, this.pos), L = fwd.length() || 1; fwd.divideScalar(L);
    const half = Math.tan(this.fov * Math.PI / 360);
    let best = 1e9, guess = null;
    for (const id in this.figs) {
      const F = this.figs[id]; if (F.a.hidden || F.f.animal || !F.f.root.visible) continue;
      const x = F.head.x - this.pos.x, y = F.head.y - this.pos.y, z = F.head.z - this.pos.z, d = x * fwd.x + y * fwd.y + z * fwd.z;
      if (d < 0.2 || d > 25) continue;
      const off = Math.sqrt(Math.max(0, x * x + y * y + z * z - d * d)) / (d * half);
      if (off > 1.6) continue;
      D.others.push(F.f);
      const score = off + (F.a.extra ? 1 : 0) + (this.speech()?.who === F.a ? -0.3 : 0);
      if (score < best) { best = score; guess = F.a; }
    }
    D.guessed = !sub; sub ||= D.mode === 'play' ? (g.me.hidden ? null : g.me) : guess;
    const F = sub && this.figs[sub.id];
    D.subject = F ? F.f : null; D.who = sub || null;
    if (F) { D.head.copy(F.head); D.facing = sub.ry; D.others = D.others.filter(f => f !== F.f); } else { D.head.copy(this.at); D.facing = 0; }
    D.dist = this.pos.distanceTo(D.head); D.fov = this.fov; D.size = 2 * D.dist * half;
    const own = this.lightNow !== undefined ? this.lightNow : C?.light;
    D.light = own !== undefined ? own : g.lighting;
    D.legacy = g.vars.key || null;
    this.v.shot = D;
    if (D.cut) this.v.cut?.();
  }

  lights() {
    const g = this.g, L = this.v.look, dark = !this.v.shotLights && L?.night && !this.v.indoor && (this.shot || g.game) && !this.cine;
    if (dark) {
      this.fill ||= this.v.addLight([0, 0, 0], '#ffd8b0', 0, 7, 'fill');
      const h = this.shot?.who ? this.headOf(this.shot.who) : this.at, to = V(this.pos.x - h.x, 0, this.pos.z - h.z), n = Math.min(2.2, to.length()); to.normalize();
      this.fill.off = false; this.fill.p = [h.x + to.x * n - to.z * 0.9, h.y + 0.9, h.z + to.z * n + to.x * 0.9]; this.fill.i = T.nightFill;
    } else if (this.fill) this.fill.off = true;
    const s = this.v.spot, c = g.game?.car;
    if (c && L?.lamps) { const fx = Math.sin(c.ry), fz = Math.cos(c.ry); s.position.set(c.x + fx * 2, c.y + 1, c.z + fz * 2); s.target.position.set(c.x + fx * 25, c.y - 1, c.z + fz * 25); s.intensity = 220; s.distance = 90; s.angle = 0.55; }
    else if (!this.keepSpot && !this.v.ownsSpot) s.intensity = 0;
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
  // The set's triangles around a point, kept per 4 m cell for probes made every frame.
  solid(p, r) {
    const i = Math.floor(p.x / 4), j = Math.floor(p.y / 4), k = Math.floor(p.z / 4), key = `${i},${j},${k}`;
    let c = this.cells.get(key);
    if (!c || c.r < r) { this.v.world.updateMatrixWorld(true); c = { r: Math.max(2, r), tris: null }; c.tris = gather([this.v.world], V(i * 4 + 2, j * 4 + 2, k * 4 + 2), 2 + c.r); this.cells.set(key, c); }
    return c.tris;
  }
  // How far one can see horizontally from `a` toward `b` ([x, y, z] each).
  reach(a, b) {
    const A = V(...a), B = V(...b), d = Math.hypot(b[0] - a[0], b[2] - a[2]); if (d < 0.01) return d;
    const w = this.g.w; let r = w.indoor || !this.g.sc.open ? w.ray(a[0], a[2], (b[0] - a[0]) / d, (b[2] - a[2]) / d, d, 1.3) : d;
    const tris = this.sight(A, d + 0.5), L = A.distanceTo(B);
    if (tris.length) { const far = reach(tris, A, B); if (far > 0.2 && far < L) r = Math.min(r, far * d / L); }
    return r;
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
  // Evaluates a composed shot once and keeps it in the form scene modules may adjust.
  compose(cam, o) {
    const r = cam(0, this.g, this);
    return { pos: V(...r.pos), at: V(...r.at), fov: r.fov, dof: r.dof, focus: r.focus, composed: true, ...o };
  }
  // Which side of the line between two people the camera keeps to for this exchange.
  sideFor(who, other) {
    if (!other) return this.side;
    const [A, B] = who.isMe || (!other.isMe && who.id < other.id) ? [who, other] : [other, who], key = A.id + '|' + B.id;
    if (this.axis !== key) { this.axis = key; this.side = Lens.openSide(this.g, A, B); }
    return who === A ? this.side : -this.side;
  }
  single(who, { close = false, low = false, size, other = this.other(who) } = {}) {
    const sgn = this.sideFor(who, other), lowish = LOW.test(who.anim);
    const Z = size || (close ? 'cu' : 'mcu'), m = Lens.sizeOf(Z).size;
    const o = { from: other || undefined, a: sgn * (other ? 0.42 : 0.35), maxD: this.g.w.indoor ? 3.2 : 4.5, turn: false };
    if (low) o.h = -0.6; else if (lowish && !/^(lie|fall)/.test(who.anim)) o.h = 0.3;
    const sh = this.compose(Lens.single(who, Z, o), { kind: 'close', who, close, size: m });
    // car interiors read closeness from the lens; keep that signal
    if (this.g.x.drive) sh.fov = close ? 30 : 36;
    sh.off = sh.at.clone().sub(this.headOf(who));
    return sh;
  }
  two(a, b, wide = false) {
    if (!b) return { ...this.single(a, { size: wide ? 'ws' : 'ms', other: null }), kind: 'wide', who: undefined, off: null };
    const [A, B] = this.sideFor(a, b) === this.side ? [a, b] : [b, a];
    return this.compose(Lens.group([A, B], wide ? 'ws' : 'ms', { side: this.side, strict: true, maxD: this.g.w.indoor ? 5 : 9, solo: false }), { kind: 'wide' });
  }
  direct(s) {
    const g = this.g, [a, b] = s.args.map(i => g.who(i)), who = a || g.me;
    if (s.shot === 'wide') { const p = a || (g.me.hidden ? this.nearest() || g.me : g.me); return this.set({ ...this.two(p, b || this.other(p), true), fixed: true }); }
    if (s.shot === 'two') return this.set({ ...this.two(who, b || this.other(who)), fixed: true });
    if (s.shot === 'over' && b) return this.set({ ...this.over(a, b), fixed: true });
    const size = { tight: 'bcu', mid: 'ms', full: 'ws' }[s.shot];
    const sh = this.single(who, { close: s.shot !== 'low' && s.shot !== 'mid' && s.shot !== 'full', low: s.shot === 'low', size });
    if (s.shot === 'punch') { sh.fov *= T.punchInFov; sh.punch = true; }
    this.set({ ...sh, fixed: true, once: s.shot === 'react' || s.shot === 'punch' });
  }
  over(a, b) {
    const sh = this.compose(Lens.over(a, b, 'mcu', { side: -this.sideFor(b, a), turn: false }), { kind: 'close', who: b, keep: a, close: false, size: 0.68 });
    if (this.g.x.drive) sh.fov = 36;
    sh.off = sh.at.clone().sub(this.headOf(b)); return sh;
  }
  // Remembers who is talking to whom, whoever holds the camera.
  attend(s) {
    const g = this.g, who = s.who && !s.who.hidden && this.figs[s.who.id] ? s.who : null;
    if (!who) return;
    if (!who.isMe) this.partner = who;
    else if (g.talking) {
      const here = o => o && !o.isMe && !o.hidden && g.cast[o.id] === o && this.figs[o.id] && dist2(o.b, who.b) < 12;
      if (!here(this.partner) || this.partnerFor !== g.talking) {
        const r = g.talking.reply, o = r && !/phone|tv|radio|tape/.test(r.fx || '') ? g.who(r.who) || g.who(r.role) : null;
        this.partner = here(o) ? o : here(this.partner) ? this.partner : this.nearest();
      }
    }
    if (g.talking) this.partnerFor = g.talking;
    if (!s.ask && !s.pre) { if (this.cur && this.cur !== who) this.last = this.cur; this.cur = who; }
  }
  cut(s) {
    const g = this.g; this.attend(s); if ((g.cam && !g.cam.cut) || g.holdShot) return;
    const who = s.who && !s.who.hidden && this.figs[s.who.id] ? s.who : null;
    if (this.shot?.fixed && !this.shot.used) { this.shot.used = true; if (!s.pre) g.shot = null; else this.shot.used = false; return; }
    for (const a of [g.me, who]) if (a && a.faceTo !== undefined && !a.walker) this.turn(a, a.faceTo);
    if (who) {
      const o = this.other(who);
      if (o && !who.seated && !who.fixed && !who.walker && CALM.test(who.anim) && dist2(o.b, who.b) > 0.5) { const to = Math.atan2(o.x - who.x, o.z - who.z); if (Math.abs(wrap(to - who.ry)) > 0.9) this.turn(who, to); }
      const intense = /angry|furious|outraged|shout|menace|whisper|incredulous|deadpan|grief|scheming/.test(s.line?.mood || '');
      if (this.shot?.who === who && this.shot.kind === 'close' && !this.shot.fixed && (!intense || this.shot.close)) return;
      if (!this.shot && !s.ask && o && !g.sc.noWide) return this.set({ ...this.two(who, o, true), opener: true });
      if (!s.ask && !intense && o && this.n % 4 === 3 && this.v.cam.aspect > 1) { const d = dist2(o.b, who.b); if (d > 0.9 && d < 3.5) return this.set(this.over(o, who)); }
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
    this.subNow = C.subject || C.on || C.orbit || null; this.lightNow = C.light; this.focusNow = 0;
    if (typeof C === 'function') { const r = C(dt, g, this); this.subNow = r.subject || C.subject || null; if (r.light !== undefined) this.lightNow = r.light; this.focusNow = r.focus || 0; if (r.cut) this.snap = true; return { pos: this.point(r.pos), at: this.point(r.at), fov: r.fov || 45, roll: r.roll || 0, dof: r.dof || 0, k: r.k || 0 }; }
    if (C.focus) this.focusNow = C.focus;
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
    const C = this.camNow = this.cine || (g.cam && !(g.cam.cut && this.shot) ? g.cam : null);
    if (!C) { this.subNow = null; this.lightNow = undefined; this.focusNow = this.shot?.focus || 0; }
    if (C) {
      this.camT += dt; ({ pos, at, fov, roll = 0, dof: this.dofNow = 0, k = 0 } = this.scripted(C, dt));
      if (this.glide > 0) { this.glide -= dt; k = 3; }
      const fov0 = fov;
      if (portrait && !C.keepFov) fov = Math.min(90, fov * 1.3);
      if (!this.cine && !this.exact) {
        const bars = g.grade.bars || (cam.aspect > 1.3 && !this.noBars ? 0.06 : 0);
        const r = this.operator.apply(g, this, C, { pos: [pos.x, pos.y, pos.z], at: [at.x, at.y, at.z], fov, fov0, roll, dof: this.dofNow, subject: this.subNow }, dt, { aspect: cam.aspect, bars });
        if (r) { at.set(r.at[0], r.at[1], r.at[2]); fov = r.fov; this.dofNow = r.dof; this.focusNow ||= r.focus; if (r.subject) this.subNow = r.subject; if (this.operator.cut) this.snap = true; }
      }
    } else if (this.shot) {
      const s = this.shot; s.t += dt;
      const own = s.composed && s.drift !== 0; // a scene module that reframes a shot zeroes its drift
      if (!own) this.focusNow = 0;
      if (s.who && this.figs[s.who.id] && !/^(lie|fall)/.test(s.who.anim)) {
        const to = this.headOf(s.who).add(own && s.off ? s.off : V(0, -0.12, 0));
        s.at.lerp(to, 1 - Math.exp(-(own && to.distanceTo(s.at) < (s.size || 0.6) * 0.12 ? 0.6 : 3) * dt));
      }
      const off = s.pos.clone().sub(s.at), m = this.opts.motion;
      off.applyAxisAngle(UP, s.drift * (own ? 0.3 : 1) * Math.min(s.t, 10) * m).multiplyScalar(1 - Math.min(own ? 0.05 : 0.08, s.t * (own ? 0.005 : 0.008)) * m);
      pos = s.at.clone().add(off); at = s.at; fov = s.fov * (portrait && !own ? 1.35 : 1);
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
      const sub = C ? (C.lens ? C.subject : null) : this.shot?.who, keep = C ? C.keepIn : this.shot.keep, fx = at.x - pos.x, fz = at.z - pos.z, L = Math.hypot(fx, fz) || 1;
      for (const id in this.figs) {
        const F = this.figs[id]; if (F.a.hidden || F.f.animal) continue;
        let hide = pos.distanceTo(F.head) < 0.45;
        if (!hide && sub && F.a !== sub && F.a !== keep) { const px = F.head.x - pos.x, pz = F.head.z - pos.z, t = (px * fx + pz * fz) / L, off = Math.abs(px * fz - pz * fx) / L; hide = t > -0.3 && t < L - 0.25 && off < 0.3 + t * 0.25; }
        F.f.root.visible = !hide;
      }
    }
    if (this.snap || !k) { this.pos.copy(pos); this.at.copy(at); this.fov = this.snap || C ? fov : damp(this.fov, fov, 8, dt); }
    else { const e = 1 - Math.exp(-k * dt); this.pos.lerp(pos, e); this.at.lerp(at, e); this.fov = damp(this.fov, fov, k, dt); }
    this.cutNow = this.snap; this.snap = false;
    // a jump inside one scripted camera is a cut too
    const was = this._was ||= { p: V(), d: V() }, dir = (this._dir ||= V()).subVectors(this.at, this.pos).normalize();
    if (!this.cutNow && (was.p.distanceTo(this.pos) > Math.max(1, 25 * dt) || was.d.dot(dir) < 0.8)) this.cutNow = true;
    was.p.copy(this.pos); was.d.copy(dir);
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

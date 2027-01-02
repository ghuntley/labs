// A live character: mirrors an Actor into a skinned mesh every frame.
import * as THREE from '../../vendor/three.module.min.js';
import { EMOTION_FACE } from '../../core/vocab.js';
import { rng } from '../../core/math.js';
import { TUNE } from './tuning.js';
import { C, N, SIDE, UPPER, UPPERQ, ARM, newPose, resetPose, blend, blendMask, unwind } from './pose.js';
import { Skel, Spring3, V3 } from './skel.js';
import { Face } from './face.js';
import { Springs } from './springs.js';
import { GAITS, gaitParams, locomote } from './gait.js';
import { LIB, LOCO, meta } from './clips.js';
import { instantiate, buildLods } from './mesh.js';
import { addFur } from './fur.js';
import { castMaterial, castUniforms } from './material.js';
import { talkGesture, GESTURE_OK } from './talk.js';
import { holdPose, keepHeld, adjustHeld } from './grips.js';
import { settle, seatLift, bearLoad } from './mounts.js';
import { makeRig } from './rigs.js';
import { BodyFx } from './bodyfx.js';
import { BodyProxy } from './proxy.js';
import { Hero } from '../hero/index.js';
import { TUNE as HERO } from '../hero/tuning.js';
import { HOOKS } from '../../app/hooks.js';
const clipOf = (fig, name) => { const own = fig.rig.clip?.(name) || LIB[name]; return (HOOKS.clip && HOOKS.clip(fig, name, own)) || own; };

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const tv = V3(), tv2 = V3(), tq = new THREE.Quaternion(), tm = new THREE.Matrix4();

// Poses that keep their legs whatever the speed.
const FIXED = /^(sit|lie|ride|broom|carried|sleep|down|swoon|kneel|meditate|hang|swim|tread|fly|hover|climb|bound|chained|driven|slide|fall)/;

export class Figure {
  constructor(sys, id, costume, o = {}) {
    this.sys = sys; this.id = id; this.costume = costume; this.o = o;
    this.root = new THREE.Group(); this.root.name = `fig:${id}`;
    this.inner = new THREE.Group(); this.root.add(this.inner);
    this.seed = o.seed ?? 1; this.rnd = rng(this.seed * 7919 + 13);
    this.height = o.height || 1.8; this.bones = {}; this.sockets = {};
    this.lod = o.lod ?? -1; this.curLod = 0;
    this.t = this.rnd() * 20; this.age = 0;
    this.P = newPose(); this.base = newPose(); this.prevBase = newPose(); this.loco = newPose(); this.actP = newPose(); this.outP = newPose(); this.mixP = newPose(); this.last = newPose();
    this.st = { phase: this.rnd(), gp: {}, speed: 0, moveW: 0, airW: 0, dx: 0, dz: 1, baseT: this.rnd() * 4, fade: 1, baseName: null, actSeq: -1, actW: 0, outW: 0, yaw: null, turnV: 0, acc: 0, lean: 0, bank: 0, lookYaw: 0, lookPitch: 0, air: 0, vy: 0, land: 0, idleT: 0, fidget: null, fidgetT: 4 + this.rnd() * 6, turn: 0, footYaw: 0 };
    this.flinch = new Spring3(); this.sq = { x: 0, v: 0 }; this.ikS = { L: { p: V3(), w: 0 }, R: { p: V3(), w: 0 } };
    this.ctx = { R: null, t: 0, u: 0, dur: 1, hits: [], base: null, cache: null, fig: this, a: null, seed: this.seed, face: null, faceW: 1 };
    this.fxS = {};
  }

  // Attach a prepared model.
  mount(model) {
    if (this.disposed) return;
    if (this.mesh) this.unmount();
    this.model = model; const info = this.info = model.info; this._body = null;
    this.U = castUniforms(model.table, info);
    let bones;
    if (model.hero) { // baked model: the skeleton is live at once, meshes may follow
      this.hero = new Hero(this, model, () => this.sys.fallback?.(this));
      bones = this.hero.objs; this.mesh = this.hero.body.root; this.skel = { bones }; this.inner.add(this.mesh);
      this.S = new Skel(model, null);
    } else {
      this.mat = castMaterial(this.sys.R, this.U, { double: info.double });
      const made = instantiate(model, this.mat); bones = made.bones;
      this.mesh = made.mesh; this.skel = made.skel; this.mesh.name = 'body'; this.inner.add(this.mesh);
      if (this.sys.R?.q && !this.sys.R.q.shadows) this.mesh.castShadow = false;
      this.S = new Skel(model, bones);
    }
    this.bones = {}; bones.forEach((b, i) => (this.bones[model.bones[i].name] = b));
    for (const [alias, n] of Object.entries(info.alias || {})) if (!this.bones[alias] && this.bones[n]) this.bones[alias] = this.bones[n];
    this.height = info.height; this.extent = info.extent || info.height; this.faceSize = info.faceSize || (info.headR || info.height * 0.08) * 1.25;
    this.rig = makeRig(this.S, info, this); this.ctx.R = this.rig;
    this.face = this.hero ? this.hero.face(this.S, info, this.rnd) : new Face(this.S, info, this.rnd);
    this.springs = new Springs(this.S, model.springs);
    this.rig.bindSprings?.(this.springs); this.hero?.bind(this.rig);
    for (const n of Object.keys(model.sockets)) this.placeSocket(n);
    for (const [n, s] of Object.entries(this.sockets)) if (!model.sockets[n]) this.placeSocket(n);
    this.fx = new BodyFx(this);
    const hero = this.hero; this.fur = hero ? (model.def.fur && HERO.furShells[this.sys.heroes.lib.level] ? { mesh: { get visible() { return this.on; }, set visible(v) { this.on = v; if (!v) hero.fur(false); } }, U: { uFur: { value: new THREE.Vector4() } }, len: 1 } : null) : addFur(this);
    this.curLod = -1; this.st.baseName = null; this.st.actSeq = -1; this.fresh = true;
    HOOKS.mount?.(this);
    if (this.lastA) this.update(0, this.lastA, this.lastCtx || {});
  }
  unmount() {
    HOOKS.unmount?.(this);
    for (const s of Object.values(this.sockets)) this.inner.add(s);
    this.fx?.dispose(); this.sys.furOn?.delete(this);
    if (this.hero) { this.hero.dispose(); this.hero = null; this.fur = null; this.mesh = null; return; }
    if (this.fur) { this.fur.mesh.material.dispose(); this.fur = null; }
    this.inner.remove(this.mesh); this.skel.dispose(); this.mat.dispose(); this.mesh = null;
  }
  placeSocket(n) {
    let s = this.sockets[n]; if (!s) { s = this.sockets[n] = new THREE.Group(); s.name = 'socket:' + n; }
    const d = this.model?.sockets[n] || this.model?.sockets.handR || this.model?.sockets.mouth;
    if (!d) { this.inner.add(s); return s; }
    const b = this.skel.bones[d.bone], r = this.model.bones[d.bone].p;
    b.add(s); s.position.set(d.p[0] - r[0], d.p[1] - r[1], d.p[2] - r[2]);
    if (d.q) s.quaternion.fromArray(d.q); else s.quaternion.identity();
    s.userData.rest = s.quaternion.clone(); s.userData.restP = s.position.clone();
    const k = this.info.heldK; s.scale.setScalar(k && /^hand/.test(n) ? k : 1);
    return s;
  }
  socket(n) { return this.sockets[n] || this.placeSocket(n); }
  attach(n, obj) {
    const s = this.socket(n); s.add(obj);
    obj.traverse?.(m => { if (m.isMesh) m.castShadow = true; });
    return obj;
  }
  // Measured shape of the dressed body, for contact solving (see proxy.js).
  get body() { if (!this.model) return null; return this._body ||= new BodyProxy(this); }
  setLod(n) { this.lod = n ?? -1; }
  teleport() { HOOKS.teleport?.(this); this.fresh = true; this.springs?.reset(); this.st.yaw = null; }
  clipMeta(n) { return meta(n); }
  facePoint() {
    if (!this.S) return [0, this.height * 0.9, 0];
    const h = this.S.i('head'); if (h < 0) return [0, this.height * 0.6, 0];
    const p = this.S.point(h, tv.set(...(this.info.faceC || [0, 1, 0])), tv2); this.inner.localToWorld(p); this.root.worldToLocal(p); return [p.x, p.y, p.z];
  }
  stats() { if (this.hero) return this.hero.stats(); const g = this.mesh?.geometry, f = this.fur?.mesh.visible ? this.fur.mesh.geometry : null; return { tris: g ? g.index.count / 3 : 0, fur: f ? f.index.count / 3 * f.instanceCount : 0, lod: this.curLod, bones: this.S?.n || 0, verts: g ? g.attributes.position.count : 0 }; }
  dispose() {
    if (this.disposed) return; this.disposed = true;
    if (this.mesh) this.unmount();
    this.root.removeFromParent(); this.sys.release?.(this);
  }

  // ------------------------------------------------------------------ per frame
  evalClip(name, P, t, a, layer) {
    const c = this.ctx, clip = clipOf(this, name), m = meta(name);
    c.t = t; c.dur = m.dur; c.u = m.loop ? (t / m.dur) % 1 : clamp(t / m.dur); c.hits = m.hits; c.a = a; c.name = name; c.layer = layer; c.speed = this.st.speed; c.dt = this.dt;
    c.seat = a.data?.seat; c.style = this.rig.style; c.data = a.data || {};
    if (!clip) { (LIB.idle)(P, t, c); return c; }
    (clip.fn || clip)(P, t, c);
    return c;
  }

  update(dt, a, ctx = {}) {
    this.lastA = a; this.lastCtx = ctx;
    if (a.height && this.info) { const want = a.height / ((a.scale || 1) * (this.nominal || this.info.height)); this.k = Math.abs(want - 1) > 0.01 ? want : 1; }
    this.root.scale.setScalar((a.scale || 1) * (this.k || 1));
    if (!this.mesh) return;
    dt = Math.min(Math.max(dt || 0, 0), 0.1);
    const st = this.st, info = this.info, rig = this.rig, W = this.root.scale.x;
    // ---- level of detail
    // zoomed-in cameras make distant figures look close
    const fovK = ctx.camera?.fov ? clamp(ctx.camera.fov / 45, 0.25, 1.5) : 1;
    const dist = ctx.dist ?? 5, rel = dist * fovK / Math.max(0.6, (info.extent || info.height) * W);
    const q = this.sys.R?.q?.detail ?? 3, busy = this.o.hero ? 1 : clamp(Math.sqrt(TUNE.busyFrom / Math.max(1, ctx.V?.figs?.size || 0)), TUNE.busyMin, 1);
    const bias = (q <= 0 ? 0.35 : q === 1 ? 0.6 : q === 2 ? 0.8 : 1) * busy * (this.hero ? HERO.lodK : 1);
    let lod = this.lod >= 0 ? this.lod : rel > TUNE.lod2 * bias ? 2 : rel > TUNE.lod1 * bias ? 1 : 0;
    if (this.lod < 0 && this.o.hero) lod = Math.min(lod, 1);
    if (this.lod < 0 && this.curLod >= 0 && lod < this.curLod && rel > (this.curLod === 2 ? TUNE.lod2 : TUNE.lod1) * bias * 0.9) lod = this.curLod; // hysteresis
    if (this.hero) lod = this.hero.lod(lod, ctx.V?.figs?.size || 0, rel);
    this.sys.work?.();
    if (lod !== this.curLod || (lod > 0 && !this.lodReady)) this.applyLod(lod);
    if (this.fur) {
      const far = TUNE.furDist * (this.hero ? Math.max(bias / HERO.lodK, 0.6) : bias) / busy; let on = this.curLod <= (this.hero ? this.sys.heroes.lib.minLod : 0) && (this.lod >= 0 || rel < far);
      if (this.lod < 0 && this.sys.furOn) { // only the nearest few wear fur
        const F = this.sys.furOn;
        if (on && !F.has(this) && F.size >= TUNE.furMax) { let worst = null; for (const o of F) if (!worst || o.furRel > worst.furRel) worst = o; if (worst && (worst.disposed || !worst.root.visible || rel < worst.furRel * 0.8)) { F.delete(worst); if (worst.fur) worst.fur.mesh.visible = false; } else on = false; }
        if (on) F.add(this); else F.delete(this);
      }
      this.furRel = rel; this.fur.mesh.visible = on; this.fur.U.uFur.value.x = this.fur.len * (this.lod >= 0 ? 1 : clamp((far - rel) / (far * 0.3)));
      if (this.hero) this.hero.fur(on, this.fur.U.uFur.value.x, rel, ctx.V?.figs?.size || 0);
    }
    // far figures animate at a reduced rate
    this.skip = (this.skip || 0) + dt;
    if (lod >= 2 && !this.fresh && dt > 0 && this.lod < 0) { this.tick = ((this.tick || 0) + 1) % 3; if (this.tick) return; }
    dt = Math.min(this.skip, 0.1); this.skip = 0;
    this.dt = dt; this.t += dt; this.age += dt;
    const fresh = this.fresh; this.fresh = false;
    const still = !!a.data?.still;

    // ---- motion estimate
    const pos = this.root.position, yaw = a.yaw ?? this.root.rotation.y;
    let speed = a.speed || 0; const mounted = !!a.mount, gaited = !!LOCO[a.base];
    if (mounted && !gaited && !/gallop|ride/.test(a.base || '')) speed = 0;
    // scenes that slide an actor along in a gait pose without reporting speed still get steps
    if (gaited && speed < 0.05 && dt > 0 && !fresh && st.yaw !== null) { const d = Math.hypot(pos.x - st.px, pos.z - st.pz); if (d < 2) speed = Math.min(20, d / dt); }
    if (st.yaw === null || fresh) { st.yaw = yaw; st.px = pos.x; st.py = pos.y; st.pz = pos.z; st.speed = speed; st.turnV = 0; st.acc = 0; }
    if (dt > 0) {
      const dyaw = wrap(yaw - st.yaw) / dt; st.turnV = damp(st.turnV, clamp(dyaw, -12, 12), 10, dt);
      const vy = (pos.y - st.py) / dt; st.vy = damp(st.vy, a.vel?.[1] || vy, 20, dt);
      const prev = st.speed; st.speed = damp(st.speed, speed, speed > st.speed ? 18 : 14, dt);
      st.acc = damp(st.acc, clamp((st.speed - prev) / dt, -40, 40), 8, dt);
      // local direction of travel
      let mx = pos.x - st.px, mz = pos.z - st.pz; const ml = Math.hypot(mx, mz);
      if (ml < 1e-5 || ml > 2) { mx = a.moveDir?.[0] || 0; mz = a.moveDir?.[2] || 0; if (!mx && !mz) { mx = Math.sin(yaw); mz = Math.cos(yaw); } }
      const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
      if (speed > 0.05) { const cy = Math.cos(yaw), sy = Math.sin(yaw); let lx = mx * cy - mz * sy, lz = mx * sy + mz * cy; st.dx = damp(st.dx, lx, 12, dt); st.dz = damp(st.dz, lz, 12, dt); const n = Math.hypot(st.dx, st.dz) || 1; st.dx /= n; st.dz /= n; }
      st.px = pos.x; st.py = pos.y; st.pz = pos.z; st.yaw = yaw;
      if (Math.abs(dyaw) > 0) st.footYaw -= dyaw * dt;
    }
    rig.scaleW = W;

    // ---- choose base
    let base = a.base || 'idle';
    const airborne = TUNE.on.autoAir && a.grounded === false && (a.mode || 'ground') === 'ground';
    if (airborne) st.air += dt; else { if (st.air > 0.25) { st.land = clamp(st.air * 1.2, 0.3, 1); } st.air = 0; }
    st.land = damp(st.land, 0, TUNE.landRecoverK * 0.6, dt);
    if (a.mode === 'fly' && (base === 'idle' || base === 'walk' || base === 'run') && rig.flies) base = speed > 2 ? 'fly' : 'hover';
    let gaitName = LOCO[base] ? base : null;
    if (a.sneak && (!gaitName || gaitName === 'walk' || gaitName === 'run')) { if (speed > 0.1 || st.speed > 0.2) gaitName = 'sneak'; else if (base === 'idle') base = 'sneak_idle'; }
    const fixed = FIXED.test(base) || LIB[base]?.fixed || rig.clip?.(base)?.fixed;
    const moving = !fixed && (st.speed > 0.12 * Math.max(0.5, W) || (gaitName && LOCO[gaitName] !== 'auto' && speed > 0.05));
    // in-place locomotion when a gait is the base pose and nothing moves the actor (treadmill)
    const tread = !fixed && !moving && ((gaitName && LOCO[gaitName] === 'tread') || !!a.data?.tread);
    let gspeed = st.speed;
    if (tread) gspeed = (GAITS[gaitName]?.run || gaitName === 'run' ? 5 : gaitName === 'sneak' || gaitName === 'push' || gaitName === 'crawl' ? 1.2 : 1.8) * rig.L * W;
    const standName = gaitName ? (LOCO[gaitName] === 'tread' ? base : ({ sneak: 'sneak_idle', fight_walk: 'fight_idle', carry_walk: 'carry', push: 'push', crawl: 'crawl' })[gaitName] || 'idle') : base;

    // cross-fade between bases
    const bkey = standName;
    if (bkey !== st.baseName) {
      if (st.baseName !== null && !fresh) { this.prevBase.set(this.base); st.fade = 0; st.fadeDur = LIB[bkey]?.fade || TUNE.baseFadeSec; } else st.fade = 1;
      st.baseName = bkey; st.baseT = fresh || !LIB[bkey]?.restart ? (LIB[bkey]?.sync ? 0 : (this.seed % 7) * 0.37) : 0; if (LIB[bkey]?.restart) st.baseT = 0;
    }
    st.baseT += dt * (LIB[bkey]?.rate ? LIB[bkey].rate(this, a) : 1);
    const c = this.ctx; c.face = null; c.faceW = 1; c.cache = null; c.base = null; c.warp = 1; c.over = null;
    if (mounted || this.carryKind) settle(this, a, ctx);
    c.lift = /^ride|^broom/.test(base) ? seatLift(this, a, ctx) : 0;
    const B = resetPose(this.mixP);
    rig.neutral?.(B, c);
    this.evalClip(standName, B, st.baseT, a, 'base');
    let oFace = c.face, oW = c.faceW;
    // locomotion layer
    const wantMove = (moving || tread) && !airborne ? 1 : 0;
    st.moveW = fresh ? wantMove : damp(st.moveW, wantMove, wantMove ? TUNE.locoFadeK : TUNE.locoFadeK * 0.7, dt);
    if (wantMove) st.gait = gaitName || (LIB[base]?.gait) || 'walk';
    if (st.moveW > 0.005) {
      const gname = st.gait || 'walk', G = GAITS[gname] || GAITS.walk;
      const sp = Math.max(gspeed, wantMove ? 0 : (st.lastG || 0) * 0.8); if (wantMove) st.lastG = gspeed; else st.lastG = sp;
      const Lp = this.loco; Lp.set(B);
      const gs = this.gs ||= { gp: {} }; gs.G = G; gs.gname = gname; gs.speed = sp; gs.dx = tread ? 0 : st.dx; gs.dz = tread ? 1 : st.dz; gs.t = this.t; gs.dt = dt;
      if (HOOKS.loco && HOOKS.loco(this, Lp, gs, st, c)) { /* performed */ }
      else if (rig.locomote) rig.locomote(Lp, gs, st, c);
      else if (gname === 'crawl') { resetPose(Lp); st.phase += dt * sp / (rig.L * W * 0.9); c.phase = st.phase; this.evalClip('crawl', Lp, st.phase * 1.2, a, 'loco'); c.phase = undefined; }
      else {
        gaitParams(rig, sp, G, gs.gp);
        st.phase = (st.phase + dt * gs.gp.cad) % 1; gs.phase = st.phase;
        const keep = LIB[standName]?.upperKeep;
        locomote(Lp, rig, gs);
        if (keep || (!gaitName && LIB[base]?.arms)) blendMask(Lp, B, 1, keep === true || !keep ? UPPER_ARMS : keep);
        LIB[gname]?.post?.(Lp, this.t, c, gs);
      }
      rig.locoPost?.(Lp, gs, c);
      blend(B, B, Lp, st.moveW);
      if (c.face) { oFace = c.face; oW = c.faceW; }
    }
    // turning on the spot shuffles the feet
    if (rig.kind === 'biped' && !fixed && st.moveW < 0.3 && !airborne) this.shuffle(B, dt);
    else st.footYaw = 0;
    // air
    st.airW = fresh ? (airborne ? 1 : 0) : damp(st.airW, airborne && st.air > 0.06 ? 1 : 0, TUNE.airFadeK, dt);
    if (st.airW > 0.01) { const Ap = resetPose(this.loco); c.vy = st.vy; this.evalClip(st.vy > 1 ? '_rise' : 'fall', Ap, st.air, a, 'air'); blend(B, B, Ap, st.airW); }
    if (st.fade < 1) { st.fade = Math.min(1, st.fade + dt / (st.fadeDur || 0.2)); const f = st.fade * st.fade * (3 - 2 * st.fade); blend(this.base, this.prevBase, B, f); } else this.base.set(B);
    const P = this.P; P.set(this.base);

    // ---- idle life and fidgets
    const act = a.act;
    const calm = !act && !moving && !a.speaking && (standName === 'idle' || standName === 'idle_happy' || standName === 'listen');
    if (calm && TUNE.on.fidget && !still && this.curLod < 2) {
      st.idleT += dt;
      if (!st.fidget && (st.fidgetT -= dt) < 0 && standName === 'idle') { const list = rig.fidgets || info.fidgets || ['_look', '_shift', 'scratch', '_stretch', '_look']; const n = list[Math.floor(this.rnd() * list.length)]; st.fidget = { clip: n, t: 0, dur: meta(n).dur, cache: [] }; }
    } else { st.idleT = 0; if (st.fidget) st.fidget.stop = true; }
    if (st.fidget) {
      const f = st.fidget; f.t += dt; f.w = clamp((f.w ?? 0) + (f.stop ? -dt * 6 : dt * 4)); 
      if (f.t >= f.dur || (f.stop && f.w <= 0)) { st.fidget = null; st.fidgetT = TUNE.fidgetGapSec[0] + this.rnd() * (TUNE.fidgetGapSec[1] - TUNE.fidgetGapSec[0]); }
      else { this.runAct(f.clip, f.t, f.dur, f, a, P, f.w * Math.min(1, (f.dur - f.t) / 0.3), false); if (c.face) { oFace = c.face; oW = c.faceW * f.w; } }
    }

    // ---- talking gestures
    const sp = a.speaking;
    const canTalk = TUNE.on.talkGestures && sp && !act && GESTURE_OK(standName) ;
    st.talkW = damp(st.talkW || 0, canTalk ? 1 : 0, canTalk ? 6 : 5, fresh ? 1 : dt);
    if (sp) st.line = sp;
    if (st.talkW > 0.01 && st.line) { c.a = a; c.R = rig; if (!(HOOKS.talk && HOOKS.talk(this, P, st.line, st.talkW * (moving ? 0.5 : 1), c, moving))) talkGesture(P, st.line, st.talkW * (moving ? 0.5 : 1), c, this, moving); }

    // ---- carried characters and held items shape the arms
    bearLoad(this, P, a, ctx, dt, standName);
    holdPose(this, P, a, dt, standName, !!(LIB[standName]?.hands || LIB[standName]?.busy));

    // ---- one-shot
    if (act) {
      if (act.seq !== st.actSeq || act.clip !== st.actClip) {
        if (st.actW > 0.01 || st.outW > 0.01) { this.outP.set(this.last); st.outW = 1; st.outMask = st.actMask; st.outDur = 0.08; }
        st.actSeq = act.seq; st.actClip = act.clip; st.act = { cache: [], clip: act.clip }; st.actW = 0;
        const m = meta(act.clip), hitty = m.hits?.length > 0;
        st.actIn = fresh ? 0 : hitty ? Math.min(act.fade ?? 0.12, TUNE.attackFadeSec) : Math.min(act.fade ?? TUNE.actFadeSec, 0.3);
        if (fresh || (act.hold && act.t >= act.dur)) st.actW = 1;
        if (LIB[act.clip]?.instant) st.actW = Math.max(st.actW, 0.5);
      }
      st.actW = st.actIn > 0 ? Math.min(1, st.actW + dt / st.actIn) : 1;
      let w = st.actW; const rem = (act.dur - act.t) / (act.speed || 1);
      if (!act.hold && !act.loop) w *= clamp(rem / Math.min(TUNE.actOutSec, act.dur * 0.35));
      const upper = act.upper || (moving && !LIB[act.clip]?.full && meta(act.clip).hits?.length && !/kick|sweep|slam|spin|flip/.test(act.clip)) || (moving && act.upper !== false && LIB[act.clip]?.softUpper) || (fixed && /^(sit|ride|carried|swim|tread|hover|fly)/.test(standName) && !LIB[act.clip]?.full && !/^(sit_down|stand_up|get_up|ko|knockdown|launched|thrown|faint|lie_down)/.test(act.clip));
      st.actMask = upper ? (rig.kind === 'biped' ? UPPER : UPPERQ) : null;
      c.face = null; c.faceW = 1;
      if (st.outW > 0) { blendM(P, this.outP, st.outW, st.outMask); st.outW = Math.max(0, st.outW - dt / st.outDur); }
      this.runAct(act.clip, act.t, act.dur, st.act, a, P, w * w * (3 - 2 * w), upper, act);
      if (c.face) { oFace = c.face; oW = c.faceW * w; }
      st.actLive = w;
    } else {
      if (st.actSeq !== -1 && st.actClip) { if (st.actLive > 0.05) { this.outP.set(this.last); st.outW = 1; st.outMask = st.actMask; st.outDur = TUNE.actOutSec * 1.3; } st.actClip = null; st.actSeq = -1; st.actW = 0; st.actLive = 0; }
      if (st.outW > 0) { const w = st.outW; blendM(P, this.outP, w * w * (3 - 2 * w), st.outMask); st.outW = Math.max(0, st.outW - dt / st.outDur); }
    }
    keepHeld(this, P, a);
    this.last.set(P);

    // ---- additive layers: lean, landing, flinch, breathing
    if (TUNE.on.lean && !fixed) {
      const kL = 1 / Math.max(0.5, rig.L * W);
      st.lean = damp(st.lean, clamp(st.acc * TUNE.leanPerAcc * Math.sqrt(kL), -TUNE.leanMaxRad, TUNE.leanMaxRad) * (rig.kind === 'biped' ? 1 : 0.4), TUNE.leanK, dt);
      st.bank = damp(st.bank, clamp(-st.turnV * st.speed * TUNE.turnLeanK * 0.25, -TUNE.turnLeanMaxRad, TUNE.turnLeanMaxRad), TUNE.leanK, dt);
      P[C.sx] += st.lean; P[C.grz] += st.bank * 0.5; P[C.sz] += st.bank * 0.5; P[C.nx] -= st.lean * 0.5;
      if (st.land > 0.01) { P[C.hy] -= st.land * 0.22; P[C.sx] += st.land * 0.25; P[C.nx] -= st.land * 0.15; }
    }
    if (TUNE.on.breath) { const b = Math.sin(this.t * TUNE.breathHz * 6.283 * (info.breath || 1)); const amp = (standName === 'sleep_stand' || a.face === 'sleep' ? 2 : 1); P[C.cx] -= b * 0.012 * amp; P[C.shrugL] += b * 0.012 * amp; P[C.shrugR] += b * 0.012 * amp; P[C.nx] += b * 0.008; this.breath = b; }
    const fl = a.flinch;
    if (fl && fl.seq !== st.flSeq) { st.flSeq = fl.seq; if (!fresh || fl.seq) { const d = fl.dir || [0, 0, -1], k = (fl.k ?? 1) * 9; const cy = Math.cos(yaw), sy = Math.sin(yaw); const lx = d[0] * cy - d[2] * sy, lz = d[0] * sy + d[2] * cy; this.flinch.v.x += lz * k; this.flinch.v.z -= lx * k; this.flinch.v.y += (this.rnd() - 0.5) * k * 0.5; st.flT = 0.35; } }
    if (dt > 0) this.flinch.step(ZERO, TUNE.flinchK, TUNE.flinchD, dt);
    const fx_ = this.flinch.x; P[C.sx] += fx_.x * TUNE.flinchRad * 1.6; P[C.sz] += fx_.z * TUNE.flinchRad * 1.6; P[C.nx] += fx_.x * 0.5; P[C.ny] += fx_.y; P[C.hz] += fx_.x * 0.08;
    if (st.flT > 0) { st.flT -= dt; if (!oFace) { oFace = 'pain'; oW = 0.8; } }
    const F = a.fx || {};
    if (F.dizzy) { oFace = oFace || 'dizzy'; P[C.nz] += Math.sin(this.t * 4) * 0.15 * F.dizzy; P[C.sz] += Math.sin(this.t * 4 + 1) * 0.06 * F.dizzy; P[C.sx] += Math.cos(this.t * 4) * 0.05 * F.dizzy; }

    // ---- gaze
    this.gaze(P, a, ctx, dt, fresh, oFace);

    // ---- hand IK targets (world -> model)
    this.root.updateMatrixWorld(true);
    tm.copy(this.inner.matrixWorld).invert();
    for (const s of ['L', 'R']) {
      const tgt = a.ik?.['hand' + s], I = this.ikS[s];
      if (tgt) { I.p.set(tgt[0], tgt[1], tgt[2]).applyMatrix4(tm); if (fresh) I.w = 1; }
      I.w = damp(I.w, tgt ? 1 : 0, TUNE.ikK, dt); if (!tgt && I.w < 0.01) I.w = 0;
    }
    HOOKS.pose?.(this, P, a, ctx, dt, fresh);
    // ---- ground under the feet
    let drop = 0;
    if (rig.ground) drop = this.footGround(P, a, ctx, dt, fresh, W);

    // ---- solve
    const S = this.S; S.reset();
    rig.lookYaw = st.lookYaw; rig.lookPitch = st.lookPitch;
    const so = this.solveO ||= { ik: this.ikS, drop: 0, fig: this }; so.drop = drop; so.dt = dt; so.a = a; so.fresh = fresh;
    rig.solve(P, so);
    HOOKS.solve?.(this, P, a, ctx, dt, fresh);

    // ---- face
    const emo = sp?.emo; let face = a.face || 'neutral', fw = a.faceW ?? 1;
    if (sp && face === 'neutral' && emo && EMOTION_FACE[emo]) { face = EMOTION_FACE[emo]; fw = 0.4 + 0.5 * (sp.int ?? 0.6); }
    if (F.chained && face === 'neutral') { face = 'determined'; }
    const fs = this.fs ||= {};
    fs.face = face; fs.w = fw; fs.over = oFace; fs.overW = oFace ? oW * (a.face && a.face !== 'neutral' && !clipOf(this, act?.clip)?.forceFace ? 0.6 : 1) : 0;
    fs.talk = a.talk || 0; fs.speaking = !!sp || (a.talk || 0) > 0.02; fs.viseme = sp?.viseme; fs.text = sp?.text; fs.tt = sp?.t || 0; fs.dur = sp?.dur || 1;
    fs.amp = emo === 'whisper' ? 0.5 : emo === 'shouting' || emo === 'furious' ? 1.3 : 0.8 + 0.4 * (sp?.int ?? 0.5); fs.emph = sp ? (sp.int ?? 0.5) : 0;
    fs.jaw = P[C.jaw]; fs.shut = P[C.shut]; fs.tongue = P[C.tongue]; fs.gazeX = st.gazeX || 0; fs.gazeY = st.gazeY || 0; fs.focused = !!st.focused; fs.big = damp(this.fxS.bigeyes || 0, Math.max(F.bigeyes || 0, this.bigEyes || 0), 10, fresh ? 1 : dt); this.bigEyes = 0; this.fxS.bigeyes = fs.big;
    fs.still = still; fs.snap = fresh; fs.noNose = !!info.noseGrows;
    fs.line = sp || null; fs.lips = sp?.lips || null; HOOKS.face?.(this, fs, a, ctx, dt, fresh);
    if (this.curLod < 2 || fresh) this.face.update(dt, fs);
    rig.post?.(P, this, dt, a);

    // ---- squash and stretch, body fx
    const sqT = (a.squash || 0) + P[C.sq];
    if (fresh) { this.sq.x = sqT; this.sq.v = 0; } else if (dt > 0) { const n = Math.ceil(dt / 0.017), h = dt / n; for (let i = 0; i < n; i++) { this.sq.v += ((sqT - this.sq.x) * TUNE.squashK - this.sq.v * TUNE.squashD) * h; this.sq.x += this.sq.v * h; } if (Math.abs(sqT) > Math.abs(this.sq.x) && Math.sign(sqT) !== 0 && Math.abs(sqT - this.sq.x) > 0.3) this.sq.x = sqT * 0.8; }
    const sq = clamp(this.sq.x, -2.5, 2) * TUNE.squashAmt * (0.4 + 0.6 * (this.sys.R?.settings?.motion ?? 1));
    const sy = Math.max(0.25, 1 + sq), sxz = 1 / Math.sqrt(sy);
    this.inner.scale.set(sxz, sy, sxz);
    this.fx.update(dt, a, F, fresh, ctx);

    // ---- secondary motion
    if (this.springs.list.length) {
      if (this.curLod < 2 || fresh) {
        S.fkAll();
        this.inner.updateMatrixWorld(true); this.inner.getWorldQuaternion(tq);
        let wind = ctx.wind; const rw = this.sys.R?.wind;
        if (rw && rw.w !== undefined) wind = rw.z > 0.05 ? tv.set(rw.x * rw.z * 0.8, 0, rw.y * rw.z * 0.8) : null;
        else if (wind) { if (typeof wind === 'number') wind = tv.set(wind * 0.7, 0, wind * 0.4); else if (Array.isArray(wind)) wind = wind.length === 2 ? tv.set(wind[0], 0, wind[1]) : tv.set(wind[0], wind[1], wind[2]); else if (wind.isVector3) wind = tv.copy(wind); else { const s = (wind.strength ?? 1) * 0.8, d = wind.dir; wind = Array.isArray(d) ? tv.set(d[0] * s, 0, d[d.length - 1] * s) : typeof d === 'number' ? tv.set(Math.sin(d) * s, 0, Math.cos(d) * s) : tv.set(s, 0, s * 0.5); } }
        rig.driveSprings?.(this.springs, P, this);
        this.springs.update(dt, this.inner.matrixWorld, tq, wind || null, this.t, W);
      }
    }
    adjustHeld(this, a);
    HOOKS.post?.(this, P, a, ctx, dt, fresh);
    if (this.hero) this.hero.update(dt, a, ctx, fresh); else S.flush();
  }

  runAct(clip, t, dur, rec, a, P, w, upper, act) {
    const m = meta(clip), c = this.ctx, L = clipOf(this, clip);
    const keyed = (L?.fn || L)?.keyed;
    if (keyed && !rec.base) { rec.base = Float32Array.from(this.base); if (this.st.moveW > 0.3 && !upper) { resetPose(rec.base); this.rig.neutral?.(rec.base, c); const f = c.face; this.evalClip(LIB[this.st.baseName] && !FIXED.test(this.st.baseName) ? this.st.baseName : 'idle', rec.base, 0, a, 'base'); c.face = f; } }
    const A = this.actP; A.set(keyed ? rec.base : P);
    c.base = keyed ? rec.base : null; c.cache = keyed ? rec.cache : null;
    const fn = L?.fn || L;
    c.t = t; c.dur = dur || m.dur; c.u = clamp(t / c.dur); c.hits = act?.hits?.length ? act.hits : m.hits; c.a = a; c.name = clip; c.layer = 'act'; c.warp = m.dur / c.dur; c.seat = a.data?.seat; c.style = this.rig.style; c.data = a.data || {}; c.dt = this.dt; c.speed = this.st.speed;
    if (fn) fn(A, keyed ? t : t * c.warp, c); else LIB._unknown(A, t, c);
    c.cache = null; c.base = null; c.warp = 1;
    if (w <= 0) return;
    if (upper && this.rig.kind !== 'biped') blendMask(P, A, w, UPPERQ);
    else if (upper) { blendMask(P, A, w, UPPER); P[C.hy] += (A[C.hy] - (rec.base ? rec.base[C.hy] : P[C.hy])) * w * 0.5; }
    else { if (w < 1) unwind(A, P); blend(P, P, A, w); }
  }

  shuffle(P, dt) {
    const st = this.st;
    st.footYaw = clamp(st.footYaw, -1.2, 1.2);
    if (!st.stepping && Math.abs(st.footYaw) > TUNE.turnStepRad * 0.6) { st.stepping = 1e-3; st.stepFrom = st.footYaw; }
    if (!st.stepping && Math.abs(st.footYaw) > 0.15 && Math.abs(st.turnV) < 0.2) { st.settle = (st.settle || 0) + dt; if (st.settle > 0.25) { st.stepping = 1e-3; st.stepFrom = st.footYaw; st.settle = 0; } }
    let lift = 0;
    if (st.stepping) { st.stepping += dt / TUNE.turnStepSec; const u = Math.min(1, st.stepping); st.footYaw = st.stepFrom * (1 - u * u * (3 - 2 * u)); lift = Math.sin(u * Math.PI); if (u >= 1) { st.stepping = 0; st.footYaw = 0; } }
    const y = st.footYaw; if (Math.abs(y) < 1e-3 && !lift) return;
    const hw = (this.rig.I.hipX || 0.1) / this.rig.L;
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const ch = SIDE[s], x = (hw + P[ch.fx]) * k, z = P[ch.fz], cs = Math.cos(y), sn = Math.sin(y);
      const nx = x * cs + z * sn, nz = -x * sn + z * cs; P[ch.fx] = nx * k - hw; P[ch.fz] = nz; P[ch.fw] += y * k;
      const lead = (st.stepFrom || 0) * k < 0; P[ch.fy] += lift * (lead ? 0.12 : 0.05);
    }
    P[C.hry] += y * 0.5; P[C.sy] -= y * 0.3;
  }

  gaze(P, a, ctx, dt, fresh, oFace) {
    const st = this.st, rig = this.rig; let ty = 0, tp = 0, on = false;
    let tgt = TUNE.on.look ? a.lookPoint?.() : null;
    // idle curiosity: glance at whoever is near or speaking
    if (!tgt && TUNE.on.notice && ctx.g && !a.data?.still && this.curLod === 0 && !a.act) tgt = this.notice(a, ctx, dt);
    const w = P[C.look];
    if (tgt && w > 0.01) {
      const e = rig.eyeLocal ? rig.eyeLocal(tv) : tv.set(0, (this.info.eyeY || this.height * 0.9) + P[C.hy] * rig.L + P[C.gy] * rig.L, this.info.eyeZ || 0);
      this.root.updateMatrixWorld(); tv2.set(tgt[0], tgt[1], tgt[2]); this.root.worldToLocal(tv2); tv2.sub(e);
      const yaw = Math.atan2(tv2.x, tv2.z), pit = -Math.atan2(tv2.y, Math.hypot(tv2.x, tv2.z));
      if (Math.abs(yaw) < 2.3) { on = true; ty = yaw; tp = pit; }
    }
    st.focused = on;
    const maxY = rig.lookMax || TUNE.lookYawMax, hy = clamp(ty, -maxY, maxY) * TUNE.headShare * w, hp = clamp(tp, -TUNE.lookPitchMax, TUNE.lookPitchMax) * 0.7 * w;
    // the body's own twist already covers part of the turn
    const own = P[C.hry] + P[C.sy] + P[C.cy] + P[C.ny] * 0.5 + P[C.qNeckY];
    const gy = on ? hy - own * w * 0.8 : 0;
    st.lookYaw = fresh ? gy : damp(st.lookYaw, gy, TUNE.lookK, dt); st.lookPitch = fresh ? hp : damp(st.lookPitch, hp, TUNE.lookK, dt);
    if (on) { P[C.ny] *= 1 - 0.6 * w; P[C.qNeckY] *= 1 - 0.7 * w; }
    st.gazeX = on ? (ty - own - st.lookYaw) * w : 0; st.gazeY = on ? -(tp - st.lookPitch - P[C.nx] * 0.5) * w : 0;
  }
  notice(a, ctx, dt) {
    const st = this.st; st.noticeT = (st.noticeT || 0) - dt;
    if (st.noticeT <= 0) {
      st.noticeT = 1.5 + this.rnd() * 3; st.noticeA = null; const g = ctx.g;
      const spk = g.line?.actorRef; if (spk && spk !== a && !spk.removed && dist2(spk.pos, a.pos) < 8) st.noticeA = spk;
      else if (this.rnd() < 0.6 && g.actors) { let best = TUNE.noticeM * (a === g.player ? 0.8 : 1.2); for (const o of g.actors.values()) { if (o === a || !o.visible || o.removed) continue; const d = dist2(o.pos, a.pos) * (o === g.player ? 0.6 : 1) * (0.7 + this.rnd() * 0.6); if (d < best) { best = d; st.noticeA = o; } } }
      if (a === g.player && st.speed > 1) st.noticeA = null;
    }
    const o = st.noticeA; return o && !o.removed && o.visible !== false ? o.eye : null;
  }

  footGround(P, a, ctx, dt, fresh, W) {
    const rig = this.rig, g = rig.ground; let drop = 0;
    const on = TUNE.on.footIK && ctx.ground && this.curLod === 0 && (a.mode || 'ground') === 'ground' && a.grounded !== false && P[C.plant] > 0.5 && !a.mount;
    const keys = rig.groundKeys || GK;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i]; let h = 0;
      if (on) {
        const f = rig.footRest ? rig.footRest(k, P, tv) : tv.set((rig.S.rest[rig.side[k].leg.c]?.x || 0) + P[SIDE[k].fx] * rig.L * (k === 'L' ? 1 : -1), 0, P[SIDE[k].fz] * rig.L);
        this.root.localToWorld(f); const gy = ctx.ground(f.x, f.y + 0.3 * W, f.z); h = (gy - this.root.position.y) / W;
        const lim = rig.L * 0.45; if (!(Math.abs(h) < lim * 1.5)) h = 0; h = clamp(h, -lim, lim);
      }
      g[k] = fresh ? h : damp(g[k] || 0, h, 18, dt); if (g[k] < drop) drop = g[k];
    }
    return -drop * 0.9;
  }

  applyLod(l) {
    if (this.hero) { this.curLod = Math.min(2, l); this.lodReady = true; this.hero.body.setLod(this.curLod); return; }
    this.curLod = l; let lods = this.model.lods;
    if (l > 0 && !lods) { if (this.lod >= 0 || this.sys.R?.capture || !this.sys.queueLod) lods = buildLods(this.model); else this.sys.queueLod(this.model); }
    this.lodReady = l === 0 || !!lods;
    const g = l > 0 && lods?.length ? lods[Math.min(l, lods.length) - 1] : this.model.geo;
    if (g && this.mesh.geometry !== g) this.mesh.geometry = g;
  }
}
const GK = ['L', 'R'], ZERO = V3();
const UPPER_ARMS = new Uint8Array(N); for (let i = 0; i < N; i++) UPPER_ARMS[i] = ARM.L[i] | ARM.R[i];
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
function blendM(P, A, w, mask) { if (mask) blendMask(P, A, w, mask); else { unwind(A, P); blend(P, P, A, w); } }

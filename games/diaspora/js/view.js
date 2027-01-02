// Draws a Game: scenery, cast, effects and the camera.
import * as THREE from './gfx/three.js';
import { Renderer, QUALITY, LEVELS } from './gfx/renderer.js';
import { FX } from './gfx/fx.js';
import { Scenery } from './gfx/scenery.js';
import { beamMaterial, dispose } from './gfx/glow.js';
import { makeLight, makeStrike, setAlpha } from './gfx/spells.js';
import { model, instance } from './gfx/kit.js';
import { loadBody, loadClips, Figure, POSES, trimBodies } from './gfx/actors.js';
import { loadThing, makeThing, addLimbs } from './gfx/bodies.js';
import { makePlay, SLICE } from './gfx/play.js';
import { U } from './gfx/materials.js';
import { LOOKS, TINT } from './cast.js';
import { modelsIn } from './sim.js';
import { T } from './tuning.js';
import { peerColor } from './net.js';
import { clamp, lerp, damp, turn, wrap, dist2, rng } from './util.js';

export { QUALITY, LEVELS };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (o, dy = 0) => V3(o.x, o.y + dy, o.z);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const GOLD = 0xffc860, BLUE = 0x80c0ff, AID = 0x80ffc0;
const isMote = m => LOOKS[m]?.thing === 'mote';

export class View {
  constructor(canvas, level) {
    this.R = new Renderer(canvas, level);
    this.fx = new FX(this.R); this.sc = new Scenery(this.R, this.fx);
    this.opts = { shake: 1, flash: 1, motion: 1, dof: 1 };
    this.yaw = Math.PI; this.pitch = 0.2; this.lookT = 9; this.zoom = 1;
    this.camPos = V3(); this.camAt = V3(); this.focus = V3(); this.fov = T.fovDeg;
    this.trauma = 0; this.hurtV = 0; this.flashV = 0; this.fade = 1; this.time = 0; this.dof = 0; this.dofAt = 5;
    this.figs = new Map(); this.objs = new Map(); this.crowd = []; this.peerFigs = new Map(); this.peers = []; this.wisps = [];
    this.K = {}; this.B = {}; this.gen = 0; this.mouth = null; this.w = 1280; this.h = 720;
  }
  resize(w, h, dpr) { this.R.resize(w, h, dpr); this.w = w; this.h = h; }
  setQuality(l) { this.R.setQuality(l); this.fx.k = this.R.q.fx; }

  // ------------------------------------------------------------------ loading
  async preload(g) {
    const looks = new Set([...modelsIn(g.scene), ...g.L.crowd.map(c => c.model)]);
    if (g.L.flight?.pair) { looks.add('folk'); looks.add('folk2'); }
    if (g.scene.set === 'forum') looks.add('orphan');
    const jobs = [loadClips()];
    for (const l of looks) { const o = LOOKS[l]; if (!o) continue; jobs.push(o.thing ? loadThing(o.thing) : loadBody(o.body).then(d => { this.B[o.body] = d; })); }
    if (g.scene.set === 'station') jobs.push(model('lotus').then(m => { this.K.lotus = m; }));
    await Promise.all(jobs);
  }
  async load(g) {
    const gen = ++this.gen, alive = () => gen === this.gen;
    this.clear();
    for (const n of trimBodies(2, this.R.q.detail ? 14 : 7)) delete this.B[n];
    const pre = this.preload(g); pre.catch(() => {});
    if (!await this.sc.build(g.L, g.L.env, alive)) return false;
    await pre;
    if (!alive()) return false;
    this.setup(g);
    return true;
  }
  clear() {
    this.endPlay();
    for (const f of this.figs.values()) f.dispose();
    for (const e of this.crowd) e.f.dispose();
    this.figs.clear(); this.crowd = []; this.peerFigs.clear(); this.objs.clear();
    if (this.root) { dispose(this.root); this.root = null; }
    this.g = null; this.mirror = null; this.escort = [];
  }
  own(geo, mat, parent = this.root) { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; parent.add(m); return m; }
  figure(look, extra = {}, parent = this.root) {
    const o = LOOKS[look]; if (!o) return null;
    let f;
    if (o.thing) f = makeThing({ ...o, ...extra });
    else { const d = this.B[o.body]; if (!d) return null; f = new Figure(d, { ...o, ...extra }); f.eyeH = f.height * 0.93; if (o.five) addLimbs(f, o.five); }
    f.dis = 0; f.look = look; parent.add(f.root); return f;
  }

  setup(g) {
    this.g = g; const L = g.L, r = rng(L.seed + 7);
    this.root = new THREE.Group(); this.R.scene.add(this.root);
    this.time = 0; this.trauma = this.hurtV = this.flashV = 0; this.snap = true; this.shot = null; this.boltT = 4; this.lightning = 0;
    this.ripple = 0; this.rippleT = 0; this.dip = 0; this.warp = 0; this.rushV = 0; this.dimV = 0; this.blasts = []; this.clock = 0;
    this.shiftX = this.shiftY = 0; this.yaw = g.p.yaw; this.pitch = 0.2; this.lookT = 9; this.fov = T.fovDeg; this.side = r() < 0.5 ? 1 : -1;
    for (const [t, on] of Object.entries(g.st.tags)) this.sc.show(t, on);
    for (const a of g.actors) this.figFor(a);
    const budget = Math.min(1, Math.max(0.3, this.R.q.density));
    L.crowd.forEach((c, i) => {
      if (!c.keep && (i * 0.618) % 1 >= budget) return;
      const f = this.figure(c.model, { shadow: this.R.q.density > 0.7 }); if (!f) return;
      this.crowd.push({ ...c, f, acc: 0 });
    });
    // a soft contact shadow under each figure
    this.blobMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: 'varying vec2 vP; void main(){vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vP; void main(){ float a=1.-smoothstep(.1,1.,length(vP)); gl_FragColor=vec4(0.,0.,0.,a*a*.6); }' });
    this.blobGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const keep = new THREE.Object3D(); keep.geometry = this.blobGeo; keep.material = this.blobMat; keep.userData.own = keep.userData.ownMat = true; this.root.add(keep);
    if (g.st.fx.mirror) this.effect(g, { n: 'mirror' });
    if (g.st.fx.lotus) this.effect(g, { n: 'lotus' });
    this.sync(g);
    this.place(0); this.camera(0);
    for (let i = 0; i < 10; i++) { this.fx.update(0.15); this.sc.update(0.15, this.time); }
  }
  figFor(a) {
    let f = this.figs.get(a.id);
    if (!f && !a.hidden) { f = this.figure(a.model, isMote(a.model) ? { c: 0xc0a0ff } : {}); if (f) this.figs.set(a.id, f); }
    return f;
  }

  // Keep the drawn challenge in step with the simulated one.
  sync(g) {
    const G = g.game;
    if (this.play?.G === G || (!G && !this.play)) return;
    this.endPlay();
    if (!G) return;
    const L = g.L;
    if (G.kind === 'fly') {
      this.sc.setFlying(true);
      if (L.flight?.env) this.sc.setLook(L.flight.env).catch(() => {});
      this.yaw = Math.PI;
      const esc = L.flight?.pair ? ['folk', 'folk2'] : L.flight?.companion ? g.actors.filter(a => a !== g.p && !a.hidden).map(a => a.model) : [];
      if (L.flight?.id === 'swift' && !esc.length) esc.push('car2');
      this.escort = esc.map((m, i) => ({ f: this.figure(m, { shadow: false }), i })).filter(e => e.f);
    }
    if (G.kind === 'pursuit') { this.pitch = 0.55; this.yaw = Math.PI; }
    this.play = makePlay(this, g, G);
    this.root.updateMatrixWorld(true);
    this.snap = true;
  }
  endPlay() {
    if (!this.play) return;
    const was = this.play.G.kind; this.play.dispose(); this.play = null;
    for (const e of this.escort || []) e.f.dispose(); this.escort = [];
    if (was === 'fly' && this.g) { this.sc.setFlying(false); if (this.g.L.flight?.env) this.sc.setLook(this.g.L.env).catch(() => {}); }
    for (const f of this.figs.values()) { f.root.rotation.set(0, 0, 0); f.root.scale.setScalar(1); f.init = false; }
    this.pitch = 0.2; if (this.g) this.yaw = this.g.p.yaw; this.snap = true;
  }

  // ------------------------------------------------------------------ events
  shake(n) { this.trauma = Math.min(1, this.trauma + n); }
  flash(n, c = 0xffffff) { this.flashV = Math.max(this.flashV, n); this.R.post.grade.uFlashCol.value.set(c); }
  strike(near = 1) { this.lightning = near; this.flash(0.25 * near, 0x90a8ff); this.shake(0.25 * near); }
  sparkle(p, color = GOLD, n = 30, r = 0.6) {
    for (let i = 0; i < n * this.fx.k; i++) this.fx.emit(p.x + rnd(r), p.y + Math.random() * 1.9, p.z + rnd(r), { color, i: 4, s0: 0.06, s1: 0, vx: rnd(0.6), vy: 0.3 + Math.random(), vz: rnd(0.6), life: 0.8 + Math.random() * 0.8, drag: 1 });
    this.fx.glowAt(V3(p.x, p.y + 1, p.z), color, 1.6, 0.5, 1.5);
  }

  handle(g, e) {
    if (this.g !== g) return;
    const fx = this.fx, p = g.p, G = g.game, fly = G?.kind === 'fly' || G?.kind === 'pursuit';
    this.sync(g);
    this.play?.event(e);
    switch (e.type) {
      case 'show': { const a = g.byId[e.a.id], f = a && this.figFor(a); if (f) { f.init = false; f.dis = 1; f.leaving = false; } this.sparkle(e.a, TINT[e.a.id] || BLUE, 20); break; }
      case 'hide': { const f = this.figs.get(e.a.id); if (f) f.leaving = true; this.sparkle(e.a, TINT[e.a.id] || BLUE, 20); if (e.a.id === 'orl' && g.scene.set === 'storm') { this.sparkle(e.a, 0xc0e0ff, 60); fx.glowAt(at(e.a, 1), 0xc0e0ff, 2, 2, 3); } break; }
      case 'cut': this.snap = true; this.shot = null; for (const f of this.figs.values()) f.init = false; break;
      case 'tag': this.sc.show(e.t, e.on); if (e.on) { this.flash(0.4, 0xc0d0ff); this.ripple = 0.6; } break;
      case 'sfx': this.sound(g, e.n); break;
      case 'fx': this.effect(g, e); break;
      case 'visited': fx.burst(at(e, 1), { color: e.sp.kind === 'see' ? BLUE : GOLD, n: 16, speed: 2, grav: -1.2, life: 0.8, size: 0.05 }); break;
      case 'tagshow': fx.wave(V3(e.x, g.L.ground(e.x, e.z) + 1, e.z), 0xffffff, 3, 0.6); break;
      case 'talkEnd': this.yaw = p.yaw; { const t = g.target; if (t) { const q = g.spotPos(t); if (dist2(q, p) > 2) this.yaw = Math.atan2(q.x - p.x, q.z - p.z); } } break;
      case 'shift': this.ripple = 0.7; this.rippleT = 0; this.R.post.grade.uDimC.value.set(SLICE[e.slice] ?? SLICE[0]); break;
      case 'shove': this.shake(0.3); this.hurtV = Math.max(this.hurtV, 0.3); break;
      case 'wrong': case 'miss': this.hurtV = Math.max(this.hurtV, 0.35); break;
      case 'crash': this.shake(0.25); break;
      case 'hurt': this.hurtV = 0.9; this.shake(0.5); this.figs.get('yat')?.hit(); break;
      case 'dash': fx.burst(at(p, fly ? 0.5 : 0.9), { color: 0xc0d8ff, n: 12, speed: fly ? 8 : 2.5, size: fly ? 0.2 : 0.05, grav: 0, life: 0.4 }); this.warp = Math.max(this.warp, 0.5); break;
      case 'strike': {
        const y = g.L.ground(e.s.x, e.s.z), q = V3(e.s.x, y + 0.2, e.s.z); this.blasts.push({ id: e.s.id, x: e.s.x, y, z: e.s.z, r: e.s.r, t: 0 });
        let a = V3(e.s.x + rnd(4), y + 30, e.s.z + rnd(4)); for (let i = 1; i <= 6; i++) { const b = i === 6 ? q : V3(e.s.x + rnd(2), y + 30 - i * 5, e.s.z + rnd(2)); fx.beam(a, b, 0xa0b0ff, 0.08, 0.25, 8); a = b; }
        fx.burst(q, { color: 0xa0b0ff, n: 16, speed: 6, grav: 8 }); this.R.flashLight(at({ x: e.s.x, y, z: e.s.z }, 3), 0x90a0ff, 60, 25, 0.3); this.strike(0.5); break;
      }
      case 'won': fx.burst(at(p, 1.4), { color: G?.cfg.color || GOLD, n: 36, speed: fly ? 14 : 4, size: fly ? 0.3 : 0.06, grav: 0.5, life: 1.2 }); break;
      case 'lost': this.shake(0.5); this.hurtV = 1; break;
      case 'courage': fx.wave(at(p, 1), AID, fly ? 10 : 3, 0.7); this.sparkle(p, AID, 24); break;
      case 'aid': case 'heal': fx.burst(at(p, 1.2), { color: AID, n: 8, speed: fly ? 6 : 2, size: fly ? 0.2 : 0.05, grav: -1, life: 0.6 }); break;
    }
  }
  sound(g, n) {
    const p = g.p, H = this.sc.hooks, fx = this.fx;
    switch (n) {
      case 'thunder': this.strike(); break;
      case 'chime': case 'chimes3': fx.wave(at(p, 1.3), GOLD, 3, 0.8, 1); break;
      case 'sizzle': fx.burst(V3(0.3, g.L.ground(0.3, 2.6) + 0.1, 2.6), { color: 0xff8030, n: 40, speed: 3 }); fx.puff(V3(0.3, 0.2, 2.6), { color: 0x403830 }); break;
      case 'erase': this.ripple = 0.5; this.sparkle(p, 0xc0a0ff, 40); break;
      case 'cut': fx.burst(at(p, 1.1), { color: 0x60a0ff, n: 60, speed: 4, life: 0.6 }); this.flash(0.4, 0x60a0ff); this.shake(0.4); this.figs.get('yat')?.hit(); break;
      case 'off': this.dip = 0.5; U.uGlow.value = this.sc.base.glow * 0.3; break;
      case 'burst': this.flash(1.2, 0xd0c0ff); this.shake(0.8); this.lightning = 1; break;
      case 'burstsoft': this.flash(0.4, 0xc0d0ff); this.ripple = 1; if (H.fivesky) { H.fivesky.k = 1; setTimeout(() => { if (H.fivesky) H.fivesky.k = 0.2; }, 9000); } break;
      case 'crash': this.shake(0.9); fx.puff(at(p, 1), { n: 14, size: 2, speed: 4, life: 2, color: 0x504848 }); break;
      case 'zero': if (H.core) H.core.userData.k = 0.15; this.dip = 0.3; break;
      case 'boil': this.shake(0.4); for (let i = 0; i < 6; i++) fx.puff(V3(rnd(6), 0, -22 + rnd(5)), { n: 4, size: 3, speed: 3, life: 3, up: 5, color: 0xe0d0c0 }); break;
      case 'boom': this.shake(0.6); this.flash(0.6, 0xffc0a0); if (H.lance) H.lance.visible = true; break;
    }
  }
  effect(g, e) {
    const p = g.p, fx = this.fx;
    switch (e.n) {
      case 'mirror': {
        this.ripple = 1; this.flash(0.3, 0xc0a0ff); this.snap = true;
        const m = g.L.marks.mirror; if (m && !this.mirror) { this.mirror = this.figure('orphan'); if (this.mirror) { this.mirror.root.position.set(m.x, 0, m.z); this.mirror.root.rotation.y = m.yaw; } }
        break;
      }
      case 'awaken': this.flash(0.8, 0xe0d0ff); this.ripple = 1; for (let i = 0; i < 5; i++) fx.wave(at(p, 1.5), new THREE.Color().setHSL(0.6 + i * 0.06, 1, 0.6).getHex(), 2 + i * 1.5, 0.8 + i * 0.2, 1.5); this.sparkle(p, 0xd0c0ff, 80, 1.5); break;
      case 'remember': this.flash(0.4, 0x80ff90); this.ripple = 0.7; this.sparkle(p, 0x90ff90, 60, 2); break;
      case 'lotus': {
        const f = this.figs.get('ino'); if (!f || !this.K.lotus || f.lotus) break; f.lotus = true;
        for (const h of ['handL', 'handR']) { const o = instance(this.K.lotus, { shadow: false }); o.scale.setScalar(0.8); f.attach(h, o, h === 'handL' ? 0.08 : -0.08, 0, 0); o.rotation.z = h === 'handL' ? Math.PI / 2 : -Math.PI / 2; }
        break;
      }
    }
  }

  // ------------------------------------------------------------------ per frame
  place(dt) {
    const g = this.g, p = g.p, L = g.L, t = this.time, G = g.game, fly = G?.kind === 'fly';
    const line = g.line || g.cue?.line || null, inner = line?.w === 'think', spk = line && !inner ? g.actor(line.w, line) : null;
    U.uPulse.value = Math.pow(Math.max(0, Math.sin(t * 3)), 4);
    const lis = g.talk ? g.listener() : null;
    this.sc.setSlice(fly ? G.slice : g.st.slice);

    for (const a of g.actors) {
      const f = this.figFor(a); if (!f) continue;
      if (a.hidden) {
        if (f.leaving && f.dis < 1 && dt > 0) { f.dis = Math.min(1, f.dis + dt * 1.8); f.fadeOut = f.dis; f.update(dt, { pose: this.poseOf(a) }); }
        else { f.leaving = false; f.root.visible = false; }
        if (f.blob) f.blob.visible = false;
        continue;
      }
      f.leaving = false; f.dis = Math.max(0, f.dis - dt * 1.5); f.fadeOut = f.dis;
      const talking = spk === a, voice = talking && this.mouth !== null ? this.mouth : undefined;
      if (fly) {
        f.root.visible = a === p && !this.hideHero && !(G.mercy > 0 && Math.floor(t * 10) % 2 && this.opts.flash > 0.3);
        if (f.blob) f.blob.visible = false;
        if (a === p) this.flyBody(f, G, p.x, p.y, p.z, G.vx / T.flySteerMps, dt, { talk: talking, voice });
        continue;
      }
      if (G?.kind === 'pursuit') {
        f.root.visible = !(G.mercy > 0 && Math.floor(t * 10) % 2 && this.opts.flash > 0.3);
        const k = clamp(p.speed / 12, 0, 1); f.root.scale.setScalar(1.6);
        f.root.position.set(p.x, 1 - 1.5 * (1 - k * 0.5), p.z); f.root.rotation.set(k * 1.2, p.yaw, 0, 'YXZ');
        f.update(dt, { pose: k > 0.4 ? 'fly' : 'drift', talk: talking, voice }); continue;
      }
      f.root.visible = !(a === p && this.hideHero) && !(f.mote && !g.explore) && !this.play?.b && !L.onlyFlight;
      const s = { speed: a.speed, pose: this.poseOf(a), k: L.float ? clamp(a.speed / 8, 0, 1) : a.pose === 'reach' ? 1 : 0, talk: talking, voice, emo: (spk === a || (inner && a === p)) ? line.m : '' };
      if (a === p && g.st.rush && !L.float) { s.pose = 'reach'; s.k = 0.6; }
      if (a.pose === 'sleep') s.shut = true;
      const look = g.talk ? (spk === a ? lis : spk || (a === p ? null : p)) : null;
      if (look && look !== a && a.pose !== 'lie' && dist2(look, a) < 12) { s.look = wrap(Math.atan2(look.x - a.x, look.z - a.z) - a.yaw); s.pitch = -Math.atan2((look.y + look.h) - (a.y + a.h), Math.max(1, dist2(look, a))) * 0.7; }
      f.aura = a === p && g.courage > 0 ? 0.35 : (LOOKS[a.model].glow || 0);
      let yaw = a.yaw;
      if (g.talk && this.shot?.subj === a && this.shot.other && a.pose === 'idle' && !a.path) { // cheat toward the lens
        const o = this.shot.other, c = this.shot.pos, to = Math.atan2(o.x - a.x, o.z - a.z), tc = Math.atan2(c.x - a.x, c.z - a.z);
        f.cheat = turn(f.cheat ?? a.yaw, to + wrap(tc - to) * 0.45, 8, dt || 1); yaw = f.cheat; s.look = 0;
      } else f.cheat = undefined;
      const bob = L.float ? Math.sin(t * 0.8 + a.x) * 0.08 : 0;
      f.root.position.set(a.x, a.y + bob, a.z); f.root.rotation.set(0, yaw, 0, 'YXZ');
      if (a !== p && !g.talk && !this.cine && this.blocks(a.x, a.z, a.r, a.h)) f.root.visible = false;
      if (f.root.visible) { f.update(dt, s); f.limbs?.(t + a.x, talking ? 1 : 0); }
      if (!L.float && !f.mote) {
        if (!f.blob) { f.blob = new THREE.Mesh(this.blobGeo, this.blobMat); f.blob.scale.setScalar(Math.max(0.45, a.r * 1.6)); this.root.add(f.blob); }
        f.blob.position.set(a.x, (L.hover ? L.height(a.x, a.z) : a.y) + 0.03, a.z); f.blob.visible = f.root.visible;
      }
    }
    if (fly) for (const e of this.escort) {
      const pair = L.flight.pair, side = e.i % 2 ? -1 : 1;
      const q = pair ? G.at(G.d + 16, side * 0.5 + G.x * 0.3, -3 + G.y * 0.3) : G.at(G.d + 5 + e.i * 3, G.x * 0.8 + side * (6 + e.i * 2), G.y * 0.8 + 1 + Math.sin(t + e.i) * 0.8);
      if (pair) { e.f.root.position.set(q.x, q.y, q.z); e.f.root.rotation.y = Math.PI; e.f.root.scale.setScalar(2.5); e.f.update(dt, { speed: 1.4 }); e.f.aura = 0.5; }
      else this.flyBody(e.f, G, q.x, q.y, q.z, G.vx / T.flySteerMps * 0.6, dt, {});
    }
    if (this.mirror) { this.mirror.root.visible = !!g.explore || !!g.talk?.spot; if (this.mirror.root.visible) this.mirror.update(dt, { speed: p.speed * 0.5 }); }
    this.placeCrowd(g, dt);
    this.placeMarks(g, dt);
    this.play?.update(g, dt);
    this.placePeers(g, dt);
    if (this.play?.b) this.focus.copy(this.play.root.position); else this.focus.set(p.x, p.y, p.z);
  }
  poseOf(a) {
    if (a.pointing) return 'point';
    if (POSES[a.pose]) return a.pose;
    return this.g.L.float ? 'drift' : undefined;
  }
  flyBody(f, G, x, y, z, k, dt, s) {
    const ahead = G.at(G.d + 10, G.x, G.y), here = G.at(G.d, G.x, G.y), slope = Math.atan2(ahead.y - here.y, 10);
    if (f.mote) { f.root.position.set(x, y - 1.3 * 2, z); f.root.scale.setScalar(2); f.update(dt, s); }
    else if (f.thing) { f.root.scale.setScalar(1.6); f.root.position.set(x, y - 0.6, z); f.root.rotation.set(-slope, Math.PI - k * 0.2, -k * 0.6, 'YXZ'); f.update(dt, { ...s, speed: 8 }); }
    else { f.root.scale.setScalar(1.5); f.root.rotation.set(1.35 - slope - G.vy / T.flySteerMps * 0.3, Math.PI - k * 0.25, 0, 'YXZ'); f.root.rotateY(-k * 0.6); f.root.position.set(x, y, z + 1.4); f.update(dt, { ...s, pose: 'fly', k }); }
    if (dt > 0) this.fx.emit(x + rnd(0.3), y + rnd(0.3), z + 1, { color: G.cfg.color || GOLD, i: 1.5, s0: G.boosting ? 0.3 : 0.18, s1: 0, life: 0.2, a: 0.4 });
  }
  // Does someone stand between the following camera and the player?
  blocks(x, z, r, h) {
    const c = this.R.cam.position, p = this.g.p;
    if (Math.hypot(x - c.x, z - c.z) < 0.8 + r * 1.6) return true;
    if (this.g.game) return false;
    const vx = p.x - c.x, vz = p.z - c.z, l2 = vx * vx + vz * vz; if (l2 < 1) return false;
    const u = ((x - c.x) * vx + (z - c.z) * vz) / l2; if (u <= 0 || u > 0.85) return false;
    const gap = Math.hypot(c.x + vx * u - x, c.z + vz * u - z);
    return gap < r + 0.15 && lerp(c.y, p.y + 1, u) < p.y + h;
  }
  placeCrowd(g, dt) {
    const L = g.L, cam = this.R.cam.position;
    for (const e of this.crowd) {
      const f = e.f, d = Math.hypot(e.x - cam.x, e.z - cam.z);
      const vis = d < 80 && g.game?.kind !== 'fly' && !this.play?.b && (g.talk || this.cine || !this.blocks(e.x, e.z, 0.3, 1.7));
      f.root.visible = vis; if (!vis) continue;
      e.acc += dt; if (d > 35 && e.acc < 0.08 && f.init) continue;
      f.root.position.set(e.x, e.y ?? L.ground(e.x, e.z), e.z); f.root.rotation.y = e.yaw;
      f.update(e.acc, { speed: 0, talk: e.talk && Math.sin(this.time * 0.4 + e.x) > 0, far: d > 15 }); e.acc = 0;
    }
  }

  placeMarks(g, dt) {
    const live = !this.noMarks && g.explore && !g.talk, open = live ? g.spots : [], L = g.L;
    for (const o of this.objs.values()) o.visible = false;
    for (const sp of open) {
      const q = g.spotPos(sp), npc = !!q.id, y = L.ground(q.x, q.z), off = sp.slice !== undefined && sp.slice !== g.st.slice;
      const c = sp.slice !== undefined ? SLICE[sp.slice] : sp.kind === 'see' ? BLUE : GOLD;
      if (!L.float) this.fx.decal('s' + sp.i, q.x, L.hover ? y - 1 : y, q.z, sp.hop ? T.chaseReachM : L.indoor ? 0.7 : 1.3, sp.frac || 0, c, sp.rush ? 0 : 2);
      const top = y + (npc ? q.h + 0.35 : 1.3);
      if (!off && Math.random() < dt * 10) this.fx.emit(q.x + rnd(0.25), top + rnd(0.3), q.z + rnd(0.25), { color: c, i: 3, s0: 0.04, s1: 0, vy: 0.4, life: 1 });
      if (npc) continue;
      const key = 's' + sp.i + c; let m = this.objs.get(key);
      if (!m) {
        m = new THREE.Group(); this.root.add(m); this.objs.set(key, m);
        m.userData.l = makeLight(c, L.float ? 0.5 : 0.22, sp.i, false); m.add(m.userData.l);
        if (!L.indoor) { const b = this.own(new THREE.CylinderGeometry(0.2, 0.45, 8, 12, 1, true), beamMaterial(c, 0.4), m); b.position.y = 3; m.userData.b = b; }
      }
      m.visible = true; m.position.set(q.x, top, q.z);
      const d = dist2(q, g.p); m.userData.l.userData.spin.rotation.y = this.time * 2; m.userData.l.scale.setScalar((off ? 0.4 : 1) * (1 + (sp.frac || 0)));
      if (m.userData.b) m.userData.b.material.uniforms.uA.value = (off ? 0.15 : 0.45) * clamp((d - 3) / 10, 0, 1);
    }
    for (const s of g.strikes) this.fx.decal('k' + s.id, s.x, L.ground(s.x, s.z), s.z, s.r, s.t / s.warn, 0x8090ff, 0);
    for (const b of this.blasts) {
      b.t += dt; let o = this.objs.get('b' + b.id);
      if (!o) { o = makeStrike(0x8090ff, b.r); o.position.set(b.x, b.y, b.z); this.root.add(o); this.objs.set('b' + b.id, o); }
      o.visible = true; setAlpha(o, Math.max(0, 1.4 * (1 - b.t / 0.5)));
      if (b.t >= 0.5) { dispose(o); this.objs.delete('b' + b.id); }
    }
    this.blasts = this.blasts.filter(b => b.t < 0.5);
  }

  placePeers(g, dt) {
    const live = new Set(), kind = g.game?.kind;
    for (const pr of [...this.peers, ...this.wisps]) {
      if ((g.talk && !pr.always) || this.play?.b) continue;
      live.add(pr.id);
      const c = pr.color || peerColor(pr.id);
      let o = this.peerFigs.get(pr.id);
      if (!o) { o = makeLight(c, pr.small ? 0.12 : 0.2, pr.id, false); this.root.add(o); this.peerFigs.set(pr.id, o); }
      const fly = kind === 'fly', run = kind === 'pursuit';
      const y = (fly ? pr.y : run ? 1 : g.L.ground(pr.x, pr.z) + 1.3) + Math.sin(this.time * 2 + pr.id) * 0.12;
      o.position.set(pr.x, y, pr.z); o.scale.setScalar(fly || run ? 3.5 : 1); o.visible = !fly || Math.abs(pr.z - g.p.z) < 300; o.userData.spin.rotation.y = this.time * 3;
      if (dt > 0 && Math.random() < dt * 15) this.fx.emit(pr.x + rnd(0.15), y + rnd(0.15), pr.z + rnd(0.15), { color: c, i: 3, s0: fly || run ? 0.4 : 0.06, s1: 0, life: 0.7 });
    }
    for (const [id, o] of this.peerFigs) if (!live.has(id)) { dispose(o); this.peerFigs.delete(id); }
  }

  // ------------------------------------------------------------------ camera
  look(dx, dy) { if (!dx && !dy) return; this.yaw = wrap(this.yaw - dx); this.pitch = clamp(this.pitch + dy, -0.3, 1.1); this.lookT = 0; }
  clampCam(from, to) {
    const L = this.g.L;
    if (L.ceil) to.y = Math.min(to.y, L.ceil - 0.3);
    if (L.indoor || L.terrain) {
      const d = from.distanceTo(to), n = Math.ceil(d / 0.2), q = V3(), b = L.bounds;
      for (let i = 1; i <= n; i++) {
        q.lerpVectors(from, to, i / n);
        const hit = L.camBlocked(q.x, q.z) || (L.indoor && (L.circle ? Math.hypot(q.x, q.z) > L.circle + 0.3 : q.x < b.x0 - 0.2 || q.x > b.x1 + 0.2 || q.z < b.z0 - 0.2 || q.z > b.z1 + 0.2));
        if (hit) { to.lerpVectors(from, to, Math.max(0.1, (i - 1.5) / n)); break; }
      }
    }
    if (!L.float) { const gy = L.height(to.x, to.z) + 0.3; if (to.y < gy) to.y = gy; }
    return to;
  }
  eyeOf(a) {
    const f = this.figs.get(a.id), h = f?.eyeH || a.h * 0.92;
    const k = { lie: 0.25, kneel: h * 0.72, ground: h * 0.5, lotus: h * 0.5 }[a.pose] ?? h;
    const e = at(a, k);
    if (a.pose === 'lie') { e.x -= Math.sin(a.yaw) * 0.6; e.z -= Math.cos(a.yaw) * 0.6; e.y += 0.1; }
    return e;
  }
  talkShot(g) {
    const k = g.talk, p = g.p, L = g.L, line = k.line;
    if (!line) return this.shot?.talk === k ? this.shot : this.wide(g, 0);
    if (this.shot?.key === k.n && this.shot.talk === k) return this.shot;
    const i = k.seen, cast = g.actors.filter(a => !a.hidden && dist2(a, p) < 14);
    let subj = line.w === 'n' ? null : g.actor(line.w, line);
    const prev = this.shot?.talk === k ? this.shot : null;
    // hold the same framing while one speaker continues
    if (prev && prev.subj === subj && prev.t < 9 && (subj || i % 3)) { prev.key = k.n; return prev; }
    let other = subj ? g.listener() : null;
    if (other && (other.hidden || dist2(other, subj) > 14)) other = null;
    const portrait = this.w < this.h;
    let shot;
    if (subj && (i % 5 !== 4 || !other) && !(i === 1 && !L.indoor && cast.length > 2 && !k.spot)) {
      const eye = this.eyeOf(subj), big = subj.r > 0.5;
      const face = other ? Math.atan2(other.x - subj.x, other.z - subj.z) : subj.yaw;
      const lying = subj.pose === 'lie';
      const base = lying ? subj.yaw + 1.0 * this.side : subj.pose === 'idle' && !subj.fixed ? face : subj.yaw + clamp(wrap(face - subj.yaw), -0.6, 0.6);
      const side = this.side * (subj === p ? 1 : -1);
      const close = ['whisper', 'grief', 'tender', 'plead', 'fear'].includes(line.m) || line.w === 'think';
      const dist = (big ? 4.2 : lying ? 3 : close ? 1.7 : 2.3) * (portrait ? 1.35 : 1) * (subj.h < 1.3 ? 0.85 : 1);
      let best = -1e9, pos;
      for (const off of [0.45, -0.45, 0.8, -0.8, 0.2, -0.2, 1.2, -1.2]) for (const s of [1, 0.7]) {
        const a = base + off * side, want = eye.clone().add(V3(Math.sin(a) * dist * s, lying ? 1.3 : big ? -0.5 : 0.05, Math.cos(a) * dist * s)), q = this.clampCam(eye, want.clone());
        let sc = -Math.abs(Math.abs(off) - 0.45) * 2 - (off < 0 ? 0.5 : 0) - (s < 1 ? 0.8 : 0) - want.distanceTo(q) * 5;
        for (const o of cast) {
          if (o === subj) continue;
          const vx = q.x - eye.x, vz = q.z - eye.z, l2 = vx * vx + vz * vz || 1, u = clamp(((o.x - eye.x) * vx + (o.z - eye.z) * vz) / l2, 0, 1.2);
          const gap = Math.hypot(eye.x + vx * u - o.x, eye.z + vz * u - o.z) - o.r; if (gap < 0.35 && o.h > 0.9) sc -= (0.35 - gap) * 8;
        }
        if (!lying && L.blocked(q.x, q.z, 0.1)) sc -= 1.5;
        if (sc > best) { best = sc; pos = q; }
      }
      const look = eye.clone(); look.y -= (big ? 0.5 : lying ? 0.1 : 0.22) * (portrait ? 1.8 : 1);
      if (lying) { look.x += Math.sin(subj.yaw) * 0.4; look.z += Math.cos(subj.yaw) * 0.4; }
      shot = { pos, look, fov: big || lying ? 45 : 36, subj, other, focus: pos.distanceTo(eye) };
    } else shot = this.wide(g, i);
    Object.assign(shot, { key: k.n, talk: k, t: 0 });
    this.shot = shot; this.snap = true;
    return shot;
  }
  wide(g, i) {
    const p = g.p, L = g.L, portrait = this.w < this.h;
    const cast = g.actors.filter(a => !a.hidden && dist2(a, p) < 10);
    const c = V3(); for (const a of cast) c.add(at(a)); c.multiplyScalar(1 / cast.length);
    let r = 1.2; for (const a of cast) r = Math.max(r, Math.hypot(a.x - c.x, a.z - c.z) + a.r);
    if (L.focus && !L.indoor && i % 2 === 1 && !g.talk?.spot) { // establish the place
      const f = at(L.focus), dir = f.clone().sub(c).setY(0).normalize();
      const pos = c.clone().addScaledVector(dir, -(r + 3.5)).add(V3(dir.z * 1.2, 1.5, -dir.x * 1.2));
      const look = c.clone().addScaledVector(dir, 30); look.y = c.y + clamp((f.y - c.y) / Math.max(30, dist2(f, c)) * 30, -6, 14) * 0.7;
      return { pos: this.clampCam(c.clone().setY(c.y + 1.5), pos), look, fov: 55, subj: null, talk: g.talk, t: 0 };
    }
    const seated = cast.every(a => a.pose === 'ground' || a.pose === 'lotus' || a.pose === 'lie');
    const small = L.indoor && L.ceil < 4, dist = clamp(r * (portrait ? 2.8 : 2.1) + 2.2, 3, small ? 5.5 : 14) * (seated ? 0.8 : 1), anchor = c.clone().setY(c.y + 1.3);
    let best = -1e9, pos; const a0 = (g.L.seed % 7) + i * 1.9;
    for (let j = 0; j < 12; j++) {
      const a = a0 + j * 0.52, want = c.clone().add(V3(Math.sin(a) * dist, (seated ? 1.1 : 1.6) + (i % 2) * 0.5 + r * 0.15, Math.cos(a) * dist)), q = this.clampCam(anchor, want.clone());
      // prefer seeing faces and keeping people apart on screen
      let sc = -want.distanceTo(q) * 3 - j * 0.05;
      if (L.blocked(q.x, q.z, 0.4)) sc -= 3;
      for (const o of cast) { sc += Math.cos(wrap(o.yaw - a)) * 0.4; }
      if (cast.length > 1) { const xs = cast.map(o => (o.x - c.x) * Math.cos(a) - (o.z - c.z) * Math.sin(a)); sc += (Math.max(...xs) - Math.min(...xs)) * 0.5; }
      if (L.focus && L.indoor) sc += Math.cos(wrap(Math.atan2(c.x - L.focus.x, c.z - L.focus.z) - a)) * 1.5;
      if (sc > best) { best = sc; pos = q; }
    }
    return { pos, look: c.clone().setY(c.y + (portrait ? 0.7 : 1.0) - (seated ? 0.4 : 0)), fov: 48, subj: null, talk: g.talk, t: 0 };
  }

  camera(dt) {
    const g = this.g, p = g.p, cam = this.R.cam, L = g.L, G = g.game, t = this.time, mo = this.opts.motion;
    const portrait = this.w < this.h, wide = portrait ? 1.3 : 1;
    let pos, look, fov = T.fovDeg * (portrait ? 1.25 : 1), k = T.camFollowPerS, dof = 0, roll = 0;
    this.lookT += dt;
    if (this.cine) { const c = this.cine(this, g, dt); pos = c.pos; look = c.look; fov = c.fov || 50; k = c.k || 1000; dof = c.dof || 0; roll = c.roll || 0; this.dofAt = c.focus || pos.distanceTo(look); }
    else if (G?.kind === 'fly') {
      const d = 11 * (portrait ? 1.5 : 1), c = G.at(G.d - d, G.x * 0.85, G.y * 0.85), a = G.at(G.d + 30, G.x, G.y);
      pos = V3(c.x, c.y + 2.6, c.z); look = V3(lerp(p.x, a.x, 0.6), lerp(p.y, a.y, 0.6) + 0.8, a.z);
      if (this.snap || !this.fcam) this.fcam = pos.clone();
      this.fcam.x = damp(this.fcam.x, pos.x, 6, dt); this.fcam.y = damp(this.fcam.y, pos.y, 5, dt); this.fcam.z = pos.z; pos = this.fcam.clone();
      k = 1000; fov = (60 + (G.boosting ? 8 * mo : 0)) * (portrait ? 1.25 : 1); roll = -G.vx / T.flySteerMps * 0.08 * mo;
      dof = 0.3; this.dofAt = 160;
    } else if (this.play?.b) {
      fov = 45; const c = this.play.camera(this.w / this.h * (portrait ? 1 : 0.9), fov); pos = c.pos; look = c.look; k = 4;
      if (G.kind === 'tiles') pos.lerp(look, portrait ? -0.25 : -0.2); else if (!portrait) pos.lerp(look, -0.12);
      dof = 0.4; this.dofAt = pos.distanceTo(look) * 1.5;
    } else if (L.vista && (isMote(p.model) || L.onlyFlight) && !g.explore) {
      const v = L.vista, a = Math.sin(t * v.orbit * 3) * 0.25 * Math.max(0.2, mo); look = V3(...v.at);
      const o = V3(...v.pos).sub(look).applyAxisAngle(V3(0, 1, 0), a); if (portrait) o.multiplyScalar(1.2);
      pos = look.clone().add(o); fov = v.fov * (portrait ? 1.25 : 1); k = 2; dof = 0.2; this.dofAt = o.length();
    } else if (g.talk) {
      const s = this.talkShot(g); s.t += dt;
      pos = s.pos.clone().lerp(s.look, Math.min(0.1, s.t * 0.01) * mo); look = s.look; fov = s.fov * (portrait ? 1.3 : 1); k = 6;
      dof = s.subj ? 0.7 : 0.3; this.dofAt = s.focus || pos.distanceTo(at(p, 1.4));
    } else {
      const run = G?.kind === 'pursuit';
      if (this.autoYaw !== undefined && this.autoYaw !== null) this.yaw = turn(this.yaw, this.autoYaw, 4, dt);
      else if (this.lookT > T.camAutoDelayS && p.speed > 1.5 && !G && Math.abs(wrap(p.yaw - this.yaw)) < 2) this.yaw = turn(this.yaw, p.yaw, T.camAutoPerS * 0.6, dt);
      const dist = (run ? 20 : L.camDist) * wide * this.zoom, h = run ? 1 : 1.35;
      const fx_ = Math.sin(this.yaw), fz = Math.cos(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const sh = G ? 0 : T.camShoulderM * (portrait ? 0.4 : 1);
      const tgt = V3(p.x - fz * sh, p.y + h, p.z + fx_ * sh);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      this.pivot.x = damp(this.pivot.x, tgt.x, 16, dt); this.pivot.z = damp(this.pivot.z, tgt.z, 16, dt); this.pivot.y = damp(this.pivot.y, tgt.y, 8, dt);
      pos = V3(this.pivot.x - fx_ * cp * dist, this.pivot.y + sp * dist + 0.2, this.pivot.z - fz * cp * dist);
      this.clampCam(this.pivot, pos);
      look = V3(this.pivot.x + fx_ * 4, this.pivot.y - sp * 4 + 0.2, this.pivot.z + fz * 4);
      k = 1000; dof = 0.3; this.dofAt = dist * 1.5;
      if ((p.speed > 5.5 * Math.max(1, L.speed * 0.9) && !G) || G?.boosting) fov += T.sprintFovDeg * mo;
      const hero = this.figs.get('yat'); if (hero) hero.root.visible = !this.hideHero && hero.root.visible && pos.distanceTo(this.pivot) > 0.7;
    }
    if (!g.talk && this.shot) { this.shot = null; this.snap = true; }
    if (this.snap) { this.camPos.copy(pos); this.camAt.copy(look); this.fov = fov; this.snap = false; this.dof = dof; }
    else { const a = 1 - Math.exp(-k * dt); this.camPos.lerp(pos, a); this.camAt.lerp(look, a); this.fov = damp(this.fov, fov, 5, dt); }
    cam.position.copy(this.camPos); cam.lookAt(this.camAt);
    // keep a board clear of the controls docked at the edge
    const side = !this.cine && G?.kind === 'tiles';
    const board = !this.cine && this.play?.b, tx = side && !portrait ? 0.22 : 0, ty = side ? (portrait ? 0.3 : 0) : board && !portrait ? 0.12 : 0;
    this.shiftX = damp(this.shiftX || 0, tx, 6, dt || 1); this.shiftY = damp(this.shiftY || 0, ty, 6, dt || 1);
    if (this.shiftX > 0.002 || this.shiftY > 0.002) {
      const tn = Math.tan(this.fov * Math.PI / 360);
      cam.rotateY(-Math.atan(this.shiftX * tn * this.w / this.h)); cam.rotateX(-Math.atan(this.shiftY * tn));
    }
    if (roll) cam.rotateZ(roll);
    const s = this.trauma * this.trauma * this.opts.shake;
    if (s > 0.001) { const u = t * 30, m = T.shakeM * s; cam.position.x += Math.sin(u * 1.1) * m; cam.position.y += Math.sin(u * 1.3 + 1) * m; cam.rotateZ(Math.sin(u * 0.9) * s * T.shakeDeg / 57); }
    this.trauma = Math.max(0, this.trauma - T.traumaPerS * dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    this.dof = damp(this.dof, dof, 8, dt);
  }

  render(g, dt) {
    if (this.g !== g || !this.root) return;
    this.time += dt;
    const sdt = g.stopT > 0 ? dt * 0.1 : dt;
    this.sync(g);
    this.place(sdt); this.camera(dt);
    const R = this.R, Gr = R.post.grade, G = g.game, env = this.sc.env, fl = this.opts.flash, mo = this.opts.motion;
    U.uPlayer.value.set(g.p.x, g.p.y, g.p.z);
    U.uSee.value.set(g.p.x, g.p.y + 1.2, g.p.z, g.explore && !g.talk && !this.cine ? 1 : 0);
    if (env.storm) { this.boltT -= dt; if (this.boltT <= 0) { this.boltT = 5 + Math.random() * 8; this.lightning = 0.7; this.onCue?.('thunder'); } }
    this.lightning = Math.max(0, this.lightning - dt * 2.5);
    const li = this.lightning * (0.6 + 0.4 * Math.sin(this.time * 50)) * fl;
    R.sky.u.uFlash.value = li * 0.5; R.hemi.intensity = this.sc.base.hemi * (1 + li * 2);
    // rushing hurries the world along
    this.rushV = damp(this.rushV, g.st.rush ? 1 : 0, 4, dt);
    const wdt = dt * (1 + this.rushV * 12 * Math.max(0.3, mo)); this.clock += wdt;
    this.sc.update(wdt, this.clock);
    if (this.rushV > 0.01) { R.sky.stars.rotation.y += dt * this.rushV * 0.3 * mo; if (Math.random() < dt * 30) this.fx.emit(g.p.x + rnd(3), g.p.y + Math.random() * 3, g.p.z + rnd(3), { color: 0xa0c0ff, i: 3, s0: 0.05, s1: 0, vx: 6, life: 0.5 }); }
    this.fx.update(sdt);
    this.hurtV = Math.max(0, this.hurtV - dt * 1.8); this.flashV = Math.max(0, this.flashV - dt * 2); this.dip = Math.max(0, this.dip - dt * 1.5);
    this.ripple = Math.max(0, this.ripple - dt * 1.8); this.rippleT += dt; this.warp = Math.max(0, this.warp - dt * 2.5);
    const slice = G ? (G.slice ?? G.w ?? 0) : g.st.slice;
    this.dimV = damp(this.dimV, slice ? 1 : 0, 6, dt);
    if (slice) Gr.uDimC.value.set(SLICE[slice]);
    Gr.uDim.value.x = this.ripple > 0.01 ? this.ripple * Math.max(0.2, mo) : 0; Gr.uDim.value.y = this.rippleT; Gr.uDim.value.z = this.dimV * 0.6;
    let edge = this.hurtV * 0.7;
    if (G?.grip !== undefined && !G.inside) edge = Math.max(edge, 0.3 + (1 - G.grip) * 0.4);
    if (G?.lives === 1) edge = Math.max(edge, 0.2);
    const fast = (G?.boosting ? 0.04 : 0) + this.warp * 0.05 + this.rushV * 0.03;
    Gr.uFx.value.set(fast * mo, edge * Math.max(0.3, fl), this.flashV * fl * 0.6, clamp(Math.max(this.fade, this.dip), 0, 1));
    Gr.uDof.value.set(Math.max(0.5, this.dofAt), this.dof * this.opts.dof); Gr.uDofNear.value = G && !this.cine ? 0 : 1; Gr.uVeil.value = this.play?.b ? 0.9 : 0;
    R.render(dt, this.cine && this.camAt.distanceTo(this.focus) > 15 ? this.camAt : this.focus);
  }

  project(x, y, z) {
    const v = (this._p ||= V3()).set(x, y, z).project(this.R.cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, behind: v.z > 1 };
  }
}

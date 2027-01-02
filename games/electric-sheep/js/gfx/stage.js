// The stage: one set, its cast and animals, the camera and the atmosphere.
import * as THREE from './three.js';
import { Renderer } from './renderer.js';
import { Actor, B, loadCast, loadClips, setCastDetail, trimCast } from './actor.js';
import { Plate, loadPlate, evictPlates, MAX_BLOBS } from './plate.js';
import { Rig } from './camera.js';
import { Model, loadModel } from './model.js';
import { Dust, glowSprite, Beam, Bolt, Sparks, screenMesh } from './fx.js';
import { setAniso } from './assets.js';
import { LOOKS, SETS } from './looks.js';
import { T, F } from '../../core/tuning.js';

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _g = V(), _x = V(), _y = V(), _gm = new THREE.Matrix4();
const GUN = 1.05;

export const SHOTS = { wide: 0, full: 2.6, mid: 1.25, close: 0.62, tight: 0.36, eye: 0.09 };

export class Stage {
  constructor(canvas, quality) {
    this.R = new Renderer(canvas, quality); setAniso(this.R.q.aniso); this.castDetail();
    this.rig = new Rig(this.R.cam);
    this.actors = new Map(); this.models = new Map(); this.glows = []; this.lamps = []; this.screens = {};
    this.dust = new Dust(900); this.sparks = new Sparks(); this.beam = new Beam([1, 0.92, 0.8], 0.006, 0.7); this.bolt = new Bolt();
    this.R.scene.add(this.dust.points, this.sparks.points, this.beam.mesh, this.bolt.group);
    this.t = 0; this.fade = 1; this.fadeTo = 1; this.fadeRate = 3; this.flash = 0; this.flashK = 1;
    this.grade = { exp: 1, sat: 1, mono: 0, warp: 0, vig: 0.6, dof: 0, scan: 0 }; this.gradeTo = { ...this.grade };
    this.waits = []; this.tweens = []; this.timeScale = 1; this.stop = 0; this.slow = 0; this.token = 0;
    this.recent = [];
  }
  get post() { return this.R.post; }
  castDetail() { const q = this.R.q; setCastDetail({ smooth: q.shadow > 0, max: q.msaa ? 2048 : 1024 }); }
  resize(w, h, dpr) { this.R.resize(w, h, dpr); if (this.shot && this.plate) this.reframe(true); }
  async setQuality(q) {
    this.R.setQuality(q); setAniso(this.R.q.aniso); this.castDetail();
    if (!this.plate) return;
    this.air();
    const name = this.plate.name, cast = [...this.actors].map(([k, a]) => [k, a.who, a.spec]), props = [...this.models].map(([k, m]) => [k, m.id, m.spec]), shot = this.shot;
    await this.load(name, { cast: Object.fromEntries(cast.map(([k, w, s]) => [k, { ...s, who: w }])), props: Object.fromEntries(props.map(([k, id, s]) => [k, { ...s, id }])), cut: true, force: true });
    if (shot) { this.shot = shot; this.reframe(true); }
  }

  wait(sec) { return new Promise(r => this.waits.push({ t: sec, r })); }
  tween(sec, fn) { return new Promise(r => this.tweens.push({ t: 0, d: Math.max(sec, 1e-3), fn, r })); }
  fadeOut(sec = T.fadeOutSec) { this.fadeTo = 1; this.fadeRate = 1 / Math.max(sec, 0.01); return this.instant ? (this.fade = 1, Promise.resolve()) : this.wait(sec); }
  fadeIn(sec = T.fadeInSec) { this.fadeTo = 0; this.fadeRate = 1 / Math.max(sec, 0.01); if (this.instant) this.fade = 0; return this.instant ? Promise.resolve() : this.wait(sec); }

  preload(name, cast = [], props = []) {
    return Promise.all([loadPlate(name), loadClips(), ...cast.map(c => loadCast(LOOKS[c]?.actor || c)), ...props.map(loadModel)]);
  }

  clear() {
    for (const a of this.actors.values()) a.dispose();
    for (const m of this.models.values()) m.dispose();
    for (const g of this.glows) { g.m.removeFromParent(); g.m.material.dispose(); }
    for (const s of Object.values(this.screens)) { s.removeFromParent(); s.geometry.dispose(); s.material.dispose(); }
    this.actors.clear(); this.models.clear(); this.glows = []; this.screens = {}; this.R.casters = [];
    this.plate?.dispose(); this.plate = null; this.beam.set(V(), V(), 0); this.beamOn = null; this.sparks.clear(); this.bolt.update(9); this.subject = null;
  }

  // cast: { key: 'who@mark' | {who, at, ...} }, props: { key: 'id@mark' | {id, at, ...} }
  async load(name, o = {}) {
    const tok = ++this.token;
    const norm = (v, f) => typeof v === 'string' ? (([a, b]) => ({ [f]: a, at: b || 'a' }))(v.split('@')) : v;
    const cast = Object.entries(o.cast || {}).map(([k, v]) => [k, norm(v, 'who')]);
    const props = Object.entries(o.props || {}).map(([k, v]) => [k, norm(v, 'id')]);
    const ready = this.preload(name, cast.map(c => c[1].who), props.map(p => p[1].id));
    ready.catch(() => {});
    if (!o.cut && this.plate && this.fade < 1) await this.fadeOut();
    const [data] = await ready;
    if (tok !== this.token) return false;
    this.clear();
    const S = this.cfg = SETS[name] || {};
    const P = this.plate = new Plate(this.R, data); this.R.scene.add(P.mesh);
    this.light(o.light);
    if (S.calm) P.u.uCalm.value.set(...S.calm);
    P.u.uAdj.value.x = S.gain ?? 1; P.u.uAdj.value.y = S.shadow ?? 0.3;
    this.rig.bind(P);
    for (const g of data.m.glows) { const m = glowSprite(g.col, g.r, g.k * 0.5); m.position.set(...g.p); this.R.scene.add(m); this.glows.push({ m, ...g }); }
    for (const s of data.m.screens) { const m = screenMesh(s); this.R.scene.add(m); this.screens[s.id] = m; if (o.tv === false && s.id === 'tv') m.material.uniforms.uMode.value = 0; }
    this.dust.set({ ...(S.dust || { k: 0.25 }), count: this.R.q.fx * ((S.dust?.count) ?? 0.6) });
    Object.assign(this.gradeTo, { exp: S.exp ?? 1, sat: S.sat ?? 1, mono: 0, warp: 0, vig: 0.6, dof: 0, scan: 0 }, o.grade);
    Object.assign(this.grade, this.gradeTo);
    const u = this.post.u; u.uLift.value.set(...(S.lift || [0, 0, 0])); u.uGain.value.set(...(S.tint || [1, 1, 1]));
    await Promise.all([...cast.map(([k, s]) => this.add(k, s)), ...props.map(([k, s]) => this.prop(k, s))]);
    if (tok !== this.token) return false;
    this.recent = [name, ...this.recent.filter(n => n !== name)].slice(0, 3); evictPlates(this.recent);
    trimCast([...this.actors.values(), ...(this.call ? [this.call.a] : [])].map(a => a.id), this.R.q.msaa ? 8 : 5);
    this.frame(o.shot || 'wide', { cut: true });
    this.focusShadows();
    if (!o.cut && !o.hold) this.fadeIn();
    return true;
  }

  // Balance the baked rig so faces read in every room.
  light(over = {}) {
    const P = this.plate, S = this.cfg, m = P.m;
    const amb = (m.sh[0] * 0.3 + m.sh[1] * 0.59 + m.sh[2] * 0.11) * 0.282;
    const want = S.amb ?? 0.16, k = Math.min(3, Math.max(0.25, want / Math.max(amb, 0.01)));
    P.apply(this.R, { light: (S.light ?? 1) * (over.k ?? 1), amb: k });
    // keep some of the room's colour but not all of it
    for (const v of this.R.env.u.uSH.value) { const l = v.x * 0.3 + v.y * 0.59 + v.z * 0.11; v.lerp(V(l, l, l), 0.5); }
    const back = P.fwd.clone().setY(0).normalize();
    this.R.lights.forEach((l, i) => {
      const c = l.col[0] * 0.3 + l.col[1] * 0.59 + l.col[2] * 0.11; l.col = l.col.map(x => x + (c - x) * (i === 1 ? 0.35 : 0.6)); l.soft = 0.016;
      if (!l.dir) return;
      const d = V(...l.dir).normalize();
      if (i === 0) { // keep the key in front of the face and a little above it
        const f = d.dot(back); if (f > -0.45) d.addScaledVector(back, -0.45 - f); d.y = Math.min(0.6, Math.max(0.28, d.y));
      } else if (i === 1) { // the rim belongs behind the subject, where it edges hair and shoulders
        const f = d.dot(back); if (f < 0.75) d.addScaledVector(back, 0.75 - f); d.y = Math.max(0.35, d.y); l.k *= 0.8;
      } else if (i === 2) { d.y = 0.2; l.k = Math.max(l.k, 0.95 * (S.light ?? 1) * (over.k ?? 1)); }
      l.dir = d.normalize().toArray();
    });
    if (this.R.lights[0]) this.R.lights[0].k *= S.key ?? 1.05;
    if (S.fill) this.R.lights = [...this.R.lights.slice(0, 4), { ...S.fill }];
    this.airK = over.k ?? 1; this.air();
    this.extra = { pos: [0, 0, 0], col: [1, 0.3, 0.2], k: 0, range: 8 }; this.R.lights = [...this.R.lights.slice(0, 5), this.extra];
  }

  // Light that the room gives back, and light hanging in its air.
  air(k = this.airK ?? 1) {
    const P = this.plate, S = this.cfg, R = this.R, sv = P.survey, gain = S.gain ?? 1;
    const lum = c => c[0] * 0.21 + c[1] * 0.72 + c[2] * 0.07, hue = c => { const l = Math.max(lum(c), 1e-4); return c.map(x => Math.min(2, x / l)); };
    const [key, rim] = R.lights, kk = (key?.k || 2), mark = (S.move?.a && V(...S.move.a.p)) || P.mark('a')?.pos || P.cam.clone().addScaledVector(P.fwd, 4).setY(0);
    const fl = hue(sv.floor).map((h, i) => (0.5 + h * 0.5) * (key?.col[i] ?? 1) * kk * 0.03);
    R.setBounce(fl, mark.y);
    R.setRim((rim || key || { col: [1, 1, 1] }).col.map(x => x * (rim?.k || 2) * 0.05), 3.5);
    // sets that were rendered through fog keep it; closed rooms get a breath of depth haze
    const F = P.m.fog;
    if (F && F.start <= 10 || S.dust?.box >= 12 || S.shadow === 0) R.setAir(); else R.setAir(sv.mean.map(x => x * gain), S.air ?? 0.01, P.cam.distanceTo(mark));
    const A = this.post.atmos; if (!A) return;
    A.clear(); A.u.uAo.value.set(0.45, 1.6, 0.3, S.shadow === 0 ? 0 : 0.35); A.u.uAoS.value.set(0.07, 0.55, 0.8, 1e5); A.u.uKeyL.value.w = 0.6;
    if (key?.dir) A.key.set(...key.dir); else if (key) A.key.set(...key.pos).sub(mark).normalize();
    A.u.uAir.value.x = S.haze ?? 0.02;
    this.lamps = P.m.glows.map((g, i) => ({ g, i, d: V(...g.p).distanceTo(mark) })).filter(l => P.project(V(...l.g.p)).d > 0.5).sort((a, b) => a.d - b.d).slice(0, 3);
    this.lamps.forEach(({ g }, i) => A.lamp(i, g.p, 1.2 + g.r * 2, g.col.map(c => c * g.k)));
    // daylight falling in through a window, or a stage light from above
    const lvl = Math.min(1.2, Math.max(0.3, Math.sqrt(lum(sv.mean)) * 2)) * k;
    this.shaftC = null;
    if (S.beam) {
      const [a, b, ra, rb, col] = S.beam, amt = (S.shaft ?? 1) * lvl * 0.1 / Math.sqrt(Math.max(1, rb));
      A.shaft(V(...a), ra, V(...b), rb, col.map(c => c * amt), S.slats ?? 0); this.shaftC = A.u.uShaftC.value.clone();
    }
    this.sunAt = S.sun ? P.cam.clone().addScaledVector(V(...S.sun[0]).normalize(), 100) : null;
    if (S.sun) A.u.uSunC.value.set(...S.sun[2]).multiplyScalar(lvl);
  }

  spot(at) {
    if (Array.isArray(at)) return { pos: V(...at), yaw: 0 };
    if (at?.isVector3) return { pos: at.clone(), yaw: 0 };
    const mv = this.cfg.move?.[at]; if (mv) return { ...mv, pos: V(...mv.p) };
    const m = this.plate.mark(at) || this.cfg.marks?.[at] && { ...this.cfg.marks[at], pos: V(...this.cfg.marks[at].p) };
    if (!m) { console.warn('no mark', at, 'in', this.plate.name); return { pos: this.plate.cam.clone().addScaledVector(this.plate.fwd, 4).setY(0), yaw: 0 }; }
    return m;
  }

  async add(key, s) {
    if (typeof s === 'string') { const [who, at] = s.split('@'); s = { who, at }; }
    const look = { ...(LOOKS[s.who] || {}), ...(s.look || {}) };
    const tok = this.token;
    const [d, clips] = await Promise.all([loadCast(look.actor || s.who), loadClips()]);
    if (tok !== this.token || !this.plate) return null;
    this.remove(key);
    let seed = 0; for (const c of key) seed = (seed * 31 + c.charCodeAt(0)) % 997;
    const a = new Actor(d, clips, this.R.env, { ...look, seed: seed / 997 + 0.01 });
    a.who = s.who; a.key = key; a.spec = s;
    this.place(a, s.at || 'a', s);
    a.emote(s.expr || look.expr || 'neutral');
    this.R.scene.add(a.root); this.R.casters.push(a); this.actors.set(key, a);
    a.gaze = s.away ? null : this.plate.cam.clone();
    if (s.away) a.follow = 0;
    a.snap(); a.speak = 0;
    return a;
  }
  place(a, at, s = {}) {
    const m = this.spot(at);
    a.root.position.copy(m.pos); if (s.off) a.root.position.add(V(...s.off));
    a.root.rotation.set(0, (s.yaw ?? m.yaw ?? Math.atan2(this.plate.cam.x - m.pos.x, this.plate.cam.z - m.pos.z)) + (s.turn || 0), 0);
    a.base = s.pose || m.pose || 'idle'; a.play(a.base, 0); a.at = at;
    a.root.updateMatrixWorld(true);
  }
  remove(key) {
    const a = this.actors.get(key) || this.models.get(key); if (!a) return;
    a.dispose(); this.actors.delete(key); this.models.delete(key); this.R.casters = this.R.casters.filter(c => c !== a);
    if (this.beamOn === a) { this.beamOn = null; this.beam.set(V(), V(), 0); }
  }
  async prop(key, s) {
    if (typeof s === 'string') { const [id, at] = s.split('@'); s = { id, at }; }
    const tok = this.token, d = await loadModel(s.id);
    if (tok !== this.token || !this.plate) return null;
    this.remove(key);
    const m = new Model(this.R, d, { seed: key.length * 3.7 + 1, ...s });
    m.spec = s; m.key = key; const at = this.spot(s.at || 'a');
    m.root.position.copy(at.pos); if (s.off) m.root.position.add(V(...s.off));
    let yaw = s.yaw ?? at.yaw;
    const toCam = Math.atan2(this.plate.cam.x - at.pos.x, this.plate.cam.z - at.pos.z);
    if (yaw === undefined) yaw = toCam;
    // four-legged animals read best in three-quarter view
    if (s.yaw === undefined && m.m.rig === 'quad') {
      let rel = Math.atan2(Math.sin(yaw - toCam), Math.cos(yaw - toCam));
      const side = Math.abs(rel) > 0.05 ? Math.sign(rel) : (m.root.position.clone().sub(this.plate.cam).dot(this.plate.right) > 0 ? -1 : 1);
      if (s.lie) rel = side * 1.45; else if (Math.abs(rel) < 0.85) rel = side * 0.85;
      yaw = toCam + rel;
    }
    m.root.rotation.y = yaw + (s.turn || 0);
    if (s.lie) m.lie();
    this.R.scene.add(m.root); this.R.casters.push(m); this.models.set(key, m); m.root.updateMatrixWorld(true); m.update(0.01);
    return m;
  }
  get(key) { return this.actors.get(key) || this.models.get(key); }

  // ---------------------------------------------------------------- camera
  target(key) {
    const a = this.actors.get(key); if (a) return a.faceWorld();
    const m = this.models.get(key); if (m) return m.center();
    return this.spot(key).pos.clone();
  }
  // frame('wide') or frame('close:rachael') or frame({on, size})
  frame(shot, o = {}) {
    if (typeof shot === 'string') { const [kind, on] = shot.split(':'); shot = { kind, on }; }
    this.shot = { ...shot, ...o, cut: false };
    const prev = this.rig.goal.s;
    this.reframe(false);
    const ratio = Math.max(prev / this.rig.goal.s, this.rig.goal.s / prev);
    if (o.cut || this.instant || (ratio > T.camCutThreshold && !o.glide)) this.rig.snap();
    this.focusShadows();
  }
  reframe(cut) {
    const s = this.shot; if (!s || !this.plate) return;
    const o = { cut, rate: s.rate ?? T.camGlideRate, ax: s.ax ?? 0, ay: s.ay, dolly: s.dolly ?? 0, roll: s.roll, minW: s.minW };
    if (!s.on || s.kind === 'wide' && !s.on) { this.clearView(null); const w = this.cfg.wide || {}; this.rig.wide({ ...w, ...o, x: s.x ?? w.x ?? this.lean(), y: s.y ?? w.y, zoom: s.zoom ?? w.zoom }); this.gradeTo.dof = s.dof ?? 0; return; }
    const m = this.models.get(s.on);
    let size = s.size ?? SHOTS[s.kind] ?? 1.25, p;
    if (m) {
      p = m.center(); if (s.up) p.y += s.up * m.h;
      const body = Math.max(m.lying ? m.h * 0.6 : m.h, Math.max(m.len, m.wid) * 0.7) * m.root.scale.x;
      // never push so far into a plate that it dissolves
      const floor = p.clone().sub(this.plate.cam).dot(this.plate.fwd) * this.plate.ty * 2 * 0.16;
      size = s.size ?? Math.max(floor, body * (s.kind === 'close' ? 1.25 : s.kind === 'full' ? 3 : 1.9)); o.ay ??= 0.12;
    }
    else if (s.kind === 'eye' && this.actors.get(s.on)) { p = this.actors.get(s.on).eyeWorld(0); o.ay ??= 0; }
    else { p = this.target(s.on); if (this.actors.has(s.on)) o.ay ??= s.kind === 'full' ? 0.55 : s.kind === 'mid' ? 0.4 : 0.12; else o.ay ??= 0; }
    if (this.layout && this.actors.has(s.on) && s.ax === undefined) Object.assign(o, this.layout(s.kind, o));
    this.rig.frame(p, size * (o.zoomOut || 1), o);
    this.clearView(s.on, p, size);
    this.gradeTo.dof = s.dof ?? (size < 0.2 ? 2.5 : size < 0.5 ? 1.6 : size < 0.9 ? 1.1 : size < 1.6 ? 0.6 : 0.15);
  }
  // A narrow screen shows only a slice of the set, so lean that slice toward whoever is in it.
  lean() {
    if (this.R.cam.aspect >= 1.2) return 0;
    const cast = [...this.actors.values()].filter(a => a.root.visible), who = cast.length ? cast : [...this.models.values()].filter(m => m.root.visible && m.m.rig !== 'prop');
    if (!who.length) return 0;
    const xs = who.map(a => this.plate.project(a.faceWorld ? a.faceWorld() : a.center()).u * 2 - 1);
    const mid = (Math.min(...xs) + Math.max(...xs)) / 2, half = this.rig.maxS() * this.R.cam.aspect / this.plate.tx;
    return Math.max(...xs) - Math.min(...xs) > half * 1.8 ? xs[0] * 0.8 : mid;
  }
  // Bystanders standing between the camera and the subject of a close shot step out of it.
  clearView(on, p, size) {
    const subj = on && this.get(on);
    const q = subj && this.plate.project(p), reach = q && size / 2 / q.d / this.plate.tx / 2;
    const insert = on && !this.actors.has(on) && size < 3, G = insert && this.rig.limit(this.rig.goal);
    for (const a of this.actors.values()) {
      let hide = false;
      if (subj && a !== subj && size < 4) {
        const f = this.plate.project(a.faceWorld()), half = 0.3 / f.d / this.plate.tx / 2;
        hide = f.d < q.d - 0.4 && Math.abs(f.u - q.u) < reach * 0.9 + half && f.w < q.w + 0.3;
      }
      if (insert && !hide) { // nor does a close look at a thing leave a headless bystander in frame
        const f = this.plate.project(a.faceWorld()), x = ((f.u * 2 - 1) * this.plate.tx - G.x) / (G.s * this.R.cam.aspect), y = ((1 - f.w * 2) * this.plate.ty - G.y) / G.s;
        const body = 1.6 / f.d / G.s, half = 0.25 / f.d / (G.s * this.R.cam.aspect);
        hide = f.d > 0 && Math.abs(x) < 1 + half && y > 0.75 && y - body < 0.6;
      }
      a.root.visible = !a.hidden && !hide;
    }
  }
  focusShadows() {
    const on = this.shot?.on && this.get(this.shot.on) || this.actors.values().next().value || this.models.values().next().value;
    if (!on) return;
    const p = on.faceWorld ? on.faceWorld() : on.center();
    const closeUp = this.shot?.on && (this.rig.goal.s * this.rig.dist * 2) < 1.6;
    this.R.focus.copy(p); if (!closeUp) this.R.focus.y -= 0.6;
    this.R.shRadius = closeUp ? 0.7 : 2.2;
  }
  // screen position (0..1) of a world point
  toScreen(p) { const v = p.clone().project(this.R.cam); return { x: v.x * 0.5 + 0.5, y: 0.5 - v.y * 0.5, vis: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 }; }

  // ---------------------------------------------------------------- acting
  emote(key, e, k) { this.actors.get(key)?.emote(e, k); }
  say(key, text, voice) {
    for (const a of this.actors.values()) {
      const on = a.key === key;
      if (on) { a.say(text, 0, voice); if (a.base === 'idle' && text.length > 50 && !a.arm) a.play('talk', 0.6); }
      else { a.say(null); if (a.clip === 'talk') a.play(a.base, 0.8); }
    }
  }
  // Raise a laser at another actor, or at the viewer.
  draw(a, k = 1, at = null) {
    a.arm = k; if (!k) return;
    const t = at && this.actors.get(at);
    if (t) { a.aimAt = t.faceWorld().add(V(0, -0.3, 0)); return; }
    // a little off the lens and low, or the barrel would vanish behind its own muzzle
    const c = this.plate.cam, d = c.distanceTo(a.root.position);
    a.aimAt = c.clone().addScaledVector(this.plate.right, d * 0.1).add(V(0, -0.2 - d * 0.04, 0));
  }
  // A laser tube appears in the hand of anyone who draws.
  arm(a) {
    if (a.gun === undefined) { a.gun = null; loadModel('laser').then(d => { a.gun = new Model(this.R, d, { scale: GUN }); a.gun.root.visible = false; a.root.add(a.gun.root); }, () => {}); }
    if (!a.gun || !a.d.grip) return;
    // the grip sits in the fist, with the barrel along the fingers and the top toward the thumb
    const g = a.gun.root, q = a.wq[B.rHand], k = a.d.grip;
    g.visible = a.armC > 0.15;
    _x.fromArray(k.n).applyQuaternion(q); _y.fromArray(k.w).applyQuaternion(q); _g.fromArray(k.f).applyQuaternion(q);
    g.quaternion.setFromRotationMatrix(_gm.makeBasis(_x, _y, _g));
    g.rotateX(-0.197);
    g.position.set(0, 0.05 * GUN, 0.05 * GUN).applyQuaternion(g.quaternion).add(a.gripAt);
  }
  look(key, at) {
    const a = this.get(key); if (!a) return;
    a.gaze = at === null ? null : at === 'cam' ? this.plate.cam.clone() : this.target(at);
    if (a.faceWorld) a.follow = at === null ? 0 : 0.7;
  }
  turn(key, at, sec = 0.6) {
    const a = this.get(key); if (!a) return;
    const p = at === 'cam' ? this.plate.cam : typeof at === 'number' ? null : this.target(at);
    const from = a.root.rotation.y; let to = p ? Math.atan2(p.x - a.root.position.x, p.z - a.root.position.z) : at;
    to = from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
    if (this.instant) { a.root.rotation.y = to; return; }
    return this.tween(sec, u => { a.root.rotation.y = from + (to - from) * u * u * (3 - 2 * u); });
  }
  async walk(key, to, sec) {
    const a = this.get(key); if (!a) return;
    const from = a.root.position.clone(), dest = this.spot(to).pos.clone(), d = from.distanceTo(dest);
    sec ??= d / 1.3;
    if (this.instant || d < 0.05) { a.root.position.copy(dest); return; }
    a.root.rotation.y = Math.atan2(dest.x - from.x, dest.z - from.z);
    if (a.play) { a.play('walk', 0.25); a.follow = 0; }
    await this.tween(sec, u => a.root.position.lerpVectors(from, dest, u));
    if (a.play) { a.base = 'idle'; a.play('idle', 0.4); a.follow = 0.7; const m = this.spot(to); if (m.yaw !== undefined) this.turn(key, m.yaw, 0.4); }
  }
  setBeam(key, from) {
    if (this.beamOn) this.beamOn.beam = 0;
    this.beamOn = key ? this.actors.get(key) : null;
    if (!this.beamOn) { this.beam.set(V(), V(), 0); return; }
    const f = this.beamOn.faceWorld(), side = this.beamOn.eyeWorld(0).sub(f).setY(0).normalize();
    // approach from the outer side of the eye so the beam never crosses the face
    const toCam = this.plate.cam.clone().sub(f).setY(0).normalize();
    this.beamFrom = f.clone().addScaledVector(side, 0.55).addScaledVector(toCam, 0.45).add(V(0, -0.4, 0));
    if (from && from.clone().sub(f).dot(side) > 0.15) this.beamFrom.lerp(from, 0.3);
    this.beamOn.beam = 1; this.beamOn.u.uBeamO.value.copy(this.beamFrom);
  }
  shake(k = T.traumaPerHit) { if (F.shake) this.rig.trauma = Math.min(1, this.rig.trauma + k); }
  kick(k = 0.2, col = [1, 1, 1]) { if (!F.flash) return; this.flash = Math.min(T.maxFlash, k) * this.flashK; this.post.u.uFlashC.value.set(...col); }
  impact(k = 1) { this.shake(T.traumaPerHit * k); if (F.hitStop) this.stop = T.hitStopSec * k; }
  slowmo() { if (F.slowMo) this.slow = T.slowMoSec; }

  // A laser discharge from the camera (or another actor) to a target.
  shoot(key, from) {
    const a = this.get(key); if (!a) return;
    const to = a.faceWorld ? a.faceWorld().add(V(0, -0.35, 0)) : a.center();
    const cam = this.R.cam, reach = Math.min(1.2, cam.position.distanceTo(to) * 0.3), hh = Math.tan(cam.fov * Math.PI / 360) * reach;
    const src = from ? this.muzzle(from) : V(hh * Math.min(cam.aspect, 1.8) * 0.45, -hh * 1.1, -reach).applyMatrix4(cam.matrixWorld);
    const back = src.clone().sub(to).normalize();
    if (a.faceWorld) to.addScaledVector(back, 0.12); // strike the surface, not the spine
    this.bolt.fire(src, to, [1, 0.1, 0.03], T.boltSec);
    this.sparks.burst(to, [1, 0.45, 0.15], Math.round(46 * Math.max(0.5, this.R.q.fx)), 3.4, 0.7, back);
    this.extra.pos = to.clone().addScaledVector(back, 0.5).toArray(); this.extra.k = 2.5 * (0.4 + 0.6 * this.flashK); this.extra.col = [1, 0.25, 0.1];
    if (a.u.uFx) a.u.uFx.value.x = 0.5 * Math.max(0.3, this.flashK);
    if (a.faceWorld) { a.recoil = 1; a.react('pain'); }
    this.impact(); this.kick(0.06, [1, 0.4, 0.2]);
  }
  muzzle(key) { const a = this.actors.get(key); return a?.gun?.root.visible ? a.gun.root.localToWorld(V(0, 0, 0.24)) : this.target(key).add(V(0.1, -0.3, 0)); }
  shootAt(from) { // incoming fire that passes the camera
    const src = this.muzzle(from);
    this.bolt.fire(src, this.R.cam.position.clone().add(V(0.5, 0.1, 0)).addScaledVector(this.plate.fwd, 0.3), [0.2, 0.6, 1], T.boltSec, false);
    this.sparks.burst(src, [0.4, 0.7, 1], 12, 1.5, 0.3);
    this.extra.pos = src.toArray(); this.extra.k = 4 * (0.4 + 0.6 * this.flashK); this.extra.col = [0.4, 0.7, 1];
  }
  async down(key) {
    const a = this.actors.get(key); if (!a) return;
    a.arm = 0; a.closed = true; a.emote('neutral'); a.gaze = null; a.follow = 0; a.still = 1; a.say(null);
    const seated = a.base === 'sit' || a.base === 'chair';
    if (this.instant) { this.remove(key); return; }
    this.slowmo();
    await this.tween(0.5, u => { a.u.uFx.value.y = Math.sin(u * Math.PI) * 0.9; });
    a.u.uFx.value.y = 0;
    const r0 = a.root.rotation.x;
    a.root.rotation.order = 'YXZ';
    if (seated) await this.tween(0.6, u => { a.tilt.lean = 0.5 * u; a.tilt.pitch = -0.6 * u; });
    else await this.tween(0.7, u => { a.root.rotation.x = r0 - 1.45 * u * u; a.root.position.y += 0; });
    this.shake(0.2);
  }
  tv(mode, id = 'tv') { const s = this.screens[id]; if (s) s.material.uniforms.uMode.value = mode; }

  // ---------------------------------------------------------------- vidphone inset
  async caller(who, canvas) {
    this.dropCaller();
    if (!who) return;
    const tok = this.callTok = (this.callTok || 0) + 1, look = LOOKS[who] || {};
    const [d, clips] = await Promise.all([loadCast(look.actor || who), loadClips()]);
    if (tok !== this.callTok) return;
    const a = new Actor(d, clips, this.R.env, { ...look, seed: 0.4 });
    const scene = new THREE.Scene(); scene.add(a.root); a.play('idle', 0); a.emote(look.expr || 'neutral');
    a.snap(); const f = a.faceWorld();
    const cam = new THREE.PerspectiveCamera(24, canvas.width / canvas.height, 0.1, 10);
    cam.position.set(f.x + 0.08, f.y + 0.02, f.z + 1.05); cam.lookAt(f.x, f.y - 0.05, f.z); a.gaze = cam.position.clone(); a.snap();
    this.callRT ||= new THREE.WebGLRenderTarget(canvas.width, canvas.height);
    this.callPx ||= new Uint8Array(canvas.width * canvas.height * 4);
    const ctx = canvas.getContext('2d');
    this.call = { a, scene, cam, ctx, img: ctx.createImageData(canvas.width, canvas.height), who, acc: 1 };
  }
  dropCaller() { this.callTok = (this.callTok || 0) + 1; if (this.call) { this.call.a.dispose(); this.call = null; } }
  drawCaller(dt) {
    const c = this.call; if (!c) return;
    c.a.update(dt); c.acc += dt; if (c.acc < 1 / 15) return; c.acc = 0;
    const R = this.R, keepL = R.lights, sh = R.env.u.uSH.value.map(v => v.clone()), fog = R.env.u.uFog.value.w, shOn = R.env.u.uShP.value.w;
    R.setLights([{ dir: [-0.7, 0.5, 1], col: [1, 0.95, 0.9], k: 1.9 }, { dir: [1, 0.4, -0.6], col: [0.5, 0.8, 1], k: 1.6 }]);
    R.setAmbient([0.13, 0.14, 0.16], [0.06, 0.06, 0.06]); R.env.u.uFog.value.w = 0; R.env.u.uShP.value.w = 0;
    R.r.setRenderTarget(this.callRT); R.r.setClearColor(0x1c2a2c, 1); R.r.clear(); R.r.render(c.scene, c.cam);
    const { width: w, height: h } = this.callRT; R.r.readRenderTargetPixels(this.callRT, 0, 0, w, h, this.callPx); R.r.setRenderTarget(null);
    R.setLights(keepL); sh.forEach((v, i) => R.env.u.uSH.value[i].copy(v)); R.env.u.uFog.value.w = fog; R.env.u.uShP.value.w = shOn;
    if (!this.lut) this.lut = Uint8Array.from({ length: 256 }, (_, i) => { const x = i / 255 * 1.25; return 255 * Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)) ** (1 / 2.2); });
    const src = this.callPx, dst = c.img.data, L = this.lut;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 4, o = (y * w + x) * 4; dst[o] = L[src[i]] * 0.85; dst[o + 1] = L[src[i + 1]]; dst[o + 2] = L[src[i + 2]]; dst[o + 3] = 255; }
    c.ctx.putImageData(c.img, 0, 0);
  }

  // ---------------------------------------------------------------- frame
  update(rawDt) {
    for (const w of this.waits) w.t -= rawDt;
    if (this.waits.some(w => w.t <= 0)) { const done = this.waits.filter(w => w.t <= 0); this.waits = this.waits.filter(w => w.t > 0); done.forEach(w => w.r()); }
    let dt = rawDt;
    if (this.stop > 0) { this.stop -= rawDt; dt = 0; }
    else if (this.slow > 0) { this.slow -= rawDt; dt *= T.slowMoScale; }
    this.t += dt;
    if (this.tweens.length) {
      const run = this.tweens; this.tweens = [];
      for (const tw of run) { tw.t += dt; const u = Math.min(1, tw.t / tw.d); tw.fn(u); if (u >= 1) tw.r(); else this.tweens.push(tw); }
    }
    this.fade = this.fadeTo > this.fade ? Math.min(this.fadeTo, this.fade + rawDt * this.fadeRate) : Math.max(this.fadeTo, this.fade - rawDt * this.fadeRate);
    this.flash = damp(this.flash, 0, T.flashDecayPerSec, rawDt);
    for (const k in this.grade) this.grade[k] = this.instant ? this.gradeTo[k] : damp(this.grade[k], this.gradeTo[k], 3, rawDt);

    if (this.custom) this.custom.update(dt, rawDt);
    else if (this.plate) {
      for (const a of this.actors.values()) { if (a.clip === 'talk' && !a.speaking) a.play(a.base, 0.8); a.update(dt); if (a.arm > 0 || a.gun) this.arm(a); }
      for (const m of this.models.values()) m.update(dt);
      this.rig.update(rawDt);
      const blobs = this.plate.u.uBlob.value; let i = 0;
      for (const a of [...this.actors.values(), ...this.models.values()]) {
        if (i >= MAX_BLOBS) break; if (!a.root.visible || a.noBlob) continue;
        const p = a.root.position; blobs[i++].set(p.x, p.y, p.z, a.faceWorld ? 0.55 : Math.max(0.15, a.len * 0.6 * a.root.scale.x));
      }
      for (; i < MAX_BLOBS; i++) blobs[i].w = 0;
      for (const g of this.glows) {
        let k = g.k * 0.5; const t = this.t + g.p[0];
        if (g.f === 1) k *= (Math.sin(t * 13) + Math.sin(t * 7.3) + Math.sin(t * 1.1) > 1.9 ? 0.2 : 1) * (0.9 + 0.1 * Math.sin(t * 30));
        if (g.f >= 2) k *= Math.max(0, Math.sin(t * 5 + g.f * Math.PI)) * (0.3 + 0.7 * this.flashK) * 1.6;
        g.m.material.uniforms.uK.value = k;
      }
      const A = this.post.atmos;
      if (A) {
        this.lamps.forEach(({ i }, j) => { const g = this.glows[i]; A.u.uVolC.value[j].set(...g.col).multiplyScalar(g.m.material.uniforms.uK.value * 2); });
        const e = this.extra; A.lamp(3, e.pos, e.k ? 3 : 0, e.col.map(c => c * e.k * 0.8));
        // close shots keep faces clear of the haze
        if (this.shaftC) A.u.uShaftC.value.copy(this.shaftC).multiplyScalar(1 - 0.6 * Math.min(1, this.grade.dof));
        if (this.sunAt) A.sun(this.sunAt, this.R.cam, this.cfg.sun[1] * (this.airK ?? 1), Math.min(this.plate.m.far * 0.8, 150));
      }
      for (const s of Object.values(this.screens)) s.material.uniforms.uT.value = this.t;
      if (this.beamOn) this.beam.set(this.beamFrom, this.beamOn.eyeWorld(0), 0.16 * this.beamOn.beam);
      this.dust.u.uC.value.copy(this.R.cam.position).addScaledVector(this.plate.fwd, Math.min(this.rig.dist, 5));
    }
    if (this.extra) {
      const e = this.extra; e.k = e.k < 0.01 ? 0 : damp(e.k, 0, 10, rawDt);
      if (this.plate) { this.plate.u.uPool.value.set(...e.pos, e.k ? 3 : 0); this.plate.u.uPoolC.value.set(...e.col).multiplyScalar(e.k * 1.5); }
    }
    this.bolt.update(rawDt);
    this.sparks.update(dt || rawDt * 0.3, this.R.cam.position); this.callDt = (this.callDt || 0) + dt;
    const px = this.R.h / (2 * Math.tan(THREE.MathUtils.degToRad(this.R.cam.fov) / 2));
    this.dust.u.uT.value = this.t; this.dust.u.uPx.value = px;
  }
  render() {
    const u = this.post.u, g = this.grade;
    u.uFade.value = this.fade; u.uFlash.value = this.flash; u.uExp.value = g.exp; u.uSat.value = g.sat; u.uMono.value = g.mono; u.uWarp.value = g.warp; u.uVig.value = g.vig; u.uScan.value = g.scan;
    Object.assign(this.post.dof, { focus: this.rig.focusDist || 4, amount: g.dof, range: 0.12 });
    if (this.plate) { const on = !!this.post.dofRT && this.R.hdrOK && g.dof > 0.01 && !this.custom; this.plate.u.uSoft.value.set(this.post.dof.focus, g.dof, 0.12, on ? 1 : this.R.hdrOK ? 0 : -1); }
    if (this.call) { this.drawCaller(this.callDt); } this.callDt = 0;
    this.R.render(this.t);
  }
}

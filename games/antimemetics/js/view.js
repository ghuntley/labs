// Draws a scene: people, creatures, effects and the camera that films them.
import * as THREE from './gfx/three.js';
import { Renderer } from './gfx/renderer.js';
import { loadCommon, loadSurfs, TEX } from './gfx/mats.js';
import { loadTex } from './gfx/assets.js';
import { loadModels, model, MODELS } from './gfx/models.js';
import { BOUNDS } from './gfx/modelindex.js';
import { Actor, loadBody, loadClips, trimBodies, LIB, turn, grip, arm, setRot } from './gfx/actors.js';
import { Fx } from './gfx/fx.js';
import { Contact } from './gfx/contact.js';
import { GUNS, mountGun, dropGun, holdGun, muzzle, aimGun } from './gfx/guns.js';
import { buildSet } from './world/sets.js';
import { Walker, Spider, heave } from './world/beasts.js';
import { along } from './beats.js';
import { walk } from './campaign.js';
import { bodyOf, EMO } from './cast.js';
import { isVoice } from './sim.js';
import { T, FEEL } from './tuning.js';
import { clamp, lerp, damp, dampAngle, wrap, rng } from './util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V3(), _b = V3(), _c = V3(), _m = new THREE.Matrix4();
const DOWN = new Set(['fall', 'pinned', 'lie']);
const GOLD = 0xffc860;
const INTENSE = new Set(['furious', 'angry', 'grieving', 'desperate', 'menacing', 'tender', 'afraid', 'pleading', 'whisper', 'panicked', 'determined', 'shouting']);

export function castOf(scene, L) {
  const ids = new Set([scene.who, ...(scene.o.cast || []).map(c => c.split('@')[0]), ...Object.keys(L.cast)]);
  walk(scene.beats, b => { if (b.c === 'enter') ids.add(b.a[0]); if (b.by && b.by !== 'crowd' && b.by !== 'giant') ids.add(b.by); if (b.foes && b.foes !== 'growth') ids.add(b.foes); if (b.by === 'crowd') ['civm', 'civf', 'tux'].forEach(i => ids.add(i)); });
  return [...new Set([...[...ids].map(i => bodyOf(i, scene)), ...L.extras.map(e => e.body)])].filter(Boolean);
}
function modelsOf(scene) {
  const m = new Set(['hand']);
  if (scene.o.germs) m.add('germ');
  walk(scene.beats, b => { if (b.foes === 'growth') m.add('growth'); });
  if (scene.o.form === 'giant') m.add('walker'); if (scene.o.form === 'germ') m.add('germfree'); if (scene.set === 'museum') m.add('bicycle');
  return [...m];
}

function wield(a, w) {
  a.drop('R'); dropGun(a); a.wielding = w; a.prop = null; if (!w || !MODELS[w]) return;
  const m = model(w, 0x808080, { shadow: false });
  if (GUNS[w]) mountGun(a, w, m);
  else if (w === 'drives') { const g = a.hold(m, 'R'); m.position.y = -0.25; }
  else a.hold(m, 'R', { rot: [0, Math.PI / 2, 0] });
  a.prop = m;
}
const fire = a => { if (a?.gun) a.gun.kick = 1; };

export class View {
  constructor(canvas, level) {
    this.R = canvas.cam ? canvas : new Renderer(canvas, level);
    this.opts = { shake: 1, flash: 1, motion: 1 };
    this.camPos = V3(); this.camLook = V3(); this.fov = 50; this.yaw = 0; this.pitch = 0.12; this.zoom = 1;
    this.trauma = 0; this.fade = 1; this.fadeCol = new THREE.Color(0); this.gen = 0; this.lights = []; this.peers = []; this.peerV = new Map();
    this.reset();
  }
  reset() {
    Object.assign(this, { trauma: 0, hurtV: 0, flashV: 0, glitch: 0, wipeV: 0, wipeT: 0, lids: 0, white: 0, black: 0, edge: 0, edgeCol: new THREE.Color(1, 0, 0), thermal: 0, thermalT: 0, mono: 0, spiral: 0, dof: 0, focusD: 5, shot: null, shotN: 0, lastWho: '', snap: true, time: 0, glintT: 0, stopLook: 0, kick: 0, blackT: 0, monoT: 0, lidsK: 0, wipeHold: 0, preyDie: false, walked: false, lastVoice: null, forceShot: null, lookNext: null, burst: 0, piv: null });
    this.rand = rng(17); this.flyers = []; this.later = [];
  }
  async load() { await Promise.all([loadCommon(), loadClips(), loadModels(['hand']), loadTex('mat/earth.webp', { max: 1024 }).then(t => { TEX.earth = t; })]); this.fx = new Fx(this.R.scene, this.R.q.fx); this.contact = new Contact(this.R.scene); }
  setQuality(q) { this.R.setQuality(q); this.fx.dispose(); this.fx.group.removeFromParent(); this.fx = new Fx(this.R.scene, this.R.q.fx); }
  resize(w, h, dpr) { this.w = w; this.h = h; this.R.resize(w, h, dpr); }
  preload(scene) { const S = buildSet(scene); return Promise.all([loadModels([...S.props.map(p => p.name), ...S.need, ...modelsOf(scene)]), loadSurfs(S.k.need), ...castOf(scene, S.L).map(loadBody)]); }

  async enter(scene) {
    const gen = ++this.gen, S = buildSet(scene, this.R), cast = castOf(scene, S.L);
    await Promise.all([loadModels([...S.props.map(p => p.name), ...S.need, ...modelsOf(scene)]), loadSurfs(S.k.need), ...cast.map(loadBody)]);
    if (gen !== this.gen) return null;
    this.clear();
    await S.finish();
    trimBodies(new Set(cast), this.R.q.detail ? 16 : 10);
    this.S = S; this.scene = scene; this.reset();
    this.actors = new Map(); this.root = new THREE.Group(); S.group.add(this.root);
    this.extras = S.L.extras.filter((e, i) => this.R.q.crowd >= 0.8 || i % 2 === 0 || e.layer || e.shade || e.until).map((e, i) => {
      const a = new Actor(e.body, { seed: i * 1.37, shadow: !!this.R.q.detail && i < 8, idle: e.clip && e.clip !== 'lie' ? e.clip : undefined, ghost: e.ghost, tint: e.tint });
      a.root.position.set(e.x, e.y, e.z); a.root.rotation.y = e.a; a.e = e; a.i = i;
      if (e.clip === 'lie') { a.setPose('lie', 0); a.update(0); }
      if (e.shade) { a.u.uTint.value.setScalar(0); a.mat.color.setScalar(0); a.mat.envMapIntensity = 0; a.u.uFx.value.y = 0; }
      this.root.add(a.root); return a;
    });
    this.fx.smokeTint.setScalar(S.night || S.inside ? 0.15 : 0.6);
    this.key = { x: 0, y: 0, z: 0, c: new THREE.Color(S.M.sun).lerp(new THREE.Color(1, 1, 1), 0.5), r: 6, k: 1, p: 0, quiet: true };
    this.sunL = { x: 0, y: 0, z: 0, c: new THREE.Color(GOLD), r: 5, k: 1, p: 0, quiet: true };
    this.R.time = 10; this.R.torch.visible = !!scene.o.torch; this.R.torch.intensity = scene.o.torch ? 60 : 0;
    // boxes that can stand between a camera and its subject
    this.blocks = [];
    for (const p of S.props) {
      const b = BOUNDS[p.name], s = p.s, h = (b[4] - b[1]) * s; if (p.layer || p.rx || p.rz || h < 0.3 || h > 6 || (b[3] - b[0]) * s > 8) continue;
      const cx = (b[0] + b[3]) / 2 * s, cz = (b[2] + b[5]) / 2 * s, c = Math.cos(p.ry), n = Math.sin(p.ry);
      this.blocks.push({ x: p.x + cx * c + cz * n, z: p.z - cx * n + cz * c, c, n, hw: (b[3] - b[0]) / 2 * s, hd: (b[5] - b[2]) / 2 * s, y0: p.y + b[1] * s, y1: p.y + b[4] * s });
    }
    this.glint = V3(); this.form = null; this.avatar = null; this.things = []; this.beatV = null;
    const far = S.L.scale > 1 ? 12000 : S.inside && S.mood !== 'office' ? 600 : 6000;
    this.R.cam.near = S.L.scale > 1 ? 2 : 0.08; this.R.cam.far = far; this.R.cam.updateProjectionMatrix();
    return S;
  }
  bind(g) {
    this.g = g; this.yaw = g.p.a; this.pitch = 0.12;
    this.syncCast();
  }
  // Bring the set up to date after resuming partway through.
  restore() {
    const g = this.g, S = this.S; this.yaw = g.p.a;
    for (const n of g.shown) S.show(n, true, true);
    if (g.revealed) S.show('reveal', true, true);
    if (g.dose > 0) S.show('hidden', true, true);
    for (const b of g.scene.beats.slice(0, g.from)) if (b.c) S.onCmd?.(b.c, b.a);
    if (g.dark) this.black = 1;
    this.syncCast(); this.cut();
  }
  clear() {
    if (this.actors) for (const a of this.actors.values()) a.dispose();
    for (const a of this.extras || []) a.dispose();
    for (const v of this.peerV.values()) v.dispose(); this.peerV.clear();
    if (this.S) { this.S.dispose(); this.S = null; }
    this.actors = null; this.extras = []; this.fx?.clear(); if (this.contact) { this.contact.begin(); this.contact.end(); } this.g = null; this.cine = null;
  }
  shake(a) { if (FEEL.shake) this.trauma = Math.min(1, this.trauma + a); }
  flash(a, c = 0xffffff) { this.flashV = Math.max(this.flashV, a); this.R.post.grade.uFlashCol.value.set(c); }
  pulse(c, a = 0.5) { this.edgeCol.set(c); this.edge = Math.max(this.edge, a); }
  after(s, f) { this.later.push({ t: s, f }); }

  // ---------------------------------------------------------------- people
  actor(c) {
    let a = this.actors.get(c.id); if (a) return a;
    const body = bodyOf(c.id, this.scene); if (!body || !LIB.bodies.has(body)) return null;
    a = new Actor(body, { seed: this.actors.size * 1.9, light: this.scene.o.form === 'fly' ? 1.2 : 0 });
    a.c = c; a.idle0 = a.base; a.poseNow = ''; a.emo = null;
    if (this.scene.o.germs) { const gm = model('germ', 0x808080, { shadow: false }), J = a.def.J, E = a.def.eye; gm.scale.setScalar(clamp((a.def.top - E[1]) / 0.104, 1, 1.2)); gm.scale.z *= 1.06; a.attach(gm, 'head', [0, E[1] - J[16], E[2] - J[17]]); }
    if (this.scene.o.form === 'fly') a.setPose('fly', 0);
    this.root.add(a.root); this.actors.set(c.id, a); return a;
  }
  syncCast() { for (const c of this.g.people) this.actor(c); }
  head(c, out = V3()) {
    const a = this.actors.get(c.id);
    if (a && a.root.visible && a.posed) { a.bone('head').getWorldPosition(out); out.y += 0.08; return out; }
    return out.set(c.x, c.y + (DOWN.has(c.pose) ? 0.3 : c.pose === 'sit' ? 1.25 : 1.6), c.z);
  }
  setPose(a, pose, now) {
    if (a.poseNow === pose) return;
    const was = a.poseNow; a.poseNow = pose; a.over = null; a.mod = null;
    if (a.pose && this.g.form !== 'fly') a.setPose(null, 0.2);
    if (DOWN.has(was)) { a.stop(0.2); if (!now && !pose) a.play('getup', { dur: 1 }); }
    switch (pose) {
      case 'sit': a.set('sit', now ? 0 : 0.4); break;
      case 'aim': a.set(a.idle0, 0.2); break;
      case 'fall': a.play('death', { hold: true, from: now ? 2.4 : 0.3, speed: 1.3, fade: now ? 0 : 0.1 }); break;
      case 'pinned': a.play('knock', { hold: true, from: now ? 0.83 : 0, fade: now ? 0 : 0.1 }); break;
      case 'lie': a.play('knock', { hold: true, from: now ? 0.83 : 0, speed: 0.6, fade: now ? 0 : 0.2 }); break;
      case 'puppet': a.setPose('puppet', 0.6); break;
      case 'attack': a.set('dazed', 0.2); break;
      case 'kneel': a.set('kneel', 0.3); a.mod = (P, A) => { const k = Math.sin(A.t * 11) * 0.08; turn(P, 'spine', 1, 0, 0, 0.3 + k); }; break;
      case 'crouch': a.set('crouch', 0.25); a.gait = 'sneak'; break;
      case 'crossed': a.set('crossed', 0.3); break;
      default: a.set(a.idle0, 0.3);
    }
    if (pose !== 'crouch') a.gait = null;
  }
  updateActor(a, dt) {
    const c = a.c, g = this.g;
    a.root.visible = !c.gone && !(c.me && this.hideMe);
    if (!a.root.visible) return;
    this.setPose(a, c.pose, !a.posed);
    if ((a.wielding || null) !== (c.hold || null)) wield(a, c.hold || null);
    let y = c.y;
    if (this.S.L.boat && !(c.me && g.form === 'swim')) y += this.S.carry || 0;
    if (c.pose === 'puppet') { c.liftY = damp(c.liftY || 0, 0.9, 1.5, dt); y += c.liftY; }
    a.root.position.set(c.x, y, c.z);
    a.root.rotation.y = a.posed && !this.snap ? dampAngle(a.root.rotation.y, c.a, c.me ? 20 : 10, dt) : c.a;
    a.speed = c.speed;
    // ghosting
    const gh = c.ghost ? 0.45 + Math.sin(this.time * 3) * 0.1 : 0;
    if (gh && !a.mat.transparent) { a.mat.transparent = true; a.mat.needsUpdate = true; }
    a.u.uFx.value.y = gh;
    // speech and attention
    const L = g.line, speaking = L && L.b.w === c.id && !L.thought;
    a.talkT = speaking ? 1 : 0; a.jaw = speaking && this.voiceLevel ? this.voiceLevel() : -1;
    const free = !c.pose || c.pose === 'sit';
    if (free && !c.driven) {
      const E = speaking ? EMO[L.b.e] || ['talk', 0, 0] : null;
      if (c.pose === 'sit') a.set(speaking && !a.def.female ? 'sitTalk' : 'sit', 0.4);
      else if (!a.act || a.act.upper) {
        let clip = E ? E[0] : L || g.beat?.mode === 'menu' ? (a.def.female ? 'idleF' : 'listen') : a.idle0;
        if (a.def.female && (clip === 'talk' || clip === 'talk2')) clip = 'talkF';
        a.set(clip, 0.45);
      }
      a.pitchT = E ? E[1] * 0.6 : 0; a.tiltT = E ? E[2] * 0.7 : 0;
    } else { a.pitchT = 0; a.tiltT = 0; if (c.pose === 'aim') a.set(a.idle0, 0.3); }
    let at = null;
    if (!c.driven && c.speed < 0.5 && !DOWN.has(c.pose)) {
      if (L && !c.me && !speaking && g.cast[L.b.w] && !g.cast[L.b.w].gone) at = g.cast[L.b.w];
      else if (c.me) at = (L && g.cast[L.b.w] && !g.cast[L.b.w].me ? g.cast[L.b.w] : null) || (L || g.beat?.mode === 'menu' ? (g.partner && !g.partner.gone ? g.partner : g.focus && { x: g.focus.x, z: g.focus.z, y: g.focus.fy }) : g.beat?.near && { x: g.beat.near.x, z: g.beat.near.z, y: g.beat.near.fy });
      else at = g.p;
    }
    if (at) { const d = wrap(Math.atan2(at.x - c.x, at.z - c.z) - a.root.rotation.y); a.lookT = Math.abs(d) < 2.2 ? d : 0; if (at.y !== undefined && Math.abs(at.y - c.y) > 0.5 && !speaking) a.pitchT = clamp(-Math.atan2(at.y - c.y, Math.hypot(at.x - c.x, at.z - c.z)), -0.4, 0.4); }
    else a.lookT = 0;
    if (!a.posed) a.fade = 1;
    if (a.gun) {
      const G = a.gun, B = g.beat, t = c.me ? (B?.tgt || (g.partner && !g.partner.gone ? g.partner : g.nearestPerson())) : g.p;
      G.aim = c.pose === 'aim' || (c.me && (B?.k === 'shoot' || B?.k === 'act' && (B.kind === 'shoot' || B.kind === 'ray')));
      if (G.aim && t) { const q = t.who || t.id ? this.head(t.who || t, _b) : _b.set(t.x, (t.fy || 0) + (t.y ?? 1.3), t.z); aimGun(a, q.x, q.y, q.z); } else G.yawT = G.pitchT = 0;
    }
    a.update(dt);
    if (a.gun) holdGun(a, dt, !a.act && (!c.pose || c.pose === 'aim' || c.pose === 'sit') && !a.pose);
    if (!a.posed) { a.posed = true; a.root.updateMatrixWorld(true); }
  }
  updateExtras(dt) {
    const g = this.g; this.frame = (this.frame || 0) + 1;
    for (const a of this.extras) {
      const e = a.e; let vis = true;
      if (e.layer) vis = g.shown.has(e.layer) || (e.layer === 'reveal' && g.revealed);
      if (e.until && g.form === e.until) vis = false;
      const d = a.root.position.distanceTo(this.camPos);
      a.root.visible = vis && d > 0.8 && d < 120;
      if (!a.root.visible || e.clip === 'lie') continue;
      if (e.orch) {
        const unc = g.shown.has('uncanny');
        if (unc && !a.unc) { a.unc = true; a.set(a.idle0, 0.3); a.u.uTint.value.setRGB(0.75, 0.8, 0.85); }
        if (unc) { a.root.rotation.y = dampAngle(a.root.rotation.y, Math.atan2(g.p.x - e.x, g.p.z - e.z), 3, dt); a.tiltT = 0.3 * (a.i % 2 ? 1 : -1); }
        else a.mod = g.shown.has('playing') ? (P, A) => { turn(P, 'chest', 1, 0, 0, Math.sin(A.t * 3 + a.i) * 0.06); turn(P, 'uaR', 0, 0, 1, 0.5 + Math.sin(A.t * 6 + a.i) * 0.25); } : null;
      }
      if (e.gait) { a.gait = e.gait; const dx = g.p.x - a.root.position.x, dz = g.p.z - a.root.position.z, l = Math.hypot(dx, dz); a.speed = l > 1.3 ? 0.5 : 0; if (a.speed) { a.root.position.x += dx / l * 0.5 * dt; a.root.position.z += dz / l * 0.5 * dt; } }
      if (e.layer === 'crowd') { a.gait = 'shamble'; a.speed = 0.8; if (a.root.position.z < g.p.z - 2) a.root.position.z += dt * 0.8; else a.speed = 0; }
      a.acc += dt; const every = d < 12 ? 1 : 3;
      if ((this.frame + a.i) % every === 0 || this.snap) { a.update(Math.min(a.acc, 0.3)); a.acc = 0; }
    }
  }

  // ---------------------------------------------------------------- other shapes the player takes
  updateForm(dt) {
    const g = this.g, p = g.p, B = g.beat;
    if (g.form !== this.form) {
      if (this.avatar) { this.avatar.root.removeFromParent(); this.avatar = null; }
      const me = this.actors.get(p.id); if (me) { this.root.add(me.root); me.setPose(g.form === 'fly' ? 'fly' : null, 0); me.ik = null; }
      this.form = g.form; this.hideMe = false;
      if (g.form === 'germ') { const m = model('germfree', 0x808080, { own: true }); m.userData.mat.userData.u.uGlow.value.w = 1.5; this.avatar = { root: m, update: (dt, v) => { this.gph = (this.gph || 0) + dt * (2 + v * 5); m.scale.set(1.3 + Math.sin(this.gph) * 0.08, 1.3, 1.3 - Math.sin(this.gph) * 0.08); } }; this.hideMe = true; this.thermalT = 0.55; }
      else this.thermalT = Math.min(this.thermalT, 0);
      if (g.form === 'giant') { this.avatar = new Walker(2.2, 0x6e6a62); this.hideMe = true; }
      if (g.form === 'drive') { const m = model('limo'); this.avatar = { root: m, update: (dt, v) => { for (const n in m.userData.parts) if (n[0] === 'w') m.userData.parts[n].rotation.x += v * dt / 0.35; m.rotation.z = -(B?.steer || 0) * 0.04; } }; this.hideMe = true; }
      if (g.form === 'ride' && me) {
        const r = new THREE.Group(), m = model('bicycle', 0x203040); r.add(m); r.add(me.root); me.setPose('ride', 0); me.pa.ph = 0;
        me.root.position.set(0, 1.0 - me.def.leg, -0.2); me.root.rotation.y = 0; me.ikTo('L', 0.26, 1.0 - me.root.position.y, 0.48); me.ikTo('R', -0.26, 1.0 - me.root.position.y, 0.48);
        this.avatar = { root: r, rider: me, update: (dt, v) => { me.pa.ph += dt * v * 2; r.rotation.z = -(B?.tilt || 0) * 0.35 - (B?.fell !== undefined ? (B.side || 1) * Math.min(1.3, B.fell * 3) : 0); me.update(dt); me.posed = true; } };
      }
      if (g.form === 'swim' && me) { me.stop(0); me.poseNow = ''; me.over = null; me.setPose('swim', 0); }
      if (this.avatar) this.root.add(this.avatar.root);
    }
    const A = this.avatar;
    if (A) {
      A.root.position.set(p.x, p.y, p.z); A.root.rotation.order = 'YXZ';
      A.root.rotation.y = this.snap ? p.a : dampAngle(A.root.rotation.y, p.a - (B?.steer || 0) * 0.12, 8, dt);
      A.update(dt, g.form === 'giant' ? (p.speed > 1 ? 0.6 : 0) : p.speed);
    }
    const me = this.actors.get(p.id);
    if (me && g.form === 'swim') { me.root.position.y = p.y - 0.75; me.pa.ph = (me.pa.ph || 0) + dt * (2 + p.speed * 1.5); if (p.speed > 1 && this.rand() < dt * 8) this.fx.puff(p.x, 0, p.z, 1, { col: 0xc8d4dc, size: 0.3, life: 0.8, a: 0.4 }); }
    if (me && g.form === 'fly') {
      me.pa.burst = damp(me.pa.burst || 0, (this.burst || 0), 5, dt); this.burst = Math.max(0, (this.burst || 0) - dt);
      me.root.rotation.z = -(B?.vx || 0) * 0.02; me.root.position.y = p.y - 1;
      this.fx.sprite(p.x, p.y, p.z, 3, GOLD, 0.8);
      for (let i = 0; i < 2; i++) this.fx.emit({ x: p.x + this.rand.range(-0.4, 0.4), y: p.y + this.rand.range(-0.4, 0.4), z: p.z + 0.5, life: 0.8, size: 0.25, grow: 0, col: GOLD, gain: 3 });
    }
  }

  // ---------------------------------------------------------------- events
  handle(e) {
    const g = this.g, S = this.S, fx = this.fx; if (!g) return;
    const me = this.actors.get(g.p.id), act = c => c && this.actors.get(c.id);
    switch (e.type) {
      case 'cmd': this.command(e.c, e.a); break;
      case 'resumed': this.restore(); break;
      case 'line': this.direct(e.b); break;
      case 'beat': this.syncCast(); if (!e.back) this.enterBeat(e.beat); else { this.shot = this.beatShot(e.beat); this.cut(); } break;
      case 'beatEnd': {
        const s = this.shot, V = this.beatV; this.leaveBeat(e.beat);
        // linger on what was just finished instead of dropping behind the player for a moment
        if (s && !this.shot && e.beat.mode === 'aim' && g.wait > 0) { this.shot = s; s.linger = true; if (e.beat.k === 'link' && V?.frame) s.links = e.beat.links.map(([i, j]) => [i, j].map(n => { const m = e.beat.motes[n], F = V.frame; return F.c.clone().addScaledVector(F.r, m.x * F.w).addScaledVector(F.u, m.y * F.h); })); }
        break;
      }
      case 'retry': this.leaveBeat(this.beatV?.B); for (const a of this.actors.values()) { a.stop(0); a.poseNow = '?'; a.posed = false; } this.cut(); break;
      case 'cut': this.cut(); this.yaw = g.p.a; break;
      case 'intro': { const c = S.L.cams.open; this.shot = { p: V3(...c.p), l: V3(...c.l), fov: c.fov, push: 0.12, t: 0 }; this.cut(); break; }
      case 'skipped': for (const n of g.shown) S.show(n, true, true); if (g.revealed) S.show('reveal', true, true); this.wipeT = 0; this.white = 0; if (g.dark) this.black = 1; break;
      case 'use': {
        S.onUse?.(e.t.at);
        if (me && !g.seated && !e.t.who && g.form === 'foot') me.play(e.t.y < 0.6 ? 'pickup' : 'interact', { dur: 0.9, upper: e.t.y >= 0.6 });
        this.shot = this.insert(e.t); this.cut(); break;
      }
      case 'dose': this.pulse(0x40ff90, 0.6); if (me && !g.seated) me.play('drink', { dur: 1, upper: true }); S.show('hidden', true); break;
      case 'doseEnd': S.show('hidden', false); break;
      case 'amnestic': this.doWipe(); if (me) me.play('drink', { dur: 1, upper: true }); break;
      case 'forgot': this.wipeV = Math.max(this.wipeV, 0.25); break;
      case 'glimpse': this.pulse(0x8090ff, 0.25); break;
      case 'act': this.doAct(e, me, act(e.tgt.who)); break;
      case 'miss': this.shake(0.3); this.hurtV = 0.5; { const o = act(e.tgt.who); o?.play('jab', { dur: 0.5 }); } break;
      case 'qte': this.kick = 1; break;
      case 'swing': me?.play(e.kind === 'axe' ? ['chop', 'cutA', 'cutD'][e.n] : ['jab', 'cross', 'hook'][e.n], { hit: T.strikeHitS, dur: 0.45 }); break;
      case 'hit': { const f = e.f; this.shake(e.heavy ? 0.35 : 0.2); const o = act(f.who); if (o) { o.play(e.heavy ? 'stagger' : 'hit', { dur: 0.4 }); o.flash = 0.4; fx.sparks(f.x, f.y + 1.3, f.z, 8, 0xffa040, 4); } else { fx.puff(f.x, f.y + 1.2, f.z + 0.3, 4, { col: 0x6a4a44, size: 0.4, life: 0.6 }); f.kick = 1; } break; }
      case 'kill': this.shake(0.5); if (e.f.who) act(e.f.who)?.play('death', { hold: true, from: 0.4, speed: 1.4 }); else fx.puff(e.f.x, e.f.y + 1, e.f.z, 10, { col: 0x5a4a44, size: 0.7 }); break;
      case 'wind': if (e.f.who) act(e.f.who)?.play('cross', { hit: e.f.wind }); break;
      case 'dodge': me?.play('roll', { dur: 0.5 }); break;
      case 'perfect': this.pulse(0x80c0ff, 0.3); break;
      case 'hurt': this.hurtV = 1; this.shake(0.5); if (me && g.form === 'foot') me.play('hit2', { dur: 0.35 }); if (e.o) { fx.sparks(g.p.x, 1, g.p.z - 3, 30, 0xffa040, 12); fx.puff(g.p.x, 1, g.p.z - 3, 6, { size: 1.5 }); } break;
      case 'fail': this.hurtV = 1; this.shake(0.6); break;
      case 'shot': {
        fire(me); const q = this.aimPoint(g.beat || this.beatV?.B, e.m ? e.m.x : e.x, e.m ? e.m.y : e.y), h = muzzle(me) || this.head(g.p).add(V3(0, -0.2, 0));
        fx.emit({ x: h.x, y: h.y, z: h.z, life: 0.08, size: 0.5, col: 0xffb060, gain: 6 }); fx.light(h.x, h.y, h.z, 0xffb060, 8, 30, 0.1); this.shake(0.15);
        if (e.hit) fx.sparks(q.x, q.y, q.z, 16, 0xff6040, 6); break;
      }
      case 'mote': { const q = this.aimPoint(this.beatV?.B, e.m.x, e.m.y); if (e.empty) fx.puff(q.x, q.y, q.z, 4, { col: 0x555555, size: 0.15 }); else { fx.ring(q.x, q.y, q.z, 0.4, GOLD, 0.5); for (let i = 0; i < 14; i++) fx.emit({ x: q.x, y: q.y, z: q.z, vx: this.rand.range(-1, 1), vy: this.rand.range(-1, 1), vz: this.rand.range(-1, 1), life: 0.8, size: 0.03, col: GOLD, gain: 4, drag: 2 }); } break; }
      case 'link': { const q = this.aimPoint(this.beatV?.B, e.m.x, e.m.y); fx.ring(q.x, q.y, q.z, 0.6, 0x50ff90, 0.5); break; }
      case 'fed': this.glintT = 2; this.pulse(GOLD, 0.3); fx.ring(this.glint.x, this.glint.y, this.glint.z, 0.5, GOLD, 0.6); break;
      case 'strain': this.hurtV = 0.6; this.shake(0.2); break;
      case 'glare': this.flash(0.25, 0xffe0c0); break;
      case 'warn': this.pulse(0xff4020, 0.25); break;
      case 'crash': if (this.beatV) this.beatV.B.side = e.side; this.shake(0.5); fx.puff(g.p.x, 0.2, g.p.z, 8); break;
      case 'wobble': this.shake(0.2); break;
      case 'orb': { const x = e.o.x, y = e.o.y, z = -e.o.s; this.burst = 1; fx.ring(x, y, z, 14, e.kind === 'burn' ? 0xffffff : GOLD, 0.7); for (let i = 0; i < 40; i++) fx.emit({ x, y, z, vx: this.rand.range(-20, 20), vy: this.rand.range(-20, 20), vz: this.rand.range(-20, 20), life: 1.2, size: 0.8, grow: 0, col: e.kind === 'burn' ? 0xffe0a0 : GOLD, gain: 4, drag: 2 }); if (e.kind === 'burn') { this.flash(0.3, 0xffe0b0); this.shake(0.4); } break; }
      case 'loop': this.doWipe(0.6); break;
      case 'right': this.pulse(0x60ffa0, 0.2); break;
      case 'wrong': this.pulse(0xff4020, 0.25); break;
      case 'aid': this.pulse(0x60c0ff, 0.4); break;
      case 'form': this.cut(); break;
      case 'noteHit': this.bow = 1; break;
    }
  }
  doWipe(k = 1) { this.wipeT = k; this.wipeHold = 0.5 * k; }
  command(c, [x, y]) {
    const g = this.g, S = this.S, fx = this.fx, a = this.actors.get(x);
    S.onCmd?.(c, [x, y]);
    switch (c) {
      case 'enter': this.syncCast(); { const n = this.actors.get(x); if (n) { n.posed = false; n.stop(0); n.poseNow = ''; n.setPose(null, 0); } } break;
      case 'anim':
        if (!a) break;
        if (x && y === 'pat') a.play('shrug', { dur: 1.4 });
        if (y === 'lookaround') { a.play('no', { dur: 2 }); }
        if (y === 'whisper') a.play('interact', { dur: 1.6, upper: true });
        if (y === 'attack') a.play('claw', { dur: 1.2 });
        if (y === 'fall') this.after(0.8, () => { this.shake(0.15); fx.puff(a.c.x, a.c.y + 0.1, a.c.z, 4, { size: 0.4 }); });
        if (y === 'aim' || y === 'puppet' || y === 'attack') this.forceShot = a.c;
        break;
      case 'wipe': this.doWipe(); break;
      case 'glint': this.glintT = 4; this.glintA = this.rand() * 6; break;
      case 'reveal': S.show('reveal', true); this.flash(0.2, 0xc0e0ff); this.glitch = 0.5; if (S.L.cams.reveal) { const k = S.L.cams.reveal; this.shot = { p: V3(...k.p), l: V3(...k.l), fov: k.fov, push: 0.05, t: 0, hold: 2 }; this.cut(); } break;
      case 'show': S.show(x, true); if (x === 'sigil' || x === 'mass' || x === 'legs') { this.shake(0.3); this.glitch = 0.4; } if (x === 'sigil') { const f = S.L.spots.proj.frame; this.shot = { p: V3(f[0], f[1], f[2] + 4.4), l: V3(f[0], f[1], f[2]), fov: 40, push: 0.15, t: 0, hold: 2, pov: true }; this.cut(); } break;
      case 'lift': S.show('lift', true); this.shake(0.5); this.shot = { p: V3(16, 3, 14), l: V3(0, 8, 0), fov: 50, push: -0.1, t: 0, hold: 2 }; this.cut(); break;
      case 'corrode': S.show('corrode', true); this.monoT = 0.8; this.doWipe(0.5); break;
      case 'ghost': this.glitch = 0.5; break;
      case 'look': this.lookNext = x; if (S.L.spots[x]?.show) S.show(S.L.spots[x].show); break;
      case 'sfx': if (x === 'shots' || x === 'shot') { this.flash(0.15, 0xffc080); this.shake(0.3); } if (x === 'crash' || x === 'slam' || x === 'crack') this.shake(0.5); if (x === 'zap') this.flash(0.2, 0x80c0ff); break;
      case 'fx':
        switch (x) {
          case 'white': this.white = 1; break;
          case 'black': this.blackT = 1; break;
          case 'green': this.flash(0.5, 0x40ff80); this.shake(0.5); break;
          case 'red': this.pulse(0xff2010, 0.8); break;
          case 'orange': this.pulse(0xff8010, 0.9); this.glitch = 0.6; fx.sparks(g.p.x, g.p.y + 1.3, g.p.z, 30, 0xff9020, 5); break;
          case 'gold': this.pulse(GOLD, 0.9); this.flash(0.3, GOLD); this.glintT = 6; for (let i = 0; i < 80; i++) fx.emit({ x: g.p.x, y: g.p.y + 1.5, z: g.p.z, vx: this.rand.range(-4, 4), vy: this.rand.range(-1, 4), vz: this.rand.range(-4, 4), life: 3, size: 0.05, col: GOLD, gain: 4, drag: 1 }); break;
          case 'uv': this.thermalT = 0.8; this.after(2.5, () => { this.thermalT = 0; }); break;
          case 'shake': this.shake(0.5); break;
          case 'quake': this.shake(1); break;
          case 'prickle': case 'uncanny': this.glitch = 0.7; this.monoT = x === 'uncanny' ? 0.5 : 0; if (x === 'uncanny') this.after(4, () => { this.monoT = 0; }); break;
          case 'shadow': this.pulse(0x000000, 1); this.lidsK = 0.5; break;
          case 'splash': fx.splash(g.p.x + 1, 0, g.p.z, 1); break;
          case 'fall': S.show('fall', true); break;
        }
    }
  }
  doAct(e, me, o) {
    const g = this.g, fx = this.fx, k = e.kind, t = e.tgt, tp = V3(t.x, (t.fy || 0) + (t.y ?? 1.3) * 0.9, t.z), from = muzzle(me) || this.head(g.p).add(V3(0, -0.25, 0));
    switch (k) {
      case 'shoot': for (let i = 0; i < 2; i++) this.after(i * 0.25, () => { fire(me); fx.emit({ x: from.x, y: from.y, z: from.z, life: 0.08, size: 0.6, col: 0xffb060, gain: 6 }); fx.light(from.x, from.y, from.z, 0xffb060, 8, 40, 0.12); this.shake(0.3); }); o?.play('hit2', { dur: 0.6 }); break;
      case 'ray': fire(me); this.flyers.push({ beam: [from, tp], t: 0, life: 0.5, c: 0xa080ff }); fx.ring(tp.x, tp.y, tp.z, 1.5, 0xa080ff, 0.6); break;
      case 'throw': { me?.play('throw', { hit: 0.15 }); const m = model(t.who ? 'phone' : 'radio'); this.root.add(m); this.flyers.push({ m, a: from, b: tp, t: -0.12, life: t.who ? 0.3 : 1.2, arc: t.who ? 0.2 : 6, end: () => { if (t.who) { fx.sparks(tp.x, tp.y, tp.z, 14, 0x80c0ff, 4); o?.play('stagger', { dur: 0.8 }); this.glitch = 0.6; } } }); break; }
      case 'flail': { me?.play('cutD', { hit: 0.2 }); const m = model('drives'); this.root.add(m); this.flyers.push({ m, a: from, b: tp, t: 0, life: 0.25, arc: 0.5, end: () => { fx.sparks(tp.x, tp.y, tp.z, 50, 0x40ff80, 9); fx.light(tp.x, tp.y, tp.z, 0x40ff80, 12, 80, 0.8); this.shake(0.6); } }); break; }
      case 'takedown': me?.play('hook', { hit: 0.15 }); o?.play('hit2', { dur: 0.4 }); this.shake(0.4); break;
      case 'parry': me?.play('block', { dur: 0.6 }); o?.play('stagger', { dur: 0.7 }); this.shake(0.3); break;
      case 'shock': me?.play('zap', { dur: 0.6 }); this.flyers.push({ beam: [from, tp], t: 0, life: 0.6, c: 0x80c0ff }); fx.sparks(tp.x, tp.y, tp.z, 40, 0x80c0ff, 7); fx.light(tp.x, tp.y, tp.z, 0x80c0ff, 10, 60, 0.5); this.shake(0.4); break;
      case 'bite': if (this.avatar) { this.avatar.bendT = 1; this.after(1.5, () => { if (this.avatar) this.avatar.bendT = 0; }); } this.preyDie = true; this.shake(0.5); break;
      case 'call': if (this.avatar) { this.avatar.call = 1; this.after(3, () => { if (this.avatar) this.avatar.call = 0; }); } for (let i = 0; i < 3; i++) this.after(i * 0.4, () => fx.ring(g.p.x, g.p.y + 220, g.p.z, 300, 0xffe0b0, 2)); break;
    }
  }

  // ---------------------------------------------------------------- camera direction
  cut() { this.snap = true; }
  // Keep a camera position inside the rooms around its subject.
  fit(from, to) {
    const L = this.S.L, z0 = L.zoneAt(from.x, from.z, 0.6);
    if (L.camWall !== undefined && to.z < L.camWall) to.z = L.camWall;
    if (!z0?.room) return to;
    const d = from.distanceTo(to), n = Math.ceil(d / 0.15); let last = 0;
    for (let i = 1; i <= n; i++) {
      const t = i / n; _c.lerpVectors(from, to, t); const q = L.zoneAt(_c.x, _c.z, -0.2) || (L.zoneAt(_c.x, _c.z, 0.25) && this.deep(_c.x, _c.z) ? L.zoneAt(_c.x, _c.z, 0.25) : null);
      if (!q) break; const gy = L.heightIn(q, clamp(_c.x, q.x0, q.x1), clamp(_c.z, q.z0, q.z1));
      if (_c.y > gy + (q.h || 3) - 0.2 || _c.y < gy + 0.15) break; last = t;
    }
    return to.lerpVectors(from, to, last);
  }
  deep(x, z) { const L = this.S.L, m = 0.2; return L.zoneAt(x + m, z) && L.zoneAt(x - m, z) && L.zoneAt(x, z + m) && L.zoneAt(x, z - m); }
  // Choose the clearest of several candidate positions.
  best(subject, cands) {
    let bp = null, bs = -1;
    for (const c of cands) {
      const want = c.distanceTo(subject), p = this.fit(subject, c.clone());
      const s = p.distanceTo(subject) / want - (this.blocked(subject, p) ? 0.6 : 0);
      if (s > 0.92) return p; if (s > bs || !bp) { bs = s; bp = p; }
    }
    return bp;
  }
  blocked(a, b) {
    const wall = this.S.L.camWall; if (wall !== undefined && b.z < wall) return true;
    if (this.g) for (const c of this.g.people) {
      if (c.gone || DOWN.has(c.pose)) continue;
      const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1, t = ((c.x - a.x) * dx + (c.z - a.z) * dz) / L2;
      if (t * Math.sqrt(L2) < 0.4 || t > 1.1 || b.y - a.y > 1) continue;
      const u = Math.min(1, t); if (Math.hypot(a.x + dx * u - c.x, a.z + dz * u - c.z) < 0.28) return true;
    }
    for (const q of this.blocks) {
      if (Math.abs(q.x - a.x) > 8 || Math.abs(q.z - a.z) > 8 || (q.y1 < a.y && q.y1 < b.y)) continue;
      const inside = (x, y, z) => { if (y < q.y0 || y > q.y1) return false; const dx = x - q.x, dz = z - q.z; return Math.abs(dx * q.c - dz * q.n) < q.hw && Math.abs(dx * q.n + dz * q.c) < q.hd; };
      if (inside(a.x, a.y, a.z)) continue;
      for (let i = 2; i <= 10; i++) { const t = i / 10; if (inside(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t))) return true; }
    }
    return false;
  }
  orbit(s, a, d, h = 0) { return V3(s.x + Math.sin(a) * d, s.y + h, s.z + Math.cos(a) * d); }
  portrait() { return this.w < this.h; }

  direct(b) {
    const g = this.g, S = this.S;
    if (this.shot?.linger) this.shot = null;
    if (this.shot?.hold > 0) { this.shot.hold--; return; }
    if (this.shot?.from && Math.hypot(this.shot.from.x - this.shot.subj.x, this.shot.from.z - this.shot.subj.z) > 0.5) this.shot = null;
    this.syncCast();
    for (const a of this.actors.values()) if (!a.posed) this.updateActor(a, 0.016); else if (a !== this.avatar?.rider && Math.hypot(a.root.position.x - a.c.x, a.root.position.z - a.c.z) > 0.05) { a.root.position.x = a.c.x; a.root.position.z = a.c.z; a.root.updateMatrixWorld(true); }
    const n = this.shotN++, who = g.cast[b.w] && !g.cast[b.w].gone ? g.cast[b.w] : null;
    const look = this.lookNext; this.lookNext = null;
    const forced = this.forceShot; this.forceShot = null;
    let shot = null;
    const seen = look && g.cast[look] && !g.cast[look].gone && !g.cast[look].me ? g.cast[look] : null;
    if (look && S.L.spots[look] && !g.cast[look]) shot = this.insert(S.L.spots[look]);
    else if (seen && seen !== who && g.form === 'foot') shot = this.coverage(seen, g.p, b, 3);
    else if (S.cams && (!who || isVoice(b.w) || g.form !== 'foot' || S.L.seated || n % 3 === 2)) { const c = S.cams[n % S.cams.length]; shot = { p: V3(...c[0]), l: V3(...c[1]), fov: c[2], push: 0.08 }; }
    else if (g.form === 'fly' || g.form === 'giant' || g.form === 'germ' || g.form === 'drive') shot = this.formShot(n);
    else if (who || forced) {
      const subj = forced && !who ? forced : who;
      let other = subj.me ? (g.partner && !g.partner.gone ? g.partner : g.nearestPerson()) : g.p;
      if (other && Math.hypot(other.x - subj.x, other.z - subj.z) > 14) other = null;
      const mark = !other && subj.me ? S.L.spots[this.lastVoice] : null;
      if (subj.me) this.turnTo(other || mark); else if (!g.p.route) this.turnTo(subj);
      const held = this.shot?.subj === subj && this.shot.from && Math.hypot(this.shot.from.x - subj.x, this.shot.from.z - subj.z) < 0.4;
      if (subj === this.lastWho && held && n % 3) { this.shot.t *= 0.5; return; }
      shot = this.coverage(subj, other, b, n, mark);
    } else if (S.L.spots[b.w]) { this.lastVoice = b.w; this.turnTo(S.L.spots[b.w]); shot = n % 3 === 2 ? this.coverage(g.p, null, b, n, S.L.spots[b.w]) : this.insert(S.L.spots[b.w], n); }
    else if (S.L.spots.occupant && n % 2) shot = this.insert(S.L.spots.occupant, n);
    else if (g.focus && g.stack.length > 1 && n % 2 === 0) shot = this.insert(g.focus, n);
    else if (this.shot?.wide && this.shot.t < 6 && !this.shot.subj) return;
    else shot = this.wide(n);
    this.lastWho = who; shot.t = 0; this.shot = shot; this.cut();
  }
  // A cut hides the turn toward whoever is being addressed.
  turnTo(o) {
    const g = this.g, c = g.p; if (!o || g.seated || c.pose || g.form !== 'foot' || g.dist(o) < 0.3 || g.dist(o) > 14) return;
    c.a = Math.atan2(o.x - c.x, o.z - c.z); c.turnTo = undefined;
    const a = this.actors.get(c.id); if (a) { a.root.rotation.y = c.a; a.root.updateMatrixWorld(true); }
  }
  coverage(subj, other, b, n, mark) {
    const H = this.head(subj), down = DOWN.has(subj.pose);
    const O = other ? this.head(other) : mark ? V3(mark.x, mark.fy + mark.y, mark.z) : this.orbit(H, subj.a, 2);
    let ax = Math.atan2(O.x - H.x, O.z - H.z); const gap = Math.hypot(O.x - H.x, O.z - H.z);
    if ((subj.fixed || subj.route) && !down) ax = subj.a + clamp(wrap(ax - subj.a), -0.7, 0.7); // seated people only turn so far
    // stay on one side of the line between the two
    const side = subj.me ? 1 : -1, tight = INTENSE.has(b.e), k = this.portrait() ? 1.35 : 1;
    let kind = tight ? 'close' : ['ots', 'mid', 'two', 'close', 'ots', 'mid'][n % 6];
    if (!other && (kind === 'ots' || kind === 'two')) kind = n % 2 ? 'mid' : 'close';
    if (down) kind = 'high';
    if (gap > 5 && kind === 'two') kind = 'mid';
    if (kind === 'ots' && (gap > 3.6 || gap < 0.8 || this.portrait() || DOWN.has(other.pose) || Math.abs(wrap(other.a - Math.atan2(H.x - O.x, H.z - O.z))) > 0.8 || Math.abs(wrap(ax - Math.atan2(O.x - H.x, O.z - H.z))) > 0.25)) kind = 'mid';
    let p, l = H.clone(), fov = T.cineFovDeg;
    if (kind === 'high') { p = this.best(H, [0.5, -0.5, 1.5, -1.5, 2.5].map(o => this.orbit(H, ax + o, 1.3, 1.5))); fov = 40; }
    else if (kind === 'ots') {
      // behind and beside the listener, so only an edge of their head and shoulder enters the frame
      fov = gap > 2.2 ? 26 : 32;
      const back = 1.5, d = gap + back, tanH = Math.tan(fov * Math.PI / 360) * Math.min(2, this.w / this.h);
      const off = clamp((0.14 + 0.9 * tanH * back) * d / gap, 0.4, 2.2);
      const at = (s, k = 1) => { const q = this.orbit(O, ax, back * k, 0.05); q.x += Math.cos(ax) * off * s * k; q.z -= Math.sin(ax) * off * s * k; return q; };
      p = this.best(H, [at(side), at(-side)]);
      l.y -= 0.12;
      if (p.distanceTo(H) < d - 0.3) return this.coverage(subj, other, b, 1, mark);
    } else if (kind === 'two') {
      const M = H.clone().lerp(O, 0.5), s = subj.me ? 1 : -1, d = Math.max(2.4, gap * 1.5) * k;
      p = this.best(M, [1.4, 1.1, 1.8, -1.4, 0.8].map(o => this.orbit(M, ax + o * s, d, 0.1))); l = M; l.y -= 0.25; fov = 40;
    } else {
      const d = (kind === 'close' ? 1.15 : 2.1) * k;
      const up = kind === 'close' ? 0.02 : -0.05;
      p = this.best(H, [...[0.45, 0.7, -0.45, 1.0, -0.8, 0.2, 1.3, -1.2].map(o => this.orbit(H, ax + o * side, d, up)), ...[0.6, -0.6, 1.1].map(o => this.orbit(H, ax + o * side, d * 0.7, up))]);
      l.y -= kind === 'close' ? 0.06 : 0.28; fov = kind === 'close' ? 30 : 36;
    }
    const got = p.distanceTo(l);
    if ((kind === 'close' || kind === 'mid') && got > 0.05) {
      // squeezed by a wall: widen the lens and keep the face in frame
      const want = (kind === 'close' ? 1.15 : 2.1) * k;
      if (got < want * 0.85) { fov = clamp(2 * Math.atan(Math.tan(fov * Math.PI / 360) * want / got) * 57.3, fov, 62); l.lerp(H, 1 - got / want); }
    } else if (got < 0.9 && kind !== 'high') fov = 50;
    return { p, l, fov, t: 0, push: tight ? 0.1 : 0.05, subj, from: { x: subj.x, z: subj.z }, dof: kind === 'two' ? 0.5 : 1, off: l.clone().sub(H) };
  }
  insert(t, n = 0) {
    const g = this.g;
    if (t.who) return this.coverage(t.who, g.p, { e: 'calm' }, n + 1);
    const P = V3(t.x, (t.fy || 0) + (t.y ?? 1.2), t.z), H = this.head(g.p);
    if (t.look) { const L = V3(...t.look); return { p: this.fit(H, H.clone().add(V3(0, 0.1, 0)).lerp(P, 0.3)), l: L, fov: 40, push: 0, zoomIn: 0.2, t: 0 }; }
    if (t.far) return { p: H.clone().add(V3(0, 0.6, 0)), l: P, fov: clamp(2 * Math.atan(t.far / H.distanceTo(P)) * 57.3 * 1.3, 12, 60), push: 0, zoomIn: 0.1, t: 0 };
    const ax = Math.atan2(H.x - P.x, H.z - P.z), d = clamp(0.9 + (t.y || 1) * 0.5, 1, 2.4) * (t.frame ? 2.4 : 1);
    const p = this.best(P.clone().add(V3(Math.sin(ax) * 0.3, 0, Math.cos(ax) * 0.3)), [0.5, -0.5, 0.9, -0.9, 0.1].map((o, i) => this.orbit(P, ax + o * (n % 2 ? -1 : 1), d, 0.25 + (t.y < 0.6 ? 0.5 : 0))));
    return { p, l: P, fov: 40, push: 0.1, dof: 0.8, t: 0 };
  }
  wide(n) {
    const g = this.g, S = this.S, H = this.head(g.p), o = g.partner && !g.partner.gone && g.dist(g.partner) < 8 ? g.partner : g.nearestPerson();
    const c = S.L.cams.open;
    if (c && n % 4 === 3) return { p: V3(...c.p), l: V3(...c.l), fov: c.fov, push: 0.08, wide: true };
    const M = o ? H.clone().lerp(this.head(o), 0.5) : H.clone();
    const base = g.p.a + [2.4, 0.8, -2.2, -0.9][n % 4], d = (S.inside ? 3.4 : 6) * (n % 2 ? 0.8 : 1);
    const p = this.best(M, [0, 0.7, -0.7, 1.4, -1.4, 2.2, 3.1].map(q => this.orbit(M, base + q, d, S.inside ? 0.4 : n % 2 ? -0.6 : 1.2)));
    M.y -= 0.3;
    return { p, l: M, fov: 45, push: 0.08, wide: true, dof: 0.3 };
  }
  formShot(n) {
    const g = this.g, p = g.p, s = g.form === 'giant' ? 130 : g.form === 'fly' ? 3 : g.form === 'germ' ? 0.6 : 6, h = g.form === 'giant' ? 150 : g.form === 'germ' ? 0.2 : g.form === 'fly' ? 0 : 1;
    const M = V3(p.x, p.y + h, p.z), a = p.a + [2.6, 0.7, -1.6, 1.8][n % 4];
    return { p: this.fit(M, this.orbit(M, a, s * 2.2, s * (n % 2 ? 0.1 : 0.5))), l: M, fov: 50, push: 0.1, follow: g.form === 'fly' };
  }

  // ---------------------------------------------------------------- beats
  aimFrame(B) {
    const f = B?.tgt?.frame;
    if (f) { const V = this.beatV; if (V?.frame?.f === f) return V.frame; const g = this.g, a = f[5] ?? Math.atan2(f[0] - g.p.x, f[2] - g.p.z), F = { f, c: V3(f[0], f[1], f[2]), r: V3(-Math.cos(a), 0, Math.sin(a)), u: V3(0, 1, 0), w: f[3], h: f[4] }; if (V) V.frame = F; return F; }
    return this.beatV?.frame;
  }
  aimPoint(B, x, y, out = V3()) { const F = this.aimFrame(B); if (!F) return out.copy(this.camLook); return out.copy(F.c).addScaledVector(F.r, x * F.w).addScaledVector(F.u, y * F.h); }
  beatShot(B) {
    // resuming straight into a moment: stand everyone up before framing them
    if (B.mode !== 'aim' && this.g.form === 'foot') for (const a of this.actors.values()) if (!a.posed) this.updateActor(a, 0.016);
    const g = this.g, S = this.S, H = this.head(g.p);
    switch (B.mode) {
      case 'walk': case 'run': case 'fight': case 'drive': case 'fly': return null;
      case 'look': {
        // from the player's own seat, turned toward the first thing worth seeing
        const open = B.targets.filter(t => !t.done), t = open[0];
        if (S.L.cams.look && B.targets.length === 1) { const c = S.L.cams.look; return { p: V3(...c.p), l: V3(...c.l), fov: c.fov, push: 0.05, t: 0 }; }
        let a = t ? Math.atan2(t.x - H.x, t.z - H.z) : g.p.a;
        if (open.length > 1) { let sx = 0, sz = 0; for (const o of open) { const q = Math.atan2(o.x - H.x, o.z - H.z); sx += Math.sin(q); sz += Math.cos(q); } if (Math.hypot(sx, sz) / open.length > 0.6) a = Math.atan2(sx, sz); }
        return { p: H.clone(), l: this.orbit(H, a, 5, -0.1), a, fov: 62, push: 0, t: 0, look: true, pov: true };
      }
      case 'menu': case 'code': {
        if (B.k === 'feed') { const s = S.L.spots.read; return s ? { ...this.insert(s), t: 0 } : { ...this.wide(0), t: 0 }; }
        const o = g.partner && !g.partner.gone && g.dist(g.partner) < 12 ? g.partner : g.nearestPerson();
        if (g.form !== 'foot') return { ...this.formShot(1), t: 0 };
        const mark = !o && S.L.spots[this.lastVoice]; this.turnTo(o || mark);
        const s = this.coverage(g.p, o, { e: B.k === 'choice' ? 'determined' : 'calm' }, 1, mark);
        const drop = B.mode === 'code' ? 0 : 0.05; s.l.y -= drop; if (s.off) s.off.y -= drop; s.fov *= 1.1; s.push = 0.12; s.t = 0; return s;
      }
      case 'act': case 'hold': {
        if (g.form !== 'foot') return { ...this.formShot(B.kind === 'call' ? 0 : 2), t: 0 };
        const t = B.tgt;
        if (t) {
          const P = t.who ? this.head(t.who) : V3(t.x, (t.fy || 0) + t.y, t.z), ax = Math.atan2(P.x - H.x, P.z - H.z), d = H.distanceTo(P);
          if (d < 3.5) { const M = H.clone().lerp(P, 0.5); return { p: this.best(M, (this.portrait() ? [2.5, -2.5, 2.2, -2.2, 0.7, -0.7] : [1.2, -1.2, 0.9, -0.9, 1.9, -1.9, 2.5]).map(o => this.orbit(M, ax + o, this.portrait() ? 3.6 : 2.8, this.portrait() ? 0.3 : 0))), l: M.add(V3(0, -0.2, 0)), fov: 42, push: 0.1, t: 0, dof: 0.4 }; }
          const p = this.best(H, [0.4, -0.4, 0.7, -0.7].map(o => this.orbit(H, ax + Math.PI + o, 2.4, 0.25)));
          return { p, l: this.orbit(p, ax, Math.min(d, 12), (P.y - p.y) * Math.min(1, 12 / d)), fov: 50, push: 0.05, t: 0 };
        }
        if (B.kind === 'cpr') return { p: this.orbit(H, g.p.a + 1.4, 2.6, 0.6), l: H.clone().add(V3(0, -0.4, 0)), fov: 40, push: 0.1, t: 0 };
        if (S.L.cams[B.k]) { const c = S.L.cams[B.k]; return { p: V3(...c.p), l: V3(...c.l), fov: c.fov, push: 0.1, t: 0 }; }
        return { ...this.coverage(g.p, null, { e: 'afraid' }, 0), t: 0, push: 0.15 };
      }
      case 'aim': {
        const F = this.aimFrame(B);
        if (B.k === 'sketch') {
          // frame every subject at once
          const p = S.L.cams.aim ? V3(...S.L.cams.aim.p) : H.clone();
          const ds = B.motes.map(m => V3(m.at.x, m.at.fy + m.at.y, m.at.z).sub(p).normalize());
          const yaws = [], pits = [], asp = this.w / this.h;
          B.motes.forEach((m, i) => {
            const d = ds[i], pad = Math.atan((m.at.pad || 0) * (asp < 1 ? 0.7 : 1) / Math.hypot(m.at.x - p.x, m.at.z - p.z)), ya = Math.atan2(d.x, -d.z), pi = Math.asin(d.y);
            yaws.push(ya - pad, ya + pad); pits.push(pi - pad, pi + pad);
          });
          const mid = a => (Math.min(...a) + Math.max(...a)) / 2, half2 = a => (Math.max(...a) - Math.min(...a)) / 2;
          const ya = mid(yaws), pi = mid(pits), dir = V3(Math.sin(ya) * Math.cos(pi), Math.sin(pi), -Math.cos(ya) * Math.cos(pi));
          const tx = Math.tan(half2(yaws)), ty = Math.tan(half2(pits));
          const half = Math.atan(Math.max(ty * 1.15, tx * 1.1 / asp));
          return { p, l: p.clone().addScaledVector(dir, 100), fov: clamp(half * 114.6, 30, 110), push: 0, t: 0, still: true, raw: true };
        }
        if (B.k === 'shoot' && S.L.cams.shoot) {
          const c = S.L.cams.shoot, p = V3(...c.p), l = V3(...c.l), d = p.distanceTo(F.c), asp = this.w / this.h;
          const need = Math.max(F.h * 0.9, F.w * 0.85 / asp) / d;
          if (asp < 1) l.copy(F.c).add(V3(0, -F.h * 0.5, 0));
          return { p, l, fov: clamp(Math.atan(need) * 114.6, c.fov, 100), push: 0, t: 0, still: true, raw: true };
        }
        if (B.k === 'shoot') { const ax = Math.atan2(F.c.x - H.x, F.c.z - H.z), d = Math.hypot(F.c.x - H.x, F.c.z - H.z), back = Math.max(1.2, F.h * 2.6 - d) * (this.portrait() ? 1.5 : 1); return { p: this.orbit(H, ax + Math.PI + 0.35, back, 0.3), l: F.c.clone().add(V3(0, -F.h * 0.3, 0)), fov: 55, push: 0, t: 0, still: true }; }
        // fit the part of the frame the motes use
        const nrm = V3().crossVectors(F.r, F.u), ex = Math.max(...B.motes.map(m => Math.abs(m.x))) * F.w + 0.45, ey = Math.max(...B.motes.map(m => Math.abs(m.y))) * F.h + 0.7;
        const d = Math.max(ey / Math.tan(0.42), ex / (Math.tan(0.42) * this.w / this.h));
        return { p: F.c.clone().addScaledVector(nrm, d), l: F.c.clone(), fov: 48, push: 0, t: 0, still: true, raw: true, pov: true };
      }
      case 'rhythm': { const c = S.L.cams.play; return { p: V3(...c.p), l: V3(...c.l), fov: c.fov, push: 0.1, t: 0 }; }
    }
    return null;
  }
  enterBeat(B) {
    const g = this.g; this.leaveBeat(); if (this.shot?.linger) this.shot = null;
    const V = this.beatV = { B, objs: [] };
    const add = o => { this.root.add(o); V.objs.push(o); return o; };
    if (B.mode === 'aim' && !B.tgt?.frame && B.k !== 'sketch') {
      const H = this.head(g.p); let a = g.p.a, bestD = -1;
      for (let i = 0; i < 8; i++) { const q = g.p.a + i * 0.785, d = this.fit(H, this.orbit(H, q, 3)).distanceTo(H); if (d > bestD + 0.3) { bestD = d; a = q; } }
      const d = Math.min(2.6, bestD), r = V3(-Math.cos(a), 0, Math.sin(a));
      const asp = this.w / this.h, hh = d * 0.36 * (asp < 1 ? 1.5 : 1);
      V.frame = { c: this.orbit(H, a, d, -0.1), r, u: V3(0, 1, 0), w: Math.min(d * 0.62, hh * asp * 1.05), h: hh };
      V.pov = { p: H.clone(), l: V.frame.c.clone(), fov: asp < 1 ? 66 : 48, push: 0, t: 0, pov: true, still: true, raw: true };
    }
    if (B.k === 'fight') for (const f of B.foes) if (!f.who) { f.obj = add(model('growth', 0x808080, { own: true })); f.obj.position.set(f.x, f.y, f.z); f.obj.rotation.y = f.a; f.obj.scale.setScalar(1.15); }
    if (B.k === 'flee' && B.by === 'crowd') V.crowd = ['civm', 'civf', 'tux', 'civm'].map((b, i) => { const a = new Actor(b, { seed: i }); a.gait = 'run'; add(a.root); return a; });
    if (B.k === 'drive') for (const o of B.obs) {
      const q = { L: g.L, p: {} }; along(q, o.s, o.x);
      if (o.kind === 'spider') { o.b = new Spider(0.28, o.s); o.obj = add(o.b.root); } else { o.obj = add(model(o.kind === 'car' ? 'carlo' : o.kind, [0x6a2a2a, 0x888888, 0x2a3a5a, 0x556644][(o.s | 0) % 4])); if (o.kind === 'crate') o.obj.scale.setScalar(1.8); }
      o.obj.position.set(q.p.x, 0, q.p.z); o.obj.rotation.y = o.a + (o.kind === 'spider' ? 0 : 1); o.home = o.obj.position.clone();
    }
    if (B.k === 'rhythm') { const me = this.actors.get(g.p.id); if (me) this.violin(me, true); }
    if (B.mode === 'walk' || B.mode === 'run' || B.mode === 'fight') {
      const t = B.targets?.length === 1 && B.k !== 'follow' ? B.targets[0] : null;
      if (B.k === 'flee' || B.k === 'swim' || !this.walked) this.yaw = g.p.a;
      if (t && g.dist(t) > 3 * g.L.scale) { const w = g.L.path(g.p.x, g.p.z, t.x, t.z)[0] || t; this.yaw = Math.atan2(w.x - g.p.x, w.z - g.p.z); }
      // with a wall at the back, swing round to where there is room
      if (this.S.inside && !t) { const H = V3(g.p.x, g.p.y + 1.5, g.p.z); let by = this.yaw, bd = 0; for (const o of [0, 0.6, -0.6, 1.2, -1.2]) { const d = this.fit(H, this.orbit(H, this.yaw + o + Math.PI, 2.6)).distanceTo(H) - Math.abs(o) * 0.5; if (d > bd) { bd = d; by = this.yaw + o; } } this.yaw = by; }
      this.walked = true;
    }
    this.shot = V.pov || this.beatShot(B);
    this.cut();
  }
  leaveBeat() {
    const V = this.beatV; if (!V) return;
    for (const o of V.objs) o.removeFromParent();
    for (const a of V.crowd || []) a.dispose();
    if (V.B.k === 'rhythm') { const me = this.actors.get(this.g.p.id); if (me) this.violin(me, false); }
    this.beatV = null;
    if (this.shot && (!this.shot.subj || V.B.mode !== 'menu' && V.B.mode !== 'code' && V.B.mode !== 'hold')) this.shot = null;
  }
  violin(a, on) {
    if (a.vio) { a.vio.removeFromParent(); a.bowM.removeFromParent(); a.vio = null; a.ik = null; a.mod = null; }
    if (!on) return;
    const v = a.vio = model('violin', 0x808080, { shadow: false }), b = a.bowM = model('bow', 0x808080, { shadow: false });
    a.root.add(v, b);
    // stand square and keep the torso still, so the instrument stays under the chin
    a.mod = (P, A) => {
      const w = Math.sin(A.t * 1.3) * 0.03;
      setRot(P, 'hips'); setRot(P, 'spine', 0, 0, w); setRot(P, 'chest', -0.03, -0.08, w); setRot(P, 'upper', 0, -0.08);
      setRot(P, 'neck', 0.08, 0.2, -0.05); setRot(P, 'head', 0.12, 0.3, -0.16);
      arm(P, 'L', 0.9, 1.0, 1.2, -1.2); arm(P, 'R', 0.7, 0.9, 1.2, 0.3); setRot(P, 'clavL', 0, -0.3); setRot(P, 'clavR', 0, 0.15);
      grip(P, 'L', 0.75); grip(P, 'R', 0.65);
      P.h[0] = 0; P.h[2] = 0; P.h[1] = 0.985;
    };
    a.look = a.pitch = a.tilt = 0; a.fade = 1;
    a.update(0); a.root.updateMatrixWorld(true);
    const nk = a.root.worldToLocal(a.bone('neck').getWorldPosition(V3()));
    // chin on the tail, neck forward and to the left, strings tilted toward the bow arm
    v.scale.setScalar(0.95);
    const N = V3(0.5, -0.08, 0.86).normalize(), U = V3(-0.5, 1, 0.3); U.addScaledVector(N, -U.dot(N)).normalize();
    const S = V3().crossVectors(N, U).normalize(); // toward the player's right
    v.quaternion.setFromRotationMatrix(_m.makeBasis(S, N, U));
    v.position.set(nk.x + 0.08, nk.y - 0.02, nk.z + 0.06).addScaledVector(N, 0.12);
    const dir = S.clone().negate().addScaledVector(U, -0.42).normalize();
    const up = U.clone().addScaledVector(dir, -U.dot(dir)).normalize();
    b.quaternion.setFromRotationMatrix(_m.makeBasis(V3().crossVectors(dir, up.clone().negate()), dir, up.clone().negate()));
    a.vf = { N, U, S, dir, up, at: v.position.clone().addScaledVector(N, 0.01).addScaledVector(U, 0.062), neck: v.position.clone().addScaledVector(N, 0.23).addScaledVector(U, -0.01),
      lf: S.clone().multiplyScalar(0.7).addScaledVector(U, 1).addScaledVector(N, 0.45), lp: U.clone().multiplyScalar(0.6).addScaledVector(S, -0.8).addScaledVector(N, -0.3),
      rf: N.clone().addScaledVector(dir, 0.7).addScaledVector(up, -0.2), rp: up.clone().negate().addScaledVector(N, -0.3) };
  }
  updateBeat(dt) {
    const g = this.g, B = g.beat, V = this.beatV, fx = this.fx; if (!B || !V || V.B !== B) return;
    const t = this.time;
    if (B.motes && B.k !== 'sketch') {
      for (const m of B.motes) {
        if (m.done || B.t < m.born) continue;
        const q = this.aimPoint(B, m.x, m.y, _a), F = this.aimFrame(B), s = F.h * 0.16;
        if (B.k === 'recall') { const c = B.kind === 'empty' ? 0x8090a0 : GOLD; fx.sprite(q.x, q.y, q.z, s * (1.6 + Math.sin(t * 3 + m.i) * 0.3), c, 1.2); fx.sprite(q.x, q.y, q.z, s * 0.5, 0xffffff, 2); if (this.rand() < dt * 10) fx.emit({ x: q.x, y: q.y, z: q.z, vy: 0.2, vx: this.rand.range(-0.2, 0.2), life: 1, size: s * 0.15, col: c, gain: 3 }); }
        else if (B.k === 'link') fx.sprite(q.x, q.y, q.z + 0.05, m === B.want ? 0.4 : 0.2, m === B.want ? 0x80ffb0 : 0x30a060, 2);
        else fx.sprite(q.x, q.y, q.z, s, 0xff3010, 2.5);
      }
    }
    if (B.k === 'link') for (const [i, j] of B.links) { const A = this.aimPoint(B, B.motes[i].x, B.motes[i].y), C = this.aimPoint(B, B.motes[j].x, B.motes[j].y); fx.beam(A.x, A.y, A.z + 0.05, C.x, C.y, C.z + 0.05, 0.02, 0x30e070, 1.6); }
    if (B.foes) for (const f of B.foes) {
      if (f.obj) { f.kick = damp(f.kick || 0, 0, 8, dt); if (f.hp <= 0) { f.die = Math.min(1, (f.die || 0) + dt * 2); f.obj.scale.set(1.15, 1.15 * (1 - f.die) + 0.01, 1.15); f.obj.visible = f.die < 1; } else { heave(f.obj, t + f.i, 0.04 + (f.st === 'wind' ? 0.08 : 0), 1.15 - f.kick * 0.1); f.obj.userData.mat.userData.u.uGlow.value.y = f.kick * 0.3 + (f.st === 'wind' ? 0.08 : 0); } }
      if (f.st === 'wind') fx.decal(f.x, f.y, f.z, T.strikeReachM + 0.3, 0xff3010, { fill: 1 - f.t / f.wind, a: 0.7 });
    }
    if (V.crowd) V.crowd.forEach((a, i) => { const C = B.chaser, o = (i - 1.5) * 0.9; a.root.position.set(C.x + Math.cos(C.a) * o - Math.sin(C.a) * (i % 2), C.y, C.z - Math.sin(C.a) * o - Math.cos(C.a) * (i % 2)); a.root.rotation.y = C.a; a.speed = C.speed; a.update(dt); });
    if (B.k === 'flee' && B.by === 'giant') { const C = B.chaser; fx.beam(C.x, 200, C.z - 200, C.x, 0, C.z, 2.5, 0xff3010, 0.5); fx.decal(C.x, 0, C.z, 4, 0xff3010, { kind: 2, a: 2 }); }
    if (B.k === 'sneak') { const w = this.S.things.watcher; if (w) { w.watch = B.st !== 'calm'; if (w.b) w.b.lookT = w.watch ? 1 : 0; if (w.obj && B.st !== 'calm') fx.beam(w.obj.position.x, w.obj.position.y + 150, w.obj.position.z, g.p.x, g.p.y, g.p.z, 1.5, 0xff3010, B.st === 'watch' ? 0.35 : 0.1); } if (B.st === 'watch') fx.decal(g.p.x, g.p.y, g.p.z, 2.5, 0xff3010, { kind: 2, a: 1.2 }); }
    if (B.obs) for (const o of B.obs) {
      o.obj.visible = Math.abs(o.s - B.s) < 260; if (!o.obj.visible) continue;
      o.b?.update(dt, 0.6);
      if (o.hit) { o.ft = (o.ft || 0) + dt; const s = Math.sign(o.x - B.x) || 1; o.obj.position.x = o.home.x + s * o.ft * 8; o.obj.position.y = Math.max(0, o.ft * 8 - o.ft * o.ft * 9); o.obj.position.z = o.home.z - o.ft * 15; o.obj.rotation.z += dt * 5 * (o.ft < 1 ? 1 : 0); }
    }
    if (B.orbs) for (const o of B.orbs) {
      if (o.done || o.s - B.s > 500) continue;
      const c = B.kind === 'burn' ? 0xff5030 : B.kind === 'leave' ? 0xffffff : GOLD, z = -o.s, k = B.kind === 'leave' ? 3 : 1;
      fx.sprite(o.x, o.y, z, 9 * k, c, 1.2); fx.sprite(o.x, o.y, z, 3 * k, 0xffffff, 3); fx.sprite(o.x, o.y, z, T.flyCatchM * k, c, 1.5, 2);
      if (this.rand() < dt * 20) fx.emit({ x: o.x + this.rand.range(-4, 4), y: o.y + this.rand.range(-4, 4), z, life: 1, size: 0.6, grow: 0, col: c, gain: 3 });
    }
    if (B.k === 'rhythm') {
      const me = this.actors.get(g.p.id);
      if (me?.vio) {
        this.bow = damp(this.bow || 0, 0, 6, dt); const F = me.vf, s = 0.24 + Math.sin(t * 2.6) * 0.12 + this.bow * 0.03;
        const frog = me.bowM.position.copy(F.at).addScaledVector(F.dir, -s);
        me.grasp('R', frog, F.rf, F.rp, [-1, -0.8, -0.2]); me.grasp('L', F.neck, F.lf, F.lp, [-0.3, -1, 0.3]);
        me.lookT = me.pitchT = me.tiltT = 0;
        const i = Math.floor(Math.max(0, B.clock) / 9) % 4; if (i !== V.i) { V.i = i; const H = this.head(g.p), c = [[1.2, 0.1, 3.2, 35], [-0.6, -0.3, 2.2, 40], [2.2, 1.5, 6, 45], [0.5, 0, 1.6, 32]][i]; const p = this.orbit(H, g.p.a + c[0] * 0.6, c[2], c[1]), l = H.clone().add(V3(0, -0.2, 0)), side = V3().subVectors(l, p).cross(V3(0, 1, 0)).normalize();
          if (this.portrait()) l.y -= c[2] * 0.22; else l.addScaledVector(side, c[2] * 0.2); /* keep clear of the strings */
          this.shot = { p, l, fov: c[3], push: 0.12, t: 0, dof: 0.7 }; this.cut(); }
      }
    }
    if ((B.mode === 'walk' || B.mode === 'run') && !this.noMarks) for (const tg of B.targets || []) {
      if (tg.done || !tg.seen || B.k === 'follow') continue;
      const s = this.S.L.scale;
      if (tg.go && !tg.who) fx.decal(tg.x, tg.fy, tg.z, 0.9 * s, 0xffd890, { a: 0.35 });
    }
  }

  // ---------------------------------------------------------------- frame
  look(dx, dy) { if (this.shot?.look) { const s = this.shot; s.a -= dx; s.l.copy(this.orbit(s.p, s.a, 5, -0.1)); return; } if (dx || dy) { this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -0.5, 1.1); this.stopLook = 2; } }
  followCam(dt) {
    const g = this.g, p = g.p, L = this.S.L, B = g.beat;
    let dist = T.camDistM * L.camDist * this.zoom, h = T.camHeightM, sh = T.camShoulderM, fov = T.camFovDeg;
    if (g.form === 'germ') { dist = 1.5; h = 0.3; sh = 0; fov = 60; }
    if (g.form === 'giant') { dist = 420; h = 170; sh = 0; fov = 55; }
    if (g.form === 'swim') { dist = 4; h = 0.8; }
    if (B?.mode === 'run') { dist *= 1.15; fov += 6 * this.opts.motion; }
    if (B?.mode === 'fight') { dist *= 1.25; sh = 0.6; }
    if (p.pose === 'crouch') h = 1.1;
    this.stopLook -= dt;
    if (this.autoYaw !== undefined && this.autoYaw !== null) this.yaw = dampAngle(this.yaw, this.autoYaw, 3, dt);
    else if (B?.mode === 'fight' && B.foe && this.stopLook <= 0 && g.dist(B.foe) < 6) this.yaw = dampAngle(this.yaw, Math.atan2(B.foe.x - p.x, B.foe.z - p.z) + 0.35, 2.5, dt);
    else if ((this.assist || g.route) && this.stopLook <= 0 && p.speed > 1 && Math.abs(wrap(p.a - this.yaw)) < 2) this.yaw = dampAngle(this.yaw, p.a, 1.2, dt);
    const tgt = _a.set(p.x, p.y + h, p.z);
    if (this.snap || !this.piv) this.piv = tgt.clone(); else { this.piv.x = damp(this.piv.x, tgt.x, T.camFollowK, dt); this.piv.z = damp(this.piv.z, tgt.z, T.camFollowK, dt); this.piv.y = damp(this.piv.y, tgt.y, 8, dt); }
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const piv = this.piv.clone(); piv.x -= fz * sh; piv.z += fx * sh;
    const want = V3(piv.x - fx * cp * dist, piv.y + sp * dist + 0.15 * (h / 1.5), piv.z - fz * cp * dist);
    const got = this.fit(this.piv, want.clone());
    if (this.S.inside && g.form === 'foot') {
      // pull in past lockers and shelves standing between camera and player
      const from = _b.set(this.piv.x, this.piv.y, this.piv.z);
      for (const q of this.blocks) {
        if (q.y1 < from.y - 0.2 || Math.abs(q.x - from.x) > 6 || Math.abs(q.z - from.z) > 6) continue;
        for (let i = 3; i <= 12; i++) {
          const t = i / 12, x = lerp(from.x, got.x, t) - q.x, y = lerp(from.y, got.y, t), z = lerp(from.z, got.z, t) - q.z;
          if (y > q.y0 && y < q.y1 + 0.1 && Math.abs(x * q.c - z * q.n) < q.hw + 0.12 && Math.abs(x * q.n + z * q.c) < q.hd + 0.12) { got.lerpVectors(from, got, (i - 1) / 12); break; }
        }
      }
    }
    if (!L.zoneAt(p.x, p.z)?.room) got.y = Math.max(got.y, (L.zoneAt(got.x, got.z) ? L.ground(got.x, got.z) : p.y - 50) + 0.3);
    const d = got.distanceTo(this.piv);
    this.camD = this.snap || d < this.camD ? d : damp(this.camD, d, 4, dt);
    this.camPos.subVectors(got, this.piv).setLength(Math.max(0.01, this.camD)).add(this.piv);
    this.camLook.set(this.camPos.x + fx * cp * 10, this.camPos.y - sp * 10 + (g.form === 'giant' ? 0 : 0.4), this.camPos.z + fz * cp * 10);
    this.fov = this.snap ? fov : damp(this.fov, fov, 4, dt);
    this.close = d < 0.7 * (h / 1.5);
  }
  // Cramped places are filmed from a fixed corner.
  fixedShot() { const c = this.S.L.cams.open; return { p: V3(...c.p), l: V3(...c.l), fov: c.fov, push: 0, t: 0, fixed: true }; }
  vehicleCam(dt) {
    const g = this.g, p = g.p, B = g.beat, k = this.snap ? 1 : 1 - Math.exp(-8 * dt);
    let pos, look, fov;
    if (g.form === 'drive') { pos = V3(p.x * 0.8, 3.4, p.z + 11); look = V3(p.x * 0.9, 1.2, p.z - 12); fov = 58 + (B?.v || 20) * 0.25 * this.opts.motion; }
    else if (g.form === 'ride') { pos = V3(p.x * 0.6 + 0.8, 2.1, p.z + 3.6); look = V3(p.x, 1.1, p.z - 4); fov = 55; }
    else { pos = V3(p.x * 0.92, p.y + 2.2, p.z + 11); look = V3(p.x, p.y + 1, p.z - 30); fov = 62 + (B?.boost || 0) * 10 * this.opts.motion; }
    this.camPos.lerp(pos, k); this.camPos.z = pos.z; this.camLook.lerp(look, k); this.camLook.z = look.z; this.fov = lerp(this.fov, fov, k * 0.5 + (this.snap ? 0.5 : 0));
  }

  render(dt) {
    const g = this.g, S = this.S, R = this.R, cam = R.cam; if (!g || !S) return;
    this.time += dt; this.lights.length = 0; this.fx.begin();
    for (const l of this.later) { l.t -= dt; if (l.t <= 0) l.f(); } this.later = this.later.filter(l => l.t > 0);
    this.updateForm(dt);
    for (const c of g.people) { const a = this.actor(c); if (a && a !== this.avatar?.rider) this.updateActor(a, dt); }
    // camera
    const B = g.beat, free = B && !this.shot;
    this.close = false;
    if (free && L_tight(S)) this.shot = this.fixedShot();
    this.dofFar = 0;
    if (this.cine) { const c = this.cine(this, dt); this.camPos.copy(c.p); this.camLook.copy(c.l); this.fov = c.fov || 45; this.dofT = c.dof || 0; }
    else if (free || (!this.shot && !B)) {
      if (g.form === 'drive' || g.form === 'ride' || g.form === 'fly') this.vehicleCam(dt); else this.followCam(dt);
      // a trace of depth of field far behind the action
      this.dofT = FEEL.dof && this.R.q.dof > 8 && g.form === 'foot' && S.L.scale === 1 ? T.playDofK : 0; this.dofFar = S.inside ? T.playDofInM : T.playDofOutM;
    } else {
      const s = this.shot; s.t += dt;
      if (s.subj && !s.subj.gone && s.off) { const H = this.head(s.subj, _b).add(s.off); if (Math.abs(H.y - s.l.y) > 0.2 && !DOWN.has(s.subj.pose)) s.track = true;
        if (s.track || s.subj.speed > 0.3 || s.subj.pose === 'puppet' || S.carry) { _c.subVectors(H, s.l).multiplyScalar(this.snap ? 1 : 1 - Math.exp(-5 * dt)); s.l.add(_c); s.p.add(_c); } }
      const u = 1 - Math.exp(-s.t * 0.25), mv = FEEL.handheld ? this.opts.motion : 0;
      this.camPos.lerpVectors(s.p, s.l, (s.push || 0) * u * (0.3 + 0.7 * mv)); this.camLook.copy(s.l);
      this.fov = s.fov * (1 - (s.zoomIn || 0) * u) * (1 - this.kick * 0.06 * mv);
      const amp = s.still || s.look ? 0 : this.camPos.distanceTo(this.camLook) * 0.004 * mv;
      this.camLook.x += Math.sin(this.time * 0.7) * amp; this.camLook.y += Math.sin(this.time * 0.9 + 1) * amp;
      this.dofT = FEEL.dof ? (s.dof || 0) : 0;
    }
    const me = this.actors.get(g.p.id);
    if (me && !this.hideMe) me.root.visible = !(this.close || this.shot?.pov);
    if (me && this.shot && !this.shot.pov && !this.cine && this.camPos.distanceTo(this.head(g.p, _b)) < 0.35) me.root.visible = false;
    if (!this.cine) for (const a of this.actors.values()) {
      if (a.c.me || !a.root.visible) continue;
      const d = Math.hypot(a.c.x - this.camPos.x, a.c.z - this.camPos.z);
      if (d < (this.shot ? 0.4 : 1.1) && a.c !== this.shot?.subj) a.root.visible = false;
    }
    this.snap = false;
    cam.position.copy(this.camPos); cam.up.set(0, 1, 0); cam.lookAt(this.camLook);
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerS * dt); this.kick = damp(this.kick, 0, 3, dt);
    const sk = this.trauma * this.trauma * this.opts.shake, tt = this.time * 30;
    if (sk > 0.001) { const n = k => Math.sin(tt * 1.1 + k) * 0.6 + Math.sin(tt * 2.3 + k * 2) * 0.4; cam.translateX(n(1) * sk * T.shakeMaxM); cam.translateY(n(2) * sk * T.shakeMaxM); cam.rotateZ(n(3) * sk * T.shakeMaxDeg * 0.0175); }
    let fov = this.fov; if (cam.aspect < 1.2 && !(this.shot?.raw && !this.cine)) fov = Math.min(95, fov * (1 + (1.2 - cam.aspect) * 0.6));
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    R.focus.set(g.p.x, g.p.y, g.p.z); if (this.shot && !this.cine && this.shot.subj) R.focus.set(this.shot.subj.x, this.shot.subj.y, this.shot.subj.z); else if (this.cine) R.focus.copy(this.camLook);

    this.mapMotes(B);
    this.updateExtras(dt); this.updateBeat(dt); this.updatePeers(dt); this.ambient(dt);
    // soft key on faces in dark places
    const dark = S.inside || S.night || S.M.sunK < 2;
    if (dark && g.form !== 'giant' && g.form !== 'fly') {
      const f = this.shot && !this.cine ? this.camLook : _b.set(g.p.x, g.p.y + 1.4, g.p.z);
      _c.subVectors(this.camPos, f); const d = Math.min(_c.length(), 4); _c.normalize();
      _a.set(f.x + _c.x * d * 0.6 + _c.z * 0.8, f.y + 0.5, f.z + _c.z * d * 0.6 - _c.x * 0.8);
      // never inside or hard against a wall, where it would burn a spot
      if (S.inside) { this.fit(f, _a); _a.lerp(f, 0.25); }
      this.key.x = _a.x; this.key.y = _a.y; this.key.z = _a.z;
      this.key.p = (S.night ? 3.2 : 2) * (g.o.torch ? 0.4 : 1) * (S.inside ? clamp(_a.distanceTo(f) / 1.6, 0.35, 1) : 1); this.lights.push(this.key);
    }
    if (R.torch.visible) { const a = free ? this.yaw : g.p.a; R.torch.position.set(g.p.x - Math.cos(a) * 0.2, g.p.y + 1.5, g.p.z + Math.sin(a) * 0.2); R.torch.target.position.set(g.p.x + Math.sin(a) * 10, g.p.y + 0.6 - (free ? this.pitch * 4 : 0), g.p.z + Math.cos(a) * 10); R.torch.target.updateMatrixWorld(); }
    S.update(dt, cam, this.fx, g);
    this.fx.update(dt); this.ground(g, S);
    R.extra = [...this.fx.lights, ...this.lights];
    this.grade(dt);
    R.render(dt);
  }
  // Contact shadows under everyone standing in view.
  ground(g, S) {
    const C = this.contact; C.begin();
    if (!S.L.boat && S.L.zones.length && g.form !== 'fly' && g.form !== 'giant' && S.L.surface !== 'none') {
      const k = S.inside ? 0.6 : S.night ? 0.5 : 0.45, wet = S.water ? (S.water.y || 0) : -1e9;
      const one = (a, feet) => {
        if (!a.root.visible || a.u.uFx.value.y > 0.2 || a.u.uFx.value.z > 0) return;
        const p = a.root.position; if (p.y < wet - 0.1 || p.distanceToSquared(this.camPos) > 1600) return;
        a.root.updateMatrixWorld(); C.body(a, p.y, k, feet);
      };
      for (const a of this.actors.values()) if (a !== this.avatar?.rider && !(a.c.me && (g.form === 'swim' || this.avatar))) one(a, true);
      for (const a of this.extras) one(a, !!this.R.q.detail);
      if (g.form === 'drive') C.add(g.p.x, g.p.y, g.p.z, 1.6, 4.4, 0.8, g.p.a);
      else if (g.form === 'ride') C.add(g.p.x, g.p.y, g.p.z, 0.4, 1.1, 0.6, g.p.a);
      else if (g.form === 'germ') C.add(g.p.x, g.p.y, g.p.z, 0.45, 0.55, 0.6, g.p.a);
    }
    C.end();
  }
  ambient(dt) {
    const g = this.g, S = this.S, fx = this.fx, B = g.beat, t = this.time, R = this.rand;
    // Sunshine
    this.glintT -= dt;
    const buddy = ['unthinkable', 'blood'].includes(this.scene.ch?.id) || (this.scene.id === 'edge' && !g.cast.red?.pose);
    let on = 0;
    if (B?.light) { this.glint.set(B.light.x + Math.sin(t * 2) * 0.2, B.light.y + Math.sin(t * 3) * 0.15, B.light.z); on = 1; }
    else if (this.glintT > 0 || buddy || B?.k === 'feed') {
      const a = (this.glintA || 0) + t * 0.8, c = B?.k === 'feed' && this.shot ? this.shot.l : _a.set(g.p.x, g.p.y + 1.6, g.p.z);
      _b.set(c.x + Math.cos(a) * 0.7, c.y + 0.2 + Math.sin(t * 2.3) * 0.15, c.z + Math.sin(a) * 0.7);
      if (this.glint.distanceTo(_b) > 20) this.glint.copy(_b); else this.glint.lerp(_b, 1 - Math.exp(-4 * dt));
      on = this.glintT > 0 || B?.k === 'feed' ? 1 : 0.35;
    }
    if (on) {
      const q = this.glint, fl = 0.8 + Math.sin(t * 9) * 0.2;
      const near = clamp(q.distanceTo(this.camPos) / 4, 0.3, 1.2);
      fx.sprite(q.x, q.y, q.z, 0.16 * fl * near, GOLD, 1.2 * on); fx.sprite(q.x, q.y, q.z, 0.035 * near, 0xffffff, 4 * on);
      if (R() < dt * 20 * on) fx.emit({ x: q.x, y: q.y, z: q.z, vx: R.range(-0.2, 0.2), vy: R.range(-0.3, 0.1), vz: R.range(-0.2, 0.2), life: 1.2, size: 0.02, grow: 0, col: GOLD, gain: 4 });
      Object.assign(this.sunL, { x: q.x, y: q.y, z: q.z, p: 1.2 * on }); this.lights.push(this.sunL);
    }
    if (this.shot?.links) for (const [A, C] of this.shot.links) fx.beam(A.x, A.y, A.z + 0.05, C.x, C.y, C.z + 0.05, 0.02, 0x30e070, 1.6);
    for (const f of this.flyers) {
      f.t += dt; const u = clamp(f.t / f.life, 0, 1);
      if (f.beam) { const [a, b] = f.beam; fx.beam(a.x, a.y, a.z, b.x, b.y, b.z, 0.04 * (1 - u) + 0.005, f.c, 5); }
      else { f.m.visible = f.t > 0; f.m.position.lerpVectors(f.a, f.b, u); f.m.position.y += Math.sin(u * Math.PI) * f.arc; f.m.rotation.x += dt * 15; }
      if (u >= 1) { f.m?.removeFromParent(); f.end?.(); f.dead = true; }
    }
    this.flyers = this.flyers.filter(f => !f.dead);
    const c = this.camPos;
    if (S.rain) for (let i = 0; i < 260 * S.rain * fx.k * dt; i++) fx.emit({ x: c.x + R.range(-12, 12), y: c.y + R.range(4, 10), z: c.z + R.range(-12, 12), vx: 1, vy: -16, life: 0.8, size: 0.008, stretch: 0.03, col: 0xaabbcc, gain: 0.5, a: 0.5 });
    if (S.ash && R() < dt * 30 * fx.k) fx.emit({ x: c.x + R.range(-15, 15), y: c.y + R.range(-1, 8), z: c.z + R.range(-15, 15), vx: R.range(0.2, 1), vy: R.range(-0.5, 0.2), vz: R.range(-0.3, 0.3), life: 5, size: 0.03, col: 0xff7040, gain: 2, fadeIn: 0.2 });
    const prey = S.things.prey; if (prey?.b && (this.preyDie || g.from > g.scene.beats.findIndex(b => b.kind === 'bite'))) { prey.b.die = Math.min(1, prey.b.die + dt * 0.8); prey.b.v = 0; if (prey.b.die >= 1) prey.obj.visible = false; }
  }
  updatePeers(dt) {
    for (const [id, v] of this.peerV) if (!this.peers.some(p => p.id === id)) { v.dispose(); this.peerV.delete(id); }
    // colleagues stay out of the way of close coverage
    if (this.g.form !== 'foot' || (this.shot && !this.shot.fixed)) { for (const v of this.peerV.values()) v.root.visible = false; return; }
    for (const p of this.peers) {
      let v = this.peerV.get(p.id);
      if (!v) { if (!LIB.bodies.has('agent')) { loadBody('agent').catch(() => {}); continue; } v = new Actor('agent', { ghost: 0.35, seed: p.id }); this.root.add(v.root); this.peerV.set(p.id, v); }
      const col = [0x60c0ff, 0x80ffa0, 0xffa060, 0xd080ff, 0xff6080, 0xffe060, 0x60ffe0, 0xffffff][p.id % 8];
      v.root.visible = Math.hypot(p.x - this.camPos.x, p.z - this.camPos.z) > 1;
      v.root.position.set(p.x, p.y, p.z); v.root.rotation.y = p.yaw; v.speed = p.speed; v.talkT = p.a === 2 ? 1 : 0;
      if (p.a === 3 && v.lastA !== 3) v.play('interact', { dur: 0.8, upper: true }); v.lastA = p.a;
      v.update(dt); this.fx.decal(p.x, p.y, p.z, 0.5, col, { a: 0.6 }); this.fx.sprite(p.x, p.y + 2.05, p.z, 0.12, col, 2);
    }
  }
  grade(dt) {
    const g = this.g, B = g.beat, F = this.R.fx, G = this.R.post.grade, fl = this.opts.flash;
    this.hurtV = damp(this.hurtV, 0, 3, dt); this.flashV = damp(this.flashV, 0, 5, dt); this.glitch = damp(this.glitch, 0, 2, dt); this.edge = damp(this.edge, 0, 1.5, dt);
    if (this.wipeHold > 0) { this.wipeV = damp(this.wipeV, this.wipeT, 6, dt); if (this.wipeV > this.wipeT * 0.9) this.wipeHold -= dt; } else this.wipeV = damp(this.wipeV, 0, 1.6, dt);
    this.white = Math.max(0, this.white - dt * 0.6); this.lidsK = damp(this.lidsK || 0, 0, 0.8, dt);
    if (this.blackT) this.black = Math.min(1, this.black + dt * 1.5);
    this.thermal = damp(this.thermal, this.thermalT, 3, dt); this.mono = damp(this.mono, this.monoT || 0, 2, dt);
    let lids = Math.max(g.eyes, this.lidsK), edge = this.edge, hurt = this.hurtV * 0.6, wipe = this.wipeV, spiral = 0, glitch = this.glitch;
    if (g.shown.has('eyes')) lids = Math.max(lids, 0.72);
    if (B) {
      if (B.danger) hurt = Math.max(hurt, B.danger * 0.5);
      if (B.strain) { edge = Math.max(edge, B.strain * 0.7); this.edgeCol.set(B.k === 'go' ? 0xfff0e0 : 0xff6040); }
      if (B.k === 'hold') { const o = B.in ? 0.1 : 0.5; if (B.kind === 'spiral') spiral = 0.5 + B.prog * 0.5; else if (B.kind === 'purge') wipe = Math.max(wipe, 0.25 + o * 0.6); else if (B.kind === 'overload' || B.kind === 'resist' || B.kind === 'sync') { glitch = Math.max(glitch, o * 0.6); edge = Math.max(edge, o); this.edgeCol.set(B.kind === 'sync' ? 0x8060ff : 0xff3020); } else edge = Math.max(edge, o * 0.5); }
      if (B.k === 'recall') { wipe = Math.max(wipe, B.kind === 'empty' ? 0.14 : 0.06); }
      if (B.glare?.st === 'on') { edge = Math.max(edge, 0.8); this.edgeCol.set(0xfff0e0); }
    }
    if (g.failed) wipe = Math.max(wipe, 0.6);
    this.lids = damp(this.lids, lids, 10, dt); this.spiral = damp(this.spiral, spiral, 3, dt);
    F.hurt = hurt * Math.max(0.3, fl); F.flash = this.flashV * fl; F.glitch = fl > 0 ? Math.min(1, glitch) * (0.25 + 0.75 * fl) : 0;
    F.wipe = wipe; F.lids = this.lids; F.mnestic = damp(F.mnestic, g.dose > 0 ? 0.6 : 0, 3, dt); F.spiral = this.spiral * Math.max(0.4, fl);
    F.thermal = this.thermal; F.mono = this.mono; F.edge = edge * (0.4 + 0.6 * fl) * 0.6; G.uEdge.value.set(this.edgeCol.r, this.edgeCol.g, this.edgeCol.b, F.edge);
    F.blur = g.form === 'drive' || g.form === 'fly' ? 0.03 * this.opts.motion : 0;
    if (!!this.dofFar !== !!F.dofFar) this.dof = 0;
    this.dof = damp(this.dof, this.dofT * T.dofK, 6, dt); F.dof = this.dof; F.dofFar = this.dofFar || 0; F.focus = Math.max(0.5, this.camPos.distanceTo(this.camLook));
    if (this.white > this.fade && this.white > 0.01) { G.uFadeCol.value.setScalar(0.6 + 0.4 * fl); F.fade = this.white * (0.5 + 0.5 * fl); }
    else { G.uFadeCol.value.setRGB(0, 0, 0); F.fade = Math.max(this.fade, this.black); }
  }
  project(x, y, z, out = {}) {
    _p.set(x, y, z).project(this.R.cam);
    out.x = (_p.x * 0.5 + 0.5) * this.w; out.y = (-_p.y * 0.5 + 0.5) * this.h; out.behind = _p.z > 1; out.vis = !out.behind && Math.abs(_p.x) < 1 && Math.abs(_p.y) < 1;
    return out;
  }
  // Screen position of an aiming mote, and the reverse.
  moteScreen(B, m) {
    if (B.k === 'sketch') return this.project(m.at.x, m.at.fy + m.at.y, m.at.z);
    const q = this.aimPoint(B, m.x, m.y, _b); return this.project(q.x, q.y, q.z);
  }
  // Sketching aims at things far apart in the world, so its cursor lives in screen space.
  mapMotes(B) {
    if (B?.mode !== 'aim' || !this.shot?.still || this.cine) return;
    let unit;
    if (B.k === 'sketch') { for (const m of B.motes) { const s = this.moteScreen(B, m); Object.assign(m, this.toAim(B, s.x, s.y)); } unit = this.aimK(); }
    else { const F = this.aimFrame(B); if (!F) return; B.kx = F.w / F.h; const o = this.moteScreen(B, { x: 0, y: 0 }), u = this.moteScreen(B, { x: 0, y: 0.5 }); unit = Math.hypot(u.x - o.x, u.y - o.y) * 2; }
    B.minR = unit > 1 ? T.aimMinPx / unit : 0;
  }
  // pixels per cursor unit; the simulation weighs x by 1.6
  aimK() { return Math.max(this.w / 3.2, this.h / 2); }
  curScreen(B) {
    if (B.k === 'sketch') { const k = this.aimK(); return { x: this.w / 2 + B.cur.x * 1.6 * k, y: this.h / 2 - B.cur.y * k }; }
    return this.moteScreen(B, B.cur);
  }
  aimPx(B) {
    const r = Math.max((B.k === 'shoot' ? T.aimRadius : B.k === 'sketch' ? T.catchRadius * 1.3 : T.catchRadius * (this.g.perks.has('anchor') && B.k === 'recall' ? T.perkAnchorK : 1)) * this.g.window, B.minR || 0);
    if (B.k === 'sketch') return Math.min(r * this.aimK(), Math.min(this.w, this.h) * 0.12);
    const o = this.moteScreen(B, { x: 0, y: 0 }), u = this.moteScreen(B, { x: 0, y: r }); return clamp(Math.hypot(u.x - o.x, u.y - o.y), 10, 120);
  }
  toAim(B, sx, sy) {
    if (B.k === 'sketch') { const k = this.aimK(); return { x: (sx - this.w / 2) / (1.6 * k), y: (this.h / 2 - sy) / k }; }
    // intersect the pointer ray with the aiming plane
    const F = this.aimFrame(B); if (!F) return { x: 0, y: 0 };
    const cam = this.R.cam, n = _c.crossVectors(F.r, F.u);
    _p.set(sx / this.w * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize();
    const den = _p.dot(n), t = Math.abs(den) > 1e-4 ? _b.subVectors(F.c, cam.position).dot(n) / den : -1;
    if (t <= 0) return { x: B.cur.x, y: B.cur.y };
    const q = _p.multiplyScalar(t).add(cam.position).sub(F.c);
    return { x: q.dot(F.r) / F.w, y: q.dot(F.u) / F.h };
  }
  // Ground point under a screen position.
  pickGround(sx, sy) {
    const cam = this.R.cam; _p.set(sx / this.w * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize();
    const y = this.g.p.y; if (_p.y > -0.02) return null; const t = (y - cam.position.y) / _p.y; if (t > 200 * this.S.L.scale) return null;
    return { x: cam.position.x + _p.x * t, z: cam.position.z + _p.z * t };
  }
}
const _p = V3();
const L_tight = S => S.L.tight && S.L.cams.open;

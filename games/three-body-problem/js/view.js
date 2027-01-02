// Draws a scene: people, sky, instruments, effects and the camera that films them.
import * as THREE from './gfx/three.js';
import { Renderer } from './gfx/renderer.js';
import { loadCommon, loadSurfs, TEX } from './gfx/mats.js';
import { loadTex, loadPack } from './gfx/assets.js';
import { feelingOf, reactionTo, spellTrack } from './acting.js';
import { loadModels, model, MODELS } from './gfx/models.js';
import { BOUNDS } from './gfx/modelindex.js';
import { Actor, loadBody, loadClips, trimBodies, LIB, turn, grip, arm, setRot } from './gfx/actors.js';
import { Fx } from './gfx/fx.js';
import { Crowd, STANCES, loadCrowd } from './gfx/crowd.js';
import { Contact } from './gfx/contact.js';
import { GUNS, mountGun, dropGun, holdGun, muzzle, aimGun } from './gfx/guns.js';
import { buildSet } from './world/sets.js';
import { faceKey } from './world/lighting.js';
import { Heavens, SKIES, dirOf } from './gfx/heavens.js';
import { Sheet, Tuner, Orrery, Billiards } from './gfx/scope.js';
import { along } from './beats.js';
import { walk } from './campaign.js';
import { bodyOf, EMO } from './cast.js';
import { VOICES } from './voices.js';
import { T, FEEL } from './tuning.js';
import { clamp, lerp, damp, dampAngle, wrap, rng } from './util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V3(), _b = V3(), _c = V3(), _m = new THREE.Matrix4();
const DOWN = new Set(['fall', 'pinned', 'lie']);
const GOLD = 0xffc860;
const INTENSE = new Set(['furious', 'angry', 'grieving', 'desperate', 'menacing', 'tender', 'afraid', 'pleading', 'whisper', 'panicked', 'determined', 'shouting']);

export function castOf(scene, L) {
  const ids = new Set([scene.who, ...(scene.o.cast || []).map(c => c.split('@')[0]), ...Object.keys(L.cast)]);
  walk(scene.beats, b => { if (b.c === 'enter') ids.add(b.a[0]); });
  return [...new Set([...[...ids].map(i => bodyOf(i, scene)), ...L.extras.map(e => e.body), ...(L.crowd || [])])].filter(Boolean);
}
export function modelsOf(scene, S) {
  const m = new Set(['hand']);
  if (Object.values(S.L.spots).some(s => s.hold === 'orb')) m.add('orb');
  if (S.avatar) m.add(S.avatar);
  if (scene.o.form === 'drive') { m.add('veh'); m.add('lorry'); }
  walk(scene.beats, b => { if (b.k === 'recall' && b.kind === 'debris') m.add('rock'); if (b.k === 'track' && b.kind === 'bird') m.add('bird'); });
  return [...m];
}
const FLYCOL = { signal: 0xffb060, etch: 0x60d0ff, intercept: 0xff5060 };
// Layers whose arrival deserves a look of its own.
const REVEALS = { beam: 'beam', fall: 'fall', shaft: 'shaft', formation: 'aim', computing: 'aim', lockup: 'lockup', cut: 'cut', ship: 'ship', swing: 'press', halt: 'press', ring: 'ring', ignition: 'fleet', earth: 'earth', sophon: 'sophon', troops: 'troops', wave: 'code', zither: 'zither', swarm: 'swarm', syzygy: 'sky' };

function wield(a, w) {
  a.drop('R'); dropGun(a); if (a.orb) { a.orb.removeFromParent(); a.orb = null; a.ik = null; }
  a.wielding = w; a.prop = null; if (!w || !MODELS[w]) return;
  const m = model(w, 0x808080, { shadow: false });
  if (GUNS[w]) mountGun(a, w, m);
  else if (w === 'orb') {
    // carried before the chest in both hands
    const k = a.def.leg / 0.9; m.scale.setScalar(0.6); m.position.set(0, 1.12 * k, 0.3 * k); a.root.add(m); a.orb = m;
    a.grasp('L', V3(0.1, 1.08 * k, 0.3 * k), V3(-0.2, 0.3, 1), V3(-1, 0.6, 0)); a.grasp('R', V3(-0.1, 1.08 * k, 0.3 * k), V3(0.2, 0.3, 1), V3(1, 0.6, 0));
  } else a.hold(m, 'R', { rot: [0, Math.PI / 2, 0] });
  a.prop = m;
}
const fire = a => { if (a?.gun) a.gun.kick = 1; };
// Mouth shapes baked for the lines of a chapter. Lines without them are mouthed from their spelling.
const SILENT = { hz: 25, data: new Uint8Array(1) };
async function loadLips(ch) {
  if (!VOICES[ch]) return null;
  try { const pk = await loadPack(`lips/${ch}.bin`); return { hz: pk.meta.hz, of: id => { const r = pk.meta.lines[id]; return r ? { hz: pk.meta.hz, data: pk.u8(r) } : null; } }; } catch { return null; }
}

export class View {
  // The one way the game makes its view, so that a renderer which starts asynchronously can take this place.
  static async create(canvas, level) { return new View(new Renderer(canvas, level)); }
  constructor(canvas, level) {
    this.R = canvas.cam ? canvas : new Renderer(canvas, level);
    this.opts = { shake: 1, flash: 1, motion: 1 };
    this.camPos = V3(); this.camLook = V3(); this.fov = 50; this.yaw = 0; this.pitch = 0.12; this.zoom = 1;
    this.trauma = 0; this.fade = 1; this.fadeCol = new THREE.Color(0); this.gen = 0; this.lights = []; this.peers = []; this.peerV = new Map(); this.sky = new Heavens(this.R);
    this.reset();
  }
  reset() {
    Object.assign(this, { trauma: 0, hurtV: 0, flashV: 0, glitch: 0, wipeV: 0, lids: 0, white: 0, black: 0, edge: 0, edgeCol: new THREE.Color(1, 0, 0), thermal: 0, mono: 0, spiral: 0, frost: 0, gain: 1, dof: 0, focusD: 5, shot: null, shotN: 0, lastWho: '', snap: true, time: 0, stopLook: 0, kick: 0, blackT: 0, monoT: 0, lidsK: 0, walked: false, lastVoice: null, forceShot: null, lookNext: null, burst: 0, piv: null, skyNext: null, reveal: null, quake: 0, gaze: 0, pluck: 0 });
    this.rand = rng(17); this.flyers = []; this.later = []; this.fading = [];
  }
  async load() { await Promise.all([loadCommon(), loadClips(), loadModels(['hand']), loadTex('mat/earth.webp', { max: 1024 }).then(t => { TEX.earth = t; })]); this.fx = new Fx(this.R.scene, this.R.q.fx); this.contact = new Contact(this.R.scene); }
  setQuality(q) { this.R.setQuality(q); this.fx.dispose(); this.fx.group.removeFromParent(); this.fx = new Fx(this.R.scene, this.R.q.fx); }
  resize(w, h, dpr) { this.w = w; this.h = h; this.R.resize(w, h, dpr); }
  preload(scene) { const S = buildSet(scene); return Promise.all([loadModels([...S.props.map(p => p.name), ...S.need, ...modelsOf(scene, S)]), loadSurfs(S.k.need), ...castOf(scene, S.L).map(loadBody), S.L.crowd && loadCrowd()]); }

  async enter(scene) {
    const gen = ++this.gen, S = buildSet(scene, this.R), cast = castOf(scene, S.L);
    const lips = (this.R.q.look || 0) > 0 ? loadLips(scene.ch.id) : null;
    await Promise.all([loadModels([...S.props.map(p => p.name), ...S.need, ...modelsOf(scene, S)]), loadSurfs(S.k.need), ...cast.map(loadBody), S.L.crowd && loadCrowd(), lips]);
    if (gen !== this.gen) return null;
    this.clear();
    await S.finish();
    trimBodies(new Set(cast), this.R.q.detail ? 16 : 10);
    this.S = S; this.scene = scene; this.reset(); this.lips = await lips; this.speaker = '';
    if (this.R.canvas?.dataset) Object.assign(this.R.canvas.dataset, { set: S.id, speaker: '' });
    this.actors = new Map(); this.root = new THREE.Group(); S.group.add(this.root);
    this.sky.attach(S);
    this.extras = S.L.extras.filter((e, i) => this.R.q.crowd >= 0.8 || i % 2 === 0 || e.layer || e.slump || e.keep).map((e, i) => {
      const a = new Actor(e.body, { still: !this.R.q.detail, seed: i * 1.37, shadow: !!this.R.q.detail && i < 8, idle: e.clip && e.clip !== 'lie' ? e.clip : undefined, ghost: e.ghost, tint: e.tint });
      a.root.position.set(e.x, e.y, e.z); a.root.rotation.y = e.a; a.e = e; a.i = i;
      if (e.clip === 'lie') { if (a.face) a.face.shut = true; a.setPose('lie', 0); a.update(0); }
      if (a.face && e.slump) a.face.shut = true;
      if (a.face && e.raise) { a.face.mood = feelingOf('angry'); a.face.k = 0.6; }
      if (e.slump) { a.rate = 0; a.mod = P => { turn(P, 'spine', 1, 0, 0, 0.25); turn(P, 'chest', 1, 0, 0, 0.2); turn(P, 'neck', 1, 0, 0, 0.35); turn(P, 'head', 1, 0, 0, 0.3); turn(P, 'head', 0, 0, 1, 0.2); }; a.update(0); }
      if (e.chop) { wield(a, 'axe'); a.next = i * 0.7; }
      if (e.clip === 'armed') { wield(a, 'pistol'); a.gun.aim = true; }
      if (e.from) { a.root.position.set(e.from[0], e.y, e.from[1]); a.wait = e.delay || 0; }
      if (e.gate !== undefined) {
        a.flags = [0xf0f0f0, 0x0a0a0a].map((c, j) => { const m = model('flag', c, { shadow: false }); m.scale.setScalar(1.1); if (j) m.scale.x *= -1; a.root.add(m); return { m, up: 0 }; });
      }
      this.root.add(a.root); return a;
    });
    this.crowds = (S.crowds || []).map(c => new Crowd(this.root, c.people, c, this.R.q));
    this.fx.smokeTint.setScalar(S.night || S.inside ? 0.15 : 0.6);
    this.key = { x: 0, y: 0, z: 0, c: new THREE.Color(S.M.sun).lerp(new THREE.Color(1, 1, 1), 0.5), r: 6, k: 1, p: 0, quiet: true };
    this.R.time = 10; this.R.torch.visible = false; this.R.torch.intensity = 0; this.R.fx.gain = 1;
    // boxes that can stand between a camera and its subject
    this.blocks = [];
    for (const p of S.props) {
      const b = BOUNDS[p.name], s = p.s, h = (b[4] - b[1]) * s; if (p.layer || p.rx || p.rz || h < 0.3 || h > 6 || (b[3] - b[0]) * s > 8 || p.name === 'soldier' || p.name === 'wheat' || p.name === 'canopy') continue;
      const cx = (b[0] + b[3]) / 2 * s, cz = (b[2] + b[5]) / 2 * s, c = Math.cos(p.ry), n = Math.sin(p.ry);
      this.blocks.push({ x: p.x + cx * c + cz * n, z: p.z - cx * n + cz * c, c, n, hw: (b[3] - b[0]) / 2 * s, hd: (b[5] - b[2]) / 2 * s, y0: p.y + b[1] * s, y1: p.y + b[4] * s });
    }
    this.form = null; this.avatar = null; this.hideMe = false; this.beatV = null;
    const far = S.inside && S.mood !== 'office' && !S.windows.some(w => !w.fake) ? 600 : 9000;
    this.R.cam.near = scene.o.form === 'fly' ? 0.5 : 0.08; this.R.cam.far = far; this.R.cam.updateProjectionMatrix();
    return S;
  }
  bind(g) {
    this.g = g; this.yaw = g.p.a; this.pitch = this.S?.gaze ? -this.S.gaze * 0.5 : 0.12;
    if (g.sky && g.sky !== this.sky.name) this.sky.set(g.sky, true);
    this.syncCast();
  }
  // Bring the set up to date after resuming partway through.
  restore() {
    const g = this.g, S = this.S; this.yaw = g.p.a;
    this.syncSet();
    for (const b of g.scene.beats.slice(0, g.from)) if (b.c) S.onCmd?.(b.c, b.a);
    if (g.dark) this.black = 1;
    this.syncCast(); this.cut();
  }
  syncSet() {
    const g = this.g, S = this.S;
    for (const n in S.layers) if (g.shown.has(n) !== S.layers[n].on) S.show(n, g.shown.has(n), true);
    if (g.sky !== this.sky.name) this.sky.set(g.sky, true);
    for (const a of this.extras) if (a.e.from && g.shown.has(a.e.layer)) a.root.position.set(a.e.x, a.e.y, a.e.z);
    this.skyNext = this.reveal = null;
  }
  clear() {
    if (this.actors) for (const a of this.actors.values()) a.dispose();
    for (const a of this.extras || []) a.dispose();
    for (const c of this.crowds || []) c.dispose(); this.crowds = [];
    for (const v of this.peerV.values()) v.dispose(); this.peerV.clear();
    const V = this.beatV; (V?.inst?.dispose ? V.inst : V?.inst?.S)?.dispose(); V?.sheet?.dispose(); for (const f of this.fading || []) f.dispose(); this.beatV = null; this.sky.clear();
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
    a = new Actor(body, { seed: this.actors.size * 1.9 });
    a.c = c; a.idle0 = a.base; a.poseNow = ''; a.emo = null;
    if (this.S.L.spots[c.at]?.violin) a.plays = true;
    this.root.add(a.root); this.actors.set(c.id, a); return a;
  }
  syncCast() { for (const c of this.g.people) this.actor(c); }
  head(c, out = V3()) {
    const a = this.actors.get(c.id);
    if (a && a.root.visible && a.posed) { a.bone('head').getWorldPosition(out); out.y += 0.08; return out; }
    return out.set(c.x, c.y + (this.S?.carry || 0) + (DOWN.has(c.pose) ? 0.3 : c.pose === 'sit' ? 1.25 : c.pose === 'pray' ? 1.2 : 1.6), c.z);
  }
  setPose(a, pose, now) {
    if (a.poseNow === pose) return;
    const was = a.poseNow; a.poseNow = pose; a.over = null; a.mod = null;
    if (a.pose) a.setPose(null, 0.2);
    if (a.praying) { a.ik = null; a.praying = false; }
    if (DOWN.has(was)) { a.stop(0.2); if (!now && !pose) a.play('getup', { dur: 1 }); }
    switch (pose) {
      case 'sit': a.set('sit', now ? 0 : 0.4); break;
      case 'aim': a.set(a.idle0, 0.2); break;
      case 'fall': a.play('death', { hold: true, from: now ? 2.4 : 0.3, speed: 1.3, fade: now ? 0 : 0.1 }); break;
      case 'lie': a.play('death', { hold: true, from: now ? 2.4 : 0, speed: 0.6, fade: now ? 0 : 0.2 }); break;
      case 'pray': {
        a.set('kneel', now ? 0 : 0.5); a.praying = true;
        a.mod = P => { turn(P, 'neck', 1, 0, 0, 0.15); turn(P, 'head', 1, 0, 0, 0.2); };
        break;
      }
      default: a.set(a.idle0, 0.3);
    }
  }
  updateActor(a, dt) {
    const c = a.c, g = this.g;
    a.root.visible = !c.gone && !(c.me && this.hideMe);
    if (!a.root.visible) return;
    this.setPose(a, c.pose, !a.posed);
    if ((a.wielding || null) !== (c.hold || null)) wield(a, c.hold || null);
    let y = c.y;
    if (this.S.carry) {
      // everything is lifting off the ground
      const up = this.S.carry; y += up + Math.sin(this.time * 0.8 + a.t) * Math.min(0.3, up * 0.1);
      if (up > 0.4 && a.pose !== 'puppet') a.setPose('puppet', 1.2);
    }
    a.root.position.set(c.x, y, c.z);
    a.root.rotation.y = a.posed && !this.snap ? dampAngle(a.root.rotation.y, c.a, c.me ? 20 : 10, dt) : c.a;
    a.speed = c.speed;
    if (a.plays && !a.vio && !c.route) { a.root.updateMatrixWorld(true); this.violin(a, true); }
    // speech and attention
    const L = g.line, speaking = L && L.b.w === c.id && !L.thought;
    a.talkT = speaking ? 1 : 0; a.jaw = speaking && this.voiceLevel ? this.voiceLevel() : -1;
    this.perform(a, L, speaking, dt);
    if (a.vio) {
      const F = a.vf, s = 0.24 + Math.sin(this.time * 2.6) * 0.12, frog = a.bowM.position.copy(F.at).addScaledVector(F.dir, -s);
      a.grasp('R', frog, F.rf, F.rp, [-1, -0.8, -0.2]); a.grasp('L', F.neck, F.lf, F.lp, [-0.3, -1, 0.3]);
      a.lookT = a.pitchT = a.tiltT = 0; a.update(dt); if (!a.posed) { a.posed = true; a.root.updateMatrixWorld(true); } return;
    }
    const free = (!c.pose || c.pose === 'sit') && !a.orb && !a.pose;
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
    if (this.S.observe && !c.me && !speaking && Math.abs(c.x - g.p.x) > 3) at = g.present.find(o => o !== c && Math.abs(o.x - c.x) < 3) || at;
    if (a.praying) at = null;
    if (at) { const d = wrap(Math.atan2(at.x - c.x, at.z - c.z) - a.root.rotation.y); a.lookT = Math.abs(d) < 2.2 ? d : 0; if (at.y !== undefined && Math.abs(at.y - c.y) > 0.5 && !speaking) a.pitchT = clamp(-Math.atan2(at.y - c.y, Math.hypot(at.x - c.x, at.z - c.z)), -0.4, 0.4); }
    else a.lookT = 0;
    if (this.gaze > 0 && !speaking && !c.pose) { a.pitchT = -0.4; a.lookT = 0; }
    if (!a.posed) a.fade = 1;
    if (a.gun) {
      const G = a.gun, B = g.beat, t = c.me ? (B?.tgt || (g.partner && !g.partner.gone ? g.partner : g.nearestPerson())) : g.p;
      G.aim = c.pose === 'aim' || (c.me && B?.k === 'act' && B.kind === 'shoot');
      if (G.aim && t) { const q = t.who || t.id ? this.head(t.who || t, _b) : _b.set(t.x, (t.fy || 0) + (t.y ?? 1.3), t.z); aimGun(a, q.x, q.y, q.z); } else G.yawT = G.pitchT = 0;
    }
    a.update(dt);
    if (a.praying && !a.ik) { a.root.updateMatrixWorld(true); const q = a.root.worldToLocal(a.bone('chest').getWorldPosition(V3())); a.grasp('L', V3(0.02, q.y + 0.05, q.z + 0.25), V3(0, 1, 0.3), V3(-1, 0, 0)); a.grasp('R', V3(-0.02, q.y + 0.05, q.z + 0.25), V3(0, 1, 0.3), V3(1, 0, 0)); a.update(0); }
    if (a.gun) holdGun(a, dt, !a.act && (!c.pose || c.pose === 'aim' || c.pose === 'sit') && !a.pose);
    if (!a.posed) { a.posed = true; a.root.updateMatrixWorld(true); }
  }
  // Who is speaking which line, and how far into it.
  speaking() {
    const L = this.g?.line; if (!L) return null;
    const t = this.voiceClock ? this.voiceClock(L) : -1;
    return { who: L.b.w, id: L.b.id, t: t >= 0 ? t : L.t, voiced: t >= 0, emotion: L.b.e };
  }
  // The face each person wears: their own line's feeling and speech, or a share of what they hear.
  perform(a, L, speaking, dt) {
    const c = a.c, g = this.g, F = a.face;
    a.speech = speaking ? this.speaking() : null;
    if (!F) return;
    F.shut = DOWN.has(c.pose); a.far = a.root.position.distanceToSquared(this.camPos) > T.faceFarM ** 2;
    F.track = null;
    if (L && L.b.w === c.id) {
      F.mood = a.felt = feelingOf(L.b.e); F.k = 1; a.feltAt = this.time;
      if (speaking) {
        if (a.speech.voiced) { F.track = (L.lips === undefined ? (L.lips = this.lips?.of(L.b.id) || null) : L.lips); F.t = a.speech.t; }
        else if (L.held) F.track = SILENT;
        else if (a.jaw < 0) { F.track = L.spelt ||= spellTrack(L.b.t, Math.min(L.dur, 30)); F.t = L.t; }
      }
      return;
    }
    const by = L && !L.thought && g.cast[L.b.w];
    const heard = by && !by.gone && Math.hypot(by.x - c.x, by.z - c.z) < 8 && (c.me || (by.me && (!g.partner || g.partner === c)));
    if (a.felt && this.time - a.feltAt < T.lingerS && !(heard && reactionTo(L.b.e))) { F.mood = a.felt; F.k = T.lingerFeelK; }
    else if (heard) { F.mood = reactionTo(L.b.e); F.k = T.hearFeelK; }
    else { F.mood = null; F.k = 0; }
    // listeners nod along now and then
    if (heard && L.t > 1.5 && (!c.pose || c.pose === 'sit')) {
      a.hearT = (a.hearT ?? T.hearNodS * (0.3 + F.R())) - dt;
      if (a.hearT < 0) { a.hearT = T.hearNodS * (0.6 + F.R()); if (!['angry', 'furious', 'shouting', 'menacing', 'disgusted'].includes(L.b.e)) a.nod(); }
    }
  }
  updateExtras(dt) {
    const g = this.g; this.frame = (this.frame || 0) + 1;
    for (const a of this.extras) {
      const e = a.e; let vis = true;
      if (e.layer) vis = g.shown.has(e.layer);
      const P = a.root.position;
      if (vis && e.from) {
        if (a.wait > 0) { a.wait -= dt; vis = false; }
        else {
          const dx = e.x - P.x, dz = e.z - P.z, l = Math.hypot(dx, dz), v = 5.5;
          if (l > 0.1) { const st = Math.min(l, v * dt); P.x += dx / l * st; P.z += dz / l * st; a.root.rotation.y = Math.atan2(dx, dz); a.speed = v; }
          else { a.speed = 0; a.root.rotation.y = dampAngle(a.root.rotation.y, e.a, 8, dt); }
        }
      }
      const d = P.distanceTo(this.camPos);
      a.root.visible = vis && d > (this.shot ? 0.6 : 0.9) && d < 120;
      if (!a.root.visible || e.clip === 'lie') continue;
      if (e.chop && (a.next -= dt) <= 0) { a.next = 1.3 + this.rand() * 0.6; a.play('chop', { dur: 1 }); }
      if (a.flags) {
        const B = g.beat?.k === 'gates' ? g.beat : null, v = !B ? -1 : e.gate < 2 ? B.gate.in[e.gate] : B.out;
        a.flags.forEach((f, j) => {
          f.up = damp(f.up, v === j ? 1 : 0, 10, dt);
          const s = j ? -1 : 1, x = s * (0.3 + f.up * 0.12), y = 1.0 + f.up * 0.85, z = 0.3 - f.up * 0.15;
          f.m.position.set(x, y, z); f.m.rotation.z = -s * (1 - f.up) * 0.5;
          a.grasp(j ? 'R' : 'L', f.m.position, V3(0, 0, 1), V3(-s, 0, 0), [s, -0.6, -0.2]);
        });
      }
      a.acc += dt; const every = d < 12 ? 1 : 3;
      if ((this.frame + a.i) % every === 0 || this.snap) {
        const step = Math.min(a.acc, 0.3);
        if (e.raise) { const st = STANCES[e.raise], u = Math.sin(this.time * st.rate * (0.9 + (a.i % 5) * 0.05) + a.i * 2.4) * 0.5 + 0.5; a.rate = 0; st.pose(a, u * u * (3 - 2 * u)); }
        a.far = d > T.faceFarM * 0.6; a.update(step); a.acc = 0;
        if (a.gun) { aimGun(a, g.p.x * 0.5, 1.3, -4); holdGun(a, step, a.speed < 1); }
      }
    }
  }

  // ---------------------------------------------------------------- other shapes the player takes
  updateForm(dt) {
    const g = this.g, p = g.p, B = g.beat, fx = this.fx;
    if (g.form !== this.form) {
      if (this.avatar) { this.avatar.root.removeFromParent(); this.avatar = null; }
      this.form = g.form; this.hideMe = false;
      if (g.form === 'drive') { const m = model('santana'); this.avatar = { root: m, update: (dt, v) => { for (const n in m.userData.parts) if (n[0] === 'w') m.userData.parts[n].rotation.x += v * dt / 0.35; m.rotation.z = -(this.g.beat?.steer || 0) * 0.04; } }; this.hideMe = true; }
      if (g.form === 'fly') {
        const kind = this.S.avatar, m = kind === 'etcher' ? model('etcher') : kind === 'sophon' ? model('sophon') : new THREE.Group();
        if (kind === 'sophon') m.scale.setScalar(3);
        this.avatar = { root: m, kind, update: dt => { const b = this.g.beat; m.rotation.z = kind === 'etcher' ? -(b?.vx || 0) * 0.025 : m.rotation.z + dt; m.rotation.x = (b?.vy || 0) * 0.015; } };
      }
      if (this.avatar) this.root.add(this.avatar.root);
    }
    const A = this.avatar;
    if (A) {
      A.root.position.set(p.x, p.y, p.z); A.root.rotation.order = 'YXZ';
      A.root.rotation.y = this.snap ? p.a : dampAngle(A.root.rotation.y, p.a - (B?.steer || 0) * 0.12, 8, dt);
      A.update(dt, p.speed);
    }
    if (g.form === 'fly') {
      this.burst = Math.max(0, this.burst - dt * 1.5);
      const kind = A.kind, c = kind === 'etcher' ? FLYCOL.etch : kind === 'sophon' ? FLYCOL.intercept : FLYCOL.signal, k = 1 + this.burst + (B?.boost || 0) * 0.5, t = this.time;
      if (kind === 'signal') {
        fx.sprite(p.x, p.y, p.z, 2.6 * k, c, 1); fx.sprite(p.x, p.y, p.z, 0.9, 0xffffff, 3);
        for (let i = 0; i < 3; i++) { const u = (t * 1.2 + i / 3) % 1; fx.sprite(p.x, p.y, p.z + u * 2, 1.2 + u * 3.5, c, (1 - u) * 0.8, 2); }
      } else if (kind === 'etcher') {
        fx.sprite(p.x, p.y, p.z + 2.2, 2.2 * k, c, 1.5);
        fx.beam(p.x, p.y - 1, p.z, p.x, -32, p.z - 4, 0.25, c, 2.5 * k); fx.sprite(p.x, -31, p.z - 4, 7 * k, c, 1.5);
      } else { fx.sprite(p.x, p.y, p.z, 4 * k, c, 0.9); fx.sprite(p.x, p.y, p.z, 2 + Math.sin(t * 6) * 0.3, c, 1.2, 2); }
      if (B) for (let i = 0; i < 3; i++) fx.emit({ x: p.x + this.rand.range(-0.5, 0.5), y: p.y + this.rand.range(-0.5, 0.5), z: p.z + 1 + i * 0.6, life: 0.35, size: 0.5, grow: 0, col: c, gain: 2.5 });
    }
  }

  // ---------------------------------------------------------------- events
  handle(e) {
    const g = this.g, S = this.S, fx = this.fx; if (!g) return;
    const me = this.actors.get(g.p.id), act = c => c && this.actors.get(c.id);
    const sparks = (q, n, c, sp, size = 0.03) => { for (let i = 0; i < fx.n(n); i++) fx.emit({ x: q.x, y: q.y, z: q.z, vx: this.rand.range(-sp, sp), vy: this.rand.range(-sp, sp), vz: this.rand.range(-sp, sp), life: 0.9, size, grow: 0, col: c, gain: 4, drag: 2 }); };
    switch (e.type) {
      case 'cmd': this.command(e.c, e.a); break;
      case 'resumed': this.restore(); break;
      case 'line': this.direct(e.b); break;
      case 'beat': this.syncCast(); this.skyNext = this.reveal = null; if (!e.back) this.enterBeat(e.beat); else { this.shot = this.beatV?.pov || this.beatShot(e.beat); this.cut(); } break;
      case 'beatEnd': {
        const s = this.shot, V = this.beatV; this.leaveBeat(e.beat);
        // linger on what was just finished instead of dropping behind the player for a moment
        if (s && !this.shot && (e.beat.mode === 'aim' || e.beat.mode === 'play' || e.beat.mode === 'code' || e.beat.mode === 'hold') && g.wait > 0) {
          this.shot = s; s.linger = true;
          if (e.beat.k === 'link' && V?.frame) { const F = V.frame; s.links = e.beat.links.map(([i, j]) => [i, j].map(n => { const m = e.beat.motes[n]; return F.c.clone().addScaledVector(F.r, m.x * F.w).addScaledVector(F.u, m.y * F.h); })); s.linkCol = e.beat.col; s.linkW = F.h * 0.015; }
        }
        break;
      }
      case 'retry': this.leaveBeat(this.beatV?.B); for (const a of this.actors.values()) { a.stop(0); a.poseNow = '?'; a.posed = false; } this.cut(); break;
      case 'cut': this.cut(); this.yaw = g.p.a; break;
      case 'intro': { const c = S.L.cams.open; this.shot = { p: V3(...c.p), l: V3(...c.l), fov: c.fov, push: 0.12, t: 0 }; this.cut(); break; }
      case 'skipped': this.syncSet(); this.white = 0; this.monoT = 0; if (g.dark) this.black = 1; break;
      case 'use': {
        S.onUse?.(e.t.at);
        if (me && !g.seated && !e.t.who && g.form === 'foot') {
          if (this.scene.set === 'forest' && /^b[12]$/.test(e.t.at)) { wield(me, 'axe'); me.play('chop', { dur: 0.8 }); this.after(0.4, () => fx.puff(e.t.x, e.t.y, e.t.z, 4, { col: 0x8a7050, size: 0.3, life: 0.8 })); this.after(1.2, () => { if (me.wielding === 'axe') wield(me, null); }); }
          else me.play(e.t.y < 0.6 ? 'pickup' : 'interact', { dur: 0.9, upper: e.t.y >= 0.6 });
        }
        this.shot = this.insert(e.t); this.cut(); break;
      }
      case 'press': {
        const t = S.L.spots.press;
        if (me && !g.seated && t && g.dist(t) < 3) me.play(t.y < 0.6 ? 'pickup' : 'interact', { dur: 0.9, upper: t.y >= 0.6 });
        if (e.kind === 'transmit') { this.pulse(0xff2010, 0.8); this.shake(0.3); if (t) fx.light(t.x, t.fy + 1.5, t.z, 0xff2010, 10, 60, 1.5); }
        if (e.kind === 'unfold') { this.flash(0.2, 0x80c0ff); this.shake(0.2); }
        if (e.kind === 'stop') this.shake(0.15);
        break;
      }
      case 'act': this.doAct(e, me, act(e.tgt.who)); break;
      case 'miss': this.shake(0.3); this.hurtV = 0.5; break;
      case 'qte': this.kick = 1; break;
      case 'shove': this.shake(0.25); break;
      case 'hurt': this.hurtV = 1; this.shake(0.5); if (e.o) { fx.sparks(g.p.x, 1, g.p.z - 3, 30, 0xffa040, 12); fx.puff(g.p.x, 1, g.p.z - 3, 6, { size: 1.5 }); } break;
      case 'fail': this.hurtV = 1; this.shake(0.6); break;
      case 'shot': {
        const B = g.beat || this.beatV?.B, F = this.aimFrame(B), q = this.aimPoint(B, e.m ? e.m.x : e.x, e.m ? e.m.y : e.y), s = F ? F.h : 2;
        const bat = S.batteries || [[g.p.x, g.p.y, g.p.z]], b = bat[(this.batN = (this.batN || 0) + 1) % bat.length], from = V3(b[0], b[1] + 30, b[2] - 12);
        this.flyers.push({ beam: [from, q], t: 0, life: 0.45, c: 0x80c8ff, w: s * 0.03 });
        this.shake(0.15);
        if (e.hit) { this.sky.kick = 1; fx.ring(q.x, q.y, q.z, s * 0.4, 0xffd0a0, 0.6); sparks(q, 30, 0xffc080, s * 0.8, s * 0.03); fx.emit({ x: q.x, y: q.y, z: q.z, life: 0.4, size: s * 0.3, grow: 1.5, col: 0xffe0b0, gain: 3 }); }
        break;
      }
      case 'mote': {
        const B = this.beatV?.B, F = this.aimFrame(B), q = this.aimPoint(B, e.m.x, e.m.y), s = F ? F.h : 1;
        if (e.kind === 'debris') { if (e.m.obj) { e.m.obj.userData.v = V3().subVectors(q, this.camPos).normalize().multiplyScalar(s * 4); e.m.obj.userData.v.x += e.m.x * s * 3; } fx.puff(q.x, q.y, q.z, 4, { col: 0x8a8070, size: s * 0.15, life: 0.8 }); this.shake(0.15); }
        else { fx.ring(q.x, q.y, q.z, s * 0.4, GOLD, 0.5); sparks(q, 14, GOLD, s, s * 0.03); }
        break;
      }
      case 'link': { const B = this.beatV?.B, F = this.aimFrame(B), q = this.aimPoint(B, e.m.x, e.m.y), s = F ? F.h : 1; fx.ring(q.x, q.y, q.z, s * 0.45, B?.col || GOLD, 0.5); sparks(q, 10, B?.col || GOLD, s * 0.8, s * 0.025); break; }
      case 'sketched': if (e.kind === 'photo') this.flash(0.35, 0xffffff); else this.pulse(GOLD, 0.2); break;
      case 'warn': this.pulse(e.what === 'hot' ? 0xff6020 : 0x60a0ff, 0.5); break;
      case 'phase': this.flash(0.15, e.phase === 'hot' ? 0xff8040 : 0x80b0ff); break;
      case 'shelter': this.pulse(e.kind === 'fire' ? 0xffa040 : 0x60a0ff, 0.25); break;
      case 'orb': {
        const x = e.o.x, y = e.o.y, z = -e.o.s, c = FLYCOL[e.kind] || GOLD; this.burst = 1; fx.ring(x, y, z, 14, c, 0.7);
        sparks(V3(x, y, z), 40, c, 20, 0.8);
        if (e.kind === 'intercept') { this.flash(0.15, c); this.shake(0.25); for (let i = 0; i < 8; i++) { const a = i * 0.785 + this.rand(); this.flyers.push({ beam: [V3(x, y, z), V3(x + Math.cos(a) * 25, y + Math.sin(a) * 25, z - this.rand() * 20)], t: 0, life: 0.5, c: i % 2 ? c : 0x80a0ff, w: 0.3 }); } }
        break;
      }
      case 'lock': break;
      case 'tuned': this.pulse(e.kind === 'alien' ? 0xff5040 : 0x60ffa0, 0.3); break;
      case 'placed': case 'orbit': this.pulse(GOLD, 0.2); break;
      case 'tear': this.shake(0.3); this.pulse(0xff5020, 0.5); break;
      case 'potted': if (e.law) { this.glitch = 0.6; this.pulse(0xff3020, 0.4); } else this.pulse(0x60ffa0, 0.15); break;
      case 'strike': if (this.beatV?.B.law) this.glitch = 0.4; break;
      case 'pluck': this.pluck = 1; S.pluck = 1; if (e.perfect) this.pulse(GOLD, 0.2); break;
      case 'slack': this.shake(0.12); break;
      case 'gate': this.pulse(0x60ffa0, 0.15); break;
      case 'right': this.pulse(0x60ffa0, 0.2); break;
      case 'wrong': this.pulse(0xff4020, 0.25); break;
      case 'aid': this.pulse(0x60c0ff, 0.4); break;
      case 'form': this.cut(); break;
    }
  }
  doWipe(k = 1) { this.wipeV = Math.max(this.wipeV, k); }
  camShot(name, o = {}) { const c = this.S.L.cams[name]; return c && { p: V3(...c.p), l: V3(...c.l), fov: c.fov, push: 0.08, t: 0, ...o }; }
  // A view that takes in the sky and keeps the people in it small against it.
  skyShot(name) {
    const S = this.S, g = this.g, own = this.camShot('sky', { push: 0.04 });
    if (own) return own;
    const K = SKIES[name]; if (!K || S.inside) return null;
    const b = K.b[0] || K.moon || [25, 0, 10], el = clamp(b[0], 8, 50), d = dirOf(el * 0.75, this.sky.az + (K.move ? 0 : b[1]));
    const H = this.head(g.p), flat = V3(d.x, 0, d.z).normalize(), side = V3(-flat.z, 0, flat.x);
    const p = H.clone().addScaledVector(flat, -5).addScaledVector(side, 1.6); p.y = Math.max(g.p.y + 0.9, H.y - 0.6);
    return { p, l: p.clone().addScaledVector(d, 100), fov: b[2] > 20 || K.move === 'fan' ? 65 : 55, push: 0.03, t: 0 };
  }
  revealShot(name) {
    const S = this.S, r = REVEALS[name]; if (!r) return null;
    const c = this.camShot(r); if (c) return c;
    if (r === 'sky') return this.skyShot(this.g.sky);
    const s = S.L.spots[r]; return s ? this.insert(s) : null;
  }
  command(c, [x, y]) {
    const g = this.g, S = this.S, fx = this.fx;
    S.onCmd?.(c, [x, y]);
    switch (c) {
      case 'enter': this.syncCast(); { const n = this.actors.get(x); if (n) { n.posed = false; n.stop(0); n.poseNow = ''; n.setPose(null, 0); } } break;
      case 'show': {
        S.show(x, true);
        const s = this.revealShot(x); if (s) { s.hold = 1; s.t = 0; this.shot = s; this.reveal = s; this.cut(); }
        if (x === 'fall') this.after(2, () => { this.shake(0.5); for (let i = 0; i < 6; i++) fx.puff(-3, 0.5, -6 + i * 3, 4, { col: 0x8a7860, size: 1.5, life: 2.5 }); });
        if (x === 'cut') this.quake = 5;
        if (x === 'syzygy') this.quake = 4;
        if (x === 'ignition') this.flash(0.3, 0xffc080);
        if (x === 'lock') { this.flash(0.3, 0xff3020); this.shake(0.5); }
        break;
      }
      case 'hide': S.show(x, false); break;
      case 'sky': {
        this.sky.set(x, this.white > 0.5);
        if (!g.beat) {
          this.gaze = 5;
          if (this.reveal && this.shot === this.reveal && x !== 'syzygy') break;
          const s = this.skyShot(x); if (s) { s.hold = 1; this.shot = s; this.skyNext = s; this.cut(); }
        }
        break;
      }
      case 'count': if (x !== 'off' && x !== 'stop') { this.glitch = x === 'bugs' ? 1 : 0.4; this.pulse(0xff3020, 0.4); } break;
      case 'look': this.lookNext = x; this.skyNext = this.reveal = null; if (this.shot) this.shot.hold = 0; if (S.L.spots[x]?.show) S.show(S.L.spots[x].show); break;
      case 'sfx':
        if (x === 'crash') this.shake(0.5);
        if (x === 'bulkhead') this.shake(0.2);
        if (x === 'creak') this.quake = 3;
        if (x === 'splash') { fx.splash(g.p.x, g.p.y + 0.4, g.p.z, 0.25); this.shake(0.3); }
        if (x === 'transmit') this.shake(0.4);
        if (x === 'klaxon') this.pulse(0xff2010, 0.6);
        break;
      case 'fx':
        switch (x) {
          case 'white': this.white = 1; break;
          case 'black': this.blackT = 1; break;
          case 'red': this.pulse(0xff2010, 0.8); break;
          case 'quake': this.shake(1); this.quake = Math.max(this.quake, 2); break;
          case 'glitch': this.glitch = 1; break;
          case 'cold': this.flash(0.2, 0x80b0ff); break;
          case 'mono': this.monoT = 1; this.after(7, () => { this.monoT = 0.25; }); break;
          // violence happens out of sight: the picture closes down and looks away
          case 'shadow': this.pulse(0x000000, 1); this.lidsK = 0.55; this.doWipe(0.7); break;
        }
    }
  }
  doAct(e, me, o) {
    const g = this.g, fx = this.fx, from = muzzle(me) || this.head(g.p).add(V3(0, -0.25, 0));
    if (e.kind === 'shoot') {
      for (let i = 0; i < 2; i++) this.after(i * 0.25, () => { fire(me); fx.emit({ x: from.x, y: from.y, z: from.z, life: 0.08, size: 0.6, col: 0xffb060, gain: 6 }); fx.light(from.x, from.y, from.z, 0xffb060, 8, 40, 0.12); this.shake(0.3); });
      const orb = o?.orb?.getWorldPosition(V3()); if (orb) { fx.sparks(orb.x, orb.y, orb.z, 30, 0xffe0a0, 6); fx.light(orb.x, orb.y, orb.z, 0xffffff, 14, 200, 1); }
      o?.play('hit2', { dur: 0.6 });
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
    if (this.shot?.hold > 0) { this.shot.hold--; this.syncCast(); this.skyNext = this.reveal = null; return; }
    if (this.shot?.from && Math.hypot(this.shot.from.x - this.shot.subj.x, this.shot.from.z - this.shot.subj.z) > 0.5) this.shot = null;
    this.syncCast();
    for (const a of this.actors.values()) if (!a.posed) this.updateActor(a, 0.016); else if (Math.hypot(a.root.position.x - a.c.x, a.root.position.z - a.c.z) > 0.05) { a.root.position.x = a.c.x; a.root.position.z = a.c.z; a.root.updateMatrixWorld(true); }
    const n = this.shotN++, who = g.cast[b.w] && !g.cast[b.w].gone ? g.cast[b.w] : null;
    const look = this.lookNext; this.lookNext = null;
    const forced = this.forceShot; this.forceShot = null;
    let shot = null;
    const seen = look && g.cast[look] && !g.cast[look].gone && !g.cast[look].me ? g.cast[look] : null;
    if (look && S.L.spots[look] && !g.cast[look]) shot = this.insert(S.L.spots[look]);
    else if (seen && seen !== who && g.form === 'foot') shot = this.coverage(seen, g.p, b, 3);
    else if (g.form === 'fly' || g.form === 'drive') shot = this.formShot(n);
    else if (who || forced) {
      const subj = forced && !who ? forced : who;
      let other = subj.me ? (g.partner && !g.partner.gone ? g.partner : g.nearestPerson()) : g.p;
      if (S.observe && !subj.me) other = g.present.find(o => o !== subj && Math.hypot(o.x - subj.x, o.z - subj.z) < 3) || other;
      if (other && Math.hypot(other.x - subj.x, other.z - subj.z) > 20) other = null;
      const mark = !other && subj.me ? S.L.spots[this.lastVoice] : null;
      if (subj.me) this.turnTo(other || mark); else if (!g.p.route) this.turnTo(subj);
      const held = this.shot?.subj === subj && this.shot.from && Math.hypot(this.shot.from.x - subj.x, this.shot.from.z - subj.z) < 0.4;
      if (subj === this.lastWho && held && n % 3) { this.shot.t *= 0.5; return; }
      shot = this.coverage(subj, other, b, n, mark);
    } else if (S.L.spots[b.w]) { this.lastVoice = b.w; this.turnTo(S.L.spots[b.w]); shot = n % 3 === 2 ? this.coverage(g.p, null, b, n, S.L.spots[b.w]) : this.insert(S.L.spots[b.w], n); }
    else if (g.focus && g.stack.length > 1 && n % 2 === 0) shot = this.insert(g.focus, n);
    else if (this.shot?.wide && this.shot.t < 6 && !this.shot.subj) return;
    else if (g.sky && n % 3 === 1 && !S.inside && (b.w === 'game' || b.e === 'awed' || b.e === 'reverent')) shot = this.skyShot(g.sky);
    else shot = this.wide(n);
    this.lastWho = who; shot.t = 0; this.shot = shot; this.cut();
  }
  // A cut hides the turn toward whoever is being addressed.
  turnTo(o) {
    const g = this.g, c = g.p; if (!o || g.seated || c.pose || c.fixed || g.form !== 'foot' || g.dist(o) < 0.3 || g.dist(o) > 14) return;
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
    if (t.look) { const L = V3(...t.look), far = L.distanceTo(P) > 5; return { p: this.fit(H, H.clone().add(V3(0, 0.1, 0)).lerp(P, far ? 0.8 : 0.3)), l: L, fov: 40, push: 0, zoomIn: 0.2, t: 0, pov: far }; }
    if (t.far) {
      const p = H.clone().add(V3(0, 0.6, 0)), fov = clamp(2 * Math.atan(t.far / H.distanceTo(P)) * 57.3 * 1.3, 12, 60);
      // stand back a little so the watcher is in the foreground of wide views
      if (fov > 40 && !this.S.inside && !this.S.carry) { const d = V3().subVectors(P, H).setY(0).normalize(); p.addScaledVector(d, -3.5).add(V3(-d.z * 1.2, -1.1, d.x * 1.2)); }
      return { p, l: P, fov, push: 0, zoomIn: 0.1, t: 0 };
    }
    const ax = Math.atan2(H.x - P.x, H.z - P.z), d = clamp(0.9 + (t.y || 1) * 0.5, 1, 2.4) * (t.frame ? 2.4 : 1);
    const p = this.best(P.clone().add(V3(Math.sin(ax) * 0.3, 0, Math.cos(ax) * 0.3)), [0.5, -0.5, 0.9, -0.9, 0.1].map((o, i) => this.orbit(P, ax + o * (n % 2 ? -1 : 1), d, 0.25 + (t.y < 0.6 ? 0.5 : 0))));
    return { p, l: P, fov: 40, push: 0.1, dof: 0.8, t: 0 };
  }
  wide(n) {
    const g = this.g, S = this.S, H = this.head(g.p), o = g.partner && !g.partner.gone && g.dist(g.partner) < 8 ? g.partner : g.nearestPerson();
    const c = S.L.cams.open;
    if (c && n % 4 === 3 && (S.inside || Math.hypot(c.l[0] - g.p.x, c.l[2] - g.p.z) < 80 || Math.hypot(c.p[0] - g.p.x, c.p[2] - g.p.z) < 60)) return { p: V3(...c.p), l: V3(...c.l), fov: c.fov, push: 0.08, wide: true };
    const M = o ? H.clone().lerp(this.head(o), 0.5) : H.clone();
    const base = g.p.a + [2.4, 0.8, -2.2, -0.9][n % 4], d = (S.inside ? 3.4 : 6) * (n % 2 ? 0.8 : 1);
    const p = this.best(M, [0, 0.7, -0.7, 1.4, -1.4, 2.2, 3.1].map(q => this.orbit(M, base + q, d, S.inside ? 0.4 : n % 2 ? -0.6 : 1.2)));
    M.y -= 0.3;
    return { p, l: M, fov: 45, push: 0.08, wide: true, dof: 0.3 };
  }
  formShot(n) {
    const g = this.g, p = g.p;
    if (g.form === 'fly') {
      const M = V3(p.x, p.y, p.z), o = [[14, 5, 22], [-16, -3, -14], [6, 10, 30], [-20, 6, 10]][n % 4];
      return { p: M.clone().add(V3(...o)), l: n % 2 ? M : M.clone().add(V3(0, 0, -60)), fov: 55, push: 0.08 };
    }
    const M = V3(p.x, p.y + 1, p.z), a = p.a + [2.6, 0.7, -1.6, 1.8][n % 4];
    return { p: this.orbit(M, a, 9, n % 2 ? 0.3 : 2), l: M, fov: 50, push: 0.1 };
  }

  // ---------------------------------------------------------------- beats
  aimFrame(B) {
    const f = B?.tgt?.frame;
    if (f) { const V = this.beatV; if (V?.frame?.f === f) return V.frame; const g = this.g, a = f[5] ?? Math.atan2(f[0] - g.p.x, f[2] - g.p.z), F = { f, c: V3(f[0], f[1], f[2]), r: V3(-Math.cos(a), 0, Math.sin(a)), u: V3(0, 1, 0), w: f[3], h: f[4] }; if (V) V.frame = F; return F; }
    return this.beatV?.frame;
  }
  aimPoint(B, x, y, out = V3()) { const F = this.aimFrame(B); if (!F) return out.copy(this.camLook); return out.copy(F.c).addScaledVector(F.r, x * F.w).addScaledVector(F.u, y * F.h); }
  // A camera square on to a frame, far enough back to hold all of it.
  frameShot(F, ex = F.w, ey = F.h, lift = 0) {
    const nrm = V3().crossVectors(F.r, F.u), asp = this.w / this.h, tan = Math.tan(0.42);
    const d = Math.max(ey / tan, ex / (tan * asp));
    const l = F.c.clone().addScaledVector(F.u, -lift * d * tan);
    return { p: l.clone().addScaledVector(nrm, d), l, fov: 48, push: 0, t: 0, still: true, raw: true, pov: true };
  }
  // A camera at `p` looking at a frame, wide enough to hold the part of it in use.
  lookShot(F, p, kx = 1, ky = 1, min = 20) {
    const d = p.distanceTo(F.c), asp = this.w / this.h, need = Math.max(F.h * ky, F.w * kx / asp) / d;
    return { p, l: F.c.clone(), fov: clamp(Math.atan(need) * 114.6, min, 110), push: 0, t: 0, still: true, raw: true };
  }
  beatShot(B) {
    // resuming straight into a moment: stand everyone up before framing them
    if (B.mode !== 'aim' && this.g.form === 'foot') for (const a of this.actors.values()) if (!a.posed) this.updateActor(a, 0.016);
    const g = this.g, S = this.S, H = this.head(g.p);
    switch (B.mode) {
      case 'walk': case 'run': case 'drive': case 'fly': return null;
      case 'look': {
        // from the player's own seat, turned toward the first thing worth seeing
        const open = B.targets.filter(t => !t.done), t = open[0];
        let a = t ? Math.atan2(t.x - H.x, t.z - H.z) : g.p.a;
        if (open.length > 1) { let sx = 0, sz = 0; for (const o of open) { const q = Math.atan2(o.x - H.x, o.z - H.z); sx += Math.sin(q); sz += Math.cos(q); } if (Math.hypot(sx, sz) / open.length > 0.6) a = Math.atan2(sx, sz); }
        return { p: H.clone(), l: this.orbit(H, a, 5, -0.1), a, fov: 62, push: 0, t: 0, look: true, pov: true };
      }
      case 'code': return this.camShot('code', { push: 0.03, pov: true }) || { ...this.wide(0), t: 0 };
      case 'menu': {
        if (B.k === 'gates' && S.L.cams.gates) { const s = this.camShot('gates', { push: 0.03, pov: true, hide: true }); s.l.y -= this.portrait() ? 0.9 : 0.6; return s; }
        let o = g.partner && !g.partner.gone && g.dist(g.partner) < 12 ? g.partner : g.nearestPerson();
        if (S.observe) { const c = g.present.find(q => g.dist(q) < 3); o = c || null; }
        if (g.form !== 'foot') return { ...this.formShot(1), t: 0 };
        const mark = !o && S.L.spots[this.lastVoice]; this.turnTo(o || mark);
        const s = this.coverage(g.p, o, { e: B.k === 'choice' ? 'determined' : 'calm' }, 1, mark);
        const drop = 0.05; s.l.y -= drop; if (s.off) s.off.y -= drop; s.fov *= 1.1; s.push = 0.12; s.t = 0; return s;
      }
      case 'act': case 'hold': {
        if (g.form !== 'foot') return { ...this.formShot(2), t: 0 };
        const own = this.camShot(B.k, { push: 0.06 }); if (own) return own;
        const t = B.tgt;
        if (t?.far) return { ...this.insert(t), t: 0 };
        if (t) {
          const P = t.who ? this.head(t.who) : V3(t.x, (t.fy || 0) + t.y, t.z), ax = Math.atan2(P.x - H.x, P.z - H.z), d = H.distanceTo(P);
          if (d < 3.5) { const M = H.clone().lerp(P, 0.5); return { p: this.best(M, (this.portrait() ? [2.5, -2.5, 2.2, -2.2, 0.7, -0.7] : [1.2, -1.2, 0.9, -0.9, 1.9, -1.9, 2.5]).map(o => this.orbit(M, ax + o, this.portrait() ? 3.6 : 2.8, this.portrait() ? 0.3 : 0))), l: M.add(V3(0, -0.2, 0)), fov: 42, push: 0.1, t: 0, dof: 0.4 }; }
          const p = this.best(H, [0.4, -0.4, 0.7, -0.7].map(o => this.orbit(H, ax + Math.PI + o, 2.4, 0.25)));
          return { p, l: this.orbit(p, ax, Math.min(d, 12), (P.y - p.y) * Math.min(1, 12 / d)), fov: 50, push: 0.05, t: 0 };
        }
        return { ...this.coverage(g.p, null, { e: 'afraid' }, 0), t: 0, push: 0.15 };
      }
      case 'play': return this.camShot(B.k, { push: 0.05 }) || { ...this.wide(1), t: 0 };
      case 'aim': {
        const F = this.aimFrame(B);
        if (B.k === 'sketch') {
          // frame every subject at once
          const p = S.L.cams.aim ? V3(...S.L.cams.aim.p) : H.clone();
          if (S.L.cams.aim && this.w < this.h) {
            // on a tall screen no lens holds a wide panorama, so step back from it
            const M = V3(); for (const m of B.motes) M.add(V3(m.at.x, m.at.fy + m.at.y, m.at.z)); M.divideScalar(B.motes.length);
            const d = M.clone().sub(p).setY(0); p.addScaledVector(d, -0.6);
          }
          const ds = B.motes.map(m => V3(m.at.x, m.at.fy + m.at.y, m.at.z).sub(p).normalize());
          const yaws = [], pits = [], asp = this.w / this.h, y0 = Math.atan2(ds[0].x, -ds[0].z);
          B.motes.forEach((m, i) => {
            const d = ds[i], pad = Math.atan((m.at.pad || 0) * (asp < 1 ? 0.6 : 1) / Math.hypot(m.at.x - p.x, m.at.z - p.z)), ya = y0 + wrap(Math.atan2(d.x, -d.z) - y0), pi = Math.asin(d.y);
            yaws.push(ya - pad, ya + pad); pits.push(pi - pad, pi + pad);
          });
          const mid = a => (Math.min(...a) + Math.max(...a)) / 2, half2 = a => (Math.max(...a) - Math.min(...a)) / 2;
          const ya = mid(yaws), pi = mid(pits), dir = V3(Math.sin(ya) * Math.cos(pi), Math.sin(pi), -Math.cos(ya) * Math.cos(pi));
          const tx = Math.tan(half2(yaws)), ty = Math.tan(half2(pits));
          const half = Math.atan(Math.max(ty * 1.15, tx * (asp < 1 ? 1.25 : 1.1) / asp));
          return { p, l: p.clone().addScaledVector(dir, 100), fov: clamp(half * 114.6, 30, 110), push: 0, t: 0, still: true, raw: true, pov: true };
        }
        if (B.k === 'shoot') { const c = S.L.cams.shoot; return this.lookShot(F, c ? V3(...c.p) : H.clone(), 0.95, 1.05); }
        if (B.k === 'track') {
          const c = S.L.cams.track;
          // a long crossing: the camera turns part of the way with the ship
          if (c && B.tgt.pan) { const s = this.lookShot(F, V3(...c.p), this.portrait() ? 0.5 : 0.9, 1, 15); s.pov = true; s.pan = true; s.l = this.aimPoint(B, B.motes[0].x * 0.8, 0); return s; }
          const s = this.lookShot(F, c ? V3(...c.p) : H.clone(), 1.0, 1.15, 15); s.pov = true;
          if (c && s.fov < c.fov && B.kind !== 'scope') s.fov = c.fov;
          return s;
        }
        // fit the part of the frame the motes use
        const ex = Math.max(...B.motes.map(m => Math.abs(m.x))) * F.w + F.h * 0.4, ey = Math.max(...B.motes.map(m => Math.abs(m.y))) * F.h + F.h * 0.6;
        return this.frameShot(F, ex, ey, 0.08);
      }
    }
    return null;
  }
  enterBeat(B) {
    const g = this.g, S = this.S; this.leaveBeat(); if (this.shot?.linger) this.shot = null;
    const V = this.beatV = { B, objs: [] };
    const add = o => { this.root.add(o); V.objs.push(o); return o; };
    const asp = this.w / this.h;
    if (B.mode === 'aim' && !B.tgt?.frame && B.k !== 'sketch') {
      const H = this.head(g.p); let a = g.p.a, bestD = -1, up = -0.1;
      const reach = B.kind === 'debris' ? 8 : 3;
      for (let i = 0; i < 8; i++) { const q = g.p.a + i * 0.785, d = this.fit(H, this.orbit(H, q, reach)).distanceTo(H); if (d > bestD + 0.3) { bestD = d; a = q; } }
      const d = Math.min(reach * 0.87, bestD), r = V3(-Math.cos(a), 0, Math.sin(a));
      if (B.kind === 'debris') up = d * 0.25;
      const hh = d * 0.36 * (asp < 1 ? 1.5 : 1);
      V.frame = { c: this.orbit(H, a, d, up), r, u: V3(0, 1, 0), w: Math.min(d * 0.62, hh * asp * 1.05), h: hh };
      V.pov = { p: H.clone(), l: V.frame.c.clone(), fov: asp < 1 ? 66 : 48, push: 0, t: 0, pov: true, still: true, raw: true };
    }
    if (B.k === 'recall' && B.kind === 'debris') for (const m of B.motes) { m.obj = add(model('rock', 0x8a8070)); m.obj.scale.setScalar(V.frame.h * (0.12 + (m.i % 3) * 0.03)); m.obj.rotation.set(m.i, m.i * 2, 0); }
    if (B.k === 'track' && B.kind === 'bird') V.birds = [0, 1, 2, 3, 4].map(() => { const o = add(model('bird', 0x808080, { shadow: false })); o.scale.setScalar(4.5); return o; });
    if (B.k === 'link') { const F = this.aimFrame(B); V.sheet = new Sheet(F, { back: S.inside ? 0.7 : 0.6, max: 400 }); this.root.add(V.sheet.root); }
    if (B.k === 'tune') { const F = this.aimFrame(B); V.inst = new Tuner(F, B); this.root.add(V.inst.S.root); V.pov = this.frameShot(F, F.w * 1.3, F.h * 1.75, 0.08); }
    if (B.k === 'orbit') {
      let F = this.aimFrame(B); const tall = asp < 1;
      if (B.kind === 'evolve') F = { ...F, w: tall ? F.h * 0.6 : F.h * 1.8, h: tall ? F.h * 1.8 : F.h * 0.6 };
      else if (B.kind === 'rip') F = { ...F, w: tall ? F.h : Math.max(F.w, F.h * 1.5) };
      else F = { ...F, w: Math.min(F.w, F.h), h: Math.min(F.w, F.h) };
      V.frame = F; V.inst = new Orrery(F, B, tall); this.root.add(V.inst.S.root);
      V.pov = this.frameShot(F, F.w * 1.15, F.h * 1.5, 0.06);
    }
    if (B.k === 'pool' && S.table) {
      S.update(0, this.R.cam, null, g);
      V.inst = new Billiards(S.table, B); this.root.add(V.inst.root); V.frame = V.inst.F;
      const F = V.frame, tan = Math.tan(0.4);
      // in portrait the table is seen end-on, from behind the cue ball
      const back = asp < 1 ? F.r.clone().negate() : F.u.clone().negate(), across = asp < 1 ? F.h : F.w, deep = asp < 1 ? F.w : F.h;
      const d = Math.max(across * 1.3 / (tan * asp), deep * 1.45 / tan), tilt = 0.42;
      const p = F.c.clone().addScaledVector(back, Math.sin(tilt) * d); p.y += Math.cos(tilt) * d;
      V.pov = { p, l: F.c.clone().addScaledVector(back, d * 0.08), fov: 46, push: 0, t: 0, still: true, raw: true, pov: true, hide: true };
      // move the players clear of the table wherever it has gone
      const T = S.table, c = Math.cos(T.a), s = Math.sin(T.a);
      for (const [who, x, z] of [[g.p, -1.8, 0.3], [g.cast.ding, 0.4, -1.4]]) if (who) g.place(who, { x: T.x + x * c + z * s, z: T.z - x * s + z * c, a: Math.atan2(-(x * c + z * s), -(-x * s + z * c)) });
    }
    if (B.k === 'drive') for (const o of B.obs) {
      const q = { L: g.L, p: {} }; along(q, o.s, o.x);
      o.obj = add(model(o.kind === 'car' ? 'carlo' : o.kind, o.kind === 'lorry' ? 0x808080 : [0x6a2a2a, 0x888888, 0x2a3a5a, 0x556644, 0xc8c8c0][(o.s | 0) % 5]));
      o.obj.position.set(q.p.x, 0, q.p.z); o.obj.rotation.y = q.p.a + o.a; o.home = o.obj.position.clone();
    }
    if (B.mode === 'walk' || B.mode === 'run') {
      const t = B.targets?.length === 1 || B.k === 'trek' ? B.targets[0] : null;
      if (!this.walked) this.yaw = g.p.a;
      if (t && g.dist(t) > 3 * g.L.scale) { const w = g.L.path(g.p.x, g.p.z, t.x, t.z)[0] || t; this.yaw = Math.atan2(w.x - g.p.x, w.z - g.p.z); }
      // with a wall at the back, swing round to where there is room
      if (S.inside && !t) { const H = V3(g.p.x, g.p.y + 1.5, g.p.z); let by = this.yaw, bd = 0; for (const o of [0, 0.6, -0.6, 1.2, -1.2]) { const d = this.fit(H, this.orbit(H, this.yaw + o + Math.PI, 2.6)).distanceTo(H) - Math.abs(o) * 0.5; if (d > bd) { bd = d; by = this.yaw + o; } } this.yaw = by; }
      this.walked = true;
    }
    this.shot = V.pov || this.beatShot(B);
    this.cut();
  }
  leaveBeat() {
    const V = this.beatV; if (!V) return;
    for (const o of V.objs) o.removeFromParent();
    if (V.inst) { if (V.inst.S && V.B.k !== 'pool') this.fading.push(V.inst.S); else V.inst.dispose(); }
    if (V.sheet) this.fading.push(V.sheet);
    if (V.B.k === 'track') this.sky.steer = null;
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
    V.inst?.update(dt, fx);
    if (V.sheet) {
      const S = V.sheet, F = V.frame, u = S.unit, X = m => m.x * F.w, Y = m => m.y * F.h; S.begin();
      for (const [i, j] of B.links) { const a = B.motes[i], b = B.motes[j]; S.seg(X(a), Y(a), X(b), Y(b), u * 0.03, B.col, 1.6); }
      for (const m of B.motes) {
        const want = m === B.want;
        S.glow(X(m), Y(m), u * (want ? 0.3 + Math.sin(t * 5) * 0.05 : m.done ? 0.2 : 0.1), B.col, want ? 2.5 : m.done ? 1.8 : 0.8);
        if (want || m.done) S.glow(X(m), Y(m), u * 0.1, 0xffffff, 3);
        if (B.kind === 'hexagram' && m.done) for (const s of [-1, 1]) S.seg(X(m) + s * u * 0.12, Y(m), X(m) + s * u * (m.i % 2 ? 0.5 : 0.3), Y(m), u * 0.04, B.col, 1.5);
        if (B.kind === 'triangle') S.ring(X(m), Y(m), u * [0.14, 0.09, 0.2][m.i], u * 0.015, B.col, 1, 40);
      }
      if (B.got && B.want && !B.want.done) { const a = B.motes[B.got - 1]; S.seg(X(a), Y(a), X(B.want), Y(B.want), u * 0.012, B.col, 0.35); }
      S.end(dt);
    }
    if (B.motes && (B.k === 'recall' || B.k === 'shoot')) {
      for (const m of B.motes) {
        const q = this.aimPoint(B, m.x, m.y, _a), F = this.aimFrame(B), s = F.h * 0.16;
        if (m.obj) {
          m.obj.visible = B.t >= m.born; m.obj.rotation.x += dt * 0.4; m.obj.rotation.y += dt * 0.3;
          if (m.obj.userData.v) m.obj.position.addScaledVector(m.obj.userData.v, dt); else m.obj.position.copy(q);
          continue;
        }
        if (m.done || B.t < m.born) continue;
        if (B.k === 'recall') { const c = m.i === 3 ? 0xff4030 : GOLD; fx.sprite(q.x, q.y, q.z, s * (1.6 + Math.sin(t * 3 + m.i) * 0.3), c, 1.2); fx.sprite(q.x, q.y, q.z, s * 0.5, 0xffffff, 2); if (this.rand() < dt * 10) fx.emit({ x: q.x, y: q.y, z: q.z, vy: 0.2, vx: this.rand.range(-0.2, 0.2), life: 1, size: s * 0.15, col: c, gain: 3 }); }
        else { fx.sprite(q.x, q.y, q.z, s * 0.8, 0xff2010, 1.5); }
      }
    }
    if (B.k === 'track') {
      const m = B.motes[0], q = this.aimPoint(B, m.x, m.y, V3());
      if (this.shot?.pan) this.shot.l.lerp(this.aimPoint(B, m.x * 0.8, 0, _b), 1 - Math.exp(-3 * dt));
      if (B.tgt.sky) this.sky.steer = q.clone().sub(this.camPos).normalize();
      if (V.birds) {
        const prev = V.prev || q, dir = q.clone().sub(prev); V.prev = q.clone();
        V.birds.forEach((o, i) => {
          o.position.set(q.x + Math.sin(t * 1.3 + i * 2) * i * 0.7, q.y + Math.cos(t * 1.7 + i) * i * 0.4, q.z + i * 0.5);
          if (dir.lengthSq() > 1e-6) o.lookAt(_b.copy(o.position).add(dir));
          const P = o.userData.parts, f = Math.sin(t * 16 + i) * 0.7; if (P.wl) { P.wl.rotation.z = f; P.wr.rotation.z = -f; }
        });
      }
      if (B.kind === 'antenna' && B.on) { const c = this.aimPoint(B, B.cur.x, B.cur.y); fx.sprite(c.x, c.y, c.z, 0.25, 0xff4020, 0.8); }
    }
    if (B.k === 'morse' && B.kind !== 'sky' && B.lit) { const c = this.S.L.cams.code; if (c) fx.sprite(c.l[0], c.l[1] + 0.1, c.l[2] + 0.2, 2.2, 0xff3020, 0.7); }
    if (B.obs) for (const o of B.obs) {
      o.obj.visible = Math.abs(o.s - B.s) < 300; if (!o.obj.visible) continue;
      if (o.hit) { o.ft = (o.ft || 0) + dt; const s = Math.sign(o.x - B.x) || 1, k = Math.min(1, o.ft); o.obj.position.x = o.home.x + s * k * 3; o.obj.position.z = o.home.z - k * 8; o.obj.rotation.y = Math.PI + s * k * 0.6; }
    }
    if (B.orbs) for (const o of B.orbs) {
      if (o.done || o.s - B.s > 500) continue;
      const c = FLYCOL[B.kind] || GOLD, z = -o.s;
      fx.sprite(o.x, o.y, z, 6, c, 1); fx.sprite(o.x, o.y, z, 2, 0xffffff, 3); fx.sprite(o.x, o.y, z, T.flyCatchM, c, 1.5, 2);
      if (B.kind === 'etch') { fx.beam(o.x, o.y, z, o.x, -32, z, 0.4, c, 0.8); fx.decal(o.x, -31.5, z, 8, c, { a: 1.5 }); }
      if (B.kind === 'intercept') for (const s of [-1, 1]) { const d = 6 + Math.max(0, o.s - B.s) * 0.15; fx.beam(o.x + s * d, o.y, z, o.x + s * (d + 12), o.y, z, 0.3, 0x80a0ff, 1.2); fx.sprite(o.x + s * d, o.y, z, 3, 0x80a0ff, 2); }
      if (this.rand() < dt * 20) fx.emit({ x: o.x + this.rand.range(-4, 4), y: o.y + this.rand.range(-4, 4), z, life: 1, size: 0.6, grow: 0, col: c, gain: 3 });
    }
    if ((B.mode === 'walk' || B.mode === 'run') && !this.noMarks) for (const tg of B.targets || []) {
      if (tg.done || !tg.seen) continue;
      if (tg.shelter) { if (g.dist(tg) < 60) fx.decal(tg.x, tg.fy, tg.z, tg.r || T.trekShelterM, tg.shelter === 'fire' ? 0xffa040 : 0x60b0ff, { a: 0.6 }); }
      else if (tg.go && !tg.who) fx.decal(tg.x, tg.fy, tg.z, 0.9, 0xffd890, { a: 0.35 });
    }
  }

  // ---------------------------------------------------------------- frame
  look(dx, dy) { if (this.shot?.look) { const s = this.shot; s.a -= dx; s.l.copy(this.orbit(s.p, s.a, 5, -0.1)); return; } if (dx || dy) { this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -0.5, 1.1); this.stopLook = 2; } }
  followCam(dt) {
    const g = this.g, p = g.p, L = this.S.L, B = g.beat;
    let dist = T.camDistM * L.camDist * this.zoom, h = T.camHeightM, sh = T.camShoulderM, fov = T.camFovDeg;
    if (B?.mode === 'run') { dist *= 1.15; fov += 6 * this.opts.motion; }
    this.stopLook -= dt;
    if (this.autoYaw !== undefined && this.autoYaw !== null) this.yaw = dampAngle(this.yaw, this.autoYaw, 3, dt);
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
    this.camLook.set(this.camPos.x + fx * cp * 10, this.camPos.y - sp * 10 + 0.4 + (this.S.gaze || 0) * 10, this.camPos.z + fz * cp * 10);
    this.fov = this.snap ? fov : damp(this.fov, fov, 4, dt);
    this.close = d < 0.7 * (h / 1.5);
  }
  // Cramped places are filmed from a fixed corner.
  fixedShot() { const c = this.S.L.cams.open; return { p: V3(...c.p), l: V3(...c.l), fov: c.fov, push: 0, t: 0, fixed: true }; }
  vehicleCam(dt) {
    const g = this.g, p = g.p, B = g.beat, k = this.snap ? 1 : 1 - Math.exp(-8 * dt);
    let pos, look, fov;
    if (g.form === 'drive') { pos = V3(p.x * 0.8, 2.9, p.z + 8.5); look = V3(p.x * 0.9, 1.2, p.z - 12); fov = 56 + (B?.v || 20) * 0.25 * this.opts.motion; }
    else { pos = V3(p.x * 0.9, p.y + 3.5, p.z + 16); look = V3(p.x, p.y + 1, p.z - 40); fov = 62 + (B?.boost || 0) * 10 * this.opts.motion; }
    this.camPos.lerp(pos, k); this.camPos.z = pos.z; this.camLook.lerp(look, k); this.camLook.z = look.z; this.fov = lerp(this.fov, fov, k * 0.5 + (this.snap ? 0.5 : 0));
  }

  render(dt) {
    const g = this.g, S = this.S, R = this.R, cam = R.cam; if (!g || !S) return;
    this.time += dt; this.lights.length = 0; this.fx.begin();
    for (const l of this.later) { l.t -= dt; if (l.t <= 0) l.f(); } this.later = this.later.filter(l => l.t > 0);
    this.updateForm(dt);
    for (const c of g.people) { const a = this.actor(c); if (a) this.updateActor(a, dt); }
    const who = g.line && !g.line.thought && this.actors.has(g.line.b.w) ? g.line.b.w : '';
    if (who !== this.speaker && R.canvas?.dataset) R.canvas.dataset.speaker = this.speaker = who;
    // camera
    const B = g.beat, free = B && !this.shot;
    this.close = false;
    if (free && L_tight(S)) this.shot = this.fixedShot();
    this.dofFar = 0;
    if (this.cine) { const c = this.cine(this, dt); this.camPos.copy(c.p); this.camLook.copy(c.l); this.fov = c.fov || 45; this.dofT = c.dof || 0; }
    else if (free || (!this.shot && !B)) {
      if (g.form === 'drive' || g.form === 'fly') this.vehicleCam(dt); else this.followCam(dt);
      // a trace of depth of field far behind the action
      this.dofT = FEEL.dof && this.R.q.dof > 8 && g.form === 'foot' && S.L.scale === 1 ? T.playDofK : 0; this.dofFar = S.inside ? T.playDofInM : T.playDofOutM;
    } else {
      const s = this.shot; s.t += dt;
      if (s.subj && !s.subj.gone && s.off) { const H = this.head(s.subj, _b).add(s.off); if (Math.abs(H.y - s.l.y) > 0.2 && !DOWN.has(s.subj.pose)) s.track = true;
        if (s.track || s.subj.speed > 0.3 || S.carry) { _c.subVectors(H, s.l).multiplyScalar(this.snap ? 1 : 1 - Math.exp(-5 * dt)); s.l.add(_c); s.p.add(_c); } }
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
      if ((d < (this.shot ? 0.4 : 1.1) && a.c !== this.shot?.subj) || this.shot?.hide) a.root.visible = false;
    }
    this.snap = false;
    cam.position.copy(this.camPos); cam.up.set(0, 1, 0); cam.lookAt(this.camLook);
    if (this.quake > 0) { this.quake -= dt; this.trauma = Math.max(this.trauma, 0.35 * Math.min(1, this.quake)); }
    this.gaze = Math.max(0, this.gaze - dt);
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerS * dt); this.kick = damp(this.kick, 0, 3, dt);
    const sk = this.trauma * this.trauma * this.opts.shake, tt = this.time * 30;
    if (sk > 0.001) { const n = k => Math.sin(tt * 1.1 + k) * 0.6 + Math.sin(tt * 2.3 + k * 2) * 0.4; cam.translateX(n(1) * sk * T.shakeMaxM); cam.translateY(n(2) * sk * T.shakeMaxM); cam.rotateZ(n(3) * sk * T.shakeMaxDeg * 0.0175); }
    let fov = this.fov; if (cam.aspect < 1.2 && !(this.shot?.raw && !this.cine)) fov = Math.min(95, fov * (1 + (1.2 - cam.aspect) * 0.6));
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    R.focus.set(g.p.x, g.p.y, g.p.z); if (this.shot && !this.cine && this.shot.subj) R.focus.set(this.shot.subj.x, this.shot.subj.y, this.shot.subj.z); else if (this.cine) R.focus.copy(this.camLook);

    this.mapMotes(B);
    this.updateExtras(dt);
    for (const c of this.crowds) c.update(this.camPos, cam.getWorldDirection(_c), this.shot || this.cine ? 0.8 : 1.1, this.shot?.subj && !this.cine ? this.camLook : null);
    this.updateBeat(dt); this.updatePeers(dt); this.ambient(dt);
    if (B?.k === 'hold' && B.kind === 'unfold' && this.sky.x === 6) this.sky.xt = 0.3 + B.prog * 6;
    this.sky.update(dt, g, this.opts.flash);
    faceKey(this, g, S, R);
    S.update(dt, cam, this.fx, g);
    this.fx.update(dt); this.ground(g, S);
    R.extra = [...this.fx.lights, ...this.lights];
    this.grade(dt);
    R.render(dt);
  }
  // Contact shadows under everyone standing in view.
  ground(g, S) {
    const C = this.contact; C.begin();
    if (S.L.zones.length && g.form !== 'fly' && S.L.surface !== 'none' && !S.carry) {
      const k = S.inside ? 0.6 : S.night ? 0.5 : 0.45, wet = S.water ? (S.water.y || 0) : -1e9;
      const one = (a, feet) => {
        if (!a.root.visible || a.u.uFx.value.y > 0.2 || a.u.uFx.value.z > 0) return;
        const p = a.root.position; if (p.y < wet - 0.1 || p.distanceToSquared(this.camPos) > 1600) return;
        a.root.updateMatrixWorld(); C.body(a, p.y, k, feet);
      };
      for (const a of this.actors.values()) if (!(a.c.me && this.avatar)) one(a, true);
      for (const a of this.extras) one(a, !!this.R.q.detail);
      if (g.form === 'drive') C.add(g.p.x, g.p.y, g.p.z, 1.3, 2.6, 0.8, g.p.a);
    }
    C.end();
  }
  ambient(dt) {
    const g = this.g, S = this.S, fx = this.fx, B = g.beat, R = this.rand;
    if (this.shot?.links) for (const [A, C] of this.shot.links) fx.beam(A.x, A.y, A.z, C.x, C.y, C.z, this.shot.linkW, this.shot.linkCol, 1.6);
    for (const f of this.fading) { f.end(dt, false); if (f.fade < 0.02) { f.dispose(); f.dead = true; } }
    if (this.fading.length) this.fading = this.fading.filter(f => !f.dead);
    for (const f of this.flyers) {
      f.t += dt; const u = clamp(f.t / f.life, 0, 1);
      const [a, b] = f.beam; fx.beam(a.x, a.y, a.z, b.x, b.y, b.z, (f.w || 0.04) * (1 - u) + 0.005, f.c, 5);
      if (u >= 1) f.dead = true;
    }
    this.flyers = this.flyers.filter(f => !f.dead);
    const c = this.camPos, sky = g.sky;
    const cold = S.snow || (S.weather && (sky === 'smallsun' || sky === 'night') ? 0.6 : 0);
    if (cold) for (let n = 90 * cold * fx.k * dt + R(); n > 1; n--) fx.emit({ x: c.x + R.range(-10, 10), y: c.y + R.range(-1, 6), z: c.z + R.range(-10, 10), vx: R.range(0.5, 1.5), vy: R.range(-1.6, -0.8), vz: R.range(-0.3, 0.3), life: 4, size: 0.018, col: 0xc8dcff, gain: 0.8, fadeIn: 0.2 });
    const hot = S.ash || (S.weather && (sky === 'giant' || sky === 'inferno' || sky === 'ash'));
    if (hot) for (let n = 40 * fx.k * dt + R(); n > 1; n--) fx.emit({ x: c.x + R.range(-15, 15), y: c.y + R.range(-1.5, 8), z: c.z + R.range(-15, 15), vx: R.range(0.2, 1.5), vy: R.range(0.2, 1.5), vz: R.range(-0.3, 0.3), life: 4, size: 0.03, col: 0xff7040, gain: 2.5, fadeIn: 0.2 });
    if (B?.k === 'zither') this.pluck = damp(this.pluck, 0, 3, dt);
  }
  updatePeers(dt) {
    for (const [id, v] of this.peerV) if (!this.peers.some(p => p.id === id)) { v.dispose(); this.peerV.delete(id); }
    // other observers stay out of the way of close coverage
    if (this.g.form !== 'foot' || (this.shot && !this.shot.fixed)) { for (const v of this.peerV.values()) v.root.visible = false; return; }
    for (const p of this.peers) {
      let v = this.peerV.get(p.id);
      if (!v) { const body = bodyOf(this.scene.who, this.scene); if (!body || !LIB.bodies.has(body)) continue; v = new Actor(body, { ghost: 0.35, seed: p.id, still: true }); this.root.add(v.root); this.peerV.set(p.id, v); }
      const col = [0x60c0ff, 0x80ffa0, 0xffa060, 0xd080ff, 0xff6080, 0xffe060, 0x60ffe0, 0xffffff][p.id % 8];
      v.root.visible = Math.hypot(p.x - this.camPos.x, p.z - this.camPos.z) > 1;
      v.root.position.set(p.x, p.y, p.z); v.root.rotation.y = p.yaw; v.speed = p.speed; v.talkT = p.a === 2 ? 1 : 0;
      if (p.a === 3 && v.lastA !== 3) v.play('interact', { dur: 0.8, upper: true }); v.lastA = p.a;
      v.update(dt); this.fx.decal(p.x, p.y, p.z, 0.5, col, { a: 0.6 }); this.fx.sprite(p.x, p.y + 2.05, p.z, 0.12, col, 2);
    }
  }
  grade(dt) {
    const g = this.g, B = g.beat, F = this.R.fx, G = this.R.post.grade, fl = this.opts.flash, sky = g.sky;
    this.hurtV = damp(this.hurtV, 0, 3, dt); this.flashV = damp(this.flashV, 0, 5, dt); this.glitch = damp(this.glitch, 0, 2, dt); this.edge = damp(this.edge, 0, 1.5, dt);
    this.wipeV = damp(this.wipeV, 0, 0.7, dt);
    this.white = Math.max(0, this.white - dt * 0.6); this.lidsK = damp(this.lidsK || 0, 0, 0.6, dt);
    if (this.blackT) this.black = Math.min(1, this.black + dt * 1.5);
    const thermal = sky === 'cmb' || sky === 'flicker' ? 0.55 : 0;
    this.thermal = damp(this.thermal, thermal, 3, dt); this.mono = damp(this.mono, this.monoT || 0, 2, dt);
    let lids = this.lidsK, edge = this.edge, hurt = this.hurtV * 0.6, wipe = this.wipeV, heat = 0, frost = g.mood === 'cold' ? 0.5 : this.S.snow ? 0.4 : 0, glitch = this.glitch;
    if (sky === 'inferno' || sky === 'trisolar') heat = 0.45; else if (sky === 'giant') heat = 0.25;
    if (B) {
      if (B.k === 'trek') { const k = 0.25 + (1 - B.life) * 0.75; if (B.phase === 'cold') frost = k; else heat = k; }
      if (B.k === 'hold') {
        const o = B.in ? 0.1 : 0.5;
        if (B.kind === 'heat') heat = 0.6 + o * 0.6;
        else if (B.kind === 'last') { lids = Math.max(lids, B.in ? 0.1 : 0.4); wipe = Math.max(wipe, o * 0.6); }
        else if (B.kind === 'unfold') { glitch = Math.max(glitch, B.in ? 0 : 0.3); edge = Math.max(edge, o); this.edgeCol.set(0x60a0ff); }
        else if (B.kind === 'still') { edge = Math.max(edge, o); this.edgeCol.set(0xff3020); }
        else { edge = Math.max(edge, o * 0.5); this.edgeCol.set(0x000000); }
      }
      if (B.k === 'recall' && B.kind === 'fever') { wipe = Math.max(wipe, 0.3); frost = 0.8; }
      if (B.b.blocked) wipe = Math.max(wipe, 0.4);
      if (B.k === 'pool' && B.law && B.st === 'roll') glitch = Math.max(glitch, 0.2);
    }
    if (g.failed) wipe = Math.max(wipe, 0.6);
    this.lids = damp(this.lids, lids, 6, dt); this.spiral = damp(this.spiral, heat, 3, dt); this.frost = damp(this.frost, frost, 3, dt);
    this.gain = damp(this.gain, g.mood === 'dusk' ? 0.55 : B?.k === 'track' && B.kind === 'scope' ? 0.3 : 1, g.mood === 'dusk' ? 0.5 : 4, dt);
    F.gain = this.gain; F.wipe = damp(F.wipe, wipe, 5, dt);
    F.hurt = hurt * Math.max(0.3, fl); F.flash = this.flashV * fl; F.glitch = fl > 0 ? Math.min(1, glitch) * (0.25 + 0.75 * fl) : 0;
    F.lids = this.lids; F.mnestic = this.frost; F.spiral = this.spiral * Math.max(0.4, fl);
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
    const r = Math.max((B.k === 'shoot' ? T.aimRadius : B.k === 'track' ? T.trackRadius : B.k === 'sketch' ? T.catchRadius * 1.3 : T.catchRadius * (this.g.perks.has('anchor') && B.k === 'recall' ? T.perkAnchorK : 1)) * this.g.window, B.minR || 0);
    if (B.k === 'sketch') return Math.min(r * this.aimK(), Math.min(this.w, this.h) * 0.12);
    const o = this.moteScreen(B, { x: 0, y: 0 }), u = this.moteScreen(B, { x: 0, y: r }); return clamp(Math.hypot(u.x - o.x, u.y - o.y), 10, 120);
  }
  // Where a pointer falls on an instrument. An evolving population is always read left to right.
  toPlay(B, sx, sy) {
    const q = this.toAim(B, sx, sy);
    return B.kind === 'evolve' && this.beatV?.inst?.tall ? { x: -q.y, y: 0 } : q;
  }
  toAim(B, sx, sy) {
    if (B.k === 'sketch') { const k = this.aimK(); return { x: (sx - this.w / 2) / (1.6 * k), y: (this.h / 2 - sy) / k }; }
    // intersect the pointer ray with the aiming plane
    const F = this.aimFrame(B); if (!F) return { x: 0, y: 0 };
    const cam = this.R.cam, n = _c.crossVectors(F.r, F.u);
    _p.set(sx / this.w * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize();
    const den = _p.dot(n), t = Math.abs(den) > 1e-4 ? _b.subVectors(F.c, cam.position).dot(n) / den : -1;
    if (t <= 0) return { x: B.cur?.x || 0, y: B.cur?.y || 0 };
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

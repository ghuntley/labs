// Characters as the stage drives them: a dressed figure moved by an animator.
import * as THREE from '../gfx/three.js';
import { bytes, url, pack, forget, maxAniso } from '../gfx/assets.js';
import { matQuality } from '../gfx/materials.js';
import { T as TUNE } from '../core/tuning.js';
import { ROLES, MODELS } from '../core/roster.js';
import { actorQuality } from './shared.js';
import { createCast, ROSTER } from './fig/index.js';
import { cameraOf } from './fig/host.js';
import { FX_SLOTS } from './fig/shaders.js';
import { Animator } from './anim/animator.js';
import { loadClips } from './anim/clips.js';
import { measure } from './anim/poser.js';
import { BODY, NB, HC } from './anim/skeleton.js';
import { FINGER_BONES, fingerPose } from './anim/hands.js';
import { express, moodOf } from './anim/moods.js';
import { measureProp, gripFor, fit } from './anim/grips.js';
import { applyOver, applyReach } from './anim/legacy.js';
import { BALL_R } from './anim/bowl.js';
import { damp, clamp } from './anim/math.js';

export { actorQuality, actorLight } from './shared.js';
export { POSES, mirror, both, ARMS_DOWN } from './anim/legacy.js';

let CAST = null, loading = null, count = 0;
const measures = new Map();
// id -> { asset, t, live, loading, ahead }. Only bodies someone asked to load are listed.
const held = new Map(); let tick = 0, scene = new Set();

export function loadRig() {
  return (loading ||= (async () => {
    const detail = matQuality.level ?? 3;
    const assets = { url: p => url(p.replace(/^assets\//, '')), buffer: p => bytes(p.replace(/^assets\//, '')) };
    const [cast, an] = await Promise.all([
      createCast({ assets, q: { detail, shadows: actorQuality.shadows, aniso: maxAniso, cloth: detail >= 1 ? 1 : 0, handheld: detail <= 1 }, settings: { flash: 1 } }),
      pack('anims.bin'),
    ]);
    loadClips(an); forget('anims.bin');
    CAST = cast;
  })().catch(e => { loading = null; throw e; }));
}
export const hasModel = id => !!ROSTER[id];
export const castKit = () => CAST;

export async function loadActor(id) {
  let h = held.get(id);
  if (!h) held.set(id, h = { asset: { id, gone: false }, t: 0, live: 0, loading: 0, ahead: false });
  h.t = ++tick; h.loading++;
  // asked for outside the scene now showing: this is a preload for a later one
  if (!scene.has(id)) h.ahead = true;
  try {
    await loadRig();
    // asked for every time: textures let go between scenes have to come back before the figure is drawn
    await CAST.preload(id);
  } catch (e) { if (!h.live && h.loading === 1 && !h.ready) held.delete(id); throw e; }
  finally { h.loading--; }
  h.ready = true;
  return h.asset;
}
// Lets go of characters not seen for a while, which keeps long sessions within a phone's memory.
// Bodies on screen, still loading, or preloaded since the last trim stay.
export function trimActors(keep, max = 16) {
  scene = new Set(keep);
  const safe = [], old = [];
  for (const [id, h] of held) {
    if (scene.has(id)) { h.t = ++tick; h.ahead = false; safe.push(id); }
    else if (h.live > 0 || h.loading > 0 || h.ahead) { h.ahead = false; safe.push(id); }
    else old.push(id);
  }
  old.sort((a, b) => held.get(a).t - held.get(b).t);
  const gone = old.slice(0, Math.max(0, held.size - max));
  for (const id of gone) { held.get(id).asset.gone = true; held.delete(id); }
  if (CAST) { for (const id of safe) CAST.touch(id); CAST.trim(safe); }
  return gone;
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _f = new Float32Array(60);
const FREE = new Set(['ball', 'box', 'tray', 'back']);
const noGround = () => -1e9;

export class Actor {
  constructor(asset, id) {
    this.id = id; this.asset = asset;
    this.entry = held.get(asset.id); if (this.entry) this.entry.live++;
    const rec = ROSTER[asset.id], seed = ++count;
    const fig = this.fig = CAST.create(asset.id, { seed, hero: !!rec.hero });
    this.root = fig.root; this.body = fig.root; this.bones = fig.bones; this.meshes = fig.meshes;
    this.sex = ROLES[MODELS[id] || MODELS[asset.id]]?.sex || (rec.body[0] === 'f' ? 'f' : 'm');
    let m = measures.get(asset.id); if (!m) measures.set(asset.id, m = measure(fig));
    const an = this.an = new Animator(m, { sex: this.sex, role: rec.role, seed, host: this });
    an.nodAmp = TUNE.nodRad;
    this.hip = an.P.hip0;
    this.list = BODY.map(n => fig.bones[n]); this.fingers = FINGER_BONES.map(l => l.map(n => fig.bones[n]));
    this.lastF = new Float32Array(HC * 2).fill(-1);
    this.speed = 0; this.gait = 'walk'; this.rate = 1; this.lean = 0; this.look = null; this.eyesShut = false; this.params = {};
    this.talking = false; this.lips = null; this.jaw = 1; this.talk = 0; this.stress = 0;
    this.moodIn = null; this.mood = {}; this.moodDirty = true; this.vis = { vA: 0, vO: 0, vE: 0, vI: 0, vU: 0, vM: 0, browUp: 0 };
    fig.face.lips(this.vis); fig.face.lid = rec.lid || 0;
    this.props = {}; this.held = null; this.gripOver = null; this.clasp = 0;
    this.ctx = { camera: null, dist: 0, ground: null, wind: null }; this.wind = new THREE.Vector3();
    this.tgt = [0, 0, 0]; this.faceKey = '';
    this.play('idle', 0);
  }

  get cur() { return this.an.cur; }
  get t() { return this.an.t; } set t(v) { this.an.t = v; }
  get done() { return this.an.done; }
  get name() { return this.an.cur?.name; }
  get loco() { return this.an.loco; }
  get time() { return this.an.time; }
  get rp() { return this.an.pose.p; }

  play(name, fade = 0.35, o = {}) {
    const was = this.an.cur;
    this.an.params = this.params || {};
    this.an.play(name, fade, { ...o, rate: o.rate ?? 1 });
    if (fade <= 0 && was && this.posed) this.fig.teleport();
  }
  move(fade = 0.25) { this.an.speed = this.speed; this.an.move(fade); }
  setOverlay(name) { this.an.setOverlay(name); }

  setMood(m, k = 0.8) { this.moodIn = m; this.moodK = k; this.moodDirty = true; }
  readMood() {
    if (!this.moodDirty) return; this.moodDirty = false;
    this.mood = express(this.moodIn, this.moodK, this.jaw);
    this.moodName = moodOf(this.moodIn, this.jaw)?.name || null;
    this.faceKey = null;
  }
  settleFace() { this.readMood(); this.applyFace(); this.fig.face.settle(); }

  applyFace() {
    const mv = this.an.face, rec = this.fig.rec;
    let key = '';
    if (mv) for (const k in mv) key += k + Math.round(mv[k] * 20);
    if (key === this.faceKey) return; this.faceKey = key;
    const out = {};
    let tot = 0; for (const k in this.mood) { out[k] = this.mood[k] * TUNE.faceGain; tot += out[k]; }
    if (rec.rest) for (const k in rec.rest) out[k] = Math.max(out[k] || 0, rec.rest[k] * (1 - Math.min(1, tot)));
    if (mv) {
      let s = 0; for (const k in mv) s = Math.max(s, mv[k]);
      for (const k in out) out[k] *= 1 - 0.6 * Math.min(1, s);
      for (const k in mv) out[k] = Math.max(out[k] || 0, mv[k]);
    }
    this.fig.face.set(out);
  }

  // ------------------------------------------------------------ props
  hold(slot, obj, bone = 'handR', off = [0, 0, 0], rot = [0, 0, 0]) {
    if (this.props[slot]) { this.props[slot].removeFromParent(); delete this.props[slot]; }
    if (slot === 'h') { this.held = null; this.an.A.held = null; this.gripOver = null; }
    if (!obj) return null;
    obj.position.set(...off); obj.rotation.set(...rot); (this.bones[bone] || this.bones.handR).add(obj); this.props[slot] = obj; return obj;
  }
  /** Takes up a named prop, fitted to the hand by its shape. */
  carry(name, obj) {
    this.hold('h', null);
    if (!obj) return null;
    this.props.h = obj;
    this.held = { name, obj, fitted: false };
    this.fitHeld();
    return obj;
  }
  fitHeld() {
    const H = this.held, obj = H.obj, M = measureProp(obj), G = gripFor(H.name, M), m = this.an.m, pm = m.palm;
    H.fitted = !!M; H.G = G;
    const info = fit(obj, G, M, [-pm[0], pm[1], pm[2]]);
    H.info = { ...info, kind: G.kind, over: G.over, g: G.g, name: H.name };
    this.an.A.held = H.info; this.gripOver = G.over || null;
    if (FREE.has(G.kind)) {
      this.root.add(obj); obj.quaternion.identity();
      const s = info.size;
      if (G.kind === 'back') { if (s[0] > s[2] && s[0] > s[1]) obj.rotation.y = Math.PI / 2; else if (s[1] > s[2]) obj.rotation.x = Math.PI / 2; }
      else if (G.turn) obj.rotation.y = G.turn;
      if (G.kind === 'box' && s[2] > s[0] * 1.3 && !G.turn) obj.rotation.y = Math.PI / 2;
      H.mid = new THREE.Vector3(...info.mid).applyQuaternion(obj.quaternion);
      H.info.ext = obj.rotation.y ? [s[2], s[1], s[0]] : s;
      H.at = null;
    } else if (G.kind === 'worn') {
      this.bones.head.add(obj); obj.quaternion.identity();
      const f = m.face, c = G.at === 'eye' ? [0, f.eye[1] - 0.005, f.nasion[2] - info.size[2] / 2 + 0.008] : [0, f.ear[1] - 0.03 + info.size[1] / 2, f.ear[2]];
      if (G.at === 'ear') { const k = clamp((Math.abs(f.ear[0]) * 2 + 0.06) / Math.max(0.05, info.size[0]), 0.8, 1.3); obj.scale.setScalar(k); c[1] = f.ear[1] - 0.03 * k + info.size[1] * k / 2; obj.position.set(c[0] - info.mid[0] * k, c[1] - info.mid[1] * k, c[2] - info.mid[2] * k); return; }
      obj.position.set(c[0] - info.mid[0], c[1] - info.mid[1], c[2] - info.mid[2]);
    } else this.bones.handR.add(obj);
  }
  placeHeld(dt) {
    const H = this.held; if (!H) return;
    if (!H.fitted && H.obj.children.length) this.fitHeld();
    const kind = H.G.kind; if (!FREE.has(kind)) return;
    const P = this.an.P, an = this.an;
    let c;
    if (kind === 'ball') {
      c = an.ball;
      H.obj.visible = !(an.cur.mv.name === 'bowl' && !c);
      if (!c) { const g = P.grip(1), n = P.dir('handR', 0, -1, 0); c = [g[0] + n[0] * BALL_R, g[1] + n[1] * BALL_R, g[2] + n[2] * BALL_R]; }
      H.obj.position.set(c[0] - H.mid.x, c[1] - H.mid.y, c[2] - H.mid.z);
      return;
    }
    c = an.prop;
    if (!c) {
      if (kind === 'box') { const a = P.grip(0), b = P.grip(1); c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; }
      else if (kind === 'tray') { const g = P.grip(1); c = [g[0], g[1] + 0.02 + H.info.size[1] / 2, g[2]]; }
      else { const s = P.at('upperArmR'); c = [s[0] + 0.02, s[1] + 0.2, s[2]]; }
    }
    _v.set(c[0] - H.mid.x, c[1] - H.mid.y, c[2] - H.mid.z);
    if (!H.at) H.at = _v.clone(); else H.at.lerp(_v, 1 - Math.exp(-30 * dt));
    H.obj.position.copy(H.at);
  }
  /** Where a bowling ball sits in this body's hands, in world space, or null. */
  ballPos(out = new THREE.Vector3()) { const b = this.an.ball; return b ? this.root.localToWorld(out.set(b[0], b[1], b[2])) : null; }

  bone(name) { return this.bones[name]; }
  bonePos(name, out = new THREE.Vector3()) { return (this.bones[name] || this.bones.head).getWorldPosition(out); }
  // for poses written by scenes in the older format
  applyOver(o, w = 1) { applyOver(this.an.P, o, w); }
  reach(r, w = 1) { applyReach(this.an.P, r, w); }

  dispose() { if (this.entry) { this.entry.live--; this.entry = null; } this.fig.dispose(); }

  // ------------------------------------------------------------ frame
  update(dt) {
    const an = this.an, fig = this.fig, p = this.params || {};
    an.speed = this.speed; an.gait = this.gait; an.rate = this.rate ?? 1; an.lean = this.lean; an.params = p; an.talking = this.talking; an.eyesShut = this.eyesShut;
    if (this.look) { _v.copy(this.look); this.root.updateWorldMatrix(true, false); this.root.worldToLocal(_v); an.target = _v.toArray(this.tgt); } else an.target = null;

    const beat = this.talking ? (this.lips ? this.lips.stress || 0 : Math.max(0, Math.sin(an.time * 4.3) * Math.sin(an.time * 1.7))) : 0;
    this.stress = damp(this.stress, beat, 9, dt); an.nod = damp(an.nod, this.stress, 7, dt);

    const pose = an.update(dt);
    for (let b = 0; b < NB; b++) this.list[b].quaternion.fromArray(pose.q, b * 4);
    this.list[0].position.fromArray(pose.p);
    for (let s = 0; s < 2; s++) {
      let ch = false; for (let i = 0; i < HC; i++) { const v = pose.c[s * HC + i]; if (Math.abs(v - this.lastF[s * HC + i]) > 0.004) { ch = true; break; } }
      if (!ch) continue;
      for (let i = 0; i < HC; i++) this.lastF[s * HC + i] = pose.c[s * HC + i];
      fingerPose(_f, pose.c, s * HC, s);
      const F = this.fingers[s]; for (let i = 0; i < 15; i++) F[i].quaternion.fromArray(_f, i * 4);
    }
    this.placeHeld(dt);
    if (this.post) this.post(this, dt);
    this.faceUpdate(dt);

    for (const k of FX_SLOTS) if (p[k] !== undefined && p[k] !== fig.fx[k]) fig.setEffect(k, p[k]);
    if (p.glasses !== undefined && !!p.glasses !== fig.glassesOn) fig.setGlasses(p.glasses);

    const ctx = this.ctx, cam = ctx.camera = cameraOf(this.root);
    ctx.dist = cam ? cam.position.distanceTo(this.root.position) : 3;
    const mv = an.cur.mv;
    ctx.ground = mv.air ? noGround : null;
    if (p.wind !== undefined) ctx.wind = p.wind;
    else if (mv.air && /fly|glide|swim|tumble/.test(mv.name)) ctx.wind = this.wind.set(0, 0, -4).applyQuaternion(this.root.quaternion);
    else ctx.wind = null;
    fig.update(dt, ctx);
    this.posed = true;
  }

  faceUpdate(dt) {
    const F = this.fig.face, V = this.vis, t = this.an.time, U = TUNE;
    this.readMood(); this.applyFace();
    this.talk = damp(this.talk, this.talking ? 1 : 0, 12, dt);
    let open = 0, round = 0, wide = 0;
    if (this.lips) ({ open, round, wide } = this.lips);
    else if (this.talking) { open = Math.max(0, Math.sin(t * 13) * 0.5 + Math.sin(t * 7.3 + 1) * 0.4 + 0.25); round = Math.max(0, Math.sin(t * 4.1)); wide = Math.max(0, Math.sin(t * 3.3 + 2)); }
    const k = this.talk * this.jaw, o = clamp(open * k, 0, 1.2), r = round * this.talk, w = wide * this.talk * (1 - r), sh = Math.min(1, o * 1.6);
    V.vA = o * U.jawOpen * 1.1 * (1 - 0.6 * r) * (1 - 0.5 * w);
    V.vO = r * sh * U.lipRound * 1.1; V.vU = r * sh * 0.3;
    V.vE = w * sh * U.lipWide; V.vI = w * sh * 0.4;
    V.vM = this.talk * (1 - Math.min(1, o * 5)) * 0.5;
    V.browUp = this.stress * U.browLift * (this.mood.angry ? 0.3 : 1);
    F.blinkIn = this.eyesShut ? 1 : null;
    _q.setFromEuler(_e.set(-clamp(this.an.gaze[1], -0.3, 0.3), clamp(this.an.gaze[0], -0.5, 0.5), 0, 'YXZ'));
    this.fig.eyeBase[0].copy(_q); this.fig.eyeBase[1].copy(_q);
  }
}

// Baked hero models behind the shared Figure. The solver in rt/ poses a skeleton with our bone names;
// this module carries that pose, the face and the body effects over to the hero body.
import * as THREE from '../../vendor/three.module.min.js';
import { CAST } from '../../core/vocab.js';
import { TUNE } from '../rt/tuning.js';
import { C } from '../rt/pose.js';
import { Face, EXPR } from '../rt/face.js';
import { createLibrary } from './library.js';
import { createBody } from './figure.js';
import { TUNE as HT } from './tuning.js';
import { SKELS, LOOKS } from './looks.js';
import { FIT } from './fit.js';

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const I = new THREE.Quaternion(), _q = new THREE.Quaternion();

// Our bone name -> hero bone name.
const MAP = { hips: 'hips', spine: 'spine', chest: 'upperchest', neck: 'neck', neck2: 'neck2', head: 'head', jaw: 'jaw', tail1: 'tail1', tail2: 'tail2', tail3: 'tail3' };
for (const [s, t] of [['L', '_l'], ['R', '_r']]) for (const [a, b] of [['eye', 'eye'], ['ear', 'ear'], ['shoulder', 'clavicle'], ['upperArm', 'upperarm'], ['foreArm', 'forearm'], ['hand', 'hand'],
  ['fingers', 'fingers1'], ['fingers2', 'fingers2'], ['index', 'index1'], ['thumb', 'thumb1'], ['thigh', 'thigh'], ['shin', 'shin'], ['foot', 'foot'], ['toe', 'toe'],
  ['frontUpper', 'fleg1'], ['frontLower', 'fleg3'], ['frontFoot', 'fhoof'], ['backUpper', 'bleg1'], ['backLower', 'bleg3'], ['backFoot', 'bhoof']]) MAP[a + s] = b + t;
const BACK = Object.fromEntries(Object.entries(MAP).map(([a, b]) => [b, a]));

export const heroLooks = () => Object.keys(LOOKS).filter(k => FIT[k]);
// A character is replaced only when every costume has a hero model, so nobody changes style between scenes.
const whole = new Map();
export function hasHero(id, costume) {
  let ok = whole.get(id);
  if (ok === undefined) { ok = !!CAST[id] && CAST[id][3].every(c => LOOKS[`${id}:${c}`] && FIT[`${id}:${c}`]); whole.set(id, ok); }
  return (ok || globalThis.S3_HERO_PREVIEW === true) && !!LOOKS[`${id}:${costume}`] && !!FIT[`${id}:${costume}`];
}

// The skeleton our solver sees: hero joints under our names, skipping joints we do not drive.
export function solverBones(src) {
  const at = {}, par = {}, bones = [], idx = {};
  for (const [n, p, x, y, z] of src) {
    at[n] = [x, y, z]; par[n] = p;
    const ours = BACK[n]; if (!ours) continue;
    let up = p; while (up && !BACK[up]) up = par[up];
    idx[ours] = bones.length; bones.push({ name: ours, src: n, parent: up ? idx[BACK[up]] : -1, p: at[n], via: p && !BACK[p] ? p : null });
  }
  return { bones, idx, at, par };
}

export function createHeroes(R) {
  const lib = createLibrary(R), models = new Map();
  return {
    lib, on: true,
    has(id, costume) { return this.on && hasHero(id, costume); },
    model(id, costume) {
      const key = `${id}:${costume}`; let m = models.get(key);
      if (!m) {
        const L = LOOKS[key], F = FIT[key];
        const def = { ...L, ...(F.def || {}), bones: SKELS[L.b], base: `assets/${CAST[id][4]}/`, face: { ...(L.face || {}), ...(F.face || {}) }, eyes: L.eyes && { ...L.eyes, ...(F.eyes || {}) } };
        const { bones, idx } = solverBones(def.bones);
        const sockets = {}; for (const [n, [b, p, q]] of Object.entries(F.sockets)) sockets[n] = { bone: idx[b], p, q: q || null };
        m = { hero: true, key, def, bones, index_: idx, sockets, springs: [], info: { ...F.info, id, costume }, _back: F.back ? { ...F.back, top: Float32Array.from(F.back.top), bone: Int16Array.from(F.back.bone, b => idx[b]) } : undefined };
        models.set(key, m);
      }
      return m;
    },
    load(id, costume) { const m = this.model(id, costume); return lib.load(m.key, m.def).p; },
    ready: () => lib.ready(),
    trim: keep => lib.trim(keep),
  };
}

// Translates the face state our Figure computes into hero expressions and visemes.
class HeroFace extends Face {
  constructor(S, info, rnd, body) { super(S, { ...info, face: { S: 0.1, eyes: [] } }, rnd); this.body = body; }
  update(dt, s) {
    super.update(dt, s); // keeps ear mood, pupil and jaw readings for the rest of the runtime
    const B = this.body, F = B.face, w = {};
    const ow = s.over && EXPR[s.over] ? clamp(s.overW ?? 1) : 0;
    if (s.face && s.face !== 'neutral' && EXPR[s.face]) w[s.face] = (s.w ?? 1) * (1 - ow);
    if (ow > 0) w[s.over] = (w[s.over] || 0) + ow;
    const micro = s.face === 'laugh' || s.over === 'laugh' ? Math.sin(this.t * 22) * 0.08 : 0;
    if (s.shut > 0) w.blink = clamp(s.shut);
    F.set(w); F.auto = TUNE.on.blink && !s.still;
    let vis = s.viseme, talk = s.talk || 0;
    if (!vis && s.text && s.speaking) { const u = clamp(s.tt / Math.max(0.1, s.dur - 0.25), 0, 0.999); const j = Math.floor(u * s.text.length); vis = s.text[j] === ' ' ? s.text[j + 1] : s.text[j]; if (!/[a-z]/i.test(vis || '')) vis = null; }
    if (!s.speaking) { talk = 0; vis = null; }
    else if (s.viseme && s.viseme !== 'M') talk = Math.max(talk, 0.35);
    F.mouth(talk * (s.amp ?? 1), vis);
    B.jaw = Math.max(0, (s.jaw || 0) + micro + Math.max(0, s.tongue || 0) * 0.25);
    B.big = s.big || 0;
    B.dazed = s.face === 'dizzy' || s.over === 'dizzy' ? 0.6 : 0;
    B.tongue = Math.max(0, s.tongue || 0);
    // gaze without our own darts; the hero face adds its own
    const gx = clamp((s.gazeX || 0), -TUNE.eyeYawMax, TUNE.eyeYawMax), gy = clamp((s.gazeY || 0), -TUNE.eyePitchMax, TUNE.eyePitchMax), k = s.snap ? 1 : 1 - Math.exp(-TUNE.eyeK * dt);
    B.look[0] += (gx - B.look[0]) * k; B.look[1] += (gy - B.look[1]) * k;
    if (s.snap) F.snap();
  }
}

// Props that have no counterpart in the baked meshes: a tongue that pokes out and Puss's claws.
let kit;
function props() {
  if (kit) return kit;
  const t = new THREE.SphereGeometry(1, 12, 8); t.scale(0.5, 0.16, 1); t.translate(0, 0, 0.8);
  const c = new THREE.ConeGeometry(0.12, 1, 5); c.translate(0, 0.5, 0);
  return (kit = { tongue: t, tongueM: new THREE.MeshStandardMaterial({ color: '#b8505a', roughness: 0.35 }), claw: c, clawM: new THREE.MeshStandardMaterial({ color: '#efe6d4', roughness: 0.3 }) });
}

export class Hero {
  constructor(fig, model, onFail) {
    this.fig = fig; this.model = model; const H = fig.sys.heroes, def = model.def;
    const B = this.body = createBody(def, H.lib, { seed: fig.seed });
    this.objs = model.bones.map(b => B.all[b.src]);
    this.via = model.bones.map(b => (b.via ? B.all[b.via] : null));
    this.ctx = { wind: new THREE.Vector3(), time: undefined };
    this.F = { flash: 0, glow: 0, magic: 0, wet: 0, mud: 0, soot: 0, ghost: 0, blush: 0, gloweyes: 0, stink: 0, frizz: 0 };
    this.fingers = ['l', 'r'].map(s => ({ i1: B.all['index1_' + s], i2: B.all['index2_' + s], t1: B.all['thumb1_' + s], t2: B.all['thumb2_' + s] })).filter(f => f.i1);
    this.L = H.lib.load(model.key, def); this.L.live++;
    if (this.L.groups) B.build(this.L.groups);
    else this.L.p.then(g => { if (this.dead) return; B.build(g); if (fig.lastA) { fig.fresh = true; fig.update(0, fig.lastA, fig.lastCtx || {}); } }, e => { if (!this.dead) onFail?.(e); });
  }
  face(S, info, rnd) { return new HeroFace(S, info, rnd, this.body); }
  bind(rig) {
    // ears answer to the hero's own mood layer; tails keep a gentler wag
    rig.ears = [-1, -1];
    if (this.body.motion.hat) rig.hat = -1;
  }
  // Level of detail on top of the shared choice.
  lod(l, n) {
    const f = this.fig; if (f.lod >= 0) return l;
    let min = f.sys.heroes.lib.minLod;
    if (n > HT.busyLod && !f.o.hero) min = Math.max(min, 1);
    return Math.max(l, min);
  }
  fur(on, k, rel, n) {
    const max = HT.furShells[this.fig.sys.heroes.lib.level] || 0;
    if (!on || !max) return this.body.setFur(0, 0);
    const busy = n > TUNE.busyFrom ? HT.busyFur : 1, near = this.fig.lod >= 0 ? 1 : clamp(1.3 - rel / TUNE.furDist, 0.4, 1);
    this.body.setFur(k, Math.max(3, Math.round(max * busy * near)));
  }
  update(dt, a, ctx, fresh) {
    const f = this.fig, S = f.S, B = this.body, P = f.P;
    for (let i = 0; i < S.n; i++) {
      const o = this.objs[i], via = this.via[i];
      if (!via) { o.quaternion.copy(S.q[i]); o.position.copy(S.p[i]); continue; }
      if (via.name === 'chest' && HT.chestShare > 0) {
        // share the bend with the lower chest while the upper chest lands exactly where the solver put it
        via.quaternion.slerpQuaternions(I, S.q[i], HT.chestShare); _q.copy(via.quaternion).invert();
        o.quaternion.multiplyQuaternions(_q, S.q[i]); o.position.subVectors(S.p[i], via.position).applyQuaternion(_q);
      } else { o.quaternion.copy(S.q[i]); o.position.subVectors(S.p[i], via.position); }
    }
    for (const h of this.fingers) { h.i1.quaternion.slerp(I, 1 - HT.indexK); h.i2?.quaternion.copy(h.i1.quaternion); if (h.t1 && h.t2) h.t2.quaternion.slerpQuaternions(I, h.t1.quaternion, HT.thumb2K); }
    B.all.jaw?.quaternion.identity();

    // effects, already eased by BodyFx
    const U = f.U, F = this.F, u0 = U.uFx0.value, u1 = U.uFx1.value, u2 = U.uFx2.value, u3 = U.uFx3.value;
    F.flash = u0.x; F.glow = u0.y; F.magic = u0.z; F.wet = u0.w; F.mud = u1.x; F.soot = u1.y; F.ghost = u1.z; F.blush = u1.w; F.gloweyes = u2.x; F.stink = u2.z; F.frizz = u3.x;
    B.effects(F);
    B.dizzy = Math.max(B.dazed || 0, f.fx.v.dizzy || 0);
    B.perk = clamp(P[C.ear] || 0, -1, 1);
    if (B.motion.hat) { if (a.data?.hatOff === false && !/hat_/.test(a.act?.clip || '')) f.hatOff = 0; B.hatOff = a.data?.hatOff ? 1 : f.hatOff ? 1 : 0; }
    this.extras(f.fx.v.claws || 0);

    const rw = f.sys.R?.wind, w = this.ctx.wind;
    if (rw && rw.w !== undefined) w.set(rw.x * rw.z * 1.2, 0, rw.y * rw.z * 1.2); else if (typeof ctx.wind === 'number') w.set(ctx.wind * 2, 0, ctx.wind); else w.set(0.3, 0, 0.15);
    this.ctx.time = ctx.g?.time;
    B.amount = clamp(f.sys.R?.settings?.motion ?? 1);
    B.near = f.curLod < 2; B.live = TUNE.on.springs && f.curLod < 2 && (f.sys.heroes.lib.level > 0 || !!f.o.hero);
    if (fresh) B.reset();
    B.update(dt, this.ctx);
  }
  extras(claws) {
    const B = this.body, info = this.model.info;
    const tg = B.tongue || 0;
    if ((tg > 0.02 || this.tongue) && B.all.head) {
      if (!this.tongue) { const K = props(), m = this.model.sockets.mouth, h = this.model.bones[this.model.index_.head].p; this.tongue = new THREE.Mesh(K.tongue, K.tongueM); this.tongue.position.set(m.p[0] - h[0], m.p[1] - h[1], m.p[2] - h[2]); this.tongueAt = this.tongue.position.clone(); B.all.head.add(this.tongue); }
      const r = (info.tongueR || info.headR * 0.3), t = this.tongue; t.visible = tg > 0.02;
      t.scale.set(r, r, r * (0.6 + tg)); t.position.copy(this.tongueAt); t.position.z -= r * 0.9; t.position.y -= r * 0.25 * (B.face.out.jawOpen || 0.3); t.rotation.x = 0.25 * tg;
    }
    if (info.claws && (claws > 0.02 || this.claws)) {
      if (!this.claws) {
        const K = props(); this.claws = [];
        for (const s of ['l', 'r']) for (const n of ['index2_', 'fingers2_']) { const b = B.all[n + s]; if (!b) continue; const c = new THREE.Mesh(K.claw, K.clawM); c.rotation.z = s === 'l' ? -Math.PI / 2 : Math.PI / 2; c.position.x = (s === 'l' ? 1 : -1) * info.claws * 0.5; b.add(c); this.claws.push(c); }
      }
      for (const c of this.claws) { c.visible = claws > 0.02; c.scale.setScalar(info.claws * Math.max(0.01, claws)); }
    }
  }
  stats() { const [tris, fur] = this.body.tris(); return { tris, fur, lod: this.fig.curLod, bones: this.body.skeleton.bones.length, verts: this.body.meshes.reduce((s, m) => s + (m.userData.fur ? 0 : m.geometry.attributes.position.count), 0), hero: true }; }
  dispose() { this.dead = true; this.L.live--; this.fig.sys.heroes.lib.touch(this.L); this.body.dispose(); }
}

// Draws one running Game: world, figures, effects and the camera.
import * as THREE from 'three';
import { Stage } from './gfx/stage.js';
import { sweepTex } from './gfx/assets.js';
import { World, preload } from './gfx/world.js';
import { figure, loadLook, lookReady, packOf } from './gfx/figure.js';
import { model, loadKit, KIT } from './gfx/kit.js';
import { COL } from './gfx/fx.js';
import { T, FEEL } from '../core/tuning.js';
import { clamp, damp, lerp, dist, angleTo, wrap, turnTo, smooth } from '../core/util.js';
import { CAST, FOES, ALLIES, FORMS, SKINS, RELICS } from '../core/data.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V(), _b = V(), _c = V(), _d = V();
const col = c => COL[c] || COL.white;
const dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const HORSE = { model: 'horse', tint: { 1: '#5a78b8', 2: '#a8c8f0', 3: '#60b0ff' }, s: 1 };
const ARMED = new Set(['noob', 'plate', 'hale', 'barbarian', 'knight', 'anorak', 'paper']);
const RELIC_COL = { copper: 'copper', jade: 'jade', crystal: 'crystal', egg: 'white' };
// Where two hands go in a shared moment, in the figure's own frame (x left, z forward).
const POLE = { out: [V(1, -0.7, 0.1), V(-1, -0.7, 0.1)], down: [V(0.5, -1, -0.3), V(-0.5, -1, -0.3)], back: [V(0.3, 0, -1), V(-0.3, 0, -1)] };
const GRIP = { hugL: [[-1, 0.15, 0.1], [0, 0, -1]], hugR: [[1, 0.1, 0.1], [0, 0, -1]], shake: [[0.1, -0.15, 1], [1, 0, 0]], handL: [[0.45, -1, 0.1], [0.6, 0.3, 0.7]], handR: [[-0.45, -1, 0.1], [-0.6, 0.3, 0.7]] };
const REACT = { happy: 'warm', joy: 'happy', warm: 'warm', wry: 'wry', sad: 'sad', grief: 'grief', wow: 'wow', fear: 'fear', tense: 'tense', stern: 'stern', cold: 'cold', angry: 'stern' };
import { PEER_ANIM, PEER_FORM } from './live.js';
import { find } from './voice.js';
const CLOSE = new Set(['sad', 'grief', 'fear', 'angry', 'joy', 'wow', 'sneer', 'warm']);

export class View {
  static async create(canvas, q, o) { return new View(await Stage.create(canvas, q, o)); }
  constructor(S) {
    this.S = S; this.opts = { shake: 1, flash: 1, motion: 1 };
    this.figs = new Map(); this.peers = new Map(); this.props = new Map(); this.decals = new Map(); this.loading = new Set();
    this.yaw = 0; this.pitch = 0.22; this.zoom = 1; this.camD = 5; this.focus = V(); this.camPos = V(); this.camAt = V();
    this.trauma = 0; this.hurtV = 0; this.flashV = V(); this.fade = 1; this.t = 0; this.idleLook = 9; this.fov = T.camFovDeg; this.bars = 0; this.dof = 0; this.talkMix = 0; this.cover = [0, 0]; this.shift = [0, 0];
    this.g = new THREE.Group(); S.scene.add(this.g);
    this.gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16).scale(1, 1.5, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2, 0.5) }));
    this.gem.visible = false; S.scene.add(this.gem);
    this.rand = Math.random; this.speech = { who: null, level: 0, tone: 0, face: '', on: false, held: false }; this.worn = new Map();
  }
  get cam() { return this.S.camera; }
  resize(w, h) { this.w = w; this.h = h; this.cam.clearViewOffset(); this.shift = [0, 0]; this.S.resize(w, h); }

  // ------------------------------------------------------------ loading
  looksFor(g) {
    const out = [this.heroLook(g).look], L = g.sim.L;
    for (const e of g.sim.ents) out.push(e.d.look);
    const foe = t => { const f = FOES[t]; if (f) { out.push(f.look); if (f.adds) out.push(FOES[f.adds].look); } };
    for (const c of g.sim.camps) foe(c.type);
    for (const s of g.quest?.steps || []) if (s.zone === L.id) {
      for (const w of [s.who, ...Object.keys(s.cast || {})]) if (CAST[w]?.look) { out.push(CAST[w].look); if (L.giant && ALLIES['g_' + w]) out.push(ALLIES['g_' + w].look); }
      for (const w of s.waves || []) Object.keys(w).forEach(foe);
      for (const a of s.ally || []) out.push(ALLIES[a].look);
      if (s.boss) foe(s.boss); if (s.form) out.push(FORMS[s.form].look);
    }
    if (g.quest?.form && L.giant) out.push(FORMS[g.quest.form].look);
    if (g.side?.zone === L.id) for (const w of g.side.foes) Object.keys(w).forEach(foe);
    if (L.raid) { foe(g.raid.foe); for (const a of L.giant ? ['g_aech', 'g_shoto'] : ['gunter', 'gunter2']) out.push(ALLIES[a].look); }
    if (g.has('mount') && !L.indoor) out.push(HORSE);
    return out;
  }
  heroLook(g) {
    const sim = g.sim, p = sim.p;
    if (p.form) return { key: p.form, look: FORMS[p.form].look };
    const o = g.outfit(), armed = sim.canFight && (ARMED.has(o.key) || o.key.startsWith('skin'));
    const w = armed ? (o.key === 'paper' ? 'shortsword' : sim.st.weapon) : null;
    return { key: o.key + ':' + w, look: o.look, w };
  }
  async load(g) {
    const L = g.sim.L, look = g.look || L.look;
    await Promise.all([preload(L), this.S.setLook(look), ...this.looksFor(g).map(loadLook)]);
    this.lookName = look;
    this.build(g); sweepTex();
  }
  build(g) {
    this.clear();
    const L = g.sim.L;
    this.world = new World(this.S, L, { rows: g.board() }); this.L = L; this.sim = g.sim; this.game = g;
    this.S.fx.extra = R => this.draw(R); this.S.fx.scale = g.sim.k > 1 ? g.sim.k * 0.6 : 1; this.frame = { d: 1, lift: 0, tilt: 0, x: 0, z: 0, side: 0 };
    const cam = this.cam; cam.near = L.giant ? 1 : 0.12; cam.far = L.giant ? 6000 : 4000; cam.updateProjectionMatrix();
    this.applyTags(g);
    this.snapCam(g);
    this.fade = 1; this.reveal = 0;
  }
  clear() {
    for (const f of this.figs.values()) f.f?.dispose();
    for (const f of this.peers.values()) this.dropPeer(f);
    this.hero?.f.dispose(); this.horse?.dispose();
    this.figs.clear(); this.peers.clear(); this.props.clear(); this.decals.clear(); this.g.clear();
    this.hero = null; this.horse = null; this.goalDecal = null; this.selDecal = null; this.cine = this.keepCine ? this.cine : null; this.shot = null; this.talkMix = 0; this.relic = null; this.worn.clear(); this.speaker = null;
    this.world?.dispose(); this.world = null; this.S.fx.clear(); this.S.fx.extra = null; this.sim = null; this.trauma = 0; this.hurtV = 0;
  }
  async setQuality(q) {
    const g = this.game; this.clear(); this.S.setQuality(q);
    if (g?.sim) { await preload(g.sim.L); this.build(g); this.fade = 0; }
  }
  applyTags(g) {
    if (!this.world) return;
    for (const k in this.world.tags) this.world.show(k, g.tags[k] ?? true);
    if (g.look && g.look !== this.lookName) { this.lookName = g.look; this.S.setLook(g.look).catch(() => {}); }
  }
  want(look) {
    if (lookReady(look)) return true;
    const k = look.model ? packOf(look.model) : look.body;
    if (!this.loading.has(k)) { this.loading.add(k); loadLook(look).catch(() => {}).finally(() => this.loading.delete(k)); }
    return false;
  }

  // ------------------------------------------------------------ figures
  make(look, seed, w) { const f = figure(look, seed, w); this.g.add(f.root); return { f, fl: 0, born: 0, acc: 0, look }; }
  /** Who is speaking in the current scene, and the expression each face keeps while listening. */
  stage(g) {
    const m = g.modal, sp = this.speech; this.scene = sp.held || m?.k === 'talk' || m?.k === 'choose' || m?.k === 'quiz';
    if (!this.scene) { if (this.worn.size) this.worn.clear(); this.speaker = null; return; }
    const w = sp.who; this.speaker = !w ? null : w === 'me' || w === 'wade' ? g.sim.p : g.speaker(w);
    if (this.speaker) this.worn.set(this.speaker, sp.face);
    else if (sp.face && REACT[sp.face]) this.worn.set(g.sim.p, REACT[sp.face]); // narration colours the hero's face
  }
  act(e, s) {
    if (!this.scene) return s;
    const sp = this.speech; s.attend = true; s.mood = this.worn.get(e) || undefined;
    if (e === this.speaker) { s.talk = sp.level; s.tone = sp.tone; s.speaking = sp.on; }
    return s;
  }
  /** Hand targets for a hug, a handshake or joined hands. */
  reachFor(e, f, o, of) {
    const h = Math.min(f.height, of.height), R = f.reach ||= [0, 1].map(() => ({ at: V(), dir: V(), palm: V() })), one = f.reach1 ||= [R[0]], c = Math.cos(e.a), n = Math.sin(e.a);
    const put = (i, s, x, y, z, pole, [d, pm]) => { const r = R[i]; r.s = s; r.at.set(e.x + x * c + z * n, e.y + y, e.z - x * n + z * c); r.pole = pole[s === 'L' ? 0 : 1]; r.dir.fromArray(d); r.palm.fromArray(pm); };
    const dx = o.x - e.x, dz = o.z - e.z, ox = dx * c - dz * n, oz = dx * n + dz * c; // the other, in this frame
    if (e.pose === 'hug') {
      const hi = e.npc ? -0.06 : 0.02, pat = e.npc ? 0 : 0.01 * Math.sin(this.t * 5), back = oz + 0.17;
      put(0, 'L', ox + 0.1, h * (0.75 + hi), back, POLE.out, GRIP.hugL); put(1, 'R', ox - 0.1, h * (0.72 + hi) + pat, back, POLE.out, GRIP.hugR);
      return R;
    }
    if (e.pose === 'shake') { put(0, 'R', ox / 2 - 0.025, h * 0.62 + 0.02 * Math.sin(this.t * 9) * clamp(2.5 - f.poseT, 0, 1), oz / 2 - 0.09, POLE.down, GRIP.shake); return one; }
    const g = ox > 0 ? 1 : -1;
    put(0, g > 0 ? 'L' : 'R', ox / 2 - g * 0.035, h * 0.54, oz / 2 + 0.06, POLE.back, g > 0 ? GRIP.handL : GRIP.handR); return one;
  }
  steed(seed) { const h = figure(HORSE, seed); h.aura(0.7, [0.3, 0.6, 1]); this.g.add(h.root); return h; }
  /** Move a mount under its rider and return how high the rider sits. */
  ride(h, f, o, dt, air) {
    h.root.visible = true; h.root.position.set(o.x, o.y, o.z); h.root.rotation.y = o.a; h.update(dt, { speed: o.speed, air });
    return h.h + 0.1 - f.b.leg * f.size + (h.bob || 0);
  }
  dropPeer(F) { F.f?.dispose(); F.horse?.dispose(); }
  syncHero(g, dt) {
    const sim = g.sim, p = sim.p, h = this.heroLook(g);
    if (this.hero?.key !== h.key && this.want(h.look)) { this.hero?.f.dispose(); this.hero = this.make(h.look, 1, h.w); this.hero.key = h.key; }
    const H = this.hero; if (!H) return;
    const f = H.f; let y = p.y, st = p.dead > 0 ? 'dead' : g.channel ? 'use' : p.st, pose = p.pose;
    if (p.mount && this.want(HORSE)) {
      this.horse ||= this.steed(3); y += this.ride(this.horse, f, p, dt, !p.ground); pose = 'ride'; st = 'move';
      if (p.speed > 8 && this.rand() < dt * 20) this.S.fx.motes(p.x - Math.sin(p.a) * 1.1, p.y + 0.3, p.z - Math.cos(p.a) * 1.1, COL.spirit, 1, 0.4, 1, 0.8, 0.1);
    } else if (this.horse) this.horse.root.visible = false;
    if (this.emote && (p.speed > 0.5 || p.st !== 'move' || (this.emote.t -= dt) < 0)) this.emote = null;
    if (!pose && this.emote) pose = this.emote.k;
    if (p.flying && !p.form) pose = 'fly';
    if (st === 'channel' && p.form === 'ultra') pose = 'beam';
    const talking = g.modal?.k === 'talk', speaking = this.speaker === p;
    f.root.position.set(p.x, y, p.z); f.root.rotation.y = p.a;
    if (f.weapon) { f.sheathed = this.scene && (!!this.shot?.o || this.speech.held); f.weapon.visible = !pose && !f.sheathed; } // blades are put away for a conversation
    const o = this.shot?.o, mate = p.mate && f.b ? this.figs.get(p.mate.id)?.f : null;
    const look = mate?.b && pose === 'hands' ? wrap(angleTo(p, p.mate) - p.a) * 0.6 : this.scene && o && !pose ? wrap(angleTo(p, o) - p.a) : 0;
    f.update(dt, this.act(p, { speed: p.speed, air: !p.ground && !p.mount, vy: p.vy, st: p.flying && !p.form ? 'float' : st, stT: p.stT, act: p.act, combat: p.combat > 0 && !talking, pose, look: Math.abs(look) < 2 ? look : 0, idle: speaking && this.speech.on ? 'talk' : undefined, reach: mate?.b ? this.reachFor(p, f, p.mate, mate) : null }));
    if (mate?.b && pose === 'shake' && this.rand() < dt * 12) { // power passes from one hand to the other
      const fx = this.S.fx, m = _a.set((p.x + p.mate.x) / 2, p.y + Math.min(f.height, mate.height) * 0.62, (p.z + p.mate.z) / 2), o = this.rand() < 0.7 ? p : p.mate;
      fx.bolt(m, _b.set(o.x + (this.rand() - 0.5) * 0.9, p.y + 0.2 + this.rand() * 1.9, o.z + (this.rand() - 0.5) * 0.9), COL.storm, { life: 0.2, w: 0.035, j: 0.1, n: 5 });
      fx.glow(m.x, m.y, m.z, COL.storm, 0.3, 0.2, 0.25 * this.opts.flash);
      if (this.rand() < 0.3) fx.sparks(m.x, m.y, m.z, COL.storm, 3, 3, null, 0.4, 0.03);
    }
    H.fl = Math.max(0, H.fl - dt * 6);
    f.flash(H.fl * 0.5 * this.opts.flash, [1, 0.3, 0.2]);
    f.aura(this.ultraGlow || (p.st === 'dash' ? 1 : 0), [0.5, 0.8, 1.5]);
    if (p.flying) this.S.fx.add.add(p.x, p.y + 0.1 * sim.k, p.z, 0, -4 * sim.k, 0, 0.3, 0.5 * sim.k, 0.1, 0.6, 1.6, 3, 0.8, 0);
    if (p.form && p.speed > 5 && p.ground && this.rand() < dt * 6) this.S.fx.smoke(p.x, p.y, p.z, 1, { size: 6, sp: 6, life: 1.5 });
    if (!p.form && p.speed > 10 && p.ground && !sim.L.indoor && this.rand() < dt * 8) this.S.fx.smoke(p.x, p.y, p.z, 1, { size: 0.6, sp: 1, life: 0.6, a: 0.35 });
  }
  syncEnts(g, dt) {
    const sim = g.sim, p = sim.p, k = sim.k, seen = new Set(), far = (T.crowdRadiusM * (0.5 + this.S.q.crowd * 0.6)) * k;
    let made = 0;
    for (const e of sim.ents) {
      if (e.hidden || e.gone) continue;
      const d = dist(e, p), lim = e.npc && !e.story ? far : e.boss ? 400 * k : 130 * k;
      if (d > lim) continue;
      seen.add(e.id);
      let F = this.figs.get(e.id);
      if (!F) {
        if (!this.want(e.d.look) || (made > 3 && !this.instant)) continue;
        made++; F = this.make(e.d.look, e.id % 97); F.e = e; this.figs.set(e.id, F);
        if (e.scale) { F.f.root.scale.setScalar(e.scale); F.f.height *= e.scale; }
        if (this.instant || this.fade > 0.5) F.born = 1;
      }
      const f = F.f; F.born = Math.min(1, F.born + dt * 3);
      f.root.position.set(e.x, e.y, e.z); f.root.rotation.y = e.a;
      let st = e.st, stT = e.stT, s;
      if (e.npc) {
        const look = !e.story && d < 8 && e.speed < 0.2 ? wrap(angleTo(e, p) - e.a) : 0;
        s = { speed: e.speed, st: st === 'sit' || st === 'float' ? st : 'move', pose: e.pose, look, idle: e === this.speaker && this.speech.on ? 'talk' : undefined, scale: e.scale, near: d < 25 * k };
        if (e.story) this.act(e, s);
        if (e.mate && this.hero?.f.b && f.b) { s.reach = this.reachFor(e, f, e.mate, this.hero.f); if (e.pose === 'hands') s.look = wrap(angleTo(e, e.mate) - e.a) * 0.6; }
        if (f.held) for (const w of f.held) w.visible = !e.pose;
      } else {
        if (st === 'special') { if (e.stT < e.wind) st = 'wind'; else { st = 'act'; stT = e.stT - e.wind; } }
        else if (st === 'recover') st = 'act';
        else if (st !== 'wind' && st !== 'stun' && st !== 'dead') st = 'move';
        s = { speed: e.speed, st, stT: Math.max(0, stT), act: (e.act || 0) + (st === 'wind' ? 1 : 0), wind: e.wind, mode: e.mode, combat: e.st !== 'idle' && e.st !== 'return' && !e.passive && !(e.ally && p.combat <= 0) };
        if (st === 'stun') s.stT = 0;
        s.near = d < 25 * k; if (e.ally) this.act(e, s);
      }
      F.acc += dt;
      if (d < 30 * k || F.acc > 0.05 || !F.init) { f.update(F.acc, s); F.acc = 0; F.init = true; }
      F.fl = Math.max(0, F.fl - dt / T.hitFlashS * 0.8);
      const tell = st === 'wind' && e.team === 1 ? 0.25 + 0.35 * clamp(stT / (e.wind || 0.6), 0, 1) : 0, big = e.boss ? 0.35 : 1;
      if (F.fl > 0) f.flash(F.fl * 0.55 * big * this.opts.flash); else f.flash(tell * 0.5 * big * Math.max(0.3, this.opts.flash), [1, 0.25, 0.1]);
      if (!f.holo && !e.npc) { const c = col(e.d.col || 'rage'); f.aura(e.raged ? 0.6 + 0.2 * Math.sin(this.t * 6) : e.raid ? 0.4 : e.ally ? 0.15 : 0, e.ally ? [0.3, 0.8, 1.2] : dim(c, 0.4)); }
      // whoever stands between the eye and the hero turns to glass
      let see = 1;
      if (!this.cine && !g.modal && d < this.camD + e.r + f.height) {
        const C = this.cam.position, ax = p.x - C.x, az = p.z - C.z, l2 = ax * ax + az * az || 1, t = ((e.x - C.x) * ax + (e.z - C.z) * az) / l2;
        const r = Math.max(e.r, f.height * 0.22), off = Math.hypot(C.x + ax * t - e.x, C.z + az * t - e.z), cy = C.y + (p.y + 1.3 * k - C.y) * clamp(t, 0, 1);
        if (t < 0.85 && t > -r / Math.sqrt(l2) && off < r + 0.3 * k && cy < e.y + f.height) see = e.boss ? 0.55 : e.dead ? 0.15 : T.camOccluderFade;
        else if (e.ally && t < 0.7 && t > -0.2 && off < r + (e.r + 1.5 * k)) see = 0.45;
      } else if (!this.cine && g.modal && this.shot?.o && e !== this.shot.subj) see = this.inShot(e, f.height);
      if ((this.shot?.cut || (this.cut && !g.modal)) && !this.cine) F.see = see;
      F.see = F.see === undefined ? see : damp(F.see, see, 10, dt);
      f.opacity = (e.dead ? clamp((T.corpseS - e.stT) / 0.8, 0, 1) : F.born) * (F.see > 0.98 ? 1 : F.see);
    }
    for (const [id, F] of this.figs) if (!seen.has(id)) { F.f.dispose(); this.figs.delete(id); }
  }
  syncPeers(g, dt) {
    const seen = new Set();
    for (const [id, pr] of g.peers) {
      if (pr.zone !== g.zone) continue;
      const form = PEER_FORM[pr.form] || null, look = form ? FORMS[form].look : SKINS[pr.skin] || SKINS[0], key = form || 's' + pr.skin;
      seen.add(id);
      let F = this.peers.get(id);
      if (F && F.key !== key) { this.dropPeer(F); this.peers.delete(id); F = null; }
      if (!F) { if (!this.want(look)) continue; F = this.make(look, id, form ? undefined : 'sword'); F.key = key; F.st = ''; F.t = 0; this.peers.set(id, F); }
      const a = PEER_ANIM[pr.anim] || 'move';
      if (a !== F.st) { F.st = a; F.t = 0; F.n = (F.n || 0) + 1; } else F.t += dt;
      const emote = pr.anim >= 12 && pr.anim <= 17;
      const riding = a === 'ride' && F.f.b && this.want(HORSE);
      let y = pr.y; if (riding) y += this.ride(F.horse ||= this.steed(id), F.f, pr, dt, false); else if (F.horse) F.horse.root.visible = false;
      F.f.root.position.set(pr.x, y, pr.z); F.f.root.rotation.y = pr.a;
      if (F.f.weapon) F.f.weapon.visible = !emote && !riding;
      F.f.update(dt, { speed: pr.speed, air: a === 'air', st: a === 'fly' ? 'float' : emote || a === 'air' || a === 'ride' ? 'move' : a, stT: F.t, act: F.n, pose: emote ? a : a === 'fly' ? 'fly' : riding ? 'ride' : null });
      F.f.aura(0.25, [0.3, 0.7, 1.4]);
    }
    for (const [id, F] of this.peers) if (!seen.has(id)) { this.dropPeer(F); this.peers.delete(id); }
  }
  prop(key, name, scale = 1) {
    let o = this.props.get(key);
    if (!o) { if (!KIT[name]) { loadKit(packOf(name)).catch(() => {}); return null; } o = model(name, { shadow: false }); o.scale.setScalar(scale); this.g.add(o); this.props.set(key, o); }
    o.userData.seen = this.t; return o;
  }
  syncProps(g, dt) {
    const sim = g.sim, fx = this.S.fx, k = sim.k, p = sim.p;
    for (const it of g.items) {
      const o = this.prop('i' + g.cur.ch + '.' + g.cur.st + '.' + it.i, it.m, 1.8); if (!o) continue;
      o.position.set(it.x, it.y + 0.9 + Math.sin(this.t * 2.5 + it.i) * 0.1, it.z); o.rotation.y = this.t * 1.8 + it.i;
      if (this.rand() < dt * 10) fx.motes(it.x, it.y + 0.3, it.z, COL.gold, 1, 0.4, 1.2, 1, 0.1);
      fx.add.add(it.x, o.position.y, it.z, 0, 0, 0, 0.05, 1.3, 1.3, 1.2, 0.8, 0.2, 0.25, 0);
    }
    for (const pg of g.pages) {
      if (pg.got || dist(pg, p) > 90 * k) continue;
      const o = this.prop('pg' + pg.n, 'scroll', 2.2 * (sim.L.giant ? 6 : 1)); if (!o) continue;
      const s = sim.L.giant ? 6 : 1;
      o.position.set(pg.x, pg.y + (1.1 + Math.sin(this.t * 2 + pg.n) * 0.12) * s, pg.z); o.rotation.set(0.3, this.t + pg.n, 0.2);
      if (this.rand() < dt * 6) fx.motes(pg.x, pg.y + 0.4 * s, pg.z, COL.spirit, 1, 0.5 * s, 1.2 * s, 1.2, 0.1 * s);
    }
    for (const c of sim.pickups) {
      const o = this.prop('c' + c.id, c.kind === 'coin' ? 'coin' : 'potion', (c.kind === 'coin' ? 0.8 : 1.4) * k); if (!o) continue;
      o.position.set(c.x, c.y, c.z); o.rotation.y = this.t * 8 + c.id;
    }
    if (this.relic) {
      const r = this.relic; r.t += dt;
      const o = this.prop('relic' + r.id, r.m, 1.6 * k);
      if (o) {
        const up = r.major ? 2.7 : 2.3, a = smooth(r.t / 0.6);
        o.position.set(p.x, p.y + lerp(1, up, a) * k + Math.sin(this.t * 3) * 0.05, p.z); o.rotation.y = this.t * 2.2; o.scale.setScalar(1.6 * k * (0.3 + 0.7 * a) * clamp((r.life - r.t) * 3, 0.01, 1));
        fx.add.add(o.position.x, o.position.y, o.position.z, 0, 0, 0, 0.05, 1.8 * k, 1.8 * k, ...dim(r.c, 0.3), 0.5, 0);
        if (this.rand() < dt * 20) fx.motes(p.x, p.y, p.z, r.c, 1, 1 * k, 2.5 * k, 1.2, 0.12 * k);
      }
      if (r.t > r.life) this.relic = null;
    }
    for (const [key, o] of this.props) if (o.userData.seen !== this.t) { o.removeFromParent(); this.props.delete(key); }
  }

  // ------------------------------------------------------------ telegraphs and markers
  syncDecals(g) {
    const sim = g.sim, fx = this.S.fx, k = sim.k, p = sim.p;
    for (const h of sim.hazards) {
      if (h.dead) continue;
      let d = this.decals.get(h.id);
      if (!d) { d = fx.decal({ shape: h.shape, x: h.x, y: h.y, z: h.z, r: h.r, w: h.w || 1, inner: h.inner || 0, arc: h.arc, a: h.a, s: k > 1 ? k * 0.6 : 1, col: [1.6, 0.2, 0.06] }); this.decals.set(h.id, d); }
      d.userData.u.uFill.value = clamp(h.t / h.dur, 0, 1);
    }
    for (const [id, d] of this.decals) if (!sim.hazards.some(h => h.id === id && !h.dead)) { fx.undecal(d); this.decals.delete(id); }
    const goal = g.goal, at = !g.modal && goal?.at && !goal.fighting && !this.hideMarks ? goal.at : null;
    const onEnt = at && at.id;
    if (at && !onEnt && goal.kind !== 'get') {
      const r = (goal.kind === 'fight' ? 5 : goal.kind === 'go' ? T.arriveM * 0.7 : 1.3) * k;
      if (!this.goalDecal || this.goalR !== r) { if (this.goalDecal) fx.undecal(this.goalDecal); this.goalR = r; this.goalDecal = fx.decal({ x: 0, z: 0, r, kind: 3, col: [1.8, 1.1, 0.25], s: r / 2.5 }); }
      this.goalDecal.position.set(at.x, (at.y || 0) + 0.1 * k, at.z);
    } else if (this.goalDecal) { fx.undecal(this.goalDecal); this.goalDecal = null; }
    this.gem.visible = !!at && goal.kind !== 'get' && dist(at, p) > 2.5 * k;
    if (this.gem.visible) {
      const h = onEnt ? (this.figs.get(at.id)?.f.height || 1.8) + 1.0 * k : 2.6 * k;
      this.gem.position.set(at.x, (at.y || 0) + h + Math.sin(this.t * 3) * 0.1 * k, at.z); this.gem.rotation.y = this.t * 2;
      this.gem.scale.setScalar(clamp(dist(at, this.cam.position) / 12, 0.8, 6 * k));
    }
    const t = this.hideMarks ? null : p.target;
    if (t && !t.dead) {
      if (!this.selDecal || this.selR !== t.r) { if (this.selDecal) fx.undecal(this.selDecal); this.selR = t.r; this.selDecal = fx.decal({ x: 0, z: 0, r: t.r + 0.4 * k, kind: 4, col: [1.8, 0.5, 0.3], s: Math.max(1, t.r) }); }
      this.selDecal.position.set(t.x, t.y + 0.1, t.z);
    } else if (this.selDecal) { fx.undecal(this.selDecal); this.selDecal = null; }
  }
  /** Immediate-mode ribbons: projectiles and the guide beam. */
  draw(R) {
    const sim = this.sim; if (!sim) return;
    const cam = this.S.fx.cam;
    for (const s of sim.shots) {
      const c = col(s.col), len = (s.big ? 0.09 : 0.07) * (s.team ? 1.3 : 1);
      _a.set(s.x, s.y, s.z); _b.set(s.x - s.vx * len, s.y - s.vy * len, s.z - s.vz * len);
      const w = (s.big ? 0.7 : s.team ? 0.28 : 0.2) * (s.r > 1.5 ? sim.k * 0.7 : 1);
      R.beam(_b, _a, w * 1.8, c, 0, cam, 0.7); R.beam(_b, _a, w * 0.5, COL.white, 0, cam, 1);
    }
    const g = this.game, at = g.goal?.at;
    if (at && !g.modal && !g.goal.fighting && !this.hideMarks && !sim.L.indoor) {
      const d = dist(at, sim.p), k = sim.k;
      if (d > 18 * k) { _a.set(at.x, at.y || 0, at.z); _b.set(at.x, (at.y || 0) + 60 * k, at.z); R.beam(_a, _b, clamp(d * 0.012, 0.4, 3 * k), COL.gold, 0.35, cam, 0); }
    }
  }

  // ------------------------------------------------------------ events
  shake(a) { if (FEEL.shake) this.trauma = Math.min(1, this.trauma + a); }
  flash(r, g, b) { const k = this.opts.flash; this.flashV.set(Math.max(this.flashV.x, r * k), Math.max(this.flashV.y, g * k), Math.max(this.flashV.z, b * k)); }
  heightOf(e) { return this.figs.get(e.id)?.f.height || 1.8 * this.sim.k; }
  handle(g, e) {
    if (!this.sim || g.sim !== this.sim) return;
    const fx = this.S.fx, sim = this.sim, p = sim.p, k = sim.k, S = k > 1 ? k * 0.6 : 1;
    const near = (o, r = 30) => clamp(1 - dist(o, p) / (r * k), 0, 1);
    switch (e.k) {
      case 'tags': this.applyTags(g); break;
      case 'board': this.world.setBoard(g.board()); break;
      case 'swing': {
        const f = this.hero?.f, c = col(e.col);
        if (f?.weapon) fx.trail(o => f.weapon.localToWorld(o.set(0, f.wlen * 0.45, 0)), o => f.tip(o), dim(c, 0.45), e.fin ? 0.3 : 0.2, 0.12);
        else if (f) this.slash(p, c, e.fin, k);
        break;
      }
      case 'hit': {
        const F = this.figs.get(e.e.id); if (F && !(e.e.boss && this.t - (F.hitT || 0) < 0.25)) { F.fl = e.ally ? 0.4 : 1; F.hitT = this.t; F.f.hit(); }
        const h = Math.min(this.heightOf(e.e) * 0.6, 3 * k + 1), c = col(e.col), a = angleTo(e.e, p), x = e.x + Math.sin(a) * e.e.r * 0.6, z = e.z + Math.cos(a) * e.e.r * 0.6;
        if (e.ally) { fx.sparks(x, e.y + h, z, c, 4, 6 * S, null, 0.3, 0.05 * S); break; }
        fx.sparks(x, e.y + h, z, c, e.heavy || e.crit ? 18 : 9, (e.heavy ? 11 : 8) * S, { x: -Math.sin(a), z: -Math.cos(a) }, 0.35, 0.06 * S);
        if (!(Math.abs(this.t - (this.starT ?? -1)) < 0.05)) { this.starT = this.t; fx.glow(x, e.y + h, z, c, (e.heavy ? 0.6 : 0.4) * S, 0.1, 0.45 * this.opts.flash, 5); }
        this.shake(e.heavy || e.crit ? T.traumaHeavy : T.traumaLight);
        break;
      }
      case 'kill': {
        const t = e.e, h = this.heightOf(t), c = col(t.d.col || (t.d.look.model ? 'fire' : 'spirit'));
        if (t.d.giant || t.d.look.model === 'drone' || t.d.look.model?.startsWith('mech')) { fx.explode(t.x, t.y + h * 0.3, t.z, Math.max(2, h * 0.35)); if (h > 10) for (let i = 1; i < 5; i++) fx.after(i * 0.25, () => fx.explode(t.x + (this.rand() - 0.5) * h * 0.5, t.y + h * this.rand() * 0.7, t.z + (this.rand() - 0.5) * h * 0.5, h * 0.22, COL.fire, 0.7)); }
        else fx.after(t.boss ? 0.2 : 1.2, () => { fx.burst(t.x, t.y + h * 0.3, t.z, c, 18, 3 * S, 0.18 * S, 0.9, -2); });
        if (t.boss) { fx.wave(t.x, t.z, 16 * k, COL.gold, 1, t.y, S); fx.pillar(t.x, t.z, COL.gold, 40 * k, 2.2 * S, 1.5, t.y); fx.burst(t.x, t.y + h / 2, t.z, COL.gold, 60, 14 * S, 0.4 * S, 1.4); this.shake(0.8); this.flash(0.5, 0.4, 0.2); }
        else this.shake(0.15);
        break;
      }
      case 'hurt': if (this.hero) { this.hero.fl = 1; this.hero.f.hit(); } this.hurtV = Math.min(1, this.hurtV + 0.6); this.shake(T.traumaHurt); fx.sparks(p.x, p.y + 1.2 * k, p.z, COL.rage, 8, 6 * S, null, 0.3, 0.05 * S); break;
      case 'shoot': fx.glow(e.x, e.y, e.z, col(e.col), (e.big ? 2 : 0.9) * S, 0.12, 0.7); break;
      case 'impact': fx.sparks(e.x, e.y, e.z, col(e.col), 6, 6 * S, null, 0.25, 0.05 * S); fx.glow(e.x, e.y, e.z, col(e.col), 1 * S, 0.15, 0.6); break;
      case 'boom': {
        const c = col(e.col);
        if (e.soft) { fx.wave(e.x, e.z, e.r, c, 0.4, e.y, S); fx.burst(e.x, e.y + k, e.z, c, 16, 8 * S, 0.25 * S, 0.5); this.shake(0.25); break; }
        const many = this.t - (this.boomT || 0) < 0.4, gy = sim.L.ground(e.x, e.z, e.y + 2); this.boomT = this.t;
        fx.explode(e.x, e.y, e.z, e.r * (k > 1 ? 0.6 : 0.75), c, many ? 0.8 : 1); fx.wave(e.x, e.z, e.r * (k > 1 ? 0.7 : 1), dim(c, many ? 0.5 : 0.8), 0.45, Math.max(e.y, gy), S);
        if (gy > -1e3) fx.decal({ x: e.x, y: gy, z: e.z, r: e.r * 0.7, kind: 6, col: dim(c, many ? 0.3 : 0.45), life: 1.2, anim: true, s: S });
        this.shake(T.traumaBoom * (many ? 0.4 : 1) * (0.4 + 0.6 * near(e))); break;
      }
      case 'meteor':
        if (k > 1) { // missiles arc out of the shoulders
          const hh = this.hero?.f.height || 3 * k, sd = this.rand() < 0.5 ? -1 : 1; _a.set(p.x + Math.cos(p.a) * sd * hh * 0.15, p.y + hh * 0.9, p.z - Math.sin(p.a) * sd * hh * 0.15); _b.set(e.x, e.y, e.z);
          _c.lerpVectors(_a, _b, 0.5); _c.y += hh * 0.8; fx.dart(_a, _c, dim(col(e.col), 0.7), 0.35 * S, 0.2); const m = _c.clone(), to = _b.clone(); fx.after(0.17, () => fx.dart(m, to, dim(col(e.col), 0.7), 0.4 * S, 0.22));
        } else fx.dart(_a.set(e.x + 8, e.y + 30, e.z + 4), _b.set(e.x, e.y, e.z), dim(col(e.col), 0.7), 0.7, 0.4);
        break;
      case 'chain': fx.bolt(_a.set(e.a.x, e.a.y, e.a.z), _b.set(e.b.x, e.b.y, e.b.z), col(e.col), { w: 0.14 * S, life: 0.35 }); fx.glow(e.b.x, e.b.y, e.b.z, col(e.col), 2.5 * S, 0.25); fx.light(e.b.x, e.b.y + 1, e.b.z, col(e.col), 30, 0.3); this.shake(0.2); break;
      case 'beam': {
        const hh = this.hero?.f.height || 3 * k, o = hh * 0.22;
        const t = sim.pick(e.len, 0.3, e.a), len = t ? Math.max(hh * 0.3, dist(t, p) - t.r * 0.5 - o) : e.len, x = e.x + Math.sin(e.a) * o, y = p.y + hh * 0.72, z = e.z + Math.cos(e.a) * o;
        this.beam({ x, y, z, a: e.a, len, w: hh * 0.2, col: e.col }, S); this.shake(0.5);
        if (t) for (let i = 0; i < 5; i++) fx.after(i * 0.16, () => { const bx = x + Math.sin(e.a) * len, bz = z + Math.cos(e.a) * len; fx.explode(bx, y - hh * 0.15, bz, hh * 0.3, col(e.col), 0.7); fx.sparks(bx, y, bz, col(e.col), 14, 14 * S, null, 0.5, 0.08 * S); });
        break;
      }
      case 'cast': {
        const c = col(e.ab.col);
        if (e.ab.kind === 'nova') { const w = e.ab.col === 'white' ? col(sim.st.col === 'white' ? 'frost' : sim.st.col) : c; fx.wave(e.x, e.z, e.r, dim(w, 0.45), 0.4, e.y, S); for (let i = 0; i < 2; i++) fx.whirl(e.x, e.y + (0.95 + i * 0.3) * k * (k > 1 ? 1.6 : 1), e.z, e.r * (0.85 - i * 0.2) * (k > 1 ? 0.7 : 1), dim(w, 0.4), 0.34, 1.1, e.a + i * Math.PI); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; fx.add.add(e.x + Math.sin(a) * k, e.y + k, e.z + Math.cos(a) * k, Math.sin(a) * e.r * 3.5, 0, Math.cos(a) * e.r * 3.5, 0.3, 0.07 * S, 0.03 * S, ...w, 1, 2, 2, 0, 0.04); } fx.ringDust(e.x, e.z, e.r * 0.6, 12, { y: e.y }); this.shake(0.3); }
        else if (e.ab.kind === 'rain') fx.decal({ x: e.tx, y: e.ty, z: e.tz, r: e.r, kind: 3, col: dim(c, 0.22), life: 2, s: Math.max(1, e.r / 5) });
        else if (e.ab.kind === 'dash') { fx.ringDust(e.x, e.z, 2 * S, 10, { y: e.y }); fx.burst(e.x, e.y + k, e.z, c, 14, 5 * S, 0.25 * S, 0.5); }
        else fx.glow(e.x, e.y + 1.3 * k, e.z, c, 2 * S, 0.3, 0.6);
        break;
      }
      case 'blast': {
        const h = e.h, c = col(h.col), src = h.src, sh = src ? this.heightOf(src) : 2 * k, sr = src?.r || 0, sx = Math.sin(h.a || 0), sz = Math.cos(h.a || 0);
        const u = Math.max(S, (h.shape === 'line' ? h.w * 2 : h.r) / 10), mark = { shape: h.shape, x: h.x, y: h.y, z: h.z, r: h.r, inner: h.inner || 0, w: h.w || 1, arc: h.arc, a: h.a, kind: 6, col: dim(c, 0.4), life: 0.7, anim: true, s: u };
        fx.decal(mark);
        if (h.shape === 'line') {
          if (src?.move === 'charge') for (let i = 0; i < 8; i++) fx.after(i * 0.05, () => fx.smoke(src.x, src.y, src.z, 3, { size: Math.max(1, h.w * 0.35), sp: h.w, life: 1.1, r: h.w * 0.3 }));
          else { const y0 = this.muzzle(src, _c), o = sr * 0.5; this.beam({ x: y0 ? _c.x : h.x + sx * o, y: y0 ? _c.y : h.y + sh * 0.65, z: y0 ? _c.z : h.z + sz * o, a: h.a, len: clamp(dist(h, p) + 6 * k, 14 * k, 40 * k), w: h.w * 0.28, col: h.col, y1: h.y + 0.6 * k }, S, 0.6); }
        } else if (h.shape === 'cone') {
          const has = this.muzzle(src, _c), ox = has ? _c.x : h.x + sx * sr, oy = has ? _c.y : h.y + sh * 0.7, oz = has ? _c.z : h.z + sz * sr, reach = Math.min(h.r - sr, 20 * k), w = reach / 12;
          for (let n = 0; n < 8; n++) fx.after(n * 0.06, () => {
            const o = this.muzzle(src, _c) ? _c : _c.set(ox, oy, oz);
            for (let i = 0; i < 4 * fx.k + 2; i++) {
              const a = h.a + (this.rand() - 0.5) * h.arc * 0.8, far = reach * (0.5 + this.rand() * 0.6), tx = h.x + Math.sin(a) * (sr + far) - o.x, tz = h.z + Math.cos(a) * (sr + far) - o.z;
              fx.add.add(o.x, o.y, o.z, tx * 2.6, (h.y + w * 0.6 - o.y) * 2.6, tz * 2.6, 0.5 + this.rand() * 0.25, w * 0.3, w * 1.3, c[0] * 0.4, c[1] * 0.4, c[2] * 0.4, 0.75, 8, 1.8);
            }
          });
          fx.glow(ox, oy, oz, c, w, 0.5, 0.5 * this.opts.flash); fx.light(ox + sx * reach * 0.4, h.y + 2, oz + sz * reach * 0.4, c, 40, 0.7);
        } else {
          fx.wave(h.x, h.z, h.r, dim(c, 0.8), 0.4, h.y, u);
          if (h.shape === 'circle') {
            const w = Math.min(h.r, 5 * S);
            fx.burst(h.x, h.y + 0.5 * S, h.z, c, 12, w * 2, 0.25 * S, 0.6, 6 * S); fx.debris(h.x, h.z, 6, 6, undefined, h.y);
            if (src?.move === 'slam' || src?.d.ai === 'brute' || src?.move === 'quake') { fx.ringDust(h.x, h.z, w, 14, { y: h.y }); fx.explode(h.x, h.y, h.z, w * 0.5, c, 0.5); }
            else { fx.pillar(h.x, h.z, c, 6 * S, w * 0.35, 0.35, h.y); fx.explode(h.x, h.y, h.z, w * 0.55, c, 0.6); }
          }
        }
        this.shake(0.3 * near(h)); break;
      }
      case 'dodge': fx.smoke(p.x, p.y, p.z, 5, { size: 0.8 * S, sp: 2 * S, life: 0.5 }); break;
      case 'perfect': fx.wave(p.x, p.z, 4 * k, COL.cyan, 0.5, p.y, S); this.flash(0.05, 0.15, 0.25); break;
      case 'land': if (e.v > 8) fx.smoke(p.x, p.y, p.z, 5, { size: 0.7 * S, sp: 2.5 * S, life: 0.5 }); if (p.form) this.shake(0.2); break;
      case 'heal': fx.motes(p.x, p.y, p.z, COL.heal, 30, 0.8 * k, 2.5 * k, 1, 0.15 * S); fx.wave(p.x, p.z, 2.5 * k, COL.heal, 0.6, p.y, S); break;
      case 'level': fx.pillar(p.x, p.z, COL.gold, 10 * k, 0.9 * k, 1.2, p.y); fx.wave(p.x, p.z, 5 * k, COL.gold, 0.8, p.y, S); fx.motes(p.x, p.y, p.z, COL.gold, 40, 1.2 * k, 3 * k, 1.5, 0.15 * S); break;
      case 'got': fx.burst(e.it.x, e.it.y + 1, e.it.z, COL.gold, 16, 4, 0.15, 0.6); break;
      case 'lore': fx.burst(e.pg.x, e.pg.y + 1.1 * k, e.pg.z, COL.spirit, 24, 4 * S, 0.18 * S, 0.8); break;
      case 'relic': { const r = RELICS[e.id]; if (r) this.relic = { id: e.id, m: r[1], c: col(RELIC_COL[e.id] || 'gold'), t: 0, life: e.major ? 3.5 : 2, major: e.major }; if (e.major) { fx.pillar(p.x, p.z, this.relic.c, 30, 1.5, 2.5, p.y); fx.wave(p.x, p.z, 8, this.relic.c, 1.2, p.y); this.flash(0.3, 0.25, 0.15); } break; }
      case 'respawn': fx.pillar(p.x, p.z, COL.cyan, 10 * k, 1 * k, 0.8, p.y); this.snapCam(g); break;
      case 'spawn': if (e.e.tag && !e.e.passive) fx.burst(e.e.x, e.e.y + k, e.e.z, col(e.e.d.col || 'shadow'), 12, 4 * S, 0.25 * S, 0.6); break;
      case 'rage': fx.wave(e.e.x, e.e.z, 12 * k, COL.rage, 0.8, e.e.y, S); this.shake(0.5); break;
      case 'mount': fx.burst(p.x, p.y + 1, p.z, COL.spirit, 20, 4, 0.25, 0.6); break;
      case 'form': fx.scale = S; if (e.f) { fx.burst(p.x, p.y + 2 * k, p.z, COL.crystal, 40, 10 * S, 0.4 * S, 1); } this.camD = this.baseDist(); break;
      case 'trap': fx.sparks(p.x, p.y + 0.3, p.z, COL.rage, 14, 6); break;
      case 'line': this.frameTalk(g, e); break;
      case 'modal': if (!e.m || e.m.k !== 'talk') { if (e.m?.k === 'choose' || e.m?.k === 'quiz') this.frameTalk(g, { l: { who: e.m.who }, e: g.speaker(e.m.who) }); else if (!e.m) this.shot = null; } break;
      case 'fx': this.story(g, e.fx); break;
      case 'peerfx': this.peerFx(e); break;
    }
  }
  slash(p, c, big, k) {
    const fx = this.S.fx, r = T.strikeReachM * k * 0.8, n = 8, y = p.y + 1.1 * k, dir = (p.act || 0) % 2 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const a0 = p.a + dir * (i / n - 0.5) * 2.2, a1 = a0 + dir * 2.2 / n, y0 = y + (big ? (0.5 - i / n) * k : 0), y1 = y + (big ? (0.5 - (i + 1) / n) * k : 0);
      fx.streak(_a.set(p.x + Math.sin(a0) * r, y0, p.z + Math.cos(a0) * r), _b.set(p.x + Math.sin(a1) * r, y1, p.z + Math.cos(a1) * r), dim(c, 0.6), 0.18 * k * Math.sin((i + 0.5) / n * 3.14), 0.18);
    }
  }
  /** Where a creature's breath or cannon leaves its body. */
  muzzle(e, out) { const f = e && this.figs.get(e.id)?.f; return f?.mouth ? !!f.mouth(out) : false; }
  beam(e, S, life = 0.9) {
    const fx = this.S.fx, c = col(e.col);
    _a.set(e.x, e.y, e.z); _b.set(e.x + Math.sin(e.a) * e.len, e.y1 ?? e.y, e.z + Math.cos(e.a) * e.len);
    fx.ray(_a, _b, dim(c, 0.7), e.w, life);
    fx.glow(e.x, e.y, e.z, c, e.w * 2.2, life * 0.8, 0.5 * this.opts.flash);
    for (let i = 1; i < 8; i++) { _c.lerpVectors(_a, _b, i / 8); fx.sparks(_c.x, _c.y, _c.z, c, 4, 8 * S, null, 0.5, 0.08 * S); }
    if (e.y1 !== undefined) for (let i = 2; i <= 6; i++) { const m = _a.clone().lerp(_b, i / 6), gy = e.y1 - 0.6 * this.sim.k; fx.after(i * 0.04, () => fx.explode(m.x, gy, m.z, e.w * 1.1, c, 0.5)); }
  }
  peerFx(e) {
    const fx = this.S.fx, k = this.sim.k, S = k > 1 ? k * 0.6 : 1, c = col(e.col || 'cyan');
    if (e.kind === 'heal') { fx.motes(e.x, e.y, e.z, COL.heal, 24, k, 2.5 * k, 1, 0.15 * S); fx.wave(e.x, e.z, 6 * k, COL.heal, 0.7, e.y, S); }
    else if (e.kind === 'cheer') fx.burst(e.x, e.y + 2 * k, e.z, COL.gold, 30, 6 * S, 0.2 * S, 1, 3);
    else { fx.wave(e.x, e.z, 4 * k, c, 0.5, e.y, S); fx.burst(e.x, e.y + k, e.z, c, 16, 7 * S, 0.25 * S, 0.5); fx.dart(_a.set(e.x, e.y + 1.3 * k, e.z), _b.set(e.x + Math.sin(e.a) * 14 * k, e.y + k, e.z + Math.cos(e.a) * 14 * k), c, 0.3 * S, 0.35); }
  }
  story(g, name) {
    const fx = this.S.fx, p = this.sim.p, k = this.sim.k, S = k > 1 ? k * 0.6 : 1;
    const ring = (c, r = 6) => { fx.wave(p.x, p.z, r * k, c, 1, p.y, S); fx.motes(p.x, p.y, p.z, c, 50, 2 * k, 3 * k, 1.8, 0.14 * S); };
    switch (name) {
      case 'gold': ring(COL.gold); fx.burst(p.x, p.y + 2, p.z, COL.gold, 50, 6, 0.15, 1.6, 1); break;
      case 'login': case 'tele': ring(COL.cyan, 4); fx.pillar(p.x, p.z, COL.cyan, 12, 1.2, 1.2, p.y); this.flash(0.1, 0.3, 0.45); break;
      case 'levelup': ring(COL.gold, 8); fx.pillar(p.x, p.z, COL.gold, 20 * k, 1.5 * k, 2, p.y); break;
      case 'board': ring(COL.holy, 4); break;
      case 'gate': ring(COL.copper, 5); this.flash(0.3, 0.2, 0.1); this.shake(0.3); break;
      case 'alarm': this.flash(0.5, 0.05, 0.03); break;
      case 'boom': this.flash(0.8, 0.4, 0.15); this.shake(1); fx.explode(p.x + Math.sin(p.a) * 14, p.y, p.z + Math.cos(p.a) * 14, 6); break;
      case 'shatter': this.flash(0.3, 0.5, 0.8); this.shake(0.7); for (let i = 0; i < 12; i++) fx.burst(p.x + (this.rand() - 0.5) * 300, 20 + this.rand() * 80, p.z - 100 - this.rand() * 100, COL.cyan, 20, 40, 4, 2, 10); break;
      case 'transform': this.flash(0.7, 0.7, 0.8); fx.pillar(p.x, p.z, COL.crystal, 40 * k, 2.5 * S, 2, p.y); ring(COL.crystal, 8); this.shake(0.5); break;
      case 'power': this.flash(0.15, 0.3, 0.6); fx.wave(p.x, p.z, 3, COL.storm, 1, p.y); fx.motes(p.x, p.y, p.z, COL.storm, 40, 0.6, 2, 1.5, 0.08); this.shake(0.25); break;
      case 'cataclyst': this.flash(1.5, 1.5, 1.6); this.shake(1); for (let i = 0; i < 8; i++) fx.bolt(_a.set(p.x + (this.rand() - 0.5) * 20, p.y + 15, p.z + (this.rand() - 0.5) * 20), _b.set(p.x, p.y + 1, p.z), COL.white, { life: 1.2, w: 0.2 }); break;
      case 'ending': ring(COL.holy, 5); break;
    }
  }

  // ------------------------------------------------------------ camera
  baseDist() { const L = this.L, k = this.sim?.k || 1; return (L.indoor ? T.camIndoorM : T.camDistM) * (k > 1 ? k * 1.15 : 1) * this.zoom * (this.w < this.h ? 1.25 : 1); }
  snapCam(g) { const p = g.sim.p; this.yaw = p.a; this.pitch = g.sim.L.indoor ? 0.2 : 0.18; this.focus.set(p.x, p.y, p.z); this.camD = this.baseDist(); this.snap = true; this.talkMix = 0; this.shot = null; }
  orbit(dx, dy) { if (!dx && !dy) return; this.yaw = wrap(this.yaw - dx); this.pitch = clamp(this.pitch + dy, -0.35, 1.25); this.idleLook = 0; }
  zoomBy(d) { this.zoom = clamp(this.zoom * (1 + d), T.camMinM / T.camDistM, T.camMaxM / T.camDistM); }

  eyeY(s, p) { const F = s === p ? this.hero?.f : this.figs.get(s.id)?.f; return F?.b && F.init ? F.at('head', _c).y + (F.b.eye[1] - F.b.J[16]) * F.size * (s.scale || 1) : null; }
  /** How solid a bystander may be in the current dialogue shot. */
  inShot(e, h) {
    const { pos, at, subj, o } = this.shot; if (subj?.mate && (e === o || e === this.sim.p)) return 1;
    const ax = at.x - pos.x, az = at.z - pos.z, l2 = ax * ax + az * az || 1, l = Math.sqrt(l2), t = ((e.x - pos.x) * ax + (e.z - pos.z) * az) / l2, u = h / 1.8;
    if (t > 0.95 || t * l < -0.5 * u) return 1;
    const off = Math.hypot(pos.x + ax * t - e.x, pos.z + az * t - e.z) / u;
    if (this.sim.k > 1) return off < 0.8 + Math.max(0, t) * l / u * 0.65 ? 0 : 1; // a giant's shoulders fill the frame
    return off < 0.4 || (t * l < 0.9 * u && off < 0.8) ? 0 : 1;
  }
  /** A slow drift around the hero, from whichever side has room. */
  wide() {
    const { p, L, k } = this.sim, r = this.baseDist() * 0.9, y = p.y + T.camHeightM * k; let a0 = this.yaw, room = r;
    if (k === 1) {
      let best = -1;
      for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.5, -2.5, Math.PI]) {
        const a = this.yaw + off, c = L.cast(p.x, y, p.z, p.x - Math.sin(a) * r, y + r * 0.15, p.z - Math.cos(a) * r);
        if (c > best + 0.05) { best = c; a0 = a; }
        if (c > 0.8) break;
      }
      room = r * best;
    }
    this.shot = { o: null, a0, t: 0, r: room, cut: !!this.cut };
  }
  /** Choose a shot for a line of dialogue: over the shoulder to open, closer as the feeling rises. */
  frameTalk(g, e) {
    const sim = g.sim, p = sim.p, k = sim.k > 1 ? sim.k * T.giantTalkMul : sim.k, L = sim.L;
    let o = p.mate || (e.e && !e.l.call ? e.e : null);
    const mine = !p.mate && (e.l.who === 'me' || e.l.who === 'wade');
    if (!o) o = Object.values(g.run?.cast || {}).filter(c => dist(c, p) < 9 * k).sort((a, b) => dist(a, p) - dist(b, p))[0] || null;
    if (o && !p.mate && (dist(o, p) > 12 * k || e.l.who === 'sys' || (e.l.who === 'narr' && g.run?.s.k !== 'talk'))) o = null;
    if (!o) { if (!this.shot || this.shot.o) this.wide(); return; }
    const subj = mine ? p : o, other = mine ? o : p;
    const fig = s => (s === p ? this.hero?.f : this.figs.get(s.id)?.f);
    const F = fig(subj), face = e.l.text ? find(e.l)?.face || '' : '';
    const n = this.shot?.o ? this.shot.n + 1 : 0;
    // people with faces earn close-ups; giants and creatures stay wide
    const close = !!F?.b && !F.look.hideBody && !F.look.hide && !subj.mate && k === 1 && !subj.scale && n > 0 && !!e.l.text && (CLOSE.has(face) || n % 3 === 2);
    if (this.shot?.subj === subj && this.shot.o === o && (this.shot.close || !close) && this.shot.pose === subj.pose) return;
    const hS = F?.height || 1.8 * k, hO = fig(other)?.height || 1.8 * k;
    const low = s => (s.pose === 'seiza' || s.pose === 'kneel' ? 0.6 : s.st === 'sit' ? 0.75 : 1);
    const d = Math.max(0.8, dist(subj, other)), a = angleTo(subj, other), side = this.shot?.o === o ? -this.shot.side : this.shot?.o ? this.shot.side : 1;
    const tall = this.w < this.h, sc = hS / 1.8;
    const crowd = subj.mate ? [] : Object.values(g.run?.cast || {}).concat(p).filter(c => c !== subj);
    const clear = (at, pos) => { // nobody stands in the line of sight
      const ax = at.x - pos.x, az = at.z - pos.z, l2 = ax * ax + az * az;
      for (const c of crowd) { const t = ((c.x - pos.x) * ax + (c.z - pos.z) * az) / l2; if (t > -0.15 && t < 1 && Math.hypot(pos.x + ax * t - c.x, pos.z + az * t - c.z) < 0.5 * k) return false; }
      return true;
    };
    const eye = this.eyeY(subj, p) ?? subj.y + hS * 0.9 * low(subj);
    const tries = [];
    if (close) for (const [off, r] of [[0.5, 1.15], [0.8, 1.2], [0.3, 1.4], [-0.6, 1.2]]) tries.push([off, r * sc * (tall ? 1.25 : 1), eye + 0.02, 1]);
    const far = Math.min(d, 2.6 * k), hug = !!subj.mate;
    if (hug) for (const off of subj.pose === 'hands' ? [0.15, -0.15, 0.5, -0.5].map(v => v + wrap(subj.face - a) * side) : [1.45, -1.45, 1.1, -1.1]) tries.push([off, (subj.pose === 'hands' ? 2.7 : 3.1) * sc * (tall ? 1.5 : 1), eye - 0.1, 0]);
    if (k > 1) for (const off of [0.45, -0.45, 0.8, -0.8]) tries.push([off, 3.6 * sc * (tall ? 1.3 : 1), subj.y + hS * 0.8, 0]);
    else for (const [off, back] of [[0.75, 0.7], [1.05, 0.5], [0.55, 0.6], [1.4, 0.8], [0.7, 0.2]]) tries.push([off, Math.max(1.6 * sc, far + back * k) * (tall ? 1.2 : 1), subj.y + Math.max(hS, hO * 0.95) * 0.95 * low(subj) + 0.1, 0]);
    let best = null;
    for (const [off, r, y, c1] of tries) {
      const ang = a + off * side, mid = hug ? 0.5 : 0, at = V(lerp(subj.x, other.x, mid), c1 ? eye - 0.07 * sc : eye - (hug ? 0.32 : k > 1 ? 0.5 : 0.12) * sc, lerp(subj.z, other.z, mid)), pos = V(at.x + Math.sin(ang) * r, y, at.z + Math.cos(ang) * r);
      const c = L.cast(at.x, at.y, at.z, pos.x, pos.y, pos.z), free = clear(at, pos), score = c + (free ? 1 : 0);
      if (!best || score > best.score) best = { c, at, pos, score, close: !!c1 };
      if (c > 0.95 && free) break;
    }
    if (best.c < 1) best.pos.lerpVectors(best.at, best.pos, Math.max(0.3, best.c * 0.92));
    if (best.c < 0.5) { this.wide(); return; }
    const rm = L.indoor && L.roomAt(best.pos.x, best.pos.z); if (rm) best.pos.y = Math.min(best.pos.y, rm.y + rm.h - 0.3);
    this.shot = { o, subj, side, at: best.at, pos: best.pos, t: 0, cut: true, close: best.close, n, eye, seen: 0, pose: subj.pose };
  }

  camera(g, dt) {
    const sim = g.sim, p = sim.p, L = sim.L, k = sim.k, cam = this.cam;
    if (this.cine) { if (cam.view?.enabled) { cam.clearViewOffset(); this.shift = [0, 0]; } this.cine(cam, dt, this); this.S.focus.set(p.x, p.y, p.z); if (this.cineFocus) this.S.focus.copy(this.cineFocus); this.applyShake(dt); cam.updateMatrixWorld(); return; }
    this.idleLook += dt;
    let boss = null;
    if (FEEL.frameBoss) for (const e of sim.ents) if (e.boss && !e.dead && !e.passive && e.st !== 'idle' && e.st !== 'return' && dist(e, p) < 50 * k) { boss = e; break; }
    // keep a boss in view unless the player has just steered the camera; otherwise drift behind the hero while running
    if (boss && this.idleLook > T.camAutoDelayS && !g.modal) {
      const to = angleTo(p, boss) + (this.w < this.h ? 0.4 : 1) * this.frame.side, off = Math.abs(wrap(to - this.yaw));
      if (dist(boss, p) > boss.r * 0.5 && (this.autoCam || (this.touchCam ? off > 0.35 : off > 0.9 && p.st !== 'move'))) this.yaw = turnTo(this.yaw, to, T.camBossFollowPerS * (this.autoCam ? 2 : this.touchCam ? 1.2 : 0.7), dt);
    } else if (this.idleLook > T.camAutoDelayS && p.speed > 2 * k && p.st === 'move' && (this.autoCam || this.touchCam)) this.yaw = turnTo(this.yaw, p.a, T.camAutoFollowPerS * (this.autoCam ? 1.5 : 0.6), dt);
    const F = this.focus;
    if (this.snap || Math.hypot(F.x - p.x, F.z - p.z) > 20 * k) F.set(p.x, p.y, p.z);
    F.x = damp(F.x, p.x, T.camFollowPerS, dt); F.z = damp(F.z, p.z, T.camFollowPerS, dt); F.y = damp(F.y, p.y, p.ground ? T.camHeightPerS * 1.5 : T.camHeightPerS * 0.7, dt);
    // pull back and look up to frame big threats
    const base = this.baseDist(), H0 = this.hero && k > 1 ? Math.max(T.camHeightM * k, this.hero.f.height * 0.75) : T.camHeightM, fr = this.frame;
    let mul = 1, lift = 0, tilt = 0, ox = 0, oz = 0, side = 0;
    if (boss) {
      const bh = this.heightOf(boss), gap = dist(boss, p), tall = Math.max(0, bh - H0);
      mul = clamp(Math.max(1.3, (Math.max(bh, boss.r * 2.2) * T.camFrameBossMul + Math.min(gap, 12 * k) * 0.3) / (base / this.zoom)), 1, T.camFrameMaxMul);
      lift = Math.min(tall * 0.3, 3 * k); tilt = clamp(tall / (base * mul + gap), 0, 1) * 0.2;
      side = k > 1 ? 0.5 : clamp(0.3 + boss.r * 0.04, 0.3, 0.45);
      const w = L.indoor ? 0 : Math.min(0.25, 4 * k / Math.max(gap, 1e-3)); ox = (boss.x - p.x) * w; oz = (boss.z - p.z) * w;
    }
    const ease = (a, b) => (this.snap ? b : damp(a, b, T.camFramePerS, dt));
    fr.d = ease(fr.d, mul); fr.lift = ease(fr.lift, lift); fr.tilt = ease(fr.tilt, tilt); fr.x = ease(fr.x, ox); fr.z = ease(fr.z, oz); fr.side = ease(fr.side, side);
    let want = base * fr.d;
    if (p.mount) want *= 1.2;
    const at = _a.set(F.x + fr.x, F.y + H0 + fr.lift, F.z + fr.z);
    const sh = (L.indoor ? 0.25 : T.camShoulderM) * k * (this.w < this.h ? 0.3 : 1);
    at.x -= Math.cos(this.yaw) * sh; at.z += Math.sin(this.yaw) * sh;
    const pitch = this.pitch - fr.tilt * clamp(1 - Math.abs(this.pitch - 0.2) * 2, 0, 1);
    const cp = Math.cos(pitch), dx = -Math.sin(this.yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(this.yaw) * cp;
    let free = want;
    if (k === 1) { const c = L.cast(at.x, at.y, at.z, at.x + dx * want, at.y + dy * want, at.z + dz * want); if (c < 1) free = Math.max(0.5, want * c - 0.25); }
    this.camD = this.snap || free < this.camD ? (this.snap ? free : damp(this.camD, free, 30, dt)) : damp(this.camD, free, 3, dt);
    const pos = _b.set(at.x + dx * this.camD, at.y + dy * this.camD, at.z + dz * this.camD);
    if (L.indoor && !L.zeroG) { const rm = L.roomAt(pos.x, pos.z) || L.roomAt(p.x, p.z); if (rm) pos.y = Math.min(pos.y, rm.y + rm.h - 0.25); }
    if (!L.void) pos.y = Math.max(pos.y, (L.indoor ? 0 : L.height(pos.x, pos.z)) + 0.35 * k);

    let fov = T.camFovDeg + (p.speed > 9.5 * k || p.st === 'dash' ? T.camSprintFovDeg * this.opts.motion : 0);
    if (this.w < this.h) fov += clamp((1 - this.w / this.h) * 28, 0, 16);
    const shot = this.shot && g.modal ? this.shot : null;
    let dof = 0; const fresh = !!shot?.cut || this.snap || (!g.modal && this.wasCut); this.wasCut = !!this.cut;
    if (shot) {
      shot.t += dt;
      if (shot.o) {
        if (shot.seen < 2 && shot.t > 0.05 && !shot.subj.mate) { // settle on the face once the pose has taken hold
          const y = this.eyeY(shot.subj, p);
          if (y !== null) { const dy = y - shot.eye; if (Math.abs(dy) > 0.08 * k) { shot.at.y += dy; shot.pos.y += shot.close ? dy : dy * 0.7; shot.eye = y; } if (shot.t > 0.4) shot.seen = 2; }
        }
        const drift = Math.sin(shot.t * 0.2) * (shot.close ? 0.04 : 0.08) * k * this.opts.motion;
        this.camPos.copy(shot.pos); this.camPos.x += drift; this.camPos.lerp(shot.at, Math.min(0.12, shot.t * 0.015) * this.opts.motion);
        this.camAt.copy(shot.at); this.camAt.y -= (shot.close ? 0 : 0.08) * k;
        fov = (this.w < this.h ? (shot.close ? 48 : 55) : shot.close ? 34 : 38) * (1 + this.cover[1] * 0.35); dof = shot.close ? 1 : 0.8; this.talkMix = 1; this.cut = true;
        if (shot.cut) { shot.cut = false; this.fov = fov; }
      } else {
        const a = shot.a0 + Math.sin(shot.t * 0.1) * 0.4 * this.opts.motion, r = this.baseDist() * 0.9;
        shot.cut = false;
        _c.set(at.x - Math.sin(a) * r, at.y + r * 0.15, at.z - Math.cos(a) * r);
        if (k === 1) { const c = L.cast(at.x, at.y, at.z, _c.x, _c.y, _c.z); if (c < 1) _c.lerpVectors(at, _c, Math.max(0.2, c * 0.9)); }
        if (this.cut || this.snap) { this.camPos.copy(_c); this.camAt.copy(at); this.cut = false; }
        this.camPos.lerp(_c, 1 - Math.exp(-3 * dt)); this.camAt.lerp(at, 1 - Math.exp(-5 * dt));
      }
    } else {
      if (this.cut) { this.cut = false; this.fov = fov; }
      this.camPos.copy(pos); this.camAt.copy(at);
    }
    this.snap = false;
    this.fov = damp(this.fov, fov, T.camFovPerS, dt); this.dof = damp(this.dof, dof, 6, dt);
    this.bars = damp(this.bars, g.modal?.k === 'talk' ? 0.04 : 0, 5, dt);
    cam.position.copy(this.camPos); cam.lookAt(this.camAt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    // slide the picture away from whatever card covers an edge
    // (and, on an upright phone, lifts the hero clear of the thumbs)
    const S = this.shift, cx = g.modal ? this.cover[0] * 0.5 : 0, cy = g.modal ? this.cover[1] * (shot?.o ? (shot.close ? 0.3 : 0.42) : 0.5) : this.touchCam && this.w < this.h ? 0.06 : 0;
    const nx = fresh ? cx : damp(S[0], cx, 6, dt), ny = fresh ? cy : damp(S[1], cy, 6, dt);
    if (Math.abs(nx - S[0]) + Math.abs(ny - S[1]) > 1e-4 || (cam.view?.enabled && cam.view.fullWidth !== this.w)) {
      S[0] = nx; S[1] = ny;
      if (nx < 1e-3 && ny < 1e-3) { S[0] = S[1] = 0; if (cam.view?.enabled) cam.clearViewOffset(); }
      else cam.setViewOffset(this.w, this.h, nx * this.w, ny * this.h, this.w, this.h);
    }
    if (this.hero) this.hero.f.root.visible = !this.hideHero && (shot?.o ? shot.subj === p || this.inShot(p, this.hero.f.height) > 0 : (shot ? shot.r : this.camD) > 0.9 * k || k > 1);
    this.S.focus.set(p.x, p.y, p.z);
    this.applyShake(dt);
    cam.updateMatrixWorld();
  }
  applyShake(dt) {
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerS * dt);
    const s = this.trauma * this.trauma * this.opts.shake; if (s < 0.001) return;
    const t = this.t * 40, k = this.sim?.k || 1, cam = this.cam;
    cam.position.x += Math.sin(t * 1.1) * T.shakeMaxM * s * k * 0.5; cam.position.y += Math.sin(t * 1.3 + 2) * T.shakeMaxM * s * k * 0.5;
    cam.rotateZ(Math.sin(t * 0.9 + 4) * T.shakeMaxRad * s); cam.rotateX(Math.sin(t * 1.7) * T.shakeMaxRad * 0.5 * s);
  }

  /** World to screen. */
  project(x, y, z, out = {}) {
    _d.set(x, y, z).project(this.cam);
    out.x = (_d.x * 0.5 + 0.5) * this.w; out.y = (-_d.y * 0.5 + 0.5) * this.h; out.on = _d.z < 1 && _d.z > -1; out.behind = _d.z > 1;
    return out;
  }

  render(g, dt, draw = true) {
    if (!this.world || g.sim !== this.sim) return;
    this.t += dt || 1e-6;
    const sim = g.sim, sdt = sim.stop > 0 ? dt * 0.1 : sim.slow > 0 ? dt * T.perfectSlowMul : dt;
    this.stage(g); this.syncHero(g, sdt); this.syncEnts(g, sdt); this.syncPeers(g, dt); this.syncProps(g, dt); this.syncDecals(g);
    if (this.hero && this.cine) this.hero.f.root.visible = !this.hideHero;
    this.camera(g, dt);
    this.world.update(dt, this.S.focus);
    const fx = this.S.fx; fx.flashK = this.opts.flash;
    this.S.update(sdt);
    this.fade = Math.max(0, this.fade - dt * 2.2); this.hurtV = Math.max(0, this.hurtV - dt * 2); this.flashV.multiplyScalar(Math.exp(-dt * 4));
    const P = this.S.post?.params;
    if (P) {
      const low = sim.p.hp < sim.st.hp * 0.3 ? 0.35 + 0.1 * Math.sin(this.t * 5) : 0;
      P.fade = this.fade; P.flash.copy(this.flashV); P.hurt = Math.max(this.hurtV * 0.7, low) * (0.3 + 0.7 * this.opts.flash);
      P.desat = damp(P.desat, sim.p.dead > 0 ? 0.8 : sim.slow > 0 ? 0.3 : 0, 8, dt); P.bars = this.cine ? this.cineBars || 0 : this.bars;
      P.dof = this.cine ? this.cineDof || 0 : this.dof; P.focus = this.cam.position.distanceTo(this.cine ? this.cineAt || this.focus : this.camAt);
    }
    if (draw) this.S.render();
  }
}

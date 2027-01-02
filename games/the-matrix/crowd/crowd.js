// One crowd: the people in it, who drives them and what they are doing.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE, ease } from './tuning.js';
import { PEOPLE, HEADS } from './manifest.js';
import { KINDS, LEGACY, kindOf, roster, rng, outfit, weighted, lin, dealer, faces, fits, likeness } from './kinds.js';
import { Animator, resolve, GAITS, wrap } from './anim.js';
import { Sim, inZone, outOfZone } from './sim.js';
import { dye } from './render.js';
import { LOOK } from './shaders.js';
import { buildOf } from './rig.js';
import { PROPS, outfitProp } from './props.js';
import { resting } from './face.js';

const TAU = Math.PI * 2;
const OVER_OF = { phone: 'phone', cup: 'cup', umbrella: 'umbrella', text: 'text' };
const pos3 = t => (t ? (t.pos || t.position || t) : null);
const X = p => p.x ?? p[0], Y = p => p.y ?? p[1], Z = p => p.z ?? p[2];
const _o = [0, 0];

/** Bodies and weights for a crowd's options. */
export function castFor(o, tier, n) {
  const kind = kindOf(o), most = Math.max(1, Math.min(o.bodies ?? tier.bodies, tier.bodies + (o.bodies ? 8 : 0)));
  const want = o.people || o.variants;
  if (want?.length) {
    const out = new Map();
    for (const v of want) {
      const [id, w] = Array.isArray(v) ? v : [v, 1];
      const ids = PEOPLE[id] ? [id] : LEGACY[id] || [];
      const use = o.exact && !PEOPLE[id] ? ids.slice(0, 1) : ids;
      for (const i of use) if (PEOPLE[i]) out.set(i, (out.get(i) || 0) + w / use.length);
    }
    if (out.size) return [...out].slice(0, Math.max(most, 1));
  }
  let list = roster(kind, 99);
  if (o.sex) list = list.filter(([id]) => PEOPLE[id].sex === o.sex[0]);
  return list.slice(0, Math.min(most, Math.max(o.bodies ? most : 4, Math.ceil(n / 2) + 2)));
}

/** Heads for a crowd wearing `cast`. */
export function facesFor(o, tier, cast, n) {
  const bodies = cast.map(c => c[0]);
  if (o.heads === false || o.exact) return bodies;
  if (Array.isArray(o.heads)) { const l = o.heads.filter(h => HEADS[h]); return [...new Set([...l, ...bodies.filter(b => !l.some(h => fits(b, h)))])]; }
  return faces(kindOf(o), bodies, Math.max(1, Math.min(o.faces ?? tier.heads, Math.max(tier.heads, o.faces ? tier.heads + 8 : 0), Math.max(bodies.length, Math.ceil(n / 2) + 2))));
}

export class Crowd {
  constructor(sys, n, o = {}) {
    this.sys = sys; this.o = o; this.v2 = true; this.kind = kindOf(o); this.K = KINDS[this.kind];
    const tier = sys.tier;
    this.legacy = !o.v2 && !sys.explicit; this.compat = this.legacy ? sys.compat || null : null;
    n = Math.max(0, Math.round(n * (o.density ?? 1) * (o.scale === true ? sys.R.q?.crowd ?? 1 : 1)));
    this.count = n; this.speed = 1; this.frozen = false;
    this.r = rng((o.seed ?? 7) + n * 13 + (sys.salt?.(o) || 0));
    const root = this.object = new THREE.Group(); root.name = 'crowd'; root.userData.character = true;
    // Callers written for the first release probe for an instanced child. This empty one draws nothing,
    // lacks the old per-instance attributes (so those callers use set()), and lets dress/ find people.
    const holder = this.holder = new THREE.InstancedMesh(sys.stub ||= stubGeometry(), sys.stubMat ||= new THREE.MeshBasicMaterial({ visible: false }), 1);
    holder.count = 0; holder.visible = false; holder.frustumCulled = false; holder.name = 'crowd-people';
    Object.assign(holder.userData, { noGI: true, noAO: true, crowdEach: fn => this.each(fn) }); root.add(holder);
    this.shadow = (o.shadow ?? tier.detail >= 2) && tier.shadow > 0;
    this.lens = o.lens ?? (this.legacy ? TUNE.lensM : 0.6);
    this.cull = o.cull !== false;
    this.people = []; this.zones = []; this.sight = null; this.watch = null; this.alarm = 0; this.avoidList = null;
    this.owed = 0; this.time = 0; this.gone = false;

    this.cast = this.compat?.cast?.(o) || castFor(o, sys.share ? { ...tier, bodies: sys.share } : tier, n);
    const self = o.lanes?.length || o.area || o.areas || o.spots;
    if (self) {
      this.sim = new Sim(n, { ...o, seed: o.seed ?? 7, world: o.world || sys.V?.g?.world, jitter: o.jitter ?? (this.legacy ? 0.5 : 0.3), anim: o.anim, groups: o.groups ?? (this.K.anim !== 'walk' ? 0 : undefined) });
      this.count = n = this.sim.agents.length;
    }
    // deal bodies in proportion, without long runs of one
    const bag = []; const tot = this.cast.reduce((s, c) => s + c[1], 0);
    for (const [id, w] of this.cast) for (let i = 0; i < Math.max(1, Math.round(w / tot * Math.max(12, this.cast.length * 3))); i++) bag.push(id);
    const deal = dealer(this.r, bag);
    const wet = o.rain ?? o.umbrella;
    this.faces = facesFor(o, sys.share ? { ...tier, heads: Math.ceil(tier.heads * 0.7) } : tier, this.cast, this.compat?.cast ? 99 : n);
    const fr = rng((o.seed ?? 7) * 7 + n + 101 + (sys.salt?.(o) || 0));
    const decks = { m: this.faces.filter(h => HEADS[h].sex === 'm'), f: this.faces.filter(h => HEADS[h].sex === 'f') };
    const dealF = { m: decks.m.length && dealer(fr, decks.m), f: decks.f.length && dealer(fr, decks.f) };
    this.fr = fr;
    for (let i = 0; i < n; i++) {
      const spec = o.each?.(i) || (o.list && o.list[i]) || {};
      const id = spec.body && PEOPLE[spec.body] ? spec.body : spec.sex ? this.pickSex(spec.sex[0], deal) : deal();
      let head = spec.head && fits(id, spec.head) ? spec.head : null;
      if (!head && (PEOPLE[id].fixed || (spec.body && PEOPLE[spec.body] && !o.heads))) head = id;
      if (!head) { const d = dealF[PEOPLE[id].sex]; for (let j = 0; d && j < 24; j++) { const h = d(); if (fits(id, h)) { head = h; break; } } head ||= id; }
      const p = this.person(i, id, spec, wet, head);
      p.dealt = !spec.head && !(spec.body && PEOPLE[spec.body]) && !PEOPLE[id].fixed && o.heads === undefined && !o.exact && o.builds !== false;
      this.people.push(p);
      if (this.sim) { const a = p.agent = this.sim.agents[i]; p.x = a.x; p.y = a.y; p.z = a.z; p.yaw = p.face = a.yaw; p.placed = true; }
      else if (spec.pos) this.set(i, spec.pos, spec.yaw ?? spec.pos[3] ?? 0);
      if (spec.clip || spec.anim) { p.clip = spec.clip || spec.anim; p.forced = true; }
    }
    const light = o.light ?? this.K.light; if (light !== undefined) this.light(light);
    this.ids = [...new Set(this.people.map(p => p.id))]; this.hids = [...new Set(this.people.map(p => p.head))];
    this.ready = sys.lib.load(this.ids, this.hids).then(() => this.bind());
    this.ready.catch(e => console.warn('crowd', e));
    if (sys.lib.rigs) this.bind();
    if (o.clear) this.clear(o.clear, true);
    if (o.gaze) this.gaze(o.gaze);
  }
  pickSex(s, deal) { for (let i = 0; i < 20; i++) { const id = deal(); if (PEOPLE[id].sex === s) return id; } return Object.keys(PEOPLE).find(id => PEOPLE[id].sex === s); }

  person(i, id, spec, wet, head = id) {
    const r = this.r, M = PEOPLE[id], o = this.o;
    const p = { i, id, head, crowd: this, kind: this.kind, sex: M.sex, x: 0, y: -1000, z: 0, yaw: 0, face: 0, wx: 0, wy: -1000, wz: 0, wyaw: 0,
      s: 1, w: 1, vis: true, shown: true, alpha: 1, lod: -1, from: -1, fadeT: 0, d: 0, k: r(), moved: 0, dph: 0, ph: null, clip: o.anim || null, forced: false,
      placed: false, jump: true, look: new Float32Array(LOOK), ox: 0, oz: 0, gazeAt: null, sun: 1, amb: 1 };
    // women in the source stand 1.73 m; bring the spread nearer life
    const base = M.sex === 'f' ? 0.965 : 0.985, bell = () => (r() + r() + r() - 1.5) / 1.5;
    p.s = spec.height ? spec.height / M.h : spec.scale ?? base * (1 + bell() * TUNE.heightSpread) * (o.size ?? 1);
    p.w = 1; p.G = null;
    if (typeof spec.build === 'number') p.w = spec.build;
    else if (spec.build) p.G = buildOf(spec.build);
    else if (o.builds !== false) { const b = figure(r, M); p.G = buildOf(b); p.girth = b.girth; }
    p.like = likeness(this.fr, head, { vary: o.builds === false || spec.head || (spec.body && PEOPLE[spec.body]) ? 0 : TUNE.faceSpread });
    if (p.girth) p.like.shape[0] = Math.max(-0.1, Math.min(0.12, p.like.shape[0] + (p.girth - 1) * 0.35));
    p.mood = resting(this.fr);
    this.dress(p, outfit(r, this.kind, id, { colors: o.colors, coat: o.coat, ...spec }));
    // belongings
    const table = o.props === false ? {} : { ...this.K.props, ...(o.props || {}) };
    if (spec.prop !== undefined) this.give(p, spec.prop);
    else {
      if (wet && r() < (wet === true ? 0.7 : wet)) this.give(p, 'umbrella');
      else for (const k in table) {
        const P = PROPS[k]; if (!P && k !== 'text') continue;
        if (P?.sex && P.sex !== p.sex) continue;
        if (k === 'briefcase' && p.sex === 'f' && table.handbag) continue;
        const worn = P && !['hand', 'grip', 'up'].includes(P.at);
        if (!worn && (p.prop || p.carry)) continue;
        if (worn && p.wear) continue;
        if (r() < table[k]) this.give(p, k);
      }
    }
    if (spec.wear) for (const w of [].concat(spec.wear)) this.give(p, w);
    // how empty hands are carried
    if (!p.carry && !p.prop && spec.prop === undefined && o.props !== false && o.builds !== false) {
      const u = this.fr(), old = HEADS[head].tags.includes('older'), w = p.wear?.[0]?.id;
      if (w === 'shoulder') { if (u < 0.6) p.carry = 'strap'; }
      else if (w === 'backpack') { if (u < 0.3) p.carry = 'straps'; else if (u < 0.5) p.carry = 'strap'; }
      else if (this.K.holds) { let x = u * (old ? 0.5 : 1); for (const k in this.K.holds) if ((x -= this.K.holds[k]) < 0) { p.carry = k; break; } }
    }
    return p;
  }
  give(p, id, col) {
    if (!id) { p.prop = null; p.carry = null; if (p.anim) p.anim.carry = null; return; }
    const r = this.r, P = PROPS[id];
    if (OVER_OF[id]) { p.carry = OVER_OF[id]; p.propCol = col ? lin(col) : P ? lin(r.pick(P.cols)) : null; }
    else if (!P) return;
    else if (P.at === 'hand') {
      const f = outfitProp(id, this.fr, this.kind), left = !f.hold && this.fr() < 0.3;
      p.prop = { id, col: lin(col || r.pick(P.cols)), hand: left ? 'L' : 'R', look: f.look, hold: f.hold }; p.carry = f.hold || (left ? 'carryL' : 'carry');
    }
    else if (P.at === 'both') { const f = outfitProp(id, this.fr, this.kind); p.prop = { id, col: [1, 1, 1], look: f.look, hold: f.hold }; p.carry = f.hold; }
    else if (P.at === 'grip') {
      if (id === 'folder') {
        const c = lin(col || r.pick(P.cols));
        if (this.fr() < 0.6) { p.prop = { id, col: c, hand: 'R', look: 'folder', hold: 'clutch' }; p.carry = 'clutch'; }
        else { p.prop = { id: 'newspaper', col: c, hand: 'R', look: 'folderH' }; p.carry = 'carry'; }
      } else p.carry = 'cup';
    }
    else (p.wear ||= []).push({ id, col: lin(col || r.pick(P.cols)), look: outfitProp(id, this.fr, this.kind).look });
    if (p.anim) { p.anim.carry = p.carry; p.anim.load = PROPS[p.prop?.id]?.load; }
  }
  dress(p, F) {
    const M = PEOPLE[p.id], H = HEADS[p.head], L = p.look, K = p.like; p.fit = F;
    const hair = H.has.includes('h') ? F.hair || K.hair : null;
    dye(L, 0, M.has.includes('t') ? F.top : null, M.top); dye(L, 4, M.has.includes('l') ? F.legs : null, M.legs);
    dye(L, 8, M.has.includes('a') ? F.acc : null, M.acc); dye(L, 12, hair, H.hair);
    const c = hair ? H.card.map((v, i) => v + (hair[i] - v) * hair[3]) : H.card;
    L[16] = c[0]; L[17] = c[1]; L[18] = c[2];
    L[20] = F.gloss; L[21] = p.sun; L[22] = p.amb; L[23] = p.k;
    // hands and arms take the tone of the face
    for (let i = 0; i < 3; i++) { L[32 + i] = K.tint[i] * (p.head === p.id ? 1 : Math.min(4, Math.max(0.2, H.skin[i] / Math.max(M.skin[i], 0.01)))); L[36 + i] = K.tint[i]; }
    L[35] = H.eye[1]; L[39] = H.eye[2]; L[50] = H.eye[0]; L[51] = p.mood.lop; L[44] = p.mood.lid;
    for (let i = 0; i < 4; i++) L[40 + i] = K.shape[i];
  }
  /** Give person p another face from those loaded for this crowd, one not in `taken`. */
  reface(p, taken) {
    if (!p.dealt || !(this.legacy || this.filler || this.count >= 40)) return false;
    const L = this.faces, n = L.length, s0 = Math.floor(p.k * 997);
    for (let j = 0; j < n; j++) {
      const h = L[(s0 + j) % n]; if (taken.has(h) || !fits(p.id, h)) continue;
      const hd = this.sys.lib.heads.get(h); if (!hd?.ok) continue;
      if (!this.hids.includes(h)) { this.hids.push(h); hd.users++; }
      p.head = h; p.hd = hd;
      p.like = likeness(rng(Math.floor(p.k * 1e9) + 7), h, { vary: TUNE.faceSpread });
      if (p.girth) p.like.shape[0] = Math.max(-0.1, Math.min(0.12, p.like.shape[0] + (p.girth - 1) * 0.35));
      this.dress(p, p.fit); return true;
    }
    return false;
  }
  /** Scale the light this crowd receives: a number, or {direct, ambient}. */
  light(l) {
    const d = typeof l === 'number' ? l : l?.direct ?? l?.gain ?? 1, a = typeof l === 'number' ? l : l?.ambient ?? l?.gain ?? 1;
    for (const p of this.people) { p.look[21] = p.sun = d; p.look[22] = p.amb = a; }
    return this;
  }

  bind() {
    if (this.bound || this.gone || !this.sys.lib.rigs) return; this.bound = true;
    const rigs = this.sys.lib.rigs;
    for (const id of this.ids) this.sys.lib.body(id).users++;
    for (const id of this.hids) this.sys.lib.head(id).users++;
    for (const p of this.people) {
      p.body = this.sys.lib.body(p.id); p.hd = this.sys.lib.head(p.head);
      const a = p.anim = new Animator(rigs[p.sex], rng(Math.floor(p.k * 1e9) + 1));
      a.carry = p.carry || null; a.pool = this.o.idle || this.K.idle; a.gaitKind = weighted(a.r, this.o.gait || this.K.gait);
      a.vary = this.o.vary ?? true; a.load = PROPS[p.prop?.id]?.load;
      if (this.o.builds !== false && this.o.vary !== false) a.style({ older: HEADS[p.head].tags.includes('older'), girth: p.girth, k: this.o.carriage ?? 1 });
      a.wander = this.o.glance !== false;
      if (p.ph !== null) a.seed = p.ph / TAU;
      this.applyClip(p);
      if (p.agent) { a.hint = p.agent.pace / p.s; a.moving = p.agent.mode === 'walk'; a.speed = a.moving ? a.hint : 0; }
      if (p.frozen) a.frozen = true;
    }
    this.step(0);
  }
  applyClip(p, o) {
    const a = p.anim; if (!a) return;
    let c = p.clip || (p.agent && this.K.anim !== 'walk' ? this.K.anim : null);
    if (p.agent) c = p.agent.clip || (p.agent.mode === 'walk' ? (c && GAITS.has(resolve(c)?.g) ? c : 'auto') : c && !GAITS.has(resolve(c)?.g) ? c : 'auto');
    if (!c) c = p.agent || !this.o.anim && this.K.anim === 'walk' ? 'auto' : this.K.anim;
    if (c === 'dance' && !p.forced && a.r() < 0.3) c = 'dance2';
    a.play(c, o);
  }

  // ---------------------------------------------------------------- first-release contract
  /** Place person i. phase (radians per stride) is optional. */
  set(i, pos, yaw = 0, phase) {
    const p = this.people[i]; if (!p) return;
    const x = X(pos), y = Y(pos), z = Z(pos);
    if (p.agent) { p.agent.manual = true; p.agent.hidden = true; p.agent = null; p.alpha = 1; if (p.anim) this.applyClip(p); }
    if (p.placed && p.y > -400 && y > -400) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < TUNE.teleportM) p.moved += d; else p.jump = true;
    } else p.jump = true;
    if (phase !== undefined && phase !== null) {
      if (p.ph !== null && !p.jump) { let d = (phase - p.ph) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; p.dph += Math.abs(d); }
      else if (p.anim) { p.anim.seed = phase / TAU; if (p.anim.gait) p.anim.u = p.anim.seed - Math.floor(p.anim.seed); }
      p.ph = phase;
    }
    p.x = x; p.y = y; p.z = z; p.face = yaw; p.placed = true;
    if (p.jump) { p.yaw = yaw; p.moved = p.dph = 0; }
  }
  /** Change one person's clip, or everyone's with i < 0. */
  anim(i, clip, o) {
    if (!resolve(clip)) return false;
    for (const p of i < 0 ? this.people : [this.people[i]]) {
      if (!p) continue;
      p.clip = clip; p.forced = true;
      if (p.agent) { p.agent.clip0 = clip === 'auto' ? null : clip; p.agent.clip = p.agent.clip0; }
      if (p.anim) { p.anim.follow = false; p.anim.vary = o?.vary ?? (this.legacy || clip === 'auto'); this.applyClip(p, o); }
    }
    return true;
  }
  show(i, on = true) { const p = this.people[i]; if (p) { if (on && !p.shown) p.jump = true; p.shown = !!on; p.vis = p.shown && !p.out; if (p.agent) p.agent.hidden = !on; } }
  get(i) { const p = this.people[i]; return p && [p.x, p.y, p.z, p.face]; }
  update(dt = 0) {
    if (dt > 0) { this.owed += dt; this.ticking = true; }
    if (!this.sys.driven) this.tick(dt);
  }
  dispose() {
    this.object.removeFromParent(); if (this.gone) return; this.gone = true;
    if (this.bound) for (const b of [...this.ids.map(id => this.sys.lib.bodies.get(id)), ...this.hids.map(id => this.sys.lib.heads.get(id))]) if (b) b.users = Math.max(0, b.users - 1);
    this.sys.drop(this);
  }

  // ---------------------------------------------------------------- richer control
  /** Everything about person i. */
  info(i) { const p = this.people[i]; return p && { i, body: p.id, head: p.head, sex: p.sex, pos: [p.x + p.ox, p.y, p.z + p.oz], yaw: p.yaw, height: PEOPLE[p.id].h * p.s, clip: p.anim?.clip, speed: p.anim?.speed || 0, visible: p.vis, lod: p.lod, prop: p.prop?.id || p.carry || null, tag: p.agent?.tag }; }
  /** Adjust one person: {height, scale, build, top, legs, acc, hair, prop, wear, clip, frozen, lod, rate, look}. */
  edit(i, s) {
    const p = this.people[i]; if (!p) return this;
    if (s.height) p.s = s.height / PEOPLE[p.id].h; if (s.scale) p.s = s.scale; if (s.build) { if (typeof s.build === 'number') { p.w = s.build; p.G = null; } else p.G = buildOf(s.build); p.cacheOk = false; }
    if (s.top || s.legs || s.acc || s.hair || s.gloss !== undefined) { const F = { ...p.fit }; for (const k of ['top', 'legs', 'acc', 'hair']) if (s[k]) F[k] = [...lin(s[k]), 1]; if (s.gloss !== undefined) F.gloss = s.gloss; this.dress(p, F); }
    if (s.prop !== undefined) this.give(p, s.prop, s.propColor);
    if (s.wear !== undefined) { p.wear = null; for (const w of [].concat(s.wear || [])) this.give(p, w); }
    if (s.clip) this.anim(i, s.clip, s);
    if (s.frozen !== undefined) { p.frozen = s.frozen; if (p.anim) p.anim.frozen = s.frozen; }
    if (s.lod !== undefined) p.forceLod = s.lod;
    if (s.rate && p.anim) p.anim.rate = s.rate;
    if (s.look !== undefined) p.gazeAt = s.look;
    if (s.phase !== undefined && p.anim) p.anim.u = s.phase;
    return this;
  }
  /** Turn one person's head toward a point or actor; null releases it. */
  look(i, target) { const p = this.people[i]; if (p) p.gazeAt = target || null; return this; }
  /** The whole crowd attends to a point or actor. o: {r, stop, turn, clip, share}. null ends it. */
  gaze(target, o = {}) {
    this.watch = target ? { pos: target, r: o.r ?? 45, stop: o.stop ?? true, turn: o.turn ?? true, clip: o.clip, share: o.share ?? 1, w: o.weight ?? 1 } : null;
    this.sim?.attend(target, o); return this;
  }
  /** Frighten the crowd away from a point (or everywhere with null). */
  panic(pos = null, o = {}) {
    if (typeof pos === 'number') { this.alarm = pos; if (this.sim) this.sim.alarm = pos; return this; }
    if (this.sim) this.sim.panic(pos && [X(pos), Y(pos), Z(pos)], o); else { this.alarm = o.level ?? 1; this.alarmT = o.dur ?? TUNE.panicSec; this.alarmAt = pos; this.alarmR = o.r ?? 30; }
    return this;
  }
  calm() { this.alarm = 0; this.alarmT = 0; if (this.sim) { this.sim.alarm = 0; this.sim.calm(); } return this; }
  /** Keep zones free of people: [x,z,r] or [x0,z0,x1,z1,halfWidth], or a list. */
  clear(zones, snap = false) {
    this.zones = !zones ? [] : typeof zones[0] === 'number' ? [zones] : zones.slice();
    this.sim?.clear(this.zones, snap); if (snap) this.snap = true; return this;
  }
  /** Keep the line from a camera to its subject open. mode 'hide' (default) or 'part'. */
  sightline(from, to, width = 1, o = {}) {
    this.sight = from && to ? { z: [X(from), Z(from), X(to), Z(to), width], mode: o.mode || 'hide', live: !!o.live, fresh: true } : null;
    if (!this.sight) for (const p of this.people) p.out = false;
    return this;
  }
  /** Points people step around: [[x,y,z,r], ...]. Replaces the automatic list of actors; null restores it. */
  avoid(list) { this.avoidList = list; return this; }
  /** Show only a share of the crowd. */
  density(k) { for (const p of this.people) { p.thin = p.k >= k && k < 1; if (p.agent) p.agent.hidden = p.thin || !p.shown; } return this; }
  /** Visit every visible person: fn(x, y, z, i). */
  each(fn) { for (const p of this.people) if (p.shown && !p.thin && p.y > -400) fn(p.x + p.ox, p.y, p.z + p.oz, p.i); }
  /** Indices of people within r of a point, nearest first. */
  near(pos, r = 5) { const x = X(pos), z = Z(pos); return this.people.filter(p => p.vis && Math.hypot(p.x - x, p.z - z) < r).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).map(p => p.i); }

  // ---------------------------------------------------------------- per frame
  live() {
    if (this.gone || !this.bound || !this.holder.layers.mask) return false;
    let o = this.object; for (; o.parent; o = o.parent) if (!o.visible) return false;
    return o.visible && (o === this.sys.R.scene || !this.sys.R.scene);
  }
  syncWorld() {
    const e = this.object.matrixWorld.elements;
    this.object.updateWorldMatrix(true, false);
    const ident = e[0] === 1 && e[5] === 1 && e[10] === 1 && !e[12] && !e[13] && !e[14];
    const ry = ident ? 0 : Math.atan2(e[8], e[10]);
    for (const p of this.people) {
      const x = p.x + p.ox, y = p.y, z = p.z + p.oz;
      if (ident) { p.wx = x; p.wy = y; p.wz = z; } else { p.wx = e[0] * x + e[4] * y + e[8] * z + e[12]; p.wy = e[1] * x + e[5] * y + e[9] * z + e[13]; p.wz = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      p.wyaw = p.yaw + ry;
    }
  }
  /** Called once per frame by the system. */
  tick(dt) {
    let d = dt;
    if (this.sys.driven) {
      // follow the caller's clock when it gives one; callers that pass 0 ride on ours
      if (this.ticking) d = this.owed; else if (this.o.manual) d = 0;
      this.owed = 0;
    }
    if (!this.bound) return;
    this.step(this.frozen || this.hold ? 0 : d);
  }

  step(dt) {
    this.time += dt;
    const sys = this.sys, sim = this.sim, compat = this.compat;
    const actors = this.avoidList || (this.o.avoid === false || (this.legacy && !sim && !this.o.avoid) ? null : sys.actors);
    if (this.alarmT > 0 && (this.alarmT -= dt) <= 0) this.alarm = 0;
    if (sim) { sim.speed = this.speed; sim.actors = actors || []; if (!sim.o.world && sys.V?.g) sim.o.world = sys.V.g.world; sim.step(dt); }
    const W = this.watch, wp = W && pos3(W.pos), S = this.sight;
    const part = !sim && (this.zones.length || (S && S.mode === 'part') || (actors && this.o.avoid));
    const glance = this.o.glance ?? (this.kind !== 'club' && sys.tier.detail >= 2);
    const hero = sys.hero;
    let scroll = !!compat?.scroll;
    if (this.legacy && !sim && dt > 0 && !compat) {
      let m = 0, q = 0; for (const p of this.people) if (p.ph !== null && !p.forced) { m += p.moved; q += p.dph / 4; }
      if (q > 0.01 && m / q > 2.5) this.scrolled = true;
      scroll = !!this.scrolled;
    }
    for (const p of this.people) {
      const a = p.anim; if (!a) continue;
      let dist = 0, idleHold = false;
      if (p.agent) {
        const g = p.agent;
        p.x = g.x; p.y = g.y; p.z = g.z; dist = g.moved; p.alpha = g.edge;
        if (g.jumped) { p.jump = true; g.jumped = false; }
        const c = g.clip || null;
        if (c !== p.aclip || g.mode !== p.amode) { p.aclip = c; p.amode = g.mode; this.applyClip(p); if (g.fear > 0 && g.mode === 'walk') a.fixedGait = false; }
        if (g.mode === 'walk' && a.want !== 'auto' && GAITS.has(a.want)) a.follow = true; else a.follow = false;
        if (p.jump) { a.moving = g.mode === 'walk' && !(W && g.look); a.speed = a.moving ? g.pace / p.s : 0; }
        p.face = g.yaw; a.treadmill = false;
      } else {
        if (!p.placed || p.y < -400) { p.vis = false; continue; }
        dist = p.moved;
        const infer = !p.forced && this.legacy;
        if (p.ph !== null) {
          // Callers of the first release pass a stride phase. Feet follow the ground covered, unless
          // the ground itself is moving (a street sliding past a car); then the phase sets the pace.
          const byPhase = p.dph / 4;
          if (this.o.phase === 'drive' || (scroll && this.o.phase !== 'exact')) dist = byPhase * (a.cur?.stride ? a.cur.stride * p.s * 4 / TAU : 1);
          if (infer) {
            if (p.jump || p.guess === undefined) { p.guess = compat?.moving ? compat.moving(this, p) : p.guess ?? true; p.obs = 0; p.obsD = 0; }
            if (dt > 0 && (p.dph > 1e-6 || p.moved > 1e-6)) {
              p.obs += dt; p.obsD += dist;
              if (p.obsD > 0.05) { if (!p.guess) { p.guess = true; a.speed = Math.min(2.5, p.obsD / p.obs / p.s); } }
              else if (p.obs > 0.15) p.guess = false;
              if (p.obs > 1) { p.obs *= 0.5; p.obsD *= 0.5; }
            }
            const w = p.guess ? 'walk' : 'auto';
            if (a.want !== w) { a.want = w; a.dirty = true; }
            a.moving = p.guess; a.follow = false;
            if (p.guess && a.speed < 0.3 && (p.jump || !a.cur)) a.speed = a.hint = 1.4;
            idleHold = dt > 0 && p.dph <= 1e-6 && p.moved <= 1e-6;
          }
        } else if (infer && a.want === 'walk') a.follow = true;
        if (dist > 1e-4) p.everMoved = true;
        // a gait asked for on someone who is never moved plays on the spot
        a.treadmill = !p.everMoved && p.ph === null && GAITS.has(a.want) && !infer && !this.filler;
        p.moved = 0; p.dph = 0;
      }
      if (p.jump) { a.fresh = true; a.prev = null; a.mix = 1; a.turn = null; p.yaw = p.face; p.snapLod = true; p.cacheOk = false; }

      // attention and alarm for people the caller drives
      let force = null, target = p.gazeAt, face = p.face;
      if (W && !p.agent && p.k <= W.share && Math.hypot(p.x - X(wp), p.z - Z(wp)) < W.r) {
        target ||= W.pos; if (W.clip && !a.gait) force = W.clip; else if (W.clip && W.stop && !a.moving) force = W.clip;
        if (W.turn && !a.moving && !this.legacy) face = Math.atan2(X(wp) - p.x, Z(wp) - p.z);
      } else if (W && p.agent) target ||= p.agent.look;
      if (this.alarm > 0 && !p.agent && (!this.alarmAt || Math.hypot(p.x - X(this.alarmAt), p.z - Z(this.alarmAt)) < this.alarmR)) {
        if (a.want === 'run' || (a.want === 'walk' && this.alarm > 0.6) || (a.want === 'auto' && a.moving)) force = this.alarm > 0.6 ? 'flee' : a.want === 'run' ? 'run' : 'hurry';
        else if (a.want === 'walk') force = 'hurry';
        else if (!GAITS.has(a.want)) force = this.alarm > 0.6 ? (p.k < 0.45 ? 'cower' : 'nervous') : p.k < 0.5 ? 'nervous' : null;
      }
      if (force !== a.force) { a.force = force; if (force && GAITS.has(force)) a.fixedGait = false; }

      // companions walking together chat now and then
      const mate = p.mate || (p.agent && (p.agent.lead || p.agent.mate));
      if (mate) {
        const mx = mate.x - p.x, mz = mate.z - p.z, near = mx * mx + mz * mz < 2.2 && !(p.agent?.fear > 0) && this.alarm <= 0;
        a.mate = near ? (mx * Math.cos(p.yaw) - mz * Math.sin(p.yaw) > 0 ? 1 : -1) : 0;
        if (a.talks === undefined || p.talks !== undefined) a.talks = p.talks ?? !!p.agent?.lead;
      } else a.mate = 0;
      // facing
      const yaw0 = p.yaw;
      if (!p.jump && dt > 0) {
        const d = wrap(face - p.yaw);
        if (a.turn || a.turned) { p.yaw += a.turnStep(); if (!a.turn && !a.turned) a.gk = null; }
        else if (Math.abs(d) > 1e-4) {
          if (!a.gait && !a.moving && p.lod >= 0 && p.lod < 2 && this.o.turns !== false && Math.abs(d) > TUNE.turnInPlaceRad && !a.frozen && a.startTurn(d)) { /* stepping round */ }
          else { const m = (a.gait ? TUNE.turnRateRad * 1.5 : TUNE.turnRateRad * 0.6) * dt; p.yaw += Math.max(-m, Math.min(m, d)); }
        }
      } else if (p.jump) p.yaw = face;
      if (dt > 0) a.rollT = a.gait && !p.jump && a.st ? Math.max(-0.12, Math.min(0.12, -wrap(p.yaw - yaw0) / dt * TUNE.turnLeanRad * Math.min(2, a.speed / 1.4) * 0.5)) : 0;

      // gaze
      let lt = null;
      if (!target && glance && hero && p.k < TUNE.glanceChance && !a.over && a.clip !== 'phone' && a.clip !== 'text') {
        const dx = hero[0] - p.x, dz = hero[2] - p.z; if (dx * dx + dz * dz < TUNE.glanceM * TUNE.glanceM) target = hero.eye;
      }
      if (target) {
        const t = pos3(target), up = target.pos ? 1.6 : 0, dx = X(t) - p.x, dz = Z(t) - p.z, dy = Y(t) + up - (p.y + 1.6 * p.s), h = Math.hypot(dx, dz);
        const yaw = wrap(Math.atan2(dx, dz) - p.yaw);
        if (Math.abs(yaw) < 2.2 || p.gazeAt) lt = (p.lt ||= { yaw: 0, pitch: 0, w: 1 }), lt.yaw = Math.max(-TUNE.gazeMaxYawRad, Math.min(TUNE.gazeMaxYawRad, yaw)), lt.pitch = Math.max(-0.6, Math.min(TUNE.gazeMaxPitchRad, Math.atan2(dy, Math.max(h, 0.5)))), lt.w = target === hero?.eye ? 0.7 : W?.w ?? 1;
      }
      a.lookT = lt;

      // standing aside
      if (part || p.ox || p.oz) {
        let tx = p.x, tz = p.z; const bias = p.k < 0.5 ? 1 : -1;
        if (part) {
          for (const Zn of this.zones) if (outOfZone(Zn, tx, tz, 0.2 + p.k * 0.4, _o, bias)) { tx = _o[0]; tz = _o[1]; }
          if (S && S.mode === 'part' && outOfZone(S.z, tx, tz, 0.2 + p.k * 0.3, _o, bias)) { tx = _o[0]; tz = _o[1]; }
          if (actors && this.o.avoid) for (const c of actors) { _c[0] = c[0]; _c[1] = c[2]; _c[2] = c[3] ?? (typeof this.o.avoid === 'number' ? this.o.avoid : TUNE.actorGapM); if (outOfZone(_c, tx, tz, 0, _o, bias)) { tx = _o[0]; tz = _o[1]; } }
        }
        const k = p.jump || this.snap ? 1 : ease(TUNE.asideEaseHz, dt);
        p.ox += (tx - p.x - p.ox) * k; p.oz += (tz - p.z - p.oz) * k;
        if (!part && Math.abs(p.ox) + Math.abs(p.oz) < 1e-3) p.ox = p.oz = 0;
      }
      if (S && S.mode === 'hide' && (S.fresh || S.live || p.jump)) p.out = inZone(S.z, p.x, p.z, 0.3);
      p.vis = p.shown && !p.out && !p.thin;

      const adt = p.agent ? dt : dt * this.speed;
      // a caller holding its phase still is holding that person still
      a.update(idleHold ? 0 : adt, dist, p.s);
      if (this.o.phase === 'exact' && p.ph !== null) a.u = ((p.ph / TAU) % 1 + 1) % 1;
      p.jump = false;
    }
    if (S) S.fresh = false;
    this.snap = false;
  }
}
const _c = [0, 0, 0];
/** A build for one person: mostly middling, some slight, some heavy. */
function figure(r, M) {
  const k = TUNE.buildSpread, bell = () => (r() + r() + r() - 1.5) / 1.5, heavy = M.tags.includes('heavy') ? 0.5 : 1;
  const u = r(), girth = 1 + (u < 0.16 ? r.range(0.1, 0.2) : u < 0.32 ? r.range(-0.1, -0.05) : bell() * 0.09) * k * heavy;
  if (M.sex === 'f') return { girth, belly: Math.max(0, girth - 1.06) * 0.8, hips: 1 + bell() * 0.08 * k, shoulders: 1 + bell() * 0.05 * k };
  const old = M.tags.includes('older') ? 0.06 : 0;
  return { girth, belly: Math.max(0, (girth - 1.02) * 1.3 + old * r() + (r() < 0.15 ? 0.08 * k : 0)), shoulders: 1 + bell() * 0.08 * k, hips: 1 + bell() * 0.04 * k };
}
function stubGeometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); return g; }

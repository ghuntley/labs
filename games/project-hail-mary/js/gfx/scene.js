// A living scene: one set, its cast and the camera that covers them.
import * as THREE from 'three';
import { Kit, loadSurfaces } from './kit.js';
import { SETS } from './sets.js';
export { SETS };
import { MOODS } from './stage.js';
import { loadBake } from './baked.js';
import { rigFor } from './rig.js';
import { Actor, loadActors, preload, attend } from './actors.js';
import { loadPacks } from './packs/index.js';
import { dress, loadDecals } from './dress.js';
import { hash, damp, angDiff, clamp } from '../util.js';
import { COVER, choose, single } from './coverage.js';
import { T } from '../../core/tuning.js';

export const loadScenery = q => Promise.all([loadPacks(q), loadSurfaces([]), loadActors(q), loadDecals()]);
const RAD = Math.PI / 180;

export function parseSet(id) { const [name, ...flags] = String(id).split('+'); const o = {}; for (const f of flags) o[f] = true; return { name: SETS[name] ? name : 'lab', o }; }
const moodFor = (d, o) => (o.red ? 'alert' : o.dark ? 'dark' : o.dim || o.dark2 ? 'dim' : o.night && !d.open ? 'dim' : d.mood);

export class Diorama {
  constructor(stage, id) {
    this.st = stage; this.id = id; const { name, o } = parseSet(id);
    this.def = SETS[name]; this.name = name; this.o = o; this.actors = new Map(); this.extras = []; this.leaving = []; this.time = 0;
    this.shot = 0; this.auto = true; this.lines = 0; this.shown = new Set();
  }
  async init(looks = []) {
    const k = this.kit = new Kit(), d = this.def, o = this.o, st = this.st;
    k.detail = st.q.detail; k.q = st.q; k.props = {}; k.cams = {}; k.fxAt = {}; k.on = {}; k.st = st;
    const mood = this.mood = (d.moodFor && d.moodFor(o)) || moodFor(d, o);
    k.mood = mood; k.dark = ['dark', 'dim', 'alert', 'night', 'void', 'winter', 'bar'].includes(mood);
    d.build(k, o);
    const [cx, cz] = k.stage || [0, 0], yaw = k.yaw || 0;
    k.beforeBuild = () => {
      const keep = Object.values(k.spots).map(s => [s.x, s.z, 0.7]).concat(k.keep || []);
      this.place = dress(k, { name: this.id, theme: k.theme || (o.wreck ? 'wreck' : d.theme) || 'none', at: [cx, cz], r: Math.min(d.r || 6, 14), yaw, open: !!d.open, clear: k.clear ?? 1.2, keep,
        snow: !!k.snow, amount: d.vista ? 0 : st.q.clutter ?? 1, ...(k.dress || {}) });
    };
    this.rig = d.open || d.vista ? null : rigFor(mood, k);
    [, , this.baked] = await Promise.all([k.build(), preload([...looks, ...(k.extras || []).map(e => e[0])]), this.rig ? loadBake(this.id) : null]);
    if (this.dead) { k.dispose(); this.baked?.dispose(); return this; }
    st.world.add(k.root);
    this.centre = [cx, cz]; this.yaw = yaw;
    await this.light();
    for (const [key, x, z, ry, clip] of k.extras || []) {
      if (st.q.crowd < 0.6 && this.extras.length >= 2) break;
      const a = new Actor(key, { far: true, seed: x, shadow: st.q.detail > 0 }); if (a.p) { a.idle = clip || 'idle2'; a.p.play(a.idle, 0); }
      a.place(x, 0, z, ry); k.root.add(a.root); this.extras.push(a);
    }
    return this;
  }
  /** Take over the stage's lighting, camera limits and weather. */
  async light() {
    const k = this.kit, d = this.def, st = this.st, M = MOODS[this.mood] || MOODS.day, deg = this.yaw / RAD, [cx, cz] = this.centre;
    const over = { open: !!d.open, seed: (hash(this.name) % 100) / 100, sun: [deg + (k.sunSide ?? 50), Math.min(M.sun[1], d.open ? 50 : 58)], sunAt: [deg + 180 + (k.sunOff ?? 14), k.sunEl ?? 5], ...(d.over || {}), ...(k.over || {}) };
    if (this.baked) Object.assign(over, { sun: [deg + (k.sunSide ?? this.rig.side), this.rig.el], baked: this.baked, rig: this.rig });
    await st.setMood(this.mood, over);
    if (this.dead) return;
    const r = d.r || 6, f = k.fog || (d.open ? [r * 2.5, 220] : [r * 1.6, r * 5]);
    st.setExtent(r, { shadow: k.shadow || (d.vista ? r : Math.min(r * 1.1, 9)), shadowAt: k.shadowAt || [cx, cz - 0.5], fog0: f[0], fog1: f[1], depth: k.deep ?? -8, dens: k.dens ?? (d.open ? 0.015 : 0.04), bounds: r * 0.8, center: [cx, cz],
      fov: k.fov || T.storyFovDeg, reach: k.reachOut || 400, follow: T.storyFollowPerS, dofK: k.dofK || 3, place: this.place, indoors: !d.open, haze: k.haze ?? 0.8, limit: k.limit, airK: k.airK, lens: d.vista ? 0 : 1 });
    st.focusOn = () => { const a = this.actors.get(this.talker) || this.framed || this.actors.values().next().value; return a && !this.held ? a.head(_h) : null; };
    if (k.roll) st.roll = k.roll;
    const lamps = k.lamps.slice();
    if (k.key !== false && !d.vista) lamps.unshift({ x: cx + 1.4, y: 2.6, z: cz + 2.4, c: k.key || (this.mood === 'alert' ? '#ffc0b0' : this.mood === 'dark' ? '#90a8e0' : '#fff0e0'), i: k.keyI ?? (k.dark ? 5 : 3), d: 9, pin: true });
    st.setLamps(lamps);
    st.fx.clear();
    for (const f2 of k.fires) st.fx.flame(f2.x, f2.y, f2.z, f2.s);
    k.fx?.(st.fx);
    const w = k.weather ?? d.weather; if (w) for (const x of w.split(',')) st.weather(x);
    this.ready = true;
  }
  hide(on) { this.uncover(); this.kit.root.visible = !on; }

  // ------------------------------------------------------------------ cast
  spotOf(name, i = 0) {
    const S = this.kit.spots;
    if (name && S[name]) return S[name];
    const [cx, cz] = this.centre; return { x: cx + (i % 2 ? 0.9 : -0.9) * (1 + (i >> 1) * 0.6), y: 0, z: cz, ry: i % 2 ? -0.9 : 0.9 };
  }
  add(id, look, name, i = this.actors.size) {
    if (this.actors.has(id)) this.remove(id);
    const s = this.spotOf(name, i), k = this.kit;
    const a = new Actor(look, { kids: k.kids, scale: s.scale });
    a.id = id; a.spot = s; a.spotName = name;
    a.airborne = !!this.o.zero || !!k.zero || !!s.air;
    a.place(s.x, s.y, s.z, s.ry);
    k.root.add(a.root); this.actors.set(id, a);
    a.pose(s.pose || (a.airborne && a.kind === 'person' && !s.stand ? 'float' : 'stand'), true);
    this.settle(a, a.poseName, true);
    a.snap();
    return a;
  }
  async cast(list) {
    await preload(list.map(c => c.look));
    if (this.dead) return;
    this.clearCast(); list.forEach((c, i) => this.add(c.id, c.look, c.spot, i));
  }
  /** Where an actor belongs for a pose at its spot. */
  mark(a, pose) {
    const s = a.spot, m = (Array.isArray(s[pose]) && s[pose]) || (pose === 'grief' && s.sit) || null;
    if (m) return { x: m[0], y: m[1], z: m[2], ry: m[3] ?? s.ry };
    if (pose === 'float' && !s.y) return { x: s.x, y: 0.35, z: s.z, ry: s.ry };
    return s;
  }
  settle(a, pose, snap) {
    const m = this.mark(a, pose);
    a.place(m.x, m.y, m.z, m !== a.spot || a.fixed || snap ? m.ry : undefined);
    if (snap) a.turnTo(m.ry, true);
  }
  pose(id, pose, snap) {
    const a = this.actors.get(id); if (!a) return;
    a.land();
    if (pose === 'stand' && a.airborne && a.kind === 'person' && !a.spot.stand) pose = 'float';
    a.pose(pose, snap); this.settle(a, pose, snap);
    if (snap) a.snap();
  }
  go(id, name, snap) {
    const a = this.actors.get(id); if (!a) return Promise.resolve();
    const s = this.spotOf(name); a.spot = s; a.spotName = name;
    const pose = s.pose || (a.poseName === 'float' || a.poseName === 'stand' ? a.poseName : 'stand');
    a.pose(pose, snap);
    const m = this.mark(a, pose);
    if (snap) { a.place(m.x, m.y, m.z, m.ry); a.snap(); return Promise.resolve(); }
    return a.go(m.x, m.y, m.z).then(() => { if (this.actors.get(id) === a && a.spot === s) { a.turnTo(m.ry); if (this.talker) this.speak(this.talker, true); } });
  }
  async enter(c, snap) {
    await preload([c.look]); if (this.dead) return null;
    const a = this.add(c.id, c.look, c.spot);
    if (!snap && !a.fixed) {
      const s = a.spot, [x, z] = this.wing(s);
      a.place(x, s.y, z); a.face(s.x, s.z, true);
      a.go(s.x, s.y, s.z).then(() => { if (this.actors.get(c.id) === a) { a.turnTo(s.ry); if (this.talker) this.speak(this.talker, true); } });
    }
    return a;
  }
  wing(s) { const k = this.kit; return k.wing || (s.x === k.spots.door?.x && s.z === k.spots.door?.z ? [s.x + Math.sign(s.x || 1) * 1.5, s.z - 0.5] : k.spots.door ? [k.spots.door.x, k.spots.door.z] : [s.x + (s.x < 0 ? -4 : 4), s.z - 1]); }
  leave(id, snap) {
    const a = this.actors.get(id); if (!a) return;
    if (snap) return this.remove(id);
    this.forget(id); a.say(null); a.lookAt(null);
    if (a.fixed && a.poseName !== 'float') a.pose('stand');
    const [x, z] = this.kit.wing || this.wing(a.spot);
    this.leaving.push(a);
    a.go(x, a.pos.y, z).then(() => { const i = this.leaving.indexOf(a); if (i >= 0) { this.leaving.splice(i, 1); a.dispose(); } });
  }
  forget(id) { const a = this.actors.get(id); this.actors.delete(id); if (this.last === a) this.last = null; if (this.prev === a) this.prev = null; if (this.framed === a) this.framed = null; if (this.cover?.on === a) this.cover.on = null; return a; }
  remove(id) { this.forget(id)?.dispose(); }
  clearCast() { for (const id of [...this.actors.keys()]) this.remove(id); for (const a of this.leaving) a.dispose(); this.leaving = []; }
  get(id) { return this.actors.get(id) || (id === 'kid' ? this.actors.get('kids') : undefined); }
  act(id, g) {
    const a = this.get(id); if (!a) return;
    const other = this.partner(a);
    if (other && ['reach', 'fist', 'wave', 'thumbs', 'point'].includes(g)) { a.lookAt(other.head()); if (!a.fixed) this.turn(a, other.pos.x, other.pos.z, 0.25); if (a.r && this.kit.touch) a.r.target = new THREE.Vector3(...this.kit.touch); }
    a.act(g);
  }
  show(name, on = true, snap = false) {
    if (on) this.shown.add(name); else this.shown.delete(name);
    const p = this.kit.props[name]; if (!p) return;
    if (p.obj) { p.obj.visible = on; if (on && !snap) (this.pops ||= []).push({ o: p.obj, t: 0, s: p.s ||= p.obj.scale.x }); }
    p.on?.(on, snap);
  }

  partner(s) {
    let best = null, bd = 1e9;
    for (const a of this.actors.values()) if (a !== s) { const d = a.pos.distanceTo(s.pos) - (a === this.last ? 4 : 0) - (a === this.prev ? 2 : 0); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  /** Turn toward a point, cheated a little toward the camera. */
  turn(a, x, z, cheat = 0.55) {
    let dx = x - a.pos.x, dz = z - a.pos.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    // never so far round that the camera sees only the back of a head
    const off = angDiff(this.yaw, Math.atan2(dx + Math.sin(this.yaw) * cheat, dz + Math.cos(this.yaw) * cheat)), most = cheat < 0.5 ? 1.9 : 1.25;
    a.turnTo(this.yaw + clamp(off, -most, most));
  }
  /** Everyone attends to the speaker. */
  speak(id, quiet) {
    const s = this.get(id), free = a => !a.fixed && !a.moving && a.kind !== 'kids'; this.talker = s ? s.id : null;
    // someone held to a mark can still swivel partway round
    const swivel = (a, o) => { if (a.fixed && a.kind === 'person' && !a.moving && (a.poseName === 'stand' || a.poseName === 'float' || (a.poseName === 'sit' && a.spot.clip !== 'table'))) { const m = this.mark(a, a.poseName); a.turnTo(m.ry + clamp(angDiff(m.ry, Math.atan2(o.pos.x - a.pos.x, o.pos.z - a.pos.z)), -0.45, 0.45)); } };
    for (const a of this.actors.values()) {
      if (!quiet && a !== s && a.talking) a.say(null);
      if (s && a !== s) swivel(a, s);
      if (s && a !== s) { a.lookAt(s.head()); if (free(a)) this.turn(a, s.pos.x, s.pos.z); }
      else if (!s) a.lookAt(null);
    }
    if (s) {
      const b = this.partner(s);
      if (b) { if (free(s)) this.turn(s, b.pos.x, b.pos.z); else swivel(s, b); s.lookAt(b.head()); } else s.lookAt(null);
      if (s !== this.last) { this.prev = this.last; this.last = s; }
    }
    attend(this, s || null, !!quiet);
  }

  // ------------------------------------------------------------------ camera
  get tall() { return this.st.w < this.st.h; }
  wide(snap) {
    const r = this.def.r || 6, k = this.kit, w = k.wide || {}, asp = this.st.w / this.st.h;
    if (this.uncover()) snap = true;
    let size = w.size || (this.def.vista ? r * 0.6 : 2.1);
    if (w.tall && this.tall) { const t = w.tall; this.st.zoom = [t.size * 0.4, t.size * 1.6]; this.st.look({ x: t.x, y: t.y, z: t.z, size: Math.max(t.size, t.half / asp), yaw: this.yaw + (t.yaw || 0), pitch: t.pitch ?? 0.16 }, snap); return; }
    if (w.half) size = Math.max(size, Math.min(w.half, this.tall ? w.half * 0.75 : w.half) / asp);
    else if (this.tall) size *= 1.5;
    this.st.zoom = [size * 0.4, size * 1.6];
    this.st.look({ x: w.x ?? this.centre[0], y: w.y ?? 1.4, z: w.z ?? this.centre[1] - 0.5, size, yaw: this.yaw + (w.yaw || 0), pitch: w.pitch ?? 0.16 }, snap);
  }
  /** A named shot from the set. */
  cam(name, snap) {
    if (name === 'lids') return;
    const c = this.kit.cams[name]; this.held = c ? name : null;
    if (c) { if (this.uncover()) snap = true; this.st.look({ yaw: this.yaw, pitch: 0.15, ...c, size: c.size * (this.tall ? 1.6 : 1) }, snap); }
  }
  /** Leave a close setup. True when one was in use. */
  uncover() {
    if (!this.push) return false;
    this.push = 0; this.cover.kind = 'two'; this.cover.on = null; this.st.follow = T.storyFollowPerS; this.st.post?.cut();
    return true;
  }
  /** Cover a line: cut between the group and the speaker. */
  shoot(id, feel) {
    const s = this.get(id), was = this.cover?.kind || 'two', on = this.cover?.on;
    if (this.held || this.def.vista || !this.actors.size) return this.frame(id, false, s ? 1 : 1.12);
    const c = choose(this, s, feel);
    if (c.kind !== 'two') {
      if (c.on === on && was === c.kind && c.held) return;
      const v = single(this, c.on, c);
      if (v) {
        this.framed = c.on; this.st.zoom = [0.3, Math.max(v.size * 3, 4)];
        this.st.look(v, true); this.st.post?.cut(); this.push = v.size * (1 - COVER.pushFrac); this.st.follow = 0.25; this.st.look({ size: this.push });
        return;
      }
      c.kind = 'two'; c.on = null;
    }
    this.frame(id, false, s ? 1 : 1.12);
  }
  frame(id, snap, tight = 1) {
    if (this.uncover()) snap = true;
    if (this.held) return this.cam(this.held, snap);
    if (this.def.vista || !this.actors.size) return this.wide(snap);
    const k = this.kit, list = [...this.actors.values()];
    const pos = a => (a.to ? a.to.v : a.pos);
    let x = 0, z = 0, y = 0;
    const eye = a => (a.kind === 'person' ? (a.poseName === 'lie' ? 0.35 : a.poseName === 'sit' || a.poseName === 'grief' ? a.height * 0.62 : a.poseName === 'sitground' || a.poseName === 'kneel' ? 0.75 : a.height * 0.8) : a.kind === 'kids' ? 0.6 : a.height * 0.75);
    for (const a of list) { const p = pos(a); x += p.x; z += p.z; y += p.y + eye(a); }
    x /= list.length; z /= list.length; y /= list.length;
    const s = this.get(id);
    if (s && s !== this.framed) { this.lines++; this.framed = s; }
    if (this.lines >= T.shotLines) { this.lines = 0; this.shot++; }
    const angle = [0, 0.28, -0.26, 0.12][this.shot % 4] * (k.swing ?? 1), yaw = this.yaw + angle, c = Math.cos(yaw), sn = Math.sin(yaw);
    const close = s && this.shot % 4 === 3 && list.length > 1 && !k.noClose;
    if (s) { const w = close ? 0.65 : this.tall ? 0.6 : list.length > 3 ? 0.15 : 0.25, p = pos(s); x += (p.x - x) * w; z += (p.z - z) * w; y += (p.y + eye(s) - y) * w * 0.5; }
    let spread = 0, rise = 0, top = -1e9, deep = 0;
    const crown = a => eye(a) + (a.kind === 'person' ? a.height * 0.22 : a.kind === 'kids' ? 0.5 : a.height * 0.4);
    for (const a of list) {
      const p = pos(a), near = (p.x - x) * sn + (p.z - z) * c;
      spread = Math.max(spread, Math.abs((p.x - x) * c - (p.z - z) * sn) + (a.kind === 'kids' ? 1.2 : a.poseName === 'lie' ? 0.8 : 0) + Math.max(0, near) * 0.4);
      rise = Math.max(rise, Math.abs(p.y + eye(a) - y)); top = Math.max(top, p.y + crown(a)); deep = Math.max(deep, near);
    }
    const asp = this.st.w / this.st.h, base = T.shotSizeM * (k.shotK || 1);
    let size = Math.max(base * tight, (spread + 0.75) / Math.min(asp, 1.9), rise + 0.8) * (close ? 0.78 : 1);
    if (this.tall) size = Math.max(base * 1.5, Math.min(spread + 0.6, 1.5) / asp) * tight;
    if (close && s) top = pos(s).y + crown(s);
    // keep every head below the top of the frame, allowing for the lift above the dialogue
    const room = 0.62 - Math.min(0.2, deep * 0.08);
    if (top - y > size * (room - 0.1)) size = Math.max(size, Math.min(size * 1.35, (top - y) / (room - 0.1)));
    const cy = Math.max(y - size * 0.1, top - size * room);
    const low = list.some(a => a.poseName === 'lie');
    const pitch = (k.pitch ?? T.shotPitchDeg * RAD) + (this.tall ? 0.08 : 0) + (low ? 0.22 : 0);
    this.st.zoom = [0.7, Math.max(size * 2, 4)];
    this.st.look({ x, y: cy, z, size, yaw, pitch }, snap);
  }
  release() {
    if (!this.auto) return;
    const st = this.st; this.auto = false; this.uncover(); st.follow = T.camFollowPerS;
    st.cam.yaw += st.drift.yaw; st.goal.yaw += st.drift.yaw; st.drift.yaw = st.drift.size = 0;
  }
  resumeCam() { this.auto = true; this.st.follow = T.storyFollowPerS; this.frame(null); }

  update(dt) {
    if (!this.ready) return;
    this.time += dt;
    for (const f of this.kit.ticks) f(dt, this.time);
    for (const a of this.actors.values()) a.update(dt);
    for (const a of this.leaving) a.update(dt);
    this.skip = !this.skip;
    for (let i = 0; i < this.extras.length; i++) if ((i & 1) === +this.skip) this.extras[i].update(dt * 2);
    if (this.pops?.length) this.pops = this.pops.filter(p => { p.t = Math.min(1, p.t + dt / T.popS); const e = 1 - (1 - p.t) ** 3; p.o.scale.setScalar(p.s * (0.6 + 0.4 * e)); return p.t < 1; });
    if (this.auto && this.st.opts.motion > 0.3 && !this.st.fixed) {
      const D = this.st.drift, amp = T.driftRad * (this.def.vista ? 2.5 : 1);
      D.yaw = damp(D.yaw, Math.sin(this.time * 0.11) * amp, 2, dt); D.size = damp(D.size, Math.sin(this.time * 0.07) * 0.04, 2, dt);
    }
  }
  dispose() { this.dead = true; this.ready = false; this.clearCast(); for (const a of this.extras) a.dispose(); this.extras = []; this.kit?.dispose(); this.baked?.dispose(); }
}
const _h = new THREE.Vector3();

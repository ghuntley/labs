// A living scene: one set, its cast, a few bystanders and the camera that covers them.
import * as THREE from 'three';
import { Kit, loadSurfaces } from './kit.js';
import { SETS } from './sets.js';
import { MOODS } from './stage.js';
import { Actor, loadActors, MACHINES, CREATURES } from './actors.js';
import { CAST } from './cast.js';
import { loadModels } from './models.js';
import { dress, loadDecals } from './dress.js';
import { rng, hash, clamp, damp, TAU } from '../util.js';
import { T } from '../../core/tuning.js';

export const loadScenery = () => Promise.all([loadModels('pieces', 'world', 'craft', 'props'), loadSurfaces([]), loadActors(), loadDecals()]);

/** Where each of n actors stands, left to right: [right, back] in metres as the camera sees it.
 * A shallow arc open to the camera, so that nobody hides behind anybody else. */
export function formation(n, k = 1) {
  if (n === 1) return [[-0.5, 0]];
  if (n === 2) return [[-0.85 * k, -0.1], [0.85 * k, 0.15]];
  if (n === 3) return [[-1.0 * k, -0.1], [0.05, 0.8], [1.05 * k, 0.1]];
  const gap = (n === 4 ? 0.9 : n === 5 ? 0.8 : 0.72) * k, out = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1) * 2 - 1;
    // staggered in depth, with the middle of the group set back
    out.push([u * gap * (n - 1) / 2, (1 - u * u) * 0.7 + (i % 2 ? 0.55 : 0)]);
  }
  return out;
}
const RAD = Math.PI / 180;

export function parseSet(id) { const [name, ...flags] = String(id).split('+'); const o = {}; for (const f of flags) { const [k, v] = f.split('='); o[k] = v ?? true; } return { name: SETS[name] ? name : 'lounge', o }; }

export class Diorama {
  constructor(stage, id) {
    this.st = stage; this.id = id; const { name, o } = parseSet(id);
    this.def = SETS[name]; this.name = name; this.o = o; this.actors = new Map(); this.extras = []; this.leaving = []; this.time = 0; this.props = [];
    this.shot = 0; this.auto = true; this.lines = 0;
  }
  async init() {
    const k = this.kit = new Kit(), d = this.def, o = this.o, st = this.st;
    k.detail = st.q.detail; k.q = st.q;
    const indoor = ['room', 'hall', 'castle'].includes(d.mood);
    const mood = this.mood = o.mood || (o.night && !indoor ? 'night' : o.fire ? 'fire' : o.burnt ? 'ash' : o.snow ? 'winter' : d.mood);
    k.mood = mood; k.dark = ['night', 'winter', 'city', 'storm'].includes(mood);
    d.build(k, o);
    const w = o.weather || (o.snow ? 'snow' : o.fire ? 'embers' : o.burnt ? 'ash' : k.weather ?? d.weather);
    k.beforeBuild = () => {
      const [cx, cz] = k.stage || [0, 0], yaw = k.yaw ?? Math.PI / 4, keep = (k.crowdAt || []).map(([x, z]) => [x, z, 0.9]);
      if (k.door) keep.push([...k.door, 1.5]);
      if (k.beast) keep.push([cx + k.beast[0] * Math.cos(yaw) - k.beast[1] * Math.sin(yaw), cz - k.beast[0] * Math.sin(yaw) - k.beast[1] * Math.cos(yaw), 2.5]);
      if (k.dance) { const [x0, z0, x1, z1] = k.dance; keep.push([(x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2]); }
      for (const f of k.fires) keep.push([f.x, f.z, 0.8]);
      this.place = dress(k, { name: this.name, theme: k.theme, at: [cx, cz], r: Math.min(d.r, 14), yaw, open: !!d.open, clear: 2.8 * (k.spacing || 1), keep,
        wet: /rain/.test(w || ''), snow: !!o.snow, burnt: !!o.burnt, fire: !!o.fire, amount: d.vista ? 0 : st.q.clutter ?? 1 });
    };
    await k.build();
    if (this.dead) { k.dispose(); return this; }
    st.world.add(k.root);
    this.centre = k.stage || [0, 0]; this.yaw = k.yaw ?? Math.PI / 4;
    const own = !(o.mood || o.night || o.fire || o.burnt || o.snow), M = MOODS[mood] || MOODS.day;
    const over = { open: !!d.open, ...(d.sky || {}), ...(own ? d.over || {} : {}), ...(k.over || {}), ...(o.snow ? { aurora: 0.6 } : {}), seed: (hash(this.name) % 100) / 100 };
    // key light from the side of the view, and the visible sun somewhere in frame
    const deg = this.yaw / RAD;
    if (!over.sun) over.sun = [deg + (k.sunSide ?? (mood === 'dawn' ? -75 : 80)), Math.min(M.sun[1], 52)];
    over.sunAt = [deg + 180 + (k.sunOff ?? 14), k.sunEl ?? 5];
    await st.setMood(mood, over);
    if (this.dead) return this;
    const r = d.r;
    this.ground = (x, z) => (k.height ? Math.max(-1, k.height(x, z)) : 0);
    const [cx, cz] = this.centre, f = k.fog || d.fog || (d.open ? [r * 2.2, 210] : [r * 1.2, r * 4]);
    st.setExtent(r, { shadow: d.vista ? r * 1.3 : Math.min(r * 1.2, 15), shadowAt: this.at(0, d.vista ? 0 : 5), fog0: f[0], fog1: f[1], depth: k.deep ?? -8, dens: k.dens ?? (d.open ? 0.015 : 0.05), bounds: r * 0.7, center: [cx, cz], fov: T.storyFovDeg, reach: 260, follow: T.storyFollowPerS, dofK: 3.2, place: this.place, indoors: !d.open, haze: d.vista ? 0.5 : 1 });
    const lamps = k.lamps.slice();
    // a soft key on the cast keeps faces readable in dark places
    if (k.key !== false && !d.vista) { const [lx, lz] = this.at(1.6, -2.6), dark = k.dark || indoor || ['cave', 'club'].includes(mood); lamps.unshift({ x: lx, y: 3.2, z: lz, c: k.key || (k.dark ? '#b8c8ff' : '#ffe0c0'), i: k.keyI ?? (dark ? 9 : 4), d: 9, pin: true }); }
    st.setLamps(lamps);
    for (const f of k.fires) st.fx.flame(f.x, f.y, f.z, f.s);
    k.fx?.(st.fx);
    if (w) for (const x of w.split(',')) st.weather(x);
    if (d.crowd && !o.empty && !o.burnt && !o.fire) this.populate(Math.round((o.crowd ? +o.crowd : k.crowdN || 8) * st.q.crowd));
    return this;
  }
  /** World position from offsets right of and behind the stage centre. */
  at(right, back) { const [cx, cz] = this.centre, c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [cx + right * c - back * s, cz - right * s - back * c]; }

  populate(n) {
    const r = rng(hash(this.id)), k = this.kit, [cx, cz] = this.centre, R = k.crowdR || Math.min(this.def.r * 0.6, 8);
    for (let i = 0; i < n; i++) {
      const a = new Actor(this.def.crowd[i % this.def.crowd.length], { lo: true, shadow: this.st.q.detail > 0, clip: this.def.dance && i % 3 ? 'dance' : r.pick(i % 2 ? ['chat', 'talk', 'explain', 'quiet'] : ['idle2', 'fold', 'behind', 'clasp', 'akimbo', 'ponder']) });
      // bystanders gather in pairs behind the cast
      const g = i >> 1, groups = Math.max(1, Math.ceil(n / 2)), u = (g + 0.5) / groups * 2 - 1;
      const [gx, gz] = k.crowdAt?.[g % k.crowdAt.length] || this.at(u * R * 1.1 + r.r(-0.6, 0.6) + Math.sign(u) * 1.2, R * r.r(0.55, 1.0));
      let x = gx + (i % 2 ? 0.45 : -0.45), z = gz + (i % 2 ? -0.35 : 0.35);
      if (k.dance) { const [x0, z0, x1, z1] = k.dance; x = r.r(x0, x1); z = r.r(z0, z1); }
      else if (Math.hypot(x - cx, z - cz) < 3.5) { x += (x - cx) * 0.6; z += (z - cz) * 0.6; }
      if (k.room) { x = Math.max(x, -k.room.w / 2 + 0.8); z = Math.max(z, -k.room.d / 2 + 0.8); }
      if (k.inside) [x, z] = k.inside(x, z);
      a.place(x, z, this.def.dance ? r() * TAU : Math.atan2(gx - x, gz - z), this.ground(x, z));
      k.root.add(a.root); this.extras.push(a);
    }
  }
  mark(i, n = 2) { const F = formation(Math.max(n, i + 1), this.kit.spacing || 1); return this.at(...F[i]); }
  /** Offset of a world point to the right of the stage centre. */
  across(p) { const [cx, cz] = this.centre; return (p.x - cx) * Math.cos(this.yaw) - (p.z - cz) * Math.sin(this.yaw); }
  /** Spread the cast across the stage again after someone arrives or leaves. Returns where each will stand. */
  arrange(fresh = [], walk = false) {
    const goal = a => (a.path.length ? a.path[a.path.length - 1] : a.pos);
    const list = [...this.actors.values()].filter(a => !a.long && !a.fixed);
    if (list.some(a => a.lock)) { // someone cannot move: newcomers take the nearest free side
      for (const a of fresh) { if (a.long) continue; const r = Math.max(0, ...list.filter(b => b !== a).map(b => this.across(goal(b)))); const [x, z] = this.at(r + 1.1, 0.6); a.spot = { x, z }; if (!walk) a.place(x, z); }
      return;
    }
    const old = list.filter(a => !fresh.includes(a)).sort((a, b) => this.across(goal(a)) - this.across(goal(b)));
    const add = list.filter(a => fresh.includes(a));
    // newcomers join on the right, or on the left when the right is crowded
    let order = [...old, ...add];
    if (old.length >= 3 && add.length === 1) order = [add[0], ...old];
    const F = formation(order.length, this.kit.spacing || 1);
    order.forEach((a, i) => {
      const [x, z] = this.at(...F[i]); a.spot = { x, z };
      const g = goal(a), d = Math.hypot(g.x - x, g.z - z);
      if (fresh.includes(a)) { if (!walk) { a.place(x, z); this.settle(a, order.length, true); } return; }
      if (d < 0.35) { a.spot = { x: g.x, z: g.z }; return; }
      if (!walk) { a.place(x, z); this.settle(a, order.length, true); return; }
      a.go({ x, z }, a.kind === 'drone' ? 2.5 : 1.6).then(() => { if (this.actors.get(a.id) === a && !a.lock) { this.settle(a, order.length); if (this.last) this.speak(this.talker); } });
    });
  }
  /** Turn so that a fall lands clear of the others. */
  brace(a, forward) { const r = this.across(a.pos) < 0 ? -1 : 1, s = forward ? r : -r; const [x, z] = this.at(this.across(a.pos) + s * 3, -0.8); a.face(x, z); }
  settle(a, n, snap) { if (n === 1) this.turn(a, ...this.at(1.5, 0.3), snap, 0.9); else this.turn(a, ...this.at(0, 0.6), snap, 0.6); }
  /** Turn toward a point, cheated a little toward the camera as on a stage. */
  turn(a, x, z, snap, cheat = 0.6) {
    let dx = x - a.pos.x, dz = z - a.pos.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    a.face(a.pos.x + dx + Math.sin(this.yaw) * cheat, a.pos.z + dz + Math.cos(this.yaw) * cheat, snap);
  }
  /** cast: [{ id, key, at, clip, hold }] */
  add(id, key, i = this.actors.size, o = {}) {
    if (this.actors.has(id)) this.remove(id);
    if (!CAST[key] && !MACHINES[key] && !CREATURES[key] && !o.model) key = 'student';
    const a = new Actor(key, { clip: o.clip, hold: o.hold, ground: this.ground, s: o.s ?? CREATURES[key], tint: o.tint, blob: true });
    const n = o.n || Math.max(2, i + 1);
    let [x, z] = o.pos || this.mark(o.at ?? i, n);
    if (!o.pos && a.kind === 'beast' && a.long) [x, z] = this.at(...(this.kit.beast || [3.2, 3.5]));
    a.fixed = !!o.pos;
    a.place(x, z, 0, this.ground(x, z));
    this.settle(a, n, true);
    a.id = id; this.kit.root.add(a.root); this.actors.set(id, a);
    return a;
  }
  remove(id) { const a = this.actors.get(id); if (a) { a.dispose(); this.actors.delete(id); if (this.last === a) this.last = null; if (this.prev === a) this.prev = null; if (this.framed === a) this.framed = null; } }
  clearCast() { for (const id of [...this.actors.keys()]) this.remove(id); for (const a of this.leaving) a.dispose(); this.leaving = []; }
  /** Where someone comes from or goes to. */
  wing(side) { return this.kit.door || this.at(side * 3.5, 3); }
  /** Walk off the stage and vanish. */
  leave(id) {
    const a = this.actors.get(id); if (!a) return;
    if (a.lock || a.once === 'hold' || a.long || a.gone) return this.remove(id);
    this.actors.delete(id); if (this.last === a) this.last = null; if (this.prev === a) this.prev = null; if (this.framed === a) this.framed = null;
    a.talk(false); a.lookAt(null);
    const [cx, cz] = this.centre, side = (a.pos.x - cx) * Math.cos(this.yaw) - (a.pos.z - cz) * Math.sin(this.yaw) < 0 ? -1 : 1, [x, z] = this.kit.door || this.at(side * 6.5, 2.5);
    this.leaving.push(a);
    a.go({ x, z }, a.kind === 'drone' ? 4 : 2.3).then(() => { const i = this.leaving.indexOf(a); if (i >= 0) { this.leaving.splice(i, 1); a.dispose(); } });
  }
  /** Everyone in the background goes down on both knees, or rises. */
  bow(on) { for (const a of this.extras) { a.was ||= a.idle; a.play(on ? 'kneel2' : a.was, 0.6); } }
  get(id) { return this.actors.get(id); }

  /** Everyone attends to the speaker. */
  speak(id) {
    const s = this.actors.get(id), free = a => !a.lock && !a.path.length; this.talker = s ? id : null;
    for (const a of this.actors.values()) {
      a.talk(a === s);
      if (s && a !== s) { a.lookAt(s.head(new THREE.Vector3())); if (free(a)) this.turn(a, s.pos.x, s.pos.z); }
      else a.lookAt(null);
    }
    if (s) {
      let best = null, bd = 1e9; for (const a of this.actors.values()) if (a !== s) { const d = a.pos.distanceTo(s.pos) - (a === this.last ? 4 : 0) - (a === this.prev ? 2 : 0); if (d < bd) { bd = d; best = a; } }
      if (best) { if (free(s)) this.turn(s, best.pos.x, best.pos.z); s.lookAt(best.head(new THREE.Vector3())); }
      if (s !== this.last) { this.prev = this.last; this.last = s; }
    }
  }

  // ------------------------------------------------------------------ camera
  get tall() { return this.st.w < this.st.h; }
  wide(snap) {
    const r = this.def.r, k = this.kit, v = this.def.vista, w = k.wide || {};
    this.st.zoom = [1.2, Math.max(r * 1.4, 10)];
    const [x, z] = w.at || this.at(0, v ? 0 : 2.5);
    const size = (w.size || (v ? Math.max(6, this.st.fit(r) * 0.8) : clamp(r * 0.36, 3.6, 6.5))) * (this.tall ? (v ? 1.7 : 1.4) : 1);
    this.st.look({ x, y: w.y ?? (v ? 2 : 1.6), z, size, yaw: this.yaw + (w.yaw || 0), pitch: w.pitch ?? 0.3 }, snap);
  }
  /** Cover the conversation. Every few lines the camera finds a new angle. */
  frame(id, snap, tight = 1) {
    if (this.def.vista || !this.actors.size) return this.wide(snap);
    const k = this.kit, list = [...this.actors.values()].filter(a => !a.long || a.id === id || this.actors.size <= 3);
    if (!list.length) list.push(...this.actors.values());
    const pos = a => (a.path.length ? a.path[a.path.length - 1] : a.pos);
    let x = 0, z = 0; for (const a of list) { x += pos(a).x; z += pos(a).z; }
    x /= list.length; z /= list.length;
    const s = this.actors.get(id), c = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    let spread = 0, top = 0;
    if (s && s !== this.framed) { this.lines++; this.framed = s; }
    if (this.lines >= T.shotLines) { this.lines = 0; this.shot++; }
    const angle = [0, 0.32, -0.3, 0.14][this.shot % 4] * (k.swing ?? 1);
    const close = s && this.shot % 4 === 3 && list.length > 1;
    if (s) { const w = close ? 0.6 : this.tall && list.length > 2 ? 0.7 : list.length > 3 ? 0.12 : 0.25, p = pos(s); x += (p.x - x) * w; z += (p.z - z) * w; }
    for (const a of list) { const p = pos(a); spread = Math.max(spread, Math.abs((p.x - x) * c - (p.z - z) * sn)); top = Math.max(top, a.kind === 'drone' ? a.hover + 0.3 : a.height); }
    const asp = this.st.w / this.st.h;
    let size = Math.max(T.shotSizeM * (k.shotK || 1) * tight, (spread + 0.7) / Math.min(asp, 1.8)) * (close ? 0.8 : 1);
    if (this.tall) size = Math.max(T.shotSizeM * 1.6, Math.min(spread + 0.7, 2.2) / asp) * tight;
    const down = list.some(a => a.once === 'hold'), gy = this.ground(x, z);
    if (down) size = Math.max(size, 2.1);
    const pitch = (k.pitch ?? (this.def.open ? T.shotPitchOutDeg : T.shotPitchDeg) * RAD) + (this.tall ? 0.1 : 0) + (down ? 0.2 : 0);
    this.st.zoom = [1.2, Math.max(this.def.r * 1.4, 10)];
    this.st.look({ x, y: gy + (down ? 0.95 : clamp(top * 0.62, 0.95, 1.3)), z, size, yaw: this.yaw + angle, pitch }, snap);
  }
  /** The player has taken the camera. */
  release() {
    if (!this.auto) return;
    const st = this.st; this.auto = false; st.follow = T.camFollowPerS;
    st.cam.yaw += st.drift.yaw; st.goal.yaw += st.drift.yaw;
    st.drift.yaw = st.drift.size = 0;
  }
  resumeCam() { this.auto = true; this.st.follow = T.storyFollowPerS; this.frame(null); }

  update(dt) {
    this.time += dt;
    for (const f of this.kit.ticks) f(dt, this.time);
    for (const a of this.actors.values()) a.update(dt);
    for (const a of this.leaving) a.update(dt);
    this.skip = !this.skip; // bystanders animate at half rate
    for (let i = 0; i < this.extras.length; i++) if ((i & 1) === +this.skip) this.extras[i].update(dt * 2);
    if (this.auto && this.st.opts.motion > 0.3 && !this.st.fixed) {
      const D = this.st.drift, amp = T.driftRad * (this.def.vista ? 2.5 : 1);
      D.yaw = damp(D.yaw, Math.sin(this.time * 0.11) * amp, 2, dt); D.size = damp(D.size, Math.sin(this.time * 0.07) * 0.04, 2, dt);
    }
  }
  dispose() { this.dead = true; this.clearCast(); for (const a of this.extras) a.dispose(); this.extras = []; this.kit?.dispose(); }
}

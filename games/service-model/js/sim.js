// The simulation: one chapter being played. No rendering, no DOM.
import { T, F } from './tuning.js';
import { clamp, lerp, approach, damp, turn, wrapA, yawTo, dist2, rng } from './util.js';
import { lines as parse } from './story/dsl.js';
import { CAST, VOICES } from './story/cast.js';
import { lineKey } from './story/script.js';
import { smoothPath } from './world/build.js';
import { ACTS, actOf, perform } from './act.js';

export const noInput = () => ({ x: 0, y: 0, cam: 0, run: false, use: false, useP: false, dodgeP: false, scanP: false, pick: -1, skip: false, emote: -1 });
const FULL = new Set(['sitg', 'sitc', 'slouch', 'lie', 'curl', 'kneel', 'lopsided', 'stomp', 'climb', 'caper', 'still', 'ready', 'tpose', 'ride']);
// Poses that still leave someone free to turn toward a speaker.
const LOOSE = new Set(['caper', 'ready', 'lopsided', 'kneel']);
const rooted = a => a.avert || (FULL.has(a.pose) && !LOOSE.has(a.pose)) || !!a.clip || a.pose === 'held' || a.pose === 'grab';
export const canTurn = a => !a.K.fixed && !a.on && !a.ride && !rooted(a);
const CLIPS = new Set(['sit', 'crouch', 'work', 'talk', 'stun', 'guard', 'gun', 'die', 'knock', 'getup', 'float', 'shield', 'castHold', 'umb', 'aim', 'idle2', 'idle3', 'throw', 'slash', 'kick', 'heavy', 'bash', 'hit']);

export function makeActor(id, kind, o = {}) {
  const K = CAST[kind]; if (!K) throw new Error('unknown cast ' + kind);
  return { id, kind, K, name: o.name || K.name, x: 0, y: 0, z: 0, yaw: 0, speed: 0, r: K.r ?? 0.35, h: K.h ?? 1.8, hidden: false, pose: null, clip: null, clipT: 0, gesture: null, gT: 0,
    wear: K.wear ? [...K.wear] : [], hold: K.hold || null, st: { ...(K.st || {}) }, goal: null, path: null, mode: 'idle', look: null, lift: 0, on: null, talkT: 0, solid: K.solid ?? true, alpha: 1, ...o };
}

// Push a point out of a vehicle's footprint. Returns [dx, dz] or null.
function hullPush(a, x, z, pad) {
  const [hw, z0, z1] = a.K.hull, c = Math.cos(a.yaw), s = Math.sin(a.yaw), dx = x - a.x, dz = z - a.z;
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  const ox = hw + pad - Math.abs(lx), oz = Math.min(lz - (z0 - pad), z1 + pad - lz);
  if (ox <= 0 || oz <= 0) return null;
  const px = ox < oz ? (lx < 0 ? -ox : ox) : 0, pz = ox < oz ? 0 : (lz - (z0 - pad) < z1 + pad - lz ? -oz : oz);
  return [px * c + pz * s, -px * s + pz * c];
}

export class Game {
  constructor(ch, world, o = {}) {
    this.ch = ch; this.W = world; this.G = world.G; this.o = o; this.idx = o.idx || 0;
    this.r = rng(o.seed || 7); this.time = 0; this.events = [];
    this.score = 0; this.max = 0; this.earned = 0; this.stats = { perfect: 0, good: 0, miss: 0, right: 0, wrong: 0, hits: 0, dodges: 0, fails: 0, records: 0, jobs: 0, tasks: 0 };
    this.actors = new Map(); this.groups = {}; this.hazards = []; this.items = []; this.barks = []; this.barkQ = []; this.dlg = null; this.ask = null; this.chore = null; this.card = null; this.shot = null;
    this.look = ch.look || world.look; this.music = ch.music || world.music; this.amb = ch.amb || world.amb; this.weather = ch.weather;
    this.stop = 0; this.slow = 0; this.done = false; this.fadeT = 0; this.timers = []; this.streak = 0; this.streakT = 0; this.found = o.found || 0; this.stepT = 0; this.fails = 0;
    this.assist = o.assist || 0; this.peers = new Map();
    for (const [k, g] of Object.entries(world.groups)) { this.groups[k] = g.on; this.G.toggle(k, g.on); }
    const p = this.p = makeActor('me', 'valet', { wear: [...(ch.wear || [])], vx: 0, vz: 0, hp: T.maxHp, mercy: 0, dodgeT: 0, dodgeCd: 0, buf: 0, useBuf: 0, scanCd: 0, stunCd: 0, scanT: 0, hurtT: 9, idleT: 0, carry: null, kx: 0, kz: 0, kT: 0, ride: null, solid: false });
    if (ch.grime) p.grime = ch.grime;
    this.place(p, ch.start);
    for (const [id, c] of Object.entries(ch.cast || {})) { const [kind, at, ex = {}] = Array.isArray(c) ? c : [c, ch.start]; this.spawn(id, kind, at, ex); }
    if (!ch.noExtras) world.extras.forEach((e, i) => { if (e.only && !e.only.includes(ch.id)) return; if (e.not?.includes(ch.id)) return; const { kind, x, z, ...ex } = e; const a = this.spawn('x' + i, kind, [x, z, e.yaw], ex); a.extra = true; a.home = [x, z]; });
    this.records = ch.rec.map((r, i) => ({ ...r, i, ...this.at(r.at), got: !!(this.found & (1 << i)) }));
    this.jobs = world.jobs.slice(0, 8).map((j, i) => ({ ...j, i, y: this.G.height(j.x, j.z), cool: 0 }));
    for (const c of ch.setup ? String(ch.setup).split(';') : []) this.cmd(c, true);
    this.si = -1; this.S = null;
    const from = Math.min(o.from || 0, ch.steps.length - 1);
    if (from > 0) { this.score = o.score || 0; this.resumed = true; for (let i = 0; i < from; i++) this.skipStep(ch.steps[i]); this.si = from - 1; this.events.length = 0; for (const a of this.actors.values()) if (a.mode === 'follow') this.beside(a); }
    this.next();
  }
  emit(type, d = {}) { this.events.push({ type, ...d }); }

  // ------------------------------------------------------------ places
  at(ref) {
    if (ref == null) return { x: this.p.x, y: this.p.y, z: this.p.z, yaw: this.p.yaw };
    if (Array.isArray(ref)) return { x: ref[0], z: ref[1], yaw: ref[2] || 0, y: ref[3] ?? this.G.height(ref[0], ref[1]) };
    if (typeof ref === 'object') return ref;
    if (ref[0] === '@') { const a = this.who(ref.slice(1)); return a ? { x: a.x, y: a.y, z: a.z, yaw: a.yaw, actor: a } : this.at(null); }
    let s = this.W.spots[ref];
    if (!s) {
      const m = /^([\w@]+)([+-]+[\d.]+),([+-]?[\d.]+)(?:,([-\d.]+))?$/.exec(ref); // offset from a spot: "door+2,-1"
      if (m) { const b = this.at(m[1]); const x = b.x + +m[2].replace("+-", "-"), z = b.z + +m[3]; return { x, z, yaw: m[4] !== undefined ? +m[4] * Math.PI / 180 : b.yaw, y: this.G.height(x, z) }; }
      const n = ref.split(',');
      if (n.length >= 2 && !isNaN(+n[0])) return this.at([+n[0], +n[1], (+n[2] || 0) * Math.PI / 180, n[3] !== undefined ? +n[3] : undefined]);
      throw new Error(`${this.ch.id}: no spot "${ref}" in ${this.W.id}`);
    }
    return s;
  }
  who(id) { return id === 'me' || id === 'C' ? this.p : this.actors.get(id); }
  place(a, ref) { const s = this.at(ref); a.x = s.x; a.z = s.z; a.y = s.y; a.yaw = s.yaw || 0; a.goal = null; a.restYaw = undefined; a.path = null; a.speed = 0; if (a === this.p) { a.vx = a.vz = 0; } }
  beside(a, i = 0) { const p = this.p, ang = p.yaw + 2.4 + i; const [x, z] = this.G.free(p.x + Math.sin(ang) * 1.8, p.z + Math.cos(ang) * 1.8); a.x = x; a.z = z; a.y = this.G.height(x, z); a.yaw = p.yaw; a.path = null; a.goal = null; }
  spawn(id, kind, at, ex = {}) {
    const { pose, clip, follow, on, lift, wear, ...rest } = ex;
    const a = makeActor(id, kind, rest); if (wear) a.wear = [...wear];
    a.st = { ...(a.K.st || {}), ...(ex.st || {}) };
    this.actors.set(id, a);
    if (at === 'me') this.beside(a); else this.place(a, at);
    if (pose) this.setPose(a, pose); if (clip) a.clip = clip; if (follow) a.mode = 'follow'; if (lift) a.lift = lift; if (on) a.on = on;
    if (ex.wander) { a.mode = 'wander'; a.home = [a.x, a.z]; }
    if (ex.route) { a.mode = 'route'; a.route = this.route(ex.route); a.ri = ex.start || 0; }
    return a;
  }
  route(r) { const pts = typeof r === 'string' ? this.W.paths[r] : r; if (!pts) throw new Error(`${this.ch.id}: no path ${r}`); return pts.map(q => { const s = this.at(q); return [s.x, s.z]; }); }
  setPose(a, pose) {
    if (!pose || pose === 'none' || pose === '-') { a.pose = null; a.clip = null; return; }
    if (CLIPS.has(pose)) { a.clip = pose; a.clipT = 0; a.pose = null; } else { a.pose = pose; a.clip = null; }
  }

  // ------------------------------------------------------------ commands
  cmd(c, instant = false) {
    const [op, a, b, d, e] = c.trim().split(/\s+/), rest = c.trim().slice(op.length).trim(), A = this.who(a);
    const need = () => { if (!A) throw new Error(`${this.ch.id}: no actor "${a}" in "${c}"`); return A; };
    switch (op) {
      case 'tp': this.place(need(), b); if (d !== undefined) A.yaw = +d * Math.PI / 180; if (A === this.p) { for (const f of this.actors.values()) if (f.mode === 'follow') this.beside(f); if (!instant) this.emit('warp'); } break;
      case 'walk': case 'run': case 'rush': {
        need(); const s = this.at(b); A.hidden = false;
        if (A.mode === 'follow' || A.mode === 'wander') A.mode = 'idle';
        if (FULL.has(A.pose) || A.clip) this.setPose(A, null);
        if (instant) { this.place(A, b); break; }
        this.walkTo(A, s.x, s.z, +d || (op === 'walk' ? (A.K.mps || 1.8) : op === 'run' ? 5 : 10), s.yaw, e === 'free' || d === 'free');
        break;
      }
      case 'exit': need(); if (instant) { A.hidden = true; break; } { const s = this.at(b); A.mode = 'idle'; this.setPose(A, null); this.walkTo(A, s.x, s.z, +d || 2.5); A.goal.exit = true; } break;
      case 'show': need().hidden = false; if (b) { this.place(A, b); if (b.startsWith('@me')) { [A.x, A.z] = this.G.free(A.x, A.z, 0.6); A.y = this.G.height(A.x, A.z); } } break;
      case 'hide': for (const id of c.trim().split(/\s+/).slice(1)) { const q = this.who(id); if (!q) throw new Error(`${this.ch.id}: no actor ${id}`); q.hidden = true; q.mode = 'idle'; } break;
      case 'spawn': this.spawn(a, b, d, e ? { pose: e } : {}); break;
      case 'pose': this.setPose(need(), b); break;
      case 'act': if (!instant) { need().gesture = b; A.gT = +d || 1.6; } break;
      case 'face': { const s = this.at(b === 'me' ? this.p : this.who(b) ? '@' + b : b); need().yaw = yawTo(A.x, A.z, s.x, s.z); A.faceTo = null; A.restYaw = undefined; break; }
      case 'turn': need().yaw = +b * Math.PI / 180; A.faceTo = null; A.restYaw = undefined; break;
      case 'with': // with who: the partner of this exchange; `with -` leaves the valet alone with a voice
        if (instant) break;
        this.partner = a === '-' ? null : need(); this.partnerAt = this.S; this.alone = a === '-'; if (this.alone) this.focus = null; break;
      case 'avert': need().avert = b !== '0'; if (A.avert) A.faceTo = null; break;
      case 'beat': break; // a pause inside a conversation, kept by advance()
      case 'cam': // cam target [degrees] [distance] [height] [aim] [fov]: hold a view until `cam -` or the talk ends
        if (instant) break;
        if (!a || a === '-') { this.camCue = null; break; }
        { const n = c.trim().split(/\s+/).slice(2).map(Number), q = this.at(A ? '@' + a : a); this.camCue = { actor: A || null, x: q.x, y: q.y, z: q.z, a: (q.yaw || 0) + (n[0] || 0) * Math.PI / 180, d: n[1] || 6, h: n[2] ?? 2, aim: n[3] ?? 1.5, fov: n[4] || 0.8 }; }
        break;
      case 'follow': need().mode = 'follow'; A.hidden = false; A.goal = null; this.setPose(A, null); if (instant || dist2(A, this.p) > T.companionWarpM) this.beside(A); break;
      case 'stay': need().mode = 'idle'; A.goal = null; A.path = null; break;
      case 'wander': need().mode = 'wander'; A.home = [A.x, A.z]; A.wander = +b || 6; break;
      case 'wear': need().wear = b && b !== '-' ? b.split(',') : []; break;
      case 'hold': need().hold = b === '-' ? null : b; if (A === this.p) A.carry = A.hold; break;
      case 'kind': { need(); const K = CAST[b]; if (!K) throw new Error('unknown cast ' + b); A.kind = b; A.K = K; A.wear = K.wear ? [...K.wear] : []; A.st = { ...(K.st || {}) }; A.r = K.r ?? 0.35; A.h = K.h ?? 1.8; break; }
      case 'name': if (A === this.p) { this.meName = rest.slice(a.length).trim(); break; } need().name = rest.slice(a.length).trim(); break;
      case 'set': need().st[b] = isNaN(+d) ? d : +d; break;
      case 'lift': need().lift = +b; break;
      case 'mount': need().on = b === '-' ? null : b; if (d) A.seat = +d; break;
      case 'alpha': need().alpha = +b; break;
      case 'grime': need().grime = [+b, +d || 0, 1]; break;
      case 'on': case 'off': if (!(a in this.groups)) throw new Error(`${this.ch.id}: no group ${a}`); this.groups[a] = op === 'on'; this.G.toggle(a, op === 'on'); break;
      case 'look': this.look = a; break;
      case 'music': this.music = a === '-' ? null : a; break;
      case 'amb': this.amb = a; break;
      case 'weather': this.weather = a === '-' ? '' : a; break;
      case 'sfx': if (!instant) this.emit('sfx', { k: a }); break;
      case 'fx': if (!instant) { const s = this.at(b === 'me' ? this.p : this.who(b) ? '@' + b : b); this.emit('fx', { k: a, x: s.x, y: s.y + (+d || 1), z: s.z, s: +e || 1 }); } break;
      case 'shake': if (!instant) this.emit('shake', { k: +a || 0.5 }); break;
      case 'flash': if (!instant) this.emit('flash', { k: +a || 0.6, c: b }); break;
      case 'fade': if (!instant) this.emit('fade'); break;
      case 'slow': if (!instant && F.slowMo) this.slow = +a || T.slowMoS; break;
      case 'toast': if (!instant) this.emit('toast', { text: rest }); break;
      case 'hint': if (!instant) this.emit('hint', { k: a }); break;
      case 'hurt': if (!instant) this.hurt(+a || 10, null, true); break;
      case 'heal': this.p.hp = T.maxHp; break;
      case 'crowd': { // crowd prefix:kind,kind n at radius [pose]
        const s = this.at(d), n = +b, R = +e || 5, pose = c.trim().split(/\s+/)[6], kind = a.split(':')[1], pre = a.split(':')[0], r = rng(n * 31 + pre.length);
        for (let i = 0; i < n; i++) { const ang = r() * 6.283, q = Math.sqrt(r()) * R; const [x, z] = this.G.free(s.x + Math.cos(ang) * q, s.z + Math.sin(ang) * q, 0.5); const k = kind.split(','); const m = this.spawn(pre + i, k[i % k.length], [x, z, r() * 6.283], pose === 'wander' ? { wander: R } : pose ? { pose } : {}); m.crowd = pre; }
        break;
      }
      case 'clear': for (const [id, m] of this.actors) if (m.crowd === a) this.actors.delete(id); break;
      case 'mob': for (const m of this.actors.values()) if (m.crowd === a) { if (b === 'face') m.yaw = yawTo(m.x, m.z, this.p.x, this.p.z); else if (b === 'wander' || b === 'panic') { this.setPose(m, null); m.mode = 'wander'; m.home = [m.x, m.z]; m.wander = +d || 8; m.mps = b === 'panic' ? 5 : 1.5; } else if (b === 'go') { const s = this.at(d); this.setPose(m, null); m.mode = 'idle'; const [x, z] = this.G.free(s.x + this.r.range(-4, 4), s.z + this.r.range(-4, 4)); if (instant) this.place(m, [x, z]); else this.walkTo(m, x, z, +e || 3); } else if (b === 'exit') { if (instant) m.hidden = true; else { const s = this.at(d); this.setPose(m, null); m.mode = 'idle'; this.walkTo(m, s.x, s.z, +e || 3); m.goal.exit = true; } } else { m.mode = 'idle'; m.goal = null; this.setPose(m, b); } } break;
      case 'item': { const s = this.at(b); this.items.push({ id: a, k: d || 'cube', x: s.x, y: s.y + (+e || 0), z: s.z, yaw: s.yaw }); break; }
      case 'unitem': this.items = this.items.filter(i => i.id !== a); break;
      default: throw new Error(`${this.ch.id}: unknown command "${c}"`);
    }
  }
  run(list, instant) { for (const c of list) this.cmd(c, instant); }

  walkTo(a, x, z, mps = 2, yaw, free) {
    a.goal = { x, z, mps, yaw, free };
    a.path = free || a.K.fly || a.K.big ? [[x, z]] : (this.G.path(a.x, a.z, x, z, { limit: 20000 }) || [[x, z]]);
    if (a.path.length && (a.path[a.path.length - 1][0] !== x || a.path[a.path.length - 1][1] !== z)) a.path.push([x, z]);
  }

  // ------------------------------------------------------------ steps
  // Where the valet would have stood to deal with someone.
  standoff(a, lead) {
    const p = this.p, d = dist2(a, p), H = a.K.hull, gap = H ? 1.2 : a.r + (lead ? 2.2 : 1.3);
    if (!H && a.mode === 'follow' && d < 6) return [p.x, p.z, yawTo(p.x, p.z, a.x, a.z)];
    const toward = d > 0.5 && d < 400 ? yawTo(a.x, a.z, p.x, p.z) : a.yaw;
    const first = lead ? toward : H ? a.yaw + (Math.sin(wrapA(toward - a.yaw)) < 0 ? -1.2 : 1.2) : a.yaw;
    const reach = ang => { if (!H) return gap; const r = ang - a.yaw, sx = Math.abs(Math.sin(r)), sz = Math.cos(r); return Math.min(H[0] / (sx || 1e-6), (sz > 0 ? H[2] : -H[1]) / (Math.abs(sz) || 1e-6)) + gap; };
    let best = null, score = -1e9;
    for (let i = 0; i < 16; i++) {
      const off = (i & 1 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8, ang = first + off, ux = Math.sin(ang), uz = Math.cos(ang);
      for (const k of [1, 1.6]) {
        const L = reach(ang) + (k - 1) * 1.6, x = a.x + ux * L, z = a.z + uz * L, y = this.G.height(x, z);
        if (this.G.blocked(x, z, 0.45) || Math.abs(y - a.y) > 1.5) continue;
        if (!H && this.G.clear(a.x, a.y + 1.5, a.z, x, y + 1.5, z, 0.1) < 1) continue;
        let v = -Math.abs(off) * 1.5 - (k - 1) + 3 * this.G.clear(x, y + 1.5, z, x + ux * 3.5, y + 2, z + uz * 3.5);
        for (const o of this.actors.values()) if (o !== a && !o.hidden && o.mode !== 'follow' && (o.K.hull ? hullPush(o, x, z, 0.6) : dist2(o, { x, z }) < o.r + 0.5)) v -= 4;
        if (v > score) { score = v; best = [x, z, ang + Math.PI]; }
        break;
      }
    }
    if (best) return best;
    const [x, z] = this.G.free(a.x, a.z); return [x, z, a.yaw || 0];
  }
  skipStep(s) {
    this.run(s.pre, true);
    const L = l => l && l.forEach(q => q.cmd && this.cmd(q.cmd, true));
    L(s.intro); L(s.bark);
    const end = (ref, lead) => { const q = this.at(ref), a = lead || q.actor; const [x, z, yaw] = a && a !== this.p ? this.standoff(a, !!lead) : [...this.G.free(q.x, q.z), q.yaw || 0]; this.p.x = x; this.p.z = z; this.p.y = this.G.height(x, z); this.p.yaw = wrapA(yaw); };
    switch (s.t) {
      case 'go': case 'use': end(s.at); break;
      case 'gather': for (const i of s.items) { L(i.say); this.run(i.post, true); } end(s.items[s.items.length - 1].at); break;
      case 'carry': end(s.to); break;
      case 'ask': L(s.q); L(s.opts[0].reply); this.run(s.opts[0].post, true); break;
      case 'follow': case 'ride': { const r = this.route(s.path), e = r[r.length - 1], a = this.who(s.who); if (a) { const b = r[r.length - 2] || [a.x, a.z]; a.hidden = false; this.place(a, [e[0], e[1], Math.atan2(e[0] - b[0], e[1] - b[1])]); } if (s.marks) for (const m of Object.values(s.marks)) { const c = Array.isArray(m) ? m[2] : m?.fx; if (c) this.run(c.split(';'), true); } if (s.drop) end(s.drop); else if (s.t === 'follow' && a) end(null, a); else end([e[0] + (s.t === 'ride' ? (s.off ?? 3) : 0), e[1]]); if (s.t === 'ride') (s.with || []).forEach((w, i) => { const q = this.who(w); if (!q) return; if (s.seat) { q.on = a.id; q.seat = i; this.seat(q, a, i); } else this.beside(q); }); if (s.keep && a) a.mode = 'follow'; break; }
      case 'flee': end(s.to); break;
    }
    L(s.say); this.run(s.post, true);
  }
  next() {
    for (;;) {
      this.si++; this.stepT = 0; this.fails = 0; this.hinted = false;
      if (this.si >= this.ch.steps.length) { this.S = null; if (this.o.voice && !this.o.quick && (this.barkQ.length || this.barks.length)) { this.closing = true; return; } this.finish(); return; }
      const s = this.ch.steps[this.si];
      this.S = { s, phase: 'main', t: 0 };
      this.run(s.pre);
      if (s.bark) this.queueBark(s.bark);
      if (s.t === 'bark' || s.t === 'fx') { this.run(s.post); continue; }
      this.emit('step', { i: this.si });
      if (s.intro) { this.S.phase = 'intro'; this.speak(s.intro, () => this.begin()); } else this.begin();
      return;
    }
  }
  begin() {
    const S = this.S, s = S.s; S.phase = 'main'; S.t = 0;
    const tgt = (ref, o = {}) => { const q = this.at(ref); return { x: q.x, y: q.y, z: q.z, actor: q.actor, ref, r: s.r, ...o }; };
    S.tg = [];
    switch (s.t) {
      case 'say': S.phase = 'say'; this.speak(s.say, () => this.complete(true)); break;
      case 'wait': break;
      case 'card': this.card = { title: s.title, sub: s.sub, t: 0, dur: s.dur || 3.2 }; this.emit('card'); break;
      case 'shot': { const q = this.at(s.at); this.shot = { x: q.x, y: q.y + (s.h ?? 2), z: q.z, t: 0, dur: s.s, d: s.d || 14, a: s.a ?? yawTo(q.x, q.z, this.p.x, this.p.z), el: s.el ?? 0.25, actor: q.actor }; break; }
      case 'go': S.tg = [tgt(s.at, { auto: true, r: s.r || T.goalRadiusM })]; break;
      case 'use': S.tg = [tgt(s.at, { verb: s.verb || (s.chore ? 'Work' : 'Use'), label: s.label || s.text, chore: s.chore, prop: s.prop })]; break;
      case 'gather': S.tg = s.items.map((i, n) => tgt(i.at, { n, verb: i.verb || s.verb || 'Use', label: i.label || s.label || s.text, chore: i.chore ?? s.chore, auto: !!s.pick, r: s.pick ? T.pickupM : s.r, prop: i.prop || s.prop, item: i })); S.need = s.need || S.tg.length; S.got = 0; break;
      case 'carry': S.tg = [tgt(s.from, { verb: 'Take', label: s.label || s.text, prop: s.item, stage: 0 })]; if (s.held) { this.p.carry = this.p.hold = s.item; S.tg = [tgt(s.to, { verb: s.verb || 'Deliver', label: s.label2 || s.text, stage: 1 })]; } break;
      case 'ask': S.phase = 'say'; this.speak(s.q.length > 1 ? s.q.slice(0, -1) : this.pending(), () => this.openAsk(s)); break;
      case 'order': S.phase = 'say'; this.speak(this.pending(), () => this.openOrder(s)); break;
      case 'follow': { const a = this.who(s.who); a.hidden = false; a.mode = 'lead'; this.setPose(a, null); S.route = this.route(s.path); S.ri = 0; S.a = a; this.leadNext(); S.tg = [{ actor: a, x: a.x, y: a.y, z: a.z, passive: true }]; break; }
      case 'flee': S.tg = [tgt(s.to, { auto: true, r: s.r || 3.5 })]; this.danger(s); break;
      case 'endure': if (s.at) { const q = this.at(s.at); S.zone = { x: q.x, z: q.z, y: q.y, r: s.r || 8 }; S.tg = [{ ...S.zone, passive: true }]; } S.left = s.s; this.danger(s); break;
      case 'ride': this.startRide(s); break;
      case 'resist': S.v = s.start ?? 0.3; S.need = s.n || 1; S.got = 0; this.setPose(this.p, s.pose || 'held'); this.emit('hint', { k: 'resist' }); break;
    }
    if (s.t !== 'say' && s.t !== 'ask' && s.text) this.emit('goal', { text: s.text });
  }
  leadNext() { const S = this.S, [x, z] = S.route[S.ri]; this.walkTo(S.a, x, z, S.s.mps || T.followMps); }
  complete(quiet) {
    const S = this.S, s = S.s;
    if (S.phase === 'main' && s.say && s.t !== 'say') { this.clearDanger(); S.tg = []; S.phase = 'say'; if (!quiet) this.award(s); this.speak(s.say, () => this.complete(true)); return; }
    if (!quiet) this.award(s);
    this.clearDanger(); this.run(s.post); this.next();
  }
  award(s) {
    if (!s.text) return;
    this.add(T.score.step, T.score.step); this.stats.tasks++;
    if (['flee', 'endure'].includes(s.t)) { this.max += T.score.noHit; if (!this.S.hit) this.add(T.score.noHit, 0, 'Untouched'); }
    this.emit('task', { text: s.text });
  }
  add(n, max = 0, why) { const k = this.o.commend?.() ? 1.5 : 1; this.max += max; this.earned += Math.min(n, max || (why === 'Untouched' ? n : 0)); const v = Math.round(n * k); this.score = Math.min(T.maxScore, this.score + v); if (why && v) this.emit('points', { n: v, why }); }
  finish() {
    if (this.done) return; this.done = true;
    const ratio = this.max ? this.earned / this.max : 1, pen = this.stats.fails * 0.05;
    const q = ratio - pen; this.grade = q > 0.93 ? 5 : q > 0.82 ? 4 : q > 0.68 ? 3 : q > 0.5 ? 2 : 1;
    this.emit('end', { score: this.score, grade: this.grade });
  }

  // ------------------------------------------------------------ dialogue
  speaker(k) {
    if (k === 'N') return { name: '', kind: 'n' };
    if (k === 'C') return { name: this.meName || this.ch.me || (this.idx < 4 ? 'Charles' : this.idx < 6 ? 'Undesignated Valet Unit' : 'Uncharles'), kind: 'me', actor: this.p, col: '#e8dcc0' };
    if (k === 'I') return { name: 'Internal', kind: 'i', col: '#9fb4c8' };
    const a = this.actors.get(k), v = VOICES[k];
    if (a) return { name: a.name, kind: 'a', actor: a.hidden ? null : a, col: a.K.col || v?.col || '#d0c0a0', voice: a.K.voice };
    if (v) return { name: v.name, kind: v.kind || 'v', col: v.col || '#a8c8d8', voice: v.voice };
    return { name: k, kind: 'v', col: '#ccc' };
  }
  // Length of the recorded performance of a line, or 0 when it is only read.
  voiced(who, text) { return this.o.voice && !this.o.quick ? this.o.voice(lineKey(who, text)) || 0 : 0; }
  // Voiced remarks still under way carry on at the head of the next conversation.
  pending() {
    const b = this.barks[0];
    if (!this.o.voice || this.o.quick || this.skipping) return [];
    const out = [];
    if (b?.v && b.t > T.voiceGapS + 0.4) out.push({ who: b.who, pose: null, text: b.text, carried: b.dur - b.t });
    for (const l of this.barkQ) if (l.cmd || this.voiced(l.who, l.text)) out.push(l);
    if (out.length) this.barkQ.length = 0;
    return out;
  }
  speak(list, then) {
    if (!list || !list.length) { then?.(); return; }
    const pre = this.pending(); if (pre.length) list = [...pre, ...list];
    if (this.barks.length) { this.barks.length = 0; }
    this.dlg = { list, i: -1, then, t: 0, line: null, pre: pre.filter(l => !l.cmd).length, skip: pre.length }; this.p.vx = this.p.vz = 0; this.advance();
  }
  // Who the valet is talking with. Everyone in the exchange turns to attend.
  engage(list, from, now, carried = 0) {
    const p = this.p, near = a => a && a !== p && !a.hidden && !a.foe && dist2(a, p) < T.talkRangeM;
    const cast = [];
    for (let i = Math.max(from, carried); i < list.length; i++) { const l = list[i]; if (l.cmd || !l.who) continue; const a = this.actors.get(l.who); if (near(a) && !cast.includes(a)) cast.push(a); }
    let o = near(now) ? now : null;
    if (o) this.alone = false;
    else if (!this.alone) {
      if (near(this.partner) && (cast.includes(this.partner) || this.partnerAt === this.S)) o = this.partner;
      else if (cast.length) o = cast[0];
      else if (near(this.partner) && dist2(this.partner, p) < 8) { const L = list.slice(Math.max(from, carried)); if (L.some(l => l.who === 'C') && !L.some(l => this.actors.get(l.who)?.hidden)) o = this.partner; }
    }
    for (const a of cast) if (canTurn(a)) a.faceTo = p;
    this.partner = o; this.partnerAt = this.S;
    if (o && canTurn(o)) o.faceTo = p;
    return o;
  }
  // Cut straight to facing each other, as a change of camera would hide.
  settle(o) {
    const p = this.p; if (!o || p.ride) return;
    if (o.faceTo === p && !o.goal && canTurn(o)) o.yaw = yawTo(o.x, o.z, p.x, p.z);
    if (canTurn(p) && dist2(o, p) > 0.3) p.yaw = yawTo(p.x, p.z, o.x, o.z);
  }
  advance() {
    const D = this.dlg; if (!D) return;
    if (D.line?.sp.actor && !D.line.beat) { D.line.sp.actor.talkT = 0; D.line.sp.actor.act = null; }
    for (;;) {
      D.i++;
      if (D.i >= D.list.length) { this.dlg = null; this.camCue = null; this.emit('dlgEnd'); D.then?.(); return; }
      const l = D.list[D.i];
      if (l.cmd) {
        if (l.cmd.startsWith('beat') && !this.skipping && !this.o.quick) {
          const [, s, who] = l.cmd.split(/\s+/), a = who ? this.who(who) : null;
          D.line = { who: who || 'N', text: '', beat: true, sp: { name: '', kind: 'n', actor: a && !a.hidden ? a : null } };
          D.key = ''; D.t = 0; D.v = 0; D.dur = +s || 1;
          if (a && a !== this.p && !a.hidden) { this.partner = a; this.partnerAt = this.S; this.alone = false; }
          this.emit('beat'); return;
        }
        this.cmd(l.cmd); continue;
      }
      const sp = this.speaker(l.who);
      const v = this.voiced(l.who, l.text), key = lineKey(l.who, l.text);
      D.line = { ...l, sp }; D.key = key; D.t = 0; D.v = v; D.dur = v ? v + T.voiceGapS : Math.max(T.lineMinS, 0.8 + l.text.length * T.linePerCharS);
      const act = actOf(this.o.act?.(key), l.em);
      if (v) D.dur += ACTS[act][4];
      if (sp.actor) {
        sp.actor.talkT = D.dur;
        if (l.pose) for (const g of l.pose.split(',')) { if (FULL.has(g) || CLIPS.has(g) || g === 'none') this.setPose(sp.actor, g); else { sp.actor.gesture = g; sp.actor.gT = Math.min(D.dur, 2.5); } }
        if (!this.skipping) perform(sp.actor, act, D.dur, D.i + this.si, sp.actor === this.p);
      }
      if (!this.skipping) { const was = this.partner, o = this.engage(D.list, D.i, sp.actor, D.skip); if (o && (o !== was || !D.met)) this.settle(o); D.met = true; }
      if (l.carried) D.t = l.carried;
      else if (!this.skipping) this.emit('line', { who: l.who, sp, text: l.text, key });
      return;
    }
  }
  skipAll() { this.skipping = true; let n = 0; while (this.dlg && n++ < 400) this.advance(); this.skipping = false; }
  queueBark(list) { for (const l of list) this.barkQ.push(l); }
  openAsk(s) {
    const q = s.q[s.q.length - 1], sp = this.speaker(q.who);
    const idx = s.opts.map((_, i) => i);
    if (!s.fixed) { const r = rng(this.si * 7 + this.idx * 131 + 3); for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } }
    this.barks.length = 0;
    this.ask = { q: q.text, sp, opts: idx.map(i => ({ ...s.opts[i], i, out: false })), free: !!s.free, tries: 0, t: 0 };
    this.settle(this.engage([q, ...(s.opts[0].reply || []), ...(s.say || [])], 0, sp.actor));
    if (sp.actor) { sp.actor.talkT = this.voiced(q.who, q.text) || 2; perform(sp.actor, actOf(this.o.act?.(lineKey(q.who, q.text)), q.em), sp.actor.talkT, this.si, false); }
    this.S.phase = 'ask'; this.emit('ask', { key: lineKey(q.who, q.text), sp });
  }
  openOrder(s) {
    const r = rng(this.si * 13 + 5), idx = s.items.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    if (idx.every((v, i) => v === i)) idx.push(idx.shift());
    this.ask = { q: s.q, sp: this.speaker(s.who || 'I'), opts: idx.map(i => ({ text: s.items[i], i, out: false })), order: 0, tries: 0, t: 0, seq: [] };
    this.barks.length = 0;
    this.settle(this.engage([{ who: s.who || 'I' }, ...(s.say || [])], 0, this.ask.sp.actor));
    this.S.phase = 'ask'; this.emit('ask', { key: lineKey(s.who || 'I', s.q), sp: this.ask.sp });
  }
  choose(n) {
    const A = this.ask, o = A?.opts[n]; if (!o || o.out) return;
    if (A.order !== undefined) {
      if (o.i === A.order) { o.out = true; o.right = true; A.seq.push(o.text); A.order++; this.emit('right', { n: A.order }); if (A.order === A.opts.length) { this.stats.right++; this.add(A.tries ? 50 : T.score.answer, T.score.answer, A.tries ? 'Solved' : 'Flawless logic'); this.ask = null; this.S.phase = 'main'; this.complete(true); } }
      else { A.tries++; this.stats.wrong++; this.emit('wrong', { n }); }
      return;
    }
    if (A.free || o.ok) {
      if (!A.free) { this.stats.right++; this.add(A.tries ? 50 : T.score.answer, T.score.answer, A.tries ? 'Reasoned' : 'Sound logic'); }
      this.emit('right', { n: 1 }); this.ask = null; this.run(o.post); this.S.phase = 'main';
      this.speak(o.reply, () => this.complete(true));
    } else {
      o.out = true; A.tries++; this.stats.wrong++; this.emit('wrong', { n });
      if (o.reply) { this.ask = null; this.speak(o.reply, () => { this.ask = A; A.t = 0; this.emit('ask'); }); }
    }
  }

  // ------------------------------------------------------------ chores
  startChore(t, done) {
    const n = this.o.quick ? 1 : t.chore, k = this.assist ? T.choreAssist : 1;
    this.chore = { t, n, i: 0, ph: 0, c: 0.5 + this.r.range(-0.2, 0.2), w: T.choreWindowMs / 1000 / T.choreSweepS * k, pw: T.chorePerfectMs / 1000 / T.choreSweepS * k, gap: 0.15, done, label: t.label, res: null, resT: 0 };
    this.chore.pos = 0; this.setPose(this.p, this.S?.s.pose || t.pose || 'polish'); this.p.vx = this.p.vz = 0;
    this.emit('chore'); this.emit('hint', { k: 'chore' });
  }
  choreStep(dt, I) {
    const C = this.chore; C.resT -= dt;
    if (I.dodgeP) { this.endChore(); return; }
    if (C.gap > 0) { C.gap -= dt; return; }
    C.ph += dt / T.choreSweepS; const u = C.ph % 2; C.pos = u < 1 ? u : 2 - u;
    if (!I.useP) return;
    const d = Math.abs(C.pos - C.c);
    if (d <= C.w / 2) {
      const perfect = d <= C.pw / 2; C.i++; C.res = perfect ? 'perfect' : 'good'; C.resT = 0.6;
      if (perfect) this.stats.perfect++; else this.stats.good++;
      this.streak = this.streakT > 0 ? this.streak + 1 : 1; this.streakT = T.streakResetS;
      this.add(perfect ? T.score.perfect : T.score.good, T.score.perfect);
      this.emit('hit', { perfect, streak: this.streak, x: C.t.x, y: C.t.y + 1, z: C.t.z, k: this.S?.s.fx });
      if (C.i >= C.n) { const f = C.done; this.endChore(); f(); return; }
      C.c = 0.25 + this.r() * 0.5; C.gap = T.choreGapS * 0.5;
    } else { C.res = 'miss'; C.resT = 0.6; C.gap = T.choreGapS; this.stats.miss++; this.streak = 0; this.emit('miss'); }
  }
  endChore() { this.chore = null; this.setPose(this.p, null); }

  // ------------------------------------------------------------ danger
  danger(s) {
    const S = this.S; S.hit = 0; S.cp = { x: this.p.x, z: this.p.z, yaw: this.p.yaw }; S.blastT = 1.2; S.shots = 0; S.foes = []; S.lungeT = T.lungeFirstS; S.lunger = null;
    this.p.hp = T.maxHp;
    (s.foes || []).forEach(([kind, at, n = 1, o = {}], gi) => {
      for (let i = 0; i < n; i++) {
        const q = this.at(at), [x, z] = this.G.free(q.x + (n > 1 ? Math.cos(i * 2.4) * (1.5 + i * 0.6) : 0), q.z + (n > 1 ? Math.sin(i * 2.4) * (1.5 + i * 0.6) : 0));
        const a = this.spawn(`foe${gi}_${i}`, kind, [x, z], { mode: 'chase', foe: { st: 'chase', t: 0, cd: 1 + i * 0.7, mps: o.mps || s.mps || T.chaserMps, hit: o.hit || T.chaserHit, reach: o.reach || T.chaserReachM, delay: (o.delay || 0) + i * 0.3, ranged: o.ranged, rank: S.foes.length * 1.2 } });
        S.foes.push(a);
      }
    });
    this.emit('danger'); this.emit('hint', { k: 'dodge' });
  }
  clearDanger() { if (this.S?.foes) { for (const a of this.S.foes) this.actors.delete(a.id); this.S.foes = null; } this.hazards.length = 0; }
  get pressure() { return (F.adapt ? 1 - Math.min(T.adaptMax, this.fails * T.adaptPerFail) : 1) * (this.assist ? 0.75 : 1); }
  hurt(n, from, forced) {
    const p = this.p;
    if (!forced) {
      if (p.mercy > 0 || this.o.god) return false;
      if (p.dodgeT > 0 || p.safeT > 0) return false;
    }
    let d = n * (this.assist ? 0.5 : 1);
    if (F.lastSliver && !forced && p.hp > T.maxHp * T.lastSliver && p.hp - d <= 0) d = p.hp - 5; // one last chance
    p.hp = Math.max(forced ? 1 : 0, p.hp - d); p.mercy = T.mercyS; p.hurtT = 0; this.stats.hits++; if (this.S) this.S.hit = (this.S.hit || 0) + 1;
    if (from) { const a = yawTo(from.x, from.z, p.x, p.z); p.kx = Math.sin(a); p.kz = Math.cos(a); p.kT = T.knockS; }
    if (F.hitStop) this.stop = T.hitStopMs / 1000;
    if (this.chore) this.endChore();
    this.emit('hurt', { n: d });
    if (p.hp <= 0) this.fail(this.S?.s.why || 'Your chassis took too much damage.');
    return true;
  }
  fail(why) {
    this.stats.fails++; this.fails++; this.down = { t: T.retryS + 0.8, why }; this.emit('fail', { why });
  }
  retry() {
    const S = this.S, s = S.s; this.down = null; this.clearDanger();
    this.place(this.p, [S.cp.x, S.cp.z, S.cp.yaw]); this.p.hp = T.maxHp; this.p.mercy = 1.5;
    this.emit('warp'); this.begin();
    if (this.fails >= T.hintAfterFails) this.emit('toast', { text: s.tip || 'Sidestep as the marker fills. A scan pulse stuns nearby pursuers.' });
  }
  blast(x, z, r = T.blastRadiusM, warn = T.blastWarnS, k = 'blast', hit = T.blastHit) { this.hazards.push({ x, z, y: this.G.height(x, z), r, t: 0, warn, k, hit }); this.emit('warn', { x, z, k }); }

  foeStep(a, dt) {
    const f = a.foe, p = this.p, d = dist2(a, p);
    if (f.delay > 0) { f.delay -= dt; a.speed = 0; return; }
    f.t += dt; f.cd -= dt;
    const reach = f.reach + a.r, S = this.S, flee = S.s.t === 'flee' && !f.ranged;
    if (f.st === 'stun') { a.speed = 0; f.leap = null; if (S.lunger === a) S.lunger = null; if (f.t > T.scanStunS) { f.st = 'chase'; f.t = 0; a.clip = null; } return; }
    if (f.st === 'wind') {
      a.speed = 0;
      if (f.wind && f.t > f.wind - T.lungeLeapS) { // the leap itself, landing as the blow falls
        if (!f.leap) { const [x, z] = this.G.free(f.tx, f.tz); f.leap = [x - (x - a.x) * 0.3, z - (z - a.z) * 0.3]; }
        const k = Math.min(1, dt / Math.max(dt, f.wind - f.t + dt));
        this.G.move(a, (f.leap[0] - a.x) * k, (f.leap[1] - a.z) * k, 0.4);
      }
      if (f.t >= (f.wind || T.chaserWindS)) {
        f.st = 'rest'; f.t = 0; a.gesture = null; a.strike = 0.3; f.leap = null;
        const dd = Math.hypot(p.x - f.tx, p.z - f.tz);
        this.emit('strike', { x: f.tx, y: p.y, z: f.tz });
        if (dd < (f.wind ? T.lungeRadiusM - 0.3 : 1.3) + T.bodyRadiusM * T.hurtRadiusK) { if (!this.hurt(f.hit, a) && (p.dodgeT > 0 || p.safeT > 0)) this.dodged(); }
        else if (dd < 3 && p.sinceDodge < 0.6) this.dodged();
      }
      return;
    }
    if (f.st === 'rest') { a.speed = 0; if (f.t > 0.7) { f.st = 'chase'; f.t = 0; f.cd = 0.8 + this.r(); f.wind = 0; } return; }
    if (flee) {
      const v = Math.hypot(p.vx, p.vz);
      if (!S.lunger && S.lungeT <= 0 && d < 10 && v > 2 && f.cd <= 0) { S.lunger = a; S.lungeT = T.lungeGapS / this.pressure; f.t = 0; f.side = this.r() < 0.5 ? 1 : -1; }
      if (S.lunger === a) { // draw alongside, then leap at where the valet is heading
        const ux = v > 0.5 ? p.vx / v : Math.sin(p.yaw), uz = v > 0.5 ? p.vz / v : Math.cos(p.yaw);
        const gx = p.x + ux * 0.5 - uz * 2.2 * f.side, gz = p.z + uz * 0.5 + ux * 2.2 * f.side, gd = Math.hypot(gx - a.x, gz - a.z);
        if (gd < 1.2 || f.t > 2.5) {
          S.lunger = null;
          if (d < 5) {
            f.st = 'wind'; f.t = 0; f.wind = T.lungeWindS / Math.max(0.8, this.pressure);
            f.tx = p.x + p.vx * f.wind; f.tz = p.z + p.vz * f.wind; a.yaw = yawTo(a.x, a.z, f.tx, f.tz); a.speed = 0;
            this.emit('warn', { x: a.x, z: a.z, k: 'melee' });
          } else S.lungeT = 0.5;
          return;
        }
        const ox = a.x, oz = a.z, st = Math.min(gd, T.lungeMps * dt);
        this.G.move(a, (gx - a.x) / gd * st, (gz - a.z) / gd * st, Math.min(a.r, 0.4));
        a.speed = damp(a.speed, Math.hypot(a.x - ox, a.z - oz) / (dt || 1), 12, dt); a.yaw = turn(a.yaw, yawTo(a.x, a.z, gx, gz), 9, dt); a.path = null; f.rt = 0;
        return;
      }
    }
    if (f.ranged && d < 22 && f.cd <= 0) { f.cd = 2.2 + this.r() * 1.5; this.fire(a); }
    const running = flee && Math.hypot(p.vx, p.vz) > 2;
    if (!f.ranged && !running && d < reach + 0.4 && f.cd <= 0 && this.S.foes.filter(q => q.foe.st === 'wind').length < T.attackTokens) {
      f.st = 'wind'; f.t = 0; f.tx = p.x; f.tz = p.z; a.yaw = yawTo(a.x, a.z, p.x, p.z); this.emit('warn', { x: a.x, z: a.z, k: 'melee' }); return;
    }
    const want = f.ranged ? 9 : running ? T.pursuitGapM + (f.rank || 0) : reach * 0.8;
    if (d > want) {
      f.rt = (f.rt || 0) - dt;
      if (f.rt <= 0) { f.rt = (flee ? 0.3 : 0.6) + this.r() * 0.3; a.path = d > 60 ? [[p.x, p.z]] : this.G.path(a.x, a.z, p.x, p.z, { limit: 3000 }) || [[p.x, p.z]]; }
      let v = f.mps * this.pressure * (d > 30 ? 1.5 : 1);
      if (flee) v = Math.max(v, Math.min(T.runMps * T.pursuitSurgeK, Math.hypot(p.vx, p.vz) * (0.9 + 0.1 * this.pressure) + (d - want) * 0.8));
      this.along(a, v, dt, true);
    } else { a.speed = damp(a.speed, 0, 10, dt); a.yaw = turn(a.yaw, yawTo(a.x, a.z, p.x, p.z), 8, dt); }
  }
  fire(a) {
    const p = this.p, S = this.S, miss = F.firstMiss && S.shots < T.firstMissN; S.shots++;
    const warn = (S.s.warn || T.blastWarnS) / Math.max(0.8, this.pressure);
    const lead = S.s.t === 'flee' ? warn * T.fleeLeadK : 0.5, ox = miss ? 3.5 : this.r.range(-0.8, 0.8), oz = miss ? 2 : this.r.range(-0.8, 0.8);
    this.blast(p.x + p.vx * lead + ox, p.z + p.vz * lead + oz, S.s.blastR || T.blastRadiusM, warn, S.s.blastK || 'blast');
    if (a) { a.strike = 0.3; this.emit('shot', { x: a.x, y: a.y + a.h * 0.7, z: a.z }); }
  }
  dodged() { const p = this.p; if (p.dodgePaid) return; p.dodgePaid = true; this.stats.dodges++; this.add(T.score.dodge, 0, 'Narrow escape'); if (F.slowMo && F.perfectDodge) this.slow = T.slowMoS * 0.6; this.emit('perfectDodge'); }

  // ------------------------------------------------------------ riding
  startRide(s) {
    const S = this.S, a = this.who(s.who); a.hidden = false; a.mode = 'ride'; a.goal = null;
    const pts = smoothPath(this.route(s.path), 4), acc = [0];
    for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    S.ride = { a, pts, acc, len: acc[acc.length - 1], d: 0, v: 0, off: 0, obs: [], lane: s.lane || T.rideLaneM };
    S.cp = { x: this.p.x, z: this.p.z, yaw: this.p.yaw }; S.hit = 0; S.foes = [];
    this.p.ride = a; this.p.hp = T.maxHp; this.setPose(this.p, null);
    (s.with || []).forEach((w, i) => { const q = this.who(w); q.hidden = false; q.prevMode = q.mode; q.mode = 'idle'; q.goal = null; q.on = a.id; q.seat = s.seat ? i : i + 1; });
    if (s.drive) {
      const r = rng(this.si + 99), n = s.obs ?? Math.floor(S.ride.len / 45);
      for (let i = 0; i < n; i++) { const d = 60 + (S.ride.len - 100) * (i + r() * 0.5) / n; S.ride.obs.push({ d, off: r.range(-0.8, 0.8) * S.ride.lane, k: i % 3 === 2 ? 'bonus' : 'rock', ...this.rideAt(S.ride, d, 0) }); const o = S.ride.obs[i]; Object.assign(o, this.rideAt(S.ride, d, o.off)); }
      this.emit('hint', { k: 'drive' });
    }
    if (this.o.voice && !this.o.quick) { // ease off so the conversation fits the journey
      let talk = 0; const count = l => { for (const q of l) if (!q.cmd) talk += this.voiced(q.who, q.text) + T.voiceGapS; };
      count(this.barkQ); for (const m of s.marks || []) if (m[1]) count(parse(m[1]));
      if (talk > 1) S.ride.pace = S.ride.len / talk;
    }
    this.rideStep(0, noInput()); this.emit('warp');
  }
  rideAt(R, d, off) {
    d = clamp(d, 0, R.len); let i = R.i || 0;
    if (R.acc[i] > d || i >= R.pts.length - 1) i = 0;
    while (i < R.pts.length - 2 && R.acc[i + 1] < d) i++;
    const a = R.pts[i], b = R.pts[i + 1], u = clamp((d - R.acc[i]) / (R.acc[i + 1] - R.acc[i] || 1), 0, 1), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    const x = lerp(a[0], b[0], u) - Math.cos(yaw) * off, z = lerp(a[1], b[1], u) + Math.sin(yaw) * off;
    return { x, z, y: this.G.height(x, z), yaw, i };
  }
  rideStep(dt, I) {
    const S = this.S, s = S.s, R = S.ride, a = R.a;
    let top = (s.mps || T.rideMps) * (s.drive ? (I.y > 0.3 || I.run ? 1.35 : I.y < -0.3 ? 0.6 : 1) : 1);
    if (R.pace) top = Math.min(top, Math.max(R.pace, top * 0.55) * (s.drive && I.y > 0.3 ? 1.3 : 1));
    const left = R.len - R.d;
    R.v = approach(R.v, Math.min(top, Math.max(2, left * 0.8)), (R.v < top ? 5 : 9) * dt);
    R.d = Math.min(R.len, R.d + R.v * dt);
    if (s.drive) R.off = clamp(R.off + I.x * T.rideSteerMps * dt, -R.lane, R.lane);
    const q = this.rideAt(R, R.d, R.off); R.i = q.i;
    a.x = q.x; a.z = q.z; a.y = dt ? damp(a.y, q.y, 10, dt) : q.y; a.yaw = dt ? turn(a.yaw, q.yaw, 5, dt) : q.yaw; a.speed = R.v;
    this.seat(this.p, a, s.seat || 0);
    for (const o of R.obs) if (!o.done && Math.abs(o.d - R.d) < 2.5 && Math.abs(o.off - R.off) < (o.k === 'bonus' ? 2.2 : 1.6)) {
      o.done = true;
      if (o.k === 'bonus') { this.add(T.score.good * 2, 0, 'Salvage'); this.emit('pickup', { x: o.x, y: o.y + 1, z: o.z }); }
      else { R.v *= 0.4; this.emit('fx', { k: 'dust', x: o.x, y: o.y + 0.5, z: o.z, s: 2 }); this.hurt(10, null); if (this.down) return; }
    }
    if (s.marks) for (const m of s.marks) if (R.d / R.len >= m[0] && !(R.seen ||= new Set()).has(m)) { R.seen.add(m); if (m[1]) this.queueBark(typeof m[1] === 'string' ? parse(m[1]) : m[1]); if (m[2]) this.run(m[2].split(';')); }
    if (R.d >= R.len - 0.05 && ((!this.barkQ.length && !(this.barks[0]?.v)) || s.cut || (R.waitT = (R.waitT || 0) + dt) > (this.o.voice ? 30 : 12))) {
      const p = this.p; p.ride = null; a.mode = 'idle'; a.speed = 0;
      const off = s.off ?? (a.r + 1.5), [x, z] = this.G.free(a.x + Math.cos(a.yaw) * off, a.z - Math.sin(a.yaw) * off);
      this.place(p, s.drop || [x, z, a.yaw]);
      (s.with || []).forEach((w, i) => { const m = this.who(w); if (s.seat) return; m.on = null; m.mode = m.prevMode === 'follow' ? 'follow' : 'idle'; this.beside(m, i); });
      S.ride = null; this.emit('warp'); this.complete();
    }
  }
  seat(b, a, i) {
    const seats = a.K.seats || [[0, a.h * 0.6, 0]], q = seats[i % seats.length], c = Math.cos(a.yaw), s = Math.sin(a.yaw);
    b.x = a.x + q[0] * c + q[2] * s; b.z = a.z - q[0] * s + q[2] * c; b.y = a.y + q[1] + (a.lift || 0); b.yaw = a.yaw + (q[3] || 0); b.speed = 0; b.seatPose = q[4] || 'sitc'; b.inCab = !!a.K.cab;
  }

  // ------------------------------------------------------------ actors
  along(a, mps, dt, collide) {
    if (!a.path?.length) { a.speed = 0; return true; }
    let [x, z] = a.path[0], dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz);
    while (d < 0.25 && a.path.length > 1) { a.path.shift(); [x, z] = a.path[0]; dx = x - a.x; dz = z - a.z; d = Math.hypot(dx, dz); }
    const step = Math.min(d, mps * dt);
    if (d > 1e-3) {
      a.yaw = turn(a.yaw, Math.atan2(dx, dz), a.K.big ? 3 : 9, dt);
      const mx = dx / d * step, mz = dz / d * step;
      if (collide) this.G.move(a, mx, mz, Math.min(a.r, 0.4)); else { a.x += mx; a.z += mz; a.y = this.G.height(a.x, a.z); }
    }
    a.speed = dt ? damp(a.speed, step / dt, 12, dt) : 0;
    if (d - step < 0.05 || (d < 0.3 && a.path.length === 1)) { a.path.shift(); if (!a.path.length) { a.path = null; return true; } }
    return false;
  }
  actorStep(a, dt) {
    a.clipT += dt; if (a.gT > 0 && (a.gT -= dt) <= 0) a.gesture = null; if (a.talkT > 0) a.talkT -= dt; if (a.strike > 0) a.strike -= dt;
    if (a.on) { const m = this.who(a.on); if (m) this.seat(a, m, a.seat || 0); return; }
    if (a.hidden) return;
    const p = this.p;
    switch (a.mode) {
      case 'ride': return;
      case 'chase': if (!this.dlg && !this.down) this.foeStep(a, dt); else a.speed = 0; return;
      case 'follow': {
        const d = dist2(a, p);
        if (d > T.companionWarpM) { this.beside(a); return; }
        if ((this.dlg || this.ask) && d < 6) { // stand and attend while anyone is talking
          a.moving = false; a.path = null; a.speed = damp(a.speed, 0, 10, dt);
          if (d < a.r + 0.9) { const k = (a.r + 0.9 - d) * Math.min(1, dt * 4), u = d > 0.01 ? yawTo(p.x, p.z, a.x, a.z) : p.yaw + 1.5, x = a.x + Math.sin(u) * k, z = a.z + Math.cos(u) * k; if (!this.G.blocked(x, z, 0.3)) { a.x = x; a.z = z; a.y = this.G.height(x, z); } }
          a.yaw = turn(a.yaw, yawTo(a.x, a.z, p.x, p.z), 6, dt); return;
        }
        if (d > T.companionGapM + (a.moving ? 0 : 1.2)) {
          a.moving = true; a.rt = (a.rt || 0) - dt;
          if (a.rt <= 0 || !a.path) { a.rt = 0.4; a.path = this.G.path(a.x, a.z, p.x, p.z, { limit: 4000 }) || [[p.x, p.z]]; }
          this.along(a, clamp(d * 1.1, 1.6, 7.5), dt, false);
        } else { a.moving = false; a.path = null; a.speed = damp(a.speed, 0, 10, dt); if (d < 6) a.yaw = turn(a.yaw, yawTo(a.x, a.z, p.x, p.z), 3, dt); }
        return;
      }
      case 'lead': {
        const S = this.S; if (!S || S.a !== a) { a.mode = 'idle'; return; }
        const d = dist2(a, p), waitD = S.s.wait || T.followWaitM;
        if ((d > waitD && !S.s.nowait) || this.dlg) { a.speed = damp(a.speed, 0, 8, dt); if (!this.dlg) a.yaw = turn(a.yaw, yawTo(a.x, a.z, p.x, p.z), 4, dt); S.waiting = true; return; }
        S.waiting = false;
        if (this.along(a, (S.s.mps || T.followMps) * (d < 4 ? 1.25 : 1), dt)) {
          S.ri++;
          const m = S.s.marks?.[S.ri - 1]; if (m) { if (typeof m === 'string') this.queueBark(parse(m)); else { if (m.bark) this.queueBark(parse(m.bark)); if (m.fx) this.run(m.fx.split(';')); } }
          if (S.ri >= S.route.length) { a.mode = S.s.keep ? 'follow' : 'idle'; a.goal = null; a.speed = 0; this.complete(); } else this.leadNext();
        }
        return;
      }
      case 'wander': {
        if (dist2(a, p) > 90) return;
        if (a.path) { this.along(a, a.mps || a.K.mps || 1.4, dt); return; }
        a.speed = damp(a.speed, 0, 8, dt); a.wt = (a.wt ?? this.r() * 3) - dt;
        if (a.wt <= 0) { a.wt = a.mps > 3 ? 0.2 : 2 + this.r() * 5; const R = a.wander || 6, x = a.home[0] + this.r.range(-R, R), z = a.home[1] + this.r.range(-R, R); if (a.K.fly || this.G.walkable(a.x, a.z, x, z)) a.path = [[x, z]]; }
        return;
      }
      case 'route': {
        if (!a.path) { const [x, z] = a.route[a.ri]; a.path = [[x, z]]; }
        if (a.fade) { const R = a.route, e = R[R.length - 1]; a.alpha = clamp(Math.min(Math.hypot(a.x - R[0][0], a.z - R[0][1]) / 4, Math.hypot(a.x - e[0], a.z - e[1]) / 2.5), 0, 1); }
        if (this.along(a, a.mps || a.K.mps || 1.5, dt)) { a.ri++; if (a.ri >= a.route.length) { a.ri = 0; if (a.loop !== 'cycle') { a.x = a.route[0][0]; a.z = a.route[0][1]; a.ri = 1; } } }
        return;
      }
    }
    if (a.goal) {
      const g = a.goal;
      // someone walking up to talk stops at a civil distance
      if ((this.dlg || this.ask) && a === this.partner && !g.exit && !a.K.big && !a.K.fly && dist2(a, p) < a.r + 1.3 && dist2(g, p) < a.r + 1.3) { a.goal = null; a.path = null; a.speed = 0; return; }
      if (this.along(a, g.mps, dt)) { a.goal = null; a.speed = 0; if (g.exit) a.hidden = true; else if (g.yaw !== undefined && g.yaw !== 0) a.restYaw = g.yaw; }
      return;
    }
    a.speed = damp(a.speed, 0, 10, dt);
    if (a.faceTo) { if ((this.dlg || this.ask) && canTurn(a)) a.yaw = turn(a.yaw, yawTo(a.x, a.z, a.faceTo.x, a.faceTo.z), 6, dt); else a.faceTo = null; }
    else if (a.restYaw !== undefined) { a.yaw = turn(a.yaw, a.restYaw, 5, dt); if (Math.abs(wrapA(a.yaw - a.restYaw)) < 0.02) a.restYaw = undefined; }
  }

  // ------------------------------------------------------------ player
  get busy() { return !!(this.dlg || this.ask || this.card || this.shot || this.down || this.done || this.chore || (this.S?.s.t === 'resist' && this.S.phase === 'main') || this.S?.s.t === 'wait'); }
  get locked() { return !!(this.dlg || this.ask || this.card || this.shot || this.down || this.done); }
  roomAt(x, z) { for (const r of this.W.rooms) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r; return null; }

  playerStep(dt, I) {
    const p = this.p;
    p.mercy -= dt; p.dodgeCd -= dt; p.scanCd -= dt; p.stunCd -= dt; p.scanT -= dt; p.safeT = (p.safeT || 0) - dt; p.hurtT += dt; p.sinceDodge = (p.sinceDodge ?? 9) + dt; p.clipT += dt;
    if (p.gT > 0 && (p.gT -= dt) <= 0) p.gesture = null; if (p.talkT > 0) p.talkT -= dt;
    if (p.hurtT > T.regenDelayS && p.hp < T.maxHp && !this.down) p.hp = Math.min(T.maxHp, p.hp + T.regenPerS * dt * (this.S?.foes ? 0.5 : 2));
    if (p.ride) return;
    if (this.busy) {
      p.vx = p.vz = 0; p.speed = damp(p.speed, 0, 15, dt); p.dodgeT = 0; p.buf = 0;
      const talking = this.dlg || this.ask, mate = talking && this.partner && !this.partner.hidden ? this.partner : null;
      const who = mate || this.dlg?.line?.sp.actor || this.ask?.sp.actor || this.focus;
      if (who && who !== p && !FULL.has(p.pose) && p.pose !== 'grab' && dist2(who, p) > 0.3 && dist2(who, p) < (mate ? T.talkRangeM : 15)) p.yaw = turn(p.yaw, yawTo(p.x, p.z, who.x, who.z), 8, dt);
      return;
    }
    this.focus = null; this.partner = null; this.alone = false;
    // input in camera space -> world
    let ix = I.x, iy = I.y; const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
    const fx = Math.sin(I.cam), fz = Math.cos(I.cam), wx = fx * iy - fz * ix, wz = fz * iy + fx * ix, mag = Math.min(1, m);
    const inside = !!this.roomAt(p.x, p.z);
    let top = I.run ? T.runMps : inside ? T.indoorMps : T.jogMps;
    if (p.carry && !this.S?.s.fast) top = Math.min(top, I.run ? T.carryMps * 1.4 : T.carryMps);
    if (this.S?.s.slow) top = Math.min(top, this.S.s.slow);
    if (this.S?.foes && !I.run) top = Math.max(top, T.jogMps * 1.25);

    if (I.dodgeP) p.buf = F.buffer ? T.bufferMs / 1000 : 0.001;
    if (p.buf > 0) {
      p.buf -= dt;
      if (p.dodgeCd <= 0 && p.dodgeT <= 0) {
        const a = mag > 0.2 ? Math.atan2(wx, wz) : p.yaw; p.dx = Math.sin(a); p.dz = Math.cos(a); p.yaw = a;
        p.dodgeT = T.dodgeS; p.safeT = T.dodgeSafeS; p.dodgeCd = T.dodgeS + T.dodgeCooldownS; p.buf = 0; p.sinceDodge = 0; p.dodgePaid = false; p.dodgeN = (p.dodgeN || 0) + 1;
        this.emit('dodge');
      }
    }
    if (p.dodgeT > 0) {
      p.dodgeT -= dt; const v = T.dodgeM / T.dodgeS * (0.5 + (p.dodgeT / T.dodgeS));
      this.G.move(p, p.dx * v * dt, p.dz * v * dt); p.vx = p.dx * top; p.vz = p.dz * top; p.speed = v;
    } else {
      const tvx = wx * top, tvz = wz * top, sp = Math.hypot(p.vx, p.vz);
      const rev = tvx * p.vx + tvz * p.vz < 0, rate = (mag > 0.05 ? T.jogMps / T.accelS : T.jogMps / T.stopS) * (rev ? T.turnBoost : 1) * Math.max(1, sp / T.jogMps);
      const ddx = tvx - p.vx, ddz = tvz - p.vz, dl = Math.hypot(ddx, ddz), k = Math.min(1, rate * dt / (dl || 1));
      p.vx += ddx * k; p.vz += ddz * k;
      let mx = p.vx * dt, mz = p.vz * dt;
      if (p.kT > 0) { p.kT -= dt; mx += p.kx * T.knockM / T.knockS * dt; mz += p.kz * T.knockM / T.knockS * dt; }
      const ox = p.x, oz = p.z;
      if (mx || mz) this.G.move(p, mx, mz);
      // bodies are soft obstacles
      for (const a of this.actors.values()) {
        if (a.hidden || !a.solid || a.on || a.mode === 'follow' || a.lift > 1.5 || Math.abs(a.x - p.x) > 10 || Math.abs(a.z - p.z) > 10) continue;
        if (a.K.hull) { const q = hullPush(a, p.x, p.z, T.bodyRadiusM * 0.8); if (q) this.G.move(p, q[0], q[1]); continue; }
        const rr = a.r + T.bodyRadiusM * 0.8, dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz);
        if (d < rr && d > 1e-4) this.G.move(p, dx / d * (rr - d), dz / d * (rr - d));
      }
      const moved = Math.hypot(p.x - ox, p.z - oz) / (dt || 1);
      p.speed = damp(p.speed, moved, 20, dt);
      if (mag > 0.1) p.yaw = turn(p.yaw, Math.atan2(wx, wz), T.turnRate, dt);
    }
    p.running = I.run && p.speed > 4;
    if (mag > 0.1) { p.idleT = 0; if (p.fidget) { p.fidget = false; p.gesture = null; } } else if ((p.idleT += dt) > T.idleFidgetS) { p.idleT = 0; p.fidget = true; p.gesture = this.r.pick(['inspect', 'think', 'clasp', 'attend']); p.gT = 3; }

    if (I.scanP && p.scanCd > 0) this.emit('refuse');
    if (I.scanP && p.scanCd <= 0) {
      p.scanCd = T.scanCooldownS; p.scanT = T.scanRevealS; p.gesture = 'reach'; p.gT = 0.5;
      let n = 0;
      if (this.S?.foes?.length && p.stunCd <= 0) { for (const a of this.S.foes) if (dist2(a, p) < T.scanStunRadiusM) { a.foe.st = 'stun'; a.foe.t = 0; n++; } if (n) p.stunCd = T.stunCooldownS; }
      this.emit('scan', { x: p.x, y: p.y, z: p.z, n, found: this.records.filter(r => !r.got && dist2(r, p) < T.scanRadiusM).length });
    }
    if (I.emote >= 0) { p.gesture = EMOTES[I.emote]?.[0]; p.gT = 2; this.emit('emote', { i: I.emote }); }
  }

  // what the use button would do now
  candidates() {
    const out = [], S = this.S;
    if (S?.phase === 'main') for (const t of S.tg) if (!t.done && !t.auto && !t.passive) out.push({ kind: 'goal', t, x: t.x, y: t.y, z: t.z, r: (t.r || T.reachM) + (t.actor ? Math.max(t.actor.r, t.actor.K.hull ? -t.actor.K.hull[1] * 0.6 : 0) : 0), verb: t.verb, label: t.label, pri: 2 });
    for (const r of this.records) if (!r.got) out.push({ kind: 'rec', t: r, x: r.x, y: r.y, z: r.z, r: T.reachM, verb: 'Read', label: r.title, pri: 1 });
    if (!S?.foes) {
      for (const j of this.jobs) if (j.cool <= 0 && (!this.o.jobReady || this.o.jobReady(j.i))) out.push({ kind: 'job', t: j, x: j.x, y: j.y, z: j.z, r: T.reachM, verb: 'Odd job', label: j.label, pri: 0 });
      for (const q of this.W.portals) { if (q.only && !q.only.includes(this.ch.id)) continue; if (q.not?.includes(this.ch.id) || (q.gate && this.groups[q.gate])) continue; const a = this.W.spots[q.a]; out.push({ kind: 'door', t: q, x: a.x, y: a.y, z: a.z, r: T.reachM, verb: 'Enter', label: q.label, pri: 0.5 }); }
      for (const [id, q] of this.peers) if (!q.helped && Math.abs(q.x - this.p.x) < 4) out.push({ kind: 'help', t: q, id, x: q.x, y: q.y, z: q.z, r: 2.5, verb: 'Assist', label: q.name, pri: 0.2 });
    }
    return out;
  }
  interact(I, dt) {
    const p = this.p; this.near = null;
    if (this.busy || p.ride) { p.useBuf = 0; return; }
    let best = 1e9;
    for (const c of this.candidates()) {
      const d = Math.hypot(c.x - p.x, c.z - p.z); if (d > c.r || Math.abs(c.y - p.y) > 3) continue;
      const sc = d - c.pri * 1.5 - Math.cos(wrapA(yawTo(p.x, p.z, c.x, c.z) - p.yaw)) * 0.5;
      if (sc < best) { best = sc; this.near = c; }
    }
    if (I.useP) p.useBuf = T.bufferMs / 1000; else if (p.useBuf > 0 && (p.useBuf -= dt) <= 0) this.emit('refuse');
    if (p.useBuf > 0 && this.near) { p.useBuf = 0; this.activate(this.near); }
  }
  activate(c) {
    const p = this.p, t = c.t;
    this.focus = t.actor || t; if (Math.hypot(c.x - p.x, c.z - p.z) > 0.3) p.yaw = yawTo(p.x, p.z, c.x, c.z);
    this.emit('use', { kind: c.kind, x: c.x, y: c.y, z: c.z });
    switch (c.kind) {
      case 'goal': if (t.chore) this.startChore(t, () => this.reach(t)); else { p.gesture = this.S.s.pose || (t.actor ? null : 'reach'); p.gT = 0.7; this.reach(t); } break;
      case 'rec': t.got = true; this.found |= 1 << t.i; this.stats.records++; this.add(T.score.record, 0, 'Record filed'); this.emit('record', { i: t.i, title: t.title, text: t.text, key: lineKey('R', t.text) }); break;
      case 'job': this.startChore({ ...t, chore: 2, label: t.label, pose: t.pose }, () => {
        t.cool = 25; this.stats.jobs++; let n = T.score.job, why = 'Odd job done';
        if (F.bonus && this.r() < T.bonusChance) { n += T.score.bonus; why = 'Commended for diligence'; }
        this.add(n, 0, why); this.emit('job', { i: t.i, x: t.x, y: t.y, z: t.z });
      }); break;
      case 'door': { const b = this.W.spots[t.b]; this.place(p, [b.x, b.z, b.yaw + Math.PI]); for (const a of this.actors.values()) if (a.mode === 'follow') this.beside(a); this.emit('warp', { door: true }); break; }
      case 'help': t.helped = true; p.gesture = 'offer'; p.gT = 1.2; this.add(T.score.aid, 0, 'Mutual aid'); this.emit('help', { id: c.id }); break;
    }
  }
  reach(t) {
    const S = this.S, s = S.s; t.done = true;
    switch (s.t) {
      case 'go': case 'use': case 'flee': if (s.fx && !t.chore) this.emit('fx', { k: s.fx, x: t.x, y: t.y + 1, z: t.z, s: 1 }); if (s.sfx) this.emit('sfx', { k: s.sfx }); this.complete(); break;
      case 'gather': {
        S.got++; this.run(t.item.post);
        this.streak = this.streakT > 0 ? this.streak + 1 : 1; this.streakT = 8;
        this.emit('pickup', { x: t.x, y: t.y + 1, z: t.z, n: S.got, of: S.need, streak: this.streak, k: s.fx });
        if (s.sfx) this.emit('sfx', { k: s.sfx });
        const fin = () => { if (S.got >= S.need) this.complete(); };
        if (t.item.say) { if (s.pick || s.quiet) { this.queueBark(t.item.say); fin(); } else this.speak(t.item.say, fin); } else fin();
        break;
      }
      case 'carry':
        if (t.stage === 0) { this.p.carry = this.p.hold = s.item; const q = this.at(s.to); S.tg = [{ x: q.x, y: q.y, z: q.z, actor: q.actor, verb: s.verb || 'Deliver', label: s.label2 || s.text, stage: 1, r: s.r }]; this.emit('pickup', { x: t.x, y: t.y + 1, z: t.z, n: 1, of: 1 }); if (s.mid) this.queueBark(parse(s.mid)); if (s.text2) this.emit('goal', { text: s.text2 }); }
        else { this.p.carry = this.p.hold = null; this.complete(); }
        break;
    }
  }
  get goalText() {
    const S = this.S; if (!S) return '';
    const s = S.s; if (S.phase !== 'main') return '';
    if (s.t === 'carry' && S.tg[0]?.stage === 1) return s.text2 || s.text;
    return s.text || '';
  }
  get progress() {
    const S = this.S; if (!S || S.phase !== 'main') return '';
    const s = S.s;
    if (s.t === 'gather') return `${S.got}/${S.need}`;
    if (s.t === 'endure') return `${Math.ceil(S.left)}s`;
    if (s.t === 'ride' && S.ride) return `${Math.floor(S.ride.d / S.ride.len * 100)}%`;
    if (s.t === 'follow' && S.waiting) return 'Waiting for you';
    if (s.limit) return `${Math.max(0, Math.ceil(s.limit - S.t))}s`;
    return '';
  }

  // ------------------------------------------------------------ frame
  update(dt, I = noInput()) {
    if (this.done) return;
    if (this.stop > 0) { this.stop -= dt; if (I.dodgeP) this.p.buf = T.bufferMs / 1000; return; }
    if (this.slow > 0) { this.slow -= dt; dt *= T.slowMoScale; }
    this.time += dt; this.stepT += dt; this.streakT -= dt;
    for (const j of this.jobs) if (j.cool > 0) j.cool -= dt;

    if (this.down) { this.down.t -= dt; if (this.down.t <= 0 || (I.useP && this.down.t < 1)) this.retry(); return; }
    if (this.card) { this.card.t += dt; if (this.card.t > this.card.dur || ((I.useP || I.skip) && this.card.t > 0.4)) { this.card = null; this.complete(true); } I = noInput(); }
    else if (this.shot) { const h = this.shot; h.t += dt; if (h.actor) { h.x = h.actor.x; h.z = h.actor.z; } if (h.t > h.dur || ((I.useP || I.skip) && h.t > 0.3)) { this.shot = null; this.complete(true); } I = noInput(); }
    else if (this.dlg) {
      const D = this.dlg; D.t += dt;
      if (!D.met && !D.line.beat) { D.met = true; this.settle(this.engage(D.list, D.i, D.line.sp.actor, D.skip)); }
      if (I.skip) this.skipAll();
      else if (D.line.beat) { if (D.t > D.dur || (I.useP && D.t > 0.3)) this.advance(); }
      else if (I.useP && D.t > 0.12) { const full = D.line.text.length / T.charsPerS; if (!D.v && D.t < full && !this.o.quick) D.t = full; else this.advance(); }
      else if ((this.o.auto || this.autoText || (D.v && this.o.follow !== false)) && D.t > D.dur) this.advance();
      I = { ...noInput(), cam: I.cam };
    } else if (this.ask) { this.ask.t += dt; if (I.pick >= 0 && this.ask.t > 0.25) this.choose(I.pick); I = { ...noInput(), cam: I.cam }; }
    else if (this.chore) { this.choreStep(dt, I); I = { ...noInput(), cam: I.cam }; }

    // passing remarks
    if (this.barks.length) { this.barks[0].t -= this.barks[0].v ? dt / (this.o.rate || 1) : dt; if (this.barks[0].t <= 0) this.barks.shift(); }
    while (!this.barks.length && this.barkQ.length && !this.dlg && !this.ask && !this.card && !this.holdBarks) {
      const l = this.barkQ.shift(); if (l.cmd) { this.cmd(l.cmd); continue; }
      const sp = this.speaker(l.who), v = this.voiced(l.who, l.text), dur = this.o.quick ? 0.3 : v ? v + T.voiceGapS : Math.max(T.barkMinS, 1 + l.text.length * T.linePerCharS);
      this.barks.push({ ...l, sp, t: dur, dur, v }); if (sp.actor) { sp.actor.talkT = dur; perform(sp.actor, actOf(this.o.act?.(lineKey(l.who, l.text)), l.em), dur, this.si, sp.actor === this.p); } this.emit('bark', { who: l.who, sp, text: l.text, key: lineKey(l.who, l.text) });
    }

    if (this.closing && !this.barkQ.length && !this.barks.length) { this.closing = false; this.finish(); return; }
    this.playerStep(dt, I);
    for (const a of this.actors.values()) this.actorStep(a, dt);
    if (this.done || this.down) return;
    this.stepUpdate(dt, I);
    if (this.done || this.down) return;
    this.interact(I, dt);
  }
  stepUpdate(dt, I) {
    const S = this.S; if (!S || S.phase !== 'main') return;
    const s = S.s, p = this.p;
    if (this.dlg) return;
    S.t += dt;
    for (const t of S.tg) {
      if (t.actor) { t.x = t.actor.x; t.y = t.actor.y; t.z = t.actor.z; }
      if (t.auto && !t.done) {
        const d = Math.hypot(t.x - p.x, t.z - p.z);
        if (s.pick && F.magnet && d < T.magnetM + 0.8) { t.x = damp(t.x, p.x, 8, dt); t.z = damp(t.z, p.z, 8, dt); }
        if (d < t.r + (t.actor ? t.actor.r : 0) && Math.abs(t.y - p.y) < 4) { this.reach(t); if (this.S !== S || S.phase !== 'main') return; }
      }
    }
    if (s.limit && !S.cp0) S.cp0 = [p.x, p.z, p.yaw];
    if (s.limit && S.t > s.limit) { this.stats.fails++; this.emit('toast', { text: s.why || 'Out of time. Try again.' }); if (S.cp0) this.place(p, S.cp0); S.t = 0; this.emit('warp'); }
    switch (s.t) {
      case 'wait': if (S.t >= s.s) this.complete(true); return;
      case 'ride': this.rideStep(dt, I); return;
      case 'resist': {
        S.v -= (s.drain || T.resistDrainPerS) * (this.assist ? 0.5 : 1) * dt;
        if (I.useP) { S.v += T.resistPerPress * (this.assist ? 1.6 : 1); this.emit('strain', { v: S.v }); }
        if (I.use && this.o.holdAssist) S.v += 0.6 * dt;
        S.v = clamp(S.v, 0.05, 1);
        if (S.v >= 1) { this.setPose(p, null); this.emit('fx', { k: 'burst', x: p.x, y: p.y + 1.2, z: p.z, s: 1 }); this.complete(); }
        return;
      }
      case 'endure': {
        const inZone = !S.zone || Math.hypot(p.x - S.zone.x, p.z - S.zone.z) < S.zone.r; S.out = !inZone;
        if (inZone) S.left -= dt * (this.o.quick ? 4 : 1);
        if (S.left <= 0) { this.complete(); return; }
        break;
      }
    }
    if (S.foes) {
      if (!S.lunger) S.lungeT -= dt;
      if (s.blasts) { S.blastT -= dt * this.pressure; if (S.blastT <= 0) { S.blastT = s.blasts * this.r.range(0.7, 1.3); this.fire(s.from ? { ...this.at(s.from), h: 3 } : null); const ahead = s.t === 'flee' ? 1 : 0; for (let i = 1; i < (s.volley || 1); i++) this.blast(p.x + p.vx * ahead + this.r.range(-6, 6), p.z + p.vz * ahead + this.r.range(-6, 6), s.blastR || T.blastRadiusM, s.warn || T.blastWarnS, s.blastK || 'blast'); } }
      for (const h of this.hazards) {
        h.t += dt;
        if (!h.done && h.t >= h.warn) {
          h.done = true; this.emit('blast', { x: h.x, y: h.y, z: h.z, r: h.r, k: h.k });
          const d = Math.hypot(p.x - h.x, p.z - h.z);
          if (d < h.r + T.bodyRadiusM * T.hurtRadiusK * 0.5) { if (!this.hurt(h.hit, h) && p.safeT > 0) this.dodged(); if (this.down) return; }
          else if (d < h.r + 2 && p.sinceDodge < 0.8) this.dodged();
        }
      }
      this.hazards = this.hazards.filter(h => h.t < h.warn + 0.3);
    }
    if (!this.hinted && this.stepT > T.hintAfterS && s.text && !S.foes) { this.hinted = true; this.emit('hint', { k: 'lost' }); }
  }
}
export const EMOTES = [['bow', 'At your service'], ['wave', 'Greetings'], ['salute', 'Acknowledged'], ['cheer', 'Splendid'], ['shrug', 'Insufficient data'], ['point', 'This way']];

// The story simulation: one moment at a time, with no rendering or DOM.
import { T, FEEL } from './tuning.js';
import { getSet } from './sets.js';
import { collide, findPath, clearLine } from './setkit.js';
import { CAST, base } from './cast.js';
import { ACTS } from './acts.js';
import { clamp, damp, turnTo, wrap, rng, approach, dist } from './util.js';

const DIRS = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
const SEATED = /^(sit|type|drive|play|lie|fsit)/;
export const isSeated = p => !!p && SEATED.test(p);

function pathLen(pts) { const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return L; }
export function along(pts, L, d) {
  d = clamp(d, 0, L[L.length - 1]); let i = 1; while (i < L.length - 1 && L[i] < d) i++;
  const a = pts[i - 1], b = pts[i], t = (d - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]);
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, ry: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}
function project(pts, L, x, z) {
  let best = 1e9, at = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = L[i] - L[i - 1] || 1e-6, t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (l * l), 0, 1);
    const d = Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z); if (d < best) { best = d; at = L[i - 1] + t * l; }
  }
  return at;
}

export class Game {
  /** opts: duration(line) -> seconds or 0, found(moment, i), quick, assist, auto */
  constructor(moments, opts = {}) {
    this.moments = moments; this.o = opts; this.events = []; this.score = 0; this.assist = !!opts.assist; this.auto = !!opts.auto; this.quick = !!opts.quick;
    this.autoAdvance = true; this.toggleHold = false; this.idx = -1; this.time = 0; this.stats = { details: 0, perfect: 0, moments: 0 };
  }
  emit(type, d = {}) { this.events.push({ type, ...d }); if (this.events.length > 200) this.events.shift(); }
  award(n, why) { if (this.mo.o.quiet) { if (why !== 'act') this.emit('award', { n: 0, why }); return; } if (this.bonus) n *= 2; this.score += n; this.gained += n; if (why === 'perfect') this.stats.perfect++; this.emit('award', { n, why }); }

  // ------------------------------------------------------------ setup
  /** `from` is a bookmark returned by bookmark(): the moment is replayed silently up to it. */
  load(i, from = null) {
    this.idx = clamp(i, 0, this.moments.length - 1);
    const mo = this.mo = this.moments[this.idx], set = this.set = getSet(mo.set);
    this.r = rng(mo.id); this.t = 0; this.actors = new Map(); this.marks = {}; this.slot = 0; this.used = [];
    this.queue = mo.steps.slice(); this.side = []; this.line = null; this.choice = null; this.task = null; this.act = null; this.block = null;
    this.phase = 'play'; this.hold = 0; this.sight = false; this.buf = -9; this.target = null; this.stuck = 0; this.shown = {}; this.fx = {}; this.camOn = null; this.swarm = 0;
    this.locked = !!mo.o.lock || !!set.noBody; this.gained = 0; this.latch = false; this.walkTo = null; this.revealT = 0;
    const start = set.anchors[mo.o.at] || set.anchors.start;
    this.me = this.spawn(mo.o.me || 'billy', start, 'me');
    if (set.roomDim && !mo.o.at && !this.locked && !mo.o.pose) { // step in from the wall so the camera has room behind
      const R = set.roomDim, e = this.me, fx = Math.sin(e.ry), fz = Math.cos(e.ry);
      const back = Math.min(fx > 0.1 ? (e.x - R.x + R.w / 2) / fx : fx < -0.1 ? (R.x + R.w / 2 - e.x) / -fx : 9, fz > 0.1 ? (e.z - R.z + R.d / 2) / fz : fz < -0.1 ? (R.z + R.d / 2 - e.z) / -fz : 9);
      const depth = Math.abs(fx) * R.w + Math.abs(fz) * R.d, want = Math.min(2.3, depth * 0.4) - back;
      for (let s = 0.2; s <= want; s += 0.2) { const x = e.x + fx * 0.2, z = e.z + fz * 0.2; if (set.blocked(x, z, 0.35) || mo.cast.some(c => { const a = set.anchors[c.at]; return a && Math.hypot(a.x - x, a.z - z) < 1.2; })) break; e.x = x; e.z = z; }
    }
    if (mo.o.pose) this.me.pose = mo.o.pose;
    if (mo.o.gait) this.me.gait = mo.o.gait;
    this.me.hidden = !!set.noBody;
    if (!this.locked && this.me.seated) this.stand(this.me);
    for (const c of mo.cast) this.spawn(c.who, this.mark(c.at), base(c.who), c.pose);
    this.props = [];
    if (mo.o.prop) { const [m, at] = String(mo.o.prop).split('@'); const a = this.mark(at); this.props.push({ m, x: a.x, z: a.z, ry: Math.atan2(this.me.x - a.x, this.me.z - a.z) }); }
    this.details = mo.details.map((d, k) => { const a = this.mark(d.at === '_' ? '_d' + k : d.at, true); return { ...d, i: k, x: a.x, z: a.z, y: a.y ?? 1.3, ref: a.ref, found: !!this.o.found?.(this.idx, k) }; });
    this.beat = 0; this.picks = 0; this.npicks = 0; this.climbed = false; this.replay = null; this.past = [];
    this.emit('load', { i: this.idx });
    if (from && from.step > 0) this.fastForward(from); else this.run();
  }

  /** Where the player is inside this moment. */
  bookmark() { return { step: this.phase === 'play' ? Math.max(0, this.beat - 1) : this.beat, picks: this.picks, pts: this.gained }; }
  fastForward(from) {
    const keep = this.events.length, perfect = this.stats.perfect;
    this.replay = from; this.run();
    for (let n = 0; n < 500 && this.replay; n++) {
      if (this.choice) { const k = (from.picks >> (2 * this.npicks)) & 3; this.choose(this.choice.opts[k] ? k : 0); }
      else if (this.task) this.finishNow();
      else break;
    }
    this.replay = null; this.events.length = keep;
    this.score -= this.gained; this.gained = this.mo.o.quiet ? 0 : from.pts || 0; this.score += this.gained; this.stats.perfect = perfect;
    for (const e of this.actors.values()) if (e.follow) { const f = this.set.free(this.me.x + (e.follow % 2 ? 1.2 : -1.2), this.me.z + 0.8, 0.3); e.x = f.x; e.z = f.z; }
    if (this.line) this.emit('line', { line: this.line });
    if (this.task) this.emit('task', { task: this.task });
    if (this.choice) this.emit('choice', { c: this.choice });
    if (this.phase === 'ready') this.emit('ready');
  }
  /** Complete the current task at once, leaving everyone where it would have. */
  finishNow() {
    const t = this.task, me = this.me, sp = t.spots[t.spots.length - 1];
    if (t.v === 'follow') { const p = along(t.pts, t.L, t.d1), q = along(t.pts, t.L, t.d1 - 2.5); Object.assign(t.e, { x: p.x, z: p.z, ry: p.ry, led: false }); Object.assign(me, { x: q.x, z: q.z, ry: q.ry }); }
    else if (t.v === 'drive' || t.v === 'pipe') { t.d = t.tot; t.sp = 0; this.place(t); }
    else if (sp && !sp.remote && !sp.self && !sp.screen && !this.locked && ['go', 'use', 'all', 'search', 'sneak', 'gather'].includes(t.v)) {
      const d = dist(me, sp) || 1, k = Math.min(d, 1.1) / d, f = this.set.free(sp.x + (me.x - sp.x) * k, sp.z + (me.z - sp.z) * k, 0.35);
      me.x = f.x; me.z = f.z; me.ry = Math.atan2(sp.x - me.x, sp.z - me.z);
    } else if (sp && t.v === 'look' && !me.seated && !this.locked && dist(me, sp) > 0.5) me.ry = Math.atan2(sp.x - me.x, sp.z - me.z);
    for (const k in t.s.on || {}) for (const s of t.s.on[k]) if (s.t === 'cmd') this.cmd(s, true); else this.past.push(s);
    this.done();
  }

  spawn(id, a, key, pose) {
    const c = CAST[id] || CAST.billy;
    const e = { key, id, look: c.look, name: c.name, x: a.x, z: a.z, y: a.y || 0, abs: !!a.abs, ry: a.ry || 0, pose: pose || a.pose || null, speed: 0, vx: 0, vz: 0, path: null, gait: c.look?.gait || null, out: !!a.out, lift: 0 };
    e.seated = !!a.seat || isSeated(e.pose);
    if (!e.seated && !e.out && !this.set.noBody) { const f = this.set.free(e.x, e.z, 0.3); e.x = f.x; e.z = f.z; }
    if (e.look?.wear?.includes('muff') && !e.pose) e.idle = 'hold';
    this.actors.set(key, e); this.used.push(e);
    return e;
  }
  stand(e) { if (!e.seated) return; e.seated = false; e.pose = null; e.y = 0; const f = this.set.free(e.x, e.z, 0.35); e.x = f.x; e.z = f.z; }
  who(k) { return k === 'me' ? this.me : this.actors.get(base(k)) || (base(k) === base(this.me.id) ? this.me : null); }
  center() { const b = this.set.bounds; return { x: (b[0] + b[2]) / 2, z: (b[1] + b[3]) / 2 }; }

  /** Resolve an anchor name, an actor, or a generated mark. */
  mark(name, forDetail) {
    const set = this.set, me = this.me;
    if (name === 'me' || name === 'door' && !set.anchors.door || name === 'tray') return { x: me.x, z: me.z, ry: me.ry, self: true };
    if (set.anchors[name] && !(this.actors.has(name) && forDetail)) return set.anchors[name];
    const e = this.actors.get(name); if (e) return { x: e.x, z: e.z, ry: e.ry, ref: e, y: e.y + (e.look?.critter === 'giraffe' ? 4 : 1.5) };
    if (this.marks[name]) return this.marks[name];
    let m;
    if (DIRS[name] || name === 'back') { const d = DIRS[name] || [-Math.sin(me.ry), -Math.cos(me.ry)]; m = { x: me.x + d[0] * 40, z: me.z + d[1] * 40, y: 8, out: true }; }
    else if (name.startsWith('near')) {
      const k = +(name.slice(4) || 1) - 1, R = set.indoor ? 1.3 : 1.9;
      for (let j = 0; j < 24; j++) {
        const a = me.ry + [1.3, -1.3, 2.2, -2.2, 0.7, -0.7][(k + j) % 6] + j * 0.4, r = R + Math.floor(j / 6) * 0.5, x = me.x + Math.sin(a) * r, z = me.z + Math.cos(a) * r;
        if (!set.blocked(x, z, 0.35) && !this.used.some(u => Math.hypot(u.x - x, u.z - z) < 0.8)) { m = { x, z, ry: Math.atan2(me.x - x, me.z - z) }; break; }
      }
      if (!m) { const f = set.free(me.x + 1 + k * 0.5, me.z + 0.5); m = { ...f, ry: Math.atan2(me.x - f.x, me.z - f.z) }; }
    } else {
      // spread generated marks through the reachable middle distance
      const S = set.slots, lim = set.indoor ? 1e9 : 26;
      let cand = S.filter(s => dist(s, me) < lim && dist(s, me) > 1.5 && !this.used.some(u => dist(u, s) < 1.2) && !Object.values(this.marks).some(u => dist(u, s) < 1.5));
      if (!cand.length) cand = S;
      const pickN = Math.min(cand.length, 8), k0 = this.slot++ * 3 + (forDetail ? 1 : 0); let s = cand[k0 % pickN];
      if (!this.locked) for (let j = 0; j < cand.length; j++) { const c = cand[j < pickN ? (k0 + j) % pickN : j]; if (findPath(set, me.x, me.z, c.x, c.z)) { s = c; break; } }
      m = { x: s.x, z: s.z, ry: s.ry, y: forDetail ? 1.2 : undefined, gen: true };
      if (!forDetail) delete m.y;
    }
    return (this.marks[name] = m);
  }

  // ------------------------------------------------------------ script flow
  get speaking() { return !!this.line || this.side.length > 0; }
  interject(steps) { this.side.push(...steps); if (!this.line) this.pumpSide(); }
  pumpSide() {
    while (this.side.length && !this.line) { const s = this.side.shift(); if (s.t === 'cmd') this.cmd(s, true); else if (s.t === 'say') this.say(s, true); }
  }
  say(s, side = false, detail = null) {
    const d = this.o.duration?.(s) || 0;
    const dur = this.quick ? 0.05 : d || Math.max(T.minLineSec, s.text.length / T.readCharsPerSec);
    this.line = { ...s, t: 0, dur, voiced: d > 0, side, detail };
    const e = s.who === 'n' ? null : this.who(s.who); this.line.actor = e;
    this.emit('line', { line: this.line });
  }
  endLine() {
    if (!this.line) return;
    const l = this.line; this.line = null; this.emit('lineEnd', { line: l });
    if (this.side.length) this.pumpSide();
    if (!this.line && !this.task && !this.choice) this.run();
  }
  run() {
    while (!this.line && !this.task && !this.choice && !this.block && this.phase === 'play') {
      const s = this.queue.shift();
      if (!s) { this.phase = 'ready'; this.hold = 0; this.emit('ready'); return; }
      if (s.t !== 'cmd' && !s.extra) {
        if (this.replay && this.beat >= this.replay.step) this.replay = null;
        this.beat++;
        if (this.replay && s.t === 'say') { this.past.push(s); continue; }
      }
      if (s.t === 'say') this.say(s);
      else if (s.t === 'cmd') this.cmd(s);
      else if (s.t === 'choose') { this.choice = s; this.emit('choice', { c: s }); }
      else if (s.t === 'do') this.begin(s);
    }
  }
  choose(i) {
    const c = this.choice; if (!c || !c.opts[i]) return;
    this.picks |= (i & 3) << (2 * this.npicks++); this.choice = null; this.queue.unshift(c.opts[i].line, ...c.opts[i].steps); this.emit('chose', { i }); this.run();
  }

  cmd(s, side) {
    const [a, b, c] = s.args, e = this.who(a);
    switch (s.cmd) {
      case 'move': if (e) { this.stand(e); this.walk(e, this.mark(b)); if (this.replay) { e.x = e.goal.x; e.z = e.goal.z; e.path = null; e.ry = Math.atan2(this.me.x - e.x, this.me.z - e.z); } else if (!side && !this.quick) this.block = { e, t: 0 }; } break;
      case 'warp': if (e) { const m = this.mark(b); Object.assign(e, { x: m.x, z: m.z, y: m.y && !m.use ? m.y : 0, ry: m.ry || 0, pose: c || m.pose || null, path: null, speed: 0, vx: 0, vz: 0 }); e.seated = !!m.seat || isSeated(e.pose); if (e === this.me && e.seated) this.locked = true; this.emit('warped', { e }); } break;
      case 'pose': if (e) { e.pose = a && b === 'idle' ? null : b; e.seated = isSeated(e.pose) && e.seated; } break;
      case 'gone': if (e && e !== this.me) { this.actors.delete(e.key); this.emit('gone', { e }); } break;
      case 'add': for (const t of s.args) { const [w, rest] = t.split('@'), [at, pose] = rest.split(':'); const n = this.spawn(w, this.mark(at), base(w), pose); this.emit('added', { e: n }); } break;
      case 'follow': if (e) { this.stand(e); e.follow = [...this.actors.values()].filter(x => x.follow).length + 1; } break;
      case 'dress': if (e && CAST[b]) { e.id = b; e.look = CAST[b].look; e.gait = e.look.gait || null; e.idle = e.look.wear?.includes('muff') ? 'hold' : null; this.emit('dress', { e }); } break;
      case 'show': case 'hide': for (const id of s.args) { this.shown[id] = s.cmd === 'show'; this.emit('show', { id, on: s.cmd === 'show' }); } break;
      case 'light': this.shown[a] = true; this.emit('light', { id: a }); break;
      case 'fx': this.fx[a] = true; if (a === 'light') this.fx.dark = false; if (a === 'nofire') this.fx.fire = false; this.emit('fx', { k: a }); break;
      case 'cam': this.camOn = this.mark(a); this.emit('cam', { at: this.camOn }); break;
      case 'swarm': this.swarm = +a; this.emit('swarm', { v: +a }); break;
      default: this.emit(s.cmd, { k: a, args: s.args });
    }
  }

  walk(e, m, stop = 0) {
    const f = m.seat || m.out ? m : this.set.free(m.x, m.z, 0.35);
    e.path = findPath(this.set, e.x, e.z, f.x, f.z) || [[f.x, f.z]]; e.goal = f; e.stop = stop;
  }

  // ------------------------------------------------------------ tasks
  reach() { return this.set.indoor ? T.reachInM : T.reachOutM; }
  spot(name, key = name) {
    const m = this.mark(name);
    const t = { key, name, x: m.x, z: m.z, y: m.y ?? 1.2, ref: m.ref || null, self: !!m.self, m };
    if (m.seat) t.y = (m.y || 0) + 1;
    const f = this.set.free(m.x, m.z, 0.35); t.ax = f.x; t.az = f.z;
    return t;
  }
  begin(s) {
    const v = s.verb, me = this.me, task = this.task = { s, v, goal: s.goal, t: 0, spots: [] };
    this.stuck = 0; this.camOn = null;
    const movable = ['go', 'use', 'all', 'search', 'follow', 'sneak', 'dodge', 'glide', 'drive', 'gather'].includes(v);
    if (movable && !this.locked) this.stand(me);
    if (v === 'go' || v === 'use') task.spots = [this.spot(s.args[0])];
    else if (v === 'all' || v === 'search') { let n = 0; task.spots = s.args.join(',').split(',').map(a => a === '_' ? this.spot('_' + (++n)) : this.spot(a)); task.order = 0; }
    else if (v === 'look') { const sp = this.spot(s.args[0]); task.spots = [sp]; task.seen = 0; }
    else if (v === 'follow') {
      const e = this.who(s.args[0]); let pts = this.set.paths[s.args[1]];
      if (!pts) { const m = this.mark(s.args[1]); pts = [[e.x, e.z], ...(findPath(this.set, e.x, e.z, m.x, m.z) || [[m.x, m.z]])]; }
      const L = pathLen(pts), tot = L[L.length - 1], d0 = s.o.from ? s.o.from * tot : project(pts, L, e.x, e.z), d1 = (s.o.to || 1) * tot;
      this.stand(e); e.follow = 0; e.path = null;
      Object.assign(task, { e, pts, L, d: d0, d0, d1: Math.max(d1, d0 + 1), waiting: false });
      const p = along(pts, L, d0); if (dist(p, e) > 6) { e.x = p.x; e.z = p.z; }
      if (dist(me, e) > 14) { const q = along(pts, L, d0 - 2.5); me.x = q.x; me.z = q.z; me.ry = q.ry; }
      task.keys = Object.keys(s.on || {}).map(Number);
    } else if (v === 'sneak') { task.spots = [this.spot(s.args[0])]; task.w = this.who(s.args[1]); task.cyc = 0; task.state = 'calm'; task.seen = 0; task.from = { x: me.x, z: me.z }; task.ui = { kind: 'sneak' }; }
    else if (v === 'drive' || v === 'pipe') {
      let pts = v === 'pipe' ? [[0, 150], [0, -250]] : this.set.paths[s.args[0]];
      const L = pathLen(pts), stops = (this.set.stops || []).map(p => project(pts, L, p[0], p[1]));
      const kind = me.look?.critter;
      Object.assign(task, { pts, L, d: 0, tot: v === 'pipe' ? 400 : L[L.length - 1], off: 0, sp: 0, stops, si: 0, max: kind === 'toboggan' ? T.sledMps : kind === 'wagon' ? T.wagonMps : kind === 'flatcar' ? T.pipeMps : T.driveMps, ui: { kind: v } });
      if (v === 'pipe') task.dur = +s.args[0] || 10;
      this.place(task);
    } else if (v === 'gather' || v === 'glide') {
      const n = +s.args[0] || 5; task.kind = s.args[1] || 'ring'; task.got = 0; task.ui = { kind: v, what: task.kind, n, got: 0 };
      if (v === 'glide') { const pts = this.set.paths.loop, L = pathLen(pts); for (let i = 0; i < n; i++) { const p = along(pts, L, (i + 0.6) / n * L[L.length - 1]); task.spots.push({ key: '_' + (i + 1), x: p.x, z: p.z, y: 1.2, ax: p.x, az: p.z }); } }
      else if (this.locked) for (let i = 0; i < n; i++) task.spots.push({ key: '_' + (i + 1), x: (i % 3 - 1) * 0.55 + (i > 2 ? 0.12 : -0.1), z: (Math.floor(i / 3) - 0.5) * 0.7 + ((i % 2) - 0.5) * 0.2, screen: true, y: 0 });
      else for (let i = 0; i < n; i++) task.spots.push(this.spot('_g' + i, '_' + (i + 1)));
      task.cur = { x: 0, y: 0 };
    } else if (ACTS[v]) {
      this.act = new ACTS[v](this, s); task.ui = this.act.ui;
      const P = { type: null, hymn: 'play', dig: 'dig', jacks: 'exercise', clap: 'clap', laugh: 'laugh', hammer: 'work', pat: 'work', dance: null, scald: 'cower', cling: 'hang', surrender: 'surrender', offer: 'reach', share: 'reach', taste: 'hold', hand: 'hang', speech: 'present', march: null };
      const k = this.act.kind; if (P[k] && !me.seated) { me.actPose = k === 'hymn' ? 'carry' : P[k]; }
      if (v === 'climb') { me.actPose = 'hang'; const l = this.set.anchors.ladder; if (l) { me.x = l.x; me.z = l.z + 0.35; me.ry = Math.PI; } }
      if (v === 'dance') me.actPose = 'dance';
    }
    if (this.locked) for (const sp of task.spots) sp.remote = true;
    if (me.look?.ride) for (const sp of task.spots) if (v === 'use') sp.remote = true;
    this.emit('task', { task });
  }
  place(task) {
    const p = along(task.pts, task.L, task.d), me = this.me;
    me.x = p.x + Math.cos(p.ry) * task.off; me.z = p.z - Math.sin(p.ry) * task.off; me.ry = p.ry; me.speed = task.sp;
  }
  done() {
    const t = this.task; if (!t) return;
    this.task = null; this.act = null; this.target = null; this.me.actPose = null; this.me.path = null; this.stuck = 0;
    if (t.v === 'climb') { this.me.lift = 0; this.climbed = true; this.locked = true; }
    this.emit('taskDone', { task: t });
    // anything left unsaid in the activity still plays
    if (this.side.length) { this.queue.unshift(...this.side.map(s => ({ ...s, extra: true }))); this.side = []; }
    this.run();
  }
  trigger(sp) {
    const t = this.task; if (!t || sp.done) return;
    sp.done = true; this.emit('use', { sp, v: t.v });
    if (!sp.remote && !sp.self && !this.me.seated && t.v !== 'go') { this.me.face = Math.atan2(sp.x - this.me.x, sp.z - this.me.z); this.me.reachT = 0.5; }
    let key = sp.key;
    if (t.v === 'search') key = '_' + (++t.order); // found in a fixed order, the last one searched holds the prize
    if (t.v === 'gather' || t.v === 'glide') { t.got++; t.ui.got = t.got; this.award(T.ptsGood, 'good'); this.emit('gather', { sp, kind: t.kind, i: t.got }); }
    const left = t.spots.filter(x => !x.done).length;
    if (t.s.on?.[key]) this.interject(t.s.on[key]);
    if (!left) { if (t.v !== 'go' && t.v !== 'use' && t.v !== 'look') this.award(T.ptsAct, 'act'); t.closing = true; if (!this.speaking) this.done(); }
  }
  inspect(d) {
    if (!d || this.choice) return;
    if (!d.found) { d.found = true; this.stats.details++; this.award(T.ptsDetail, 'detail'); }
    this.emit('detail', { d });
    if (this.line && this.line.detail) { this.emit('lineEnd', { line: this.line }); this.line = null; }
    if (this.line) { this.side.push(d.line); return; }
    this.say(d.line, true, d);
  }

  // ------------------------------------------------------------ per step
  update(dt, inp = {}) {
    if (!this.mo) return;
    this.t += dt; this.time += dt;
    if (this.auto) inp = this.pilot(dt);
    if (inp.act) this.buf = this.time;
    this.sight = !!inp.sight; this.revealT -= dt; this.reveal = this.revealT > 0 || !!this.bonus;

    // dialogue
    if (this.line) {
      const l = this.line; l.t += dt;
      const skip = inp.skip || (inp.act && !this.task && (!l.side || !this.target || this.phase !== 'ready')) || (inp.act && this.task?.closing);
      if (skip && l.t * 1000 > (this.quick ? 0 : T.skipGuardMs)) { this.buf = -9; inp = { ...inp, act: false }; this.endLine(); }
      else if ((this.autoAdvance || this.quick || l.side) && l.t > l.dur + (this.quick ? 0 : T.lineGapSec)) this.endLine();
    } else if (this.side.length) this.pumpSide();
    if (this.choice && inp.pick >= 0) { this.choose(inp.pick); inp = { ...inp, pick: -1, act: false }; this.buf = -9; }
    if (this.block) { this.block.t += dt; if (!this.block.e.path || this.block.t > T.cmdWaitMaxSec || inp.skip) { const e = this.block.e; if (e.path) { e.x = e.goal.x; e.z = e.goal.z; e.path = null; } this.block = null; this.run(); } }

    const t = this.task;
    const canMove = !this.locked && !this.choice && (!t || (!this.act || this.act.free) && t.v !== 'drive' && t.v !== 'pipe') && !(this.line && !this.line.side && !t);
    this.canMove = canMove || (!!t && this.act instanceof ACTS.still && !this.locked);
    this.movePlayer(dt, this.canMove ? inp : {});
    for (const e of this.actors.values()) if (e !== this.me) this.moveNpc(dt, e);

    if (t) {
      t.t += dt; this.stuck += dt;
      if (FEEL.hints && this.stuck > T.hintAfterSec && !t.hinted) { t.hinted = true; this.emit('hint', { task: t }); }
      if (t.closing) { if (!this.speaking) this.done(); }
      else this.stepTask(dt, inp, t);
    }
    this.pick(inp);
    if (inp.detail !== undefined && this.details[inp.detail]) this.inspect(this.details[inp.detail]);

    if (this.phase === 'ready') {
      if (inp.act && this.toggleHold && !this.target) this.latch = !this.latch;
      const on = inp.hold || inp.leave || this.latch;
      if (!this.line) this.hold = clamp(this.hold + (on ? dt / T.unstuckHoldSec : -dt * 2), 0, 1);
      if (this.hold >= 1) this.leave();
    }
  }
  leave() {
    if (this.phase === 'leaving') return;
    this.phase = 'leaving'; this.latch = false; this.stats.moments++; this.award(T.ptsMoment, 'moment'); this.emit('leave', { i: this.idx });
  }
  /** Skip whatever is in progress (pause menu). */
  skipTask() { if (this.choice) this.choose(0); else if (this.task) { if (this.task.s.on) for (const k in this.task.s.on) if (!this.act?.fired.has(+k) && !this.task.spots.some(s => s.key === k && s.done) && !this.task.firedK?.has(+k)) this.side.push(...this.task.s.on[k]); this.done(); } }

  buffered(inp) { return inp.act || (FEEL.buffer && (this.time - this.buf) * 1000 < T.bufferMs); }

  pick(inp) {
    const me = this.me, t = this.task; let best = null, bd = 1e9;
    const R = this.reach();
    if (t && !t.closing && ['use', 'all', 'search'].includes(t.v)) for (const sp of t.spots) {
      if (sp.done) continue; this.track(sp);
      const d = sp.remote || sp.self ? 0 : Math.min(dist(me, sp) - (sp.m?.use || sp.m?.seat ? 0.5 : 0), dist(me, { x: sp.ax, z: sp.az }) + 0.6);
      const lim = R + (this.target === sp && FEEL.reachGrace ? T.reachGraceM : 0);
      if (d < lim && d < bd) { bd = d; best = sp; }
    }
    if (!best && !this.act && !(t && ['drive', 'pipe', 'gather', 'glide'].includes(t.v)) && !(this.line && !this.line.detail)) for (const d of this.details) {
      if (d.ref) { d.x = d.ref.x; d.z = d.ref.z; }
      if (this.line?.detail === d) continue;
      if (this.locked || me.look?.ride) break; // offered as a list
      const dd = dist(me, d); if (dd < T.detailReachM + (this.set.indoor ? -0.6 : 0.6) && dd < bd && (!d.found || this.sight)) { bd = dd; best = d; }
    }
    if (best !== this.target) { this.target = best; this.emit('target', { t: best }); }
    if (this.walkTo && (!me.path || this.walkTo.done)) { if (best === this.walkTo && !best.done) inp = { act: true }; this.walkTo = null; }
    else if (this.walkTo && best === this.walkTo) { inp = { act: true }; this.walkTo = null; me.path = null; }
    if (best && this.buffered(inp)) {
      if (this.phase === 'ready' && best.line && (inp.leave || !inp.act)) return;
      this.buf = -9;
      if (best.line) this.inspect(best); else this.trigger(best);
    } else if (inp.act && !this.act && this.canMove && !this.coop && !(t && ['look', 'drive', 'pipe'].includes(t.v)) && this.phase === 'play' && this.time - (this.denied || -9) > 0.6) { this.denied = this.time; this.emit('deny'); }
  }
  track(sp) { if (sp.ref) { sp.x = sp.ref.x; sp.z = sp.ref.z; sp.ax = sp.x; sp.az = sp.z; } }

  stepTask(dt, inp, t) {
    const me = this.me, v = t.v;
    if (this.act) {
      this.act.update(dt, inp); t.prog = this.act.prog;
      if (v === 'climb') me.lift = damp(me.lift, this.act.prog * 5, 6, dt);
      if (this.act.done) { t.closing = true; if (!this.speaking) this.done(); }
      return;
    }
    if (v === 'go') { const sp = t.spots[0]; this.track(sp); if (sp.remote || Math.min(dist(me, sp), Math.hypot(me.x - sp.ax, me.z - sp.az)) < T.arriveM + (this.set.indoor ? -0.5 : 0.8)) this.trigger(sp); }
    else if (v === 'look') {
      const sp = t.spots[0]; this.track(sp);
      const want = Math.atan2(sp.x - me.x, sp.z - me.z), err = inp.yaw === undefined ? 0 : Math.abs(wrap(want - inp.yaw));
      t.facing = err < 0.45 || sp.self || dist(me, sp) < 1;
      if (inp.act) t.forced = true;
      if (t.facing || t.forced) t.seen += dt * (t.forced ? 2 : 1); else t.seen = Math.max(0, t.seen - dt * 0.5);
      t.prog = Math.min(1, t.seen / 0.8);
      if (t.seen >= 0.8) this.trigger(sp);
    } else if (v === 'follow') {
      const e = t.e, gap = dist(me, e);
      if (gap > T.leadWaitM) t.waiting = true; else if (gap < T.leadResumeM) t.waiting = false;
      const go = !t.waiting && !(this.speaking && t.d > t.d1 - 3);
      const sp = go ? T.leadMps * (gap < 3 ? 1.15 : 1) : 0;
      t.d = Math.min(t.d1, t.d + sp * dt);
      const p = along(t.pts, t.L, t.d), k = Math.min(1, dt * 5), ox = e.x, oz = e.z;
      e.x += (p.x - e.x) * k; e.z += (p.z - e.z) * k; e.speed = damp(e.speed, Math.hypot(e.x - ox, e.z - oz) / dt, 10, dt);
      e.ry = turnTo(e.ry, go ? p.ry : Math.atan2(me.x - e.x, me.z - e.z), 6, dt); e.led = true;
      t.prog = (t.d - t.d0) / (t.d1 - t.d0);
      t.firedK = t.firedK || new Set();
      t.keys.forEach((key, i) => { if (!t.firedK.has(key) && t.prog > (i + 0.5) / (t.keys.length + 0.3)) { t.firedK.add(key); this.interject(t.s.on[key]); } });
      if (t.d >= t.d1) { e.led = false; e.speed = 0; this.award(T.ptsAct, 'act'); t.closing = true; if (!this.speaking) this.done(); }
    } else if (v === 'sneak') {
      const calm = T.sneakCalmSec * (this.assist ? 1.5 : 1), warn = T.sneakWarnSec, cyc = calm + warn + T.sneakWatchSec;
      t.cyc = (t.cyc + dt) % cyc; const st = t.cyc < calm ? 'calm' : t.cyc < calm + warn ? 'warn' : 'watch';
      if (st !== t.state) { t.state = st; this.emit('sneak', { st }); }
      t.ui.state = st; t.ui.left = st === 'calm' ? 1 - t.cyc / calm : st === 'warn' ? 1 - (t.cyc - calm) / warn : 0;
      if (t.w) { const to = Math.atan2(me.x - t.w.x, me.z - t.w.z); t.w.ry = turnTo(t.w.ry, st === 'calm' ? to + 2.6 : to, 5, dt); }
      if (st === 'watch' && me.speed > 0.6) t.seen += dt; else t.seen = Math.max(0, t.seen - dt);
      if (t.seen > T.sneakGraceSec) {
        t.seen = 0; t.cyc = 0; this.emit('caught', {});
        const dx = t.from.x - me.x, dz = t.from.z - me.z, d = Math.hypot(dx, dz) || 1, k = Math.min(d, T.sneakPushM);
        const f = this.set.free(me.x + dx / d * k, me.z + dz / d * k); me.x = f.x; me.z = f.z; me.path = null; me.vx = me.vz = 0;
      }
      const sp = t.spots[0]; if (Math.min(dist(me, sp), Math.hypot(me.x - sp.ax, me.z - sp.az)) < this.reach()) this.trigger(sp);
    } else if (v === 'drive') {
      const thr = inp.y || 0, want = thr < -0.3 ? t.max * 0.3 : thr > 0.3 || inp.hold ? t.max : t.max * 0.6;
      t.sp = approach(t.sp, this.quick ? 200 : want, (this.quick ? 500 : T.driveAccel) * dt);
      t.d = Math.min(t.tot, t.d + t.sp * dt);
      const lane = t.max === T.wagonMps ? T.wagonLaneM : t.max === T.sledMps ? T.sledLaneM : T.driveLaneM;
      t.off = clamp(t.off - (inp.x || 0) * T.driveSteerMps * dt, -lane, lane); t.steer = damp(t.steer || 0, inp.x || 0, 6, dt);
      this.place(t); t.prog = t.d / t.tot; t.ui.speed = t.sp;
      while (t.si < t.stops.length && t.d >= t.stops[t.si]) { (t.firedK = t.firedK || new Set()).add(t.si); if (t.s.on?.[t.si]) this.interject(t.s.on[t.si]); t.si++; }
      if (t.d >= t.tot) { me.speed = 0; for (const k in t.s.on || {}) if (!t.firedK?.has(+k)) this.interject(t.s.on[k]); this.award(T.ptsAct, 'act'); t.closing = true; if (!this.speaking) this.done(); }
    } else if (v === 'pipe') {
      t.el = (t.el || 0) + dt; const surge = [0.3, 2.2, 0, 1.2, 2.6, 0.2][Math.floor(t.el / 1.7) % 6];
      t.sp = damp(t.sp, surge * t.max, 2, dt); t.d += t.sp * dt; this.place(t); t.prog = Math.min(1, t.el / t.dur);
      t.look = clamp((t.look || 0) - (inp.x || 0) * dt, -0.5, 0.5);
      if (t.prog >= 1) { this.award(T.ptsAct, 'act'); this.done(); }
    } else if (v === 'gather' || v === 'glide') {
      if (t.spots[0].screen) {
        // the moments sit in a row along the bottom edge; left and right move along it
        const n = t.spots.length, dir = Math.abs(inp.x || 0) > 0.5 ? Math.sign(inp.x) : 0;
        const step = d => { for (let k = 0; k < n; k++) { t.sel = (t.sel + d + n) % n; if (!t.spots[t.sel].done) break; } };
        if (t.sel === undefined) t.sel = 0;
        if (dir && dir !== t.dir) step(dir); t.dir = dir;
        if (inp.spot !== undefined && t.spots[inp.spot]) this.trigger(t.spots[inp.spot]);
        else if (inp.act && !t.spots[t.sel].done) this.trigger(t.spots[t.sel]);
        if (t.spots[t.sel].done) step(1);
      } else for (const sp of t.spots) { if (sp.done) continue; if (dist(me, sp) < (v === 'glide' ? T.glideRadiusM : T.gatherRadiusM)) { this.trigger(sp); break; } if (v === 'glide') break; } // rings in order
      t.prog = t.got / t.spots.length;
    }
  }

  stagger(h) {
    const me = this.me; let dx = me.x - h.x, dz = me.z - h.z; const d = Math.hypot(dx, dz) || 1; if (d < 0.05) { dx = 1; dz = 0; }
    me.vx = dx / d * 6; me.vz = dz / d * 6; me.stun = 0.35;
  }

  movePlayer(dt, inp) {
    const me = this.me, t = this.task;
    if (t && (t.v === 'drive' || t.v === 'pipe')) return;
    let wx = inp.wx, wz = inp.wz;
    if (wx === undefined) { const yaw = inp.yaw ?? me.ry, x = inp.x || 0, y = inp.y || 0; wx = Math.sin(yaw) * y - Math.cos(yaw) * x; wz = Math.cos(yaw) * y + Math.sin(yaw) * x; }
    let m = Math.hypot(wx, wz);
    if (m > 0.05) { me.path = null; me.face = null; this.walkTo = null; }
    else if (me.path && this.canMove) { // click to move
      const [px, pz] = me.path[0], d = Math.hypot(px - me.x, pz - me.z);
      if (d < 0.25) { me.path.shift(); if (!me.path.length) me.path = null; } else { wx = (px - me.x) / d; wz = (pz - me.z) / d; m = 1; }
    }
    if (m > 1) { wx /= m; wz /= m; m = 1; }
    const set = this.set, glide = t?.v === 'glide';
    let top = me.look?.critter === 'giraffe' ? T.giraffeMps : set.surface === 'water' ? T.floatMps : glide ? T.glideMps : me.gait === 'surrenderWalk' ? T.marchMps
      : set.indoor ? (inp.run ? T.runInMps : T.walkInMps) : (inp.run ? T.runOutMps : T.walkOutMps);
    if (FEEL.surfaces && set.surface === 'mud') top *= T.mudScale;
    if (t?.v === 'sneak') top = Math.min(top, 2.6);
    const ice = glide || (FEEL.surfaces && set.surface === 'ice');
    // dodge burst
    me.cool = (me.cool || 0) - dt; me.burst = (me.burst || 0) - dt; me.stun = (me.stun || 0) - dt; me.reachT = (me.reachT || 0) - dt;
    if (this.act?.free && (inp.act || inp.dash) && me.cool <= 0) {
      const a = m > 0.1 ? Math.atan2(wx, wz) : me.ry; me.vx = Math.sin(a) * T.dodgeBurstMps; me.vz = Math.cos(a) * T.dodgeBurstMps; me.burst = T.dodgeBurstSec; me.cool = T.dodgeCoolSec; me.ry = a; this.emit('dash');
    }
    if (me.burst > 0 || me.stun > 0) { if (me.stun > 0) { me.vx *= Math.exp(-8 * dt); me.vz *= Math.exp(-8 * dt); } }
    else {
      const tx = wx * top, tz = wz * top, back = !ice && tx * me.vx + tz * me.vz < 0;
      const acc = top / (m > 0.05 ? (ice ? T.iceAccelSec : T.accelSec) : (ice ? T.iceStopSec : T.stopSec)) * dt * (back ? T.reverseBoost : 1), dx = tx - me.vx, dz = tz - me.vz, dl = Math.hypot(dx, dz);
      if (dl <= acc) { me.vx = tx; me.vz = tz; } else { me.vx += dx / dl * acc; me.vz += dz / dl * acc; }
    }
    const ox = me.x, oz = me.z;
    if (Math.abs(me.vx) + Math.abs(me.vz) > 1e-4 && !me.seated) {
      me.x += me.vx * dt; me.z += me.vz * dt; collide(set, me, T.bodyRadiusM);
      for (const e of this.actors.values()) if (e !== me && !e.seated && !e.follow && !e.led && e.look && e.look.body !== 'sparrow') {
        const dx = me.x - e.x, dz = me.z - e.z, d = Math.hypot(dx, dz), r = e.look.critter === 'giraffe' || e.look.body === 'horse' ? 1.1 : 0.55;
        if (d < r && d > 1e-4) { me.x = e.x + dx / d * r; me.z = e.z + dz / d * r; }
      }
      collide(set, me, T.bodyRadiusM);
    }
    me.speed = Math.hypot(me.x - ox, me.z - oz) / dt;
    if (glide && me.speed > 1.5) me.ry = turnTo(me.ry, Math.atan2(me.vx, me.vz), 6, dt);
    else if (m > 0.1 && me.stun <= 0) me.ry = turnTo(me.ry, Math.atan2(wx, wz), ice ? 5 : T.turnPerSec, dt);
    else if (me.face != null && !me.seated && !(this.set.cam.r && this.line?.actor && me.reachT <= 0)) me.ry = turnTo(me.ry, me.face, 8, dt);
    else if (this.line?.actor && this.line.actor !== me && !me.seated && !this.locked) me.ry = turnTo(me.ry, Math.atan2(this.line.actor.x - me.x, this.line.actor.z - me.z), 4, dt);
    else if (this.line?.actor === me && this.set.cam.r && !me.seated && !this.locked) { for (const o of this.actors.values()) if (o.out) { me.ry = turnTo(me.ry, Math.atan2(o.x - me.x, o.z - me.z), 4, dt); break; } }
  }

  moveNpc(dt, e) {
    if (e.led) return;
    let sp = 0, tx, tz;
    if (e.follow) {
      const me = this.me, side = e.follow % 2 ? 1 : -1, back = T.followGapM * 0.6 + Math.floor((e.follow - 1) / 2) * 1.2, w = 1.3;
      tx = me.x - Math.sin(me.ry) * back + Math.cos(me.ry) * side * w; tz = me.z - Math.cos(me.ry) * back - Math.sin(me.ry) * side * w;
      const d = Math.hypot(tx - e.x, tz - e.z), dm = dist(me, e);
      if (d > 25) { e.x = tx; e.z = tz; } else if ((dm > 2.6 || dm < 0.9 || (me.speed > 0.5 && d > 0.8) || (e.speed > 0.5 && d > 0.4)) && d > 0.2) sp = Math.min(6, d * 1.6 + 0.6);
    } else if (e.path) {
      [tx, tz] = e.path[0]; const d = Math.hypot(tx - e.x, tz - e.z);
      if (d < 0.15) { e.path.shift(); if (!e.path.length) { e.path = null; e.ry = Math.atan2(this.me.x - e.x, this.me.z - e.z); } } else sp = Math.min(T.npcMps * 1.4, d * 4 + 0.6);
    }
    if (sp > 0) {
      const d = Math.hypot(tx - e.x, tz - e.z), s = Math.min(d, sp * dt);
      e.x += (tx - e.x) / d * s; e.z += (tz - e.z) / d * s; if (e.follow) collide(this.set, e, 0.25);
      e.ry = turnTo(e.ry, Math.atan2(tx - e.x, tz - e.z), 8, dt);
    } else if (e.out && this.set.cam.r && this.line && !this.set.indoor) e.ry = turnTo(e.ry, Math.atan2(this.me.x - e.x, this.me.z - e.z), 3, dt);
    else if (!e.seated && !e.out && this.line && !e.pose && this.task?.w !== e && e.look?.body && !['dog', 'horse', 'beagle', 'sparrow'].includes(e.look.body)) {
      const o = this.line.actor === e ? this.me : this.line.actor;
      if (o && o !== e && dist(o, e) < 8) e.ry = turnTo(e.ry, Math.atan2(o.x - e.x, o.z - e.z), 3, dt);
    }
    e.speed = damp(e.speed, sp, 10, dt);
  }

  /** Where the objective marker should point. */
  goal() {
    const t = this.task; if (!t || t.closing) return null;
    if (t.v === 'follow') return { x: t.e.x, z: t.e.z, y: 2.1 };
    if (t.v === 'drive' || t.v === 'pipe') return null;
    if (t.v === 'glide') return t.spots.find(s => !s.done) || null;
    let best = null, bd = 1e9;
    for (const sp of t.spots) if (!sp.done && !sp.screen && !sp.self) { this.track(sp); const d = dist(this.me, sp); if (d < bd) { bd = d; best = sp; } }
    return best;
  }
  goTo(x, z, then = null) { if (!this.canMove) return; const f = this.set.free(x, z, 0.35); this.me.path = findPath(this.set, this.me.x, this.me.z, f.x, f.z); this.walkTo = then; }

  // ------------------------------------------------------------ autopilot
  pilot(dt) {
    const t = this.task, me = this.me;
    if (this.choice) return { pick: 0 };
    if (this.phase === 'ready') return this.line ? { skip: true } : { leave: true };
    if (!t) return this.quick ? { skip: true } : {};
    if (t.closing) return this.quick ? { skip: true } : {};
    if (this.act) return this.act.auto();
    if (t.v === 'drive') return { y: 1 };
    if (t.v === 'look') return { act: true };
    if (t.v === 'pipe') return {};
    if (t.spots[0]?.screen) return t.t > 0.3 && (!this.speaking || this.quick) ? { act: Math.floor(t.t * 4) !== Math.floor((t.t - dt) * 4) } : {};
    if (this.target && !this.target.line && ['use', 'all', 'search'].includes(t.v)) return { act: true };
    if (t.v === 'sneak' && t.state !== 'calm') return {};
    let gx, gz;
    if (t.v === 'follow') { gx = t.e.x; gz = t.e.z; if (dist(me, t.e) < 2.5) return {}; }
    else { const g = this.goal(); if (!g) return {}; gx = g.ax ?? g.x; gz = g.az ?? g.z; }
    this.repath = (this.repath || 0) - dt;
    if (!this.ap || this.repath <= 0 || this.apFor !== t) { this.ap = clearLine(this.set, me.x, me.z, gx, gz, 0.28) ? [[gx, gz]] : findPath(this.set, me.x, me.z, gx, gz) || [[gx, gz]]; this.repath = 1.5; this.apFor = t; }
    while (this.ap.length > 1 && Math.hypot(this.ap[0][0] - me.x, this.ap[0][1] - me.z) < 0.35) this.ap.shift();
    const [px, pz] = this.ap[0], d = Math.hypot(px - me.x, pz - me.z) || 1;
    return { wx: (px - me.x) / d, wz: (pz - me.z) / d, run: true };
  }
}

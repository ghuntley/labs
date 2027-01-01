// The shared heist. One authoritative copy runs in the browser when alone and
// on the hub when a crew gathers. No DOM, no clocks of its own.
import { T, F, ROLES, FOES, FOE_IDS, CONTRACTS, LEVELS, TOTEMS } from './tuning.js';
import { buildLevels, instance, roomAt } from './levels.js';
import { Solids, makeBody, moveBody, walk, getU, getV, setUV, setGravity, unstick } from './physics.js';
import { rng, clamp, approach, toU, toV, wX, wY, UX, UY, RX, RY, sign } from './util.js';

export const PH = { HEIST: 0, ESCAPE: 1, KICK: 2, WON: 3, LOST: 4 };
export const FST = ['idle', 'move', 'wind', 'act', 'rec', 'stun', 'hurt', 'held', 'dead', 'spawn', 'hidden'];
const ratio = (from, to) => T.dilation[to] / T.dilation[from];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Where a body's centre sits when standing on an object's spot.
export const standX = o => o.x + UX[o.g || 0] * T.bodyHalfHM;
export const standY = o => o.y + UY[o.g || 0] * T.bodyHalfHM;

export function channelTime(o) {
  switch (o.type) {
    case 'whisper': return T.whisperS;
    case 'seam': return T.foldS;
    case 'sabotage': return T.sabotageS;
    case 'vault': return T.plantS;
    case 'drop': case 'lift': return T.descendS;
    case 'rig': return 0.3;
    default: return 0;
  }
}

// ---------------------------------------------------------------- shared queries (world and mirror)
export class LevelState {
  constructor(L) {
    this.L = L; this.idx = L.idx;
    this.boxes = instance(L);
    this.S = new Solids(this.boxes);
    this.grp = 0; this.done = 0; this.whispers = 0;
    this.prog = L.objs.map(() => 0);
    this.rooms = L.rooms.map(() => 0);
    this.open = L.idx === 0; this.sus = 0; this.hold = T.sleeperMax;
    this.callCd = 0; this.steadyCd = 0; this.revealT = 0; this.slabs = [];
    this.revealed = false; this.boss = 0; // 0 waiting, 1 fighting, 2 banished
    for (const g of L.groups) if (g.init) this.grp |= 1 << g.id;
    this.applyGroups();
  }
  on(g) { return !!(this.grp & (1 << g)); }
  isDone(id) { return !!(this.done & (1 << id)); }
  applyGroups() { for (const b of this.boxes) if (b.grp !== undefined) b.on = this.on(b.grp); }
  setSlabs(slabs) {
    this.slabs = slabs;
    this.S.extra = slabs.map(s => slabBox(s));
  }
  gravAt(x, y) { const r = roomAt(this.L, x, y); return r ? this.rooms[r.id] : 0; }
}
export function slabBox(s) {
  const len = ROLES[1].lenM / 2, th = 0.35, g = s.g;
  // top surface passes through (x, y)
  const ax = s.x + wX(g, -len, 0), ay = s.y + wY(g, -len, 0), bx = s.x + wX(g, len, -th), by = s.y + wY(g, len, -th);
  return { x0: Math.min(ax, bx), y0: Math.min(ay, by), x1: Math.max(ax, bx), y1: Math.max(ay, by), one: g, m: 'slab' };
}

// What pressing "use" here would do, or null. Shared by client prompts and the sim.
export function usable(W, m, o) {
  const lv = W.levels[m.lvl];
  if (!o || lv.isDone(o.id) && o.type !== 'drop') return null;
  switch (o.type) {
    case 'whisper': case 'seam': case 'sabotage': return W.phase === PH.HEIST ? { ok: true, label: o.label || 'Take the whisper' } : null;
    case 'cache':
      if (o.grp !== undefined && lv.on(o.grp) === !!o.inv) return null;
      return { ok: true, label: 'Take the keepsake' };
    case 'drop':
      if (W.phase !== PH.HEIST) return null;
      if (lv.whispers < T.whisperNeed) return { ok: false, label: `Need ${T.whisperNeed} whispers (${lv.whispers}/${T.whisperNeed})` };
      return { ok: true, label: `${o.label} · ${LEVELS[m.lvl + 1].name}` };
    case 'lift': return W.phase === PH.HEIST ? { ok: true, label: o.label } : null;
    case 'rig':
      if (W.phase !== PH.HEIST || W.front <= m.lvl) return null;
      return lv.steadyCd > 0 ? { ok: false, label: `Steadying in ${Math.ceil(lv.steadyCd)}s` } : { ok: true, label: 'Steady the dream below' };
    case 'vault':
      if (W.phase !== PH.HEIST) return null;
      if (lv.boss < 2) return { ok: false, label: 'The Shade guards the vault' };
      if (lv.revealed) return o.truth ? { ok: true, label: 'Plant the idea' } : null;
      return { ok: true, label: 'Open this vault' };
    default: return null;
  }
}
export function nearestUse(W, m, x = m.x, y = m.y) {
  const lv = W.levels[m.lvl];
  if (!lv) return null;
  let best = null, bd = T.useRangeM;
  for (const o of lv.L.objs) {
    if (o.type === 'vial' || o.type === 'kick') continue;
    const d = Math.hypot(standX(o) - x, standY(o) - y);
    if (d < bd) { const u = usable(W, m, o); if (u) { bd = d; best = { o, ...u }; } }
  }
  return best;
}
// What a call from here would bring down.
export function callKind(W, lvl, x, y) {
  if (lvl <= 0 || lvl > 2) return lvl === 0 && W.front > 0 ? { kind: 'steady' } : null;
  const lv = W.levels[lvl];
  if (lvl === 1) {
    const r = roomAt(lv.L, x, y);
    if (r) { const i = r.cycle.indexOf(lv.rooms[r.id]); return { kind: 'roll', room: r.id, g: r.cycle[(i + 1) % r.cycle.length] }; }
    return { kind: W.front > 1 ? 'steady' : 'lurch' };
  }
  return { kind: 'quake' };
}

// ---------------------------------------------------------------- the world
export class World {
  constructor({ contract = 0, seed = 1, quick = false } = {}) {
    this.contract = contract; this.C = CONTRACTS[contract]; this.seed = seed; this.quick = quick;
    this.r = rng(seed * 7919 + contract);
    this.levels = buildLevels(contract).slice(0, 3).map(L => new LevelState(L));
    this.t = 0; this.phase = PH.HEIST; this.phaseT = 0;
    this.sedative = this.C.sedativeS; this.maxSedative = this.C.sedativeS;
    this.front = 0; this.team = 0;
    this.crew = ROLES.map((R, i) => this.makeMember(i));
    this.foes = []; this.bolts = []; this.timers = []; this.events = []; this.evN = 0; this.foeN = 0;
    this.kick = { at: 0, n: 0, beat: 0 };
    this.falls = 0; this.result = null;
    for (const lv of this.levels) {
      lv.pending = lv.L.spawns.map((s, i) => ({ ...s, i }));
      lv.quiet = 0; lv.huntT = T.huntEveryS; lv.raidT = T.raidEveryS; lv.turbT = T.turbulenceEveryS; lv.raidN = 0;
      lv.dreamT = 0;
    }
    this.stats = { kills: 0, whispers: 0, folds: 0, caches: 0, falls: 0, calls: 0 };
  }
  makeMember(i) {
    const R = ROLES[i], s = this.levels[0].L.start;
    return { slot: i, role: i, owner: 0, name: R.who, lvl: 0, x: s.x - i * 1.2, y: s.y + T.bodyHalfHM, g: 0, face: 1, hp: R.hp, maxHp: R.hp,
      st: 'move', act: 0, actN: 0, warp: 0, ch: -1, guise: 0, alive: true, limbo: false, score: 0, kick: 0, kickBeat: 0, totem: 0,
      post: -1, b: null, brain: { t: 0, cd: 1 + i, trail: 0, stuck: 0, skillCd: 12 + i * 5 }, kills: 0, falls: 0, perfects: 0, idle: 0 };
  }
  emit(type, o = {}) { const e = { n: ++this.evN, t: this.t, type, ...o }; this.events.push(e); if (this.events.length > 80) this.events.shift(); return e; }
  get humans() { return this.crew.filter(m => m.owner); }
  get rate() { return 1 / T.dilation[this.front]; }

  // ------------------------------------------------------------ seating
  join(owner, role, name, totem = 0) {
    let m = this.crew.find(c => c.owner === owner);
    if (m) return m;
    m = this.crew[role] && !this.crew[role].owner ? this.crew[role] : this.crew.find(c => !c.owner);
    if (!m) return null;
    const first = this.humans.length === 0;
    const lead = this.lead();
    m.owner = owner; m.name = name || ROLES[m.role].who; m.totem = totem; m.ch = -1; m.guise = 0; m.alive = true; m.limbo = false;
    m.hp = m.maxHp = ROLES[m.role].hp; m.score = 0; m.kick = 0; m.b = null; m.st = 'move';
    if (first && this.t === 0) this.place(m, 0, this.levels[0].L.start);
    else if (lead && lead !== m) this.placeNear(m, lead);
    else this.place(m, this.front, this.levels[this.front].L.start);
    this.emit('join', { s: m.slot });
    this.assign();
    return m;
  }
  leave(owner) {
    const m = this.crew.find(c => c.owner === owner);
    if (!m) return;
    m.owner = 0; m.name = ROLES[m.role].who; m.ch = -1; m.alive = true; m.limbo = false; m.hp = m.maxHp = ROLES[m.role].hp; m.guise = 0; m.st = 'move'; m.b = null;
    this.emit('leave', { s: m.slot });
    this.assign();
  }
  lead() {
    let best = null;
    for (const m of this.crew) if (m.owner && (!best || (m.alive && !best.alive) || (m.alive === best.alive && m.lvl > best.lvl))) best = m;
    return best;
  }
  place(m, lvl, p, g = 0) {
    m.lvl = lvl; m.g = g; m.x = p.x + UX[g] * T.bodyHalfHM; m.y = p.y + UY[g] * T.bodyHalfHM; m.warp = (m.warp + 1) & 255; m.ch = -1; m.b = null; m.trail = [];
  }
  placeNear(m, o) {
    const lv = this.levels[o.lvl];
    if (!o.alive || o.g !== 0 || roomAt(lv.L, o.x, o.y)) {
      const c = this.checkNear(o.lvl, o.x); this.place(m, o.lvl, c); return;
    }
    this.place(m, o.lvl, { x: o.x, y: o.y - T.bodyHalfHM });
  }
  checkNear(lvl, x) {
    const L = this.levels[lvl].L; let best = L.start;
    for (const c of L.checks) if (c.x <= x + 1 && c.x >= best.x) best = c;
    return best;
  }
  // Bots: one holds each level above the front unless a human does; the rest escort.
  assign() {
    const bots = this.crew.filter(m => !m.owner), lead = this.lead();
    for (const m of this.crew) m.post = -1;
    if (!lead) return;
    const order = [3, 2, 0, 1].map(i => this.crew[i]).filter(m => !m.owner);
    for (let l = 0; l < this.front; l++) {
      if (this.crew.some(m => m.owner && m.lvl === l)) continue;
      const b = order.find(m => m.post < 0 && m.lvl === l && m.wasPost === l) || order.find(m => m.post < 0);
      if (!b) break;
      b.post = l; b.wasPost = l;
      if (b.lvl !== l || dist(b, this.levels[l].L.anchor) > 14) this.place(b, l, this.levels[l].L.anchor);
    }
    for (const b of bots) if (b.post < 0) {
      b.wasPost = -1;
      if (b.lvl !== lead.lvl) this.placeNear(b, lead);
    }
  }
  anchorOf(l) { return this.crew.find(m => m.owner && m.lvl === l && m.alive) || this.crew.find(m => !m.owner && m.post === l) || null; }

  // ------------------------------------------------------------ commands from a member
  award(m, n, why) {
    n = Math.round(n / 10) * 10;
    if (!n) return;
    if (m && m.owner) m.score += n; else if (!m) this.team += n; else return;
    if (why) this.emit('pts', { s: m ? m.slot : -1, p: n, why });
  }
  addSus(l, n, m) {
    const lv = this.levels[l];
    if (m && m.role === 2 && n > 0) n *= 0.5;
    const before = lv.sus;
    lv.sus = clamp(lv.sus + n, 0, 100);
    if (n > 0) lv.quiet = 0;
    if (before < T.susHunted && lv.sus >= T.susHunted) { this.emit('hunted', { l }); lv.huntT = Math.min(lv.huntT, 3); }
    else if (before < T.susWary && lv.sus >= T.susWary) this.emit('wary', { l });
  }
  setGroup(l, g, on) {
    const lv = this.levels[l];
    lv.grp = on ? lv.grp | (1 << g) : lv.grp & ~(1 << g);
    lv.applyGroups();
    this.emit('group', { l, g, on: on ? 1 : 0 });
  }
  report(m, s) { // movement from a human owner
    if (s.warp !== m.warp) return;
    m.x = s.x; m.y = s.y; m.g = s.g; m.face = s.face; m.st = s.st; m.act = s.act; m.actN = s.actN;
    if (m.alive) { m.hp = s.hp; m.maxHp = s.maxHp || m.maxHp; }
    this.crumb(m);
  }
  crumb(m) {
    const tr = m.trail || (m.trail = []);
    const last = tr[tr.length - 1];
    if (!last || Math.hypot(last.x - m.x, last.y - m.y) > 0.8) { tr.push({ x: m.x, y: m.y, g: m.g }); if (tr.length > 60) tr.shift(); }
  }

  cmd(m, c) {
    if (!m || this.phase >= PH.WON) return false;
    switch (c.k) {
      case 'hit': return this.hit(m, c);
      case 'use': return this.use(m, c.id);
      case 'stop': m.ch = -1; return true;
      case 'totem': return this.totem(m);
      case 'call': return this.call(m, c.g);
      case 'skill': return this.skill(m, c);
      case 'fell': return this.fell(m);
      case 'back': return this.back(m);
      case 'kick': return this.doKick(m, c.off, c.n);
      case 'perfect': if (this.t - (m.lastPerfect || -9) > 1) { m.lastPerfect = this.t; m.perfects++; this.award(m, T.score.perfect); } return true;
      default: return false;
    }
  }

  use(m, id) {
    if (!m.alive) return false;
    const lv = this.levels[m.lvl], o = lv.L.objs[id];
    if (!o || Math.hypot(standX(o) - m.x, standY(o) - m.y) > T.useRangeM + 2.5) return false;
    const u = usable(this, m, o);
    if (!u || !u.ok) return false;
    if (o.type === 'cache') { this.complete(m, o); return true; }
    if (o.type === 'vault' && !o.truth) { this.decoy(m, o); return true; }
    if (o.type === 'seam' && m.role === 1) { this.complete(m, o); return true; }
    m.ch = id;
    return true;
  }
  complete(m, o) {
    const l = m.lvl, lv = this.levels[l];
    m.ch = -1;
    switch (o.type) {
      case 'drop': this.travel(m, l + 1); return;
      case 'lift': this.travel(m, l - 1); return;
      case 'rig': this.steady(m); return;
    }
    lv.done |= 1 << o.id; lv.prog[o.id] = 1;
    for (const c of this.crew) if (c.lvl === l && c.ch === o.id) c.ch = -1;
    this.emit('done', { l, id: o.id, s: m.slot, what: o.type });
    switch (o.type) {
      case 'whisper':
        lv.whispers++; this.stats.whispers++; this.award(null, T.score.whisper, 'Whisper');
        this.addSus(l, 10, m);
        if (lv.whispers === 3) this.thinDecoys();
        break;
      case 'seam':
        this.stats.folds++; this.setGroup(l, o.grp, true); this.award(null, T.score.fold, o.grand ? 'City folded' : 'Folded');
        if (m.role !== 1) this.addSus(l, T.susFold * (o.grand ? 1.5 : 1), m);
        break;
      case 'cache': this.stats.caches++; this.award(null, T.score.cache, 'Keepsake'); break;
      case 'sabotage':
        this.award(null, T.score.sabotage, 'Rigged ahead');
        if (l === 0) { const n = this.levels[1]; n.thinned = true; n.pending = n.pending.filter((s, i) => s.k === 'civ' || i % 3 !== 1); }
        if (l === 1) this.setGroup(2, this.levels[2].L.postern, false);
        break;
      case 'vault': this.startEscape(m); break;
    }
  }
  thinDecoys() {
    const lv = this.levels[2];
    const d = lv.L.vaults.find(id => !lv.L.objs[id].truth && !lv.isDone(id));
    if (d !== undefined) { lv.done |= 1 << d; this.emit('thinned', { l: 2, id: d }); }
    if (lv.L.vaults.filter(id => !lv.isDone(id)).length === 1) lv.revealed = true;
  }
  decoy(m, o) {
    const lv = this.levels[2];
    lv.done |= 1 << o.id;
    this.emit('decoy', { l: 2, id: o.id, s: m.slot });
    this.addSus(2, 30);
    for (let i = 0; i < 2; i++) this.spawnFoe(2, i ? 'agent' : 'mimic', o.x + (i ? 3 : -3), o.y, { aggro: true, summoned: true });
    if (lv.L.vaults.filter(id => !lv.isDone(id)).length === 1) lv.revealed = true;
  }
  travel(m, to) {
    const from = m.lvl, down = to > from;
    const lv = this.levels[to];
    if (down) {
      if (!lv.open) { lv.open = true; this.front = Math.max(this.front, to); this.emit('open', { l: to, s: m.slot }); }
      this.place(m, to, lv.L.start);
    } else {
      const d = lv.L.objs[lv.L.drop];
      this.place(m, to, { x: d.x - 3, y: d.y });
    }
    m.guise = 0;
    this.emit('travel', { s: m.slot, from, to });
    // escorts follow their leader down; foes left behind lose interest
    for (const f of this.foes) if (f.tgt === m.slot) f.tgt = -1;
    if (m.owner) {
      for (const b of this.crew) if (!b.owner && b.post < 0 && b.lvl === from && !this.crew.some(c => c.owner && c.lvl === from)) b.lvl = -1;
      this.assign();
      for (const b of this.crew) if (b.lvl === -1) this.placeNear(b, m);
    }
  }

  totem(m) {
    if (!m.alive || m.lvl > 2) return false;
    if (this.t - (m.lastTotem ?? -99) < 2) return false;
    m.lastTotem = this.t;
    const tt = TOTEMS[m.totem] || TOTEMS[0], R = T.totemRadiusM * tt.radius, l = m.lvl, lv = this.levels[l];
    lv.revealT = Math.max(lv.revealT, T.totemRevealS * tt.reveal);
    this.emit('totem', { l, s: m.slot, x: m.x, y: m.y, r: R });
    for (const g of lv.L.groups) {
      if ((g.kind !== 'veil' && g.kind !== 'lucid') || lv.on(g.id) !== g.init) continue;
      if (Math.hypot(g.x - m.x, g.y - m.y) < R + 3) this.setGroup(l, g.id, !g.init);
    }
    for (const f of this.foes) {
      if (f.lvl !== l || f.st === 'dead' || dist(f, m) > R) continue;
      if (f.k === 'civ' && !f.aggro) continue;
      f.exposed = T.totemRevealS * tt.reveal;
      if (f.st === 'hidden') { this.wake(f); }
      if (!FOES[f.k].boss) this.stun(f, T.totemStaggerS); else if (f.st === 'wind') this.stun(f, 0.4);
    }
    if (l === 2 && !lv.revealed && lv.L.vaults.some(id => Math.abs(lv.L.objs[id].x - m.x) < R + 6)) {
      lv.revealed = true; this.emit('revealed', { l, s: m.slot });
    }
    return true;
  }

  call(m, g) {
    if (!m.alive || this.phase !== PH.HEIST) return false;
    const l = m.lvl, lv = this.levels[l], k = callKind(this, l, m.x, m.y);
    if (!k) return false;
    if (k.kind === 'steady') return this.steady(m);
    if (lv.callCd > 0) return false;
    if (k.kind === 'roll') {
      const room = lv.L.rooms[k.room];
      if (g === undefined || g === null || g < 0 || g > 3) g = k.g;
      if (!room.cycle.includes(g)) g = k.g;
      if (g === lv.rooms[k.room]) return false;
    }
    lv.callCd = k.kind === 'roll' ? T.callCooldownS : T.quakeCooldownS;
    this.stats.calls++;
    const a = this.anchorOf(l - 1);
    const ev = { l, kind: k.kind, room: k.room ?? -1, g: g ?? 0, x: m.x, y: m.y, s: m.slot, by: a ? a.slot : -1 };
    this.emit('call', ev);
    this.addSus(l, k.kind === 'roll' ? T.susCall * 0.5 : T.susCall, m);
    this.after(T.callDelayS, () => this.land(ev));
    return true;
  }
  after(s, fn) { this.timers.push({ at: this.t + s, fn }); }
  land(ev) {
    const { l, kind } = ev, lv = this.levels[l], k = ratio(l - 1, l);
    const human = this.crew.some(c => c.owner && c.lvl === l - 1 && c.alive);
    const amp = human ? 1.3 : 1;
    if (human) { const a = this.anchorOf(l - 1); if (a) this.award(a, T.score.assist, 'Assist'); }
    this.emit('shift', { ...ev, dur: (kind === 'roll' ? T.rollStunAboveS : T.quakeStunAboveS) * k * amp });
    if (kind === 'roll') {
      this.rollRoom(l, ev.room, ev.g);
      const room = lv.L.rooms[ev.room];
      for (const f of this.foes) if (f.lvl === l && f.st !== 'dead' && roomAt(lv.L, f.x, f.y) === room) {
        setGravity(lv.S, f.b, ev.g); f.b.vx *= 0.2; f.b.vy *= 0.2;
        this.wake(f);
        this.damage(f, FOES[f.k].boss ? 10 : 14 * amp, this.crew[ev.s], { quiet: true });
        if (f.st !== 'dead') this.stun(f, T.rollStunAboveS * k * amp + 0.5);
      }
      return;
    }
    const R = kind === 'quake' ? T.quakeRadiusM : T.lurchRadiusM;
    const src = this.crew[ev.s], cx = src.lvl === l ? src.x : ev.x, cy = src.lvl === l ? src.y : ev.y;
    for (const f of this.foes) if (f.lvl === l && f.st !== 'dead' && Math.hypot(f.x - cx, f.y - cy) < R) {
      if (f.k === 'civ' && !f.aggro) continue;
      this.wake(f);
      const boss = FOES[f.k].boss;
      this.damage(f, (boss ? 25 : kind === 'quake' ? 22 : 10) * amp, src, { quiet: true, pierce: true });
      if (f.st !== 'dead') { this.stun(f, boss ? 1.2 : T.quakeStunAboveS * k * amp * (kind === 'quake' ? 1 : 0.6)); setUV(f.b, 0, 7); f.b.ground = false; }
    }
    if (kind === 'quake') for (const g of lv.L.groups) {
      if ((g.kind === 'brittle' || g.kind === 'shake') && lv.on(g.id) === g.init && Math.abs(g.x - cx) < R + 6) this.setGroup(l, g.id, !g.init);
    }
  }
  rollRoom(l, id, g) {
    const lv = this.levels[l];
    lv.rooms[id] = g;
    lv.setSlabs(lv.slabs.filter(s => roomAt(lv.L, s.x, s.y)?.id !== id));
    for (const c of this.crew) if (c.lvl === l && roomAt(lv.L, c.x, c.y)?.id === id) { c.ch = -1; if (c.trail) c.trail.length = 0; }
  }

  steady(m) {
    const l = m.lvl, lv = this.levels[l];
    m.ch = -1;
    if (l >= this.front || lv.steadyCd > 0 || this.phase !== PH.HEIST) return false;
    lv.steadyCd = T.steadyCooldownS;
    for (let d = l + 1; d <= this.front; d++) {
      const k = ratio(l, d), dur = Math.min(12, T.steadyAboveS * k * 0.5), dl = this.levels[d];
      dl.sus = Math.max(0, dl.sus - 30); dl.calm = dur; dl.turbT = Math.max(dl.turbT, 10);
      this.emit('steady', { l: d, from: l, s: m.slot, dur, heal: T.steadyHeal });
      for (const c of this.crew) if (c.lvl === d && !c.owner) c.hp = Math.min(c.maxHp, c.hp + T.steadyHeal);
      for (const f of this.foes) if (f.lvl === d && f.st !== 'dead' && f.aggro && !FOES[f.k].boss) this.stun(f, Math.min(4, dur * 0.6));
    }
    lv.hold = Math.min(T.sleeperMax, lv.hold + 10);
    this.award(m, T.score.steady, 'Steadied');
    return true;
  }

  skill(m, c) {
    if (!m.alive) return false;
    const R = ROLES[m.role], l = m.lvl, lv = this.levels[l];
    if (this.t - (m.lastSkill ?? -99) < R.cd * 0.4) return false;
    m.lastSkill = this.t;
    this.emit('skill', { l, s: m.slot, role: m.role, x: m.x, y: m.y, face: m.face, g: m.g });
    const near = r => this.foes.filter(f => f.lvl === l && f.st !== 'dead' && dist(f, m) < r && !(f.k === 'civ' && !f.aggro));
    switch (R.id) {
      case 'extractor':
        for (const f of near(R.radiusM)) { this.wake(f); f.exposed = R.skillS + 1; this.stun(f, FOES[f.k].boss ? 1.2 : R.skillS, 'held'); }
        break;
      case 'architect': {
        let { px, py } = c; const g = m.g;
        if (!Number.isFinite(px) || Math.hypot(px - m.x, py - m.y) > 7) { px = m.x - UX[g] * T.bodyHalfHM; py = m.y - UY[g] * T.bodyHalfHM; }
        // at most two slabs each
        const mine = lv.slabs.filter(s => s.s === m.slot).slice(-1), rest = lv.slabs.filter(s => s.s !== m.slot).slice(-4);
        lv.setSlabs([...rest, ...mine, { x: px, y: py, g, s: m.slot, ttl: R.skillS, id: ++this.foeN }]);
        this.addSus(l, T.susConjure * 0.5, m);
        break;
      }
      case 'forger':
        m.guise = R.skillS; this.addSus(l, -35);
        for (const f of this.foes) if (f.tgt === m.slot) { f.tgt = -1; if (f.st === 'wind' && !FOES[f.k].boss) this.fset(f, 'rec'); }
        break;
      case 'pointman': {
        const cx = m.x + RX[m.g] * m.face * 1.5, cy = m.y + RY[m.g] * m.face * 1.5;
        for (const f of near(R.radiusM + 1.5)) {
          if (Math.hypot(f.x - cx, f.y - cy) > R.radiusM) continue;
          this.wake(f);
          const dir = sign(toU(f.b.g, f.x - m.x, f.y - m.y));
          this.damage(f, 40, m, { pierce: true });
          if (f.st !== 'dead') { this.stun(f, FOES[f.k].boss ? 0.8 : 1.8); if (!FOES[f.k].boss) { setUV(f.b, dir * 9, 8); f.b.ground = false; } f.guardDown = 4; }
        }
        for (const g of lv.L.groups) if (g.kind === 'brittle' && lv.on(g.id) && Math.abs(g.x - cx) < 9) this.setGroup(l, g.id, false);
        this.addSus(l, 8, m);
        break;
      }
    }
    return true;
  }

  fell(m) {
    if (!m.alive) return false;
    m.alive = false; m.limbo = true; m.hp = 0; m.ch = -1; m.guise = 0; m.fellAt = this.t;
    const cost = Math.min(T.limboMaxCostS, T.limboCostS + T.limboCostStepS * m.falls);
    m.falls++; this.stats.falls++;
    this.sedative = Math.max(Math.min(this.sedative, 1), this.sedative - cost);
    m.fellX = m.x;
    this.emit('fell', { s: m.slot, l: m.lvl, cost });
    for (const f of this.foes) if (f.tgt === m.slot) { f.tgt = -1; if (f.st === 'wind') this.fset(f, 'rec'); }
    return true;
  }
  back(m) {
    if (m.alive) return false;
    m.alive = true; m.limbo = false; m.hp = m.maxHp;
    let p = this.checkNear(m.lvl, m.fellX ?? m.x);
    if (this.phase >= PH.ESCAPE && m.lvl === 2) { const e = this.levels[2].L; p = this.phase === PH.KICK ? { x: e.objs[e.kick].x - 3, y: e.objs[e.kick].y } : { x: e.arena.x1 - 4, y: e.arena.y }; }
    this.place(m, m.lvl, p);
    this.emit('back', { s: m.slot, l: m.lvl });
    return true;
  }

  // ------------------------------------------------------------ combat
  hit(m, c) {
    const f = this.foes.find(q => q.id === c.id);
    if (!f || f.st === 'dead' || f.lvl !== m.lvl || !m.alive) return false;
    if (dist(f, m) > 9) return false;
    const D = FOES[f.k];
    let dmg = clamp(c.dmg, 0, 60), sneak = false;
    const side = sign(toU(f.b.g, m.x - f.x, m.y - f.y)); // where the blow comes from
    if ((c.sneak && m.role === 2 && this.t - (m.lastSkill ?? -99) < 8) || (!f.aggro && f.k !== 'civ') || f.st === 'hidden') { sneak = !D.boss; }
    if (m.role === 2) m.guise = 0;
    if (D.shield && side === f.face && !sneak && f.st !== 'stun' && f.st !== 'held' && !(f.guardDown > 0) && f.st !== 'rec') {
      this.wake(f);
      this.emit('block', { id: f.id, l: f.lvl, x: f.x, y: f.y, s: m.slot });
      f.blocks = (f.blocks || 0) + 1;
      if (f.blocks >= 6) { f.blocks = 0; f.guardDown = 3; this.stun(f, 1.5); }
      return true;
    }
    if (sneak) { dmg *= T.takedownMul; this.emit('takedown', { id: f.id, l: f.lvl, x: f.x, y: f.y, s: m.slot }); }
    // crossfire: two crew on one target
    if (f.lastBy !== undefined && f.lastBy !== m.slot && this.t - f.lastT < 2) { dmg *= 1.25; if (!f.crossed && m.owner && this.crew[f.lastBy].owner) { f.crossed = true; this.award(m, 50, 'Crossfire'); } }
    this.wake(f);
    if (f.tgt < 0 || m.owner) { if (f.tgt < 0 || !this.crew[f.tgt].owner || this.r() < 0.3) f.tgt = m.slot; }
    if (!f.raider && !f.summoned && !D.boss) this.addSus(f.lvl, T.susHit, m);
    const push = clamp(c.push || 0, 0, 14);
    this.damage(f, dmg, m, { n: c.n });
    if (sneak && f.st === 'dead') this.award(m, T.score.takedown, 'Takedown');
    if (f.st !== 'dead' && !D.boss) {
      const heavy = D.shield ? 0.3 : 1;
      if (f.st !== 'held') setUV(f.b, -side * push * heavy, push > 8 ? 5 * heavy : getV(f.b));
      if (push > 8) f.b.ground = false;
      // light hits interrupt only foes that are not committed; heavies always do
      if ((f.st === 'move' || f.st === 'idle' || f.st === 'rec' || f.st === 'hurt' || (push > 8 && f.st === 'wind')) && !(D.shield && push <= 8 && f.st !== 'rec')) {
        if (!D.shield || f.guardDown > 0 || push > 8) { this.fset(f, 'hurt'); f.stunT = push > 8 ? 0.5 : 0.24; }
      }
    }
    return true;
  }
  damage(f, dmg, m, o = {}) {
    if (f.st === 'dead') return;
    if (f.exposed > 0 || f.st === 'held') dmg *= T.exposedMul;
    if (m && !m.owner) dmg *= FOES[f.k].boss ? 0.35 : 0.6;
    f.hp -= dmg;
    if (m) { f.lastBy = m.slot; f.lastT = this.t; }
    if (!o.quiet || dmg >= 10) this.emit('hit', { id: f.id, l: f.lvl, x: f.x, y: f.y, d: Math.round(dmg), s: m ? m.slot : -1, h: o.n === 2 ? 1 : 0 });
    if (f.hp <= 0) this.kill(f, m);
    else if (FOES[f.k].boss) this.bossCheck(f);
  }
  kill(f, m) {
    const D = FOES[f.k];
    f.hp = 0; this.fset(f, 'dead');
    this.stats.kills++;
    this.emit('kill', { id: f.id, k: f.k, l: f.lvl, x: f.x, y: f.y, s: m ? m.slot : -1, g: f.b.g });
    if (m) { m.kills++; this.award(m, f.raider ? T.score.guard : D.boss ? 0 : D.score); }
    if (D.boss) {
      const lv = this.levels[f.lvl];
      if (f.ambush) { this.award(null, 500, 'Shade driven off'); return; }
      lv.boss = 2; this.award(null, T.score.banish, 'Shade banished');
      this.emit('banished', { l: f.lvl });
      for (const o of this.foes) if (o !== f && o.lvl === f.lvl && o.summoned && o.st !== 'dead') { o.hp = 0; this.fset(o, 'dead'); this.emit('kill', { id: o.id, k: o.k, l: o.lvl, x: o.x, y: o.y, s: -1, g: 0 }); }
      return;
    }
    if (!f.raider && !f.summoned) this.addSus(f.lvl, T.susKill, m);
  }
  fset(f, st) { f.st = st; f.stT = 0; }
  stun(f, s, st = 'stun') { if (f.st === 'dead') return; this.fset(f, st); f.stunT = s; f.tok = false; }
  wake(f) {
    if (f.st === 'hidden') { this.fset(f, 'spawn'); this.emit('unmasked', { id: f.id, l: f.lvl, x: f.x, y: f.y }); }
    if (!f.aggro) { f.aggro = true; f.cd = Math.max(f.cd, 0.5 + this.r() * 0.6); if (f.st === 'idle') this.fset(f, 'move'); }
  }
  spawnFoe(l, k, x, y, o = {}) {
    const D = FOES[k], lv = this.levels[l];
    const n = Math.max(1, this.crew.filter(c => c.owner && c.lvl === l).length);
    const scale = (D.boss ? 1 + 0.6 * (n - 1) : 1 + 0.35 * (n - 1)) * (0.85 + 0.15 * this.C.threat) * (this.quick ? 0.3 : 1);
    const g = lv.gravAt(x, y + 1);
    const b = makeBody(x, y + T.bodyHalfHM + 0.02, 0, k === 'brute' ? 0.5 : 0.36, T.bodyHalfHM);
    if (g) setGravity(lv.S, b, g);
    unstick(lv.S, b);
    const f = { id: ++this.foeN, k, lvl: l, b, x: b.x, y: b.y, hp: D.hp * scale, max: D.hp * scale, st: 'idle', stT: 0, face: o.face || -1, tgt: -1,
      cd: 0.6 + this.r(), aggro: false, home: x, exposed: 0, stunT: 0, shots: 0, guardDown: 0, ...o };
    if (k === 'mimic' && !o.aggro) f.st = 'hidden';
    if (o.aggro) { f.st = 'spawn'; f.aggro = true; }
    this.foes.push(f);
    return f;
  }

  // ------------------------------------------------------------ step
  step(dt) {
    if (this.phase >= PH.WON) { this.phaseT += dt; return; }
    this.t += dt; this.phaseT += dt;
    if (this.timers.length) {
      const due = this.timers.filter(q => q.at <= this.t);
      if (due.length) { this.timers = this.timers.filter(q => q.at > this.t); for (const q of due) q.fn(); }
    }
    if (this.phase === PH.HEIST) {
      this.sedative -= dt * this.rate;
      if (this.sedative <= 0) { this.sedative = 0; this.finish(false); return; }
    }
    for (const lv of this.levels) if (lv.open) this.stepLevel(lv, dt);
    for (const m of this.crew) this.stepMember(m, dt);
    this.stepFoes(dt);
    this.stepBolts(dt);
    if (this.phase === PH.ESCAPE) this.stepEscape(dt);
    else if (this.phase === PH.KICK) this.stepKick(dt);
  }

  stepLevel(lv, dt) {
    const l = lv.idx, L = lv.L;
    lv.dreamT += dt;
    lv.callCd = Math.max(0, lv.callCd - dt); lv.steadyCd = Math.max(0, lv.steadyCd - dt); lv.revealT = Math.max(0, lv.revealT - dt);
    if (lv.calm > 0) lv.calm -= dt;
    lv.quiet += dt;
    if (lv.quiet > T.susDecayDelayS) lv.sus = Math.max(0, lv.sus - T.susDecayPerS * dt);
    if (lv.slabs.length) { for (const s of lv.slabs) s.ttl -= dt; if (lv.slabs.some(s => s.ttl <= 0)) lv.setSlabs(lv.slabs.filter(s => s.ttl > 0)); }
    const here = this.crew.filter(m => m.owner && m.lvl === l && m.alive);

    // wake authored encounters as the crew draws near
    if (here.length && lv.pending.length) {
      for (let i = lv.pending.length - 1; i >= 0; i--) {
        const s = lv.pending[i];
        if (here.some(m => Math.abs(m.x - s.x) < 24 && Math.abs(m.y - s.y) < 22)) { lv.pending.splice(i, 1); this.spawnFoe(l, s.k, s.x, s.y, { perch: s.perch }); }
      }
    }
    // pickups
    for (const m of here) for (const o of L.objs) if (o.type === 'vial' && !lv.isDone(o.id) && Math.hypot(standX(o) - m.x, standY(o) - m.y) < 1.6) {
      lv.done |= 1 << o.id; this.sedative = Math.min(this.maxSedative, this.sedative + T.vialS);
      this.emit('vial', { l, id: o.id, s: m.slot });
    }
    // empty rooms settle back
    for (const r of L.rooms) if (lv.rooms[r.id] !== 0) {
      const occ = this.crew.some(m => m.owner && m.alive && m.lvl === l && roomAt(L, m.x, m.y) === r);
      lv.idleRooms ||= {};
      lv.idleRooms[r.id] = occ ? 0 : (lv.idleRooms[r.id] || 0) + dt;
      if (lv.idleRooms[r.id] > 2.5) {
        this.rollRoom(l, r.id, 0); lv.idleRooms[r.id] = 0;
        for (const f of this.foes) if (f.lvl === l && roomAt(L, f.x, f.y) === r) setGravity(lv.S, f.b, 0);
        this.emit('settle', { l, room: r.id });
      }
    }
    if (this.phase !== PH.HEIST) return;

    // hunters come when the dream is sure of you
    if (here.length && lv.sus >= T.susHunted) {
      lv.huntT -= dt;
      if (lv.huntT <= 0) {
        lv.huntT = T.huntEveryS / this.C.threat;
        const m = here[Math.floor(this.r() * here.length)];
        if (this.foes.filter(f => f.lvl === l && f.st !== 'dead' && f.aggro).length < 5) {
          this.emit('hunt', { l });
          for (let i = 0; i < 2; i++) { const p = this.groundNear(l, m, (i ? 1 : -1) * 9); if (p) this.spawnFoe(l, i && this.C.threat > 1.1 ? 'gunner' : 'agent', p.x, p.y, { aggro: true, summoned: true }); }
        }
      }
    }
    // the level above leans on this one
    if (l < this.front) this.stepPost(lv, dt, here);
    if (l === 2) {
      if (lv.boss === 0 && here.some(m => m.x > L.arena.x0 + 7)) {
        lv.boss = 1;
        const f = this.spawnFoe(2, 'shade', L.boss.x, L.boss.y, { aggro: true });
        f.cd = 1.5; f.stage = 0;
        this.emit('boss', { l, id: f.id });
      }
      if (!lv.ambushed && this.contract > 0 && !this.quick) {
        const m = here.find(q => q.x > L.ambushX && q.x < L.ambushX + 20);
        if (m) { lv.ambushed = true; const p = this.groundNear(2, m, 10); if (p) { const f = this.spawnFoe(2, 'shade', p.x, p.y, { aggro: true, ambush: true }); f.hp = f.max = f.max * 0.35; f.cd = 1.5; this.emit('ambush', { l, id: f.id }); } }
      }
    }
  }
  groundNear(l, m, dx) {
    const lv = this.levels[l];
    if (m.g !== 0) return null;
    for (const d of [dx, -dx, dx * 0.6, -dx * 0.6, dx * 0.3]) {
      const x = m.x + d;
      if (!lv.S.clear(m.x, m.y, x, m.y)) continue;
      const h = lv.S.ray(x, m.y, 0, -1, 6);
      if (h < 6) return { x, y: m.y - h };
    }
    return null;
  }
  stepPost(lv, dt, here) {
    const l = lv.idx, L = lv.L;
    const anchor = this.anchorOf(l);
    lv.raidT -= dt;
    if (here.length) {
      const raiders = this.foes.filter(f => f.lvl === l && f.raider && f.st !== 'dead');
      const d = L.objs[L.drop];
      let pressure = 0;
      for (const f of raiders) if (Math.abs(f.x - d.x) < 3.5) pressure++;
      const guard = here.some(m => m.role === 3) ? 0.5 : 1;
      if (pressure) lv.hold = Math.max(0, lv.hold - pressure * 4 * guard * dt);
      else lv.hold = Math.min(T.sleeperMax, lv.hold + T.sleeperRegenPerS * 2 * dt);
      if (lv.raidT <= 0) {
        lv.raidT = T.raidEveryS; lv.raidN++;
        if (raiders.length < 5) {
          this.emit('raid', { l });
          const n = 2 + Math.min(2, lv.raidN >> 1) + (here.length > 1 ? 1 : 0);
          for (let i = 0; i < n; i++) { const p = L.raid[i % 2]; this.spawnFoe(l, i === 2 ? 'gunner' : (lv.raidN % 3 === 0 && i === 3) ? 'brute' : 'agent', p.x + (i > 1 ? 1 : 0), p.y, { aggro: true, raider: true }); }
        }
      }
      if (lv.hold < 50) { lv.turbT -= dt * 2; }
    } else {
      for (const f of this.foes) if (f.lvl === l && f.raider) f.gone = true;
      lv.hold = Math.min(T.sleeperMax, lv.hold + T.sleeperRegenPerS * dt);
      if (lv.raidT <= 0) lv.raidT = T.raidEveryS;
    }
    // turbulence rolls downhill
    const below = this.levels[l + 1];
    const victims = this.crew.filter(m => m.owner && m.alive && m.lvl === l + 1);
    if (!victims.length || this.quick) return;
    if (!here.length) lv.turbT -= dt * (anchor && anchor.role === 3 ? 0.8 : 1) * this.C.threat;
    else if (lv.hold >= 50) lv.turbT -= dt * 0.35;
    if (lv.turbT <= 0 && !(below.calm > 0)) {
      lv.turbT = T.turbulenceEveryS * (0.8 + this.r() * 0.5);
      if (!here.length) lv.hold = Math.max(40, lv.hold - 15);
      this.turbulence(l + 1, victims);
    }
  }
  turbulence(l, victims) {
    const lv = this.levels[l];
    this.emit('turb', { l, from: l - 1 });
    this.addSus(l, 6);
    for (const m of victims) {
      if (m.g !== 0) continue;
      for (let i = 0; i < 3; i++) {
        const x = m.x + (i - 1) * 4 + (this.r() - 0.5) * 2;
        if (!lv.S.clear(m.x, m.y, x, m.y)) continue;
        const h = lv.S.ray(x, m.y, 0, -1, 12);
        if (h >= 12) continue;
        this.strikeZone(l, x, m.y - h, 1.5, T.turbulenceWarnS + i * 0.35, 12, 'debris');
      }
    }
  }
  // telegraphed ground hazard
  strikeZone(l, x, y, r, wait, dmg, kind) {
    this.emit('zone', { l, x, y, r, wait, kind });
    this.after(wait, () => {
      this.attack({ l, kind: 'zone', x, y: y + 1, r, dmg, cause: kind === 'debris' ? 'Falling debris' : kind === 'collapse' ? 'The collapsing dream' : 'The Shade' });
      if (kind === 'debris') for (const f of this.foes) if (f.lvl === l && f.st !== 'dead' && Math.abs(f.x - x) < r + 0.4 && Math.abs(f.y - y - 1) < 2 && !FOES[f.k].boss) { this.wake(f); this.damage(f, 20, null); if (f.st !== 'dead') this.stun(f, 1); }
    });
  }
  attack(a) {
    for (const m of this.crew) {
      if (m.lvl !== a.l || !m.alive || m.guise > 0 && a.kind !== 'zone') continue;
      if (m.owner) continue;
      if (touches(a, m.x, m.y)) this.hurtBot(m, a.dmg);
    }
    this.emit('atk', a);
  }
  hurtBot(m, dmg) {
    if (this.r() < 0.45) return; // bots slip about half the blows
    m.hp -= dmg * 0.6;
    if (m.hp <= 0) { m.hp = 0; m.alive = false; m.brain.downT = 6; m.st = 'dead'; this.emit('botdown', { s: m.slot, l: m.lvl }); for (const f of this.foes) if (f.tgt === m.slot) f.tgt = -1; }
  }

  stepMember(m, dt) {
    if (m.guise > 0) m.guise = Math.max(0, m.guise - dt);
    if (m.ch >= 0) {
      const lv = this.levels[m.lvl], o = lv.L.objs[m.ch];
      const u = o && usable(this, m, o);
      if (!u || !u.ok || !m.alive || Math.hypot(standX(o) - m.x, standY(o) - m.y) > T.useRangeM + 2.5) { m.ch = -1; }
      else {
        const helpers = this.crew.filter(c => c !== m && c.lvl === m.lvl && c.ch === m.ch).length;
        let sp = (o.type === 'drop' || o.type === 'lift' || o.type === 'rig') ? 1 : ROLES[m.role].channel * (helpers ? (1 + T.channelHelpMul * helpers) / (1 + helpers) : 1);
        if (this.quick) sp *= 4;
        // escorts lend a hand with the long jobs
        if (o.type === 'vault' || o.type === 'whisper') sp *= 1 + 0.15 * this.crew.filter(c => !c.owner && c.alive && c.lvl === m.lvl && dist(c, m) < 6).length;
        lv.prog[m.ch] += (dt * sp) / channelTime(o);
        if (lv.prog[m.ch] >= 1) { if (o.type === 'drop' || o.type === 'lift' || o.type === 'rig') lv.prog[m.ch] = 0; this.complete(m, o); }
      }
    }
    if (!m.owner) this.stepBot(m, dt);
  }

  // ------------------------------------------------------------ bots
  stepBot(m, dt) {
    const B = m.brain, lv = this.levels[m.lvl];
    if (!lv) return;
    B.t += dt; B.cd -= dt; B.skillCd -= dt;
    if (!m.alive) { B.downT -= dt; if (B.downT <= 0) { m.alive = true; m.hp = m.maxHp; m.st = 'move'; const ld = this.leaderFor(m); if (ld && m.post < 0) this.placeNear(m, ld); } return; }
    m.hp = Math.min(m.maxHp, m.hp + 2 * dt);
    if (!m.b) { m.b = makeBody(m.x, m.y, m.g); B.stuck = 0; B.mode = 'walk'; }
    const b = m.b;
    const g = lv.gravAt(b.x, b.y);
    if (g !== b.g) setGravity(lv.S, b, g);

    let goal = null, lead = null, leash = 2.2 + (m.slot % 3) * 1.3;
    if (m.post >= 0) goal = { x: lv.L.anchor.x, y: lv.L.anchor.y + T.bodyHalfHM, g: 0 };
    else {
      lead = this.leaderFor(m);
      if (!lead) { const ld = this.lead(); if (ld && ld.alive && B.t > 1) { this.placeNear(m, ld); } return; }
      goal = lead;
      if (this.phase === PH.KICK && m.lvl === 2) { const k = lv.L.objs[lv.L.kick]; goal = { x: k.x - 2 - m.slot * 1.5, y: k.y + 3 + m.slot, g: 0 }; leash = 0.5; }
    }
    // fight
    let foe = null, fd = m.post >= 0 ? 12 : 9;
    if (this.phase < PH.KICK) for (const f of this.foes) {
      if (f.lvl !== m.lvl || !f.aggro || f.st === 'dead' || f.st === 'spawn' || f.st === 'hidden') continue;
      const d = dist(f, b);
      if (d < fd && Math.abs(toV(b.g, f.x - b.x, f.y - b.y)) < 2.5 && dist(f, goal) < 14) { fd = d; foe = f; }
    }
    const far = Math.hypot(goal.x - b.x, goal.y - b.y);
    B.actT = (B.actT || 0) - dt;

    if (this.phase === PH.KICK || B.mode === 'glide') {
      // dream-step: glide along to catch up
      const k = this.phase === PH.KICK ? 3 : 7;
      const dx = goal.x - (lead && goal === lead ? lead.face * leash * 0.6 : 0) - b.x, dy = goal.y - b.y, d = Math.hypot(dx, dy);
      if (this.phase === PH.KICK) { b.x += dx * Math.min(1, dt * k * 0.5); b.y += dy * Math.min(1, dt * k * 0.5); }
      else { const s = Math.min(d, 16 * dt); if (d > 0.01) { b.x += dx / d * s; b.y += dy / d * s; } if (Math.abs(dx) > 0.3) m.face = sign(dx); }
      b.vx = b.vy = 0;
      m.st = 'glide';
      if (this.phase !== PH.KICK && (d < 1.2 || (B.glideT -= dt) <= 0)) {
        B.mode = 'walk'; b.g = lv.gravAt(b.x, b.y);
        if (!unstick(lv.S, b) || d > 6) { b.x = goal.x; b.y = goal.y; b.g = goal.g || 0; unstick(lv.S, b); }
        m.st = 'move'; B.stuck = 0;
      }
      this.syncBot(m); return;
    }
    if (far > 26) { this.placeNear(m, lead || { ...goal, lvl: m.lvl, alive: true }); if (lead && far > 26 && m.lvl === lead.lvl && Math.hypot(goal.x - m.x, goal.y - m.y) > 20) { m.x = goal.x; m.y = goal.y; m.g = goal.g; } return; }

    let wish = 0;
    const tu = toU(b.g, goal.x - b.x, goal.y - b.y), tv = toV(b.g, goal.x - b.x, goal.y - b.y);
    if (foe) {
      const fu = toU(b.g, foe.x - b.x, foe.y - b.y);
      m.face = sign(fu);
      if (Math.abs(fu) > 1.5) wish = sign(fu) * 0.9;
      if (Math.abs(fu) < 2.3 && B.cd <= 0) {
        B.cd = 0.55 + this.r() * 0.5; B.combo = ((B.combo || 0) + 1) % 3; B.actT = 0.25;
        m.act = B.combo; m.actN = (m.actN + 1) & 255;
        const s = T.strikes[B.combo];
        // bots work around shields slowly
        this.damage(foe, s.dmg * ROLES[m.role].dmg, m, { n: B.combo });
        if (foe.st === 'move' && !FOES[foe.k].boss && !FOES[foe.k].shield) { this.fset(foe, 'hurt'); foe.stunT = 0.2; }
      }
      if (B.skillCd <= 0 && m.role !== 1 && m.role !== 2 && fd < 4) { B.skillCd = ROLES[m.role].cd * 3; this.skill(m, {}); }
    } else {
      const off = Math.abs(tu) - (lead ? leash : 0.5);
      if (off > 0.3) { wish = sign(tu) * clamp(off / 2, 0.35, 1.25); m.face = sign(tu); }
      else if (lead && Math.abs(tu) > 0.5 && B.actT <= 0) m.face = lead.face;
      // hop up after the leader, or over obstacles
      if (b.ground && ((tv > 1.3 && Math.abs(tu) < 5) || (b.wall && wish))) { setUV(b, getU(b), 14); b.ground = false; }
      if ((tv > 2.5 || tv < -4 || b.wall) && Math.abs(tu) < 8 || (goal.g !== b.g) || (far > 12)) B.stuck += dt; else B.stuck = Math.max(0, B.stuck - dt);
      if (Math.abs(tv) > 2 && Math.abs(tu) < leash + 0.5 && b.ground) { if (tv < 0) wish = sign(tu || 1); }
      if (B.stuck > 0.9 || goal.g !== b.g && B.stuck > 0.3) { B.mode = 'glide'; B.glideT = 1.6; }
    }
    walk(b, wish, dt, { speed: T.runMps * 1.05, hold: false });
    // don't stroll off cliffs ahead of nobody: glide instead when falling far
    moveBody(lv.S, b, dt, true);
    if (getV(b) < -22 && tv > 4) { B.mode = 'glide'; B.glideT = 1.6; }
    for (const p of lv.L.pits) if (b.x > p.x0 && b.x < p.x1 && b.y < p.y + 6) { B.mode = 'glide'; B.glideT = 2; }
    m.st = B.actT > 0 ? 'strike' : 'move';
    this.syncBot(m);
  }
  syncBot(m) { m.x = m.b.x; m.y = m.b.y; m.g = m.b.g; }
  leaderFor(m) {
    let best = null;
    const hs = this.crew.filter(c => c.owner && c.alive && c.lvl === m.lvl);
    if (!hs.length) return null;
    best = hs[m.slot % hs.length];
    return best;
  }

  // ------------------------------------------------------------ foes
  stepFoes(dt) {
    const tokens = new Map();
    for (const f of this.foes) if ((f.st === 'wind' || f.st === 'act') && f.tgt >= 0) { const k = f.tgt * 2 + (FOES[f.k].ranged ? 1 : 0); tokens.set(k, (tokens.get(k) || 0) + 1); }
    for (const f of this.foes) {
      f.stT += dt;
      if (f.st === 'dead') continue;
      const lv = this.levels[f.lvl], D = FOES[f.k], b = f.b;
      const anyHuman = this.crew.some(m => m.owner && m.lvl === f.lvl);
      if (!anyHuman) { if (f.summoned || f.raider || f.ambush) f.gone = true; if (!D.boss || f.ambush) continue; }
      if (f.exposed > 0) f.exposed -= dt;
      if (f.guardDown > 0) f.guardDown -= dt;
      f.cd -= dt;
      const g = lv.gravAt(b.x, b.y);
      if (g !== b.g) setGravity(lv.S, b, g);
      let wish = 0, speed = D.mps;

      // choose a target
      let tgt = f.tgt >= 0 ? this.crew[f.tgt] : null;
      if (tgt && (!tgt.alive || tgt.lvl !== f.lvl || tgt.guise > 0)) { tgt = null; f.tgt = -1; }
      f.look = (f.look || 0) - dt;
      if (f.look <= 0 && f.st !== 'wind' && f.st !== 'act') {
        f.look = 0.5;
        let best = null, bd = f.aggro ? (f.raider || D.boss || f.summoned ? 60 : 30) : (D.ranged ? 17 : 13);
        for (const m of this.crew) {
          if (!m.alive || m.lvl !== f.lvl || m.guise > 0) continue;
          if (!m.owner && !f.aggro) continue;
          let d = dist(m, f) + (m.owner ? 0 : 5);
          if (m === tgt) d -= 3;
          if (d < bd && (f.aggro || lv.S.clear(f.x, f.y, m.x, m.y))) { bd = d; best = m; }
        }
        if (f.k === 'civ' && !f.aggro) { if (best && lv.sus >= T.susWary && this.phase === PH.HEIST) { f.tgt = best.slot; tgt = best; this.wake(f); this.emit('turn', { id: f.id, l: f.lvl }); } }
        else if (f.st === 'hidden') { if (best && dist(best, f) < 4.5) { f.tgt = best.slot; tgt = best; this.wake(f); } }
        else if (best) { f.tgt = best.slot; tgt = best; if (!f.aggro) { this.wake(f); this.emit('alert', { id: f.id, l: f.lvl }); } }
        else if (!D.boss) { f.tgt = -1; tgt = null; }
      }
      const du = tgt ? toU(b.g, tgt.x - b.x, tgt.y - b.y) : 0, dv = tgt ? toV(b.g, tgt.x - b.x, tgt.y - b.y) : 0;
      const ad = Math.abs(du);

      switch (f.st) {
        case 'hidden': break;
        case 'spawn': if (f.stT > (D.boss ? 1.4 : 0.7)) this.fset(f, 'move'); break;
        case 'idle':
          if (f.k === 'civ') { const h = toU(b.g, f.home - b.x, 0); if (Math.abs(h) > 3) f.face = sign(h); if (lv.sus < T.susWary && ((f.stT + f.id) % 6) < 2.5) wish = f.face * 0.25; }
          break;
        case 'stun': case 'held': case 'hurt':
          if (b.ground || f.st === 'held') setUV(b, approach(getU(b), 0, 30 * dt), getV(b));
          if (f.stT >= f.stunT) { this.fset(f, f.aggro ? 'move' : 'idle'); f.cd = Math.max(f.cd, 0.35); }
          break;
        case 'rec':
          if (f.stT >= D.rec) this.fset(f, 'move');
          break;
        case 'move': {
          if (D.boss) { wish = this.bossMove(f, tgt, du, dv, dt); break; }
          if (!tgt) {
            if (f.raider) { const d = lv.L.objs[lv.L.drop].x - b.x; if (Math.abs(d) > 1.5 + (f.id % 3) * 0.6) { wish = sign(d); f.face = wish; } }
            break;
          }
          // raiders press the sleepers unless engaged
          if (f.raider && ad > 7 && this.t - (f.lastT || -9) > 4) { const d = lv.L.objs[lv.L.drop].x - b.x; if (Math.abs(d) > 2) { wish = sign(d); f.face = wish; } break; }
          if (D.shield) { // slow to turn about, so slipping behind works
            if (sign(du) !== f.face) { f.turnT = (f.turnT || 0) + dt; if (f.turnT > 0.9) { f.face = sign(du); f.turnT = 0; } } else f.turnT = 0;
          } else f.face = sign(du);
          const key = f.tgt * 2 + (D.ranged ? 1 : 0), used = tokens.get(key) || 0;
          const cap = F.attackTokens ? (D.ranged ? 2 : (tgt.hp < tgt.maxHp * 0.35 ? 1 : 2)) : 9;
          if (D.ranged) {
            const see = lv.S.clear(b.x, b.y + 0.3, tgt.x, tgt.y);
            if (ad < 6 && !f.perch) wish = -sign(du);
            else if ((ad > T.fireRangeM - 2 || !see) && !f.perch) wish = sign(du);
            if (see && ad < (F.onScreenFire ? T.fireRangeM : D.reach + 2) && f.cd <= 0 && used < cap && Math.abs(dv) < 12) { this.windup(f, tgt, 'shoot'); tokens.set(key, used + 1); wish = 0; }
          } else {
            const sameLevel = Math.abs(dv) < 1.8;
            const wait = used >= cap || f.cd > 0;
            const stopAt = wait ? D.reach + 1.2 + (f.id % 3) * 0.9 : D.reach * 0.8;
            if (ad > stopAt) wish = D.shield && sign(du) !== f.face ? 0 : sign(du);
            else if (wait && ad < stopAt - 1.5 && used >= cap) wish = -sign(du) * 0.5;
            if (sameLevel && ad < D.reach + 0.4 && f.cd <= 0 && used < cap && b.ground) {
              if (D.shield && sign(du) !== f.face) break;
              this.windup(f, tgt, 'melee'); tokens.set(key, used + 1); wish = 0;
            }
            if (!sameLevel && dv > 1.8 && ad < 4 && b.ground && f.cd <= -1 && !D.shield) { setUV(b, du * 1.5, 15); b.ground = false; f.cd = 0.5; }
          }
          break;
        }
        case 'wind': {
          if (D.boss) { this.bossWind(f, tgt, dt); break; }
          if (f.mode === 'shoot' && tgt && f.stT < D.wind * 0.65) this.aim(f, tgt);
          if (f.stT >= D.wind) {
            this.fset(f, 'act');
            if (f.mode === 'shoot') this.shoot(f, f.ax, f.ay, 26, D.dmg);
            else {
              setUV(b, f.face * 7, getV(b));
              this.attack({ l: f.lvl, kind: 'melee', x: b.x, y: b.y, g: b.g, face: f.face, r: D.reach + 0.5, dmg: Math.round(D.dmg * (0.8 + 0.2 * this.C.threat)), cause: D.name, id: f.id });
            }
          }
          break;
        }
        case 'act':
          if (D.boss) { this.bossAct(f, tgt, dt); break; }
          if (f.stT > 0.15) { this.fset(f, 'rec'); f.cd = D.rec + 0.4 + this.r() * 0.9; }
          break;
      }
      if (f.st === 'held') { b.vx = b.vy = 0; }
      else if (f.st === 'move' || f.st === 'idle') {
        // stay off ledges
        if (wish && b.ground && !this.floorAhead(lv, b, sign(wish))) wish = 0;
        if (!(D.boss && f.float)) walk(b, wish, dt, { speed, hold: false, gmul: this.phase === PH.KICK ? 0.3 : 1 });
      } else if (!(D.boss && f.st === 'act')) {
        const u = getU(b);
        walk(b, 0, dt, { speed: 8, hold: false, control: b.ground ? 0.5 : 0 });
        if (!b.ground) setUV(b, u * (1 - dt), getV(b));
      }
      moveBody(lv.S, b, dt);
      f.x = b.x; f.y = b.y;
      if (b.y < lv.L.bounds.y0 - 25 || lv.L.pits.some(p => b.x > p.x0 && b.x < p.x1 && b.y < p.y)) { if (D.boss && !f.ambush) { b.x = lv.L.boss.x; b.y = lv.L.boss.y + 2; b.vx = b.vy = 0; } else this.kill(f, f.lastBy !== undefined ? this.crew[f.lastBy] : null); }
    }
    if (this.foes.some(f => f.gone || (f.st === 'dead' && f.stT > 1.5))) this.foes = this.foes.filter(f => !f.gone && !(f.st === 'dead' && f.stT > 1.5));
  }
  floorAhead(lv, b, dir) {
    const x = b.x + wX(b.g, dir * 0.8, 0), y = b.y + wY(b.g, dir * 0.8, 0);
    const ex = wX(b.g, 0, -3), ey = wY(b.g, 0, -3);
    const q = lv.S.query(Math.min(x, x + ex) - 0.05, Math.min(y, y + ey) - 0.05, Math.max(x, x + ex) + 0.05, Math.max(y, y + ey) + 0.05);
    return q.length > 0;
  }
  windup(f, tgt, mode) {
    this.fset(f, 'wind'); f.mode = mode; f.face = sign(toU(f.b.g, tgt.x - f.x, tgt.y - f.y));
    if (mode === 'shoot') this.aim(f, tgt);
    this.emit('wind', { id: f.id, l: f.lvl, k: f.k, mode });
  }
  aim(f, tgt) {
    let dx = tgt.x - f.x, dy = tgt.y - (f.y + 0.3);
    const d = Math.hypot(dx, dy) || 1;
    f.ax = dx / d; f.ay = dy / d;
  }
  shoot(f, dx, dy, speed, dmg, cause) {
    // the opening shot of an ambush goes wide
    if (F.firstShotMisses && f.shots === 0 && !FOES[f.k].boss) { const a = Math.atan2(dy, dx) + (dx > 0 ? 0.16 : -0.16); dx = Math.cos(a); dy = Math.sin(a); }
    f.shots++;
    const bolt = { l: f.lvl, x: f.x + dx * 0.6, y: f.y + 0.3 + dy * 0.6, dx, dy, v: speed, dmg, cause: cause || FOES[f.k].name, life: 1.4 };
    this.bolts.push({ ...bolt });
    this.emit('bolt', bolt);
  }
  stepBolts(dt) {
    if (!this.bolts.length) return;
    for (const p of this.bolts) {
      const s = p.v * dt, S = this.levels[p.l].S;
      p.life -= dt;
      if (S.ray(p.x, p.y, p.dx, p.dy, s) < s) { p.life = 0; continue; }
      for (const m of this.crew) if (!m.owner && m.alive && m.lvl === p.l && segNear(p, s, m.x, m.y, 0.6)) { this.hurtBot(m, p.dmg); p.life = 0; break; }
      p.x += p.dx * s; p.y += p.dy * s;
    }
    this.bolts = this.bolts.filter(p => p.life > 0);
  }

  // ------------------------------------------------------------ the Shade
  bossCheck(f) {
    if (f.ambush) return;
    const fr = f.hp / f.max;
    if ((f.stage === 0 && fr < 0.66) || (f.stage === 1 && fr < 0.33)) {
      f.stage++;
      const A = this.levels[2].L.arena;
      this.emit('bossStage', { l: 2, stage: f.stage });
      for (let i = 0; i < 1 + f.stage; i++) this.spawnFoe(2, i === 1 ? 'gunner' : 'agent', i % 2 ? A.x0 + 4 : A.x1 - 4, A.y, { aggro: true, summoned: true });
    }
  }
  bossMove(f, tgt, du, dv, dt) {
    if (!tgt) return 0;
    const ad = Math.abs(du);
    f.face = sign(du);
    if (f.cd <= 0 && f.b.ground) {
      const opts = ad < 4 ? ['slash', 'slash', 'blink', 'rain'] : ad < 11 ? ['lunge', 'knives', 'rain', 'lunge'] : ['knives', 'lunge', 'blink'];
      let mode = opts[Math.floor(this.r() * opts.length)];
      if (mode === f.mode && this.r() < 0.7) mode = opts[(opts.indexOf(mode) + 1) % opts.length];
      if (f.ambush && mode === 'rain') mode = 'knives';
      f.mode = mode; f.tx = tgt.x; f.ty = tgt.y;
      this.fset(f, 'wind');
      f.windT = { slash: 0.5, lunge: 0.75, knives: 0.65, blink: 0.5, rain: 0.7 }[mode] * (f.stage === 2 ? 0.85 : 1);
      this.aim(f, tgt);
      if (mode === 'rain') {
        const A = this.levels[2].L.arena;
        for (const m of this.crew) if (m.owner && m.alive && m.lvl === 2) for (let i = -1; i <= 1; i++) this.strikeZone(2, clamp(m.x + i * 4.5, A.x0 + 1, A.x1 - 1), A.y, 1.8, 1.1 + Math.abs(i) * 0.25, 14, 'rain');
      }
      this.emit('wind', { id: f.id, l: f.lvl, k: f.k, mode, w: f.windT });
      return 0;
    }
    return ad > 5 ? sign(du) : ad < 2 ? -sign(du) * 0.5 : 0;
  }
  bossWind(f, tgt, dt) {
    const b = f.b;
    if (tgt && f.stT < f.windT * 0.6) { f.tx = tgt.x; f.ty = tgt.y; this.aim(f, tgt); f.face = sign(tgt.x - b.x); }
    if (f.stT < f.windT) return;
    this.fset(f, 'act');
    const dmg = Math.round(FOES.shade.dmg * (0.8 + 0.2 * this.C.threat));
    if (f.mode === 'slash') this.attack({ l: f.lvl, kind: 'melee', x: b.x, y: b.y, g: 0, face: f.face, r: 3.2, dmg, cause: 'The Shade', id: f.id });
    else if (f.mode === 'knives') { const a = Math.atan2(f.ay, f.ax), n = f.stage >= 1 ? 2 : 1; for (let i = -n; i <= n; i++) this.shoot(f, Math.cos(a + i * 0.16), Math.sin(a + i * 0.16), 17, 12, 'The Shade’s knives'); }
    else if (f.mode === 'lunge') { f.hitDone = false; b.vx = f.face * 30; b.vy = 0; }
    else if (f.mode === 'blink') {
      const lv = this.levels[f.lvl], A = f.ambush ? { x0: b.x - 15, x1: b.x + 15 } : lv.L.arena;
      const ox = b.x, oy = b.y;
      if (tgt) { b.x = clamp(tgt.x - tgt.face * 2.2, A.x0 + 1, A.x1 - 1); b.y = f.ambush ? tgt.y : Math.max(tgt.y, lv.L.arena.y + 1); if (!unstick(lv.S, b)) { b.x = ox; b.y = oy; } f.x = b.x; f.y = b.y; f.face = sign(tgt.x - b.x); }
      this.emit('blink', { id: f.id, l: f.lvl, x: ox, y: oy });
      f.mode = 'slash'; this.fset(f, 'wind'); f.windT = 0.55; f.chained = true;
      this.emit('wind', { id: f.id, l: f.lvl, k: f.k, mode: 'slash', w: f.windT });
    }
  }
  bossAct(f, tgt, dt) {
    const b = f.b;
    if (f.mode === 'lunge') {
      b.vy = 0; b.vx = f.face * 30;
      if (!f.hitDone) { f.hitDone = true; this.attack({ l: f.lvl, kind: 'line', x: b.x, y: b.y, x1: b.x + f.face * 11, r: 1.1, dmg: 18, cause: 'The Shade’s lunge', id: f.id, dur: 0.36 }); }
      if (f.stT > 0.36 || b.wall) { b.vx = 0; this.fset(f, 'rec'); f.cd = 1.0; }
      return;
    }
    if (f.stT > 0.2) { this.fset(f, 'rec'); f.cd = (f.stage === 2 ? 0.7 : 1.1) + this.r() * 0.6; }
  }

  // ------------------------------------------------------------ escape and kick
  startEscape(m) {
    this.phase = PH.ESCAPE; this.phaseT = 0;
    this.award(null, T.score.plant, 'Idea planted');
    const lv = this.levels[2];
    this.setGroup(2, lv.L.escapeGrp, false);
    for (const f of this.foes) if (f.st !== 'dead') f.gone = true;
    this.timers = [];
    for (let l = 0; l < 2; l++) for (const r of this.levels[l].L.rooms) this.levels[l].rooms[r.id] = 0;
    this.emit('planted', { s: m.slot });
    this.collapseT = 2;
  }
  get escapeLeft() { return Math.max(0, (this.quick ? 15 : T.escapeS) - this.phaseT); }
  stepEscape(dt) {
    const L = this.levels[2].L, k = L.objs[L.kick];
    const deep = this.crew.filter(m => m.owner && m.lvl === 2);
    const there = deep.filter(m => m.alive && Math.abs(m.x - k.x) < 9 && m.y > k.y - 2);
    this.collapseT -= dt;
    if (this.collapseT <= 0) {
      this.collapseT = 1.3;
      for (const m of deep) if (m.alive && Math.abs(m.x - k.x) > 14) {
        const x = m.x + 5 + this.r() * 5, h = this.levels[2].S.ray(x, m.y + 3, 0, -1, 14);
        if (h < 14 && h > 0) this.strikeZone(2, x, m.y + 3 - h, 1.5, 1.1, 10, 'collapse');
      }
    }
    if (there.length && !this.gathered) { this.gathered = this.t; this.emit('gathered', { s: there[0].slot }); }
    const all = deep.length > 0 && there.length === deep.length;
    if ((all && this.t - this.gathered > 1) || (this.gathered && this.t - this.gathered > T.kickGatherS * 2) || this.escapeLeft <= 0) this.startKick();
  }
  startKick() {
    this.phase = PH.KICK; this.phaseT = 0; this.timers = [];
    const L = this.levels[2].L, k = L.objs[L.kick];
    for (const m of this.crew) {
      m.ch = -1; m.kick = 0;
      if (m.owner && !m.alive) { m.alive = true; m.limbo = false; m.hp = m.maxHp; this.place(m, m.lvl, m.lvl === 2 ? { x: k.x - 4, y: k.y } : this.levels[m.lvl].L.anchor); this.emit('back', { s: m.slot, l: m.lvl }); }
      else if (m.lvl === 2 && Math.abs(m.x - k.x) > 12) { this.place(m, 2, { x: k.x - 3 - m.slot * 1.5, y: k.y }); if (m.owner) m.late = true; }
      if (!m.owner) { m.alive = true; m.hp = Math.max(m.hp, 1); }
    }
    this.kick = { at: this.t + T.kickLeadS, n: 1 };
    this.emit('kick', { at: this.kick.at, beat: 1 });
  }
  doKick(m, off, n) {
    if (this.phase !== PH.KICK || m.kick || n !== this.kick.n) return false;
    // trust the press time the player saw, within reason
    const seen = this.t - this.kick.at;
    if (Math.abs(seen - off) > 0.6) off = seen;
    const a = Math.abs(off), perfect = T.kickPerfectS * (m.role === 0 ? 1.4 : 1);
    if (a > T.kickWindowS) { this.emit('kickMiss', { s: m.slot }); return false; }
    m.kick = a <= perfect ? 3 : 2; m.kickBeat = n;
    if (n > 1) m.kick = Math.min(m.kick, 2);
    this.emit('kicked', { s: m.slot, q: m.kick, l: m.lvl });
    return true;
  }
  stepKick() {
    const K = this.kick;
    if (this.t >= K.at && !K.fired) {
      K.fired = true;
      for (const m of this.crew) if (!m.owner && !m.kick) { m.kick = 3; m.kickBeat = K.n; this.emit('kicked', { s: m.slot, q: 3, l: m.lvl }); }
      this.emit('impact', { beat: K.n });
    }
    const waiting = this.crew.filter(m => m.owner && !m.kick);
    if (K.fired && this.t > K.at + T.kickWindowS + 0.5) {
      if (waiting.length && K.n < T.kickTries) {
        if (!K.next) { K.next = true; this.kick = { at: this.t + T.kickGapS - 0.8, n: K.n + 1 }; this.emit('kick', { at: this.kick.at, beat: this.kick.n }); }
      } else if (this.t > K.at + 1.8) this.finish(true);
    }
  }
  finish(won) {
    this.phase = won ? PH.WON : PH.LOST; this.phaseT = 0;
    const hs = this.humans;
    let sync = false;
    if (won) {
      for (const m of hs) { if (!m.kick) m.kick = 1; this.award(m, [0, T.score.kickLate, T.score.kickGood, T.score.kickPerfect][m.kick]); }
      sync = hs.length > 0 && hs.every(m => m.kick >= 2 && m.kickBeat === 1);
      if (sync) this.team += T.score.sync;
      this.team += Math.floor(this.sedative) * T.score.perSecond;
    }
    this.result = { won, sync, left: Math.floor(this.sedative), time: Math.round(this.t) };
    this.emit('end', { won: won ? 1 : 0 });
  }
  // ---- compact progress, for handing a heist between browser and hub
  ledger() {
    const L = this.levels, f = (L[2].boss === 2 ? 1 : 0) | (L[2].revealed ? 2 : 0) | (L[2].ambushed ? 4 : 0);
    return [this.contract, this.front, Math.ceil(this.sedative), Math.min(T.maxScore, this.team), f, ...L.flatMap(l => [l.grp, l.done])];
  }
  restore(a, atX = null) {
    const [, front, sed, team, f] = a;
    this.front = front; this.sedative = clamp(sed, 1, this.maxSedative); this.team = team;
    this.levels.forEach((lv, i) => {
      lv.open = i <= front;
      let grp = 0, done = 0;
      for (const g of lv.L.groups) { const bit = a[5 + i * 2] & (1 << g.id); if (g.kind === 'escape' ? g.init : bit) grp |= 1 << g.id; }
      for (const o of lv.L.objs) if (a[6 + i * 2] & (1 << o.id) && !(o.type === 'vault' && o.truth) && !['drop', 'lift', 'rig', 'kick'].includes(o.type)) { done |= 1 << o.id; lv.prog[o.id] = 1; }
      // a used seam always has its fold standing
      for (const o of lv.L.objs) if (o.type === 'seam') { if (done & (1 << o.id)) grp |= 1 << o.grp; else grp &= ~(1 << o.grp); }
      lv.grp = grp; lv.done = done; lv.applyGroups();
      lv.whispers = lv.L.whispers.filter(id => lv.isDone(id)).length;
      if (i < front) lv.pending = [];
    });
    const sab = this.levels[0].L.objs.find(o => o.type === 'sabotage');
    if (this.levels[0].isDone(sab.id)) { const n = this.levels[1]; n.thinned = true; n.pending = n.pending.filter((s, i) => s.k === 'civ' || i % 3 !== 1); }
    const c = this.levels[2];
    c.boss = f & 1 ? 2 : 0; c.revealed = !!(f & 2); c.ambushed = !!(f & 4);
    if (c.boss === 2) c.pending = [];
    if (atX !== null) this.levels[front].pending = this.levels[front].pending.filter(s => s.x > atX - 4);
    this.t = Math.max(this.t, 0.001);
  }
  static fromLedger(M, prev) {
    const W = new World({ contract: M.contract, seed: (Math.random() * 1e5) | 0 });
    const led = World.prototype.ledger.call(M);
    W.restore(led, prev.lvl === M.front ? prev.x : null);
    W.levels.forEach((lv, i) => { const o = M.levels[i]; lv.sus = o.sus; lv.hold = o.hold; lv.rooms = [...o.rooms]; lv.prog = [...o.prog]; });
    Object.assign(W.stats, M.stats);
    const m = W.join(1, prev.role, null, prev.totem || 0);
    W.place(m, prev.lvl, W.checkNear(prev.lvl, prev.x));
    m.x = prev.x; m.y = prev.y; m.g = prev.g; m.score = prev.score; m.kills = prev.kills || 0;
    // foes already beaten stay beaten; the ones in view carry over
    const lv = W.levels[prev.lvl];
    lv.pending = lv.pending.filter(s => Math.abs(s.x - prev.x) > 24 || Math.abs(s.y - prev.y) > 22);
    for (const f of M.foes) if (f.lvl === prev.lvl && f.st !== 'dead' && !FOES[f.k].boss && M.phase === PH.HEIST) {
      const n = W.spawnFoe(f.lvl, f.k, f.x, f.y - T.bodyHalfHM, f.aggro ? { aggro: true } : {});
      n.hp = n.max * clamp(f.hp / f.max, 0.05, 1); if (f.aggro) n.st = 'move';
    }
    W.assign();
    if (M.phase === PH.ESCAPE || M.phase === PH.KICK) {
      const c = W.levels[2], v = c.L.vaults.find(id => c.L.objs[id].truth);
      c.done |= 1 << v; c.boss = 2;
      const team = W.team; W.startEscape(m); W.team = team;
      if (M.phase === PH.KICK) { W.startKick(); m.kick = prev.kick; m.kickBeat = prev.kick ? 1 : 0; }
      else W.phaseT = Math.min(M.phaseT, T.escapeS - 10);
    } else if (M.phase >= PH.WON) { W.phase = M.phase; W.result = M.result; W.team = M.team; m.kick = prev.kick; }
    W.events.length = 0;
    return W;
  }
  scoreOf(m) { return Math.min(T.maxScore, Math.round((this.team + (m ? m.score : 0)) / 10) * 10); }
}

export function rankOf(score, contract, won) {
  if (!won) return 'F';
  const p = score / CONTRACTS[contract].par;
  return p >= 1.75 ? 'S' : p >= 1.4 ? 'A' : p >= 1.1 ? 'B' : p >= 0.8 ? 'C' : 'D';
}

// Does an attack shape touch a body centred at x, y?
export function touches(a, x, y) {
  const hw = T.hurtHalfWM, hh = T.hurtHalfHM;
  if (a.kind === 'zone') return Math.abs(x - a.x) < a.r + hw && Math.abs(y - a.y) < 1.6 + hh;
  if (a.kind === 'line') return x > Math.min(a.x, a.x1) - 0.5 && x < Math.max(a.x, a.x1) + 0.5 && Math.abs(y - a.y) < a.r + hh * 0.5;
  const du = toU(a.g, x - a.x, y - a.y) * a.face, dv = toV(a.g, x - a.x, y - a.y);
  return du > -0.5 && du < a.r + hw && Math.abs(dv) < 1.0 + hh * 0.6;
}
export function segNear(p, s, x, y, r) {
  const t = clamp((x - p.x) * p.dx + (y - p.y) * p.dy, 0, s);
  const cx = p.x + p.dx * t - x, cy = p.y + p.dy * t - y;
  return Math.abs(cx) < r && Math.abs(cy) < r + 0.45;
}
export { FOE_IDS };

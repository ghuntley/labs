// Wire format, the client-side mirror and the hub-side arena. No DOM.
import { Arena, OP, WARES, command, setPose } from './sim.js';
import { CLASSES, COMMON, FOES, SKILLS, BUFFS, WAVES, TRINKETS, BOONS, SCROLLS, DIFFICULTY, MAX_RANK, UPGRADES, TALENT_LEVELS } from './data.js';
import { T } from './tuning.js';
import { TAU, clamp } from './util.js';

export const MODE = 'pit-v1';
export const SEATS = 5;
export const MAX_OPS = 6;
export const ALONE_MS = 8000;
export const AGAIN_S = 25;

const FOE_IDS = Object.keys(FOES), SKILL_IDS = Object.keys(SKILLS), BUFF_IDS = Object.keys(BUFFS);
const ABIL_IDS = [...CLASSES.flatMap(c => c.abilities.map(a => a.id)), ...COMMON.map(a => a.id)];
const KINDS = [...new Set([...ABIL_IDS, ...SKILL_IDS, 'arrow', 'heavy', 'venom', 'bolt', 'spark', 'spit', 'bolt_x', 'holy', 'web', 'storm', 'chain', 'smoke', 'frost', 'charge', 'blink', 'leap', 'roll', 'embers', 'spring', 'trap', 'fire', 'acid', ...SCROLLS.map(s => s.id), ...WARES, 'sell'])];
const KIDX = new Map(KINDS.map((k, i) => [k, i]));
const EVENTS = ['hit', 'heal', 'miss', 'die', 'spawn', 'act', 'swing', 'shot', 'chain', 'beam', 'mend', 'impact', 'warp', 'castStart', 'castStop', 'kicked', 'rebirth', 'scroll', 'streak', 'level', 'roar', 'boon', 'talent', 'buy', 'wave', 'clear', 'end', 'boss', 'phase', 'windup', 'unleash', 'blast', 'dodge', 'bored', 'no'];
const EIDX = new Map(EVENTS.map((k, i) => [k, i]));
const FIELDS = ['s', 'd', 'n', 'c', 'k', 't', 'x', 'z', 'slot', 'ids', 'g', 'gold', 'won', 'p', 'why'];
export const REASONS = ['unknown', 'You are dead', 'You are stunned', 'Not ready yet', 'Not enough rage', 'Not enough energy', 'Not enough focus', 'Not enough mana', 'No combo points', 'No war scrolls', 'No one to raise', 'Already at full health', 'No target', 'Out of range'];
const PHASES = ['prep', 'fight', 'won', 'lost'];
const SHAPES = ['circle', 'cone', 'line', 'ring', 'soak'];

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const q = v => Math.round(v * 20), uq = v => v / 20;
const qa = a => ((Math.round(a / TAU * 256) % 256) + 256) % 256, uqa = v => v / 256 * TAU;
const ds = v => Math.round(v * 10);
const LIM = 40 * 20;

// ------------------------------------------------------------------ validation
const OPLEN = { 0: [9, 65535], 1: [], 2: [65535, 1], 3: [2], 4: [2, 1], 5: [WARES.length - 1, TRINKETS.length - 1], 6: [TRINKETS.length - 1], 7: [1], 8: [],
  9: [WAVES.length - 1, DIFFICULTY.length - 1, 99999, MAX_RANK, MAX_RANK, UPGRADES.draught.max, T.maxScore], 10: [26, 4095, 63], 11: null };
export function validOp(c) {
  if (!Array.isArray(c) || !c.length || !int(c[0], 0, 11)) return false;
  if (c[0] === OP.SEED3) return c.length <= 13 && c.slice(1).every(b => int(b, 0, BOONS.length - 1));
  const lim = OPLEN[c[0]];
  return c.length === lim.length + 1 && lim.every((m, i) => int(c[i + 1], 0, m));
}
export function validPacket(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== 5) return false;
  for (const k of ['g', 'c', 'p', 'n', 'q']) if (!Object.hasOwn(s, k)) return false;
  const p = s.p;
  if (!int(s.g, 0, 1e6) || !int(s.c, 0, CLASSES.length * 8 - 1) || !Array.isArray(p) || p.length !== 6) return false;
  if (!int(p[0], -LIM, LIM) || !int(p[1], -LIM, LIM) || !int(p[2], 0, 255) || !int(p[3], 0, 7) || !int(p[4], 0, 255) || !int(p[5], 0, 100)) return false;
  if (!Array.isArray(s.q) || s.q.length > MAX_OPS || !int(s.n, prev?.n ?? 0, 1e9) || s.n < s.q.length) return false;
  return s.q.every(validOp);
}
// cosmetic emote: [counter, kind]
export const validEvent = (e, prev) => e !== null && typeof e === 'object' && !Array.isArray(e) && Object.keys(e).length === 2 && int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.k, 0, 7);

const safe = v => Number.isFinite(v) ? v : 0;
export const packPose = (h, y = 0) => [clamp(q(safe(h.x)), -LIM, LIM), clamp(q(safe(h.z)), -LIM, LIM), qa(safe(h.face)), (h.moving ? 1 : 0), h.warp & 255, clamp(Math.round(safe(y) * 20), 0, 100)];

/** Ops describing a lone player's run so the hub can carry it on. */
export function seedOps(sim, h) {
  const over = sim.phase === 'won' || sim.phase === 'lost';
  if (over) return [[OP.SEED, 0, sim.diff, 0, 0, 0, 0, 0]];
  const tal = h.talents.reduce((a, t, i) => a + (t + 1) * 3 ** i, 0);
  const tr = h.trinkets.reduce((a, t) => a | (1 << t), 0), sc = h.scrolls.reduce((a, n, i) => a | (Math.min(3, n) << (i * 2)), 0);
  return [[OP.SEED2, tal, tr, sc], [OP.SEED3, ...h.boons.slice(0, 12)], [OP.SEED, sim.wave, sim.diff, clamp(Math.round(h.gold), 0, 99999), h.weapon, h.armorR, h.draught, clamp(Math.round(sim.score), 0, T.maxScore)]];
}

// ------------------------------------------------------------------ encoding
function encEvent(e) {
  const out = [EIDX.get(e.e), 0]; let mask = 0;
  FIELDS.forEach((f, i) => {
    let v = e[f]; if (v === undefined) return;
    if (f === 'k') { if (typeof v !== 'string') { mask |= 1 << 20; out.push(v); return; } v = KIDX.get(v) ?? 0; }
    mask |= 1 << i;
    out.push(f === 'x' || f === 'z' ? q(v) : f === 't' ? Math.round(v * 100) : f === 'why' ? Math.max(0, REASONS.indexOf(v)) : v);
  });
  out[1] = mask; return out;
}
function decEvent(a) {
  const e = { e: EVENTS[a[0]] }; let j = 2;
  FIELDS.forEach((f, i) => {
    if (f === 'k' && a[1] & (1 << 20)) { e.k = a[j++]; return; }
    if (!(a[1] & (1 << i))) return;
    const v = a[j++];
    e[f] = f === 'k' ? KINDS[v] : f === 'x' || f === 'z' ? uq(v) : f === 't' ? v / 100 : f === 'why' ? REASONS[v] : v;
  });
  return e;
}
const encBuffs = u => { const o = []; for (const b of u.buffs) o.push(BUFF_IDS.indexOf(b.id), ds(Math.min(b.t, 999))); return o; };

export function encode(sim) {
  const heroes = [], mobs = [];
  for (const u of sim.units) {
    if (u.hero) {
      heroes.push([u.id, u.owner, u.cls, u.skin || 0, u.bot ? u.name : 0, q(u.x), q(u.z), qa(u.face), Math.ceil(u.hp), u.maxHp, Math.floor(u.res), u.cp,
        (u.dead ? 1 : 0) | (u.moving ? 2 : 0) | (u.ready ? 4 : 0) | (u.auto ? 8 : 0) | (u.inv > 0 ? 16 : 0), u.target, u.warp,
        u.cast ? [u.cast.slot, ds(u.cast.t), ds(u.cast.dur), u.cast.tid] : 0, encBuffs(u), Math.round(u.shield), Math.round(u.revive * 100), Math.round((u.y || 0) * 20),
        u.owner ? [u.cds.map(ds), Math.round(u.gcd * 100), u.gold, u.weapon, u.armorR, u.draught, u.trinkets, u.boons, u.talents, u.scrolls, u.offer || 0, u.ack || 0, u.lastHurt] : [u.weapon, u.armorR],
        [u.meter.dmg, u.meter.heal, u.meter.taken, u.meter.kills]]);
    } else if (!u.dead) {
      mobs.push([u.id, FOE_IDS.indexOf(u.type), q(u.x), q(u.z), qa(u.face), Math.ceil(u.hp), u.maxHp, u.target, (u.moving ? 1 : 0) | (u.dash ? 2 : 0) | ((u.ph || 0) << 2),
        u.cast ? [SKILL_IDS.indexOf(u.cast.id), ds(u.cast.t), ds(u.cast.dur), u.cast.tid] : 0, u.buffs.length ? encBuffs(u) : 0, u.master || 0]);
    }
  }
  return {
    a: [PHASES.indexOf(sim.phase), ds(Math.max(0, sim.phaseT)), sim.wave, sim.level, Math.floor(sim.xp), Math.round(sim.favour), q(sim.spot.x), q(sim.spot.z), sim.boss, sim.gatesOpen, sim.queue.length, sim.waveTotal, ds(sim.fightT), sim.score, sim.diff, sim.roars, Math.round(sim.t * 100)],
    pl: sim.plan.join(''), gr: sim.grades.join(''), st: [sim.stats.kills, sim.stats.interrupts, sim.stats.deaths, sim.stats.dodges],
    h: heroes, m: mobs,
    tl: sim.teles.map(t => [t.id, t.src, SKILL_IDS.indexOf(t.sk), SHAPES.indexOf(t.shape), q(t.x), q(t.z), qa(t.a), ds(t.r), ds(t.shape === 'cone' ? t.arc * 10 : t.shape === 'ring' ? t.inner : t.w), Math.round(t.t * 100), Math.round(t.dur * 100), t.tid]),
    zn: sim.zones.map(z => [z.id, KIDX.get(z.kind), z.team, z.src, q(z.x), q(z.z), ds(z.r), ds(z.t), ds(z.dur)]),
  };
}

// ------------------------------------------------------------------ mirror
/** An Arena that never simulates; snapshots fill it and the view reads it like the real thing. */
export class Mirror extends Arena {
  constructor() { super({ seed: 1 }); this.mirror = true; this.lastEv = -1; this.names = {}; this.fresh = true; }
  step() {}
  decBuffs(u, a) {
    u.buffs = [];
    for (let i = 0; a && i < a.length; i += 2) { const id = BUFF_IDS[a[i]], t = a[i + 1] / 10, old = u.bmax?.[id] || 0; (u.bmax ||= {})[id] = Math.max(t, t > (u.blast?.[id] ?? 0) + 0.3 ? t : old); (u.blast ||= {})[id] = t; u.buffs.push({ id, t, dur: Math.max(u.bmax[id], BUFFS[id].dur || 0, 0.1), src: 0 }); }
  }
  apply(w) {
    const a = w.a, prevLevel = this.level;
    this.phase = PHASES[a[0]]; this.phaseT = a[1] / 10; this.wave = a[2]; this.level = a[3]; this.xp = a[4]; this.favour = a[5];
    this.spot.x = uq(a[6]); this.spot.z = uq(a[7]); this.boss = a[8]; this.gatesOpen = a[9]; this.queue = { length: a[10] }; this.waveTotal = a[11];
    this.fightT = a[12] / 10; this.score = a[13]; this.diff = a[14]; this.roars = a[15]; this.t = a[16] / 100;
    this.plan = [...w.pl].map(Number); this.grades = [...w.gr].map(Number);
    [this.stats.kills, this.stats.interrupts, this.stats.deaths, this.stats.dodges] = w.st;
    const seen = new Set();
    for (const r of w.h) {
      let h = this.byId.get(r[0]);
      if (!h) {
        const keep = this.wave; this.wave = 0; this.nextId = r[0]; h = this.addHero(r[2], { owner: r[1], bot: !r[1] }); this.wave = keep; h.x = h.tx = uq(r[5]); h.z = h.tz = uq(r[6]); h.face = h.tface = uqa(r[7]); h.sig = '';
      }
      seen.add(h.id);
      h.skin = r[3]; h.name = r[4] || this.names[r[1]] || 'Gladiator';
      h.tx = uq(r[5]); h.tz = uq(r[6]); h.tface = uqa(r[7]);
      const P = r[20];
      if (r[1]) {
        const sig = `${this.level}|${P[3]}|${P[4]}|${P[5]}|${P[6]}|${P[7]}|${P[8]}`;
        h.gold = P[2]; h.scrolls = P[9]; h.offer = h.chose && P[10] ? null : P[10] || null; if (!P[10]) h.chose = false; h.ack = P[11]; h.lastHurt = P[12];
        if (sig !== h.sig) { h.sig = sig; [, , , h.weapon, h.armorR, h.draught, h.trinkets, h.boons, h.talents] = P; h.dead = false; h.hp = h.maxHp = 1; this.recalc(h); }
        // keep locally predicted cooldowns briefly so the bar never flickers back
        const hold = h.holdT > 0;
        for (let i = 0; i < 10; i++) { const c = P[0][i] / 10; if (!hold || c > h.cds[i]) h.cds[i] = c; }
        if (!hold || P[1] / 100 > h.gcd) h.gcd = P[1] / 100;
      } else { h.weapon = P[0]; h.armorR = P[1]; if (prevLevel !== this.level || !h.sig) { h.sig = 'b'; this.recalc(h); } }
      h.hp = r[8]; h.maxHp = r[9]; if (!(h.holdT > 0)) h.res = r[10]; h.cp = r[11];
      const f = r[12]; h.dead = !!(f & 1); h.netMoving = !!(f & 2); if (!(h.holdT > 0)) h.ready = !!(f & 4); h.inv = f & 16 ? 1 : 0;
      if (h.id !== this.me) { h.moving = h.netMoving; h.auto = !!(f & 8); h.target = r[13]; h.warp = r[14]; }
      else { h.netTarget = r[13]; h.netAuto = !!(f & 8); if (r[14] !== h.warp) { h.warp = r[14]; h.warped = true; } }
      if (r[15]) { const [slot, t, dur, tid] = r[15]; if (!(h.stopT > 0) && (!h.cast || h.cast.slot !== slot || h.cast.local)) h.cast = { slot, id: h.kit[slot].id, t: h.cast?.local && h.cast.slot === slot ? Math.max(h.cast.t, t / 10) : t / 10, dur: dur / 10, tid }; }
      else if (!(h.cast?.local && h.holdT > 0)) h.cast = null;
      if (h.id === this.me && !(h.holdT > 0)) { h.auto = h.netAuto; if (!h.netTarget && h.target && this.unit(h.target)?.dead) h.target = 0; }
      this.decBuffs(h, r[16]); h.shield = r[17]; h.revive = r[18] / 100; h.ty = r[19] / 20;
      [h.meter.dmg, h.meter.heal, h.meter.taken, h.meter.kills] = r[21];
    }
    for (const r of w.m) {
      let m = this.byId.get(r[0]);
      if (!m) {
        const type = FOE_IDS[r[1]], def = FOES[type];
        m = { id: r[0], type, def, team: def.ally ? 0 : 1, r: def.r, x: uq(r[2]), z: uq(r[3]), face: uqa(r[4]), buffs: [], dead: false, threat: {}, born: this.t, shield: 0 };
        this.units.push(m); this.byId.set(m.id, m);
      }
      seen.add(m.id);
      m.tx = uq(r[2]); m.tz = uq(r[3]); m.tface = uqa(r[4]); m.hp = r[5]; m.maxHp = r[6]; m.target = r[7];
      m.moving = !!(r[8] & 1); m.dash = r[8] & 2 ? {} : null; m.ph = r[8] >> 2;
      if (r[9]) { const id = SKILL_IDS[r[9][0]]; if (!m.cast || m.cast.id !== id) m.cast = { id, t: r[9][1] / 10, dur: r[9][2] / 10, tid: r[9][3], kick: !!SKILLS[id].kick }; }
      else m.cast = null;
      this.decBuffs(m, r[10]); m.master = r[11];
    }
    // replay only events not yet seen; the first snapshot is a baseline
    const evs = [];
    for (const [n, ...rest] of w.ev || []) { if (n > this.lastEv) { this.lastEv = n; if (!this.fresh) evs.push(decEvent(rest)); } }
    for (const e of evs) if (e.e === 'die') { const u = this.byId.get(e.d); if (u && !u.hero) { u.dead = true; u.hp = 0; u.cast = null; } }

    this.events.push(...evs);
    for (let i = this.units.length - 1; i >= 0; i--) { const u = this.units[i]; if (!seen.has(u.id)) { u.dead = true; u.gone = true; this.units.splice(i, 1); this.byId.delete(u.id); (this.graveyard ||= new Map()).set(u.id, u); } }
    if (this.graveyard?.size > 60) this.graveyard.delete(this.graveyard.keys().next().value);
    const old = new Map(this.teles.map(t => [t.id, t]));
    this.teles = w.tl.map(r => {
      const shape = SHAPES[r[3]], t = old.get(r[0]) || { id: r[0], src: r[1], sk: SKILL_IDS[r[2]], shape, x: uq(r[4]), z: uq(r[5]), a: uqa(r[6]), r: r[7] / 10, w: 0, arc: 0, inner: 0, t: r[9] / 100, dur: r[10] / 100, tid: r[11] };
      if (shape === 'cone') t.arc = r[8] / 100; else if (shape === 'ring') t.inner = r[8] / 10; else t.w = r[8] / 10;
      return t;
    });
    for (const t of old.values()) (this.oldTeles ||= new Map()).set(t.id, t);
    if (this.oldTeles?.size > 80) for (const k of [...this.oldTeles.keys()].slice(0, 40)) this.oldTeles.delete(k);
    const oz = new Map(this.zones.map(z => [z.id, z]));
    this.zones = w.zn.map(r => oz.get(r[0]) || { id: r[0], kind: KINDS[r[1]], team: r[2], src: r[3], x: uq(r[4]), z: uq(r[5]), r: r[6] / 10, t: r[7] / 10, dur: r[8] / 10 });
    this.fresh = false;
  }
  unit(id) { return this.byId.get(id) || this.graveyard?.get(id); }
  /** Advance cosmetic clocks and glide remote bodies between snapshots. */
  glide(dt) {
    this.t += dt; if (this.phase === 'prep') this.phaseT = Math.max(0, this.phaseT - dt); else if (this.phase === 'fight') this.fightT += dt;
    const k = 1 - Math.exp(-dt * 1000 / (T.interpMs * 0.6));
    for (const u of this.units) {
      if (u.cast) u.cast.t = Math.min(u.cast.dur, u.cast.t + dt);
      for (const b of u.buffs) b.t = Math.max(0, b.t - dt);
      if (u.hero) { for (let i = 0; i < 10; i++) if (u.cds[i] > 0) u.cds[i] = Math.max(0, u.cds[i] - dt); u.gcd = Math.max(0, u.gcd - dt); if (u.holdT > 0) u.holdT -= dt; if (u.stopT > 0) u.stopT -= dt; }
      if (u.id === this.me && !u.dead) continue;
      const dx = u.tx - u.x, dz = u.tz - u.z;
      if (dx * dx + dz * dz > 150) { u.x = u.tx; u.z = u.tz; } else { u.x += dx * k; u.z += dz * k; }
      let d = (u.tface - u.face) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; u.face += d * k;
      u.y = (u.y || 0) + ((u.ty || 0) - (u.y || 0)) * k;
    }
    for (const t of this.teles) t.t = Math.min(t.dur, t.t + dt);
    for (const z of this.zones) z.t += dt;
  }
}

/** Carry a mirrored run back into a local simulation. */
export function resumeLocal(m, meId, seed) {
  const over = m.phase === 'won' || m.phase === 'lost';
  const sim = new Arena({ seed, diff: m.diff, wave: over ? 0 : m.wave });
  const src = m.unit(meId);
  const h = sim.addHero(src?.cls ?? 0, { name: src?.name });
  if (src && !over) {
    adopt(sim, h, src); sim.score = m.score; sim.grades = [...m.grades]; sim.plan = [...m.plan];
    h.x = src.x; h.z = src.z; h.face = src.face;
    if (src.offer) h.offer = [...src.offer];
  }
  h.skin = src?.skin || 0;
  sim.fillBots();
  return { sim, me: h };
}
function adopt(sim, h, s) {
  Object.assign(h, { gold: s.gold, weapon: s.weapon, armorR: s.armorR, draught: s.draught, trinkets: [...s.trinkets].slice(0, 3), boons: [...s.boons], talents: [...s.talents], scrolls: [...s.scrolls] });
  h.talents = h.talents.map((t, i) => sim.level >= TALENT_LEVELS[i] ? t : -1);
  sim.recalc(h); h.hp = h.maxHp;
}

// ------------------------------------------------------------------ hub
const hubs = new WeakMap();
export function initial(seed) {
  const w = { on: 0, gen: 0, n: 0 };
  hubs.set(w, { seed, seats: new Map(), sim: null, last: 0, acc: 0, pub: 0, alone: 0, ev: [], evN: 0, endT: 0 });
  return w;
}
export const hubSim = w => hubs.get(w)?.sim;
const online = H => [...H.seats].filter(([, s]) => s.online && s.cls >= 0);

function enlist(H, id, S) {
  const sim = H.sim;
  let h = sim.heroes.find(o => o.owner === id);
  if (h) return h;
  const bots = sim.heroes.filter(o => o.bot);
  if (sim.heroes.length >= sim.party && bots.length) sim.remove(bots.find(b => b.cls === S.cls) || bots[bots.length - 1]);
  h = sim.addHero(S.cls, { owner: id, name: 'Gladiator' }); h.skin = S.skin; h.ack = S.ack;
  if (S.seed && S.build && (S.seed.wave === sim.wave || S.seed.back)) adopt(sim, h, { ...S.seed, ...S.build });
  S.seed = S.build = null;
  if (sim.phase === 'fight') { h.inv = 3; const lead = sim.heroes.find(o => o !== h && !o.dead); if (lead) { const p = sim.clampPos(lead.x + 2, lead.z + 2); h.x = p.x; h.z = p.z; } }
  h.warp = 1;
  sim.fillBots();
  return h;
}
function activate(w, H, now, founder) {
  const F = H.seats.get(founder), sd = F?.seed;
  H.sim = new Arena({ seed: (H.seed + w.gen * 7919) >>> 0, diff: sd?.diff ?? 1, wave: sd?.wave ?? 0 });
  if (sd) H.sim.score = sd.score;
  H.last = now; H.acc = 0; H.alone = 0; H.ev = []; H.endT = 0;
  w.gen++; w.on = 1;
  for (const [id, S] of online(H)) { if (id !== founder) S.seed = S.build = null; enlist(H, id, S); }
  publish(w, H);
}
function deactivate(w, H) {
  H.sim = null; w.on = 0; w.gen++;
  for (const k of ['a', 'pl', 'gr', 'st', 'h', 'm', 'tl', 'zn', 'ev']) delete w[k];
  for (const S of H.seats.values()) S.seed = S.build = null;
}
function publish(w, H) {
  const sim = H.sim;
  for (const e of sim.events) {
    if (e.e === 'no' || !EIDX.has(e.e)) continue;
    H.ev.push({ t: sim.t, d: [++H.evN, ...encEvent(e)] });
  }
  sim.events.length = 0;
  while (H.ev.length && (H.ev[0].t < sim.t - 0.6 || H.ev.length > 160)) H.ev.shift();
  Object.assign(w, encode(sim)); w.ev = H.ev.map(e => e.d);
}

export function presence(w, seats, now) {
  const H = hubs.get(w);
  for (const id of [...H.seats.keys()]) if (!seats.some(s => s.seatId === id)) drop(H, id, true);
  for (const s of seats) {
    let S = H.seats.get(s.seatId);
    if (!S) H.seats.set(s.seatId, S = { online: s.online, cls: -1, skin: 0, ack: 0, budget: 30, seed: null, build: null });
    if (S.online && !s.online) drop(H, s.seatId, false);
    S.online = s.online;
    if (s.online && H.sim && S.cls >= 0) enlist(H, s.seatId, S);
  }
  count(w, H, now);
  if (H.sim) publish(w, H);
}
function drop(H, id, gone) {
  const S = H.seats.get(id);
  if (!H.sim) S.cls = -1; // a returning seat must announce itself again
  if (H.sim) {
    const h = H.sim.heroes.find(o => o.owner === id);
    if (h) { S.saved = { wave: H.sim.wave, gold: h.gold, weapon: h.weapon, armorR: h.armorR, draught: h.draught, trinkets: h.trinkets, boons: h.boons, talents: h.talents, scrolls: h.scrolls }; H.sim.remove(h); if (H.sim.heroes.some(o => !o.bot)) H.sim.fillBots(); }
  }
  if (gone) H.seats.delete(id);
  else if (S.saved) { S.seed = { ...S.saved, back: true }; S.build = S.saved; S.saved = null; }
}
function count(w, H, now) {
  const on = online(H); w.n = on.length;
  // the furthest-along run becomes the shared one
  if (!H.sim && on.length >= 2) activate(w, H, now, on.reduce((a, b) => (b[1].seed?.wave ?? 0) > (a[1].seed?.wave ?? 0) ? b : a)[0]);
  else if (H.sim) {
    if (H.seats.size <= 1 || !on.length) deactivate(w, H);
    else H.alone = on.length <= 1 ? (H.alone || now) : 0;
  }
}

export function tick(w, now) {
  const H = hubs.get(w);
  if (!H?.sim) return false;
  if (H.alone && now - H.alone > ALONE_MS) { deactivate(w, H); return true; }
  const sim = H.sim, dt = 1 / T.simHz;
  H.acc += Math.min(250, Math.max(0, now - H.last)) / 1000; H.last = now;

  let n = 0;
  while (H.acc >= dt && n < 5) {
    sim.step(dt); H.acc -= dt; n++;
    for (const S of H.seats.values()) S.budget = Math.min(30, S.budget + dt * 15);
    if (sim.phase === 'won' || sim.phase === 'lost') {
      H.endT += dt; sim.phaseT = Math.max(0, AGAIN_S - H.endT);
      const hs = sim.heroes.filter(h => !h.bot);
      if (H.endT > AGAIN_S || (hs.length && hs.every(h => h.again))) { restart(w, H); break; }
    }
  }
  if (n > 4) H.acc = 0;
  // any incoming packet can trigger a snapshot, so keep the published state current
  if (n) publish(w, H);
  if (now - H.pub >= 95) { H.pub = now; return true; }
  return false;
}
/** After an internal fault, hand everyone back to local play. */
export function recover(w) { const H = hubs.get(w); if (H) deactivate(w, H); }
function restart(w, H) {
  const old = H.sim;
  // a defeat on the shared sand resumes from the last boss checkpoint
  const wave = old.phase === 'lost' ? Math.floor(old.wave / 3) * 3 : 0;
  H.sim = new Arena({ seed: (H.seed + w.gen * 7919 + 1) >>> 0, diff: old.diff, wave });
  H.ev = []; H.endT = 0; w.gen++;
  for (const S of H.seats.values()) S.seed = S.build = null;
  for (const [id, S] of online(H)) enlist(H, id, S);
  H.pub = 0;
}

export function reduce(w, s, prev, { seatId, now }) {
  const H = hubs.get(w), S = H?.seats.get(seatId);
  if (!S) return w;
  const fresh = Math.min(s.q.length, s.n - S.ack); S.ack = Math.max(S.ack, s.n);
  const ops = fresh > 0 ? s.q.slice(s.q.length - fresh) : [];
  const first = S.cls < 0;
  if (first || !H.sim) { S.cls = s.c % 8 % CLASSES.length; S.skin = s.c >> 3; }
  for (const c of ops) {
    if (H.sim) break;
    if (c[0] === OP.SEED2) S.pend = { talents: [0, 1, 2].map(i => Math.floor(c[1] / 3 ** i) % 3 - 1), trinkets: TRINKETS.map((_, i) => i).filter(i => c[2] & (1 << i)).slice(0, 3), scrolls: [0, 1, 2].map(i => (c[3] >> (i * 2)) & 3), boons: [] };
    else if (c[0] === OP.SEED3 && S.pend) S.pend.boons = c.slice(1);
    else if (c[0] === OP.SEED) {
      const cap = Math.min(MAX_RANK, 1 + c[1]);
      S.seed = { wave: c[1], diff: c[2], gold: Math.min(c[3], 400 + c[1] * 400), weapon: Math.min(c[4], cap), armorR: Math.min(c[5], cap), draught: c[6], score: Math.min(c[7], 5000 + c[1] * 6000) };
      S.build = S.pend; S.pend = null;
      if (S.build) S.build.boons = S.build.boons.slice(0, c[1]);
    }
  }
  if (!H.sim) { if (first || ops.length) count(w, H, now); if (!H.sim) return w; }
  const sim = H.sim; let h = sim.heroes.find(o => o.owner === seatId);
  if (!h) { h = enlist(H, seatId, S); h.ack = S.ack; publish(w, H); }
  h.ack = S.ack;
  if (s.g !== w.gen) return w;
  const p = s.p;
  setPose(sim, h, uq(p[0]), uq(p[1]), uqa(p[2]), !!(p[3] & 1), p[4]);
  h.y = p[5] / 20;
  for (const c of ops) {
    if (S.budget < 1) break; S.budget--;
    if (c[0] === OP.AGAIN) h.again = true; else if (c[0] < OP.SEED) command(sim, h, c);
  }
  if (ops.length) publish(w, H);
  return w;
}


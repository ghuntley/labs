// The battle itself: soldiers, banners, tickets, engines and destruction.
// Runs unchanged in the browser (solo) and on the hub (live). No DOM.
import { T, F } from './tuning.js';
import { CLASSES, WEAPONS, WID, VEHICLES, FLEET, SCORE, SCORE_KEYS, botName } from './data.js';
import { POINTS, BASES, ground, BX, BZ, WATER } from './map.js';
import { World, Nav, navX, navZ } from './world.js';
import { clamp, rng, fx, fz, yawTo, wrap, lob, lobTimed, lobTime } from './util.js';
import { thinkSquads, stepBot, stepBotVehicle, initBot } from './bots.js';

export const DEAD = 0, ALIVE = 1, DOWN = 2;
export const ACT = { idle: 0, wind: 1, strike: 2, shoot: 3, draw: 4, guard: 5, toss: 6, revive: 7, stagger: 8, charge: 9, reload: 10, bandage: 11, cast: 12, cheer: 13 };
export const OP = { SPAWN: 0, HIT: 1, VHIT: 2, BLAST: 3, SMASH: 4, GADGET: 5, REVIVE: 6, ENTER: 7, EXIT: 8, GIVEUP: 9, ORDER: 10, BARRAGE: 11, BANDAGE: 12, REPAIR: 13, SPOT: 14, SIDE: 15 };
// spawn targets
export const AT = { auto: 0, base: 1, point: 2, squad: 7, veh: 8 };
export const ORDER_FOLLOW = 5, ORDER_NONE = 6;
export const HF = { head: 1, heavy: 2 };

const G_SATCHEL = 0, G_SUPPLY = 1, G_KEG = 2, G_SMOKE = 3, G_FIRE = 4;
export const GK = { satchel: G_SATCHEL, supply: G_SUPPLY, keg: G_KEG, smoke: G_SMOKE, fire: G_FIRE };
const MIX = [0, 3, 1, 0, 4, 2, 3, 0, 1, 4, 2, 3];

export function makeSoldier(i, team, squad) {
  return {
    i, team, squad, cls: 0, seat: 0, name: '', x: 0, y: 0, z: 0, vx: 0, vz: 0, kx: 0, kz: 0, yaw: 0, pitch: 0,
    st: DEAD, hp: 0, maxHp: 100, life: 0, act: 0, actN: 0, actT: 0, veh: -1, guard: false, guardT: -9, crouch: false, sprint: false,
    bleed: false, alt: false, markT: 0, shieldT: 0, hurtT: -9, downT: 0, respawnT: 0, stagT: 0, killer: -1, killW: 0,
    k: 0, d: 0, a: 0, rev: 0, caps: 0, score: 0, streak: 0, best: 0,
    gadT: 0, throws: 0, bandages: 0, budget: 600, hits: null, spotBy: -1, revBy: -1, ai: null, online: true, side: 0,
  };
}

export class Sim {
  constructor({ seed = 1, teamSize = T.teamSize, tickets = T.tickets, live = false, limitS = T.matchLimitS, diff = 1, warmup = 0 } = {}) {
    this.seed = seed >>> 0; this.R = rng(this.seed);
    this.teamSize = teamSize; this.startTickets = tickets; this.live = live; this.limitS = limitS; this.diff = diff;
    this.world = new World(); this.nav = new Nav(this.world);
    this.events = []; this.evN = 0; this.round = 0; this.clock = 0;
    this.perTeam = Math.ceil(teamSize / T.squadSize);
    this.men = [];
    for (let t = 0; t < 2; t++) for (let k = 0; k < teamSize; k++) {
      const s = makeSoldier(this.men.length, t, t * this.perTeam + Math.floor(k / T.squadSize));
      s.name = botName(s.i, this.seed % 31);
      this.men.push(s);
    }
    this.squads = [];
    for (let q = 0; q < this.perTeam * 2; q++) this.squads.push({ i: q, team: q < this.perTeam ? 0 : 1, goal: 2, order: ORDER_NONE, orderT: 0, renown: 0, thinkT: 0, leader: -1, men: this.men.filter(s => s.squad === q) });
    this.vehs = [];
    for (let t = 0; t < 2; t++) FLEET.forEach((type, k) => this.vehs.push({ i: this.vehs.length, type, team: t, park: this.world.map.parks[t][k], x: 0, y: 0, z: 0, yaw: 0, tyaw: 0, pitch: 0, speed: 0, hp: 0, alive: false, driver: -1, respawnT: 0, fireT: 0, fire2T: 0, actN: 0, act2N: 0, hurtT: -9, hurtBy: -1, idleT: 0, ai: {} }));
    this.cells = new Map();
    this.reset();
    if (warmup) for (let i = 0; i < warmup * T.simHz; i++) this.step(1 / T.simHz);
    if (warmup) this.events.length = 0;
  }

  reset() {
    this.round++;
    this.t = 0; this.over = false; this.winner = -1; this.overT = 0;
    this.tickets = [this.startTickets, this.startTickets];
    this.points = POINTS.map((p, i) => ({ i, owner: -1, cap: 0, n: [0, 0], fight: false }));
    // each crown opens holding its nearest banner
    this.points[0].owner = 0; this.points[0].cap = -1; this.points[4].owner = 1; this.points[4].cap = 1;
    this.world.reset(); this.nav.rebuild();
    this.projs = []; this.gads = []; this.gadN = 0; this.timers = [];
    this.navT = 0; this.holdT = 0;
    for (const q of this.squads) Object.assign(q, { goal: 2, order: ORDER_NONE, orderT: 0, renown: 0, thinkT: 0 });
    for (const s of this.men) {
      Object.assign(s, { st: DEAD, hp: 0, veh: -1, k: 0, d: 0, a: 0, rev: 0, caps: 0, score: 0, streak: 0, best: 0, respawnT: 0, markT: 0, killer: -1, hits: null });
      if (!s.seat) { s.cls = MIX[(s.i + s.squad) % MIX.length]; initBot(this, s); }
    }
    for (const v of this.vehs) this.parkVehicle(v);
    thinkSquads(this, true);
    // the first squad of each crown, where players start, always makes for the keep
    for (const t of [0, 1]) { const q = this.squads[t * this.perTeam]; q.goal = 2; q.thinkT = 25; }
    // opening muster: everyone on the field in front of camp, vanguard further out
    for (const s of this.men) if (!s.seat) this.muster(s);
    // the vanguard has already marched out, so the lines meet sooner
    for (const q of this.squads) {
      const lead = q.men[0], D = this.nav.field(q.goal), d = { x: 0, z: 0 };
      let x = lead.x, z = lead.z; const qi = q.i % this.perTeam, far = (q.goal === 2 ? T.musterAdvanceM : T.musterAdvanceM * 0.5) - (qi % 3) * 8;
      for (let k = 0; k < far; k += 2) { if (!this.nav.dir(D, x, z, d)) break; x += d.x * 2; z += d.z * 2; }
      const yaw = yawTo(d.x || (q.team ? -1 : 1), d.z);
      q.men.forEach((s, k) => { if (s.seat) return; const side = (k % 3 - 1) * 3 + this.R.range(-1, 1), back = (k / 3 | 0) * 3.5 + this.R.range(0, 1.5); this.place(s, x - fx(yaw) * back - fz(yaw) * side, z - fz(yaw) * back + fx(yaw) * side, yaw); });
    }
  }
  muster(s) {
    const q = this.squads[s.squad], b = BASES[s.team], dir = s.team ? -1 : 1;
    const qi = s.squad % this.perTeam, lane = (((qi * 3) % this.perTeam) - (this.perTeam - 1) / 2) * 5;
    const g = POINTS[q.goal] || POINTS[2];
    const fwd = 24 + (qi % 2) * 7;
    const x = b.x + dir * fwd + this.R.range(-3, 3), z = lane + this.R.range(-2.5, 2.5) + Math.sign(g.z) * 4;
    this.place(s, x, z, yawTo(g.x - x, g.z - z));
  }

  emit(type, o = {}) { o.type = type; o.n = ++this.evN; o.t = this.clock; this.events.push(o); if (this.events.length > 600) this.events.splice(0, 200); return o; }

  // ------------------------------------------------------------ people
  humans() { return this.men.filter(s => s.seat); }
  bySeat(seat) { return this.men.find(s => s.seat === seat) || null; }
  pickTeam(pref) {
    const n = [0, 0]; for (const s of this.men) if (s.seat) n[s.team]++;
    const half = Math.ceil(8 / 2);
    if (pref === 2 || pref === 3) { const t = pref - 2; return n[t] >= 6 ? 1 - t : t; }
    if (pref === 1) return n[0] > n[1] ? 1 : n[1] > n[0] ? 0 : 1; // rivals: the thinner side
    // allies: join the larger side while it has room in a squad-sized group
    const big = n[1] > n[0] ? 1 : 0;
    return n[big] < half ? big : 1 - big;
  }
  addHuman(seat, name, pref = 0) {
    const old = this.bySeat(seat); if (old) return old;
    const team = this.pickTeam(pref);
    const qs = this.squads.filter(q => q.team === team);
    const count = q => q.men.filter(s => s.seat).length;
    let q = qs.find(q => count(q) > 0 && count(q) < 4) || qs.find(q => count(q) === 0) || qs.find(q => count(q) < q.men.length);
    if (!q) return null;
    const s = q.men.find(s => !s.seat && s.veh < 0) || q.men.find(s => !s.seat);
    if (s.veh >= 0) this.leaveVehicle(s);
    Object.assign(s, { seat, name, st: DEAD, hp: 0, veh: -1, ai: null, k: 0, d: 0, a: 0, rev: 0, caps: 0, score: 0, streak: 0, best: 0, respawnT: 0, online: true, hits: null, killer: -1, budget: 600, side: pref, joined: this.t });
    s.life = (s.life + 1) & 63;
    if (q.leader < 0 || !this.men[q.leader].seat) q.leader = s.i;
    // leave the engines parked a little longer for players
    if (this.t < 1) for (const v of this.vehs) if (v.team === team) v.ai.wait = Math.max(v.ai.wait, this.R.range(10, 18));
    return s;
  }
  removeHuman(seat) {
    const s = this.bySeat(seat); if (!s) return;
    if (s.veh >= 0) this.leaveVehicle(s);
    const q = this.squads[s.squad];
    Object.assign(s, { seat: 0, name: botName(s.i, this.seed % 31), st: DEAD, hp: 0, respawnT: 3, k: 0, d: 0, a: 0, rev: 0, caps: 0, score: 0, streak: 0, online: true });
    s.life = (s.life + 1) & 63;
    initBot(this, s);
    if (q.leader === s.i) { const h = q.men.find(m => m.seat); q.leader = h ? h.i : -1; if (!h) q.order = ORDER_NONE; }
  }

  place(s, x, z, yaw) {
    const k = this.nav.nearestOpen(x, z);
    if (!this.nav.open(x, z) || this.world.blocked(x, ground(x, z), z, 0.4, 1.8)) { x = navX(k); z = navZ(k); }
    const c = CLASSES[s.cls];
    Object.assign(s, { x, z, y: ground(x, z), yaw, pitch: 0, vx: 0, vz: 0, kx: 0, kz: 0, st: ALIVE, hp: c.hp, maxHp: c.hp, act: 0, actT: 0, veh: -1, guard: false, crouch: false, sprint: false,
      bleed: false, alt: false, markT: 0, shieldT: T.spawnShieldS, hurtT: -9, stagT: 0, gadT: s.seat ? 0 : this.R.range(4, 15), throws: c.throws, bandages: T.bandages, hits: null, spotBy: -1, revBy: -1, killer: -1, spawnT: this.t });
    s.life = (s.life + 1) & 63;
    if (s.ai) Object.assign(s.ai, { tgt: -1, vtgt: -1, mode: 0, windT: 0, cool: 1, revive: -1, wantVeh: -1, stuckT: 0, lx: x, lz: z, seenT: 0, shots: 0, hold: null });
  }

  squadMate(s) {
    let best = null;
    for (const m of this.squads[s.squad].men) {
      if (m === s || m.st !== ALIVE || m.veh >= 0) continue;
      if (this.t - m.hurtT < 4 || this.enemyNear(m.x, m.z, s.team, T.squadSpawnSafeM)) continue;
      if (!best || m.seat) best = m;
    }
    return best;
  }
  canSpawnAt(team, pi) { const p = this.points[pi]; return p && p.owner === team && p.n[1 - team] === 0; }
  spawnPos(s, at) {
    const b = BASES[s.team], dir = s.team ? -1 : 1, q = this.squads[s.squad];
    const g = POINTS[q.goal] || POINTS[2];
    if (at === AT.auto) {
      if (s.seat && this.t < 6) { const m = q.men.find(m => m !== s && m.st === ALIVE && m.veh < 0); if (m) return { x: m.x + fx(m.yaw) * 4 - fz(m.yaw) * 1.5, z: m.z + fz(m.yaw) * 4 + fx(m.yaw) * 1.5, yaw: m.yaw }; }
      if (s.seat && this.squadMate(s) && this.t > 20) at = AT.squad;
      else {
        let bi = -1, bd = 1e9;
        for (const p of this.points) if (this.canSpawnAt(s.team, p.i)) { const d = Math.hypot(POINTS[p.i].x - g.x, POINTS[p.i].z - g.z) + (s.seat ? 0 : this.R() * 90); if (d < bd) { bd = d; bi = p.i; } }
        at = bi >= 0 && (s.seat || this.R() < 0.8) ? AT.point + bi : AT.base;
      }
    }
    if (at === AT.squad) {
      const m = this.squadMate(s);
      if (m) return { x: m.x - fx(m.yaw) * 2 + this.R.range(-1, 1), z: m.z - fz(m.yaw) * 2 + this.R.range(-1, 1), yaw: m.yaw };
      at = AT.base;
    }
    if (at >= AT.point && at < AT.point + 5 && this.canSpawnAt(s.team, at - AT.point)) {
      const p = POINTS[at - AT.point];
      // arrive on the home side of the banner
      const hx = b.x - p.x, hz = b.z - p.z, hd = Math.hypot(hx, hz) || 1, a = this.R.range(-1.2, 1.2), r = this.R.range(6, 13);
      const ux = (hx / hd) * Math.cos(a) - (hz / hd) * Math.sin(a), uz = (hx / hd) * Math.sin(a) + (hz / hd) * Math.cos(a);
      const x = p.x + ux * r, z = p.z + uz * r;
      const tx = g === p ? -b.x : g.x, tz = g === p ? 0 : g.z;
      return { x, z, yaw: yawTo(tx - x, tz - z) };
    }
    const x = b.x + dir * this.R.range(14, 22), z = this.R.range(-16, 16);
    return { x, z, yaw: yawTo(g.x - x, g.z - z) };
  }
  spawn(s, cls, at = AT.auto) {
    if (this.over || s.st !== DEAD) return false;
    s.cls = clamp(cls | 0, 0, CLASSES.length - 1);
    let v = null;
    if (at >= AT.veh) { v = this.vehs[at - AT.veh]; if (!v || !this.canEnter(s, v)) v = null; at = AT.base; }
    if (v) { this.place(s, v.x, v.z, v.yaw); this.enterVehicle(s, v); }
    else { const p = this.spawnPos(s, at); this.place(s, p.x, p.z, p.yaw); }
    this.emit('spawn', { s: s.i });
    return true;
  }

  // ------------------------------------------------------------ spatial hash
  rehash() {
    this.cells.clear();
    for (const s of this.men) if (s.st !== DEAD) {
      const k = ((s.x + 256) >> 4) + ((s.z + 256) >> 4) * 64;
      const c = this.cells.get(k); if (c) c.push(s); else this.cells.set(k, [s]);
    }
  }
  near(x, z, r, fn) {
    const i0 = (x - r + 256) >> 4, i1 = (x + r + 256) >> 4, j0 = (z - r + 256) >> 4, j1 = (z + r + 256) >> 4, r2 = r * r;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = this.cells.get(i + j * 64); if (!c) continue;
      for (let k = 0; k < c.length; k++) { const s = c[k], dx = s.x - x, dz = s.z - z; if (dx * dx + dz * dz <= r2 && fn(s, dx * dx + dz * dz) === false) return; }
    }
  }
  enemyNear(x, z, team, r) { let f = false; this.near(x, z, r, s => { if (s.team !== team && s.st === ALIVE) { f = true; return false; } }); return f; }

  // ------------------------------------------------------------ main step
  step(dt) {
    this.clock += dt;
    if (this.over) {
      this.overT += dt;
      if (this.live && this.overT > T.intermissionS) { this.reset(); this.emit('round', { r: this.round }); }
      return;
    }
    this.t += dt;
    this.rehash();
    this.people = this.men.filter(s => s.seat && s.st === ALIVE && s.veh < 0);
    this.crewT = (this.crewT || 0) - dt;
    if (this.crewT <= 0) { this.crewT = 3; this.crewUp(); }
    this.navT -= dt;
    if (this.navT <= 0) { this.navT = T.navRebuildS; this.nav.refresh(); }
    thinkSquads(this, false);
    for (const s of this.men) this.stepMan(s, dt);
    for (const v of this.vehs) this.stepVehicle(v, dt);
    this.stepProjs(dt);
    this.stepGadgets(dt);
    if (this.timers.length) {
      const due = this.timers.filter(m => m.at <= this.t);
      if (due.length) { this.timers = this.timers.filter(m => m.at > this.t); for (const m of due) m.fn(); }
    }
    this.stepPoints(dt);
  }

  // Send a nearby bot to any engine left idle, heaviest first.
  crewUp() {
    for (let i = this.vehs.length - 1; i >= 0; i--) {
      const v = this.vehs[i];
      if (!v.alive || v.driver >= 0 || v.ai.wait > 0 || v.ai.claim > this.t) continue;
      let best = null, bd = 1e9;
      for (const s of this.men) {
        if (s.team !== v.team || !s.ai || s.st !== ALIVE || s.veh >= 0 || s.ai.wantVeh >= 0 || s.ai.tgt >= 0 || this.t < s.ai.noVeh) continue;
        const d = Math.hypot(s.x - v.x, s.z - v.z) + (this.squads[s.squad].leader >= 0 ? 400 : 0); if (d < bd) { bd = d; best = s; }
      }
      if (!best) continue;
      if (Math.hypot(best.x - v.x, best.z - v.z) > 45) { v.ai.goal = this.squads[best.squad].goal; best.life = (best.life + 1) & 63; this.enterVehicle(best, v); continue; }
      best.ai.wantVeh = v.i; best.ai.wantT = v.ai.claim = this.t + 16;
    }
  }
  setAct(s, a, dur = 0.4) { s.act = a; s.actT = dur; s.actN = (s.actN + 1) & 3; }

  stepMan(s, dt) {
    if (s.st === DEAD) {
      s.respawnT -= dt;
      if (!s.seat && s.respawnT <= 0) {
        if (this.R() < 0.15) s.cls = MIX[this.R.int(MIX.length)];
        this.spawn(s, s.cls, AT.auto);
      }
      return;
    }
    if (s.markT > 0) s.markT -= dt;
    if (s.st === DOWN) {
      s.downT -= dt;
      if (s.revBy >= 0) {
        const r = this.men[s.revBy], far = Math.hypot(r.x - s.x, r.z - s.z) > 5;
        if (r.st !== ALIVE || (far && !(r.ai && r.ai.revive === s.i)) || (s.heldT = (s.heldT || 0) + dt) > 15) s.revBy = -1; else if (!far) s.downT = Math.max(s.downT, 1);
      }
      this.slide(s, dt);
      if (s.downT <= 0) this.kill(s);
      return;
    }
    if (s.shieldT > 0) s.shieldT -= dt;
    if (s.stagT > 0) s.stagT -= dt;
    if (s.gadT > 0) s.gadT -= dt;
    if (s.seat) s.budget = Math.min(900, s.budget + 260 * dt);
    // bleeding and slow recovery
    if (s.bleed) { if (s.hp > T.bleedFloor) s.hp = Math.max(T.bleedFloor, s.hp - T.bleedPerS * dt); }
    else if (this.t - s.hurtT > T.regenDelayS) {
      const b = BASES[s.team], home = Math.abs(s.x - b.x) < 30 && Math.abs(s.z - b.z) < 30;
      const cap = home || !s.seat ? s.maxHp : s.maxHp * T.regenCapFrac;
      if (s.hp < cap) s.hp = Math.min(cap, s.hp + T.regenPerS * (home ? 4 : 1) * dt);
    }
    if (s.veh >= 0) { const v = this.vehs[s.veh]; s.x = v.x; s.y = v.y; s.z = v.z; if (!s.seat) s.yaw = v.tyaw; return; }
    if (!s.seat) {
      if (s.actT > 0) { s.actT -= dt; if (s.actT <= 0) s.act = 0; }
      stepBot(this, s, dt);
    }
  }
  slide(s, dt) {
    if (s.seat || (s.kx === 0 && s.kz === 0)) return;
    s.x += s.kx * dt; s.z += s.kz * dt;
    const k = Math.exp(-T.knockDecayK * dt); s.kx *= k; s.kz *= k;
    if (Math.abs(s.kx) + Math.abs(s.kz) < 0.2) s.kx = s.kz = 0;
    this.world.collide(s, 0.35, 1.8); s.y = ground(s.x, s.z);
  }

  // ------------------------------------------------------------ combat
  award(s, key, mul = 1) {
    if (!s) return;
    const pts = Math.round(SCORE[key] * mul);
    s.score = Math.min(T.maxScore, s.score + pts);
    if (s.seat) this.emit('score', { s: s.i, key: SCORE_KEYS.indexOf(key), pts });
  }
  renown(s, n) { const q = this.squads[s.squad]; q.renown = Math.min(T.renownMax, q.renown + n); }

  // Returns damage dealt.
  hurt(v, amt, by, w, flags = 0, kx = 0, kz = 0) {
    if (this.over || v.st === DEAD || amt <= 0) return 0;
    const W = WEAPONS[w];
    if (by && by.team === v.team && by !== v) return 0;
    if (v.st === DOWN) {
      if (W.kind !== 'melee' && W.kind !== 'shot' && amt > 40) this.kill(v);
      return 0;
    }
    if (v.shieldT > 0) return 0;
    if (v.veh >= 0 && !VEHICLES[this.vehs[v.veh].type].exposed) return 0;
    if (by) by.shieldT = 0;
    if (v.guard && by && by !== v && (W.kind === 'melee' || W.kind === 'shot')) {
      const ang = Math.abs(wrap(yawTo(by.x - v.x, by.z - v.z) - v.yaw));
      if (ang < T.blockArcDeg * Math.PI / 180) {
        const c = CLASSES[v.cls], gw = WEAPONS[c.melee].guard || 0.5;
        if (W.breaks) { v.stagT = T.guardBreakStaggerS; v.guard = false; this.emit('guardbreak', { s: v.i, by: by.i }); }
        else if (F.parry && W.kind === 'melee' && v.seat && this.t - v.guardT <= T.parryMs / 1000 + (this.live ? 0.15 : 0)) {
          by.stagT = T.parryStaggerS; if (by.ai) { by.ai.windT = 0; by.ai.cool = T.parryStaggerS; this.setAct(by, ACT.stagger, T.parryStaggerS); }
          this.award(v, 'parry'); this.emit('parry', { s: v.i, by: by.i });
          return 0;
        } else {
          this.emit('block', { s: v.i, by: by.i, w });
          amt *= gw >= 1 ? (W.kind === 'shot' ? 0 : T.blockChipMul * 0.5) : 1 - gw * 0.8;
          if (amt < 1) return 0;
        }
      }
    }
    const plate = CLASSES[v.cls].plate; if (plate && v.seat && W.kind === 'shot') amt *= plate;
    if (by && !by.seat) {
      amt *= W.mounted ? 0.85 : W.kind === 'melee' ? T.botMeleeMul : T.botRangedMul;
      if (v.seat) {
        amt *= T.botVsHumanMul * this.diff;
        if (F.lastStand && v.hp > v.maxHp * T.lastStandFrac && amt >= v.hp) amt = v.hp - 1;
      }
    }
    if (v.god) amt = Math.min(amt, v.hp - 1);
    if (amt <= 0) return 0;
    v.hp -= amt; v.hurtT = this.t;
    if (by && by !== v) { (v.hits ||= new Map()).set(by.i, this.t); }
    if (F.bleed && amt >= T.bleedThreshold && v.seat) v.bleed = true;
    const kn = W.knock || 0;
    if (kn && !v.seat) { v.kx += kx * kn; v.kz += kz * kn; }
    if (W.stagger) { v.stagT = W.stagger; if (v.ai) { v.ai.windT = 0; v.ai.cool = W.stagger; } }
    if (v.seat || (by && by.seat)) this.emit('hurt', { s: v.i, by: by ? by.i : -1, amt: Math.round(amt), w, f: flags });
    if (v.ai && by && by !== v && v.ai.tgt < 0 && by.st === ALIVE) { v.ai.tgt = by.i; v.ai.seenT = this.t; }
    if (v.hp <= 0) this.fell(v, by, w, flags, -v.hp, kx, kz);
    return amt;
  }

  fell(v, by, w, flags, excess, kx, kz) {
    const W = WEAPONS[w];
    v.hp = 0; v.bleed = false; v.guard = false; v.killer = by ? by.i : -1; v.killW = w; v.streak = 0; v.act = 0;
    const mounted = v.veh >= 0;
    if (mounted) this.leaveVehicle(v);
    if (by && by !== v) {
      if (by.seat && CLASSES[by.cls].gadget === 'charge') by.gadT = 0;
      by.k++; by.streak++; by.best = Math.max(by.best, by.streak);
      this.award(by, 'kill');
      if (flags & HF.head) this.award(by, 'head');
      if (W.kind === 'melee' && !W.mounted) this.award(by, 'melee');
      if (W.kind === 'shot' && Math.hypot(by.x - v.x, by.z - v.z) > 70) this.award(by, 'longshot');
      const q = this.squads[by.squad];
      let bonus = 1;
      for (const p of this.points) {
        const P = POINTS[p.i];
        if (Math.hypot(P.x - v.x, P.z - v.z) < P.r + 6) {
          if (p.owner === by.team) this.award(by, 'defend');
          if (q.order === p.i) { this.award(by, 'order'); bonus = T.renownOrderMul; }
          break;
        }
      }
      this.renown(by, T.renownKill * bonus);
      if (v.hits) for (const [i, t] of v.hits) if (i !== by.i && this.t - t < 10) { const h = this.men[i]; h.a++; this.award(h, 'assist'); if (h.squad === by.squad) this.award(h, 'squad'); }
      if (v.markT > 0 && v.spotBy >= 0 && v.spotBy !== by.i) this.award(this.men[v.spotBy], 'spot');
    }
    v.hits = null;
    this.emit('kill', { s: v.i, by: v.killer, w, f: flags, kx: Math.round(kx * 10) / 10, kz: Math.round(kz * 10) / 10 });
    const canDown = !mounted && excess < T.overkill && w !== WID.rubble && (v.seat ? true : !(flags & HF.head) && this.R() < T.botDownChance);
    if (canDown) { v.heldT = 0; v.st = DOWN; v.downT = v.seat ? T.downS : T.botDownS; v.revBy = -1; }
    else this.kill(v);
  }
  kill(v) {
    if (v.st === DEAD) return;
    if (v.veh >= 0) this.leaveVehicle(v);
    v.st = DEAD; v.hp = 0; v.d++; v.revBy = -1;
    v.respawnT = v.seat ? T.respawnS : T.botRespawnS + this.R() * T.botRespawnJitterS;
    this.tickets[v.team] = Math.max(0, this.tickets[v.team] - T.deathTicketCost);
    this.emit('dead', { s: v.i });
    this.checkEnd();
  }
  revive(v, by) {
    if (v.st !== DOWN || by.st !== ALIVE || by.team !== v.team) return false;
    const surg = CLASSES[by.cls].id === 'surgeon';
    v.st = ALIVE; v.hp = Math.round(v.maxHp * (surg ? 1 : T.reviveHpFrac)); v.bleed = false; v.revBy = -1; v.hurtT = this.t; v.shieldT = 1; v.act = 0; v.killer = -1;
    if (v.ai) { v.ai.tgt = -1; v.ai.cool = 1; v.ai.windT = 0; }
    by.rev++; this.award(by, 'revive'); this.renown(by, T.renownRevive);
    this.emit('revive', { s: v.i, by: by.i });
    return true;
  }
  heal(v, amt, by) {
    if (v.st !== ALIVE || v.hp >= v.maxHp) return 0;
    const h = Math.min(amt, v.maxHp - v.hp); v.hp += h; v.bleed = false;
    if (by && by !== v) { by.healAcc = (by.healAcc || 0) + h; if (by.healAcc >= 25) { by.healAcc = 0; this.award(by, 'heal'); this.renown(by, 2); } }
    return h;
  }

  // ------------------------------------------------------------ explosions and projectiles
  explode(x, y, z, w, by, team = by ? by.team : -1, scale = 1) {
    const W = WEAPONS[w];
    if (W.smoke) { this.addGadget(G_SMOKE, x, ground(x, z), z, 0, by, T.smokeS); this.emit('boom', { x, y, z, w, by: by ? by.i : -1 }); return; }
    const r = W.radiusM * scale;
    this.emit('boom', { x, y, z, w, by: by ? by.i : -1 });
    const hitList = [];
    this.near(x, z, r + 0.5, s => { if (s.st !== DEAD && s.team !== team) hitList.push(s); });
    for (const s of hitList) {
      const dx = s.x - x, dz = s.z - z, dy = s.y + 1 - y, d = Math.hypot(dx, dy, dz);
      if (d > r + 0.5) continue;
      const f = clamp(1.15 - d / r, 0.25, 1), hd = Math.hypot(dx, dz) || 1;
      this.hurt(s, W.dmg * f, by, w, 0, dx / hd, dz / hd);
    }
    for (const v of this.vehs) {
      if (!v.alive || v.team === team) continue;
      const V = VEHICLES[v.type], d = Math.max(0, Math.hypot(v.x - x, v.y + 1.2 - y, v.z - z) - V.radius);
      if (d < r) this.hurtVehicle(v, W.veh * clamp(1.2 - d / r, 0.4, 1), by, w, true);
    }
    if (W.wall) this.broke(this.world.blast(x, y, z, r * 0.85, W.wall * (by && !by.seat ? 0.55 : 1)), by);
    for (const g of this.gads) if (g.k === G_SUPPLY && Math.hypot(g.x - x, g.z - z) < r + 1) { g.hp -= W.wall; if (g.hp <= 0) g.t = 0; }
    if (W.fire) { const gy = ground(x, z); if (y - gy < 3 && gy > WATER) this.addGadget(G_FIRE, x, gy, z, 0, by, T.fireS, team); }
  }
  broke(ids, by) {
    if (!ids || !ids.length) return;
    this.emit('broke', { ids, by: by ? by.i : -1 });
    if (by && by.seat) { by.breachAcc = (by.breachAcc || 0) + ids.length; if (by.breachAcc >= 3) { by.breachAcc = 0; this.award(by, 'breach'); } }
    // rubble hurts those beneath a collapse
    if (ids.length > 3) {
      const P = this.world.map.pieces; let n = 0;
      for (let k = 1; k < ids.length && n < 6; k += 2) {
        const p = P[ids[k]]; if (p.rooted) continue; n++;
        this.near(p.cx, p.cz, 2.5, s => { if (s.st === ALIVE && (!by || s.team !== by.team)) this.hurt(s, WEAPONS[WID.rubble].dmg, by, WID.rubble); });
      }
    }
  }
  // Fire a simulated projectile from a soldier or engine toward a point.
  shoot(by, w, ox, oy, oz, tx, ty, tz, { spread = 0, team = by.team, dmg } = {}) {
    const W = WEAPONS[w];
    let dx = tx - ox, dy = ty - oy, dz = tz - oz; const d = Math.hypot(dx, dz) || 0.01;
    let vx, vy, vz;
    if (W.kind === 'lob') {
      if (W.speed === 0) { vx = vy = vz = 0; }
      else { const L = w === WID.boulder || W.thrown ? lobTimed(d, dy, lobTime(W, d), W.drop) : lob(d, dy, W.speed, W.drop); vx = dx / d * L.h; vz = dz / d * L.h; vy = L.v; }
    } else {
      const t = Math.hypot(d, dy) / W.speed; dy += 0.5 * W.drop * t * t;
      const L = Math.hypot(dx, dy, dz); vx = dx / L * W.speed; vy = dy / L * W.speed; vz = dz / L * W.speed;
    }
    if (spread) { const s = spread * Math.PI / 180 * (W.speed || 10); vx += this.R.range(-s, s); vy += this.R.range(-s, s) * 0.6; vz += this.R.range(-s, s); }
    if (this.projs.length > 160) this.projs.shift();
    const p = { w, x: ox, y: oy, z: oz, vx, vy, vz, by, team, t: 0, dmg: dmg ?? W.dmg, g: W.drop };
    this.projs.push(p);
    this.emit('shot', { by: by ? by.i : -1, w, x: ox, y: oy, z: oz, vx, vy, vz });
    return p;
  }
  stepProjs(dt) {
    const keep = [];
    for (const p of this.projs) {
      const W = WEAPONS[p.w];
      p.t += dt;
      p.vy -= p.g * dt;
      const sx = p.vx * dt, sy = p.vy * dt, sz = p.vz * dt, len = Math.hypot(sx, sy, sz);
      if (p.rest) { if (p.t >= p.rest)  this.explode(p.x, p.y, p.z, p.w, p.by, p.team); else keep.push(p); continue; }
      let end = len, hitMan = null, hitVeh = null;
      const ux = sx / (len || 1), uy = sy / (len || 1), uz = sz / (len || 1);
      const wall = this.world.rayBoxes(p.x, p.y, p.z, ux, uy, uz, len, false, p.team);
      const box = this.world.hitBox;
      if (wall < end) end = wall;
      if (!W.thrown) {
        let bt = end;
        this.near(p.x + sx / 2, p.z + sz / 2, len / 2 + 1.5, s => {
          if (s.team === p.team || s.st !== ALIVE) return;
          if (s.veh >= 0 && !VEHICLES[this.vehs[s.veh].type].exposed) return;
          const t = ((s.x - p.x) * ux + (s.z - p.z) * uz);
          const hl = Math.hypot(ux, uz) || 1e-6, along = clamp(t / (hl * hl), 0, len);
          const cx = p.x + ux * along - s.x, cz = p.z + uz * along - s.z, cy = p.y + uy * along - s.y - (s.veh >= 0 ? 1 : 0);
          const rr = s.seat ? 0.38 : 0.5;
          if (cx * cx + cz * cz < rr * rr && cy > 0 && cy < (s.crouch ? 1.3 : 1.9) && along <= bt) { bt = along; hitMan = s; }
        });
        for (const v of this.vehs) {
          if (!v.alive || v.team === p.team) continue;
          const V = VEHICLES[v.type];
          const t = clamp((v.x - p.x) * ux + (v.y + 1.2 - p.y) * uy + (v.z - p.z) * uz, 0, len);
          if (t <= bt && Math.hypot(p.x + ux * t - v.x, p.y + uy * t - v.y - 1.2, p.z + uz * t - v.z) < V.radius + 0.3) { bt = t; hitVeh = v; hitMan = null; }
        }
        end = bt;
      }
      p.x += ux * end; p.y += uy * end; p.z += uz * end;
      const gy = ground(p.x, p.z), landed = p.y <= gy;
      if (landed) p.y = gy;
      if (W.kind === 'lob') {
        if (W.fuseS) {
          if (landed || end < len || p.t > 4) { p.x -= ux * 0.3; p.z -= uz * 0.3; p.rest = p.t + W.fuseS; p.y = Math.max(ground(p.x, p.z), landed ? gy : p.y) + 0.2; }
          keep.push(p);
          continue;
        }
        if (landed || end < len || hitMan || hitVeh || p.t > 8) { this.explode(p.x - ux * 0.3, p.y + 0.2, p.z - uz * 0.3, p.w, p.by, p.team); continue; }
      } else {
        if (hitVeh) { this.hurtVehicle(hitVeh, W.veh, p.by, p.w); continue; }
        if (hitMan) { const hl = Math.hypot(ux, uz) || 1; this.hurt(hitMan, p.dmg, p.by, p.w, 0, ux / hl, uz / hl); continue; }
        if (end < len) { if (box && box.id !== undefined && W.wall) this.broke(this.world.damage(box.id, W.wall), p.by); else if (box && box.gad) { box.gad.hp -= 10; if (box.gad.hp <= 0) box.gad.t = 0; } continue; }
        if (landed || p.t > 4) continue;
      }
      keep.push(p);
    }
    this.projs = keep;
  }

  // ------------------------------------------------------------ gadgets
  addGadget(k, x, y, z, yaw, by, t, team = by ? by.team : 0) {
    if (this.gads.length >= T.maxGadgets) this.dropGadget(this.gads.shift());
    const g = { id: ++this.gadN, k, x, y, z, yaw, by, team, t, tick: 0, hp: 300 };
    if (k === G_SUPPLY) { g.box = mantletBox(g); g.box.gad = g; this.world.extra.push(g.box); }
    this.gads.push(g);
    return g;
  }
  dropGadget(g) { if (g.box) { const i = this.world.extra.indexOf(g.box); if (i >= 0) this.world.extra.splice(i, 1); } }
  useGadget(s, x, y, z, yaw) {
    const c = CLASSES[s.cls];
    if (s.gadT > 0.5 && s.seat) return false;
    s.gadT = c.gadgetS;
    const gy = this.world.floor(x, z, y + 1);
    switch (c.gadget) {
      case 'charge': s.chargeT = this.t; break;
      case 'satchel': this.addGadget(G_SATCHEL, x, gy, z, yaw, s, T.satchelS); break;
      case 'supply': this.addGadget(G_SUPPLY, x, gy, z, yaw, s, T.supplyS); break;
      case 'keg': this.addGadget(G_KEG, x, gy, z, yaw, s, T.kegFuseS); break;
      case 'mark': this.near(s.x, s.z, T.markRadiusM, o => { if (o.team !== s.team && o.st === ALIVE) { o.markT = T.markS; o.spotBy = s.i; } }); break;
    }
    this.emit('gadget', { s: s.i, c: s.cls, x, y: gy, z });
    return true;
  }
  stepGadgets(dt) {
    for (let i = this.gads.length - 1; i >= 0; i--) {
      const g = this.gads[i]; if (!g) continue;
      g.t -= dt; g.tick -= dt;
      if (g.k === G_SATCHEL) this.near(g.x, g.z, T.satchelRadiusM, s => { if (s.team === g.team && s.st === ALIVE) this.heal(s, T.satchelHealPerS * dt, g.by); });
      else if (g.k === G_FIRE && g.tick <= 0) { g.tick = 0.5; this.near(g.x, g.z, T.fireRadiusM, s => { if (s.team !== g.team && s.st === ALIVE && Math.abs(s.y - g.y) < 2.5) this.hurt(s, T.firePerS / 2, g.by, WID.flames); }); }
      else if (g.k === G_SUPPLY && g.tick <= 0) {
        g.tick = T.supplyEveryS;
        this.near(g.x, g.z, T.supplyRadiusM, s => {
          if (s.team !== g.team || s.st !== ALIVE) return;
          const c = CLASSES[s.cls];
          const need = s.throws < c.throws || s.bandages < T.bandages;
          s.throws = Math.min(c.throws, s.throws + 1); s.bandages = Math.min(T.bandages, s.bandages + 1);
          if (s.seat) this.emit('supplied', { s: s.i });
          if (need && s !== g.by) this.award(g.by, 'supply');
        });
      }
      if (g.t <= 0) {
        this.gads.splice(i, 1); this.dropGadget(g);
        if (g.k === G_KEG) this.explode(g.x, g.y + 0.6, g.z, WID.keg, g.by, g.team);
      }
    }
  }
  smoked(ax, az, bx, bz) {
    for (const g of this.gads) {
      if (g.k !== G_SMOKE) continue;
      const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = clamp(((g.x - ax) * dx + (g.z - az) * dz) / L, 0, 1);
      if (Math.hypot(ax + dx * t - g.x, az + dz * t - g.z) < T.smokeRadiusM * 0.8) return true;
    }
    return false;
  }
  barrage(s, x, z) {
    const q = this.squads[s.squad];
    if (q.renown < T.renownMax) return false;
    // never on a home camp
    for (const b of BASES) if (Math.hypot(b.x - x, b.z - z) < 40) return false;
    q.renown = 0; x = Math.round(x); z = Math.round(z);
    this.emit('barrage', { s: s.i, team: s.team, x, z });
    for (let i = 0; i < T.barrageShots; i++) {
      const [tx, tz] = barrageSpot(x, z, i);
      this.timers.push({ at: this.t + T.barrageDelayS + i * 0.38, fn: () => {
        const gy = ground(tx, tz), top = this.world.ray(tx, gy + 40, tz, 0, -1, 0, 40);
        this.explode(tx, gy + 40 - top + 0.3, tz, WID.barrage, s);
      } });
    }
    return true;
  }

  // ------------------------------------------------------------ engines
  parkVehicle(v) {
    const V = VEHICLES[v.type];
    Object.assign(v, { x: v.park.x, z: v.park.z, y: ground(v.park.x, v.park.z), yaw: v.park.yaw, tyaw: v.park.yaw, pitch: 0, speed: 0, hp: V.hp, alive: true, driver: -1, fireT: 1, fire2T: 1, idleT: 0, hurtBy: -1, ai: { goal: 2, wait: this.live || this.men.some(s => s.seat) ? this.R.range(8, 16) : this.R.range(1, 8) } });
  }
  canEnter(s, v) {
    if (!v.alive || v.team !== s.team) return false;
    if (v.driver < 0) return true;
    return !!s.seat && !this.men[v.driver].seat; // players may take the reins from a bot
  }
  enterVehicle(s, v) {
    if (v.driver >= 0) { const o = this.men[v.driver]; this.leaveVehicle(o); if (o.ai) o.ai.noVeh = this.t + 20; }
    v.driver = s.i; s.veh = v.i; s.guard = false; s.act = 0; v.idleT = 0;
    s.x = v.x; s.y = v.y; s.z = v.z;
    this.emit('enter', { s: s.i, v: v.i });
  }
  leaveVehicle(s) {
    const v = this.vehs[s.veh]; if (!v) { s.veh = -1; return; }
    const V = VEHICLES[v.type];
    v.driver = -1; s.veh = -1; v.speed = 0;
    const side = v.yaw + Math.PI / 2, r = V.radius + 1.2;
    let x = clamp(v.x + fx(side) * r, -BX, BX), z = clamp(v.z + fz(side) * r, -BZ, BZ);
    if (!V.air && this.world.blocked(x, ground(x, z), z, 0.4, 1.8)) { const k = this.nav.nearestOpen(v.x, v.z); x = navX(k); z = navZ(k); }
    s.x = x; s.z = z; s.y = V.air ? Math.max(ground(x, z), v.y) : ground(x, z);
    if (!s.seat) s.y = ground(x, z);
    s.exitN = ((s.exitN || 0) + 1) & 15;
    this.emit('exit', { s: s.i, v: v.i });
  }
  hurtVehicle(v, amt, by, w, blast = false) {
    if (!v.alive || amt <= 0 || this.over) return 0;
    if (by && by.team === v.team) return 0;
    const V = VEHICLES[v.type];
    if (!blast) amt *= V.armor;
    if (by && !by.seat) amt *= v.driver >= 0 && this.men[v.driver].seat ? 0.4 : 0.55;
    if (v.driver >= 0 && this.men[v.driver].god) amt = 0;
    v.hp -= amt; v.hurtT = this.t; v.hurtBy = by ? by.i : -1;
    if (by) by.shieldT = 0;
    if ((by && by.seat) || (v.driver >= 0 && this.men[v.driver].seat)) this.emit('vhurt', { v: v.i, by: by ? by.i : -1, amt: Math.round(amt) });
    if (v.hp <= 0) {
      v.hp = 0; v.alive = false; v.respawnT = V.respawnS;
      const d = v.driver >= 0 ? this.men[v.driver] : null;
      this.emit('wreck', { v: v.i, by: by ? by.i : -1, x: v.x, y: v.y, z: v.z });
      if (by) { this.award(by, V.id === 'horse' ? 'horse' : 'wreck'); this.renown(by, 20); }
      if (d) {
        this.leaveVehicle(d); d.y = ground(d.x, d.z); d.shieldT = 0;
        if (V.id === 'horse') this.hurt(d, 45, by, w);
        else if (!d.god) this.fell(d, by, w, 0, 999, 0, 0);
      }
      if (V.id !== 'horse') this.explode(v.x, Math.max(v.y, ground(v.x, v.z)) + 1, v.z, WID.wreck, by, 1 - v.team);
    }
    return amt;
  }
  stepVehicle(v, dt) {
    const V = VEHICLES[v.type];
    if (!v.alive) { v.respawnT -= dt; if (v.respawnT <= 0) this.parkVehicle(v); return; }
    v.fireT -= dt; v.fire2T -= dt;
    if (v.driver < 0) {
      v.speed = 0; v.idleT += dt; v.ai.wait -= dt;
      const gy = ground(v.x, v.z);
      if (v.y > gy) v.y = Math.max(gy, v.y - 6 * dt);
      if (v.idleT > 40 && Math.hypot(v.x - v.park.x, v.z - v.park.z) > 30) this.parkVehicle(v);
      return;
    }
    const d = this.men[v.driver];
    if (!d.seat) stepBotVehicle(this, v, d, dt);
    // crushing and trampling are judged here for everyone
    const sp = Math.abs(v.speed);
    if (!V.air && sp > (V.crush ? 2.5 : 8) && V.id !== 'mangonel') {
      const ux = fx(v.yaw) * Math.sign(v.speed), uz = fz(v.yaw) * Math.sign(v.speed);
      this.near(v.x + ux, v.z + uz, V.radius + 0.9, s => {
        if (s.team === v.team || s.st !== ALIVE || s.veh >= 0 || Math.abs(s.y - v.y) > 2.5) return;
        if (s.trampleT > this.t) return; s.trampleT = this.t + 1;
        this.hurt(s, V.crush ? 150 : WEAPONS[WID.trample].dmg * clamp(sp / 14, 0.6, 1.3), d, WID.trample, 0, ux, uz);
      });
      if (V.crush || sp > 10) {
        const ids = [], ax = v.x + ux * V.radius, az = v.z + uz * V.radius, r = V.radius * 0.8;
        this.world.query(ax - r, az - r, ax + r, az + r, p => { if (p.id !== undefined && isFinite(p.hp) && p.y0 < v.y + 2.5 && p.y1 > v.y + 0.6 && (V.crush || p.hp <= 110 && p.y1 - (p.base ?? p.y0) < 1.7)) ids.push(p.id); });
        for (const id of ids) this.broke(this.world.damage(id, V.crush ? 900 * dt + 20 : 200), d);
      }
    }
  }

  // ------------------------------------------------------------ conquest
  stepPoints(dt) {
    this.holdT -= dt; const pay = this.holdT <= 0; if (pay) this.holdT = 3;
    let owned0 = 0, owned1 = 0;
    for (const p of this.points) {
      const P = POINTS[p.i]; p.n[0] = p.n[1] = 0;
      const inside = [];
      this.near(P.x, P.z, P.r, s => { if (s.st === ALIVE && s.y - P.y < 14) { p.n[s.team] += s.veh >= 0 ? 2 : 1; inside.push(s); } });
      const [a, b] = p.n; p.fight = a > 0 && b > 0;
      const adv = a - b;
      if (adv !== 0) {
        const team = adv > 0 ? 0 : 1, n = Math.min(T.captureMaxStack, Math.abs(adv));
        const rate = (1 + (n - 1) * T.captureStackBonus) / T.captureS * dt * (team ? 1 : -1);
        const before = p.cap;
        p.cap = clamp(p.cap + rate, -1, 1);
        const mine = inside.filter(s => s.team === team);
        if (p.owner >= 0 && p.owner !== team && before * p.cap <= 0) {
          p.owner = -1; this.emit('neutral', { p: p.i, team });
          for (const s of mine) this.award(s, 'neutralize');
        }
        if (p.owner !== team && Math.abs(p.cap) >= 1) {
          p.owner = team; this.emit('taken', { p: p.i, team });
          const qs = new Set();
          for (const s of mine) {
            s.caps++; this.award(s, 'capture');
            const q = this.squads[s.squad];
            if (q.order === p.i) this.award(s, 'order', 2);
            if (!qs.has(q)) { qs.add(q); this.renown(s, T.renownCapture); }
          }
        } else if (pay && p.owner !== team) for (const s of mine) if (s.seat) this.award(s, 'hold');
      } else if (!a && !b) {
        const rest = p.owner < 0 ? 0 : p.owner ? 1 : -1;
        p.cap += clamp(rest - p.cap, -dt * 0.03, dt * 0.03);
      }
      if (p.owner === 0) owned0++; else if (p.owner === 1) owned1++;
    }
    const diff = owned0 - owned1;
    if (diff > 0) this.tickets[1] = Math.max(0, this.tickets[1] - diff * T.bleedPerPointPerS * dt);
    if (diff < 0) this.tickets[0] = Math.max(0, this.tickets[0] + diff * T.bleedPerPointPerS * dt);
    this.checkEnd();
  }
  checkEnd() {
    if (this.over) return;
    const [a, b] = this.tickets;
    if (a <= 0 || b <= 0 || this.t >= this.limitS) {
      this.over = true; this.overT = 0; this.winner = a === b ? -1 : a > b ? 0 : 1;
      this.emit('end', { w: this.winner });
    }
  }

  // ------------------------------------------------------------ player commands
  // Validates nothing structural (the wire does that) but enforces the rules.
  cmd(s, op, a = 0, b = 0, c = 0, d = 0, e = 0) {
    if (!s || this.over) return false;
    const slack = this.live ? 6 : 2;
    switch (op) {
      case OP.SPAWN: return s.st === DEAD && s.respawnT <= (this.live ? 1 : 0.05) && this.spawn(s, a, b);
      case OP.GIVEUP:
        if (s.st === ALIVE && a === 1) { if (s.veh >= 0) this.leaveVehicle(s); s.killer = -1; this.kill(s); s.respawnT = 1; return true; } // redeploy
        if (s.st === DOWN) { this.kill(s); s.respawnT = 1; return true; } return false;
      case OP.SIDE: {
        if (s.st !== DEAD) return false;
        const seat = s.seat, name = s.name, keep = { k: s.k, d: s.d, a: s.a, rev: s.rev, caps: s.caps, score: s.score, best: s.best };
        this.removeHuman(seat); const n = this.addHuman(seat, name, a ? 3 : 2); if (n) Object.assign(n, keep); return !!n;
      }
      case OP.ORDER: {
        const q = this.squads[s.squad]; q.order = a; q.orderT = this.t; q.leader = s.i;
        if (a < 5) { q.goal = a; q.thinkT = this.t + 5; }
        this.emit('order', { s: s.i, q: q.i, o: a }); return true;
      }
    }
    // late hits from someone just felled still count briefly
    const active = s.st === ALIVE || ((op === OP.HIT || op === OP.BLAST || op === OP.VHIT) && this.t - s.hurtT < 1.5 && s.st === DOWN);
    if (!active) return false;
    const W = WEAPONS[c];
    switch (op) {
      case OP.HIT: { // a target, b life, c weapon, d damage, e flags
        const v = this.men[a];
        if (!v || !W || v.life !== b || v.team === s.team || !this.mayUse(s, c)) return false;
        const dist = Math.hypot(v.x - s.x, v.z - s.z);
        if (dist > (W.kind === 'melee' ? W.reachM + slack + (W.mounted ? 6 : 2) : (W.rangeM || 100) * 1.6 + slack)) return false;
        const dmg = Math.min(d, W.dmg * (e & HF.head ? W.head : 1) * 1.25);
        if (!this.spend(s, dmg)) return false;
        return this.hurt(v, dmg, s, c, e, (v.x - s.x) / (dist || 1), (v.z - s.z) / (dist || 1)) > 0;
      }
      case OP.VHIT: { // a veh, c weapon, d damage
        const v = this.vehs[a];
        if (!v || !W || !this.mayUse(s, c)) return false;
        if (Math.hypot(v.x - s.x, v.z - s.z) > (W.kind === 'melee' ? W.reachM + 6 + slack : 260)) return false;
        const dmg = Math.min(d, W.veh * 1.25);
        if (!this.spend(s, dmg * 0.5)) return false;
        return this.hurtVehicle(v, dmg, s, c) > 0;
      }
      case OP.BLAST: { // c weapon, a b d = x y z
        if (!W || W.kind !== 'lob' || !this.mayUse(s, c, true)) return false;
        if (Math.hypot(a - s.x, d - s.z) > 280) return false;
        if (W.thrown) { if (s.throws <= 0) return false; s.throws--; }
        else {
          const key = 'cd' + c, gap = (W.gapS + (W.reloadS || 0)) * 0.6;
          if (this.live && s[key] > this.t) return false;
          s[key] = this.t + gap;
        }
        s.shieldT = 0;
        this.explode(a, b, d, c, s); return true;
      }
      case OP.SMASH: { // a piece, c weapon
        const p = this.world.map.pieces[a];
        if (!p || !W || !this.mayUse(s, c)) return false;
        if (Math.hypot(p.cx - s.x, p.cz - s.z) > (W.kind === 'melee' ? 12 : 260)) return false;
        if (!this.spend(s, 4)) return false;
        this.broke(this.world.damage(a, W.wall), s); return true;
      }
      case OP.GADGET: { // a b d xyz, e yaw
        if (s.veh >= 0 || Math.hypot(a - s.x, d - s.z) > 8 + slack) return false;
        return this.useGadget(s, a, b, d, e);
      }
      case OP.REVIVE: {
        const v = this.men[a];
        if (!v || v === s || Math.hypot(v.x - s.x, v.z - s.z) > T.reviveRangeM + slack) return false;
        if (b === 1) { if (v.st === DOWN && v.team === s.team) v.revBy = s.i; return true; } // started: hold the timer
        return this.revive(v, s);
      }
      case OP.ENTER: {
        const v = this.vehs[a];
        if (!v || s.veh >= 0 || !this.canEnter(s, v) || Math.hypot(v.x - s.x, v.z - s.z) > T.interactRangeM + VEHICLES[v.type].radius + slack) return false;
        this.enterVehicle(s, v); return true;
      }
      case OP.EXIT: if (s.veh < 0) return false; this.leaveVehicle(s); return true;
      case OP.BARRAGE: return Math.hypot(a - s.x, b - s.z) < T.barrageRangeM + 20 && this.barrage(s, a, b);
      case OP.BANDAGE:
        if (s.bandages <= 0) return false;
        s.bandages--; s.bleed = false; s.hp = Math.min(s.maxHp, s.hp + T.bandageHeal); return true;
      case OP.REPAIR: {
        const v = this.vehs[a], hw = WEAPONS[CLASSES[s.cls].melee];
        if (!v || !v.alive || v.team !== s.team || !hw.repair || Math.hypot(v.x - s.x, v.z - s.z) > 8 + slack) return false;
        if (s.repT > this.t) return false; s.repT = this.t + 0.4;
        const max = VEHICLES[v.type].hp; if (v.hp >= max) return false;
        v.hp = Math.min(max, v.hp + hw.repair); this.award(s, 'repair'); return true;
      }
      case OP.SPOT: {
        const v = this.men[a];
        if (!v || v.team === s.team || v.st !== ALIVE) return false;
        if (v.markT <= 0) { v.markT = T.spotS; v.spotBy = s.i; }
        return true;
      }
    }
    return false;
  }
  mayUse(s, w, late = false) {
    const c = CLASSES[s.cls];
    if (c.w[0] === w || c.w[1] === w || c.tw === w) return true;
    if (w === WID.charge) return c.gadget === 'charge';
    if (s.veh >= 0) return VEHICLES[this.vehs[s.veh].type].w.includes(w) && w !== WID.trample;
    return late && WEAPONS[w].mounted && WEAPONS[w].kind === 'lob' && this.live;
  }
  spend(s, n) { if (!this.live) return true; if (s.budget < n) return false; s.budget -= n; return true; }

  // Adopt a replicated snapshot so a dropped live battle carries on locally.
  adopt(m) {
    this.t = m.t; this.round = m.round; this.tickets = [...m.tickets]; this.over = false;
    m.points.forEach((p, i) => Object.assign(this.points[i], { owner: p.owner, cap: p.cap }));
    this.world.reset(); this.world.dead.set(m.world.dead); this.world.version++; this.nav.rebuild();
    this.projs = []; this.gads = []; this.timers = [];
    for (const o of m.men) {
      const s = this.men[o.i]; if (!s || s.seat) continue;
      s.cls = o.cls; Object.assign(s, { k: o.k, d: o.d, score: o.score });
      if (o.st === ALIVE) { this.place(s, o.x, o.z, o.yaw); s.hp = Math.max(1, o.hp); } else { s.st = DEAD; s.veh = -1; s.respawnT = 2 + this.R() * 5; }
    }
    for (const o of m.vehs) {
      const v = this.vehs[o.i]; this.parkVehicle(v);
      Object.assign(v, { x: o.x, y: o.y, z: o.z, yaw: o.yaw, tyaw: o.tyaw, hp: o.hp, alive: o.alive, respawnT: 10 });
    }
    for (const v of this.vehs) v.driver = -1;
    thinkSquads(this, true);
  }
}

// Where each stone of a barrage lands. Derived from the call so every viewer sees it fall true.
export function barrageSpot(x, z, i) {
  const a = i * 2.4 + (x * 7 + z * 13) % 6.283, r = i ? T.barrageRadiusM * Math.sqrt((i + 0.3) / T.barrageShots) : 0;
  return [x + Math.cos(a) * r, z + Math.sin(a) * r];
}

export function mantletBox(g) {
  // a turned box: x0..z1 bound it, and (c, s) is the direction it spans
  const c = Math.cos(g.yaw), s = -Math.sin(g.yaw), hw = 1.8, hd = 0.3;
  const ex = Math.abs(c) * hw + Math.abs(s) * hd, ez = Math.abs(s) * hw + Math.abs(c) * hd;
  return { x0: g.x - ex, x1: g.x + ex, z0: g.z - ez, z1: g.z + ez, y0: g.y - 0.5, y1: g.y + 1.3, cx: g.x, cz: g.z, turn: { c, s, hw, hd }, alongX: Math.abs(c) > Math.SQRT1_2 };
}


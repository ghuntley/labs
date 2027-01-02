// Capture the standard. The same rules run offline and on the hub.
import { T, W, WID, CLASSES, CID } from './tuning.js';
import { Sim, idle } from './sim.js';
import { arena, ARENAS } from './arenas.js';
import { clamp, len, sub, add, madd, scale, norm, dot, dist, acc, fwd, qlook, mix3 } from './math.js';
import { face, steer, halt, goTo, route, fireAt, sense } from './ai.js';

export const NAMES = [['Lizeth', 'Hild', 'Debby', 'Prez', 'Ilsa', 'Merril', 'Anthon', 'Clave'], ['Karal', 'Ordon', 'Patry', 'Jorg', 'Gwen', 'Kor', 'Mark', 'Dloris']];
const ROLES = [['cap', 'light'], ['def', 'heavy'], ['off', 'medium'], ['chase', 'light'], ['cap', 'medium'], ['def', 'medium'], ['off', 'heavy'], ['chase', 'medium']];
const GEN = { name: 'Generator', hp: T.genHp, speed: 0, r: 5, fixed: true, kit: [] };
const TURRET = { name: 'Sentry', hp: T.turretHp, speed: 0, r: 3, fixed: true, kit: ['turret'], ai: 'anchor' };
export const GUNSHIP = { name: 'Gunship', hp: 520, speed: 34, energy: 160, mass: 6, r: 4, kit: ['jet', 'lance'], carm: true };
export const SKILL = { story: { err: 0.06, react: 0.8, dmg: 0.6 }, normal: { err: 0.04, react: 0.5, dmg: 0.8 }, hard: { err: 0.025, react: 0.3, dmg: 1 } };
export const CALLS = ['attack', 'defend', 'help', 'yes', 'nice'];

export function createMatch(o = {}) {
  const m = new Match(o);
  return m;
}

export class Match {
  constructor(o = {}) {
    this.o = o; this.arenaI = o.arena || 0; this.serial = 1;
    this.limit = o.limit || T.captureLimit; this.length = o.length || T.matchS;
    this.size = o.size ?? T.teamSize; this.skill = SKILL[o.diff] || SKILL.normal;
    this.players = []; this.orders = [null, null];
    this.start();
  }
  start() {
    const keep = this.players.filter(p => p.human);
    this.sim = new Sim(arena(this.arenaI), { mode: 'war', seed: (this.o.seed || 7) + this.serial * 31, rules: this });
    this.sim.nextId = 1;
    this.w = this.sim.w; this.score = [0, 0]; this.clock = this.length; this.phase = 'play'; this.winner = -1; this.orders = [null, null];
    this.flags = this.w.bases.map((B, i) => ({ team: i, home: B.stand, p: [...B.stand], v: [0, 0, 0], state: 0, by: 0, t: 0 }));
    this.players = [];
    this.structs = [];
    this.w.bases.forEach((B, i) => {
      const g = this.sim.spawn({ id: 40 + i * 4, def: GEN, team: i, p: B.gen, x: { struct: 'gen', keep: true, noHook: true, kind: 'gen' } });
      this.structs.push(g);
      B.turrets.forEach((p, j) => this.structs.push(this.sim.spawn({ id: 41 + i * 4 + j, def: TURRET, team: i, p, face: madd(p, B.f, 50), x: { struct: 'turret', keep: true, noHook: true, kind: 'turret', range: T.turretRangeM, err: 0.03 } })));
    });
    this.ships = [0, 1].map(i => ({ team: i, ready: true, t: 0, by: 0 }));
    for (const p of keep) this.join({ seat: p.seat, name: p.name, cls: p.want, team: p.team, local: p.local });
    this.fill();
  }
  gen(team) { return this.structs[team * 3]; }
  powered(team) { return this.gen(team).alive; }

  count(team, humans) { return this.players.filter(p => p.team === team && (!humans || p.human)).length; }
  freeId() { for (let i = 1; i < 40; i++) if (!this.sim.get(i)) return i; return 39; }

  join({ seat = 0, name = 'You', cls = 'medium', team = -1, local = false }) {
    if (team !== 0 && team !== 1) { const a = this.count(0, true), b = this.count(1, true); team = a === b ? (this.count(0) <= this.count(1) ? 0 : 1) : a < b ? 0 : 1; }
    const bots = this.players.filter(p => p.team === team && !p.human);
    if (this.count(team) >= this.size && bots.length) this.drop(bots[bots.length - 1]);
    const b = this.add(team, cls, { human: true, seat, name, local });
    return b;
  }
  add(team, cls, o = {}) {
    const B = this.w.bases[team], slot = this.count(team);
    const p = this.w.free(B.spawns[slot % B.spawns.length], 2);
    const b = this.sim.spawn({ id: this.freeId(), cls, team, p, face: madd(p, B.f, 100), human: !!o.human, remote: !!o.human && !o.local, ai: o.human ? null : 'bot', name: o.name,
      x: { keep: true, seat: o.seat || 0, local: !!o.local, want: cls, role: o.role || 'off', life: 1, caps: 0, budget: T.hitBurst, shield: T.spawnShieldS, useAmmo: !o.human } });
    if (!o.human) b.dmgMul = this.skill.dmg;
    if (o.local) this.sim.me = b;
    this.players.push(b); return b;
  }
  drop(b) {
    this.release(b); this.unboard(b, false);
    this.sim.remove(b); this.sim.bodies = this.sim.bodies.filter(x => x !== b);
    this.players = this.players.filter(x => x !== b);
  }
  leave(seat) { const b = this.players.find(p => p.human && p.seat === seat); if (b) { this.drop(b); this.fill(); } }
  fill() {
    for (const team of [0, 1]) {
      while (this.count(team) < this.size) {
        const mine = this.players.filter(p => p.team === team);
        const i = ROLES.findIndex((r, k) => !mine.some(p => p.ri === k));
        const [role, cls] = ROLES[i < 0 ? 2 : i];
        const name = NAMES[team].find(n => !mine.some(p => p.name === n)) || 'Rider';
        const b = this.add(team, cls, { name, role }); b.ri = i;
      }
    }
  }
  setClass(b, cls) { if (CLASSES[cls]) { b.want = cls; if (b.alive && b.age < 6 && !b.carryFlag && !b.ship) this.equip(b); } }
  equip(b) {
    const d = CLASSES[b.want];
    Object.assign(b, { def: d, cls: b.want, kind: b.want, hp: d.hp, max: d.hp, en: d.energy, maxEn: d.energy, r: d.r, mass: d.mass, speed: d.speed, kit: d.kit.slice(), wi: 0, ammo: d.kit.map(k => W[k].ammo), cd: 0, ship: false, noLine: false });
  }
  respawn(b) {
    const B = this.w.bases[b.team];
    this.equip(b);
    const p = this.w.free(B.spawns[(b.life + b.id) % B.spawns.length], 2);
    Object.assign(b, { p, pp: [...p], v: [0, 0, 0], q: qlook(B.f), alive: true, shield: T.spawnShieldS, burn: 0, slow: 0, line: null, hurtT: 9, lastBy: 0, carryFlag: false, in: idle() });
    b.pq = [...b.q]; b.life++;
    b.brain = { t: 0, cd: 1, seen: 0, strafe: [1, 0, 0], st: 0, state: 'move', home: [...p] };
    this.sim.ev('spawn', { id: b.id });
  }

  // ------------------------------------------------------------ vehicles
  board(b) {
    if (!b.alive || this.phase !== 'play') return false;
    if (b.ship) { this.unboard(b, true); return true; }
    const s = this.ships[b.team];
    if (!s.ready || b.carryFlag || dist(b.p, this.w.bases[b.team].pad) > T.boardM + 4) return false;
    s.ready = false; s.by = b.id;
    b.foot = b.hp / b.max; toShip(b); b.hp = GUNSHIP.hp;
    b.p = [...this.w.bases[b.team].pad]; b.pp = [...b.p]; b.life++;
    this.sim.ev('board', { id: b.id, team: b.team });
    return true;
  }
  unboard(b, alive) {
    if (!b.ship) return;
    const s = this.ships[b.team]; s.by = 0; s.ready = false; s.t = T.vehicleRespawnS;
    this.equip(b);
    if (alive) { b.hp = Math.max(1, b.max * (b.foot || 1)); b.p = this.w.free(add(b.p, [0, 5, 0]), 2); b.pp = [...b.p]; b.life++; this.sim.ev('board', { id: b.id, team: b.team, off: true }); }
  }

  // ------------------------------------------------------------ standards
  release(b) {
    for (const f of this.flags) if (f.by === b.id) {
      f.by = 0; f.state = 2; f.t = T.flagReturnS; f.p = this.w.free(b.p, 2); f.v = scale(b.v, 0.4); b.carryFlag = false;
      this.sim.ev('flag', { a: 'drop', team: f.team, id: b.id });
    }
  }
  home(f, by) {
    f.state = 0; f.by = 0; f.p = [...f.home]; f.v = [0, 0, 0];
    if (by) { by.score += 50; this.sim.ev('flag', { a: 'return', team: f.team, id: by.id }); }
    else this.sim.ev('flag', { a: 'return', team: f.team, id: 0 });
  }

  killed(sim, o, by, how, direct) {
    if (o.struct) {
      o.downT = o.struct === 'gen' ? T.genAutoS : T.turretRebuildS;
      if (by && by.team !== o.team) { by.score += o.struct === 'gen' ? 100 : 40; by.kills--; }
      sim.ev('down', { id: o.id, team: o.team, what: o.struct, by: by?.id || 0 });
      return;
    }
    const carrier = o.carryFlag;
    this.release(o); this.unboard(o, false);
    o.respawnT = T.respawnS;
    if (by && by !== o && by.team !== o.team && !by.struct) by.score += 25 + (direct ? 25 : 0) + (carrier ? 50 : 0);
  }

  step(sim, dt) {
    if (sim.mirror) return;
    if (this.phase === 'over') {
      this.clock -= dt;
      for (const b of this.players) if (!b.human) { halt(b); }
      if (this.clock <= 0) { this.serial++; this.arenaI = (this.arenaI + 1) % ARENAS.length; this.start(); sim.ev('next'); this.sim.ev('next', { arena: this.arenaI }); }
      return;
    }
    this.clock -= dt;
    for (const b of this.players) {
      if (b.remote) b.budget = Math.min(T.hitBurst, b.budget + T.hitBudget * dt);
      if (!b.alive) { if ((b.respawnT -= dt) <= 0 && !b.away) this.respawn(b); continue; }
      if (b.in.use) { b.in.use = false; if (!this.board(b) && b.local) sim.ev('refuse', { id: b.id, why: 'use' }); }
      const B = this.w.bases[b.team];
      if (this.powered(b.team) && !b.ship && dist(b.p, B.station) < T.stationM) {
        b.hp = Math.min(b.max, b.hp + T.stationHeal * dt); b.en = b.maxEn;
        b.kit.forEach((k, i) => { b.ammo[i] = W[k].ammo; });
        if (b.want !== b.cls && !b.carryFlag) this.equip(b);
      }
      if (!b.human) b.kit.forEach((k, i) => { if (b.ammo[i] < 3) b.ammo[i] = W[k].ammo || 999; });
    }
    // structures
    for (const s of this.structs) {
      if (s.struct === 'gen') {
        if (!s.alive) {
          let fix = dt * (T.genHp / T.genAutoS) * 0.5, fixer = null;
          for (const b of this.players) if (b.alive && b.team === s.team && dist(b.p, s.p) < 16) { fix += T.genRepairPerS * dt; fixer = b; }
          s.fix = (s.fix || 0) + fix;
          if (s.fix >= T.genHp) { s.fix = 0; s.alive = true; s.hp = s.max * 0.6; if (fixer) fixer.score += 60; sim.ev('up', { id: s.id, team: s.team }); }
        }
      } else {
        s.off = !this.powered(s.team);
        if (!s.alive && !s.off && (s.downT -= dt) <= 0) { s.alive = true; s.hp = s.max; }
      }
    }
    for (const s of this.ships) if (!s.ready && !s.by && (s.t -= dt) <= 0) s.ready = true;
    for (const o of this.orders) if (o && (o.t -= dt) <= 0) this.orders[o.team] = null;

    // standards
    for (const f of this.flags) {
      if (f.state === 1) {
        const c = sim.get(f.by);
        if (!c || !c.alive) { if (c) this.release(c); else this.home(f); continue; }
        f.p = [...c.p];
        const mine = this.flags[c.team];
        if (mine.state === 0 && dist(c.p, mine.home) < T.flagCapM) {
          this.score[c.team]++; c.caps++; c.score += 200; c.carryFlag = false;
          f.state = 0; f.by = 0; f.p = [...f.home];
          sim.ev('flag', { a: 'cap', team: c.team, id: c.id });
          if (this.score[c.team] >= this.limit) return this.end();
        }
        continue;
      }
      if (f.state === 2) {
        acc(f.p, f.v, dt); f.v = scale(f.v, Math.exp(-1.5 * dt)); this.w.collide(f.p, 1.5);
        if ((f.t -= dt) <= 0 || dist(f.p, this.w.center) > this.w.radius) { this.home(f); continue; }
      }
      for (const b of this.players) {
        if (!b.alive || b.ship || dist(b.p, f.p) > T.flagGrabM) continue;
        if (b.team === f.team) { if (f.state === 2) { this.home(f, b); break; } continue; }
        f.state = 1; f.by = b.id; b.carryFlag = true; b.score += 20; b.shield = 0;
        sim.ev('flag', { a: 'take', team: f.team, id: b.id });
        break;
      }
    }
    if (this.clock <= 0) this.end();
  }
  end() {
    this.phase = 'over'; this.clock = T.intermissionS;
    this.winner = this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1;
    for (const b of this.players) if (b.team === this.winner) b.score += 150;
    this.sim.shots = [];
    this.sim.ev('over', { winner: this.winner });
  }

  order(b, k) {
    const c = CALLS[k]; if (!c) return;
    if (k < 3) this.orders[b.team] = { team: b.team, c, by: b.id, t: 20 };
    this.sim.ev('call', { id: b.id, team: b.team, c });
  }

  /** A hit claimed by a remote player. */
  claim(b, id, dmg) {
    const o = this.sim.get(id);
    if (!o || !o.alive || this.phase !== 'play' || (!b.alive && this.sim.t - (b.deadT ?? -9) > 3)) return;
    if (o !== b && o.team === b.team) return;
    if (o !== b && dist(o.p, b.p) > 700) return;
    dmg = Math.min(dmg, b.budget); if (dmg <= 0) return;
    b.budget -= dmg; b.shield = 0;
    this.sim.damage(o, dmg, b, 'net');
  }

  // ------------------------------------------------------------ bots
  goal(b, br) {
    const mine = this.flags[b.team], theirs = this.flags[1 - b.team], B = this.w.bases[b.team], E = this.w.bases[1 - b.team];
    const ord = this.orders[b.team];
    if (b.carryFlag) return { at: mine.home, rush: true, fight: 0.3 };
    if (!b.ship && b.hp < b.max * 0.3 && this.powered(b.team) && dist(b.p, B.station) < 200) br.heal = true;
    if (br.heal) { if (b.hp > b.max * 0.9 || !this.powered(b.team)) br.heal = false; else return { at: B.station, rush: true, fight: 0.2 }; }
    let role = b.role;
    if (ord && b.ri % 2 === 0) {
      if (ord.c === 'attack') role = 'cap'; else if (ord.c === 'defend') role = 'def';
      else if (ord.c === 'help') { const L = this.sim.get(ord.by); if (L?.alive) return { at: madd(L.p, br.strafe, 12), rush: dist(L.p, b.p) > 60, fight: 1 }; }
    }
    if (mine.state === 2 && (role !== 'cap' || dist(b.p, mine.p) < 120)) return { at: mine.p, rush: true, fight: 0.4 };
    if (mine.state === 1 && (role === 'chase' || role === 'def' || (role === 'off' && theirs.state !== 1))) {
      const c = this.sim.get(mine.by); if (c) return { at: madd(c.p, c.v, 0.8), rush: true, fight: 1, prey: c.id, near: 25 };
    }
    const g = this.gen(b.team);
    if (!g.alive && (role === 'def' || (role === 'chase' && b.ri > 2))) return { at: madd(g.p, [0, 8, 0], 1), rush: true, fight: 0.6, near: 6 };
    if (b.ship) return { at: madd(E.stand, E.f, 70), rush: false, fight: 1, near: 30 };
    if (theirs.state === 1 && role !== 'def') { const c = this.sim.get(theirs.by); if (c) return { at: madd(c.p, br.strafe, 18), rush: true, fight: 1, near: 10 }; }
    if (role === 'def') { const i = (b.id + Math.floor(this.sim.t / 9)) % B.guard.length; return { at: B.guard[i], fight: 1, near: 8, hold: true }; }
    if (role === 'off') {
      if (this.ships[b.team].ready && dist(b.p, B.pad) < 120 && this.o.botShips !== false) return { at: B.pad, rush: false, fight: 0.3, board: true };
      const eg = this.gen(1 - b.team);
      if (eg.alive) return { at: madd(eg.p, norm(sub(b.p, eg.p)), 35), rush: dist(b.p, eg.p) > 100, fight: 1, prey: eg.id, near: 15, via: true };
      return { at: madd(E.stand, E.f, 40), fight: 1, near: 20 };
    }
    if (role === 'chase') return { at: mix3(B.stand, this.w.lanes[b.id % this.w.lanes.length], 0.8), fight: 1, near: 20 };
    return { at: theirs.p, rush: true, fight: 0.35, via: true };
  }

  bot(sim, b, dt, br) {
    if (this.phase !== 'play') { halt(b); return; }
    if ((br.gT = (br.gT || 0) - dt) <= 0 || !br.goal) { br.gT = 0.3; br.goal = this.goal(b, br); b.prey = br.goal.prey || 0; }
    const G = br.goal;
    const t = sense(sim, b, dt, G.fight < 0.5 ? 70 : 150);
    let at = G.at;
    if (G.via || (G.rush && dist(b.p, at) > 200)) {
      br.lane ??= (b.id + b.life) % this.w.lanes.length;
      const lane = this.w.lanes[br.lane];
      if (!br.passed && dist(b.p, at) > 180) { if (dist(b.p, lane) < 40) br.passed = true; else at = lane; }
      else if (dist(b.p, at) < 150) br.passed = false;
    }
    const l = dist(b.p, at);
    if (G.board && l < T.boardM) { this.board(b); br.gT = 0; return; }
    const engaging = t && br.los && G.fight >= 0.6;
    // movement
    if (engaging && l < (G.near || 10) + 60) {
      const to = norm(sub(t.p, b.p)), d = dist(b.p, t.p);
      const tang = norm(madd(br.strafe, to, -dot(br.strafe, to)));
      steer(b, madd(scale(tang, 0.9), to, clamp((d - 45) / 25, -1, 1)));
      if (b.hurtT < 0.2 && sim.r() < 0.05) b.in.dash = true;
    } else if (l > (G.near || 0.5)) {
      const d = route(sim, b, at);
      steer(b, d, G.near ? 1 : clamp(l / 10, 0.5, 1));
      if (G.rush && l > 50 && (b.jetting ? b.en > 5 : b.en > b.maxEn * 0.5)) b.in.jet = true;
      if (G.rush && !b.in.jet && len(b.v) > b.speed * 1.3 && l > 60) b.in.drift = true;
      if (G.rush && l > 100 && b.en > 60 && sim.r() < 0.01) b.in.dash = true;
    } else steer(b, br.strafe, 0.3);
    // stuck check
    if ((br.sT = (br.sT ?? 3) - dt) <= 0) {
      if (br.sP && dist(br.sP, b.p) < 4 && l > 30 && !engaging) { br.lane = sim.r.int(0, this.w.lanes.length - 1); b.in.dash = true; acc(b.v, sim.r.dir(), 20); }
      br.sP = [...b.p]; br.sT = 3;
    }
    // aim and fire
    if (t && br.los) {
      const d = dist(b.p, t.p);
      if ((br.wT = (br.wT || 0) - dt) <= 0) {
        br.wT = 2 + sim.r() * 2;
        const close = this.w.sd(t.p) < 8 || t.struct;
        let wi = b.ship ? (d < 40 ? 0 : 1) : close || d < 30 ? 0 : d > 90 && b.kit[2] === 'footbow' ? 2 : sim.r() < 0.6 ? 1 : 2;
        if (W[b.kit[wi]].splash && d < 12) wi = 1;
        if (wi !== b.wi) b.in.swap = wi;
      }
      const w = W[b.kit[b.wi]];
      const c = face(sim, b, sim.lead(b.p, b.v, t, w.speed), dt, 4);
      if (c > 0.93 && br.seen > this.skill.react && d < w.speed * w.life) {
        if (w.auto) { br.burstT = (br.burstT ?? 1) - dt; if (br.burstT < -0.8) br.burstT = 0.8 + sim.r(); if (br.burstT < 0) return; }
        fireAt(sim, b, t, this.skill.err * (w.splash ? 0.8 : 1));
      }
    } else if (l > 3) face(sim, b, madd(b.p, len(b.v) > 5 ? norm(b.v) : norm(sub(at, b.p)), 50), dt, 3);
  }
}

export function toShip(b) {
  Object.assign(b, { def: GUNSHIP, kind: 'gunship', max: GUNSHIP.hp, en: GUNSHIP.energy, maxEn: GUNSHIP.energy, r: GUNSHIP.r, mass: GUNSHIP.mass, speed: GUNSHIP.speed, kit: GUNSHIP.kit.slice(), wi: 0, ammo: [999, 999], cd: 0, ship: true, noLine: true, line: null });
}

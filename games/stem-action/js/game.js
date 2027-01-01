// One local player's game: movement, targeting, rounds, hazards, pickups and
// the drone. Talks to the shared world through a host (local or networked).
import { T, F } from './tuning.js';
import * as W from './world.js';
import { ARENAS, collide, padAt, trace, pathDist } from './arena.js';
import { WORLDS, STAGES, SHELL, FOES } from './content.js';
import { Drone } from './drone.js';
import { judge, bestMove, rng } from './math.js';

const { OP, ST, PH } = W;

export class LocalHost {
  constructor(opts) { this.w = W.createWorld(opts); this.me = 1; this.local = true; W.addPlayer(this.w, 1); this.seen = this.w.evn; if (opts.squad) W.syncAlly(this.w, true); }
  get now() { return this.w.t; }
  send(c) { return W.command(this.w, this.me, c); }
  pose(p) { const q = this.w.players.get(this.me); if (q) { q.x = p.x; q.z = p.z; q.face = p.face; q.hp = p.hp; } }
  down() { W.setDown(this.w, this.me, true); }
  step(dt) { W.stepWorld(this.w, dt); }
  drain() { const out = this.w.events.filter(e => e.n > this.seen); this.seen = this.w.evn; return out; }
}

export const UPGRADES = [
  { id: 'zap', name: 'Overclocked zapper', text: 'Zapper fires 30% faster.', apply: m => { m.zapRate *= 1.3; } },
  { id: 'dash', name: 'Ion thrusters', text: 'Dash recharges 35% faster.', apply: m => { m.dashCd *= 0.65; } },
  { id: 'cell', name: 'Bigger battery', text: 'Bit regains energy 40% faster.', apply: m => { m.droneRegen *= 1.4; } },
  { id: 'coil', name: 'Superconductor', text: 'Science recharges 30% faster.', apply: m => { m.surgeCd *= 0.7; } },
  { id: 'lens', name: 'Focus lens', text: 'Zapper reaches 30% further and hits harder.', apply: m => { m.zapRange *= 1.3; m.zapDmg *= 1.25; } },
  { id: 'plating', name: 'Ceramic plating', text: 'Take 20% less damage.', apply: m => { m.armor *= 0.8; } },
  { id: 'static', name: 'Static wake', text: 'Dashing through pests zaps them.', apply: m => { m.dashZap += 25; } },
  { id: 'mend', name: 'Kinetic mending', text: 'Each solved core repairs 8 health.', apply: m => { m.solveHeal += 8; } },
  { id: 'amp', name: 'Amplified lasers', text: 'Bit deals 40% more damage.', apply: m => { m.droneDmg *= 1.4; } },
];
const baseMods = () => ({ zapRate: 1, dashCd: 1, droneRegen: 1, surgeCd: 1, zapRange: 1, zapDmg: 1, armor: 1, dashZap: 0, solveHeal: 0, droneDmg: 1 });

export class Game {
  constructor(host, opts = {}) {
    this.host = host; this.opts = { assist: 1, autoZap: true, god: false, ...opts };
    this.R = rng(opts.seed || 7);
    this.p = { x: 0, z: 6, vx: 0, vz: 0, kx: 0, kz: 0, face: -Math.PI / 2, aim: -Math.PI / 2, hp: T.maxHp, shield: 0, down: false,
      dashT: 0, dashCd: 0, dashX: 0, dashZ: 0, iframes: 0, sinceHurt: 9, sinceDash: 9, moving: 0 };
    this.cd = { round: 0, miss: 0, surge: 0, zap: 0 };
    this.buf = { dash: 0, fire: -1, fireT: 0, surge: 0, surgeT: 0 };
    this.input = { mx: 0, mz: 0, aim: null, fire: false };
    this.lock = 0; this.manualLock = false; this.bolts = []; this.pickups = []; this.fx = [];
    this.hitShots = new Set(); this.hitZones = new Set(); this.dodged = new Set();
    this.mods = baseMods(); this.perks = []; this.offer = null;
    this.stats = {}; this.time = 0; this.lastHurt = ''; this.mode = 1; this.beam = null; this.beamT = 0;
    this.drone = new Drone(this); this.stageSeen = -1; this.over = false; this.hackT = 0; this.inFlight = new Map();
    this.fails = 0;
    if (opts.code) this.drone.load(opts.code);
    this.syncStage();
  }
  get w() { return this.host.w; }
  get me() { return this.w.players.get(this.host.me); }
  get def() { return STAGES[this.w.stage]; }
  get world() { return WORLDS[this.def.world]; }
  get arena() { return ARENAS[this.world.id]; }
  fighting() { return this.w.phase === PH.FIGHT; }
  emitFx(e) { this.fx.push(e); if (this.fx.length > 300) this.fx.splice(0, 100); }
  stat(k, n = 1, max = false) { this.stats[k] = max ? Math.max(this.stats[k] || 0, n) : (this.stats[k] || 0) + n; }

  syncStage() {
    if (this.stageSeen === this.w.stage && this.stageLoop === this.w.loop) return;
    this.stageSeen = this.w.stage; this.stageLoop = this.w.loop;
    const me = this.me, p = this.p;
    Object.assign(p, { x: me ? me.x : 0, z: 6, vx: 0, vz: 0, kx: 0, kz: 0, hp: T.maxHp, shield: 0, down: false, iframes: 1, dashT: 0 });
    if (!this.host.local && me) { p.x = ((this.host.me % 4) - 1.5) * 2.5; }
    collide(this.arena, p, T.playerRadius);
    this.drone.place(p.x - 1.3, p.z - 0.8); this.drone.restart(1); this.drone.energy = T.droneEnergyMax;
    this.bolts = []; this.pickups = []; this.lock = 0; this.hitShots.clear(); this.hitZones.clear(); this.inFlight.clear();
    this.mode = 1; this.clearBuffer();
  }
  clearBuffer() { this.buf.dash = 0; this.buf.fire = -1; this.buf.fireT = 0; this.buf.surgeT = 0; this.buf.surge = 0; }

  // ------------------------------------------------------------ queries
  targets() { return this.w.foes.filter(f => !f.core && f.st !== ST.SPAWN); }
  cores() { return this.w.foes.filter(f => f.core && f.st !== ST.SPAWN); }
  hackables() {
    if (!this.fighting()) return [];
    const out = this.w.relays.filter(r => !r.done).map(r => ({ id: r.id, kind: 0, x: r.x, z: r.z }));
    for (const f of this.w.foes) if (f.shell === SHELL.firewall && f.st !== ST.SPAWN) out.push({ id: f.id, kind: 1, x: f.x, z: f.z });
    return out;
  }
  get target() { return this.lock ? this.w.foes.find(f => f.id === this.lock) || null : null; }

  // ------------------------------------------------------------ intents
  pressDash() { this.buf.dash = F.buffering ? T.dashBufferSec : 1e-3; }
  pressFire(i) { this.buf.fire = i; this.buf.fireT = F.buffering ? T.roundBufferSec : 1e-3; }
  pressSurge(mode) { this.buf.surge = mode || this.mode; this.buf.surgeT = F.buffering ? T.surgeBufferSec : 1e-3; }
  cycleTarget(dir = 1) {
    const list = this.cores().sort((a, b) => a.x - b.x);
    if (!list.length) return this.refuse('target');
    const i = list.findIndex(f => f.id === this.lock);
    this.setLock(list[(i + dir + list.length) % list.length].id, true);
  }
  setLock(id, manual) { if (id !== this.lock) { this.lock = id; this.emitFx({ type: 'lock', id }); } this.manualLock = !!manual; }
  refuse(what) { this.emitFx({ type: 'refuse', what }); }

  // ------------------------------------------------------------ frame
  update(dt) {
    this.time += dt;
    this.syncStage();
    this.stepPlayer(dt);
    this.host.pose(this.p);
    this.host.step(dt);
    this.syncStage();
    for (const e of this.host.drain()) this.onEvent(e);
    if (this.over) return;
    this.stepLock();
    this.stepActions(dt);
    this.stepBolts(dt);
    this.stepHazards(dt);
    this.drone.update(dt);
    this.stepPickups(dt);
    this.stepManualHack(dt);
  }

  surface() {
    if (this.world.sci !== 'thermal' && this.world.sci !== 'circuit') return '';
    const i = padAt(this.arena, this.p.x, this.p.z);
    return i < 0 ? '' : this.arena.pads[i].mat;
  }

  stepPlayer(dt) {
    const p = this.p, inp = this.input;
    p.iframes -= dt; p.sinceHurt += dt; p.sinceDash += dt; p.dashCd -= dt;
    if (p.down || this.over) { p.vx = p.vz = 0; return; }
    let mx = inp.mx, mz = inp.mz; const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    const surf = this.surface(); this.surf = surf;

    if (this.buf.dash > 0) {
      if (p.dashCd <= 0 && p.dashT <= 0) {
        this.buf.dash = 0;
        const l = Math.hypot(mx, mz);
        p.dashX = l > 0.1 ? mx / l : Math.cos(p.face); p.dashZ = l > 0.1 ? mz / l : Math.sin(p.face);
        p.dashT = T.dashSec; p.dashCd = T.dashCooldownSec * this.mods.dashCd; p.sinceDash = 0; p.dashHits = new Set();
        this.stat('dashes'); this.emitFx({ type: 'dash', x: p.x, z: p.z, dx: p.dashX, dz: p.dashZ });
      } else if ((this.buf.dash -= dt) <= 0 && p.dashCd > 0.15) this.refuse('dash');
    }
    if (p.dashT > 0) {
      p.dashT -= dt;
      p.vx = p.dashX * T.dashSpeed; p.vz = p.dashZ * T.dashSpeed;
      if (this.mods.dashZap) for (const f of this.targets()) if (!p.dashHits.has(f.id) && Math.hypot(f.x - p.x, f.z - p.z) < f.r + 1.2) { p.dashHits.add(f.id); this.host.send([OP.HIT, f.id, this.mods.dashZap]); }
      if (p.dashT <= 0) { p.vx *= T.dashExitKeep; p.vz *= T.dashExitKeep; }
    } else {
      const top = T.moveSpeed * (surf === 'water' ? T.waterSpeedMul : 1);
      const tx = mx * top, tz = mz * top, sp = Math.hypot(p.vx, p.vz);
      const ice = surf === 'ice';
      let rate;
      if (ml < 0.05) rate = T.moveSpeed / T.brakeSec * (ice ? T.iceBrakeMul * 0.5 : 1);
      else {
        rate = T.moveSpeed / T.accelSec * (ice ? T.iceAccelMul * 0.6 : 1);
        if (!ice && p.vx * tx + p.vz * tz < 0) rate *= T.turnBoost;
      }
      if (sp > top * 1.15 && !ice) rate = (T.dashSpeed * T.dashExitKeep) / T.carryDecaySec * (ml < 0.05 ? 2 : 1);
      const dx = tx - p.vx, dz = tz - p.vz, d = Math.hypot(dx, dz), s = rate * dt;
      if (d <= s) { p.vx = tx; p.vz = tz; } else { p.vx += (dx / d) * s; p.vz += (dz / d) * s; }
    }
    p.x += (p.vx + p.kx) * dt; p.z += (p.vz + p.kz) * dt;
    const k = Math.exp(-10 * dt); p.kx *= k; p.kz *= k;
    // couplers snap in when dashed into (or nudged while walking into them)
    this.arena.gaps.forEach((g, i) => {
      if (this.w.closed & (1 << i)) return;
      if (Math.hypot(g.x - p.x, g.z - p.z) < 1.5 && (p.dashT > 0 || p.sinceDash < 0.3)) this.pushGap(i);
    });
    for (const f of this.w.foes) {
      if (f.st === ST.SPAWN || !f.core || p.dashT > 0) continue;
      const dx = p.x - f.x, dz = p.z - f.z, m = f.r + T.playerRadius * 0.8, d = Math.hypot(dx, dz);
      if (d < m && d > 1e-3 && !f.harm) { p.x = f.x + (dx / d) * m; p.z = f.z + (dz / d) * m; }
    }
    collide(this.arena, p, T.playerRadius);
    const sp = Math.hypot(p.vx, p.vz); p.moving = sp / T.moveSpeed;
    if (sp > 1) p.face = W.turnTo(p.face, Math.atan2(p.vz, p.vx), 16 * dt);
    // slow repair out of combat
    if (p.sinceHurt > T.regenDelaySec && p.hp < T.maxHp) p.hp = Math.min(T.maxHp, p.hp + T.regenPerSec * (this.fighting() ? 1 : 4) * dt);
  }
  pushGap(i) {
    if (this.gapSent === i && this.time - this.gapAt < 0.5) return;
    this.gapSent = i; this.gapAt = this.time;
    this.host.pose(this.p); this.host.send([OP.PUSH, i]);
  }

  stepLock() {
    const cores = this.cores(), p = this.p;
    if (!cores.length) { this.lock = 0; this.manualLock = false; return; }
    const cur = this.target;
    const score = f => Math.hypot(f.x - p.x, f.z - p.z) + (W.isOpen(f) ? 0 : f.shell ? 7 : 12);
    if (cur && this.manualLock) return;
    let best = null, bs = Infinity;
    for (const f of cores) { const s = score(f); if (s < bs) { bs = s; best = f; } }
    if (!cur || cur.st === ST.SPAWN) { this.manualLock = false; this.setLock(best.id); return; }
    if (best !== cur && score(cur) - bs > T.lockStickM && !this.inFlight.size) this.setLock(best.id);
  }

  get coolMul() { return this.w.eureka > 0 ? T.eurekaCooldownMul : 1; }

  stepActions(dt) {
    const p = this.p, cd = this.cd, b = this.buf;
    for (const k in cd) cd[k] = Math.max(0, cd[k] - dt);
    if (p.down) { this.clearBuffer(); return; }

    // zapper
    let zt = null, zd = T.zapRange * this.mods.zapRange;
    if (this.opts.autoZap || this.input.fire) {
      for (const f of this.targets()) {
        let d = Math.hypot(f.x - p.x, f.z - p.z);
        if (d > T.zapRange * this.mods.zapRange) continue;
        if (this.input.aim) d += Math.hypot(f.x - this.input.aim[0], f.z - this.input.aim[1]) * 0.5 - 6;
        if (d < zd) { zd = d; zt = f; }
      }
    }
    this.zapTarget = zt;
    if (zt && cd.zap <= 0) {
      cd.zap = T.zapEverySec / this.mods.zapRate * this.coolMul;
      this.bolts.push({ k: 'zap', x: p.x, z: p.z, id: zt.id, tx: zt.x, tz: zt.z, sp: T.zapSpeed, dmg: T.zapDamage * this.mods.zapDmg });
      this.emitFx({ type: 'zap', x: p.x, z: p.z }); this.stat('zaps');
    }
    const tgt = this.target;
    const look = this.input.aim ? Math.atan2(this.input.aim[1] - p.z, this.input.aim[0] - p.x) : zt ? Math.atan2(zt.z - p.z, zt.x - p.x) : tgt ? Math.atan2(tgt.z - p.z, tgt.x - p.x) : p.face;
    p.aim = W.turnTo(p.aim, look, 20 * dt);

    // number rounds
    if (b.fire >= 0) {
      if (!tgt) { b.fire = -1; this.refuse('round'); }
      else if (cd.round <= 0 && cd.miss <= 0 && !this.inFlight.has(tgt.id)) { this.fireRound(tgt, b.fire); b.fire = -1; }
      else if ((b.fireT -= dt) <= 0) { b.fire = -1; if (cd.miss > 0) this.refuse('round'); }
    }
    // science
    if (this.world.sci === 'light' && (this.beamT -= dt) <= 0) { this.beamT = 0.08; this.beam = this.aimBeam(); }
    if (b.surgeT > 0) {
      if (cd.surge <= 0) { this.doSurge(b.surge); b.surgeT = 0; }
      else if ((b.surgeT -= dt) <= 0) this.refuse('surge');
    }
  }

  fireRound(f, i) {
    const c = f.core; if (i >= c.o.length) return;
    const r = c.o[i];
    this.cd.round = T.roundCooldownSec * this.coolMul;
    this.stat('rounds');
    const open = W.isOpen(f);
    if (open && judge(c, r).out === 'miss') this.cd.miss = T.missLockSec * (this.opts.assist < 1 ? 0.6 : 1);
    if (open && judge(c, r).out === 'bust') this.cd.miss = T.missLockSec * 0.7;
    this.inFlight.set(f.id, this.time);
    this.bolts.push({ k: 'round', x: this.p.x, z: this.p.z, id: f.id, tx: f.x, tz: f.z, sp: T.roundSpeed, i, v: c.v, r });
    this.p.kx -= Math.cos(this.p.aim) * 1.5; this.p.kz -= Math.sin(this.p.aim) * 1.5;
    this.emitFx({ type: 'round', i, x: this.p.x, z: this.p.z, id: f.id });
  }

  // Choose the beam direction: follow the aim, snapping to a path that lands.
  aimBeam() {
    const p = this.p, a = this.arena, tgt = this.target;
    const want = this.cores().filter(f => f.shell === SHELL.gloom);
    const base = this.input.aim ? Math.atan2(this.input.aim[1] - p.z, this.input.aim[0] - p.x) : tgt ? Math.atan2(tgt.z - p.z, tgt.x - p.x) : p.face;
    const hits = (pts, f) => pathDist(pts, f.x, f.z, f.type === 'vault' ? 1 : 0) < T.beamWidth + f.r * 0.7;
    let goal = tgt && tgt.shell === SHELL.gloom ? tgt : null;
    if (!goal && !this.input.aim) goal = want.sort((m, n) => Math.hypot(m.x - p.x, m.z - p.z) - Math.hypot(n.x - p.x, n.z - p.z))[0] || null;
    const direct = trace(a, p.x, p.z, base);
    if (this.opts.beamAssist === false) return { ang: base, pts: direct, hit: want.some(f => hits(direct, f)) };
    const list = goal ? [goal] : this.input.aim ? want : [];
    for (const f of list) if (hits(direct, f)) return { ang: base, pts: direct, hit: true, id: f.id };
    // Search outward from the current aim.
    // Vaults only take bank shots, so they get the full circle everywhere.
    const span = !this.input.aim || goal?.type === 'vault' ? 180 : T.beamSnapDeg * 2;
    if (list.length) {
      let found = null;
      for (let dgr = 2; dgr <= span && !found; dgr += 2) for (const s of [1, -1]) {
        const ang = base + (s * dgr * Math.PI) / 180, pts = trace(a, p.x, p.z, ang);
        const f = list.find(f => hits(pts, f));
        if (f) { found = { ang, pts, hit: true, id: f.id }; break; }
      }
      if (found) {
        // centre the beam within the window that works
        const f = list.find(f => f.id === found.id); let lo = found.ang, hi = found.ang; const st = Math.PI / 180;
        for (let i = 0; i < 20 && hits(trace(a, p.x, p.z, lo - st), f); i++) lo -= st;
        for (let i = 0; i < 20 && hits(trace(a, p.x, p.z, hi + st), f); i++) hi += st;
        const mid = (lo + hi) / 2, pts = trace(a, p.x, p.z, mid);
        return hits(pts, f) ? { ang: mid, pts, hit: true, id: f.id } : found;
      }
    }
    if (!this.input.aim) { const f = this.drone.nearest(p.x, p.z, 20); if (f) { const ang = Math.atan2(f.z - p.z, f.x - p.x); return { ang, pts: trace(a, p.x, p.z, ang), hit: false }; } }
    return { ang: base, pts: direct, hit: false };
  }

  doSurge(mode) {
    const p = this.p;
    if (!this.world.modes.some(m => m.id === mode)) mode = 1;
    this.mode = mode;
    this.cd.surge = T.surgeCooldownSec * this.mods.surgeCd * this.coolMul; this.surgeMax = this.cd.surge;
    let ang = p.aim;
    if (this.world.sci === 'light') { this.beam = this.aimBeam(); ang = this.beam.ang; }
    this.stat('surges');
    this.emitFx({ type: 'cast', mode, x: p.x, z: p.z, sci: this.world.sci });
    this.host.pose(p);
    this.host.send([OP.SURGE, mode, p.x, p.z, ang]);
  }

  stepBolts(dt) {
    for (const [id, t] of this.inFlight) if (this.time - t > 1.2) this.inFlight.delete(id);
    if (!this.bolts.length) return;
    this.bolts = this.bolts.filter(b => {
      const f = this.w.foes.find(o => o.id === b.id);
      if (f) { b.tx = f.x; b.tz = f.z; }
      const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz), s = b.sp * dt;
      b.ang = Math.atan2(dz, dx);
      if (d > s + (f ? f.r * 0.6 : 0.1)) { b.x += (dx / d) * s; b.z += (dz / d) * s; return true; }
      if (b.k === 'zap') { if (f) { this.host.send([OP.ZAP, f.id, Math.round(b.dmg)]); this.emitFx({ type: 'hit', id: f.id, x: b.tx, z: b.tz, ang: b.ang }); } }
      else {
        if (f && f.core) {
          const ok = this.host.send([OP.FIRE, f.id, b.i, b.v]);
          if (this.host.local || ok === false) this.inFlight.delete(b.id);
        } else this.inFlight.delete(b.id);
      }
      return false;
    });
  }

  // ------------------------------------------------------------ drone effects
  droneHit(f, dmg) { this.host.send([OP.HIT, f.id, Math.min(60, Math.round(dmg * this.mods.droneDmg))]); }
  droneLaser(x, z, ang) {
    const pts = trace(this.arena, x, z, ang, T.droneLaserLen, this.world.sci === 'light' ? 1 : 0);
    const ids = [];
    for (const f of this.targets()) if (pathDist(pts, f.x, f.z) < f.r + 1.0) { ids.push(f.id); this.droneHit(f, T.droneLaserDamage); }
    this.emitFx({ type: 'dlaser', pts, n: ids.length });
    return ids;
  }
  droneNova(x, z) {
    const ids = [];
    for (const f of this.targets()) if (Math.hypot(f.x - x, f.z - z) < T.droneNovaRadius + f.r) { ids.push(f.id); this.droneHit(f, T.droneNovaDamage); }
    this.emitFx({ type: 'dnova', x, z, n: ids.length });
    return ids;
  }
  shieldReady() { return this.time >= (this.shieldAt || 0); }
  addShield(n) { this.p.shield = Math.max(this.p.shield, n); this.shieldAt = this.time + T.droneShieldCdSec; this.emitFx({ type: 'shield' }); this.stat('shields'); }
  hack(h, amt, byDrone) { this.host.send([OP.HACK, h.id, amt, h.kind]); if (byDrone) { this.stat('hacks'); this.emitFx({ type: 'dhack', x: h.x, z: h.z }); } }
  stepManualHack(dt) {
    this.manual = null;
    if (this.p.down) return;
    for (const h of this.hackables()) {
      const reach = h.kind ? 3.2 : T.manualHackRadius;
      if (Math.hypot(h.x - this.p.x, h.z - this.p.z) < reach) {
        this.manual = h; this.hackT += dt * T.manualHackPerSec;
        if (this.hackT >= 5) { this.hack(h, 5, false); this.hackT -= 5; }
        return;
      }
    }
  }

  // ------------------------------------------------------------ hazards
  stepHazards(dt) {
    const p = this.p, w = this.w, now = this.host.now;
    if (p.down || !this.fighting()) return;
    const r = T.hurtRadius;
    for (const s of w.shots) {
      if (this.hitShots.has(s.id)) continue;
      const [x, z] = W.shotPos(s, now), d = Math.hypot(x - p.x, z - p.z);
      if (d < r + 0.3) { this.hitShots.add(s.id); this.hurt(s.dmg, 'Hit by a plasma bolt', x - s.vx * 0.1, z - s.vz * 0.1); }
      else if (d < 1.5 && p.sinceDash < 0.4) this.dodge(s.id);
    }
    for (const z of w.zones) {
      if (!z.dmg || this.hitZones.has(z.id) || now < z.at) continue;
      this.hitZones.add(z.id);
      if (now - z.at > 0.4) continue;
      if (W.inZone(z, p.x, p.z, r * 0.5)) this.hurt(z.dmg, z.lob ? 'Caught in a mortar blast' : z.kind === W.ZK.LINE ? 'Swept by a beam' : 'Caught in a ground slam', z.x, z.z);
      else if (p.sinceDash < 0.6 && W.inZone(z, p.x, p.z, 3)) this.dodge(z.id);
    }
    for (const f of w.foes) {
      if (!f.harm) continue;
      const d = Math.hypot(f.x - p.x, f.z - p.z), key = f.id * 100000 + (Math.floor(now / 1.5) % 100000); // one hit per charge
      if (d < f.r + r) { if (!this.hitShots.has(-key)) { this.hitShots.add(-key); this.hurt(f.dmgNow || FOES[f.type].dmg, f.type === 'mite' ? 'Nibbled by a mite' : `Rammed by ${f.type === 'boss' ? 'the boss' : f.type === 'brute' ? 'an Enforcer' : 'a charger'}`, f.x, f.z); } }
      else if (d < f.r + 1.6 && p.sinceDash < 0.4) this.dodge(-key);
    }
    if (this.hitShots.size > 400) this.hitShots.clear();
    if (this.hitZones.size > 400) this.hitZones.clear();
  }
  dodge(id) {
    if (!F.perfectDodge || this.dodged.has(id) || this.time - (this.lastDodge || -9) < 1) return;
    this.dodged.add(id); if (this.dodged.size > 100) this.dodged.clear();
    if (this.p.sinceDash > T.perfectDodgeSec + 0.25) return;
    this.lastDodge = this.time; this.stat('dodges');
    this.p.dashCd = Math.min(this.p.dashCd, 0.1); this.cd.surge *= 0.5;
    this.drone.energy = Math.min(T.droneEnergyMax, this.drone.energy + 15);
    this.emitFx({ type: 'dodge', x: this.p.x, z: this.p.z });
  }
  hurt(dmg, why, sx, sz) {
    const p = this.p;
    if (p.down || this.over) return false;
    if (p.dashT > 0 || p.sinceDash < T.dashSec + T.dashGraceSec) { this.dodge('g' + Math.floor(this.time * 2)); return false; }
    if (p.iframes > 0 || this.opts.god) return false;
    dmg = Math.round(dmg * this.mods.armor * this.opts.assist);
    if (p.shield > 0) {
      const a = Math.min(p.shield, dmg); p.shield -= a; dmg -= a; this.stat('blocked', a);
      this.emitFx({ type: 'absorb', x: p.x, z: p.z });
      if (dmg <= 0) { p.iframes = 0.4; return false; }
    }
    // one hit never takes a healthy rover all the way down
    if (F.lastStand && p.hp > T.lastStandHp && dmg >= p.hp) dmg = p.hp - 1;
    p.hp = Math.max(0, p.hp - dmg); p.iframes = T.mercySec; p.sinceHurt = 0; this.lastHurt = why;
    const dx = p.x - sx, dz = p.z - sz, d = Math.hypot(dx, dz) || 1; p.kx = (dx / d) * 9; p.kz = (dz / d) * 9;
    this.stat('hurt', dmg); this.stat('hitsTaken');
    this.emitFx({ type: 'hurt', dmg, why, x: p.x, z: p.z });
    if (p.hp <= 0) {
      p.down = true; p.shield = 0; this.clearBuffer(); this.drone.restart();
      this.emitFx({ type: 'ko', why, x: p.x, z: p.z });
      this.host.pose(p); this.host.down();
    }
    return true;
  }
  heal(n) { this.p.hp = Math.min(T.maxHp, this.p.hp + n); }

  // ------------------------------------------------------------ pickups
  drop(x, z, kind) { if (this.pickups.length < 40) this.pickups.push({ x, z, kind, t: 0, vx: (this.R() - 0.5) * 8, vz: (this.R() - 0.5) * 8 }); }
  stepPickups(dt) {
    const p = this.p;
    this.pickups = this.pickups.filter(k => {
      k.t += dt;
      const dx = p.x - k.x, dz = p.z - k.z, d = Math.hypot(dx, dz) || 0.01;
      const pull = (k.kind === 'heal' ? p.hp < T.maxHp : true) && !p.down && k.t > 0.35 && (d < T.magnetRadius || k.fly || !this.fighting());
      if (pull) { k.fly = true; const s = Math.min(d, (14 + k.t * 10) * dt + 0.05); k.x += (dx / d) * s; k.z += (dz / d) * s; }
      else { const q = Math.exp(-6 * dt); k.x += k.vx * dt; k.z += k.vz * dt; k.vx *= q; k.vz *= q; }
      if (d < T.pickupRadius * 0.7 && k.fly) {
        if (k.kind === 'heal') this.heal(T.healDrop); else this.drone.energy = Math.min(T.droneEnergyMax, this.drone.energy + 8);
        this.stat('pickups'); this.emitFx({ type: 'pickup', kind: k.kind });
        return false;
      }
      return k.t < T.pickupLifeSec || k.fly;
    });
  }

  // ------------------------------------------------------------ world events
  onEvent(e) {
    const mine = e.by === this.host.me, p = this.p;
    switch (e.type) {
      case 'kill':
        if (e.src !== 'solve' && e.src !== 'boss') {
          this.kills = (this.kills || 0) + 1;
          // drops come more often when hurt
          const need = p.hp < 50 ? 5 : 11;
          this.sinceHeal = (this.sinceHeal || 0) + 1;
          if (this.sinceHeal >= need && p.hp < T.maxHp) { this.sinceHeal = 0; this.drop(e.x, e.z, 'heal'); }
          else if (this.kills % 3 === 0) this.drop(e.x, e.z, 'cell');
        }
        this.inFlight.delete(e.id);
        break;
      case 'solve':
        if (mine) { this.fails = 0; this.stat('solves'); if (e.perfect) this.stat('perfects'); if (this.mods.solveHeal) this.heal(this.mods.solveHeal); this.drone.energy = Math.min(T.droneEnergyMax, this.drone.energy + 10); }
        if (mine) this.inFlight.delete(e.id);
        if (this.manualLock && e.id === this.lock) this.manualLock = false;
        break;
      case 'step': case 'miss': case 'bust': case 'blocked':
        if (mine) { this.inFlight.delete(e.id); if (e.type === 'step') this.stat('steps'); if (e.type === 'miss' || e.type === 'bust') { this.fails++; this.stat('misses'); this.lastMiss = e; } }
        break;
      case 'strip': if (mine) this.stat('strips'); break;
      case 'relay': if (mine) this.stat('relays'); break;
      case 'revive':
        if (e.id === this.host.me && p.down) { p.down = false; p.hp = e.by ? 70 : 50; p.iframes = T.respawnShieldSec; this.drone.restart(0.5); }
        break;
      case 'clear':
        this.heal(15);
        if (!this.opts.noPerks) this.makeOffer();
        break;
      case 'done': this.offer = null; if (!this.w.squad || this.opts.stopOnDone) this.over = 'done'; break;
      case 'fail': this.over = 'fail'; break;
    }
    this.emitFx(e);
  }
  makeOffer() {
    const pool = UPGRADES.filter(u => !this.perks.includes(u.id));
    if (pool.length < 3 || this.perks.length >= 6) return;
    this.offer = this.R.shuffle(pool).slice(0, 3);
  }
  choose(i) {
    const u = this.offer?.[i]; if (!u) return false;
    u.apply(this.mods); this.perks.push(u.id); this.offer = null;
    this.emitFx({ type: 'perk', id: u.id });
    return true;
  }
  hint() { const f = this.target; return f && W.isOpen(f) ? f.core.o.indexOf(bestMove(f.core)) : -1; }
}

// Which science mode opens this shell? 0 = none.
export function counter(shell) {
  switch (shell) {
    case SHELL.N: return 2; case SHELL.S: return 1; case SHELL.iron: return 1;
    case SHELL.volt: return 1; case SHELL.ice: return 1; case SHELL.water: return 2; case SHELL.gloom: return 1;
  }
  return 0;
}

// Has the stage's coding challenge been met?
export function goalMet(test, stats, info) {
  const used = (stats.runs || 0) > 0;
  switch (test) {
    case 'loop': return used && info.loops > 0;
    case 'if': return used && info.ifs > 0;
    case 'var': return used && info.vars > 0;
    case 'while': return used && info.whiles > 0;
    case 'def': return used && info.defs > 0;
    case 'multi3': return (stats.runHits || 0) >= 3;
    case 'multi4': return (stats.runHits || 0) >= 4;
    case 'laser6': return (stats.laser || 0) >= 6;
    case 'laser10': return (stats.laser || 0) >= 10;
    case 'hack': return (stats.hacks || 0) > 0;
    case 'shield': return (stats.shields || 0) > 0;
  }
  return false;
}

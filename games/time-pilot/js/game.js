// One run from the local pilot's seat: flight, cannon, collisions, lives.
// `world` is either a local World or a Mirror of the hub's squadron world.
import { T, F, clamp, wrapAngle, ease } from './tuning.js';
import { World, hullDist, BOSS_ID } from './world.js';
import { SHOTS, KIND, eraOf, specOf } from './eras.js';

export const noInput = () => ({ aim: null, turn: 0, fire: false, firePressed: false, roll: false, assist: false });

export class Game {
  constructor({ seed = Date.now() & 0xffffff, stage = 0, quota = 0, shield = false, god = false, lives = T.startLives } = {}) {
    this.opts = { seed, quota, shield, god };
    this.me = 1;
    this.time = 0;
    this.p = { x: 0, y: 0, a: -0.35, vx: 0, vy: 0, speed: T.cruiseSpeed, bank: 0, flip: 1, alive: true,
      mercy: 1.5, roll: 0, rollCd: 0, grace: 0, cool: 0, fireBuf: 0, rollBuf: 0, over: 0, recoil: 0,
      shield: shield ? 1 : 0, deadT: 0, out: false, link: false, firing: false, px: 0, py: 0 };
    this.lives = lives;
    this.score = 0;
    this.base = 0;
    this.nextLife = T.firstExtraLife;
    this.stats = { kills: 0, rescues: 0, bosses: 0, squadrons: 0, saves: 0, shots: 0, hits: 0, grazes: 0, best: stage };
    this.bullets = [];
    this.fx = [];
    this.peers = new Map();
    this.over = false;
    this.overT = 0;
    this.cause = '';
    this.lastEv = 0;
    this.attach(new World({ seed, stage, quota }));
    this.world.addPilot(this.me, 0, 0);
    this.syncPilot();
  }

  attach(world, me = 1) {
    this.world = world;
    this.me = me;
    this.base = this.score;
    this.lastEv = world.mirror ? world.evSeq : 0;
    this.seenSaves = world.pilots.get(me)?.saves || 0;
  }

  // Leave a shared sky and carry on alone from the same point.
  detach() {
    const w = this.world;
    if (!w.mirror) return;
    const done = w.phase === 'clear' || w.phase === 'warp';
    const local = new World({ seed: (this.opts.seed + w.stage * 7 + Math.floor(this.time)) >>> 0,
      stage: done ? w.stage + 1 : w.stage, quota: this.opts.quota });
    local.addPilot(1, this.p.x, this.p.y);
    if (!done && w.quota) {
      local.kills = Math.min(local.quota - 1, Math.floor((w.kills / w.quota) * local.quota));
      if (w.phase === 'boss' || w.phase === 'warning') {
        local.kills = local.quota;
        local.events.length = 0;
        local.setPhase('warning');
        local.phaseT = T.warningSec * 0.5;
      } else if (w.phase === 'wave') { local.events.length = 0; local.setPhase('wave'); }
    }
    this.peers.clear();
    this.attach(local, 1);
    // Out of planes when the squadron breaks up: the run is over.
    if (this.p.out) this.overT = Math.max(this.overT, T.gameOverDelaySec - 0.5);
    if (!this.p.alive) local.pilots.get(1).alive = false;
    this.p.link = false;
  }

  get era() { return eraOf(this.world.stage); }
  get coop() { return !!this.world.mirror; }
  emit(type, data = {}) { this.fx.push({ type, ...data }); if (this.fx.length > 200) this.fx.shift(); }

  syncPilot() {
    const w = this.world.pilots.get(this.me);
    if (!w) return;
    const p = this.p;
    w.x = p.x; w.y = p.y; w.a = p.a; w.vx = p.vx; w.vy = p.vy;
  }

  clearInput() { this.p.fireBuf = 0; this.p.rollBuf = 0; this.p.firing = false; }

  addScore(total) {
    this.score = Math.min(T.maxScore, total);
    while (this.score >= this.nextLife) {
      this.nextLife = this.nextLife === T.firstExtraLife ? T.extraLifeEvery : this.nextLife + T.extraLifeEvery;
      if (this.lives < T.maxLives) { this.lives++; this.emit('extraLife'); }
    }
  }

  step(dt, input) {
    this.time += dt;
    const p = this.p, w = this.world;
    p.px = p.x; p.py = p.y;
    if (p.alive) this.fly(dt, input);
    else this.waitRespawn(dt);
    this.syncPilot();
    if (!w.mirror) w.sight = this.sight;
    w.step(dt);
    this.stepBullets(dt);
    if (p.alive) this.collide(dt);
    this.consume();
  }

  fly(dt, input) {
    const p = this.p;
    // Steering
    let turned = 0;
    if (input.aim !== null && input.aim !== undefined) {
      const diff = wrapAngle(input.aim - p.a);
      const rate = T.turnRateRad * clamp(Math.abs(diff) / T.turnEaseRad, T.turnMinRatio, 1);
      turned = clamp(diff, -rate * dt, rate * dt);
    } else if (input.turn) turned = input.turn * T.keyTurnRateRad * dt;
    p.a = wrapAngle(p.a + turned);
    p.bank += (clamp(turned / dt / T.turnRateRad, -1, 1) - p.bank) * ease(T.bankEasePerSec, dt);
    const c = Math.cos(p.a);
    if (Math.abs(c) > 0.2) p.faceLeft = c < 0;
    p.flip += ((p.faceLeft ? -1 : 1) - p.flip) * ease(T.flipEasePerSec, dt);

    // Roll
    p.rollCd = Math.max(0, p.rollCd - dt);
    p.grace = Math.max(0, p.grace - dt);
    p.rollBuf = input.roll ? (F.inputBuffer ? T.rollBufferSec : dt) : Math.max(0, p.rollBuf - dt);
    if (p.rollBuf > 0 && p.rollCd <= 0) {
      p.rollBuf = 0; p.roll = T.rollSec; p.rollCd = T.rollCooldownSec; p.grace = T.rollSec + T.rollGraceSec;
      this.emit('roll');
    } else if (input.roll && p.rollCd > T.rollBufferSec) this.emit('refuse');
    let mul = 1;
    if (p.roll > 0) { p.roll = Math.max(0, p.roll - dt); mul = T.rollSpeedMul; p.carry = T.rollCarrySec; }
    else if (p.carry > 0) { p.carry = Math.max(0, p.carry - dt); mul = 1 + (T.rollSpeedMul - 1) * (p.carry / T.rollCarrySec) ** 2; }
    if (this.world.phase === 'warp') mul *= 2.2;
    p.speed = T.cruiseSpeed * mul;
    p.vx = Math.cos(p.a) * p.speed; p.vy = Math.sin(p.a) * p.speed;
    p.x += p.vx * dt; p.y += p.vy * dt;

    // Squadron tether
    if (this.coop) {
      const an = this.world.anchor;
      const dx = p.x - an.x, dy = p.y - an.y, d = Math.hypot(dx, dy);
      p.tether = clamp((d - T.tetherRadius * 0.8) / (T.tetherHardRadius - T.tetherRadius * 0.8), 0, 1);
      if (d > T.tetherRadius) {
        const pull = Math.min(d - T.tetherRadius, (d - T.tetherRadius) * T.tetherPull * dt * 1.5 + 20 * dt);
        let nd = d - pull;
        if (nd > T.tetherHardRadius) nd = T.tetherHardRadius;
        p.x = an.x + (dx / d) * nd; p.y = an.y + (dy / d) * nd;
      }
      let link = false;
      if (F.wingLink) for (const q of this.peers.values()) if (q.alive && Math.hypot(q.x - p.x, q.y - p.y) < T.linkRadius) { link = true; break; }
      if (link && !p.link) this.emit('link');
      p.link = link;
    } else {
      p.tether = 0; p.link = false;
      if (this.crew) for (const q of this.peers.values()) if (q.alive && Math.hypot(q.x - p.x, q.y - p.y) < T.linkRadius) p.link = true;
    }

    p.mercy = Math.max(0, p.mercy - dt);
    if (p.over > 0) {
      const before = p.over;
      p.over = Math.max(0, p.over - dt);
      if (before > T.overdriveWarnSec && p.over <= T.overdriveWarnSec) this.emit('overWarn');
    }
    p.recoil = Math.max(0, p.recoil - dt * 30);

    // Cannon
    p.cool -= dt;
    p.fireBuf = input.firePressed ? (F.inputBuffer ? T.shotBufferSec : dt) : Math.max(0, p.fireBuf - dt);
    const want = (input.fire || p.fireBuf > 0) && this.world.phase !== 'warp';
    p.firing = want;
    if (want && p.cool <= 0) {
      this.shoot(input.assist);
      p.fireBuf = 0;
      p.cool = (p.over > 0 ? T.overdriveIntervalSec : T.fireIntervalSec) * (p.link ? T.linkFireMul : 1);
    }
    if (p.cool < 0) p.cool = 0;
  }

  aimAngle(assist) {
    const p = this.p;
    if (!assist || !F.aimAssist) return p.a;
    let best = null, bd = T.aimAssistConeRad;
    for (const e of this.world.enemies) {
      if (e.hidden) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
      if (d > T.aimAssistRange) continue;
      const t = d / (T.shotSpeed + p.speed);
      const diff = wrapAngle(Math.atan2(dy + e.vy * t, dx + e.vx * t) - p.a);
      if (Math.abs(diff) < bd) { bd = Math.abs(diff); best = diff; }
    }
    return best === null ? p.a : p.a + clamp(best, -T.aimAssistBendRad, T.aimAssistBendRad);
  }

  shoot(assist) {
    const p = this.p;
    const a = this.aimAngle(assist);
    const sp = T.shotSpeed + p.speed;
    const add = (ang, off = 0) => {
      const c = Math.cos(ang), s = Math.sin(ang);
      this.bullets.push({ x: p.x + c * T.muzzleOffset - s * off, y: p.y + s * T.muzzleOffset + c * off,
        vx: c * sp, vy: s * sp, a: ang, t: 0, hot: p.over > 0, side: off !== 0 });
      this.stats.shots++;
    };
    if (p.over > 0) { add(a, 0); add(a - T.overdriveSpreadRad, -6); add(a + T.overdriveSpreadRad, 6); }
    else add(a);
    p.recoil = F.recoil ? T.recoilU : 0;
    p.muzzle = 0.05;
    this.emit('shoot', { hot: p.over > 0 });
  }

  stepBullets(dt) {
    const w = this.world;
    this.p.muzzle = Math.max(0, (this.p.muzzle || 0) - dt);
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt;
      let dead = b.t > T.shotLifeSec;
      if (!dead) {
        for (const e of w.enemies) {
          if (e.hidden || Math.abs(e.x - b.x) > 90 || Math.abs(e.y - b.y) > 90) continue;
          if (hullDist(e, b.x, b.y) < T.shotRadius + T.enemyHitPad) {
            dead = true;
            if (!b.ghost) {
              this.stats.hits++;
              e.flash = T.hitFlashSec;
              this.emit('hit', { x: b.x, y: b.y, a: b.a, k: e.k });
              w.hit(this.me, e.id, 1);
            }
            break;
          }
        }
      }
      if (!dead && w.boss && w.phase === 'boss' && hullDist(w.boss, b.x, b.y) < T.shotRadius) {
        dead = true;
        if (!b.ghost) {
          this.stats.hits++;
          w.boss.flash = T.hitFlashSec;
          this.emit('hit', { x: b.x, y: b.y, a: b.a, k: 9 });
          // Overdrive's side streams only count half against a mothership.
          if (!b.side || (this.sideHits = (this.sideHits || 0) + 1) % 2) w.hit(this.me, BOSS_ID, 1);
        }
      }
      if (!dead && !b.ghost) {
        for (const s of w.shots) {
          const def = SHOTS[s.k];
          if (!def.shootable || s.hidden) continue;
          if (Math.abs(s.x - b.x) < 30 && Math.abs(s.y - b.y) < 30 && Math.hypot(s.x - b.x, s.y - b.y) < def.r + T.shotRadius + 5) {
            dead = true;
            w.popShot(this.me, s.id);
            break;
          }
        }
      }
      if (dead) this.bullets.splice(i, 1);
    }
  }

  get safe() { const p = this.p; return p.mercy > 0 || p.grace > 0 || this.opts.god; }

  collide(dt) {
    const p = this.p, w = this.world;
    for (const c of w.chutes) {
      if (c.hidden || c.owner === this.me) continue;
      const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
      if (d < T.rescueRadius) { w.rescue(this.me, c.id); break; }
      if (F.rescueMagnet && d < T.rescueMagnetRadius && !w.mirror && !c.owner) {
        const m = Math.min(d, T.rescueMagnetSpeed * dt);
        c.x += (dx / d) * m; c.y += (dy / d) * m;
      } else if (w.mirror && d < T.rescueMagnetRadius * 0.7) { w.rescue(this.me, c.id); break; }
    }
    if (w.phase === 'clear' || w.phase === 'warp') return;
    for (const s of w.shots) {
      if (s.hidden) continue;
      const def = SHOTS[s.k];
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d < def.r + T.pilotHurtRadius) {
        if (this.safe) { if (p.grace > 0) this.graze(s); continue; }
        if (!w.mirror) w.shots.splice(w.shots.indexOf(s), 1); else s.hidden = true;
        return this.damage(def.id, s);
      }
      if (d < T.grazeRadius + def.r) this.graze(s);
    }
    if (this.safe) return;
    for (const e of w.enemies) {
      if (e.hidden || e.flee) continue;
      if (hullDist(e, p.x, p.y) < T.pilotHurtRadius - 2) {
        const name = specOf(w.stage, e.k).name;
        if (e.k !== KIND.heavy) w.hit(this.me, e.id, e.hp);
        return this.damage(name, e);
      }
    }
    if (w.boss && w.phase === 'boss' && hullDist(w.boss, p.x, p.y) < T.pilotHurtRadius - 4) this.damage(this.era.boss.name, w.boss);
  }

  graze(s) {
    if (s.grazed) return;
    s.grazed = true;
    this.stats.grazes++;
    if (F.grazeRefund) this.p.rollCd = Math.max(0, this.p.rollCd - T.grazeRefundSec);
    this.emit('graze', { x: s.x, y: s.y });
  }

  damage(cause, src) {
    const p = this.p;
    if (p.shield > 0) {
      p.shield--; p.mercy = 1.5;
      if (!this.world.mirror) this.world.shots = this.world.shots.filter(s => Math.hypot(s.x - p.x, s.y - p.y) > 200);
      this.emit('shieldBreak', { x: p.x, y: p.y });
      return;
    }
    this.consume();
    this.lives--;
    p.alive = false; p.over = 0; p.roll = 0; p.vx = p.vy = 0; p.firing = false; p.link = false;
    this.clearInput();
    this.cause = cause;
    this.causeAngle = Math.atan2(src.y - p.y, src.x - p.x);
    p.out = this.lives <= 0;
    p.deadT = this.coop ? T.coopRespawnSec : T.respawnSec;
    this.world.down(this.me, p.out);
    this.emit('death', { x: p.x, y: p.y, cause, last: p.out });
  }

  waitRespawn(dt) {
    const p = this.p, w = this.world;
    p.deadT -= dt;
    if (this.over) return;
    if (this.coop) {
      const c = w.chutes.find(c => c.owner === this.me);
      const tgt = c || w.anchor;
      const k = ease(c ? 6 : 2, dt);
      p.x += (tgt.x - p.x) * k; p.y += (tgt.y - p.y) * k;
      const me = w.pilots.get(this.me);
      if (me && me.saves > this.seenSaves) {
        this.seenSaves = me.saves;
        if (p.out) this.lives = Math.max(1, this.lives);
        this.respawn(true);
        return;
      }
      if (p.out) {
        // The run ends when no one in the squadron is still flying.
        let up = false;
        for (const q of this.peers.values()) if (!q.out) up = true;
        if (!up) { this.overT += dt; if (this.overT > T.gameOverDelaySec) this.finish(); }
        else this.overT = 0;
        return;
      }
    } else if (p.out) {
      this.overT += dt;
      if (this.overT > T.gameOverDelaySec) this.finish();
      return;
    }
    if (p.deadT <= 0) this.respawn(false);
  }

  respawn(saved) {
    const p = this.p;
    p.alive = true; p.out = false; p.mercy = T.mercySec; p.rollCd = 0; p.cool = 0; p.grace = 0; p.carry = 0;
    p.shield = this.opts.shield ? 1 : 0;
    this.overT = 0;
    this.clearInput();
    if (saved && F.overdrive) p.over = T.overdriveSec;
    this.syncPilot();
    this.world.up(this.me);
    this.emit('respawn', { x: p.x, y: p.y, saved });
  }

  finish() {
    if (this.over) return;
    this.over = true;
    this.emit('gameOver');
  }

  // Join the hub's squadron sky beside the anchor.
  join(world, me, slot = 0) {
    const p = this.p;
    this.attach(world, me);
    const ang = slot * 1.7;
    p.x = p.px = world.anchor.x + Math.cos(ang) * 90;
    p.y = p.py = world.anchor.y + Math.sin(ang) * 90;
    this.bullets = [];
    const known = world.pilots.get(me);
    if (p.alive) { p.mercy = Math.max(p.mercy, 2); if (known && !known.alive) world.up(me); }
    else world.down(me, false);
    this.syncPilot();
    this.emit('joined');
  }

  consume() {
    const w = this.world;
    if (w.local?.length) {
      for (const e of w.local) this.emit(e.type, { ...e, mine: true });
      w.local.length = 0;
    }
    const me = w.pilots.get(this.me);
    if (me) this.addScore(this.base + me.score);
    for (const e of w.events) {
      if (e.n <= this.lastEv) continue;
      this.lastEv = e.n;
      const mine = e.by === this.me;
      if (mine) {
        if (e.type === 'kill' && e.k !== KIND.rock) this.stats.kills++;
        if (e.type === 'squadron') this.stats.squadrons++;
        if (e.type === 'save') this.stats.saves++;
        if (e.type === 'rescue') {
          this.stats.rescues++;
          this.p.rollCd = 0;
          if (F.overdrive) this.p.over = T.overdriveSec;
        }
      }
      if (e.type === 'bossDown') { this.stats.bosses++; this.stats.best = Math.max(this.stats.best, w.stage + 1); }
      this.emit(e.type, { ...e, mine });
    }
    if (!w.mirror) w.events.length = 0;
  }
}

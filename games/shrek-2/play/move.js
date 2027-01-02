// The player's body: walking, jumping, dodging, climbing and riding.
import { TUNE } from '../core/tuning.js';
import { clamp, toward, damp, dampAngle, turnToward, angle } from '../core/math.js';
import { PLAY as P } from './tuning.js';

// Reach and movement scale. Small heroes punch above their size.
export const reachK = a => (a.k < 1 ? 0.55 + 0.45 * a.k : a.k);
export const stepOf = a => (a.height < 1.2 ? clamp(a.height * 0.4, 0.12, TUNE.stepUpM) : TUNE.stepUpM * Math.max(1, a.k));
export const jumpOf = a => P.jumpHeightM * (a.height < 1.2 ? Math.max(0.45, a.height / 1.1) : Math.max(1, a.k));
const DUST = { mud: 'mud_splash', snow: 'snow_puff', water: 'splash', food: 'crumbs' };

export const mover = {
  fresh() { return { coyote: 0, buffer: 0, jumps: 0, dash: 0, dashCool: 0, slide: 0, vx: 0, vz: 0, climb: null, mantle: null, air: 0, cut: false, safe: null, idle: 0, hang: 0, wasGround: true }; },

  topSpeed(a) {
    const g = this.g, i = g.input, run = i.down.sprint;
    let v;
    if (a.rig === 'quad' && a !== g.player) v = run ? P.rideBoostMps * 0.85 : P.mountWalkMps;
    else if (a.crouch) v = P.sneakMps;
    else if (g.can('stroll')) v = P.strollMps;
    else if (run) v = g.can('sprint') ? P.sprintMps : P.runMps;
    else v = this.fight || g.can('brawl') || g.can('sprint') ? P.fightMps : P.jogMps;
    if (this.carrying) v *= P.carryMul;
    return v * (a.rig === 'quad' && a !== g.player ? 1 : a.k) * this.speedMul;
  },

  drive(a, dt) {
    const g = this.g, i = g.input, M = this.m, hero = g.player;
    if (a.trip || a.mode === 'fixed') { M.vx = M.vz = 0; M.dash = 0; M.climb = M.mantle = null; return false; }
    const k = a.k, step = stepOf(a);
    if (hero.f) hero.f.inv -= dt;
    if (!g.free || !hero.alive) {
      M.dash = M.slide = 0; M.climb = null;
      if (a.facing !== null && hero.alive) return false;
      M.vx = damp(M.vx, 0, 18, dt); M.vz = damp(M.vz, 0, 18, dt);
      this.glide(a, dt, step); this.fall(a, dt, step);
      if (this.strike) this.abort();
      if (this.held) this.drop();
      return true;
    }
    let mv = g.moveDir(), mag = Math.min(1, Math.hypot(mv[0], mv[2]));
    const dx = mag > 0.01 ? mv[0] / mag : 0, dz = mag > 0.01 ? mv[2] / mag : 0;
    if (mag > 0.01 && mag < 1) mag = mag ** P.stickCurve;
    M.idle = mag > 0.05 || i.any ? 0 : M.idle + dt;

    if (a.mode === 'fly') return this.fly(a, dt, dx, dz, mag);
    if (M.mantle) return this.mantle(a, dt);
    if (M.climb) return this.climb(a, dt);

    if (g.can('sneak') && i.take('sneak')) { a.crouch = !a.crouch; g.sound('cloth', { vol: 0.4 }); }
    const mounted = a.rig === 'quad' && a !== hero;
    let top = this.topSpeed(a) * mag;
    M.dashCool -= dt;

    // dodge or slide
    if (g.can('dodge') && M.dashCool <= 0 && M.dash <= 0 && !this.held && i.take('dodge')) this.evade(a, mag > 0.1 ? [dx, dz] : [Math.sin(a.yaw), Math.cos(a.yaw)]);

    const lock = this.lockMove();
    if (M.dash > 0) {
      M.dash -= dt; const sp = (M.slide ? P.slideMps : P.dodgeMps) * Math.max(0.6, k) * (M.dash > 0 ? 1 : 0.5);
      M.vx = M.dd[0] * sp; M.vz = M.dd[1] * sp; if (M.dash <= 0) { M.slide = 0; M.vx *= 0.5; M.vz *= 0.5; }
    } else if (lock) {
      M.vx = lock[0]; M.vz = lock[1];
    } else if (mounted) {
      // A mount carries momentum and turns in arcs.
      let sp = Math.hypot(M.vx, M.vz);
      if (mag > 0.05) { const want = Math.atan2(dx, dz), off = Math.abs(angle(want - a.yaw)); a.yaw = turnToward(a.yaw, want, P.rideTurnRadps * (sp < 3 ? 2.2 : 1.3) * dt); if (off > 2) top *= 0.4; }
      sp = toward(sp, top, (P.rideMps / (top > sp ? P.rideAccelSec : P.rideBrakeSec)) * dt);
      M.vx = Math.sin(a.yaw) * sp; M.vz = Math.cos(a.yaw) * sp;
      if (hero.pose === 'ride' || hero.pose === 'ride_gallop') hero.pose = sp > P.rideMps * 0.8 ? 'ride_gallop' : 'ride';
    } else {
      const tx = dx * top, tz = dz * top, sp = Math.hypot(M.vx, M.vz), full = Math.max(top, P.jogMps * k);
      let rate = full / (top > sp ? P.accelSec : P.stopSec);
      if (mag > 0.05 && sp > 0.5 && (M.vx * dx + M.vz * dz) / sp < 0) rate = (full / P.accelSec) * P.reverseMul;
      else if (mag > 0.05 && sp > top + 0.5 && top > 0) rate = full / P.carryDecaySec;
      if (a.surface === 'snow' && a.grounded) rate *= 0.6;
      if (!a.grounded) rate = mag > 0.05 ? (full / P.accelSec) * P.airControl : 0;
      const ex = tx - M.vx, ez = tz - M.vz, el = Math.hypot(ex, ez), s = Math.min(el, rate * dt);
      if (el > 1e-6) { M.vx += (ex / el) * s; M.vz += (ez / el) * s; }
      if (mag > 0.05) a.yaw = turnToward(a.yaw, Math.atan2(dx, dz), P.turnRadps * (k > 2 ? 0.35 : 1) * dt);
    }
    const wall = this.glide(a, dt, step);

    // jumping
    const H = jumpOf(a) * (mounted ? 1.1 : 1), v0 = (2 * H) / P.jumpApexSec;
    M.coyote = a.grounded ? P.coyoteMs / 1000 : M.coyote - dt;
    M.buffer = i.pressed.jump ? P.jumpBufferMs / 1000 : M.buffer - dt;
    if (a.grounded) { M.jumps = 0; M.hang = 0; }
    const canJump = !this.noJump && !g.can('stroll') && !this.held && !g.can('stomp');
    if (canJump && M.buffer > 0 && !this.busy(true)) {
      const ground = M.coyote > 0, dbl = !ground && g.can('doublejump') && M.jumps < 1 && i.pressed.jump;
      if (ground || dbl) {
        if (dbl) M.jumps++;
        a.vel[1] = v0 * (dbl ? P.doubleJumpMul : 1); a.grounded = false; a.crouch = false;
        M.coyote = M.buffer = 0; M.cut = !i.down.jump && !g.auto; M.dash = 0; M.slide = 0; this.strike = null; i.pressed.jump = false;
        if (M.cut) a.vel[1] *= P.jumpCutMul;
        g.sound('jump', { vol: 0.5, at: a }); a.play(dbl ? 'flip' : 'jump', dbl ? { dur: 0.5 } : {});
        if (dbl) g.fx('dust', { pos: a.pos, scale: 0.5 * k });
        g.emitEvent('jumped', { actor: a, double: dbl });
      }
    }
    if (i.released.jump && a.vel[1] > 0 && !M.cut && !g.auto && !a.grounded) { a.vel[1] *= P.jumpCutMul; M.cut = true; }

    // ledges and climbing
    if (wall && !a.grounded && mag > 0.3 && dx * wall[0] + dz * wall[2] < -0.5 && wall.solid && !wall.solid.def.hidden) {
      const s = wall.solid, up = s.y1 - a.pos[1];
      if (s.kind !== 'ramp' && up > 0 && up < a.height * (g.can('climb') ? 1.1 : P.ledgeCatchFrac) && a.vel[1] < v0 * 0.6 && this.canStand(a, wall, s.y1)) this.startMantle(a, wall, s.y1);
      else if (g.can('climb') && (s.tag === 'climb' || s.def.climb || this.heroOpts.climbAll)) { M.climb = { n: [wall[0], wall[2]], s }; a.idle('climb'); a.stopMove(); M.jumps = 0; return true; }
    }
    if (!M.mantle) this.fall(a, dt, step);
    this.combat(a, dt, mag > 0.2 ? [dx, dz] : null);
    return true;
  },

  glide(a, dt, step) {
    const g = this.g, M = this.m, sp = Math.hypot(M.vx, M.vz);
    a.speed = sp; a.vel[0] = M.vx; a.vel[2] = M.vz;
    if (sp < 1e-3) return null;
    a.dir = [M.vx / sp, 0, M.vz / sp];
    const n = Math.max(1, Math.ceil((sp * dt) / Math.max(0.1, a.radius))); let wall = null;
    for (let j = 0; j < n; j++) {
      a.pos[0] += (M.vx * dt) / n; a.pos[2] += (M.vz * dt) / n;
      wall = g.world.push(a.pos, a.radius, a.height, step) || wall;
    }
    const B = g.world.bounds; a.pos[0] = clamp(a.pos[0], B[0], B[3]); a.pos[2] = clamp(a.pos[2], B[2], B[5]);
    return wall;
  },

  fall(a, dt, step) {
    const g = this.g, M = this.m; if (a.mode !== 'ground') return;
    const H = jumpOf(a), grav = (2 * H) / P.jumpApexSec ** 2, v0 = (2 * H) / P.jumpApexSec;
    let gr = g.world.ground(a.pos[0], a.pos[1], a.pos[2], step);
    if (a.grounded && a.vel[1] <= 0) {
      if (gr && a.pos[1] - gr.y <= step) {
        a.pos[1] = gr.y; a.surface = gr.surface; a.vel[1] = 0;
        if (!gr.solid || gr.solid.reach > 2) { if ((M.safeT = (M.safeT || 0) - dt) <= 0) { M.safe = [...a.pos]; M.safeT = 0.5; } }
        return;
      }
      a.grounded = false;
    }
    M.air += dt;
    let mul = a.vel[1] < 0 ? P.fallGravityMul : 1;
    if (Math.abs(a.vel[1]) < v0 * 0.2 && g.input.down.jump) mul = P.apexHangMul;
    if (M.hang > 0) { M.hang -= dt; mul = 0.08; a.vel[1] *= 0.9; }
    a.vel[1] = Math.max(-P.maxFallMps * Math.max(1, a.k), a.vel[1] - grav * mul * dt);
    if (a.vel[1] > 0) { // bump the ceiling
      const hit = g.world.ray([a.pos[0], a.pos[1] + a.height * 0.5, a.pos[2]], [0, 1, 0], a.height * 0.5 + a.vel[1] * dt, 'walk');
      if (hit) a.vel[1] = 0;
    }
    a.pos[1] += a.vel[1] * dt;
    gr = g.world.ground(a.pos[0], a.pos[1], a.pos[2], Math.max(step * 0.5, -a.vel[1] * dt));
    if (gr && a.pos[1] <= gr.y && a.vel[1] <= 0) {
      const hard = -a.vel[1] > P.hardLandMps * Math.sqrt(Math.max(1, a.k));
      a.pos[1] = gr.y; a.vel[1] = 0; a.grounded = true; a.surface = gr.surface;
      if (M.air > 0.2) {
        g.sound(hard ? 'land_hard' : 'land', { vol: hard ? 0.8 : 0.45, at: a, surface: gr.surface });
        g.fx(DUST[gr.surface] || 'land_dust', { pos: a.pos, scale: (hard ? 1.3 : 0.7) * a.k, surface: gr.surface });
        if (hard && !this.strike) a.play('land_hard', { dur: 0.5 });
        g.emitEvent('landed', { actor: a, hard });
      }
      M.air = 0; M.hang = 0;
    }
    if (a.pos[1] < g.world.fallY) this.fell(a);
  },
  fell(a) {
    const g = this.g, M = this.m; g.emitEvent('fell', { actor: a });
    if (this.heroOpts.safeFall) return;
    // Story difficulty and plain exploring put the hero back on solid ground.
    if (M.safe && !this.heroOpts.fallFail && (g.difficulty === 0 || this.heroOpts.respawn || g.auto)) {
      a.place(M.safe); M.vx = M.vz = 0; a.grounded = true; g.post.fade = 0.7; g.fadeIn(0.4); g.fx('poof', { pos: a.chest }); return;
    }
    g.fail(this.heroOpts.fallText || 'That was a long way down.');
  },

  canStand(a, n, y) {
    const p = [a.pos[0] - n[0] * (a.radius + 0.15), y, a.pos[2] - n[2] * (a.radius + 0.15)];
    return !this.g.world.push([...p], a.radius * 0.7, a.height * 0.8, stepOf(a)) && !!this.g.world.ground(p[0], y, p[2], 0.2);
  },
  startMantle(a, n, y) {
    const to = [a.pos[0] - n[0] * (a.radius + 0.2 * Math.max(0.5, a.k)), y, a.pos[2] - n[2] * (a.radius + 0.2 * Math.max(0.5, a.k))];
    this.m.mantle = { from: [...a.pos], to, t: 0, dur: 0.22 + Math.min(0.25, (y - a.pos[1]) / a.height * 0.2) };
    this.m.climb = null; a.vel[1] = 0; a.play('climb_up', { dur: this.m.mantle.dur + 0.1 }); this.g.sound('cloth', { vol: 0.5 });
  },
  mantle(a, dt) {
    const m = this.m.mantle; m.t += dt / m.dur; const u = Math.min(1, m.t), h = clamp(u * 1.6), f = clamp(u * 1.4 - 0.4);
    a.pos = [m.from[0] + (m.to[0] - m.from[0]) * f, m.from[1] + (m.to[1] - m.from[1]) * h, m.from[2] + (m.to[2] - m.from[2]) * f]; a.speed = 0;
    if (u >= 1) { this.m.mantle = null; this.m.vx = this.m.vz = 0; a.grounded = true; this.m.air = 0; if (a.pose === 'climb') a.idle('idle'); }
    return true;
  },
  climb(a, dt) {
    const g = this.g, i = g.input, M = this.m, C = M.climb, sp = P.climbMps * Math.max(0.6, a.k);
    const off = (jump) => { M.climb = null; a.idle('idle'); a.grounded = false; M.coyote = 0; if (jump) { M.vx = C.n[0] * 4 * a.k; M.vz = C.n[1] * 4 * a.k; a.vel[1] = (2 * jumpOf(a)) / P.jumpApexSec; a.yaw = Math.atan2(C.n[0], C.n[1]); g.sound('jump', { at: a }); } };
    a.yaw = Math.atan2(-C.n[0], -C.n[1]); a.vel[1] = 0; M.vx = M.vz = 0;
    if (i.take('jump')) { off(true); return true; }
    if (i.take('dodge')) { off(false); return true; }
    const rx = C.n[1], rz = -C.n[0]; // right when facing the wall
    a.pos[1] += i.y * sp * dt; a.pos[0] += rx * i.x * sp * 0.7 * dt; a.pos[2] += rz * i.x * sp * 0.7 * dt;
    a.speed = Math.hypot(i.x, i.y) * sp; a.data.climb = i.y;
    if (C.s.y1 - a.pos[1] < a.height * 0.7) { a.idle('idle'); this.startMantle(a, [C.n[0], 0, C.n[1]], C.s.y1); return true; }
    const gr = g.world.ground(a.pos[0], a.pos[1], a.pos[2], 0.1);
    if (gr && a.pos[1] <= gr.y && i.y < 0) { a.pos[1] = gr.y; off(false); a.grounded = true; return true; }
    const probe = [a.pos[0] - C.n[0] * 0.1, a.pos[1], a.pos[2] - C.n[1] * 0.1], n = g.world.push(probe, a.radius, a.height, 0.05);
    if (!n) off(false); else { a.pos[0] = probe[0]; a.pos[2] = probe[2]; C.n = [n[0], n[2]]; C.s = n.solid; }
    return true;
  },

  fly(a, dt, dx, dz, mag) {
    const g = this.g, i = g.input, M = this.m, sp = P.flyMps * a.k * this.speedMul * (i.down.sprint ? 1.7 : 1);
    M.vx = damp(M.vx, dx * sp * mag, 5, dt); M.vz = damp(M.vz, dz * sp * mag, 5, dt);
    a.vel[1] = damp(a.vel[1], ((i.down.jump ? 1 : 0) - (i.down.dodge || i.down.sneak ? 1 : 0)) * sp * 0.8, 5, dt);
    if (mag > 0.05) a.yaw = dampAngle(a.yaw, Math.atan2(dx, dz), 8, dt);
    a.pos[1] += a.vel[1] * dt; const gr = g.world.ground(a.pos[0], a.pos[1], a.pos[2], 0.5); if (gr && a.pos[1] < gr.y) a.pos[1] = gr.y;
    a.pos[1] = Math.min(a.pos[1], g.world.bounds[4]);
    this.glide(a, dt, 0.3);
    if (g.can('brawl')) this.combat(a, dt, mag > 0.2 ? [dx, dz] : null);
    return true;
  },

  evade(a, d) {
    const g = this.g, M = this.m, hero = g.player, slide = g.can('slide') && !this.fight && g.input.down.sprint;
    M.dd = d; M.dash = slide ? P.slideSec : P.dodgeSec; M.slide = slide ? 1 : 0; M.dashCool = M.dash + P.dodgeCooldownSec; M.dodgedAt = g.clock;
    this.strike = null; this.queued = null;
    if (hero.f) hero.f.inv = Math.max(hero.f.inv, P.dodgeInvSec);
    a.yaw = Math.atan2(d[0], d[1]);
    a.play(slide ? 'slide' : 'roll', { dur: M.dash + 0.15 });
    g.sound('roll', { vol: 0.6, at: a }); g.fx(DUST[a.surface] || 'dust', { pos: a.pos, scale: 0.6 * a.k });
    g.emitEvent('dodged', { actor: a });
    this.checkPerfect();
  },
};

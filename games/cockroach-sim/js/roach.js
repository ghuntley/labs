// The cockroach body: locomotion, needs and damage. Pure simulation.
import { T, F, clamp, wrap, gravity, leapSpeed } from './tuning.js';
import { collide, groundAt, surfaceAt, covered, inside } from './layout.js';

export const noInput = () => ({ mx: 0, mz: 0, leap: false, leapHeld: false, dash: false, dashHeld: false, act: false, actHeld: false });

export class Roach {
  constructor(id = 1) {
    this.id = id;
    this.molts = new Set();
    this.grit = T.gritStart;
    this.assist = { tough: false };
    this.reset(0, 0, 0, Math.PI);
    this.shell = this.maxShell;
    this.full = 1; this.breath = 1; this.stamina = 1;
    this.eaten = 0;
  }
  has(m) { return this.molts.has(m); }
  get maxShell() { return T.shellMax + (this.has('iron') ? 2 : 0) + (this.assist.tough ? 2 : 0); }
  get cap() { return T.carryCap + (this.has('hauler') ? 8 : 0); }

  reset(x, y, z, yaw) {
    Object.assign(this, { x, y, z, px: x, py: y, pz: z, vx: 0, vy: 0, vz: 0, yaw, pyaw: yaw, ground: true, climb: null, pushT: 0,
      coyote: 0, leapBuf: 0, dashBuf: 0, dashT: 0, dashCd: 0, airT: 0, gliding: false, leapt: false, cut: false, airLeaps: 0,
      kicked: false, sprinting: false, restT: 0, mercy: 0, down: false, downT: 0, struggle: 0, out: false, outT: 0, hissCd: 0,
      surface: 'ground', hidden: false, starveT: 0, drownT: 0, healT: 0, kx: 0, kz: 0, speed: 0, turn: 0, landT: 0, idleT: 0 });
  }
  clearInput() { this.leapBuf = this.dashBuf = 0; }

  // env: { L, haulMul, swarm, frenzy, emit(type, data) }
  step(dt, inp, env) {
    const L = env.L, emit = env.emit;
    this.px = this.x; this.py = this.y; this.pz = this.z; this.pyaw = this.yaw;
    this.mercy = Math.max(0, this.mercy - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.hissCd = Math.max(0, this.hissCd - dt);
    this.landT = Math.max(0, this.landT - dt);
    if (this.out) { this.outT += dt; return; }

    let mx = inp.mx, mz = inp.mz;
    let mag = Math.hypot(mx, mz);
    if (mag > 1) { mx /= mag; mz /= mag; mag = 1; }

    if (this.down) {
      this.downT += dt;
      this.vx *= Math.exp(-8 * dt); this.vz *= Math.exp(-8 * dt);
      this.fall(dt, L, emit, false);
      this.slide(dt, L);
      this.speed = 0;
      return;
    }

    // Buffers
    if (inp.leap) this.leapBuf = F.leapBuffer ? T.leapBufferMs / 1000 : dt;
    else this.leapBuf = Math.max(0, this.leapBuf - dt);
    if (inp.dash) this.dashBuf = T.dashBufferSec;
    else if (this.dashBuf > 0) { this.dashBuf -= dt; if (this.dashBuf <= 0) { this.dashBuf = 0; emit('refuse', 'dash'); } }

    const hauling = env.haulMul > 0;
    this.surface = this.ground ? surfaceAt(L, this.x, this.y, this.z) : 'air';
    if (this.surface === 'snare' && this.has('spring')) this.surface = 'ground';

    // Dash
    const dashCost = T.dashCost * (this.has('sprinter') ? 0.5 : 1) * (env.frenzy ? 0 : 1);
    if (this.dashBuf > 0 && this.dashCd <= 0 && !hauling) {
      if (this.stamina >= dashCost * 0.6) {
        this.dashBuf = 0;
        if (this.climb) this.unclimb(true);
        const dx = mag > 0.1 ? mx / mag : Math.sin(this.yaw), dz = mag > 0.1 ? mz / mag : Math.cos(this.yaw);
        this.yaw = Math.atan2(dx, dz);
        this.vx = dx * T.dashSpeedCmS; this.vz = dz * T.dashSpeedCmS;
        if (!this.ground) this.vy = Math.max(this.vy, 0);
        this.dashT = T.dashSec; this.dashCd = T.dashCooldownSec; this.sinceDash = 0;
        this.stamina = Math.max(0, this.stamina - dashCost); this.restT = T.staminaDelaySec;
        emit('dash');
      } else { this.dashBuf = 0; emit('refuse', 'dash'); }
    } else if (this.dashBuf > 0 && hauling) { this.dashBuf = 0; emit('refuse', 'haul'); }
    this.sinceDash = (this.sinceDash ?? 9) + dt;

    // Target speed
    let top = T.runSpeedCmS;
    this.sprinting = !!inp.dashHeld && mag > 0.2 && !hauling && this.dashT <= 0 && (this.stamina > 0.02 || env.frenzy) && !(this.winded && this.stamina < 0.25);
    if (this.stamina <= 0.02) this.winded = true; else if (this.stamina > 0.25) this.winded = false;
    if (this.sprinting) { top *= T.sprintMul; this.spend(T.sprintDrainPerSec * dt, env); }
    if (env.swarm) top *= T.swarmSpeedMul;
    if (env.frenzy) top *= T.frenzySpeedMul;
    if (env.speedMul) top *= env.speedMul;
    if (hauling) top *= env.haulMul;
    else top *= 1 - (env.carry || 0) * T.carrySlowPerItem;
    if (L.swim) top *= T.swimSpeedMul;
    let acc = T.runSpeedCmS / T.accelSec, dec = T.runSpeedCmS / T.stopSec;
    if (this.surface === 'water') { top *= T.waterSpeedMul; acc *= T.waterAccelMul; dec *= T.waterAccelMul; }
    if (this.surface === 'snare') top *= T.snareSpeedMul;
    if (this.surface === 'slick') { acc *= T.slickAccelMul; dec *= T.slickStopMul; top *= 1.1; }
    if (this.gliding) top *= T.glideSpeedMul;

    // Leap
    if (this.ground) { this.coyote = F.coyote ? T.coyoteMs / 1000 : 0; this.airLeaps = this.has('wings') ? 1 : 0; }
    else this.coyote = Math.max(0, this.coyote - dt);
    const jumpV = leapSpeed() * (this.has('spring') ? Math.sqrt(1.5) : 1) * (L.swim ? 0.85 : 1);
    if (this.leapBuf > 0) {
      if (hauling) { this.leapBuf = 0; emit('refuse', 'haul'); }
      else if (this.climb) {
        this.leapBuf = 0;
        const { nx, nz } = this.climb;
        this.unclimb(true);
        this.vx = nx * 18; this.vz = nz * 18; this.vy = jumpV * 0.8; this.yaw = Math.atan2(nx, nz);
        this.noClimb = 0.35;
        this.startLeap(emit);
      } else if (this.ground || this.coyote > 0) {
        this.leapBuf = 0; this.vy = jumpV; this.startLeap(emit);
      } else if (this.airLeaps > 0 || (L.swim && this.stamina > 0.1)) {
        this.leapBuf = 0;
        if (this.airLeaps > 0) this.airLeaps--; else this.spend(0.12, env);
        this.vy = jumpV * 0.9; this.startLeap(emit); emit('flutter');
      }
    }
    this.noClimb = Math.max(0, (this.noClimb || 0) - dt);

    if (this.climb) this.stepClimb(dt, mx, mz, inp, L, emit);
    else {
      // Horizontal
      if (this.dashT > 0) {
        this.dashT -= dt;
        if (this.dashT <= 0) { const k = (T.runSpeedCmS * T.sprintMul * 1.15) / T.dashSpeedCmS; this.vx *= k; this.vz *= k; }
      } else {
        const tx = mx * top, tz = mz * top;
        const cur = Math.hypot(this.vx, this.vz);
        let rate = mag > 0.05 ? acc : dec;
        if (mag > 0.05 && this.vx * mx + this.vz * mz < 0) rate = acc * T.turnAccelMul;
        if (!this.ground) rate = mag > 0.05 ? acc * T.airControl : (L.swim ? dec * 0.1 : 0);
        if (F.carrySpeed && cur > top + 0.5 && mag > 0.05 && !hauling && this.surface !== 'snare' && (this.vx * mx + this.vz * mz) / (cur * mag) > 0.3) {
          // Keep earned speed and steer it while it bleeds away.
          const keep = top + (cur - top) * Math.exp((-dt * 2.5) / T.carryDecaySec);
          const k = Math.min(1, dt * 8);
          let nx = this.vx / cur + ((mx / mag) - this.vx / cur) * k, nz = this.vz / cur + ((mz / mag) - this.vz / cur) * k;
          const n = Math.hypot(nx, nz) || 1;
          this.vx = (nx / n) * keep; this.vz = (nz / n) * keep;
          rate = 0;
        }
        const gx = tx, gz = tz;
        if (rate > 0) {
          const dx = gx - this.vx, dz = gz - this.vz, d = Math.hypot(dx, dz), s = rate * dt;
          if (d <= s) { this.vx = gx; this.vz = gz; } else { this.vx += (dx / d) * s; this.vz += (dz / d) * s; }
        }
      }
      // Facing
      const sp = Math.hypot(this.vx, this.vz);
      let turned = 0;
      if (mag > 0.1 || sp > 6) {
        const want = mag > 0.1 && this.dashT <= 0 ? Math.atan2(mx, mz) : Math.atan2(this.vx, this.vz);
        const da = wrap(want - this.yaw), lim = T.faceRateRadS * dt * (hauling ? 0.5 : 1);
        turned = clamp(da, -lim, lim);
        this.yaw = wrap(this.yaw + turned);
      }
      this.turn += ((dt > 0 ? turned / dt : 0) - this.turn) * Math.min(1, dt * 10);

      // Glide
      const wasGliding = this.gliding;
      this.gliding = !this.ground && inp.leapHeld && this.airT > T.glideDelaySec && this.vy < 8 && (this.stamina > 0.01 || env.frenzy) && !hauling;
      if (this.gliding) {
        if (!wasGliding) emit('glide');
        if (!this.kicked) { this.kicked = true; this.vy = Math.max(this.vy, T.glideLiftCmS * (this.has('wings') ? 1.5 : 1)); }
        this.spend(T.glideDrainPerSec * (this.has('wings') ? 0.5 : 1) * dt, env);
      }
      if (F.variableLeap && this.leapt && !this.cut && !inp.leapHeld && this.vy > 0 && this.airT >= T.minHopSec && !this.kicked) {
        this.vy *= T.leapCutMul; this.cut = true;
      }

      let hit = this.slide(dt, L);
      // Haulers heave their load up curbs and low clutter.
      if (hit && hauling && this.ground && hit.s.y1 - this.y <= 6 && hit.s.y0 <= this.y + 0.1 && -(mx * hit.nx + mz * hit.nz) > 0.3) {
        this.y = hit.s.y1; this.x -= hit.nx * 0.3; this.z -= hit.nz * 0.3; hit = collide(L, this, T.bodyRadiusCm); emit('mantle');
      }
      this.fall(dt, L, emit, inp.leapHeld);

      // Start climbing
      if (hit && hit.s.climb && mag > 0.5 && !hauling && this.noClimb <= 0 && !env.noClimb) {
        const into = -(mx * hit.nx + mz * hit.nz) / mag;
        if (into > T.climbPushDot && hit.s.y1 - this.y > T.stepUpCm) {
          this.pushT += dt * (this.ground ? 1 : 3);
          if (this.pushT >= T.climbDelaySec) {
            this.climb = { s: hit.s, nx: hit.nx, nz: hit.nz };
            this.ground = false; this.gliding = false; this.dashT = 0; this.vx = this.vy = this.vz = 0;
            this.airLeaps = this.has('wings') ? 1 : 0; this.kicked = false;
            emit('climb');
          }
        } else this.pushT = 0;
      } else this.pushT = Math.max(0, this.pushT - dt);
    }

    // External shove (currents, knockback)
    if (env.pushX || env.pushZ) { this.x += env.pushX * dt; this.z += env.pushZ * dt; collide(L, this, T.bodyRadiusCm); }

    if (this.restT > 0) this.restT -= dt;
    else if (!this.gliding && !this.sprinting) this.stamina = Math.min(1, this.stamina + T.staminaRegenPerSec * (env.swarm ? T.swarmRegenMul : 1) * (this.ground || this.climb ? 1 : 0.4) * dt);

    this.speed = Math.hypot(this.x - this.px, this.z - this.pz, this.climb ? this.y - this.py : 0) / (dt || 1);
    this.idleT = this.speed < 1 ? this.idleT + dt : 0;
    this.hidden = covered(L, this.x, this.y, this.z);
  }

  spend(v, env) {
    if (env.frenzy) return;
    this.stamina = Math.max(0, this.stamina - v);
    this.restT = T.staminaDelaySec;
  }
  startLeap(emit) {
    this.ground = false; this.coyote = 0; this.airT = 0; this.leapt = true; this.cut = false; this.kicked = false; this.gliding = false;
    emit('leap');
  }
  unclimb() { this.climb = null; this.pushT = 0; this.airT = 0; this.leapt = false; this.noClimb = 0.25; }

  stepClimb(dt, mx, mz, inp, L, emit) {
    const c = this.climb, s = c.s;
    const sp = T.climbSpeedCmS * (this.has('spring') ? 1.5 : 1);
    if (s.shape === 'cyl') { const d = Math.hypot(this.x - s.x, this.z - s.z) || 1; c.nx = (this.x - s.x) / d; c.nz = (this.z - s.z) / d; }
    const tx = -c.nz, tz = c.nx;
    // With a screen-relative stick, up climbs and sideways shuffles.
    // Otherwise pushing into the wall climbs and pulling away descends.
    let up = -(mx * c.nx + mz * c.nz), side = mx * tx + mz * tz;
    if (inp.cy !== undefined) {
      up = inp.cy;
      // Screen-right on the wall, as seen from outside looking in.
      side = -inp.cx;
    }
    this.vy = up * sp;
    this.y += this.vy * dt;
    const lat = side * sp * 0.8 * dt;
    this.x += tx * lat - c.nx * 0.02; this.z += tz * lat - c.nz * 0.02;
    this.yaw = wrap(this.yaw + wrap(Math.atan2(-c.nx, -c.nz) - this.yaw) * Math.min(1, dt * 14));
    this.climbDir = Math.atan2(side, up);
    this.turn = 0;
    if (this.y >= s.y1 - 0.3) {
      // A slab resting on this support: carry on over it.
      const cap = L.solids.find(o => o !== s && o.climb && Math.abs(o.y0 - s.y1) < 0.6 && inside(o, this.x - c.nx * 2.5, this.z - c.nz * 2.5, 0.5));
      if (cap && this.mantle(L, cap, c, emit)) return;
      // Mantle onto the top.
      const ox = this.x, oz = this.z;
      this.y = s.y1;
      this.x -= c.nx * (T.bodyRadiusCm + 0.8); this.z -= c.nz * (T.bodyRadiusCm + 0.8);
      const blocked = L.solids.some(o => o !== s && o.y1 > this.y + T.stepUpCm && o.y0 < this.y + T.bodyHeightCm && inside(o, this.x, this.z, 0.3));
      this.unclimb();
      if (blocked) { this.x = ox; this.z = oz; this.y = s.y1 - 0.5; this.vy = 0; return; }
      this.ground = true; this.vx = -c.nx * T.mantleBoostCmS; this.vz = -c.nz * T.mantleBoostCmS; this.vy = 0;
      emit('mantle');
      return;
    }
    const g = groundAt(L, this.x, this.z, this.y, 0.2);
    if (this.y <= g && up < 0) { this.y = g; this.unclimb(); this.ground = true; this.vy = 0; return; }
    // Ceiling: scramble around the lip of an overhang onto its top.
    for (const o of L.solids) if (o !== s && o.y0 >= this.py - 0.01 && o.y0 < this.y + T.bodyHeightCm && inside(o, this.x, this.z, 0.5)) {
      if (o.climb && up > 0 && this.mantle(L, o, c, emit)) return;
      this.y = this.py;
    }
    const hit = collide(L, this, T.bodyRadiusCm, T.bodyHeightCm, 0.5);
    if (!inside(s, this.x, this.z, T.bodyRadiusCm + 0.6)) { this.unclimb(); this.vx = tx * side * 10; this.vz = tz * side * 10; this.vy = 0; return; }
    if (hit && hit.s === s && s.shape === 'box' && Math.abs(hit.nx) + Math.abs(hit.nz) > 0 && (hit.nx === 0 || hit.nz === 0)) { c.nx = hit.nx; c.nz = hit.nz; }
  }

  mantle(L, o, c, emit) {
    const x = clamp(this.x - c.nx * 2, -109, 109), z = clamp(this.z - c.nz * 2, -109, 109);
    let tx = x, tz = z;
    if (!inside(o, tx, tz, -0.5)) { tx = x + (o.x - x) * 0.3; tz = z + (o.z - z) * 0.3; }
    if (!inside(o, tx, tz) || L.solids.some(q => q !== o && q.y1 > o.y1 + T.stepUpCm && q.y0 < o.y1 + T.bodyHeightCm && inside(q, tx, tz, 0.3))) return false;
    this.unclimb(); this.x = tx; this.z = tz; this.y = o.y1; this.ground = true; this.vx = this.vy = this.vz = 0;
    emit('mantle');
    return true;
  }

  slide(dt, L) {
    const k = Math.exp(-7 * dt);
    this.x += (this.vx + this.kx) * dt; this.z += (this.vz + this.kz) * dt;
    this.kx *= k; this.kz *= k;
    const hit = collide(L, this, T.bodyRadiusCm);
    if (hit) {
      const vn = this.vx * hit.nx + this.vz * hit.nz;
      if (vn < 0) { this.vx -= vn * hit.nx; this.vz -= vn * hit.nz; }
    }
    return hit;
  }

  fall(dt, L, emit, held) {
    if (this.ground) {
      const g = groundAt(L, this.x, this.z, this.y);
      if (g >= this.y - T.groundSnapCm) { this.y = g; this.vy = 0; return; }
      this.ground = false; this.airT = 0; this.leapt = false; this.kicked = false; this.vy = 0;
    }
    this.airT += dt;
    let g = gravity() * (L.swim ? T.swimGravityMul : 1);
    if (this.dashT > 0) { this.vy = 0; g = 0; }
    else if (F.apexHang && held && this.leapt && Math.abs(this.vy) < leapSpeed() * T.apexBandRatio) g *= T.apexGravityMul;
    else if (this.vy < 0) g *= T.fallGravityMul;
    const cap = this.gliding ? T.glideFallCmS * (this.has('wings') ? 0.7 : 1) * (L.swim ? 0.5 : 1) : T.maxFallCmS * (L.swim ? 0.4 : 1);
    const prev = this.vy;
    this.vy -= g * dt;
    if (this.vy < -cap) this.vy = this.gliding ? Math.min(-cap, prev) + (-cap - Math.min(-cap, prev)) * Math.min(1, dt * 12) : -cap;
    const before = this.y;
    this.y += this.vy * dt;
    if (this.y > 70) { this.y = 70; this.vy = Math.min(0, this.vy); }
    if (this.vy > 0) for (const o of L.solids) if (o.y0 >= before + T.bodyHeightCm - 0.01 && o.y0 < this.y + T.bodyHeightCm && inside(o, this.x, this.z)) { this.y = o.y0 - T.bodyHeightCm; this.vy = 0; }
    const gy = groundAt(L, this.x, this.z, Math.max(before, this.y));
    if (this.y <= gy && this.vy <= 0) {
      const impact = -this.vy;
      this.y = gy; this.vy = 0; this.ground = true; this.gliding = false; this.leapt = false; this.landT = 0.15;
      if (this.airT > 0.12) emit('land', impact);
      this.airT = 0;
    }
  }

  get dodging() { return this.dashT > 0 || this.sinceDash < T.dashSec + T.dashGraceSec; }
}

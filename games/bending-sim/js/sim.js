// The material simulation: a heightfield of ground, water, ice and lava with
// heat, moisture and vegetation per cell, under a coarser moving atmosphere.
import { R } from './tuning.js';
import { Rng, clamp, len, dsin, dcos } from './util.js';

export const W = R.W, H = R.H, N = W * H;
export const AD = R.atmoDiv, AW = W / AD, AH = H / AD, AN = AW * AH;
export const DT = 1 / R.tickHz;

export const M = { SOIL: 0, SAND: 1, ROCK: 2, BASALT: 3, OBSIDIAN: 4, ASH: 5, BRICK: 6, GLASS: 7 };
export const MAT_NAMES = ['Soil', 'Sand', 'Rock', 'Basalt', 'Obsidian', 'Ash', 'Fired clay', 'Glass'];
// Per material: erodibility, absorbency, talus slope, fertility.
const ERODE = [1, 1.8, 0.04, 0.03, 0.02, 1.6, 0.05, 0.02];
const ABSORB = [1, 0.45, 0, 0, 0, 1.2, 0, 0];
const TALUS = [R.talusSoil, R.talusSand, R.talusRock, 6, 6, 1.0, 8, 6];
const FERTILE = [1, 0, 0, 0, 0, 1.8, 0, 0];
export const isSoft = m => m === M.SOIL || m === M.ASH || m === M.SAND;

// Reaction kinds, in codex order.
export const RX = ['steam', 'ice', 'thaw', 'mud', 'mudslide', 'clay', 'wildfire', 'lava', 'obsidian', 'basalt', 'glass',
  'shatter', 'rain', 'snow', 'lightning', 'firewhirl', 'waterspout', 'dustdevil', 'steamdevil', 'landslide', 'bloom', 'erosion', 'blizzard'];
export const RXI = Object.fromEntries(RX.map((k, i) => [k, i]));

export const idx = (x, y) => clamp(y | 0, 0, H - 1) * W + clamp(x | 0, 0, W - 1);

export class Sim {
  constructor(seed = 1) {
    const f = () => new Float32Array(N), a = () => new Float32Array(AN);
    this.rng = new Rng(seed);
    this.tick = 0;
    this.h = f(); this.w = f(); this.ice = f(); this.lava = f();
    this.t = f().fill(R.ambient); this.moist = f(); this.veg = f(); this.fire = f(); this.snow = f();
    this.sed = f(); this.scorch = f(); this.slide = f(); this.chill = f(); this.rest = f(); this.wild = f(); this.restList = []; this.moist0 = f(); this.vent = new Uint8Array(N); this.road = new Uint8Array(N);
    this.mat = new Uint8Array(N);
    this.fl = f(); this.fr = f(); this.fu = f(); this.fd = f();
    this.vx = f(); this.vy = f();
    this.px = f(); this.py = f(); // external push on water, decays
    this.own = new Int8Array(N).fill(-1); // who last bent here, for credit
    this.base = f(); // original height, bounds earthworks
    this.lock = new Uint8Array(N); // 1 = protected footing
    this.tmp = f();
    // atmosphere
    this.wu = a(); this.wv = a(); this.steam = a(); this.smoke = a(); this.cloud = a(); this.dust = a();
    this.abuf = a(); this.charge = a();
    this.windU = 1.5; this.windV = 0.3;
    this.ambient = R.ambient; this.lapse = 0.6; // degrees lost per unit height above 8
    this.vents = []; this.drain = 0;
    this.vortices = []; this.embers = []; this.rocks = []; this.impacts = []; this.vid = 0;
    this.events = [];
    this.rx = new Float32Array(RX.length); // accumulated reaction mass this tick
    this.rxAt = new Int32Array(RX.length);
    this.rxCool = new Float32Array(RX.length); this.rxAcc = new Float32Array(RX.length);
    this.totals = new Float32Array(RX.length);
    this.boltT = 0;
    this.stats = { burning: 0, lava: 0, water: 0, ice: 0, steam: 0, rain: 0, flow: 0 };
    this.quiet = false;
    this.regrow = 1;
  }

  amb(i) { const h = this.h[i] - 8; return (h > 0 ? this.ambient - h * this.lapse : this.ambient) - this.chill[i]; }
  floor(i) { return this.h[i] + this.ice[i] + this.lava[i]; }
  surf(i) { return this.h[i] + this.ice[i] + this.lava[i] + this.w[i]; }
  ai(i) { const x = i % W, y = (i / W) | 0; return ((y / AD) | 0) * AW + ((x / AD) | 0); }
  isMud(i) { return this.moist[i] > R.mudAt && (this.mat[i] === M.SOIL || this.mat[i] === M.ASH) && this.t[i] > 0; }

  react(k, amt, i) {
    const r = RXI[k];
    this.rx[r] += amt; this.totals[r] += amt;
    if (this.rxAt[r] < 0 || (this.tick + i) % 7 === 0) this.rxAt[r] = i;
  }
  emit(e) { if (!this.quiet && this.events.length < 200) this.events.push(e); }

  finish() { // call after generation
    this.base.set(this.h); this.moist0.set(this.moist);
    this.wu.fill(this.windU); this.wv.fill(this.windV);
    this.rxAt.fill(-1);
  }

  // ------------------------------------------------------------ step
  step() {
    this.tick++;
    this.rx.fill(0); this.rxAt.fill(-1);
    this.sources();
    this.govern(DT);
    this.stepVortices();
    const sub = DT / R.waterSub;
    for (let s = 0; s < R.waterSub; s++) this.stepWater(sub);
    this.stepLava();
    // Thermal and ground work is interleaved over two ticks.
    const par = this.tick & 1;
    this.stepHeat(par, DT * 2);
    this.stepGround((this.tick >> 1) & 1, DT * 4, par);
    this.stepAir();
    this.stepBodies();
    this.flushRx();
  }

  flushRx() {
    for (let r = 0; r < RX.length; r++) {
      this.rxCool[r] -= DT;
      this.rxAcc[r] = this.rxAcc[r] * 0.97 + this.rx[r];
      if (this.rx[r] > 0 && this.rxAcc[r] > RX_MIN[r] && this.rxCool[r] <= 0) {
        const i = this.rxAt[r];
        this.emit({ k: 'rx', r, x: i % W, y: (i / W) | 0, o: this.own[i], m: this.rxAcc[r] });
        this.rxCool[r] = 1.2; this.rxAcc[r] = 0;
      }
    }
  }

  sources() {
    for (const v of this.vents) {
      for (let dy = -v.r; dy <= v.r; dy++) for (let dx = -v.r; dx <= v.r; dx++) {
        if (dx * dx + dy * dy > v.r * v.r + 0.5) continue;
        const i = idx(v.x + dx, v.y + dy);
        if (this.surf(i) < v.level) { this.lava[i] += v.rate * DT; this.t[i] = R.lavaDeg; }
      }
    }
  }

  // Authored water is governed toward its resting level so rivers run steady
  // for as long as nobody touches them. Disturbed reaches run free.
  govern(dt) {
    const { rest, h, w, base, ice, lava, wild } = this;
    for (let n = 0; n < this.restList.length; n++) {
      const i = this.restList[n];
      if (ice[i] > 0 || lava[i] > 0) continue;
      const dh = h[i] - base[i];
      if (dh > 0.6 || dh < -0.6) continue;
      if (wild[i] > 0) { wild[i] -= dt; continue; }
      const target = rest[i] - h[i], d = w[i] - target;
      if (target <= 0) continue;
      if (d < 0) w[i] -= Math.max(d, -R.feedPerS * dt) ;
      else if (d > 0.05) w[i] -= Math.min(d, R.feedPerS * 1.5 * dt + d * 0.8 * dt);
    }
  }
  // Let the water around a disturbance off its leash for a while.
  loosen(x, y, r, sec = 20) {
    this.disc(x, y, r, j => { if (this.rest[j] > 0) this.wild[j] = Math.max(this.wild[j], sec); });
  }

  // ------------------------------------------------------------ water
  stepWater(dt) {
    const { h, w, ice, lava, fl, fr, fu, fd, px, py, vx, vy, tmp } = this;
    for (let i = 0; i < N; i++) tmp[i] = h[i] + ice[i] + lava[i];
    const g = R.gravity * dt, damp = R.waterDamp, cap = R.maxFlux;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x, d = w[i];
        if (d <= 0) { fl[i] = fr[i] = fu[i] = fd[i] = 0; continue; }
        const s = tmp[i] + d, ax = px[i] * dt, ay = py[i] * dt;
        let l = 0, r = 0, u = 0, b = 0, j;
        if (x > 0) { j = i - 1; l = fl[i] * damp + g * (s - tmp[j] - w[j]) - ax; if (l < 0) l = 0; else if (l > cap) l = cap; }
        if (x < W - 1) { j = i + 1; r = fr[i] * damp + g * (s - tmp[j] - w[j]) + ax; if (r < 0) r = 0; else if (r > cap) r = cap; }
        if (y > 0) { j = i - W; u = fu[i] * damp + g * (s - tmp[j] - w[j]) - ay; if (u < 0) u = 0; else if (u > cap) u = cap; }
        if (y < H - 1) { j = i + W; b = fd[i] * damp + g * (s - tmp[j] - w[j]) + ay; if (b < 0) b = 0; else if (b > cap) b = cap; }
        const out = (l + r + u + b) * dt;
        if (out > d) { const k = d / out; l *= k; r *= k; u *= k; b *= k; }
        fl[i] = l; fr[i] = r; fu[i] = u; fd[i] = b;
      }
    }
    let flow = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const inL = x > 0 ? fr[i - 1] : 0, inR = x < W - 1 ? fl[i + 1] : 0;
        const inU = y > 0 ? fd[i - W] : 0, inD = y < H - 1 ? fu[i + W] : 0;
        const inn = inL + inR + inU + inD, out = fl[i] + fr[i] + fu[i] + fd[i];
        if (inn === 0 && out === 0) { vx[i] = vy[i] = 0; continue; }
        const d0 = w[i];
        let d = d0 + (inn - out) * dt;
        if (d < 0) d = 0;
        w[i] = d;
        const avg = (d0 + d) * 0.5 + 0.08;
        let ux = 0.5 * (inL - fl[i] + fr[i] - inR) / avg, uy = 0.5 * (inU - fu[i] + fd[i] - inD) / avg;
        if (ux > 20) ux = 20; else if (ux < -20) ux = -20;
        if (uy > 20) uy = 20; else if (uy < -20) uy = -20;
        vx[i] = ux; vy[i] = uy;
        flow += out;
        if (inn > 0 && d0 < 0.02) {
          // Fresh inflow carries its owner along.
          if (this.own[i] < 0) this.own[i] = inL > 0 ? this.own[i - 1] : inR > 0 ? this.own[i + 1] : inU > 0 ? this.own[i - W] : this.own[i + W];
        }
      }
    }
    this.stats.flow = flow;
    // Rivers and floods leave over the lip of the world.
    if (this.drain) {
      const k = 1 - this.drain;
      for (let x = 0; x < W; x++) { w[x] *= k; w[(H - 1) * W + x] *= k; }
      for (let y = 1; y < H - 1; y++) { w[y * W] *= k; w[y * W + W - 1] *= k; }
    }
  }

  // ------------------------------------------------------------ lava
  stepLava() {
    const { h, lava, ice, t, own } = this;
    let total = 0;
    const fwd = this.tick & 1;
    for (let n = 0; n < N; n++) {
      const i = fwd ? n : N - 1 - n;
      const L = lava[i];
      if (L <= 0) continue;
      total += L;
      const x = i % W;
      const s = h[i] + ice[i] + L;
      // Hotter lava runs faster.
      const k = R.lavaFlow * clamp((t[i] - R.solidDeg + 100) / 500, 0.2, 1.3);
      for (let q = 0; q < 4; q++) {
        const dir = (q + n) & 3;
        let j;
        if (dir === 0) { if (x === 0) continue; j = i - 1; }
        else if (dir === 1) { if (x === W - 1) continue; j = i + 1; }
        else if (dir === 2) { if (i < W) continue; j = i - W; }
        else { if (i >= N - W) continue; j = i + W; }
        const diff = s - (h[j] + ice[j] + lava[j]) - R.lavaYield;
        if (diff <= 0) continue;
        let mv = diff * k * 0.5;
        if (mv > lava[i] * 0.3) mv = lava[i] * 0.3;
        const lj = lava[j];
        if (mv <= 0 || (lj <= 0 && (mv < 0.004 || L < 0.08))) continue;
        // Fresh fronts keep most of their heat; thick flows stay molten longest.
        t[j] = lj > 0 ? (t[j] * lj + t[i] * mv) / (lj + mv) : Math.max(t[j], t[i] - 15);
        if (lj <= 0) { this.preLava(j); own[j] = own[i]; }
        lava[i] -= mv; lava[j] += mv;
      }
      if (lava[i] < 0.01 && !this.vent[i]) { h[i] += lava[i]; lava[i] = 0; t[i] = 400; }
    }
    this.stats.lava = total;
  }
  preLava(j) {
    if (this.veg[j] > 0.05) this.smoke[this.ai(j)] += this.veg[j] * 0.05;
    this.moist[j] = 0;
  }

  addSteam(i, amt) {
    const a = this.ai(i);
    this.steam[a] += amt * R.steamYield;
  }

  // ------------------------------------------------------------ heat & phase
  stepHeat(par, dt) {
    const { h, w, ice, lava, t, moist, veg, fire, snow, mat, px, py } = this;
    let burning = 0, waterSum = 0, iceSum = 0;
    for (let y = par; y < H; y += 2) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        px[i] *= 0.8; py[i] *= 0.8;
        let T = t[i];
        const amb = this.amb(i);
        let d = w[i], L = lava[i], I = ice[i];
        const m = mat[i];

        // conduction
        let cond = 0;
        const c0 = T > 400 ? 400 : T;
        if (x > 0) cond += (t[i - 1] > 400 ? 400 : t[i - 1]) - c0;
        if (x < W - 1) cond += (t[i + 1] > 400 ? 400 : t[i + 1]) - c0;
        if (y > 0) cond += (t[i - W] > 400 ? 400 : t[i - W]) - c0;
        if (y < H - 1) cond += (t[i + W] > 400 ? 400 : t[i + W]) - c0;

        if (L > 0) {
          // ---- lava
          if (I > 0 || snow[i] > 0) {
            const melt = Math.min(I, 3 * dt);
            ice[i] = I - melt; this.addSteam(i, melt + snow[i] * 0.2); snow[i] = 0;
            if (melt > 0) { this.react('shatter', melt * 2, i); T -= melt * 300; }
            I = ice[i];
          }
          veg[i] = 0; fire[i] = Math.max(0, fire[i] - dt); moist[i] = 0;
          // heat neighbours so forests beside a flow catch
          this.warm(i, 900 * dt * 0.25);
          if (d > 0.01) {
            // quench: water flashes to steam, lava sets as obsidian
            const q = Math.min(L, d * 1.5 + 0.02, R.quenchPerS * dt * (0.4 + d));
            const used = Math.min(d, q * 0.7);
            w[i] = d - used; lava[i] = L -= q; h[i] += q; mat[i] = M.OBSIDIAN; this.vent[i] = 0;
            this.addSteam(i, used + 0.01);
            this.react('obsidian', q, i); this.react('steam', used, i);
            if (L <= 0.001) { lava[i] = 0; t[i] = 90; continue; }
            T -= q * 250;
          } else {
            // water beside lava crusts its edge
            let side = 0;
            if (x > 0) side += w[i - 1]; if (x < W - 1) side += w[i + 1];
            if (y > 0) side += w[i - W]; if (y < H - 1) side += w[i + W];
            if (side > 0.3) {
              const q = Math.min(L, 0.5 * dt);
              lava[i] = L -= q; h[i] += q; mat[i] = M.OBSIDIAN;
              this.addSteam(i, q * 0.4); this.react('obsidian', q, i);
              T -= q * 200;
            }
          }
          if (this.vent[i] && d <= 0.01) { T += (R.lavaDeg - T) * 0.2; if (T < R.solidDeg + 50 && this.own[i] < 0) T = R.lavaDeg; }
          else T -= R.lavaCoolPerS * dt * (0.7 + 0.5 / (L + 0.3)) * (amb < 5 ? 1.3 : 1);
          if (T < R.solidDeg || L < 0.004) {
            h[i] += L; lava[i] = 0;
            if (m !== M.OBSIDIAN || L > 0.1) { if (!this.lock[i]) mat[i] = M.BASALT; }
            if (L >= 0.02) this.react('basalt', L, i);
            T = Math.min(T, 420);
          }
          t[i] = T;
          continue;
        }

        const mass = 1 + d * R.waterMass + I * 1.5;
        T += cond * R.conduct * dt * 0.25 / mass * 2;

        // ---- fire
        let F = fire[i];
        if (F > 0) {
          burning++;
          if (d > 0.06) {
            const used = Math.min(d, 0.05 * F + 0.01);
            w[i] = d -= used; this.addSteam(i, used); this.react('steam', used, i);
            fire[i] = F = 0; T = Math.min(T, 80);
          } else {
            const a = this.ai(i);
            const wu = this.wu[a], wv = this.wv[a];
            const gust = len(wu, wv);
            F = Math.min(1.3, F + dt * (1.2 + gust * 0.05));
            if (gust > 17 && veg[i] < 0.5) F -= dt * 2.5; // a hurricane snuffs grass fires
            const fuel = veg[i];
            const burn = R.burnPerS * dt * (0.6 + F * 0.6) * (fuel > 0.5 ? 0.75 : 1.5);
            veg[i] = Math.max(0, fuel - burn);
            T += (R.fireHeat - T) * Math.min(1, dt * 4);
            moist[i] = Math.max(0, moist[i] - dt * 0.5);
            this.smoke[a] += dt * 0.05 * F * (0.4 + fuel);
            this.scorch[i] = Math.min(1, this.scorch[i] + dt * 0.5);
            const pw = R.spreadK * F * dt;
            for (let q = 0; q < 8; q++) {
              const ox = OX[q], oy = OY[q], nx = x + ox, ny = y + oy;
              if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
              const j = ny * W + nx;
              if (veg[j] <= 0.03 || fire[j] > 0) { if (t[j] < 200 && w[j] <= 0) t[j] += pw * 0.1; else if (ice[j] > 0 || snow[j] > 0) t[j] += pw * 0.15; continue; }
              const inv = q < 4 ? 1 : 0.7071;
              let k = 1 + (wu * ox + wv * oy) * inv * R.windSpread * 0.35;
              const sl = h[j] - h[i];
              k += clamp(sl, -1, 1.5) * R.uphillSpread;
              if (k < 0.08) k = 0.08;
              t[j] += pw * k * inv * (0.6 + this.rng.next() * 0.8) / (1 + moist[j] * R.wetResist * 2);
              if (this.own[j] < 0 || t[j] > R.igniteDeg) this.own[j] = this.own[i];
            }
            if (this.embers.length < R.maxEmbers && this.rng.next() < R.emberPerS * dt * (1 + gust * 0.8) * (fuel + 0.3)) {
              this.embers.push({ x: x + 0.5, y: y + 0.5, z: h[i] + 1, life: 1.5 + this.rng.next() * 2.5, o: this.own[i] });
            }
            if (veg[i] <= 0.01 || F <= 0.05) {
              F = 0;
              if (veg[i] <= 0.01 && (m === M.SOIL)) { mat[i] = M.ASH; }
              veg[i] = 0;
            }
            fire[i] = F > 0 ? F : 0;
          }
        }

        // ---- relax to ambient
        if (F <= 0) {
          const diffT = amb - T;
          let k = R.relaxPerS * dt / (d > 0.3 ? 2.5 : 1);
          if (T > 150) k *= 0.8;
          // strong wind strips heat
          T += diffT * k + (diffT > 0 ? 1 : -1) * Math.min(diffT < 0 ? -diffT : diffT, dt * (T > 120 ? 12 : 0.6));
        }

        // ---- water phases
        if (d > 0) {
          if (T < R.freezeDeg) {
            // Natural cold creeps; the deep cold of bending freezes hard and fast.
            const rate = T > -14 ? 0.04 + (-T) * 0.006 : R.freezePerS * clamp(-T / 25, 0.6, 2.5);
            const fz = Math.min(d, rate * dt);
            w[i] = d -= fz; ice[i] = I += fz;
            T = Math.min(R.freezeDeg + 0.5, T + fz * 6);
            if (fz > 0.004) this.react('ice', fz, i);
          } else if (T > R.boilDeg) {
            const b = Math.min(d, (T - R.boilDeg) * R.boilPerS * dt + 0.002);
            w[i] = d -= b; T -= b * 500 / (1 + d);
            if (T < R.boilDeg - 5) T = R.boilDeg - 5;
            this.addSteam(i, b); this.react('steam', b, i);
          }
          if (d < R.dryDepth && this.vx[i] === 0) { if (ABSORB[m] > 0) moist[i] = Math.min(1, moist[i] + d * 4); w[i] = d = 0; }
          waterSum += d;
        }
        if (I > 0) {
          if (T > R.freezeDeg + 1) {
            // Mild air thaws slowly. Real heat cuts through, and rotten ice gives way at once.
            let melt = Math.min(I, (T > 40 ? (T - 20) * R.meltIcePerS * 2.5 : T * R.meltIcePerS * 0.12) * dt);
            if (T > 40 && d > 0.5 && I > 0) melt = Math.min(I, melt + I * 1.5 * dt + 0.05);
            ice[i] = I -= melt; w[i] = d += melt;
            T -= melt * (T > 40 ? 8 : 25); if (T < 0) T = 0;
            if (melt > 0.01) this.react('thaw', melt, i);
            if (I < 0.002) { w[i] += I; ice[i] = I = 0; }
          }
          iceSum += I;
        }
        if (snow[i] > 0) {
          if (T > 3) {
            const melt = Math.min(snow[i], (T * 0.01 + 0.02) * dt);
            snow[i] -= melt; moist[i] = Math.min(1, moist[i] + melt * 0.5);
            if (ABSORB[m] === 0 || moist[i] > 0.9) w[i] += melt * 0.15;
            if (T > 150) { this.addSteam(i, snow[i] * 0.1); snow[i] = 0; }
          } else if (d > 0.3) snow[i] = Math.max(0, snow[i] - dt);
        }

        // ---- ignition and firing
        if (F <= 0 && veg[i] > 0.04 && d < 0.05 && I <= 0) {
          const ig = R.igniteDeg + moist[i] * 250 - (veg[i] < 0.4 ? 30 : 0);
          if (T > ig) {
            fire[i] = 0.35; snow[i] = 0;
            this.react('wildfire', 0.5 + veg[i], i);
          }
        }
        if (T > R.bakeDeg && d <= 0.05 && !this.lock[i]) {
          if ((m === M.SOIL || m === M.ASH) && moist[i] > 0.4) {
            // wet earth bakes hard
            this.addSteam(i, 0.01);
            moist[i] -= dt * 1.5;
            if (moist[i] <= 0.45) { mat[i] = M.BRICK; moist[i] = 0; veg[i] = 0; fire[i] = 0; this.react('clay', 1, i); }
          } else if (m === M.SAND && T > R.glassDeg) {
            mat[i] = M.GLASS; veg[i] = 0; this.react('glass', 1, i);
          } else if (T > R.meltDeg) {
            const melt = Math.min(0.5, 0.25 + (T - R.meltDeg) * 0.002) ;
            if (h[i] > R.minH + 0.5) {
              h[i] -= melt * 0.6; lava[i] += melt; veg[i] = 0; fire[i] = 0; moist[i] = 0; snow[i] = 0;
              T = Math.max(T, R.lavaDeg - 220);
              this.react('lava', melt, i);
            }
          }
        }
        t[i] = T;
      }
    }
    this.stats.burning = burning * 2; this.stats.water = waterSum * 2; this.stats.ice = iceSum * 2;
  }

  warm(i, amt) {
    const t = this.t, x = i % W;
    if (x > 0 && this.lava[i - 1] <= 0 && t[i - 1] < 500) t[i - 1] += this.w[i - 1] > 0.2 ? amt * 0.1 : amt;
    if (x < W - 1 && this.lava[i + 1] <= 0 && t[i + 1] < 500) t[i + 1] += this.w[i + 1] > 0.2 ? amt * 0.1 : amt;
    if (i >= W && this.lava[i - W] <= 0 && t[i - W] < 500) t[i - W] += this.w[i - W] > 0.2 ? amt * 0.1 : amt;
    if (i < N - W && this.lava[i + W] <= 0 && t[i + W] < 500) t[i + W] += this.w[i + W] > 0.2 ? amt * 0.1 : amt;
  }

  // ------------------------------------------------------------ soil, erosion, growth
  stepGround(par2, dt, par) {
    if (par) return;
    const { h, w, ice, lava, t, moist, veg, fire, mat, sed, vx, vy, lock } = this;
    for (let y = par2; y < H; y += 2) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (y === 0 || y === H - 1) continue;
        const m = mat[i], d = w[i];
        // moisture
        const ab = ABSORB[m];
        if (ab > 0) {
          const was = moist[i];
          if (d > 0.01) {
            const soak = Math.min(d, R.soakPerS * dt * ab * 2);
            if (was < 1) { moist[i] = Math.min(1, was + R.wetPerS * dt * ab * (0.3 + d)); if (d < 0.4) w[i] = d - soak; }
          } else {
            let nb = 0;
            if (w[i - 1] > 0.1 || w[i + 1] > 0.1 || w[i - W] > 0.1 || w[i + W] > 0.1) nb = 1;
            if (nb && was < 0.55) moist[i] = was + 0.05 * dt * 4;
            else {
              const avg = (moist[i - 1] + moist[i + 1] + moist[i - W] + moist[i + W]) * 0.25;
              let mv = was + (avg - was) * 0.04;
              mv -= R.dryPerS * dt * (t[i] > 60 ? 1 + (t[i] - 60) * 0.05 : 1) * (was > Math.max(0.3, this.moist0[i]) ? 1 : was > this.moist0[i] ? 0.3 : 0);
              moist[i] = mv < 0 ? 0 : mv;
            }
          }
          if (was <= R.mudAt && moist[i] > R.mudAt && m !== M.SAND && d < 0.5 && this.own[i] >= 0) this.react('mud', 1, i);
        } else if (moist[i] > 0) moist[i] = Math.max(0, moist[i] - dt * 0.2);

        // Stray water outside its bed slowly seeps away; deep floods linger.
        if (d > 0 && this.rest[i] === 0) w[i] = Math.max(0, w[i] - (d < 0.3 ? R.seepPerS * (ab ? 2 : 1) : R.seepPerS * 0.5) * dt - (d < 0.05 ? R.evapPerS * dt * 2 : 0));

        // erosion and sediment
        if (!lock[i] && ice[i] <= 0 && lava[i] <= 0) {
          if (d > 0.05) {
            const sp = Math.abs(vx[i]) + Math.abs(vy[i]);
            const cap = R.erodeCap * sp * Math.min(1, d * 2);
            if (sp > R.minErodeSpeed && sed[i] < cap && ERODE[m] > 0.1 && h[i] > this.base[i] - 2 && h[i] > R.minH + 0.2 && this.own[i] >= 0) {
              const e = Math.min(cap - sed[i], R.erodeK * ERODE[m] * (sp - R.minErodeSpeed) * dt * (1.2 - veg[i]));
              if (e > 0) { h[i] -= e; sed[i] += e; if (veg[i] > 0) veg[i] = Math.max(0, veg[i] - e * 8); if (e > 0.004) this.react('erosion', e, i); }
            } else if (sed[i] > cap) {
              const dep = (sed[i] - cap) * R.depositK * 2;
              h[i] += dep; sed[i] -= dep;
            }
            if (sed[i] > 0.0005) {
              const j = Math.abs(vx[i]) > Math.abs(vy[i]) ? (vx[i] > 0 ? i + 1 : i - 1) : (vy[i] > 0 ? i + W : i - W);
              const mv = sed[i] * Math.min(0.5, sp * dt * 0.5);
              sed[i] -= mv; sed[j] += mv;
            }
          } else if (sed[i] > 0) { h[i] += sed[i]; sed[i] = 0; }

          // slumping
          const moved = h[i] - this.base[i];
          const muddy = moist[i] > R.mudAt && (m === M.SOIL || m === M.ASH) && d < 0.3;
          // Authored slopes stand until something disturbs them.
          const B_ = this.base, off = q => { const e = h[q] - B_[q]; return e > 0.3 || e < -0.3; };
          if (moved > 0.3 || moved < -0.3 || (muddy && this.own[i] >= 0 && this.moist0[i] < R.mudAt) || off(i - 1) || off(i + 1) || off(i - W) || off(i + W)) {
          const talus = muddy ? (moved > 0.3 ? R.talusMud : 1.0) : Math.max(TALUS[m], m === M.ROCK ? 7 : 0);
            let j = i - 1;
            if (h[i + 1] < h[j]) j = i + 1;
            if (h[i - W] < h[j]) j = i - W;
            if (h[i + W] < h[j]) j = i + W;
            const diff = h[i] - h[j] - talus;
            if (diff > 0 && !lock[j]) {
              if (B_[i] - B_[j] < h[i] - h[j] - 0.25 || (muddy && moved <= 0.3 && !off(j))) {
                const mv = Math.min(0.4, diff * R.slumpK * (muddy ? 1.5 : 1));
                h[i] -= mv; h[j] += mv;
                if (mv > 0.03) {
                  this.react(muddy ? 'mudslide' : 'landslide', mv, i);
                  veg[i] *= 0.8; veg[j] *= 0.8;
                  if (muddy) { moist[j] = Math.max(moist[j], moist[i] * 0.95); if (isSoft(mat[j])) mat[j] = M.SOIL; }
                  this.markSlide(j, mv);
                }
              }
            }
          }
        }

        // growth and decay
        if (fire[i] <= 0) {
          if (this.scorch[i] > 0 && m !== M.ASH) this.scorch[i] = Math.max(0, this.scorch[i] - dt * 0.01);
          const fert = FERTILE[m];
          if (d > 1.2 && veg[i] > 0) veg[i] = Math.max(0, veg[i] - dt * 0.05);
          else if (fert > 0 && this.regrow > 0 && t[i] > 4 && t[i] < 45 && d < 0.2 && ice[i] <= 0 && !lock[i]) {
            if (m === M.ASH) {
              if (moist[i] > 0.35) {
                veg[i] += R.regrowPerS * fert * dt * 3 * this.regrow;
                this.react('bloom', dt * 0.1, i);
                if (veg[i] > 0.25) { mat[i] = M.SOIL; this.scorch[i] = 0.2; }
              }
            } else if (moist[i] > 0.3 && veg[i] < 0.45 && !this.road[i] && this.own[i] >= 0) {
              const nbv = Math.max(veg[i - 1], veg[i + 1], veg[i - W], veg[i + W]);
              if (nbv > 0.15 || moist[i] > 0.45) {
                if (moist[i] < R.mudAt + 0.2) { veg[i] += R.regrowPerS * dt * this.regrow * (moist[i] > 0.45 ? 1.5 : 0.5); if (veg[i] < 0.2 && moist[i] > 0.45) this.react('bloom', dt * 0.05, i); }
              }
            }
          }
        }
      }
    }
  }
  markSlide(j, mv) {
    this.slide[j] = Math.min(2, this.slide[j] + mv * 4);
  }

  // ------------------------------------------------------------ atmosphere
  advect(f, dt, fade) {
    const b = this.abuf, { wu, wv } = this;
    for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
      const i = y * AW + x;
      let sx = x - wu[i] * dt / AD, sy = y - wv[i] * dt / AD;
      sx = sx < 0 ? 0 : sx > AW - 1.001 ? AW - 1.001 : sx;
      sy = sy < 0 ? 0 : sy > AH - 1.001 ? AH - 1.001 : sy;
      const ix = sx | 0, iy = sy | 0, fx = sx - ix, fy = sy - iy, k = iy * AW + ix;
      const v = (f[k] * (1 - fx) + f[k + 1] * fx) * (1 - fy) + (f[k + AW] * (1 - fx) + f[k + AW + 1] * fx) * fy;
      b[i] = v * fade;
    }
    // a little diffusion keeps plumes soft
    for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
      const i = y * AW + x;
      const l = x > 0 ? b[i - 1] : b[i], r = x < AW - 1 ? b[i + 1] : b[i], u = y > 0 ? b[i - AW] : b[i], d = y < AH - 1 ? b[i + AW] : b[i];
      const v = b[i] * 0.8 + (l + r + u + d) * 0.05;
      f[i] = v < 1e-4 ? 0 : v;
    }
  }

  stepAir() {
    const dt = DT, { wu, wv, steam, smoke, cloud, dust, charge } = this;
    const k = R.windRelaxPerS * dt;
    for (let i = 0; i < AN; i++) { wu[i] += (this.windU - wu[i]) * k; wv[i] += (this.windV - wv[i]) * k; }
    // spread gusts a little so they travel
    if ((this.tick & 1) === 0) { this.advect(wu, dt * 2, 1); this.advect(wv, dt * 2, 1); }
    this.advect(steam, dt, 0.995);
    this.advect(smoke, dt, 1 - R.smokeFadePerS * dt);
    this.advect(cloud, dt, 1 - R.cloudFadePerS * dt);
    this.advect(dust, dt, 1 - 0.5 * dt);
    let st = 0, rainSum = 0, best = -1, bestC = 0;
    for (let a = 0; a < AN; a++) {
      let s = steam[a];
      if (s > 12) s = steam[a] = 12;
      if (s > 0) {
        const c = s * R.steamToCloudPerS * dt;
        steam[a] = s - c; cloud[a] += c * 0.8; st += s;
      }
      if (smoke[a] > 6) smoke[a] = 6;
      let c = cloud[a];
      if (c > 6) c = cloud[a] = 6;
      const ax = (a % AW) * AD, ay = ((a / AW) | 0) * AD;
      const ci = (ay + 2) * W + ax + 2;
      // gales drive surface water and strip spray
      const gu = wu[a] - this.windU, gv = wv[a] - this.windV, g2 = gu * gu + gv * gv;
      if (g2 > 16) {
        for (let y = ay; y < ay + AD; y++) for (let x = ax; x < ax + AD; x++) {
          const i = y * W + x;
          if (this.w[i] > 0.05) { this.px[i] += gu * 0.12; this.py[i] += gv * 0.12; }
          else if (g2 > 100 && this.mat[i] === M.SAND && ((this.tick + i) & 7) === 0) dust[a] += 0.01;
          if (g2 > 150 && this.t[i] > 60 && this.lava[i] <= 0 && this.fire[i] <= 0) this.t[i] -= 4;
        }
      }
      if (c > R.cloudRainAt) {
        const fall = (c - R.cloudRainAt * 0.7) * R.rainPerS * dt;
        cloud[a] = c - fall; rainSum += fall;
        const per = fall / R.steamYield / (AD * AD) * 1.6;
        const cold = this.amb(ci) < 2 || this.t[ci] < -2;
        for (let y = ay; y < ay + AD; y++) for (let x = ax; x < ax + AD; x++) {
          const i = y * W + x;
          if (cold || this.t[i] < -5) {
            if (this.lava[i] <= 0 && this.w[i] < 0.2) this.snow[i] = Math.min(1.5, this.snow[i] + per * 12);
          } else {
            if (ABSORB[this.mat[i]] > 0 && this.moist[i] < 0.8 && this.w[i] < 0.05) this.moist[i] = Math.min(1, this.moist[i] + per * (this.mat[i] === M.ASH ? 14 : 6));
            else this.w[i] += per;
            if (this.lava[i] > 0) this.w[i] += per;
          }
          if (this.fire[i] > 0) { this.fire[i] = Math.max(0, this.fire[i] - fall * 6 - 0.01); if (this.fire[i] < 0.1) { this.fire[i] = 0; this.t[i] = 60; } }
          else if (this.t[i] > 50 && this.lava[i] <= 0) this.t[i] -= (this.t[i] - 50) * 0.05;
        }
        this.react(cold ? 'snow' : 'rain', fall, ci);
        smoke[a] *= 0.97;
      }
      // charge builds in towering cloud, faster over heat
      if (c > R.chargeAt) charge[a] += (c - R.chargeAt + 0.3) * dt * (this.t[ci] > 150 || smoke[a] > 0.5 ? 2 : 1);
      else charge[a] = Math.max(0, charge[a] - dt * 0.2);
      if (charge[a] > bestC) { bestC = charge[a]; best = a; }
    }
    this.stats.steam = st; this.stats.rain = rainSum;
    this.boltT -= dt;
    if (best >= 0 && bestC > 2.2 && this.boltT <= 0) {
      this.boltT = R.boltGapS * (0.6 + this.rng.next());
      const ax = (best % AW) * AD, ay = ((best / AW) | 0) * AD;
      // find the highest point nearby
      let bi = (ay + 2) * W + ax + 2, bh = -1;
      for (let n = 0; n < 10; n++) {
        const i = idx(ax + 2 + this.rng.range(-6, 6), ay + 2 + this.rng.range(-6, 6));
        const s = this.surf(i) + this.veg[i] * 3;
        if (s > bh) { bh = s; bi = i; }
      }
      for (let a = 0; a < AN; a++) charge[a] *= 0.4;
      this.strike(bi % W, (bi / W) | 0, this.own[bi]);
    }
    if ((this.tick & 3) === 0) for (let i = 0; i < N; i++) if (this.slide[i] > 0) this.slide[i] = Math.max(0, this.slide[i] - 0.15);
  }

  strike(x, y, o = -1) {
    const i = idx(x, y);
    this.disc(x, y, 2.5, (j, f) => {
      if (this.lava[j] > 0) return;
      this.t[j] += (this.w[j] > 0.2 ? 60 : 500) * f;
      this.own[j] = o;
      if (this.mat[j] === M.SAND && f > 0.5 && !this.lock[j]) { this.mat[j] = M.GLASS; this.react('glass', 1, j); }
    });
    this.react('lightning', 1, i);
    this.emit({ k: 'bolt', x, y, o });
    this.impacts.push({ x, y, r: 4, dmg: 45, kind: 'bolt', o });
  }

  // ------------------------------------------------------------ vortices & bodies
  addVortex(x, y, o, power = 1) {
    const mine = this.vortices.filter(v => v.o === o);
    if (mine.length >= 2) mine[0].life = Math.min(mine[0].life, 0.3);
    if (this.vortices.length > 8) this.vortices.shift();
    const v = { id: ++this.vid, x, y, tx: x, ty: y, life: 6, max: 6, o, power, fire: 0, water: 0, dust: 0, steam: 0, frost: 0, wet: 0, kind: 0, held: 0 };
    this.vortices.push(v);
    return v;
  }
  stepVortices() {
    const dt = DT;
    for (let n = this.vortices.length - 1; n >= 0; n--) {
      const v = this.vortices[n];
      v.life -= dt;
      if (v.life <= 0) {
        // drop whatever it carried
        if (v.water > 0.5) this.disc(v.x, v.y, 4, (j, f) => { this.w[j] += v.water * 0.06 * f; this.own[j] = v.o; });
        this.vortices.splice(n, 1); continue;
      }
      const a = this.ai(idx(v.x, v.y));
      if (v.held > 0) {
        v.held -= dt;
        const dx = v.tx - v.x, dy = v.ty - v.y, d = len(dx, dy), sp = Math.min(d, 16 * dt);
        if (d > 0.01) { v.x += dx / d * sp; v.y += dy / d * sp; }
      } else {
        v.x = clamp(v.x + (this.wu[a] * 0.5 + dsin(this.tick * 0.05 + v.id) * 1.5) * dt, 3, W - 4);
        v.y = clamp(v.y + (this.wv[a] * 0.5 + dcos(this.tick * 0.04 + v.id * 2) * 1.5) * dt, 3, H - 4);
      }
      const rad = 6.5 * v.power;
      // stir the air
      for (let q = 0; q < AN; q++) {
        const cx = (q % AW) * AD + 2 - v.x, cy = ((q / AW) | 0) * AD + 2 - v.y, d = len(cx, cy);
        if (d > rad * 2 || d < 0.01) continue;
        const f = (1 - d / (rad * 2)) * 22 * v.power;
        const tu = (-cy / d - cx / d * 0.6) * f, tv = (cx / d - cy / d * 0.6) * f;
        this.wu[q] += (tu - this.wu[q]) * 0.3; this.wv[q] += (tv - this.wv[q]) * 0.3;
      }
      v.steam += this.steam[a] * dt * 0.8; this.steam[a] *= 0.97;
      let gotF = 0, gotW = 0, gotD = 0, gotI = 0;
      this.disc(v.x, v.y, rad, (j, f, dx, dy) => {
        if (this.fire[j] > 0 || this.lava[j] > 0) gotF += f * (this.lava[j] > 0 ? 0.5 : 1);
        if (this.w[j] > 0.1) {
          gotW += f;
          const take = Math.max(0, Math.min(this.w[j], 0.2 * dt * f, 30 - v.water));
          this.w[j] -= take; v.water += take;
          this.px[j] += (-dy - dx * 0.2) * 0.5; this.py[j] += (dx - dy * 0.2) * 0.5;
        }
        const m = this.mat[j];
        if ((m === M.SAND || m === M.ASH) && this.w[j] < 0.05) gotD += f;
        if (this.snow[j] > 0.1 || this.ice[j] > 0 || this.t[j] < -5) gotI += f;
        // and hand it back out
        if (v.kind === 1) { if (this.lava[j] <= 0 && this.w[j] < 0.1) { this.t[j] += 500 * dt * f; this.own[j] = v.o; } }
        else if (v.kind === 2) {
          if (v.water > 0) { const give = Math.min(v.water, 0.12 * dt * f); v.water -= give; this.w[j] += give; this.own[j] = v.o; }
          if (this.fire[j] > 0) { this.fire[j] = 0; this.t[j] = 50; }
        } else if (v.kind === 4) { if (this.t[j] < 100) this.t[j] += 60 * dt * f; }
        else if (v.kind === 5) { if (this.lava[j] <= 0) { this.t[j] -= 50 * dt * f; this.own[j] = v.o; } }
      });
      v.fire = Math.max(gotF > 1 ? Math.min(10, v.fire + gotF * dt) : v.fire - dt * 1.2, 0);
      v.wet = Math.max(gotW > 2 ? Math.min(10, v.wet + gotW * dt * 0.5) : v.wet - dt * 1.5, 0);
      v.dust = Math.max(gotD > 3 ? Math.min(10, v.dust + gotD * dt * 0.3) : v.dust - dt, 0);
      v.frost = Math.max(gotI > 3 ? Math.min(10, v.frost + gotI * dt * 0.3) : v.frost - dt, 0);
      v.steam = Math.max(0, Math.min(10, v.steam - dt * 0.8));
      // fire and water in one funnel flash to steam
      if ((v.fire > 2 && v.wet > 2) || (v.kind === 4 && gotF > 1 && gotW > 2)) { v.fire *= 0.85; v.wet *= 0.85; v.steam = Math.min(10, v.steam + 12 * dt); }
      let kind = 0, top = 1.5;
      const c = [0, v.fire * 1.5, v.wet, v.dust * 0.8, v.steam, v.frost * 0.9];
      for (let q = 1; q < 6; q++) if (c[q] > top) { top = c[q]; kind = q; }
      if (kind !== v.kind && !v.pin) {
        if (kind && c[v.kind] > 1 && v.kind && c[kind] < c[v.kind] * 1.3) kind = v.kind;
        if (kind !== v.kind && !v.pin) {
          v.kind = kind;
          const name = [null, 'firewhirl', 'waterspout', 'dustdevil', 'steamdevil', 'blizzard'][kind];
          if (name) { const i = idx(v.x, v.y); this.own[i] = v.o; this.react(name, 1, i); this.rxAt[RXI[name]] = i; }
        }
      }
      if (v.kind === 3) this.dust[a] = Math.min(2, this.dust[a] + dt);
    }
  }

  // kind 0 boulder, 1 magma bomb, 2 ice shard
  throwRock(x, y, tx, ty, size, o, kind = 0) {
    if (this.rocks.length >= R.maxRocks) this.rocks.shift();
    tx = clamp(tx, 2, W - 3); ty = clamp(ty, 2, H - 3);
    const d = len(tx - x, ty - y), T = (kind === 1 ? 1.0 : 0.75) + d / 24;
    const z = this.surf(idx(x, y)) + 0.5, tz = this.surf(idx(tx, ty));
    const g = 40;
    this.rocks.push({ x, y, z, vx: (tx - x) / T, vy: (ty - y) / T, vz: (tz - z) / T + 0.5 * g * T, size, o, kind, life: T + 1 });
  }

  stepBodies() {
    const dt = DT;
    for (let n = this.embers.length - 1; n >= 0; n--) {
      const e = this.embers[n];
      const i = idx(e.x, e.y), a = this.ai(i);
      e.x += (this.wu[a] * 0.9 + (this.rng.next() - 0.5) * 3) * dt;
      e.y += (this.wv[a] * 0.9 + (this.rng.next() - 0.5) * 3) * dt;
      e.life -= dt;
      e.z -= dt * (e.life < 1 ? 2.5 : -0.5);
      if (e.x < 1 || e.y < 1 || e.x > W - 2 || e.y > H - 2) { this.embers.splice(n, 1); continue; }
      const j = idx(e.x, e.y);
      if (e.life <= 0 || e.z <= this.surf(j)) {
        if (this.veg[j] > 0.1 && this.w[j] <= 0 && this.fire[j] <= 0 && this.moist[j] < 0.5) { this.t[j] += 160; this.own[j] = e.o; }
        this.embers.splice(n, 1);
      }
    }
    for (let n = this.rocks.length - 1; n >= 0; n--) {
      const r = this.rocks[n];
      r.x += r.vx * dt; r.y += r.vy * dt; r.vz -= 40 * dt; r.z += r.vz * dt; r.life -= dt;
      if (r.x < 1 || r.y < 1 || r.x > W - 2 || r.y > H - 2) { this.rocks.splice(n, 1); continue; }
      const i = idx(r.x, r.y);
      if ((r.vz < 0 && r.z <= this.surf(i)) || r.life <= 0) {
        this.rocks.splice(n, 1);
        const wet = this.w[i] > 0.4;
        this.disc(r.x, r.y, 1.5 + r.size, (j, f) => {
          this.own[j] = r.o;
          if (r.kind === 1) { // magma bomb
            if (this.lava[j] <= 0) this.preLava(j);
            if (this.lock[j]) return; this.lava[j] = Math.max(this.lava[j], Math.min(0.4, this.lava[j] + 0.2 * f * r.size)); this.t[j] = R.lavaDeg;
          } else if (r.kind === 2) { if (this.lava[j] > 0) this.t[j] -= 400 * f; else { this.fire[j] = 0; this.t[j] = Math.max(-70, this.t[j] - 60 * f); if (!this.lock[j]) this.ice[j] = Math.min(1.5, Math.max(this.ice[j], this.ice[j] + 0.3 * f)); } }
          else if (!this.lock[j]) { if (this.h[j] < this.base[j] + 3) this.h[j] = Math.min(R.maxH, this.h[j] + 0.5 * f * r.size); if (f > 0.5) { this.mat[j] = M.ROCK; this.veg[j] = 0; } }
          if (this.ice[j] > 0 && r.kind === 0) { this.w[j] += this.ice[j]; this.ice[j] = 0; }
        });
        this.impacts.push({ x: r.x, y: r.y, r: 2.5 + r.size * 1.5, dmg: 40 * r.size, kind: r.kind === 1 ? 'magma' : r.kind === 2 ? 'shard' : 'rock', o: r.o });
        this.emit({ k: 'impact', x: r.x, y: r.y, s: r.size, wet, kind: r.kind });
      }
    }
    if (this.impacts.length > 40) this.impacts.splice(0, this.impacts.length - 40);
  }

  disc(cx, cy, r, fn) {
    const x0 = Math.max(1, Math.floor(cx - r)), x1 = Math.min(W - 2, Math.ceil(cx + r));
    const y0 = Math.max(1, Math.floor(cy - r)), y1 = Math.min(H - 2, Math.ceil(cy + r));
    const r2 = r * r;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d2 = dx * dx + dy * dy;
      if (d2 < r2) fn(y * W + x, 1 - d2 / r2, dx, dy);
    }
  }

  checksum() {
    let s = 0;
    for (let i = 0; i < N; i += 7) s += this.h[i] * 1.3 + this.w[i] * 2.1 + this.lava[i] * 3.7 + this.veg[i] + this.ice[i];
    return s;
  }
}

const OX = [1, -1, 0, 0, 1, 1, -1, -1], OY = [0, 0, 1, -1, 1, -1, 1, -1];
const RX_T = { steam: 0.25, ice: 0.6, thaw: 0.6, mud: 12, mudslide: 1.5, clay: 4, wildfire: 6, lava: 1.5, obsidian: 0.6, basalt: 3, glass: 4,
  shatter: 0.5, rain: 0.6, snow: 0.4, lightning: 0.5, firewhirl: 0.5, waterspout: 0.5, dustdevil: 0.5, steamdevil: 0.5, landslide: 2.5, bloom: 3, erosion: 1.5, blizzard: 0.5 };
const RX_MIN = RX.map(k => RX_T[k]);

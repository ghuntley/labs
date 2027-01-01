// Pure flight rules. No DOM, no clocks: callers step the world at T.stepSec.
import { T, gravity, launch, clamp, damp } from './tuning.js';
import { Course, xAt, speedAt, gateShift, pestY } from './course.js';

export function makeBird(id = 0, extra = {}) {
  return {
    id, x: 0, y: T.startYU, vy: 0, px: 0, py: T.startYU,
    alive: true, held: false, heldFor: 0, ripping: false, ripT: 0, ripLock: false,
    buffer: -1, lastToot: -9, toots: 0,
    gas: T.gasStart, score: 0, gates: 0, next: 0, streak: 0, bestStreak: 0, dry: 0, styled: false,
    mult: 1, shield: false, inferno: 0, mercy: 0, chain: 0, chainAt: -9,
    taken: new Set(), smashed: new Set(), gassed: new Set(), swatted: new Set(), wrecked: new Set(),
    stats: { toots: 0, beans: 0, snobs: 0, pests: 0, smashes: 0, booms: 0, shaves: 0, perfects: 0, dusts: 0, golds: 0, crashes: 0, rips: 0, infernos: 0 },
    cause: null, deadT: 0, lead: 0, leadKick: 0, immune: 0, wobble: 0, dustClock: 0,
    passMin: Infinity, inGate: -1, landed: false, remote: false,
    ...extra,
  };
}

export class World {
  constructor({ seed = 1, battle = false, biome0 = 0, perBiome, teach = true, course } = {}) {
    this.seed = seed;
    this.battle = battle;
    this.course = course ?? new Course(seed, {
      battle, biome0, perBiome: perBiome ?? (battle ? 10 : T.biomeGates), teach,
      length: battle ? T.heatSec - 1.6 : Infinity,
    });
    this.t = 0;
    this.birds = [];
    this.clouds = [];
    this.events = [];
    this.goldOwner = new Map();
    this.claimGold = null; // live hook: (bird, goldIndex) => void; null = local
    this.frozen = false;
  }

  add(bird) {
    this.birds.push(bird);
    this.place(bird);
    return bird;
  }
  remove(bird) {
    this.birds = this.birds.filter(b => b !== bird);
    this.clouds = this.clouds.filter(c => c.owner !== bird.id);
  }
  byId(id) { return this.birds.find(b => b.id === id); }

  place(b) {
    b.x = b.px = xAt(this.t) + b.lead;
    b.next = this.course.indexAt(b.x - T.gateWidthU / 2);
    const g = this.course.gates[b.next];
    if (g && b.x > g.x + g.w / 2) b.next++;
  }

  emit(type, b, data) {
    this.events.push({ type, b, x: b.x, y: b.y, ...data });
  }

  // ---- input ----
  // ripMode: 'hold' (default), 'double' (double tap) or 'key' (second key only).
  press(b) {
    if (b.ripMode && b.ripMode !== 'hold') {
      if (!b.alive || this.frozen) { if (T.on.tootBuffer) b.buffer = this.t; return; }
      const quick = this.t - (b.tapAt ?? -9) < T.doubleTapSec;
      b.tapAt = this.t;
      if (b.ripMode === 'double' && quick && !b.ripping) { b.tapAt = -9; if (this.burst(b)) return; }
      this.toot(b);
      return;
    }
    if (b.held) return;
    b.held = true;
    b.heldFor = 0;
    b.ripLock = false;
    if (!b.alive || this.frozen) {
      if (T.on.tootBuffer) b.buffer = this.t;
      return;
    }
    this.toot(b);
  }
  // A fixed-length rip for players who would rather not hold.
  burst(b) {
    if (!b.alive || this.frozen || b.ripping) return false;
    if (b.gas < T.ripMinGas && b.inferno <= 0) { this.emit('empty', b); return false; }
    this.startRip(b);
    b.autoRip = T.autoRipSec;
    return true;
  }
  release(b) {
    b.held = false;
    b.heldFor = 0;
    if (b.ripping && b.ripT >= T.ripMinSec && !(b.autoRip > 0)) this.stopRip(b);
  }
  clearInput(b) {
    b.held = false;
    b.heldFor = 0;
    if (b.ripping) this.stopRip(b);
    b.buffer = -1;
  }

  // Where a lit rip carries the bird: into brittle walls, else down the lane.
  ripAimY(g) { return g.plug ? (g.plug.y0 + g.plug.y1) / 2 : g.cy; }
  ripAim(b) {
    const gs = this.course.gates;
    const g = gs[this.course.indexAt(b.x - T.hurtRadiusU)];
    if (!g || g.x - b.x > T.ripLookU) return null;
    const s = gateShift(g, this.t + 0.1);
    if (g.plug && (!b.smashed.has(g.i) || b.ramGate === g.i)) {
      b.ramGate = g.i;
      const half = (g.plug.y1 - g.plug.y0) / 2;
      return clamp((g.plug.y0 + g.plug.y1) / 2 + s, g.top + s + Math.min(half, 60), g.bottom + s - Math.min(half, 60));
    }
    const lo = g.top + s + 50, hi = g.bottom + s - 50;
    return lo > hi ? (lo + hi) / 2 : clamp(b.ripY, lo, hi);
  }

  toot(b) {
    if (b.ripping && b.autoRip > 0) return;
    if (b.ripping) {
      // A fresh press during the committed tail of a rip cuts straight to a toot.
      this.stopRip(b);
    }
    if (this.t - b.lastToot < T.minTootGapSec) { b.buffer = this.t; return; }
    b.buffer = -1;
    b.vy = -launch();
    b.lastToot = this.t;
    b.toots++;
    b.stats.toots++;
    this.emit('toot', b, { n: b.toots });
    this.puff(b, b.x - 18, b.y + T.puffDropU, T.puffReachU, false);
  }

  startRip(b) {
    b.ripping = true;
    b.ripT = 0;
    b.ripY = b.y - 10;
    b.ramGate = -1;
    b.dustClock = 0;
    b.stats.rips++;
    this.emit('ripStart', b);
    if (this.battle) this.cloud(b, 34, -12, T.blastRadiusU);
  }
  stopRip(b, empty = false) {
    b.ripping = false;
    b.autoRip = 0;
    if (empty) b.ripLock = true;
    this.emit('ripEnd', b, { len: b.ripT, empty });
    b.ripT = 0;
  }

  // ---- scoring ----
  award(b, base, style, type, data) {
    if (style) {
      b.streak++;
      b.styled = true;
      b.bestStreak = Math.max(b.bestStreak, b.streak);
      const m = Math.min(T.maxMult, 1 + Math.floor(b.streak / T.streakPerMult));
      if (m > b.mult) { b.mult = m; this.emit('mult', b, { mult: m }); }
    }
    const pts = style === 'flat' ? base : base * b.mult;
    b.score = Math.min(T.maxScore, b.score + pts);
    if (type) this.emit(type, b, { pts, ...data });
    return pts;
  }
  feed(b, n) { b.gas = Math.min(T.gasMax, b.gas + n); }

  // ---- stink ----
  nearGates(x, fn) {
    const gs = this.course.gates;
    for (let i = Math.max(0, this.course.indexAt(x) - 1); i < gs.length && gs[i].x < x + 400; i++) fn(gs[i]);
  }

  puff(b, cx, cy, reach, strong) {
    const t = this.t;
    this.nearGates(b.x, g => {
      const s = gateShift(g, t);
      if (g.snob && !b.gassed.has(g.i)) {
        const sx = g.snob.x, sy = g.snob.y + s;
        // Exhaust mostly travels down and back.
        const dx = sx - cx, dy = sy - cy;
        const lim = strong ? reach + 40 : reach;
        if ((strong || (dy > -30 && dx < 50)) && dx * dx + dy * dy < lim * lim) this.gasSnob(b, g, sx, sy);
      }
      if (g.fuse && !b.smashed.has(g.i)) {
        const dx = g.fuse.x - cx, dy = g.fuse.y - cy;
        const lim = strong ? reach + 60 : reach + 12;
        if (dx * dx + dy * dy < lim * lim) this.boom(b, g);
      }
    });
    for (const p of this.pestsNear(b.x)) {
      if (b.swatted.has(p.id)) continue;
      const py = pestY(p, t), dx = p.x - cx, dy = py - cy;
      const lim = strong ? reach + 20 : reach + 45;
      if ((strong || dy > -40) && dx * dx + dy * dy < lim * lim) this.swat(b, p, py);
    }
  }

  pestsNear(x) {
    const ps = this.course.pests, out = [];
    // Pests are generated in x order.
    let lo = 0, hi = ps.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (ps[m].x < x - 300) lo = m + 1; else hi = m; }
    for (let i = lo; i < ps.length && ps[i].x < x + 300; i++) out.push(ps[i]);
    return out;
  }

  gasSnob(b, g, x, y) {
    b.gassed.add(g.i);
    b.stats.snobs++;
    this.feed(b, T.gasPerSnob);
    this.award(b, T.ptsSnob, true, 'snob', { g, x, y });
  }
  swat(b, p, y) {
    b.swatted.add(p.id);
    b.stats.pests++;
    this.award(b, T.ptsPest, true, 'swat', { p, x: p.x, y });
  }
  smash(b, g) {
    if (b.smashed.has(g.i)) return;
    b.smashed.add(g.i);
    b.stats.smashes++;
    this.award(b, T.ptsSmash, true, 'smash', { g, x: g.x + g.w / 2, y: (g.plug.y0 + g.plug.y1) / 2 });
  }
  boom(b, g) {
    b.smashed.add(g.i);
    b.stats.booms++;
    b.stats.smashes++;
    this.award(b, T.ptsBoom, true, 'boom', { g, x: g.x + g.w / 2, y: (g.plug.y0 + g.plug.y1) / 2 });
    for (const p of this.pestsNear(g.x)) if (!b.swatted.has(p.id)) this.swat(b, p, pestY(p, this.t));
  }

  // ---- step ----
  step(dt = T.stepSec) {
    this.t += dt;
    this.course.ensure(xAt(this.t));
    for (const b of this.birds) {
      b.px = b.x; b.py = b.y;
      if (!b.remote) this.stepBird(b, dt);
    }
    if (this.clouds.length) {
      for (const c of this.clouds) { c.age += dt; c.y += c.vy * dt; c.vy *= 0.97; }
      this.clouds = this.clouds.filter(c => c.age < T.dustLifeSec);
    }
  }

  targetLead(b) {
    if (!this.battle) return 0;
    // Seats drift around the pack so nobody owns the front for free.
    const drift = Math.sin(this.t * 0.3 + (b.slot ?? 0) * 2.4) * T.leadDriftU;
    return clamp(drift + Math.min(b.streak, 10) * T.leadPerStreakU - 20 + this.behind(b) * T.leadCatchUpU +
      (b.ripping ? T.leadRipU : 0) + (b.inferno > 0 ? 60 : 0), -T.leadMaxU, T.leadMaxU);
  }
  // 0 for the points leader, up to 1 for a bird well behind.
  behind(b) {
    let top = 0;
    for (const o of this.birds) if (o.score > top) top = o.score;
    return clamp((top - b.score) / 600);
  }

  stepBird(b, dt) {
    if (this.battle) {
      b.leadKick *= Math.exp(-0.9 * dt);
      const goal = clamp(this.targetLead(b) + b.leadKick, -T.leadMaxU, T.leadMaxU);
      b.lead += (goal - b.lead) * damp(b.ripping ? T.leadPerSec * 1.6 : T.leadPerSec, dt);
    }
    b.x = xAt(this.t) + b.lead;

    if (!b.alive) {
      b.deadT += dt;
      if (!this.battle) b.x = b.px;
      if (!b.landed) {
        b.vy = Math.min(T.maxFallU * 1.2, b.vy + gravity() * dt);
        b.y += b.vy * dt;
        if (b.y >= T.skyU - 18) {
          b.y = T.skyU - 18; b.vy = 0; b.landed = true;
          this.emit('land', b);
        }
      }
      if (this.battle && b.deadT >= T.respawnSec) this.respawn(b);
      return;
    }

    // Gas and rip
    if (b.held) {
      b.heldFor += dt;
      if (!b.ripping && !b.ripLock && b.heldFor >= T.ripDelaySec) {
        if (b.gas >= T.ripMinGas || b.inferno > 0) this.startRip(b);
        else { b.ripLock = true; this.emit('empty', b); }
      }
    }
    if (b.buffer >= 0 && this.t - b.buffer > T.tootBufferSec) b.buffer = -1;
    else if (b.buffer >= 0 && this.t - b.lastToot >= T.minTootGapSec) this.toot(b);

    if (b.autoRip > 0) b.autoRip -= dt;
    if (b.ripping && !b.held && b.ripT >= T.ripMinSec && !(b.autoRip > 0)) this.stopRip(b);
    if (b.ripping) {
      b.ripT += dt;
      if (b.inferno <= 0) b.gas -= T.ripDrainPerSec * dt;
      const aim = T.on.ripSteer ? this.ripAim(b) : null;
      const want = aim === null ? T.ripRiseU : clamp((aim - b.y) * T.ripSteer, -T.ripSteerMaxU, T.ripSteerMaxU);
      if (aim === null) b.ripY = b.y;
      b.vy += (want - b.vy) * damp(T.ripGripPerSec, dt);
      this.puff(b, b.x - 10, b.y + 20, T.ripReachU, true);
      if (this.battle) {
        b.dustClock -= dt;
        if (b.dustClock <= 0) { b.dustClock = T.dustEverySec; this.cloud(b); }
      }
      if (b.gas <= 0) { b.gas = 0; if (b.ripT >= T.ripMinSec) this.stopRip(b, true); }
    } else {
      this.feed(b, (this.battle ? T.battleGasTricklePerSec + this.behind(b) * T.battleCatchUpGas : T.gasTricklePerSec) * dt);
      const g = gravity() * (b.vy > 0 && T.on.fastFall ? T.fallGravityMul : 1);
      b.vy = Math.min(T.maxFallU, b.vy + g * dt);
    }
    b.y += b.vy * dt;

    if (b.y < T.ceilingU) {
      b.y = T.ceilingU;
      if (b.vy < 0) { b.vy = 0; if (!b.ripping) this.emit('bonk', b); }
    }

    if (b.mercy > 0) b.mercy -= dt;
    if (b.immune > 0) b.immune -= dt;
    if (b.wobble > 0) b.wobble -= dt;
    if (b.inferno > 0) {
      const before = b.inferno;
      b.inferno -= dt;
      if (before > T.infernoWarnSec && b.inferno <= T.infernoWarnSec) this.emit('infernoWarn', b);
      if (b.inferno <= 0) {
        b.inferno = 0;
        b.mercy = Math.max(b.mercy, T.mercySec);
        this.emit('infernoEnd', b);
      }
    }

    this.collect(b);
    this.collide(b);
    if (b.alive && this.battle) this.sniff(b);
  }

  collect(b) {
    const gs = this.course.gates;
    const i0 = Math.max(0, b.next - 1);
    for (let i = i0; i <= b.next + 1 && i < gs.length; i++) {
      for (const it of gs[i].items) {
        const dx = it.x - b.x;
        if (dx > 140 || dx < -140 || b.taken.has(it.id)) continue;
        if (it.inside !== undefined && !b.smashed.has(it.inside)) {
          if (b.inferno > 0 && Math.abs(dx) < 60) this.smash(b, gs[it.inside]); else continue;
        }
        if (it.gold !== undefined && this.goldOwner.has(it.gold)) continue;
        const dy = it.y - b.y;
        let r = T.on.magnet && it.kind === 'bean' ? T.magnetRadiusU : T.pickupRadiusU + 8;
        if (it.inside !== undefined) r = 130;
        if (b.inferno > 0) r = 140;
        if (dx * dx + dy * dy > r * r) continue;
        b.taken.add(it.id);
        this.take(b, it);
      }
    }
  }

  take(b, it) {
    const at = { x: it.x, y: it.y, it };
    switch (it.kind) {
      case 'bean':
        b.chain = this.t - b.chainAt < 0.7 ? b.chain + 1 : 0;
        b.chainAt = this.t;
        b.stats.beans++;
        this.feed(b, T.gasPerBean);
        this.award(b, T.ptsBean, false, 'bean', { ...at, chain: b.chain });
        break;
      case 'feast':
        b.stats.beans += 3;
        // Loot from a smashed barricade refunds only part of the rip.
        this.feed(b, it.inside !== undefined ? T.gasPerLoot : T.gasPerFeast);
        this.award(b, T.ptsFeast, false, 'feast', at);
        break;
      case 'cake':
        this.feed(b, it.inside !== undefined ? T.gasPerLoot : T.gasPerFeast);
        this.award(b, T.ptsCake, true, 'cake', at);
        break;
      case 'fizz':
        if (b.shield) this.award(b, T.ptsSmash, false, 'fizz', { ...at, extra: true });
        else { b.shield = true; this.emit('fizz', b, at); }
        break;
      case 'chili':
        b.inferno = T.infernoSec;
        b.stats.infernos++;
        this.emit('inferno', b, at);
        break;
      case 'gold':
        if (this.claimGold) { this.emit('goldTry', b, at); this.claimGold(b, it.gold); }
        else this.grantGold(b, it.gold);
        break;
    }
  }

  grantGold(b, n) {
    if (this.goldOwner.has(n)) return;
    this.goldOwner.set(n, b ? b.id : -1);
    if (!b || b.remote) return;
    const it = this.course.golds[n];
    b.stats.golds++;
    this.feed(b, T.gasPerFeast);
    this.award(b, T.ptsGold, 'flat', 'gold', { x: it?.x ?? b.x, y: it?.y ?? b.y, it });
  }

  // Signed penetration of the hurtbox into an axis-aligned slab.
  hitSlab(b, x0, x1, y0, y1) {
    const r = T.hurtRadiusU;
    const nx = clamp(b.x, x0, x1), ny = clamp(b.y, y0, y1);
    const dx = b.x - nx, dy = b.y - ny;
    const d2 = dx * dx + dy * dy;
    return d2 < r * r ? r - Math.sqrt(d2) : 0;
  }

  collide(b) {
    const r = T.hurtRadiusU, gs = this.course.gates;
    const safe = b.inferno > 0;

    if (b.y + r > T.skyU) {
      if (safe || b.mercy > 0) {
        b.y = T.skyU - r;
        b.vy = -launch() * 0.9;
        this.emit('bounce', b);
      } else return this.crash(b, 'ground');
    }

    for (let i = Math.max(0, b.next - 1); i < gs.length && i <= b.next + 1; i++) {
      const g = gs[i];
      if (b.x + r + T.ripRamU < g.x || b.x - r > g.x + g.w) continue;
      const s = gateShift(g, this.t), top = g.top + s, bot = g.bottom + s;

      if (g.plug && !b.smashed.has(g.i)) {
        const y0 = g.plug.y0 + s, y1 = g.plug.y1 + s;
        if ((b.ripping || safe) && b.x + r + T.ripRamU > g.x && b.y + r + 14 > y0 && b.y - r - 14 < y1) {
          if (g.fuse) this.boom(b, g); else this.smash(b, g);
        } else if (this.hitSlab(b, g.x + 6, g.x + g.w - 6, y0 + 4, y1 - 4) > 0) {
          if (b.mercy > 0) this.smash(b, g);
          else if (!this.nudge(b, g, y0 + 4, y1 - 4)) return this.crash(b, 'plug', g);
        }
      }
      if (b.wrecked.has(g.i)) continue;

      let pen = this.hitSlab(b, g.x, g.x + g.w, -1e4, top), side = -1;
      const penB = this.hitSlab(b, g.x, g.x + g.w, bot, 1e4);
      if (penB > pen) { pen = penB; side = 1; }
      if (pen > 0) {
        if (safe) {
          b.wrecked.add(g.i);
          if (g.plug) b.smashed.add(g.i);
          b.stats.smashes++;
          this.award(b, T.ptsSmash, true, 'wreck', { g, x: g.x + g.w / 2, y: b.y });
          continue;
        }
        if (b.mercy > 0) continue;
        const edge = side < 0 ? top + r : bot - r;
        if (T.on.cornerNudge && Math.abs(edge - b.y) <= T.cornerNudgeU) {
          b.y = edge;
          if (side < 0 && b.vy < 0) b.vy = 0;
          if (side > 0 && b.vy > 0) b.vy = -launch() * 0.55;
          this.emit('nudge', b, { side });
        } else if (b.ripping && T.on.ripSteer && Math.abs(edge - b.y) < 70) {
          // A lit rip shoulders its way into the opening.
          b.y += (edge - b.y) * 0.35;
          if (Math.abs(edge - b.y) < 12) b.y = edge;
        } else return this.crash(b, side < 0 ? 'top' : 'bottom', g);
      }

      // Track clearance through the gate for shaves and perfects.
      if (b.x > g.x && b.x < g.x + g.w) {
        let lo = top, hi = bot;
        if (g.plug && !b.smashed.has(g.i)) {
          if (b.y < g.plug.y0 + s) hi = Math.min(hi, g.plug.y0 + s); else lo = Math.max(lo, g.plug.y1 + s);
        }
        if (b.inGate !== g.i) { b.inGate = g.i; b.passMin = Infinity; b.passOff = 0; }
        b.passMin = Math.min(b.passMin, b.y - r - lo, hi - b.y - r);
        if (Math.abs(b.x - (g.x + g.w / 2)) < 6) b.passOff = Math.abs(b.y - (lo + hi) / 2);
      }
    }

    for (const p of this.pestsNear(b.x)) {
      if (b.swatted.has(p.id) || Math.abs(p.x - b.x) > 60) continue;
      const py = pestY(p, this.t), dx = p.x - b.x, dy = py - b.y, rr = r + 13;
      if (dx * dx + dy * dy < rr * rr) {
        if (safe || b.ripping) this.swat(b, p, py);
        else if (b.mercy <= 0) this.freshen(b, p, py);
      }
    }

    while (b.next < gs.length && b.x > gs[b.next].x + gs[b.next].w / 2 + (gs[b.next].kind === 'tunnel' ? gs[b.next].w / 2 : 0)) {
      this.pass(b, gs[b.next]);
      b.next++;
    }
  }

  nudge(b, g, y0, y1) {
    if (!T.on.cornerNudge) return false;
    const r = T.hurtRadiusU;
    if (g.plug.side >= 0 && b.y < y0 && b.y - (y0 - r) <= T.cornerNudgeU) { b.y = y0 - r; b.vy = Math.min(b.vy, -launch() * 0.55); }
    else if (g.plug.side <= 0 && b.y > y1 && y1 + r - b.y <= T.cornerNudgeU) { b.y = y1 + r; b.vy = Math.max(b.vy, 0); }
    else return false;
    this.emit('nudge', b, { side: b.y < y0 ? 1 : -1 });
    return true;
  }

  pass(b, g) {
    b.gates++;
    this.feed(b, T.gasPerGate);
    const tracked = b.inGate === g.i && !b.wrecked.has(g.i) && b.mercy <= 0;
    this.award(b, T.ptsGate, false, 'gate', { g });
    if (tracked && b.passMin < T.shaveBandU) {
      b.stats.shaves++;
      this.feed(b, T.gasPerShave);
      this.award(b, T.ptsShave, true, 'shave', { g });
    } else if (tracked && b.passOff < T.perfectBandU && g.kind !== 'tunnel') {
      b.stats.perfects++;
      this.award(b, T.ptsPerfect, true, 'perfect', { g });
    }
    if (b.styled) b.dry = 0;
    else if (++b.dry >= T.streakGraceGates && b.streak > 0) {
      b.streak = 0; b.dry = 0;
      if (b.mult > 1) this.emit('multLost', b);
      b.mult = 1;
    }
    b.styled = false;
    if (g.breather) this.emit('biome', b, { biome: this.course.biomeOf(g.i + 1), g });
  }

  // Flying into an air freshener doesn't kill. It deodorises you.
  freshen(b, p, y) {
    b.swatted.add(p.id);
    b.gas = Math.max(0, b.gas - T.freshenGasLoss);
    b.streak = 0; b.mult = 1; b.dry = 0;
    b.wobble = 0.6;
    this.emit('freshened', b, { p, x: p.x, y });
  }

  crash(b, cause, g = null) {
    if (b.shield) {
      b.shield = false;
      b.mercy = T.mercySec;
      if (g) {
        const s = gateShift(g, this.t);
        if (cause === 'plug') { b.smashed.add(g.i); }
        const mid = (g.top + g.bottom) / 2 + s;
        b.vy = b.y > mid ? -launch() : 120;
      } else { b.y = T.skyU - T.hurtRadiusU; b.vy = -launch() * 1.15; }
      this.emit('shieldPop', b, { cause, g });
      return;
    }
    if (b.ripping) this.stopRip(b);
    b.alive = false;
    b.cause = cause;
    b.hitGate = g;
    b.deadT = 0;
    b.landed = false;
    b.buffer = -1;
    b.vy = cause === 'ground' ? -260 : cause === 'top' ? 80 : -300;
    b.stats.crashes++;
    this.emit('crash', b, { cause, g });
    if (this.battle) {
      b.streak = 0; b.mult = 1; b.dry = 0;
      this.cloud(b, 30, 0);
    }
  }

  respawn(b) {
    b.alive = true;
    b.cause = null;
    b.landed = false;
    b.lead = -T.leadMaxU * 0.6;
    b.leadKick = -60;
    this.place(b);
    b.y = b.py = this.safeY(b.x);
    b.vy = -launch() * 0.6;
    b.mercy = T.mercySec + 0.4;
    b.immune = 2;
    b.gas = Math.max(b.gas, 50);
    b.inGate = -1;
    b.heldFor = 0;
    b.ripLock = b.held;
    const buffered = b.buffer >= 0 && this.t - b.buffer <= T.tootBufferSec;
    b.buffer = -1;
    this.emit('respawn', b);
    if (buffered) this.toot(b);
  }

  safeY(x) {
    const gs = this.course.gates, i = this.course.indexAt(x - 20), g = gs[i];
    if (!g) return T.skyU / 2;
    const here = g.cy + gateShift(g, this.t);
    const prev = gs[i - 1];
    if (!prev || x > g.x - 60) return here;
    const u = clamp((x - (prev.x + prev.w)) / (g.x - prev.x - prev.w));
    return prev.cy + (here - prev.cy) * u;
  }

  // ---- flock interaction ----
  cloud(b, ox = 0, oy = 0, r = T.dustRadiusU) {
    if (this.clouds.length > 160) this.clouds.shift();
    // In a duel the clouds hang wider so rivals actually meet them.
    const n = this.birds.length, k = n <= 2 ? 1.3 : n === 3 ? 1 : 0.8;
    this.clouds.push({ owner: b.id, x: b.x - 34 + ox, y: b.y + 12 + oy, vy: 10, age: 0, r: r * k, blast: r > T.dustRadiusU });
  }

  sniff(b) {
    if (b.immune > 0 || b.mercy > 0 || b.inferno > 0 || b.ripping) return;
    for (const c of this.clouds) {
      if (c.owner === b.id) continue;
      if (c.blast ? c.age > 0.25 : c.age < 0.1) continue;
      const dx = c.x - b.x, dy = c.y - b.y;
      if (dx * dx + dy * dy < c.r * c.r) return this.dust(b, c.owner);
    }
  }

  dust(victim, ownerId) {
    victim.immune = T.gassedImmuneSec;
    victim.wobble = T.gassedWobbleSec;
    victim.leadKick = -T.gassedKnockU;
    // Lose one multiplier step, not the whole run.
    victim.mult = Math.max(1, victim.mult - 1);
    victim.streak = (victim.mult - 1) * T.streakPerMult;
    victim.gas = Math.max(0, victim.gas - T.gassedGasLoss);
    victim.dustedBy = ownerId;
    victim.dustedN = (victim.dustedN ?? 0) + 1;
    this.emit('gassed', victim, { by: ownerId });
    const owner = this.byId(ownerId);
    if (owner && !owner.remote) this.credit(owner, victim);
  }

  credit(owner, victim) {
    owner.stats.dusts++;
    this.award(owner, T.ptsDust, 'flat', 'dust', { victim, x: victim.x, y: victim.y });
  }
}

export { speedAt, xAt };

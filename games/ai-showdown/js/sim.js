// The one simulation of a round. Solo play, offline co-op and the realtime
// hub all run it with authority. A connected browser runs the same class as a
// mirror: it moves its own runner, predicts pickups and forwards commands.
import { T, FEEL, clamp } from './tuning.js';
import { rng, ITEMS, GPU, TOKEN, GOLD, CELL, RACK, REVIEW, RAIL, ESSAY, LIMIT, THINK, REFUSE, VENUES, BASES, baseMods, tierOf, mulOf } from './rules.js';
import { driveRival, driveBot, direct } from './ai.js';

export const OP = { GRAB: 1, BANK: 2, CAUGHT: 3, POST: 4, DISPEL: 5, SNAG: 6, DODGE: 7, VIRAL: 8, RESCUE: 9, FIRE: 10, NEXT: 11 };
export const FLAG = { DASH: 1, STUCK: 2, MOVE: 4 };
// Rival moods, also sent over the wire.
export const MOOD = { RUN: 0, DISTRACT: 1, THINK: 2, CAST: 3, CHEER: 4, SULK: 5 };

const W = T.arenaW, H = T.arenaH;
const BUFFERED = [['bufBoost', 'tryBoost', 'boost'], ['bufPost', 'tryPost', 'post']];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const u = l ? clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1) : 0;
  return Math.hypot(px - ax - dx * u, py - ay - dy * u);
}
export function railEnds(h) {
  const c = Math.cos(h.a + Math.PI / 2) * h.len / 2, s = Math.sin(h.a + Math.PI / 2) * h.len / 2;
  return [h.x - c, h.y - s, h.x + c, h.y + s];
}
// Position inside an essay lane: along 0..len and across.
export function laneLocal(h, x, y) {
  const c = Math.cos(h.a), s = Math.sin(h.a), dx = x - h.x, dy = y - h.y;
  return [dx * c + dy * s, -dx * s + dy * c];
}
export const hazardLive = (h, t) => t >= h.t0 + h.warn;
export function hazardEnd(h) { return h.t0 + h.warn + h.dur; }

// Is (x, y) inside the danger area of a catching hazard?
export function inDanger(h, x, y, pad = 0) {
  if (h.k === REVIEW) return Math.hypot(x - h.x, y - h.y) < h.r + pad;
  if (h.k === ESSAY) {
    const [u, v] = laneLocal(h, x, y);
    return u > -pad && u < h.len + pad && Math.abs(v) < h.r + pad;
  }
  return false;
}

export function beltDir(f, t) { return f.flip && Math.floor(t / f.flip) % 2 ? -1 : 1; }

export class Match {
  constructor(o = {}) {
    this.seed = (o.seed ?? 1) >>> 0;
    this.rand = rng(this.seed);
    this.vi = clamp(o.venue ?? 0, 0, VENUES.length - 1);
    this.venue = VENUES[this.vi];
    this.coop = !!o.coop;
    this.mirror = !!o.mirror;
    this.assist = o.assist ?? 1; // <1 eases Dario off, >1 sharpens him
    this.t = -(o.countdown ?? T.countdownSec);
    this.length = o.length ?? T.roundSec;
    this.baseTarget = o.target ?? this.venue.target;
    this.target = this.baseTarget;
    this.score = [0, 0];
    this.over = false;
    this.winner = -1;
    this.endT = 0;
    this.items = [];
    this.players = [];
    this.rivals = [];
    this.hazards = [];
    this.posts = [];
    this.events = [];
    this.out = [];
    this.nid = 1;
    this.hype = 0;
    this.viralT = 0;
    this.spawnT = 0.4;
    this.goldT = this.venue.goldGap * 0.6;
    this.cellT = 9;
    this.trailT = 3;
    this.moveT = this.venue.firstMove;
    this.lastMove = -1;
    this.moves = 0;
    this.lastBank = { id: null, t: -99 };
    this.surged = false;
    this.phase2 = false;
    this.quiet = !!o.quiet; // no director, for tests and staged shots
    this.noSpawn = !!o.noSpawn;
    this.keepEvents = o.events !== false;
    if (!this.mirror) {
      this.addRival(true);
      this.setHelpers(this.venue.helpers);
      if (!this.noSpawn) this.opening();
    }
  }

  emit(type, d = {}) {
    if (this.keepEvents && this.events.length < 400) { d.type = type; d.t = this.t; this.events.push(d); }
  }
  r(a = 0, b = 1) { return a + (b - a) * this.rand(); }

  // ------------------------------------------------------------ roster
  body(team, x, y) {
    return { team, x, y, vx: 0, vy: 0, fx: team ? -1 : 1, fy: 0, ix: 0, iy: 0, load: 0, haul: 0, stack: [],
      dashT: 0, dashX: 0, dashY: 0, carryT: 0, stuckT: 0, mercyT: 0, padT: 0, padCd: 0, graceT: 0 };
  }
  addPlayer(id, o = {}) {
    const used = new Set(this.players.map(p => p.slot));
    let slot = o.slot ?? 0;
    if (o.slot === undefined) while (used.has(slot)) slot++;
    const b = BASES[0];
    const p = Object.assign(this.body(0, b.x + 40, b.y + [0, -70, 70, -130, 130][slot % 5]), {
      id, slot, name: o.name ?? '', look: o.look ?? slot, bot: !!o.bot, remote: !!o.remote, mods: baseMods(o.perks),
      charges: 0, recharge: 0, postCd: 0, bufBoost: -Infinity, bufPost: -Infinity, shields: 0, pts: 0, banked: 0,
      seen: {}, ai: {}, aim: null, cone: T.postAimConeDeg, lastPost: -9, lastSnag: -9, lastDodge: -9,
      stats: { grabs: 0, golds: 0, banks: 0, best: 0, caught: 0, dodges: 0, posts: 0, snags: 0, rescues: 0, syncs: 0, boosts: 0, viral: 0, lost: 0, by: [0, 0, 0, 0, 0, 0] },
    });
    p.charges = p.mods.charges;
    p.shields = p.mods.shields;
    if (this.coop && this.t > 0) p.mercyT = 1.5;
    this.players.push(p);
    this.rescale();
    return p;
  }
  removePlayer(id) {
    this.players = this.players.filter(p => p.id !== id);
    this.rescale();
  }
  player(id) { return this.players.find(p => p.id === id); }
  addRival(boss) {
    const b = BASES[1], i = this.rivals.length;
    const r = Object.assign(this.body(1, b.x - 40, b.y + (boss ? 0 : (i % 2 ? -90 : 90) * Math.ceil(i / 2) * 0.8)), {
      id: i, boss, mood: MOOD.RUN, moodT: 0, immuneT: 0, snagT: 0, buffT: 0, ai: { think: 0, goal: null, home: false },
    });
    this.rivals.push(r);
    return r;
  }
  setHelpers(n) {
    n = clamp(n, 0, 4);
    while (this.rivals.length - 1 < n) { const r = this.addRival(false); if (this.t > 0) this.emit('helper', { x: r.x, y: r.y, id: r.id }); }
    while (this.rivals.length - 1 > n) this.rivals.pop();
  }
  get boss() { return this.rivals[0]; }
  rescale() {
    if (!this.coop || this.mirror) return;
    const n = Math.max(1, this.players.length);
    const next = Math.round(this.baseTarget * (1 + 0.62 * (n - 1)) / 10) * 10;
    if (next !== this.target) {
      // Keep both sides' share of the bar when the crew changes size.
      const k = next / this.target;
      this.score = this.score.map(s => Math.round(s * k));
      this.target = next;
    }
    this.setHelpers(Math.max(0, n - 1) + (this.venue.helpers && n < 4 ? 1 : 0));
  }
  get surgeAt() { return this.length - Math.min(T.roundSec - T.surgeAtSec, this.length * 0.3); }
  get crew() { return Math.max(1, this.players.length); }

  // ------------------------------------------------------------ spawning
  spot(minX = 250, maxX = W - 250, minY = 60, maxY = H - 60) {
    for (let i = 0; i < 12; i++) {
      const x = this.r(minX, maxX), y = this.r(minY, maxY);
      if (this.items.some(it => Math.abs(it.x - x) < 50 && Math.abs(it.y - y) < 50)) continue;
      return [x, y];
    }
    return [this.r(minX, maxX), this.r(minY, maxY)];
  }
  addItem(k, x, y, o = {}) {
    if (this.items.length >= T.maxItems + (o.spill ? 14 : 0)) return null;
    const it = { id: this.nid++, k, x: clamp(x, 40, W - 40), y: clamp(y, 40, H - 40), vx: o.vx ?? 0, vy: o.vy ?? 0,
      land: this.t + (o.drop ?? T.dropSec), lock: this.t + (o.lock ?? o.drop ?? T.dropSec), exp: this.t + (o.life ?? T.itemLifeSec),
      spill: !!o.spill };
    this.items.push(it);
    return it;
  }
  opening() {
    // A welcoming arc on each side, mirrored.
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * 0.6, x = 250 + Math.cos(a) * 130, y = H / 2 + Math.sin(a) * 240;
      this.addItem(GPU, x, y, { drop: 0, life: 40 });
      this.addItem(GPU, W - x, y, { drop: 0, life: 40 });
    }
    for (let i = 0; i < 3; i++) this.addItem(GPU, W / 2 + (i % 2 ? 60 : -60) * (i - 1 ? 1 : 0), 170 + i * 180, { drop: 0, life: 40 });
  }
  cluster(k, n, cx, cy) {
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + this.r(0, 1), d = n > 1 ? this.r(30, 70) : 0;
      this.addItem(k, cx + Math.cos(a) * d, cy + Math.sin(a) * d, { drop: T.dropSec + i * 0.08 });
    }
  }
  spawn(dt) {
    if (this.noSpawn) return;
    const v = this.venue, scale = this.coop ? 1 + 0.7 * (this.crew - 1) : 1;
    const surge = (this.surged ? 1.3 : 1) * (this.viralT > 0 ? 1.6 : 1);
    this.spawnT -= dt * scale * surge;
    const loose = this.items.reduce((n, it) => n + (it.k === GPU || it.k === RACK ? 1 : 0), 0);
    if (this.spawnT <= 0) {
      this.spawnT += v.spawnGap * 1.7;
      if (loose < 12 + 5 * (this.crew - 1) + (this.viralT > 0 ? 6 : 0)) {
        // Pairs land mirrored so neither side is starved; some contest the middle.
        const k = v.racks && this.rand() < v.racks ? RACK : GPU;
        if (this.rand() < 0.75) {
          const [x, y] = this.spot(340, W / 2 - 30);
          this.addItem(k, x, y);
          this.addItem(k, W - x, H - y);
        } else {
          const [x, y] = this.spot(W / 2 - 170, W / 2 + 170);
          this.cluster(k, k === RACK ? 1 : 2, x, y);
          if (k === RACK) this.addItem(RACK, W - x, H - y);
        }
      }
    }
    this.trailT -= dt;
    if (this.trailT <= 0) {
      this.trailT = this.r(6, 8);
      if (this.items.length < T.maxItems - 12) {
        const [x, y] = this.spot(330, W / 2 - 60, 140, H - 140), a = this.r(0, 6.283), bend = this.r(-0.5, 0.5);
        for (let i = 0; i < 5; i++) {
          const aa = a + bend * i, px = x + Math.cos(aa) * i * 38 - Math.cos(a) * 76, py = y + Math.sin(aa) * i * 38 - Math.sin(a) * 76;
          this.addItem(TOKEN, px, py, { drop: 0.5 + i * 0.07, life: 12 });
          this.addItem(TOKEN, W - px, H - py, { drop: 0.5 + i * 0.07, life: 12 });
        }
      }
    }
    this.goldT -= dt * (this.surged ? 1.6 : 1) * (this.coop ? 1 + 0.3 * (this.crew - 1) : 1);
    if (this.goldT <= 0) {
      this.goldT = v.goldGap * this.r(0.85, 1.15);
      const it = this.addItem(GOLD, W / 2 + this.r(-60, 60), this.r(150, H - 150), { drop: 2.2, life: 30 });
      if (it) this.emit('goldSoon', { x: it.x, y: it.y, id: it.id });
    }
    // Once or twice a round a supply drop bursts in the middle of the floor.
    if (this.dropT === undefined) this.dropT = Math.min(24, this.length * 0.4);
    if ((this.dropT -= dt) <= 0) {
      this.dropT = 30;
      const cx = W / 2, cy = this.rand() < 0.5 ? 200 : H - 200, n = 8 + 2 * (this.crew - 1);
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2;
        this.addItem(GPU, cx + Math.cos(a) * 95, cy + Math.sin(a) * 95, { drop: 1.6 + (i % 4) * 0.06, spill: false, life: 16 });
      }
      this.emit('shower', { x: cx, y: cy });
    }
    this.cellT -= dt;
    if (this.cellT <= 0) {
      this.cellT = this.r(11, 15);
      const [x, y] = this.spot(300, W / 2 + 100);
      this.addItem(CELL, x, y, { life: 12 });
    }
  }

  // ------------------------------------------------------------ main step
  step(dt = T.stepSec) {
    if (this.over) {
      this.endT += dt;
      for (const b of [...this.players, ...this.rivals]) { b.vx *= 0.9; b.vy *= 0.9; b.dashT = 0; }
      return;
    }
    const before = this.t;
    this.t += dt;
    if (before < 0) {
      if (Math.ceil(-before / 0.8) !== Math.ceil(-this.t / 0.8) || this.t >= 0) this.emit('count', { n: this.t >= 0 ? 0 : Math.ceil(-this.t / 0.8) });
      if (this.t < 0) return;
    }
    if (!this.surged && this.t >= this.surgeAt) { this.surged = true; this.emit('surge'); }
    if (this.viralT > 0) {
      const was = this.viralT;
      this.viralT = Math.max(0, this.viralT - dt);
      if (was > T.viralWarnSec && this.viralT <= T.viralWarnSec) this.emit('viralEnding');
      if (!this.viralT) this.emit('viralEnd');
    }
    if (!this.mirror) {
      this.spawn(dt);
      if (!this.quiet) direct(this, dt);
      for (const r of this.rivals) this.stepRival(r, dt);
    }
    if (this.mirror) for (const r of this.rivals) {
      if (r.immuneT > 0) r.immuneT -= dt;
      if (r.snagT > 0) r.snagT -= dt;
      if (r.buffT > 0) r.buffT -= dt;
      if (r.moodT > 0 && (r.moodT -= dt) <= 0) { r.moodT = 0; r.mood = MOOD.RUN; }
    }
    for (const p of this.players) {
      if (p.remote) { if (!this.mirror) this.stepRemote(p, dt); continue; }
      if (p.bot) driveBot(this, p, dt);
      this.stepPlayer(p, dt);
    }
    this.stepItems(dt);
    this.stepPosts(dt);
    this.stepHazards(before);
    if (!this.mirror) this.checkEnd();
  }

  checkEnd() {
    if (this.over) return;
    const [a, b] = this.score;
    if (a >= this.target || b >= this.target) return this.finish(a >= b ? 0 : 1);
    if (this.t >= this.length) {
      if (a !== b) return this.finish(a > b ? 0 : 1);
      if (this.t >= this.length + T.overtimeMaxSec) this.finish(0);
    }
  }
  finish(w) {
    if (this.over) return;
    this.over = true;
    this.winner = w;
    this.hazards = [];
    this.posts = [];
    this.viralT = 0;
    for (const r of this.rivals) { r.mood = w === 1 ? MOOD.CHEER : MOOD.SULK; r.moodT = 99; }
    for (const p of this.players) {
      p.stuckT = 0; p.bufBoost = p.bufPost = -Infinity;
      if (w === 0) p.pts = Math.min(T.maxScore, p.pts + T.ptsWin + Math.round(Math.max(0, this.length - this.t) * T.ptsPerSecLeft));
    }
    this.emit('end', { winner: w });
  }

  // ------------------------------------------------------------ surfaces
  surface(b) {
    let s = null;
    for (const f of this.venue.features) {
      if (f.k === 'belt') { if (b.x > f.x && b.x < f.x + f.w && b.y > f.y && b.y < f.y + f.h) return f; }
      else if (f.k === 'ice') { const dx = (b.x - f.x) / f.rx, dy = (b.y - f.y) / f.ry; if (dx * dx + dy * dy < 1) s = f; }
      else if (Math.hypot(b.x - f.x, b.y - f.y) < f.r) return f;
    }
    return s;
  }
  limited(b) {
    if (b.team || this.viralT > 0) return false;
    return this.hazards.some(h => h.k === LIMIT && hazardLive(h, this.t) && dist(h, b) < h.r);
  }

  move(b, dt, speed) {
    const f = this.surface(b);
    b.surf = f ? f.k : '';
    let ix = b.ix, iy = b.iy;
    const mag = Math.hypot(ix, iy);
    if (mag > 1) { ix /= mag; iy /= mag; }
    if (b.stuckT > 0) ix = iy = 0;
    if (b.padT > 0) { b.padT -= dt; speed *= 1.45; }
    if (b.padCd > 0) b.padCd -= dt;
    if (f?.k === 'pad' && b.padCd <= 0 && mag > 0.2) {
      b.padT = 1.1; b.padCd = 2.5;
      if (!b.team && b.charges < b.mods.charges) b.charges++;
      this.emit('pad', { x: f.x, y: f.y, id: b.id, team: b.team });
    }
    if (f?.k === 'drift') speed *= 1.15;

    if (b.dashT > 0) {
      b.dashT -= dt;
      const sp = T.runSpeed * T.boostSpeedMul;
      b.vx = b.dashX * sp; b.vy = b.dashY * sp;
      if (b.dashT <= 1e-6) {
        b.dashT = 0; b.carryT = T.boostCarryDecaySec; b.graceT = FEEL.boostGrace ? T.boostGraceSec : 0;
        b.vx = b.dashX * speed * T.boostCarryMul * 1.3; b.vy = b.dashY * speed * T.boostCarryMul * 1.3;
      }
    } else {
      if (b.graceT > 0) b.graceT -= dt;
      let tvx = ix * speed, tvy = iy * speed;
      const moving = mag > 0.05 && b.stuckT <= 0;
      let rate = speed / (moving ? T.accelSec : T.stopSec);
      if (moving && ix * b.vx + iy * b.vy < 0) rate *= T.turnMul;
      if (f?.k === 'ice') rate *= moving ? T.iceAccelMul * 1.3 : T.iceStopMul;
      if (f?.k === 'drift') rate *= 0.3;
      if (b.carryT > 0) {
        b.carryT -= dt;
        if (moving) { const k = 1 + (T.boostCarryMul - 1) * (b.carryT / T.boostCarryDecaySec); tvx *= k; tvy *= k; rate *= 0.5; }
      }
      const dx = tvx - b.vx, dy = tvy - b.vy, d = Math.hypot(dx, dy), mx = rate * dt;
      if (d <= mx) { b.vx = tvx; b.vy = tvy; } else { b.vx += dx / d * mx; b.vy += dy / d * mx; }
      if (moving) { const l = Math.hypot(ix, iy); b.fx = ix / l; b.fy = iy / l; }
    }
    let mx = b.vx * dt, my = b.vy * dt;
    if (f?.k === 'belt') { const s = beltDir(f, this.t); mx += f.vx * s * dt; my += f.vy * s * dt; }
    b.x = clamp(b.x + mx, T.wallPad, W - T.wallPad);
    b.y = clamp(b.y + my, T.wallPad, H - T.wallPad);
    if (!b.team) this.collide(b);
  }

  collide(b) {
    for (const h of this.hazards) {
      if (!hazardLive(h, this.t)) continue;
      if (h.k === RAIL && b.dashT <= 0 && this.viralT <= 0) {
        const [ax, ay, bx, by] = railEnds(h);
        const dx = bx - ax, dy = by - ay, u = clamp(((b.x - ax) * dx + (b.y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
        const cx = ax + dx * u, cy = ay + dy * u;
        let nx = b.x - cx, ny = b.y - cy, d = Math.hypot(nx, ny);
        const min = T.railThick + T.bodyRadius * 0.7;
        if (d < min) {
          if (d < 0.01) { nx = -Math.cos(h.a); ny = -Math.sin(h.a); d = 1; }
          b.x = clamp(cx + nx / d * min, T.wallPad, W - T.wallPad);
          b.y = clamp(cy + ny / d * min, T.wallPad, H - T.wallPad);
        }
      }
    }
  }

  shielded(it) {
    return this.viralT <= 0 && this.hazards.some(h => h.k === REFUSE && hazardLive(h, this.t) && dist(h, it) < h.r);
  }

  speedOf(p) {
    let s = T.runSpeed;
    if (this.viralT > 0) return s * T.viralSpeedMul;
    s *= 1 - Math.min(T.loadSlowMax, p.load * T.loadSlowPerUnit) * p.mods.slow;
    if (this.limited(p)) s *= T.limitSlowMul;
    return s;
  }

  // ------------------------------------------------------------ input
  press(p, act) {
    if (!p || this.over) return false;
    const boost = act === 'boost';
    if (boost ? this.tryBoost(p) : this.tryPost(p)) return true;
    // Hold the press briefly if it is about to become possible; otherwise say no now.
    if (FEEL.inputBuffer && this.soon(p, act)) p[boost ? 'bufBoost' : 'bufPost'] = this.t;
    else if (this.t >= 0) this.emit('refuse', { id: p.id, act });
    return false;
  }
  clearInput(p) { if (p) { p.ix = p.iy = 0; p.bufBoost = p.bufPost = -Infinity; } }

  tryBoost(p) {
    if (this.t < 0 || p.stuckT > 0 || p.dashT > 0) return false;
    if (p.charges < 1 && this.viralT <= 0) return false;
    if (this.viralT <= 0) p.charges--;
    let dx = p.ix, dy = p.iy;
    if (Math.hypot(dx, dy) < 0.2) { dx = p.fx; dy = p.fy; }
    const l = Math.hypot(dx, dy) || 1;
    p.dashX = p.fx = dx / l; p.dashY = p.fy = dy / l;
    p.dashT = T.boostSec * p.mods.reach;
    p.bufBoost = -Infinity;
    p.boostAt = this.t;
    p.stats.boosts++;
    this.emit('boost', { id: p.id, x: p.x, y: p.y, dx: p.dashX, dy: p.dashY });
    if (p.mods.courier && p.load >= 3 && !this.mirror) this.courier(p);
    return true;
  }
  courier(p) {
    // A pocket rocket carries the bottom three chips home at today's rate.
    const mul = this.bankMul(p);
    let v = 0;
    for (let i = 0; i < 3 && p.stack.length; i++) v += this.unload(p, p.stack.shift());
    const pts = Math.round(v * mul);
    this.credit(p, pts);
    this.emit('courier', { id: p.id, x: p.x, y: p.y, v: pts });
  }

  aimFor(p) {
    let ax = p.fx, ay = p.fy, soft = false;
    p.mark = null;
    if (p.aim) {
      ax = p.aim.x - p.x; ay = p.aim.y - p.y;
      if (!p.aim.soft) return Math.atan2(ay, ax);
      soft = true;
    }
    const base = Math.atan2(ay, ax);
    if (!FEEL.aimAssist || p.assistAim === false) return base;
    // Prefer what's ahead; with keys or touch, fall back to the best target in range.
    const cone = (soft ? 14 : p.cone) * Math.PI / 180;
    let best = null, bs = 1e9;
    p.mark = null;
    const consider = (x, y, w, vx = 0, vy = 0, o = null) => {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d > T.postRange || d < 1) return;
      const lead = d / T.postSpeed, a = Math.atan2(y + vy * lead - p.y, x + vx * lead - p.x);
      let da = Math.abs(a - base) % (Math.PI * 2);
      if (da > Math.PI) da = Math.PI * 2 - da;
      if (soft && da > cone) return;
      const s = da * 120 + d * 0.5 - w + (da > cone ? 250 : 0);
      if (s < bs) { bs = s; best = a; p.mark = o; }
    };
    for (const r of this.rivals) if (r.immuneT <= 0 || r.mood === MOOD.THINK) consider(r.x, r.y, r.mood === MOOD.THINK ? 900 : r.boss ? 250 : 80, r.vx, r.vy, r);
    for (const h of this.hazards) if (h.k === REFUSE || h.k === LIMIT) consider(h.x, h.y, h.k === REFUSE ? 450 : 0, 0, 0, h);
    return best ?? base;
  }

  tryPost(p) {
    if (this.t < 0 || p.stuckT > 0) return false;
    if (this.hype >= T.hypeMax && this.viralT <= 0) {
      p.bufPost = -Infinity;
      if (this.mirror) { this.cmd(OP.VIRAL, 0, 0); this.hype = 0; this.startViral(p); }
      else this.startViral(p);
      return true;
    }
    if (p.postCd > 0) return false;
    p.postCd = T.postCooldownSec * p.mods.postCd;
    p.bufPost = -Infinity;
    const a = this.aimFor(p), n = p.mods.posts;
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * 0.32;
      this.posts.push({ id: this.nid++, owner: p.id, x: p.x, y: p.y, vx: Math.cos(a + off) * T.postSpeed, vy: Math.sin(a + off) * T.postSpeed, left: T.postRange, line: Math.floor(this.rand() * 64), local: true });
    }
    if (this.mirror) this.cmd(OP.FIRE, Math.round(((a % 6.2832) + 6.2832) % 6.2832 * 1000) % 6284, 0);
    this.emit('post', { id: p.id, x: p.x, y: p.y, a });
    return true;
  }

  startViral(p) {
    this.hype = 0;
    this.viralT = p ? p.mods.viral : T.viralSec;
    if (p) p.stats.viral++;
    for (const q of this.players) {
      q.stuckT = 0; q.charges = q.mods.charges; q.seen = {};
      // Whatever the crew is holding ships instantly.
      if (q.load > 0 && !(this.mirror && q.remote)) this.bank(q, true);
    }
    if (!this.mirror) {
      this.hazards = [];
      // A shower of chips makes the moment count.
      if (!this.noSpawn) for (let i = 0; i < 6 + 2 * (this.crew - 1); i++) {
        const [x, y] = this.spot(300, W - 380);
        this.addItem(GPU, x, y, { drop: 0.5 + i * 0.12, spill: true, life: 10 });
      }
      for (const r of this.rivals) { r.mood = MOOD.DISTRACT; r.moodT = 2.2; }
      this.moveT = Math.max(this.moveT, 4);
    }
    this.emit('viral', { id: p?.id, x: p?.x ?? W / 2, y: p?.y ?? H / 2 });
  }
  addHype(p, n) {
    if (this.viralT > 0 || this.mirror) return;
    const was = this.hype;
    const share = this.coop ? 1 / (1 + 0.6 * (this.crew - 1)) : 1;
    this.hype = Math.min(T.hypeMax, this.hype + n * share * (p?.mods.hypeMul ?? 1));
    if (was < T.hypeMax && this.hype >= T.hypeMax) this.emit('hypeFull');
  }

  cmd(op, a, b) { if (this.out.length < 64) this.out.push([op, a, b]); }

  // ------------------------------------------------------------ players
  stepPlayer(p, dt) {
    if (p.charges < p.mods.charges) {
      p.recharge += dt;
      if (p.recharge >= T.boostRechargeSec) { p.recharge = 0; p.charges++; this.emit('charged', { id: p.id }); }
    } else p.recharge = 0;
    if (p.postCd > 0) { p.postCd -= dt; if (p.postCd <= 0) { p.postCd = 0; this.emit('postReady', { id: p.id }); } }
    if (p.stuckT > 0) { p.stuckT -= dt; if (p.stuckT <= 0) { p.stuckT = 0; p.mercyT = T.mercySec; } }
    else if (p.mercyT > 0) p.mercyT -= dt;

    for (const [key, fn, act] of BUFFERED) {
      if (p[key] === -Infinity) continue;
      // A chained boost may wait out one whole dash, however long perks make it.
      const win = act === 'boost' ? Math.max(T.inputBufferSec, T.boostSec * p.mods.reach + 0.05) : T.inputBufferSec;
      if (this.t - p[key] <= win + 1e-6) { this[fn](p); continue; }
      this.emit('refuse', { id: p.id, act });
      p[key] = -Infinity;
    }

    this.move(p, dt, this.speedOf(p));
    if (p.stuckT > 0) return;
    this.collect(p, dt);
    if (p.load > 0 && dist(p, BASES[0]) < T.baseRadius) this.bank(p);
    if (p.dashT > 0 && this.t - p.lastSnag > T.snagGapSec) {
      for (const r of this.rivals) {
        if (r.load > 0 && r.snagT <= 0 && dist(p, r) < T.snagRadius * p.mods.snagR) { this.snag(p, r); break; }
      }
    }
    if (this.coop) for (const q of this.players) {
      if (q !== p && q.stuckT > 0 && dist(p, q) < T.rescueRadius) this.rescue(p, q);
    }
  }
  // Only hold a buffered press when it could plausibly come out in time.
  soon(p, act) {
    if (this.t < 0) return this.t > -T.inputBufferSec;
    if (act === 'boost') return p.dashT > 0 || p.stuckT > 0 && p.stuckT < T.inputBufferSec || T.boostRechargeSec - p.recharge < T.inputBufferSec;
    return p.postCd < T.inputBufferSec || p.stuckT > 0 && p.stuckT < T.inputBufferSec;
  }
  stepRemote(p, dt) {
    if (p.stuckT > 0) { p.stuckT -= dt; if (p.stuckT <= 0) { p.stuckT = 0; p.mercyT = T.mercySec; } }
    else if (p.mercyT > 0) p.mercyT -= dt;
  }

  canGrab(b, it) {
    if (this.t < it.lock) return false;
    const d = ITEMS[it.k];
    if (b.team) return it.k !== CELL;
    if (d.load && b.load >= b.mods.maxLoad && this.viralT <= 0) return false;
    return !this.shielded(it);
  }
  collect(b, dt) {
    const viral = !b.team && this.viralT > 0;
    const reach = b.team ? T.grabRadius : viral ? T.viralMagnet : T.magnetRadius * b.mods.magnet * (b.dashT > 0 ? 1.3 * b.mods.reach : 1);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (!it) continue;
      const dx = b.x - it.x, dy = b.y - it.y;
      if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
      const d = Math.hypot(dx, dy);
      if (d > reach || !this.canGrab(b, it)) continue;
      if (d < T.grabRadius) { this.grab(b, it, i); continue; }
      if (b.team || !FEEL.magnet) continue;
      const pull = Math.min(d, (T.magnetPull * (viral ? 1.3 : 0.8)) * dt + 2);
      it.x += dx / d * pull; it.y += dy / d * pull;
      it.pulled = this.t;
      if (d - pull < T.grabRadius) this.grab(b, it, i);
    }
  }

  loadUp(b, k) { const d = ITEMS[k]; b.stack.push(k); b.load += d.load; b.haul += d.value; }
  unload(b, k) { const d = ITEMS[k]; b.load -= d.load; b.haul -= d.value; return d.value; }

  grab(b, it, i = this.items.indexOf(it)) {
    if (i >= 0) this.items.splice(i, 1);
    const d = ITEMS[it.k];
    const beamed = !b.team && d.load > 0 && this.viralT > 0;
    if (d.load && !beamed) this.loadUp(b, it.k);
    if (b.team) {
      if (it.k === TOKEN) this.score[1] += d.value;
      this.emit('rgrab', { id: b.id, k: it.k, x: it.x, y: it.y });
      return;
    }
    b.stats.grabs++;
    if (it.k === GOLD) b.stats.golds++;
    if (it.k === CELL) { b.charges = b.mods.charges; b.postCd = 0; }
    if (this.mirror) this.cmd(OP.GRAB, it.id, 0);
    else {
      if (it.k === TOKEN) this.credit(b, d.value);
      if (beamed) this.credit(b, d.value * T.viralMul);
      this.addHype(b, d.hype);
    }
    this.emit('grab', { id: b.id, k: it.k, x: it.x, y: it.y, load: b.load, beam: beamed ? d.value * T.viralMul : 0, item: it.id, tier: tierOf(b.load, b.mods.tierShift) });
  }

  credit(p, v) {
    v = Math.max(0, Math.round(v));
    this.score[0] += v;
    p.banked += v;
    p.pts = Math.min(T.maxScore, p.pts + v * T.ptsPerCompute);
    return v;
  }
  style(p, n) { if (!this.mirror) p.pts = Math.min(T.maxScore, p.pts + n); }
  bankMul(p) {
    return Math.max(mulOf(p.load, p.mods.tierShift), this.viralT > 0 ? T.viralMul : 1) * (this.surged ? T.surgeMul : 1);
  }
  bank(p, beamed = false) {
    if (p.load <= 0) return 0;
    const tier = tierOf(p.load, p.mods.tierShift), load = p.load, stack = p.stack;
    let mul = this.bankMul(p), sync = false;
    if (this.coop && this.lastBank.id !== null && this.lastBank.id !== p.id && this.t - this.lastBank.t < T.syncWindowSec) { sync = true; mul *= T.syncMul; }
    const v = Math.round(p.haul * mul);
    p.stack = []; p.load = 0; p.haul = 0;
    p.stats.banks++;
    p.stats.best = Math.max(p.stats.best, load);
    if (this.mirror) { if (!beamed) this.cmd(OP.BANK, 0, 0); }
    else {
      this.credit(p, v);
      if (tier >= 2) this.addHype(p, T.hypeBigBank * (tier - 1));
      if (sync) { p.stats.syncs++; this.style(p, T.ptsSync); this.addHype(p, 8); }
      this.lastBank = { id: p.id, t: this.t };
    }
    this.emit('bank', { id: p.id, x: p.x, y: p.y, v, mul, tier, load, stack, sync, beamed });
    return v;
  }

  spill(b, n) {
    const out = [];
    let dropped = 0;
    while (dropped < n && b.stack.length) {
      const k = b.stack.pop();
      this.unload(b, k);
      dropped += ITEMS[k].load;
      out.push(k);
    }
    if (!this.mirror) out.forEach((k, i) => {
      const a = i / out.length * 6.283 + this.r(0, 0.8), s = this.r(260, 420);
      this.addItem(k, b.x, b.y, { spill: true, drop: 0, lock: T.spillLockSec, life: T.spillLifeSec, vx: Math.cos(a) * s, vy: Math.sin(a) * s });
    });
    return dropped;
  }

  caught(p, k) {
    if (p.stuckT > 0 || p.mercyT > 0 || this.viralT > 0 || this.over) return false;
    if (p.shields > 0) {
      p.shields--; p.mercyT = T.mercySec;
      this.emit('shield', { id: p.id, x: p.x, y: p.y });
      return false;
    }
    const n = p.load ? Math.max(1, Math.ceil(p.load * T.spillFrac)) : 0;
    const lost = this.spill(p, n);
    p.stuckT = this.coop && this.players.length > 1 ? T.coopStuckSec : T.stuckSec;
    p.stuckK = k;
    p.dashT = 0; p.vx = p.vy = 0;
    p.bufBoost = p.bufPost = -Infinity;
    p.stats.caught++; p.stats.lost += lost; p.stats.by[k] = (p.stats.by[k] ?? 0) + 1;
    if (this.mirror) this.cmd(OP.CAUGHT, k, 0);
    this.emit('caught', { id: p.id, x: p.x, y: p.y, k, lost });
    return true;
  }
  dodged(p, k) {
    // A close call is earned with a well-timed boost.
    if (this.t - p.lastDodge < 0.6 || (!p.remote && this.t - (p.boostAt ?? -9) > 0.6)) return;
    p.lastDodge = this.t;
    p.stats.dodges++;
    p.charges = Math.min(p.mods.charges, p.charges + 1);
    if (this.mirror) this.cmd(OP.DODGE, k, 0);
    else {
      this.addHype(p, T.hypeCloseCall);
      this.style(p, T.ptsCloseCall);
      for (let i = 0; i < p.mods.dodgeGift * 2; i++) this.addItem(GPU, p.x + this.r(-50, 50), p.y + this.r(-50, 50), { drop: 0.25, spill: true, life: 8 });
    }
    this.emit('dodge', { id: p.id, x: p.x, y: p.y, k });
  }
  rescue(p, q) {
    q.stuckT = 0; q.mercyT = T.mercySec;
    if (this.mirror) this.cmd(OP.RESCUE, q.slot, 0);
    else { p.stats.rescues++; q.saved = (q.saved ?? 0) + 1; this.style(p, T.ptsRescue); this.addHype(p, T.hypeRescue); }
    this.emit('rescue', { id: p.id, to: q.id, x: q.x, y: q.y });
  }
  snag(p, r) {
    r.snagT = T.snagCooldownSec;
    p.lastSnag = this.t;
    let got = 0;
    const kinds = [];
    while (got < p.mods.snag && r.stack.length) {
      const k = r.stack.pop();
      this.unload(r, k); kinds.push(k);
      if (this.viralT > 0) { if (!this.mirror) this.credit(p, ITEMS[k].value * T.viralMul); } else this.loadUp(p, k);
      got += ITEMS[k].load;
    }
    if (this.mirror) this.cmd(OP.SNAG, r.id, 0);
    else { this.addHype(p, T.hypeSnag); this.style(p, T.ptsSnag); }
    p.stats.snags++;
    this.emit('snag', { id: p.id, rid: r.id, x: r.x, y: r.y, tx: p.x, ty: p.y, n: got, kinds });
  }

  // ------------------------------------------------------------ items & posts
  stepItems(dt) {
    const feats = this.venue.features;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (this.t > it.exp && !this.mirror) { this.items.splice(i, 1); continue; }
      if (it.vx || it.vy) {
        it.x = clamp(it.x + it.vx * dt, 40, W - 40); it.y = clamp(it.y + it.vy * dt, 40, H - 40);
        const k = Math.exp(-6 * dt); it.vx *= k; it.vy *= k;
        if (Math.abs(it.vx) + Math.abs(it.vy) < 8) it.vx = it.vy = 0;
      }
      if (feats.length && this.t >= it.land) {
        for (const f of feats) {
          if (f.k === 'belt' && it.x > f.x && it.x < f.x + f.w && it.y > f.y && it.y < f.y + f.h) it.x += f.vx * 0.6 * beltDir(f, this.t) * dt;
          else if (f.k === 'drift') {
            const dx = it.x - f.x, dy = it.y - f.y;
            if (dx * dx + dy * dy < f.r * f.r) { const a = 0.35 * dt, c = Math.cos(a), s = Math.sin(a); it.x = f.x + dx * c - dy * s; it.y = f.y + dx * s + dy * c; }
          }
        }
      }
    }
  }

  stepPosts(dt) {
    for (let i = this.posts.length - 1; i >= 0; i--) {
      const s = this.posts[i];
      const ox = s.x, oy = s.y;
      s.x += s.vx * dt; s.y += s.vy * dt; s.left -= T.postSpeed * dt;
      let done = s.left <= 0 || s.x < 0 || s.x > W || s.y < 0 || s.y > H;
      const p = this.player(s.owner);
      if (p && s.local) {
        for (let j = this.items.length - 1; j >= 0; j--) {
          const it = this.items[j];
          if (segDist(it.x, it.y, ox, oy, s.x, s.y) < T.postGrabRadius && this.canGrab(p, it)) this.grab(p, it, j);
        }
        for (const r of this.rivals) {
          if (segDist(r.x, r.y, ox, oy, s.x, s.y) < T.postRadius + (r.boss ? 14 : 0)) {
            if (this.distract(p, r)) { done = true; break; }
          }
        }
        if (!done) for (const h of this.hazards) {
          if ((h.k === REFUSE || h.k === LIMIT) && dist(h, s) < h.r) { this.dispel(p, h); done = true; break; }
        }
      } else if (!s.local) {
        for (const r of this.rivals) if (dist(r, s) < T.postRadius) { done = true; break; }
      }
      if (done) { this.posts.splice(i, 1); this.emit('postEnd', { x: s.x, y: s.y, id: s.owner }); }
    }
  }
  distract(p, r) {
    if (r.immuneT > 0 && r.mood !== MOOD.THINK) return false;
    const broke = r.mood === MOOD.THINK;
    r.mood = MOOD.DISTRACT; r.moodT = T.distractSec * (broke ? 1.3 : 1); r.immuneT = r.moodT + T.distractImmuneSec;
    r.vx = r.vy = 0;
    this.hazards = this.hazards.filter(h => !(h.k === THINK && broke));
    p.stats.posts++;
    if (this.mirror) this.cmd(OP.POST, r.id, 0);
    else { this.addHype(p, T.hypePost * (broke ? 1.6 : 1)); this.style(p, T.ptsPost * (broke ? 2 : 1)); }
    this.emit('distract', { id: p.id, rid: r.id, x: r.x, y: r.y, broke, boss: r.boss });
    return true;
  }
  dispel(p, h) {
    this.hazards = this.hazards.filter(o => o !== h);
    p.stats.posts++;
    if (this.mirror) this.cmd(OP.DISPEL, h.id, 0);
    else { this.addHype(p, T.hypePost); this.style(p, T.ptsPost); }
    this.emit('dispel', { id: p.id, x: h.x, y: h.y, k: h.k, r: h.r });
  }

  // ------------------------------------------------------------ rivals
  rivalSpeed(r) {
    const v = this.venue;
    let s = T.runSpeed * (r.boss ? 0.7 + 0.32 * v.skill : 0.62 + 0.15 * v.skill) * this.assist;
    if (r.buffT > 0) s *= 1.3;
    if (this.phase2 && r.boss) s *= 1.1;
    s *= 1 - Math.min(0.2, r.load * 0.012);
    if (FEEL.rubberBand && !this.coop) {
      const lead = (this.score[0] - this.score[1]) / this.target;
      const fade = clamp(1 - Math.max(this.score[0], this.score[1]) / this.target, 0.25, 1);
      s *= 1 + clamp(lead * 3, -1, 1) * T.rubberBand * fade;
    }
    return s;
  }
  stepRival(r, dt) {
    if (r.immuneT > 0) r.immuneT -= dt;
    if (r.snagT > 0) r.snagT -= dt;
    if (r.buffT > 0) r.buffT -= dt;
    if (r.moodT > 0) {
      r.moodT -= dt;
      if (r.moodT <= 0) { r.moodT = 0; r.mood = MOOD.RUN; }
    }
    if (r.mood === MOOD.RUN) driveRival(this, r, dt);
    else r.ix = r.iy = 0;
    this.move(r, dt, this.rivalSpeed(r));
    if (r.mood !== MOOD.RUN) return;
    this.collect(r, dt);
    if (r.load > 0 && dist(r, BASES[1]) < T.baseRadius) {
      const mul = mulOf(r.load) * (this.surged ? T.surgeMul : 1) * this.rivalMul();
      const v = Math.round(r.haul * mul), load = r.load, stack = r.stack;
      this.score[1] += v;
      r.stack = []; r.load = r.haul = 0;
      r.ai.home = false;
      this.emit('rbank', { id: r.id, x: r.x, y: r.y, v, load, stack, boss: r.boss });
    }
  }
  rivalMul() {
    let m = this.venue.edge;
    if (this.coop) m *= (this.coopEdge ?? 1) * [1, 1.3, 1.6, 1.9][Math.min(3, this.crew - 1)];
    if (FEEL.rubberBand && !this.coop) {
      // Quietly keep solo races in reach; fades out near the finish.
      const lead = (this.score[0] - this.score[1]) / this.target;
      const fade = clamp((1 - Math.max(this.score[0], this.score[1]) / this.target) * 2.5, 0, 1);
      m *= 1 + clamp(lead * 3, -1, 1) * T.rubberIncome * fade;
    }
    return m * (this.assist < 1 ? 0.75 : this.assist > 1 ? 1.3 : 1);
  }

  // ------------------------------------------------------------ hazards
  addHazard(k, o) {
    const spec = {
      [REVIEW]: [T.reviewTrackSec + T.reviewLockSec, 0.35, T.reviewRadius],
      [RAIL]: [T.railWarnSec, T.railSec, T.railThick],
      [ESSAY]: [T.essayWarnSec, T.essayRollSec + 0.5, T.essayWidth / 2],
      [LIMIT]: [T.limitWarnSec, T.limitSec, T.limitRadius],
      [THINK]: [T.thinkSec, 0, T.thinkRadius],
      [REFUSE]: [T.refuseWarnSec, T.refuseSec, T.refuseRadius],
    }[k];
    const h = { id: this.nid++, k, x: 0, y: 0, a: 0, len: k === RAIL ? T.railLen : 0, t0: this.t, warn: spec[0], dur: spec[1], r: spec[2], ...o };
    if (this.hazards.length < 12) this.hazards.push(h);
    this.emit('warn', { k, x: h.x, y: h.y, id: h.id, h });
    return h;
  }

  stepHazards(before) {
    const dt = this.t - before;
    for (const h of [...this.hazards]) {
      const fire = h.t0 + h.warn;
      if (h.k === REVIEW && h.track && this.t < h.t0 + h.track) {
        const q = this.players.find(o => o.slot === h.who);
        if (q) {
          const dx = q.x - h.x, dy = q.y - h.y, d = Math.hypot(dx, dy), mx = Math.min(d, T.reviewTrackSpeed * dt);
          if (d > 0.5) { h.x += dx / d * mx; h.y += dy / d * mx; }
        }
      }
      const fired = before < fire && this.t >= fire;
      if (fired) {
        this.emit('fire', { k: h.k, x: h.x, y: h.y, id: h.id, h });
        if (h.k === REVIEW || h.k === ESSAY) this.lastFire = this.t;
        if (h.k === THINK && !this.mirror) this.insight(h);
      }
      if (h.k === REVIEW || h.k === ESSAY) {
        for (const p of this.players) {
          if (p.remote) continue;
          const st = p.seen[h.id] ??= { inside: -9, done: false };
          if (st.done) continue;
          const inside = inDanger(h, p.x, p.y, -T.hurtRadius * 0.4);
          if (this.t < fire) { if (inside && this.t >= h.t0 + (h.track ?? 0)) st.inside = this.t; continue; }
          let live = fired, touch = inside;
          if (h.k === ESSAY) {
            const u1 = (this.t - fire) / T.essayRollSec * h.len, u0 = (before - fire) / T.essayRollSec * h.len;
            live = u0 <= h.len;
            const [u] = laneLocal(h, p.x, p.y);
            touch = inside && u <= u1 + 20 && u >= u0 - 60;
            if (live && inside && !touch) st.inside = this.t;
            if (live && !touch) {
              // Passed the runner's position without touching.
              if (u0 > u + 60 || (!inside && u1 > u + 60)) { st.done = true; if (this.t - st.inside < 0.6 && this.viralT <= 0 && p.stuckT <= 0) this.dodged(p, h.k); }
              continue;
            }
          }
          if (!live) continue;
          st.done = true;
          const safe = p.dashT > 0 || p.graceT > 0;
          if (touch && !safe) this.caught(p, h.k);
          else if (this.viralT <= 0 && p.stuckT <= 0 && p.mercyT <= 0 && (touch || this.t - st.inside < T.closeCallSec + 0.2)) this.dodged(p, h.k);
        }
      }
      if (this.t >= hazardEnd(h)) {
        this.hazards = this.hazards.filter(o => o !== h);
        for (const p of this.players) delete p.seen[h.id];
      }
    }
  }
  insight(h) {
    const r = this.boss;
    const near = this.items.filter(it => ITEMS[it.k].load && this.t >= it.lock && dist(it, r) < h.r).sort((a, b) => dist(a, r) - dist(b, r)).slice(0, T.thinkMax);
    for (const it of near) this.grab(r, it);
    r.buffT = T.thinkBuffSec; r.mood = MOOD.RUN; r.moodT = 0;
    this.emit('insight', { x: r.x, y: r.y, n: near.length, from: near.map(it => [it.x, it.y]) });
  }

  // ------------------------------------------------------------ remote commands (hub side)
  command(p, op, a) {
    if (!p || this.over || this.t < -0.5) return;
    switch (op) {
      case OP.GRAB: {
        const i = this.items.findIndex(it => it.id === a);
        if (i < 0) return;
        const it = this.items[i];
        // Generous: posts collect at range and positions arrive late.
        if (dist(p, it) > T.postRange + 250 || this.t < it.lock - 0.6) return;
        if (ITEMS[it.k].load && p.load >= p.mods.maxLoad + 4) return;
        this.grab(p, it, i);
        return;
      }
      case OP.BANK:
        if (dist(p, BASES[0]) < T.baseRadius + 420) this.bank(p);
        return;
      case OP.CAUGHT:
        if ((this.hazards.some(h => h.k === a) || this.t - (this.lastFire ?? -9) < 2.5) && this.t - (p.caughtAt ?? -9) > 1.5) { p.mercyT = 0; p.caughtAt = this.t; this.caught(p, a); }
        return;
      case OP.FIRE:
        if (this.t - p.lastPost > T.postCooldownSec * 0.7) { p.lastPost = this.t; p.postOpen = this.t; }
        return;
      case OP.POST: {
        const r = this.rivals[a];
        if (r && this.t - (p.postOpen ?? -9) < 2) { p.postOpen = -9; this.distract(p, r); }
        return;
      }
      case OP.DISPEL: {
        const h = this.hazards.find(h => h.id === a);
        if (h && (h.k === REFUSE || h.k === LIMIT) && this.t - (p.postOpen ?? -9) < 2) { p.postOpen = -9; this.dispel(p, h); }
        return;
      }
      case OP.SNAG: {
        const r = this.rivals[a];
        if (r && r.load > 0 && r.snagT <= 0 && this.t - p.lastSnag > T.snagGapSec - 0.5 && dist(p, r) < 320) this.snag(p, r);
        return;
      }
      case OP.DODGE:
        if (this.t - p.lastDodge > 1.5 && this.t - (this.lastFire ?? -9) < 2.5) this.dodged(p, a);
        return;
      case OP.VIRAL:
        if (this.hype >= T.hypeMax && this.viralT <= 0) this.startViral(p);
        return;
      case OP.RESCUE: {
        const q = this.players.find(q => q.slot === a);
        if (q && q !== p && q.stuckT > 0 && dist(p, q) < 300) this.rescue(p, q);
        return;
      }
    }
  }
}

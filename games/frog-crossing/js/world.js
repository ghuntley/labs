import { T, biomes, clamp, dirs, pads, random, wrap } from './tuning.js';

export const COLS = T.cols, ROWS = T.rows;
const span = COLS + 5;

function item(kind, offset, len, extra = {}) {
  return { kind, offset, len, ...extra };
}

export function makeCourse(seed, biomeIndex) {
  const rng = random((seed + biomeIndex * 9973) | 0);
  const biome = biomes[biomeIndex % biomes.length];
  const pace = 1 + (biomeIndex % biomes.length) * 0.12 + Math.floor(biomeIndex / biomes.length) * 0.08;
  const lanes = [];
  lanes.push({ y: 0, kind: 'bank' });
  const roadKinds = biome.id === 'highway' ? ['truck', 'bus', 'car', 'ambulance', 'truck']
    : biome.id === 'city' ? ['car', 'taxi', 'bus', 'bike', 'car']
    : biome.id === 'railyard' ? ['truck', 'car', 'bike', 'truck', 'car']
    : ['car', 'bike', 'car', 'bus', 'car'];
  for (let i = 0; i < 5; i++) {
    const dir = i % 2 ? 1 : -1;
    const speed = (1.15 + rng() * 0.85 + i * 0.08) * pace * (roadKinds[i] === 'bike' ? 1.25 : 1);
    const count = roadKinds[i] === 'truck' || roadKinds[i] === 'bus' ? 3 : 4;
    const len = roadKinds[i] === 'truck' ? 2.4 : roadKinds[i] === 'bus' ? 2.1 : roadKinds[i] === 'bike' ? 0.9 : 1.35;
    const gap = (span - count * (len + 1.55)) / count;
    const items = [];
    let cursor = rng() * span;
    for (let n = 0; n < count; n++) {
      items.push(item(roadKinds[i], cursor, len, { hue: Math.floor(rng() * 6) }));
      cursor += len + 1.55 + Math.max(0.4, gap);
    }
    lanes.push({ y: 1 + i, kind: 'road', dir, speed, items });
  }
  lanes.push({ y: T.medianY, kind: 'bank' });
  for (let i = 0; i < 5; i++) {
    const dir = i % 2 ? -1 : 1;
    const turtle = biome.id === 'marsh' || i === 2;
    const speed = (0.7 + rng() * 0.55) * pace;
    const count = turtle ? 4 : 3;
    const len = turtle ? 1.15 : 2.2 + rng() * 0.6;
    const items = [];
    let cursor = rng() * span;
    for (let n = 0; n < count; n++) {
      items.push(item(turtle ? 'turtle' : 'log', cursor, len, { phase: rng() * T.turtlePeriodSec }));
      cursor += len + 1.7;
    }
    lanes.push({ y: 7 + i, kind: 'river', dir, speed, items });
  }
  lanes.push({
    y: 12, kind: 'rail', dir: biomeIndex % 2 ? 1 : -1,
    speed: 7.5 * pace, items: [item('train', 0, 5.4)],
  });
  lanes.push({ y: T.goalY, kind: 'goal' });
  lanes.push({ y: T.winY, kind: 'bank' });
  const flies = [];
  for (let i = 0; i < 6; i++) {
    flies.push({
      x: 1 + Math.floor(rng() * (COLS - 2)),
      y: 1 + Math.floor(rng() * 12),
      bob: rng() * 6.28,
    });
  }
  return { seed, biomeIndex, biome, lanes, flies, pace };
}

export function movers(course, t) {
  const list = [];
  for (const lane of course.lanes) {
    if (!lane.items) continue;
    if (lane.kind === 'rail') {
      const cycle = T.trainWarnSec + T.trainPassSec + T.trainGapSec;
      const u = wrap(t + (course.seed % 17) * 0.13, cycle);
      const warning = u < T.trainWarnSec;
      const passing = u >= T.trainWarnSec && u < T.trainWarnSec + T.trainPassSec;
      let x = -8;
      if (passing) {
        const p = (u - T.trainWarnSec) / T.trainPassSec;
        x = lane.dir > 0 ? -5.4 + p * (COLS + 8) : COLS + 3 - p * (COLS + 8);
      }
      list.push({ kind: 'train', y: lane.y, x, len: 5.4, dir: lane.dir, warning, passing, lane });
      continue;
    }
    for (const it of lane.items) {
      const x = wrap(it.offset + lane.dir * lane.speed * t, span) - 2.2;
      let dive = 0;
      if (it.kind === 'turtle') {
        const cycle = wrap(t + it.phase, T.turtlePeriodSec);
        dive = cycle > T.turtlePeriodSec - T.turtleDiveSec ? 1 : 0;
      }
      list.push({ ...it, x, y: lane.y, dir: lane.dir, dive, lane, speed: lane.speed });
    }
  }
  return list;
}

function overlaps(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export function supportAt(course, t, x, y) {
  const row = Math.round(y);
  const lane = course.lanes[row];
  if (!lane) return null;
  if (lane.kind === 'bank' || lane.kind === 'goal') return { kind: lane.kind, vx: 0 };
  if (lane.kind !== 'river') return { kind: lane.kind, vx: 0 };
  for (const m of movers(course, t)) {
    if (m.y !== row || m.dive) continue;
    if (x + 0.28 > m.x && x - 0.28 < m.x + m.len) return { kind: m.kind, vx: m.dir * m.speed, mover: m };
  }
  return null;
}

function frogBox(frog, scale) {
  const s = 0.5 * scale;
  return { x: frog.x - s, y: frog.y - s, w: s * 2, h: s * 2 };
}

export function hitVehicle(course, t, frog, airborne) {
  if (airborne) return null;
  const box = frogBox(frog, T.hurtboxScale);
  for (const m of movers(course, t)) {
    if (m.kind === 'log' || m.kind === 'turtle') continue;
    if (m.kind === 'train' && !m.passing) continue;
    if (overlaps(box.x, box.y, box.w, box.h, m.x, m.y - 0.38, m.len, 0.76)) return m;
  }
  return null;
}

export function nearMiss(course, t, frog) {
  const box = frogBox(frog, T.hurtboxScale);
  const graze = frogBox(frog, T.hurtboxScale + T.nearMissCells);
  for (const m of movers(course, t)) {
    if (m.kind === 'log' || m.kind === 'turtle') continue;
    if (m.kind === 'train' && !m.passing) continue;
    const hit = overlaps(box.x, box.y, box.w, box.h, m.x, m.y - 0.38, m.len, 0.76);
    const close = overlaps(graze.x, graze.y, graze.w, graze.h, m.x, m.y - 0.38, m.len, 0.76);
    if (close && !hit) return m;
  }
  return null;
}

export function flyAt(course, frog, eaten) {
  for (let i = 0; i < course.flies.length; i++) {
    if (eaten.has(i)) continue;
    const f = course.flies[i];
    const dx = frog.x - f.x, dy = frog.y - f.y;
    if (dx * dx + dy * dy < (0.45 * T.pickupScale) ** 2) return i;
  }
  return -1;
}

export function tongueTarget(course, t, frog, eaten) {
  const d = dirs[frog.facing];
  let best = null;
  for (let i = 0; i < course.flies.length; i++) {
    if (eaten.has(i)) continue;
    const f = course.flies[i];
    const along = (f.x - frog.x) * d.x + (f.y - frog.y) * d.y;
    const side = Math.abs((f.x - frog.x) * d.y - (f.y - frog.y) * d.x);
    if (along > 0.15 && along < T.tongueRangeCells && side < 0.55) {
      if (!best || along < best.along) best = { type: 'fly', i, along };
    }
  }
  if (best) return best;
  for (const m of movers(course, t)) {
    if ((m.kind !== 'log' && m.kind !== 'turtle') || m.dive) continue;
    const cx = m.x + m.len / 2;
    const along = (cx - frog.x) * d.x + (m.y - frog.y) * d.y;
    const side = Math.abs((cx - frog.x) * d.y - (m.y - frog.y) * d.x);
    if (along > 0.2 && along < T.tongueGrabCells + m.len / 2 && side < 0.7) {
      return { type: 'grab', mover: m, along };
    }
  }
  return null;
}

function blankFrog(x, y, extra = {}) {
  return {
    x, y, cx: x, cy: y, facing: 0, hopT: 0, hopDur: 0, fromX: x, fromY: y, toX: x, toY: y,
    airborne: false, leaping: false, charge: 0, charging: false, chargeDir: 0,
    tongueT: 0, tongueCool: 0, squash: 0, lives: T.lives, score: 0, combo: 0, comboT: 0,
    furthest: y, alive: true, deadT: 0, invuln: 0, idleT: 0, riding: null,
    attempt: 1, crossings: 0, biome: 0, timer: T.timerSec, checkpointY: 0,
    bufferDir: -1, bufferT: 0, eaten: new Set(), nearIds: new Set(), won: false,
    ...extra,
  };
}

export class Game {
  constructor({ seed = 1, biome = 0, ai = true } = {}) {
    this.seed = seed;
    this.biome = biome;
    this.course = makeCourse(seed, biome);
    this.t = 0;
    this.player = blankFrog(T.startX, T.startY);
    this.events = [];
    this.over = false;
    this.paused = false;
    this.rivals = ai ? makeAi(seed) : [];
    this.particles = [];
  }
  emit(type, extra) { this.events.push({ type, ...extra }); }
  resetCourse(keepScore) {
    const score = keepScore ? this.player.score : 0;
    const crossings = this.player.crossings;
    const lives = keepScore ? this.player.lives : T.lives;
    const attempt = this.player.attempt + (keepScore ? 0 : 1);
    this.course = makeCourse(this.seed, this.biome);
    this.player = blankFrog(T.startX, T.startY, { score, crossings, lives, attempt, biome: this.biome });
    this.rivals = makeAi(this.seed + this.biome * 13);
    this.t = 0;
  }
  press(dir) {
    const p = this.player;
    if (this.over || this.paused || !p.alive) return;
    if (p.hopT > 0) { p.bufferDir = dir; p.bufferT = T.hopBufferSec; return; }
    p.charging = true; p.chargeDir = dir; p.charge = 0; p.facing = dir;
  }
  release() {
    const p = this.player;
    if (!p.charging || this.over || this.paused || !p.alive) { p.charging = false; return; }
    const dir = p.chargeDir, held = p.charge;
    p.charging = false;
    let cells = 1;
    if (held >= T.leapThreeSec) cells = 3;
    else if (held >= T.leapTwoSec) cells = 2;
    this.hop(dir, cells);
  }
  hop(dir, cells = 1) {
    const p = this.player;
    if (this.over || this.paused || !p.alive || p.hopT > 0) {
      if (p.alive && p.hopT > 0) { p.bufferDir = dir; p.bufferT = T.hopBufferSec; }
      return false;
    }
    const d = dirs[dir];
    const tx = clamp(Math.round(p.x) + d.x * cells, 0, COLS - 1);
    const ty = clamp(Math.round(p.y) + d.y * cells, 0, ROWS - 1);
    if (tx === Math.round(p.x) && ty === Math.round(p.y)) { this.emit('refuse'); return false; }
    p.facing = dir;
    p.fromX = p.x; p.fromY = p.y; p.toX = tx; p.toY = ty;
    p.hopDur = cells > 1 ? T.leapDurationSec : T.hopDurationSec;
    p.hopT = p.hopDur; p.airborne = true; p.leaping = cells > 1;
    p.squash = -T.takeoffStretch; p.idleT = 0; p.riding = null;
    this.emit(cells > 1 ? 'leap' : 'hop', { cells });
    return true;
  }
  tongue() {
    const p = this.player;
    if (this.over || this.paused || !p.alive || p.tongueCool > 0 || p.hopT > 0) {
      if (p.alive) this.emit('refuse');
      return false;
    }
    p.tongueT = T.tongueDurationSec; p.tongueCool = T.tongueCooldownSec;
    const target = tongueTarget(this.course, this.t, p, p.eaten);
    this.emit('tongue');
    if (target?.type === 'fly') {
      p.eaten.add(target.i);
      this.award(T.flyScore, 'fly');
      this.emit('fly', { i: target.i });
    } else if (target?.type === 'grab') {
      const m = target.mover;
      p.x = clamp(m.x + m.len / 2, 0.3, COLS - 1.3);
      p.y = m.y; p.cx = Math.round(p.x); p.cy = m.y;
      this.emit('grab');
    }
    return true;
  }
  award(base, why) {
    const p = this.player;
    p.combo = p.comboT > 0 ? p.combo + 1 : 1;
    p.comboT = T.comboWindowSec;
    p.score += base * Math.min(8, p.combo);
    this.emit('score', { why, combo: p.combo });
  }
  kill(why) {
    const p = this.player;
    if (!p.alive || p.invuln > 0) return;
    p.alive = false; p.deadT = T.deathHoldSec + T.respawnDelaySec; p.lives -= 1; p.combo = 0;
    this.emit('death', { why });
    if (p.lives <= 0) this.over = true;
  }
  land() {
    const p = this.player;
    p.x = p.toX; p.y = p.toY; p.cx = p.toX; p.cy = p.toY;
    p.airborne = false; p.leaping = false; p.hopT = 0; p.squash = T.landSquash;
    this.emit('land');
    if (p.y > p.furthest) {
      const gained = p.y - p.furthest;
      p.furthest = p.y;
      this.award(T.rowScore * gained, 'row');
    }
    const lane = this.course.lanes[Math.round(p.y)];
    if (lane?.kind === 'river') {
      const hold = supportAt(this.course, this.t, p.x, p.y);
      if (!hold) return this.kill('splash');
      p.riding = hold;
    } else p.riding = null;
    if (hitVehicle(this.course, this.t, p, false)) return this.kill('traffic');
    const miss = nearMiss(this.course, this.t, p);
    if (miss) {
      const id = `${miss.kind}:${miss.x.toFixed(1)}:${this.t.toFixed(1)}`;
      if (!p.nearIds.has(id)) { p.nearIds.add(id); this.award(T.nearMissScore, 'near'); this.emit('near'); }
    }
    const fly = flyAt(this.course, p, p.eaten);
    if (fly >= 0) { p.eaten.add(fly); this.award(T.flyScore, 'fly'); this.emit('fly', { i: fly }); }
    if (Math.round(p.y) >= T.goalY && pads.includes(Math.round(p.x))) this.cross();
    if (p.bufferT > 0 && p.bufferDir >= 0) {
      const dir = p.bufferDir; p.bufferDir = -1; p.bufferT = 0;
      this.hop(dir, 1);
    }
  }
  cross() {
    const p = this.player;
    const bonus = Math.round(p.timer * T.timeBonus);
    p.crossings += 1;
    p.score += T.crossScore * (1 + this.biome) + bonus;
    this.biome += 1;
    p.biome = this.biome;
    this.emit('cross', { biome: this.biome, bonus });
    const score = p.score, crossings = p.crossings, lives = Math.min(T.lives, p.lives + 1), attempt = p.attempt;
    this.course = makeCourse(this.seed, this.biome);
    this.player = blankFrog(T.startX, T.startY, { score, crossings, lives, attempt, biome: this.biome });
    this.rivals = makeAi(this.seed + this.biome * 13);
    this.t = 0;
  }
  respawn() {
    const p = this.player;
    const y = p.checkpointY;
    Object.assign(p, blankFrog(T.startX, y, {
      score: p.score, lives: p.lives, attempt: p.attempt, crossings: p.crossings,
      biome: this.biome, furthest: y, checkpointY: y, invuln: T.invulnAfterHitSec,
    }));
    this.emit('respawn');
  }
  step(dt) {
    if (this.paused) return;
    this.events = [];
    this.t += dt;
    const p = this.player;
    if (p.comboT > 0) p.comboT -= dt; else p.combo = 0;
    if (p.tongueT > 0) p.tongueT -= dt;
    if (p.tongueCool > 0) p.tongueCool -= dt;
    if (p.invuln > 0) p.invuln -= dt;
    if (p.bufferT > 0) p.bufferT -= dt; else p.bufferDir = -1;
    p.squash += (0 - p.squash) * Math.min(1, dt / T.squashRecoverSec);
    if (p.charging) p.charge = Math.min(T.leapChargeMaxSec, p.charge + dt);
    if (!p.alive) {
      p.deadT -= dt;
      if (p.deadT <= 0 && !this.over) this.respawn();
      this.stepAi(dt);
      return;
    }
    if (p.hopT > 0) {
      p.hopT -= dt;
      const u = 1 - Math.max(0, p.hopT) / p.hopDur;
      const ease = u * u * (3 - 2 * u);
      p.x = p.fromX + (p.toX - p.fromX) * ease;
      p.y = p.fromY + (p.toY - p.fromY) * ease;
      if (p.hopT <= 0) this.land();
    } else {
      p.idleT += dt;
      const hold = supportAt(this.course, this.t, p.x, p.y);
      const lane = this.course.lanes[Math.round(p.y)];
      if (lane?.kind === 'river') {
        if (!hold) return this.kill('splash');
        p.x += hold.vx * dt;
        p.riding = hold;
        if (p.x < -0.4 || p.x > COLS - 0.6) return this.kill('drift');
      }
      if (Math.round(p.y) >= T.medianY) p.checkpointY = T.medianY;
      if (hitVehicle(this.course, this.t, p, false)) this.kill('traffic');
      else {
        const miss = nearMiss(this.course, this.t, p);
        if (miss) this.emit('whoosh');
      }
    }
    p.timer -= dt;
    if (p.timer <= 0 && p.alive) this.kill('time');
    this.stepAi(dt);
  }
  stepAi(dt) {
    for (const r of this.rivals) stepRival(r, this.course, this.t, dt);
  }
  snapshot() {
    const p = this.player;
    return {
      x: Math.round(p.x * 100), y: Math.round(p.y * 100), f: p.facing,
      a: !p.alive ? 4 : p.tongueT > 0 ? 3 : p.leaping ? 2 : p.hopT > 0 ? 1 : p.won ? 5 : 0,
      s: p.score, l: Math.max(0, p.lives), b: this.biome, k: p.crossings, n: p.attempt,
    };
  }
}

function makeAi(seed) {
  const rng = random(seed ^ 0x9e3779b9);
  const names = ['Pip', 'Moss', 'Nori', 'Bramble'];
  return Array.from({ length: T.aiCount }, (_, i) => ({
    name: names[i], x: 2 + i * 3, y: 0, facing: 0, hopT: 0, wait: 0.2 + rng() * 0.6,
    hue: i, alive: true, think: 0, score: 0,
  }));
}

function stepRival(r, course, t, dt) {
  if (!r.alive) { r.wait -= dt; if (r.wait <= 0) { r.alive = true; r.x = 6; r.y = 0; } return; }
  if (r.hopT > 0) { r.hopT -= dt; return; }
  r.wait -= dt;
  const hold = supportAt(course, t, r.x, r.y);
  const lane = course.lanes[Math.round(r.y)];
  if (lane?.kind === 'river') {
    if (!hold) { r.alive = false; r.wait = 0.8; return; }
    r.x += hold.vx * dt;
  }
  if (hitVehicle(course, t, r, false)) { r.alive = false; r.wait = 0.8; return; }
  if (r.wait > 0) return;
  const ny = Math.min(ROWS - 1, Math.round(r.y) + 1);
  const probe = { x: r.x, y: ny };
  const nextLane = course.lanes[ny];
  let safe = true;
  if (nextLane?.kind === 'road' || nextLane?.kind === 'rail') safe = !hitVehicle(course, t + 0.18, probe, false);
  if (nextLane?.kind === 'river') safe = !!supportAt(course, t + 0.2, r.x, ny);
  if (safe) {
    r.y = ny; r.hopT = T.hopDurationSec; r.score += T.rowScore;
    if (ny >= T.goalY) { r.y = 0; r.score += T.crossScore; }
  }
  r.wait = 0.16 + (r.hue % 3) * 0.05;
}

export function laneGapSafe(course, y, x, t) {
  const frog = { x, y };
  return !hitVehicle(course, t, frog, false);
}

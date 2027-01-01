import { T } from './tuning.js';
import {
  DISEASE, POWER, TILE, buildArena, idx, inBounds, solid, walkable,
} from './maps.js';

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const POWER_LIST = [
  POWER.bomb, POWER.flame, POWER.gold, POWER.skate, POWER.kick, POWER.punch,
  POWER.glove, POWER.line, POWER.jelly, POWER.remote, POWER.random, POWER.disease,
];

export function tileOf(v) {
  return Math.max(0, Math.min(Math.floor(v), 99));
}

function chebyshev(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

export class Match {
  constructor(opts = {}) {
    this.seed = opts.seed ?? 1;
    this.arenaId = opts.arenaId ?? 'garden';
    this.winRounds = opts.winRounds ?? T.matchWinRounds;
    this.playerCount = Math.max(2, Math.min(10, opts.playerCount ?? 8));
    this.suddenDeathMs = opts.suddenDeathMs ?? T.suddenDeathMs;
    this.round = 0;
    this.time = 0;
    this.phase = 'intro';
    this.phaseT = T.roundIntroMs / 1000;
    this.winner = -1;
    this.matchWinner = -1;
    this.events = [];
    this.players = [];
    this.resetRoster(opts.roster);
    this.beginRound();
  }

  resetRoster(roster) {
    const names = ['White', 'Black', 'Red', 'Blue', 'Green', 'Yellow', 'Pink', 'Cyan', 'Orange', 'Purple'];
    this.players = [];
    for (let i = 0; i < this.playerCount; i++) {
      const spec = roster?.[i] ?? {};
      this.players.push({
        id: i,
        name: spec.name ?? names[i],
        bot: spec.bot ?? i > 0,
        remote: !!spec.remote,
        difficulty: spec.difficulty ?? 'normal',
        seatId: spec.seatId ?? 0,
        x: 1.5, y: 1.5, dir: 2,
        alive: true, ghost: false,
        wins: 0, kills: 0,
        bombsMax: 1, bombsOut: 0, flame: 1, skates: 0,
        kick: false, punch: false, glove: false, line: false, jelly: false, remote: false, gold: false,
        disease: DISEASE.none, diseaseT: 0,
        passBomb: -1, invuln: 0, air: 0, warpCd: 0,
        bombBuf: 0, actBuf: 0, wishX: 0, wishY: 0,
        heldBomb: -1, vx: 0, vy: 0,
      });
    }
  }

  beginRound() {
    this.round += 1;
    this.time = 0;
    this.phase = 'intro';
    this.phaseT = T.roundIntroMs / 1000;
    this.winner = -1;
    this.events.push({ type: 'round', round: this.round });
    const built = buildArena(this.arenaId, (this.seed + this.round * 9973) >>> 0, this.playerCount);
    this.arena = built.arena;
    this.tiles = built.tiles;
    this.spawns = built.spawns;
    this.warps = built.warps;
    this.rng = built.rng;
    this.bombs = [];
    this.blasts = [];
    this.pickups = [];
    this.hidden = new Map();
    this.wallRing = 0;
    this.nextWall = this.suddenDeathMs / 1000;
    this.ghostClock = 0;
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      const [sx, sy] = this.spawns[i];
      Object.assign(p, {
        x: sx + 0.5, y: sy + 0.5, dir: sy < 5 ? 2 : 0,
        alive: true, ghost: false,
        bombsMax: 1, bombsOut: 0, flame: 1, skates: 0,
        kick: false, punch: false, glove: false, line: false, jelly: false, remote: false, gold: false,
        disease: DISEASE.none, diseaseT: 0,
        passBomb: -1, invuln: T.spawnShieldMs / 1000, air: 0, warpCd: 0,
        bombBuf: 0, actBuf: 0, wishX: 0, wishY: 0, heldBomb: -1,
      });
    }
  }

  emit(type, data) {
    this.events.push({ type, ...data });
  }

  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  living() {
    return this.players.filter(p => p.alive && !p.ghost);
  }

  bombAt(tx, ty) {
    return this.bombs.find(b => !b.held && tileOf(b.x) === tx && tileOf(b.y) === ty);
  }

  tile(x, y) {
    if (!inBounds(x, y)) return TILE.pillar;
    return this.tiles[idx(x, y)];
  }

  blocked(px, py, player, radius = T.playerRadius) {
    const minX = Math.floor(px - radius), maxX = Math.floor(px + radius);
    const minY = Math.floor(py - radius), maxY = Math.floor(py + radius);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (!inBounds(x, y) || solid(this.tile(x, y))) {
          const cx = Math.max(x, Math.min(px, x + 1));
          const cy = Math.max(y, Math.min(py, y + 1));
          if ((px - cx) ** 2 + (py - cy) ** 2 < radius * radius) return true;
        }
        const bomb = this.bombAt(x, y);
        if (bomb && bomb.id !== player.passBomb && player.heldBomb !== bomb.id) {
          const cx = Math.max(x, Math.min(px, x + 1));
          const cy = Math.max(y, Math.min(py, y + 1));
          if ((px - cx) ** 2 + (py - cy) ** 2 < radius * radius) return true;
        }
      }
    }
    return false;
  }

  setWish(id, dx, dy) {
    const p = this.players[id];
    if (!p) return;
    if (p.disease === DISEASE.reverse) {
      dx = -dx;
      dy = -dy;
    }
    p.wishX = dx;
    p.wishY = dy;
  }

  pressBomb(id) {
    const p = this.players[id];
    if (p) p.bombBuf = T.bombBufferMs / 1000;
  }

  pressAction(id) {
    const p = this.players[id];
    if (p) p.actBuf = T.actionBufferMs / 1000;
  }

  speedOf(p) {
    let tiles = T.walkTilesPerSec + p.skates * T.skateTilesPerSec;
    if (p.disease === DISEASE.slow) tiles *= 0.55;
    if (p.disease === DISEASE.haste) tiles *= 1.45;
    return tiles;
  }

  fuseOf(p) {
    if (p.disease === DISEASE.short) return T.shortFuseMs / 1000;
    if (p.disease === DISEASE.long) return T.longFuseMs / 1000;
    return T.fuseMs / 1000;
  }

  tryMove(p, dt) {
    if (p.air > 0) return;
    let dx = p.wishX, dy = p.wishY;
    if (dx && dy) {
      if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
      else dx = 0;
    }
    if (dx) p.dir = dx > 0 ? 1 : 3;
    else if (dy) p.dir = dy > 0 ? 2 : 0;
    const speed = this.speedOf(p) * dt;
    this.slide(p, dx * speed, 0);
    this.slide(p, 0, dy * speed);
    this.applyFloor(p, dt);
    if (p.passBomb >= 0) {
      const bomb = this.bombs.find(b => b.id === p.passBomb);
      if (!bomb || chebyshev(p.x, p.y, bomb.x, bomb.y) > 0.7) p.passBomb = -1;
    }
  }

  slide(p, mx, my) {
    if (!mx && !my) return;
    const nx = p.x + mx, ny = p.y + my;
    if (!this.blocked(nx, ny, p)) {
      p.x = nx;
      p.y = ny;
      this.maybeKick(p, mx, my);
      return;
    }
    const grace = T.turnGraceTiles;
    if (mx) {
      const ty = Math.round(p.y - 0.5) + 0.5;
      if (Math.abs(p.y - ty) <= grace && !this.blocked(nx, ty, p)) {
        p.y += Math.sign(ty - p.y) * Math.min(Math.abs(ty - p.y), Math.abs(mx) * 1.4);
        if (!this.blocked(p.x + mx, p.y, p)) p.x += mx;
        return;
      }
    }
    if (my) {
      const tx = Math.round(p.x - 0.5) + 0.5;
      if (Math.abs(p.x - tx) <= grace && !this.blocked(tx, ny, p)) {
        p.x += Math.sign(tx - p.x) * Math.min(Math.abs(tx - p.x), Math.abs(my) * 1.4);
        if (!this.blocked(p.x, p.y + my, p)) p.y += my;
      }
    }
  }

  maybeKick(p, mx, my) {
    if (!p.kick || p.heldBomb >= 0) return;
    const dir = mx ? (mx > 0 ? 1 : 3) : my > 0 ? 2 : 0;
    const [dx, dy] = DIRS[dir];
    const tx = tileOf(p.x) + dx, ty = tileOf(p.y) + dy;
    const bomb = this.bombAt(tx, ty);
    if (!bomb || bomb.slide) return;
    const nx = tx + dx, ny = ty + dy;
    if (!inBounds(nx, ny) || solid(this.tile(nx, ny)) || this.bombAt(nx, ny)) return;
    bomb.slide = dir;
    bomb.jelly = p.jelly || bomb.jelly;
    this.emit('kick', { id: p.id });
  }

  applyFloor(p, dt) {
    const tile = this.tile(tileOf(p.x), tileOf(p.y));
    const convey = {
      [TILE.conveyN]: [0, -1], [TILE.conveyE]: [1, 0], [TILE.conveyS]: [0, 1], [TILE.conveyW]: [-1, 0],
    }[tile];
    if (convey) this.slide(p, convey[0] * T.conveyorTilesPerSec * dt, convey[1] * T.conveyorTilesPerSec * dt);
    const arrow = {
      [TILE.arrowN]: [0, -1], [TILE.arrowE]: [1, 0], [TILE.arrowS]: [0, 1], [TILE.arrowW]: [-1, 0],
    }[tile];
    if (arrow && !p.wishX && !p.wishY) this.slide(p, arrow[0] * T.walkTilesPerSec * dt, arrow[1] * T.walkTilesPerSec * dt);
    if (tile === TILE.trampoline && p.air <= 0 && p.warpCd <= 0) {
      p.air = T.trampolineAirMs / 1000;
      p.warpCd = 0.2;
      this.emit('bounce', { id: p.id });
    }
    if (tile === TILE.warp && p.warpCd <= 0 && this.warps.length > 1) {
      const here = this.warps.findIndex(([x, y]) => x === tileOf(p.x) && y === tileOf(p.y));
      const dest = this.warps[(here + 1) % this.warps.length];
      if (dest) {
        p.x = dest[0] + 0.5;
        p.y = dest[1] + 0.5;
        p.warpCd = T.warpCooldownMs / 1000;
        this.emit('warp', { id: p.id });
      }
    }
  }

  dropBomb(p) {
    if (!p.alive || p.ghost || p.heldBomb >= 0) return false;
    if (p.disease === DISEASE.nobomb) return false;
    if (p.bombsOut >= p.bombsMax) return false;
    const tx = tileOf(p.x), ty = tileOf(p.y);
    if (this.bombAt(tx, ty) || solid(this.tile(tx, ty))) return false;
    const bomb = {
      id: (this.nextBombId = (this.nextBombId ?? 1) + 1),
      owner: p.id, x: tx + 0.5, y: ty + 0.5,
      fuse: p.remote ? 99 : this.fuseOf(p),
      flame: p.gold ? 12 : p.flame,
      slide: -1, jelly: p.jelly, held: false, remote: p.remote,
    };
    this.bombs.push(bomb);
    p.bombsOut += 1;
    p.passBomb = bomb.id;
    this.emit('bomb', { id: p.id, x: tx, y: ty });
    if (p.line) {
      let cx = tx, cy = ty;
      const [dx, dy] = DIRS[p.dir];
      while (p.bombsOut < p.bombsMax) {
        cx += dx;
        cy += dy;
        if (!inBounds(cx, cy) || solid(this.tile(cx, cy)) || this.bombAt(cx, cy)) break;
        this.bombs.push({
          id: (this.nextBombId = this.nextBombId + 1),
          owner: p.id, x: cx + 0.5, y: cy + 0.5,
          fuse: bomb.fuse, flame: bomb.flame, slide: -1, jelly: p.jelly, held: false, remote: p.remote,
        });
        p.bombsOut += 1;
      }
    }
    return true;
  }

  useAction(p) {
    if (p.ghost) {
      this.ghostToss(p);
      return;
    }
    if (p.remote) {
      const mine = this.bombs.filter(b => b.owner === p.id && b.remote && !b.held);
      if (mine.length) {
        mine[0].fuse = 0;
        this.emit('remote', { id: p.id });
        return;
      }
    }
    if (p.glove) {
      if (p.heldBomb >= 0) {
        this.throwHeld(p);
        return;
      }
      const bomb = this.bombAt(tileOf(p.x), tileOf(p.y));
      if (bomb) {
        bomb.held = true;
        p.heldBomb = bomb.id;
        this.emit('glove', { id: p.id });
        return;
      }
    }
    if (p.punch) this.punchBomb(p);
  }

  throwHeld(p) {
    const bomb = this.bombs.find(b => b.id === p.heldBomb);
    p.heldBomb = -1;
    if (!bomb) return;
    bomb.held = false;
    const [dx, dy] = DIRS[p.dir];
    let tx = tileOf(p.x) + dx, ty = tileOf(p.y) + dy;
    for (let i = 0; i < 4; i++) {
      if (inBounds(tx, ty) && walkable(this.tile(tx, ty)) && !this.bombAt(tx, ty)) {
        bomb.x = tx + 0.5;
        bomb.y = ty + 0.5;
        this.emit('throw', { id: p.id });
        return;
      }
      tx += dx;
      ty += dy;
    }
    bomb.x = tileOf(p.x) + 0.5;
    bomb.y = tileOf(p.y) + 0.5;
  }

  punchBomb(p) {
    const [dx, dy] = DIRS[p.dir];
    const bomb = this.bombAt(tileOf(p.x) + dx, tileOf(p.y) + dy);
    if (!bomb) return;
    let tx = tileOf(bomb.x) + dx, ty = tileOf(bomb.y) + dy;
    while (inBounds(tx, ty) && (solid(this.tile(tx, ty)) || this.bombAt(tx, ty))) {
      tx += dx;
      ty += dy;
    }
    if (!inBounds(tx, ty) || !walkable(this.tile(tx, ty))) return;
    bomb.x = tx + 0.5;
    bomb.y = ty + 0.5;
    bomb.slide = -1;
    this.emit('punch', { id: p.id });
  }

  ghostToss(p) {
    const edges = [];
    for (let x = 1; x < T.cols - 1; x++) edges.push([x, 1], [x, T.rows - 2]);
    for (let y = 2; y < T.rows - 2; y++) edges.push([1, y], [T.cols - 2, y]);
    const spot = edges[Math.floor(this.rng() * edges.length)];
    if (!spot || this.bombAt(spot[0], spot[1]) || solid(this.tile(spot[0], spot[1]))) return;
    this.bombs.push({
      id: (this.nextBombId = (this.nextBombId ?? 1) + 1),
      owner: p.id, x: spot[0] + 0.5, y: spot[1] + 0.5,
      fuse: T.fuseMs / 1000, flame: 2, slide: -1, jelly: false, held: false, remote: false, ghost: true,
    });
    this.emit('ghostbomb', { id: p.id });
  }

  moveBombs(dt) {
    for (const bomb of this.bombs) {
      if (bomb.held || bomb.slide < 0) continue;
      const [dx, dy] = DIRS[bomb.slide];
      const nx = bomb.x + dx * T.kickTilesPerSec * dt;
      const ny = bomb.y + dy * T.kickTilesPerSec * dt;
      const tx = tileOf(nx + dx * T.bombRadius), ty = tileOf(ny + dy * T.bombRadius);
      const hit = !inBounds(tx, ty) || solid(this.tile(tx, ty)) ||
        this.bombs.some(o => o !== bomb && !o.held && tileOf(o.x) === tx && tileOf(o.y) === ty);
      if (hit) {
        if (bomb.jelly) bomb.slide = (bomb.slide + 2) % 4;
        else {
          bomb.slide = -1;
          bomb.x = tileOf(bomb.x) + 0.5;
          bomb.y = tileOf(bomb.y) + 0.5;
        }
      } else {
        bomb.x = nx;
        bomb.y = ny;
      }
    }
  }

  blastCells(bomb) {
    const cells = [[tileOf(bomb.x), tileOf(bomb.y)]];
    for (const [dx, dy] of DIRS) {
      for (let i = 1; i <= bomb.flame; i++) {
        const x = tileOf(bomb.x) + dx * i, y = tileOf(bomb.y) + dy * i;
        if (!inBounds(x, y)) break;
        const tile = this.tile(x, y);
        if (tile === TILE.pillar || tile === TILE.wall) break;
        cells.push([x, y]);
        if (tile === TILE.brick) break;
      }
    }
    return cells;
  }

  detonate(bomb, chain = new Set()) {
    if (chain.has(bomb.id)) return;
    chain.add(bomb.id);
    const owner = this.players[bomb.owner];
    if (owner && !bomb.ghost) owner.bombsOut = Math.max(0, owner.bombsOut - 1);
    const cells = this.blastCells(bomb);
    this.emit('blast', { x: tileOf(bomb.x), y: tileOf(bomb.y), flame: bomb.flame });
    for (const [x, y] of cells) {
      this.blasts.push({ x, y, life: T.blastLifeMs / 1000, owner: bomb.owner });
      if (this.tile(x, y) === TILE.brick) {
        this.tiles[idx(x, y)] = TILE.empty;
        this.maybeDrop(x, y);
      }
      const other = this.bombAt(x, y);
      if (other && other.id !== bomb.id) other.fuse = 0;
      const pickup = this.pickups.findIndex(p => p.x === x && p.y === y);
      if (pickup >= 0) this.pickups.splice(pickup, 1);
    }
    this.bombs = this.bombs.filter(b => b.id !== bomb.id);
    for (const next of [...this.bombs]) {
      if (next.fuse <= 0) this.detonate(next, chain);
    }
  }

  maybeDrop(x, y) {
    if (this.rng() > 0.38) return;
    const kind = POWER_LIST[Math.floor(this.rng() * POWER_LIST.length)];
    this.pickups.push({ x, y, kind });
  }

  applyPower(p, kind) {
    if (kind === POWER.random) kind = POWER_LIST[Math.floor(this.rng() * 10)];
    if (kind === POWER.bomb) p.bombsMax = Math.min(8, p.bombsMax + 1);
    else if (kind === POWER.flame) p.flame = Math.min(10, p.flame + 1);
    else if (kind === POWER.gold) {
      p.gold = true;
      p.flame = 12;
    } else if (kind === POWER.skate) p.skates = Math.min(T.skateCap, p.skates + 1);
    else if (kind === POWER.kick) p.kick = true;
    else if (kind === POWER.punch) p.punch = true;
    else if (kind === POWER.glove) p.glove = true;
    else if (kind === POWER.line) p.line = true;
    else if (kind === POWER.jelly) p.jelly = true;
    else if (kind === POWER.remote) p.remote = true;
    else if (kind === POWER.disease) this.infect(p, 1 + Math.floor(this.rng() * 7));
    this.emit('pickup', { id: p.id, kind });
  }

  infect(p, disease) {
    p.disease = disease;
    p.diseaseT = T.diseaseMs / 1000;
    this.emit('disease', { id: p.id, disease });
  }

  kill(p, by) {
    if (!p.alive || p.ghost || p.invuln > 0) return;
    p.alive = false;
    p.ghost = false;
    this.emit('death', { id: p.id, by });
    if (by >= 0 && by !== p.id && this.players[by]) this.players[by].kills += 1;
  }

  collect(p) {
    const i = this.pickups.findIndex(item =>
      Math.hypot(item.x + 0.5 - p.x, item.y + 0.5 - p.y) <= T.pickupRadius);
    if (i < 0) return;
    const item = this.pickups.splice(i, 1)[0];
    this.applyPower(p, item.kind);
  }

  step(dt) {
    if (this.phase === 'intro' || this.phase === 'outro') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) {
        if (this.phase === 'intro') this.phase = 'fight';
        else if (this.matchWinner >= 0) this.phase = 'match';
        else this.beginRound();
      }
      return;
    }
    if (this.phase !== 'fight') return;
    this.time += dt;
    for (const p of this.players) {
      p.bombBuf = Math.max(0, p.bombBuf - dt);
      p.actBuf = Math.max(0, p.actBuf - dt);
      p.invuln = Math.max(0, p.invuln - dt);
      p.warpCd = Math.max(0, p.warpCd - dt);
      if (p.air > 0) p.air = Math.max(0, p.air - dt);
      if (p.diseaseT > 0) {
        p.diseaseT -= dt;
        if (p.diseaseT <= 0) p.disease = DISEASE.none;
      }
      if (p.ghost) {
        p.x = Math.max(0.4, Math.min(T.cols - 0.4, p.x + p.wishX * 4.2 * dt));
        p.y = Math.max(0.4, Math.min(T.rows - 0.4, p.y + p.wishY * 4.2 * dt));
        if (p.bombBuf > 0 || p.actBuf > 0) {
          this.ghostToss(p);
          p.bombBuf = 0;
          p.actBuf = 0;
        }
        continue;
      }
      if (!p.alive) continue;
      if (p.remote && !p.wishX && !p.wishY) { /* keep remote fuse frozen below */ }
      this.tryMove(p, dt);
      if (p.disease === DISEASE.diarrhea) this.dropBomb(p);
      if (p.bombBuf > 0 && this.dropBomb(p)) p.bombBuf = 0;
      if (p.actBuf > 0) {
        this.useAction(p);
        p.actBuf = 0;
      }
      this.collect(p);
    }
    this.moveBombs(dt);
    for (const bomb of this.bombs) {
      if (bomb.held) {
        const owner = this.players[bomb.owner];
        if (owner) {
          bomb.x = owner.x;
          bomb.y = owner.y;
        }
        continue;
      }
      const owner = this.players[bomb.owner];
      if (!(owner?.remote && bomb.remote)) bomb.fuse -= dt;
    }
    for (const bomb of [...this.bombs]) {
      if (bomb.fuse <= 0) this.detonate(bomb);
    }
    for (const blast of this.blasts) blast.life -= dt;
    this.blasts = this.blasts.filter(b => b.life > 0);
    for (const p of this.players) {
      if (!p.alive || p.ghost || p.air > 0) continue;
      const hit = this.blasts.find(b =>
        Math.hypot(b.x + 0.5 - p.x, b.y + 0.5 - p.y) < T.hurtRadius + 0.42);
      if (hit) this.kill(p, hit.owner);
    }
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i], b = this.players[j];
        if (!a.alive || !b.alive || a.ghost || b.ghost) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) > 0.55) continue;
        if (a.disease && !b.disease) this.infect(b, a.disease);
        else if (b.disease && !a.disease) this.infect(a, b.disease);
      }
    }
    if (this.time >= this.nextWall) this.closeWall();
    this.ghostClock += dt;
    for (const p of this.players) {
      if (!p.alive && !p.ghost && this.ghostClock > 0) {
        p.deadFor = (p.deadFor ?? 0) + dt;
        if (p.deadFor >= T.ghostDelayMs / 1000) {
          p.ghost = true;
          p.x = 0.5;
          p.y = 0.5 + p.id * 0.2;
          this.emit('ghost', { id: p.id });
        }
      }
    }
    const live = this.living();
    if (live.length <= 1) this.endRound(live[0]?.id ?? -1);
  }

  closeWall() {
    this.wallRing += 1;
    this.nextWall += T.wallStepMs / 1000 * 8;
    const ring = this.wallRing;
    const cells = [];
    for (let x = ring; x < T.cols - ring; x++) cells.push([x, ring], [x, T.rows - 1 - ring]);
    for (let y = ring + 1; y < T.rows - 1 - ring; y++) cells.push([ring, y], [T.cols - 1 - ring, y]);
    // Spiral order approximation: walk clockwise from top-left of this ring.
    const path = [];
    const left = ring, right = T.cols - 1 - ring, top = ring, bot = T.rows - 1 - ring;
    if (left > right || top > bot) return;
    for (let x = left; x <= right; x++) path.push([x, top]);
    for (let y = top + 1; y <= bot; y++) path.push([right, y]);
    for (let x = right - 1; x >= left; x--) path.push([x, bot]);
    for (let y = bot - 1; y > top; y--) path.push([left, y]);
    const [x, y] = path[Math.min(path.length - 1, (this.wallCursor = (this.wallCursor ?? -1) + 1) % path.length)] ?? [];
    if (x == null) return;
    this.tiles[idx(x, y)] = TILE.wall;
    this.bombs = this.bombs.filter(b => tileOf(b.x) !== x || tileOf(b.y) !== y);
    this.pickups = this.pickups.filter(p => p.x !== x || p.y !== y);
    for (const p of this.players) {
      if (p.alive && !p.ghost && tileOf(p.x) === x && tileOf(p.y) === y) this.kill(p, -1);
    }
    this.emit('wall', { x, y });
    if (this.wallCursor % path.length === path.length - 1) this.wallCursor = -1;
    void cells;
  }

  endRound(winner) {
    if (this.phase !== 'fight') return;
    this.phase = 'outro';
    this.phaseT = T.roundOutroMs / 1000;
    this.winner = winner;
    if (winner >= 0) {
      this.players[winner].wins += 1;
      if (this.players[winner].wins >= this.winRounds) {
        this.matchWinner = winner;
      }
    }
    this.emit('win', { id: winner, match: this.matchWinner >= 0 });
  }
}

export function snapshot(match, playerId) {
  const p = match.players[playerId];
  if (!p) return null;
  const flags =
    (p.kick ? 1 : 0) | (p.punch ? 2 : 0) | (p.glove ? 4 : 0) | (p.line ? 8 : 0) |
    (p.jelly ? 16 : 0) | (p.remote ? 32 : 0) | (p.gold ? 64 : 0) | (p.ghost ? 128 : 0);
  return {
    x: Math.round(p.x * 100),
    y: Math.round(p.y * 100),
    d: p.dir,
    hp: p.alive || p.ghost ? (p.ghost ? 2 : 1) : 0,
    k: p.kills,
    w: p.wins,
    b: p.bombsMax,
    f: p.flame,
    p: flags,
    s: p.disease,
    n: p.bombsOut,
    r: match.round,
  };
}

import { T } from './tuning.js';
import { TILE, idx, inBounds, solid, walkable } from './maps.js';
import { tileOf } from './sim.js';

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function thinkMs(level) {
  if (level === 'easy') return T.botThinkMsEasy;
  if (level === 'hard') return T.botThinkMsHard;
  return T.botThinkMsNormal;
}

function dangerMap(match, horizon) {
  const danger = new Float32Array(T.cols * T.rows);
  danger.fill(99);
  const mark = (bomb, time) => {
    const flame = bomb.flame;
    const cells = [[tileOf(bomb.x), tileOf(bomb.y)]];
    for (const [dx, dy] of DIRS) {
      for (let i = 1; i <= flame; i++) {
        const x = tileOf(bomb.x) + dx * i, y = tileOf(bomb.y) + dy * i;
        if (!inBounds(x, y)) break;
        const tile = match.tile(x, y);
        if (tile === TILE.pillar || tile === TILE.wall) break;
        cells.push([x, y]);
        if (tile === TILE.brick) break;
      }
    }
    for (const [x, y] of cells) {
      const i = idx(x, y);
      danger[i] = Math.min(danger[i], time);
    }
  };
  for (const bomb of match.bombs) mark(bomb, Math.max(0, bomb.fuse));
  for (const blast of match.blasts) danger[idx(blast.x, blast.y)] = 0;
  for (let i = 0; i < danger.length; i++) if (danger[i] > horizon) danger[i] = 99;
  return danger;
}

function neighbors(match, x, y) {
  const out = [];
  for (const [dx, dy] of DIRS) {
    const nx = x + dx, ny = y + dy;
    if (!inBounds(nx, ny) || !walkable(match.tile(nx, ny))) continue;
    if (match.bombAt(nx, ny)) continue;
    out.push([nx, ny]);
  }
  return out;
}

function safestStep(match, p, danger) {
  const sx = tileOf(p.x), sy = tileOf(p.y);
  let best = null, bestScore = -1e9;
  const options = [[sx, sy], ...neighbors(match, sx, sy)];
  for (const [x, y] of options) {
    const d = danger[idx(x, y)];
    const pickup = match.pickups.some(item => item.x === x && item.y === y) ? 1.4 : 0;
    const score = d * 4 + pickup - Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) * 0.1;
    if (score > bestScore) {
      bestScore = score;
      best = [x, y];
    }
  }
  return best ?? [sx, sy];
}

function wouldHitSomeone(match, p) {
  const tx = tileOf(p.x), ty = tileOf(p.y);
  const flame = p.gold ? 12 : p.flame;
  for (const [dx, dy] of DIRS) {
    for (let i = 1; i <= flame; i++) {
      const x = tx + dx * i, y = ty + dy * i;
      if (!inBounds(x, y) || solid(match.tile(x, y))) break;
      if (match.players.some(o => o.id !== p.id && o.alive && !o.ghost && tileOf(o.x) === x && tileOf(o.y) === y))
        return true;
      if (match.tile(x, y) === TILE.brick) return p.difficulty !== 'easy';
    }
  }
  return match.tile(tx, ty) === TILE.brick;
}

export function driveBots(match, memory, dt) {
  for (const p of match.players) {
    if (!p.bot || p.remote) continue;
    const slot = memory[p.id] ?? (memory[p.id] = { wait: 0, tx: tileOf(p.x), ty: tileOf(p.y) });
    slot.wait -= dt * 1000;
    if (!p.alive && !p.ghost) {
      match.setWish(p.id, 0, 0);
      continue;
    }
    if (slot.wait > 0) {
      match.setWish(p.id, Math.sign(slot.tx + 0.5 - p.x), Math.sign(slot.ty + 0.5 - p.y));
      continue;
    }
    slot.wait = thinkMs(p.difficulty) * (0.75 + Math.random() * 0.5);
    if (p.ghost) {
      const prey = match.living()[0];
      if (prey) {
        slot.tx = tileOf(prey.x);
        slot.ty = tileOf(prey.y);
        if (Math.random() < 0.35) match.pressBomb(p.id);
      }
      continue;
    }
    const danger = dangerMap(match, T.botFleeLookaheadMs / 1000 + 1.6);
    const here = danger[idx(tileOf(p.x), tileOf(p.y))];
    if (here < 1.15) {
      const step = safestStep(match, p, danger);
      slot.tx = step[0];
      slot.ty = step[1];
      if (p.remote) match.pressAction(p.id);
      continue;
    }
    if (p.difficulty !== 'easy' && wouldHitSomeone(match, p) && p.bombsOut < p.bombsMax) {
      match.pressBomb(p.id);
      const flee = safestStep(match, p, dangerMap(match, 3));
      slot.tx = flee[0];
      slot.ty = flee[1];
      continue;
    }
    const loot = match.pickups[0];
    if (loot && p.difficulty !== 'easy') {
      slot.tx = loot.x;
      slot.ty = loot.y;
    } else {
      const opts = neighbors(match, tileOf(p.x), tileOf(p.y));
      const pick = opts[Math.floor(Math.random() * opts.length)] ?? [tileOf(p.x), tileOf(p.y)];
      slot.tx = pick[0];
      slot.ty = pick[1];
      if (p.difficulty === 'easy' && Math.random() < 0.08) match.pressBomb(p.id);
    }
    match.setWish(p.id, Math.sign(slot.tx + 0.5 - p.x), Math.sign(slot.ty + 0.5 - p.y));
  }
}

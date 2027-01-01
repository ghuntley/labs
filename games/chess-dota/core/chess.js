// Chess geometry on the live board: where each piece may move and what it controls.
import { R } from './rules.js';
import { blockedCell, W } from './map.js';

export const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
export const ALL8 = [...ORTHO, ...DIAG];
export const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
// The knight's gambit reaches the classic L and the doubled L of the nightrider.
export const KNIGHT_LEAPS = [...KNIGHT, ...KNIGHT.map(([a, b]) => [a * 2, b * 2])];

export const forward = team => (team === 0 ? -1 : 1);

export function rays(move) {
  return move === 'rook' ? ORTHO : move === 'bishop' ? DIAG : move === 'queen' ? ALL8 : null;
}
export function reach(move) { return move === 'queen' ? 4 : move === 'crowned' ? 4 : R.slideRange; }

// Squares a piece standing on (i,j) attacks. `stop(i,j)` ends a ray on that square.
// Returns a list of [i, j].
export function control(move, i, j, team, range = R.threatRange, stop = null, out = []) {
  const m = move === 'crowned' ? 'queen' : move;
  const rs = rays(m);
  if (rs) {
    for (const [di, dj] of rs) {
      for (let s = 1; s <= range; s++) {
        const a = i + di * s, b = j + dj * s;
        if (blockedCell(a, b)) break;
        out.push([a, b]);
        if (stop && stop(a, b)) break;
      }
    }
  } else if (m === 'knight') {
    for (const [di, dj] of KNIGHT) if (!blockedCell(i + di, j + dj)) out.push([i + di, j + dj]);
  } else if (m === 'pawn') {
    const f = forward(team);
    for (const [di, dj] of [[1, f], [-1, f], [2, 2 * f], [-2, 2 * f]]) if (!blockedCell(i + di, j + dj)) out.push([i + di, j + dj]);
  } else if (m === 'king') {
    for (const [di, dj] of ALL8) if (!blockedCell(i + di, j + dj)) out.push([i + di, j + dj]);
  }
  return out;
}

// Squares an attacker holds around the enemy court. Defenders standing in a
// line block it. The short-stepping pieces also guard the squares beside them.
export function courtControl(move, i, j, team, stop = null, out = []) {
  control(move, i, j, team, 6, stop, out);
  if (move === 'knight') for (const [a, b] of ALL8) out.push([i + a, j + b]);
  if (move === 'pawn') { const f = forward(team); out.push([i, j + f], [i + 1, j], [i - 1, j], [i, j + 2 * f]); }
  out.push([i, j]);
  return out;
}

// Does a piece on (i,j) attack (ti,tj)?
export function attacks(move, i, j, ti, tj, team, range = R.threatRange, stop = null) {
  const di = ti - i, dj = tj - j, ai = Math.abs(di), aj = Math.abs(dj);
  if (!di && !dj) return false;
  const m = move === 'crowned' ? 'queen' : move;
  if (m === 'knight') return (ai === 1 && aj === 2) || (ai === 2 && aj === 1);
  if (m === 'king') return ai <= 1 && aj <= 1;
  if (m === 'pawn') return ai === aj && ai <= 2 && Math.sign(dj) === forward(team);
  const ortho = !di || !dj, diag = ai === aj;
  if (Math.max(ai, aj) > range) return false;
  if (m === 'rook' ? !ortho : m === 'bishop' ? !diag : !(ortho || diag)) return false;
  const si = Math.sign(di), sj = Math.sign(dj), n = Math.max(ai, aj);
  for (let s = 1; s < n; s++) {
    const a = i + si * s, b = j + sj * s;
    if (blockedCell(a, b) || (stop && stop(a, b))) return false;
  }
  return true;
}

// Every legal gambit destination from square (i,j).
// foeAt(i,j) -> truthy if an enemy hero stands there (sliders stop on it).
// Each entry: { i, j, di, dj, n, cap }.
export function gambitMoves(move, i, j, foeAt = null) {
  const out = [];
  const m = move === 'crowned' ? 'queen' : move;
  if (m === 'knight') {
    for (const [di, dj] of KNIGHT_LEAPS) {
      const a = i + di, b = j + dj;
      if (!blockedCell(a, b)) out.push({ i: a, j: b, di, dj, n: 1, leap: true, cap: !!(foeAt && foeAt(a, b)) });
    }
    return out;
  }
  if (m === 'pawn') {
    for (const [di, dj] of ALL8) {
      const diag = di && dj;
      for (let s = 1; s <= 3; s++) {
        const a = i + di * s, b = j + dj * s;
        if (blockedCell(a, b)) break;
        const cap = !!(foeAt && foeAt(a, b));
        if (diag) { if (s <= 2) out.push({ i: a, j: b, di, dj, n: s, cap }); }
        else out.push({ i: a, j: b, di, dj, n: s, cap });
        if (cap) break;
      }
    }
    return out;
  }
  const max = reach(move);
  for (const [di, dj] of rays(m)) {
    for (let s = 1; s <= max; s++) {
      const a = i + di * s, b = j + dj * s;
      if (blockedCell(a, b)) break;
      const cap = !!(foeAt && foeAt(a, b));
      out.push({ i: a, j: b, di, dj, n: s, cap });
      if (cap) break;
    }
  }
  return out;
}

// Pick the legal move that best matches an aim point.
// targets: list of {x,z} enemies worth capturing.
export function chooseGambit(move, x, z, ax, az, targets = []) {
  const i = Math.floor(x), j = Math.floor(z);
  let foeAt = null;
  if (targets.length) {
    const set = new Set();
    for (const t of targets) if (t.hero) set.add(Math.floor(t.z) * W + Math.floor(t.x));
    if (set.size) foeAt = (a, b) => set.has(b * W + a);
  }
  const moves = gambitMoves(move, i, j, foeAt);
  if (!moves.length) return null;
  let vx = ax - x, vz = az - z;
  const len = Math.hypot(vx, vz);
  if (len < 0.3) return null;
  vx /= len; vz /= len;
  // Clamp far aims to the piece's reach so direction dominates.
  const maxLen = 6;
  const px = len > maxLen ? x + vx * maxLen : ax, pz = len > maxLen ? z + vz * maxLen : az;

  // A capture near the aim point wins.
  let best = null, bs = 1e9;
  for (const t of targets) {
    const d = Math.hypot(t.x - ax, t.z - az);
    if (d > R.gambitSnap) continue;
    for (const mv of moves) {
      const e = Math.hypot(mv.i + 0.5 - t.x, mv.j + 0.5 - t.z);
      if (e > (mv.leap ? 1.5 : 1.0)) continue;
      const s = d + e + (t.hero ? -1 : 0.5);
      if (s < bs) { bs = s; best = mv; }
    }
  }
  if (best) return { ...best, cap: true };

  for (const mv of moves) {
    const mx = mv.i + 0.5 - x, mz = mv.j + 0.5 - z, ml = Math.hypot(mx, mz) || 1;
    const cos = (mx * vx + mz * vz) / ml;
    if (cos < 0.5) continue;
    const d = Math.hypot(mv.i + 0.5 - px, mv.j + 0.5 - pz);
    const s = d + (1 - cos) * 6;
    if (s < bs) { bs = s; best = mv; }
  }
  return best;
}

// Snap a direction to the nearest of a set of axes.
export function snapDir(dx, dz, set = ALL8) {
  const l = Math.hypot(dx, dz) || 1;
  let best = set[0], bd = -2;
  for (const d of set) {
    const k = (d[0] * dx + d[1] * dz) / (l * Math.hypot(d[0], d[1]));
    if (k > bd) { bd = k; best = d; }
  }
  const n = Math.hypot(best[0], best[1]);
  return [best[0] / n, best[1] / n];
}

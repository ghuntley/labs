// Walking, collision and path finding. Pure, so it runs in tests.
import { T, feel } from './tuning.js';
import { solidAt, collision } from './maps.js';

export const DIRS = [[0, 1], [0, -1], [-1, 0], [1, 0]];
export function dirOf(dx, dy, prev = 0) {
  if (!dx && !dy) return prev;
  // hysteresis keeps diagonals from flickering
  const ax = Math.abs(dx), ay = Math.abs(dy), horiz = prev >= 2;
  const useH = horiz ? ax * 1.25 >= ay && ax > 0 : ax > ay * 1.25 || !ay;
  return useH ? (dx > 0 ? 3 : 2) : dy > 0 ? 0 : 1;
}

export function blockedAt(map, x, y, extra) {
  const w = T.bodyHalfWPx, h = T.bodyHalfHPx;
  if (solidAt(map, x - w, y - h) || solidAt(map, x + w, y - h) || solidAt(map, x - w, y + h) || solidAt(map, x + w, y + h)) return true;
  if (extra) for (const e of extra) if (Math.abs(x - e.x) < (e.bw ?? 6) + w - 2 && Math.abs(y - e.y) < (e.bh ?? 4) + h) return true;
  return false;
}

// Move with axis sliding and a little corner slip.
export function move(map, b, dx, dy, extra) {
  const free = (x, y) => !blockedAt(map, x, y, extra);
  if (!free(b.x, b.y)) { b.x += dx; b.y += dy; return true; } // never trap a body placed inside something
  let moved = false;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 3));
  const sx = dx / steps, sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    if (sx) {
      if (free(b.x + sx, b.y)) { b.x += sx; moved = true; }
      else if (!dy && feel.cornerSlip) moved = slip(b, sx, 0, free) || moved;
    }
    if (sy) {
      if (free(b.x, b.y + sy)) { b.y += sy; moved = true; }
      else if (!dx && feel.cornerSlip) moved = slip(b, 0, sy, free) || moved;
    }
  }
  return moved;
}
function slip(b, sx, sy, free) {
  const amt = Math.abs(sx || sy);
  for (let o = 1; o <= T.cornerSlipPx; o++) for (const s of [-1, 1]) {
    const ox = sx ? 0 : o * s, oy = sx ? o * s : 0;
    if (free(b.x + ox, b.y + oy) && free(b.x + ox + sx, b.y + oy + sy)) {
      const k = Math.min(o, amt);
      b.x += sx ? 0 : k * s; b.y += sx ? k * s : 0;
      return true;
    }
  }
  return false;
}

// Velocity with quick start, quicker stop and fastest turns.
export function steer(b, ix, iy, speed, dt) {
  const tx = ix * speed, ty = iy * speed;
  const stopping = !ix && !iy, turning = tx * b.vx + ty * b.vy < 0;
  const rate = (speed / (stopping ? T.stopSec : T.accelSec)) * (turning ? T.turnAccelMul : 1) * dt;
  const dx = tx - b.vx, dy = ty - b.vy, d = Math.hypot(dx, dy);
  if (d <= rate) { b.vx = tx; b.vy = ty; } else { b.vx += (dx / d) * rate; b.vy += (dy / d) * rate; }
}

export function stick(dx, dy, r = T.stickRadiusPx) {
  const d = Math.hypot(dx, dy), m = Math.min(1, d / r);
  if (m < T.stickDeadZone) return [0, 0, 0];
  const k = ((m - T.stickDeadZone) / (1 - T.stickDeadZone)) ** T.stickCurve;
  const s = 0.35 + 0.65 * k;
  return [(dx / d) * s, (dy / d) * s, m];
}

// ---- navigation grid on the 8px collision cells
export function grid(map) {
  if (map.nav) return map.nav;
  const { S, cw, ch } = collision(map), g = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) g[y * cw + x] = blockedAt(map, x * S + 4, y * S + 4) ? 0 : 1;
  Object.defineProperty(map, 'nav', { value: { S, cw, ch, g } });
  return map.nav;
}
export function nearestFree(map, x, y, maxR = 12) {
  const { S, cw, ch, g } = grid(map), cx = Math.floor(x / S), cy = Math.floor(y / S);
  let best = -1, bd = 1e9;
  for (let r = 0; r <= maxR; r++) {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      const X = cx + i, Y = cy + j;
      if (X < 0 || Y < 0 || X >= cw || Y >= ch || !g[Y * cw + X]) continue;
      const d = Math.hypot(X * S + 4 - x, Y * S + 4 - y);
      if (d < bd) { bd = d; best = Y * cw + X; }
    }
    if (best >= 0 && r * S > bd + S) break;
  }
  return best;
}
export const cellPos = (map, c) => { const { S, cw } = grid(map); return [(c % cw) * S + 4, Math.floor(c / cw) * S + 4]; };

export function flood(map, x, y) {
  const { cw, ch, g } = grid(map), seen = new Uint8Array(cw * ch), s = nearestFree(map, x, y);
  if (s < 0) return seen;
  const q = [s]; seen[s] = 1;
  while (q.length) {
    const c = q.pop(), cx = c % cw, cy = (c / cw) | 0;
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = cx + i, Y = cy + j, n = Y * cw + X;
      if (X >= 0 && Y >= 0 && X < cw && Y < ch && g[n] && !seen[n]) { seen[n] = 1; q.push(n); }
    }
  }
  return seen;
}
export function reachDist(map, seen, x, y, maxR = 8) {
  const { S, cw, ch } = grid(map), cx = Math.floor(x / S), cy = Math.floor(y / S);
  let bd = Infinity;
  for (let j = -maxR; j <= maxR; j++) for (let i = -maxR; i <= maxR; i++) {
    const X = cx + i, Y = cy + j;
    if (X >= 0 && Y >= 0 && X < cw && Y < ch && seen[Y * cw + X]) bd = Math.min(bd, Math.hypot(X * S + 4 - x, Y * S + 4 - y));
  }
  return bd;
}

function clearLine(map, x0, y0, x1, y1, extra) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4);
  for (let i = 1; i <= n; i++) if (blockedAt(map, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, extra)) return false;
  return true;
}

// A* over the grid, then string-pulled. Falls back to the closest reachable cell.
export function findPath(map, x0, y0, x1, y1, extra) {
  const { S, cw, ch } = grid(map);
  let g = grid(map).g;
  const s = nearestFree(map, x0, y0, 4);
  if (s < 0) return null;
  // People and chests are obstacles too.
  if (extra?.length) {
    g = g.slice();
    for (const e of extra) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const X = Math.floor(e.x / S) + i, Y = Math.floor(e.y / S) + j;
      if (X >= 0 && Y >= 0 && X < cw && Y < ch && blockedAt(map, X * S + 4, Y * S + 4, [e])) g[Y * cw + X] = 0;
    }
  }
  const tx = Math.floor(x1 / S), ty = Math.floor(y1 / S);
  const N = cw * ch, cost = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  const heap = [[0, s]];
  const push = (f, c) => { heap.push([f, c]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const H = c => Math.hypot((c % cw) - tx, ((c / cw) | 0) - ty);
  cost[s] = 0;
  let best = s, bh = H(s);
  while (heap.length) {
    const c = pop()[1];
    if (done[c]) continue;
    done[c] = 1;
    const h = H(c);
    if (h < bh) { bh = h; best = c; }
    if (h < 0.5) break;
    const cx = c % cw, cy = (c / cw) | 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      if (!i && !j) continue;
      const X = cx + i, Y = cy + j, n = Y * cw + X;
      if (X < 0 || Y < 0 || X >= cw || Y >= ch || !g[n] || done[n]) continue;
      if (i && j && (!g[cy * cw + X] || !g[Y * cw + cx])) continue;
      const nc = cost[c] + (i && j ? 1.414 : 1);
      if (nc < cost[n]) { cost[n] = nc; from[n] = c; push(nc + H(n), n); }
    }
  }
  const pts = [];
  for (let c = best; c >= 0; c = from[c]) pts.push(cellPos(map, c));
  pts.reverse();
  if (bh < 1.5 && !blockedAt(map, x1, y1, extra)) pts[pts.length - 1] = [x1, y1];
  const out = []; let cx = x0, cy = y0, i = 0;
  while (i < pts.length) {
    let k = Math.min(pts.length - 1, i + 40);
    while (k > i && !clearLine(map, cx, cy, pts[k][0], pts[k][1], extra)) k--;
    out.push(pts[k]); [cx, cy] = pts[k]; i = k + 1;
  }
  return out;
}

// Find open ground for a battle near (x, y).
export function arenaSpot(map, x, y, w, h) {
  const score = (cx, cy) => {
    let n = 0;
    for (let j = -2; j <= 2; j++) for (let i = -4; i <= 4; i++) if (!solidAt(map, cx + (i / 8) * w, cy + (j / 4) * h)) n++;
    return n;
  };
  let best = [x, y], bs = score(x, y) + 6;
  for (let r = 16; r <= 160; r += 16) for (let a = 0; a < 12; a++) {
    const cx = x + Math.cos((a / 12) * 6.283) * r, cy = y + Math.sin((a / 12) * 6.283) * r;
    const s = score(cx, cy) - r / 24;
    if (s > bs) { bs = s; best = [cx, cy]; }
  }
  return best;
}

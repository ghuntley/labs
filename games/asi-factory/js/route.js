// Belt routing: L-shaped drags for players and an A* router for guides and the autopilot.
import { N, GROUND } from './map.js';
import { DX, DY, inside, dirTo } from './sim.js';
import { B } from './data.js';

// Manual path from a to b: one straight run then one turn.
export function elbow(a, b, flip = false) {
  const cells = [[a[0], a[1]]];
  let [x, y] = a;
  const horizFirst = (Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1])) !== flip;
  const stepX = () => { while (x !== b[0]) { x += Math.sign(b[0] - x); cells.push([x, y]); } };
  const stepY = () => { while (y !== b[1]) { y += Math.sign(b[1] - y); cells.push([x, y]); } };
  if (horizFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
  return cells;
}

class Heap {
  constructor() { this.a = []; }
  push(n) { const a = this.a; a.push(n); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= n.f) break; a[i] = a[p]; i = p; } a[i] = n; }
  pop() {
    const a = this.a, top = a[0], n = a.pop();
    if (a.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1; if (c >= a.length) break;
        if (c + 1 < a.length && a[c + 1].f < a[c].f) c++;
        if (a[c].f >= n.f) break;
        a[i] = a[c]; i = c;
      }
      a[i] = n;
    }
    return top;
  }
  get size() { return this.a.length; }
}

// starts: [[x,y,dir]] where dir is the direction of travel entering the cell (or -1).
// goals: Map(cell -> endDir or -1).
// opts.avoid(cell) extra cost or Infinity; opts.cross allows crossing straight belts.
export function route(sim, starts, goals, opts = {}) {
  if (!goals.size || !starts.length) return null;
  const { avoid = null, cross = true, turn = 1.5, limit = 9000, crossCost = 6 } = opts;
  const gl = [...goals.keys()].map(c => [c % N, (c / N) | 0]);
  let gx0 = N, gy0 = N, gx1 = 0, gy1 = 0;
  for (const [x, y] of gl) { gx0 = Math.min(gx0, x); gx1 = Math.max(gx1, x); gy0 = Math.min(gy0, y); gy1 = Math.max(gy1, y); }
  const h = (x, y) => Math.max(0, gx0 - x, x - gx1) + Math.max(0, gy0 - y, y - gy1);
  const best = new Map(), heap = new Heap();
  const kind = (x, y, d) => {
    if (!inside(x, y)) return 0;
    const c = y * N + x;
    if (sim.map.ground[c] !== GROUND || sim.occ[c]) return 0;
    const b = sim.belts[c];
    if (!b) return 1;
    if (cross && b.d2 < 0 && d >= 0 && (b.d + d) % 2 === 1 && sim.isStraight(b)) return 2;
    return 0;
  };
  for (const [x, y, d] of starts) {
    if (kind(x, y, -1) !== 1) continue;
    const c = y * N + x, extra = avoid ? avoid(c) : 0;
    if (extra === Infinity) continue;
    const n = { c, x, y, d, g: extra, f: extra + h(x, y), p: null, x2: false };
    heap.push(n); best.set(c * 5 + d + 1, extra);
  }
  let it = 0;
  while (heap.size && it++ < limit) {
    const n = heap.pop();
    if (!n.x2 && goals.has(n.c)) {
      const cells = []; for (let q = n; q; q = q.p) cells.push([q.x, q.y]);
      cells.reverse();
      let end = goals.get(n.c);
      if (end === undefined || end < 0) end = cells.length > 1 ? dirTo(cells[cells.length - 2], cells[cells.length - 1]) : Math.max(0, n.d);
      return { cells, end, cost: n.g };
    }
    for (let d = 0; d < 4; d++) {
      if (n.d >= 0 && d === (n.d + 2) % 4) continue;
      if (n.x2 && d !== n.d) continue;
      const x = n.x + DX[d], y = n.y + DY[d], k = kind(x, y, d);
      if (!k) continue;
      const c = y * N + x;
      let g = n.g + 1 + (n.d >= 0 && d !== n.d ? turn : 0) + (k === 2 ? crossCost : 0);
      if (avoid) { const e = avoid(c); if (e === Infinity) continue; g += e; }
      const key = c * 5 + d + 1;
      if (best.has(key) && best.get(key) <= g) continue;
      best.set(key, g);
      heap.push({ c, x, y, d, g, f: g + h(x, y), p: n, x2: k === 2 });
    }
  }
  return null;
}

// Goal cells touching a building, each ending pointed into it.
export function goalsInto(sim, b, sides = [0, 1, 2, 3]) {
  const g = new Map();
  for (const d of sides) for (let i = 0; i < b.s; i++) {
    const x = d === 0 ? b.x + b.s : d === 2 ? b.x - 1 : b.x + i, y = d === 1 ? b.y + b.s : d === 3 ? b.y - 1 : b.y + i;
    if (sim.open(x, y)) g.set(y * N + x, (d + 2) % 4);
  }
  return g;
}
export function startsFrom(sim, b, sides = [0, 1, 2, 3]) {
  const o = [];
  for (const d of sides) for (let i = 0; i < b.s; i++) {
    const x = d === 0 ? b.x + b.s : d === 2 ? b.x - 1 : b.x + i, y = d === 1 ? b.y + b.s : d === 3 ? b.y - 1 : b.y + i;
    if (sim.open(x, y)) o.push([x, y, d]);
  }
  return o;
}
export function connect(sim, a, b, opts = {}) {
  const r = route(sim, startsFrom(sim, a, opts.from), goalsInto(sim, b, opts.to), opts);
  return r;
}
export { B };

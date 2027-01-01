// Shot search used by rival golfers, the caddie hint and course validation.
import { simulate, defaultClub, angleToStep, shapeDist, islandAt, inDrift, inDust } from './physics.js';
import { SIM } from './tuning.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Travel distance to the cup around walls and horizons, on a coarse grid.
const NAV = 40;
export function navField(c) {
  if (c.nav) return c.nav;
  const W = Math.ceil(c.w / NAV), H = Math.ceil(c.h / NAV), N = W * H;
  const cost = new Float32Array(N).fill(1), dist = new Float64Array(N).fill(Infinity);
  const cx = i => -c.hw + (i + 0.5) * NAV, cy = j => -c.hh + (j + 0.5) * NAV;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = cx(i), y = cy(j); let k = 1;
    for (const w of c.walls) if (x > w.box[0] - NAV && x < w.box[2] + NAV && y > w.box[1] - NAV && y < w.box[3] + NAV && shapeDist([w.c], x, y) < NAV * 0.55) k = Infinity;
    for (const r of c.rocks) if (!r.orbit && Math.hypot(x - r.x, y - r.y) < r.r + 10) k = Infinity;
    for (const b of c.bodies) {
      if (b.orbit) { if (Math.hypot(x - b.orbit.cx, y - b.orbit.cy) < b.orbit.radius + b.r) k = Math.max(k, 1.6); continue; }
      const d = Math.hypot(x - b.x, y - b.y);
      if (d < b.r * (b.deadly ? 1.5 : 1) + 12) k = Infinity;
      else if (b.grip && d < b.grip) k = Math.max(k, 1.5);
    }
    if (!inDrift(c, x, y) && islandAt(c, x, y) < 0) k = Math.max(k, 1.5);
    if (inDust(c, x, y)) k = Math.max(k, 1.8);
    cost[j * W + i] = k;
  }
  const cell = (x, y) => Math.max(0, Math.min(H - 1, Math.floor((y + c.hh) / NAV))) * W + Math.max(0, Math.min(W - 1, Math.floor((x + c.hw) / NAV)));
  // binary heap
  const heap = [];
  const push = (d, i) => { heap.push([d, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= d) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let m = k; const l = 2 * k + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const links = new Map();
  const link = (a, b) => { (links.get(a) || links.set(a, []).get(a)).push(b); };
  for (const p of c.portals) { const a = cell(p.ax, p.ay), b = cell(p.bx, p.by); link(b, a); cost[a] = cost[b] = 1; } // searched backward from the cup
  const start = cell(c.cup.x, c.cup.y);
  dist[start] = 0; cost[start] = 1; push(0, start);
  while (heap.length) {
    const [d, i] = pop();
    if (d > dist[i]) continue;
    const x = i % W, y = (i / W) | 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      if (!u && !v) continue;
      const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const n = Y * W + X; if (cost[n] === Infinity) continue;
      const nd = d + NAV * (u && v ? 1.414 : 1) * cost[n];
      if (nd < dist[n]) { dist[n] = nd; push(nd, n); }
    }
    for (const n of links.get(i) || []) { const nd = d + (c.def.portalCost ?? 250); if (nd < dist[n]) { dist[n] = nd; push(nd, n); } }
  }
  return (c.nav = { W, H, dist, cell });
}

export function routeLeft(c, x, y) {
  const direct = Math.hypot(c.cup.x - x, c.cup.y - y);
  if (direct < 200) return direct;
  const f = navField(c), i = f.cell(x, y);
  let d = f.dist[i];
  if (d === Infinity) {
    for (const o of [1, -1, f.W, -f.W, 2, -2, 2 * f.W, -2 * f.W]) if (f.dist[i + o] < d) d = f.dist[i + o] + NAV;
    if (d === Infinity) return 5000;
  }
  return Math.max(direct, d);
}

export function rate(c, b, lie) {
  if (b.state === 'sunk') return -1000 + b.n * 0.01;
  if (b.state !== 'rest') return 1e5;
  const d = Math.hypot(c.cup.x - b.x, c.cup.y - b.y);
  if (b.isl === c.cupIsland && b.isl >= 0) return d * 0.5;
  let score = 150 + routeLeft(c, b.x, b.y);
  // prefer lies away from the lip of a well and the boundary
  const edge = Math.min(c.hw - Math.abs(b.x), c.hh - Math.abs(b.y));
  if (edge < 80) score += (80 - edge) * 2;
  return score;
}

// Generator so the search can be spread over frames.
export function* search(c, lie, o = {}) {
  const t = o.t || 0, m = o.m || 0;
  const na = o.angles || 90, np = o.powers || 12;
  const clubs = o.club !== undefined ? [o.club] : defaultClub(c, lie.x, lie.y) === 1 ? [1] : [0];
  const results = [];
  const base = Math.atan2(c.cup.y - lie.y, c.cup.x - lie.x);
  let count = 0;
  const evalShot = (a, p, k) => {
    const shot = { a: ((a % SIM.angleSteps) + SIM.angleSteps) % SIM.angleSteps, p: Math.max(1, Math.min(SIM.powerSteps, Math.round(p))), k, t, m, s: -1 };
    if (o.comet) shot.comet = true;
    const b = simulate(c, lie, shot);
    let sc = rate(c, b, lie);
    if (o.comet && b.comet && b.state !== 'lost') sc -= o.comet;
    if (o.modest && k === 0 && b.state === 'sunk') sc = 30; // the caddie finds the green and leaves aces to the player
    if (o.style && b.state !== 'lost') sc -= Math.min(b.maxSweep, 6.3) * o.style + (b.skim ? o.style : 0);
    return { shot, score: sc, state: b.state, x: b.x, y: b.y, n: b.n, isl: b.isl };
  };
  for (const k of clubs) {
    const span = k === 1 ? 0.5 : Math.PI;
    const A = k === 1 ? Math.min(na, 25) : na, P = k === 1 ? 14 : np;
    const da = k === 1 ? (2 * span) / A : (2 * Math.PI) / A;
    for (let i = 0; i < A; i++) {
      const ang = base + (k === 1 ? -span + da * (i + 0.5) : da * (i + (o.offset || 0)));
      for (let j = 0; j < P; j++) {
        const p = ((j + 0.5 + (i % 2) * 0.5) / P) * SIM.powerSteps * (k === 1 ? 1 : 0.94) + (k === 1 ? 0 : 50);
        results.push(evalShot(angleToStep(ang), p, k));
        if (++count % 40 === 0) yield count / (A * P);
      }
    }
    results.sort((u, v) => u.score - v.score);
    // local refinement of the best few distinct candidates
    const seeds = [];
    for (const r of results) {
      if (r.shot.k !== k) continue;
      if (seeds.every(s => Math.abs(s.shot.a - r.shot.a) > 150 || Math.abs(s.shot.p - r.shot.p) > 120)) seeds.push(r);
      if (seeds.length >= (o.refine ?? 5)) break;
    }
    for (let s of seeds) {
      let sa = (da / (2 * Math.PI)) * SIM.angleSteps * 0.5, sp = 500 / P;
      for (let it = 0; it < 6; it++) {
        let improved = false;
        for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
          const r = evalShot(Math.round(s.shot.a + u * sa), s.shot.p + v * sp, k);
          if (r.score < s.score) { s = r; improved = true; results.push(r); }
        }
        if (!improved) { sa /= 2; sp /= 2; }
        if (++count % 5 === 0) yield 1;
      }
    }
  }
  results.sort((u, v) => u.score - v.score);
  return results;
}

export function solve(c, lie, o) {
  const g = search(c, lie, o);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}

// How forgiving is a shot? Share of nearby shots that end about as well.
export function tolerance(c, lie, r, da = 30, dp = 25) {
  let ok = 0;
  const lim = r.state === 'sunk' ? 120 : r.score + 120;
  for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const s = { ...r.shot, a: (r.shot.a + u * da + SIM.angleSteps) % SIM.angleSteps, p: Math.max(1, Math.min(1000, r.shot.p + v * dp)) };
    if (rate(c, simulate(c, lie, s), lie) <= lim) ok++;
  }
  return ok / 4;
}

// Choose a robust candidate among the best.
export function pickRobust(c, lie, results, n = 12) {
  let best = null, bs = Infinity, seen = [];
  for (const r of results) {
    if (seen.length >= n) break;
    if (r.score >= 1e5) break;
    if (seen.some(s => Math.abs(s.shot.a - r.shot.a) < 40 && Math.abs(s.shot.p - r.shot.p) < 40)) continue;
    seen.push(r);
    const tol = tolerance(c, lie, r);
    const sc = Math.max(r.score, -150) + (1 - tol) * 260;
    if (sc < bs) { bs = sc; best = { ...r, tol }; }
  }
  return best || results[0];
}

// A rival's shot: a good line plus human error scaled by skill (0..1).
export function botShot(c, lie, results, skill, rand) {
  const pick = pickRobust(c, lie, results, 8);
  if (!pick) return { a: 0, p: 500, k: 0, t: 0, s: -1 };
  const err = 1 - skill;
  const g = () => (rand() + rand() + rand() - 1.5) / 1.5;
  const putt = pick.shot.k === 1;
  const ea = g() * err * (putt ? 160 : 260), ep = g() * err * (putt ? 160 : 150);
  return { ...pick.shot, a: (Math.round(pick.shot.a + ea) + SIM.angleSteps) % SIM.angleSteps, p: Math.max(20, Math.min(1000, Math.round(pick.shot.p + ep))) };
}

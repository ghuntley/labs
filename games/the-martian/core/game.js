// The campaign: a flat list of beats, the factory for each, and a scripted player.
import { CHAPTERS } from '../story/chapters.js';
import { buildScene, blocked } from './world.js';
import { Field } from './field.js';
import { Drive } from './drive.js';
import { Proc } from './proc.js';
import { Ascend, Dock, Eva, Orbit } from './fly.js';
import { Talk, Calc, Build, Scan, Code } from './puzzle.js';
import { emptyInput } from './sim.js';
import { clamp, wrapAngle } from './util.js';
import { T } from './tuning.js';

export { CHAPTERS };
export const BEATS = [];
{
  let res = {};
  CHAPTERS.forEach((c, ci) => {
    c.first = BEATS.length;
    c.beats.forEach((b, bi) => { b.ci = ci; b.bi = bi; b.idx = BEATS.length; b.before = res; if (b.res) res = { ...res, ...b.res }; b.after = res; BEATS.push(b); });
  });
}
export const beatById = (id) => BEATS.find((b) => b.id === id);

export function createSim(beat, o = {}, scene = buildScene(beat)) {
  let s;
  switch (beat.kind) {
    case 'field': s = new Field(beat, scene, o); break;
    case 'drive': s = new Drive(beat, scene, o); break;
    case 'proc': s = new Proc(beat, o); break;
    case 'talk': s = new Talk(beat, o); break;
    case 'calc': s = new Calc(beat, o); break;
    case 'build': s = new Build(beat, o); break;
    case 'scan': s = new Scan(beat, o); break;
    case 'code': s = new Code(beat, o); break;
    case 'fly': s = new { ascend: Ascend, dock: Dock, eva: Eva, orbit: Orbit }[beat.mode](beat, o); break;
    default: throw new Error('unknown beat ' + beat.kind);
  }
  s.S = scene;
  return s;
}
// Beats played with direct control rather than a panel.
export const isAction = (b) => ['field', 'drive', 'proc'].includes(b.kind) || (b.kind === 'fly' && b.mode !== 'orbit');

// ---------------------------------------------------------------- save format
export const MAX_SCORE = 100000;
export const blankSave = () => ({ at: 0, run: 0, best: Array(26).fill(0), aid: 0, cp: [], f: 0 });
export const begun = (d) => d.at > 0 || ((d.f || 0) & 1) === 1;
export { validSave } from './net.js';
export const totalScore = (d) => Math.min(MAX_SCORE, d.best.reduce((a, b) => a + b, 0));
export const cleared = (d) => d.best.filter((v) => v > 0).length;

// ---------------------------------------------------------------- scripted player
// Grid A* around obstacles, used by the autopilot and by tap-to-move.
export function findPath(S, from, to, r = 0.45) {
  const clear = (a, b) => { const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / (r * 0.8)); for (let i = 1; i < n; i++) if (blocked(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, r * 0.9, S.shapes)) return false; return true; };
  if (clear(from, to)) return [to];
  const c = S.indoor ? 0.25 : 1, pad = S.indoor ? 6 : 30;
  const x0 = Math.min(from.x, to.x) - pad, z0 = Math.min(from.z, to.z) - pad;
  const W = Math.ceil((Math.abs(from.x - to.x) + pad * 2) / c) + 1, H = Math.ceil((Math.abs(from.z - to.z) + pad * 2) / c) + 1;
  const near = S.shapes.filter((s) => s.x > x0 - 10 && s.z > z0 - 10 && s.x < x0 + W * c + 10 && s.z < z0 + H * c + 10);
  const cell = (p) => Math.round((p.x - x0) / c) + Math.round((p.z - z0) / c) * W;
  const pos = (k) => ({ x: x0 + (k % W) * c, z: z0 + ((k / W) | 0) * c });
  const start = cell(from), goal = cell(to), gp = pos(goal);
  const g = new Float32Array(W * H).fill(1e9), prev = new Int32Array(W * H).fill(-1), free = new Int8Array(W * H);
  const heap = [[0, start]]; g[start] = 0;
  const push = (e) => { heap.push(e); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
  const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let j = i * 2 + 1; if (j >= heap.length) break; if (j + 1 < heap.length && heap[j + 1][0] < heap[j][0]) j++; if (heap[j][0] >= e[0]) break; heap[i] = heap[j]; i = j; } heap[i] = e; } return top; };
  let end = -1, n = 0;
  while (heap.length && n++ < 40000) {
    const [, k] = pop(); if (k === goal) { end = k; break; }
    const i = k % W, j = (k / W) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= W || b >= H) continue;
      const q = a + b * W, cost = g[k] + (di && dj ? 1.414 : 1); if (cost >= g[q]) continue;
      if (!free[q]) { const x = x0 + a * c, z = z0 + b * c; free[q] = Math.hypot(x - S.bound.x, z - S.bound.z) > S.bound.r || blocked(x, z, r, near) ? 2 : 1; }
      if (free[q] === 2 && q !== goal && Math.hypot(a * c + x0 - from.x, b * c + z0 - from.z) > c * 1.5) continue;
      g[q] = cost; prev[q] = k; push([cost + Math.hypot(a * c + x0 - gp.x, b * c + z0 - gp.z) / c, q]);
    }
  }
  if (end < 0) return [to];
  const raw = []; for (let k = end; k !== start; k = prev[k]) raw.push(pos(k));
  raw.reverse(); raw[raw.length - 1] = to;
  const out = []; let cur = from, i = 0;
  while (i < raw.length) { let j = raw.length - 1; while (j > i && !clear(cur, raw[j])) j--; out.push(raw[j]); cur = raw[j]; i = j + 1; }
  return out;
}

export class Auto {
  constructor(pace = 0.4) { this.pace = pace; this.wait = pace; this.path = null; this.key = ''; this.hold = false; }
  // Returns input for this step and performs panel actions.
  play(s, dt) {
    const I = emptyInput(); if (s.over) return I;
    const b = s.beat;
    this.wait -= dt;
    const tick = this.wait <= 0; if (tick) this.wait = this.pace;
    switch (b.kind) {
      case 'field': {
        if (s.gust && s.gust.phase !== 'calm') { I.act = true; return I; }
        const g = s.target(); if (!g) return I;
        const d = s.dist, it = s.item;
        if (d < s.reach * 0.8 && it.verb !== 'go' && it.verb !== 'find') { I.act = true; I.actP = !s.latched; return I; }
        const key = `${s.i}:${s.carry}:${s.count}:${g.x.toFixed(1)}`;
        if (key !== this.key) { this.key = key; this.path = findPath(s.S, s.p, { x: g.x, z: g.z }, T.bodyRadiusM + 0.05); }
        while (this.path.length > 1 && Math.hypot(this.path[0].x - s.p.x, this.path[0].z - s.p.z) < (s.indoor ? 0.3 : 1)) this.path.shift();
        const w = this.path[0] || g, dx = w.x - s.p.x, dz = w.z - s.p.z, l = Math.hypot(dx, dz) || 1;
        I.mx = dx / l; I.my = dz / l; I.run = true; return I;
      }
      case 'drive': {
        if (s.swapping) { I.act = true; I.actP = true; return I; }
        let want = Math.atan2(s.gate.x - s.v.x, s.gate.z - s.v.z);
        // steer around the nearest obstacle ahead
        let best = 45, avoid = null;
        for (const o of s.S.shapes) {
          const dx = o.x - s.v.x, dz = o.z - s.v.z, d = Math.hypot(dx, dz); if (d > best || d > s.dist) continue;
          const rel = wrapAngle(Math.atan2(dx, dz) - want), r = (o.r ?? Math.max(o.hw, o.hd)) + 4;
          if (Math.abs(Math.sin(rel) * d) < r && Math.cos(rel) > 0) { best = d; avoid = { a: Math.atan2(dx, dz), w: Math.asin(Math.min(1, r / d)), rel }; }
        }
        if (avoid) want = avoid.a - Math.sign(avoid.rel || 1) * avoid.w;
        const e = wrapAngle(want - s.v.yaw);
        I.mx = clamp(-e * 3, -1, 1); I.my = Math.abs(e) > 1.2 ? 0.5 : 1; return I;
      }
      case 'proc':
        if (s.mode === 'pulse') { I.actP = I.act = s.lock <= 0 && Math.abs(s.needle - s.zone) < s.win_ * 0.5; return I; }
        I.act = s.val + s.vel * 0.2 < s.band; I.alt = s.mode === 'twin' && (s.heat > 0.6 || (s.on2 && s.heat > 0.4)); return I;
      case 'fly':
        if (b.mode === 'ascend') { I.mx = clamp(-(s.x * 3 + s.vx * 1.5), -1, 1); I.my = clamp(-(s.y * 3 + s.vy * 1.5), -1, 1); return I; }
        if (b.mode === 'dock') { I.alt = true; I.my = s.z > 25 ? 0.6 : 0; return I; }
        if (b.mode === 'eva') {
          if (s.crawl) { const dx = s.goal.x - s.p.x, dz = s.goal.z - s.p.z, l = Math.hypot(dx, dz) || 1; I.mx = dx / l; I.my = dz / l; return I; }
          I.alt = true; I.actP = s.canGrab && s.dist < T.evaGrabM * 0.8; return I;
        }
        if (tick && !s.flying) { if (!s.ok) { s.act('thrust', s.sol.thrust); s.act('swing', s.sol.swing); } else s.act('go'); }
        return I;
    }
    if (!tick) return I;
    switch (b.kind) {
      case 'talk': if (s.asking) s.act('choose', s.opts.findIndex((o) => o.q === Math.max(...s.opts.map((q) => q.q)))); else s.act('next'); break;
      case 'calc': if (s.r.done) s.act('go'); else for (const k in b.answer) s.act('set', k, b.answer[k]); break;
      case 'build': s.act('pick', s.opts.findIndex((o) => o.label === s.item.pick)); break;
      case 'scan': s.act('pick', s.item.x, s.item.y); break;
      case 'code': if (s.waiting) s.act('next'); else s.act('key', s.want); break;
    }
    return I;
  }
}

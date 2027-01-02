// Autopilot used by tests, the demo mode and trailer capture.
import { T } from './tuning.js';
import { createGround, blankInput, lureOffset } from './sim.js';
import { createFlight } from './flight.js';
import { createPuzzle } from './puzzle.js';
import { GROUND } from './layout.js';
import { clamp, dist } from './util.js';

export function createSim(ch, bi, o) {
  const m = ch.beats[bi].mode;
  if (GROUND.has(m)) return createGround(ch, bi, o);
  if (m === 'fly') return createFlight(ch, bi, o);
  if (m === 'puzzle' || m === 'command') return createPuzzle(ch, bi, o);
  return null;
}

function toward(I, S, x, z, k = 1) {
  const p = S.p; let dx = x - p.x, dz = z - p.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  for (const o of S.L.obstacles) { // steer around obstacles ahead
    const ox = o.x - p.x, oz = o.z - p.z, od = Math.hypot(ox, oz), ahead = (ox * dx + oz * dz);
    if (ahead > 0 && od < o.r + 2.5 && od < d + o.r) {
      const side = ox * dz - oz * dx; if (Math.abs(side) > o.r + 0.8) continue;
      const s = side > 0 ? -1 : 1; dx += dz * s * 1.5; dz -= (x - p.x) / d * s * 1.5;
    }
  }
  const n = Math.hypot(dx, dz) || 1; I.mx = dx / n * k; I.mz = dz / n * k; return d;
}

export function bot(S) {
  const I = blankInput(); if (S.state !== 'play') return I;
  const p = S.p, tick = Math.floor(S.t * 60) % 12 === 0;
  if (S.kind === 'fly') {
    let g = S.boss ?? S.target ?? { x: 0, y: 0 }, tx = g.x, ty = g.y;
    for (const h of S.haz) if (!h.fired) {
      if (h.wall) { if (Math.abs(ty - h.y) < 5 || Math.abs(p.y - h.y) < 5) ty = h.y + (h.y > 0 ? -8 : 8); }
      else if (Math.hypot(p.x - h.x, p.y - h.y) < 9 || Math.hypot(tx - h.x, ty - h.y) < 8) { const a = Math.atan2(-h.y, -h.x || 0.1); tx = h.x + Math.cos(a) * 11; ty = h.y + Math.sin(a) * 11; }
    }
    for (const r of S.rocks) if (r.z < p.z && p.z - r.z < 50 && (r.col ? Math.abs(r.x - p.x) : Math.hypot(r.x - p.x, r.y - p.y)) < r.r + 3) { tx = r.x + (r.x > 0 ? -1 : 1) * (r.r + 6); ty = p.y; }
    I.mx = clamp((tx - p.x) * 0.25, -1, 1); I.mz = -clamp((ty - p.y) * 0.25, -1, 1);
    I.act = S.boss ? true : (S.t % 8) < 2;
    return I;
  }
  if (S.mode === "hunt" && !S.stealth && !S.target) return I;
  if (S.mode === 'explore') {
    if (!S.target) return I;
    if (S.near) { I.actP = tick; return I; }
    toward(I, S, S.target.x, S.target.z);
  } else if (S.mode === 'run') {
    let x = 0; const m = S.motes.find(m => !m.got && m.z < p.z - 1); if (m) x = m.x;
    for (const z of S.zones) if (!z.fired && Math.abs(z.x - p.x) < z.r + 0.5) { x = z.x + (z.x > 0 ? -1 : 1) * (z.r + 1); if (Math.abs(z.z - p.z) < 3 && z.t > z.dur - 0.3) I.dashP = true; }
    toward(I, S, clamp(x, -S.L.w + 0.5, S.L.w - 0.5), p.z - 6);
    for (const w of S.barriers) { const d = p.z - w.z; if (d < 1.6 && d > -0.5) { I.jump = true; if (p.ground && d > 0) I.jumpP = true; } }
  } else if (S.mode === 'hunt' && S.stealth) {
    if (!S.target) return I;
    toward(I, S, S.target.x, S.target.z);
    if (S.notice > 0.3 && p.altCd <= 0) I.actP = true;
    else if (S.notice > 0.5) { I.sneak = true; }
  } else if (S.mode === 'hunt') {
    const L = S.lure;
    if (L.phase === 'approach') { if (S.near) I.actP = tick; else toward(I, S, S.target.x, S.target.z); }
    else if (L.phase === 'lure') { if (Math.abs(lureOffset(L)) < 0.02 && L.clock > 1) I.actP = true; }
    else if (L.phase === 'strike') { if (S.near && dist(S.marks[1], p) < 3) I.actP = tick; else toward(I, S, S.marks[1].x, S.marks[1].z); }
  } else if (S.mode === 'fight') {
    const e = S.target; if (!e) return I;
    const d = dist(e, p) - e.rad, gun = S.weapon.gun;
    const danger = S.zones.find(z => !z.mine && dist(z, p) < z.r + 0.5);
    const threat = S.ents.find(o => o.kind === 'foe' && o.st === 'wind' && o.stT > o.wind - 0.12 && dist(o, p) < 6);
    if (danger) { toward(I, S, p.x + (p.x - danger.x) + 0.1, p.z + (p.z - danger.z)); I.dashP = p.dashCd <= 0; }
    else if (threat && p.dashCd <= 0 && (S.stats.perfect + Math.floor(S.t)) % 2) { I.mx = Math.cos(p.yaw); I.mz = -Math.sin(p.yaw); I.dashP = true; }
    else if (gun) { if (d > 10) toward(I, S, e.x, e.z); else if (d < 5) toward(I, S, 2 * p.x - e.x, 2 * p.z - e.z); else { toward(I, S, e.x, e.z, 0.6); [I.mx, I.mz] = [I.mz, -I.mx]; } I.aim = Math.atan2(e.x - p.x, e.z - p.z); }
    else if (d > T.biteRangeU * 0.6) toward(I, S, e.x, e.z);
    if (gun) I.act = true; else if (d < T.magnetU * 0.8 && tick) I.actP = true;
    if (p.altCd <= 0 && d < (S.weapon.kind === 'pounce' ? 7 : 14) && tick) I.altP = true;
  }
  return I;
}

// Drive a puzzle one move.
export function botAct(S) { const m = S.solve(); if (m) S.act(...m); return !!m; }

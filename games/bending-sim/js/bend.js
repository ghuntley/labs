// The eight techniques: how each one pushes on the simulation.
import { R, B, TECH } from './tuning.js';
import { W, H, M, AD, AW, AN, idx, isSoft } from './sim.js';
import { clamp, len } from './util.js';

export const SURGE = 0, FROST = 1, RAISE = 2, CLEAVE = 3, BLAZE = 4, SMELT = 5, GALE = 6, VORTEX = 7;

// Visit cells near a segment with falloff f in 0..1.
export function stroke(ax, ay, bx, by, r, fn) {
  const x0 = Math.max(1, Math.floor(Math.min(ax, bx) - r)), x1 = Math.min(W - 2, Math.ceil(Math.max(ax, bx) + r));
  const y0 = Math.max(1, Math.floor(Math.min(ay, by) - r)), y1 = Math.min(H - 2, Math.ceil(Math.max(ay, by) + r));
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, r2 = r * r;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const cx = x + 0.5 - ax, cy = y + 0.5 - ay;
    let t = l2 > 0 ? (cx * dx + cy * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = cx - dx * t, ey = cy - dy * t, d2 = ex * ex + ey * ey;
    if (d2 < r2) { const q = 1 - d2 / r2; fn(y * W + x, q * q * (3 - 2 * q) , ex, ey); }
  }
}

// Bending an element where it already lives is cheaper.
export function affinity(sim, tech, x, y) {
  const el = TECH[tech].el;
  let hit = 0, n = 0;
  sim.disc(x, y, 4, j => {
    n++;
    if (el === 0 && (sim.w[j] > 0.25 || sim.ice[j] > 0.2 || sim.snow[j] > 0.3)) hit++;
    else if (el === 1 && (sim.mat[j] === M.ROCK || sim.mat[j] === M.BASALT)) hit++;
    else if (el === 2 && (sim.fire[j] > 0 || sim.lava[j] > 0 || sim.t[j] > 200)) hit++;
    else if (el === 3 && sim.h[j] > 11) hit++;
  });
  return n ? hit / n : 0;
}
export const costMul = aff => 1 - 0.5 * Math.min(1, aff * 2.5);

// A stroke in progress. `apply` is called once per tick it is held.
export function beginStroke(sim, tech, x, y, o, power = 1) {
  const i = idx(x, y);
  const s = { tech, o, x, y, sx: x, sy: y, dx: 0, dy: 0, age: 0, power, h0: sim.h[i], dist: 0, v: null, top: 0, src: null };
  if (tech === SURGE) { const deep = deepAround(sim, x, y); sim.disc(x, y, 4, j => { if (!s.src && sim.w[j] > 0.6 && (sim.rest[j] > 0 || deep)) s.src = [j % W + 0.5, ((j / W) | 0) + 0.5]; }); }
  const rad = radius(s);
  if (tech === VORTEX) {
    s.v = sim.addVortex(x, y, o, power);
    s.v.life = s.v.max = B.vortexLifeS * (power > 1 ? 1.3 : 1);
  } else if (tech === RAISE) {
    // Pillar: an instant heave that tosses whatever stands on it.
    s.top = crest(sim, i, power);
    stroke(x, y, x, y, rad, (j, f) => heave(sim, j, f, 1.6 * power * f + 0.2, s));
    sim.impacts.push({ x, y, r: rad + 0.8, dmg: 22 * power, kind: 'heave', o });
  } else if (tech === CLEAVE) {
    s.breach = sim.w[i] + sim.lava[i] > 0.5;
    s.top = s.breach ? Math.min(s.h0 + 0.5, sim.surf(i) - 2.6) : s.h0 - B.cleaveMax * 0.55 * (power > 1 ? 1.3 : 1);
    stroke(x, y, x, y, rad, (j, f) => dig(sim, j, f, 1.0 * power * f + 0.1, s));
    sim.impacts.push({ x, y, r: rad + 0.8, dmg: 16 * power, kind: 'quake', o });
  } else if (tech === SURGE) {
    stroke(x, y, x, y, rad, (j, f) => { if (sim.w[j] < B.surgeCap) sim.w[j] += B.surgeTap * f * power; sim.own[j] = o; });
    sim.impacts.push({ x, y, r: rad, dmg: 6 * power, kind: 'splash', o });
  } else if (tech === GALE) {
    sim.impacts.push({ x, y, r: 5, dmg: 2, kind: 'gust', o });
  }
  return s;
}
// Enough standing water nearby to raise a real wave.
export function deepAround(sim, x, y) { let v = 0; sim.disc(x, y, 6, j => { if (sim.w[j] > 0.8) v += sim.w[j]; }); return v > 60; }
export const radius = s => TECH[s.tech].r * (s.power > 1 ? B.ascendRadius : 1);

// Crest height for a ridge: measured from the ground, or from the waterline.
const crest = (sim, i, p) => Math.max(sim.base[i] + B.raiseMax * 0.75 * (p > 1 ? 1.3 : 1), Math.min(sim.surf(i) + 2.5, sim.base[i] + B.raiseMax * 1.5));
function heave(sim, j, f, amt, s) {
  if (sim.lock[j]) return;
  sim.own[j] = s.o;
  if (sim.ice[j] > 0.15 && sim.w[j] < 0.3) { // heaving under ice throws up an ice ridge
    if (sim.h[j] + sim.ice[j] < s.top + 1) sim.ice[j] += amt * 0.8;
    return;
  }
  // Ridge crest follows the stroke, never above the ceiling for this stroke.
  const ceil = Math.min(R.maxH, Math.max(s.top, sim.base[j] + 1.5) - (1 - f) * 2.2, sim.base[j] + B.raiseMax * 1.6);
  if (sim.h[j] >= ceil) return;
  const up = Math.min(amt, ceil - sim.h[j]);
  sim.h[j] += up;
  if (sim.h[j] - sim.base[j] > 0.7 && f > 0.25) {
    if (sim.mat[j] !== M.OBSIDIAN && sim.mat[j] !== M.BASALT && sim.mat[j] !== M.GLASS) sim.mat[j] = M.ROCK;
    sim.veg[j] = 0; sim.fire[j] = 0; sim.moist[j] = 0;
  }
}
function dig(sim, j, f, amt, s) {
  if (sim.lock[j]) return;
  sim.own[j] = s.o;
  if (sim.ice[j] > 0) { const c = Math.min(sim.ice[j], amt * 1.5); sim.ice[j] -= c; sim.w[j] += c; if (c > 0.05) sim.react('shatter', c * 0.3, j); return; }
  const flo = Math.max(R.minH, Math.min(s.top, sim.base[j] - 1.0) + (1 - f) * (1 - f) * 3, sim.base[j] - 9);
  if (sim.h[j] <= flo) return;
  sim.h[j] -= Math.min(amt, sim.h[j] - flo);
  sim.veg[j] = Math.max(0, sim.veg[j] - amt * 1.5); sim.snow[j] = 0;
  if (sim.veg[j] < 0.05) sim.fire[j] = 0;
  if (sim.base[j] - sim.h[j] > 1.2 && isSoft(sim.mat[j])) { sim.mat[j] = M.ROCK; sim.moist[j] = 0; } // cut faces hold
  else if (sim.mat[j] === M.GLASS || sim.mat[j] === M.BRICK) sim.mat[j] = M.ROCK;
}

export function holdStroke(sim, s, x, y, dt) {
  x = clamp(x, 1.5, W - 2.5); y = clamp(y, 1.5, H - 2.5);
  const ax = s.x, ay = s.y;
  let mx = x - ax, my = y - ay, d = len(mx, my);
  const maxStep = 90 * dt; // very fast flicks are followed, not teleported
  if (d > maxStep) { x = ax + mx / d * maxStep; y = ay + my / d * maxStep; mx = x - ax; my = y - ay; d = maxStep; }
  if (d > 0.05) {
    const k = Math.min(1, d / 1.5);
    s.dx += (mx / d - s.dx) * k; s.dy += (my / d - s.dy) * k;
    const l = len(s.dx, s.dy) || 1; s.dx /= l; s.dy /= l;
  }
  s.age += dt; s.dist += d;
  const r = radius(s), p = s.power, o = s.o;
  // Moving strokes spread the same effort over more ground, with a floor.
  const e = dt * p * (d > r ? Math.min(2.2, d / r) : 1);
  // Earthworks keep a floor of effort per cell crossed, so a quick flick still cuts.
  s.extra = 0;
  let ee = e;
  if ((s.tech === RAISE || s.tech === CLEAVE) && d * B.earthPerC * p > e) { ee = d * B.earthPerC * p; s.extra = (ee - e) / p; }
  const { w, t, ice, lava, h } = sim;
  if (s.tech <= CLEAVE && sim.restList.length && (s.age <= dt || ((s.age * 20) | 0) % 6 === 0)) sim.loosen(x, y, r + 5, s.tech === SURGE ? 6 : s.tech === FROST ? 4 : 25);

  switch (s.tech) {
    case SURGE: {
      // Gather water from around the stroke and drive it forward.
      let gathered = 0;
      // A stroke that began in water keeps drawing on that source.
      if (s.src && len(x - s.src[0], y - s.src[1]) > B.surgeReach) {
        // carry the source along if still over water, else the wave is spent
        const j = idx(x, y); if (sim.rest[j] > 0 && w[j] > 0.5) s.src = [x, y]; else { s.src = null; s.spent = true; }
      }
      if (s.src) {
        const want = B.surgeDraw * 40 * dt * p;
        let avail = 0;
        sim.disc(s.src[0], s.src[1], 7, j => { if (w[j] > 0.3) avail += w[j] - 0.3; });
        if (avail > 1) {
          const k = Math.min(0.5, want / avail);
          sim.disc(s.src[0], s.src[1], 7, j => { if (w[j] > 0.3) { const take = (w[j] - 0.3) * k; w[j] -= take; gathered += take; } });
        } else { s.src = null; s.spent = true; }
      }
      if (!s.src && !s.spent) { const j = idx(x + s.dx * 3, y + s.dy * 3); if (w[j] > 0.6 && (sim.rest[j] > 0 || deepAround(sim, x, y))) s.src = [j % W + 0.5, ((j / W) | 0) + 0.5]; }
      let cells = 0;
      if (gathered > 0) stroke(ax - s.dx, ay - s.dy, x + s.dx, y + s.dy, r, (j, f) => { cells += f; });
      const share = cells > 0 ? gathered / cells : 0;
      const moving = len(s.dx, s.dy) > 0.1;
      stroke(ax - s.dx, ay - s.dy, x + s.dx, y + s.dy, r, (j, f) => {
        sim.own[j] = o;
        const add = B.surgeDepthPerS * e * f;
        if (w[j] < B.surgeCap * (p > 1 ? 1.3 : 1) && share <= 0) w[j] += add;
        w[j] += share * f;
        if (moving) {
          const push = B.surgePush * p * (0.4 + f);
          sim.px[j] = s.dx * push; sim.py[j] = s.dy * push;
        }
        if (sim.fire[j] > 0 && w[j] > 0.03) { sim.fire[j] = 0; t[j] = 70; sim.addSteam(j, 0.03); sim.react('steam', 0.03, j); }
      });
      if (moving) stroke(ax - s.dx * 5, ay - s.dy * 5, x, y, r * 1.3, (j, f) => {
        if (w[j] > 0.05) { sim.px[j] = s.dx * B.surgePush * p * (0.3 + f * 0.7); sim.py[j] = s.dy * B.surgePush * p * (0.3 + f * 0.7); }
      });
      break;
    }
    case FROST:
      stroke(ax, ay, x, y, r, (j, f) => {
        sim.own[j] = o;
        const c = B.frostDegPerS * e * (0.35 + f);
        if (lava[j] > 0) { t[j] -= c * 9; sim.vent[j] = 0; return; }
        if (sim.fire[j] > 0) { sim.fire[j] = 0; t[j] = 60; }
        if (t[j] > 250 && !isSoft(sim.mat[j])) shatter(sim, j, o);
        if (t[j] > 20) t[j] -= c * 4;
        if (t[j] > B.frostFloor) t[j] = Math.max(B.frostFloor, t[j] - c * (w[j] > 0 ? 1.6 : 1));
        if (w[j] <= 0.02 && ice[j] <= 0) {
          if (sim.moist[j] > 0.5 && t[j] < -10) { ice[j] += 0.12; sim.moist[j] = 0.3; sim.react('ice', 0.12, j); }
          else if (t[j] < -15) sim.snow[j] = Math.min(0.6, sim.snow[j] + dt * 0.8 * f);
        }
        const a = sim.ai(j);
        if (sim.steam[a] > 0.05) { const cnd = sim.steam[a] * 0.08; sim.steam[a] -= cnd; sim.snow[j] = Math.min(1.5, sim.snow[j] + cnd * 0.3); sim.react('snow', cnd * 0.2, j); }
      });
      break;
    case RAISE: {
      // Follow the lie of the land so a ridge over a slope stays a ridge.
      const g = crest(sim, idx(x, y), p);
      if (d > 0.05) s.top += (g - s.top) * Math.min(1, dt * 6);
      else s.top = Math.max(s.top, Math.min(s.top + dt * 1.5, sim.base[idx(x, y)] + B.raiseMax * 1.3));
      stroke(ax, ay, x, y, r, (j, f) => heave(sim, j, f, B.raisePerS * ee * (0.3 + f) * (d > 0.3 ? 1.8 : 1), s));
      break;
    }
    case CLEAVE: {
      // Channels run downhill along the stroke: the floor never climbs, so a
      // cut that starts in a lake or crater breaches whatever rim it crosses.
      const j0 = idx(x, y), g = Math.min(sim.base[j0], h[j0] + 1.5) - B.cleaveMax * 0.55 * (p > 1 ? 1.3 : 1);
      if (d > 0.05) s.top = Math.max(Math.min(s.top - d * 0.06, Math.max(g, s.top - d * 0.5)), sim.base[j0] - 9);
      else s.top = Math.max(s.top - dt * 1.5, sim.base[j0] - B.cleaveMax * 1.2);
      // A cut led out of a lake or crater bites harder, so even a hurried breach opens.
      const bite = s.breach && d > 0.3 ? B.breachMul : 1;
      stroke(ax, ay, x, y, s.breach ? r * 1.15 : r, (j, f) => dig(sim, j, f, B.cleavePerS * ee * bite * (0.4 + f) * (d > 0.3 ? 2.6 : 1.2), s));
      break;
    }
    case BLAZE:
      stroke(ax, ay, x, y, r, (j, f) => {
        sim.own[j] = o;
        if (lava[j] > 0) { t[j] = Math.min(R.lavaDeg, t[j] + 200 * e); return; }
        const c = B.blazeDegPerS * e * (0.3 + f);
        if (t[j] < -8 && !isSoft(sim.mat[j]) && w[j] <= 0 && ice[j] <= 0.05) shatter(sim, j, o);
        if (w[j] > 0.05 || ice[j] > 0) { if (t[j] < 260) t[j] += c * (ice[j] > 0 ? 0.35 : 0.6); }
        else if (t[j] < B.blazeCap) t[j] = Math.min(B.blazeCap, t[j] + c);
        if (sim.snow[j] > 0) t[j] += c * 0.2;
      });
      break;
    case SMELT: {
      const cap = B.smeltCap * (p > 1 ? 1.4 : 1), mv = d > 0.2 ? 1.6 : 1;
      stroke(ax, ay, x, y, r, (j, f) => {
        sim.own[j] = o;
        if (sim.lock[j]) { if (t[j] < 500) t[j] += 300 * e * f; return; }
        if (lava[j] > 0) {
          t[j] = Math.max(t[j], R.lavaDeg - 200);
          if (lava[j] < cap * (0.4 + f * 0.6)) { const add = B.smeltLavaPerS * e * f * mv; lava[j] += add; sim.react('lava', add * 0.5, j); }
          return;
        }
        if (t[j] < -8 && !isSoft(sim.mat[j]) && ice[j] <= 0.05) shatter(sim, j, o);
        const c = B.smeltDegPerS * e * (0.3 + f) * mv;
        if (w[j] > 0.05 || ice[j] > 0) { t[j] = Math.min(400, t[j] + c * 0.5); return; }
        const m = sim.mat[j];
        if (m === M.SAND) { if (t[j] + c > R.glassDeg) { sim.mat[j] = M.GLASS; sim.react('glass', 1, j); t[j] = R.glassDeg; return; } }
        if ((m === M.SOIL || m === M.ASH) && sim.moist[j] > 0.4 && t[j] + c > R.bakeDeg) { sim.mat[j] = M.BRICK; sim.moist[j] = 0; sim.veg[j] = 0; sim.fire[j] = 0; sim.addSteam(j, 0.02); sim.react('clay', 1, j); t[j] = R.bakeDeg; return; }
        t[j] += m === M.GLASS || m === M.BRICK ? c * 0.6 : c;
        if (t[j] > R.meltDeg && f > 0.3) {
          const add = 0.16 * (0.5 + f);
          lava[j] = add; h[j] = Math.max(R.minH, h[j] - add * 0.5); t[j] = R.lavaDeg - 200;
          sim.veg[j] = 0; sim.fire[j] = 0; sim.moist[j] = 0; sim.snow[j] = 0;
          sim.react('lava', add, j);
        } else if (t[j] > R.meltDeg) t[j] = R.meltDeg - 10;
      });
      break;
    }
    case GALE: {
      const moving = len(s.dx, s.dy) > 0.1;
      for (let a = 0; a < AN; a++) {
        const cx = (a % AW) * AD + 2, cy = ((a / AW) | 0) * AD + 2;
        // reach ahead of the stroke
        const rx = cx - x, ry = cy - y;
        const along = rx * s.dx + ry * s.dy, across = Math.abs(rx * s.dy - ry * s.dx);
        let f;
        if (moving) {
          if (along < -r * 1.5 || along > r * 3.2 || across > r * 1.3) continue;
          f = (1 - across / (r * 1.3)) * (along > 0 ? 1 - along / (r * 3.2) : 1);
          const k = Math.min(1, f * dt * 14 + 0.15 * f);
          const sp = B.galeMax * (p > 1 ? 1.25 : 1) * (0.5 + 0.5 * f);
          sim.wu[a] += (s.dx * sp - sim.wu[a]) * k; sim.wv[a] += (s.dy * sp - sim.wv[a]) * k;
        } else {
          const dd = len(rx, ry);
          if (dd > r * 1.6 || dd < 0.01) continue;
          f = 1 - dd / (r * 1.6);
          sim.wu[a] += (rx / dd * 16 * f - sim.wu[a]) * 0.3; sim.wv[a] += (ry / dd * 16 * f - sim.wv[a]) * 0.3;
        }
      }
      stroke(ax, ay, x + s.dx * 6, y + s.dy * 6, r * 0.8, (j, f) => {
        sim.own[j] = o;
        if (sim.fire[j] > 0) {
          sim.fire[j] = Math.min(1.3, sim.fire[j] + dt);
          if (moving && sim.embers.length < R.maxEmbers && sim.rng.next() < 0.02) sim.embers.push({ x: j % W + 0.5, y: ((j / W) | 0) + 0.5, z: h[j] + 1.5, life: 1 + sim.rng.next() * 1.5, o });
        }
        if (w[j] > 0.05 && moving) { sim.px[j] = s.dx * 8 * f; sim.py[j] = s.dy * 8 * f; }
      });
      break;
    }
    case VORTEX:
      if (s.v && s.v.life > 0) {
        s.v.tx = x; s.v.ty = y; s.v.held = 0.2;
        if (s.age < 6) s.v.life = Math.max(s.v.life, 2.5);
      }
      break;
  }
  s.x = x; s.y = y;
}

// Sudden swings between frozen and furnace-hot crack stone and armour.
export function shatter(sim, j, o) {
  if (sim.lock[j]) return;
  const m = sim.mat[j];
  sim.react('shatter', 0.15, j);
  if (sim.ice[j] > 0) { sim.w[j] += sim.ice[j] * 0.7; sim.addSteam(j, sim.ice[j] * 0.3); sim.ice[j] = 0; }
  if ((m === M.ROCK || m === M.BASALT || m === M.OBSIDIAN || m === M.GLASS || m === M.BRICK) && sim.h[j] > sim.base[j] - 1) {
    sim.h[j] = Math.max(R.minH, sim.h[j] - 0.35);
    if (sim.rng.next() < 0.3) sim.mat[j] = m === M.GLASS ? M.SAND : M.ROCK;
  }
  sim.t[j] = 120;
  sim.own[j] = o;
}

// Brains for Dario, his subagents, stand-in teammates and the autopilot.
import { T, clamp } from './tuning.js';
import { ITEMS, GOLD, CELL, RACK, TOKEN, REVIEW, RAIL, ESSAY, LIMIT, THINK, REFUSE, BASES, mulOf } from './rules.js';

const W = T.arenaW, H = T.arenaH;
const RUN = 0, THINKING = 2, CAST = 3;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function steer(b, x, y, slow = 0) {
  const dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy);
  if (d < 4) { b.ix = b.iy = 0; return d; }
  const k = slow && d < slow ? d / slow : 1;
  b.ix = dx / d * k; b.iy = dy / d * k;
  return d;
}

function pick(m, b, home, others, greed = 1) {
  let best = null, bs = 0;
  for (const it of m.items) {
    const d = ITEMS[it.k];
    if (b.team && it.k === CELL) continue;
    if (!b.team && d.load && b.load >= b.mods.maxLoad && m.viralT <= 0) continue;
    if (!b.team && m.shielded(it)) continue;
    const wait = it.lock - m.t;
    if (wait > (it.k === GOLD ? 2.3 : 0.8)) continue;
    const dd = dist(b, it);
    let v = it.k === CELL ? 22 : it.k === TOKEN ? 4 : d.value * (it.k === GOLD ? 1.6 : 1);
    if (it.k === RACK) v *= 0.9;
    // Prefer things on the way, and not deep in the other camp.
    const back = dist(it, home);
    let cost = dd + back * (b.team ? 0.45 : 0.7) * greed + 90;
    if (others.some(o => o !== b && o.ai.goal === it.id)) cost *= 1.8;
    const s = v / cost;
    if (s > bs) { bs = s; best = it; }
  }
  return best;
}

export function driveRival(m, r, dt) {
  const ai = r.ai, home = BASES[1], skill = m.venue.skill;
  ai.think -= dt;
  const quota = r.boss ? (skill < 0.7 ? 4 : skill < 0.9 ? 6 : 7) : 3;
  let goal = ai.goal != null ? m.items.find(it => it.id === ai.goal) : null;
  if (ai.think <= 0 || (!goal && !ai.home)) {
    ai.think = r.boss ? 0.5 - skill * 0.3 : 0.45;
    goal = pick(m, r, home, m.rivals);
    ai.goal = goal?.id ?? null;
    const worth = r.haul * mulOf(r.load) * m.rivalMul();
    const left = m.length - m.t;
    if (r.load > 0 && (r.load >= quota || !goal || m.score[1] + worth >= m.target || left < dist(r, home) / 250 + 1.5 ||
      (dist(r, home) < 200 && r.load >= 3) || (goal && dist(r, goal) > 420 && r.load >= 3))) ai.home = true;
    if (goal?.k === GOLD && r.load < quota + 4 && left > 6) ai.home = false;
  }
  if (r.load === 0) ai.home = false;
  if (ai.home) { steer(r, home.x, home.y); return; }
  if (goal) { steer(r, goal.x, goal.y); return; }
  steer(r, W * 0.62, H / 2 + Math.sin(m.t * 0.7 + r.id * 2) * 160, 80);
}

// ------------------------------------------------------------ Dario's playbook
export function cast(m, k, p) {
  const boss = m.boss, home = BASES[0];
  const lead = 0.3;
  const px = clamp(p.x + p.vx * lead, 80, W - 80), py = clamp(p.y + p.vy * lead, 80, H - 80);
  const hard = m.venue.skill + (m.phase2 ? 0.2 : 0);
  switch (k) {
    case REVIEW: {
      const warn = T.reviewTrackSec + T.reviewLockSec + (m.vi === 0 ? 0.12 : 0) + (m.assist < 1 ? 0.2 : 0) + (m.coop ? 0.1 : 0);
      if (m.moves === 0 && !m.coop && m.vi === 0) {
        // The very first stamp of a run lands politely beside a newcomer.
        m.addHazard(REVIEW, { x: clamp(p.x + (p.x < W / 2 ? 120 : -120), 60, W - 60), y: p.y, warn });
        break;
      }
      m.addHazard(REVIEW, { x: p.x, y: p.y, warn, track: T.reviewTrackSec, who: p.slot });
      if (hard > 0.8) {
        // Follow-up stamps bracket the way home.
        const a = Math.atan2(home.y - p.y, home.x - p.x);
        const sides = m.phase2 ? [-1, 1] : [m.rand() < 0.5 ? 0 : (m.rand() < 0.5 ? -1 : 1)];
        sides.forEach((s, i) => {
          const aa = a + s * 0.9;
          const x = p.x + Math.cos(aa) * 200, y = clamp(p.y + Math.sin(aa) * 200, 70, H - 70);
          if (x > 290) m.addHazard(REVIEW, { x, y, warn: warn + 0.3 + i * 0.2 });
        });
      }
      break;
    }
    case RAIL: {
      const a = Math.atan2(home.y - p.y, home.x - p.x), d = Math.min(150, dist(p, home) * 0.5);
      // Always slanted, so the fence never reads edge-on in either orientation.
      const slant = Math.PI + (p.y < H / 2 ? 0.6 : -0.6);
      m.addHazard(RAIL, { x: clamp(p.x + Math.cos(a) * d, 300, W - 260), y: clamp(p.y + Math.sin(a) * d, 150, H - 150), a: slant });
      break;
    }
    case ESSAY: {
      // Alternate between lanes across and along the floor.
      const across = m.rand() < 0.6;
      if (across) {
        const down = m.rand() < 0.5, x = clamp(px, 240, W - 160);
        m.addHazard(ESSAY, { x, y: down ? 0 : H, a: down ? Math.PI / 2 : -Math.PI / 2, len: H });
      } else {
        m.addHazard(ESSAY, { x: W, y: clamp(py, 70, H - 70), a: Math.PI, len: W, warn: T.essayWarnSec });
      }
      break;
    }
    case LIMIT: {
      const a = Math.atan2(home.y - p.y, home.x - p.x), d = Math.min(170, dist(p, home) * 0.5);
      m.addHazard(LIMIT, { x: clamp(p.x + Math.cos(a) * d, 330, W - 260), y: clamp(p.y + Math.sin(a) * d, 110, H - 110) });
      break;
    }
    case THINK:
      boss.mood = THINKING; boss.moodT = T.thinkSec + 0.2;
      m.addHazard(THINK, { x: boss.x, y: boss.y });
      return true;
    case REFUSE: {
      let best = null, bn = 0;
      for (const it of m.items) {
        if (!ITEMS[it.k].load || it.x < 420 || it.x > W - 300) continue;
        let n = 0;
        for (const o of m.items) if (ITEMS[o.k].load && dist(o, it) < T.refuseRadius) n += ITEMS[o.k].value;
        n -= dist(it, p) * 0.03;
        if (n > bn) { bn = n; best = it; }
      }
      if (!best) return false;
      m.addHazard(REFUSE, { x: best.x, y: clamp(best.y, 120, H - 120) });
      break;
    }
  }
  if (boss.mood === RUN) { boss.mood = CAST; boss.moodT = 0.25; }
  return true;
}

export function direct(m, dt) {
  const boss = m.boss, v = m.venue;
  if (v.finale && !m.phase2 && Math.max(m.score[0], m.score[1]) > m.target * 0.5) {
    m.phase2 = true;
    m.emit('phase2', { x: boss.x, y: boss.y });
    if (!m.coop) m.setHelpers(2);
    m.moveT = Math.min(m.moveT, 2.5);
  }
  if (m.viralT > 0) return;
  m.moveT -= dt * (m.coop ? 1 + 0.35 * (m.crew - 1) : 1) * (m.phase2 ? 1.3 : 1) * (m.assist < 1 ? 0.7 : 1);
  if (m.moveT > 0 || boss.mood !== RUN) return;
  const live = new Set(m.hazards.filter(h => h.k === REVIEW || h.k === ESSAY || h.k === THINK || m.t < h.t0 + h.warn + 1.5).map(h => h.k)).size;
  if (live >= v.maxMoves + (m.coop ? Math.floor(m.crew / 2) : 0)) { m.moveT = 0.5; return; }
  const targets = m.players.filter(p => p.stuckT <= 0 && dist(p, BASES[0]) > 190);
  if (!targets.length) { m.moveT = 0.4; return; }
  targets.sort((a, b) => b.load - a.load);
  const p = targets[m.rand() < 0.7 ? 0 : Math.floor(m.rand() * targets.length)];

  // Introduce each venue's newest trick first.
  const fresh = v.moves.filter(k => !(m.shown ??= new Set()).has(k));
  const newest = m.vi > 0 ? fresh.filter(k => k === [RAIL, ESSAY, THINK, REFUSE, THINK][m.vi] || (m.vi === 2 && k === LIMIT)) : [];
  // Long-lived obstacles don't hold up the next stamp or essay.
  let options = v.moves.filter(k => !m.hazards.some(h => h.k === k));
  options = options.filter(k => {
    if (k === RAIL) return p.load >= 2 && dist(p, BASES[0]) > 300;
    if (k === THINK) return m.items.filter(it => ITEMS[it.k].load && dist(it, boss) < T.thinkRadius).length >= 3;
    if (k === LIMIT) return dist(p, BASES[0]) > 300;
    return true;
  });
  if (options.length > 1) options = options.filter(k => k !== m.lastMove);
  const intro = (m.vi === 0 ? fresh : newest).filter(k => options.includes(k));
  const k = intro.length ? intro[0] : options[Math.floor(m.rand() * options.length)];
  if (k === undefined || !cast(m, k, p)) { m.moveT = 0.6; return; }
  m.shown.add(k);
  m.lastMove = k;
  m.moves++;
  m.moveT = v.moveGap * m.r(0.8, 1.2);
}

// ------------------------------------------------------------ teammates and autopilot
function danger(m, p) {
  for (const h of m.hazards) {
    const left = h.t0 + h.warn - m.t;
    if (h.k === REVIEW && left > -0.05 && m.t >= h.t0 + (h.track ?? 0)) {
      const d = dist(h, p);
      if (d < h.r + 30) return { h, left, x: (p.x - h.x) / (d || 1), y: (p.y - h.y) / (d || 1) };
    } else if (h.k === ESSAY && left > -T.essayRollSec) {
      const c = Math.cos(h.a), s = Math.sin(h.a), dx = p.x - h.x, dy = p.y - h.y;
      const u = dx * c + dy * s, v = -dx * s + dy * c;
      if (Math.abs(v) < h.r + 30 && u > -20) {
        let side = v >= 0 ? 1 : -1;
        const ex = p.x - s * side * 120, ey = p.y + c * side * 120;
        if (ex < 40 || ex > W - 40 || ey < 40 || ey > H - 40) side = -side;
        return { h, left: left + Math.max(0, u / h.len) * T.essayRollSec, x: -s * side, y: c * side };
      }
    }
  }
  return null;
}

// skill 0..1 shapes reaction, greed and use of the kit.
export function driveBot(m, p, dt) {
  const ai = p.ai, home = BASES[0], skill = ai.skill ?? 0.6;
  if (p.stuckT > 0) { p.ix = p.iy = 0; return; }
  ai.think = (ai.think ?? 0) - dt;
  const quota = ai.quota ?? (skill > 0.8 ? 10 : skill > 0.4 ? 7 : 5);

  const dz = m.viralT > 0 ? null : danger(m, p);
  if (dz) {
    if (ai.seenId !== dz.h.id) { ai.seenId = dz.h.id; ai.reactAt = m.t + (1 - skill) * 0.5 + 0.1; ai.ignore = m.rand() > 0.3 + skill * 0.7; }
    if (!ai.ignore && m.t >= ai.reactAt) {
      p.ix = dz.x; p.iy = dz.y;
      if (Math.hypot(p.ix, p.iy) < 0.1) p.ix = -1;
      if (dz.left < 0.22 && p.charges > 0 && skill > 0.4) m.tryBoost(p);
      return;
    }
  }

  let goal = ai.goal != null ? m.items.find(it => it.id === ai.goal) : null;
  if (ai.think <= 0 || (!goal && !ai.home)) {
    ai.think = 0.7 - skill * 0.5;
    goal = pick(m, p, home, m.players, 0.8);
    ai.goal = goal?.id ?? null;
    const worth = p.haul * m.bankMul(p), left = m.length - m.t;
    if (p.load > 0 && (p.load >= quota || !goal || m.score[0] + worth >= m.target || left < dist(p, home) / 280 + 1.2 ||
      (dist(p, home) < 220 && p.load >= 3))) ai.home = true;
  }
  if (p.load === 0) ai.home = false;

  let tx, ty;
  const mate = m.coop && skill > 0.3 ? m.players.find(q => q !== p && q.stuckT > 0.4 && dist(p, q) < 380) : null;
  if (mate) { tx = mate.x; ty = mate.y; }
  else if (ai.home) { tx = home.x; ty = home.y; }
  else if (goal) { tx = goal.x; ty = goal.y; }
  else { tx = W * 0.4; ty = H / 2 + Math.sin(m.t + p.slot * 2) * 180; }
  const d = steer(p, tx, ty);

  // Walk around bubbles and rails, or hop the rail.
  for (const h of m.hazards) {
    if (m.t < h.t0 + h.warn || m.viralT > 0) continue;
    if (h.k === LIMIT && skill > 0.5) {
      const hd = dist(h, p) || 1;
      if (hd < h.r + 50 && Math.hypot(tx - h.x, ty - h.y) > h.r) {
        const nx = (p.x - h.x) / hd, ny = (p.y - h.y) / hd;
        if (nx * p.ix + ny * p.iy < 0) {
          const side = (nx * p.iy - ny * p.ix) > 0 ? 1 : -1;
          p.ix = -ny * side + nx * 0.3; p.iy = nx * side + ny * 0.3;
        }
      }
    } else if (h.k === RAIL) {
      const c = Math.cos(h.a), s = Math.sin(h.a), u = (p.x - h.x) * c + (p.y - h.y) * s, v = -(p.x - h.x) * s + (p.y - h.y) * c;
      const tu = (tx - h.x) * c + (ty - h.y) * s;
      if (Math.abs(u) < 80 && Math.abs(v) < h.len / 2 + 30 && tu * u < 0) {
        if (p.charges > 0 && skill > 0.3 && Math.abs(u) < 70) { p.ix = -Math.sign(u) * c; p.iy = -Math.sign(u) * s; m.tryBoost(p); }
        else {
          if (ai.railId !== h.id) {
            ai.railId = h.id; ai.side = v >= 0 ? 1 : -1;
            const ey = h.y + c * ai.side * (h.len / 2 + 40), ex = h.x - s * ai.side * (h.len / 2 + 40);
            if (ey < 40 || ey > H - 40 || ex < 40 || ex > W - 40) ai.side = -ai.side;
          }
          p.ix = -s * ai.side + Math.sign(u) * c * 0.2; p.iy = c * ai.side + Math.sign(u) * s * 0.2;
        }
      }
    }
  }
  const l = Math.hypot(p.ix, p.iy), pace = ai.pace ?? 1;
  if (l > 0.01) { p.ix *= pace / l; p.iy *= pace / l; }

  ai.kit = (ai.kit ?? 1) - dt;
  if (ai.kit > 0) return;
  ai.kit = 0.25;
  if (m.hype >= T.hypeMax && m.viralT <= 0 && m.rand() < (p.bot && m.players.some(q => !q.bot) ? 0.04 : 0.5)) { m.tryPost(p); return; }
  if (skill < 0.1 || ai.noKit) return;
  if (p.postCd <= 0 && m.rand() < skill * 0.5) {
    const boss = m.boss;
    const bubble = m.hazards.find(h => h.k === REFUSE && dist(h, p) < 500);
    const tgt = boss.mood === THINKING && dist(boss, p) < T.postRange ? boss : bubble ?? (dist(boss, p) < 520 && boss.immuneT <= 0 && boss.load >= 3 ? boss : null);
    if (tgt) { p.aim = { x: tgt.x + (tgt.vx ?? 0) * 0.3, y: tgt.y + (tgt.vy ?? 0) * 0.3 }; m.tryPost(p); p.aim = null; }
  }
  if (p.charges > 0 && p.dashT <= 0) {
    const boss = m.t - p.lastSnag > T.snagGapSec && m.rivals.find(r => r.load >= 2 && r.snagT <= 0 && dist(r, p) < 190);
    if (boss && m.rand() < skill * 0.5) { steer(p, boss.x, boss.y); m.tryBoost(p); }
    else if ((d > 380 && (ai.home || goal?.k === GOLD) && m.rand() < skill * 0.35) || (m.viralT > 0 && d > 250)) m.tryBoost(p);
  }
}

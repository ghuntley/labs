// Computer racers. They read the same course and press the same button.
import { rng, hash, clamp } from './rng.js';
import { LANES } from './course.js';
import { press, crosserX, rollerS, nextChain, chainWindow, laneOf, isMoment } from './sim.js';

export function createBrain(r, { skill = 0.7, dither = 0.1, seed = 1, mash = false, idle = false } = {}) {
  return { r, skill, dither, mash, idle, rand: rng(hash(seed, 991)), plans: new Map(), goal: r.x, nextLook: 0, mashAt: 0 };
}

function plan(b, t) {
  let p = b.plans.get(t.id);
  if (!p) {
    const { rand, skill } = b;
    const miss = rand() > 0.55 + skill * 0.47;
    const dither = rand() < b.dither;
    p = {
      miss, dither,
      delay: dither ? 9 : lerpDelay(rand, skill),
      wait: 0.4 + rand() * 0.9,
      lane: rand.int(0, 2),
      off: (rand() - 0.5) * (1 - skill) * 5,
      side: rand.chance(0.5) ? 1 : -1,
      jit: (rand() - 0.5) * (1.15 - skill) * 0.5,
    };
    b.plans.set(t.id, p);
  }
  return p;
}
const lerpDelay = (rand, skill) => 0.12 + (1 - skill) * 0.75 * rand() + rand() * 0.25;

export function drive(b, dt) {
  const r = b.r;
  if (b.idle || r.finished) { r.steer = 0; return; }
  if (b.mash) {
    r.steer = 0;
    if (r.t >= b.mashAt) { b.mashAt = r.t + 0.11; press(r); }
    return;
  }
  if (r.state === 'stall') {
    const p = plan(b, r.stall.thing);
    r.steer = 0;
    if (r.st > (p.dither ? p.wait + b.dither : 0.3 + p.wait * 0.4)) press(r);
    return;
  }
  if (r.state === 'fly') {
    const c = nextChain(r), f = r.flight;
    r.steer = clamp((f.gap.kickX - r.x) * 0.5, -1, 1) * (Math.abs(f.gap.kickX - r.x) > 0.5 ? 1 : 0);
    if (c) {
      if (c.botAt === undefined) {
        c.botAt = b.rand() < 0.35 + b.skill * 0.65 ? (b.rand() - 0.5) * (1.1 - b.skill) * 0.55 : null;
      }
      if (c.botAt !== null && f.t - c.at >= Math.min(c.botAt, chainWindow(r).late)) press(r);
    }
    return;
  }
  if (r.t >= b.nextLook) { b.nextLook = r.t + 0.08 + (1 - b.skill) * 0.15; b.goal = choose(b); }
  const dx = b.goal - r.x;
  r.steer = Math.abs(dx) < 0.15 ? 0 : clamp(dx * 0.7, -1, 1);

  const t = r.target;
  if (t && (r.state === 'run' || r.state === 'hop')) {
    const p = plan(b, t);
    const since = r.t - (r.seen.get(t.id) ?? r.t);
    const left = (t.s - r.s) / Math.max(r.v, 12);
    if (!p.dither && !(p.miss && t.type !== 'gap' && t.type !== 'doors')) {
      const ready = t.type === 'gap' ? Math.abs(r.x - t.kickX) < t.kickHalf || left < 0.3 : t.type === 'doors' ? laneOf(r.x) === p.lane || left < 0.4 : true;
      if (r.locked && since >= p.delay && ready) press(r);
      else if (r.locked && left < 0.12 && !p.miss) press(r);
    }
  }
  // Hop hurdles.
  if (r.state === 'run') {
    const th = r.course.things;
    for (let i = r.cursor; i < th.length && th[i].s < r.s + 12; i++) {
      const h = th[i];
      if (h.type !== 'hurdle' || h.s < r.s || Math.abs(h.x - r.x) > h.half + 0.3) continue;
      const p = plan(b, h);
      if (!p.miss && (h.s - r.s) / Math.max(r.v, 10) < 0.2 + p.jit * 0.3) { if (!r.target || r.target.s - r.s > 30 || !r.locked) press(r); }
      break;
    }
  }
}

function choose(b) {
  const r = b.r, th = r.course.things;
  let goal = null, best = Infinity;
  const look = 34 + b.skill * 26;
  const danger = [];
  for (let i = r.cursor; i < th.length; i++) {
    const t = th[i];
    if (t.s > r.s + look + 20) break;
    if (t.s < r.s - (t.len && t.type !== 'gap' ? t.len : 0) || (r.used.has(t.id) && t.type !== 'gold')) continue;
    const d = t.s - r.s;
    switch (t.type) {
      case 'gap': if (goal === null && t.kickHalf < 50) { const p = plan(b, t); goal = t.kickX + (p.miss ? p.side * 4 : p.off * 0.4); } break;
      case 'wall': case 'pins': case 'ride':
        if (goal === null && !t.full && d < look + 10) { const p = plan(b, t); if (!(p.miss && !isMoment(t)) || r.state === 'ride') goal = p.miss && t.type === 'wall' ? LANES[(laneOf(t.x) + 1) % 3] : t.x; }
        break;
      case 'doors': if (goal === null) { const p = plan(b, t); goal = p.dither && r.target === t ? LANES[Math.floor(r.t * 2.2) % 3] : LANES[p.lane]; } break;
      case 'perks': if (goal === null) goal = LANES[plan(b, t).lane]; break;
      case 'gold': case 'button': case 'pad':
        if (goal === null && !r.used.has(t.id) && !(t.type === 'gold' && b.noGold) && !plan(b, t).miss) goal = t.x;
        break;
      case 'block': case 'trap': case 'roller': case 'crosser': case 'stamp': case 'hurdle':
        if (d < 30 && !(t.type === 'hurdle' && t.half > 50)) danger.push(t);
        break;
      case 'spark': if (!t.air && d > 2 && d < best && d < 30) { best = d; b.spark = t.x; } break;
    }
  }
  if (goal === null) goal = best < Infinity ? b.spark : r.x * 0.98;
  if (r.state === 'ride' || r.full > 0 || !danger.length) return clamp(goal, -5.8, 5.8);

  // Pick the cheapest safe line through whatever hurts in the next moments.
  const first = danger[0];
  if (plan(b, first).miss) return goal;
  const cost = x => {
    let c = Math.abs(x - goal) * 0.25 + Math.abs(x - r.x) * 0.35;
    for (const t of danger) {
      const at = t.type === 'roller' ? rollerS(t, r) : t.s;
      const d = Math.max(0, at - r.s), w = 1 / (1 + d / 10);
      let hx = t.x, half = t.half ?? t.r;
      if (t.type === 'crosser') { hx = crosserX(t, r.clock + d / Math.max(r.v, 10)); half += 0.8; }
      if (t.type === 'stamp') { const m = r.stamps.get(t.id); if (!m) continue; hx = m.x; half = t.r + 0.3; }
      if (Math.abs(x - hx) < half + 1.0) c += 20 * w;
    }
    return c;
  };
  let pick = goal, low = cost(goal);
  for (let x = -5.6; x <= 5.6; x += 0.8) { const c = cost(x); if (c < low - 0.01) { low = c; pick = x; } }
  return pick;
}

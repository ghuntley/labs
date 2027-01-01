// Autopilot used by the attract screen, the trailer and balance tests.
import { T } from './tuning.js';
import { HR } from './content.js';
import { W } from './map.js';
import { S } from './fire.js';

export function botPrep(g, { spend = true } = {}) {
  if (g.hr) {
    const opts = HR[g.hr.n].opts;
    let best = 0, bs = -1e9;
    opts.forEach((o, k) => {
      const f = o.fx;
      if (f.$ < 0 && -f.$ > g.budget) return;
      const s = (f.m || 0) + (f.o || 0) + (f.all || 0) * 4 - ((f.f || 0) + (f.fa || 0) * 4) * 0.5 + (f.$ || 0) / 80 + (f.trail ? 8 : 0) + (f.recruit ? 8 : 0) - (f.off ? 6 : 0);
      if (s > bs) { bs = s; best = k; }
    });
    g.resolveHR(best);
  }
  // Rested crew first.
  for (const t of g.tankers) t.vol = 0;
  g.autoRoster();
  if (!spend) return;
  if (g.day === 0) {
    g.lease('heli');
    g.lease('duster');
  }
  if (g.day >= 2 && g.fleet.length < 3 && g.budget > g.leasePrice('herc') + 1500) g.lease('herc');
  for (const t of [...g.map.trails].sort((a, b) => a.cond - b.cond)) {
    if (t.cond < 2 && g.budget > 3500 && (g.day === 0 ? t.cond === 0 || t.id === 0 : t.cond === 0)) g.gradeTrail(t.id);
  }
  if (g.day === 0) {
    for (const t of g.map.towns.slice(1)) {
      const pts = [];
      for (let a = 0; a <= 12; a++) {
        const ang = Math.PI * (0.9 + (a / 12) * 1.2);
        pts.push([t.x + Math.cos(ang) * (t.rx + 1.5), t.y + Math.sin(ang) * (t.ry + 1.5)]);
      }
      if (g.budget > 2500) g.cutBreak(pts);
    }
  }
  if (g.burnRisk < 1) for (const s of g.plan.spots.slice(0, 2)) {
    const h = g.map.hotspots[s];
    const x = h.x + Math.cos(g.plan.wind.angle) * 5, y = h.y + Math.sin(g.plan.wind.angle) * 5;
    if (g.budget > 2000 && g.planBurn(x, y).cells.length >= 4) g.hazardBurn(x, y);
  }
  if (g.avgMorale < 55 && g.budget > 2000) g.barbie();
  if (g.plan.rating === 1 && g.budget > 3000) g.setBan(true);
  g.autoRoster();
}

export function botStep(g, mem, { chase = true, skill = 1 } = {}) {
  if (g.phase !== 'fire') return;
  mem.t = (mem.t || 0) - T.stepSec;
  if (g.alert && !g.alert.active && chase) {
    mem.alertWait = (mem.alertWait || 0) + T.stepSec;
    if (mem.alertWait > 2) { mem.alertWait = 0; g.beginChase(); g.endChase({ caught: true, stars: 2, timeLeft: 20 }); }
  }
  if (mem.t > 0) return;
  mem.t = 1.5 / skill;
  const f = g.fire;
  const jobs = g.liveIncidents().map(inc => {
    // Aim at the burning cell closest to property.
    let best = -1, bs = -1;
    for (const i of f.burning) {
      if (f.state[i] !== S.BURN || f.owner[i] !== inc.id) continue;
      const s = g.homeNear(i) * 3 + (((i % W) - inc.mx) * f.wind.x + (((i / W) | 0) - inc.my) * f.wind.y) * 0.1;
      if (s > bs || best < 0) { bs = s; best = i; }
    }
    return { inc, x: (best % W) + 0.5, y: ((best / W) | 0) + 0.5, pri: bs + inc.mine * 0.02 };
  }).sort((a, b) => b.pri - a.pri);
  for (const j of jobs) {
    const on = g.tankers.filter(t => t.goal && g.usable(t) && t.state !== 'return' && Math.hypot(t.goal.x - j.inc.mx, t.goal.y - j.inc.my) < 8).length;
    const want = j.inc.mine > 25 ? 2 : 1;
    if (on < want) {
      const free = g.tankers.find(t => t.state === 'idle' || t.state === 'return');
      if (free && !(mem.skip?.[j.inc.id] > g.time)) {
        const r = g.dispatch(j.x, j.y, free.id);
        if (r.ok && !r.reach) { (mem.skip ||= {})[j.inc.id] = g.time + 8; }
      }
    }
    const inbound = g.fleet.some(a => a.target && (a.state === 'inbound' || a.state === 'drop') && Math.hypot(a.target.x - j.x, a.target.y - j.y) < 6);
    if (!inbound && g.readyCraft() && (j.inc.mine >= 6 || on === 0) && g.budget > 500) g.callDrop(j.x, j.y);
  }
  for (const s of g.sides) if (s.ask > 0 && jobs.length < 2 && !g.canAid(s.k, 0)) g.sendAid(s.k, 0);
}

export function autoplay(g, opts = {}) {
  let guard = 0;
  const mem = {};
  while (g.phase !== 'over' && guard++ < 20000) {
    if (g.phase === 'prep') { botPrep(g, opts); g.startDay(); for (const k in mem) delete mem[k]; }
    else if (g.phase === 'report') g.nextDay();
    else { if (!opts.idle) botStep(g, mem, opts); g.step(); }
    g.events.length = 0;
  }
  return g.result;
}

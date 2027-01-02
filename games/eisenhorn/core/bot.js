// A scripted player used by tests, attract mode and ?quick runs.
import { blocked } from './layout.js';
import { dist } from './util.js';

function steer(sim, tx, tz) {
  const p = sim.p; let dx = tx - p.x, dz = tz - p.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  const o = blocked(sim.L, p.x, p.z, p.x + dx * Math.min(d, 2.5), p.z + dz * Math.min(d, 2.5), p.r);
  if (o) {
    const ox = o.x - p.x, oz = o.z - p.z, side = ox * dz - oz * dx > 0 ? -1 : 1, l = Math.hypot(ox, oz) || 1;
    dx = (oz / l) * side + dx * 0.2; dz = (-ox / l) * side + dz * 0.2;
    const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m;
  }
  return { mx: dx, mz: dz };
}

export function bot(sim, skill = 1) {
  const p = sim.p, inp = { mx: 0, mz: 0, touch: true };
  sim.botT = (sim.botT || 0) - 1 / 60;
  const tap = a => { if (sim.botT <= 0) { sim.input = inp; sim.press(a); sim.botT = 0.12 / skill; } };

  if (sim.ride) {
    if (sim.combat) { const f = sim.target(); if (f) { inp.mx = Math.max(-1, Math.min(1, (f.x - p.x) / 3)); inp.mz = -Math.max(-1, Math.min(1, (f.y - p.y) / 3)); inp.fire = p.heat < 0.9; } return inp; }
    const look = p.speed * 0.9; let best = p.x, by = p.y, bs = 1e9;
    const g = sim.gates.find(g => g.z < p.z);
    for (let x = -sim.hw; x <= sim.hw; x += sim.hw / 8) for (let y = sim.air ? -sim.hh : 0; y <= (sim.air ? sim.hh : 0); y += sim.air ? sim.hh / 3 : 1) {
      let s = Math.hypot(x - p.x, y - p.y) * 0.3 + (g ? Math.hypot(x - g.x, y - g.y) * 0.5 : 0);
      for (const o of sim.obs) if (o.z < p.z + 2 && o.z > p.z - look && Math.hypot(o.x - x, sim.air ? o.y - y : 0) < o.r + 2.5) s += 100;
      if (s < bs) { bs = s; best = x; by = y; }
    }
    inp.mx = Math.max(-1, Math.min(1, (best - p.x) / 2)); if (sim.air) inp.mz = -Math.max(-1, Math.min(1, (by - p.y) / 2));
    return inp;
  }

  // evade telegraphs
  const danger = () => {
    for (const z of sim.zones) if (dist(z, p) < z.r + 0.6 && z.delay - z.t < 0.9) return z;
    return null;
  };
  const z = skill > 0.5 && danger();
  if (z) {
    let dx = p.x - z.x, dz = p.z - z.z; const d = Math.hypot(dx, dz);
    if (d < 0.2) { dx = sim.kind === 'run' ? 0.3 : -p.x; dz = sim.kind === 'run' ? -1 : -p.z || 1; }
    const l = Math.hypot(dx, dz) || 1; inp.mx = dx / l; inp.mz = dz / l;
    if (Math.abs(p.x) > sim.L.hw - 1.5 && Math.sign(inp.mx) === Math.sign(p.x)) { inp.mx = 0; inp.mz = sim.kind === 'run' ? -1 : -Math.sign(p.z) || 1; }
    if (sim.kind === 'run') { inp.mz = -1; inp.mx = (p.x > z.x ? 1 : -1) * (Math.abs(z.x) > sim.L.hw - 3 ? 0 : 1) || -Math.sign(z.x) || 1; }
    if (z.delay - z.t < 0.3) tap('dodge');
    return inp;
  }

  if (sim.kind === 'search') {
    const c = sim.clues.filter(c => !c.got).sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (!c) { sim.finishSearch(); return inp; }
    if (!c.seen) { tap('will'); return inp; }
    if (dist(c, p) < 1.8) { tap('use'); return inp; }
    return Object.assign(inp, steer(sim, c.x, c.z));
  }
  if (sim.kind === 'run') {
    let best = 0, bs = 1e9;
    for (let x = -sim.L.hw + 1; x <= sim.L.hw - 1; x += 0.5) { let c = Math.abs(x - p.x); for (const o of sim.L.obs) if (o.z < p.z + 1 && o.z > p.z - 8 && Math.abs(o.x - x) < o.r + 0.9) c += 50; if (c < bs) { bs = c; best = x; } }
    return Object.assign(inp, steer(sim, best, p.z - 3));
  }
  if (sim.kind === 'sneak' && !sim.combat) {
    const g = sim.foes.find(f => f.st !== 'dead' && f.st !== 'stun' && dist(f, p) < 10);
    if (g && sim.psyker && p.will >= sim.S.willCost && (g.sees || sim.alarm > 0.2)) { tap('will'); return inp; }
    return Object.assign(inp, steer(sim, sim.L.exit.x, sim.L.exit.z));
  }
  if (!sim.combat) return inp;

  const foes = sim.live().filter(f => !f.hidden);
  if (!foes.length) return inp;
  const f = foes.sort((a, b) => dist(a, p) - a.r - (dist(b, p) - b.r))[0], d = dist(f, p) - f.r;
  if (skill > 0.5) {
    for (const e of foes) {
      if (e.st === 'wind' && e.windT - e.stT < 0.15 && ['strike', 'combo', 'slam', 'nova', 'charge', 'beam', 'snipe'].includes(e.move)) {
        const reach = e.move === 'nova' ? 8 : e.move === 'slam' ? 6 : ['charge', 'beam', 'snipe'].includes(e.move) ? 25 : 4.5;
        if (dist(e, p) < reach) { const a = Math.atan2(p.x - e.x, p.z - e.z) + 1.4; inp.mx = Math.sin(a); inp.mz = Math.cos(a); sim.botT = 0; tap('dodge'); return inp; }
      }
    }
  }
  inp.aim = { x: f.x, z: f.z };
  if (sim.canForbid() && (sim.boss?.exposed || (p.forbidCd <= 0 && sim.mode !== 'necroteuch' && (sim.mode === 'unleash' || (sim.useForbid && d < 6))))) { tap('forbid'); return inp; }
  if (d > 2.2) {
    Object.assign(inp, steer(sim, f.x, f.z));
    if (d < 8 && sim.psyker && p.will > 60) tap('will'); else if (d > 6 && d < 20) tap('shoot');
  } else tap('strike');
  return inp;
}

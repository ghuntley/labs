// A tireless collier. Drives the real controls for tests, attract mode and capture.
import * as M from './mine.js';
import * as P from './pit.js';
import { T } from './tuning.js';

export class Bot {
  constructor(g, { face = 0, kg = 24, skill = 0.815, stow = 0.6 } = {}) {
    Object.assign(this, { g, face, kg, skill, stowDelay: stow });
    this.inp = { mx: 0, mz: 0, camYaw: 0, work: false };
    this.path = null; this.goal = ''; this.wait = 0; this.hold = false; this.phase = 'mine';
  }
  walkTo(key, x, z, tol = 0.5) {
    const p = this.g.p;
    if (this.goal !== key || !this.path) { this.goal = key; this.path = M.pathTo(p.x, p.z, x, z); }
    while (this.path.length > 1 && Math.hypot(this.path[0][0] - p.x, this.path[0][1] - p.z) < 0.8) this.path.shift();
    const [tx, tz] = this.path[0];
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < tol) return true;
    const dx = tx - p.x, dz = tz - p.z, l = Math.hypot(dx, dz) || 1;
    // camYaw 0: forward is -z, right is +x
    this.inp.camYaw = 0; this.inp.mx = dx / l; this.inp.mz = -dz / l;
    return false;
  }
  tap(a = 'work') { this.g.press(a); this.inp[a] = true; }

  think(dt) {
    const g = this.g, p = g.p, i = this.inp;
    const wasWork = i.work;
    Object.assign(i, { mx: 0, mz: 0, work: false, use: false, braceL: false, braceR: false, steady: false, alt: false });
    this.wait -= dt;
    if (g.mode === 'pack') {
      if (this.wait > 0) return i;
      if (!this.packing) { this.packing = true; this.wait = this.stowDelay; return i; }
      this.packing = false;
      g.autoStow();
      if (g.loose.length) this.phase = 'home';
      g.closePack();
      if (g.load.kg >= this.kg) this.phase = 'home';
      return i;
    }
    if (g.mode === 'task') { i[g.task.key] = true; return i; }
    if (g.mode === 'hew') {
      const h = g.hew;
      if (h.slot >= 0 && h.phase === 'ready') { const c = g.cleat(h.slot); g.aimAt(c.u, c.v); }
      if (h.phase === 'ready' && h.after <= 0 && h.slot >= 0 && !wasWork && !(p.winded)) this.tap();
      else if (h.phase === 'lift') i.work = h.charge < this.skill;
      else if (h.phase === 'hang') i.work = true;
      else if (h.phase === 'lodged' && !wasWork && h.t > 0.25) this.tap();
      return i;
    }
    if (g.mode !== 'walk') return i;

    // Balance like a careful human.
    const lean = p.lean + p.leanV * 0.25;
    if (lean > 0.3) i.braceL = true;
    if (lean < -0.3) i.braceR = true;
    if (p.wind < 18 && g.brews > 0 && g.carried > 10) { g.press('tea'); return i; }
    if (p.winded && g.carried > 10) { this.resting = true; }
    if (this.resting) { if (p.wind > 60) this.resting = false; else return i; }

    const f = g.focus;
    if (this.phase === 'mine') {
      let drop = null, bd = 6;
      for (const d of g.world.drops) {
        if (d[4] !== g.seat) continue;
        const dd = Math.hypot(d[2] / 100 - p.x, d[3] / 100 - p.z);
        if (dd < bd) { bd = dd; drop = d; }
      }
      if (drop) {
        if (f && f.kind === 'lump' && f.id === drop[0]) { if (!wasWork) this.tap(); }
        else this.walkTo('d' + drop[0], drop[2] / 100, drop[3] / 100, 0.3);
        return i;
      }
      if (!P.faceOpen(g.world, this.face)) {
        const alt = M.FACES.find((q) => P.faceOpen(g.world, q.id) && M.DISTRICTS[q.district].rank <= g.rank);
        if (g.load.kg > 8 || !alt) { this.phase = g.load.kg ? 'home' : 'mine'; return i; }
        this.face = alt.id;
      }
      const F = M.FACES[this.face];
      if (f && f.kind === 'face' && f.id === this.face) { if (!wasWork) this.tap(); return i; }
      this.walkTo('f' + this.face, F.x + F.nx * 1.3, F.z + F.nz * 1.3, 0.2);
      return i;
    }
    if (this.phase === 'home') {
      if (!g.load.count && !g.docket) { this.phase = 'mine'; this.goal = ''; return i; }
      if (f && f.kind === 'scale') { if (!wasWork && g.load.count) this.tap(); return i; }
      this.walkTo('home', M.STATIONS.scale.use[0] - 0.4, M.STATIONS.scale.use[1], 0.3);
    }
    return i;
  }
}
export function run(g, bot, sec, until) {
  const n = Math.ceil(sec / T.stepSec);
  for (let k = 0; k < n; k++) {
    g.step(bot.think(T.stepSec), T.stepSec);
    if (until && until(g)) return true;
  }
  return false;
}

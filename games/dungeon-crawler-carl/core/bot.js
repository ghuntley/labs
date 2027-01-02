// An autopilot that plays the whole story. Drives tests, attract mode and capture.
import { route } from './layout.js';
import { dist, inShape, clamp } from './util.js';
import * as S from './state.js';

export class Bot {
  constructor(g, o = {}) { this.g = g; this.o = { delay: 0.25, skill: 1, ...o }; this.t = 0; this.cd = 0; this.inp = { mx: 0, mz: 0, steer: 0, gas: 0 }; this.stuck = 0; }
  go(x, z) {
    const g = this.g, p = g.p;
    if (!this.w || (this.wt -= 1) <= 0 || Math.hypot(this.w.x - p.x, this.w.z - p.z) < 0.6 || Math.hypot(this.tx - x, this.tz - z) > 2) { this.w = route(g.L, p.x, p.z, x, z); this.wt = 15; this.tx = x; this.tz = z; }
    const dx = this.w.x - p.x, dz = this.w.z - p.z, d = Math.hypot(dx, dz) || 1;
    let mx = dx / d, mz = dz / d;
    for (const b of g.L.blocks) { // slide around solid props
      const bx = b.x - p.x, bz = b.z - p.z, along = bx * mx + bz * mz, side = bx * mz - bz * mx;
      if (along > 0 && along < b.r + 2.5 && Math.abs(side) < b.r + 0.6 && Math.hypot(b.x - x, b.z - z) > b.r) { const s = side > 0 ? -1 : 1; [mx, mz] = [mx * 0.4 + mz * s, mz * 0.4 - mx * s]; break; }
    }
    this.inp.mx = mx; this.inp.mz = mz; g.input = this.inp;
  }
  step(dt) {
    const g = this.g, I = this.inp; I.mx = I.mz = I.steer = I.gas = 0; g.input = I;
    this.t += dt; this.cd -= dt;
    const ready = () => { if (this.t < this.o.delay) return false; this.t = 0; return true; };
    switch (g.mode) {
      case 'talk': if (ready()) g.advance(); return I;
      case 'ask': if (ready()) { const c = g.goal.choices; g.choose(c.indexOf(c.reduce((a, b) => b[0] > a[0] ? b : a))); } return I;
      case 'boxes': if (ready()) { if (!g.openNext()) g.closeBoxes(); } return I;
      case 'craft': { const q = g.goal; if (Math.abs(q.pos - q.zone) < 0.05) g.craftHit(); return I; }
      case 'menu': if (ready()) { for (const id of g.goal?.want || []) if (!S.worn(g.s, id)) g.toggleGear(id); while (S.freePts(g.s)) g.assign(this.g.r.pick(['str', 'str', 'con', 'dex'])); g.closeMenu(); } return I;
      case 'dead': if (g.deadT > 1) g.retry(); return I;
      case 'end': if (this.o.loop && ready()) g.nextChapter(); return I;
      case 'play': break;
      default: return I;
    }
    const q = g.goal, p = g.p; if (!q || q.done) return I;
    if (g.ride) {
      const R = g.ride; let best = R.x, bs = 1e9;
      for (let l = -2; l <= 2; l++) { const x = l * 2.2; let s = Math.abs(x - R.x) * 0.3; for (const o of R.obs) if (!o.hit && o.d > R.d - 1 && o.d < R.d + 22 && Math.abs(o.x - x) < 1.6) s += o.coin ? -2 : 20; if (s < bs) { bs = s; best = x; } }
      I.steer = clamp((best - R.x) * 1.5, -1, 1); if (R.chaser && R.gap < 18) g.act('light'); return I;
    }
    if (q.finishIn !== undefined) return I;
    const press = a => { if (this.cd > 0) return false; this.cd = 0.12; return g.act(a); };

    if (q.kind === 'menu') { if (ready()) g.openMenu(q.tab); return I; }
    if (q.kind === 'fight' || q.kind === 'boss') {
      if (q.kind === 'boss' && q.intro > 0) return I;
      if (q.kind === 'fight' && !q.engaged) { this.go(q.pt.x, q.pt.z); return I; }
      this.fight(press); return I;
    }
    if (q.kind === 'survive') return I;
    if (q.kind === 'do') {
      if (q.pt && dist(p, q.pt) > (q.verb === 'heavy' ? 2.5 : q.custom ? 4 : 10)) { this.go(q.pt.x, q.pt.z); return I; }
      if (ready()) g.act(q.custom ? 'act' : q.verb); return I;
    }
    if (q.kind === 'use') {
      const it = g.interactable();
      if (it?.t) { if (ready()) g.act('use'); return I; }
      const w = g.goalPoint(); if (w) this.go(w.x, w.z); return I;
    }
    if (q.kind === 'escort') { const w = g.goalPoint(); if (w === q.pt && dist(p, q.pt) < 2) return I; this.go(w.x, w.z); return I; }
    if (q.pt) this.go(q.pt.x, q.pt.z);
    return I;
  }
  fight(press) {
    const g = this.g, p = g.p, I = this.inp, s = g.s, q = g.goal;
    const can = a => !p.cat && S.available(s, a) && !(p.cds[a] > 0);
    if (p.hp < p.max * 0.5 && !p.debuffs.taint) { if (can('heal') && p.mana >= 1.5) g.act('heal'); else if (can('potion')) g.act('potion'); else if (!p.cat && S.count(s, 'healscroll') && this.cd <= 0) { g.useItem('healscroll'); this.cd = 1; } }
    if (p.debuffs.taint && S.count(s, 'smoothie')) g.useItem('smoothie');
    // step out of danger
    if (this.o.skill > 0) for (const t of g.teles) {
      if (t.dur - t.t > 0.45 || !inShape(t, p.x, p.z, 0.4)) continue;
      if (t.botSkip === undefined) t.botSkip = g.r() > this.o.skill;
      if (t.botSkip) continue;
      let a;
      if (t.shape === 'line') a = t.a + Math.PI / 2;
      else if (t.shape === 'ring') a = Math.atan2(t.x - p.x, t.z - p.z);
      else a = Math.atan2(p.x - t.x, p.z - t.z) + (t.shape === 'cone' ? 1.2 : 0);
      I.mx = Math.sin(a); I.mz = Math.cos(a);
      if (p.rollCd <= 0 && t.dur - t.t < 0.25) g.act('roll');
      return;
    }
    for (const z of g.zones) if (z.team === 'foe' && dist(z, p) < z.r) { const a = Math.atan2(p.x - z.x, p.z - z.z); I.mx = Math.sin(a); I.mz = Math.cos(a); return; }
    const f = g.nearestFoe(p); if (!f) return;
    const d = dist(p, f) - f.r;
    if (f.kind === 'swineball' && !(f.weakT > 0)) {
      // wait just in front of the wedge
      const w = g.wedge; if (w && Math.hypot(p.x - w.x, p.z - (w.z + 4)) > 1.5 && f.st !== 'wind') { this.go(w.x, w.z + 4); return; }
      if (f.st === 'dash' && d < 8) { I.mx = Math.cos(f.yaw); I.mz = -Math.sin(f.yaw); g.act('roll'); }
      return;
    }
    if (f.st === 'dash' && d < 6 && p.rollCd <= 0) { I.mx = Math.cos(f.yaw); I.mz = -Math.sin(f.yaw); g.act('roll'); return; }
    const crowd = g.foes().filter(e => dist(e, f) < 4).length;
    if (d < 16 && d > 3) {
      if (can('missile') && g.donut?.mana >= 3 && press('missile')) return;
      if ((crowd >= 3 || q.need === 'jug' || f.boss) && can('jug') && press('jug')) return;
      if ((crowd >= 3 || f.boss) && can('bomb') && press('bomb')) return;
      if (f.def.fly && can('sling') && press('sling')) return;
    }
    if (f.boss && can('shell') && p.hp < p.max * 0.6) g.act('shell');
    if (can('raise') && g.donut?.mana >= 5 && g.ents.some(e => e.dead && e.team === 'foe' && !e.boss)) g.act('raise');
    if (d > 1.6) { this.go(f.x, f.z); if (d > 4 && can('shuriken') && f.boss) press('shuriken'); return; }
    const a = Math.atan2(f.x - p.x, f.z - p.z); I.mx = Math.sin(a) * 0.25; I.mz = Math.cos(a) * 0.25;
    if (q.need === 'stomp' || f.def.acid) { if (!(p.cds.stomp > 0)) press('stomp'); else press('light'); return; }
    if (!(p.cds.heavy > 0)) press('heavy'); else if (!(p.cds.stomp > 0) && (crowd > 1 || f.def.small)) press('stomp'); else press('light');
  }
}

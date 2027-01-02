// Selective breeding in a row of tanks.
import * as G from '../../core/play/grow.js';
import { View } from './view.js';
import { bench, ping } from './backdrops.js';
import { marker } from '../gfx/props.js';
import { breeder } from '../gfx/scenery.js';
import { COL } from '../gfx/fx.js';
import { h, btn, icon } from '../ui.js';
import { damp } from '../util.js';
import { T } from '../../core/tuning.js';

const DOSE = ['Rest', 'Mild', 'Firm', 'Harsh'];

export class GrowView extends View {
  async init() {
    const n = this.s.t.length; this.breeder = this.me === this.s.lead; this.sel = 0; this.gap = 0.62;
    const per = this.tall ? 3 : n; this.per = per;
    await this.stage((k, o) => Object.assign(o, bench(k, 'bench', per * this.gap + 0.4, { d: per < n ? 2 : 1.4, clutter: false })));
    if (this.dead) return;
    this.amb = 'air';
    this.tanks = this.s.t.map((_, i) => {
      const row = Math.floor(i / per), c = i % per, x = (c - (per - 1) / 2) * this.gap, z = per < n ? (row - 0.5) * 0.9 : 0;
      const m = this.add(breeder('#3a8a78'), x, 0, z); m.scale.setScalar(1.35);
      const ring = this.add(marker(0.3, '#ffb060', { kind: 1, a: 1.4 }), x, 0.02, z);
      this.pickable(i, m, 0.3, { dy: 0.5 });
      return { m, f: m.userData.fluid, ring, lvl: 0.5, bub: 0 };
    });
    this.marks(0.32, false);
    this.cam = { x: 0, y: 0.6, z: 0, w: per * this.gap + 0.4, h: per < n ? 2.2 : 1.6, pitch: per < n ? 0.55 : 0.25, yaw: 0 };
    this.st.fx.stream(14, () => { const i = Math.floor(Math.random() * n), t = this.s.t[i], p = this.tanks[i].m.position; if (t.live) this.st.fx.add.add(p.x + (Math.random() - 0.5) * 0.25, p.y + 0.2, p.z + (Math.random() - 0.5) * 0.25, 0, 0.3, 0, 1.4, 0.025, 0.035, 0.6, 1.6, 1.2, 0.7, 4); });
  }
  placeMarks(dt) { super.placeMarks(dt); this.cur.position.y = this.tip.position.y = 0.03; }
  pct(tol) { const v = G.level(this.s, this.d, tol); return (v < 1 ? v.toFixed(2) : v.toFixed(1)) + (this.d.unit || '%'); }
  choose(i) {
    const t = this.s.t[i]; this.sel = i; if (this.me < 0) return;
    if (!this.breeder) { if (!this.send([G.OP.TEND, i, 0]) && !this.g.net?.pending) this.denied(); return; }
    if (!t.live) this.send([G.OP.SEED, i, 0]); else this.send([G.OP.DOSE, i, (t.dose + 1) % 4]);
  }
  denied() { this.g.note(this.breeder ? 'Not now.' : 'You can tend two living tanks each generation.'); }
  run() { if (this.breeder) this.send([G.OP.RUN, 0, 0]); }
  act(a) {
    const n = this.s.t.length;
    if (a === 'left' || a === 'right' || a === 'next') { this.sel = (this.sel + (a === 'left' ? n - 1 : 1)) % n; this.cursor = this.sel; this.kbd = true; this.draw(); return true; }
    if ((a === 'up' || a === 'down') && this.breeder) { const t = this.s.t[this.sel]; this.send([G.OP.DOSE, this.sel, Math.max(0, Math.min(3, t.dose + (a === 'up' ? 1 : -1)))]); return true; }
    if (a === 'confirm') { this.choose(this.sel); return true; }
    if (a === 'use') { this.run(); return true; }
    if (a[0] === 'n' && a.length === 2 && +a[1] <= n) { this.choose(+a[1] - 1); return true; }
    return false;
  }
  hint([op, i, b]) {
    if (op === G.OP.RUN) { this.g.note('The doses look right. Run a generation.'); return this.point2('#run'); }
    this.hintAt(i); this.g.note(op === G.OP.SEED ? `Reseed tank ${i + 1}.` : op === G.OP.TEND ? `Tend tank ${i + 1}.` : `Set tank ${i + 1} to ${DOSE[b]}.`);
    return this.point2(`[data-k="${i}"]`);
  }
  aiAfter([op]) { return op === G.OP.RUN ? 1.5 : op === G.OP.TEND ? 0.8 : 0.5; }
  // a computer breeder gives a human tender time to choose
  wait(r) { return r === this.s.lead && this.s.t.filter(t => t.tend).length < 2 && this.time - (this.genAt ?? 0) < 7 && this.s.t.some(t => t.live && t.dose > 1 && !t.tend); }
  event(ev) {
    this.tipSel = null; this.hintT = 0;
    for (const e of ev) {
      const K = this.tanks[e.i];
      if (e.e === 'dose') this.sfx('dial', 0.6, 0.8 + this.s.t[e.i].dose * 0.15);
      if (e.e === 'seed') { this.sfx('bubble', 0.8); ping(this, K.m.position.clone().setY(0.03), '#60c0ff', 0.5); }
      if (e.e === 'tend') { this.sfx('place', 0.7); ping(this, K.m.position.clone().setY(0.03), '#ffb060', 0.5); }
      if (e.e === 'gen') {
        this.genAt = this.time; this.sfx('bubble', 0.9); this.g.hold(T.genS * 0.6);
        let died = 0, grew = 0;
        this.s.t.forEach((t, i) => { const p = this.tanks[i].m.position; this.tanks[i].bub = 1; if (t.last > 0) { grew++; this.st.fx.motes(p.x, 0.4, p.z, COL.life, 10, 0.15, 1, 0.9, 0.03); } if (t.last < 0) { died++; this.st.fx.burst(p.x, 0.6, p.z, COL.red, 10, 0.8, 0.05, 0.6); } });
        if (grew) this.later(0.2, () => this.sfx('good', 0.5));
        if (!ev.some(x => x.text)) this.g.note(`Generation ${e.gen}: ${grew} adapted${died ? `, ${died} died` : ''}.`, grew ? 'good' : 'bad');
      }
    }
  }
  frame(dt, time) {
    this.tanks.forEach((K, i) => {
      const t = this.s.t[i], f = Math.min(1, t.tol / this.s.goal);
      K.lvl = damp(K.lvl, t.live ? 0.35 + f * 0.65 : 0.12, 5, dt); K.f.scale.y = K.lvl; K.bub = Math.max(0, K.bub - dt * 1.5);
      const c = K.f.material.color; if (t.live) c.setHSL(0.45 - f * 0.33, 0.6, 0.35 + t.dose * 0.03); else c.set('#2a2420');
      K.f.material.emissive.copy(c); K.f.material.emissiveIntensity = t.live ? 0.4 + K.bub * 1.2 + Math.sin(time * 2 + i) * 0.05 : 0.05;
      K.ring.visible = !!t.tend;
    });
  }
  draw() {
    const s = this.s, other = this.g.names()[1 - this.me] || 'your partner', left = 2 - s.t.filter(t => t.tend).length;
    const text = s.over ? `Strain ready: ${this.pct(s.top)} nitrogen.` : this.me < 0 ? 'Watching.' : this.breeder ? 'Tap a tank to change its dose. Stronger doses adapt faster and kill more often.' : left ? `Tend ${left} more tank${left > 1 ? 's' : ''} to help ${other}'s colonies survive.` : `${other} is setting the doses.`;
    this.ctl(h('div.grow', h('div.prompt', text),
      h('div.tanks', { style: { '--n': String(s.t.length) } }, s.t.map((t, i) => {
        const o = G.odds(s, i);
        return btn([h('b', `${i + 1}`), h('span.lv', t.live ? this.pct(t.tol) : 'Dead'), h('span.dose', t.live ? Array.from({ length: 3 }, (_, j) => h('i', { cls: j < t.dose ? 'on' : '' })) : icon('undo')), h('span.dn', t.live ? DOSE[t.dose] : this.breeder ? 'Reseed' : '—'), t.live ? h('em', { cls: o >= 80 ? 'hi' : o >= 50 ? 'mid' : 'lo' }, `${o}%`) : null, t.tend ? icon('shield', 'tend') : null],
          () => this.choose(i), { cls: `tank${t.live ? '' : ' dead'}${t.tend ? ' tended' : ''}${this.kbd && this.sel === i ? ' cur' : ''}`, data: { k: i }, snd: 'none', aria: t.live ? `Tank ${i + 1}, ${this.pct(t.tol)}, ${DOSE[t.dose]} dose, ${o}% survival` : `Tank ${i + 1}, dead` });
      })),
      h('div.row', h('span.chip', icon('life'), `Best ${this.pct(s.top)} of ${this.pct(s.goal)}`), h('span.chip', icon('cycle'), `Gen ${s.gen}`), this.breeder ? btn('Run generation', () => this.run(), { id: 'run', cls: 'primary', icon: 'play', disabled: !!s.over, snd: 'none' }) : null)));
    if (this.tipSel) this.markTip();
  }
}

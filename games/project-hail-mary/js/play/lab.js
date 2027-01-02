// Experiments on a bench, and questions about what they showed.
import * as L from '../../core/play/lab.js';
import { View, V3, ROLE_COL } from './view.js';
import { bench, ping } from './backdrops.js';
import { thing, build } from '../gfx/props.js';
import { COL } from '../gfx/fx.js';
import { h, btn, icon } from '../ui.js';
import { rng, hash, damp } from '../util.js';
import { T } from '../../core/tuning.js';

const FX = { look: COL.air, zap: COL.storm, heat: COL.fire, glow: COL.gold, clunk: COL.white, ping: COL.water, use: COL.life, cool: COL.water };
const STATE_ICON = { on: 'check', bad: 'danger', dim: 'time', dark: 'moon', gone: 'close' };

export class LabView extends View {
  async init() {
    const d = this.d; this.tools = L.toolsOf(d); this.steps = L.stepsOf(d); this.bare = !d.tools;
    this.tool = -1; this.sel = -1;
    const mine = this.tools.map((_, i) => i).filter(i => this.owns(i));
    if (mine.length === 1 || this.bare) this.tool = mine[0] ?? 0;
    this.aiGap = 0.6;
    if (d.theme === 'class') return this.initClass();
    const n = d.objs.length, per = this.tall ? Math.min(n, n > 4 ? 3 : 2) : n, rows = Math.ceil(n / per), gap = n > 4 ? 0.95 : 1.1;
    const order = d.objs.map((_, i) => i);
    if (d.shuffle) { const r = rng(hash(this.g.P.id || 'x')); for (let i = n - 1; i > 0; i--) { const j = r.i(i + 1); [order[i], order[j]] = [order[j], order[i]]; } if (order.every((v, i) => v === i)) order.reverse(); }
    this.order = order;
    const depth = rows > 1 ? rows * 1.0 + 0.5 : 1.5;
    const red = this.g.o.diorama?.o.red;
    const help = this.g.team && this.g.eridian && !this.tall, hx = per * gap / 2 + 0.55;
    await this.stage((k, o) => {
      Object.assign(o, bench(k, d.theme || 'bench', per * gap + (help ? 2.2 : 0), { d: depth, seed: n, ...(help ? { clutter: 'left' } : {}), ...(red ? { mood: 'alert' } : {}) }));
      if (help) { k.cyl('#5e5650:xeno', hx, 0, -0.3, 0.5, 0.04, { seg: 6 }); k.torus('glow:#ffb060:1.2', hx, 0.04, -0.3, 0.46, 0.008, { seg: 6 }); }
    });
    if (this.dead) return;
    this.amb = d.theme === 'drive' ? 'engine' : d.theme === 'panel' || d.theme === 'tunnel' ? 'hum' : 'air';
    this.things = [];
    order.forEach((i, j) => {
      const row = Math.floor(j / per), inRow = Math.min(per, n - row * per), c = j - row * per;
      const t = this.add(thing(d.objs[i].look, { lamp: this.steps.length > 0 }), (c - (inRow - 1) / 2) * gap, 0, (row - (rows - 1) / 2) * 1.0);
      t.userData.set(this.s.st[i]); if (this.s.st[i] === 'gone') t.userData.k = 0;
      this.things[i] = t;
      if (this.steps.length) this.pickable(i, t, 0.42, { dy: 0.28, off: () => !this.s.vis[i] || this.s.st[i] === 'gone' || this.q >= 0 });
    });
    this.marks(0.45, false);
    const flat = d.objs.every(o => ['dots', 'dish', 'disc', 'plastic', 'frame', 'chip'].includes(o.look));
    this.cam = { x: 0, y: 0.3, z: 0, w: Math.max(1.5, per * gap + 0.3), h: 1.0 + (rows - 1) * 0.75, pitch: flat ? 0.75 : rows > 1 ? 0.6 : 0.36, yaw: 0 };
    // Rocky lends a claw from the far side of the bench
    if (this.g.team && this.g.eridian && !this.tall) {
      const a = await this.actor('rocky', this.lookOf('rocky') === 'ball' ? 'rocky' : this.lookOf('rocky'), hx, 0.04, -0.3, -0.8, { scale: 0.7, blob: false });
      if (a) { this.cam.w = per * gap + 1.5; this.cam.x = 0.55; }
    }
  }
  async initClass() {
    const cast = [{ id: 'grace', look: 'teacher', spot: 'front' }, { id: 'abby', look: 'abby', spot: 'd1' }, { id: 'larry', look: 'larry', spot: 'd2' }, { id: 'jeff', look: 'jeff', spot: 'd3' }];
    const D = await this.inSet(this.g.o.diorama?.name === 'classroom' ? null : 'classroom', cast);
    if (this.dead) return;
    this.amb = 'room'; this.frameCast();
    this.bag = this.add(build(b => b.ball('#d04030:cloth', 0, 0, 0, 0.09, { s: [1, 0.7, 1] }))); this.bag.visible = false;
  }
  frameCast() {
    const list = [...this.D.actors.values()]; let x0 = 1e9, x1 = -1e9, z = 0;
    for (const a of list) { x0 = Math.min(x0, a.pos.x); x1 = Math.max(x1, a.pos.x); z += a.pos.z; }
    this.cam = { x: (x0 + x1) / 2, y: 1.15, z: z / list.length, w: x1 - x0 + 1.4, h: 2.3, pitch: 0.14, yaw: this.D.yaw };
  }
  owns(t) { return L.toolRole(this.s, this.d, t) === this.me || this.steps.some(x => x.t === t && L.stepRole(this.s, x) === this.me); }
  get q() { return L.asking(this.s, this.d); }
  placeMarks(dt) { super.placeMarks(dt); if (this.cur) { this.cur.position.y = 0.03; this.tip.position.y = 0.04; } }

  // ---- acting
  pickTool(i) {
    if (!this.owns(i)) { this.sfx('deny', 0.5); this.g.note(`That is ${this.g.names()[1 - this.me]}'s tool.`); return; }
    this.tool = this.tool === i && this.tools.filter((_, j) => this.owns(j)).length > 1 ? -1 : i; this.sfx('select', 0.6);
    if (this.sel >= 0 && this.tool >= 0) { const o = this.sel; this.sel = -1; this.use(o); }
    this.draw();
  }
  choose(i) {
    if (this.q >= 0 || this.me < 0 || this.s.over) return;
    if (this.tool < 0) {
      const mine = this.tools.map((_, j) => j).filter(j => this.owns(j));
      if (!mine.length) { this.g.note(`Wait for ${this.g.names()[1 - this.me]}.`); return; }
      this.sel = this.sel === i ? -1 : i; this.sfx('select', 0.6); this.draw(); return;
    }
    this.use(i);
  }
  use(i) {
    if (this.g.team && !this.g.myTurn) { this.g.note(`Wait for ${this.g.names()[1 - this.me]}.`); this.sfx('deny', 0.4); return; }
    this.send([L.OP.USE, this.tool, i]);
  }
  answer(i) { if (this.g.myTurn) this.send([L.OP.ANSWER, i, 0]); }
  act(a) {
    const n = a[0] === 'n' && a.length === 2 ? +a[1] - 1 : -1, q = this.q;
    if (q >= 0) {
      const len = this.s.asks[q].length;
      if (n >= 0 && n < len) { this.answer(n); return true; }
      if (['up', 'left', 'down', 'right'].includes(a)) { this.qc = ((this.qc ?? -1) + (a === 'up' || a === 'left' ? -1 : 1) + len) % len; this.draw(); return true; }
      if (a === 'confirm') { if (this.qc >= 0) this.answer(this.qc); else { this.qc = 0; this.draw(); } return true; }
      return false;
    }
    if (n >= 0) { if (!this.bare) { if (n < this.tools.length) this.pickTool(n); } else if (this.order?.[n] !== undefined) this.choose(this.order[n]); return true; }
    if (a === 'next' && !this.bare) { const mine = this.tools.map((_, j) => j).filter(j => this.owns(j)); if (mine.length) { this.tool = -1; this.pickTool(mine[(mine.indexOf(this.lastTool) + 1) % mine.length]); this.lastTool = this.tool; } return true; }
    if (a === 'cancel' && this.sel >= 0) { this.sel = -1; this.draw(); return true; }
    return false;
  }
  denied() { this.g.note(this.g.team ? `That is a job for ${this.g.names()[1 - this.me]}.` : 'Not now.'); }
  hint([op, a, b]) {
    if (op === L.OP.ANSWER) return this.point2(`[data-a="${a}"]`);
    this.hintAt(b);
    if (!this.bare) { this.point2(`[data-t="${a}"]`); this.g.note(`Try ${this.tools[a].name} on ${this.d.objs[b].name}.`); }
    else { this.point2(`[data-o="${b}"]`); this.g.note(`Try ${this.d.objs[b].name}.`); }
    return true;
  }
  aiAfter() { return this.g.speaking ? 2.2 : 1.1; }
  wait() { return this.g.speaking && (this.waited = (this.waited || 0) + 0.6) < 5; }

  // ---- reacting
  event(ev, role) {
    this.waited = 0; this.tipSel = null; this.hintT = 0;
    const fx = this.st.fx;
    for (const e of ev) {
      if (e.e === 'use') {
        const t = this.things?.[e.o]; if (!t) continue;
        t.userData.use();
        if (e.fx === 'none') { this.sfx('use', 0.4); continue; }
        this.sfx(e.fx === 'use' ? 'place' : e.fx, 0.7);
        const p = t.position.clone().setY(0.35), c = FX[e.fx] || COL.life;
        ping(this, t.position.clone().setY(0.03), role === 1 && this.g.team ? ROLE_COL[1] : '#60e0a0', 0.6);
        if (e.fx === 'heat') { fx.fire(p.x, p.y - 0.2, p.z, 0.35, 14); fx.light(p.x, p.y + 0.3, p.z + 0.3, c, 8, 0.6); }
        else if (e.fx === 'zap') { fx.bolt(p.clone().add(V3(-0.5, 0.6, 0.2)), p, c, { w: 0.015, j: 0.06 }); fx.sparks(p.x, p.y, p.z, c, 14, 1.5, 0.4, 0.012); }
        else if (e.fx === 'cool') fx.smoke(p.x, p.y - 0.2, p.z, 8, { col: [0.7, 0.85, 1], size: 0.3, sp: 0.5, up: 0.1, a: 0.5 });
        else if (e.fx === 'clunk') { fx.sparks(p.x, p.y, p.z, COL.gold, 8, 1.5, 0.3, 0.012); this.st.shake(0.12); }
        else if (e.fx === 'look') fx.streak(p.clone().add(V3(0, 0.9, 0)), p, c, 0.12, 0.5);
        else fx.motes(p.x, p.y - 0.2, p.z, c, 16, 0.3, 0.8, 1, 0.03);
        if (role === 1) this.cast.rocky?.act('work', 1.2);
        this.g.hold(T.busyS);
      }
      if (e.e === 'bad' && e.o !== undefined && this.things?.[e.o]) { this.things[e.o].userData.wob = 1; this.g.hold(0.3); }
      if (e.e === 'good' && e.ans !== undefined) {
        this.qc = -1; this.g.hold(0.5);
        if (this.bag) this.toss(ev);
      }
    }
  }
  toss(ev) {
    const c = ev.find(e => e.e === 'cue'), who = c && this.g.o.cues?.[c.c]?.[0];
    const from = this.D.get('grace'), to = this.D.get(who) || this.D.get(['jeff', 'larry', 'abby'][this.s.hits % 3]);
    if (!from || !to || this.g.quick) return;
    const a = from.head().add(V3(0.2, -0.3, 0)), b = to.head().add(V3(-0.15, -0.2, 0));
    from.act('point', 0.6); this.bag.visible = true; this.sfx('throw', 0.6);
    this.tween(0.6, t => { this.bag.position.lerpVectors(a, b, t); this.bag.position.y += Math.sin(t * Math.PI) * 0.8; }, () => { this.bag.visible = false; to.act('cheer', 1); });
  }
  sync() { this.things?.forEach((t, i) => { t.visible = !!this.s.vis[i]; if (t.userData.state !== this.s.st[i]) t.userData.set(this.s.st[i]); }); }
  frame(dt, time) {
    this.things?.forEach((t, i) => {
      const u = t.userData; u.tick(dt, time + i);
      u.wob = Math.max(0, (u.wob || 0) - dt * 2.5); u.inner.rotation.z = Math.sin(u.wob * 20) * 0.12 * u.wob;
      const lift = this.sel === i || this.hoverI === i ? 1.08 : 1; u.lift = damp(u.lift || 1, lift, 14, dt); t.scale.setScalar(u.lift);
    });
  }
  end(won) { if (won) this.cast.rocky?.act('jazz'); }

  // ---- controls
  draw() {
    const s = this.s, d = this.d, q = this.q, names = this.g.names();
    if (s.over) { this.ctl(h('div.prompt', s.over === 1 ? 'Done.' : '')); return; }
    if (q >= 0) {
      const Q = d.asks[q], mine = this.g.myTurn;
      const strip = ref => h('i.spec', ref.map(x => h('i', { style: { left: x * 100 + '%' } })));
      this.ctl(h('div.ask',
        h('div.q', Q.q), Q.ref ? h('div.ref', h('span', 'Observed'), strip(Q.ref[0])) : null,
        mine ? h('div.opts', s.asks[q].map((k, i) => btn([h('kbd', String(i + 1)), h('span', Q.a[k]), Q.ref ? strip(Q.ref[k]) : null], () => this.answer(i), { cls: 'opt' + (this.qc === i ? ' cur' : '') + (s.out.includes(i) ? ' out' : ''), disabled: s.out.includes(i), data: { a: i }, snd: 'none' })))
          : h('div.prompt', `${names[1 - this.me] || 'Your partner'} is answering…`)));
    } else {
      const mine = this.g.myTurn;
      const prompt = !mine && this.g.team ? `${names[1 - this.me] || 'Your partner'} is working…` : this.bare ? (this.hoverI >= 0 ? d.objs[this.hoverI].name : 'Choose what to try.') : this.tool >= 0 ? `${this.tools[this.tool].name}: choose a target.` : this.sel >= 0 ? `${d.objs[this.sel].name}: choose a tool.` : 'Pick a tool, then a target.';
      this.ctl(h('div.lab',
        h('div.prompt', prompt),
        this.bare ? null : h('div.tray', this.tools.map((t, i) => { const own = this.owns(i), used = !this.steps.some(x => x.t === i && !s.done.includes(x.i)) && this.steps.some(x => x.t === i); return btn(h('span', t.name), () => this.pickTool(i), { icon: t.look, cls: `tool r${L.toolRole(s, d, i)}${own ? '' : ' theirs'}${used ? ' used' : ''}`, pressed: this.tool === i, data: { t: i }, snd: 'none', title: `${t.name} (${i + 1})` }); })),
        h('div.objs', (this.order || []).map(i => s.vis[i] ? btn(h('span', d.objs[i].name), () => this.choose(i), { icon: STATE_ICON[s.st[i]], cls: `obj s-${s.st[i] || 'idle'}${this.sel === i || this.hoverI === i ? ' cur' : ''}`, disabled: s.st[i] === 'gone', data: { o: i }, snd: 'none' }) : null))));
    }
    // the notebook beside the bench
    const side = [];
    if (d.list) {
      const req = this.steps.filter(x => !x.info), next = L.open(s, d).find(x => !x.info);
      let shown = req; if (req.length > 5) { const at = Math.max(0, req.indexOf(next) - 1); shown = req.slice(at, at + 4); }
      side.push(h('div.list', h('h3', 'Checklist'), shown.map(x => { const done = s.done.includes(x.i), r = L.stepRole(s, x); return h('div.li', { cls: (done ? 'done' : x === next ? 'now' : '') + (this.g.team ? ' r' + r : '') }, icon(done ? 'check' : this.g.team ? (r ? 'rocky' : 'person') : 'right'), h('span', (this.bare ? '' : this.tools[x.t].name + (d.objs.length > 1 ? ': ' : '')) + (this.bare || d.objs.length > 1 ? d.objs[Math.max(0, x.o)].name : ''))); })));
    }
    if (s.seen.length) side.push(h('div.list.facts', h('h3', 'Findings'), s.seen.slice(-5).map(f => h('div.li', icon('check'), h('span', f)))));
    this.side(...side);
    if (this.tipSel) this.markTip();
  }
  point(i) { for (const e of this.g.el.ctl.querySelectorAll('[data-o]')) e.classList.toggle('cur', +e.dataset.o === i || +e.dataset.o === this.sel); }
}

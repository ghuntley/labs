// DOM labels pinned to points in the 3D views: the names of places and the marks of the chart.
// Notices about what happened go to the panels at the edges.
import { SECTORS, N_SECTORS as N } from '../core/galaxy.js';
import { $ } from './dom.js';

export class Labels {
  constructor() { this.root = $('labels'); this.pool = []; this.n = 0; this.boxes = []; this.p = {}; }
  begin() { this.n = 0; this.boxes.length = 0; }
  put(x, y, t, cls = '', color = '', sub = '', force = false, align = 0) {
    const w = (Math.max(t.length, sub.length)) * (cls === 'cap' || cls === 'fac' ? 11 : 7) + 14, h = sub ? 34 : 18;
    const x0 = align === 0 ? x - w / 2 : align > 0 ? x : x - w, y0 = y - h / 2;
    if (!force) for (const b of this.boxes) if (x0 < b[2] && x0 + w > b[0] && y0 < b[3] && y0 + h > b[1]) return false;
    this.boxes.push([x0, y0, x0 + w, y0 + h]);
    let d = this.pool[this.n];
    if (!d) { d = document.createElement('div'); this.root.append(d); this.pool.push(d); }
    this.n++;
    const key = t + '|' + sub + '|' + cls + '|' + color;
    if (d._k !== key) {
      d._k = key; d.className = cls; d.style.color = color; d.textContent = t;
      if (sub) { const s = document.createElement('small'); s.textContent = sub; d.append(s); }
    }
    if (d._h) { d._h = false; d.style.display = ''; }
    d.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(${align === 0 ? '-50%' : align > 0 ? '0' : '-100%'},-50%)`;
    return true;
  }
  end() { for (let i = this.n; i < this.pool.length; i++) { const d = this.pool[i]; if (!d._h) { d._h = true; d.style.display = 'none'; } } }
  clear() { this.begin(); this.end(); }

  map(G, sim, o = {}) {
    this.begin();
    const p = this.p, at = (i, dy = -16) => { G.project(i, p); p.y += dy; return p.vis; };
    const done = new Set();
    const one = (i, cls, color, force) => { if (i < 0 || done.has(i)) return; if (at(i) && this.put(p.x, p.y, SECTORS[i].name, cls, color, '', force)) done.add(i); };
    if (o.only) { for (const [i, dy, col] of o.only) if (at(i, dy) && !this.put(p.x, p.y, SECTORS[i].name, 'cap', col)) this.put(p.x, p.y - dy * 2, SECTORS[i].name, 'cap', col); return this.end(); }
    for (const [i, name] of o.peers || []) if (at(i, 18)) this.put(p.x, p.y, name, 'peer', '', '', true);
    for (const i of o.got || []) one(i, 'got', '', true);
    for (const i of o.goals || []) one(i, 'goal', '', true);
    one(G.sel, 'sel', '', true); one(G.hover, 'sel', '#d8d0c0', true);
    const dist = G.view.dist;
    one(0, 'cap', '#f0d49a'); one(1, 'cap', '#8fe4ff');
    for (let i = 2; i < N && SECTORS[i].named; i++) if (o.named || dist < 130 || (dist < 260 && [2, 7, 8, 9, 15].includes(i))) one(i, '', '');
    if (dist < 230 && G.mode === 'political' && !o.named) {
      for (const f of sim.f) if (f.on && f.i > 1 && f.n >= 4 && at(f.cap, 20)) this.put(p.x, p.y, f.name, 'fac', f.color);
    }
    if (dist < 70) for (let i = 0; i < N; i++) one(i, '', '#9a958a');
    this.end();
  }
  radiant(R, hot = -1, narrow = false) {
    this.begin();
    const p = this.p;
    const order = { now: 0, crisis: 2, note: 3, axis: 4 };
    const list = R.labels.slice().sort((a, b) => (a.ci === hot && hot >= 0 ? -1 : order[a.k]) - (b.ci === hot && hot >= 0 ? -1 : order[b.k]));
    for (const l of list) {
      R.project(l.p, p); if (!p.vis) continue;
      if (l.k === 'crisis') {
        if (l.ci === hot) this.put(p.x, p.y - 14, l.t, 'crisis hot', l.c, l.s, true);
        else if (!this.put(p.x, p.y - 8, narrow ? l.s : l.t, 'crisis', l.c, narrow ? '' : l.s)) this.put(p.x, p.y + 44, l.s, 'crisis', l.c);
      } else if (l.k === 'axis') this.put(p.x, p.y, l.t, 'axis', '', '', false, l.t.endsWith('%') ? -1 : 0);
      else this.put(p.x, p.y, l.t, l.k, l.c || '', '', l.k === 'now', l.k === 'note' && l.t.startsWith('Second') ? -1 : 0);
    }
    this.end();
  }
}

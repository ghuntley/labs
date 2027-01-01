// DOM labels pinned to the 3D world: names, score pops, quips, warnings.
import { SKINS, SEAT_COLORS } from './skins.js';
import { timeToHit, trainSignal, HALF } from './course.js';

export const hex = n => '#' + n.toString(16).padStart(6, '0');
export const colorOf = f => (f.remote ? SEAT_COLORS[f.color ?? 0] : hex((SKINS[f.skin] ?? SKINS[0]).body));

export class Overlay {
  constructor(root) {
    this.root = root;
    this.items = [];
    this.tags = new Map();
    this.warns = [];
    this.pt = {};
    this.enabled = true;
    this.showTags = true;
    this.prompt = this.el('prompt');
    this.prompt.hidden = true;
  }
  el(cls, text = '') {
    const e = document.createElement('div');
    e.className = cls; e.textContent = text;
    this.root.append(e);
    return e;
  }
  clear() {
    for (const i of this.items) i.el.remove();
    this.items = [];
    for (const t of this.tags.values()) t.remove();
    this.tags.clear();
    for (const w of this.warns) w.hidden = true;
    this.prompt.hidden = true;
  }
  drop(r) { const t = this.tags.get(r.f.id); if (t) { t.remove(); this.tags.delete(r.f.id); } }

  pop(x, y, row, text, sub = '', kind = '', life = 1.1) {
    if (!this.enabled) return;
    // Stack pops that land on the same spot.
    let stack = 0;
    for (const i of this.items) if (i.t < 0.5 && Math.abs(i.row - row) < 1.5 && Math.abs(i.x - x) < 2 && !i.follow) stack++;
    if (kind === 'fly' && this.items.length > 8) return;
    const el = this.el(`pop ${kind}`, text);
    if (sub) { const s = document.createElement('small'); s.textContent = sub; el.append(s); }
    this.items.push({ el, x, y: y + stack * 0.75, row, t: 0, life, kind });
    if (this.items.length > 14) this.items.shift().el.remove();
  }
  say(f, text, life = 1.3) {
    if (!this.enabled) return;
    const old = this.items.findIndex(i => i.follow === f.id);
    if (old >= 0) this.items.splice(old, 1)[0].el.remove();
    this.items.push({ el: this.el('bubble', text), follow: f.id, x: f.x, y: 1.5, row: f.y, t: 0, life });
  }
  setPrompt(p) { this.want = p; }

  update(view, dt) {
    const pt = this.pt, W = view.w, H = view.h;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      if (it.t >= it.life) { it.el.remove(); this.items.splice(i, 1); continue; }
      const u = it.t / it.life;
      if (it.follow) {
        const r = view.rigs.get(it.follow);
        if (r?.pos) { it.x = r.pos.x; it.row = -r.pos.z; it.y = r.pos.y + 1.25; }
        view.project(it.x, it.y, -it.row, pt);
        const s = Math.min(1, it.t * 8);
        it.el.style.transform = `translate(${pt.x}px,${pt.y - 8}px) translate(-50%,-100%) scale(${0.6 + 0.4 * s + Math.sin(s * Math.PI) * 0.15})`;
        it.el.style.opacity = u > 0.8 ? (1 - u) * 5 : 1;
        continue;
      }
      view.project(it.x, it.y, -it.row, pt);
      const rise = 1 - (1 - u) ** 3;
      const s = it.t < 0.12 ? 0.5 + (it.t / 0.12) * 0.8 : it.t < 0.22 ? 1.3 - ((it.t - 0.12) / 0.1) * 0.3 : 1;
      const x = Math.max(70, Math.min(W - 70, pt.x));
      it.el.style.transform = `translate(${x}px,${pt.y - rise * 46}px) translate(-50%,-50%) scale(${s})`;
      it.el.style.opacity = u > 0.7 ? (1 - u) / 0.3 : 1;
    }

    // Name tags, pinned to the screen edge when a rival is out of view.
    const rally = view.rally, me = rally.player;
    const tagsOn = this.enabled && this.showTags;
    let edges = 0;
    const seen = new Set();
    if (tagsOn) {
      const all = [...rally.world.remote, ...rally.bots.map(b => b.f)];
      const placed = [];
      for (const f of all) {
        if (f.state === 'out') continue;
        let tag = this.tags.get(f.id);
        if (!tag) {
          tag = this.el(`tagname${f.remote ? ' live' : ''}`);
          tag.style.setProperty('--c', colorOf(f));
          this.tags.set(f.id, tag);
        }
        const label = f.name + (f.crown ? '*' : '');
        const r = view.rigs.get(f.id);
        const y3 = r?.pos ? r.pos.y : 0;
        view.project(r?.pos?.x ?? f.x, y3 + 1.15, r?.pos?.z ?? -f.y, pt);
        const topEdge = this.topInset ?? 90, botEdge = H - (this.bottomInset ?? 40);
        let edge = '';
        if (!pt.on || pt.y < topEdge - 30 || pt.y > H + 10) edge = f.y > me.y ? 'above' : 'below';
        if (edge && !f.remote && (edges >= 2 || this.compact || edge === 'below')) { tag.hidden = true; seen.add(f.id); continue; }
        if (edge && view.cam.mode !== 'play') { tag.hidden = true; seen.add(f.id); continue; }
        const text = edge ? `${f.name} ${f.y > me.y ? '+' : '−'}${Math.round(Math.abs(f.y - me.y))}` : f.name;
        const key = text + edge + label;
        if (tag.key !== key) {
          tag.key = key;
          tag.className = `tagname${f.remote ? ' live' : ''}${edge ? ` edge ${edge}` : ''}`;
          tag.textContent = text;
          if (f.crown) tag.insertAdjacentHTML('afterbegin', '<svg><use href="#i-crown"/></svg>');
        }
        tag.hidden = false;
        seen.add(f.id);
        let x = pt.x, y = pt.y;
        if (edge) {
          edges++;
          x = W / 2 + (f.x / (HALF + 1)) * Math.min(W * 0.36, 320);
          y = edge === 'above' ? topEdge + 22 : botEdge;
          for (const p of placed) if (Math.abs(p.x - x) < 110 && Math.abs(p.y - y) < 20) y += edge === 'above' ? 24 : -24;
          placed.push({ x, y });
        }
        tag.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-100%)`;
        tag.style.opacity = !edge && !f.remote && Math.abs(f.y - me.y) < 1.2 && Math.abs(f.x - me.x) < 1.5 ? 0.55 : '';
      }
    }
    for (const [id, t] of this.tags) if (!seen.has(id)) t.hidden = true;

    // Context prompt over the frog.
    const w = this.want;
    this.prompt.hidden = !w || !this.enabled;
    if (w && this.enabled) {
      if (this.prompt.textContent !== w.text) this.prompt.textContent = w.text;
      view.project(w.x, w.y ?? 1.5, -w.row, pt);
      const s = 1 + Math.sin(view.time * 12) * 0.06;
      this.prompt.style.transform = `translate(${Math.max(80, Math.min(W - 80, pt.x))}px,${pt.y}px) translate(-50%,-100%) scale(${s})`;
    }
    this.warnings(view);
  }

  // Fast traffic and trains about to enter from off screen.
  warnings(view) {
    let n = 0;
    const rally = view.rally, me = rally.player;
    if (this.enabled && view.cam.mode === 'play' && me.alive) {
      const t = rally.world.t, pt = this.pt;
      for (let row = Math.max(0, me.row - 1); row <= me.row + 9 && n < 6; row++) {
        const lane = rally.course.row(row);
        let side = 0, k = 0;
        if (lane.type === 'rail') {
          const sig = trainSignal(lane, t);
          if (sig > 0 && sig <= 1) { side = -lane.dir; k = sig; }
        } else if (lane.type === 'road' && lane.speed > 4.2 && row <= me.row + 6) {
          // Where is the screen edge on this row?
          view.project(0, 0, -row, pt);
          const cx = pt.x; view.project(1, 0, -row, pt);
          const perTile = Math.max(1, pt.x - cx);
          const edgeX = lane.dir > 0 ? -cx / perTile : (view.w - cx) / perTile;
          // Only when the edge is near enough to matter.
          if (Math.abs(edgeX - me.x) > lane.speed * 1.6) continue;
          const eta = timeToHit(lane, edgeX, t, 1.1, 0);
          if (eta > 0 && eta < 1.1) { side = -lane.dir; k = 1 - eta / 1.1; }
        }
        if (!side) continue;
        view.project(me.x, 0.3, -row, pt);
        if (pt.y < 60 || pt.y > view.h - 20) continue;
        const el = (this.warns[n] ??= this.el('warn', '!'));
        n++;
        el.hidden = false;
        const x = side < 0 ? 28 : view.w - 28;
        el.style.transform = `translate(${x}px,${pt.y}px) scale(${0.75 + k * 0.35 + Math.sin(view.time * 20) * 0.06})`;
        el.style.opacity = 0.55 + k * 0.45;
      }
    }
    for (let i = n; i < this.warns.length; i++) this.warns[i].hidden = true;
  }
}

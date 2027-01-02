// Everything drawn over the 3D view.
import { $, h, btn, setText, show } from './dom.js';
import { textView } from './screen.js';
import { clamp } from '../core/util.js';

const GLYPH = { goal: '◆', deed: '◆', done: '✓', foe: '▼', ally: '▲', peer: '●' };
const WHO = { m: 'Moses', g: 'God', a: 'Aaron' };

export class Hud {
  constructor(input) {
    this.input = input; this.pool = []; this.floats = []; this.pt = {}; this.cache = {};
    for (const k of ['hud', 'stats', 'hp', 'prog', 'banner', 'card', 'hint', 'prompt', 'mini', 'cross', 'simui', 'labels', 'ascii', 'legend', 'pops', 'top']) this[k] = $(k);
    this.dockTop = $('dock-top');
    this.prompt.addEventListener('click', () => { input.q.push({ pa: true }); this.prompt.blur(); });
  }
  reset(sim) {
    this.sim = sim; this.cache = {}; this.floats = []; this.hintT = 0; this.uiRev = -1; this.cardKey = ''; this.miniBg = null;
    this.stats.replaceChildren(); this.hp.replaceChildren(); this.simui.replaceChildren(); show(this.simui, false); show(this.card, false); show(this.ascii, false); show(this.mini, false); show(this.legend, false); this.pops.replaceChildren();
    for (const l of this.pool) l.hidden = true;
    for (const k of Object.keys(this.hud.dataset)) delete this.hud.dataset[k];
  }
  float(x, y, z, text, cls = '') { this.floats.unshift({ text, cls, t: 0 }); if (this.floats.length > 3) this.floats.length = 3; }

  update(sim, view, dt, peers, o = {}) {
    const C = this.cache;
    // stats
    const st = sim.hud(); if (o.score !== false && !o.hub) st.unshift(['Score', sim.score]);
    const sig = st.map(s => (Array.isArray(s) ? s[0] : s.l + '~')).join('|');
    if (sig !== C.sig) { C.sig = sig; this.stats.replaceChildren(...st.map(s => (Array.isArray(s) ? h('div', { class: 'stat' }, h('small', null, s[0]), h('b')) : h('div', { class: 'stat barstat' }, h('small', null, s.l), h('i', null, h('u', { style: `background:${s.c || '#e8c060'}` })))))); }
    st.forEach((s, i) => { const e = this.stats.children[i].lastChild; if (Array.isArray(s)) setText(e, s[1]); else e.firstChild.style.width = (s.bar * 100).toFixed(0) + '%'; });
    this.hud.dataset.score = sim.score; this.hud.dataset.state = sim.state; this.hud.dataset.progress = sim.progress || 0; if (sim.maxHp) this.hud.dataset.maxhp = sim.maxHp;
    // health
    const hpOn = sim.hp !== null && sim.maxHp > 0; show(this.hp, hpOn);
    if (hpOn) {
      const k = sim.hp + '/' + sim.maxHp; this.hud.dataset.hp = sim.hp;
      if (k !== C.hp) { C.hp = k; if (sim.maxHp <= 10) this.hp.replaceChildren(...Array.from({ length: sim.maxHp }, (_, i) => h('i', { class: i < Math.ceil(sim.hp) ? 'on' : '' }))); else this.hp.replaceChildren(h('div', { class: 'hpbar' }, h('u', { style: `width:${sim.hp / sim.maxHp * 100}%` }))); }
    } else delete this.hud.dataset.hp;
    show(this.prog, !o.hub); this.prog.firstChild.style.width = (clamp(sim.progress || 0, 0, 1) * 100).toFixed(1) + '%';
    if (sim.banner !== C.banner) { C.banner = sim.banner; this.banner.textContent = sim.banner; this.banner.classList.toggle('on', !!sim.banner); }
    // prompt and hint
    const pr = sim.state === 'play' && !sim.ui ? sim.prompt || '' : ''; show(this.prompt, !!pr);
    if (pr && pr !== C.pr) { C.pr = pr; this.prompt.replaceChildren(this.input.touch ? '' : h('kbd', null, 'Space'), pr); }
    if (!o.sub) this.hintT += dt;
    if (sim.hint !== C.hintSrc) { C.hintSrc = sim.hint; this.hintT = 0; }
    const hint = sim.state === 'play' && sim.hint && (this.hintT < (o.hintSec || 9) || (o.nudge && sim.idleT > o.nudge && sim.idleT < o.nudge + 8)) ? sim.hint : '';
    const card = o.hold || sim.card || null;
    show(this.hint, !!hint && !card && !o.sub); if (hint) setText(this.hint, hint);
    show(this.cross, sim.cam.mode === 'fps' && !!sim.ctl.fps);
    this.drawCard(card); this.drawUI(sim);
    // minimap and text view
    const tv = sim.textView?.(); show(this.ascii, !!tv); if (tv) { const k = tv.cx + ',' + tv.cy + ',' + tv.frame + ',' + tv.marks.length; if (k !== C.tv) { C.tv = k; textView(tv, this.ascii); } }
    show(this.mini, !!sim.mini); if (sim.mini) this.drawMini(sim);
    this.drawLabels(sim, view, dt, peers, !!tv);
    if ((this.mf = (this.mf || 0) + 1) % 6 === 1 || this.dirty) { this.dirty = false; this.measure(); }
  }

  drawCard(c) {
    const key = !c ? '' : c.log ? c.log.join('|') : (c.title || '') + (c.ref || '') + c.text; if (key === this.cardKey) return; this.cardKey = key;
    const same = c?.full && c.full === this.cardFull; this.cardFull = c?.full; if (same) return setText(this.card.querySelector('p'), c.text);
    show(this.card, !!c && !(c.log && !c.log.length)); if (!c) return;
    this.card.className = c.log ? 'log' : c.big ? 'big' + (c.who === 'god' ? ' god' : '') : c.who === 'god' ? 'god' : '';
    if (c.log) this.card.replaceChildren(...c.log.map(l => h('div', null, l)));
    else this.card.replaceChildren(...[c.title && h('b', null, c.title), h('p', null, c.text), c.ref && h('cite', null, c.ref)].filter(Boolean));
  }

  drawUI(sim) {
    if (sim.uiRev === this.uiRev) { const k = sim.ui ? sim.ui.kind : ''; if (document.body.dataset.ui !== k) document.body.dataset.ui = k; return; } this.uiRev = sim.uiRev; this.dirty = true; const u = sim.ui, el = this.simui;
    show(el, !!u); document.body.dataset.ui = u ? u.kind : ''; if (!u) { el.replaceChildren(); return; }
    const top = el.scrollTop, same = el.className === u.kind; el.className = u.kind + (u.grid ? ' grid' : '');
    const items = (u.items || []).map((it, i) => btn([it.key ? h('kbd', null, it.key) : (u.kind === 'dialog' || u.kind === 'menu') && !this.input.touch && i < 9 ? h('kbd', null, i + 1) : null, h('span', null, it.label), it.sub ? h('small', null, it.sub) : null],
      e => { this.input.cmd(it.id); e.currentTarget.blur(); }, { 'data-cmd': it.id, disabled: !!it.off, class: [it.on && 'on', it.main && 'main', it.tone].filter(Boolean).join(' '), style: it.color ? `--c:${it.color}` : null, 'data-color': it.color ? '' : null }));
    const kids = [];
    if (u.sub) kids.push(h('p', { class: 'kicker' }, u.sub));
    if (u.title) kids.push(h('h2', null, u.title));
    if (u.text) kids.push(h('p', null, u.text));
    if (u.pre) kids.push(h('pre', null, u.pre));
    if (u.lines) kids.push(h('div', { class: 'strip' }, u.lines.map(([w, t], i) => (w === '|' ? h('hr') : h('p', { class: 'say-' + w, 'data-line': i }, h('b', null, WHO[w] || w), t)))));
    kids.push(h('div', { class: 'items' }, items));
    el.replaceChildren(...kids); if (same) el.scrollTop = top;
  }
  /** Number keys choose from menus the simulation does not handle itself. */
  hotkey(k) {
    const u = this.sim?.ui; if (!u || !['dialog', 'menu', 'comic'].includes(u.kind)) return false;
    if (u.kind === 'comic') { const c = { ArrowRight: 'next', ArrowLeft: 'prev' }[k]; if (c) { this.input.cmd(c); return true; } return false; }
    const it = /^[1-9]$/.test(k) && u.items[k - 1]; if (it && !it.off) { this.input.cmd(it.id); return true; } return false;
  }

  drawMini(sim) {
    const g = sim.mini.g, x = this.mini.getContext('2d'), S = 160, k = S / Math.max(g.W, g.H), ox = (S - g.W * k) / 2, oy = (S - g.H * k) / 2;
    if (!this.miniBg) { const c = this.miniBg = document.createElement('canvas'); c.width = c.height = S; const b = c.getContext('2d'); b.fillStyle = 'rgba(230,200,150,.28)'; for (const [i, j] of g.cells()) b.fillRect(ox + i * k, oy + j * k, k + .5, k + .5); }
    x.clearRect(0, 0, S, S); x.drawImage(this.miniBg, 0, 0);
    const P = e => [ox + (e.x / g.c + g.W / 2) * k, oy + (e.z / g.c + g.H / 2) * k], dot = (e, c, r) => { const [a, b] = P(e); x.fillStyle = c; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); };
    for (const f of sim.foes || []) if (!f.dying && !f.dead) dot(f, '#ff5040', 3);
    if (sim.goalE) dot(sim.goalE, '#ffc840', 4);
    const [a, b] = P(sim.me); x.save(); x.translate(a, b); x.rotate(-sim.me.ry); x.fillStyle = '#60e0ff'; x.beginPath(); x.moveTo(0, 7); x.lineTo(5, -4); x.lineTo(-5, -4); x.fill(); x.restore();
  }

  /** Markers stay in the world; any words attached to them are listed at the edge. */
  drawLabels(sim, view, dt, peers, off) {
    let n = 0; const W = innerWidth, H = innerHeight, pt = this.pt, notes = [];
    const put = (text, x, y, z, k = '', mark, tint) => {
      if (n > 60) return; view.project(x, y, z, pt);
      const words = /[\p{L}\p{N}]/u.test(text), edge = k === 'goal' || k === 'deed' || k === 'ally';
      let px = pt.x, py = pt.y; const seen = pt.on;
      if (!seen) { if (!edge) return; const behind = !pt.front; if (behind) { px = 1 - px; py = 1; } px = clamp(px, .06, .94); py = clamp(py, .14, .8); }
      let g = text;
      if (words) {
        g = mark || '';
        if (k !== 'near' && k !== 'far' && !(k === 'goal' && sim.stations && !$('tour').hidden) && !(sim.spots && text === sim.prompt)) notes.push({ text, k, g: g && !g.includes('▮') && !g.includes('▯') ? g : GLYPH[k] || '◇', tint, d: (k === 'goal' ? -10 : k === 'peer' ? -5 : k === 'done' && sim.spots ? 5 : 0) + (seen ? Math.abs(px - .5) + Math.abs(py - .5) * .5 : 3) });
      }
      if (!g && !GLYPH[k]) g = '◇';
      let e = this.pool[n]; if (!e) { e = this.pool[n] = h('div'); this.labels.append(e); } n++;
      if (e.hidden) e.hidden = false; setText(e, g);
      const cls = 'lb ' + (k || '') + (g && !/^[▮▯]+$/.test(g) ? ' g' : '') + (/[▮▯]/.test(g) ? ' pips' : ''); if (e.className !== cls) e.className = cls;
      const c = tint || ''; if (e._c !== c) { e._c = c; e.style.color = c; }
      e.style.transform = `translate(${(px * W).toFixed(1)}px,${(py * H).toFixed(1)}px) translate(-50%,-100%)`;
    };
    if (!off && view.sim === sim) {
      for (const e of sim.ents) if (e.label && !e.hide) put(e.label, e.x, e.y + (e.labelY ?? 2.2), e.z, e.labelK, e.mark);
      for (const t of sim.tags) put(t.text, t.x, t.y, t.z, t.k, t.mark);
      for (const p of peers) put(p.label, p.x, p.y + (p.p ? 2.2 * (p.s || 1) : 3 * (p.s || 1)), p.z, 'peer', '', p.tint);
    }
    for (let i = n; i < this.pool.length; i++) if (!this.pool[i].hidden) this.pool[i].hidden = true;
    // keep a steady order so that the list does not flicker
    const few = sim.spots || sim.stations ? 3 : 6;
    if (sim.spots || sim.stations) notes.sort((a, b) => a.d - b.d);
    const list = notes.slice(0, few), key = list.map(q => q.k + q.g + q.text).join('|');
    if (key !== this.cache.legend) {
      this.cache.legend = key; show(this.legend, list.length > 0);
      this.legend.replaceChildren(...list.map(q => h('div', { class: 'k-' + (q.k || 'none') }, h('i', { style: q.tint ? `color:${q.tint}` : null }, q.g), q.text)));
    }
    if (this.floats.length || this.pops.childElementCount) {
      for (const f of this.floats) f.t += dt;
      this.floats = this.floats.filter(f => f.t < 1.4);
      while (this.pops.childElementCount > this.floats.length) this.pops.lastChild.remove();
      this.floats.forEach((f, i) => { const e = this.pops.children[i] || this.pops.appendChild(h('div')); setText(e, f.text); e.className = f.cls; e.style.opacity = clamp(1.4 - f.t, 0, 1).toFixed(2); });
    }
  }
  /** Tell the stylesheet how much room the bars take. */
  measure() {
    const top = Math.round(this.top.getBoundingClientRect().bottom) + 8, low = this.simui.hidden ? 0 : this.simui.offsetHeight, below = top + this.dockTop.offsetHeight + 8;
    const acts = $('acts'), aw = acts.offsetWidth ? acts.offsetWidth + 32 : 16, key = [top, low, below, aw].join();
    if (key === this.mkey) return; this.mkey = key; const s = document.body.style;
    s.setProperty('--top', top + 'px'); s.setProperty('--low', low + 'px'); s.setProperty('--below', below + 'px'); s.setProperty('--acts', aw + 'px');
  }
  clear() { for (const l of this.pool) l.hidden = true; show(this.ascii, false); document.body.dataset.ui = ''; }
}

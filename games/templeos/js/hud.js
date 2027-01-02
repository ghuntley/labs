// Everything drawn over the 3D view.
import { $, h, btn, setText, show } from './dom.js';
import { textView } from './screen.js';
import { clamp } from '../core/util.js';

const WHO = { m: 'Moses', g: 'God' };

export class Hud {
  constructor(input) {
    this.input = input; this.pool = []; this.floats = []; this.pt = {}; this.cache = {};
    for (const k of ['hud', 'stats', 'hp', 'prog', 'banner', 'card', 'hint', 'prompt', 'mini', 'cross', 'simui', 'labels', 'ascii']) this[k] = $(k);
    this.prompt.addEventListener('click', () => { input.q.push({ pa: true }); this.prompt.blur(); });
  }
  reset(sim) {
    this.sim = sim; this.cache = {}; this.floats = []; this.hintT = 0; this.uiRev = -1; this.cardKey = ''; this.miniBg = null;
    this.stats.replaceChildren(); this.hp.replaceChildren(); this.simui.replaceChildren(); show(this.simui, false); show(this.card, false); show(this.ascii, false); show(this.mini, false);
    for (const l of this.pool) l.hidden = true;
    for (const k of Object.keys(this.hud.dataset)) delete this.hud.dataset[k];
  }
  float(x, y, z, text, cls = '') { if (this.floats.length < 12) this.floats.push({ x, y, z, text, cls, t: 0 }); }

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
    this.hintT += dt;
    if (sim.hint !== C.hintSrc) { C.hintSrc = sim.hint; this.hintT = 0; }
    const hint = sim.state === 'play' && sim.hint && (this.hintT < (o.hintSec || 9) || (o.nudge && sim.idleT > o.nudge && sim.idleT < o.nudge + 8)) ? sim.hint : '';
    show(this.hint, !!hint && !sim.card); if (hint) setText(this.hint, hint);
    show(this.cross, sim.cam.mode === 'fps' && !!sim.ctl.fps);
    this.drawCard(sim.card); this.drawUI(sim);
    // minimap and text view
    const tv = sim.textView?.(); show(this.ascii, !!tv); if (tv) { const k = tv.cx + ',' + tv.cy + ',' + tv.frame + ',' + tv.marks.length; if (k !== C.tv) { C.tv = k; textView(tv, this.ascii); } }
    show(this.mini, !!sim.mini); if (sim.mini) this.drawMini(sim);
    this.drawLabels(sim, view, dt, peers, !!tv);
  }

  drawCard(c) {
    const key = !c ? '' : c.log ? c.log.join('|') : (c.title || '') + (c.ref || '') + c.text; if (key === this.cardKey) return; this.cardKey = key;
    show(this.card, !!c && !(c.log && !c.log.length)); if (!c) return;
    this.card.className = c.log ? 'log' : c.big ? 'big' + (c.who === 'god' ? ' god' : '') : c.who === 'god' ? 'god' : '';
    if (c.log) this.card.replaceChildren(...c.log.map(l => h('div', null, l)));
    else this.card.replaceChildren(...[c.title && h('b', null, c.title), h('p', null, c.text), c.ref && h('cite', null, c.ref)].filter(Boolean));
  }

  drawUI(sim) {
    if (sim.uiRev === this.uiRev) { const k = sim.ui ? sim.ui.kind : ''; if (document.body.dataset.ui !== k) document.body.dataset.ui = k; return; } this.uiRev = sim.uiRev; const u = sim.ui, el = this.simui;
    show(el, !!u); document.body.dataset.ui = u ? u.kind : ''; if (!u) { el.replaceChildren(); return; }
    const top = el.scrollTop, same = el.className === u.kind; el.className = u.kind + (u.grid ? ' grid' : '');
    const items = (u.items || []).map((it, i) => btn([it.key ? h('kbd', null, it.key) : (u.kind === 'dialog' || u.kind === 'menu') && !this.input.touch && i < 9 ? h('kbd', null, i + 1) : null, h('span', null, it.label), it.sub ? h('small', null, it.sub) : null],
      e => { this.input.cmd(it.id); e.currentTarget.blur(); }, { 'data-cmd': it.id, disabled: !!it.off, class: [it.on && 'on', it.main && 'main', it.tone].filter(Boolean).join(' '), style: it.color ? `--c:${it.color}` : null, 'data-color': it.color ? '' : null }));
    const kids = [];
    if (u.sub) kids.push(h('p', { class: 'kicker' }, u.sub));
    if (u.title) kids.push(h('h2', null, u.title));
    if (u.text) kids.push(h('p', null, u.text));
    if (u.pre) kids.push(h('pre', null, u.pre));
    if (u.lines) kids.push(h('div', { class: 'strip' }, u.lines.map(([w, t]) => (w === '|' ? h('hr') : h('p', { class: 'say-' + w }, h('b', null, WHO[w] || w), t)))));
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

  drawLabels(sim, view, dt, peers, off) {
    let n = 0; const W = innerWidth, H = innerHeight, pt = this.pt;
    const put = (text, x, y, z, k, a = 1, edge = false) => {
      if (n > 60) return; view.project(x, y, z, pt);
      let px = pt.x, py = pt.y;
      if (!pt.on) { if (!edge) return; const behind = !pt.front; if (behind) { px = 1 - px; py = 1; } px = clamp(px, .06, .94); py = clamp(py, .14, .8); }
      let e = this.pool[n]; if (!e) { e = this.pool[n] = h('div'); this.labels.append(e); } n++;
      if (e.hidden) e.hidden = false; setText(e, text); const cls = 'lb ' + (k || ''); if (e.className !== cls) e.className = cls;
      e.style.transform = `translate(${(px * W).toFixed(1)}px,${(py * H).toFixed(1)}px) translate(-50%,-100%)`; e.style.opacity = a;
    };
    if (!off && view.sim === sim) {
      for (const e of sim.ents) if (e.label && !e.hide) put(e.label, e.x, e.y + (e.labelY ?? 2.2), e.z, e.labelK);
      for (const t of sim.tags) put(t.text, t.x, t.y, t.z, t.k, 1, t.k === 'goal' || t.k === 'deed' || t.k === 'ally');
      for (const p of peers) put(p.label, p.x, p.y + (p.p ? 2.2 * (p.s || 1) : 3 * (p.s || 1)), p.z, 'peer');
      for (const f of this.floats) { f.t += dt; put(f.text, f.x, f.y + f.t * 1.5, f.z, 'pts ' + f.cls, clamp(1.4 - f.t, 0, 1).toFixed(2)); }
    }
    this.floats = this.floats.filter(f => f.t < 1.4);
    for (let i = n; i < this.pool.length; i++) if (!this.pool[i].hidden) this.pool[i].hidden = true;
  }
  clear() { for (const l of this.pool) l.hidden = true; show(this.ascii, false); document.body.dataset.ui = ''; }
}

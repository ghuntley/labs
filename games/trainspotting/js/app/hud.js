// Everything written over the picture, kept to its edges.
import { T } from '../core/tuning.js';
import { nameOf, colorOf } from '../core/roster.js';
import { pages, pageAt } from '../core/subs.js';

export const $ = id => document.getElementById(id);
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const ARROWS = { left: '←', right: '→', up: '↑', down: '↓' };

export class Hud {
  constructor(prefs, input) { this.prefs = prefs; this.input = input; this.c = {}; this.meters = {}; this.sel = 0; this.cardT = 0; this.hintT = 0; this.capT = 0; }
  text(id, s) { s = s ?? ''; if (this.c[id] !== s) { this.c[id] = s; $(id).textContent = s; } }
  vis(id, on) { const e = $(id); if (e.hidden === !!on) e.hidden = !on; }
  data(k, v) { v = String(v); if (document.body.dataset[k] !== v) document.body.dataset[k] = v; }
  clear() {
    for (const id of ['goal', 'count', 'clock', 'caption', 'hint', 'where']) this.text(id, '');
    this.tk = null; for (const id of ['taps', 'card', 'widget', 'prompt', 'sub', 'choices', 'result', 'score', 'arrow']) this.vis(id, false);
    $('meters').textContent = ''; $('toasts').textContent = ''; $('keys').textContent = ''; this.meters = {}; this.wk = null; this.kk = null; this.line = null; this.choice = null; this.cardT = this.hintT = this.capT = 0;
    $('hud').classList.remove('choosing');
  }
  toast(text, kind = '') { const t = el('div', kind, text); $('toasts').append(t); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); setTimeout(() => t.remove(), T.toastSec * 1000); }
  card(c) {
    if (!c) { this.vis('card', false); this.cardT = 0; return; }
    const e = $('card'); e.children[0].textContent = c.title; e.children[1].textContent = c.sub || ''; e.classList.toggle('stamp', !!c.stamp); e.classList.toggle('long', String(c.title).length > 14);
    e.hidden = true; void e.offsetWidth; e.hidden = false; this.cardT = c.stamp ? 60 : c.sec || T.cardSec;
  }
  hint(t, sec = 6) { if (!this.prefs.hints) return; this.text('hint', t); this.hintT = sec; }
  caption(t) { if (!this.prefs.captions || !t) return; this.text('caption', `[${t}]`); this.capT = 2.5; }

  choose(c, pick) {
    this.choice = c; this.sel = 0; this.pick = pick; this.vis('choices', !!c); $('hud').classList.toggle('choosing', !!c);
    if (!c) return;
    this.vis('prompt', false); this.under = null;
    $('ask').textContent = c.q || ''; this.vis('askbar', c.limit > 0);
    const box = $('opts'); box.textContent = '';
    c.list.forEach((o, i) => { const b = el('button'); b.type = 'button'; if (this.input.device === 'keys') b.append(el('kbd', '', String(i + 1))); b.append(el('span', '', o.text)); b.onclick = () => pick(i); box.append(b); });
    const size = c.list.reduce((n, o) => n + o.text.length + 30, (c.q || '').length);
    $('choices').classList.toggle('long', size > 200 || c.list.length > 3);
    this.mark();
  }
  mark() { [...$('opts').children].forEach((b, i) => b.classList.toggle('sel', i === this.sel && this.input.device !== 'touch')); }
  nav(d) { if (!this.choice) return; const n = this.choice.list.length; this.sel = (this.sel + d + n) % n; this.mark(); }

  update(d, dt, { voiced, controls, stage }) {
    if (this.cardT > 0 && (this.cardT -= dt) <= 0) this.vis('card', false);
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.text('hint', '');
    if (this.capT > 0 && (this.capT -= dt) <= 0) this.text('caption', '');
    const goal = d.talk ? '' : d.goalText;
    if (goal !== this.c.goal) { this.text('goal', goal); const g = $('goal'); g.classList.remove('in'); void g.offsetWidth; g.classList.add('in'); }
    this.text('count', d.counter ? `${d.counter.n}/${d.counter.of}${d.counter.unit ? ' ' + d.counter.unit : ''}` : '');
    this.text('clock', d.clock === null || d.clock === undefined ? '' : `${Math.floor(Math.ceil(d.clock) / 60)}:${String(Math.ceil(d.clock) % 60).padStart(2, '0')}`);
    $('clock').classList.toggle('low', d.clock !== null && d.clock < 10);
    for (const id in d.meters) {
      const m = d.meters[id]; let o = this.meters[id];
      if (!o) { o = this.meters[id] = { e: el('div', 'meter'), s: el('span'), i: el('i'), lag: m.v }; o.e.append(o.s, o.i); $('meters').append(o.e); }
      const label = m.text ? `${m.label} · ${m.text}` : m.label; if (o.label !== label) { o.label = label; o.s.textContent = label; }
      if (o.k !== m.kind) { o.k = m.kind; o.e.dataset.k = m.kind || 'good'; }
      o.lag = m.v > o.lag ? m.v : Math.max(m.v, o.lag - dt * 0.5);
      o.i.style.setProperty('--v', m.v.toFixed(3)); o.i.style.setProperty('--lag', o.lag.toFixed(3));
    }
    for (const id in this.meters) if (!d.meters[id]) { this.meters[id].e.remove(); delete this.meters[id]; }

    // subtitles
    const s = d.talk || d.voice, loud = !!d.sc.loud && s && !s.line.vo;
    const show = s && (this.prefs.subs || !voiced || loud);
    this.vis('sub', show); 
    if (show) {
      if (this.line !== s.line) {
        this.line = s.line; this.pg = -1; const e = $('sub');
        this.pages = pages(s.line.text, innerWidth < 600 || innerHeight < 500 ? 90 : 130);
        e.children[0].textContent = s.line.vo && s.line.who === 'renton' ? '' : s.line.as || nameOf(s.line.who); e.children[0].style.color = colorOf(s.line.who);
        e.classList.toggle('vo', s.line.vo); e.classList.toggle('loud', loud);
      }
      const i = pageAt(this.pages, Math.min(1, s.t / s.dur)); if (i !== this.pg) { this.pg = i; $('sub').children[1].textContent = this.pages[i]; }
    }
    this.vis('skipbtn', !!d.talk);
    if (d.choice !== this.choice && !d.choice) this.choose(null);
    if (d.choice?.limit) $('askbar').firstChild.style.width = `${Math.max(0, 100 - d.choice.t / d.choice.limit * 100)}%`;

    let f = d.walking && d.focus ? d.focus.label : d.game && !d.talk && !d.choice ? d.game.prompt : '';
    if (f && this.input.device === 'touch' && d.game && controls?.act && f.toLowerCase() === String(controls.act).toLowerCase()) f = '';
    this.vis('prompt', !!f);
    if (f) { const k = this.input.device === 'touch' ? '' : this.input.label('act'); if (this.c.p !== k + f) { this.c.p = k + f; $('prompt').children[0].textContent = k; $('prompt').children[1].textContent = f; } }

    const kk = controls && this.input.device !== 'touch' ? JSON.stringify([controls, this.input.device]) : '';
    if (kk !== this.kk) {
      this.kk = kk; const box = $('keys'); box.textContent = '';
      if (kk) for (const [a, l] of [['move', controls.move && (controls.moveLabel || (controls.move === 'x' ? 'Left / right' : 'Move'))], ...(controls.pair ? [['alt', controls.alt], ['act', controls.act]] : [['act', controls.act], ['alt', controls.alt]]), ['run', controls.run && 'Run']]) {
        if (!l) continue; const sp = el('span'); sp.append(el('kbd', '', a === 'move' ? (this.input.device === 'pad' ? 'L' : controls.move === 'x' ? 'A D' : 'WASD') : this.input.label(a)), l); box.append(sp);
      }
    }
    this.widget(d.talk ? null : d.widget); this.taps(d.talk ? null : d.widget, controls);
    if (d.choice) { const b = $('bottom'), lift = b.offsetHeight ? Math.round(innerHeight - b.offsetTop + 8) : 0; if (lift !== this.under) { this.under = lift; $('choices').style.setProperty('--under', lift + 'px'); } }
    // titles sit above whatever is stacked along the bottom
    if (this.cardT > 0) { const b = $('bottom'), lift = b.offsetHeight ? Math.round(innerHeight - b.offsetTop + 10) : 0; if (lift !== this.lift) { this.lift = lift; $('card').style.setProperty('--lift', lift + 'px'); } }

    // an arrow on the rim toward an off-screen goal
    const tgt = stage && !d.talk && !d.choice ? (d.roam?.target?.() || (d.markers[0] && (d.markers[0].p || d.pos(d.markers[0])))) : null;
    let on = false;
    if (tgt) {
      const p = stage.project(tgt.x, tgt.y + 1, tgt.z);
      if (p.behind || p.x < 0.03 || p.x > 0.97 || p.y < 0.05 || p.y > 0.95) {
        let x = p.x - 0.5, y = p.y - 0.5; if (p.behind) { x = -x; y = 0.5; }
        const k = 0.44 / Math.max(Math.abs(x), Math.abs(y), 1e-3); on = true;
        $('arrow').style.transform = `translate(${(0.5 + x * k) * innerWidth}px,${(0.5 + y * k) * innerHeight}px) rotate(${Math.atan2(y, x) + Math.PI / 2}rad)`;
      }
    }
    this.vis('arrow', on);
  }

  // The on-screen stick and buttons for touch.
  pads(c, w, inGame) {
    const t = this.input.device === 'touch'; document.body.classList.toggle('touch', t);
    const on = t && !!c, tapping = on && !!w && (w.k === 'grid' || w.k === 'keys' || w.k === 'beats' && w.lanes > 1);
    this.vis('touch', on && !tapping); $('hud').classList.toggle('ctl', on); $('hud').classList.toggle('tapping', tapping);
    if (!on || tapping) return;
    $('touch').classList.toggle('nostick', !c.move);
    const L = { act: c.act, alt: c.alt, run: c.run && inGame ? 'Run' : '' };
    for (const b of $('pads').children) { const l = L[b.dataset.act] || ''; b.hidden = !l; if (b.firstChild.textContent !== l) { b.firstChild.textContent = l; b.classList.toggle('long', l.length > 10); } }
  }

  // On touch, beats and sequences get buttons of their own.
  taps(w, c) {
    const kind = this.input.device === 'touch' && c && w ? (w.k === 'beats' && w.lanes > 1 ? 'beats' : w.k === 'keys' ? 'keys' : '') : '';
    if (kind === this.tk) return; this.tk = kind; const box = $('taps'); box.textContent = ''; box.hidden = !kind;
    const list = kind === 'beats' ? [['←', { lane: 0 }], ['●', { lane: 1 }], ['→', { lane: 2 }]] : kind === 'keys' ? [...['left', 'up', 'down', 'right'].map(k => [ARROWS[k], { key: k }]), ['●', { key: 'act' }]] : [];
    list.forEach(([t, o], i) => { const b = el('button', '', t); b.type = 'button'; if (kind === 'beats') b.dataset.l = i; b.setAttribute('aria-label', o.key || ['Left', 'Centre', 'Right'][i]);
      b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('on'); this.input.send(o); }); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => b.classList.remove('on'));
      b.addEventListener('click', e => { if (e.detail === 0) this.input.send(o); }); box.append(b); });
  }
  widget(w) {
    const sc = w?.k === 'score'; this.vis('score', sc);
    if (sc) { const k = `${w.an}|${w.a}|${w.b}|${w.bn}`; if (this.sk !== k) { this.sk = k; const e = $('score'); e.textContent = ''; e.append(el('small', '', w.an || 'Us'), `${w.a} – ${w.b}`, el('small', '', w.bn || 'Them')); } w = null; }
    $('hud').classList.toggle('grid', w?.k === 'grid');
    this.vis('widget', !!w); if (!w) { this.wk = null; return; }
    const box = $('widget'), pct = v => `${(v * 100).toFixed(1)}%`;
    if (this.wk !== w.k) {
      this.wk = w.k; box.textContent = ''; this.wl = el('div', 'wl'); this.wb = el('div'); box.append(this.wl, this.wb); this.wsig = null;
      if (w.k === 'timing' || w.k === 'balance' || w.k === 'power') { this.wb.className = 'bar'; this.wz = el('div', 'z'); this.wf = el('div', w.k === 'power' ? 'f' : 'c'); this.wb.append(...(w.k === 'power' ? [this.wf, this.wz] : [this.wz, this.wf])); }
      else this.wb.className = { beats: 'beats', keys: 'seq', grid: 'cells' }[w.k] || '';
    }
    const lab = [w.left || '', w.label || '', w.right || ''].join('|');
    if (this.wlab !== lab || !this.wl.childNodes.length) { this.wlab = lab; this.wl.textContent = ''; if (lab !== '||') for (const t of lab.split('|')) this.wl.append(el('span', '', t)); }
    const zone = (a, b) => { this.wz.style.left = pct(a); this.wz.style.width = pct(Math.max(0, b - a)); };
    if (w.k === 'timing') { zone(w.lo, w.hi); this.wf.style.left = pct(w.v); }
    else if (w.k === 'power') { zone(w.lo ?? 1, w.hi ?? 1); this.wf.style.width = pct(w.v); }
    else if (w.k === 'balance') { zone(0.5 - w.zone / 2, 0.5 + w.zone / 2); this.wf.style.left = pct(0.5 + w.v / 2); }
    else if (w.k === 'beats') {
      const n = w.lanes || 1, y = l => `${(l + 0.5) / n * 100}%`;
      if (this.wsig !== w.list) {
        this.wsig = w.list; this.wb.textContent = ''; this.wb.style.height = `${Math.max(28, n * (innerHeight < 500 ? 16 : 19))}px`; this.wb.append(el('div', 'hit'));
        for (let l = 0; l < n; l++) { const b = el('b', '', n > 1 ? ['←', '●', '→'][l] : '●'); b.style.top = y(l); this.wb.append(b); }
        this.dots = w.list.map(b => { const i = el('i'); i.dataset.l = b.lane; i.style.top = y(b.lane); this.wb.append(i); return i; });
      }
      w.list.forEach((b, i) => { const u = (b.t - w.now) / (w.lead || 1.6), e = this.dots[i], vis = u < 1 && u > -0.15; e.hidden = !vis; if (vis) { e.style.left = pct(0.12 + u * 0.88); e.className = b.hit > 0 ? 'ok' : b.hit < 0 ? 'no' : ''; } });
    } else if (w.k === 'keys') {
      const sig = w.list.join() + w.at; if (sig === this.wsig) return; this.wsig = sig; this.wb.textContent = '';
      w.list.forEach((k, i) => this.wb.append(el('kbd', i < w.at ? 'ok' : i === w.at ? 'at' : '', ARROWS[k] || (this.input.device === 'touch' ? '●' : this.input.label(k)))));
    } else if (w.k === 'grid') {
      const sig = w.cells.map(c => c.text + (c.on ? 1 : 0) + (c.mark ? 1 : 0)).join() + w.at; if (sig === this.wsig) return; this.wsig = sig;
      this.wb.style.gridTemplateColumns = `repeat(${w.cols}, 1fr)`;
      if (this.wb.children.length !== w.cells.length) { this.wb.textContent = ''; w.cells.forEach((c, i) => { const b = el('button'); b.type = 'button'; b.tabIndex = -1; b.addEventListener('pointerdown', e => { e.preventDefault(); this.input.send({ cell: i, act: true }); }); b.addEventListener('click', e => { if (e.detail === 0) this.input.send({ cell: i, act: true }); }); this.wb.append(b); }); }
      w.cells.forEach((c, i) => { const b = this.wb.children[i]; b.className = `${c.on ? 'on' : ''} ${c.mark ? 'mark' : ''} ${i === w.at && this.input.device !== 'touch' ? 'at' : ''}`; if (b.textContent !== String(c.text)) b.textContent = c.text; });
    }
  }
}

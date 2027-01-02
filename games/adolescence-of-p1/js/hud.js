// The interface over the scene. Every word sits at an edge.
import { who, isInner } from '../core/cast.js';
import { T } from '../core/tuning.js';
import { clamp, sat } from '../core/util.js';

export const fmt = n => Math.round(n).toLocaleString('en-US');
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const TIMED = ['card', 'hint', 'caption', 'sub'];

export function speaker(l) {
  const c = who(l.w); if (!c.name) return '';
  return c.name + (isInner(l.w) ? ' (thinking)' : l.how === '>' ? ' (typing)' : l.how === '~' ? ' (by phone)' : '');
}

export class Hud {
  constructor(prefs) {
    this.prefs = prefs; this.E = {}; this.timers = {}; this.cache = {};
    for (const e of document.querySelectorAll('#hud, #hud [id]')) this.E[e.id] = e;
    this.wave = this.E.wave.getContext('2d'); this.levels = new Array(24).fill(0);
    this.reset();
  }
  reset() {
    for (const k of TIMED) this.drop(k);
    for (const k of ['talk', 'choice', 'prompt', 'failed', 'endc', 'goalbar', 'arrow', 'linkbox']) this.vis(k, false);
    for (const k of ['chap', 'goal', 'count', 'note', 'combo']) this.text(k, '');
    this.E.gauges.replaceChildren(); this.E.crew.replaceChildren(); this.E.feed.replaceChildren(); this.gk = ''; this.line = null; this.ask = null; this.score = -1; this.shown = 0;
    this.E.hud.className = ''; for (const k in this.E.hud.dataset) delete this.E.hud.dataset[k];
  }
  text(id, t) { t = t ?? ''; if (this.cache[id] !== t) { this.cache[id] = t; this.E[id].textContent = t; return true; } return false; }
  vis(id, on) { on = !!on; if (this.E[id].hidden === on) this.E[id].hidden = !on; }
  bar(id, v) { (typeof id === 'string' ? this.E[id] : id).style.setProperty('--v', sat(v).toFixed(3)); }
  anim(id, c) { const e = this.E[id]; e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }
  flash(id, sec) { this.timers[id] = sec; this.E[id].classList.add('on'); }
  drop(id) { delete this.timers[id]; this.E[id].classList.remove('on'); }

  card(k, t, s, sec = 3.5) { this.text('cardk', k); this.text('cardt', t); this.text('cards', s); this.drop('card'); void this.E.card.offsetWidth; this.flash('card', sec); this.E.hud.style.setProperty('--drop', this.E.tr.offsetHeight + 'px'); }
  hint(t, sec = 6) { if (!t) return this.drop('hint'); this.text('hint', t); this.flash('hint', sec); }
  caption(t) { if (!t || !this.prefs.captions) return; this.text('caption', `[${t}]`); this.flash('caption', 2.2); }
  sub(l, sec) {
    const n = speaker(l), s = el('span'); if (n) { const b = el('b', { textContent: n + ': ' }); b.style.color = who(l.w).color; s.append(b); }
    s.append(l.t); this.E.sub.replaceChildren(s); this.flash('sub', sec);
  }
  combo(t) { this.E.combo.textContent = t; this.anim('combo', 'pop'); }
  feed(t, color) { const d = el('div', { textContent: t }); if (color) d.style.color = color; this.E.feed.append(d); while (this.E.feed.children.length > 3) this.E.feed.firstChild.remove(); this.E.hud.classList.add('fed'); setTimeout(() => { d.remove(); this.E.hud.classList.toggle('fed', this.E.feed.children.length > 0); }, 4000); }

  tick(dt, score) {
    // on upright phones passing notices wait for the title card to clear
    const held = !!this.timers.card && this.E.hud.dataset.mode === 'say' && innerWidth <= 700 && innerHeight > 520;
    this.E.hud.classList.toggle('held', held);
    for (const k in this.timers) if (!(held && (k === 'hint' || k === 'caption')) && (this.timers[k] -= dt) <= 0) this.drop(k);
    if (score !== this.score) { if (this.score >= 0 && score - this.score >= 100) this.anim('score', 'bump'); this.score = score; }
    this.shown += (score - this.shown) * Math.min(1, dt * 10); if (Math.abs(score - this.shown) < 1) this.shown = score;
    this.text('score', fmt(this.shown));
  }
  objective(goal, count = '', prog = null, bars = [], note = '') {
    if (this.text('goal', goal) && goal) this.anim('goal', 'pop');
    this.text('count', count); this.text('note', note);
    this.vis('goalbar', prog !== null); if (prog !== null) this.bar(this.E.goalbar.firstChild, prog);
    const k = bars.map(b => b.label + b.max).join();
    if (k !== this.gk) {
      this.gk = k;
      this.E.gauges.replaceChildren(...bars.map(b => {
        const pips = b.kind === 'hp' && b.max <= 10;
        return el('div', { className: 'gauge ' + b.kind }, el('span', { className: 'lbl', textContent: b.label }), pips ? el('div', { className: 'pips' }, ...Array.from({ length: b.max }, () => el('i'))) : el('div', { className: 'bar' }, el('i')));
      }));
    }
    bars.forEach((b, i) => {
      const g = this.E.gauges.children[i], m = g.lastChild; g.classList.toggle('low', b.kind === 'hp' && b.v / b.max <= 0.34);
      if (m.className === 'pips') [...m.children].forEach((p, j) => p.classList.toggle('on', j < Math.ceil(b.v))); else this.bar(m, b.v / b.max);
    });
  }

  // ---------------------------------------------------------------- dialogue
  say(l, voiced) {
    this.line = l; this.voiced = voiced; const E = this.E, c = who(l.w);
    this.vis('talk', true);
    E.talk.className = [l.w === 'n' ? 'narr' : '', c.machine ? 'machine' : '', isInner(l.w) ? 'inner' : '', l.how === '>' ? 'typed' : '', voiced ? 'voiced' : '', voiced && !this.prefs.subtitles ? 'mute' : ''].join(' ');
    this.text('whon', speaker(l)); E.who.style.color = c.color; this.vis('again', voiced);
    this.full = (l.how === '>' ? '> ' : '') + l.t; this.n = voiced ? this.full.length : 0; this.levels.fill(0); this.type();
    E.line.scrollTop = 0;
  }
  type() { const n = Math.floor(this.n); this.text('said', this.full.slice(0, n)); this.text('unsaid', this.full.slice(n)); }
  // True when the press only finished the typing.
  finishLine() { if (this.line && this.n < this.full.length) { this.n = this.full.length; this.type(); return true; } return false; }
  talkTick(dt, prog, level) {
    if (!this.line) return;
    if (this.n < this.full.length) { this.n = Math.min(this.full.length, this.n + dt * T.textCps * this.prefs.textSpeed); this.type(); }
    if (!this.voiced) return;
    this.bar('vbar', prog);
    this.wt = (this.wt || 0) + dt; if (this.wt < 0.04) return; this.wt = 0;
    this.levels.push(level || 0); this.levels.shift();
    const c = this.wave; c.clearRect(0, 0, 120, 20); c.fillStyle = who(this.line.w).color;
    this.levels.forEach((v, i) => { const h = 2 + v * 18; c.fillRect(i * 5, 10 - h / 2, 3, h); });
  }
  choose(s) {
    this.ask = s; this.sel = 0; this.vis('choice', true); this.text('ask', s.ask);
    this.E['opts-c'].replaceChildren(...s.opts.map((o, i) => { const b = el('button', { className: i ? '' : 'sel' }, el('kbd', { textContent: i + 1 }), ' ' + o.label); b.onclick = () => this.onPick?.(i); return b; }));
  }
  moveSel(d) { const b = [...this.E['opts-c'].children]; if (!b.length) return; this.sel = (this.sel + d + b.length) % b.length; b.forEach((x, i) => x.classList.toggle('sel', i === this.sel)); }

  // ---------------------------------------------------------------- frame
  update(g, view, dt, keyA) {
    const E = this.E, mode = g.mode;
    if (E.hud.dataset.mode !== mode) E.hud.dataset.mode = mode;
    E.hud.classList.toggle('acting', mode === 'walk' || mode === 'play');
    this.tick(dt, Math.round(g.score + (g.chal && mode === 'play' ? g.chal.score : 0)));
    if (mode !== 'say' && this.line) { this.line = null; this.vis('talk', false); }
    if (mode === 'ask' && this.ask !== g.ask) this.choose(g.ask); else if (mode !== 'ask' && this.ask) { this.ask = null; this.vis('choice', false); }
    this.vis('failed', mode === 'failed'); if (mode === 'failed') this.text('why', g.chal.why);
    let near = null, arrow = null;
    if (mode === 'walk') {
      const W = g.walk, need = W.items.filter(i => i.k === 'need'), left = g.needed;
      this.objective(W.goal, W.caught > 0 ? 'Spotted! Back to the start' : need.length > 1 || (need.length && left) ? `${need.length - left}/${need.length} done` : '', null, W.stealth ? [{ label: 'Notice', v: W.notice, max: 1, kind: 'heat' }] : []);
      near = W.near;
      const p = !near && view.goalOnScreen();
      if (p && (p.behind || p.x < 0.03 || p.x > 0.97 || p.y < 0.05 || p.y > 0.95)) arrow = p;
    } else if (mode === 'play' && g.chal) {
      const h = g.chal.hud(); this.objective(g.step.goal, h.count, g.chal.progress, h.bars, h.note || this.extra || '');
    } else if (g.walk) this.objective(g.walk.goal);
    else this.objective('');
    this.vis('prompt', near);
    if (near && this.near !== near) { E.prompt.lastChild.textContent = near.label; E.prompt.classList.toggle('see', near.k === 'see'); }
    if (near && E.prompt.firstChild.textContent !== keyA) E.prompt.firstChild.textContent = keyA;
    this.near = near;
    this.vis('arrow', arrow);
    if (arrow) {
      let x = arrow.x - 0.5, y = arrow.y - 0.5; if (arrow.behind) { x = -x; y = Math.abs(y) + 0.3; }
      const k = 0.44 / Math.max(Math.abs(x), Math.abs(y) * 1.25, 1e-3);
      E.arrow.style.transform = `translate(${(0.5 + x * k) * innerWidth}px,${(0.5 + y * k) * innerHeight}px) rotate(${Math.atan2(y * innerHeight, x * innerWidth) + Math.PI / 2}rad)`;
    }
    this.layout(dt);
  }
  layout(dt) {
    if ((this.lt = (this.lt || 0) - dt) > 0) return; this.lt = 0.3;
    if (this.E.hud.dataset.mode !== 'say' || (innerWidth > 700 && innerHeight > 520)) return;
    // on small screens passing notices hang under the top corners while someone speaks
    const under = Math.max(this.E.tl.getBoundingClientRect().bottom, innerHeight > 520 ? this.E.tr.getBoundingClientRect().bottom : 0);
    this.E.hud.style.setProperty('--under', Math.round(clamp(under, 0, innerHeight * 0.3)) + 'px');
  }
}

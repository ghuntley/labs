// The heads-up display. Every word sits at an edge of the screen.
import { T } from '../core/tuning.js';
import { SPEAKERS } from '../story/index.js';
import { colorOf } from '../core/cast.js';
import { NAMES, TRAITS, SIDE } from '../core/case.js';
import { N } from '../core/net.js';
import { clamp, sat, wrap } from '../core/util.js';

const $ = id => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
export const fmt = n => Math.round(n).toLocaleString('en-US');
const FX = { phone: 'on the phone', radio: 'by radio', tv: 'on screen', intercom: 'intercom', echo: 'remembered', inner: 'thinking' };
export const nameOf = l => { const n = SPEAKERS[l.w] || ''; return n && l.fx ? `${n} · ${FX[l.fx]}` : n; };
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class Hud {
  constructor(prefs) {
    this.prefs = prefs; this.root = $('hud'); this.c = {}; this.sel = -1; this.log = []; this.reset(); document.fonts?.addEventListener?.('loadingdone', () => { this.fitKey = ''; });
  }
  $(id) { return this.c[id] ||= $(id); }
  text(id, t) { const e = this.$(id); if (e.textContent !== t) e.textContent = t; }
  vis(id, on) { const e = this.$(id); if (e.hidden === !!on) e.hidden = !on; }
  bar(id, v) { this.$(id).style.setProperty('--v', sat(v).toFixed(3)); }
  cls(id, c, on) { this.$(id).classList.toggle(c, !!on); }
  data(k, v) { v = String(v); if (this.root.dataset[k] !== v) this.root.dataset[k] = v; }
  replay(id, c) { const e = this.$(id); e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }

  reset() {
    for (const id of ['card', 'goal', 'toast', 'compass', 'prompt', 'gauge', 'sub', 'ask', 'skip', 'echob', 'nameb', 'sigb', 'touch', 'linkbox', 'meter']) this.vis(id, false);
    for (const id of ['hint', 'caption', 'pop', 'chap', 'date', 'goaln', 'goalt']) this.text(id, '');
    for (const id of ['todo', 'opts', 'crew', 'compass']) this.$(id).replaceChildren();
    this.text('score', '0'); this.shown = 0; this.timers = {}; this.queue = []; this.key = ''; this.askKey = null; this.line = null; this.crewKey = ''; this.sel = -1; this.fitKey = '';
    for (const k in this.root.dataset) delete this.root.dataset[k];
    this.root.className = ''; document.body.classList.remove('echo');
  }

  // Clears passing controls while the next scene or set piece loads.
  between() {
    this.hint(''); this.say(null); this.ask(null); this.prompt(''); this.goal(''); this.compass(null, 0, []); this.controls(false, false, '', false, []);
    this.vis('skip', false); this.vis('gauge', false); this.data('mode', 'load'); this.data('kind', ''); this.fitKey = '';
  }

  // ------------------------------------------------------------ passing notices
  card(k, t, s = '', sec = 3.5) { this.text('cardk', k); this.text('cardt', t); this.text('cards', s); this.vis('card', false); void this.$('card').offsetWidth; this.cls('card', 'out', false); this.vis('card', true); this.timers.card = sec; }
  hint(html, sec = 6) { this.$('hint').innerHTML = html; this.timers.hint = html ? sec : 0; }
  caption(t) { if (!t || !this.prefs.captions) return; this.text('caption', `[${t}]`); this.timers.caption = 2.5; }
  toast(k, t, kind = '', sec = 4.5) { this.queue.push({ k, t, kind, sec }); if (this.queue.length > 3) this.queue.splice(1, this.queue.length - 3); if (!(this.timers.toast > 0)) this.nextToast(); else this.timers.toast = Math.min(this.timers.toast, 2.2); }
  nextToast() {
    const q = this.queue.shift(); if (!q) { this.vis('toast', false); return; }
    this.vis('toast', false); void this.$('toast').offsetWidth;
    this.text('toastk', q.k); this.text('toastt', q.t); this.$('toast').className = q.kind; this.vis('toast', true);
    this.timers.toast = this.queue.length ? Math.min(q.sec, 2.4) : q.sec;
  }
  pop(t, bad = false) { this.text('pop', t); this.cls('pop', 'bad', bad); this.replay('pop', 'go'); this.timers.pop = 1.6; }
  tick(dt, score) {
    const T = this.timers;
    for (const k in T) {
      if (T[k] <= 0) continue; T[k] -= dt;
      if (k === 'card' && T[k] < 0.5) this.cls('card', 'out', true);
      if (T[k] > 0) continue;
      if (k === 'card') this.vis('card', false); else if (k === 'toast') this.nextToast(); else if (k === 'gauge') this.cls('gauge', 'bad', false); else this.text(k, '');
    }
    score = Math.round(score);
    if (this.shown !== score) {
      if (score > this.shown && !this.rolling) this.replay('score', 'bump');
      this.rolling = true;
      this.shown = score < this.shown ? score : Math.min(score, this.shown + Math.max(1, Math.ceil((score - this.shown) * Math.min(1, dt * 8))));
      this.text('score', fmt(this.shown));
    } else this.rolling = false;
  }

  // ------------------------------------------------------------ words
  say(l, cue = false, mute = false) {
    this.vis('sub', !!l);
    if (!l) { this.line = null; return; }
    if (l !== this.line) {
      this.line = l; const w = this.$('who'); w.textContent = nameOf(l); w.style.color = colorOf(l.w);
      this.text('line', l.t);
      this.log.push(l); if (this.log.length > 60) this.log.shift();
    }
    const c = [l.w === 'n' ? 'narr' : l.fx || '', cue ? 'cue' : '', mute ? 'mute' : ''].join(' ').trim();
    if (this.$('sub').className !== c) this.$('sub').className = c;
  }
  ask(key, { kind = '', who = '', color = '', q = '', opts = [], timer = false } = {}) {
    this.vis('ask', !!key);
    if (key === this.askKey) return false;
    this.askKey = key; this.sel = -1;
    if (!key) { this.$('opts').replaceChildren(); return true; }
    this.$('ask').className = kind; this.text('askw', who); this.$('askw').style.color = color; this.text('askq', q); this.vis('timer', timer);
    this.$('opts').replaceChildren(...opts.map((o, i) => {
      const b = el('button', { type: 'button' }, el('kbd', { textContent: kind === 'sort' ? (i ? '→' : '←') : String(i + 1) }), el('span', { textContent: o.label ?? o }));
      if (o.note) b.append(o.note);
      b.onclick = () => { b.blur(); this.onPick?.(i); }; return b;
    }));
    return true;
  }
  get opts() { return [...this.$('opts').children]; }
  moveSel(d) {
    const o = this.opts; if (!o.length) return;
    let i = this.sel; for (let k = 0; k < o.length; k++) { i = i < 0 ? (d > 0 ? 0 : o.length - 1) : (i + d + o.length) % o.length; if (!o[i].disabled) break; }
    this.sel = i; o.forEach((b, k) => b.classList.toggle('sel', k === i));
  }
  prompt(t, echo = false) { this.vis('prompt', !!t); if (t) { this.text('promptt', t); this.cls('prompt', 'echo', echo); } }
  goal(t, note = '', meter = null, kind = '') {
    this.vis('goal', !!t); if (!t) { this.list('', []); return; }
    this.text('goalt', t); this.text('goaln', note); this.vis('meter', meter !== null);
    if (meter !== null) { this.bar('meter', meter); const c = ('bar ' + kind).trim(); if (this.$('meter').className !== c) this.$('meter').className = c; }
  }
  list(key, rows) {
    if (key === this.key) return; this.key = key;
    this.$('todo').replaceChildren(...rows.map(r => {
      const li = el('li', { className: r.c || '' });
      if (r.go) { const b = el('button', { type: 'button', textContent: r.t }); b.onclick = () => { b.blur(); r.go(); }; li.append(b); }
      else { const s = el('span'); if (r.k) s.append(el('span', { className: 'k', textContent: r.k + ' ' })); s.append(r.t); li.append(s); }
      return li;
    }));
  }
  compass(from, yaw, targets) {
    this.vis('compass', targets.length > 0); const box = this.$('compass');
    while (box.children.length < targets.length) box.append(el('i'));
    while (box.children.length > targets.length) box.lastChild.remove();
    targets.forEach((t, i) => {
      const a = wrap(Math.atan2(t.x - from.x, t.z - from.z) - yaw), u = clamp(-a / 1.6, -1, 1), e = box.children[i];
      e.style.left = (50 + u * 50).toFixed(1) + '%'; const c = (t.c || '') + (Math.abs(a) > 1.6 ? ' far' : ''); if (e.className !== c) e.className = c;
    });
  }
  crew(rows) { const k = JSON.stringify(rows); if (k === this.crewKey) return; this.crewKey = k; this.$('crew').replaceChildren(...rows.map(([t, c]) => { const li = el('li', { textContent: t }); li.style.color = c; return li; })); }

  // touch controls and the side buttons
  controls(touch, pads, act, ready, side) {
    const on = touch && pads; this.vis('touch', on);
    if (on) { this.vis('t-act', !!act); if (act) { this.text('t-act', act); this.cls('t-act', 'ready', ready); this.cls('t-act', 'idle', !ready); } }
    for (const id of ['echob', 'nameb', 'sigb']) this.vis(id, side.includes(id));
    this.root.classList.toggle('pads', on); this.root.classList.toggle('noact', on && !act); this.root.classList.toggle('sided', side.length > 0);
  }

  // On small screens a title card gives way to the objective and carries on as a notice.
  fold(acting) {
    if (!acting || !(this.timers.card > 0.6) || this.$('card').hidden || !matchMedia('(max-width: 700px), (max-height: 520px)').matches) return;
    this.toast(this.$('cardt').textContent, this.$('cards').textContent || this.$('cardk').textContent, '', Math.max(3, this.timers.card)); this.timers.card = 0; this.vis('card', false);
  }

  // Keeps the bottom dock out of the middle of the screen, whatever the text size or the pile of notices.
  fit() {
    const b = this.$('bottom'), key = `${this.line?.t}|${this.askKey ? this.$('askq').textContent + this.$('opts').childElementCount : ''}|${this.$('hint').textContent}|${this.$('caption').textContent}|${this.$('prompt').hidden ? '' : this.$('promptt').textContent}|${this.$('gauge').hidden}|${this.$('skip').hidden}|${this.root.className}|${innerWidth}x${innerHeight}|${this.prefs.textSize}`;
    if (key === this.fitKey) return; this.fitKey = key;
    b.className = '';
    const over = () => { const top = innerHeight * 0.61 + 8; for (const c of b.children) { if (!c.getClientRects().length) continue; const r = c.getBoundingClientRect(); if (r.height && r.top < top && r.left < innerWidth * 0.7 && r.right > innerWidth * 0.3) return true; } return false; };
    for (let i = 1; i <= 4 && over(); i++) b.classList.add('shed' + i);
  }

  // ------------------------------------------------------------ story
  story(g, view, dt, o) {
    const E = g.mode === 'game' ? g.eng : null, m = g.mode;
    this.tick(dt, g.score + (E ? E.score : 0));
    this.data('mode', m); this.data('kind', E ? E.kind : '');
    document.body.classList.toggle('echo', !!g.echo);
    const acting = m === 'explore' || m === 'game'; this.root.classList.toggle('acting', acting); this.fold(acting);
    const mute = l => !this.prefs.subtitles && !!l && o.voiced(l);
    this.vis('skip', m === 'say' || g.closing);
    if (m === 'say') this.say(g.line, false, mute(g.line)); else if (E?.opts) this.say(null); else this.say(acting ? g.cue : null, true, mute(g.cue));

    // questions
    if (m === 'choose') this.ask(g.choice, { kind: 'choice', q: g.choice.ask, opts: g.choice.opts.map(x => x.label) });
    else if (E?.opts && !E.done) {
      if (this.ask(E.q, { kind: E.kind, who: nameOf(E.q), color: colorOf(E.q.w), q: E.q.t, opts: E.opts.map(x => x.label), timer: !!E.limit })) { this.log.push(E.q); this.picked = -1; }
      if (E.limit) this.bar('timer', E.left);
      this.opts.forEach((b, i) => {
        const x = E.opts[i], right = E.solved && x.right, wrong = x.out || (E.solved && !x.right && this.picked === i);
        b.classList.toggle('right', right); b.classList.toggle('wrong', wrong); b.classList.toggle('out', x.out && !E.solved && E.lock <= 0);
        b.classList.toggle('hint', !E.solved && x.right && E.hint && E.kind === 'deduce'); b.disabled = x.out;
      });
    } else this.ask(null);

    // objectives
    let pads = false, act = '', ready = false, side = [], prompt = '', veil = false, marks = [], from = g.p;
    this.vis('gauge', E?.kind === 'hold' && !E.done);
    if (m === 'explore') {
      const need = g.spots.filter(s => s.kind !== 'see'), open = g.targets(), f = g.focus(), v = !f && g.canEcho ? g.veiled() : null;
      const done = need.filter(s => s.done).length;
      this.goal(g.step_.goal, need.length > 1 ? `${done} of ${need.length}` : '');
      const rows = open.filter(s => s.kind !== 'see').slice(0, 4);
      this.list(`x${g.si}.${g.stepI}.${done}.${g.echo}`, rows.map(s => ({ t: s.label, c: s.layer === 'echo' ? 'echo' : '', go: () => g.walkTo(s) })));
      if (f) prompt = f.label; else if (v) { prompt = g.echo ? 'Return to the present' : 'Look into the echo'; veil = true; }
      marks = open.map(s => ({ x: s.x, z: s.z, c: s.layer === 'echo' ? 'echo' : s.kind === 'see' ? 'see' : '' }));
      pads = true; act = 'Use'; ready = !!prompt;
      if (g.canEcho) { side.push('echob'); this.text('echot', g.echo ? 'Present' : 'Echo'); this.cls('echob', 'call', !!v || (!f && rows.length && rows.every(s => !g.visible(s)))); this.cls('echob', 'cool', false); }
      if (o.live) side.push('sigb');
    } else if (E) {
      const st = E.st, tip = E.t < 7 && !E.done ? st.tip || '' : '';
      if (E.opts) { this.goal(st.title, tip || `${Math.min(E.i + 1, st.asks.length)} of ${st.asks.length}`); this.list('', []); }
      else if (E.kind === 'map') {
        this.goal(st.title, tip || `Memory count ${E.count} / ${E.goal}`, E.progress);
        const d = b => Math.hypot(b.x - E.x, b.z - E.z), live = E.bits.filter(b => E.live(b)).sort((a, b) => d(a) - d(b));
        const near = live[0], rows = [...live.filter(b => !b.fake).slice(0, 2), ...live.filter(b => b.fake && d(b) < 7).slice(0, 1)];
        this.list(`m${st.id}.${rows.map(b => b.i).join()}.${near?.i}`, rows.map(b => ({ t: b.label, c: b.fake ? 'bad' : b === near ? 'now' : '', k: b.fake ? 'Intrusion' : '' })));
        pads = !E.done;
      } else if (E.kind === 'run') {
        const left = Math.max(0, Math.round((E.len - E.s) / 10) * 10);
        this.goal(st.title, tip || `${E.cfg.mode === 'line' ? Math.round(E.progress * 100) + '%' : left + ' m to go'} · ${E.picks} gathered${E.cool <= 0 ? ' · boost ready' : ''}`, E.progress); this.list('', []);
        pads = !E.done; act = 'Boost'; ready = E.cool <= 0;
      } else if (E.kind === 'sneak') {
        const note = E.caught > 0 ? 'Rewinding…' : E.alert > 0.05 ? 'You are being watched' : (E.cfg.limit ? `${clock(Math.max(0, E.clock))} left` : tip || 'Stay out of sight');
        this.goal(st.title, note, E.alert > 0.05 ? E.alert : E.progress, E.alert > 0.05 ? 'bad' : 'blue'); this.list('', []);
        pads = !E.done; from = E.p; marks = [{ ...E.goal, c: 'echo' }];
      } else if (E.kind === 'hold') {
        this.goal(st.title, tip, E.progress); this.list('', []);
        this.text('gaugel', E.cfg.label || st.title);
        const z = this.$('zone').style, n = this.$('needle').style, put = (c, w, y) => { z.left = (c - w) * 100 + '%'; z.width = w * 200 + '%'; n.left = y * 100 + '%'; };
        if (E.mode === 'steady') { put(E.zone, E.width, E.y); this.cls('gauge', 'in', E.inside); }
        else if (E.mode === 'force') { put(0.5, E.window, E.phase); this.cls('gauge', 'in', Math.abs(E.phase - 0.5) < E.window); }
        else { put(E.f / 2, E.f / 2, E.f); this.cls('gauge', 'in', E.idle < 0.6); }
      }
    } else this.goal('');
    this.prompt(prompt, veil); this.compass(from, view.yaw, marks);
    this.controls(o.touch, pads, act, ready, side); this.fit();
  }
  event(e, E) {
    switch (e.type) {
      case 'right': this.pop(`+${e.pts}`); break;
      case 'wrong': this.picked = e.i; this.pop(E?.kind === 'sort' ? 'Misremembered' : 'Not that', true); break;
      case 'late': this.pop('Too slow', true); break;
      case 'bit': this.pop(`+${T.ptsBit}`); this.toast('Remembered', e.b.label, '', 2.2); break;
      case 'fake': this.toast('Intrusion', e.b.label, 'bad', 2); break;
      case 'near': this.pop(`Close call +${T.ptsNear}`); break;
      case 'hit': this.pop(`−${T.ptsHit}`, true); break;
      case 'slip': this.cls('gauge', 'bad', true); this.timers.gauge = 0.3; break;
      case 'caught': this.toast(e.late ? 'Out of time' : 'Seen', E?.cfg.loop ? 'Helena rewinds to the save point.' : 'Try the approach again.', 'bad', 2.2); break;
    }
  }

  // ------------------------------------------------------------ the shared case
  kase(c, view, dt, o) {
    this.tick(dt, c.me?.score || 0);
    this.data('mode', 'case'); this.data('kind', c.active ? 'open' : 'over');
    document.body.classList.toggle('echo', c.echo);
    this.root.classList.add('acting'); this.fold(true); this.vis('skip', false); this.vis('gauge', false);
    this.say(o.cue, true, !this.prefs.subtitles && !!o.cue && o.voiced(o.cue));
    const K = c.K; if (!K) { this.goal('Opening the case'); return; }
    const known = c.known, n = known.filter(v => v >= 0).length;
    if (c.active) {
      this.goal(`${SIDE[c.side]}`, `${clock(Math.ceil(c.left))} until the anniversary`, c.left / (N.caseMs / 1000), c.left < 30 ? 'bad' : c.echo ? 'blue' : '');
      this.list('k' + known.join(), TRAITS.map((t, i) => ({ k: t.name, t: known[i] >= 0 ? t.v[known[i]] : '?', c: known[i] >= 0 ? 'now' : '' })));
    } else { this.goal(K.st === 1 ? 'Case closed' : 'The timeline has set', `${NAMES[K.names[K.who]]} used the chair. Next case in ${Math.ceil(c.left)} s`); this.list('', []); }
    if (c.menu && c.active) {
      this.ask(`c${K.r}.${K.out}.${known.join()}`, { kind: 'case', who: 'Who used the chair?', color: '#f0c27a', q: n < 3 ? 'More proof earns more. A wrong name costs twenty seconds.' : 'All three clues point to one person.', opts: K.sus.map((s, i) => {
        const note = el('small'); s.forEach((v, k) => { if (k) note.append(' · '); note.append(el('span', { className: known[k] < 0 ? '' : known[k] === v ? 'y' : 'x', textContent: TRAITS[k].v[v] })); });
        return { label: NAMES[K.names[i]], note };
      }) });
      this.opts.forEach((b, i) => { b.disabled = !!(K.out & (1 << i)); });
    } else this.ask(null);
    const open = c.active && !c.menu, f = open && c.focus();
    this.prompt(f ? `Examine: ${f.label}` : '', c.echo);
    this.compass(c.p, view.yaw, open ? c.targets().map(s => ({ x: s.x, z: s.z, c: c.echo ? 'echo' : '' })) : []);
    const side = [];
    if (c.active) { if (open) side.push('echob'); side.push('nameb'); if (o.live && open) side.push('sigb'); }
    this.text('echot', c.cross > 0 ? `Cross ${Math.ceil(c.cross)}` : 'Cross over'); this.cls('echob', 'cool', c.cross > 0); this.cls('echob', 'call', open && c.cross <= 0 && !c.targets().length && n < 3);
    this.cls('nameb', 'call', n === 3 && !c.menu); const nb = this.$('nameb').lastChild, nt = c.menu ? 'Back' : 'Accuse'; if (nb.textContent !== nt) nb.textContent = nt;
    this.controls(o.touch, open, 'Look', !!f, side); this.fit();
  }
}

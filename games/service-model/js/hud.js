// Everything drawn over the scene while playing.
import { T } from './tuning.js';
import { R } from './rules.js';
import { target, waypoint } from './pilot.js';
import { CHAPTERS, label } from './story/index.js';
import { CLEAR, layoutFor, askShift, paginate, pageAt } from './layout.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const fmt = n => Math.round(n).toLocaleString('en-US');
const set = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const show = (e, on) => { if (e.hidden === !!on) e.hidden = !on; };

// Split `text` so that no page stands taller than `room` pixels inside `el`.
function fitPages(el, text, room, box = el) {
  el.textContent = text;
  const h = box.offsetHeight;
  if (!h || h <= room) return [text];
  let max = Math.max(40, Math.floor(text.length * room / h));
  for (let i = 0; i < 4; i++) {
    const P = paginate(text, max);
    el.textContent = P.reduce((a, b) => (b.length > a.length ? b : a));
    if (box.offsetHeight <= room || max <= 40) return P;
    max = Math.max(40, Math.floor(max * 0.85));
  }
  return paginate(text, max);
}

const HINTS = {
  move: k => [`${k('move')} to walk`, 'Left thumb to walk, drag on the right to look'],
  look: k => ['Drag to look around', 'Drag on the right side to look around'],
  scan: k => [`${k('scan')} to scan for records and the way ahead`, 'Tap Scan to find records and the way ahead'],
  chore: k => [`Press ${k('use')} when the needle is in the band`, 'Tap Use when the needle is in the band'],
  dodge: k => [`${k('dodge')} to sidestep danger · ${k('scan')} stuns pursuers`, 'Tap Dodge to sidestep · Scan stuns pursuers'],
  drive: k => [`${k('move')} to steer and set the pace`, 'Steer with the left thumb'],
  lost: k => [`Follow the golden trail · ${k('scan')} scans the area`, 'Follow the golden trail · tap Scan for help'],
  job: () => ['Green rings mark optional odd jobs for the rota', 'Green rings mark optional odd jobs for the rota'],
};
const CAPTIONS = { boom: 'Explosion', alarm: 'Alarm', phone: 'Telephone ringing', bell: 'Doorbell', horn: 'Horn blaring', crush: 'Machinery crushing', smash: 'Smashing', glitch: 'Electronic glitch', static: 'Static', rattle: 'Porcelain rattling', zap: 'Electric discharge', thud: 'Heavy thud', door: 'Door', hatch: 'Hatch grinding', buzz: 'Buzzer', fanfare: 'Fanfare', reboot: 'Systems rebooting' };

export class Hud {
  constructor(input, prefs) {
    this.input = input; this.prefs = prefs;
    for (const id of ['hud', 'tl', 'tc', 'rt', 'tr', 'bot', 'notes', 'goaldist', 'marks', 'goal', 'goaltext', 'goalprog', 'vitals', 'hplag', 'hpfill', 'hptext', 'score', 'recs', 'rota', 'net', 'rotapct', 'rotafill', 'roster', 'feed', 'points', 'banner', 'hint', 'caption', 'prompt', 'chore', 'chorelabel', 'chorewin', 'choreperf', 'choreneedle', 'chorepips', 'choreres', 'chorebar', 'resist', 'resistlabel', 'resistfill', 'resisthint', 'recpanel', 'sub', 'who', 'line', 'skip', 'ask', 'askq', 'askseq', 'opts', 'card', 'down', 'touch', 't-use']) this[id] = $(id);
    this.marksBy = new Map(); this.seen = new Set(prefs.seen || []);
    const press = a => e => { e.preventDefault(); if (input.enabled) input.pressed.add(a); };
    this.prompt.onclick = press('use'); this.sub.onclick = press('use'); this.card.onclick = press('use'); this.skip.onclick = press('skip');
    for (const id of ['chore', 'resist']) this[id].addEventListener('pointerdown', press('use'));
    $('recclose').onclick = () => this.closeRec(true);
    this.arrange();
    this.reset();
  }
  reset() {
    this.feed.replaceChildren(); this.points.replaceChildren(); this.marks.replaceChildren(); this.marksBy.clear();
    for (const id of ['sub', 'ask', 'card', 'down', 'chore', 'resist', 'recpanel', 'prompt', 'hint', 'skip', 'vitals']) this[id].hidden = true;
    this.caption.textContent = ''; this.banner.hidden = true; this.goaldist.textContent = ''; this.fitSig = ''; this.recPages = null; this.rec = null;
    this.shown = 0; this.lag = 1; this.lagT = 0; this.lastGoal = ''; this.cur = null; this.askRef = null; this.hintT = 0; this.recT = 0; this.capT = 0; this.rosterT = 0; this.wpT = 0; this.wp = null; this.sel = 0; this.log = []; this.tasks = []; this.hintQ = []; this.choreRef = null;
    this.hud.className = ''; this.touch.className = ''; this.sig = '';
    for (const k in this.hud.dataset) delete this.hud.dataset[k];
  }

  // ------------------------------------------------------------ arrangement
  // Landscape keeps two side columns and a lower dock. Portrait gathers passing
  // words under the task, above the thumbs.
  arrange() {
    const w = innerWidth, h = innerHeight, L = layoutFor(w, h), touch = this.input.device === 'touch', up = touch && L.lay === 'tall' && w < 700, key = `${L.lay}${L.short}${touch}${up}`;
    this.L = L; this.vw = w; this.vh = h; this.fitSig = ''; this.cur = null; this.askSig = '';
    if (key === this.arranged) return; this.arranged = key;
    const b = document.body; b.dataset.lay = L.lay; b.toggleAttribute('data-short', L.short); b.toggleAttribute('data-up', up);
    const tall = L.lay === 'tall'; this.up = up;
    if (tall) { this.tr.insertBefore(this.rota, $('logbtn')); this.rt.append(this.roster); this.tl.append(this.banner, this.notes); }
    else { this.rota.append(this.roster); this.rt.append(this.rota, this.notes); this.tc.append(this.banner); }
    if (touch) this.tl.append(this.prompt); else this.bot.append(this.prompt);
    this.dock(true);
  }
  dock(bark) {
    const home = this.up && bark ? this.tl : this.bot;
    if (this.sub.parentNode !== home) home.insertBefore(this.sub, home === this.tl ? null : this.chore);
    const cap = this.up ? this.tl : this.bot;
    if (this.caption.parentNode !== cap) { if (cap === this.tl) cap.append(this.caption); else cap.prepend(this.caption); }
  }

  // ------------------------------------------------------------ messages
  get few() { return this.L.short || this.vw < 600; }
  toast(text, cls = '') { const d = el('div', cls, text); this.feed.append(d); while (this.feed.children.length > (this.few ? 2 : 3)) this.feed.firstChild.remove(); setTimeout(() => d.remove(), 4600); this.fitSig = ''; }
  pts(n, why) { const d = el('div'); d.append(el('b', '', '+' + n), why); this.points.append(d); while (this.points.children.length > (this.few ? 1 : 2)) this.points.firstChild.remove(); setTimeout(() => d.remove(), 1900); this.fitSig = ''; }
  announce(small, big) { const b = this.banner; b.firstChild.textContent = small; b.lastChild.textContent = big; b.hidden = true; void b.offsetWidth; b.hidden = false; this.fitSig = ''; clearTimeout(this.bannerT); this.bannerT = setTimeout(() => { b.hidden = true; }, 3300); }
  cap(text) { if (!this.prefs.captions || !text) return; this.caption.textContent = `[${text}]`; this.capT = 2.5; }
  key(a) { return `<kbd>${this.input.label(a)}</kbd>`; }
  teach(k) {
    if (!this.prefs.hints || !HINTS[k] || (this.seen.has(k) && k !== 'lost')) return;
    if (this.hintT > 0 && this.hintK !== k) { if (!this.hintQ.includes(k)) this.hintQ.push(k); return; }
    this.seen.add(k); this.onSeen?.(k);
    const h = HINTS[k](a => this.key(a)); this.hint.innerHTML = this.input.device === 'touch' ? h[1] : h[0];
    this.hint.hidden = false; this.hintT = 6; this.hintK = k; this.fitSig = '';
  }
  openRec(e, dur) { this.recpanel.querySelector('b').textContent = e.title; this.recpanel.querySelector('p').textContent = e.text; this.recpanel.hidden = false; this.recT = Math.max(dur + 1.5, 5 + e.text.length * 0.05); this.rec = { text: e.text, span: dur || this.recT - 1, t: 0, page: -1 }; this.recPages = null; this.fitSig = ''; }
  closeRec(user) { if (!this.rec) return; this.recpanel.hidden = true; this.recT = 0; this.rec = null; this.onRecClose?.(user); }

  handle(g, events) {
    for (const e of events) switch (e.type) {
      case 'points': this.pts(e.n, e.why); break;
      case 'toast': this.toast(e.text); break;
      case 'hint': if (e.k !== 'resist') this.teach(e.k); break;
      case 'task': this.tasks.push(e.text); if (this.tasks.length === 2) this.teach('look'); if (this.tasks.length === 3) this.teach('scan'); if (this.tasks.length === 5 && g.jobs.length) this.teach('job'); break;
      case 'line': case 'bark': this.log.push({ name: e.sp.name, col: e.sp.col, text: e.text }); if (this.log.length > 60) this.log.shift(); break;
      case 'ask': if (e.key) this.log.push({ name: e.sp.name, col: e.sp.col, text: g.ask?.q || '' }); break;
      case 'scan': this.toast(e.n ? `${e.n} pursuer${e.n > 1 ? 's' : ''} stunned` : e.found ? `${e.found} record${e.found > 1 ? 's' : ''} detected nearby` : 'No records nearby', 'note'); break;
      case 'wrong': { const b = this.opts.children[e.n]; if (b) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); } break; }
      case 'hit': case 'miss': if (e.type === 'miss') { this.chore.classList.remove('miss'); void this.chore.offsetWidth; this.chore.classList.add('miss'); } break;
      case 'sfx': this.cap(CAPTIONS[e.k]); break;
      case 'warn': this.cap(e.k === 'melee' ? 'Attack incoming' : 'Incoming'); break;
      case 'fail': this.down.querySelector('p').textContent = e.why; break;
      case 'warp': this.wpT = 0; break;
    }
  }

  // ------------------------------------------------------------ choices
  buildAsk(A) {
    this.askRef = A; this.sel = Math.max(0, A.opts.findIndex(o => !o.out));
    const b = this.askq.firstChild; b.textContent = A.sp.name; this.askq.style.setProperty('--c', A.sp.col || ''); this.askq.lastChild.textContent = A.q;
    this.opts.replaceChildren(...A.opts.map((o, i) => {
      const x = el('button'); x.append(el('kbd', '', String(i + 1)), el('span', '', o.text)); x.dataset.i = i;
      x.onclick = () => { this.input.pick = i; };
      x.onpointerenter = e => { if (e.pointerType === 'mouse' && !o.out) { this.sel = i; this.paintAsk(); } };
      return x;
    }));
    this.askSig = '';
  }
  paintAsk() {
    const A = this.askRef; if (!A) return;
    if (A.opts[this.sel]?.out) this.sel = Math.max(0, A.opts.findIndex(o => !o.out));
    A.opts.forEach((o, i) => { const b = this.opts.children[i]; b.disabled = o.out; b.hidden = !!(o.out && o.right); b.classList.toggle('sel', i === this.sel && this.input.device !== 'touch'); });
    if (A.seq) this.askseq.replaceChildren(...A.seq.map(t => el('li', '', t))); else this.askseq.replaceChildren();
    // tighten the type before anything has to scroll
    this.ask.style.setProperty('--fit', 1);
    for (let k = 0.94; k > 0.78 && this.opts.scrollHeight > this.opts.clientHeight + 2; k -= 0.06) this.ask.style.setProperty('--fit', k.toFixed(2));
  }
  nav(a) {
    const A = this.askRef; if (!A || this.ask.hidden) return;
    if (a === 'choose') { this.input.pick = this.sel; return; }
    const n = A.opts.length, d = a === 'next' ? 1 : -1;
    for (let i = 1; i <= n; i++) { const j = (this.sel + d * i + n * 2) % n; if (!A.opts[j].out) { this.sel = j; break; } }
    this.paintAsk(); this.opts.children[this.sel]?.scrollIntoView({ block: 'nearest' });
  }

  // ------------------------------------------------------------ frame
  mark(id, cls) { let m = this.marksBy.get(id); if (!m) { m = el('div', 'mark ' + cls); m.append(el('i')); this.marks.append(m); this.marksBy.set(id, m); } m.used = true; return m; }
  place(m, view, x, y, z, edge) {
    let [sx, sy, w] = view.project(x, y, z); const W = view.cw, H = view.ch, pad = 36, top = Math.min(190, H * 0.3), bot = Math.min(130, H * 0.22);
    const off = w <= 0 || sx < pad || sx > W - pad || sy < top || sy > H - bot;
    if (off) {
      if (!edge) { m.style.display = 'none'; return; }
      let dx = sx - W / 2, dy = sy - H / 2; if (w <= 0) { dx = -dx; dy = Math.abs(dy) + H; }
      const cy = (top + H - bot) / 2, hh = (H - bot - top) / 2; if (w > 0) dy = sy - cy;
      const k = Math.min((W / 2 - pad) / (Math.abs(dx) || 1e-6), hh / (Math.abs(dy) || 1e-6));
      sx = W / 2 + dx * k; sy = cy + dy * k; m.firstChild.style.transform = `rotate(${Math.atan2(dy, dx) + Math.PI / 4}rad)`;
    } else m.firstChild.style.transform = '';
    m.classList.toggle('edge', off); m.style.display = '';
    m.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`;
  }

  // Make room in the docks: passing words are paged and lesser notices give way.
  fit(L, timed) {
    const H = this.vh, tall = this.L.lay === 'tall', touch = this.input.device === 'touch';
    const limit = H * CLEAR.y0, floor = H * CLEAR.y1;
    if (tall) { this.hint.classList.remove('shed'); this.notes.classList.remove('shed'); this.banner.classList.remove('shed'); }
    const room = () => { const box = this.sub.getBoundingClientRect(); return Math.max(56, this.sub.parentNode === this.tl ? Math.min(H * 0.2, limit - box.top) : Math.min(H * 0.3, box.bottom - floor)); };
    if (L && (this.paged !== L || this.sub.offsetHeight > room() + 1)) {
      this.paged = L; this.sub.style.setProperty('--fit', 1);
      this.line.textContent = L.text; this.pages = [L.text]; this.page = -1;
      const R = room(), squeeze = lo => { for (let k = 0.94; k > lo && this.sub.offsetHeight > R; k -= 0.06) this.sub.style.setProperty('--fit', k.toFixed(2)); };
      if (this.sub.offsetHeight > R) {
        squeeze(timed ? 0.86 : 0.7);
        if (timed && this.sub.offsetHeight > R) this.pages = fitPages(this.line, L.text, R, this.sub);
      }
      if (this.up) this.touch.style.setProperty('--subh', Math.min(this.sub.offsetHeight, R) + 'px');
    }
    if (this.rec && !this.recpanel.hidden && !this.recPages) {
      const p = this.recpanel.querySelector('p'); p.textContent = '';
      const below = this.recpanel.getBoundingClientRect().bottom + 14;
      const room = Math.max(44, (tall ? limit : H * (touch ? 0.6 : 0.72)) - below);
      this.recPages = fitPages(p, this.rec.text, room); this.rec.page = -1;
    }
    this.shed(limit);
  }
  shed(limit) {
    if (this.L.lay !== 'tall') return;
    // in portrait the upper dock is one column; shed what would reach the middle
    const over = () => this.tl.getBoundingClientRect().bottom > limit;
    for (const e of [this.notes, this.banner, this.hint]) if (over() && !(e === this.hint && this.choreRef)) e.classList.add('shed');
  }

  update(g, view, rota, dt) {
    const S = g.S, s = S?.s, p = g.p, talk = !!g.dlg, ask = !!g.ask, cine = !!(g.shot || g.card);
    const resist = s?.t === 'resist' && S.phase === 'main', busy = !!(g.chore || resist);
    if (innerWidth !== this.vw || innerHeight !== this.vh || this.input.device !== this.dev || this.prefs.scale !== this.scale) { this.dev = this.input.device; this.scale = this.prefs.scale; this.arrange(); this.recPages = null; }
    const reading = !talk && !ask && (this.recT > 0 || (!!g.barks[0] && !g.card));
    const cls = (this.few ? 'tight ' : '') + (reading ? 'reading ' : '') + (reading && this.recT > 0 ? 'filed ' : '') + (talk || ask ? 'talk ' : '') + (ask ? 'asking ' : '') + (cine ? 'cine ' : '') + (busy ? 'busy ' : '') + (g.down ? 'fallen ' : '') + (this.prefs.subs ? '' : 'nosubs');
    if (this.hud.className !== cls) this.hud.className = cls;
    view.shift = ask ? askShift(this.L) : null;
    const tcls = ask || cine || g.down ? 'talk ask' : talk ? 'talk' : busy ? 'busy' : ''; if (this.touch.className !== tcls) this.touch.className = tcls;

    // objective
    const goal = g.goalText;
    if (goal !== this.lastGoal) {
      this.lastGoal = goal; this.goal.classList.toggle('empty', !goal);
      if (goal) { this.goaltext.textContent = goal; this.goal.firstChild.firstChild.textContent = S?.foes && s.t !== 'ride' ? 'Danger' : 'Current task'; this.goal.classList.toggle('danger', !!S?.foes && s.t !== 'ride'); this.goal.classList.remove('new'); void this.goal.offsetWidth; this.goal.classList.add('new'); }
      this.wpT = 0;
    }
    set(this.goalprog, S?.out ? 'Return to the marked area' : g.progress);

    // vitals and score
    const hp = p.hp / T.maxHp, vit = hp < 0.999 || (!!S?.foes && s.t !== 'ride');
    show(this.vitals, vit);
    if (vit) {
      if (hp < (this.hp ?? 1)) this.lagT = T.hpLagS; this.hp = hp;
      if ((this.lagT -= dt) < 0) this.lag = Math.max(hp, this.lag - dt * 1.5); if (hp > this.lag) this.lag = hp;
      this.hpfill.style.transform = `scaleX(${hp})`; this.hplag.style.transform = `scaleX(${this.lag})`; set(this.hptext, String(Math.ceil(p.hp))); this.vitals.classList.toggle('low', hp < 0.35);
    }
    this.shown = Math.abs(g.score - this.shown) < 1 ? g.score : this.shown + (g.score - this.shown) * Math.min(1, dt * 8) + 0.5;
    set(this.score, fmt(Math.min(this.shown, g.score)));
    set(this.recs, `◆ ${g.records.filter(r => r.got).length}/${g.records.length} records`);

    // prompt
    const near = !g.busy && g.near;
    show(this.prompt, near);
    if (near) {
      set(this.prompt.children[0], this.input.label('use')); set(this.prompt.children[1], near.verb);
      set(this.prompt.children[2], near.label && near.label !== near.verb && near.label !== goal ? near.label : '');
      if (this.prompt.dataset.k !== near.kind) this.prompt.dataset.k = near.kind;
      this.prompt.classList.toggle('bare', !this.prompt.children[2].textContent);
    }
    const verb = talk ? 'Next' : g.chore ? 'Work' : resist ? 'Push' : near ? near.verb.split(' ')[0] : 'Use';
    set(this['t-use'].firstChild, verb); this['t-use'].classList.toggle('live', !!(near || g.chore || resist || talk));

    // chore and resist
    const C = g.chore; show(this.chore, C); if (!C) this.choreRef = null;
    if (C) {
      if (this.choreRef !== C) { this.choreRef = C; this.chorelabel.textContent = C.label; this.chorepips.replaceChildren(...Array.from({ length: C.n }, () => el('i'))); this.chore.classList.remove('miss'); }
      this.chorewin.style.left = (C.c - C.w / 2) * 100 + '%'; this.chorewin.style.width = C.w * 100 + '%';
      this.choreperf.style.left = (0.5 - C.pw / C.w / 2) * 100 + '%'; this.choreperf.style.width = C.pw / C.w * 100 + '%';
      this.choreneedle.style.left = C.pos * 100 + '%';
      [...this.chorepips.children].forEach((d, i) => d.classList.toggle('on', i < C.i));
      const r = C.resT > 0 ? C.res : ''; set(this.choreres, r === 'perfect' ? 'Impeccable' : r === 'good' ? 'Adequate' : r === 'miss' ? 'Clumsy' : ''); this.choreres.className = r; this.chore.classList.toggle('said', !!r);
    }
    show(this.resist, resist);
    if (resist) { set(this.resistlabel, s.text); this.resistfill.style.transform = `scaleX(${S.v})`; set(this.resisthint, `${g.o.holdAssist ? 'Hold' : 'Tap repeatedly'} ${this.input.device === 'touch' ? 'Push' : this.input.label('use')}`); }

    // subtitles
    const D = g.dlg, B = !D && !ask && !g.card ? g.barks[0] : null, L = D ? (D.line.beat ? null : D.line) : B;
    show(this.sub, L); show(this.skip, D && D.list.length > 1); if (D?.line.beat && this.cur !== D.line) { set(this.skip.lastChild, this.input.label('skip')); }
    if (L) {
      if (this.cur !== L) {
        this.cur = L; this.paged = null; this.dock(!D); this.who.textContent = L.sp.name; this.sub.style.setProperty('--c', L.sp.col || ''); this.sub.dataset.k = L.sp.kind;
        this.sub.classList.toggle('bark', !D); this.sub.classList.toggle('voiced', !!(D ? D.v : B.v));
        set(this.skip.lastChild, this.input.label('skip'));
      }
    } else this.cur = null;

    // timers
    const recOn = this.recT > 0 && !talk && !ask && !cine;
    if (this.recT > 0) { show(this.recpanel, recOn); if (!talk && !ask) { this.rec.t += dt; if ((this.recT -= dt) <= 0) this.closeRec(false); } }
    const fitSig = [cls, this.cur ? this.cur.text : '', this.recpanel.hidden, this.hint.hidden, this.vitals.hidden, this.banner.hidden, goal, !!g.progress, !!this.caption.textContent, !!C, !!this.prompt.hidden].join('|');
    if (fitSig !== this.fitSig) { this.fitSig = fitSig; this.fit(L, !D || !!D.v || !!g.autoText); }
    if (L) {
      const i = pageAt(this.pages, D ? D.t / (D.v || D.dur) : 1 - B.t / B.dur), text = this.pages[i];
      if (i !== this.page) { this.page = i; this.a = document.createTextNode(''); this.b = el('span', 'rest', text); this.line.replaceChildren(this.a, this.b); this.nch = -1; }
      const n = !D || D.v || g.o.quick || this.pages.length > 1 ? text.length : Math.min(text.length, Math.floor(D.t * T.charsPerS));
      if (n !== this.nch) { this.nch = n; this.a.data = text.slice(0, n); this.b.textContent = text.slice(n); }
      this.sub.classList.toggle('ready', !!D && (D.v ? D.t > D.v : n >= text.length));
    }
    if (recOn && this.recPages) { const i = pageAt(this.recPages, this.rec.t / this.rec.span); if (i !== this.rec.page) { this.rec.page = i; this.recpanel.querySelector('p').textContent = this.recPages[i]; } }

    // choices
    show(this.ask, ask);
    if (ask) { if (this.askRef !== g.ask) this.buildAsk(g.ask); const sig = g.ask.tries + ':' + g.ask.order; if (sig !== this.askSig) { this.askSig = sig; this.paintAsk(); } }

    show(this.card, g.card);
    if (g.card && this.cardRef !== g.card) { this.cardRef = g.card; const [k, ...t] = g.card.sub ? g.card.sub.split(' · ') : []; this.card.firstChild.textContent = g.card.sub ? (t.length ? `${g.card.title} — ${k}` : g.card.title) : ''; this.card.lastChild.textContent = g.card.sub ? (t.length ? t.join(' · ') : g.card.sub) : g.card.title; }
    show(this.down, g.down);

    // timers
    if (this.hintT > 0 && !talk && !ask && !cine && !this.hint.classList.contains('shed')) { this.hintT -= dt; if (this.hintT <= 0) { this.hint.hidden = true; const k = this.hintQ.shift(); if (k) this.teach(k); } }
    if (this.capT > 0 && (this.capT -= dt) <= 0) this.caption.textContent = '';

    // world markers
    for (const m of this.marksBy.values()) m.used = false;
    let far = '';
    if (view.C && !g.locked && !this.noMarks) {
      const t = target(g);
      if (t && !p.ride && !(S.zone && !S.out)) {
        this.wpT -= dt;
        if (this.wpT <= 0 || this.wpFor !== t) { this.wpT = 0.5; this.wpFor = t; this.wp = waypoint(g, t.x, t.z); }
        const w = this.wp.door ? this.wp : t, d = Math.hypot(w.x - p.x, w.z - p.z);
        if (d > 3.5 || this.wp.door) {
          const m = this.mark('goal', ''); m.classList.toggle('door', !!this.wp.door);
          far = (this.wp.door ? this.wp.door.label + ' · ' : '') + Math.round(d) + ' m';
          this.place(m, view, w.x, (w.y ?? p.y) + (t.actor && !this.wp.door ? t.actor.h + 1.1 : 2.1), w.z, true);
        }
      }
      // pursuers gathering themselves out of sight
      for (const a of S?.foes || []) if (a.foe.st === 'wind' || S.lunger === a) { const m = this.mark(a.id, 'foe'); this.place(m, view, a.x, a.y + 1.2, a.z, true); if (!m.classList.contains('edge')) m.style.display = 'none'; }
      for (const [id, q] of g.peers) {
        const d = Math.hypot(q.x - p.x, q.z - p.z); if (d > 40) continue;
        const m = this.mark('p' + id, 'peer'); if (!m.tag) { m.tag = 1; m.style.setProperty('--c', q.col); }
        m.classList.toggle('say', q.sayT > 0);
        this.place(m, view, q.x, q.y + 2.2, q.z, false);
      }
    }
    for (const [id, m] of this.marksBy) if (!m.used) { m.remove(); this.marksBy.delete(id); }
    set(this.goaldist, far);

    // a plain summary of the state for automated checks
    const mode = g.done ? 'done' : g.down ? 'down' : ask ? 'ask' : talk ? (D.line.beat ? 'beat' : 'talk') : cine ? 'cine' : C ? 'chore' : 'free';
    const sig = [g.idx, g.si, g.score, Math.ceil(p.hp), mode, g.found, g.stats.tasks].join();
    if (sig !== this.sig) {
      this.sig = sig;
      Object.assign(this.hud.dataset, { ch: g.idx, step: g.si, steps: g.ch.steps.length, score: g.score, hp: Math.ceil(p.hp), mode, recs: g.records.filter(r => r.got).length, tasks: g.stats.tasks });
    }

    // rota
    if (rota && (this.rosterT -= dt) <= 0) { this.rosterT = 0.4; this.paintRota(g, rota); }
  }
  paintRota(g, rota) {
    const others = rota.others, st = rota.status, com = rota.commend;
    set(this.net, st === 'live' ? (others.length ? `Live rota · ${others.length + 1}` : 'Live rota · alone') : st === 'connecting' ? 'Joining rota' : st === 'retrying' ? 'Reconnecting' : 'Household staff');
    this.net.dataset.s = st; this.rota.dataset.aid = rota.w.aid; this.rota.dataset.n = others.length;
    const left = com ? Math.ceil((rota.w.until - rota.now()) / 1000) : 0;
    set(this.rotapct, com ? `×1.5 · ${left}s` : `Aid ${rota.w.aid}%`);
    this.rotafill.style.transform = `scaleX(${com ? left * 1000 / R.commendMs : rota.w.aid / R.aidMax})`; this.rota.classList.toggle('commend', com);
    const says = q => q.sayT > 0 && q.here && !(q.ai && this.few);
    const sig = others.map(q => q.seat + ':' + q.c + (says(q) ? q.say : '')).join() + g.idx;
    if (sig === this.rotaSig) return; this.rotaSig = sig;
    this.roster.replaceChildren(...others.map(q => {
      const li = el('li'), n = el('span', '', q.name); n.style.setProperty('--c', q.col); li.append(n);
      if (q.c === g.idx) { if (says(q)) { li.append(el('em', '', q.say)); li.className = 'on'; } else li.append(el('small', '', 'here')); }
      else { li.className = 'on'; const b = el('button', '', 'Join ' + label(CHAPTERS[q.c]).replace('Chapter ', 'ch. ')); b.title = CHAPTERS[q.c].title; b.onclick = () => this.onJoin?.(q); li.append(b); }
      return li;
    }));
  }
}

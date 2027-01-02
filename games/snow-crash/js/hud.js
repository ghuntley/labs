// Everything drawn over the scene: objective, meters, subtitles, dialogue, puzzles.
import { rng } from '../core/util.js';

const $ = id => document.getElementById(id);
export const fmt = n => Math.round(n).toLocaleString('en-US');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const setText = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const setVar = (e, v) => { const s = Math.max(0, Math.min(1, v || 0)).toFixed(3); if (e._v !== s) { e._v = s; e.style.setProperty('--v', s); } };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const clockText = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const NEON = ['#ff2a6a', '#20d0ff', '#ffa020', '#9040ff', '#30ff90', '#ff4020', '#4060ff'];

const MEMO = [
  ['§1 Purpose', 'This memorandum establishes interim procedures governing the procurement, storage and equitable distribution of Bathroom Tissue Distribution Units (BTDUs) among participating workstations, pending final guidance from the Facilities Working Group.'],
  ['§2 Pooling', 'Employees may, at their discretion, contribute personal BTDUs to a common depot. Contributions are voluntary. Non-contribution will be noted for statistical purposes only, and statistics will be reviewed.'],
  ['§3 Withdrawals', 'Withdrawals from a depot shall be logged by the withdrawing employee. Supervisors are encouraged to monitor aggregate consumption and to report anomalous patterns through the usual channels.'],
  ['§4 Compliance', 'Questions regarding this memorandum should be directed in writing to the originating office. The originating office has been reorganized. Please retain this memorandum for your records.'],
];

let clay = null;
function clayArt() {
  if (clay) return clay;
  const c = document.createElement('canvas'); c.width = c.height = 360; const x = c.getContext('2d'), R = rng(7);
  x.fillStyle = '#b48a58'; x.fillRect(0, 0, 360, 360);
  for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(${R() < 0.5 ? '60,30,10' : '255,230,190'},${R() * 0.12})`; x.fillRect(R() * 360, R() * 360, 3, 3); }
  x.strokeStyle = '#5a3a1c'; x.lineWidth = 5; x.strokeRect(14, 14, 332, 332);
  // a sun disc over flowing water, then rows of wedges
  x.fillStyle = '#6a4420'; x.beginPath(); x.arc(110, 105, 46, 0, 7); x.fill();
  x.lineWidth = 6; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; x.beginPath(); x.moveTo(110 + Math.cos(a) * 56, 105 + Math.sin(a) * 56); x.lineTo(110 + Math.cos(a) * 78, 105 + Math.sin(a) * 78); x.stroke(); }
  for (let r = 0; r < 4; r++) { x.beginPath(); for (let i = 0; i <= 140; i += 10) x.lineTo(195 + i, 60 + r * 30 + Math.sin(i / 14) * 8); x.stroke(); }
  x.fillStyle = '#4a2c12';
  for (let r = 0; r < 5; r++) { x.fillRect(24, 222 + r * 26, 312, 2); for (let i = 30; i < 325; i += 12 + R() * 14) { const y = 204 + r * 26; x.beginPath(); x.moveTo(i, y); x.lineTo(i + 9, y); x.lineTo(i + 3, y + 14); x.fill(); } }
  x.strokeStyle = '#7a2a14'; x.lineWidth = 7; x.beginPath(); x.moveTo(20, 340); x.bezierCurveTo(200, 300, 160, 120, 340, 20); x.stroke();
  return clay = c.toDataURL();
}

export class Hud {
  constructor(view, input) {
    this.view = view; this.input = input; this.root = $('hud'); this.subs = true; this.marks = []; this.meters = [];
    this.P = {};
    // Docks that stack on one another need each other's size.
    if (window.ResizeObserver) {
      const put = (k, v) => this.root.style.setProperty(k, Math.round(v) + 'px');
      const watch = { dtl: ['--tlh', r => r.bottom], dtr: ['--trh', r => r.bottom] };
      const ro = new ResizeObserver(es => { for (const e of es) { const [k, f] = watch[e.target.id]; put(k, f(e.target.getBoundingClientRect())); } });
      for (const id in watch) ro.observe($(id));
    }
    this.tall = matchMedia('(max-aspect-ratio: 1/1)');
    this.tall.addEventListener?.('change', () => this.arrange());
    $('line').addEventListener('click', () => { if (input.enabled) { input.down('a', 'ui'); input.up('ui'); } });
    this.reset();
  }
  reset(g = null, base = 0) {
    this.g = g; this.base = base; this.shown = base; this.queue = []; this.subT = 0; this.cardT = 0; this.cardQ = []; this.warnT = 0; this.banT = 0; this.hintT = 0; this.nextHint = null; this.typed = 0; this.full = ''; this.chKey = ''; this.verbKey = ''; this.pz = null; this.rosKey = '';
    for (const id of ['sub', 'card', 'warn', 'banner']) $(id).classList.remove('on');
    for (const id of ['feed', 'meters', 'marks', 'choices', 'pbody', 'roster']) $(id).replaceChildren();
    for (const id of ['prompt', 'hint', 'keys', 'info', 'pmsg']) $(id).textContent = '';
    this.marks = []; this.meters = []; this.promptKey = '';
    $('debrief').hidden = true; this.root.classList.remove('over', 'coda'); $('skip').textContent = 'Skip scene'; $('line').classList.remove('voiced');
    const talk = !!g?.manualLines;
    $('talk').hidden = !talk; $('puzzle').hidden = g?.mode !== 'puzzle'; $('reticle').hidden = g?.mode !== 'shoot';
    $('clock').hidden = $('boss').hidden = true; $('line').hidden = false;
    this.root.classList.toggle('talking', talk); this.root.classList.toggle('puzzling', g?.mode === 'puzzle'); this.root.classList.toggle('racing', !!g?.series);
    this.arrange();
    $('chargebox').hidden = !g || !!g.series; $('score').textContent = fmt(base);
    for (const k in this.root.dataset) delete this.root.dataset[k];
    if (g) {
      Object.assign(this.root.dataset, { mode: g.mode, ch: g.ch, beat: g.bi, state: g.state, hp: 100, score: Math.round(base) });
      if (g.mode === 'puzzle') this.buildPuzzle(g);
      if (talk && g.cur) this.line(g.cur);
    }
  }
  // Meters, hints and prompts move between docks to suit the screen and the controls.
  arrange() {
    const tall = this.tall.matches, touch = this.input.device === 'touch', pz = this.g?.mode === 'puzzle', talk = this.root.classList.contains('talking');
    const key = [tall, touch, pz, talk].join(); if (key === this.arranged) return; this.arranged = key;
    const up = touch || pz || tall;
    $(up ? 'dtl' : 'dbl').append($('meters'));
    // With thumbs in the lower corners, hints move up beside the objective.
    if (tall || touch || talk) $('dtl').append($('hint')); else $('dbl').prepend($('hint'));
    const caps = tall && pz ? 'dtc' : 'dbc';
    $(caps).append($('card'), $('sub'));
    if (tall && !pz) $('dbc').prepend($('feed'));
    if (talk) $('talk').prepend($('prompt')); else if (tall) $('dbc').prepend($('prompt')); else $('dbr').insertBefore($('prompt'), $('keys'));
    if (tall) { $('dtr').append($('roster')); if (pz) $('dtc').append($('feed')); $('dtl').prepend($('banner')); }
    else { $('tr').append($('roster')); $('dtr').append($('feed')); $('tc').after($('banner')); }
  }
  header(chap, goal) { setText($('chap'), chap); setText($('objective'), goal); }
  banner(kicker, title, sub = '', dur = 3) { $('bkicker').textContent = kicker; $('btitle').textContent = title; $('bsub').textContent = sub; $('banner').classList.add('on'); this.banT = dur; }
  warn(t, dur = 1.6) { $('warn').textContent = t; $('warn').classList.add('on'); this.warnT = dur; }
  hint(html, dur = 6) { if (this.banT > 0) { this.nextHint = [html, dur]; return; } $('hint').innerHTML = html; this.hintT = dur; }
  feed(label, n) {
    const f = $('feed'), d = el('div', '', label); if (n) d.append(el('em', '', '+' + fmt(n)));
    f.append(d); while (f.children.length > 4) f.firstChild.remove();
    d.addEventListener('animationend', () => d.remove()); d._t = 1.6;
  }

  handle(e) {
    const g = this.g;
    switch (e.type) {
      case 'score': if (e.label) this.feed(e.label, e.n); break;
      case 'warn': this.warn(e.text); break;
      case 'wave': this.warn(`Wave ${e.n}${e.of ? ' of ' + e.of : ''}`); break;
      case 'fury': this.feed('Zanshin'); break;
      case 'phase': this.warn(`${e.f.K.name} is enraged`); break;
      case 'spotted': this.warn('Spotted!', 1); break;
      case 'overheat': this.warn('Overheated', 1); break;
      case 'pooned': this.feed('You’ve got a passenger'); break;
      case 'line':
        if (e.talk) this.line(e.line);
        else if (!e.late) { if (e.line.title) this.cardQ.push(e); else { this.queue.push(e); if (this.queue.length > 3) this.queue.shift(); } }
        break;
      case 'good': this.flashPuzzle('ok'); break;
      case 'bad': this.flashPuzzle('shake'); break;
      case 'roam': this.banner('', 'Clear', '', 1.4); setText($('objective'), 'Listen on, or move on when you’re ready'); this.root.dataset.roam = '1'; break;
      case 'win': if (!g.manualLines && !g.series && !g.roam) this.banner('', g.mode === 'duel' ? 'Victory' : 'Clear', '', 1.6); break;
      case 'lose': this.banner('', 'Failed', e.why, 1.6); break;
    }
  }
  dropCaptions() { this.queue.length = this.cardQ.length = 0; this.subT = this.cardT = 0; for (const id of ['sub', 'card']) $(id).classList.remove('on'); }
  // Events from the narration timeline.
  voiced(e) {
    const g = this.g, N = g.narr;
    if (e.type === 'coda') {
      $('talk').hidden = false; $('choices').replaceChildren(); $('skip').textContent = 'Move on';
      this.root.classList.add('talking', 'coda'); this.root.dataset.coda = '1'; this.arrange();
      for (const id of ['sub', 'card']) $(id).classList.remove('on');
      this.subT = this.cardT = 0; $('hint').textContent = ''; this.hintT = 0; this.nextHint = null;
      if (e.line && N.speaking) { this.line(e.line); this.typed = this.full.length; this.paint(); }
    } else if (e.type === 'codaEnd') { $('talk').hidden = true; delete this.root.dataset.coda; }
    else if (e.type === 'speak' && !N.talk) {
      const l = e.line;
      if (e.coda) this.line(l);
      else if (l.title) {
        this.subT = 0; $('sub').classList.remove('on'); this.cardT = e.dur + 0.6;
        if (this.subs) { const c = $('card'); c.children[1].textContent = l.title; c.children[2].textContent = l.text; c.classList.add('on'); }
      } else {
        this.cardT = 0; $('card').classList.remove('on'); this.subT = e.dur + 0.4;
        if (this.subs) { const s = $('sub'); s.firstChild.textContent = l.who === 'Narrator' ? '' : l.who; s.lastChild.textContent = l.text; s.classList.add('on'); }
      }
    }
  }
  flashPuzzle(c) { const p = $('puzzle'); p.classList.remove('ok', 'shake'); void p.offsetWidth; p.classList.add(c); }

  // ------------------------------------------------------------ dialogue
  line(l) {
    const box = $('line'), narr = !l.title && (!l.who || l.who === 'Narrator');
    box.classList.toggle('intel', !!l.title); box.classList.toggle('narr', narr);
    $('who').textContent = l.title ? `Intel · ${l.title}` : narr ? '' : l.who;
    this.full = l.text; this.typed = this.instant ? l.text.length : 0;
    this.spoken = !!(this.g?.narr && l.clip); box.classList.toggle('voiced', this.spoken);
    const t = $('text'); this.a = el('span'); this.b = el('span', 'ghost'); t.replaceChildren(this.a, this.b); this.paint();
    box.hidden = false;
  }
  paint() { const n = Math.floor(this.typed); if (this.a._n === n) return; this.a._n = n; this.a.textContent = this.full.slice(0, n); this.b.textContent = this.full.slice(n); }
  // A press while text is still arriving completes it.
  finishLine() { if (this.g?.cur && !this.spoken && this.typed < this.full.length) { this.typed = this.full.length; this.paint(); return true; } return false; }
  updateTalk(g, dt) {
    const N = g.narr, cur = N?.coda ? N.cur : g.cur;
    if (N) { setVar($('line'), N.cur ? N.t / N.dur : 0); }
    if (cur) {
      this.typed = Math.min(this.full.length, this.typed + dt * (this.spoken ? 140 : 90)); this.paint();
      const k = this.input.label('a'); setText($('more'), this.typed < this.full.length ? '' : k ? `${k} ▸` : 'Tap ▸');
    }
    $('line').hidden = !cur;
    if (N?.coda) return;
    const ch = g.topics && !g.open && !g.over ? g.choices : [];
    const key = ch.map(c => c.i).join() + ':' + g.sel + (g.near ? 'n' : '');
    if (key === this.chKey) return; this.chKey = key;
    const box = $('choices'); box.replaceChildren();
    if (!ch.length) return;
    const earth = g.kind === 'earth';
    box.append(el('div', 'lbl', earth ? 'Earth · locate the signal' : g.kind === 'brief' ? 'Briefing' : g.kind === 'archive' ? 'Archive' : 'Ask the Librarian'));
    ch.forEach((c, i) => {
      const b = el('button', i === g.sel ? 'sel' : '');
      if (this.input.device === 'keys') b.append(el('kbd', '', String(i + 1)), ' ');
      b.append(earth ? `${g.near ? 'Scan' : 'Find'}: ${c.label}` : c.label);
      b.onclick = () => { this.input.pick = i; b.blur(); };
      box.append(b);
    });
  }

  // ------------------------------------------------------------ puzzles
  buildPuzzle(g) {
    const P = $('puzzle'), B = $('pbody'); P.dataset.kind = g.kind; $('ptitle').textContent = g.title; $('phelp').textContent = g.help;
    const pick = (i, label, cls) => { const b = el('button', cls, label); b.onclick = () => { this.input.pick = i; b.blur(); }; return b; };
    const z = this.pz = {};
    const opts = (labels, numbered = true) => { const o = el('div', 'opts'); z.btns = labels.map((l, i) => { const b = pick(i, ''); if (numbered && this.input.device === 'keys') b.append(el('kbd', '', String(i + 1)), ' '); b.append(el('span', '', l)); o.append(b); return b; }); return o; };
    const bar = () => { const b = el('div', 'bar'); z.bar = el('i'); b.append(z.bar); return b; };
    if (g.type === 'timing') {
      const tr = el('div', 'track'); z.zone = el('div', 'zone'); z.needle = el('div', 'needle'); tr.append(z.zone, z.needle);
      tr.onpointerdown = e => { e.preventDefault(); this.input.pick = 0; };
      B.append(tr, pick(0, g.verbs()[0], 'go primary'));
    } else if (g.type === 'sort') {
      z.ask = el('div', 'ask'); B.append(z.ask); if (g.limit) B.append(bar()); B.append(opts(g.opts));
    } else if (g.type === 'memo') {
      z.memo = el('div', 'memo'); const gg = el('div', 'gauge2'), zn = el('div', 'zone'); z.needle = el('div', 'needle');
      zn.style.left = g.lo / 16 * 100 + '%'; zn.style.width = (g.hi - g.lo) / 16 * 100 + '%'; gg.append(zn, z.needle);
      B.append(z.memo, gg, opts(['Next page', 'Reread', 'Sign off']));
    } else if (g.type === 'calm') {
      z.cv = el('canvas'); z.cv.id = 'calm'; z.cv.width = 520; z.cv.height = 200; z.hist = [];
      const b = el('button', 'go primary', 'Hold to breathe in');
      b.onpointerdown = e => { e.preventDefault(); this.input.uiHold = true; try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ } };
      b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => { this.input.uiHold = false; };
      B.append(z.cv, el('div', 'lbl', 'Suspicion'), bar(), b);
    } else if (g.type === 'code') {
      z.word = el('div', 'word'); B.append(z.word, opts(g.keys, false));
    } else if (g.type === 'tiles') {
      const t = el('div', 'tiles'), art = clayArt(); z.rot = g.tiles.slice();
      z.btns = g.tiles.map((r, i) => { const b = pick(i, ''); b.setAttribute('aria-label', `Fragment ${i + 1}`); b.style.backgroundImage = `url(${art})`; b.style.backgroundPosition = `${(i % 3) * 50}% ${(i / 3 | 0) * 50}%`; t.append(b); return b; });
      B.append(t);
    }
  }
  updatePuzzle(g) {
    const z = this.pz; if (!z) return;
    setText($('pmsg'), g.msg || '');
    const sel = i => z.btns.forEach((b, k) => b.classList.toggle('sel', k === i && this.input.device !== 'touch'));
    switch (g.type) {
      case 'timing': z.zone.style.left = (g.zone - g.zw / 2) * 100 + '%'; z.zone.style.width = g.zw * 100 + '%'; z.needle.style.left = g.pos * 100 + '%'; break;
      case 'sort': setText(z.ask, g.ask); g.opts.forEach((o, i) => setText(z.btns[i].lastChild, o)); if (z.bar) setVar(z.bar, g.left / g.limit); sel(g.sel); break;
      case 'memo': if (z.page !== g.page) { z.page = g.page; z.memo.replaceChildren(el('b', '', `${MEMO[g.page][0]}  (${g.page + 1}/4)`), MEMO[g.page][1]); } z.needle.style.left = Math.min(100, g.mins / 16 * 100) + '%'; break;
      case 'calm': {
        const x = z.cv.getContext('2d'), W = 520, H = 200, bw = g.bw || 0.17; setVar(z.bar, g.stress);
        x.fillStyle = '#06120c'; x.fillRect(0, 0, W, H);
        x.fillStyle = 'rgba(77,255,160,.08)'; for (let i = 0; i < W; i += 26) x.fillRect(i, 0, 1, H);
        const Y = v => H - 10 - v * (H - 20), band = t => 0.5 + Math.sin(t * 0.7) * 0.22 + Math.sin(t * 1.9) * 0.05;
        x.fillStyle = g.inside ? 'rgba(77,255,160,.3)' : 'rgba(255,194,61,.25)'; x.beginPath();
        for (let i = 0; i <= 80; i++) x.lineTo(i * 5, Y(band(g.t - (80 - i) * 0.05) + bw)); for (let i = 80; i >= 0; i--) x.lineTo(i * 5, Y(band(g.t - (80 - i) * 0.05) - bw)); x.fill();
        x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); g.trace.forEach((v, i) => x.lineTo(400 - (g.trace.length - 1 - i) * 5, Y(v))); x.stroke();
        x.fillStyle = '#fff'; x.beginPath(); x.arc(400, Y(g.v), 7, 0, 7); x.fill();
        break;
      }
      case 'code': {
        const k = g.target + g.typed;
        if (z.k !== k) { z.k = k; z.word.replaceChildren(el('b', '', g.target.slice(0, g.typed)), el('u', '', g.target[g.typed] || ''), g.target.slice(g.typed + 1)); g.keys.forEach((c, i) => setText(z.btns[i].lastChild, c)); }
        sel(g.sel); break;
      }
      case 'tiles': g.tiles.forEach((r, i) => { const d = ((r - z.rot[i]) % 4 + 4) % 4; z.rot[i] += d === 3 ? -1 : d; z.btns[i].style.transform = `rotate(${z.rot[i] * 90}deg)`; z.btns[i].classList.toggle('fit', r % 4 === 0); }); sel(g.cur); break;
    }
  }

  // ------------------------------------------------------------ per frame
  roster(rows) {
    const key = rows.map(r => r.join('|')).join('/'); if (key === this.rosKey) return; this.rosKey = key;
    $('roster').replaceChildren(...rows.map(([name, val, me, slot]) => { const li = el('li', me ? 'me' : ''); li.style.setProperty('--c', NEON[(slot || 0) % 7]); li.append(el('span', '', name), el('span', '', val)); return li; }));
  }
  charge(v, on) { setVar($('chargebar'), v); $('chargebox').classList.toggle('on', on); setText($('chargelbl'), on ? 'Uplink surge!' : 'CIC uplink'); }

  update(g, dt) {
    const H = g.hud(), D = this.root.dataset;
    const total = Math.max(0, Math.round(this.base + g.score));
    this.shown = total - this.shown < 1 ? total : this.shown + Math.max(1, (total - this.shown) * Math.min(1, dt * 8));
    setText($('score'), fmt(Math.min(total, this.shown)));
    D.score = total; D.state = g.state; D.hp = Math.round(g.hp); D.prog = Math.round(g.progress * 100);
    setVar($('objbar'), g.progress); setText($('info'), g.narr?.coda && g.narr.cur ? `${g.narr.cur.i + 1}/${g.lines.length}` : this.aim(g, H.info || ''));

    // meters; a boss gets the top bar
    const boss = g.mode === 'duel' ? H.meters.find(m => m.id === 'foe') : null;
    $('boss').hidden = !boss;
    if (boss) { const [l, b] = $('boss').children; setText(l, boss.label); setVar(b.children[0], boss.v); setVar(b.children[1], boss.v); }
    const ms = H.meters.filter(m => m !== boss);
    if (ms.length !== this.meters.length) {
      this.meters = ms.map(m => { const d = el('div', 'meter'), l = el('span', 'lbl'), v = el('b'), b = el('div', 'bar'), lag = el('i', 'lag'), i = el('i'); d.dataset.id = m.id; b.append(lag, i); d.append(l, v, b); return { d, l, v, lag, i }; });
      $('meters').replaceChildren(...this.meters.map(m => m.d));
    }
    ms.forEach((m, k) => { const M = this.meters[k]; setText(M.l, m.label); setText(M.v, String(Math.round(Math.max(0, m.v) * 100))); setVar(M.i, m.v); setVar(M.lag, m.v); if (m.id === 'hp') M.d.classList.toggle('low', m.v < 0.35); });
    const ck = $('clock'); ck.hidden = H.clock == null && !this.clockOverride;
    if (!ck.hidden) { setText(ck, this.clockOverride || clockText(H.clock)); ck.classList.toggle('late', H.clock > 1740); }

    // prompt and verb legend
    const pr = g.over ? '' : H.prompt || '', pk = pr + this.input.device;
    if (pk !== this.promptKey) {
      this.promptKey = pk; const m = /^(a|b|c|warn):(.*)$/.exec(pr), p = $('prompt');
      p.classList.toggle('warn', !!m && (m[1] === 'warn' || /!$/.test(m[2])));
      const k = m && m[1] !== 'warn' ? this.input.label(m[1]) : '';
      p.innerHTML = m ? (k ? `<kbd>${esc(k)}</kbd> ` : '') + esc(m[2]) : esc(pr);
    }
    const verbs = g.verbs(), vk = verbs.join() + this.input.device;
    if (vk !== this.verbKey) {
      this.arrange();
      this.verbKey = vk;
      $('keys').innerHTML = g.manualLines ? '' : verbs.map((v, i) => { const k = this.input.label('abc'[i]); return v && k ? `<span><kbd>${esc(k)}</kbd>${esc(v)}</span>` : ''; }).join('');
      for (const b of document.querySelectorAll('#pads [data-act]')) { const v = verbs['abc'.indexOf(b.dataset.act)]; b.hidden = !v; b.firstChild.textContent = g.roam && v && 'abc'.indexOf(b.dataset.act) === 2 ? 'Hold: leave' : v || ''; }
    }
    if (g.mode === 'shoot') $('reticle').classList.toggle('on', !!g.on);

    // timed things
    const tick = (k, id) => { if (this[k] > 0 && (this[k] -= dt) <= 0) $(id).classList.remove('on'); };
    tick('warnT', 'warn'); tick('banT', 'banner'); if (this.nextHint && this.banT <= 0) { const [h, d] = this.nextHint; this.nextHint = null; this.hint(h, d); } tick('subT', 'sub'); tick('cardT', 'card');
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) $('hint').textContent = '';
    if (this.queue.length && (this.subT <= 0 || (this.queue.length > 1 && this.subT < 1.5))) {
      const e = this.queue.shift(); this.subT = Math.max(2.2, e.dur);
      if (this.subs) { const s = $('sub'); s.firstChild.textContent = e.line.who === 'Narrator' ? '' : e.line.who; s.lastChild.textContent = e.line.text; s.classList.add('on'); }
    }
    if (this.cardQ.length && this.cardT <= 0.5) {
      const e = this.cardQ.shift(), c = $('card'); this.cardT = Math.max(4, e.dur + 1.5);
      if (this.subs) { c.children[1].textContent = e.line.title; c.children[2].textContent = e.line.text; c.classList.add('on'); }
    }
    if (g.manualLines || g.narr?.coda) this.updateTalk(g, dt);
    if (g.mode === 'puzzle') this.updatePuzzle(g);
    this.drawMarks(g);
  }

  // Where the marked goal is, in words, for the corner readout.
  aim(g, info) {
    const t = !g.over && g.L && !g.hound ? g.target() : null; if (!t) return info;
    const d = `${t.name ? t.name + ' ' : ''}${Math.round(g.dist(t))} m`;
    return /^\d+ m$/.test(info) || !info ? d : `${info} · ${d}`;
  }
  // Markers in the world are shapes only.
  mark(i, cls, x, y, col, v) {
    let m = this.marks[i];
    if (!m) { m = this.marks[i] = el('div'); $('marks').append(m); }
    if (m._c !== cls) { m._c = cls; m.className = 'mark ' + cls; m.replaceChildren(); if (cls === 'foe') m.append(el('i')); }
    m.hidden = false; m.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; m.style.setProperty('--c', col || '');
    if (cls === 'foe') m.firstChild.style.width = Math.max(0, v * 100) + '%';
  }
  drawMarks(g) {
    const V = this.view, P = this.P, W = V.R.cssW, H = V.R.cssH; let n = 0;
    const edge = (x, y, z, col, cls = '') => {
      V.project(x, y, z, P); let px = P.x, py = P.y;
      if (!P.vis) {
        let dx = px - W / 2, dy = py - H / 2; if (P.behind) { dx = -dx; dy = Math.abs(dy) + H * 0.3; }
        const k = Math.min((W / 2 - 50) / (Math.abs(dx) || 1e-3), (H / 2 - 90) / (Math.abs(dy) || 1e-3)); px = W / 2 + dx * k; py = H / 2 + dy * k;
      }
      this.mark(n++, cls, px, py, col);
    };
    if (!g.over) {
      if (g.L) {
        const t = g.target();
        if (t && !g.hound) { const d = g.dist(t); if (d > 4) edge(t.x, 2.6, t.z, t === g.exit ? '#4dffa0' : '#ffc23d'); }
        for (const f of g.foes) if (f.st !== 'down' && g.dist(f) < 35 && (g.hound || f.st !== 'patrol')) { V.project(f.x, 2.4, f.z, P); if (g.hound && f === t) edge(f.x, 2.5, f.z, '#ff3b4e', 'hot'); else if (P.vis && !g.hound) this.mark(n++, 'foe', P.x, P.y, '', f.hp / (60 * g.D.hp)); }
      } else if (g.mode === 'duel') {
        for (const f of g.foes) if (f.st !== 'down' && !f.K.boss) { V.project(f.x, 2.5, f.z, P); if (P.vis) this.mark(n++, 'foe', P.x, P.y, '', f.hp / f.max); }
      } else if (g.mode === 'shoot') {
        for (const f of g.foes) if (f.st !== 'down') { V.project(f.x, f.y, f.z, P); if (P.vis) { this.mark(n++, 'lock' + (f.st === 'aim' ? ' hot' : ''), P.x, P.y); this.mark(n++, 'foe', P.x, P.y - 36, '', f.hp / f.max); } else edge(f.x, f.y, f.z, f.st === 'aim' ? '#ff3b4e' : '#3fd0ff', f.st === 'aim' ? 'hot' : ''); }
      } else if (g.track) {
        const at = (s, x, y) => { const q = g.track.at(s, x); return V.project(q.x, y, q.z, P); };
        if (g.kind === 'skate' && g.target && !g.tow && g.target !== g.gunship) { at(g.target.s - g.target.hl, g.target.x, 1); if (P.vis) this.mark(n++, 'lock', P.x, P.y); }
        if (g.rival && g.rival.hp > 0 && g.rival.s - g.me.s > 25) { at(g.rival.s, g.rival.x, 3); if (P.vis) this.mark(n++, 'hot', P.x, P.y, '#ff3b4e'); }
        if (g.series) { const d = g.series.drops.find(d => !d.owner && d.s > g.me.s && d.s - g.me.s < 220); if (d) { at(d.s, d.x, 3.2); if (P.vis) this.mark(n++, 'hot', P.x, P.y, '#ffc23d'); } }
      }
    }
    if (!g.manualLines && g.mode !== 'shoot' && g.mode !== 'puzzle') for (const p of g.peers.values()) {
      if (!p.obj || !p.obj.visible || !p.name) continue;
      const o = p.obj.position; V.project(o.x, o.y + (g.track ? Math.max(2.4, g.me.h + 1) : 2.2), o.z, P);
      if (P.vis) this.mark(n++, 'tag', P.x, P.y, NEON[(p.slot || 0) % 7]);
    }
    for (let i = n; i < this.marks.length; i++) this.marks[i].hidden = true;
  }
}

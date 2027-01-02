// Hosts any of the lesser games: board games in 3D, card and hand games at a table.
import { GAMES } from '../../core/games/index.js';
import { T, FEEL } from '../../core/tuning.js';
import { TableView, HL } from '../gfx/table.js';
import { TEAM_COLS, TEAM_MARKS } from '../gfx/board.js';
import { Session } from './session.js';
import { h, fill, btn, icon, banner, dialog } from '../ui.js';

const SUIT = ['fleet', 'crown', 'coin'], SUIT_C = ['#6ab0ff', '#e0b050', '#70d090'];
const SIGN = ['sword', 'cloth', 'stone', 'water', 'fire', 'cup'], SIGN_C = ['#c8d0e0', '#e8d8a8', '#c0a080', '#60b0ff', '#ff8040', '#e0b050'];
const clone = s => JSON.parse(JSON.stringify(s));

export class LesserGame extends Session {
  constructor(app, o) {
    super(app, o); this.G = GAMES[o.id]; this.kind = 'lesser';
    this.s = this.restored('game', o.id) || this.G.create({ seed: o.seed ?? (Date.now() & 0xffffff), skill: o.skill ?? 0.5, ...(o.opts || {}) });
    this.names = ['You', ...(o.foes || [])]; for (let i = this.names.length; i < this.s.n; i++) this.names.push(this.s.n > 2 ? `Rival ${i}` : 'Rival');
    this.cols = this.G.cols ? this.s.side.map(i => this.G.cols[i]) : TEAM_COLS;
    this.sel = -1; this.mode = ''; this.hov = -1; this.phase = 'intro'; this.back = []; this.hold = null; this.bidQ = 0;
    if (this.G.view === 'table') this.cam = false;
  }
  async init() {
    this.view = new TableView(this.st, this.G, this.s, { cols: this.cols, mood: this.o.mood, sound: (n, g, r) => this.sfx(n, g, r || 1), float: (v, t, k) => this.float(v, t, k) });
    await this.view.init();
    if (this.dead) { this.view.dispose(); return this; }
    this.mount(); document.getElementById('hud').classList.add(this.G.view === 'table' ? 'attable' : this.G.view);
    const web = this.G.view === 'web';
    this.home(this.view.radius, web ? { yaw: 0.4, pitch: 24, k: 1.05, tall: 4.2, w: 0.85, limit: 1.0 } : this.cam === false ? { yaw: this.G.id === 'cups' ? 0 : 0.15, pitch: 40, k: 0.85, limit: 1.0 } : { yaw: this.G.view === 'grid' ? 0.2 : 0, pitch: 52, k: 1.0, limit: 0.6 });
    this.app.sound.score({ elements: 'night', stratagem: 'think', stricken: 'mystery', possession: 'mystery' }[this.G.id] || 'calm'); this.app.sound.ambience(null);
    this.title(this.o.kicker || this.G.origin, this.G.name, this.G.status(this.s));
    this.least = this.G.board ? 70 : 0; this.refresh(); this.settle();
    banner(this.G.name, this.G.blurb, { s: 2.2, kind: 'big', kicker: this.resumed ? 'Resumed' : undefined });
    this.run(0.8);
    return this;
  }
  get busy() { return this.phase !== 'play'; }
  name(i) { return this.names[i]; }
  sub(t) { return String(t || '').replace(/\{(\d)\} took/, (_, i) => (+i === 0 ? 'You take' : `${this.name(+i)} takes`)); }

  async run(delay = 0) {
    if (delay && !await this.wait(delay)) return;
    while (!this.dead && !this.s.over) {
      if (this.s.turn === 0 && !this.auto) { this.phase = 'play'; this.idle = 0; this.fixMode(); this.refresh(); this.keep('game'); return; }
      this.phase = 'ai'; this.refresh();
      const quickStep = this.G.id === 'stratagem';
      if (!await this.wait(quickStep ? 0.25 : T.lesserThinkS)) return;
      const k = this.s.skill; if (this.s.turn === 0) this.s.skill = 0.9;
      const a = this.G.ai(this.s); this.s.skill = k;
      await this.perform(a);
    }
    if (!this.dead && this.s.over) this.end();
  }
  async perform(a) {
    const s = this.s; this.phase = 'busy'; this.sel = -1; this.hintA = null;
    this.G.act(s, a); const evs = s.ev.splice(0);
    let pause = 0;
    if (this.G.view === 'table') for (const e of evs) {
      if (e.e === 'bid') { this.sfx('place', 0.7); this.last = { o: e.o, text: e.text }; }
      else if (e.e === 'commit') this.sfx('card');
      else if (e.e === 'reveal') { pause = T.revealHoldS; this.sfx(e.loser === 0 ? 'hurt' : 'coin'); }
      else if (e.e === 'trick') { pause = 1.3; this.sfx(e.w === 0 ? 'coin' : e.w < 0 ? 'block' : 'card'); }
      else if (e.e === 'clash') { pause = 0.7; this.sfx(e.w === 0 ? 'coin' : e.w < 0 ? 'block' : 'hurt'); }
    }
    this.view.highlight(new Map());
    if (this.G.view === 'table') this.refresh();
    await this.view.play(evs, s);
    if (pause && !this.dead) { this.holding = true; this.refresh(); await new Promise(r => { this.release = r; this.wait(pause).then(r); }); this.holding = false; this.release = null; if (s.reveal && !s.over) s.reveal = null; }
    if (!this.dead) this.refresh();
  }
  async play(a) {
    if (this.busy || !a) return;
    if (this.G.board) { this.back.push(clone(this.s)); if (this.back.length > 20) this.back.shift(); }
    // hidden information makes undo unfair once it has been shown
    const hidden = this.G.id === 'possession' || this.G.id === 'stricken';
    await this.perform(a);
    if (hidden) this.back.length = 0;
    if (!this.dead) this.run();
  }
  takeBack() {
    if (this.busy || !this.back.length) return this.sfx('deny');
    this.s = this.back.pop(); this.sel = -1; this.view.sync(this.s); this.sfx('undo'); this.fixMode(); this.refresh(); this.keep('game');
  }
  async end() {
    if (this.phase === 'over') return; this.phase = 'over'; this.refresh();
    const r = this.G.result(this.s), won = r.win === 0, draw = r.win < 0;
    this.app.sound.sting(won ? 'clear' : 'defeat');
    banner(this.s.full === 0 ? 'Full Web' : won ? 'Victory' : draw ? 'A draw' : 'Defeat', r.text, { s: 2, kind: 'big ' + (won ? 'good' : 'bad') });
    await this.wait(T.endHoldS);
    if (!this.dead) this.finish({ ...r, won, draw, passed: won, full: this.s.full === 0, names: this.names });
  }

  // ------------------------------------------------------------------ board input
  legal() { return this.phase === 'play' ? this.G.legal(this.s) : []; }
  fixMode() { const L = this.G.legal(this.s); if (this.mode && !L.some(a => a.mode === this.mode)) this.mode = ''; }
  /** The action a click on c would take. */
  actionAt(c, L = this.legal()) {
    if (c < 0) return null;
    if (this.sel >= 0) return L.find(a => a.from === this.sel && a.to === c) || null;
    return L.find(a => a.from === undefined && a.to === c && (a.mode || '') === this.mode) || null;
  }
  movable(c, L = this.legal()) { return L.some(a => a.from === c); }
  pickAt(x, y) { if (x < 0 || !this.G.board) return -1; const L = this.legal(); return this.view.pick(x, y, c => !!this.actionAt(c, L) || this.movable(c, L)); }
  hover(x, y) { if (this.G.board) this.point(this.pickAt(x, y)); }
  point(c) { if (c === this.hov) return; this.hov = c; this.view.hover(c); this.st.canvas.style.cursor = c >= 0 && (this.actionAt(c) || this.movable(c)) ? 'pointer' : ''; if (this.G.gain) this.paint(); if (this.G.view === 'web') this.beads(); }
  tap(x, y) { if (this.holding) return this.release?.(); if (!this.G.board) return; const c = this.pickAt(x, y); this.press(c); }
  press(c) {
    if (this.busy) return;
    const a = this.actionAt(c); if (a) return this.play(a);
    if (c !== this.sel && this.movable(c)) { this.sel = c; this.sfx('select', 0.8); }
    else { if (this.sel >= 0) this.sfx('back', 0.5); else if (c >= 0) this.sfx('deny', 0.4); this.sel = -1; }
    this.refresh();
  }
  hint() {
    if (this.busy) return;
    const k = this.s.skill; this.s.skill = 1; const a = this.G.ai(this.s); this.s.skill = k; if (!a) return;
    this.hintA = a; this.idle = 0;
    if (a.to !== undefined) { this.sel = a.from ?? -1; this.mode = a.mode || ''; if (this.view.layer >= 0) this.view.layer = -1; this.cursor = a.to; }
    else if (a.q) this.bidQ = a.q;
    this.refresh();
  }
  buttons() { return [...document.querySelectorAll('#hud [data-act]:not(:disabled)')]; }
  stops() { return [...document.querySelectorAll('#hud [data-act]:not(:disabled), #hud [data-step]:not(:disabled)')]; }
  stepBid(d) {
    const qs = [...new Set(this.legal().filter(a => a.q).map(a => a.q))]; if (!qs.length) return false;
    const q = qs[Math.max(0, Math.min(qs.length - 1, qs.indexOf(this.bidQ) + d))];
    if (q === this.bidQ) this.sfx('deny', 0.4); else { this.bidQ = q; this.refresh(); }
    return true;
  }
  act(a, soft) {
    if (this.common(a)) return true;
    if (this.holding && a === 'confirm') { this.release?.(); return true; }
    if (a === 'cancel') { if (this.sel >= 0 || this.mode) { this.sel = -1; this.mode = ''; this.refresh(); return true; } return !!soft; }
    if (a === 'undo') { this.takeBack(); return true; }
    if (a === 'hint') { this.hint(); return true; }
    const L = this.legal();
    if (this.G.board) {
      if (['up', 'down', 'left', 'right'].includes(a)) {
        const first = L.find(q => q.from !== undefined)?.from ?? L.find(q => q.to !== undefined)?.to ?? 0;
        this.moveCursor(a, () => this.view.cells.map((_, c) => ({ c, ...this.view.screen(c) })).filter(q => this.view.visible(q.c)), this.sel >= 0 ? this.sel : first); return true;
      }
      if (a === 'confirm') { if (this.hintA && (this.cursor < 0 || this.cursor === this.hintA.to)) { this.play(L.find(q => q.from === this.hintA.from && q.to === this.hintA.to && q.btn === this.hintA.btn && q.mode === this.hintA.mode)); return true; } if (this.cursor >= 0) this.press(this.cursor); else { const f = L.find(q => q.from !== undefined) || L[0]; if (f) { this.cursor = f.from ?? f.to ?? -1; this.point(this.cursor); } } return true; }
      if (a === 'card') { (this.buttons()[0] || document.querySelector('#hud [id^=mode-]'))?.click(); return true; }
      if (a === 'next') { const froms = [...new Set(L.filter(q => q.from !== undefined).map(q => q.from))]; if (!froms.length) return false; this.sel = froms[(froms.indexOf(this.sel) + 1) % froms.length]; this.cursor = this.sel; this.refresh(); return true; }
    } else if (['up', 'down', 'left', 'right', 'confirm'].includes(a)) {
      const B = this.stops(); if (!B.length) return true;
      const i = B.indexOf(document.activeElement);
      if (a === 'confirm') { if (i >= 0) B[i].click(); else (this.buttons()[0] || B[0]).focus(); return true; }
      if ((a === 'up' || a === 'down') && this.stepBid(a === 'up' ? 1 : -1)) return true;
      B[(i + (a === 'left' || a === 'up' ? -1 : 1) + B.length) % B.length].focus(); return true;
    }
    if (a[0] === 'n' && a.length === 2) { this.buttons()[+a[1] - 1]?.click(); return true; }
    return false;
  }

  // ------------------------------------------------------------------ HUD
  paint() {
    if (!this.G.board) return;
    const m = new Map(), L = this.legal(), occ = new Set((this.view.b?.pieces || []).map(p => p.c));
    this.view.sel = this.sel;
    if (this.sel >= 0) {
      for (const a of L) if (a.from === this.sel) m.set(a.to, occ.has(a.to) && this.G.id !== 'fourcolours' ? HL.ATTACK : HL.MOVE);
      if (this.G.gain && m.has(this.hov)) { const n = this.view.n, dx = Math.sign(this.hov % n - this.sel % n), dy = Math.sign(((this.hov / n) | 0) - ((this.sel / n) | 0)); for (let c = this.sel + dx + dy * n; ; c += dx + dy * n) { m.set(c, HL.PATH); if (c === this.hov) break; } }
      m.set(this.sel, HL.SELECT);
    } else for (const a of L) {
      if (a.from === undefined && a.to !== undefined && (a.mode || '') === this.mode) m.set(a.to, this.mode ? HL.TARGET : HL.MOVE);
      else if (a.from !== undefined && this.G.id !== 'fourcolours' && !m.has(a.from)) m.set(a.from, HL.ALLY);
    }
    if (this.hintA?.to !== undefined) m.set(this.hintA.to, HL.GOAL);
    this.view.highlight(m);
  }
  scores() { const s = this.s; return this.G.score ? this.G.score(s) : s.pts || s.lives || []; }
  refresh() {
    if (this.dead || !this.el) return;
    const s = this.s, G = this.G, L = this.legal(), sc = this.scores();
    document.getElementById('h-sub').textContent = G.status(s);
    if (G.board || G.id === 'cups') fill(this.el.tc, h('div.scoreboard', sc.map((v, i) => h('div.prow', { cls: (s.turn === i && !s.over ? 'turn ' : '') + (s.lives && s.lives[i] <= 0 ? 'out' : ''), style: { '--c': this.cols[i] } }, h('span.mark', TEAM_MARKS[i]), h('div.pn', h('span', this.name(i))), h('b.sc', String(Math.floor(v)))))));
    const isHint = a => this.hintA && this.hintA.btn === a.btn;
    const abtn = (a, o = {}) => btn(o.label || a.label, () => this.play(a), { cls: (isHint(a) ? 'hinted ' : '') + (o.cls || ''), data: { act: a.btn }, icon: o.icon, snd: 'hover' });
    if (G.board) {
      this.paint(); if (G.view === 'web') this.beads();
      const modes = G.modes && this.phase === 'play' ? G.modes(s) : [];
      fill(this.el.bc, h('div.row',
        (G.id === 'fourcolours' || G.id === 'deploy') ? btn(null, () => this.takeBack(), { id: 'undo', icon: 'undo', cls: 'ib', disabled: this.busy || !this.back.length, aria: 'Undo', title: 'Undo (Z)', snd: 'hover' }) : null,
        L.filter(a => a.btn).map(a => abtn(a, { cls: 'primary', icon: a.btn === 'foretell' ? 'eye' : a.btn === 'reveal' ? 'ambush' : 'skip' })),
        modes.map(m => btn(m.label, () => { this.mode = this.mode === m.id ? '' : m.id; this.sel = -1; this.refresh(); }, { id: 'mode-' + m.id, pressed: this.mode === m.id, icon: 'shield', cls: this.mode === m.id ? 'on' : '' })),
        G.view === 'web' ? h('div.seg', { role: 'group', 'aria-label': 'Layer' }, [-1, 0, 1, 2].map(l => btn(l < 0 ? 'All' : ['Low', 'Mid', 'High'][l], () => { this.view.layer = l; this.refresh(); }, { pressed: this.view.layer === l, cls: this.view.layer === l ? 'on' : '', data: { layer: l } }))) : null));
      const tap = this.app.input.device === 'touch' ? 'Tap' : 'Click', placing = L.some(a => a.from === undefined && a.to !== undefined);
      this.tip(this.phase !== 'play' || !this.app.prefs.hints ? '' : this.hintA ? 'The green mark is the suggested move.' : this.sel >= 0 ? `${tap} a marked ${G.view === 'web' ? 'point' : 'space'}.` : s.ply > 8 && this.app.veteran ? '' : this.mode ? `${tap} where the blocking piece should stand.` : placing ? `${tap} a marked ${G.view === 'web' ? 'point' : 'hex'} to place a piece${L.some(a => a.from !== undefined) ? ', or one of your pieces to move it' : ''}.` : L.some(a => a.from !== undefined) ? `${tap} one of your pieces.` : '');
    } else this.table(L, abtn, isHint);
    if (!this.hintBtn) { this.hintBtn = btn(null, () => this.hint(), { id: 'hint', icon: 'hint', cls: 'ib', aria: 'Hint', title: 'Hint (H)' }); this.el.tr.prepend(this.hintBtn); }
    this.hintBtn.hidden = !this.app.prefs.hints; this.hintBtn.disabled = this.busy; if (this.busy || this.hintA) this.hintBtn.classList.remove('nudge');
    fill(this.el.br, G.board ? h('div.waiting', { style: { '--c': this.cols[s.turn] } }, s.over ? '' : this.phase === 'play' ? 'Your move' : this.holding ? '' : s.turn === 0 ? '' : `${this.name(s.turn)} is thinking…`) : null);
    this.stat({ game: G.id, players: s.n, ply: s.ply, turn: s.turn, phase: s.over ? 'over' : this.phase === 'play' ? 'play' : 'busy', score: Math.floor(sc[0] || 0) });
  }

  /** The exact worth of the globe in hand and of those it can strike. */
  beads() {
    const s = this.s, at = c => s.pc.find(p => p.c === c), p = at(this.sel) || at(this.hov), box = this.el.info;
    const val = q => (q.o === 0 || q.shown || s.peek ? String(q.v) : 'hidden');
    if (!p || s.over) { box.classList.remove('on'); return; }
    const near = this.sel >= 0 ? this.legal().filter(a => a.from === this.sel).map(a => at(a.to)).filter(Boolean) : [];
    fill(box, h('div.ihead', { style: { '--c': this.cols[p.o] } }, h('span.mark', TEAM_MARKS[p.o]), h('b', `Bead ${val(p)}`), h('small', this.name(p.o))),
      p.o === 0 && s.foreT[0] ? h('p.note', 'Foretold: strikes count 1 higher.') : null,
      near.length ? h('div.targets', near.map(q => h('div', { style: { '--c': this.cols[q.o] } }, h('span.mark', TEAM_MARKS[q.o]), h('span', 'Can strike'), h('b', val(q))))) : h('p.note', 'Each pip over a globe is one point of worth.'));
    box.classList.add('on');
  }
  card(c, o = {}) {
    if (!c) return h('div.pcard.empty');
    const inner = c.hidden ? h('i.back') : [c.sign !== undefined ? icon(SIGN[c.sign]) : c.suit !== undefined ? icon(SUIT[c.suit]) : null, h('b', c.t), c.sub ? h('small', c.sub) : null];
    const cls = ['pcard', c.hidden && 'hidden', c.hit && 'hit', c.won && 'won', c.sign !== undefined && 'sign', o.cls].filter(Boolean).join(' ');
    const style = { '--c': c.sign !== undefined ? SIGN_C[c.sign] : c.suit !== undefined ? SUIT_C[c.suit] : '#d8b070' };
    return o.act ? h('button', { cls, style, onclick: () => this.play(o.act), snd: 'hover', data: { act: o.act.btn }, 'aria-label': `${c.t} ${c.sub || ''}` }, inner) : h('div', { cls, style }, inner);
  }
  table(L, abtn, isHint) {
    const s = this.s, t = this.G.table(s), by = b => L.find(a => a.btn === b);
    const live = (c, cls) => { const a = by(c.btn); return this.card(c, { act: a, cls: (a && isHint(a) ? 'hinted ' : '') + (cls || '') }); };
    const head = i => {
      const q = t.seats[i];
      return h('div.sname', { style: { '--c': this.cols[i] } }, h('span.mark', TEAM_MARKS[i]), h('span.nm', this.name(i)),
        q.lives !== undefined ? h('span.lives', { 'aria-label': `${q.lives} lives` }, Array.from({ length: q.max }, (_, k) => icon('heart', k < q.lives ? 'on' : ''))) : q.pts !== undefined ? h('b.sc', String(q.pts)) : null);
    };
    const seat = (i, body) => h('div.seat', { cls: (i === 0 ? 'me ' : '') + (s.turn === i && !s.over ? 'turn ' : '') + (t.by === i ? 'by' : '') + (t.seats[i].lives === 0 ? ' out' : ''), style: { '--c': this.cols[i] } }, head(i), body);
    const others = t.seats.map((_, i) => i).slice(1);
    const say = (main, ...subs) => h('div.call', main, subs);
    // everything sits at the edges: rivals and the state of play above, your hand below
    let top, call = null, low;
    if (t.kind === 'bluff') {
      const R = s.reveal, seats = others.map(i => seat(i, h('div.cards.sm', t.seats[i].cards.map(c => this.card(c)))));
      top = [seats[0], say(h('div.centre.big', t.centre), h('div.sub', R ? `${R.loser === 0 ? 'You lose' : this.name(R.loser) + ' loses'} a life.` : s.bid ? `Bid by ${s.bid.by === 0 ? 'you' : this.name(s.bid.by)}. ${this.app.prefs.hints ? t.hint : ''}` : ''), head(0)), seats[1]];
      const bids = L.filter(a => a.q), qs = [...new Set(bids.map(a => a.q))];
      if (!qs.includes(this.bidQ)) this.bidQ = qs[0] || 0;
      low = [h('div.cards.mine', t.seats[0].cards.map(c => this.card(c))), L.length ? h('div.bidder',
        h('div.seg', { 'aria-label': 'How many' }, btn(null, () => this.stepBid(-1), { icon: 'minus', cls: 'ib', aria: 'Fewer', data: { step: -1 }, disabled: this.bidQ === qs[0] }), h('output#bidq', `${this.bidQ} ×`), btn(null, () => this.stepBid(1), { icon: 'plus', cls: 'ib', aria: 'More', data: { step: 1 }, disabled: this.bidQ === qs[qs.length - 1] })),
        h('div.ranks', [1, 2, 3, 4, 5, 6].map(r => { const a = bids.find(q => q.q === this.bidQ && q.r === r), lab = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'][r]; return a ? abtn(a, { label: lab }) : btn(lab, () => {}, { disabled: true }); })),
        by('call') ? abtn(by('call'), { cls: 'danger' }) : null) : null];
    } else if (t.kind === 'trick') {
      const held = i => {
        const cs = t.seats[i].cards, seen = cs.filter(c => !c.hidden), hid = cs.length - seen.length;
        return h('div.cards.sm', seen.map(c => this.card(c)), hid ? h('div.pcard.hidden', { title: `${hid} hidden` }, h('b', String(hid))) : null);
      };
      const seats = others.map(i => seat(i, h('div.row', held(i), h('div.played', this.card(t.seats[i].played)))));
      const pot = h('div.seat.me.pot', { style: { '--c': this.cols[0] }, cls: s.turn === 0 && !s.over ? 'turn' : '' }, head(0),
        h('div.row', t.prize ? h('div.prize', { title: 'Territory at stake' }, h('small', 'Prize'), this.card(t.prize, { cls: 'prize' })) : null, h('div.played', h('small', 'Yours'), this.card(t.seats[0].played))));
      top = seats.length > 1 ? [seats[0], pot, seats[1]] : [pot, seats[0]];
      call = say(h('div.centre', this.sub(t.centre)), t.next ? h('div.sub', 'Next: ' + t.next) : null);
      low = [h('div.cards.hand', t.seats[0].cards.map(c => live(c)))];
    } else if (t.kind === 'signs') {
      top = [seat(0, this.card(t.seats[0].played)), say(h('div.centre', t.centre), h('div.sub.tell', t.hint), t.next ? h('div.sub', `Their recent signs: ${t.next}`) : null), seat(1, this.card(t.seats[1].played))];
      low = [h('div.cards.hand', t.signs.map(c => live(c)))];
    } else {
      call = say(h('div.centre', { cls: t.honest ? 'good' : 'warn' }, t.centre), h('div.clues', t.lines.map(l => h('p', `“${l}”`))), h('div.sub', t.hint));
      low = [h('div.cards.hand', t.signs.map(c => live({ ...c, t: c.t + ' cup' })))];
    }
    const focus = document.activeElement?.dataset?.act, step = document.activeElement?.dataset?.step;
    if (focus) this.kept = { act: focus, at: this.buttons().indexOf(document.activeElement) };
    fill(this.el.seats, h('div.table.' + t.kind, top ? h('div.ttop', top) : null, call));
    fill(this.el.bc, h('div.table.tlow.' + t.kind, low, this.holding && !s.over ? btn('Continue', () => this.release?.(), { id: 'cont', cls: 'ghost' }) : null));
    // keyboard and gamepad players keep their place in the hand while the others move
    if (this.kept && !this.busy) {
      const B = this.buttons(), k = this.kept, dev = this.app.input.device; this.kept = null;
      if (dev === 'keys' || dev === 'pad') (B.find(b => b.dataset.act === k.act) || B[Math.max(0, Math.min(k.at, B.length - 1))])?.focus({ preventScroll: true });
    }
    else if (step) (this.el.bc.querySelector(`[data-step="${step}"]:not(:disabled)`) || this.el.bc.querySelector('[data-step]:not(:disabled)'))?.focus({ preventScroll: true });
  }
  help() { dialog(this.G.name, [h('p.lead', this.G.blurb), h('ol.rules', this.G.rules.map(r => h('li', r)))]); }
  tick(dt) {
    if (this.G.view === 'web') {
      for (const v of this.view.pieces.values()) if (v.label && this.view.visible(v.c)) this.pins.set(v.id, v.pin, () => (v.label === '?' ? h('span.bead.hid', { style: { '--c': this.cols[v.o] } }) : h('span.bead', { style: { '--c': this.cols[v.o] } }, Array.from({ length: +v.label }, () => h('i')))), v.label);
      this.pins.sweep();
    }
    if (this.cam === false && this.app.prefs.motion > 0.3) this.st.goal.yaw = this.homeCam.yaw + Math.sin(this.view.time * 0.15) * (this.G.id === 'cups' ? 0.08 : 0.3);
    if (this.phase === 'play' && FEEL.hints && this.app.prefs.hints && !this.hintA && (this.idle += dt) > T.hintAfterS * 1.6) document.getElementById('hint')?.classList.add('nudge');
  }
  dispose() { this.release?.(); this.st.canvas.style.cursor = ''; super.dispose(); }
}

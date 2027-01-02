// The six lesser games at the table.
import { $, h, fill, btn, icon, ibtn, fmt } from './ui.js';
import * as L from '../core/lesser.js';
import { rng, geometry } from '../core/board.js';
import { SUITS, ELEMENTS, STRAINS, SENSES, BLOOMS, KINDS, K, SIGILS } from '../core/data.js';
import { SUIT_COL } from './hud.js';
import { ann, ANN } from './lines.js';

const SAY = { '0>1': 'Blade cuts cloth', '1>2': 'Cloth wraps stone', '2>3': 'Stone dams water', '3>4': 'Water quenches fire', '4>0': 'Fire melts blade', '0>2': 'Blade pierces stone', '1>3': 'Cloth soaks water', '2>4': 'Stone smothers fire', '3>0': 'Water rusts blade', '4>1': 'Fire burns cloth' };
const PLOT = { high: 'High ground', wild: 'Forest', home: 'Home field', far: 'Far field' };
const NS = 'http://www.w3.org/2000/svg';
const sv = (t, a = {}, ...k) => { const e = document.createElementNS(NS, t); for (const n in a) if (a[n] !== undefined) e.setAttribute(n, a[n]); e.append(...k); return e; };

export class LesserTable {
  /** o: { id, lv, vs, seed, label, onEnd(result), onMenu, canSkip } */
  constructor(app, o) {
    this.app = app; this.o = o; this.G = L.lesser(o.id); this.el = $('#lesser'); this.lv = Math.max(0, Math.min(4, o.lv ?? 1));
    this.s = this.G.create(o.seed || 1); this.s.foe = this.lv; this.r = rng((o.seed || 1) * 13 + 5); this.sel = -1; this.msg = ''; this.col = [app.stage.color(0), app.stage.color(1)];
    this.rules = !app.prefs.known[o.id] && !app.auto;
    this.el.hidden = false; this.el.dataset.game = o.id; this.el.dataset.state = 'play';
    this.body = h('div#l-body'); this.side = h('div#l-side'); this.status = h('div#l-status', { role: 'status' }); this.score = h('div#l-score'); this.acts = h('div#l-acts');
    fill(this.el, h('header#l-head', ibtn('menu', 'Menu', () => o.onMenu(), { id: 'l-menu' }), h('div', h('h2', this.G.name), h('small', o.label || `Against ${o.vs}`)), this.score, ibtn('book', 'Rules', () => { this.rules = !this.rules; this.draw(); }, { id: 'l-help' })),
      h('div#l-main', this.body, this.side), h('footer#l-foot', this.status, this.acts));
    app.talk.dock(this.el);
    if (o.first) app.talk.bark(ann(ANN.lesser), { now: true });
    if (this.rules) app.talk.bark(`common.lesser#${this.G.line}`, { now: !o.first });
    this.draw();
    if (app.auto || this.s.turn === 1) this.advance();
  }
  destroy() { this.dead = true; this.app.talk.dock(); clearTimeout(this.timer); this.el.hidden = true; this.el.textContent = ''; delete this.el.dataset.state; delete this.el.dataset.game; this.app.talk.quiet(); }
  get mine() { return !this.s.over && this.s.turn === 0 && !this.rules; }
  later(f, ms) { clearTimeout(this.timer); this.timer = setTimeout(() => { if (this.dead) return; if (this.app.paused) return this.later(f, 200); f(); }, this.app.quick ? 5 : ms); }

  play(m) {
    if (!this.mine) return;
    const before = this.G.result(this.s);
    if (!this.G.play(this.s, m)) { this.app.sound.play('deny'); return; }
    this.sel = -1; this.heard(0, m, before); this.advance();
  }
  heard(p, m, before) {
    const s = this.s, S = this.app.sound, who = p ? this.o.vs : 'You';
    if (s.g === 'cards') { S.play('card'); this.msg = m.t === 'call' ? `${who} called the end. One more card each.` : m.t === 'spy' ? (p ? `${who} gave up a card to see your hand.` : 'You see your rival\'s hand.') : ''; }
    else if (s.g === 'dice' || s.g === 'elements') {
      S.play(s.g === 'dice' ? 'dice' : 'card');
      if (p === 1) { const x = s.hist[s.hist.length - 1]; this.msg = s.g === 'dice' ? (x.w > 0 ? `${x.a} beats ${x.b}. You take ${x.prize}.` : x.w < 0 ? `${x.b} beats ${x.a}. ${this.o.vs} takes ${x.prize}.` : `Both ${x.a}. The prize carries over.`) : (x.w > 0 ? `${SAY[x.a + '>' + x.b]}. You win the hand.` : x.w < 0 ? `${SAY[x.b + '>' + x.a]}. ${this.o.vs} wins the hand.` : 'The same element. No score.'); if (x.w) S.play(x.w > 0 ? 'claim' : 'deny', 1, x.w > 0 ? 4 : 1); this.flash = true; }
    } else if (s.g === 'nursery') S.play(m.t === 'read' ? 'read' : m.t === 'skip' ? 'back' : 'land');
    else { const after = this.G.result(s); S.play(m.pass || m.c === -1 ? 'click' : 'stone'); this.msg = m.pass || m.c === -1 ? `${who} passed.` : ''; if (s.g === 'circle' && after[p] - before[p] > 1 && s.cap[p] > (this.cap?.[p] || 0)) { S.play('hit', 0.5); this.msg = `${who} captured ${s.cap[p] - (this.cap?.[p] || 0)}.`; } if (s.cap) this.cap = s.cap.slice(); }
  }
  advance() {
    const s = this.s;
    if (s.g === 'nursery' && s.turn === 1) { while (!s.over) this.G.play(s, this.G.ai(s, this.lv, this.r)); }
    this.draw();
    if (s.over) return this.end();
    if (s.turn === 1) this.later(() => { const before = this.G.result(s); let m = this.G.ai(s, this.lv, this.r); if (!this.G.play(s, m)) { m = this.G.moves(s)[0]; this.G.play(s, m); } this.heard(1, m, before); this.advance(); }, this.G.blind ? 450 : 650);
    else if (this.app.auto) this.later(() => this.play(this.G.ai(s, 3, this.r)), 10);
    else { const ms = this.G.moves(s); if (ms.length === 1 && ms[0].pass) this.later(() => this.play(ms[0]), 600); }
  }
  end() {
    const [a, b] = this.G.result(this.s), res = a > b ? 1 : a < b ? -1 : 0; this.res = res;
    this.app.sound.play(res > 0 ? 'good' : res < 0 ? 'bad' : 'endturn'); this.el.dataset.state = 'over'; this.el.dataset.res = res; this.draw();
  }
  finish(res) { if (this.done) return; this.done = true; this.app.talk.quiet(); this.o.onEnd(res); }

  draw() {
    const s = this.s, G = this.G, [a, b] = G.result(s), hide = s.g === 'nursery' && !s.over;
    fill(this.score, h('span', { style: { '--c': this.col[0] } }, h('i', SIGILS[0]), 'You ', h('b', hide ? '–' : fmt(a))), h('span', { style: { '--c': this.col[1] } }, h('i', SIGILS[1]), this.o.vs + ' ', h('b', hide ? '–' : fmt(b))));
    this.el.dataset.turn = this.mine ? 'me' : 'them';
    const acts = [];
    if (this.rules) {
      fill(this.body, h('div.rules', h('h3', 'How to play'), h('p', G.text), btn(s.n || s.over ? 'Back to the table' : 'Begin', () => { this.rules = false; this.app.prefs.known[s.g] = 1; this.app.savePrefs(); this.app.sound.play('open'); this.draw(); }, 'primary', { id: 'l-begin' })));
      fill(this.side); this.status.textContent = '';
    } else {
      fill(this.side); const prompt = this[s.g](acts);
      this.status.textContent = s.over ? `${this.msg ? this.msg + ' ' : ''}${this.res > 0 ? 'You win.' : this.res < 0 ? `${this.o.vs} wins.` : 'A draw.'}` : [this.msg, s.turn === 0 ? prompt : `${this.o.vs} is thinking…`].filter(Boolean).join(' ');
    }
    if (s.over && !this.rules) { acts.length = 0; if (this.o.again) acts.push(btn('Play again', () => this.o.again(this.res), '', { id: 'l-again' })); acts.push(btn('Continue', () => this.finish(this.res), 'primary', { id: 'l-done' })); }
    else if (this.o.canSkip && !s.over) acts.push(btn('Concede', () => this.finish(-1), 'ghost', { id: 'l-skip' }));
    fill(this.acts, acts);
  }

  // ------------------------------------------------------------ strategy-cards
  cards(acts) {
    const s = this.s, hand = s.hands[0].map((c, i) => [c, i]).sort((x, y) => x[0] - y[0]);
    const card = (c, o = {}) => { const su = L.suitOf(c); return h(o.tag || 'div.lc', { style: { '--c': SUIT_COL[su] }, 'aria-label': `${L.numOf(c)} of ${SUITS[su]}`, ...(o.a || {}) }, h('b', L.numOf(c)), icon('s' + su)); };
    const sel = this.sel >= 0 ? s.hands[0][this.sel] : -1;
    fill(this.body, h('div.courts', s.courts.map((k, i) => {
      const A = L.courtScore(k.side[0], k.fav), B = L.courtScore(k.side[1], k.fav), gain = sel >= 0 ? L.courtScore([...k.side[0], sel], k.fav) - A : 0;
      return h('button.court' + (A > B ? '.lead' : A < B ? '.trail' : ''), { type: 'button', style: { '--c': SUIT_COL[k.fav] }, disabled: !this.mine || sel < 0, 'aria-label': `Court of ${SUITS[k.fav]}, worth ${k.worth}. You ${A}, rival ${B}`, onclick: () => this.play({ t: 'lay', i: this.sel, k: i }) },
        h('div.pile', k.side[1].map(c => card(c))), h('div.mid', h('span.cs.them', B), h('span.cv', icon('s' + k.fav), h('b', k.worth), h('small', SUITS[k.fav])), h('span.cs.us', A, gain ? h('em', ` +${gain}`) : null)), h('div.pile', k.side[0].map(c => card(c))));
    })), h('div.lhand', hand.map(([c, i]) => card(c, { tag: 'button.lc', a: { type: 'button', disabled: !this.mine, 'aria-pressed': String(this.sel === i), onclick: () => { this.sel = this.sel === i ? -1 : i; this.app.sound.play('click'); this.draw(); } } }))));
    fill(this.side, h('h4', `${this.o.vs}'s hand`), s.seen[0] || s.over ? h('div.pile', s.hands[1].slice().sort((x, y) => x - y).map(c => card(c))) : h('p', `${s.hands[1].length} cards, hidden.`),
      h('p', `Plays left: you ${s.plays[0]}, ${this.o.vs} ${s.plays[1]}.`), h('p.fine', 'Favoured suit doubles. Pair +6. Run of three +8.'));
    if (!s.seen[0]) acts.push(btn('Spy (−1)', () => this.play({ t: 'spy', i: this.sel }), '', { id: 'l-spy', disabled: !this.mine || sel < 0, title: 'Give up this card and a point to see their hand' }));
    if (s.caller < 0 && s.plays[0] <= 3 && s.plays[0] >= 2) acts.push(btn('Call the end', () => this.play({ t: 'call' }), 'alt', { id: 'l-call', disabled: !this.mine }));
    return sel < 0 ? 'Choose a card.' : 'Choose a court.';
  }

  // ------------------------------------------------------------ precedence
  precedence() {
    const s = this.s, g = geometry(3), ms = this.mine ? this.G.moves(s) : [], R = 10, W = R * Math.sqrt(3);
    const svg = sv('svg', { viewBox: '-62 -62 124 124', class: 'hexes', role: 'group', 'aria-label': 'Precedence board' });
    for (let c = 0; c < g.n; c++) {
      const x = g.x(c) * W, y = g.y(c) * W, own = s.pcs[0].indexOf(c), foe = s.pcs[1].includes(c), mv = ms.find(m => m.i === this.sel && m.c === c);
      const pts = [0, 1, 2, 3, 4, 5].map(k => { const a = (Math.PI / 3) * k + Math.PI / 6; return `${(x + Math.cos(a) * R * 0.95).toFixed(1)},${(y + Math.sin(a) * R * 0.95).toFixed(1)}`; }).join(' ');
      const can = (own >= 0 && this.mine) || mv;
      const cell = sv('g', { class: `hx${can ? ' can' : ''}${mv ? ' mv' : ''}${s.rock[c] ? ' rock' : ''}${own >= 0 && own === this.sel ? ' sel' : ''}${s.last === c ? ' last' : ''}`, 'data-c': c, role: can ? 'button' : undefined, tabindex: can ? 0 : undefined, 'aria-label': can ? (mv ? (foe ? 'Take piece' : 'Move here') : 'Your piece') : undefined });
      cell.append(sv('polygon', { points: pts, style: s.own[c] >= 0 ? `fill:${this.col[s.own[c]]};fill-opacity:.32` : '' }));
      const gate = s.gates.indexOf(c); if (gate >= 0) cell.append(sv('circle', { cx: x, cy: y, r: 7, fill: 'none', stroke: this.col[gate], 'stroke-width': 1.6, 'stroke-dasharray': '3 2' }));
      if (s.rock[c]) cell.append(sv('path', { d: `M${x - 6},${y + 4}L${x - 2},${y - 5}L${x + 1},${y - 1}L${x + 3},${y - 3}L${x + 6},${y + 4}Z`, fill: '#8a8278', stroke: '#222', 'stroke-width': .5 }));
      if (own >= 0) cell.append(sv('path', { d: `M${x},${y - 6.5}L${x + 5.5},${y}L${x},${y + 6.5}L${x - 5.5},${y}Z`, fill: this.col[0], class: 'pc' }));
      if (foe) cell.append(sv('path', { d: `M${x},${y - 6}L${x + 6},${y + 5}L${x - 6},${y + 5}Z`, fill: this.col[1], class: 'pc' }));
      if (mv && !foe) cell.append(sv('circle', { cx: x, cy: y, r: 2.4, class: 'dot' }));
      if (can) { const go = () => { if (mv) this.play(mv); else { this.sel = this.sel === own ? -1 : own; this.app.sound.play('select'); this.draw(); } }; cell.addEventListener('click', go); cell.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); }
      svg.append(cell);
    }
    fill(this.body, svg);
    fill(this.side, h('h4', 'Moves left'), h('p.bigtxt', Math.max(0, 12 - Math.floor(s.n / 2))), h('p', `Pieces: you ${s.pcs[0].length}, ${this.o.vs} ${s.pcs[1].length}.`), h('p.fine', 'Reach the far ring to win. Take an enemy only with another of your pieces beside it.'));
    return this.sel < 0 ? 'Choose one of your pieces.' : 'Choose where to move.';
  }

  // ------------------------------------------------------------ die-matching
  dice() {
    const s = this.s, last = s.hist[s.hist.length - 1], hab = L.HABITS[s.habit];
    const tile = (v, cls = '') => h('div.tile' + cls, v);
    fill(this.body, h('div.prizes', s.prizes.map((p, i) => h('div.prize' + (i === s.n ? '.now' : i < s.n ? (s.hist[i].w > 0 ? '.won' : s.hist[i].w < 0 ? '.lost' : '.tie') : ''), h('b', i === s.n ? p + s.pot : p), h('small', i < s.n ? (s.hist[i].w > 0 ? 'You' : s.hist[i].w < 0 ? 'Lost' : 'Tie') : i === s.n ? 'Now' : 'Next')))),
      h('div.duel' + (this.flash ? '.flash' : ''), last ? [h('div', tile(last.a, last.w > 0 ? '.win' : ''), h('small', 'You')), h('span.v', 'against'), h('div', tile(last.b, last.w < 0 ? '.win' : ''), h('small', this.o.vs))] : s.bid[0] ? h('div', tile(s.bid[0]), h('small', 'Committed')) : h('p', 'The first prize is on the table.')),
      h('div.lhand', s.tiles[0].map(v => btn(v, () => this.play({ v }), 'tile', { disabled: !this.mine, 'aria-label': `Commit ${v}` }))));
    this.flash = false;
    fill(this.side, h('h4', `Habit: ${hab.name}`), h('p', hab.text), h('h4', 'Their tiles'), h('div.mini', s.tiles[1].map(v => h('span', v))), h('p.fine', 'Higher wins, but 1 topples 6.'));
    return 'Commit a tile.';
  }

  // ------------------------------------------------------------ nursery
  nursery(acts) {
    const s = this.s, S = s.side[0], done = s.over || Object.keys(S.beds).length === 4, left = done ? [] : L.nurseryLeft(s, 0), st = done ? null : STRAINS[s.offer[S.i]];
    const form = (i, b) => KINDS[K[BLOOMS[i][b]]];
    const bed = (b, who) => { const i = s.side[who].beds[b]; return i === undefined ? h('small', 'Empty') : s.over ? [icon(form(i, b).id), h('b', form(i, b).name), h('small', L.crop(i, b))] : [icon('seed'), h('b', 'Planted')]; };
    fill(this.body,
      done ? h('div.harvest', h('h4', `${this.o.vs}'s garden`), h('div.beds', L.PLOTS.map(b => h('div.bed.' + b, h('span.bn', PLOT[b]), bed(b, 1))))) :
        h('div.seedbox', icon('seed', 'big'), h('div', h('h4', `Seed ${S.i + 1} of 5`), h('b', left.length === 1 ? `${STRAINS[left[0]].name} strain` : left.map(i => STRAINS[i].name).join(' or '))),
          h('div.signs', SENSES.map((X, j) => ((S.kn[S.i] >> j) & 1 ? h('span', h('small', X.name), X.v[st[X.id]]) : btn([h('small', X.name), 'Read'], () => this.play({ t: 'read', j }), 'sign', { disabled: !this.mine || S.reads <= 0 || left.length < 2 }))))),
      s.over ? h('h4', 'Your garden') : null,
      h('div.beds', L.PLOTS.map(b => {
        if (S.beds[b] !== undefined || done) return h('div.bed.full.' + b, h('span.bn', PLOT[b]), bed(b, 0));
        const fs = [...new Set(left.map(i => form(i, b)))];
        return h('button.bed.' + b, { type: 'button', disabled: !this.mine, onclick: () => this.play({ t: 'plant', b }) }, h('span.bn', PLOT[b]), fs.map(f => h('span.f' + (f.id === 'fodder' ? '.poor' : ''), icon(f.id), f.name, h('small', f.val))));
      })));
    fill(this.side, h('h4', 'Readings left'), h('p.bigtxt', S.reads), h('p.fine', 'Two signs reveal a strain. Both gardeners get the same seeds.'));
    if (!done) acts.push(btn('Let it go', () => this.play({ t: 'skip' }), '', { id: 'l-pass', disabled: !this.mine || !S.skip }));
    return 'Read the seed, or plant it.';
  }

  // ------------------------------------------------------------ encirclement
  circle(acts) {
    const s = this.s, ok = new Set(this.mine ? this.G.moves(s).map(m => m.c) : []), ter = L.territory(s.b);
    fill(this.body, h('div.grid', s.b.map((v, c) => h('button.pt' + (v >= 0 ? '.p' + v : ter[c] >= 0 ? '.t' + ter[c] : '') + (c === s.last ? '.last' : ''), { type: 'button', disabled: !ok.has(c), 'aria-label': `Row ${1 + ((c / L.GW) | 0)}, column ${1 + (c % L.GW)}${v === 0 ? ', yours' : v === 1 ? ', theirs' : ''}`, style: { '--c': this.col[v >= 0 ? v : Math.max(0, ter[c])] }, onclick: () => this.play({ c }) }, v >= 0 ? h('i', SIGILS[v]) : null))));
    fill(this.side, h('h4', 'Stones left'), h('p.bigtxt', Math.max(0, s.left[0])), h('p', `Captures: you ${s.cap[0]}, ${this.o.vs} ${s.cap[1]}.`), h('p.fine', `${this.o.vs} receives 2 points for moving second.`));
    acts.push(btn('Pass', () => this.play({ c: -1 }), '', { id: 'l-pass', disabled: !this.mine }));
    return 'Place a stone.';
  }

  // ------------------------------------------------------------ elements
  elements() {
    const s = this.s, last = s.hist[s.hist.length - 1];
    const tok = (e, cls = '') => h('div.el' + cls, { style: { '--c': ELEMENTS[e].color } }, icon(ELEMENTS[e].id), h('small', ELEMENTS[e].name));
    const beats = e => [0, 1, 2, 3, 4].filter(f => L.duel(e, f) > 0).map(f => ELEMENTS[f].name).join(', ');
    fill(this.body, h('div.hist', [...Array(7)].map((_, i) => { const x = s.hist[i]; return h('span' + (x ? (x.w > 0 ? '.won' : x.w < 0 ? '.lost' : '.tie') : i === s.n ? '.now' : ''), x ? (x.w > 0 ? 'W' : x.w < 0 ? 'L' : '=') : i + 1); })),
      h('div.duel' + (this.flash ? '.flash' : ''), last ? [h('div', tok(last.a, last.w > 0 ? '.win' : ''), h('small', 'You')), h('span.v', 'against'), h('div', tok(last.b, last.w < 0 ? '.win' : ''), h('small', this.o.vs))] : h('p', 'Seven hands. Choose in secret.')),
      h('div.lhand.els', [0, 1, 2, 3, 4].map(e => h('button.el', { type: 'button', style: { '--c': ELEMENTS[e].color }, disabled: !this.mine || !s.use[0][e], onclick: () => this.play({ e }), title: `Overcomes ${beats(e)}` }, icon(ELEMENTS[e].id), h('b', ELEMENTS[e].name), h('small', '●'.repeat(s.use[0][e]) || '–'), h('em', `beats ${beats(e)}`)))));
    this.flash = false;
    fill(this.side, h('h4', 'Their habit'), h('p', `Favours ${ELEMENTS[s.fav].name} at first, then tends to counter whatever you showed last.`), h('h4', 'Their elements'), h('div.mini', [0, 1, 2, 3, 4].map(e => h('span', { style: { color: ELEMENTS[e].color } }, icon(ELEMENTS[e].id), s.use[1][e]))), h('p.fine', s.run[0] ? 'Your next win scores 2.' : s.run[1] ? 'Their next win scores 2.' : 'A second win in a row scores 2.'));
    return 'Choose an element.';
  }
}

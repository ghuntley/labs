// Draws the puzzles and deductions of trials.js as panels of buttons.
import { keyName } from './input.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, at = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); parent?.append(e); return e; };

const INFO = {
  cipher: ['Cipher', 'Turn the rings until every mark points up. The outer ring drags the middle one with it.'],
  chart: ['Star chart', 'Plot a course through the beacon to the far star without running out of fuel. Numbers are the cost of each jump.'],
  glyph: ['Glyphs', 'Watch the glyphs, then repeat them in order.'],
  druaja: ['Druaja', 'Bring your emperor to the centre. Shift the walls to open new ways, and keep clear of the patrolling cataphract.'],
  deduce: ['Deduction', 'Pair the clues that belong together.'],
};
const GLYPHS = ['M12 3 L21 19 H3 Z', 'M12 2 L22 12 L12 22 L2 12 Z', 'M12 3 a9 9 0 1 0 .01 0 Z', 'M4 4 H20 V20 H4 Z'];

export class Board {
  constructor(prefs) { this.prefs = prefs; this.root = $('board'); this.body = $('boardbody'); this.t = null; }
  press(i, d) { this.onPress?.(i, d); }
  btn(parent, cls, text, i, d, label) {
    const b = el('button', cls, text); b.dataset.cell = i;
    if (label) b.setAttribute('aria-label', label);
    b.onclick = e => { e.stopPropagation(); b.blur(); this.press(i, d); };
    parent.append(b); return b;
  }
  keys(dev) {
    const k = a => keyName(this.prefs.keys[a][0]);
    if (dev === 'touch') return { cipher: 'Tap a ring or its arrows.', chart: 'Tap a star. Tap one behind you to turn back.', glyph: 'Tap the glyphs.', druaja: 'Tap a lit square to move.', deduce: 'Tap two clues.' }[this.t.kind];
    const pad = dev === 'pad', A = pad ? 'A' : k('use'), B = pad ? 'B' : k('alt'), M = pad ? 'D-pad' : 'Arrows';
    return { cipher: `${M} up and down to choose a ring, left and right to turn it.`, chart: `${M} to choose, ${A} to jump, ${B} to turn back.`, glyph: `${M} or 1–4.`, druaja: `${M} to move, ${A} to shift, ${B} to start over.`, deduce: `${M} and ${A}, or 1–9.` }[this.t.kind];
  }

  update(g, dev) {
    const t = g.board;
    if (t?.done) $('hud').dataset.solved = t.kind;
    // the board steps aside while a connection is explained
    if (!t || g.talk) { if (!this.root.hidden) { this.root.hidden = true; $('hud').classList.remove('boarding'); } if (!g.trial) this.t = null; return; }
    if (this.root.hidden) { this.root.hidden = false; $('hud').classList.add('boarding'); }
    if (t !== this.t) {
      this.t = t; this.rev = -1; this.miss = t.miss; this.note = ''; this.body.textContent = ''; $('boardfoot').textContent = '';
      this.root.dataset.kind = t.kind; $('hud').dataset.solved = ''; $('boardkicker').textContent = INFO[t.kind][0]; $('boardtitle').textContent = g.st.o;
      this['make_' + t.kind](t);
    }
    if (t.miss > this.miss) {
      this.miss = t.miss; this.noteAt = t.rev; this.note = t.why || { glyph: 'Not quite. Watch again.', deduce: 'Those do not belong together.' }[t.kind] || '';
      this.root.classList.remove('jolt'); void this.root.offsetWidth; this.root.classList.add('jolt');
    }
    const key = `${t.rev}|${dev}`;
    if (key === this.rev) return;
    this.rev = key; this.cursor = dev !== 'touch';
    const status = this['draw_' + t.kind](t);
    $('boardhelp').textContent = `${INFO[t.kind][1]} ${this.keys(dev)}`;
    const bad = !t.done && !!this.note && t.rev - this.noteAt < (t.kind === 'glyph' ? 2 : 1);
    $('boardnote').textContent = t.done ? (t.kind === 'druaja' ? 'The centre is yours' : 'Solved') : bad ? this.note : status;
    $('boardnote').classList.toggle('bad', bad);
    this.root.classList.toggle('solved', t.done);
  }

  // ------------------------------------------------------------------ cipher
  make_cipher(t) {
    const wrap = el('div', 'cipher'), s = svg('svg', { viewBox: '-110 -118 220 228', 'aria-hidden': 'true' }, wrap);
    svg('path', { d: 'M-8 -116 H8 L0 -104 Z', class: 'notch' }, s);
    this.rings = [88, 62, 36].map((r, i) => {
      const g = svg('g', { class: 'ring' }, s), turn = svg('g', { class: 'turn' }, g);
      svg('circle', { r, class: 'band' }, turn);
      for (let k = 0; k < t.N; k++) {
        const a = k / t.N * Math.PI * 2, x = Math.sin(a) * r, y = -Math.cos(a) * r;
        if (k === 0) svg('path', { d: `M0 ${-r - 10} L8 ${-r} L0 ${-r + 10} L-8 ${-r} Z`, class: 'gem' }, turn);
        else svg('circle', { cx: x, cy: y, r: k % 2 ? 2.5 : 4, class: 'pip' }, turn);
      }
      g.addEventListener('click', () => this.press(i, 1));
      g.addEventListener('contextmenu', e => { e.preventDefault(); this.press(i, -1); });
      return { g, turn, ang: t.rings[i] * 45, at: t.rings[i] };
    });
    const side = el('div', 'ringctl');
    this.ctl = ['Outer', 'Middle', 'Inner'].map((n, i) => {
      const r = el('div', 'row'); this.btn(r, '', '◀', i, -1, `Turn the ${n.toLowerCase()} ring left`); r.append(el('span', '', n)); this.btn(r, '', '▶', i, 1, `Turn the ${n.toLowerCase()} ring right`);
      side.append(r); return r;
    });
    wrap.append(side); this.body.append(wrap);
  }
  draw_cipher(t) {
    this.rings.forEach((R, i) => {
      const v = t.rings[i]; let d = (v - R.at + t.N) % t.N; if (d > t.N / 2) d -= t.N;
      R.at = v; R.ang += d * 360 / t.N; R.turn.style.transform = `rotate(${R.ang}deg)`;
      R.g.classList.toggle('ok', v === 0); R.g.classList.toggle('cur', this.cursor && t.cur === i); this.ctl[i].classList.toggle('cur', this.cursor && t.cur === i);
    });
    return `${t.rings.filter(v => !v).length} of 3 aligned`;
  }

  // ------------------------------------------------------------------ chart
  make_chart(t) {
    const c = el('div', 'chart'), s = svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, c);
    this.edges = Object.keys(t.cost).map(k => {
      const [a, b] = k.split('-').map(Number), A = t.stars[a], B = t.stars[b];
      const line = svg('line', { x1: A.x * 100, y1: A.y * 100, x2: B.x * 100, y2: B.y * 100, 'vector-effect': 'non-scaling-stroke' }, s);
      const u = A.c === B.c ? 0.5 : Math.abs(A.y - B.y) < 0.15 ? 0.5 : A.y < B.y ? 0.36 : 0.64, n = el('span', 'cost', String(t.cost[k]));
      n.style.left = (A.x + (B.x - A.x) * u) * 100 + '%'; n.style.top = (A.y + (B.y - A.y) * u) * 100 + '%'; c.append(n);
      return { a, b, line, n };
    });
    this.stars = t.stars.map((S, i) => {
      const kind = i === t.goal ? 'goal' : i === t.beacon ? 'beacon' : i === 0 ? 'home' : '';
      const b = this.btn(c, 'star ' + kind, kind === 'goal' ? '✦' : kind === 'beacon' ? '◆' : '', i, undefined, kind === 'goal' ? 'Destination' : kind === 'beacon' ? 'Beacon' : i ? `Star ${i}` : 'Start');
      b.style.left = S.x * 100 + '%'; b.style.top = S.y * 100 + '%'; return b;
    });
    this.body.append(c);
    this.btn($('boardfoot'), '', 'Start over', 0);
  }
  draw_chart(t) {
    const next = t.done ? [] : t.next();
    this.stars.forEach((b, i) => {
      const on = t.path.includes(i), can = next.includes(i);
      b.classList.toggle('on', on); b.classList.toggle('can', can); b.classList.toggle('at', i === t.at); b.classList.toggle('cur', this.cursor && can && t.cur === i);
      b.disabled = !on && !can;
    });
    for (const e of this.edges) {
      const i = t.path.indexOf(e.a), j = t.path.indexOf(e.b), on = i >= 0 && j >= 0 && Math.abs(i - j) === 1;
      const can = (e.a === t.at && next.includes(e.b)) || (e.b === t.at && next.includes(e.a));
      for (const o of [e.line, e.n]) { o.classList.toggle('on', on); o.classList.toggle('can', can); }
    }
    return `Fuel ${t.fuel - t.used()} of ${t.fuel}${t.path.includes(t.beacon) ? ' · beacon passed' : ''}`;
  }

  // ------------------------------------------------------------------ glyph
  make_glyph() {
    const c = el('div', 'glyphs');
    this.glyphs = GLYPHS.map((d, i) => { const b = this.btn(c, 'g' + i, '', i, undefined, `Glyph ${i + 1}`); svg('path', { d }, svg('svg', { viewBox: '0 0 24 24' }, b)); b.append(el('kbd', '', String(i + 1))); return b; });
    this.body.append(c);
  }
  draw_glyph(t) {
    this.glyphs.forEach((b, i) => { b.classList.toggle('lit', t.lit === i); b.classList.toggle('wait', t.show); });
    return t.show ? 'Watch' : `Repeat · ${t.i} of ${t.len}`;
  }

  // ------------------------------------------------------------------ druaja
  make_druaja(t) {
    const c = el('div', 'druaja');
    this.cells = [];
    for (let i = 0; i < 49; i++) { const ch = t.board[(i / 7) | 0][i % 7]; this.cells.push(this.btn(c, 'cell c' + ({ '#': 'w', a: 'a', b: 'b', C: 'c' }[ch] || ((i % 7 + ((i / 7) | 0)) % 2)), '', i)); }
    this.body.append(c);
    this.shift = this.btn($('boardfoot'), 'primary', 'Shift the walls', 49); this.btn($('boardfoot'), '', 'Start over', 50);
  }
  draw_druaja(t) {
    const th = t.threat;
    this.cells.forEach((b, i) => {
      const x = i % 7, y = (i / 7) | 0, ch = t.board[y][x], me = t.me[0] === x && t.me[1] === y, foe = t.foe[0] === x && t.foe[1] === y;
      const free = t.free(x, y), can = !t.done && free && Math.abs(x - t.me[0]) + Math.abs(y - t.me[1]) === 1;
      b.classList.toggle('shut', !free); b.classList.toggle('me', me); b.classList.toggle('foe', foe); b.classList.toggle('can', can);
      b.classList.toggle('threat', !t.done && th[0] === x && th[1] === y && !foe);
      b.textContent = me ? '♛' : foe ? '♞' : ch === 'C' ? '◎' : '';
      b.setAttribute('aria-label', me ? 'Your emperor' : foe ? 'Cataphract' : ch === 'C' ? 'Centre' : free ? 'Open square' : 'Wall');
      b.tabIndex = can || me ? 0 : -1;
    });
    this.shift.disabled = t.done || !t.apply(t.S, 4);
    return `${t.moves} move${t.moves === 1 ? '' : 's'}`;
  }

  // ------------------------------------------------------------------ deduce
  make_deduce(t) {
    const c = el('div', 'clues');
    this.clues = t.clues.map((q, i) => { const b = this.btn(c, 'clue', '', i); b.append(el('kbd', '', String(i + 1)), el('span', '', q.t)); return b; });
    this.body.append(c);
  }
  draw_deduce(t) {
    this.clues.forEach((b, i) => {
      const q = t.clues[i]; b.disabled = !!q.done;
      b.classList.toggle('done', !!q.done); b.classList.toggle('on', t.pick === i); b.classList.toggle('cur', this.cursor && t.cur === i && !q.done); b.classList.toggle('hint', !q.done && q.i === t.hint);
      b.setAttribute('aria-pressed', String(t.pick === i));
    });
    return `${t.got} of ${t.need} connections`;
  }
}

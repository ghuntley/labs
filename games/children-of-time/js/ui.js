// DOM helpers and the puzzle board.
import { HELP, shift } from './puzzle.js';

export const $ = id => document.getElementById(id);
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'on') e.addEventListener('click', v); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }
  e.append(...kids.filter(k => k != null && k !== false)); return e;
}
const SVG = 'http://www.w3.org/2000/svg';
const sv = (tag, a = {}, ...kids) => { const e = document.createElementNS(SVG, tag); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e; };
export const fmt = n => Math.round(n).toLocaleString('en-US');

const NAMES = { route: 'Find a path', tune: 'Tune the signal', decode: 'Decipher', math: 'The numbers', deduce: 'Reason it out', sequence: 'In the right order', weave: 'Weave', command: 'Council' };

export class Board {
  constructor(root, onAct) { this.root = root; this.onAct = onAct; }
  open(S) { this.S = S; this.ver = -1; this.built = -1; this.root.hidden = false; this.root.replaceChildren(); this.draw(); }
  close() { this.root.hidden = true; this.S = null; }
  act(a, v) { if (!this.S) return; const m = this.S.mistakes; this.S.act(a, v); this.onAct(); this.draw(); if (this.S && this.S.mistakes > m) { this.root.classList.remove('shake'); void this.root.offsetWidth; this.root.classList.add('shake'); } }
  hint() {
    const S = this.S; if (!S) return; S.score = Math.max(0, S.score - 30); S.mistakes++;
    if (S.type === 'tune') { S.act('f', S.tf); this.act('a', S.ta); return; }
    if (S.type === 'decode') { this.act('shift', -S.key); return; }
    if (S.type === 'route') { const [, c] = S.solve(); for (let i = 0; i < 4 && S.state === 'play' && S.g.cells[c] !== S.g.sol[c]; i++) S.act('turn', c); this.onAct(); this.draw(); return; }
    const m = S.solve(); if (m) this.act(...m);
  }
  key(code) {
    const S = this.S; if (!S) return false; const n = /^(Digit|Numpad)([1-9])$/.exec(code);
    if (n) { const i = +n[2] - 1; if (S.opts) this.act('pick', i); else if (S.type === 'command') this.act('add', i); else if (S.type === 'weave') this.act('node', i); return true; }
    if (S.type === 'decode') { if (code === 'ArrowLeft' || code === 'KeyA') this.act('shift', -1); else if (code === 'ArrowRight' || code === 'KeyD') this.act('shift', 1); else return false; return true; }
    return false;
  }
  draw() {
    const S = this.S; if (!S) return;
    if (S.type === 'tune') this.wave();
    if (this.ver === S.ver) return; this.ver = S.ver;
    if (S.state !== 'play') { this.root.querySelectorAll('button,input').forEach(b => b.disabled = true); return; }
    if (S.type === 'tune' && this.built === S.round) { this.syncTune(); return; }
    this.built = S.round;
    const focus = document.activeElement?.dataset?.k;
    const task = S.tasks[S.round];
    const body = this[S.type](S, task);
    const last = S.type === 'command' ? body.pop() : null;
    const foot = el('footer', {}, el('span', {}, S.type === 'command' ? `Turn ${S.turn + 1}` : S.rounds > 1 ? `${S.round + 1} of ${S.rounds}` : ''), last, el('button', { id: 'hint', className: 'ghost', on: () => this.hint() }, 'Hint'));
    this.root.replaceChildren(el('h3', {}, S.type !== 'deduce' && S.type !== 'sequence' && S.type !== 'command' && task ? task.t : NAMES[S.type]), el('p', { className: 'help' }, HELP[S.type]), ...body, foot);
    if (focus) this.root.querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
  }
  btn(k, label, on, o = {}) { return el('button', { 'data-k': k, on, ...o }, label); }
  options(S, cls = '') {
    return el('div', { className: 'opts ' + cls }, ...S.opts.map((o, i) => {
      const bad = o.bad && S.type !== 'sequence';
      return el('button', { 'data-k': 'o' + i, className: o.used ? 'used' : bad ? 'bad' : '', disabled: !!(o.used || bad), on: () => this.act('pick', i) }, el('kbd', {}, String(i + 1)), ' ', o.used ? '✓ ' : bad ? '✗ ' : '', o.w);
    }));
  }
  deduce(S) { return [el('div', { className: 'q' }, S.q), this.options(S)]; }
  math(S) { return [el('div', { className: 'seq' }, ...S.seq.map(n => el('span', {}, String(n))), el('span', {}, '?')), this.options(S, 'grid2'), S.opts.some(o => o.bad) ? el('p', { className: 'help' }, `Clue: ${S.why}.`) : '']; }
  sequence(S) { return [this.options(S)]; }
  decode(S) {
    return [el('div', { className: 'cipher', id: 'cipher' }, shift(S.plain, S.key)),
      el('div', { className: 'wheel' }, this.btn('l', '◀', () => this.act('shift', -1), { 'aria-label': 'Turn wheel left' }), el('output', {}, `Key ${((S.key % 26) + 26) % 26}`), this.btn('r', '▶', () => this.act('shift', 1), { 'aria-label': 'Turn wheel right' })),
      el('div', { className: 'wheel', style: 'margin-top:10px' }, this.btn('ok', 'Confirm reading', () => this.act('ok'), { className: 'primary' }))];
  }
  route(S) {
    const { n, cells, lit, r0, r1 } = S.g, g = el('div', { className: 'route', style: `grid-template-columns:repeat(${n},1fr)` });
    const D = { 1: 'M50 50V0', 2: 'M50 50H100', 4: 'M50 50V100', 8: 'M50 50H0' };
    cells.forEach((m, i) => g.append(el('button', { 'data-k': 'c' + i, className: lit.has(i) ? 'lit' : '', 'aria-label': `Tile ${i + 1}${lit.has(i) ? ', connected' : ''}`, on: () => this.act('turn', i) }, sv('svg', { viewBox: '0 0 100 100' }, sv('path', { d: [1, 2, 4, 8].filter(b => m & b).map(b => D[b]).join('') })))));
    g.append(el('span', { className: 'io', style: `left:-20px;top:${(r0 + 0.5) / n * 100}%` }, '▶'), el('span', { className: 'io', style: `right:-20px;top:${(r1 + 0.5) / n * 100}%` }, '◎'));
    return [g];
  }
  tune(S) {
    this.cv = el('canvas', { width: 400, height: 150 });
    const sl = (k, label) => { const i = el('input', { type: 'range', min: 0, max: 1000, value: S[k] * 1000, id: 'tune-' + k }); i.addEventListener('input', () => { S.act(k, i.value / 1000); }); return el('label', {}, label, i); };
    this.lockBar = el('i'); this.tuneMsg = el('p', { className: 'help' }, 'Searching…');
    const out = [this.cv, sl('f', 'Frequency'), sl('a', 'Strength'), el('div', { className: 'bar' }, this.lockBar), this.tuneMsg];
    this.wave(); return out;
  }
  syncTune() { $('tune-f').value = this.S.f * 1000; $('tune-a').value = this.S.a * 1000; }
  wave() {
    const S = this.S, c = this.cv; if (!c || S.state !== 'play') return; const g = c.getContext('2d'), w = c.width, h = c.height;
    g.clearRect(0, 0, w, h);
    const plot = (f, a, col, lw, noise) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); for (let x = 0; x <= w; x += 3) { const y = h / 2 + Math.sin(x / w * (4 + f * 22) + S.t * 3) * (8 + a * 55) + (Math.random() - 0.5) * noise; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); };
    const near = Math.max(0, 1 - S.err * 3);
    plot(S.tf, S.ta, `rgba(127,212,255,${0.35 + near * 0.6})`, 4, (1 - near) * 30);
    plot(S.f, S.a, S.lock > 0 ? '#8fe8b8' : '#e8c27a', 2, 0);
    if (this.lockBar) { this.lockBar.style.transform = `scaleX(${Math.min(1, S.lock / 0.8)})`; const m = S.lock > 0 ? 'Locked. Hold steady…' : `Signal strength ${Math.round(near * 100)}%`; if (this.tuneMsg.textContent !== m) this.tuneMsg.textContent = m; }
  }
  weave(S) {
    const P = S.g.v.map(([x, y]) => [12 + x * 76, 12 + y * 76]), s = sv('svg', { viewBox: '0 0 100 100', class: 'weave' });
    const can = new Set();
    S.g.e.forEach(([a, b], i) => { const on = S.used.has(i); if (!on) { if (a === S.at) can.add(b); if (b === S.at) can.add(a); } s.append(sv('line', { x1: P[a][0], y1: P[a][1], x2: P[b][0], y2: P[b][1], class: on ? 'on' : '' })); });
    P.forEach(([x, y], i) => {
      const g = sv('g', { class: i === S.at ? 'at' : can.has(i) ? 'can' : '', tabindex: 0, role: 'button', 'aria-label': `Anchor ${i + 1}`, 'data-k': 'n' + i }, sv('circle', { cx: x, cy: y, r: 9, style: 'fill:transparent;stroke:none' }), sv('circle', { cx: x, cy: y, r: 5 }), sv('text', { x, y: y + 2, 'text-anchor': 'middle', 'font-size': 5.5, fill: i === S.at ? '#000' : '#fff' }));
      g.lastChild.textContent = i + 1;
      g.addEventListener('click', () => this.act('node', i)); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); this.act('node', i); } });
      s.append(g);
    });
    return [s, el('div', { className: 'wheel' }, el('span', { className: 'help' }, S.stuck && S.at >= 0 ? 'The thread is stuck. Start again.' : `${S.used.size} of ${S.g.e.length} strands`), this.btn('reset', 'Start again', () => this.act('reset')))];
  }
  command(S) {
    const bar = (v, cls = '', w) => el('div', { className: 'bar ' + cls }, w != null ? el('b', { style: `transform:scaleX(${w})` }) : null, el('i', { style: `transform:scaleX(${Math.min(1, v)})` }));
    const pr = bar(S.pressure / S.limit); pr.firstChild.style.background = 'var(--red)';
    return [el('div', { className: 'help' }, `Pressure ${S.pressure}/${S.limit}. Each turn adds 1; an unguarded threat adds 3 more.`), pr,
      ...S.fronts.map(f => {
        const th = f.i === S.threat && !f.done;
        return el('div', { className: 'front' + (th ? ' threat' : '') + (f.done ? ' done' : '') }, el('b', {}, (f.done ? '✓ ' : '') + f.t), el('p', {}, f.d),
          th ? el('div', { className: 'warn' }, `⚠ Threatened: commit at least ${S.guard}`) : null,
          f.done ? null : el('div', { className: 'row' }, this.btn('s' + f.i, '−', () => this.act('sub', f.i), { disabled: !f.put, 'aria-label': 'Withdraw from ' + f.t }), bar(f.got / f.need, 'hp', (f.got + f.put) / f.need), el('span', {}, `${f.got + f.put}/${f.need}`), this.btn('a' + f.i, '+', () => this.act('add', f.i), { disabled: !S.left || f.got + f.put >= f.need, 'aria-label': 'Commit to ' + f.t })));
      }),
      el('div', { className: 'commit' }, el('span', { className: 'pips', 'aria-label': `${S.left} left` }, '●'.repeat(S.left) + '○'.repeat(S.res - S.left)), this.btn('end', 'Commit', () => this.act('end'), { className: 'primary', id: 'commit' }))];
  }
}

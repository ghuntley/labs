// Desk missions: ciphers, networks and odd jobs, drawn with DOM and canvas.
import { h, btn, text } from './dom.js';
import * as C from '../core/crypto.js';
import { PARTS, SEA } from '../core/games/haven.js';

const range = n => Array.from({ length: n }, (_, i) => i);
const stat = (k, v, cls = '') => h('div.stat' + (cls ? '.' + cls : ''), h('span', k), h('b', v));
const stats = (...s) => h('div.stats', s);
const bar = (v, cls = '') => h('div.bar' + (cls ? '.' + cls : ''), h('i', { style: `width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%` }));
const opts = (list, fn, label = x => x) => h('div.opts', list.map((o, i) => btn([h('kbd', i + 1), label(o, i)], () => fn(o, i), 'opt')));
const pickKey = (code, n) => { const m = /^(Digit|Numpad)([1-9])$/.exec(code); return m && +m[2] <= n ? +m[2] - 1 : -1; };
const letterOf = code => (/^Key[A-Z]$/.test(code) ? code[3] : null);
const words = (s, f) => { let i = 0, li = 0; return h('div.cipher', s.split(' ').map(w => { const el = h('span.word', [...w].map(c => f(c, i++, C.isL(c) ? li++ : -1))); i++; return el; })); };

function canvas(w, hgt, cls = 'board') { const c = h('canvas.' + cls.replace(' ', '.'), { width: w, height: hgt }); c.style.aspectRatio = `${w}/${hgt}`; c.style.setProperty('--ar', w / hgt); c.style.setProperty('--cw', w + 'px'); return c; }
const at = (c, e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };

const V = {
  subst: {
    draw(m, A) {
      const used = new Set(Object.values(m.guess));
      return [words(m.cipher, c => { const g = m.guess[c], fx = m.fixed.has(c); return h('button.cell' + (fx ? '.ok' : g ? '.no' : '') + (c === m.sel ? '.sel' : ''), { type: 'button', disabled: fx, onclick: () => A('pick', c), 'aria-label': `Symbol ${m.label[c]}` }, h('small', m.label[c]), h('b', g || '·')); }),
        h('div.freq', m.freq.map(([c, n]) => h('button.chip' + (m.fixed.has(c) ? '.ok' : '') + (c === m.sel ? '.sel' : ''), { type: 'button', disabled: m.fixed.has(c), onclick: () => A('pick', c) }, `${m.label[c]}×${n}`, m.fixed.has(c) ? ` = ${m.guess[c]}` : ''))),
        h('div.keys', [...C.A].map(l => btn(l, () => A('set', l), used.has(l) ? 'key used' : 'key')))];
    },
    key(m, A, code) { const l = letterOf(code); if (l) return A('set', l), true; },
  },
  wheels: {
    draw(m, A, S) {
      S.w = Math.min(S.w || 0, m.wheels.length - 1); if (m.wheels[S.w].locked) S.w = m.wheels.findIndex(w => !w.locked);
      const out = m.text; let crib = m.crib || '';
      const head = m.digits ? [h('div.lbl', 'Target keystream'), h('div.mono.big', m.target), h('div.lbl', 'Generated'), h('div.mono.big', [...m.now].map((c, i) => h('span' + (c === m.target[i] ? '.okc' : '.dim'), c)))]
        : [h('div.lbl', 'Intercept'), h('div.mono.dim', m.cipher), h('div.lbl', ['Crib: ', h('b', crib)])];
      return [head, h('div.lbl', 'Plaintext'), words(out, (c, i, li) => h('span.cell' + ((m.digits ? c === m.plain[i] : i < crib.length && c === crib[i]) ? '.ok' : '') + (!m.digits && m.group && m.group(li) === S.w ? '.sel' : ''), h('b', c))),
        h('div.wheels' + (m.rotor ? '.rotor' : ''), m.wheels.map((w, i) => h('div.wheel' + (i === S.w ? '.sel' : '') + (w.locked ? '.locked' : ''),
          btn('▲', () => { S.w = i; A('turn', i, 1); }, 'sm', { disabled: !!w.locked, 'aria-label': `${w.label} up` }), h('output', w.show(w.v)),
          btn('▼', () => { S.w = i; A('turn', i, -1); }, 'sm', { disabled: !!w.locked, 'aria-label': `${w.label} down` }), h('small', w.locked ? 'Known' : w.label))))];
    },
    key(m, A, code, S) {
      const free = m.wheels.map((w, i) => i).filter(i => !m.wheels[i].locked); let k = Math.max(0, free.indexOf(S.w));
      if (code === 'ArrowLeft' || code === 'ArrowRight') { S.w = free[(k + (code === 'ArrowLeft' ? free.length - 1 : 1)) % free.length]; return 'redraw'; }
      if (code === 'ArrowUp' || code === 'ArrowDown') return A('turn', free[k], code === 'ArrowUp' ? 1 : -1), true;
    },
  },
  morse: {
    draw(m, A, S) {
      const sym = c => [...c].map(s => h('i.' + (s === '.' ? 'dit' : 'dah')));
      S.lamp = h('div.lamp'); S.tape = h('div.tape', m.send ? sym(m.buf) : sym(m.code));
      return [h('div.cipher', h('span.word', [...m.word].map((c, i) => h('span.cell' + (i < m.i ? '.ok' : i === m.i ? '.sel' : ''), h('b', i < m.i || m.send ? c : '·'))))),
        h('div.signal', S.lamp, S.tape),
        m.send ? [h('div.lbl', `Pattern for ${m.cur || ''}`), h('div.tape.ghost', sym(m.code)), h('div.row', btn('• Dit', () => A('key', '.'), 'big', { title: 'Z or ←' }), btn('— Dah', () => A('key', '-'), 'big', { title: 'X or →' }))]
          : [opts(m.opts, c => A('pick', c), c => [h('b', c), h('span.tape.mini', sym(C.MORSE[c]))]), btn('Replay signal', () => A('replay'), 'ghost')]];
    },
    frame(m, S, dt) {
      if (m.send || !S.lamp) return; S.mt = (S.mt ?? -0.25) + dt; let t = S.mt / 0.09, on = false, k = -1;
      [...m.code].forEach((c, i) => { const d = c === '.' ? 1 : 3; if (t >= 0 && t < d) { on = true; k = i; } if (t >= d) S.tape.children[i]?.classList.add('past'); t -= d + 1; });
      S.lamp.classList.toggle('on', on); [...S.tape.children].forEach((e, i) => e.classList.toggle('on', i === k));
    },
    event(m, S, e) { if (e.type === 'morse') S.mt = -0.25; },
    key(m, A, code) {
      if (m.send) { if (['KeyZ', 'ArrowLeft', 'Period', 'KeyJ'].includes(code)) return A('key', '.'), true; if (['KeyX', 'ArrowRight', 'Minus', 'KeyK'].includes(code)) return A('key', '-'), true; return; }
      const l = letterOf(code); if (l && m.opts.includes(l)) return A('pick', l), true; const i = pickKey(code, 4); if (i >= 0) return A('pick', m.opts[i]), true; if (code === 'Space') return A('replay'), true;
    },
  },
  pad: {
    draw(m, A) {
      const row = (lbl, s, f) => h('div.padrow', h('span.lbl', lbl), [...s].map((c, i) => h('span.cell' + (i === m.i ? '.sel' : i < m.i ? '.ok' : ''), h('b', f ? f(c, i) : c), h('small', f && i >= m.i ? '' : C.num(c) + 1))));
      const i = Math.min(m.i, m.plain.length - 1);
      return [row('Message', m.plain), row('+ Key', m.key), row('= Cipher', m.out, (c, k) => (k < m.i ? c : '?')),
        h('p.sum', `${m.plain[i]} (${C.num(m.plain[i]) + 1}) + ${m.key[i]} (${C.num(m.key[i]) + 1}) = ${C.num(m.plain[i]) + C.num(m.key[i]) + 2}${C.num(m.plain[i]) + C.num(m.key[i]) + 2 > 26 ? ' − 26' : ''}`),
        m.over ? null : opts(m.opts, c => A('pick', c)), h('div.alphabet', [...C.A].map((c, k) => h('span', h('b', c), k + 1)))];
    },
    key(m, A, code) { const l = letterOf(code); if (l && m.opts.includes(l)) return A('pick', l), true; const i = pickKey(code, 4); if (i >= 0) return A('pick', m.opts[i]), true; },
  },
  cards: {
    draw(m, A) {
      const a = m.deck.indexOf(C.JA), b = m.deck.indexOf(C.JB), lo = Math.min(a, b), hi = Math.max(a, b);
      const card = (c, cls = '') => h('div.pcard' + (c > 52 ? '.joker' : (c > 13 && c <= 39) ? '.red' : '') + cls, C.cardName(c));
      const i = Math.min(m.i, m.plain.length - 1);
      return [h('div.deck', m.deck.map((c, k) => h('i' + (c === C.JA ? '.ja' : c === C.JB ? '.jb' : k < lo ? '.s1' : k > hi ? '.s3' : '.s2'), { title: C.cardName(c) }))),
        h('div.row.cardsrow', h('div', h('small', 'Top'), card(m.deck[0])), h('div', h('small', `Card ${a + 1}`), card(C.JA)), h('div', h('small', `Card ${b + 1}`), card(C.JB)), h('div', h('small', 'Bottom'), card(m.deck[53]))),
        h('ol.steps', m.steps.map((s, k) => h('li' + (k < m.s ? '.ok' : k === m.s ? '.sel' : ''), m.names[s]))),
        m.over ? h('div.mono.big.okc', m.gen ? m.cipher : m.arg) : m.reading ? [h('p.sum', m.gen ? ['Message ', h('b', `${m.plain[i]} (${C.num(m.plain[i]) + 1})`), ' + keystream ', h('b', `${m.stream[i]} (${C.num(m.stream[i]) + 1})`), ' = ?'] : ['Cipher ', h('b', `${m.cipher[i]} (${C.num(m.cipher[i]) + 1})`), ' − key ', h('b', `${m.stream[i]} (${C.num(m.stream[i]) + 1})`), ' = ?']), opts(m.opts, c => A('pick', c))]
          : opts(m.menu, s => A('step', s), s => m.names[s]),
        h('div.mono', `${m.gen ? 'Ciphertext' : 'Plaintext'}: `, h('b.okc', m.answer.slice(0, m.over ? 99 : m.i)), m.over ? '' : '·'.repeat(m.plain.length - m.i))];
    },
    key(m, A, code) { const i = pickKey(code, 4); if (i >= 0) return m.reading ? A('pick', m.opts[i]) : A('step', m.menu[i]), true; },
  },
  huff: {
    draw(m, A, S) {
      const c = S.c = canvas(640, 400);
      const aim = e => { const [x, y] = at(c, e), s = m.st[m.sel]; A('aim', Math.atan2(x - s.x, s.y - y) * 180 / Math.PI); };
      c.onpointerdown = e => { c.setPointerCapture(e.pointerId); S.drag = true; aim(e); }; c.onpointermove = e => S.drag && aim(e); c.onpointerup = c.onpointercancel = () => S.drag = false;
      S.meter = h('i'); S.deg = h('b');
      return [c, h('div.row', h('div.stat', h('span', 'Bearing'), S.deg), h('div.meter', h('span.lbl', 'Signal'), h('div.bar', S.meter))),
        h('div.row', btn('◀', () => A('nudge', -2), '', { 'aria-label': 'Turn left' }), btn('Lock bearing', () => A('lock'), 'primary'), btn('▶', () => A('nudge', 2), '', { 'aria-label': 'Turn right' }))];
    },
    live: true,
    frame(m, S) {
      const g = S.c.getContext('2d'), W = 640, H = 400; g.fillStyle = '#10242c'; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#ffffff14'; g.lineWidth = 1; for (let x = 0; x < W; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.fillStyle = '#3a4a34'; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 32) g.lineTo(x, H * 0.8 + Math.sin(x * 0.02) * 14 - (x < 120 || x > 520 ? 20 : 0)); g.lineTo(W, H); g.fill();
      m.st.forEach((s, i) => {
        const x = s.x * W, y = s.y * H, a = s.a * Math.PI / 180;
        if (s.lock || i === m.sel) { g.strokeStyle = s.lock ? '#e8c060' : `rgba(120,220,255,${0.4 + m.strength(i) * 0.6})`; g.lineWidth = s.lock ? 3 : 2; g.setLineDash(s.lock ? [] : [8, 6]); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * W * 1.5, y - Math.cos(a) * H * 1.5); g.stroke(); g.setLineDash([]); }
        g.fillStyle = s.lock ? '#e8c060' : i === m.sel ? '#7df' : '#889'; g.beginPath(); g.moveTo(x, y - 12); g.lineTo(x + 10, y + 8); g.lineTo(x - 10, y + 8); g.fill();
      });
      if (!m.over) { const r = (m.t * 60) % 60; g.strokeStyle = `rgba(255,120,90,${0.25 * (1 - r / 60)})`; g.lineWidth = 2; g.beginPath(); g.arc(m.target.x * W + 20, m.target.y * H, 40 + r * 2, 0, 7); g.stroke(); }
      else { g.fillStyle = '#ff7050'; g.beginPath(); g.arc(m.target.x * W, m.target.y * H, 10, 0, 7); g.fill(); }
      S.meter.style.width = m.strength() * 100 + '%'; text(S.deg, Math.round((m.st[m.sel].a + 360) % 360) + '°');
    },
    key(m, A, code, S, e) { const d = e.shiftKey ? 6 : 2; if (code === 'ArrowLeft' || code === 'KeyA') return A('nudge', -d), true; if (code === 'ArrowRight' || code === 'KeyD') return A('nudge', d), true; if (code === 'Space' || code === 'Enter') return A('lock'), true; },
  },
  traffic: {
    draw(m, A) {
      const c = m.cur;
      return [stats(stat('Quota', `${m.got} / ${m.quota}`), stat('Suspicion', m.susp, m.susp > 65 ? 'warn' : ''), stat('Cover left', m.cover), stat('Intercepts left', m.list.length - m.i)), bar(m.susp / 100, 'danger'),
        c && !m.over ? h('div.dossier', h('div.lbl', 'Ultra intercept'), h('h3', c.name), h('p', `Value ${'◆'.repeat(c.v)} (${c.v}) · Striking openly adds ${c.risk} suspicion`),
          h('div.row.wrap', btn([h('kbd', 1), `Strike (+${c.risk})`], () => A('strike', false), 'danger'), btn([h('kbd', 2), `${m.th.cover} (+4)`], () => A('strike', true), 'primary', { disabled: !m.cover }), btn([h('kbd', 3), 'Let pass (−14)'], () => A('pass')))) : null,
        h('div.lbl', 'Coming up'), h('div.freq', m.list.slice(m.i + 1, m.i + 5).map(x => h('span.chip', `${x.name} · ${x.v}`))),
        h('ul.log', m.log.slice(-4).reverse().map(l => h('li.' + l.did, `${l.name}: ${l.did}`)))];
    },
    key(m, A, code) { const i = pickKey(code, 3); if (i === 0) A('strike', false); else if (i === 1) A('strike', true); else if (i === 2) A('pass'); else return; return true; },
  },
  turing: {
    draw(m, A) {
      const sy = s => (s === '_' ? '␣' : s), tape = (t, head) => h('div.ttape', [...t].map((c, i) => h('span' + (i === head ? '.head' : ''), sy(c))));
      return [h('div.lbl', 'Tape'), tape(m.tape, m.head), h('div.lbl', 'Wanted'), tape(m.P.want, -1),
        h('table.rules', h('tr', h('th', 'Reads'), h('th', 'Writes'), h('th', 'Then')), m.rows.map((r, i) => h('tr', h('td.mono', sy(r.s)), h('td', btn(sy(r.write), () => A('write', i), 'mono', { disabled: m.run })), h('td', btn(r.stop ? '■ Stop' : r.move > 0 ? 'Move →' : '← Move', () => A('move', i), '', { disabled: m.run }))))),
        h('p.msg', m.msg || ''), btn('▶ Run the machine', () => A('go'), 'primary', { disabled: m.run })];
    },
    key(m, A, code) { if (code === 'KeyR') return A('go'), true; },
  },
  abacus: {
    draw(m, A) {
      return [h('div.sum.big', `${m.q} = `, h('b', m.val)), h('div.abacus', m.rods.map((v, i) => h('div.rod',
        btn('', () => A('set', i, v >= 5 ? v - 5 : v + 5), 'bead up' + (v >= 5 ? ' on' : ''), { 'aria-label': `Rod ${i + 1} five` }), h('hr'),
        range(4).map(k => btn('', () => A('set', i, (v >= 5 ? 5 : 0) + ((v % 5) === k + 1 ? k : k + 1)), 'bead' + (k < v % 5 ? ' on' : ''), { 'aria-label': `Rod ${i + 1} bead ${k + 1}` })), h('b', v)))),
        btn('Check', () => A('check'), 'primary')];
    },
    key(m, A, code, S) { const d = /^Digit(\d)$/.exec(code); if (d) { S.typed = ((S.typed || '') + d[1]).slice(-5); [...S.typed.padStart(5, '0')].forEach((c, i) => A('set', i, +c)); return true; } if (code === 'Backspace') { S.typed = ''; range(5).forEach(i => A('set', i, 0)); return true; } if (code === 'Enter') { S.typed = ''; return A('check'), true; } },
  },
  pipeline: {
    draw(m, A) {
      let x = m.in;
      return [h('div.flow', h('span.node', m.in), m.pool.map((_, i) => { const k = m.chain[i]; if (k === undefined) return [h('i', '→'), h('span.node.empty', '?')]; x = m.eval(m.chain.slice(0, i + 1)); return [h('i', '→'), h('span.node', m.name(k), h('small', x))]; }), h('i', '→'), h('span.node.goal', m.want)),
        m.last !== undefined && !m.chain.length ? h('p.msg', `That order gave ${m.last}. Try another.`) : h('p.msg', ''),
        opts(m.pool, k => A('add', k), k => m.name(k)), btn('Clear', () => A('clear'), 'ghost')].map((e, i) => { if (i === 2) [...e.children].forEach((b, k) => b.disabled = m.chain.includes(m.pool[k])); return e; });
    },
    key(m, A, code) { const i = pickKey(code, m.pool.length); if (i >= 0) return A('add', m.pool[i]), true; },
  },
  phreak: {
    live: true,
    draw(m, A, S) {
      S.c = canvas(480, 300, 'board crt'); S.m = []; S.r = [];
      return [S.c, m.dials.map((d, i) => { const r = h('input', { type: 'range', min: '0', max: '1000', value: String(Math.round(d.v * 1000)), 'aria-label': d.label, oninput: e => A('set', i, e.target.value / 1000) }); const b = h('i'); S.m.push(b); S.r.push(r); return h('label.dial', h('span', d.label), r, h('div.bar', b)); })];
    },
    frame(m, S) {
      const g = S.c.getContext('2d'), [f, l, v] = m.dials.map(d => d.v - d.want);
      if (!S.src) { S.src = canvas(480, 300); const s = S.src.getContext('2d'); s.fillStyle = '#031'; s.fillRect(0, 0, 480, 300); s.fillStyle = '#6f9'; s.font = 'bold 44px monospace'; s.textAlign = 'center'; s.fillText(m.arg, 240, 150); s.font = '18px monospace'; for (let i = 0; i < 4; i++) s.fillText('$ crypt --status  [' + '█'.repeat(8 + i * 3) + ']', 240, 40 + i * 24 - (i > 1 ? -150 : 0)); s.strokeStyle = '#6f9'; s.lineWidth = 3; s.strokeRect(20, 100, 440, 80); }
      g.fillStyle = '#010'; g.fillRect(0, 0, 480, 300); g.globalAlpha = Math.max(0.08, 1 - Math.abs(f) * 3);
      for (let y = 0; y < 300; y += 6) { const sy = (((y + v * 900 + (Math.abs(v) > m.tol ? m.t * v * 400 : 0)) % 300) + 300) % 300, sx = (((y * l * 6 + (Math.abs(l) > m.tol ? m.t * 50 : 0)) % 480) + 480) % 480; g.drawImage(S.src, 0, sy, 480, 6, sx, y, 480, 6); g.drawImage(S.src, 0, sy, 480, 6, sx - 480, y, 480, 6); }
      g.globalAlpha = 1; g.fillStyle = '#8fa'; const n = 60 + Math.abs(f) * 2500; for (let i = 0; i < n; i++) g.fillRect(Math.random() * 480, Math.random() * 300, 3, 2);
      m.dials.forEach((d, i) => { S.m[i].style.width = m.q(i) * 100 + '%'; S.m[i].parentNode.classList.toggle('good', m.locked(i)); if (document.activeElement !== S.r[i]) S.r[i].value = d.v * 1000; });
    },
  },
  crib: {
    draw(m, A) {
      const line = s => h('div.strip', { style: `--n:${m.c1.length}` }, [...s].map((c, i) => h('span' + (i >= m.at && i < m.at + m.crib.length ? '.sel' : ''), c)));
      const pad = ' '.repeat(m.at);
      if (m.stage) return [h('div.lbl', 'Fragment recovered'), h('div.mono.big.okc', m.frag), h('div.lbl', 'First message'), h('p.mono', m.full[0]), h('div.lbl', 'Which is the second message?'), m.over ? h('p.mono.okc', m.full[1]) : opts(m.opts, s => A('pick', s))];
      return [h('div.lbl', 'Intercept 1'), line(m.c1), h('div.lbl', 'Intercept 2'), line(m.c2), h('div.lbl', 'Crib'), line(pad + m.crib + ' '.repeat(m.max - m.at)), h('div.lbl', 'Other message reads'), line(pad + m.frag + ' '.repeat(m.max - m.at)),
        h('input', { type: 'range', min: '0', max: String(m.max), value: String(m.at), 'aria-label': 'Crib position', onchange: e => A('to', +e.target.value) }),
        h('div.row', btn('◀', () => A('slide', -1), '', { 'aria-label': 'Slide left' }), btn('This reads right', () => A('check'), 'primary'), btn('▶', () => A('slide', 1), '', { 'aria-label': 'Slide right' }))];
    },
    key(m, A, code) { if (m.stage) { const i = pickKey(code, 3); if (i >= 0) return A('pick', m.opts[i]), true; return; } if (code === 'ArrowLeft') return A('slide', -1), true; if (code === 'ArrowRight') return A('slide', 1), true; if (code === 'Enter' || code === 'Space') return A('check'), true; },
  },
  traces: {
    draw(m, A, S) {
      const plot = (vals, col, max = 1.4) => { const c = canvas(480, 56, 'trace'), g = c.getContext('2d'); g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); vals.forEach((v, i) => g.lineTo(i / (m.n - 1) * 480, 50 - v / max * 44)); g.stroke(); return c; };
      return [m.rows.map((r, k) => h('div.trow' + (m.ok(r) ? '.ok' : '') + (S.k === k ? '.cur' : ''), btn('◀', () => A('slide', k, -1), 'sm', { disabled: !k, 'aria-label': `Trace ${k + 1} left` }), plot(range(m.n).map(i => m.val(r, i)), m.ok(r) ? '#e8c060' : '#7ab'), btn('▶', () => A('slide', k, 1), 'sm', { disabled: !k, 'aria-label': `Trace ${k + 1} right` }))),
        h('div.lbl', 'Sum of all traces'), plot(m.sum, '#fff')];
    },
    key(m, A, code, S) { S.k ||= 1; if (code === 'ArrowUp') { S.k = Math.max(1, S.k - 1); return 'redraw'; } else if (code === 'ArrowDown') { S.k = Math.min(m.rows.length - 1, S.k + 1); return 'redraw'; } else if (code === 'ArrowLeft') A('slide', S.k, -1); else if (code === 'ArrowRight') A('slide', S.k, 1); else return; return true; },
  },
  stego: {
    live: true,
    draw(m, A, S) { S.c = canvas(560, 160); S.a = h('i'); S.n = h('b'); S.b = btn(m.labels[0], () => A('send'), 'big primary'); S.hist = Array(70).fill(0.1); return [h('div.lbl', m.labels[1]), S.c, h('div.row', h('div.stat', h('span', 'Sent'), S.n), h('div.meter', h('span.lbl', 'Suspicion'), h('div.bar.danger', S.a))), S.b]; },
    frame(m, S, dt) {
      S.acc = (S.acc || 0) + dt; if (S.acc > 0.05) { S.acc = 0; S.hist.push(Math.max(0, Math.min(1, m.busy))); if (S.hist.length > 70) S.hist.shift(); }
      const g = S.c.getContext('2d'); g.fillStyle = '#0b1418'; g.fillRect(0, 0, 560, 160);
      S.hist.forEach((v, i) => { g.fillStyle = v > 0.5 ? '#5c9' : '#a54'; g.fillRect(560 - (S.hist.length - i) * 8, 160 - v * 150, 6, v * 150); });
      g.fillStyle = '#fff8'; g.fillRect(0, 85, 560, 1);
      S.a.style.width = m.alarm * 100 + '%'; text(S.n, `${m.sent} / ${m.need}`); text(S.b, m.safe ? `${m.labels[0]} ✓` : `${m.labels[0]} (exposed)`); S.b.classList.toggle('primary', m.safe);
    },
    key(m, A, code) { if (code === 'Space' || code === 'Enter') return A('send'), true; },
  },
  bell: {
    draw(m, A) {
      return [stats(stat('False records left', m.budget - m.used)), h('div.histo', m.want.map((w, i) => { const v = m.base[i] + m.add[i]; return h('div.hcol' + (v === w ? '.ok' : v > w ? '.over' : ''),
        h('div.stack', { role: 'button', onclick: () => A('bump', i, 1) }, h('i.want', { style: `bottom:${w / 15 * 100}%` }), h('i.add', { style: `height:${m.add[i] / 15 * 100}%` }), h('i.base', { style: `height:${m.base[i] / 15 * 100}%` })),
        btn('+', () => A('bump', i, 1), 'sm', { 'aria-label': `Add to bar ${i + 1}` }), btn('−', () => A('bump', i, -1), 'sm', { 'aria-label': `Remove from bar ${i + 1}` })); }))];
    },
  },
  gears: {
    draw(m, A) { return [h('div.lbl', `Pair ${Math.min(m.round + 1, m.rounds)} of ${m.rounds}`), opts(m.opts, (o, i) => A('pick', i), (o, i) => [h('b', `${o.t} teeth · ${o.l} links`), h('small', m.tried.includes(i) ? ` · only ${o.c} turns` : m.easy ? ` · common factor ${C.gcd(o.t, o.l)}` : '')])]; },
    key(m, A, code) { const i = pickKey(code, 4); if (i >= 0) return A('pick', i), true; },
  },
  switches: {
    draw(m, A) { return [stats(stat(m.labels[m.round], m.want), stat('Register', m.val)), h('div.switches', m.bits.map((b, i) => btn([h('i'), h('b', b), h('small', 128 >> i)], () => A('flip', i), 'sw' + (b ? ' on' : ''), { 'aria-pressed': String(!!b), 'aria-label': `Switch ${128 >> i}` })))]; },
    key(m, A, code) { const i = pickKey(code, 8); if (i >= 0) return A('flip', i), true; },
  },
  baudot: {
    draw(m, A) {
      const holes = s => h('span.holes', [...s].map(b => h('i' + (b === '1' ? '.on' : ''))));
      return [h('div.cipher', h('span.word', [...m.word].map((c, i) => h('span.cell' + (i < m.i ? '.ok' : i === m.i ? '.sel' : ''), h('b', c))))),
        h('div.switches', m.bits.map((b, i) => btn(h('i'), () => A('flip', i), 'hole' + (b ? ' on' : ''), { 'aria-pressed': String(!!b), 'aria-label': `Hole ${i + 1}` }))), btn('Punch', () => A('punch'), 'primary'),
        h('div.chart', m.chart.map(c => h('div' + (c === m.word[m.i] && m.easy ? '.sel' : ''), h('b', c), holes(C.BAUDOT[c]))))];
    },
    key(m, A, code) { const i = pickKey(code, 5); if (i >= 0) return A('flip', i), true; if (code === 'Enter' || code === 'Space') return A('punch'), true; },
  },

  // ------------------------------------------------------------ haven
  cable: {
    draw(m, A, S) {
      const cur = S.cur ?? m.ends[0].i;
      return [stats(stat('Cable left', `${m.budget} / ${m.total}`), stat('Linked', `${m.joined} / ${m.ends.length}`)),
        h('div.grid.sea', { style: `--w:${m.W}` }, [...m.g].map((v, i) => {
          const e = m.ends.find(e => e.i === i), on = m.net.has(i), can = m.can(i);
          return h('button.g' + `.d${v}` + (on ? '.on' : '') + (can ? '.can' : '') + (e ? '.end' : '') + (m.mark?.includes(i) && !on ? '.mark' : '') + (S.kb && i === cur ? '.cur' : ''), { type: 'button', tabindex: -1, 'aria-label': e ? e.name : ['shallow', 'mid', 'deep', 'reef'][v], onclick: () => { S.cur = i; A('tap', i); } }, e ? h('span', e.name) : v === SEA.REEF ? '✕' : can ? String(v + 1) : '');
        })),
        h('div.legend', h('span.d0', 'Shallow 1'), h('span.d1', 'Mid 2'), h('span.d2', 'Deep 3'), h('span.d3', '✕ Reef')),
        h('div.row', btn('Undo', () => A('undo')), btn('Start over', () => A('reset'), 'ghost'))];
    },
    key: gridKey((m, A, i) => A('tap', i), (m, A, code) => code === 'Backspace' || code === 'KeyU' ? (A('undo'), true) : false, m => m.ends[0].i),
  },
  relay: {
    draw(m, A) {
      const ch = m.chain, W = 600, H = 220, X = i => 25 + i / (m.n - 1) * 550, Y = v => 200 - v * 26;
      const c = canvas(W, H), g = c.getContext('2d'); const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#1b3550'); sky.addColorStop(1, '#c98a50'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
      g.fillStyle = '#2c3a2a'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, Y(m.h[0])); m.h.forEach((v, i) => g.lineTo(X(i), Y(v))); g.lineTo(W, Y(m.h[m.n - 1])); g.lineTo(W, H); g.fill();
      const all = [0, ...[...m.on].sort((a, b) => a - b), m.n - 1];
      for (let k = 1; k < all.length; k++) { const a = all[k - 1], b = all[k], ok = m.sees(a, b) && ch.includes(b); g.strokeStyle = ok ? '#ffe070' : '#ff6050'; g.lineWidth = 3; g.setLineDash(ok ? [] : [6, 6]); g.beginPath(); g.moveTo(X(a), Y(m.h[a] + m.mast)); g.lineTo(X(b), Y(m.h[b] + m.mast)); g.stroke(); }
      g.setLineDash([]); for (const i of all) { g.fillStyle = '#fff'; g.fillRect(X(i) - 2, Y(m.h[i] + m.mast), 4, m.mast * 26); g.fillStyle = '#f54'; g.beginPath(); g.arc(X(i), Y(m.h[i] + m.mast), 5, 0, 7); g.fill(); }
      g.fillStyle = '#fff'; g.font = 'bold 20px sans-serif'; g.fillText('Corregidor', 8, 212); g.textAlign = 'right'; g.fillText('Manila', W - 8, 212);
      c.onclick = e => A('toggle', Math.round((at(c, e)[0] * W - 25) / 550 * (m.n - 1)));
      return [stats(stat('Masts', `${m.on.size} / ${m.max}`), stat('Reach', `${m.range} spans`)), c, h('div.masts', range(m.n).map(i => btn(i === 0 || i === m.n - 1 ? '■' : m.on.has(i) ? '▲' : '△', () => A('toggle', i), m.on.has(i) ? 'sm on' : 'sm', { disabled: i === 0 || i === m.n - 1, 'aria-label': `Mast ${i}` })))];
    },
  },
  route: {
    draw(m, A) {
      const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none');
      const tall = innerWidth <= 760 || innerWidth <= innerHeight, P = n => (tall ? { x: n.y * 0.8 + 0.1, y: n.x } : n);
      const u = m.path[m.path.length - 1];
      for (const e of m.edges) { const a = P(m.nodes[e.a]), b = P(m.nodes[e.b]), l = document.createElementNS(NS, 'line'); const k = m.path.indexOf(e.a), j = m.path.indexOf(e.b), on = k >= 0 && j >= 0 && Math.abs(k - j) === 1; Object.entries({ x1: a.x * 100, y1: a.y * 100, x2: b.x * 100, y2: b.y * 100, class: on ? 'on' : e.a === u || e.b === u ? 'near' : '' }).forEach(([n, v]) => l.setAttribute(n, v)); svg.append(l); }
      return [stats(stat('Delay', `${m.delay} / ${m.limit} ms`, m.delay > m.limit ? 'warn' : ''), m.L.min ? stat('Relays', `${Math.max(0, m.path.length - 1)} / ${m.L.min}`) : null, stat('Route', `${Math.min(m.round + 1, m.rounds)} / ${m.rounds}`)),
        h('div.graph', svg, m.edges.filter(e => e.a === u || e.b === u).map(e => { const a = P(m.nodes[e.a]), b = P(m.nodes[e.b]); return h('span.w', { style: `left:${(a.x + b.x) * 50}%;top:${(a.y + b.y) * 50}%` }, e.w); }),
          m.nodes.map((n, i) => btn([n.bad ? '✕ ' : '', n.name], () => A('tap', i), 'gnode' + (n.bad ? ' bad' : '') + (m.path.includes(i) ? ' on' : m.edge(u, i) ? ' can' : '') + (i === m.nodes.length - 1 ? ' goal' : '') + (m.mark === i ? ' mark' : ''), { style: `left:${P(n).x * 100}%;top:${P(n).y * 100}%`, title: n.bad ? m.L.bad : '' }))),
        h('p.msg', m.msg || `✕ marks ${m.L.bad.toLowerCase()} nodes. Numbers are milliseconds.`), btn('Start over', () => A('reset'), 'ghost')];
    },
  },
  build: {
    draw(m, A) {
      return [stats(stat('Budget', `${m.budget} / ${m.total}`), stat(`Running`, `${m.live} / ${m.L.need}`)),
        h('div.row.wrap', m.L.parts.map((p, i) => btn([h('kbd', i + 1), `${PARTS[p].icon} ${PARTS[p].name} · ${PARTS[p].cost}`], () => A('tool', p), m.tool === p ? 'on' : ''))),
        h('div.grid.racks', { style: `--w:${m.W}` }, range(35).map(i => { const p = m.cells.get(i), lack = p === m.unit ? m.lacks(i) : []; return h('button.g' + (m.rock.has(i) ? '.rock' : '') + (p ? '.' + p : '') + (p === m.unit ? (lack.length ? '.off' : '.live') : ''), { type: 'button', disabled: m.rock.has(i), title: lack.length ? 'Needs ' + lack.join(', ') : p ? PARTS[p].name : 'Empty', onclick: () => A('tap', i) }, p ? [h('b', PARTS[p].icon), p === m.unit ? h('small', lack.length ? 'needs ' + lack[0] : '✓ live') : null] : ''); })),
        h('p.msg', 'Select a placed part to remove it for a refund.')];
    },
    key(m, A, code) { const i = pickKey(code, m.L.parts.length); if (i >= 0) return A('tool', m.L.parts[i]), true; },
  },
  ledger: {
    draw(m, A) {
      return [stats(stat('Week', `${Math.min(m.week + 1, m.weeks)} / ${m.weeks}`), stat('Gold', m.gold), stat('Issued', m.issued), stat('Backing', Math.round(m.backing * 100) + '%', m.backing < 1 ? 'warn' : ''), stat('Trust', m.trust, m.trust < 40 ? 'warn' : '')), bar(m.trust / 100, 'good'),
        h('div.dossier', h('div.lbl', 'This week'), h('h3', m.event), h('p', `${m.inflow} in new gold arrived. Clients want ${m.demand} in fresh currency. You can safely issue ${Math.max(0, m.gold - m.issued)}.`),
          m.over ? null : h('div.row.wrap', m.choices.map(n => btn(n ? `Issue ${n}` : 'Hold', () => A('issue', n), m.issued + n > m.gold ? 'danger' : n === m.demand ? 'primary' : '')))),
        h('ul.log', m.log.slice(-3).reverse().map(l => h('li', `Issued ${l.n}: trust ${l.dt >= 0 ? '+' : ''}${l.dt}`)))];
    },
  },

  // ------------------------------------------------------------ tasks
  rhythm: {
    live: true,
    draw(m, A, S) {
      S.c = canvas(480, 360); S.n = h('b');
      const hit = i => e => { e.preventDefault(); A('hit', i); };
      return [h('div.row', h('div.stat', h('span', 'Landed'), S.n)), S.c, h('div.row.lanes', { 'data-game-controls': '' }, m.lanes.map((l, i) => h('button.lane', { type: 'button', onpointerdown: hit(i), onclick: e => { if (!e.detail) A('hit', i); } }, h('kbd', laneKeys(m.lanes.length)[i].replace(/Key|Arrow/, '')), l)))];
    },
    frame(m, S) {
      const g = S.c.getContext('2d'), n = m.lanes.length, w = 480 / n; g.fillStyle = '#14110e'; g.fillRect(0, 0, 480, 360);
      for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#1c1813' : '#181510'; g.fillRect(i * w, 0, w, 360); }
      g.fillStyle = '#e8c060'; g.fillRect(0, 300, 480, 4);
      for (const o of m.notes) { const y = 300 - (o.t - m.t) / m.lead * 300; if (y < -20 || y > 380) continue; g.fillStyle = o.hit > 0 ? '#7f7' : o.hit < 0 ? '#733' : ['#e8c060', '#7ac0e8', '#e88a60', '#a8e080'][o.lane]; g.globalAlpha = o.hit > 0 ? 0.3 : 1; g.beginPath(); g.roundRect ? g.roundRect(o.lane * w + 12, y - 10, w - 24, 22, 8) : g.rect(o.lane * w + 12, y - 10, w - 24, 22); g.fill(); g.globalAlpha = 1; }
      text(S.n, `${m.hits} / ${m.need}`);
    },
    key(m, A, code) { const i = laneKeys(m.lanes.length).indexOf(code), j = pickKey(code, m.lanes.length); if (i >= 0 || j >= 0) return A('hit', i >= 0 ? i : j), true; if (code === 'Space') { const o = m.notes.find(o => !o.hit); if (o && m.easy) return A('hit', o.lane), true; } },
  },
  gauge: {
    live: true,
    draw(m, A, S) { S.z = h('i.zone'); S.k = h('i.mark'); S.n = h('b'); S.l = h('b'); return [h('div.row', h('div.stat', h('span', 'Success'), S.n), h('div.stat', h('span', 'Chances'), S.l)), h('div.gauge', S.z, S.k), h('button.big.primary', { type: 'button', onpointerdown: e => { e.preventDefault(); A('hit'); }, onclick: e => { if (!e.detail) A('hit'); } }, m.L.verb)]; },
    frame(m, S) { S.z.style.left = (m.c - m.width / 2) * 100 + '%'; S.z.style.width = m.width * 100 + '%'; S.k.style.left = m.p * 100 + '%'; text(S.n, `${m.hits} / ${m.L.need}`); text(S.l, '●'.repeat(Math.max(0, m.lives))); },
    key(m, A, code) { if (code === 'Space' || code === 'Enter') return A('hit'), true; },
  },
  order: {
    draw(m, A) { return [h('ol.steps.done', m.steps.slice(0, m.i).map(s => h('li.ok', s))), h('div.opts.col', m.pool.filter(k => k >= m.i).map((k, i) => btn([h('kbd', i + 1), m.steps[k]], () => A('pick', k), 'opt')))]; },
    key(m, A, code) { const l = m.pool.filter(k => k >= m.i), i = pickKey(code, l.length); if (i >= 0) return A('pick', l[i]), true; },
  },
  safe: {
    live: true,
    draw(m, A, S) {
      const c = S.c = canvas(320, 320, 'board dialc'); S.f = h('i'); S.seq = h('div.seq');
      const angOf = e => { const [x, y] = at(c, e); return Math.atan2(y - 0.5, x - 0.5); };
      c.onpointerdown = e => { c.setPointerCapture(e.pointerId); S.a = angOf(e); S.acc = 0; };
      c.onpointermove = e => { if (S.a == null) return; const a = angOf(e); let d = a - S.a; d = Math.atan2(Math.sin(d), Math.cos(d)); S.a = a; S.acc += d / (Math.PI * 2) * m.n; const k = Math.trunc(S.acc); if (k) { S.acc -= k; A('turn', k); } };
      c.onpointerup = c.onpointercancel = () => S.a = null;
      return [S.seq, c, h('div.meter', h('span.lbl', m.coord ? 'Agreement' : 'Tumbler'), h('div.bar', S.f)), h('div.row', btn('−5', () => A('turn', -5)), btn('−1', () => A('turn', -1)), btn(m.coord ? 'Confirm' : 'Set', () => A('set'), 'primary'), btn('+1', () => A('turn', 1)), btn('+5', () => A('turn', 5)))];
    },
    frame(m, S) {
      const g = S.c.getContext('2d'); g.clearRect(0, 0, 320, 320); g.save(); g.translate(160, 160);
      const gr = g.createRadialGradient(-40, -40, 10, 0, 0, 150); gr.addColorStop(0, '#8a8478'); gr.addColorStop(1, '#2a2824'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 150, 0, 7); g.fill();
      g.rotate(-m.v / m.n * Math.PI * 2); g.strokeStyle = '#eee'; g.fillStyle = '#eee'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 0; i < m.n; i++) { const a = i / m.n * Math.PI * 2, big = i % (m.n === 60 ? 5 : 10) === 0; g.lineWidth = big ? 3 : 1; g.beginPath(); g.moveTo(Math.sin(a) * 140, -Math.cos(a) * 140); g.lineTo(Math.sin(a) * (big ? 122 : 132), -Math.cos(a) * (big ? 122 : 132)); g.stroke(); if (big) g.fillText(i, Math.sin(a) * 104, -Math.cos(a) * 104); }
      g.restore(); g.fillStyle = '#e8c060'; g.beginPath(); g.moveTo(160, 26); g.lineTo(150, 4); g.lineTo(170, 4); g.fill();
      g.fillStyle = '#16140f'; g.beginPath(); g.arc(160, 160, 70, 0, 7); g.fill(); g.fillStyle = m.feel > 0.9 ? '#8f8' : '#f4e8c8'; g.font = 'bold 54px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m.v, 160, 162);
      S.f.style.width = m.feel * 100 + '%'; text(S.seq, m.combo.map((c, i) => (i < m.i || m.over ? c : i === m.i ? '[ ? ]' : '··')).join('  '));
    },
    key(m, A, code, S, e) { const d = e.shiftKey ? 5 : 1; if (code === 'ArrowLeft' || code === 'KeyA') return A('turn', -d), true; if (code === 'ArrowRight' || code === 'KeyD') return A('turn', d), true; if (code === 'Space' || code === 'Enter') return A('set'), true; },
  },
  entropy: {
    draw(m, A, S) {
      if (m.wipe) return [stats(stat('Blocks left', m.left), stat('Police in', Math.ceil(m.time) + ' s', m.time < 8 ? 'warn' : '')), h('div.grid.disk', { style: '--w:8' }, m.cells.map((c, i) => h('button.g.c' + c, { type: 'button', 'aria-label': ['clean', 'marked', 'wiped'][c], onclick: () => A('tap', i) }, ['', '!', '✓'][c])))];
      S.c = canvas(480, 300); S.n = h('b'); S.b = h('i');
      S.c.onpointermove = S.c.onpointerdown = e => { if (e.type === 'pointerdown') S.c.setPointerCapture?.(e.pointerId); const [x, y] = at(S.c, e), k = Math.min(9, Math.max(0, (y * 10) | 0)) * 16 + Math.min(15, Math.max(0, (x * 16) | 0)); if (k !== S.k) { S.k = k; A('stir', k); } };
      return [h('div.row', h('div.stat', h('span', 'Bits'), S.n)), h('div.bar.good', S.b), S.c];
    },
    isLive: m => !m.wipe,
    frame(m, S, dt) {
      if (m.wipe) return; const g = S.c.getContext('2d'); g.fillStyle = '#050a08'; g.fillRect(0, 0, 480, 300); g.font = '14px monospace';
      for (let i = 0; i < 160; i++) { m.heat[i] = Math.max(0, m.heat[i] - dt * 0.8); g.fillStyle = `rgba(90,255,150,${0.12 + m.heat[i] * 0.88})`; g.fillText(((i * 37 + ((m.t * (m.heat[i] > 0 ? 20 : 1)) | 0)) & 255).toString(16).padStart(2, '0'), (i % 16) * 30 + 6, ((i / 16) | 0) * 30 + 20); }
      text(S.n, `${m.bits} / ${m.need}`); S.b.style.width = m.progress * 100 + '%';
    },
    key(m, A, code) { if (m.wipe || code === 'Escape' || code === 'Tab' || code === 'KeyH') return; let k = 0; for (const c of code) k = k * 31 + c.charCodeAt(0); return A('stir', (k + (m.seen.length * 7)) % 160), true; },
  },
  divide: {
    draw(m, A) {
      return [h('div.heirs', m.heirs.map((n, k) => { const [c, s] = m.sum(k); return h('div.heir' + (m.ok(k) ? '.ok' : ''), h('b', (m.ok(k) ? '✓ ' : '') + n), h('span', `$ ${c} / ${Math.round(m.fair[0])}`), h('span', `♥ ${s} / ${Math.round(m.fair[1])}`)); })),
        h('div.items', m.items.map((it, i) => h('div.item' + (it.to >= 0 ? '.given' : ''), h('span', h('b', it.name), h('small', `$ ${it.c}  ♥ ${it.s}`)), m.heirs.map((n, k) => btn(String(k + 1), () => A('give', i, k), it.to === k ? 'sm on' : 'sm', { 'aria-label': `Give ${it.name} to ${n}`, title: n })))))];
    },
  },
  sonar: {
    live: true,
    draw(m, A, S) {
      const c = S.c = canvas(800, 480); S.n = h('b'); S.p = h('b');
      c.onpointerdown = e => { const [x, y] = at(c, e); A('mark', x * m.W, y * m.H); };
      S.img = canvas(800, 480); const g = S.img.getContext('2d'); g.fillStyle = '#6a4a1c'; g.fillRect(0, 0, 800, 480);
      for (let i = 0; i < 5000; i++) { const v = Math.random(); g.fillStyle = v < 0.5 ? '#00000030' : '#ffcc6620'; g.fillRect(Math.random() * 800, Math.random() * 480, 6, 2); }
      for (const t of m.things) {
        g.save(); g.translate(t.x * 20, t.y * 20); g.rotate(t.a);
        const [w, hh] = t.shape === 'box' ? [34, 26] : t.shape === 'long' ? [90, 18] : [30, 30];
        g.fillStyle = '#120a02'; if (t.shape === 'rock') { g.beginPath(); g.ellipse(22, 6, 26, 14, 0, 0, 7); g.fill(); g.fillStyle = '#d8a860'; g.beginPath(); g.arc(0, 0, 15, 0, 7); g.fill(); }
        else { g.fillRect(-w / 2 + 14, -hh / 2 + 8, w, hh); g.fillStyle = '#fff0c0'; g.fillRect(-w / 2, -hh / 2, w, hh); }
        g.restore();
      }
      return [h('div.row', h('div.stat', h('span', `Found ${m.L.what}`), S.n), h('div.stat', h('span', 'False marks allowed'), S.p), h('div.stat', h('span', 'Look for'), h('b', m.L.shape === 'box' ? '▬ squares' : m.arg === 'earth' ? '━━ straight galleries' : '━━ long hulls'))), c, h('p.msg', 'Tap dark water to steer there, or use the movement keys. Tap a contact to mark it.')];
    },
    frame(m, S) {
      const g = S.c.getContext('2d'); g.fillStyle = '#07090a'; g.fillRect(0, 0, 800, 480);
      g.save(); g.beginPath(); for (let i = 0; i < m.seen.length; i++) if (m.seen[i]) g.rect((i % m.W) * 20, ((i / m.W) | 0) * 20, 20, 20); g.clip(); g.drawImage(S.img, 0, 0); g.restore();
      for (const t of m.things) if (t.found) { g.strokeStyle = t.real ? '#6f8' : '#f65'; g.lineWidth = 4; g.beginPath(); g.arc(t.x * 20, t.y * 20, 34, 0, 7); g.stroke(); g.fillStyle = g.strokeStyle; g.font = 'bold 26px sans-serif'; g.fillText(t.real ? '✓' : '✕', t.x * 20 + 26, t.y * 20 - 22); }
      g.fillStyle = '#7df3'; g.fillRect(m.x * 20 - 40, (m.y - m.swath - 1) * 20, 80, (m.swath + 1) * 40); g.fillStyle = '#7df'; g.beginPath(); g.arc(m.x * 20, m.y * 20, 9, 0, 7); g.fill();
      text(S.n, `${m.got} / ${m.need}`); text(S.p, m.pings > 50 ? '∞' : m.pings);
    },
    key(m, A, code) { if (code === 'Space' || code === 'Enter') return A('here'), true; },
  },
};
const laneKeys = n => (n === 2 ? ['KeyF', 'KeyJ'] : n === 3 ? ['KeyJ', 'KeyK', 'KeyL'] : ['KeyD', 'KeyF', 'KeyJ', 'KeyK']);
function gridKey(act, other, start) {
  return (m, A, code, S) => {
    if (other(m, A, code)) return true;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] }[code];
    S.cur ??= start(m);
    if (d) { S.kb = true; const x = Math.max(0, Math.min(m.W - 1, S.cur % m.W + d[0])), y = Math.max(0, Math.min(m.H - 1, ((S.cur / m.W) | 0) + d[1])); S.cur = y * m.W + x; if (m.can(S.cur)) A('tap', S.cur); return 'redraw'; }
    if (code === 'Enter' || code === 'Space') return A('tap', S.cur), true;
  };
}

export class Desk {
  constructor(root, m) {
    this.root = root; this.m = m; this.v = V[m.ui]; this.S = {}; this.rev = -1;
    this.live = this.v.isLive ? this.v.isLive(m) : !!this.v.live;
    this.A = (op, ...a) => { const r = m.act(op, ...a); this.draw(); return r; };
    root.className = 'desk-' + m.ui; root.replaceChildren(); this.draw();
  }
  draw(force) {
    if (this.live ? this.built : this.rev === this.m.rev && !force) return;
    // keep keyboard focus on the same control across redraws
    const all = [...this.root.querySelectorAll('button,input')], f = all.indexOf(document.activeElement);
    this.rev = this.m.rev; this.built = true;
    this.root.replaceChildren(...[this.v.draw(this.m, this.A, this.S)].flat(9).filter(Boolean));
    if (f >= 0 && this.kb) this.root.querySelectorAll('button,input')[f]?.focus({ preventScroll: true });
  }
  event(e) { this.v.event?.(this.m, this.S, e); if (e.type === 'bad') { this.root.classList.remove('shake'); void this.root.offsetWidth; this.root.classList.add('shake'); } }
  frame(dt) { this.draw(); this.v.frame?.(this.m, this.S, dt); }
  key(e) {
    if (e.code === 'Tab') { this.kb = true; return false; }
    if (e.repeat && ['Space', 'Enter'].includes(e.code)) return true;
    if ((e.code === 'Enter' || e.code === 'Space') && this.kb && document.activeElement?.tagName === 'BUTTON') return false;
    const r = this.v.key?.(this.m, this.A, e.code, this.S, e); if (r === 'redraw') this.draw(true); return !!r;
  }
  destroy() { this.root.replaceChildren(); this.root.className = ''; }
}

// Bit's workshop: tap-to-build blocks and a text editor over one program.
import { compile, unparse, show, head, parse, COMMANDS, SENSORS } from './lang.js';
import { TEMPLATES } from './content.js';
import { T } from './tuning.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const btn = (cls, text, fn, label) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = ev => { ev.stopPropagation(); fn(b); }; if (label) b.setAttribute('aria-label', label); return b; };
const N = v => ({ e: 'num', v });
const call = (name, ...a) => ({ s: 'call', call: { e: 'call', name, args: a.map(N) } });
const snippet = src => parse(src).body[0];

export const CAT = { zap: 'act', laser: 'act', nova: 'act', shield: 'help', hack: 'help', move: 'mov', turn: 'mov', aim: 'mov', home: 'mov', wait: 'ctl' };
const ICON = { zap: '•', laser: '━', nova: '✺', shield: '◈', hack: '#', move: '↑', turn: '↺', aim: '◎', home: '⌂', wait: '◷' };
const STEPS = { move: [-5, -3, -2, -1, 1, 2, 3, 4, 5, 6, 8, 10], turn: [-180, -120, -90, -60, -45, -30, -15, 15, 30, 45, 60, 72, 90, 120, 180], wait: [0.2, 0.5, 1, 1.5, 2, 3] };
const CONDS = ['enemies() > 0', 'enemies(5) > 2', 'enemies(6) > 3', 'distance() < 6', 'distance() > 8', 'health() < 50', 'health() < 75', 'energy() > 50', 'relays() > 0', 'n < 5', 'n > 0'];
const condOf = s => snippet(`if ${s}:\n    pass`).arms[0].c;

// Highlight one line of code into DOM nodes (never innerHTML).
export function paint(line, into) {
  into.textContent = '';
  const re = /(#.*$)|(\b(?:repeat|for|in|range|while|if|elif|else|def|return|break|continue|pass|and|or|not|True|False)\b)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)(?=\s*\()/g;
  let i = 0, m;
  while ((m = re.exec(line))) {
    if (m.index > i) into.append(line.slice(i, m.index));
    const s = el('span', m[1] ? 'c-com' : m[2] ? 'c-kw' : m[3] ? 'c-num' : 'c-fn c-' + (CAT[m[4]] || (SENSORS[m[4]] ? 'sen' : 'usr')), m[0]);
    into.append(s); i = m.index + m[0].length;
  }
  if (i < line.length) into.append(line.slice(i));
  return into;
}

export class Editor {
  constructor(root, { onRun, onClose, sound }) {
    this.root = root; this.onRun = onRun; this.onClose = onClose; this.sound = sound || (() => {});
    const $ = s => root.querySelector(s);
    this.$ = $; this.list = $('#ed-blocks'); this.pal = $('#ed-palette'); this.ta = $('#ed-text'); this.msg = $('#ed-msg'); this.tpl = $('#ed-templates');
    this.mode = 'blocks'; this.undo = [];
    $('#ed-tab-blocks').onclick = () => this.setMode('blocks');
    $('#ed-tab-text').onclick = () => this.setMode('text');
    $('#ed-run').onclick = () => this.runIt();
    $('#ed-cancel').onclick = () => this.onClose();
    $('#ed-undo').onclick = () => this.back();
    $('#ed-clear').onclick = () => { this.push(); this.setSrc(''); };
    this.ta.addEventListener('input', () => this.check());
    this.ta.addEventListener('keydown', e => this.keys(e));
    this.ta.maxLength = T.codeMaxChars;
  }
  open({ src, tier, limit, goal, error }) {
    this.tier = tier; this.limit = limit; this.goal = goal; this.undo = []; this.sel = null; this.cursor = null;
    this.$('#ed-goal').textContent = goal ? `★ Code goal: ${goal}` : '';
    this.tpl.textContent = '';
    for (const t of TEMPLATES) if (t.tier <= tier) this.tpl.append(btn('chip' + (t.tier === tier ? ' new' : ''), t.name, () => { this.push(); this.sel = this.cursor = null; this.setSrc(t.code); this.sound('code'); }));
    this.buildPalette();
    this.src = src; this.ta.value = src;
    const c = compile(src); this.ast = c.ok ? c.ast : { body: [], funcs: new Map() };
    this.setMode(c.ok ? this.mode : 'text', true);
    if (error) this.say(`Line ${error.line}: ${error.msg}`, 'bad');
  }
  get text() { return this.mode === 'text' ? this.ta.value : this.src; }
  push() { this.undo.push(this.text); if (this.undo.length > 50) this.undo.shift(); }
  back() { if (!this.undo.length) return this.sound('refuse'); this.sel = this.cursor = null; this.setSrc(this.undo.pop()); }
  setSrc(src) {
    this.src = src; this.ta.value = src; const c = compile(src);
    if (c.ok) this.ast = c.ast; else if (this.mode === 'blocks') this.ast = { body: [] };
    this.sel = this.cursor = null; this.render(); this.check();
  }
  setMode(m, force) {
    if (!force && m === this.mode) return;
    if (m === 'blocks' && !force) {
      const c = compile(this.ta.value);
      if (!c.ok) { this.say(`Fix line ${c.line} first: ${c.error}`, 'bad'); this.sound('refuse'); return; }
      this.ast = c.ast; this.src = this.ta.value; this.sel = this.cursor = null;
    }
    if (m === 'text') this.ta.value = this.src;
    this.mode = m; this.root.dataset.mode = m;
    this.$('#ed-tab-blocks').setAttribute('aria-selected', m === 'blocks'); this.$('#ed-tab-text').setAttribute('aria-selected', m === 'text');
    this.render(); this.check();
  }
  commit() { this.src = unparse(this.ast); this.ta.value = this.src; this.render(); this.check(); }
  edit(fn) { this.push(); fn(); this.sound('click'); this.commit(); }
  say(t, cls = '') { this.msg.textContent = t; this.msg.className = cls; }
  check() {
    const c = compile(this.text); this.result = c;
    const lines = c.ok ? c.info.lines : 0;
    this.$('#ed-count').textContent = `${lines}/${this.limit} lines`;
    this.$('#ed-count').classList.toggle('over', lines > this.limit);
    this.$('#ed-undo').disabled = !this.undo.length && this.mode === 'blocks';
    let ok = c.ok;
    if (!c.ok) this.say(`Line ${c.line}: ${c.error}`, 'bad');
    else if (lines > this.limit) { ok = false; this.say(`Bit's memory holds ${this.limit} lines here. Try a loop to save space.`, 'bad'); }
    else if (!lines) this.say('Tap blocks to add them. Bit runs them from top to bottom, then repeats.');
    else this.say(this.mode === 'blocks' ? 'Looks good! Bit will repeat this all battle.' : 'Looks good! Ctrl+Enter runs it.', 'good');
    this.$('#ed-run').disabled = !ok; this.valid = ok;
    return ok;
  }
  runIt() { if (!this.check()) { this.sound('refuse'); return; } this.sound('code'); this.onRun(this.text.trim() ? this.text.replace(/\s+$/, '') : ''); }

  keys(e) {
    const ta = this.ta;
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.runIt(); return; }
    if (e.key === 'Tab' && !e.shiftKey && !this.tabOut) { e.preventDefault(); this.insert('    '); return; }
    if (e.key === 'Escape') { this.tabOut = true; return; }
    this.tabOut = false;
    if (e.key === 'Enter') {
      const before = ta.value.slice(0, ta.selectionStart), line = before.slice(before.lastIndexOf('\n') + 1);
      let ind = /^\s*/.exec(line)[0]; if (/:\s*(#.*)?$/.test(line)) ind += '    ';
      e.preventDefault(); this.insert('\n' + ind);
    }
  }
  insert(s) {
    const ta = this.ta, a = ta.selectionStart, b = ta.selectionEnd;
    if (ta.value.length + s.length > T.codeMaxChars) return;
    ta.setRangeText(s, a, b, 'end'); this.check();
  }

  // ------------------------------------------------------------ palette
  buildPalette() {
    this.pal.textContent = '';
    const group = (name, items) => { if (!items.length) return; const g = el('div', 'pal-group'); g.append(el('h4', '', name)); const r = el('div', 'pal-row'); items.forEach(i => r.append(i)); g.append(r); this.pal.append(g); };
    const item = (cat, label, help, make, text) => { const b = btn(`blk c-${cat}`, label, () => this.add(make, text)); b.title = help; b.dataset.blk = label; return b; };
    const cmds = cat => Object.entries(COMMANDS).filter(([n, c]) => c.tier <= this.tier && (CAT[n] === cat || (cat === 'act' && CAT[n] === 'help') || (cat === 'mov' && CAT[n] === 'ctl'))).map(([n, c]) => {
      const a = c.args.map(x => x[1]); return item(CAT[n], `${ICON[n]} ${n}(${a.join(', ')})`, c.help, () => call(n, ...a), `${n}(${a.join(', ')})`);
    });
    group('Actions', cmds('act'));
    group('Movement', cmds('mov'));
    const flow = [item('ctl', '⟳ repeat', 'Repeat the blocks inside', () => ({ s: 'repeat', n: N(3), body: [] }), 'repeat 3:\n    ')];
    if (this.tier >= 1) flow.push(item('if', '? if', 'Only run the blocks inside when something is true', () => ({ s: 'if', arms: [{ c: condOf(CONDS[1]), body: [] }], other: null }), 'if enemies(5) > 2:\n    '));
    if (this.tier >= 2) flow.push(
      item('ctl', '⟳ while', 'Repeat while something is true', () => ({ s: 'while', c: condOf(CONDS[2]), body: [] }), 'while enemies(6) > 3:\n    '),
      item('var', 'n = 1', 'Store a number in the variable n', () => ({ s: 'set', v: 'n', op: null, x: N(1) }), 'n = 1'),
      item('var', 'n += 1', 'Add 1 to n', () => ({ s: 'set', v: 'n', op: '+', x: N(1) }), 'n += 1'));
    if (this.tier >= 3) flow.push(item('usr', 'ƒ def', 'Define your own reusable command', () => snippet('def burst(k):\n    repeat k:\n        zap()'), 'def burst(k):\n    '));
    group('Control', flow);
    this.extra = el('div', 'pal-row'); const g = el('div', 'pal-group'); g.append(this.extra); this.pal.append(g);
    if (this.tier >= 1) { const d = el('details', 'sensors'); d.append(el('summary', '', 'Sensors Bit can read')); const ul = el('ul'); for (const [n, s] of Object.entries(SENSORS)) { const li = el('li'); li.append(el('code', '', `${n}(${s.args.map(a => a[0]).join('')})`), ' ' + s.help); ul.append(li); } d.append(ul); this.pal.append(d); }
    const help = el('p', 'pal-help'); help.id = 'ed-help'; this.pal.append(help);
  }
  add(make, text) {
    if (this.mode === 'text') {
      const ta = this.ta, before = ta.value.slice(0, ta.selectionStart), line = before.slice(before.lastIndexOf('\n') + 1), ind = /^\s*/.exec(line)[0];
      const body = text.replace(/\n/g, '\n' + ind);
      this.undo.push(ta.value);
      this.insert((line.trim() ? '\n' + ind : '') + body + (text.endsWith(' ') ? '' : '\n' + ind)); this.sound('click'); return;
    }
    const node = make();
    this.edit(() => {
      if (node.s === 'def') { let i = 1; const names = new Set(this.ast.body.filter(s => s.s === 'def').map(s => s.name)); while (names.has(node.name)) node.name = 'burst' + ++i; this.ast.body.unshift(node); this.cursor = { list: node.body }; this.sel = null; return; }
      let { list, after } = this.cursor || { list: this.ast.body, after: null };
      // calling the function being edited belongs outside it
      const owner = node.call && this.ast.body.find(s => s.s === 'def' && s.name === node.call.name);
      for (let l = list; owner && l; l = this.parent(l)?.list) if (l === owner.body) { list = this.ast.body; after = null; break; }
      const i = after ? list.indexOf(after) + 1 : list.length;
      list.splice(i, 0, node);
      const inner = node.body || node.arms?.[0].body;
      if (inner) { this.cursor = { list: inner, after: null }; this.sel = node; } else { this.cursor = { list, after: node }; this.sel = node; }
    });
    const c = node.call && COMMANDS[node.call.name]; this.$('#ed-help').textContent = c ? `${node.call.name}(): ${c.help}. Costs ${c.cost} energy.` : node.s === 'def' ? `Defined ${node.name}(). Tap ƒ ${node.name}(…) below to call it.` : '';
    this.list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  }

  // ------------------------------------------------------------ blocks
  render() {
    if (this.extra) {
      this.extra.textContent = '';
      const walk = b => b.forEach(s => { if (s.s === 'def') { const a = s.params.map(() => 3); this.extra.append(btn('blk c-usr', `ƒ ${s.name}(${a.join(', ')})`, () => this.add(() => call(s.name, ...a), `${s.name}(${a.join(', ')})`))); } });
      if (this.ast) walk(this.ast.body);
    }
    if (this.mode !== 'blocks') return;
    const top = this.list.scrollTop;
    this.list.textContent = '';
    this.drawList(this.ast.body, this.list, 0);
    if (!this.ast.body.length) this.list.append(el('p', 'empty', 'Empty program. Add a block or pick an example.'));
    else { const end = btn('ins' + (!this.cursor || (this.cursor.list === this.ast.body && !this.cursor.after) ? ' on' : ''), '＋ add here · then Bit starts over ↻', () => { this.cursor = null; this.sel = null; this.render(); }); this.list.append(end); }
    this.list.scrollTop = top;
  }
  drawList(list, into, depth) {
    list.forEach((s, i) => {
      const inner = s.body || s.arms?.[0].body;
      const cat = s.s === 'call' ? CAT[s.call.name] || 'usr' : s.s === 'if' ? 'if' : s.s === 'set' ? 'var' : s.s === 'def' ? 'usr' : 'ctl';
      const row = el('div', `row c-${cat}${this.sel === s ? ' sel' : ''}`); row.dataset.line = s.line;
      const hd = el('div', 'hd');
      const pick = btn('pick', '', () => { if (this.sel === s) { this.sel = null; this.cursor = null; } else { this.sel = s; this.cursor = { list, after: s }; } this.sound('click'); this.render(); const c = s.call && COMMANDS[s.call.name]; this.$('#ed-help').textContent = c ? `${s.call.name}(): ${c.help}. Costs ${c.cost} energy.` : ''; }, `Line ${s.line}: ${head(s)}`);
      pick.append(el('i', 'ln', String(s.line ?? '')));
      hd.append(pick);
      const code = el('span', 'code'); this.drawHead(s, code); hd.append(code);
      hd.onclick = e => { if (e.target === hd || e.target === code || e.target.parentNode === code && e.target.tagName !== 'BUTTON') pick.click(); };
      if (this.sel === s) {
        const tools = el('span', 'tools');
        tools.append(btn('tl', '↑', () => this.shift(list, i, -1), 'Move up'), btn('tl', '↓', () => this.shift(list, i, 1), 'Move down'),
          btn('tl del', '✕', () => this.edit(() => { list.splice(i, 1); this.sel = null; this.cursor = depth ? { list, after: null } : null; }), 'Delete line'));
        hd.append(tools);
      }
      row.append(hd);
      if (inner) {
        const sub = (body, label) => { if (label) row.append(label); const b = el('div', 'body'); this.drawList(body, b, depth + 1); const on = this.cursor?.list === body && !this.cursor.after; b.append(btn('ins' + (on ? ' on' : ''), on ? '＋ adding here' : '＋', () => { this.cursor = { list: body, after: null }; this.sel = null; this.render(); }, 'Add inside this block')); row.append(b); };
        if (s.s === 'if') {
          s.arms.forEach((a, j) => { let lab = null; if (j) { lab = el('div', 'hd sub'); const cc = el('span', 'code'); cc.append(el('span', 'c-kw', 'elif '), this.condBtn(a), ':'); lab.append(cc); } sub(a.body, lab); });
          if (s.other) { const lab = el('div', 'hd sub'); lab.append(paint('else:', el('span', 'code'))); if (this.sel === s) lab.append(btn('tl', '✕', () => this.edit(() => { s.other = null; this.cursor = null; }), 'Remove else')); sub(s.other, lab); }
          else if (this.sel === s) row.append(btn('ins', '＋ else', () => this.edit(() => { s.other = []; this.cursor = { list: s.other, after: null }; })));
        } else sub(s.body);
      }
      into.append(row);
    });
  }
  shift(list, i, d) {
    const j = i + d;
    if (j >= 0 && j < list.length) {
      const o = list[j], inner = o.body || o.arms?.[0].body;
      // moving onto a container tucks the block inside it
      if (inner && !list[i].body && !list[i].arms && list[i].s !== 'def') return this.edit(() => { const [s] = list.splice(i, 1); if (d > 0) inner.unshift(s); else { const tgt = o.other || (o.arms ? o.arms[o.arms.length - 1].body : o.body); tgt.push(s); } this.cursor = { list: inner.includes(s) ? inner : (o.other || o.arms[o.arms.length - 1].body), after: s }; });
      return this.edit(() => { [list[i], list[j]] = [list[j], list[i]]; });
    }
    const par = this.parent(list);
    if (!par) return this.sound('refuse');
    this.edit(() => { const [s] = list.splice(i, 1); const k = par.list.indexOf(par.node); par.list.splice(d > 0 ? k + 1 : k, 0, s); this.cursor = { list: par.list, after: s }; });
  }
  parent(target, list = this.ast.body) {
    for (const node of list) for (const b of [node.body, node.other, ...(node.arms || []).map(a => a.body)]) { if (!b) continue; if (b === target) return { list, node }; const r = this.parent(target, b); if (r) return r; }
    return null;
  }
  stepper(get, set, opts) {
    const w = el('span', 'stepper'), v = get();
    const go = d => { let k = opts.findIndex(o => o >= v - 1e-9); if (k < 0) k = opts.length - 1; let n = d > 0 ? (opts[k] > v + 1e-9 ? opts[k] : opts[Math.min(opts.length - 1, k + 1)]) : opts[Math.max(0, k - 1)]; if (n !== v) this.edit(() => set(n)); else this.sound('refuse'); };
    w.append(btn('st', '−', () => go(-1), 'Decrease'), el('b', 'c-num', String(v)), btn('st', '+', () => go(1), 'Increase'));
    return w;
  }
  numSlot(holder, key, opts) { const x = holder[key]; return x.e === 'num' && !x.bool ? this.stepper(() => holder[key].v, n => { holder[key] = N(n); }, opts) : paint(show(x), el('span')); }
  condBtn(holder) {
    const cur = show(holder.c);
    return btn('cond', cur, () => this.edit(() => { const opts = CONDS.filter(c => this.tier >= 2 || !c.startsWith('n ')); holder.c = condOf(opts[(opts.indexOf(cur) + 1) % opts.length]); }), `Condition: ${cur}. Tap to change`);
  }
  drawHead(s, into) {
    const kw = t => el('span', 'c-kw', t), R20 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 16, 20];
    switch (s.s) {
      case 'call': {
        const { name, args } = s.call, spec = COMMANDS[name];
        into.append(el('span', 'c-fn c-' + (CAT[name] || 'usr'), name), '(');
        if (spec && spec.args.length && !args.length) args.push(N(spec.args[0][1]));
        args.forEach((a, i) => { if (i) into.append(', '); into.append(this.numSlot(args, i, STEPS[name] || R20)); });
        into.append(')'); return;
      }
      case 'repeat': into.append(kw('repeat '), this.numSlot(s, 'n', R20), ':'); return;
      case 'while': into.append(kw('while '), this.condBtn(s), ':'); return;
      case 'if': into.append(kw('if '), this.condBtn(s.arms[0]), ':'); return;
      case 'set': into.append(`${s.v} ${s.op || ''}= `, this.numSlot(s, 'x', [-5, -2, -1, 0, 1, 2, 3, 4, 5, 6, 8, 10, 15, 30, 45, 90])); return;
      case 'for': into.append(kw('for '), `${s.v} `, kw('in '), kw('range'), '('); if (!(s.from.e === 'num' && s.from.v === 0)) into.append(show(s.from) + ', '); into.append(this.numSlot(s, 'to', R20), '):'); return;
      default: paint(head(s), into);
    }
  }
}

// A HolyC interpreter covering the everyday subset of the language.
// Execution is a generator so that Sleep, Play and input can suspend it.
import { COLOR_NAMES } from './dc.js';
import { ona2freq, freq2ona } from './music.js';

export class HCError extends Error { constructor(m, line) { super(m); this.line = line; } }
class Throw { constructor(v) { this.v = v; } }
class Exit {}

const TYPES = new Set(['U0', 'U8', 'I8', 'U16', 'I16', 'U32', 'I32', 'U64', 'I64', 'F64', 'Bool', 'CDC', 'CDate', 'CTask', 'CDoc']);
const OPS = ['<<=', '>>=', '...', '==', '!=', '<=', '>=', '&&', '||', '^^', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '->'];

const bare = o => Object.assign(Object.create(null), o);
const big = v => (Number.isFinite(v) ? BigInt(Math.trunc(v)) : 0n);

export function lex(src, defs = bare()) {
  const T = []; let i = 0, line = 1; const n = src.length;
  const err = m => { throw new HCError(m, line); };
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { let d = 1; i += 2; while (i < n && d) { if (src[i] === '/' && src[i + 1] === '*') { d++; i += 2; } else if (src[i] === '*' && src[i + 1] === '/') { d--; i += 2; } else { if (src[i] === '\n') line++; i++; } } continue; }
    if (c === '#') {
      let j = i; while (j < n && src[j] !== '\n') j++; const d = src.slice(i + 1, j).replace(/\/\/.*$/, '').trim(); i = j;
      const m = /^define\s+(\w+)\s*(.*)$/.exec(d); if (m) { const body = lex(m[2], defs).slice(0, -1); if (body.length > 2000) err('Macro too long'); defs[m[1]] = body; continue; }
      if (/^(include|help_index|help_file|exe|if|endif|else|assert)/.test(d)) { if (d.startsWith('include')) T.push({ t: 'inc', v: (/"([^"]*)"/.exec(d) || [])[1] || '', line }); continue; }
      err('Unknown directive #' + d.split(/\s/)[0]);
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1]))) {
      const m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|(?:\d+(?:\.(?!\.)\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/.exec(src.slice(i, i + 40))[0];
      T.push({ t: 'num', v: Number(m), f: !/^0[xXbB]/.test(m) && /[.eE]/.test(m), line }); i += m.length; continue;
    }
    if (/[A-Za-z_\u0080-\uffff]/.test(c)) {
      let j = i + 1; while (j < n && /[\w\u0080-\uffff]/.test(src[j])) j++; const w = src.slice(i, j); i = j;
      if (defs[w]) { if (T.length > 200000) err('Program too long'); for (const t of defs[w]) T.push({ ...t, line }); } else T.push({ t: 'id', v: w, line }); continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1, s = '';
      while (j < n && src[j] !== c) {
        if (src[j] === '\\') { const e = src[++j]; if (e === 'x') { s += String.fromCharCode(parseInt(src.substr(j + 1, 2), 16)); j += 2; } else s += { n: '\n', t: '\t', r: '\r', 0: '\0', d: '$' }[e] ?? e; j++; }
        else if (src[j] === '$' && src[j + 1] === '$' && c === '"') { s += '$'; j += 2; } // DolDoc escape
        else { if (src[j] === '\n') line++; s += src[j++]; }
      }
      if (j >= n) err('Unterminated string'); i = j + 1;
      if (c === '"') { const p = T[T.length - 1]; if (p && p.t === 'str') p.v += s; else T.push({ t: 'str', v: s, line }); }
      else { let v = 0; for (let k = Math.min(7, s.length) - 1; k >= 0; k--) v = v * 256 + s.charCodeAt(k); T.push({ t: 'num', v, ch: true, line }); }
      continue;
    }
    const op = OPS.find(o => src.startsWith(o, i)) || c;
    if (!'{}()[];,.+-*/%&|^!<>=?:`~'.includes(op) && !OPS.includes(op)) err(`Unexpected '${c}'`);
    T.push({ t: 'op', v: op, line }); i += op.length;
  }
  T.push({ t: 'eof', v: '<end>', line }); return T;
}

// HolyC precedence, loosest last. Shifts and power bind tightest; bitwise ops sit above + and -.
const PREC = [['`', '<<', '>>'], ['*', '/', '%'], ['&'], ['^'], ['|'], ['+', '-'], ['<', '>', '<=', '>='], ['==', '!='], ['&&'], ['^^'], ['||']];
const ASSIGN = ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='];

class Parser {
  constructor(T, vm) { this.T = T; this.i = 0; this.vm = vm; }
  get p() { return this.T[this.i]; }
  at(k = 1) { return this.T[Math.min(this.i + k, this.T.length - 1)]; }
  is(v) { return (this.p.t === 'op' || this.p.t === 'id') && this.p.v === v; }
  eat(v) { if (this.is(v)) { this.i++; return true; } return false; }
  need(v) { if (!this.eat(v)) this.err(`Expecting '${v}' but found '${this.p.v}'`); }
  err(m) { throw new HCError(m, this.p.line); }
  id() { if (this.p.t !== 'id') this.err(`Expecting a name but found '${this.p.v}'`); return this.T[this.i++].v; }
  isType(t = this.p) { return t.t === 'id' && (TYPES.has(t.v) || this.vm.classes[t.v] || ['public', 'static', 'extern', '_extern', 'reg', 'noreg'].includes(t.v)); }
  type() { while (['public', 'static', 'extern', '_extern', 'reg', 'noreg'].includes(this.p.v) && this.p.t === 'id') this.i++; return this.id(); }
  prog() { const b = []; while (this.p.t !== 'eof') b.push(this.stmt()); return { k: 'block', b }; }
  block() { this.need('{'); const b = []; while (!this.is('}')) { if (this.p.t === 'eof') this.err("Missing '}'"); b.push(this.stmt()); } this.i++; return { k: 'block', b }; }
  stmt() {
    const t = this.p, line = t.line;
    if (t.t === 'inc') { this.i++; return { k: 'inc', v: t.v, line }; }
    if (this.is('{')) return this.block();
    if (this.eat(';')) return { k: 'nop' };
    if (t.t === 'str') { this.i++; const a = [{ k: 'str', v: t.v }]; if (t.v === '' && !this.is(';') && !this.is(',')) a[0] = this.expr(); while (this.eat(',')) a.push(this.expr()); this.need(';'); return { k: 'print', a, line }; }
    if (t.t === 'num' && t.ch && this.at().v === ';') { this.i += 2; return { k: 'putc', v: t.v }; }
    if (t.t === 'num' && t.ch && t.v === 0) { this.i++; const e = this.expr(); this.need(';'); return { k: 'putc', e }; }
    if (t.t === 'id') switch (t.v) {
      case 'if': { this.i++; this.need('('); const c = this.expr(); this.need(')'); const a = this.stmt(); const b = this.eat('else') ? this.stmt() : null; return { k: 'if', c, a, b }; }
      case 'while': { this.i++; this.need('('); const c = this.expr(); this.need(')'); return { k: 'while', c, b: this.stmt() }; }
      case 'do': { this.i++; const b = this.stmt(); this.need('while'); this.need('('); const c = this.expr(); this.need(')'); this.need(';'); return { k: 'do', c, b }; }
      case 'for': { this.i++; this.need('('); const init = this.is(';') ? (this.i++, { k: 'nop' }) : this.isType() ? this.decl() : this.simple(); const c = this.is(';') ? null : this.expr(); this.need(';'); const inc = this.is(')') ? null : this.comma(); this.need(')'); return { k: 'for', init, c, inc, b: this.stmt() }; }
      case 'return': { this.i++; const e = this.is(';') ? null : this.expr(); this.need(';'); return { k: 'ret', e }; }
      case 'break': this.i++; this.need(';'); return { k: 'break' };
      case 'continue': this.err("HolyC has no 'continue'");
      case 'throw': { this.i++; let e = null; if (this.eat('(')) { if (!this.is(')')) e = this.expr(); while (this.eat(',')) this.expr(); this.need(')'); } this.need(';'); return { k: 'throw', e }; }
      case 'try': { this.i++; const a = this.stmt(); this.need('catch'); return { k: 'try', a, b: this.stmt() }; }
      case 'switch': return this.swtch();
      case 'class': case 'union': {
        this.i++; const name = this.id(); let base = []; if (this.eat(':')) base = this.vm.classes[this.id()] || [];
        this.vm.classes[name] = base; this.need('{'); const f = [...base];
        while (!this.eat('}')) { if (this.p.t === 'eof') this.err("Missing '}'"); const ty = this.type(); do { let ptr = false; while (this.eat('*')) ptr = true; const m = this.id(); let len = 0; if (this.eat('[')) { len = this.vm.const(this.expr()); this.need(']'); } while (this.p.t === 'id') { this.i++; if (this.p.t === 'str' || this.p.t === 'num') this.i++; } f.push({ m, ty, ptr, len }); } while (this.eat(',')); this.need(';'); }
        this.eat(';'); this.vm.classes[name] = f; return { k: 'nop' };
      }
      case 'asm': this.err('Inline assembly is not available in this shell');
    }
    if (this.isType()) return this.decl();
    return this.simple();
  }
  simple() { const e = this.comma(), line = this.p.line; if (this.p.t !== 'eof') this.need(';'); return { k: 'expr', e, line }; }
  comma() { const a = [this.expr()]; while (this.eat(',')) a.push(this.expr()); return a.length > 1 ? { k: 'seq', a } : a[0]; }
  swtch() {
    this.i++; const br = this.eat('['); if (!br) this.need('('); const e = this.expr(); this.need(br ? ']' : ')'); this.need('{');
    const cases = [], body = []; let next = 0, depth = 0;
    const walk = () => {
      while (!this.is('}')) {
        if (this.p.t === 'eof') this.err("Missing '}'");
        if (this.eat('case')) { let lo = next, hi; if (!this.is(':')) { lo = this.vm.const(this.expr()); hi = this.eat('...') ? this.vm.const(this.expr()) : lo; } else hi = lo; next = hi + 1; this.need(':'); cases.push({ lo, hi, at: body.length, depth }); }
        else if (this.eat('default')) { this.need(':'); cases.push({ def: true, at: body.length, depth }); }
        else if (this.is('start') && this.at().v === ':') { this.i += 2; body.push({ k: 'sub', open: true }); depth++; walk(); }
        else if (this.is('end') && this.at().v === ':') { this.i += 2; body.push({ k: 'sub', open: false }); depth--; return; }
        else body.push(this.stmt());
      }
    };
    walk(); this.need('}'); return { k: 'switch', e, cases, body };
  }
  decl() {
    const ty = this.type(), line = this.p.line; let ptr = false; while (this.eat('*')) ptr = true;
    const name = this.id();
    if (this.is('(')) {
      this.i++; const ps = []; let va = false;
      while (!this.is(')')) {
        if (this.eat('...')) { va = true; break; }
        const pt = this.type(); let pp = false; while (this.eat('*')) pp = true; const pn = this.id(); const d = this.eat('=') ? this.expr() : null; ps.push({ n: pn, ty: pt, ptr: pp, d });
        if (!this.eat(',') && !this.eat(';')) break;
      }
      this.need(')'); if (this.eat(';')) return { k: 'nop' };
      this.vm.fns[name] ||= { name, ps, va, ty }; const b = this.block(); return { k: 'fn', f: { name, ps, va, ty, b } };
    }
    const out = []; let first = true;
    for (;;) {
      let nm = name; if (!first) { ptr = false; while (this.eat('*')) ptr = true; nm = this.id(); } first = false;
      const dims = []; while (this.eat('[')) { dims.push(this.is(']') ? null : this.expr()); this.need(']'); }
      let init = null; if (this.eat('=')) init = this.init();
      out.push({ n: nm, ty, ptr, dims, init }); if (!this.eat(',')) break;
    }
    this.need(';'); return { k: 'var', out, line };
  }
  init() { if (this.eat('{')) { const a = []; while (!this.is('}')) { a.push(this.init()); if (!this.eat(',')) break; } this.need('}'); return { k: 'list', a }; } return this.expr(); }
  expr() { const l = this.bin(PREC.length - 1); if (this.p.t === 'op' && ASSIGN.includes(this.p.v)) { const op = this.T[this.i++].v; return { k: 'asg', op, l, r: this.expr() }; } if (this.is('?')) this.err("HolyC has no '?:' operator"); return l; }
  bin(lv) {
    if (lv < 0) return this.un();
    let l = this.bin(lv - 1);
    if (lv === 6) { // chained comparisons: 1<i<10
      const ch = []; while (this.p.t === 'op' && PREC[6].includes(this.p.v)) { const op = this.T[this.i++].v; ch.push([op, this.bin(5)]); }
      return !ch.length ? l : ch.length === 1 ? { k: 'bin', op: ch[0][0], l, r: ch[0][1] } : { k: 'chain', l, ch };
    }
    while (this.p.t === 'op' && PREC[lv].includes(this.p.v)) { const op = this.T[this.i++].v; l = { k: 'bin', op, l, r: this.bin(lv - 1), line: this.p.line }; }
    return l;
  }
  un() {
    if (this.p.t === 'op') {
      const v = this.p.v;
      if (['-', '!', '~', '+'].includes(v)) { this.i++; return { k: 'un', op: v, e: this.un() }; }
      if (v === '++' || v === '--') { this.i++; return { k: 'inc1', d: v === '++' ? 1 : -1, e: this.un(), pre: true }; }
      if (v === '&') { this.i++; return { k: 'addr', e: this.un() }; }
      if (v === '*') { this.i++; return { k: 'deref', e: this.un() }; }
    }
    return this.post(this.prim());
  }
  post(e) {
    for (;;) {
      if (this.eat('[')) { const i = this.expr(); this.need(']'); e = { k: 'idx', e, i }; }
      else if (this.eat('.') || this.eat('->')) e = { k: 'mem', e, m: this.id() };
      else if (this.is('++') || this.is('--')) e = { k: 'inc1', d: this.T[this.i++].v === '++' ? 1 : -1, e };
      else if (this.is('(') && this.isType(this.at())) { this.i++; const ty = this.type(); let ptr = false; while (this.eat('*')) ptr = true; this.need(')'); e = { k: 'cast', e, ty, ptr }; }
      else if (this.is('(') && e.k !== 'call') { e = { k: 'callv', e, a: this.args() }; }
      else return e;
    }
  }
  args() { this.need('('); const a = []; if (this.eat(')')) return a; for (;;) { a.push(this.is(',') || this.is(')') ? null : this.expr()); if (this.eat(')')) return a; this.need(','); } }
  prim() {
    const t = this.T[this.i++];
    if (t.t === 'num') return { k: 'num', v: t.v, f: t.f };
    if (t.t === 'str') return { k: 'str', v: t.v };
    if (t.v === '(' && t.t === 'op') { const e = this.comma(); this.need(')'); return e; }
    if (t.t === 'id') {
      if (t.v === 'sizeof') { this.need('('); const ty = this.p.v; this.i++; while (!this.is(')') && this.p.t !== 'eof') this.i++; this.need(')'); return { k: 'num', v: bare({ U8: 1, I8: 1, Bool: 1, U16: 2, I16: 2, U32: 4, I32: 4 })[ty] || (this.vm.classes[ty] ? this.vm.classes[ty].length * 8 : 8) }; }
      if (this.is('(') && !this.isType(this.at())) return { k: 'call', n: t.v, a: this.args(), line: t.line };
      return { k: 'var', n: t.v, line: t.line };
    }
    this.i--; this.err(`Unexpected '${t.v}'`);
  }
}

// values: numbers, or {f:number} for F64, strings as char arrays
class F { constructor(v) { this.v = v; } }
const num = v => (v instanceof F ? v.v : typeof v === 'number' ? v : v ? 1 : 0);
const isF = v => v instanceof F;
export const str = s => { const a = Array.from(String(s), c => c.charCodeAt(0)); a.push(0); a.str = true; return a; };
export const js = v => { if (typeof v === 'string') return v; if (Array.isArray(v)) { let s = ''; for (const c of v) { if (!c) break; s += String.fromCharCode(num(c)); } return s; } if (v && v.ptr) return js(v.get()); return String(num(v)); };
const chs = v => { let s = ''; v = num(v); for (let i = 0; v > 0 && i < 8; i++) { s += String.fromCharCode(v % 256); v = Math.floor(v / 256); } return s; };
const truthy = v => (v instanceof F ? v.v !== 0 : Array.isArray(v) || (v && typeof v === 'object') ? true : !!v);

export function format(fmt, args) {
  let k = 0;
  return fmt.replace(/%([-0]*)(\d*)(?:\.(\d*))?(h\*?)?(,?)([dXxcCsfpnDqQe%])/g, (m, fl, w, pr, h, comma, c) => {
    if (c === '%') return '%';
    const a = args[k++]; let s; w = Math.min(+w || 0, 1000);
    switch (c) {
      case 'd': s = String(Math.trunc(num(a))); break;
      case 'X': case 'x': s = (Math.trunc(num(a)) >>> 0 === Math.trunc(num(a)) || num(a) < 0 ? Math.trunc(num(a)) >>> 0 : Math.trunc(num(a))).toString(16); if (c === 'X') s = s.toUpperCase(); break;
      case 'c': s = chs(a); break; case 'C': s = chs(a).toUpperCase(); break;
      case 's': case 'q': case 'Q': s = js(a); break;
      case 'f': case 'n': case 'e': s = num(a).toFixed(pr === undefined ? 6 : Math.min(20, +pr || 0)); break;
      case 'p': s = Math.trunc(num(a)).toString(16).toUpperCase().padStart(16, '0'); break;
      case 'D': s = new Date().toLocaleDateString('en-US'); break;
    }
    if (comma) s = s.replace(/^(-?\d+)/, d => d.replace(/\B(?=(\d{3})+(?!\d))/g, ','));
    if (h) s = s.repeat(Math.min(1000, +w || 0)); else if (w) s = fl.includes('-') ? s.padEnd(+w) : s.padStart(+w, fl.includes('0') ? '0' : ' ');
    return s;
  });
}

const BRK = {}, RET = v => ({ ret: v });
const coerce = (ty, v, ptr) => {
  if (ptr || v === undefined) return v;
  if (ty === 'F64') return new F(num(v));
  if (!TYPES.has(ty) || typeof v === 'object' && !isF(v)) return v;
  let n = Math.trunc(num(v));
  if (ty === 'U8') n &= 255; else if (ty === 'I8') n = n << 24 >> 24; else if (ty === 'U16') n &= 65535; else if (ty === 'I16') n = n << 16 >> 16; else if (ty === 'U32') n >>>= 0; else if (ty === 'I32') n |= 0; else if (ty === 'Bool') n = n ? 1 : 0;
  return n;
};

export class HolyC {
  constructor(host = {}) {
    this.host = host; this.g = new Map(); this.fns = bare(); this.classes = bare({ CD3: [{ m: 'x', ty: 'F64' }, { m: 'y', ty: 'F64' }, { m: 'z', ty: 'F64' }], CD2I32: [{ m: 'x', ty: 'I64' }, { m: 'y', ty: 'I64' }] }); this.defs = bare();
    this.out = ''; this.steps = 0; this.limit = host.limit || 2e6; this.t0 = Date.now(); this.clock = 0;
    const C = { TRUE: 1, FALSE: 0, ON: 1, OFF: 0, NULL: 0, GR_WIDTH: 640, GR_HEIGHT: 480, FONT_WIDTH: 8, FONT_HEIGHT: 8, TEXT_COLS: 80, TEXT_ROWS: 60, CH_SPACE: 32, CH_ESC: 27, I64_MAX: 2 ** 63, I64_MIN: -(2 ** 63), mp_cnt: 4 };
    COLOR_NAMES.forEach((c, i) => C[c] = i);
    for (const k in C) this.g.set(k, { v: C[k], ty: 'I64' });
    for (const [k, v] of [['pi', Math.PI], ['π', Math.PI], ['eps', 1e-10], ['log2_10', Math.log2(10)]]) this.g.set(k, { v: new F(v), ty: 'F64' });
    this.g.set('ans', { v: 0, ty: 'I64' }); this.g.set('ansf', { v: new F(0), ty: 'F64' });
    this.fs = { except_ch: 0, pix_width: 640, pix_height: 480, catch_except: 0 };
    this.g.set('Fs', { v: this.fs, ptr: true });
    this.music = { tempo: new F(2.5), octave: 4, stacatto_factor: new F(.9) }; this.g.set('music', { v: this.music });
    this.lib = bare(this.stdlib()); Object.assign(this.lib, host.lib || {});
  }
  const(e) { const it = this.ev(e, null); let r = it.next(); while (!r.done) r = it.next(); return num(r.value); }
  print(s) { this.out += s; if (this.out.length > 200000) throw new HCError('Too much output'); this.host.print?.(s); }
  dc() { return this.host.dc ? this.host.dc() : (this._dc ||= { color: 0, thick: 1, width: 640, height: 480 }); }
  stdlib() {
    const f1 = f => a => new F(f(num(a))), m2 = f => (a, b) => (isF(a) || isF(b) ? new F(f(num(a), num(b))) : f(num(a), num(b)));
    const self = this, H = this.host, G = (name, n) => (dc, ...a) => { const d = dc && dc.px ? dc : this.dc(); d.thick = Math.min(32, Math.max(1, num(d.thick) || 1)); this.steps += 20; d[name]?.(...a.slice(0, n).map(num)); return 1; };
    const G3 = (name, idx) => (dc, ...a) => { const d = dc && dc.px ? dc : this.dc(); d[name]?.(...idx.map(i => num(a[i]))); return 1; };
    return {
      Print: (f, ...a) => this.print(format(js(f), a)), PutChars: c => this.print(chs(c)),
      Abs: m2(Math.abs), AbsI64: a => Math.abs(num(a)), Sign: m2(Math.sign), SignI64: a => Math.sign(num(a)), Sqr: m2(a => a * a), SqrI64: a => num(a) * num(a),
      Min: m2(Math.min), Max: m2(Math.max), MinI64: (a, b) => Math.min(num(a), num(b)), MaxI64: (a, b) => Math.max(num(a), num(b)),
      Clamp: (a, l, h) => (isF(a) ? new F(Math.min(num(h), Math.max(num(l), num(a)))) : Math.min(num(h), Math.max(num(l), num(a)))), ClampI64: (a, l, h) => Math.min(num(h), Math.max(num(l), num(a))),
      Sqrt: f1(Math.sqrt), Sin: f1(Math.sin), Cos: f1(Math.cos), Tan: f1(Math.tan), ASin: f1(Math.asin), ACos: f1(Math.acos), ATan: f1(Math.atan), Exp: f1(Math.exp), Ln: f1(Math.log), Log2: f1(Math.log2), Log10: f1(Math.log10), Floor: f1(Math.floor), Ceil: f1(Math.ceil), Round: f1(Math.round),
      Pow: (a, b) => new F(num(a) ** num(b)), Pow10: f1(a => 10 ** a), Arg: (a, b) => new F(Math.atan2(num(b), num(a))),
      ToI64: a => Math.trunc(num(a)), ToF64: f1(a => a), ToBool: a => (truthy(a) ? 1 : 0),
      Rand: () => new F(Math.random()), RandU16: () => Math.random() * 65536 | 0, RandI16: () => (Math.random() * 65536 | 0) - 32768, RandU32: () => Math.floor(Math.random() * 2 ** 32), RandI32: () => Math.random() * 2 ** 32 | 0, RandU64: () => Math.floor(Math.random() * 2 ** 52), RandI64: () => Math.floor((Math.random() - .5) * 2 ** 52), Seed: () => 0,
      tS: () => new F((Date.now() - this.t0) / 1000 + this.clock),
      Tri: (t, p) => { const x = 2 * (Math.abs(num(t)) % num(p)) / num(p); return new F(x <= 1 ? x : 2 - x); }, Saw: (t, p) => new F((num(t) % num(p)) / num(p)),
      StrLen: s => js(s).length, StrCmp: (a, b) => { a = js(a); b = js(b); return a < b ? -1 : a > b ? 1 : 0; }, StrNew: s => str(js(s)), MStrPrint: (f, ...a) => str(format(js(f), a)),
      StrCpy: (d, s) => { if (!Array.isArray(d)) throw new HCError('Bad pointer'); const v = str(js(s)); for (let i = 0; i < v.length; i++) d[i] = v[i]; }, Str2I64: s => parseInt(js(s)) || 0, Str2F64: s => new F(parseFloat(js(s)) || 0),
      ToUpper: c => chs(c).toUpperCase().charCodeAt(0) || 0, ToLower: c => chs(c).toLowerCase().charCodeAt(0) || 0,
      MAlloc: n => new Array(Math.trunc(Math.min(65536, Math.max(1, num(n) || 1)))).fill(0), CAlloc: n => new Array(Math.trunc(Math.min(65536, Math.max(1, num(n) || 1)))).fill(0), Free: () => 0,
      Ona2Freq: o => new F(ona2freq(num(o))), Freq2Ona: f => freq2ona(num(f)),
      Snd: (o = 0) => { H.snd?.(num(o)); }, Beep: function* (o = 62) { H.snd?.(num(o)); yield { sleep: .5 }; H.snd?.(0); },
      Sleep: function* (ms) { self.clock += H.virtual ? num(ms) / 1000 : 0; yield { sleep: num(ms) / 1000 }; },
      SleepUntil: function* () { yield { sleep: .01 }; }, Yield: function* () { yield { sleep: 0 }; }, Refresh: function* () { yield { sleep: 1 / 30 }; },
      Play: function* (s, w) { const words = w ? Array.from(w).map(c => String.fromCharCode(c)).join('').split('\0') : []; yield { play: js(s), words, tempo: num(self.music.tempo) }; },
      MusicSettingsRst: () => { this.music.tempo = new F(2.5); this.music.octave = 4; },
      GetStr: function* (m) { if (m) self.print(js(m)); return str((yield { input: 'str' }) ?? ''); },
      GetI64: function* (m, d = 0) { if (m) self.print(js(m)); const v = yield { input: 'str' }; return v ? parseInt(v) || 0 : d; },
      GetF64: function* (m, d = new F(0)) { if (m) self.print(js(m)); const v = yield { input: 'str' }; return v ? new F(parseFloat(v) || 0) : d; },
      GetChar: function* () { const v = yield { input: 'char' }; return (v || '\n').charCodeAt(0); }, GetKey: function* () { const v = yield { input: 'char' }; return (v || '\n').charCodeAt(0); },
      PressAKey: function* () { self.print('Press a key.\n'); yield { input: 'char' }; }, ScanKey: () => 0, ScanChar: () => 0,
      YorN: function* () { self.print('(y or n)? '); const v = yield { input: 'char' }; self.print((v || 'n') + '\n'); return /^y/i.test(v || '') ? 1 : 0; },
      PutExcept: () => this.print(`Except:${chs(this.fs.except_ch)}:0x${num(this.fs.except_ch).toString(16).toUpperCase()}\n`),
      Exit: () => { throw new Exit(); },
      DCAlias: () => this.dc(), DCDel: () => 0, DCFill: (d, c = 15) => { this.dc().fill?.(num(c)); },
      GrPlot: G('plot', 2), GrLine: G('line', 4), GrRect: G('rect', 4), GrCircle: G('circle', 3), GrEllipse: G('ellipse', 5), GrFloodFill: G('flood', 2), GrBorder: G('border', 4),
      GrPlot3: G('plot', 2), GrLine3: G3('line', [0, 1, 3, 4]), GrCircle3: G3('circle', [0, 1, 3]), GrPeek: (d, x, y) => this.dc().peek?.(num(x), num(y)) ?? 0,
      GrPrint: (d, x, y, f, ...a) => { this.dc().print?.(num(x), num(y), format(js(f), a)); },
      SettingsPush: () => 0, SettingsPop: () => 0, WinMax: () => 0, WinBorder: () => 0, DocCursor: () => 0, AutoComplete: () => 0, DocClear: () => { H.clear?.(); },
    };
  }
  /** Compile and return a generator. Its return value is the last expression's value. */
  *run(src) {
    const ast = new Parser(lex(src, this.defs), this).prog(); this.steps = 0; this.depth = 0; this.last = undefined;
    try { yield* this.ex(ast, null); }
    catch (e) { if (e instanceof Exit) return; if (e instanceof Throw) throw new HCError(`Unhandled exception '${chs(e.v)}'`); throw e; }
    finally { this.host.snd?.(0); }
    if (this.last !== undefined) { if (isF(this.last)) this.g.get('ansf').v = this.last; this.g.set('ans', { v: this.last, ty: isF(this.last) ? 'F64' : 'I64', ptr: typeof this.last === 'object' && !isF(this.last) }); }
    return this.last === undefined ? undefined : isF(this.last) ? { f: this.last.v } : typeof this.last === 'number' ? { i: this.last } : { s: js(this.last) };
  }
  /** Run to completion without waiting (tests, demos). */
  exec(src, inputs = []) { this.out = ''; const it = this.run(src); let r = it.next(), n = 0; while (!r.done) { if (++n > 1e5) throw new HCError('Program ran too long'); r = it.next(r.value.input ? inputs.shift() ?? '' : undefined); } return { out: this.out, val: r.value }; }

  tick(line) { if (++this.steps > this.limit) throw new HCError('Break (program ran too long)', line); }
  make(ty, ptr) { if (ptr) return 0; const c = this.classes[ty]; if (c) { const o = {}; for (const f of c) o[f.m] = f.len ? new Array(Math.trunc(Math.min(65536, Math.max(0, f.len) || 0))).fill(0).map(() => this.make(f.ty, f.ptr)) : this.make(f.ty, f.ptr); Object.defineProperty(o, '_c', { value: c }); return o; } return ty === 'F64' ? new F(0) : 0; }
  arr(dims, ty, ptr, k = 0) { const n = Math.trunc(dims[k]) || 0; if (n < 0 || dims.reduce((a, b) => a * Math.max(1, b || 1), 1) > 1e6) throw new HCError('Bad array size'); return Array.from({ length: n }, () => (k + 1 < dims.length ? this.arr(dims, ty, ptr, k + 1) : this.make(ty, ptr))); }
  *fill(init, ty, ptr, env) { if (init.k === 'list') { const a = []; for (const e of init.a) a.push(yield* this.fill(e, ty, ptr, env)); return a; } return coerce(ty, yield* this.ev(init, env), ptr); }

  *ex(s, env) {
    switch (s.k) {
      case 'nop': case 'sub': return;
      case 'block': for (const q of s.b) { const r = yield* this.ex(q, env); if (r) return r; } return;
      case 'inc': this.host.include?.(s.v); return;
      case 'fn': this.fns[s.f.name] = s.f; return;
      case 'var': for (const d of s.out) {
        let v;
        if (d.dims.length) {
          if (d.init?.k === 'str') v = str(d.init.v);
          else { const dims = []; for (const e of d.dims) dims.push(e ? num(yield* this.ev(e, env)) : d.init?.a?.length || 0); v = this.arr(dims, d.ty, d.ptr); if (d.init) { const f = yield* this.fill(d.init, d.ty, d.ptr, env); f.forEach((x, i) => v[i] = x); } }
        } else if (d.init) { v = coerce(d.ty, yield* this.ev(d.init, env), d.ptr); if (d.ty === 'CDC' || (d.ptr && this.classes[d.ty] && Array.isArray(v))) v = this.classes[d.ty] ? this.make(d.ty) : v; }
        else v = this.make(d.ty, d.ptr);
        (env || this.g).set(d.n, { v, ty: d.ty, ptr: d.ptr, arr: d.dims.length > 0 });
      } return;
      case 'print': { const a = []; for (const e of s.a) a.push(yield* this.ev(e, env)); this.print(format(js(a[0]), a.slice(1))); if (!env) this.last = undefined; return; }
      case 'putc': this.print(chs(s.e ? yield* this.ev(s.e, env) : s.v)); return;
      case 'expr': { const v = yield* this.ev(s.e, env); if (!env) this.last = v; return; }
      case 'if': return truthy(yield* this.ev(s.c, env)) ? yield* this.ex(s.a, env) : s.b ? yield* this.ex(s.b, env) : undefined;
      case 'while': while (truthy(yield* this.ev(s.c, env))) { yield* this.spin(); const r = yield* this.ex(s.b, env); if (r === BRK) break; if (r) return r; } return;
      case 'do': do { yield* this.spin(); const r = yield* this.ex(s.b, env); if (r === BRK) break; if (r) return r; } while (truthy(yield* this.ev(s.c, env))); return;
      case 'for': yield* this.ex(s.init, env); while (!s.c || truthy(yield* this.ev(s.c, env))) { yield* this.spin(); const r = yield* this.ex(s.b, env); if (r === BRK) break; if (r) return r; if (s.inc) yield* this.ev(s.inc, env); } return;
      case 'ret': return RET(s.e ? yield* this.ev(s.e, env) : undefined);
      case 'break': return BRK;
      case 'throw': throw new Throw(s.e ? num(yield* this.ev(s.e, env)) : 0);
      case 'try': try { return yield* this.ex(s.a, env); } catch (e) { if (!(e instanceof Throw)) throw e; this.fs.except_ch = e.v; return yield* this.ex(s.b, env); }
      case 'switch': {
        const v = num(yield* this.ev(s.e, env)), c = s.cases.find(c => !c.def && v >= c.lo && v <= c.hi) || s.cases.find(c => c.def); if (!c) return;
        let depth = c.depth;
        if (depth) { // sub_switch: run the shared prologue before jumping in
          let i = c.at - 1; while (i >= 0 && !(s.body[i].k === 'sub' && s.body[i].open)) i--;
          const first = Math.min(...s.cases.filter(q => q.at > i).map(q => q.at));
          for (let j = i + 1; j < first; j++) { const r = yield* this.ex(s.body[j], env); if (r) return r === BRK ? undefined : r; }
        }
        for (let i = c.at; i < s.body.length; i++) {
          const q = s.body[i]; if (q.k === 'sub') { depth += q.open ? 1 : -1; continue; }
          const r = yield* this.ex(q, env);
          if (r === BRK) { if (depth > 0) { while (i < s.body.length && !(s.body[i].k === 'sub' && !s.body[i].open)) i++; depth--; continue; } break; }
          if (r) return r;
        }
        return;
      }
    }
  }
  *spin() { this.tick(); if (this.steps - (this.spun || 0) > 20000 || this.steps < this.spun) { this.spun = this.steps; if (this.host.yieldOften) yield { sleep: 0 }; } }
  look(n, env) { return (env && env.get(n)) || this.g.get(n); }
  *ref(e, env) {
    if (e.k === 'var') { const r = this.look(e.n, env); if (!r) throw new HCError(`Undefined identifier '${e.n}'`, e.line); return { get: () => r.v, set: v => r.v = r.arr ? v : coerce(r.ty, v, r.ptr) }; }
    if (e.k === 'idx') { const a = yield* this.ev(e.e, env), i = num(yield* this.ev(e.i, env)); if (!Array.isArray(a)) throw new HCError('Not an array'); if (i < 0 || i >= a.length) { if (a.str && i >= 0 && i < 65536) while (a.length <= i) a.push(0); else throw new HCError(`Index ${i} out of range`); } return { get: () => a[i], set: v => a[i] = isF(a[i]) ? new F(num(v)) : isF(v) ? Math.trunc(v.v) : v }; }
    if (e.k === 'mem') { let o = yield* this.ev(e.e, env); if (o?.ptr) o = o.get(); if (!o || typeof o !== 'object') throw new HCError(`No member '${e.m}'`); const f = o._c?.find(f => f.m === e.m); if ((o._c && !f) || (!o._c && (e.m in Object.prototype || (o.px && !['color', 'thick', 'width', 'height'].includes(e.m))))) throw new HCError(`Invalid member '${e.m}'`); return { get: () => o[e.m] ?? 0, set: v => o[e.m] = f ? coerce(f.ty, v, f.ptr) : isF(o[e.m]) ? new F(num(v)) : isF(v) ? v.v : v }; }
    if (e.k === 'deref') { const p = yield* this.ev(e.e, env); if (p?.ptr) return p; if (Array.isArray(p)) return { get: () => p[0], set: v => p[0] = v }; throw new HCError('Bad pointer'); }
    if (e.k === 'cast') return yield* this.ref(e.e, env);
    throw new HCError('Cannot assign to that');
  }
  op(op, a, b) {
    const x = num(a), y = num(b), f = isF(a) || isF(b), R = v => (f ? new F(v) : v);
    switch (op) {
      case '+': return R(x + y); case '-': return R(x - y); case '*': return R(x * y);
      case '/': if (!f && !y) throw new Throw(1); return f ? new F(x / y) : Math.trunc(x / y);
      case '%': if (!f && !y) throw new Throw(1); return R(x % y);
      case '`': return new F(x ** y);
      case '<<': return x * 2 ** y; case '>>': return Math.floor(x / 2 ** y);
      case '&': return Number(big(x) & big(y)); case '|': return Number(big(x) | big(y)); case '^': return Number(big(x) ^ big(y));
      case '<': return +(x < y); case '>': return +(x > y); case '<=': return +(x <= y); case '>=': return +(x >= y);
      case '==': return +(Array.isArray(a) ? a === b : x === y); case '!=': return +(Array.isArray(a) ? a !== b : x !== y);
    }
  }
  *ev(e, env) {
    switch (e.k) {
      case 'num': return e.f ? new F(e.v) : e.v;
      case 'str': return str(e.v);
      case 'seq': { let v; for (const q of e.a) v = yield* this.ev(q, env); return v; }
      case 'var': { const r = this.look(e.n, env); if (r) return r.v; if (this.fns[e.n] || this.lib[e.n]) return yield* this.call(e.n, [], env, e.line); throw new HCError(`Undefined identifier '${e.n}'`, e.line); }
      case 'call': return yield* this.call(e.n, e.a, env, e.line);
      case 'callv': { const f = yield* this.ev(e.e, env); if (f?.fn) return yield* this.call(f.fn, e.a, env); throw new HCError('Not a function'); }
      case 'un': { const v = yield* this.ev(e.e, env); return e.op === '-' ? (isF(v) ? new F(-v.v) : -num(v)) : e.op === '!' ? +!truthy(v) : e.op === '~' ? ~num(v) : v; }
      case 'bin': {
        if (e.op === '&&') return +(truthy(yield* this.ev(e.l, env)) && truthy(yield* this.ev(e.r, env)));
        if (e.op === '||') return +(truthy(yield* this.ev(e.l, env)) || truthy(yield* this.ev(e.r, env)));
        if (e.op === '^^') return +(truthy(yield* this.ev(e.l, env)) !== truthy(yield* this.ev(e.r, env)));
        const a = yield* this.ev(e.l, env), b = yield* this.ev(e.r, env);
        if (e.op === '+' && Array.isArray(a)) { const s = a.slice(num(b)); s.str = a.str; return s; }
        try { return this.op(e.op, a, b); } catch (x) { if (x instanceof Throw && x.v === 1) throw new HCError('Division by zero', e.line); throw x; }
      }
      case 'chain': { let a = yield* this.ev(e.l, env); for (const [op, r] of e.ch) { const b = yield* this.ev(r, env); if (!this.op(op, a, b)) return 0; a = b; } return 1; }
      case 'asg': { const r = yield* this.ref(e.l, env); let v = yield* this.ev(e.r, env); if (e.op !== '=') v = this.op(e.op.slice(0, -1), r.get(), v); return r.set(v); }
      case 'inc1': { const r = yield* this.ref(e.e, env), o = r.get(), n = r.set(this.op('+', o, e.d)); return e.pre ? n : o; }
      case 'idx': { const a = yield* this.ev(e.e, env), i = num(yield* this.ev(e.i, env)); if (!Array.isArray(a)) throw new HCError('Not an array'); if (i < 0 || i >= a.length) { if (a.str) return 0; throw new HCError(`Index ${i} out of range`); } return a[i]; }
      case 'mem': return (yield* this.ref(e, env)).get();
      case 'addr': if (e.e.k === 'var' && !this.look(e.e.n, env) && (this.fns[e.e.n] || this.lib[e.e.n])) return { fn: e.e.n }; return { ...(yield* this.ref(e.e, env)), ptr: true };
      case 'deref': { const p = yield* this.ev(e.e, env); if (p?.ptr) return p.get(); if (Array.isArray(p)) return p[0]; if (p && typeof p === 'object') return p; throw new HCError('Bad pointer'); }
      case 'cast': { const v = yield* this.ev(e.e, env); return e.ptr ? (Array.isArray(v) && this.classes[e.ty] ? this.make(e.ty) : v) : coerce(e.ty, v); }
    }
    throw new HCError('Unsupported expression');
  }
  *call(n, args, env, line) {
    const r = this.look(n, env); if (r?.v?.fn) n = r.v.fn;
    const f = this.fns[n];
    if (f?.b) {
      if (++this.depth > 400) { this.depth = 0; throw new HCError('Stack overflow', line); }
      const loc = new Map();
      for (let i = 0; i < f.ps.length; i++) { const p = f.ps[i], a = args[i]; let v; if (a) v = yield* this.ev(a, env); else if (p.d) v = yield* this.ev(p.d, null); else { this.depth--; throw new HCError(`Missing argument '${p.n}' for ${n}`, line); } loc.set(p.n, { v: coerce(p.ty, v, p.ptr), ty: p.ty, ptr: p.ptr }); }
      if (f.va) { const va = []; for (const a of args.slice(f.ps.length)) va.push(yield* this.ev(a, env)); loc.set('argc', { v: va.length, ty: 'I64' }); loc.set('argv', { v: va, ty: 'I64', arr: true }); }
      this.tick(line);
      try { const res = yield* this.ex(f.b, loc); return res && res !== BRK && res.ret !== undefined ? coerce(f.ty, res.ret, typeof res.ret === 'object' && !isF(res.ret)) : undefined; } finally { this.depth--; }
    }
    const L = this.lib[n]; if (!L) throw new HCError(`Undefined identifier '${n}'`, line);
    const a = []; for (const q of args) a.push(q ? yield* this.ev(q, env) : undefined);
    const res = L(...a); return res && typeof res.next === 'function' && typeof res.throw === 'function' ? yield* res : res;
  }
}
export { F as F64, num, chs };

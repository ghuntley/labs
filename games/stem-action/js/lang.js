// Bit's language: a small Python-like subset. Parsed to a tree and walked by
// a generator. Nothing here touches eval, the DOM, the network or JS objects
// by name: programs can only call the whitelisted commands and sensors.
import { T } from './tuning.js';

// Commands take time and energy. args: [name, default, min, max]
export const COMMANDS = {
  zap: { args: [], cost: 8, sec: 0.35, tier: 0, help: 'Shoot the nearest bot' },
  move: { args: [['metres', 3, -10, 10]], cost: 2, sec: 0, tier: 0, help: 'Fly forward (metres)' },
  turn: { args: [['degrees', 90, -360, 360]], cost: 1, sec: 0, tier: 0, help: 'Turn left (degrees); negative turns right' },
  laser: { args: [], cost: 16, sec: 0.4, tier: 0, help: 'Piercing beam straight ahead' },
  wait: { args: [['seconds', 0.5, 0, 5]], cost: 0, sec: 0, tier: 0, help: 'Pause for a moment' },
  nova: { args: [], cost: 30, sec: 0.6, tier: 1, help: 'Blast everything around Bit' },
  shield: { args: [], cost: 40, sec: 0.5, tier: 1, help: 'Give your rover a 20-point shield (once every 6 s)' },
  hack: { args: [], cost: 12, sec: 0.6, tier: 0, help: 'Fly to the nearest relay or firewall and hack it' },
  aim: { args: [], cost: 2, sec: 0.1, tier: 1, help: 'Face the nearest bot' },
  home: { args: [], cost: 0, sec: 0, tier: 1, help: 'Fly back to your rover' },
};
export const SENSORS = {
  enemies: { args: [['metres', 8, 0, 40]], tier: 1, help: 'How many bots are within range of Bit' },
  distance: { args: [], tier: 1, help: 'Metres to the nearest bot (99 if none)' },
  health: { args: [], tier: 1, help: 'Your rover health, 0 to 100' },
  energy: { args: [], tier: 1, help: "Bit's energy, 0 to 100" },
  relays: { args: [], tier: 1, help: 'Relays and firewalls left to hack' },
};
const PURE = {
  abs: { n: 1, f: Math.abs }, min: { n: 2, f: Math.min }, max: { n: 2, f: Math.max }, round: { n: 1, f: Math.round },
};
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const KEYWORDS = new Set(['repeat', 'for', 'in', 'range', 'while', 'if', 'elif', 'else', 'def', 'and', 'or', 'not', 'True', 'False', 'break', 'continue', 'pass', 'return']);

export class CodeError extends Error {
  constructor(msg, line) { super(msg); this.line = line; }
}
const err = (msg, line) => { throw new CodeError(msg, line); };

// ---------------------------------------------------------------- lexer
function lex(src) {
  if (typeof src !== 'string') err('Code must be text.', 1);
  if (src.length > T.codeMaxChars) err(`That program is too long (limit ${T.codeMaxChars} characters).`, 1);
  const lines = src.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  if (lines.length > T.codeMaxLines * 1.5) err(`Too many lines (limit ${T.codeMaxLines}).`, T.codeMaxLines);
  const out = [], indents = [0];
  let count = 0;
  lines.forEach((raw, i) => {
    const line = i + 1;
    const text = raw.replace(/#.*$/, '').replace(/\s+$/, '');
    if (!text.trim()) return;
    if (++count > T.codeMaxLines) err(`Too many lines (limit ${T.codeMaxLines}).`, line);
    const ind = text.length - text.trimStart().length;
    if (ind > indents[indents.length - 1]) { indents.push(ind); out.push({ t: 'in', line }); }
    while (ind < indents[indents.length - 1]) {
      indents.pop(); out.push({ t: 'out', line });
      if (ind > indents[indents.length - 1]) err('This line is indented oddly. Line it up with the block above.', line);
    }
    const re = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z_0-9]*)|(==|!=|<=|>=|\+=|-=|\*=|\/\/=|\/\/|[-+*/%<>():=,]))/y;
    re.lastIndex = ind;
    let pos = ind;
    while (pos < text.length) {
      re.lastIndex = pos;
      const m = re.exec(text);
      if (!m) {
        const ch = text.slice(pos).trim()[0];
        if (ch === '{' || ch === '}' || ch === ';') err(`Bit's code doesn't use "${ch}". End the line with ":" and indent the lines inside.`, line);
        if (ch === '"' || ch === "'") err('Bit only understands numbers, not text in quotes.', line);
        if (ch === '&' || ch === '|') err('Use the words "and" / "or" here.', line);
        err(`Bit doesn't understand "${ch}".`, line);
      }
      pos = re.lastIndex;
      if (m[1] !== undefined) out.push({ t: 'num', v: Math.min(1e6, parseFloat(m[1])), line });
      else if (m[2] !== undefined) {
        if (m[2].length > 20) err('That name is too long.', line);
        out.push({ t: KEYWORDS.has(m[2]) ? 'kw' : 'id', v: m[2], line });
      } else out.push({ t: 'op', v: m[3], line });
    }
    out.push({ t: 'nl', line });
  });
  const end = lines.length;
  while (indents.length > 1) { indents.pop(); out.push({ t: 'out', line: end }); }
  out.push({ t: 'end', line: end });
  return out;
}

// ---------------------------------------------------------------- parser
export function parse(src) {
  const toks = lex(src);
  let i = 0, depth = 0, loops = 0, fnDepth = 0;
  const funcs = new Map();
  const peek = () => toks[i];
  const is = (v, t) => { const k = toks[i]; return k.v === v && (t ? k.t === t : k.t === 'op' || k.t === 'kw'); };
  const eat = v => (is(v) ? toks[i++] : null);
  const need = (v, msg) => eat(v) || err(msg || `Expected "${v}" here.`, peek().line);
  const ident = what => { const k = peek(); if (k.t !== 'id') err(`Expected ${what}.`, k.line); i++; return k.v; };
  const endLine = () => { if (peek().t === 'nl') { i++; return; } if (peek().t === 'end' || peek().t === 'out') return; err(is('=') ? 'Use "==" to compare two things.' : `Unexpected "${peek().v ?? ''}" at the end of the line.`, peek().line); };

  // Pre-scan function definitions so calls can come first.
  for (let j = 0; j < toks.length; j++) if (toks[j].t === 'kw' && toks[j].v === 'def' && toks[j + 1]?.t === 'id') {
    let n = 0;
    for (let k = j + 3; toks[k] && toks[k].v !== ')' && k < j + 12; k++) if (toks[k].t === 'id') n++;
    funcs.set(toks[j + 1].v, n);
  }

  function block(owner) {
    const line = toks[i - 1].line;
    if (is('=')) err('Use "==" to compare two things.', line);
    need(':', `Put a ":" at the end of the ${owner} line.`);
    if (peek().t !== 'nl') { // one simple statement may share the line, as in Python
      const k = peek();
      if (k.t === 'kw' && !['break', 'continue', 'pass', 'return'].includes(k.v)) err(`Start the body of ${owner} on the next line, indented.`, line);
      return [stmt()];
    }
    i++;
    if (peek().t !== 'in') err(`Indent the lines that belong inside ${owner}.`, line);
    i++;
    if (++depth > T.codeMaxDepth) err('Too many blocks inside each other.', line);
    const body = [];
    while (peek().t !== 'out' && peek().t !== 'end') body.push(stmt());
    i++; depth--;
    return body;
  }

  function stmt() {
    const k = peek(), line = k.line;
    if (k.t === 'in') err('This line is indented but nothing above it opened a block.', line);
    if (k.t === 'kw') {
      switch (k.v) {
        case 'repeat': { i++; const n = expr(); loops++; const body = block('repeat'); loops--; return { s: 'repeat', n, body, line }; }
        case 'for': {
          i++; const v = ident('a loop variable like i');
          need('in', 'Write loops like "for i in range(4):".'); need('range', 'Write loops like "for i in range(4):".'); need('(');
          const a = expr(); let b = null; if (eat(',')) b = expr();
          need(')'); loops++; const body = block('for'); loops--;
          return { s: 'for', v, from: b ? a : { e: 'num', v: 0 }, to: b || a, body, line };
        }
        case 'while': { i++; const c = expr(); loops++; const body = block('while'); loops--; return { s: 'while', c, body, line }; }
        case 'if': {
          i++; const arms = [{ c: expr(), body: block('if'), line }]; let other = null;
          for (;;) {
            if (is('elif')) { const l = toks[i++].line; arms.push({ c: expr(), body: block('elif'), line: l }); continue; }
            if (is('else')) { i++; other = block('else'); }
            break;
          }
          return { s: 'if', arms, other, line };
        }
        case 'def': {
          i++; if (depth > 0) err('Define functions at the top level, not inside another block.', line);
          const name = ident('a function name');
          if (has(COMMANDS, name) || has(SENSORS, name) || has(PURE, name)) err(`"${name}" is already a command. Pick another name.`, line);
          need('('); const params = [];
          if (!is(')')) do params.push(ident('a parameter name')); while (eat(','));
          need(')');
          if (params.length > 3) err('At most 3 parameters, please.', line);
          fnDepth++; const saved = loops; loops = 0; const body = block('def'); loops = saved; fnDepth--;
          return { s: 'def', name, params, body, line };
        }
        case 'break': case 'continue': i++; if (!loops) err(`"${k.v}" only works inside a loop.`, line); endLine(); return { s: k.v, line };
        case 'pass': i++; endLine(); return { s: 'pass', line };
        case 'return': {
          i++; if (!fnDepth) err('"return" only works inside a def.', line);
          const x = peek().t === 'nl' ? null : expr(); endLine(); return { s: 'return', x, line };
        }
        case 'elif': case 'else': err(`"${k.v}" needs an "if" above it with the same indent.`, line);
      }
    }
    if (k.t === 'id') {
      const nx = toks[i + 1];
      if (nx.t === 'op' && ['=', '+=', '-=', '*=', '//='].includes(nx.v)) {
        if (has(COMMANDS, k.v) || has(SENSORS, k.v)) err(`"${k.v}" is a command, so it can't be a variable.`, line);
        i += 2; const x = expr(); endLine();
        return { s: 'set', v: k.v, op: nx.v === '=' ? null : nx.v.slice(0, -1), x, line };
      }
      if (nx.t !== 'op' || nx.v !== '(') {
        if (has(COMMANDS, k.v)) err(`Add brackets to run a command: ${k.v}().`, line);
        err(`Bit doesn't know what "${k.v}" means on its own.`, line);
      }
      const call = atom(); endLine();
      return { s: 'call', call, line };
    }
    err(`A line can't start with "${k.v}".`, line);
  }

  let edepth = 0;
  function expr() { if (++edepth > 24) err('That expression is nested too deeply.', peek().line); const x = orE(); edepth--; return x; }
  function orE() { let a = andE(); while (eat('or')) a = { e: 'or', a, b: andE() }; return a; }
  function andE() { let a = notE(); while (eat('and')) a = { e: 'and', a, b: notE() }; return a; }
  function notE() { if (eat('not')) { if (++edepth > 24) err('Too many "not"s.', peek().line); const a = notE(); edepth--; return { e: 'not', a }; } return cmpE(); }
  function cmpE() {
    const a = addE();
    for (const op of ['==', '!=', '<=', '>=', '<', '>']) if (eat(op)) return { e: 'bin', op, a, b: addE() };
    return a;
  }
  function addE() { let a = mulE(); for (;;) { const op = eat('+') || eat('-'); if (!op) return a; a = { e: 'bin', op: op.v, a, b: mulE() }; } }
  function mulE() { let a = unE(); for (;;) { const op = eat('*') || eat('/') || eat('//') || eat('%'); if (!op) return a; a = { e: 'bin', op: op.v, a, b: unE(), line: op.line }; } }
  function unE() {
    if (eat('-')) { if (++edepth > 24) err('Too many minus signs.', peek().line); const a = unE(); edepth--; return a.e === 'num' ? { e: 'num', v: -a.v } : { e: 'neg', a }; }
    return atom();
  }
  function atom() {
    const k = toks[i++];
    if (k.t === 'num') return { e: 'num', v: k.v };
    if (k.t === 'kw' && (k.v === 'True' || k.v === 'False')) return { e: 'num', v: k.v === 'True' ? 1 : 0, bool: 1 };
    if (k.t === 'op' && k.v === '(') { const x = expr(); need(')', 'A "(" is never closed.'); return x; }
    if (k.t === 'id') {
      if (!is('(')) {
        if (k.v === 'true' || k.v === 'false') err(`Spell it "${k.v === 'true' ? 'True' : 'False'}" with a capital letter.`, k.line);
        if (has(SENSORS, k.v)) err(`Add brackets to read a sensor: ${k.v}().`, k.line);
        return { e: 'var', v: k.v, line: k.line };
      }
      i++;
      const args = [];
      if (!is(')')) do { args.push(expr()); if (args.length > 3) err('Too many values in the brackets.', k.line); } while (eat(','));
      need(')', `Close the ")" after ${k.v}(.`);
      const spec = has(COMMANDS, k.v) ? COMMANDS[k.v] : has(SENSORS, k.v) ? SENSORS[k.v] : null;
      if (spec) { if (args.length > spec.args.length) err(spec.args.length ? `${k.v}() takes ${spec.args.length} value.` : `${k.v}() takes no values. Leave the brackets empty.`, k.line); }
      else if (has(PURE, k.v)) { if (args.length !== PURE[k.v].n) err(`${k.v}() takes ${PURE[k.v].n} value${PURE[k.v].n > 1 ? 's' : ''}.`, k.line); }
      else if (funcs.has(k.v)) { if (args.length !== funcs.get(k.v)) err(`${k.v}() needs ${funcs.get(k.v)} value${funcs.get(k.v) === 1 ? '' : 's'}.`, k.line); }
      else err(`Bit doesn't know "${k.v}()".${suggest(k.v)}`, k.line);
      return { e: 'call', name: k.v, args, line: k.line };
    }
    if (k.t === 'nl' || k.t === 'end' || k.t === 'out') err('Something is missing at the end of this line.', k.line);
    err(`Didn't expect "${k.v}" here.`, k.line);
  }

  const body = [];
  while (peek().t !== 'end') body.push(stmt());
  return { body, funcs };
}

function suggest(name) {
  const all = [...Object.keys(COMMANDS), ...Object.keys(SENSORS)];
  const alias = { shoot: 'zap', fire: 'zap', forward: 'move', left: 'turn', right: 'turn', rotate: 'turn', sleep: 'wait', hp: 'health', beam: 'laser' };
  const hit = (has(alias, name) && alias[name]) || all.find(c => c[0] === name[0] && Math.abs(c.length - name.length) < 2);
  return hit ? ` Did you mean ${hit}()?` : '';
}

export function compile(src) {
  try { const ast = parse(src); return { ok: true, ast, info: inspect(ast) }; }
  catch (e) { if (e instanceof CodeError) return { ok: false, error: e.message, line: e.line }; if (e instanceof RangeError) return { ok: false, error: 'That program is too deeply nested.', line: 1 }; throw e; }
}

// What a program uses, for challenges and lessons.
export function inspect(ast) {
  const info = { lines: 0, loops: 0, ifs: 0, whiles: 0, vars: 0, defs: 0, cmds: Object.create(null) };
  const ex = x => { if (!x) return; if (x.e === 'call') { info.cmds[x.name] = (info.cmds[x.name] || 0) + 1; x.args.forEach(ex); } ex(x.a); ex(x.b); };
  const walk = body => body && body.forEach(s => {
    info.lines++;
    if (s.s === 'repeat' || s.s === 'for') info.loops++;
    if (s.s === 'while') { info.loops++; info.whiles++; }
    if (s.s === 'if') { info.ifs++; s.arms.forEach((a, j) => { if (j) info.lines++; ex(a.c); walk(a.body); }); if (s.other) { info.lines++; walk(s.other); } }
    if (s.s === 'set') info.vars++;
    [s.n, s.c, s.x, s.from, s.to, s.call].forEach(ex);
    walk(s.body);
  });
  walk(ast.body);
  // a function only counts once something calls it
  info.defs = ast.body.filter(s => s.s === 'def' && info.cmds[s.name]).length;
  return info;
}

// ---------------------------------------------------------------- printing
const PREC = { or: 1, and: 2, not: 3, '==': 4, '!=': 4, '<': 4, '>': 4, '<=': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '//': 6, '%': 6 };
export function show(x, outer = 0) {
  const wrap = (p, s) => (p < outer ? `(${s})` : s);
  switch (x.e) {
    case 'num': return x.bool ? (x.v ? 'True' : 'False') : String(Math.round(x.v * 1000) / 1000);
    case 'var': return x.v;
    case 'call': return `${x.name}(${x.args.map(a => show(a)).join(', ')})`;
    case 'neg': return `-${show(x.a, 7)}`;
    case 'not': return wrap(3, `not ${show(x.a, 3)}`);
    case 'and': case 'or': return wrap(PREC[x.e], `${show(x.a, PREC[x.e])} ${x.e} ${show(x.b, PREC[x.e] + 1)}`);
    default: return wrap(PREC[x.op], `${show(x.a, PREC[x.op] + (PREC[x.op] === 4 ? 1 : 0))} ${x.op} ${show(x.b, PREC[x.op] + 1)}`);
  }
}
export function head(s) {
  switch (s.s) {
    case 'repeat': return `repeat ${show(s.n)}:`;
    case 'for': return `for ${s.v} in range(${s.from.e === 'num' && s.from.v === 0 ? '' : show(s.from) + ', '}${show(s.to)}):`;
    case 'while': return `while ${show(s.c)}:`;
    case 'if': return `if ${show(s.arms[0].c)}:`;
    case 'def': return `def ${s.name}(${s.params.join(', ')}):`;
    case 'set': return `${s.v} ${s.op || ''}= ${show(s.x)}`;
    case 'call': return show(s.call);
    case 'return': return s.x ? `return ${show(s.x)}` : 'return';
    default: return s.s;
  }
}
// Serialise and refresh every node's line number to match.
export function unparse(ast) {
  const out = [];
  const walk = (body, ind) => {
    const pad = '    '.repeat(ind);
    if (!body.length) { if (ind) out.push(pad + 'pass'); return; }
    for (const s of body) {
      out.push(pad + head(s)); s.line = out.length;
      if (s.call) s.call.line = s.line;
      if (s.s === 'if') {
        s.arms.forEach((a, j) => { if (j) out.push(`${pad}elif ${show(a.c)}:`); a.line = out.length; walk(a.body, ind + 1); });
        if (s.other) { out.push(pad + 'else:'); walk(s.other, ind + 1); }
      } else if (s.body) walk(s.body, ind + 1);
    }
  };
  walk(ast.body, 0);
  return out.join('\n');
}

// ---------------------------------------------------------------- interpreter
const BREAK = { jump: 1 }, CONT = { jump: 2 };
const clampN = v => (Number.isFinite(v) ? Math.max(-1e9, Math.min(1e9, v)) : 0);

// A run yields {cmd, args, line} for each command and {tick, line} now and
// then so that busy loops stay cooperative. `sense(name, args)` reads sensors.
export function run(ast, sense) {
  const defs = new Map();
  for (const s of ast.body) if (s.s === 'def') defs.set(s.name, s);
  const globals = new Map();
  let ops = 0, idle = 0, calls = 0;
  const state = { line: 0, ops: 0, vars: globals };

  function* ev(x, sc) {
    switch (x.e) {
      case 'num': return x.v;
      case 'var':
        if (sc.has(x.v)) return sc.get(x.v);
        if (globals.has(x.v)) return globals.get(x.v);
        return err(`"${x.v}" has no value yet. Set it first, like ${x.v} = 0.`, x.line);
      case 'neg': return -(yield* ev(x.a, sc));
      case 'not': return (yield* ev(x.a, sc)) ? 0 : 1;
      case 'and': return (yield* ev(x.a, sc)) && (yield* ev(x.b, sc)) ? 1 : 0;
      case 'or': return (yield* ev(x.a, sc)) || (yield* ev(x.b, sc)) ? 1 : 0;
      case 'bin': return bin(x.op, yield* ev(x.a, sc), yield* ev(x.b, sc), x.line);
      case 'call': {
        const args = [];
        for (const a of x.args) args.push(yield* ev(a, sc));
        if (has(COMMANDS, x.name) || has(SENSORS, x.name)) {
          const cmd = has(COMMANDS, x.name), spec = cmd ? COMMANDS[x.name] : SENSORS[x.name];
          const full = spec.args.map(([, d, lo, hi], j) => Math.max(lo, Math.min(hi, args[j] ?? d)));
          if (!cmd) return clampN(Number(sense(x.name, full)) || 0);
          state.line = x.line; idle = 0;
          yield { cmd: x.name, args: full, line: x.line };
          return 0;
        }
        if (has(PURE, x.name)) return clampN(PURE[x.name].f(...args));
        const d = defs.get(x.name);
        if (!d) err(`"${x.name}" isn't defined.`, x.line);
        if (calls >= T.codeMaxCallDepth) err(`${x.name}() calls itself too many times.`, x.line);
        const local = new Map(d.params.map((p, j) => [p, args[j]]));
        calls++;
        const r = yield* exec(d.body, local);
        calls--;
        return r && r.ret !== undefined ? r.ret : 0;
      }
    }
    return 0;
  }
  function bin(op, a, b, line) {
    switch (op) {
      case '+': return clampN(a + b);
      case '-': return clampN(a - b);
      case '*': return clampN(a * b);
      case '/': if (b === 0) err('Division by zero!', line); return clampN(a / b);
      case '//': if (b === 0) err('Division by zero!', line); return clampN(Math.floor(a / b));
      case '%': if (b === 0) err('Division by zero!', line); return a - b * Math.floor(a / b);
      case '==': return +(a === b); case '!=': return +(a !== b);
      case '<': return +(a < b); case '>': return +(a > b);
      case '<=': return +(a <= b); case '>=': return +(a >= b);
    }
    return 0;
  }
  function* op(line) {
    state.line = line; state.ops = ++ops;
    if (++idle > T.codeMaxOpsPerRun) err('This loop spins forever without doing anything. Add a command or a way out.', line);
    if (ops % 50 === 0) yield { tick: 1, line };
  }
  function assign(sc, k, v, line) {
    if (!sc.has(k) && sc.size >= T.codeMaxVars) err('Too many variables.', line);
    sc.set(k, v);
  }
  function* loopBody(body, sc) { const r = yield* exec(body, sc); return r === CONT ? undefined : r; }
  function* exec(body, sc) {
    for (const s of body) {
      yield* op(s.line);
      switch (s.s) {
        case 'call': yield* ev(s.call, sc); break;
        case 'set': {
          let v = yield* ev(s.x, sc);
          if (s.op) v = bin(s.op, yield* ev({ e: 'var', v: s.v, line: s.line }, sc), v, s.line);
          assign(sc, s.v, v, s.line); break;
        }
        case 'if': {
          let done = false;
          for (const a of s.arms) { state.line = a.line; if (yield* ev(a.c, sc)) { done = true; const r = yield* exec(a.body, sc); if (r) return r; break; } }
          if (!done && s.other) { const r = yield* exec(s.other, sc); if (r) return r; }
          break;
        }
        case 'repeat': case 'for': {
          const from = s.s === 'for' ? Math.round(yield* ev(s.from, sc)) : 0;
          const to = Math.round(yield* ev(s.s === 'for' ? s.to : s.n, sc));
          const n = Math.min(T.codeMaxRepeat, to - from);
          for (let j = 0; j < n; j++) {
            yield* op(s.line);
            if (s.s === 'for') assign(sc, s.v, from + j, s.line);
            const r = yield* loopBody(s.body, sc);
            if (r === BREAK) break;
            if (r) return r;
          }
          break;
        }
        case 'while':
          while (yield* ev(s.c, sc)) {
            yield* op(s.line);
            yield { tick: 1, line: s.line, spin: 1 };
            const r = yield* loopBody(s.body, sc);
            if (r === BREAK) break;
            if (r) return r;
          }
          break;
        case 'break': return BREAK;
        case 'continue': return CONT;
        case 'return': return { ret: s.x ? yield* ev(s.x, sc) : 0 };
      }
    }
  }
  const gen = exec(ast.body, globals);
  return { next: () => gen.next(), state };
}

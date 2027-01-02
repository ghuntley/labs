// Tiny arithmetic evaluator for engineering worksheets. No eval.
const FN = {
  floor: Math.floor, ceil: Math.ceil, round: Math.round, min: Math.min, max: Math.max, abs: Math.abs, sqrt: Math.sqrt,
  sind: (d) => Math.sin((d * Math.PI) / 180), tand: (d) => Math.tan((d * Math.PI) / 180),
  clamp: (x, a, b) => Math.min(b, Math.max(a, x)),
};
const cache = new Map();

function tokenize(src) {
  const re = /\s*(?:(\d+\.?\d*|\.\d+)|([A-Za-z_]\w*)|(>=|<=|==|!=|&&|\|\||[-+*/%()<>?:,!]))/y;
  const out = [];
  re.lastIndex = 0;
  while (re.lastIndex < src.length) {
    if (!src.slice(re.lastIndex).trim()) break;
    const m = re.exec(src);
    if (!m) throw new Error(`bad expression: ${src}`);
    out.push(m[1] !== undefined ? { n: +m[1] } : m[2] ? { id: m[2] } : { op: m[3] });
  }
  return out;
}

const LEVELS = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']];
const BIN = {
  '||': (a, b) => (a() || b() ? 1 : 0), '&&': (a, b) => (a() && b() ? 1 : 0),
  '==': (a, b) => +(Math.abs(a() - b()) < 1e-9), '!=': (a, b) => +(Math.abs(a() - b()) >= 1e-9),
  '<': (a, b) => +(a() < b()), '>': (a, b) => +(a() > b()), '<=': (a, b) => +(a() <= b() + 1e-9), '>=': (a, b) => +(a() >= b() - 1e-9),
  '+': (a, b) => a() + b(), '-': (a, b) => a() - b(), '*': (a, b) => a() * b(),
  '/': (a, b) => { const d = b(); return d === 0 ? 0 : a() / d; }, '%': (a, b) => a() % b(),
};

function parse(src) {
  const t = tokenize(src);
  let i = 0;
  const is = (op) => t[i]?.op === op;
  const eat = (op) => { if (!is(op)) throw new Error(`expected ${op} in ${src}`); i++; };
  const expr = () => {
    const c = bin(0);
    if (!is('?')) return c;
    i++; const a = expr(); eat(':'); const b = expr();
    return (env) => (c(env) ? a(env) : b(env));
  };
  const bin = (l) => {
    if (l === LEVELS.length) return unary();
    let left = bin(l + 1);
    while (LEVELS[l].includes(t[i]?.op)) {
      const f = BIN[t[i++].op], a = left, b = bin(l + 1);
      left = (env) => f(() => a(env), () => b(env));
    }
    return left;
  };
  const unary = () => {
    if (is('-')) { i++; const a = unary(); return (env) => -a(env); }
    if (is('!')) { i++; const a = unary(); return (env) => +!a(env); }
    return atom();
  };
  const atom = () => {
    const k = t[i++];
    if (!k) throw new Error(`unexpected end: ${src}`);
    if (k.n !== undefined) return () => k.n;
    if (k.op === '(') { const e = expr(); eat(')'); return e; }
    if (k.id) {
      if (is('(')) {
        const f = Object.hasOwn(FN, k.id) && FN[k.id];
        if (!f) throw new Error(`unknown function ${k.id}`);
        i++; const args = [];
        if (!is(')')) { args.push(expr()); while (is(',')) { i++; args.push(expr()); } }
        eat(')');
        return (env) => f(...args.map((a) => a(env)));
      }
      return (env) => { if (!Object.hasOwn(env, k.id)) throw new Error(`unknown name ${k.id} in ${src}`); return env[k.id]; };
    }
    throw new Error(`unexpected ${k.op} in ${src}`);
  };
  const e = expr();
  if (i < t.length) throw new Error(`trailing input in ${src}`);
  return e;
}

export function evaluate(src, env) {
  let f = cache.get(src);
  if (!f) cache.set(src, (f = parse(src)));
  return f(env);
}

// Evaluate a worksheet: returns every value and which goals hold.
export function solve(beat, values) {
  const env = {};
  for (const v of beat.vars) env[v.id] = values[v.id] ?? v.init;
  for (const o of beat.outs ?? []) env[o.id] = evaluate(o.expr, env);
  const goals = beat.items.map((g) => !!evaluate(g.expr, env));
  return { env, goals, done: goals.every(Boolean) };
}

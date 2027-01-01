// Number cores: the rules for every kind of maths shield, a solver, and
// seeded generators. Pure and deterministic; shared by browser and hub.

export const SUM = 0, FACTOR = 1, FRAC = 2, SOLVE = 3;
export const KIND_NAMES = ['sum', 'factor', 'frac', 'solve'];

export function rng(seed) {
  let s = seed >>> 0 || 0x9e3779b9;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (a, b) => a + Math.floor(next() * (b - a + 1));
  next.pick = arr => arr[Math.floor(next() * arr.length)];
  next.shuffle = arr => {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  };
  return next;
}

export const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
export const isPrime = n => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
const MINUS = '−';
export const num = n => (n < 0 ? MINUS + -n : String(n));
export const signed = n => (n < 0 ? MINUS + -n : '+' + n);

export function fracText(n, d, raw = false) {
  if (n === 0) return '0';
  const g = raw ? 1 : gcd(n, d), a = n / g, b = d / g;
  if (b === 1) return String(a);
  return `${a}/${b}`;
}

// ---------------------------------------------------------------- expressions
// Each form: [render, answer, isEquation]
const lin = (a, b) => `${a === 1 ? '' : a === -1 ? MINUS : num(a)}x${b === 0 ? '' : b < 0 ? ` ${MINUS} ${-b}` : ` + ${b}`}`;
export const FORMS = {
  add: { f: (a, b) => `${num(a)} + ${num(b)}`, v: (a, b) => a + b },
  sub: { f: (a, b) => `${num(a)} ${MINUS} ${b < 0 ? `(${num(b)})` : b}`, v: (a, b) => a - b },
  mul: { f: (a, b) => `${num(a)} × ${b < 0 ? `(${num(b)})` : b}`, v: (a, b) => a * b },
  div: { f: (a, b) => `${a} ÷ ${b}`, v: (a, b) => a / b },
  muladd: { f: (a, b, c) => `${a} × ${b} + ${c}`, v: (a, b, c) => a * b + c },
  addmul: { f: (a, b, c) => `${a} + ${b} × ${c}`, v: (a, b, c) => a + b * c, trap: (a, b, c) => (a + b) * c },
  paren: { f: (a, b, c) => `(${a} + ${b}) × ${c}`, v: (a, b, c) => (a + b) * c, trap: (a, b, c) => a + b * c },
  sq: { f: a => `${a}²`, v: a => a * a, trap: a => a * 2 },
  pct: { f: (a, b) => `${a}% of ${b}`, v: (a, b) => (a * b) / 100 },
  fracof: { f: (a, b, c) => `${a}/${b} of ${c}`, v: (a, b, c) => (a * c) / b },
  // equations: solve for x. `c` or `b` holds x; the right side is derived.
  xadd: { eq: 1, f: (a, x) => `x + ${a} = ${x + a}`, v: (a, x) => x, at: (a, x, g) => g + a, rhs: (a, x) => x + a, trap: (a, x) => x + 2 * a },
  xsub: { eq: 1, f: (a, x) => `x ${MINUS} ${a} = ${num(x - a)}`, v: (a, x) => x, at: (a, x, g) => g - a, rhs: (a, x) => x - a, trap: (a, x) => x - 2 * a },
  xmul: { eq: 1, f: (a, x) => `${a}x = ${num(a * x)}`, v: (a, x) => x, at: (a, x, g) => a * g, rhs: (a, x) => a * x },
  xdiv: { eq: 1, f: (a, x) => `x ÷ ${a} = ${x / a}`, v: (a, x) => x, at: (a, x, g) => g / a, rhs: (a, x) => x / a },
  xlin: { eq: 1, f: (a, b, x) => `${lin(a, b)} = ${num(a * x + b)}`, v: (a, b, x) => x, at3: (a, b, g) => a * g + b, rhs: (a, b, x) => a * x + b },
  xboth: { eq: 1, f: (a, b, x) => `${lin(a, b)} = ${lin(a - 2 > 0 ? 2 : 1, b + (a - (a - 2 > 0 ? 2 : 1)) * x)}`, v: (a, b, x) => x,
    at3: (a, b, g) => a * g + b, rhs: (a, b, x) => a * x + b },
};
export const FORM_IDS = Object.keys(FORMS);
const formOf = e => FORMS[FORM_IDS[e[0]]];
export const exprText = e => formOf(e).f(e[1], e[2], e[3]);
export const exprValue = e => formOf(e).v(e[1], e[2], e[3]);
export const isEquation = e => !!formOf(e).eq;
const E = (id, a, b = 0, c = 0) => [FORM_IDS.indexOf(id), a, b, c];

// ---------------------------------------------------------------- rules
// core = { k, v, v0, o:[..3], p, p0, par, d (fraction denominator), e (expression), s (signed flag) }
export const goal = c => (c.k === FACTOR ? 1 : 0);

// Apply option value r. Returns the next value or null when the move is illegal.
export function step(c, v, r) {
  switch (c.k) {
    case SUM: case FRAC: {
      if (r === 0 || v === 0 || Math.sign(r) === Math.sign(v)) return null;
      const n = v + r;
      return n !== 0 && Math.sign(n) !== Math.sign(v) ? null : n;
    }
    case FACTOR: return r > 1 && v % r === 0 ? v / r : null;
    case SOLVE: return r === v ? 0 : null;
  }
  return null;
}

// Fewest hits from v to the goal using opts, or Infinity.
export function minHits(c, v = c.v, opts = c.o, limit = 6) {
  if (c.k === SOLVE) return opts.includes(v) ? 1 : Infinity;
  const g = goal(c);
  let front = [v];
  const seen = new Set(front);
  for (let h = 1; h <= limit; h++) {
    const next = [];
    for (const x of front) for (const r of opts) {
      const n = step(c, x, r);
      if (n === null || seen.has(n)) continue;
      if (n === g) return h;
      seen.add(n); next.push(n);
    }
    front = next;
    if (!front.length) break;
  }
  return Infinity;
}
export function bestMove(c, v = c.v) {
  let best = null, bh = Infinity;
  for (const r of c.o) {
    const n = step(c, v, r);
    if (n === null) continue;
    const h = n === goal(c) ? 0 : minHits(c, n);
    if (h < bh) { bh = h; best = r; }
  }
  return best;
}
export function solution(c) {
  const out = [];
  let v = c.v;
  for (let i = 0; i < 8; i++) {
    const r = bestMove(c, v);
    if (r === null) return null;
    out.push(r); v = step(c, v, r);
    if (v === goal(c)) return out;
  }
  return null;
}

export function valueText(c, v = c.v) {
  if (c.k === FRAC) return fracText(v, c.d, c.s);
  if (c.k === SOLVE) return exprText(c.e);
  return num(v);
}
export function optText(c, r) {
  switch (c.k) {
    case SUM: return signed(r);
    case FACTOR: return `÷${r}`;
    case FRAC: return MINUS + fracText(-r, c.d, c.s);
    default: return isEquation(c.e) ? `x=${num(r)}` : num(r);
  }
}
const bare = (c, r) => fracText(Math.abs(r), c.d, c.s);

// Judge a shot. Does not mutate. outcome: 'solve' | 'step' | 'miss' | 'bust'
export function judge(c, r) {
  const n = step(c, c.v, r);
  if (n === null) return { out: 'miss', why: explainMiss(c, r) };
  const work = working(c, c.v, r, n);
  if (n === goal(c)) return { out: 'solve', v: n, work };
  // Would this leave the core impossible to finish with the charges left?
  const left = c.p - 1;
  if (left <= 0 || minHits(c, n, c.o, left) === Infinity) {
    if (c.p0 === 1) return { out: 'miss', why: `${work}. Not ${num(goal(c))} yet: find the one-shot answer.` };
    return { out: 'bust', v: n, work, why: left <= 0 ? `${work}, but that was the last charge.` : `${work}. No way to reach ${num(goal(c))} from there in ${left} more.` };
  }
  return { out: 'step', v: n, work };
}

export function working(c, v, r, n) {
  switch (c.k) {
    case SUM: return `${num(v)} ${r < 0 ? MINUS : '+'} ${Math.abs(r)} = ${num(n)}`;
    case FACTOR: return `${v} ÷ ${r} = ${n}`;
    case FRAC: {
      const a = fracText(v, c.d, c.s), b = fracText(-r, c.d, c.s), res = fracText(n, c.d, c.s);
      const same = x => (x === 0 ? '0' : `${x}/${c.d}`);
      const plain = `${same(v)} ${MINUS} ${same(-r)} = ${same(n)}`;
      const pretty = `${a} ${MINUS} ${b} = ${res}`;
      return pretty === plain || n === 0 && a === b ? pretty : `${pretty}  (${plain})`;
    }
    default: return isEquation(c.e) ? `x = ${num(r)}  ✓  ${exprText(c.e)}` : `${exprText(c.e)} = ${num(r)}`;
  }
}

export function explainMiss(c, r) {
  const v = c.v;
  switch (c.k) {
    case SUM:
      if (Math.sign(r) === Math.sign(v)) return v < 0 ? `${num(v)} ${MINUS} ${-r} = ${num(v + r)}, even further from 0. Add instead.` : `${v} + ${r} = ${v + r}, further from 0. Subtract instead.`;
      return `${num(v)} ${r < 0 ? MINUS : '+'} ${Math.abs(r)} = ${num(v + r)}, which overshoots 0.`;
    case FRAC: return `${bare(c, r)} is bigger than ${valueText(c)}.`;
    case FACTOR:
      if (r > v) return `${r} is bigger than ${v}, so it can't be a factor.`;
      return `${r} is not a factor of ${v}: ${v} ÷ ${r} leaves remainder ${v % r}.`;
    default: {
      const F = formOf(c.e), [, a, b, d] = c.e;
      if (F.eq) {
        const got = F.at3 ? F.at3(a, b, r) : F.at(a, b, r), want = F.rhs(a, b, d);
        const g = Number.isInteger(got) ? num(got) : got.toFixed(1).replace('-', MINUS);
        if (FORM_IDS[c.e[0]] === 'xboth') return `x = ${num(r)} makes the two sides different.`;
        return `If x = ${num(r)}, the left side is ${g}, not ${num(want)}.`;
      }
      if (F.trap && F.trap(a, b, d) === r) return FORM_IDS[c.e[0]] === 'sq' ? `${a}² means ${a} × ${a}, not ${a} × 2.` : FORM_IDS[c.e[0]] === 'paren' ? 'Work inside the brackets first.' : 'Multiply before you add.';
      return `${num(r)} is too ${r < v ? 'small' : 'big'}.`;
    }
  }
}

// ---------------------------------------------------------------- generators
function makeCore(k, v, o, extra = {}, slack = 0) {
  const c = { k, v, v0: v, o: o.slice(), p: 1, p0: 1, par: 1, ...extra };
  c.par = minHits(c);
  c.p = c.p0 = c.par + slack;
  return c;
}

function distractors(R, ans, { trap, spread = 3, min = -Infinity, stepBy = 1, near = [] } = {}) {
  const out = new Set();
  const ok = x => Number.isInteger(x) && x !== ans && x >= min && !out.has(x);
  if (trap !== undefined && ok(trap)) out.add(trap);
  for (const x of R.shuffle(near.slice())) if (out.size < 2 && ok(x)) out.add(x);
  let guard = 0;
  while (out.size < 2 && guard++ < 100) {
    const x = ans + (R.int(1, spread) * (R() < 0.5 ? -1 : 1)) * stepBy;
    if (ok(x)) out.add(x);
  }
  for (let i = 1; out.size < 2; i++) if (ok(ans + i)) out.add(ans + i);
  return R.shuffle([ans, ...out]);
}

function solveCore(R, e, opt) {
  const F = formOf(e), v = exprValue(e);
  const o = distractors(R, v, { trap: F.trap?.(e[1], e[2], e[3]), ...opt });
  return { k: SOLVE, v, v0: v, o, p: 1, p0: 1, par: 1, e };
}

// Build a multi-step core whose best solution uses exactly `par` hits.
function search(R, tries, gen) {
  for (let i = 0; i < tries; i++) { const c = gen(i < tries / 2); if (c) return c; }
  return null;
}
// A good puzzle: right length, and at least one tempting wrong move.
function interesting(c, par, strict) {
  if (c.par !== par) return false;
  let legal = 0, good = 0;
  for (const r of c.o) {
    const n = step(c, c.v, r);
    if (n === null) continue;
    legal++;
    if ((n === goal(c) ? 0 : minHits(c, n)) === par - 1) good++;
  }
  if (strict && c.k !== FACTOR && good === legal) return false; // want a tempting wrong turn
  return good >= 1 && new Set(c.o).size === 3;
}

function sumCore(R, { opts, par, lo, hi, neg = 0, slack = 0 }) {
  return search(R, 200, strict => {
    let o = R.shuffle(opts.slice()).slice(0, 3);
    const sign = R() < neg ? -1 : 1;
    const v = R.int(lo, hi) * sign;
    let rack = o.map(x => -x * sign);
    if (neg && R() < 0.6) { // one decoy pushing the wrong way
      rack = [rack[0], rack[1], Math.abs(o[2]) * sign];
      R.shuffle(rack);
    } else rack.sort((a, b) => Math.abs(a) - Math.abs(b));
    const c = makeCore(SUM, v, rack, neg ? { s: 1 } : {}, slack);
    return interesting(c, par, strict) ? c : null;
  }) || makeCore(SUM, opts[0] + opts[1], [-opts[0], -opts[1], -opts[2]]);
}

function factorCore(R, { opts, par, hi, slack = 0, primes = false }) {
  return search(R, 300, strict => {
    const o = R.shuffle(opts.slice()).slice(0, 3).sort((a, b) => a - b);
    let v = 1;
    for (let i = 0; i < par; i++) v *= R.pick(o);
    if (v > hi || v < 4) return null;
    if (primes && par === 1 && !isPrime(v)) return null;
    const c = makeCore(FACTOR, v, o, {}, slack);
    return interesting(c, par, strict) ? c : null;
  }) || makeCore(FACTOR, 12, [2, 3, 5]);
}

function fracCore(R, { dens, par, mixed = false, unlike = false, slack = 0 }) {
  return search(R, 300, strict => {
    const d = R.pick(dens);
    const units = [];
    for (let i = 1; i < d; i++) units.push(i);
    const pool = unlike ? units.filter(i => gcd(i, d) > 1 || i === 1) : units;
    if (pool.length < 3) return null;
    const o = R.shuffle(pool.slice()).slice(0, 3).sort((a, b) => a - b);
    if (unlike && new Set(o.map(i => d / gcd(i, d))).size < 2) return null;
    let v = 0;
    for (let i = 0; i < par; i++) v += R.pick(o);
    if (v > (mixed ? 2 * d : d) || v === 0) return null;
    if (mixed && v <= d) return null;
    if (!mixed && v === d && R() < 0.7) return null;
    const c = makeCore(FRAC, v, o.map(x => -x), unlike ? { d } : { d, s: 1 }, slack);
    return interesting(c, par, strict) ? c : null;
  }) || makeCore(FRAC, 3, [-1, -2, -3], { d: 4 });
}

// Topic table. Each entry builds one core. `tip` is shown when first met.
const R_ = (R, a, b) => R.int(a, b);
export const TOPICS = {
  add10: { name: 'Adding to 20', make: R => { const a = R_(R, 3, 9), b = R_(R, 3, 9); return solveCore(R, E('add', a, b), { near: [a + b + 1, a + b - 1, a + b + 2, a + b - 2], min: 1 }); } },
  sub20: { name: 'Subtracting within 20', make: R => { const a = R_(R, 11, 20), b = R_(R, 3, 9); return solveCore(R, E('sub', a, b), { near: [a - b + 1, a - b - 1, a - b + 2], min: 1 }); } },
  break10: { name: 'Breaking numbers apart', make: R => sumCore(R, { opts: [2, 3, 4, 5, 6], par: 2, lo: 7, hi: 12, slack: 1 }) },
  break20: { name: 'Making zero from 20', make: R => sumCore(R, { opts: [3, 4, 5, 6, 7, 8, 10], par: 2, lo: 11, hi: 20 }) },
  break50: { name: 'Three-step take away', make: R => sumCore(R, { opts: [5, 10, 15, 20, 25], par: R.pick([2, 3]), lo: 30, hi: 60 }) },
  times5: { name: 'Times tables to 5', make: R => { const a = R_(R, 2, 5), b = R_(R, 2, 10); return solveCore(R, E('mul', a, b), { near: [a * (b + 1), a * (b - 1), (a + 1) * b], min: 1 }); } },
  times10: { name: 'Times tables to 10', make: R => { const a = R_(R, 3, 10), b = R_(R, 4, 10); return solveCore(R, E('mul', a, b), { near: [a * (b + 1), a * (b - 1), (a - 1) * b, a * b + 10], min: 1 }); } },
  times12: { name: 'Times tables to 12', make: R => { const a = R_(R, 6, 12), b = R_(R, 6, 12); return solveCore(R, E('mul', a, b), { near: [a * (b + 1), a * (b - 1), (a + 1) * b], min: 1 }); } },
  divide: { name: 'Division facts', make: R => { const b = R_(R, 3, 9), q = R_(R, 3, 9); return solveCore(R, E('div', b * q, b), { near: [q + 1, q - 1, q + 2], min: 1 }); } },
  factor2: { name: 'Splitting with factors', make: R => factorCore(R, { opts: [2, 3, 5, 7], par: 2, hi: 50, slack: 1 }) },
  factor3: { name: 'Prime factor chains', make: R => factorCore(R, { opts: [2, 3, 5, 7], par: 3, hi: 150 }) },
  factorBig: { name: 'Larger factors', make: R => factorCore(R, { opts: [4, 6, 7, 8, 9], par: 2, hi: 81 }) },
  missing: { name: 'Missing numbers', make: R => { const a = R_(R, 2, 9), x = R_(R, a + 1, a + 10); return solveCore(R, E(R() < 0.5 ? 'xadd' : 'xsub', a, x), { min: 0, near: [x + 1, x - 1, x + 2] }); } },
  order: { name: 'Order of operations', make: R => { const a = R_(R, 2, 9), b = R_(R, 2, 6), c = R_(R, 2, 6); return solveCore(R, E(R.pick(['addmul', 'addmul', 'paren', 'muladd']), a, b, c), { min: 1, spread: 4 }); } },

  negAdd: { name: 'Adding to negatives', make: R => { const a = -R_(R, 2, 12), b = R_(R, 3, 15); return solveCore(R, E('add', a, b), { near: [-(a + b), a + b + 1, a + b - 2, a - b] }); } },
  negSub: { name: 'Subtracting below zero', make: R => { const a = R_(R, 1, 9), b = R_(R, a + 2, a + 10); return solveCore(R, E('sub', a, b), { near: [b - a, a - b - 1, a - b + 2] }); } },
  zero2: { name: 'Back to zero', make: R => sumCore(R, { opts: [2, 3, 4, 5, 6, 8], par: 2, lo: 7, hi: 14, neg: 0.75, slack: 1 }) },
  zero3: { name: 'Integers in three steps', make: R => sumCore(R, { opts: [3, 4, 5, 6, 7, 9], par: R.pick([2, 3]), lo: 10, hi: 20, neg: 0.7 }) },
  negMul: { name: 'Multiplying negatives', make: R => { const a = -R_(R, 2, 9), b = R_(R, 2, 9) * (R() < 0.4 ? -1 : 1); const e = E('mul', a, b); return solveCore(R, e, { near: [-a * b, a * b + a, a * b - a] }); } },
  negSub2: { name: 'Subtracting a negative', make: R => { const a = R_(R, -6, 8), b = -R_(R, 2, 9); return solveCore(R, E('sub', a, b), { near: [a + b, -(a - b), a - b + 1] }); } },

  fracSame: { name: 'Subtracting fractions', make: R => fracCore(R, { dens: [5, 7, 8, 9, 10], par: 2, slack: 1 }) },
  fracUnlike: { name: 'Unlike denominators', make: R => fracCore(R, { dens: [6, 8, 12], par: 2, unlike: true }) },
  fracMixed: { name: 'Beyond one whole', make: R => fracCore(R, { dens: [4, 6, 8], par: R.pick([2, 3]), unlike: true, mixed: true }) },
  fracOf: { name: 'Fractions of amounts', make: R => { const b = R.pick([2, 3, 4, 5, 10]), a = R_(R, 1, b - 1), u = R_(R, 2, 9); if (gcd(a, b) > 1) return solveCore(R, E('fracof', 1, b, b * u), { near: [u * 2, u + b, b * u - u], min: 1 }); return solveCore(R, E('fracof', a, b, b * u), { near: [u, a * u + u, (b - a) * u, a * u + 1], min: 1 }); } },
  percent: { name: 'Percentages', make: R => { const [p, m] = R.pick([[10, 10], [20, 5], [25, 4], [50, 2], [75, 4], [5, 20], [30, 10]]); const b = m * R_(R, 2, 12) * (m < 10 ? 2 : 1); const v = (p * b) / 100; return solveCore(R, E('pct', p, b), { near: [v * 2, v + m, Math.round(v / 2), p], min: 1 }); } },

  eq1: { name: 'One-step equations', make: R => { const a = R_(R, 2, 9), x = R_(R, 2, 10); return R() < 0.7 ? solveCore(R, E('xmul', a, x), { near: [x + 1, x - 1, x + 2, a], min: 1 }) : solveCore(R, E('xdiv', a, a * R_(R, 2, 6)), { spread: 4, stepBy: a > 4 ? 1 : a, min: 1 }); } },
  eq2: { name: 'Two-step equations', make: R => { const a = R_(R, 2, 6), x = R_(R, 2, 9), b = R_(R, 1, 9) * (R() < 0.4 && a * x > 9 ? -1 : 1); return solveCore(R, E('xlin', a, b, x), { near: [x + 1, x - 1, x + b, x + 2], min: 1 }); } },
  eq3: { name: 'Harder equations', make: R => { const a = R_(R, 3, 7), x = R_(R, -5, 9) || 3, b = R_(R, 2, 12); return x > 0 && R() < 0.5 ? solveCore(R, E('xboth', a + 1, b, x), { near: [x + 1, x - 1, x + 2], min: 1 }) : solveCore(R, E('xlin', a, b, x), { near: [-x, x + 1, x - 2] }); } },
  squares: { name: 'Square numbers', make: R => { const a = R_(R, 3, 12); return solveCore(R, E('sq', a), { near: [a * a + a, a * a - a, (a + 1) ** 2], min: 1 }); } },
};
export const TOPIC_IDS = Object.keys(TOPICS);

export function makeFor(topic, R) {
  const c = TOPICS[topic].make(R);
  c.t = TOPIC_IDS.indexOf(topic);
  return c;
}

// Short rule card per kind, for the HUD.
export function ruleText(c) {
  if (!c) return '';
  switch (c.k) {
    case SUM: return c.s ? 'Reach exactly 0' : 'Take away to exactly 0';
    case FACTOR: return 'Divide by factors down to 1';
    case FRAC: return 'Take away to exactly 0';
    default: return isEquation(c.e) ? 'Find x' : 'Hit the answer';
  }
}

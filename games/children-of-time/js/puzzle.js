// Puzzle and command logic. Each puzzle exposes act(), solve() (the next right move) and step().
import { T } from './tuning.js';
import { baseSim, keepBase, takeBase, bounded as num } from './sim.js';
import { rng, hash, clamp } from './util.js';

const shuffle = (a, R) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const scramble = (a, R) => { let s; let n = 0; do s = shuffle(a, R); while (s.every((v, i) => v === a[i]) && n++ < 20); return s; };

export const HELP = {
  route: 'Turn the tiles to carry the signal from left to right.',
  tune: 'Match the frequency and strength of the hidden signal, then hold it.',
  decode: 'Turn the cipher wheel until the message can be read, then confirm it.',
  math: 'Find the number that comes next.',
  deduce: 'Choose the answer that fits what you know.',
  sequence: 'Carry out the steps in the right order.',
  weave: 'Spin one unbroken thread over every strand. No strand twice.',
  command: 'Commit your strength to the fronts. Every front must be won before the pressure breaks you.',
};

export function createPuzzle(ch, bi, o = {}) {
  const b = ch.beats[bi], S = baseSim('puzzle', ch, bi, o);
  S.type = b.mode === 'command' ? 'command' : b.p.kind; S.R = rng(hash(ch.id + '/' + bi));
  S.tasks = b.tasks ?? []; S.round = 0; S.rounds = S.tasks.length || 1; S.mistakes = 0; S.ver = 0; S.objective = HELP[S.type];
  S.step = dt => { if (S.state !== 'play') { S.endT += dt; return; } S.t += dt; K.step?.(S, dt); };
  // Puzzles are deterministic, so the list of moves is enough to rebuild one.
  S.moves = [];
  S.act = (a, v) => {
    if (S.state !== 'play') return;
    if (S.type !== 'tune' && S.moves.length < 600) S.moves.push(v === undefined ? [a] : [a, v]);
    K.act(S, a, v); S.ver++; S.barks();
  };
  S.keep = () => ({ ...keepBase(S), moves: S.moves, round: S.round, mistakes: S.mistakes });
  S.take = k => {
    if (S.type === 'tune') for (let i = Math.round(num(k.round, 0, S.rounds - 1)); i--;) { S.f = S.tf; S.a = S.ta; S.next(); }
    else if (Array.isArray(k.moves)) for (const m of k.moves.slice(0, 600)) if (Array.isArray(m) && typeof m[0] === 'string' && (m[1] === undefined || Number.isInteger(m[1]))) S.act(m[0], m[1]);
    takeBase(S, k); S.mistakes = Math.round(num(k.mistakes, 0, 999)); S.events.length = 0;
  };
  S.solve = () => K.solve(S);
  S.assist = () => {};
  S.wrong = () => { S.mistakes++; S.streak = 0; S.score = Math.max(0, S.score - T.mistakeCost); S.emit('wrong'); };
  S.next = () => {
    S.chain(); S.add(T.scoreTask);
    if (S.tasks[S.round]) S.emit('task', { i: S.round });
    S.round++; S.progress = S.round / S.rounds; S.ver++; S.emit('solved');
    if (S.round >= S.rounds) { if (!S.mistakes) { S.stats.perfect++; S.add(T.scorePerfect * 2); } S.win(); } else K.init(S);
  };
  const K = KINDS[S.type]; K.setup?.(S); K.init(S);
  return S;
}

// ---- route: bit masks N=1 E=2 S=4 W=8
const DIRS = [[0, -1, 1, 4], [1, 0, 2, 8], [0, 1, 4, 1], [-1, 0, 8, 2]];
export const rotMask = m => ((m << 1) | (m >> 3)) & 15;
function flow(S) {
  const { n, cells, r0 } = S.g, seen = new Set(); const st = [];
  if (cells[r0 * n] & 8) { seen.add(r0 * n); st.push(r0 * n); }
  while (st.length) {
    const c = st.pop(), x = c % n, y = (c / n) | 0;
    for (const [dx, dy, bit, opp] of DIRS) {
      const X = x + dx, Y = y + dy, d = Y * n + X;
      if (X < 0 || Y < 0 || X >= n || Y >= n || seen.has(d)) continue;
      if (cells[c] & bit && cells[d] & opp) { seen.add(d); st.push(d); }
    }
  }
  S.g.lit = seen; const end = S.g.r1 * n + n - 1;
  return seen.has(end) && !!(cells[end] & 2);
}

// ---- decode phrases, in the voice of each scene
const PHRASES = {
  '2.1': ['SIGNAL REPEATS WITHOUT END', 'THIS STATION CALLS FOR AID', 'COME TO US WE ARE IN DISTRESS'],
  '5.1': ['WHAT SURVIVES THE COPYING', 'THE VESSEL FOR A LIVING MIND'],
  '6.3': ['A GREAT SHAPE ABOVE THE CLOUDS', 'READ OUTWARD FROM THE CENTRE', 'THIS IS CALLED AN AIRSHIP'],
  '7.1': ['MANY VOICES BENEATH THE NOISE', 'WE SEE YOU COMING', 'STAY AWAY WE DO NOT WISH TO FIGHT'],
};
const FALLBACK = ['A PATTERN BENEATH THE NOISE', 'A SIGNAL MEANT TO BE FOUND', 'WE ARE HERE AND LISTENING'];
export const shift = (w, k) => w.replace(/[A-Z]/g, c => String.fromCharCode(((c.charCodeAt(0) - 65 + k) % 26 + 26) % 26 + 65));

const isPrime = n => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
function series(R, lvl) {
  const a = 1 + Math.floor(R() * 5), d = 2 + Math.floor(R() * 5);
  const gens = [
    () => ({ s: [0, 1, 2, 3, 4, 5].map(i => a + i * d), why: `Add ${d} each time` }),
    () => ({ s: [0, 1, 2, 3, 4, 5].map(i => a * 2 ** i), why: 'Double each time' }),
    () => ({ s: [0, 1, 2, 3, 4, 5].map(i => (a + i) ** 2), why: 'Square numbers' }),
    () => { const s = [a, a + 1]; while (s.length < 6) s.push(s.at(-1) + s.at(-2)); return { s, why: 'Each is the sum of the two before' }; },
    () => { const s = []; for (let n = a * 3; s.length < 6; n++) if (isPrime(n)) s.push(n); return { s, why: 'Prime numbers' }; },
    () => ({ s: [0, 1, 2, 3, 4, 5].map(i => (a + i) * (a + i + 1) / 2), why: 'Triangular numbers' }),
    () => ({ s: [0, 1, 2, 3, 4, 5].map(i => 2 ** (i + a % 3 + 1) - 1), why: 'Double and add one' }),
  ];
  return gens[Math.min(gens.length - 1, lvl)]();
}

// ---- weave graphs with an Euler path
const GRAPHS = [
  { v: [[0, 1], [1, 1], [1, 0.4], [0, 0.4], [0.5, 0]], e: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3], [3, 4], [4, 2]] },
  { v: [[0.5, 0], [1, 0.38], [0.81, 1], [0.19, 1], [0, 0.38]], e: [[0, 2], [2, 4], [4, 1], [1, 3], [3, 0], [0, 1], [1, 2], [2, 3]] },
  { v: [[0.5, 0.5], [0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], e: [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [2, 3], [3, 4]] },
  { v: [[0, 0.2], [0.5, 0], [1, 0.2], [1, 0.8], [0.5, 1], [0, 0.8], [0.5, 0.5]], e: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [6, 1], [6, 4], [6, 0], [6, 3], [0, 4], [3, 1]] },
];
function euler(g, at, used) {
  if (used.size === g.e.length) return [];
  for (let i = 0; i < g.e.length; i++) {
    if (used.has(i)) continue; const [a, b] = g.e[i]; if (a !== at && b !== at) continue;
    used.add(i); const to = a === at ? b : a, r = euler(g, to, used); used.delete(i);
    if (r) return [to, ...r];
  }
  return null;
}

const KINDS = {
  route: {
    setup(S) { S.rounds = 1; },
    init(S) {
      const n = clamp((S.b.p.n ?? 5) - 1, 4, 6), R = S.R;
      for (;;) {
        const r0 = Math.floor(R() * n), path = [r0 * n], seen = new Set(path);
        // randomised walk that prefers length
        const walk = c => {
          const x = c % n, y = (c / n) | 0;
          if (x === n - 1 && path.length >= n + 3) return true;
          for (const [dx, dy] of shuffle(DIRS, R)) {
            const X = x + dx, Y = y + dy, d = Y * n + X; if (X < 0 || Y < 0 || X >= n || Y >= n || seen.has(d)) continue;
            seen.add(d); path.push(d); if (walk(d)) return true; path.pop(); if (seen.size > 200) return false;
          }
          return false;
        };
        if (!walk(r0 * n)) continue;
        const sol = Array.from({ length: n * n }, () => [3, 5, 6, 10, 12, 9, 7][Math.floor(R() * 7)]);
        path.forEach((c, i) => {
          const bit = d => DIRS.find(([dx, dy]) => (c % n) + dx === d % n && ((c / n) | 0) + dy === ((d / n) | 0))[2];
          sol[c] = (i ? bit(path[i - 1]) : 8) | (i < path.length - 1 ? bit(path[i + 1]) : 2);
        });
        const cells = sol.map(m => { for (let k = Math.floor(R() * 4); k--;) m = rotMask(m); return m; });
        S.g = { n, cells, sol, path, r0, r1: (path.at(-1) / n) | 0, lit: new Set() };
        if (flow(S)) { cells[path[1]] = rotMask(cells[path[1]]); flow(S); }
        S.given = 0; return;
      }
    },
    act(S, a, i) {
      if (a !== 'turn' || S.g.cells[i] === undefined) return;
      S.g.cells[i] = rotMask(S.g.cells[i]); S.emit('click');
      const done = flow(S);
      const f = S.g.path.filter(c => S.g.lit.has(c)).length / S.g.path.length; S.progress = Math.max(S.progress, f * 0.95);
      while (S.given < S.tasks.length && (done || f > (S.given + 1) / S.tasks.length)) S.emit('task', { i: S.given++ });
      if (done) { S.round = 0; const t = S.tasks; S.tasks = []; S.next(); S.tasks = t; }
    },
    solve(S) { const c = S.g.path.find(c => S.g.cells[c] !== S.g.sol[c]); return ['turn', c]; },
  },
  tune: {
    setup(S) { S.rounds = S.tasks.length || S.b.p.n || 3; S.f = 0.2; S.a = 0.5; },
    init(S) {
      do { S.tf = 0.1 + S.R() * 0.8; S.ta = 0.15 + S.R() * 0.7; } while (Math.abs(S.tf - S.f) < 0.25);
      S.lock = 0; S.err = 1;
    },
    act(S, a, v) { if (a === 'f' || a === 'a') S[a] = clamp(v, 0, 1); },
    step(S, dt) {
      S.err = Math.hypot(S.f - S.tf, (S.a - S.ta) * 0.7);
      const tol = 0.07 * S.diff.wind;
      if (S.err < tol) { if (S.lock === 0) S.emit('lock'); S.lock += dt; if (S.lock > 0.8) S.next(); } else S.lock = Math.max(0, S.lock - dt);
    },
    solve(S) { return Math.abs(S.f - S.tf) > 0.01 ? ['f', S.tf] : Math.abs(S.a - S.ta) > 0.01 ? ['a', S.ta] : null; },
  },
  decode: {
    // Turn the cipher wheel until the line reads true, then confirm it.
    setup(S) { S.rounds = S.tasks.length || S.b.p.n || 3; },
    init(S) { const L = PHRASES[S.ch.id] ?? FALLBACK; S.plain = L[S.round % L.length]; S.key = (2 + Math.floor(S.R() * 4)) * (S.R() < 0.5 ? -1 : 1); },
    act(S, a, v) {
      if (a === 'shift') { S.key = ((S.key + v + 39) % 26) - 13; S.emit('click'); }
      else if (a === 'ok') { if (S.key === 0) S.next(); else S.wrong(); }
    },
    solve(S) { return S.key ? ['shift', -Math.sign(S.key)] : ['ok']; },
  },
  math: {
    setup(S) { S.rounds = S.b.p.n ?? 3; S.base = Math.floor(S.R() * 2) + (S.ch.part > 3 ? 1 : 0); },
    init(S) {
      const { s, why } = series(S.R, S.base + S.round); S.seq = s.slice(0, 5); S.ans = s[5]; S.why = why;
      const set = new Set([S.ans]); for (const d of shuffle([1, -1, 2, -2, 3, 4, -3, 10], S.R)) if (set.size < 4 && S.ans + d > 0) set.add(S.ans + d);
      S.opts = shuffle([...set], S.R).map(w => ({ w: String(w), ok: w === S.ans }));
    },
    act: choose, solve: pick,
  },
  deduce: {
    init(S) { const t = S.tasks[S.round]; S.q = t.t; S.opts = shuffle(t.a.map((w, i) => ({ w, ok: i === 0 })), S.R); },
    act: choose, solve: pick,
  },
  sequence: {
    setup(S) { S.opts = scramble(S.tasks.map((t, i) => ({ w: t.t, i })), S.R); },
    init() {},
    act(S, a, i) {
      const o = S.opts[i]; if (a !== 'pick' || !o || o.used) return;
      if (o.i === S.round) { o.used = true; S.next(); } else { o.bad = (o.bad ?? 0) + 1; S.wrong(); }
    },
    solve(S) { return ['pick', S.opts.findIndex(o => o.i === S.round)]; },
  },
  weave: {
    setup(S) { S.rounds = 2; S.order = shuffle([0, 1, 2, 3], S.R); },
    init(S) { S.g = GRAPHS[S.order[S.round]]; S.at = -1; S.used = new Set(); S.trail = []; },
    act(S, a, i) {
      if (a === 'reset') { S.at = -1; S.used = new Set(); S.trail = []; S.emit('click'); return; }
      if (a !== 'node') return;
      if (S.at < 0) { S.at = i; S.trail = [i]; S.emit('click'); }
      else {
        const k = S.g.e.findIndex(([x, y], k) => !S.used.has(k) && ((x === S.at && y === i) || (y === S.at && x === i)));
        if (k < 0) { S.emit('refuse'); return; }
        S.used.add(k); S.at = i; S.trail.push(i); S.emit('pluck', {});
        if (S.used.size === S.g.e.length) return S.next();
      }
      S.stuck = !euler(S.g, S.at, S.used);
      if (S.stuck) { S.wrong(); S.emit('stuck'); }
    },
    solve(S) {
      if (S.at < 0) return ['node', S.g.v.findIndex((_, i) => euler(S.g, i, new Set()))];
      const r = euler(S.g, S.at, S.used); return r ? ['node', r[0]] : ['reset'];
    },
  },
  command: {
    // Each front needs `need` progress. Each turn you place `res` points, then end the turn.
    // One front is under threat each turn: leaving it empty raises pressure.
    setup(S) {
      S.res = S.b.p.res ?? 5; S.turn = 0; S.pressure = 0; S.limit = Math.round(10 * S.diff.wind);
      const need = Math.ceil(S.res * 4 / S.tasks.length);
      S.fronts = S.tasks.map((t, i) => ({ t: t.t, d: t.d, i, need: need + (i % 2), got: 0, put: 0, done: false }));
      S.totalNeed = S.fronts.reduce((n, f) => n + f.need, 0);
      S.rounds = S.fronts.length;
    },
    init(S) { if (S.turn === 0 && S.left === undefined) newTurn(S); },
    act(S, a, i) {
      const f = S.fronts[i];
      if (a === 'add' && f && !f.done) { if (S.left > 0 && f.got + f.put < f.need) { f.put++; S.left--; S.emit('click'); } else S.emit('refuse'); }
      else if (a === 'sub' && f && f.put > 0) { f.put--; S.left++; S.emit('click'); }
      else if (a === 'end') {
        const th = S.fronts[S.threat];
        let gain = 1;
        if (th && !th.done && th.put < S.guard && th.got + th.put < th.need) { gain += 3; S.wrong(); S.emit('setback', { i: th.i }); }
        for (const f of S.fronts) {
          f.got += f.put; f.put = 0;
          if (!f.done && f.got >= f.need) { f.done = true; S.chain(); S.add(T.scoreTask); S.emit('task', { i: f.i }); S.emit('solved'); S.round++; }
        }
        S.pressure += gain; S.turn++;
        S.progress = S.fronts.reduce((n, f) => n + f.got, 0) / S.totalNeed;
        S.emit('turn');
        if (S.fronts.every(f => f.done)) { if (S.pressure < S.limit / 2) S.add(T.scorePerfect * 3); S.win(); }
        else if (S.pressure >= S.limit) S.lose('The pressure broke your position. Guard the threatened front.');
        else newTurn(S);
      }
    },
    solve(S) {
      const open = S.fronts.filter(f => !f.done && f.got + f.put < f.need);
      if (!S.left || !open.length) return ['end'];
      const th = S.fronts[S.threat];
      if (open.includes(th) && th.put < S.guard) return ['add', th.i];
      open.sort((a, b) => (a.need - a.got - a.put) - (b.need - b.got - b.put));
      return ['add', open[0].i];
    },
  },
};
function newTurn(S) {
  S.left = S.res; const open = S.fronts.filter(f => !f.done);
  S.threat = open[Math.floor(S.R() * open.length)].i; S.guard = Math.min(2, S.fronts[S.threat].need - S.fronts[S.threat].got);
}
function choose(S, a, i) {
  const o = S.opts[i]; if (a !== 'pick' || !o || o.bad) return;
  if (o.ok) { o.used = true; S.next(); } else { o.bad = true; S.wrong(); }
}
function pick(S) { return ['pick', S.opts.findIndex(o => o.ok)]; }

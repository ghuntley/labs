// The opposing minds of Azad. Each turn is a beam search over orders, judged by
// an evaluation in points that counts income still to come and what the enemy
// can strike in reply. The two strongest minds also play out every rival's answer
// to each of their `look` best plans. The search sees only what its seat may see.
import { TERRAIN, FOREST, MARSH, WATER, FIRE, GRID, KINDS, K, BLOOMS, CARDS, BOARDS, edge, FIRE_E, WATER_E, EARTH, AIR, LIFE } from './data.js';
import { rng } from './board.js';
import { R } from './rules.js';
import * as E from './engine.js';

export const LEVELS = [
  { name: 'Novice', beam: 1, width: 2, noise: 220, look: 0, blunder: 0.35, care: 0.3 },
  { name: 'Clerk', beam: 1, width: 4, noise: 110, look: 0, blunder: 0.15, care: 0.6 },
  { name: 'Adept', beam: 2, width: 6, noise: 40, look: 0, blunder: 0.04, care: 0.9 },
  { name: 'Master', beam: 6, width: 10, noise: 10, look: 6, blunder: 0, care: 1, sober: 0.4 },
  { name: 'Imperial', beam: 12, width: 14, noise: 0, look: 16, blunder: 0, care: 1, again: 1, sober: 0.6 },
];
// Temperaments.
export const STYLES = {
  even: { agg: 1, risk: 1, land: 1, spare: 0.6, focus: 1 },
  rash: { agg: 1.5, risk: 0.6, land: 0.9, spare: 0.2, focus: 1.2 },
  wary: { agg: 0.8, risk: 1.35, land: 1.1, spare: 0.6, focus: 0.9 },
  cruel: { agg: 1.3, risk: 0.85, land: 1, spare: 0, focus: 1.2 },
  wily: { agg: 1, risk: 1.1, land: 1, spare: 0.7, focus: 1, traps: 1.6 },
  turtle: { agg: 0.7, risk: 1.4, land: 0.8, spare: 0.5, focus: 0.8, home: 1 },
  wild: { agg: 1.4, risk: 0.6, land: 1, spare: 0.3, focus: 1, noise: 70 },
  emperor: { agg: 1.15, risk: 1.1, land: 1.05, spare: 0, focus: 1.1, traps: 1.2 },
  culture: { agg: 1, risk: 1.05, land: 1.1, spare: 1, focus: 1 },
};
// Evaluation weights, in points.
export const W = { inc: 0.65, fut: 0.2, hurt: 0.9, danger: 0.7, second: 0.75, pull: 13, hunt: 5, guard: 15, cruxRisk: 1.0, open: 0.3, slack: 10 };

function mind(s, o, opt = {}) {
  const cfg = { ...(s.pl[o].ai || {}), ...opt };
  const L = cfg.mind || LEVELS[cfg.lv ?? 2], S = { ...STYLES[cfg.st || 'even'], ...(cfg.mod || {}) };
  if (L.sober) { // the strongest keep their temper in check
    for (const k of ['agg', 'risk', 'land', 'focus']) S[k] += (1 - S[k]) * L.sober;
    S.spare = Math.max(S.spare, 0.6); delete S.home; delete S.noise;
  }
  const n = s.pl.length, sc = s.sc || E.scores(s);
  const w = new Array(n).fill(0); // how much each rival's loss is worth to us
  const foes = E.alive(s).filter(i => E.hostile(s, o, i));
  const top = Math.max(...foes.map(i => sc[i]), 1);
  const g = E.geo(s);
  for (const i of foes) {
    if (foes.length === 1 && n === 2) { w[i] = 1; continue; }
    let x = 0.5 + 0.5 * (sc[i] / top);
    x += Math.min(0.6, s.pl[o].grudge[i] * 0.04);
    x *= 1.25 - Math.min(0.5, g.d(s.homes[o], s.homes[i]) / (g.rad * 3));
    if (cfg.hate && cfg.hate[i] !== undefined) x *= cfg.hate[i];
    w[i] = x * S.focus;
  }
  for (let i = 0; i < n; i++) if (i !== o && E.allied(s, o, i)) w[i] = -0.3;
  return { o, L, S, w, cfg, W: cfg.W ? { ...W, ...cfg.W } : W, r: rng(opt.seed ?? (s.seed * 977 + s.round * 131 + o * 17 + s.nid)), noise: L.noise + (S.noise || 0) + (cfg.noise || 0) };
}

// ---------------------------------------------------------------- evaluation
// Payments still to come for the side now moving.
const left = s => (s.over ? 0 : Math.max(0, s.rounds - s.round));
// What a piece is worth beyond the points it stands for.
function future(s, p, rem, w = W) {
  const k = KINDS[p.k], h = p.m / k.mor, f = Math.min(rem, 6) * w.fut;
  let v = k.val * f * (1 - w.hurt + w.hurt * h) * 0.5 + 20 * f * h;
  if (k.premise) v += 25 * Math.min(rem, 6);
  if (E.shaken(p) && !k.premise) v -= k.val * 0.25; // liable to be turned
  return v;
}
const stake = (s, p, rem = left(s)) => E.worth(p) + KINDS[p.k].val * R.razeShare + future(s, p, rem);
const cruxWorth = (s, c, rem) => (s.crux[c] ? BOARDS[s.board].crux * s.crux[c] * Math.min(rem, 5) * 1.3 : 0);

// Rough damage q would do to p standing on c.
function threat(s, q, p, c, ph) {
  const g = E.geo(s), kq = KINDS[q.k], kp = KINDS[p.k], d = g.d(q.c, c);
  if (d > kq.mv + 1) return 0;
  const cover = TERRAIN[s.ter[c]].cover;
  let m = kq.atk + R.initiative + kq.curve[ph] - kp.def - kp.curve[ph] - (kp.harm[s.ter[c]] || 0) - BOARDS[s.board].def - (kq.siege && cover > 0 ? 0 : cover);
  m += d > 1 ? 1 : E.flank(s, p, q.c);
  if (kq.charge) m += Math.min(2, (d - 1) >> 1);
  if (kq.snare && kp.charge) m += 2; if (kp.snare && kq.charge) m -= 2;
  if (E.shaken(p)) m += 1; if (p.sap) m += 2; if (q.sap) m -= 2; if (E.shaken(q)) m -= 1;
  if (s.board === 2) m += R.elementEdge * edge(kq.el, kp.el);
  if (s.hgt[c] > s.hgt[q.c]) m -= 1;
  return E.outcome(m)[0];
}
function exposure(s, p, c, foes, ph, rem, w) {
  let a = 0, b = 0;
  for (const q of foes) { const x = threat(s, q, p, c, ph); if (x > a) { b = a; a = x; } else if (x > b) b = x; }
  if (!a) return 0;
  const val = stake(s, p, rem) + cruxWorth(s, c, rem), mor = KINDS[p.k].mor;
  const one = Math.min(1, Math.max(0, (a - p.m + 1.5) / 2.5)), two = b ? Math.min(1, Math.max(0, (a + b - p.m + 1) / 2.5)) : 0;
  const pk = one + (1 - one) * two * w.second;
  return pk * val + (1 - pk) * ((val * 0.6 * Math.min(a + b * 0.3, p.m)) / mor);
}
const hunters = (s, o) => s.pcs.filter(q => KINDS[q.k].atk > 0 && !q.st && E.hostile(s, q.o, o));
function danger(s, o, rem, w) {
  const g = E.geo(s), ph = E.phase(s), foes = hunters(s, o), hits = [];
  if (!foes.length) return 0;
  const occ = E.occupancy(s);
  for (const c of s.cruxes) if (s.own[c] === o && !occ[c]) {
    for (const q of foes) if (g.d(q.c, c) < KINDS[q.k].mv + 1) { hits.push(cruxWorth(s, c, rem) * w.cruxRisk); break; }
  }
  for (const p of s.pcs) if (p.o === o && !E.lurking(s, p)) { const x = exposure(s, p, p.c, foes, ph, rem, w); if (x) hits.push(x); }
  hits.sort((a, b) => b - a);
  return (hits[0] || 0) + (hits[1] || 0) * 0.8 + (hits[2] || 0) * 0.5;
}

// Seats still to move this round are owed one payment more than `left` counts.
const owed = (s, i) => (!s.over && s.order.indexOf(i) > s.turn && (s.round > 1 || s.flags.paid) ? 1 : 0);
function sideValues(s, rem, w, due = 0) {
  const T = E.tally(s), v = T.map((t, i) => t.total + (s.pl[i].out ? 0 : E.income(s, i) * (rem * w.inc + (due ? owed(s, i) * due : 0))));
  if (rem > 0) for (const p of s.pcs) v[p.o] += future(s, p, rem, w) - (p.st ? 30 : 0) - (p.sap ? 25 : 0);
  return v;
}
function bloomWorth(s, p, c) {
  const L = E.strainsLeft(p), gr = E.groundOf(s, p.o, c);
  let t = 0; for (const i of L) t += KINDS[K[BLOOMS[i][gr]]].val;
  return (t / Math.max(1, L.length)) * 0.7;
}

// Distance fields toward what this side wants, built once a turn.
function fields(s, M) {
  const g = E.geo(s), o = M.o, n = g.n;
  const goal = new Float32Array(n).fill(14), prey = new Float32Array(n).fill(14), own = new Float32Array(n).fill(14), open = new Float32Array(n);
  const goals = s.cruxes.filter(c => s.own[c] < 0 || E.hostile(s, o, s.own[c]));
  const held = s.cruxes.filter(c => s.own[c] === o);
  const foes = s.pcs.filter(q => M.w[q.o] > 0.25);
  for (let c = 0; c < n; c++) {
    for (const x of goals) { const d = g.d(x, c) - (s.crux[x] - 1) * 1.5 - (s.own[x] < 0 ? 0.5 : 0); if (d < goal[c]) goal[c] = d; }
    for (const x of held) { const d = g.d(x, c); if (d < own[c]) own[c] = d; }
    for (const q of foes) { const d = g.d(q.c, c) + (1 - Math.min(1.5, M.w[q.o])) * 4; if (d < prey[c]) prey[c] = d; }
    if (s.own[c] !== o && TERRAIN[s.ter[c]].worth && !(s.own[c] >= 0 && !E.hostile(s, o, s.own[c]))) for (const j of g.within(c, 2)) open[j] += 1;
  }
  M.goal = goal; M.prey = prey; M.own = own; M.open = open; M.anyGoal = goals.length > 0;
}
// Static appeal of standing on c.
function appeal(s, M, p, c, rem) {
  const k = KINDS[p.k], g = E.geo(s), w = M.W, t = s.ter[c];
  if (rem <= 0) return 0;
  const life = Math.min(1, (rem + 0.5) / 3);
  let v = ((k.harm[t] || 0) * 10 + TERRAIN[t].cover * 10 + s.hgt[c] * 6) * life;
  if (t === FIRE && !k.fly) v -= 70;
  if (p.k === K.seed) return v * 0.4 + bloomWorth(s, p, c);
  if (k.ghost && t === FOREST) v += 35;
  if (s.crux[c] && rem > 0) v += w.guard;
  if (p.k === K.premise) return v - Math.max(0, g.d(c, s.homes[p.o]) - 2) * 20 - Math.max(0, 5 - M.prey[c]) * 25;
  if (k.source) return v - Math.max(0, Math.min(M.own[c], M.goal[c] + 2) - 2) * 15;
  if (M.S.home) return v - Math.max(0, g.d(c, s.homes[p.o]) - 3) * 18;
  if (M.anyGoal) v -= Math.max(0, M.goal[c]) * w.pull * (k.claim ? 1 : 0.4) * M.S.land * life;
  if (k.atk >= 3 || k.snare) v -= Math.max(0, M.prey[c] - 2) * w.hunt * M.S.agg * life;
  else if (k.sight) v -= Math.abs(M.prey[c] - 3) * 6 * life;
  if (k.claim === 2) v += M.open[c] * w.open * 2 * life;
  return v;
}

export function evaluate(s, M) {
  const rem = M.rem, o = M.o, g = E.geo(s), V = sideValues(s, s.over ? 0 : rem, M.W);
  let v = V[o];
  for (let i = 0; i < V.length; i++) if (i !== o && M.w[i]) v -= (V[i] - M.base[i]) * M.w[i] * (M.w[i] > 0 ? 0.6 + 0.4 * M.S.agg : 1);
  if (s.over) return v;
  const link = s.board === 2 || E.creed(s, o).link;
  for (const p of s.pcs) {
    if (p.o !== o) continue;
    v += appeal(s, M, p, p.c, rem);
    if (link) { let nb = 0; for (const q of s.pcs) if (q !== p && q.o === o && g.d(q.c, p.c) === 1) nb++; v += Math.min(2, nb) * 10; }
  }
  if (!(s.round === s.rounds && lastToMove(s, o))) v -= danger(s, o, rem, M.W) * M.W.danger * M.S.risk * M.L.care;
  return v;
}
const lastToMove = (s, o) => { for (let i = s.order.length - 1; i >= 0; i--) if (!s.pl[s.order[i]].out) return s.order[i] === o; return true; };
function prepare(s, M) { M.rem = left(s); M.base = sideValues(s, M.rem, M.W); fields(s, M); return M; }

// ---------------------------------------------------------------- candidates
function landGain(s, p, c) {
  const g = E.geo(s), k = KINDS[p.k], L = BOARDS[s.board].land + R.tithe * Math.min(5, left(s)) * 0.8;
  if (k.ghost && s.ter[c] === FOREST) return 0;
  let v = 0;
  const o0 = s.own[c];
  if (o0 !== p.o) v += TERRAIN[s.ter[c]].worth * L * (o0 >= 0 ? 1.8 : 1);
  if (k.claim) for (let d = 0; d < 6; d++) {
    const j = g.nb[c * 6 + d]; if (j < 0 || s.crux[j]) continue;
    const o = s.own[j], w = TERRAIN[s.ter[j]].worth * L;
    if (o === p.o || !w) continue;
    if (o < 0) v += w; else if (k.claim === 2 && E.hostile(s, o, p.o)) v += w;
  }
  return v;
}
function hitValue(s, M, A, D, from) {
  const g = E.geo(s), rem = M.rem ?? left(s), od = E.odds(s, A, D, from, g.d(A.c, from));
  const kd = KINDS[D.k], ka = KINDS[A.k];
  const dv = stake(s, D, rem) + cruxWorth(s, D.c, rem), av = stake(s, A, rem) + (s.crux[A.c] && from !== A.c ? 20 : 0);
  const w = s.pl.length === 2 ? 1 : Math.max(0.1, M.w[D.o]);
  const gain = od.kill * dv + ((od.dmg - od.kill * D.m) / kd.mor) * dv * 0.75;
  const loss = od.die * av + ((od.back - od.die * A.m) / ka.mor) * av * 0.7;
  return { v: gain * w * M.S.agg - loss * M.S.risk, od };
}

export function candidates(s, M, per = 3) {
  const g = E.geo(s), o = M.o, out = [], rem = M.rem, ph = E.phase(s);
  if (s.ord <= 0) return out;
  const foes = hunters(s, o), care = M.W.danger * M.S.risk * M.L.care * (s.round === s.rounds && lastToMove(s, o) ? 0 : 0.8);
  for (const p of s.pcs) {
    if (!E.canAct(s, p)) continue;
    const k = KINDS[p.k], rc = E.reach(s, p), mv = E.moveOf(s, p);
    const close = foes.filter(q => g.d(q.c, p.c) <= mv + KINDS[q.k].mv + 1);
    const here = appeal(s, M, p, p.c, rem) - exposure(s, p, p.c, close, ph, rem, M.W) * care;
    const leave = s.crux[p.c] && rem > 0 ? close.reduce((m, q) => m || g.d(q.c, p.c) <= KINDS[q.k].mv, false) : false;
    for (const { D, from } of E.targets(s, p, rc)) {
      const { v, od } = hitValue(s, M, p, D, from);
      const can = od.kill > 0 && M.S.spare > 0 && E.canSpare(s, p, D);
      const spare = can && (M.S.spare >= 1 || rem > 2 || E.creed(s, o).mercy) && (M.S.spare >= 0.5 || M.r() < M.S.spare);
      out.push({ a: { t: 'hit', id: p.id, d: D.id, c: from, s: spare ? 1 : 0 }, v: v + (spare ? 40 * od.kill : 0) + 15 });
    }
    const moves = [];
    for (const c of g.within(p.c, mv)) {
      if (c === p.c || !rc.ok(c)) continue;
      let v = appeal(s, M, p, c, rem) - here + landGain(s, p, c) * M.S.land;
      if (s.crux[c] && s.own[c] !== o) v += BOARDS[s.board].crux * s.crux[c] * rem * M.W.inc * (s.own[c] >= 0 ? 1.8 : 1);
      if (leave) v -= cruxWorth(s, p.c, rem) * 0.6;
      moves.push({ a: { t: 'move', id: p.id, c }, v });
    }
    moves.sort((x, y) => y.v - x.v);
    const top = moves.slice(0, per + 4);
    if (care) for (const m of top) if (!(k.ghost && s.ter[m.a.c] === FOREST)) m.v -= exposure(s, p, m.a.c, close, ph, rem, M.W) * care;
    top.sort((x, y) => y.v - x.v);
    for (let i = 0; i < Math.min(per, top.length); i++) out.push(top[i]);
    if (k.mor - p.m >= 2) out.push({ a: { t: 'rest', id: p.id }, v: (stake(s, p, rem) / k.mor) * 1.3 + (E.shaken(p) ? 30 : 0) });
    if (p.k === K.troop && E.mergeGroup(s, p)) out.push({ a: { t: 'merge', id: p.id }, v: close.length ? 60 : 10 });
    if (p.k === K.host && !close.length && p.m >= 8) out.push({ a: { t: 'split', id: p.id }, v: 30 });
  }
  if (M.noise) for (const c of out) c.v += (M.r() - 0.5) * M.noise;
  return out.sort((x, y) => y.v - x.v);
}

// ---------------------------------------------------------------- cards
function cardIdeas(s, M) {
  const g = E.geo(s), o = M.o, pl = s.pl[o], out = [], rem = left(s);
  if (s.cardsLeft <= 0 || !pl.hand.length) return out;
  const foes = s.pcs.filter(q => E.hostile(s, q.o, o) && M.w[q.o] > 0.2), mine = s.pcs.filter(p => p.o === o);
  const tried = new Set();
  const around = (list, c, r = 1) => list.filter(q => g.d(q.c, c) <= r);
  const val = q => E.worth(q) + KINDS[q.k].val * 0.4;
  const dmgv = (q, n) => (n >= q.m ? val(q) + 40 : (val(q) * 0.6 * n) / KINDS[q.k].mor);
  pl.hand.forEach((k, i) => {
    if (tried.has(k)) return; tried.add(k);
    const card = CARDS[k];
    let best = null;
    const idea = (c, v) => { if (!best || v > best.v) best = { a: { t: 'card', i, c }, v }; };
    const cells = E.cardTargets(s, o, k);
    if (!cells.length) return;
    const ok = new Set(cells);
    if (card.kind === 'trap') {
      if (rem < 2 && !foes.length) return;
      for (const c of cells) {
        let v = 0, fd = 9;
        for (const q of foes) { const d = g.d(q.c, c); if (d < fd) fd = d; if (d === 1) v += 50 * M.w[q.o]; }
        if (fd > 5) continue;
        v += (6 - fd) * 8 + (s.crux[c] ? 40 : 0);
        for (const x of s.cruxes) if (g.d(x, c) === 1) v += 12;
        for (const t of s.traps) if (t.o === o && g.d(t.c, c) <= 1) v -= 30;
        if (s.ter[c] === GRID) v += 8;
        idea(c, (v + (rem > 2 ? 20 : -20)) * (M.S.traps || 1));
      }
    } else switch (card.id) {
      case 'march': if (rem <= 3 || foes.some(q => mine.some(p => g.d(p.c, q.c) <= 4))) idea(-1, 70); break;
      case 'muster': { let bc = -1, bd = 99; const goal = s.cruxes.find(c => s.own[c] !== o) ?? g.at(0, 0); for (const c of cells) { const d = Math.abs(g.d(c, goal) - 2); if (d < bd) { bd = d; bc = c; } } idea(bc, 110); break; }
      case 'rally': for (const c of cells) { let v = 0; for (const p of around(mine, c)) v += (Math.min(3, KINDS[p.k].mor - p.m) / KINDS[p.k].mor) * val(p) * 0.8; idea(c, v); } break;
      case 'feint': for (const p of mine) if (p.a && KINDS[p.k].atk >= 3) { p.a = 0; const save = s.ord; s.ord = 1; let v = 0; for (const { D, from } of E.targets(s, p)) v = Math.max(v, hitValue(s, M, p, D, from).v); s.ord = save; p.a = 1; idea(p.c, v); } break;
      case 'survey': { const hiddenTraps = (s.nt || []).some((n, j) => n && E.hostile(s, j, o)); if (hiddenTraps) for (const q of foes) if (ok.has(q.c) && mine.some(p => g.d(p.c, q.c) <= 5)) idea(q.c, 45); break; }
      case 'bulwark': for (const p of mine) if (ok.has(p.c) && around(foes, p.c, 4).length) idea(p.c, 30 + (KINDS[p.k].premise ? 30 : 0) + around(mine, p.c).length * 8); break;
      case 'scorch': for (const q of foes) if (ok.has(q.c)) { let v = 0; for (const c of g.within(q.c, 1)) if (!s.crux[c] && s.ter[c] !== WATER) { const w = s.own[c]; if (w === o) v -= 12; else if (w >= 0 && E.hostile(s, w, o)) v += 10 * M.w[w]; } for (const f of around(foes, q.c)) v += dmgv(f, 1); for (const f of around(mine, q.c)) v -= dmgv(f, 1); idea(q.c, v * M.S.agg); } break;
      default: { // elements
        const spots = new Set();
        for (const q of foes) for (const c of g.within(q.c, 1)) if (ok.has(c)) spots.add(c);
        if (card.el === LIFE || card.el === EARTH) for (const p of mine) spots.add(p.c);
        for (const c of spots) {
          let v = 0;
          for (const f of around(foes, c)) {
            const e = edge(card.el, KINDS[f.k].el), w = Math.min(1.3, M.w[f.o]);
            let x = 0;
            if (card.el === FIRE_E) x = s.ter[f.c] === WATER || s.ter[f.c] === MARSH ? 30 : dmgv(f, e > 0 ? 4 : e < 0 ? 1 : 2) + (f.c === c ? 15 : 0);
            else if (card.el === WATER_E) x = dmgv(f, e > 0 ? 3 : 1) + 8;
            else if (card.el === EARTH) x = e > 0 ? dmgv(f, 2) : 0;
            else if (card.el === AIR) x = (e > 0 ? dmgv(f, 2) : 0) + 25 + (s.crux[f.c] ? 50 : 0);
            else if (card.el === LIFE) x = E.shaken(f) && !KINDS[f.k].premise ? val(f) * 1.8 + 60 : e > 0 ? dmgv(f, 2) : 0;
            v += x * w * (M.cfg.likes === card.el ? 1.5 : 1);
          }
          for (const f of around(mine, c)) {
            if (card.el === FIRE_E) v -= dmgv(f, 2) + 20;
            if (card.el === LIFE) v += (Math.min(3, KINDS[f.k].mor - f.m) / KINDS[f.k].mor) * val(f) * 0.8 + (f.k === K.seed ? Math.max(0, bloomWorth(s, f, f.c) - 80) : 0);
            if (card.el === EARTH && (f.c === c || s.own[f.c] === o)) v += 14;
            if (card.el === WATER_E && !KINDS[f.k].swim) v -= 10;
          }
          if (card.el === LIFE) v += 25;
          idea(c, v);
        }
      }
    }
    if (best && best.v > (rem <= 1 ? 10 : 40)) out.push(best);
  });
  return out.sort((a, b) => b.v - a.v);
}

// ---------------------------------------------------------------- free actions and diplomacy
function chores(s, M) {
  const o = M.o, g = E.geo(s), out = [];
  for (const t of s.traps) if (t.o === o) {
    const v = E.trapVictim(s, t);
    if (v && (KINDS[v.k].val >= 150 || left(s) <= 2 || CARDS[t.k].id !== 'ruin' || M.r() < 0.5)) { out.push({ t: 'spring', c: t.c }); return out; }
  }
  if (s.depLeft > 0 && s.pl[o].res.length) {
    const cells = E.deployCells(s, o, s.pl[o].res[0]);
    if (cells.length) {
      const k = KINDS[s.pl[o].res[0]], c0 = g.at(0, 0);
      cells.sort((a, b) => (g.d(a, c0) - g.d(b, c0)) * (k.premise || k.source ? -1 : 1));
      out.push({ t: 'deploy', i: 0, c: cells[0] }); return out;
    }
  }
  for (const p of s.pcs) if (p.o === o) {
    if (p.k === K.seed && s.readLeft > 0 && E.strainsLeft(p).length > 1) { out.push({ t: 'read', id: p.id }); return out; }
    if (p.k === K.watcher && !p.dz && !p.dis && s.round === 1 && (M.S.traps || M.r() < 0.3)) { out.push({ t: 'guise', id: p.id }); return out; }
  }
  return out;
}

export function answer(s, o, from) {
  const cfg = s.pl[o].ai || {}, sc = E.scores(s), live = E.alive(s);
  if (cfg.nopact || (cfg.hate && cfg.hate[from] > 1.2)) return false;
  if (cfg.likesPact === from) return true;
  if (live.length <= 2) return false;
  const allies = live.filter(i => i !== o && E.allied(s, o, i)).length;
  if (allies >= Math.max(1, Math.floor(live.length / 2) - 1)) return false;
  const leader = live.slice().sort((a, b) => sc[b] - sc[a])[0];
  let x = 0.3 - s.pl[o].grudge[from] * 0.05 + s.pl[from].trust * 0.3;
  if (leader !== o && leader !== from) x += 0.5;
  if (leader === from) x -= 0.5;
  if (sc[from] < sc[o] * 0.6) x -= 0.2;
  return x > 0.4;
}
function diplomacy(s, M) {
  const o = M.o;
  if (s.pl.length < 3 || s.flags.nopact || M.cfg.nopact || s.round < 2 || left(s) < 3) return null;
  const live = E.alive(s), sc = E.scores(s);
  if (live.length < 3) return null;
  for (const p of s.pacts) {
    if (p.sworn || (p.a !== o && p.b !== o)) continue;
    const q = p.a === o ? p.b : p.a;
    if (live.length === 2 || (M.cfg.treach && left(s) <= 4 && M.r() < M.cfg.treach)) return { t: 'break', p: q };
  }
  if (s.pacts.some(p => p.a === o || p.b === o) || M.r() > 0.3) return null;
  const opts = live.filter(i => i !== o && !E.allied(s, o, i) && answer(s, o, i) && (!s.pl[i].ai || answer(s, i, o)));
  if (!opts.length) return null;
  opts.sort((a, b) => sc[a] - sc[b]);
  return { t: 'offer', p: opts[0] };
}
export function acceptsHalt(s, o) {
  const cfg = s.pl[o].ai || {}, rank = E.ranking(s), i = rank.indexOf(o), sc = E.scores(s);
  if (cfg.halt !== undefined) return !!cfg.halt && (cfg.halt !== 2 || i <= 1);
  const proposer = s.quo[0];
  if (s.pl.length === 2) return false;
  // content with a place, or glad to survive
  return i <= 1 ? sc[o] > (sc[rank[i + 1]] ?? 0) * 1.08 || left(s) <= 2 : rank.indexOf(proposer) === 0 && left(s) <= 3;
}


// ---------------------------------------------------------------- search
function sim(s, o, a) { const c = E.clone(s); return E.act(c, o, a).ok ? c : null; }

function search(s, M, beamW, width) {
  const o = M.o, root = { s, seq: [], v: evaluate(s, M) };
  let beam = [root], best = root;
  for (let d = 0; d < Math.min(s.ord, 5); d++) {
    const next = [];
    for (const node of beam) {
      if (node.s.over || node.s.cur !== o || node.s.ord <= 0) continue;
      let cand = candidates(node.s, M, beamW > 1 ? 3 : 2);
      if (M.L.blunder && cand.length > 4 && M.r() < M.L.blunder) { const k = 1 + Math.floor(M.r() * Math.min(8, cand.length - 2)); cand = cand.slice(k); }
      const seen = new Map(); let used = 0;
      for (const c of cand) {
        const n = seen.get(c.a.id) || 0; if (n >= 3) continue;
        seen.set(c.a.id, n + 1);
        const ns = sim(node.s, o, c.a);
        if (ns) next.push({ s: ns, seq: [...node.seq, c.a], v: evaluate(ns, M) + (M.noise ? (M.r() - 0.5) * M.noise : 0) });
        if (++used >= width) break;
      }
    }
    if (!next.length) break;
    next.sort((a, b) => b.v - a.v);
    const keys = new Set(); beam = [];
    for (const n of next) {
      const key = n.seq.map(a => `${a.id}.${a.c}.${a.d || 0}`).sort().join();
      if (keys.has(key)) continue;
      keys.add(key); beam.push(n); if (beam.length >= beamW) break;
    }
    if (beam[0].v > best.v - M.W.slack || M.L.blunder) best = beam[0];
    else if (beamW === 1 || beam[0].v < best.v - 150) break;
  }
  return best.seq;
}

// ---------------------------------------------------------------- foresight
// prior: weight kept for the first judgement. danger: share of the danger still
// hanging after the replies. win: bonus for a duel decided. due: worth of a payment owed.
const LOOK = { prior: 0.1, danger: 0.7, win: 400, due: 0.8, spread: 0.3 };
const ANSWER = { lv: 2, st: 'even', beam: 1, width: 4, mind: { beam: 1, width: 4, noise: 0, look: 0, blunder: 0, care: 1 } };

/** What a plan is worth once every rival has answered it. */
function* foresee(node, M) {
  const o = M.o, c = E.clone(node.s), n = c.pl.length, w = M.W;
  if (!c.over && c.cur === o) E.act(c, o, { t: 'end' });
  for (let g = 0; !c.over && c.cur !== o && g < n; g++) { if (g) yield; playTurn(c, { ...ANSWER, seed: 11 + g }); }
  const rem = left(c), V = sideValues(c, rem, w, LOOK.due);
  let v = V[o];
  for (let i = 0; i < n; i++) if (i !== o && M.w[i]) v -= (V[i] - M.base[i]) * M.w[i] * (M.w[i] > 0 ? 0.6 + 0.4 * M.S.agg : 1);
  if (c.pl[o].out) return v - LOOK.win;
  if (c.over) return n === 2 ? v + (E.placings(c)[0] === o ? LOOK.win : -LOOK.win) : v;
  return rem > 0 ? v - danger(c, o, rem, w) * w.danger * M.S.risk * LOOK.danger : v;
}

/** A wider beam that keeps unlike plans apart, then tries the best of them against the replies. */
function* ponder(s, M, beamW, width, look) {
  const o = M.o, root = { s, seq: [], v: evaluate(s, M) }, all = [root], cap = Math.max(2, Math.round(beamW * LOOK.spread));
  let beam = [root];
  for (let d = 0; d < Math.min(s.ord, 6); d++) {
    const next = [];
    for (const node of beam) {
      if (node.s.over || node.s.cur !== o || node.s.ord <= 0) continue;
      const seen = new Map(); let used = 0;
      for (const c of candidates(node.s, M, 3)) {
        const k = seen.get(c.a.id) || 0; if (k >= 3) continue;
        seen.set(c.a.id, k + 1);
        const ns = sim(node.s, o, c.a);
        if (ns) next.push({ s: ns, seq: [...node.seq, c.a], v: evaluate(ns, M) + (M.noise ? (M.r() - 0.5) * M.noise : 0), tag: node.tag ?? `${c.a.id}.${c.a.d || 0}` });
        if (++used >= width) break;
      }
      yield;
    }
    if (!next.length) break;
    next.sort((a, b) => b.v - a.v);
    const keys = new Set(), tags = new Map(); beam = [];
    for (const n of next) {
      const key = n.seq.map(a => `${a.id}.${a.c}.${a.d || 0}`).sort().join(), t = tags.get(n.tag) || 0;
      if (keys.has(key) || t >= cap) continue;
      keys.add(key); tags.set(n.tag, t + 1); beam.push(n);
      if (beam.length >= beamW) break;
    }
    all.push(...beam);
  }
  all.sort((a, b) => b.v - a.v);
  if (all.length < 2) return all[0].seq;
  let best = all[0], bv = -Infinity;
  for (const n of all.slice(0, look)) {
    const v = n.v * LOOK.prior + (yield* foresee(n, M)) * (1 - LOOK.prior);
    if (v > bv) { bv = v; best = n; }
    yield;
  }
  return best.seq;
}

/** Plans the whole turn for the seat to move: a list of actions ending in {t:'end'}. */
export function plan(full, opt = {}) { const it = planning(full, opt); for (;;) { const r = it.next(); if (r.done) return r.value; } }

// The same in slices, each a few milliseconds of thought.
function* planning(full, opt = {}) {
  const o = full.cur;
  let M = mind(full, o, opt);
  if (M.cfg.idle) return [{ t: 'end' }];
  const truth = full.viewer === undefined;
  const s = truth ? E.view(full, o) : E.clone(full);
  const acts = [];
  const run = (a, who = o) => { const r = E.act(s, who, a); if (r.ok) acts.push(who === o ? a : { ...a, by: who }); return r.ok; };
  const going = () => !s.over && s.cur === o;
  for (const p of s.pl) p.deck = [];
  s.calm = 1;
  if (truth) {
    for (const f of full.offers) if (f.to === o) run({ t: answer(full, o, f.from) ? 'accept' : 'refuse', p: f.from });
    if (s.quo.length && !s.quo.includes(o) && acceptsHalt(full, o)) run({ t: 'quo' });
    const dip = going() && diplomacy(full, M);
    if (dip && run(dip) && dip.t === 'offer' && full.pl[dip.p].ai) run({ t: answer(full, dip.p, o) ? 'accept' : 'refuse', p: o }, dip.p);
    if (acts.length) M = mind({ ...full, pacts: s.pacts }, o, opt);
  }
  for (let i = 0; i < 8 && going(); i++) { const c = chores(s, M)[0]; if (!c || !run(c)) break; }
  if (!going()) return acts;
  prepare(s, M);
  const many = s.pl.length > 4;
  const bw = opt.beam ?? M.cfg.beam, beamW = bw ?? (many ? Math.min(2, M.L.beam) : M.L.beam), width = opt.width ?? M.cfg.width ?? (many ? Math.min(5, M.L.width) : M.L.width);
  const tryCard = late => {
    if (!going() || s.cardsLeft <= 0 || M.r() < M.L.blunder) return false;
    const idea = cardIdeas(s, M).find(x => late === (CARDS[s.pl[o].hand[x.a.i]].id === 'feint') || (late && left(s) <= 2));
    return idea ? run(idea.a) : false;
  };
  tryCard(false);
  const look = opt.beam || many ? 0 : M.cfg.look ?? M.L.look;
  if (going() && look) {
    const k = (s.pl.length > 2 ? 0.6 : 1) * (opt.effort || 1); // more rivals to answer for, or a slower device
    for (const a of yield* ponder(s, M, Math.max(2, Math.round(beamW * k)), width, Math.max(2, Math.round(look * k)))) run(a);
  } else if (going()) for (const a of search(s, M, beamW, width)) run(a);
  if (tryCard(true) && going() && s.ord > 0) for (const a of search(s, M, 1, 5)) run(a);
  acts.push({ t: 'end' });
  return acts;
}

/** Yielded by a sliced turn once a plan is made and before any of it is carried out. */
export const THOUGHT = Object.freeze({ thought: true });
// Did the dice upset what the plan expected of this clash?
function upset(ev) {
  const h = ev.find(e => e.t === 'hit'); if (!h || h.r[0] === h.r[1]) return false;
  const [x, y] = E.outcome(h.m);
  return (h.kill ? x < h.dmg : x !== h.dmg) || y !== h.back;
}

/**
 * Carry out a plan on the true state, repairing steps the hidden world has spoiled.
 * With opt.sliced, long thought is broken up: nothing is yielded between slices and
 * THOUGHT when a plan is ready.
 */
export function* turn(s, opt = {}) {
  const o = s.cur, r0 = s.round, cfg = { ...(s.pl[o].ai || {}), ...opt };
  const again = !opt.beam && cfg.look !== 0 && LEVELS[cfg.lv ?? 2].again && s.pl.length <= 4;
  const think = function* (more) {
    if (!opt.sliced) return plan(s, { ...opt, ...more });
    const steps = yield* planning(s, { ...opt, ...more });
    yield THOUGHT; return steps;
  };
  let steps = yield* think(), replans = 0;
  const live = () => !s.over && s.cur === o && s.round === r0;
  const mend = function* () { return again ? yield* think({ look: 6, width: 10 }) : plan(s, { ...opt, beam: 1, width: 4 }); };
  while (live()) {
    const a = steps.shift();
    if (!a || a.t === 'end') break;
    const who = a.by ?? o;
    const res = E.act(s, who, a);
    if (res.ok) {
      yield { a, who, ev: res.ev };
      if (a.t === 'offer' && s.pl[a.p].ai && !(steps[0] && steps[0].by === a.p)) { const b = { t: answer(s, a.p, o) ? 'accept' : 'refuse', p: o }; const r2 = E.act(s, a.p, b); if (r2.ok) yield { a: b, who: a.p, ev: r2.ev }; }
      if (live() && replans < 2 && res.ev.some(e => e.t === 'trap' && e.o !== o || e.t === 'spot')) { replans++; steps = yield* mend(); }
      else if (again && live() && s.ord > 0 && replans < 4 && upset(res.ev)) { replans++; steps = yield* mend(); }
    } else if (live() && replans < (again ? 4 : 2)) { replans++; steps = yield* mend(); }
  }
  if (live()) { const res = E.act(s, o, { t: 'end' }); yield { a: { t: 'end' }, who: o, ev: res.ev }; }
}
export function playTurn(s, opt) { const ev = []; for (const st of turn(s, opt)) if (st && st.ev) ev.push(...st.ev); return ev; }

/** One suggested action for the seat to move. */
export function suggest(s) {
  const p = plan(s, { lv: 3, st: 'even', hate: null, idle: 0, mod: null }).filter(a => !a.by && a.t !== 'offer' && a.t !== 'break' && a.t !== 'quo');
  return p.find(a => a.t === 'hit' || a.t === 'move' || a.t === 'card') || p[0];
}

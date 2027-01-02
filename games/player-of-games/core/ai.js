// Azad opponents. One-ply evaluation shaped by a style, cheap enough for the hub.
import { K, G, C, OP, PIECES, GROUND, CARDS, geo, reach, odds, occupancy, targets, scores, allied, rnd, growsInto, act, canCard } from './azad.js';

// aggr: appetite for fights, risk: tolerance of exposure, land: appetite for ground, guard: caution with the premise
export const STYLES = [
  { id: 'even', aggr: 1, risk: 1, land: 1, guard: 1 },
  { id: 'fierce', aggr: 1.6, risk: 0.6, land: 0.8, guard: 0.8 },
  { id: 'patient', aggr: 0.8, risk: 1.4, land: 1.1, guard: 1.4 },
  { id: 'erratic', aggr: 1.3, risk: 0.7, land: 1, guard: 0.7, noise: 3 },
  { id: 'imperial', aggr: 1.35, risk: 0.9, land: 1.1, guard: 1.3 },
  { id: 'turtle', aggr: 0.7, risk: 1.6, land: 0.9, guard: 1.8 },
  { id: 'net', aggr: 1.0, risk: 1.1, land: 1.25, guard: 1.2 },
];

function threatAt(s, g, p, c, occ) {
  // expected loss from enemies able to reach c next turn
  let worst = 0;
  for (const q of s.pc) {
    if (allied(s, q.o, p.o) || q.k === K.SEED) continue;
    const d = g.d(q.c, c); if (d > PIECES[q.k].move || d === 0) continue;
    const from = g.nb[c].reduce((b, x) => (g.d(x, q.c) < g.d(b, q.c) ? x : b), g.nb[c][0]);
    const save = p.c; p.c = c;
    const o = odds(s, q, p, from, occ); p.c = save;
    const v = o.win * PIECES[p.k].val;
    if (v > worst) worst = v;
  }
  return worst;
}

function goals(s, g, i) {
  const out = [];
  for (let c = 0; c < g.n; c++) {
    const t = s.t[c], o = s.own[c];
    if (o === i || allied(s, o, i)) continue;
    if (t === G.CRUX) out.push([c, 6]); else if (t === G.WELL) out.push([c, 3.5]); else if (o >= 0 && t !== G.WATER) out.push([c, 1.2]); else if (t !== G.WATER) out.push([c, 0.7]);
  }
  return out;
}
function pull(g, gs, c, skip) {
  let best = 0;
  for (const [x, v] of gs) { if (x === skip) continue; const d = g.d(c, x); const u = v / (1 + d * 0.8); if (u > best) best = u; }
  return best;
}

function focusMul(s, i, j, lead) {
  const pl = s.pl[i];
  let m = 1;
  if (pl.focus === j) m *= 1.8; else if (pl.focus >= 0 && !s.pl[pl.focus]?.out) m *= 0.45;
  if (pl.spare === j) m *= 0.1;
  if (s.pl.length > 2 && j === lead) m *= 1.25;
  return m;
}

export function choose(s, i = s.turn) {
  const g = geo(s.R), pl = s.pl[i], st = STYLES[pl.style] || STYLES[0];
  const weak = 1 - pl.skill, noise = (st.noise || 0) + weak * 5 + 0.3, care = 1 - weak * 0.9;
  const occ = occupancy(s), gs = goals(s, g, i), sc = scores(s);
  let lead = -1; sc.forEach((v, j) => { if (!allied(s, i, j) && !s.pl[j].out && (lead < 0 || v > sc[lead])) lead = j; });
  const late = s.round >= s.rounds - 1;
  let best = [OP.END, 0, 0, 0], bv = 0.15;
  // Weaker players overlook some of their options and misjudge the rest.
  const consider = (cmd, v) => { if (weak > 0 && rnd(s) < weak * 0.75) return; v = v * (1 - weak * 0.5) + (rnd(s) - 0.5) * noise; if (v > bv) { bv = v; best = cmd; } };

  if (s.orders > 0) for (const p of s.pc) {
    if (p.o !== i || p.done) continue;
    const r = reach(s, p), here = pull(g, gs, p.c), danger = threatAt(s, g, p, p.c, occ);
    const isPr = p.k === K.PREMISE;
    occ[p.c] = null;
    for (const [c, o] of r) {
      if (o.blocked) continue;
      let v = 0;
      if (o.atk) {
        const d = occ[c], od = odds(s, p, d, o.from, occ);
        const gain = (PIECES[d.k].val * (d.k === K.PREMISE ? 4 : 1.3) + GROUND[s.t[c]].pts * 0.8) * focusMul(s, i, d.o, lead);
        const loss = PIECES[p.k].val * (isPr ? 5 : 1) * (od.diff < -1 ? 0.8 : 0.35);
        v = (od.win * gain - (1 - od.win) * loss) * st.aggr;
        if (od.win > 0.5 && !late) v -= threatAt(s, g, p, c, occ) * 0.5 * st.risk;
      } else {
        const own = s.own[c], pts = GROUND[s.t[c]].pts;
        if (!allied(s, own, i)) v += pts * (own >= 0 ? 1.5 * focusMul(s, i, own, lead) : 1) * st.land;
        if (p.k !== K.SEED) for (const x of g.nb[c]) if (s.own[x] < 0 && s.t[x] !== G.CRUX && s.t[x] !== G.WELL) v += 0.45 * st.land;
        if (s.burn[c]) v -= 2;
        if (!late || s.round < s.rounds) v += (pull(g, gs, c, c) - here) * 1.6;
        occ[c] = p;
        const th = threatAt(s, g, p, c, occ);
        occ[c] = null;
        v += (danger - th) * care * (isPr ? 3 * st.guard : 0.8 * st.risk) * (s.round === s.rounds && i === s.pl.length - 1 ? 0 : 1);
        if (p.k === K.SEED) { const k = growsInto(s, c); v += (PIECES[k].val - PIECES[growsInto(s, p.c)].val) * 0.8; }
        if (p.k === K.SCOUT) v += g.nb[c].filter(x => occ[x] && occ[x].o === i).length * 0.4 - g.nb[p.c].filter(x => occ[x] && occ[x].o === i).length * 0.4;
        // set up next turn's attack
        if (!isPr && p.k !== K.SEED && !late) for (const q of s.pc) if (!allied(s, q.o, i) && g.d(q.c, c) <= PIECES[p.k].move) { v += 0.3 * st.aggr * focusMul(s, i, q.o, lead); break; }
        if (isPr) v -= 1.5 * st.guard + (g.d(c, pl.home) > 2 ? 2 : 0);
        if (s.t[c] === G.WATER) v -= 1;
      }
      consider([OP.MOVE, p.id, c, 0], v);
    }
    occ[p.c] = p;
  }

  if (canCard(s, i) && rnd(s) >= weak * 0.6) {
    const seen = new Set();
    pl.hand.forEach((card, h) => {
      if (seen.has(card)) return; seen.add(card);
      const aim = CARDS[card].aim, hold = late ? 0 : 1.2;
      const foes = s.pc.filter(q => !allied(s, q.o, i));
      const mine = s.pc.filter(q => q.o === i);
      if (card === C.SURGE) {
        if (s.orders <= 0) return;
        let v = 0;
        for (const p of mine) if (!p.done) for (const [c, o] of reach(s, p)) if (o.atk) { const od = odds(s, p, occ[c], o.from, occ); if (od.diff > -3 && od.diff < 2) v += PIECES[occ[c].k].val * 0.6; }
        consider([OP.CARD, h, 0, 0], Math.min(v, 7) - hold);
      } else if (card === C.STRIDE) {
        if (s.orders >= 2 && s.round <= 2) consider([OP.CARD, h, 0, 0], 1.6);
      } else if (card === C.AIR) {
        for (const src of targets(s, i, card)) {
          const p = occ[src];
          for (const c of targets(s, i, card, src)) {
            if (allied(s, s.own[c], i)) continue;
            const pts = GROUND[s.t[c]].pts; if (pts < 3 && !late) continue;
            consider([OP.CARD, h, src, c], pts * 1.2 - threatAt(s, g, p, c, occ) * 0.6 - hold);
          }
        }
      } else {
        let ts = targets(s, i, card);
        if (card === C.AMBUSH) {
          if (late || !foes.length) return;
          ts = ts.filter(c => foes.some(q => g.d(q.c, c) <= 2) && mine.some(q => g.d(q.c, c) <= 2));
          if (ts.length) consider([OP.CARD, h, ts[Math.floor(rnd(s) * ts.length)], 0], 2.2 - hold * 0.5 + (s.t[ts[0]] === G.CRUX ? 1 : 0));
          return;
        }
        for (const c of ts) {
          const q = occ[c]; let v = 0;
          const val = x => PIECES[x.k].val * focusMul(s, i, x.o, lead);
          const dmg = (x, n) => (x.k !== K.PREMISE && x.m - n <= 0 ? val(x) * 1.3 : val(x) * 0.25 * n);
          if (card === C.SWAY) v = val(q) * 2.2;
          else if (card === C.DREAD) v = q.k === K.PREMISE ? 0.3 : dmg(q, 2);
          else if (card === C.MUSTER) v = s.round > s.rounds - 2 ? 0.5 : 3.2;
          else if (card === C.FIRE || card === C.WATER) {
            for (const x of [c, ...g.nb[c]]) {
              const y = occ[x]; if (!y) continue;
              const n = card === C.FIRE && x === c ? 2 : 1;
              if (allied(s, y.o, i)) { if (card === C.FIRE) v -= PIECES[y.k].val * (y.m - n <= 0 ? 1.5 : 0.5); }
              else v += dmg(y, n);
            }
          } else if (card === C.EARTH) v = q && q.o === i && s.t[c] !== G.HIGH && foes.some(f => g.d(f.c, c) <= 3) ? 2.2 : 0;
          else if (card === C.LIFE) {
            for (const x of [c, ...g.nb[c]]) { const y = occ[x]; if (y && y.o === i) v += Math.min(2, 3 - y.m) * 0.9; }
            if (!q && s.round < s.rounds - 3) v += 2.6;
          }
          if (v > 0) consider([OP.CARD, h, c, 0], v - hold);
        }
      }
    });
  }
  return best;
}

/** Play out the current player's whole turn. */
export function playTurn(s, limit = 12) {
  const i = s.turn, r = s.round;
  for (let k = 0; k < limit && !s.over && s.turn === i && s.round === r; k++) {
    if (!act(s, i, choose(s, i))) act(s, i, [OP.END, 0, 0, 0]);
  }
  if (!s.over && s.turn === i && s.round === r) act(s, i, [OP.END, 0, 0, 0]);
}

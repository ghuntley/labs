// Makes the other soloists on stage bow along with the score.
import { Bot } from './bot.js';
import { Engine } from './engine.js';

export const MATE_COLORS = ['#ffd45e', '#ff7aa8', '#6ae0ff', '#9dff8a'];

// Animate a puppet from the chart between t0 and t1.
export function follow(p, chart, cur, t, playing = true) {
  const ns = chart.notes;
  if (cur.i === undefined || (cur.i > 0 && ns[cur.i - 1] && ns[cur.i - 1].t > t + 0.5)) { cur.i = 0; }
  while (cur.i < ns.length && ns[cur.i].t <= t) {
    const n = ns[cur.i++], nx = ns[cur.i];
    if (!playing || t - n.t > 0.25) continue;
    if (n.kind === 'pizz') p.pluck(n.lane, n.p);
    else if (n.kind === 'slur') p.finger(n.lane, n.p);
    else {
      let d = n.len || Math.min(0.4, nx ? nx.t - n.t : 0.4), k = cur.i;
      while (!n.len && ns[k] && ns[k].kind === 'slur') { d = ns[k].t - n.t + 0.15; k++; }
      p.stroke(n.dir, d, n.lane, n.p, n.acc);
    }
    cur.vibUntil = n.vib ? n.t + n.len : 0;
  }
  p.vibOn = playing && t < (cur.vibUntil || 0);
}

// A computer bandmate with its own engine.
export function makeMate(chart, { name, look, skill, seed }) {
  const e = new Engine(chart, { auto: true, noFail: true, solo: false });
  const bot = new Bot(e, { skill, seed });
  return { name, look, e, bot, cur: {}, isBot: true, skill };
}

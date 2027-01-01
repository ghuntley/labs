// The shape of one night, drawn from a seed. Times are fractions of the watch.
import { rng } from './rng.js';
import { T } from './tuning.js';
import { makeCaller } from './voice.js';

export function planNight(seed, opts = {}) {
  const r = rng(seed);
  const ev = [];
  const at = (f, type, o = {}) => ev.push({ t: (f + r.range(-0.008, 0.008)) * T.nightSec, type, ...o });
  const caller = makeCaller(r, opts.kind);

  // Weather: a few squalls roll through.
  const squalls = [
    { t: r.range(0.1, 0.16), len: 0.09 },
    { t: r.range(0.36, 0.42), len: 0.08 },
    { t: r.range(0.7, 0.74), len: 0.13 },
  ].map(s => ({ t: s.t * T.nightSec, len: s.len * T.nightSec }));

  at(0.012, 'officerCall');
  at(0.07, 'raid', { n: 2, resolve: 0.45, teach: true, side: r.pick([-1, 1]) * 0.4 });
  at(0.15, 'barrage', { n: 4, gap: 3.2 });
  at(0.185, 'bleed');

  // Of the first two smells one is nothing and one is gas. Chance picks the order.
  const gasFirst = opts.gasFirst ?? r.chance(0.4);
  at(0.215, gasFirst ? 'gas' : 'whiff', { alarm: !gasFirst });
  at(0.315, gasFirst ? 'whiff' : 'gas', { alarm: gasFirst && r.chance(0.7) });
  at(0.27, 'shake', { who: 'pike' });
  at(0.30, 'raid', { n: 4, resolve: 1.0, side: r.range(-0.7, 0.7) });

  at(0.42, 'voice');
  at(0.52, 'bleed');
  at(0.6, 'barrage', { n: 5, gap: 2.6 });
  at(0.625, 'raid', { n: 3, resolve: 0.9, side: r.pick([-1, 1]) * 0.7 });
  at(0.57, 'shake', { who: 'finch' });
  at(0.665, r.chance(0.6) ? 'gas' : 'whiff', { alarm: true, late: true });
  at(0.72, 'bleed');
  at(0.745, 'barrage', { n: 5, gap: 2.2 });
  at(0.765, 'raid', { n: 6, resolve: 1.9, side: r.range(-0.5, 0.5), assault: true });
  at(0.815, 'raid', { n: 4, resolve: 1.2, side: r.pick([-1, 1]) * 0.8, assault: true });
  at(0.945, 'quiet');

  // Stray shells and far flares fill the gaps.
  for (let f = 0.05; f < 0.9; f += r.range(0.05, 0.09)) at(f, 'stray');
  ev.sort((a, b) => a.t - b.t);
  return { seed, ev, squalls, caller, wind: r.chance(0.5) ? 1 : -1 };
}

export function rainAt(plan, t) {
  const f = t / T.nightSec;
  let v = 0.62 + 0.1 * Math.sin(t * 0.05 + plan.seed % 7);
  for (const s of plan.squalls) {
    const a = (t - s.t) / s.len;
    if (a > -0.2 && a < 1.2) v += 0.38 * Math.min(1, Math.max(0, Math.min((a + 0.2) / 0.3, (1.2 - a) / 0.3)));
  }
  if (f > 0.88) v *= Math.max(0.12, 1 - (f - 0.88) / 0.1);
  return Math.min(1, v);
}

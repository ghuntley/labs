// An automated band manager for balance tests, attract mode and trailer staging.
import { T } from './tuning.js';
import { GENRES, RESEARCH, STUDIOS } from './data.js';
import { EVENTS } from './content.js';
import { bestSliders, comboFit } from './sim.js';

const PRIORITY = ['report', 'ep', 'promo', 'training', 'album', 'tour', 'multitrack', 'reverb', 'harmony', 'stereo', 'daw', 'acoustic', 'deals', 'fusion', 'video', 'sequel'];

export function chooseCombo(g, skill = 1) {
  let best = null, bv = -1e9;
  for (const gi of g.s.genres) for (const t of g.s.themes) {
    const known = g.knowsFit(gi, t) || skill >= 1;
    let v = known ? comboFit(gi, t) * 2 : 5 + g.r() * 2;
    v += GENRES[gi].taste[g.era] * 0.6 + (gi === g.activeTrend ? 1.5 : 0) + g.r() * (skill >= 1 ? 1.5 : 5);
    if (g.s.songs.slice(-T.staleWindow).some(x => x.g === gi && x.t === t)) v -= 2.5;
    if (g.s.lastCombo === `${gi},${t}`) v -= 6; else if (g.s.lastCombo.startsWith(gi + ',')) v -= 1.5;
    if (g.s.deal?.g === gi) v += 8;
    if (v > bv) { bv = v; best = [gi, t]; }
  }
  return best;
}
export function bestFormat(g) {
  return g.formats().filter(f => g.licence(f.i) <= g.s.cash * 0.3 + 1 || f.i === 0)
    .sort((a, b) => b.reach * b.pay * (0.5 + 0.5 * b.str) / b.cost ** 0.3 - a.reach * a.pay * (0.5 + 0.5 * a.str) / a.cost ** 0.3)[0]?.i ?? g.formats()[0].i;
}

export function botStep(g, skill = 1) {
  const s = g.s;
  if (s.retired) return;
  if (s.pending) {
    if (s.pending.kind === 'event') {
      const opts = EVENTS[s.pending.i].opts.map((o, k) => k).filter(k => g.canChoose(EVENTS[s.pending.i].opts[k]));
      g.choose(opts[Math.floor(g.r() * opts.length)]);
    } else if (s.pending.kind === 'debt') g.rescue();
    else g.dismiss();
    return;
  }
  if (!s.lab) {
    const list = g.researchList().filter(x => x.muse <= s.muse && x.cost <= s.cash * 0.4);
    const rank = x => x.kind === 'tech' ? (PRIORITY.includes(RESEARCH[x.i].id) ? PRIORITY.indexOf(RESEARCH[x.i].id) : RESEARCH[x.i].kind === 'gear' ? 16 : 30) : x.kind === 'genre' ? (s.genres.length < 7 ? 10 : 18) : (s.themes.length < 12 ? 8 : 22);
    list.sort((a, b) => rank(a) - rank(b));
    if (list.length) g.research(list[0].kind, list[0].i);
  }
  for (const sp of [...g.sparks]) if (sp.age > 0.6 && (skill >= 1 || sp.id % 2)) g.catchSpark(sp.id);
  if (g.flow >= 100) g.startFlow();
  if (s.job) {
    if (s.job.kind === 'rec') { if (s.job.wait) g.confirmStage(); if (s.job.ready) g.release(); }
    return;
  }
  if (!g.working.length) return;
  if (s.offer) { if (s.offer.min <= 75) g.acceptDeal(); else g.declineDeal(); }
  if (g.canMove().ok && s.cash > g.nextStudio.cost * 1.25) { g.move(); return; }
  if (s.crew.length < STUDIOS[s.tier].seats) {
    if (s.cands.length) { g.hire(0); return; }
    const q = s.cash > g.searchCost(1) * 6 ? 1 : 0;
    if (s.cash > g.searchCost(q) * 3 && g.search(q).ok) return;
  }
  const tired = s.crew.reduce((a, m) => a + m.en, 0) / s.crew.length;
  if (tired < 40) { g.rest(); return; }
  if (g.has('training') && s.crew.length > 1 && g.r() < 0.15) {
    const i = Math.floor(g.r() * s.crew.length), m = s.crew[i];
    if (s.cash > g.trainCost(m) * 8) g.train(i, Math.floor(g.r() * 3));
  }
  if (g.has('tour') && g.tourValue().pay > g.tourCost * 2 && s.cash > g.tourCost * 2 && g.r() < 0.3 && g.startTour().ok) return;

  const f = bestFormat(g);
  let size = 0;
  for (const z of [2, 1]) if (g.sizeOk(z).ok && s.cash > g.costOf({ f, size: z }) * 2.2) { size = z; break; }
  const [gi, t] = chooseCombo(g, skill);
  const owned = s.tech.filter(i => RESEARCH[i].kind === 'gear');
  const gear = [];
  for (const i of owned.slice(-8)) if (g.costOf({ f, size, gear: [...gear, i] }) < s.cash * 0.5) gear.push(i);
  if (g.costOf({ f, size, gear }) > s.cash) { g.startGig(s.gigs.length > 1 && skill >= 1 ? 1 : 0); return; }
  if (g.promoOk(0) && s.hype < 30) for (const k of [2, 1, 0]) if (g.promoOk(k) && s.cash > g.promoCost(k) * 6) { g.promo(k); break; }
  const ideal = bestSliders(gi);
  const sl = ideal.map((v, a) => (skill >= 1 || g.knowsArea(gi, a) ? v : T.sliderDefault));
  g.startRelease({ g: gi, t, f, size, gear, sl });
}

export function autoplay(g, ticks, skill = 1, each) {
  const end = g.s.tick + ticks;
  const dt = T.tickSec / T.pulsesPerTick;
  let guard = ticks * T.pulsesPerTick * 3 + 100;
  while (g.s.tick < end && !g.s.retired && guard-- > 0) {
    botStep(g, skill); g.feel(dt); g.pulse();
    if (each) each(g);
    g.events.length = 0;
  }
  return g;
}

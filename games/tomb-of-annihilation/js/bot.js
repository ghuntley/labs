// An autopilot for tests, attract mode and the trailer.
import { spotsAt, WILD, SHRINES, TOMB, legDays, talkFor, inCity } from './rules.js';
import { SITES } from '../story/index.js';
import { PARTY } from './data.js';

const leads = (body, f) => (body || []).some(n => f(n) || leads(n.ok, f) || leads(n.no, f) || (n.c || []).some(c => f(c) || leads(c.ok, f) || leads(c.no, f)));

export function pickChoice(talk, r) {
  const opts = talk.now.opts.filter(o => !o.poor);
  if (r) return r.pick(opts).i;
  const score = o => {
    const c = o.c; let s = 0;
    if (c.leave) s -= 10;
    if (leads([c], n => n.end === 1)) s -= 5;
    if (/cruel/.test(c.fx || '')) s -= 3;
    if (c.heart) s += 4;
    if (/guide:|romance:|god:/.test(c.fx || '')) s += 5;
    if (o.check) s += o.check.odds * 2 - 1;
    if (c.cost) s -= 0.5;
    return s - o.i * 0.1;
  };
  return opts.reduce((a, b) => (score(b) > score(a) ? b : a)).i;
}

// What to do next while exploring: { spot } or { travel } or { shrine }.
export function nextMove(S, site, tried = new Set()) {
  const open = spotsAt(S, site).filter(sp => sp.look !== 'exit' && !tried.has(site.id + '.' + sp.id));
  const fresh = open.filter(sp => !sp.again);
  if (site.id === 'harbor' && !S.guide && !S.stats.miles) return { spot: site.spots.find(s => s.id === 'to_market') };
  if (site.id === 'market' && !S.guide) { const g = fresh.find(sp => sp.id === 'azaka'); if (g) return { spot: g }; }
  const main = fresh.find(sp => sp.main);
  if (site.id === 'omu') {
    if (main) return { spot: main };
    if (S.cubes.length >= 9) return { spot: site.spots.find(s => s.id === 'obelisk') };
    const side = fresh.find(sp => sp.id !== 'amph'); if (side) return { spot: side };
    return { shrine: SHRINES.find(k => !S.cubes.includes(SITES[k].god)) };
  }
  if (TOMB.includes(site.id) || SITES[site.id].god || site.id === 'fane') {
    const side = fresh.find(sp => !sp.main);
    if (side) return { spot: side };
    if (main) return { spot: main };
    return SITES[site.id].god ? { travel: 'omu' } : null;
  }
  const pick = main || fresh[0];
  if (pick && !(inCity(site.id) && tried.size > 8)) return { spot: pick };
  const sage = ['orolunga', 'kirsabal', 'nangalore'].find(k => S.known[k] && !S.seen[k] && SITES[k].lvl <= S.lvl + 1);
  if (sage && S.day < 40) return { travel: sage };
  if (S.known.omu && (S.lvl >= 5 || S.day > 30)) return { travel: 'omu' };
  const left = WILD.filter(k => S.known[k] && !S.seen[k] && k !== 'omu' && SITES[k].lvl <= S.lvl + 1).sort((a, b) => legDays(S, a) - legDays(S, b));
  if (left[0]) return { travel: left[0] };
  if (S.known.omu) return { travel: 'omu' };
  return inCity(site.id) ? { travel: 'righteous' } : { travel: 'harbor' };
}
export const campPick = S => PARTY.map(c => [c, talkFor(S, c)]).find(p => p[1]);

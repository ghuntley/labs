// Plays the campaign without a screen.
import { load, CHAPTERS } from '../../games/tomb-of-annihilation/story/index.js';
import * as R from '../../games/tomb-of-annihilation/js/rules.js';
import { Battle } from '../../games/tomb-of-annihilation/js/battle.js';
import { Game } from '../../games/tomb-of-annihilation/js/game.js';
import { pickChoice, nextMove, campPick } from '../../games/tomb-of-annihilation/js/bot.js';

export const BOOK = {};
for (const c of CHAPTERS) for (const s of (await load[c.id]()).default.sites) BOOK[s.id] = s;
export const spot = (site, id) => BOOK[site].spots.find(s => s.id === id);

export function converse(S, site, sp, o = {}) {
  const t = new R.Talk(S, BOOK[site], sp, o);
  for (let i = 0; i < 500; i++) {
    const n = t.step();
    if (n.k === 'end') return t;
    if (n.k === 'choice') t.choose(pickChoice(t, o.r));
    else if (n.k === 'fight') {
      if (o.fights) o.fights.push(n.foes);
      if (o.real) { let b; for (let k = 0; k < 6; k++) { b = new Battle(S, n.foes, { lvl: R.fightLevel(S, site), losses: k, seed: S.rolls * 13 + k + 1 }); b.run(); b.settle(); if (b.over === 'won') break; } if (b.over !== 'won') throw new Error('unwinnable ' + n.foes); }
      t.resolve(true);
    } else if (n.k === 'play') t.resolve(o.r ? o.r() < 0.6 : true);
    else if (n.k === 'ui') { if (n.id === 'eve') converse(S, 'camp', spot('camp', 'eve'), { loose: true }); if (n.id === 'credits') S.credits = 1; t.resolve(); }
    else if (n.k === 'vfx') t.resolve();
  }
  throw new Error('endless talk ' + site + '.' + sp.id);
}

export function campaign(S, o = {}) {
  const tried = new Set(), path = [];
  const enter = id => {
    if (R.robbed(S, id)) { converse(S, 'wilds', spot('wilds', 'robbed'), { loose: true }); return; }
    R.arrive(S, id); path.push(`${id}@${S.lvl}/d${S.day}`);
    const e = spot(id, 'enter');
    if (e && !R.spotDone(S, id, 'enter')) { const t = converse(S, id, e, o); if (t.result.go) enter(t.result.go); }
  };
  enter(S.site);
  for (let i = 0; i < 600 && !S.credits; i++) {
    const m = nextMove(S, BOOK[S.site], tried);
    if (!m) throw new Error('stuck at ' + S.site);
    if (m.spot) { tried.add(S.site + '.' + m.spot.id); const t = converse(S, S.site, m.spot, o); if (t.result.go) enter(t.result.go); continue; }
    if (m.shrine) { enter(m.shrine); continue; }
    if (R.canTravel(S.site) && R.canTravel(m.travel)) {
      if (S.sup < 4) R.forage(S);
      R.rest(S); const c = campPick(S);
      if (c) { converse(S, 'camp', spot('camp', c[1]), { ...o, loose: true }); R.talked(S, c[0], c[1]); }
      const p = R.pairScene(S); if (p) converse(S, 'camp', spot('camp', p), { loose: true });
      const j = R.travel(S, m.travel);
      if (j.enc) converse(S, 'wilds', spot('wilds', j.enc), { ...o, loose: true });
    }
    enter(m.travel);
  }
  return path;
}

export const walk = (b, f) => { for (const n of b || []) { f(n); walk(n.ok, f); walk(n.no, f); for (const c of n.c || []) { f(c); walk(c.ok, f); walk(c.no, f); } } };

// A Game with a host that answers at once.
export function host(S, o = {}) {
  const g = new Game(S, o), seen = [], count = {};
  g.wilds = BOOK.wilds; g.bonds = BOOK.camp; g.seen = seen; g.count = count; g.log = [];
  g.pump = () => {
    while (g.events.length) for (const e of g.events.splice(0)) {
      count[e.type] = (count[e.type] || 0) + 1; if (o.keep) g.log.push(e);
      if (e.type === 'go') { const s = BOOK[e.req.id], L = g.prepare(e.req, s); if (e.req.course) g.enterCourse(e.req, L); else { g.enter(e.req, s, L); seen.push(e.req.enc || e.req.id); } }
      else if (e.type === 'restore') e.then();
      o.on?.(e, g);
    }
    return g;
  };
  g.run = (sec, inp, dt = 1 / 60) => { for (let i = 0; i < Math.round(sec / dt); i++) { g.step(dt, inp); g.pump(); } return g; };
  g.until = (f, max = 60) => { for (let i = 0; i < max * 60; i++) { g.pump(); if (f(g)) return g; g.step(1 / 60); } throw new Error(`timed out in ${g.mode} at ${g.S.site}`); };
  g.loose = body => { g.converse(g.site, { id: 'test', body }, { loose: true }); return g.pump(); };
  g.start(); return g.pump();
}

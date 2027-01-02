// The Main Series as Gurgeh played it. Each chapter is a run of scenes, lesser
// games and great boards. Scripted turns of fortune live in `setup` and `on`.
import * as E from '../core/engine.js';
import { K, KINDS, C, CARDS, FOREST, WALL, WATER, FIRE_E } from '../core/data.js';

export const PEOPLE = {
  narr: { name: 'Narrator', color: '#d8c9a3' },
  gurgeh: { name: 'Gurgeh', color: '#2fb7c9', full: 'Jernau Morat Gurgeh' },
  ship: { name: 'Limiting Factor', color: '#9fc4ff' },
  flere: { name: 'Flere-Imsaho', color: '#c5e05a' },
  nicosar: { name: 'Nicosar', color: '#e8e4d8', full: 'Emperor-Regent Nicosar' },
  hamin: { name: 'Hamin', color: '#c9a27a' },
  bermoiya: { name: 'Bermoiya', color: '#b8c4d6', full: 'Lo Prinest Bermoiya' },
  tounse: { name: 'Tounse', color: '#e8b23a', full: 'Lin Goforiev Tounse' },
  ram: { name: 'Ram', color: '#e0703e', full: 'Lo Wescekibold Ram' },
  krowo: { name: 'Krowo', color: '#d060c0', full: 'Lo Tenyos Krowo' },
  yomonul: { name: 'Yomonul', color: '#8fa3b8', full: 'Star Marshal Yomonul' },
  traff: { name: 'Traff', color: '#ef5a4a', full: 'Colonel Lo Frag Traff' },
  trinev: { name: 'Trinev', color: '#a8d8b0' },
  pequil: { name: 'Pequil', color: '#e0c080' },
  adj: { name: 'Adjudicator', color: '#c8b8e8' },
  admiral: { name: 'Admiral', color: '#6f9cf0' },
  za: { name: 'Za', color: '#f0a060' },
};
const PR = { dominion: 0, concord: 1, order: 2, flux: 3, cunning: 4, growth: 5 };

// ------------------------------------------------------------ helpers for scripted positions
const H = E.hooks;
function give(s, o, c) { if (E.holdable(s, c)) s.own[c] = o; }
// Hand out all land by nearest home; `bias[i]` shrinks or swells a share.
function partition(s, bias = [], only) {
  const g = E.geo(s);
  for (let c = 0; c < g.n; c++) {
    if (only && !only(c)) continue;
    let b = -1, bd = 1e9;
    s.homes.forEach((h, i) => { const d = g.d(h, c) - (bias[i] || 0); if (d < bd) { bd = d; b = i; } });
    give(s, b, c);
  }
}
function clearArmy(s, o) { s.pcs = s.pcs.filter(p => p.o !== o); s.pl[o].res = []; }
function put(s, o, k, near, extra) {
  const g = E.geo(s), kk = K[k];
  const cells = g.within(near, 4).filter(c => !E.at(s, c) && E.canStand(s, KINDS[kk], c)).sort((a, b) => g.d(a, near) - g.d(b, near) || a - b);
  if (!cells.length) return null;
  const p = E.addPiece(s, o, kk, cells[0], extra); H.face(s, p); return p;
}
function army(s, o, list, near = s.homes[o], hurtBy = 0) { return list.map(k => { const p = put(s, o, k, near); if (p && hurtBy) p.m = Math.max(2, p.m - hurtBy); return p; }).filter(Boolean); }
// A cell `f` of the way from a to b.
function between(s, a, b, f) {
  const g = E.geo(s), x = g.x(a) + (g.x(b) - g.x(a)) * f, y = g.y(a) + (g.y(b) - g.y(a)) * f;
  let best = a, bd = 1e9; for (let c = 0; c < g.n; c++) { const d = (g.x(c) - x) ** 2 + (g.y(c) - y) ** 2; if (d < bd) { bd = d; best = c; } } return best;
}
function advance(s, o, toward, f) { // redeploy an army part of the way toward a cell
  const list = s.pcs.filter(p => p.o === o);
  const mid = between(s, s.homes[o], toward, f);
  for (const p of list) {
    if (KINDS[p.k].premise || KINDS[p.k].source) continue;
    const c = H.freeNear(s, p, mid, 3); if (c >= 0) { p.c = c; give(s, o, c); }
  }
  for (const p of list) H.face(s, p);
}
const hand = (s, o, ids) => { s.pl[o].hand = ids.map(i => C[i]); };
const seatOf = (s, who) => s.pl.findIndex(p => p.who === who);
const hateAll = (s, target, v, except = []) => s.pl.forEach((p, i) => { if (p.ai && i !== target && !except.includes(i)) p.ai = { ...p.ai, hate: { ...(p.ai.hate || {}), [target]: v } }; });
const setAI = (s, i, o) => { if (s.pl[i] && s.pl[i].ai) s.pl[i].ai = { ...s.pl[i].ai, ...o }; };
function ring(s, o, r = 2) { const g = E.geo(s); for (const c of g.within(s.homes[o], r)) { if (g.d(c, s.homes[o]) === r && !s.crux[c] && s.ter[c] !== WATER) s.ter[c] = WALL; give(s, o, c); } }
function reface(s) { for (const p of s.pcs) H.face(s, p); }
const lead = (s, o = 0) => { const sc = E.scores(s); return sc[o] - Math.max(...sc.filter((_, i) => i !== o)); };

// ------------------------------------------------------------ casts
const filler = (names, lv, o = {}) => names.map((name, i) => ({ name, pr: [PR.order, PR.flux, PR.dominion, PR.growth, PR.cunning][i % 5], ...o, ai: { lv, st: ['even', 'wary', 'rash', 'even', 'wily'][i % 5], ...(o.ai || {}) } }));
const CLERKS = ['Oskil Varren', 'Tem Adascur', 'Lo Hessin Imre', 'Pellan Dovrey', 'Isheth Marr', 'Corvan Yel', 'Lo Sabeth Unn', 'Drevin Osk'];
const foe = (who, pr, lv, st, o = {}) => ({ who, name: PEOPLE[who].name, pr: PR[pr], ...o, ai: { lv, st, ...(o.ai || {}) } });
const tounse = (lv, o = {}) => foe('tounse', 'order', lv, 'rash', { ...o, ai: { nopact: 1, ...(o.ai || {}) } });

// ------------------------------------------------------------ chapters
// goal: {k:'win'} | {k:'top', n} | {k:'near', by} (finish no further than `by` behind) | {k:'both', who} (win, with `who` second)
export const CHAPTERS = [
  {
    id: 'ten', title: 'The Ten', sub: 'First round · Groasnachek', venue: 'hall',
    blurb: 'Nine opponents, one ambitious priest, and a deficit no one has ever overcome.',
    steps: [
      { say: 'arrival.intro', venue: 'palace' }, { say: 'arrival.trinev', venue: 'palace' },
      { say: 'ten.intro' }, { say: 'ten.cards' },
      { lesser: ['cards', 'precedence'], vs: 'tounse', lv: 1 },
      { say: 'ten.origin' }, { say: 'ten.night' }, { say: 'ten.comeback' },
      {
        id: 'ten1', board: 0, rounds: 8, seed: 21, goal: { k: 'win' }, title: 'The record comeback',
        brief: 'You are penned into a corner with your best cards in hand. Bait the priest onto your traps, then break the alliance.',
        me: { orders: 4, edge: 1 }, foes: [tounse(1, { ai: { hate: { 0: 3 }, st: 'rash' } }), ...filler(CLERKS, 0, { ai: { hate: { 0: 1.3 }, nopact: 1 } })],
        flags: { nopact: 1 }, carry: 0.5,
        setup(s) {
          const g = E.geo(s);
          partition(s, [-2.5, 1.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]);
          clearArmy(s, 0);
          army(s, 0, ['premise', 'breaker', 'breaker', 'lancer', 'lancer', 'troop', 'troop', 'snare', 'host', 'watcher']);
          const out = between(s, s.homes[0], g.at(0, 0), 0.9);
          army(s, 0, ['ghost', 'lancer'], out);
          hand(s, 0, ['ruin', 'turn', 'dismay', 'blind', 'sap', 'march', 'feint']);
          for (let i = 1; i < 10; i++) {
            s.pl[i].pts = i === 1 ? 900 : 500 + ((i * 137) % 300);
            s.pl[i].res = [];
            const mine = s.pcs.filter(p => p.o === i);
            if (i > 1) { s.pcs = s.pcs.filter(p => !(p.o === i && (p.k === K.breaker || p.k === K.seed))); for (const p of mine) p.m = Math.max(2, p.m - 2); s.pl[i].hand = s.pl[i].hand.slice(0, 1); }
          }
          army(s, 1, ['troop', 'troop', 'lancer']);
          advance(s, 1, s.homes[0], 0.45);
          for (const p of s.pcs) if (p.o === 1 && !KINDS[p.k].premise) p.m = Math.max(3, p.m - 1);
          reface(s);
        },
        on: [
          { when: (s, ev) => ev.some(e => e.t === 'trap' && e.o === 0), say: 'ten.sprung', run(s) { hateAll(s, 0, 0.5); setAI(s, 1, { hate: { 0: 1.5 } }); for (let i = 2; i < 10; i++) s.pl[i].grudge[1] += 6; } },
          { round: 4, run(s) { hateAll(s, 0, 0.6, [1]); } },
        ],
      },
      { say: 'ten.originwon' }, { say: 'ten.form#0-1' },
      {
        id: 'ten2', board: 1, rounds: 7, seed: 22, goal: { k: 'win' }, title: 'The enclave',
        brief: 'Hold your walled enclave while the others spend themselves against it. On the fourth round their alliance will tire.',
        me: { orders: 4, edge: 1 }, foes: [tounse(1, { ai: { hate: { 0: 2 } } }), ...filler(CLERKS, 0, { ai: { hate: { 0: 1.8 }, nopact: 1 } })],
        flags: { nopact: 1 },
        setup(s) {
          ring(s, 0, 2); army(s, 0, ['bastion', 'source', 'breaker', 'troop']);
          s.pl[0].pts += 600;
          for (let i = 2; i < 10; i++) { s.pcs = s.pcs.filter(p => !(p.o === i && (p.k === K.breaker || p.k === K.snare))); s.pl[i].res = []; }
          for (const i of [1, 2, 9, 8]) advance(s, i, s.homes[0], 0.5);
          reface(s);
        },
        on: [{ round: 4, say: 'ten.form#2', run(s) { hateAll(s, 0, 0.5); for (let i = 2; i < 10; i++) setAI(s, i, { nopact: 0 }); } }],
      },
      { say: 'ten.formwon' }, { say: 'ten.becoming#0-1' },
      {
        id: 'ten3', board: 2, rounds: 7, seed: 23, goal: { k: 'both', who: 'tounse' }, title: 'Second place for the priest',
        brief: 'Win the board, but leave Tounse in second place. If he is crushed, the others will unite against you.',
        me: { orders: 4, edge: 1 }, foes: [tounse(1, { pts: 600, keep: 1, ai: { hate: { 0: 0.4 }, halt: 2, st: 'even' } }), ...filler(CLERKS, 0, { ai: { hate: { 0: 0.8, 1: 0.5 }, halt: 1, nopact: 1 } })],
        setup(s) {
          partition(s, [3, 1]);
          army(s, 0, ['leviathan', 'kite', 'breaker', 'troop']);
          advance(s, 0, E.geo(s).at(0, 0), 0.5);
          for (let i = 2; i < 10; i++) { s.pcs = s.pcs.filter(p => !(p.o === i && (p.k === K.breaker || p.k === K.lancer))); s.pl[i].res = []; s.pl[i].pts = 100; }
          army(s, 1, ['breaker', 'troop']);
          reface(s);
        },
        on: [
          { when: s => { const sc = E.scores(s); return s.pl[1].out || E.count(s, 1) <= 3 || (s.round > 3 && sc[1] < Math.max(...sc.slice(2)) - 150); }, say: 'ten.becoming#2', run(s) { hateAll(s, 0, 3, [1]); for (let i = 2; i < 10; i++) setAI(s, i, { halt: 0, st: 'rash' }); } },
          { when: s => s.round >= 4 && E.ranking(s)[0] === 0 && E.ranking(s)[1] === 1, note: 'Tounse holds second. Offer to end the game as it stands, under Pacts and terms.' },
        ],
      },
      { say: 'ten.won' },
    ],
  },
  {
    id: 'ram', title: 'The Director', sub: 'Second round · The park marquee', venue: 'marquee',
    blurb: 'A single opponent of the fifth level, set on testing how long you can last.',
    steps: [
      { say: 'ram.intro' },
      { lesser: ['dice', 'circle', 'elements'], vs: 'ram', lv: 1 },
      { say: 'ram.origin' },
      {
        id: 'ram1', board: 0, rounds: 9, seed: 31, goal: { k: 'win' }, title: 'From behind',
        brief: 'Ram has seized the centre. Take it back.',
        me: { extra: ['muster'] }, foes: [foe('ram', 'order', 1, 'even', { pts: 200 })],
        setup(s) { const g = E.geo(s); partition(s, [0, 0], c => g.d(c, s.homes[1]) <= 4); give(s, 1, g.at(0, 0)); put(s, 1, 'troop', g.at(0, 0)); put(s, 0, 'lancer', s.homes[0]); reface(s); },
      },
      { say: 'ram.form' },
      { id: 'ram2', board: 1, rounds: 8, seed: 32, goal: { k: 'near', by: 500 }, title: 'A knife\'s edge', brief: 'Stay within 500 points of Ram on the Board of Form, or beat him outright.', me: {}, foes: [foe('ram', 'order', 2, 'wary', { pts: 400 })] },
      { say: 'ram.becoming' },
      {
        id: 'ram3', board: 2, rounds: 9, seed: 33, goal: { k: 'win' }, title: 'Close the pincer',
        brief: 'Your power-sources feed the crux-points and ghosts wait in the forests. Finish the match.',
        me: {}, foes: [foe('ram', 'order', 2, 'even')],
        setup(s) {
          const g = E.geo(s);
          const woods = [...Array(g.n).keys()].filter(c => s.ter[c] === FOREST && g.d(c, s.homes[1]) >= 4 && g.d(c, s.homes[1]) <= 6 && !E.at(s, c));
          for (const c of [woods[0]]) if (c !== undefined && !E.at(s, c)) E.addPiece(s, 0, K.ghost, c);
        },
      },
      { say: 'ram.won' },
    ],
  },
  {
    id: 'services', title: 'Fleet and Army', sub: 'Third round · The entertainment complex', venue: 'complex',
    blurb: 'Admirals, a colonel and an old enemy. Let their rivalries do your work.',
    steps: [
      { say: 'services.intro' },
      { lesser: ['nursery', 'precedence'], vs: 'tounse', lv: 1 },
      { say: 'services.rant' }, { say: 'services.board' },
      {
        id: 'srv1', board: 0, rounds: 8, seed: 41, goal: { k: 'win' }, title: 'Inter-service rivalry',
        brief: 'The Fleet officers and the Colonel despise each other. Guard your lead from the lesser games and let them fight.',
        me: { orders: 3, adv: 2 }, carry: 1.5,
        foes: [
          foe('admiral', 'order', 1, 'even', { name: 'Vice-Admiral', ai: { hate: { 2: 3, 3: 0.3, 5: 0.3 } } }),
          { name: 'Army Colonel', pr: PR.dominion, ai: { lv: 1, st: 'rash', hate: { 1: 3, 3: 2.5, 5: 2.5 } } },
          { name: 'Commodore', pr: PR.flux, ai: { lv: 0, st: 'even', hate: { 2: 3, 1: 0.3, 5: 0.3 } } },
          tounse(0, { ai: { hate: { 0: 2.5 } }, adv: -2 }),
          { name: 'Rear Admiral', pr: PR.order, ai: { lv: 0, st: 'wary', hate: { 2: 3, 1: 0.3, 3: 0.3 } } },
          ...filler(['Judge Embrin', 'Under-Secretary Tal', 'Provost Isken Roe', 'Comptroller Vey'], 0, { ai: { st: 'wary' } }),
        ],
        setup(s) { army(s, 0, ['breaker', 'source']); s.pl[0].pts += 500; s.pl[0].edge += 1; army(s, 2, ['breaker', 'lancer', 'troop']); advance(s, 2, s.homes[1], 0.4); reface(s); },
      },
      { say: 'services.won' },
    ],
  },
  {
    id: 'judge', title: 'The Wager', sub: 'Fourth round · By the shuttleport', venue: 'conference',
    blurb: 'A judge of the Supreme Court stakes everything on a single board.',
    steps: [
      { say: 'judge.intro' },
      { lesser: ['cards', 'circle'], vs: 'bermoiya', lv: 2 },
      { say: 'judge.wager' }, { say: 'judge.behind' }, { say: 'judge.turn' },
      {
        id: 'judge1', board: 0, rounds: 9, seed: 51, goal: { k: 'win' }, title: 'One board, one wager',
        brief: 'The judge holds the field and has brought element cards forward from the last board. Draw him out, then strike.',
        me: {}, foes: [foe('bermoiya', 'cunning', 1, 'wily', { pts: 500, extra: ['e-water', 'e-earth'] })],
        setup(s) {
          const g = E.geo(s);
          partition(s, [-1.5, 1.5], c => g.d(c, s.homes[1]) <= 7 || g.d(c, s.homes[0]) <= 3);
          advance(s, 1, s.homes[0], 0.35);
          for (const p of s.pcs) if (p.o === 1 && p.k === K.watcher) p.dis = 1;
          army(s, 0, ['breaker', 'ghost', 'lancer']);
          s.pl[0].hand.push(C.feint, C.march);
          reface(s);
        },
        on: [{ when: s => (s.round >= 3 && lead(s) > -300) || s.round >= 5, say: 'judge.strike', run(s) { s.pl[0].orders += 1; if (s.cur === 0) s.ord += 1; for (const p of s.pcs) if (p.o === 1) p.m = Math.max(1, p.m - 2); } }],
      },
      { say: 'judge.won' }, { say: 'judge.island', venue: 'palace' },
    ],
  },
  {
    id: 'pact', title: 'Five Against Five', sub: 'Fifth round · Castle Klaff, Echronedal', venue: 'castle',
    blurb: 'A sworn alliance on the Fire Planet, and the scramble that follows it.',
    steps: [
      { say: 'pact.intro' }, { say: 'pact.council' },
      { lesser: ['dice', 'elements'], vs: 'admiral', lv: 2 },
      { say: 'pact.origin' },
      {
        id: 'pact1', board: 0, rounds: 8, seed: 61, goal: { k: 'top', n: 3 }, title: 'The letter of the oath', sides: true,
        brief: 'Fight beside your four allies until the other side yields. Then the pact ends. Finish in the top three.',
        me: { orders: 3, team: 0 },
        foes: [
          foe('admiral', 'order', 1, 'even', { team: 0, ai: { nopact: 1 } }),
          { name: 'Second Admiral', pr: PR.order, team: 0, ai: { lv: 1, st: 'even', nopact: 1 } },
          { name: 'Star General', pr: PR.dominion, team: 0, ai: { lv: 1, st: 'rash', nopact: 1 } },
          { name: 'Imperial Minister', pr: PR.cunning, team: 0, ai: { lv: 1, st: 'wily', nopact: 1 } },
          ...filler(['Archbishop Senn', 'Marshal Ophrey', 'Chancellor Idre', 'Justicar Moll', 'Lo Gethrin Asq'], 0, { team: 1, adv: -2, ai: { nopact: 1 } }),
        ],
        flags: { sides: 1, nopact: 1 },
        setup(s) {
          for (let i = 5; i < 10; i++) { for (const p of s.pcs) if (p.o === i) p.m = Math.max(2, p.m - 2); advance(s, i, E.geo(s).at(0, 0), 0.5); }
          for (let i = 0; i < 5; i++) { army(s, i, ['breaker']); advance(s, i, E.geo(s).at(0, 0), 0.4); }
          reface(s);
        },
        on: [
          { when: s => s.round >= 4 || E.alive(s).filter(i => i >= 5).length <= 2 || E.count(s, 5) + E.count(s, 6) + E.count(s, 7) + E.count(s, 8) + E.count(s, 9) < 12, say: 'pact.broken', run(s, ev) {
            for (let i = 5; i < 10; i++) if (!s.pl[i].out) { H.eliminate(s, i, ev, 'quit'); s.pl[i].pts = Math.min(s.pl[i].pts, 300); }
            s.pacts = [{ a: 1, b: 2, until: 99, sworn: 1 }];
            ev.push({ t: 'dissolve' });
            // allies have quietly taken the better ground
            const g = E.geo(s);
            for (let c = 0; c < g.n; c++) if (s.own[c] < 0 && !E.at(s, c)) { let b = 1; for (let i = 2; i < 5; i++) if (g.d(c, s.homes[i]) < g.d(c, s.homes[b])) b = i; if (g.d(c, s.homes[b]) <= 5) give(s, b, c); }
            for (let i = 1; i < 5; i++) { s.pl[i].pts += 200; setAI(s, i, { hate: { 0: 0.5 } }); }
            E.settle(s, ev);
          } },
        ],
      },
      { say: 'pact.form' }, { say: 'pact.becoming' },
      {
        id: 'pact2', board: 2, rounds: 8, seed: 62, goal: { k: 'top', n: 2 }, title: 'A single point',
        brief: 'One admiral is far ahead. Beat the other to the Qualifier\'s place: finish first or second.',
        me: { orders: 4, pts: 1500, extra: ['e-life', 'e-water'] }, carry: 0.5,
        foes: [
          foe('admiral', 'order', 2, 'even', { pts: 2700, adv: 2 }),
          { name: 'Second Admiral', pr: PR.flux, pts: 1700, adv: -1, ai: { lv: 1, st: 'even' } },
          { name: 'Star General', pr: PR.dominion, pts: 1300, ai: { lv: 1, st: 'rash' } },
          { name: 'Imperial Minister', pr: PR.cunning, pts: 1200, ai: { lv: 1, st: 'wily' } },
          ...filler(['Archbishop Senn', 'Marshal Ophrey'], 0).map(f => ({ ...f, pts: 900 })),
        ],
        setup(s) { army(s, 0, ['kite', 'breaker', 'leviathan']); },
      },
      { say: 'pact.won' },
    ],
  },
  {
    id: 'krowo', title: 'The Spymaster', sub: 'Sixth round · Castle Klaff', venue: 'castle',
    blurb: 'The chief of Naval Intelligence knows more about your home than he should.',
    steps: [
      { say: 'krowo.intro' },
      { lesser: ['nursery', 'cards'], vs: 'krowo', lv: 2 },
      { say: 'krowo.origin' },
      { id: 'krowo1', board: 0, rounds: 8, seed: 71, goal: { k: 'win' }, title: 'Flamboyance', brief: 'Krowo plays brilliantly and wildly by turns. Punish the errors.', me: { extra: ['ruin', 'dismay'] }, foes: [foe('krowo', 'flux', 1, 'wild')] },
      { say: 'krowo.form' },
      { id: 'krowo2', board: 1, rounds: 8, seed: 72, goal: { k: 'win' }, title: 'Killing grounds', brief: 'Take him apart. Traps, diversions, no respite.', me: { extra: ['turn', 'sap', 'feint'] }, foes: [foe('krowo', 'flux', 1, 'wild', { adv: -1 })] },
      { say: 'krowo.won' },
    ],
  },
  {
    id: 'three', title: 'A Private War', sub: 'Seventh round · Castle Klaff', venue: 'castle',
    blurb: 'Two soldiers who hate each other far more than they fear you.',
    steps: [
      { say: 'three.intro' },
      { lesser: ['precedence', 'dice'], vs: 'traff', lv: 2 },
      {
        id: 'three1', board: 0, rounds: 8, seed: 81, goal: { k: 'win' }, title: 'Old guard, new blood',
        brief: 'Yomonul and Traff are bent on destroying each other. Gather what they neglect.',
        me: {}, flags: { nopact: 1 },
        foes: [foe('yomonul', 'order', 2, 'wary', { ai: { hate: { 0: 0.15, 2: 4 } } }), foe('traff', 'dominion', 2, 'rash', { ai: { hate: { 0: 0.15, 1: 4 } } })],
        setup(s) { advance(s, 1, s.homes[2], 0.3); advance(s, 2, s.homes[1], 0.3); put(s, 0, 'troop', s.homes[0]); put(s, 0, 'source', s.homes[0]); reface(s); },
        on: [{ round: 3, say: 'three.origin' }],
      },
      { say: 'three.hamin' }, { say: 'three.becoming' },
      {
        id: 'three2', board: 2, rounds: 8, seed: 82, goal: { k: 'win' }, title: 'From the strongholds',
        brief: 'Wait in your strongholds while the soldiers exhaust each other, then settle the board.',
        me: { pts: 600 }, flags: { nopact: 1 },
        foes: [foe('yomonul', 'order', 2, 'wary', { pts: 200, ai: { hate: { 0: 0.4, 2: 3 } } }), foe('traff', 'dominion', 2, 'rash', { pts: 300, ai: { hate: { 0: 0.4, 1: 3 } } })],
        setup(s) { ring(s, 0, 2); advance(s, 1, s.homes[2], 0.35); advance(s, 2, s.homes[1], 0.4); reface(s); },
        on: [{ round: 3, say: 'three.ruse', run(s) { setAI(s, 2, { hate: { 0: 0.9, 1: 2 }, st: 'wary' }); for (const p of s.pcs) if (p.o === 2) p.m = Math.max(1, p.m - 1); } }],
      },
      { say: 'three.won' },
    ],
  },
  {
    id: 'emperor', title: 'The Emperor', sub: 'The final · The prow-hall of Castle Klaff', venue: 'prow',
    blurb: 'Nicosar plays as the Empire. You have been playing as the Culture all along.',
    steps: [
      { say: 'emperor.intro' },
      { lesser: ['elements', 'circle', 'cards'], vs: 'nicosar', lv: 3 },
      { say: 'emperor.origin' },
      { id: 'emp1', board: 0, rounds: 8, seed: 91, goal: { k: 'near', by: 1200 }, title: 'Slow water', brief: 'The Emperor arrives with every advantage. Survive: finish no more than 1,200 behind.', me: { adv: 1 }, foes: [foe('nicosar', 'dominion', 3, 'emperor', { adv: 1 })] },
      { say: 'emperor.form' },
      {
        id: 'emp2', board: 1, rounds: 9, seed: 92, goal: { k: 'near', by: 1000 }, title: 'Empire and Culture',
        brief: 'Nicosar\'s side is built as an empire. Hold the margin within 1,000 points.',
        me: { extra: ['scorch', 'rally'] }, foes: [foe('nicosar', 'dominion', 3, 'emperor', { pts: 200 })],
        setup(s) { const g = E.geo(s); partition(s, [-1, 1], c => g.d(c, s.homes[1]) <= 6); ring(s, 1, 2); advance(s, 1, s.homes[0], 0.3); reface(s); },
        on: [{ round: 3, say: 'emperor.reveal', run(s, ev) {
          s.pl[0].hand.push(C.scorch, C.muster); s.pl[0].hand = s.pl[0].hand.slice(-7);
          for (const k of ['host', 'breaker', 'lancer']) { const p = put(s, 0, k, s.homes[0]); if (p) ev.push({ t: 'add', id: p.id, c: p.c, o: 0 }); }
        } }],
      },
      { say: 'emperor.becoming#0' },
      {
        id: 'emp3', board: 2, rounds: 10, seed: 93, goal: { k: 'win' }, title: 'The Board of Becoming',
        brief: 'Nicosar plays with fire. Answer with water, let his invaders in, and make them yours.',
        me: { hand: ['e-water', 'e-water', 'e-life', 'e-life', 'turn', 'rally'] }, foes: [foe('nicosar', 'dominion', 2, 'emperor', { adv: 1, pts: 400, hand: ['e-fire', 'e-fire', 'e-fire', 'e-air', 'scorch'], ai: { likes: FIRE_E } })],
        setup(s) {
          s.pl[0].deck = s.pl[0].deck.filter(c => CARDS[c].el !== FIRE_E).concat([C['e-water'], C['e-life'], C['e-water']]);
          s.pl[1].deck = s.pl[1].deck.concat([C['e-fire'], C['e-fire']]);
          army(s, 0, ['leviathan']);
        },
        on: [
          { round: 2, say: 'emperor.becoming#1' },
          { round: 5, say: 'emperor.becoming#2' },
          { when: s => s.round >= 6 && lead(s) > 600, say: 'emperor.becoming#3' },
        ],
        every(s, ev) { // invaders deep in Gurgeh's country lose heart
          const g = E.geo(s);
          for (const p of s.pcs) if (p.o === 1 && g.d(p.c, s.homes[0]) <= 4 && p.m > 1) { p.m -= 1; ev.push({ t: 'drain', id: p.id, c: p.c }); }
        },
      },
      { say: 'emperor.tower', venue: 'tower' },
      { fire: true },
      { say: 'emperor.won', venue: 'ashes' },
    ],
  },
];

export const chapter = id => CHAPTERS.find(c => c.id === id);
export const boardSpec = id => { for (const c of CHAPTERS) for (const st of c.steps) if (st.id === id) return st; return null; };
export const DIFFICULTY = ['Gentle', 'Fair', 'Harsh'];

/** Advantage carried from lesser games: `net` is wins minus losses. */
export function build(spec, { diff = 1, net = 0, attempt = 0, bio = 0 } = {}) {
  const shift = diff - 1;
  const carry = Math.round(net * (spec.carry ?? 1));
  const me = { who: 'gurgeh', name: 'Gurgeh', pr: PR.concord, ...spec.me };
  if (bio && carry > 0) me.bio = bio;
  me.adv = Math.max(-1, Math.min(4, (me.adv || 0) + Math.max(-1, Math.min(2, carry)) + (shift < 0 ? 1 : 0)));
  // Repeated defeats soften the table a little, so nobody is stranded.
  const ease = Math.min(2, Math.floor(attempt / 2));
  if (spec.goal.k !== 'both') me.edge = (me.edge || 0) + (shift < 0 ? 1 : 0) + (ease > 1 ? 1 : 0); // extra force only endangers the one to be spared
  const foes = spec.foes.map(f => ({ ...f, ai: { ...f.ai, hate: f.ai.hate && { ...f.ai.hate }, lv: f.keep ? f.ai.lv : Math.max(0, Math.min(4, f.ai.lv + shift - (ease ? 1 : 0))) }, edge: (f.edge || 0) }));
  for (const f of foes) if (!f.ai.hate) delete f.ai.hate;
  const players = [me, ...foes];
  const pacts = [];
  if (spec.sides) for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) if (players[i].team === players[j].team) pacts.push([i, j]);
  const s = E.createGame({ seed: spec.seed, hidden: spec.seed * 7 + attempt, board: spec.board, rounds: spec.rounds, players, pacts, flags: { ...(spec.flags || {}), fixed: 1 } });
  if (spec.setup) spec.setup(s);
  for (const p of s.pcs) if (E.holdable(s, p.c) && !E.lurking(s, p)) s.own[p.c] = p.o;
  for (const p of s.pl) if (p.hand.length > 7) p.hand = [p.hand[0], ...p.hand.slice(-6)]; // scripted cards come last
  s.ord = s.pl[0].orders + (s.pl[0].bonus ? 1 : 0);
  s.story = { id: spec.id, fired: [], round: 1 };
  return s;
}

/** Runs scripted moments. Returns [{say, note}] and appends board events to `ev`. */
export function direct(s, ev = []) {
  const spec = s.story && boardSpec(s.story.id), out = [];
  if (!spec || s.over) return out;
  const fresh = [];
  if (s.round !== s.story.round) { s.story.round = s.round; if (spec.every) spec.every(s, fresh); }
  (spec.on || []).forEach((h, i) => {
    if (s.story.fired.includes(i)) return;
    if (h.round ? s.round < h.round : !h.when(s, ev)) return;
    s.story.fired.push(i);
    if (h.run) h.run(s, fresh);
    if (h.say || h.note) out.push({ say: h.say, note: h.note });
  });
  ev.push(...fresh);
  return out;
}

export function verdict(s, goal = boardSpec(s.story.id).goal) {
  const rank = E.placings(s), sc = E.scores(s), place = rank.indexOf(0) + 1, gap = lead(s);
  let won;
  if (s.pl[0].out && s.why !== 'time' && goal.k !== 'top') won = false;
  else if (goal.k === 'win') won = place === 1;
  else if (goal.k === 'top') won = place <= goal.n;
  else if (goal.k === 'near') won = gap >= -goal.by;
  else if (goal.k === 'both') won = place === 1 && rank[1] === seatOf(s, goal.who);
  return { won: !!won, place, gap, score: sc[0], rank };
}
export function goalText(goal) {
  return goal.k === 'win' ? 'Finish first' : goal.k === 'top' ? `Finish in the top ${goal.n}` : goal.k === 'near' ? `Finish within ${goal.by.toLocaleString('en')} points of the lead` : `Finish first with ${PEOPLE[goal.who].name} second`;
}

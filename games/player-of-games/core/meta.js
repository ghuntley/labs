// The tournament meta game: preparation, studies, loadouts, the Grand Cycle
// bracket and the career that persists between cycles.
import { K, C, rnd, DOCTRINES } from './azad.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (s, a) => a[Math.floor(rnd(s) * a.length)];
function shuffle(s, a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ------------------------------------------------------------------ studies (perks)
// tier 0 is always available; higher tiers are unlocked with renown in the career.
export const PERKS = [
  { id: 'opening', name: 'Sharp Opening', tier: 0, cost: 3, text: '+1 order on the first round.', mods: { first: 1 } },
  { id: 'endgame', name: 'Endgame Theory', tier: 0, cost: 3, text: '+1 attack in the last three rounds.', mods: { late: 1 } },
  { id: 'cavalry', name: 'Light Cavalry', tier: 0, cost: 3, text: 'Light attackers get +1 attack.', mods: { raid: 1 } },
  { id: 'phalanx', name: 'Shield Wall', tier: 0, cost: 3, text: 'Troops and trip-pieces get +1 defence.', mods: { wall: 1 } },
  { id: 'survey', name: 'Surveyor', tier: 0, cost: 2, text: 'Crux-points you hold are worth 2 more.', mods: { crux: 2 } },
  { id: 'spoils', name: 'Spoils of War', tier: 0, cost: 3, text: '+2 glory for every capture.', mods: { glory: 2 } },
  { id: 'reserve', name: 'Deep Reserve', tier: 0, cost: 3, text: 'Start every board with one extra piece.', bonus: 1 },
  { id: 'memory', name: 'Long Memory', tier: 0, cost: 2, text: 'Hold one more card and draw an extra card every other round.', mods: { hand: 1, draw: 1 } },
  { id: 'siege', name: 'Siegecraft', tier: 1, cost: 3, text: 'Dreadnoughts get +1 attack.', mods: { heavy: 1 } },
  { id: 'forced', name: 'Forced March', tier: 1, cost: 4, text: 'Light attackers and observers move 1 further.', mods: { move: 1 } },
  { id: 'gardener', name: 'Biotech Whisperer', tier: 1, cost: 3, text: 'Biotechs mature in one round. Start with an extra Biotech.', mods: { grow: 1 }, add: [K.SEED] },
  { id: 'dice', name: 'Die-Matching', tier: 1, cost: 3, text: 'Half the time, an unlucky die is rerolled level.', mods: { luck: 0.5 } },
  { id: 'resolve', name: 'Iron Resolve', tier: 1, cost: 4, text: 'Your pieces recover 1 morale every fourth round.', mods: { regen: 1 } },
  { id: 'tempo', name: 'Double Tempo', tier: 2, cost: 5, text: 'Play two cards each turn.', mods: { cards: 1 } },
  { id: 'fury', name: 'Ferocious Attack', tier: 2, cost: 6, text: '+1 to all your attacks.', mods: { atk: 1 } },
  { id: 'bastion', name: 'Enclave Defence', tier: 2, cost: 6, text: '+1 defence for all your pieces.', mods: { def: 1 } },
  { id: 'zeal', name: 'Zeal', tier: 2, cost: 5, text: 'Your pieces start with full morale.', morale: 3 },
  { id: 'harmonics', name: 'Skill Harmonics', tier: 2, cost: 4, text: 'Opponents play a little worse. Start with 5 glory.', dull: 0.08, glory: 5 },
];
export const perk = id => PERKS.find(p => p.id === id);

// ------------------------------------------------------------------ loadouts
export const ARMIES = [
  { id: 'standard', name: 'Standard', tier: 0, text: 'The usual mix for each board.' },
  { id: 'vanguard', name: 'Vanguard', tier: 0, text: 'Three light attackers and an observer.', army: [K.PREMISE, K.RAIDER, K.RAIDER, K.RAIDER, K.SCOUT, K.TROOP, K.TROOP] },
  { id: 'bulwark', name: 'Bulwark', tier: 0, text: 'Two dreadnoughts behind a trip-piece.', army: [K.PREMISE, K.HEAVY, K.HEAVY, K.SNARE, K.TROOP, K.TROOP] },
  { id: 'garden', name: 'Garden', tier: 1, text: 'Three biotechs and the troops to shelter them.', army: [K.PREMISE, K.SEED, K.SEED, K.SEED, K.TROOP, K.SNARE, K.SCOUT, K.TROOP] },
  { id: 'swarm', name: 'Swarm', tier: 1, text: 'Many troops. Wide claims, thin lines.', army: [K.PREMISE, K.TROOP, K.TROOP, K.TROOP, K.TROOP, K.TROOP, K.TROOP, K.SCOUT, K.RAIDER] },
  { id: 'web', name: 'Snare Web', tier: 2, text: 'Trip-pieces and observers hold the line.', army: [K.PREMISE, K.SNARE, K.SNARE, K.SCOUT, K.SCOUT, K.HEAVY, K.RAIDER] },
];
export const DECKS = [
  { id: 'mixed', name: 'Open Hand', tier: 0, text: 'Draw from the common deck.', deck: null },
  { id: 'assault', name: 'Assault', tier: 0, text: 'Surge, Stride and Dread.', deck: [C.SURGE, C.STRIDE, C.DREAD, C.SURGE] },
  { id: 'deceit', name: 'Deceit', tier: 0, text: 'Ambush, Sway and Dread.', deck: [C.AMBUSH, C.SWAY, C.DREAD, C.AMBUSH] },
  { id: 'levy', name: 'Levy', tier: 1, text: 'Muster, Stride and Life.', deck: [C.MUSTER, C.STRIDE, C.LIFE, C.MUSTER] },
  { id: 'elements', name: 'Elements', tier: 1, text: 'Fire, Water, Earth and Air on any board.', deck: [C.FIRE, C.WATER, C.EARTH, C.AIR] },
  { id: 'grand', name: 'Grand Design', tier: 2, text: 'Sway, Life, Air and Surge.', deck: [C.SWAY, C.LIFE, C.AIR, C.SURGE] },
];
export const DOC_TIER = [0, 0, 0, 1, 1];

// ------------------------------------------------------------------ preparation
export const PREP = [
  { id: 'study', name: 'Study theory', icon: 'book', text: '+2 insight. Costs 10 focus.', fx: { insight: 2, focus: -10 } },
  { id: 'scout', name: 'Scout your rivals', icon: 'eye', text: 'Learn their style and weaken their play. Reveals their ambushes.', fx: { scout: 1, focus: -8 }, max: 2 },
  { id: 'drill', name: 'Drill openings', icon: 'sword', text: '+1 order on the first round of each board.', fx: { first: 1, focus: -12 }, max: 1 },
  { id: 'breed', name: 'Tend biotechs', icon: 'seed', text: 'Start each board with an extra piece.', fx: { bonus: 1, focus: -15 }, max: 1 },
  { id: 'gland', name: 'Gland Sharp Blue', icon: 'drop', text: 'Your pieces start with full morale. Costs 25 focus.', fx: { morale: 1, focus: -25 }, max: 1 },
  { id: 'rest', name: 'Rest', icon: 'moon', text: '+35 focus.', fx: { focus: 35 } },
  { id: 'press', name: 'Court the press', icon: 'press', text: '+20 standing. High standing keeps coalitions off you and earns glory.', fx: { standing: 20, focus: -5 } },
  { id: 'pact', name: 'Broker a pact', icon: 'hands', text: 'In a group game, one rival allies with you for four rounds. Costs 10 standing.', fx: { pact: 1, standing: -10 }, max: 1, group: true },
];
export const CULTURE_PREP = {
  press: { name: 'Give a lecture', text: '+20 standing among game-players.' },
  breed: { name: 'Rehearse lines', text: 'Start each board with an extra piece.' },
  pact: { name: 'Agree a truce', text: 'In a group game, one rival holds off for four rounds.' },
};

export function newProfile(o = {}) {
  return { focus: 80, standing: 40, insight: 2, perks: [], doc: 0, army: 'standard', deck: 'mixed', prep: {}, ...o };
}

export function prepOptions(p, ctx = {}) {
  return PREP.filter(a => (!a.group || ctx.group) && !(ctx.ban || []).includes(a.id)).map(a => {
    const used = p.prep[a.id] || 0, alt = ctx.culture && CULTURE_PREP[a.id];
    const ok = (!a.max || used < a.max) && !(a.id === 'rest' && p.focus >= 100) && !(a.fx.standing < 0 && p.standing < -a.fx.standing) && !(a.fx.focus < 0 && p.focus < 10);
    return { ...a, ...(alt || {}), used, ok };
  });
}
export function doPrep(p, id, ctx = {}) {
  const a = prepOptions(p, ctx).find(a => a.id === id);
  if (!a || !a.ok) return false;
  applyFx(p, a.fx); p.prep[id] = (p.prep[id] || 0) + 1;
  return true;
}
export function applyFx(p, fx) {
  for (const k in fx) {
    const v = fx[k];
    if (k === 'focus' || k === 'standing') p[k] = clamp(p[k] + v, 0, 100);
    else if (k === 'insight') p.insight = clamp(p.insight + v, 0, 99);
    else if (k === 'perk') { if (!p.perks.includes(v)) p.perks.push(v); }
    else p.prep['_' + k] = (p.prep['_' + k] || 0) + v;
  }
}
export const prepped = (p, k) => p.prep['_' + k] || 0;
export function learn(p, id) {
  const k = perk(id); if (!k || p.perks.includes(id) || p.insight < k.cost) return false;
  p.insight -= k.cost; p.perks.push(id); return true;
}

/** Turn a profile into Azad player options. */
export function loadout(p, board, n = 2) {
  const mods = {}; let bonus = prepped(p, 'bonus'), morale = prepped(p, 'morale') ? 3 : 2, glory = prepped(p, 'glory'), dull = 0.07 * prepped(p, 'scout');
  const extraPieces = [];
  const addMods = m => { for (const k in m) mods[k] = (mods[k] || 0) + m[k]; };
  for (const id of p.perks) {
    const k = perk(id); if (!k) continue;
    if (k.mods) addMods(k.mods);
    bonus += k.bonus || 0; if (k.morale) morale = Math.max(morale, k.morale); glory += k.glory || 0; dull += k.dull || 0;
    if (k.add) extraPieces.push(...k.add);
  }
  if (prepped(p, 'first')) addMods({ first: prepped(p, 'first') });
  if (prepped(p, 'atk')) addMods({ atk: prepped(p, 'atk') });
  if (prepped(p, 'def')) addMods({ def: prepped(p, 'def') });
  if (p.focus < 30) addMods({ atk: -1 });
  else if (p.focus >= 90) addMods({ luck: 0.3 });
  if (p.standing >= 70) glory += 4;
  const A = ARMIES.find(a => a.id === p.army), D = DECKS.find(d => d.id === p.deck);
  const o = { doc: p.doc, bonus: Math.min(3, bonus), morale, glory, mods };
  if (A?.army) o.army = A.army.slice(0, board === 3 ? 5 : n > 4 ? 4 : n > 2 ? 6 : 9);
  if (extraPieces.length) o.add = extraPieces;
  if (D?.deck) { o.deck = D.deck; o.hand = D.deck.slice(0, p.doc === 2 ? 3 : 2); if (p.doc === 3) o.hand = [C.AMBUSH, ...o.hand]; }
  return { player: o, dull, reveal: prepped(p, 'scout') > 0, pact: prepped(p, 'pact') > 0 };
}

/**
 * Build Azad options for a match. spec: { board, rounds, foes: [{ name, doc, style, skill, bonus, focus, team, spare, look }], first, pact, R }
 */
export function buildMatch(p, spec, seed) {
  const n = spec.foes.length + 1, L = loadout(p, spec.board, n);
  const me = { ...L.player, team: 0, ...(spec.me || {}) };
  if (spec.me?.bonus) me.bonus = (L.player.bonus || 0) + spec.me.bonus;
  if (spec.me?.glory) me.glory = (L.player.glory || 0) + spec.me.glory;
  const foes = spec.foes.map((f, i) => {
    const o = { doc: f.doc ?? 1, ai: 1, style: f.style ?? 0, skill: clamp((f.skill ?? 0.6) - L.dull + (spec.adjust || 0), 0.05, 1), team: f.team ?? i + 1, bonus: f.bonus || 0, focus: f.focus ?? -1, spare: f.spare ?? -1 };
    if (f.glory) o.glory = f.glory; if (f.morale) o.morale = f.morale; if (f.army) o.army = f.army;
    return o;
  });
  let pact = spec.pact || 0;
  if (n > 2 && !spec.fixed) {
    if (L.pact) { foes[n - 2].team = 0; foes[n - 2].focus = -1; pact = pact || 5; }
    else if (p.standing < 25 && !foes.some(f => f.team === 0)) { foes[0].focus = 0; if (foes[1]) foes[1].focus = 0; }
  }
  return { opts: { seed, board: spec.board, rounds: spec.rounds, R: spec.R, first: spec.first ?? (prepped(p, 'lead') ? 0 : undefined), pact, orders: spec.orders, players: [me, ...foes] }, reveal: L.reveal || !!spec.reveal };
}

// ------------------------------------------------------------------ career
export const RANKS = [
  [0, 'Clerk'], [900, 'Lieutenant'], [1050, 'Captain'], [1200, 'Colonel'], [1350, 'Minister'], [1500, 'General'], [1650, 'Star Marshal'], [1800, 'Emperor-Regent'],
];
export const rankOf = r => { let i = 0; RANKS.forEach(([v], k) => { if (r >= v) i = k; }); return { i, name: RANKS[i][1], next: RANKS[i + 1]?.[0] ?? null }; };

export const UNLOCKS = [
  { id: 'doc3', name: 'Doctrine: The Veil', cost: 6, text: DOCTRINES[3].text },
  { id: 'doc4', name: 'Doctrine: The Forge', cost: 6, text: DOCTRINES[4].text },
  { id: 'perks1', name: 'College Library', cost: 5, text: 'Adds five advanced studies to every draft.' },
  { id: 'perks2', name: 'Candsev Archive', cost: 10, text: 'Adds five master studies to every draft.' },
  { id: 'arms1', name: 'Breeding Vats', cost: 5, text: 'Unlocks the Garden and Swarm armies and the Levy and Elements decks.' },
  { id: 'arms2', name: 'Imperial Armoury', cost: 9, text: 'Unlocks the Snare Web army and the Grand Design deck.' },
  { id: 'patron', name: 'A Patron', cost: 6, text: 'Begin each Grand Cycle with 3 more insight and 15 more standing.' },
  { id: 'tutor', name: 'Private Tutor', cost: 8, text: 'One extra preparation day before every stage.' },
  { id: 'second', name: 'Second Series', cost: 10, text: 'Once per cycle, a defeat sends you to a repechage instead of home.' },
  { id: 'head', name: 'Head Start', cost: 8, text: 'Begin each Grand Cycle with a free study.' },
];
export const LAURELS = [
  { id: 'first', name: 'First Winner', text: 'Survive the opening group.', r: 2 },
  { id: 'echron', name: 'To the Fire Planet', text: 'Reach Echronedal.', r: 3 },
  { id: 'final', name: 'Finalist', text: 'Reach the final of a Grand Cycle.', r: 4 },
  { id: 'crown', name: 'The Crown of Azad', text: 'Win a Grand Cycle.', r: 8 },
  { id: 'flawless', name: 'Unbeaten', text: 'Win a Grand Cycle without losing a board.', r: 8 },
  { id: 'regicide', name: 'Regicide', text: 'Take an enemy Premise.', r: 2 },
  { id: 'convert', name: 'Absorption', text: 'Win over five pieces in one board.', r: 3 },
  { id: 'hard', name: 'Against the Odds', text: 'Win a Grand Cycle on the hardest setting.', r: 10 },
  { id: 'live', name: 'Across the Table', text: 'Win a live game of Azad.', r: 3 },
  { id: 'web', name: 'Full Web', text: 'Achieve a Full Web at Stricken.', r: 4 },
  { id: 'polymath', name: 'Morat', text: 'Win every one of Gurgeh\'s other games.', r: 5 },
  { id: 'home', name: 'The Passed Pawn', text: 'Finish the story.', r: 6 },
];
export const newCareer = () => ({ rating: 1000, renown: 0, unlocks: [], laurels: [], cycles: 0, crowns: 0, deepest: 0 });
export function buy(c, id) {
  const u = UNLOCKS.find(u => u.id === id); if (!u || c.unlocks.includes(id) || c.renown < u.cost) return false;
  c.renown -= u.cost; c.unlocks.push(id); return true;
}
export function award(c, id) {
  const l = LAURELS.find(l => l.id === id); if (!l || c.laurels.includes(id)) return null;
  c.laurels.push(id); c.renown = Math.min(999, c.renown + l.r); return l;
}
const has = (c, id) => c.unlocks.includes(id);
export const tierOf = (c, kind) => has(c, kind + '2') ? 2 : has(c, kind + '1') ? 1 : 0;
export const docOpen = (c, d) => d < 3 || has(c, 'doc' + d);
export function rate(c, opp, won) {
  const e = 1 / (1 + 10 ** ((opp - c.rating) / 400)), d = Math.round(32 * ((won ? 1 : 0) - e));
  c.rating = clamp(c.rating + d, 600, 2600); return d;
}

// ------------------------------------------------------------------ the Grand Cycle
export const STAGES = [
  { id: 'open', name: 'Opening Group', where: 'Groasnachek', venue: 'hall', foes: 3, pass: 2, boards: [0], rounds: 8, days: 2, skill: 0.35, text: 'Four players, one board. The top two go through.' },
  { id: 'second', name: 'Second Round', where: 'Groasnachek', venue: 'park', foes: 1, pass: 1, boards: [0, 1], rounds: 7, days: 3, skill: 0.48, text: 'A duel over Origin and Form. The higher total advances.' },
  { id: 'third', name: 'Third Round', where: 'Groasnachek', venue: 'hall', foes: 2, pass: 1, boards: [1], rounds: 9, days: 2, skill: 0.55, text: 'Three players on the Board of Form. Only the winner flies to Echronedal.' },
  { id: 'semi', name: 'Semi-final', where: 'Castle Klaff', venue: 'klaff', foes: 1, pass: 1, boards: [1, 2], rounds: 7, days: 3, skill: 0.68, text: 'Form and Becoming beneath the walls of Klaff.' },
  { id: 'final', name: 'The Final', where: 'Castle Klaff', venue: 'klaff', foes: 1, pass: 1, boards: [0, 1, 2], rounds: 7, days: 3, skill: 0.8, text: 'All three great boards. The winner takes the Empire.' },
];
export const LEVELS = [{ name: 'Novice', adj: -0.2, mult: 1 }, { name: 'Player', adj: 0, mult: 1.5 }, { name: 'Master', adj: 0.15, mult: 2.5 }];

const PRE = ['Lo', 'Lo', 'Lo', '', 'At-', 'Ur'];
const SYL = ['ka', 'ro', 'vesh', 'ten', 'mir', 'gol', 'sha', 'dre', 'yul', 'bek', 'ori', 'tam', 'nesh', 'ivo', 'zar', 'kel', 'um', 'pra', 'seth', 'ond'];
const TITLES = ['Clerk', 'Lieutenant', 'Junior Priest', 'Captain', 'Colonel', 'Bishop', 'Minister', 'Vice-Admiral', 'General', 'Star General', 'Admiral', 'Star Marshal'];
const LOOKS = ['rival1', 'rival2', 'rival3', 'officer', 'colonel', 'admiral', 'minister', 'tounse', 'ram', 'krowo', 'traff'];
export const STYLE_NAMES = ['Balanced', 'Fierce', 'Patient', 'Erratic', 'Imperial', 'Defensive', 'Expansive'];
const cap = s => s[0].toUpperCase() + s.slice(1);
function rival(s, i, power) {
  const w = () => cap(pick(s, SYL) + pick(s, SYL) + (rnd(s) < 0.4 ? pick(s, SYL) : ''));
  const pre = pick(s, PRE);
  return { id: i, name: (pre ? pre + (pre.endsWith('-') ? '' : ' ') : '') + w() + ' ' + w(), title: TITLES[clamp(Math.round(power * 11 + rnd(s) * 2 - 1), 0, 11)],
    style: Math.floor(rnd(s) * 7), doc: [1, 1, 2, 2, 3, 4, 0][Math.floor(rnd(s) * 7)], power, rating: Math.round(900 + power * 900), look: pick(s, LOOKS), alive: 1 };
}

export const EVENTS = [
  { id: 'invite', title: 'An invitation', text: 'A college rector invites you to dine. The wine is excellent and the questions are not idle.', opts: [
    { t: 'Accept and listen', fx: { scout: 1, standing: 5 } }, { t: 'Accept and flatter', fx: { standing: 20, focus: -10 } }, { t: 'Decline', fx: { focus: 15 } }] },
  { id: 'leak', title: 'Leaked records', text: 'A clerk offers the sealed records of your next rival\'s practice games.', opts: [
    { t: 'Buy them (2 insight)', need: 2, fx: { insight: -2, scout: 2 } }, { t: 'Report the clerk', fx: { standing: 15 } }, { t: 'Ignore it', fx: {} }] },
  { id: 'wager', title: 'A wager', text: 'Your rival proposes a side wager on the coming match, loudly, in front of witnesses.', opts: [
    { t: 'Accept: win for glory, lose standing', fx: { wager: 1, standing: 10 } }, { t: 'Refuse quietly', fx: { standing: -10, focus: 10 } }] },
  { id: 'fever', title: 'Sleepless night', text: 'The board turns behind your eyes until dawn.', opts: [
    { t: 'Follow the idea', fx: { insight: 3, focus: -20 } }, { t: 'Take a sedative', fx: { focus: 20 } }] },
  { id: 'gift', title: 'An anonymous gift', text: 'A case of unusually fine biotechs arrives with no card.', opts: [
    { t: 'Use them', fx: { bonus: 1, standing: -10 } }, { t: 'Hand them to the Adjudicator', fx: { standing: 15, insight: 1 } }] },
  { id: 'riot', title: 'Unrest in the lower city', text: 'Crowds gather outside the game halls. Reporters want your opinion.', opts: [
    { t: 'Speak for the crowd', fx: { standing: -15, insight: 3 } }, { t: 'Praise the Empire', fx: { standing: 20 } }, { t: 'Say nothing', fx: { focus: 5 } }] },
  { id: 'master', title: 'An old master', text: 'A retired champion offers one evening of instruction.', opts: [
    { t: 'Learn the attack', fx: { atk: 1, focus: -20 } }, { t: 'Learn the defence', fx: { def: 1, focus: -20 } }, { t: 'Just talk', fx: { insight: 2 } }] },
  { id: 'draw', title: 'The draw is posted', text: 'An official hints that the order of play can be adjusted.', opts: [
    { t: 'Call in a favour', fx: { first: 1, standing: -10 } }, { t: 'Trust the Adjudicator', fx: { glory: 4 } }] },
  { id: 'slander', title: 'Slander', text: 'The morning broadcasts call you a cheat and a foreign agent.', opts: [
    { t: 'Answer on air', fx: { standing: 15, focus: -15 } }, { t: 'Let the board answer', fx: { standing: -10, atk: 1 } }] },
  { id: 'festival', title: 'Festival night', text: 'The city is celebrating. Nobody expects you at the practice boards.', opts: [
    { t: 'Join the festival', fx: { focus: 30, standing: 5 } }, { t: 'Practise alone', fx: { insight: 2, first: 1, focus: -10 } }] },
];

export function newCycle(career, o = {}) {
  const s = { rng: (o.seed ?? Date.now()) >>> 0 };
  const field = []; for (let i = 0; i < 31; i++) field.push(rival(s, i, clamp(i / 30 + (rnd(s) - 0.5) * 0.15, 0, 1)));
  const p = newProfile({ doc: o.doc ?? 0, army: o.army || 'standard', deck: o.deck || 'mixed', insight: 2 });
  if (has(career, 'patron')) { p.insight += 3; p.standing += 15; }
  if (has(career, 'head')) p.perks.push(pick(s, PERKS.filter(k => k.tier === 0)).id);
  const cy = { rng: s.rng, level: o.level ?? 1, stage: 0, board: 0, totals: [], field, p, phase: 'prep', days: 0, foes: [], log: [], lost: 0, second: has(career, 'second') ? 1 : 0, tutor: has(career, 'tutor') ? 1 : 0, tier: tierOf(career, 'perks'), draft: [], event: null, seen: [], earned: 0, news: [] };
  enterStage(cy);
  return cy;
}

function enterStage(cy) {
  const st = STAGES[cy.stage], alive = cy.field.filter(f => f.alive).sort((a, b) => a.power - b.power);
  // rivals grow stronger as the field narrows
  const pool = cy.stage === STAGES.length - 1 ? alive.slice(-1) : alive.slice(0, Math.max(st.foes, Math.ceil(alive.length * (0.35 + cy.stage * 0.2))));
  cy.foes = shuffle(cy, pool).slice(0, st.foes).map(f => f.id);
  cy.board = 0; cy.totals = new Array(st.foes + 1).fill(0); cy.days = st.days + cy.tutor; cy.p.prep = {}; cy.phase = 'prep';
  const evs = EVENTS.filter(e => !cy.seen.includes(e.id));
  cy.event = cy.stage > 0 && evs.length ? pick(cy, evs).id : null;
  if (cy.event) cy.seen.push(cy.event);
}
export const stageOf = cy => STAGES[cy.stage];
export const foesOf = cy => cy.foes.map(id => cy.field[id]);

export function chooseEvent(cy, i) {
  const e = EVENTS.find(e => e.id === cy.event), o = e?.opts[i];
  if (!o || (o.need && cy.p.insight < o.need)) return false;
  applyFx(cy.p, o.fx); cy.event = null; return true;
}
export function cyclePrep(cy, id) {
  if (cy.days <= 0 || cy.phase !== 'prep' || !doPrep(cy.p, id, { group: stageOf(cy).foes > 1 })) return false;
  cy.days--; return true;
}

export function cycleMatch(cy) {
  const st = stageOf(cy), foes = foesOf(cy);
  const spec = { board: st.boards[cy.board], rounds: st.rounds, adjust: LEVELS[cy.level].adj, first: cy.board % 2,
    foes: foes.map(f => ({ name: f.name, doc: f.doc, style: f.style, skill: st.skill + (f.power - 0.5) * 0.15, look: f.look })) };
  const m = buildMatch(cy.p, spec, Math.floor(rnd(cy) * 1e9));
  return { ...m, spec, names: ['You', ...foes.map(f => f.name)], title: `${st.name}${st.boards.length > 1 ? ` · board ${cy.board + 1} of ${st.boards.length}` : ''}` };
}

/** Record one finished board. res: { scores: [..], out: [..] }. Returns a summary. */
export function cycleResult(cy, career, res) {
  const st = stageOf(cy), foes = foesOf(cy);
  const pts = res.scores.map((v, i) => (res.out?.[i] ? Math.floor(v / 2) : v) + (res.win === i ? 10 : 0));
  pts.forEach((v, i) => { cy.totals[i] += v; });
  const won = res.win === 0;
  if (!won) cy.lost++;
  const opp = foes.reduce((a, f) => a + f.rating, 0) / foes.length + LEVELS[cy.level].adj * 800;
  const delta = rate(career, opp, won);
  cy.p.focus = clamp(cy.p.focus - 8, 0, 100);
  const out = { pts, delta, won, done: false };
  cy.board++;
  // a duel already decided on aggregate still plays out, as in the Main Series, unless the lead is unassailable
  const lead = cy.totals[0] - Math.max(...cy.totals.slice(1));
  if (cy.board < st.boards.length && !(st.foes === 1 && Math.abs(lead) > 90)) return out;
  out.done = true;
  const order = cy.totals.map((v, i) => i).sort((a, b) => cy.totals[b] - cy.totals[a] || a - b);
  const place = order.indexOf(0) + 1; out.place = place; out.passed = place <= st.pass;
  if (prepped(cy.p, 'wager')) { if (out.passed) { cy.p.insight += 4; out.wager = 1; } else { applyFx(cy.p, { standing: -20 }); out.wager = -1; } }
  cy.log.push({ stage: cy.stage, place, totals: cy.totals.slice(), foes: cy.foes.slice() });
  // the rest of the field plays out
  const keep = [8, 6, 2, 1, 0][cy.stage];
  for (const f of foes) if (out.passed && order.indexOf(cy.foes.indexOf(f.id) + 1) >= st.pass) f.alive = 0;
  const rest = cy.field.filter(f => f.alive).map(f => [f, f.power + rnd(cy) * 0.6]).sort((a, b) => b[1] - a[1]);
  cy.news = rest.slice(keep, keep + 3).map(([f]) => `${f.title} ${f.name} is eliminated.`);
  rest.slice(keep).forEach(([f]) => { f.alive = 0; });
  if (out.passed) {
    const gain = Math.round((2 + cy.stage * 1.5) * LEVELS[cy.level].mult);
    cy.earned += gain; career.renown = Math.min(999, career.renown + gain); out.renown = gain;
    career.deepest = Math.max(career.deepest, cy.stage + 1);
    out.laurels = [];
    const L = id => { const l = award(career, id); if (l) out.laurels.push(l); };
    if (cy.stage === 0) L('first'); if (cy.stage === 2) L('echron'); if (cy.stage === 3) L('final');
    if (cy.stage === STAGES.length - 1) {
      L('crown'); if (!cy.lost) L('flawless'); if (cy.level === 2) L('hard');
      career.crowns++; career.cycles++; cy.phase = 'won'; out.champion = true; return out;
    }
    cy.p.insight += 2; applyFx(cy.p, { standing: 8 });
    const pool = PERKS.filter(k => k.tier <= cy.tier && !cy.p.perks.includes(k.id));
    cy.draft = shuffle(cy, pool).slice(0, 3).map(k => k.id);
    cy.phase = 'draft';
  } else if (cy.second) {
    cy.second = 0; out.repechage = true;
    for (const f of foes) f.alive = 1;
    if (cy.field.filter(f => f.alive).length < st.foes) cy.field.slice(-st.foes - 1).forEach(f => { f.alive = 1; });
    enterStage(cy); cy.days = 1; cy.event = null;
  } else {
    const gain = Math.round((1 + cy.stage) * LEVELS[cy.level].mult); cy.earned += gain; career.renown = Math.min(999, career.renown + gain); out.renown = gain;
    career.cycles++; cy.phase = 'lost';
  }
  return out;
}
export function cycleDraft(cy, id) {
  if (cy.phase !== 'draft') return false;
  if (id && cy.draft.includes(id)) cy.p.perks.push(id); else cy.p.insight += 2;
  cy.draft = []; cy.stage++; enterStage(cy); return true;
}

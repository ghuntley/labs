// The blitz ladder: eight rivals, each stronger than the last. Shared with the
// hub so friends can climb it together.
import { R, control } from './rules.js';
import { HERO_INDEX, BOT_NAMES } from './data.js';

// `skill` runs from 0 (beginner) to 1 (grandmaster). `edge` scales the rival's
// health, damage and income. `clock` is [yours, theirs] in seconds. `foe` and `you` adjust one side:
//   hp, dmg, income, struct (tower and King health), inc (increment earned),
//   steal (seconds taken off the other clock per capture), haste, respawn.
export const LADDER = [
  { name: 'Bramble', title: 'Park Novice', rating: 600, face: 'pawn', trio: ['pawn', 'rook', 'bishop'],
    par: 150, clock: [180, 180], inc: 2, skill: 0.05, edge: -0.1, you: { inc: 1.5 }, foe: {},
    twist: 'Friendly odds', rule: 'Bramble spots you a handicap: your side earns 50% more increment.',
    taunt: 'Is the horsey one allowed to jump? Asking for a friend.', beaten: 'Okay, okay. Teach me that one?' },
  { name: 'Tamsin', title: 'Café Regular', rating: 900, face: 'bishop', trio: ['bishop', 'pawn', 'knight'],
    par: 150, clock: [180, 180], inc: 3, skill: 0.2, edge: -0.09, foe: { haste: 0.08 },
    twist: 'Double espresso', rule: 'Tamsin’s pieces move 8% faster.',
    taunt: 'One quick game before my coffee cools.', beaten: 'My coffee’s gone cold. Rematch tomorrow.' },
  { name: 'Fenwick', title: 'Club Hustler', rating: 1200, face: 'knight', trio: ['knight', 'queen', 'pawn'],
    par: 150, clock: [180, 180], inc: 2, skill: 0.3, edge: -0.01, foe: { aggro: 0.15, killInc: 2 },
    twist: 'Hustle', rule: 'Fenwick plays for captures, and each one pays him double time.',
    taunt: 'Five gold says you flag before move twenty.', beaten: 'Double or nothing. Please?' },
  { name: 'Odile', title: 'Keeper of the Wall', rating: 1500, face: 'rook', trio: ['rook', 'bishop', 'queen'],
    par: 165, clock: [180, 180], inc: 2, skill: 0.4, edge: -0.08, foe: { struct: 1.15, aggro: -0.1 },
    twist: 'Fortress', rule: 'Odile’s towers and King have 15% more health.',
    taunt: 'Knock all you like. The gate stays shut.', beaten: 'A crack in the masonry. Well found.' },
  { name: 'Corvo', title: 'Time Thief', rating: 1800, face: 'knight', trio: ['knight', 'rook', 'queen'],
    par: 170, clock: [180, 180], inc: 2, skill: 0.5, edge: -0.03, foe: { steal: 2 },
    twist: 'Pickpocket', rule: 'Every capture Corvo’s side makes steals 2 seconds from your clock.',
    taunt: 'Check your pockets. And your clock.', beaten: 'Fine. Take your seconds back.' },
  { name: 'Varga', title: 'Bullet Fiend', rating: 2100, face: 'pawn', trio: ['pawn', 'knight', 'queen'],
    par: 130, clock: [120, 120], inc: 2, skill: 0.6, edge: -0.01, pace: 1.35, foe: { struct: 0.8, aggro: 0.15 }, you: { struct: 0.8 },
    twist: 'Bullet', rule: 'Two minutes each. Gold flows faster and every wall is weaker.',
    taunt: 'Thinking is for slow people.', beaten: 'What? Already? Again. Again!' },
  { name: 'Morrow', title: 'Grandmaster', rating: 2400, face: 'queen', trio: ['queen', 'bishop', 'rook'],
    par: 180, clock: [180, 180], inc: 1, skill: 0.75, edge: 0.0, foe: {},
    twist: 'Thin increment', rule: 'Only +1 second per move. Every second you waste is gone.',
    taunt: 'I have seen this position. You lose in it.', beaten: 'A novelty. I will have to study that.' },
  { name: 'Caissa', title: 'Blitz Champion', rating: 2700, face: 'king', trio: ['queen', 'knight', 'rook'],
    par: 210, clock: [180, 210], inc: 2, skill: 0.9, edge: 0.01, foe: {},
    twist: 'Time odds', rule: 'The champion starts with 30 more seconds than you.',
    taunt: 'Many have climbed. None have taken my crown.', beaten: 'The crown is yours. Wear it quickly.' },
].map((r, i) => ({ ...r, i, control: control(r.clock[0], r.inc), ally: Math.max(0.4, r.skill - 0.05),
  foe: { ...r.foe, hp: 1 + r.edge, dmg: 1 + r.edge * 0.7, income: 1 + r.edge } }));

// Openings are earned on the ladder and shape your own piece in solo ladder matches.
export const OPENINGS = [
  { id: 'open', name: 'Open Game', need: 0, icon: 'pawn', text: 'No preparation. Pure chess.' },
  { id: 'italian', name: 'Italian Game', need: 1, icon: 'coin', text: 'Start with 500 extra gold.', perk: { gold: 500 } },
  { id: 'kingsgambit', name: 'King’s Gambit', need: 2, icon: 'g_knight', text: '+1 gambit charge and 20% faster recharge.', perk: { charges: 1, gambit: 0.2 } },
  { id: 'sicilian', name: 'Sicilian Defence', need: 3, icon: 'clock', text: 'Your captures of champions pay double increment.', perk: { killInc: 2 } },
  { id: 'london', name: 'London System', need: 4, icon: 'outpost', text: '+15% health and 30% faster respawn.', perk: { hp: 1.15, respawn: 0.7 } },
  { id: 'ruylopez', name: 'Ruy Lopez', need: 5, icon: 'tower', text: '+35% damage to towers and Kings.', perk: { siege: 1.35 } },
  { id: 'queensgambit', name: 'Queen’s Gambit', need: 6, icon: 'hourglass', text: '20% shorter cooldowns and +3 mana regen.', perk: { cdr: 0.2, mregen: 3 } },
  { id: 'dragon', name: 'Dragon Variation', need: 7, icon: 'decree', text: '+12% damage and +10% move speed.', perk: { dmg: 1.12, haste: 0.1 } },
].map((o, i) => ({ ...o, i }));

export const TITLES = ['Beginner', 'Park Player', 'Café Player', 'Club Player', 'Candidate', 'Expert', 'Master', 'Grandmaster', 'Blitz Champion'];
export const ratingFor = rung => (rung <= 0 ? 400 : LADDER[Math.min(rung, LADDER.length) - 1].rating + 100);

// Simulation options and bot skills for a ladder match. `team` is the challengers' side.
export function ladderMatch(i, { team = 0, picks = [], opening = 0, slot = 0 } = {}) {
  const r = LADDER[i];
  const side = (mine, theirs) => (team ? [theirs, mine] : [mine, theirs]);
  const p = [...picks];
  r.trio.forEach((k, n) => { p[(1 - team) * R.teamSize + n] = HERO_INDEX[k]; });
  const you = r.you || {}, foe = r.foe || {};
  const perk = OPENINGS[opening]?.perk;
  return {
    sim: { picks: p, stage: i, clock: side(r.clock[0], r.clock[1]), inc: r.inc, pace: r.pace || 1, mods: side(you, foe),
      captain: (1 - team) * R.teamSize, captainName: BOT_NAMES.indexOf(r.name), reserved: LADDER.map(x => x.name), perks: perk ? { [slot]: perk } : {} },
    levels: side(r.ally, r.skill),
  };
}

// Stars for a result: one for any win, two for checkmate, three for a checkmate inside par.
export const starsFor = (i, won, reason, t) => (!won ? 0 : reason !== 'mate' ? 1 : t <= LADDER[i].par ? 3 : 2);

// ---------- saved progress ----------
export const MAX_SCORE = 100000, START_RATING = 1200, MIN_RATING = 100, MAX_RATING = 4000;
const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const exact = (d, keys) => d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === keys.length && keys.every(k => Object.hasOwn(d, k));
const V1 = ['best', 'wins', 'games', 'live', 'kills', 'mates'], V2 = [...V1, 'rung', 'stars', 'rating', 'rated'];
const common = d => int(d.best, 0, MAX_SCORE) && int(d.games, 0, 1e6) && int(d.wins, 0, d.games) && int(d.live, 0, d.wins) && int(d.kills, 0, 1e8) && int(d.mates, 0, 31);
// Schema 1: records from before the blitz ladder.
export const validV1 = d => exact(d, V1) && common(d);
// Schema 2: `rung` rivals beaten, best stars against each, and a live rating.
export const validV2 = d => exact(d, V2) && common(d) && int(d.rung, 0, LADDER.length) && d.rung <= d.wins &&
  Array.isArray(d.stars) && d.stars.length === LADDER.length && d.stars.every((s, i) => (i < d.rung ? int(s, 1, 3) : s === 0)) &&
  int(d.rating, MIN_RATING, MAX_RATING) && int(d.rated, 0, d.games);
export const freshRecord = () => ({ best: 0, wins: 0, games: 0, live: 0, kills: 0, mates: 0, rung: 0, stars: LADDER.map(() => 0), rating: START_RATING, rated: 0 });

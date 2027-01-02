// Foe archetypes, doctrines and the conviction model.
import { T } from './tuning.js';
import { clamp } from './util.js';

// kind: melee | ranged | caster | charger | heavy | static
export const FOES = {
  thug: { name: 'Hired blade', kind: 'melee', hp: 40, speed: 4.2, dmg: 9, wind: 520, reach: 2.0, cd: 1300 },
  cultist: { name: 'Cultist', kind: 'melee', hp: 34, speed: 4.6, dmg: 8, wind: 480, reach: 2.0, cd: 1100 },
  gunman: { name: 'Gunman', kind: 'ranged', hp: 34, speed: 3.6, dmg: 7, wind: 700, range: 14, cd: 1800, burst: 2 },
  soldier: { name: 'Trooper', kind: 'ranged', hp: 44, speed: 3.8, dmg: 7, wind: 700, range: 13, cd: 2100, burst: 2, melee: true },
  veteran: { name: 'Veteran', kind: 'ranged', hp: 48, speed: 3.8, dmg: 8, wind: 650, range: 14, cd: 1900, burst: 2, melee: true },
  sniper: { name: 'Marksman', kind: 'ranged', hp: 36, speed: 3, dmg: 18, wind: 1400, range: 20, cd: 2800, burst: 1, snipe: true },
  heavy: { name: 'Heavy gunner', kind: 'ranged', hp: 90, speed: 2.6, dmg: 6, wind: 900, range: 13, cd: 2600, burst: 5, armor: 0.8 },
  brute: { name: 'Brute', kind: 'heavy', hp: 120, speed: 3.4, dmg: 18, wind: 800, reach: 2.8, cd: 1800, armor: 0.8, r: 0.6 },
  psyker: { name: 'Rogue psyker', kind: 'caster', hp: 55, speed: 3.4, dmg: 14, wind: 1100, range: 12, cd: 2600, shield: 30 },
  servitor: { name: 'Combat servitor', kind: 'heavy', hp: 80, speed: 2.8, dmg: 14, wind: 750, reach: 2.4, cd: 1700, armor: 0.7, r: 0.55 },
  mutant: { name: 'Mutant', kind: 'charger', hp: 55, speed: 4.4, dmg: 12, wind: 600, reach: 2.2, cd: 1500 },
  assassin: { name: 'Assassin', kind: 'charger', hp: 42, speed: 5.6, dmg: 11, wind: 450, reach: 2.1, cd: 1200 },
  flagellant: { name: 'Arco-flagellant', kind: 'charger', hp: 110, speed: 5.8, dmg: 14, wind: 480, reach: 2.4, cd: 900 },
  beast: { name: 'Beast', kind: 'charger', hp: 50, speed: 6, dmg: 11, wind: 550, reach: 2.2, cd: 1400, r: 0.6 },
  carnodon: { name: 'Carnodon', kind: 'charger', hp: 160, speed: 6, dmg: 16, wind: 700, reach: 3, cd: 1500, r: 1.1 },
  zombie: { name: 'Thrall', kind: 'melee', hp: 30, speed: 2.6, dmg: 8, wind: 650, reach: 1.9, cd: 1400 },
  ghost: { name: 'Phantom', kind: 'melee', hp: 30, speed: 4, dmg: 8, wind: 550, reach: 2.0, cd: 1300 },
  spawn: { name: 'Warp spawn', kind: 'melee', hp: 60, speed: 4, dmg: 12, wind: 600, reach: 2.3, cd: 1400, r: 0.7 },
  xeno: { name: 'Saruthi', kind: 'caster', hp: 90, speed: 3.5, dmg: 14, wind: 1000, range: 12, cd: 2400, r: 0.9 },
  drone: { name: 'Gun drone', kind: 'ranged', hp: 30, speed: 5, dmg: 6, wind: 700, range: 12, cd: 1800, burst: 2 },
  marine: { name: 'Traitor Marine', kind: 'heavy', hp: 200, speed: 4, dmg: 18, wind: 700, reach: 3, cd: 1400, armor: 0.7, r: 0.7 },
  daemon: { name: 'Daemonhost', kind: 'caster', hp: 200, speed: 5, dmg: 16, wind: 900, range: 12, cd: 1600, r: 0.6 },
};

// Boss kits: list of moves cycled by the boss brain.
const K = (base, moves, o = {}) => ({ base, moves, ...o });
export const BOSSES = {
  gunman: K('gunman', ['volley', 'fan', 'strike', 'grenade']),
  soldier: K('soldier', ['volley', 'strike', 'grenade', 'charge']),
  sniper: K('sniper', ['snipe', 'fan', 'blink', 'grenade']),
  heavy: K('heavy', ['volley', 'fan', 'slam', 'grenade']),
  brute: K('brute', ['strike', 'charge', 'slam', 'combo']),
  assassin: K('assassin', ['combo', 'charge', 'blink', 'fan']),
  duelist: K('assassin', ['combo', 'charge', 'strike', 'fan', 'combo'], { guard: true }),
  psyker: K('psyker', ['orbs', 'rain', 'nova', 'blink']),
  servitor: K('servitor', ['slam', 'charge', 'strike', 'volley']),
  marine: K('marine', ['combo', 'charge', 'slam', 'volley', 'nova']),
  daemon: K('daemon', ['orbs', 'rain', 'charge', 'nova', 'blink', 'beam']),
  quixos: K('daemon', ['combo', 'beam', 'rain', 'charge', 'orbs', 'nova'], { guard: true }),
  glaw: K('marine', ['combo', 'nova', 'charge', 'fan', 'beam', 'rain'], { guard: true }),
  carnodon: K('carnodon', ['charge', 'strike', 'charge', 'slam']),
  worm: K('assassin', ['charge', 'strike', 'blink', 'charge'], { r: 0.6 }),
  spider: K('psyker', ['charge', 'rain', 'combo', 'orbs'], { r: 1 }),
  horror: K('spawn', ['orbs', 'slam', 'rain', 'summon'], { r: 1.3 }),
  relic: K('psyker', ['orbs', 'rain', 'summon', 'nova'], { r: 1, static: true }),
  titan: K('marine', ['rain', 'beam', 'slam', 'fan'], { r: 4, static: true }),
  star: K('daemon', ['nova', 'orbs', 'beam', 'rain'], { r: 1.5 }),
};
export const bossHp = tier => 260 + tier * 230;

export const MOVES = {
  strike: { wind: 600, rec: 600, dmg: 14, reach: 3.2, near: 4.5 },
  combo: { wind: 550, rec: 800, dmg: 10, reach: 3.2, near: 4.5, hits: 3 },
  charge: { wind: 750, rec: 800, dmg: 16, len: 11, far: 4 },
  slam: { wind: 900, rec: 900, dmg: 18, radius: 4.5, near: 6 },
  nova: { wind: 1000, rec: 900, dmg: 16, radius: 6.5, near: 7 },
  volley: { wind: 700, rec: 700, dmg: 7, n: 5 },
  fan: { wind: 750, rec: 700, dmg: 9, n: 7 },
  snipe: { wind: 1300, rec: 800, dmg: 20 },
  grenade: { wind: 500, rec: 600, dmg: 16, radius: 3, delay: 1100 },
  orbs: { wind: 800, rec: 800, dmg: 10, n: 3 },
  rain: { wind: 700, rec: 900, dmg: 14, radius: 2.4, n: 5, delay: 1200 },
  beam: { wind: 1100, rec: 900, dmg: 20, len: 22, width: 1.6 },
  blink: { wind: 400, rec: 300, dmg: 0 },
  summon: { wind: 900, rec: 800, dmg: 0 },
};

// ------------------------------------------------------------------ conviction
export const stance = rad => (rad < T.puritanBelow ? 'puritan' : rad > T.radicalAbove ? 'radical' : 'pragmatist');
export const STANCES = {
  puritan: { name: 'Puritan', creed: 'Amalathian orthodoxy. Your retinue fights harder and your faith turns blows aside.', color: '#e8c36a' },
  pragmatist: { name: 'Pragmatist', creed: 'The middle path. Will returns quickly and every tool has its place.', color: '#9cc4e4' },
  radical: { name: 'Radical', creed: 'Xanthite conviction. Forbidden power comes cheap and hits hard, but Peril gathers and friends keep their distance.', color: '#c77dff' },
};
export function conviction(rad, trust = 60) {
  const k = rad / 100; // 0 puritan .. 1 radical
  return {
    stance: stance(rad),
    armor: 0.82 + 0.3 * k,               // damage taken multiplier
    willPow: 0.85 + 0.6 * k,
    willRegen: 1 + 0.5 * (1 - Math.abs(k - 0.5) * 2),
    forbidPow: 0.8 + 0.8 * k,
    forbidCd: 1.3 - 0.6 * k,
    peril: 0.8 + 0.6 * k,
    ally: (0.6 + 0.8 * (trust / 100)) * (1.25 - 0.5 * k),
    zeal: k < 0.35 ? 0.8 : 0,            // hp per landed swing
  };
}

// Doctrines: after every other chapter fought in the field, choose one of three.
export const PERKS = {
  iron: { side: 'p', name: 'Iron Faith', desc: '+15 maximum health.' },
  drill: { side: 'p', name: 'Retinue Drill', desc: 'Allies deal 30% more damage.' },
  zeal: { side: 'p', name: 'Righteous Zeal', desc: 'Melee kills restore 4 health.' },
  aegis: { side: 'p', name: 'Aegis of Contempt', desc: 'Take 8% less damage.' },
  catechism: { side: 'p', name: 'Catechism of Hate', desc: 'Pistol deals 20% more damage, +2 rounds.' },
  feht: { side: 'n', name: 'Ewl Wyla Scryi', desc: 'Sword strikes deal 15% more damage.' },
  focus: { side: 'n', name: 'Disciplined Mind', desc: 'Will recovers 30% faster.' },
  step: { side: 'n', name: 'Teht Uin Sah', desc: 'Longer perfect-dodge window; dodges grant Will.' },
  inquest: { side: 'n', name: 'Inquest', desc: '+25% score from clues, deductions and questioning.' },
  command: { side: 'n', name: 'Voice of Command', desc: 'Will costs 20% less and stuns longer.' },
  conduit: { side: 'r', name: 'Warp Conduit', desc: 'Forbidden power recharges 25% faster.' },
  siphon: { side: 'r', name: 'Soul Siphon', desc: 'Forbidden power heals 15 more.' },
  malice: { side: 'r', name: 'Malice', desc: 'Will deals 40% more damage.' },
  vessel: { side: 'r', name: 'Hollow Vessel', desc: 'Peril builds 30% slower.' },
  pact: { side: 'r', name: 'Dark Pact', desc: '+20% all damage, -10 maximum health.' },
};
export const PERK_IDS = Object.keys(PERKS);
export const MAX_RANK = 3;

export function stats(save) {
  const r = id => save.perks?.[id] || 0, c = conviction(save.rad, save.trust);
  const all = 1 + 0.2 * r('pact');
  return {
    ...c,
    hpMax: T.hpMax + 15 * r('iron') - 10 * r('pact'),
    armor: c.armor * (1 - 0.08 * r('aegis')),
    melee: all * (1 + 0.15 * r('feht')),
    shot: all * (1 + 0.2 * r('catechism')),
    mag: T.magSize + 2 * r('catechism'),
    willRegen: c.willRegen * (1 + 0.3 * r('focus')),
    willCost: T.willCost * (1 - 0.2 * Math.min(2, r('command'))),
    willPow: c.willPow * all * (1 + 0.4 * r('malice')),
    stun: 1 + 0.3 * r('command'),
    forbidPow: c.forbidPow * all,
    forbidCd: c.forbidCd * Math.pow(0.75, r('conduit')),
    heal: T.forbidHeal + 15 * r('siphon'),
    peril: c.peril * Math.pow(0.7, r('vessel')),
    ally: c.ally * (1 + 0.3 * r('drill')),
    killHeal: 4 * r('zeal'),
    perfect: T.perfectDodgeMs + 80 * r('step'),
    dodgeWill: 5 * r('step'),
    insight: 1 + 0.25 * r('inquest'),
  };
}

export function perkOffer(save, rand) {
  const pick = side => { const o = PERK_IDS.filter(id => PERKS[id].side === side && (save.perks[id] || 0) < MAX_RANK); return o.length ? rand.pick(o) : null; };
  return ['p', 'n', 'r'].map(pick).filter(Boolean);
}

export function shift(save, rad, trust = 0) {
  save.rad = clamp(Math.round((save.rad + rad) * 10) / 10, 0, 100);
  save.trust = clamp(Math.round((save.trust + trust) * 10) / 10, 0, 100);
}
export function applyChoice(save, k) {
  if (k === 'p') shift(save, -T.radChoice, T.trustChoice);
  else if (k === 'r') shift(save, T.radChoice, -T.trustChoice);
  else shift(save, save.rad < 50 ? 1 : -1, 1);
}
export function takePerk(save, id) {
  const p = PERKS[id]; if (!p) return;
  save.perks[id] = Math.min(MAX_RANK, (save.perks[id] || 0) + 1);
  if (p.side === 'p') shift(save, -2, 2); else if (p.side === 'r') shift(save, 3, -2);
}

// Which gifts the story has granted by a given chapter index.
export function gifts(order, idx, beatIdx = 99) {
  const at = (id, b) => { const i = order.indexOf(id); return i >= 0 && (idx > i || (idx === i && beatIdx > b)); };
  return { staff: at('m20', 0), daemon: at('m24', 0), codicium: at('m23', 0) };
}
export const forbidName = g => (g.daemon ? 'Summon Cherubael' : g.codicium ? 'Words of the Codicium' : g.staff ? 'Overcharge the Runestaff' : 'Reach into the Warp');

// Canonical drift used when a fresh save jumps ahead.
export const seedRad = frac => Math.round(T.radStart + frac * 50);

export function verdict(save) {
  const s = stance(save.rad), loyal = save.trust >= 50;
  const V = {
    puritan: ['The Reluctant Heretic', 'History will call you a radical. Those who stood beside you knew a man who paid every price with grief and never once with joy. You held the line inside yourself long after the ordos stopped looking.'],
    pragmatist: ['The Necessary Sin', 'You weighed each compromise on a merchant\'s scale and called the sum duty. The Imperium endures, a little darker, and so do you. Whether the ledger balances, only the Emperor can say.'],
    radical: ['That Which Serves', 'You set out to burn the darkness and learned instead to carry it. Every bargain was justified, every horror useful. Quixos began this way. So, in his fashion, did Pontius Glaw.'],
  }[s];
  const coda = loyal ? 'Your retinue followed you to the end, and some of them forgave you.' : 'By the end your retinue obeyed out of fear or habit. Few mourned what you had become.';
  return { title: V[0], text: V[1], coda, stance: s };
}

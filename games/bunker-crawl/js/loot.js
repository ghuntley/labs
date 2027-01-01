// Gear generation. An item is a pure function of a few integers, which keeps
// saves tiny: [seed, ilvl, rarity, base, upgrade, gemA, gemB, rerollSlot, rerollN].
import { rng, hash, clamp } from './util.js';

import { T } from './tuning.js';

export const SLOTS = ['weapon', 'offhand', 'head', 'body', 'hands', 'feet', 'back', 'trinket', 'trinket2', 'charm'];
export const SLOT_NAMES = { weapon: 'Weapon', offhand: 'Off-hand', head: 'Head', body: 'Body', hands: 'Hands', feet: 'Feet', back: 'Back', trinket: 'Trinket', trinket2: 'Trinket', charm: 'Lanyard' };

export const RARITY = [
  { name: 'Junk', color: '#b9b2a6', affixes: 0, mult: 1, w: 40, mark: '' },
  { name: 'Salvaged', color: '#6fb7ff', affixes: 2, mult: 1.1, w: 34, mark: '◆' },
  { name: 'Curated', color: '#f2d14b', affixes: 4, mult: 1.22, w: 15, mark: '◆◆' },
  { name: 'Bespoke', color: '#c77dff', affixes: 4, mult: 1.38, w: 4.5, mark: '❖' },
  { name: 'One-Percent', color: '#ff8a2a', affixes: 4, mult: 1.55, w: 1.3, mark: '★' },
  { name: 'Heirloom', color: '#4fe08a', affixes: 3, mult: 1.45, w: 1.0, mark: '❂' },
];

// [slot, name, implicit, look]
const B = (slot, name, imp, look = 0) => ({ slot, name, imp, look });
export const BASES = [
  B('weapon', 'Lead Pipe', { melee: 0.1 }, 0), B('weapon', 'Rebar Mace', { knock: 0.3 }, 1), B('weapon', 'Golf Club (Driver)', { crit: 0.04 }, 2),
  B('weapon', 'Gilded Crowbar', { greed: 0.15 }, 3), B('weapon', 'Letter Opener', { atkSpd: 0.08 }, 4), B('weapon', 'Bolt Cutters', { elite: 0.12 }, 5),
  B('weapon', 'Nail Gun', { ranged: 0.1 }, 6), B('weapon', 'Slingshot', { critDmg: 0.2 }, 7), B('weapon', 'Broom Staff', { minion: 0.15 }, 8),
  B('weapon', 'Street-Sign Halberd', { area: 0.12 }, 9), B('weapon', 'Busker’s Axe', { sonic: 0.18 }, 10), B('weapon', 'Soda Cannon', { elem: 0.1 }, 11),
  B('weapon', 'Umbrella Rapier', { evade: 0.03 }, 12), B('weapon', 'Frozen Leg of Lamb', { addFrost: 0.1 }, 13),

  B('offhand', 'Bin Lid', { dr: 0.03 }, 0), B('offhand', 'Hubcap Buckler', { armorPct: 0.1 }, 1), B('offhand', 'Riot Sign', { thorns: 0.3 }, 2),
  B('offhand', 'Car Battery', { shock: 0.15 }, 3), B('offhand', 'Bird Cage', { minion: 0.15 }, 4), B('offhand', 'Megaphone', { area: 0.1 }, 5),
  B('offhand', 'Self-Help Hardback', { moxieRegen: 0.12 }, 6), B('offhand', 'Casserole Dish', { flaskPow: 0.12 }, 7),

  B('head', 'Colander', { armorPct: 0.06 }, 0), B('head', 'Traffic Cone', { thorns: 0.25 }, 1), B('head', 'Welding Mask', { resist: 0.15 }, 2),
  B('head', 'Tinfoil Crown', { moxie: 15 }, 3), B('head', 'VR Headset', { crit: 0.03 }, 4), B('head', 'Pith Helmet', { pet: 0.15 }, 5),

  B('body', 'Duvet Coat', { hpPct: 0.06 }, 0), B('body', 'Tyre-Tread Vest', { armorPct: 0.12 }, 1), B('body', 'Three Cardigans', { regen: 1 }, 2),
  B('body', 'Stolen Bathrobe', { heal: 0.12 }, 3), B('body', 'Server-Rack Cuirass', { dr: 0.03 }, 4), B('body', 'Sequin Blazer', { find: 0.12 }, 5),

  B('hands', 'Oven Mitts', { fire: 0.12 }, 0), B('hands', 'Fingerless Gloves', { atkSpd: 0.05 }, 1), B('hands', 'Rubber Gloves', { toxic: 0.12 }, 2), B('hands', 'Driving Gloves', { critDmg: 0.15 }, 3),
  B('feet', 'Steel Toecaps', { armorPct: 0.08 }, 0), B('feet', 'Stolen Trainers', { moveSpd: 0.06 }, 1), B('feet', 'Wellies', { resist: 0.12 }, 2), B('feet', 'Grippy Socks', { dodgeCd: 0.12 }, 3),
  B('back', 'Hiking Pack', { pickup: 0.5 }, 0), B('back', 'Tarp Cloak', { evade: 0.03 }, 1), B('back', 'Minibar Fridge', { flaskPow: 0.15 }, 2), B('back', 'Solar Panel', { cdr: 0.06 }, 3),
  B('trinket', 'Casino Chip', { crit: 0.03 }, 0), B('trinket', 'Tamagotchi', { pet: 0.15 }, 1), B('trinket', 'Signet Ring', { allAttr: 2 }, 2),
  B('trinket', 'Fidget Spinner', { atkSpd: 0.04 }, 3), B('trinket', 'Hotel Keycard', { find: 0.1 }, 4), B('trinket', 'Loyalty Card', { greed: 0.15 }, 5),
  B('charm', 'Staff Lanyard', { xp: 0.08 }, 0), B('charm', 'VIP Wristband', { dmgPct: 0.06 }, 1), B('charm', 'Conference Pass', { cdr: 0.05 }, 2), B('charm', 'Expired Gym Tag', { hpPct: 0.06 }, 3),
];
const BY_SLOT = {};
BASES.forEach((b, i) => { b.i = i; (BY_SLOT[b.slot] ||= []).push(i); });

// [stat, lo, hi, scales with ilvl, slots or null]
const W = ['weapon', 'offhand', 'hands', 'trinket', 'charm'], D = ['head', 'body', 'feet', 'back', 'offhand', 'hands'], ANY = null;
export const AFFIXES = [
  ['brawn', 2, 5, 1, ANY], ['hustle', 2, 5, 1, ANY], ['brains', 2, 5, 1, ANY], ['guts', 2, 5, 1, ANY], ['cheek', 2, 5, 1, ANY],
  ['dmgPct', 0.05, 0.12, 0, W], ['atkSpd', 0.04, 0.09, 0, W], ['crit', 0.02, 0.05, 0, W], ['critDmg', 0.1, 0.25, 0, W],
  ['fire', 0.08, 0.18, 0, W], ['shock', 0.08, 0.18, 0, W], ['toxic', 0.08, 0.18, 0, W], ['frost', 0.08, 0.18, 0, W], ['sonic', 0.08, 0.18, 0, W], ['phys', 0.08, 0.18, 0, W],
  ['dot', 0.1, 0.2, 0, W], ['area', 0.06, 0.14, 0, ANY], ['cdr', 0.04, 0.08, 0, ['head', 'offhand', 'trinket', 'charm', 'back']],
  ['elite', 0.08, 0.16, 0, W], ['minion', 0.1, 0.2, 0, W], ['minionHp', 0.1, 0.25, 0, D], ['pet', 0.1, 0.25, 0, ANY],
  ['hp', 10, 25, 1, D], ['hpPct', 0.04, 0.09, 0, D], ['armor', 6, 14, 1, D], ['dr', 0.02, 0.04, 0, D], ['evade', 0.02, 0.04, 0, D],
  ['regen', 0.5, 1.5, 1, D], ['leech', 0.005, 0.015, 0, W], ['killHeal', 0.01, 0.025, 0, ANY], ['thorns', 0.2, 0.5, 0, D],
  ['moxie', 8, 20, 0, ANY], ['moxieRegen', 0.08, 0.16, 0, ANY], ['moveSpd', 0.04, 0.08, 0, ['feet', 'back', 'charm']],
  ['find', 0.06, 0.15, 0, ANY], ['greed', 0.1, 0.25, 0, ANY], ['flaskPow', 0.08, 0.16, 0, D], ['rampage', 0.1, 0.2, 0, ANY],
  ['addFire', 0.06, 0.14, 0, ['weapon']], ['addShock', 0.06, 0.14, 0, ['weapon']], ['addToxic', 0.06, 0.14, 0, ['weapon']], ['addFrost', 0.06, 0.14, 0, ['weapon']],
  ['execute', 0.1, 0.2, 0, W], ['statusDur', 0.1, 0.2, 0, ANY], ['barrier', 0.1, 0.2, 0, D], ['dodgeCd', 0.06, 0.14, 0, ['feet', 'trinket']],
  ['melee', 0.08, 0.16, 0, W], ['ranged', 0.08, 0.16, 0, W], ['skill', 0.06, 0.12, 0, W], ['resist', 0.1, 0.2, 0, D],
];
// Bespoke and better can roll one of these build-changers.
export const EXOTIC = [['proj', 1, 1, 0, ['weapon']], ['minionCap', 1, 1, 0, ['weapon', 'offhand', 'head']], ['ranks', 1, 1, 0, ['charm', 'weapon', 'body']],
  ['dodgeCh', 1, 1, 0, ['feet']], ['flaskCh', 1, 1, 0, ['back', 'body']], ['pierce', 1, 2, 0, ['weapon', 'hands']], ['bounce', 1, 2, 0, ['weapon', 'offhand']]];

export const UNIQUES = [
  ['weapon', 'The Final Notice', 'execute', 'executioner', 'Payment was due in 2089.'],
  ['weapon', 'Dividend', 'greed', 'hoarder', 'Cuts both ways. Mostly theirs.'],
  ['weapon', 'Leveraged Letter Opener', 'critDmg', 'glassCannon', 'Rated AAA by itself.'],
  ['weapon', 'The Disruption', 'atkSpd', 'splitShot', 'Moved fast. Broke the economy.'],
  ['weapon', 'Quarterly Earnings Call', 'area', 'echo', 'Says the same thing twice, louder.'],
  ['offhand', 'Terms & Conditions', 'barrier', 'thornNova', 'Nobody reads it. Everybody suffers.'],
  ['offhand', 'Yacht Club Burgee', 'minion', 'swarm', 'Now flown over a shopping trolley.'],
  ['head', 'Crown of the Founder', 'allAttr', 'bigGame', 'Heavy is the head. Heavier the invoice.'],
  ['head', 'Tinfoil Fedora of Truth', 'moxie', 'staticField', 'Blocks 5G and bad vibes.'],
  ['body', 'Bailout Blanket', 'hpPct', 'cheatDeath', 'Woven from public funds.'],
  ['body', 'Monogrammed Smoking Jacket', 'fire', 'burnSpread', 'The monogram is someone else’s.'],
  ['body', 'Gilet of Infinite Runway', 'cdr', 'twinCast', 'Polar fleece. Sub-zero ethics.'],
  ['hands', 'Golden Handshake', 'melee', 'corpsePop', 'Limp wrist, explosive exit.'],
  ['hands', 'Insider’s Cufflinks', 'crit', 'critZap', 'They knew before you did.'],
  ['feet', 'Loafers of Quiet Quitting', 'moveSpd', 'dodgeNova', 'No socks. No remorse.'],
  ['feet', 'Jet-Set Moon Boots', 'dodgeCd', 'momentum', 'Walked on one (1) private runway.'],
  ['back', 'Golden Parachute (Used)', 'dr', 'overkill', 'Deploys only for executives. Until now.'],
  ['back', 'Offshore Vault Door', 'armorPct', 'bulwark', 'Registered in the Caymans.'],
  ['trinket', 'Non-Fungible Tooth', 'find', 'scavenger', 'The blockchain forgot. The tooth remembers.'],
  ['trinket', 'Perpetual NDA', 'frost', 'frostShatter', 'Loose lips sink yachts.'],
  ['trinket', 'Revolving Line of Credit', 'leech', 'orbitBlades', 'Compounds daily.'],
  ['charm', 'Board Seat (Folding)', 'minionHp', 'minionBoom', 'Reserved for a nephew.'],
  ['charm', 'Black Card', 'rampage', 'rampageLord', 'No limit. No comment.'],
  ['charm', 'Franchise Agreement', 'skill', 'turretPlus', 'Now open in your walls.'],
].map(([slot, name, stat, power, flavor]) => ({ slot, name, stat, power, flavor }));

export const SETS = [
  { name: 'Night Shift', pieces: { head: 'Night Shift Cap', body: 'Night Shift Fleece', hands: 'Night Shift Gloves', feet: 'Night Shift Clogs' },
    two: { atkSpd: 0.12, moveSpd: 0.08 }, four: 'chainMaster', fourMods: { dmgPct: 0.2 } },
  { name: 'Reclaimed Couture', pieces: { head: 'Reclaimed Tiara', body: 'Reclaimed Ballgown', back: 'Reclaimed Stole', charm: 'Reclaimed Pearls' },
    two: { find: 0.3, hpPct: 0.1 }, four: 'overkill', fourMods: { crit: 0.1, critDmg: 0.4 } },
  { name: 'Mutual Aid', pieces: { offhand: 'Mutual Aid Ladle', body: 'Mutual Aid Apron', back: 'Mutual Aid Pantry', trinket: 'Mutual Aid Badge' },
    two: { minion: 0.3, pet: 0.3 }, four: 'swarm', fourMods: { minionCap: 2 } },
  { name: 'Grid Saboteur', pieces: { weapon: 'Saboteur’s Spanner', head: 'Saboteur’s Visor', hands: 'Saboteur’s Gauntlets', feet: 'Saboteur’s Insulators' },
    two: { shock: 0.3, cdr: 0.1 }, four: 'staticField', fourMods: { addShock: 0.3, elem: 0.2 } },
];

// Socketable junk. Three of a tier fuse into the next.
const G = (name, color, w, d) => ({ name, color, w, d });
export const GEMS = [
  G('Hot Sauce Packet', '#ff6a3a', { addFire: 0.06 }, { resist: 0.06 }),
  G('Watch Battery', '#6cc4ff', { addShock: 0.06 }, { cdr: 0.025 }),
  G('Mouldy Lime', '#9be33a', { addToxic: 0.06 }, { regen: 0.6 }),
  G('Minibar Ice', '#bfefff', { addFrost: 0.06 }, { armorPct: 0.06 }),
  G('Cufflink Ruby', '#ff4a6a', { critDmg: 0.1 }, { hpPct: 0.04 }),
  G('Guitar Pick', '#d77bff', { atkSpd: 0.035 }, { moveSpd: 0.025 }),
  G('Gold Tooth', '#ffd34d', { crit: 0.02 }, { find: 0.07 }),
  G('SIM Card', '#e8e8e8', { minion: 0.08 }, { moxie: 8 }),
];
export const GEM_TIERS = ['Chipped', 'Polished', 'Flawless', 'Obscene'];
export const gemId = (g, t) => 1 + g * 4 + t; // 0 = empty
export const gemInfo = id => {
  const g = GEMS[(id - 1) >> 2], t = (id - 1) & 3, k = [1, 1.8, 2.8, 4][t];
  const sc = o => Object.fromEntries(Object.entries(o).map(([s, v]) => [s, v * k]));
  return { id, g: (id - 1) >> 2, t, name: `${GEM_TIERS[t]} ${g.name}`, color: g.color, w: sc(g.w), d: sc(g.d) };
};
export const MAX_GEM = GEMS.length * 4;

const PRE = ['Grimy', 'Trusty', 'Feral', 'Repossessed', 'Dented', 'Lucky', 'Contraband', 'Artisanal', 'Union-Made', 'Pre-Loved', 'Defiant', 'Liberated', 'Bootleg', 'Gentrified'];
const SUF = ['of the Underpass', 'of Spite', 'of Late Fees', 'of the Night Bus', 'of Mild Peril', 'of Collective Bargaining', 'of the Skip', 'of Audacity', 'of Overdraft', 'of Loitering', 'of the Commons'];
const RARE_A = ['Gutter', 'Rust', 'Cinder', 'Grudge', 'Havoc', 'Scrap', 'Dusk', 'Rubble', 'Static', 'Bramble', 'Vagrant', 'Ember'];
const RARE_B = ['bite', 'song', 'ward', 'howl', 'brand', 'coil', 'mantle', 'spark', 'knot', 'crown', 'reaver', 'shroud'];

const isOff = slot => slot === 'weapon' || slot === 'trinket' || slot === 'charm' || slot === 'hands';
export const gemMods = (id, slot) => { const g = gemInfo(id); return isOff(slot) ? g.w : g.d; };

function rollAffix(r, a, ilvl, q) {
  const [k, lo, hi, scale] = a;
  let v = (lo + (hi - lo) * r()) * q;
  if (scale) v *= 1 + ilvl * (k === 'hp' || k === 'armor' || k === 'regen' ? 0.12 : 0.035);
  return [k, roundStat(k, v)];
}
const roundStat = (k, v) => (['proj', 'minionCap', 'ranks', 'dodgeCh', 'flaskCh', 'pierce', 'bounce', 'brawn', 'hustle', 'brains', 'guts', 'cheek', 'allAttr', 'hp', 'armor', 'moxie'].includes(k) ? Math.max(1, Math.round(v)) : Math.round(v * 1000) / 1000);

export const baseValue = (slot, ilvl) => slot === 'weapon' ? 5 + ilvl * 1.8 : ['body'].includes(slot) ? 10 + ilvl * 4 : ['trinket', 'charm'].includes(slot) ? 0 : 5 + ilvl * 2.2;

const cache = new Map();
export function item(code) {
  const key = code.join(',');
  let it = cache.get(key);
  if (it) return it;
  const [seed, ilvl, r, b, up = 0, g1 = 0, g2 = 0, rs = 0, rn = 0] = code;
  const R = rng(seed), base = BASES[b], rar = RARITY[r], slot = base.slot;
  const q = rar.mult * (1 + up * 0.04);
  it = { code, key, seed, ilvl, r, b, up, slot, base: base.name, look: base.look, gems: [g1, g2], affixes: [], imp: {}, power: null, set: -1, sockets: 0 };
  const mainK = slot === 'weapon' ? 'dmg' : 'armor';
  const mv = baseValue(slot, ilvl) * rar.mult * (1 + up * 0.1) * R.range(0.9, 1.1);
  if (mv) it.imp[mainK] = Math.round(mv);
  for (const k in base.imp) {
    const flat = ['moxie', 'regen', 'allAttr'].includes(k);
    it.imp[k] = roundStat(k, base.imp[k] * (flat && k !== 'moxie' ? 1 + ilvl * 0.05 : 1) * (1 + up * 0.05));
  }
  const pool = AFFIXES.filter(a => !a[4] || a[4].includes(slot));
  let n = rar.affixes;
  if (r === 1 && R() < 0.4) n = 1;
  if (r === 2 && R() < 0.5) n = 3;
  if (r === 4) {
    const u = UNIQUES.filter(u => u.slot === slot); const pick = u[Math.floor(R() * u.length)];
    it.name = pick.name; it.power = pick.power; it.flavor = pick.flavor;
    const a = AFFIXES.find(a => a[0] === pick.stat) || [pick.stat, 2, 4, 1];
    it.affixes.push(rollAffix(R, a, ilvl, q * 1.3)); n--;
  } else if (r === 5) {
    const opts = SETS.map((s, i) => i).filter(i => SETS[i].pieces[slot]);
    it.set = opts[Math.floor(R() * opts.length)]; it.name = SETS[it.set].pieces[slot];
  } else if (r === 0) it.name = base.name;
  else if (r === 1) it.name = R() < 0.5 ? `${R.pick(PRE)} ${base.name}` : `${base.name} ${R.pick(SUF)}`;
  else it.name = `${R.pick(RARE_A)}${R.pick(RARE_B)}`;
  const fixed = it.affixes.length;
  const avail = pool.filter(a => !it.affixes.some(f => f[0] === a[0]));
  for (let i = 0; i < n; i++) {
    const a = avail.splice(Math.floor(R() * avail.length), 1)[0];
    it.affixes.push(rollAffix(R, a, ilvl, q));
  }
  if (r === 3 || (r >= 4 && R() < 0.35)) {
    const ex = EXOTIC.filter(a => a[4].includes(slot));
    if (ex.length) { const a = R.pick(ex); it.affixes.push([a[0], R.int(a[1], a[2]), 1]); }
    else it.affixes.push(rollAffix(R, ['dmgPct', 0.1, 0.16, 0], ilvl, q));
  }
  it.fixed = fixed;
  if (rn > 0 && rs >= fixed && rs < it.affixes.length && !it.affixes[rs][2]) {
    const RR = rng(hash(seed, rn, rs));
    const others = pool.filter(a => !it.affixes.some((f, i) => i !== rs && f[0] === a[0]));
    it.affixes[rs] = rollAffix(RR, RR.pick(others), ilvl, q);
  }
  it.sockets = r === 0 ? (R() < 0.3 ? 1 : 0) : r >= 3 ? (R() < 0.5 ? 2 : 1) : R() < 0.45 ? 1 : 0;
  if (['weapon', 'body'].includes(slot) && r >= 2) it.sockets = Math.max(1, it.sockets);
  it.mods = { ...it.imp };
  for (const [k, v] of it.affixes) it.mods[k] = (it.mods[k] || 0) + v;
  for (let i = 0; i < it.sockets; i++) if (it.gems[i]) for (const [k, v] of Object.entries(gemMods(it.gems[i], slot))) it.mods[k] = (it.mods[k] || 0) + v;
  it.value = Math.round((8 + ilvl * 4) * [1, 2, 4, 8, 14, 12][r] * (1 + up * 0.2));
  it.score = scoreItem(it);
  if (cache.size > 800) cache.clear();
  cache.set(key, it);
  return it;
}

const WEIGHT = { dmg: 3, hp: 0.35, armor: 0.5, regen: 4, moxie: 0.4, brawn: 1.2, hustle: 1.2, brains: 1.2, guts: 1.2, cheek: 1.2, allAttr: 5, proj: 25, minionCap: 12, ranks: 25, dodgeCh: 15, flaskCh: 12, pierce: 8, bounce: 8,
  crit: 300, leech: 900, dr: 350, evade: 300, killHeal: 400, cdr: 160, atkSpd: 150, thorns: 15, knock: 10, pickup: 8, greed: 30, find: 40 };
export function scoreItem(it) {
  let s = 0;
  for (const k in it.mods) s += it.mods[k] * (WEIGHT[k] ?? 90) * (WEIGHT[k] && ['dmg', 'hp', 'armor', 'regen', 'brawn', 'hustle', 'brains', 'guts', 'cheek', 'allAttr'].includes(k) ? 1 : 1 + it.ilvl * 0.08);
  return Math.round(s + (it.power ? 40 + it.ilvl * 3 : 0) + (it.set >= 0 ? 15 + it.ilvl : 0));
}

export function rollRarity(R, find = 0, min = 0, boost = 0) {
  const w = RARITY.map((r, i) => (i < min ? 0 : r.w * (i === 0 ? 1 / (1 + find + boost) : 1 + (find + boost) * i * 0.6)));
  return R.weighted([0, 1, 2, 3, 4, 5], i => w[i]);
}

export function makeItem(R, ilvl, { r, find = 0, min = 0, boost = 0, slot } = {}) {
  r ??= rollRarity(R, find, min, boost);
  let slots = Object.keys(BY_SLOT);
  if (r === 5) slots = slots.filter(s => SETS.some(S => S.pieces[s]));
  if (r === 4) slots = slots.filter(s => UNIQUES.some(u => u.slot === s));
  if (!slot || !slots.includes(slot)) slot = slot && r < 4 ? slot : R.weighted(slots, s => (s === 'weapon' ? 2.2 : 1));
  const b = R.pick(BY_SLOT[slot]);
  return [(R() * 2 ** 31) >>> 0, clamp(Math.round(ilvl), 1, 99), r, b, 0, 0, 0, 0, 0];
}

export const validCode = c => Array.isArray(c) && c.length === 9 && c.every(Number.isSafeInteger) &&
  c[0] >= 0 && c[0] < 2 ** 32 && c[1] >= 1 && c[1] <= 99 && c[2] >= 0 && c[2] < RARITY.length && c[3] >= 0 && c[3] < BASES.length &&
  c[4] >= 0 && c[4] <= T.loot.maxUpgrade && c[5] >= 0 && c[5] <= MAX_GEM && c[6] >= 0 && c[6] <= MAX_GEM && c[7] >= 0 && c[7] < 8 && c[8] >= 0 && c[8] < 1000;

// Compact text form for saves: 9 numbers in base 36.
export const packItem = c => (c ? c.map(n => n.toString(36)).join('.') : '');
export const unpackItem = s => { if (!s || typeof s !== 'string') return null; const c = s.split('.').map(x => parseInt(x, 36)); return validCode(c) ? c : null; };

export const upgradeCost = it => ({ scrip: Math.round(it.value * 0.8 + 20), scrap: 4 + it.up * 3 + it.r * 2, gilt: it.up >= 6 ? it.up - 5 : 0 });
export const rerollCost = it => ({ scrip: Math.round(it.value * 0.6 + 30), scrap: 6 + it.r * 3 + it.code[8] });
export const salvageValue = it => ({ scrap: [1, 3, 6, 12, 20, 18][it.r] + Math.floor(it.ilvl / 5) + it.up * 2, gilt: it.r >= 4 ? 2 : it.r === 3 ? 1 : 0 });
export const reforgeCost = it => ({ scrip: it.value * 3 + 100, scrap: 25, gilt: it.r >= 2 ? 3 : 1 });
export const withField = (c, i, v) => { const n = c.slice(); n[i] = v; return n; };


// Open contracts: a generated war fought month by month, after the sourcebook's conflict rules.
import { rng, clamp } from './util.js';

const d6 = r => 1 + Math.floor(r() * 6);
const roll = (r, n, add = 0) => { let s = add; for (let i = 0; i < n; i++) s += d6(r); return s; };

export const ADV = {
  space: ['Control of space', 'Orbit belongs to this side. Enemy drones and flyers, or faster sensor sweeps for you.'],
  terrain: ['Familiar terrain', 'Knows every ambush site. +1 to conflict checks.'],
  popular: ['Popular support', 'Recruits come easily. +1 to reinforcement rolls.'],
  dug: ['Dug in', 'Bunkers and caches. Strength losses are reduced by 1.'],
  tech: ['Superior equipment', 'Fields heavier, newer armor.'],
  capital: ['Planetary capital', 'Holds the seat of government. +1 to conflict checks.'],
  offworld: ['Offworld support', 'Backers abroad cover 1 point of mercenary cost.'],
  fanatic: ['Fanaticism', 'Troops never surrender. +1 to conflict checks.'],
  divided: ['Divided alliance', 'May split apart below half strength.'],
};

// [name, blurb, side A, side B]. side: [role, dice, bonus, advantages with the 1d6 needed]
const SEEDS = [
  ['Rebellion against the parent world', 'A colony is fighting to break from the older world that settled it.', ['Rebels', 2, 0, { terrain: 1, popular: 4, dug: 5 }], ['Parent world', 3, 0, { space: 1, tech: 1, capital: 3, offworld: 4 }]],
  ['Rebellion against offworld interests', 'Colonists want concessions from an offworld combine. Neither side wants the industry wrecked.', ['Rebels', 2, 0, { terrain: 1, capital: 3 }], ['Offworlders', 2, 0, { offworld: 4, capital: 5 }]],
  ['Trade war', 'The people who work the land and the people who sell its produce have stopped talking.', ['Workers', 2, 0, { terrain: 1 }], ['Traders', 1, 2, { space: 1, capital: 4 }]],
  ['Sectarian war', 'Two old faiths on one world, and each is sure the other must go.', ['One congregation', 2, 0, { fanatic: 4, capital: 4 }], ['Rival congregation', 2, 0, { fanatic: 4, capital: 5 }]],
  ['Territory war', 'One nation on this world means to take its neighbour\'s land.', ['Attackers', 3, 0, { tech: 4 }], ['Defenders', 2, 0, { dug: 5, popular: 4, capital: 5 }]],
  ['Invasion', 'Offworld troops have landed in force.', ['Invaders', 3, 2, { space: 1, capital: 6 }], ['Defenders', 3, 0, { terrain: 1, dug: 5, popular: 5, capital: 5 }]],
  ['Resource war', 'Two claimants are fighting over what lies under the ground.', ['Claimants', 2, 0, { dug: 5, offworld: 5 }], ['Rival claimants', 2, 0, { dug: 5, offworld: 5 }]],
  ['Peacekeeping', 'A fragile truce needs someone heavy standing between the parties.', ['Dissidents', 2, 0, { dug: 4, popular: 4 }], ['Peacekeepers', 2, 0, { offworld: 4, space: 1 }]],
  ['Failed coup', 'Part of the army tried to seize the government and did not quite manage it.', ['Coup forces', 3, 0, { tech: 4, popular: 3 }], ['Government', 3, 0, { capital: 4, popular: 4 }]],
  ['Civil war', 'The whole world has come apart.', ['Insurgents', 4, 0, { divided: 4 }], ['Loyalists', 4, 0, { divided: 4, capital: 3 }]],
];
const NAMES = ['Republicans', 'Federalists', 'Royalists', 'Separatists', 'League of Barons', 'Trade Federation', "Farmers' Union", "Citizens' Movement", 'Revolutionaries', 'Glorious Brotherhood', 'Freedom Party', 'Corporate Militia', 'Industry Alliance', 'Tripartite Alliance', 'Coastal Union', 'Highlanders', 'Southern States', 'North Star League', 'Terran Loyalists', 'Progressive Party', 'Mountain Partisans', 'Centralists', 'Treaty Forces', 'Western Alliance', 'Eastern Bloc', 'Stability Party', 'Moderate Alliance', "People's Party", 'Imperialists', 'Monarchists', 'Liberators'];
const WORLDS = ['Royce', 'New Kiev', "Green's World", 'Dunstan', 'Kalan', 'Aurore', 'Heliodorus', 'Monument Reach', 'Vestmark', 'Calder', 'Saint Aubyn', 'Terceira', 'Harrow', 'New Batavia', 'Ostrava', 'Lyonesse', 'Karsk', 'Valdivia', 'Marrow', 'Ithaca Secundus', 'Port Hallam', 'Sund', 'Erewhon', 'Cattaro'];
const MAPS = { farm: 'standard', hills: 'standard', forest: 'forest', jungle: 'jungle', river: 'standard', delta: 'swamp', desert: 'desert', mesa: 'desert', mountain: 'forest', frost: 'polar', coast: 'standard', city: 'urban', industry: 'urban', starport: 'desert' };
const SKIES = ['day', 'golden', 'dawn', 'dusk', 'overcast', 'rain', 'storm', 'fog', 'smoke', 'night'];
const MERCS = [['Drafted farmhands', 1, 0.5], ['Heliodorus Regiment', 2, 1], ["Broglie's Legion", 5, 2]];
export const SLAMMERS = { dm: 9, cost: 3 };

export const REFITS = [
  { id: 'cool', name: 'Nitrogen purge upgrade', cost: 300, text: 'Guns build 25% less heat.' },
  { id: 'plate', name: 'Iridium appliqué', cost: 400, text: '25% more hull.' },
  { id: 'sens', name: 'Wide-band sensor mast', cost: 300, text: 'Sensor sweep recharges twice as fast.' },
  { id: 'hogs', name: 'Dedicated rocket battery', cost: 500, text: 'Fire missions recharge 60% faster.' },
  { id: 'bore', name: 'Rebored main gun', cost: 600, text: '20% more damage.' },
  { id: 'wing', name: 'Veteran wingman', cost: 500, text: 'An extra combat car, and allies hit harder.' },
];

export function makeContract(seed) {
  const r = rng(seed * 7919 + 13);
  const age = r.pick(['old', 'middle', 'young']), gov = r.pick(['plain', 'plain', 'balkan', 'offworld']);
  const dm = (age === 'old' ? 2 : age === 'young' ? -2 : 0) + (gov === 'balkan' ? 2 : gov === 'offworld' ? -2 : 0);
  const si = clamp(roll(r, 2) + dm, 2, 11) - 2, S = SEEDS[si];
  const names = [...NAMES], pickName = () => names.splice(Math.floor(r() * names.length), 1)[0];
  const side = ([role, n, b, adv]) => { const str = roll(r, n, b) + 6; return { role, name: pickName(), str, tac: r.int(1, 3), adv: Object.keys(adv).filter(k => d6(r) >= adv[k]) }; };
  const A = side(S[2]), B = side(S[3]);
  // the weaker side usually does the hiring; peacekeepers always do
  let [us, them] = si === 7 ? [B, A] : A.str <= B.str ? [A, B] : [B, A];
  them.str = Math.max(them.str + 2, us.str + r.int(2, 7));
  const merc = MERCS[r.int(0, 2)];
  const tl = r.int(8, 13);
  const map = r.pick(Object.keys(MAPS));
  return { seed, world: r.pick(WORLDS), age, kind: S[0], blurb: S[1], us, them, merc: { name: merc[0], dm: merc[1], cost: merc[2] }, tl, map, pay: 200 + tl * 20 };
}

const KINDS = [
  { k: 'fight', bark: 'c_brief1', goal: 'Clear the hostiles from the ground ahead' },
  { k: 'take', bark: 'c_brief2', goal: 'Take the enemy position' },
  { k: 'defend', bark: 'c_brief3', goal: 'Hold the client outpost' },
  { k: 'escort', bark: 'c_brief4', goal: 'Escort the supply run' },
  { k: 'chase', bark: 'c_brief5', goal: 'Run down the scattering raiders' },
];

export function contractMission(C, month, up = 0) {
  const r = rng(C.seed * 31 + month * 977);
  const K = KINDS[(month + C.seed) % KINDS.length];
  const wet = C.map === 'delta' || C.map === 'jungle';
  const veh = wet || (K.k === 'chase' && r() < 0.5) || r() < 0.25 ? 'car' : 'tank';
  const tier = clamp((C.tl - 8) / 5 + (C.them.adv.includes('tech') ? 0.3 : 0) + month * 0.08 + (C.merc.dm > 2 ? 0.15 : 0), 0, 1.2);
  const light = C.map === 'delta' ? ['hover', 'inf', 'buzz'] : tier < 0.4 ? ['jeep', 'apc', 'inf', 'buzz'] : ['apc', 'ecar', 'rapier', 'buzz'];
  const heavy = C.map === 'delta' ? ['hover', 'ecar'] : tier < 0.4 ? ['t11', 't11', 'apc'] : tier < 0.8 ? ['t11', 'gladius', 'skorpion', 'laser'] : ['gladius', 'm1', 'laser', 'skorpion'];
  const force = (n, mix = 0.5) => { const f = {}; for (let i = 0; i < n; i++) { const t = r.pick(r() < mix ? heavy : light); f[t] = (f[t] || 0) + 1; } return f; };
  const n = 3 + Math.min(3, month) + (veh === 'car' ? -1 : 0);
  const phases = [];
  const open = r.int(0, 3);
  if (open === 0) phases.push({ k: 'fight', goal: 'Break through the picket line', foes: force(3, 0.3) });
  else if (open === 1) phases.push({ k: 'sweep', goal: 'Find and destroy the hidden outposts', foes: C.them.adv.includes('dug') ? { bunker: 2, buzz: 1 } : force(3, 0.2) });
  else if (open === 2 && C.them.adv.includes('space')) phases.push({ k: 'sky', goal: 'Clear enemy aircraft from the sky', foes: { flyer: 3, drone: 2 } });
  else phases.push({ k: 'run', goal: 'Push through the contested belt', foes: { ...force(3, 0.3), ...(r() < 0.4 ? { mines: 1 } : {}) } });
  const main = { k: K.k, goal: K.goal, foes: force(n) };
  if (K.k === 'defend') { main.secs = 35; main.objName = 'Client outpost'; }
  if (K.k === 'take') { main.foes = force(n - 1); main.foes[tier > 0.7 && veh === 'tank' ? 'bastion' : 'bunker'] = 1; }
  if (K.k === 'chase') main.foes = C.map === 'delta' ? { hover: 2 } : { [r.pick(heavy)]: 1, [r.pick(light.filter(t => t !== 'inf' && t !== 'buzz'))]: 2 };
  if (K.k === 'fight' && tier > 0.6 && veh === 'tank' && r() < 0.5) main.foes.sabre = 1;
  if (K.k === 'escort') main.foes = force(Math.max(3, n - 1), 0.3);
  phases.push(main);
  const crit = month % 3 === 2;
  if (crit) phases.push({ k: 'hold', goal: 'Hold what you have won', secs: 30, foes: force(5) });
  const has = id => !!(up & (1 << REFITS.findIndex(x => x.id === id)));
  const allies = veh === 'car' ? ['car', 'skimmer'] : ['tank', 'car']; if (has('wing')) allies.push('car');
  return {
    id: 'contract', index: -1, title: `${C.world}, month ${month + 1}`, seed: (C.seed * 131 + month * 17) >>> 0, map: C.map,
    sky: C.map === 'desert' && r() < 0.4 ? 'dust' : r.pick(SKIES), camo: MAPS[C.map], foe: C.them.name, veh, vehName: 'Anvil', a4: has('plate'),
    allies, opts: {}, dmgK: 0.75 + month * 0.05, rateK: 0.9 + month * 0.03, foeK: 0.95 + month * 0.05, noSurrender: C.them.adv.includes('fanatic'),
    hpK: has('plate') ? 1.25 : 1, moon: C.seed % 3 === 0 ? 0.8 : 0, phases, bark: K.bark, critical: crit,
    mods: { coolK: has('cool') ? 0.75 : 1, sweepK: (has('sens') ? 0.5 : 1) * (C.us.adv.includes('space') ? 0.7 : 1), artyBoost: has('hogs') ? 1.6 : 1, dmgK: has('bore') ? 1.2 : 1, allyK: has('wing') ? 1.5 : 1 },
  };
}

// How a mission went, as a modifier to the month's conflict check.
export function missionDM(won, stats, critical) {
  let dm = won ? (stats.deaths === 0 && stats.taken < 300 ? 2 : stats.deaths > 1 ? 0 : 1) : -1;
  if (critical) dm += won ? 1 : -1;
  return dm;
}

const LOSS = [[2, 2], [1, 2], [1, 3], [1, 3], [1, 4], [0, 5]]; // [winner, loser] by margin

// One month of war. Strengths are whole numbers. The player's result counts double so that it matters.
export function resolveMonth(C, month, a, b, dm) {
  const r = rng(C.seed * 101 + month * 7919 + 5);
  const bonus = s => ['terrain', 'capital', 'fanatic'].filter(k => s.adv.includes(k)).length;
  const ra = roll(r, 2), rb = roll(r, 2);
  const ta = ra + a + 4 + SLAMMERS.dm + dm * 2 + bonus(C.us), tb = rb + b + C.them.tac + C.merc.dm + bonus(C.them);
  const diff = ta - tb, [lw, ll] = LOSS[Math.min(5, Math.abs(diff))];
  let la = diff >= 0 ? lw : ll, lb = diff >= 0 ? ll : lw;
  if (C.us.adv.includes('dug')) la = Math.max(0, la - 1);
  if (C.them.adv.includes('dug')) lb = Math.max(0, lb - 1);
  const costA = SLAMMERS.cost - (C.us.adv.includes('offworld') ? 1 : 0), costB = Math.ceil(C.merc.cost) - (C.them.adv.includes('offworld') ? 1 : 0);
  let na = a - la - costA, nb = b - lb - costB;
  const notes = [];
  const after = (s, v, start) => {
    if (s.adv.includes('divided') && v < start / 2 && v > 0 && roll(r, 2) >= 8) { v = Math.ceil(v / 2); notes.push(`The ${s.name} split apart.`); }
    if (v >= 1) { if (roll(r, 2) + (s.adv.includes('popular') ? 1 : 0) >= 8) v++; return [v, false]; }
    return roll(r, 2) < 8 ? [0, true] : [1, false];
  };
  let outA, outB;
  [na, outA] = after(C.us, na, C.us.str); [nb, outB] = after(C.them, nb, C.them.str);
  let result = outB ? 'won' : outA ? 'lost' : null;
  if (!result && month >= 11) result = na >= nb ? 'won' : 'lost';
  const pay = C.pay + (dm > 0 ? dm * 50 : 0) + (result === 'won' ? 500 : 0);
  return { ta, tb, diff, la, lb, costA, costB, a: clamp(na, 0, 999), b: clamp(nb, 0, 999), result, notes, pay, dm };
}

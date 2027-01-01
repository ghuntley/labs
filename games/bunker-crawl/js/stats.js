// Stat vocabulary shared by gear, talents, traits, implants and camp perks.
// kind: 'f' flat, 'p' fraction shown as percent, 'n' whole count.
const S = (label, kind = 'p', group = 'off') => ({ label, kind, group });

export const ATTRS = ['brawn', 'hustle', 'brains', 'guts', 'cheek'];
export const ATTR_INFO = {
  brawn: { name: 'Brawn', desc: '+0.6% melee damage, +0.2% all damage and +1 armour per point.' },
  hustle: { name: 'Hustle', desc: '+0.6% ranged damage, +0.2% attack speed and +0.1% crit chance per point.' },
  brains: { name: 'Brains', desc: '+0.6% elemental damage, +0.5 Moxie and +0.1% cooldown recovery per point.' },
  guts: { name: 'Guts', desc: '+4 health, +0.4% health and +0.1% damage reduction per point.' },
  cheek: { name: 'Cheek', desc: '+0.8% minion damage, +0.4% loot quality and +0.3% crit damage per point.' },
};

export const ELEMENTS = {
  phys: { name: 'Physical', color: '#e8dcc8', status: 'bleed' },
  fire: { name: 'Fire', color: '#ff7a2a', status: 'burn' },
  shock: { name: 'Shock', color: '#7cc8ff', status: 'jolt' },
  toxic: { name: 'Toxic', color: '#9be33a', status: 'poison' },
  frost: { name: 'Frost', color: '#a8ecff', status: 'chill' },
  sonic: { name: 'Sonic', color: '#e07bff', status: 'daze' },
};

export const STATUS = {
  burn: { name: 'Burning', color: '#ff7a2a', dot: 0.25, dur: 3 },
  poison: { name: 'Poisoned', color: '#9be33a', dot: 0.12, dur: 5, stack: 5 },
  bleed: { name: 'Bleeding', color: '#e0403a', dot: 0.18, dur: 4, stack: 3 },
  chill: { name: 'Chilled', color: '#a8ecff', slow: 0.4, dur: 3 },
  freeze: { name: 'Frozen', color: '#d8f6ff', stop: true, dur: 1.5 },
  stun: { name: 'Stunned', color: '#ffe066', stop: true, dur: 1.2 },
  jolt: { name: 'Jolted', color: '#7cc8ff', vuln: 0.12, dur: 3 },
  daze: { name: 'Dazed', color: '#e07bff', weak: 0.25, dur: 4 },
  mark: { name: 'Audited', color: '#ffd34d', vuln: 0.25, dur: 5 },
  fear: { name: 'Terrified', color: '#c9a0ff', fear: true, dur: 2 },
  taunt: { name: 'Taunted', color: '#ff9a6a', dur: 3 },
  root: { name: 'Taped', color: '#c8c8c8', root: true, dur: 2 },
};

export const STATS = {
  brawn: S('Brawn', 'f', 'attr'), hustle: S('Hustle', 'f', 'attr'), brains: S('Brains', 'f', 'attr'),
  guts: S('Guts', 'f', 'attr'), cheek: S('Cheek', 'f', 'attr'), allAttr: S('All attributes', 'f', 'attr'),

  dmg: S('Damage', 'f'), dmgPct: S('Damage'), melee: S('Melee damage'), ranged: S('Ranged damage'),
  atkSpd: S('Attack speed'), crit: S('Crit chance'), critDmg: S('Crit damage'),
  phys: S('Physical damage'), fire: S('Fire damage'), shock: S('Shock damage'), toxic: S('Toxic damage'),
  frost: S('Frost damage'), sonic: S('Sonic damage'), elem: S('Elemental damage'),
  dot: S('Damage over time'), area: S('Area size'), cdr: S('Cooldown recovery'),
  elite: S('Damage to elites'), execute: S('Damage to wounded foes'), opener: S('Damage to healthy foes'),
  berserk: S('Damage while wounded'), statusCh: S('Status chance'), statusDur: S('Status duration'),
  proj: S('Extra projectiles', 'n'), pierce: S('Pierce', 'n'), bounce: S('Chain bounces', 'n'),
  knock: S('Knockback'), basic: S('Basic attack damage'), skill: S('Skill damage'),
  addFire: S('Added fire damage'), addShock: S('Added shock damage'), addToxic: S('Added toxic damage'), addFrost: S('Added frost damage'),

  minion: S('Minion damage', 'p', 'min'), minionHp: S('Minion health', 'p', 'min'), minionCap: S('Minion limit', 'n', 'min'),
  minionSpd: S('Minion speed', 'p', 'min'), pet: S('Companion power', 'p', 'min'),

  hp: S('Health', 'f', 'def'), hpPct: S('Health', 'p', 'def'), armor: S('Armour', 'f', 'def'), armorPct: S('Armour', 'p', 'def'),
  dr: S('Damage reduction', 'p', 'def'), evade: S('Evasion', 'p', 'def'), regen: S('Health per second', 'f', 'def'),
  leech: S('Life steal', 'p', 'def'), killHeal: S('Health on kill', 'p', 'def'), thorns: S('Thorns', 'p', 'def'),
  heal: S('Healing received', 'p', 'def'), barrier: S('Barrier strength', 'p', 'def'), resist: S('Hazard resistance', 'p', 'def'),

  moxie: S('Max Moxie', 'f', 'util'), moxieRegen: S('Moxie regeneration', 'p', 'util'), thrift: S('Moxie cost reduction', 'p', 'util'),
  moveSpd: S('Move speed', 'p', 'util'), dodgeCh: S('Dodge charges', 'n', 'util'), dodgeCd: S('Dodge recovery', 'p', 'util'),
  flaskCh: S('Flask charges', 'n', 'util'), flaskPow: S('Flask potency', 'p', 'util'),
  find: S('Loot quality', 'p', 'util'), greed: S('Scrip found', 'p', 'util'), xp: S('Experience', 'p', 'util'),
  rampage: S('Rampage gain', 'p', 'util'), pickup: S('Pickup range', 'p', 'util'), ranks: S('Ranks to all skills', 'n', 'util'),
  chainB: S('Combo chain bonus', 'p', 'util'),
};

export function fmtStat(k, v) {
  const s = STATS[k]; if (!s) return k;
  const sign = v < 0 ? '−' : '+';
  const a = Math.abs(v);
  if (s.kind === 'p') { const p = a * 100; return `${sign}${p < 10 && p % 1 ? p.toFixed(1) : Math.round(p)}% ${s.label}`; }
  return `${sign}${a < 10 && a % 1 ? a.toFixed(1) : Math.round(a)} ${s.label}`;
}

export function addMods(into, mods, mult = 1) {
  if (mods) for (const k in mods) into[k] = (into[k] || 0) + mods[k] * mult;
  return into;
}

// Unique rule-bending powers. Granted by One-Percent gear, keystones, implants and sets.
export const POWERS = {
  corpsePop: { name: 'Severance Package', desc: 'Slain foes burst for 60% damage around them.' },
  dodgeNova: { name: 'Slippery When Wet', desc: 'Dodging releases a shockwave for 120% damage.' },
  critZap: { name: 'Insider Trading', desc: 'Critical hits arc lightning to 3 nearby foes.' },
  echo: { name: 'Buy One Get One', desc: 'Skills have a 25% chance to fire twice.' },
  twinCast: { name: 'Shell Company', desc: 'Every fourth skill costs nothing and recharges instantly.' },
  burnSpread: { name: 'Contagious Enthusiasm', desc: 'Burning and poisoned foes spread their misery when they die.' },
  orbitBlades: { name: 'Revolving Credit', desc: 'Two hubcaps orbit you, cutting anything close.' },
  overkill: { name: 'Golden Parachute', desc: 'Overhealing becomes a barrier up to 40% of your health.' },
  thornNova: { name: 'Customer Complaints', desc: 'Every 5th hit you take triggers a stunning rant.' },
  cheatDeath: { name: 'Too Big To Fail', desc: 'Once every 90 seconds, a lethal hit leaves you at 40% health.' },
  minionBoom: { name: 'Gig Economy', desc: 'Your minions explode when they expire.' },
  flaskNova: { name: 'Hair of the Dog', desc: 'Drinking your flask blasts nearby foes away.' },
  momentum: { name: 'Hostile Commute', desc: 'Moving builds Momentum: up to +40% damage on your next skill.' },
  frostShatter: { name: 'Asset Freeze', desc: 'Chilled foes that die shatter for frost damage.' },
  glassCannon: { name: 'Leveraged Buyout', desc: '+60% damage, −30% health.' },
  vampire: { name: 'Rent Extraction', desc: 'Life steal doubled. Flasks heal half as much.' },
  hoarder: { name: 'Offshore Account', desc: '+1% damage per 500 scrip carried, up to +40%.' },
  lonewolf: { name: 'Self-Made', desc: '+35% damage while you have no minions out.' },
  swarm: { name: 'Unionise', desc: '+4% damage for each active minion, up to +40%.' },
  pyromaniac: { name: 'Controlled Burn', desc: 'Leave a trail of fire while you move.' },
  staticField: { name: 'Live Wire', desc: 'Zap a nearby foe every second.' },
  executioner: { name: 'Downsizing', desc: 'Non-elite foes below 15% health are let go immediately.' },
  chainMaster: { name: 'Vertical Integration', desc: 'Combo chains stack twice as high.' },
  rampageLord: { name: 'Quantitative Easing', desc: 'Rampage lasts 5 seconds longer and kills extend it.' },
  turretPlus: { name: 'Franchise Model', desc: '+1 turret and decoy limit. Turrets last 50% longer.' },
  bigGame: { name: 'Eat the Rich', desc: '+30% damage to elites and bosses.' },
  scavenger: { name: 'Finders Keepers', desc: 'Picking up scrip restores 2 Moxie and 1% health.' },
  bulwark: { name: 'Gated Community', desc: 'Standing still grants 30% damage reduction.' },
  openingAct: { name: 'Surprise Audit', desc: 'Your first hit on each foe is always critical.' },
  splitShot: { name: 'Stock Split', desc: 'Projectiles split in two on their first hit.' },
};

// Content: weapons (classes), abilities, talents, foes, waves, wares and boons.

export const TITLE = 'Tusk & Chain';

// dmg / heal are multiples of the hero's power. cost < 0 generates resource.
export const CLASSES = [
  {
    id: 'axe', name: 'Greataxe', title: 'Ravager', role: 'Vanguard', attr: 'Strength', res: 'rage', color: '#d8643a',
    blurb: 'Wade in first. Every blow you land or take stokes your Rage.',
    hp: 1600, armor: 0.3, power: 108, range: 3.2, swing: 2.0, auto: 0.55, threat: 3.2, regen: 0, melee: true,
    abilities: [
      { id: 'hew', name: 'Hewing Strike', lvl: 1, cost: -18, cd: 0, kind: 'strike', dmg: 1.4, anim: 'slash', desc: 'A brutal chop. Builds 18 Rage.' },
      { id: 'rush', name: 'Skull Rush', lvl: 1, cost: -20, cd: 10, kind: 'charge', dmg: 0.9, range: 24, stun: 1.2, gcd: false, anim: 'charge', desc: 'Charge an enemy, stunning it for 1.2 sec and interrupting its cast. Builds 20 Rage.' },
      { id: 'cleave', name: 'Reaping Cleave', lvl: 2, cost: 30, cd: 0, kind: 'cone', dmg: 1.7, radius: 5.5, arc: 150, anim: 'sweep', desc: 'Sweep through every enemy in front of you.' },
      { id: 'bellow', name: 'War Bellow', lvl: 3, cost: 0, cd: 16, kind: 'shout', radius: 12, buff: 'bulwark', dur: 6, anim: 'roar', desc: 'Taunt all nearby enemies and take 40% less damage for 6 sec.' },
      { id: 'whirl', name: 'Whirlwind', lvl: 5, cost: 40, cd: 7, kind: 'nova', dmg: 2.6, radius: 6.5, anim: 'spin', desc: 'Spin in a storm of iron, striking all enemies around you.' },
      { id: 'avatar', name: 'Avatar of Ruin', lvl: 7, cost: 0, cd: 60, kind: 'self', buff: 'avatar', dur: 12, gcd: false, anim: 'roar', desc: 'Become a colossus. Deal 40% more damage and heal for 20% of it for 12 sec.' },
    ],
    talents: [
      [{ id: 'bloodthirst', name: 'Bloodthirst', desc: 'Hewing Strike heals you for 3% of your health.' }, { id: 'massacre', name: 'Massacre', desc: 'Reaping Cleave costs 10 less Rage and reaches 2 m further.' }],
      [{ id: 'unbroken', name: 'Unbroken', desc: 'War Bellow also shields you for 20% of your health.' }, { id: 'juggernaut', name: 'Juggernaut', desc: 'Skull Rush recharges in 5 sec and stuns everyone near the impact.' }],
      [{ id: 'maelstrom', name: 'Maelstrom', desc: 'Whirlwind pulls enemies in and refunds 20 Rage.' }, { id: 'endless', name: 'Endless Ruin', desc: 'Avatar of Ruin lasts 6 sec longer and recharges 20 sec faster.' }],
    ],
  },
  {
    id: 'fang', name: 'Twin Fangs', title: 'Stalker', role: 'Assassin', attr: 'Agility', res: 'energy', color: '#e0c040',
    blurb: 'Strike from the shadows. Build combo points, then cash them in.',
    hp: 1100, armor: 0.2, power: 106, range: 3.2, swing: 1.2, auto: 0.36, threat: 0.8, regen: 13, crit: 0.12, melee: true, combo: true,
    abilities: [
      { id: 'cut', name: 'Twin Cut', lvl: 1, cost: 30, cd: 0, kind: 'strike', dmg: 0.95, cp: 1, hits: 2, anim: 'twin', desc: 'Slash with both fangs. Awards 1 combo point.' },
      { id: 'step', name: 'Shadowstep', lvl: 1, cost: 0, cd: 10, kind: 'blink', range: 26, cp: 1, buff: 'ambush', dur: 5, gcd: false, anim: 'blink', desc: 'Step through shadow behind your target. Your next strike is a sure critical. Awards 1 combo point.' },
      { id: 'evisc', name: 'Gutting Blow', lvl: 2, cost: 25, cd: 0, kind: 'strike', dmg: 0.62, finisher: true, anim: 'stab', desc: 'Finisher. Deals heavy damage for each combo point spent.' },
      { id: 'fan', name: 'Venom Fan', lvl: 3, cost: 35, cd: 6, kind: 'nova', dmg: 0.9, radius: 6.5, dot: 'venom', cp: 1, anim: 'spin', desc: 'Fling poisoned blades at all nearby enemies. Awards 1 combo point.' },
      { id: 'veil', name: 'Smoke Veil', lvl: 5, cost: 0, cd: 20, kind: 'self', buff: 'veil', dur: 5, gcd: false, anim: 'cast', desc: 'Vanish in smoke. Enemies lose interest and you dodge 75% of attacks for 5 sec.' },
      { id: 'frenzy', name: 'Red Frenzy', lvl: 7, cost: 0, cd: 50, kind: 'self', buff: 'frenzy', dur: 10, gcd: false, anim: 'roar', desc: 'Attack 40% faster and regenerate double Energy for 10 sec.' },
    ],
    talents: [
      [{ id: 'serrated', name: 'Serrated Edge', desc: 'Critical Twin Cuts award an extra combo point.' }, { id: 'opportunist', name: 'Opportunist', desc: 'Gutting Blow refunds 2 combo points when it kills.' }],
      [{ id: 'nightstalker', name: 'Night Stalker', desc: 'Shadowstep recharges in 5 sec and restores 30 Energy.' }, { id: 'plague', name: 'Plaguebearer', desc: 'Venom deals double damage and Venom Fan reaches 2 m further.' }],
      [{ id: 'phantom', name: 'Phantom', desc: 'While veiled you deal 50% more damage.' }, { id: 'bloodlust', name: 'Insatiable', desc: 'Kills extend Red Frenzy by 2 sec and restore 5% health.' }],
    ],
  },
  {
    id: 'bow', name: 'Warbow', title: 'Hunter', role: 'Marksman', attr: 'Agility', res: 'focus', color: '#78b850',
    blurb: 'Keep your distance and pick them apart. Quick shots feed the heavy ones.',
    hp: 1000, armor: 0.15, power: 100, range: 28, swing: 2.0, auto: 0.5, threat: 0.9, regen: 6, crit: 0.08,
    abilities: [
      { id: 'quick', name: 'Quick Shot', lvl: 1, cost: -15, cd: 0, kind: 'shot', dmg: 0.95, proj: 'arrow', anim: 'shoot', desc: 'Loose a swift arrow. Builds 15 Focus.' },
      { id: 'pierce', name: 'Heartseeker', lvl: 1, cost: 35, cd: 0, cast: 1.2, kind: 'line', dmg: 2.4, width: 2.2, proj: 'heavy', anim: 'aim', desc: 'A drawn shot that punches through every enemy in its path.' },
      { id: 'volley', name: 'Scatter Volley', lvl: 2, cost: 30, cd: 5, kind: 'multi', dmg: 1.35, radius: 8, count: 6, proj: 'arrow', anim: 'shoot', desc: 'Fire at your target and up to five enemies near it.' },
      { id: 'leap', name: 'Disengage', lvl: 3, cost: -20, cd: 12, kind: 'leap', dist: 11, gcd: false, anim: 'leap', desc: 'Leap backwards, leaving a frost trap that freezes enemies for 3 sec.' },
      { id: 'sting', name: 'Adder Sting', lvl: 5, cost: 20, cd: 4, kind: 'shot', dmg: 0.6, dot: 'sting', proj: 'venom', anim: 'shoot', desc: 'Poison the target over 8 sec. If it dies, the venom leaps to two others.' },
      { id: 'rain', name: 'Rain of Embers', lvl: 7, cost: 30, cd: 45, kind: 'ground', dmg: 0.6, radius: 8, dur: 6, zone: 'embers', anim: 'skyward', desc: 'Burning arrows fall on the target area for 6 sec.' },
    ],
    talents: [
      [{ id: 'deadeye', name: 'Deadeye', desc: 'Heartseeker casts 30% faster and gains 20% critical chance.' }, { id: 'fletcher', name: 'Fletcher', desc: 'Quick Shot builds 8 more Focus and deals 25% more damage.' }],
      [{ id: 'barrage', name: 'Barrage', desc: 'Scatter Volley hits three more targets and recharges 2 sec faster.' }, { id: 'trapper', name: 'Trapper', desc: 'Disengage recharges in 7 sec and its trap also burns for heavy damage.' }],
      [{ id: 'wildfire', name: 'Wildfire', desc: 'Rain of Embers is 50% wider and recharges 15 sec faster.' }, { id: 'contagion', name: 'Contagion', desc: 'Adder Sting strikes three targets at once.' }],
    ],
  },
  {
    id: 'staff', name: 'Spirit Staff', title: 'Seer', role: 'Mender', attr: 'Spirit', res: 'mana', color: '#48a8e8',
    blurb: 'Call the storm and mend your kin. The ancestors answer.',
    hp: 1000, armor: 0.12, power: 100, range: 26, swing: 2.4, auto: 0.3, threat: 0.8, regen: 3.2,
    abilities: [
      { id: 'bolt', name: 'Storm Bolt', lvl: 1, cost: -4, cd: 0, cast: 1.0, kind: 'shot', dmg: 1.75, proj: 'bolt', anim: 'cast', desc: 'Hurl lightning at an enemy. Restores 4 Mana.' },
      { id: 'mend', name: 'Mending Tide', lvl: 1, cost: 14, cd: 0, cast: 0.9, kind: 'heal', heal: 3.6, range: 30, anim: 'cast', desc: 'Heal a friendly target, or the most wounded ally if you target an enemy.' },
      { id: 'chain', name: 'Chain Lightning', lvl: 2, cost: 12, cd: 6, kind: 'chain', dmg: 1.7, count: 5, radius: 10, anim: 'thrust', desc: 'Lightning that leaps to four more enemies.' },
      { id: 'totem', name: 'Spring Totem', lvl: 3, cost: 15, cd: 16, kind: 'ground', self: true, heal: 0.75, radius: 10, dur: 10, zone: 'spring', anim: 'slam', desc: 'Plant a totem that heals nearby allies and slows enemies for 10 sec.' },
      { id: 'wolves', name: 'Spirit Pack', lvl: 5, cost: 15, cd: 30, kind: 'summon', count: 2, dur: 16, anim: 'roar', desc: 'Summon two spirit wolves to fight beside you for 16 sec.' },
      { id: 'ancestors', name: 'Wrath of Ancestors', lvl: 7, cost: 20, cd: 50, kind: 'nova', dmg: 3.5, heal: 5, radius: 14, anim: 'skyward', desc: 'The ancestors descend, healing every ally and smiting enemies around you.' },
    ],
    talents: [
      [{ id: 'riptide', name: 'Riptide', desc: 'Mending Tide is instant but recharges in 3 sec and heals 20% more.' }, { id: 'overload', name: 'Overload', desc: 'Storm Bolt has a 35% chance to strike twice.' }],
      [{ id: 'conduit', name: 'Conduit', desc: 'Each leap of Chain Lightning heals the most wounded ally.' }, { id: 'stoneskin', name: 'Stoneskin Totem', desc: 'Allies near your Spring Totem take 25% less damage.' }],
      [{ id: 'alpha', name: 'Pack Alpha', desc: 'Spirit Pack calls a third wolf and all wolves hit 30% harder.' }, { id: 'rebirth', name: 'Second Breath', desc: 'Wrath of Ancestors raises fallen allies and recharges 15 sec faster.' }],
    ],
  },
];
export const TALENT_LEVELS = [4, 8, 11];

// Shared by every gladiator.
export const COMMON = [
  { id: 'lash', name: 'Chain Lash', lvl: 1, cost: 0, cd: 12, kind: 'interrupt', dmg: 0.4, range: 18, gcd: false, anim: 'throw', desc: 'Lash out with your broken chain, interrupting a spell and silencing the caster for 3 sec.' },
  { id: 'roll', name: 'Evade', lvl: 1, cost: 0, cd: 5, kind: 'roll', gcd: false, anim: 'roll', desc: 'Tumble aside, avoiding harm. Evading just before a blow lands pleases the crowd.' },
  { id: 'potion', name: 'Bloodroot Draught', lvl: 1, cost: 0, cd: 40, kind: 'potion', gcd: false, anim: 'drink', desc: 'Restore 40% of your health.' },
  { id: 'scroll', name: 'War Scroll', lvl: 1, cost: 0, cd: 3, kind: 'scroll', gcd: false, anim: 'cast', desc: 'Read your readied war scroll.' },
];

export const BUFFS = {
  bulwark: { name: 'Bulwark', taken: -0.4, icon: 'bellow' },
  avatar: { name: 'Avatar of Ruin', dealt: 0.4, leech: 0.2, scale: 1.25, icon: 'avatar' },
  ambush: { name: 'Ambush', icon: 'step' },
  veil: { name: 'Smoke Veil', dodge: 0.75, icon: 'veil' },
  frenzy: { name: 'Red Frenzy', haste: 0.4, regen: 1, icon: 'frenzy' },
  roar: { name: "Crowd's Roar", dealt: 0.3, haste: 0.2, speed: 0.15, icon: 'roar' },
  ironskin: { name: 'Ironskin', taken: -0.5, icon: 'ironskin' },
  stoneskin: { name: 'Stoneskin', taken: -0.25, icon: 'totem' },
  second: { name: 'Second Wind', dealt: 0.25, haste: 0.25, icon: 'roll' },
  // harmful
  venom: { name: 'Venom', dot: 0.35, dur: 6, bad: true, icon: 'fan' },
  sting: { name: 'Adder Sting', dot: 0.55, dur: 8, bad: true, icon: 'sting' },
  burn: { name: 'Burning', dot: 0.4, dur: 4, bad: true, icon: 'rain' },
  stun: { name: 'Stunned', stun: true, bad: true, icon: 'rush' },
  frozen: { name: 'Frozen', stun: true, bad: true, icon: 'leap' },
  slow: { name: 'Slowed', speed: -0.45, bad: true, icon: 'totem' },
  silenced: { name: 'Silenced', bad: true, icon: 'lash' },
  taunt: { name: 'Taunted', bad: true, icon: 'bellow' },
  sunder: { name: 'Exposed', taken: 0.15, bad: true, icon: 'hew' },
  // on heroes
  poison: { name: 'Spider Poison', dotPct: 0.02, dur: 6, bad: true, icon: 'fan' },
  web: { name: 'Webbed', root: true, bad: true, icon: 'web' },
  chilled: { name: 'Hamstrung', speed: -0.4, bad: true, icon: 'cut' },
  dazed: { name: 'Dazed', stun: true, bad: true, icon: 'rush' },
  scorch: { name: 'Scorched', dotPct: 0.025, dur: 4, bad: true, icon: 'rain' },
  enrage: { name: 'Enraged', dealt: 0.3, haste: 0.3, speed: 0.15, icon: 'frenzy' },
  zeal: { name: 'Zeal', dealt: 0.35, taken: -0.2, icon: 'holy' },
  ward: { name: 'Warded', taken: -0.9, icon: 'ironskin' },
};

// ------------------------------------------------------------------ foes
// hp and dmg are for wave 1 with four heroes; the sim scales them.
export const FOES = {
  wolf: { name: 'Pit Wolf', model: 'wolf', hp: 1300, dmg: 153, speed: 8.2, range: 2.2, swing: 1.4, r: 0.8, scale: 0.95, xp: 10, skills: ['pounce'] },
  spider: { name: 'Broodling', model: 'spider', hp: 950, dmg: 108, speed: 7.6, range: 2.0, swing: 1.3, r: 0.8, scale: 0.8, xp: 8, onHit: 'poison' },
  spitter: { name: 'Venom Spitter', model: 'spider', hp: 1150, dmg: 135, speed: 6, range: 16, swing: 2.4, r: 0.9, scale: 1.0, xp: 12, proj: 'spit', tint: [0.7, 1.3, 0.6], skills: ['web', 'acid'] },
  bloat: { name: 'Bloated Tick', model: 'spider', hp: 750, dmg: 0, speed: 7, range: 2.5, swing: 9, r: 0.9, scale: 1.05, xp: 10, tint: [1.6, 0.8, 0.5], skills: ['burst'], volatile: true },
  footman: { name: 'Gaol Footman', model: 'human', look: 'footman', hp: 2000, dmg: 189, speed: 6, range: 2.4, swing: 1.9, r: 0.7, scale: 1.08, xp: 14, skills: ['bash'] },
  archer: { name: 'Gaol Arbalist', model: 'human', look: 'archer', hp: 1400, dmg: 171, speed: 6, range: 20, swing: 2.4, r: 0.7, scale: 1.05, xp: 14, proj: 'bolt_x', skills: ['snipe'] },
  priest: { name: 'Sun Chaplain', model: 'human', look: 'priest', hp: 1600, dmg: 135, speed: 5.6, range: 18, swing: 2.6, r: 0.7, scale: 1.08, xp: 18, proj: 'holy', skills: ['mendfoe', 'zeal'] },
  knight: { name: 'Iron Justicar', model: 'human', look: 'knight', hp: 6500, dmg: 338, speed: 5.4, range: 3, swing: 2.3, r: 1.0, scale: 1.4, xp: 45, elite: true, skills: ['cleave', 'charge'] },
  ogre: { name: 'Pit Ogre', model: 'ogre', hp: 7500, dmg: 382, speed: 5, range: 3.6, swing: 2.6, r: 1.4, scale: 1.05, xp: 50, elite: true, skills: ['slam', 'boulder'] },
  cinder: { name: 'Cinderling', model: 'colossus', hp: 2100, dmg: 202, speed: 6.2, range: 2.6, swing: 1.8, r: 0.9, scale: 0.5, xp: 16, onHit: 'scorch', skills: ['flare'] },

  // bosses
  alpha: { name: 'Gorrmaw', title: 'the Moonless', model: 'wolf', hp: 36000, dmg: 300, speed: 8, range: 4.5, swing: 2.0, r: 2.2, scale: 2.5, xp: 200, boss: true, tint: [0.5, 0.52, 0.62], skills: ['maul', 'hunt', 'howl'] },
  brood: { name: 'Mother Skitterax', title: 'Queen Below', model: 'spider', hp: 34000, dmg: 280, speed: 6.5, range: 5, swing: 2.0, r: 2.8, scale: 3.0, xp: 200, boss: true, tint: [1.1, 0.7, 0.9], skills: ['impale', 'acidrain', 'broodcall'] },
  grukk: { name: 'Grukk Two-Scar', title: 'Champion of the Pit', model: 'ogre', hp: 60500, dmg: 432, speed: 5.8, range: 5, swing: 2.4, r: 2.4, scale: 1.75, xp: 260, boss: true, tint: [1.2, 0.85, 0.62], skills: ['quake', 'rampage', 'boulders', 'tantrum'] },
  justicar: { name: 'High Justicar Orsolya', title: 'Hand of the Sun', model: 'human', look: 'justicar', hp: 60500, dmg: 396, speed: 6, range: 4.5, swing: 2.2, r: 1.8, scale: 2.2, xp: 260, boss: true, skills: ['judgement', 'consecrate', 'sunfall', 'crusade'] },
  colossus: { name: 'Kharzul', title: 'the Cinder Colossus', model: 'colossus', hp: 80000, dmg: 468, speed: 5, range: 6, swing: 2.6, r: 3, scale: 1.55, xp: 320, boss: true, skills: ['fissure', 'meteor', 'inferno', 'shatter'] },
  warden: { name: 'Lord Warden Malrec', title: 'Master of the Pit', model: 'human', look: 'warden', hp: 90000, dmg: 486, speed: 6, range: 5, swing: 2.2, r: 2.2, scale: 2.6, xp: 500, boss: true, final: true, skills: ['verdict', 'chains', 'decree', 'execution', 'legion'] },

  // allies
  spirit: { name: 'Spirit Wolf', model: 'wolf', hp: 600, dmg: 0.55, speed: 10, range: 2.2, swing: 1.2, r: 0.7, scale: 0.95, ally: true },
};

// Foe skills. shape: circle | cone | line | ring | soak. dmg multiplies the foe's dmg.
export const SKILLS = {
  pounce: { name: 'Pounce', cd: 9, type: 'leap', min: 6, max: 16, wind: 0.7, radius: 2.2, dmg: 1.3 },
  web: { name: 'Web Spit', cd: 12, type: 'cast', wind: 1.5, kick: true, effect: 'web', dur: 2.5, dmg: 0.5, max: 20 },
  acid: { name: 'Acid Pool', cd: 10, type: 'ground', at: 'target', wind: 1.4, radius: 3.5, dmg: 1.2, pool: 5, max: 20, look: 'acid' },
  burst: { name: 'Rupture', cd: 99, type: 'ground', at: 'self', wind: 1.6, radius: 5, dmg: 0, flat: 0.28, max: 4, suicide: true, look: 'acid' },
  bash: { name: 'Shield Bash', cd: 11, type: 'ground', at: 'self', shape: 'cone', arc: 70, wind: 1.0, radius: 4.5, dmg: 1.4, effect: 'dazed', dur: 0.8, max: 3.5 },
  snipe: { name: 'Deadeye Bolt', cd: 11, type: 'ground', at: 'self', shape: 'line', width: 1.8, len: 30, wind: 1.6, kick: true, dmg: 2.6, max: 26 },
  mendfoe: { name: 'Mending Light', cd: 9, type: 'healfoe', wind: 2.2, kick: true, heal: 0.35, max: 30 },
  zeal: { name: 'Zealotry', cd: 16, type: 'bufffoe', wind: 1.8, kick: true, effect: 'zeal', dur: 8, max: 30 },
  cleave: { name: 'Sundering Cleave', cd: 8, type: 'ground', at: 'self', shape: 'cone', arc: 110, wind: 1.2, radius: 7, dmg: 2.2, max: 5 },
  charge: { name: 'Lance Charge', cd: 13, type: 'dash', min: 8, max: 24, wind: 1.2, width: 3, dmg: 1.8 },
  slam: { name: 'Ground Slam', cd: 9, type: 'ground', at: 'self', wind: 1.5, radius: 6.5, dmg: 2.0, effect: 'dazed', dur: 1, max: 5 },
  boulder: { name: 'Hurl Boulder', cd: 12, type: 'ground', at: 'far', wind: 1.6, radius: 4, dmg: 1.8, min: 8, max: 30 },
  flare: { name: 'Flare', cd: 10, type: 'ground', at: 'self', wind: 1.4, radius: 5, dmg: 1.8, effect: 'scorch', max: 4, look: 'fire' },

  maul: { name: 'Rending Maul', cd: 8, type: 'ground', at: 'self', shape: 'cone', arc: 100, wind: 1.3, radius: 10, dmg: 2.4, max: 8 },
  hunt: { name: 'The Hunt', cd: 13, type: 'dash', min: 0, max: 40, far: true, wind: 1.6, width: 4.5, dmg: 2.6 },
  howl: { name: 'Call the Pack', cd: 24, type: 'summon', wind: 2.0, kick: true, add: 'wolf', count: 3, max: 99 },

  impale: { name: 'Impale', cd: 10, type: 'ground', at: 'self', shape: 'line', width: 4, len: 26, wind: 1.6, dmg: 2.2, count: 3, spread: 28, max: 30 },
  acidrain: { name: 'Bile Rain', cd: 14, type: 'ground', at: 'each', wind: 2.0, radius: 4.5, dmg: 1.6, pool: 5, max: 99, look: 'acid' },
  broodcall: { name: 'Brood Call', cd: 22, type: 'summon', wind: 2.0, kick: true, add: 'spider', count: 4, max: 99 },

  quake: { name: 'Earthbreaker', cd: 10, type: 'ground', at: 'self', wind: 1.7, radius: 10, dmg: 2.6, effect: 'dazed', dur: 1, max: 10 },
  rampage: { name: 'Rampage', cd: 14, type: 'dash', min: 0, max: 40, far: true, wind: 1.5, width: 5, dmg: 2.4 },
  boulders: { name: 'Bring Down the Walls', cd: 16, type: 'ground', at: 'rain', count: 7, wind: 2.0, radius: 4.5, dmg: 2.0, max: 99 },
  tantrum: { name: 'Tantrum', cd: 26, type: 'buffself', wind: 2.5, kick: true, effect: 'enrage', dur: 8, max: 99 },

  judgement: { name: 'Judgement', cd: 9, type: 'ground', at: 'self', shape: 'cone', arc: 120, wind: 1.4, radius: 12, dmg: 2.4, max: 10, look: 'holy' },
  consecrate: { name: 'Consecration', cd: 15, type: 'ground', at: 'self', shape: 'ring', inner: 6, wind: 2.2, radius: 22, dmg: 2.6, max: 99, look: 'holy' },
  sunfall: { name: 'Sunfall', cd: 17, type: 'ground', at: 'target', shape: 'soak', wind: 3.5, radius: 5, dmg: 3.2, max: 99, look: 'holy' },
  crusade: { name: 'Call to Arms', cd: 28, type: 'summon', wind: 2.2, kick: true, add: 'footman', count: 3, max: 99 },

  fissure: { name: 'Fissure', cd: 9, type: 'ground', at: 'self', shape: 'line', width: 5, len: 32, wind: 1.5, dmg: 2.5, count: 3, spread: 35, max: 40, look: 'fire' },
  meteor: { name: 'Meteor Storm', cd: 14, type: 'ground', at: 'rain', count: 9, wind: 2.0, radius: 4.5, dmg: 2.0, pool: 4, max: 99, look: 'fire' },
  inferno: { name: 'Inferno', cd: 20, type: 'ground', at: 'self', wind: 3.0, radius: 15, dmg: 4, kick: true, max: 99, look: 'fire' },
  shatter: { name: 'Splinter', cd: 26, type: 'summon', wind: 1.5, add: 'cinder', count: 3, max: 99 },

  verdict: { name: 'Verdict', cd: 8, type: 'ground', at: 'self', shape: 'cone', arc: 120, wind: 1.4, radius: 13, dmg: 2.6, max: 11, look: 'holy' },
  chains: { name: 'Chains of the Gaol', cd: 15, type: 'ground', at: 'each', wind: 1.8, radius: 4, dmg: 1.8, effect: 'web', dur: 2, max: 99 },
  decree: { name: 'Decree of Dawn', cd: 19, type: 'ground', at: 'self', shape: 'ring', inner: 7, wind: 2.4, radius: 26, dmg: 2.8, max: 99, look: 'holy' },
  execution: { name: 'Execution', cd: 21, type: 'ground', at: 'target', shape: 'soak', wind: 3.8, radius: 5.5, dmg: 3.4, max: 99 },
  legion: { name: 'Summon the Legion', cd: 30, type: 'summon', wind: 2.2, kick: true, add: 'footman', count: 2, add2: 'priest', max: 99 },
};

// Each wave draws one of its variants. [foe, count] for a party of four.
export const WAVES = [
  [{ name: 'Hounds of the Gaol', foes: [['wolf', 6]] }, { name: 'The Kennels Open', foes: [['wolf', 4], ['spider', 3]] }],
  [{ name: 'Crawlers from Below', foes: [['spider', 8], ['spitter', 2]] }, { name: 'Gaolers on Patrol', foes: [['footman', 5], ['wolf', 3]] }],
  [{ name: 'Gorrmaw the Moonless', boss: 'alpha', foes: [['wolf', 4]] }, { name: 'Mother Skitterax', boss: 'brood', foes: [['spider', 5]] }],
  [{ name: 'The Gaol Guard', foes: [['footman', 6], ['archer', 3]] }, { name: 'Bolts and Fangs', foes: [['wolf', 6], ['archer', 4]] }],
  [{ name: 'Hymn of the Chaplains', foes: [['footman', 6], ['priest', 2], ['archer', 2]] }, { name: 'The Swollen Brood', foes: [['spider', 8], ['bloat', 4], ['spitter', 3]] }],
  [{ name: 'Grukk Two-Scar', boss: 'grukk', foes: [['wolf', 4]] }, { name: 'High Justicar Orsolya', boss: 'justicar', foes: [['footman', 3]] }],
  [{ name: 'Ogres Unchained', foes: [['ogre', 1], ['footman', 6], ['archer', 3]] }, { name: 'The Iron Procession', foes: [['knight', 1], ['footman', 5], ['priest', 2], ['archer', 2]] }],
  [{ name: 'Embers in the Sand', foes: [['cinder', 6], ['bloat', 4], ['spitter', 3]] }, { name: 'Beast and Bolt', foes: [['wolf', 8], ['archer', 4], ['ogre', 1]] }],
  [{ name: 'Kharzul, the Cinder Colossus', boss: 'colossus', foes: [['cinder', 3]] }],
  [{ name: 'The Warden’s Legion', foes: [['knight', 2], ['footman', 7], ['archer', 4], ['priest', 2]] }, { name: 'Menagerie Unleashed', foes: [['ogre', 2], ['wolf', 8], ['spitter', 3], ['bloat', 3]] }],
  [{ name: 'All Gates Open', foes: [['knight', 2], ['ogre', 1], ['cinder', 5], ['archer', 4], ['priest', 2], ['footman', 4]] }],
  [{ name: 'Lord Warden Malrec', boss: 'warden', foes: [['footman', 4]] }],
];

// ------------------------------------------------------------------ wares
export const MAX_RANK = 6;
export const UPGRADES = {
  weapon: { name: 'Hone Weapon', desc: '+9% damage and healing per rank. New steel at ranks 2 and 5.', cost: r => 70 + r * 55 },
  armor: { name: 'Fit Armour', desc: '+8% health and +2% armour per rank. New plate at ranks 2 and 5.', cost: r => 70 + r * 55 },
  draught: { name: 'Distil Draught', desc: 'Your draught heals 6% more and recharges 4 sec faster per rank.', max: 4, cost: r => 50 + r * 50 },
};
export const tierOf = rank => rank >= 5 ? 2 : rank >= 2 ? 1 : 0;

export const TRINKETS = [
  { id: 'whetstone', name: 'Bloodied Whetstone', rarity: 1, cost: 120, crit: 0.08, desc: '+8% critical strike chance.' },
  { id: 'drum', name: 'Pocket War Drum', rarity: 1, cost: 120, haste: 0.1, desc: '+10% haste.' },
  { id: 'tuskcharm', name: 'Tusk Charm', rarity: 1, cost: 110, hp: 0.15, desc: '+15% maximum health.' },
  { id: 'fangnecklace', name: 'Leech-Fang Necklace', rarity: 2, cost: 200, leech: 0.06, desc: 'Heal for 6% of all damage you deal.' },
  { id: 'hourglass', name: 'Smuggler’s Hourglass', rarity: 2, cost: 220, cdr: 0.15, desc: 'Abilities recharge 15% faster.' },
  { id: 'stormglass', name: 'Bottled Storm', rarity: 3, cost: 320, proc: 'storm', desc: 'Your hits sometimes call down lightning on nearby enemies.' },
  { id: 'emberheart', name: 'Ember Heart', rarity: 3, cost: 320, proc: 'ember', desc: 'Critical strikes set the target ablaze.' },
  { id: 'executioner', name: 'Headsman’s Token', rarity: 3, cost: 300, execute: 0.35, desc: '+35% damage to enemies below 30% health.' },
  { id: 'phoenix', name: 'Ash Phoenix Feather', rarity: 4, cost: 420, proc: 'phoenix', desc: 'Once per wave, cheat death and rise with 50% health.' },
  { id: 'idol', name: 'Idol of the Crowd', rarity: 2, cost: 180, greed: 0.25, desc: '+25% gold and favour from everything you do.' },
  { id: 'thornmail', name: 'Thorned Gorget', rarity: 2, cost: 180, thorns: 0.6, armor: 0.05, desc: '+5% armour. Attackers take damage in return.' },
  { id: 'giantsbelt', name: 'Girdle of the Giant', rarity: 4, cost: 450, hp: 0.2, power: 0.15, desc: '+20% health and +15% damage and healing.' },
];
export const TRINKET_SLOTS = 3;
export const RARITY = [['Common', '#e8e8e8'], ['Uncommon', '#3ee03e'], ['Rare', '#3a9cff'], ['Epic', '#c060ff'], ['Legendary', '#ff9020']];

export const SCROLLS = [
  { id: 'thunder', name: 'Scroll of Thunder', cost: 70, desc: 'Stun all nearby enemies for 3 sec and shock them.' },
  { id: 'rebirth', name: 'Scroll of Rebirth', cost: 90, desc: 'Raise every fallen ally with 60% health.' },
  { id: 'ironskin', name: 'Scroll of Ironskin', cost: 60, desc: 'Your whole party takes 50% less damage for 8 sec.' },
];

// After each wave choose one of three.
export const BOONS = [
  { id: 'might', name: 'Might', desc: '+8% damage and healing.', power: 0.08, rarity: 1 },
  { id: 'vigor', name: 'Vigour', desc: '+10% maximum health.', hp: 0.10, rarity: 1 },
  { id: 'keen', name: 'Keen Eye', desc: '+5% critical strike chance.', crit: 0.05, rarity: 1 },
  { id: 'swift', name: 'Swift Hands', desc: '+6% haste.', haste: 0.06, rarity: 1 },
  { id: 'hide', name: 'Thick Hide', desc: '+4% armour.', armor: 0.04, rarity: 1 },
  { id: 'purse', name: 'Heavy Purse', desc: 'Gain 120 gold now.', gold: 120, rarity: 1 },
  { id: 'thirst', name: 'Red Thirst', desc: 'Heal for 3% of damage dealt.', leech: 0.03, rarity: 2 },
  { id: 'flow', name: 'Deep Reserves', desc: '+15% resource generation.', regen: 0.15, rarity: 2 },
  { id: 'tempo', name: 'Battle Tempo', desc: 'Abilities recharge 8% faster.', cdr: 0.08, rarity: 2 },
  { id: 'fleet', name: 'Fleet Foot', desc: '+8% movement speed. Evade recharges 25% faster.', speed: 0.08, rollCdr: 0.25, rarity: 2 },
  { id: 'scavenger', name: 'Scavenger', desc: 'Kills restore 3% health.', killHeal: 0.03, rarity: 2 },
  { id: 'brutality', name: 'Brutality', desc: 'Critical strikes deal 30% more.', critDmg: 0.3, rarity: 2 },
  { id: 'champion', name: 'Champion’s Due', desc: '+12% damage and +12% health.', power: 0.12, hp: 0.12, rarity: 3 },
  { id: 'giantslayer', name: 'Giant Slayer', desc: '+20% damage to elites and bosses.', slayer: 0.2, rarity: 3 },
  { id: 'wildheart', name: 'Untamed', desc: '+10% haste and +6% critical chance.', haste: 0.1, crit: 0.06, rarity: 3 },
];

export const DIFFICULTY = [
  { id: 'squire', name: 'Squire', hp: 0.7, dmg: 0.6, score: 0.5 },
  { id: 'gladiator', name: 'Gladiator', hp: 1, dmg: 1, score: 1 },
  { id: 'warlord', name: 'Warlord', hp: 1.25, dmg: 1.35, score: 1.5 },
];

export const BOT_NAMES = ['Grusha', 'Mok’tar', 'Uzgra', 'Drogath', 'Kesh', 'Rukha', 'Zog', 'Brakka', 'Nazgrel', 'Oshu'];
export const MAX_LEVEL = 12;
export const xpFor = lvl => 60 + lvl * 38;

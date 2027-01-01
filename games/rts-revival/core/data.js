// Factions, units, buildings, powers and doctrines.
// Every faction fields the same six roles so counters stay learnable;
// stats, traits, the champion and the signature power differ.

export const ROLES = ['worker', 'guard', 'striker', 'lancer', 'siege', 'champion'];
export const WORKER = 0, GUARD = 1, STRIKER = 2, LANCER = 3, SIEGE = 4, CHAMPION = 5;

export const ROLE_INFO = [
  { role: 'Harvester', blurb: 'Gathers gold from lodes.', beats: [], weak: [] },
  { role: 'Guard', blurb: 'Armoured front line.', beats: [STRIKER], weak: [LANCER] },
  { role: 'Striker', blurb: 'Fast raider. Hunts the back line.', beats: [LANCER, SIEGE], weak: [GUARD] },
  { role: 'Lancer', blurb: 'Ranged armour breaker.', beats: [GUARD, CHAMPION], weak: [STRIKER] },
  { role: 'Siege', blurb: 'Long-range splash. Breaks buildings.', beats: [], weak: [STRIKER] },
  { role: 'Champion', blurb: 'Your faction’s elite.', beats: [], weak: [LANCER] },
];

// Damage multiplier [attacker][defender].
export const COUNTER = [
  //  W     G     S     L     Sg    C
  [1.0, 0.5, 0.5, 0.5, 0.5, 0.4], // worker
  [1.2, 1.0, 1.8, 0.6, 1.0, 0.9], // guard
  [1.5, 0.6, 1.0, 1.6, 1.8, 0.8], // striker
  [1.0, 2.1, 0.65, 1.0, 1.0, 1.6], // lancer
  [1.0, 1.3, 0.6, 1.1, 1.0, 1.1], // siege
  [1.2, 1.0, 1.1, 0.9, 1.0, 1.0], // champion
];

const base = [
  { hp: 60, dmg: 4, cd: 1.2, range: 0.6, speed: 3.6, r: 0.38, sight: 8, gold: 50, aether: 0, time: 6, supply: 0, vsB: 0.3 },
  { hp: 230, dmg: 17, cd: 1.1, range: 0.7, speed: 3.1, r: 0.55, sight: 10, gold: 80, aether: 0, time: 7, supply: 2, vsB: 0.8 },
  { hp: 120, dmg: 12, cd: 0.7, range: 0.6, speed: 5.0, r: 0.45, sight: 12, gold: 70, aether: 0, time: 6, supply: 2, vsB: 0.6 },
  { hp: 115, dmg: 21, cd: 1.4, range: 6.5, speed: 3.2, r: 0.45, sight: 11, gold: 90, aether: 0, time: 8, supply: 2, vsB: 0.6, shot: 22 },
  { hp: 170, dmg: 42, cd: 3.2, range: 10.5, minRange: 2.5, speed: 2.3, r: 0.75, sight: 11, gold: 160, aether: 40, time: 13, supply: 4, vsB: 2.6, shot: 11, splash: 2.0, lob: true },
  { hp: 900, dmg: 55, cd: 1.8, range: 1.2, speed: 2.8, r: 1.15, sight: 13, gold: 320, aether: 100, time: 20, supply: 8, vsB: 1.5, splash: 2.2 },
];

export const B_HQ = 0, B_OUTPOST = 1, B_BARRACKS = 2, B_FOUNDRY = 3, B_TOWER = 4, B_WELL = 5;
export const BUILDINGS = [
  { key: 'hq', hp: 3200, r: 2.6, sight: 15, gold: 0, aether: 0, time: 1, trains: [WORKER], dmg: 26, cd: 1.0, range: 9, shot: 26, drop: true, blurb: 'Your seat of power. Lose it and the war is lost.' },
  { key: 'outpost', hp: 1100, r: 1.8, sight: 12, gold: 250, aether: 0, time: 14, trains: [WORKER], drop: true, blurb: 'Claim a lode. Drop-off, +12 supply, extends your ground.' },
  { key: 'barracks', hp: 1000, r: 1.9, sight: 9, gold: 150, aether: 0, time: 10, trains: [GUARD, STRIKER, LANCER], blurb: 'Trains Guards, Strikers and Lancers.' },
  { key: 'foundry', hp: 1300, r: 2.2, sight: 9, gold: 250, aether: 50, time: 16, trains: [SIEGE, CHAMPION], needs: B_BARRACKS, blurb: 'Builds Siege engines and Champions.' },
  { key: 'tower', hp: 750, r: 1.1, sight: 13, gold: 120, aether: 0, time: 9, trains: [], dmg: 24, cd: 1.1, range: 8.5, shot: 26, blurb: 'Defensive tower. Long sight.' },
  { key: 'well', hp: 550, r: 1.3, sight: 8, gold: 100, aether: 0, time: 8, trains: [], limit: 4, blurb: 'Draws +1.6 aether per second. Up to four.' },
];
export const TRAINED_AT = [B_HQ, B_BARRACKS, B_BARRACKS, B_BARRACKS, B_FOUNDRY, B_FOUNDRY];

// Powers. shape 'line' takes two points, 'area' one.
export const P_RAISE = 0, P_WAVE = 1, P_STORM = 2, P_SIG = 3;
const shared = [
  { key: 'raise', name: 'Raise Land', shape: 'line', aether: 50, cd: 20, len: 26, width: 2.2, delay: 0.6,
    blurb: 'Heave a causeway out of the sea for 45 s. Your troops march 30% faster on it.' },
  { key: 'wave', name: 'Breaker', shape: 'line', aether: 70, cd: 22, len: 16, width: 3.2, delay: 1.0, dmg: 70, push: 5,
    blurb: 'A great wave rolls forward, battering and hurling back enemies.' },
  { key: 'sink', name: 'Maelstrom', shape: 'area', aether: 80, cd: 28, radius: 5, delay: 0.8, dur: 7, dps: 16,
    blurb: 'Drags enemies to its eye and drowns the ground. Sinks causeways.' },
];

export const FACTIONS = [
  {
    key: 'sunforge', name: 'Sunforge', title: 'The Sunforge Concord', color: '#f2b33d',
    tag: 'Armoured artificers of brass and sunlight.',
    trait: 'Aegis', traitText: 'Fighters carry a shield worth 25% of their health that recharges out of combat.',
    buildings: ['Solar Citadel', 'Sun Relay', 'Muster Hall', 'Grand Foundry', 'Prism Spire', 'Aether Lens'],
    units: [
      { name: 'Tinker', hp: 1.1 },
      { name: 'Bulwark', hp: 1.0, speed: 0.95, gold: 1.05, text: 'Tower-shield infantry.' },
      { name: 'Sunrunner', hp: 0.95, dmg: 0.97, speed: 0.97, gold: 1.05, text: 'Brass striders with twin blades.' },
      { name: 'Prism Lancer', dmg: 0.95, range: 1.05, gold: 1.05, text: 'Focused light that melts armour.' },
      { name: 'Dawn Mortar', dmg: 1.0, gold: 1.05, text: 'Lobs shells of bottled noon.' },
      { name: 'Helios Colossus', abs: { hp: 880, dmg: 56, cd: 2.2, range: 5.5, speed: 2.5, r: 1.3, splash: 2.2, shot: 30, gold: 360, aether: 120 }, text: 'Walking sun engine. Its beam scorches whole squads.' },
    ],
    power: { key: 'lance', name: 'Sunlance', shape: 'area', aether: 100, cd: 36, radius: 5, delay: 1.3, dmg: 300,
      blurb: 'Calls down a pillar of sunlight after a short warning.' },
  },
  {
    key: 'wildbloom', name: 'Wildbloom', title: 'The Wildbloom Tide', color: '#4fd18b',
    tag: 'Living reefs and beasts that never stop growing.',
    trait: 'Amphibious', traitText: 'Units ignore the high tide and regrow health out of combat. Cheaper and quicker to raise.',
    buildings: ['Heartgrove', 'Seedshoal', 'Spawning Pool', 'Elder Hollow', 'Thornspitter', 'Dewbloom'],
    units: [
      { name: 'Pollen Drifter' },
      { name: 'Shellback', hp: 0.95, gold: 0.9, time: 0.85, text: 'Crab-shelled bruiser.' },
      { name: 'Reef Skitter', hp: 0.92, gold: 0.88, time: 0.8, speed: 1.02, text: 'Darting many-legged hunter.' },
      { name: 'Spinecaster', hp: 0.94, gold: 0.92, time: 0.85, range: 0.95, text: 'Fires volleys of coral spines.' },
      { name: 'Spore Lobber', gold: 0.92, dmg: 0.97, text: 'Bursts choking spores over crowds.' },
      { name: 'Elder Tortoise', abs: { hp: 1040, dmg: 40, cd: 1.8, range: 1.0, speed: 2.7, r: 1.4, splash: 2.4, aura: 8, gold: 360, aether: 120 }, text: 'A walking island. Mends nearby allies.' },
    ],
    power: { key: 'bloom', name: 'Overgrowth', shape: 'area', aether: 90, cd: 36, radius: 6, delay: 0.5, dur: 8, hps: 32, dps: 12,
      blurb: 'Roots snare and slow enemies while your units regrow rapidly.' },
  },
  {
    key: 'stormwake', name: 'Stormwake', title: 'The Stormwake Corsairs', color: '#a98bff',
    tag: 'Sky-sail raiders riding bottled lightning.',
    trait: 'Plunder', traitText: 'Fighters move 10% faster and gather 75% more salvage. Each kill grants 3 aether.',
    buildings: ['Stormhold', 'Mooring Mast', 'Corsair Yard', 'Skydock', 'Coil Tower', 'Stormcatcher'],
    units: [
      { name: 'Scrapper' },
      { name: 'Ironside', hp: 1.0, dmg: 1.05, text: 'Anchor-swinging deckhand brute.' },
      { name: 'Galecutter', dmg: 1.06, text: 'Sail-driven skiff built for raids.' },
      { name: 'Arc Caster', cd: 0.9, dmg: 0.97, text: 'Hurls crackling javelins.' },
      { name: 'Thunder Bombard', speed: 1.1, text: 'Sail barge with a long gun.' },
      { name: 'Tempest Galleon', abs: { hp: 980, dmg: 56, cd: 1.8, range: 7, speed: 3.2, r: 1.3, splash: 0, shot: 40, chain: 3, gold: 360, aether: 120 }, text: 'Hovering warship. Lightning leaps between foes.' },
    ],
    power: { key: 'squall', name: 'Squall', shape: 'area', aether: 100, cd: 36, radius: 6.5, delay: 0.8, dur: 6, dps: 25,
      blurb: 'A roaming thunderstorm. Your units inside surge 40% faster.' },
  },
];

// Resolved stat tables: UNITS[faction][role]
export const UNITS = FACTIONS.map((f, fi) => f.units.map((u, role) => {
  const b = base[role];
  const s = { ...b, role, faction: fi, name: u.name, text: u.text || ROLE_INFO[role].blurb, splash: b.splash || 0, shot: b.shot || 0, minRange: b.minRange || 0, aura: 0, chain: 0 };
  for (const k of ['hp', 'dmg', 'cd', 'range', 'speed', 'gold', 'time']) if (u[k]) s[k] = b[k] * u[k];
  if (u.abs) Object.assign(s, u.abs);
  if (fi === 2 && role) s.speed *= 1.1;
  s.hp = Math.round(s.hp * (role ? 1.25 : 1) / 5) * 5; s.gold = Math.round(s.gold / 5) * 5;
  s.shield = fi === 0 && role !== WORKER ? Math.round(s.hp * 0.25) : 0;
  s.value = s.gold + s.aether * 1.5;
  return s;
}));
export const POWERS = FACTIONS.map(f => [...shared, f.power]);

export const DOCTRINES = [
  { key: 'vanguard', name: 'Iron Vanguard', icon: 'guard', text: 'Guards gain 30% health and move 10% faster.' },
  { key: 'raiders', name: 'Raid Doctrine', icon: 'striker', text: 'Strikers cost 25% less, gain 15% health and deal triple damage to harvesters.' },
  { key: 'deadeye', name: 'Long Sight', icon: 'lancer', text: 'Lancers and Siege gain +1.5 range.' },
  { key: 'foundries', name: 'Rolling Thunder', icon: 'siege', text: 'Siege and Champions cost 25% less and build 30% faster.' },
  { key: 'gilded', name: 'Gilded Nets', icon: 'gold', text: 'Harvesters carry 30% more gold.' },
  { key: 'tidecaller', name: 'Tidecaller', icon: 'aether', text: 'Powers cost 30% less and recharge 30% faster.' },
  { key: 'salvagers', name: 'Spoils of War', icon: 'salvage', text: 'Salvage is worth double and heals the unit that claims it.' },
  { key: 'bastion', name: 'Bastion', icon: 'tower', text: 'Buildings gain 35% health. Towers and Citadel hit 40% harder.' },
  { key: 'veterans', name: 'Old Guard', icon: 'star', text: 'New units arrive with one veteran rank. Ranks come twice as fast.' },
  { key: 'amphibian', name: 'Wave Riders', icon: 'wave', text: 'Your units move 25% faster in water and take no extra damage there.' },
  { key: 'dominion', name: 'Beacon Keepers', icon: 'spire', text: 'Capture spires twice as fast. Held spires mend nearby units.' },
  { key: 'muster', name: 'Mass Muster', icon: 'barracks', text: 'Barracks train 35% faster. +8 supply.' },
];
export const D = Object.fromEntries(DOCTRINES.map((d, i) => [d.key, i]));

// Repeatable research at the Citadel: a long-term home for spare gold.
export const UPGRADES = [
  { key: 'arms', name: 'Sharpened Arms', icon: 'attack', text: '+10% damage for all fighters.' },
  { key: 'plating', name: 'Tempered Plating', icon: 'guard', text: '+10% health for all fighters.' },
];
export const UPGRADE_COST = [{ gold: 200, aether: 40, time: 25 }, { gold: 350, aether: 70, time: 30 }, { gold: 550, aether: 100, time: 35 }];
export const UPGRADE_STEP = 0.1;

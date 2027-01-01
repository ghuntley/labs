// Catalogue: waters, species, tackle, training and guns.

export const ZONES = [
  { id: 'shallows', name: 'Shallows', from: 0, color: '#5fe3c8', value: 10, hp: 150, dmg: 12 },
  { id: 'reef', name: 'Coral Reef', from: 10, color: '#3fb6ff', value: 24, hp: 420, dmg: 17 },
  { id: 'dropoff', name: 'The Drop-off', from: 22, color: '#7d8cff', value: 65, hp: 1000, dmg: 24 },
  { id: 'deep', name: 'The Deep', from: 35, color: '#c77dff', value: 160, hp: 2000, dmg: 30 },
  { id: 'abyss', name: 'The Abyss', from: 50, color: '#ff5d8f', value: 340, hp: 3800, dmg: 38 },
];
export const zoneAt = off => { let z = 0; for (let i = 1; i < ZONES.length; i++) if (off >= ZONES[i].from) z = i; return z; };

export const RARITY = [
  { name: 'Common', color: '#e8e2d0', mark: '●', k: 1, w: 60 },
  { name: 'Uncommon', color: '#6ee07a', mark: '◆', k: 1.4, w: 28 },
  { name: 'Rare', color: '#4fb8ff', mark: '★', k: 2.2, w: 10 },
  { name: 'Champion', color: '#ffb52e', mark: '♛', k: 6, w: 0 },
  { name: 'Legend', color: '#ff4d6d', mark: '☠', k: 20, w: 0 },
];

// Fighting styles. Each asks the player a different question.
export const STYLES = {
  brawler: { name: 'Brawler', tip: 'Sidestep the haymaker', speed: 5.4, range: 2.3, wind: 0.6, rec: 0.8, melee: true },
  swarm: { name: 'Swarm', tip: 'They brought friends. Keep moving', speed: 6.2, range: 1.8, wind: 0.5, rec: 0.9, melee: true },
  bomber: { name: 'Bomber', tip: 'Shoot it before it pops', speed: 5.2, range: 3.2, wind: 1.15, rec: 1, melee: true },
  spitter: { name: 'Spitter', tip: 'Strafe the volley', speed: 4, range: 13, wind: 0.7, rec: 1.3, melee: false },
  charger: { name: 'Charger', tip: 'Dodge sideways out of the lane', speed: 5, range: 14, wind: 0.8, rec: 1.3, melee: true },
  zapper: { name: 'Zapper', tip: 'Get out of the ring', speed: 6, range: 3.6, wind: 0.85, rec: 1.1, melee: true },
  bruiser: { name: 'Bruiser', tip: 'Armoured in front. Flank it or hit after it swings', speed: 4.4, range: 3, wind: 0.8, rec: 1.4, melee: true },
  slammer: { name: 'Slammer', tip: 'Jump the shockwave', speed: 4.6, range: 9, wind: 0.85, rec: 1.4, melee: true },
  boss: { name: 'Legend', tip: 'Everything the sea has learned', speed: 4.2, range: 10, wind: 0.9, rec: 1.2, melee: true },
};

// look: body plan and paint for the model builder.
// len = body length in metres when landed; kg = typical weight.
const S = (id, name, zone, rar, style, kg, len, look, blurb, o = {}) => ({ id, name, zone, rar, style, kg, len, look, blurb, hpK: 1, dmgK: 1, aggro: 1, pull: 1, ...o });

export const SPECIES = [
  // Shallows
  S('sardine', 'Sassy Sardine', 0, 0, 'swarm', 0.4, 0.75, { body: 'slim', back: '#3d7fb8', side: '#c9dbe6', belly: '#f4f7f2', fin: '#6f9fc4', pat: 'dots', pat2: '#23486e' }, 'Never travels without an entourage.', { hpK: 0.45, dmgK: 0.6, pull: 0.8 }),
  S('snapper', 'Scrappy Snapper', 0, 0, 'brawler', 2.5, 1.05, { body: 'round', back: '#d8402f', side: '#ff7a55', belly: '#ffd9b8', fin: '#e8503a', pat: 'none', glove: '#2f6fe0' }, 'Throws a mean left hook. Hates hooks.', { aggro: 1.3 }),
  S('tang', 'Sunny Tang', 0, 1, 'charger', 1.6, 0.95, { body: 'disc', back: '#f2b705', side: '#ffd83a', belly: '#fff1a8', fin: '#ffb000', pat: 'stripe', pat2: '#fff7d6' }, 'Cheerful right up until it isn\'t.', { pull: 1.05 }),
  S('goldie', 'Gilded Guppy', 0, 2, 'zapper', 0.9, 0.85, { body: 'round', back: '#e89a12', side: '#ffcf3f', belly: '#fff3b0', fin: '#ff7b54', pat: 'scales', pat2: '#fff2a0', tail: 'fan', shine: 1 }, 'Worth a fortune. Knows it.', { aggro: 0.7, pull: 1.15 }),
  // Reef
  S('puffer', 'Petty Puffer', 1, 0, 'bomber', 4, 1.0, { body: 'ball', back: '#c9a227', side: '#f0d36a', belly: '#fff8e0', fin: '#d9b23a', pat: 'spots', pat2: '#6b4a1e', spikes: 1 }, 'Holds grudges. And air.', { hpK: 0.8, dmgK: 1.6, aggro: 1.2 }),
  S('parrot', 'Parrot Bruiser', 1, 0, 'brawler', 7, 1.3, { body: 'round', back: '#12a39a', side: '#3fd6b5', belly: '#b8f5d8', fin: '#ff6fa8', pat: 'scales', pat2: '#1b8fa8', glove: '#ff4f8b', beak: 1 }, 'Bites coral for breakfast.', { hpK: 1.1 }),
  S('lion', 'Duchess Lionfish', 1, 1, 'spitter', 3.5, 1.2, { body: 'round', back: '#a8322a', side: '#f3e3cf', belly: '#fff6ea', fin: '#d9483a', pat: 'bars', pat2: '#b8362c', spines: 1 }, 'Dressed for a duel at all times.', { hpK: 0.9, pull: 1.1 }),
  S('crab', 'Prizefighter Crab', 1, 2, 'bruiser', 9, 1.2, { body: 'crab', back: '#d9481f', side: '#ff7b3d', belly: '#ffe0b0', fin: '#b5361a', pat: 'spots', pat2: '#ffb27a' }, 'Walks sideways. Hits forwards.', { hpK: 1.3, aggro: 1.2, pull: 1.2 }),
  // Drop-off
  S('tuna', 'Torpedo Tuna', 2, 0, 'brawler', 40, 1.6, { body: 'torpedo', back: '#1f3f7a', side: '#8fa9c9', belly: '#eef2f5', fin: '#f5c518', pat: 'stripe', pat2: '#e8c547', glove: '#e23b3b', finlets: 1 }, 'Pure muscle and poor impulse control.', { hpK: 1.1 }),
  S('cuda', 'Switchblade Barracuda', 2, 0, 'charger', 18, 1.8, { body: 'long', back: '#4d6b6a', side: '#b5c7c4', belly: '#eef3ee', fin: '#5f7d78', pat: 'bars', pat2: '#3c5554', teeth: 1 }, 'All teeth, no brakes.', { hpK: 0.85, dmgK: 1.15, aggro: 1.3 }),
  S('eel', 'Livewire Eel', 2, 1, 'zapper', 15, 2.0, { body: 'eel', back: '#3b4a8f', side: '#5d73d6', belly: '#ffe066', fin: '#ffe066', pat: 'zig', pat2: '#fff07a', glow: '#ffe14d' }, 'Do not lick.', { pull: 1.15 }),
  S('mahi', 'Maverick Mahi', 2, 2, 'slammer', 25, 1.7, { body: 'mahi', back: '#1f9e6e', side: '#b8d93a', belly: '#ffe95c', fin: '#2a7de1', pat: 'dots', pat2: '#1d6fd1' }, 'Jumps first, thinks later.', { hpK: 1.2, pull: 1.2 }),
  // Deep
  S('sword', 'Sir Swordfish', 3, 0, 'charger', 120, 2.3, { body: 'torpedo', back: '#34407a', side: '#7f8fc4', belly: '#e6e9f5', fin: '#3d4c9a', pat: 'bars', pat2: '#9fb4ff', bill: 1, sail: 1 }, 'Demands satisfaction.', { dmgK: 1.15, aggro: 1.2 }),
  S('oar', 'Oarfish Oracle', 3, 0, 'spitter', 90, 2.6, { body: 'eel', back: '#8a9bb8', side: '#cfd8ea', belly: '#f2f4fa', fin: '#ff3b4e', pat: 'dots', pat2: '#5a6a90', crest: 1 }, 'Foretold your arrival. Disapproves.', { hpK: 0.95 }),
  S('hammer', 'Hammerhead Hank', 3, 1, 'slammer', 230, 2.4, { body: 'shark', back: '#6d7f8c', side: '#9aabb5', belly: '#f1f1ea', fin: '#62737f', pat: 'none', hammer: 1, teeth: 1 }, 'Sees every problem as a nail.', { hpK: 1.25, dmgK: 1.1, pull: 1.2 }),
  S('lobster', 'Admiral Lobster', 3, 2, 'bruiser', 60, 1.9, { body: 'lobster', back: '#1f4fa8', side: '#3a78e0', belly: '#ffcf8a', fin: '#ff8a3d', pat: 'spots', pat2: '#9cc4ff' }, 'Decorated veteran of the seabed.', { hpK: 1.4, pull: 1.25 }),
  // Abyss
  S('angler', 'Lantern Angler', 4, 0, 'spitter', 80, 1.9, { body: 'angler', back: '#3a2a4a', side: '#5b4470', belly: '#8a6f96', fin: '#4a3560', pat: 'spots', pat2: '#2a1d38', lure: 1, teeth: 2, glow: '#6ff7ff' }, 'Brings its own lighting.', { aggro: 1.2 }),
  S('viper', 'Viperfish Gang', 4, 0, 'swarm', 30, 1.4, { body: 'long', back: '#1d2b3a', side: '#3c5873', belly: '#7fa3b8', fin: '#2c4258', pat: 'glowdots', pat2: '#59f0ff', teeth: 2, glow: '#59f0ff' }, 'Fangs too long for their own mouths.', { hpK: 0.45, dmgK: 0.6 }),
  S('isopod', 'Dreadnought Isopod', 4, 1, 'bruiser', 150, 2.1, { body: 'isopod', back: '#b9a6c4', side: '#d8c8de', belly: '#f0e6ef', fin: '#8f7aa0', pat: 'plates', pat2: '#9a86aa' }, 'A coffee table with opinions.', { hpK: 1.4, pull: 1.2 }),
  S('coela', 'Elder Coelacanth', 4, 2, 'slammer', 200, 2.5, { body: 'round', back: '#23407a', side: '#3f63a8', belly: '#8fa6cf', fin: '#2f4f8f', pat: 'spots', pat2: '#e6ecff', glow: '#9fc0ff' }, 'Four hundred million years of being annoyed.', { hpK: 1.3, dmgK: 1.1, pull: 1.3 }),
  // Champions, one per water
  S('champ0', 'Big Tony Twofins', 0, 3, 'brawler', 30, 1.9, { body: 'round', back: '#7a3fa0', side: '#b06ad6', belly: '#f0d6ff', fin: '#ffcc33', pat: 'bars', pat2: '#5e2c80', glove: '#ffcc33', crown: 'belt' }, 'Undefeated in the paddling pool.', { hpK: 7, dmgK: 1.5, pull: 1.3, champ: 1 }),
  S('champ1', 'Baron Von Puff', 1, 3, 'spitter', 80, 2.1, { body: 'ball', back: '#2f7d4f', side: '#7cc46a', belly: '#f4f1c8', fin: '#e0b030', pat: 'spots', pat2: '#1f5a38', spikes: 1, crown: 'tophat' }, 'Inflated sense of self.', { hpK: 7, dmgK: 1.25, pull: 1.3, champ: 1 }),
  S('champ2', 'Madame Moray', 2, 3, 'zapper', 200, 3.0, { body: 'eel', back: '#3f6b1f', side: '#8fbf3a', belly: '#e6f08a', fin: '#5f8f2a', pat: 'spots', pat2: '#2a4512', teeth: 1, glow: '#b6ff4d', crown: 'tiara' }, 'Her parties are electric.', { hpK: 7, dmgK: 1.25, pull: 1.35, champ: 1 }),
  S('champ3', 'General Great White', 3, 3, 'charger', 900, 3.3, { body: 'shark', back: '#4f5d6b', side: '#8796a3', belly: '#f5f5f0', fin: '#46525e', pat: 'scars', pat2: '#d9c7c0', teeth: 1, crown: 'cap' }, 'Has a medal for every surfer.', { hpK: 7, dmgK: 1.25, pull: 1.4, champ: 1 }),
  S('champ4', 'The Lamplighter', 4, 3, 'slammer', 1200, 3.2, { body: 'angler', back: '#5a1020', side: '#8f1f35', belly: '#c0506a', fin: '#3a0a16', pat: 'glowdots', pat2: '#ffb347', lure: 1, teeth: 2, glow: '#ffb347', crown: 'crown' }, 'Keeps the lights on down there.', { hpK: 7, dmgK: 1.25, pull: 1.4, champ: 1 }),
  // Legend
  S('boss', 'Ol\' Chompers', 4, 4, 'boss', 9000, 6.5, { body: 'shark', back: '#2c3e50', side: '#58708a', belly: '#e9e2d0', fin: '#26364a', pat: 'scars', pat2: '#ff8a7a', teeth: 2, glow: '#ffcf4d', crown: 'harpoons', boss: 1 }, 'The reason the old pier is so short.', { hpK: 8, dmgK: 1.05, pull: 1.6, boss: 1 }),
];
// The shared tide beast that climbs out when the whole island has fished enough.
export const RAID = S('raid', 'King Krab', 1, 3, 'bruiser', 500, 3.6, { body: 'crab', back: '#b8860b', side: '#f0b429', belly: '#fff0c0', fin: '#c0392b', pat: 'spots', pat2: '#fff3a0', crown: 'crown', spikes: 1 }, 'Woken by too much fishing.', { hpK: 6, dmgK: 1.2, champ: 1, raid: 1 });
SPECIES.push(RAID);
SPECIES.forEach((s, i) => { s.i = i; });
export const SP = Object.fromEntries(SPECIES.map(s => [s.id, s]));
export const CHAMPS = SPECIES.filter(s => s.champ && !s.raid);
export const LOG = SPECIES.filter(s => !s.raid);

// Junk and treasure that sometimes comes up instead.
export const ODDITIES = [
  { id: 'boot', name: 'Soggy Boot', k: 0.3, w: 5, blurb: 'Left foot. Always the left foot.' },
  { id: 'chest', name: 'Sunken Chest', k: 4, w: 2.2, blurb: 'Finders keepers.' },
  { id: 'duck', name: 'Rubber Duck Admiral', k: 1.5, w: 1.5, blurb: 'Squeaks with authority.' },
];

// ---- upgrades
export const UPGRADES = {
  bait: {
    tab: 'tackle', name: 'Bait', icon: 'bait', what: 'Faster bites, rarer and heavier fish',
    tiers: [
      ['Garden Worm', 0, 'Dug up behind the shack.'],
      ['Jumbo Shrimp', 50, 'Bites come quicker. Rarer fish take notice.'],
      ['Squid Strips', 260, 'Chewy. Irresistible to the Drop-off crowd.'],
      ['Bucket o\' Chum', 1000, 'Smells like money. Big fish agree.'],
      ['Glow Jelly', 2600, 'Lights up the Deep.'],
      ['Abyssal Roe', 6000, 'Hums faintly. Do not ask why.'],
    ],
  },
  pole: {
    tab: 'tackle', name: 'Fishing pole', icon: 'pole', what: 'Stronger line for heavier fish',
    tiers: [
      ['Driftwood Stick', 0, 'Rated for the Shallows.'],
      ['Bamboo Pole', 60, 'Handles Coral Reef fish.'],
      ['Fibreglass Rod', 320, 'Handles Drop-off fish.'],
      ['Carbon Caster', 1300, 'Handles fish from the Deep.'],
      ['Titanium Hauler', 3400, 'Handles anything in the Abyss.'],
      ['Leviathan Rod', 7000, 'Built for one fish in particular.'],
    ],
  },
  cast: {
    tab: 'tackle', name: 'Bobber throw', icon: 'bobber', what: 'Longer throws reach deeper water',
    tiers: [
      ['Cork Float', 0, 'Reaches the Shallows.'],
      ['Lead Sinker', 60, 'Reaches the Coral Reef.'],
      ['Torpedo Float', 340, 'Reaches the Drop-off.'],
      ['Rocket Bobber', 1400, 'Reaches the Deep.'],
      ['Orbital Sinker', 3600, 'Reaches the Abyss.'],
    ],
  },
  damage: { tab: 'angler', name: 'Stopping Power', icon: 'damage', what: '+15% damage with every gun', costs: [50, 200, 550, 1300, 2800, 5000] },
  reel: { tab: 'angler', name: 'Quick Wrists', icon: 'reel', what: '+18% reeling speed', costs: [40, 160, 450, 1100, 2400] },
  health: { tab: 'angler', name: 'Sea Legs', icon: 'health', what: '+25 maximum health', costs: [50, 200, 550, 1300, 2800, 5000] },
};
export const UP_IDS = Object.keys(UPGRADES);
export const maxLevel = id => (UPGRADES[id].tiers ? UPGRADES[id].tiers.length - 1 : UPGRADES[id].costs.length);
export const costOf = (id, lv) => (lv >= maxLevel(id) ? null : UPGRADES[id].tiers ? UPGRADES[id].tiers[lv + 1][1] : UPGRADES[id].costs[lv]);

// Throw measured from the angler. Enough slack to stand a few metres up the beach.
export const CAST_M = [15, 26, 38, 52, 68];
export const BAIT_WAIT = [1, 0.85, 0.74, 0.65, 0.57, 0.5];

export const GUNS = [
  { id: 'pistol', name: 'Pistol', cost: 0, dmg: 26, rps: 5, auto: false, mag: 12, reloadS: 0.95, spread: 0.5, bloom: 0.5, kick: 1.0, moveK: 1, range: 70, desc: 'Trusty semi-automatic. Click fast.' },
  { id: 'smg', name: 'SMG', cost: 120, dmg: 13, rps: 13, auto: true, mag: 36, reloadS: 1.3, spread: 1.8, bloom: 0.18, kick: 0.45, moveK: 1.05, range: 50, desc: 'Light, quick and very loud.' },
  { id: 'ak47', name: 'AK47', cost: 600, dmg: 30, rps: 9, auto: true, mag: 30, reloadS: 1.6, spread: 1.1, bloom: 0.3, kick: 0.9, moveK: 0.97, range: 80, desc: 'Hits hard at any range.' },
  { id: 'mg45', name: 'MG45', cost: 2000, dmg: 24, rps: 17, auto: true, mag: 100, reloadS: 2.4, spread: 2.0, bloom: 0.1, kick: 0.6, moveK: 0.9, range: 75, desc: 'Belt-fed buzzsaw. A hundred rounds of no.' },
  { id: 'minigun', name: 'Minigun', cost: 5000, dmg: 22, rps: 32, auto: true, mag: 240, reloadS: 2.8, spread: 2.6, bloom: 0.04, kick: 0.35, moveK: 0.8, range: 70, spinS: 0.45, desc: 'Six barrels. Spins up, never lets up.' },
];
export const gunDps = g => g.dmg * g.rps;

export const CHAMP_NEED = 8; // catches in a water before its champion will bite
export const BOSS_NEED = 3; // champions beaten before Ol' Chompers stirs
export const LURE_COST = [30, 80, 200, 450, 1000];
export const BOSS_LURE_COST = 2500;

export const stats = up => ({
  maxHp: 100 + 25 * up.health,
  dmgK: 1 + 0.15 * up.damage,
  reelK: 1 + 0.18 * up.reel,
  castM: CAST_M[up.cast],
  waitK: BAIT_WAIT[up.bait],
});

export const KEEPER = {
  name: 'Salty Mae',
  hello: ['Back in one piece? Mostly?', 'What\'ll it be, skipper?', 'Bait on the left, bullets on the right.', 'Heard the shooting. Business good?', 'Wipe your boots. Or don\'t. It\'s sand.'],
  buy: ['Pleasure doing business!', 'No refunds. No witnesses.', 'That one\'s got some heft.', 'Go show those fish who\'s boss.', 'Fine choice, skipper.'],
  poor: ['Come back with a heavier purse.', 'I don\'t do credit. The fish ate my ledger.', 'Short a few coins there, skipper.'],
  tips: [
    'Longer throws reach deeper water. Deeper water pays better. And bites harder.',
    'When the line goes red, let go. Lean against the pull to tire them out.',
    'If it twitches on the sand, reach for your gun.',
    'Crabs are armoured in front. Get round the side.',
    'Eight catches in one water and its champion starts sniffing about.',
    'Three champions down and Ol\' Chompers might finally take an interest.',
    'Glowing water means a hot spot. Cast into it.',
  ],
};

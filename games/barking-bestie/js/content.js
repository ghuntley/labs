// Names, jokes and tables. Balance lives in tuning.js and sim.js.

export const BREEDS = [
  { id: 'golden', name: 'Golden Retriever', perk: '+10% Treats', fx: { treat: 0.1 }, fur: '#e0a04a', dark: '#a8622a', light: '#f6d79a', ear: 'flop', quip: 'Brought you a demon. Is it a good demon?' },
  { id: 'corgi', name: 'Corgi', perk: '+10% Kibble', fx: { kibble: 0.1 }, fur: '#e58a3c', dark: '#a9541f', light: '#fff3e0', ear: 'big', short: true, quip: 'Low centre of gravity. High centre of drama.' },
  { id: 'husky', name: 'Husky', perk: '+15% Mojo power', fx: { mpow: 0.15 }, fur: '#7d8794', dark: '#3c4350', light: '#f4f6f8', ear: 'point', mask: true, quip: 'Has opinions. Will sing all of them.' },
  { id: 'shiba', name: 'Shiba Inu', perk: '+10% Zoomies power', fx: { zpow: 0.1 }, fur: '#d9772f', dark: '#9c4a1c', light: '#fbeedd', ear: 'point', mask: true, curl: true, quip: 'Unbothered. Moisturised. On the hunt.' },
  { id: 'dachs', name: 'Dachshund', perk: '+10% loot chance', fx: { drop: 0.1 }, fur: '#7a3b22', dark: '#4a2014', light: '#c98a5a', ear: 'long', long: true, quip: 'Built for tunnels and slow-motion entrances.' },
  { id: 'dalm', name: 'Dalmatian', perk: '+10% Power & Toughness', fx: { hunt: 0.1 }, fur: '#f4f1ea', dark: '#2a2628', light: '#ffffff', ear: 'flop', spots: true, quip: 'Dressed for the premiere since birth.' },
  { id: 'pug', name: 'Pug', perk: '+25% Bite & Grit', fx: { boss: 0.25 }, fur: '#d8b98c', dark: '#3a2c28', light: '#efdcc0', ear: 'flop', snub: true, quip: 'Breathes like a fog machine.' },
  { id: 'shep', name: 'German Shepherd', perk: '+10% Hype gain', fx: { hype: 0.1 }, fur: '#b9773a', dark: '#2e2420', light: '#e2b27a', ear: 'point', saddle: true, quip: 'Takes the music video extremely seriously.' },
];

// Stat vocabulary shared by every bonus source. Values are additive fractions.
export const STATS = {
  boss: 'Bite & Grit', hunt: 'Power & Toughness', pow: 'Power', tuf: 'Toughness', hp: 'Max health', regen: 'Regeneration',
  zpow: 'Zoomies power', zcap: 'Zoomies cap', zreg: 'Zoomies regen', mpow: 'Mojo power', mcap: 'Mojo cap', mreg: 'Mojo regen',
  kibble: 'Kibble', drop: 'Loot chance', treat: 'Treats', woof: 'WOOF', forge: 'Forge bonus', stash: 'Time Kennel output',
  drool: 'Drool', tape: 'Boombox speed', bgu: 'BGU speed', spawn: 'Faster spawns', hype: 'Hype gain', crit: 'Crit chance',
  train: 'Training speed', cdr: 'Cooldown reduction', bark: 'Bark damage', frenzy: 'Frenzy length', claw: 'Claw Tokens',
};

// ---------------------------------------------------------------- skills
export const SKILLS = [
  { id: 'chomp', name: 'Chomp', cd: 4, mult: 2.6, kind: 'hit', desc: 'A committed bite for 260% damage.' },
  { id: 'puff', name: 'Puff Up', cd: 20, dur: 8, kind: 'buff', desc: '+50% defence for 8 s.' },
  { id: 'ankle', name: 'Ankle Bite', short: 'Ankles', cd: 7, mult: 3.2, pierce: 0.6, kind: 'hit', desc: '320% damage, ignoring 60% of defence.' },
  { id: 'lick', name: 'Lick Wounds', short: 'Heal', cd: 14, heal: 0.25, kind: 'heal', desc: 'Restore 25% of max health.' },
  { id: 'shake', name: 'Death Shake', short: 'Shake', cd: 10, mult: 1.1, hits: 5, kind: 'hit', desc: 'Five rapid shakes for 110% each.' },
  { id: 'howl', name: 'War Howl', short: 'Howl', cd: 24, dur: 10, kind: 'buff', desc: '+50% damage for 10 s.' },
  { id: 'wind', name: 'Wind-Up', cd: 18, kind: 'charge', desc: 'Your next attack deals triple damage.' },
  { id: 'flip', name: 'Table Flip', short: 'Flip', cd: 22, mult: 9, kind: 'hit', desc: 'Flip a café table in slow motion for 900% damage, plus 5% per boss beaten.' },
];

// ---------------------------------------------------------------- training
// side 0 = Bite, 1 = Grit. `need` is levels in the previous track on that side.
export const TRAINING = [
  { name: 'Bark at Nothing', side: 0, cap: 1000, base: 30, need: 0, skill: -1 },
  { name: 'Sit. Stay. Seethe.', side: 1, cap: 1000, base: 30, need: 0, skill: -1 },
  { name: 'Chew the Furniture', side: 0, cap: 3000, base: 160, need: 250, skill: 0 },
  { name: 'Puff Up Menacingly', side: 1, cap: 3000, base: 160, need: 250, skill: 1 },
  { name: 'Postman Ankle Drills', side: 0, cap: 8000, base: 800, need: 800, skill: 2 },
  { name: 'Aggressive Grooming', side: 1, cap: 8000, base: 800, need: 800, skill: 3 },
  { name: 'Shake the Squeaky Toy', side: 0, cap: 20000, base: 4000, need: 2000, skill: 4 },
  { name: 'Howl at the Hoover', side: 1, cap: 20000, base: 4000, need: 2000, skill: 5 },
  { name: 'Stare Through Reeds', side: 0, cap: 50000, base: 20000, need: 3500, skill: 6 },
  { name: 'Rise Slowly from River', side: 1, cap: 50000, base: 20000, need: 3500, skill: -1 },
  { name: 'Flip the Café Table', side: 0, cap: 120000, base: 100000, need: 6000, skill: 7 },
  { name: 'Brood in Soft Focus', side: 1, cap: 120000, base: 100000, need: 6000, skill: -1 },
];

// ---------------------------------------------------------------- features
export const FEATURES = [
  { id: 'train', name: 'Training', boss: 0 },
  { id: 'invade', name: 'Invasion', boss: 0 },
  { id: 'hunt', name: 'The Hunt', boss: 2 },
  { id: 'gear', name: 'Wardrobe', boss: 2 },
  { id: 'pack', name: 'The Pack', boss: 0 },
  { id: 'rebirth', name: 'Re-pup', boss: 5 },
  { id: 'shop', name: 'Treat Shop', boss: 5 },
  { id: 'forge', name: 'Bone Forge', boss: 7 },
  { id: 'hole', name: 'The Hole', boss: 9 },
  { id: 'stash', name: 'Time Kennel', boss: 11 },
  { id: 'drool', name: 'Drool Magic', boss: 14 },
  { id: 'tape', name: 'Boombox', boss: 17 },
  { id: 'fiend', name: 'Archfiends', boss: 20 },
  { id: 'bgu', name: 'BGU', fiend: 0 },
  { id: 'tower', name: 'Cat Tree', boss: 24 },
  { id: 'chal', name: 'Challenges', boss: 27 },
  { id: 'grove', name: 'Mango Grove', fiend: 1 },
  { id: 'dig', name: 'Diggers', fiend: 2 },
  { id: 'scruff', name: 'Scruff', fiend: 3 },
  { id: 'fetch', name: 'Fetch Quests', fiend: 4 },
  { id: 'mix', name: 'Mixtapes', fiend: 5 },
  { id: 'wish', name: 'Wishing Well', fiend: 6 },
];

// ---------------------------------------------------------------- zones & sets
export const SLOTS = ['Head', 'Jacket', 'Paws', 'Collar', 'Weapon', 'Charm'];

// look: fur, dark, light, pattern, build, extras
const cat = (name, role, fur, dark, o = {}) => ({ name, role, fur, dark, light: o.light ?? '#f3e6d0', ...o });

export const ZONES = [
  { id: 'bazaar', name: 'Spice Bazaar', boss: 2, scene: 'bazaar', blurb: 'Saffron, sulphur and somebody knocking jars off shelves.',
    mobs: [cat('Imp Kitten', 'swarm', '#c8553d', '#7a2418', { small: true, horns: 1 }), cat('Chilli Tabby', 'bruiser', '#e08a3a', '#8a3c14', { pat: 'tabby', horns: 1 }), cat('Basket Lurker', 'sneak', '#5b5560', '#2b2730', { prop: 'basket', eyes: '#ffd23f' }), cat('Saffron Fiend', 'caster', '#f0b429', '#a8650f', { horns: 2, prop: 'orb' })],
    elite: cat('Stallkeeper Mephisto', 'bruiser', '#8e2f4a', '#4a1226', { horns: 2, prop: 'apron', big: true, pat: 'tabby' }) },
  { id: 'cafe', name: 'Café Monsoon', boss: 6, scene: 'cafe', blurb: 'Ceiling fans, warm soda and a strict no-dogs policy.',
    mobs: [cat('Espresso Gremlin', 'swarm', '#6b4430', '#2e1a12', { small: true, horns: 1, eyes: '#ff5a3c' }), cat('Waiter Wraith', 'caster', '#e9e4dc', '#3a3640', { pat: 'tux', prop: 'bowtie' }), cat('Bouncer Tomcat', 'bruiser', '#8a8f98', '#4a4e58', { fat: true, horns: 1, prop: 'shades' }), cat('Croissant Thief', 'sneak', '#d9a066', '#7d4a24', { pat: 'calico', prop: 'beret' })],
    elite: cat('Maître d’Mammon', 'caster', '#2f2b38', '#15121a', { horns: 3, prop: 'tophat', big: true, pat: 'tux' }) },
  { id: 'neon', name: 'Neon Backstreets', boss: 12, scene: 'neon', blurb: 'Violet tubes buzz. Something in leg warmers is following you.',
    mobs: [cat('Synth Siamese', 'caster', '#efe0c8', '#4a3428', { pat: 'point', prop: 'visor', eyes: '#4ff' }), cat('Alley Punk', 'bruiser', '#3d3550', '#1c1828', { prop: 'mohawk', horns: 1 }), cat('Disco Hairball', 'swarm', '#c04fd0', '#5e1a78', { small: true, fat: true, eyes: '#7ff' }), cat('Roller Fiend', 'sneak', '#f06aa0', '#8a1f55', { pat: 'tabby', prop: 'warmers' })],
    elite: cat('DJ Meowphistopheles', 'caster', '#5a3aa8', '#24124f', { horns: 2, prop: 'phones', big: true, eyes: '#f5f' }) },
  { id: 'river', name: 'Mangrove River', boss: 19, scene: 'river', blurb: 'Cats hate water. These ones learned to paddle out of spite.',
    mobs: [cat('Soggy Familiar', 'swarm', '#6f7f6a', '#36402f', { small: true, horns: 1 }), cat('Canoe Corsair', 'bruiser', '#c46a2c', '#5e2a10', { pat: 'tabby', prop: 'patch' }), cat('Mud Lynx', 'sneak', '#8a6a48', '#3e2c1a', { pat: 'spots', tufts: true }), cat('Bog Witch', 'caster', '#4c6a5a', '#1e3028', { prop: 'witch', eyes: '#b6ff5a' })],
    elite: cat('Admiral Wetwhisker', 'bruiser', '#d8d2c4', '#5a5448', { horns: 2, prop: 'tricorn', big: true, fat: true }) },
  { id: 'bridge', name: 'Rope Bridge Gorge', boss: 27, scene: 'bridge', blurb: 'One plank at a time. Nobody look down. Everybody is looking down.',
    mobs: [cat('Vine Swinger', 'sneak', '#7fa04a', '#3a5420', { pat: 'tabby', horns: 1 }), cat('Gargoyle Tabby', 'bruiser', '#8d8a84', '#4a4844', { wings: true, horns: 2 }), cat('Bat-Eared Imp', 'swarm', '#7a4a8a', '#3a1c48', { small: true, wings: true }), cat('Plank Nibbler', 'caster', '#c9a26a', '#6a4a28', { pat: 'spots', prop: 'orb' })],
    elite: cat('Toll Troll Tabitha', 'bruiser', '#6a8a7a', '#2c4038', { horns: 3, fat: true, big: true, wings: true }) },
  { id: 'flats', name: 'Drowned Flats', boss: 35, scene: 'flats', blurb: 'Dead trees in a silver lake. The mist has whiskers.',
    mobs: [cat('Mist Stalker', 'sneak', '#b8c4cc', '#6a7884', { eyes: '#6ff', pat: 'ghost' }), cat('Heron Botherer', 'swarm', '#d8c8a0', '#7a6a48', { small: true, horns: 1 }), cat('Bog Mammoth Cat', 'bruiser', '#6a5a50', '#30261f', { fat: true, horns: 3 }), cat('Will-o’-Whisker', 'caster', '#5ab0c0', '#1f5a6a', { prop: 'orb', pat: 'ghost' })],
    elite: cat('The Lady of the Puddle', 'caster', '#e6eef2', '#7a8c9a', { horns: 2, prop: 'crown', big: true, pat: 'ghost' }) },
  { id: 'jungle', name: 'Tiger Clearing', boss: 44, scene: 'jungle', blurb: 'Gold stripes in the leaves. You have seen this shot before.',
    mobs: [cat('Striped Acolyte', 'sneak', '#e8862a', '#2a1608', { pat: 'tiger', eyes: '#ffe14a' }), cat('Jungle Bruiser', 'bruiser', '#c8702a', '#2a1608', { pat: 'tiger', fat: true, horns: 1 }), cat('Parrot Heckler', 'swarm', '#d84a3a', '#6a1a14', { small: true, wings: true }), cat('Hex Doctor Whiskers', 'caster', '#3a6a4a', '#14281c', { prop: 'mask', pat: 'tiger' })],
    elite: cat('Fang of the Undergrowth', 'sneak', '#f09a30', '#1e1006', { pat: 'tiger', horns: 2, big: true, eyes: '#ff3a2a' }) },
  { id: 'temple', name: 'Sunken Temple', boss: 54, scene: 'temple', blurb: 'Ancient carvings warn of a great evil. It is sitting on the altar.',
    mobs: [cat('Idol Sphinx', 'caster', '#d8b060', '#7a5a20', { prop: 'nemes', eyes: '#4fe' }), cat('Mummy Mittens', 'bruiser', '#d8ccb0', '#8a7a5a', { pat: 'wrap' }), cat('Scarab Kit', 'swarm', '#2a8a7a', '#0e3a34', { small: true, horns: 1 }), cat('Temple Prowler', 'sneak', '#2a2a34', '#101016', { prop: 'nemes', eyes: '#ffcc33' })],
    elite: cat('High Priest Purrameses', 'caster', '#e0b850', '#6a4a14', { horns: 3, prop: 'nemes', big: true }) },
  { id: 'ballroom', name: 'Brimstone Ballroom', boss: 65, scene: 'ballroom', blurb: 'Black tie, red carpet, lava under the dance floor.',
    mobs: [cat('Waltzing Duchess', 'caster', '#f2e8f0', '#a07a98', { prop: 'tiara', fat: true }), cat('Chandelier Diver', 'sneak', '#4a2a3a', '#1e0e16', { wings: true, horns: 1 }), cat('Bouncer Beelzebub', 'bruiser', '#a02a2a', '#4a0c0c', { fat: true, horns: 3, prop: 'bowtie' }), cat('Canapé Imp', 'swarm', '#e8a0a0', '#8a4a4a', { small: true, horns: 1 })],
    elite: cat('Countess Clawdia', 'caster', '#3a1a3a', '#14081a', { horns: 3, prop: 'cape', big: true, eyes: '#ff4060' }) },
  { id: 'abyss', name: 'Litterbox Abyss', boss: 76, scene: 'abyss', blurb: 'It clumps. Do not ask what it clumps with.',
    mobs: [cat('Clump Golem', 'bruiser', '#9a8a78', '#4a3e32', { fat: true, horns: 2, pat: 'spots' }), cat('Ash Kitten', 'swarm', '#5a5050', '#1e1a1a', { small: true, horns: 2, eyes: '#ff7a2a' }), cat('Cinder Panther', 'sneak', '#2a2024', '#0e0a0c', { pat: 'lava', eyes: '#ffa02a' }), cat('Scoop Warlock', 'caster', '#7a3a2a', '#2e120c', { prop: 'witch', pat: 'lava' })],
    elite: cat('The Unscented One', 'bruiser', '#4a3a3a', '#1a1010', { horns: 3, wings: true, big: true, fat: true, pat: 'lava' }) },
  { id: 'casino', name: 'Nine Lives Casino', boss: 87, scene: 'casino', blurb: 'The house always wins. The house has nine lives.',
    mobs: [cat('Card Sharp Calico', 'sneak', '#f0e0c8', '#c0602a', { pat: 'calico', prop: 'visor' }), cat('High Roller', 'bruiser', '#e8c060', '#8a6020', { fat: true, prop: 'tophat' }), cat('Chip Goblin', 'swarm', '#3aa86a', '#14502e', { small: true, horns: 2 }), cat('Fortune Purrer', 'caster', '#8a4ac0', '#3a1460', { prop: 'orb', horns: 1 })],
    elite: cat('Lucky Lou Lucifer', 'caster', '#c02a3a', '#5a0a14', { horns: 3, prop: 'shades', big: true, pat: 'tux' }) },
  { id: 'throne', name: 'Throne of the Tigress', boss: 98, scene: 'throne', blurb: 'The end of the chase. Or the start of a longer one.',
    mobs: [cat('Royal Striper', 'bruiser', '#f2f0ea', '#2a2a3a', { pat: 'tiger', horns: 2 }), cat('Ember Consort', 'caster', '#ff7a3a', '#6a1a0a', { pat: 'lava', prop: 'crown' }), cat('Shadow Handmaiden', 'sneak', '#2e2440', '#100c18', { pat: 'tiger', eyes: '#ffd23f', wings: true }), cat('Court Jester Imp', 'swarm', '#e0c040', '#7a5a10', { small: true, horns: 3 })],
    elite: cat('Champion of Nine Hells', 'bruiser', '#ff8a20', '#200a04', { pat: 'tiger', horns: 3, wings: true, big: true, prop: 'crown' }) },
];

export const ROLES = {
  swarm: { hp: 0.7, atk: 0.8, def: 0.7, rate: 0.7, label: 'Swarmer', tip: 'Fast and fragile.' },
  bruiser: { hp: 1.4, atk: 1.0, def: 1.3, rate: 1.3, label: 'Bruiser', tip: 'Slow, armoured, hits hard.' },
  sneak: { hp: 0.9, atk: 1.25, def: 0.8, rate: 1.0, label: 'Stalker', tip: 'Winds up heavy pounces often.' },
  caster: { hp: 0.85, atk: 1.1, def: 0.9, rate: 1.15, label: 'Hexer', tip: 'Hexes cut your regeneration.' },
};

// Each set: six pieces, a special stat on every piece, worn bonuses and a mastery bonus.
const set = (name, col, col2, hat, spec, pieces, b3, b6, master, lore) => ({ name, col, col2, hat, spec, pieces, b3, b6, master, lore });
export const SETS = [
  set('Market Mutt', '#c8a060', '#7a4a20', 'bandana', 'kibble', ['Burlap Bandana', 'Sack Waistcoat', 'Sandal Straps', 'Twine Collar', 'Stale Baguette', 'Lucky Cardamom'],
    { hunt: 0.1, kibble: 0.5 }, { hunt: 0.25, drop: 0.2 }, { treat: 0.1, kibble: 0.5 }, 'Smells faintly of cumin and victory.'),
  set('Café Crasher', '#efe6d2', '#b03a48', 'fedora', 'zpow', ['Linen Fedora', 'Cream Safari Jacket', 'Two-Tone Loafers', 'Silk Neckerchief', 'Chair Leg', 'Espresso Cup'],
    { hunt: 0.1, zpow: 0.3 }, { hunt: 0.25, boss: 0.6, crit: 0.05 }, { zpow: 0.25, zcap: 0.25 }, 'The table had it coming.'),
  set('New Wave Hound', '#e04fb0', '#3ad0e0', 'headband', 'drop', ['Neon Sweatband', 'Shoulder-Pad Blazer', 'Leg Warmers', 'Glow Choker', 'Keytar', 'Mixtape Charm'],
    { hunt: 0.1, drop: 0.4 }, { hunt: 0.25, hype: 0.3 }, { drop: 0.25, mpow: 0.25 }, 'Pastel outside. Feral inside.'),
  set('River Runner', '#6a8a4a', '#c8b080', 'bucket', 'mpow', ['Soggy Bucket Hat', 'Oilskin Poncho', 'Wellington Boots', 'Rope Collar', 'Canoe Paddle', 'Bottled Rain'],
    { hunt: 0.1, mpow: 0.4 }, { hunt: 0.25, drool: 0.6, regen: 0.5 }, { mpow: 0.3, drool: 0.5 }, 'Rises from the water at quarter speed.'),
  set('Gorge Trekker', '#a8743a', '#e8d8a8', 'pith', 'zcap', ['Pith Helmet', 'Explorer’s Vest', 'Crampons', 'Compass Collar', 'Bullwhip Leash', 'Folded Map'],
    { hunt: 0.1, zcap: 0.4 }, { hunt: 0.25, forge: 0.6 }, { forge: 0.5, spawn: 0.1 }, 'Belongs in a museum. Or a kennel.'),
  set('Mist Walker', '#9ab8c8', '#3a5060', 'hood', 'tuf', ['Fog Hood', 'Heron-Grey Cloak', 'Waders', 'Pearl Strand', 'Driftwood Staff', 'Jar of Mist'],
    { hunt: 0.1, regen: 0.3 }, { hunt: 0.25, stash: 1, cdr: 0.1 }, { stash: 1, regen: 0.3 }, 'Now you see the good boy. Now you don’t.'),
  set('Jungle Stalker', '#e8862a', '#2a1608', 'ears', 'pow', ['Tiger-Ear Cap', 'Striped Gilet', 'Claw Guards', 'Fang Necklace', 'Golden Fang', 'War Paint'],
    { hunt: 0.1, crit: 0.08 }, { hunt: 0.25, bark: 1 }, { hunt: 0.3, crit: 0.05 }, 'On the hunt. After them.'),
  set('Sun Idol', '#e0b850', '#1f8a8a', 'nemes', 'treat', ['Gilded Nemes', 'Scarab Cuirass', 'Ankh Greaves', 'Broad Collar', 'Sun Sceptre', 'Canopic Squeaker'],
    { hunt: 0.1, treat: 0.3 }, { hunt: 0.25, bgu: 0.6, boss: 2 }, { treat: 0.25, bgu: 0.4 }, 'Cursed. Lightly. Returnable within 30 days.'),
  set('Brimstone Royale', '#8a1a3a', '#f0c860', 'crown', 'tape', ['Ember Tiara', 'Velvet Tailcoat', 'Dancing Slippers', 'Ruby Ruff', 'Candelabra', 'Sealed Invitation'],
    { hunt: 0.1, tape: 0.8 }, { hunt: 0.25, woof: 1 }, { tape: 0.8, woof: 0.5 }, 'Dress code: infernal chic.'),
  set('Abyssal Digger', '#5a4a48', '#ff7a2a', 'miner', 'claw', ['Miner’s Lamp', 'Magma Plate', 'Obsidian Boots', 'Chain of Cinders', 'Shovel of Ruin', 'Clump of Destiny'],
    { hunt: 0.1, claw: 0.5 }, { hunt: 0.25, hp: 0.3, drool: 1 }, { claw: 0.5, hunt: 0.3 }, 'Scoop responsibly.'),
  set('High Roller', '#1f8a5a', '#f4e8c0', 'tophat', 'drop', ['Gilded Top Hat', 'Sequin Tuxedo', 'Spats', 'Diamond Bow Tie', 'Loaded Cane', 'Rabbit’s Foot (Fake)'],
    { hunt: 0.1, drop: 0.8 }, { hunt: 0.25, kibble: 5, treat: 0.5 }, { drop: 0.5, treat: 0.3 }, 'The odds were never in the cats’ favour.'),
  set('Best in Show', '#fff4e0', '#ff5a2a', 'halo', 'boss', ['Halo of the Good Boy', 'Celestial Blazer', 'Starforged Paws', 'Collar of Eternity', 'The Original Stick', 'Rosette of Destiny'],
    { hunt: 0.1, boss: 5 }, { hunt: 0.25, woof: 3, frenzy: 0.5 }, { boss: 10, hunt: 0.5, woof: 1 }, 'Judges’ score: who’s a good dog. You are.'),
];

// ---------------------------------------------------------------- archfiends
export const FIENDS = [
  { name: 'Gary from Infernal Accounts', title: 'Auditor of Souls', boss: 20, zone: 3, cd: 240, unlock: 'BGU', relic: 'Gary’s Golden Stapler', spec: 'bgu',
    look: cat('', 'caster', '#b8a890', '#5a4a38', { horns: 2, prop: 'tie', big: true, fat: true, pat: 'tabby' }),
    intro: '“Before we fight, do you have receipts for ANY of this kibble?”', mech: 'audit', mechText: 'Audits you: every third heavy hit also taxes 5% of your kibble unless dodged.' },
  { name: 'Baron Von Hairball', title: 'The Coughed-Up Calamity', boss: 30, zone: 4, cd: 360, unlock: 'Mango Grove', relic: 'Monocle of Mucus', spec: 'treat',
    look: cat('', 'bruiser', '#8a7a6a', '#4a3a2e', { horns: 1, prop: 'monocle', big: true, fat: true, pat: 'fuzz' }),
    intro: '*hk… hk… hk… HK…* “I have been preparing this for nine years.”', mech: 'regen', mechText: 'Regrows 1.5% health a second. Burst him down.' },
  { name: 'Meowtholomew, Eater of Homework', title: 'Devourer of Deadlines', boss: 40, zone: 6, cd: 480, unlock: 'Diggers', relic: 'Half-Eaten Diploma', spec: 'kibble',
    look: cat('', 'sneak', '#e8e0f0', '#6a4a9a', { horns: 3, prop: 'grad', big: true, wings: true }),
    intro: '“They blamed YOU for centuries. It was me. It was always me.”', mech: 'shield', mechText: 'Hides behind a wall of essays. Ankle Bite and perfect dodges shred it.' },
  { name: 'The Duchess of Knocking Things Off', title: 'Gravity’s Accomplice', boss: 50, zone: 7, cd: 600, unlock: 'Scruff', relic: 'Unbroken Vase', spec: 'drop',
    look: cat('', 'caster', '#f4f0f4', '#b0a0b8', { horns: 2, prop: 'tiara', big: true, fat: true }),
    intro: '*maintains eye contact* *slowly pushes a priceless urn* “Oops.”', mech: 'knock', mechText: 'Knocks your buffs off the table with every heavy hit.' },
  { name: 'Sir Reginald Zoomsworth III', title: '3 A.M. Incarnate', boss: 60, zone: 8, cd: 720, unlock: 'Fetch Quests', relic: 'Alarm Clock of 3 A.M.', spec: 'spawn',
    look: cat('', 'swarm', '#f0a040', '#8a4010', { horns: 2, prop: 'goggles', big: true, pat: 'tabby', eyes: '#ff2020' }),
    intro: '“IS IT TIME? IT IS TIME. NOBODY KNOWS WHAT FOR.”', mech: 'frenzy', mechText: 'Attacks twice as fast below half health.' },
  { name: 'DJ Scratchpost the Undying', title: 'Lord of the B-Side', boss: 70, zone: 9, cd: 900, unlock: 'Mixtapes', relic: 'Cursed Vinyl', spec: 'tape',
    look: cat('', 'caster', '#2a2a3a', '#0a0a14', { horns: 3, prop: 'phones', big: true, wings: true, eyes: '#ff40ff', pat: 'lava' }),
    intro: '“This next one goes out to every sofa I ever destroyed.”', mech: 'beat', mechText: 'Drops the beat: heavy hits come in pairs.' },
  { name: 'Chairman Meow of the Void', title: 'Middle Manager of Oblivion', boss: 82, zone: 10, cd: 1080, unlock: 'Wishing Well', relic: 'Synergy Lanyard', spec: 'woof',
    look: cat('', 'bruiser', '#6a6a80', '#24243a', { horns: 3, prop: 'crown', big: true, fat: true, pat: 'ghost', eyes: '#80ffea' }),
    intro: '“Let’s take this apocalypse offline. Quick sync? It has nine hundred attendees.”', mech: 'shield', mechText: 'Hides behind a quarterly roadmap. Pierce it or dodge perfectly.' },
  { name: 'Sahira, Tigress of the Ninth Circle', title: 'Empress of the Invasion', boss: 95, zone: 11, cd: 1500, unlock: 'Bad Dog difficulty', relic: 'The Ninth Life', spec: 'hunt',
    look: cat('', 'sneak', '#f08a24', '#1a0a04', { horns: 3, prop: 'crown', big: true, wings: true, pat: 'tiger', eyes: '#fff07a', queen: true }),
    intro: '“You chased me through the whole video, little dog. Did you never wonder who was hunting whom?”', mech: 'lives', mechText: 'Revives twice. Each life is faster and angrier.' },
];

// ---------------------------------------------------------------- per-run systems
export const FORGE = [
  { name: 'Squeaky Hammer', up: 'Extra Squeak', boss: 7 },
  { name: 'Spiked Tennis Ball', up: 'Regulation Fuzz', boss: 12 },
  { name: 'Rolled-Up Newspaper of Justice', up: 'Sunday Edition', boss: 20 },
  { name: 'Flaming Frisbee', up: 'Afterburner', boss: 30 },
  { name: 'Rocket-Powered Kennel', up: 'Kennel Afterburners', boss: 42 },
  { name: 'Orbital Squirrel Laser', up: 'Targeting Nut', boss: 56 },
  { name: 'Moon-Sized Chew Toy', up: 'Tidal Squeak', boss: 72 },
  { name: 'The Concept of Fetch', up: 'Return Policy', boss: 90 },
];

export const RITUALS = [
  { name: 'Stare at a Sandwich', gain: 1 },
  { name: 'Watch Cheese Happen', gain: 8 },
  { name: 'Listen to a Wrapper', gain: 60 },
  { name: 'Attend a Barbecue', gain: 450 },
  { name: 'Guard the Butcher', gain: 3500 },
  { name: 'Dream of Gravy', gain: 28000 },
  { name: 'Contemplate Bacon', gain: 220000 },
  { name: 'Become the Drool', gain: 1800000 },
];
export const SPELLS = [
  { id: 'woof', name: 'Slobbery Destiny', stat: 'woof', desc: 'Multiplies your next WOOF.', k: 0.5 },
  { id: 'kibble', name: 'Gravy Train', stat: 'kibble', desc: 'More kibble this life.', k: 0.6 },
  { id: 'drop', name: 'Wet Nose for Treasure', stat: 'drop', desc: 'More loot this life.', k: 0.12 },
  { id: 'hunt', name: 'Feral Musk', stat: 'hunt', desc: 'More Power & Toughness this life.', k: 0.15 },
];

export const TAPES = [
  { name: 'Paws-80 Home Taping', mult: 1, cost: 1, desc: 'Recorded off the radio. The DJ talks over the intro.' },
  { name: 'Chrome Cassette Deluxe', mult: 4, cost: 12, desc: 'Type II. Ferric? Never heard of her.', need: 1 },
  { name: 'Laser Disc of Destiny', mult: 20, cost: 200, desc: 'The size of a hubcap. Twice the shine.', need: 4 },
];

// ---------------------------------------------------------------- permanent systems
export const BGU = [
  { name: 'BGU Bite', res: 0, stat: 'boss', per: 0.1, cost: 1 },
  { name: 'BGU Forge', res: 0, stat: 'forge', per: 0.05, cost: 2 },
  { name: 'BGU Fangs', res: 0, stat: 'hunt', per: 0.01, cost: 3, soft: 300 },
  { name: 'BGU Sniff', res: 0, stat: 'drop', per: 0.01, cost: 5, soft: 300 },
  { name: 'BGU Boombox', res: 0, stat: 'tape', per: 0.03, cost: 8 },
  { name: 'BGU Hustle', res: 0, stat: 'spawn', per: 0.002, cost: 12, soft: 150 },
  { name: 'BGU WOOF', res: 1, stat: 'woof', per: 0.08, cost: 1 },
  { name: 'BGU Treats', res: 1, stat: 'treat', per: 0.01, cost: 2, soft: 400 },
  { name: 'BGU Kibble', res: 1, stat: 'kibble', per: 0.06, cost: 3 },
  { name: 'BGU Slobber', res: 1, stat: 'drool', per: 0.05, cost: 5 },
  { name: 'BGU Kennel', res: 1, stat: 'stash', per: 0.06, cost: 8 },
  { name: 'BGU Claws', res: 1, stat: 'claw', per: 0.01, cost: 12, soft: 300 },
];

export const SHOP = [
  { id: 'zpow', name: 'Zoomies Power', desc: '+1 base Zoomies power', cost: 5, grow: 1.18, res: 0 },
  { id: 'zcap', name: 'Zoomies Cap', desc: '+500 base Zoomies cap', cost: 3, grow: 1.12, res: 0 },
  { id: 'zreg', name: 'Zoomies Regen', desc: '+50 base Zoomies per second', cost: 3, grow: 1.14, res: 0 },
  { id: 'mpow', name: 'Mojo Power', desc: '+1 base Mojo power', cost: 25, grow: 1.18, res: 1, req: 'stash' },
  { id: 'mcap', name: 'Mojo Cap', desc: '+250 base Mojo cap', cost: 15, grow: 1.12, res: 1, req: 'stash' },
  { id: 'mreg', name: 'Mojo Regen', desc: '+20 base Mojo per second', cost: 15, grow: 1.14, res: 1, req: 'stash' },
  { id: 'rich', name: 'Pedigree Papers', desc: '×1.35 Bite & Grit', cost: 20, grow: 1.9 },
  { id: 'gym', name: 'Gym Membership', desc: '+10% Power & Toughness', cost: 30, grow: 1.35, max: 100 },
  { id: 'auto', name: 'Self-Walking Leash', desc: 'Training fills itself and moves on automatically', cost: 15, grow: 1, max: 1 },
  { id: 'pounce', name: 'Hair-Trigger Pounce', desc: 'Auto-challenge bosses you can beat', cost: 10, grow: 1, max: 1 },
  { id: 'bank', name: 'Bury It for Later', desc: 'Keep 10% of Forge and Time Kennel levels on re-pup', cost: 200, grow: 3, max: 5, req: 'stash' },
  { id: 'daycare', name: 'Doggy Daycare Slot', desc: 'One more item levels up while you play', cost: 150, grow: 4, max: 4 },
  { id: 'seed', name: 'Head Start', desc: 'Begin each life with 20% of last life’s training', cost: 400, grow: 5, max: 3 },
];

export const PERKS = [
  { id: 'p_z', name: 'Zoomies Perk', fx: { zpow: 0.2, zcap: 0.2 }, cost: 2, grow: 1.5, max: 25 },
  { id: 'p_m', name: 'Mojo Perk', fx: { mpow: 0.2, mcap: 0.2 }, cost: 2, grow: 1.5, max: 25 },
  { id: 'p_h', name: 'Climber’s Perk', fx: { hunt: 0.1 }, cost: 3, grow: 1.5, max: 25 },
  { id: 'p_b', name: 'Top Dog Perk', fx: { boss: 1 }, cost: 3, grow: 1.6, max: 25 },
  { id: 'p_t', name: 'Snack Perk', fx: { treat: 0.1 }, cost: 5, grow: 1.7, max: 15 },
  { id: 'p_d', name: 'Double Training', fx: { train: 1 }, cost: 25, grow: 6, max: 3 },
  { id: 'p_f', name: 'Impatient Fiends', fx: {}, desc: '−10% Archfiend cooldown', cost: 15, grow: 2.5, max: 5 },
  { id: 'p_l', name: 'Sharper Drops', fx: {}, desc: '+2 levels on every drop', cost: 10, grow: 2, max: 10 },
  { id: 'p_s', name: 'Extra Slot', fx: {}, desc: '+1 Digger and Scruff slot', cost: 60, grow: 5, max: 3 },
  { id: 'p_g', name: 'Greased Groove', fx: { bgu: 0.25 }, cost: 20, grow: 1.8, max: 15 },
];

export const FRUITS = [
  { name: 'Mango of Plenty', cost: 0, grow: 120, desc: 'A burst of kibble.' },
  { name: 'Mango of Knowledge', cost: 5, grow: 240, desc: 'A handful of Treats.' },
  { name: 'Mango of Fury', cost: 15, grow: 300, desc: 'Permanent +Bite & Grit.', stat: 'boss', per: 0.5 },
  { name: 'Mango of Muscle', cost: 40, grow: 360, desc: 'Permanent +Power & Toughness.', stat: 'hunt', per: 0.04 },
  { name: 'Mango of Destiny', cost: 100, grow: 480, desc: 'Permanent +WOOF.', stat: 'woof', per: 0.25 },
  { name: 'Golden Mango', cost: 250, grow: 600, desc: 'Permanent +Treats and seeds.', stat: 'treat', per: 0.05 },
];

export const DIGGERS = [
  { name: 'Digger of Doom', stat: 'boss', per: 1.0 },
  { name: 'Digger of Gains', stat: 'hunt', per: 0.12 },
  { name: 'Digger of Trinkets', stat: 'drop', per: 0.12 },
  { name: 'Digger of Zoom', stat: 'zpow', per: 0.15 },
  { name: 'Digger of Mojo', stat: 'mpow', per: 0.15 },
  { name: 'Digger of Numbers', stat: 'bgu', per: 0.15 },
  { name: 'Digger of Destiny', stat: 'woof', per: 0.6 },
  { name: 'Digger of Biscuits', stat: 'treat', per: 0.08 },
];

export const SCRUFFS = [
  { name: 'Distinguished Goatee', stat: 'boss', per: 0.05 },
  { name: 'Mutton Chops', stat: 'hunt', per: 0.006 },
  { name: 'Handlebar ’Stache', stat: 'drop', per: 0.006 },
  { name: 'Soul Patch', stat: 'woof', per: 0.04 },
  { name: 'Wizard Beard', stat: 'bgu', per: 0.01 },
  { name: 'Mane Event', stat: 'kibble', per: 0.05 },
];

export const QUIRKS = [
  { id: 'q_z', name: 'Boundless Zoomies', fx: { zpow: 0.5 }, cost: 10, grow: 1.6, max: 20 },
  { id: 'q_m', name: 'Deep Mojo', fx: { mpow: 0.5 }, cost: 10, grow: 1.6, max: 20 },
  { id: 'q_h', name: 'Thick Coat', fx: { hunt: 0.2 }, cost: 15, grow: 1.6, max: 20 },
  { id: 'q_b', name: 'Apex Howl', fx: { boss: 5 }, cost: 15, grow: 1.8, max: 20 },
  { id: 'q_w', name: 'Old Soul', fx: { woof: 2 }, cost: 25, grow: 2, max: 10 },
  { id: 'q_f', name: 'Long Frenzy', fx: { frenzy: 0.1 }, cost: 20, grow: 2, max: 5 },
  { id: 'q_c', name: 'Quick Paws', fx: { cdr: 0.04 }, cost: 30, grow: 2, max: 5 },
  { id: 'q_t', name: 'Gourmet Nose', fx: { treat: 0.2 }, cost: 40, grow: 2, max: 10 },
];

export const MIX_STATS = ['boss', 'hunt', 'zpow', 'mpow', 'kibble', 'drop', 'treat', 'woof', 'bgu', 'tape'];
export const MIX_BASE = { boss: 2, hunt: 0.08, zpow: 0.1, mpow: 0.1, kibble: 0.5, drop: 0.06, treat: 0.05, woof: 0.8, bgu: 0.1, tape: 0.3 };
export const MIX_NAMES = ['Sunset Drive', 'Monsoon Romance', 'Chase Through the Bazaar', 'Slow-Motion Splash', 'Neon Heartbreak', 'Howl Track No. 9', 'Rooftop Rendezvous', 'Linen & Longing', 'Saxophone Alibi', 'Postcard from Nowhere'];
export const RARITY = [{ name: 'Demo', mult: 1, col: '#b8b0a0' }, { name: 'B-Side', mult: 1.8, col: '#6ad08a' }, { name: 'Single', mult: 3, col: '#5ab0ff' }, { name: 'Chart Topper', mult: 5, col: '#d07aff' }, { name: 'Platinum', mult: 9, col: '#ffc040' }];

export const WISHES = [
  { name: 'I wish I was louder', fx: { boss: 20 }, cost: 1, max: 10 },
  { name: 'I wish cats were slower', fx: { hunt: 0.5 }, cost: 1, max: 10 },
  { name: 'I wish for infinite zoomies', fx: { zpow: 1, mpow: 1 }, cost: 2, max: 10 },
  { name: 'I wish numbers went up faster', fx: { bgu: 1 }, cost: 3, max: 10 },
  { name: 'I wish every day was my birthday', fx: { treat: 0.5 }, cost: 4, max: 5 },
  { name: 'I wish to be reborn fabulous', fx: { woof: 10 }, cost: 5, max: 10 },
  { name: 'I wish the postman would pay', fx: { kibble: 20, drop: 0.5 }, cost: 6, max: 5 },
  { name: 'I wish this never ends', fx: { frenzy: 0.5, hype: 0.5 }, cost: 8, max: 1 },
];

export const CHALLENGES = [
  { id: 'basic', name: 'Back to Basics', goal: 24, step: 4, max: 5, desc: 'No extra rules. Just climb.', reward: '+25% Treats', fx: { treat: 0.25 } },
  { id: 'noforge', name: 'No Forge', goal: 22, step: 3, max: 5, desc: 'The Bone Forge is closed.', reward: '+100% Forge bonus', fx: { forge: 1 } },
  { id: 'nogear', name: 'Au Naturel', goal: 24, step: 3, max: 5, desc: 'Equipment gives nothing.', reward: '+25% Power & Toughness', fx: { hunt: 0.25 } },
  { id: 'speed', name: 'Ten-Minute Zoom', goal: 22, step: 3, max: 5, desc: 'Reach the target within 10 minutes of starting.', reward: '+100% WOOF', fx: { woof: 1 } },
  { id: 'nobgu', name: 'Numbers Stay Down', goal: 26, step: 3, max: 5, desc: 'BGU bonuses are disabled.', reward: '+50% BGU speed', fx: { bgu: 0.5 } },
  { id: 'onelife', name: 'One Life', goal: 26, step: 3, max: 5, desc: 'No re-pupping until you finish or quit.', reward: '−10% Archfiend cooldown, +50% Mojo', fx: { mpow: 0.5 } },
  { id: 'troll', name: 'Gremlin Interference', goal: 24, step: 3, max: 5, desc: 'Every 45 s a gremlin steals your allocation or your kibble.', reward: '+50% Zoomies power', fx: { zpow: 0.5 } },
];

export const DIFFS = [
  // shift: extra growth steps on every boss. amp: exponent applied to earned multipliers.
  { name: 'Good Boy', col: '#7ad08a', shift: 0, woof: 1, cost: 1, reward: 1, amp: 1 },
  { name: 'Bad Dog', col: '#ff9a3a', shift: 24, woof: 1, cost: 200, reward: 20, amp: 1.6 },
  { name: 'FERAL', col: '#ff3a6a', shift: 40, woof: 1, cost: 4e4, reward: 400, amp: 2.1 },
];

// ---------------------------------------------------------------- achievements: [id, name, stat, goal, desc]
export const ACH = [
  ['b1', 'First Blood (Ketchup)', 'best', 1, 'Beat your first boss'],
  ['b10', 'Local Nuisance', 'best', 10, 'Beat boss 10'],
  ['b25', 'Neighbourhood Watch', 'best', 25, 'Beat boss 25'],
  ['b50', 'Most Wanting', 'best', 50, 'Beat boss 50'],
  ['b75', 'Action Hero', 'best', 75, 'Beat boss 75'],
  ['b100', 'Top of the Bill', 'best', 100, 'Beat boss 100'],
  ['b150', 'Post-Credits Scene', 'best', 150, 'Beat boss 150'],
  ['r1', 'Hello Again, World', 'rebirths', 1, 'Re-pup once'],
  ['r10', 'Serial Puppy', 'rebirths', 10, 'Re-pup 10 times'],
  ['r50', 'Who’s a New Boy', 'rebirths', 50, 'Re-pup 50 times'],
  ['r200', 'Eternal Good Boy', 'rebirths', 200, 'Re-pup 200 times'],
  ['k100', 'Pest Control', 'kills', 100, 'Defeat 100 cats'],
  ['k2k', 'Cat Herder', 'kills', 2000, 'Defeat 2,000 cats'],
  ['k50k', 'Apex Predator', 'kills', 50000, 'Defeat 50,000 cats'],
  ['s1', 'Dressed for It', 'sets', 1, 'Wear a full set'],
  ['m1', 'Fashion Icon', 'mastered', 1, 'Master a set'],
  ['m6', 'Supermodel', 'mastered', 6, 'Master 6 sets'],
  ['m12', 'Every Look, Ever', 'mastered', 12, 'Master all 12 sets'],
  ['f1', 'Receipts Provided', 'fiends', 1, 'Defeat an Archfiend'],
  ['f4', 'Fiend Folio', 'fiendsUniq', 4, 'Defeat 4 different Archfiends'],
  ['f8', 'The Cat Came Back. Twice.', 'fiendsUniq', 8, 'Defeat all 8 Archfiends'],
  ['f100', 'Exorcist on Retainer', 'fiends', 100, 'Defeat 100 Archfiends'],
  ['p10', 'Untouchable', 'perfects', 10, 'Land 10 perfect dodges'],
  ['p250', 'Choreographed', 'perfects', 250, 'Land 250 perfect dodges'],
  ['z10', 'Off the Leash', 'frenzies', 10, 'Unleash 10 frenzies'],
  ['y1k', 'Sore Throat', 'barks', 1000, 'Bark 1,000 times'],
  ['t50', 'Halfway Up a Tree', 'tower', 50, 'Reach Cat Tree floor 50'],
  ['t200', 'Afraid of Nothing', 'tower', 200, 'Reach Cat Tree floor 200'],
  ['c5', 'Glutton for Punishment', 'chals', 5, 'Finish 5 challenges'],
  ['c35', 'Completionist Howl', 'chals', 35, 'Finish every challenge'],
  ['h10', 'Why Do I Dig', 'holes', 10, 'Throw kibble in the Hole 10 times'],
  ['g50', 'Orchard Keeper', 'fruits', 50, 'Harvest 50 mangoes'],
  ['q25', 'Good Fetch', 'quests', 25, 'Finish 25 fetch quests'],
  ['x25', 'Mixtape for a Friend', 'mixes', 25, 'Play 25 mixtapes'],
  ['raid1', 'Pack Animal', 'raids', 1, 'Win a Rift Raid'],
  ['raid25', 'Leader of the Pack', 'raids', 25, 'Win 25 Rift Raids'],
  ['gift10', 'Sharing Is Caring', 'gifts', 10, 'Toss 10 bones to packmates'],
  ['tag5', 'It Was a Good Tag', 'tag', 5, 'Ascend the Lost Tag 5 times'],
  ['d1', 'Bad to the Bone', 'diff', 1, 'Enter Bad Dog difficulty'],
  ['d2', 'Absolutely Feral', 'diff', 2, 'Enter FERAL difficulty'],
  ['pet', 'Who’s a Good Boy?', 'pets', 50, 'Pet yourself 50 times'],
  ['save', 'Responsible Owner', 'saves', 1, 'Export a save code'],
];

export const PACK_NAMES = ['Biscuit', 'Roxanne', 'Ziggy', 'Maverick', 'Dolly', 'Banjo', 'Cleo', 'Turbo', 'Nacho', 'Velvet', 'Rocco', 'Flash', 'Maple', 'Duke', 'Pixel', 'Sable', 'Waffles', 'Juno', 'Cosmo', 'Pretzel'];
export const EMOTES = ['Woof!', 'Arooo!', 'Good dog!', 'On the hunt!', '*wags*', 'Nice jacket!'];
export const RAIDS = ['Gigapuss the Unblinking', 'Mt. Fluffmore', 'The Yarn That Ate the Sky', 'Catastrophe Prime', 'Old Man Hiss'];

// Items, skills, abilities, mobs, bosses, cast and recipes.

export const TIERS = {
  bronze: { name: 'Bronze', col: '#c8803c', rank: 0 },
  silver: { name: 'Silver', col: '#c8d0dc', rank: 1 },
  gold: { name: 'Gold', col: '#f0c040', rank: 2 },
  platinum: { name: 'Platinum', col: '#8ae8f0', rank: 3 },
  legendary: { name: 'Legendary', col: '#ff7a30', rank: 4 },
  celestial: { name: 'Celestial', col: '#d080ff', rank: 5 },
};
export const STATS = ['str', 'int', 'con', 'dex', 'cha'];
export const STAT_NAMES = { str: 'Strength', int: 'Intelligence', con: 'Constitution', dex: 'Dexterity', cha: 'Charisma' };
export const STAT_HELP = { str: 'Melee damage', int: 'Mana, healing and bomb damage', con: 'Health and regeneration', dex: 'Critical hits and dodge recovery', cha: 'Hype and viewer gains' };

// kind: gear | use | ammo | tome | quest | junk | pass
const I = (name, kind, icon, desc, o = {}) => ({ name, kind, icon, desc, val: 1, ...o });
export const ITEMS = {
  // Carl's gear
  gloves: I('Common Fingerless Gloves', 'gear', 'glove', 'Fingerless. Slightly warmer than nothing.', { slot: 'hands', tier: 'bronze', st: { dex: 1 }, val: 2 }),
  cloak: I('Enchanted Nightgaunt Cloak of Stoutness', 'gear', 'cloak', '+4 Constitution. Resists poison. Looks like a discount superhero costume.', { slot: 'back', tier: 'gold', st: { con: 4 }, fx: { resist: 0.5 }, val: 60 }),
  trollskin: I('Enchanted Trollskin Shirt of Pummeling', 'gear', 'shirt', '+7 Regeneration. Melee debuffs slide right off.', { slot: 'chest', tier: 'gold', fx: { regen: 7 }, val: 80 }),
  toering: I('Enchanted Toe Ring of the Splatter Skunk', 'gear', 'ring', '+3 Strength, +3 Powerful Strike. It is a toe ring.', { slot: 'toe', tier: 'gold', st: { str: 3 }, fx: { heavy: 0.3 }, val: 50 }),
  ring1: I('Silver Ring of Constitution', 'gear', 'ring', '+1 Constitution.', { slot: 'ring', tier: 'silver', st: { con: 1 }, val: 15 }),
  ring2: I('Ring of Greater Constitution', 'gear', 'ring', '+2 Constitution.', { slot: 'ring2', tier: 'silver', st: { con: 2 }, val: 25 }),
  kneepads: I('Enchanted Spiked Kneepads of the Shade Gnoll Riot Forces', 'gear', 'pads', '10% damage reflect. Cancels momentum attacks. Stronger kicks.', { slot: 'legs', tier: 'gold', fx: { reflect: 0.1, kick: 0.25 }, val: 55 }),
  gauntlet: I('Enchanted War Gauntlet of the Exalted Grull', 'gear', 'fist', '+3 Strength, +1 Dexterity, +2 Iron Punch. Chance to stun. Forms when you clench a fist.', { slot: 'hands', tier: 'gold', st: { str: 3, dex: 1 }, fx: { stun: 0.1, punch: 0.2 }, val: 90 }),
  bigboi: I('Enchanted BigBoi Boxers', 'gear', 'boxers', '+2 Constitution. Grants Protective Shell. Covered in little hearts.', { slot: 'under', tier: 'silver', st: { con: 2 }, val: 45 }),
  cowboyhat: I('Cowboy Hat', 'gear', 'hat', 'An ordinary cowboy hat. +1 Charisma, somehow.', { slot: 'head', tier: 'bronze', st: { cha: 1 }, val: 3 }),
  boots: I('Tactical Boots', 'gear', 'boot', "The Maestro's parting gift. Wearing them disables every barefoot bonus.", { slot: 'feet', tier: 'bronze', fx: { shod: 1 }, val: 2 }),
  cudgel: I('Toad Cudgel', 'junk', 'club', 'A stick with ambitions of being a bat. Your fists are better.', { val: 1 }),
  poker: I('Fireplace Poker', 'junk', 'sword', 'Wrought iron with a screw-on tip. Your fists are better.', { val: 1 }),
  chain: I('Chain Leash', 'junk', 'chain', 'Improvised weapon from the Hoarder\'s lair.', { val: 2 }),
  // sponsor gear
  amulet: I('Sponsor\'s Amulet', 'gear', 'amulet', '+2 Charisma. A fan favorite trinket.', { slot: 'neck', tier: 'silver', st: { cha: 2 }, val: 30 }),
  belt: I('Belt of the Brawler', 'gear', 'belt', '+2 Strength, +1 Constitution.', { slot: 'belt', tier: 'gold', st: { str: 2, con: 1 }, val: 40 }),
  anklet: I('Anklet of Swift Feet', 'gear', 'ring', '+2 Dexterity. Faster dodges.', { slot: 'ankle', tier: 'silver', st: { dex: 2 }, fx: { dodge: 0.3 }, val: 30 }),
  charmstone: I('Thinking Cap Charm', 'gear', 'amulet', '+3 Intelligence. Nobody will believe it.', { slot: 'neck', tier: 'gold', st: { int: 3 }, val: 40 }),
  // Donut's gear
  crown: I('Enchanted Crown of the Sepsis Sovereign', 'gear', 'crown', '+5 Intelligence. 15% chance to inflict Sepsis. Makes the wearer an heir of the Blood Sultanate.', { slot: 'dhead', who: 'donut', tier: 'legendary', st: { int: 5 }, fx: { sepsis: 0.15 }, val: 200 }),
  charm: I('Talisman of the Slate Butterfly', 'gear', 'amulet', '+1 Intelligence, +4 Light on Your Feet. Fairies stay friendly.', { slot: 'dneck', who: 'donut', tier: 'gold', st: { int: 1 }, fx: { dodge: 0.2 }, val: 50 }),
  crupper: I('Enchanted Fae Scale Quadruped Crupper of the Fleet', 'gear', 'shield', '+2 Dexterity. Light fairy-steel scale armor.', { slot: 'dbody', who: 'donut', tier: 'bronze', st: { dex: 2 }, fx: { armor: 0.15 }, val: 30 }),
  brush: I('Enchanted Fur Brush of the Ecclesiastic', 'gear', 'brush', '+2 Constitution for Donut when brushed nightly.', { slot: 'dtool', who: 'donut', tier: 'bronze', st: { con: 2 }, auto: 1, val: 30 }),

  // consumables
  potion: I('Healing Potion', 'use', 'potion', 'Restores half your health.', { use: 'heal', val: 5 }),
  mana: I('Mana Potion', 'use', 'mana', 'Restores all mana.', { use: 'mana', val: 5 }),
  antidote: I('Poison Antidote', 'use', 'antidote', 'Cures poison and other afflictions.', { use: 'cure', val: 4 }),
  bandage: I('Bandage', 'use', 'bandage', 'Stops bleeding and restores a little health.', { use: 'bandage', val: 2 }),
  ironskin: I('Potion of Iron Skin', 'use', 'shield', 'Halves damage taken for 20 seconds.', { use: 'iron', val: 10 }),
  healscroll: I('Scroll of Healing', 'use', 'scroll', 'Restores 40% health with no potion cooldown.', { use: 'scroll', val: 6 }),
  fogscroll: I('Scroll of Confusing Fog', 'use', 'fog', 'Mobs lose track of you for 6 seconds.', { use: 'fog', val: 12 }),
  smoke: I('Goblin Smoke Bomb', 'use', 'smoke', 'A stinking cloud that confuses mobs for 4 seconds.', { use: 'smoke', val: 6 }),
  toast: I('Mana Toast', 'use', 'toast', 'It is toast. It refills mana.', { use: 'mana', val: 6 }),
  smoothie: I('Rev-Up Immunity Smoothie', 'use', 'cup', 'Cures the Taint and grants immunity for 30 seconds. Tastes awful.', { use: 'immune', val: 8 }),
  scratcher: I('Fireball or Custard?', 'use', 'ticket', 'Five scratches. Each hits the nearest mob with a huge fireball or a healing glob of custard. 50/50.', { use: 'scratch', charges: 5, tier: 'platinum', val: 150 }),
  goldrush: I('Dungeon Gold Rush!', 'use', 'ticket', "Donut's scratch ticket. Six scratches of wildly mixed fortune.", { use: 'rush', charges: 6, who: 'donut', tier: 'platinum', val: 150 }),
  biscuit: I('Crawler Biscuit', 'use', 'food', 'A day of bland nutrition. Restores 10% health.', { use: 'snack', val: 1 }),
  petbiscuit: I('Pet Biscuit', 'junk', 'food', 'Donut insists these are hers.', { val: 1 }),

  // ammunition
  dynamite: I('Goblin Dynamite', 'ammo', 'bomb', 'Volatile. Throw it and stand well back.', { val: 6 }),
  hoblobber: I('Goblin Grenade', 'ammo', 'grenade', 'A round iron bomb from the Bomb Bards. Counts as dynamite.', { val: 8 }),
  jug: I("Carl's Jug O' Boom", 'ammo', 'jug', 'Your own invention. A small blast and a wide patch of blue fire.', { val: 8 }),
  shuriken: I('Enchanted Shuriken of Bloodlust', 'ammo', 'star', 'Each hit on the same target deals 8% more, compounding.', { val: 3 }),

  // tomes and passes
  missiletome: I('Tome of Magic Missile', 'tome', 'book', 'Teaches Magic Missile.', { who: 'donut', val: 20 }),
  torchtome: I('Tome of Torch', 'tome', 'book', 'Teaches Torch, a floating wisp of light.', { who: 'donut', val: 15 }),
  wisp: I('Tome of Wisp Armor', 'tome', 'book', 'Blocks most magic damage. Costs five mana, which you do not have.', { val: 120 }),
  minionarmy: I('Tome of Minion Army', 'tome', 'book', 'Turns enemies into allies. Costs fifty mana.', { who: 'donut', val: 100 }),
  crittertome: I('Tome of Heal Critter', 'tome', 'book', 'Heals pets. Suspiciously convenient.', { who: 'donut', val: 20 }),
  goblinpass: I('Goblin Pass', 'pass', 'tattoo', 'A forearm tattoo. Goblins hold their fire. Fairies hit you 20% harder.', { val: 10 }),
  desperado: I('Desperado Pass', 'pass', 'tattoo', 'A bleeding dagger tattoo. Entry to the Desperado Club.', { val: 40 }),
  valuepotion: I('Determine Value Potion', 'quest', 'potion', '+1 Determine Value. Sorts your loot by worth.', { val: 30 }),
  cheatcode: I('Cheat Code Potion', 'quest', 'potion', '+3 to a recently used combat skill.', { tier: 'silver', val: 60 }),
  pedicure: I('Enchanted Pedicure Kit of the Sylph', 'quest', 'foot', 'Barefoot only: +15% kick damage and +3 Smush.', { tier: 'platinum', val: 140 }),
  enhanced: I('Enhanced Pet Biscuit', 'quest', 'food', 'Feed to your pet at your own risk.', { tier: 'legendary', val: 200 }),
  healcritter: I('Scroll of Heal Critter', 'quest', 'scroll', 'Heals a pet. Only a pet.', { val: 5 }),

  // story items
  pot: I('Cooking Pot', 'junk', 'hat', "Liberated from a goblin engineer's head."),
  smokes: I('Cigarettes', 'junk', 'misc', 'A dwindling pack.'),
  lighter: I('Lighter', 'junk', 'fire', 'For torches and fuses.'),
  torch: I('Torch', 'junk', 'fire', 'Donut has hundreds more.'),
  steak: I('Uncooked Llama Steak', 'junk', 'food', 'Gamey.'),
  zoomies: I('Llama Zoomies', 'quest', 'bag', 'A baggie of something goblins badly want.', { val: 10 }),
  pelt: I('Rat Pelt', 'junk', 'misc', 'Crafting material.'),
  carapace: I('Scatterer Carapace', 'junk', 'shield', 'Crafting material.', { val: 2 }),
  hemolymph: I('Vial of Hemolymph', 'junk', 'potion', 'Alchemy material.', { val: 2 }),
  funpowder: I('Satchel of Funpowder', 'junk', 'bag', 'Fictional goblin blasting powder. Handle with oven mitts.', { val: 4 }),
  nmap: I('Neighborhood Map', 'quest', 'map', 'Reveals the surrounding neighborhood.', { val: 10 }),
  fieldguide: I('Borough Field Guide', 'quest', 'map', 'Lists the monsters of nearby quadrants.', { val: 20 }),
  chopper: I('Goblin Copper Chopper', 'quest', 'wheel', 'Steam-powered bike with a sidecar. No gauges.', { val: 110 }),
  coal: I('Lump of Coal', 'junk', 'misc', 'Chopper fuel.'),
  tools: I('Goblin Tools', 'junk', 'tool', 'Riveters, wrenches and things with teeth.', { val: 8 }),
  scrap: I('Scrap Plating', 'junk', 'misc', 'Building material.'),
  pus: I('Hobgoblin Pus', 'quest', 'goo', 'A stable, fictional goblin explosive. Set off by a detonator.', { val: 15 }),
  detonator: I('Hobgoblin Detonator', 'quest', 'tool', 'Five-second fuse. Fires up to ten charges.', { val: 40 }),
  oil: I('Bleeding Oil', 'junk', 'potion', 'Makes edged wounds bleed longer.', { val: 6 }),
  khakis: I('Bloodstained Khakis', 'junk', 'misc', 'They do not fit.'),
  paint: I('Spray Paint', 'junk', 'misc', "Borrowed from Agatha's cart."),
  weights: I('Gym Weights', 'junk', 'misc', 'Hundreds of pounds of iron.'),
  gooinator: I('Goo-Inator 3000', 'junk', 'tool', 'Workbench tool for shaping materials.', { val: 30 }),
  gorgon: I('Gorgon Fusing Tool', 'junk', 'tool', 'Workbench tool that hardens or softens materials.', { val: 30 }),
  ticket: I('Desperado Club Drink Ticket', 'junk', 'ticket', 'Good for one free "drink."', { val: 3 }),
  necklace: I('Ruby Necklace', 'junk', 'amulet', 'Unenchanted but valuable.', { val: 35 }),
  moonshine: I('Rev-Up Moonshine', 'junk', 'jug', 'Fictional accelerant distilled from grub slime.', { val: 4 }),
  slingshot: I('Slingshot', 'junk', 'bow', 'Weak, but knocks flying mobs out of the air.', { val: 3 }),
  pamphlet: I('Rev-Up Pamphlet', 'junk', 'scroll', '"It\'s not a pyramid!"'),
  essence: I('Laminak Essence', 'quest', 'goo', 'Alchemy material. Protects against disease.', { val: 12 }),
  alchemy: I('Alchemy Table', 'junk', 'table', 'Crafting station. Apparently indestructible.', { val: 70 }),
  blender: I('Pedal Blender', 'junk', 'wheel', 'An exercise bike that makes smoothies.', { val: 5 }),
  recipe: I('Immunity Smoothie Recipe', 'quest', 'scroll', 'Moonshine plus laminak essence.', { val: 5 }),
  sapper: I("Sapper's Table", 'junk', 'table', 'Crafting station for traps and explosives.', { val: 80 }),
  trigger: I('Proximity Trigger', 'junk', 'tool', 'Adds activation conditions to traps.', { val: 100 }),
  spikemod: I('Spike Trap Module', 'use', 'spikes', 'Drops a spike trap that wounds mobs crossing it.', { use: 'trap', val: 20 }),
  alarmmod: I('Alarm Trap Module', 'use', 'bell', 'Startles nearby mobs, stunning them briefly.', { use: 'alarm', val: 20 }),
  penkey: I('Master Pen Key', 'quest', 'key', 'Opens one cage, then breaks.', { val: 10 }),
  petcage: I('Gerbil Cage', 'junk', 'misc', 'Now serving as a pet carrier.'),
};

export const SKILLS = {
  unarmed: ['Unarmed Combat', 'Fighting without a weapon.'],
  electric: ['Basic Electrical Repair', 'Your day job, back when there were days.'],
  swim: ['Swimming', 'Coast Guard training.'],
  pugilism: ['Pugilism', '+4% punch damage per level.'],
  foot: ['Foot Soldier', '+4% kick and stomp damage per level.'],
  smush: ['Smush', '+6% damage to small mobs per level while barefoot.'],
  ironpunch: ['Iron Punch', '+3% punch damage per level and a little armor.'],
  explosives: ['Explosives Handling', '+5% bomb damage per level.'],
  ied: ['Improvised Explosives', '+3% bomb radius per level.'],
  incendiary: ['Incendiary Devices', '+6% fire damage per level.'],
  pilot: ['Chopper Pilot', 'Steadier handling at speed.'],
  value: ['Determine Value', 'Sorts loot by worth.'],
  mechanic: ['Goblin Mechanics', 'Building things with wheels.'],
  slingshot: ['Slingshot', '+5% slingshot damage per level.'],
};
export const DSKILLS = { missile: ['Magic Missile', "Donut's signature bolt."], claws: ['Slice Attack', 'Claw damage.'], raise: ['Second Chance', 'Raises a fallen mob to fight for her.'] };

// Hotbar abilities. `item` is consumed; `donut` abilities are cast by her.
export const ABILITIES = {
  heal: { name: 'Heal', icon: 'heal', key: 'heal', cd: 14, mana: 2, desc: 'Restore about a quarter of your health.' },
  potion: { name: 'Potion', icon: 'potion', item: 'potion', cd: 12, desc: 'Restore 50% health.' },
  missile: { name: 'Magic Missile', icon: 'missile', donut: 1, cd: 2.5, mana: 3, desc: 'Donut fires a heavy bolt that stuns.' },
  bomb: { name: 'Dynamite', icon: 'bomb', item: 'dynamite', alt: 'hoblobber', cd: 1.2, desc: 'Lob an explosive.' },
  jug: { name: "Jug O' Boom", icon: 'jug', item: 'jug', cd: 1.2, desc: 'Lob a fire bottle that leaves burning ground.' },
  shuriken: { name: 'Shuriken', icon: 'star', item: 'shuriken', cd: 0.35, desc: 'Throw a star. Damage compounds per hit.' },
  sling: { name: 'Slingshot', icon: 'bow', cd: 0.8, desc: 'Knocks flyers out of the air.' },
  fog: { name: 'Confusing Fog', icon: 'fog', item: 'fogscroll', alt: 'smoke', cd: 8, desc: 'Mobs lose you for several seconds.' },
  raise: { name: 'Second Chance', icon: 'raise', donut: 1, cd: 12, mana: 5, desc: 'Donut raises a fallen mob as an ally.' },
  shell: { name: 'Protective Shell', icon: 'shield', cd: 45, desc: 'A dome that throws mobs back for 8 seconds.' },
  puddle: { name: 'Puddle Jumper', icon: 'portal', donut: 1, cd: 30, mana: 5, desc: 'Blink forward and heal a little.' },
  torch: { name: 'Torch', icon: 'fire', donut: 1, passive: 1, desc: 'A wisp of light follows the party.' },
  scratch: { name: 'Scratch Ticket', icon: 'ticket', item: 'scratcher', alt: 'goldrush', cd: 10, desc: 'Gamble on a scratch ticket.' },
  taunt: { name: 'Showboat', icon: 'star2', cd: 6, desc: 'Play to the cameras for hype.' },
};
export const HOTBAR = ['heal', 'potion', 'missile', 'bomb', 'jug', 'shuriken', 'sling', 'fog', 'raise', 'shell', 'puddle', 'scratch'];

// Mobs. hp and dmg are multiples of the curve for the player's level.
// ai: melee, swarm, charger, ranged, bomber, brute, flyer, turret, still
const M = (name, lvl, look, ai, o = {}) => ({ name, lvl, look, ai, hp: 1, dmg: 1, speed: 4.2, r: 0.5, reach: 1.6, xp: 10, ...o });
export const MOBS = {
  goblin: M('Goblin', 2, 'goblin', 'melee', { hp: 1, speed: 4.4 }),
  engineer: M('Goblin Engineer', 3, 'engineer', 'melee', { hp: 1.8, dmg: 1.2 }),
  bard: M('Goblin Bomb Bard', 5, 'bard', 'ranged', { hp: 1.5, shot: 'bomb', range: 12 }),
  shamanka: M('Goblin Shamanka', 7, 'shamanka', 'ranged', { hp: 2, shot: 'goo', range: 12 }),
  llama: M('Bad Llama', 3, 'llama', 'ranged', { hp: 4, dmg: 1.3, shot: 'lava', range: 13, r: 0.8, speed: 3.4, weak: 'throat', xp: 40 }),
  rat: M('Giant Rat', 2, 'rat', 'swarm', { hp: 0.45, dmg: 0.6, speed: 5.5, r: 0.35, small: 1, debuff: 'poison', xp: 5 }),
  scatterer: M('Scatterer', 1, 'scatterer', 'swarm', { hp: 0.4, dmg: 0.5, speed: 5.8, r: 0.35, small: 1, xp: 4, blood: 'goo' }),
  guardian: M('Scatterer Brood Guardian', 4, 'guardian', 'charger', { hp: 1.8, dmg: 1.2, speed: 4.5, r: 0.7, xp: 20, blood: 'goo' }),
  slime: M('Green Slime', 2, 'slime', 'melee', { hp: 1.4, speed: 2.6, r: 0.7, acid: 1, blood: 'goo' }),
  sticker: M('Rot Sticker', 2, 'sticker', 'bomber', { hp: 0.35, dmg: 1.3, speed: 5.2, r: 0.35, small: 1, xp: 4, blood: 'goo' }),
  thug: M('Scat Thug', 3, 'thug', 'swarm', { hp: 0.7, dmg: 0.8, speed: 5.4, small: 1, xp: 7 }),
  pygmy: M('Troglodyte Pygmy', 2, 'pygmy', 'swarm', { hp: 0.7, dmg: 0.8, speed: 5.6, debuff: 'poison', xp: 7 }),
  basher: M('Troglodyte Basher', 3, 'basher', 'brute', { hp: 2, dmg: 1.5, speed: 3.6, r: 0.7, reach: 2.2, xp: 20 }),
  virtuoso: M('Troglodyte Virtuoso', 4, 'virtuoso', 'ranged', { hp: 1.1, shot: 'tongue', range: 8, xp: 14 }),
  tuskling: M('Tuskling Knight', 4, 'tuskling', 'melee', { hp: 0.9, speed: 3.8, r: 0.6 }),
  dame: M('Tuskling Socialite', 4, 'dame', 'charger', { hp: 0.9, dmg: 1.2, speed: 4.6, r: 0.55 }),
  grub: M('Brindle Grub', 2, 'grub', 'swarm', { hp: 0.3, dmg: 0.3, speed: 2.2, r: 0.35, small: 1, xp: 2, blood: 'goo' }),
  dingo: M('Danger Dingo', 5, 'dingo', 'charger', { hp: 1.6, dmg: 1.2, speed: 6.5, r: 0.7, reach: 2, xp: 18 }),
  horror: M('Mind Horror', 4, 'horror', 'ranged', { hp: 0.8, shot: 'psi', range: 11, speed: 3, fly: 1, blood: 'goo' }),
  clurichaun: M('Clurichaun Consultant', 3, 'clurichaun', 'melee', { hp: 0.8, dmg: 0.8, speed: 4, fairy: 1, debuff: 'taint', fireWeak: 1 }),
  laminak: M('Laminak Elite', 6, 'laminak', 'flyer', { hp: 3, dmg: 1.3, shot: 'goo', range: 10, speed: 5, fly: 1, fairy: 1, xp: 35 }),
  tentacle: M('Krakaren Tentacle', 8, 'tentacle', 'turret', { hp: 3, dmg: 1.4, speed: 0, r: 0.8, reach: 4.5, xp: 25 }),
  kobold: M('Kobold Rider', 5, 'kobold', 'swarm', { hp: 0.7, dmg: 0.9, speed: 6, small: 1, r: 0.4 }),
  pupa: M('Grub Pupa', 3, 'pupa', 'still', { hp: 1.2, dmg: 0, speed: 0, r: 0.8, fireWeak: 1, xp: 6, blood: 'goo' }),
  vespa: M('Brindled Vespa', 8, 'vespa', 'flyer', { hp: 1.5, dmg: 1.3, shot: 'acid', range: 11, speed: 5.5, fly: 1, r: 0.7, xp: 20, blood: 'goo' }),
};

export const BOSSES = {
  hoarder: { name: 'The Hoarder', lvl: 7, rank: 'Neighborhood Boss', look: 'hoarder', hp: 22, dmg: 1.5, speed: 3.2, r: 1.4, reach: 3.4,
    desc: 'Left alone in her mountain of refuse, the war in her head has spilled out into everything around her.',
    clue: 'Her mouth is the weak point. Strike hard while she retches up roaches.', moves: ['slam', 'summon', 'spew', 'sweep'], adds: 'scatterer', weakOn: 'summon' },
  juicer: { name: 'The Juicer', lvl: 9, rank: 'Neighborhood Boss', look: 'juicer', hp: 18, dmg: 1.6, speed: 4, r: 1.3, reach: 3.4,
    desc: 'Sculpted by the finest chemicals money can buy, he has hit a plateau. All he wanted was gains. Now he will settle for bringing the pain.',
    clue: 'Dodge his charge. When he crashes, the vein in his neck is exposed.', moves: ['slam', 'plates', 'charge', 'sweep'], weakOn: 'charge' },
  swineball: { name: 'The Ball of Swine', lvl: 15, rank: 'Borough Boss', look: 'swineball', hp: 22, dmg: 1.8, speed: 9, r: 2.6, reach: 3,
    desc: 'The Porkchop Express: thirty Tuskling nobles fused by war magic. It will not stop rolling while a single crawler stands.',
    clue: 'Lure it into the Speedbump. Wedged against the ramp, it is helpless.', moves: ['roll', 'roll', 'quake'], weakOn: 'roll' },
  krakaren: { name: 'Krakaren Clone', lvl: 10, rank: 'Neighborhood Boss', look: 'krakaren', hp: 28, dmg: 1.5, speed: 1.6, r: 2.6, reach: 5,
    desc: 'Not the Krakaren. A Krakaren. One shrieking node of a hive mind devoted to ending scientific progress.',
    clue: 'After a tentacle barrage her core gapes open. Hit it then.', moves: ['barrage', 'summon', 'spew', 'nova'], adds: 'clurichaun', weakOn: 'barrage' },
  ralph: { name: 'Ralph', lvl: 11, rank: 'Neighborhood Boss · Frenzied Gerbil', look: 'ralph', hp: 20, dmg: 1.8, speed: 8, r: 0.8, reach: 2,
    desc: 'Champion pit fighter of the kobolds. Fast, furious, and already halfway to your throat.',
    clue: 'Sidestep his leap and answer with a heavy blow to stun him.', moves: ['charge', 'frenzy', 'quake', 'charge', 'frenzy'], weakOn: 'charge', small: 1 },
};

// Cast: display name, colour, look.
export const CAST = {
  carl: ['Carl', '#e8c090'], donut: ['Princess Donut', '#d9a0ff'], n: ['', '#c8c0b0'], sys: ['System AI', '#7fe0ff'], ann: ['Announcement', '#ffd060'],
  host: ['Host', '#ff9060'], chat: ['Donut (chat)', '#d9a0ff'], cchat: ['Carl (chat)', '#e8c090'], zchat: ['Zev (Admin)', '#60e0c0'], mchat: ['Mukta (Admin)', '#ff8080'],
  mordecai: ['Mordecai', '#c0b0a0'], tally: ['Tally', '#a0c080'], qwist: ['Qwist', '#a0c080'], parsons: ['Mrs. Parsons', '#e0c0e0'],
  ba: ['B.A.', '#90d060'], face: ['Face', '#90d060'], eng: ['Goblin Engineer', '#90d060'], engineer: ['Goblin Engineer', '#90d060'], rory: ['Rory', '#b0e070'], lorelai: ['Lorelai', '#b0e070'],
  hoarder: ['The Hoarder', '#ff8070'], juicer: ['The Juicer', '#a0e060'], frank: ['Frank Q', '#80a0ff'], maggie: ['Maggie My', '#ff7090'], yvette: ['Yvette', '#c0c0c0'],
  brandon: ['Brandon', '#ff8070'], chris: ['Chris', '#90c090'], yolanda: ['Yolanda', '#60d0d0'], imani: ['Imani', '#c090ff'], agatha: ['Agatha', '#e0b080'],
  elle: ['Mrs. McGibbons', '#ffb0d0'], randall: ['Randall', '#c0c0a0'], jack: ['Jack', '#e0a060'], lexis: ['Lexis', '#f0e0a0'], odette: ['Odette', '#ff9070'],
  caroline: ['Caroline', '#a0f0a0'], max: ['Max', '#a0f0a0'], clurichaun: ['Clurichaun', '#a0d080'], laminak: ['Laminak', '#a0f0a0'], zev: ['Zev', '#60e0c0'],
  mexx: ['Mexx-55', '#80b0ff'], producer: ['Producer', '#ff8080'], mukta: ['Administrator Mukta', '#ff8080'], maestro: ['The Maestro', '#ff60c0'],
  lijun: ['Li Jun', '#80b0ff'], zhang: ['Zhang', '#c0c090'], mongo: ['Mongo', '#ff90b0'], elemental: ['Rage Elemental', '#c080ff'],
  dingo1: ['One-eyed Dingo', '#e0e0e0'], dingo2: ['Dingo', '#e0e0e0'], dingo3: ['Dingo', '#e0e0e0'], tent1: ['Tentacle', '#ff9090'], tent2: ['Tentacle', '#ff9090'],
};
export const DEFAULT_LOOK = { tally: 'bopca', rory: 'shamanka', lorelai: 'shamanka', caroline: 'fairy', max: 'fairy', eng: 'engineer', ba: 'goblin', face: 'goblin', qwist: 'bopca', randall: 'elder', jack: 'elder' };
export const CRAWLERS = new Set(['brandon', 'chris', 'yolanda', 'imani', 'agatha', 'elle', 'randall', 'jack', 'frank', 'maggie', 'lijun', 'zhang', 'elder', 'elder2', 'crawler', 'crawler2']);

// Crafting: wholly fictional components.
export const RECIPES = {
  barrelcart: { name: 'Barrel Cart', steps: ['Wedge the funpowder barrels', 'Press in the Hobgoblin Pus', 'Leave one charge as a decoy', 'Pair the snap-off detonator'] },
  redoubt: { name: 'The Speedbump', steps: ['Drop the goblin workbenches', 'Bolt on the gym racks', 'Angle the wedge plates', 'Raise the center support'] },
  jug: { name: "Jug O' Boom", steps: ['Uncork the Rev-Up moonshine', 'Swirl in a pinch of funpowder', 'Seat a torch in the neck', 'Give it a name'] },
  smoothie: { name: 'Immunity Smoothie', steps: ['Pour in Rev-Up moonshine', 'Add laminak essence', 'Pedal faster', 'Blend until pink'] },
  moab: { name: 'The Bomb Chicken', steps: ['Unbolt the sidecar', 'Frame the trailer', 'Set the launch ramp', 'Weight the bombs at the back'] },
};

// Achievements the System AI hands out for how you play.
export const FEATS = {
  k10: ['Getting the Hang of It', 'Ten kills. Somewhere a monster support group has your photo.', 'bronze', 'Adventurer'],
  k50: ['Serial Pest Control', 'Fifty kills. The janitor mobs are filing a complaint.', 'silver', 'Brawler'],
  k150: ['Walking Extinction Event', 'One hundred and fifty kills. Have you considered a hobby?', 'gold', 'Brawler'],
  stomp10: ['Sole Survivor', 'Ten kills with your feet. I would like you to know that I noticed.', 'silver', 'Shoe'],
  dodge5: ['Matador', 'Five perfect dodges. Graceful, for a man in his underwear.', 'silver', 'Adventurer'],
  multi3: ['Group Discount', 'Three kills with one blast. Efficient and deeply impersonal.', 'bronze', 'Goblin'],
  multi6: ['Overkill Is a Compliment', 'Six kills with one blast. The structural engineers are weeping.', 'gold', 'Goblin'],
  favor: ['Fan Favorite', 'The audience adores you. Try not to let it go to your head. Too late.', 'silver', 'Adventurer'],
  taunt10: ['Attention Seeker', 'Ten showboats. We get it. You are on television.', 'bronze', 'Apparel'],
  close: ['Not Today', 'Won a fight on a sliver of health. Riveting television. Terrible planning.', 'silver', 'Survivor'],
  flawless: ['Untouchable', 'Finished a boss without taking a hit. Show-off.', 'gold', 'Boss'],
  died: ['Learning Experience', 'You died. In the real dungeon that would be the end. Lucky you.', null],
  died5: ['Frequent Dier', 'Five deaths. We are considering a loyalty card.', 'bronze', 'Survivor'],
  boxes10: ['Unboxing Influencer', 'Ten loot boxes opened. Remember to like and subscribe.', null],
  craft: ['Artisan', 'A flawless build. Your shop teacher would be stunned.', 'bronze', 'Mechanic'],
  coop: ['Better Together', 'Fought alongside another live crawler. Friendship! How exploitable.', 'bronze', 'Adventurer'],
  gift: ['Philanthropist', 'Sent a gift to another crawler. Suspiciously wholesome.', null],
  raid: ['Community Service', 'Helped bring down a World Event boss with the whole crawl.', 'gold', 'Boss'],
  secret: ['Nosy', 'Found a hidden stash. Curiosity pays. Occasionally.', 'bronze', 'Looter'],
  scratch: ['Feeling Lucky', 'Scratched a ticket mid-fight. Bold financial planning.', null],
  ch10: ['Settling In', 'Ten chapters deep. Most crawlers are a stain by now.', 'bronze', 'Adventurer'],
  ch27: ['Going Down', 'Cleared the first floor. Only seventeen to go!', 'silver', 'Survivor'],
};

export const CHATTER = {
  kill: ['GET HIM CARL', 'clean hit', 'o7 goblin', 'that had to hurt', 'DONUT CARRYING AGAIN', 'clip that'],
  big: ['KABOOM', 'CINEMA', 'the barefoot bomber strikes again', 'I felt that from orbit', '10/10 no notes'],
  dodge: ['so close!', 'matrix moves', 'nice footwork', 'those FEET though'],
  hurt: ['HEAL HEAL HEAL', 'oof', 'drink a potion!!', 'this is getting tense', 'not like this'],
  taunt: ['KING', 'we love you Donut', 'say the line!', 'followed', 'iconic'],
  idle: ['is this thing on', 'boring...', 'do something', 'switching channels', 'zzz'],
  boss: ['BOSS FIGHT', 'here we go!!', 'RIP carl', 'I have money on the monster', 'LETS GOOO'],
  donut: ['all hail the princess', 'DONUT HOLES ASSEMBLE', 'protect her at all costs', 'majestic'],
};

// Origins, quirks, looks, companions, implants, brews, camp and heat.

// What the economy did to you. Chosen at creation.
export const ORIGINS = [
  { name: 'Line Cook', desc: 'Replaced by a meal-replacement algorithm.', mods: { flaskPow: 0.25, fire: 0.1 } },
  { name: 'Night Nurse', desc: 'The hospital pivoted to luxury dog MRIs.', mods: { heal: 0.25, regen: 1 } },
  { name: 'Courier', desc: 'Rated 4.79 stars. Deactivated.', mods: { moveSpd: 0.08, dodgeCd: 0.15 } },
  { name: 'Librarian', desc: 'Books were ruled a fire risk to shareholder value.', mods: { xp: 0.15, brains: 4 } },
  { name: 'Dockhand', desc: 'The cranes unionised. The humans were let go.', mods: { brawn: 5, knock: 0.3 } },
  { name: 'Mall Santa', desc: 'Christmas was acquired and made subscription-only.', mods: { guts: 5, find: 0.1 } },
  { name: 'Electrician', desc: 'Wired the smart city. Then it changed the password.', mods: { shock: 0.2, cdr: 0.05 } },
  { name: 'Zookeeper', desc: 'The zoo now only exhibits founders.', mods: { minion: 0.15, pet: 0.2 } },
  { name: 'Repo Agent', desc: 'Repossessed their own flat by mistake.', mods: { greed: 0.25, crit: 0.03 } },
  { name: 'Shift Supervisor', desc: 'Promoted to “unpaid culture champion”.', mods: { allAttr: 2 } },
];

// Pick up to two. Each has an upside and a price.
export const QUIRKS = [
  { name: 'Hoarder', desc: 'Keeps everything. Just in case.', mods: { find: 0.25, moveSpd: -0.06 } },
  { name: 'Night Owl', desc: 'Hasn’t seen noon since 2077.', mods: { crit: 0.08, hpPct: -0.1 } },
  { name: 'Iron Stomach', desc: 'Eats yoghurt of any vintage.', mods: { hpPct: 0.15, resist: 0.2, moxie: -20 } },
  { name: 'Caffeinated', desc: 'Vibrates at a low hum.', mods: { atkSpd: 0.12, armorPct: -0.15 } },
  { name: 'Haggler', desc: 'Once talked a vending machine down 40%.', mods: { greed: 0.35, dmgPct: -0.05 } },
  { name: 'Glass Jaw', desc: 'Hits like a tram, folds like a deckchair.', mods: { dmgPct: 0.2, hpPct: -0.2 } },
  { name: 'Stubborn', desc: 'Refuses to fall over on principle.', mods: { dr: 0.08, dodgeCd: -0.25 } },
  { name: 'Bleeding Heart', desc: 'Feeds strays first.', mods: { pet: 0.5, minion: 0.15, basic: -0.15 } },
  { name: 'Short Fuse', desc: 'Counts to ten. Gets to three.', mods: { rampage: 0.5, cdr: -0.1 } },
  { name: 'Conspiracy Theorist', desc: 'Was right about all of it, unfortunately.', mods: { elite: 0.25, evade: -0.03, xp: 0.05 } },
  { name: 'Sore Loser', desc: 'Fights hardest when losing.', mods: { berserk: 0.5, opener: -0.15 } },
  { name: 'Neat Freak', desc: 'Alphabetises the rubble.', mods: { area: 0.15, cdr: 0.08, find: -0.15 } },
  { name: 'Pack Rat', desc: 'Seventeen pockets, all full.', mods: { flaskCh: 1, atkSpd: -0.06 } },
  { name: 'Lightweight', desc: 'One sip and it’s karaoke.', mods: { flaskPow: 0.5, flaskCh: -1, moxieRegen: 0.2 } },
  { name: 'Show-Off', desc: 'Bows after every combo.', mods: { chainB: 0.06, critDmg: 0.2, dr: -0.05 } },
  { name: 'Cold Hands', desc: 'Warm heart. Frostbitten handshake.', mods: { addFrost: 0.15, fire: -0.2 } },
];

// Appearance. Each list index is stored in the save and sent to the crew.
export const LOOK = {
  skin: { name: 'Skin', opts: ['#f1c9a5', '#d9a47c', '#b97f58', '#8d5a3b', '#6a412b', '#4a2d20'] },
  body: { name: 'Build', opts: ['Wiry', 'Average', 'Broad', 'Stocky'] },
  height: { name: 'Height', opts: ['Short', 'Medium', 'Tall'] },
  hair: { name: 'Hair', opts: ['Shaved', 'Cropped', 'Shaggy', 'Long', 'Bun', 'Mohawk', 'Afro', 'Ponytail'] },
  hairC: { name: 'Hair colour', opts: ['#1c1512', '#4a2f1e', '#8a5a2b', '#c9a45c', '#a33b20', '#b8b4ad', '#3f8f8a', '#b04a8a'] },
  beard: { name: 'Facial hair', opts: ['None', 'Stubble', 'Moustache', 'Full beard', 'Wizard beard'] },
  hat: { name: 'Headwear', opts: ['None', 'Beanie', 'Trilby', 'Bucket helm', 'Hard hat', 'Goggles', 'Traffic cone', 'Crown', 'Top hat', 'Headphones'] },
  face: { name: 'Face', opts: ['Bare', 'Respirator', 'Bandana', 'Shades', 'Eyepatch', 'Monocle'] },
  outfit: { name: 'Outfit', opts: ['Greatcoat', 'Hi-vis parka', 'Trench & tie', 'Layered hoodie', 'Bathrobe chic', 'Scrap plate'] },
  coat: { name: 'Main colour', opts: ['#6b4a32', '#3b4a5c', '#6e2f2f', '#4d5a3a', '#8a6a3a', '#55505e', '#2f5f5a', '#a39a86', '#26262a', '#7a3f6a'] },
  trim: { name: 'Accent colour', opts: ['#d9a441', '#c8452f', '#4fa3c7', '#7fbf5a', '#e8e2d0', '#d9662e', '#a66bd9', '#e06a9a'] },
  back: { name: 'Backpack', opts: ['None', 'Bedroll pack', 'Cape of bags', 'Signboard', 'Boombox', 'Rubber duck'] },
};
export const LOOK_KEYS = Object.keys(LOOK);

export const NAMES = ['Doreen', 'Gaz', 'Marisol', 'Tiny', 'Bev', 'Otis', 'Frankie', 'Lou', 'Mags', 'Desmond', 'Priya', 'Kev', 'Rosa', 'Winston', 'Agnes', 'Dutch', 'Nell', 'Solomon', 'Trish', 'Boots', 'Ifeoma', 'Stan', 'Yuki', 'Crumb'];
export const EPITHETS = ['the Unhoused', 'of No Fixed Address', 'the Overqualified', 'Rent-Free', 'the Resilient', 'of Platform 9', 'the Unmonetised', 'Esquire (Disputed)'];

export const PETS = [
  { id: 'dog', name: 'Biscuit', kind: 'Three-legged greyhound', desc: 'Fast biter. Fetches loot from farther away.', dmg: 0.5, rate: 0.8, mods: { pickup: 1.0, moveSpd: 0.04 }, color: '#a08a70' },
  { id: 'cat', name: 'Duchess', kind: 'One-eyed tabby', desc: 'Judges foes into taking more damage.', dmg: 0.35, rate: 0.7, st: 'mark', mods: { crit: 0.04 }, color: '#c8742e' },
  { id: 'rat', name: 'Gerald', kind: 'Rat in a tiny waistcoat', desc: 'Filches extra scrip and spreads something.', dmg: 0.3, rate: 0.6, st: 'poison', mods: { greed: 0.2 }, color: '#7d746c' },
  { id: 'drone', name: 'Clive', kind: 'Reformed delivery drone', desc: 'Shoots from range and patches you up.', dmg: 0.4, rate: 1.0, ranged: 1, heal: 0.01, mods: { regen: 0.5 }, color: '#c9cdd2' },
  { id: 'gull', name: 'Margaret', kind: 'Chip-thief seagull', desc: 'Screams foes into a stupor.', dmg: 0.4, rate: 1.1, st: 'daze', fly: 1, mods: { find: 0.1 }, color: '#e6e6e0' },
  { id: 'none', name: 'Nobody', kind: 'Going alone', desc: '+10% damage. You talk to yourself.', mods: { dmgPct: 0.1 } },
];
export const PET_TRAITS = [
  { name: 'Good Nose', desc: '+15% loot quality.', mods: { find: 0.15 } },
  { name: 'Guard Training', desc: '+6% damage reduction.', mods: { dr: 0.06 } },
  { name: 'Vicious Streak', desc: '+50% companion power.', mods: { pet: 0.5 } },
  { name: 'Emotional Support', desc: '+20% healing, +10% Moxie regeneration.', mods: { heal: 0.2, moxieRegen: 0.1 } },
  { name: 'Attack Whistle', desc: '+8% attack speed.', mods: { atkSpd: 0.08 } },
  { name: 'Lucky Mascot', desc: '+25% scrip, +10% experience.', mods: { greed: 0.25, xp: 0.1 } },
];
export const PET_MAX = 10;

// Salvaged billionaire body-mods. Three sockets: head, heart, hands.
export const IMPLANT_SLOTS = ['Head', 'Heart', 'Hands'];
export const IMPLANTS = [
  { slot: 0, name: 'Hustle Cortex', desc: 'A founder’s focus chip, de-podcasted.', mods: { cdr: 0.15 } },
  { slot: 0, name: 'Spreadsheet Retina', desc: 'See everyone’s net worth. And weak spots.', mods: { crit: 0.08, critDmg: 0.2 } },
  { slot: 0, name: 'Audit Subroutine', desc: 'First hit on each foe always crits.', power: 'openingAct' },
  { slot: 0, name: 'Loyalty Firmware', desc: 'Minions now report to you.', mods: { minion: 0.3, minionCap: 1 } },
  { slot: 1, name: 'Ticker (Pre-Owned)', desc: 'A hedge-funder’s second heart.', mods: { hpPct: 0.2, regen: 2 } },
  { slot: 1, name: 'Bailout Valve', desc: 'Survive a lethal hit every 90 seconds.', power: 'cheatDeath' },
  { slot: 1, name: 'Dividend Pump', desc: 'Overhealing becomes a barrier.', power: 'overkill', mods: { leech: 0.015 } },
  { slot: 1, name: 'Cold Plunge Gland', desc: 'Chilled foes shatter.', power: 'frostShatter', mods: { addFrost: 0.15 } },
  { slot: 2, name: 'Power Handshake', desc: 'Crushing grip, once used on interns.', mods: { melee: 0.25, knock: 0.5 } },
  { slot: 2, name: 'Smart Cufflinks', desc: '+1 projectile.', mods: { proj: 1, ranged: 0.1 } },
  { slot: 2, name: 'Static Palm', desc: 'Zaps a nearby foe every second.', power: 'staticField' },
  { slot: 2, name: 'Heated Gloves', desc: 'Leave a trail of fire.', power: 'pyromaniac', mods: { fire: 0.15 } },
];
export const IMPLANT_COST = 6; // gilt

// Flask brewing: one base and up to two additives.
export const BREW_BASES = [
  { name: 'Thermos Tea', desc: 'Heals 45% over a second.', heal: 0.45, over: 1.2 },
  { name: 'Espresso Shot', desc: 'Heals 30% instantly.', heal: 0.3, over: 0 },
  { name: 'Bone Broth', desc: 'Heals 70% over 5 seconds.', heal: 0.7, over: 5 },
  { name: 'Kombucha Shield', desc: 'Heals 20% and grants a 30% barrier.', heal: 0.2, over: 0.5, barrier: 0.3 },
];
export const BREW_ADDS = [
  { name: 'Nothing', desc: 'Honest water.' },
  { name: 'Electrolytes', desc: '+40 Moxie.', moxie: 40 },
  { name: 'Chilli Flakes', desc: '+25% damage for 6s.', buff: { dmgPct: 0.25 } },
  { name: 'Gravel', desc: '+25% damage reduction for 6s.', buff: { dr: 0.25 } },
  { name: 'Fizzy Lifting', desc: '+30% move speed, refills dodges.', buff: { moveSpd: 0.3 }, refund: 1 },
  { name: 'Mystery Sauce', desc: 'Resets half of every cooldown.', cdrNow: 0.5 },
  { name: 'Smuggled Wasabi', desc: 'Blasts nearby foes for 200% fire damage.', nova: 2 },
  { name: 'Catnip', desc: 'Minions and companion +60% for 6s.', buff: { minion: 0.6, pet: 0.6 } },
];

// The camp on the surface. Each building has five levels and shows in the camp scene.
export const CAMP = [
  { id: 'fire', name: 'Bonfire', desc: 'Somewhere warm to come back to.', per: { hpPct: 0.05 }, txt: '+5% health' },
  { id: 'bench', name: 'Workbench', desc: 'Unlocks deeper crafting.', per: { dmgPct: 0.04 }, txt: '+4% damage, higher upgrade cap' },
  { id: 'kitchen', name: 'Soup Kitchen', desc: 'Doris’s broth could raise the dead. It has.', per: { flaskPow: 0.1 }, txt: '+10% flask potency' },
  { id: 'library', name: 'Free Library', desc: 'Take a book, leave a book, learn a weakness.', per: { xp: 0.08 }, txt: '+8% experience' },
  { id: 'garden', name: 'Roof Garden', desc: 'Tomatoes grown in a billionaire’s hot tub.', per: { regen: 0.8, moxieRegen: 0.05 }, txt: '+0.8 health/s, +5% Moxie regen' },
  { id: 'market', name: 'Swap Meet', desc: 'Better stock, better prices.', per: { find: 0.08, greed: 0.08 }, txt: '+8% loot and scrip' },
  { id: 'kennel', name: 'Kennel', desc: 'A pallet bed with a tiny duvet.', per: { pet: 0.15 }, txt: '+15% companion power' },
  { id: 'radio', name: 'Pirate Radio', desc: 'Broadcasts the founders’ search history.', per: { rampage: 0.1, cdr: 0.03 }, txt: '+10% rampage, +3% cooldown recovery' },
];
export const CAMP_MAX = 5;
export const campCost = lv => ({ scrip: Math.round(150 * 2.1 ** lv), scrap: 10 + lv * 15 });

// Optional risk contracts chosen before descending.
export const HEAT = [
  { name: 'Surge Pricing', desc: 'Foes have +40% health.', heat: 1 },
  { name: 'Austerity', desc: 'Foes deal +30% damage.', heat: 1 },
  { name: 'Middle Management', desc: 'Twice as many elites.', heat: 2 },
  { name: 'Budget Cuts', desc: '−1 flask charge.', heat: 1 },
  { name: 'Crunch Time', desc: 'Foes move and attack 20% faster.', heat: 2 },
  { name: 'No Benefits', desc: 'No regeneration or life steal.', heat: 1 },
];

export const DIFFICULTY = [
  { name: 'Story', desc: 'Foes hit softer and fall faster.', hp: 0.7, dmg: 0.55 },
  { name: 'Standard', desc: 'The intended descent.', hp: 1, dmg: 1 },
  { name: 'Brutal', desc: 'For veterans of the housing market.', hp: 1.4, dmg: 1.5 },
];

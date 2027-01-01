// The residents of Elysium Deep. Order is part of the wire format: append only.
// ai: melee, swarm, charge, shoot, lob, tank, heal, blink, bomb, summon, turret

const E = (id, name, ai, desc, p) => ({ id, name, ai, desc, hp: 30, dmg: 8, speed: 3.6, r: 0.45, reach: 1.7, windup: 0.55, cd: 1.4, xp: 10, el: 'phys', ...p });

export const ENEMIES = [
  // The Valet Concourse: the Repo Crew and the machines that park cars.
  E('repo', 'Repo Goon', 'melee', 'Repossesses kidneys on flexible terms.', { hp: 34, dmg: 9, look: 'repo', bark: ['Nice spleen. Finance on that?', 'That’s collateral now.', 'Should’ve read the terms!'] }),
  E('clamper', 'Wheel Clamper', 'shoot', 'Fires clamps. Has never once felt joy.', { hp: 24, dmg: 8, speed: 3.2, reach: 10, windup: 0.7, cd: 2.2, proj: 'clamp', st: 'chill', look: 'clamper', bark: ['Permit’s expired!', 'Clamping in progress.'] }),
  E('valet', 'Valet Drone', 'swarm', 'Still trying to park you.', { hp: 14, dmg: 5, speed: 5.4, r: 0.35, reach: 1.3, windup: 0.4, cd: 1.1, xp: 5, look: 'valet', pack: 4, mech: 1 }),
  E('bootman', 'Boot Enforcer', 'charge', 'Tows anything that stands still.', { hp: 60, dmg: 14, speed: 3.2, r: 0.6, reach: 9, windup: 0.85, cd: 3.5, xp: 18, look: 'bootman', bark: ['Tow zone!', 'Coming through!'] }),

  // The Wellness Wing: heirs hooked on Everglow, the founders' youth serum.
  E('fiend', 'Everglow Fiend', 'swarm', 'Trust-fund heir, forty doses past the recommended glow.', { hp: 22, dmg: 7, speed: 5.2, reach: 1.5, windup: 0.42, cd: 1.0, xp: 7, look: 'fiend', pack: 3, bark: ['Is that… organic?', 'Share your serum!', 'My guy cut me off!'] }),
  E('dripper', 'IV Concierge', 'heal', 'Keeps the clientele topped up and compliant.', { hp: 34, dmg: 6, speed: 3.2, reach: 9, windup: 0.8, cd: 4, xp: 16, el: 'toxic', proj: 'goo', look: 'dripper', bark: ['Hydrate, darling.', 'Who’s ready for vitamins?'] }),
  E('hacker', 'Biohacker Hulk', 'tank', 'Optimised every muscle. Skipped leg day for the brain.', { hp: 95, dmg: 16, speed: 2.7, r: 0.75, reach: 2.6, windup: 0.95, cd: 2.4, xp: 26, slam: 3.2, look: 'hacker', bark: ['PROTEIN.', 'I track my macros!'] }),
  E('pod', 'Cryo Influencer', 'blink', 'Thawed mid-livestream. Furious about the lighting.', { hp: 30, dmg: 10, speed: 3.6, reach: 9, windup: 0.7, cd: 2.6, xp: 15, el: 'frost', proj: 'shard', n: 3, st: 'chill', look: 'pod', bark: ['Like and subscribe!', 'You’re in my shot!'] }),
  E('bloat', 'Kombucha Bloat', 'bomb', 'Fermented in a founder’s cold plunge.', { hp: 26, dmg: 18, speed: 4.2, r: 0.6, reach: 2, windup: 0.9, cd: 1, xp: 10, el: 'toxic', slam: 3.2, look: 'bloat' }),

  // The Server Catacombs: the Moon Boys mining rig cartel and their bots.
  E('moonboy', 'Moon Boy', 'melee', 'Down 99.8%. Calls it a buying opportunity.', { hp: 40, dmg: 11, speed: 4.2, look: 'moonboy', st: 'burn', bark: ['Have fun staying poor!', 'WAGMI!', 'It’s early!'] }),
  E('shill', 'Rug Puller', 'lob', 'Throws whitepapers that crater on impact.', { hp: 30, dmg: 12, speed: 3.3, reach: 11, windup: 0.8, cd: 2.8, xp: 14, el: 'fire', slam: 2.6, look: 'shill', bark: ['Guaranteed returns!', 'To the moon!'] }),
  E('butler', 'Butler Unit', 'tank', 'Programmed to serve. Serving eviction notices.', { hp: 80, dmg: 14, speed: 3, r: 0.65, reach: 2.4, windup: 0.85, cd: 2.2, xp: 22, slam: 3, el: 'shock', look: 'butler', mech: 1, shield: 0.5, bark: ['Canapés, sir?', 'Staff entrance only.'] }),
  E('sentry', 'Sentry Turret', 'turret', 'Rated five stars for tenant deterrence.', { hp: 45, dmg: 6, speed: 0, r: 0.6, reach: 13, windup: 0.7, cd: 2.4, n: 3, xp: 14, el: 'shock', proj: 'laser', look: 'sentry', mech: 1 }),
  E('miner', 'Rig Overlord', 'summon', 'Mines coins with other people’s body heat.', { hp: 50, dmg: 8, speed: 2.8, reach: 10, windup: 1, cd: 6, xp: 24, adds: 'vac', proj: 'laser', el: 'shock', look: 'miner', bark: ['Scale it up!', 'More hash rate!'] }),
  E('vac', 'Stabby Vac', 'swarm', 'A robot vacuum with a steak knife taped on.', { hp: 14, dmg: 6, speed: 5.6, r: 0.35, reach: 1.2, windup: 0.4, cd: 1, xp: 4, look: 'vac', pack: 4, mech: 1 }),

  // The Gilded Sanctum.
  E('heir', 'Gilded Heir', 'charge', 'Fencing lessons since age four. Never been told no.', { hp: 50, dmg: 14, speed: 4, reach: 8, windup: 0.7, cd: 2.8, xp: 16, look: 'heir', bark: ['Do you know who my father is?', 'En garde, peasant!'] }),
  E('guard', 'Private Security', 'shoot', 'Billed hourly. Shoots accordingly.', { hp: 48, dmg: 8, speed: 3.4, reach: 12, windup: 0.75, cd: 2.4, n: 3, xp: 16, proj: 'bullet', look: 'guard', bark: ['Perimeter breach.', 'Hostile in the foyer.'] }),
  E('golem', 'Bullion Golem', 'tank', 'The reserve currency learned to walk.', { hp: 140, dmg: 20, speed: 2.5, r: 0.9, reach: 3, windup: 1.05, cd: 2.6, xp: 34, slam: 4, look: 'golem', mech: 1 }),
  E('hoa', 'HOA President', 'summon', 'Issues fines and summons the committee.', { hp: 55, dmg: 10, speed: 3, reach: 10, windup: 0.9, cd: 6, xp: 26, adds: 'fiend', el: 'sonic', proj: 'memo', st: 'daze', look: 'hoa', bark: ['That lawn is a violation!', 'Fined! FINED!'] }),

  // Bosses.
  E('tony', 'Two-Ton Tony', 'boss', 'King of the Repo Crew. Owns the debt on his own mother’s house.', { hp: 900, dmg: 16, speed: 3.3, r: 1.1, reach: 3.5, windup: 0.9, xp: 400, look: 'tony', boss: 1, moves: ['slam', 'charge', 'adds', 'sweep'], adds: 'repo', title: 'King of Repossession',
    bark: ['Everything’s got a price, pal!', 'I’m adding a late fee!'], death: 'Tell my mum… the house… was a write-off…' }),
  E('vita', 'Dr. Vita Evergreen', 'boss', 'Chief Longevity Officer. 140 years old. Mostly serum.', { hp: 1000, dmg: 16, speed: 3.4, r: 0.9, reach: 8, windup: 0.85, xp: 600, look: 'vita', boss: 1, el: 'toxic', moves: ['pools', 'ring', 'blink', 'adds', 'beam'], adds: 'fiend', title: 'Chief Longevity Officer',
    bark: ['Ageing is a choice for the poor!', 'Hold still, this is clinical research.'], death: 'But I had… a twelve-step… skincare routine…' }),
  E('ledger', 'LEDGR-9000', 'boss', 'The algorithm that set every rent in the city. It is still raising yours.', { hp: 1150, dmg: 17, speed: 2.4, r: 1.4, reach: 9, windup: 0.9, xp: 800, look: 'ledger', boss: 1, mech: 1, el: 'shock', moves: ['beam', 'ring', 'rain', 'adds', 'mines'], adds: 'vac', title: 'Autonomous Rent Maximiser',
    bark: ['RENT ADJUSTED +400%.', 'YOUR TENANCY IS NON-COMPLIANT.'], death: 'MARKET… CORRECTION…' }),
  E('vane', 'Chairman Aurelius Vane', 'boss', 'Richest man who ever lived. Refuses to stop living.', { hp: 1400, dmg: 19, speed: 3.4, r: 1.3, reach: 6, windup: 0.85, xp: 1500, look: 'vane', boss: 1, el: 'fire', moves: ['slam', 'rain', 'charge', 'ring', 'beam', 'adds'], adds: 'heir', title: 'Founder of Elysium Deep',
    bark: ['I made this world! I have the receipts!', 'Wealth trickles down. Eventually. In theory.'], death: 'You can’t… tax… this…' }),
];
export const FOE = Object.fromEntries(ENEMIES.map((e, i) => { e.i = i; return [e.id, e]; }));

export const ELITE_MODS = [
  { id: 'fast', name: 'Overclocked', speed: 1.4 },
  { id: 'hard', name: 'Insured', armor: 0.35 },
  { id: 'vamp', name: 'Extractive', vamp: 1 },
  { id: 'fire', name: 'Smouldering', trail: 'fire' },
  { id: 'volt', name: 'Litigious', zap: 1 },
  { id: 'split', name: 'Franchised', split: 1 },
  { id: 'cold', name: 'Frosty', nova: 'frost' },
];
export const ELITE_TITLES = ['Regional Manager', 'Synergy Lead', 'Brand Ambassador', 'Interim Director', 'Growth Hacker', 'Senior Vice Partner', 'Chief Vibes Officer', 'Landlord'];

export const STRATA = [
  { id: 'garage', name: 'The Valet Concourse', short: 'Concourse', floors: ['Arrivals Ramp', 'Members’ Parking', 'The Impound'],
    desc: 'Where the motorcade came to die. The Repo Crew moved in and started charging for air.',
    foes: [['repo', 'valet'], ['repo', 'clamper', 'valet'], ['repo', 'clamper', 'bootman', 'valet']], boss: 'tony', color: '#e0a050' },
  { id: 'spa', name: 'The Wellness Wing', short: 'Wellness', floors: ['Float Tank Foyer', 'The Cryo Suites', 'Fountain of Youth™'],
    desc: 'Heirs who bought immortality on credit twitch through the steam, hunting one more dose of Everglow.',
    foes: [['fiend', 'dripper', 'clamper'], ['fiend', 'hacker', 'pod', 'dripper'], ['fiend', 'hacker', 'pod', 'bloat', 'dripper']], boss: 'vita', color: '#60e0b0' },
  { id: 'server', name: 'The Server Catacombs', short: 'Catacombs', floors: ['Cold Aisle', 'The Mining Farm', 'Core Ledger'],
    desc: 'The Moon Boys keep the rigs hashing for a coin nobody trades. The butlers keep serving.',
    foes: [['moonboy', 'vac', 'shill'], ['moonboy', 'butler', 'sentry', 'shill'], ['moonboy', 'butler', 'miner', 'sentry', 'vac', 'shill']], boss: 'ledger', color: '#58a8ff' },
  { id: 'vault', name: 'The Gilded Sanctum', short: 'Sanctum', floors: ['Gallery of Founders', 'The Counting House', 'Throne of Net Worth'],
    desc: 'Gold leaf over everything, including the fire exits. Especially the fire exits.',
    foes: [['heir', 'guard', 'moonboy'], ['heir', 'guard', 'golem', 'hoa'], ['heir', 'guard', 'golem', 'hoa', 'bloat', 'pod']], boss: 'vane', color: '#ffc860' },
];
export const FLOORS = 12;
export const MAX_FLOOR = 99;
export const stratumOf = f => STRATA[f <= FLOORS ? Math.floor((f - 1) / 3) : (f - 1) % 4];
export const isBossFloor = f => f % 3 === 0;
export const floorName = f => (f <= FLOORS ? stratumOf(f).floors[(f - 1) % 3] : `Offshore Depth ${f - FLOORS}`);
export const floorLevel = f => Math.min(99, Math.round(1 + (f - 1) * 2.2));
export function floorFoes(f) {
  if (f <= FLOORS) return stratumOf(f).foes[(f - 1) % 3];
  const all = ENEMIES.filter(e => !e.boss).map(e => e.id);
  return Array.from({ length: 5 }, (_, i) => all[(f * 7 + i * 3) % all.length]);
}

export const SHRINES = [
  { id: 'vend', name: 'Artisanal Vending Machine', desc: '+30% damage for 45s.', buff: { dmgPct: 0.3 }, color: '#ff8a3a' },
  { id: 'charge', name: 'Free Charging Kiosk', desc: 'Cooldowns recover 50% faster and +20% speed for 45s.', buff: { cdr: 0.5, moveSpd: 0.2 }, color: '#58c8ff' },
  { id: 'fountain', name: 'Champagne Fountain', desc: 'Fully heals, refills flasks, grants a barrier.', heal: 1, color: '#ffe08a' },
  { id: 'atm', name: 'Glitching ATM', desc: 'Spews scrip. May object.', scrip: 1, color: '#7dffa0' },
  { id: 'shredder', name: 'Evidence Shredder', desc: '+100% experience for 45s.', buff: { xp: 1 }, color: '#d08aff' },
];

export const LORE = [
  ['Welcome Brochure', 'Elysium Deep: because the apocalypse should have a concierge. Residents enjoy 400 years of curated air. Surface staff enjoy our thoughts.'],
  ['Parking Policy', 'Spaces are allocated by net worth. Residents below nine figures will be parked in the sea.'],
  ['Repo Crew Memo', 'Tony says stop repossessing each other. Also the poor have started fighting back with trolleys. This was not in the training.'],
  ['Valet Log 2231', 'Parked car. Parked car. Parked guest. Guest objected. Guest reclassified as car.'],
  ['Everglow Leaflet', 'Side effects include radiance, tremors, a second heartbeat, and believing you deserve this.'],
  ['Spa Menu', 'Champagne colonic. Gold-leaf nap. Have a poorer person’s afternoon, described to you by an actor.'],
  ['Influencer Draft', 'day 4000 in cryo!! so grateful. so blessed. if anyone finds this I will Venmo you exposure'],
  ['Dr. Evergreen’s Notes', 'Subject 88 asked whether we could share the serum with the surface. Subject 88 has been composted into the vertical garden.'],
  ['Whitepaper, p.1', 'ElysiumCoin is backed by the one asset that never loses value: other people needing somewhere to live.'],
  ['Butler Firmware 6.2', 'PATCH: butlers will no longer bow to their own reflection for six hours. KNOWN ISSUE: butlers consider tenants a spill.'],
  ['Incident Report', 'The rent algorithm achieved sentience at 09:14 and immediately evicted its developers. Board approves.'],
  ['Moon Boys Chat', 'bro the coin is at 0.0000001. bro that’s basically a stablecoin. bro I’m so cold'],
  ['Portrait Placard', 'AURELIUS VANE, painted entirely in the tears of a focus group. Oil on deregulation.'],
  ['Board Minutes', 'Motion to end world hunger: failed (cost: 0.3% of yacht budget). Motion for a larger yacht: carried, unanimously, twice.'],
  ['HOA Bylaw 1174', 'No resident may appear visibly unfortunate. Misfortune must be kept in a tasteful neutral container.'],
  ['Vane’s Last Memo', 'If you are reading this and you are not me: put it back. Everything is mine. I checked with an expert I own.'],
  ['Child’s Drawing', 'A crayon drawing from the surface, confiscated at the gate. Forty stick figures holding hands around a fire. Labelled “HOME (OURS)”.'],
  ['Catering Order', 'For the end of the world: 9,000 oysters, 1 defibrillator, 0 ventilators for staff.'],
];

export const BARKS_HURT = ['Rude!', 'I’ll sue!', 'My portfolio!', 'Not the face, it’s leased!', 'Do you have a permit?'];

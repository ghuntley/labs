// Six survivors, their skills, mutators and talent branches.
// Mutator patches: `dmg cd cost radius dur range speed knock` multiply,
// (or set, when the skill has none), `n pierce bounce` add, anything else replaces. `buff` merges into the buff.

const M = (name, desc, x) => ({ name, desc, x });
const A = (id, name, icon, kind, el, desc, p, mods = []) => ({ id, name, icon, kind, el, desc, cd: 0, cost: 0, dmg: 1, range: 8, radius: 2, ...p, mods });
const P = (id, name, desc, per, max = 5) => ({ id, name, desc, per, max });
const K = (id, name, power, desc, per = {}) => ({ id, name, power, desc, per, max: 1, key: true });

export const CLASSES = [
  {
    id: 'knight', name: 'Trolley Knight', role: 'Armoured bruiser', attr: 'brawn', color: '#e0a040',
    blurb: 'Sworn defender of Aisle Nine. One wheel squeaks. It has never lost a joust.',
    lore: 'Former night-shift shelf stacker, replaced by a self-checkout that also replaced the manager. Kept the trolley out of spite.',
    base: { brawn: 14, hustle: 8, brains: 5, guts: 13, cheek: 6 }, weapon: 'blunt', perk: { dr: 0.15, hpPct: 0.1 }, perkText: 'Trolley plating: 15% damage reduction, +10% health.', look: { hat: 3, coat: 0, body: 2 },
    basic: A('k0', 'Rebar Swing', 'swing', 'arc', 'phys', 'A three-hit combo with a length of rebar.', { dmg: 1.25, range: 2.9, arc: 130, rate: 0.42, knock: 0.6 }),
    branches: [
      { name: 'Jousting', skills: [
        A('k1', 'Trolley Charge', 'charge', 'dash', 'phys', 'Ram forward behind your trolley, bowling foes aside.', { cd: 6, cost: 20, dmg: 4.5, range: 9, radius: 1.6, knock: 1.6, st: 'stun', stc: 0.5, std: 1 }, [
          M('Wobbly Wheel', 'Charge zigzags: +60% width, −20% distance.', { radius: 1.6, range: 0.8 }),
          M('Express Lane', 'Half the cooldown, −30% damage.', { cd: 0.5, dmg: 0.7 }),
          M('Trolley Fire', 'Leaves burning debris along the path.', { el: 'fire', trail: 1, st: 'burn', stc: 1, std: 3, dmg: 0.8 })]),
        A('k2', 'Clean-Up on Aisle Nine', 'whirl', 'whirl', 'phys', 'Spin with the trolley for 3 seconds, shredding everything nearby.', { cd: 10, cost: 35, dmg: 1.3, radius: 3.2, dur: 3, tick: 0.3, pull: 1 }, [
          M('Bulk Buy', '+40% radius, +30% cost.', { radius: 1.4, cost: 1.3 }),
          M('Loose Change', 'Fling coins outward as you spin.', { spray: 1 }),
          M('Closing Time', 'Ends in a stunning slam.', { finale: 3, dur: 0.8 })]),
      ], passives: [
        P('kp1', 'Leg Day', '+6% melee damage per rank.', { melee: 0.06 }),
        P('kp2', 'Right of Way', '+3% move speed and +15% knockback per rank.', { moveSpd: 0.03, knock: 0.15 }),
        P('kp3', 'No Brakes', '+5% cooldown recovery per rank.', { cdr: 0.05 }),
      ], key: K('kk1', 'Runaway Trolley', 'momentum', 'Moving builds up to +40% damage on your next skill.') },
      { name: 'Fortification', skills: [
        A('k3', 'Lid Shield', 'shield', 'buff', 'phys', 'Raise a bin lid: gain a barrier and 25% damage reduction.', { cd: 14, cost: 20, dmg: 0, dur: 5, buff: { barrier: 0.2, dr: 0.2 } }, [
          M('Spiked Lid', 'Adds 150% thorns.', { buff: { thorns: 1.5 } }),
          M('Riot Formation', 'Taunts nearby foes and shares the barrier with allies.', { taunt: 7, share: 1 }),
          M('Hubcap Polish', 'Barrier +60%, cooldown +30%.', { buff: { barrier: 0.32 }, cd: 1.3 })]),
        A('k4', 'Eviction Notice', 'shout', 'nova', 'sonic', 'Bellow at the landlords. Damages, weakens and taunts all nearby foes.', { cd: 9, cost: 25, dmg: 3.2, radius: 6, st: 'daze', stc: 1, std: 5, taunt: 6, knock: 1 }, [
          M('Megaphone', '+50% radius.', { radius: 1.5, dmg: 0.85 }),
          M('Strongly Worded', 'Foes flee in terror instead.', { st: 'fear', std: 2.5, taunt: 0 }),
          M('Rent Strike', 'Heals 4% health per foe hit.', { healHit: 0.04 })]),
      ], passives: [
        P('kp4', 'Layered Cardigans', '+6% health per rank.', { hpPct: 0.06 }),
        P('kp5', 'Corrugated Plate', '+10% armour per rank.', { armorPct: 0.1 }),
        P('kp6', 'Thick Skin', '+2% damage reduction and +8% barrier per rank.', { dr: 0.02, barrier: 0.08 }),
      ], key: K('kk2', 'Squatter’s Rights', 'bulwark', 'Standing still grants 30% damage reduction. +10% health.', { hpPct: 0.1 }) },
      { name: 'Demolition', skills: [
        A('k5', 'Overpass Drop', 'leap', 'leap', 'phys', 'Leap to a spot and crater the floor.', { cd: 8, cost: 25, dmg: 5.5, range: 10, radius: 3.5, knock: 1.2, st: 'stun', stc: 1, std: 0.8 }, [
          M('Aftershock', 'Leaves a smouldering crater.', { zone: 1, el: 'fire' }),
          M('Pogo', '−40% cooldown, −25% damage.', { cd: 0.6, dmg: 0.75 }),
          M('Sinkhole', 'Pulls foes in before impact. +30% radius.', { pull: 1, radius: 1.3 })]),
        A('k6', 'Rebar Reckoning', 'slam', 'arc', 'phys', 'One colossal overhead blow that splits the ground ahead.', { cd: 6, cost: 30, dmg: 4.2, range: 4.5, arc: 90, knock: 1.5, st: 'bleed', stc: 1, std: 4, wave: 1 }, [
          M('Fault Line', 'The shockwave travels twice as far.', { wave: 2 }),
          M('Full Circle', 'Hits all around you.', { arc: 360, dmg: 0.8 }),
          M('Live Rebar', 'Deals shock damage and jolts foes.', { el: 'shock', st: 'jolt', dmg: 1.15 })]),
      ], passives: [
        P('kp7', 'Heavy Hands', '+8% crit damage per rank.', { critDmg: 0.08 }),
        P('kp8', 'Structural Weakness', '+2% crit chance per rank.', { crit: 0.02 }),
        P('kp9', 'Wrecking Ball', '+6% area and +5% damage to elites per rank.', { area: 0.06, elite: 0.05 }),
      ], key: K('kk3', 'Condemned Building', 'corpsePop', 'Slain foes burst for 60% damage.') },
    ],
  },

  {
    id: 'alchemist', name: 'Bin Alchemist', role: 'Elemental thrower', attr: 'brains', color: '#8fd14f',
    blurb: 'Turns one oligarch’s trash into another oligarch’s problem. Mostly with fire.',
    lore: 'Chemistry teacher whose school was converted into a members-only kombucha vault. Still grades everything.',
    base: { brawn: 6, hustle: 9, brains: 16, guts: 8, cheek: 7 }, weapon: 'flask', perk: { resist: 0.15, flaskPow: 0.15 }, perkText: 'Acquired tolerance: 15% elemental resistance, +15% flask potency.', look: { hat: 5, coat: 3, body: 1 },
    basic: A('a0', 'Bottle Toss', 'bottle', 'lob', 'fire', 'Lob a fizzing bottle that splashes.', { dmg: 0.95, range: 10, radius: 1.5, rate: 0.5, st: 'burn', stc: 0.25, std: 3 }),
    branches: [
      { name: 'Accelerants', skills: [
        A('a1', 'Vintage Molotov', 'fire', 'lob', 'fire', 'Hurl a flaming bottle that leaves the floor ablaze.', { cd: 5, cost: 25, dmg: 1.8, range: 11, radius: 3, zone: 1, dur: 4, st: 'burn', stc: 1, std: 3 }, [
          M('Magnum', '+50% radius and +30% damage, +40% cooldown.', { radius: 1.5, dmg: 1.3, cd: 1.4 }),
          M('Tasting Flight', 'Throw three smaller bottles.', { n: 2, radius: 0.7, dmg: 0.6 }),
          M('Blue Flame', 'Burns hotter but shorter.', { dmg: 1.35, dur: 0.5 })]),
        A('a2', 'Aerosol Dragon', 'spray', 'cone', 'fire', 'Hairspray meets lighter. A roaring cone of flame.', { cd: 6, cost: 30, dmg: 0.6, range: 7, arc: 55, dur: 1.6, tick: 0.2, st: 'burn', stc: 0.5, std: 3 }, [
          M('Industrial Solvent', 'Becomes a toxic spray that stacks poison.', { el: 'toxic', st: 'poison', stc: 1, std: 5 }),
          M('Fire Extinguisher', 'Becomes a chilling frost cone.', { el: 'frost', st: 'chill', stc: 1 }),
          M('Narrow Nozzle', '+60% reach, narrower, +25% damage.', { range: 1.6, arc: 28, dmg: 1.25 })]),
      ], passives: [
        P('ap1', 'Accelerant', '+7% fire damage per rank.', { fire: 0.07 }),
        P('ap2', 'Slow Cooker', '+8% damage over time per rank.', { dot: 0.08 }),
        P('ap3', 'Wide Berth', '+6% area per rank.', { area: 0.06 }),
      ], key: K('ak1', 'Chain Reaction', 'burnSpread', 'Burning and poisoned foes pass it on when they die. +10% fire damage.', { fire: 0.1 }) },
      { name: 'Solvents', skills: [
        A('a3', 'Bin Juice', 'toxic', 'zone', 'toxic', 'Spill a puddle of unknowable liquid that poisons and slows.', { cd: 7, cost: 25, dmg: 0.45, range: 10, radius: 3.5, dur: 5, tick: 0.5, st: 'poison', stc: 1, std: 4, slow: 1 }, [
          M('Creeping Damp', 'The puddle creeps toward foes.', { creep: 1 }),
          M('Noxious Gases', 'Foes inside are weakened.', { st2: 'daze', radius: 1.2 }),
          M('Concentrated', '+60% damage, −30% radius.', { dmg: 1.6, radius: 0.7 })]),
        A('a4', 'Liquid Nitrogen Sorbet', 'frost', 'nova', 'frost', 'Crack a canister and flash-freeze everyone nearby.', { cd: 11, cost: 30, dmg: 3, radius: 5.5, st: 'freeze', stc: 1, std: 2 }, [
          M('Brain Freeze', 'Freezes 1 second longer.', { std: 3 }),
          M('To Go', 'Detonates at range instead of around you.', { at: 'target', range: 10 }),
          M('Dry Ice Fog', 'Leaves a chilling fog.', { zone: 1, dur: 5 })]),
      ], passives: [
        P('ap4', 'Lab Safety (Ignored)', '+6% elemental damage per rank.', { elem: 0.06 }),
        P('ap5', 'Acquired Immunity', '+4% health and +6% hazard resistance per rank.', { hpPct: 0.04, resist: 0.06 }),
        P('ap6', 'Lingering Odour', '+10% status duration per rank.', { statusDur: 0.1 }),
      ], key: K('ak2', 'Cold Storage', 'frostShatter', 'Chilled foes shatter on death. +15% frost and toxic damage.', { frost: 0.15, toxic: 0.15 }) },
      { name: 'Voltaics', skills: [
        A('a5', 'Car Battery', 'bolt', 'chain', 'shock', 'Jumper cables discharge lightning that leaps between foes.', { cd: 3, cost: 22, dmg: 2.4, range: 11, bounce: 4, st: 'jolt', stc: 0.6, std: 3 }, [
          M('Jump Leads', '+4 bounces.', { bounce: 4 }),
          M('Dead Short', 'No bounces, +120% damage, stuns.', { bounce: -4, dmg: 2.2, st: 'stun', stc: 1, std: 0.8 }),
          M('Overcharge', '−50% cost and cooldown, −25% damage.', { cost: 0.5, cd: 0.5, dmg: 0.75 })]),
        A('a6', 'Pressure Cooker', 'bomb', 'rain', 'fire', 'A dodgy cooker vents, raining explosions over an area.', { cd: 14, cost: 45, dmg: 1.5, range: 11, radius: 5, n: 10, dur: 2.5, st: 'burn', stc: 0.4, std: 3 }, [
          M('Hail of Cutlery', 'Twice the blasts, each smaller.', { n: 10, dmg: 0.65 }),
          M('Lid Failure', 'One enormous blast.', { n: -9, dmg: 6, big: 1 }),
          M('Static Cling', 'Shock blasts that jolt.', { el: 'shock', st: 'jolt', stc: 1 })]),
      ], passives: [
        P('ap7', 'Copper Thief', '+7% shock damage and +1% crit per rank.', { shock: 0.07, crit: 0.01 }),
        P('ap8', 'Thermos Flask', '+10 Moxie and +5% regeneration per rank.', { moxie: 10, moxieRegen: 0.05 }),
        P('ap9', 'Mise en Place', '+5% cooldown recovery per rank.', { cdr: 0.05 }),
      ], key: K('ak3', 'Peer Review', 'echo', 'Skills have a 25% chance to fire twice.') },
    ],
  },

  {
    id: 'whisperer', name: 'Pigeon Whisperer', role: 'Flock summoner', attr: 'cheek', color: '#9fb4d8',
    blurb: 'Commands four hundred pigeons. Each one owes her a favour.',
    lore: 'Priced out when her flat became an NFT. The pigeons in the square offered a spare bench and, later, an army.',
    base: { brawn: 6, hustle: 10, brains: 9, guts: 9, cheek: 15 }, weapon: 'staff', perk: { minion: 0.1, evade: 0.05 }, perkText: 'Safety in numbers: +10% minion damage, +5% evasion.', look: { hat: 1, coat: 5, body: 0 },
    basic: A('w0', 'Seed Shot', 'seed', 'bolt', 'phys', 'Flick a pebble. Your flock prefers its target.', { dmg: 0.8, range: 12, speed: 24, rate: 0.42, st: 'mark', stc: 0.2, std: 3 }),
    branches: [
      { name: 'The Flock', skills: [
        A('w1', 'Call the Flock', 'bird', 'summon', 'phys', 'Summon three furious pigeons for 20 seconds.', { cd: 6, cost: 30, dmg: 0.32, n: 3, dur: 20, minion: 'pigeon', cap: 6 }, [
          M('Racing Pigeons', 'Faster, frailer birds. +2 summoned.', { n: 2, cap: 8, mhp: 0.6, mspd: 1.3, dmg: 0.7 }),
          M('Sewer Doves', 'Deeply unhygienic pigeons that poison.', { el: 'toxic', st: 'poison', stc: 0.5, std: 4 }),
          M('King Pigeon', 'One enormous pigeon with triple health and damage.', { n: -2, dmg: 3.2, mhp: 4, big: 1, cap: 2 })]),
        A('w2', 'Breadcrumb Blitz', 'crumbs', 'rain', 'phys', 'Scatter crumbs. The sky darkens with dive-bombing birds.', { cd: 10, cost: 35, dmg: 1.1, range: 11, radius: 4.5, n: 14, dur: 2.5, fx: 'birds' }, [
          M('Sourdough', 'Birds stun briefly.', { st: 'stun', stc: 0.3, std: 0.6 }),
          M('All-You-Can-Eat', 'Lasts twice as long.', { dur: 1.6, n: 6 }),
          M('Feeding Frenzy', 'Your minions frenzy: +60% speed for 6s.', { buff: { minionSpd: 0.6, dur: 6 } })]),
      ], passives: [
        P('wp1', 'Bird Law', '+8% minion damage per rank.', { minion: 0.08 }),
        P('wp2', 'Well Fed', '+12% minion health per rank.', { minionHp: 0.12 }),
        P('wp3', 'Open Roost', '+1 minion limit per rank.', { minionCap: 1 }, 3),
      ], key: K('wk1', 'Pigeon Union', 'swarm', '+4% damage per active minion, up to +40%.') },
      { name: 'Street Menagerie', skills: [
        A('w3', 'Bin Pandas', 'raccoon', 'summon', 'phys', 'Two raccoons answer the call and hold the line.', { cd: 12, cost: 35, dmg: 0.75, n: 2, dur: 25, minion: 'raccoon', cap: 2 }, [
          M('Trash Titan', 'A single hulking raccoon that taunts.', { n: -1, dmg: 2, mhp: 3.5, big: 1, cap: 1, mtaunt: 1 }),
          M('Sticky Paws', 'Raccoons steal scrip and cause bleeding.', { st: 'bleed', stc: 0.6, std: 4, steal: 1 }),
          M('Litter', '+2 raccoons, each weaker.', { n: 2, cap: 4, dmg: 0.65, mhp: 0.65 })]),
        A('w4', 'Release the Geese', 'goose', 'dash', 'sonic', 'A wedge of furious geese stampedes ahead, terrifying foes.', { cd: 9, cost: 30, dmg: 4, range: 12, radius: 2.2, st: 'fear', stc: 0.7, std: 1.8, knock: 1.5, proxy: 'geese' }, [
          M('Migration', 'Geese fly 50% farther in a wider wedge.', { range: 1.5, radius: 1.4 }),
          M('Nesting Season', 'Geese circle back for a second pass.', { back: 1, dmg: 0.7 }),
          M('Honk', 'Stuns instead of terrifying.', { st: 'stun', std: 1.4, stc: 1 })]),
      ], passives: [
        P('wp4', 'Soft Touch', '+10% companion power per rank.', { pet: 0.1 }),
        P('wp5', 'Scraps for All', '+1% health on kill per rank.', { killHeal: 0.01 }),
        P('wp6', 'Flea Collar', '+5% armour and +3% evasion per rank.', { armorPct: 0.05, evade: 0.015 }),
      ], key: K('wk2', 'Zero-Hour Contracts', 'minionBoom', 'Minions explode when they expire. +20% minion damage.', { minion: 0.2 }) },
      { name: 'Guano Arts', skills: [
        A('w5', 'Whiteout', 'splat', 'zone', 'toxic', 'Mark an area for a thorough, humiliating bombardment.', { cd: 8, cost: 25, dmg: 0.45, range: 11, radius: 3.8, dur: 5, tick: 0.5, st: 'mark', stc: 1, std: 3, slow: 1, fx: 'guano' }, [
          M('Extra Chunky', 'Poisons as well.', { st2: 'poison' }),
          M('Crop Circle', '+50% radius.', { radius: 1.5 }),
          M('Targeted Review', 'Follows the nearest foe.', { creep: 1, dmg: 1.3 })]),
        A('w6', 'Wings of the Overpass', 'wings', 'buff', 'phys', 'Take on the fury of the flock: +30% attack speed and a healing updraft.', { cd: 16, cost: 30, dmg: 0, dur: 7, buff: { atkSpd: 0.3, hot: 0.03, minion: 0.3 } }, [
          M('Murmuration', 'Birds orbit and strike nearby foes.', { orbit: 4 }),
          M('Tailwind', '+30% move speed and an extra dodge.', { buff: { moveSpd: 0.3 }, refund: 1 }),
          M('Brood Mother', 'Instantly hatch four pigeons.', { hatch: 4 })]),
      ], passives: [
        P('wp7', 'Sharp Beak', '+2% crit chance per rank.', { crit: 0.02 }),
        P('wp8', 'Keen Eye', '+6% ranged damage per rank.', { ranged: 0.06 }),
        P('wp9', 'Shiny Things', '+8% loot quality and scrip per rank.', { find: 0.08, greed: 0.08 }),
      ], key: K('wk3', 'Apex Scavenger', 'executioner', 'Non-elite foes below 15% health are finished off.') },
    ],
  },

  {
    id: 'busker', name: 'Subway Busker', role: 'Sonic controller', attr: 'hustle', color: '#d77bff',
    blurb: 'Played the same four chords for twenty years. Weaponised the fifth.',
    lore: 'The transit authority replaced live music with targeted ads. He kept the amp and ran an extension cord from a billboard.',
    base: { brawn: 7, hustle: 15, brains: 10, guts: 8, cheek: 9 }, weapon: 'guitar', perk: { dr: 0.1, dmgPct: 0.12, moxieRegen: 0.15 }, perkText: 'Thick skin: 10% damage reduction, +12% damage, +15% Moxie recovery.', look: { hat: 2, coat: 2, body: 1 },
    basic: A('b0', 'Power Chord', 'note', 'bolt', 'sonic', 'Fire a piercing sound wave.', { dmg: 0.85, range: 10, speed: 20, pierce: 2, rate: 0.4, size: 0.7 }),
    branches: [
      { name: 'Distortion', skills: [
        A('b1', 'Bass Drop', 'bass', 'nova', 'sonic', 'Drop the bass. Everything nearby is launched.', { cd: 6, cost: 25, dmg: 3.4, radius: 5, knock: 2.2, st: 'daze', stc: 1, std: 4 }, [
          M('Subwoofer', '+40% radius, pulls foes inward.', { radius: 1.4, pull: 1, knock: 0 }),
          M('Double Drop', 'Drops twice.', { repeat: 1, dmg: 0.7 }),
          M('Brown Note', 'Stuns for 1.5 seconds.', { st: 'stun', std: 1.5 })]),
        A('b2', 'Shred Solo', 'solo', 'beam', 'sonic', 'A blistering solo that bores through a line of foes.', { cd: 7, cost: 35, dmg: 0.8, range: 13, radius: 1.1, dur: 1.8, tick: 0.2 }, [
          M('Pinch Harmonic', 'Deals shock damage, +30%.', { el: 'shock', dmg: 1.3, st: 'jolt', stc: 0.4 }),
          M('Power Trio', 'Three beams in a spread.', { n: 2, spread: 22, dmg: 0.55 }),
          M('Extended Jam', 'Twice as long.', { dur: 1.8, dmg: 0.8, cost: 1.3 })]),
      ], passives: [
        P('bp1', 'Up to Eleven', '+7% sonic damage per rank.', { sonic: 0.07 }),
        P('bp2', 'Fast Fingers', '+4% attack speed per rank.', { atkSpd: 0.04 }),
        P('bp3', 'Perfect Pitch', '+2% crit chance per rank.', { crit: 0.02 }),
      ], key: K('bk1', 'Wall of Sound', 'critZap', 'Critical hits arc to 3 nearby foes. +10% crit damage.', { critDmg: 0.1 }) },
      { name: 'Crowd Work', skills: [
        A('b3', 'Power Ballad', 'heart', 'buff', 'sonic', 'A soaring chorus heals you and allies and raises damage by 20%.', { cd: 14, cost: 30, dmg: 0, dur: 8, radius: 8, share: 1, buff: { dmgPct: 0.2, hot: 0.035 } }, [
          M('Key Change', '+40% damage instead, half duration.', { buff: { dmgPct: 0.4 }, dur: 0.5 }),
          M('Lighters Up', 'Grants a 25% barrier.', { buff: { barrier: 0.25 } }),
          M('Pyrotechnics', 'The chorus scorches nearby foes.', { aura: 0.6, el: 'fire' })]),
        A('b4', 'Open Hat', 'hat', 'summon', 'sonic', 'Set down a hat. Foes compelled to tip gather around it.', { cd: 12, cost: 20, dmg: 0.3, n: 1, dur: 6, minion: 'decoy', cap: 1, range: 8, mtaunt: 1, boom: 3 }, [
          M('Contactless', 'Explodes for shock damage and jolts.', { el: 'shock', st: 'jolt', stc: 1, std: 4 }),
          M('Guilt Trip', 'Lasts longer and weakens tippers.', { dur: 1.6, st: 'daze', stc: 1 }),
          M('Busking Licence', 'Each foe near it restores Moxie.', { siphon: 1 })]),
      ], passives: [
        P('bp4', 'Stage Presence', '+5% health per rank.', { hpPct: 0.05 }),
        P('bp5', 'Merch Table', '+10% healing received and +5% scrip per rank.', { heal: 0.1, greed: 0.05 }),
        P('bp6', 'Groupies', '+10% companion and minion power per rank.', { pet: 0.1, minion: 0.06 }),
      ], key: K('bk2', 'Encore', 'twinCast', 'Every fourth skill is free and recharges instantly.') },
      { name: 'Rhythm', skills: [
        A('b5', 'Crowd Surf', 'surf', 'dash', 'sonic', 'Dive through the crowd on a wave of sound.', { cd: 5, cost: 15, dmg: 2.8, range: 8, radius: 1.5, knock: 1, st: 'daze', stc: 1, std: 3 }, [
          M('Stage Dive', 'End with a shockwave.', { finale: 2 }),
          M('Mosh Pit', 'Leave a damaging mosh zone.', { trail: 1 }),
          M('Skank', '−50% cooldown.', { cd: 0.5, dmg: 0.7 })]),
        A('b6', 'Feedback Loop', 'loop', 'orbit', 'sonic', 'Screeching notes circle you, striking anything they touch.', { cd: 10, cost: 30, dmg: 0.8, n: 4, radius: 3, dur: 6 }, [
          M('Wider Mix', '+2 notes, wider orbit.', { n: 2, radius: 1.4 }),
          M('Fuzz Pedal', 'Notes burn.', { el: 'fire', st: 'burn', stc: 0.5, std: 3 }),
          M('Reverb', '+60% duration.', { dur: 1.6 })]),
      ], passives: [
        P('bp7', 'Syncopation', '+3% combo chain bonus per rank.', { chainB: 0.03 }),
        P('bp8', 'Light Feet', '+3% move speed and +8% dodge recovery per rank.', { moveSpd: 0.03, dodgeCd: 0.08 }),
        P('bp9', 'Setlist', '+5% cooldown recovery per rank.', { cdr: 0.05 }),
      ], key: K('bk3', 'Concept Album', 'chainMaster', 'Combo chains stack twice as high.') },
    ],
  },

  {
    id: 'architect', name: 'Cardboard Architect', role: 'Turrets and traps', attr: 'brains', color: '#d2a679',
    blurb: 'Designs award-winning shelters from fridge boxes. Load-bearing opinions.',
    lore: 'Drew up the plans for this very bunker. Was paid in exposure, then exposed to the elements.',
    base: { brawn: 8, hustle: 9, brains: 14, guts: 11, cheek: 6 }, weapon: 'nailgun', perk: { minionHp: 0.15, area: 0.08 }, perkText: 'Built to code: +15% minion health, +8% area.', look: { hat: 4, coat: 4, body: 1 },
    basic: A('c0', 'Nail Gun', 'nail', 'bolt', 'phys', 'Rapid-fire roofing nails.', { dmg: 0.55, range: 12, speed: 32, rate: 0.24 }),
    branches: [
      { name: 'Installations', skills: [
        A('c1', 'Sprinkler Turret', 'turret', 'summon', 'phys', 'Deploy a turret that pelts foes with bolts.', { cd: 8, cost: 30, dmg: 0.55, n: 1, dur: 18, minion: 'turret', cap: 2, range: 5 }, [
          M('Flamethrower Turret', 'Short-range fire spray.', { el: 'fire', st: 'burn', stc: 0.4, std: 3, mkind: 'flame', dmg: 0.8 }),
          M('Tesla Coil', 'Arcs shock between foes.', { el: 'shock', mkind: 'tesla', dmg: 1.3, st: 'jolt', stc: 0.3 }),
          M('Flat-Pack', 'Deploy two weaker turrets.', { n: 1, cap: 4, dmg: 0.65 })]),
        A('c2', 'Pop-Up Shelter', 'box', 'summon', 'phys', 'Erect a decoy shelter that draws fire and repairs your nerve.', { cd: 14, cost: 30, dmg: 0.4, n: 1, dur: 10, minion: 'shelter', cap: 1, range: 6, mtaunt: 1, boom: 2.5 }, [
          M('Panic Room', 'Grants you a 30% barrier.', { buff: { barrier: 0.3, dur: 8 } }),
          M('Faulty Wiring', 'Pulses shock around itself.', { el: 'shock', mkind: 'pulse', dmg: 1.5 }),
          M('Affordable Housing', 'Heals allies standing near it.', { mkind: 'clinic' })]),
      ], passives: [
        P('cp1', 'Reinforced Corners', '+8% minion damage per rank.', { minion: 0.08 }),
        P('cp2', 'Double-Walled', '+12% minion health and +3% armour per rank.', { minionHp: 0.12, armorPct: 0.03 }),
        P('cp3', 'Zoning Variance', '+1 minion limit per rank.', { minionCap: 1 }, 2),
      ], key: K('ck1', 'Mixed-Use Development', 'turretPlus', '+1 turret limit, turrets last 50% longer. +15% minion damage.', { minion: 0.15 }) },
      { name: 'Booby Traps', skills: [
        A('c3', 'Paint Can Mine', 'mine', 'trap', 'fire', 'Toss three proximity mines.', { cd: 7, cost: 25, dmg: 2.0, n: 3, range: 9, radius: 3, dur: 20, st: 'burn', stc: 0.6, std: 3 }, [
          M('Cluster Permit', '+3 mines.', { n: 3, dmg: 0.75 }),
          M('Cryo Primer', 'Mines freeze.', { el: 'frost', st: 'freeze', stc: 1, std: 1.8 }),
          M('Shaped Charge', '+80% damage, −30% radius.', { dmg: 1.5, radius: 0.7 })]),
        A('c4', 'Duct Tape Snare', 'tape', 'zone', 'phys', 'Tape the floor. Foes are stuck fast and take more damage.', { cd: 10, cost: 20, dmg: 0.3, range: 10, radius: 4, dur: 5, tick: 0.5, st: 'root', stc: 1, std: 1.2, st2: 'mark' }, [
          M('Live Tape', 'Electrified for triple damage.', { el: 'shock', dmg: 3 }),
          M('Industrial Roll', '+50% radius.', { radius: 1.5 }),
          M('Sticky Situation', 'Drags foes to the centre.', { pull: 1 })]),
      ], passives: [
        P('cp4', 'Overengineered', '+6% area per rank.', { area: 0.06 }),
        P('cp5', 'Load Bearing', '+6% skill damage per rank.', { skill: 0.06 }),
        P('cp6', 'Measure Twice', '+2% crit chance per rank.', { crit: 0.02 }),
      ], key: K('ck2', 'Planned Obsolescence', 'corpsePop', 'Slain foes burst for 60% damage.') },
      { name: 'Power Tools', skills: [
        A('c5', 'Rivet Fan', 'fan', 'bolt', 'phys', 'Fire a fan of seven rivets.', { cd: 3, cost: 20, dmg: 1.3, n: 7, spread: 60, range: 10, speed: 26, knock: 0.5 }, [
          M('Collated', 'Tight spread that pierces.', { spread: 18, pierce: 3, dmg: 0.75 }),
          M('Hot Rivets', 'Rivets burn.', { el: 'fire', st: 'burn', stc: 0.5, std: 3 }),
          M('Full Magazine', '+5 rivets in a wider fan.', { n: 5, spread: 100, cost: 1.3 })]),
        A('c6', 'Wrecking Permit', 'saw', 'orbit', 'phys', 'Circular saws orbit you and cause bleeding.', { cd: 11, cost: 35, dmg: 1.0, n: 3, radius: 2.8, dur: 6, st: 'bleed', stc: 0.5, std: 4 }, [
          M('Demolition Order', 'Saws spiral outward and back.', { spiral: 1, dmg: 1.2 }),
          M('Angle Grinder', 'Saws throw shock sparks.', { el: 'shock', st: 'jolt', stc: 0.5 }),
          M('Overtime', '+2 saws.', { n: 2 })]),
      ], passives: [
        P('cp7', 'Hi-Vis', '+4% health and +1% evasion per rank.', { hpPct: 0.04, evade: 0.01 }),
        P('cp8', 'Union Breaks', '+8% Moxie regeneration per rank.', { moxieRegen: 0.08 }),
        P('cp9', 'Salvage Rights', '+6% basic attack damage and +6% scrip per rank.', { basic: 0.06, greed: 0.06 }),
      ], key: K('ck3', 'Revolving Door', 'orbitBlades', 'Two saws permanently orbit you.') },
    ],
  },

  {
    id: 'consultant', name: 'Ex-Consultant', role: 'Critical striker', attr: 'hustle', color: '#5fd0c0',
    blurb: 'Automated his own department. Then, to his surprise, himself.',
    lore: 'Wrote the 400-page deck recommending that housing be “disrupted”. Now disrupts the people who paid for it.',
    base: { brawn: 10, hustle: 15, brains: 10, guts: 8, cheek: 8 }, weapon: 'blade', perk: { dr: 0.1, evade: 0.05 }, perkText: 'Plausible deniability: 10% damage reduction, +5% evasion.', look: { hat: 0, coat: 1, body: 1 },
    basic: A('x0', 'Letter Opener', 'slash', 'arc', 'phys', 'Quick slashes. Every third hit is a backstab.', { dmg: 0.62, range: 2.4, arc: 100, rate: 0.28, knock: 0.2 }),
    branches: [
      { name: 'Restructuring', skills: [
        A('x1', 'Hostile Takeover', 'takeover', 'dash', 'phys', 'Blink through foes, cutting each one. Guaranteed crit on the first.', { cd: 5, cost: 20, dmg: 3, range: 9, radius: 1.4, firstCrit: 1, st: 'bleed', stc: 1, std: 4 }, [
          M('Leveraged', 'Kills reset the cooldown.', { resetOnKill: 1 }),
          M('Due Diligence', 'Audit every foe you pass.', { st: 'mark', std: 5 }),
          M('Golden Handcuffs', 'Gain a barrier per foe hit.', { barrierHit: 0.06 })]),
        A('x2', 'Paper Cuts', 'paper', 'bolt', 'phys', 'Fling a storm of razor memos in every direction.', { cd: 6, cost: 25, dmg: 1.1, n: 14, spread: 360, range: 9, speed: 20, pierce: 2, st: 'bleed', stc: 0.6, std: 4 }, [
          M('Reply All', 'Memos return to you.', { back: 1, dmg: 0.75 }),
          M('Executive Summary', 'Five heavy memos aimed forward.', { n: -9, spread: 30, dmg: 1.5 }),
          M('Red Ink', 'Memos poison.', { el: 'toxic', st: 'poison', stc: 1, std: 5 })]),
      ], passives: [
        P('xp1', 'Billable Hours', '+4% attack speed per rank.', { atkSpd: 0.04 }),
        P('xp2', 'Cutthroat', '+2.5% crit chance per rank.', { crit: 0.025 }),
        P('xp3', 'Margins', '+10% crit damage per rank.', { critDmg: 0.1 }),
      ], key: K('xk1', 'Surprise Inspection', 'openingAct', 'Your first hit on each foe always crits.') },
      { name: 'Synergy', skills: [
        A('x3', 'Circle Back', 'orbitcut', 'nova', 'shock', 'Unleash a buzzword shockwave that jolts and refunds Moxie.', { cd: 7, cost: 10, dmg: 3.2, radius: 4.5, st: 'jolt', stc: 1, std: 4, moxieHit: 6 }, [
          M('Touch Base', 'Pulls foes in.', { pull: 1 }),
          M('Deep Dive', '+60% damage, +50% cooldown.', { dmg: 1.6, cd: 1.5 }),
          M('Low-Hanging Fruit', '+100% damage to wounded foes.', { exec: 1 })]),
        A('x4', 'Burn Rate', 'burnrate', 'buff', 'fire', 'Spend tomorrow today: +40% attack speed, +20% crit, 2% life steal.', { cd: 18, cost: 20, dmg: 0, dur: 7, buff: { atkSpd: 0.4, crit: 0.2, leech: 0.02 } }, [
          M('Runway Extension', '+60% duration.', { dur: 1.6 }),
          M('Blitzscaling', 'Adds a burning aura.', { aura: 0.8 }),
          M('Bootstrapping', 'Half cooldown, weaker.', { cd: 0.5, buff: { atkSpd: 0.25, crit: 0.1 } })]),
      ], passives: [
        P('xp4', 'Expense Account', '+0.5% life steal per rank.', { leech: 0.005 }),
        P('xp5', 'Agile', '+2% evasion per rank.', { evade: 0.02 }),
        P('xp6', 'Caffeine Strategy', '+8% Moxie regeneration and +4% dodge recovery per rank.', { moxieRegen: 0.08, dodgeCd: 0.04 }),
      ], key: K('xk2', 'Other People’s Money', 'vampire', 'Life steal doubled, flasks heal half. +2% life steal.', { leech: 0.02 }) },
      { name: 'Optics', skills: [
        A('x5', 'Smoke & Mirrors', 'smoke', 'zone', 'toxic', 'Vanish in a cloud of vaporware. Foes inside choke and lose you.', { cd: 12, cost: 25, dmg: 0.6, at: 'self', radius: 4.5, dur: 4, tick: 0.5, st: 'poison', stc: 1, std: 4, buff: { evade: 0.4, dur: 4 } }, [
          M('Rebrand', 'Fully restores dodge charges and heals 15%.', { refund: 1, healNow: 0.15 }),
          M('Thought Leadership', 'Foes inside are terrified.', { st2: 'fear' }),
          M('Nondisclosure', 'Freezes foes in red tape.', { el: 'frost', st: 'freeze', std: 1 })]),
        A('x6', 'Quarterly Review', 'review', 'rain', 'phys', 'Briefcases rain from the ceiling vents onto marked foes.', { cd: 13, cost: 40, dmg: 1.8, range: 10, radius: 5, n: 9, dur: 2, st: 'mark', stc: 1, std: 5, fx: 'cases' }, [
          M('Annual Report', 'Fewer, far heavier cases that stun.', { n: -5, dmg: 3.2, st: 'stun', std: 1.2 }),
          M('Micromanagement', 'Strikes seek foes.', { seek: 1, dmg: 0.85 }),
          M('Stock Options', 'Each strike may drop scrip.', { steal: 1, n: 4 })]),
      ], passives: [
        P('xp7', 'Headcount', '+8% damage to wounded foes per rank.', { execute: 0.08 }),
        P('xp8', 'Activist Investor', '+6% damage to elites per rank.', { elite: 0.06 }),
        P('xp9', 'Comfortable Vesting', '+5% health and +5% armour per rank.', { hpPct: 0.05, armorPct: 0.05 }),
      ], key: K('xk3', 'Systemic Risk', 'glassCannon', '+60% damage, −30% health.') },
    ],
  },
];

// Shared "Street Smarts" tree, open to every class.
export const COMMON = { name: 'Street Smarts', skills: [
  A('s1', 'Shopping Bag Flail', 'bag', 'arc', 'phys', 'Whirl a bag of tins in a full circle.', { cd: 4, cost: 15, dmg: 3, range: 3.2, arc: 360, knock: 1.2 }, [
    M('Frozen Peas', 'Chills foes.', { el: 'frost', st: 'chill', stc: 1, std: 3 }),
    M('Bag for Life', '+40% reach.', { range: 1.4 }),
    M('Tinned Beans', '+50% damage, +50% cooldown.', { dmg: 1.5, cd: 1.5 })]),
  A('s2', 'Hubcap Toss', 'disc', 'bolt', 'phys', 'Skim a hubcap that ricochets between foes.', { cd: 4, cost: 18, dmg: 2.6, range: 12, speed: 20, bounce: 4, size: 0.6 }, [
    M('Spinner Rims', '+2 hubcaps.', { n: 2, spread: 40, dmg: 0.55 }),
    M('Live Rim', 'Electrified.', { el: 'shock', st: 'jolt', stc: 1, std: 3, bounce: 2 }),
    M('Manhole Cover', 'Slow, huge, pierces everything.', { bounce: -4, pierce: 99, size: 1.4, dmg: 1.6, speed: 0.6 })]),
  A('s3', 'Second Wind', 'wind', 'buff', 'phys', 'Catch your breath: heal 25% and shrug off harm.', { cd: 20, cost: 0, dmg: 0, dur: 4, buff: { heal: 0.25, dr: 0.2 } }, [
    M('Deep Breath', 'Heal 40%.', { buff: { heal: 0.4 } }),
    M('Adrenaline', '+30% move and attack speed.', { buff: { moveSpd: 0.3, atkSpd: 0.3, heal: 0.1 } }),
    M('Spite', 'Gain 50 Moxie.', { moxieNow: 50 })]),
  A('s4', 'Flare Gun', 'flare', 'lob', 'fire', 'Fire a distress flare. Nobody comes, but it does explode.', { cd: 6, cost: 20, dmg: 3, range: 13, radius: 3, st: 'burn', stc: 1, std: 3 }, [
    M('Signal Cluster', 'Three flares.', { n: 2, dmg: 0.55 }),
    M('Magnesium', 'Blinds and stuns.', { st: 'stun', std: 1.2, el: 'shock' }),
    M('Smoulder', 'Leaves fire.', { zone: 1, dur: 4, dmg: 0.85 })]),
], passives: [
  P('sp1', 'Hard Yards', '+3 to all attributes per rank.', { allAttr: 3 }),
  P('sp2', 'Deep Pockets', '+1 flask charge.', { flaskCh: 1 }, 2),
  P('sp3', 'Quick Exit', '+1 dodge charge.', { dodgeCh: 1 }, 1),
  P('sp4', 'Streetwise', '+6% experience and +6% loot quality per rank.', { xp: 0.06, find: 0.06 }),
  P('sp5', 'Slow Burn', '+10% rampage gain per rank.', { rampage: 0.1 }),
  P('sp6', 'Odd Jobs', '+1% damage reduction and +3% damage per rank.', { dr: 0.01, dmgPct: 0.03 }),
], key: K('sk1', 'Nothing Left to Lose', 'cheatDeath', 'Once every 90 seconds, survive a lethal hit.') };

const MULT = new Set(['dmg', 'cd', 'cost', 'radius', 'dur', 'range', 'speed', 'knock']);
const ADD = new Set(['n', 'pierce', 'bounce']);

export const SKILLS = {};
export const NODES = {};
CLASSES.forEach((c, ci) => {
  c.index = ci;
  c.skills = c.branches.flatMap(b => b.skills);
  SKILLS[c.basic.id] = Object.assign(c.basic, { cls: ci, basic: true });
  c.branches.forEach((b, bi) => indexBranch(b, ci, bi));
});
indexBranch(COMMON, -1, 3);
function indexBranch(b, cls, bi) {
  b.cls = cls; b.bi = bi;
  b.skills.forEach((s, i) => { Object.assign(s, { cls, bi, tier: cls < 0 ? 0 : i, max: 5 }); SKILLS[s.id] = s; NODES[s.id] = s; });
  b.passives.forEach((p, i) => { Object.assign(p, { cls, bi, tier: cls < 0 ? 1 : i < 2 ? 1 : 2 }); NODES[p.id] = p; });
  Object.assign(b.key, { cls, bi, tier: 3 }); NODES[b.key.id] = b.key;
}
// Order is part of the save and wire formats: append only.
export const NODE_IDS = Object.keys(NODES);
export const SKILL_IDS = Object.keys(SKILLS);

// Points needed in a branch before each tier opens.
export const TIER_REQ = [0, 1, 3, 8];

export function resolveSkill(id, rank = 1, mod = -1) {
  const base = SKILLS[id];
  const s = { ...base, n: base.n || 1, pierce: base.pierce || 0, bounce: base.bounce || 0, buff: base.buff ? { ...base.buff } : null, rank };
  const m = mod >= 0 ? base.mods[mod] : null;
  if (m) {
    s.mod = mod; s.modName = m.name;
    for (const k in m.x) {
      const v = m.x[k];
      if (k === 'buff') s.buff = { ...(s.buff || {}), ...v };
      else if (MULT.has(k)) s[k] = s[k] === undefined ? v : s[k] * v; // unset fields take the value as is
      else if (ADD.has(k)) s[k] = Math.max(k === 'n' ? 1 : 0, s[k] + v);
      else s[k] = v;
    }
  }
  const r = Math.max(0, rank - 1);
  s.dmg *= 1 + 0.14 * r;
  if (s.buff) {
    s.buffScale = 1 + 0.1 * r;
  }
  s.power = 1 + 0.1 * r;
  return s;
}

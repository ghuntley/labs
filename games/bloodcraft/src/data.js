// Classes, abilities, quests, people and loot of the Vale of Carmora.
import { HIT } from './realm.js';

// dmg/heal are multiples of the hero's power (roughly one second of damage).
// cost: essence. price: fraction of maximum health. gain: essence earned.
export const CLASSES = [
  {
    id: 'warden', name: 'Bloodwarden', role: 'Tank', color: '#e8a04a', hp: 1.35, armor: 0.25, melee: true,
    blurb: 'An iron oath in crimson plate. Holds every foe’s gaze and turns spilled blood into a shield.',
    motto: 'One wielder, or many witnesses.',
    abilities: [
      { id: 'cleave', name: 'Sundering Blow', icon: 'axe', lvl: 1, target: 'enemy', range: 4, dmg: 1.6, gain: 20, hit: HIT.HEAVY, anim: 'swing',
        text: 'Cleave your foe and draw 20 essence. High threat.', sig: 'fn sunder(mut foe: Foe) -> Essence' },
      { id: 'claim', name: 'Exclusive Claim', icon: 'chain', lvl: 1, target: 'enemy', range: 24, cd: 8, dmg: 0.8, gain: 10, hit: HIT.TAUNT, charge: true, kick: true, anim: 'charge', offGcd: true,
        text: 'Charge your foe, force it to attack you and interrupt its spell.', sig: 'fn claim(mut foe: Foe) fails { LiveView }' },
      { id: 'tithe', name: 'Whirling Tithe', icon: 'whirl', lvl: 1, target: 'self', cd: 5, cost: 40, dmg: 2.5, aoe: 7, hit: HIT.HEAVY, anim: 'spin',
        text: 'Whirl through every foe within 7 m. High threat.', sig: 'for foe in mut foes { tithe(mut foe) }' },
      { id: 'bulwark', name: 'Clotted Aegis', icon: 'shield', lvl: 3, target: 'self', cd: 10, cost: 30, ward: 0.3, anim: 'guard',
        text: 'Harden your blood into a shield that absorbs 30% of your health.', sig: 'fn aegis() needs { Clot }' },
      { id: 'martyr', name: 'Martyr’s Price', icon: 'heart', lvl: 5, target: 'self', cd: 24, price: 0.12, buff: { id: 'martyr', dur: 10, dmg: 0.35, leech: 0.35 }, anim: 'roar',
        text: 'Pay 12% health. For 10 s deal 35% more damage and heal for 35% of it.', sig: '@budget(max_heap_allocs: 0)' },
    ],
  },
  {
    id: 'hemo', name: 'Hemomancer', role: 'Ranged', color: '#ff4d6d', hp: 1.05, armor: 0.1, melee: false,
    blurb: 'A scholar of the red art who spends their own life freely and takes it back with interest.',
    motto: 'Every spell declares what it needs.',
    abilities: [
      { id: 'lance', name: 'Crimson Lance', icon: 'lance', lvl: 1, target: 'enemy', range: 30, cast: 1.0, dmg: 1.9, gain: 25, anim: 'cast', bolt: 'lance',
        text: 'Hurl a spear of hardened blood. Draws 25 essence.', sig: 'fn lance(foe: Foe) -> Hit needs { Vein }' },
      { id: 'rupture', name: 'Rupture', icon: 'burst', lvl: 1, target: 'enemy', range: 30, cd: 3, cost: 40, dmg: 3.0, hit: HIT.KICK, anim: 'thrust', bolt: 'none', burst: true,
        text: 'Burst the blood within your foe. Interrupts spellcasting.', sig: 'fn rupture(move foe: Foe) fails { Overflow }' },
      { id: 'siphon', name: 'Siphon', icon: 'siphon', lvl: 1, target: 'enemy', range: 30, cd: 7, dmg: 1.8, drain: 2.2, gain: 10, anim: 'channel', bolt: 'drain',
        text: 'Tear life from your foe and heal yourself.', sig: 'let life = std.mem.take(mut foe.life)' },
      { id: 'boil', name: 'Boiling Rain', icon: 'rain', lvl: 3, target: 'enemy', range: 30, cd: 7, price: 0.1, dmg: 2.6, aoe: 8, atTarget: true, anim: 'raise',
        text: 'Pay 10% health to boil the blood of every foe near your target.', sig: 'all { boil(a), boil(b), boil(c) }' },
      { id: 'exsang', name: 'Exsanguinate', icon: 'skull', lvl: 5, target: 'enemy', range: 30, cd: 20, cast: 1.4, cost: 50, dmg: 7.5, execute: 0.35, anim: 'raise', bolt: 'lance', burst: true,
        text: 'A devastating rite. Deals 50% more to foes below 35% health.', sig: 'fn end(move foe: Foe) ensures { r => r.done }' },
    ],
  },
  {
    id: 'veil', name: 'Veilblade', role: 'Melee', color: '#c58bff', hp: 1.1, armor: 0.12, melee: true,
    blurb: 'Twin knives and a borrowed shadow. Opens veins quickly and is never where the blow lands.',
    motto: 'Moved, not copied.',
    abilities: [
      { id: 'fang', name: 'Twin Fang', icon: 'fangs', lvl: 1, target: 'enemy', range: 4, dmg: 1.2, gain: 20, anim: 'stab',
        text: 'Strike twice and draw 20 essence.', sig: 'let (a, b) = (fang(), fang())' },
      { id: 'artery', name: 'Open Artery', icon: 'drop', lvl: 1, target: 'enemy', range: 4, cost: 45, dmg: 2.5, dot: 0.8, anim: 'cross',
        text: 'A deep cut that bleeds for extra damage over 4 s.', sig: 'defer foe.bleed(4)' },
      { id: 'shift', name: 'Moved', icon: 'step', lvl: 1, target: 'enemy', range: 24, cd: 9, dmg: 1.0, gain: 15, hit: HIT.STUN, blink: true, anim: 'stab', offGcd: true,
        text: 'Step through shadow behind your foe, interrupting and stunning it.', sig: 'ambush(move self) // use_after_move' },
      { id: 'waltz', name: 'Red Waltz', icon: 'whirl', lvl: 3, target: 'self', cd: 7, price: 0.08, dmg: 2.1, aoe: 7, anim: 'spin',
        text: 'Pay 8% health to slash every foe within 7 m.', sig: 'scope { for f in foes { fork { cut(f) } } }' },
      { id: 'frenzy', name: 'Sanguine Frenzy', icon: 'frenzy', lvl: 5, target: 'self', cd: 24, buff: { id: 'frenzy', dur: 10, haste: 0.3, leech: 0.2, dmg: 0.1 }, anim: 'roar',
        text: 'For 10 s act 30% faster, hit harder and drink 20% of damage dealt.', sig: 'race { strike(), strike() }' },
    ],
  },
  {
    id: 'binder', name: 'Lifebinder', role: 'Healer', color: '#ffd27a', hp: 1.1, armor: 0.1, melee: false,
    blurb: 'A physician-priest of the Heart. Mends the party with light drawn from the blood of its enemies.',
    motto: 'provide { Mercy.Live }',
    abilities: [
      { id: 'sear', name: 'Searing Ichor', icon: 'sun', lvl: 1, target: 'enemy', range: 30, cast: 0.9, dmg: 2.0, gain: 25, anim: 'cast', bolt: 'sun',
        text: 'Scorch your foe with golden ichor. Draws 25 essence.', sig: 'fn sear(foe: Foe) -> Hit needs { Dawn }' },
      { id: 'mend', name: 'Bind Wounds', icon: 'mend', lvl: 1, target: 'ally', range: 40, cost: 30, heal: 0.3, anim: 'channel',
        text: 'Heal your chosen or most wounded ally for 30% of their health.', sig: 'ally.wounds() catch { _ => 0 }' },
      { id: 'gift', name: 'Transfusion', icon: 'chalice', lvl: 1, target: 'ally', range: 40, cd: 10, price: 0.12, heal: 0.45, selfRegen: 0.36, anim: 'raise',
        text: 'Give 12% of your health to heal an ally for 45%. Alone, it returns threefold over 6 s.', sig: 'fn give(move blood: Blood) -> Ally' },
      { id: 'bloom', name: 'Sanguine Bloom', icon: 'bloom', lvl: 3, target: 'self', cd: 8, dmg: 2.6, aoe: 14, seek: 30, groupHeal: 0.14, hit: HIT.KICK, gain: 15, anim: 'raise',
        text: 'A bloom that burns and interrupts your target and foes within 14 m, and heals nearby allies.', sig: 'std.tasks.par_map(party, mend)' },
      { id: 'ward', name: 'Invariant', icon: 'ward', lvl: 5, target: 'ally', range: 40, cd: 14, ward: 0.35, anim: 'guard',
        text: 'Seal an ally inside a ward that absorbs 35% of their health.', sig: 'type Alive = u64 where self > 0' },
    ],
  },
];

export const PACT = { id: 'pact', name: 'Blood Pact', icon: 'pact',
  text: 'Pay 15% health. For 12 s your party deals 25% more damage, drinks 15% of it as healing and shares 40% of every wound.',
  sig: 'let pact = Shared.new(move blood)' };
export const DODGE = { id: 'dodge', name: 'Sidestep', icon: 'dodge', text: 'Dash aside. Blows pass through you for a moment.', sig: 'with_timeout(d) { evade() }' };
export const FLASK = { id: 'flask', name: 'Heartblood Flask', icon: 'flask', text: 'Restore 45% health. Refills at camps and whenever you rise again.', sig: 'cellar.draw() ?? 0' };

export const CAST_NAMES = {
  slam: ['Crushing Slam', 'Move out of the circle'],
  charge: ['Gore Rush', 'Step out of the path'],
  hex: ['Propagate', 'Interrupt the cast!'],
  pool: ['Bile Eruption', 'Move out of the circle'],
  ring: ['Livelock Spiral', 'Get in close!'],
  cleave: ['Sovereign’s Cleave', 'Get out of the cone'],
  rain: ['Crimson Deluge', 'Keep moving!'],
  burden: ['Shared Borrow', 'Stack in the golden circle!'],
  unhandled: ['Unhandled Failure', 'Interrupt the cast!'],
  collapse: ['Scope Collapse', 'Run in close to Valdris!'],
  fork: ['Forked Echoes', 'Slay the echoes to break his ward'],
  enrage: ['Unbounded Recursion', 'Valdris is enraged!'],
};

// ---------------------------------------------------------------- people
export const NPCS = [
  { id: 'provost', name: 'Provost Ilsabet Thorne', title: 'Keeper of Providence', x: 6.5, z: 91, yaw: 0.3, look: 'provost' },
  { id: 'smith', name: 'Derra Anvilblood', title: 'Bloodsmith', x: -3, z: 93, yaw: 1.4, look: 'smith', forge: true },
  { id: 'ranger', name: 'Warden Corvin Ashe', title: 'Keeper of Origins', x: -29, z: 70, yaw: 1.2, look: 'ranger' },
  { id: 'sister', name: 'Sister Maelis Catchwell', title: 'Handler of Failures', x: 25, z: 22, yaw: -0.6, look: 'sister' },
  { id: 'marshal', name: 'Marshal Teodric Vane', title: 'Warden of the Scope', x: -5, z: -27, yaw: 0.4, look: 'marshal', muster: true },
  { id: 'checker', name: 'The Model Checker', title: 'Seer of Every Reachable State', x: 16, z: -97, yaw: -1.2, look: 'checker', muster: true },
  { id: 'crier', name: 'Pell', title: 'Town Crier', x: 15, z: 99, yaw: -1.6, look: 'crier' },
  { id: 'hermit', name: 'Ouro, the Coiled Hermit', title: 'Speaker of 9,502 Tongues', x: 88, z: -76, yaw: -0.3, look: 'hermit' },
];

export const GOSSIP = {
  provost: ['Providence provides. Whatever your calling needs, someone inside these walls has sworn to supply it.',
    'Rest while you can. The Heart beats unevenly tonight.'],
  smith: ['Bring me ichor and honest steel. One stamp of my rite and the whole enchantment writes itself.',
    'You can work the rite from your pack, anywhere in the Vale. I only ask that you admire my anvil first.'],
  ranger: ['In this wood a thing has one owner. Look all you like, but give it back before dusk.',
    'We keep no ledger of lifetimes here. I simply remember where each thing came from.'],
  sister: ['Every failure has a type, child. Name it and you can hold it. Swallow it in silence and it festers.',
    'The marsh catches whatever the cathedral throws away.'],
  marshal: ['No soldier of mine leaves the field before the whole squad is back. That is what a scope means.',
    'When two scouts race, I take the first report and call the other one home.'],
  checker: ['I have walked every state this battle can reach. In most of them, you are standing in the fire.',
    'My proof is bounded. Past a certain depth I write “unknown” and hope.'],
  crier: ['Hear ye! The Vale is in early pre-alpha and will change a lot!',
    'No garbage collectors in Providence! Every owner carries out their own.',
    'The clockmaker swears he can stop time for a test. Fixed at midnight, he says.'],
  hermit: ['Round and round. The first word was Blood, and after 9,502 tellings it was Blood again.',
    'Seventy-four times longer than the old serpent. It is very proud and slightly dizzy.'],
};

export const NODES = {
  relic: { name: 'Lent Reliquary', verb: 'Reclaim', at: [[-47, 44], [-66, 56], [-56, 72], [-72, 40], [-74, 64], [-62, 30], [-42, 62]] },
  sigil: { name: 'Typed Sigil', verb: 'Catch', at: [[46, 14], [54, -6], [60, 20], [70, 0], [52, 34], [72, -14], [80, 24]] },
  lantern: { name: 'Lost Lantern', verb: 'Recover', at: [[-20, -50], [-38, -40], [-50, -66], [-24, -74], [-10, -58], [-58, -48]] },
};

export const QUESTS = [
  { id: 'draw', title: 'First Draw', giver: 'provost', end: 'ranger', lvl: 1, xp: 260, ichor: 10, reward: [1, 0],
    goal: { kill: ['wolf'], n: 5, text: 'Bramble Gorefangs slain' }, where: [-52, 56],
    offer: 'You came up the south road with your blood still your own. Good. Gorefangs in the Borrowed Wood have been drinking from our couriers. Thin the pack, then report to Warden Corvin at Lender’s Rest.',
    progress: 'West along the lantern road. The gorefangs will find you if you don’t find them.',
    done: 'Five fewer mouths at the fence. Ilsabet always sends me the ones who can still stand.' },
  { id: 'lent', title: 'What Was Lent', giver: 'ranger', end: 'ranger', req: ['draw'], lvl: 2, xp: 300, ichor: 15, reward: [1, 2],
    goal: { gather: 'relic', n: 5, text: 'Reliquaries reclaimed' }, where: [-62, 52],
    offer: 'The husks carried off five reliquaries from our chapel. Lent, mind you. Never given. A loan ends at its last use, and theirs ended a century ago. Bring them home.',
    progress: 'Look for the golden glint between the roots.',
    done: 'All five, and not a page missing. Ownership is a kind of courtesy.' },
  { id: 'husks', title: 'Dangling Husks', giver: 'ranger', end: 'ranger', req: ['draw'], lvl: 2, xp: 320, ichor: 15, reward: [2, 1],
    goal: { kill: ['husk'], n: 5, text: 'Dangling Husks laid to rest' }, where: [-72, 50],
    offer: 'Those husks still reach for masters who crumbled long ago. When one lifts both arms, the ground under you is about to suffer. Step out of the red, then finish it.',
    progress: 'Watch the ground when they lift their arms.',
    done: 'Rest for them at last. Nothing should outlive the one who held it.' },
  { id: 'stag', title: 'Twice-Freed', giver: 'ranger', end: 'provost', req: ['lent', 'husks'], lvl: 3, xp: 520, ichor: 30, reward: [2, 3],
    goal: { kill: ['stag'], n: 1, text: 'Gnarlhorn slain' }, where: [-94, 48],
    offer: 'Gnarlhorn was laid to rest once. Then some fool in the cathedral released him a second time. He waits in the deep west. When he lowers his antlers, leave his path. Carry the news to the Provost yourself.',
    progress: 'Gnarlhorn keeps to the far western clearing.',
    done: 'Released twice, buried twice. You have earned a place at Derra’s anvil.' },
  { id: 'rite', title: 'Derived in Blood', giver: 'provost', end: 'smith', req: ['stag'], lvl: 3, xp: 300, ichor: 20, reward: [1, 4],
    goal: { infuse: true, n: 1, text: 'Gear infused' }, where: [-3, 93],
    offer: 'Ichor remembers every fight you win. Open your pack, choose a piece of gear and decide what the steel remembers: Thirst, Fury or Vigour. Then show Derra at the forge.',
    progress: 'Open your pack, pick a piece of gear and choose an infusion.',
    done: 'See that glow? One rite and the whole enchantment writes itself. I call it deriving.' },
  { id: 'leeches', title: 'Stop the Propagation', giver: 'smith', end: 'sister', req: ['rite'], lvl: 4, xp: 520, ichor: 20, reward: [2, 0],
    goal: { kill: ['leech'], n: 6, text: 'Propagating Leeches slain' }, where: [52, 14],
    offer: 'Sister Maelis is asking for blades. The leeches of the Catchment pass every wound along and grow fat on it. Take the north road, then bear east to Catchwell Landing.',
    progress: 'Leeches infest the shallows east of the landing.',
    done: 'Each one stopped at the edge, where it belongs. Welcome to the Catchment.' },
  { id: 'sigils', title: 'A Name for Every Failure', giver: 'sister', end: 'sister', req: ['leeches'], lvl: 4, xp: 520, ichor: 20, reward: [2, 2],
    goal: { gather: 'sigil', n: 5, text: 'Typed Sigils caught' }, where: [62, 8],
    offer: 'Loose failures drift over the marsh as sigils. Catch five and I will enter each name in the register. A failure with a name can be handled.',
    progress: 'The sigils hover above the black water.',
    done: 'Timeout. NotFound. TooBig. There. Doesn’t the world feel calmer already?' },
  { id: 'acolytes', title: 'Unhandled', giver: 'sister', end: 'sister', req: ['leeches'], lvl: 5, xp: 580, ichor: 25, reward: [2, 4],
    goal: { kill: ['acolyte'], n: 5, text: 'Unhandled Acolytes slain' }, where: [68, 8],
    offer: 'Valdris’s acolytes chant a curse called Propagate. When the bar under their name burns gold, break the chant. Every calling learns one way to do it.',
    progress: 'Break the chant called Propagate before it completes.',
    done: 'Caught, every last one. You have a handler’s patience.' },
  { id: 'maw', title: 'The Silent Catch', giver: 'sister', end: 'sister', req: ['sigils', 'acolytes'], lvl: 6, xp: 800, ichor: 35, reward: [3, 1],
    goal: { kill: ['maw'], n: 1, text: 'Old Swallowall slain' }, where: [94, 6],
    offer: 'In the eastern reeds squats Old Swallowall, who gulps down every error and says nothing. A century of swallowed failures churns in that belly. End the silence.',
    progress: 'Go east, to where the water bubbles.',
    done: 'Did you hear that? A hundred years of complaints aired at once. Revolting. Necessary.' },
  { id: 'orphans', title: 'No Orphaned Tasks', giver: 'sister', end: 'marshal', req: ['maw'], lvl: 6, xp: 800, ichor: 30, reward: [2, 3],
    goal: { kill: ['revenant'], n: 6, text: 'Orphaned Revenants released' }, where: [-28, -52],
    offer: 'Follow the road northwest to Scopewatch. Marshal Vane’s lost soldiers still run errands for a war that was called off. Release six of them on your way.',
    progress: 'Revenants haunt the slopes above Scopewatch.',
    done: 'They were good soldiers. Their orders simply outlived the war.' },
  { id: 'lanterns', title: 'Wait for the Last Light', giver: 'marshal', end: 'marshal', req: ['orphans'], lvl: 7, xp: 820, ichor: 30, reward: [3, 2],
    goal: { gather: 'lantern', n: 5, text: 'Lanterns recovered' }, where: [-34, -58],
    offer: 'My scouts carried lanterns into the heights. I close no campaign while a single light is still out there. Bring them in and we march together.',
    progress: 'Look for lanterns between the spires.',
    done: 'All present. Now this scope may close.' },
  { id: 'deadlock', title: 'Breaking the Deadlock', giver: 'marshal', end: 'marshal', req: ['orphans'], lvl: 7, xp: 860, ichor: 35, reward: [3, 0],
    goal: { kill: ['golem', 'seer'], n: 5, text: 'Colossi or Seers destroyed' }, where: [-44, -62],
    offer: 'Two colossi up there have each spent forty years waiting for the other to step aside. The seers only encourage them. Settle it.',
    progress: 'Colossi and seers hold the high slopes.',
    done: 'Forty years of waiting, settled in an afternoon.' },
  { id: 'pact', title: 'Sworn in Blood', giver: 'marshal', end: 'marshal', req: ['orphans'], lvl: 7, xp: 500, ichor: 25, reward: [2, 4],
    goal: { pact: true, n: 1, text: 'Blood Pact sealed' }, where: [-5, -27],
    offer: 'Nobody climbs to the cathedral alone. Gather a company and seal a Blood Pact: one vein, one wound, one victory. Say the word and three of my veterans will join you.',
    progress: 'Form a party, then seal a Blood Pact.',
    done: 'I felt that from over here. Now you are a company.' },
  { id: 'livelock', title: 'After You, Forever', giver: 'marshal', end: 'marshal', req: ['deadlock'], lvl: 8, xp: 900, ichor: 40, reward: [3, 3], side: true,
    goal: { kill: ['twins'], n: 1, text: 'Livelock destroyed' }, where: [-68, -66],
    offer: 'A task for the bold. Livelock spins on the western cliff, forever yielding and never passing. When its spiral opens, stand close.',
    progress: 'Livelock spins on the western cliff.',
    done: 'It has finally stopped. I almost miss the noise.' },
  { id: 'proof', title: 'The Gate of Proofs', giver: 'marshal', end: 'checker', req: ['lanterns', 'deadlock', 'pact'], lvl: 8, xp: 400, ichor: 20, reward: [3, 4],
    goal: { talk: true, n: 1, text: 'Consult the Model Checker' }, where: [16, -97],
    offer: 'The Gate of Proofs lies to the north. An ancient engine waits there. It has played out this night thousands of times. Ask it how we win.',
    progress: 'Go north to the Gate of Proofs.',
    done: 'Branch 9,502. You arrive later than in most, and better armed.' },
  { id: 'king', title: 'The Unhandled King', giver: 'checker', end: 'provost', req: ['proof'], lvl: 9, xp: 4000, ichor: 100, reward: [4, 0],
    goal: { kill: ['boss'], n: 1, text: 'Valdris defeated' }, where: [14, -128],
    offer: 'Valdris has slipped past every handler ever written. In each future where he falls, the same laws hold. Leave the red ground. Share the golden circle. Break his golden chant. Destroy his echoes. When the scope collapses, stand close to him.',
    progress: 'Valdris waits in the Cathedral of Proofs.',
    done: 'The Heart beats evenly again. Carmora will carve your name over the gate. This time, we will even check the spelling.' },
  { id: 'coil', title: 'The Serpent Reads Itself', giver: 'crier', end: 'hermit', req: ['draw'], lvl: 5, xp: 600, ichor: 50, reward: [4, 4], side: true,
    goal: { talk: true, n: 1, text: 'Find Ouroboros Hollow' }, where: [92, -82],
    offer: 'Psst. Want a secret? A goat track leaves the far side of the Catchment and climbs north to where a stone serpent eats its own tail. The hermit up there pays handsomely for an audience.',
    progress: 'Follow the track north out of the eastern marsh.',
    done: 'You found the end, which is also the beginning. This ring was drawn from one scroll that retold itself in 9,502 tongues and came home unchanged, byte for byte.' },
];

// ---------------------------------------------------------------- loot
export const RARITY = [
  { name: 'Common', color: '#e8e2d8', mult: 1.0 },
  { name: 'Uncommon', color: '#4fe06a', mult: 1.3 },
  { name: 'Rare', color: '#4aa8ff', mult: 1.65 },
  { name: 'Epic', color: '#c070ff', mult: 2.1 },
  { name: 'Legendary', color: '#ff9a2e', mult: 2.6 },
];
export const SLOTS = [
  { id: 'weapon', name: 'Weapon', pow: 1.0, hp: 0.1 },
  { id: 'head', name: 'Head', pow: 0.35, hp: 0.6 },
  { id: 'chest', name: 'Chest', pow: 0.35, hp: 1.0 },
  { id: 'hands', name: 'Hands', pow: 0.5, hp: 0.4 },
  { id: 'trinket', name: 'Trinket', pow: 0.6, hp: 0.5 },
];
export const INFUSIONS = [
  null,
  { id: 'thirst', name: 'Thirst', color: '#ff4d6d', text: (r) => `Heal for ${r * 2}% of damage dealt`, leech: 0.02 },
  { id: 'fury', name: 'Fury', color: '#ffae3b', text: (r) => `+${r * 3}% critical chance`, crit: 0.03 },
  { id: 'vigor', name: 'Vigour', color: '#6be3c1', text: (r) => `+${r * 4}% maximum health`, vigor: 0.04 },
];

const WEAPONS = [
  ['Bearded Axe', 'Broadaxe', 'Crescent Axe', 'Greataxe'],
  ['Veinwood Staff', 'Spire Staff', 'Crooked Staff', 'Sceptre'],
  ['Gutting Knives', 'Twin Lancets', 'Kris Pair', 'Fang Daggers'],
  ['Censer Mace', 'Gilded Rod', 'Lantern Mace', 'Sun Sceptre'],
];
const ARMOR = [null, ['Helm', 'Circlet', 'Hood', 'Mitre'], ['Cuirass', 'Vestments', 'Jerkin', 'Raiment'],
  ['Gauntlets', 'Handwraps', 'Grips', 'Gloves'], ['Locket', 'Phial', 'Signet', 'Rosary']];
const PREFIX = [['Worn', 'Plain', 'Scuffed', 'Issued'], ['Briarwood', 'Lent', 'Fen-Tempered', 'Watchman’s'],
  ['Gnarled', 'Handler’s', 'Scoped', 'Moonsilver'], ['Sovereign', 'Heartforged', 'Unbroken', 'Duskbane']];
const SUFFIX = ['of the Long Night', 'of Last Light', 'of the Open Vein', 'of Embers', 'of the Quiet Ward', 'of Hollow Oaths', 'of Red Tides', 'of the Ninth Bell'];
const LEGENDS = [
  ['Witness, Axe of Counterexamples', 'Lasso, Staff of the Endless Loop', 'Fork and Join, the Twin Edges', 'Proved, Beacon of Every State'],
  ['Crown of the Model Checker'], ['Hauberk of Linear Custody'], ['Grips of the Final Handler'], ['Coil of 9,502 Tongues'],
];
const LEGEND_TEXT = [
  ['“In every reachable state, it cuts.”', '“The stem is short. The cycle is not.”', '“One scope. Two blades. Both return.”', '“Explored exhaustively. Found worthy.”'],
  ['“It has foreseen this. It is still surprised.”'], ['“Must be worn exactly once.”'], ['“Nothing propagates past these fingers.”'],
  ['“The first word was Blood. So was the last.”'],
];
export function itemName(it, cls) {
  if (it.rarity === 4) { const l = LEGENDS[it.slot]; return l[cls % l.length]; }
  const v = it.seed % 4;
  const base = it.slot === 0 ? WEAPONS[cls][v] : it.slot === 4 ? ARMOR[4][v] : ARMOR[it.slot][cls];
  const pre = PREFIX[it.rarity][(it.seed >> 2) % 4];
  return it.rarity >= 2 ? `${pre} ${base} ${SUFFIX[(it.seed >> 3) % 8]}` : `${pre} ${base}`;
}
export const itemFlavor = (it, cls) => (it.rarity === 4 ? LEGEND_TEXT[it.slot][cls % LEGEND_TEXT[it.slot].length] : '');

export const HERO_NAMES = [
  ['Aldric', 'Brenna', 'Caius', 'Dagny', 'Edric', 'Freya', 'Garran', 'Helka'],
  ['Isolde', 'Jareth', 'Korra', 'Lucan', 'Mirelle', 'Nyx', 'Orin', 'Seren'],
  ['Vesper', 'Sable', 'Quill', 'Rook', 'Ash', 'Fenn', 'Lark', 'Wren'],
  ['Aurelle', 'Benedek', 'Clara', 'Elowen', 'Lucian', 'Maren', 'Solace', 'Thea'],
];
export const SURNAMES = ['Vale', 'Marrow', 'Thorne', 'Ashgrove', 'Redfern', 'Hollowell', 'Crane', 'Duskwater'];
export const heroName = (cls, n) => `${HERO_NAMES[cls][n & 7]} ${SURNAMES[(n >> 3) & 7]}`;

export const BARKS = {
  join: ['My blade is yours.', 'Point me at something.', 'I brought bandages. Mostly clean.', 'For Carmora!'],
  pact: ['One vein!', 'Blood shared, blood kept.', 'My heart beats with yours!'],
  kill: ['Handled.', 'Caught that one.', 'Next!', 'That one stays down.'],
  idle: ['Is the moon always this red?', 'Lovely evening for it.', 'Anyone else hear chanting?', 'LFG cathedral, must have own blood.'],
  boss: ['Stay out of the red!', 'For the Heart!', 'Here it comes!'],
};
export const EMOTES = ['For Carmora!', 'Group up!', 'Well fought!', 'Help me!', 'Wait for me!', 'gg, handled.'];

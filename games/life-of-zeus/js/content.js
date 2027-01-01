// Words, boons, gods and records for Long Live Zeus.
export const TITLE = 'Long Live Zeus';

export const CHAPTERS = [
  { id: 'birth', title: 'Born to Hide', place: 'Mount Ida, Crete', age: 'Age 0',
    card: 'Your father Cronus swallows his children so that none can overthrow him. Five are already inside. You are the sixth.',
    goal: 'Survive your birth and grow up in secret.', par: 130 },
  { id: 'cup', title: 'The Cupbearer', place: 'Halls of Mount Othrys', age: 'Age 17',
    card: 'Grown in a single year, you take a job pouring drinks for the Titan who ate your family. Metis has a recipe.',
    goal: 'Brew the draught and free your siblings.', par: 110 },
  { id: 'tartarus', title: 'The Pit', place: 'Tartarus', age: 'Age 18',
    card: 'Siblings are not an army. Far below the world, the Cyclopes sit in chains, and they know how to forge a storm.',
    goal: 'Free the Cyclopes and claim the thunderbolt.', par: 130 },
  { id: 'war', title: 'Titanomachy', place: 'The plain of Thessaly', age: 'Age 20',
    card: 'Olympus against Othrys. The war will last ten years. Try to look heroic for all of them.',
    goal: 'Win the war and overthrow Cronus.', par: 160 },
  { id: 'reign', title: 'King of the Sky', place: 'Mount Olympus', age: 'Age 30',
    card: 'The cosmos is divided by lot. Someone has to rule the sky, answer prayers and deal with the occasional monster.',
    goal: 'Rule mortals, then face Typhon.', par: 140 },
  { id: 'end', title: 'The End', place: 'The edge of time', age: 'Age 3,000',
    card: 'Temples empty. Poets move on. The Fates have found your thread at last, and Atropos is sharpening her shears.',
    goal: 'Meet your end. Allegedly.', par: 150 },
];

// Forms Zeus grows through.
export const FORMS = {
  baby: { look: 'baby', h: 62, w: 40, speed: 0.78, jump: 0.72, jumps: 1, atk: 'wail', dmg: 1 },
  child: { look: 'child', h: 88, w: 40, speed: 0.95, jump: 0.9, jumps: 1, atk: 'spark', dmg: 0.9 },
  youth: { look: 'youth', h: 124, w: 44, speed: 1, jump: 1, jumps: 2, atk: 'spark', dmg: 1, clap: true },
  cupbearer: { look: 'cupbearer', h: 130, w: 44, speed: 1, jump: 1, jumps: 2, atk: 'spark', dmg: 1.05, clap: true },
  rebel: { look: 'rebel', h: 136, w: 46, speed: 1, jump: 1, jumps: 2, atk: 'spark', dmg: 1.15, clap: true },
  storm: { look: 'zeusYoung', h: 140, w: 48, speed: 1.05, jump: 1.05, jumps: 2, atk: 'bolt', dmg: 1.3, smite: true },
  king: { look: 'zeus', h: 142, w: 48, speed: 1.05, jump: 1.05, jumps: 2, atk: 'bolt', dmg: 1.4, smite: true },
};

// Epithets: pick one of three between chapters.
export const BOONS = [
  { id: 'aegis', name: 'Aigiochos', sub: 'Bearer of the Aegis', icon: 'shield', text: 'The Aegis blocks one hit. It returns every 20 seconds.' },
  { id: 'kataibates', name: 'Kataibates', sub: 'He Who Descends', icon: 'chain', text: 'Your strikes arc on to a second foe for half damage.' },
  { id: 'ombrios', name: 'Ombrios', sub: 'Rain-Giver', icon: 'rain', text: '+2 maximum ichor, and foes drop nectar more often.' },
  { id: 'astrapaios', name: 'Astrapaios', sub: 'Lord of Lightning', icon: 'twin', text: 'Every strike looses a second, lighter bolt.' },
  { id: 'brontaios', name: 'Brontaios', sub: 'The Thunderer', icon: 'clap', text: 'Dashing ends in a thunderclap that hurts nearby foes.' },
  { id: 'aetos', name: 'Aetos', sub: 'Eagle-Winged', icon: 'wing', text: 'Gain an extra jump and a second dash in the air.' },
  { id: 'keraunios', name: 'Keraunios', sub: 'Of the Thunderbolt', icon: 'bolt', text: 'Storm gathers 50% faster. Your special hits harder and wider.' },
  { id: 'soter', name: 'Soter', sub: 'The Saviour', icon: 'heart', text: 'Perfect dodges heal 1 ichor and grant double Storm.' },
  { id: 'polieus', name: 'Polieus', sub: 'Keeper of Cities', icon: 'laurel', text: 'Combos last twice as long and every 15 hits heal 1 ichor.' },
  { id: 'hypsistos', name: 'Hypsistos', sub: 'The Most High', icon: 'sun', text: 'Strikes from mid-air deal 40% more damage.' },
  { id: 'labrandeus', name: 'Labrandeus', sub: 'The Furious', icon: 'axe', text: 'Strike 30% faster.' },
  { id: 'meilichios', name: 'Meilichios', sub: 'The Gracious', icon: 'olive', text: 'Once per chapter, rise again with full ichor when cast down.' },
];
export const BOON = Object.fromEntries(BOONS.map(b => [b.id, b]));

export const GODS = [
  { id: 'zeus', name: 'Zeus', col: '#6cc8ff', realm: 'Sky' },
  { id: 'poseidon', name: 'Poseidon', col: '#3fe0c8', realm: 'Sea' },
  { id: 'hades', name: 'Hades', col: '#b48cff', realm: 'Underworld' },
  { id: 'hera', name: 'Hera', col: '#ff7ad0', realm: 'Crown' },
  { id: 'demeter', name: 'Demeter', col: '#b8e05a', realm: 'Harvest' },
  { id: 'hestia', name: 'Hestia', col: '#ff9a48', realm: 'Hearth' },
];
export const GOD = Object.fromEntries(GODS.map(g => [g.id, g]));

export const SPEAKERS = {
  muse: { name: 'Calliope', col: '#f2cf7a' },
  zeus: { name: 'Zeus', col: '#8fd4ff' },
  rhea: { name: 'Rhea', col: '#ff9ab0' },
  cronus: { name: 'Cronus', col: '#ffb35a' },
  metis: { name: 'Metis', col: '#9ae8a8' },
  poseidon: { name: 'Poseidon', col: '#3fe0c8' },
  hades: { name: 'Hades', col: '#c4a4ff' },
  hera: { name: 'Hera', col: '#ff8ad6' },
  demeter: { name: 'Demeter', col: '#c4e86a' },
  hestia: { name: 'Hestia', col: '#ffaa60' },
  brontes: { name: 'Brontes', col: '#ffc890' },
  kampe: { name: 'Kampe', col: '#d0e060' },
  typhon: { name: 'Typhon', col: '#ff6a50' },
  atropos: { name: 'Atropos', col: '#d8c8ff' },
  mortal: { name: 'A mortal', col: '#e8d8c0' },
  amalthea: { name: 'Amalthea', col: '#f0e0c0' },
  tourist: { name: 'Tourist', col: '#9fe8ff' },
  kid: { name: 'Kid', col: '#b8a0ff' },
};

export const SIBLINGS = [
  ['poseidon', 'Finally! I call the sea. Nobody argue.'],
  ['hades', 'It was dark in there. I rather liked it.'],
  ['hera', 'Took you long enough, little brother.'],
  ['demeter', 'Not one vegetable in seventeen years.'],
  ['hestia', 'First in, last out. Let’s go home.'],
];

export const CAUSES = {
  hand: ['Cronus got a grip on you.', 'Watch the shadow. Move once it stops following you.'],
  gaze: ['Cronus spotted you.', 'When his eye opens, wait inside the ferns or beside Amalthea.'],
  imp: ['Overrun by your father’s spies.', 'Wail when they get close to blast them away.'],
  shade: ['A shade dragged you down.', 'Shades crouch and flash before they lunge.'],
  harpy: ['Carried off by harpies.', 'Step aside when a harpy shrieks and takes aim.'],
  hoplite: ['Speared by a Titan guard.', 'Dash through a guard to get behind the shield.'],
  rock: ['Flattened by falling rock.', 'Leave the marked ground before it lands.'],
  slinger: ['Picked off by a slinger.', 'Keep moving and close the distance.'],
  brute: ['Crushed by a giant.', 'Jump over the shockwave after a giant slams.'],
  ember: ['Caught in a bursting ember.', 'Back away or dash when an ember swells.'],
  kampe: ['Kampe keeps her prisoners.', 'Jump her charge and leave the line of her sting.'],
  cronus: ['Cronus reclaimed his throne.', 'Jump the low sweep, stay down for the high one, and strike his hand when it rests.'],
  typhon: ['Typhon swallowed the sky.', 'Each head rears back before it strikes. Smite the heart when it opens.'],
  atropos: ['Atropos cut your thread early.', 'Stay out of the lines her shears mark across the sky.'],
  serpent: ['Bitten by Typhon’s brood.', 'Serpents coil before they spit.'],
};

export const RANKS = [
  [0, 'C', 'Minor River God'], [40000, 'B', 'Household God'], [55000, 'A', 'Olympian'], [70000, 'S', 'Father of Gods and Men'], [85000, 'S+', 'The Deathless'],
];
export const rankFor = s => RANKS.reduce((r, x) => (s >= x[0] ? x : r), RANKS[0]);

// Cosmetic mantles unlocked by lifetime glory.
export const MANTLES = [
  { name: 'Aegean', cape: '#2c56b5', bolt: '#58b8ff', need: 0 },
  { name: 'Tyrian', cape: '#7a2a8a', bolt: '#c88aff', need: 15000 },
  { name: 'Laurel', cape: '#2a7a4a', bolt: '#7af0a0', need: 40000 },
  { name: 'Ember', cape: '#b8322a', bolt: '#ffa040', need: 80000 },
  { name: 'Gilded', cape: '#d8a030', bolt: '#ffe070', need: 140000 },
  { name: 'Eternal', cape: '#e8e8f4', bolt: '#ff80c0', need: 220000 },
];

const EPITHET_A = ['Storm', 'Gilded', 'Brass', 'Wandering', 'Loud', 'Cloudy', 'Sly', 'Radiant', 'Restless', 'Jolly', 'Grim', 'Swift'];
const EPITHET_B = ['Owl', 'Bull', 'Swan', 'Hound', 'Ram', 'Lark', 'Stag', 'Crow', 'Fox', 'Dove', 'Boar', 'Mare'];
export function callsign(id = '') {
  let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return `${EPITHET_A[h % 12]} ${EPITHET_B[(h >>> 8) % 12]}`;
}

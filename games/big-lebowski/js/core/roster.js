import { VOCAB } from './vocab.js';

// Everyone who speaks or appears. A role's id is also its voice and, unless `model` says otherwise, its body.
// [name shown, sex, how the voice sounds]
const R = {
  // leads
  dude: ['The Dude', 'm', 'mid-forties Californian, unhurried, husky, slightly nasal drawl, mumbles and trails off, flares into whiny exasperation'],
  walter: ['Walter', 'm', 'big man in his forties, booming chesty baritone, blustering certainty, hair-trigger bellow, oddly tender underneath'],
  donny: ['Donny', 'm', 'gentle, earnest, slightly high and soft, guileless and eager, always a beat behind'],
  stranger: ['The Stranger', 'm', 'deep, gravelly, unhurried Western cowboy drawl, warm and amused, a born storyteller'],
  lebowski: ['Mr. Lebowski', 'm', 'sixties, grand oratorical baritone, clipped patrician diction, theatrical indignation and self-pity'],
  brandt: ['Brandt', 'm', 'thirties, eager obsequious tenor, nervous forced laughter, over-polite'],
  maude: ['Maude', 'f', 'mid-thirties artist, precise mid-Atlantic accent, cool, imperious, amused, every consonant placed'],
  bunny: ['Bunny', 'f', 'early twenties, breathy, giggly, spoiled and bored'],
  uli: ['Uli', 'm', 'thirties, heavy German accent, flat menacing monotone that cracks into shrill outrage'],
  kiefer: ['Kieffer', 'm', 'thirties, German accent, higher and more nasal than Uli, petulant'],
  franz: ['Franz', 'm', 'thirties, German accent, lower and slower, dim and sullen'],
  treehorn: ['Jackie Treehorn', 'm', 'fifties, silky, unctuous, soothing lounge-lizard charm'],
  quintana: ['Jesus', 'm', 'thirties, Latino swagger, purring theatrical menace, rolls his words'],
  // supporting
  blond: ['Blond thug', 'm', 'thirties, gruff, dim enforcer, blunt and impatient'],
  woo: ['Woo', 'm', 'late twenties, cocky, sneering young enforcer, American accent'],
  smokey: ['Smokey', 'm', 'forties, soft-spoken, fragile, quavering pacifist'],
  marty: ['Marty', 'm', 'fifties, mild, hesitant, hopeful landlord and amateur dancer'],
  knox: ['Knox Harrington', 'm', 'thirties, British, snide, snickering art-world hanger-on'],
  dafino: ['Da Fino', 'm', 'forties, nasal, wheedling, fast-talking private eye'],
  chief: ['Police chief', 'm', 'fifties, hard-boiled, gravelly, contemptuous small-town cop'],
  tony: ['Tony', 'm', 'forties, raspy, jovial New York Italian-American chauffeur'],
  gary: ['Gary', 'm', 'fifties, laconic, world-weary bartender'],
  waitress: ['Waitress', 'f', 'forties, firm, patient diner waitress'],
  cop: ['Officer', 'm', 'twenties, earnest, by-the-book rookie'],
  cop2: ['Officer', 'm', 'fifties, dry, deadpan veteran cop'],
  lotcop: ['Officer', 'm', 'forties, sarcastic impound officer with a big laugh'],
  pilar: ['Pilar', 'f', 'fifties, warm, brisk housekeeper with a light Spanish accent'],
  neighbor: ['Neighbor', 'm', 'forties, apoplectic car owner, shouting in anguish'],
  cabbie: ['Cab driver', 'm', 'forties, deep, gruff, short-fused'],
  doctor: ['Doctor', 'm', 'fifties, bland, soothing bedside manner'],
  donnelly: ['Francis Donnelly', 'm', 'fifties, hushed, oily, unctuous funeral director'],
  chauffeur: ['Chauffeur', 'm', 'forties, rough and impatient'],
  larry: ['Larry', 'm', 'fifteen-year-old boy, sullen and nearly silent'],
  franziska: ['Franziska', 'f', 'twenties, German accent, airy and aloof'],
  // voices only
  salnicker: ['League office', 'm', 'sixties, fussy, officious league bureaucrat'],
  rolvaag: ['Duty officer', 'm', 'forties, flat police dispatcher'],
  tv: ['Television', 'm', 'generic older statesman on a small television, clipped and formal'],
  man: ['Man', 'm', 'ordinary middle-aged American man'],
  man2: ['Man', 'm', 'younger, lighter American man'],
  woman: ['Woman', 'f', 'ordinary middle-aged American woman'],
  woman2: ['Woman', 'f', 'younger, brighter American woman'],
};
export const ROLES = Object.fromEntries(Object.entries(R).map(([id, [name, sex, voice]]) => [id, { id, name, sex, voice }]));
export const VOICE_ONLY = new Set(['salnicker', 'rolvaag', 'tv']);

// Bodies. Costume variants map to the role that wears them. `WEAR` says what each looks like and where it is worn.
const W = {
  dude: ['dude', 'grey zip hoodie open over a white tee, plaid shorts, jelly sandals (chapters 3-4, 9-11, 19-21)'],
  dude_robe: ['dude', 'faded mauve bathrobe over a white tank top and shorts (chapter 1, and at home in chapter 5)'],
  dude_shades: ['dude', 'the default hoodie with sunglasses on'],
  dude_bath: ['dude', 'in the tub: bare shoulders, kept under the bubbles (chapter 12)'],
  dude_raglan: ['dude', 'tan raglan tee with brown sleeves, shorts (chapters 5-7)'],
  dude_jacket: ['dude', 'olive field jacket over a grey tee, shorts (chapters 2 and 8)'],
  dude_yellow: ['dude', 'mustard-yellow jacket, sunglasses (chapter 12)'],
  dude_cardigan: ['dude', 'the cream patterned Cowichan cardigan over a tee, shorts (chapters 14-18)'],
  dude_bowl: ['dude', 'white sleeveless jumpsuit (the Gutterballs dream)'],
  dude_stripe: ['dude', 'striped shirt (chapter 13)'],
  dude_ash: ['dude', 'pale yellow bowling shirt, dusted grey with ash (the cliff)'],
  dude_final: ['dude', 'pale yellow and brown bowling shirt (chapters 22-23, and in the dream flight)'],
  walter_camo: ['walter', 'dark field jacket (chapter 8)'],
  walter_suit: ['walter', 'brown suit, tie and amber glasses (chapter 15)'],
  lebowski_coat: ['lebowski', 'overcoat and hat (the limousine)'],
  lebowski_robe: ['lebowski', 'dark smoking jacket, open collar (chapters 5 and 21)'],
  bunny_dress: ['bunny', 'sundress and sun hat (chapters 18 and 21)'],
  maude_art: ['maude', 'paint-spattered work suit in the flying harness (chapter 10)'],
  maude_robe: ['maude', 'long olive robe (chapter 10)'],
  maude_day: ['maude', 'green coat over a dark dress (chapter 14)'],
  maude_valkyrie: ['maude', 'horned helmet and gold armour (the Gutterballs dream)'],
  maude_night: ['maude', 'striped tee and trousers (chapter 19)'],
  uli_pool: ['uli', 'swim trunks and an open shirt (the pool)'],
  uli_cable: ['uli', 'white repairman coveralls (the tape)'],
  uli_red: ['uli', 'red hooded bodysuit (the Gutterballs dream)'], kiefer_red: ['kiefer', 'red hooded bodysuit'], franz_red: ['franz', 'red hooded bodysuit'],
  quintana_jacket: ['quintana', 'purple windbreaker over the jumpsuit (chapter 6)'],
  quintana_blue: ['quintana', 'blue bowling outfit (chapter 22)'], liam_blue: ['man', 'matching blue bowling shirt (chapter 22)'],
  marty_dance: ['marty', 'loose modern-dance costume (chapter 15)'],
  // silent parts
  liam: ['man', "Liam O'Brien, Quintana's partner"], helga: ['woman2', "Uli's assistant on the tape"], digby: ['man', 'Arthur Digby Sellers'],
  clerk: ['woman2', 'supermarket cashier'], houseman: ['man2', 'manor servant'], helper: ['man2', "Maude's assistant in blue work clothes"], helper2: ['man', "Maude's other assistant"],
  bowler: ['man', 'league bowler'], bowler2: ['woman', 'league bowler'], bowler3: ['man2', 'league bowler'], bowler4: ['woman2', 'league bowler'],
  patron: ['man', 'ordinary Angeleno'], patron2: ['woman', 'ordinary Angeleno'], shoeman: ['man', 'moustached shoe-counter attendant in a beret (the dream)'],
  dancer: ['woman2', 'chorus dancer in white with a pin headdress'], dancer2: ['woman', 'chorus dancer in burgundy'],
  guest: ['man2', 'beach party guest'], guest2: ['woman2', 'beach party guest'], attendant: ['man', 'lane attendant'],
};
export const MODELS = {
  ...VOCAB.models,
  ...Object.fromEntries(Object.keys(R).filter(k => !VOICE_ONLY.has(k)).map(k => [k, k])),
  ...Object.fromEntries(Object.entries(W).map(([k, [r]]) => [k, r])),
};
export const WEAR = Object.fromEntries(Object.entries(W).map(([k, [, d]]) => [k, d]));
export const ANIMALS = ['dog', 'ferret'];
export const SILENT_NAMES = { liam: "Liam O'Brien", liam_blue: "Liam O'Brien", helga: 'Helga', digby: 'Arthur Digby Sellers', clerk: 'Cashier', shoeman: 'Attendant', dog: 'Pomeranian', ferret: 'Marmot' };

export const roleOf = id => (ROLES[id] ? id : MODELS[id] || null);
export const nameOf = id => ROLES[id]?.name || SILENT_NAMES[id] || ROLES[MODELS[id]]?.name || '';

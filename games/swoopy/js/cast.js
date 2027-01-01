// The locals. `top` is the height of the head in metres, `half` the half
// width of the body. `unlock` is lifetime swoops; `from` is the first district.

export const CAST = {
  tradie: {
    name: 'Dazza the Tradie', blurb: 'Smoko pie in hand. Never looks up.',
    unlock: 0, walk: [1.15, 1.4], flee: 3.2, top: 1.95, half: 0.34, weight: 3, drop: 'pie',
    lines: ['Me pie!', 'Oi! I’m on smoko!', 'Fair go, mate!', 'Not the sauce!', 'Strewth!', 'Get out of it!'],
  },
  jogger: {
    name: 'Bree the Jogger', blurb: 'Chasing a PB. Now chasing cover.',
    unlock: 0, walk: [2.3, 2.8], flee: 4.2, top: 1.85, half: 0.3, weight: 2.4, drop: 'bottle',
    lines: ['My splits!', 'This counts as cardio!', 'Zone five! Zone five!', 'I only came for a jog!', 'Nope nope nope!'],
  },
  hipster: {
    name: 'Jasper the Hipster', blurb: 'Oat flat white. Single origin panic.',
    unlock: 0, walk: [0.95, 1.2], flee: 2.8, top: 1.98, half: 0.3, weight: 2.6, drop: 'coffee',
    lines: ['My oat flat white!', 'That was single origin!', 'So aggressive, bro.', 'Not the man bun!', 'I’m literally vegan!'],
  },
  skater: {
    name: 'Kezza the Skater', blurb: 'Quick, low and loud. Worth double.',
    unlock: 20, walk: [3.0, 3.6], flee: 4.6, top: 1.85, half: 0.32, weight: 1.8, mult: 2, drop: 'cap', ride: 'skate',
    lines: ['Sick air, I guess!', 'Watch the deck!', 'Gnarly bird, dude!', 'Bail! Bail!'],
  },
  tubhead: {
    name: 'Nev in the Tub', blurb: 'Eyes drawn on an ice-cream tub. They do not work.',
    unlock: 50, walk: [0.9, 1.1], flee: 2.6, top: 2.05, half: 0.32, weight: 2.2, drop: 'tub',
    lines: ['The eyes were meant to work!', 'I drew them so carefully!', 'That was Neapolitan!', 'The internet lied!'],
  },
  tourist: {
    name: 'Chad the Tourist', blurb: 'Stops for selfies. Nobody warned him.',
    unlock: 100, walk: [0.9, 1.15], flee: 3.0, top: 1.95, half: 0.34, weight: 2.2, drop: 'phone', mult: 2,
    lines: ['Is this a kangaroo?!', 'G’day? G’DAY?!', 'Nobody mentioned birds!', 'My holiday snaps!'],
  },
  fixie: {
    name: 'Wren on a Fixie', blurb: 'No brakes, no helmet spikes. Triple points.',
    unlock: 160, walk: [3.8, 4.6], flee: 5.6, top: 1.95, half: 0.5, weight: 1.6, mult: 3, drop: 'flowers', ride: 'bike',
    lines: ['I have no brakes!', 'My heirloom tomatoes!', 'This bike is vintage!'],
  },
  mayor: {
    name: 'The Mayor', blurb: 'Out pressing the flesh. Five times the points.',
    unlock: 240, walk: [0.85, 1.0], flee: 2.6, top: 2.0, half: 0.38, weight: 0.9, mult: 5, drop: 'hat',
    lines: ['I funded that park!', 'No comment!', 'This will be in the minutes!', 'Think of the rates!'],
  },

  // Always about.
  postie: {
    name: 'The Postie', blurb: 'Half of them carry a rolled-up paper. Hit those from behind.',
    hazard: 'front', walk: [3.0, 3.8], flee: 4.8, top: 1.95, half: 0.5, drop: 'letters', ride: 'moto', poop: 300,
    lines: ['I’m just doing me rounds!', 'You mongrel!', 'Not again!', 'Return to sender!', 'Rack off!'],
    whack: ['Cop that!', 'Not today, mate!', 'Special delivery!'],
  },
  cyclist: {
    name: 'Lycra Larry', blurb: 'Cable ties on the helmet. Do not swoop. Do poop.',
    hazard: 'always', walk: [6.5, 8.5], flee: 9, top: 2.0, half: 0.55, ride: 'road', poop: 1000,
    lines: ['On your left!', 'Marginal gains!'],
    whack: ['Cable ties, baby!', 'Aerodynamic AND defensive!', 'Ha! Spikes!'],
  },
  grump: {
    name: 'Cranky Col', blurb: 'Walks his kelpie. Once swooped he may raise his brolly and turn about.',
    hazard: 'guard', walk: [0.8, 0.95], flee: 2.0, top: 1.9, half: 0.34, drop: 'hat', poop: 600,
    lines: ['In my day birds had manners!', 'Get off me lawn!', 'Bluey! Do something!'],
    whack: ['Gotcha, ya pest!', 'Have a bit of that!', 'Forty years I’ve waited!'],
  },
  shopper: {
    name: 'Shazza the Shopper', blurb: 'Full trolley, wobbly wheel.',
    from: 1, walk: [0.9, 1.15], flee: 2.4, top: 1.85, half: 0.45, weight: 2.6, drop: 'groceries',
    lines: ['Me avocados!', 'They were on special!', 'Not the good cheese!', 'Oh, my lamingtons!'],
  },
  ranger: {
    name: 'The Parking Ranger', blurb: 'Worth a fortune to a well-aimed dropping.',
    from: 1, rare: true, walk: [1.0, 1.2], flee: 2.8, top: 1.95, half: 0.32, mult: 2, drop: 'tickets', poop: 1500,
    lines: ['That’s an infringement!', 'I’m writing you up!', 'You’ll be hearing from council!'],
  },
  surfer: {
    name: 'Sandy the Surfer', blurb: 'Board under arm, heading for the point.',
    from: 2, walk: [1.1, 1.35], flee: 3.0, top: 1.95, half: 0.4, weight: 3, drop: 'thongs',
    lines: ['Agro, dude!', 'Bad vibes, bird!', 'I’m going back in!'],
  },
  lifeguard: {
    name: 'The Lifeguard', blurb: 'Scans the water. Forgets the sky.',
    from: 2, walk: [1.3, 1.6], flee: 3.4, top: 2.0, half: 0.32, weight: 2.2, mult: 2, drop: 'cap',
    lines: ['Swim between the flags!', 'I need rescuing!', 'Clear the beach!'],
  },
};

export const KINDS = Object.keys(CAST);
export const UNLOCKS = KINDS.filter(k => CAST[k].unlock !== undefined).sort((a, b) => CAST[a].unlock - CAST[b].unlock);
export const unlockedAt = total => UNLOCKS.filter(k => CAST[k].unlock <= total);
export const nextUnlock = total => UNLOCKS.find(k => CAST[k].unlock > total) ?? null;

export const DISTRICTS = [
  { name: 'Jacaranda Corner', sub: 'Spring morning outside the milk bar' },
  { name: 'FreshWay Shops', sub: 'Golden hour at the supermarket' },
  { name: 'Banksia Esplanade', sub: 'Sunset along the beach' },
];

// Cosmetic plumage. Rivals wear the brighter scarves so they read at a glance.
export const PLUMAGE = [
  { name: 'Classic Maggie', unlock: 0, body: 0x1b1d24, nape: 0xf4f1e8, scarf: 0xffc21a },
  { name: 'Wattle Gold', unlock: 60, body: 0x24201c, nape: 0xffe08a, scarf: 0x2fae5a },
  { name: 'Galah Pink', unlock: 160, body: 0x6d7380, nape: 0xff9fc0, scarf: 0xff5d8f },
  { name: 'Rosella Red', unlock: 260, body: 0xb3202a, nape: 0x3d6fe0, scarf: 0x3d6fe0 },
  { name: 'Lorikeet', unlock: 400, body: 0x1f8a4c, nape: 0x3557d6, scarf: 0xff7a1a },
  { name: 'Midnight', unlock: 600, body: 0x151a3a, nape: 0x8fe9ff, scarf: 0xb06cff },
];

export const RIVALS = [
  { name: 'Dive Hard', color: 0xff5a4f },
  { name: 'Swoop Dogg', color: 0x35c6ff },
  { name: 'Kevin Beakin', color: 0x7ee05a },
  { name: 'Wingsy Malone', color: 0xc77dff },
  { name: 'Pecky Blinders', color: 0xff9a2e },
  { name: 'Sir Swoopsalot', color: 0x2ee6c0 },
  { name: 'Peckham', color: 0xff6fcf },
];
export const SEAT_COLORS = [0xffc21a, 0xff5a4f, 0x35c6ff, 0x7ee05a, 0xc77dff, 0xff9a2e, 0x2ee6c0, 0xff6fcf];

export const QUIPS = {
  best: ['Stone the flamin’ crows!', 'You little ripper!', 'Deadset legend.', 'Too right, that’s a record.', 'Bloody magnificent.', 'Put that on the fridge.'],
  low: ['Yeah, nah.', 'Have another crack, mate.', 'Even the pigeons saw that.', 'Bit ordinary, that one.', 'She’ll be right next time.'],
  mid: ['Not bad for a Tuesday.', 'Getting amongst it.', 'The street knows your name now.', 'Solid arvo’s work.'],
  high: ['The council is holding a meeting.', 'Absolute menace. Well done.', 'They’ll name a warning sign after you.', 'Fair dinkum terrifying.'],
};

export const TIPS = [
  'Swoop the same person again for double, triple and more.',
  'Clip several heads in one swoop to multiply every hit.',
  'Tap again mid-swoop to pull up out of trouble.',
  'Postie waving a newspaper? Only swoop from behind.',
  'Spiky helmets can’t be swooped, but a dropping pays 1,000.',
  'Long chains fill the cassowary meter fastest.',
  'Pull up just short of a hazard for a close-shave bonus.',
  'Hit at the very bottom of the arc for a sweet-spot bonus.',
  'Try dropping one on your own cassowary. Just once.',
];

export const CAUSES = {
  postie: 'Whacked by a postie’s newspaper. Come at armed posties from behind.',
  cyclist: 'Spiked by Lycra Larry’s helmet. Stay high when the bell rings.',
  grump: 'Clobbered by Cranky Col’s brolly. Wait until he turns away.',
};

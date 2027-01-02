// Who is who. `v` names the voice; `look` dresses a body.
const OD = '#5f5a40', OD2 = '#55503a', FG = '#565c55', FG2 = '#4a4f4a', KH = '#7a6a48';
const gi = (o = {}) => ({ body: 'soldier', top: OD, legs: OD2, shoes: '#3a2c20', ...o });
const pow = (o = {}) => gi({ dirt: 0.6, ...o });
const ger = (o = {}) => ({ body: 'soldier3', top: FG, legs: FG2, shoes: '#151515', hat: 'stahl', wear: ['coat:' + FG, 'boots:#151515', 'rifle'], ...o });
const brit = (o = {}) => gi({ top: KH, legs: '#6e6042', ...o });
const man = (body, o = {}) => ({ body, ...o });
const fem = (body, o = {}) => ({ body, f: 1, ...o });
const kid = (body, o = {}) => ({ body, ...o });
const B = { body: 'casual', wig: 'suit', h: 1.9, w: 0.9 };
const young = (o = {}) => ({ ...B, top: OD, legs: OD2, shoes: '#1a1a1a', beard: '#4a3a2c', dirt: 0.5, gait: 'limp', bob: 1, ...o });
const grown = (o = {}) => ({ ...B, body: 'suit', wig: null, glasses: 1, ...o });
const robe = (o = {}) => ({ ...B, top: '#6a2a30', legs: '#8a98b0', shoes: '#c8a890', glasses: 1, wear: ['robe:#6a2a30'], ...o });
const KURT = { body: 'sweater', h: 1.9, w: 0.92, top: '#6a5a48', legs: '#3a3a40' };

const C = {};
const def = (id, name, look, v = id) => { C[id] = { id, name, look, v }; };

def('n', '', null, 'kurt');
def('kurt', 'The author', KURT);
def('kurt.y', 'The author', gi({ h: 1.9, w: 0.92, dirt: 0.6 }), 'kurt');
def('kurt.c', 'The author', man('shirt', { h: 1.9, w: 0.92 }), 'kurt');
def('ohare', "O'Hare", man('suit2', { h: 1.66, top: '#4a4038' }));
def('ohare.y', "O'Hare", pow({ h: 1.66 }), 'ohare');
def('muller', 'Gerhard Müller', man('oldman', { top: '#5a5048', hat: 'field', hatC: '#606060' }));
def('starr', 'Harrison Starr', man('suit2', { glasses: 1, top: '#2a2a30' }));
def('operator', 'Operator', fem('woman4'));
def('wife', 'His wife', fem('woman3', { top: '#6a7a8a' }));
def('kfather', 'His father', man('oldman', { stoop: 0.15 }));
def('nancy', 'Nancy', fem('woman', { top: '#3a4a5a', wear: ['skirt:#3a4a5a'] }));
def('prof', 'Professor', man('oldman', { glasses: 1, top: '#5a4a3a' }));
def('boss', 'The boss', man('suit2', { h: 1.85 }));
def('nanny', 'Nanny', kid('girl', { top: '#f2f2ee', legs: '#f2f2ee', shoes: '#111111', wear: ['skirt:#f2f2ee'] }));
def('allison', 'Allison', kid('girl', { h: 1.36, top: '#f4f0e8', legs: '#f4f0e8', shoes: '#111111', wear: ['skirt:#f4f0e8'] }));
def('mary', "Mary O'Hare", fem('woman2', { top: '#5a6a58', wear: ['skirt:#4a4a40'] }));
def('tommy', 'Englishman', brit({ h: 1.7, w: 0.88, dirt: 0.5, wear: ['bag'] }));
def('sam', 'Sam Lawrence', man('suit', { top: '#3a3a48' }));
def('sandy', 'Sandy', { body: 'dog', tint: '#e0c090', s: 0.9 });

def('billy', 'Billy', grown());
def('billy.y', 'Billy', young(), 'billy');
def('billy.gi', 'Billy', { ...B, top: OD, legs: OD2, shoes: '#3a2c20' }, 'billy');
def('billy.v', 'Billy', young({ wear: ['vest'] }), 'billy');
def('billy.t', 'Billy', young({ gait: 'walk', bob: 0, wear: ['toga', 'boots:#e8ecf4', 'muff'], shoes: '#d8dce4', shine: 0.8 }), 'billy');
def('billy.t2', 'Billy', young({ gait: 'walk', bob: 0, wear: ['toga', 'boots:#c4cad4'], shoes: '#c4cad4', shine: 0.8 }), 'billy');
def('billy.s', 'Billy', { ...B, body: 'shirt', wig: null, top: '#b8c4d0', legs: '#6a7080' }, 'billy');
def('billy.g', 'Billy', { ...B, body: 'shirt', wig: null, top: '#c8d8e8', legs: '#4a4a50', glasses: 1 }, 'billy');
def('billy.r', 'Billy', robe(), 'billy');
def('billy.p', 'Billy', { ...B, top: '#8a98b0', legs: '#8a98b0', shoes: '#c8b8c0' }, 'billy');
def('billy.z', 'Billy', { ...B, top: '#c8a040', legs: '#5a6a4a', shoes: '#6a4a30' }, 'billy');
def('billy.b', 'Billy', { ...B, top: '#a8c0d0', legs: '#a8c0d0', hat: 'bandage' }, 'billy');
def('billy.o', 'Billy', grown({ top: '#4a4a58', beard: '#d8d8d8', wear: ['beard:#d0d0cc'] }), 'billy');
def('billy.k', 'Billy', kid('boy', { h: 1.5, w: 0.9, top: '#a89878', legs: '#5a5040' }), 'billyk');
def('billy.kk', 'Little Billy', kid('boy', { h: 1.15, top: '#3a5a8a', legs: '#3a5a8a' }), 'billyk');
def('billy.gf', 'Billy', { critter: 'giraffe' }, 'billy');
def('billy.car', 'Billy', { critter: 'cadillac', ride: 1 }, 'billy');
def('billy.sled', 'Billy', { critter: 'toboggan', ride: 1 }, 'billy');
def('billy.flat', 'Billy', { critter: 'flatcar', ride: 1 }, 'billy');
def('billy.wag', 'Billy', { critter: 'wagon', ride: 1 }, 'billy');

def('valencia', 'Valencia', fem('woman3', { bulk: 1.6, w: 1.12, glasses: 1, top: '#8a4a6a', wear: ['skirt:#6a3a5a'] }));
def('valencia.car', 'Valencia', { critter: 'cadillac', ride: 1 }, 'valencia');
def('barbara', 'Barbara', fem('woman4', { top: '#7a5a3a', wear: ['skirt:#5a4a3a'] }));
def('robert', 'Robert', gi({ body: 'soldier', top: '#4a5236', legs: '#4a5236', hat: 'beret' }));
def('robert.t', 'Robert', man('shirt', { h: 1.78, top: '#7a8aa0', legs: '#7a8aa0' }), 'robert');
def('robert.k', 'Robert', kid('boy', { top: '#e8e8e0', legs: '#c8c8c0' }), 'kidboy');
def('mother', "Billy's mother", fem('woman', { top: '#6a5a6a', wear: ['skirt:#5a4a5a'] }));
def('mother.o', "Billy's mother", fem('woman', { top: '#c8c0c8', hair: '#ffffff', stoop: 0.2 }), 'oldmother');
def('father', "Billy's father", man('shirt', { top: '#e8e4dc', legs: '#4a4038', h: 1.84 }));
def('merble', 'Lionel Merble', man('oldman', { top: '#2a3040', legs: '#2a3040', glasses: 1, bulk: 0.6 }));

def('weary', 'Roland Weary', gi({ h: 1.7, w: 1.08, bulk: 1.0, hat: 'm1', scarf: '#8a2a24', wear: ['pack'] }));
def('weary.d', 'Roland Weary', gi({ h: 1.7, w: 1.08, bulk: 1.0, hat: 'm1', scarf: '#8a2a24', shoes: '#8a6a40', gait: 'limp' }), 'weary');
def('scout', 'Scout', gi({ h: 1.72, w: 0.92, hat: 'm1', wear: ['rifle'] }));
def('scout2', 'Scout', gi({ body: 'soldier3', h: 1.7, w: 0.92, hat: 'm1', wear: ['rifle'] }), 'scout2');
def('chaplain', 'Chaplain', gi({ hat: 'field' }));
def('umpire', 'Umpire', gi({ hat: 'm1', hatC: '#ffffff' }));
def('officer', 'Officer', man('officer', { top: '#5a5438', legs: '#5a5438' }));
def('nurse', 'Nurse', fem('nurse', { hat: 'nurse' }));
def('coach', 'Coach', man('shirt', { top: '#c8c8c0', legs: '#8a8a88', hat: 'field', hatC: '#c04040' }));
def('partyw', 'Woman at the party', fem('party'));
def('lion', 'Lions Club member', man('suit2', { glasses: 1, bulk: 0.5 }));

def('corporal', 'German corporal', ger({ h: 1.7, w: 0.92, hat: 'field', shoes: '#c8a040', shine: 0.6, wear: ['coat:' + FG, 'boots:#c8a040'] }));
def('gboy', 'German boy', kid('boy', { h: 1.62, top: FG, legs: FG2, hat: 'stahl', shoes: '#7a5a38' }));
def('gboy2', 'German boy', kid('boy', { h: 1.58, top: '#5a5a50', legs: FG2, hat: 'field' }), 'gboy');
def('gold', 'Old German', man('oldman', { top: FG, legs: FG2, hat: 'stahl', stoop: 0.2, wear: ['rifle'] }));
def('gold2', 'Old German', man('oldman', { top: '#5a5448', legs: FG2, hat: 'wool', stoop: 0.25, wear: ['rifle'] }), 'gold');
def('princess', 'Princess', { body: 'dog' });
def('rabbi', 'Chaplain', pow({ h: 1.76, wear: ['sling'] }));
def('patient', 'Patient', fem('woman4', { top: '#5a7a6a' }));
def('photog', 'War photographer', ger({ hat: 'field', wear: ['coat:' + FG] }));
def('major', 'Marine major', man('officer', { top: '#4a4a38', legs: '#4a4a38' }));
def('wildbob', 'Wild Bob', pow({ h: 1.84, hat: 'm1', stoop: 0.15, wear: ['coat:' + OD] }));
def('hobo', 'The hobo', man('overall', { top: OD, legs: OD2, shoes: '#3a2c20', beard: '#4a4038', dirt: 0.7 }));
def('guard', 'Guard', ger());
def('guard2', 'Guard', ger({ body: 'soldier', hat: 'field' }));
def('pow1', 'Prisoner', pow({ h: 1.76 }));
def('pow2', 'Prisoner', pow({ body: 'soldier3', h: 1.8, hat: 'wool' }));
def('pow3', 'Prisoner', pow({ h: 1.74, w: 0.95 }));
def('russian', 'Russian prisoner', man('overall', { top: '#5a5044', legs: '#4a443a', shoes: '#2a2420', hat: 'ushanka', dirt: 0.8, w: 0.9, rim: '#203018' }));

def('tralf', 'Tralfamadorian', { critter: 'tralf' });
def('guide', 'Zoo guide', { critter: 'tralf', s: 2.2 });
def('drunk', 'Wrong number', null, 'kurt');

def('derby', 'Edgar Derby', pow({ body: 'soldier3', h: 1.86, w: 1.05, bulk: 0.4, beard: '#6a645c' }));
def('lazzaro', 'Paul Lazzaro', pow({ body: 'sweater', h: 1.58, w: 0.9, hair: '#6a5040' }));
def('lazzaro.s', 'Paul Lazzaro', pow({ body: 'sweater', h: 1.58, w: 0.9, hair: '#6a5040', wear: ['sling'] }), 'lazzaro');
def('golfer', 'Golfer', man('shirt', { top: '#d8c070', legs: '#8a7a60', glasses: 1 }));
def('ranger', 'Ranger', man('shirt', { top: '#8a8068', legs: '#4a5a40', hat: 'ranger' }));
def('clerk1', 'One-armed corporal', ger({ hat: 'field', wear: ['sling'] }));
def('brit', 'Englishman', brit({ bulk: 0.5, w: 1.05 }));
def('brit2', 'Englishman', brit({ body: 'shirt', top: '#e8e4d8', bulk: 0.4 }));
def('brit3', 'Englishman', brit({ body: 'soldier3', bulk: 0.4 }), 'brit2');
def('cinder', 'Cinderella', man('shirt', { top: '#d8a0c0', legs: '#d8a0c0', wear: ['skirt:#d8a0c0'] }));
def('colonel', 'British colonel', brit({ body: 'oldman', shoes: '#3a2c20', hat: 'cap', hatC: '#c8b080' }));
def('fairy', 'Blue Fairy Godmother', man('sweater', { h: 1.92, bulk: 0.8, top: '#6a90d0', legs: '#6a90d0', hair: '#ff6030', wear: ['wings'] }));
def('fairy.k', 'Blue Fairy Godmother', brit({ body: 'sweater', h: 1.92, bulk: 0.8, hair: '#ff6030' }), 'fairy');
def('gmajor', 'German major', man('officer', { top: FG, legs: FG2 }));
def('loud', 'Loudspeaker', null, 'gmajor');
def('giraffe', 'Giraffe', { critter: 'giraffe' });
def('giraffe2', 'Giraffe', { critter: 'giraffe', s: 0.95 }, 'giraffe');
def('rosewater', 'Eliot Rosewater', man('shirt', { h: 1.95, w: 1.1, bulk: 1.2, top: '#8a8a98', legs: '#8a8a98' }));
def('god', 'Voice of God', null);
def('montana', 'Montana Wildhack', fem('party', { h: 1.7, top: '#c8a060', wear: ['locket'] }));
def('porter', 'Porter', man('officer', { skin: '#8a6048', top: '#2a3050', legs: '#2a3050' }));
def('oilman', 'Oil-burner man', man('overall', { top: '#3a4a6a', legs: '#3a4a6a', shoes: '#2a2018' }));
def('widow', 'Widowed mother', fem('woman2', { top: '#2a2a30', wear: ['skirt:#2a2a30'] }));
def('boy', 'Boy', kid('boy', { top: '#8a6a50', legs: '#4a4a50' }), 'kidboy');
def('cop', 'Policeman', man('officer', { top: '#1e2a48', legs: '#1e2a48' }));

def('arch', 'Old guard', man('oldman', { top: FG, legs: FG2, hat: 'field', glasses: 1, wear: ['rifle'] }));
def('dguard', 'Dresden guard', ger({ hat: 'field' }));
def('surgeon', 'Surgeon', man('suit2', { h: 1.84, top: '#2a2a2a', hat: 'fedora' }));
def('feb', 'The Febs', man('suit', { glasses: 1, top: '#5a3a3a' }));
def('feb2', 'The Febs', man('suit2', { glasses: 1, top: '#5a3a3a' }), 'feb');
def('feb3', 'The Febs', man('oldman', { glasses: 1, top: '#5a3a3a', legs: '#3a2a2a' }), 'feb');
def('feb4', 'The Febs', man('sweater', { glasses: 1, top: '#5a3a3a' }), 'feb');
def('skier', 'Ski instructor', man('sweater', { top: '#c03030', legs: '#202028', hat: 'skimask' }));
def('skier2', 'Ski instructor', man('sweater', { top: '#3050b0', legs: '#202028', hat: 'skimask' }), 'skier');
def('gluck', 'Werner Gluck', kid('boy', { h: 1.8, w: 0.92, top: FG, legs: FG2, hat: 'stahl', wear: ['rifle'] }));
def('cook', 'War widow', fem('woman', { top: '#3a3430', hat: 'lady', hatC: '#404040', wear: ['skirt:#3a3430'] }));
def('campbell', 'Howard W. Campbell Jr.', man('sweater', { top: '#2a50c0', legs: '#2a50c0', hat: 'cowboy', shoes: '#111111', wear: ['boots:#111111'] }));
def('trout', 'Kilgore Trout', man('beard', { top: '#5a5040', legs: '#3a3830', stoop: 0.1 }));
def('pgirl', 'Paper girl', kid('girl', { top: '#a04040', legs: '#3a4a6a', wear: ['bag'] }));
def('pboy', 'Paper boy', kid('boy', { top: '#4a7a50', legs: '#3a4a6a', wear: ['bag'] }));
def('maggie', 'Maggie White', fem('woman4', { top: '#c08090', wear: ['skirt:#c08090'] }));
def('spot', 'Spot', { body: 'beagle', s: 1.1 });
def('innkeeper', 'Innkeeper', man('oldman', { top: '#4a3a30', wear: ['apron'] }));
def('innwife', "Innkeeper's wife", fem('woman3', { top: '#5a5048', wear: ['apron', 'skirt:#4a4038'] }));
def('inngirl', 'Daughter', kid('girl', { h: 1.55, top: '#6a5a50', wear: ['apron', 'skirt:#5a4a40'] }), 'pgirl');
def('driver', 'Mercedes driver', man('suit2', { top: '#3a3a3a' }));
def('rumfoord', 'Professor Rumfoord', man('oldman', { h: 1.88, bulk: 0.7, top: '#7a2a2a', legs: '#7a2a2a', glasses: 1 }));
def('lily', 'Lily Rumfoord', fem('party', { top: '#e08030' }));
def('oldgas', 'Old man', man('oldman', { stoop: 0.3, top: '#5a5040' }));
def('doctor', 'Doctor', man('doctor'));
def('pramman', 'Old man', man('oldman', { stoop: 0.25, dirt: 0.6, hat: 'fedora' }));
def('obm', 'Obstetrician', man('suit', { h: 1.9, w: 0.9, glasses: 1 }));
def('obw', 'Obstetrician', fem('woman3', { top: '#6a6a70', wear: ['skirt:#5a5a60'], w: 0.92 }));
def('horse', 'Horse', { body: 'horse', s: 0.85 });
def('horse2', 'Horse', { body: 'horse', s: 0.82, tint: '#a08878' }, 'horse');
def('clerk', 'Bookstore clerk', man('casual', { h: 1.64, bulk: 0.8, top: '#8a8070', legs: '#3a3a3a' }));
def('clerk2', 'Bookstore clerk', man('casual', { h: 1.62, bulk: 0.8, top: '#70808a', legs: '#3a3a3a' }), 'clerk');
def('roman', 'Roman soldier', gi({ top: '#8a2a20', legs: '#6a4a30', hat: 'm1', hatC: '#e0c080' }));
def('roman2', 'Roman soldier', gi({ body: 'soldier3', top: '#8a2a20', legs: '#6a4a30', hat: 'm1', hatC: '#e0c080' }), 'roman');
def('carpenter', 'Carpenter', man('beard', { top: '#8a7458', legs: '#7a6448', wear: ['tunic:#8a7458'] }));
def('apprentice', 'Apprentice', kid('boy', { top: '#a08a68', legs: '#8a7458' }), 'kidboy');
def('mc', 'Host', man('suit', { top: '#3a3040' }));
def('critic', 'Critic', man('suit2', { glasses: 1, top: '#4a4030' }));
def('critic2', 'Critic', fem('woman', { glasses: 1, top: '#30303a' }));
def('critic3', 'Critic', man('beard', { top: '#3a3a30', legs: '#2a2a28' }));
def('steward', 'Steward', man('shirt', { top: '#f0f0f0', legs: '#2a3040' }));
def('maori', 'Māori soldier', brit({ body: 'soldier3', skin: '#9a6a4a', dirt: 0.5, bulk: 0.5 }));
def('gofficer', 'German officer', man('officer', { top: FG, legs: FG2 }));
def('bird', 'Bird', { body: 'sparrow', s: 2.2 });
def('salesman', 'Salesman', man('suit2', { top: '#5a5048', gait: 'limp' }), 'pow3');
def('redarmy', 'Soviet soldier', gi({ top: '#6a6444', legs: '#5a5438', hat: 'ushanka', wear: ['rifle', 'boots:#151515'] }));

def('judge', 'Staff judge advocate', null);
def('trader', 'Captive on Zircon-212', null);
def('corwin', 'Lance Corwin', null);

export const CAST = C;
export const base = id => id.split('.')[0];

// Background people.
const pick = (r, l) => l[Math.floor(r() * l.length)];
const SUITS = ['#3a3e48', '#4a4038', '#2e3440', '#5a5448', '#3e4a40'], DRESS = ['#7a4a5a', '#4a6a7a', '#8a7a50', '#5a7a5a', '#6a5a8a'];
export const CROWDS = {
  guest: r => r() < 0.3 ? CROWDS.guestf(r) : man(pick(r, ['suit', 'suit2', 'oldman']), { glasses: r() < 0.6 ? 1 : 0, h: 1.72 + r() * 0.14 }),
  guestf: r => fem(pick(r, ['woman', 'woman3', 'woman4', 'party']), { top: pick(r, DRESS) }),
  guest40: r => r() < 0.4 ? fem(pick(r, ['woman', 'woman2']), { top: pick(r, DRESS), wear: ['skirt:' + pick(r, SUITS)] }) : man(pick(r, ['suit', 'suit2', 'shirt'])),
  kidball: () => kid('boy', { top: '#e8e8e0', legs: '#c8c8c0' }),
  reporter: r => man(pick(r, ['shirt', 'suit2'])), reporterf: r => fem(pick(r, ['woman', 'woman2'])),
  patient: r => man('shirt', { top: '#8a98a8', legs: '#8a98a8', h: 1.75 + r() * 0.1 }),
  pow: r => pow({ body: pick(r, ['soldier', 'soldier3']), h: 1.7 + r() * 0.16, hat: pick(r, [null, 'wool', null, 'm1']), dirt: 0.4 + r() * 0.4 }),
  pow2: r => brit({ body: 'soldier3', dirt: 0.6, h: 1.72 + r() * 0.1 }),
  brit: r => brit({ body: pick(r, ['soldier', 'soldier3']), bulk: 0.3 }),
  gi: r => gi({ body: pick(r, ['soldier', 'soldier3']), hat: 'm1', h: 1.72 + r() * 0.14 }),
  civ40: r => r() < 0.55 ? fem(pick(r, ['woman', 'woman2', 'woman3']), { top: pick(r, SUITS.concat(['#6a4a4a', '#4a5a6a'])), wear: ['skirt:' + pick(r, SUITS)], hat: r() < 0.4 ? 'lady' : null })
    : man(pick(r, ['suit', 'suit2', 'oldman']), { hat: r() < 0.6 ? 'fedora' : null, h: 1.7 + r() * 0.14 }),
  civ: r => r() < 0.5 ? fem(pick(r, ['woman', 'woman2', 'woman3', 'woman4']), { top: pick(r, DRESS) }) : man(pick(r, ['suit', 'suit2', 'sweater', 'shirt', 'oldman'])),
  guard: r => ger({ body: pick(r, ['soldier', 'soldier3']) }),
  russian: r => man(pick(r, ['overall', 'sweater']), { top: '#5a5044', legs: '#4a443a', shoes: '#2a2420', hat: 'ushanka', dirt: 0.8, w: 0.9 }),
  redarmy: r => gi({ top: '#6a6444', legs: '#5a5438', hat: 'ushanka', wear: ['rifle'] }),
  worker: r => fem('woman3', { top: '#6a6a70', wear: ['apron'] }),
  clerk: r => man('casual', { h: 1.62, bulk: 0.8, top: pick(r, ['#8a8070', '#70808a']), legs: '#3a3a3a' }),
  paperboy: r => kid(r() < 0.85 ? 'boy' : 'girl', { top: pick(r, DRESS), legs: '#3a4a6a', wear: ['bag'], h: 1.3 + r() * 0.2 }),
};

// Which body each speaker wears, and what each carried thing looks like.
const BODY = {
  davy: 'davy', dad: 'dad', mom: 'mom', millie: 'millie', cox: 'cox', leo: 'leo', prof: 'prof', matar: 'matar', wash: 'wash', walt: 'walt', lionel: 'lionel',
  jp: 'jp', bob: 'bob', rob: 'rob', sue: 'sue', teach: 'teach', clerk: 'clerk', boss1: 'suit', boss2: 'clerkf', office: 'clerkf', office2: 'gent',
  thug: 'thug', thug2: 'thug', woman: 'lady', bruiser: 'thug', sleeper: 'walt', kelly: 'guard', guard: 'guard', shop: 'hustle', jeweler: 'clerk', waiter: 'gent',
  cab: 'hustle', landlord: 'clerk', pasquale: 'hustle', kevin: 'bully', tommy: 'man2', lester: 'bully', trish: 'girl2', black: 'boss', paul: 'man', guest: 'clerkf',
  mark: 'bully', sissy: 'girl', neighbor: 'lady', granddad: 'walt', secretary: 'boss', wynoah: 'boss', mrsw: 'lady', adams: 'gent', baker: 'suit', cop: 'cop',
  patel: 'doc', jones: 'gent', anderson: 'suit', patricia: 'lady', jane: 'girl2', bonnie: 'clerkf', barton: 'teach', customs: 'guard', theo: 'suit', desk: 'local',
  server: 'local2', tourist: 'man2', dock: 'local', gendarme: 'guard', pilot: 'pilot', captor: 'captor', captor2: 'captor', nurse: 'nurse', caller: 'lady',
  captain: 'captain', agent: 'agent', george: 'pilot', sherry: 'girl', crew: 'girl2',
};
const HOODS = [0x6a2a90, 0xc8601a, 0x2a8a3a, 0x8a2020, 0x2a4a90];
export const PEERS = [0x2a9ad0, 0xd04a7a, 0x50b060, 0xe0a020, 0x9060d0, 0xe06030];

export function lookOf(who) {
  who = who.split('#')[0];
  if (who === 'captor') return { body: 'captor', dye: HOODS[0] };
  if (who === 'captor2') return { body: 'captor', dye: HOODS[3] };
  const m = /^([ca])(\d)$/.exec(who);
  if (m) return m[1] === 'c' ? { body: 'captor', dye: HOODS[(+m[2] - 1) % 5] } : { body: 'agent' };
  return { body: BODY[who] || who };
}
export const peerLook = id => ({ body: id % 2 ? 'jumperF' : 'jumper', dye: PEERS[id % PEERS.length] });

// Davy dresses for the occasion.
export function davyBody(ch, set, title) {
  if (ch === 11 || title === 'Second entrance') return 'davySuit';
  if ((ch >= 13 && ch <= 18 && ['coast', 'terminal', 'tarmac', 'fort', 'heli', 'ship', 'hawaii'].includes(set)) || (ch === 20 && set === 'hawaii')) return 'davyLinen';
  return 'davy';
}
export function crowdFor(set) {
  if (['coast', 'terminal', 'fort'].includes(set)) return ['local', 'local2', 'man2', 'girl2', 'lady'];
  if (set === 'party' || set === 'campus') return ['girl', 'girl2', 'man', 'rob', 'bully'];
  if (set === 'chapel' || set === 'ship' || set === 'theater') return ['suit', 'lady', 'gent', 'clerkf', 'man2'];
  if (set === 'bank' || set === 'city') return ['suit', 'clerkf', 'man', 'boss'];
  return ['man', 'girl', 'man2', 'lady', 'clerkf', 'girl2'];
}

// model, label, scale, and whether it is only a place to search
const I = (m, label, s = 1.3, o = {}) => ({ m, label, s, ...o });
const SPOT = label => ({ m: null, label, spot: true });
export const ITEMS = {
  case: I('suitcase', 'suitcase', 1.1), books: I('bookStack', 'books', 1.6), medicine: I('medkit', 'first aid'), food: I('groceries', 'food'),
  files: I('paper', 'files', 1.6), desk: I('paper', 'desk', 1.6), drawer: I('parcel', 'drawer'), gloves: I('parcel', 'gloves'), light: I('torch', 'flashlight', 2), mask: I('blanket', 'ski mask', 0.8, { c: 0x303030 }),
  card: I('paper', 'birthday card', 1.6), blanket: I('blanket', 'blanket'), bag1: I('duffel', 'bag', 1.1), bag2: I('duffel', 'bag', 1.1), bag3: I('duffel', 'bag', 1.1), bag: I('bedroll', 'sleeping bag'),
  lumber: I('planksLoad', 'lumber', 1), shelf: I('bookcase2', 'shelf', 0.7, { big: true }), chair: I('chair', 'chair', 1, { big: true }),
  shelf1: I('bookcase2', 'bookshelf', 0.7, { big: true }), shelf2: I('bookcase2', 'bookshelf', 0.7, { big: true }), shelf3: I('bookcase2', 'bookshelf', 0.7, { big: true }),
  stash: I('duffel', 'money', 1.1), letter: I('paper', 'letter', 1.6), note: I('paper', 'note', 1.6), purse: I('purse', 'purse', 1.5), album: I('bookStack', 'album', 1.4), book: I('bookStack', 'book', 1.2),
  flowers: I('bouquet', 'flowers', 1.6), pages: I('paper', 'pages', 1.8), pans: I('pots', 'pans'), tapes: I('parcel', 'tapes'), cam: I('camera', 'camera', 1.5),
  f1: I('reel', 'microfilm', 3), f2: I('reel', 'microfilm', 3), f3: I('reel', 'microfilm', 3),
  p1: SPOT('painting'), p2: SPOT('painting'), p3: SPOT('painting'),
  t1: I('litter', 'litter', 1.8), t2: I('litter', 'litter', 1.8), t3: I('litter', 'litter', 1.8), t4: I('litter', 'litter', 1.8),
  d1: I('rockLoad', 'debris'), d2: I('rockLoad', 'debris'), d3: I('rockLoad', 'debris'),
  s1: I('rockLoad', 'stone', 1.4), s2: I('rockLoad', 'stone', 1.4), s3: I('rockLoad', 'stone', 1.4), s4: I('rockLoad', 'stone', 1.4),
  stove: I('woodstove', 'stove', 0.5, { big: true }), window: I('windowFrame', 'window', 1, { big: true }), gift: I('parcel', 'envelope', 1.4),
  dart: I('gadget', 'tracker', 2), tracker: I('gadget', 'tracker', 2), water: I('jug', 'water', 1.5), sign: I('signBoard', 'sign', 1),
  plans: I('blueprints', 'blueprints', 1.5), jackets: I('jackets', 'life jackets', 1.4), coffee: I('cups', 'coffee', 1.6), cash: I('parcel', 'envelope', 1.4),
  box1: I('box', 'box', 1.2), box2: I('box', 'box', 1.2), fern: I('houseplant', 'fern', 0.8, { big: true }), lei: I('lei', 'lei', 1.5),
};
export const itemOf = id => ITEMS[id] || I('parcel', id);

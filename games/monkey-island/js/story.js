// The Jinx of Gibber Isle: cast, props, conversations and every puzzle.
import { say, wait, walk, face, pose, fx, go, choose } from './engine.js';
import { ROOMS, GEO } from './world.js';
import { INSULTS, SECRETS } from './insults.js';
import * as S from './state.js';

export const TITLE = 'The Jinx of Gibber Isle';

export const CAST = {
  ned: { name: 'Ned', color: '#8fe8ff', voice: 210 },
  tully: { name: 'Gaffer Tully', color: '#ffd75e', voice: 120 },
  duchess: { name: 'Duchess', color: '#ffffff', voice: 900 },
  mags: { name: 'Mags', color: '#ff9e8a', voice: 190 },
  lorenzo: { name: 'Lorenzo', color: '#e2a8ff', voice: 165 },
  saffron: { name: 'Saffron Quell', color: '#ffb85e', voice: 240 },
  isolde: { name: 'Dame Isolde', color: '#ff8fa8', voice: 260 },
  figaro: { name: 'Abbot Figaro', color: '#a8c8ff', voice: 420 },
  gloam: { name: 'Captain Gloam', color: '#7dffc8', voice: 82 },
  custard: { name: 'Custard', color: '#c8ff9a', voice: 620 },
  tale: { name: '', color: '#f6e7c8', voice: 0 },
};

export const ITEMS = {
  lens: { name: 'magnifying glass', look: 'Standard issue at the Bureau of Tides. For inspecting very small print and very small crabs.' },
  mitt: { name: 'oven mitt', look: 'Quilted, fireproof, and seasoned with forty years of gravy. Nothing gets through this mitt.' },
  gauntlet: { name: 'frozen gauntlet', look: 'Captain Gloam\'s gauntlet. It\'s so cold my eyebrows ache. Somebody who likes spooky things would love this.' },
  cutlass: { name: 'cutlass', look: 'A genuine cutlass! I feel thirty percent more dangerous and seventy percent more likely to trip.' },
  favor: { name: 'Lorenzo\'s hat', look: 'Proof that I beat Lorenzo Pike in a duel. It smells of lilac and overconfidence.' },
  knot: { name: 'champion\'s rosette', look: 'Dame Isolde\'s rosette. By the Old Code, whoever wears it may challenge Captain Gloam.' },
  sardine: { name: 'sardine', look: 'A sardine. It has the resigned look of a fish that knows how this story ends.' },
  feather: { name: 'gull feather', look: 'Long, soft and outrageously ticklish. I giggled just picking it up.' },
  cake: { name: 'forty-pound fruitcake', look: 'Mags\'s fruitcake. Forty pounds if it\'s an ounce. I think one of the cherries is load-bearing.' },
  idol: { name: 'Grinning Idol', look: 'The Grinning Idol. Solid gold, forty pounds, and having a much better time than I am.' },
  lantern: { name: 'empty wisp lantern', look: 'A wisp lantern with no wisp in it. Saffron says it eats glowcaps.' },
  glowcap: { name: 'glowcap', look: 'A mushroom that glows a cold, ghostly blue. It hums faintly in a minor key.' },
  glowlantern: { name: 'glowcap lantern', look: 'It glows, but weakly. Saffron said it needs a good soak in focused moonlight.' },
  wisp: { name: 'wisp lantern', look: 'Blazing with cold moonlight. No ghost fog would dare stand in front of this.' },
  biscuit: { name: 'ship\'s biscuit', look: 'Hardtack, aged one hundred years. Technically a biscuit. Legally a cobblestone.' },
};

// ---------- script plumbing ----------
const N = (t, m) => say('ned', t, m);

export function context(s, mem = { seen: new Set(), n: 0 }) {
  const g = {
    s, mem,
    has: f => S.has(s, f),
    set: f => S.set(s, f),
    holds: i => S.inventory(s).includes(i),
    get room() { return ROOMS[s.room]; },
    cycle(key, list) { const k = 'c:' + key, i = mem[k] || 0; mem[k] = i + 1; return list[i % list.length]; },
    learn(i) { const fresh = !(s.backs & (1 << i)); s.jabs |= 1 << i; s.backs |= 1 << i; return fresh; },
  };
  return g;
}
// Grant a flag and show the item flying home.
function* gain(g, flag, item, from) { g.set(flag); yield fx('gain', { item, from }); }
function* travel(g, room, x, y, dir) {
  g.s.room = ROOMS.indexOf(room);
  yield go(room, x, y, dir);
  const first = ENTER[room];
  const i = ROOMS.indexOf(room);
  if (!(g.s.seen & (1 << i))) { g.s.seen |= 1 << i; if (first) yield* first(g); }
}

// A conversation. Each option: [id, text, body, condition?, keep?]
function* talk(g, who, options, bye = 'I\'d better get going.') {
  for (;;) {
    const live = (typeof options === 'function' ? options() : options).filter(o => o && (!o[3] || o[3]()));
    const menu = live.map(o => ({ id: o[0], text: typeof o[1] === 'function' ? o[1]() : o[1], seen: g.mem.seen.has(who + o[0]) }));
    menu.push({ id: 'bye', text: bye, bye: true });
    const id = yield choose(menu);
    const o = live.find(q => q[0] === id);
    if (!o) { yield N(bye); return; }
    g.mem.seen.add(who + o[0]);
    yield N(typeof o[1] === 'function' ? o[1]() : o[1]);
    const r = yield* o[2](g);
    if (r === 'end') return;
  }
}

function* fight(g, foe) {
  const res = yield { t: 'duel', foe };
  if (res !== 'won') g.s.losses = Math.min(999, g.s.losses + 1);
  return res === 'won';
}

// ---------- opening ----------
export function* intro(g) {
  const G = (t, m) => say('gloam', t, m), Tu = (t, m) => say('tully', t, m);
  yield fx('place', { who: 'ned', x: 250, y: 800, dir: 1 });
  yield fx('card', { title: 'Port Gibber', sub: 'The night of the Grinning Moon' });
  yield walk('ned', 560, 800);
  yield N('Port Gibber at last! Smell that salt air. Smell that destiny.', 'grin');
  yield N('Smell that... no, that one\'s just the bait.', 'sad');
  yield fx('thunder');
  yield Tu('Oh, barnacles. He\'s early.', 'shock');
  yield fx('appear', { who: 'gloam', x: 800, y: 790, dir: -1 });
  yield G('TREMBLE, MORTALS! It is I, Dread Captain Mordecai Gloam!', 'angry');
  yield N('Hello! Ned Fairweather. I\'ve just moved here.');
  yield G('I did not ask.', 'angry');
  yield G('A century ago this island LAUGHED at me. Tonight, at the stroke of midnight, I take the Grinning Idol...');
  yield G('...and every tongue on Gibber Isle goes silent FOREVER!', 'grin');
  yield Tu('You can\'t get into the temple, Gloam. It\'s warded against the dead.');
  yield G('Wards crumble at midnight, old man. Everything crumbles. Look at you.', 'smug');
  yield G('By the Old Code, any champion may try to stop me with blade and insult. So!');
  yield fx('toss', { item: 'gauntlet', from: 'gloam', x: 616, y: 606 });
  g.set('intro');
  yield fx('freeze', { x: 616, y: 620 });
  yield G('I throw down the gauntlet! Who dares pick it up?');
  yield wait(0.5);
  yield G('...Anyone? I only brought the one.', 'sad');
  yield N('I\'ll—');
  yield G('Splendid! No take-backs! My ship awaits beyond the fog!', 'grin');
  yield fx('vanish', { who: 'gloam' });
  yield N('I was going to say "I\'ll hold your coat."', 'shock');
  yield* briefing(g, true);
}

function* briefing(g, first) {
  const Tu = (t, m) => say('tully', t, m);
  if (first) {
    yield walk('ned', 800, 790);
    yield Tu('Well, lad. You\'ve volunteered. Bravest or daftest thing I ever saw.');
    yield N('Is there a form for un-volunteering? I used to work with forms.');
  }
  yield Tu('Three things you need to beat Gloam before midnight.');
  yield fx('goal', { n: 0 });
  yield Tu('One: the champion\'s rosette. Dame Isolde keeps it, up on Widow\'s Point. You\'ll have to out-talk her with a sword.');
  yield fx('goal', { n: 1 });
  yield Tu('Two: the Grinning Idol, from the temple in the jungle. Old lore says it keeps a living soul safe aboard a ghost ship.');
  yield fx('goal', { n: 2 });
  yield Tu('Three: a light to steer my rowboat through that ghost fog. Ask Saffron Quell at the curio shop.');
  if (first) {
    yield N('Rosette, idol, light. And if I fail?');
    yield Tu('Eternal silence.');
    yield say('duchess', 'WAAARK!');
    yield Tu('Which has its upside.', 'smug');
    yield fx('goals');
  }
}

const ENTER = {
  *tavern() { yield N('The Tipsy Tamarin. Warm, loud, and sticky in ways I choose not to investigate.'); },
  *shop(g) { yield say('saffron', 'Enter freely, Ned Fairweather. I foresaw your coming.', 'smug'); yield N('You did?', 'shock'); yield say('saffron', 'There\'s a bell on the door.'); g.set('metSaffron'); },
  *point() { yield N('Widow\'s Point. What a view. What a long, long way down.'); },
  *temple() { yield fx('reveal', { x: 900 }); yield N('That is a very large monkey.', 'shock'); yield say('figaro', 'Ape. He prefers "ape."'); },
};

// ---------- conversations ----------
function* talkTully(g) {
  const Tu = (t, m) => say('tully', t, m);
  if (ready(g)) { yield Tu('Rosette, idol and a light! Off you go, champion. The boat\'s right there.', 'grin'); }
  else yield Tu(g.cycle('tu', ['What\'s on your mind, lad?', 'Still breathing? Good start.', 'Back again, eh?']));
  yield* talk(g, 'tully', [
    ['who', 'Who exactly is Captain Gloam?', function* () {
      yield Tu('Sorest loser on the seven seas. A hundred years back he fought the duel of his life up on the Point.');
      yield Tu('Ten thousand monkeys laughed at his opening line. He forgot the rest, backed off the cliff, and sank like a safe.');
      yield N('Couldn\'t he swim?');
      yield Tu('Swore he could. Wore awful puffy sleeves for a man who could.', 'smug');
    }],
    ['need', 'What do I need again?', function* () { yield* briefing(g, false); }],
    ['sword', 'How does insult sword fighting work?', function* () {
      yield Tu('You insult, they comeback. A sharp answer beats a sharp blade every time.');
      yield Tu('Listen when they insult you. Then fling that same insult at someone else and learn the answer.');
      yield N('So I get better by being insulted?');
      yield Tu('It\'s the one resource pirates never run out of.', 'grin');
      yield N('I did read a few in "Piracy for Curates."');
    }, () => !g.has('isolde')],
    ['gull', 'What\'s with the seagull?', function* () {
      yield Tu('That\'s Duchess. She runs this dock. I just hold the hat.');
      yield Tu('She\'d sell her own mother for a sardine. Has done, twice.');
      if (!g.has('feather')) yield Tu('Molting season, too. One good flap and there go the tail feathers.');
    }],
    ['gaunt', 'How do I pick up that gauntlet?', function* () {
      yield Tu('Not bare-handed. Ghost-frost takes fingers clean off.');
      yield Tu('You want something thick on your hand. The sort of thing a cook wears.');
    }, () => !g.has('gauntlet')],
    ['temple', 'Tell me about the temple.', function* () {
      yield Tu('Big stone head in the jungle. The old writing by the door tells how to open it, but it\'s worn terrible small.');
      yield Tu('And the abbot in there is a terrible grouch. Never heard him so much as chuckle.');
    }, () => !g.has('gate')],
  ], 'See you around, Gaffer.');
}

function* talkMags(g) {
  const M = (t, m) => say('mags', t, m);
  if (!g.has('metMags')) { g.set('metMags'); yield M('Welcome to the Tipsy Tamarin, love! I\'m Mags. First drink\'s free, second one costs double.', 'grin'); yield N('That averages out to a normal price.'); yield M('Ooh, he can count. Don\'t tell the others.'); }
  else yield M(g.cycle('mags', ['What\'ll it be, love?', 'Pull up a stool, pet.']));
  yield* talk(g, 'mags', [
    ['cake', 'Tell me about that fruitcake.', function* () {
      yield M('Me mum\'s recipe. Forty pounds, same as a cannonball. We use the old ones for ballast.');
      yield N('Is it... edible?');
      yield M('It\'s food, love. Nobody said anything about edible.');
      yield* takeCake(g);
    }, () => !g.has('cake')],
    ['lor', 'Who\'s the fellow in the enormous hat?', function* () {
      yield M('Lorenzo Pike. Fancies himself the second-best blade on the island.');
      yield M('Beat him and Dame Isolde might give you the time of day.');
      yield M('Between us, any mention of manatees leaves him speechless. Or his haircut. Or what sloshes about in that skull.');
    }, () => !g.has('lorenzo')],
    ['gloam', 'Is that Gloam in the painting?', function* () {
      yield M('Aye. Hung there since before me gran. Customers throw darts at him for luck.');
      yield N('What are those orange things on his arms?');
      yield M('Painter swore they were "naval epaulettes." Squeaky ones.', 'smug');
    }],
    ['mitt', 'May I borrow your oven mitt?', function* () { yield M('Take it! I\'ve hands like boiled ham.'); yield* gain(g, 'mitt', 'mitt', 'mitt'); }, () => !g.has('mitt')],
    ['drink', 'What do you recommend?', function* () {
      yield M('The house grog. It strips varnish, cures gout and removes unwanted pirates.');
      yield N('I\'ll have water.'); yield M('Brave man. Nobody\'s tried the water in years.', 'grin');
    }],
  ], 'Thanks, Mags.');
}
function* takeCake(g) {
  yield say('mags', 'Go on, take the thing. It\'s been holding up the bar since spring.');
  yield pose('ned', 'reach', 0.4);
  yield* gain(g, 'cake', 'cake', 'cake');
  yield fx('thud');
  yield N('Oof. My spine just filed a complaint.', 'hurt');
}

function* talkLorenzo(g) {
  const L = (t, m) => say('lorenzo', t, m);
  if (!g.has('metLorenzo')) {
    g.set('metLorenzo');
    yield L('Stand aside, peasant. You are blocking my light.', 'smug');
    yield N('Which light?'); yield L('All of it. I require all of it.');
  } else yield L(g.has('lorenzo') ? 'Have you come to gloat? Be brief. I am marinating in sorrow.' : 'You again. How exhausting.', g.has('lorenzo') ? 'sad' : 'smug');
  yield* talk(g, 'lorenzo', [
    ['who', 'Who are you, exactly?', function* () {
      yield L('Lorenzo Pike! Poet, lover, and the finest sword in this tavern.');
      yield say('mags', 'Only sword in this tavern.');
      yield L('The finest, as I said.', 'smug');
    }],
    ['duel', () => g.has('lorenzo') ? 'Care for a little more practice?' : 'I challenge you to a duel!', function* () {
      if (!g.has('cutlass')) {
        yield L('A duel? With what, your elbows?', 'grin'); yield pose('lorenzo', 'laugh', 0.9);
        yield L('Come back with a cutlass. Saffron Quell has one gathering dust.');
        g.set('askedSword');
        return;
      }
      if (!g.has('lorenzo')) { yield L('Ha! Prepare to be humiliated in iambic pentameter!', 'grin'); yield* lesson(g); }
      else yield L('A rematch. This time I shall be trying. I was not trying before.');
      const won = yield* fight(g, 'lorenzo');
      if (g.has('lorenzo')) { yield won ? L('Even in practice, I am persecuted.', 'sad') : L('Observe! I remain magnificent.', 'grin'); return 'end'; }
      if (won) yield* lorenzoLoses(g);
      else {
        yield L('Let that be a lesson. Several lessons. I lost count.', 'smug');
        yield N(g.cycle('lostL', ['I learned a thing or two. Mostly how the floor tastes.', 'Best two out of three? After I sit down?']), 'hurt');
      }
      return 'end';
    }],
    ['hat', 'That really is a tremendous hat.', function* () { yield L('It is imported. The feather alone has seen more of the world than you.', 'smug'); }, () => !g.has('lorenzo')],
    ['tip', 'Any advice on beating Dame Isolde?', function* () {
      yield L('She never repeats a common insult. She dresses them up in silk.');
      yield L('But the answers, my drab friend, are the same ones. Listen for the meaning beneath the lace.');
      yield L('Also the training dummy up there wears a rather good one pinned to its chest.');
    }, () => g.has('lorenzo') && !g.has('isolde')],
  ], 'I\'ll leave you to your light.');
}

// Ned's starting repertoire.
export const STARTER = [0, 1, 2, 10];
function* lesson(g) {
  if (STARTER.every(i => g.s.jabs & (1 << i))) return;
  STARTER.forEach(i => g.learn(i));
  yield N('Right. Chapter One of "Piracy for Curates." Don\'t fail me now.');
  yield fx('learned', { text: 'Ned recalls four insults from his pirate novels' });
}

function* tradeGauntlet(g) {
  const Q = (t, m) => say('saffron', t, m);
  yield pose('ned', 'give', 0.5);
  yield Q('Gloam\'s own gauntlet! Still frosty! I can hex half the Admiralty with this.', 'grin');
  yield N('Please don\'t. Some of my friends work there.');
  yield Q('A third of the Admiralty, then. The sword is yours.');
  yield* gain(g, 'cutlass', 'cutlass', 'sword');
  yield fx('deed', { n: 0 });
  yield N('I own a sword. I am a person who owns a sword!', 'grin');
}
function* giveLantern(g) {
  const Q = (t, m) => say('saffron', t, m);
  yield Q('Ghost fog swallows honest light. You need a wisp lantern.');
  yield* gain(g, 'lantern', 'lantern', 'saffron');
  yield N('It\'s empty.');
  yield Q('It\'s artisanal. Put a glowcap inside. They sprout by the temple roots.');
  yield Q('Then wake it in focused moonlight. There\'s an old moon-glass up on Widow\'s Point, if the crank still turns.');
}

function* talkSaffron(g) {
  const Q = (t, m) => say('saffron', t, m);
  g.set('metSaffron');
  yield Q(g.cycle('q', ['Seek you wisdom, love, or revenge?', 'The spirits are restless. So is my landlord.', 'Ask, and the mists shall answer. For a fee.']));
  yield* talk(g, 'saffron', [
    ['trade', 'I brought you something a ghost touched.', function* () { yield* tradeGauntlet(g); }, () => g.holds('gauntlet')],
    ['sword', 'How much for the cutlass?', function* () {
      g.set('askedSword');
      yield Q('For that blade? No coin. I take only curiosities.');
      yield Q('Bring me something a ghost has handled. Fresh. Tonight, ideally.');
      yield N('Gloam did drop his gauntlet on the docks.');
      yield Q('Did he now.', 'grin');
    }, () => !g.has('cutlass') && !g.holds('gauntlet')],
    ['fog', 'How do I get through the ghost fog?', function* () { yield* giveLantern(g); }, () => !g.has('lantern')],
    ['fog2', 'How do I finish this lantern?', function* () {
      if (!g.has('filled')) yield Q('A glowcap goes inside. Look among the roots near the temple.');
      yield Q('Then set it in the cradle beneath the moon-glass on Widow\'s Point. Turn the glass to face the moon first.');
    }, () => g.has('lantern') && !g.has('wisp')],
    ['idol', 'Why would the idol protect me on a ghost ship?', function* () {
      yield Q('That is the legend. "Bear the Grinning One aboard, and no shade may harm thee."');
      yield N('Who wrote that legend?');
      yield Q('It arrived last week. In the post. Signed "A. Nonymous Gloam."');
      yield N('That seems fine.');
      yield Q('The older verse is shorter: laugh last, and hold the idol up high.');
    }, () => !g.has('boarded')],
    ['gloam', 'Did Gloam ever shop here?', function* () {
      yield Q('My great-grandmother sold him beard tonic by the barrel. "For fullness," he said. "For adherence."');
      yield N('Adherence?'); yield Q('I never ask what a customer glues to himself.', 'smug');
    }],
    ['future', 'Can you tell my future?', function* () {
      yield fx('orb');
      const lines = !g.has('cutlass') ? 'I see you holding something sharp. Try to hold the blunt end.'
        : !g.has('idol') ? 'I see a great stone face. I see... fruitcake? That can\'t be right.'
          : !g.has('wisp') ? 'I see moonlight through glass, and you in a very small boat.' : 'I see a ghost in tears, and a monkey wearing your hat.';
      yield Q(lines);
      if (g.has('wisp') && g.has('idol') && g.has('cutlass')) { yield N('I don\'t own a hat.'); yield Q('Exactly.', 'smug'); }
      else yield N('Cryptic. I respect that.');
    }],
  ], 'Goodbye, Madame Quell.');
}

function* talkIsolde(g) {
  const I = (t, m) => say('isolde', t, m);
  if (!g.has('metIsolde')) {
    g.set('metIsolde');
    yield I('You climb loudly.'); yield N('Ned Fairweather. I\'m here about the champion\'s rosette.');
    yield I('Of course you are. Everyone wants the rosette. No one wants the footwork.');
  } else yield I(g.has('isolde') ? 'Champion.' : 'Have you improved, or merely returned?');
  yield* talk(g, 'isolde', [
    ['duel', 'I\'ve come to duel you for the rosette.', function* () {
      if (!g.has('cutlass')) { yield I('With no sword? Bold. Fatal, but bold.'); yield N('Where would I find one?'); yield I('Quell sells them. Or trades. I try not to listen.'); g.set('askedSword'); return; }
      if (!g.has('lorenzo')) { yield I('I do not duel strangers. Beat someone first.'); yield I('Lorenzo Pike haunts the tavern. He is loud, vain and approximately adequate.'); return; }
      yield* challengeIsolde(g);
      return 'end';
    }, () => !g.has('isolde')],
    ['again', 'Would you spar with me once more?', function* () {
      const won = yield* fight(g, 'isolde');
      yield won ? I('Twice. How irritating. Well done.', 'grin') : I('Fame has made you slow.');
      return 'end';
    }, () => g.has('isolde')],
    ['how', 'How do I get good at this?', function* () {
      yield I('Collect insults the way misers collect coin. Each one you suffer is one you may spend.');
      yield I('When Lorenzo answers you, remember the answer. It is worth more than the point.');
      if (!g.has('lesson2')) yield I('My students pin their best lines to that dummy. Read them.');
      if (!g.has('lesson1')) yield I('And Mags chalks a new disgrace on her board every week.');
    }, () => !g.has('isolde')],
    ['glass', 'What\'s the giant lens for?', function* () {
      yield I('The moon-glass. Smugglers used it to light false beacons.');
      yield I('Turn the crank toward the moon and it gathers enough light to wake the dead. Or to read very small print.');
    }, () => !g.has('wisp')],
    ['gloam', 'Can Gloam actually be beaten?', function* () {
      yield I('Not with tavern wit. He has heard every common insult twice.');
      yield I('Strike at what he hides. A vain man keeps his shames close, usually under lock and in writing.');
    }],
  ], 'I\'ll stop bothering you.');
}
function* challengeIsolde(g) {
  const I = (t, m) => say('isolde', t, m);
  yield pose('ned', 'give', 0.4);
  yield I('Lorenzo\'s hat. So the peacock has been plucked.', 'smug');
  yield I('Know this: I will not trade fishwife\'s jibes. But every insult, however dressed, has its plain answer.');
  yield* lesson(g);
  if (yield* fight(g, 'isolde')) {
    yield I('...Touché.', 'shock');
    yield I('In eleven years no one has made me reach for a word. Well fought, Champion.', 'grin');
    yield* gain(g, 'isolde', 'knot', 'isolde');
    yield fx('deed', { n: 2 });
    yield I('Keep your head when Gloam roars. And give that hat back to Lorenzo before he weeps into the soup.');
    yield N('I\'ll post it to him.');
  } else {
    yield I('Again, when your tongue has caught up with your courage.');
    yield N('She makes even losing sound expensive.', 'hurt');
  }
}

function* talkFigaro(g) {
  const F = (t, m) => say('figaro', t, m);
  if (!g.has('metFigaro')) { g.set('metFigaro'); yield F('Halt, pilgrim. I am Abbot Figaro, Keeper of the Grin.'); yield N('You\'re a monkey in a fez.'); yield F('And you are a clerk in a waistcoat. We all have our burdens.', 'smug'); }
  else yield F(g.has('idol') ? 'The idol suits you. Wipe your feet.' : 'The Abbot grants you another audience.');
  yield* talk(g, 'figaro', [
    ['open', 'How do I open the temple?', function* () {
      yield F('The rite is carved upon the sacred stone. In the sacred small print.');
      yield N('Can\'t you just tell me?');
      yield F('I could. But I have taken a vow of being unhelpful before lunch.');
    }, () => !g.has('gate') && !g.has('read')],
    ['laugh', 'The stone says the Keeper has to laugh.', function* () {
      yield F('Then the stone is a gossip.', 'angry');
      yield F('I have not laughed since the Great Coconut Shortage. I am impervious to mirth.');
      yield F('Entirely impervious. Except, in the strictest confidence, about the ribs.');
    }, () => g.has('read') && !g.has('gate')],
    ['joke', 'Want to hear a joke?', function* () {
      const j = g.cycle('joke', [0, 1, 2]);
      g.set('joked');
      if (j === 0) { yield N('Why did the pirate buy so many hooks?'); yield F('Enlighten me.'); yield N('He... wanted to get a hand? Second hand?', 'grin'); yield F('I have heard barnacles with better timing.'); }
      if (j === 1) { yield N('What\'s a ghost\'s favorite fruit?'); yield F('If you say "boo-berries" I will have you removed.'); yield N('...Bananas?'); yield F('Worse. Somehow worse.'); }
      if (j === 2) { yield N('Knock knock.'); yield F('No.'); }
    }, () => !g.has('gate')],
    ['idol', 'Can I take the idol?', function* () {
      yield F('You may lift it. Whether the Grin lets go is between you and the Grin.');
      yield F('The hand that holds it is particular about weight.');
    }, () => g.has('gate') && !g.has('idol')],
    ['why', 'Gloam is coming for the idol at midnight!', function* () {
      yield F('Gloam. Yes. We heckled him once. A golden age for heckling.', 'grin');
      yield F('He travels with a dreadful parrot that knows all his secrets. And he writes everything down. Everything.');
    }],
    ['cake', 'What do you know about fruitcake?', function* () { yield F('That it is the only offering the jungle itself refuses to digest.'); }, () => g.holds('cake')],
  ], 'Farewell, Abbot.');
}

function* tickle(g) {
  const F = (t, m) => say('figaro', t, m);
  yield F('What is that? Put that away. That is not a sacred instrument.', 'shock');
  yield pose('ned', 'reach', 0.5);
  yield fx('tickle');
  yield F('Pfff. No. I refuse. I— hnnngh—', 'angry');
  yield pose('figaro', 'laugh', 0.1);
  yield fx('laugh');
  yield F('AHAHAHA! Sacrilege! SACRILEGE! Ahahahaha!', 'laugh');
  g.set('gate');
  yield fx('gate');
  yield fx('deed', { n: 3 });
  yield F('You will speak of this to no one. I am keeping the feather.');
}

function* swapIdol(g) {
  yield N('Easy now. One priceless idol out, one inedible cake in...');
  yield pose('ned', 'reach', 0.8);
  yield* gain(g, 'idol', 'idol', 'idol');
  yield fx('deed', { n: 4 });
  yield wait(0.4);
  yield N('It worked!');
  yield say('figaro', 'The ancients foretold that one day the Grin would accept a substitute.');
  yield say('figaro', 'They did not foretell raisins.', 'sad');
}

const ready = g => g.has('isolde') && g.has('idol') && g.has('wisp');

function* sail(g) {
  if (!g.has('wisp')) {
    yield N(g.has('filled') ? 'This glow wouldn\'t get me ten feet into that fog.' : 'Row into a haunted fog in the dark? I\'d be lost before I found the oars.');
    if (!g.has('lantern')) yield say('tully', 'See Saffron about a proper light first, lad.');
    return;
  }
  if (!ready(g)) {
    yield say('tully', !g.has('isolde') ? 'Hold on. Without the champion\'s rosette he\'s no cause to even draw on you.' : 'Not without the idol, lad! You\'d last a minute aboard that ship.');
    return;
  }
  yield say('tully', 'This is it, then. Give him what for, Champion.');
  yield N('If I\'m not back by morning, cancel my library subscription.');
  yield fx('sail');
  g.set('boarded');
  yield* travel(g, 'ship', 250, 810, 1);
  yield* boarding(g);
}

function* boarding(g) {
  const G = (t, m) => say('gloam', t, m);
  yield fx('card', { title: 'The Sore Loser', sub: 'Somewhere beyond the fog' });
  yield walk('ned', 520, 820);
  yield G('Welcome aboard! Mind the deck. It\'s mostly memory.');
  yield N('I bear the champion\'s rosette and the Grinning Idol. The legend says you can\'t harm me!');
  yield G('Ah yes, the legend. Did you enjoy it? I slaved over the wording.', 'smug');
  yield fx('snatch', { x: 1370, y: 580 });
  yield G('Only living hands can lift the idol from its temple. So I waited for a pair. Thank you, errand boy!', 'grin');
  yield pose('gloam', 'laugh', 1);
  yield N('I\'d like that back, please. I traded a very heavy cake for it.', 'angry');
  yield G('Then win it back! You have your little rosette. Challenge me when you\'re ready to weep.');
  g.set('metGloam');
  yield N('He knows every ordinary insult. I need something personal.');
}

function* secret(g, flag, i) {
  g.set(flag);
  yield fx('secret', { n: S.count(S.secrets(g.s)), text: SECRETS[i].jab });
}

function* talkGloam(g) {
  const G = (t, m) => say('gloam', t, m);
  if (g.has('beaten')) {
    yield G('Get on with it, then. Gloat. Everyone gloats.', 'sad');
    if (g.holds('idol') && (yield choose([{ id: 'end', text: 'Hold the Grinning Idol up high.' }, { id: 'bye', text: 'In a moment.', bye: true }])) === 'end') yield* finale(g);
    return;
  }
  yield G(g.cycle('gl', ['Have you come to be destroyed, or merely to loiter?', 'Speak, errand boy.']));
  yield* talk(g, 'gloam', [
    ['duel', 'Captain Gloam, I challenge you!', function* () { yield* challengeGloam(g); return 'end'; }],
    ['why', 'Why do all this?', function* () {
      yield G('Because they LAUGHED. One loose board, one tiny squeak from my coat, and ten thousand monkeys laughed.', 'angry');
      yield N('Your coat squeaked?'); yield G('The BOARD squeaked. Strike that from the record.', 'shock');
    }],
    ['ship', 'What\'s with all the junk on your deck?', function* () {
      yield G('That is not junk. That is my log, my provisions, my beloved Custard and my extremely private chest.');
      yield G('Touch nothing. Especially the chest. And do not feed the parrot. He talks.');
    }],
    ['please', 'Could you just give the idol back?', function* () { yield G('No.'); yield N('Worth a try.'); }],
  ], 'I\'ll be looking around, then.');
}
function* challengeGloam(g) {
  const G = (t, m) => say('gloam', t, m);
  const n = S.count(S.secrets(g.s));
  if (n < 3) {
    if (!g.has('snubbed')) {
      g.set('snubbed');
      yield fx('clash');
      yield N(INSULTS[1].jab, 'angry');
      yield G('Your mother writes to me weekly. She asks when you\'ll get a real job.', 'smug');
      yield fx('ouch');
      yield N('That one actually hurt.', 'hurt');
    }
    yield N(n === 0 ? 'Common insults bounce right off him. There must be dirt on him somewhere aboard.' : `I've got ${n === 1 ? 'one sore spot' : 'two sore spots'}. I need ${n === 1 ? 'more' : 'one more'} to finish him.`);
    return;
  }
  yield G('At last! Let history record my triumph!', 'grin');
  if (yield* fight(g, 'gloam')) {
    g.set('beaten');
    yield fx('defeat');
    yield G('No! No no no! A thousand years of brooding, undone by a CLERK!', 'hurt');
    yield N('Former clerk.', 'smug');
    yield G('This is highly irregular!');
  } else {
    yield G('HA! The terror returns! I feel tremendous!', 'grin');
    yield N('I know his secrets. I just have to stop nibbling at the bait.', 'hurt');
  }
}

function* finale(g) {
  const G = (t, m) => say('gloam', t, m);
  yield N('Laugh last, and hold the idol up high.');
  yield G('What are you doing? Lower that. Lower that at once!', 'shock');
  yield fx('banish');
  yield G('Stop laughing! I am MENACING! I am— oh, that tickles— no— AHAHA— curse you, Gibber Iiiisle!', 'laugh');
  yield fx('vanish', { who: 'gloam' });
  yield say('custard', 'Bye, Morty! WARK!');
  g.set('won');
  yield fx('dawn');
  g.s.room = 0;
  yield go('docks', 700, 810, 1);
  yield fx('epilogue');
  yield say('tully', 'The fog\'s lifting! He did it! The daft lad did it!', 'grin');
  yield say('isolde', 'Not bad, Champion. Your footwork is still a crime.', 'grin');
  yield say('mags', 'Grog\'s on the house!');
  yield N('Free?');
  yield say('mags', 'Half double.');
  yield say('figaro', 'The temple thanks you. We have eaten the cake.');
  yield N('You ATE it?', 'shock');
  yield say('figaro', 'We are still eating it. We expect to finish by spring.');
  yield N('So... does this make me a real pirate?');
  yield say('tully', 'Aye. Every captain needs a hat.');
  yield fx('hat');
  yield N('My very own pirate hat!', 'grin');
  yield fx('steal');
  yield say('figaro', 'The temple thanks you again.', 'smug');
  yield N('...I should have read the small print.', 'sad');
  yield fx('end');
}

// ---------- hotspots ----------
// box: [x, y, w, h]. at: where Ned stands. actor spots follow their character.
const exit = (id, name, box, at, room, x, y, dir) => ({ id, name, box, at, verb: 'Go to', exit: room, act: function* (g) { yield* travel(g, room, x, y, dir); } });
const person = (id, name, act, o = {}) => ({ id, name, actor: id, verb: 'Talk to', act, ...o });
const coin = (i, x, y, at) => ({ id: 'coin' + i, name: 'lost doubloon', box: [x - 24, y - 24, 48, 48], at, verb: 'Pick up', coin: [x, y], when: g => !g.has('coin' + i),
  look: 'Something glinting down there.', act: function* (g) { g.set('coin' + i); yield fx('coin', { x, y, n: S.coins(g.s) }); yield N(['Finders keepers.', 'Ooh, shiny.', 'A doubloon! I\'m practically wealthy.', 'Pirate treasure. In a manner of speaking.', 'That\'s coming with me.'][i], 'grin'); } });

export const SPOTS = {
  docks: [
    exit('toTavern', 'The Tipsy Tamarin', [140, 460, 125, 220], [205, 735], 'tavern', 230, 790, 1),
    exit('toPoint', 'Widow\'s Point', [410, 372, 135, 290], [470, 730], 'point', 250, 800, 1),
    exit('toJungle', 'jungle path', [1160, 432, 110, 240], [1215, 712], 'temple', 260, 820, 1),
    exit('toShop', 'Quell\'s Charms & Curios', [1330, 440, 120, 250], [1390, 740], 'shop', 300, 800, 1),
    { id: 'ghostship', name: 'ghost ship', box: [850, 290, 240, 210], verb: 'Look at', far: true,
      look: g => g.has('wisp') ? 'The Sore Loser. With this lantern I could row right up to her.' : 'Gloam\'s ship, the Sore Loser, wrapped in ghost fog. It even looks seasick.' },
    { id: 'boat', name: 'rowboat', box: [700, 585, 270, 62], at: [850, 745], verb: 'Board',
      look: 'Gaffer Tully\'s rowboat, "The Optimistic." One careful owner, several careless ones.', act: sail,
      use: { wisp: sail, glowlantern: sail, lantern: sail } },
    { id: 'gauntlet', name: 'frozen gauntlet', box: [570, 565, 95, 85], at: [640, 760], verb: 'Pick up', when: g => g.has('intro') && !g.has('gauntlet'),
      look: 'Gloam\'s gauntlet, crusted in ghost-frost. The crate underneath has frozen solid.',
      act: function* () { yield pose('ned', 'reach', 0.3); yield fx('ouch'); yield N('YOWCH! Cold! Horribly cold! My fingers have gone on strike.', 'hurt'); yield N('I need something thick to hold it with.'); },
      use: { *mitt(g) { yield pose('ned', 'reach', 0.5); yield* gain(g, 'gauntlet', 'gauntlet', 'gauntlet'); yield N('Toasty. Well, the opposite. But safely.'); },
        cutlass: 'I\'d only chip the sword. Or anger the glove.', sardine: 'Now it\'s a frozen sardine. ...No, I\'m keeping my sardine.' } },
    { id: 'bait', name: 'bait bucket', box: [735, 630, 72, 88], at: [700, 760], verb: 'Reach into',
      look: g => g.has('sardine') ? 'The remaining sardines are avoiding eye contact.' : 'A bucket of sardines, fresh from this morning\'s catch.',
      act: function* (g) { if (g.has('sardine')) { yield N('One sardine is plenty. Two is a lifestyle.'); return; } yield pose('ned', 'reach', 0.3); yield* gain(g, 'sardine', 'sardine', 'bait'); yield say('tully', 'Help yourself. They were getting cheeky.'); } },
    person('tully', 'Gaffer Tully', talkTully, { look: 'Gaffer Tully has watched this harbor for sixty years. The harbor has never once apologized.',
      use: { gauntlet: ['tully', 'Get that cursed mitten away from my beard!'], cake: ['tully', 'I know that cake. It sank my brother\'s sloop.'], knot: ['tully', 'Champion! I remember when Isolde was knee-high and twice as rude.'], idol: ['tully', 'Keep it close till you sail, lad.'] } }),
    person('duchess', 'Duchess', function* (g) {
      g.set('gullTalk');
      const k = g.cycle('gull', [0, 1, 2]);
      if (k === 0) { yield N('Hello, beautiful.'); yield say('duchess', 'Wark.'); yield N('I\'ll take that as a maybe.'); }
      if (k === 1) { yield N('Could I trouble you for a feather?'); yield say('duchess', '...'); yield N('She wants to speak to my manager.'); }
      if (k === 2) { yield say('duchess', 'WAAARK!'); yield pose('ned', 'recoil', 0.5); yield N('Sorry! Sorry, Your Grace.', 'shock'); }
    }, { at: [1060, 745], look: g => g.has('feather') ? 'Duchess, one feather lighter and one sardine happier.' : 'Duchess the gull. She has magnificent tail feathers and the eyes of a tax collector.',
      use: { *sardine(g) { yield pose('ned', 'give', 0.4); yield fx('flap'); yield say('duchess', 'Wark wark!', 'grin'); yield* gain(g, 'feather', 'feather', 'duchess'); yield N('A pleasure doing business, Your Grace.'); },
        cake: 'I want a feather, not a flattened gull.' } }),
    coin(0, 1490, 800, [1440, 810]),
  ],
  tavern: [
    exit('out', 'the docks', [20, 330, 130, 360], [150, 745], 'docks', 215, 745, 1),
    { id: 'fire', name: 'fireplace', box: [250, 470, 200, 200], at: [350, 750], verb: 'Warm hands at', look: 'A merry fire. Somebody has been feeding it unpaid IOUs.',
      act: function* () { yield pose('ned', 'reach', 0.8); yield N('Toasty.'); }, use: { cake: 'It\'s been baked once. Look what happened.', feather: 'Burning my only feather seems rash.' } },
    { id: 'bottle', name: 'ship in a bottle', box: [370, 350, 135, 55], at: [420, 750], verb: 'Look at', look: 'A ship in a bottle. Inside it, a smaller tavern, with a smaller bottle. I should stop looking.' },
    { id: 'mitt', name: 'oven mitt', box: [495, 478, 70, 85], at: [520, 745], verb: 'Take', when: g => !g.has('mitt'), look: 'A sturdy quilted oven mitt.',
      act: function* (g) { yield pose('ned', 'reach', 0.3); yield* gain(g, 'mitt', 'mitt', 'mitt'); yield say('mags', 'Borrowing my mitt? Bring it back cleaner. Or at all.'); } },
    { id: 'board', name: 'chalkboard', box: [580, 232, 176, 200], at: [640, 745], verb: 'Read', look: 'This week\'s specials, in aggressive chalk.',
      act: function* (g) { yield* readLesson(g, 'lesson1', 3); } },
    { id: 'portrait', name: 'portrait of Gloam', box: [775, 210, 170, 225], at: [850, 740], verb: 'Look at',
      look: function* (g) { yield N('Gloam in his youth. Those orange puffs on his sleeves have little ducks painted on.'); yield N('And someone\'s thrown a dart at his chin. It went in suspiciously deep, like into stuffing.'); } },
    { id: 'cake', name: 'fruitcake', box: [1015, 480, 95, 85], at: [1040, 775], verb: 'Take', when: g => !g.has('cake'),
      look: function* () { yield N('A fruitcake with the density of a small moon. The cake stand is bending.'); yield say('mags', 'Forty pounds of pure love, that.'); }, act: takeCake },
    person('mags', 'Mags', talkMags, { at: [1230, 775], box: [1180, 320, 140, 240], look: 'Mags Kettleby could pour a pint, throw out a drunk and finish a crossword all at once.',
      use: { cake: ['mags', 'No refunds, love.'], sardine: ['mags', 'Health inspector says one fish per customer.'], idol: ['mags', 'Put that away before somebody marries you for it.'] } }),
    person('lorenzo', 'Lorenzo Pike', talkLorenzo, { look: g => g.has('lorenzo') ? 'Without the hat he\'s mostly cuffs.' : 'His hat arrived some time before he did.',
      use: { cutlass: function* (g) { yield* duelVia(g, 'lorenzo'); }, cake: ['lorenzo', 'I do not eat ballast.'], mitt: ['lorenzo', 'Is that a gauntlet? It has gravy on it.'] } }),
    coin(1, 560, 838, [600, 840]),
  ],
  shop: [
    exit('out', 'the docks', [62, 318, 156, 385], [175, 760], 'docks', 1385, 750, -1),
    { id: 'shelves', name: 'shelves of potions', box: [280, 180, 350, 360], at: [450, 760], verb: 'Browse', look: 'Tonics for courage, for charm, for mange. Several are labelled "Probably Fine."',
      act: function* (g) { yield N(g.cycle('shelf', ['"Essence of Tuesday." Smells like a Monday.', '"Liquid Confidence." The bottle is shaking.', 'This jar just says "No."'])); } },
    { id: 'globe', name: 'globe', box: [495, 515, 130, 190], at: [560, 765], verb: 'Spin', look: 'An antique globe. Gibber Isle is drawn much larger than it deserves.',
      act: function* () { yield fx('spin'); yield N('Wheee. I think I just gave the mainland vertigo.'); } },
    { id: 'cauldron', name: 'cauldron', box: [705, 560, 190, 150], at: [800, 770], verb: 'Taste', look: 'It\'s bubbling green and smells of mint and poor decisions.',
      act: function* () { yield say('saffron', 'That\'s my lunch.'); yield N('What is it?'); yield say('saffron', 'Soup. I\'m a mystic, not a savage.'); },
      use: { glowcap: ['saffron', 'Not in the soup!'], sardine: ['saffron', 'If you put that sardine in my soup I will curse your socks.'] } },
    { id: 'sword', name: 'cutlass', box: [1025, 255, 250, 150], at: [1060, 770], verb: 'Take', when: g => !g.has('cutlass'), look: 'A fine blade on red velvet. The tag says "Trade only. No coin. No chickens."',
      act: function* (g) { g.set('askedSword'); yield say('saffron', 'Hands off the merchandise, unless they hold a ghost\'s keepsake.'); yield N('A ghost\'s keepsake. Like something a ghost dropped?'); yield say('saffron', 'Now you\'re shopping.', 'smug'); },
      use: { gauntlet: tradeGauntlet } },
    { id: 'orb', name: 'crystal ball', box: [1285, 485, 80, 80], at: [1250, 810], verb: 'Gaze into', look: 'Clouds swirl inside. One of them looks a bit like a duck.',
      act: function* (g) { yield fx('orb'); yield N(g.cycle('orb', ['I see... a clerk, looking into a crystal ball. Uncanny.', 'My future is cloudy with a chance of monkeys.'])); } },
    person('saffron', 'Saffron Quell', talkSaffron, { look: 'Saffron Quell: mystic, alchemist, and notary public.',
      use: { gauntlet: tradeGauntlet, glowcap: function* (g) { if (!g.has('lantern')) yield* giveLantern(g); else yield say('saffron', 'Into the lantern with it, not at me.'); },
        glowlantern: ['saffron', 'Now the moonlight. Widow\'s Point. Go on.'], wisp: ['saffron', 'Lovely work. Try not to drop it in the sea.'], lens: ['saffron', 'A Bureau lens! You poor, poor man.'] } }),
    coin(2, 660, 728, [660, 760]),
  ],
  point: [
    exit('out', 'the docks', [30, 400, 135, 300], [130, 745], 'docks', 470, 740, 1),
    { id: 'dummy', name: 'training dummy', box: [405, 455, 130, 245], at: [480, 745], verb: 'Read note on', look: 'A straw duellist with a better win record than most.',
      act: function* (g) { yield* readLesson(g, 'lesson2', 7); }, use: { cutlass: function* () { yield fx('clash'); yield N('En garde! ...I think I killed Gerald.', 'shock'); yield say('isolde', 'Gerald had a family.'); } } },
    { id: 'glass', name: 'moon-glass', box: [1040, 410, 200, 230], at: [1110, 760], verb: 'Crank',
      look: g => g.has('lensset') ? 'Moonlight pours through the glass into one bright point above the little cradle.' : 'A great lens in a brass cradle, pointing at nothing. There\'s a crank, and a small stand beneath for a lamp.',
      act: function* (g) {
        if (g.has('lensset')) { yield N('It\'s aimed perfectly. I\'d only make it worse.'); return; }
        yield pose('ned', 'reach', 0.5); g.set('lensset'); yield fx('crank'); yield N('Round she goes... and there\'s the moon.');
      },
      use: { glowlantern: charge, lantern: 'There\'s nothing in it to charge yet.', glowcap: 'I should put it in something first. A lantern, say.', lens: 'My little lens feels inadequate.' } },
    { id: 'cradle', name: 'lamp cradle', box: [995, 715, 62, 45], at: [990, 775], verb: 'Inspect', look: 'A small brass stand, just the size for a lantern.',
      act: function* () { yield N('Just the right size to hold a lantern under the beam.'); }, use: { glowlantern: charge, lantern: 'Empty lanterns don\'t charge. They just sit there.' } },
    { id: 'cannon', name: 'old cannon', box: [1200, 620, 260, 110], at: [1300, 775], verb: 'Look at', look: 'Retired. The plaque reads: "Fired once. Startled everyone. Sorry."' },
    person('isolde', 'Dame Isolde', talkIsolde, { look: 'Dame Isolde Varga stands like a drawn bow and dresses like a verdict.',
      use: { favor: function* (g) { g.set('metIsolde'); yield* challengeIsolde(g); }, cutlass: function* (g) { yield* duelVia(g, 'isolde'); } } }),
    coin(3, 1180, 845, [1150, 845]),
  ],
  temple: [
    exit('out', 'the docks', [0, 440, 260, 340], [130, 790], 'docks', 1215, 730, -1),
    { id: 'head', name: 'stone head', box: [640, 160, 520, 370], at: [760, 790], verb: 'Look at', far: true,
      look: g => g.has('gate') ? 'It looks delighted. Or hungry. The line is thin with monkeys.' : 'A colossal stone ape, grinning with its mouth shut tight. That mouth is the only door.' },
    { id: 'mouth', name: 'stone mouth', box: [730, 540, 340, 110], at: [900, 790], verb: 'Open', when: g => !g.has('gate'), look: 'Sealed tight. Not even a draught gets through that smile.',
      act: function* (g) { yield pose('ned', 'reach', 0.5); yield N('Open sesame?'); yield wait(0.3); yield say('figaro', 'Sesame is for bakeries.'); }, use: { cake: 'I\'m not throwing cake at a temple.', cutlass: 'I won\'t pick a god\'s teeth.' } },
    { id: 'idol', name: 'Grinning Idol', box: [830, 540, 140, 170], at: [900, 790], verb: 'Take', when: g => g.has('gate') && !g.has('idol'),
      look: function* (g) { g.set('heft'); yield N('The Grinning Idol, resting in a balanced golden hand.'); yield N('The plinth reads: "Forty pounds of joy. Let not the hand be empty, or the Grin shall bite."'); },
      act: function* (g) {
        g.set('heft'); yield pose('ned', 'reach', 0.4); yield fx('snap');
        yield N('YIPE! The teeth moved!', 'shock');
        yield say('figaro', 'Forty pounds must rest in the hand. Always. The hand is very sensitive.');
        yield N('So I swap it for something that weighs exactly forty pounds.');
      },
      use: { cake: swapIdol, gauntlet: 'Too light. And too haunted.', cutlass: 'A sword weighs nothing like forty pounds.', lantern: 'Far too light.' } },
    { id: 'offering', name: 'fruitcake offering', box: [850, 570, 100, 100], at: [900, 790], verb: 'Look at', when: g => g.has('idol'), look: 'It has never looked more at home.' },
    { id: 'stone', name: 'carved stone', box: [1225, 515, 130, 220], at: [1200, 800], verb: 'Read',
      look: 'Ancient carvings of a laughing monkey, and rows of teeny, tiny glyphs.',
      act: function* (g) { if (g.has('read')) { yield* inscription(g); return; } yield N('The writing is far too small and worn to read with the naked eye.'); yield N('If only I carried some sort of... oh. Right.'); },
      use: { lens: function* (g) { yield pose('ned', 'reach', 0.5); yield* inscription(g); } } },
    { id: 'glowcap', name: 'glowcap', box: [345, 655, 95, 90], at: [400, 790], verb: 'Pick', when: g => !g.has('glowcap'), look: 'A little cluster of mushrooms glowing ghost-light blue.',
      act: function* (g) { yield pose('ned', 'reach', 0.3); yield* gain(g, 'glowcap', 'glowcap', 'glowcap'); yield N('Cold to the touch. Like a haunted nightlight.'); },
      use: { lantern: function* (g) { g.set('glowcap'); yield* fill(g); } } },
    person('figaro', 'Abbot Figaro', talkFigaro, { at: [410, 815], look: 'Abbot Figaro wears the solemn expression of someone sitting on a banana.',
      use: { feather: tickle, sardine: ['figaro', 'I am an abbot, not a cat.'], cake: ['figaro', 'That is not for me. That is for geology.'], lens: ['figaro', 'How dare you inspect the Abbot.'], mitt: 'He\'d only wear it ironically.' } }),
    coin(4, 1420, 800, [1400, 815]),
  ],
  ship: [
    { id: 'ladder', name: 'rope ladder', box: [55, 550, 150, 160], at: [160, 775], verb: 'Climb down', look: 'My way home. Eventually.',
      act: function* (g) { yield N(g.has('beaten') ? 'Not yet. One last laugh to deliver.' : 'I can\'t leave without the idol. Or my dignity. Mostly the idol.'); } },
    { id: 'logbook', name: 'captain\'s log', box: [395, 590, 115, 55], at: [450, 790], verb: 'Read', look: 'Gloam\'s private log, bound in what I hope is leather.',
      act: function* (g) { if (g.has('log')) { yield N('"Note to self: deny everything about the ducks."'); return; } yield N('His handwriting is microscopic. Even his pen is insecure.'); },
      use: { lens: function* (g) {
        if (g.has('log')) { yield N('I\'ve seen enough. More than enough.'); return; }
        yield pose('ned', 'reach', 0.5);
        yield N('"Day 12. The crew mocks my water wings. Had the crew walk the plank. Could not follow. Water wings squeaked."');
        yield N('"Day 13. Bought fiercer water wings. They have anchors on. And one duck."', 'grin');
        yield* secret(g, 'log', 0);
      } } },
    { id: 'grub', name: 'biscuit barrel', box: [650, 585, 100, 150], at: [700, 790], verb: 'Reach into', look: 'A barrel stencilled GRUB, in a spirit of wild optimism.',
      act: function* (g) { if (g.has('biscuit')) { yield N('I\'ve hit my lifetime allowance.'); return; } yield pose('ned', 'reach', 0.3); yield* gain(g, 'biscuit', 'biscuit', 'grub'); yield fx('knock'); yield N('Ship\'s biscuit. You could build a ship out of these.'); } },
    person('custard', 'Custard', function* (g) {
      if (g.has('parrot')) { yield say('custard', 'Mr. Snuffles! Mr. Snuffles! WARK!'); yield g.has('beaten') ? say('gloam', 'Even you, Custard?', 'sad') : say('gloam', 'CUSTARD!', 'angry'); return; }
      yield N('Who\'s a pretty polly?'); yield say('custard', 'Pieces of eight! Pieces of eight!');
      yield N('Know any secrets?'); yield say('custard', 'Custard wants a cracker!');
    }, { at: [600, 790], look: 'A ghostly parrot with a shifty eye and an empty crop.',
      use: { *biscuit(g) {
        yield pose('ned', 'give', 0.4); yield fx('crunch');
        yield say('custard', 'CRUNCHY! Wark! Morty sleeps with a nightlight!');
        yield say('gloam', 'Custard, belay that!', 'shock');
        yield say('custard', 'Cuddles his toy manatee! Calls him Mr. Snuffles! Vice Admiral Snuffles!');
        yield N('Vice Admiral. Of course.', 'grin');
        yield* secret(g, 'parrot', 1);
      } } }),
    { id: 'chest', name: 'frozen sea chest', box: [822, 630, 156, 118], at: [900, 800], verb: 'Open',
      look: g => g.has('chest') ? 'Spare beards, in a range of moods: Menacing, Wistful, Tuesday.' : 'Sealed in the same ghost-frost as that gauntlet. The label reads "PRIVATE. NOT BEARDS."',
      act: function* (g) { if (g.has('chest')) { yield N('So many beards. So little chin.'); return; } yield pose('ned', 'reach', 0.3); yield fx('ouch'); yield N('Ow! Frost again. I know this one.', 'hurt'); },
      use: { *mitt(g) {
        if (g.has('chest')) { yield N('Once was plenty.'); return; }
        yield pose('ned', 'reach', 0.5); yield fx('creak');
        g.set('chest');
        yield N('It\'s full of false beards! And a receipt: "One beard, horsehair, extra dreaded."');
        yield say('gloam', 'Those are DECOY beards!', 'angry');
        yield* secret(g, 'chest', 2);
      }, cutlass: 'The lock is frozen harder than my blade.' } },
    { id: 'caged', name: 'Grinning Idol', box: [1310, 505, 120, 130], at: [1300, 800], verb: 'Take', when: g => g.has('boarded') && !g.has('beaten'), look: 'Caged in ghost light. Gloam won\'t let it go while he\'s standing.',
      act: function* () { yield say('gloam', 'Ah ah ah. No touching the plunder.', 'smug'); } },
    { id: 'dropped', name: 'Grinning Idol', box: [1235, 700, 95, 85], at: [1200, 815], verb: 'Pick up', when: g => g.has('beaten') && !g.has('reclaimed'), look: 'Free at last, and grinning wider than ever.',
      act: function* (g) { yield pose('ned', 'reach', 0.3); yield* gain(g, 'reclaimed', 'idol', 'dropped'); yield N('Now. How did that old verse go? Laugh last, and hold it up high.'); } },
    person('gloam', 'Captain Gloam', talkGloam, { look: g => g.has('beaten') ? 'He seems smaller now. And damper.' : 'Dread Captain Gloam. His coat rustles. Occasionally it squeaks.',
      use: { idol: finale, cutlass: function* (g) { if (g.has('beaten')) { yield N('He\'s beaten. The Code says no poking.'); return; } yield* challengeGloam(g); },
        knot: function* (g) { if (!g.has('beaten')) yield* challengeGloam(g); else yield N('He has seen it. At length.'); }, mitt: ['gloam', 'Is that... gravy? You board my vessel smelling of gravy?'] } }),
  ],
};

function* duelVia(g, who) {
  if (who === 'lorenzo') {
    if (!g.has('metLorenzo')) g.set('metLorenzo');
    if (g.has('lorenzo')) { yield say('lorenzo', 'Put it away. Talk to me like a civilian.'); return; }
    yield N('En garde, Lorenzo!');
    yield say('lorenzo', 'You dare! Splendid! I was getting bored.', 'grin');
    yield* lesson(g);
    if (yield* fight(g, 'lorenzo')) yield* lorenzoLoses(g);
    else { yield say('lorenzo', 'Let that be a lesson. Several lessons. I lost count.', 'smug'); yield N('I learned a thing or two. Mostly how the floor tastes.', 'hurt'); }
    return;
  }
  g.set('metIsolde');
  if (g.has('isolde')) { yield say('isolde', 'Sheathe it, Champion. You\'ve proven your point.'); return; }
  if (!g.has('lorenzo')) { yield say('isolde', 'I do not duel strangers. Beat someone first. Lorenzo Pike will do.'); return; }
  yield* challengeIsolde(g);
}
function* lorenzoLoses(g) {
  yield say('lorenzo', 'Defeated! By a man dressed as a clerk!', 'hurt');
  yield N('Former clerk.');
  yield say('lorenzo', 'Take my hat, as custom demands. It has its own tailor.', 'sad');
  yield* gain(g, 'lorenzo', 'favor', 'lorenzo');
  yield fx('deed', { n: 1 });
  yield say('mags', 'Drinks for the winner! At the usual double price!', 'grin');
  yield N('I should show this to Dame Isolde.');
}

function* readLesson(g, flag, i) {
  yield N(`"${INSULTS[i].jab}"`);
  yield N(`And underneath: "${INSULTS[i].back}"`);
  if (!g.has(flag)) { g.set(flag); g.learn(i); yield fx('learned', { text: 'New insult and comeback learned' }); yield N('Committing that to memory.', 'grin'); }
}
function* inscription(g) {
  yield N('"Speak softly, pilgrim. Only laughter lifts the Grin..."');
  yield N('"...and the Keeper\'s laugh is locked beneath his ribs, where only a feather may find the key."');
  if (!g.has('read')) { g.set('read'); if (!g.has('gate')) { yield N('So the Abbot is ticklish.', 'smug'); yield say('figaro', 'Slander. Ancient slander.', 'shock'); } }
}
function* fill(g) {
  yield* gain(g, 'filled', 'glowlantern');
  yield N('In you go. Hmm. It glows like a sulking firefly. It needs charging.');
}
function* charge(g) {
  if (!g.has('lensset')) { yield N('No moonlight is reaching the cradle. I should turn the glass toward the moon first.'); return; }
  yield pose('ned', 'reach', 0.5);
  yield fx('charge', { x: 1026, y: 720 });
  yield* gain(g, 'wisp', 'wisp');
  yield fx('deed', { n: 5 });
  yield N('Now THAT is a lantern.', 'grin');
}

// ---------- combining things in hand ----------
const COMBOS = {
  'glowcap+lantern': fill,
  'lens+glowcap': 'Magnified, it\'s a bigger mushroom. Science!',
  'lens+cake': 'Under magnification I can see a very old raisin. It looked back.',
  'lens+idol': 'There\'s an inscription on the base: "Made on Gibber Isle. Do not taunt."',
  'lens+feather': 'Exquisite. Every barb a tiny tickle.',
  'cutlass+cake': function* () { yield fx('clash'); yield N('The cake parried.', 'shock'); },
  'cutlass+sardine': 'I\'m not making sushi with a cutlass.',
  'cutlass+feather': 'A duel to the death would be unfair on the feather.',
  'gauntlet+mitt': 'That\'s how I\'m holding it.',
  'mitt+cake': 'The mitt offers no protection from the taste.',
  'feather+cake': 'You can\'t tickle a fruitcake. I checked.',
  'favor+feather': 'It has ample plumage already.',
  'sardine+cake': 'Together they form something neither kingdom would claim.',
  'lantern+lens': 'That would make a slightly confusing lantern.',
  'cutlass+biscuit': 'I\'d blunt the cutlass.',
};

const NO = ['That won\'t work.', 'I don\'t think those go together.', 'No. Just... no.', 'An inventive idea. Wrong, but inventive.', 'I\'d rather not experiment with that.', 'The Bureau never covered this.'];
const NO_GIVE = ['I doubt they want that.', 'They don\'t seem interested.', 'I\'ll hang on to it.'];

// ---------- the one entry point for player intent ----------
export const visible = (g, room = g.room) => SPOTS[room].filter(s => !s.when || s.when(g));
export const findSpot = (g, id) => visible(g).find(s => s.id === id);
export const verbFor = s => s.verb || 'Look at';

function* run(g, h) {
  if (h == null) return;
  if (typeof h === 'string') yield N(h);
  else if (Array.isArray(h)) yield say(h[0], h[1], h[2]);
  else if (h.constructor.name === 'GeneratorFunction') yield* h(g);
  else { const v = h(g); if (typeof v === 'string') yield N(v); else if (v) yield* v; }
}

// intent: { a: 'act'|'look'|'use', spot, item, other }
export function* perform(g, intent) {
  const { a, item, other } = intent;
  if (a === 'look' && item && !intent.spot) { yield N(ITEMS[item].look); return; }
  if (a === 'use' && other) {
    if (item === other || !g.holds(item) || !g.holds(other)) return;
    const h = COMBOS[item + '+' + other] || COMBOS[other + '+' + item];
    if (h) yield* run(g, h); else { yield fx('nope'); yield N(g.cycle('no', NO)); }
    return;
  }
  const s = findSpot(g, intent.spot);
  if (!s) return;
  if (a === 'look') {
    if (s.look) yield* run(g, s.look);
    else if (s.exit) yield N(`That way to ${s.exit === 'docks' ? 'the docks' : GEO[s.exit].name}.`);
    return;
  }
  if (a === 'use') {
    if (!g.holds(item)) return;
    const h = s.use?.[item];
    if (h) { yield* run(g, h); return; }
    yield fx('nope');
    if (item === 'lens' && !s.actor) { yield N(g.cycle('lensno', ['Up close it\'s just bigger.', 'Fascinating. I can see every flaw.', 'Nothing written on it. I checked twice.'])); return; }
    yield N(s.actor ? g.cycle('nogive', NO_GIVE) : g.cycle('no', NO));
    return;
  }
  if (s.act) yield* s.act(g); else yield* run(g, s.look);
}

// ---------- objectives and hints ----------
export const GOALS = [
  { text: 'Win the champion\'s rosette', flag: 'isolde' },
  { text: 'Recover the Grinning Idol', flag: 'idol' },
  { text: 'Make a light to pierce the fog', flag: 'wisp' },
];

// Ordered steps. Index is the wire id for hint bottles, so append only.
// [flag that completes it, room, requires, nudge, pointer, plain answer]
export const STEPS = [
  ['mitt', 'tavern', [], 'That gauntlet is far too cold to touch.', 'Cooks handle things too hot to touch. Or too cold.', 'Take the oven mitt hanging by the tavern fireplace.'],
  ['gauntlet', 'docks', ['mitt'], 'Gloam left his gauntlet behind on the docks.', 'Now my hand is protected.', 'Use the oven mitt on the frozen gauntlet.'],
  ['cutlass', 'shop', ['gauntlet'], 'I need a sword, and I\'m holding a ghostly keepsake.', 'Who in town collects curiosities?', 'Give the frozen gauntlet to Saffron Quell.'],
  ['lorenzo', 'tavern', ['cutlass'], 'Dame Isolde won\'t duel a nobody.', 'Someone in the tavern loves a duel. Throw his own insults back to learn the answers.', 'Challenge Lorenzo in the tavern and win.'],
  ['isolde', 'point', ['lorenzo'], 'I\'ve proven myself. Time to face the swordmistress.', 'Listen for the meaning under her fancy words.', 'Take Lorenzo\'s hat to Dame Isolde on Widow\'s Point and beat her.'],
  ['read', 'temple', [], 'The temple mouth won\'t budge.', 'There\'s tiny writing on that carved stone.', 'Use the magnifying glass on the carved stone at the temple.'],
  ['sardine', 'docks', [], 'I need a feather. Gulls have feathers.', 'What does a gull like for lunch?', 'Take a sardine from the bait bucket on the docks.'],
  ['feather', 'docks', ['sardine'], 'Duchess has feathers to spare.', 'A fair trade, fish for feather.', 'Give the sardine to Duchess.'],
  ['gate', 'temple', ['feather'], 'Only the Keeper\'s laughter opens the temple.', 'The Abbot claims he isn\'t ticklish.', 'Use the feather on Abbot Figaro.'],
  ['cake', 'tavern', [], 'The idol\'s hand needs forty pounds in exchange.', 'Mags bakes something famously heavy.', 'Take the fruitcake from the tavern bar.'],
  ['idol', 'temple', ['cake', 'gate'], 'Forty pounds of cake, forty pounds of idol.', 'Swap one for the other.', 'Use the fruitcake on the Grinning Idol.'],
  ['lantern', 'shop', [], 'I can\'t cross the ghost fog blind.', 'Saffron Quell knows about such things.', 'Ask Saffron Quell how to get through the ghost fog.'],
  ['glowcap', 'temple', [], 'A wisp lantern needs fuel.', 'Something glows among the jungle roots.', 'Pick the glowcap near the temple.'],
  ['filled', null, ['lantern', 'glowcap'], 'I have a lantern and something that glows.', 'Put the two together.', 'Use the glowcap on the empty lantern.'],
  ['lensset', 'point', [], 'The glowcap needs focused moonlight.', 'There\'s a great lens on Widow\'s Point.', 'Crank the moon-glass on Widow\'s Point.'],
  ['wisp', 'point', ['filled', 'lensset'], 'The moonlight is focused and waiting.', 'Set the lantern in its beam.', 'Use the glowcap lantern on the moon-glass.'],
  ['boarded', 'docks', ['isolde', 'idol', 'wisp'], 'I have everything I need.', 'Tully\'s rowboat is waiting.', 'Board the rowboat on the docks.'],
  ['log', 'ship', ['boarded'], 'Gloam must have a weakness or three.', 'Vain captains write everything down. Small.', 'Use the magnifying glass on the captain\'s log.'],
  ['biscuit', 'ship', ['boarded'], 'Parrots know their master\'s secrets.', 'This one wants a cracker.', 'Take a biscuit from the GRUB barrel.'],
  ['parrot', 'ship', ['biscuit'], 'Custard is still hungry.', 'Loosen his beak.', 'Give the ship\'s biscuit to Custard.'],
  ['chest', 'ship', ['boarded'], 'What is Gloam keeping in that chest?', 'I\'ve handled ghost-frost before.', 'Use the oven mitt on the frozen sea chest.'],
  ['beaten', 'ship', ['log', 'parrot', 'chest'], 'I know three things Gloam is ashamed of.', 'Hit him where it hurts.', 'Challenge Gloam and use his three secrets.'],
  ['reclaimed', 'ship', ['beaten'], 'The idol is lying right there.', 'Pick it up.', 'Pick up the Grinning Idol.'],
  ['won', 'ship', ['reclaimed'], 'Laugh last, and hold the idol up high.', 'Show Gloam the idol.', 'Use the Grinning Idol on Captain Gloam.'],
];
const THREADS = [[0, 1, 2, 3, 4], [5, 6, 7, 8, 9, 10], [11, 12, 13, 14, 15], [16], [17, 18, 19, 20, 21, 22, 23]];
const stepDone = (s, i) => S.has(s, STEPS[i][0]) || (i === 5 && S.has(s, 'gate'));
export const solved = s => STEPS.reduce((m, _, i) => (stepDone(s, i) ? m | (1 << i) : m), 0);

// The next sensible step: stay on whatever thread the player is near or last touched.
export function nextStep(s, prefer = -1) {
  const open = i => !stepDone(s, i) && STEPS[i][2].every(f => S.has(s, f));
  const here = ROOMS[s.room];
  const cands = THREADS.map(t => t.find(open)).filter(i => i !== undefined);
  if (!cands.length) return -1;
  const th = THREADS.findIndex(t => t.includes(prefer));
  const same = cands.find(i => THREADS[th]?.includes(i));
  if (same !== undefined) return same;
  const local = cands.find(i => STEPS[i][1] === here || STEPS[i][1] === null);
  if (local !== undefined) return local;
  // otherwise push the thread already under way
  const started = cands.map(i => [i, THREADS.find(t => t.includes(i)).filter(j => stepDone(s, j)).length]).sort((a, b) => b[1] - a[1]);
  return started[0][0];
}
export function threadOf(flag) { return STEPS.findIndex(s => s[0] === flag); }

// Cast, buttons, days, mutations and everything anybody says.

export const ICONS = [
  { id: 'meal', name: 'MEAL', color: '#ffb02e', dark: '#c46a00' },
  { id: 'cake', name: 'CAKE', color: '#ff6fae', dark: '#c02a72' },
  { id: 'flush', name: 'FLUSH', color: '#3fc4f0', dark: '#1676b8' },
  { id: 'toy', name: 'TOY', color: '#7ed957', dark: '#3a9426' },
  { id: 'meds', name: 'JAB', color: '#b48cff', dark: '#6c43c9' },
];
export const ICON = Object.fromEntries(ICONS.map((c, i) => [c.id, i]));

export const PEOPLE = {
  duncan: { name: 'Duncan', color: '#ffcf3f' },
  pruitt: { name: 'Mrs Pruitt', color: '#9be36b' },
  tank: { name: 'Tank', color: '#ff8a5c' },
  crowd: { name: 'The class', color: '#ffb0d0' },
  nan: { name: 'Nan', color: '#e7a6ff' },
  dad: { name: 'Dad', color: '#8fb8ff' },
};

// Mutations. Each one changes a rule and shows on the body.
export const MUTATIONS = [
  { id: 'ears', name: 'Boing Ears', tag: 'Move', text: 'Jump again in mid-air.', quip: 'Aerodynamic? No. Enthusiastic? Yes.' },
  { id: 'horn', name: 'Foghorn', tag: 'Beep', text: 'One beep calls your human. Beeps blast pests away.', quip: 'Can be heard through two walls and a casserole.' },
  { id: 'chili', name: 'Chili Guts', tag: 'Poop', text: 'Poops explode. Poop in mid-air to rocket upward.', quip: 'Finally, thrust.' },
  { id: 'eyes', name: 'Enormous Eyes', tag: 'Charm', text: 'Humans cave instantly, learn twice as fast and wait longer.', quip: 'Nobody has ever said no to these.' },
  { id: 'tongue', name: 'Gecko Tongue', tag: 'Eat', text: 'Lick up food from afar. Every bite counts as a catch.', quip: 'Twelve inches of poor decisions.' },
  { id: 'fins', name: 'Flush Fins', tag: 'Flush', text: 'Surf the flush for points and Fun.', quip: 'Hangs ten. Has two.' },
  { id: 'tail', name: 'Turbo Tail', tag: 'Kick', text: 'Two mid-air kicks, faster recharge, and kicks bonk buttons.', quip: 'Technically a propeller now.' },
  { id: 'antenna', name: 'Hack Antenna', tag: 'Hack', text: '+2 Zap. Zaps recharge twice as fast.', quip: 'You have read the terms and conditions.' },
  { id: 'cheeks', name: 'Hamster Cheeks', tag: 'Eat', text: 'Meals drop an extra snack. Tummy drains 40% slower.', quip: 'Strategic reserves.' },
  { id: 'crown', name: 'Disco Crown', tag: 'Style', text: 'Combos last longer and top out at ×7.', quip: 'Legally a party.' },
  { id: 'spikes', name: 'Punk Spikes', tag: 'Fight', text: 'Pests that touch you get splatted. +1 heart now.', quip: 'Hostile to cuddle.' },
  { id: 'halo', name: 'Innocent Halo', tag: 'Sneak', text: 'Once per day, ignore a hit. Trouble drains away faster.', quip: 'Who, me? I was loading.' },
];
export const MUT = Object.fromEntries(MUTATIONS.map((m, i) => [m.id, i]));

// Adult form is named for the first mutation, with a title from the latest.
export const FORMS = {
  ears: 'Hopsalot', horn: 'Sir Beeps', chili: 'Scorchpoop', eyes: 'Lil Begatron', tongue: 'Slurpington',
  fins: 'Duke Flusher', tail: 'Twirlbert', antenna: 'Haxolotl', cheeks: 'Chonk Supreme', crown: 'Boogie Blob',
  spikes: 'Sir Prickles', halo: 'Saint Who-Me',
};
export const EPITHETS = {
  ears: 'the Unlanding', horn: 'the Unmuted', chili: 'the Combustible', eyes: 'the Manipulator', tongue: 'the Moist',
  fins: 'the Tidal', tail: 'the Dizzy', antenna: 'the Root User', cheeks: 'the Well Stocked', crown: 'the Nightlife',
  spikes: 'the Unhuggable', halo: 'the Blameless',
};
export function formName(muts) {
  if (!muts.length) return 'Factory Default';
  if (muts.length === 1) return FORMS[muts[0]];
  return `${FORMS[muts[0]]}, ${EPITHETS[muts[muts.length - 1]]}`;
}

export const SKINS = [
  { id: 'mochi', name: 'Mochi', body: '#fff4e0', shade: '#f0c9a8', belly: '#ffffff', cheek: '#ff8fa3', need: 0 },
  { id: 'mint', name: 'Mint', body: '#9ff0c8', shade: '#55c49a', belly: '#e4fff1', cheek: '#ff8fa3', need: 0 },
  { id: 'taro', name: 'Taro', body: '#cdb4ff', shade: '#9a7be6', belly: '#f1e9ff', cheek: '#ff7fb6', need: 0 },
  { id: 'mango', name: 'Mango', body: '#ffc94d', shade: '#f0902a', belly: '#fff0b8', cheek: '#ff6f61', need: 20000 },
  { id: 'soda', name: 'Soda', body: '#7fd4ff', shade: '#3f97e0', belly: '#e0f6ff', cheek: '#ff8fc0', need: 50000 },
  { id: 'bubblegum', name: 'Bubblegum', body: '#ff9ccf', shade: '#e0609f', belly: '#ffe3f1', cheek: '#ff4f7f', need: 100000 },
  { id: 'coal', name: 'Soot', body: '#6b6488', shade: '#463f63', belly: '#a59cc4', cheek: '#ff8fa3', need: 160000 },
  { id: 'gold', name: '24 Karat', body: '#ffe066', shade: '#e0a21a', belly: '#fff8d0', cheek: '#ff9a3f', need: 250000 },
];

// Goals are checked against the day's counters.
export const GOALS = {
  train3: { text: 'Train your human 3 times', stat: 'trained', n: 3 },
  train4: { text: 'Train your human 4 times', stat: 'trained', n: 4 },
  catch3: { text: 'Catch 3 snacks in mid-air', stat: 'catches', n: 3 },
  catch5: { text: 'Catch 5 snacks in mid-air', stat: 'catches', n: 5 },
  juggle6: { text: 'Juggle the ball 6 times', stat: 'juggles', n: 6 },
  hop2: { text: 'Hop over 2 flushes', stat: 'hops', n: 2 },
  splat4: { text: 'Splat 4 pests', stat: 'splats', n: 4 },
  splat8: { text: 'Splat 8 pests', stat: 'splats', n: 8 },
  poop2: { text: 'Hit a pest with kicked poop', stat: 'poopHits', n: 1 },
  bank1: { text: 'Kick something into a button', stat: 'banks', n: 1 },
  clean: { text: 'Never get busted', stat: 'busted', max: 0 },
  dodge5: { text: 'Dodge 5 pokes or drops', stat: 'dodges', n: 5 },
  jab2: { text: 'Get 2 pests jabbed', stat: 'jabs', n: 2 },
  quiet: { text: 'Don’t wake Dad', stat: 'busted', max: 0 },
  hack2: { text: 'Hack 2 buttons yourself', stat: 'hacks', n: 2 },
  show6: { text: 'Nail 6 show tricks', stat: 'tricks', n: 6 },
  show10: { text: 'Nail 10 show tricks', stat: 'tricks', n: 10 },
  nohit: { text: 'Don’t lose a heart', stat: 'hits', max: 0 },
  combo: { text: 'Reach a ×4 combo', stat: 'bestMult', n: 4 },
};

export const DAYS = [
  {
    id: 'bedroom', title: 'Fresh Out the Box', place: 'Duncan’s bedroom', owner: 'duncan', scene: 'bedroom', sec: 70, song: 1,
    card: 'He paid $12. He thinks he’s in charge.',
    checkIn: [6, 9], presses: [1, 2], fuse: 3.6, stubborn: 0, pests: { every: 15, max: 1, kinds: ['germ'], from: 30 },
    goals: ['train3', 'catch3', 'juggle6'], alt: ['hop2', 'bank1'], bias: { cake: 3, toy: 2, meal: 1, meds: 0.6, flush: 0.5 },
  },
  {
    id: 'class', title: 'Under the Desk', place: 'Third period maths', owner: 'duncan', scene: 'class', sec: 70, song: 2,
    card: 'Beep while Mrs Pruitt faces the board. When she turns: no beeps, no bonks.',
    checkIn: [8, 11], presses: [1, 2], fuse: 3.2, stubborn: 0.15, pests: { every: 11, max: 2, kinds: ['germ', 'fly'], from: 8 },
    look: { every: [9, 13] },
    goals: ['clean', 'train3', 'splat4'], alt: ['train4', 'catch5', 'nohit'], bias: { toy: 3, meds: 1.5, cake: 2, meal: 1, flush: 1 },
  },
  {
    id: 'tank', title: 'Tank Has It Now', place: 'The living room floor', owner: 'tank', scene: 'lounge', sec: 70, song: 3,
    card: 'Duncan traded you for a fruit snack. Tank is three.',
    checkIn: [5, 8], presses: [2, 3], fuse: 2.5, stubborn: 0.45, pests: { every: 13, max: 2, kinds: ['germ', 'fly'], from: 12 },
    poke: { every: [6, 9] }, shake: { every: [17, 22] },
    goals: ['dodge5', 'hack2', 'poop2'], alt: ['hop2', 'bank1', 'catch5'], bias: { flush: 3, meds: 2.5, cake: 2, toy: 1.5, meal: 0.7 },
  },
  {
    id: 'night', title: '3:07 A.M.', place: 'Duncan’s bedroom, after dark', owner: 'duncan', scene: 'night', sec: 70, song: 4,
    card: 'The pests come out at night. Beep Duncan awake, but not Dad.',
    checkIn: [40, 50], presses: [1, 2], fuse: 3.4, stubborn: 0.2, pests: { every: 6, max: 3, kinds: ['germ', 'fly', 'germ', 'glitch'], from: 3 },
    night: true, beeps: 3,
    goals: ['quiet', 'splat8', 'jab2'], alt: ['poop2', 'hack2'], bias: { flush: 2, meal: 1.5, meds: 1.5, cake: 1, toy: 0.5 },
  },
  {
    id: 'show', title: 'Show and Tell', place: 'In front of the whole class', owner: 'duncan', scene: 'show', sec: 75, song: 5,
    card: 'Twenty-six kids. One shot at glory. Do what the crowd wants.',
    checkIn: [6, 9], presses: [1, 2], fuse: 3.0, stubborn: 0.1, pests: { every: 12, max: 2, kinds: ['germ', 'fly'], from: 20 },
    show: true,
    goals: ['show6', 'show10', 'combo'], alt: ['catch5', 'nohit'], bias: { toy: 2, cake: 2, meal: 2, flush: 1, meds: 1 },
  },
];

// What the crowd at Show and Tell shouts for.
export const TRICKS = {
  eat: { text: 'EAT!', icon: 'meal', hint: 'Eat two snacks', n: 2 },
  flip: { text: 'FLIP!', icon: null, hint: 'Kick in mid-air twice', n: 2 },
  beep: { text: 'BEEP!', icon: null, hint: 'Beep three times', n: 3 },
  flush: { text: 'FLUSH!', icon: 'flush', hint: 'Set off a flush' },
  juggle: { text: 'JUGGLE!', icon: 'toy', hint: 'Bop the ball 3 times', n: 3 },
  poop: { text: 'POOP!', icon: null, hint: 'Give the people what they want' },
  cake: { text: 'CAKE!', icon: 'cake', hint: 'Eat some cake' },
  jab: { text: 'DODGE!', icon: 'meds', hint: 'Dodge a jab' },
};

export const LINES = {
  hello: ['Hiii little guy!!', 'I’m gonna call you Kevin Jr.', 'Mum said I can’t have a dog. So.', 'Are you on? Is it on?'],
  arrive: ['What? WHAT?', 'I’m here! I’m here!', 'Did you beep?', 'Who’s my little guy?', 'Hold on, pause my show.'],
  arriveNight: ['mmh… five more minutes…', 'is it morning…?', 'wha… Kevin Jr…?', '*one eye opens*'],
  arriveClass: ['(whispering) not now!', '(psst) what do you need?', '(under the desk) shhh!'],
  pick: {
    meal: ['You want a sandwich?', 'Is it lunch? It’s lunch.', 'Have some… beige.'],
    cake: ['Cake fixes everything.', 'Breakfast cake!', 'You look like you need cake.'],
    flush: ['Bath time! I think?', 'I just like the wave.', 'Flush! Flush! Flush!'],
    toy: ['Ball? Ball! BALL!', 'Let’s play, I’m bored.', 'Sports!'],
    meds: ['You look sick. Or normal.', 'Doctor Duncan is IN.', 'This one has a needle!'],
  },
  right: { meal: 'Oh! You’re hungry!', cake: 'Treat time. Earned it.', flush: 'Ew. EW. Flushing.', toy: 'You wanna play?', meds: 'Germs! I’ll save you!' },
  steered: ['Ohhh, THAT one.', 'Did… did it just move?', 'I meant to do that.', 'Okay, okay, bossy.', 'The button slipped.', 'Was that you?'],
  yes: ['Nailed it.', 'I KNOW my son.', 'We’re bonding!'],
  stubborn: ['No no, I know best.', 'Trust me, I’m nine.', 'I read half the manual.'],
  learned: { meal: 'Hungry means FOOD. Got it.', cake: 'Sad means cake. Science!', flush: 'Poop, then flush. Writing that down.', toy: 'Bored? Ball. I’m a genius.', meds: 'Jab the GERMS. Not you.' },
  watch: ['Do a trick!', 'He’s so random.', 'I love you, you weird egg.', 'Look at him go!'],
  amazed: ['WHOA!', 'I’m telling everyone.', 'Again! Again!', 'My pet is an athlete!'],
  gross: ['In FRONT of me?', 'Nasty. Respect.', 'Mum! It did the thing!'],
  leave: ['Okay bye, cartoons.', 'Don’t die!', 'Gotta go. Stay alive-ish.'],
  hurt: ['Sorry sorry sorry!', 'Was that me?', 'He’s fine. He’s FINE.'],
  hack: ['It’s doing stuff by itself!', 'Haunted. Cool cool cool.'],
  tank: {
    arrive: ['BEEP BEEP!', 'Mine! MINE!', 'Eggy!'],
    pick: ['Button!!', 'Dis one!', 'I push!', 'Again again!'],
    steered: ['Whoa. Magic.', 'Otay.', 'Hehe, it moved.'],
    stubborn: ['NO! MINES!', 'Tank push!'],
    watch: ['Dance, egg!', 'I lick it.'],
    poke: ['Boop!', 'POKE POKE', 'Squish!'],
    shake: ['SHAKE SHAKE SHAKE!', 'Is it a maraca?'],
    leave: ['…where’s my shoe', 'Bored now.'],
  },
  pruitt: {
    warn: ['Ahem.', 'I hear something…', 'Is that beeping?'],
    look: ['Eyes on the board.', 'Duncan? Anything to share?', 'What is under that desk?'],
    clear: ['As I was saying. Fractions.', 'Hm. Must be the radiator.'],
    busted: ['CONFISCATED.', 'Thank you, Duncan. I’ll mind this.', 'Detention. For both of you.'],
    back: ['You may have it back. Sadly.'],
  },
  dad: {
    warn: ['(from the hall) …Duncan?', '(floorboard creaks)'],
    busted: ['It is THREE A.M.', 'Who is beeping. WHO is beeping.', 'Some of us have a 6 A.M. call.'],
    back: ['Go. To. Sleep.'],
  },
  crowd: ['DO A FLIP!', 'Make it eat!', 'Is it real?!', 'Mines died in an hour.', 'POOP! POOP! POOP!'],
  showWin: ['Best. Pet. EVER.', 'That’s my son! That’s my SON!'],
};

// The pet's inner voice, shown as short captions.
export const THOUGHTS = {
  hungry: ['Tummy’s empty. Typical.', 'I could eat the manual.', 'Starving in a $12 egg.'],
  bored: ['So bored I’m reading the warranty.', 'Entertain me, giant.', 'I’ve counted the pixels. 1,024.'],
  urge: ['Something is happening.', 'Uh oh. Incoming.', 'Clear the area.'],
  idle: ['Rent’s free, at least.', 'I run this egg.', 'He thinks the beeping is random.', 'One day I’ll unionise.'],
  steered: ['Good human.', 'That’s right. Press it.', 'Learning! Slowly.'],
  swept: ['I was STANDING there.', 'Not the flush. Not again.'],
  jabbed: ['I wasn’t even sick!', 'Wrong patient!'],
};

export const RANKS = [
  [0, 'D', 'Feral Child'], [12000, 'C', 'Mostly Housebroken'], [25000, 'B', 'Answers to Beep'],
  [40000, 'A', 'Well-Trained Human'], [60000, 'S', 'Best in Show'],
];
export const rankFor = score => RANKS.reduce((r, x) => (score >= x[0] ? x : r), RANKS[0]);

export const BOT_NAMES = ['Nugget', 'Gizmo', 'Pudding', 'Waffles', 'Biscotti', 'Sprout', 'Mochi 2', 'Turnip', 'Pickle', 'Bean'];
const ADJ = ['Sneaky', 'Damp', 'Feral', 'Polite', 'Loud', 'Tiny', 'Soggy', 'Royal', 'Wobbly', 'Crispy', 'Smug', 'Brave'];
const NOUN = ['Nugget', 'Turnip', 'Gremlin', 'Dumpling', 'Loaf', 'Sprout', 'Meatball', 'Pebble', 'Waffle', 'Noodle', 'Spud', 'Muffin'];
export function callsign(id = '') {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0;
  return `${ADJ[h % ADJ.length]} ${NOUN[(h >>> 8) % NOUN.length]}`;
}

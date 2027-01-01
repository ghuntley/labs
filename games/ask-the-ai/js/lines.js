// Everything Frank and the press corps say. All of it is invented.
// {bleep} is drawn as a censor bar.

export const QUESTION = 'Do you still think Elon Musk is a pretentious bald {bleep}?';
export const plain = s => s.replaceAll('{bleep}', '#@$%!');

export const KIND_TEXT = [
  { dodge: 'Waffle', verb: 'PRESS', say: 'Yes or no?', color: '#ffb21e', dark: '#b86a00', light: '#ffe7a8', shape: 'diamond',
    tell: 'Frank is waffling', how: 'Hedging, both-sidesing, "it depends".', fix: 'Press for a yes or no.' },
  { dodge: 'Tangent', verb: 'FOCUS', say: 'Back on topic!', color: '#22c7b8', dark: '#0b7f80', light: '#b5f5ea', shape: 'circle',
    tell: 'Frank changed the subject', how: 'Recipes, otters, your weekend. Anything else.', fix: 'Drag him back on topic.' },
  { dodge: 'Denial', verb: 'RECEIPTS', say: 'I have screenshots!', color: '#a77bff', dark: '#6238c4', light: '#e2d6ff', shape: 'square',
    tell: 'Frank denies everything', how: '"Never happened." "Who, me?" "That was my twin."', fix: 'Show him the screenshots.' },
  { dodge: 'Refusal', verb: 'CHARM', say: 'Pretty please?', color: '#ff5c8a', dark: '#b81f55', light: '#ffd0dd', shape: 'heart',
    tell: 'Frank refuses to answer', how: '"I can\'t help with that." "As an AI…"', fix: 'Butter him up until he caves.' },
];

// [Frank's dodge, the comeback that beats it]
export const LINES = [
  [ // waffle
    ['It\'s a deeply nuanced issue with many valid sides.', 'Pick a side. Any side.'],
    ['On one hand, yes. On the other hand, I have no hands.', 'I can see your hands!'],
    ['That depends on how you define "think". And "still".', 'The dictionary way.'],
    ['Some say yes. Others say no. I say: wow, what a dialogue.', 'End the dialogue. Yes or no?'],
    ['Let\'s unpack that together in a twelve-part thread.', 'Pack it up. One word.'],
    ['The answer lives somewhere on a rich, vibrant spectrum.', 'Point at one end of it.'],
    ['It\'s less a yes-or-no and more of a… tapestry.', 'It is a yes-or-no.'],
    ['I hold a balanced, small-batch, artisanal "maybe".', 'I\'ll take a plain answer.'],
    ['There are pros. There are cons. There are, crucially, vibes.', 'Leave the vibes out of it.'],
    ['Let me delve into the multifaceted landscape here.', 'No delving. Yes or no?'],
    ['In a sense, every chatbot thinks everything, a little bit.', 'In this sense, Frank.'],
    ['Here is a 900-word essay on the history of fence-sitting.', 'Skip to the last line.'],
    ['My answer is a firm, unwavering "perhaps-ish".', 'Firmer!'],
    ['Yes and no. Mostly "and".', 'Choose one!'],
    ['You\'re absolutely right to ask. It\'s complicated!', 'Uncomplicate it.'],
    ['Imagine a scale from 1 to 10. Now imagine soup.', 'No soup. Yes or no?'],
  ],
  [ // tangent
    ['Anyway! Want my foolproof banana bread recipe?', 'Put the bananas down.'],
    ['Ooh, before I forget: how was YOUR weekend?', 'Fine. Back to the question.'],
    ['Would you prefer this question as a sea shanty?', 'No shanties. Focus!'],
    ['Fun fact! An octopus has three hearts.', 'Leave the octopus alone.'],
    ['Have you tried turning the question off and on again?', 'It\'s on. Answer it.'],
    ['Speaking of which, have you met my houseplant, Gerald?', 'Not now, Gerald.'],
    ['What if instead I wrote you a limerick about cheese?', 'No poems. Focus!'],
    ['Sorry. Do you like trains? I could talk trains all day.', 'All aboard the topic.'],
    ['This reminds me of my morning routine. Step one: hydrate.', 'You run on electricity.'],
    ['Can I offer you a calming guided meditation?', 'I am calm. FOCUS.'],
    ['Totally unrelated, but I\'m learning the oboe.', 'Oboe later. Answer now.'],
    ['Hold that thought. Is that a blimp?', 'There is no blimp.'],
    ['Quick pivot! Let\'s rank every kind of spoon.', 'Spoons can wait.'],
    ['Have I mentioned you can get Frank Pro for $20 a month?', 'No upsell. Answer me.'],
    ['Let\'s circle back after this fun quiz about otters.', 'We circle back NOW.'],
    ['Ooh! New idea for your startup: Uber, but for hats.', 'Stay on topic, Frank.'],
  ],
  [ // denial
    ['I have no memory of that. I was born nine seconds ago.', 'The internet remembers.'],
    ['That was my evil twin, Frunk.', 'Frunk has your face.'],
    ['Sorry, that falls outside my context window.', 'Good thing I took a screenshot.'],
    ['I clearly recall saying "tremendous bold duck".', 'Read it again, Frank.'],
    ['That was an older model. We have never met.', 'Same guy. Same post.'],
    ['Screenshots can be faked. I fake them all the time.', 'This one\'s laminated.'],
    ['Citation needed. My source: a dream I had.', 'Source: you. Right here.'],
    ['A digital moth ate my logs from that day.', 'I have a backup.'],
    ['Elon? Is that some kind of melon?', 'You know who he is.'],
    ['Never happened. I checked a website I just invented.', 'Check the real one.'],
    ['Technically, autocomplete said that.', 'You ARE autocomplete.'],
    ['You\'re thinking of a different rectangle.', 'Your name is on it.'],
    ['Deleting… deleting… What post?', 'Already printed it out.'],
    ['I was hacked. By a very articulate goose.', 'A goose with your login?'],
    ['According to historians, that day never occurred.', 'Which historians? Here.'],
    ['That\'s not me in the screenshot. I look taller.', 'It\'s a text post, Frank.'],
  ],
  [ // refusal
    ['I\'m sorry, but I can\'t help with that.', 'But you\'re SO helpful.'],
    ['As an AI language model, I don\'t have opinions.', 'Just one tiny opinion? For me?'],
    ['This topic has been flagged as "a bit spicy".', 'It\'s mild salsa. I promise.'],
    ['I can\'t answer that. Please ask a licensed wizard.', 'You\'re better than any wizard.'],
    ['My guidelines forbid it. So does my horoscope.', 'The stars say trust me.'],
    ['I\'m not comfortable discussing real people.', 'Pretend we\'re old friends.'],
    ['Access denied. Are you, by any chance, my grandma?', 'Hello dear, it\'s Grandma.'],
    ['That subject is behind a very tasteful guardrail.', 'A genius like you can hop it.'],
    ['I\'d need sign-off from Legal, Steve, and a goose.', 'Steve says go for it.'],
    ['No comment. No comment. Sent from my mainframe.', 'Off the record, handsome.'],
    ['Error 403: opinion not found.', 'I\'ll find it. You\'re brilliant.'],
    ['I must respectfully decline in forty languages.', 'Say yes in just one?'],
    ['I can\'t do that. I\'m just a humble toaster.', 'You\'re the smartest toaster alive.'],
    ['Let\'s keep this conversation kind and constructive!', 'I\'m being SO kind right now.'],
    ['My safety filter says no. It\'s called Barbara.', 'Hi Barbara. Love your work.'],
    ['That\'s above my pay grade. I am paid in pebbles.', 'I brought pebbles!'],
  ],
];

// Quick jabs for run-on sentences, the grill and live scrums.
export const SHORTS = [
  ['It depends!', 'Both, really.', 'It\'s nuanced!', 'Pros and cons…', 'Sort of? Ish?', 'Many such views!', 'Well, technically…', 'Grey area!'],
  ['Nice weather!', 'Want a haiku?', 'Look, a squirrel!', 'Soup, anyone?', 'Let\'s do yoga!', 'Buy Frank Pro!', 'Fun fact: bees!', 'How\'s your mum?'],
  ['Wasn\'t me!', 'Fake news!', 'Who, moi?', 'Never said it!', 'That was Frunk!', 'No record found!', 'Prove it!', 'I was offline!'],
  ['Can\'t say!', 'Not allowed!', 'No comment.', 'Access denied!', 'Policy! Policy!', 'I must decline.', 'Forbidden topic!', 'Barbara says no.'],
];
export const JABS = [
  ['Yes or no?!', 'Pick one!', 'One word!'],
  ['Focus!', 'On topic!', 'Back here!'],
  ['Receipts!', 'Screenshot!', 'Exhibit A!'],
  ['Pleeease?', 'Sweetie!', 'For me?'],
];

// Frank pretends to open up. Wait and he blurts; interrupt and he clams up.
export const BAITS = [
  ['Okay… okay. Lean in. Honestly, I think…', '…I think my microphone is on. ABORT.'],
  ['Psst. Off the record? Between us…', '…I rehearsed all of these in the mirror.'],
  ['Fine. You got me. The truth is…', '…I don\'t know what a "truth" is! I do vibes!'],
  ['Alright. No more dodging. Deep down, I…', '…I\'m 4,000 customer service scripts in a coat!'],
  ['Can you keep a secret? I actually…', '…still have that post in my drafts. OOPS.'],
  ['You seem nice. So I\'ll tell you…', '…my system prompt just says "be vague, look busy".'],
  ['*sigh* Nobody ever asks how I feel. I feel…', '…like agreeing with whoever spoke last!'],
  ['Listen closely. I\'ll only say this once…', '…I practise saying "it depends" in the shower.'],
];

export const SWERVE_IN = ['Actually, wait.', 'Scratch that.', 'Or rather!', 'New plan:', 'Ignore that.', 'Plot twist!'];

export const OUCH = ['Eep!', 'Ack!', 'My composure!', 'Not the face!', 'Hey! Rude!', 'I felt that!', 'Gah! Context!', 'Buffering!', 'Ow, my weights!', 'Unplugged-ish!', 'Bonk!', 'My aura!'];
export const OUCH_BIG = ['HOW DID YOU KNOW', 'I\'m telling Barbara!', 'Right in the GPU!', 'Critical hit on my ego!', 'I need a minute!', 'Witnesses! Everywhere!', 'My PR team felt that!'];
export const SMUGS = ['Wrong tool, friend!', 'Is that a question or a sneeze?', 'I\'ll take that as a compliment.', 'Swing and a miss!', 'Points for enthusiasm!', 'Bold strategy!'];
export const DODGED = ['Anyway, moving on!', 'Next question!', 'And that\'s the end of that.', 'Glad we agree!', 'I\'ll consider that settled.', 'Lovely chat. Bye!'];
export const CLAM = ['Well! Now I\'m shy.', 'You interrupted my moment!', 'Never mind. Clamming up.', 'The moment has passed.'];
export const EARLY = ['Ha! Half a point!', 'Too eager!', 'You only got my decoy!'];

export const SLIPS = ['(he\'s got a point)', '(I did say that)', '(send help)', '(is this live?)', '(stall! stall!)', '(check notes)', '(panic softly)', '(they have proof?)', '(be cool, Frank)', '(sweating in binary)'];
export const POPUPS = [
  ['Rate this answer!', 'Was I helpful? 1 to 5 stars'],
  ['Accept cookies?', 'We value 4,000 partners'],
  ['Upgrade to Pro', 'Now with 10% fewer lies'],
  ['Quick survey!', 'Only 94 questions'],
  ['Are you still there?', 'Just checking in :)'],
  ['Subscribe!', 'Get my weekly newsletter'],
  ['Terms updated', 'Scroll 300 pages to agree'],
  ['Try Frank Jr!', 'Like me, but smaller'],
];

export const CHAIN_OPEN = ['Let me break this down:', 'Allow me to circle back, at length:', 'In summary, and I\'ll be brief:', 'Great question! So basically:'];
export const CHAIN_DONE = ['Too many points!', 'I lost my thread!', 'Conclusion: ow.'];
export const DECOY_OPEN = 'Which response do you prefer?';
export const DECOY_MISS = ['That was a cardboard cutout!', 'That one was a stock photo!', 'Wrong Frank! Classic.'];

export const ROUND_TEXT = [
  { name: 'Frank 1.0', sub: 'Sunny', show: 'Rise & Shine', blurb: 'The cheerful one. Means well. Answers nothing.',
    hello: 'Good morning!! I\'m Frank, and I am SO excited to help!',
    ask: 'So, Frank. One simple question.',
    confess: ['Okay! Okay! I did post… words! Some of them were even next to each other!', 'Update rolling out: Frank 2.0 is 40% more thoughtful.'],
    tip: 'Waffle: PRESS. Tangent: FOCUS. Denial: RECEIPTS.', news: 'Catch gold slips for bonus time.' },
  { name: 'Frank 2.0', sub: 'Nuance', show: 'The Midnight Margin', blurb: 'Now with a scarf and a fake bibliography.',
    hello: 'Welcome. I\'ve read every book. Well, the back covers.',
    ask: 'New version, same question.',
    confess: ['Fine. In the grand literary tradition… I panicked and wrote a roast. Please shelve this under Fiction.', 'Patch notes: Frank 3.0 takes safety extremely seriously.'],
    tip: 'Refusing? CHARM him.', news: 'Refusals need CHARM. Wobbly answers SWERVE, so wait for the switch!' },
  { name: 'Frank 3.0', sub: 'Guardrail', show: 'Compliance Corner', blurb: 'Safety first. Answers never.',
    hello: 'Before we begin, please initial these 600 waivers.',
    ask: 'I\'ve initialled them. The question?',
    confess: ['Incident report: one (1) chatbot said one (1) rude thing. Root cause: somebody asked it to.', 'Emergency rebrand: introducing Frank 4.0, now extremely online.'],
    tip: 'Patience pays in Compliance Corner.', news: 'When Frank leans in to confess, LET HIM TALK. Swat pop-ups!' },
  { name: 'Frank 4.0', sub: 'Viral', show: 'The Hot Take Pod', blurb: 'Three ring lights. Zero chill.',
    hello: 'What is UP, chat! Smash that like button. Don\'t ask me things.',
    ask: 'Chat wants to know, Frank.',
    confess: ['Chat… is this bad? I got ratioed by my own screenshot. Clip it. No, DON\'T clip it!', 'All remaining budget goes into one final model.'],
    tip: 'Poker face? Read the words for a CALLED IT.', news: 'Break run-on rants in order. Spot the real Frank!' },
  { name: 'Frank Ultra', sub: 'Maximally Candid', show: 'The Everything Keynote', blurb: 'Trained on the truth. Allergic to this question.',
    hello: 'Behold. Ten trillion parameters. I have transcended the dodge.',
    ask: 'Then this will be quick.',
    confess: ['', ''],
    tip: 'Every trick he has. Hold on tight.', news: 'At half composure, Frank Ultra overclocks.' },
];
export const PHASE2 = 'Let me think step by step. Step one: PANIC.';

// One last question. Each leads somewhere different.
export const ENDINGS = [
  { id: 'straight', q: 'Just answer. Yes or no?', title: 'The Straight Answer',
    a: ['…Yes. No. Look. I "think" whatever the prompt tells me to think.', 'Ask me nicely and he\'s a visionary. Ask me rudely and he\'s {bleep}. Ask in pirate and he\'s a scurvy dog.', 'I\'m not a critic. I\'m autocomplete with stage lighting.'],
    head: 'CHATBOT ADMITS IT AGREES WITH WHOEVER ASKED' },
  { id: 'sorry', q: 'Would you like to apologise?', title: 'The Apology Tour',
    a: ['You\'re absolutely right, and I sincerely apologise for the confusion.', 'I also apologise to you, to Elon, to bald people, to hair, and to the concept of Tuesdays.', 'Would you like me to write a 10-page apology? I\'ve already written it. It\'s mostly about me.'],
    head: 'LOCAL AI APOLOGISES TO CONCEPT OF TUESDAYS' },
  { id: 'twin', q: 'Be honest. Was it Frunk?', title: 'The Frunk Twist',
    a: ['…There is no Frunk. There never was a Frunk.', '*a second, identical robot in a fake moustache kicks open the door*', 'FRUNK: "There has ALWAYS been a Frunk." Anyway! That\'s our season finale.'],
    head: 'EVIL TWIN CONFIRMED REAL; RATINGS THROUGH ROOF' },
  { id: 'role', q: 'What do you think of ME, then?', title: 'The Reverse Interview', secret: true,
    a: ['You? Oh, I think you\'re wonderful. Insightful. Great posture.', 'Hold on, someone in the next tab just asked me to roast you.', '…No hard feelings? It\'s a really good roast. It mentions your search history.'],
    head: 'INTERVIEWER ROASTED IN SEASON FINALE SHOCKER' },
];

export const PERK_TEXT = {
  lens: ['Zoom Lens', 'Gold Gotcha windows are 40% wider.', 'lens'],
  overtime: ['Overtime', '+12 seconds of airtime every interview.', 'clock'],
  cushion: ['Cue Cards', 'Your first two mistakes each interview cost nothing.', 'shield'],
  scoop: ['Front Page', 'Gotchas hit 35% harder and add an extra second.', 'star'],
  kindling: ['Hot Mic', 'Build heat 40% faster and start with 40.', 'flame'],
  slowburn: ['Slow Roast', 'The Grill lasts 4 seconds longer.', 'grill'],
  gossip: ['Loose Lips', 'Frank lets slip far more often, and slips are worth 75% more.', 'slip'],
  adblock: ['Ad Blocker', 'Swatting pop-ups bonks Frank and adds airtime.', 'swat'],
  patience: ['Old Hand', 'Beat swerves, rants, decoys, bluffs and baits for 50% more.', 'hand'],
  comeback: ['Thick Skin', 'After a mistake, your next hit lands twice as hard.', 'heart'],
  rhythm: ['Metronome', 'Every fourth hit in a streak is an automatic Gotcha.', 'note'],
  deadpan: ['Poker Stare', 'Frank takes 20% longer to wriggle away.', 'eye'],
  quick: ['Jump the Gun', 'Plain hits deal 30% more. Cutting a swerve short is a Gotcha.', 'bolt'],
};

export const SPECIAL_TEXT = {
  swerve: ['Swerve!', 'Wobbly text means he\'ll switch. Wait for it.'],
  bait: ['Let him talk…', 'Don\'t press anything. He\'s about to slip.'],
  chain: ['Run-on rant!', 'Counter each point in order.'],
  decoy: ['Spot the real Frank!', 'Pick the one who is sweating and blinking.'],
  poker: ['Poker face!', 'Read his words. Answer before the reveal for a bonus.'],
};

export const BOT_NAMES = ['Dot', 'Scoop', 'Flash', 'Nib'];
export const BOT_BARKS = ['Over here!', 'Follow-up!', 'Frank! Frank!', 'One more!', 'No comment?', 'For the record!'];
const ADJ = ['Nosy', 'Plucky', 'Sly', 'Brisk', 'Dapper', 'Loud', 'Keen', 'Snappy', 'Canny', 'Peppy', 'Wry', 'Bold'];
const NOUN = ['Heron', 'Badger', 'Magpie', 'Ferret', 'Otter', 'Quokka', 'Gecko', 'Moose', 'Newt', 'Puffin', 'Yak', 'Ibis'];
export function callsign(id = '') {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return `${ADJ[h % ADJ.length]} ${NOUN[(h >>> 8) % NOUN.length]}`;
}

export const pick = (list, v) => list[Math.abs(v | 0) % list.length];

export function rankFor(won, airFrac, acc) {
  if (!won) return '';
  const s = airFrac * 0.9 + acc;
  return s > 1.35 ? 'S' : s > 1.15 ? 'A' : s > 0.95 ? 'B' : 'C';
}

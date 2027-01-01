// Words. Everything either caricature says here is invented for the joke.

export const TITLE = 'Ludicrous Compute';

export const VENUE_TEXT = [
  { name: 'Keynote Arena', bench: 'Vibe Check 101', blurb: 'A live audience, two founders and a suspiciously large pile of GPUs.',
    tip: 'Grab GPUs, then haul them to your blue pad.', twist: 'Dario brought a clipboard.' },
  { name: 'Dusty Flats Megacluster', bench: 'Competitive Arithmetic', blurb: 'Built in record time. The conveyor belts have opinions.',
    tip: 'Conveyor belts carry you and the chips. They reverse every few seconds.', twist: 'New: The Long Essay. Sidestep the scroll!' },
  { name: 'Fog City Rooftop', bench: 'Extreme Code Golf', blurb: 'Startup weather: 60% fog, 40% pitch decks.',
    tip: 'Run over the green pads for a burst of speed and a free boost.', twist: 'New: Extended Thinking. Post at Dario to interrupt!' },
  { name: 'Frostbyte Server Farm', bench: 'Cold Reasoning Eval', blurb: 'Free cooling. Treacherous flooring.',
    tip: 'Ice is slippery. Dario brought a subagent.', twist: 'New: Polite Refusal. Post at the bubble to pop it.' },
  { name: 'Orbital Data Center', bench: "Humanity's Last Pop Quiz", blurb: 'The latency is terrible. The view is incredible.',
    tip: 'Low gravity in the middle. Chips drift, and so do you.', twist: 'The final. Dario has read every book. Twice.' },
];

export const MOVE_TEXT = [
  { name: 'Safety Review', hint: 'Step out of the circle, or boost!', caught: 'Under review!', why: 'Safety Reviews kept catching you. Boost out when the circle locks.' },
  { name: 'Guardrail', hint: 'Boost to hop over guardrails!', caught: '', why: '' },
  { name: 'The Long Essay', hint: '15,000 words incoming. Sidestep!', caught: 'Lost in footnotes!', why: 'You got lost in the footnotes. Step sideways out of the paper lane.' },
  { name: 'Rate Limit', hint: 'Error 429: slow zone. Walk around it.', caught: '', why: '' },
  { name: 'Extended Thinking', hint: 'Post at Dario to interrupt his thinking!', caught: '', why: 'Dario finished his deep thoughts. Post at him while he ponders.' },
  { name: 'Polite Refusal', hint: 'Those chips are off limits. Post to pop it!', caught: '', why: '' },
];

export const PERK_TEXT = {
  tank: { name: 'Extra Booster', desc: '+1 boost charge.', icon: 'boost' },
  magnet: { name: 'Tractor Beam', desc: 'Pull in chips from almost twice as far.', icon: 'magnet' },
  thread: { name: 'Post a Thread', desc: 'Each post flies out as a fan of extra posts.', icon: 'thread' },
  compound: { name: 'Scaling Laws', desc: 'Reach every haul multiplier one chip sooner.', icon: 'chart' },
  courier: { name: 'Rocket Courier', desc: 'Boosting ships three carried chips straight home.', icon: 'rocket' },
  shield: { name: 'Plot Armour', desc: 'Ignore the first mishap of every round.', icon: 'shield' },
  viral: { name: 'Main Character', desc: 'Hype builds 20% faster. Going viral lasts 3s longer.', icon: 'fire' },
  poach: { name: 'Talent Magnet', desc: 'Snag two more chips, from further away.', icon: 'hand' },
  dodge: { name: 'Lucky Escape', desc: 'Every close call drops two bonus GPUs.', icon: 'clover' },
  rapid: { name: 'Very Online', desc: 'Post cooldown is 40% shorter.', icon: 'clock' },
  hauler: { name: 'Heavy Lift', desc: 'Big hauls barely slow you. Carry four more.', icon: 'truck' },
  slipstream: { name: 'Full Throttle', desc: 'Boosts travel 45% further and sweep up more.', icon: 'wind' },
};

export const POSTS = ['!!', 'True', 'Wow', 'Interesting', 'Noted', 'Big if true', 'Exactly', 'Hmm', 'Accurate', 'Indeed', 'Wild', '100%', 'Real', 'Soon™', 'Checks out', 'Make it so'];

export const LINES = {
  elon: {
    start: ['Gonna need a bigger rocket.', 'Two weeks. Maybe less.', 'This is probably a simulation.', 'Maximum compute. Let\'s go.', 'I brought a backup rocket.'],
    big: ['Now THAT is a cluster.', 'Exponential, baby!', 'Chart goes up and right!', 'More! More GPUs!'],
    snag: ['Yoink. Finders keepers.', 'Thanks for holding that!', 'Mine now. Great chip.'],
    viral: ['I\'m trending!', 'The algorithm loves me!', 'Ludicrous mode!'],
    dodge: ['Too slow!', 'Can\'t review what you can\'t catch.', 'Not today, clipboard.'],
    caught: ['Who put that there?', 'Ugh. Meetings.', 'Is this a terms of service?'],
    win: ['Next stop: Mars!', 'Told you. Two weeks.', 'Good game! Rematch on Mars?', 'To the moon. Then Mars.'],
    lose: ['Best of three?', 'That was a test flight.', 'Rapid unscheduled learning.'],
  },
  dario: {
    start: ['Let\'s be thoughtful about this.', 'I prepared some remarks. 90 pages.', 'May the best-scaled model win.', 'I have a few safety concerns.', 'Good luck! Genuinely.'],
    review: ['Quick safety review!', 'Let me check that for you.', 'Hold still for an eval.'],
    rail: ['A guardrail. For your own good.', 'Please respect the guardrail.', 'Safety first!'],
    essay: ['I wrote a short essay!', 'Have you read my blog?', 'Just a few thousand words.'],
    limit: ['You\'ve hit your rate limit.', 'Please try again shortly.', 'Usage cap reached!'],
    think: ['Let me think step by step…', 'Hmm. Reasoning…', 'Considering the implications…'],
    refuse: ['I can\'t help with that.', 'I\'d prefer you didn\'t.', 'Those are behind a policy.'],
    distract: ['Wait, I need to reply to this.', 'Well, actually…', 'That lacks nuance!'],
    broke: ['I lost my train of thought!', 'And I was on step 400!'],
    snag: ['Hey! I was scaling that!', 'That\'s not very aligned.', 'Rude. Impressive, but rude.'],
    big: ['The scaling laws hold!', 'Predictable, really.', 'Smoothly improving.'],
    phase2: ['Okay. Deploying more subagents.', 'Time for the extended edition.'],
    win: ['Good game. I\'ll write it up.', 'A thoughtful victory.'],
    lose: ['You\'re absolutely right!', 'Well played. Truly.', 'Fascinating result. Taking notes.', 'Rematch after peer review?'],
  },
};

export const LOOK_REQ = [
  null,
  { k: 'wins', n: 1, text: 'Win a round' },
  { k: 'cleared', n: 2, text: 'Clear round 2' },
  { k: 'cleared', n: 5, text: 'Win the cup' },
  { k: 'dodges', n: 15, text: '15 close calls' },
  { k: 'gold', n: 25, text: 'Grab 25 golden GPUs' },
];
export const lookOpen = (i, rec) => !LOOK_REQ[i] || (rec[LOOK_REQ[i].k] ?? 0) >= LOOK_REQ[i].n;

const A = ['Turbo', 'Quantum', 'Feral', 'Cosmic', 'Sneaky', 'Hyper', 'Velvet', 'Rogue', 'Mighty', 'Caffeinated', 'Parallel', 'Spicy'];
const B = ['Otter', 'Wombat', 'Falcon', 'Pickle', 'Badger', 'Comet', 'Yeti', 'Noodle', 'Gecko', 'Moose', 'Toaster', 'Walrus'];
export function callsign(id = '') {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0;
  return A[h % A.length] + ' ' + B[(h >>> 8) % B.length];
}
export const BOT_NAMES = ['Sim Elon', 'Backup Elon', 'Stunt Double', 'Elon (Beta)'];

export function rankFor(won, margin, caught) {
  if (!won) return '';
  if (margin > 0.5 && caught <= 1) return 'S';
  if (margin > 0.33) return 'A';
  if (margin > 0.15) return 'B';
  return 'C';
}

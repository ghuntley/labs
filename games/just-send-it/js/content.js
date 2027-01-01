// Words, places, prizes and people. Pure data.

export const TITLE = 'Just Send It!';

// Iffy is the small cloud of second thoughts that follows every racer.
export const IFFY = 'Iffy';

export const DISTRICTS = [
  {
    id: 'suburb', name: 'Snoozeville', sub: 'Monday, 7:02 a.m. The alarm never stood a chance.',
    walls: ['CHORES', 'TO-DO LIST', 'MAYBE LATER', 'READ MANUAL FIRST'],
    traps: ['JUNK MAIL', 'SMALL TALK', 'HOA MEETING'],
    doors: [['PANCAKES', 'WAFFLES', 'BOTH'], ['LEFT SOCK', 'RIGHT SOCK', 'NO SOCKS'], ['SHORTCUT', 'SCENIC', 'MYSTERY']],
    helpers: ['trampoline', 'mattress', 'flamingo', 'balloons'],
    ride: 'mower', crosser: 'sprinkler', roller: 'alarm', block: 'bins', hurdle: 'hose',
    gap: 'the Hendersons’ pool', mega: 'MEGA SEND: Over the whole cul-de-sac',
  },
  {
    id: 'office', name: 'Synergy Plaza', sub: 'This jump could have been an email.',
    walls: ['RED TAPE', 'Q3 ROADMAP', 'INBOX (9,999)', 'SYNERGY', 'COMPLIANCE'],
    traps: ['QUICK SYNC', 'REPLY ALL', 'TRUST FALL'],
    doors: [['PLAN A', 'PLAN B', 'PLAN Z'], ['PIVOT', 'SCALE', 'DISRUPT'], ['HIRE ME', 'PROMOTE ME', 'FUND ME']],
    helpers: ['chair', 'copier', 'airplane', 'balloons'],
    ride: 'chairride', crosser: 'cart', roller: 'emails', block: 'cabinet', hurdle: 'cable',
    gap: 'the atrium', mega: 'MEGA SEND: Out of the boardroom, into the weekend',
  },
  {
    id: 'beach', name: 'Costa Bravado', sub: 'Forgot the sunscreen. Brought the confidence.',
    walls: ['SANDCASTLE', 'NO DIVING', 'TERMS OF USE', 'GIFT SHOP'],
    traps: ['TIMESHARE PITCH', 'WET CEMENT', 'GROUP PHOTO'],
    doors: [['SURF', 'SNACKS', 'NAP'], ['TACOS', 'CHURROS', 'MYSTERY MEAT'], ['CANNONBALL', 'BELLY FLOP', 'SWAN DIVE']],
    helpers: ['whale', 'pelican', 'floatie', 'kite'],
    ride: 'jetski', crosser: 'crab', roller: 'beachball', block: 'kiosk', hurdle: 'net',
    gap: 'the harbour', mega: 'MEGA SEND: Across the entire bay',
  },
  {
    id: 'mesa', name: 'Moonshot Mesa', sub: 'The committee said it would take 6–8 quarters.',
    walls: ['DOUBT', 'RISK MATRIX', 'PLAN B', 'NOT INVENTED HERE'],
    traps: ['FOCUS GROUP', 'PEER REVIEW', 'STEERING COMMITTEE'],
    doors: [['ROCKET', 'CANNON', 'BIG SPRING'], ['MARS', 'MOON', 'LUNCH'], ['LAUNCH', 'LAUNCH!', 'LAUNCH!!']],
    helpers: ['ufo', 'eagle', 'rocketpig', 'satellite'],
    ride: 'rocketcar', crosser: 'tumble', roller: 'boulder', block: 'mesaRock', hurdle: 'pipe',
    gap: 'Certain Doom Canyon', mega: 'FINAL SEND: Straight through Iffy',
  },
];

// What the universe provides when you commit.
export const HELPERS = {
  trampoline: { name: 'Trampoline', quip: 'A trampoline. Obviously.' },
  mattress: { name: 'Mattress truck', quip: 'Mattress delivery. Perfect timing.' },
  flamingo: { name: 'Inflatable flamingo', quip: 'The flamingo believes in you.' },
  balloons: { name: 'Balloon bunch', quip: 'Somebody let go of a birthday.' },
  chair: { name: 'Executive chair', quip: 'Ergonomic. Airborne.' },
  copier: { name: 'Flying copier', quip: 'PC LOAD LETTER. Also, it flies.' },
  airplane: { name: 'Paper aeroplane', quip: 'Folded from the 400-page plan.' },
  whale: { name: 'Whale', quip: 'A whale. Don’t ask.' },
  pelican: { name: 'Pelican', quip: 'First class, pelican.' },
  floatie: { name: 'Bouncy ring', quip: 'Structural integrity: festive.' },
  kite: { name: 'Stunt kite', quip: 'The wind owes you one.' },
  ufo: { name: 'UFO', quip: 'Aliens respect confidence.' },
  eagle: { name: 'Eagle', quip: 'This eagle has a permit for this.' },
  rocketpig: { name: 'Rocket pig', quip: 'They said “when pigs fly”.' },
  satellite: { name: 'Satellite', quip: 'Redirected a satellite. It’s fine.' },
  pigeon: { name: 'One tired pigeon', quip: 'One pigeon. It’s doing its best.' },
};

export const PRAISE = {
  fearless: ['FEARLESS!', 'ZERO HESITATION!', 'PURE INSTINCT!', 'SENT IT!!', 'NO NOTES!', 'INSTANT CLASSIC!'],
  sent: ['SENT IT!', 'NICE!', 'COMMITTED!', 'GOOD CALL!', 'YEEHAW!'],
  scrappy: ['COUNTS!', 'CLOSE ENOUGH!', 'IT WORKED?!'],
  late: ['…EVENTUALLY.', 'FINALLY!', 'ONLY MOSTLY LATE'],
};

export const DOOR_PRIZES = [
  'Free tacos!', 'You got the job!', 'Shortcut!', 'They said yes!', 'Nailed the high note!',
  'It’s a party!', 'Found $20!', 'Great parking!', 'Nailed the landing!', 'Best meal ever!',
  'Standing ovation!', 'New best friend!',
];

export const BUTTONS = [
  'Confetti budget: spent', 'You bought a boat', 'Surprise parade!', 'CEO by lunchtime',
  'Adopted 40 penguins', 'The beat drops', 'Free samples forever', 'You invented a holiday',
];

export const TRAP_LINES = ['Let’s circle back…', 'Per my last email…', 'Can everyone see my screen?', 'Let’s take this offline…', 'Quick pre-meeting?', 'Have you read the terms?'];

// Iffy's fretting, by situation.
export const IFFY_LINES = {
  start: ['We could still go home.', 'I have prepared 90 slides on why not.', 'Did you stretch? I didn’t see you stretch.'],
  warn: ['That gap looks… gappy.', 'Let’s form a subcommittee.', 'Have we modelled this?', 'What would a spreadsheet do?', 'I’m getting a bad forecast.', 'Maybe sleep on it?', 'Is there a handrail?'],
  stall: ['Calculating wind resistance…', 'Let me check 400 reviews first.', 'Pros: glory. Cons: see attached.', 'We should sleep on it. Twice.', 'I’ll draft a pros and cons list.', 'What if the ground is a metaphor?', 'Have you considered not?', 'Let’s run one more simulation.'],
  waffle: ['Left? Right? Left? I love this.', 'Yes. Weigh it up. Take a week.', 'Ooh, compare them again.'],
  shocked: ['That should NOT have worked.', 'I demand a recount.', 'Beginner’s luck. Forty times.', 'Where did the whale come from?!', 'My model! My beautiful model!', 'This violates several graphs.', 'Stop enjoying this!', 'I’m filing a complaint.'],
  smug: ['Told you.', 'See? Thinking hurts less.', 'Put it in the post-mortem.', 'Should’ve workshopped it.'],
  full: ['TOO MUCH CONFIDENCE!', 'I need to lie down.', 'This is not in the forecast!'],
  idle: ['Just checking you’re still worried.', 'I brought a backup worry.', 'Fun fact: 60% of fun facts—'],
  boss: ['YOU WILL FILL IN THE FORM!', 'NOBODY LEAVES WITHOUT A PLAN!', 'I’VE SCHEDULED A MEETING ABOUT THIS!'],
  beaten: ['…okay. That was pretty cool.'],
};

export const OVERTHINK = [
  'v = d/t ± vibes', 'P(ok) = 0.12', 'risk²', 'synergy?', 'what if??', 'n = 1', 'ROI unclear', 'σ = 4.7',
  'but why', 'cf. appendix F', 'expected value…', 'draft v38', 'ask the group chat', 're-read email', 'google it twice',
];

export const PERKS = {
  tailwind: { name: 'Tailwind', text: '+8% speed', icon: 'wind' },
  pogo: { name: 'Pogo Shoes', text: 'Easier, richer air chains', icon: 'spring' },
  magnet: { name: 'Spark Magnet', text: 'Pull in every spark', icon: 'magnet' },
  shoulders: { name: 'Big Shoulders', text: 'Smash walls without pressing', icon: 'shield' },
  bubble: { name: 'Bubble Wrap', text: 'Ignore one hit per leg', icon: 'bubble' },
  hype: { name: 'Hype Horn', text: '+40% vibes from everything', icon: 'horn' },
  showboat: { name: 'Showboat', text: 'Combos climb faster', icon: 'star' },
  phoenix: { name: 'Short Memory', text: 'Mistakes barely dent your combo', icon: 'feather' },
};

// Racers: carefree critters in homemade stunt gear. `need` is medals earned.
export const SKINS = [
  { id: 'biscuit', name: 'Biscuit', kind: 'dog', blurb: 'Has never once checked the depth.', fur: '#f0a94b', fur2: '#fff0d4', suit: '#ff4b3e', trim: '#ffd23f', cape: '#2f7bff', need: 0 },
  { id: 'mochi', name: 'Mochi', kind: 'capy', blurb: 'Unbothered at any altitude.', fur: '#b97a4a', fur2: '#8a5530', suit: '#18b5a4', trim: '#fff3c4', cape: '#ff8a3d', need: 0 },
  { id: 'ember', name: 'Ember', kind: 'fox', blurb: 'Skips the tutorial. Every time.', fur: '#ff7a2e', fur2: '#fff4e8', suit: '#6c4dff', trim: '#6ff5d0', cape: '#ffcf33', need: 0 },
  { id: 'gus', name: 'Gus', kind: 'frog', blurb: 'Leap first. The pond will turn up.', fur: '#6fcf4a', fur2: '#e4f7a8', suit: '#ff4f9a', trim: '#ffffff', cape: '#ffd23f', need: 2 },
  { id: 'pebble', name: 'Pebble', kind: 'penguin', blurb: 'Told he can’t fly. Didn’t listen.', fur: '#34405e', fur2: '#ffffff', suit: '#ffb000', trim: '#ff4b3e', cape: '#27c4f5', need: 4 },
  { id: 'clover', name: 'Clover', kind: 'bunny', blurb: 'Bought the motorcycle on the spot.', fur: '#f4eef8', fur2: '#ffb3cf', suit: '#2f80ff', trim: '#ffe14d', cape: '#ff5a7a', need: 6 },
  { id: 'bao', name: 'Bao', kind: 'panda', blurb: 'Ordered one of everything.', fur: '#fbfbf6', fur2: '#2c2a36', suit: '#ef3b5d', trim: '#ffe14d', cape: '#35c98a', need: 8 },
  { id: 'nova', name: 'Nova', kind: 'cat', blurb: 'Nine lives, zero regrets.', fur: '#9a8cc4', fur2: '#efe9ff', suit: '#f4f4ff', trim: '#ff7a00', cape: '#b44dff', need: 10 },
];

export const BOTS = [
  { name: 'Leaps Linda', skill: 0.78, dither: 0.03 },
  { name: 'Cannonball Cal', skill: 0.64, dither: 0.05 },
  { name: 'Wahoo Wanda', skill: 0.56, dither: 0.1 },
  { name: 'Spreadsheet Steve', skill: 0.5, dither: 0.3 },
  { name: 'Maybe Marvin', skill: 0.45, dither: 0.4 },
  { name: 'Gung-ho Greta', skill: 0.7, dither: 0.04 },
  { name: 'Footnote Fiona', skill: 0.58, dither: 0.22 },
];

export const EMOTES = ['SEND IT!', 'WOOHOO!', 'WATCH THIS!', 'NO REGRETS!'];

// Medals: checked against one run's stats. `bit` is the storage position.
export const MEDALS = [
  { id: 'finish', name: 'Sent It', text: 'Finish a race', test: r => r.finished },
  { id: 'podium', name: 'Podium Material', text: 'Finish in the top three', test: r => r.finished && r.place <= 3 },
  { id: 'win', name: 'Main Character', text: 'Win a race', test: r => r.finished && r.place === 1 },
  { id: 'fearless', name: 'Zero Hesitation', text: '12 fearless sends in one race', test: r => r.fearless >= 12 },
  { id: 'combo', name: 'Unbroken Vibe', text: 'Reach a ×4 combo', test: r => r.bestMult >= 4 },
  { id: 'chains', name: 'Frequent Flyer', text: 'Grab 12 helpers in one race', test: r => r.chains >= 12 },
  { id: 'full', name: 'Full Send', text: 'Go Full Send twice in one race', test: r => r.fulls >= 2 },
  { id: 'clean', name: 'Never Looked Down', text: 'Finish without overthinking once', test: r => r.finished && r.stalls === 0 },
  { id: 'think', name: 'Read the Manual', text: 'Overthink four times in one race', test: r => r.stalls >= 4 },
  { id: 'buttons', name: 'Do Not Press', text: 'Press 2 big red buttons in one race', test: r => r.buttons >= 2 },
  { id: 'boss', name: 'Forecast: Sunny', text: 'Burst Iffy before the finish', test: r => r.boss },
  { id: 'rich', name: 'Living Legend', text: 'Score 40,000 in one race', test: r => r.score >= 40000 },
];

export function epithet(r) {
  if (!r.finished) return 'Still deliberating';
  if (r.stalls >= 6) return 'Consultant (reformed)';
  if (r.stalls === 0 && r.fearless >= 12) return 'Living cannonball';
  if (r.chains >= 12) return 'Frequent flyer, no ticket';
  if (r.hits >= 8) return 'Indestructible optimist';
  if (r.place === 1) return 'Chair of Getting On With It';
  if (r.fearless >= 8) return 'Instinct merchant';
  return 'Promising sender';
}

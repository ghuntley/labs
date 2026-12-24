import { sizes } from './rules.js';

// The opening three files are deliberately fixed, including their order.
const opening = [
  { name: 'NextVidia', founder: 'Chad Seed', face: 0, business: 'The next Nvidia',
    pitch: 'Thirteen college dropouts. Pre-revenue, pre-product, pre-idea. We’re building the next Nvidia.',
    stage: 'Pre-idea · pre-product', revenue: 0, founders: '13 college dropouts', pedigree: 'Dorm 4B',
    round: 'Pre-seed', raise: '$2M', value: 20, diligence: 'Mom', burn: 13, lead: 'None', badge: 'None',
    quip: 'I’m not Y Combinator. I have standards.',
    excuse: 'We have a chip on each shoulder. That’s 26 chips already.' },
  { name: 'Brine Labs', founder: 'Marina Wells', face: 1, business: 'Saltwater → freshwater',
    pitch: 'We turn saltwater into freshwater. Raising an eight hundred million dollar Series L.',
    stage: 'Live product', revenue: 42, founders: '2 marine biologists', pedigree: 'Ex-WeWork',
    round: 'Series L', raise: '$800M', value: 4200, diligence: 'SEC', burn: 900, lead: 'Wet Ventures', badge: 'S14',
    quip: 'That’s a loser round. Not for me.',
    excuse: 'L stands for liquidity. Have you seen how much ocean there is?' },
  { name: 'PensionFi', founder: 'Sam Ledger', face: 2, business: 'Crypto for pensions',
    pitch: 'Crypto for pension savings. Ex-Alameda Research and FTX. The FBI already did our due diligence.',
    stage: 'Pre-product', revenue: 0, founders: '2 former traders', pedigree: 'Alameda Research + FTX',
    round: 'Seed', raise: '$3M', value: 24, diligence: 'FBI', burn: 99, lead: 'Cell Block C', badge: 'None',
    quip: 'If they’re in, I’m in.',
    excuse: 'They came to our house at 5 a.m. Nobody else showed that kind of conviction.' },
];

// The first files of each subsequent week introduce that week's paperwork.
const lessons = {
  52: [
    ['SliceCap', 'Equity on demand', 'Every founder keeps 55%. There are two of us. We don’t believe in dilution.', { cap: 110 }],
    ['Tender', 'Dating for VCs', 'Swipe right on a term sheet. If you both swipe left, we call it a soft circle.', { value: 50 }],
    ['Hype House', 'AI open houses', 'Our last valuation was done in a mirror, so it came out a little bigger.', { value: 48, secValue: 24 }],
  ],
  53: [
    ['Batch Mate', 'Accelerator badges', 'We’re YC W25. Please don’t zoom in on the logo. It’s still wet.', { badge: 'W25', registry: 'None' }],
    ['Returnly', 'Yield on refunds', 'We used to work at FTX. We’re in a much better place now. Miami.', { pedigree: 'Ex-FTX', diligence: 'SEC' }],
    ['Cellmate', 'Prison coworking', 'Former Alameda. We met our first enterprise customer at sentencing.', { pedigree: 'Ex-Alameda', diligence: 'FBI' }],
  ],
  54: [
    ['WarmIntro', 'GPU space heaters', 'This month’s cloud bill is a little high. On the plus side, we’ve heated Ohio.', { burn: 701 }],
    ['Seedless', 'Grapes as a service', 'We’re calling this a seed. Our lawyer is calling it something else.', { round: 'Seed', secRound: 'Series E' }],
    ['Ash & Co', 'Burn analytics', 'We burn exactly the legal limit. The last dollar goes to a guy who watches the meter.', { burn: 250 }],
  ],
  55: [
    ['PalmGrease', 'Frictionless deals', 'We’ve reserved a tiny bit of equity for your strategic silence.', { offer: 2 }],
    ['Followr', 'Crowdsourced leads', 'Seventy funds are waiting to follow you. No pressure, big guy.', { lead: 'You' }],
    ['Witness', 'Encrypted subpoenas', 'Ex-FTX. The FBI likes us so much they follow us everywhere.', { pedigree: 'Ex-FTX', diligence: 'FBI', stage: 'Pre-product', revenue: 0 }],
  ],
};

const pool = [
  ['Clippy AI', 'AI for AI wrappers', 'We wrap the wrappers. Think of us as the tortilla layer.'],
  ['Unsend', 'Regret infrastructure', 'We delete emails before the SEC reads them. It’s a race condition.'],
  ['AirBnBean', 'Fractional coffee', 'You own the bean. We keep the grounds and lease you the smell.'],
  ['HushFund', 'Stealth consulting', 'We’ve been in stealth for nine years. Even our employees don’t know.'],
  ['Sixth Day', 'Weekend payroll', 'We give founders another Monday. Customers have been begging us to stop.'],
  ['Couchbase', 'Remote furniture', 'Your couch is an underutilized asset. No offense.'],
  ['Grindset', 'Sleep replacement', 'Our wearable detects REM sleep and sends you a LinkedIn notification.'],
  ['Moat', 'Office defense', 'It’s a real moat. Our competitors can’t swim.'],
  ['Pigeon', 'Offline messaging', 'A bird can carry two USB drives. Do the bandwidth math.'],
  ['Exit Plan', 'Founder escape pods', 'You have six seconds between a bad earnings call and the board getting here.'],
  ['DadStack', 'Synthetic approval', 'An AI father who says he’s proud of you. Usage spikes on demo day.'],
  ['Sourdough', 'Yeast marketplace', 'Our starter has been growing organically since 1842.'],
  ['MicroPlas', 'Ocean supplements', 'If it’s already in your bloodstream, that’s product-market fit.'],
  ['Quiet Quit', 'Mouse motion SaaS', 'We make your status dot green. Our enterprise tier also types “agreed.”'],
  ['UpOnly', 'Chart rotation', 'If revenue falls, we rotate the chart. Our clients have never had a down quarter.'],
  ['B2Bee', 'Pollination APIs', 'The bees work for free. The difficult part was getting them to accept cookies.'],
  ['OatFi', 'Barista banking', 'Your latte is now a small business loan. Want to tip your lender?'],
  ['Ship It', 'Cardboard logistics', 'We ship boxes in other boxes. It’s recursive revenue.'],
  ['NotLegal', 'Automated fine print', 'We turn any contract into one long checkbox.'],
  ['Bagholder', 'Luggage futures', 'Your bags arrive in three to five business cycles.'],
  ['Napkin', 'Pitch deck hosting', 'We host the original napkin. The premium plan removes the grease.'],
  ['RentAFren', 'Social proof', 'Our bots come to your birthday. Our humans leave early so it looks real.'],
  ['DropTable', 'Database recycling', 'Nobody else is doing artisanal data loss at scale.'],
  ['Sunburn', 'Solar night lights', 'We’re profitable for twelve hours a day. Norway is complicated.'],
  ['FridgeGPT', 'Conversational ice', 'Our fridge will tell you why you’re really standing there.'],
  ['Pivot Pro', 'Strategy roulette', 'One spin and you’ve got a new vertical. Two spins and you’re back in crypto.'],
  ['Meet Meat', 'Lunch networking', 'You don’t eat with the founder. You eat during their pitch.'],
  ['Dead Air', 'Ad-supported silence', 'Every ten minutes we interrupt the silence to tell you who paid for it.'],
  ['Unicorn', 'Horse accessories', 'Our horn fits most ponies. Investors keep asking to see the stable.'],
  ['Cashmere', 'Wearable cash', 'Loose change is out. Our new sweater is legal tender in three airports.'],
  ['Ghost Ops', 'Founder delegation', 'We ghost your investors for you. Your free trial starts when we stop responding.'],
  ['Hard Fork', 'Smart tableware', 'It won’t let you eat until you’ve accepted our new terms.'],
];
const first = ['Ash', 'Devin', 'Kit', 'Elena', 'Parker', 'Max', 'Theo', 'Kai', 'Al', 'Min', 'Liv', 'Basil', 'Asha', 'June', 'Nico', 'Rae'];
const last = ['Bridge', 'Banks', 'Gross', 'Penny', 'Kwan', 'Patel', 'Series', 'Stone', 'Deal', 'Cash', 'Oh', 'Burns', 'West', 'Margin', 'Vest'];
const passes = ['Circle back when I’m dead.', 'I’ll let someone else have this life-changing opportunity.',
  'I see the vision. I’m closing my eyes.', 'I’m going to be a value-add by leaving.', 'I have to take another nap.',
  'Great story. Leave me out of the sequel.', 'That’s outside my comforter zone.'];
const wires = ['I’d like a board seat. Ideally a recliner.', 'I’ll put in five. Thousand. Let’s be very clear.',
  'I’m in. Please send the fleece in XL.', 'I like the margins. Especially mine.', 'Send the SAFE. Don’t call.',
  'That’s my entire thesis. And most of my checking account.', 'Finally. A reason to sit up slightly.'];
export function remark(deal, wire) {
  const lines = wire ? wires : passes;
  return deal.quip ?? lines[deal.face % lines.length];
}

function file(claim) {
  return { secRound: claim.round, secValue: claim.value, employment: claim.pedigree, registry: claim.badge,
    offer: 0, cap: 100, ...claim };
}

const defects = [
  [51, () => ({ stage: 'Pre-product', revenue: 0 })],
  [51, pick => ({ round: `Series ${pick([...'GHIJKLMNOPQRSTUVWXYZ'])}` })],
  [52, pick => ({ cap: pick([90, 99, 101, 110, 200]) })],
  [52, pick => pick([{ value: 51 }, { value: 420 }, { value: 40, secValue: 18 }])],
  [53, () => ({ pedigree: 'Ex-Google', employment: 'Food court' })],
  [53, pick => ({ badge: 'W25', registry: pick(['None', 'S25', 'W24']) })],
  [53, () => ({ pedigree: 'Ex-FTX', diligence: 'Mom' })],
  [54, pick => ({ round: 'Seed', secRound: pick(['Series D', 'Series L', 'Series Z']) })],
  [54, pick => ({ burn: pick([251, 499, 999, 5000]) })],
  [55, pick => ({ offer: pick([0.5, 1, 5, 10]) })],
  [55, pick => ({ lead: pick(['None', 'You']) })],
];

export function dealFlow(week, endless = false, random = Math.random) {
  if (week === 51) return opening.map(file);
  const pick = xs => xs[Math.floor(random() * xs.length)];
  const take = xs => xs.splice(Math.floor(random() * xs.length), 1)[0];
  const faces = Array.from({ length: 60 }, (_, i) => i + 3);
  const build = ([name, business, pitch, overrides]) => file({
    name, business, pitch, founder: `${pick(first)} ${pick(last)}`, face: take(faces),
    stage: pick(['Prototype', 'Live product', 'In beta']), revenue: pick([0, 2, 18, 69, 320]),
    founders: pick(['1 solo founder', '2 roommates', '4 brothers', '6 ex-consultants', '1 married couple', '9 co-CEOs']),
    pedigree: pick(['Ex-Stripe', 'Ex-WeWork', 'Stanford', 'Self-taught', 'Ex-Theranos', 'Ex-Meta']),
    badge: pick(['None', 'None', 'W24', 'S23']), round: pick(['Pre-seed', 'Seed', 'Series A', 'Series B', 'Series F']),
    raise: pick(['$500K', '$1M', '$2M', '$4M']), value: pick([8, 15, 20, 35, 49, 50]),
    lead: pick(['SoftBench', 'Dad Capital', 'Wet Ventures', 'A16-ish', 'Sequoia Shrub']),
    diligence: pick(['SEC', 'Internal', 'Pending', 'Mom']), burn: pick([0, 18, 115, 200, 248, 250]), ...overrides,
  });
  const deals = endless ? [] : lessons[week].map(build);
  const ideas = [...pool], options = defects.filter(([from]) => from <= week);
  const n = sizes[week - 51] - deals.length;
  // Shuffle good and bad files; never produce an all-pass endless batch.
  const wires = endless ? pick([2, 3, 4, 5]) : Math.ceil(n / 2) + (random() < .4 ? -1 : 0);
  const extras = [];
  for (let i = 0; i < n; i++) {
    const spec = {};
    if (i < wires) {
      if (random() < .28) Object.assign(spec, { round: 'Series X', diligence: 'FBI' });
    } else {
      const [, change] = take(options);
      Object.assign(spec, change(pick));
      if (week >= 54 && random() < .35) Object.assign(spec, pick(options)[1](pick));
    }
    extras.push(build([...take(ideas), spec]));
  }
  while (extras.length) deals.splice(Math.floor(random() * (deals.length + 1)), 0, extras.pop());
  return deals;
}

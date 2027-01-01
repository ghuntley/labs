// All people, places and incidents are invented.

export const SHIRE = 'Shire of Muddle Creek';

export const RATINGS = [
  { name: 'Moderate', short: 'MOD', color: '#4caf50', ink: '#fff', advice: 'Plan and prepare.' },
  { name: 'High', short: 'HIGH', color: '#f5c518', ink: '#3a2a00', advice: 'Be ready to act.' },
  { name: 'Extreme', short: 'EXT', color: '#f07b16', ink: '#fff', advice: 'Take action now.' },
  { name: 'Catastrophic', short: 'CAT', color: '#b3121b', ink: '#fff', advice: 'Every crew on deck.' },
];

export const DIFFICULTY = [
  { name: 'Gentle', note: 'More funding, slower fires.', budget: 4000, spread: 0.8, ign: -1 },
  { name: 'Fair go', note: 'The summer as forecast.', budget: 0, spread: 1, ign: 0 },
  { name: 'Scorcher', note: 'Tight budget, fast fires.', budget: -3000, spread: 1.18, ign: 1 },
];

// look: skin, hair, style, hat, extras for the portrait painter.
export const CREW = [
  { id: 'bev', name: 'Bev Kowalski', call: 'Bev', trait: 'old', traitName: 'Old hand', desc: '31 summers in. Hoses hit 25% harder.',
    bio: 'Has opinions about hose couplings. All of them correct.', look: { skin: 1, hair: '#c9c4bd', style: 'bun', hat: 'helmet', glasses: 1 } },
  { id: 'jonno', name: 'Jonno Petrakis', call: 'Jonno', trait: 'lead', traitName: 'Lead foot', desc: 'Drives 30% faster. Parks creatively.',
    bio: 'Once reversed a tanker into a spot meant for a Corolla.', look: { skin: 2, hair: '#2b1d14', style: 'short', hat: 'cap', tache: 1 } },
  { id: 'priya', name: 'Priya Nair', call: 'Priya', trait: 'calm', traitName: 'Unflappable', desc: 'Tires 40% slower.',
    bio: 'Does the crossword in pen during Total Fire Bans.', look: { skin: 3, hair: '#1c1412', style: 'long', hat: 'none' } },
  { id: 'tash', name: 'Tash Nguyen', call: 'Tash', trait: 'rookie', traitName: 'Keen rookie', desc: 'Gets 8% better every shift worked.',
    bio: 'Ironed her overalls. Twice.', look: { skin: 1, hair: '#17110f', style: 'pony', hat: 'helmet' } },
  { id: 'wally', name: 'Wally Briggs', call: 'Wally', trait: 'thirsty', traitName: 'Water miser', desc: 'Tank lasts 50% longer.',
    bio: 'Rinses out ziplock bags. Apologises to taps.', look: { skin: 0, hair: '#b5652b', style: 'bald', hat: 'akubra', beard: 1 } },
  { id: 'deano', name: 'Deano Fiorelli', call: 'Deano', trait: 'chef', traitName: 'Snag chef', desc: 'On shift, the whole crew gains morale.',
    bio: 'Brings caramelised onions to hazard reductions.', look: { skin: 2, hair: '#3b2618', style: 'curly', hat: 'none', tache: 1 } },
  { id: 'kirra', name: 'Kirra Doyle', call: 'Kirra', trait: 'reach', traitName: 'Long reach', desc: 'Hose reaches 25% further.',
    bio: 'Former netball goal shooter. Still calls for the ball.', look: { skin: 4, hair: '#20140e', style: 'curly', hat: 'cap' } },
  { id: 'gaz', name: 'Gaz Lindqvist', call: 'Gaz', trait: 'dozer', traitName: 'Bush mechanic', desc: 'Refills twice as fast, drives 10% faster.',
    bio: 'Can fix anything with fencing wire and a stern word.', look: { skin: 0, hair: '#e0b85a', style: 'short', hat: 'none', beard: 1 } },
  { id: 'mo', name: 'Mo Haddad', call: 'Mo', trait: 'calm', traitName: 'Night owl', desc: 'Tires 40% slower.',
    bio: 'Bakes bread at 4am, fights fires at 2pm, naps never. Apparently.', look: { skin: 3, hair: '#2a1c15', style: 'short', hat: 'helmet', beard: 1 } },
  { id: 'faye', name: 'Faye O\u2019Connor', call: 'Faye', trait: 'old', traitName: 'Ex-captain', desc: 'Hoses hit 25% harder.',
    bio: 'Retired in 2019. Nobody has told Faye.', look: { skin: 0, hair: '#a8452a', style: 'bob', hat: 'akubra', glasses: 1 } },
];

export const AIRCRAFT = {
  duster: { name: 'Crop Duster', call: 'Chook', cost: 2600, sortie: 100, reload: 7, speed: 20, len: 5, wid: 2.6, dmg: 3, retard: false,
    desc: 'Cheap and nippy. Small splash of water.' },
  heli: { name: 'Helitak', call: 'Dragonfly', cost: 4200, sortie: 150, reload: 9, speed: 13, len: 4.6, wid: 4.6, dmg: 5, retard: false, scoop: true,
    desc: 'Heavy bucket. Refills at the dam, so it\u2019s quick nearby.' },
  herc: { name: 'Air Tanker', call: 'Big Mumma', cost: 7000, sortie: 400, reload: 20, speed: 17, len: 13, wid: 3.4, dmg: 6, retard: true,
    desc: 'Lays a long pink retardant line that holds for a minute.' },
};
export const AIR_ORDER = ['duster', 'heli', 'herc'];

export const NEIGHBOURS = [
  { name: 'Upper Quandong', boss: 'Capt. Rhonda', color: '#3fa7d6', hello: 'G\u2019day from Upper Quandong. Holler if it gets hairy.' },
  { name: 'Bindi Vale', boss: 'Capt. Sione', color: '#b07cf0', hello: 'Bindi Vale checking in. We\u2019ve got scones and a spare truck.' },
  { name: 'Cobbler\u2019s Flat', boss: 'Capt. Ingrid', color: '#38c6a0', hello: 'Cobbler\u2019s Flat on air. Try to keep yours on your side, eh.' },
  { name: 'Little Yowie', boss: 'Capt. Hamish', color: '#f2a0c0', hello: 'Little Yowie here. No, we haven\u2019t seen one either.' },
];

// Effects: m = morale of A, o = morale of B, all = morale of everyone, f = fatigue of A,
// fo = fatigue of B, fa = fatigue all, $ = cash, off = A sits out next shift, trail = fix a trail,
// pts = score, recruit = new volunteer.
export const HR = [
  { title: 'The Great Esky Standoff', text: '{a} has labelled every item in the shed fridge, including {b}\u2019s leftover pad thai. {b} has responded by labelling {a}.',
    opts: [
      { t: 'Buy a second fridge', fx: { $: -500, m: 10, o: 10 }, r: 'Peace, at 4 degrees. Someone has already labelled the new fridge.' },
      { t: 'Fridge amnesty meeting', fx: { m: 4, o: 4, fa: 6 }, r: 'Ninety minutes. Minutes were taken. The pad thai was not recovered.' },
      { t: 'Eat the evidence', fx: { m: -8, o: -8, all: 5 }, r: 'No evidence, no case. The crew respects the ruthlessness.' },
    ] },
  { title: 'Unofficial Mascot', text: '{a} has adopted a magpie called Gregory and rostered him on as Crew Member 7. Gregory has bitten the treasurer.',
    opts: [
      { t: 'Make Gregory official', fx: { $: -200, m: 14, all: 4 }, r: 'Gregory gets a tiny hi-vis vest. Morale and swooping both up.' },
      { t: 'Gregory stays outside', fx: { m: -10, $: 200 }, r: 'The treasurer sends a grateful donation from behind a screen door.' },
      { t: 'Promote Gregory to Treasurer', fx: { all: 7, $: -400 }, r: 'Fiscal policy is now mostly swooping. Spirits are high.' },
    ] },
  { title: 'The Laminator Incident', text: '{a} has laminated the roster, the kettle instructions and {b}\u2019s meat pie. {b} would like a word.',
    opts: [
      { t: 'Replace the pie, hide the laminator', fx: { $: -100, o: 10, m: -4 }, r: 'The laminator is in witness protection.' },
      { t: 'Appoint {a} Records Officer', fx: { m: 12, o: -6, pts: 100 }, r: 'Head office loves the paperwork. Head office has not seen the pie.' },
      { t: 'Laminate something of {a}\u2019s', fx: { o: 12, m: -10 }, r: 'Justice is served, 125 microns thick.' },
    ] },
  { title: 'Cricket Final Clash', text: '{a} is opening the batting in tomorrow\u2019s grand final against Upper Quandong. It\u2019s also a shift day.',
    opts: [
      { t: 'Give {a} the day off', fx: { m: 16, off: 1, f: -30 }, r: '{a} top-scores with 74 not out and dedicates it to the brigade.' },
      { t: 'We need you here, mate', fx: { m: -14 }, r: '{a} turns up in cricket whites under the overalls. Point made.' },
      { t: 'Ask to move the final', fx: { $: -600, m: 8, all: 3 }, r: 'A sponsored slab for the cricket club shifts the game to Sunday.' },
    ] },
  { title: 'Reply All', text: '{b} hit reply-all on a 400-word review of {a}\u2019s reversing. The regional commander was on the thread. So was a journalist.',
    opts: [
      { t: 'Mediation over a pie', fx: { $: -150, m: 6, o: 6 }, r: 'Sauce was shared. That\u2019s basically a treaty.' },
      { t: 'Back {a} publicly', fx: { m: 12, o: -10 }, r: '{a} beams. {b} starts a second, quieter mailing list.' },
      { t: 'Reversing course for everyone', fx: { fa: 10, all: 4, pts: 150 }, r: 'Beep. Beep. Beep. The whole brigade improves marginally.' },
    ] },
  { title: 'Podcast in the Shed', text: '{a} has started recording \u201cTwo Trucks One Mic\u201d in the engine bay. Episode one ranks everyone\u2019s snoring.',
    opts: [
      { t: 'Get a sponsor for it', fx: { $: 900, m: 8, all: -5 }, r: 'Brought to you by Dave\u2019s Stump Grinding. The crew wants royalties.' },
      { t: 'Pull the plug', fx: { m: -12, all: 5 }, r: 'The finale will never air. Fans (both of them) mourn.' },
      { t: 'Go on as a guest', fx: { m: 10, fa: 4, all: 2 }, r: 'You plug the sausage sizzle for 50 minutes. Riveting stuff.' },
    ] },
  { title: 'The Thermostat Wars', text: 'Someone keeps setting the shed air-con to 16. Someone else keeps setting it to 25. {a} and {b} are communicating through sticky notes.',
    opts: [
      { t: 'Decree 21 degrees', fx: { m: -4, o: -4, all: 4 }, r: 'Everyone is mildly uncomfortable. That\u2019s called compromise.' },
      { t: 'Buy a pedestal fan each', fx: { $: -300, m: 8, o: 8 }, r: 'Dueling fans. The roster blows out the window.' },
      { t: 'Let them sort it out', fx: { m: -8, o: -8, f: 8, fo: 8 }, r: 'They sorted it out until 2am.' },
    ] },
  { title: 'Surprise Audit', text: 'A clipboard from head office wants every hose counted by morning. There are either 41 or 43 hoses. One may be a snake.',
    opts: [
      { t: '{a} pulls an all-nighter', fx: { f: 30, $: 1000 }, r: '42 hoses and one very relaxed carpet python. Compliance bonus paid.' },
      { t: 'Whole crew counts', fx: { fa: 10, $: 700 }, r: 'Many hands, one python. Partial bonus.' },
      { t: '\u201cAbout forty, she\u2019ll be right\u201d', fx: { $: -400, all: 5 }, r: 'She was not right. The crew enjoyed the afternoon off though.' },
    ] },
  { title: 'Moustache Fundraiser', text: '{a} is growing a moustache for charity and insists the whole brigade joins in. {b} has had a better one since 1987 and feels copied.',
    opts: [
      { t: 'Everyone grows one', fx: { $: 800, all: 3, o: -6 }, r: 'The sponsorship rolls in. So does the dry-cleaning bill.' },
      { t: '{b} judges the contest', fx: { o: 12, m: 4, $: 300 }, r: '{b} accepts the clipboard of judgement with terrifying grace.' },
      { t: 'Shave it, we\u2019re professionals', fx: { m: -12 }, r: 'The moustache is gone. The resentment has a five o\u2019clock shadow.' },
    ] },
  { title: 'Ute in the Dam', text: 'Nobody is sure how the brigade ute ended up bonnet-deep in Pelican Dam. {a} is sure it wasn\u2019t them. {a} is holding a towel.',
    opts: [
      { t: 'Pay for the tow, no questions', fx: { $: -800, m: 10 }, r: 'A yabby is found in the glovebox. It\u2019s been evicted.' },
      { t: 'Make {a} write the report', fx: { m: -8, f: 12, $: -200 }, r: '\u201cThe dam came out of nowhere.\u201d Twelve pages.' },
      { t: 'Crew pulls it out with rope', fx: { fa: 12, all: 6 }, r: 'Team bonding, mud-based. Someone brought snags.' },
    ] },
  { title: 'The Group Chat', text: '{b} added everyone\u2019s nan to the brigade group chat. There are now 900 good-morning flower pictures a day.',
    opts: [
      { t: 'Mute and move on', fx: { all: -3 }, r: 'Blessed silence. Three nans ask if everyone is okay.' },
      { t: 'Nans run the cake stall', fx: { $: 1000, o: 8, fa: 5 }, r: 'Lamingtons move like never before. Logistics handled entirely in emoji.' },
      { t: 'Start Brigade Chat 2 (No Nans)', fx: { o: -10, all: 5 }, r: 'Within an hour a nan is admin.' },
    ] },
  { title: 'Wellness Webinar', text: 'Head office requires a six-hour online module: \u201cSynergising Your Resilience Journey\u201d. {a} has read the pre-reading and has concerns.',
    opts: [
      { t: 'Everyone does it properly', fx: { fa: 14, all: -6, $: 900 }, r: 'Journeys synergised. Grant unlocked. Souls slightly dimmed.' },
      { t: 'Play it on the shed TV at 2\u00d7', fx: { fa: 5, $: 300 }, r: 'The presenter sounds like a galah on red cordial.' },
      { t: 'Go yabbying instead', fx: { all: 9, fa: -10, $: -500 }, r: 'Resilience: found. Funding: reduced. Yabbies: four.' },
    ] },
  { title: 'Secret Family Recipe', text: '{a} and {b} both entered the CWA show\u2019s relish section. The jars are identical. Accusations of espionage are flying.',
    opts: [
      { t: 'Blind taste test', fx: { m: 10, o: -8 }, r: '{a} wins by a single cornichon.' },
      { t: 'Enter it as a joint relish', fx: { m: 5, o: 5, $: 300 }, r: '\u201cCold War Relish\u201d takes second and sells out.' },
      { t: 'Stay well out of it', fx: { m: -6, o: -6 }, r: 'A relish-based silence settles over the shed.' },
    ] },
  { title: 'Influencer Ride-Along', text: 'A lifestyle influencer with 2 million followers wants to \u201cvibe with real firies\u201d for a day. {a} is deeply keen.',
    opts: [
      { t: 'Charge a location fee', fx: { $: 1300, fa: 8, all: -4 }, r: 'Forty-one takes of {a} looking concerned at a tree.' },
      { t: 'Politely decline', fx: { m: -8, all: 3 }, r: 'They film at the Big Lamington instead.' },
      { t: 'Hand them a rake', fx: { m: 10, trail: 1, f: 8 }, r: 'Content was mid. The fire trail has never looked better.' },
    ] },
  { title: 'The Phantom Parker', text: 'For three weeks someone has parked across two spaces. {a} has compiled a dossier. It has tabs.',
    opts: [
      { t: 'Paint numbered bays', fx: { $: -350, all: 5 }, r: 'Order is restored in hi-vis yellow.' },
      { t: 'Read the dossier aloud', fx: { m: 12, o: -12 }, r: 'Tab 9 is devastating. {b} will walk from now on.' },
      { t: 'Park across three spaces yourself', fx: { all: -4, m: -4, pts: 50 }, r: 'A bold assertion of dominance. Nobody knows what it means.' },
    ] },
  { title: 'Rookie at the Gate', text: 'A newcomer has wandered in asking to join. They\u2019ve brought their own hose. It\u2019s a garden hose. {a} is sceptical.',
    opts: [
      { t: 'Sign them up', fx: { recruit: 1, $: -500, m: -3 }, r: 'Welcome aboard. The garden hose is now for the tomatoes.' },
      { t: '{a} mentors them for a day', fx: { f: 15, m: 10, pts: 150 }, r: '{a} remembers why they joined. Pass the tissues.' },
      { t: 'Point them to the SES', fx: { $: 300 }, r: 'The SES sends a thank-you carton of sandwiches and a cheque.' },
    ] },
  { title: 'Karaoke Debrief', text: 'At Friday\u2019s wind-up {a} sang a nine-minute power ballad about the pumper truck. {b} filmed it. It\u2019s on the town Facebook page.',
    opts: [
      { t: 'Make it the brigade anthem', fx: { m: 14, all: 4, $: 300 }, r: '\u201c(I\u2019d Lay) 400 Metres of Hose for You\u201d is now on high rotation.' },
      { t: 'Get it taken down', fx: { m: 6, o: -8 }, r: 'Scrubbed. Except from the RSL pokies screen.' },
      { t: 'Release a remix for charity', fx: { $: 900, m: -8 }, r: 'The drop is just the reversing beeper. It charts locally.' },
    ] },
  { title: 'Long Service', text: '{a} quietly mentions they haven\u2019t had a weekend off since the last eclipse. They look like a crumpled paper bag.',
    opts: [
      { t: 'Paid weekend at the coast', fx: { $: -700, f: -60, m: 15, off: 1 }, r: '{a} sends a postcard of a pelican. That\u2019s all it says. \u201cPelican.\u201d' },
      { t: 'A nice certificate', fx: { m: -6, $: -50 }, r: 'It\u2019s laminated. Of course it\u2019s laminated.' },
      { t: 'Crew covers their chores', fx: { f: -35, m: 8, fa: 7 }, r: 'Many hands. {a} naps in a camp chair like a pharaoh.' },
    ] },
  { title: 'Goat on the Loose', text: 'A goat has eaten the hazard reduction map and most of {b}\u2019s hat. {a} wants to keep the goat for \u201cvegetation management\u201d.',
    opts: [
      { t: 'Hire the goat', fx: { m: 10, o: -5, trail: 1 }, r: 'The goat clears an entire trail and asks for nothing but your sandwich.' },
      { t: 'Return goat, replace hat', fx: { $: -150, o: 10 }, r: 'The farmer pays you in chutney. Morale is chutney-adjacent.' },
      { t: 'Goat vs {b}, mediation', fx: { fa: 4, all: 5 }, r: 'The goat concedes nothing.' },
    ] },
  { title: 'Trivia Night Grievance', text: 'The brigade trivia team lost on the tiebreaker: \u201cHow many sausages in a hardware-store snag?\u201d {a} blames {b}.',
    opts: [
      { t: 'Lodge an appeal', fx: { $: -200, m: 8, o: 6 }, r: 'Appeal dismissed. Honour preserved.' },
      { t: 'Field research this arvo', fx: { $: -250, all: 8 }, r: 'The answer is one. It was always one. Delicious research.' },
      { t: 'Drop it', fx: { m: -8 }, r: '{a} mutters \u201conions go underneath\u201d for the rest of the week.' },
    ] },
];

export const CAUSES = [
  'Dry lightning', 'Sparks off a slasher', 'Campfire left smouldering', 'Blown transformer', 'Overheated haystack',
  'Exhaust in long grass', 'Dodgy extension cord at the show',
];

export const SUSPECTS = [
  { name: 'Dwayne Voss', alias: 'The Spark', car: '#ff3fa4', ride: 'flared magenta ute', charge: 'lighting scrub behind the tip' },
  { name: 'Clint Moyle', alias: 'Smokey', car: '#29e7ff', ride: 'teal panel van', charge: 'three suspicious fires and one outstanding library book' },
  { name: 'Rocco Baines', alias: 'Hot Rod Rocco', car: '#b6ff3b', ride: 'lime muscle car', charge: 'deliberately lighting the back paddock' },
  { name: 'Sheree Klum', alias: 'The Duchess', car: '#ffb000', ride: 'gold lowrider', charge: 'starting fires for clout' },
  { name: 'Lenny Fitch', alias: 'Matches', car: '#a66bff', ride: 'purple coupe', charge: 'a string of deliberately lit grass fires' },
];

export const RADIO = {
  start: ['Muddle Creek Firecom, all crews stand to.', 'Righto troops, pagers on.', 'Firecom here. Kettle\u2019s on, so are we.'],
  dispatch: ['{a}, you\u2019re up.', 'Copy that, {a} responding.', '{a}\u2019s rolling.', 'On the road, {a}.'],
  contained: ['Good hustle. That one\u2019s out.', 'Black and cold. Lovely work.', 'Fire contained. Snags on me.', 'Put a tick next to that one.'],
  wind: ['Wind change coming through!', 'Southerly buster on the way. Watch your flanks!', 'Bureau reckons the wind\u2019s turning. Hold onto your hat.'],
  noAccess: ['Can\u2019t get a truck in there. Try air support.', 'No track in. That bush is too thick for tyres.', 'Truck can\u2019t reach. Should\u2019ve graded that trail, eh?'],
  lost: ['We\u2019ve lost one at {p}. Everyone got out safe.', '{p} didn\u2019t make it. Residents are safe at the hall.'],
  refill: ['{a}\u2019s dry, heading for water.', 'Tank\u2019s empty. Back in a tick.'],
};

export const RANKS = [
  [0, 'Still Standing', 'The council thanks you for your \u201centhusiasm\u201d. The pub is still open.'],
  [9000, 'Probationary', 'You kept the shed standing. Mostly.'],
  [12500, 'Trusted Captain', 'A decent summer. The pub has named a parmi after you.'],
  [15500, 'District Legend', 'They\u2019re painting you on the silo. Tasteful, heroic, slightly too tall.'],
  [18000, 'Commissioner Material', 'A statue is planned next to the Big Lamington. Pigeons are thrilled.'],
];

export const MEDALS = [
  { bit: 0, name: 'Not One Lost', desc: 'Finish a summer without losing a property.' },
  { bit: 1, name: 'Lock \u2019Em Up', desc: 'Bust every suspect in one summer.' },
  { bit: 2, name: 'Good Neighbour', desc: 'Send mutual aid three times in a summer.' },
  { bit: 3, name: 'Happy Shed', desc: 'Finish with average morale of 80 or more.' },
  { bit: 4, name: 'Scorcher Tamer', desc: 'Survive a Scorcher summer.' },
  { bit: 5, name: 'Penny Pincher', desc: 'Finish with $8,000 in the bank.' },
];

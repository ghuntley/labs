// Static tables for the career. Indices are stored in saves and sent over the
// wire: append only, never reorder.

export const STAGES = [
  { name: 'Writing', verb: 'Writing', areas: [0, 1, 2] },
  { name: 'Recording', verb: 'Recording', areas: [3, 4, 5] },
  { name: 'Production', verb: 'Producing', areas: [6, 7, 8] },
];
// soul = share of points that land as Soul; the rest is Craft.
export const AREAS = [
  { name: 'Melody', soul: 0.8, hint: 'The tune people hum' },
  { name: 'Lyrics', soul: 0.9, hint: 'Words worth quoting' },
  { name: 'Groove', soul: 0.3, hint: 'The beat under it all' },
  { name: 'Vocals', soul: 0.8, hint: 'Takes, harmonies, feeling' },
  { name: 'Instruments', soul: 0.25, hint: 'Players and their parts' },
  { name: 'Arrangement', soul: 0.6, hint: 'Who plays what, and when' },
  { name: 'Mix', soul: 0.15, hint: 'Balance and space' },
  { name: 'Effects', soul: 0.3, hint: 'Echo, grit and shimmer' },
  { name: 'Mastering', soul: 0.2, hint: 'The final loud, glossy coat' },
];

// focus: importance 1..3 for each of the nine areas. soul: ideal soul share.
// taste: popularity per era, -2..2.
const G = (id, name, year, color, soul, focus, taste, blurb) => ({ id, name, year, color, soul, focus: [...focus].map(Number), taste, blurb });
export const GENRES = [
  G('rock', 'Rock', 1966, '#ef4b3f', 0.5, '323231212', [2, 2, 1, 1, 0, -1], 'Loud guitars, louder opinions.'),
  G('pop', 'Pop', 1966, '#ff5fa2', 0.55, '322322313', [1, 1, 2, 2, 2, 2], 'A hook in every pocket.'),
  G('folk', 'Folk', 1966, '#8bbf4a', 0.75, '231321111', [1, -1, -1, 0, 1, 0], 'Three chords and the truth.'),
  G('soul', 'Soul', 1966, '#f59a23', 0.7, '223323211', [2, 1, 0, 0, 0, 0], 'Horns, heart and a backbeat.'),
  G('jazz', 'Jazz', 1966, '#4f8df5', 0.55, '213133311', [0, -1, -1, -1, 0, 0], 'Wrong notes, played with confidence.'),
  G('country', 'Country', 1966, '#c98a4b', 0.65, '231321211', [0, 0, 1, 0, 1, 1], 'Trucks, tears and twang.'),
  G('funk', 'Funk', 1968, '#b45cf0', 0.45, '113233221', [2, 2, 0, -1, 0, 0], 'Everything lands on the one.'),
  G('reggae', 'Reggae', 1970, '#2fbf71', 0.55, '123123231', [1, 1, 0, 0, 0, 0], 'Sunshine on the offbeat.'),
  G('metal', 'Metal', 1971, '#8a8fa3', 0.4, '213132313', [0, 2, 1, 0, -1, 0], 'Turn it up. Further.'),
  G('disco', 'Disco', 1974, '#ffc928', 0.45, '213223323', [1, 2, -2, -1, 0, 1], 'Mirror balls and satin.'),
  G('punk', 'Punk', 1976, '#d6e83a', 0.6, '133221111', [0, 2, 0, 1, -1, -1], 'Two minutes. No solos. Go.'),
  G('synth', 'Synthwave', 1980, '#22c7e8', 0.4, '312133332', [0, 2, 1, -1, 0, 1], 'Neon arpeggios at midnight.'),
  G('hiphop', 'Hip-Hop', 1982, '#ff7a2f', 0.55, '133311323', [0, 0, 2, 2, 2, 2], 'Bars over breaks.'),
  G('house', 'House', 1988, '#7c6cff', 0.35, '213123332', [0, 0, 1, 1, 2, 1], 'Four on the floor till sunrise.'),
];
export const START_GENRES = [0, 1, 2, 3];

// mood drives the music: 0 bright, 1 tender, 2 dark, 3 wild, 4 dreamy, 5 swagger.
export const MOODS = ['Bright', 'Tender', 'Dark', 'Wild', 'Dreamy', 'Swagger'];
const Th = (name, mood, icon, fit, titles) => ({ name, mood, icon, fit: [...fit].map(Number), titles });
// fit per genre, 0 awful .. 4 perfect:
//                     r p f s j c f r m d p s h h
//                     o o o o a o u e e i u y i o
//                     c p l u z u n g t s n n p u
export const THEMES = [
  Th('First Love', 1, 'heart', '34343323030223', ['Seventeen Again', 'Notes in Your Locker', 'Blushing in June', 'The Look You Gave Me', 'Cherry Soda Kiss', 'Hello, Heart']),
  Th('Heartbreak', 1, 'broken', '33443412222222', ['Half a Photograph', 'Your Side of Town', 'Cold Coffee', 'Return to Sender', 'Ashes of August', 'Unsent Letters']),
  Th('Open Road', 0, 'road', '42312422212311', ['Mile Marker Nine', 'Windows Down', 'Westbound', 'Dust on the Dashboard', 'Anywhere but Here', 'Two Lanes to Freedom']),
  Th('Rebellion', 3, 'fist', '42221223424232', ['Kick Down the Door', 'Not Your Kid', 'Tear Up the Rulebook', 'Noise Complaint', 'Raise the Roof Off', 'No Permission']),
  Th('Dancing', 0, 'ball', '24132142042324', ['Saturday Shoes', 'Move Like Nobody Paid', 'Floor Is Lava', 'Spin Me Twice', 'Sequins Everywhere', 'One More Song']),
  Th('Hometown', 1, 'home', '22431413112041', ['Corner Store Gospel', 'Where the Creek Bends', 'Porchlight', 'Same Old Steeple', 'Back Where I Started', 'Gravel and Grace']),
  Th('Money', 5, 'coin', '23123241130242', ['Pocket Full of Gold', 'Champagne Breakfast', 'Count It Twice', 'Velvet Rope', 'Interest Rates', 'Big Bills, Small Talk']),
  Th('Outer Space', 4, 'planet', '22212022342423', ['Orbit of You', 'Static from Saturn', 'Zero Gravity Waltz', 'Moonbase Lullaby', 'Lost Cosmonaut', 'Rings Around Nothing']),
  Th('Summer', 0, 'sun', '34221334133224', ['Endless July', 'Sunscreen & Soda', 'Heatwave Holiday', 'Popsicle Skies', 'Barefoot Season', 'Golden Hour Gang']),
  Th('Midnight', 4, 'moon', '22234222342424', ['After the Streetlights', '3 A.M. Again', 'Velvet Hours', 'Last Train Home', 'Owls and Insomniacs', 'City of Closed Doors']),
  Th('Protest', 3, 'sign', '31432224314141', ['We Won’t Be Quiet', 'March on Monday', 'Paper Promises', 'Hands Up, Heads High', 'The People Sing', 'Who Sold the River']),
  Th('Fast Cars', 5, 'car', '42010431323431', ['Chrome Lightning', 'Redline Romance', 'V8 Valentine', 'Burning Rubber', 'Convertible Weather', 'Zero to Trouble']),
  Th('Monsters', 2, 'fang', '21200220403220', ['Under the Bed', 'Full Moon Fever', 'Creature Feature', 'Fangs for the Memories', 'Swamp Thing Swing', 'Don’t Open That Door']),
  Th('Rainy Days', 1, 'rain', '12444312121212', ['Puddles in April', 'Borrowed Umbrella', 'Grey Window', 'Drizzle on Tin', 'Forecast: You', 'Let It Pour']),
  Th('Robots', 4, 'robot', '12002030232403', ['Circuit Heart', 'Beep Boop Beloved', 'Factory Settings', 'Tin Man Tango', 'Does Not Compute', 'Electric Sheep']),
  Th('Fame', 5, 'star', '34122131243242', ['Flashbulb Fever', 'Name in Lights', 'Autograph Arm', 'Everybody Knows Me', 'Gilded Cage', 'Front Row Forever']),
  Th('Friendship', 0, 'hands', '23342334123133', ['Thick as Thieves', 'The Whole Crew', 'Couch for Life', 'You and Me and Them', 'Partners in Pie', 'Never Walk Alone']),
  Th('The Ocean', 4, 'wave', '22423214221313', ['Salt in My Hair', 'Lighthouse Keeper', 'Tide Comes Back', 'Blue Beyond Blue', 'Postcard from the Pier', 'Driftwood Dreams']),
  Th('Ghosts', 2, 'ghost', '21323202422312', ['Footsteps Upstairs', 'Pale Visitor', 'Haunted Jukebox', 'Whispers in the Hall', 'The Lady in Grey', 'Still Here']),
  Th('Revenge', 2, 'knife', '32222421403241', ['Served Cold', 'Checkmate, Darling', 'I Kept the Receipts', 'Payback in D Minor', 'Watch Me Rise', 'Last Laugh']),
  Th('Good Times', 0, 'party', '34232244242134', ['Everybody In', 'Roof Off Tonight', 'Lemonade & Laughter', 'Feel Alright Forever', 'Conga Emergency', 'Weekend Without End']),
  Th('Loneliness', 1, 'candle', '21334302322322', ['Table for One', 'Echo Chamber', 'Single Sock Blues', 'Quiet Telephone', 'Island of Me', 'Empty Platform']),
  Th('Dreams', 4, 'cloud', '24233123231434', ['Pillow Astronaut', 'Sleepwalk Boulevard', 'If Clouds Could Sing', 'Lucid', 'Floating Upstairs', 'Wake Me Never']),
  Th('Cats', 0, 'cat', '02224242024102', ['Whiskers on the Keys', 'Nine Lives, No Regrets', 'Purr Machine', 'Alley Cat Strut', 'Knock It Off the Table', 'Meow at Midnight']),
  Th('Growing Up', 1, 'sprout', '43421322214232', ['Taller Than Dad', 'Treehouse Sold', 'Scraped Knees', 'Twenty-Something', 'Outgrowing Everything', 'Kid in the Mirror']),
  Th('The City', 5, 'city', '33124142234343', ['Concrete Chorus', 'Subway Psalms', 'Skyline Fever', 'Taxi Light Tango', 'Eight Million Stories', 'Downtown Static']),
  Th('Fire', 3, 'flame', '43342323422222', ['Strike the Match', 'Bonfire Hearts', 'Burn It Bright', 'Smoke Signals', 'Wildfire Waltz', 'Embers']),
  Th('Treasure', 5, 'gem', '21312342343132', ['X Marks the Spot', 'Doubloons', 'Buried in the Yard', 'Pirate Radio Riches', 'Map Without a Key', 'Finders Keepers']),
];
export const START_THEMES = [0, 1, 2, 3, 4, 8];
export const FIT_NAMES = ['Awful', 'Poor', 'Okay', 'Good', 'Perfect'];

export const ERAS = [
  { name: 'The Vinyl Age', short: 'Vinyl Age', from: 1966, color: '#f2a03d', blurb: 'Transistor radios, lava lamps and seven inches of pure plastic.' },
  { name: 'The Mixtape Era', short: 'Mixtape Era', from: 1976, color: '#e8579b', blurb: 'Mirror balls, mohawks and a Walkman on every belt.' },
  { name: 'The Video Age', short: 'Video Age', from: 1986, color: '#27c4d8', blurb: 'If it hasn’t got a video, did it even happen? CDs gleam on every shelf.' },
  { name: 'The Download Wars', short: 'Download Wars', from: 1996, color: '#8f7bff', blurb: 'Modems screech. Teenagers share everything. Ringtones pay the rent.' },
  { name: 'The Streaming Boom', short: 'Streaming Boom', from: 2006, color: '#3fcf7a', blurb: 'Every song ever made, for the price of a sandwich a month.' },
  { name: 'The Viral Age', short: 'Viral Age', from: 2016, color: '#ff5a5f', blurb: 'Fifteen seconds to fame. Vinyl is somehow back.' },
];

// reach multiplies sales; pay multiplies income per unit; cost multiplies production cost.
// life: [launch, peak, fade, gone]
const F = (id, name, kind, life, reach, pay, cost, blurb, fee = 0) => ({ id, name, kind, life, reach, pay, cost, blurb, fee });
export const FORMATS = [
  F('single45', '7″ Vinyl', 'vinyl', [1950, 1966, 1984, 1994], 1.0, 1.0, 1.0, 'The people’s format. Cheap, cheerful, crackly.'),
  F('eight', '8-Track', 'tape8', [1966, 1972, 1978, 1983], 0.75, 1.35, 1.15, 'Clunks mid-chorus. Truckers adore it.'),
  F('fm', 'Quadraphonic LP', 'vinyl', [1971, 1974, 1977, 1980], 0.6, 1.7, 1.4, 'Four speakers. Eleven owners. Rich ones.'),
  F('cassette', 'Cassette', 'cassette', [1975, 1983, 1993, 2001], 1.15, 1.0, 0.9, 'Pocket-sized and pencil-powered.'),
  F('cd', 'Compact Disc', 'cd', [1984, 1993, 2003, 2014], 1.3, 1.3, 1.3, 'Shiny, sturdy and priced like jewellery.', 1),
  F('minidisc', 'MiniDisc', 'minidisc', [1993, 1997, 2001, 2005], 0.6, 1.5, 1.0, 'The future, for about eleven people in Tokyo.'),
  F('ringtone', 'Ringtone', 'phone', [2001, 2005, 2008, 2012], 1.1, 1.25, 0.6, 'Your chorus, but everyone’s phone screams it.'),
  F('mp3', 'TunePouch Download', 'download', [2002, 2008, 2013, 2020], 1.35, 1.0, 0.8, '99 cents and a click wheel.', 1),
  F('stream', 'Streamify', 'stream', [2009, 2016, 2040, 9999], 1.9, 0.68, 0.8, 'Billions of ears. Fractions of a cent.', 1),
  F('cloud', 'WaveCrate', 'stream', [2008, 2014, 2022, 9999], 1.25, 0.8, 0.5, 'Upload from bed. Comments on the waveform.'),
  F('revival', 'Vinyl Reissue', 'vinyl', [2012, 2020, 2040, 9999], 0.8, 1.9, 1.4, 'Bought to be displayed. Occasionally played.'),
  F('toktik', 'FlipClip Sounds', 'clip', [2018, 2022, 2040, 9999], 2.2, 0.55, 0.7, 'Fifteen seconds, one dance, infinite fame.', 1),
  F('own', 'Your Own Label', 'own', [1990, 1990, 2099, 9999], 1.6, 1.5, 1.2, 'Cut out the middleman. You are the middleman.'),
];
export const OWN_FORMAT = 12;

export const SIZES = [
  { name: 'Single', blurb: 'One song, quick to cut.' },
  { name: 'EP', blurb: 'A handful of tracks. Needs two players.' },
  { name: 'Album', blurb: 'The big statement. Needs four players.' },
];
export const SIZE_CREW = [1, 2, 4];

export const STUDIOS = [
  { name: 'Bedroom', seats: 1, cost: 0, rent: 60, fans: 0, blurb: 'Egg cartons on the wall. Mum on the door.' },
  { name: 'Garage', seats: 2, cost: 16000, rent: 300, fans: 600, blurb: 'Room for a drum kit and one accomplice.' },
  { name: 'Loft Studio', seats: 4, cost: 130000, rent: 1400, fans: 11000, blurb: 'Exposed brick, a real desk and a vocal booth.' },
  { name: 'Grand Studio', seats: 6, cost: 800000, rent: 6000, fans: 110000, blurb: 'A live room big enough for an orchestra.' },
];

// Roles: instrument drawn in the room and stat lean [soul, craft, speed, muse].
export const ROLES = [
  { name: 'Singer', inst: 'mic', lean: [1.35, 0.7, 1, 1] },
  { name: 'Guitarist', inst: 'guitar', lean: [1.1, 1.05, 1, 0.85] },
  { name: 'Drummer', inst: 'drums', lean: [0.8, 1.1, 1.35, 0.75] },
  { name: 'Keys', inst: 'keys', lean: [1.05, 1.05, 0.9, 1.2] },
  { name: 'Bassist', inst: 'bass', lean: [0.9, 1.0, 1.2, 0.9] },
  { name: 'Producer', inst: 'deck', lean: [0.7, 1.4, 1, 1.1] },
  { name: 'Horn Player', inst: 'sax', lean: [1.2, 0.95, 0.85, 1.1] },
  { name: 'Songwriter', inst: 'guitar', lean: [1.25, 0.75, 0.85, 1.4] },
];
export const STATS = ['Soul', 'Craft', 'Speed', 'Muse'];

export const TRAITS = [
  { name: 'Night Owl', desc: '+15% output, tires faster', out: 1.15, drain: 1.3 },
  { name: 'Perfectionist', desc: 'Half the flubs, a little slower', flub: 0.5, out: 0.93 },
  { name: 'Showboat', desc: '+10 hype on every release', hype: 10 },
  { name: 'Steady Hands', desc: 'Tires 40% slower', drain: 0.6 },
  { name: 'Crate Digger', desc: '+50% inspiration', muse: 1.5 },
  { name: 'One-Take Wonder', desc: '+25% speed on Singles', single: 1.25 },
  { name: 'Gear Nerd', desc: 'Gear costs 30% less', gear: 0.7 },
  { name: 'Crowd Pleaser', desc: '+40% from gigs and tours', live: 1.4 },
  { name: 'Loose Cannon', desc: '+25% output, double flubs', out: 1.25, flub: 2 },
  { name: 'Mentor', desc: 'Whole band learns 40% faster', xp: 1.4 },
];

// Research. kind: gear (toggle per release, audible), perk (always on), unlock.
// fx is read by the composer.
const R = (id, name, kind, year, muse, cost, desc, extra = {}) => ({ id, name, kind, year, muse, cost, desc, tier: 0, ...extra });
export const RESEARCH = [
  R('report', 'Liner Notes', 'perk', 1966, 4, 500, 'Learn what each release teaches: combo fit and which focus areas matter.'),
  R('multitrack', 'Multitrack Tape', 'gear', 1966, 8, 1500, 'Layer parts on separate tracks. Richer arrangements.', { area: 5, fx: 'layers' }),
  R('reverb', 'Plate Reverb', 'gear', 1966, 8, 1500, 'A sheet of steel that sounds like a cathedral.', { area: 7, fx: 'reverb' }),
  R('fuzz', 'Fuzz Pedal', 'gear', 1966, 8, 1200, 'Angry, hairy sustain.', { area: 4, fx: 'fuzz' }),
  R('harmony', 'Vocal Harmonies', 'gear', 1967, 10, 1500, 'Stack voices into chords.', { area: 3, fx: 'harmony' }),
  R('promo', 'Posters & Press', 'unlock', 1967, 8, 1000, 'Run promo campaigns to build hype before a release.'),
  R('training', 'Lessons', 'unlock', 1967, 8, 1000, 'Train band members to raise a stat.'),
  R('strings', 'String Section', 'gear', 1968, 14, 3000, 'Hire violins. Instant heartbreak.', { area: 5, fx: 'strings' }),
  R('stereo', 'Stereo Mixing', 'gear', 1968, 12, 2500, 'Left ear, meet right ear.', { area: 6, fx: 'stereo' }),
  R('deals', 'Industry Contacts', 'unlock', 1969, 10, 2000, 'Labels start offering record deals.'),
  R('echo', 'Tape Echo', 'gear', 1970, 14, 3000, 'Repeats that repeat that repeat.', { area: 7, fx: 'echo' }),
  R('ep', 'EPs', 'unlock', 1968, 14, 4000, 'Release EPs: longer to make, bigger returns.', { tier: 1 }),
  R('tour', 'Touring', 'unlock', 1969, 14, 4000, 'Take your catalogue on the road.', { tier: 1 }),
  R('horns', 'Horn Section', 'gear', 1970, 16, 4000, 'Brass stabs for days.', { area: 4, fx: 'horns' }),
  R('moog', 'Modular Synth', 'gear', 1971, 18, 5000, 'A wall of cables that goes bwooo.', { area: 4, fx: 'synth' }),
  R('target', 'Target Audience', 'unlock', 1972, 16, 5000, 'Aim a release at Kids, Everyone or Grown-ups.', { tier: 1 }),
  R('acoustic', 'Acoustic Treatment', 'perk', 1972, 16, 6000, '30% fewer flubs.', { tier: 1 }),
  R('fusion', 'Genre Fusion', 'unlock', 1975, 24, 10000, 'Blend a second genre into any release.', { tier: 1 }),
  R('drummachine', 'Drum Machine', 'gear', 1980, 20, 8000, 'It never asks for a break.', { area: 2, fx: 'machine' }),
  R('album', 'Albums', 'unlock', 1974, 26, 20000, 'Release full albums.', { tier: 2 }),
  R('gated', 'Gated Drums', 'gear', 1981, 20, 9000, 'Enormous snare. Then nothing.', { area: 2, fx: 'gated' }),
  R('video', 'Music Videos', 'unlock', 1981, 22, 15000, 'Unlocks the biggest promo campaign.', { tier: 1, req: 'promo' }),
  R('sampler', 'Sampler', 'gear', 1985, 24, 14000, 'Chop a break, flip a classic.', { area: 2, fx: 'sampler' }),
  R('sequel', 'Sequels & Remixes', 'unlock', 1984, 20, 12000, 'Follow up a hit to cash in on its fans.', { tier: 1 }),
  R('coffee', 'Espresso Machine', 'perk', 1986, 18, 12000, 'The band tires 30% slower.', { tier: 1 }),
  R('mastering', 'Pro Mastering', 'gear', 1990, 26, 20000, 'Louder than the competition.', { area: 8, fx: 'loud' }),
  R('daw', 'Computer Studio', 'perk', 1995, 30, 40000, '+15% output for everyone.', { tier: 1 }),
  R('autotune', 'Pitch Correction', 'gear', 1998, 26, 25000, 'Robotic perfection, on purpose.', { area: 3, fx: 'autotune' }),
  R('sidechain', 'Sidechain Pump', 'gear', 2004, 28, 30000, 'The whole mix breathes with the kick.', { area: 6, fx: 'pump' }),
  R('ownlabel', 'Found a Label', 'unlock', 1990, 60, 600000, 'Release on your own label and keep the profits.', { tier: 3 }),
  R('analytics', 'Fan Analytics', 'perk', 2010, 30, 50000, 'Reveals every combo fit for genres you know.', { tier: 1 }),
  R('atmos', 'Spatial Audio', 'gear', 2017, 34, 60000, 'Sound from every direction, even above.', { area: 6, fx: 'spatial' }),
  R('sub', '808 Sub Bass', 'gear', 2012, 28, 35000, 'Rattles windows three streets over.', { area: 2, fx: 'sub' }),
  R('superfan', 'Superfan Club', 'perk', 2008, 36, 80000, '+50% fans from every release.', { tier: 2 }),
  R('legend', 'Rock Opera', 'unlock', 1990, 80, 1500000, 'One career-defining masterpiece. Doubles an album’s stakes.', { tier: 3, req: 'album' }),
];
export const GEAR = RESEARCH.map((r, i) => (r.kind === 'gear' ? i : -1)).filter(i => i >= 0);
export const researchIndex = id => RESEARCH.findIndex(r => r.id === id);

export const AUDIENCES = [
  { name: 'Everyone', desc: 'No bias' },
  { name: 'Kids', desc: 'Loves bright and wild themes' },
  { name: 'Grown-ups', desc: 'Loves tender and dreamy themes' },
];
// audience fit by mood [bright, tender, dark, wild, dreamy, swagger]
export const AUDIENCE_FIT = [[1, 1, 1, 1, 1, 1], [1.2, 0.85, 0.9, 1.15, 1, 1.05], [0.95, 1.2, 1.05, 0.8, 1.15, 0.95]];

export const ACT_NAMES = [
  'The Velvet Toasters', 'Mango Satellite', 'Juno & the Jetsam', 'Neon Marmalade', 'The Paper Moons', 'Disco Dumpling',
  'Captain Cardigan', 'The Loose Change', 'Saffron Static', 'Midnight Laundromat', 'The Gilded Ferrets', 'Echo Peach',
  'Ruby Rotary', 'The Cosmic Yams', 'Glass Kangaroo', 'Honey Voltage', 'The Wobbly Crowns', 'Lola Lowtide',
  'Static Bloom', 'The Brass Otters', 'Cherry Amplifier', 'Professor Groove', 'The Sunday Planets', 'Tangerine Radio',
  'Velvet Thunder', 'The Lamplighters', 'Kiki Cassette', 'Marigold Machine', 'The Dusty Halos', 'Ziggy Sidequest',
  'Coral Cassette Club', 'The Night Pantry',
];
export const FIRST = ['Ada', 'Benny', 'Cleo', 'Dex', 'Esme', 'Finn', 'Gus', 'Hana', 'Iggy', 'Jules', 'Kofi', 'Lulu', 'Milo', 'Nell', 'Otis', 'Pia',
  'Quinn', 'Rosa', 'Sol', 'Tess', 'Uma', 'Vince', 'Wren', 'Xavi', 'Yuki', 'Zed', 'Mae', 'Ravi', 'Dot', 'Lev', 'Ines', 'Bo'];
export const LAST = ['Vale', 'Okafor', 'Moon', 'Kowalski', 'Reyes', 'Finch', 'Tanaka', 'Bloom', 'Marsh', 'Quill', 'Santos', 'Pike',
  'Novak', 'Abara', 'Cruz', 'Wilde', 'Haddad', 'Lark', 'Moreau', 'Singh', 'Byrne', 'Oduya', 'Frost', 'Kim'];

export const LOOKS = 4096;
export const TITLE_COUNT = 6;
export const songTitle = (theme, n) => THEMES[theme].titles[n % TITLE_COUNT];

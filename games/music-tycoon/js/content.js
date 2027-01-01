// Words: critics, headlines, events, gigs and labels. All fictional.

export const CRITICS = [
  [
    { name: 'Needle & Groove', who: 'Mavis Thorne', bias: 0 },
    { name: 'The Beat Sheet', who: 'Cliff Dandy', bias: 0.3 },
    { name: 'Hi-Fi Gazette', who: 'Reginald Ohm', bias: -0.3 },
    { name: 'Teen Swoon', who: 'Penny Locket', bias: 0.4 },
  ],
  [
    { name: 'Rolling Scone', who: 'Duke Marlowe', bias: 0 },
    { name: 'Snarl!', who: 'Razor McGee', bias: -0.4 },
    { name: 'Glitterbox', who: 'Trixie Bell', bias: 0.5 },
    { name: 'Stereo Snob', who: 'Gordon Watt', bias: -0.2 },
  ],
  [
    { name: 'Spin Cycle', who: 'Roxy Vance', bias: 0 },
    { name: 'Amp Damage', who: 'Brick Malone', bias: 0.1 },
    { name: 'The Quarterly Quaver', who: 'Nigel Pemberton', bias: -0.4 },
    { name: 'Fresh Wax', who: 'Dee Monroe', bias: 0.3 },
  ],
  [
    { name: 'Pitchforks & Torches', who: 'Julian Ashworth-Kemp', bias: -0.6 },
    { name: 'mp3blogz', who: 'xX_djkevin_Xx', bias: 0.5 },
    { name: 'Rolling Scone', who: 'Mara Quince', bias: 0.1 },
    { name: 'Liner Notes Daily', who: 'Tre Banks', bias: 0 },
  ],
  [
    { name: 'Pitchforks & Torches', who: 'Odile Fenn', bias: -0.5 },
    { name: 'Stereogloom', who: 'Hank Dorsey', bias: -0.1 },
    { name: 'Consequence of Noise', who: 'Bea Lumen', bias: 0.2 },
    { name: 'TubeReviewz', who: 'Chad Micstand', bias: 0.4 },
  ],
  [
    { name: 'The Melon Report', who: 'Tony Cantaloupe', bias: -0.4 },
    { name: 'RateMyMixtape', who: 'user_8841', bias: -0.2 },
    { name: 'FlipClip Reacts', who: 'Kayla Sparkle', bias: 0.5 },
    { name: 'Playlist Brain', who: 'Curator Bot 4.2', bias: 0.1 },
  ],
];

export const QUIPS = [
  // 1-3
  ['I unplugged my own ears.', 'A cry for help in 4/4.', 'My cat filed a complaint.', 'Somewhere, a metronome weeps.', 'Bold of them to release this.', 'I’ve heard better from a fridge.'],
  // 4-5
  ['Perfectly adequate wallpaper.', 'It exists. I was there.', 'Skippable, but politely.', 'Half an idea, twice as long.', 'Sounds like a soundcheck.', 'Fine for a lift. A slow lift.'],
  // 6-7
  ['Solid stuff with a few rough edges.', 'Grows on you by the second chorus.', 'A decent tune. I’d nod along.', 'Promising. Sand off the corners.', 'Good bones, wobbly furniture.', 'Worth a spin on a Tuesday.'],
  // 8-9
  ['An instant earworm. Send help.', 'This is going straight on my mixtape.', 'Goosebumps by the second verse.', 'Turned it up. Neighbours thanked me.', 'Effortless, or made to sound it.', 'The chorus should be illegal.'],
  // 10
  ['A landmark. I wept into my notepad.', 'They will teach this in schools.', 'Flawless. I have nothing to fix.', 'The sound of a generation.', 'I listened nine times. Going for ten.', 'Frame it. Hang it in a museum.'],
];
export const FIT_QUIPS = {
  4: ['{g} about {t}? A match made in heaven.', 'Finally, a {g} song that does {t} justice.'],
  3: ['{g} and {t} get along nicely.'],
  1: ['Not sure {t} belongs in a {g} song.', '{g} about {t} is a stretch.'],
  0: ['{g} about {t}? Who approved this?', 'Never again with {g} and {t}. Please.'],
};
export const FLUB_QUIP = ['Did anyone listen back before pressing this?', 'I can hear a chair falling over.', 'Riddled with bum notes.'];
export const REPEAT_QUIP = 'Didn’t they release this last year?';

// Headlines keyed by year.
export const NEWS = [
  [1966, 'Welcome to 1966', 'Pop is in colour now. Grab a guitar, pick a genre and a theme, and cut your first single.'],
  [1967, 'Summer of Love', 'Flowers in hair, feedback in the air. Audiences want something warmer and stranger.'],
  [1968, 'Funk arrives', 'A drummer lands hard on the one and refuses to leave. Funk can now be researched.'],
  [1969, 'Half a million in a muddy field', 'A festival in a dairy paddock proves young people will stand in rain for three days for the right chord.'],
  [1970, 'Island rhythms cross the sea', 'Reggae drifts out of Kingston sound systems. Research it to catch the wave.'],
  [1971, 'Something heavy this way comes', 'Factory workers tune their guitars down. Metal is born, and can be researched.'],
  [1972, 'Glitter shortage grips nation', 'Glam rockers have bought every sequin on Earth.'],
  [1974, 'Four on the floor', 'DJs extend the best bit of the record forever. Disco can now be researched.'],
  [1975, 'Cassettes get serious', 'Tapes shed their reputation for dictation. The cassette is now a real format.'],
  [1976, 'Three chords and an attitude', 'Punk sneers its way out of the basement. Research it before your parents do.'],
  [1977, 'Disco fever peaks', 'Dance floors light up from below. Trousers reach maximum width.'],
  [1979, 'Disco demolition night', 'A stadium blows up a crate of disco records. The genre’s popularity dips, for now.'],
  [1980, 'Synthesizers go pop', 'Men with severe haircuts and one finger each conquer the charts. Synthwave unlocked for research.'],
  [1981, 'Television discovers music', 'A channel that only plays videos launches. Looking interesting is now part of the job.'],
  [1982, 'The Bronx speaks', 'MCs and breakbeats take over block parties. Hip-Hop can now be researched.'],
  [1983, 'The album that ate the world', 'One record sells to literally everyone. Choreographed zombies seen in the street.'],
  [1984, 'The compact disc', 'Seventeen shiny minutes? Seventy-four! CDs promise perfect sound forever.'],
  [1985, 'The world sings as one', 'A two-continent broadcast beams a charity concert to two billion people.'],
  [1988, 'Warehouse party', 'Chicago and Detroit wire drum machines to the human heart. House can now be researched.'],
  [1991, 'Flannel sweeps the charts', 'Three chords from Seattle end the reign of hairspray overnight.'],
  [1994, 'Unplugged everything', 'Every rock band sits on a stool and looks thoughtful.'],
  [1996, 'Dial-up dreams', 'The internet arrives at 28.8 kilobits. One song takes forty minutes and a patient mother.'],
  [1999, 'ShareBear happens', 'A student shares the world’s music for free. Labels reach for their lawyers.'],
  [2001, 'A thousand songs in your pocket', 'Also: ringtones. People pay $3 for eight seconds of beeping.'],
  [2002, 'TunePouch opens', 'Ninety-nine cents a song, legally this time.'],
  [2005, 'Broadcast yourself', 'A video site lets anyone be a star from their bedroom. You feel seen.'],
  [2007, 'Pay what you want', 'A famous band sells an album for whatever fans feel like. Accountants faint.'],
  [2009, 'Streamify takes off', 'All the music, all the time. Artists squint at royalty statements.'],
  [2012, 'A dance breaks a billion', 'A horse-riding dance becomes the first video to pass a billion views.'],
  [2013, 'Surprise album', 'A superstar drops an album at midnight with no warning. Marketing departments panic.'],
  [2016, 'Streaming eats the world', 'For the first time, most music money comes from streams.'],
  [2018, 'FlipClip goes global', 'Fifteen-second clips now break more hits than radio.'],
  [2020, 'Concerts from the couch', 'The world stays in. Livestreams and bedroom pop boom.'],
  [2022, 'Vinyl outsells CDs', 'The comeback nobody in 1990 predicted. Dust off the turntable.'],
  [2024, 'The algorithm knows', 'Playlists predict your mood. Nobody knows who picks the songs anymore.'],
];

export const GIGS = [
  ['Open mic at the Rusty Spoon', 'Wedding reception', 'School dance', 'Jingle for Bob’s Tyres', 'Battle of the bands', 'Supermarket opening'],
  ['Pub residency', 'Session for a toothpaste ad', 'Support slot at the Roxy', 'Cruise ship lounge', 'Local radio live session', 'County fair main stage'],
  ['Film soundtrack cue', 'Festival side stage', 'Late-night TV spot', 'Car commercial', 'Corporate awards night', 'Produce a rival’s B-side'],
  ['Halftime show', 'Stadium support', 'Blockbuster theme song', 'Global sneaker campaign', 'Royal jubilee concert', 'Video game soundtrack'],
];

export const LABELS = ['Colossal Records', 'Big Wax Co.', 'Gilded Gramophone', 'Fizzgig Records', 'Jam Jar Records', 'Monolith Music', 'Blue Kite Sound', 'Loudmouth Ltd'];

export const RIVALS = [
  ['The Trembling Ferns', 'Dot Calloway', 'Marvin Greaves', 'The Kinkajous', 'Loretta Vane', 'Pip & the Pipsqueaks', 'The Satin Trio', 'Jimmy Thunderclap'],
  ['Vavavoom', 'Silver Meadow', 'The Boogie Brothers', 'Blanche Voltage', 'Rex Regalia', 'Civic Disorder', 'Donna Midsummer', 'Iron Weathervane'],
  ['Maxine Mirage', 'The Artist Called Kevin', 'Glitter & Grit', 'Cardigan Season', 'MC Topography', 'Wanda Skylark', 'Pastel Machinery', 'Hair Apparent'],
  ['Krystal Klear', 'Five Alarm Boyband', 'The Dial Tones', 'Lil Spreadsheet', 'Jaded Arcade', 'Monsieur Robot', 'Gwen Pylon', 'Lukewarmplay'],
  ['Aurelia Gold', 'The Tallest Indie', 'DJ Spreadsheet', 'Lady Prism', 'Bruno Satellite', 'Foxes in Socks', 'Noah Kettle', 'Imelda Storm'],
  ['Sabrina Sixpence', 'The Weeknight', 'Moss & Marble', 'Lil Algorithm', 'Cleo Moonwater', 'Hyperpoppy', 'Teddy Lull', 'Zara Zenith'],
];

// Choice events. Effects are in "units" scaled to the current studio:
// cash = multiples of one gig fee, fans = share of current fans, muse, hype, energy, xp, stat.
// risk: [chance, winEffects, loseEffects, winText, loseText]
const E = (id, title, text, opts, extra = {}) => ({ id, title, text, opts, ...extra });
const O = (label, fx, result, extra = {}) => ({ label, fx, result, ...extra });
export const EVENTS = [
  E('strings', 'A mysterious pedal', 'A stranger at the flea market swears this dented box once belonged to a legend.', [
    O('Buy it', { cash: -0.4 }, '', { risk: [0.6, { stat: [1, 8], muse: 8 }, { muse: 1 }, 'It sings like nothing else. Craft +8.', 'It only makes a smell. At least you learned something.'] }),
    O('Walk on', {}, 'You keep your money and your dignity.'),
  ]),
  E('interview', 'Interview ambush', 'A reporter asks what you really think of the biggest act in the country.', [
    O('Be gracious', { fans: 0.04 }, 'Fans call you classy.'),
    O('Start beef', { hype: 30 }, '', { risk: [0.55, { fans: 0.12 }, { fans: -0.08 }, 'The public takes your side. Beef sells!', 'That backfired spectacularly.'] }),
  ]),
  E('flood', 'Burst pipe', 'Water is pouring through the ceiling onto the good amplifier.', [
    O('Pay for repairs', { cash: -0.5 }, 'Dry, safe and slightly poorer.'),
    O('Record the drips', { muse: 10, energy: -20 }, 'Percussive! Exhausting, but percussive.'),
  ]),
  E('muse', '3 a.m. inspiration', 'A full chorus arrives in a dream. The notebook is in the other room.', [
    O('Get up and write', { muse: 12, energy: -15 }, 'You caught every word.'),
    O('You’ll remember it', { energy: 20 }, 'You did not remember it. Great sleep, though.'),
  ]),
  E('charity', 'Charity single', 'You’ve been asked to join an all-star charity recording.', [
    O('Join in', { fans: 0.1, energy: -15, hype: 10 }, 'Forty singers, one microphone, a lot of goodwill.'),
    O('Send a cheque', { cash: -0.5, fans: 0.05 }, 'Quietly generous.'),
    O('Decline', {}, 'You sit this one out.'),
  ]),
  E('ad', 'Selling out?', 'Fizzo Cola wants your sound for a commercial. The cheque is enormous.', [
    O('Take the money', { cash: 2.5, fans: -0.06 }, 'Ka-ching. Some fans mutter about integrity.'),
    O('Refuse loudly', { fans: 0.08, hype: 15 }, 'Your principles make the papers.'),
  ], { minTier: 1 }),
  E('bootleg', 'Bootleg tapes', 'Someone is selling recordings of your rehearsals outside gigs.', [
    O('Call a lawyer', { cash: -0.4, muse: 4 }, 'The bootlegs vanish.'),
    O('Sign them', { fans: 0.08, hype: 10 }, 'Fans adore the gesture. The bootlegger weeps.'),
  ]),
  E('burnout', 'Creative block', 'Every chord sounds like every other chord.', [
    O('Take a holiday', { cash: -0.4, energy: 60, muse: 6 }, 'Sea air fixes most things.'),
    O('Push through', { energy: -20, xp: 60 }, 'Grim, but character-building.'),
  ]),
  E('fanmail', 'A sack of fan mail', 'One letter contains a hand-drawn comic about your last release.', [
    O('Write back personally', { fans: 0.07, energy: -10 }, 'That fan tells everyone. Twice.'),
    O('Hire them as artist', { cash: -0.3, hype: 25 }, 'The artwork is sensational.'),
  ]),
  E('doc', 'Documentary crew', 'A film crew wants to follow you around for a month.', [
    O('Let them in', { hype: 25, energy: -10 }, '', { risk: [0.7, { fans: 0.1 }, { fans: -0.05 }, 'Critics call it “achingly honest”.', 'They kept the bit with the yoghurt.'] }),
    O('Keep it private', { energy: 15 }, 'Some mystery never hurt.'),
  ], { minTier: 1 }),
  E('feud', 'Band squabble', 'Two of your bandmates both claim they wrote the bridge.', [
    O('Split the credit', { energy: 10, xp: 20 }, 'Grudging handshakes all round.'),
    O('Settle it with a cook-off', { cash: -0.2, energy: 30, muse: 5 }, 'Nobody wins. Everybody eats.'),
  ], { minCrew: 3 }),
  E('poach', 'Poachers', 'A major label is trying to lure away one of your players.', [
    O('Offer a bonus', { cash: -0.8, xp: 80 }, 'Loyalty bought, and honestly earned.'),
    O('Give a stirring speech', {}, '', { risk: [0.65, { energy: 30, xp: 40 }, { energy: -30 }, 'There isn’t a dry eye in the room.', 'You compared them to a family of otters. It did not land.'] }),
  ], { minCrew: 2 }),
  E('gear', 'Studio clearance sale', 'A famous studio is closing and selling everything.', [
    O('Buy the console', { cash: -1, stat: [1, 10] }, 'Warm, humming, magnificent. Craft +10.'),
    O('Buy the odd bits', { cash: -0.3, muse: 10 }, 'A haunted theremin and a gong.'),
    O('Skip it', {}, 'You have enough cables.'),
  ]),
  E('contest', 'Songwriting contest', 'The regional songwriting prize is open for entries.', [
    O('Enter something daring', { energy: -10 }, '', { risk: [0.5, { cash: 2, hype: 20 }, { muse: 5 }, 'First prize! The trophy is shaped like a quaver.', 'The judges “didn’t get it”.'] }),
    O('Judge instead', { cash: 0.5, muse: 3 }, 'You hear 200 songs about rain.'),
  ]),
  E('noise', 'Noise complaint', 'The neighbours have had enough of the kick drum.', [
    O('Bake them cookies', { cash: -0.1, fans: 0.03 }, 'They’re fans now. They have requests.'),
    O('Invite them to listen', { hype: 10 }, '', { risk: [0.6, { fans: 0.06, muse: 4 }, { energy: -15 }, 'Mrs Petrakis from next door has incredible pitch.', 'They brought a decibel meter.'] }),
  ], { maxTier: 1 }),
  E('tax', 'Tax audit', 'A polite letter questions why you expensed a fog machine as “weather”.', [
    O('Pay up', { cash: -0.8 }, 'Painful but over.'),
    O('Contest it', { energy: -15 }, '', { risk: [0.5, { cash: 0.5 }, { cash: -1.5 }, 'The fog machine is ruled essential.', 'You now owe interest on weather.'] }),
  ], { minTier: 2 }),
  E('mentor', 'An old master calls', 'A retired legend offers to coach you for a week.', [
    O('Accept humbly', { cash: -0.5, stat: [0, 10] }, 'You learn more in a week than in a year. Soul +10.'),
    O('Just jam', { muse: 10, energy: -10 }, 'No notes taken, many felt.'),
  ]),
  E('leak', 'Demo leaked!', 'An unfinished demo is doing the rounds.', [
    O('Lean into it', { hype: 35 }, 'Scarcity! Mystique! Mild panic.'),
    O('Shrug it off', { fans: 0.03 }, 'Cool as anything.'),
  ], { minTier: 1 }),
  E('award', 'Lifetime lunch', 'The Musicians’ Guild invites you to give a speech.', [
    O('Prepare for days', { energy: -15, fans: 0.06, hype: 10 }, 'Standing ovation.'),
    O('Wing it', {}, '', { risk: [0.5, { hype: 30 }, { fans: -0.04 }, 'Effortlessly charming.', 'You thanked your dentist for six minutes.'] }),
  ], { minTier: 2 }),
  E('busk', 'Spotted a prodigy', 'A busker outside the station is playing your song better than you do.', [
    O('Trade licks', { muse: 8, stat: [2, 6] }, 'You pick up a few tricks. Speed +6.'),
    O('Drop a big tip', { cash: -0.2, fans: 0.05 }, 'The crowd cheers. Lovely press.'),
  ]),
  E('pirate', 'Pirate radio', 'An unlicensed station on a boat is playing you hourly.', [
    O('Broadcast live from deck', { energy: -15, fans: 0.1, hype: 15 }, 'Seasick and sensational.'),
    O('Stay on shore', { muse: 3 }, 'Dry socks prevail.'),
  ], { years: [1966, 1990] }),
  E('fileshare', 'Everyone’s downloading you', 'Your songs are the most shared files on ShareBear. For free.', [
    O('Thank the fans', { fans: 0.15, cash: -0.3 }, 'Goodwill soars. The accountant sighs.'),
    O('Sue a teenager', { cash: 0.8, fans: -0.1 }, 'You win in court and lose everywhere else.'),
  ], { years: [1999, 2008] }),
  E('viral', 'Accidental meme', 'A clip of you sneezing in rhythm has ten million views.', [
    O('Sample the sneeze', { hype: 35, muse: 5 }, 'Gesundheit, but make it a banger.'),
    O('Log off', { energy: 25 }, 'Inner peace restored.'),
  ], { years: [2008, 9999] }),
  E('ai', 'Robot doppelgänger', 'An AI clone of your voice has released forty albums this morning.', [
    O('Out-sing it live', { energy: -20, fans: 0.12 }, 'Humans: still undefeated.'),
    O('License it', { cash: 2, fans: -0.05 }, 'Your clone works harder than you do.'),
  ], { years: [2021, 9999] }),
  E('video', 'Outrageous video pitch', 'A director proposes 400 litres of custard and a live llama.', [
    O('Fund it', { cash: -1, hype: 45 }, 'Iconic. The llama gets an agent.'),
    O('One camera, one take, free', { hype: 10, energy: -10 }, 'Shot on a borrowed camcorder. Tasteful. Respected.'),
  ], { years: [1981, 9999], minTier: 1 }),
  E('lost', 'Lost chord', 'You find a cassette labelled “DO NOT PLAY – 1974” in a second-hand coat.', [
    O('Play it', { muse: 10 }, '', { risk: [0.7, { muse: 10, stat: [3, 6] }, { energy: -20 }, 'A forgotten masterpiece. Muse +6.', 'Ninety minutes of yodelling.'] }),
    O('Obey the label', { energy: 5 }, 'Some doors stay shut.'),
  ], { years: [1980, 9999] }),
];

export const RANKS = [
  [0, 'Bedroom hopeful'], [1200, 'Local hero'], [3000, 'Cult favourite'], [6000, 'Chart regular'],
  [10000, 'Hit machine'], [15000, 'Superstar'], [21000, 'Hall of Famer'], [28000, 'Immortal legend'],
];
export const rankFor = score => RANKS.reduce((r, [min, name]) => (score >= min ? name : r), RANKS[0][1]);

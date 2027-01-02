// Level Two (chapters 17–27). Dialogue is paraphrased.
import { Q, say, talk, go, use, get, fight, play, quiz, travel, choose } from './dsl.js';

export const STORY2 = [
  Q(17, 'Pen Pals', 'goonies', { lvl: 45, sum: 'Months of messages, shared quests and a growing friendship with Art3mis.' }, [
    say(`@art3mis: So, Mr. First Place. Any luck with the captain?
@me: Would I tell you?
@art3mis: No. Want to compare notes anyway? Strictly quid pro quo.
Weeks of this. Then months. Somewhere along the way I finished school and stopped counting the hours we spent talking.`),
    talk('art3mis', 'house', 'Meet Art3mis in the Goondocks', `art3mis: One-day co-op run. Try to keep up, ace.
me: I've seen this film about forty times.
art3mis: Only forty?`),
    use('map', 'Unroll the old treasure map', `art3mis: X marks the spot under the old restaurant. Naturally it's full of criminals.`, { verb: 'Read map', ally: ['art3mis'] }),
    fight('lounge', 'Get past the Fratellis', [{ thug: 3 }, { thug: 4 }], `art3mis: Not terrible. For a keyboard cowboy.`, { ally: ['art3mis'] }),
    fight('cove', 'Cross the caves to the pirate cove', [{ skeleton: 4, bat: 2 }, { skeleton: 5 }], null, { ally: ['art3mis'] }),
    get('treasure', 'Claim One-Eyed Willy\'s treasure', 'gem', `art3mis: We make a pretty good team. Don't let it go to your head.`, { n: 5, spread: 1.5, cr: 20000, ally: ['art3mis'] }),
    travel('gygax', 'Keep levelling across the OASIS'),
    fight('kobolds', 'Clear out the kobold warrens on Gygax', [{ kobold: 6 }, { kobold: 5, shaman: 1 }], null, { ally: ['art3mis'] }),
    fight('orcs', 'Break the orc war camp', [{ orc: 4 }, { orc: 4, shaman: 2, troll: 1 }], `Level after level. Warrior first, then mage. The kid with the iron sword is a long way behind me.`, { ally: ['art3mis'], gear: ['elfsword', 'mount'], cr: 20000 }),
    talk('art3mis', 'village', 'Share what you have learned', `me: I think the captain is Cap'n Crunch. John Draper, the phone phreak. His toy whistle blew a 2600 hertz tone.
art3mis: I had the same thought. Every cereal-related dungeon I've tried is a dead end.
me: My real name is Wade.
art3mis: ...You shouldn't have told me that. But I'm glad you did.`),
    choose('art3mis', '"Why do you trust me, Wade?"', [['"Because you\'re the only one who gets it."', 'art3mis: Careful. That almost sounded sincere.'], ['"Honestly? No idea."', 'art3mis: Ha. Honest, at least.']], { cast: { art3mis: 'village' } }),
  ]),

  Q(18, 'The Distracted Globe', 'neonoir', { lvl: 50, outfit: 'banzai', sum: "Og's birthday party ends in plasma fire." }, [
    say(`An invitation from the Great and Powerful Og himself: his seventy-third birthday, at the Distracted Globe. The High Five are all on the list.`),
    use('curb', 'Park the DeLorean', `me: Stainless steel, flux capacitor, a few illegal upgrades. I shrink it and pocket it. Perks of a dual zone.`, { verb: 'Park', show: ['delorean'] }),
    talk('doorman', 'stairs', 'Get past the doorman', `doorman: Parzival. You're on the list. No fighting on the dance floor.`),
    travel('globe', 'Climb the crystal stairs'),
    talk('aech', 'aech', 'Find Aech in the crowd', `aech: Look at you in a bow tie! Og's behind the decks. Gravity's optional up there.`),
    talk('klingon', 'bar', 'Order something at the bar', `klingon: One Pan Galactic Gargle Blaster. Drink it slowly, gunter.`),
    talk('og', 'stage', 'Wish Og a happy birthday', `og[wave]: Parzival! Glad you came. Don't take any wooden nickels from those corporate clowns.`, { cast: { og: ['dj', 'dance'] } }),
    talk('art3mis', 'art3mis', 'Find Art3mis', `art3mis: Nice bow tie, ace. Dance with me?`),
    play('rhythm', 'floor', 'Dance with Art3mis in zero gravity', `The floor falls away and we drift among a hundred other dancers.`, { o: { song: 'club' }, cast: { art3mis: ['floor', 1.5, 0, 'dance'] }, pre: 'Dance' }),
    choose('art3mis', 'A slow song begins. The words come out before I can stop them.', [['"I think I\'m in love with you."', 'art3mis: Wade, stop. You don\'t know me. You know an avatar.'], ['"Come away with me after this is over."', 'art3mis: There is no after. Not while we keep doing this.']], { cast: { art3mis: ['floor', 1.2, 0] }, at: 'floor' }),
    say(`art3mis: We've both stopped hunting. IOI hasn't. This has to end until the Hunt does. I'm sorry.
The music cuts. Something blows a hole in the sphere.`, { cast: { art3mis: ['floor', 1.2, 0] }, fx: 'boom' }),
    fight('breach', 'Repel the Sixer raid', [{ raider: 4 }, { raider: 5, sixerb: 2 }, { raider: 4, sixerm: 2 }], `Red lightning pours from Og's hands and the last raiders turn to ash. When the smoke clears, Art3mis is gone.`, { ally: ['aech', 'ogw'] }),
  ]),

  Q(19, 'Apartment 4211', 'apt', { lvl: 60, outfit: 'wade0', sum: 'Six months alone in a sealed room.' }, [
    say(`December. Six months since the party. Blacked-out windows, a vault door, and a haptic rig that cost more than my whole stack.`),
    use('max', 'Wake your system agent', `max: G-g-good evening, Wade. It's 7:18. You look terrible, by the way.
wade: Thanks, Max. Open the rig.
max: Can't. Fitness lockout. You know the rules you set.`, { verb: 'Wake Max', cast: { max: ['max', 0, 1.4] } }),
    play('rhythm', 'rig', 'Complete the mandatory workout', `max: Adequate! The rig is yours. Try to have a personality in there.`, { o: { song: 'fitness', title: 'Fitness lockout' }, pre: 'Exercise' }),
    use('window', 'Look at the painted-over window', `wade: I built myself a cell and called it safety. Some days the only voice I hear is Max's.`, { verb: 'Look' }),
    use('rig', 'Step into the rig and log in', `wade: New pass phrase. A line about nobody ever getting what they want, and that being beautiful.`, { verb: 'Log in', fx: 'login' }),
  ]),

  Q(20, 'Falco', 'falco', { lvl: 80, sum: 'A fortress in an asteroid, and an unlikely friendship with two brothers.' }, [
    use('command', 'Check in at the command centre', `me: Falco. My own rock in Sector Fourteen. I voted in the OASIS elections this morning: Cory Doctorow and Wil Wheaton again.`, { verb: 'Use console', gear: ['vorpal', 'hale', 'jet'] }),
    play('scan', 'tv', 'Schedule tonight\'s lineup on Parzival-TV', `me: Giant robots and rubber monsters all evening. My ratings are modest. Hers are enormous.`, { o: { title: 'Tune the broadcast' }, pre: 'Browse channels' }),
    say(`Eight weeks of unanswered messages to Art3mis. I even stood outside her palace holding a boombox over my head. Nothing.
Aech and I drifted too. The only people I still run with are, of all people, Daito and Shoto.`),
    travel('tokusatsu', 'Answer Shoto\'s call from Tokusatsu'),
    talk('shoto', 'meet', 'Meet the brothers', `daito: This quest was made for three. We require a third, and you are the only one we trust.
shoto: Thirty-nine episodes of the original Ultraman. We watched them all together!`, { form: 'mech_s', cast: { daito: ['meet', 22, -4] } }),
    fight('arena', 'Defend the city from the kaiju', [{ kaiju_s: 2 }, { kaiju: 1 }], `sys: Quest complete. Award: the Beta Capsule.`, { form: 'mech_s', ally: ['g_daito', 'g_shoto'] }),
    choose('daito', 'There is one capsule and three of us.', [['"Keep it. This is your world."', 'daito[bow]: You are a man of honour, Parzival. We will not forget this.'], ['"It belongs with the two of you."', 'shoto: Truly? Thank you, Parzival-san!']], { form: 'mech_s', cast: { daito: 'arena', shoto: ['arena', 22, 4] }, at: 'edge' }),
    travel('falco', 'Return to Falco', { auto: 1 }),
    say(`sys: The Scoreboard has changed. ART3MIS — 129,000. The Jade Key has been found.`, { fx: 'board' }),
  ]),

  Q(21, 'Dethroned', 'falco', { lvl: 90, sum: 'Art3mis takes the lead and the Sixer fleet moves.' }, [
    say(`@news: PARZIVAL DETHRONED. Within the hour the entire IOI fleet was seen heading for Sector Seven.
me: Fyndoro's Tablet of Finding. Sorrento paid a fortune for an artifact that locates any avatar once a day.`),
    quiz('command', 'Work the quatrain again', [['The clue has how many words?', 'Twenty-four', 'Twelve', 'Forty'], ['Who is "the captain" most likely to be?', "Cap'n Crunch", 'Captain Kangaroo', 'Captain Kirk']], `me: I've searched every obvious world in Sector Seven. I need to clear my head.`, { title: 'The quatrain' }),
    get('armory', 'Gear up in the armoury', 'ring', `Hale Mail, twin blasters, a vorpal blade, gauntlets, an amulet. Everything a maxed-out gunter could want.`, { n: 4, spread: 3, gear: ['gauntlets', 'amulet', 'gem'] }),
    go('hangar', 'Take the lift down to the hangar', `me: The Vonnegut. Liberated from a clan of overconfident pirates. She used to be called the Kaylee.`),
    travel('archaide', 'Fly to Archaide through the stargate'),
  ]),

  Q(22, 'The Perfect Game', 'archaide', { lvl: 92, sum: 'Beneath the vector planet, one cabinet waits for a perfect score.' }, [
    go('tube', 'Cross the wireframe surface to the glowing entrance', `Archaide: the largest classic arcade museum in the OASIS, buried in layers under a vector-graphics crust.`),
    travel('arcade', 'Descend'),
    use('museum', 'Visit the Gregarious museum', `Tennis for Two, 1958. Spacewar!, 1962. And a bronze Halliday nobody has managed to scratch.`, { verb: 'Look around' }),
    talk('cook', 'counter', 'Order at Happytime Pizza', `cook: Welcome to Happytime! Order here and a real slice shows up at your real door.
me: Halliday came to a place just like this after school. Why hide a copy of it down here?`),
    use('table', 'Buy a quarter for the game room', `One quarter from the change machine. A handwritten note on Defender promises free pizza to whoever beats the owner's high score.`, { verb: 'Buy quarter' }),
    use('pacman', 'Inspect the dark cabinet marked OUT OF ORDER', `Between Galaga and Dig Dug, unplugged. A 1981 quarter sits on the marquee and won't budge. A perfect game of Pac-Man scores 3,333,360.`, { verb: 'Plug in', hide: ['ooo'] }),
    play('maze', 'pacman', 'Play a perfect game of Pac-Man', `The machine chimes. The quarter that was stuck to the cabinet drops into my palm. I can't drop it, trade it or identify it.`, { hide: ['ooo'], give: 'quarter', pre: 'Insert coin', o: { hard: 1 } }),
    say(`sys: Aech — 128,000.
He has the Jade Key too. No message from him. Just an image: the cover of the hint book for an old text adventure.
me: Zork. Of course. A neglected house, nineteen treasures, a trophy case. H, you beautiful cheat.`),
  ]),

  Q(23, 'West of House', 'frobozz', { lvl: 95, score: 128000, sum: 'Nineteen treasures in the Great Underground Empire.' }, [
    go('west', 'Walk up to the white house', `sys: West of House. You are standing in an open field west of a white house, with a boarded front door.`),
    use('mailbox', 'Open the small mailbox', `A leaflet: Welcome to Zork. I leave it where it is. Tradition.`, { verb: 'Open mailbox' }),
    go('window', 'Go around back to the window left ajar'),
    travel('zork', 'Climb inside'),
    get('kitchen', 'Take the sack and supplies from the kitchen', 'garlic', null, { n: 3, spread: 2 }),
    use('cupboard', 'Search the cupboard', `A box of Cap'n Crunch with a plastic whistle inside. I blow. Not a sound.`, { verb: 'Search', give: 'whistle' }),
    get('living', 'Take the sword and the brass lantern', 'lantern', null, { n: 2, spread: 2 }),
    use('trapdoor', 'Move the rug and open the trapdoor', `The way down. I prop it so it can't slam. It slams anyway.`, { verb: 'Open' }),
    fight('troll', 'Defeat the troll', [{ troll: 1, kobold: 2 }]),
    get('cellar', 'Collect the treasures of the cellar', 'trophy', null, { n: 4, spread: 6 }),
    fight('cyclops', 'Overcome the Cyclops', { cyclops: 1 }),
    get('cyclops', 'Gather the Cyclops\'s hoard', 'chalice', null, { n: 5, spread: 7 }),
    fight('thief', 'Outfight the thief', { masterthief: 1 }),
    get('thief', 'Recover what the thief stole', 'crownitem', null, { n: 5, spread: 7 }),
    fight('grue', 'Face what lurks in the dark', [{ wraith: 2 }, { grue: 1 }], `It is pitch black no longer.`),
    get('grue', 'Collect the last treasures', 'gem', `Nineteen. Every one.`, { n: 5, spread: 7 }),
    use('case', 'Place all nineteen treasures in the trophy case', `A map to a hidden barrow appears. I cover the whistle's third hole and blow one clear 2600 hertz note. The whistle becomes a key wrapped in silver foil. Underneath: polished jade.`, { verb: 'Fill the case', give: 'jade', fx: 'levelup' }),
    quiz(null, 'Read the clue in the foil wrapper', [['The key reads: "Continue your quest by taking the test." What is the next step of the Hunt?', 'Take a test of some kind', 'Collect nineteen more treasures', 'Return to the Tomb of Horrors']], `The sky outside is already full of gunships.`, { auto: 1 }),
    travel('frobozz', 'Escape the house', { at: 'window' }),
    fight('battle', 'Break through the Sixer blockade', [{ sixer: 4, sixerb: 2 }, { sixer: 4, sixerm: 2, sixerb: 2 }], `@aech: Sorry I went quiet, Z. We're even now? 
me: We're even.`, { ally: ['gunter', 'gunter2'] }),
  ]),

  Q(24, 'Sixes and Sevens', 'falco', { lvl: 96, sum: 'IOI pulls ahead, and a name vanishes from the board.' }, [
    use('command', 'Watch the Scoreboard', `Sorrento takes the Jade Key. Then another Sixer, and another. They hold the southern instances of Frobozz behind a wall of guns.`, { verb: 'Watch' }),
    quiz('command', 'Guess what "the test" could be', [['Which of these is a famous test?', 'The Kobayashi Maru', 'The Kessel Run', 'The Wilhelm Scream']], `me: Starfleet exams, cola challenges, chocolate factories. I've tried hundreds. So have they, with five thousand people.`, { title: 'Long shots' }),
    say(`sys: 6:12 a.m. IOI-655321 — 328,000. The Second Gate is open.
One by one the top ten fills with numbers. Then Sorrento's score jumps again. The Crystal Key.
max: You have no new messages. You have no new messages. You have...`, { fx: 'alarm' }),
    go('hangar', 'Pace the empty hangar', `me: It's over. Five years, and a corporation solved it with a spreadsheet.`),
    use('mail', 'One message is waiting', `@shoto: Parzival. Please come. It concerns my brother's bequest.`, { verb: 'Open message' }),
  ]),

  Q(25, 'Bequest', 'dojo', { lvl: 97, sum: 'Shoto tells what happened to Daito.' }, [
    talk('shoto2', 'shoto', 'Sit with Shoto', `shoto2: My brother is dead. Not his avatar. Him.
me: Shoto... what happened?`, { pose: 'seiza', cast: { shoto2: ['shoto', 'seiza'] } }),
    say(`shoto2: His name was Toshiro Yoshiaki. Men broke into his apartment in Tokyo while he was holding them off on Frobozz. The news calls it an accident.
shoto2: We were not really brothers. We met in a support group for those who shut themselves away. He was the closest friend I had.
shoto2: My true name is Akihide.
me: I'm Wade.`, { pose: 'seiza', cast: { shoto2: ['shoto', 'seiza'] } }),
    use('altar', 'Pay your respects to Daito', `I bow to the empty place where he should be kneeling.`, { verb: 'Bow', pose: 'bow' }),
    talk('shoto2', 'shoto', 'Accept Daito\'s bequest', `shoto2: He wanted you to have this. The Beta Capsule.
me: I can't take that.
shoto2: You must. I no longer care about the prize. I care that they do not win.`, { give: 'capsule', cast: { shoto2: ['shoto', 'seiza'] } }),
  ]),

  Q(26, 'The Second Gate', 'axrenox', { lvl: 98, score: 328000, sum: 'A unicorn, a test, and eight levels of Black Tiger.' }, [
    say(`Scanning the wrapper by voice reminds me of Deckard. Folding it reminds me of origami.
me: The unicorn.
The foil folds itself into exactly that. And the test must be the Voight-Kampff machine from Blade Runner.`, { give: 'unicorn' }),
    fight('cp0', 'Fight through the first checkpoint', { guard: 4 }),
    fight('cp1', 'Second checkpoint', { guard: 3, drone: 3 }),
    play('hack', 'cp2', 'Override the third checkpoint\'s lockdown', null, { o: { title: 'Default building code' }, pre: 'Hack panel' }),
    fight('cp3', 'Fourth checkpoint', { guard: 5, drone: 2 }),
    fight('cp4', 'The last checkpoint', [{ guard: 4, sixerb: 2 }, { guard: 4, drone: 4 }]),
    travel('tyrell', 'Ride the lift to the 440th floor'),
    fight('corridor', 'Clear the corridor', { guard: 5 }),
    use('owl', 'Look at the owl on its golden perch', `me: Is it artificial? Of course it is.`, { verb: 'Observe' }),
    use('vk', 'Sit at the Voight-Kampff machine', `The bellows pump and a scanner swings up to my eye. Nobody comes to ask questions. I run through them in my head anyway.`, { verb: 'Begin test' }),
    quiz('vk', 'Recall the test from the film', [['A tortoise lies on its back in the desert. What does that test measure?', 'Empathy', 'Reflexes', 'Memory'], ['Which film is this test from?', 'Blade Runner', 'Alien', 'Total Recall']], `A keyhole opens in the machine. The Jade Key turns, and a gate of green light stands where the machine was.`, { title: 'Voight-Kampff', show: ['gate2'] }),
    use('gate', 'Unlock the Jade Gate', null, { verb: 'Unlock', show: ['gate2'], fx: 'gate' }),
    travel('lanes', 'Step through', { auto: 1, show: ['gate2'] }),
    go('lanes', 'Recognise where you are', `me: Middletown Lanes. The bowling alley where Halliday spent his teens.`),
    use('tiger', 'Find the Black Tiger cabinet in the game room', `A swirling vortex on the screen pulls me in.`, { verb: 'Enter' }),
    travel('tiger', 'Fall into Black Tiger', { auto: 1 }),
    go('stage1', 'Leap across the floating discs', `sys: GO!`, { outfit: 'barbarian' }),
    fight('stage1', 'Survive the first onslaught', [{ blob: 5 }, { skeleton: 5 }], null, { outfit: 'barbarian' }),
    fight('stage2', 'Fight through the serpent pits', [{ asp: 5 }, { mummy: 2, ninja: 3 }], `A bearded sage offers supplies. Zenny well spent.`, { outfit: 'barbarian', cr: 10000 }),
    fight('stage3', 'Storm the last fortress', [{ minotaur: 2 }, { ninja: 4, minotaur: 1 }], null, { outfit: 'barbarian' }),
    fight('dragon', 'Slay the Black Dragon', { blackDragon: 1 }, `sys: The kingdom is free. The Second Gate is cleared.`, { outfit: 'barbarian', fx: 'levelup' }),
    use('reward', 'Choose your reward', `A row of giant robots. Eleven are crossed out, taken by Sixers. I pick Leopardon, from the Japanese Spider-Man show.`, { verb: 'Take Leopardon', give: 'robot', outfit: 'barbarian' }),
    say(`The credits end with OASIS PORT BY J. D. HALLIDAY. Then a symbol: a red star inside a circle. I know that star. It's on the cover of my favourite album.`, { outfit: 'barbarian' }),
  ]),

  Q(27, 'The Temples of Syrinx', 'syrinx', { lvl: 99, score: 353000, sum: 'A song hidden behind a waterfall reveals the Crystal Key.' }, [
    say(`me: 2112. Rush, 1976. A world ruled by priests who banned music, and one man who finds a guitar behind a waterfall.`),
    fight('steps', 'Slip past the priests\' patrols', [{ priest: 3, snowdog: 3 }]),
    use('temple', 'Inspect the altar of the red star', `The computers fall silent. The altar wants an offering, and my toy robot isn't it. The liner notes for Discovery mention a cave behind a waterfall.`, { verb: 'Inspect' }),
    go('falls', 'Find the waterfall to the south'),
    travel('grotto', 'Pass behind the falls'),
    use('push', 'Push the stalagmite aside', `Stone grinds on stone and a hidden chamber opens.`, { verb: 'Push', hold: 1.5 }),
    use('guitar', 'Draw the guitar from the stone', `A 1974 Les Paul. The moment I touch it, the chord rings through the rock.`, { verb: 'Take guitar', give: 'guitar' }),
    play('rhythm', 'guitar', 'Play the song of discovery', `The notes hang in the air and become words.`, { o: { song: 'discovery', title: 'Discovery' }, pre: 'Play', pose: 'guitar' }),
    say(`The first was circled in red metal. The second in green stone. The third is clearest crystal, and cannot be opened alone.
Cannot be opened alone. Halliday, who trusted no one, built a door that needs friends.`),
    travel('syrinx', 'Return to the temple', { at: 'steps' }),
    use('temple', 'Offer the discovery at the altar', `The guitar dissolves into light. In its place lies the Crystal Key, marked with a single calligraphic A.`, { verb: 'Make the offering', give: 'crystal', fx: 'levelup' }),
    say(`me: Castle Anorak, on Chthonia. That's where the last gate is. And IOI has wrapped the whole castle in an impenetrable shield.
I send everything I know to Aech, Art3mis and Shoto. Then I start on a very stupid plan.`),
  ]),
];

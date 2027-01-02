// Prologue and Level One (chapters 1–16). Dialogue is paraphrased.
import { Q, say, talk, go, use, get, fight, play, quiz, travel, choose } from './dsl.js';

export const STORY1 = [
  Q(0, "Anorak's Invitation", 'invitation', { lvl: 3, sum: 'The creator of the OASIS dies and leaves his fortune to whoever finds his Easter egg.' }, [
    say(`January, 2041. The world is short of fuel, food and patience. Then every screen carries the same bulletin.
@news: James Donovan Halliday, co-creator of the OASIS, has died at sixty-seven. He left no family and had not been seen in public for fifteen years.
A chime sounds in every inbox on Earth. The subject line reads: Anorak's Invitation.`),
    talk('halliday', 'dance', 'Watch the man dancing alone in the gym', `A lanky man in horn-rimmed glasses and a Space Invaders shirt dances by himself to a ska song about the dead.
halliday[wave]: Hello. If you're watching this, I'm gone. Sorry about the dancing. Actually, I'm not.`, { cast: { halliday: ['dance', 'dance'] }, pre: 'Watch' }),
    go('funeral', 'Follow the invitation into the funeral parlour', `The gym dissolves into a funeral parlour borrowed from an eighties teen comedy. Two 1984 quarters rest on the corpse's eyes.
A scroll of legal text unrolls down the aisle, faster and faster, until Halliday gives up on it and it bursts into gold dust.`),
    go('vault', 'See what is at stake', `halliday: My entire estate, including control of Gregarious Simulation Systems. More than two hundred and forty billion dollars.
halliday: It all goes to the first person who finds the Easter egg I've hidden inside the OASIS.`, { cast: { halliday: 'vault' } }),
    talk('jim', 'living', 'Look in on Halliday\'s childhood', `narr: 1980. Burnt-orange carpet, wood panelling, a Zenith television and the Atari 2600 he got for Christmas.
jim: This is Adventure. There's a grey dot hidden in the catacombs. Carry it through one particular wall and a secret room opens.
jim: Inside, in big flashing letters, is the name of the man who made the game. Warren Robinett. That was the first Easter egg.`, { verb: 'Watch' }),
    play('adventure', 'living', 'Find the secret room in Adventure', `jim: See? Somebody hid a piece of himself inside a game. I never forgot that.`, { auto: 1, o: { easy: 1 } }),
    talk('anorak', 'cavern', 'Enter the cavern of Anorak', `anorak: I have hidden my own egg in a secret room, somewhere in the OASIS.
anorak: Three keys lie hidden, and each opens a gate. Copper, then jade, then crystal. Pass every trial and the prize is yours.
anorak: The first clue is in the verse. Good hunting.`, { fx: 'gold' }),
    quiz(null, 'Remember the order of the keys', [['In what order must the three keys be found?', 'Copper, Jade, Crystal', 'Crystal, Jade, Copper', 'Jade, Copper, Crystal']],
      `The Scoreboard appears on Halliday's old website: ten rows, all reading JDH, all zero. Beside it sits Anorak's Almanac, a thousand pages of his obsessions.
Overnight the world falls in love with the 1980s. Egg hunters call themselves gunters. Years pass and nobody finds a thing.
Until the eleventh of February, 2045.`, { auto: 1 }),
  ]),

  Q(1, 'The Stacks', 'stacks', { lvl: 3, outfit: 'wade', sum: 'Wade Watts wakes in a tower of trailers outside Oklahoma City and slips away to his hideout.' }, [
    say(`wade: Gunfire woke me again. I sleep in the laundry nook of my aunt's trailer, wedged between the wall and the dryer.
wade: Fifteen of us share this double-wide. It sits near the top of a stack twenty-two trailers high, out past the edge of Oklahoma City.
wade: My name is Wade Watts. My dad named me like a superhero. He was shot looting a grocery store during a blackout.`),
    play('robotron', 'home', 'Play a round of Robotron on the salvaged laptop', `wade: Robotron 2084. Save the last human family. Some mornings that feels about right.`, { auto: 1, o: { easy: 1 }, pre: 'Boot up' }),
    talk('alice', 'alice', 'Face Aunt Alice', `alice: Hand over that laptop, Wade. You owe me rent.
wade: It's for school. You already take my food vouchers.
rick: Do what she says, kid.
wade: Fine. Take it.
I wipe the drive first. I have two spares hidden where she'll never look.`, { cast: { rick: ['alice', 1.5, 1] } }),
    talk('miller', 'miller', 'Say good morning to Mr. Miller', `miller: Careful on that scaffolding. Whole stack over on the east side went down like dominoes last spring.
miller: RVs, shipping containers, Airstreams. They just keep piling them up. Cranes never stop.
wade: I climbed out the window again. The sun's coming up over the overpass. Just another star, like Sagan said.`),
    talk('gilmore', 'gilmore', 'Have breakfast with Mrs. Gilmore', `gilmore: Morning, Spider-Man. Soy bacon and powdered eggs. Sit, before the cats get it.
gilmore: I lived through the eighties, you know. Ask me anything. Though I still say that Hunt of yours is a distraction from prayer.
wade: You're the best research assistant in the stacks, Mrs. G.`),
    quiz('gilmore', 'Trade eighties trivia with Mrs. Gilmore', [['Which 1982 film sent a programmer inside a computer?', 'Tron', 'Krull', 'Ladyhawke'], ['Who directed The Breakfast Club?', 'John Hughes', 'John Carpenter', 'John Landis']],
      `gilmore: Not bad. Now run along before you miss the bell.`, { who: 'gilmore', title: 'Breakfast trivia' }),
    go('midway', 'Head east through the junk toward the car mound', `wade: My mom, Loretta, worked two OASIS jobs and raised me inside it. She died when I was eleven.
wade: Here's the truth nobody tells kids. We burned through the planet's fuel, cooked the climate, and now everybody hides in a simulation.
wade: For a year after she died I couldn't see the point of anything. Then the Hunt gave me one.`),
    get(['midway', 'van'], 'Scavenge spare parts on the way', 'drive', `wade: I fix old consoles for the neighbours. It's the only money I ever see.`, { n: 4, spread: 8 }),
    go('van', 'Find the buried cargo van', `wade: Half a mile out, under two overturned pickups. Four years and nobody else has found it.`),
    travel('hideout', 'Unlock the van and climb inside'),
    use('bike', 'Pedal the exercise bike to charge the batteries', `wade: Egg cartons on the walls, a space heater, a rat-proof box of cereal. Home sweet home.`, { verb: 'Pedal', pose: 'pedal' }),
    use('console', 'Open the lunchbox and put on the visor', `sys: Identity verification successful. Welcome, Wade3.
sys: Please speak your pass phrase.`, { verb: 'Log in', give: 'lunchbox' }),
    quiz(null, 'Speak the pass phrase', [['Recite the line from The Last Starfighter.', 'You have been recruited by the Star League to defend the Frontier…', 'May the Force be with you.', 'Shall we play a game?']],
      `sys: 07:53 OST · 10 February 2045
sys: READY PLAYER ONE`, { auto: 1, fx: 'login', title: 'Pass phrase' }),
  ]),

  Q(2, 'OASIS Public School #1873', 'school', { lvl: 3, sum: 'A school day on Ludus, and a first look at the Sixers.' }, [
    say(`The OASIS: a simulated universe most of humanity now lives in. Here I am Parzival, a third-level nobody with an iron sword and no credits.
My school account is Wade3. Real names stay secret. The Supreme Court made sure of that.`),
    use('locker', 'Check your locker', `me: Posters of Leia and the Holy Grail, Halliday's Time cover, a stack of textbooks. And my whole arsenal: flashlight, short sword, bronze shield, banded leather.`, { verb: 'Open locker' }),
    talk('todd', 'todd', 'Deal with Todd13', `todd: Nice outfit, Wade3. Did your mommy buy that at the free bin?
me: It's a school zone, Todd. No PvP. And I paid for this skin the honest way: it was free.
One tap and he's muted. Best feature in the OASIS.`),
    use('library', 'Read the gunter message boards', `The Hatchery, my favourite board. Everyone is arguing about IOI again.
Innovative Online Industries. Their Oology Division employs thousands of identical avatars known only by six-digit numbers. We call them Sixers.
If IOI wins the egg, the OASIS gets monthly fees and adverts on every surface.`, { verb: 'Read' }),
    use('library', 'Open Arty\'s Missives', `Art3mis writes the sharpest blog on the Hunt. Raven hair, a crooked smirk, and no patience for fools.
Her latest post is about John Hughes films. I've read it four times. I may have a small crush on a drawing.`, { verb: 'Read blog' }),
    quiz('cafeteria', 'Recall what you know about the enemy', [['What do gunters call IOI\'s egg hunters?', 'Sixers', 'Oologists United', 'The Combine'], ['Where do new avatars first appear?', 'Incipio, in Sector One', 'Ludus', 'Chthonia']],
      `@aech: Yo, Z. You coming down to the Basement before class or what?`),
    travel('basement', 'Accept Aech\'s chatlink'),
  ]),

  Q(3, "Aech's Basement", 'basement', { lvl: 3, sum: 'Banter, trivia and an unwelcome braggart in Aech\'s rec room.' }, [
    talk('aech', 'aech', 'Hang out with Aech', `aech[wave]: Z! Grab a couch.
me: What's happening, H?
aech: Same old. Won another arena match last night. You still grinding kobolds in your dreams?
Aech is my best friend. Top of the PvP ladders, and I've never seen his real face. That's normal here.`),
    use('shelf', 'Browse the shelves of role-playing games', `me: Every D&D module ever printed, Dragon magazines, Betamax tapes, LaserDiscs. This basement is a museum of 1987.`, { verb: 'Browse' }),
    quiz('tv', 'Argue about the canon with Aech', [['I say Ladyhawke is canon. Who directed it?', 'Richard Donner', 'Ridley Scott', 'Ron Howard'], ['Which other gunter favourite did the same director make?', 'The Goonies', 'Howard the Duck', 'Ishtar']],
      `aech: Fine, fine. Put the pitchfork down. It's canon.`, { who: 'aech', title: 'Canon debate' }),
    talk('irok', 'irok', 'I-r0k has let himself in', `irok: Well, well. Captain No-Credits. Still stuck on Ludus killing time?
aech: I-r0k. I keep forgetting to lock that door.
irok: Real gunters are out on Gygax. You two wouldn't know a real clue if it bit you.`, { cast: { aech: 'aech' } }),
    quiz('irok', 'Put I-r0k in his place with Swordquest trivia', [['Name the four Swordquest games.', 'Earthworld, Fireworld, Waterworld, Airworld', 'Earthworld, Iceworld, Starworld, Airworld', 'Fireworld, Windworld, Seaworld, Stoneworld'], ['Who are the twin heroes of the Swordquest comics?', 'Tarra and Torr', 'Hansel and Gretel', 'Tara and Troy']],
      `irok: Lucky guess.
aech: Out you go, genius.
I-r0k vanishes mid-insult.
me: Thanks. That's the bell.`, { who: 'irok', cast: { aech: 'aech' }, title: 'Swordquest showdown', cr: 100 }),
  ]),

  Q(4, 'A Tour of the OASIS', 'school', { lvl: 3, sum: 'A field trip across time and space, and lunch under an open sky.' }, [
    talk('avenovich', 'history', 'Attend World History', `avenovich: Settle down, everyone. Today we visit the Valley of the Kings, 1922, the day Carter opened Tutankhamun's tomb.
avenovich: After that, a quick hop through the Louvre and out to the moons of Jupiter.`),
    travel('holodeck', 'Join the field trip'),
    go('tut', 'Step inside the tomb of Tutankhamun', `avenovich: Gold everywhere, untouched for three thousand years. Look, don't touch. Well, you can't touch. It's a recording.`, { cast: { avenovich: ['tut', 2, 0] } }),
    go('louvre', 'Wander through the Louvre', `avenovich: Berets on. Yes, they're mandatory. No, I won't explain.`, { cast: { avenovich: ['louvre', 3, 0] } }),
    go('io', 'Stand on the surface of Io', `avenovich: And that filling the sky is Jupiter. Last week it was the inside of a human heart. Teaching has its moments.`, { cast: { avenovich: 'class' } }),
    travel('ludus', 'Break for lunch', { at: 'lunch' }),
    go('lunch', 'Eat lunch in the green field', `me: One protein bar, eaten in a van while my avatar sits in perfect grass.
The OASIS holds thousands of worlds in twenty-seven sectors. Magic zones, tech zones, worlds from every book and film. Travel costs money I don't have.`),
    go('lot', 'Look over the student parking lot', `me: Flying saucers, starfighters, shuttles. Other kids' parents pay for those. I've been stuck on this one school planet for years.`),
    quiz('plaza', 'Study the rules of the OASIS', [['How many sectors make up the OASIS?', '27', '12', '100'], ['What does OASIS stand for?', 'Ontologically Anthropocentric Sensory Immersive Simulation', 'Online Artificial Simulated Interactive System', 'Open Access Shared Immersion Space']],
      `me: If I ever get off this rock, I want to see all of it.`, { title: 'Know your OASIS' }),
  ]),

  Q(5, 'The Egg Man', 'school', { lvl: 3, sum: 'Mr. Ciders tells the story of James Halliday and Ogden Morrow.' }, [
    use('locker', 'Take out your Grail Diary', `me: My Grail Diary. Every theory, every dead end, every scrap about Halliday since the Hunt began.`, { verb: 'Open diary', give: 'diary' }),
    talk('ciders', 'studies', 'Sit in on Advanced OASIS Studies', `ciders: James Halliday. Born in Middletown, Ohio, in 1972. A shy only child who found his people around a Dungeons & Dragons table.
ciders: That was where he met Ogden Morrow. Og did the talking. Jim did the coding.`),
    say(`At fifteen Halliday wrote Anorak's Quest in his bedroom. He and Og founded Gregarious Games in Og's basement to sell it.
Jim was brilliant and impossible. He fired people for interrupting him. Og quietly hired them back.
In December 2012 they launched the OASIS: free to enter, a quarter for a lifetime account. It swallowed the internet whole.`, { cast: { ciders: 'studies' } }),
    quiz('studies_seat', 'Pass Mr. Ciders\'s pop quiz', [['What was Halliday\'s first game called?', "Anorak's Quest", 'Swordquest', 'Dungeons of Daggorath'], ['On what computer did he write it?', 'TRS-80 Color Computer', 'Commodore 64', 'Apple II'], ['What does a lifetime OASIS account cost?', 'Twenty-five cents', 'Ten dollars', 'Nothing, ever']],
      `ciders: Full marks, Wade3. As usual.`, { who: 'ciders', cast: { ciders: 'studies' }, title: 'Pop quiz' }),
  ]),

  Q(6, 'The Limerick', 'school', { lvl: 3, sum: 'A hidden verse in the Almanac points to a famous dungeon.' }, [
    talk('rank', 'latin', 'Take your seat in Latin class', `rank: Today, the verb discere: to learn. Repeat after me. Petimus scholam ut litteras discamus.`),
    quiz('latin_seat', 'Translate the sentence', [['"Petimus scholam ut litteras discamus" means…', 'We go to school in order to learn letters', 'We leave school when the letters end', 'The school seeks learned letters']], `rank: Very good.`, { who: 'rank', cast: { rank: 'latin' }, title: 'Latin' }),
    use('library', 'Study your printed copy of Anorak\'s Almanac', `me: Halliday's favourite authors, films, cartoons, songs, every video game from Akalabeth to Zaxxon. I've memorised most of it.`, { verb: 'Study', give: 'almanac' }),
    play('cipher', 'library', 'Find the notched letters hidden in the Almanac', `me: A hundred and twelve marked letters. Strung together they make a limerick.
The Copper Key waits for those who seek, in a tomb filled with horrors. But you have much to learn before your name joins the high scorers.`, { o: { word: 'TOMB' }, pre: 'Search the pages' }),
    quiz('library', 'Identify the tomb', [['Which 1978 adventure module fits "a tomb filled with horrors"?', 'Tomb of Horrors', 'Keep on the Borderlands', 'The Temple of Elemental Evil']],
      `me: Gygax's Tomb of Horrors, lair of the demilich Acererak. Gunters tore the planet Gygax apart looking for it. Nothing.`, { title: 'Grail Diary research' }),
  ]),

  Q(7, 'Ludus', 'school', { lvl: 3, sum: 'One Latin word changes everything.' }, [
    say(`rank: And remember, class: ludus is Latin for school. It can also mean sport, or game.
me: Much to learn. A school. Ludus.
me: Halliday helped fund these schools. He could hide anything here. What if the tomb is on this very planet?`, { cast: { rank: 'latin' }, at: 'latin_seat' }),
    play('scan', 'latin_seat', 'Search the map of Ludus for a skull-shaped hill', `me: There. A long hill in the deep forest, its rocks laid out like a skull. Four hundred kilometres away. The fare is more than I've ever had.`, { auto: 1, pre: 'Open atlas' }),
    travel('ludus', 'Rush outside after the bell', { at: 'doors' }),
    quiz('plaza', 'Work out how to afford the trip', [['How can a broke student cross Ludus for free?', 'Use a school voucher to attend an away game nearby', 'Borrow credits from I-r0k', 'Walk for a week']], `me: An away football match at a school near that forest. The voucher covers it.`),
    go('termgate', 'Follow the cobblestone path to the transport terminal', `@aech: Z, arena tonight? I'm on a streak.
me: Can't. Homework. Lots of homework.`),
    use('terminal', 'Redeem the voucher at a blue booth', `sys: Destination accepted. Have a pleasant trip.`, { verb: 'Teleport', fx: 'tele' }),
    travel('forest', 'Arrive at the edge of the forest', { auto: 1 }),
    go('trail', 'Run through the maples and oaks', `me: One avatar per person. If Parzival dies out here I start again from nothing. Twenty-seven hit points. No pressure.`),
    go('hilltop', 'Climb the long, flat-topped hill', `me: Twelve black stones, arranged exactly like the skull on the cover of the module.`),
    use('dig', 'Dig at the cliff face with your shield', `The sandy earth falls away and uncovers a dark passage. A path of red tiles leads down.`, { verb: 'Dig', hold: 2 }),
  ]),

  Q(8, 'Tomb of Horrors', 'tomb', { lvl: 10, score: 10000, sum: 'Acererak guards the Copper Key, and he wants a game of Joust.' }, [
    go('pits', 'Follow the red path past the painted walls', `me: Frescoes of strange servants, and spike pits under the floor. I know this module by heart. Stay on the safe tiles.`),
    go('lastpit', 'Find the hidden door beyond the last pit'),
    fight('hall', 'Defeat the guardians of the tomb', [{ skeleton: 3 }, { gargoyle: 1, asp: 2 }, { zombie: 2, mummy: 1 }], `me: That was every monster in the book. My hands are shaking.`),
    go('devil', 'Look upon the great green devil face', `me: The Sphere of Annihilation. Anything that goes in that mouth is gone forever. No thanks.`),
    fight('chapel', 'Clear the Chapel of Evil', { skeleton: 2, wraith: 1 }),
    get('chapel', 'Gather the treasure hidden in the chapel', 'coin', `Thousands of gold coins, a Bag of Holding, a flaming sword, a ring of protection and a suit of gleaming plate.`, { n: 5, spread: 4, cr: 20000, gear: ['flamesword', 'plate', 'ring', 'bag'] }),
    go('entry', 'Enter the pillared throne room', `sys: RECORDING NOT ALLOWED.`),
    talk('acererak', 'throne', 'Approach the lich king', `acererak: Greetings, Parzival. What do you seek?
me: The Copper Key.
acererak: Then you will face me. In a joust.`, { pose: 'kneel' }),
    choose('acererak', 'Acererak is waiting for my answer.', [['"Joust? On horseback?"', 'acererak: Not horses. Birds.'], ['"Name the field of honour."', 'acererak: No field. No horses. Birds.']], { cast: { acererak: 'throne' } }),
    play('joust', 'kneel', 'Beat Acererak at Joust', `He took the first game apart in minutes. I switched to the left-hand controls, the side I always practised on, and took the next two.`, { show: ['joust'], hide: ['throne'], cast: { acererak: ['throne', 1.6, 0] }, pre: 'Insert quarter', o: { rival: 'Acererak' } }),
    talk('anorak', 'throne', 'The lich becomes Anorak', `anorak: Well played, Sir Parzival. Your hand.
A plain copper key, warm to the touch. Words spiral around its shaft.`, { fx: 'levelup', give: 'copper', hide: ['joust', 'throne'] }),
    quiz(null, 'Decipher the inscription on the key', [['"What you seek lies hidden in the trash on the deepest level of Daggorath." What is the trash?', 'The TRS-80, nicknamed the Trash-80', 'A landfill on Gygax', 'A rubbish bin in Middletown'], ['What does Daggorath refer to?', 'Dungeons of Daggorath, a 1982 computer game', 'A dragon in Anorak\'s Quest', 'The Elvish word for battle, and nothing else']],
      `me: And there's a perfect copy of Halliday's childhood home on Middletown, with that very computer in his bedroom.`, { auto: 1, title: 'The inscription' }),
  ]),

  Q(9, 'Art3mis', 'tomb', { lvl: 10, at: 'kneel', sum: 'A rival blogger steps out of the shadows.' }, [
    talk('art3mis', 'shadow', 'Someone is watching from the dark', `art3mis: Hold it right there. Who are you and what did you just do?
me: You're Art3mis.
art3mis: And you're standing in my tomb. Did you beat him?`),
    choose('art3mis', 'She has both blasters levelled at me.', [['"Beat who? I got flattened."', 'art3mis: Liar. Nice armour for a guy who got flattened.'], ['"Maybe. What\'s it to you?"', 'art3mis: Three weeks of my life, that\'s what.'], ['Quote Highlander at her.', 'art3mis: Did you seriously just quote Highlander at me?']], { cast: { art3mis: 'shadow' }, at: 'kneel' }),
    say(`She tries to blast the key out of my hand. The bolts fizzle. No PvP on Ludus.
art3mis: Right. School planet. I've been coming here for three weeks. That bird game is impossible.
me: I'm sorry. Really. I know how much this means.`, { cast: { art3mis: 'entry' } }),
    use('entry', 'Trade contact cards', `Her card is a tiny action figure: 52nd Level Warrior/Mage, vehicle sold separately. Mine looks like an Atari cartridge.`, { verb: 'Trade cards', give: 'card', cast: { art3mis: 'entry' } }),
    say(`sys: The Scoreboard has changed. PARZIVAL — 10,000.
art3mis: First place. Do you have any idea what's about to happen to you?
She throws up a barrier to keep me here while she takes her turn. I talk my way out with one honest tip.`, { cast: { art3mis: 'entry' }, fx: 'board' }),
    choose('art3mis', '"So what would you do with the money?"', [['"Build a starship and leave Earth behind."', 'art3mis: Figures. I\'d feed everybody first.'], ['"Make sure nobody goes hungry again."', 'art3mis: Huh. Didn\'t expect that from you.']], { cast: { art3mis: 'entry' } }),
  ]),

  Q(10, 'Middletown', 'middletown', { lvl: 11, sum: 'Halliday\'s home town, frozen in the autumn of 1986.' }, [
    say(`@aech: Z! Z!! Answer me! Is that you on the Scoreboard?!
me: Later, H. I promise. Two in the morning and I've never felt more awake.`),
    go('gas', 'Pass the gas station on the way into town', `me: Ninety-three cents a gallon. Trans Ams and K-cars. They rebuilt every street from old photos and maps.`),
    talk('neighbour', 'raker', 'Wave back at the neighbour raking leaves', `neighbour: Lovely evening! Cleveland Avenue? Straight on up, can't miss it.`),
    go('house', 'Find the red house on Cleveland Avenue', `sys: Art3mis — 9,000.
She made it. One hour behind me.`),
    travel('halliday', 'Go inside'),
    use('photo', 'Look at the family photo', `A stiff portrait from a department store. Young Jim isn't smiling.`, { verb: 'Look' }),
    use('atari', 'Check the cartridges by the Atari', `Nine cartridges. Adventure is missing. Of course it is.`, { verb: 'Search' }),
    use('coco', 'Switch on the TRS-80 Color Computer', `sys: EXTENDED COLOR BASIC 1.1 — OK
me: Every command has to be typed exactly. Thank you, misspent youth.`, { verb: 'Power on' }),
    play('daggorath', 'coco', 'Descend to the deepest level of Dungeons of Daggorath', `sys: BEHOLD! DESTINY AWAITS THE HAND OF A CONQUEROR!`, { pre: 'Load the tape' }),
    go('gate', 'The poster on the wall has become an iron gate', `Where the WarGames poster hung there is now an iron-banded gate with a copper lock. Beyond it, only stars.`, { show: ['gate1'], hide: ['poster'], fx: 'gate' }),
  ]),

  Q(11, 'The First Gate', 'arcade', { lvl: 20, score: 110000, at: 'aisle', outfit: 'lightman', sum: 'Step through the gate and into a 1983 film.' }, [
    say(`I step through and I'm standing in an arcade, holding a joystick. A voice warns me: one wrong line and it's over.
I'm David Lightman. This is WarGames.`),
    play('galaga', 'aisle', 'Finish David\'s game of Galaga', `sys: Scene complete.`, { auto: 1, o: { easy: 1 }, pre: 'Play' }),
    quiz(null, 'Say the right lines (Flicksync)', [['A voice asks if I want to play a game. What do I say?', 'Love to. How about Global Thermonuclear War?', 'No thanks, I have homework.', 'Is this the pizza place?'], ['Who is the password Joshua named after?', "Falken's son", "Falken's dog", 'The first computer'], ['How do you teach the computer that nobody wins?', 'Make it play tic-tac-toe against itself', 'Unplug it', 'Let it win at chess']],
      `sys: FINAL SCENE. Performance bonus awarded.`, { auto: 1, flick: 1, title: 'WarGames Flicksync' }),
    play('ttt', null, 'Play out global thermonuclear tic-tac-toe', `wopr: A strange game. The only winning move is not to play.`, { auto: 1 }),
    say(`sys: The First Gate is cleared.
A new riddle: the captain keeps the Jade Key concealed in a long-neglected dwelling. The whistle only sounds once every trophy is collected.`, { fx: 'levelup' }),
    travel('dream', 'Sleep, at last', { auto: 1 }),
    fight('mid', 'Fight through the nightmare in paper armour', [{ shade: 4 }, { shade: 5 }], `The glass egg slips away no matter how I reach.`, { outfit: 'paper' }),
  ]),

  Q(12, 'Famous Overnight', 'hideout', { lvl: 20, outfit: 'wade0', sum: 'The world wants to know who Parzival is.' }, [
    use('console', 'Check the newsfeeds', `@news: After five years the Copper Key has been found. Art3mis cleared the gate hours behind the leader.
@nash: As a leading gunter scholar, I can confirm nobody knows who this Parzival is.`, { verb: 'Watch news' }),
    say(`@og: My advice to these kids? Stay anonymous. One person can keep a secret. Two can't.
@og: And if IOI gets hold of Jim's world... well.
The feed cuts out before he finishes.`),
    use('chair', 'Reread what you know about Og and Kira', `Kira Underwood came from London on an exchange and named Halliday's character Anorak. She married Og. Jim never got over her.
Og left the company in 2022, saying the OASIS had become a prison people built for themselves. Kira died in a car accident in 2034.`, { verb: 'Remember' }),
    travel('basement', 'Answer Aech at last'),
    talk('aech', 'aech', 'Face Aech', `aech[bow]: I'm not worthy! I'm not worthy!
aech: I figured it out, you know. You couldn't afford to go anywhere, so it had to be near a school.
me: Then go get it. And H? Play on the left side.
aech: I owe you one, Z.`),
    use('tv', 'Answer two million emails', `Offers, threats, marriage proposals. And one message from Art3mis. I write back and try very hard to sound calm.`, { verb: 'Read mail' }),
  ]),

  Q(13, 'The High Five', 'ludus', { lvl: 22, sum: 'More names join the Scoreboard, and everyone wants a piece of Parzival.' }, [
    say(`sys: Aech — 108,000.
Then two strangers, minutes apart: Daito and Shoto.
The press calls us the High Five. I-r0k, furious at being brushed off, tells the world the tomb is on Ludus.`),
    go('hill', 'Think it over beneath the lone tree', `me: The captain. A neglected dwelling. A whistle. Trophies. I've filled fifty pages and I'm no closer.`),
    travel('incipio', 'Visit Incipio now that you can pay the fare'),
    talk('recruiter', 'recruiter', 'Hear out the clan recruiter', `recruiter: The Oviraptors, Clan Destiny, the Key Masters. Any clan would make you an officer tomorrow.
me: I hunt alone. Thanks anyway.`),
    talk('sponsor', 'sponsor', 'Listen to a sponsorship pitch', `sponsor: Your avatar's face on visors, pizza boxes, lunchboxes. We just need a few voice samples.
me: As long as my real name stays out of it. Deal.`, { cr: 15000 }),
    quiz('press', 'Field questions from the press', [['"Parzival! Will you reveal your identity?"', 'No comment.', 'Sure, here is my address.', 'Ask my aunt.']], `@news: The mystery gunter remains a mystery.`, { title: 'Press scrum' }),
    say(`Five thousand identical emails from IOI. The last is signed by Nolan Sorrento, Head of Operations. He wants a meeting.
me: I should hear what the enemy has to say. What's the worst that can happen?`),
  ]),

  Q(14, 'An Offer You Refuse', 'ioi', { lvl: 22, outfit: 'tee', sum: 'Nolan Sorrento makes his pitch.' }, [
    talk('recept', 'lobby', 'Check in at IOI reception', `recept: Welcome to IOI-1. Mr. Sorrento will be right with you. Recording is disabled here.`),
    talk('sorrento', 'greet', 'Meet Nolan Sorrento', `sorrento: Parzival! An honour.
He offers his hand. I don't take it.
sorrento: Let me show you around.`),
    go('oology', 'Tour the Oology Division', `sorrento: Five thousand oologists. When one meets a puzzle, a dozen specialists feed him the answer. We don't miss.`, { cast: { sorrento: ['oology', 0, 2] } }),
    talk('sorrento', 'sorrento', 'Hear the offer in his office', `sorrento: Chief Oologist. Two million a year, a palace, anything you want. Twenty-five million more when you find the egg.
me: And then IOI charges admission and plasters adverts over everything.`),
    choose('sorrento', 'He waits for my answer.', [['"Fifty million, your job, and you get fired."', 'sorrento: ...Done.\nHe doesn\'t even blink.\nme: I was kidding. No deal.'], ['"Not a chance."', 'sorrento: Then sell us a walkthrough. Five million and you walk away.']], { cast: { sorrento: 'sorrento' }, at: 'office' }),
    say(`sorrento: Sit down, Wade. Wade Owen Watts. Seven hundred Portland Avenue.
sorrento: Help us, or the people in that trailer die with you. Your principal was very cooperative.
me: You can't. There are families in there!
I cut the connection.`, { cast: { sorrento: 'sorrento' }, show: ['dossier'], fx: 'alarm' }),
    travel('stacks', 'Tear off the visor', { at: 'rubble', auto: 1 }),
    go('home', 'Run toward the smoke', `Where my stack stood there is only fire. Mrs. Gilmore. Aunt Alice. All of them.
wade: They did this. They really did this.`, { look: 'burn', fx: 'boom' }),
  ]),

  Q(15, 'The High Five Meet', 'basement', { lvl: 22, sum: 'Five rivals try, and fail, to become a team.' }, [
    talk('aech', 'aech', 'Tell Aech everything', `aech: Z. I'm so sorry. Are you safe?
me: For now. They'll come for the rest of you.
aech: Let them try. I stay mobile. I'm calling the others.`),
    talk('art3mis', 'seat2', 'Greet Art3mis', `art3mis[wave]: So this is the famous Basement. It looks exactly like Ogden Morrow's old rec room.
aech: Somebody did their homework.`, { cast: { aech: 'aech' } }),
    talk('daito', 'center', 'Welcome Daito and Shoto', `daito[bow]: I am Daito. This is my brother, Shoto.
shoto: We have studied your progress with great interest!
me: IOI tried to kill me today. In the real world. We should work together.`, { cast: { shoto: ['center', 1.2, 1], aech: 'aech', art3mis: 'seat2' } }),
    say(`daito: A sad story, if true. We have no proof. The egg is meant for one hunter alone.
shoto: Brother, perhaps we should listen...
daito: We are leaving.`, { cast: { daito: 'center', shoto: ['center', 1.2, 1], aech: 'aech', art3mis: 'seat2' } }),
    talk('art3mis', 'seat2', 'Ask Art3mis to reconsider', `art3mis: I'm with you against IOI. But an alliance? I work solo, Parzival. Stay alive, okay?`, { cast: { aech: 'aech' } }),
    say(`aech: You like her.
me: Shut up.`, { cast: { aech: 'aech' } }),
  ]),

  Q(16, 'Exodus', 'stacks', { lvl: 24, outfit: 'wade', at: 'van', sum: 'Leave the stacks behind and disappear.' }, [
    say(`@news: IOI avatars now fill the lower half of the Scoreboard. Their troops have sealed the tomb on Ludus.
@news: Officials blame last week's explosion on an illegal drug lab.
wade: Nobody is coming to help. Time to vanish.`),
    get('van', 'Pack the console, visor, gloves and Almanac', 'book', `wade: Everything I own in one backpack. I throw the van key into the weeds.`, { n: 4, spread: 5 }),
    play('hack', 'van', 'Buy a new identity from the L33t Hax0rz Warezhaus', `wade: From now on I'm Bryce Lynch, twenty-two, mild-mannered programmer. Wade Watts no longer exists.`, { o: { title: 'Forge an identity' }, pre: 'Open the laptop' }),
    go('busstop', 'Walk to the armoured bus at the overpass', `An armoured double-decker with guards on the roof. Six days to Columbus at forty miles an hour.`, { show: ['bus'] }),
    travel('columbus', 'Ride east to Columbus', { show: ['bus'] }),
    go('hotel', 'Take an autocab to your new apartment', `wade: Glass towers everywhere, bright as Oz. Somewhere up there Sorrento is at his desk.
wade: I'm going to beat them. Whatever it takes.`, { outfit: 'bryce' }),
  ]),
];

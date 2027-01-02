// Level Three (chapters 28–39). Dialogue is paraphrased.
import { Q, say, talk, go, use, get, fight, play, quiz, travel, choose } from './dsl.js';

const FIVE = { aech: 'aech', art3mis: 'seat2', shoto: 'seat3' };
export const STORY3 = [
  Q(28, 'Arrested', 'apt', { lvl: 99, outfit: 'wade0', sum: 'Wade lets IOI take him.' }, [
    say(`max: W-w-warning. Armed visitors at the door.
@cop: Mr. Lynch, this is Michael Wilson, IOI Credit and Collections. Your debts exceed twenty thousand dollars. Open up or we come in.`, { fx: 'alarm' }),
    use('desk', 'Check the Scoreboard one last time', `Aech, Art3mis and Shoto all hold the Crystal Key now. The Sixers still haven't opened the gate. Good.`, { verb: 'Check' }),
    play('hack', 'desk', 'Wipe every trace from the apartment systems', `max: All data purged. It's been a p-p-pleasure, Wade.
wade: Goodbye, Max.`, { o: { title: 'Scorched earth' }, pre: 'Purge' }),
    talk('cop', 'rig', 'Surrender to the credit officers', `cop: Bryce Lynch, you are remanded to indentured service until your debt is paid.
They have no idea this is exactly what I wanted.`),
    travel('columbus', 'Ride the prisoner transport downtown', { auto: 1, at: 'plaza' }),
  ]),

  Q(29, 'Indentured', 'columbus', { lvl: 99, outfit: 'indent', at: 'plaza', sum: 'Processed, numbered and filed away inside IOI.' }, [
    go('ioi', 'March through the snow to 101 IOI Plaza', `Tent cities line the frozen streets. Above them the three towers of IOI spell out the company's name against the sky.`),
    travel('indent', 'Enter the induction centre'),
    use('scan', 'Submit to the scanners', `The scanner reads Bryce Lynch and waves me on. I remember to breathe.`, { verb: 'Be scanned' }),
    quiz('test', 'Pass the technical exam, and carefully fail the rest', [['A visor shows no image. First step?', 'Check the connection and restart the console', 'Throw it away', 'Pray'], ['(Fail this one on purpose.) Who created the OASIS?', 'Uh... Bill Gates?', 'James Halliday', 'James Halliday and Ogden Morrow']],
      `nancy: Congratulations. Technical Support Representative II. After deductions for room, board and fees, your debt should be cleared in... some years.`, { title: 'Placement exam', cast: { nancy: ['test', 1, -2] } }),
    say(`johnny: Welcome, friend, to your fast track from debt to success!
A tracking anklet on my leg, a camera clamped to my ear. I am now indent number 338645.`, { cast: { johnny: 'intake' } }),
    use('cafe', 'Collect a lime-green tray in the cafeteria', `Soyburger. Something that was once a potato. Nobody talks.`, { verb: 'Eat' }),
    use('hab', 'Find hab-unit 42G in Block 05', `A coffin with a screen. The only entertainment on offer is corporate training films. I lie still and wait for my moment.`, { verb: 'Lie down' }),
  ]),

  Q(30, 'Inside the Firewall', 'indent', { lvl: 99, outfit: 'indent', at: 'hab', sum: 'Twelve-hour shifts by day. Stolen passwords by night.' }, [
    go('floor', 'Report to the tech support floor', `Day eight. Twelve hours of calls, every word monitored for courtesy.`),
    quiz('cube', 'Handle the support queue', [['I\'m a seventh-level barbarian and I can\'t equip my new sword! Why not?', 'That sword requires level ten', 'The sword is haunted', 'Barbarians can\'t read'], ['Then I want a refund! What does your company policy say?', 'Save it for later or sell it', 'Full refund, no questions', 'Give him a free castle']],
      `sys: COURTESY VIOLATION logged. Call time 2:07. Customer rating: 6 out of 10.`, { title: 'IOI Tech Support', who: 'trevor' }),
    use('hab', 'Wait for lights out', `wade: Lights.
Seven months ago I bought a set of IOI intranet passwords on the black market. Tonight I find out if they were real.`, { verb: 'Lights out' }),
    play('hack', 'hab', 'Open the hidden maintenance menu', `I'm in. The cameras now loop footage of me sleeping.`, { o: { title: 'Maintenance back door', hard: 1 }, pre: 'Access panel' }),
    go('records', 'Slip into the Sixer database'),
    get('records', 'Copy the Oology Division\'s files', 'drive', `Troop numbers. The shield around Castle Anorak, held up by one wizard with the Orb of Osuvox. And footage of Sorrento failing to open the crystal door.`, { n: 4, spread: 4, give: 'drive' }),
    use('records', 'Open the dossiers on the High Five', `Daito's file is stamped closed. Mine is a dead end. Aech's holds an obvious alias.
Art3mis is Samantha Cook, from Vancouver. They've watched her house for five months. A memo orders her abduction, and Shoto's, within days.
wade: I have to get out. Now.`, { verb: 'Read dossiers' }),
  ]),

  Q(31, 'Jailbreak', 'indent', { lvl: 99, outfit: 'indent', at: 'records', sum: 'Walk out the front door with the evidence.' }, [
    play('hack', 'records', 'File a forged supply order and erase your debt', `One supply requisition, to be filled inside the shield at noon in two days. Then I set Bryce Lynch's balance to zero.`, { o: { title: 'Requisition order' }, pre: 'Hack' }),
    go('intake', 'Walk calmly toward the lobby', `Dressed as a technician, anklet in my pocket. Don't run. Whatever happens, don't run.`, { outfit: 'bryce' }),
    say(`@recept: Excuse me, sir. Your ear is bleeding.
wade: ...Thanks.`, { outfit: 'bryce' }),
    travel('columbus', 'Step outside into the cold', { outfit: 'bryce', at: 'ioi' }),
    use('trash', 'Drop the anklet in a bin', null, { verb: 'Discard', outfit: 'bryce' }),
    use('mailbox', 'Collect your package from the rented mailbox', `A portable rig and fresh papers. I warn Art3mis and Shoto, attach their dossiers, and erase Bryce Lynch for good.`, { verb: 'Collect', outfit: 'bryce' }),
    use('threads', 'Buy clean clothes at Thr3ads', null, { verb: 'Shop', outfit: 'bryce' }),
    use('vend', 'Pick up a protective vest at Vend-All', null, { verb: 'Buy', outfit: 'wade' }),
    talk('clerk', 'plug', 'Rent a private bay at the Plug', `clerk: Deluxe bay, twelve hours, eleven grand. Bay fourteen. Enjoy.`, { outfit: 'wade' }),
    say(`max: W-w-welcome back! Did I miss anything?
I restore Max from backup and send the proof of Daito's murder to every newsfeed on Earth.`, { outfit: 'wade' }),
  ]),

  Q(32, 'Three Is a Magic Number', 'basement', { lvl: 99, sum: 'The survivors plan an assault on Castle Anorak.' }, [
    talk('art3mis', 'seat2', 'Rejoin the others in the Basement', `art3mis: I'm at the Vancouver airport with nothing but the clothes I'm wearing.
shoto: And I am in a manga café in Osaka. Thank you for the warning, Parzival.
aech: You got yourself indentured on purpose? You're out of your mind, Z.`, { cast: FIVE }),
    use('tv', 'Show them the footage of the crystal door', `Three words over a single keyhole: CHARITY. HOPE. FAITH. The Sixers have tried Latin, Elvish, Klingon and scripture.`, { verb: 'Play footage', cast: FIVE }),
    quiz('center', 'Work out what the words mean', [['Where else do charity, hope and faith appear together?', 'A Schoolhouse Rock song about the number three', 'A Rush album', 'The Dungeon Master\'s Guide'], ['So how many keys open the gate?', 'Three, turned together', 'One', 'Five']],
      `aech: Cannot be unlocked alone. That sneaky old wizard.`, { cast: FIVE, title: 'Charity. Hope. Faith.' }),
    choose('aech', '"And how do four of us beat an entire army?"', [['"We invite everyone."', 'aech: Every gunter in the OASIS? ...I love it.'], ['"I\'ve arranged a surprise for their shield."', 'shoto: Then we bring an army of our own to walk through.']], { cast: FIVE }),
    use('center', 'Send the call to arms', `me: To every gunter listening. Monday at noon, Castle Anorak. Come and help us stop IOI from taking the OASIS away from all of us.`, { verb: 'Broadcast', cast: FIVE, fx: 'gold' }),
    say(`art3mis: Great plan. Except half of us are being hunted in the real world.
The air shimmers, and someone who was never invited steps into the room.`, { cast: { ...FIVE, ogw: 'center' }, fx: 'tele' }),
  ]),

  Q(33, 'Sanctuary', 'basement', { lvl: 99, sum: 'An unexpected host, and a best friend met at last.' }, [
    talk('ogw', 'center', 'Hear Ogden Morrow out', `ogw: Forgive the intrusion. I've been keeping an eye on you four. I promised Jim I wouldn't interfere with the Hunt. He never said I couldn't keep you alive.
ogw: Come to my home in Oregon. My jets are already on their way.`, { cast: FIVE }),
    travel('oregon', 'Fly west to Oregon'),
    talk('helen', 'rv', 'Meet Aech in person', `The person waiting by the battered RV is a young woman in a faded tour shirt. Then she grins, and I know that grin anywhere.
helen: Hey, Z.`, { outfit: 'wade' }),
    choose('helen', 'What am I supposed to say?', [['Hug your best friend.', 'wade: It\'s good to see you. Thanks for coming to get me.'], ['"You could have told me."', 'helen: I know. Out here people judge fast. In there I got to just be me.\nI hug her anyway.']], { cast: { helen: 'rv' }, outfit: 'wade', touch: { pose: 'hug' } }),
    say(`Her name is Helen Harris. Her mother threw her out at eighteen for being gay, and she built a life on arena winnings.
We talk the whole way. Nothing important between us has changed.`, { cast: { helen: 'rv' }, outfit: 'wade' }),
    talk('ogr', 'porch', 'Greet Og at his front door', `ogr: Welcome! Excuse the slippers. The others arrived earlier. They'd rather meet you after the big event.`, { outfit: 'wade', cast: { helen: ['porch', 2, 2] } }),
    go('grave', 'Pause by Kira\'s grave in the garden', `ogr: Jim loved her too, you know. In his own way. He could only ever talk to her in character.`, { outfit: 'wade', cast: { ogr: ['grave', 2, 0] } }),
    travel('bays', 'Follow Og inside', { outfit: 'wade' }),
    go('collection', 'Glimpse Halliday\'s collection', `ogr: Jim left me his cars and his arcade. Tour later. I promise.`, { outfit: 'wade', cast: { ogr: ['collection', 3, 0] } }),
    use('bay7', 'Climb into your immersion bay', `wade: Reindeer Flotilla. Setec Astronomy.
Some pass phrases you save for the right day.`, { verb: 'Log in', outfit: 'wade', fx: 'login' }),
  ]),

  Q(34, 'The Gathering Storm', 'chthonia', { lvl: 99, form: 'mech', sum: 'Every gunter in the OASIS answers the call.' }, [
    say(`I bring Leopardon in low over the plain. The sky over Chthonia is black with ships. They came. All of them came.`, { show: ['shield'] }),
    go('front', 'March Leopardon to the front line', `@aech: Nice ride, Z. Subtle.
@art3mis: Took you long enough.
@shoto: It is an honour to stand with you all.`, { show: ['shield'], ally: ['g_aech', 'g_art3mis', 'g_shoto'] }),
    say(`@sorrento: Welcome to Castle Anorak! Quite a turnout. You're all wasting your time.
His little toy unfolds into a war machine twice the height of ours, bristling with cannon.
@aech: Oh, that is just unfair.`, { show: ['shield'], ally: ['g_aech', 'g_art3mis', 'g_shoto'], boss: 'titan' }),
    play('hack', 'front', 'Trigger supply droid SD-03 inside the shield', `One minute to noon. A small droid trundles out of the Sixer armoury carrying an antimatter charge, straight to the wizard holding the orb.`, { show: ['shield'], o: { title: 'SD-03 delivery', easy: 1 }, pre: 'Send order', auto: 1, ally: ['g_aech', 'g_art3mis', 'g_shoto'], boss: 'titan' }),
    say(`The shield flickers and dies. For five long seconds, nobody on Chthonia makes a sound.`, { hide: ['shield'], fx: 'shatter', ally: ['g_aech', 'g_art3mis', 'g_shoto'], boss: 'titan' }),
  ]),

  Q(35, 'The Battle of Castle Anorak', 'chthonia', { lvl: 99, form: 'mech', at: 'front', sum: 'Giants clash before the gates.' }, [
    say(`@aech: It is ON!`, { hide: ['shield'], ally: ['g_aech', 'g_art3mis', 'g_shoto'], boss: 'titan' }),
    fight('left', 'Smash through the Sixer left flank', [{ sixer_g: 2, sixer_s: 2 }], null, { hide: ['shield'], ally: ['g_aech', 'g_art3mis', 'g_shoto'] }),
    fight('right', 'Break the right flank', [{ sixer_g: 3, sixer_s: 2 }], `@me: Go for the castle! Now!`, { hide: ['shield'], ally: ['g_aech', 'g_art3mis', 'g_shoto'] }),
    fight('arena', 'Hold off Sorrento\'s colossus', { titan: 1 }, `@shoto: Go ahead. I'll be right behind you.
He isn't. Shoto tears an arm from the colossus before it destroys him. Then it turns and cuts Leopardon in half.`, { hide: ['shield'], ally: ['g_shoto'], until: 0.6 }),
    say(`I crawl from the wreck as a foot the size of a house comes down.
For Mrs. Gilmore. For Daito. I raise the Beta Capsule.`, { hide: ['shield'], fx: 'transform', form: 'ultra', boss: 'titan', look: 'crimson' }),
    fight('arena', 'Destroy the colossus as Ultraman', { titan: 1 }, `Three minutes of light. Fifteen seconds to spare. Sorrento's number drops off the Scoreboard.`, { hide: ['shield'], form: 'ultra', hp: 0.6, look: 'crimson' }),
    travel('foyer', 'Enter Castle Anorak', { hide: ['shield'] }),
    talk('art3mis', 'k2', 'Join Aech and Art3mis at the crystal door', `art3mis: You reckless idiot. That was for Shoto?
me: For all of them.`, { cast: { aech: 'k1' } }),
    quiz('door', 'Speak the words', [['Charity. Hope. Faith.', 'Three is a magic number.', 'Open sesame.', 'Mellon.']], `Two more keyholes appear.`, { cast: { aech: 'k1', art3mis: 'k2' }, title: 'The crystal door' }),
    use('door', 'Turn the three keys together', `art3mis: Clockwise. On three.
The gate opens on a whirlpool of stars. And then the universe cracks in half.`, { verb: 'Turn key', cast: { aech: 'k1', art3mis: 'k2' }, reveal: ['stars'], fx: 'gate', cue: [1, 'cataclyst'] }),
  ]),

  Q(36, 'Extra Life', 'crater', { lvl: 99, outfit: 'tee', sum: 'Everything in the sector is gone. Except you.' }, [
    say(`The Cataclyst. Every avatar in Sector Ten, wiped out. Even the castle.
sys: CONGRATULATIONS, PARZIVAL! YOU HAVE AN EXTRA LIFE!
me: The quarter. The stupid, wonderful quarter.`, { fx: 'levelup' }),
    say(`@helen: Z? Can you hear us? Og patched us through.
@art3mis: Why aren't you dead?
me: Perfect game of Pac-Man. Long story.
@shoto: Twenty Sixers waited outside the sector. They are coming.`),
    get(['base', 'start'], 'Search the crater for surviving artifacts', 'baheer', `Aech's Sword of the Ba'Heer. The spent capsule. And Art3mis's flying sneakers.`, { n: 3, spread: 10, gear: ['baheer'] }),
    choose('art3mis', 'One last word with my friends before I go in.', [['"If I win, we split it four ways."', '@helen: Z, you don\'t have to—\nme: I do. I need your help.'], ['"I can\'t do this alone. Help me."', '@art3mis: Then stop wasting time. And... yes. Obviously.']], {}),
    say(`Two hundred million people are watching my feed. I tell them all the same promise.`),
    go('door', 'Fly up to the floating gate', null, { fly: 1 }),
  ]),

  Q(37, 'The Third Gate', 'third', { lvl: 99, outfit: 'tee', sum: 'Beat the high score or be destroyed.' }, [
    say(`sys: BEAT THE HIGH SCORE OR BE DESTROYED.
A lone Tempest cabinet. JDH, 728,329. One credit, and the slot takes tokens only.`),
    quiz('tempest', 'Find a way to earn more credits', [['The copyright reads 1980. Why does that matter?', 'The first release had a bug that grants free credits', 'It is worth more points', 'It has an easier mode'], ['How must the first game end to trigger it?', 'Over 180,000 with the right last two digits', 'Exactly one million', 'With no points at all']], `@art3mis: Forty free credits. God bless paper notebooks.`, { title: 'Tempest lore' }),
    play('tempest', 'tempest', 'Beat Halliday\'s high score on Tempest', `@helen: 802,488! That's enough, Z, let it kill you!`, { o: { target: 728329 }, pre: 'Press start' }),
    travel('grail', 'The dark gives way to fog', { auto: 1 }),
    talk('patsy', 'patsy', 'Recognise the film', `me: Coconuts instead of hoofbeats. Monty Python and the Holy Grail. I've seen it a hundred and fifty-seven times.`, { outfit: 'knight' }),
    quiz('village', 'Recite the lines at the castle wall', [['Halt! Tell me, how fast does an unladen swallow fly?', 'Do you mean an African or a European swallow?', 'Is it carrying a coconut uphill?', 'May I speak to your supervisor?'], ['And what are you lot banging together to sound like horses?', 'Coconut halves', 'Our tongues', 'Drums']], `@art3mis: Minus a hundred points for that pause. Keep going!`, { flick: 1, who: 'guard', title: 'Holy Grail Flicksync', outfit: 'knight' }),
    quiz('ni', 'Face the Knights who say Ni', [['We are the Knights who say Ni! What is it we demand?', 'A shrubbery', 'A herring', 'The Holy Grail'], ['What is your favourite colour?', 'Blue', 'Green... no—', 'Chartreuse']], `@shoto: The nearest Sixer is nine minutes behind you!`, { flick: 1, who: 'ni', title: 'Holy Grail Flicksync', outfit: 'knight' }),
    go('castle', 'Storm the final castle', `The orchestra swells. The scene freezes. Black.`, { outfit: 'knight' }),
  ]),

  Q(38, 'The Egg', 'office', { lvl: 99, outfit: 'tee', sum: 'The last puzzle is the first one.' }, [
    go('center', 'Look around Halliday\'s office', `My friends' voices are gone. A hundred vintage computers stand in a ring, every one of them humming.`),
    use('atari', 'Try the Atari 2600', `The old Zenith stays dark. Power has to come from somewhere else.`, { verb: 'Switch on' }),
    quiz('imsai', 'Log in to the IMSAI 8080', [['ANORAK. HALLIDAY. ZAPHOD. All refused. What name could Jim only say in character?', 'LEUCOSIA', 'KIRA', 'OGDEN']], `sys: ACCESS GRANTED.
Across the room, the television flickers on.`, { title: 'LOGIN:' }),
    play('adventure', 'atari', 'Play Adventure one final time', `Where Warren Robinett's name should be, there is a silver egg.`, { pre: 'Insert cartridge', o: { egg: 1 } }),
    use('egg', 'Take the egg', `It's heavier than it looks.`, { verb: 'Take the egg', give: 'egg', hide: ['egg'], fx: 'gold' }),
    go('study', 'Climb to Anorak\'s study', `Beneath the painting of the black dragon waits a jewelled chalice. The egg fits perfectly.`, { hide: ['egg'] }),
    talk('anorak', 'anorak', 'Anorak is waiting', `anorak: Congratulations. You have won.
He offers his hand, and lightning passes between us. Now the black robes are mine.`, { hide: ['egg', 'button'], touch: { pose: 'shake', at: 1, fx: 'power', outfit: 'anorak', from: 1.57 } }),
    talk('halliday', 'anorak', 'Speak with James Halliday', `halliday: The OASIS is yours. Your avatar can't die and can do pretty much anything. Neat, huh?
halliday: One more thing.`, { outfit: 'anorak', hide: ['egg', 'button'] }),
    use('button', 'Look at the Big Red Button', `halliday: Press that and the whole OASIS is erased forever. Only you can do it. I trust you not to. Probably.`, { verb: 'Inspect', outfit: 'anorak', hide: ['egg'], cast: { halliday: 'anorak' } }),
    choose('halliday', 'My hand hovers near the button.', [['Step away from it.', 'halliday: Good call.'], ['"Why build it at all?"', 'halliday: Because somebody should always be able to turn the game off.']], { outfit: 'anorak', hide: ['egg'], cast: { halliday: 'anorak' } }),
    say(`halliday: I made the OASIS because the real world scared me. Listen to someone who hid too long. Reality is the only place to find real happiness.
halliday: Thanks for playing my game.`, { outfit: 'anorak', hide: ['egg', 'button'], cast: { halliday: 'anorak' } }),
    use('center', 'Use your new power', `sys: PARZIVAL WINS!
With a thought I banish the Sixers and bring back Aech, Art3mis and Shoto, along with everything they lost.`, { verb: 'Restore your friends', outfit: 'anorak', hide: ['egg', 'button'], fx: 'levelup' }),
    say(`aech[cheer]: You did it, you maniac!
shoto[bow]: My brother would be proud.
@news: Federal agents have arrested IOI executive Nolan Sorrento on charges of murder.
aech: Art3mis already logged out. She said she'd be waiting.`, { outfit: 'anorak', hide: ['egg', 'button'], cast: { aech: ['center', -2, -2], shoto: ['center', 2, -2] } }),
  ]),

  Q(39, 'Reality', 'oregon', { lvl: 99, outfit: 'wade', at: 'manor', sum: 'Log out.' }, [
    talk('ogr', 'porch', 'Step out into the daylight', `ogr: There he is! A plane full of lawyers is waiting up at the house.
wade: Should I...?
ogr: They work for you now. Let them wait. She's in the garden.`),
    go('maze', 'Walk down to the hedge maze', `The hedges follow the same plan as the labyrinth in Adventure. Of course they do.`),
    go('fountain', 'Find your way to the centre of the maze'),
    talk('sam', 'sam', 'Meet Samantha', `sam: We haven't been properly introduced. I'm Samantha.
wade: Hello, Samantha. I'm Wade.`),
    choose('sam', 'She waits, nervous, to hear what I\'ll say.', [['"It\'s really good to finally meet you."', 'sam: You too, Wade.\nShe laughs, and the nerves fall away.'], ['"Sorry it took me so long."', 'sam: You took the scenic route. Through an entire war.']], { cast: { sam: 'sam' } }),
    say(`sam: So what happens now?
wade: We use the money to feed everyone. Make the world a little better. Right?
wade: We won, didn't we?
She takes my hand.
For the first time I can remember, I have no wish at all to log back in.`, { cast: { sam: 'sam' }, fx: 'ending', touch: { pose: 'hands', who: 'sam', at: 3, face: 0.25 } }),
  ]),
];

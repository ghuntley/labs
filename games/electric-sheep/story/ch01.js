// Chapters 1–2
import { lore, pasture } from './kit.js';

export const ch1 = {
  title: 'The Mood Organ', who: 'deckard', music: 'home',
  blurb: 'A morning argument, a dialled feeling, and a sheep that runs on batteries.',
  async run(g) {
    await g.card('Tu\'imalila', 'Auckland, 1966. The tortoise Captain Cook gave the King of Tonga has died, nearly two hundred years old. The people of Tonga called it a chief.', 'Before the dust', { say: '[grave] Auckland, nineteen sixty-six. The tortoise Captain Cook gave the King of Tonga has died, nearly two hundred years old. The people of Tonga called it a chief.' });
    await g.scene('bedroom', { cast: { iran: { at: 'a', expr: 'tired' } }, music: 'home', place: 'The Deckard apartment · 7:10 a.m.' });
    g.learn('tuimalila');
    await g.talk(`
      > [wry] A cheerful jolt from the alarm on his mood organ woke Rick Deckard. As always, being awake came as a surprise.
      > In the other bed his wife Iran opened her grey eyes, groaned, and shut them again.
      deckard.warm: You set your Penfield too low. Let me turn it up for you.
      iran.angry: Keep your hands off my settings. I don't want to be awake.
      deckard.warm: That's the beauty of it. Set the surge high enough and you'll be glad to be up. Mine was on D. I feel terrific.
      iran.cold: Take your cop's hand away from me.
      deckard.angry: I'm not a cop.
      iran.smug: No. You're worse. You're a killer the cops hire.
      deckard.angry: I have never killed a human being in my life.
      iran.sad: Only those poor andys.`);
    const a = await g.choose([
      { t: '"You never mind spending the bounty money."', v: 'snap', emp: -1 },
      { t: '"We could have saved it for a real sheep."', v: 'sheep' },
      { t: '"What\'s really wrong, Iran?"', v: 'ask', emp: 1, need: ['heart', 2] },
    ], 'Anger is rising, and you never dialled for it.');
    if (a === 'snap') await g.talk(`deckard.angry: Funny. You never hesitate to spend the bounty money.
      iran.tired: Somebody in this marriage has to enjoy something.`);
    else if (a === 'sheep') await g.talk(`deckard.tired: All these years of work, and all we have upstairs is an electric sheep. If we'd saved, it could have been real.
      iran.sad: Is that what this is about? The sheep?`);
    else { g.set('iran_asked'); await g.talk(`deckard.warm: Iran. What's really the matter?
      iran: [shock] You asked. You actually asked. [sad] Hold that thought. I'm not sure I can answer it before coffee.`); }
    await g.shot({ on: 'organ', size: 1.4 });
    await g.narrate('At his console Rick hesitated between a suppressant, to smother the rage, and a stimulant, to feed it until he won.');
    await g.say('iran', 'Dial for more venom and I\'ll dial the same. I\'ll go to maximum. Go on. Try me.', 'angry');
    await g.say('deckard', '[tired] Fine. I\'ll dial what\'s on my schedule for today, January third. If you dial yours.');
    await g.say('iran', '[wry] My schedule calls for six hours of self-accusatory depression.');
    await g.say('deckard', 'You scheduled that? Why would anyone schedule that?', 'shock');
    await g.talk(`
      iran.sad: I was watching Buster Friendly. He was teasing some enormous story. Then that dreadful advert for Mountibank lead shielding came on, so I cut the sound.
      iran: [hushed] And I heard the building.
      deckard: [hushed] The empty apartments.
      iran.sad: I was on 382. I understood the emptiness, but I didn't feel it. They used to have a name for that. Absence of appropriate affect. It was a symptom.
      iran.wry: So I hunted through the manual until I found despair. Twice a month seems a fair ration, for staying on Earth after everyone sensible left.
      deckard.nervous: Despair like that feeds itself. You might never dial your way out.
      iran.wry: It resets automatically after three hours. To 481. Awareness of the many possibilities ahead.
      deckard.tired: I know 481. I practically live on it.`);
    g.learn('penfield'); g.learn('affect');
    await g.explore({ goal: 'Get through the morning', spots: [
      { at: 'schedule', t: 'Your schedule', req: true, run: async () => {
        await g.doc('Penfield schedule · 3 January 1992', 'Morning: a businesslike, professional attitude.\nMidday: as required.\nEvening: 481, if needed.\n\nIn Iran\'s hand, underneath: "Despair, 6 hrs. Auto-reset 481."', { kicker: 'Bedside' });
        await g.dial({ title: 'What will you feel today?', codes: [276, 517, 481, 104] });
      } },
      lore(g, 'organ2', 'Iran\'s console', 'despair', ['Iran\'s console. The keys for despair are worn smoother than the rest.', '~ [sad] She went looking for that feeling on purpose. I spend my days hunting things that can\'t have it.']),
      lore(g, 'window', 'Window', 'dust', 'Beyond the blinds the morning was the colour of weak tea. Dust, drifting down out of a war nobody could explain any more.'),
    ] });
    await g.scene('home', { cast: {}, music: 'home', tv: false });
    await g.narrate('The living room still smelled of last night\'s cigarettes. Rick switched on the television.');
    await g.fx('switch'); await g.fx('tv', 1);
    await g.talk(`
      iran.angry: I can't stand television before breakfast!
      deckard: [joke] Then dial 888. The desire to watch television, whatever's on.
      iran.sad: I don't feel like dialling anything.
      deckard: So dial 3.
      iran.angry: I can't dial the wish to dial! If I don't want to dial, that's the last thing I want. Wanting to dial is the most alien urge I can imagine.`);
    await g.say('buster', '[joy] Ho ho, folks! A quick word on the weather. The Mongoose satellite says fallout gets lively around noon, so if you\'re heading out there...');
    await g.enter('iran', 'a'); await g.fx('switch'); await g.fx('tv', 0);
    await g.say('iran', '[tired] All right. I give up. I\'ll dial. Whatever you want me to be. What difference does it make?');
    const b = await g.choose([
      { t: 'Dial 594 for her: pleased acknowledgment of her husband\'s wisdom.', v: '594', emp: -1, set: 'dial594' },
      { t: 'Offer to share 104 with her, and let her choose.', v: '104', emp: 1, set: 'dial104' },
      { t: 'Leave her console alone. Sit with her a minute.', v: 'sit', emp: 1, set: 'sat_iran' },
    ]);
    if (b === '594') { await g.fx('dial'); await g.talk(`deckard.smug: I'll dial for both of us.
      > [wry] On her console he entered 594. Pleased acknowledgment of husband's superior wisdom in all matters.
      iran.warm: Of course, dear. You always know best.`); }
    if (b === '104') { await g.fx('dial'); await g.talk(`deckard.warm: Let's both take 104. Just for a few minutes. Your choice.
      iran: [warm] All right. A few minutes.`); }
    if (b === 'sit') await g.talk(`deckard.warm: Forget the dial. I'll just sit here with you.
      iran: [hushed] You'll be late.
      deckard.warm: Then I'll be late.`);

    await g.scene('roof', { cast: { barbour: 'a' }, props: { ...pasture(g), judy: 'horse@horse', hen: { id: 'chicken', at: 'coop', scale: 1.5 } }, music: 'lonely', place: 'The roof pasture' });
    await g.talk(`
      > After a hurried breakfast Rick rode up to the covered pasture on the roof, where his electric sheep grazed with convincing contentment.
      > [grave] Grey air, thick with radioactive motes. The legacy of World War Terminus. Weaker now, but still sorting the living into regulars and specials.
      ~ [tired] Emigrate or degenerate. That's what the posters say. I can't emigrate. My work is here.`);
    g.learn('wwt');
    await g.explore({ goal: 'Look in on the sheep', spots: [
      { at: 'sheep', t: 'Electric sheep', req: true, run: async () => {
        await g.fx('bleat'); await g.act('sheep', 'look', 'cam');
        await g.narrate('[wry] The sheep fixed him with an eager eye. It had an oat-seeking circuit. Show it cereal and it would trot right over.');
        const c = await g.choose([{ t: 'Give it a handful of oats anyway.', v: 1, emp: 1 }, { t: 'Check its diagnostics.', v: 2 }, { t: 'Just look at it.', v: 3 }]);
        if (c === 1) await g.think('[warm] There you go. Somebody ought to get what they want this morning.');
        if (c === 2) { await g.act('sheep', 'xray'); await g.think('Battery fine. Voice tape fine. Last time the tape jammed it wouldn\'t stop bleating.'); }
        if (c === 3) await g.think('[sad] Keeping up a fraud wears you down, slowly. But without one, what are you?');
        g.learn('sheep');
      } },
      lore(g, 'hen', 'Graveson\'s chicken', 'neighbors', ['Graveson\'s hen, pecking at the wire. Somewhere below, the Oakes family\'s big red dog was barking.', '~ Ed Smith claims he keeps a cat. Nobody has ever seen it.']),
      lore(g, 'city', 'The skyline', 'emigrate', 'Half the windows in this building were dark, and by the standards of the day that counted as crowded. Out in the old suburbs, whole towers stood empty.', { size: 30 }),
      { at: 'barbour', t: 'Bill Barbour', exit: true, run: async () => {} },
    ] });
    await g.talk(`
      barbour.joy: Deckard! My horse is pregnant! What do you say to that?
      deckard.wry: I'd say pretty soon you'll have two horses.
      barbour.joy: Finest fertilizing plasma in California. The State Husbandry Board is thrilled. Judy's one of a kind.`);
    await g.say('deckard', 'Ever think of selling her?');
    await g.say('barbour', 'Selling my horse would be immoral.', 'shock');
    await g.topics([
      { t: 'Offer five thousand for the colt.', run: () => g.talk(`
        deckard: Then sell me the colt. Sidney's January supplement lists a Percheron colt at five thousand.
        barbour.smug: Look again. It's in italics. That means none in stock. That's the price if they had one.
        deckard: [plead] Five hundred a month for ten months. Full catalogue value.
        barbour.wry: Percheron colts don't change hands, Deckard. I flew to Canada for Judy and drove her home myself.`) },
      { t: 'Appeal to Mercerism.', run: () => g.talk(`
        deckard.angry: Two horses for you and none for me. That breaks the whole moral basis of Mercerism.
        barbour.doubt: But you've got your sheep. You can follow the Ascent like anybody.`) },
      { t: 'Ask about Fred Washborne\'s duck.', run: async () => { await g.say('barbour', '[awe] Did you read about it? The heaviest Muscovy duck on the West Coast. The man owns five animals. Five!', 'awe'); g.learn('sidney'); } },
      { t: 'Show him the truth about the sheep.', end: true },
    ], 'Bill Barbour leans on the fence between your pastures.');
    g.learn('sidney');
    await g.shot('close:sheep');
    await g.narrate('Rick parted the thick wool, which at least was genuine, and opened the hidden control panel.');
    await g.act('sheep', 'xray');
    await g.talk(`
      deckard: [grave] Now do you see why I want that colt?
      barbour.sad: You poor guy. Has it always been like this?
      deckard.sad: No. Iran's father gave us a real one when he emigrated. Groucho. About a year ago I left a bit of baling wire in the hay.
      deckard.grief: One scratch. Tetanus. So I took a photograph to a shop that builds these, and they built him again.
      barbour.sad: It isn't the same.
      deckard.tired: Nearly. You watch it just as closely. Six trips to the repair shop. Their truck says animal hospital, and the driver dresses in white.`);
    g.learn('groucho'); g.set('told_barbour');
    await g.say('barbour', '[nervous] Listen, I won\'t tell anyone in the building. You know how people are. Not keeping an animal... they think it\'s immoral.');
    await g.say('barbour', '[joke] You could buy a cat. Or a mouse! Twenty-five bucks gets you a full-grown mouse.');
    const d = await g.choose([
      { t: '"Your horse could die too. Just like Groucho."', v: 'cruel', emp: -1 },
      { t: '"Thanks, Bill. For keeping it quiet."', v: 'kind', emp: 1, set: 'barbour_kind' },
      { t: 'Say nothing and walk to the car.', v: 'quiet' },
    ]);
    if (d === 'cruel') await g.talk(`deckard.cold: Judy could drop dead without warning, same as Groucho. Legs in the air like a beetle.
      barbour.nervous: Hey. Sorry if I offended you.`);
    if (d === 'kind') await g.talk(`deckard.warm: Thanks for keeping quiet, Bill. And congratulations. On the colt.
      barbour.warm: Your luck will turn, Deckard.`);
    await g.think('[grave] A thousand dollars for every andy retired. Five of them would buy a real animal. But first five would have to come here, and Dave Holden would have to be out of the way.');
  },
};

export const ch2 = {
  title: 'The Silence', who: 'isidore', music: 'lonely',
  blurb: 'Alone in a dead suburb, John Isidore takes hold of the handles.',
  async run(g) {
    await g.scene('squat', { music: 'lonely', place: 'The abandoned suburbs, south of San Francisco' });
    await g.talk(`
      > [grave] In a building that once held thousands, a single television shouted its bargains into an empty room.
      > Nobody remembered who started the war, or who won. The dust came from nowhere in particular. The owls were the first to die.
      > Then came the great emigration. An android servant was the carrot. The fallout was the stick.`);
    g.learn('owls');
    await g.shot({ on: 'tv', size: 1.2 });
    await g.talk(`
      announcer.joy: A custom-tailored humanoid companion, built for you and you alone, absolutely free on arrival!
      ~ I only want to know the time. Is it Interspace Horizons Day again?
      announcer.joy: Let's hear from Mrs. Maggie Klugman, lately of Earth, now of New New York, Mars!
      klugman.tired: What my family noticed most, I think, was the dignity. Having a servant you can rely on.
      announcer: [hushed] And back on Earth, did you worry about being classed as, ahem, special?
      klugman.tired: We worried ourselves sick. Once we left, that worry was gone for good.
      ~ [wry] It's gone for me too, and I never left.`);
    await g.narrate('John Isidore had been classed special for over a year. He had failed the minimum faculties test. People had an ugly word for that.');
    g.learn('specials'); g.learn('colonies');
    await g.explore({ goal: 'Get ready for work', spots: [
      { at: 'tv', t: 'Turn off the television', req: true, run: async () => {
        await g.fx('switch'); await g.fx('tv', 0); await g.fx('music', null); await g.fx('grade', { sat: 0.5, vig: 0.9 });
        await g.shot('wide'); await g.wait(1.5);
        await g.talk(`
          > [hushed] Silence. It poured out of the walls and rose from the carpet. It seeped from the dead machines in the kitchen.
          > [hushed] It reached for his eyes as well as his ears, as though it meant to take the place of everything he could see.
          ~ [nervous] Does everybody left on Earth feel it like this? Or is it only me?`);
        g.learn('silence'); g.note('quiet');
      } },
      lore(g, 'polelamp', 'Dead pole lamp', null, 'A pole lamp that had not lit in years. Isidore kept it because the room looked less abandoned with it there.'),
      lore(g, 'fridge', 'Refrigerator', null, ['The compressor died long ago. Inside sat one doubtful cube of margarine.']),
      lore(g, 'picture', 'Faded picture', 'sloat', ['A photograph of the shop where he drove the delivery truck. The Van Ness Pet Hospital, which was no hospital at all.', '~ Mister Sloat treats me like a human being. Mors certa, vita incerta, he says. I never did work out what it means.']),
      { at: 'door', t: 'Leave for work', exit: true },
    ] });
    await g.fx('door');
    await g.think('[fear] All those empty rooms out there, waiting. I\'m not ready. Not yet.');
    await g.narrate('He shut the door again and crossed to the black empathy box.');
    await g.shot({ on: 'empathy', size: 0.9 });
    await g.fx('fusion'); await g.fx('grade', { warp: 1, exp: 1.6 }); await g.wait(1.2);
    await g.scene('hill', { props: { mercer: { id: 'mercer', at: 'b' } }, music: 'mercer' });
    await g.talk(`
      > [awe] The room ebbed away. Before him lay the old brown slope under a sunless sky, and one elderly figure in a drab robe, toiling upward.
      > Then he was no longer watching Wilbur Mercer climb. The loose stones were under his own feet.`);
    g.learn('mercer');
    await g.climb({ goal: 80, allies: 3, scripted: 1, seed: 2, words: ['Higher. Today we are higher than yesterday.', 'The others are here. I can hear them thinking.', 'Who throws the stones? I can never see them.'] });
    await g.talk(`
      ~ [pain] Why is this fair? Why am I up here alone, tormented by something I can't see?
      crowd.warm: We felt it too. The left arm. It hurts terribly.
      ~ [tired] Okay. We'd better keep moving.`);
    await g.topics([
      { t: 'Remember where Mercer came from.', run: () => g.narrate('Frank and Cora Mercer found the infant adrift on a life raft. Off New England, or perhaps Mexico. He no longer recalled. He had loved every living thing.') },
      { t: 'Remember the gift.', run: () => g.narrate('[awe] For a time the boy could turn time backward for the dead, and bring animals back as they had been.') },
      { t: 'Remember the Killers.', run: async () => { await g.narrate('[grave] The law forbade it. When he was sixteen they told him so. He went on in secret until someone informed. The Killers burned out the strange node in his brain with radioactive cobalt.'); g.learn('killers'); } },
      { t: 'Remember the tomb world.', run: async () => { await g.narrate('[grave] He sank into a pit of bones and could not rise until the bones around him lived again. The donkey and the toad, the creatures dearest to him, were gone.'); g.learn('tombworld'); } },
      { t: 'Let go of the handles.', end: true, after: 1 },
    ], 'Mercer\'s memories drift through you.');
    g.learn('killers');
    await g.scene('squat', { music: 'lonely', tv: false });
    await g.narrate('Back in his apartment, his arm was bleeding where the stone had struck. It always came back with you.');
    const c = await g.choose([{ t: 'Wash the cut and rest.', v: 1 }, { t: 'Hold still and listen.', v: 2 }]);
    if (c === 1) await g.think('[tired] People have died on that hill. I ought to live in town, near a doctor. But I\'ll take the risk again. I always do.');
    await g.fx('static');
    await g.talk(`
      > [hushed] Faint and far below, another television was playing.
      ~ [shock] That's not mine. Mine's off. Somebody else is in this building!
      ~ [joy] What do you do when a neighbour moves in? You bring them something. Milk, or flour, or an egg.`);
    await g.narrate('Clutching the cube of margarine, his heart pounding, Isidore hurried out.');
    await g.think('[nervous] Stay calm. Don\'t let them find out what I am.');
  },
};

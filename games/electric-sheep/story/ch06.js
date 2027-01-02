// Chapters 6–8
import { lore, clue } from './kit.js';

export const ch6 = {
  title: 'Kipple', who: 'isidore', music: 'lonely',
  blurb: 'Isidore meets his new neighbour, who gives two different names.',
  async run(g) {
    await g.scene('hall', { music: 'lonely', place: 'One floor down' });
    await g.say('buster', '[joy] And remember, folks, only ten hours now until my big exposé! Tell your friends! This one will knock you flat!');
    await g.shot({ on: 'door', size: 3 });
    await g.fx('knock'); await g.wait(0.8);
    await g.narrate('[hushed] The television behind the door stopped dead. Isidore could feel someone in there, pressed against the farthest wall.');
    const a = await g.choose([{ t: '"Hey! I live upstairs."', v: 1 }, { t: '"I brought you some margarine."', v: 2 }, { t: 'Knock again, more softly.', v: 3 }]);
    if (a === 1) await g.say('isidore', '[joy] Hey there! I live upstairs. I heard your set. Want to meet?');
    if (a === 3) { await g.fx('knock'); await g.think('[nervous] Maybe I knocked too hard. People knock too hard when they\'re police.'); }
    await g.talk(`isidore.nervous: I brought you a cube of margarine. My name's J. R. Isidore. I drive for Mister Hannibal Sloat, the animal doctor. I'm respectable.`);
    await g.fx('door');
    await g.enter('pris', { at: 'a', expr: 'fear', pose: 'nervous' });
    await g.alias('pris', 'The new tenant', `isidore.warm: You thought the building was empty, didn't you?
      pris.fear: Yes.
      isidore.joy: Well, it's nice having neighbours. Heck, until today I didn't have one.
      pris.nervous: You're the only one here?`);
    await g.act('pris', 'pose', 'idle');
    const P = b => g.alias('pris', 'The new tenant', b);
    await g.topics([
      { t: 'Mention Buster Friendly.', run: () => P(`isidore.warm: Good old Buster. I watch him every night. Or I did, till my set broke.
        pris.doubt: Who... [angry] Never mind.
        ~ [doubt] She's never heard of Buster Friendly? That's not possible.`) },
      { t: 'Ask where she came from.', run: () => P(`isidore: Where'd you come here from?
        pris.cold: I don't see that it matters.`) },
      { t: 'Offer to help her unpack.', end: true, after: 1 },
    ], 'She watches you from the doorway.');
    await P(`isidore.warm: I could help you unpack. And find you some furniture.
      pris.flat: I have no furniture. What's in there was here already.`);
    await g.scene('ruin', { cast: { pris: 'a' }, music: 'lonely', grade: { sat: 0.7 } });
    await g.narrate('Behind her the chairs and carpet had slumped into a common ruin, as if time itself had moved in.');
    await g.explore({ goal: 'See what she has to live with', need: 2, spots: [
      lore(g, 'kipple', 'Litter on the floor', 'kipple', 'Match folders, gum wrappers, yesterday\'s newspaper. The small dead things that gather wherever nobody is watching.'),
      lore(g, 'cases', 'Suitcases', null, '~ [doubt] Hardly anything in them. Whoever she is, she left in a hurry.'),
      lore(g, 'window', 'Boarded window', null, 'Boards over the glass. Someone had wanted very much not to be seen.'),
      lore(g, 'tv', 'Television', 'buster', 'The set was still warm. It was the only thing in the room that worked.'),
    ] });
    await P(`isidore.grave: This place is all kipple-ized. You can't live in it.
      pris.doubt: Kipple-ized?
      isidore: Kipple is useless stuff. Junk mail, gum wrappers. When nobody's around, it breeds.
      isidore.joke: Go to bed with a little kipple in your place, and by morning there's twice as much.
      pris.doubt: I see.`);
    g.learn('kipple');
    await g.topics([
      { t: 'Explain the First Law of Kipple.', run: () => P(`isidore.stern: The First Law. Kipple drives out nonkipple.`) },
      { t: 'Can anyone beat it?', run: () => P(`pris: Then why fight it?
        isidore.sad: Nobody wins against kipple. Except for a while, in one spot. The whole universe is headed for total kipple.`) },
      { t: 'Except for Mercer.', end: true, after: 1 },
    ]);
    await P(`isidore.awe: Except for Wilbur Mercer, climbing upward. That's what Mercerism is. Don't you take part in fusion?
      pris.tense: I left my empathy box behind. I assumed I'd find one here.
      isidore.shock: But it's the most personal thing you own! It's how you stop being alone. Mercer even lets in people like me...`);
    await g.narrate('Too late. He saw the knowledge cross her face.');
    await P(`isidore.sad: I almost passed the test. I'm not very special. Only moderately.
      pris.cold: Then count that as a major objection to Mercerism.`);
    const b = await g.choose([{ t: 'Turn to go.', v: 1 }, { t: '"That wasn\'t kind."', v: 2, emp: 1 }, { t: 'Leave the margarine anyway.', v: 3, emp: 1, set: 'left_marg' }]);
    if (b === 2) await P(`isidore.sad: That wasn't a kind thing to say.
      pris.flat: It was an accurate thing to say.`);
    if (b === 3) await g.say('isidore', '[sad] I\'ll just leave this here for you. In case.');
    await g.narrate(b === 3 ? '[sad] He was halfway down the hall when she called after him.' : 'The margarine had gone soft in his fist. He was halfway down the hall when she called after him.');
    await P(`pris: Wait. I'll need you. For the furniture.
      isidore.joy: Maybe you could cook us dinner, if I bring the groceries?
      pris.cold: No. I have too much to do.`);
    await g.think('[hushed] Now that she isn\'t scared, there\'s something else. Something cold. Like a draft from between the worlds.');
    await g.say('isidore', '[nervous] Did you get my name?');
    await g.say('pris', '[cold] I\'m Rachael Rosen.', undefined, { name: 'The new tenant' });
    await g.say('isidore', '[shock] Of the Rosen Association? The ones who make all the robots?');
    await g.act('pris', 'react', 'fear');
    await g.talk(`pris.tense: No. My name is Pris Stratton. That's my married name. I never use any other.
      pris.cold: You had better call me Miss Stratton.`);
    await g.fx('door'); await g.exit('pris');
    g.learn('pris');
    await g.think('[doubt] She can\'t even keep her own name straight. Maybe she needs help. But what help could somebody like me give?');
  },
};

export const ch7 = {
  title: 'Horace', who: 'isidore', music: 'city',
  blurb: 'A failing cat, a furious employer, and the telephone call Isidore dreads.',
  async run(g) {
    await g.fly({ title: 'Van Ness Pet Hospital pickup', time: 'day', gates: 9, seed: 7, chatter: ['[nervous] Hang on back there, kitty. Nearly at the shop.', '[joke] Mister Sloat will be sore that I\'m late. So what!'] });
    await g.scene('car_day', { music: 'tense', props: { cat: { id: 'cat', at: [0.5, 0.47, -1.25], scale: 1.1, yaw: -1.2, still: 0.6 } }, shot: { on: 'cat', size: 1.1, ay: 0.2 }, place: 'The company truck' });
    await g.talk(`
      > In the carrying cage behind him, the morning's first pickup wheezed and shuddered.
      ~ [nervous] Sounds just like it's dying. Must be a short in the battery.
      isidore.warm: Can you hold out till we reach the shop, fella?`);
    await g.search({ title: 'Find the control panel', targets: ['cat'], shot: { on: 'cat', size: 1.3, ax: 0.3 }, hint: 'Feel through the fur for the hidden panel. Click or tap when the signal peaks.', found: ['No panel. No terminals.'] });
    await g.talk(`
      ~ [awe] No panel anywhere. What craftsmanship. Must be a Wheelright and Carpenter job.
      > [sad] While he searched, the wheezing stopped.
      ~ [sad] Even knowing it's false, that sound ties my stomach in knots.`);
    await g.fx('switch'); await g.fx('music', null);
    await g.talk(`
      buster.joy: Amanda, sweetheart! Two whole days! Are you making a picture?
      amanda.joke: Oh, Buster, I was. But they wanted me at seven in the morning!
      buster.joke: Seven! In the morning?`);
    await g.fx('applause');
    await g.talk(`
      buster.joke: And no rock scars on me, friends. If I climb a mountain, I'm bringing a couple of cold beers!
      amanda.joy: Take me with you, darling! When they throw rocks, I will protect you!`);
    await g.fx('applause');
    await g.think('[angry] Why does he always chip away at Mercer? I think they\'re fighting, the two of them. Fighting for our minds.');
    g.learn('buster');

    await g.scene('vet', { cast: { sloat: 'c' }, props: { cat: { id: 'cat', at: 'carrier', scale: 1.25, lie: true } }, music: 'home', place: 'Van Ness Pet Hospital' });
    await g.talk(`
      sloat.stern: What've you got?
      isidore.nervous: A cat with a short in its power supply.
      isidore.awe: Mister Sloat, I think Buster Friendly and Mercer are fighting for control of our psychic selves.
      sloat.joke: If so, Buster's winning.
      isidore.stern: He's winning now. But Mercer keeps rising. He's eternal.
      sloat.wry: So is Buster. How else does a man do forty-six hours of shows a day?`);
    g.learn('sloat');
    await g.act('sloat', 'emote', 'shock'); await g.fx('sting');
    await g.talk(`
      sloat.shock: This cat isn't false. [angry] I knew this would happen someday. And it's dead!`);
    await g.enter('milt', 'b');
    await g.talk(`
      milt.doubt: What's the trouble?
      sloat.angry: This chickenhead brought in a real cat!
      ~ [pain] He never said that word in front of me before.
      milt.sad: If it was still alive we could've run it to a real vet. Anybody got a Sidney's?
      isidore.fear: D-doesn't the insurance cover it?
      sloat.angry: The insurance covers it. It's the waste! Couldn't you tell the difference?
      milt.warm: Go easy, Hannibal. To him they're all alive. I bet he tried to save it.`);
    g.learn('horace');
    await g.say('sloat', '[cold] You\'re calling the owner. Or you\'re fired.');
    await g.say('isidore', '[fear] I c-can\'t use the vidphone. I\'m hairy and ugly and stooped. I feel sick.');
    await g.say('milt', '[warm] Come on, Hannibal. I\'ll make the call.');
    await g.think('[nervous] Wait. The owner went off to work. Nobody will be home.');
    await g.say('isidore', '[nervous] I g-guess I can call.');
    await g.call('pilsen', { ring: false });
    await g.talk(`pilsen: Yes?
      isidore.fear: M-Mrs. Pilsen? It's about your... your cat.
      pilsen.nervous: Oh yes, Horace. Was it pneumonitis, as my husband thought?`);
    let poise = 0;
    const step = async (opts, prompt) => { const v = await g.choose(opts, prompt); poise += v; return v; };
    const s1 = await step([{ t: '"Your cat died."', v: 0 }, { t: '"I\'m so sorry, ma\'am. Horace passed away."', v: 1, emp: 1 }], 'Mrs. Pilsen is waiting.');
    await g.say('isidore', s1 ? '[sad] I\'m awful sorry, ma\'am. Horace passed away on the drive over.' : '[nervous] Your cat died.');
    await g.say('pilsen', '[grief] Oh no. Oh, dear God.');
    const s2 = await step([{ t: 'Promise a replacement.', v: 0 }, { t: 'Let her speak.', v: 1, emp: 1 }], 'Sloat glares from his desk.');
    if (!s2) await g.talk(`isidore.nervous: We'll replace him! We have insurance. Mister Sloat will personally pick one out.
      sloat.angry: A check! Sidney's list price!`);
    else await g.say('isidore', '[hushed] Take all the time you need.');
    await g.say('pilsen', '[grief] There was only one Horace. As a kitten he used to stare up at us as if he were asking a question. Now I suppose he knows the answer.');
    const s3 = await step([{ t: 'Suggest an exact electric duplicate.', v: 1 }, { t: 'Offer the insurance check.', v: 0 }], 'An idea occurs to you.');
    if (s3) await g.talk(`isidore.warm: What about an electric copy? Every detail the same, forever.
      pilsen.disgust: How horrible! Don't ever suggest that to Ed. He loved Horace more than anything.`);
    else await g.say('isidore', '[sad] We can send a check for the catalogue price.');
    await g.say('milt', "Ma'am, Milt Borogrove here. We're very sorry. Shall we ring your husband at work?", 'warm');
    if (!s3) await g.say('milt', '[doubt] We could arrange a replica, if that\'s what you want.');
    await g.say('pilsen', '[tense] Wait. Perhaps the other gentleman was right. An electric Horace. But Ed must never know.');
    await g.talk(`milt.doubt: In our experience the owner always knows. It's only the neighbours who are fooled.
      pilsen.sad: Ed never got close to him. He was afraid to. That's why we waited so long to call. [hushed] I knew before you phoned.
      milt.warm: Ten days. We'll deliver while he's at work.`);
    await g.hangup();
    await g.talk(`milt.wry: He'll know in five seconds. But it's what she wants.
      sloat.grave: Owners who love them go to pieces. I'm glad we don't deal with the real thing.
      sloat.wry: You know, Isidore, you handled that reasonably well.`);
    if (poise >= 2) { g.set('isi_poise'); await g.say('milt', '[warm] Better than reasonably. You were kind to her, John.'); }
    await g.explore({ goal: 'Finish up at the shop', need: 1, done: 'Head home', spots: [
      lore(g, 'bench', 'Milt\'s workbench', 'wheelright', 'On the bench lay a half-built chassis, all gears and patience, waiting for its fur.'),
      lore(g, 'cages', 'Cages', null, '~ Three customers waiting on repairs. I always say goodnight to them.'),
      lore(g, 'sign', 'Shop sign', 'vanness', 'Van Ness Pet Hospital. The drivers wore white and the truck carried a caduceus. Discretion was the real product.'),
      { at: 'milt', t: 'Milt', run: () => g.say('milt', '[stern] When the builders come to measure Horace, don\'t let them take him away. Be firm.') },
    ] });
    await g.think('[joy] I did it. I talked to a stranger on the vidphone. Maybe tonight I\'ll buy something special for Miss Stratton.');
  },
};

export const ch8 = {
  title: 'Polokov', who: 'deckard', music: 'tense',
  blurb: 'The android that shot Holden has vanished, and a Soviet observer arrives early.',
  async run(g) {
    await g.scene('office', { cast: { bryant: 'a' }, music: 'tense', place: 'Hall of Justice' });
    await g.talk(`
      bryant.doubt: Back already? You're sure about the scale?
      deckard.stern: I'm sure.
      bryant.grave: Then Polokov first. He's passing as a garbage collector for the city. That's how he fooled Dave.
      bryant: One more thing. A Soviet officer named Sandor Kadalyi is flying in to observe.
      deckard.wry: And the bounty?
      bryant.joke: All yours. Relax.`);
    g.learn('wpo');
    await g.doc('Polokov, Max', 'Nexus-6. Tested by D. Holden.\nEmployment: Bay Area Scavengers Co., Geary Street.\nResidence: Tenderloin district.\nPoses as a deteriorated special. Armed and extremely dangerous.', { kicker: 'Holden\'s notes' });
    await g.call('ackers', { ring: false });
    await g.talk(`ackers.stern: Bay Area Scavengers, personnel.
      deckard.stern: Police. Where is your employee Polokov?
      ackers.nervous: He ought to be flattening wrecks in Daly City. But he never reported today. What has he done?`);
    const a = await g.choose([{ t: '"Don\'t tell him I asked."', v: 1 }, { t: 'Ask who vouched for him.', v: 2, need: ['eye', 2] }]);
    if (a === 2) { await g.say('ackers', '[doubt] A letter from abroad. Most irregular, now that I look. The reference was a police bureau.'); g.note('c_scav'); }
    await g.say('deckard', '[cold] If he turns up, you never saw me.');
    await g.hangup();

    await g.scene('tenderloin', { props: { hen: { id: 'chicken', at: 'coop', lie: true, desat: 0.6, tint: [1.3, 1.2, 1.1] } }, music: 'dread', place: 'Polokov\'s building, the Tenderloin' });
    await g.narrate('A grimy roof of abandoned pens, crusted with months of dust.');
    await g.explore({ goal: 'Search for Polokov', spots: [
      clue(g, 'hen', 'Dead chicken', 'c_coop', '~ [disgust] An electric hen, run down in its cage. Nobody even switched it off.'),
      lore(g, 'billboard', 'Billboard', 'mountibank', 'An advertisement for Mountibank lead shielding. The same one that had driven Iran to switch off the sound.', { size: 6 }),
      { at: 'lift', t: 'Go down to his apartment', exit: true },
    ] });
    await g.scene('hall', { music: 'dread', grade: { exp: 0.8 } });
    await g.think('[tense] He\'s been tested already. No questions this time. I\'ll freeze the whole floor first.');
    const b = await g.choose([{ t: 'Broadcast a Penfield wave set to catalepsy.', v: 1 }, { t: 'Go in quietly with the laser drawn.', v: 2, need: ['hand', 3] }]);
    if (b === 1) { await g.fx('swell'); await g.fx('grade', { warp: 0.6, mono: 0.6 }); await g.narrate('The wave rolled out through the walls. For a few moments every mind nearby, born or built, stood frozen.'); g.learn('wave'); await g.fx('grade', { warp: 0, mono: 0 }); }
    else await g.think('[hushed] Slow. Quiet. Dave went in by the book, and look where it got him.');
    await g.fx('door');
    await g.search({ title: 'Search Polokov\'s doorway', targets: ['door', 'floor'], label: 'Traces', found: ['The lock hasn\'t been touched since last night.', 'A torn Aeroflot baggage tag.'] });
    g.note('c_field');
    await g.think('[doubt] An Aeroflot tag, in a garbage man\'s doorway. And no flight from Moscow listed on the board this morning.');
    await g.think('[tired] He\'s gone. Nothing left but kipple. There goes my first thousand.');

    await g.scene('car_day', { music: 'tense' });
    await g.call('bryant', { ring: false });
    await g.talk(`deckard.tired: No luck on Polokov.
      bryant: Kadalyi's here already. Says his flight came in early. He'll meet you where you are. Read up on the next one meanwhile. Miss Luba Luft.`);
    await g.hangup();
    await g.doc('Luft, Luba', 'Opera singer, allegedly German. San Francisco Opera.\nApparent age 28. Untested.\nRehearses days at the War Memorial Opera House.', { kicker: 'Holden\'s notes' });
    await g.call('rachael');
    await g.talk(`rachael.warm: Hello, Mister Deckard. We think you'll do better if one of us comes along.
      deckard.doubt: One of you.
      rachael.stern: Me. A Nexus six will be wary of a human. Without me, one of them will get you first.`);
    const c = await g.choose([{ t: '"I\'ll think it over."', v: 1 }, { t: '"I have too much help already."', v: 2 }, { t: '"What do you get out of it?"', v: 3, need: ['nerve', 3], set: 'rach_asked' }]);
    if (c === 3) await g.talk(`deckard.cold: What's in it for you?
      rachael.hushed: Call it a debt. For what we did this morning.`);
    await g.say('deckard', c === 2 ? '[cold] I\'ve got all the help I can stand.' : '[tired] I\'ll think about it and call you.');
    await g.say('rachael', '[sad] You won\'t call.');
    await g.hangup();
    await g.think('[wry] What kind of world is it where an android phones a bounty hunter and offers to help?');
    await g.fx('engine');
    await g.narrate('A taxi dropped onto the roof. Out stepped a ruddy, round-faced man in a heavy greatcoat, beaming, hand outstretched.');
    await g.enter('kadalyi', 'a');
    await g.say('kadalyi', '[joy] Mister Deckard! Sandor Kadalyi, World Police Organization.');
    await g.explore({ goal: 'Size up your new partner', need: 1, done: 'Question him', spots: [
      clue(g, 'kadalyi', 'His sidearm', 'c_gun', '~ [doubt] That\'s no Soviet issue. I know every handgun made, and I\'ve never seen that one.'),
      lore(g, 'files', 'Polokov\'s sheet', null, '~ Heavy build. Ruddy. Fifties. [tense] Half the men in this city look like that.'),
    ] });
    const r = await g.interview('kadalyi', { desk: 0 });
    if (r.verdict === 'android') { g.set('saw_polokov'); await g.say('deckard', '[tense] You\'re not Kadalyi. You\'re Polokov.'); }
    else { await g.say('deckard', 'All right. Welcome aboard.'); await g.narrate('[tense] Then Kadalyi drew the strange pistol and offered it to him, grip first.'); }
    await g.talk(`
      kadalyi.joy: You admire my pistol? Here, take it. Press the trigger.
      > Rick aimed out of the window and squeezed. Nothing.
      kadalyi.smug: The trigger circuit stays with me. And I can aim it, wherever it happens to point.`);
    await g.fx('sting');
    if (r.verdict !== 'android') {
      await g.say('deckard', '[shock] You\'re not Polokov, you\'re Kadalyi.');
      await g.say('kadalyi', '[joke] I think you have that backwards, my friend.');
    }
    const e = await g.choose([{ t: 'Stamp on the emergency switch.', v: 1 }, { t: 'Grab for his wrist.', v: 2, need: ['hand', 4] }]);
    if (e === 2) await g.narrate('[tense] They grappled across the seat, and Rick\'s heel found the switch.');
    await g.fx('swell');
    await g.talk(`
      kadalyi.angry: Why won't it fire?
      deckard.stern: Sine wave. It scatters a laser into plain light.
      kadalyi.angry: Then I will break your neck the old-fashioned way!`);
    await g.duel({ foe: 'kadalyi', title: 'Polokov', hits: 2, seed: 8, feints: 0.2, ease: g.ease() * ((e === 2 ? 1.2 : 1) + (g.has('k_gun') ? 0.15 : 0)) });
    await g.act('kadalyi', 'down');
    g.retire('Polokov');
    await g.narrate('[grave] The old revolver under his arm had done what the laser could not. Rick sat shaking in the sudden quiet.');
    if (g.has('saw_polokov')) await g.think('[wry] I saw through him. For all the good it did me.');
    await g.think('[tense] A thousand dollars. And it nearly had me. Rachael was right.');
    await g.call('iran', { ring: false });
    if (g.has('sat_iran') || g.has('dial104')) await g.talk(`iran.tired: Rick? You sound terrible.
      deckard.tired: Rough morning. I'm all right.
      iran.warm: Come home when you can. Please.`);
    else await g.talk(`iran.flat: Oh. Hello, Rick.
      deckard.doubt: What happened to the mood I dialled for you?
      iran.flat: I changed it back. I'm so tired. Did one of them get you? Is that why you're calling?
      deckard.joy: I got one of them! Do you know what we could buy?
      iran.flat: Oh.`);
    await g.hangup();
    await g.think('[wry] One down. Next, the opera. I\'ll try one more on my own before I ask anybody for help.');
  },
};

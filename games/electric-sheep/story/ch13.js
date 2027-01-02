// Chapters 13–17
import { lore, clue, pasture, mercer } from './kit.js';

export const ch13 = {
  title: 'A Feast', who: 'isidore', music: 'home',
  blurb: 'Peaches, cheese and a hoarded bottle of wine for the new neighbour.',
  async run(g) {
    await g.fly({ title: 'Home with the groceries', time: 'dusk', gates: 8, seed: 13, music: 'home', chatter: ['[joy] Real peaches! Two weeks\' pay, and worth every cent.', '[nervous] Easy on the turns. That wine cost more than the car.'] });
    await g.scene('hall', { music: 'home', grade: { exp: 0.85 } });
    await g.fx('knock');
    await g.talk(`pris.fear: Who's there?
      isidore.stern: J. R. Isidore speaking. I have some choice items here, and I believe we could assemble a decent dinner.`);
    await g.fx('door'); await g.enter('pris', 'a');
    await g.say('pris', g.has('isi_poise') ? '[doubt] You sound different. Older, somehow.' : '[doubt] You again.');
    if (g.has('left_marg')) await g.say('pris', '[wry] I ate your margarine, by the way. It was terrible.');
    await g.scene('ruin', { cast: { pris: 'a' }, music: 'home', place: 'Pris\'s apartment, evening' });
    await g.act('pris', 'emote', 'grin');
    await g.narrate('At the sight of the groceries her face lit up. A moment later it set like stone.');
    await g.talk(`pris.flat: They're wasted on me. Please go.
      isidore.warm: I know what's wrong. You don't have any friends.
      pris.angry: I have friends! Seven of them. [sad] Had. The bounty hunters have been busy.`);
    await g.say('isidore', '[doubt] What\'s a bounty hunter?');
    await g.say('pris', '[cold] A man paid a thousand dollars a head to kill whoever is on his list.');
    const a = await g.choose([{ t: '"That can\'t be true."', v: 1 }, { t: '"I\'ll protect you."', v: 2, emp: 1, set: 'protect' }]);
    if (a === 1) await g.talk(`isidore.shock: That goes against everything Mercer teaches. Nobody's an island, like Shakespeare said.
      pris.wry: John Donne.`);
    else await g.talk(`isidore.stern: Then I'll get them first. I'll take a leave from work.
      pris.wry: That's sweet of you, J. R.`);
    await g.say('pris', '[sad] Roy and Irmgard Baty. If they\'re dead, nothing matters. Why don\'t they call?');
    await g.act('pris', 'place', 'c'); await g.fx('glass');
    await g.explore({ goal: 'Share the meal', need: 2, done: 'Sit together', spots: [
      { at: 'feast', t: 'The food', run: async () => {
        await g.talk(`pris: What's the white stuff?
          isidore.warm: Bean curd. People used to eat it with beef gravy.
          pris.hushed: Beef gravy. That's the kind of slip an android makes.`);
        await g.narrate('[sad] She tasted a slice of peach, and without a sound began to cry.');
        await g.act('pris', 'emote', 'grief');
      } },
      { at: 'pris', t: 'Ask about Mars', run: async () => {
        await g.talk(`pris.sad: We lived on Mars. That's how I know about androids. You think this is lonely? Mars is worse.
          isidore.doubt: Don't the androids keep folks company?
          pris.hushed: The androids are lonely too.`);
        g.learn('mars');
      } },
      { at: 'cases', t: 'Old magazines', run: async () => {
        await g.talk(`pris.joy: Stories about space, written before anyone went. Cities on Mars. Canals. Nobody choking on dust.
          isidore.doubt: They just made it up?
          pris.warm: Out of their heads. On Mars those old magazines are worth a fortune.`);
        g.learn('precolonial');
      } },
    ] });
    await g.talk(`isidore.nervous: Do you like the wine?
      pris.flat: It's fine.
      isidore.sad: It's the only bottle I've seen in three years.`);
    await g.fx('knock'); await g.fx('music', 'tense');
    await g.say('pris', '[fear] Don\'t move. Don\'t make a sound.');
    await g.say('roy', 'Pris? It\'s Roy and Irmgard. We got your card.', undefined, { name: 'A voice outside' });
    await g.doc('A hurried note', 'YOU GO TO THE DOOR.', { kicker: 'Pris' });
    const b = await g.choose([{ t: 'Write back: "AND SAY WHAT?"', v: 1 }, { t: 'Go straight to the door.', v: 2 }]);
    if (b === 1) await g.doc('Underlined twice', 'SEE IF IT\'S REALLY THEM.', { kicker: 'Pris' });
    await g.think('[nervous] How am I supposed to know if it\'s really them?');
    await g.fx('door');
    await g.act('pris', 'place', 'a'); await g.enter('irmgard', 'b'); await g.enter('roy', 'd');
    await g.say('irmgard', '[joy] Pris! Oh, look at you!');
    await g.narrate('[grave] Behind her came Roy Baty, big and unhurried, smiling a smile that did not reach anything.');
  },
};

export const ch14 = {
  title: 'The Last Three', who: 'isidore', music: 'tense',
  blurb: 'Roy and Irmgard Baty move in, and Isidore learns what his friends are.',
  async run(g) {
    await g.scene('ruin', { cast: { pris: 'a', irmgard: 'b', roy: 'd' }, music: 'tense' });
    await g.talk(`
      pris.smug: This is Mister Isidore. He's looking after me.
      irmgard.joy: Peaches! How wonderful.
      roy.joy: Well. They got Polokov. And Garland. And this afternoon, Luba.
      pris.grief: Luba?
      roy.joke: I told her. Singing in public. I told all of them.
      irmgard.tense: That leaves the three of us.`);
    g.learn('baty');
    await g.think('[doubt] The worse the news gets, the happier Mister Baty sounds.');
    await g.topics([
      { t: '"Is it smart, all hiding in one place?"', run: () => g.talk(`isidore.nervous: Is it w-wise, all of you in one spot?
        irmgard.flat: Splitting up didn't save the others.`) },
      { t: 'Ask who is hunting them.', run: () => g.say('irmgard', '[disgust] Some new hunter. He has our names, but not where we are.') },
      { t: 'Stay quiet and listen.', end: true },
    ]);
    await g.talk(`
      roy.stern: Pris moves in with him. We'll wire an alarm between the floors.
      pris.disgust: Live with a chickenhead?
      irmgard.stern: Don't call him that, Pris. Think what he could call you.`);
    await g.say('isidore', '[nervous] I th-think Mister Baty must be your leader. You ought to do what he says.');
    await g.say('roy', 'I\'ll get my tools.');
    await g.act('roy', 'xray');
    await g.narrate('[shock] For an instant Isidore saw not a man but a frame of metal, circuits and relays. Then it was Roy Baty again.');
    await g.exit('roy');
    await g.talk(`irmgard.warm: Thank you, Mister Isidore. You're the first friend we've found on Earth.
      pris.tired: Fine, J. R. I'll come upstairs.`);

    await g.scene('squat', { cast: { pris: 'a' }, music: 'lonely', tv: false });
    await g.talk(`pris.flat: I like it here.
      isidore.doubt: You don't look like you like it.
      pris.wry: Do you really believe in bounty hunters? Roy and I are mad. We escaped from a hospital back East.`);
    const a = await g.choose([{ t: '"I knew it couldn\'t be true."', v: 1 }, { t: '"You\'re lying to me again."', v: 2, need: ['eye', 3] }]);
    if (a === 1) await g.say('isidore', '[joy] Oh, what a relief. The government doesn\'t kill anybody.');
    else await g.say('isidore', '[sad] You keep changing your story. Like with your name.');
    await g.talk(`pris.cold: But if you're not human, everything is different.
      isidore.stern: Even animals are protected. Even spiders.`);
    await g.fx('door'); await g.enter('roy', 'b');
    await g.say('roy', '[smug] Insects especially. Very sacred.');
    await g.explore({ goal: 'Help Roy install the alarm', spots: [
      lore(g, 'picture', 'Behind the picture', null, 'Roy hung a small listening device on the nail and set the picture back over it.', { req: true }),
      { at: 'floor', t: 'Under the carpet', req: true, run: async () => {
        await g.talk(`roy.stern: These wires sense any thinking mind that isn't one of us four. Then a Penfield unit floods the intruder with panic.
          isidore.nervous: Won't that hit me too?
          roy.cold: So you both run. It still buys us time.`);
        g.learn('alarm');
      } },
    ] });
    await g.talk(`pris.doubt: Isidore won't set it off? Being... what he is.
      roy: I've allowed for him. It takes one more human. [tense] One more person.`);
    await g.fx('reveal');
    await g.say('isidore', '[awe] You\'re androids.');
    await g.narrate('He found that it made no difference to him at all.');
    const b = await g.choose([{ t: '"It doesn\'t matter to me."', v: 1, emp: 1 }, { t: '"I wish I were as smart as you."', v: 2 }, { t: '"What did you do on Mars?"', v: 3 }]);
    if (b === 3) await g.talk(`isidore.nervous: What happened on Mars? How'd you get away?
      roy.cold: What we had to.`);
    await g.talk(`isidore.warm: They don't treat me so well either. I can't emigrate. You can't come here. We're sort of alike.
      roy.wry: You wouldn't like Mars. You're missing nothing.`);
    if (b === 2) await g.say('isidore', '[awe] If I had brains like yours I\'d pass any test. I could learn so much from you.');
    await g.enter('irmgard', 'd');
    await g.talk(`irmgard.warm: You could earn a great deal turning us in. You know that? And still you won't.
      pris.smug: A credit to your species.
      roy.joke: Imagine. We expected a world of enemies.
      pris.stern: Let's vote on it. The way we did on the ship.`);
  },
};

export const ch15 = {
  title: 'The Goat', who: 'deckard', music: 'home',
  blurb: 'A vote upstairs, a reckless purchase, and a word with Mercer.',
  async run(g) {
    await g.scene('squat', { cast: { pris: 'a', irmgard: 'd', roy: 'b', isidore: { at: 'c', expr: 'nervous' } }, music: 'tense', tv: false, place: 'Meanwhile, in the suburbs' });
    await g.talk(`
      irmgard.stern: I vote we stay.
      roy.cold: I vote we kill Mister Isidore and hide elsewhere.
      pris.hushed: I vote we stay. [stern] Hiding among humans is what killed the others.
      irmgard.angry: What kills us is our own damn cleverness, Roy! You're doing it right now!
      roy.tired: I'm tired. It was a long trip. And not much time here, it turns out.
      isidore.joy: I'll help make your stay real pleasant.`);
    if (g.has('protect')) await g.say('pris', '[hushed] He said he would protect me. Nobody ever said that before.');
    g.learn('vote');

    await g.scene('street2', { cast: { dealer: 'a' }, props: { goat: { id: 'goat', at: 'shopgoat', scale: 1.15, graze: false }, bun: { id: 'rabbit', at: 'shop2', scale: 1.4 } }, music: 'city', place: 'Animal Row, after hours' });
    await g.narrate('That evening Rick Deckard carried three thousand dollars in bounty money back to Animal Row, hoping the sight of living things would lift the weight on him.');
    if (g.has('realname')) await g.say('dealer', '[joy] Mister Deckard! Back about the ostrich?');
    await g.talk(`dealer.warm: See anything you fancy, sir?
      deckard.tired: Plenty. How much for the rabbits?
      dealer.smug: Rabbits? Everybody has a rabbit. You, sir, strike me as a goat man.`);
    await g.shot({ on: 'goat', kind: 'close', size: 2.0, ay: 0.15 }); await g.act('goat', 'look', 'cam');
    await g.talk(`dealer.joy: A black Nubian doe. She'll eat anything, even contaminated feed. Teach her to butt, and no thief comes near.
      deckard.wry: Unless the thief drops out of a hovercar.`, { hold: true });
    if (g.s.cash < 3000) g.cash(3000 - g.s.cash, 'Department advance');
    const deal = await g.haggle({ title: 'Black Nubian goat', who: 'dealer', ask: 3000, floor: 2600, must: true,
      open: '[smug] Three thousand down, and she is yours tonight.', low: '[shock] Sir! For a Nubian? You wound me.', mid: '[doubt] Well. For a serious owner, perhaps a little less.', last: '[stern] That is the manager\'s absolute limit.' });
    g.cash(-(deal.deal ? deal.price : 3000), 'Down payment'); g.give('goat'); g.learn('goat');
    await g.think('[awe] I own an animal. A living one. [nervous] And a debt that could bury us.');

    await g.scene('roof_night', { cast: { iran: 'b', barbour: 'a' }, props: { ...pasture(g), judy: 'horse@horse' }, music: 'wonder', place: 'Home' });
    await g.talk(`
      iran.shock: You bought an animal. Without me?
      deckard.nervous: I wanted it to be a surprise. Something happened today, Iran. I had to.
      iran.awe: Oh my God. Is she real?`);
    await g.say('deckard', '[warm] She\'s real.', undefined, { shot: { on: 'my_goat', kind: 'mid', ay: 0.15 } });
    await g.talk(`
      iran.joy: My life is love and pleasure. Remember that old song? Thank you, Rick.`);
    await g.say('barbour', '[joy] Fine looking goat, Deckards! Maybe we\'ll trade kids for my colt!');
    if (g.has('barbour_kind')) await g.say('barbour', '[warm] Told you your luck would turn.');
    await g.exit('barbour');
    await g.talk(`iran.joy: Now we can tell everyone the sheep was electric.
      deckard.nervous: No need for that.
      iran.warm: Come downstairs. We have to thank Mercer.`);
    const a = await g.choose([{ t: '"Let\'s stay up here with her a while."', v: 1 }, { t: 'Go down with Iran.', v: 2, emp: 1 }]);
    if (a === 1) await g.talk(`deckard.plead: Let's just sit with her. We could call her Euphemia.
      iran.stern: Keeping this joy to ourselves would be wrong. Come on.`);

    await g.scene('home_night', { cast: { iran: 'a' }, music: 'home', tv: false });
    await g.talk(`deckard.grave: Iran, listen. Today I met a hunter who enjoys it. And I found out I've started to feel for them. For the andys.
      iran.doubt: Your job, though. What are the payments on that goat?
      deckard.nervous: Here. The contract's in my pocket.
      iran.shock: That much? [sad] Because you were depressed.
      deckard.tired: I could transfer. Animal theft. Something.`);
    await g.call('bryant');
    await g.talk(`bryant.stern: We've traced two of the last three. Conapt building three nine six seven C. Go tonight.
      deckard.tired: Three in one day is enough, Harry. I need rest.
      bryant.cold: By tomorrow they'll be gone. I'll come admire your goat when it's done.`);
    const b = await g.choose([{ t: '"If I get them, I\'m buying a sheep."', v: 1 }, { t: 'Hang up without a word.', v: 2 }]);
    if (b === 1) await g.talk(`deckard.wry: If I get them I'm buying a sheep.
      bryant.doubt: You have a sheep.
      deckard.flat: It's electric.`);
    await g.hangup();
    await g.act('iran', 'place', { at: 'c', expr: 'calm' }); await g.act('iran', 'close');
    await g.narrate('Iran knelt at the empathy box, lost to him. On an impulse he had not felt in weeks, Rick lifted her hands away and took the handles himself.');
    await g.fx('fusion');
    await g.scene('hill', { props: { mercer: 'mercer@a' }, music: 'mercer' });
    await g.say('deckard', '[awe] Mercer?');
    await mercer(g, '[sad] I am your friend. But you must go on as though I did not exist.');
    await g.say('deckard', '[plead] I don\'t understand. I need help.');
    await mercer(g, '[grave] How can I save you, when I cannot save myself? There is no salvation.');
    await g.say('deckard', '[angry] Then what is this for? What are you for?');
    await mercer(g, '[warm] To show you that you are not alone. Go and do your task, even knowing it is wrong.');
    await g.say('deckard', '[angry] Why should I? I\'ll quit.');
    await mercer(g, '[grave] Wherever you go, you will be required to do wrong. It is the condition of living, to betray your own nature.');
    g.learn('mercer_wrong');
    await g.fx('rock'); await g.fx('shake', 0.6);
    await g.scene('home_night', { cast: { iran: 'a' }, music: 'lonely', tv: false });
    await g.talk(`iran.nervous: Your ear! Thank you for taking that stone for me.
      deckard.tired: He told me nothing. He's just an old man climbing a hill to die.
      iran.warm: Isn't that the revelation?`);

    await g.scene('car', { music: 'lonely' });
    await g.think('[fear] Three of them, together. I can\'t do it alone.');
    await g.call('rachael', { ring: false });
    await g.talk(`rachael.smug: Mister Deckard. You called after all.
      deckard.plead: Come down tonight. Three left.
      rachael.wry: You sound dreadful. Did you really think this through? Do you want my help, or an excuse to stop?`);
    const c = await g.choose([{ t: '"I need you to help me finish this."', v: 1 }, { t: '"Come down and talk me out of it."', v: 2, set: 'talk_out' }]);
    await g.say('deckard', c === 1 ? '[grave] I need your help to finish it. Meet me at the Saint Francis.' : '[tired] Then come down and talk me out of it. The Saint Francis.');
    if (g.has('rach_sorry')) await g.say('rachael', '[warm] You were decent to me this morning. I haven\'t forgotten.');
    await g.say('rachael', '[hushed] Don\'t do anything until I arrive.');
    await g.hangup();
  },
};

export const ch16 = {
  title: 'The St. Francis', who: 'deckard', music: 'probe',
  blurb: 'Rachael reads the last dossier and sees her own face.',
  async run(g) {
    await g.scene('hotel', { music: 'probe', tv: false, place: 'St. Francis Hotel' });
    await g.explore({ goal: 'Study the last dossiers', spots: [
      { at: 'files', t: 'Roy Baty\'s dossier', req: true, run: async () => {
        await g.doc('Baty, Roy', 'Posed as a pharmacist on Mars. Authoritarian manner.\nExperimented with mind-altering drugs, attempting to induce a group experience resembling Mercerism.\nProposed and led the escape. Several colonists killed.', { kicker: 'Holden\'s notes' });
        await g.think('[doubt] He tried to force his way into fusion. When that failed, he killed his way to Earth. [sad] Do androids dream? Apparently they do.');
        g.learn('baty'); g.note('c_bty');
      } },
      { at: 'tv', t: 'Television', run: async () => { await g.fx('tv', 1); await g.say('buster', '[joy] Stay tuned, folks! The exposé of the century, coming at you any minute now!'); await g.fx('tv', 0); } },
      lore(g, 'window', 'Union Square', null, 'Below, a few lights. Somewhere past them, three more.', { size: 6 }),
    ] });
    await g.fx('door'); await g.enter('rachael', 'a');
    await g.talk(`rachael.joke: What a flight. Under an hour. I brought bourbon. The genuine pre-war article.
      deckard.stern: The worst of the eight is still out there. Read this.`);
    await g.fx('paper');
    await g.act('rachael', 'emote', 'shock');
    await g.act('rachael', 'walk', 'b');
    await g.say('rachael', '[nervous] Open the bottle, would you?');
    await g.explore({ goal: 'Find out what shook her', need: 1, done: 'Confront Rachael', spots: [
      { at: 'drinks', t: 'Pour two glasses', run: async () => { await g.fx('glass'); await g.think('[tired] Real bourbon. I\'d forgotten it had a taste.'); } },
      lore(g, 'files', 'Pris Stratton\'s dossier', 'twins', '~ [shock] Same height. Same colouring. Same face. Pris Stratton is Rachael\'s double.'),
      { at: 'd', t: 'Rachael\'s bag', run: async () => { await g.narrate('Her bag sagged open on the chair. Inside, among the clutter, something metal caught the light.'); const c = await g.choose([{ t: 'Look inside.', v: 1, emp: -1 }, { t: 'Leave it be.', v: 2, emp: 1 }]); if (c === 1) { g.note('c_oyster'); await g.think('[doubt] A little sphere with a stem. And a laser tube.'); } else await g.think('[warm] Whatever it is, she can show me herself.'); } },
    ] });
    await g.act('rachael', 'place', 'c');
    await g.talk(`rachael.fear: That last one. Pris Stratton. She's the same type as I am.
      rachael.grief: In the confusion you might retire me instead. And she could fly home and live my life.
      deckard: Is that empathy?
      rachael.sad: Identification. There goes me. [angry] We're stamped out like bottle caps.`);
    g.learn('twins');
    const r = await g.interview('rachael3', { desk: 0 });
    g.set(r.verdict === 'human' ? 'trust_rach' : 'doubt_rach');
    await g.talk(`rachael.wry: Do you know why the Association sent me? To watch what gives us away. Then they fix it, and build the Nexus seven.
      deckard.cold: And one day nothing will tell the difference.
      rachael.wry: One day. [tired] I'm exhausted, Rick. Forget the three of them.`);
    if (g.has('talk_out')) await g.say('deckard', '[tired] I asked you here to talk me out of it. So far you\'re doing fine.');
    if (g.has('rach_asked')) await g.say('deckard', '[doubt] This morning you called it a debt. Is this how you pay it?');
    await g.think('[fear] Baty. It all comes back to Baty. I\'m afraid of him, and I can\'t walk out of here alone.');
    await g.say('rachael', 'In my bag. The thing like an oyster.');
    await g.say('rachael', '[stern] Press the stem and an android freezes for a few seconds. Long enough.');
    g.learn('catalepsy');
    await g.narrate('[hushed] She pressed the cold little sphere into his hand.');
    await g.say('rachael', '[sad] We aren\'t born. We don\'t grow up. We wear out, like ants.');
    const a = await g.choose([
      { t: '"Come with me. Watch my back, and I\'ll keep you out of the report."', v: 1, set: 'pact' },
      { t: '"Tell me how they\'ll defend the building."', v: 2, need: ['eye', 4], set: 'intel' },
      { t: '"You\'re more alive than you think."', v: 3, emp: 1, set: 'pact' },
    ], 'An alliance, of a kind.');
    if (a === 1) await g.talk(`deckard.stern: Here's the deal. You come as far as the building. Your name stays out of my report.
      rachael.smug: A bargain with a bounty hunter. My uncle would be appalled. [stern] Agreed.`);
    if (a === 2) await g.talk(`deckard.stern: Then earn your seat. How will they hold that building?
      rachael.cold: One of them waits below, on the stairs, wearing a friendly face. It will be Pris. It always would be.`);
    if (a === 3) await g.talk(`deckard.warm: Ants don't grieve over their doubles.
      rachael.hushed: Don't. [warm] All right. I'll ride with you.`);
    await g.say('rachael', '[grave] And if it comes to it, I will deal with Pris Stratton myself.');
  },
};

export const ch17 = {
  title: 'Four Years', who: 'deckard', music: 'lonely',
  blurb: 'On the flight south, Rachael reveals what the evening was for.',
  async run(g) {
    await g.scene('hotel', { cast: { rachael: 'c' }, music: 'lonely', tv: false, grade: { exp: 0.85 } });
    await g.narrate('They ordered coffee from room service, a luxury neither mentioned, and for a while said nothing.');
    await g.talk(`rachael: Do you know how long something like me lasts? I've been alive two years.
      deckard.sad: About two more.
      rachael.flat: They never solved cell replacement. So it goes.
      deckard.sad: I'm sorry.`);
    g.learn('lifespan');
    await g.fly({ title: 'Toward the southern suburbs', time: 'night', gates: 8, seed: 17, police: true, music: 'lonely', chatter: ['[tired] My goat\'s probably asleep by now.'] });
    await g.scene('car', { cast: { rachael: 'a' }, music: 'lonely' });
    await g.talk(`rachael.warm: It's a nice night.
      deckard.tired: After tonight I'm done. No more hunting.
      rachael.cold: No. You won't be able to hunt any more. So don't look so sad.
      rachael.wry: One evening with one of us, and you start seeing people where you used to see machines.`);
    await g.fx('sting'); await g.fx('music', 'dread');
    await g.talk(`rachael.smug: No bounty hunter ever has, after an evening with me. Except one. Phil Resch.
      deckard.shock: How many?
      rachael.flat: Nine, I think. Counting you.`);
    g.learn('nine');
    await g.topics([
      { t: '"You knew them all."', aloud: 'grave', run: () => g.say('rachael', '[sad] Luba and I were close friends for nearly two years. And you killed her.') },
      { t: '"This was the plan from the start."', aloud: 'cold', run: () => g.say('rachael', 'We tried to stop you this morning. Then I had to wait until you broke.') },
      { t: '"Why does it work?"', aloud: 'doubt', run: () => g.say('rachael', '[wry] The Association doesn\'t fully understand why. Our limitation, I suppose.') },
      { t: 'Bring the car down.', end: true, after: 1 },
    ]);
    await g.fx('engine'); await g.fx('shake', 0.4);
    await g.talk(`deckard.menace: I'm going to kill you. Then I'll go on alone.
      rachael.fear: I'm property! There's a fine! [plead] Please. Do it carefully. I won't fight.`);
    await g.narrate('[grave] And then, as he had seen so often, the fight drained out of her. She simply waited.');
    await g.say('deckard', '[angry] I can\'t stand the way you people give up!');
    const a = await g.choose([{ t: 'Lower the laser.', v: 1, emp: 1 }, { t: 'Hold it on her a moment longer.', v: 2, emp: -1 }]);
    if (a === 2) await g.think('[cold] If I can do this, I can do the rest. [tired] If.');
    if (g.has('pact')) await g.say('deckard', '[sad] We had a bargain, you and I.');
    await g.say('deckard', '[tired] I\'m not going to kill you. Go back to Seattle.');
    await g.talk(`rachael.smug: You see? Just like the others. Go home to your goat, Rick.
      rachael.joke: You love that goat more than your wife, I expect.`);
    await g.fx('switch');
    await g.say('buster', '[joy] ...the most important announcement in the history of broadcasting, friends, only moments away!');
    await g.say('rachael', '[stern] Leave it on. I want to hear this.');
    await g.narrate('[hushed] In the dark beside him, the ember of her cigarette glowed, steady and triumphant.');
  },
};

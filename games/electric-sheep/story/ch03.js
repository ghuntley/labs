// Chapters 3–5
import { lore, clue } from './kit.js';

export const ch3 = {
  title: 'Animal Row', who: 'deckard', music: 'city',
  blurb: 'An ostrich beyond any price, and the department\'s best hunter in hospital.',
  async run(g) {
    await g.fly({ title: 'To work, by way of Animal Row', time: 'day', gates: 8, seed: 3, police: true, chatter: ['[wry] Fifteen minutes late already. Five more won\'t kill anyone.'] });
    await g.scene('street', { props: { bird: { id: 'ostrich', at: 'ostrich', scale: 0.9 }, goat: { id: 'goat', at: 'shopgoat', scale: 1.1, graze: false }, pony: 'donkey@shop2' }, music: 'city', place: 'Animal Row, Sutter Street' });
    await g.narrate('[wry] Like half the city, Rick Deckard stopped on his way to work to loiter outside the pet shops.');
    await g.explore({ goal: 'Window-shop on Animal Row', done: 'Go to work', spots: [
      lore(g, 'bird', 'Ostrich', 'ostrich', ['[awe] In a heated plastic cage stood an ostrich, fresh from a zoo in Cleveland. The only one on the West Coast.', '~ [awe] Look at the neck on that thing. Look at it looking back.'], { req: true, size: 3.4 }),
      { at: 'price', t: 'Price tag', req: true, run: async () => {
        await g.doc('Ostrich, male', 'Young. Sound. Mint condition.\nFrom the Cleveland Zoological Park.\n\n$30,000\nTerms available.', { kicker: 'Happy Dog Pet Shop' });
        await g.think('[joke] Thirty thousand. Thirty andys. I could retire the whole planet Mars and still owe interest.');
      } },
      lore(g, 'goat', 'Black goat', null, '~ A Nubian goat. Handsome animal. I never gave goats much thought.'),
      lore(g, 'poster', 'Emigration poster', 'emigrate', 'The poster promised sunshine, acreage and a servant of your own design. Somebody had scratched out the servant\'s face.'),
    ] });

    await g.scene('office', { cast: { bryant: 'b' }, music: 'tense', place: 'Hall of Justice, Lombard Street' });
    await g.talk(`
      bryant.stern: Deckard. Dave Holden's office, nine thirty.
      deckard.doubt: What's going on, Harry?
      bryant.grave: Holden's in Mount Zion with a laser burn through his spine. He'll be a month at least.
      deckard.shock: Dave? He was fine yesterday.`);
    await g.exit('bryant');
    await g.enter('marsten', 'c');
    await g.talk(`
      marsten.nervous: Mister Deckard, did you hear? They shot Mister Holden!
      marsten.tense: It must be one of those new brain units from the Rosen people. The Nexus six. Two trillion constituents.`);
    g.learn('holden');
    await g.topics([
      { t: 'What else have you heard?', run: async () => { await g.talk(`marsten.hushed: Mister Bryant called the Soviet police at nine sharp. He wants the Nexus six pulled off the market.
        deckard.tired: They said the same about the old T fourteen. Then the Pavlov Institute came up with the empathy test.`); g.learn('t14'); g.learn('wpo'); } },
      { t: 'Is there anything on my desk?', run: () => g.say('marsten', 'One detainee from last night\'s sweep. A Mister Kessler. He needs screening before ten.') },
      { t: 'Thank you, Miss Marsten.', end: true },
    ], 'Ann Marsten hovers by the door.');
    await g.exit('marsten');
    await g.explore({ goal: 'Prepare for the day', done: 'Screen the detainee', spots: [
      { at: 'specs', t: 'Nexus-6 specifications', req: true, run: async () => {
        await g.doc('Nexus-6 brain unit', 'Rosen Association. Released August 1991.\nSelection within a field of two trillion constituents.\nAny of fourteen basic reaction postures in 0.45 seconds.\n\nNo intelligence test yet devised will trap such a unit.', { kicker: 'Manufacturer\'s sheet' });
        await g.think('[grave] Smarter than plenty of humans. But no android ever built can make sense of fusion. Empathy is the one thing they can\'t buy.');
        g.learn('nexus');
      } },
      lore(g, 'board', 'Case board', 'empathy', ['~ [grave] You shall kill only the killers. That\'s Mercer\'s rule. An escaped andy that murdered its owner. That\'s a killer if anything is.', '~ [doubt] I like thinking of them that way. It makes the work go down easier.']),
      clue(g, 'notes', 'Detainee file', 'c_pass', '~ Kessler, Anton. Dockworker. His pass ran out in November. Sloppy, or forged.'),
      lore(g, 'map', 'Wall map', 'wedge', 'Pins marked last night\'s flying wedge checkpoints. Officially they looked for unregistered specials.'),
      { at: 'phone', t: 'Vidphone', run: async () => {
        const c = await g.choose([{ t: 'Call the Happy Dog about the ostrich.', v: 1 }, { t: 'Call Dr. McRae about an electric one.', v: 2 }, { t: 'Both. Discreetly.', v: 3 }], 'There is time before nine thirty.');
        if (c !== 2) {
          await g.call('dealer', { name: 'Happy Dog Pet Shop', ring: false });
          await g.talk(`dealer.joy: Happy Dog Pet Shop! What can I do for you?
            deckard.nervous: That ostrich in your window. Knock off two thousand and I'll pay cash.
            dealer.smug: Sir, we're already a thousand under book. Check your Sidney's. May I have your name?`);
          const n = await g.choose([{ t: '"Frank Merriwell."', v: 1 }, { t: 'Give your real name.', v: 2, set: 'realname' }]);
          await g.say('deckard', n === 1 ? '[wry] Frank Merriwell.' : 'Rick Deckard.');
          await g.hangup();
        }
        if (c !== 1) {
          await g.call('mcrae', { ring: false });
          await g.talk(`mcrae.warm: Doctor McRae speaking.
            deckard.hushed: Deckard. What would an electric ostrich run me?
            mcrae.warm: Under eight hundred, I'd say. We'd build it to order.
            deckard.tired: I'll call you back.`);
          await g.hangup();
        }
      } },
    ] });
    await g.enter('kessler', 'a');
    await g.say('deckard', 'Routine screening, Mister Kessler. A few questions and you\'re on your way.');
    await g.fx('hint', 'Spend your aptitude points in the case file (Tab) before an interview.');
    const r = await g.interview('kessler', { tutorial: true });
    if (r.right) await g.talk(`deckard.warm: You're clear. Get that pass renewed.
      kessler.tired: About time.`);
    else await g.talk(`deckard.stern: I'm holding you for a second screening.
      kessler.angry: You've got to be kidding me!`);
    await g.exit('kessler');
    await g.think('[doubt] With Dave out, his whole list comes to me. I ought to feel pleased. So why don\'t I?');
  },
};

export const ch4 = {
  title: 'The Rosen Association', who: 'deckard', music: 'wonder',
  blurb: 'Six androids remain. First, prove the test still works.',
  async run(g) {
    await g.scene('office', { cast: { bryant: 'a' }, music: 'tense', place: 'Inspector Bryant\'s office' });
    await g.talk(`
      deckard: How many andys, and how far did Dave get?
      bryant.grave: Eight came in together. Dave retired two. Six left, all in Northern California.
      deckard.stern: My desk is clear. I'll take them.
      bryant.doubt: Dave swore by the Voigt-Kampff scale. Nobody knows if it holds up against the Nexus six.`);
    g.learn('eight');
    await g.topics([
      { t: 'Who shot Dave?', run: async () => { await g.talk(`bryant.grave: Calls itself Max Polokov. It fired in the middle of the test.
        deckard.cold: Then Dave was right about that one.`); g.learn('polokov'); } },
      { t: 'Why are you hesitating?', run: async () => {
        await g.talk(`bryant.grave: A memo out of Leningrad. Their psychiatrists think some humans, the ones with flattened affect, would fail your test.
          bryant.cold: You'd call them androids. You'd be wrong. And they'd be dead.
          deckard.doubt: People like that are in institutions. It's a million to one.
          bryant.stern: It could happen.`);
        g.learn('leningrad'); } },
      { t: 'What do you want me to do?', end: true, after: 1 },
    ]);
    g.learn('polokov'); g.learn('vk');
    await g.talk(`
      bryant.stern: Fly to Seattle. Make the Rosens give you a sample of the new units, with some humans mixed in. You won't know which is which.
      deckard: Can I take Dave's notes?
      bryant.cold: After Seattle.`);
    await g.fly({ title: 'North to Seattle', time: 'day', gates: 10, seed: 4, police: true, chatter: ['[tense] First time as senior hunter. Harry made sure I felt it.', '[tense] If a human fails up there, the whole department is finished.'] });

    await g.scene('menagerie', { cast: { rachael: 'a', g1: 'guard@b', g2: { who: 'guard', at: 'c' } }, props: { bill: { id: 'raccoon', at: 'raccoon', scale: 1.2 }, fox: { id: 'fox', at: 'pen2', scale: 1.2 }, owl: 'owl@owl', doe: { id: 'rabbit', at: 'pen3', scale: 1.4 } }, music: 'wonder', place: 'The Rosen Association, Seattle' });
    await g.talk(`
      rachael.cold: Rachael Rosen. You must be Mister Deckard.
      deckard.wry: This wasn't my idea.
      rachael.cold: Your department thinks our product is a public menace. Is it true you're a bounty hunter?`);
    const a = await g.choose([
      { t: '"A machine can turn from a benefit to a hazard. Then it\'s my problem."', v: 1 },
      { t: '"Somebody has to do it."', v: 2 },
      { t: '"I\'d rather we both got what we want today."', v: 3, need: ['heart', 2], set: 'rach_soft' },
    ]);
    if (a === 1) await g.talk(`deckard.stern: Any machine can flip from benefit to hazard. The hazard is where I come in.
      rachael.smug: How restful, to see them as machines.`);
    if (a === 2) await g.talk(`deckard.tired: Somebody has to.
      rachael.cold: That is what everybody says.`);
    if (a === 3) await g.talk(`deckard.warm: I'd like us both to walk away satisfied today.
      rachael.wry: A diplomat with a laser tube. How unusual.`);
    await g.shot('wide');
    await g.narrate('[awe] Then he saw the animals, and forgot what he had come to say.');
    g.learn('rosen');
    await g.explore({ goal: 'See the Rosen menagerie', spots: [
      lore(g, 'bill', 'Raccoon', 'bill', ['~ [awe] A raccoon. I\'ve only ever seen one on film.'], { req: true, then: () => g.say('rachael', '[smug] That\'s Bill. We got him from a subsidiary.') }),
      { at: 'owl', t: 'Owl', req: true, run: async () => {
        await g.talk(`rachael.smug: Come and look at the owl.
          ~ [shock] There are no owls. Sidney's lists them as extinct. Page after page, that one little letter.
          deckard.doubt: It's artificial.
          rachael.smug: We don't buy through Sidney's. Our naturalists work the Canadian forests.`);
        g.learn('scrappy');
        const c = await g.choose([{ t: '"What would you take for it?"', v: 1 }, { t: 'Watch it in silence.', v: 2, emp: 1 }, { t: 'Study how it breathes.', v: 3, need: ['eye', 2] }]);
        if (c === 1) await g.talk(`deckard.nervous: If you sold it, what would you want down?
          rachael.smug: You couldn't afford it. What do you keep at home?
          deckard.wry: A sheep.
          rachael.cold: Then you should be content.`);
        if (c === 2) await g.think('[sad] When I was a boy the owls fell out of the sky. Every morning the papers ran another obituary for another species.');
        if (c === 3) { g.set('owl_eye'); await g.think('[doubt] Its chest rises and falls like a sigh. Beautiful work. Or beautiful nature. I honestly can\'t tell.'); }
        await g.say('rachael', 'We hope to find a mate for Scrappy. It would be a shame to waste it.');
        g.set('heard_it');
      } },
      lore(g, 'g1', 'Armed guard', null, '~ [tense] Company guards with machine pistols, watching a man who arrived in a police car.'),
      lore(g, 'fox', 'Fox', null, 'A red fox watched from the next pen, one of the species the papers had buried years ago.'),
      { at: 'lift', t: 'Go down to the test', exit: true },
    ] });
    await g.talk(`
      deckard.doubt: What exactly do you hold against me?
      rachael.angry: One small-time policeman gets to decide whether we scrap our entire output.
      deckard: How much of your output is Nexus six?
      rachael.cold: All of it.`);
  },
};

export const ch5 = {
  title: 'The Test', who: 'deckard', music: 'probe',
  blurb: 'Rachael Rosen sits for the Voigt-Kampff, and the Rosens make an offer.',
  after: 'Whatever the Rosens intended, the scale survived Seattle.',
  async run(g) {
    await g.scene('rosen', { cast: { rachael: 'c', eldon: 'b' }, music: 'probe', place: 'Rosen Association, executive floor' });
    await g.talk(`
      eldon.nervous: Eldon Rosen. You understand we manufacture nothing here on Earth. I can't simply ring up production for an assortment.
      ~ [smug] They're afraid of me. Both of them.`);
    await g.explore({ goal: 'Look over the room', need: 1, done: 'Set up the apparatus', spots: [
      clue(g, 'sidney', 'Sidney\'s supplement', 'c_feb', ['~ [angry] The February supplement. It isn\'t out for three more days.'], { codex: 'february', then: async () => {
        const c = await g.choose([{ t: 'Confiscate it.', v: 1 }, { t: 'Leave it and remember.', v: 2 }]);
        if (c === 1) await g.talk(`deckard.stern: Nobody gets price news in advance. I'm taking this.
          eldon.tired: Officer, please.
          deckard.cold: I'm not a peace officer. I'm a bounty hunter.`);
      } }),
      lore(g, 'camera', 'Ceiling camera', null, '~ [tense] A lens in the ceiling. Everything I do here goes on record.'),
      lore(g, 'window', 'Window', null, 'Below the glass, Seattle lay under the same grey film as every other city.', { size: 6 }),
    ] });
    await g.act('rachael', 'place', 'a');
    await g.talk(`
      deckard: This disc reads the capillaries in the cheek. The blush. This beam follows the eye muscles. Neither can be faked at will.
      rachael.cold: Give me the test.
      deckard.shock: You?
      eldon.grave: She is your first subject. She may be an android. We hope you can tell us.`);
    g.learn('vk');
    const flags = []; if (g.has('heard_it')) flags.push('c_it'); if (g.has('c_feb')) flags.push('c_feb');
    const r = await g.interview('rachael', { mods: { flags }, coach: true, heat: g.has('rach_soft') ? -0.1 : 0 });
    if (r.verdict === 'android') {
      g.set('called_rach');
      await g.talk(`deckard.stern: You're an android. That's the finding.
        eldon.angry: She is not an android!
        deckard.doubt: I don't believe that.
        rachael.angry: Why would we lie? If anything we'd lie the other way.`);
    } else {
      await g.talk(`deckard: She's human.
        eldon.smug: How reassuring. Though I confess your charts looked rather less certain than you do.
        ~ [nervous] Those late responses. I talked myself out of them.`);
      await g.say('deckard', '[tense] Let me amend that. On review, the profile reads as android.');
      await g.say('eldon', '[angry] Amend it? She is my niece!');
    }
    await g.talk(`
      eldon.grave: Rachael was born aboard Salander Three. Fourteen years on a starship, learning about Earth from tapes and nine adult crew.
      rachael.angry: In one of your dragnets I'd be dead. That's why I never leave this building.`);
    g.learn('salander'); g.learn('wedge');
    await g.act('rachael', 'place', 'c');
    await g.talk(`
      eldon.cold: Your test failed before the Nexus six ever shipped. How many real people have you retired, Mister Deckard?
      ~ [angry] They set me up. They handed me their ringer first, and I walked right in.
      rachael.smug: We have you. I think you see that.`);
    await g.shot({ on: 'camera', size: 1.2 }); await g.fx('sting');
    await g.say('rachael', '[hushed] How would you like to own an owl?');
    await g.topics([
      { t: '"Nobody owns an owl."', aloud: 'doubt', run: () => g.say('eldon', '[stern] Tell him he can have it.') },
      { t: 'Hear the terms.', run: () => g.talk(`rachael.cold: Any offspring belong to us. And when you die, the owl comes back to the Association.
        deckard.wry: That sounds like an invitation to come and collect early.`) },
      { t: '"You\'re bribing me."', aloud: 'cold', run: () => g.say('rachael', '[smug] Without a working test you can\'t earn another bounty. We\'re offering you a way to keep working.') },
      { t: 'Ask for time alone.', end: true, after: 1 },
    ], 'The offer hangs in the air.');
    g.learn('bribe');
    await g.say('eldon', 'Half an hour.');
    if (g.has('heard_it')) await g.think('[doubt] It. She keeps calling the owl "it".');
    else await g.think('[doubt] Something about the way she talked about that owl. As if it were stock.');
    const c = await g.choose([
      { t: '"Just a second. One more question."', v: 1 },
      { t: 'Reach for the pen. Then stop.', v: 2 },
      { t: 'Quote her own word back at her.', v: 3, need: ['eye', 3] },
    ]);
    if (c === 2) await g.think('[tense] My hand was on the pen. God help me, it was on the pen.');
    if (c === 3) await g.talk(`deckard.cold: You called Scrappy "it". People who love an animal say he, or she.
      rachael.nervous: A slip of the tongue.`);
    await g.say('deckard', '[stern] Sit down again, Miss Rosen. One more question.');
    await g.act('rachael', 'place', 'a');
    await g.interview('rachael2', { mods: { fixed: true } });
    await g.talk(`
      deckard.cold: Thank you. That's all.
      rachael.nervous: And the other nine subjects?
      deckard.stern: The scale works. I can extrapolate.
      deckard.hushed: Does she know?
      eldon.tired: No. We programmed her completely. I think toward the end she guessed.`);
    await g.act('rachael', 'emote', 'grief');
    await g.say('eldon', '[warm] Don\'t be afraid of him. You\'re Association property. Nothing will happen to you.');
    const d = await g.choose([{ t: '"He\'s right. I won\'t retire you."', v: 1 }, { t: '"I\'m sorry you found out this way."', v: 2, emp: 1, set: 'rach_sorry' }, { t: 'Say nothing to it.', v: 3, emp: -1 }]);
    if (d === 1) await g.say('deckard', 'He\'s right. I\'m not going to retire you.');
    if (d === 2) await g.talk(`deckard.sad: I'm sorry. Nobody should find out like this.
      rachael.hushed: Nobody. How carefully you chose that word.`);
    if (d === 3) await g.narrate('Rick packed the apparatus and did not look at her again.');
    g.learn('false_memory');
    await g.talk(`
      deckard: Is the owl genuine?
      eldon.flat: The owl is artificial. There are no owls.`);
    await g.fx('music', 'lonely');
    if (g.has('owl_eye')) await g.think('[wry] I watched that owl breathe for a full minute. They build them well.');
    await g.think('[grave] So that\'s a Nexus six. And I have six more of them waiting.');
  },
};

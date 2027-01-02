// Chapters 18–22
import { lore, pasture, mercer } from './kit.js';

export const ch18 = {
  title: 'The Spider', who: 'isidore', music: 'dread',
  blurb: 'Buster Friendly\'s exposé, a living spider, and the bottom of the tomb world.',
  async run(g) {
    await g.scene('stairwell', { music: 'home', props: { spider: { id: 'spider', at: 'step', scale: 3.5 } } });
    await g.think('[joy] They need me. For the first time in my whole life, somebody needs me.');
    await g.narrate('Hauling Pris\'s suitcases up the stairs, Isidore saw something small stir in the dust.');
    await g.search({ title: 'Something moved', targets: ['spider'], hint: 'Search the steps. Click or tap when you are close.', found: ['A spider. Alive.'] });
    await g.shot({ on: 'spider', kind: 'close', ay: 0.15 });
    await g.say('isidore', '[awe] A spider. A real, live spider.');
    g.learn('spider');
    await g.scene('squat', { cast: { pris: 'c', roy: 'b', irmgard: 'd' }, music: 'tense' });
    await g.say('buster', '[joy] Yes sir, folks, the moment is here! Buster Friendly, with the discovery of the age!');
    await g.say('isidore', '[joy] I found a spider.');
    await g.talk(`pris.awe: Let me see. All those legs. Why does it need so many, J. R.?
      isidore.nervous: That's just how spiders are. Eight legs.
      pris.cold: I don't think it needs all eight.
      irmgard.joke: Cut four off and see! Here, use my scissors.`);
    await g.fx('music', 'dread');
    await g.say('isidore', '[plead] Please. Don\'t hurt it.');
    await g.say('pris', '[doubt] Is it worth money?');
    await g.shot({ on: 'tv', size: 1.3 });
    await g.talk(`researcher.flat: Enlargements prove the sky behind Mercer is painted. Brush strokes are plainly visible.
      buster.smug: In other words, folks, Wilbur Mercer isn't suffering one bit!`);
    const tries = [];
    const attempt = async (opts) => { const v = await g.choose(opts.filter(o => !tries.includes(o.v)), 'Pris bends over the kitchen table.'); tries.push(v); return v; };
    const opts = [{ t: '"It\'s alive. It\'s sacred."', v: 1 }, { t: 'Reach for the scissors.', v: 2 }, { t: 'Appeal to Irmgard.', v: 3 }];
    const react = async v => {
      if (v === 1) await g.talk(`isidore.plead: It's alive. Don't you understand? It's sacred.
        pris.flat: It'll die anyway.`);
      if (v === 2) { await g.narrate('Pris moved the scissors out of reach without looking up.'); await g.say('roy', '[menace] Sit down, Iz.'); }
      if (v === 3) await g.talk(`isidore.plead: Missus Baty, make her stop.
        irmgard.doubt: Why? Oh, don't fuss. We'll pay you whatever the catalogue says.`);
    };
    await react(await attempt(opts));
    await g.talk(`researcher.flat: The figure is a bit player named Al Jarry. An elderly alcoholic from Indiana. The blood was ketchup.
      buster.joy: Mercerism, my friends, is a swindle!`);
    g.learn('expose');
    await react(await attempt(opts));
    await g.talk(`irmgard.angry: Don't you see? Empathy was their proof that humans can do something we can't!
      roy.smug: It's finished. The whole experience was a fraud.
      pris.hushed: Buster is one of us, J. R. We've waited months for this.`);
    g.learn('buster_andy');
    await g.narrate('[hushed] Isidore could not watch any longer. He pushed past Pris, gathered up what was left of the spider, and carried it to the sink.');
    await g.say('irmgard', '[nervous] Why won\'t he say anything?');
    await g.say('isidore', '[grief] Is the sky behind Mercer really painted?');
    await g.say('roy', '[cold] You saw the brush strokes.');
    await g.say('isidore', '[stern] Mercerism isn\'t finished.');
    await g.fx('grade', { warp: 1, sat: 0.2, vig: 1 }); await g.fx('rumble'); await g.fx('shake', 0.5);
    await g.narrate('[fear] The cup in his hand cracked. The cupboards split. The floor gave way beneath him, and the kipple came in at last.');
    await g.fx('black', 1);

    await g.scene('tomb', { props: { donkey: { id: 'donkey', at: 'donkey', still: 1 }, spider: { id: 'spider', at: 'floor', scale: 3 } }, music: 'dread', place: 'The tomb world' });
    await g.narrate('[hushed] Bones lay everywhere, dry as weeds. Nothing here changed. Nothing here even decayed any more.');
    g.learn('tombworld');
    await g.explore({ goal: 'Find a way up', spots: [
      lore(g, 'donkey', 'The donkey', null, ['A donkey stood motionless in the ash. As Isidore stepped toward it, a crow dropped out of the dark.', '~ [grief] Not again. It always takes so long down here.'], { req: true }),
      { at: 'spider', t: 'Something at your feet', req: true, run: async () => { await g.think('[awe] The spider. It\'s moving. The bones are coming back. Mercer must be close.'); } },
    ] });
    await g.say('isidore', '[plead] Mercer! Where are you?');
    await g.fx('prop', ['mercer', { id: 'mercer', at: 'a', ghost: 1 }]); await g.fx('fusion'); await g.fx('music', 'mercer');
    await g.act('mercer', 'fade', 0.15);
    await g.say('isidore', '[sad] Is the sky painted?');
    await mercer(g, '[warm] Yes.');
    await g.say('isidore', 'I can\'t see it.');
    await mercer(g, '[wry] You stand too near. You must be far away, as the androids are. They have the better perspective.');
    await g.topics([
      { t: '"Are you a fraud?"', aloud: 'sad', run: () => mercer(g, '[grave] I am a fraud. Their research was honest. From where they stand, I am an old actor named Al Jarry.') },
      { t: '"Even the drinking?"', aloud: 'doubt', run: () => mercer(g, '[wry] Even that. It troubles you because you are a good man. I judge no one. Not even myself.') },
      { t: '"Then why are we still here?"', aloud: 'plead', end: true, after: 1 },
    ]);
    await mercer(g, '[warm] They will struggle to understand why nothing has changed. I lifted you from the tomb, and I will keep lifting you until you tire of it.');
    await mercer(g, '[warm] But you must stop searching for me. I will never stop searching for you.');
    await mercer(g, '[hushed] Here. I believe this is yours.');
    await g.narrate('[awe] In the old man\'s open palm rested the spider, whole again.');
    g.learn('fraud');
    await g.fx('alarm'); await g.fx('flash', 0.3);
    await g.say('roy', '[angry] There\'s a bounty hunter in the building! Kill the lights! Get him off that box!', undefined, { fx: 'far' });
  },
};

export const ch19 = {
  title: 'Conapt 3967-C', who: 'deckard', music: 'tense',
  blurb: 'A man with a spider, a warning on the stairs, and the last three.',
  async run(g) {
    await g.scene('garden', { cast: { isidore: 'a' }, music: 'tense', place: 'Conapt building 3967-C' });
    await g.narrate('A thousand dead windows, and high up, one that had been lit a moment ago.');
    await g.talk(`deckard.stern: What are you doing out here?
      isidore.nervous: Letting a spider go.
      deckard.doubt: You could get a hundred dollars for that.
      isidore.sad: If I took it back up, she'd hurt it again.`);
    await g.say('deckard', '[cold] I\'m with the police. Are the three of them upstairs?');
    await g.say('isidore', '[plead] I\'m looking after them. Two are women. They\'re the last ones.');
    await g.topics([
      { t: '"Which floor? You\'d save me time."', run: () => g.talk(`deckard.tired: Just tell me the floor.
        isidore.stern: No.`) },
      { t: 'Threaten him with the law.', run: async () => { g.emp(-1); await g.talk(`deckard.angry: Under state law I can... [tired] Forget it.`); } },
      { t: 'Ask his name.', run: async () => { g.emp(1); g.set('isi_name'); await g.talk(`deckard.warm: What's your name?
        isidore.nervous: J. R. Isidore. I d-drive for the Van Ness Pet Hospital.`); } },
      { t: 'Leave him.', end: true, after: 1 },
    ]);
    await g.say('isidore', '[grave] If you kill them, you\'ll never fuse with Mercer again.');
    await g.say('deckard', '[tired] Good night.');

    await g.scene('hall', { music: 'dread', grade: { exp: 0.75 } });
    await g.search({ title: 'Detek sweep', targets: ['end'], hint: 'Sweep the detek for brain activity. Click or tap at the peak.', found: ['Faint. Somewhere above.'] });
    await g.scene('stairwell', { props: { mercer: { id: 'mercer', at: 'c', ghost: 0.3 } }, music: 'mercer' });
    await g.say('deckard', '[tense] Don\'t move or I\'ll retire you.');
    await mercer(g, '[warm] I am not an android. I am here for Mister Isidore\'s sake.');
    await g.say('deckard', '[doubt] Am I outside Mercerism now? For what I\'m about to do?');
    await mercer(g, '[grave] What you do must be done. One of them is behind you, below. The hardest of the three. [tense] Quickly, Mister Deckard!');
    await g.act('mercer', 'fade', 1); await g.fx('unprop', 'mercer');
    await g.enter('pris', { at: 'd', expr: 'warm' }); await g.fx('music', 'action');
    await g.say('deckard', '[shock] Rachael?');
    await g.say('pris', '[warm] For everything we\'ve meant to each other.', undefined, { name: 'Rachael?' });
    const a = await g.choose([
      { t: 'Remember Rachael\'s warning. Fire.', v: 1, if: g.has('intel') },
      { t: 'The same eyes. The wrong clothes.', v: 2, need: ['eye', 4] },
      { t: 'Hesitate.', v: 3 },
    ]);
    if (a === 3) { await g.act('pris', 'fire'); await g.think('[pain] Too slow. That isn\'t her.'); }
    await g.duel({ foe: 'pris', title: 'Pris Stratton', hits: 1, seed: 19, ease: a === 3 ? 1 : 1.4, windup: 0.9 });
    await g.act('pris', 'down'); g.retire('Pris Stratton');
    await g.think('[grave] The hard one. Mercer knew. I can do the rest.');

    await g.scene('hall', { music: 'tense', grade: { exp: 0.75 } });
    await g.shot({ on: 'door', size: 3 }); await g.fx('knock');
    await g.say('roy', '[tense] Who is it?');
    const b = await g.choose([{ t: '"It\'s Mister Isidore."', v: 1 }, { t: 'Force the door.', v: 2, need: ['hand', 5] }]);
    if (b === 1) await g.talk(`deckard.nervous: It's M-Mister Isidore. Let me in. I'm looking after you.
      irmgard.fear: We're not opening that door.
      deckard.nervous: I want to watch Buster on Pris's set. Please open the d-door.`);
    await g.fx('door');
    await g.scene('squat_dark', { cast: { irmgard: 'a', roy: 'd' }, music: 'action', tv: false });
    await g.talk(`irmgard.stern: You have to test us first.
      deckard.cold: Too late for that.`);
    await g.act('roy', 'fire');
    await g.say('deckard', '[stern] You fired on me. That settles the legalities.');
    await g.act('roy', 'walk', 'b'); await g.exit('roy');
    await g.talk(`irmgard.fear: Why didn't Pris stop you?
      deckard.cold: There is no Pris. Only Rachael Rosen, again and again.`);
    await g.act('irmgard', 'aim');
    await g.think('[tense] He slipped her the gun. He means to draw me in so she can shoot me in the back.');
    await g.say('deckard', '[sad] I\'m sorry, Mrs. Baty.');
    await g.duel({ foe: 'irmgard', title: 'Irmgard Baty', hits: 1, seed: 20, feints: 0.4 });
    await g.act('irmgard', 'down'); g.retire('Irmgard Baty');
    await g.enter('roy', { at: 'b', expr: 'grief' });
    await g.say('roy', '[grief] Irmgard! No!');
    await g.narrate('[grave] From the big man came a cry of anguish.');
    await g.say('deckard', '[sad] All right. You loved her.');
    const o = await g.choose([{ t: 'Press the stem of Rachael\'s device.', v: 1 }, { t: 'Trust your own hand.', v: 2 }]);
    if (o === 1) { await g.fx('swell'); await g.act('roy', 'still', 1); await g.think('[tense] A few seconds. That\'s all she promised.'); await g.act('roy', 'still', 0); }
    await g.duel({ foe: 'roy', title: 'Roy Baty', hits: o === 1 ? 2 : 3, seed: 21, feints: 0.35, windup: 1.0, ease: g.ease() * (o === 1 ? 1.3 : 1) });
    await g.act('roy', 'down'); g.retire('Roy Baty');
    await g.fx('music', 'lonely');
    await g.think('[tired] Six in one day. Nearly a record. It\'s over.');
    await g.enter('isidore', { at: 'a', expr: 'grief' });
    await g.talk(`deckard.tired: Better not look.
      isidore.grief: I saw her on the stairs. Pris.`);
    const c = await g.choose([{ t: '"Don\'t take it so hard."', v: 1 }, { t: '"I\'m sorry. I know they were your friends."', v: 2, emp: 1, set: 'isi_sorry' }]);
    await g.say('deckard', c === 1 ? '[tired] Don\'t take it so hard. Where\'s your phone?' : '[sad] I\'m sorry. I know what they were to you.');
    await g.narrate('Isidore said nothing at all.');
  },
};

export const ch20 = {
  title: 'No Stars', who: 'deckard', music: 'lonely',
  blurb: 'The job is done. Something is waiting on the roof at home.',
  async run(g) {
    await g.scene('squat_dark', { cast: { isidore: 'a' }, music: 'lonely', tv: false });
    await g.call('bryant', { ring: false });
    await g.say('bryant', '[warm] Good work. Go get some rest. A crew will collect the bodies.');
    await g.hangup();
    if (!g.has('isi_sorry')) await g.say('deckard', '[angry] Androids are stupid. Roy Baty couldn\'t tell my voice from yours.');
    await g.talk(`isidore.grief: I'm l-leaving this building. Going to live in town, where there are people.
      deckard.warm: There's a vacancy in my building.
      isidore.cold: I don't want to live near you.`);
    await g.exit('isidore');
    await g.think('[grief] What a job. I\'m a scourge, like famine. Wherever I go, the curse follows.');
    await g.scene('roof_night', { cast: { iran: { at: 'b', expr: 'grief' } }, props: { ...pasture(g, { skip: ['goat'] }), judy: 'horse@horse' }, music: 'dread' });
    g.lose('goat');
    await g.talk(`deckard.tired: It's over. I was thinking Harry might reassign me...
      iran.grief: Rick. I'm so sorry. The goat is dead.`);
    await g.explore({ goal: 'See for yourself', spots: [
      lore(g, 'goat', 'Empty pen', null, 'The tether lay coiled on the turf. A few oats had spilled beside it.', { req: true, size: 3 }),
      lore(g, 'edge', 'The edge of the roof', null, '~ [hushed] Dragged all the way to the edge.', { req: true, size: 8 }),
    ] });
    await g.talk(`iran.grief: Someone came and dragged her out of the pen and pushed her off. A small woman with dark hair. She didn't care that we saw.
      deckard.cold: No. She wanted me to know.
      iran.sad: So needless.
      deckard.grave: Not needless. She had what she thought was a reason.`);
    g.learn('goatdead');
    const a = await g.choose([{ t: 'Hold Iran for a moment.', v: 1, emp: 1 }, { t: 'Turn back to the car.', v: 2 }]);
    if (a === 1) await g.say('iran', '[sad] I\'ve only been up here half an hour.');
    await g.talk(`iran.plead: Won't you come down? The strangest news was on. They say Mercer is a fake. Could that be true?
      deckard.flat: Everything is true. Everything anybody ever thought.
      iran.nervous: Will you be all right?
      deckard.tired: I'll be all right.`);
    await g.fly({ title: 'North, away from everything', time: 'night', gates: 8, seed: 20, music: 'lonely', chatter: ['[sad] Once I\'d have seen stars from up here.', '[hushed] Now there\'s only the dust.'] });
  },
};

export const ch21 = {
  title: 'The Wilderness', who: 'deckard', music: 'mercer',
  blurb: 'Alone near the Oregon line, Deckard climbs without an empathy box.',
  async run(g) {
    await g.scene('checkpoint', { cast: { hedy: 'a', sergeant: 'c' }, music: 'probe', place: 'A flying wedge on the northern road' });
    await g.talk(`sergeant.tired: Bounty hunter? Do me a favour. Our examiner went home sick and this one's been waiting an hour.
      deckard.tired: One. Then I'm gone.`);
    const r = await g.interview('hedy');
    if (r.right) { g.set('freed_hedy'); await g.talk(`deckard.warm: Go home, Miss Marsh. Get some sleep.
      hedy.warm: You too, by the look of you.`); }
    else await g.narrate('He signed the detention order and drove on. By morning another examiner would tear it up.');
    await g.fly({ title: 'Into the waste', time: 'waste', gates: 8, seed: 21, music: 'lonely', chatter: ['[tired] Six Nexus sixes in a day. Nobody will ever do that again.'] });
    await g.scene('car_day', { music: 'lonely' });
    await g.call('operator', { name: 'Mount Zion Hospital', ring: false });
    await g.talk(`deckard.tired: Let me talk to Dave Holden. Police business.
      operator.cold: I'm sorry. Doctor Costa says Mister Holden can take no calls.`);
    await g.hangup();
    await g.scene('waste', { music: 'lonely', place: 'Near the Oregon border' });
    await g.narrate('[grave] Grey land to the horizon, strewn with boulders like an abandoned warehouse. Once, crops had grown here.');
    await g.explore({ goal: 'Walk', need: 2, done: 'Climb', spots: [
      lore(g, 'spot1', 'Dead weeds', null, '~ [tired] Dave would have understood. Even the part Mercer can\'t.', { size: 4 }),
      lore(g, 'spot2', 'Stones', null, '~ [angry] Everything about me has become unnatural. I\'ve turned into something I don\'t recognise.', { size: 4 }),
      lore(g, 'slope', 'The slope ahead', null, 'The hill rose ahead of him, bare and familiar, though he had never been here before.', { size: 30 }),
    ] });
    await g.climb({ goal: 60, allies: 0, scripted: 1, seed: 21, solo: true, words: ['[tired] Too tired to climb.', '[pain] Who threw that? There\'s nobody here.', '[hushed] I\'m rolling upward like a stone. Without willing it.'] });
    await g.say('deckard', '[shock] Mercer! Is that you?');
    await g.narrate('[fear] It was his own shadow. He stumbled back down through the dust to the car.');
    g.learn('alone');
    await g.scene('car_day', { music: 'lonely' });
    await g.think('[fear] I\'ve been hit by stones before. But always with everyone. This time I was alone.');
    await g.call('marsten', { ring: false });
    await g.talk(`marsten.joy: Mister Deckard! They're putting you in for a citation! And your wife called. Are you all right?
      deckard.flat: They took my goat.
      marsten.doubt: Animal thieves?
      deckard.cold: Life thieves.
      marsten.nervous: You look terrible. You look like Wilbur Mercer.
      deckard.grave: I am Wilbur Mercer. I've fused with him for good.`);
    const a = await g.choose([{ t: '"I\'m no longer with the department."', v: 1 }, { t: '"Tell my wife I\'m coming home."', v: 2, emp: 1 }]);
    await g.say('deckard', a === 1 ? '[tired] I\'m finished with the department, Ann.' : '[warm] Tell Iran I\'m coming home.');
    await g.talk(`marsten.doubt: They're saying Mercer is a fake.
      deckard.stern: Mercer isn't a fake. Unless reality is.`);
    await g.hangup();
    await g.narrate('He reached to dial home, and stopped. Outside, among the stones, something had moved.');
  },
};

export const ch22 = {
  title: 'Electric Things', who: 'deckard', music: 'end',
  blurb: 'A miracle in the dust, and the long way home.',
  after: 'The electric things have their lives too.',
  async run(g) {
    await g.scene('waste', { props: { toad: { id: 'toad', at: 'spot4', scale: 1.8 } }, music: 'wonder' });
    await g.search({ title: 'Something moved among the stones', targets: ['toad'], hint: 'Search the dust near the car.', found: ['There. Half buried.'] });
    await g.shot('close:toad');
    await g.talk(`~ [shock] I know what that is. It can't be. They're extinct.
      > [awe] A toad. The creature most sacred to Wilbur Mercer.
      ~ [awe] A million-dollar find. A star from the United Nations. Or maybe I've just breathed too much dust.`);
    g.learn('toad');
    await g.narrate('He brushed the grit away and lifted it. Cool, wrinkled, and feebly kicking.');
    await g.think('[awe] So this is what Mercer sees. Life hidden in the ash of a dead world. I don\'t think I\'ll ever stop seeing it.');
    const a = await g.choose([{ t: 'Tie it carefully in a box.', v: 1 }, { t: 'Look it over first.', v: 2, need: ['eye', 5] }]);
    if (a === 2) await g.think('[doubt] Something on its belly. A scar. [warm] No. I don\'t want to look closer. Not today.');
    await g.say('deckard', '[joy] Wait till Iran sees this.');

    await g.scene('home', { cast: { iran: 'a' }, music: 'end', tv: false, place: 'Home' });
    await g.fx('knock');
    await g.talk(`iran.warm: It's good to see you.
      deckard.awe: I've got something.
      iran.doubt: What's in the box, Rick?
      deckard.joy: A toad.`);
    await g.fx('prop', ['toad', { id: 'toad', at: [1.2, 0.405, -3.75], scale: 1.1 }]); await g.shot('close:toad'); await g.wait(1.2);
    await g.talk(`iran.nervous: Will it bite?
      deckard.warm: Toads don't have teeth. I found it in the desert, where everything's dead.`);
    await g.shot('close:toad');
    await g.narrate('Curious, Iran turned it over. Her nail found a tiny panel.');
    await g.act('toad', 'xray');
    await g.fx('music', 'lonely');
    await g.talk(`deckard.sad: Oh. [hushed] Yes. I see.
      iran.sad: I'm sorry. Maybe I shouldn't have said.
      deckard.tired: No. I'm glad to know. [hushed] I'd rather know.`);
    const b = await g.choose([{ t: '"The electric things have their lives too."', v: 1, emp: 1 }, { t: 'Put it back in the box without speaking.', v: 2 }]);
    if (b === 1) await g.say('deckard', '[warm] It doesn\'t matter. Electric things have their lives too. Small as they are.');
    else await g.narrate('He set it gently back in the cardboard and folded the lid.');
    await g.talk(`deckard.doubt: It's over, isn't it?
      iran.warm: It's over.
      deckard.plead: Do you think I did wrong today?
      iran.warm: No. Come to bed. I'll set the organ to six seventy. Long deserved peace.`);
    await g.dial({ title: 'Long deserved peace', codes: [670] });

    await g.scene('bedroom', { cast: { iran: 'b' }, music: 'end', grade: { exp: 0.7 } });
    await g.narrate('[warm] He was asleep before she touched the dial, dust sifting from his clothes onto the sheets.');
    await g.scene('home', { cast: { iran: 'c' }, props: { toad: { id: 'toad', at: [1.2, 0.405, -3.75], scale: 1.1 } }, music: 'end', tv: false });
    g.who = 'iran';
    await g.think('[wry] Now what does an electric toad eat? And what will the upkeep cost?');
    await g.call('clerk', { name: 'Animal accessories, electric', ring: false });
    await g.talk(`iran: I'd like a pound of artificial flies. The kind that really fly and buzz.
      clerk.warm: For an electric turtle, ma'am?
      iran: A toad.
      clerk.warm: Then may I suggest our self-renewing puddle? And regular tongue adjustment is vital.`);
    const c = await g.choose([{ t: '"Just the flies."', v: 1 }, { t: '"The flies and the puddle."', v: 2 }]);
    if (c === 2) await g.say('iran', '[warm] Send both.');
    await g.say('iran', '[warm] I want it to work perfectly. My husband is devoted to it.');
    await g.hangup();
    await g.narrate('[warm] And feeling better, she made herself a cup of hot black coffee.');
    g.learn('flies');

    // coda
    const e = g.s.emp;
    await g.fx('black', 1.2);
    if (e >= 6) await g.narrate('[warm] In the weeks that followed, Rick Deckard put in for a transfer. Some mornings he still woke reaching for a list that wasn\'t there.');
    else if (e <= -4) await g.narrate('[cold] Within the month Rick Deckard was back on the roster. Inspector Bryant said he had never had a steadier man.');
    else await g.narrate('[grave] Rick Deckard kept his badge in a drawer for a long time. He never quite threw it away.');
    if (g.has('isi_sorry') || g.has('isi_name')) await g.narrate('[warm] J. R. Isidore took a room in the city. Once, passing a man in a long coat, he nodded.');
    else await g.narrate('[sad] J. R. Isidore moved deeper into the city. He kept a spider in a jar on the sill, and never learned whether it was real.');
    if (g.has('freed_hedy')) await g.narrate('[warm] A night nurse named Hedy Marsh slept until noon that day, and never learned the name of the man who let her go.');
    if (g.has('dial594')) await g.narrate('[wry] Iran changed the combination on her console. Rick did not ask for the new one.');
    else if (g.has('iran_asked')) await g.narrate('[warm] Some mornings now, before either of them touched a dial, Rick asked Iran how she was. And waited for the answer.');
    if (g.has('kept_book')) await g.narrate('[hushed] A book of Munch paintings stayed on the Deckards\' shelf. Nobody opened it.');
    if (g.has('trust_rach')) await g.narrate('[sad] In Seattle, Rachael Rosen filed her report. Two years remained to her. She spent them carefully.');
    else if (g.has('doubt_rach')) await g.narrate('[cold] The Rosen Association announced a new brain unit that spring.');
    await g.card('Electric Sheep', `Six retired in a single day. Conscience: ${e >= 10 ? 'fused' : e >= 5 ? 'tender' : e >= 2 ? 'stirred' : e > -2 ? 'professional' : e > -5 ? 'detached' : e > -10 ? 'hardened' : 'hollow'}. ${g.s.right} of ${g.s.judged} verdicts borne out.`, 'The end', { say: '[grave] Electric Sheep.' });
  },
};

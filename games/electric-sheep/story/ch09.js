// Chapters 9–12
import { lore, clue } from './kit.js';

export const ch9 = {
  title: 'The Magic Flute', who: 'deckard', music: 'opera',
  blurb: 'An opera singer turns the questions around, and a policeman has never heard of you.',
  async run(g) {
    await g.scene('opera', { cast: { luba: 'a', papageno: 'b', director: { at: 'c', away: true } }, music: 'opera', place: 'War Memorial Opera House' });
    await g.talk(`
      > [warm] In the great stone belly of the old opera house, a rehearsal was stumbling through the close of Mozart's first act.
      ~ [joy] The Magic Flute. I love this part. The magic bells that make your enemies dance away.
      ~ [sad] No such bells in real life. And Mozart was dead in his thirties, buried in an unmarked grave.`);
    g.learn('mozart');
    await g.explore({ goal: 'Watch the rehearsal', spots: [
      { at: 'luba', t: 'Pamina', req: true, run: async () => {
        await g.talk(`papageno.nervous: My child, what shall we tell them now?
          luba.warm: The truth. That is what we shall say.`, { fx: 'hall' });
        await g.talk(`~ [wry] The truth. From her. That's rich.
          ~ [awe] But that voice. She could stand beside any recording I own.`);
        g.learn('luba');
      } },
      lore(g, 'pit', 'Orchestra pit', null, 'The chorus had come in a bar early, and the conductor was letting everyone know it.', { size: 8 }),
      lore(g, 'boxes', 'Empty boxes', 'entropy', ['~ [grave] Someday the last score of Mozart will turn to dust too. Maybe I\'m part of that. The Rosens make them, and I unmake them.'], { size: 10 }),
      { at: 'director', t: 'Wait for the interval', exit: true },
    ] });
    await g.say('director', '[angry] Enough! We resume in ninety minutes. Not one minute later!', undefined, { fx: 'hall' });

    await g.scene('dressing', { cast: { luba: 'a' }, music: 'probe', place: 'Backstage' });
    await g.talk(`
      luba.cold: Yes? I am rather busy.
      deckard.warm: You compare well with the great recordings.
      luba.cold: Who are you?`);
    await g.explore({ goal: 'Take in the dressing room', need: 2, done: 'Show your badge', spots: [
      clue(g, 'score', 'Annotated score', 'c_score', '~ She\'s marked up the whole part in ballpoint. Without her glasses.'),
      clue(g, 'poster', 'Playbill', 'c_accent', 'Luba Luft, of Vienna and Salzburg. Her English carried no trace of either.'),
      clue(g, 'drawer', 'Vanity drawer', 'c_drawer', '~ [tense] She glanced at that drawer the moment I walked in.'),
      lore(g, 'wimple', 'Pamina\'s veil', null, 'The costume of an innocent princess, waiting on its stand.'),
    ] });
    await g.talk(`
      deckard.stern: San Francisco police. I need to give you a standard profile test. A few minutes.
      luba.fear: You think I'm an android? I've never even been to Mars!
      luba.plead: Is there one in the cast? I'll help you. Would an android offer to help?
      deckard.cold: An android doesn't care what happens to another android.
      luba.smug: Then you must be an android.
      > That stopped him.
      luba.cold: Your job is killing them, isn't it? Have you ever taken this test yourself?
      deckard.stern: Years ago. When I joined.
      luba.wry: Perhaps that's a false memory. Perhaps a real Rick Deckard died somewhere, and you took his place.`);
    g.learn('false_memory');
    const a = await g.choose([{ t: '"Let\'s get on with it."', v: 1 }, { t: '"My superiors know who I am."', v: 2 }, { t: 'Admit the thought has crossed your mind.', v: 3, emp: 1, set: 'luba_doubt' }]);
    if (a === 1) await g.say('deckard', '[stern] Let\'s get on with the test.');
    if (a === 2) await g.talk(`deckard.stern: My superiors have my records.
      luba.joke: And who checks theirs?`);
    if (a === 3) await g.talk(`deckard.hushed: Everyone in this job wonders once. Usually around three in the morning.
      luba.warm: Then we have something in common.`);
    await g.interview('luba', { heat: a === 3 ? -0.15 : 0 });
    await g.narrate('Reaching for the fallen sensor, Rick looked up into the muzzle of a laser tube.');
    await g.act('luba', 'place', 'b'); await g.act('luba', 'aim'); await g.fx('music', 'tense');
    await g.talk(`
      luba.angry: You are no policeman. Your questions are an obscenity. I'm calling the police.
      deckard.wry: That's the best idea I've heard all day.
      ~ [doubt] Why call the cops? Why not just shoot? She must really believe she's human.`);
    await g.fx('door'); await g.enter('crams', 'c'); await g.act('luba', 'aim', false);
    await g.talk(`
      crams.stern: Put that down, lady. Now. Who are you?
      deckard: Bounty hunter, out of Lombard Street. Inspector Bryant's my boss.
      crams.cold: I know every hunter in the department. Never heard of you. Never heard of any Bryant.`);
    await g.call('bryant', { ring: false });
    await g.talk(`bryant.stern: What's the trouble?
      deckard.tense: Some patrolman says he's never heard of either of us. Talk to him.`);
    await g.fx('static'); await g.hangup();
    await g.talk(`
      crams.flat: Nobody on the line.
      deckard.angry: He was right there! You saw him!
      crams.stern: We're going downtown, Deckard.
      luba.fear: He frightens me, officer. He won't come back, will he?`);

    await g.scene('car_day', { cast: { crams: 'a' }, music: 'dread' });
    await g.talk(`
      deckard.tense: The Hall of Justice is north. On Lombard.
      crams.flat: That old ruin? Nobody's used it in years. We're going to Mission Street.
      deckard.angry: Admit it. You're an android.
      crams.wry: Do you wander around killing folks and telling yourself they're androids? No wonder the lady was scared.
      crams.smug: Maybe you're the android. With a false memory. Ever think of that?`);
    await g.think('[grave] Two of them, working together. I won\'t walk out of this. But I got Polokov. And Dave got two.');
  },
};

export const ch10 = {
  title: 'Mission Street', who: 'deckard', music: 'dread',
  blurb: 'A police headquarters that should not exist, and an inspector on your list.',
  async run(g) {
    await g.scene('lobby', { cast: { crams: 'a', sergeant: 'c' }, music: 'dread', place: 'Hall of Justice, Mission Street' });
    await g.narrate('[awe] Baroque spires, handsome and modern. Rick had never seen the building in his life.');
    await g.talk(`crams: Three oh four. Six twelve point four. And impersonating an officer.
      sergeant.flat: Four oh six point seven. Routine.`);
    await g.explore({ goal: 'Get your bearings', need: 2, spots: [
      clue(g, 'sign', 'Department seal', 'c_lobby', '~ [doubt] San Francisco Police Department. Same name as ours. Different everything else.', { codex: 'mission', size: 5 }),
      lore(g, 'scanner', 'Cephalic scanner', null, 'They took his brain pattern at a little white table. He had booked hundreds of men at a table just like it. Just not this one.'),
      lore(g, 'desk', 'Booking desk', null, '~ Paperwork, bored clerks. If this is a fake, it\'s the most boring fake ever built.'),
    ] });
    g.learn('mission');
    await g.enter('garland', 'b');
    await g.talk(`
      garland: What have we here?
      crams: Suspected homicide. Claims the body in his car was an android. The lab's running a marrow test.
      garland.doubt: Do you know George Gleason? Phil Resch? Our bounty hunters?
      deckard: Never heard of them.
      garland.smug: Are you an android, Mister Deckard? We've had several turn up posing as out-of-state hunters.`);
    const a = await g.choose([{ t: '"Test me. I\'ve nothing to hide."', v: 1 }, { t: '"I want to call my wife."', aloud: 'stern', v: 2 }, { t: '"Are you?"', v: 3, need: ['nerve', 3] }]);
    if (a === 1) await g.say('deckard', '[stern] Give me the test. I know how it comes out.');
    if (a === 3) await g.talk(`deckard.cold: Are you?
      garland.joke: Spirited. I like that.`);
    await g.say('garland', 'You may make one call. The phone is over there.');
    await g.call('french', { name: 'Unknown woman', ring: false });
    await g.say('french', 'Hello?');
    await g.hangup(); g.note('c_phone');
    await g.think('[fear] That was my home number. I\'ve never seen that woman in my life.');

    await g.scene('mission', { cast: { garland: 'a' }, music: 'probe' });
    await g.talk(`
      garland: Inspector Garland. This Voigt-Kampff material in your case. And these carbons.
      garland.nervous: Polokov. Luft. And the next one is me.`);
    await g.fx('reveal');
    await g.doc('Garland', 'Nexus-6. Occupation: insurance underwriter.\nDescription matches in every particular.', { kicker: 'Holden\'s notes' });
    await g.say('garland', '[wry] An unpleasant sensation, finding oneself on a list. It doesn\'t even have my job right.');
    await g.fx('switch');
    await g.say('garland', 'Send in one of the hunters. Any of them.');
    await g.enter('resch', 'b');
    await g.talk(`
      garland: Phil Resch, Rick Deckard. Both bounty hunters. High time you met.
      resch.doubt: Say, Gar. This is you.
      resch: Polokov. The big fellow from the Soviet police? I always found him cold. I'd run that marrow test.
      garland.angry: Most Soviet police are cold!`);
    g.learn('resch'); g.learn('garland');
    await g.topics([
      { t: 'Ask Resch what test he uses.', run: async () => { await g.talk(`resch.stern: Boneli reflex arc. The spinal ganglia of an android lag a few microseconds behind ours.
        resch.smug: I've said for years we should test every senior officer. Haven't I, Inspector?
        garland.cold: And I have always refused. Bad for morale.`); g.learn('boneli'); g.note('c_boneli'); } },
      { t: 'Explain the Voigt-Kampff.', run: () => g.say('deckard', 'Empathic response, mostly to do with animals. Six or seven questions usually settle it.') },
      { t: 'Ask about Luba Luft.', run: () => g.say('resch', 'I\'ve heard her records. Never met her.') },
      { t: 'Put your questions to Garland.', end: true, after: 1 },
    ]);
    g.learn('boneli');
    await g.say('deckard', '[stern] Then you won\'t mind a few questions, Inspector. Off the record.');
    const r = await g.interview('garland');
    if (r.verdict === 'android') { g.set('saw_garland'); await g.say('resch', '[hushed] Consistent answers. Very consistent.'); }
    else await g.say('garland', '[smug] You see, Phil? Even the phantom is satisfied.');
    await g.talk(`garland.angry: This man comes from a department that doesn't exist, carrying a list of human beings!
      resch.doubt: Hm.
      garland.angry: Hm? Is that all you have?`);
    await g.fx('switch');
    await g.talk(`french: Inspector, the lab report on Mister Polokov.
      resch.stern: Let's hear it.
      french.flat: The marrow shows a humanoid robot. Do you want the details?
      garland.cold: No.`);
    await g.say('resch', '[smug] I think you\'ll have to sit for the Boneli now, Inspector.');
    await g.say('garland', '[grave] I suppose I will.');
  },
};

export const ch11 = {
  title: 'A Closed Loop', who: 'deckard', music: 'tense',
  blurb: 'Garland tells the truth, or something shaped like it.',
  async run(g) {
    await g.scene('mission', { cast: { garland: 'a', resch: 'b' }, music: 'tense' });
    await g.talk(`garland.menace: You're not going to enjoy the results, Phil.
      resch.doubt: You can't know that. I'll fetch my gear.`);
    await g.exit('resch'); await g.fx('door');
    if (g.has('saw_garland')) await g.think('[tense] I called it. Now I\'m alone in a room with it.');
    await g.act('garland', 'aim');
    await g.narrate('The moment the door closed, Garland had a laser tube out of his desk.');
    await g.say('deckard', '[stern] Shoot me and Resch will test you anyway.');
    await g.act('garland', 'aim', false);
    await g.say('garland', '[tired] A bad day, start to finish. That damn fool Resch doesn\'t suspect a thing.');
    await g.topics([
      { t: '"Resch doesn\'t know?"', aloud: 'doubt', run: () => g.talk(`garland.cold: Not an inkling. We came on the same ship from Mars. He stayed behind a week, for the synthetic memory.`) },
      { t: '"Why didn\'t my wife answer?"', aloud: 'tense', run: () => g.talk(`garland.smug: Every line here loops back inside the building. We're a closed system, Deckard. We know about you. You never knew about us.`) },
      { t: '"What about Polokov?"', aloud: 'stern', run: () => g.say('garland', '[disgust] He came earlier, with another group. Something souped up about him. I gambled on that lab report.') },
      { t: '"Why take the risk of coming here?"', aloud: 'doubt', run: () => g.say('garland', '[angry] Because here even you people treat a worm as worth more than all of us together.') },
      { t: '"What will Resch do?"', aloud: 'tense', end: true, after: 2 },
    ], 'Garland talks. Resch will be back in minutes.');
    g.learn('closedloop');
    await g.talk(`garland.wry: Kill me. Kill you. It should be fascinating, in an abstract way.
      deckard.cold: You androids don't stand by each other.
      garland.wry: Quite right. It seems we lack that special gift of yours. Empathy, I believe it's called.`);
    await g.fx('door'); await g.enter('resch', 'b');
    await g.say('resch', 'Here we are.');
    await g.act('garland', 'aim');
    const a = await g.choose([{ t: 'Dive for the floor.', v: 1 }, { t: 'Shout a warning.', v: 2, need: ['hand', 3] }]);
    if (a === 2) await g.say('deckard', '[shock] Resch, his hand!');
    await g.act('garland', 'fire'); await g.act('garland', 'shoot', 'resch');
    await g.act('garland', 'down');
    await g.talk(`resch.cold: It forgot this is my job. I can nearly always tell what one will do.
      resch: What did it tell you?`);
    const b = await g.choose([{ t: '"That he was an android. And that you\'d find out."', v: 1 }, { t: 'Tell Resch everything.', v: 2, set: 'told_resch' }]);
    if (b === 1) await g.say('deckard', '[nervous] That he was an android. And that you... would catch him in a few minutes.');
    else await g.talk(`deckard.grave: That you're one too. With planted memories.
      resch.shock: That's... [cold] That's what it would say. Isn't it.`);
    await g.talk(`deckard.tense: This whole building is theirs.
      resch.stern: Then we walk out as if I'm escorting a prisoner. Give me your wrist.`);
    g.retire('Garland');
    await g.scene('lobby', { cast: { resch: 'a', sergeant: 'c', crams: { at: 'd', away: true } }, music: 'tense' });
    await g.say('resch', '[hushed] Don\'t look at anyone. Keep walking.');
    const c = await g.choose([{ t: 'Keep your head down.', v: 1 }, { t: 'Meet Crams\'s eye.', v: 2, need: ['nerve', 4] }]);
    if (c === 2) await g.narrate('Crams glanced over, saw the cuffs, and went back to his paperwork.');
    await g.narrate(c === 2 ? '[hushed] The elevator doors closed on the two of them.' : 'Nobody looked up. The elevator doors closed on the two of them.');
    await g.scene('elevator', { cast: { resch: 'a' }, music: 'lonely' });
    await g.fx('elevator');
    await g.talk(`
      resch.nervous: Will your department take me on? I'm out of work, to put it mildly.
      resch.doubt: Three years I've worked under androids. Why didn't I see it?
      deckard: Garland said they only arrived a few months ago.
      resch.fear: Then my memories... [hushed] Only androids carry false memories.`);
    if (!g.has('told_resch')) await g.think('[sad] I ought to tell him. He just saved my life, and this is his reward.');
    await g.scene('car_day', { cast: { resch: 'a' }, music: 'lonely' });
    await g.talk(`
      resch.plead: After we finish with the singer, I want you to test me. I have to know.
      resch.warm: It isn't only the memories. I own a squirrel. A real one. I feed him every morning.
      resch.joke: He's got a wheel. Runs and runs and stays in one place. Buffy seems to like it.
      deckard.wry: I guess squirrels aren't too bright.`);
    g.learn('buffy');
    await g.narrate('They flew on toward the opera house without another word.');
  },
};

export const ch12 = {
  title: 'The Scream', who: 'deckard', music: 'lonely',
  blurb: 'Luba Luft among the paintings, and a test you hope Phil Resch will fail.',
  after: 'Three down. Three to go.',
  async run(g) {
    await g.scene('museum', { cast: { luba: { at: 'a', away: true }, resch: 'e', v1: { who: 'visitor1', at: 'c', away: true }, v2: { who: 'visitor2', at: 'd', away: true } }, music: 'lonely', place: 'Edvard Munch exhibition' });
    await g.say('resch', '[wry] Five to one she\'s bolted.');
    await g.explore({ goal: 'Find Luba Luft in the gallery', spots: [
      { at: 'scream', t: 'The Scream', req: true, size: 2.4, run: async () => {
        await g.doc('The Scream', 'Edvard Munch, 1893.', { img: 'scream', kicker: 'Gallery' });
        await g.talk(`> [hushed] A hairless, oppressed figure clutched its head on a bridge, mouth open in a cry with no sound.
          resch.grave: I think that is how an andy must feel. [nervous] I don't feel like that. So maybe I'm not...`);
        g.learn('scream');
      } },
      { at: 'anxiety', t: 'Anxiety', size: 2.4, run: async () => { await g.doc('Anxiety', 'Edvard Munch, 1894.', { img: 'anxiety', kicker: 'Gallery' }); await g.think('[sad] A crowd of faces, every one of them alone.'); } },
      { at: 'dance', t: 'The Dance of Life', size: 2.6, run: async () => { await g.doc('The Dance of Life', 'Edvard Munch, 1899–1900.', { img: 'dance', kicker: 'Gallery' }); await g.say('resch', '[disgust] I prefer something with cleaner lines.'); } },
      { at: 'resch', t: 'Resch', run: () => g.talk(`resch.nervous: Did you ever know an andy to keep a pet?
        deckard.grave: Twice. It rarely lasts. Animals need warmth to thrive.`) },
      { at: 'luba', t: 'Luba Luft', exit: true },
    ] });
    await g.act('resch', 'place', 'f');
    await g.doc('Melancholy', 'Edvard Munch, 1894–96.', { img: 'melancholy', kicker: 'The painting she chose' });
    await g.say('deckard', '[wry] Want me to buy it for you?');
    await g.act('luba', 'place', { at: 'a', turn: 3.14 });
    await g.talk(`
      luba.tired: It isn't for sale. [shock] You. I thought they arrested you.
      deckard.grave: Inspector Garland is dead. He told me you all came over on the same ship.
      resch.cold: Your friends even hired a human bounty hunter.
      luba.smug: You? You're no more human than I am.`);
    if (g.has('luba_doubt')) await g.say('luba', '[sad] And you, Mister Deckard. Still wondering at three in the morning?');
    await g.say('resch', '[cold] We\'ll deal with that later. Walk.');
    await g.shot({ on: 'stall', size: 2.5 });
    await g.say('luba', '[plead] Please. Buy me a print of that painting. The one I was looking at.');
    await g.say('clerk', 'Only in the collected works. Twenty-five dollars.');
    const a = await g.choose([{ t: 'Buy it for her. ($25)', v: 1, emp: 2, cash: -25, set: 'book' }, { t: '"Keep moving."', aloud: 'cold', v: 0, emp: -1 }]);
    if (a) await g.talk(`resch.disgust: My department would never stand for that.
      deckard.stern: It's my own money.
      luba.warm: That's very kind. An android would never have thought of it.`);
    else await g.say('luba', '[sad] No. Of course not.');

    await g.scene('elevator', { cast: { luba: 'c', resch: 'b' }, music: 'tense' });
    await g.talk(`
      luba.cold: I can't stand androids. Ever since Mars my whole life has been imitating humans. Imitating something better.
      luba.smug: Isn't that so, Resch?
      resch.angry: I've heard enough!`);
    await g.act('resch', 'aim', 'luba');
    const b = await g.choose([{ t: 'Grab for his arm.', v: 1 }, { t: '"She\'s admitted it, but not like this."', v: 2 }, { t: 'Step between them.', v: 3, need: ['nerve', 4], emp: 1 }]);
    if (b === 3) await g.narrate('For a moment Rick stood between the muzzle and the singer. Then Resch simply moved around him.');
    if (b === 2) await g.say('deckard', '[cold] Go on, then. Prove her right.');
    else await g.say('deckard', "[angry] The test! You don't retire it just because it got under your skin!");
    await g.act('luba', 'shoot', 'resch');
    await g.say('luba', '[pain] Ahh! Please!');
    await g.narrate('[hushed] She crouched against the wall and screamed, like the figure in the painting.');
    await g.choose([{ t: 'End it.', v: 1 }]);
    await g.act('luba', 'shoot'); await g.act('luba', 'down'); await g.act('resch', 'aim', false);
    g.retire('Luba Luft');
    await g.fx('music', 'lonely');
    if (a) {
      const c = await g.choose([{ t: 'Burn the book.', v: 1 }, { t: 'Keep the book.', v: 2, set: 'kept_book' }]);
      if (c === 1) { await g.fx('laser'); await g.talk(`resch.doubt: You could have kept that. It cost you money.`); }
      else await g.think('[sad] She never got to open it.');
    }
    await g.talk(`
      deckard.hushed: Do you think androids have souls?
      > Resch only stared at him.
      deckard.grief: I'm getting out of this business. She was a wonderful singer. The world could have used her.
      resch.stern: They murdered people to get off Mars. Garland would have had you killed.
      deckard.tired: Then I'll go to Mars myself.`);
    await g.talk(`
      deckard.angry: I hope to God you test out as an android.
      resch.shock: You really hate me. After I saved your neck.
      deckard.cold: You enjoy killing. All you need is an excuse.
      resch.wry: Here. Take my gun, so you won't worry. And if I fail, you can have Buffy.`);

    await g.scene('car_day', { cast: { resch: 'a' }, music: 'probe' });
    await g.say('resch', '[nervous] If I\'m one of them, you\'ll tell me? I need to know.');
    const r = await g.interview('resch');
    if (!r.right) await g.narrate('Rick checked the trace a third time. Small, unmistakable, immediate. He had wanted a different answer.');
    await g.talk(`
      resch.joy: I can read it on your face. [smug] May I have my gun back?
      deckard.tired: Garland lied. He wanted to split us up.
      resch.smug: So. Have you worked out a theory that fits me into the human race?
      deckard.grave: There's a gap in you. In how you feel about androids. We don't test for that.
      resch.cold: Of course not. Start feeling for them and they'd roll right over us.`);
    g.learn('resch_human');
    await g.say('deckard', '[hushed] I want to ask myself one question. Read me the dials.');
    await g.exit('resch'); await g.enter('deckard', 'a');
    await g.interview('self', { mods: { fixed: true } });
    await g.exit('deckard'); await g.enter('resch', 'a');
    await g.talk(`
      deckard.sad: I can feel empathy for some of them. Not all. One or two.
      ~ [grave] So it's backwards. Nothing wrong with Resch. It's me.
      resch.joke: It's the music, Deckard. A pretty voice in a dark theatre. You'll get over it.
      resch.cold: Do yourself a favour. Next time, don't stop to listen.`);
    g.learn('reversal');
    const d = await g.choose([{ t: '"Maybe you\'re right."', v: 1, emp: -1 }, { t: '"Get out of my sight, Resch."', v: 2 }, { t: '"What if it isn\'t just the music?"', v: 3, emp: 1 }]);
    if (d === 1) await g.say('deckard', '[tired] Maybe so.');
    if (d === 2) await g.say('deckard', '[cold] Go home to your squirrel, Resch.');
    if (d === 3) await g.talk(`deckard.hushed: And if it isn't the music?
      resch.wry: Then find another line of work.`);
    await g.think('[doubt] He\'s a good hunter. For the first time in my life, I wonder if I am.');
  },
};

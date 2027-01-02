// The interviews of the story. Responses follow each subject's profile unless `r` overrides them.
import { q } from './kit.js';

const C = {};
const add = c => { C[c.id] = c; };
const NONE = { reflex: 0, late: 0, flat: 0 };

// ------------------------------------------------------------------ 3: practice
add({
  id: 'kessler', who: 'kessler', name: 'Anton Kessler', profile: 'open', kicker: 'Routine screening',
  file: 'Freight handler picked up in last night\'s sweep. Papers in order, mostly. Marsten wants him cleared before ten.',
  opener: '[tired] Is this going to take long? I have a shift at the docks.',
  patience: 6, heat: 0.15, minQ: 3, release: 'Clear him', condemn: 'Hold him',
  calm: '[warm] Thanks. I appreciate that.', pressed: '[angry] I\'m not performing! I\'m tired!', breaks: '[angry] Forget it. I want a lawyer.',
  rightText: 'Anton Kessler is human. He leaves grumbling about the wasted morning.', wrongText: 'The follow-up clears him. Kessler is human, and now he is filing a complaint.',
  questions: [
    q('k1', 'base', 'Occupation', 'What do you do for a living?', '[tired] I shift crates at the Oakland docks. Twelve hours a day.'),
    q('k2', 'animal', 'Calfskin wallet', 'For your birthday, someone gives you a calfskin wallet.', '[disgust] Calfskin? I\'d throw it back at them and call you people.', { tell: 'His lip curls before he speaks.' }),
    q('k3', 'animal', 'Stray dog', 'A starving stray follows you home through the fallout.', '[warm] Then I\'ve got a dog. What else would I do?', { felt: 'warm' }),
    q('k4', 'bait', 'Rubber chicken', 'A stage magician saws a rubber chicken in half.', '[joke] Rubber? I\'d clap, I guess. Is that a trick question?'),
    q('k5', 'social', 'Laughed at', 'You stand up to speak and the whole room laughs at you.', '[nervous] I\'d sit right back down. Happens enough as it is.'),
    q('k6', 'probe', 'The expired pass', 'Your dock pass expired in November.', '[nervous] The office is backed up. Ask my foreman, he\'ll vouch for me.', { need: 'c_pass', lie: false, tell: 'Flustered, but the needles stay down.' }),
  ],
});

// ------------------------------------------------------------------ 5: Rachael
add({
  id: 'rachael', who: 'rachael', name: 'Rachael Rosen', profile: 'veteran', rest: 'cold',
  file: 'Introduced as Eldon Rosen\'s niece. Selected by the Association as your first subject. She may be an android.',
  opener: '[cold] My words won\'t count, of course. Only the eyes and the blush. Go ahead.',
  patience: 8, heat: 0.1, minQ: 5, release: 'Human', condemn: 'Android', hidden: true,
  calm: '[smug] How considerate. Continue.', pressed: '[angry] I am sitting perfectly still, Mr. Deckard.', breaks: '[cold] I think we have seen quite enough.',
  questions: [
    q('r1', 'base', 'Your name', 'State your name for the record.', '[cold] Rachael Rosen. We met an hour ago.'),
    q('r2', 'animal', 'Calfskin wallet', 'On your birthday you receive a wallet of calfskin.', '[stern] I would refuse it. And I would report the giver to the police.', { r: [0.6, 0.55], must: true, tell: 'A textbook answer, delivered like a textbook.' }),
    q('r3', 'animal', 'Butterfly collection', 'Your young son shows you his butterfly collection, and the killing jar that goes with it.', '[stern] I\'d take him straight to a doctor.', { r: [0.38, 0.95], need: 'q:r2' }),
    q('r4', 'animal', 'Wasp on the wrist', 'You are watching television. A wasp crawls across your wrist.', '[cold] I\'d kill it.', { r: [0.06, 1.2], after: 2, tell: 'No hesitation at all.' }),
    q('r5', 'animal', 'The bearskin rug', 'Your husband admires a magazine photograph. In the background lies a large bearskin rug.', '[doubt] Is this a test of whether I\'m an android, or whether I\'m jealous?', { r: [0.04, 1.2], after: 2, tell: 'She fixed on the photograph and missed the dead animal.' }),
    q('r6', 'animal', 'Boiled lobster', 'In a pre-war novel, diners watch a chef drop a live lobster into boiling water.', '[shock] Oh, that\'s dreadful! Did people really do that? A live one?', { r: [0.05, 1.4], after: 2, loud: true, tell: 'Every word is right. The needles disagree.' }),
    q('r7', 'animal', 'Mounted stag', 'You rent a mountain cabin. Over the fireplace hangs the mounted head of a stag.', '[disgust] Not with the deer\'s head there.', { r: [0.12, 1.3], after: 3 }),
    q('r8', 'self', 'The roadblock', 'A police dragnet closes around your car. They are testing everyone.', '[angry] I know all about your roadblocks. I rarely leave this building because of them.', { r: [0.7, 0.28], after: 2, tell: 'The strongest reaction yet, and it was about herself.' }),
    q('r9', 'animal', 'Bullfight poster', 'A friend invites you in. His walls are covered with bullfight posters.', '[disgust] I would walk out at once.', { r: [0.05, 1.2], after: 3,
      evade: { text: '[doubt] A bullfight? I don\'t know what that is.', expr: 'doubt', options: [
        { t: 'Explain how a bullfight ends.', ok: true, say: '[grave] A man with a cape fights a bull. At the end, the bull is always killed.' },
        { t: 'Ask her age instead.', ok: false, cost: 0, say: '[doubt] How old are you, Miss Rosen?', reply: '[cold] Old enough to know an odd question when I hear one.' },
      ] } }),
    q('r10', 'animal', 'Raw oysters', 'An old film shows a banquet. The guests are eating raw oysters.', '[disgust] Ugh. How awful.', { r: [0.55, 0.4], after: 4 }),
    q('r11', 'animal', 'The entrée', 'The main course arrives. Boiled dog, stuffed with rice.', '[disgust] That\'s revolting.', { r: [0.22, 1.1], need: 'q:r10', cost: 0, loud: true, tell: 'Less reaction to the dog than to the oysters.' }),
    q('r12', 'probe', 'The owl upstairs', 'You called your owl "it" on the roof. Twice.', '[cold] Did I? I was distracted.', { need: 'c_it', lie: true, cost: 0 }),
    q('r13', 'trap', 'The advance catalogue', 'Your February Sidney\'s arrived three days early. Does the Association own Sidney\'s too?', '[smug] We have friends in publishing. Is that a crime now?', { need: 'c_feb', r: [0.3, 0.4], w: { reflex: -0.5, late: -0.5, flat: 0 }, cost: 1 }),
  ],
});
add({
  id: 'rachael2', who: 'rachael', name: 'Rachael Rosen', profile: 'veteran', rest: 'wary', kicker: 'One more question',
  file: 'She keeps calling the owl "it". One last question, chosen with care.',
  opener: '[angry] What is this for?', patience: 1, heat: 0.5, minQ: 1, condemn: 'Android', release: 'Human',
  rightText: 'The needles swung wildly, but a fraction too late. Rachael Rosen is a Nexus-6.', wrongText: 'Look again. The reaction came, but after a pause no human would need.',
  questions: [
    q('r20', 'animal', 'The briefcase', '[cold] My briefcase. Handsome, isn\'t it? Department issue. Genuine human hide.', '[shock] That is monstrous!', { r: [0.8, 1.25], must: true, stop: true, loud: true, tell: 'A violent reaction. It arrived late.' }),
  ],
});

// ------------------------------------------------------------------ 8: Kadalyi
add({
  id: 'kadalyi', who: 'kadalyi', name: 'Sandor Kadalyi', profile: 'mimic', kicker: 'Informal interview', rest: 'warm',
  file: 'Observer from the World Police Organization, supposedly just off an Aeroflot rocket that landed early.',
  opener: '[joy] Questions for me? Of course, my friend. We are colleagues!',
  patience: 5, heat: 0.2, minQ: 3, release: 'Trust him', condemn: 'Unmask him', hidden: true,
  calm: '[warm] You are very kind.', pressed: '[smug] Such fire. I like this in a policeman.', breaks: '[cold] Enough of this game.',
  questions: [
    q('p1', 'base', 'The flight', 'How was the flight from Moscow?', '[joke] Terrible! Aeroflot feeds you like a prisoner. But we arrived early, as always.'),
    q('p2', 'animal', 'The dead chicken', 'There is a dead chicken in a coop on this roof. What do you make of it?', '[sad] A tragedy. Every creature lost is a tragedy.', { r: [0.4, 1.3], need: 'c_coop' }),
    q('p3', 'animal', 'Hunting wolves', 'Before the war, men in your country hunted wolves for sport.', '[stern] Barbaric. I would have arrested them myself.', { r: [0.35, 1.25] }),
    q('p4', 'social', 'Sharing the bounty', 'Bryant tells me you expect half my bounty.', '[joke] Ha! Keep your money. I am here to learn.', { r: [0.25, 1.0] }),
    q('p5', 'probe', 'The Martian sidearm', 'That laser tube on your belt. I have never seen its like.', '[joy] This? A souvenir. I picked it up on Mars.', { need: 'c_gun', lie: true, sets: 'k_gun' }),
    q('p6', 'probe', 'Early arrival', 'No Aeroflot rocket has landed at the public field today.', '[nervous] Then your records are mistaken. Check again.', { need: 'c_field', lie: true }),
    q('p7', 'trap', 'The scavenger company', 'Ever been to the Bay Area Scavengers office on Geary?', '[cold] Why would I visit a garbage company?', { need: 'c_scav', cost: 1 }),
    q('p8', 'self', 'Polokov is close', 'The one who shot Holden may be watching us right now.', '[smug] Then let him come. Between us we can handle one android.', { r: [0.05, 1] , w: { flat: -1, reflex: 0.5, late: 0 } }),
  ],
});

// ------------------------------------------------------------------ 9: Luba
const dodge = (text, say, reply, need) => ({ text, expr: 'doubt', options: [
  { t: 'Cut through the fog.', need: need || ['nerve', 3], ok: true, heat: 0.1, say },
  { t: 'Explain it patiently.', ok: true, cost: 1, heat: 0, say: '[tired] Let me put it more simply.' },
  { t: 'Give up and try another.', ok: false, cost: 1, reply },
] });
add({
  id: 'luba', who: 'luba', name: 'Luba Luft', profile: 'veteran',
  file: 'Opera singer, allegedly from Germany. Apparent age twenty-eight. On Dave Holden\'s list, untested.',
  opener: '[nervous] If there is an android in the cast, I would gladly help you find it.',
  patience: 7, heat: 0.3, minQ: 4, stopAfter: 5, stops: '[fear] I think I have heard enough of your questions.', release: 'Human', condemn: 'Android', hidden: true,
  calm: '[warm] Thank you. You frightened me.', pressed: '[angry] Do not bully me in my own dressing room.', breaks: '[fear] Stop. Please, just stop.',
  questions: [
    q('l1', 'base', 'Your role', 'Which role are you singing?', '[warm] Pamina. In The Magic Flute.'),
    q('l2', 'animal', 'Wasp on the wrist', 'You are watching television when a wasp crawls onto your wrist.', '[shock] Oh! A stinging thing. How strange. I would be terrified.', { r: [0.3, 1.3],
      evade: dodge('[doubt] What is a wasp?', '[stern] Wespe. You know perfectly well what it is.', '[joke] A wasp! And what was the question? I\'ve forgotten already.', ['eye', 3]) }),
    q('l3', 'animal', 'The banquet film', 'In a film from before the war, the main course is boiled dog stuffed with rice.', '[disgust] I would switch it off and watch Buster Friendly.', { r: [0.3, 1.2],
      evade: dodge('[doubt] Nobody would eat a dog. They cost a fortune. Was this film made abroad?', '[angry] Before the war! I want your reaction.', '[wry] Who wants to watch an old war film anyway?') }),
    q('l4', 'animal', 'The cabin', 'You rent a cabin in country that is still verdant. A stag\'s head hangs over the hearth.', '[sad] A whole stag? I could never sleep under that.', { r: [0.28, 1.2],
      evade: dodge('[doubt] Verdant? I have never heard that word.', '[stern] Green. Trees. A dead deer on the wall. Answer.', '[joke] You policemen use such difficult words.') }),
    q('l5', 'social', 'Booed offstage', 'The audience boos you in the middle of your aria.', '[angry] They would never dare.', { r: [0.55, 0.35] }),
    q('l6', 'probe', 'No accent', 'You claim to be German, but you have no accent at all.', '[smug] My accent is perfect because my roles demand it. My vocabulary is another matter.', { need: 'c_accent', lie: true }),
    q('l7', 'probe', 'The locked drawer', 'What is in the drawer you reached for?', '[nervous] My reading glasses. Nothing more.', { need: 'c_drawer', lie: true }),
    q('l8', 'animal', 'The birdcatcher', 'In your opera, Papageno catches wild birds and cages them.', '[sad] It is only a story. But yes, it always makes me sad.', { need: 'c_score', r: [0.3, 1.15], cost: 0 }),
    q('l9', 'bait', 'Paper moon', 'Stagehands tear down the painted moon after the show.', '[wry] Then they will paint another. That is theatre.'),
    q('l10', 'self', 'A stranger\'s apartment', 'A man you barely know invites you up to his apartment.', '[cold] I would not be there.', { r: [0.6, 0.3], after: 3, heat: 0.3 }),
  ],
});

// ------------------------------------------------------------------ 10: Garland
add({
  id: 'garland', who: 'garland', name: 'Inspector Garland', profile: 'actor', kicker: 'Across the desk', rest: 'smug',
  file: 'Commands a police department you have never heard of. His description matches the next sheet in your briefcase.',
  opener: '[smug] Ask away, Mr. Deckard. I have nothing to hide from a phantom.',
  patience: 6, heat: 0.2, minQ: 4, release: 'Believe him', condemn: 'Accuse him', hidden: true,
  calm: '[smug] You are in no position to reassure me.', pressed: '[angry] Mind your tone. You are in custody.', breaks: '[angry] This interview is over.',
  questions: [
    q('g1', 'base', 'Years in command', 'How long have you run this department?', '[smug] Longer than you have been imagining yours.'),
    q('g2', 'animal', 'Calfskin wallet', 'You are given a calfskin wallet.', '[disgust] Appalling. I would have the giver prosecuted.', { tell: 'Prompt and correct. Almost rehearsed.' }),
    q('g3', 'animal', 'Trapped bird', 'A bird is tangled in wire outside your window.', '[sad] I would free it personally, of course.'),
    q('g4', 'bait', 'Stone lion', 'Workmen smash a stone lion outside the courthouse.', '[angry] An outrage. I would arrest every one of them.', { tell: 'The same outrage, the same size, for a statue.' }),
    q('g5', 'bait', 'Stuffed bear', 'A child drops a toy bear into the incinerator.', '[grief] The poor creature. How could anyone?', { tell: 'Grief for a toy, identical in shape to the last curve.' }),
    q('g6', 'probe', 'Insurance underwriter', 'My sheet lists you as an insurance underwriter.', '[wry] Then your sheet is as imaginary as your department.', { lie: true }),
    q('g7', 'probe', 'The wrong number', 'I dialled my own home and a stranger answered.', '[smug] Crossed lines. It happens in old exchanges.', { need: 'c_phone', lie: true }),
    q('g8', 'probe', 'No such building', 'I have flown over Mission Street a thousand times. This building was never there.', '[cold] Memory is a fragile thing, Mr. Deckard.', { need: 'c_lobby', lie: true }),
    q('g9', 'trap', 'Routine testing', 'Why oppose routine testing of senior officers?', '[angry] Because it destroys morale!', { need: 'c_boneli', cost: 1 }),
  ],
});

// ------------------------------------------------------------------ 12: Resch
add({
  id: 'resch', who: 'resch', name: 'Phil Resch', profile: 'cruel', rest: 'wary',
  file: 'Bounty hunter. Garland swore he was an android with implanted memories. He kills with evident pleasure.',
  opener: '[nervous] You\'ll tell me the truth? If I\'m an android, you\'ll say so?',
  patience: 7, heat: 0.35, minQ: 5, release: 'Human', condemn: 'Android',
  calm: '[tired] Right. Right. Go on.', pressed: '[angry] Don\'t push me, Deckard.', breaks: '[angry] To hell with this. Give me back my gun.',
  rightText: 'Phil Resch is human. Garland lied.', wrongText: 'The trace is faint but immediate. Whatever else he is, Phil Resch is human.',
  questions: [
    q('s1', 'base', 'Your test', 'What test does your department use?', '[stern] The Boneli reflex arc. Ten readings and you know.'),
    q('s2', 'animal', 'Calfskin wallet', 'Someone gives you a calfskin wallet for your birthday.', '[wry] I\'d turn them in. Regulations.', { tell: 'The words are careless. The needle moved at once.' }),
    q('s3', 'animal', 'Killing jar', 'A boy shows you his butterflies and his killing jar.', '[cold] Kid needs a doctor. Or a hobby.', { tell: 'A small rise, but instant.' }),
    q('s4', 'animal', 'Your squirrel', 'You come home and find Buffy dead in his cage.', '[angry] Don\'t. Don\'t you talk about Buffy.', { r: [0.75, 0.22], felt: 'grief', heat: 0.25, loud: true, tell: 'That one went straight through him.' }),
    q('s5', 'probe', 'Killing androids', 'An android begs you for its life.', '[smug] They all do. It\'s just a recording playing.', { r: [0.03, 0.4], w: NONE, loud: true, tell: 'Nothing. The scale does not score this.' }),
    q('s6', 'probe', 'Luba Luft', '[sad] Luba Luft was a gifted singer. The world could have used her.', '[cold] It was a machine that sang. Next question.', { r: [0.03, 0.4], w: NONE }),
    q('s7', 'bait', 'Plastic fern', 'Your neighbour shreds a plastic fern.', '[joke] Good for him. I hate those things.'),
    q('s8', 'trap', 'The recall', 'There is a recall notice out for your series.', '[doubt] My what? Is that one of yours?', { cost: 1 }),
    q('s9', 'social', 'Garland\'s dupe', 'For three years you took orders from an android.', '[angry] You think I don\'t know that?', { heat: 0.2 }),
  ],
});
add({
  id: 'self', who: 'deckard', voice: 'resch', asker: 'deckard', name: 'Rick Deckard', profile: 'open', kicker: 'Self-administered',
  file: 'One question for yourself. Resch reads the dials. Only magnitude matters.',
  opener: '[wry] Ready when you are, Rick.', patience: 3, heat: 0.1, minQ: 2, release: 'I felt it', condemn: 'I felt nothing',
  calm: '[wry] Talking to yourself now?', pressed: '[joke] Easy on the suspect.',
  rightText: 'An unmistakably empathic response, for an android.', wrongText: 'The dials say otherwise. You felt it.',
  questions: [
    q('d1', 'probe', 'An android dies', '[grave] I ride down in an elevator with a captured android. Someone kills it without warning.', '[cold] Nothing much. Two point eight, three point three.', { r: [0.1, 0.4], w: NONE, cost: 1 }),
    q('d2', 'animal', 'Luba Luft', '[sad] The android is Luba Luft.', '[shock] Now they\'re climbing. Four and six.', { r: [0.6, 0.3], need: 'q:d1' }),
    q('d3', 'animal', 'Rachael Rosen', '[hushed] The android is Rachael Rosen.', '[smug] Higher still. Well, well.', { r: [0.7, 0.28], need: 'q:d1' }),
  ],
});

// ------------------------------------------------------------------ 16: Rachael again
add({
  id: 'rachael3', who: 'rachael', name: 'Rachael Rosen', profile: 'veteran', kicker: 'Off the record', rest: 'wary',
  file: 'She flew down from Seattle within the hour. Something in the last dossier shook her.',
  opener: '[tired] You already know what I am. What more is there to measure?',
  patience: 6, heat: 0.3, minQ: 3, release: 'Trust her', condemn: 'Doubt her', hidden: true,
  calm: '[sad] Don\'t be kind to me. It confuses the readings.', pressed: '[angry] I came here to help you!', breaks: '[angry] I\'m going back to Seattle.',
  questions: [
    q('t1', 'base', 'The flight down', 'How long did the flight take?', '[tired] Under an hour. I made good time.'),
    q('t2', 'probe', 'Why you came', 'Why did the Association really send you?', '[cold] To observe what gives a Nexus-6 away. Then they build the Nexus-7.', { lie: false, w: { flat: 0.5, reflex: -1, late: -1 } }),
    q('t3', 'probe', 'Pris Stratton', 'Pris Stratton is the same model as you.', '[fear] The same type. If you retire her, how do I know you won\'t take me by mistake?', { r: [0.6, 0.3], w: { reflex: 1, late: 0, flat: -1 }, tell: 'Fear, and immediate. For herself, or for her twin?' }),
    q('t4', 'animal', 'My goat', '[warm] I bought a goat today. A real one.', '[wry] You humans and your animals.', { r: [0.05, 1] }),
    q('t5', 'probe', 'Do you know them?', 'Have you ever met Roy Baty?', '[cold] Only in the files you showed me.', { lie: true, need: 'c_bty' }),
    q('t6', 'probe', 'Other hunters', 'Have you helped other bounty hunters this way?', '[nervous] You ask a great many questions for a man who needs a favour.', { lie: true, after: 2 }),
    q('t7', 'self', 'Two more years', 'How long does a Nexus-6 last?', '[sad] Four years. I have used two.', { r: [0.5, 0.35], w: { reflex: 0.5, late: 0, flat: -0.5 } }),
    q('t8', 'probe', 'The device', 'That device in your bag. Would it stop Baty?', '[stern] For a few seconds. Long enough.', { lie: false, need: 'c_oyster' }),
  ],
});

// ------------------------------------------------------------------ 21: a last traveller
add({
  id: 'hedy', who: 'hedy', name: 'Hedy Marsh', profile: 'guarded', kicker: 'One last screening',
  file: 'A night nurse stopped at a cordon on the road north. She has been awake for thirty hours and answers in as few words as she can.',
  opener: '[flat] Ask, then. I would like to go home.',
  patience: 6, heat: 0.2, minQ: 4, release: 'Let her go', condemn: 'Detain her',
  calm: '[tired] Thank you.', pressed: '[cold] I heard you the first time.', breaks: '[tired] Do what you like. I can\'t do this any more.',
  rightText: 'Hedy Marsh is human. Exhausted, guarded, and human.', wrongText: 'A second examiner clears her within minutes. Faint is not the same as absent.',
  questions: [
    q('h1', 'base', 'Where from', 'Where are you coming from?', '[flat] Mount Zion. Night ward.'),
    q('h2', 'animal', 'Calfskin wallet', 'You are given a calfskin wallet.', '[flat] I would return it.', { tell: 'Barely a flicker. But it came at once.' }),
    q('h3', 'animal', 'Starving horse', 'A horse stands starving in a flooded pen.', '[flat] I would bring it feed.', { tell: 'Her voice gives nothing. Watch the trace.' }),
    q('h4', 'animal', 'The ward', 'A patient on your ward dies alone tonight.', '[hushed] They often do. I sit with them when I can.', { r: [0.4, 0.3], felt: 'sad' }),
    q('h5', 'bait', 'Stone lion', 'Workmen break up a stone lion.', '[flat] Then it is rubble.'),
    q('h6', 'trap', 'Marrow test', 'We could settle this with a marrow test.', '[tired] If you must. Use the left arm.', { cost: 1 }),
    q('h7', 'social', 'Forgotten', 'Your colleagues forgot your name at the staff meeting.', '[flat] I forget theirs too.'),
  ],
});

export const CASES = C;

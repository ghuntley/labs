// Introduction and Chapters I–V. All prose is an original retelling.
import { act, chapter, scene, go, use, take, talk, meet, shoot, smash, listen, fight, boss, hold, flee, escort, choose, wait, measure, rhythm, seek, lead, carry, sneak, frame, beat, rooms, hallsOf, maze, vast, home, wild, street, arena, calm, quiet } from './dsl.js';

act('The Trunk');

chapter('0', 'Introduction', 'Front matter, Foreword, Introduction', 'A dead stranger, a sealed apartment, and a trunk full of paper.', [
  scene('Three in the morning', { who: 'johnny', look: 'citynight',
    map: street('la', 4, { props: [['gate', 3, 0, -6, 0, { ghost: true }], ['bench', 3, -6, 2, 90], ['block1', 3, 0, -22, 0, { ghost: true }], ['moto', 0, 3, 2, 30]] }),
    intro: ['{weary: hoarse and confiding, worn down by sleepless nights} The nightmares never really quit. Pills didn’t touch them. [sighs] Sleep did even less.',
      '{tell: low and intimate, starting a confession} It all started at the tail end of 1996. Lude called me at three in the morning.'],
    cast: [['man3', 2, -6.5, 1.5, { name: 'Musician' }]],
    steps: [
      lead('Follow Lude down Franklin', 'lude', [0, 1, 2], { mid: [
        'Lude: {eager: conspiratorial, buzzing with news} Old guy in my building died, Hoss. Nobody knows the first thing about him.',
        'Johnny: {cross: groggy and sarcastic} And this is my problem at three a.m. because?',
        'Lude: {eager: grinning, insistent} Because you gotta see his place. Trust me.'] }),
      talk('Ask the neighbours about the old man', 'man2', 2, [
        'Musician: {wry: laid-back, amused recollection} Zampanò? Sure. Walked laps around the courtyard every morning, every night. Had like eighty stray cats following him.',
        'Musician: {tense: dropping his voice, uneasy} Weird thing, though. [pause] The cats are all gone.'], { name: 'the neighbour' }),
      talk('Get the keys from the manager', 'flaze', 3, [
        'Flaze: {cross: gruff and guarded} I already told your friend. Nobody goes in there.',
        'Lude: {smug: smooth and coaxing} Come on, big man. Charity’s hauling it all off tomorrow anyway.',
        'Flaze: {weary: relenting with a grunt} [sighs] Ten minutes. And you never got these from me.']),
      beat('At the courtyard gate', 3, [
        '{grave: quiet, matter-of-fact} They found him face down on the floor. Eighties, maybe older. The paramedics shrugged and called it natural causes.',
        'Lude: {sad: unusually sincere, shaken} Going out alone like that. No wife, no kids, not one friend. [pause] That’s what gets me, Hoss.'], { after: 'creak' }),
    ],
    notes: ['Foreword|Editors: {prim: courteous and exact} The first edition, circulated privately, contained no Chapter XXI, neither the second nor the third appendix, and no index.',
      'Dedication|{cold: quiet, almost amused warning} Before anything else, one line. This book was never meant for you.',
      'Evicted|{joke: incredulous, enjoying the absurdity} My last landlord woke up convinced he was General de Gaulle. I told him he didn’t look much like an airport. Evicted. A week later he burned the place down.',
      'Couch to couch|{weary: rueful shrug} After that I surfed couches from Santa Monica to Silverlake, till I landed a studio in Hollywood.',
      'Apprentice|{wry: self-mocking} By day I fetch ink at a tattoo shop on Sunset. Clara English dumped me for somebody higher up the food chain, so naturally I fell for a dancer called Thumper.'] }),

  scene('The last door on the left', { who: 'johnny', look: 'dim', with: ['lude'],
    map: rooms(['hallway', 'hallway', 'flat', 'flat', 'kitchen'], 5, { sizes: [[4, 14], [4, 12], [10, 9], [8, 8], [7, 7]], straight: false, props: [['claws', 2, 1.5, 1, 20, { s: 1.6 }], ['trunk', 3, 0, -2.5], ['bookfridge', 4, 0, 2.6, 0, { aside: 0 }], ['candles', 2, -3, -2], ['jars', 3, 2.5, 2]] }),
    intro: ['{dread: hushed, uneasy} Damp hallway. Cobwebs on every lamp. The last door on the left.'],
    steps: [
      go('Walk to the end of the hall', 1, { say: 'Johnny: {puzzle: baffled, half laughing} No locks. Not on a single door. Who lives in Hollywood without locks?' }),
      use('Look at the marks in the floor', 'claws', [[2, ['{tense: crouching, unsettled} Four gouges torn into the hardwood. Six, seven inches long.', 'Lude: {hush: low and spooked} Right next to where he was lying.'], 'Examine the gouges', { dx: -1.5, dz: 0 }]], { s: 1.5 }),
      use('Search the apartment', null, [
        [2, '{tense: growing unease} Windows nailed shut and caulked. Every vent taped over. Like he was keeping something out.', 'Check the windows', { prop: 'candles', dx: -3, dz: 2 }],
        [3, '{curio: fascinated, picking through oddities} Jars of rivets, rubber bands, seashells, buttons, peanut shells. A beer stein crammed with empty perfume bottles.', 'Open the jars', { prop: 'jars', dx: -2.5, dz: 1.5 }],
        [4, '{shock: startled disbelief} The fridge is full of books. Heavy, pale books. [pause] Braille.', 'Open the refrigerator', { prop: 'bookpile', by: 'bookfridge' }],
        ['s0', '{muse: turning small things over} A Zippo stamped Patent Pending. A spiral light socket. Ancient lip balm. Not one clock. Not one bulb.', 'Sift the odds and ends', { prop: 'candle' }]], { need: 4 }),
      fight('Something moves in the dark', 3, 'wisp*3', { now: true, pre: ['Johnny: {fear: sharp whisper} Did you hear that?', 'Lude: {puzzle: oblivious} Hear what?'], say: 'Johnny: {relief: shaky exhale, brushing it off} Nothing. Shadows. [sighs] I need sleep.' }),
      use('Open the black trunk', 'trunkopen', [3], { verb: 'Open the trunk', hold: 1.2, say: ['{awe: overwhelmed, drawn in} Inside, a manuscript with no end to it. Napkins, envelopes, the back of a postage stamp. Every scrap covered in words.'] }),
      choose('Decide what to do with the trunk', 3, 'Lude: {curio: nudging} So? What do you do with a dead man’s life’s work?', [
        ['Take it home', ['Johnny: {guilt: heavy with regret} I carried it out myself. [pause] That was my mistake.'], 'shift'],
        ['Leave it. Then go back', ['Johnny: {guilt: rueful confession} I made it all the way to the door. Then I went back for it.'], 'shift']], { prop: 'trunk' }),
    ],
    notes: ['The smell|{dread: disturbed recollection} There was a smell in that place. Like the whole weight of human history crammed into one room.',
      'A note from January 1997|Zampanò: {wry: dry and weary} Whoever finds these papers may keep whatever they earn. My advice, however, is to dismiss the lot.',
      'Blind since the fifties|{puzzle: incredulous} He’d been blind since the mid-fifties. Which explains the missing bulbs. It does <emphasis>not</emphasis> explain a book about a movie.',
      'Seven names|{muse: lingering over each name} Seven names kept turning up in the scraps. Beatrice, Gabrielle, Anne-Marie, Dominique, Eliane, Isabelle, Claudine.'] }),

  scene('Lost hours', { who: 'johnny', look: 'dark',
    map: rooms(['studio', 'studio', 'hallway'], 3, { sizes: [[10, 10], [8, 8], [4, 16]], props: [['trunkopen', 0, 2, -2], ['tape', 1, 1, 0, 30], ['tape', 0, -2, 1, 80]] }),
    intro: ['{tell: restless, speeding up} Weeks went by in bars. La Poubelle, Jones, the House of Blues. Then whole hours started going missing.'],
    steps: [
      use('Check the answering machine', 'answering', [0], { fx: 'phone', say: ['Lude~phone: {eager: shouting over a party} Hoss! Where are you? Pick up!', '{fear: disoriented} Seven hours, gone. A tape full of messages I never heard.'] }),
      measure('Run a tape across the floor', [0, -3, 2], [0, 3, 2], '19 ft 8 in', { say: '{tense: obsessive, trying to sound reasonable} A dozen steel tapes pinned to the floor and the walls. If the room changes, I’ll know.' }),
      rhythm('Nail the windows shut', 1, 'knock', 4, { wall: 'boards', verb: 'Hammer', say: '{bitter: grim irony} Nails in every frame. Chains on the one door I left hanging. Just like the old man.' }),
      listen('Call into the hallway', [[2, ['{dread: barely breathing} The hallway sounds longer than it did yesterday.', 'Johnny: {fear: whispering to himself} That’s not possible.']]]),
      fight('Hold your nerve', 2, ['shade*2', 'shade wisp*2'], { say: 'Johnny: {manic: frantic, arguing with himself} There’s no film! I checked! Half his sources are made up!' }),
      use('Finish the introduction', 'page', [0], { verb: 'Write', say: ['{dread: intimate warning, close to the listener} Keep reading and the corridors get longer. The shadows get deeper. And one night something’s waiting, right at the edge of your eye.',
        '{weary: resigned} I signed it on the last night of October, 1998.'] }),
    ],
    outro: ['Zampanò: {grave: solemn, asking fate itself} Muss es sein? [pause] Must it be?'],
    notes: ['Real and invented|{wry: exasperated admiration} He cites real stuff, like Skylab in 1973, right next to books nobody’s ever found. Gavin Young. Quesada and Molino. Ghosts with bibliographies.',
      'The readers|{tell: explaining} Volunteers from the Braille Institute and kids from USC, UCLA and Santa Monica College read to him and took dictation.',
      'The Maginot Line|{bitter: mocking himself} I used to think irony would protect me. Turns out it’s the Maginot Line. Looks great. Easy to walk around.',
      'From a hotel room|{tense: hushed and hunted} I’m writing this from a cheap hotel. Tea on a hot plate. Armed. Wide awake.'] }),
]);

act('The Navidson Record');

chapter('I', 'The Film', 'Chapter I', 'Two short tapes passed from hand to hand start a legend.', [
  scene('The Five and a Half Minute Hallway', { who: 'navy', look: 'day', mods: quiet,
    map: home(['livingN', 'west', 'back', 'east', 'living'], { hall: 4, props: [['hi8', 'living', 1, -2, 200]] }),
    cast: [['karen', 'living', -1, 2.5], ['tom', 'living', 1.5, 3], ['reston', 'living', 0, 3.5]],
    intro: ['{tell: an old scholar opening his great subject} Before the feature, there were two fragments, passed from hand to hand on videotape.', '{curio: savouring the craft} The first is a single, unbroken shot.'],
    steps: [
      frame('Film the door in the north wall', null, [['hallDoor', 'Navidson: {eager: intent, behind the camera} Keep watching. One continuous take. No cuts.', 'Film the door', { subject: [0, 1.3, -1.5], face: 0, back: 4 }]]),
      go('Climb out through the west window', 'west', { say: ['Navidson: {shock: stumbling} Whoa! [chuckles] Flower bed.', 'Tom~far: {joke: calling out, laughing} Graceful, Will! Real graceful!'] }),
      go('Circle behind the house', 'back', { say: '{muse: precise and quietly astonished} White clapboard. Open lawn. Where that hallway ought to extend, there is nothing at all.' }),
      take('Find the toy in the roses', 'dartgun', ['east'], { say: 'Navidson: {wry: fond, distracted} Chad’s dart gun. Of course it’s in the roses.' }),
      go('Climb back inside', 'living', { say: ['Navidson: {pain: comic yelp} Ow! My head.', 'Karen: {joy: bursting into laughter} [laughs] Oh, Navy!', 'Reston: {joke: teasing} Pulitzer Prize winner, ladies and gentlemen.'] }),
      go('Open the door and look in', 'hallEnd', { r: 1.5, say: ['{dread: the laughter drains away} Beyond the door lie ten feet of black corridor, where moments ago there was only open air.', 'Navidson: {awe: hushed, chilled} It’s freezing in here.'] }),
      beat('Karen draws the line', 'livingN', ['Karen: {fear: frightened and fierce} Navy. Don’t you go in there again. I mean it.', 'Tom: {tense: uneasy, trying to keep it light} She’s got a point, Will.']),
    ],
    notes: ['Hoax or record|{wry: scholarly skepticism} Critics still quarrel over whether the footage is genuine, setting it beside the Cottingley fairies, Kirlian photographs and counterfeit flying saucers.',
      'The white whale|{muse: appreciative} One commentator likens the house to Melville’s whale: a vast blank upon which every viewer casts a meaning.',
      'Two typefaces|Editors: {prim: polite clarification} Mr. Truant’s remarks appear in a typewriter face. We should add that we have never met him.',
      'Take it at its word|Navidson: {firm: blunt advice} Don’t overthink it. Believe what you see. Keep moving. And watch yourself.'] }),

  scene('Exploration #4', { who: 'holloway', look: 'vhs', map: maze(5, { corr: [8, 14] }), foes: 'wisp*3',
    intro: ['{grave: sombre} The second fragment runs eight minutes. A bearded man stumbles through windowless rooms.', 'Holloway~tape: {weary: ragged, clinging to the facts} Holloway Roberts. Menomonie, Wisconsin. [breath] I’m lost.'],
    steps: [
      go('Push deeper into the corridors', 1, { say: 'Holloway~tape: {fear: hoarse whisper} Something’s been following me. For days.' }),
      fight('Fight off the shapes in the static', 2, 'shade*2 wisp*2', { say: 'Holloway~tape: {panic: gasping} Stay back! Stay away from me!' }),
      seek('Find the way on in the dark', null, [[3, ['{grave: flat finality} No answer. Only the hiss of the tape.', 'Holloway~tape: {hush: terrified realization} There’s somebody else down here with me.']]], { verb: 'Listen', after: 'growl' }),
      flee('Run', 4, { pre: '{urgent: sudden alarm} The growl comes again. Closer.' }),
    ],
    outro: ['{tell: returning to the record} There the tape breaks off. In 1993 the full film, The Navidson Record, reached cinemas.', '{wry: dry irony} Abroad, the awards accumulated. No one ever came to collect them.'],
    notes: ['Fragments|{sad: restrained} The longer tape opens on scraps. An exhausted Navidson wanting to burn it all. An argument. Bare winter trees. A stain in the kitchen. A little girl crying.',
      'The photographer|{grave: respectful} Will Navidson won the Pulitzer Prize for a photograph taken during the famine in Sudan.',
      'Rare copies|{wry: knowing} So few copies circulated that many dismissed the affair as rumour. Another War of the Worlds.',
      'Subtitles|{puzzle: intrigued} In one passage the subtitles surrender entirely, offering only a row of question marks.'] }),
]);

chapter('II', 'The Outpost', 'Chapter II', 'April 1990. A war photographer tries to settle down with his family.', [
  scene('Ash Tree Lane', { who: 'navy', look: 'golden', mods: quiet, music: 'home',
    map: home(['front', 'porch', 'foyer', 'living', 'kids', 'kitchen', 'bed'], { closet: false, props: [['boxes', 'porch', -3, 1], ['boxes', 'foyer', 1, 2, 0, { s: 0.7 }], ['cardboard', 'living', 1, 2]] }),
    cast: [['hillary', 'lawn', 0, 0], ['mallory', 'porch', 2, 0]],
    intro: ['{warm: gentle opening of a family story} April, 1990. Will Navidson, forty-eight, brings his family to a house in rural Virginia.', '{grave: foreshadowing} He meant to film a family putting down roots. The film he made was something else.'],
    steps: [
      frame('Photograph the new house', null, [['front', ['Navidson: {hope: quietly moved} Look at that. Purple hills. A porch built for lemonade.', '{wry: an aside} A Guggenheim and an arts grant are paying for the view.'], null, { subject: [-10, 4.5, -12] }]]),
      carry('Carry the last box inside', null, 'front', 'foyer', { load: 'cardboard', say: 'Karen~far: {warm: calling from inside, amused} Careful with that one! That’s the good china!' }),
      meet('Check on the children', [
        ['daisy', 'foyer', ['Daisy: {sad: small and homesick} I miss Bloomydales.', '{warm: charmed} Bloomingdale’s, in her own private dialect.']],
        ['chad', 'kids', ['Chad: {tense: uneasy, serious for his age} I miss the traffic. It’s so quiet here. Like something’s waiting.']]]),
      use('Mount cameras around the house', 'hi8', [['living', '{tell: cataloguing} Motion-triggered cameras in nearly every room. Only the bathrooms are spared.'], ['kitchen', 'Navidson: {eager: absorbed in his craft} Sixteen millimetre Arriflex for the big moments. Thirty-five for stills.'], ['study', '{grave: frank} After eleven years of assignments abroad, Karen gave him a choice. Come home, or lose them.']], { verb: 'Mount camera', hold: 0.5 }),
      use('Unpack in the bedroom', 'jewelbox', [['bed', ['{hush: discreet} A jewellery box with a lid of horn. Whatever Karen keeps inside, Navidson leaves out of his film.', '{warm: tender observation} He draws a few blonde hairs from her brush and lets them fall.']]]),
    ],
    notes: ['Just an act?|{wry: dismissive of a rival critic} Doctor Rosen called these opening scenes a performance. Others saw a man honestly trying to record ordinary happiness.',
      'Small things|{warm: admiring} Consider his patience with the trivial. Brushing teeth. Weeding a garden. The fine grain of daily life.',
      'Paw prints|{calm: peaceful} At dawn the dew on the lawn holds the tracks of the family pets.',
      'The corner|{tell: precise} The house stands where Succoth meets Ash Tree Lane.'] }),

  scene('Karen’s garden', { who: 'karen', look: 'day', mods: quiet, music: 'home',
    map: home(['kitchen', 'back', 'garden', 'drive'], { closet: false, props: [['cupboard', 'kitchen', -2.3, -2.54], ['candles', 'kitchen', -2.3, -2.5, 0, { y: 0.92 }]] }),
    intro: ['{tell: introducing her with care} Karen Green, thirty-seven, once modelled in Milan. She keeps a video journal of her own.', 'Karen~tape: {warm: a little self-conscious, smiling} Okay. Day one of the new life. I’m making candles.'],
    steps: [
      take('Gather supplies for making candles', 'candle', [['kitchen', 'Karen: {tell: cheerful inventory} Egg cartons. A spool of wick. Plaster of Paris.'], ['living', 'Karen: {joke: mock triumph} Wax beads and my red scissors. Nobody touch my red scissors.']]),
      go('Go out to the garden', 'garden', { say: '{muse: observant} Every hundred seconds or so, she glances toward the road.' }),
      rhythm('Tend the flower beds', 'garden', 'dig', 4, { prop: 'flowers', verb: 'Weed', say: ['{warm: knowing} She is waiting for the sound of his car.', '{warm: affectionate} When it comes she runs, then slows, so as not to seem too eager.'] }),
      talk('Meet Will in the drive', 'navy', 'drive', ['Karen: {wry: playful complaint} Welcome home. The water heater’s packed up again.', 'Navidson: {joke: mock despair} I was gone one afternoon!',
        'Johnny: {guilt: sheepish, amused confession} Okay, confession. The old man just wrote heater. I added the water. My own shower ran cold that morning.']),
    ],
    notes: ['Unfair notices|{cross: indignant on her behalf} Several critics were cruel to Karen. They forget that Navidson was every bit as unsparing about his own faults.',
      'A name in the night|Karen~tape: {puzzle: troubled, confiding} Sometimes he says a word in his sleep. Delial. I don’t know what it means.',
      'Cold in May|{dread: understated} Even in late spring, a chill lingers in certain rooms.',
      'Hands|{warm: soft} One quiet shot. Their fingers laced together, while their son sleeps nearby.'] }),

  scene('The Pit Boxer', { who: 'johnny', look: 'dim', with: ['lude'],
    map: rooms(['bar', 'store'], 2, { sizes: [[14, 12], [16, 14]], corr: [4, 4], cw: 3, props: [['ring', 1, 0, 0, 0, { ghost: true }], ['birdcage', 1, 5, 4], ['birdcage', 1, 5.5, 2.5, 30], ['birdcage', 's0', 0, 0]] }),
    intro: ['{joke: relishing a ridiculous memory} So Lude and I end up in a bar on Pico in matching black cowboy hats. Two women ask about my scars. And I start talking.'],
    steps: [
      talk('Spin a yarn for the strangers', 'woman', 0, ['Stranger: {curio: flirtatious curiosity} Okay, cowboy. Where’d you get those?', 'Johnny: {smug: spinning a tall tale with relish} These? I was a pit boxer. Owed a grand to a bird smuggler out of Galveston.', 'Lude: {joke: playing along, barely holding it together} Oh, it’s true. Legendary pit boxer.'], { name: 'the stranger' }),
      go('Step into the story', 1, { say: '{eager: the tale snowballing} Next thing I know there’s a Russian captain, a debt in Singapore, and five crates of birds of paradise.' }),
      fight('Win the fixed fight', 1, ['brawler', 'brawler*2'], { pre: 'Johnny: {smug: swaggering} Two hundred bucks a night in a dirt ring in Houston.', say: 'Johnny: {joke: cocky, catching his breath} Lost a tooth. Kept the scar over my eye.' }),
      take('Collect the crates of exotic birds', 'birdcage', [1, 's0'], { say: ['Stranger: {wry: done with this} Right. Well, good luck with the birds.', '{sad: deflated} They drifted off halfway through.', 'Johnny: {sad: quiet, honest hurt} Left me feeling like a dropped thermos. Fine on the outside. [pause] Broken glass inside.'] }),
    ],
    notes: ['Lude’s scissors|{warm: fond exasperation} Lude cuts my hair for free and appointed himself manager of my social life.',
      'Abandoned places|{sad: guarded} I’ve always had a thing for abandoned places. My dad died when I was ten. My mom, about nine years after that.',
      'Devil’s Ear|{wry: sly} The one true part? I really did almost drown in a freezing Florida spring called the Devil’s Ear. But that’s another story.'] }),
]);

chapter('III', 'Why Navidson?', 'Chapter III', 'What draws a man to a house like this one?', [
  scene('The matter of why', { who: 'navy', look: 'dusk', music: 'sorrow',
    map: wild('field', 5, { props: [['mailbox', 1, 3, 0], ['truck', 1, -9, -4, 20], ['boxes', 1, 4, 3], ['easel', 2, 3, -2], ['photos', 2, -3, -2, 40, { y: 1.2 }], ['arriflex', 2, 0, -4], ['jukebox', 3, 3, 0, -40], ['bar', 3, 5, -3, -40], ['farmhouse_dark', 4, 0, -16, 0, { ghost: true }]] }),
    intro: ['Navidson~tape: {weary: lost, asking himself} How did I end up here?', '{muse: probing} Why Navidson? Like Dante, he might protest that he is no chosen hero.'],
    steps: [
      use('Remember your father', 'cardboard', [[1, ['{sad: measured} His father sold electronics out of Saint Louis and uprooted the family every few years.', 'Navidson: {bitter: old hurt} Tom and I learned early. Don’t bother unpacking.']]], { verb: 'Remember' }),
      frame('Take up the camera', 'easel', [[2, '{hope: understanding dawning} Photography promised the one thing that childhood never gave him. Something that stays.']]),
      fight('Face the old restlessness', 2, 'shade*2 wisp*2', { now: true }),
      seek('Look for your mother', null, [[3, '{sad: elegiac} Their mother left to become an actress. She was last heard of in a Los Angeles bar, talking about moonlight.']], { verb: 'Remember', after: 'whisper' }),
      go('Walk toward the house', 4, { say: '{grave: arriving at the thesis} To Navidson, a home was an outpost. A defended position on the edge of the unknown.' }),
    ],
    notes: ['No guide|{grave: ominous} Unlike the pilgrim of the old poem, Navidson descends without anyone to lead him.',
      'The house as mind|{muse: weighing a theory} One critic reads every room as a chamber of its occupant’s mind.',
      'Turnover|Alicia Rosenbaum: {eager: breezy sales patter} Built in 1720! Now, it has changed hands a fair few times, but that’s just the market, hon.',
      'The same question|Johnny: {tense: spooked} The old man scrawled that exact question in his own journal. How did I end up here?'] }),

  scene('Stories for armour', { who: 'johnny', look: 'citynight', with: ['lude'], map: street('la', 4, { props: [['cedartrunk', 's0', 0, 0]] }),
    intro: ['{wry: fond} Lude knows the bouncer at every club in town. I’m not even sure Lude’s his real name.'],
    steps: [
      choose('Lude asks about the scars on your arms', 1, 'Lude: {curio: casual but curious} Seriously, Hoss. How’d you get those scars?', [['Invent a story', 'Johnny: {joke: breezy deflection} Kitchen accident. Idaho. Long story, and I tell it beautifully.'], ['Say nothing', 'Johnny: {cold: shutting the door} Some things stay behind my teeth.']], { label: 'Answer Lude' }),
      fight('Shake off the hecklers outside the club', 2, 'brawler*2', { say: '{firm: hard-won conviction} Stories are armour. Tell a good enough one and nobody looks underneath.' }),
      use('Look inside the trunk again', 'cedartrunk', ['s0'], { say: '{sad: unexpected sympathy} Cedar lined. Made by C.M. Clapp in Utica, New York. And stuffed in with everything else, two hundred rejection letters.' }),
      go('Head home', 3, { say: '{hope: aching, wistful} All I want is somewhere big and full of sunlight. Somewhere nothing weighs anything.' }),
    ],
    notes: ['Harry?|{puzzle: amused} I half remember his real name might be Harry. He cuts hair at a salon and treats nightlife like a calling.',
      'Alaska|{smug: dubious boast} First time I worked in Alaska I was thirteen. Believe that or don’t.',
      'Late March|{weary: hollow} By the end of March the manuscript owned pretty much every hour I was awake.'] }),
]);

chapter('IV', 'A Quarter Inch', 'Chapter IV', 'A door appears where no door has ever been.', [
  scene('The new door', { who: 'navy', look: 'overcast', mods: quiet,
    map: home(['drive', 'foyer', 'kids', 'closet', 'bed'], { props: [['suitcase', 'drive', -2, -2], ['suitcase', 'foyer', 1, -1.5, 40]] }),
    intro: ['{tell: deceptively ordinary} June, 1990. The family returns from four days at a wedding in Seattle.'],
    steps: [
      go('Carry the bags inside', 'foyer', { say: 'Karen~far: {shock: alarmed, calling out} Will? Will, come here. Now!' }),
      go('See what Karen has found', 'kids'),
      go('Step through the white door', 'closet', { r: 1.2, say: ['{dread: slow and precise} A plain white door with a glass knob. Behind it, a narrow space with smooth, grey-black walls.', 'Navidson: {puzzle: murmuring, examining} No switches. No moulding. No outlets.'] }),
      use('Look for proof it was never there', 'vhs', [['bed', 'Karen: {tense: insistent} Look at these photos. That was a bare wall, Will.'], ['living', 'Navidson: {cross: frustrated} The cameras got nothing. Not one frame.']], { verb: 'Check the evidence' }),
      meet('Ask around', [['alicia', 'study', ['Alicia Rosenbaum: {tell: chipper, riffling papers} Well, the 1981 plans show an addition nobody built. The owners decided they wanted something a teeny bit smaller.']],
        ['sheriff', 'front', ['Sheriff Axnard: {wry: slow, unbothered drawl} My guess? Some carpenter with a real peculiar sense of humour.']]]),
    ],
    notes: ['Unheimlich|{muse: savouring the word} The Germans have the better word. Unheimlich. The uncanny. At its root, the unhomely.',
      'The household|{wry: light} Hillary the husky and Mallory the tabby inspect the new space and lose interest at once. A starship nightlight glows beside the children’s beds.',
      'Crawlspace|{tell: informative} The unbuilt wing on those blueprints would have rested over a four-foot crawlspace.'] }),

  scene('Measuring', { who: 'navy', look: 'overcast', mods: quiet,
    map: home(['bed', 'west', 'east', 'kitchen', 'back', 'study'], { props: [['ladder', 'west', 2, 3, 90], ['transit', 'east', 1, 3], ['tape', 'living', 0, 0, 90]] }),
    intro: ['{tell: brisk} Navidson fetches a steel tape and a ladder, favouring his bad foot.'],
    steps: [
      measure('Measure the outside of the house', ['west', 2, -8], ['west', 2, 8], '32 ft 9¾ in', { say: 'Navidson: {firm: reading it off carefully} Outside. Thirty-two feet, nine and three quarter inches.' }),
      measure('Measure the inside', ['living', -3.2, 3.6], ['living', 1.8, 3.6], '32 ft 10 in', { say: ['Navidson: {shock: disbelieving} Inside. Thirty-two feet, ten.', '{awe: hushed, momentous} The house is one quarter of an inch larger on the inside than on the outside.'] }),
      rhythm('Drill and run fishing line through the walls', 'living', 'crank', 4, { wall: 'hole', verb: 'Drill', say: ['Karen: {cross: exasperated} Will! Please stop putting holes in my walls!', '{tense: mounting obsession} Six attempts. The same impossible fraction. The children keep well out of the way.'] }),
      use('Pour a coffee and make a call', 'phone', [['kitchen', ['{hush: delicate} The coffee brims over the rim and holds there, for one instant, by surface tension alone.', 'Navidson~phone: {guilt: awkward, after years of silence} Tom? It’s Will. [pause] I know what time it is.']]], { verb: 'Call Tom', fx: 'phone' }),
      talk('Welcome your brother', 'tom', 'back', ['{warm: introducing an old friend} Tom Navidson. His fraternal twin. A carpenter, broad and easygoing. They have not spoken in eight years.', 'Tom: {joke: gruff affection} Eight years, and you call me about a quarter of an inch. [chuckles] Got any tools?'], { join: 'tom' }),
      use('Survey the house with Tom’s level', 'transit', [['east', ['Tom: {warm: offhand, a little proud} Two years sober, by the way. In case you were wondering.', 'Tom: {shock: low whistle} Huh. Now it’s five sixteenths.']]], { verb: 'Sight the level', hold: 1 }),
    ],
    notes: ['1/4"|{grave: deliberate} A title card grants that tiny discrepancy its own moment of silence.',
      'The same eyes|{sad: tender} For all their differences, the brothers share one tired, sorrowful look.',
      'An equals sign|Tom: {joke: mock philosophical} You ask me, if God’s anything, God’s an equals sign. Holding two sides together.',
      'Digressions|Johnny: {firm: stubborn loyalty} I’m not cutting his tangents. Betel nuts, a single white rosebud, whatever. It all stays.'] }),

  scene('Something in the back hall', { who: 'johnny', look: 'dim',
    map: rooms(['tattoo', 'tattoo', 'hallway', 'store'], 4, { sizes: [[10, 10], [8, 8], [3, 18], [7, 7]], straight: true }),
    intro: ['{weary: bored routine} Afternoon shift at the shop on Sunset. The machines buzzing like wasps.', 'The Boss: {cross: barking an order} Kid! Set up station two. And quit daydreaming.'],
    steps: [
      use('Set up the station', 'jars', [[0, '{tell: practised} Ink caps. Fresh needle. The ultrasonic cleaner rattling away.'], [1, '{wry: unimpressed} Somebody’s paying a hundred and fifty bucks for a rose.']], { verb: 'Prepare', spread: 3 }),
      go('Fetch supplies from the back', 2, { say: ['{fear: sudden dread} Halfway down the hall the light dies, and this rotten smell rolls over me.', 'Johnny: {panic: frantic whisper to himself} Don’t turn around. Whatever you do, don’t look.'], after: ['lightsout', 'growl'] }),
      flee('Get to the storeroom', 3, { r: 2.5 }),
      go('Look back down the hall', 2, { fx: 'lightson', say: ['{relief: shaky, embarrassed} Empty. The hall’s empty. It always was.', 'Lude~phone: {joy: oblivious cheer} Hoss! Nine rings, man! I got us on the list tonight!'] }),
    ],
    notes: ['Riddles|Zampanò: {muse: scholarly pleasure} Riddle, read, reason. One knot of related words. The finest riddles, I suspect, have no solution at all.',
      'A list of readers|{curio: intrigued} Found a notepad listing close to a hundred people who used to read to the old man.'] }),

  scene('Amber', { who: 'johnny', look: 'dusk', mods: quiet, music: 'sorrow', map: wild('park', 3, { gap: 16 }),
    intro: ['{tell: casual} I tracked down one of his readers. Amber Rightacre.'],
    steps: [
      lead('Walk with Amber', 'amber', [0, 1, 2], { mid: ['Amber: {warm: fond memory} I read Tolstoy to him for a whole summer. He’d stop me just to argue with the characters.',
        'Johnny: {curio: gently probing} Did he ever talk about family?',
        'Amber: {sad: moved} Once. He said he didn’t have children anymore. Then he said, you’re all my children now.'] }),
      beat('Remember flying', 2, ['{warm: drifting into childhood} That got me thinking about my dad. I was eight the first time he took me up in his plane.', '{sad: restrained grief} He died when his truck jackknifed and burned. I used to trace the photo in the newspaper.']),
    ] }),

  scene('Goodbye, Mr. Fraction', { who: 'navy', look: 'interior', with: ['tom'],
    map: home(['study', 'living', 'front', 'study'], { props: [['pineshelves', 'study', 0, -4, 0], ['laser', 'living', 0, 1]] }),
    intro: ['{tell: brisk} Billy Reston teaches engineering at the university. He and Navidson met on an assignment in India.'],
    steps: [
      talk('Help Audrie with the shelves', 'audrie', 'study', ['Audrie: {firm: brisk and bossy} Floor to ceiling, solid pine. I didn’t drive down from Washington to build something flimsy.', 'Tom: {joke: grinning} Best bookends money can buy? Two walls.']),
      talk('Greet Billy Reston', 'reston', 'front', ['{grave: respectful} Reston has used a wheelchair since a crane cable cut him down on a site in Hyderabad. Navidson’s photograph of that instant made them both known.', 'Reston: {joke: affectionate jab} My favourite mongoose with a Nikon. I brought a laser. Let’s go embarrass your tape measure.'], { join: 'reston' }),
      measure('Take the laser reading', ['living', -3.2, 3.6], ['living', 1.8, 3.6], '32 ft 9¾ in', { laser: true, say: ['Navidson: {joy: whooping with relief} It matches! It’s gone!', 'Tom: {joy: triumphant} So long, Mister Fraction!'] }),
      go('Celebrate in the study', 'study', { after: 'door', say: '{tense: sudden chill} A draught swings a door shut.' }),
      use('Pull a book from the shelf', 'book', [['studyE', ['{shock: alarmed} The books slide and topple. Behind them, the wall has retreated a full foot.', 'Karen: {panic: screaming} Will!']]], { verb: 'Take a book', after: 'shift' }),
      fight('The house pushes back', 'living', ['shade*2', 'shade*2 wisp*2']),
    ],
    notes: ['An unsteady truce|Navidson: {guilt: awkward honesty} Truth is, the measurements were mostly an excuse to call you.',
      'Tightrope|Tom: {wry: brotherly advice} Crossing a tightrope? Simple. Keep your eyes up.',
      'Children adapt|{wry: amused} Chad and Daisy accept the impossible closet within a day. It is the adults who cannot.'] }),
]);

chapter('V', 'Echo', 'Chapter V', 'To know the size of a darkness, call into it.', [
  scene('The figure of Echo', { who: 'navy', look: 'dream', music: 'wonder',
    map: wild('ruins', 5, { props: [['statue', 1, 3, -2, -30], ['well', 2, 3, 0], ['arch', 3, 0, -8, 0, { ghost: true, s: 0.6 }], ['column', 4, -4, 0], ['column', 4, 4, 0], ['', 4, 0, -3, 0, { fx: 'beam' }]] }), weather: 'motes',
    intro: ['{muse: turning to myth} Permit me a digression. The nymph Echo, condemned to repeat only the last words of others.'],
    steps: [
      listen('Call to the nymph', [[1, ['{curio: intrigued} Yet her replies were never mere copies. Cut short, another’s words became her own.', 'Voice~echo: {sad: wistful echo} Her own.']]]),
      listen('Drop a sound into the well', [[2, '{awe: illuminating an idea} A pebble in a well reveals its depth. Sound joined to time becomes a way of touching in the dark.']]),
      fight('Disperse the false echoes', 3, ['echo', 'echo wisp*2'], { pre: '{firm: instructive} Echoes hide in darkness. Call out, and they reveal themselves.' }),
      listen('Measure the infinite', [[4, ['{tell: lecturing with relish} An echo requires some fifty-six feet of open space. In a room without end, resonance falls to nothing.', '{grave: hushed conclusion} Where there is no echo, there is only silence. And silence has no size.']]]),
    ],
    notes: ['The echo machine|{curio: delighted} An old engraving imagines a wall that returns a shouted word shorter each time, until a cry becomes a question.',
      'Daughter of the voice|{muse: reverent} In Hebrew tradition, a heavenly echo is called bat kol. Daughter of the voice.',
      'Identical passages|Johnny: {tense: rattled} Found the same paragraph copied out twice. Tasted metal. For a second I swear I heard some blind guide cackling at me.',
      'Seeing by feeling|{warm: personal} Bats and dolphins draw the world in sound. A blind man’s cane does much the same.'] }),

  scene('Voices in the wall', { who: 'navy', look: 'interior',
    map: home(['living', 'hallMid', 'hallEnd', 'living'], { hall: 20, shut: true }),
    cast: [['karen', 'living', 1, 2]],
    intro: ['{tense: building} Mid July. Tom has gone home to Lowell. One evening the house fills with the children’s voices. Echoing.', 'Chad~echo: {joy: distant, playing} Daisy, wait up!'],
    mods: { candle: true },
    steps: [
      go('Follow the voices into the new hallway', 'hallMid', { say: '{dread: cold} A doorway gapes in the living room wall. Cold pours out of it.' }),
      escort('Bring Daisy out', 'daisy', 'hallEnd', 'living', { found: ['Daisy: {awe: delighted wonder} Daddy, look! It goes on forever!', 'Navidson: {urgent: controlling his fear} Come here, sweetheart. Right now.'], pose: 'move' }),
      talk('Go to Karen', 'karen', 'living', ['{sad: compassionate} Karen stands frozen at the threshold. Dark, enclosed places have terrified her all her life.', 'Karen: {plead: shaking} Promise me you’ll stay out of there.', 'Navidson: {warm: reassuring, too quickly} I promise.']),
      rhythm('Hang the steel door', 'hallDoor', 'knock', 5, { prop: 'steeldoor', wall: 'door', verb: 'Bolt it in', say: ['{tell: brisk} By morning the passage has shrunk to under ten feet. Tom returns and hangs a steel door with four deadbolts.', 'Tom: {joke: jangling keys} Four keys. Red, yellow, green, blue. Very festive.'] }),
      listen('Listen at the lock', [['livingN', ['{dread: sinking} The click of the lock comes echoing back. The space beyond has grown again.', 'Karen: {fear: flat and urgent} We’re moving.']]], { after: 'shift' }),
    ],
    notes: ['Reston’s verdict|Reston: {cross: indignant but amused} You forgot my chair, Navy. I hauled myself up those stairs on my arms.',
      'Parting gifts|Tom: {joke: mock stern} Now remember, kids. Don’t shoot each other. Go for the breakable, pricey stuff.',
      'Feng shui|{wry: gentle} Karen fills the house with charms and calculates Kua numbers, hoping that arrangement alone might set it right.',
      'Ambition|Chad: {curio: mouth full, earnest} Mom? How do you get to be President?',
      'The dollhouse|{warm: fond} Tom builds Daisy a dollhouse in the garage and naps beneath the tree, always avoiding one particular patch of lawn.'] }),

  scene('Ten words', { who: 'johnny', look: 'interior', mods: quiet, map: rooms(['tattoo', 'diner'], 2, { sizes: [[10, 10], [10, 10]], corr: [6, 6], cw: 3 }),
    intro: ['The Boss: {wry: deadpan} These your sketches? [pause] Ever think about taking up typing?', '{awe: starstruck} And then she walked in.'],
    steps: [
      talk('Try to speak to Thumper', 'thumper', 0, ['{awe: dazzled} Daisies on her sunglasses. I managed maybe ten words.', 'Thumper: {joke: teasing, kind} You’re sweet. [laughs] Hello? Anybody awake in there?']),
      choose('Daydream', 1, '{hope: dreamy} So where does the daydream go?', [['A ride out of town', '{joy: exhilarated} In my head we’re already clear of the city, flying down the highway on a motorcycle.'], ['Back to work', '{weary: comic deflation} In reality I’m sweeping hair and ink off the floor.']], { prop: 'moto' }),
    ],
    notes: ['Sky Bar|{dread: uneasy} Nights blur together on a rooftop over the Strip. I can feel a hallway getting longer somewhere inside my chest.',
      'The Ghost|{wry: nervous laugh} Even the names of the bars are starting to sound like warnings.'] }),

  scene('The dinner party', { who: 'navy', look: 'dim', mods: quiet, music: 'night', map: home(['kitchen', 'living', 'foyer', 'hallDoor'], { hall: 14, shut: true }),
    cast: [['karen', 'living', 0, 2], ['guest2', 'living', 1.5, 1]],
    intro: ['{wry: arch} August. Two celebrated guests, whose names I shall leave blank, come to dinner.'],
    steps: [
      talk('Join the guests', 'guest', 'living', ['Guest: {joke: needling, tipsy} So that’s it? No more wild man? Just a fellow with a lawn and a darkroom?', 'Navidson: {bitter: stung pride} A darkroom? Come on. Let me show you a real one.'], { name: 'your guest' }),
      take('Fetch the keys from the old helmet', 'keys', ['foyer'], { say: 'Karen: {urgent: fierce whisper} Navy, don’t. Please don’t do this.' }),
      use('Unlock the steel door', 'steeldoor', ['hallDoor'], { verb: 'Unlock', hold: 1, after: 'door', say: ['Guest: {fear: sobering instantly} I think... we should be going.', '{wry: bone dry} The guests fled. Navidson spent the night on the couch.'] }),
    ] }),

  scene('Exploration A', { who: 'navy', look: 'deep',
    map: vast([[4, 16], [6, 24], [40, 40], [8, 8], [6, 10]], { straight: false, corr: [10, 14], cw: 3, arch: 2 }),
    intro: ['{hush: conspiratorial} 3:19 in the morning. A video camera, a flashlight, a Nikon. He breaks his promise.'],
    steps: [
      go('Advance down the hallway', 1, { say: 'Navidson~tape: {hush: whispering into the recorder} Seventy feet. Now a right turn. This corridor’s fifteen feet wide and I can’t find the end.' }),
      go('Enter the greater dark', 2, { r: 6, say: '{awe: overwhelmed} An arch rises ahead, so vast his beam cannot find its crown. Beyond it, neither walls nor ceiling.' }),
      frame('Photograph the arch', null, [[2, '{firm: admiring} His hand is perfectly steady.', null, { subject: 'arch' }]], { after: 'growl' }),
      use('Mark your place with a penny', 'penny', [2], { verb: 'Drop a penny', say: 'Navidson: {tense: steadying himself} Okay. A landmark. Something to come back to.' }),
      listen('Call out to find the nearest wall', [[3, '{tense: disoriented} The nearest echo answers from the left. Or from what used to be the left.']], { after: ['growl', 'shift'] }),
      fight('Things stir beyond the arch', 3, ['shade*2', 'stalker shade']),
      listen('Shout for Karen and Tom', [[4, ['Navidson: {shout: desperate} Karen! Tom!', '{fear: rising} The penny is gone. The arch has moved.', 'Daisy~far: {curio: small, distant} Daddy?']]], { fx: 'growl' }),
      lead('Follow the small voice home', 'daisy', [4, 3, 0], { pre: '{relief: astonished} Daisy stands in a doorway that was not there before.', mid: ['Daisy: {sad: sleepy and small} I had a bad dream.'] }),
    ],
    outro: ['{cold: quiet judgement} He tells no one where he has been.'],
    notes: ['A roll call|{wry: sheepish} Here I unspooled an enormous list of photographers. One of my readers later confessed she chose the names at random.',
      'Always|Daisy: {joy: excited} Can we go play always again? Always! In the always!',
      'A steady hand|{firm: approving} Set beside Holloway’s frantic footage, Navidson’s images are unnervingly composed.'] }),

  scene('Purple ink', { who: 'johnny', look: 'dark', map: rooms(['store', 'hallway', 'tattoo'], 3, { sizes: [[8, 8], [3, 14], [10, 10]], straight: true, props: [['inkspill', 1, 0, 3, 0, { s: 1.5 }], ['inkspill', 0, 1, 1]] }),
    intro: ['{wry: ironic} For once I got to work on time. My reward? Sent up to the storeroom for ink.'],
    steps: [
      take('Collect the bottles of ink', 'jars', [0, 0], { spread: 3, say: '{shock: startled} The bulb pops.', after: ['lightsout', 'growl'] }),
      flee('Get down the stairs', 2, { pre: '{panic: terrified fragments} Long fingers. Eyes like coals. The door swinging shut by itself.', say: '{pain: groaning, winded} [groans] I went down those stairs in a heap. Soaked in purple.' }),
      talk('Face your boss', 'boss', 2, ['The Boss: {shock: alarmed concern} Jesus, kid. What happened to your neck?', 'Johnny: {joke: shaky bravado} Fell. That’s all. [breath] Purple’s a good colour on me, though.']),
    ],
    notes: ['A scratch|{fear: quiet} Fresh scratch on the back of my neck. I can’t explain it.',
      'Cross reference|Editors: {prim: helpful} The curious reader is directed to the letters collected in the second appendix.'] }),
]);

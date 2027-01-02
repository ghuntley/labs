// Chapters XXI–XXIII and the Exhibits.
import { act, chapter, scene, go, use, take, talk, meet, shoot, smash, listen, fight, boss, hold, flee, escort, choose, wait, measure, rhythm, seek, lead, carry, sneak, frame, beat, rooms, hallsOf, maze, vast, home, wild, street, arena, calm, quiet } from './dsl.js';

chapter('XXI', 'Nightmares', 'Chapter XXI', 'Johnny’s journal, out of order, across the country and back.', [
  scene('October 25, 1998', { who: 'johnny', look: 'dark', music: 'sorrow',
    map: rooms(['motel', 'hallway', 'motel'], 3, { sizes: [[10, 10], [4, 16], [10, 10]], dim: 0.5, props: [['hotplate', 0, 2, -2, 0, { s: 2 }], ['moto', 's0', 0, 0, 60, { tint: '#202020' }]] }),
    intro: ['{flat: stunned, barely audible} Lude’s dead.', '{grief: halting} He never really came back from that beating. One night before dawn he took his bike out way too fast.'],
    steps: [
      use('Try to burn the pages', 'paperstack', [[0, '{manic: desperate} Six boxes of matches. I hold every flame a quarter inch from the paper, and I can’t close the gap.']], { verb: 'Strike a match', hold: 1.2 }),
      use('Heat soup on the hot plate', 'thermos', [[0, '{dread: hollow} Everybody in this place screams in their sleep. This isn’t a hotel. It’s an asylum.', null, { dx: -2, dz: 1 }]], { verb: 'Eat' }),
      fight('Open the door to it', 0, ['shade*3', 'stalker*2 echo'], { now: true, fx: 'door', say: '{cold: eerie calm} I’m not scared anymore. Whatever’s haunting this place, it’s always been me.' }),
      go('Walk out at dawn', 1, { say: '{weary: shivering} Days sleeping under benches. Scribbling in the margins of somebody’s Dante.' }),
      take('Find the Polaroids', 'polaroids', [[2, '{puzzle: disoriented} Polaroids of houses. Did I take these?'], [2, '{tense: unsettled} And a journal. Looks like my handwriting. First entry, May first.', null, { prop: 'book' }]], { spread: 3 }),
    ],
    notes: ['Possess|{manic: obsessive} Possess. Can’t shake the word. What do you own? And what owns you?',
      'A mountaintop|Zampanò: {muse: contemplative} A climber upon Everest, sensing that something lay beyond the summit he had won.'] }),

  scene('No Ash Tree Lane', { who: 'johnny', look: 'overcast',
    map: wild('swamp', 6, { gap: 20, xs: [34, 42, 49, 40, 32, 31], vista: [[[2, 6, 0], 40, -15, 12]], props: [['cat', 0, 2, -5, 200, { tint: '#777777', s: 1.4 }], ['boat', 1, 22, -6, 0, { y: -1.1, abs: true, ghost: true }], ['galleon', 2, 40, -14, 20, { y: -1, abs: true, ghost: true, extra: { aloft: true } }], ['vitrine', 3, 2, 0], ['vitrine', 3, -2.5, -1, 40], ['cabin', 4, -8, 0, 90], ['rotunda', 5, 0, -22, 0, { s: 0.8 }]] }),
    intro: ['{bitter: weary} May first. Nobody in Virginia’s ever heard of Zampanò or the Navidsons. There’s no Ash Tree Lane.'],
    steps: [
      go('Route 636', 1, { say: '{sad: quiet} A big grey cat sitting by the road where another one got hit. Every time I pass, it’s still there.' }),
      go('Cross on the Jamestown ferry', 2, { say: '{sad: overcome} Out on the water something terribly sad came over me.' }),
      talk('Ask about the starving time', 'ghost', 3, ['Johnny: {cross: demanding} Where’s the starving time? Where’s the famine?', 'Docent: {calm: dreamy, kindly} Why, it’s right here, dear.', '{fear: unnerved} I couldn’t see what she meant. Besides, there was no docent.'], { name: 'the docent', after: 'hide:ghost' }),
      fight('What the glass cases leave out', 3, ['echo*2', 'shade*3'], { now: true }),
      talk('Question the costumed interpreter', 'woman2', 4, ['Interpreter: {eager: rehearsed delight} Did you know? Numerous poltergeists have been reported at the Randolph house!', 'Johnny: {manic: mocking} Ever had a bottomless staircase tear open the middle of your own house?', '{wry: flat} Somebody asked me to leave.'], { name: 'the interpreter' }),
      go('Monticello', 5, { r: 5, say: ['{puzzle: dawning} I’ve been chasing the wrong history.', '{sad: moved realization} My mother’s been here the whole time. In every place I’ve stopped. Between every line.'] }),
    ],
    notes: ['Richmond and Charlottesville|{wry: tired} A raven in Richmond. Nobody at the engineering school knows Reston. I steer clear of room thirteen.',
      'Forgotten meals|{weary: rueful} Thought I was dying outside a tavern. Turned out I hadn’t eaten in over a day.'] }),

  scene('The Whale', { who: 'johnny', look: 'dark',
    map: hallsOf(['ruin', 'asylum', 'office', 'asylum', 'ruin'], 5, { size: [9, 12], corrStyle: 'asylum', sides: 3, jitter: true, props: [['bedsprings', 4, 2.5, -2], ['ivy', 4, 0, -4.3, 0, { s: 1.5, light: 'BLUE', lr: 10 }]] }),
    foes: 'wisp*4 shade*2',
    intro: ['{bitter: uneasy} May fourth. Kent, Ohio. Nine years to the day. Every number I add up comes out nine.', '{sad: flat} Dad always called the institute the Whale. It’s been closed for five years.'],
    steps: [
      smash('Break through the fence', 'barricade', [[1, '{tense: hushed} Every window smashed. Broken glass all down the corridors.']], { hits: 2, s: 0.7 }),
      use('Read the graffiti in the Director’s office', 'wallnotes', [[2, '{cold: reading aloud} Welcome to the Ice House.']], { verb: 'Read' }),
      go('Search the identical rooms', 3, { say: '{puzzle: pained} Every room looks familiar. None of them is quite right.' }),
      fight('The old fear', 3, ['stalker*3', 'keeper wisp*3'], { now: true }),
      seek('Find her room', null, [[4, '{grief: hushed recognition} That tree outside, wrapped in vines. This is it. The bedsprings rusting like a shipwreck.', 'Remember']]),
      wait('Wait through the night', 4, 8, { pre: '{hope: fragile} I took a seat and waited, hoping she would come looking.', say: '{sad: empty} She never came. Morning showed up like any other day.' }),
    ],
    notes: ['The lumberyard|{sad: guarded} My childhood home’s a lumberyard now. Standing there, I remembered how I got these scars. And that roar.',
      'Unseen dreams|{fear: low} By July my nightmares had no pictures left. Just black, and screaming getting closer.'] }),

  scene('A recovery', { who: 'johnny', look: 'golden', mods: quiet, music: 'home',
    map: wild('alaska', 4, { xs: [30, 34, 46, 38], clear: 8, vista: [[[2, 4, -2], 60, -40, 14], [[2, 4, -2], 60, 0, 10]], props: [['bathtub', 1, 2, 0, 0, { fx: 'mist', fs: 0.5 }], ['bathtub', 1, -2.5, 1, 40], ['archbridge', 2, 90, -45, 62, { y: 24, s: 0.9, ghost: true, abs: true, extra: { aloft: true } }], ['eagle', 2, 22, -11, 0, { y: 6, s: 2.4, extra: { soar: 4, soarV: 0.4 } }], ['sedan', 3, -3, -2, 150, { tint: '#4a4a50' }]] }),
    intro: ['{warm: suspiciously pleasant} September. Seattle. An old friend of mine, a pediatrician, took me in.'],
    steps: [
      meet('Soak in the mineral baths on Orcas Island', [['doctor', 1, 'Doc: {warm: reassuring} Stay as long as you need. We’ll get you back on your feet.', { name: 'Doc' }], ['critic2', 1, '{calm: content} His wife’s a doctor too. They listened to everything.', { name: 'Doc’s wife' }]]),
      go('Sleep through the night for once', 's0', { say: '{joy: too bright} The nightmares are gone. Just like that. It’s a miracle.' }),
      frame('Watch the eagle at Deception Pass', null, [[2, '{awe: serene} A bald eagle glided right under the bridge. Nobody said a word.', null, { dx: 5, dz: -3, subject: 'eagle' }]]),
      use('Open the trunk in Portland', null, [[3, ['{cold: flat} No pills. Just the guns I said I’d gotten rid of.', '{bitter: scoffing} Did you actually buy that? I made it all up. I don’t have any doctor friends.', '{sad: aching honesty} I just wanted to believe, for two lousy hours, that somebody like that would help me.']]], { verb: 'Open', after: 'black' }),
    ],
    notes: ['Los Gatos|{awe: eerie} Stared at the stars so long the whole forest filled up with cats’ eyes. All of them waiting.',
      'Back in Los Angeles|{weary: resigned} October. Got the book back, sold the car, took a cheap room. Thumper asked me to dinner. And then the journal circles back to Lude.'] }),

  scene('Goodbye', { who: 'johnny', look: 'citynight', mods: quiet, music: 'sorrow',
    map: street('la', 4, { props: [['airliner', 3, 20, -30, 200, { y: 30, ghost: true, extra: { far: true } }], ['bus', 3, -7, -8, 180, { tint: '#8a8a90' }]] }),
    intro: ['{calm: resolved} November. I pawned the guns, copied the manuscript, and mailed it off.'],
    steps: [
      use('Mail the copies', 'mailbox', [[1, '{muse: uncertain} No idea where they’ll end up.']], { verb: 'Mail' }),
      talk('Say goodbye to Thumper', 'thumper', 2, ['Thumper: {warm: touched} The necklace? I never take it off.', 'Johnny: {guilt: gentle} Sorry I missed dinner.', '{warm: moved} That night, finally, she told me her real name.', 'Thumper: {warm: softly} Keep in touch, okay?', '{sad: peaceful} I kissed her on the cheek while planes roared overhead.']),
      go('Catch the bus into the desert', 3, { say: '{muse: wistful} All of this has been one long goodbye, hasn’t it?' }),
    ],
    notes: ['The name|{warm: private} I know her name now. That one’s just for me.'] }),

  scene('Liberty Bell', { who: 'johnny', look: 'warm', mods: quiet, music: 'home',
    map: rooms(['diner', 'bar', 'club'], 3, { sizes: [[8, 8], [12, 12], [14, 14]], sides: 1 }),
    intro: ['{calm: easy} August twenty-eighth, 1999. Flagstaff, Arizona. Hopped off a freight train.'],
    steps: [
      talk('Follow the music into a bar', 'man', 1, ['Johnny: {guilt: sheepish} I’ve only got a few bucks on me.', 'Bartender: {warm: easygoing} No worries. No cover, and beer’s a dollar tonight.', '{warm: amused} I bought a round for the band. Ended up with a ginger ale myself.'], { name: 'the bartender' }),
      listen('Hear that lyric again', [[2, ['Liberty Bell: {eager: singing with abandon} Down at the end of the five and a half minute hallway!', '{shock: stunned} I nearly fell off my stool.']]]),
      talk('Ask the band', 'band', 2, ['Liberty Bell: {joke: howling} We’re Liberty Bell! ’Cause we’re cracked. Get it?', 'Johnny: {tense: hesitant} That song about the hallway. Wasn’t that a movie?', 'Liberty Bell: {eager: conspiratorial} It’s from a book, man. Here, look. [pause] Careful, though. It’ll change your life.'], { dx: 2, dz: -2 }),
      use('Read the title page', 'book', [[2, ['{awe: disbelieving} House of Leaves. By Zampanò. With introduction and notes by Johnny Truant.', '{warm: overwhelmed} Almost every page covered in other people’s notes.'], null, { dx: -2, dz: 1 }]], { verb: 'Read', hold: 1.5 }),
      choose('Tell them who you are?', 2, 'Liberty Bell: {curio: wondering} We always wonder about that Johnny guy. Think he ever found the house? Ever got a decent night’s sleep?', [['Say nothing', '{calm: quietly moved} I handed it back and just said thanks.'], ['Almost tell them', '{wry: gentle} I came close. In the end, all I said was thanks.']], { npc: 'band' }),
    ],
    outro: ['{calm: drowsy contentment} I curled up under an old ash tree in my coat with the new buttons, and dreamed I was flying.', '{joy: soft laugh} [chuckles] Woke up to a big grey husky licking my face.', '{hope: peaceful certainty} Somehow I know it’s gonna be okay. It’s gonna be all right.'],
    notes: ['Thamyris|{shock: delighted} They found a name hidden in code on one of the pages. I’d typed it out myself and never noticed.'] }),

  scene('October 31', { who: 'johnny', look: 'dusk', env: { az: 1.6 },
    map: wild('beach', 5, { gap: 20, xs: [38, 42, 38, 42, 44], props: [['floatwin', 0, 0, 5, 180, { y: 0.5 }], ['lightdoor', 3, 0, -4, 0, { fx: 'glow', fs: 2, fy: 1.5, light: 'WARM', lr: 14, lk: 2 }], ['firepit', 4, 0, -2]] }),
    cast: [['pelafina', 3, -1, -2.5, { hidden: true }], ['kid', 3, 0.8, -2.5, { hidden: true }]],
    intro: ['{panic: frantic} Pages glued together with honey. Fists hammering on my door. They’re coming for me.'],
    steps: [
      go('Climb out of the window with the book', 1, { fx: 'knock', say: ['{calm: sudden stillness} There’s nobody at the door. There isn’t even a door.', '{relief: reflective} All that violence I wrote down? At the last second, something stopped my hand.'] }),
      boss('Face the thing that has followed you', 2, 'The Growl Within', { kind: 'growl', look: { rim: [1, 0.6, 0.3] }, after: ['show:pelafina', 'show:kid'] }),
      go('Remember the foyer', 3, { r: 4, say: ['{warm: fragile memory} I’m seven. Sunlight through the glass. My mother kneels down and kisses my forehead.', 'Pelafina: {warm: tender, bewildered} Mommy’s going to be okay, my love. Don’t you worry.', '{grief: weeping, finally understanding} That roar I’ve carried my whole life. It was her. Calling my name as they took her away.'] }),
      rhythm('Burn the book', 4, 'burn', 4, { prop: 'book', verb: 'Burn', fx: 'burn', say: '{relief: quiet release} It’s burning. Finally. The fire warms my hands.' }),
    ],
    outro: ['{calm: serene, intimate} There’s something in the dark after all. A voice. It moves through all of us. The way you moved through me.'],
    notes: ['Five and a half minutes|{sad: soft} Five and a half minutes. That’s all it lasted. I stopped talking for a long time after. Then I forgot.'] }),

  scene('Dr. Nowell’s story', { who: 'doctor', narr: 'Johnny', look: 'cold', mods: quiet, music: 'sorrow',
    map: rooms(['hospital', 'hospital'], 2, { sizes: [[10, 10], [10, 10]], sides: 0, props: [['cabinet', 1, 2, -2, -30], ['monitor', 1, 2, -2, -30, { y: 1.18 }], ['ivstand', 1, -1.5, -2], ['shrine', 1, 0, -2.5, 0, { s: 0.7, light: 'WARM', lr: 8 }]] }),
    intro: ['{weary: gentle} I’ve got nothing left. Except one story. The one Doc told me up in Seattle.'],
    steps: [
      go('Enter the intensive care ward', 1, { say: '{sad: hushed} A newborn baby who couldn’t live without the machines. His mother wouldn’t leave his side.' }),
      wait('Keep watch', 1, 8, { fx: 'heart', pre: '{warm: tender} Three days and three nights she whispered and sang to him. People started hoping for a miracle.' }),
      talk('The fourth morning', 'mother', 1, ['{sad: very quiet} On the fourth morning, she kissed his forehead.', 'Mother: {warm: tender, heartbroken whisper} You can go now.', '{grief: spare} Before anybody could touch a switch, he was gone.'], { name: 'the mother', dx: 1.5, dz: -0.5 }),
    ] }),
]);

chapter('XXII', 'Faith', 'Chapter XXII', 'Karen steps into the dark.', [
  scene('One foot in front of the other', { who: 'karen', look: 'deep',
    map: maze(6, { corr: [8, 12], sizes: [[8, 8], [10, 10], [10, 10], [12, 12], [22, 22], [12, 12]], props: [['', 5, 0, 0, 0, { fx: 'star', fs: 0.6, fy: 2, light: 'BLUE', lr: 14 }]] }),
    intro: ['{grave: hushed} The tape is blank. When Karen turns and beholds the void, she does not scream.', '{tense: building} She returns with a flashlight and approaches the edge.'],
    steps: [
      listen('Call for him', [[0, ['Karen: {fear: calling out, trembling} Navy?', '{awe: reverent} And then, quite simply, she steps inside.'], null, { dx: 0, dz: -3 }]]),
      go('Keep walking', 1, { after: 'door', say: 'Karen: {fear: remembering} I looked back and the way out was gone. I couldn’t breathe. I thought I was going to die.' }),
      fight('One foot in front of the other', 2, ['shade*3', 'echo*2 wisp*3'], { pre: 'Karen: {firm: steadying herself} One foot in front of the other.' }),
      take('Carry the memory of him', 'vhs', [[3, '{warm: admiring} The truest light she carried was all she had learned to see in him.']], { give: 'heal' }),
      boss('Overcome the fear of the dark', 4, 'The Closed Room', { kind: 'room', phaseSay: 'Karen: {firm: defiant} Not this time. I’m not running this time.' }),
      talk('Find him', 'navy', 5, ['{relief: breathless} He lies curled at her feet. Cold as ice. Alive.', 'Karen: {relief: tearful wonder} The moment I saw him, it didn’t matter where I was. I’d never felt so free.'], { pose: 'lie' }),
      use('Turn off the flashlight', null, [[5, ['Navidson: {pain: faint groan} The light...', 'Karen: {warm: soothing whisper} Okay. Okay. I’ve got you.'], null, { dx: 1.5, dz: 1 }]], { verb: 'Switch off', hold: 1.5, after: 'black' }),
    ],
    outro: ['Interviewer: {curio: probing} How did you get him out?', 'Karen: {awe: soft wonder} It just dissolved. Like a bad dream. I felt warm air on my face, and we were on our front lawn.', 'Interviewer: {puzzle: skeptical} Dissolved? How is that possible? It’s still there. Isn’t it?'],
    notes: ['The star|{hope: satisfied} Analysts later judged that the blue fleck on Navidson’s film was very probably Karen’s light.',
      'Care...|{warm: moved} One scholar hears in that final syllable the beginning of her name.',
      'Bare wall|{dread: quiet} When the wall reappeared behind her, every child’s drawing had vanished.',
      'An aria|{wry: pleased} There is said to be an opera whose closing aria concerns that single step.'] }),

  scene('Vigil', { who: 'karen', look: 'cold', mods: quiet, music: 'sorrow',
    map: rooms(['hospital', 'hospital', 'hospital'], 3, { size: [9, 10], props: [['cot', 2, 0, -2.5, 90]] }),
    intro: ['{tell: gentle} Forty-nine minutes after she disappeared, a neighbour found them on the lawn. Karen wore a pink ribbon in her hair.'],
    steps: [
      talk('Meet Reston', 'reston', 1, 'Reston: {grave: shaken} His temperature was under eighty-four degrees. Nobody thought he’d make it through the hour.'),
      talk('Sit with him', 'navy', 2, ['{warm: tender} She reads to him. Sings to him. Sleeps on the floor beside his bed.', '{grave: sober} The cold claimed a hand and an eye. From now on he will walk with a crutch.', '{hope: quiet triumph} Yet he survived. And so did his film.'], { pose: 'lie', dz: -1.4 }),
    ],
    notes: ['Beyond telling|{muse: aphoristic} Truth outlives any telling of it.'] }),
]);

chapter('XXIII', 'Passion', 'Chapter XXIII', 'Vermont, late October. The last frames.', [
  scene('Dorset', { who: 'navy', look: 'golden', weather: 'leaves', mods: { ...quiet, speed: 0.8 }, music: 'home',
    map: home(['kitchen', 'kids', 'living', 'lawn', 'road'], { biome: 'autumn', closet: false, nowin: ['living'], props: [['photos', 'living', 0.5, 4.5, 0, { y: 1.15, s: 1.25 }], ['photos2', 'living', -2.5, -4.5, 0, { y: 1.15, s: 1.25 }], ['photos', 'living', 1, -4.5, 0, { y: 1.2, s: 1.1 }], ['photos2', 'living', 2.4, -3.5, 0, { y: 1.2 }], ['photos', 'kitchen', -3.4, -1, 0, { y: 1.2 }], ['photos2', 'kids', 0, 3.5, 0, { y: 1.3 }], ['candles', 'porch', 2, 0, 0, { tint: '#ff8020' }], ['candles', 'front', 2, 0], ['streetlamp', 'road', 8, 2, 0, { light: 'WARM', ly: 3.5, lr: 14 }]] }),
    cast: [['karen', 'lawn', 0, 0, { pose: 'sit', yaw: 110, o: { tend: true, exact: true } }], ['daisy', 'lawn', 0.52, -0.19, { pose: 'sit', yaw: 110, o: { exact: true } }]],
    intro: ['Navidson~tape: {calm: reflective} It’s late October.', '{warm: measured} Nearly a year and a half has passed. They were married in Vermont.', 'Navidson~tape: {wry: smiling} One good thing came out of it. My feet finally cleared up.'],
    steps: [
      talk('See what Chad is building', 'chad', 'kids', 'Chad: {firm: earnest pride} When I grow up, I’m gonna be an architect.'),
      frame('Walls full of faces', null, [['living', '{warm: fond} Karen. The children. Tom. Reston. Ancestors no one remembers. Even the dog and the cat.']], {}),
      frame('Karen braiding Daisy’s hair', null, [['lawn', ['{sad: tender} Karen is ill now, and wears a woollen cap. Yet her laughter keeps its lovely mischief.', 'Daisy: {joy: conspiratorial} Daddy, there are fairies in these woods. I know there are.', 'Karen: {joy: playful} [laughs] Hold still, you.'], null, { dx: 2, dz: 2, subject: '@karen daisy' }]]),
      go('Follow the children out on Halloween', 'front', { say: 'Navidson~tape: {grave: quiet honesty} I kept searching for a gentle ending. Never found one. Maybe because that place, as far as I know, is still standing. It always will be.' }),
      go('The empty road', 'road', { say: '{dread: slow, final} The children pass from view. Over the empty road a streetlamp flickers, and dies.', after: ['lightsout', 'black'] }),
    ],
    outro: ['{grave: a closing signature} December twenty-fifth, 1996.'],
    notes: ['Pati|{muse: reflective} Passion and patience spring from one Latin root. To suffer. To endure.',
      'Kalapana|{grave: spare} This chapter bears the title of a photograph. A single house, left standing after the lava.'] }),
]);

chapter('Ex', 'Exhibits', 'Exhibits One–Six', 'Six plates Zampanò planned and never assembled.', [
  scene('Instructions for plates', { who: 'zampano', look: 'dim',
    map: rooms(['museum', 'cinema', 'lab', 'edit', 'garage', 'office'], 6, { sizes: [[14, 14], [14, 16], [10, 10], [10, 10], [12, 12], [10, 10]], props: [['ruincolumn', 0, 3, -3, 0, { s: 0.8 }], ['filing', 2, 2, -2]] }),
    intro: ['Johnny: {tell: explanatory} He left instructions for six exhibits. Never got around to finishing them.'],
    steps: [
      use('One: architecture', 'column', [[0, '{firm: dictating} Provide examples of architecture. Egypt, Mycenae, Greece, onward to our own century.']], { verb: 'Assemble', s: 0.6 }),
      frame('Two: hand shadows', 'screenproj', [[1, '{curio: dictating} Hand shadows. Crabs, snails, dragons, panthers. Include a diagram for placing the lamp.', null, { dz: -1.5, yaw: 0, shadow: 'dragon' }]], { s: 0.7, label: 'Cast a shadow' }),
      fight('The shadows get loose', 1, ['stalker*3', 'shade*2 echo'], { now: true }),
      use('Three: dating the samples', 'filing', [[2, ['{prim: dictating} All pertinent data from the dating of the samples.', 'Johnny: {weary: dry} The Zero folder. Missing.']]], { verb: 'Search' }),
      use('Four: the interviews', 'tapes', [[3, ['{prim: dictating} Complete transcripts of both interviews.', 'Johnny: {wry: unsurprised} Also missing.']]], { verb: 'Search' }),
      use('Five: the survival manual', 'book', [[4, '{prim: dictating} Reproduce one page from the Air Force survival manual of 1969.']], { verb: 'Copy' }),
      use('Six: the anxiety scales', 'paperstack', [[5, '{grave: dictating} Karen’s completed questionnaires concerning fear and phobia.']], { verb: 'File' }),
    ] }),
]);

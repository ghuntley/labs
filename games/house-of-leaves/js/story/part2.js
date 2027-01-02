// Chapters VI–X.
import { act, chapter, scene, go, use, take, talk, meet, shoot, smash, listen, fight, boss, hold, flee, escort, choose, wait, measure, rhythm, seek, lead, carry, sneak, frame, beat, rooms, hallsOf, maze, vast, home, wild, street, arena, calm, quiet } from './dsl.js';

chapter('VI', 'Animals', 'Chapter VI', 'The family pets wander into the hallway and come out somewhere else entirely.', [
  scene('Hillary and Mallory', { who: 'hillary', look: 'day', mods: { ...quiet, speed: 1.2 }, music: 'home',
    map: home(['living', 'hallMid', 'hallEnd', 'back', 'tree'], { hall: 14, props: [['catstatue', 'living', 2, 2, 0, { s: 2 }], ['vase', 'living', 2.5, -2, 0, { s: 1.5 }], ['fishtank', 'living', 2.1, 3.2, -90]] }),
    cast: [['chad', 'living', 1, 3, { pose: 'crouch' }]],
    intro: ['{wry: amused catalogue} August 11th, 1990. Cartoons in the living room. Karen’s charms crowd every shelf. Ceramic turtles, wooden ducks, golden fish, a pair of lions.', '{joke: indulgent} For the moment, indulge me, and consider the matter from the dog’s point of view.'],
    steps: [
      listen('Bark at the strange new things', [['living', ['Chad: {cross: annoyed kid} Hillary! Quiet! I’m watching this!', '{wry: dry} Not one of those charms has made the slightest difference.']]]),
      lead('Chase Mallory into the hallway', 'mallory', ['living', 'hallMid', 'hallEnd'], { fast: true, pre: 'Chad: {shock: yelling} Hey! Hillary, no! Come back!', after: ['white', 'warp:back'] }),
      seek('Sniff out Mallory in the yard', null, [['tree', null, 'Find Mallory', { npc: 'mallory' }]], { say: ['{awe: delighted astonishment} A blink, and there is grass underfoot. The animals have passed through the dark and out into the back yard.', '{wry: pointed} Whatever dwells in that place has no interest in animals. The critics have shown even less.'] }),
    ],
    notes: ['An old routine|{warm: fond} Chasing the cat across the sofa is Hillary’s favourite pastime. Only the destination is new.',
      'Dwelling|{muse: philosophical} What does it mean for any creature to dwell somewhere? Architects and philosophers have worried the question for a century.'] }),

  scene('Eighty cats', { who: 'johnny', look: 'dusk', map: wild('yard', 4, { gap: 16, props: [['bench', 1, 3, 0, -90], ['cat', 1, 2, 2], ['cat', 2, -2, 1, 50, { tint: '#333333' }], ['cat', 2, 3, -2, 0, { tint: '#c8c0b0' }], ['cat', 3, 1, -3, 0, { tint: '#a06030' }], ['block1', 3, 0, -24, 0, { ghost: true }], ['stairsdown', 3, 5, 0, 0, { ghost: true }]] }),
    intro: ['{hope: bashful} I gave Thumper some of my writing. She laughed. Then she gave me her number.', '{sad: deflated} Took me forever to work up the nerve. Called at 3:22 in the morning. She never called back.'],
    steps: [
      go('Walk through Zampanò’s courtyard', 1, { say: '{bitter: envious} I envy that dog and that cat. Nothing in the dark wanted them.' }),
      use('Count the cats that used to gather here', 'cat', [[1, '{warm: wistful} Dozens of strays used to trail the old man on his rounds.'], [2, '{dread: low} By the time he died, every last one had vanished.'], ['s0', 'Reader: {fear: shaken recollection} I saw something in the stairwell. Pale. Like sea fog. And one flash of blue.']], { verb: 'Look', tint: '#55504a' }),
      fight('Something pale in the stairwell', 3, ['wisp*3', 'echo shade*2']),
      listen('Listen at the stairwell', [[3, '{dread: grim certainty} Whatever moved in after them is hungry. And it’s going to outlive us all.']], { after: 'growl' }),
    ],
    notes: ['A story withheld|{cold: closing off} There was a Pekinese once. I’m not telling that one. Not yet.'] }),
]);

chapter('VII', 'Holloway', 'Chapter VII', 'Professionals arrive to explore what lies behind the steel door.', [
  scene('The team', { who: 'navy', look: 'day', mods: quiet,
    map: home(['porch', 'drive', 'front', 'living', 'kitchen'], { hall: 10, props: [['bronco', 'drive', 0, 8, 10, { tint: '#3a4a3a' }], ['pack', 'front', 2, 0, 0, { tint: '#7a3020' }], ['pack', 'front', 2.6, 0.5, 40, { tint: '#30506a' }], ['rope', 'front', -2, 1]] }),
    intro: ['{tell: momentum} Reston makes a single telephone call. Within days, three men pull into the drive.'],
    steps: [
      meet('Meet the explorers', [
        ['holloway', 'drive', ['{grave: sizing him up} Holloway Roberts. Forty-eight, bearded, broad as a door, a rifle on his shoulder.', 'Holloway: {smug: gruff confidence} Heard you’ve got yourself a pest problem.']],
        ['jed', 'front', ['{warm: kindly} Jed Leeder. Once a truck driver out of New Jersey, now of Seattle. Shy, with an uncanny sense of direction.', 'Jed: {warm: shy and polite} Good to meet you, sir.']],
        ['wax', 'lawn', ['{wry: amused} Kirby Hook. Wax to his friends. Twenty-six, a climber from Aspen.', 'Wax: {smug: cocky grin} So where’s this famous closet? I’m soloing Everest next year, you know. North face.']]]),
      go('Show them the door', 'living', { after: 'door', say: ['{grave: abrupt} The laughter dies the moment the steel door swings open.', 'Holloway: {awe: low, suddenly serious} How far back does it go?'] }),
      choose('Holloway takes charge', 'living', 'Holloway: {smug: overbearing charm} Karen, you leave this to the professionals. We’ll have your house sorted in no time.', [
        ['Let it slide', 'Navidson: {bitter: through gritted teeth} Fine. Whatever you need.'],
        ['Shoulder past him', ['{tense: clipped} The two men collide in the doorway. Neither apologises.', 'Reston: {firm: stepping in} Easy. Both of you.']]], { npc: 'holloway' }),
      use('Study the map in the kitchen', 'paperstack', [['kitchen', 'Jed: {curio: quietly impressed} You drew this yourself? From one trip?']], { verb: 'Study the map' }),
    ],
    notes: ['Symposium|{tell: aside} Reston and Holloway first met at a symposium on arctic equipment.',
      'Sore feet|{sad: sympathetic} Later, alone on the edge of the tub, Navidson tends his aching feet. Twenty years of doctors have settled on a single diagnosis. Stress.',
      'The stranger|{wry: scholarly amusement} One scholar will call Holloway only the stranger. Jed and Wax are his instruments. The house, she calls the patient.'] }),

  scene('Exploration #1', { who: 'holloway', look: 'vast', with: ['jed', 'wax'], mods: { thread: true },
    map: vast([[4, 14], [40, 44], [10, 10]], { great: true, walls: true, lights: 'cold', props: [['spool', 0, 1, -3], ['flare', 1, 6, 4], ['flare', 1, -8, -10]] }),
    intro: ['{firm: brisk inventory} Parkas. Halogen lamps. Radios. And two miles of fishing line.'],
    steps: [
      use('Take the fishing line', 'spool', [0], { verb: 'Take the spool', say: ['Navidson: {firm: pointed warning} That’s close to two miles of line. Hold on to it.', 'Holloway: {firm: commanding} Stay tight. Nobody wanders.'] }),
      go('Cross into the great chamber', 1, { r: 8, say: ['Wax: {awe: breathless amazement} Whoa. That ceiling’s gotta be two hundred feet up!', 'Jed: {tense: uneasy} And the far wall’s a quarter mile off. At least.'] }),
      take('Collect wall samples', 'sample', [[1, 'Jed: {puzzle: murmuring} It’s like ash. Cold, dry ash.'], [1, null, null, { dx: 10, dz: -6 }], 's0'], { spread: 12 }),
      fight('Movement at the edge of the light', 1, ['shade*2 wisp*2', 'stalker*2'], { pre: 'Wax: {shock: alarmed} Contact! Something’s moving out there!' }),
      go('Follow the line to its end', 2, { after: 'growl', say: ['{dread: slow} The spool runs dry. And then the growl rolls through.', 'Holloway: {firm: controlled urgency} That’s our cue. We head back. Now.'] }),
      go('Return along the line', 0, { say: '{tense: eerie contrast} Outside, in the September light, Karen paces the yard directly over the space they are crossing.' }),
    ],
    notes: ['The far wall|{awe: measured} That first chamber spans some fifteen hundred feet. And beyond it waits an opening into something vaster still.'] }),

  scene('Exploration #2: The Great Hall', { who: 'jed', look: 'vast', with: ['holloway', 'wax'], mods: { flares: 4 },
    map: vast([[8, 8], [50, 60], [14, 14]], { great: true, props: [['pit', 2, 0, -3, 0, { s: 1.5 }], ['flare', 1, 10, 10], ['flare', 1, -12, -6], ['flare', 1, 4, -20], ['halogen', 1, -3, 22]] }),
    intro: ['{tell: steady} The second expedition lasts eight hours.'],
    steps: [
      use('Place neon markers', 'marker', [[1, 'Jed: {wry: dry understatement} We’ll call that first room the Anteroom.', null, { dx: -6, dz: 14 }], [1, 'Wax: {shock: laughing in disbelief} Dropped a flare. Nothing. Not one wall!', null, { dx: 8, dz: 0 }], [1, '{awe: reverent} The Great Hall. A ceiling five hundred feet overhead. Nearly a mile from wall to wall.', null, { dx: -4, dz: -16 }]], { verb: 'Set marker', seq: true, s: 2 }),
      frame('Photograph the Great Hall', null, [[1, 'Holloway: {awe: gruff wonder} The Great Hall. Nobody’s gonna believe this.', null, { dx: -10, dz: 8, subject: [-4, 1.5, -24] }], [1, 'Wax: {smug: daring} Holloway handed me the camera. Frame that. I dare anybody.', null, { dx: 10, dz: -6, subject: [-6, 1.5, -14] }]]),
      fight('Hold the line of markers', 1, ['shade*3', 'echo stalker shade'], { pre: 'Holloway: {shout: commanding} On me! Hold the line!' }),
      go('Approach the edge', 2, { say: ['{curio: intrigued} As if repeated use alone were holding their path in place. And in the floor of the Great Hall opens a stairwell two hundred feet across, spiralling down into blackness.', 'Jed: {hush: awed whisper} You could hear a pin drop in here.'] }),
      use('Drop a flare into the shaft', 'flare', [2], { verb: 'Drop the flare', after: 'dropflare', say: ['{dread: long and quiet} They let a flare fall. [pause] No one hears it land.', 'Wax: {fear: bravado cracking} Okay. That’s... that’s deep.'] }),
    ],
    notes: ['The cave of swallows|{awe: evocative} I am reminded of that great pit in Mexico, where thousands of birds wheel upward each dusk.',
      'Grow old|Karen: {plead: raw and loving} I want to get old, Tom. I want to get old with him. Is that so terrible?'] }),

  scene('Fireflies', { who: 'navy', look: 'night', mods: { ...quiet, torch: 0.4 }, music: 'home', map: wild('park', 4, { gap: 16, props: [['', 3, 0, 0, 0, { fx: 'flies', fs: 1.5, fy: 0.5 }], ['', 2, 3, 0, 0, { fx: 'flies', fs: 1 }]] }),
    intro: ['{tense: worried} Barred from his own hallway, Navidson discovers that his son has wandered off.'],
    steps: [
      seek('Search the park for Chad', null, [[3, ['Chad: {guilt: caught, then hopeful} I know I should’ve told you. But look. Fireflies.', 'Navidson: {relief: softening into warmth} [sighs] You scared me, buddy. [pause] Got another jar?'], 'Find Chad', { npc: 'chad' }]]),
      take('Catch fireflies with Chad', 'jars', [[3, 'Chad: {joy: giggling} You missed! Dad, you missed it!'], [3, 'Navidson: {joke: playful} That was a practice swing.'], [2, null]], { spread: 5, tint: '#c0ff60' }),
      escort('Walk Chad home', 'chad', 2, 0, { pose: 'move', say: '{warm: deeply fond} They come home sticky with ice cream, carrying little jars of light.' }),
    ] }),

  scene('Exploration #3: Seven hours down', { who: 'wax', look: 'vast', with: ['holloway', 'jed'], map: { kind: 'spiral', bottom: 'more' },
    intro: ['{grave: weighty} The third descent. Twenty hours in all. Seven of them going down.'],
    steps: [
      go('Begin the descent', 3, { say: 'Wax: {puzzle: uneasy} The stairs are getting wider. I swear they were narrower an hour ago.' }),
      fight('Clear the steps', 4, 'wisp*3 stalker'),
      go('Keep descending', 5, { say: ['Jed: {fear: dizzy, shaken} Vertigo. Never had it before. I need to sit down a second.', 'Wax: {smug: bravado over exhaustion} Me? I’m fine. Totally fine.'] }),
      frame('Try to capture the shaft', null, [[6, ['Holloway: {grave: stoic} No camera ever built could hold this.', '{muse: sombre} Some darkness refuses the lens.'], null, { subject: 'shaft' }]], { after: 'growl' }),
      fight('Things climbing up to meet you', 6, ['shade*2 echo', 'keeper']),
      go('Mark the turning point', 7, { say: ['Holloway: {cross: reluctant} Still no bottom. We turn around.', '{weary: heavy} The climb back takes eleven hours.'] }),
    ],
    notes: ['Black pelt|{muse: poetic} A poet once described such darkness as the hide of some enormous animal.',
      'A wider throat|{dread: measured} On this descent the staircase measures more than five hundred feet across.'] }),

  scene('Mulholland', { who: 'johnny', look: 'night', map: street('road', 4, { props: [['sedan', 1, 3, 0, 10, { tint: '#15161a' }], ['lamppost', 3, -6, 0, 90, { light: 'WARM', ly: 5, lr: 16, lk: 3 }]] }),
    cast: [['gdansk', 1, -5, -6]],
    intro: ['{tell: casual} I needed some German translated. So I asked Kyrie.'],
    steps: [
      talk('Meet Kyrie', 'kyrie', 1, ['Kyrie: {smug: silky, amused} There. Your name, in Japanese. It means all sorts of fateful things.', 'Gdansk Man: {cold: low threat} Who is this?', 'Kyrie: {wry: dismissive} Nobody you need to worry about.']),
      go('Drive out along Mulholland', 2, { after: 'hide:gdansk', say: '{awe: dreamy} One streetlight for the whole ridge. The city spilled out below like sugar.' }),
      fight('The Gdansk Man followed', 3, 'brawler*2', { say: '{wry: sly shrug} Or maybe he didn’t. My stories wander.' }),
      go('Stand under the lone streetlight', 3, { say: '{joke: groaning at himself} [groans] Hours later it hit me. I never asked what the German meant.' }),
    ],
    notes: ['Embellishment|{guilt: half-grinning confession} Fine. Some of what I write in these margins is improved. Some of it’s just made up.'] }),

  scene('The night before', { who: 'navy', look: 'dim', mods: quiet,
    map: home(['living', 'kids', 'kitchen', 'livingN'], { hall: 12, command: true, shut: true, props: [['tent', 'living', 0.9, 2.6, 30, { tint: '#8a4a20', s: 0.8 }]] }),
    intro: ['{grave: foreboding} Exploration number four will go for the bottom. Navidson has been ordered to remain behind.'],
    steps: [
      take('Check the expedition gear', 'pack', [['living', 'Wax: {eager: rattling off gear} Helmet lamps, harnesses, heat packs, light sticks. We’re set.'], ['study', 'Reston: {wry: dry} Hand-crank flashlight works. Altimeter’s useless. So’s the compass.'], ['foyer', ['Navidson: {cross: sharp} What exactly are you planning to shoot down there?', 'Holloway: {cold: curt} Just in case.']]], { tint: '#7a4a2a' }),
      meet('Look in on everyone', [['chad', 'kids', ['{sad: concerned} Chad came home from school bruised and silent.', 'Tom: {warm: soft bedtime voice} Okay, you two. One more chapter, then lights out.']],
        ['jed', 'foyer', ['Jed: {warm: bashful} Just saying goodnight to my fiancée.', 'Jed: {puzzle: genuinely troubled} Can I ask you something? Where <emphasis>is</emphasis> that place? I mean, really. Where?']]]),
      go('Go to the kitchen', 'kitchen', { say: ['{tense: tightening} Popcorn. A map spread across the table. And on it, proof that Navidson went in alone.', '{hush: discreet} Later the tapes catch Wax leaning in to kiss Karen. A spilled beer. Both will regret it.'] }),
      choose('Priorities', 'livingN', 'Holloway: {firm: briefing the team} Five nights inside. We stay focused. What are we down there for?', [['Photographs and samples', 'Holloway: {firm: clipped} Pictures. Samples. Then the bottom.'], ['Discovery', 'Holloway: {eager: hungry ambition} I want to find something nobody’s ever seen.']], { prop: 'pack' }),
    ],
    notes: ['Radio silence|{grave: quiet} Everyone expects to lose contact within hours. Knowing does not make it easier.',
      'Talk of fame|Wax: {eager: daydreaming} Book deals, man. Lecture tours. We’re gonna be famous.',
      'Lechuguilla|{tell: informative} The nearest human parallel I can find is the mapping of the deep caves of New Mexico.'] }),
]);

chapter('VIII', 'SOS', 'Chapter VIII', 'Eight days of silence. Then knocking inside the walls.', [
  scene('Command post', { who: 'reston', look: 'dim',
    map: home(['living', 'study', 'kitchen', 'livingN'], { hall: 12, command: true, shut: true }),
    cast: [['karen', 'kitchen', 1, 1], ['navy', 'living', 1, 3]],
    intro: ['{tell: brisk inventory} Reston commands the base. Monitors, tape decks, a computer, a heap of radios, and one broken megaphone.'],
    steps: [
      rhythm('Sweep the radio bands', ['living', -2, -1], 'tune', 4, { prop: 'radio', verb: 'Tune', fx: 'static', say: 'Reston: {weary: dutiful} Holloway, this is base. Day three. Do you copy? [sighs] Nothing.' }),
      use('Mark another day', 'radio', [['study', '{wry: weary humour} Day five. Coffee cups colonise the desk. Sunflower shells rise into little volcanoes.']], { verb: 'Log the day' }),
      talk('Sit with Karen', 'karen', 'kitchen', ['{sad: observant} Each of them is filmed alone now, framed in a separate room.', 'Karen: {weary: brittle} I know. I’m smoking in the house. Don’t say it.', 'Reston: {warm: gentle} Wasn’t going to say a word.']),
      seek('Find the source of the knocking', null, [['livingN', ['{tense: sharp focus} Day eight. Three short. Three long. Three short.', 'Chad: {fear: frightened child} Mom? Do you hear that? Somebody’s knocking in the walls!'], 'Listen at the wall']], { fx: 'sos', sound: 'knock' }),
      take('Pack for a rescue', 'cache', [['living', 'Navidson: {firm: haunted resolve} I waited too long once. With Delial. Not again.'], ['foyer', 'Reston: {firm: decisive} I’ll work the radios from the top of the stairs. You and Tom go down.']], { pre: '{urgent: quickening} Thirty minutes to prepare.' }),
      fight('Dread seeps under the door', 'living', 'shade*2 wisp*2', { now: true }),
      go('Enter the hallway', 'hallEnd', { r: 1.6 }),
    ],
    notes: ['Cut to a rhythm|{curio: admiring} Observe the editing here. The cuts themselves follow the cadence of the distress call.',
      'So?|{wry: bleak} Busy signals and unanswered rings tap out only half the message. A plea becomes a shrug.',
      'Pastimes|{warm: light} To endure the wait they play go, read aloud at bedtime, and lose themselves in a computer game.',
      'A rare oath|Johnny: {shock: amused} The old man almost never swears. Right here? He swears.'] }),

  scene('Homer', { who: 'johnny', look: 'overcast', map: wild('alaska', 4, { xs: [44, 49, 47, 48], vista: [[[1, 8, 12], 0, -70, 10]], props: [['boat', 1, 16, -8, 20, { y: -1.1, abs: true, ghost: true }], ['cabin', 2, -8, 0, 90], ['crate', 2, -3, 3], ['barrel', 2, -3, -3], ['eagle', 3, 6, -6, 0, { y: 9, s: 1.4, extra: { soar: 8 } }], ['eagle', 2, 10, 0, 120, { y: 7, s: 1.4, extra: { soar: 6, soarV: 0.3 } }]] }),
    intro: ['{muse: pulled into memory} That signal drags me back to a summer on the Homer Spit. Up to my elbows in fish guts.'],
    steps: [
      carry('Haul a crate up from the dock', null, 1, 2, { load: 'crate', pre: 'Captain: {angry: barking} Move it! Those crates won’t carry themselves!' }),
      go('Watch the water', 2, { say: '{grief: quiet, halting} Our boat went down that summer. Almost all of us made the life raft. One kid, who was just about becoming a friend, didn’t.' }),
      fight('Grief has teeth', 2, 'stalker*2 shade'),
      talk('Hear the captain out', 'captain', 3, ['{sad: heavy} The captain took it hardest. For a week he had exactly one answer for everything.', 'Captain: {flat: hollow, numb} So?', '{sad: hardened} Ugly little word. Toughened me up anyway.']),
    ],
    outro: ['{warm: surprised gratitude} Later, over Thai food, I told Thumper things I’d never told anybody. And she actually listened.', 'Thumper: {warm: reassuring} Hey. You’re okay, Johnny. Stop worrying. All you need is some time away from that place.'],
    notes: ['Eagles|{joke: wry} Bald eagles hung around that cannery like seagulls with better publicity.'] }),
]);

chapter('IX', 'The Labyrinth', 'Chapter IX', 'At the bottom of the stairs, the maze.', [
  scene('The bottom', { who: 'holloway', look: 'deep', with: ['jed', 'wax'], map: maze(6, { corr: [8, 16], sides: 5 }), foes: 'shade*3 wisp*3',
    intro: ['{grave: heavy} After three nights of descent, the staircase simply ends.', 'Jed: {dread: low} You feel that heaviness? Like something’s crouched a few feet away.'],
    steps: [
      rhythm('Chisel a sample from the wall', 1, 'knock', 4, { wall: 'hole', verb: 'Chisel', say: 'Wax: {joke: shaking a spray can} One neon arrow. Try eating that, house.' }),
      use('Mark the next turn', 'marker', [[2, 'Jed: {dread: hushed} No fixtures. No trim. Nothing that says anybody ever lived here.']], { verb: 'Mark the wall', hold: 0.6, s: 1.5 }),
      fight('Holloway quickens the pace', 3, ['stalker*2', 'shade*2 echo'], { pre: 'Holloway: {urgent: impatient} Keep up! We’re losing time!' }),
      smash('Break through the wall', 'ashdoor', [[4, 'Wax: {cross: despairing laugh} More rooms. It’s always more rooms!']], { hits: 4 }),
      listen('Is anyone else here?', [[5, 'Holloway: {hush: paranoid whisper} There it is again. It’s pacing us.']], { after: 'growl' }),
    ],
    notes: ['No blueprint|{muse: scholarly} There is no underlying plan. I have surveyed the famous mazes from Egypt to Crete and found nothing comparable.',
      'Inside or above|{tell: lecturing} Those who walk a maze and those who gaze down upon one inhabit entirely different worlds.',
      'Ariadne’s thread|{warm: counsel} Every solution to a labyrinth is personal. One hand upon the wall will serve, given patience.',
      'Labour and slipping|{curio: etymological delight} Labour, and the Latin for slipping. Toil and lost footing, hidden in a single word.'] }),

  scene('The redacted passage', { who: 'wax', look: 'red', with: ['jed'], map: maze(5, { sizes: [[8, 8], [9, 9], [10, 10], [12, 12], [22, 22]], props: [['obelisk', 2, 2, 2], ['obelisk', 4, -4, -8, 0, { s: 1.4, light: 'RED', ly: 4, lr: 16 }], ['obelisk', 4, 4, -8, 0, { s: 1.4, light: 'RED', ly: 4, lr: 12 }]] }),
    intro: ['Johnny: {firm: defiant} The old man tried to strike all this out in red. I put it back. Every word about the Minotaur.'],
    steps: [
      take('Recover the struck-out passages', 'page', [[1, '{sad: compassionate} I once argued that the creature in the Cretan maze was no monster, but a king’s unwanted son, hidden from sight.'], [2, '{grave: pointed} A myth, then, is a story built to conceal a shame.'], ['s0', 'Johnny: {weary: overwhelmed} And alongside it, endless lists. Every building, every architect, every fixture this house doesn’t have.']]),
      fight('What the labyrinth keeps', 3, ['keeper', 'shade*2 stalker']),
      boss('Confront the shape at the centre', 4, 'The Minotaur', { hpMul: 0.6, kind: 'minotaur', phaseSay: 'Jed: {urgent: shouting} It’s charging! Get out of the way!', say: ['{muse: uncertain} It comes apart like smoke. Perhaps there was never a beast at all.', '{sad: softly} Perhaps only a father’s guilty conscience, given horns.'] }),
    ],
    notes: ['Struck through|Johnny: {firm: stubborn} He wanted these pages dead. Too bad.',
      'Missing leaves|Editors: {prim: apologetic} In the copy this adaptation follows, a run of pages from the middle of this chapter is absent. Its outline is drawn from references elsewhere.',
      'Did he build it?|{firm: emphatic} Navidson did not construct that labyrinth. He merely discovered the entrance.'] }),

  scene('Lost', { who: 'johnny', look: 'citynight', with: ['lude'], map: street('la', 5, { props: [['sedan', 3, 3, 0, 0, { tint: '#d8d8d8' }]] }),
    intro: ['Lude: {smug: showboating} Ladies, my boy here wrote a poem. For somebody named Natasha.', '{cross: mortified} It was the old man’s poem. Worked better than anything I ever wrote.'],
    steps: [
      go('Wander from bar to bar', 1),
      use('Flip through a record shop', 'recordbin', [[2, '{muse: searching} Hunting for a melody to fit some half-remembered words. Back home my walls are covered in black drawings.']], { verb: 'Browse' }),
      fight('Panic in a crowded street', 3, ['shade*2', 'echo wisp*3'], { fx: 'shift', pre: '{panic: spiralling} Too many people. Too close. I can’t breathe.' }),
      seek('Find your way home', null, [[4, ['{weary: hollow laugh} Missed my exit with the blinker going the wrong way.', '{sad: bare} Lost. [pause] That’s the only word I’ve got left.']]], { verb: 'Stop here' }),
    ],
    notes: ['Reading lists|Reader: {weary: amused disbelief} The reading lists he gave me! Stacks taller than I was.',
      'On the radio|Stranger~radio: {tense: confiding on a call-in show} His walls are covered in these black drawings, and he screams in his sleep. Every night.',
      'Travellers’ fire|{muse: dreamlike} I keep picturing travellers around a campfire, mistaking their own light for faraway stars.',
      'Buttons|{flat: numb} End of June. Every button’s come off my coat.'] }),

  scene('Jed carries Wax', { who: 'jed', look: 'deep', map: maze(5, { corr: [6, 10], props: [['tent', 4, 2, 2, 0, { tint: '#a05a20' }]] }),
    intro: ['Wax: {plead: exhausted} Jed and I are turning back, Holloway. This has gone too far!', '{grave: stark} Holloway went on alone. Then, a shot in the dark.'],
    steps: [
      carry('Carry Wax to shelter', 'wax', 1, 4, { found: ['Wax: {pain: weak, gasping} Leave me, man. Just go.', 'Jed: {firm: fierce loyalty} Not a chance. I’ve got you. Stay with me.'], say: 'Jed: {urgent: breathless} In here. Hang on.', endPose: 'lie' }),
      hold('Barricade the room and wait', 4, 22, 'shade wisp stalker', { pre: ['{dread: tightening} Something begins to hammer on the door.', 'Jed: {fear: whispering} Quiet. Quiet.'], fx: 'knock' }),
      rhythm('Tap out an SOS', 4, 'knock', 6, { wall: 'bare', verb: 'Knock', pattern: 'sos', say: 'Jed: {hope: desperate whisper} Somebody hear that. Please.' }),
    ],
    outro: ['{warm: moved} Jed will not leave him.'],
    notes: ['Too costly to fake|{wry: conclusive} Investigators examined Navidson’s tax returns. He could never have afforded the effects required to forge this.',
      'Grit|{tell: appreciative} Scratches, poor exposure, clumsy framing. Precisely what makes the film feel true.'] }),
]);

chapter('X', 'The Rescue', 'Chapter X', 'Navidson goes down to bring them back.', [
  scene('Into the Great Hall', { who: 'navy', look: 'vast', with: ['tom', 'reston'], mods: { flares: 4 },
    map: vast([[6, 10], [44, 50], [12, 12]], { great: true, props: [['flare', 1, -8, 8], ['flare', 1, 9, -4], ['flare', 1, 0, -18], ['tent', 2, 3, 0, 0, { tint: '#4a5a3a' }], ['pit', 2, -2, -3]] }),
    intro: ['{awe: admiring} For the first time, through Navidson’s lens, we begin to grasp the scale of that place.'],
    steps: [
      go('Cross the Great Hall', 1, { r: 8, say: ['{awe: cinematic} Red flares burn in the distance. Their shadows stretch like the ribs of a sunken hull.', 'Tom: {awe: nervous laugh} Okay. You were not exaggerating.'] }),
      frame('Film the crossing', null, [[1, 'Navidson: {eager: exhilarated} Look at that light. Just look at it.', null, { subject: [0, 1.2, -18] }], [1, null, null, { dx: 8, dz: -8, subject: [-8, 1.2, -14] }]]),
      fight('Shadows between the flares', 1, ['shade*3', 'stalker*2 echo']),
      go('Reach the head of the stairs', 2),
      beat('Tom stops at the edge', 2, ['Tom: {fear: stammering, ashamed} Navy, I can’t. I can’t go down there.', 'Navidson: {angry: snapping} You’re giving up on them?', '{sad: pitying} Then he sees his brother. Pale, drenched in sweat, shaking.', 'Navidson: {guilt: softening} I’m sorry, Tom. Stay up here and keep camp.', 'Reston: {firm: indignant} And don’t you dare think you’re going alone.'], { leave: ['tom', 'reston'] }),
    ],
    notes: ['Path and goal|{muse: reflective} Every building is at once a path laid before us and a destination we approach or abandon.'] }),

  scene('A hundred feet', { who: 'navy', look: 'vast', map: { kind: 'spiral', bottom: 'floor' },
    intro: ['Reston~far: {joke: outraged shout} Stairs! I ought to sue whoever built this place! Ever heard of a ramp?', '{tense: bracing} Navidson expects thirteen miles of descent.'],
    steps: [
      go('Race down the stairs', 3, { say: '{urgent: driving} Navidson hurries down alone.' }),
      take('Find what is left of the markers', 'marker', [[4, 'Navidson: {puzzle: troubled} Holloway’s markers. Shredded, but this is the same staircase.']], { s: 1.5 }),
      fight('Clear a landing', 5, 'wisp*4 stalker'),
      go('Touch bottom', 7, { say: ['{shock: astonished} In under five minutes, he stands on the floor. The drop is scarcely a hundred feet.', '{warm: admiring} Silently, Reston hauls himself from his chair and follows him down. Navidson climbs back for the chair.'] }),
    ],
    notes: ['The accordion|{curio: intrigued} One theory holds that the house stretches and folds with the state of mind of whoever walks it.',
      'No trace|{dread: low} Nothing left behind endures. The house consumes every sign of passage.',
      'Shared names|{tell: orderly} Four places exist for everyone. The endless corridor, the Anteroom, the Great Hall, and the Spiral Staircase.'] }),

  scene('Fifty doors', { who: 'navy', look: 'deep', with: ['reston'], map: maze(6, { corr: [8, 12], doors: true, props: [['tent', 1, 2, -2, 0, { tint: '#3a4a6a', aside: 0 }]] }), foes: 'shade*2 echo',
    intro: ['Reston: {pain: queasy} [groans] I’m not sick. Haven’t felt this seasick since I went after marlin.'],
    steps: [
      use('Raise Tom on the radio', 'walkie', [[1, ['Tom~radio: {tense: breaking up, worried} Navy... something’s wrong up here with Karen...', 'Navidson: {urgent: alarmed} Tom? Tom, say again!']]], { verb: 'Use radio', after: 'static' }),
      seek('Follow the cry', null, [[3, ['Reston: {tense: urgent whisper} Hear that? Somebody’s crying on the other side of this wall.'], 'Listen']], { sound: 'cry' }),
      go('Into the corridor of doors', 4, { say: 'Navidson: {cross: strained} Another door. And another. There must be fifty of them.' }),
      fight('Force a way through', 4, ['shade*2 stalker', 'keeper wisp*2'], { now: true }),
      smash('Break down the locked door', 'ashdoor', [[5, '{tense: clipped} No handle. No keyhole. Four blows, and it gives.']], { hits: 4 }),
    ],
    notes: ['The locked door|{muse: philosophical} A door without a handle. One thinker called it the purest image of refusal.',
      'Six days|{tell: precise} By Navidson’s reckoning, a marker survives about six days before the house devours it.'] }),

  scene('Between two frames', { who: 'navy', look: 'red', with: ['reston'], map: rooms('ash', 3, { sizes: [[8, 8], [4, 30], [10, 10]], straight: true, sides: 0, doors: true, props: [['stretcher', 0, 2, 1]] }),
    cast: [['wax', 0, 2, -1.5, { pose: 'lie' }]],
    intro: ['{relief: swelling} Jed stumbles into the light, weeping with relief.'],
    steps: [
      talk('Reach Jed', 'jed', 0, ['Jed: {relief: sobbing, overjoyed} You came. You actually came!'], { after: ['shot', 'pose:jed:lie'] }),
      fight('Drive back the gunman', 1, ['hunter', 'shade*2 hunter'], { r: 14, pre: ['{grief: stunned, spare} In one frame, Jed is alive. In the next, he is gone.', 'Navidson: {shock: shouting} When did you start carrying a gun?', 'Reston: {cross: fierce} Seriously? This place scares the hell out of me!'], say: '{cold: stark} The strobe freezes a figure with a rifle, far down the passage.' }),
      hold('Get Wax onto the stretcher', 0, 14, 'shade stalker', { fx: 'doors', pre: ['{urgent: rapid} Behind the gunman, doors slam. One after another after another.', 'Wax: {pain: delirious} Is that... is somebody there?'], r: 5 }),
      carry('Carry Jed out', 'jed', 0, 2, { found: ['Reston: {sad: gently} And Jed?', 'Navidson: {firm: grieving resolve} Leave the packs. I’m carrying him.'], say: '{grave: heavy} With the stretcher lashed to Reston’s chair, they begin the long way back.' }),
    ],
    notes: ['Frame by frame|{grave: sombre} Analysts have studied that fraction of a second as obsessively as any footage in history.',
      'Through the door|{tense: hushed} One last round punches through the door. Then the corridor seals itself in silence.'] }),

  scene('The Fourth of July', { who: 'johnny', look: 'night', map: street('la', 4),
    intro: ['Dr. Ogelmeyer: {calm: clinical} I’m writing you a prescription, and I’ve booked you with a colleague.', '{bitter: scoffing} Half an hour. A hundred and seventy-five bucks. I tore up the appointment card.'],
    steps: [
      use('Sell what you own', 'boombox', [[1, '{weary: flat} Stereo goes first. Forty-five bucks on the curb.'], [2, '{firm: shaky resolve} Then the CDs. Cleared every bottle and pill out of the apartment, too.']], { verb: 'Sell' }),
      fight('Night terrors', 2, 'shade*2 echo', { now: true }),
      go('Watch the fireworks alone', 3, { fx: 'fireworks', say: ['{muse: lonely} The sky over the city crackles and blooms.', '{sad: quiet realization} My birthday came and went weeks ago. I didn’t even notice.'] }),
    ],
    notes: ['No place for me|{bitter: tired} Maybe with insurance I’d have seen it differently. There’s no room for me in that system.'] }),
]);

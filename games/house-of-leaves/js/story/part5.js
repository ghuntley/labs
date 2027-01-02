// Chapters XVIII–XX.
import { act, chapter, scene, go, use, take, talk, meet, shoot, smash, listen, fight, boss, hold, flee, escort, choose, wait, measure, rhythm, seek, lead, carry, sneak, frame, beat, rooms, hallsOf, maze, vast, home, wild, street, arena, calm, quiet } from './dsl.js';

act('Return');

chapter('XVIII', 'Ash Tree Lane', 'Chapter XVIII', 'Karen goes back for Navidson. Three colonists went this way long before.', [
  scene('It always sells', { who: 'karen', look: 'interior',
    map: rooms(['motel', 'office', 'library'], 3, { sizes: [[9, 8], [10, 10], [14, 14]], props: [['filing', 1, -3, -3]] }),
    intro: ['{tell: purposeful} April ninth. Karen drives south to Virginia and takes a room at a motel.', 'Karen~tape: {firm: quiet resolve} I’m going back for Navy.'],
    steps: [
      use('Set the camera on the filing cabinet', 'hi8', [[1, 'Alicia Rosenbaum: {joke: flustered} Oh Lord, don’t aim that thing at me. I take a dreadful picture.', null, { dx: -2, dz: -2 }]], { verb: 'Set down camera' }),
      talk('Talk with Alicia over chamomile tea', 'alicia', 1, ['Alicia Rosenbaum: {warm: blunt concern} Honey, you look awful. Are you all right?', 'Karen: {sad: holding back tears} I haven’t seen him in almost six months.', 'Alicia Rosenbaum: {warm: consoling} Well, don’t you fret about the house. That place always sells.', 'Karen: {curio: suddenly alert} Always?', 'Alicia Rosenbaum: {tell: confiding} Near twenty owners in fifty years. One fella said it was too roomy. Another called it unstable.']),
      fight('Virginia’s ghosts', 1, ['echo*2', 'shade*3'], { now: true, pre: 'Alicia Rosenbaum: {wry: chuckling} [chuckles] I went hunting for a ghost story. Didn’t find a thing.' }),
      take('Find the journal', 'book', [[2, ['{curio: intrigued} A battered journal, bought for forty-eight dollars. Today it rests in the Lacuna Library.', '{grave: foreboding} January, 1610. The starving time at Jamestown. Three men set out to hunt.']]]),
    ],
    notes: ['Ash|{tell: antiquarian} An early account of Virginia commends the ash as fine timber for barrel hoops and ploughs.',
      'Marshland|Alicia Rosenbaum: {wry: shrugging} No burial ground, no old murder. Ground by the river’s far too marshy for graves.',
      'The long s|Editors: {prim: patient correction} Mr. Truant has mistaken the archaic long s for the letter f.'] }),

  scene('January 1610', { who: 'colonist', look: 'overcast', with: ['tiggs', 'verm'], weather: 'snow', env: { fog: [0.035, 0.03, 0, 0.98] },
    map: wild('winter', 5, { props: [['campfire', 2, 2, 1], ['bones', 3, -3, 0], ['stairsdown', 4, 0, -5, 0, { s: 1.4, light: 'BLUE', ly: 1, lr: 12 }]] }),
    intro: ['Colonist: {weary: dutiful record} The eighteenth of January. We hunt for deer, or any game. Always there is nothing.'],
    steps: [
      go('Search for game', 1, { say: 'Tiggs: {hope: shivering optimism} Our luck will turn. It has to turn.' }),
      rhythm('Make a fire in the frozen field', 2, 'burn', 4, { prop: 'firepit', verb: 'Kindle', say: ['Colonist: {dread: low} This is a terrible place we have wandered into.', 'Verm: {fear: haunted} Foul dreams came for me in the night.'] }),
      fight('The wind in the woods', 2, ['stalker*3', 'shade*2 stalker'], { now: true, say: 'Colonist: {dread: hushed} Strange, but the howling wind comforts us. It is the silence here I fear.' }),
      use('Record your dreams', 'book', [[3, ['Verm: {dread: croaking} I dreamed of bones.', 'Tiggs: {fear: trembling} I saw all the snow around us turn red.'], null, { fx: 'red' }]], { verb: 'Write' }),
      go('The last entry', 4, { say: ['Colonist: {shock: disbelieving cry} Stairs! We have found stairs!', '{grave: sombre} Come spring, two bodies were discovered beside the journal. The third man was never found.'], after: 'black' }),
    ],
    notes: ['The sun|Colonist: {hope: faint, yearning} The others dream of bones and blood. I dream of the sun.',
      'Blind spot|{muse: speculative} One theorist compares the house to the blind spot of the eye. Elsewhere, to the navel of the world.'] }),

  scene('Loose ends', { who: 'johnny', look: 'dusk',
    map: street('la', 5, { props: [['jacaranda', 1, 4, -4], ['jacaranda', 2, -9, 2], ['jacaranda', 3, 4, 3], ['gurney', 3, 2, 0, 90], ['trunk', 4, 2, 0, 20], ['sedan', 4, -6, 4, 0, { tint: '#4a4a50' }]] }),
    intro: ['{weary: restless} End of March. I’m getting evicted. Tonight I head east.'],
    steps: [
      talk('Sell the locket', 'old', 1, ['Dealer: {smug: appraising} A known maker. Forty-two hundred, and not a cent more.', '{bitter: seething} I handed it over with my letter still inside. Kept only the gold chain.'], { name: 'the dealer' }),
      fight('Swallow the rage', 1, ['shade*3', 'brawler*2'], { now: true, pre: '{angry: barely contained} Rage went through me like fire. I had to get out of there.' }),
      talk('Leave an envelope for Thumper', 'boss', 2, ['The Boss: {warm: wary} I’ll see she gets it, kid.', 'Johnny: {cold: smiling threat} You’d better.'], { name: 'your old boss' }),
      talk('Visit Lude in hospital', 'lude', 3, ['{guilt: heavy} The Gdansk Man jumped Lude in a parking lot and put him in the hospital.', 'Lude: {joke: pained but gleeful} My summer bonus, Hoss. I’m suing the guy. Then you and me blow it all on red in Vegas.', '{warm: quiet} After he fell asleep, I slid five hundred bucks under his door.'], { pose: 'lie', dx: 2, dz: 1.2 }),
      use('Lock the trunk in storage', 'trunk', [[4, ['{dread: uneasy} Jacarandas blooming everywhere. Everybody says they’re beautiful. They make my skin crawl.', '{guilt: weary farewell} Sorry I didn’t get any further. Maybe back east I’ll finally get some sleep.'], null, { dx: 0, dz: 1 }]], { verb: 'Store the trunk', hold: 1.2 }),
    ],
    notes: ['Under the wiper|{joke: dark laugh} Flyer on my windshield. They’ll pay fifty people to lose weight. [laughs] Have I got a book for them.',
      'The courtyard|{tense: uneasy} Flaze walked right past me like he’d never seen me. And something in that empty courtyard was watching.'] }),

  scene('Thank you, Edison', { who: 'karen', look: 'day',
    map: home(['front', 'foyer', 'bed', 'livingN', 'garden', 'kids'], { closet: false, props: [['wardrobe', 'hallDoor', 0, -1, 0, { tint: '#e8e8e8' }], ['candles', 'living', -1, 1.5], ['sleepbag', 'kids', 1.5, 1, 30, { tint: '#4a5a3a', ghost: true }]] }),
    intro: ['{tense: measured} The first evening, the power was out and she fled. The next day, in full sunlight, she returns.'],
    steps: [
      use('Try the light switch', null, [['foyer', 'Karen: {relief: wry murmur} Thank you, Edison.']], { verb: 'Flip the switch', fx: 'lightson' }),
      use('Check the shelves', 'shelves', [['bed', 'Karen: {puzzle: unsettled} Flush with the wall. The closet’s just... gone.']], { verb: 'Check' }),
      use('Open the door in the north wall', null, [['livingN', ['{tell: anticlimax} A shallow white closet. Nothing more.', 'Karen: {relief: disbelieving laugh} [laughs] A closet.', '{sad: poignant} Without a reason to fear, she is suddenly without a reason to hope.']]], { verb: 'Open' }),
      talk('Show the newlyweds around', 'guest2', 'kitchen', ['Buyer: {joy: gushing} Oh, it’s so cute! A little small, but so charming.', 'Karen: {firm: quiet decision} Alicia, I’ve changed my mind. I’m keeping it.'], { name: 'the buyers' }),
      rhythm('Tend the garden', 'garden', 'dig', 4, { prop: 'flowers', verb: 'Weed', say: ['{warm: gentle} She weeds, and plants, and hums old lullabies.', '{warm: fond} Her smile has changed. Crooked now, and wholly her own.'] }),
      seek('May 4th. Listen for him.', null, [['living', ['Karen~phone: {eager: breathless conviction} He’s alive, Billy. I heard his voice last night.', 'Reston: {sad: gently} Karen, he’s been in there over a month. I don’t see how anyone could survive that.'], 'Listen']]),
      fight('Hold on to hope', 'living', ['echo*2 wisp*2', 'shade*3'], { now: true }),
      take('May 10th. Something in the children’s room.', 'tapes', [['kids', ['{shock: astonished} Navidson’s clothes. His sleeping bag. Reels of film and a dozen tapes strewn across the floor.', 'Karen~phone: {urgent: shaking} Billy, get over here. Now.']]], { verb: 'Gather' }),
      use('Rewind a tape', 'hi8', [['kids', '{dread: slow, chilling} Behind her, the wall of children’s drawings vanishes into black. [pause] It waits for her to turn around.', null, { dx: -1.5, dz: 1 }]], { verb: 'Play', hold: 1.5, after: ['lightsout', 'shift'] }),
    ],
    notes: ['The unread journal|{curio: intrigued} That spring Karen fills an entire journal. Not a single word is ever revealed.',
      'Morning and evening|{sad: tender} She telephones the children twice each day. Before long, they stop asking after their father.'] }),
]);

chapter('XIX', 'Delial', 'Chapter XIX', 'The simplest reason of all: he wanted a better picture.', [
  scene('Seven stages', { who: 'navy', look: 'vast', mods: { flares: 4 },
    map: vast([[8, 8], [14, 14], [16, 16], [14, 14], [26, 26]], { props: [['transit', 1, 3, 0], ['ashrock', 2, -3, 2, 0, { s: 1.5 }], ['arriflex', 3, 2, -2, 200], ['monolith', 4, -6, -8, 20, { light: 'COOL', ly: 6, lr: 20 }]] }),
    intro: ['{wry: perceptive} Let us not overlook the most obvious reason Navidson returned. He wanted a better photograph.'],
    steps: [
      go('Explorer: leave safety behind', 1, { say: '{firm: ceremonial} Seven stages on the road to becoming an artist. First, the Explorer. Courage.' }),
      frame('Surveyor: recognise where you are', 'transit', [[1, '{curio: ceremonial} The Surveyor. Vision.', null, { dx: -3, dz: -3 }]]),
      smash('Miner: dig out what matters', 'ashrock', [[2, '{firm: forceful} The Miner. Strength.']], { hits: 3 }),
      hold('Refiner: wait for the light', 2, 14, 'wisp shade', { say: '{calm: unhurried} The Refiner. Patience.' }),
      rhythm('Designer and Maker: build the frame', 3, 'crank', 4, { prop: 'arriflex', verb: 'Wind the camera', say: ['{tell: ceremonial} The Designer, intelligence. The Maker, experience.', '{wry: pointed} Speed must never be mistaken for ease.'] }),
      choose('Artist: leave room in the frame', 4, '{muse: instructive} And the Artist. Where shall the empty space fall?', [['To the right', '{muse: illuminating} That empty third belongs to the photographer. And to every one of us who looks.'], ['A little nearer', '{hope: tender} Set a fraction closer to the lens, and she seems still within our reach.']], { prop: 'arriflex' }),
      fight('Nothing between you and it', 4, ['stalker*3', 'keeper echo'], { now: true }),
    ],
    outro: ['{grave: ominous} Always before, another stood between Navidson and death. This time, no one else will occupy the frame.'],
    notes: ['See diagram|Editors: {prim: tactful} We presume the author’s blindness prevented him from supplying the diagram.',
      'Within reach|{hope: reflective} Some credit that subtle imbalance with the relief that poured in after publication.',
      'Anyone could do that|{cross: scornful} People dismiss the photojournalist. Anyone could take that picture, they say, if only they were there.'] }),
]);

chapter('XX', 'Exploration #5', 'Chapter XX', 'Alone, on a bicycle, with two weeks of food and one book.', [
  scene('Downhill both ways', { who: 'navy', look: 'vast', mods: { ride: true, flares: 4, noFight: true, noSupply: true },
    map: { kind: 'run', n: 8, seg: 44, widths: [6, 8, 4, 10, 6, 20, 40, 48], hs: [4, 6, 2.6, 10, 3, 20, 60, 60], props: [['tent', 's0', 0, 0, 0, { s: 0.8, tint: '#3a4a6a' }]] },
    intro: ['{tell: brisk inventory} April first. A hand-wound Bolex, a pocket recorder, a mountain bike pulling a trailer. And a single book.', 'Navidson~tape: {calm: unhurried} I’m in no hurry.'],
    steps: [
      take('Mark the seventh mile', 'marker', [[1, '{tell: observant} This time he shuns the staircase and follows the corridors.']]),
      go('Keep riding', 2, { r: 5, say: 'Navidson~tape: {puzzle: curious} It’s getting easier. The floor’s sloping. All I’m doing now is braking.' }),
      take('Camp after 163 miles', 'thermos', [['s0', ['Navidson~tape: {weary: calculating} That’ll be a week’s climb back, at least.', '{dread: quiet} At morning he turns for home, and finds himself coasting downhill once more.']]], { after: 'warp:3' }),
      go('Ride on', 4, { r: 5, fx: 'growl', say: 'Navidson~tape: {tense: unsettled} No matter which way I turn, it tilts down.' }),
      go('The ceiling drops, then lifts away', 5, { r: 6, after: 'shift', say: '{awe: astonished} On the fifth day he travels four hundred and twenty-eight miles.' }),
      go('Out onto the plateau', 6, { r: 8, say: 'Navidson~tape: {awe: weary wonder} Like an infinite billiard table. Direction doesn’t mean anything anymore.' }),
      take('Set out twelve flares', 'flare', [[6, '{tell: precise} The first exposure. Twelve points of light.', null, { dx: -8, dz: -10 }], [7, '{tense: uneasy} In the second, they have drifted farther off.', null, { dx: 10, dz: 8 }], [7, '{dread: alarmed} In the third, only streaks. Something is moving.', null, { dx: -6, dz: -12 }]], { seq: true }),
      go('The odometer breaks', 8, { r: 6, fx: 'roar', say: ['Navidson~tape: {pain: shaken, breathless} Threw the bike down. Trailer’s wrecked. I slid right to the edge.', 'Navidson~tape: {fear: hushed} No wind. No sound. Just this emptiness, reaching up for me.'], after: 'quake' }),
    ],
    notes: ['Never alone|{grave: warning} No one, the old warning goes, should descend into the underworld alone.',
      'A pantheon of absence|{muse: solemn} Walls that retain no mark and abolish every trace.'] }),

  scene('Up', { who: 'navy', look: 'vast', map: { kind: 'spiral', up: true, top: 'room', bottom: 'none', shaft: true, route: [2, 3, 4, 5, 6, 7], props: [['', 5, 1, 0, 0, { light: 'COOL', ly: 5, lr: 12 }]] },
    intro: ['{urgent: sudden} The instant his foot touches the stair, the floor beneath vanishes, taking the bicycle and most of his supplies.'],
    steps: [
      flee('Outrun the vanishing floor', 2, { r: 4 }),
      fight('No landings, no exits', 3, ['shade*2 wisp*3', 'stalker*2 echo'], { now: true }),
      go('The last step', 5, { r: 4, say: '{tense: hushed} A cramped round chamber. Black rungs ascend into a narrow shaft.' }),
      rhythm('Climb the rungs', [5, 3, 0], 'climb', 6, { verb: 'Climb', face: 90, say: ['{weary: laborious} Hour upon hour. Hand over hand.', 'Navidson~tape: {firm: exhausted grit} Keep going. Just keep going.'] }),
    ],
    notes: ['Above|{muse: philosophical} Ascent has forever signified redemption. Even those who doubt heaven cannot exchange up for down.',
      'Escher|{wry: amused} In Escher’s house of stairs, every direction leads upward for someone.'] }),

  scene('The window', { who: 'navy', look: 'deep', mods: { crawl: true, noFight: true, noSupply: true },
    map: { kind: 'run', n: 4, seg: 12, widths: [4, 2, 2, 24], hs: [3, 2, 1.6, 20], props: [['floatwin', 4, 0, -2, 0, { y: 2, s: 1.6, fx: 'glow', fs: 2, fy: 4, light: 'COOL', ly: 4, lr: 26, lk: 3 }]] },
    intro: ['Navidson~tape: {wry: exhausted irony} These walls are actually a relief. Never thought I’d be happy to see the maze again.'],
    steps: [
      go('Crouch and push the pack ahead', 1, { say: '{tense: constricted} The passage narrows until he must crawl flat on his belly.' }),
      go('Drag yourself on', 2, { say: 'Navidson~tape: {pain: gritting teeth} [groans] My leg. Keep moving.' }),
      go('Emerge', 3, { r: 4, say: ['{awe: breathless} In an immense room hangs a solitary window.', 'Navidson~tape: {hush: fragile wonder} I’m scared it’ll vanish if I get closer. I could just sit here and look at it.'] }),
      go('Go closer', 4, { r: 5, say: '{sad: hollow} Nothing changes. Beyond the glass, only further darkness.' }),
    ],
    notes: ['Fuit Ilium|{wry: erudite} His final matches came from a tavern near Oxford, whose landlord printed the epitaph of Troy upon the cover.'] }),

  scene('One page, one match', { who: 'navy', look: 'void', weather: 'embers', mods: { candle: true, noSupply: true },
    map: arena({ span: 22, boundless: true, round: true, props: [['slab', 1, 0, 0, 0, { s: 2, y: 0.05, ghost: true }]] }),
    intro: ['{grave: precise} Twenty-four matches. Twelve seconds apiece. A book of seven hundred and thirty-six pages.'],
    steps: [
      go('Sit down on the slab', 1),
      rhythm('Burn each page to read the next', [1, -2, 0], 'burn', 5, { prop: 'book', verb: 'Burn and read', fx: 'burn', say: '{muse: fascinated} He twists each finished page into a taper, and by its light reads the next.' }),
      hold('Read faster than the fire', 1, 16, 'wisp shade echo', { pre: '{urgent: quickening} He falls behind. The cover goes into the flame. Then the spine.', say: '{grave: stark} One page remains. One match.' }),
      use('Strike the last match', 'page', [[1, '{awe: hushed} His eyes race down the page a breath ahead of the fire. [pause] Then the book is gone.', null, { fx: 'burn' }]], { verb: 'Strike', hold: 2, after: 'black' }),
    ],
    notes: ['Six minutes of black|{wry: amused} Six minutes of darkness on screen. Audiences fidgeted, critics quarrelled, and comedians feasted.'] }),

  scene('Falling', { who: 'navy', look: 'void', weather: 'stars', mods: { float: true, calm: true, noFight: true, noSupply: true }, music: 'sorrow',
    map: { kind: 'abyss', n: 7, props: [['', 6, 0, -10, 0, { fx: 'star', fs: 1.5, fy: 3, light: 'BLUE', ly: 3, lr: 30, lk: 3 }]] },
    intro: ['Navidson~tape: {weary: faint, slow} Nothing left. So cold. [pause] The slab’s gone. I’m floating. Or falling. Can’t tell.'],
    steps: [
      go('Drift', 1, { r: 5, say: 'Navidson~tape: {calm: eerie acceptance} There’s no bottom. Not for me. Only my end.' }),
      take('Tom', 'keys', [[2, 'Navidson~tape: {sad: delirious, tender} Tom? Is this where you went? Don’t look down, huh?']]),
      take('Delial', 'print', [[3, 'Navidson~tape: {muse: drifting} Been falling so long it feels like floating up.']]),
      take('The children', 'nightlight', [[4, '{sad: tender} He hums an old tune about a girl named Daisy and a bicycle made for two. He muddles the words.']]),
      take('Karen', 'locket', [[5, ['Navidson~tape: {grief: broken whisper} Karen. I’ve lost you.', 'Navidson~tape: {warm: faint, soothing} Don’t be scared.']]]),
      go('A fleck of blue', 6, { r: 6, say: ['Navidson~tape: {hope: croaking disbelief} Light. Can’t be. I see light. Care...'], after: 'white' }),
    ],
    outro: ['{hush: spare} Enough light to be seen in, too little to see with. [pause] The reel is spent.'],
    notes: ['Fool’s fire|{puzzle: doubtful} Was it merely a will-o’-the-wisp? Foolish fire?'] }),
]);

// The appendices, the index and the last page.
import { act, chapter, scene, go, use, take, talk, meet, shoot, smash, listen, fight, boss, hold, flee, escort, choose, wait, measure, rhythm, seek, lead, carry, sneak, frame, beat, rooms, hallsOf, maze, vast, home, wild, street, arena, calm, quiet } from './dsl.js';

act('Appendices');

chapter('A1', 'Zampanò', 'Appendix I: A–F', 'Journals, fragments and poems left outside the Record.', [
  scene('Bits', { who: 'zampano', look: 'dim',
    map: hallsOf(['flat', 'library', 'flat', 'study', 'flat'], 5, { size: [9, 12], props: [['clock', 1, 2.5, -2], ['obelisk', 2, -2, -2, 0, { s: 0.6 }], ['trash', 3, 2, 1]] }),
    intro: ['Johnny: {tell: offhand} The old man wrote plenty besides the Record. Here’s some of what was left.'],
    steps: [
      take('1955', 'page', [[1, ['{firm: youthful conviction} Of Art in general I know nothing. My own art speaks for me. It shows me the way.', '{curio: wondering} Are we, then, inhabited by history?']]]),
      use('1969: kill an hour', 'clock', [[1, '{weary: desolate} Who has never murdered an hour, deliberately, minute by minute? The only evidence is the shadow beneath your eyes.', null, { dx: 1, dz: 0 }]], { verb: 'Wait it out', hold: 2 }),
      take('1970', 'page', [[2, '{hope: yearning} Perhaps, at the margins of the dark, I might invent a son who is not lost. One who keeps the promise I failed to keep.']]),
      fight('This terror that hunts', 2, ['stalker*2 shade', 'echo*2'], { now: true, pre: '{dread: clipped} This terror that hunts.' }),
      take('1985 and 1989', 'page', [[3, '{muse: eerie} My dreams hold vampires, and God, and at times nothing at all. Even then, the dream is mine.'], [3, '{joke: playful, self-mocking} A maze. Amazing. A-maze-ment. [chuckles] Permit an old man his little games.']], { spread: 3 }),
      use('1991: dictate', 'paperstack', [[4, '{angry: furious shouting} Yes, write it down! Every single word I say!']], { verb: 'Dictate' }),
      choose('1992: the courtyard', 4, '{bitter: raging} I’m going to die in this dusty courtyard. What do you know of bitterness? Get out!', [['Leave', '{plead: suddenly vulnerable} No. Stay. Please stay. Let’s read something.'], ['Stay', '{guilt: softening} Forgive me. I’m merely old. Come, let us read something.']], { dx: 2 }),
    ],
    notes: ['Outline|Johnny: {tell: informative} He left an outline of the whole film, plus a possible title for every chapter.',
      'Hands|Editors: {prim: explanatory} Entries in the author’s own hand are so marked. Letters denote the succession of scribes who followed.',
      'An early fall|{wry: saluting} Captain Kittinger, leaping from the edge of space. You’ve brought us an early fall this year.',
      'Cenotaph|{grief: spare} I have no words. The finest of monuments.',
      'Stars|{awe: incantatory} Stars to live by. Stars to navigate by. Stars to die by.',
      'Long books|{wry: sardonic} Authors of long books have nothing to say. Authors of short books have even less.',
      'Prometheus|{muse: delighted} Prometheus, who stole fire for mankind. Surely he was a book.'] }),

  scene('Feeling is believing', { who: 'zampano', look: 'interior', map: rooms(['store', 'records', 'office'], 3, { size: [10, 12] }),
    intro: ['{smug: relishing} September, 1978. A letter to the editor. Seeing is believing, but feeling is likely best.'],
    steps: [
      use('Examine the dealer’s wares by touch', 'cache', [[1, '{cold: precise disdain} Wrong finish. Missing fittings. These wartime rarities were manufactured decades afterward.']], { verb: 'Feel', hold: 1.5 }),
      talk('Confront the dealer', 'suit', 1, ['{firm: icy} These are counterfeits, sir.', 'Dealer: {angry: indignant} Security! Remove this drunken vagrant from my store!'], { name: 'the dealer', dx: 2 }),
      fight('Escorted out', 1, ['brawler*2', 'brawler'], { now: true, say: '{wry: cutting} I suppose in his world, ginger ale passes for bourbon.' }),
      use('Write to the editor', 'letter', [[2, 'Editors: {prim: apologetic} Our apologies. The dealer has withdrawn his claims and declines further comment.']], { verb: 'Write' }),
    ],
    notes: ['Pieces|Johnny: {curio: sifting} A few scraps survived. An ink-blotted page, strips of typing, one rough sketch.'] }),

  scene('The missing song', { who: 'zampano', look: 'night', map: wild('beach', 4, { xs: [38, 48, 46, 46], props: [['boat', 2, 26, -6, 30, { y: -1.1, abs: true, ghost: true, light: 'CANDLE', ly: 3, lr: 16 }], ['campfire', 3, 2, 0]] }),
    intro: ['{muse: nocturnal reverie} Late at night I often think of Quesada and Molino, crossing those shallow waters. What did they glimpse of themselves in the dark waves?'],
    steps: [
      go('Walk to the shore', 1, { say: '{tell: grandly} I include their song here, in its entirety.' }),
      listen('Listen for the song', [[2, 'Editors: {flat: laconic} Missing.']]),
      fight('What the dark water holds', 2, ['echo*2 wisp*3', 'keeper'], { now: true }),
      go('Rest by the fire', 3, { say: 'Reader: {warm: apologetic} Please forgive me for keeping this. An old man’s mind wanders just as a young one’s does.' }),
    ] }),

  scene('That Place', { who: 'zampano', look: 'dusk', weather: 'leaves',
    map: wild('field', 5, { props: [['swing', 0, 3, -4], ['bones', 1, -2, 0], ['', 2, 0, 0, 0, { fx: 'mist', fs: 2 }], ['ironfence', 3, -4, 0, 90], ['ironfence', 3, 4, 0, 90], ['barn', 4, 0, -14, 0, { tint: '#8a2a20' }], ['railfence', 4, -6, -4], ['railfence', 4, 6, -4]] }),
    intro: ['{warm: reciting a poem} A summer of swings and root beer. And from some distant place, the low bellow of a dragon.'],
    steps: [
      use('A white bone in the sand', 'bones', [[1, '{muse: ominous gentleness} No child would notice it while the sun still shone.']], { verb: 'Look' }),
      go('Fog at dusk', 2, { say: ['{dread: creeping} Two eyes, pale as autumn moons.', '{grave: chilling} That August, some of the children wandered down to that place. They never returned.'] }),
      boss('The panther', 3, 'The Panther', { hpMul: 0.7, kind: 'panther', say: '{cold: measured} Patience is the darkest aspect of power.' }),
      go('The red barn', 4, { r: 6, say: ['{sad: wistful} They say a hermit once lived here. One day he simply walked away.', '{awe: elegiac} And this whole blue world appears a house of leaves, one breath before the wind.'] }),
    ],
    outro: ['{warm: a tender vow} Be my roots, and I shall be your shade. Even when nothing remains of us, I will remember you.'],
    notes: ['At first sight|{warm: lovestruck} Natasha, I love you, though I know love is more than the sight of you.',
      'Wrists|{warm: intimate} The angles of your wrists keep a mystery no history has recorded.',
      'La Feuille|Editors: {prim: brief} The leaf. The remainder is illegible.'] }),
]);

chapter('A2', 'The Pelican Poems', 'Appendix II: A–D', 'Johnny’s sketches, a summer of verse across Europe, and his father’s obituary.', [
  scene('Sketches and collages', { who: 'johnny', look: 'dim', mods: { candle: true }, map: rooms(['studio', 'loft'], 2, { sizes: [[10, 10], [14, 14]], props: [['polaroids', 0, 0, -5, 0, { y: 1.1, s: 1.2 }], ['easel4', 1, -3, -2, 30], ['easel5', 1, 3, -2, -30], ['wallnotes', 1, 0, -6.8, 0, { y: 1, s: 1.5 }]] }),
    intro: ['Editors: {prim: courteous} Owing to the unexpected volume of inquiries, Mr. Truant has kindly supplied additional material.'],
    steps: [
      frame('Polaroids', null, [[0, '{puzzle: uneasy} Numbered snapshots. Maybe the same ones from that hotel.', null, { dx: 2, dz: -2 }]]),
      use('Study the sketches', null, [[1, '{tense: absorbed} Floor plans folded on top of each other. Hallways dropping into a black spiral.', null, { dx: -3, dz: -1 }]], { verb: 'Study' }),
      fight('Lines that will not hold still', 1, ['wisp*4', 'shade*2'], { now: true }),
      use('The collage', null, [[1, '{wry: sheepish} Stamps, tickets, torn labels. Bits of some questionnaire about fear.', null, { dx: 0, dz: -4 }]], { verb: 'Study' }),
    ] }),

  scene('Pelican Jake', { who: 'johnny', look: 'golden', music: 'wonder',
    map: street('euro', 6, { gap: 18, props: [['clock', 0, -3, -3, 90], ['cat', 2, 1.5, -1, 200, { s: 1.4 }], ['smalltable', 3, -2, 0], ['plinth', 5, 0, -4, 0, { s: 1.3 }], ['bullhead', 5, 0, -4, 0, { y: 1.3, s: 3 }], ['castle', 5, 0, -60, 0, { ghost: true, extra: { far: true } }]] }),
    intro: ['{eager: youthful bravado} Summer of ’88. One backpack, one Pelican pen, a couple hundred bucks.'],
    steps: [
      take('New Haven', 'page', [[0, '{warm: nostalgic} First poem. For Claudia. A clock ticking away in the corner.', null, { dx: 1, dz: -3 }]]),
      take('Warsaw', 'page', [[1, '{joke: self-deprecating} Left poems in cafés all over Warsaw. One lady taught me I absolutely cannot dance.']]),
      talk('Kraków', 'mallory', 2, ['{joke: mock epic} Thunder at the gate! An omen of war!', '{joke: deflating} Nope. Just Patter the cat, yelling for his milk.'], { name: 'Patter' }),
      listen('Hamburg', [[3, '{muse: dreamy} A hat shop in Copenhagen. Then a flute on a corner in Hamburg.']]),
      take('Paris', 'page', [[4, '{joke: gleeful} Paris. I wrote a poem about a melon. On the melon.']]),
      fight('Madrid, after the bullfight', 5, ['stalker*3', 'keeper'], { say: '{smug: mischievous} In Toledo I stuttered on purpose, purely to drive my friends crazy.' }),
    ],
    notes: ['Companions|{wry: evasive} Easle, Stave, Quisling. Friends? Cats? Figments? Your guess is as good as mine.',
      'Carcassonne|{joke: playful} Tea under the ramparts of Carcassonne. Tried my hand at a little magic.'] }),

  scene('The gold coin', { who: 'johnny', look: 'day', music: 'wonder',
    map: wild('ruins', 5, { props: [['gate', 3, 0, -6, 0, { ghost: true }], ['column', 4, -4, -2], ['column', 4, 4, -2], ['lonewall', 4, 0, -5.5, 0]] }),
    intro: ['{warm: fond} Rome, then the train down to Brindisi. A stranger shared her sandwich with me.'],
    steps: [
      take('Paxos', 'page', [[1, '{joy: carefree} Wine spilled on the tablecloth. A whole wall of chatter tumbling down.']]),
      choose('The lie', 2, '{eager: storyteller} A gold coin drops right into Pelican’s hat.', [['Keep it', '{joke: confessing} Okay, truth is, there was never a coin. Or a hat.'], ['Spend it', '{joke: confessing} Okay, truth is, there was never a coin. Or a hat.']], { prop: 'penny' }),
      fight('Mycenae', 3, ['shade*3', 'echo*2 stalker'], { say: '{smug: boastful} Three poems in a single day. Each for a different French traveller.' }),
      take('Olympia', 'page', [['s1', '{warm: generous} A wish for nobody in particular. Keep the brooding for me. You take the world.']]),
      rhythm('Paris, two years later', [4, 0, -3.5], 'knock', 3, { wall: 'bare', against: 'lonewall', along: 0.05, verb: 'Tap the wall', say: '{muse: wistful} Tap, tap, tap. The house my friends talked about was still standing. I’d like to go back someday.' }),
    ] }),

  scene('Obituary', { who: 'donnie', narr: 'Editors', look: 'golden', mods: quiet, music: 'sorrow',
    map: wild('field', 5, { gap: 22, props: [['plane', 1, 7, -2, -70], ['plane', 2, -8, 0, 60, { tint: '#c8a020' }], ['plane', 3, 10, -10, 200, { y: 14, ghost: true }], ['truck', 4, 6, -6, 30, { tint: '#5a6a7a' }]] }),
    intro: ['{prim: respectful} July, 1981. At Mr. Truant’s request, his father’s surname has been omitted.'],
    steps: [
      go('Dorset, Vermont', 1, { say: '{tell: measured obituary} Born in Dorset, Vermont. Raised in Ohio. Served in the Air Force.' }),
      go('Nebraska', 2, { say: '{tell: measured} He dusted crops in Nebraska, carried mail in Alaska, and spent one winter flying a spotter plane off Norway.' }),
      go('Air shows', 3, { say: '{warm: gently} He flew for an airline and performed stunts at air shows. A friend recalled that Donnie never looked so at ease as when he was flying.' }),
      go('Grounded', 4, { say: ['{sad: restrained} A routine examination revealed a heart attack he had suffered in his sleep. His license was suspended.', '{grave: quiet} He found work with a trucking company. The driver fell asleep at the wheel.'] }),
    ],
    outro: ['{sad: spare} He is survived by his wife, and one son.'] }),
]);

chapter('A3', 'The Whalestoe Letters', 'Appendix II: E', 'Seven years of letters from a mother to her son.', [
  scene('1982–1984', { who: 'kid', look: 'day', mods: quiet, music: 'home',
    map: wild('woods', 5, { dense: 0.6, props: [['campfire', 1, 2, 0], ['kite', 3, 3, -8, 0, { y: 9, s: 2, tint: '#d04040', extra: { soar: 2.5, soarV: 0.5 } }], ['tent', 3, -5, 0, 40, { tint: '#3a6a4a' }]] }),
    intro: ['Pelafina: {warm: fragile tenderness} My dear child. Your mother is here. Not entirely, but here.', 'Pelafina: {joke: whimsical} Love can shelter anywhere, you know. Even in a big toe.'],
    steps: [
      take('November 1982', 'letter', [[0, 'Pelafina: {hope: wistful} Are you happy there? Do they give you cocoa and great slices of lemon meringue pie?', null, { dx: 1, dz: -4 }]]),
      rhythm('Run away', 1, 'burn', 3, { prop: 'firepit', verb: 'Make camp', say: 'Pelafina: {shock: amused admiration} Heating hot dogs in a park over a tin of fuel? My clever, sturdy boy.' }),
      take('A dictionary', 'book', [[2, 'Pelafina: {firm: loving instruction} Go to your dictionary, and go often. Never neglect that mind of yours.']]),
      use('Write back', 'letter', [[2, 'Pelafina: {joy: overwhelmed with love} Your letter! I shall keep it always. I’ll wear it like a heart.', null, { dx: 2, dz: 1 }]], { verb: 'Write', hold: 1.2 }),
      take('Summer camp', 'ribbon', [[3, '{warm: fond} She pinned up my blue ribbons where she could see them, and tied pink ones in her hair.'], [3, 'Pelafina: {wry: confiding} Your father’s only quarrel was with gravity. The fighting, I’m afraid, comes from my side.']], { tint: '#3060d0', spread: 4 }),
      go('Boarding school', 4, { say: 'Pelafina: {warm: lyrical} Your words are to your soul what leaves are to the branches.' }),
    ],
    notes: ['Midsummer|Pelafina: {warm: radiant} Born on the sunniest day of the year. You have always been my light.',
      'Old soul|Pelafina: {joy: proud} Every nurse in that ward declared you an old soul.',
      'A dream of gods|Pelafina: {awe: rapturous} I dreamed the gods assembled to honour you. The jealous ones, I drove away.'] }),

  scene('1985–1988', { who: 'pelafina', narr: 'Pelafina', look: 'dim', mods: { warp: 0.15 },
    map: hallsOf(['ward', 'ward', 'asylum', 'asylum', 'asylum'], 5, { size: [9, 12], corrStyle: 'asylum', jitter: true, sides: 3 }),
    intro: ['{sad: weary confession} Winter was unkind to me. I am not what I once was.'],
    steps: [
      talk('The first visit', 'kid', 1, ['{joy: rapturous} You gather light, my darling. Your mother loves you as sailors loved the stars.', '{tense: anxious} You looked back only twice. Once was too often for Orpheus.'], { name: 'Johnny' }),
      talk('The New Director', 'director', 2, '{bitter: suspicious} There is a sneer in every word the New Director speaks to me.', { name: 'the New Director' }),
      use('Arrange a secret sign', 'letter', [[2, '{hush: conspiratorial whisper} Put a small check mark in the lower corner. Not too large. Not too small. Our little code.', null, { dx: 2, dz: 1 }]], { verb: 'Write' }),
      fight('Suspicion', 3, ['echo*2', 'shade*3 wisp*2'], { say: '{manic: frantic} They’re keeping our letters! I know they are!' }),
      take('Gather the letters that never arrived', 'letter', [['s0', '{plead: desperate} For every letter of yours I wrote five in return. Five!'], ['s1', '{fear: anguished} Another fight. Another school. Oh, my poor boy.'], [4, '{plead: lonely} Why does no one come?']], {}),
      hold('1988', 4, 14, 'wisp echo shade', { say: '{grief: lost, repeating} Johnny. Johnny. Johnny.' }),
    ],
    notes: ['The Spanish doll|{dread: feverish} I am bound up like that old Spanish doll I once hid away in an attic.'] }),

  scene('1988–1989', { who: 'johnny', look: 'overcast', mods: quiet, music: 'sorrow',
    map: wild('autumn', 4, { props: [['institute', 0, 0, 22, 180, { s: 0.8 }], ['bench', 1, 2.5, 0, -90], ['suitcase', 2, 1.5, 0, 30, { tint: '#8a5ab0' }]] }),
    intro: ['{hope: cautious} Late 1988. My mother woke up like she’d been asleep for years.'],
    steps: [
      talk('Visit after Europe', 'pelafina', 1, ['Pelafina: {guilt: lucid, rueful} That cruel New Director was the old one all along. The same kind man who has cared for me for years.', 'Pelafina: {joy: laughing} [laughs] Four months across Europe with a backpack and a pen! You tell it so beautifully.'], { join: 'pelafina' }),
      use('A suitcase', null, [[2, 'Pelafina: {eager: hopeful} Might you buy me a suitcase? Amethyst, perhaps. Or lilac. I expect to be travelling soon.']], { verb: 'Read her request' }),
      go('May 3rd', 3, { say: ['Pelafina: {calm: serene farewell} Your father will come for me very soon. You, though, my darling, must remain a little longer.', 'Pelafina: {warm: tender plea} Do that for me.'], leave: 'pelafina' }),
      take('One item of jewellery', 'locket', [[3, ['Editors: {grave: formal regret} We regret to inform you that your mother died at the institute on the evening of May fourth, 1989.', '{sad: quiet} That September, I picked up her locket.'], null, { dx: 0, dz: -3 }]]),
    ] }),
]);

chapter('A4', 'Various Quotes', 'Appendix II: F', 'Other voices on houses, mazes, memory and echoes.', [
  scene('The house beneath the house', { who: 'johnny', narr: 'Zampanò', look: 'dim',
    map: rooms(['foyer', 'library', 'tavern', 'church', 'concrete'], 5, { sizes: [[10, 10], [12, 12], [12, 12], [14, 18], [20, 20]], corr: [4, 6], cw: 3 }),
    intro: ['{muse: illustrative} Jung imagined the mind as a house. A modern upper storey, a medieval hall, a Roman cellar, and beneath it all, a cave.'],
    steps: [
      use('The upper floor', 'book', [[0, '{warm: aphoristic} Pascal. The heart has reasons that reason cannot know.', null, { dx: 1, dz: -2 }]], { verb: 'Read' }),
      use('The library', 'book', [[1, '{sad: elegiac} Proust. Every book a cemetery, where most names on the stones have faded.']], { verb: 'Read' }),
      fight('The old hall', 2, ['shade*3', 'brawler*2'], { pre: '{firm: rousing} At Maldon, the warriors vowed their courage would grow as their strength dwindled.' }),
      use('The labyrinth', 'book', [[3, '{curio: scholarly} Pliny swore labyrinths were real. Galileo held that without mathematics, one gropes through a darkened maze.']], { verb: 'Read' }),
      boss('The cave beneath', 4, 'What Lies Under the Cellar', { hpMul: 0.7, kind: 'minotaur', look: { rim: [0.9, 0.7, 0.4] } }),
    ],
    notes: ['Windows|{awe: vertiginous} Baudelaire gazed through every window and beheld only the infinite.',
      'Vesuvius|{dread: vivid} The younger Pliny. Darkness such as falls when a lamp is quenched in a sealed room.',
      'Lethe|{muse: flowing} Milton’s river of oblivion meanders like a labyrinth of water.'] }),

  scene('Echoes', { who: 'johnny', narr: 'Zampanò', look: 'golden', mods: quiet, music: 'wonder',
    map: wild('alaska', 4, { xs: [44, 48, 48, 48], clear: 8, vista: [[[1, 8, 12], 0, -70, 12]], props: [['boulder', 1, -4, 2], ['reeds', 1, 7, 3, 0, { s: 0.6 }], ['reeds', 2, 7.5, 4, 50, { s: 0.7 }], ['reeds', 3, 7, -3, 90, { s: 0.6 }]] }),
    cast: [['doe', 2, 14, -5, { hidden: true, yaw: -70, o: { exact: true, wade: [-10, 3] } }]],
    intro: ['{calm: gentle} A few poems concerning those who call out, and what answers.'],
    steps: [
      listen('Call across the water', [[1, '{sad: wistful} Only his own voice returns. He aches for a reply that is more than imitation.', null, { dx: 4, dz: -3 }]]),
      go('Something is crossing', 2, { fx: 'show:doe', say: '{awe: hushed} No human answers. A great stag comes wading from the lake.' }),
      listen('Ask the echo', [[3, ['Voice~echo: {calm: serene} Leaves.', 'Voice~echo: {calm: luminous} Light.', '{warm: reverent} Love, wrote Simone Weil, is no consolation. It is light.']]]),
    ],
    notes: ['If love is absent|{sad: grave} Pound, grown old amid his ruins, decided that a house without love contains nothing at all.'] }),
]);

chapter('A5', 'Contrary Evidence', 'Appendix III, Index, Yggdrasil', 'Proof that should not exist, an index of absences, and one last tree.', [
  scene('Contrary evidence', { who: 'johnny', look: 'interior',
    map: rooms(['library', 'records', 'museum', 'loft', 'edit'], 5, { size: [11, 13], props: [['dollhouse', 3, 0, -2.5, 0, { s: 2.5 }], ['painting', 2, 0, -5, 0, { y: 1, s: 2.5 }]] }),
    intro: ['Editors: {prim: pointed} Contrary evidence.'],
    steps: [
      use('A volume of history from 1886', 'book', [[0, '{shock: rattled} 1886. That’s the exact book I swore didn’t exist.', null, { dx: 1, dz: -2 }]], { verb: 'Inspect' }),
      use('A comic from 1993', 'page', [[1, '{puzzle: baffled} A fanzine comic from ’93. It’s the rescue. Panel for panel.']], { verb: 'Inspect' }),
      fight('Panels come alive', 1, ['shade*2', 'hunter'], { now: true }),
      use('A painting of the Great Hall', null, [[2, '{awe: uneasy} Somebody painted the Great Hall. Hung it in a New York gallery.']], { verb: 'Inspect' }),
      use('An architect’s model', null, [[3, '{tense: unsettled} An architecture student built a model of the house.']], { verb: 'Inspect' }),
      use('A still from Exploration #4', 'vhs', [[4, '{dread: hushed} A frame from the fourth exploration. A man looking in. Or out.']], { verb: 'Inspect' }),
    ] }),

  scene('Index', { who: 'johnny', look: 'vast', map: maze(5, { corr: [6, 10], sides: 4, props: [['shelves', 1, 2, 2], ['filing', 2, -2, 1], ['shelves', 3, 2, -2, 90]] }), foes: 'wisp*4 echo',
    intro: ['{wry: overwhelmed} Thousands of entries. Some of them point to words that aren’t even in the book.'],
    steps: [
      take('Look up what does not exist', 'page', [[1, 'Editors: {flat: clerical} Entomb. Does not exist.'], [2, 'Editors: {flat: clerical} House, in black. Does not exist.'], [3, 'Editors: {flat: clerical} Minotaur, in black. Does not exist.']], { verb: 'Look up' }),
      fight('Misfiled', 3, ['shade*3', 'keeper wisp*2'], { now: true }),
      use('The longest entry', 'bookpile', [[4, '{awe: intimate} One little word fills most of a page. [pause] You.']], { verb: 'Look up' }),
    ] }),

  scene('Yggdrasil', { who: 'johnny', narr: 'Zampanò', look: 'void', weather: 'motes', mods: quiet, music: 'wonder', env: { ambIn: [0.35, 0.3, 0.24], fog: [0.004, 0, 0, 1], fogCol: [0.006, 0.006, 0.012], fill: [0.2, 0.18, 0.16], vol: [0, 0, 0] },
    map: { kind: 'abyss', n: 4, props: [['ashtree', 3, 6, -110, 20, { s: 5, y: -4, ghost: true }], ['', 3, 0, -125, 0, { fx: 'glow', fs: 22, fy: 34 }], ['', 3, 0, -30, 0, { fx: 'flies', fs: 4, fy: 4 }]] },
    intro: ['Johnny: {calm: softly} After everything else. One last page.'],
    steps: [
      go('Walk toward the tree', 2, { r: 6, say: '{awe: reverent wonder} What manner of tree is this? So vast. And it never touches the earth.' }),
      go('Stand beneath it', 3, { r: 6, say: '{calm: luminous, final} Surely, then, its roots must hold the sky.', after: 'white' }),
    ] }),
]);

// Act I: The Stray.
import { ease, cut, run, talk, go, use, find, choose, tune, fight, sneak, chase, follow, rhythm, solve, maze, watch, travel, custom, when, then,
  say, over, move, walk, place, face, look, pose, act, hold, show, hide, cam, on, set, shift, city, sfx, fx, music, amb, all, seq, side, fadeOut, fadeIn,
  clue, note, flag, iff, sleep, wake, post, shake, flash, grade, swap, ride, along, debris, shatter, strain, memory, kind, cruel, scene, chapter } from '../core/dsl.js';
import { mem, sit, hid, sl, glimpse, chime, ring } from './kit.js';

const nobody = { john: 'Stranger', schreber: 'Voice on the phone', hand: 'Pale man' };

export default [
// ------------------------------------------------------------------ 1
chapter('waking', { power: 0, names: nobody }, [
  scene('clock', 'chamber', { name: 'Midnight', music: 'dread', amb: 'underworld', cast: { keeper: ['stranger', 'leverF'] } }, [
    cut({ fade: 1, dur: 0 }, cam('vast'), sfx('clockTick'), fadeIn(2), 2.5,
      cam('clock'), sfx('grind'), set('clock', 1, 4), cam('clockClose'), sfx('clockTick'), 1, sfx('clockTick'), 1,
      cam('lever'), act('keeper', 'pull'), all(set('lever', 1, 0.4, { ease: 'in' }), sfx('switchThrow')), { freeze: true }, sfx('clockStop'), sfx('machineStop'),
      cam('clockClose'), 1.5, fadeOut(1.5)),
  ]),
  scene('room', 'hotel', { me: ['john_wet', 'tub', { pose: 'sitBath', fixed: true, wet: 1 }], music: 'mystery', amb: 'hotel', preload: ['john'],
    init: [hide('knife')],
    secrets: [mem('corner', 'A stranger\'s handwriting', 'On the back of a matchbook: "Don\'t trust the doctor." The hand looks like your own.')] }, [
    cut({ fade: 1, dur: 0 }, cam('bath'), sfx('gasp'), sfx('splash'), fadeIn(1.5), post({ blur: 0.8 }, 0), post({ blur: 0 }, 3), say('wake', { cam: 'bath' })),
    tune(null, 'Come to your senses', { stay: true, kind: 'mash', label: 'Wake up', unit: 'Breath', gain: 1.3, sound: 'gasp', done: 'splash' }),
    cut(sfx('splash'), fx('splash', 'tub', 0.6), { actor: ['me', { fixed: false }] }, place('me', 'tubside', { pose: null }), act('me', 'stumble')),
    find('Find out where you are', [
      ['mirror', 'Look in the mirror', [place('me', 'mirror'), on('me', 'close', { ang: 0.6 }), 'mirror', clue('A pinprick', 'A tiny wound between the eyes, still fresh.')], { r: 1.4 }],
      ['clothes', 'Get dressed', [act('me', 'pickUp'), 'clothes', fadeOut(0.4), hide('clothes'), swap('me', 'john'), { actor: ['me', { wet: 0 }] }, fadeIn(0.5)]],
      ['syringe', 'Something glints on the tiles', [clue('Broken glass', 'A shattered syringe of glass and brass. A drop of gold still clings to it.')], { opt: true, hidden: true }],
    ]),
    go('bathdoor', 'Step into the next room', { r: 1.2 }),
    cut(act('me', 'stumble'), shatter('bowl'), sfx('glassBreak'), sfx('splash'), show('flop'), shake(0.2), 'fish'),
    choose('The goldfish gasps on the carpet.', [
      ['Save it', [act('me', 'pickUp', { dur: 0.6 }), hide('flop'), fadeOut(0.3), place('me', 'tubside'), show('swim'), sfx('splash', 'tub', 0.5), fx('ripple', [-5.05, 0.45, -1.9], 0.5), fadeIn(0.4), on('swim', 'close', { dist: 1.4, up: 1 }), 'saved', kind(10), flag('fish')], 'savedFish'],
      ['Leave it', [cruel(10), hide('flop'), note('You step over it. The flopping stops.', 3), 1.5]],
    ]),
    find('Search the room for a clue to who you are', [
      ['shoe', 'A single shoe', ['shoe']],
      ['window', 'Look outside', [place('me', 'window'), 'window']],
      ['wardrobe', 'Search the coat', [sfx('door'), sfx('keys'), 'keys', clue('Two keys', 'A hotel key stamped 614, and a smaller key that must open a home.')]],
      ['suitcase', 'Open the suitcase', [place('me', 'bybed'), sfx('latch'), ease('suitcase', 1), 'suitcase', show('postcard'), on('postcard', 'close', { dist: 0.5, up: 0.45 }), amb('beach'), music('memory'),
        say('postcard:1'), ...glimpse(['beach', 'slideBoy'], 'postcard:2'), say('postcard:3'), amb('hotel'), music('mystery'), clue('Greetings from Shell Beach', 'A sunlit postcard. The only thing tonight that felt like yours.')], { after: 'wardrobe' }],
    ]),
    run(ring(8)),
    use('phone', 'Answer the telephone', 'Answer the telephone', [{ hush: true }, sfx('phonePick'), place('me', 'byphone'), { upper: ['me', 'holdPhone'] }, music('tension')]),
    talk('call'),
    cut(show('knife'), face('me', 'victim'), cam('top'), sfx('sting'), music('dread'), post({ dread: 0.8 }, 0.5), shake(0.3), 'body:1', { upper: ['me', null] }, act('me', 'recoil'), 'body:2',
      clue('Room 614', 'A woman lies dead beside the bed. Spirals have been drawn around her.'), on('me', 'close'), 'body:3', post({ dread: 0.3 })),
    then(go('door', 'Get out of the room', { use: 'Take the suitcase and go', run: false }), hide('suitcase'), hold('me', 'suitcase'), sfx('door')),
  ]),
  scene('corridor', 'corridor', { me: ['john', 'start', { hold: 'suitcase' }], music: 'tension', cast: { hand: hid('lift'), wall: hid('lift2'), quick: hid('lift3'), sleep: hid('lift4') } }, [
    cut(cam('long'), sfx('elevator'), over('corridor:1'), cam('lift'), show(['hand', 'wall', 'quick', 'sleep']), sfx('door'), walk('hand', [0, 0, -9]), walk('wall', [-0.6, 0, -10]), walk('quick', [0.6, 0, -10.2]), walk('sleep', [0.3, 0, -8.4]), 2.5),
    chase('stairs', 'Slip away down the stairs', { by: ['hand', 'wall'], speed: 3.2, over: 'corridor:2', r: 1.3, lost: 'The pale men found you.' }),
  ]),
]),

// ------------------------------------------------------------------ 2
chapter('lobby', { power: 0, names: { john: 'J. Murdoch', hand: 'Pale man' } }, [
  scene('lobby', 'lobby', { me: ['john', 'start', { hold: 'suitcase' }], music: 'mystery', amb: 'frozen', frozen: true,
    cast: { clerk: ['clerk', 'clerk', { asleep: true, pose: 'sleepSlump' }], woman: ['woman', 'booth', { asleep: true }], g1: ['man', 's1', { asleep: true, pose: 'sleepSlump' }], g2: ['woman2', 's2', { asleep: true, pose: 'sleepSlump' }], g3: ['man3', 's4', { asleep: true }] } }, [
    cut(cam('wide'), 3, over('still')),
    find('Cross the silent lobby', [
      ['g3', 'A man asleep on his feet', [clue('Sleepers', 'Everyone in the lobby dropped off in the same instant, wherever they stood.')]],
      ['clock', 'The clock above the desk', [on('clock', 'close', { dist: 2.5 }), clue('Stopped at midnight', 'The second hand does not move.')], { r: 4.5, stand: 'desk' }],
      ['woman', 'Open the telephone booth', [sfx('door'), pose('woman', 'lie'), place('woman', [5.4, 0, -3.4, 1.57]), sfx('bodyFall'), 'booth'], { stand: 'boothout', after: ['g3'] }],
    ]),
    cut(on('clock', 'close', { dist: 2.5 }), chime(), { freeze: false }, amb('hotel'), music('noir'), wake('*'), pose('clerk', null), place('woman', 'boothout', { pose: null }), act('woman', 'lookAround'), act('g3', 'lookAround'), 1),
    go('mid', 'Make for the door'),
    cut(face('me', 'clerk'), walk('me', 'desk'), 'clerk'),
    use('ledger', 'Read the register', 'Look at the register', [on('ledger', 'close', { dist: 0.7, up: 0.6 }), 'ledger', clue('J. Murdoch', 'The name in the register. The suitcase in your hand is marked K. H.')], { item: { stand: 'desk', r: 2 } }),
    choose('The clerk is waiting.', [['Ask your own name', ['ask', 'pay']], ['Promise to pay later', ['pay']]]),
    go('exit', 'Leave the hotel'),
  ]),
  scene('bridge', 'bridge', { me: ['john', 'start', { hold: 'suitcase' }], music: 'sorrow', secrets: [mem([4.8, 0.15, 20], 'Salt on the wind', 'For a moment the river air smells of the sea.')] }, [
    cut(cam('wide'), 3),
    go('rail', 'Walk out along the bridge'),
    cut(place('me', 'rail'), 'river'),
    tune(null, 'Throw the suitcase into the river', { stay: true, label: 'Heave it over', unit: 'Resolve', time: 1.2, sound: 'creak', done: 'whoosh' }),
    cut(hold('me'), place('me', 'rail'), show('suitcase'), cam('drop'), shift('suitcase', [9, -8, 5], 1.6, { ease: 'in', arc: 2 }), hide('suitcase'), fx('splash', [9, -8, 5], 2), sfx('splash'), 1.5),
  ]),
  scene('return', 'hotel', { name: 'Back in 614', music: 'dread', init: [hide(['suitcase', 'clothes', 'bowl', 'knife']), iff('savedFish', show('swim'))],
    cast: { clerk: 'door', hand: ['hand_bare', 'tubside'], wall: hid('wall', 'a'), quick: hid('quick', 'b'), sleep: hid('sleep', 'c') }, names: { hand: 'Pale man' } }, [
    cut(cam('wide'), walk('clerk', 'inside'), say('rules', { cam: 'wide' })),
    watch('Something waits in room 614', [
      ['hand', 'Watch the man in the bathroom', [on('hand', 'mid'), act('hand', 'pickUp'), hold('hand', 'syringe'), 1.2, swap('hand', 'hand'), sfx('alienClick'), 1]],
      ['clerk', 'See who else is there', [show(['wall', 'quick']), sfx('thud'), pose('clerk', 'cower'), act('clerk', 'gasp'), music('tension'), move('hand', 'mid'), face('hand', 'clerk'), face('clerk', 'hand')]],
      ['hand', 'Listen', [show('sleep'), sfx('alienClick'), 'found:1-2', pose('hand', 'command'), strain('hand', 1), fx('ripple', 'clerk'), sfx('tunePush'), 'found:3', sleep('clerk', { pose: 'lie' }), sfx('bodyFall'), strain('hand', 0), pose('hand'), 1.5]],
    ]),
  ]),
]),

// ------------------------------------------------------------------ 3
chapter('limbo', { power: 0 }, [
  scene('club', 'club', { me: ['emma_gown', 'stage', { pose: 'sing' }], music: 'club', preload: ['emma'],
    cast: { pianist: ['musician', 'piano', 'playPiano'], bassist: ['man2', 'bass', 'playBass'], waitress: ['waitress', 'bar'], p1: ['man', 't0_0', 'sit'], p2: ['woman', 't1_1', 'sit'], p3: ['man3', 't3_0', 'sit'], p4: ['woman3', 't4_1', 'sit'] } }, [
    cut(cam('wide'), say('song', { cam: 'wide' })),
    rhythm('Sing for the late crowd', { n: 14, period: 0.85, cam: 'singer', pose: 'sing', keepPose: true, label: 'Sing', unit: 'The last number', pattern: [1, 1, 2, 1, 0.5, 1.5], cues: [[0.4, cam('wide')], [0.75, cam('singer')]] }),
    cut(pose('me'), sfx('found'), music('noir'), fadeOut(0.5), swap('me', 'emma'), place('me', 'wing'), place('waitress', 'waitress'), fadeIn(0.5)),
    use('waitress', 'Take the card', 'See what the waitress wants', [act('waitress', 'give'), hold('me', 'card'), 'card', clue('Dr. D. P. Schreber', 'A psychiatrist\'s card. He claims to be treating John.')]),
    go('exit', 'Leave the Limbo Room'),
  ]),
  scene('office', 'office', { me: ['emma', 'start'], music: 'mystery', cast: { schreber: ['schreber', 'doc', 'work'] }, secrets: [mem('shelf', 'Case files', 'Dozens of files, each with a name crossed out and another written over it.')] }, [
    go('enter', 'Find Dr. Schreber'),
    cut(pose('schreber'), walk('me', 'guest'), 'office'),
    use('maze', 'Look at the maze', 'Look at the strange maze', [cam('maze'), say('maze', { cam: 'maze' })]),
    maze('Guide the rat toward the centre', { th: 'maze', cam: 'maze', each: { 1: over('rat') } }),
    cut(clue('The spiral maze', 'Every path bends back on itself. The doctor watches his rats with something like pity.'), 'doubt'),
    choose('How do you answer him?', [['Tell him the truth', ['gone']], ['Demand to know more', ['press', 'gone']]]),
    talk('warning'),
    cut(music('sorrow'), 'search', cam('maze'), 2.5),
  ]),
]),

// ------------------------------------------------------------------ 4
chapter('inspector', { power: 0, names: { john: 'J. Murdoch', man: 'Sweeper' } }, [
  scene('names', 'street', { me: ['john', 'start'], music: 'noir', cast: { man: ['sweeper', 'sweeper', { pose: 'sweep', hold: 'broom' }] }, voices: { man: 'man' },
    secrets: [mem('alley2', 'A chalk spiral', 'Scratched low on the alley wall, at the height of a child.')] }, [
    cut(cam('canyon'), 4),
    run(over('names')),
    go('w3', 'Wander the streets and try on a name', { via: ['w1', 'w2'], r: 3, each: [over('try1'), [over('try2'), face('man', 'me')], over('try3')] }),
    cut(face('me', 'automat'), cam('up'), 2.5, on('me', 'close'), 'try4'),
  ]),
  scene('flat', 'flat', { me: ['bumstead_home', 'chair', { pose: 'playAccordion', hold: 'accordion' }], music: 'accordion', init: [hide('accordion')] }, [
    cut(cam('photos'), 3.5),
    rhythm('Play your mother\'s accordion', { n: 10, period: 1.1, cam: 'wide', pose: 'playAccordion', keepPose: true, label: 'Play', unit: 'A mournful air' }),
    run(hold('me'), show('accordion'), pose('me'), place('me', [1.2, 0, -0.4, 3]), music('investigation')),
    find('Study the case once more', [
      ['photos', 'The five photographs', [cam('photos'), say('photos', { cam: 'photos' }), clue('Five victims', 'Five women in as many weeks. Each scene marked with the same spiral.')]],
      ['shelf', 'Tidy the bookshelf', [note('Every spine aligned to the edge. Order is a comfort.', 3), kind(2)], { opt: true }],
    ]),
    run(ring(8)),
    use('phone', 'Answer', 'Answer the telephone', [{ hush: true }, sfx('phonePick'), { upper: ['me', 'holdPhone'] }, 'ring', { upper: ['me', null] }]),
  ]),
  scene('lobby', 'lobby', { me: ['bumstead', 'in'], music: 'investigation', cast: { clerk2: 'clerk', cop: 'p1', cop2: ['cop2', 'p2'], husselbeck: 'p3' } }, [
    cut(walk('me', 'mid'), 'clerk2:1'),
    go('desk', 'Speak to the desk clerk', { r: 2.2 }),
    talk('clerk2:2-3'),
    use('ledger', 'Check the register', 'Check the hotel register', [on('ledger', 'close', { dist: 0.7, up: 0.6 }), 'book', clue('J. Murdoch', 'Registered in 614 for three weeks. Paid in cash.')], { item: { stand: 'desk', r: 2.2 } }),
    use('husselbeck', 'Greet Husselbeck', 'Join Husselbeck at the elevator', [face('husselbeck', 'me'), 'lace:1-2', 'lace:3', pose('husselbeck', 'kneel'), 1.2, pose('husselbeck')]),
    cut(walk('husselbeck', 'lift'), walk('me', [-2.6, 0, -5]), 'stairs', sfx('elevator'), fadeOut(0.5)),
  ]),
  scene('room', 'hotel', { me: ['bumstead', 'inside'], opts: { police: true }, music: 'investigation', init: [hide(['suitcase', 'clothes', 'bowl']), show('swim')], cast: { husselbeck: ['husselbeck', [2, 0, 2.3, 3.4]] } }, [
    cut(cam('wide'), say('room', { cam: 'wide' })),
  ]),
]),

// ------------------------------------------------------------------ 5
chapter('automat', { power: 1, names: { john: 'J. Murdoch' } }, [
  scene('print', 'street', { me: ['john', 'w3'], music: 'mystery', name: 'Under a street lamp', cast: { may: ['may', 'lean', 'leanWall'] } }, [
    tune(null, 'Something is wrong with your hands', { stay: true, label: 'Study your fingertips', unit: 'Focus', time: 1.5, pose: 'examine' }),
    cut(on('me', 'close'), post({ warp: 0.5 }, 0.5), fx('spiral', 'me', 0.4), 'print', post({ warp: 0 }, 1), clue('Spiral fingerprints', 'The ridges on your fingers coil in perfect spirals.')),
    then(go('automat', 'Cross to the Automat', { r: 3 }), face('may', 'me'), act('may', 'nod'), 0.8, sfx('door')),
  ]),
  scene('automat', 'automat', { me: ['john', 'start'], music: 'noir', cast: { cop: ['cop', 't3_0', 'sit'], cop2: ['cop2', 't3_1', 'sit'], cust: ['man', 'cust'], diner: ['woman2', 't0_1', 'sit'], may: hid('may', 'start') },
    secrets: [mem([-5, 0, -3.5], 'Yesterday\'s pie', 'The card behind the glass has no date. None of them do.')] }, [
    go('slotF', 'Ask after your wallet'),
    cut(place('me', 'slotF'), side(seq(1, sfx('latch', 'slot'))), 'hello'),
    use('slot', 'Try the little door', 'Open the compartment', [act('me', 'pull'), sfx('doorLocked', 'slot'), 'locked:1', act('me', 'knock'), sfx('knock', 'slot'), 'locked:2'], { item: { stand: 'slotF' } }),
    tune('slot', 'Will the lock open', { label: 'Concentrate', time: 2.4, r: 3, kind: 'charge', begin: [over('locked:3'), cam('slot')], cam: 'slot', stay: true, hint: 'Your first act of tuning. Hold on until the lock gives way.', done: 'latch', burst: 'ripple' }),
    cut(set('slot', 1, 0.3, { ease: 'back' }), sfx('latch'), fx('sparks', 'slot', 0.4), hide('wallet'), hold('me', 'wallet'), act('me', 'recoil'), 'opened', hold('me'), clue('The lock that opened', 'You wanted it open, and it opened.')),
    run(place('cop', 'copA', { pose: null }), place('cop2', 'copB', { pose: null }), music('tension')),
    go('stop', 'Head for the door', { r: 1.8 }),
    cut(face('cop', 'me'), face('me', 'cop'), 'cops', show('may'), sfx('door'), move('may', 'mayIn', { gait: 'walkFast' }), face('may', 'cop'), 'may'),
    go('exit', 'Follow May outside', { pre: walk('may', 'exit') }),
  ]),
  scene('scene', 'hotel', { name: 'The crime scene', me: ['bumstead', 'inside'], opts: { police: true }, music: 'investigation', init: [hide(['suitcase', 'clothes', 'bowl']), show('swim')],
    cast: { husselbeck: ['husselbeck', 'b'], cop2: ['cop2', 'c'], chief: hid('chief', 'door'), walenski: hid('walenski', 'door'), cop: hid('cop', [1.8, 0, 2.4, 3]) } }, [
    find('Examine room 614', [
      ['victim', 'Examine the body', [pose('me', 'kneel'), 'spiral', pose('me'), clue('The sixth', 'The same spiral, the same care. No rage in it at all.')], { stand: 'bybody' }],
      ['cop2', 'Speak to the officer', ['cop2']],
      [[-2.2, 0.2, -0.6], 'Broken glass and wet prints', ['glass', clue('Wet footprints', 'They lead from the broken bowl back into the bathroom.')], { hidden: true, focus: true, id: 'glass' }],
      ['swim', 'Look in the bath', [on('swim', 'close', { dist: 1.5, up: 1 }), place('husselbeck', 'bathdoor'), 'fishq'], { after: 'glass', stand: 'tubside' }],
    ], { hint: 'Some clues only show when you scrutinise the room.' }),
    cut(place('me', 'mid'), place('husselbeck', 'a'), show('chief'), sfx('door'), move('chief', 'bybody', { gait: 'walkFast' }), face('chief', 'me'), face('me', 'chief'), 'chief'),
    cut(music('tension'), sfx('doorSlam'), show(['walenski', 'cop']), shake(0.3), walk('walenski', [0.8, 0, 0.2], { gait: 'run' }), walk('cop', [1.3, 0, 0.8], { gait: 'run' }), 'walenski:1-2',
      pose('walenski', 'cower'), 'walenski:3', 'walenski:4', walk('walenski', 'door'), walk('cop', 'door'), 'walenski:5', hide(['walenski', 'cop']), music('sorrow'), face('husselbeck', 'me'), 'after'),
  ]),
]),

// ------------------------------------------------------------------ 6
chapter('precinct', { power: 1 }, [
  scene('files', 'precinct', { me: ['bumstead', 'wIn'], music: 'investigation', name: "Walenski's office", cast: { husselbeck: ['husselbeck', 'wSide'], emma: hid('emma', 'pen2'), cop: ['cop', 'copdesk'] },
    secrets: [mem([-7.3, 0, -1], 'Stopped watches', 'A drawer of wristwatches Eddie collected. Every one stopped at twelve.')] }, [
    cut(cam('wreck'), say('mess', { cam: 'wreck' })),
    find('Search Walenski\'s office', [
      ['cabinet', 'Open the filing cabinet', [sfx('latch'), ease('cabinet', 1, 0.3), act('me', 'hit'), show('trap'), ease('trap', 1, 0.1), sfx('click'), 'trap'], { stand: 'wCab' }],
      ['wMap', 'Study the maps', ['notes', clue('Circles on every map', 'Eddie traced every road out of the city. Each one loops back.')]],
      ['wWall', 'Read the scrawl on the wall', [clue('"They watch at midnight"', 'Written over and over in Eddie\'s hand.')], { hidden: true }],
    ]),
    cut(move('husselbeck', [-4.2, 0, -2]), act('husselbeck', 'give'), 'prints:1-2', clue('An impossible print', 'Lifted from room 614: a flawless spiral.'), 'prints:3'),
    run(show('emma'), place('husselbeck', 'pen')),
    go('pen2', 'See who is asking for you', { r: 2.5 }),
    talk('emma'),
    cut(fadeOut(0.4), place('me', 'bSeat', { pose: 'sit' }), place('emma', 'gSeat', { pose: 'sit' }), fadeIn(0.5)),
    solve('Interview Mrs. Murdoch', [
      { q: 'She says her husband has been gone three weeks.', opts: ['Ask why she waited so long', 'Ask what he does for a living', 'Ask for his tailor'], a: 0, ok: 'interview:1-2' },
      { q: 'Watch her hands.', opts: ['Compliment her gloves', 'Ask how long they have been married', 'Offer her a cigarette'], a: 1, ok: ['interview:3-6', clue('The ring', 'Four years married, and she fidgets with the ring as if it were new.')] },
      { q: 'Now test her.', opts: ['Send her home', 'Read her the weather report', 'Show her the list of victims'], a: 2, ok: [show('list'), 'list'] },
    ], { noText: 'That won\'t get you anywhere.' }),
    cut(pose('emma'), pose('me'), place('me', 'bStand'), walk('emma', 'bDoor', { gait: 'walkFast' }), 'leave', walk('emma', 'exit'), 1.5),
  ]),
  scene('may', 'may', { me: ['john', 'start'], music: 'noir', cast: { may: ['may', 'host'], girl: hid('girl', 'bedroom') }, preload: ['may_robe'], names: { john: 'John' } }, [
    cut(move('may', 'a'), ease('radio', 1), sfx('radioOn'), amb('club'), 'radio', side(seq(move('may', 'vanity'), swap('may', 'may_robe')))),
    find('Look around while May changes', [
      ['teddy', 'Pick up the teddy bear', [act('me', 'pickUp'), hold('me', 'teddy'), 'teddy', hold('me')], { opt: true }],
      ['chair', 'Open your wallet', [place('me', 'chair', { pose: 'sit' }), hold('me', 'wallet'), 'wallet', hold('me'), clue('John Murdoch', 'A licence in your name, an address, and a photograph of a dark-haired woman.')]],
    ]),
    talk('name'),
    choose('What do you ask her?', [['Ask if she is afraid of you', ['danger']], ['Say nothing yet', [note('The question sits in your throat until it comes out anyway.', 2.5), 2, 'danger']]]),
    cut(pose('me'), place('me', 'mid'), show('girl'), move('girl', 'inner', { gait: 'walkSlow' }), face('me', 'girl'), music('sorrow'), 'child:1', 1, 'child:2'),
    then(go('door', 'Leave quietly'), sfx('doorClose'), hide('me'), { control: null }, cam('main'), place('may', 'inner'), 'gone', 1),
  ]),
]),

// ------------------------------------------------------------------ 7
chapter('billboard', { power: 1, names: { hand: 'Mr. Hand', quick: 'Mr. Quick' } }, [
  scene('below', 'street', { name: 'Beneath the sign', me: ['john', 'w1'], music: 'mystery', opts: { crowd: false } }, [
    cut(cam('up'), say('sign', { cam: 'up' })),
    go('alley2', 'Find a way up to the roof', { r: 3 }),
    tune([-20, 1.2, 0], 'Tear the boards off the doorway', { kind: 'mash', label: 'Pry the boards loose', unit: 'Force', r: 6, sound: 'creak', done: 'woodBreak', begin: over('boards'), steps: [[sfx('woodBreak'), debris([-20, 1.5, 0], 'wood', 8)], [sfx('woodBreak'), debris([-20, 1, 0], 'wood', 8)]] }),
  ]),
  scene('roof', 'billboard', { me: ['john', 'start'], music: 'mystery', cast: { hand: hid('hand', 'h1'), wall: hid('wall', 'h2'), quick: hid('quick', 'h3'), sleep: hid('sleep', 'h4') },
    secrets: [mem([8, 33, 4], 'Painted sunlight', 'Up close the sea is only daubs of blue. Someone imagined this who had never seen it.')] }, [
    cut(cam('main'), 3.5),
    go('view', 'Climb up to the billboard', { via: [[-7.5, 33, 5.9], 'deck'], r: 1.5 }),
    cut(cam('city'), say('view', { cam: 'city' })),
    use('mid', 'Search the lining of your coat', 'Something is sewn into your coat', [act('me', 'reach'), sfx('paper'), show('clips'), music('dread'), 'clippings:1-2', clue('Clippings', 'Reports of every murder, hidden in the lining of your own coat.'), pose('me', 'kneel'), post({ dread: 0.7 }), 'clippings:3']),
    cut(show('hand'), sfx('creak'), 'hand:1', pose('me'), face('me', 'hand'), show(['wall', 'quick', 'sleep']), 'hand:2-3', pose('hand', 'command'), strain('hand', 1), { beam: ['hand', 'me', 'alien'] }, 'hand:4'),
    tune(null, 'Refuse to sleep', { stay: true, kind: 'resist', time: 3.5, label: 'Stay awake', unit: 'Defiance', pose: 'tuneStrain', begin: [post({ blur: 0.6, desat: 0.6 }, 1), sfx('heartbeat')], steps: [post({ blur: 0.3, desat: 0.3 })], hint: 'Hold on against the command. Do not let go.' }),
    cut({ beam: null }, post({ blur: 0, desat: 0, dread: 0 }, 0.3), strain('hand', 0), pose('hand'), 'resist', music('battle'),
      walk('hand', 'p1', { gait: 'run' }), 0.6),
    tune('planks1', 'Break the boards beneath him', { stay: false, r: 20, time: 1, label: 'Break the boards', drive: 'planks1', done: 'woodBreak', burst: 'splinters', limit: 12, lost: 'He reached you first.' }),
    cut(debris('planks1', 'wood', 20), hide('hand'), sfx('bodyFall'), shake(0.5), face('quick', 'me'), 'fall', clue('Tuning', 'That is what they called it. Whatever you just did has a name.')),
    fight('Hold off the pale men', [{ id: 'wall', hp: 120 }, { id: 'quick', hp: 400, armor: 0.1 }], { need: 1, traps: [{ at: 'planks2', label: 'Collapse the walkway', kills: 'wall', cmds: [set('planks2', 1, 0.4), debris('planks2', 'wood', 20), hide('wall')], sfx: 'woodBreak', fx: 'splinters', range: 20 }], pre: over('fight') }),
    run(place('quick', 'underArm'), iff(g => g.pos('me')[0] < 3, place('me', [3, 33, -3, 1.57]))),
    tune('arm', 'Drive the great arm at Mr. Quick', { r: 25, time: 1.6, drive: 'arm', label: 'Force the mechanism', begin: over('arm'), done: 'crash', limit: 15, kind: 'charge' }),
    cut({ slowmo: 0.8 }, sfx('crash'), shake(0.7), act('quick', 'knockdown', { hold: true }), pose('quick', 'lie'), set('arm', 0, 2), 0.8, on('quick', 'close', { dist: 2.5, up: 1.2 }), fx('alienDeath', 'quick', 1, { color: 0x60a0ff }), sfx('alienSqueal'), flash(0.4, 0x80b0ff),
      pose('sleep', 'cower'), shake(0.4), 1.5, 'creature:1', clue('Inside the skull', 'For an instant something many-limbed and blue crawled out of the dead man.')),
    go('flee', 'Escape down the stairs', { run: true, over: 'creature:2', r: 1.6 }),
  ]),
]),
];

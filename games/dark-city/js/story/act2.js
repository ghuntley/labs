// Act II: Midnight.
import { ease, cut, run, talk, go, use, find, choose, tune, shape, oppose, fight, sneak, chase, follow, clash, rhythm, balance, solve, watch, travel, custom, when, then,
  say, over, move, walk, place, face, look, pose, act, hold, show, hide, cam, on, set, shift, city, sfx, fx, music, amb, all, seq, side, fadeOut, fadeIn,
  clue, note, flag, iff, sleep, wake, post, shake, flash, grade, swap, ride, along, debris, shatter, strain, lift, kind, cruel, scene, chapter } from '../core/dsl.js';
import { mem, sit, hid, sl, glimpse, chime, ring, answer, hangUp, board, drive, cruise } from './kit.js';

const council = { s1: ['stranger', 's1'], wall: 'wall', s2: ['stranger2', 'r1'], hand: 'hand', sleep: 'sleep', s3: ['stranger3', 'r6'], s4: ['stranger', 'r0'], s5: ['stranger2', 'r7'] };

export default [
// ------------------------------------------------------------------ 8
chapter('council', { power: 0, names: { stranger: 'A Stranger', stranger2: 'A Stranger' } }, [
  scene('council', 'chamber', { name: 'The council', music: 'underworld', cast: { ...council, book: hid('book', 'book', { hold: 'cane' }) }, voices: { stranger: 's1' } }, [
    cut(cam('vast'), 4),
    watch('Hear what the Strangers make of you', [
      ['s1', 'The assembly stirs', ['alarm']],
      ['hand', 'Mr. Hand reports', ['strays', clue('Strays', 'Sometimes an imprint fails. The ones who wake confused are gathered up like lost children.')]],
      ['wall', 'News of Mr. Quick', ['doctor']],
      ['book', 'Their master arrives', [show('book'), sfx('sting'), on('book', 'low'), 1.5, cam(null), 'book']],
      ['book', 'The hunt is ordered', [cam('over'), say('orders:1', { cam: 'over', on: { 1: [walk('s2', 'entry'), walk('s3', 'entry'), walk('s4', 'entry'), walk('s5', 'entry')] } }), on('book', 'close'), say('orders:2', { cam: { on: 'book', kind: 'close' } }), on('hand', 'close'), 2]],
    ]),
  ]),
  scene('drive', 'avenue', { name: 'Driving Emma home', me: ['bumstead', 'start'], music: 'noir', opts: { car: 'police', len: 300 }, cast: { emma: 'start' }, init: [board('me'), board('emma', 'pass')] }, [
    travel('car', [[-3, 40], [-3, 110], [-3, 180], [-3, 225]], 'Drive Mrs. Murdoch home', { max: 16, cap: 0.6, pre: over('drive') }),
    choose('She is waiting for an answer.', [['"Do you?"', ['back', kind(3)]], ['"I\'ve stopped guessing."', ['maybe']]]),
    cut(cam('hood'), say('hope', { cam: 'hood' }), sfx('carDoor'), 1),
  ]),
]),

// ------------------------------------------------------------------ 9
chapter('homecoming', { power: 1 }, [
  scene('home', 'home', { me: ['john', 'start'], music: 'mystery', cast: { emma: hid('emma_robe', 'bath') }, secrets: [mem([2.2, 0, -0.6], 'A ticket stub', 'Two seats at the Fremont, for a film you have no memory of seeing.')] }, [
    cut(sfx('keys'), sfx('doorClose'), 'keys'),
    find('Look for yourself in this apartment', [
      ['photo', 'The wedding photograph', [on('photo', 'close', { dist: 0.6, up: 0.1 }), 'photo', clue('Mr. and Mrs. Murdoch', 'You, in a pressed suit, beside the woman from the wallet.')], { stand: 'byphoto' }],
      ['pics', 'Photographs from the stage', [clue('Emma', 'A singer at the Limbo Room. One picture is signed "Always, E."')]],
    ]),
    cut(fadeOut(0.6), place('me', 'seatA', { pose: 'sit' }), show('emma'), fadeIn(0.6), move('emma', 'bathOut'), act('emma', 'gasp'), face('emma', 'me'), music('romance'),
      say('arrive', { on: { 2: walk('emma', [-0.6, 0, -0.4]), 4: face('emma', 'me') } })),
    choose('She is close to tears.', [['"I wish I remembered you."', ['sorry', kind(8)]], ['"How do I know any of this is real?"', ['doubt2', cruel(5)]]]),
    cut(say('card', { on: { 1: act('emma', 'give') } }), clue('Dr. Schreber\'s card', 'The voice on the telephone has a name and an address.'), pose('me'), place('me', 'near2'), place('emma', 'near'), 'nightmare'),
    talk('police'),
    cut(pose('emma', 'embrace'), pose('me', 'embrace'), place('me', [-0.35, 0, 0.6, -1.57]), 2, pose('me'), pose('emma'), place('me', 'window'), face('emma', 'me'), music('tension'), 'car'),
  ]),
  scene('stairs', 'stairwell', { me: ['john', 'top'], music: 'tension', cast: { bumstead: ['bumstead', 'top3', { pose: 'aim', hold: 'revolver' }], emma: ['emma_robe', 'emmaTop'] }, init: [face('bumstead', 'me'), face('me', 'bumstead'), face('emma', 'bumstead')] }, [
    cut(pose('me', 'handsUp'), 'halt:1-8', pose('me'), 'halt:9-10', act('emma', 'shove'), 'halt:11', music('chase'), 'halt:12'),
    chase('store', 'Run down the stairs', { by: ['bumstead'], via: ['mid', 'mid2', 'bottom'], shots: true, speed: 3.6, over: 'chase', r: 1.6, lost: 'Bumstead caught you on the stairs.' }),
    cut(place('me', 'store'), place('bumstead', 'mid'), act('me', 'lookAround'), 'dead:1'),
    tune('wallspot', 'There must be a way out', { r: 6, time: 1.8, label: 'Wish for a door', kind: 'resist', begin: over('dead:2'), done: 'tuneDoor', burst: 'spiral', scale: 1.5, limit: 14, lost: 'Bumstead found you cornered.' }),
    cut(show(['exitdoor', 'exitglow']), sfx('grind'), shake(0.3), 0.6, 'door', set('exitdoor', 1, 0.5), sfx('door'), clue('A door from nothing', 'Blank brick one moment, a way out the next.')),
    then(go('out', 'Go through', { r: 1 }), hide('me'), show('cardDrop'), { control: null }, set('exitdoor', 0, 0.3), hide(['exitdoor', 'exitglow']), sfx('doorClose'),
      cam({ pos: [-3, 2.4, 3.2], at: [-6.5, 1, 1.2], fov: 60 }), place('bumstead', 'storeIn', { pose: 'aim' }), move('bumstead', 'store'), pose('bumstead'), act('bumstead', 'lookAround'), say('empty:1', { cam: { on: 'bumstead', kind: 'mid' } }),
      act('bumstead', 'pickUp', { dur: 0.8 }), hide('cardDrop'), hold('bumstead', 'card'), say('empty:2', { cam: { on: 'bumstead', kind: 'close' } })),
  ]),
]),

// ------------------------------------------------------------------ 10
chapter('bathhouse', { power: 1 }, [
  scene('cab', 'avenue', { name: 'In the cab', me: ['john', 'start'], music: 'noir', opts: { car: 'cab', seed: 78 }, cast: { cabbie: 'start' }, init: [cruise, board('cabbie'), board('me', 'back2')] }, [
    cut(drive('cab', 6, ['chase', 'hood', 'side', 'hood', 'side', 'rear'])),
    choose('The driver falls quiet.', [['Study the snow globe on the dashboard', [cam('hood'), clue('A souvenir', 'A snow globe of Shell Beach on the dashboard. The driver honeymooned there and cannot find the road.')]], ['Watch the streets go by', [cam('high'), 3]]]),
    cut(clue('No road to Shell Beach', 'Everyone has heard of it. No one can say how to get there.')),
  ]),
  scene('outside', 'street', { name: "Outside Schreber's building", me: ['john', 'w2'], music: 'tension', opts: { seed: 11, crowd: false }, cast: { schreber: ['schreber', [-8.6, 0.14, 22, 0], { hold: 'doctorBag', gait: 'limp' }], bumstead: ['bumstead', [-8.6, 0.14, 23.6, 3.14]] } }, [
    sneak([-8.4, 0.14, 13.5], 'Creep close enough to listen', { guards: [{ id: 'bumstead', sweep: 0.25, sight: 7 }], r: 2, pre: over('follow') }),
    cut(place('me', [-9.6, 0.14, 15.5, 0], { pose: 'crouch' }), 'foyer'),
    run(pose('me'), side(seq(move('bumstead', [-8.6, 0.14, 40]), hide('bumstead')))),
    follow('schreber', [[-8.6, 0.14, 34], [-8.6, 0.14, 44], [6, 0, 50]], 'Follow Dr. Schreber without being seen', { tail: true, speed: 2, glance: [1], near: 3.5 }),
  ]),
  scene('baths', 'baths', { me: ['john', 'start'], music: 'tension', opts: { noLadder: false },
    cast: { schreber: ['schreber_swim', 'swim', { pose: 'tread', fixed: true }], hand: hid('hand', 'hallIn'), wall: hid('wall', 'patrolA'), b1: ['bather', 'bather1'], b2: ['bather', 'bather2'] },
    secrets: [mem('hideout', 'Steam and tile', 'The one place in the city the pale men avoid. Remember that.')] }, [
    cut(cam('wide'), side(seq(move('b1', 'hallIn'), hide('b1'))), side(seq(move('b2', 'hallIn', { speed: 2 }), hide('b2'))), say('closing', { cam: 'wide' })),
    sneak('peek1', 'Find a place to listen', { r: 1.5 }),
    cut(hide(['b1', 'b2']), show('hand', [6.5, 0, 6]), cam('pool'), walk('hand', 'edge'), say('arrive', { on: { 3: face('hand', 'schreber') } }), hold('hand', 'syringe'), 'syringe'),
    run(show('wall'), over('sneak')),
    sneak('bagF', 'Search the doctor\'s bag', { via: ['gap'], guards: [{ id: 'wall', path: ['patrolA', 'patrolB'], speed: 1.2, sight: 8 }], use: { 1: 'Open the bag' }, r: 1.6 }),
    cut(sfx('latch'), ease('bag', 1), 'bag', clue('A case of syringes', 'Rows of glass syringes, each labelled with a name and a date.'), hold('hand')),
    sneak('grille', 'Listen from the far doorway', { guards: [{ id: 'wall', path: ['patrolB', 'patrolA'], speed: 1.2, sight: 8 }], r: 1.6 }),
    cut(hide('wall'), cam('grille'), say('stray', { cam: 'pool' }), clue('Imprinting', 'Memories are put into people with a needle. Yours was interrupted.'), 'template'),
    cut(set('bucket', 1, 0.3), sfx('bucket', 'bucket', 0.8), shake(0.2), face('hand', 'grille'), 'bucket:1'),
    sneak('leave', 'Get out before they look', { via: ['hideout', 'gap'], guards: [{ id: 'hand', sweep: 0.5, sight: 9 }], r: 1.6 }),
    cut({ control: 'schreber' }, hide('john'), face('hand', 'schreber'), cam('pool'), hide('ladder'), fx('ripple', [4.9, 0, -1]), sfx('tunePush'), say('bucket:2', { cam: 'pool' }), side(seq(move('hand', 'hallIn', { speed: 2.5 }), hide('hand'))), 1.5),
  ]),
  scene('alley', 'alley', { me: ['john', [0, 0, -22, 0]], music: 'mystery', cast: { schreber: ['schreber', 'a2', { hold: 'doctorBag', gait: 'limp' }] } }, [
    follow('schreber', ['a3', 'a4', 'endW'], 'Tail the doctor down the alley', { tail: true, speed: 2.2, over: 'tail:1', glance: [1], far: 26 }),
    cut(cam('door'), sfx('grind'), show('hdoor'), set('hdoor', 0, 0), set('hdoor', 1, 1.5), fx('spiral', 'hdoor', 1.5), 1, hide('schreber'), set('hdoor', 0, 1), hide('hdoor'), sfx('thud')),
    use([0, 1, 44.5], 'Feel along the bricks', 'Search the wall where he vanished', [act('me', 'push'), 'tail:2', clue('A door under the city', 'Schreber walked through solid brick into somewhere below.')], { item: { r: 2.5 } }),
  ]),
]),

// ------------------------------------------------------------------ 11
chapter('walenski', { power: 0 }, [
  scene('eddie', 'eddie', { me: ['bumstead', 'start'], music: 'sorrow', cast: { kate: 'kate', walenski: ['walenski', 'eddie', 'write'] }, voices: { walenski: 'walenski' } }, [
    cut(sfx('buzzer'), face('kate', 'me'), 'kate'),
    use('door', 'Knock', 'Knock on Eddie\'s door', ['door:1', sfx('keys'), 'door:2', set('door', 1, 1, { sfx: 'creak' })], { item: { stand: 'atDoor' } }),
    then(go('in', 'Go inside', { r: 1.2 }), set('door', 0, 0.6, { sfx: 'doorClose' }), music('dread'), cam('wide'), say('walls', { cam: 'wide' })),
    find('Read what Eddie has covered his walls with', [
      ['wallN', 'The maps', [clue('Every road home', 'Bus routes, rail lines, highways. All of them end where they began.')], { r: 1.6 }],
      ['wallE', 'The figures in long coats', ['walls2'], { r: 1.6 }],
      ['wallW', 'The subway map', [cam('spin'), 2.5, clue('The spiral overhead', 'Eddie painted it on the ceiling so it would be the last thing he saw each night.')], { r: 1.6, hidden: true }],
    ]),
    cut(pose('walenski'), move('walenski', 'eddie2'), face('walenski', 'me'), face('me', 'walenski'), 'case'),
    choose('Eddie is shaking.', [['Speak to him as a friend', ['trust', kind(6), 'wife']], ['Remind him about Kate', ['wife']]]),
    talk('past'),
    cut('saw:1', shake(0.3), act('walenski', 'facepalm'), 'saw:2', pose('walenski', 'sitGround'), cam('spin'), 3),
  ]),
]),

// ------------------------------------------------------------------ 12
chapter('laboratory', { power: 0, names: { wall: 'Overseer' } }, [
  scene('works', 'works', { me: ['schreber', 'start', { gait: 'limp' }], run: false, music: 'underworld',
    cast: { w0: ['stranger', 'w0', 'work'], w1: ['stranger2', 'w1', 'work'], w2: ['stranger3', 'w2', 'work'], w3: ['stranger', 'w3', 'work'], guard: ['stranger2', 'guard'], book: hid('book', 'bookIn', { hold: 'cane' }) } }, [
    cut(cam('wide'), say('order', { cam: 'wide' })),
    find('Inspect tonight\'s manufactured pasts', [
      ['albums', 'Family albums', ['albums'], { stand: 'albumsF' }],
      ['letters', 'Love letters', ['letters'], { stand: 'lettersF' }],
      ['wallets', 'Wallets and papers', ['wallets', clue('The memento works', 'Every keepsake in the city is made down here overnight.')], { stand: 'walletsF' }],
    ]),
    go('bench', 'Go to your workbench'),
    cut(place('me', 'bench'), pose('me', 'work'), cam('bench'), say('warm:1-3', { cam: 'bench' }), pose('me'), face('me', 'guard'), 'warm:4', face('me', 'mix')),
    solve('Compound a life for tonight', [
      { q: 'The base of any convincing life:', opts: ['A pinch of unhappy childhood', 'A perfect, cloudless youth', 'Nothing before the age of thirty'], a: 0, ok: [set('vial0', 1, 1), set('mix', 0.4, 1), 'mix1'] },
      { q: 'To give it some spirit:', opts: ['Complete obedience', 'A splash of youthful rebellion', 'A fear of music'], a: 1, ok: [set('vial1', 1, 1), set('mix', 0.7, 1), 'mix2'] },
      { q: 'And for depth:', opts: ['A winning lottery ticket', 'A second honeymoon', 'A tragic loss in the family'], a: 2, ok: [set('vial2', 1, 1), set('mix', 1, 1), 'mix3'] },
    ], { cam: 'bench', no: 'wrong', sfx: 'pour' }),
    tune('secret', 'Prepare one dose nobody ordered', { r: 5, time: 2.5, kind: 'pulse', label: 'Work unseen', unit: 'Secrecy', begin: over('secret'), hint: 'Work while the guard looks away. Let go when he turns.' }),
    cut(hide('secret'), act('me', 'pickUp'), clue('The unlisted dose', 'Schreber has hidden a syringe of his own making.'), sfx('latch')),
    cut(show('book'), music('dread'), place('book', [0, 0, 2, 3.14]), 'book:1', face('me', 'book'), act('me', 'gasp'), 'book:2', move('book', 'confront', { speed: 2.5 }), place('me', 'docC')),
    cut(pose('book', 'command'), strain('book', 1), { beam: ['book', 'me', 'alien'] }, sfx('tuneLift'), pose('me', 'float'), lift('me', 1.6, 1.5), 'book:3'),
    tune(null, 'Endure Mr. Book\'s grip', { stay: true, kind: 'mash', label: 'Struggle', unit: 'Breath', gain: 0.9, steps: [over('book:4')] }),
    choose('Dangling in the air, you find your voice.', [['Spit defiance at him', ['book:5-6', fx('shockwave', 'me'), shake(0.5), kind(3)]], ['Plead your case', ['book:5', act('me', 'gasp'), 'book:6', shake(0.5)]]]),
    cut('book:7-8', { beam: null }, strain('book', 0), pose('book'), lift('me', 0, 0.4, { land: true, ease: 'in' }), pose('me', 'kneel'), sfx('bodyFall'), chime(), 'book:9', pose('me')),
  ]),
  scene('lever', 'chamber', { name: 'The great clock', music: 'tuning', init: [set('clock', 1, 0)], cast: { book: ['book', 'book', { hold: 'cane' }], keeper: ['stranger', 'leverF'], ...council } }, [
    cut(cam('clock'), sfx('clockChime'), 2, say('book:10', { cam: { on: 'book', kind: 'low' } }), cam('lever'), act('keeper', 'pull'), set('lever', 1, 0.4, { ease: 'in' }), sfx('switchThrow'), { freeze: true }, sfx('clockStop'), 1.5),
  ]),
]),

// ------------------------------------------------------------------ 13
chapter('midnight', { power: 2, names: { man: 'Newsvendor' } }, [
  scene('supper', 'goodwin', { name: 'Before midnight', music: 'noir', amb: 'room', cast: family('sitTable') }, [
    watch('An ordinary supper', [['jeremy', 'Listen at the Goodwins\' table', [cam('main'), say('goodwins', { on: { 1: cam({ on: 'jeremy', kind: 'mid' }) } })], { cam: 'main' }]]),
    cut(cam('main'), sfx('clockChime'), 1.5, sfx('clockStop'), sleep('*'), amb('frozen'), music('silence'), 2),
  ]),
  scene('city', 'midnight', { me: ['john', 'start'], music: 'noir', amb: 'street', jump: true, fall: 30,
    cast: { man: ['man', [-8.2, 0.14, -32, 1.57], { hold: 'papers' }], w1: ['woman', 's2'], w2: ['man2', 's3'], w3: ['man3', 's5'], w4: ['woman2', [-1, 0, -22, 1]], schreber: hid('schreber', 'docFrom', { hold: 'doctorBag' }) },
    secrets: [mem([8.5, 0.14, -36], 'A held breath', 'Smoke from a cigarette hangs in the air, perfectly still.')] }, [
    cut(walk('w4', [2, 0, -12]), walk('w1', [8.6, 0.14, -16]), 'street', sfx('horn'), 1, sfx('clockChime'), 2, sfx('clockStop'), { freeze: true }, sleep(['man', 'w1', 'w2', 'w3', 'w4']), amb('frozen'), music('silence'), cam('freeze'), 3, 'stop'),
    find('Try to wake someone', [
      ['man', 'Shake the newsvendor', [act('me', 'push'), 'wake1']],
      ['w4', 'Wake the woman in the road', [act('me', 'push'), 'wake2']],
      ['cabA', 'Knock on the cab window', [sfx('knock'), clue('The whole city sleeps', 'Drivers slumped over their wheels, walkers frozen mid-stride. Only you are awake.')], { stand: 'byCab', r: 2.5 }],
    ]),
    go('cross', 'Call out into the silence', { r: 4 }),
    cut(cam('freeze'), say('wake3', { cam: 'freeze' }), 1.5),
    cut(music('tuning'), say('commence', { cam: 'sky' }), { chaos: 1, churn: 3 }, shake(0.6), sfx('machineStart'),
      cam('rise'), city('twister', { h: 70, twist: 1.6 }, 7, { bg: true }), city('grower', { h: 48, style2: 'deco', morph: 1 }, 7, { bg: true }), city('sinker', { h: 6 }, 6, { bg: true }), city('barber', { h: 24 }, 6, { bg: true, sfx: null }),
      3, say('rise', { cam: 'sky' })),
    go('gate', 'Go on through the moving city', { r: 5, pre: [city('gateA', { x: -12 }, 14, { bg: true }), city('gateB', { x: 12 }, 14, { bg: true })] }),
    cut(shake(0.5), 'trapped:1', city('gateA', { x: -11 }, 6, { bg: true }), city('gateB', { x: 11 }, 6, { bg: true })),
    oppose('Hold the closing walls apart', [{ b: 'gateA', key: 'x', to: -8, delay: 0, time: 14, any: true }, { b: 'gateB', key: 'x', to: 8, delay: 1.5, time: 14, any: true }], { allow: 0, pre: over('trapped:2'), hold: 2.2, lost: 'The street closed over you.', hint: 'The machines are closing the street. Face each building and hold Tune to force it back. Counter when they surge.' }),
    cut(city(['gateA', 'gateB'], b => ({ x: b.home.x }), 2, { bg: true }), 'held'),
    run(city('wallUp', { h: 16 }, 3, { bg: true, shake: 0.5 })),
    go('plaza', 'Press on toward the noise', { r: 6 }),
    oppose('Stop the machines rewriting this block', [
      { b: 'sinker', key: 'h', to: 40, time: 18 }, { b: 'grower', key: 'h', to: 8, time: 18, delay: 4 }, { b: 'twister', key: 'twist', to: -1.5, time: 18, delay: 8 },
    ], { allow: 1, first: over('push'), pre: city('sinker', { h: 17 }, 1, { bg: true }) }),
    shape('Sink the wall that bars your way', [{ b: 'wallUp', to: 0, min: 0, max: 20, guided: true, label: 'Force the wall down', rate: 1.2 }], { pre: over('lift') }),
    go('foot', 'Reach the broken ground ahead', { r: 5 }),
    shape('Make a step you can climb', [{ b: 'step1', to: 0.8, min: 0.5, max: 12, tol: 0.4, rate: 0.5 }], { hint: 'Now shape it yourself. Hold Tune and pull back to lower the block until you can jump onto it.' }),
    go('onStep', 'Climb onto the block', { on: 'step1' }),
    shape('Ride the block up', [{ b: 'step1', to: 11, min: 0.5, max: 14, ride: true, tol: 0.4, rate: 0.6, label: 'Lift yourself' }], { hint: 'Take hold of the block beneath you and push forward to rise.' }),
    shape('Lower the next roof to meet you', [{ b: 'step2', to: 11, min: 6, max: 24, tol: 0.4, rate: 0.6 }]),
    go('top', 'Cross to the high roof', { via: ['onStep2'], r: 5, floor: 5, back: 'onStep' }),
    cut(place('me', 'top'), cam('aveM'), city(['aveM1', 'aveM2', 'aveM3'], (b, i) => ({ h: 30 + i * 8 }), 4, { bg: true }), say('avenue', { cam: 'aveM' })),
    oppose('Unmake Avenue M', [{ b: 'aveM1', to: 110, time: 20, range: 150 }, { b: 'aveM2', to: 120, time: 20, delay: 3, range: 150 }, { b: 'aveM3', to: 100, time: 22, delay: 6, range: 150 }], { allow: 0, hold: 3, lost: 'Avenue M rose in spite of you.' }),
    cut(cam('aveM'), city(['aveM1', 'aveM2', 'aveM3'], { h: 2, damage: 0.6 }, 3, { sfx: 'collapse', shake: 0.6 }), 'broken', clue('Avenue M', 'A whole avenue the machines meant to build tonight. You would not let them.')),
    cut({ chaos: 0.4, churn: 0.5 }, show('schreber', [0, 0, 60, 3.14]), walk('schreber', [0, 0, 30], { gait: 'limp' }), say('doctor', { cam: { pos: [2, 13, 84], at: [0, 1, 55], fov: 35 } })),
  ]),
]),

// ------------------------------------------------------------------ 14
chapter('goodwins', { power: 2 }, [
  scene('tail', 'goodwinSt', { me: ['john', 'start'], music: 'tension', frozen: true, chaos: 0.4, init: [{ chaos: 0.4, churn: 0.6 }],
    cast: { schreber: ['schreber', 'd0', { hold: 'doctorBag', gait: 'limp' }], g1: ['stranger', 'shopF', 'work'], g2: ['stranger2', 'carry', 'carryBody'], sleeper: ['man', 'carry', { pose: 'carried' }] } }, [
    follow('schreber', ['d1', 'd2'], 'Follow the doctor through the frozen streets', { tail: true, speed: 2.3, over: 'follow', near: 3.5 }),
    cut(on('g1', 'wide'), walk('g2', 'shopG'), walk('sleeper', 'shopG'), 'barber', hide(['g1', 'g2', 'sleeper'])),
    follow('schreber', ['d3', 'doorF'], 'See where he is going', { tail: true, speed: 1.8, glance: [0], near: 3.5 }),
    cut(hide('schreber'), sfx('doorClose')),
  ]),
  scene('inside', 'goodwin', { me: ['john', 'spy', { pose: 'crouch' }], music: 'mystery', amb: 'frozen', frozen: true, preload: ['jeremy_rich', 'sylvia_rich', 'jane_rich', 'matthew_rich'],
    cast: { ...family('sleepSlump', true), schreber: ['schreber', 'doc', { hold: 'clipboard' }] } }, [
    cut(cam('main'), say('names', { cam: 'main' }), hold('schreber', 'syringe'), move('schreber', [-1.6, 0, -0.9]), act('schreber', 'inject', { dur: 1 }), sfx('inject'), fx('imprint', 'jeremy', 0.5)),
    balance('Keep hidden while the house transforms', { time: 13, pose: 'crouch', keepPose: true, cam: 'over', unit: 'Footing', label: 'Hold on as the walls move', pre: [over('hold'), sfx('groan'), sfx('transform'), hide('lid')],
      steps: [[set('wN', 1, 4, { bg: true }), set('wW', 1, 4, { bg: true }), set('wE', 1, 4, { bg: true }), set('wS', 1, 4, { bg: true }), sfx('grind')],
        [hide('poor'), show('grand'), set('grand', 1, 3, { bg: true, ease: 'back' }), set('glow', 1, 3, { bg: true }), ...['c1', 'c2', 'c3', 'c4'].map(c => set(c, 1, 2, { bg: true })), fx('spiral', [0, 1, 0], 3), flash(0.3), ...enrich()],
        [over('rich')]] }),
    cut(...['wN', 'wW', 'wE', 'wS', 'grand', 'glow', 'c1', 'c2', 'c3', 'c4'].map(c => set(c, 1, 0.5, { bg: true })), cam('grand'), 3, clue('The Goodwins', 'Poor at supper, rich by one o\'clock, with a needle\'s worth of memories to match.')),
  ]),
  scene('confront', 'goodwinSt', { name: 'Outside the new mansion', me: ['john', 'watchH'], opts: { rich: true }, music: 'tension', frozen: true, chaos: 0.3,
    cast: { schreber: ['schreber', 'doorF', { hold: 'doctorBag' }], hand: hid('hand', 'portal'), s1: hid('stranger', 'portal2') } }, [
    run(walk('schreber', 'steps', { gait: 'limp' })),
    go('schreber', 'Confront Dr. Schreber', { r: 3, run: true }),
    cut(place('schreber', [6.5, 0.14, 15.5, -1.57]), place('me', [5.2, 0, 15.8, 1.57]), face('schreber', 'me'), face('me', 'schreber'), 'confront'),
    tune('schreber', 'Your anger breaks loose', { stay: true, kind: 'mash', label: 'Let it out', unit: 'Rage', gain: 1.2, done: 'tunePush', burst: 'shockwave', scale: 2, act: 'tuneBurst' }),
    cut(act('me', 'tuneBurst'), hold('schreber'), shake(0.6), { slowmo: 0.6 }, move('schreber', 'thrown', { speed: 14, direct: true }), act('schreber', 'knockdown'), pose('schreber', 'sitGround'), face('schreber', 'me'), sfx('bodyFall'), show('specs'), 'thrown'),
    go('schreber', 'Hear him out', { r: 3 }),
    talk('explain'),
    choose('He holds out his hand.', [['"You\'re one of them."', ['refuse']], ['Hear the rest in silence', [kind(4), note('For a moment you almost believe him.', 2.5), 2]]]),
    cut(clue('Their gift', 'Tuning: the power to change matter by will. Until now only the Strangers had it.'), pose('schreber', 'kneel'), 'glasses', show('pdoor'), sfx('grind'), fx('spiral', 'pdoor', 1.5), show(['hand', 's1']), music('chase')),
    chase('away', 'Flee before they see you', { by: ['s1'], speed: 4, over: 'flee', r: 5 }),
  ]),
  scene('after', 'goodwin', { name: 'After the chime', opts: { rich: true }, music: 'noir', amb: 'room', init: [hide('lid')], cast: family('sitTable', false, true), voices: { jeremy_rich: 'jeremy', sylvia_rich: 'sylvia' } }, [
    cut(cam('grand'), sfx('clockTick'), say('awake', { on: { 1: cam({ on: 'jeremy', kind: 'mid' }), 2: cam({ on: 'sylvia', kind: 'mid' }) } })),
  ]),
  scene('lie', 'goodwinSt', { name: 'The doctor\'s lie', opts: { rich: true }, look: 'night', amb: 'street', music: 'dread', cast: { schreber: ['schreber', 'thrown', 'kneel'], hand: ['hand', [2.5, 0, 18, -2.3]] } }, [
    watch('What will the doctor tell them?', [['schreber', 'Listen', [face('schreber', 'hand'), 'lie', pose('schreber'), walk('hand', 'portal'), walk('schreber', 'portal', { gait: 'limp' }), 2]]]),
  ]),
  scene('coffee', 'precinct', { name: "Bumstead's office", me: ['bumstead', 'bSeat', { pose: 'sit' }], music: 'mystery', power: 0 }, [
    tune('coffee', 'Look into your coffee', { stay: true, cam: 'cup', label: 'Scrutinise', time: 1.5 }),
    cut(post({ warp: 0.4 }, 1), say('coffee', { cam: 'cup' }), post({ warp: 0 }, 1), clue('The same spiral', 'Even the cream in Bumstead\'s cup turns in that pattern.')),
  ]),
]),
];

function family(p, asleep, rich) {
  const o = {}; for (const n of ['jeremy', 'sylvia', 'jane', 'matthew']) o[n] = [rich ? n + '_rich' : n, n, { pose: p, asleep: !!asleep }]; return o;
}
function enrich() { return ['jeremy', 'sylvia', 'jane', 'matthew'].flatMap(n => [swap(n, n + '_rich'), place(n, n + '2', { pose: 'sleepSlump' })]); }

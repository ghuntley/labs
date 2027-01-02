// Act III: Borrowed Lives.
import { cut, run, talk, go, use, find, choose, tune, shape, oppose, fight, sneak, chase, follow, clash, rhythm, balance, solve, watch, travel, custom, when, then,
  say, over, move, walk, place, face, look, pose, act, hold, show, hide, cam, on, set, shift, city, sfx, fx, music, amb, all, seq, side, fadeOut, fadeIn,
  clue, note, flag, iff, sleep, wake, post, shake, flash, grade, swap, ride, along, debris, shatter, strain, lift, glide, heard, kind, cruel, scene, chapter } from '../core/dsl.js';
import { mem, sit, hid, sl, glimpse, chime, ring, answer, hangUp, board, drive, cruise, inspect, slide } from './kit.js';

const assembly = { book: ['book', 't1', { hold: 'cane' }], s1: ['stranger', 't2'], wall: 't4', hand: 't3', sleep: [1.4, 0, 1.6, 3.4], s2: ['stranger2', [-2.6, 0, 0.2, 2.4]], s3: ['stranger3', [-2, 0, -6.8, 0.6]], s4: ['stranger', [2.2, 0, -6.8, -0.6]] };
const ring8 = Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map(i => ['c' + i, [['stranger', 'stranger2', 'stranger3'][i % 3], 'r' + i]]));
const club = { pianist: ['musician', 'piano', 'playPiano'], bassist: ['man2', 'bass', 'playBass'], p1: ['man', 't0_0', 'sit'], p2: ['woman', 't1_1', 'sit'], p3: ['man3', 't3_0', 'sit'], p4: ['woman3', 't4_1', 'sit'] };
const black = { fade: 1, dur: 0 };
const inChair = (x, z, yaw) => [show('chairK'), shift('chairK', [x, 0, z], 0, { yaw }), ride('karl', 'chairK', [0, 0.05, 0], 'sitWheelchair')];
const roll = (x, z, yaw, dur = 2) => shift('chairK', [x, 0, z], dur, { yaw });
const stretch = v => g => { for (const t of Object.values(g.things)) if (t.move) t.v = v; };
const grow = (to, dur) => g => { const t0 = g.things.lid.v; const f = g.tween(dur, u => { stretch(t0 + (to - t0) * u)(g); }); if (f) g.tweens.push(f); };
const look2 = (a, b) => [face(a, b), face(b, a)];
const slideOn = (i, lines) => [slide(i), say(lines, { cam: 'screen' })];

export default [
// ------------------------------------------------------------------ 15
chapter('imprint', { power: 0, names: { stranger: 'A Stranger' } }, [
  scene('club', 'club', { me: ['bumstead', 'exit'], music: 'club2', cast: { ...club, emma: ['emma_gown', 'stage', 'sing'] } }, [
    cut(cam('wide'), 3),
    go('bar', 'Take a seat at the bar', { r: 2.5, over: 'watch' }),
    cut(heard, place('me', 'bar', { pose: 'sit' }), face('me', 'emma')),
    tune('emma', 'Watch Mrs. Murdoch sing', { stay: true, cam: 'frombar', time: 3, label: 'Study her', unit: 'Observation', steps: [cam('singer')] }),
    cut(clue('A second song', 'She sings to the back of the room, as though someone might still walk in.')),
    find('Go over the case in your head', [
      [[7, 1.1, 3.6], 'Walenski\'s files', [inspect('board', 'notes')], { act: null }],
      [[7, 1.1, 3.7], 'The impossible fingerprint', [inspect('print', 2.5), clue('No answer yet', 'A man with no past and a print with no match.')], { act: null }],
    ], { ordered: true, unit: 'Considered' }),
    cut(cam('wide'), 2),
  ]),
  scene('plan', 'chamber', { name: 'The missing avenue', music: 'underworld', opts: { table: true }, cast: assembly, voices: { stranger: 's1' } }, [
    cut(cam('vast'), 3),
    watch('Listen in on the Strangers\' plans', [
      ['book', 'Tonight\'s experiment', [cam('table'), say('plan:1', { cam: 'table' })], { cam: 'table' }],
      ['s1', 'An admission', ['plan:2-3', clue('Avenue M is missing', 'The Strangers felt your resistance. Their avenue was never built.')]],
      ['book', 'Mr. Book considers', ['plan:4-5']],
      ['hand', 'Mr. Hand\'s proposal', ['plan:6']],
    ]),
  ]),
  scene('dose', 'chamber', { name: 'The second edition', me: ['schreber', 'side', { gait: 'limp', hold: 'syringe' }], run: false, music: 'underworld', opts: { slab: true }, preload: ['hand_bare'],
    cast: { ...ring8, book: ['book', 'bookF', { hold: 'cane' }], hand: ['hand', 'bySlab2'], wall: 'wall', s1: ['stranger', 's1'], sleep: 'sleep' }, voices: { stranger: 's1' } }, [
    cut(cam('main'), 2),
    go('bySlab', 'Bring them what they asked for', { r: 1.6 }),
    cut(place('me', 'bySlab'), face('me', 'book'), 'volume', clue('Second edition', 'A fresh copy of the life meant for John Murdoch.')),
    cut(say('object', { on: { 7: [place('hand', 'slabTop', { pose: 'lieStrapped' }), swap('hand', 'hand_bare')], 9: pose('book', 'command') } }), pose('book'), face('me', 'hand'), hold('me'), show('dose'), 'sting'),
    balance('Imprint Mr. Hand with a steady hand', { time: 7, cam: { pos: [2.4, 3.2, -2.2], at: [0, 1.4, -4.3], fov: 45 }, unit: 'Steadiness', label: 'Keep the needle steady', pre: sfx('heartbeat'), steps: [sfx('inject'), fx('imprint', [0, 1.5, -4.7], 0.8)] }),
    cut(hide('dose'), fx('imprint', [0, 1.5, -4.7], 1.5), sfx('alienSqueal'), shake(0.6), post({ warp: 0.8 }, 0.5), flash(0.8, 0xffe0b0)),
  ]),
  scene('rush', 'shore', { name: 'Borrowed memories', me: ['john_boy', 'run1', { yaw: 1.57 }], music: 'memory', post: { memory: 0.8, warp: 0.3 }, voices: { boy: 'john_boy' }, cast: { mother: ['mother', [-6, 0, -12, -1.2]] } }, [
    cut(black, fadeIn(0.4), cam('low'), say('rush:1', { cam: 'low' })),
    go('run2', 'Run along the surf', { run: true, r: 4, pre: [post({ warp: 0.7 }, 5)] }),
    cut(flash(0.8, 0xffe0b0), sfx('whooshMemory')),
  ]),
  scene('rush2', 'river', { name: 'A face by the water', me: ['john', [8, 0, 4, -1.57]], music: 'romance', post: { memory: 0.8, warp: 0.4 }, cast: { emma: ['emma_young', 'rail2', { yaw: 1.57 }] } }, [
    go('emma', 'Go to her', { r: 2.5 }),
    cut(look2('me', 'emma'), 'rush:2', glimpse(['fire', 'knife', 'shadowKiss'], null, { each: 0.6, fx: 'warp' }), flash(0.9, 0x80b0ff)),
  ]),
  scene('woken', 'chamber', { name: 'Mr. Hand wakes', music: 'dread', opts: { slab: true }, preload: ['hand'],
    cast: { ...ring8, book: ['book', 'bookF', { hold: 'cane' }], hand: ['hand_bare', 'slabTop', 'lieStrapped'], schreber: ['schreber', 'bySlab', { gait: 'limp' }] } }, [
    watch('See what wakes on the slab', [
      ['hand', 'The needle is withdrawn', [cam({ pos: [0.8, 3, -3.4], at: [0, 1.4, -4.6], fov: 40 }), say('done:1', { cam: { pos: [0.8, 3, -3.4], at: [0, 1.4, -4.6], fov: 40 } }), 1]],
      ['hand', 'He answers', [place('hand', 'bySlab2', { pose: null }), face('hand', 'book'), 'done:2-3', clue('Mr. Hand remembers', 'He carries every memory you were meant to have.')]],
    ]),
  ]),
]),

// ------------------------------------------------------------------ 16
chapter('subway', { power: 2, names: { clerk: 'Newsvendor', man: 'Commuter', woman: 'Commuter', cabbie: 'Commuter' } }, [
  scene('card', 'street', { name: 'The back of the postcard', me: ['john', 'w2', { hold: 'postcard' }], music: 'mystery',
    cast: { clerk: ['newsvendor', [8.2, 0.14, -6.2, -1.57], { hold: 'papers' }] },
    secrets: [mem('alley2', 'Another life', 'A discarded identity card. The face is yours. The name is not.')] }, [
    tune(null, 'Read the back of the postcard', { stay: true, time: 1.2, label: 'Turn it over', unit: 'Attention', pose: 'read' }),
    cut(inspect('cardback', 'card'), clue('Karl', 'The postcard was sent by someone who knew your mother.')),
    use('booth', 'Search the telephone directory', 'Find Karl in the directory', [place('me', 'booth'), inspect('directory', 'directory:1'), sfx('page'), 0.6, sfx('page'), 'directory:2', hold('me'), clue('Karl Harris', 'K. H. The initials on the suitcase. He lives on Avenue C.')]),
    use('clerk', 'Ask the way to Avenue C', 'Ask the newsvendor for directions', ['vendor:1-2', 0.8, 'vendor:3-5', music('dread'), on('clerk', 'close', { push: 0.03 }), say('vendor:6', { cam: { on: 'clerk', kind: 'close' } }), clue('The same face', 'The hotel clerk now sells newspapers, and swears he has done so for twenty-five years.')]),
    go('subway', 'Go down to the subway', { r: 3, pre: music('noir') }),
  ]),
  scene('map', 'subway', { name: 'The green line', me: ['john', 'start'], music: 'mystery', amb: 'subway', cast: { man: ['man', 'askA', { hold: 'papers', pose: 'read' }] } }, [
    cut(cam('main'), sfx('trainStop'), 2),
    use('mapA', 'Study the transit map', 'Look for Shell Beach on the map', [place('me', 'mapA'), inspect('map', 'map'), clue('End of the green line', 'Shell Beach is printed on the transit map. It must be real.')], { item: { act: 'point' } }),
    cut(shift('trainA', [-6, -1.1, 120], 6, { ease: 'in', bg: true }), shift('trainA2', [-6, -1.1, 136], 6, { ease: 'in', bg: true }), sfx('trainPass'), 2),
  ]),
  scene('may', 'may', { name: 'Visitors above the Automat', music: 'dread', look: 'dim', preload: ['hand_bare'],
    cast: { hand: ['hand', 'mid'], wall: ['wall', 'a'], sleep: ['sleep', 'c'], may: ['may_robe', 'sofa', 'cower'] }, init: [place('may', [-1, 0, -1.9, 0.4]), face('hand', 'may')] }, [
    cut(cam('wide'), 1.5),
    watch('The Strangers follow your trail', [
      ['hand', 'They come asking', ['may:1-3']],
      ['wall', 'Mr. Wall objects', [look2('hand', 'wall'), 'may:4-7']],
      ['hand', 'If he were Murdoch', [swap('hand', 'hand_bare'), 'if:1-3', walk('wall', 'door'), walk('sleep', 'door'), face('hand', 'may'), say('if:4', { cam: { on: 'hand', kind: 'close' } }), fadeOut(1.2), sfx('doorClose'), 1]],
    ]),
  ]),
  scene('loop', 'subway', { name: 'All change', me: ['john', [-2.5, 0, 14, 0]], music: 'tension', init: [hide(['trainA', 'trainA2'])],
    cast: { man: ['man', [1.5, 0, 24, -1.57]], woman: ['woman2', 'askB'], cabbie: ['man3', 'askC'], walenski: hid('walenski', 'eddieOut') },
    secrets: [mem([24, 0, -27], 'Scratched in the tiles', '"I rode for nine days." Beneath it, a spiral.')] }, [
    cut('change:1'),
    use('man', 'Ask how to reach the end of the line', 'Find out how to go on', ['change:2-3']),
    go('p7', 'Look for platform seven', { via: ['corr'], r: 2, each: [over('seven:1')] }),
    use('woman', 'Ask another commuter', 'Try again', [heard, 'seven:2-3']),
    solve('Which way now?', [{ q: 'The signs point every way at once.', opts: ['Platform 7', 'Platform 2', 'Back to platform 3'], a: 1, ok: note('Green line. Platform two.', 2) }], { noText: 'You have already tried that.' }),
    go('edgeB', 'Wait for the Express on platform two', { via: ['platB'], r: 2.5 }),
    cut(place('me', 'edgeB'), show('express'), shift('express', [30, -1.1, 110], 0), cam('tunnel'), sfx('trainPass'), all(shift('express', [30, -1.1, -120], 6.5, { ease: 'linear' }), seq(2.6, shake(0.5), sfx('whoosh'))), hide('express')),
    cut(look2('me', 'cabbie'), 'express', clue('The Express', 'The only train for Shell Beach never stops.')),
    cut(music('sorrow'), show('walenski'), on('walenski', 'mid'), say('walenski:1', { cam: { on: 'walenski', kind: 'mid' } })),
    go('nearE', 'See who spoke', { r: 2.5, pre: walk('walenski', 'eddieStand', { gait: 'walkSlow' }) }),
    cut(place('walenski', 'eddieStand'), place('me', 'nearE'), look2('me', 'walenski'), 'walenski:2-7', clue('Traded memories', 'Eddie Walenski woke once in the middle of the night\'s work, just as you did.')),
    choose('Eddie looks past you down the platform.', [['Offer to help him', [kind(6), note('He shakes his head, almost kindly.', 2.5), act('walenski', 'shake', { dur: 1.5 })]], ['Ask what he means to do', [act('me', 'reach', { dur: 1 })]]]),
    cut('walenski:8-9', fadeOut(1), hide('walenski'), music('silence'), amb('silence'), 1.5, 'lost', 1, clue('Eddie Walenski', 'He is gone. He warned you they would come.')),
  ]),
]),

// ------------------------------------------------------------------ 17
chapter('riverside', { power: 0, names: { hand: 'Mr. Hand' } }, [
  scene('flat', 'home', { name: 'Intruders at home', music: 'dread', look: 'dim', cast: { hand: ['hand', 'byphoto'], wall: ['wall', 'mid'], sleep: ['sleep', 'start'] } }, [
    watch('Mr. Hand walks through your home', [
      ['hand', 'He knows this room', ['flat:1', on('photo', 'close', { dist: 0.6, up: 0.1 }), say('flat:2', { cam: { on: 'photo', kind: 'close', dist: 0.6, up: 0.1 } })]],
      ['wall', 'Mr. Wall grows impatient', [look2('hand', 'wall'), 'flat:3']],
      ['hand', 'A memory surfaces', [glimpse(['shadowKiss#1'], 'flat:4', { each: 1.5 })]],
    ]),
  ]),
  scene('river', 'river', { me: ['emma', 'start'], music: 'sorrow', names: { hand: 'A stranger' }, cast: { hand: hid('hand', [-8, 0, 5, 1.57]) },
    secrets: [mem([20, 0, 9], 'Initials on the stone', 'J and E, cut into the parapet. The edges are sharp, as if carved yesterday.')] }, [
    cut(cam('main'), say('river:1', { cam: 'main' })),
    go('bench', 'Walk to the old bench by the water', { r: 3 }),
    cut(place('me', 'bench', { pose: 'sit' }), 1, show('hand'), music('mystery'), 'river:2', pose('me'), place('me', 'byBench'), face('me', 'hand'), 'river:3', move('hand', [-3.5, 0, 1.6, 1.57]), 'river:4-6'),
    choose('The pale stranger lingers.', [['Hear him out', [kind(4), note('Something in his voice keeps you here.', 2)]], ['"You seem to know a great deal about me."', ['wary']]]),
    talk('shared'),
    cut(place('me', 'rail'), place('hand', 'rail2'), face('me', 3.14), face('hand', 3.14)),
    tune([-20, 0, -70], 'Remember what he describes', { stay: true, cam: 'water', time: 2.5, label: 'Remember', unit: 'Recollection', begin: over('ferry:1'), steps: [[show('ferry'), post({ memory: 0.6 }, 1)]] }),
    cut(heard, show('ferry'), shift('ferry', [-20, -3.5, -70], 8, { bg: true }), post({ memory: 0.6 }, 0.5), cam('water'), 3, post({ memory: 0 }, 1), hide('ferry'), look2('me', 'hand'), 'ferry:2'),
    cut(say('ferry:3-6', { on: { 4: glimpse(['shadowKiss#1']) } }), 'ferry:7', clue('Small world', 'A stranger by the river spoke John\'s words and claimed John\'s memories.'), walk('hand', [30, 0, 6]), 2, hide('hand')),
    go('lampw', 'Walk off your unease', { r: 4, pre: music('noir') }),
    cut(cam('neon'), say('sign', { cam: 'neon' })),
    go('west', 'Head for the Automat', { r: 5 }),
  ]),
]),

// ------------------------------------------------------------------ 18
chapter('neptune', { power: 3 }, [
  scene('gate', 'neptuneSt', { me: ['john', 'start'], music: 'mystery', secrets: [mem([8, 0.14, 12], 'A faded ticket', 'Admit one child. The date has been rubbed away.')] }, [
    cut(cam('main'), 3.5),
    go('front', 'Find Neptune\'s Kingdom', { r: 4 }),
    cut(cam('face'), say('gate', { cam: 'face' })),
    use('gate', 'Rattle the gate', 'Try the gate', [act('me', 'pull'), sfx('doorLocked', 'gate'), 0.5], { item: { stand: 'gateF', r: 3 } }),
    tune('gate', 'Raise the iron gate', { r: 12, time: 2.5, drive: 'gate', label: 'Lift the gate', pose: 'tuneUp', begin: [over('lock'), sfx('groan', 'gate')], done: 'tuneLift', burst: 'ripple', scale: 2, act: 'tuneLift', hint: 'You are learning to tune on purpose. Hold on and lift.' }),
    then(go('gateF', 'Go inside', { r: 1.5, use: 'Enter' }), sfx('creak')),
  ]),
  scene('hall', 'aquarium', { me: ['john', 'start'], music: 'mystery', cast: { karl: hid('karl', 'back', { hold: 'shotgun' }) },
    secrets: [mem([3, 0, -13], 'A brass mermaid', 'A little trophy on a shelf: "Biggest catch, Johnny M."')] }, [
    cut(cam('main'), say('inside', { cam: 'main' })),
    find('Search the aquarium', [
      ['counterF', 'The ticket counter', [clue('Ten cents admission', 'The ledger stops mid-entry. The ink is still wet.')]],
      ['t1', 'The reef tank', [note('Fish circle the same rock, over and over.', 3), 1.5]],
      ['t2', 'The deep tank', [clue('Something familiar', 'You think you remember pressing your nose to this glass.')]],
    ]),
    go('meetK', 'Try the door marked Private', { r: 3 }),
    cut(show('karl'), inChair(0, -14.5, 0), roll(0, -12, 0, 1.5), place('me', 'meetK'), sfx('click'), music('tension'), 'karl:1', pose('me', 'handsUp'), 1, 'karl:2', hold('karl'), pose('me'), music('romance'), roll(0.2, -10.8, 0, 1.5), 'karl:3-4'),
  ]),
  scene('tail', 'street', { name: 'Outside the Automat', me: ['emma', 'automatOut'], music: 'tension', opts: { crowd: false }, cast: { bumstead: hid('bumstead', [8.5, 0.14, 10, 0]) } }, [
    go('alley', 'Find the stairs up to May\'s rooms', { r: 3 }),
    cut(show('bumstead', [11, 0, 30.5, 1.57]), act('me', 'startle'), look2('me', 'bumstead'), 'emma1'),
  ]),
  scene('slides', 'karl', { name: 'The slide show', me: ['john', 'johnSeat', { pose: 'sit' }], music: 'memory', opts: { slides: true }, cast: { karl: 'karlSeat' }, init: [inChair(-2.3, 0.5, 2.74)] }, [
    cut(sfx('projector'), slideOn(1, 'slides:1'), slideOn(0, 'slides:2-3')),
    choose('Karl knows the way. He must.', [['"Take your time, Karl."', ['gentle', kind(6), 'slides:4-5']], ['"I have to get there."', ['slides:4-7']]]),
    choose('The next slide.', [['Advance the carousel', slideOn(2, 'bright')], ['Lean closer to the screen', [cam({ pos: [-0.6, 1.7, -1], at: [-1, 1.7, -3.35], fov: 50 }), slide(2), say('bright', { cam: { pos: [-0.6, 1.7, -1], at: [-1, 1.7, -3.35], fov: 50 } })]]]),
    cut(slideOn(3, 'book'), slideOn(4, 'boat'), slideOn(6, 'mother'), slide(5), music('sorrow'), 'parents', glimpse(['fire']), clue('The fire', 'Your parents died when the house at Shell Beach burned. Karl raised you.')),
    cut(slide(7), cam('screen'), 1.5),
    tune('screen', 'Something in the picture is wrong', { stay: true, cam: 'screen', time: 2, label: 'Look closer', unit: 'Attention', sound: 'heartbeat', done: 'sting', burst: 'ripple' }),
    cut(say('scar:1-2', { cam: 'screen' }), pose('me'), place('me', [0.8, 0, -0.8, -2]), pose('me', 'examine'), music('dread'), on('me', 'mid'), 2, clue('No scar', 'The boy in the slide has a burn along his arm. Yours is unmarked.'), pose('me'), look2('me', 'karl'), 'scar:3-4', shake(0.3)),
  ]),
]),

// ------------------------------------------------------------------ 19
chapter('drawing', { power: 0, names: { bumstead: 'Inspector Bumstead' } }, [
  scene('may', 'may', { me: ['emma', 'sofa', { pose: 'sit' }], opts: { after: true }, look: 'dim', music: 'sorrow', run: false, init: [hide('drawing')],
    cast: { bumstead: ['bumstead', [-0.2, 0, -0.4, -2.7]], girl: hid('girl', [6.6, 0, 0.3, -1.57], { pose: 'cower' }) } }, [
    cut(cam('main'), 1.5, 'why', walk('bumstead', 'door', { speed: 2 }), 1.2, hide('bumstead'), sfx('doorClose')),
    run(pose('me'), place('me', [-2, 0, -1.4, 1.2]), over('call'), music('tension')),
    then(go('mid', 'Wait for the inspector', { r: 1.5 }), heard, sfx('creak', [6, 1, 0]), 0.8, sfx('paper', [6, 1, 0]), 'sound'),
    find('Find where the sound is coming from', [
      ['teddy', 'A teddy bear', [act('me', 'pickUp'), hold('me', 'teddy'), flag('teddy'), kind(3), note('You pick it up. It may comfort someone.', 2.5)], { take: true, opt: true }],
      [[6.4, 0.4, 0.3], 'Look under the bed', [place('me', [5.4, 0, 0.1, 1.57]), pose('me', 'kneel'), show('girl'), 'child'], { hidden: true, stand: [5.3, 0, 0.1], r: 2 }],
    ]),
    tune('girl', 'Coax the child out', { stay: true, time: 3, label: 'Speak softly', unit: 'Trust', decay: 0.05, begin: over('coax'), sound: 'uiMove', done: 'found' }),
    cut(heard, iff('teddy', [act('me', 'give'), hold('me'), hold('girl', 'teddy')]), pose('girl'), pose('me'), fadeOut(0.5), place('me', 'inner'), place('girl', [2.4, 0, -1.6, -1.57]), show('bumstead', 'c'), look2('me', 'bumstead'), fadeIn(0.6), 'found:1-2'),
    cut(inspect('drawing', 2.5, 'found:3'), clue('The child\'s drawing', 'Tall figures in black coats and hats, and one small one. Not John Murdoch.')),
  ]),
  scene('outside', 'street', { name: 'Police outside the Automat', me: ['emma', 'automatOut'], music: 'noir', opts: { crowd: false, car: 'police' }, init: [shift('car', [5.5, 0, 14], 0)],
    cast: { cop: ['cop', [8.2, 0.14, 15, 2.6]], c2: ['cop2', [3, 0, 22, 1]], bumstead: ['bumstead', [4, 0, 13, 1.57]] } }, [
    cut(face('cop', 'me'), 'home'),
    go('bumstead', 'Go to the inspector\'s car', { r: 3.5 }),
  ]),
  scene('car', 'avenue', { name: 'In the inspector\'s car', me: ['emma', 'start'], music: 'accordion', opts: { car: 'police', seed: 81 }, cast: { bumstead: 'start' }, init: [board('bumstead'), board('me', 'pass'), hold('bumstead', 'accordion')] }, [
    rhythm('Listen to the inspector play', { n: 10, period: 1.1, cam: 'hood', label: 'Listen', unit: 'His mother\'s tune', cues: [[0.5, cam('side')]] }),
    cut(cam('hood'), say('accordion:1-2', { cam: 'hood' }), hold('bumstead'), music('sorrow'), say('accordion:3-7', { on: { 1: cam('side'), 2: cam('sideL'), 4: cam('side'), 5: cam('rear') } }),
      clue('A gift he cannot recall', 'Even the inspector has a hole where a memory should be.')),
  ]),
]),

// ------------------------------------------------------------------ 20
chapter('guidebook', { power: 3 }, [
  scene('room', 'karl', { name: 'Your old room', me: ['john_shirt', 'living'], music: 'noir', cast: { karl: 'roomK' }, init: [inChair(2.6, 0.2, 1.57)],
    secrets: [mem([5, 0, -1.8], 'Height marks', 'Pencil lines on the door frame, each with a year. All drawn in the same fresh pencil.')] }, [
    cut(face('me', 'karl'), 'room'),
    go('roomIn', 'Step into your boyhood room'),
    use('clock', 'Check the clock', 'What time is it?', [place('me', 'clockF'), cam('clock'), say('clock:1', { cam: 'clock' }), face('me', 'karl'), 'clock:2-4', place('me', 'winF'), music('dread'), 'clock:5', face('me', 'karl'), 'clock:6', clue('The missing day', 'You have been awake since midnight, and it is nearly midnight again.')], { item: { stand: 'clockF' } }),
    run(roll(-1.5, 2.2, -1.57, 3)),
    use('guide', 'Open the little book', 'Look through the things on your desk', [place('me', 'deskF'), hide('guide'), hold('me', 'book'), inspect('guideCover', 'book:1'), sfx('page'), inspect('blank', 1.2, 'book:2'), hold('me'), clue('A Guide to Shell Beach', 'Written in your childhood hand. Every page inside is blank.')], { item: { stand: 'deskF' } }),
  ]),
  scene('call', 'home', { name: 'Karl telephones Emma', me: ['emma', 'mid'], music: 'tension', cast: { bumstead: ['bumstead', 'near'] } }, [
    run(ring(6)),
    use('phone', 'Answer the telephone', 'Answer the telephone', [place('me', 'byphoto'), answer, 'call', hangUp, sfx('phonePick')], { item: { stand: 'byphoto' } }),
    cut(look2('me', 'bumstead'), 'caught:2'),
    go('door', 'Hurry to Neptune\'s Kingdom'),
  ]),
  scene('caught', 'karl', { name: 'Overheard', me: ['john', 'roomIn', { yaw: -1.57 }], music: 'tension', init: [inChair(1.2, 2.2, 0), hide('guide')], cast: { karl: ['karl', 'byPhone', { overlay: 'holdPhone' }] } }, [
    go('caught', 'See who Karl is talking to', { r: 1.5 }),
    cut({ upper: ['karl', null] }, sfx('phonePick'), roll(1.2, 2.2, 2.1, 0.8), place('me', 'caught'), look2('me', 'karl'), 'caught:1', 'caught:3-5'),
    cut(chime(), sfx('clockStop'), sleep('karl', { pose: 'sleepSlump' }), { freeze: true }, amb('frozen'), music('silence'), 1, 'sleep', sfx('doorSlam', [-4, 1, 2]), music('chase')),
  ]),
]),

// ------------------------------------------------------------------ 21
chapter('rooftops', { power: 3 }, [
  scene('tank', 'aquarium', { name: 'They come in below', me: ['john', 'up'], music: 'chase', frozen: true, amb: 'frozen', cast: { s1: ['stranger', 'in1'], s2: ['stranger2', 'in2'] }, init: [place('me', [0, 0, -13, 0])] }, [
    cut(on('s1', 'wide'), walk('s1', [-1, 0, 4]), walk('s2', [1.2, 0, 4.5]), say('below', { cam: { on: 's1', kind: 'wide' } })),
    go('hideT', 'Get behind the great tank', { r: 2 }),
    cut(place('me', 'hideT'), place('s1', [-0.8, 0, 0.5, 3.14]), place('s2', [1, 0, 1, 3.14]), 'tank'),
    tune('bigTank', 'Topple the tank onto them', { r: 8, time: 1.4, label: 'Topple the tank', pose: 'tunePush', done: 'glassBreak', burst: 'glassShatter', scale: 2, limit: 12, lost: 'They came around the tank.' }),
    cut(set('bigTank', 1, 0.5, { ease: 'in' }), sfx('waterRush'), fx('splash', [0, 0.5, -1], 3), debris([0, 1, -2], 'glass', 20), show('spill'), set('spill', 1, 1.5, { bg: true }), shake(0.5), act('s1', 'recoil'), act('s2', 'recoil'), sfx('alienSqueal'), walk('s1', 'in1', { speed: 4 }), walk('s2', 'in2', { speed: 4 }), 1.2),
    go('up', 'Make for the stairs', { run: true, r: 2 }),
  ]),
  scene('stairs', 'climb', { me: ['john', 'start'], music: 'chase', cast: { s1: ['stranger', 'f1'], s2: ['stranger2', 'f2'] } }, [
    cut(cam('up'), sfx('groan'), grow(0.3, 2), shake(0.4), 1.5),
    chase('half', 'Climb for the roof', { by: ['s1', 's2'], speed: 3.2, r: 2, dy: 4 }),
    cut(place('me', 'half'), sfx('grind'), grow(1, 2.5), shake(0.5), 'stairs'),
    tune([0, 13, -24], 'Hold the staircase still', { stay: true, kind: 'resist', time: 2.5, label: 'Pin the stairs down', pose: 'tunePush', each: (g, v) => { stretch(1 - v * 0.6)(g); }, done: 'thud', burst: 'shockwave', scale: 2 }),
    run(place('s1', [0, 1, -2, 3.14]), place('s2', [0.5, 0.5, -1, 3.14])),
    chase('top', 'Reach the roof door', { by: ['s1', 's2'], speed: 3.6, r: 1.8, dy: 4 }),
  ]),
  scene('roofs', 'roofs', { me: ['john', 'start'], music: 'chase', jump: true, fall: 12, frozen: true, chaos: 1, init: [{ chaos: 1, churn: 3 }],
    cast: { hand: hid('hand', 'hand3', { hold: 'knife' }), s1: hid('stranger', 'f0'), s2: hid('stranger2', 'f4'), s3: hid('stranger3', 'fC') },
    secrets: [mem([-7, 30, 0], 'Chimney smoke', 'It hangs motionless over every roof, waiting for the clock to start.')] }, [
    cut(cam('main'), city(['n0', 'n1', 'n2', 'n3'], (b, i) => ({ h: b.h + (i % 2 ? 30 : -15), twist: i % 2 ? 0.8 : -0.6 }), 6, { bg: true }), say('roof', { cam: 'pano' })),
    go('edge0', 'Run to the edge', { r: 3, run: true }),
    shape('Raise the next roof to your level', [{ b: 'r1', to: 30, min: 15, max: 40, tol: 0.6 }], { pre: over('lift2') }),
    shape('Draw that building toward you', [{ b: 'r1', key: 'z', drag: 1, to: -16, min: -30, max: -16, tol: 0.6, words: ['Push forward to draw it in', 'Pull back'], label: 'Take hold of the building' }], { pre: over('jump') }),
    go('on1', 'Cross over', { r: 4, run: true, floor: 25, back: 'edge0', pre: [show('s1', 'f0'), walk('s1', 'edge0', { speed: 2 })] }),
    shape('Raise a bridge across the gap', [{ b: 'span', drag: 1, to: 30, min: 0, max: 40, tol: 0.6, rate: 1.4 }], { pre: over('bridge2') }),
    run(hide('s1')),
    go('on3', 'Keep running across the roofs', { via: ['onSpan', 'on2'], r: 4, run: true, floor: 25, back: 'on1' }),
    cut(place('me', 'on3'), show('hand'), { actor: ['hand', { fixed: true }] }, lift('hand', 38, 0), pose('hand', 'float'), sfx('whoosh'), on('hand', 'low', { track: true }), lift('hand', 30, 2.5, { land: true }), pose('hand'), music('tension'), 'hand:1'),
    clash('hand', 'Wrest the knife from Mr. Hand', { label: 'Seize the knife', unit: 'Struggle', push: 0.09, from: 0.45, soft: true, pre: [place('me', 'duel3'), face('hand', 'me')] }),
    cut(hold('hand'), hold('me', 'knife'), place('hand', [4, 30, -61.5, 0], { pose: 'lie' }), place('me', [4.9, 30, -61.3, -1.57], { pose: 'kneel' }), sfx('bodyFall'), 'hand:2-4'),
    cut(say('made', { on: { 1: cam('pano'), 2: [cam('main'), city(['n4', 'n5', 'n6'], (b, i) => ({ h: 90 - i * 20, twist: 1 }), 6, { bg: true })] } }), clue('A city of stolen memories', 'The Strangers built it from many ages at once, and revise it nightly to study what makes people human.')),
    cut('memories:1', glimpse(['beach#1', 'slideBoy', 'shadowKiss#1', 'shadowKiss'], 'memories:2', { each: 1.4 }), 'memories:3-4', fx('alienGlimpsed', 'hand', 1), sfx('alienClick'), flash(0.3, 0x80b0ff), act('me', 'recoil'), hold('me'), pose('me'), clue('Borrowed bodies', 'The Strangers wear the dead.')),
    cut(music('chase'), pose('hand'), place('me', 'on3'), show('s2', [0, 30, -52, 2.5]), 0.5),
    go('onLift', 'Get onto the narrow tower', { on: 'lift', run: true }),
    shape('Ride the tower upward', [{ b: 'lift', to: 45, min: 28, max: 50, ride: true, tol: 0.6, rate: 1.1, label: 'Lift yourself clear' }], { pre: [walk('s2', 'edge3', { speed: 2.5 })] }),
    run(hide(['hand', 's2'])),
    go('cIn', 'Cross to the high roofs', { via: ['on4'], r: 4, run: true, floor: 40, back: 'onLift' }),
    cut(place('me', 'cIn'), city('crushB', { x: 40 }, 3, { bg: true, shake: 0.5 }), 'crush'),
    oppose('Hold the grinding tower back', [{ b: 'crushB', key: 'x', to: 30, time: 12, any: true, delay: 0 }], { allow: 0, hold: 3.5, lost: 'The towers ground together.' }),
    run(show('s3', [24, 45, -76, 3.14]), city('crushB', { x: 36 }, 8, { bg: true })),
    chase('on5', 'Run before the gap closes', { by: ['s3'], via: ['onC'], speed: 4, r: 4 }),
    cut(hide('s3'), city('crushB', { x: 33, damage: 0.2 }, 1.5, { sfx: 'crash', shake: 0.8 }), debris([26, 47, -90], 'stone', 30, 1), city('crushA', { h: 30, damage: 0.2 }, 3, { bg: true, sfx: 'collapse' })),
    cut(place('me', 'edge5'), sfx('collapse'), debris([7, 45, -106], 'brick', 20, 0.4), shake(0.6), act('me', 'stumble'), { actor: ['me', { fixed: true }] }, place('me', [6.75, 43.2, -106, 1.57], { pose: 'hang' }),
      cam({ pos: [3, 44, -100], at: [6.8, 44.5, -106], fov: 55 }), say('ledge:1', { cam: { pos: [3, 44, -100], at: [6.8, 44.5, -106], fov: 55 } })),
    tune('chimney', 'Raise the chimney beneath you', { stay: true, kind: 'resist', time: 3.5, label: 'Pull the chimney up', unit: 'Grip', city: { chimney: { h: 43 } }, begin: [over('ledge:2'), sfx('rise')], cam: { pos: [-4, 50, -96], at: [5, 40, -106], fov: 60 }, done: 'thud', scale: 3 }),
    cut({ actor: ['me', { fixed: false }] }, place('me', 'onCh', { pose: 'kneel' }), act('me', 'land'), 1, pose('me')),
    shape('Carry yourself up on the chimney', [{ b: 'chimney', to: 55, min: 40, max: 60, ride: true, tol: 0.6, rate: 1, label: 'Rise' }]),
    go('exit7', 'Find the way down', { via: ['on6'], r: 3, run: true, floor: 50, back: 'onCh' }),
  ]),
  scene('rescue', 'neptuneSt', { name: 'Cornered', me: ['john', 'kerb'], music: 'tension', cast: { s1: ['stranger', 'n1'], s2: ['stranger2', 'n2'], s3: ['stranger3', 'n3'], s4: ['stranger', 'n4'], bumstead: hid('bumstead', 'kerb') },
    init: [set('gate', 1, 0), shift('rescue', [0, 0, -48], 0)] }, [
    cut(sfx('clockChime'), { freeze: false }, walk('s1', [4, 0, -6]), walk('s2', [4, 0, 9]), walk('s3', [7, 0.14, -3]), walk('s4', [7, 0.14, 6]), act('me', 'lookAround'), 'cornered:1'),
    fight('Hold them off a moment longer', [{ id: 's1', hp: 200 }, { id: 's2', hp: 200 }, { id: 's3', hp: 200, kind: 'caster' }], { survive: 14, spare: true }),
    cut(show('rescue'), sfx('horn'), place('me', [3, 0, 2, 3.14]), shift('rescue', [0, 0, -40], 0), along('rescue', [[0, 0, 1]], { dur: 2.5, ease: 'out' }), sfx('brakes'), show('bumstead'), board('bumstead', 'drive', 'rescue'), 'cornered:2'),
    then(go([1.6, 0, 1], 'Get in the car', { r: 2.5, run: true }), sfx('carDoor'), board('me', 'pass', 'rescue'), sfx('carStart'), along('rescue', [[0, 0, 60]], { dur: 3, ease: 'in' })),
  ]),
]),
];

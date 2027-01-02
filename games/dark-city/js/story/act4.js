// Act IV: The Edge of the World.
import { cut, run, talk, go, use, find, choose, tune, shape, oppose, fight, sneak, chase, follow, clash, rhythm, balance, solve, watch, travel, duel, custom, when, then,
  say, over, move, walk, place, face, look, pose, act, hold, show, hide, cam, on, set, shift, city, sfx, fx, music, amb, all, seq, side, fadeOut, fadeIn,
  clue, note, flag, iff, sleep, wake, post, shake, flash, grade, swap, ride, along, debris, shatter, strain, lift, glide, heard, kind, cruel, scene, chapter } from '../core/dsl.js';
import { mem, sit, hid, sl, glimpse, chime, ring, answer, hangUp, board, drive, cruise, inspect } from './kit.js';

const look2 = (a, b) => [face(a, b), face(b, a)];
const black = { fade: 1, dur: 0 };
const ring8 = (o = {}) => Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map(i => ['c' + i, [['stranger', 'stranger2', 'stranger3'][i % 3], 'r' + i, o]]));
const phone = (who, on = true) => ({ upper: [who, on ? 'holdPhone' : null] });
const pages = (v, d = 2) => [0, 1, 2, 3, 4].map(i => set('pg' + i, v, d + i * 0.2, { bg: true }));
const rowers = [ride('bumstead', 'boat', [0, -0.1, 0.1, Math.PI], 'row'), ride('me', 'boat', [0, -0.1, -1.1], 'sit'), ride('schreber', 'boat', [0, -0.1, 1.1, Math.PI], 'sit')];
const drift = g => { const b = g.things.boat; b.tick = (t, dt) => { if (t.drift && t.pos[2] > t.drift) { t.pos[0] += Math.sin(t.yaw) * 0.5 * dt; t.pos[2] += Math.cos(t.yaw) * 0.5 * dt; t.speed = 0.5; } }; };
const afloat = (group, n, limit) => [g => { g.things.boat.drift = limit; }, say(group, { on: Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, cam(['bow', 'abeam', 'above', 'bow'][i % 4])])) }), g => { g.things.boat.drift = 0; g.things.boat.speed = 0; }];
const leg = (pts, goal, lines, o = {}) => travel('boat', pts, goal, { kind: 'boat', paced: true, max: 4.5, auto: 0.5, pre: [lines].flat().map(over), ...o });
const recall = (pics, lines) => glimpse(pics, lines, { each: 2.2 });
const captive = { pose: 'lieStrapped', fixed: true };
const white = [{ fade: 1, dur: 0.6, color: 0xfff0d8 }];
const fromWhite = [{ fade: 1, dur: 0, color: 0xfff0d8 }, { fade: 0, dur: 1 }];
const lesson = { memory: 0.45 };
const towers = [0, 1, 2, 3, 4, 5, 6, 7].map(i => 'p' + i);
const topple = i => [city('p' + i, b => ({ h: b.h * 0.5, damage: 1, lean: 0.3 }), 3, { bg: true, sfx: 'collapse', shake: 0.4 })];
const aloft = { fly: true, pose: 'float' };
const hover = (who, at) => [{ actor: [who, { fixed: true }] }, place(who, at)];
const unfix = who => ({ actor: [who, { fixed: false }] });

export default [
// ------------------------------------------------------------------ 22
chapter('interrogation', { power: 3 }, [
  scene('grill', 'grill', { me: ['john', 'jSeat', { pose: 'sit' }], music: 'tension', init: [hide(['book', 'pg0', 'pg1', 'pg2', 'pg3', 'pg4'])], cast: { bumstead: ['bumstead_home', 'lean'] } }, [
    cut(cam('main'), 1.5, 'photo:1', inspect('may', 'photo:2')),
    cut(show(['book', 'pg0', 'pg1', 'pg2', 'pg3', 'pg4']), act('bumstead', 'smash'), sfx('thud', 'book'), shake(0.2), 'pages:1', cam('top'), say('pages:2', { cam: 'top' }), 'pages:3', inspect('guide', 'pages:4'), clue('Drawings from nowhere', 'The guidebook that was blank in your hands is now full of a child\'s pictures.'), 'pages:5-6', shake(0.3)),
    cut(walk('bumstead', 'pace1'), 'puzzle:1-2'),
    choose('How do you answer him?', [['"I\'m as lost as you are."', ['puzzle:3']], ['Remind him of Walenski', ['appeal', 'puzzle:3']]]),
    run(place('bumstead', 'bSeat', { pose: 'sit' })),
    solve('Turn the questioning around', [
      { q: 'What question can the inspector not answer?', opts: ['Ask for a lawyer', 'Ask whether he has heard of Shell Beach', 'Ask what time it is'], a: 1, ok: 'beach:1-2' },
      { q: 'He says of course.', opts: ['Ask what the weather is like there', 'Change the subject', 'Ask him how to get there'], a: 2, ok: 'beach:3-4' },
      { q: 'Press him.', opts: ['"Tell me."', 'Let it drop', 'Apologise'], a: 0, ok: ['beach:5-9', clue('No way there', 'Even Bumstead cannot name the road to Shell Beach.')] },
    ], { noText: 'That question leads nowhere.' }),
    solve('One more question', [
      { q: 'Think of the clock in Karl\'s room.', opts: ['Ask about the murders', 'Ask when he last did anything in daylight', 'Ask for water'], a: 1, ok: 'day:1-3' },
      { q: 'Don\'t let him hide behind childhood.', opts: ['Demand one recent memory', 'Describe the sun to him'], a: 0, ok: ['day:4-6', music('revelation'), clue('No sun', 'Nobody in this city can remember a single recent day.')] },
    ], { noText: 'You have a better question than that.' }),
    cut('day:7-9', pose('bumstead'), place('bumstead', 'lean'), shake(0.3), 'day:10', move('bumstead', 'pace2'), face('bumstead', [-2.6, 0, 0]), 'float:1', 'float:2'),
    shape('Lift the guidebook off the table', [{ th: 'book', to: 1, span: 4, any: true, label: 'Lift the book' }], { stay: true, cam: 'book', pre: [pages(1, 5), sfx('page')], hint: 'Hold Tune and push forward to raise the book into the air.' }),
    cut(pages(1, 0.5), face('bumstead', 'book'), act('bumstead', 'gasp'), cam('main'), 3, on('bumstead', 'close'), 2),
  ]),
]),

// ------------------------------------------------------------------ 23
chapter('glass', { power: 3 }, [
  scene('visit', 'visit', { me: ['john', 'jSeat', { pose: 'sit' }], music: 'sorrow', cast: { emma: ['emma', 'eSeat', 'sit'], cop: ['cop', 'guard'] }, init: [phone('me'), phone('emma')] }, [
    cut(cam('main'), 2, 'sorry'),
    choose('Tell her what you suspect?', [['Tell her everything', ['strangers:1-2', kind(5)]], ['Begin gently', [note('You search for a kinder way to say it. There is none.', 2.5), 2, 'strangers:1-2']]]),
    cut('strangers:3', glimpse(['shadowKiss#1', 'shadowKiss', 'couple'], 'strangers:4', { each: 2 }), walk('cop', 'guard2'), 'time:1-2', music('romance'), 'time:3-4'),
    tune('pane', 'Reach through the glass', { stay: true, time: 3, label: 'Let the glass fall away', unit: 'Feeling', cam: 'main', done: 'glassDust', burst: 'glassDust', scale: 1.2, begin: [phone('me', false), phone('emma', false), act('me', 'reach'), act('emma', 'reach')] }),
    cut(hide('pane'), fx('glassDust', 'pane', 1.5), debris('pane', 'glass', 20, 0.03), cam('main'), 2.5, clue('What cannot be faked', 'The memories were planted. What passed between you through the glass was not.'), act('cop', 'pull'), fadeOut(1)),
  ]),
  scene('news', 'precinct', { name: "Bumstead's office", me: ['bumstead', 'bSeat', { pose: 'sit' }], music: 'sorrow', cast: { husselbeck: ['husselbeck', 'bIn'] } }, [
    cut(sfx('knock'), 'news:1-2'),
    cut(pose('me'), place('me', 'bStand'), look2('me', 'husselbeck'), 'news:3', 1, 'news:4', pose('me', 'kneel'), 1.5, pose('me')),
    then(go('exit', 'Go and see the Chief', { r: 2 }), note('Something cold moves through the building.', 3), sfx('sting'), 1.5),
  ]),
  scene('foyer', 'station', { name: 'The Strangers arrive', music: 'dread', cast: { hand: 'doors', wall: 'in2', sleep: 'in4', cop: 'sergeant', cop2: 'copA', c3: ['cop', 'copB'], c4: ['cop2', 'copC'] }, init: [place('wall', [-1, 0, 9.2, 3.14]), place('sleep', [1, 0, 9.3, 3.14])] }, [
    watch('Unwelcome visitors at headquarters', [
      ['hand', 'They enter', [sfx('door'), walk('wall', 'in2'), walk('sleep', 'in4'), move('hand', 'in1'), 'foyer:1'], { cam: 'main' }],
      ['cop', 'The desk sergeant', [pose('hand', 'command'), strain('hand', 1), 'foyer:2', fx('ripple', 'cop'), sfx('tunePush'), sleep('cop', { pose: 'lie' }), sfx('bodyFall'), strain('hand', 0), pose('hand')]],
      ['wall', 'Mr. Wall attends to the rest', [look2('cop2', 'wall'), 'foyer:3', pose('wall', 'command'), strain('wall', 1), 'foyer:4', fx('shockwave', 'wall', 2), sfx('tunePush'), sleep(['cop2', 'c3', 'c4'], { pose: 'lie' }), sfx('bodyFall'), strain('wall', 0), pose('wall'), 1]],
    ]),
  ]),
  scene('chief', 'station', { name: "The Chief's office", me: ['bumstead', 'corr1'], music: 'tension', cast: { chief: 'chief', hand: hid('hand', [0, 0, -1, 3.14]), wall: hid('wall', [0.6, 0, 0, 3.14]) } }, [
    go('chiefF', 'Report to the Chief Inspector'),
    cut(place('me', 'chiefF'), 'chief:1', show(['hand', 'wall']), music('dread'), move('hand', [2.2, 0, -6.3, 1.57]), place('wall', [0.3, 0, -5.5, 1.57]), look2('hand', 'chief'), 'chief:2', pose('hand', 'command'), strain('hand', 1), 'chief:3', fx('ripple', 'chief'), sfx('tunePush'), sleep('chief', { pose: 'lie' }), sfx('bodyFall'), strain('hand', 0), pose('hand')),
    cut(place('me', [3.2, 0, -7.6, -1.57]), walk('hand', [0, 0, 6], { speed: 2 }), walk('wall', [0.6, 0, 7], { speed: 2 }), note('They are searching the wrong wing. This is your chance.', 3), 2.5, hide(['hand', 'wall'])),
    go('corr2', 'Slip away toward the cells', { r: 2, run: true }),
  ]),
]),

// ------------------------------------------------------------------ 24
chapter('syringe', { power: 3 }, [
  scene('cell', 'station', { name: 'The cells', me: ['bumstead', 'corr2'], music: 'tension', cast: { john: ['john', 'cellIn'], s1: ['stranger', [0, 0, -2, 3.14]] } }, [
    cut('cell'),
    go('cellF', 'Reach Murdoch\'s cell', { run: true, r: 1.8, pre: walk('s1', 'corr2', { speed: 1.2 }) }),
    use('cell', 'Unlock the cell', 'Free John Murdoch', [sfx('keys'), set('cell', 1, 0.8, { sfx: 'creak' }), move('john', [0.6, 0, -24, 0])], { item: { stand: 'cellF' } }),
    chase('exit', 'Get him out the back way', { by: ['s1'], speed: 2.5, r: 1.5, pre: { follow: ['john', 'me'] } }),
  ]),
  scene('baths', 'baths', { me: ['john', 'hallIn'], music: 'mystery', cast: { schreber: ['schreber', 'benchS', 'sit'], bumstead: hid('bumstead', 'hallIn', { hold: 'revolver', pose: 'aim' }) } }, [
    cut(cam('wide'), 2),
    go('deck3', 'Approach Dr. Schreber', { r: 2.5 }),
    cut(place('me', [0.4, 0, 5.4, 0]), 'bath:1-3', place('me', 'benchS2', { pose: 'sit' }), 'bath:4-8'),
    cut(pose('schreber'), place('schreber', [-0.6, 0, 5.6, 1.2], { pose: 'aim' }), hold('schreber', 'revolver'), show('dose'), sfx('click'), music('tension'), pose('me'), place('me', [1.4, 0, 6.2, -1.3]), 'gun:1-4'),
    cut(show('bumstead', [-3.5, 0, 6, 1.57]), 'gun:5', face('schreber', 'bumstead'), pose('schreber', 'handsUp'), hold('schreber'), 'gun:6-8'),
    use('dose', 'Take the syringe', 'Pick up the syringe', [hold('me', 'syringe'), pose('schreber'), look2('me', 'schreber'), 'keep:1-3', hold('me'), clue('The syringe', 'Every answer, the doctor swears, in a single dose. You keep it for now.')], { item: { take: true } }),
    cut('keep:4-6'),
  ]),
  scene('drive', 'avenue', { name: 'Toward the edge', me: ['john', 'start'], music: 'noir', opts: { car: 'police', seed: 91 }, cast: { bumstead: 'start', schreber: 'start' }, init: [cruise, board('bumstead'), board('me', 'pass'), board('schreber', 'back')] }, [
    cut(drive('drive:1-2', 2, ['chase', 'hood']), inspect('citymap', 'drive:3'), drive('drive:4-6', 3, ['side', 'hood', 'sideL'])),
    choose('The doctor refuses to guide you.', [['Let the threat hang in the air', ['mercy', kind(8)]], ['Squeeze the truth out of him', [cruel(8), flag('squeezed')]]]),
    when('squeezed', tune('schreber', 'Bend his spectacles', { stay: true, cam: 'side', time: 1.8, label: 'Squeeze', unit: 'Pressure', begin: over('squeeze:1'), done: 'creak' })),
    when('squeezed', cut(heard, say('squeeze:2', { cam: 'hood' }))),
  ]),
  scene('bridge', 'canalEnd', { me: ['john', 'start'], music: 'mystery', cast: { bumstead: 'b1', schreber: ['schreber', 's1', { gait: 'limp' }] } }, [
    cut(sfx('carDoor'), cam('main'), 2.5),
    go('brink', 'See where the road ends', { r: 3, pre: walk('bumstead', 'brink2') }),
    cut(place('bumstead', 'brink2'), 'bridge:1', clue('The missing bridge', 'Where a bridge stood yesterday there is only black water.'), walk('schreber', 'run2', { speed: 2.6 }), sfx('stepGravel')),
    go('schreber', 'Catch the doctor', { r: 2.2, run: true, limit: 25, lost: 'Schreber slipped away into the dark.' }),
    cut(g => { g.actor('schreber').route = null; }, look2('me', 'schreber'), act('me', 'shove'), pose('schreber', 'cower'), 'bridge:2-3', pose('schreber')),
  ]),
  scene('anna', 'home', { name: 'An empty apartment', opts: { bare: true }, look: 'dim', music: 'dread', cast: { emma: 'start', s1: hid('stranger', 'g1'), wall: hid('wall', 'g2'), hand: hid('hand', 'bathOut') }, voices: { stranger: 's1' }, names: { stranger: 'A Stranger' } }, [
    watch('Emma comes home to nothing', [
      ['emma', 'The rooms are bare', [move('emma', 'mid'), act('emma', 'lookAround', { dur: 1.5 })], { cam: 'wide' }],
      ['emma', 'She is not alone', [show(['s1', 'wall']), sfx('sting'), act('emma', 'gasp'), face('emma', 's1'), 'anna:1-4']],
      ['emma', 'Mr. Hand steps out', [show('hand'), move('hand', 'near'), face('emma', 'hand'), 'anna:5', fadeOut(1)]],
    ]),
  ]),
]),

// ------------------------------------------------------------------ 25
chapter('canal', { power: 3 }, [
  scene('canal', 'canal', { me: ['john', 'start'], music: 'revelation', cast: { bumstead: 'start', schreber: 'start' }, init: [rowers, drift] }, [
    cut(black, sfx('splash', null, 0.4), say('dark:1', { cam: 'above' }), cam('above'), fadeIn(3), say('dark:2', { cam: 'above' })),
    leg([[0, -15], [0, -30]], 'Row out along the canal', 'mix'),
    cut(recall(['slideFamily', 'couple', 'knife'], 'killer:1-2'), afloat('killer:3-4', 2, -36), clue('The experiment', 'A killer\'s past was chosen for you at random. They wanted to learn whether a person is more than their memories.')),
    leg([[4, -55], [8, -80]], 'Follow the channel into the fog', 'why'),
    cut(city('lock1', { h: 16 }, 1, { bg: true }), say('gate', { cam: 'above' }), clue('A dying race', 'The Strangers share one mind. They are nearly extinct and hope the human soul will save them.')),
    leg([[8, -92]], 'Clear the way ahead', [], { stops: { 0: { at: 'lock1', city: { lock1: { h: 2 } }, label: 'Sink the barrier', time: 3, begin: [sfx('groan'), fx('splash', [8, 0, -103], 3)], then: [sfx('waterRush'), fx('splash', [8, 0, -105], 4)] } } }),
    leg([[8, -115], [8, -130]], 'Row on', 'me:1-2'),
    cut(city(['far0', 'far1', 'far2', 'far3'], (b, i) => ({ h: 90 + i * 15, twist: i % 2 ? 1 : -1 }), 8, { bg: true }), say('me:3-4', { cam: { pos: [0, 3, -4], at: [0, 30, 200], rel: 'boat', fov: 55 } }), clue('Eternal night', 'Machines beneath the city magnify their will. They keep out the sun because light is poison to them.')),
    leg([[1, -155], [-6, -180]], 'Press deeper', 'you:1-3'),
    cut(afloat('you:4-5', 2, -184)),
    leg([[-6, -192]], 'Another barrier blocks the channel', [], { stops: { 0: { at: 'lock2', city: { lock2: { h: 2 } }, label: 'Force the barrier down', time: 3, begin: [sfx('groan')], then: [sfx('waterRush'), fx('splash', [-6, 0, -205], 4)] } } }),
    cut(afloat('past:1', 1, -200), inspect('guide#1', 'past:2'), afloat('past:3', 1, -198), inspect('guide#2', 'past:4'), clue('Your own drawings', 'You were never a child here. Your gift filled those pages.')),
    leg([[-6, -230], [-1, -255], [4, -280]], 'Row toward the last of the city', 'from'),
    cut(cam('above'), 3),
  ]),
]),

// ------------------------------------------------------------------ 26
chapter('edge', { power: 3 }, [
  scene('outskirts', 'outskirts', { me: ['john', [0, 0, 12, 3.14]], music: 'mystery', cast: { bumstead: ['bumstead', [1.5, 0, 14, 3.14], { follow: 'me' }], schreber: ['schreber', [-1.5, 0, 15, 3.14], { follow: 'me', gait: 'limp' }] },
    secrets: [mem([4, 0, -20], 'Unfinished', 'The windows here are painted on. Nobody was ever meant to walk this far.')] }, [
    cut({ follow: ['schreber', null] }, 'far', { follow: ['schreber', 'me'] }),
    go('m3', 'Walk to where the city runs out', { via: ['m1', 'm2'], r: 5, pace: 1.4, each: [[sfx('wave', null, 0.3)], [sfx('wave', null, 0.6), amb('sea')]] }),
    cut({ follow: ['schreber', null] }, { follow: ['bumstead', null] }, place('bumstead', [1.5, 0, -82, 3.14]), place('schreber', [-1.5, 0, -81, 3.14]), 'sound'),
    then(go('doorF', 'Go through the last door', { run: true, r: 2 }), sfx('door')),
  ]),
  scene('wall', 'edge', { me: ['john', 'start'], music: 'revelation', amb: 'sea', cast: { bumstead: ['bumstead', 'c1', { follow: 'me' }], schreber: ['schreber', 'c2', { follow: 'me' }], hand: hid('hand', 'f1'), s1: hid('stranger', 'f2'), s2: hid('stranger2', 'f3'), s3: hid('stranger3', 'f4') } }, [
    go('mouth', 'Follow the sound of the sea', { r: 2 }),
    cut({ follow: ['schreber', null] }, { follow: ['bumstead', null] }, place('me', 'mid'), place('bumstead', 'b5'), place('schreber', 'doc'), cam('reveal'), 3, amb('room'), music('sorrow')),
    go('wallF', 'Approach the painted sea', { r: 2 }),
    cut(place('me', 'wallF'), face('me', 'schreber'), 'wall:1-2', face('me', 'plug'), 'wall:3'),
    tune('patch', 'Tear the lie from the wall', { r: 6, time: 1.5, kind: 'mash', label: 'Tear it down', unit: 'Fury', sound: 'paper', done: 'paper', act: 'tear', burst: 'dust' }),
    cut(act('me', 'tear'), shatter('patch', 'wood'), 'wall:4'),
    find('Find something to break through with', [['bar1', 'Take the crowbar', [hold('me', 'crowbar')], { take: true }], ['bar2', 'Take the iron pipe', [hold('me', 'pipe')], { take: true }]], { need: 1 }),
    tune('plug', 'Break through the wall', { r: 5, kind: 'mash', gain: 0.8, label: 'Smash the bricks', unit: 'Breach', sound: 'brickHit', done: 'collapse', burst: 'rubble', scale: 2, act: 'smash', pre: [place('bumstead', 'wallF2'), hold('bumstead', 'pipe')],
      steps: [[act('me', 'smash'), act('bumstead', 'smash'), sfx('brickHit'), debris('plug', 'brick', 10)], [act('me', 'smash'), sfx('crowbar'), debris('plug', 'brick', 14)], [act('bumstead', 'smash'), act('me', 'smash'), sfx('brickHit'), debris('plug', 'brick', 18)]] }),
    cut(shatter('plug', 'brick'), show(['lip', 'voidlight']), sfx('wind'), debris('plug', 'brick', 30), shake(0.7), hold('me'), hold('bumstead'), place('me', [-1, 0, -5.5, 3.14]), place('bumstead', [1, 0, -5.8, 3.14]), amb('space'), music('wonder'), cam('hole'), 3, 'breach', clue('Beyond the wall', 'No ocean. Only stars.')),
    cut(show(['hand', 's1', 's2', 's3']), sfx('sting'), music('battle'), 'truth'),
    fight('Fight off the Strangers', [{ id: 's1', hp: 110 }, { id: 's2', hp: 110 }, { id: 's3', hp: 100, kind: 'caster', delay: 6 }], { pre: [over('fight'), place('hand', 'f4')], traps: [{ at: [-6, 0.5, -3], label: 'Hurl the crates', cmds: [debris([-6, 1, -3], 'wood', 20)], sfx: 'woodBreak', fx: 'splinters' }, { at: [6.5, 0.5, -2], label: 'Bring down the masonry', cmds: [debris([6.5, 2, -2], 'brick', 20)] }] }),
    cut(hide(['s1', 's2']), show('s3', [0.6, 0, -5, 3.14]), place('s3', [0.6, 0, -5, 3.14], { pose: 'grapple' }), place('bumstead', [0, 0, -5.6, 1.2], { pose: 'grapple' }), hold('bumstead', 'revolver'), place('me', [-3, 0, -2, 2.4]), sfx('gunshot'), fx('muzzle', 'bumstead'), 0.4, sfx('gunshot'),
      cam({ pos: [3, 2, -1], at: [0, 1.8, -8], fov: 55 }), all(glide('bumstead', [-0.5, 2, -16], 1.4, { ease: 'in' }), glide('s3', [0.8, 2.4, -16], 1.4, { ease: 'in' })), hide(['bumstead', 's3']), 'lost'),
  ]),
  scene('void', 'orbit', { name: 'The whole of the world', opts: { breach: true }, music: 'revelation', cast: { bumstead: ['bumstead_home', 'drift', { pose: 'float', fixed: true }], s3: ['stranger3', 'drift2', { pose: 'float', fixed: true }] } }, [
    cut(cam('drift'), glide('bumstead', [0, 22, 270], 5, { bg: true }), glide('s3', [8, 18, 272], 5, { bg: true }), 4, cam('reveal'), 11, cam('under'), 5, clue('An island in the dark', 'The entire city floats alone in space, walled in, with the machines hanging beneath it.')),
  ]),
  scene('surrender', 'edge', { name: 'Surrender', me: ['john', 'plead', { hold: 'crowbar' }], opts: { open: true }, music: 'tension', amb: 'space',
    cast: { hand: ['hand', 'holder', { hold: 'knife' }], emma: ['emma', 'hostage', 'hostage'], schreber: ['schreber', 'doc', 'cower'], s1: ['stranger', 'f2'], s2: ['stranger2', 'f3'] } }, [
    cut('hostage:1-4'),
    choose('The blade is at her throat.', [['"Don\'t hurt her!"', ['hostage:5', kind(10)]], ['Lower the bar without a word', [kind(6), 'hostage:5']]]),
    cut(hold('me'), sfx('thud'), pose('me', 'handsUp'), 'hostage:6', pose('hand', 'command'), strain('hand', 1), { beam: ['hand', 'me', 'alien'] }, 'hostage:7'),
    tune(null, 'Let go', { stay: true, time: 3, label: 'Surrender to sleep', unit: 'Sleep', pose: 'kneel', keepPose: true, sound: 'heartbeat', done: 'clockStop', burst: 'ripple', each: (g, v) => { g.post.blur = v; g.post.desat = v; g.post.vignette = v; } }),
    cut({ beam: null }, all(fadeOut(2.5), 'hostage:8'), 1),
  ]),
]),

// ------------------------------------------------------------------ 27
chapter('remember', { power: 4, names: { stranger: 'A Stranger', boy: 'Johnny' } }, [
  scene('captive', 'chamber', { name: 'Captive', me: ['john', 'slabTop', captive], opts: { slab: true, open: true }, music: 'underworld', voices: { stranger: 's1' },
    cast: { ...ring8(), book: ['book', 'bookF', { hold: 'cane' }], hand: 'hand', s1: ['stranger', 's1'], sleep: 'sleep', schreber: ['schreber_cage', 'bySlab'] } }, [
    cut(cam('over'), 2.5, 'evolved:1-3', shake(0.3), 'evolved:4-7', pose('book', 'command'), 'evolved:8', pose('book'), set('engine', 0, 3, { bg: true }), sfx('machineStop'), { freeze: true }, sfx('clockStop'), 1.5),
    tune(null, 'Strain against your bonds', { stay: true, kind: 'mash', gain: 1.2, label: 'Struggle', unit: 'Struggle', cam: 'over', sound: 'creak', done: 'thud' }),
    cut('what:1-3', hold('schreber', 'syringe'), 'what:4', act('schreber', 'inject', { dur: 1 }), sfx('inject'), 'what:5', 'what:6', fx('imprint', [0, 1.5, -4.7], 1.5), white),
  ]),
  scene('vendor', 'shore', { name: 'Lesson one: the shore', me: ['john_boy', 'start'], opts: { lesson: true }, post: lesson, music: 'memory', voices: { boy: 'john_boy' },
    cast: { schreber: ['schreber_vendor', 'vendor'], mother: ['mother', [-6, 0, 4, 2.6]], father: ['father', [-7, 0, 5, 2.6]] },
    secrets: [mem([-20, 0, -16], 'A planted kindness', 'Even here the doctor left a note in the sand: "You are not alone."')] }, [
    cut(fromWhite, cam('main'), 2),
    tune('toy0', 'Lift the ball without touching it', { r: 14, time: 1.2, drive: 'toy0', label: 'Lift', pose: 'tuneUp', act: 'tuneLift' }),
    shape('Raise a tower out of the sand', [{ th: 'spire', to: 1, span: 5, range: 30, label: 'Raise the sand' }]),
    go('kid', 'Visit the ice-cream cart', { r: 2.5 }),
    cut(look2('me', 'schreber'), 'vendor', white),
  ]),
  scene('post', 'shore', { name: 'Lesson two: practice', me: ['john_boy', [-8, 0, -2, 3.14]], opts: { lesson: true }, post: lesson, music: 'memory', cast: { schreber: ['schreber_post', [-5, 0, 2, -2.4], { hold: 'papers' }] } }, [
    cut(fromWhite),
    tune('shell2', 'Gather the shells into the air', { r: 20, time: 2.5, label: 'Gather', pose: 'tuneUp', each: (g, v) => { for (let i = 0; i < 5; i++) g.things['shell' + i].v = v; } }),
    shape('Draw the raft ashore', [{ th: 'raft', to: 1, span: 6, range: 50, any: true, label: 'Draw it in', words: ['Push forward to draw it in', 'Pull back'] }]),
    cut(look2('me', 'schreber'), 'post', 'why', clue('A lifetime in one dose', 'Schreber switched the syringe. These memories were made to train you.'), white),
  ]),
  scene('fire', 'shore', { name: 'Lesson three: the fire', me: ['john_boy', 'truck'], opts: { fire: true }, look: 'night', post: { memory: 0.3 }, music: 'sorrow', amb: 'memory', cast: { schreber: ['schreber_fire', 'fireman'] } }, [
    cut(fromWhite, sfx('fireIgnite'), cam({ pos: [0, 3, 2], at: [-14, 4, 22], fov: 55 }), 2.5, look2('me', 'schreber'), pose('schreber', 'kneel'), 'fire'),
    balance('Find your strength in the smoke', { time: 6, unit: 'Courage', label: 'Steady yourself', cam: { pos: [-3, 1.6, 8], at: [-8, 1.2, 13], fov: 50 } }),
    cut(white),
  ]),
  scene('karl', 'shore', { name: 'Lesson four: Uncle Karl', me: ['john_boy', [0, 0, 4, 0]], opts: { lesson: true }, post: lesson, music: 'memory', voices: { boy: 'john_boy' }, cast: { karl: ['karl_young', [2, 0.4, 13, 3.14]], schreber: ['schreber_post', [-4, 0, 5, 1.2]] } }, [
    cut(fromWhite, act('me', 'wave'), 'karl:1-2'),
    shape('Juggle everything on the beach', [0, 1, 2, 3].map(i => ({ th: 'toy' + i, to: 1, span: 2, range: 30, guided: true, label: 'Lift' })), { pre: face('me', 3.14) }),
    cut(look2('me', 'schreber'), 'karl:3', white),
  ]),
  scene('school', 'school', { me: ['john_teen', 'start'], post: lesson, music: 'wonder', cast: { schreber: ['schreber_teacher', 'teacher'] } }, [
    cut(fromWhite),
    go('front', 'Come to the front of the class'),
    cut(place('me', [1.5, 0, -1.8, -1.9]), show('engineM'), set('engineM', 1, 1.5, { ease: 'back' }), fx('spiral', 'engineM'), say('machine:1', { cam: { pos: [-0.5, 1.8, -1.2], at: [-2.5, 1.2, -3.2], fov: 50 } }), 'machine:2'),
    tune('engineM', 'Take hold of the machine', { r: 8, time: 3, kind: 'pulse', label: 'Seize the engine', unit: 'Control', begin: over('machine:3'), hint: 'Concentrate in the calm. Let go when the machine surges.', steps: [[0, 1, 2].map(i => set('desk' + i, 1, 2, { bg: true })), [3, 4, 5].map(i => set('desk' + i, 1, 2, { bg: true }))] }),
    cut([0, 1, 2, 3, 4, 5].map(i => set('desk' + i, 1, 0.5, { bg: true })), heard, post({ warp: 0.8 }, 0.5), flash(0.6, 0x80b0ff), say('wrong', { cam: 'main' }), post({ warp: 0 }, 0.5), white),
  ]),
  scene('supper', 'supper', { me: ['john', 'd4_0', { pose: 'sit' }], post: lesson, music: 'romance', cast: { emma: ['emma_young', 'doorIn'], schreber: ['schreber_waiter', 'waiter'] } }, [
    cut(fromWhite, move('emma', 'arrive', { speed: 2 }), face('emma', 'me'), 1, 'dinner:1'),
    cut(pose('me'), place('me', 'start'), shake(0.6), flash(0.6, 0x80b0ff), post({ warp: 0.7 }, 0.4), music('battle'), 'dinner:2', 'dinner:3'),
    tune([0, 1.2, -0.5], 'Act now', { r: 10, time: 1.5, kind: 'mash', gain: 1.3, label: 'Break free', unit: 'Will', each: (g, v) => { for (let i = 0; i < 6; i++) g.things['cupF' + i].v = v; }, burst: 'shockwave', scale: 3 }),
    cut(white),
  ]),
]),

// ------------------------------------------------------------------ 28
chapter('duel', { power: 4 }, [
  scene('below', 'chamber', { name: 'Breaking loose', me: ['john', 'slabTop', captive], opts: { slab: true, open: true, arena: true }, music: 'battle', preload: ['schreber'], init: [set('engine', 0.2, 0)],
    cast: { book: ['book', 'bookF', { hold: 'cane' }], schreber: ['schreber_cage', 'side', 'caged'], hand: hid('hand', 'hand') } }, [
    cut(fromWhite, 'free'),
    tune('slab', 'Shatter your bonds', { stay: true, kind: 'mash', gain: 1.3, label: 'Break loose', done: 'crash', burst: 'shockwave', scale: 3 }),
    cut(unfix('me'), place('me', 'foot', { pose: null }), set('slab', 1, 0.4), debris([0, 1, -4], 'metal', 24), shake(0.7), fx('shockwave', 'me', 4), glide('book', [0, 3, -14], 1.2), pose('book', 'float'), set('engine', 2, 2, { bg: true }), sfx('machineStart')),
    fight('Sweep the Strangers aside', [{ id: 'f1', is: 'stranger', at: 'hand', hp: 70 }, { id: 'f2', is: 'stranger2', at: 's1', hp: 70 }, { id: 'f3', is: 'stranger3', at: 'wall', hp: 70, kind: 'caster' }, { id: 'f4', is: 'stranger', at: 's2', hp: 70, delay: 5 }, { id: 'f5', is: 'stranger2', at: 'start', hp: 70, delay: 8 }],
      { dmg: 50, tokens: 2, range: 14, traps: [0, 1, 5].map(i => ({ at: 'col' + i, label: 'Topple the pillar', range: 25, cmds: [set('col' + i, 1, 0.6, { ease: 'in' }), g => { g.things['col' + i].body.on = false; }] })) }),
    cut(hide(['f1', 'f2', 'f3', 'f4', 'f5']), 'free:2'),
    tune('schreber', 'Free Dr. Schreber from his cage', { r: 12, time: 1.6, label: 'Break the cage', done: 'crash', burst: 'sparks', scale: 2 }),
    cut(debris('schreber', 'metal', 16), swap('schreber', 'schreber'), pose('schreber'), look2('me', 'schreber'), 'freed', walk('schreber', [14, 0, 10], { speed: 2.5 })),
    cut(place('me', 'mid'), glide('book', [0, 0, -6], 1.5, { land: true }), pose('book', 'command'), look2('me', 'book'), 'book1'),
    duel('Duel Mr. Book beneath the city', { hp: 380, spots: [[0, 0, -6], [6, 0, 2], [-5, 0, 4]], steps: [over('shield'), [over('book2'), debris([0, 12, 0], 'stone', 30, 0.6), sfx('collapse'), shake(0.6)]], lost: 'Mr. Book overpowered you.' }),
    cut(heard, hover('book', [0, 0, -4]), place('me', [0, 0, 6, 3.14]), look2('me', 'book')),
    clash('book', 'Meet his will head on', { push: 0.12, soft: true, steps: [[debris([0, 10, 1], 'stone', 30, 0.6), sfx('collapse')], [fx('shockwave', [0, 2, 1], 5), sfx('crash')]] }),
    cut(cam('vast'), pose('me', 'float'), pose('book', 'float'), sfx('collapse'), shake(1), debris([0, 20, 0], 'stone', 40, 1), all(lift('me', 30, 4, { ease: 'in' }), lift('book', 34, 4, { ease: 'in' }), seq(0.5, say('rise', { cam: 'vast' }))), flash(1, 0xa0c0ff)),
  ]),
  scene('sky', 'sky', { me: ['john', 'start', aloft], music: 'battle', chaos: 1, frozen: true, init: [{ chaos: 1, churn: 4 }], cast: { book: ['book', 'foe', aloft] } }, [
    cut(cam('burst'), sfx('collapse'), fx('shockwave', [0, 20, 0], 12), debris([0, 15, 0], 'stone', 40, 2), 3.5, cam('main'), 2),
    cut('taunt'),
    duel('Fight Mr. Book above the rooftops', { hp: 480, hard: true, spots: ['foe', 'a1', 'a2', 'a3'], steps: [topple(1), [over('book3'), topple(3)], topple(6)], lost: 'Mr. Book cast you down.' }),
    cut(heard, place('me', 'duelJ'), place('book', 'duelB'), look2('me', 'book'), city(['p2', 'p4'], { h: 110 }, 2, { bg: true })),
    oppose('Tear the city from his grasp', [{ b: 'p2', to: 10, time: 16, range: 300, any: true }, { b: 'p4', to: 10, time: 16, delay: 2, range: 300, any: true }, { b: 'p5', to: 140, time: 18, delay: 4, range: 300, any: true }], { allow: 1, hold: 2.2, stay: true }),
    clash('book', 'One last contest of wills', { push: 0.14, from: 0.35, soft: true, cam: { pos: [22, 74, -39], at: [0, 71, -39], fov: 55 }, steps: [topple(7), [fx('shockwave', [0, 71, -39], 8), sfx('thunder')]] }),
    cut(act('book', 'throw'), show('blade'), shift('blade', [0, 71.5, -46], 0), { slowmo: 1.5 }, cam({ pos: [8, 73, -33], at: [0, 71.5, -38], fov: 50 }), shift('blade', [0, 71.5, -36], 1.5, { ease: 'out' })),
    tune('blade', 'Stop his blade in mid-air', { stay: true, kind: 'resist', time: 2.2, label: 'Turn it back', cam: { pos: [8, 73, -33], at: [0, 71.5, -38], fov: 50 }, begin: over('knife'), limit: 12, lost: 'The blade found you.', each: (g, v) => { g.things.blade.yaw = v * Math.PI; } }),
    cut(shift('blade', [0, 71.3, -47.5], 0.35, { ease: 'in' }), hide('blade'), sfx('stab'), flash(0.6, 0x80b0ff), act('book', 'hitHeavy'), 'end'),
    cut({ chaos: 0.2, churn: 0 }, cam({ pos: [25, 70, -50], at: [0, 60, -70], fov: 60 }), all(glide('book', [0, 55, -75], 2.2, { ease: 'in', arc: 6 }), seq(2, shatter('tower', 'wood'), sfx('crash'), sfx('waterRush'), fx('splash', [0, 58, -75], 8), fx('alienDeath', [0, 58, -75], 6, { color: 0x60a0ff }), sfx('alienSqueal'), shake(0.8))), hide('book'), flash(0.7, 0xffa040), debris([0, 56, -75], 'wood', 30, 0.8), 2, music('triumph'), cam('over'), 4),
  ]),
]),

// ------------------------------------------------------------------ 29
chapter('dawn', { power: 4, names: { cabbie: 'Bus driver', man: 'Passenger' } }, [
  scene('after', 'chamber', { name: 'After the battle', me: ['john', 'mid'], opts: { open: true, ruin: true, still: true }, music: 'triumph', cast: { schreber: ['schreber', [4, 0, 8, -2], { gait: 'limp' }] } }, [
    cut(cam('main'), 2.5),
    go('schreber', 'Find Dr. Schreber', { r: 3 }),
    cut(look2('me', 'schreber'), 'won', music('sorrow'), clue('Emma is gone', 'Her memories burned with the vault. Somewhere above, she has woken as someone else.'), 'plan'),
    go('foot', 'Step up to the heart of the machine', { r: 2.5 }),
    tune('engine', 'Wake the machine as its master', { r: 30, time: 3, label: 'Command the machine', pose: 'tuneUp', drive: 'engine', to: 1.5, begin: sfx('machineStart'), burst: 'spiral', scale: 6 }),
    cut(music('wonder'), pose('me', 'float'), lift('me', 6, 3), flash(0.8, 0xffe0b0)),
  ]),
  scene('mend', 'sky', { name: 'Mending the city', me: ['john', [0, 90, 60, 3.14], aloft], opts: { calm: true }, music: 'wonder', init: [city(towers, (b, i) => ({ h: 12 + (i % 3) * 6, damage: 1, twist: i % 2 ? 0.6 : -0.6 }), 0)] }, [
    cut(cam('over'), say('mend', { cam: 'over' })),
    shape('Raise the fallen towers', [1, 3, 4, 6].map(i => ({ b: 'p' + i, to: 60 + (i % 3) * 12, min: 5, max: 120, range: 300, rate: 3, tol: 4, label: 'Mend', also: { damage: (v, b) => Math.max(0, 1 - (v - 15) / 45), twist: v => Math.max(0, 0.6 - (v - 15) / 70) } }))),
    cut(city(towers, (b, i) => ({ h: 60 + (i % 3) * 12, damage: 0, twist: 0, lean: 0 }), 3, { stagger: 0.2, bg: true }), cam('over'), 3),
  ]),
  scene('ocean', 'orbit', { name: 'An ocean', me: ['john', [0, 200, 420, 3.14], { fixed: true, pose: 'floatTune' }], music: 'wonder', init: [hide('me')] }, [
    tune(null, 'Fill the void around the city with water', { stay: true, cam: 'main', time: 6, decay: 0, label: 'Summon the sea', unit: 'Creation', vista: { ocean: 1 }, begin: [over('ocean'), sfx('waterRush')], steps: [sfx('wave'), sfx('waterRush')], sound: 'waterRush', done: 'wave', scale: 20 }),
    tune(null, 'Raise a shore to hold it', { stay: true, cam: 'low', time: 5, decay: 0, label: 'Shape the coast', unit: 'Creation', vista: { shore: 1 }, begin: [over('hills'), sfx('rise')], done: 'wave' }),
    cut(cam('main'), 3),
  ]),
  scene('where', 'chamber', { name: 'Where to now', me: ['john', 'mid', { yaw: 0 }], opts: { open: true, ruin: true }, music: 'wonder', cast: { schreber: ['schreber', [3, 0, 2, -0.5]] } }, [
    go('start', 'Walk away from the machine', { r: 3 }),
    cut(face('schreber', 'me'), 'where:1', face('me', 'schreber'), 'where:2'),
  ]),
  scene('fremont', 'fremont', { me: ['anna', 'start'], music: 'noir', names: { anna: 'Anna' }, cast: { cabbie: hid('cabbie', 'stop'), man: hid('man3', 'stop') } }, [
    cut(cam('main'), 3),
    go('stop', 'Close up the box office and catch the bus', { r: 3 }),
    cut(along('bus', [[-5, 0, 12]], { dur: 4, ease: 'out' }), sfx('brakes'), sfx('hiss'), show(['cabbie', 'man']), ride('cabbie', 'bus', [0.6, 0.6, 3.8], 'sitDrive'), ride('man', 'bus', [-0.6, 0.6, 2.6], 'sit'), place('me', 'board')),
    cut(say('bus', { cam: { pos: [-11, 2, 19], at: [-6, 1.6, 15], fov: 45 } }), ride('me', 'bus', [-0.6, 0.6, 1], 'sit'), along('bus', [[-5, 0, 70]], { dur: 4, ease: 'in' })),
  ]),
  scene('hand', 'edge', { name: 'The last of them', me: ['john', 'start'], opts: { dawn: true }, music: 'mystery', cast: { hand: hid('hand_bare', 'shadow') } }, [
    go('mid', 'Return to the edge of the world', { via: ['mouth'], r: 2.5 }),
    tune('sundoor', 'Imagine a pier beyond this wall', { r: 14, time: 3, label: 'Build the pier', pose: 'tuneUp', begin: [over('pier'), sfx('rise')], done: 'wave', burst: 'spiral', scale: 2 }),
    cut(show('hand'), 'hand:1', look2('me', 'hand'), music('sorrow'), 'hand:2-8'),
    choose('Mr. Hand is fading.', [['"I\'m sorry it ends like this."', ['kind', kind(10)]], ['Tell him where he went wrong', [note('You feel no hatred for him. Only distance.', 2)]]]),
    cut(act('me', 'point'), 'hand:9-10', walk('hand', [0, 0, 26], { gait: 'stagger', speed: 1.5 }), 3, hide('hand')),
  ]),
  scene('sun', 'orbit', { name: 'Turning toward the light', me: ['john', [0, 200, 420, 3.14], { fixed: true, pose: 'floatTune' }], music: 'dawn', init: [hide('me'), { vista: { ocean: 1, shore: 1 } }] }, [
    tune(null, 'Turn the world toward the sun', { stay: true, cam: 'low', time: 7, decay: 0, label: 'Turn the world', unit: 'Sunrise', vista: { tilt: 1, dawn: 1 }, begin: [over('sun'), sfx('groan')], steps: [sfx('rumble'), post({ exposure: 1.3 }, 3)], done: 'clockChime' }),
    cut(cam('main'), 4, { fade: 1, dur: 1.5, color: 0xfff4e0 }),
  ]),
  scene('door', 'edge', { name: 'Morning', me: ['john', 'mid'], opts: { dawn: true }, music: 'dawn', init: [show('sunlight')] }, [
    use('sundoor', 'Open the door', 'Open the door onto the morning', [set('sundoor', 1, 2.5, { sfx: 'creak', bg: true }), set('sunlight', 1, 2.5, { bg: true }), grade('dawn', 3), amb('sea'), sfx('wave'), cam({ pos: [0.6, 1.7, -7], at: [0, 1.6, -4], fov: 45 }), place('me', [0, 0, -4.5, 3.14]), post({ exposure: 1.8 }, 2.5), 1, { fade: 1, dur: 1.5, color: 0xfff4e0 }], { item: { stand: [0, 0, -5.5], r: 3 } }),
  ]),
  scene('pier', 'pier', { me: ['john', [0, 0, -15, 3.14]], music: 'dawn', run: false, cast: { anna: ['anna', 'anna', 'leanRail'] },
    secrets: [mem([1.5, 0, -60], 'The first morning', 'Salt, wind, and warmth on your face. None of it borrowed.')] }, [
    cut({ fade: 1, dur: 0, color: 0xfff4e0 }, cam('main'), fadeIn(3), 3),
    go('meet', 'Walk out along the pier', { via: ['half'], r: 3, pace: 1.6 }),
    cut(place('me', 'meet'), pose('anna'), face('anna', 3.14), face('me', 3.14), cam({ pos: [0, 1.8, -92], at: [0, 1.5, -100], fov: 50 }), 1.5, 'meet:1-2', look2('me', 'anna'), 'meet:3-6'),
    cut(cam('end'), walk('anna', 'walkoff', { gait: 'walkSlow' }), walk('me', [-2.5, 0, -96.5], { gait: 'walkSlow' }), 9, fadeOut(3)),
  ]),
]),
];

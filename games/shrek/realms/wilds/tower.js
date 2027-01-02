import lines from './lines/tower.js';
import { P, act, approach, beat, chapter, chase, chat, choose, chores, converse, cut, during, face, film, fixed, gag, haul, impact, lie, open, prop, scene, scrub, sit, stand, steps, swing, talk, unface, walkTalk } from '../swamp/kit/index.js';
import { RUIN, convoy } from './common.js';

const PI = Math.PI, BED = 0.8;
const bedShot = g => g.cam.shot({ from: [0.4, 2.6, -2.4], at: [-0.2, 1.1, -5.6], fov: 45 });
// Fiona sits up on the edge of the bed.
const sitUp = f => { f.halt(); f.emote('neutral'); sit(f, [-0.3, 0, -4.75, 0], BED); };

export default chapter('tower', lines, 'shrek:helmet fiona', [
  scene('scramble', 'A Knight at Last', [2139, 2160], 'wilds-tower', async g => {
    const f = g.hero('fiona', [5.4, 0, 0, PI / 2]);
    const s = fixed(g, 'shrek:helmet', [1.5, 14, 2.5, PI], { visible: false });
    open(g, 'fairytale');
    await film(g, async () => {
      g.cam.shot({ from: [-3, 2.4, 3], at: [1.5, 3, 1.5], fov: 50 });
      g.sound('rumble'); g.shake(0.4); g.fx('dust', { pos: [1.5, 9, 2.5], scale: 3 }); await beat(g, 0.8);
      s.show(true); s.play('launched', { dur: 0.8 }); g.sound('stone_break');
      await g.arc(s, 'crash', 0.7, { height: 0, stay: true, ease: 'in' });
      g.prop('debris').show(true); impact(g, s, { sound: 'crash_body', fx: 'debris', scale: 3, shake: 0.7 });
      s.play('knockdown', { hold: true, from: 0.7 }); g.fx('stars', { pos: s.eye });
      f.turn(s, true); f.play('gasp'); g.cam.frame(f, 'medium');
      await g.say('scramble.1');
    });
    g.music('whimsy');
    g.secret('tally', 'secret', 'A page of Fiona\'s diary');
    gag(g, [3.2, 0, -5.6], 'Count the tally marks', () => f.play('sigh'), { toast: 'Thousands of days. She stopped counting on Tuesdays.' });
    const bq = prop(g, 'bq', 'k_flowers', [-6.1, 0.9, -3.1], [0.4, 0.4, 0.4], { scale: 0.6 });
    await during(g, 'scramble.2', () => chores(g, 'Get ready for your rescue!', {
      dress: ['mirror', 'Fix your dress', () => scrub(g, { strokes: 8, text: 'Smooth out the wrinkles with {move}', label: 'Gown', button: 'Smooth', sound: 'cloth', body: false, world: true, onStroke: (g, n) => { if (n % 2) f.play('brush_off', { dur: 0.5 }); } }), { stand: 'mirror' }],
      flowers: ['flowers', 'Grab the flowers', async () => { f.play('pick_up'); await beat(g, 0.5); g.removeProp(bq); f.hold('bouquet'); g.fx('petals', { pos: f.chest }); }, { stand: 'flowers', cam: false }],
    }, { label: 'Ready' }));
    await g.use('bedBy', 'Look enchanted', { text: 'Hurry back to bed!', r: 2 });
    await film(g, async () => {
      bedShot(g); lie(f, 'bed', BED, 'sleep'); f.emote('dreamy'); await beat(g, 1);
      s.halt(); s.play('get_up'); g.cam.frame(s, 'medium'); await beat(g, 1.2);
    });
  }),

  scene('wake', 'Wakey Wakey', [2160, 2208], 'wilds-tower', async g => {
    const s = g.hero('shrek:helmet', 'crash'), f = lie(g.add('fiona', 'bed', { held: { handR: 'bouquet' } }), 'bed', BED, 'sleep');
    g.prop('debris').show(true);
    g.music('romance_comic', { energy: 0.3 });
    await act(g, 'wake', 'Wake the princess', async () => {
      f.emote('pucker');
      await scrub(g, { strokes: 10, text: 'Shake her awake with {move}!', label: 'Shake', button: 'Shake', sound: 'cloth', body: false, world: true, reach: f.chest, span: 0.1,
        onUpdate: st => { f.roll = st.x * 0.08; }, onStroke: (g, n) => { if (n % 3 === 1) s.play('yank', { dur: 0.4 }); } });
      f.roll = 0;
    }, { text: 'Wake the sleeping princess', stand: 'wake', on: f.chest, cam: { from: [1.8, 2.2, -2.6], at: [-0.5, 1.3, -5], fov: 45 } });
    await film(g, async () => {
      g.music('none');
      await talk(g, 'wake:1-3', { on: { 'wake.2': () => { f.hold(null); bedShot(g); sitUp(f); f.emote('shock'); g.sound('sting_comic'); } } });
      f.emote('neutral');
      await talk(g, 'wake:4-5');
      stand(f, [-0.3, 0, -3.6, 0]); s.place([1.6, 0, -2.4]); face(s, f); g.cam.frame(f, 'two', { with: s });
    });
    // Look for a way out while she insists on romance.
    f.follow(s, { gap: 1.8, side: 1.5 });
    await steps(g, [
      { at: 'window', label: 'Check the window', lines: 'moment.1', anim: 'look_around', sound: 'creak', fx: 'dust', toast: 'A very long drop.', r: 2.5 },
    ], { text: 'Find a way out of the tower', todo: [{ label: 'Kick the rubble aside', model: 'wd_rubble', scale: 0.6, anim: 'kick', sound: 'crumble', fx: 'debris', gone: 'smash' }], around: [0, 0, 0.5], range: [1.5, 3.5] });
    await approach(g, s, f, 2.4);
    await film(g, () => g.cam.frame(f, 'two', { with: s }));
    await choose(g, 'She wants a magical, romantic moment.', [
      { text: 'No time for that', line: 'moment.2', me: 'bored dismiss', them: 'annoyed gasp' },
      { text: 'Give a clumsy bow', line: 'moment.2', me: 'sheepish bow', them: 'confused scoff', sound: 'clang' },
    ], { with: f });
    await during(g, 'moment.3', () => haul(g, f, [[1, 0, 0.5], [0.3, 0, 3.5]], { text: 'Drag the princess toward the door! Tap {use}', label: 'Haul', pose: 'walk' }));
    await converse(g, f, 'moment:4-5');
    await g.use('door', 'Open the door', { text: 'Leave the tower', r: 2.5 });
    await swing(g, 'door', 1, 0.5);
  }),

  scene('favour', 'Sir Shrek', [2208, 2243], 'wilds-passage', async g => {
    const s = g.hero('shrek:helmet', 'start'), f = g.add('fiona', [1.2, 24, 60, PI]);
    g.music('romance_comic');
    await during(g, 'favour:1-2', () => haul(g, f, [[0, 24, 52], [0, 20, 42]], { text: 'Hurry the princess down the stairs! Tap {use}', label: 'Hurry', pose: 'walk',
      cam: () => chase(g, s, { side: 1.2, back: -4, up: 1.8, ahead: -1, look: 1.4 }) }));
    await walkTalk(g, ['p2', [0, 16, 24]], 'favour:3-4', { with: [f], text: 'Lead the princess down', side: 1.2, r: 2.5 });
    await approach(g, s, f, 2.2);
    f.hold('handkerchief');
    await chat(g, 'favour.5', { turn: true, after: () => { f.hold(null); s.hold('handkerchief'); s.play('take'); } });
    await choose(g, 'What do you do with her favour?', [
      { text: 'Mop your face with it', me: 'grin wipe_face', them: 'disgust recoil', sound: 'cloth', flag: ['favour', 'mopped'] },
      { text: 'Blow your nose in it', me: 'smug wipe_face', them: 'shock cover_mouth', sound: 'trumpet', fx: 'spit', on: 'me', flag: ['favour', 'blown'] },
    ], { with: f });
    await chat(g, 'wipe.1', { after: () => { s.hold(null); f.hold('handkerchief'); f.play('take'); } });
    await film(g, async () => {
      g.sound('dragon_roar'); g.shake(0.5); g.fx('dust', { pos: P(g, s, 0, 4, 0), scale: 3 }); f.hold(null); f.emote('shock');
      g.music('peril');
      await talk(g, 'alive');
    });
  }),

  scene('run', 'All Wrong', [2243, 2269], 'wilds-passage', async g => {
    const s = g.hero('shrek:helmet', [0, 16, 26, PI]), f = g.add('fiona', [1, 16, 28, PI]);
    g.music('chase', { energy: 0.7 });
    const way = [[0, 16, 26], 'p3', 'p4', 'p5', 'p6', [0, 4, -80]], stop = convoy(g, [...way, 'p7'], [f], { ahead: true, gap: 3 });
    await during(g, 'run', () => g.games.course({ path: way, speed: 8, width: 1.6, every: 13, lows: true, obstacle: 'wd_rubble', pickup: 'wd_coins', text: 'Run! Steer with {move}, jump with {jump}', label: 'Down', cam: { back: 5, up: 3 } }));
    stop();
    await cut(g, 'wilds-keep');
    const s2 = g.hero('shrek:helmet', [-14, 0, 12, PI / 2]), f2 = g.add('fiona', [-16, 0, 12.5, PI / 2]);
    g.music('peril', { energy: 0.6 });
    g.secret('crest', [3, 0, 36], 'A crest from a fallen knight');
    await walkTalk(g, [[-4, 0, 16], [6, 0, 14]], null, { with: [f2], text: 'Find a way out of the keep', walk: false, stops: [{ ...RUIN[1], u: 0.5 }] });
    await approach(g, s2, f2, 2.6);
    await chat(g, 'door', { turn: true, on: { 'door.1': () => { f2.look([0, 3, 45]); } } });
    unface(s2, f2);
    await g.reach('lairDoor', { text: 'Go and find Donkey', r: 3 });
  }),
]);

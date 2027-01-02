import lines from './lines/squatters.js';
import { fixedCam, lens, lensAt, lensOf } from './common.js';
import { G, arrive, beat, chapter, chat, crowd, during, each, errands, film, fixed, frameOn, freeSpot, gag, go, heard, here, idle, lie, mix3, onFace, open, prop, pursue, quip, rel, reveal, scene, sit, stand, swat, swing, talk, walkTalk } from './kit/index.js';

const IN = { kit: 'stroll', cam: { dist: 3.6 } };
const LAMP = { preset: 'side', from: [-2.4, 2.1, -4.1], angle: 65, elevation: 25 };
const mice = g => [[2.75, 0.5], [3.3, 0.4], [3.75, 0.3]].map(([x, z], i) => fixed(g, 'mouse', [x, 1.0, z, -1.57], { id: 'm' + i, h: 0.4 }));
const FOLK = ['pig:straw', 'dwarf', 'bear:papa', 'fairy', 'piper', 'pig:sticks', 'dwarf', 'witch'];
function camp(g) {
  const folk = crowd(g, FOLK, [[-5, 6], [5, 7], [-3, 13], [4, 14], [-9, 12], [9, 10], [-1, 17], [6, 1]].map(([x, z]) => [x, z]), { face: 'door', prefix: 'folk' });
  idle(g, folk); return folk;
}

export default chapter('squatters', lines, 'shrek donkey mouse dwarf snowwhite wolf pinocchio pig:bricks witch bear:baby bear:mama', [
  scene('noise', 'Noises in the Night', [726, 824], 'swamp-hut/guests', async g => {
    const s = sit(g.hero('shrek', 'chair', IN), 'chair', 0.58);
    const M = mice(g); prop(g, 'scraps', 'hp_scraps', [3.3, 1.0, 0.4, 0], [2, 0.4, 1.2]);
    open(g, 'sneaky');
    await film(g, async () => {
      g.sound('squeak'); g.sound('thud');
      lensAt(g, 'chair', [-0.4, 1.4, 4.2], [-0.3, 1.35, 0], 34, { on: s, wide: 3, back: 1.3, push: 0.1, dur: 4, light: LAMP });
      await g.say('noise.1');
      // the voice comes through the window
      lens(g, [2.2, 1.8, 2.0], [4.6, 2.1, 4.4], 34, { light: false, push: 0.08, dur: 2 });
      await g.say('noise.2', { vo: true });
      stand(s, 'chairBy'); s.turn('table', true); frameOn(g, s, 'close', { ang: 0.4, light: 'side' });
      await g.say('search.1');
    });
    await g.games.search({ text: 'Find out who is in your house', spots: {
      shelf: { at: 'hide1', label: 'Check the shelf', do: () => { g.sound('clang'); g.toast('Just your good crockery. Rattling.'); } },
      chest: { at: 'hide2', label: 'Check the chest', do: () => { g.sound('creak'); g.toast('Empty. Suspiciously empty.'); } },
      table: { at: 'tableBy', label: 'Check the table', right: true },
    } });
    // down at mouse height on the tabletop
    await film(g, async () => {
      s.place([1.3, 0, 1.6], 2.2); M[0].turn(0.9, true); M[1].turn(-0.9, true); M[2].turn(-0.3, true);
      lens(g, [2.9, 1.4, 2.1], [3.1, 1.22, 0.4], 32, { on: [M[0], M[1]], hold: false, wide: 1.4, push: 0.12, dur: 5, light: { preset: 'three', ev: -0.4 } });
      await g.say('mice.1');
      await talk(g, 'mice:2-', { cams: {
        'mice.2': onFace('medium', { abs: -0.3, fixed: true, zoom: 1.25, top: 0.36, light: { preset: 'three', ev: -0.4 } }),
        'mice.3': () => { M[2].pose('lie'); lens(g, [3.5, 1.8, 1.5], [3.75, 1.1, 0.25], 36, { on: M[2], hold: false, light: { preset: 'soft', ev: -0.4 } }); },
      } });
      M[2].pose(null);
    });
    await here(g, () => during(g, 'grab:1-4', () => swat(g, { targets: M, need: 5, move: (t, b, i) => [b[0] + Math.sin(t * 1.5 + i * 2) * 0.4, b[1], b[2] + Math.cos(t * 1.2 + i) * 0.25],
      text: 'Keep grabbing the mice with {hit}', button: 'Grab', hitSound: 'squeak', radius: 0.2, botEvery: 1.6, fxScale: 0.3,
      onHit: (g, i) => { M[i].play('startle'); const h = s.nearHand(M[i].pos); s.touch(h, M[i], 'back'); g.after(0.5, () => s.touch(h, null)); } })),
    { before: async () => { await go(g, s, [3.0, 0, -0.8], { max: 2, direct: true }); s.turn([3.1, 0, 0.4], true); }, cam: lensOf(g, [2.8, 2.1, 2.8], [3.2, 1.4, 0.2], 40, { wide: 2.4, back: 1.3, subject: [s, ...M], light: 'three' }) });
    s.touch('both', null);
    each(M, m => { m.speed = 0; m.turn(s); });
    await chat(g, 'grab.5', { cams: { 'grab.5': onFace('bust', { ang: 0.35, lift: -0.4, zoom: 1.1, light: { preset: 'hard', ev: -0.3 } }) } });
  }),

  scene('guests', 'Uninvited Guests', [824, 847], 'swamp-hut/guests', async g => {
    const s = g.hero('shrek', [-0.6, 0, 1.4, 1.8], IN);
    prop(g, 'coffin', 'hp_coffin', [3.4, 1.0, 0.4, -1.57], [1, 0.9, 2.4]);
    lie(fixed(g, 'snowwhite', [3.35, 1.0, 0.4, -1.57]), null, 0.3, 'sleep');
    const dw = crowd(g, 'dwarf', [[2.5, 1.6, 3.14], [4.4, 1.6, 3.14], [2.4, -0.8, 0], [4.4, -0.8, 0], [5.2, 0.4, -1.57]].map(([x, z, y]) => [x, 0, z, y]), { ids: ['dw0'], prefix: 'dw' });
    const wolf = sit(g.add('wolf', 'bed'), rel(g, 'bed', 0, -0.75), 0.62);
    g.music('whimsy'); g.sound('thud'); g.shake(0.3);
    await g.reach([0.9, 0, 0.9], { text: 'See what landed on your table', r: 1.2 });
    await film(g, async () => {
      s.place([1.5, 0, -0.9]); s.turn([3.4, 0, 0.6], true); each(dw, a => a.turn(s, true));
      await talk(g, 'dwarves', { cams: {
        // Shrek in the foreground, the coffin and its bearers beyond
        'dwarves.1': fixedCam([0.9, 1.9, 3.6], [2.9, 1.15, 0.0], 42, { on: s, subject: [s, dw[0]], wide: 4, back: 1.2, push: 0.06, dur: 4, light: 'three' }),
        'dwarves.2': () => { dw[0].place([1.7, 0, 1.3]); dw[0].turn(s, true); s.turn(dw[0], true); frameOn(g, dw[0], 'medium', { toward: s, ang: 0.55, lift: 0.5, zoom: 1.2, fixed: true }); },
        'dwarves.3': onFace('close', { ang: 0.3, light: 'side' }),
      } });
    });
    await g.use('bedBy', 'Look in your bed', { text: 'Who is in your bed?' });
    await film(g, async () => {
      s.place(rel(g, 'bed', -0.9, 2.6, 'back')); s.turn(wolf, true);
      lensAt(g, 'bed', [-0.3, 2.0, 4.4], [0, 1.2, -0.4], 38, { on: [wolf], subject: [wolf, s], wide: 3, light: 'soft' });
      await beat(g, 0.9);
      frameOn(g, wolf, 'close', { ang: 0.3, lift: 0.2, zoom: 1.1, fixed: true, light: { preset: 'three', ev: -0.3 } });
      await g.say('wolf.1'); await beat(g, 0.4);
    });
    const bed = [...wolf.pos];
    await during(g, 'drag', async () => {
      await here(g, async () => {
        wolf.pose('lie'); s.touch('both', wolf, 'hand');
        await g.games.tug({ text: 'Haul the wolf out of bed! Tap {use}', label: 'Heave', button: 'Haul', pull: 0.2, onUpdate: st => { wolf.pos = mix3(bed, G(g, rel(g, 'bed', 0, 1.6)), st.p * 0.8); } });
        s.touch('both', null);
      }, { before: async () => { await go(g, s, rel(g, 'bed', -0.8, 1.9), { max: 1.5, direct: true }); s.turn(wolf, true); }, pose: 'pull',
        cam: () => lensAt(g, 'bed', [1.0, 2.6, 5.0], [0, 1.2, 1.0], 40, { on: [s, wolf], wide: 3.4, blend: 0.4 }) });
      stand(wolf, rel(g, 'bed', 0.3, 1.9)); wolf.follow(s, { gap: 1 });
      await g.use('doorOut', 'Throw the wolf out', { text: 'Drag the wolf outside' });
    }, { parts: 1.5 });
    await swing(g, 'door', 1, 0.3, 'door_burst');
  }),

  scene('overrun', 'Overrun', [847, 903], 'swamp-home/camp', async g => {
    const s = g.hero('shrek', 'door'), folk = camp(g);
    const dw = g.add('dwarf', [1.5, -2.5, ], { id: 'dw1' }); dw.turn(s, true);
    g.prop('door').set({ state: 1 }); g.music('whimsy', { energy: 0.8 });
    await film(g, async () => {
      g.cam.frame(s, 'close'); await g.say('overrun.1');
      await reveal(g, [3, 3, -8], [6, 9, -4], [0, 0, 12], 2.5);
      g.cam.frame(s, 'low'); g.shake(0.5); g.music('none'); await g.say('overrun.2');
      g.cue('crowd', { mood: 'idle' }); await talk(g, 'overrun.3');
    });
    g.music('whimsy');
    const how = [['Shove the pig along', 'shove', 'squeak'], ['Boot the dwarf off', 'kick', 'bonk'], ['Growl at the bear', 'taunt', 'growl'], ['Swat the fairy away', 'swat', 'twinkle']];
    await errands(g, 'shoo', folk.slice(0, 4).map((a, i) => ({ at: a, label: how[i][0], anim: how[i][1], sound: how[i][2], fx: 'dust', r: 2.6, do: () => { a.emote('fear'); a.run(G(g, a, (i % 2 ? 1 : -1) * 8, 10)); } })), { text: 'Shoo the squatters off your lawn', label: 'Shooed', walk: false });
    const d = arrive(g, 'donkey', freeSpot(g, s, 3, 0.7), { from: [8, 26], run: true }), pin = arrive(g, 'pinocchio', freeSpot(g, s, 3, -0.7), { from: [-8, 26], run: true }), pig = arrive(g, 'pig:bricks', freeSpot(g, s, 3.4, 0), { from: [0, 27], run: true, add: { id: 'pig0' } });
    await g.reach(d, { text: 'See who is running over', r: 3.5 });
    await g.until(() => ![d, pin, pig].some(a => a.goal), 4);
    await chat(g, 'blame:1-2', { turn: true });
    await g.use(pig, 'Ask the pig who sent them', { text: 'Find out who sent them', r: 3 });
    quip(g, 'blame.3'); await heard(g);
    await pursue(g, pig, [freeSpot(g, pig, 5, 1.5), freeSpot(g, pig, 5, -1.5)], 'blame.4', { text: 'Follow the pig', speed: 2, rest: 1 });
  }),

  scene('guide', 'Choosing a Guide', [903, 985], 'swamp-home/camp', async g => {
    const s = g.hero('shrek', 'yard'); camp(g);
    const d = g.add('donkey', [3, 6]), pin = g.add('pinocchio', [-2.5, 7]), witch = g.add('witch', [-6, 14]), baby = g.add('bear:baby', [7, 13], { id: 'baby' }), mama = g.add('bear:mama', [-8, 0], { id: 'mama' });
    each([d, pin, witch, baby], a => a.turn(s, true));
    g.music('whimsy');
    g.secret('slipper', 'secret1', 'A lost glass slipper');
    gag(g, witch, 'Ask the witch', 'camp.1');
    gag(g, baby, 'Help the little bear', async () => { await g.say('camp.2'); baby.follow(s, { gap: 1.5 }); await g.until(() => s.distTo(mama) < 4); baby.follow(null); baby.run(rel(g, mama, 1, 0.5)); mama.play('cheer'); g.sound('sting_win'); g.score(150); g.toast('Reunited! Mama bear is grateful.'); });
    await chat(g, 'guide.1');
    d.follow(s, { gap: 2.5, side: 1.5 });
    await during(g, 'guide:2-', () => g.games.search({ text: 'Pick a guide. Anyone but Donkey.', spots: {
      bear: { at: mama, label: 'Ask Mama Bear', do: () => { mama.play('shrug'); g.toast('She has lost her little one and is staying put.'); } },
      piper: { at: [8, 8], label: 'Ask around the campfire', do: () => { s.play('look_around'); g.toast('Nobody here has a map.'); } },
      pin2: { at: [-1, 15], label: 'Call for volunteers', right: true, do: () => s.play('beckon') },
    } }), { on: { 'guide.2': () => d.play('hop'), 'guide.4': () => d.play('rear') } });
    d.follow(null);
    await g.games.search({ text: 'Pick a guide', spots: {
      pin: { at: pin, label: 'Ask Pinocchio', do: async () => { await chat(g, 'wrong', { turn: true, on: { 'wrong.1+': async () => { g.sound('nose_grow'); await g.tween(0.8, u => pin.fx('nose', u)); } } }); } },
      witch: { at: witch, label: 'Ask the witch', do: () => { witch.play('shake_head'); g.toast('She only flies solo.'); } },
      donkey: { at: d, label: 'Pick Donkey', right: true },
    } });
    await chat(g, 'speech:1-2', { turn: true });
    await walkTalk(g, [[4, 12], [0, 20]], 'speech:3-4', { with: [d], lead: false, text: 'March through the camp', on: { 'speech.3+': () => { g.sound('cheer'); g.cue('crowd', { mood: 'cheer' }); } } });
    g.music('travel');
    await walkTalk(g, ['gate', 'rise', 'far'], ['speech.5', 'road'], { with: [d], text: 'Set off for DuLoc', on: { 'speech.5': () => d.play('rear') } });
  }),
]);

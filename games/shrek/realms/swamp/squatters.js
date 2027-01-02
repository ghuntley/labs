import lines from './lines/squatters.js';
import { G, P, banter, beat, camOn, chapter, chat, crowd, each, film, finish, fixed, gag, heard, here, idle, lie, open, prop, quip, rel, reveal, scene, sit, stand, swing, talk, walkTalk } from './kit/index.js';

const IN = { kit: 'stroll', cam: { dist: 3.6 } };
const mice = g => [0, 1, 2].map(i => fixed(g, 'mouse', [2.8 + i * 0.6, 1.0, 0.3 + (i % 2) * 0.3, -1.57], { id: 'm' + i, h: 0.4 }));
const FOLK = ['pig:straw', 'dwarf', 'bear:papa', 'fairy', 'piper', 'pig:sticks', 'dwarf', 'witch'];
function camp(g) {
  const folk = crowd(g, FOLK, [[-5, 6], [5, 7], [-3, 13], [4, 14], [-9, 12], [9, 10], [-1, 17], [6, 1]].map(([x, z]) => [x, z]), { face: 'door', prefix: 'folk' });
  idle(g, folk); return folk;
}

export default chapter('squatters', lines, 'shrek donkey mouse dwarf snowwhite wolf pinocchio pig:bricks witch bear:baby bear:mama', [
  scene('noise', 'Noises in the Night', [726, 765], 'swamp-hut/guests', async g => {
    const s = sit(g.hero('shrek', 'chair', IN), 'chair', 0.58);
    const M = mice(g);
    open(g, 'sneaky');
    await film(g, async () => {
      g.sound('squeak'); g.sound('thud'); camOn(g, s, { d: 3.5, up: 1.5, look: 1.3 });
      await g.say('noise.1'); await g.say('noise.2', { vo: true });
      stand(s, 'chairBy'); await g.say('search.1');
    });
    await g.games.search({ text: 'Find out who is in your house', spots: {
      shelf: { at: 'hide1', label: 'Check the shelf', do: () => { g.sound('clang'); g.toast('Just your good crockery. Rattling.'); } },
      chest: { at: 'hide2', label: 'Check the chest', do: () => { g.sound('creak'); g.toast('Empty. Suspiciously empty.'); } },
      table: { at: 'tableBy', label: 'Check the table', right: true },
    } });
    const close = { from: [1.2, 1.7, 1.6], at: [3.3, 1.2, 0.4], fov: 40 };
    await chat(g, 'mice', { cam: false, before: () => g.cam.shot(close), on: { 'mice.3': () => lie(M[2], null, 0) } });
    await here(g, async () => {
      await g.games.aim({ targets: M.map((m, i) => ({ at: P(g, m, 0, 0.2, 0), move: (t, b, i) => [b[0] + Math.sin(t * 1.5 + i * 2) * 0.5, b[1], b[2] + Math.cos(t * 1.2 + i) * 0.3] })),
        onUpdate: st => st.targets.forEach((t, i) => { if (!t.hit) M[i].pos = [t.pos[0], 1.0, t.pos[2]]; }),
        text: 'Catch the mice with {hit}', button: 'Grab', label: 'Mice', projectile: null, anim: 'grab', fx: 'poof', hitSound: 'squeak', radius: 0.2, onHit: (g, i) => { M[i].play('startle'); } });
    }, { cam: { from: [0.8, 2.4, 2.2], at: [3.3, 1.1, 0.4], fov: 45 }, face: 'table' });
    stand(M[2]); M[2].mode = 'fixed';
    await chat(g, 'grab', { on: { 'grab.2': () => g.cam.frame(M[2], 'close') } });
  }),

  scene('guests', 'Uninvited Guests', [765, 815], 'swamp-hut/guests', async g => {
    const s = g.hero('shrek', 'center', IN);
    prop(g, 'coffin', 'sw_coffin', [3.4, 1.0, 0.4, 1.57], [1, 0.9, 2.4]);
    lie(fixed(g, 'snowwhite', [3.4, 1.3, 0.4, 1.57]), null, 0, 'sleep');
    const dw = crowd(g, 'dwarf', [[2.6, -0.9, 0], [4.2, -0.9, 0], [2.6, 1.7, 3.14], [4.2, 1.7, 3.14]].map(([x, z, y]) => [x, 0, z, y]), { ids: ['dw0'], prefix: 'dw' });
    const wolf = lie(g.add('wolf', 'bed'), 'bed', 0.7);
    g.music('whimsy'); g.sound('thud');
    await g.reach('tableBy', 'See what landed on your table');
    await chat(g, 'dwarves', { turn: true });
    await g.use('bedBy', 'Look in your bed', { text: 'Who is in your bed?' });
    await film(g, async () => { g.cam.frame(wolf, 'close'); await beat(g, 0.6); await g.say('wolf.1'); await beat(g, 0.5); });
    await here(g, () => g.games.tug({ text: 'Haul the wolf out of bed! Tap {use}', label: 'Heave', button: 'Haul' }), { face: wolf, pose: 'pull' });
    stand(wolf, G(g, 'bedBy', -0.5, 1)); wolf.follow(s, { gap: 1 });
    const b = banter(g, 'drag');
    await g.use('doorOut', 'Throw the wolf out', { text: 'Drag the wolf outside' });
    await finish(g, b); await swing(g, 'door', 1, 0.3, 'door_burst');
  }),

  scene('overrun', 'Overrun', [815, 880], 'swamp-home/camp', async g => {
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
    quip(g, 'shoo.1');
    const items = {};
    folk.slice(0, 4).forEach((a, i) => { items['f' + i] = { at: a, label: 'Shoo away', r: 3, do: async () => { s.play('dismiss'); g.sound('whoosh'); a.emote('fear'); a.run(G(g, a, (i % 2 ? 1 : -1) * 6, 8)); } }; });
    await g.tasks(items, { text: 'Shoo the squatters off your lawn', label: 'Shooed' });
    await heard(g);
    const d = g.add('donkey', rel(g, s, 2, 3)), pin = g.add('pinocchio', rel(g, s, -1.5, 2.5)), pig = g.add('pig:bricks', rel(g, s, 0, 3.2), { id: 'pig0' });
    each([d, pin, pig], a => a.turn(s, true));
    await chat(g, 'blame', { turn: true });
  }),

  scene('guide', 'Choosing a Guide', [880, 985], 'swamp-home/camp', async g => {
    const s = g.hero('shrek', 'yard'); camp(g);
    const d = g.add('donkey', [3, 6]), pin = g.add('pinocchio', [-2.5, 7]), witch = g.add('witch', [-6, 14]), baby = g.add('bear:baby', [7, 13], { id: 'baby' }), mama = g.add('bear:mama', [-8, 0], { id: 'mama' });
    each([d, pin, witch, baby], a => a.turn(s, true));
    g.music('whimsy');
    g.secret('slipper', 'secret1', 'A lost glass slipper');
    gag(g, witch, 'Ask the witch', 'camp.1');
    gag(g, baby, 'Help the little bear', async () => { await g.say('camp.2'); baby.follow(s, { gap: 1.5 }); await g.until(() => s.distTo(mama) < 4); baby.follow(null); baby.run(rel(g, mama, 1, 0.5)); mama.play('cheer'); g.sound('sting_win'); g.score(150); g.toast('Reunited! Mama bear is grateful.'); });
    await g.use(G(g, 'yard', 0, 2), 'Address the crowd', { text: 'Find someone who knows the way' });
    await chat(g, 'guide', { on: { 'guide.2': () => d.play('hop'), 'guide.4': () => d.play('rear') } });
    await g.games.search({ text: 'Pick a guide', spots: {
      pin: { at: pin, label: 'Ask Pinocchio', do: async () => { await chat(g, 'wrong', { turn: true, on: { 'wrong.1+': async () => { g.sound('nose_grow'); await g.tween(0.8, u => pin.fx('nose', u)); } } }); } },
      witch: { at: witch, label: 'Ask the witch', do: () => { witch.play('shake_head'); g.toast('She only flies solo.'); } },
      donkey: { at: d, label: 'Pick Donkey', right: true },
    } });
    await chat(g, 'speech', { turn: true, on: { 'speech.3+': () => { g.sound('cheer'); g.cue('crowd', { mood: 'cheer' }); }, 'speech.5': () => d.play('rear') } });
    g.music('travel');
    await walkTalk(g, ['gate', 'rise'], 'road', { with: [d], text: 'Set off for DuLoc' });
  }),
]);

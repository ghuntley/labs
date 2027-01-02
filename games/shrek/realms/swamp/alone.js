import lines from './lines/alone.js';
import { lens } from './common.js';
import { G, P, act, beat, chapter, chores, cut, during, film, fixed, frameOn, hold, open, scene, scrub, sit, stepTo, talk, timing, walkTalk, wipe } from './kit/index.js';

export default chapter('alone', lines, 'shrek fiona:bride mirror donkey dragon guard', [
  scene('home', 'Empty Swamp', [4181, 4210], 'swamp-home/empty', async g => {
    const s = g.hero('shrek', 'gate', { kit: 'stroll' }); s.pose('trudge'); s.hold('deed');
    open(g, 'sorrow'); g.grade({ desat: 0.35 });
    await film(g, async () => { s.walk([0, 22]); await g.cam.shot({ from: [6, 3, 16], at: s, fov: 45, dur: 3 }); await g.say('home.1'); });
    g.secret('petal', 'secret1', 'A single sunflower petal');
    await g.games.collect({ items: [[-5, 14], [5, 11], [-3, 4], [6, 0]], model: 'sw_junk', size: [0.6, 0.8, 0.6], use: 'Clear away', text: 'Clear away what the squatters left', label: 'Cleared', sound: 'thud' });
    await g.use('door', 'Go inside', { text: 'Go inside' });
  }),

  scene('fitting', 'The Fitting', [4210, 4240], 'duloc-palace/day', async g => {
    const f = g.hero('fiona:bride', 'start', { kit: 'stroll' }), m = fixed(g, 'mirror', 'glass');
    g.add('guard', 'guard', { pose: 'guard_pose' });
    g.music('sorrow'); g.grade({ desat: 0.3 });
    await g.use('fit', 'Look in the mirror', { text: 'See yourself in the wedding gown' });
    await stepTo(g, 'fit'); await film(g, async () => { await talk(g, 'fitting'); f.emote('sad'); await beat(g, 1); });
    await act(g, 'cakeBy', 'Place the cake toppers', () => timing(g, 'Set the topper straight'), { text: 'Finish the wedding cake', face: 'cake' });
    await g.reach('window', 'Look out of the window');
    await film(g, () => g.cam.frame(f, 'close', { angle: 0.9, push: 0.15, dur: 2.5 }));
  }),

  scene('tidy', 'Peace and Quiet', [4240, 4276], 'swamp-hut/alone', async g => {
    const s = g.hero('shrek', 'start', { kit: 'stroll', cam: { dist: 3.6 } });
    g.music('sorrow'); g.grade({ desat: 0.4 });
    await chores(g, 'Put your house back in order', {
      floor: ['center', 'Sweep the floor', () => { s.hold('broom'); return wipe(g, s.at(0, 0, 1.3), { text: 'Sweep with {move}', label: 'Swept', button: 'Sweep' }).then(() => s.hold(null)); }, { pose: 'work', on: [0, 0.2, 0] }],
      fire: ['hearth', 'Burn the sunflower', async () => { s.hold('sunflower'); await hold(g, 'Toss it in the fire', { hold: 1 }); s.hold(null); s.play('toss'); g.fx('embers_burst', { pos: [0.6, 0.6, -5.5] }); g.sound('ignite'); }, { stand: 'hearth' }],
      bed: ['bedBy', 'Straighten the bed', () => scrub(g, { text: 'Smooth the covers with {move}', label: 'Neat', button: 'Smooth', strokes: 8, sound: 'cloth', world: true, reach: [-3.6, 0.9, 1.8] })],
    }, { label: 'Tidied' });
    await during(g, 'tidy', () => g.reach('chairBy', { text: 'Head for your chair', r: 1.5 }));
  }),

  scene('stream', 'By the Stream', [4276, 4296], 'swamp-cliff', async g => {
    const d = g.hero('donkey', 't1', { kit: 'stroll' }); d.fx('droop', 1); d.emote('sad');
    g.light('overcast'); g.music('sorrow'); g.grade({ desat: 0.35 });
    await walkTalk(g, ['t2'], 'stream.1', { text: 'Wander alone' });
    await g.reach([12, 50], { text: 'Stop by the water', r: 3 });
    const dr = g.add('dragon', [30, 44], { mode: 'fixed', h: 6, visible: false }); dr.place(G(g, [30, 44])); dr.turn(d, true);
    await film(g, async () => {
      dr.show(true); g.sound('wings'); g.sound('dragon_whimper'); d.turn(dr);
      g.cam.shot({ from: P(g, d, -6, 3, 8), at: P(g, dr, 0, 3, 0), fov: 50 });
      await g.say('stream.2'); d.fx('droop', 0);
      await talk(g, 'stream.3'); dr.play('nuzzle'); g.sound('dragon_purr'); await beat(g, 1.5);
    });
  }),

  scene('dinner', 'Supper for One', [4296, 4309], 'swamp-hut/alone', async g => {
    const s = g.hero('shrek', 'tableBy', { kit: 'stroll', cam: { dist: 3.6 } });
    g.music('sorrow'); g.grade({ desat: 0.15 });
    await g.use('tableBy', 'Sit down to supper', { text: 'Eat your supper alone' });
    await film(g, async () => {
      // side on, small in a wide and empty room
      sit(s, 'seat', 0.58, 'sit_table'); s.emote('sad');
      lens(g, [-1.4, 1.3, -0.2], [3.4, 1.25, -0.1], 36, { on: s, hold: false, wide: 4.5, back: 1.2, push: -0.08, dur: 6, blur: 0.2, light: { preset: 'side', side: 'right', angle: 60, elevation: 45, ev: -0.3 } });
      await beat(g, 0.6); await g.say('dinner.1'); await beat(g, 1.2);
    });
    await cut(g, 'duloc-palace/day');
    const f = g.hero('fiona:bride', 'dine', { control: 'none' }); sit(f, 'dine', 0.5, 'sit_table');
    g.grade({ desat: 0.4 }); g.cam.shot({ from: [3.5, 3, -4], at: [3.5, 1.2, 9], fov: 40 });
    await g.use(null, 'Pick at your supper');
    await film(g, async () => { frameOn(g, f, 'medium', { ang: 0.5, push: 0.05, dur: 4 }); await g.say('dinner.2'); await g.fadeOut(1); });
  }),
], { sets: ['duloc-palace'] });

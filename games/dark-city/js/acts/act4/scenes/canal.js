import { glimpse, inspect } from '../../../story/kit.js';
import { restage, cmds, say, cam, sfx, fx, city, clue, shake, fadeIn, look, shot, free } from '../stage.js';

// The boat glides on a little while they talk.
const afloat = (group, limit, cover) => [g => { g.things.boat.drift = limit; }, { say: group, on: Object.fromEntries(Object.entries(cover).map(([i, c]) => [i, [].concat(c).map(x => (typeof x === 'string' ? cam(x) : x))])) }, g => { g.things.boat.drift = 0; g.things.boat.speed = 0; }];
const eyes = (a, b) => look(a, b);
const stop = (id, x, z, label, time) => ({ 0: { at: id, drive: id, label, time,
  begin: [sfx('groan'), sfx('switchThrow'), cam(shot([x + 4.5, 2.2, z + 20], [x, 4.5, z], { to: [x + 3.5, 3, z + 17], dur: 8, fov: 55, ap: 0.1 }))],
  then: [sfx('waterRush'), sfx('settle'), fx('splash', [x - 3, 0, z], 4), fx('splash', [x + 3, 0, z], 4), shake(0.4), free] } });

export default {
  'canal/canal': s => restage(s, {
    set: { init: [...s.init, eyes('me', 'schreber'), eyes('schreber', 'me')] },
    beats: {
      0: cmds({ fade: 1, dur: 0 }, sfx('slosh', null, 0.5), say('dark:1', { cam: 'over' }), cam('over'), fadeIn(3.5), say('dark:2', { cam: 'over' })),
      2: cmds(glimpse(['slideFamily', 'couple', 'knife'], 'killer:1-2', { each: 2.2 }), afloat('killer:3-4', -38, { 1: 'doc', 2: 'pair' }),
        clue('The experiment', 'A killer\'s past was chosen for you at random. They wanted to learn whether a person is more than their memories.')),
      4: cmds(cam(shot([11, 1.2, -84], [8, 5, -106], { to: [10, 1.6, -87], dur: 5, fov: 55 })), sfx('rumble'), 'gate:1', cam('john'), 'gate:2',
        clue('A dying race', 'The Strangers share one mind. They are nearly extinct and hope the human soul will save them.')),
      5: b => ({ ...b, stops: stop('gate1', 8, -106, 'Sink the barrier', 4.5) }),
      7: cmds(city(['far0', 'far1', 'far2', 'far3'], (b, i) => ({ h: 95 + i * 15, twist: i % 2 ? 1 : -1 }), 9, { bg: true, stagger: 0.6 }),
        afloat('me:3-4', -136, { 1: [cam({ pos: [1.5, 1.2, -6], at: [0, 22, 120], rel: 'boat', to: [1, 2.5, -4], at2: [0, 34, 120], dur: 9, fov: 55, ap: 0 })], 2: 'doc2' }),
        clue('Eternal night', 'Machines beneath the city magnify their will. They keep out the sun because light is poison to them.')),
      9: cmds(afloat('you:4-5', -186, { 1: 'doc', 2: [cam({ pos: [-0.55, 1.18, 0.3], at: [0, 1.12, 1.1], rel: 'boat', to: [-0.47, 1.18, 0.42], dur: 6, fov: 36, ap: 0.8 })] })),
      10: b => ({ ...b, stops: stop('gate2', -6, -206, 'Force the barrier down', 4.5) }),
      11: cmds(afloat('past:1', -198, { 1: 'john' }), inspect('a4guide2', 'past:2'), afloat('past:3', -199, { 1: 'doc2' }), inspect('a4guide1', 'past:4'),
        clue('Your own drawings', 'You were never a child here. Your gift filled those pages.')),
      13: cmds(cam({ pos: [3, 6, -6], at: [0, 1, 8], rel: 'boat', to: [2, 16, -14], at2: [0, 0, 14], dur: 6, fov: 55 }), 5),
    },
  }),
};

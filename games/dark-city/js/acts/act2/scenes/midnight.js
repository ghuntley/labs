import { cut, run, then, say, over, walk, move, place, face, look, pose, act, show, hide, set, ease, city, sfx, fx, music, amb, all, seq, side, shake, flash, sleep, ride, debris, post, clue, strain } from '../../../core/dsl.js';
import { on, ots, two, shot, push, orbit, cuts, cam, talk, direct, beats, items, later, turn, live } from '../lib/stage.js';
import { hid, board } from '../../../story/kit.js';

const bg = (id, to, dur, o = {}) => city(id, to, dur, { bg: true, sfx: null, ...o });
const LESSER = Array.from({ length: 9 }, (_, i) => 'm' + i);
const riders = [['d1', 'man2', 'cabA', [0.4, 0.11, 0.1]], ['d2', 'cop2', 'carB', [0.4, 0.12, 0.1]], ['d3', 'woman3', 'bus', [0.6, 0.62, 1.8]], ['d5', 'father', 'bus', [0.6, 0.62, 3.8]]];

export default {
  'midnight/supper': sc => ({
    ...sc, opts: { poor: true },
    cast: Object.fromEntries(Object.entries(sc.cast).map(([k, [m, at, o]]) => [k, [m, at, { ...o, pose: k === 'jeremy' || k === 'sylvia' ? 'sit' : 'sitTable' }]])),
    beats: [
      { ...sc.beats[0], points: [{ ...sc.beats[0].points[0], cam: 'main', cmds: [
        cam(shot([0, 1.4, 3.15], [0, 1.15, -1], { to: [0, 1.35, 2.6], dur: 6, fov: 46, ap: 0.2 })), 1.6,
        talk('goodwins', {
          1: [shot([1.6, 1.35, 0.95], [-1.0, 1.15, 0], { to: [1.45, 1.33, 0.88], dur: 6, fov: 30, ap: 0.7 }), act('jeremy', 'shake')],
          2: [shot([-1.6, 1.35, 0.95], [1.0, 1.1, 0], { to: [-1.45, 1.33, 0.88], dur: 5, fov: 30, ap: 0.7 }), act('sylvia', 'shrug')],
          3: [shot([0.55, 1.25, 1.25], [-1.0, 1.15, 0], { to: [0.4, 1.25, 1.12], dur: 5, fov: 34, ap: 0.7 }), act('jeremy', 'nod')],
          4: [shot([0, 1.35, 2.9], [0, 1.15, -1], { fov: 46, ap: 0.2 }), act('sylvia', 'sigh')],
        })] }] },
      cut(cam(shot([0.25, 1.95, -1.5], [0, 2.05, -2.45], { to: [0.12, 2.0, -1.85], dur: 3, fov: 32, ap: 0.6 })), sfx('clockTick'), 0.7, sfx('clockChime'), 1.6,
        cam(shot([0, 1.35, 2.9], [0, 1.15, -1], { to: [0, 1.4, 3.15], dur: 4, fov: 46, ap: 0.2 })), 0.5,
        sfx('clockStop'), sleep('*'), { freeze: true }, amb('frozen'), music('silence'), 2.6),
    ],
  }),

  'midnight/city': sc => {
    const B = sc.beats;
    const out = beats(sc, {
      0: cut(
        cam(shot([-4, 2.5, -24], [-6, 8, -8], { to: [-2, 3, -22], at2: [6, 8, -8], dur: 4, fov: 58, ap: 0 })), sfx('trainPass', [0, 8, -8], 0.7),
        walk('w4', [1.2, 0, -30], { speed: 1.1 }), walk('w1', [8.6, 0.14, -30], { speed: 1.1 }), walk('w2', [-8.6, 0.14, -31], { speed: 1 }),
        3, talk('street', { 1: [on('man', 'ms', { a: -0.6, d: 3, up: -0.2 }), act('man', 'wave')] }),
        sfx('horn', 'cabA'),
        // every clock in the window comes up to twelve
        cam(shot([-8.0, 1.7, -45.2], [-10.8, 1.6, -46.8], { to: [-8.8, 1.7, -46.4], at2: [-10.8, 1.7, -47.4], dur: 4, fov: 45, ap: 0.5 })),
        sfx('clockTick'), 0.8, sfx('clockChime'), 2.2, sfx('clockStop'),
        { freeze: true }, sleep(['man', 'w1', 'w2', 'w3', 'w4', 'smoker', ...riders.map(r => r[0])]), amb('frozen'), music('silence'),
        cam('freeze'), 3.2,
        cam(shot([2.6, 2.0, -49.5], [4.6, 1.8, -52.5], { to: [2.6, 2.0, -52], at2: [4.6, 1.8, -54.5], dur: 4, fov: 45, ap: 0.4 })), 2.6,
        talk('stop', { 1: [act('me', 'lookAround'), on('me', 'mcu', { a: 0.5, up: -0.1, push: 0.12 })] }),
      ),
      1: b => items(b, {
        0: it => ({ ...it, cmds: [act('me', 'push'), talk('wake1', { 1: two('me', 'man', { a: 1.3, d: 3.4, up: 0.1 }) })] }),
        1: it => ({ ...it, cmds: [act('me', 'push'), talk('wake2', { 1: two('me', 'w4', { a: -1.2, d: 3.2, up: -0.3, roll: 0.06 }) })] }),
        2: it => ({ ...it, cmds: [cam(shot([0.2, 1.5, -34.2], [2.3, 1.2, -36.1], { to: [0.5, 1.45, -34.6], dur: 3, fov: 40, ap: 0.5 })), act('me', 'knock'), sfx('knock'), 1.8, ...it.cmds.slice(1)] }),
      }),
      3: cut(place('me', 'cross'), talk('wake3', { 1: [act('me', 'lookAround'), shot([1.5, 1.0, -3.5], [0, 1.6, -8], { to: [2.5, 5, 6], at2: [0, 2.5, -8], dur: 6, fov: 58, ap: 0 })] }), 2.5),
      4: cut(
        music('silence'), 0.8, sfx('riser', null, 0.7),
        talk('commence', { 1: [post({ desat: 0.3 }, 1), shot([0, 2, -1], [0, 24, 60], { to: [0, 38, 4], at2: [0, 30, 90], dur: 6, fov: 60, ap: 0 })] }),
        post({ desat: 0 }, 1.5), music('tuning'), { chaos: 1, churn: 0 }, set('works', 1, 0), shake(0.7), sfx('machineStart'), sfx('rumble'),
        // the whole skyline heaves at once
        bg(['mon0', 'mon1', 'mon2', 'mon3', 'mon4', 'mon5', 'mon6', 'mon7'], (b, i) => ({ h: 110 + (i % 4) * 15, twist: [1.8, -1.2, 2.4, 0, 1.5, -2, 0.8, 0][i] }), 10, { stagger: 0.4 }),
        bg('twister', { h: 78, twist: 2.4 }, 11), bg('grower', { h: 51, style2: 'deco', morph: 1 }, 10), bg('hotel', { h: 48, style2: 'gothic', morph: 1 }, 10), bg('sinker', { h: 6 }, 8), bg('barber', { h: 27.2 }, 9),
        cam(shot([60, 60, -50], [0, 40, 70], { to: [20, 95, -70], at2: [0, 50, 90], dur: 6, fov: 60, ap: 0 })), 4.5,
        // from the gutter: the tower screws itself into the sky
        cam(shot([4, 1.5, 0], [-18, 22, 36], { to: [5, 2, 6], at2: [-18, 50, 36], dur: 5, fov: 70, ap: 0, roll: 0.1, roll2: 0.03 })), sfx('rise'), fx('riseDust', [-10, 0, 34], 6), debris([-10, 14, 34], 'stone', 14, 0.4), 3.8,
        cam(shot([-7, 1.5, -44], [16, 18, -25], { to: [-6, 3, -40], at2: [16, 38, -25], dur: 4, fov: 65, ap: 0, roll: -0.08 })), sfx('grind'), fx('dust', [10, 1, -24], 6), 3,
        talk('rise', { 1: [place('me', [0, 0, 2, 0]), strain('me', 0.3), on('me', 'mcu', { abs: 0.5, up: -0.55, d: 1.8, fov: 45, roll: 0.08, push: 0.15 })] }), strain('me', 0),
      ),
      5: b => ({ ...b, pre: [bg('gateA', { x: -13, lean: 0.06 }, 12), bg('gateB', { x: 13, lean: 0.06 }, 12), sfx('groan')] }),
      6: cut(shake(0.5), place('me', [0, 0, 10, 0]), bg('gateA', { x: -11.5, lean: 0.1 }, 5), bg('gateB', { x: 11.5, lean: 0.1 }, 5), sfx('grind'),
        debris([-3.5, 12, 10], 'brick', 12, 0.3), debris([3.5, 12, 12], 'brick', 12, 0.3), fx('dust', [0, 0.5, 14], 5),
        talk('trapped:1', { 1: [act('me', 'lookAround'), shot([0, 0.6, 3], [0, 6, 12], { to: [0, 0.8, 5], at2: [0, 9, 12], dur: 4, fov: 72, ap: 0, roll: 0.1 })] })),
      7: b => ({ ...b, fronts: b.fronts.map(f => ({ ...f, then: [bg(f.b, { lean: 0 }, 1.5), fx('dust', [f.b === 'gateA' ? -4 : 4, 0.5, 10], 4)] })) }),
      8: cut(bg(['gateA', 'gateB'], b => ({ x: b.home.x, lean: 0 }), 2.5, { sfx: 'settle' }), talk('held', { 1: on('me', 'mcu', { a: -0.4, up: -0.2, push: 0.12 }) })),
      9: run(city('wallUp', { h: 16 }, 3.5, { bg: true, shake: 0.6, sfx: 'rise' }), fx('riseDust', [0, 0, 50], 8), fx('riseDust', [-7, 0, 50], 5), fx('riseDust', [7, 0, 50], 5)),
      11: b => ({ ...b, fronts: [
        { ...b.fronts[0], to: 44, begin: [fx('riseDust', [10, 0, 26], 6), sfx('rise')] },
        { ...b.fronts[1], begin: [sfx('sink'), fx('dust', [10, 0, 42], 6)] },
        { ...b.fronts[2], to: -2.4, begin: [sfx('groan'), debris([-10, 20, 36], 'stone', 10, 0.4)] },
      ] }),
      12: b => ({ ...b, targets: b.targets.map(t => ({ ...t, then: [fx('riseDust', [0, 0, 52], 8), sfx('sink'), shake(0.4)] })) }),
      16: b => ({ ...b, pre: [sfx('rise'), fx('riseDust', [-4, 0, 62], 4)] }),
      19: cut(place('me', 'top'), set('aveM', 1, 0), cam('aveM'), sfx('rumble'), shake(0.4),
        bg(['aveM1', 'aveM2', 'aveM3'], (b, i) => ({ h: 34 + i * 8, twist: [0.6, 0, -0.4][i] }), 6, { stagger: 0.5 }),
        bg(LESSER, (b, i) => ({ h: 24 + (i * 7) % 26, twist: i % 3 ? 0 : 1 }), 7, { stagger: 0.3 }),
        fx('riseDust', [4, 0, 144], 12), 1.5, 'avenue'),
      20: b => ({ ...b, fronts: b.fronts.map((f, i) => ({ ...f, begin: [sfx('rise'), fx('riseDust', [[-16, 0, 132], [4, 0, 143], [22, 0, 129]][i], 10)], then: [bg(f.b, { twist: 0, damage: 0.3 }, 2)] })) }),
      21: cut(cam(shot([4, 15, 93], [4, 30, 145], { to: [3, 14, 96], at2: [4, 12, 145], dur: 5, fov: 62, ap: 0 })),
        set('aveM', 2, 0), bg(LESSER, { h: 1, damage: 0.8, twist: 0 }, 4, { stagger: 0.15, ease: 'in' }),
        city(['aveM1', 'aveM2', 'aveM3'], { h: 2, damage: 0.6, twist: 0 }, 3.5, { sfx: 'collapse', shake: 0.8, ease: 'in', stagger: 0.3 }), 1,
        talk('broken', { 1: [act('me', 'sigh'), on('me', 'mcu', { a: 0.6, up: 0 })] }), B[21].cmds[B[21].cmds.length - 1]),
      22: cut({ chaos: 0.4, churn: 0 }, set('works', 0.3, 0),
        place('me', [6, 11, 83.5, 3.14]),
        cam(shot([5.5, 13, 81.5], [8, 1.3, 70], { to: [5.5, 12.8, 81], at2: [5.5, 1.2, 62], dur: 8, fov: 26, fov2: 22, ap: 0.2 })),
        sfx('tuneDoor', [8.9, 1, 70], 0.6), set('portal', 1, 1.2), show('schreber', [8.4, 0, 70, -1.57]), walk('schreber', 'docWay', { gait: 'limp', speed: 1.6 }),
        later(1.5, set('portal', 0, 1)), 1.2, 'doctor'),
    });
    const cast = { ...sc.cast, man: ['newsvendor', 'vendor', { hold: 'papers' }], w4: ['woman2', [-1.5, 0, -33, 0.8]], smoker: ['man3', 'smoker', { pose: 'smoke', hold: 'cigarette' }], w3: ['clerk2', 's5'] };
    for (const [id, is] of riders) cast[id] = [is, 'start'];
    return { ...out, cast, voices: { man: 'man' }, secrets: sc.secrets.map(s => ({ ...s, at: [8.6, 0.14, -44] })), init: [...(sc.init || []), ...riders.map(([id, , v, s]) => ride(id, v, s, 'sit'))] };
  },
};

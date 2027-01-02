// Staging for the rooftop chase.
import { swap, place, pose, act, city, sfx, fx, shake, debris, glide } from '../../core/dsl.js';
import { T } from './tuning.js';
import { shot, frame, low, restage, beat, cutOf, cam, isCam } from './shots.js';

const churn = (ids, f, dur = 7) => city(ids, f, dur, { bg: true, stagger: 0.4 });
const heave = (b, i) => ({ h: Math.min(130, b.home.h * (i % 2 ? 1.5 : 0.7)), twist: i % 2 ? 0.7 : -0.5 });

// Over the struggle on the third roof. Mr. Hand lies with his head to the north.
const onHand = (o = {}) => frame('hand', { abs: true, a: 0.9, d: 0.75, h: 0.95, drop: 0.02, fov: 38, ap: T.apClose, roll: 0.12, fit: false, ...o });
const onJohn = (o = {}) => frame('me', { abs: true, a: -2.1, d: 1.25, h: -0.45, drop: 0.08, fov: 40, ap: T.apClose, roll: -0.1, fit: false, ...o });
const pair = (o = {}) => shot([1.2, 30.6, -58.6], [4.4, 30.9, -61.6], { to: [1.8, 30.7, -59.2], fov: 45, ap: 0.3, ...o });

export default {
  'rooftops/roofs': s => restage(s, {
    roof: [[shot([-0.4, 30.7, -2.4], 'me', { to: [0, 30.8, -1.8], off: [0, 0.1, 0], fov: 48, roll: 0.08, ap: 0.3 }), act('me', 'lookAround')]],
    'hand:1': [low('hand', { a: 0.35, d: [3.2, 2.3], h: -1.0, roll: 0.1, dur: 5 })],
    'hand:2-4': [onJohn(), [onHand({ dur: 7 })], onJohn({ roll: -0.16 })],
    made: [
      [shot([-8, 58, -36], [10, 50, -120], { to: [-4, 62, -42], at2: [30, 55, -120], fov: 58, dur: 7, roll: 0.05 })],
      [shot([24, 66, -40], [-10, 40, -90], { to: [18, 62, -44], at2: [-20, 44, -100], fov: 55, dur: 7, roll: -0.06 }), churn(['n0', 'n1', 'n2', 'n3', 'n7'], heave)],
      [onJohn({ hand: 2, a: -1.6 }), act('me', 'shake')],
      onHand({ roll: -0.1, a: -0.5 }),
      [pair({ roll: 0.08, hand: 2 })],
      onHand({ a: 0.3, d: 0.5, h: 0.85, fov: 34, ap: 0.8, roll: 0, push: 0.2 }),
    ],
    'memories:1': [shot([3.2, 30.5, -62.9], [4.5, 30.8, -61.6], { to: [3.6, 30.5, -62.6], fov: 42, ap: 0.5, dur: 7, roll: [0, 0.12] })],
    'memories:3-4': [[onJohn({ roll: 0.15 }), { actor: ['me', { tremble: 0.6 }] }], [onHand({ fov: 32, roll: -0.2 }), { actor: ['me', { tremble: 0 }] }]],
    crush: [shot([19.5, 46.0, -79.6], [30, 49, -88], { to: [20, 46.1, -80.3], at2: [30, 48.5, -90], fov: 60, roll: [0.05, 0.16], dur: 3, hand: 3 })],
    'ledge:1': [shot([4.2, 46.8, -103.2], [6.8, 44.4, -106], { to: [4.8, 46.2, -103.8], fov: 55, roll: 0.16, hand: 2, ap: 0.3 })],
  }, s => {
    cutOf(s, 'roof', c => [cam('main'), c[1], churn(['n4', 'n5', 'n6'], heave, 8), 3.2, cam('pano'), 2.5, place('me', [1.2, 30, 0.5, 3.3]), ...c.slice(2)]);
    cutOf(s, 'hand:1', c => {
      const i = c.findIndex(isCam);
      return [...c.slice(0, i), shot([7.5, 30.4, -52.5], 'hand', { to: [7, 30.5, -53.5], fov: 50, roll: 0.1, dur: 3 }), fx('dust', 'hand3', 2), c[i + 1], ...c.slice(i + 2)];
    });
    beat(s, 'clash', { cam: shot([8.6, 30.9, -57.6], [4, 31.4, -60.3], { to: [8, 31.2, -62.5], fov: 48, dur: 10, roll: 0.08 }) });
    s.preload = ['hand_bare'];
    cutOf(s, 'hand:2-4', c => [pair(), swap('hand', 'hand_bare'), ...c.slice(0, -1), 0.6, c[c.length - 1]]);
    cutOf(s, 'memories:1', c => [...c.slice(0, -1), shake(0.4), c[c.length - 1]]);
    // Mr. Hand is thrown clear as the roof heaves
    const i = s.beats.findIndex(b => b.cmds?.some(c => c.music === 'chase'));
    s.beats[i] = { ...s.beats[i], cmds: [s.beats[i].cmds[0], cam(shot([10, 33, -52], [3, 31, -61], { fov: 55, roll: [0, -0.14], dur: 1.5, hand: 3 })), shake(0.7), sfx('groan'), debris([0, 31, -62], 'stone', 14, 0.3), fx('dust', [2, 30.5, -62], 3),
      pose('hand', 'stagger'), glide('hand', [-1, 30, -60], 0.9, { arc: 0.8 }), ...s.beats[i].cmds.slice(2), act('me', 'startle'), 0.6] };
    // the towers meet
    const j = s.beats.findIndex(b => b.cmds?.some(c => c.city?.[0] === 'crushA'));
    s.beats[j] = { ...s.beats[j], cmds: [cam(shot([12, 50, -112], [26, 46, -92], { to: [12, 52, -111], fov: 60, dur: 3, roll: -0.1, hand: 3 })), place('me', [16, 45, -104, 0.6]), fx('rubble', [26, 46, -86], 4), fx('sparks', [26, 47, -94], 4), ...s.beats[j].cmds, fx('dust', [20, 40, -95], 6), 1.4] };
    cutOf(s, 'ledge:1', c => [cam(shot([12, 46, -103], 'me', { fov: 50, roll: 0.1, hand: 3 })), ...c.filter(c => !isCam(c))]);
    beat(s, 'tune', { cam: shot([1.5, 49, -94.5], [5.5, 42, -106], { to: [2.5, 47.5, -95.5], at2: [5, 43.5, -106], fov: 58, dur: 6, roll: 0.1 }) });
    const l = s.beats.findIndex(b => b.cmds?.some(c => c.place?.[1] === 'onCh'));
    s.beats[l] = { ...s.beats[l], cmds: [cam(shot([0.5, 44.5, -102.5], [3.5, 44, -106], { to: [0.8, 44.8, -103], fov: 48, dur: 2 })), ...s.beats[l].cmds] };
    beat(s, 'shape', 4, { cam: { dur: 8, fn: (g, t) => { const b = g.city.get('chimney'), a = 0.5 + t * 0.05; return { pos: [b.x + 1.5 + Math.sin(a) * 2, b.top + 3.5, b.z + 11], at: [b.x - 2.5, b.top - 0.5, b.z], fov: 58, ap: 0, roll: 0.05 }; } } });
    return s;
  }),
};

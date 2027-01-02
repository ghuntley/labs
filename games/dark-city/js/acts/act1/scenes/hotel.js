// Staging in room 614.
import { cam, say, set, sfx, fx, act, pose, place, face, look, hold, show, hide, walk, move, side, post, shake } from '../../../core/dsl.js';
import { edit, shot, C, on, close, mid, low, ots, two, watch, cuts, handheld, resume } from '../stage.js';
import { T } from '../tune.js';

const tilt = T.tiltRad, hard = T.tiltHardRad;
// the opening: straight down on the tub, then along the water
const overhead = shot([-5.0, 3.0, -1.75], [-5.05, 0.3, -1.95], 40, { to: [-5.0, 2.5, -1.85], dur: 6, roll: 1.35, roll2: 1.2, ap: 0.1 });
const alongTub = shot([-4.5, 1.05, -0.7], [-5.05, 0.9, -2.3], 40, { to: [-4.65, 1.0, -0.95], dur: 6, roll: -tilt, ap: 0.5 });
const bathWide = shot([-3.45, 1.75, 0.55], [-5.0, 1.0, -2.2], 56, { to: [-3.6, 1.6, 0.3], dur: 6 });
const fishLow = shot([-1.75, 0.16, -0.2], [-2.1, 0.04, -0.5], 38, { push: 0.1, ap: 0.5, roll: tilt, fill: 0.5 });
const fromFloor = shot([-1.5, 0.25, -0.75], [-2.45, 0.85, -1.1], 46, { roll: -tilt, ap: 0.4, fill: 0.5 });
const doorway = shot([-0.6, 1.1, -1.0], [-4.5, 1.3, -1.6], 44, { push: 0.4 });
const phoneA = shot([1.3, 1.6, -1.5], [0.15, 1.58, -2.05], 34, { ap: 0.5, roll: 0.04 });
const phoneB = shot([-0.9, 1.8, -1.2], [0.15, 1.5, -2.05], 36, { ap: 0.5 });
const phoneC = shot([0.75, 1.35, -1.05], [0.15, 1.62, -2.05], 34, { ap: 0.5, roll: -hard, push: 0.2 });
const phoneWide = shot([-1.9, 1.2, 0.6], [0.4, 1.2, -2.2], 40, { push: 0.5 });
const overBody = shot([-1.9, 0.35, 2.0], [0.2, 1.3, -1.6], 46, { roll: hard, ap: 0.4 });
const lid = shot([1.2, 1.15, -1.43], [1.5, 0.78, -1.46], 32, { ap: 0.4, push: 0.06, fill: 0.4 });
const card = shot([1.2, 1.08, -1.4], [1.4, 0.76, -1.42], 32, { ap: 0.4, push: 0.06 });

export default {
  'waking/room': edit(e => {
    e.cover('wake', { 1: cuts([2.6, overhead], [6, alongTub]) });
    e.swap({ cam: 'bath' }, [cam(overhead), set('bulb', 1, 0)]);
    e.set('tune', { cam: shot([-4.3, 1.3, -0.95], [-5.05, 0.85, -2.25], 42, { push: 0.3, dur: 10, roll: -0.05, ap: 0.5 }), each: (g, v) => { g.things.bulb.v = 0.4 + v * 0.6; } });
    e.before({ fx: ['splash', 'tub'] }, cam(bathWide));
    e.beat(2).cmds.push(set('bulb', 0.3, 0), 0.9);

    e.cover('mirror', { 1: shot([-3.55, 1.72, -1.45], [-4.15, 1.62, -3.0], 40, { ap: 0.5, push: 0.2 }), 2: [shot([-4.45, 1.68, -2.92], [-4.1, 1.68, -2.1], 34, { ap: 0.8, push: 0.2 }), act('me', 'reach')] });
    e.item('mirror', (c, it) => { it.act = null; });
    e.cover('clothes', { 1: shot([-4.9, 1.3, -0.9], [-3.75, 0.75, 0.35], 42, { ap: 0.5 }) });
    e.item('syringe', c => [C([-4.15, 0.45, -0.55], [-4.5, 0.02, -0.9], 36, { ap: 0.9, push: 0.1 }), T.insertSec, ...c]);

    // the bowl goes over
    const fall = e.beat(5);
    fall.cmds.unshift(place('me', [-2.4, 0, -1.1, 0.45]), cam(shot([-1.2, 0.9, 0.3], [-2.5, 0.8, -0.7], 46, { roll: tilt })), 0.5);
    e.cover('fish', { 1: [fishLow, pose('me', 'crouch')] });
    e.swap({ say: 'fish' }, x => [x, cam(fromFloor), 0.6]);
    e.set('choose', { cam: shot([-1.0, 0.55, -0.35], [-2.3, 0.5, -0.85], 46, { ap: 0.4, roll: 0.05, fill: 0.6 }) });
    e.swap({ show: 'swim' }, [show('swim'), set('bathwater', 1, 0), pose('me')]);
    e.swap({ cam: true }, x => (x.cam.on === 'swim' ? cam(shot([-4.55, 1.35, -1.35], [-5.05, 0.4, -1.85], 40, { ap: 0.6, push: 0.2 })) : x));
    e.cover('saved', { 1: shot([-4.6, 1.25, -1.4], [-5.05, 0.38, -1.8], 40, { ap: 0.4 }) });
    e.opt(1, c => [pose('me'), ...c]);

    e.set(7, { pre: [resume(1.3)] });
    e.item('shoe', c => [place('me', [0.75, 0, -0.1, -0.66]), ...c, resume(-0.9)]);
    e.item('window', c => [place('me', [-1.75, 0, -2.25, 2.6]), ...c.slice(1), resume(2.4)]);
    e.cover('shoe', { 1: shot([0.7, 0.28, 1.0], [0.2, 0.06, 0.6], 34, { ap: 0.5, fill: 1 }) });
    e.cover('window', { 1: cuts([2.2, shot([-0.5, 1.75, -0.9], [-1.4, 1.75, -3.2], 44, { push: 0.3, ap: 0.15 })], [5, shot([-0.7, 1.68, -2.7], [-1.75, 1.7, -2.25], 38, { ap: 0.4 })]) });
    e.item('wardrobe', c => [place('me', [1.6, 0, 1.75, 1.75]), cam(shot([0.7, 1.6, 0.5], [2.4, 1.3, 1.65], 44, { fill: 0.6 })), set('closet', 1, 0.7), ...c, hold('me'), pose('me'), set('closet', 0.35, 0.5, { bg: true }), place('me', [1.5, 0, 1.3, 2.2]), resume(2.2)]);
    e.cover('keys', { 1: [shot([1.75, 1.6, 0.6], [1.4, 1.52, 1.75], 38, { ap: 0.4, fill: 1 }), place('me', [1.4, 0, 1.75, 2.7]), hold('me', 'key'), pose('me', 'examine')] });
    // the initials first, then what is inside
    e.item('suitcase', c => [c[0], cam(lid), 0.4, 'suitcase', cam(shot([0.8, 1.55, -0.8], [1.4, 0.72, -1.45], 42, { ap: 0.4, fill: 0.5 })), sfx('latch'), set('suitcase', 1, 0.8, { ease: 'out' }), ...c.slice(4), resume(2.4)]);
    e.cover('suitcase', { 1: cuts([1.8, lid], [5, close('me', 0.75, { d: 1.2, up: -0.2 })]) });
    e.swap({ cam: true }, x => (x.cam.on === 'postcard' ? [cam(card), 0.6] : x));
    e.cover('postcard:1', { 1: card });
    e.cover('postcard:3', { 1: close('me', -0.6, { d: 1.0, up: 0.05 }) });

    // the call
    e.before({ sfx: 'phonePick' }, set('phone', 1, 0.2));
    e.swap({ upper: ['me', 'holdPhone'] }, [hold('me', 'phone'), place('me', [0.15, 0, -2.05, 0.7], { pose: 'holdPhone' })]);
    e.cover('call', { 1: phoneWide, 2: phoneA, 3: [phoneB, look('me', 'window')], 4: [phoneA, look('me', null)], 5: [handheld(phoneC, 1.5), act('me', 'shake')], 6: [shot([-1.6, 1.0, 0.2], [0.3, 1.3, -2.1], 34, { push: 0.8, dur: 6, roll: tilt }), face('me', 0.4)] });

    // the body
    e.swap({ cam: 'top' }, [set('reveal', 1, 0.4), cam('top')]);
    e.swap(c => c?.post?.dread === 0.8, post({ dread: 0.2 }, 0.5));
    e.swap(c => c?.post?.dread === 0.3, post({ dread: 0.15 }));
    e.cover('body:1', { 1: 'top' });
    e.swap({ upper: ['me', null] }, [cam(overBody), pose('me'), hold('me'), set('phone', 0, 0.1), sfx('click')]);
    e.after({ act: ['me', 'recoil'] }, 0.9);
    e.cover('body:2', { 1: shot([0.75, 1.15, -2.2], [0.36, 0.72, -2.62], 36, { ap: 0.5, roll: tilt }) });
    e.swap({ cam: true }, x => (x.cam.on === 'me' ? cam(close('me', 0.3, { roll: -hard, from: 'victim' })) : x));
    e.cover('body:3', { 1: close('me', 0.3, { roll: -hard, from: 'victim', d: 1.15, drop: 0.1 }) });
    e.before({ hold: ['me', 'suitcase'] }, hide(['suitcase', 'postcard']));
  }),

  'lobby/return': edit((e, s) => {
    e.init(set('bathwater', 1, 0), set('reveal', 0.5, 0), set('closet', 0.6, 0), set('entry', 1, 0), place('clerk', [1.2, 0, 3.6, Math.PI]));
    e.swap({ move: ['clerk', 'inside'] }, x => ({ ...x, direct: true }));
    e.cover('rules', { 1: cuts([3, shot([0.2, 1.5, 0.6], [1.2, 1.5, 2.8], 40, { push: 0.3 })], [6, 'wide']) });
    const W = e.beat('watch').points;
    e.init(place('hand', [-4.3, 0, -1.8, 0.9]));
    W[0].cam = doorway;
    W[0].cmds = [cam(shot([-3.6, 1.6, -0.1], [-4.3, 1.4, -1.8], 50, { roll: tilt })), ...W[0].cmds.slice(1)];
    e.swap({ swap: ['hand', 'hand'] }, x => [cam(low('hand', 0.4, { d: 1.7, drop: 0.2 })), x]);
    const pair = shot([0.3, 1.5, -2.0], [1.0, 1.3, 1.5], 48, { roll: -tilt, fill: 0.5 });
    W[1].cam = shot([-1.2, 1.6, -1.6], [1.0, 1.3, 1.8], 46);
    W[1].cmds = [cam(pair), show('wall', [-0.9, 0, 0.2, 0.9]), show('quick', [1.9, 0, 0.3, -0.5]), ...W[1].cmds.slice(1), set('entry', 0, 0.3, { ease: 'in' }), sfx('doorSlam')];
    e.swap({ move: ['hand', 'mid'] }, move('hand', [0.5, 0, 0.6]));
    e.swap({ show: 'sleep' }, show('sleep', [-1.6, 0, 0.3, 1.2]));
    W[2].cam = two('hand', 'clerk', { side: 1 });
    e.cover('found:1-2', { 1: low('hand', 0.45, { from: 'clerk', d: 1.6 }), 2: close('clerk', -0.4, { from: 'hand', up: 0.35, roll: hard }) });
    e.before({ pose: ['hand', 'command'] }, cam(two('hand', 'clerk', { side: -1, up: -0.5, roll: tilt })));
    e.cover('found:3', { 1: close('hand', 0.15, { from: 'clerk', d: 1.1, up: -0.15 }) });
    e.after({ sleep: 'clerk' }, cam(shot([0.2, 3.0, -1.6], [0.9, 0.3, 1.3], 52, { roll: 0.2 })));
  }),

  'inspector/room': edit(e => {
    e.init(place('me', [1.2, 0, 3.5, Math.PI]), set('entry', 1, 0));
    e.swap({ cam: 'wide' }, [cam(shot([-0.3, 1.2, 0.3], [1.2, 1.5, 2.8], 42, { push: 0.3 })), walk('me', 'inside', { direct: true }), 1.6]);
    e.cover('room', { 1: cuts([1.8, mid('me', 0.5, { up: -0.2 })], [6, shot([-2.3, 2.3, -2.3], [0.3, 0.6, 1.4], 54)]) });
  }),

  'automat/scene': edit(e => {
    e.cast({ husselbeck: ['husselbeck', [1.2, 0, -0.1, -0.9], { hold: 'notebook' }], cop2: ['cop2', [-1.5, 0, 2.25, 2.6], 'armsCrossed'] });
    e.item('victim', (c, it) => { it.act = null; return [place('me', [0.25, 0, 0.95, -1.9]), ...c]; });
    e.cover('spiral', { 1: shot([-1.9, 0.4, 1.75], [0.0, 0.6, 1.05], 44, { ap: 0.4 }), 2: close('me', 0.6, { from: 'husselbeck', d: 1.3 }), 3: mid('husselbeck', 0.5, { from: 'me', d: 1.8 }), 4: [shot([-0.7, 3.2, 1.2], [-0.8, 0, 1.3], 55, { roll: 0.4, roll2: 0.6 })] });
    e.item('cop2', c => [place('me', [-0.6, 0, 1.0, -0.6]), face('cop2', 'me'), ...c]);
    e.cover('cop2', { 1: mid('cop2', 0.55, { from: 'me', d: 1.7 }), 2: close('me', 0.6, { from: 'cop2' }) });
    e.item('glass', c => [place('me', [-1.2, 0, -1.6, -1.2]), ...c]);
    e.cover('glass', { 1: cuts([2, shot([-1.6, 0.5, -0.2], [-2.2, 0, -0.6], 40, { ap: 0.5, fill: 0.6 })], [5, shot([-1.9, 0.45, -1.0], [-4.2, 0.3, -1.7], 46, { push: 0.4 })]) });
    e.swap({ cam: true }, x => (x.cam.on === 'swim' ? [cam(shot([-4.6, 1.3, -1.4], [-5.05, 0.38, -1.8], 40, { ap: 0.4 })), 1.2] : x));
    e.after({ place: ['husselbeck', 'bathdoor'] }, place('husselbeck', [-2.6, 0, -1.4, -Math.PI / 2]), place('me', [-4.3, 0, -1.8, 1.75]));
    e.cover('fishq', { 1: shot([-3.45, 1.62, -1.0], [-4.3, 1.62, -1.8], 36), 2: shot([-3.9, 1.65, -1.2], [-2.6, 1.58, -1.4], 34) });
    e.before({ show: 'chief' }, set('entry', 1, 0.3), cam(shot([-1.2, 1.5, -0.9], [1.0, 1.4, 2.2], 44)));
    e.swap({ move: ['chief', 'bybody'] }, move('chief', [0.6, 0, 1.2], { gait: 'walkFast' }));
    e.cover('chief', { 1: mid('chief', 0.6, { from: 'me', d: 1.6, up: -0.2 }), 2: ots('me', 'chief', { side: -1 }), 3: close('chief', 0.4, { from: 'me', up: -0.2 }) });
    // Walenski breaks in; the chief steps aside
    e.before({ show: ['walenski', 'cop'] }, place('chief', [-0.5, 0, 0.9, 1.2]), place('me', [0.1, 0, -0.7, 0.5]), cam(handheld(shot([-1.4, 1.5, -1.3], [1.1, 1.3, 1.4], 48, { roll: hard }), 2)));
    e.swap({ move: ['walenski', [0.8, 0, 0.2]] }, walk('walenski', [1.0, 0, 0.5], { gait: 'run', yaw: -2.5 }));
    e.swap({ move: ['cop', [1.3, 0, 0.8]] }, walk('cop', [1.5, 0, 1.1], { gait: 'run', yaw: -2.4 }));
    e.cover('walenski:1-2', { 1: handheld(shot([0.9, 1.6, -1.0], [1.0, 1.5, 0.6], 40, { roll: hard })), 2: shot([0.0, 1.55, 1.9], [1.25, 1.45, 0.8], 46, { roll: -tilt }) });
    e.cover('walenski:3', { 1: handheld(on('walenski', { d: 1.4, from: 'me', ang: 0.5, up: 0.5, roll: -hard, fov: 40 }), 1.5) });
    e.cover('walenski:4', { 1: [mid('cop2', 0.3, { from: 'walenski', fill: 0.8 }), face('cop2', 'walenski')] });
    e.cover('walenski:5', { 1: watch([-0.9, 1.7, -0.9], 'walenski', 42, { roll: tilt }) });
    e.before({ face: ['husselbeck', 'me'] }, face('me', 'husselbeck'));
    e.cover('after', { 1: mid('husselbeck', 0.4, { from: 'me' }), 2: close('me', -0.35, { from: 'husselbeck', push: 0.2 }) });
  }),
};

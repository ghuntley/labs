// Scenes of act 4 that play on sets kept by others. Everything here hangs off marks and people.
import { inspect } from '../../../story/kit.js';
import { restage, cmds, over, move, place, face, look, pose, act, hold, show, cam, sfx, music, clue, note, fadeOut, heard, post,
  shot, ots, look2, mood, actor, quiet, off, before, put, sitOn, rise, go2, appear, view, cu, ms, pair, seated } from '../stage.js';

// ---------------------------------------------------------------- in the car
// Bumstead drives (+x), John sits beside him, Schreber behind the driver. The cameras ride inside the cabin.
const car = (pos, at, o = {}) => shot(pos, at, { rel: 'car', fov: 36, ap: 0.4, ...o });
const CAR = {
  chase: car([2.6, 1.0, 6.5], [0, 1.0, 0], { to: [2.0, 1.3, 5.2], dur: 6, fov: 42, ap: 0.1 }),
  john: seated('me', [0.5, -0.02, 0.42], { to: [0.46, -0.02, 0.38], fov: 38 }),
  john2: seated('me', [0.42, 0.04, -0.62], { to: [0.4, 0.03, -0.54], dur: 4, fov: 34, roll: 0.05 }),
  insp: seated('bumstead', [-0.52, -0.04, 0.42], { to: [-0.48, -0.04, 0.38], fov: 38 }),
  doc: seated('schreber', [-0.5, 0.05, 0.62], { to: [-0.42, 0.05, 0.55], fov: 36 }),
  doc2: seated('schreber', [-0.36, 0.03, 0.5], { to: [-0.3, 0.02, 0.44], dur: 4, fov: 38, roll: 0.08 }),
  back: seated('schreber', [-0.62, 0.07, 0.95], { to: [-0.58, 0.07, 0.85], fov: 40 }),
  both: seated('me', [0.4, -0.02, 0.52], { at: [0.4, -0.08, 0], fov: 66, ap: 0.2 }),
  hood: car([0, 1.4, 2.7], [0, 1.25, 0], { to: [0, 1.4, 2.3], dur: 6, fov: 30 }),
};
const rolling = v => g => { g.things.car.cruise = v; };
const turnIn = (id, yaw) => g => { const a = g.actor(id); if (a.ride) a.seat = [a.seat[0], a.seat[1], a.seat[2], yaw]; };
const squeeze = quiet((g, v) => { if (g.fast) return; const d = g.actor('schreber'); d.tremble = 0.4 + v * 1.6; g.post.aberration = v * 0.5; g.post.vignette = v * 0.5; g.post.warp = v * 0.25; }, 0.3);

// ---------------------------------------------------------------- at the baths
// Offsets from the doctor's seat: +z toward the water, -x toward the second seat.
const deck = (x, z, turn = 0) => off('benchS', x, 0, z, turn);
const DOC = deck(0.5, 1.7, -1.4), JOHN = deck(-1.5, 1.3, 1.4), INSP = deck(3.6, 1.6, -1.57);

// ---------------------------------------------------------------- the emptied apartment
const entry = view('mid', [1.4, 1.5, -2.6], { toward: 'start', at: [0, 1.2, 1.4], to: [1.2, 1.5, -2.2], dur: 5, fov: 52 });
const corner = view('mid', [2.4, 2.3, -2.6], { toward: 'g1', at: [0, 0.9, 0.6], fov: 58 });
const cornered = view('mid', [0.9, 1.75, -1.5], { toward: 'g1', at: [0, 1.3, 2], fov: 50, ap: 0.3 });

export default {
  'glass/news': s => restage(s, {
    set: { init: [mood('me', 'weary'), hold('husselbeck', 'papers')] },
    beats: {
      0: cmds(cam(view('bSeat', [0.7, 1.5, -0.9], { at: [-0.3, 1.2, 3], to: [0.6, 1.5, -0.6], fov: 42 })), sfx('knock'), 0.8, look('me', 'husselbeck'), 'news:1',
        look('me', null), cam(cu('me', 'husselbeck', { ang: 0.35, dist: 1.1, up: 0.25, push: 0.15, dur: 3 })), mood('me', 'grief'), act('me', 'sigh'), 2.0, 'news:2'),
      1: cmds(pose('me'), place('me', 'bStand'), put('husselbeck', before('bStand', 'bIn', 1.6)), look2('me', 'husselbeck'), hold('husselbeck'), 'news:3',
        cam(pair('me', 'husselbeck', { dist: 3.4, up: -0.2, ang: 1.2 })), 1.0, 'news:4',
        cam(view('me', [0.7, 0.3, 0.9], { at: [0, 0.12, 0.1], fov: 40, ap: 0.5 })), 1.1,
        cam(pair('me', 'husselbeck', { dist: 3.6, up: -0.3, drop: 0.6, ang: 1.2 })), pose('me', 'kneel'), 2.4, pose('me'), act('me', 'getUp'), 0.8),
      2: b => ({ ...b, then: [note('Something cold moves through the building.', 3), sfx('sting'), cam(cu('me', null, { ang: 0.5, dist: 1.4, push: 0.2, dur: 2.5, roll: 0.06 })), act('me', 'turnLook'), mood('me', 'tense'), post({ dread: 0.5 }, 1.5), 2.2] }),
    },
    say: { news: {
      1: '-',
      2: cu('husselbeck', 'me', { ang: -0.35, dist: 1.5 }),
      3: ots('husselbeck', 'me'),
      4: [cu('husselbeck', 'me', { ang: 0.4 }), act('husselbeck', 'point')],
    } },
  }),

  'syringe/baths': s => restage(s, {
    set: { init: [sitOn('schreber', 'benchS'), mood('schreber', 'anxious'), mood('me', 'cold')] },
    beats: {
      0: cmds(cam('wide'), 2.5, cam(view('benchS', [-1.4, 1.2, 3.8], { at: [0, 0.95, 0], to: [-1.1, 1.2, 3.0], dur: 4, fov: 40 })), 2.2),
      2: cmds(put('me', deck(-0.6, 1.9, Math.PI + 0.3)), look('schreber', 'me'), 'bath:1-3', look('schreber', null),
        sitOn('me', 'benchS2'), look('me', 'schreber'), look('schreber', 'me'), 'bath:4-8', look('me', null), look('schreber', null)),
      3: cmds(rise('schreber', DOC, { pose: 'aim' }), hold('schreber', 'revolver'), show('dose'), sfx('click'), music('tension'),
        rise('me', JOHN, { pose: null }), look2('me', 'schreber'), act('me', 'recoil'), 'gun:1-4'),
      4: cmds(appear('bumstead', INSP), face('bumstead', 'schreber'), 'gun:5', face('schreber', 'bumstead'), pose('schreber', 'handsUp'), hold('schreber'),
        go2('bumstead', before('schreber', 'bumstead', 1.25), { speed: 1.8, pose: 'aim' }), 'gun:6-8'),
      5: b => ({ ...b, items: [{ ...b.items[0], act: null, cmds: [hold('me', 'syringe'), pose('schreber'), put('me', deck(-1.1, 1.5, 1.5)), look2('me', 'schreber'), 'keep:1-3', hold('me'),
        clue('The syringe', 'Every answer, the doctor swears, in a single dose. You keep it for now.')] }] }),
      6: cmds(face('schreber', 'bumstead'), 'keep:4-6', cam(pair('bumstead', 'schreber', { dist: 4.5, up: 0.3 })), pose('bumstead'), act('bumstead', 'push'), 0.4, go2('schreber', deck(2.6, 1.2), { speed: 1.3 }), 1.2),
    },
    say: {
      bath: {
        1: ms('me', 'schreber', { ang: 0.5, up: -0.3 }), 2: cu('schreber', 'me', { ang: -0.4, up: 0.25, dist: 1.3 }), 3: cu('me', 'schreber', { ang: 0.4, up: -0.3 }),
        4: view('benchS', [-0.6, 1.25, 3.0], { at: [-0.6, 0.95, 0], to: [-0.6, 1.2, 2.5], fov: 40 }),
        5: [cu('schreber', null, { ang: -0.75, dist: 1.1 }), act('schreber', 'laugh')], 6: cu('me', null, { ang: 0.75, dist: 1.1, push: 0.15 }),
        7: view('benchS', [1.3, 1.3, 1.4], { at: [-0.7, 1.1, 0], fov: 40, ap: 0.4 }), 8: cu('schreber', null, { ang: -0.6, dist: 1.0, push: 0.15 }),
      },
      gun: {
        1: ots('schreber', 'me', { side: -1 }), 2: cu('schreber', 'me', { ang: -0.45, dist: 1.5, drop: 0.2 }), 3: cu('me', 'schreber', { ang: 0.45 }),
        4: cu('schreber', 'me', { ang: -0.4, dist: 1.3, drop: 0.15, push: 0.2, dur: 2, roll: 0.08 }),
        5: ms('bumstead', 'schreber', { ang: -0.45, dist: 2.4, up: -0.3 }), 6: cu('schreber', 'bumstead', { ang: 0.6, dist: 1.5, drop: 0.15 }),
        7: cu('bumstead', 'schreber', { ang: -0.55, dist: 1.5, drop: 0.2 }), 8: view('benchS', [-3.4, 1.5, 3.4], { at: [0.6, 1.25, 1.5], to: [-3.1, 1.5, 3.2], fov: 45 }),
      },
      keep: {
        1: cu('me', 'schreber', { ang: 0.5, dist: 1.4, drop: 0.2 }), 2: cu('schreber', 'me', { ang: -0.5 }), 3: cu('me', 'schreber', { ang: 0.4, push: 0.12 }),
        4: ms('bumstead', 'schreber', { ang: -0.6 }), 5: cu('schreber', 'bumstead', { ang: 0.55 }), 6: cu('bumstead', 'schreber', { ang: -0.5, push: 0.15 }),
      },
    },
  }),

  'syringe/drive': s => restage(s, {
    set: { init: [...s.init, { prop: ['car', { cabin: 2.5 }] }, turnIn('me', 0.25), turnIn('schreber', -0.3), mood('schreber', 'anxious')] },
    beats: {
      0: cmds(rolling(11), cam(CAR.chase), 2.5, 'drive:1-2', cam(CAR.both), hold('me', 'map'), inspect('citymap', 'drive:3'), hold('me'), 'drive:4-6'),
      1: { cam: CAR.hood, pre: [rolling(11)] },
      2: b => ({ ...b, cam: CAR.doc2, pre: [rolling(11), turnIn('me', 1.7), look('me', 'schreber')], begin: [over('squeeze:1'), actor('schreber', { tremble: 1 }), mood('schreber', 'pain')], each: squeeze }),
      3: cmds(heard, actor('schreber', { tremble: 0.3 }), mood('schreber', 'fear'), post({ aberration: 0, vignette: 0, warp: 0 }, 0.5), 'squeeze:2'),
    },
    say: {
      drive: { 1: CAR.john, 2: CAR.insp, 4: [CAR.doc, turnIn('me', 0.6)], 5: CAR.insp, 6: [CAR.doc2, act('schreber', 'shake')] },
      mercy: { 1: [CAR.john2, turnIn('me', 1.7), look('me', 'schreber')], 2: [CAR.back, act('schreber', 'nod')] },
      squeeze: { 2: CAR.john2 },
    },
  }),

  'syringe/anna': s => restage(s, {
    beats: { 0: b => ({ ...b, points: [
      { ...b.points[0], cam: entry, cmds: [sfx('door'), move('emma', 'mid', { speed: 1.2 }), sfx('doorClose'),
        cam(cu('emma', null, { ang: 0.4, dist: 1.4, push: 0.12, dur: 4 })), mood('emma', 'confused'), act('emma', 'lookAround', { dur: 2.4 })] },
      { ...b.points[1], cam: corner, cmds: [show(['s1', 'wall']), face('s1', 'emma'), face('wall', 'emma'), sfx('sting'), cam(cornered), act('emma', 'gasp'), face('emma', 's1'), look('emma', 's1'), mood('emma', 'fear'), 1.2, 'anna:1-4', look('emma', null)] },
      { ...b.points[2], cam: cu('emma', null, { ang: 0.5, dist: 1.6 }), cmds: [appear('hand', off('bathOut', 0, 0, -1.2)), cam(view('emma', [-0.6, 1.6, -0.9], { toward: 'bathOut', look: 'hand', fov: 40, ap: 0.4, track: false })), sfx('creak'),
        face('emma', 'hand'), move('hand', 'near', { speed: 1.3 }), face('hand', 'emma'), 'anna:5', cam(cu('emma', 'hand', { ang: 0.45, dist: 1.0, push: 0.2, dur: 2 })), mood('emma', 'panic'), 0.8, fadeOut(1.2)] },
    ] }) },
    say: { anna: {
      1: cu('emma', 's1', { ang: 0.4, dist: 1.2, push: 0.12 }),
      2: ms('s1', 'emma', { ang: -0.4, up: -0.3, dist: 2.0 }),
      3: cu('emma', 's1', { ang: 0.3, dist: 1.0 }),
      4: [cu('wall', 'emma', { ang: 0.45, dist: 1.4, up: -0.2, roll: -0.08 }), face('emma', 'wall'), look('emma', 'wall')],
      5: cu('hand', 'emma', { ang: 0.5, dist: 1.3, up: -0.2, push: 0.2, roll: 0.06 }),
    } },
  }),
};

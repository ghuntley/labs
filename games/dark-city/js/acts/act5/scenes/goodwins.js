// Caldwell Street: the tail, the confrontation and the lie.
import { film, cmds, shot, on, ots, two, talk, later, after, turn, eyes, mood, path, tread, borne, ghost, keep, mix, compose, inFrame,
  walk, place, look, pose, act, hold, show, hide, set, shift, city, sfx, fx, music, shake, flash, strain, glide, debris } from '../lib/stage.js';
import { hid, sl } from '../../../story/kit.js';
import { AT, QUARREL as Q } from '../goodwin.js';
import { T } from '../lib/tuning.js';

const B = AT.barber.p, D = AT.house.p, G = AT.gate.p;
const at = (f, u, out, yaw = 0, h = 0) => [...f.p(u, h, out), f.yaw + yaw];
const PI = Math.PI;
const bgc = (id, to, dur, o = {}) => city(id, to, dur, { bg: true, sfx: null, ...o });
const open = (s = T.portalOpenSec) => [show('pdoor'), sfx('tuneDoor', 'pdoor'), sfx('grind', 'pdoor', 0.7), set('pdoor', 1, s, { bg: true, ease: 'linear' }), fx('spiral', 'pdoor', 1.2)];
const shut = (s = T.portalCloseSec) => [sfx('grind', 'pdoor', 0.6), set('pdoor', 0, s, { ease: 'linear' }), hide('pdoor')];

// People the chime caught where they stood.
const sleepers = {
  z1: sl('man3', [7.85, 0.14, -24.4, -PI / 2], 'sleepSlump'), z2: sl('woman2', [-6.6, 0.14, -46.6, 0.8]), z3: sl('father', [6.4, 0.14, -5.5, 2.4]),
  z4: { ...sl('man2', 'cabSeat', 'sleepSlump'), fixed: true }, z5: { ...sl('woman3', 'carSeat', 'sleepSlump'), fixed: true },
};

// Blocking for the quarrel before the mansion.
const P = (p, yaw = 0, dx = 0, dz = 0) => [p[0] + dx, p[1], p[2] + dz, yaw];
const up = (p, h, dx = 0, dz = 0) => [p[0] + dx, p[1] + h, p[2] + dz];
const DOC = P(Q.doc, -1.7), JOHN = P(Q.john, 1.45), NEAR = P(Q.near, 1.45);
// A step nearer the house for John's single, so that a lit window stands behind him.
const ASIDE = P(Q.near, 1.9, -0.1, 0.65);
const PEEK = [7.6, 0.14, -47.6], SHOP = B(-0.8, 1.7, 0);
const SPECS = [9.0, 0.15, 20.4], BAG = [10.9, 0.15, 21.6];
// The doctor on the ground under the lamp, John's coat at the right edge.
const LOW = [8.3, 0.8, 17.9], LOWFOV = 38, LOWAIM = compose(LOW, up(Q.thrown, 1.25), -0.25, 0, LOWFOV), STAND = inFrame(LOW, LOWAIM, 0.93, 1.7, LOWFOV);
// Mr Hand leading the others away from it.
const OFF = [5.2, 1.75, 18.5], OFFFOV = 30, OFFAIM = compose(OFF, [10.2, 1.7, 21.6], 0.3, 0, OFFFOV);
const off = (sx, d) => { const [x, z] = inFrame(OFF, OFFAIM, sx, d, OFFFOV); return [x, z > 19 ? 0.14 : 0, z, Math.atan2(OFF[0] - x, OFF[2] - z)]; };
// John against the rusticated corner, a quarter turned to the lens.
const HIDE = [8.0, 0.14, -49.8, -1.5], HIDE_EYE = [5.0, 1.75, -48.9];
// A camera standing `d` from `near` on the far side from `far`, shifted `side` to the right of its view.
const past = (near, far, d, side, h) => {
  const dx = far[0] - near[0], dz = far[2] - near[2], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
  return [near[0] - ux * d - uz * side, h, near[2] - uz * d + ux * side];
};

export default {
  'goodwins/tail': sc => ({
    ...sc,
    cast: { ...sc.cast, ...sleepers, g1: ['stranger', 'bWork', 'work'], g2: ['stranger2', at(AT.barber, 3.4, 3.2, PI), 'carryBody'], sleeper: ['man', at(AT.barber, 3.4, 3.2, PI), { pose: 'carried', asleep: true }],
      z6: { ...sl('clerk2', 'chair2', 'sleepSlump'), fixed: true }, z7: sl('woman', 'waiter', 'sleepSlump') },
    init: [{ chaos: 0.5, churn: 0 }, set('works', 1, 0), borne('sleeper', 'g2')],
    beats: [
      film(
        // the doctor limps out across the junction
        place('me', [7.9, 0.14, -49.4, -0.7]), place('schreber', [3.0, 0, -45.5, -0.8]), walk('schreber', [-1.2, 0, -42], { gait: 'limp', speed: 1.4 }),
        shot([8.3, 1.7, -51.6], [3.5, 1.6, -45], { to: [8.2, 1.68, -51.2], at2: [1.5, 1.7, -43], dur: 5, fov: 36, ap: 0.3, cue: false }),
        bgc('mv1', { h: 27.2 }, 8), sfx('rumble', null, 0.4), 3.0,
        // John in the shadow of the corner
        place('me', HIDE), look('me', HIDE_EYE),
        on('me', 'cu', { abs: -2.2, h: 0.42, x: -0.15, y: 0.1, push: 0.08, dur: 3, ref: 2507, exp: 0.8, cue: { az: 1.4, el: 0.4, k: 0.8, edge: 0.5, fill: 0.3 } }), 1.8, look('me', null),
        place('me', [6.8, 0.14, -51, -0.5]),
      ),
      { ...sc.beats[0], path: ['d1', 'd2'], pre: [later(4, bgc('tw0', { h: 96, twist: 0.9 }, 10))] },
      film(
        place('me', [...PEEK, Math.atan2(SHOP[0] - PEEK[0], SHOP[2] - PEEK[2]) - 0.7]), place('schreber', [-1.5, 0, -14, 0]), look('me', SHOP),
        // past John's cheek to the lit window
        shot(past(PEEK, SHOP, 1.3, 0.5, 1.78), SHOP, { to: past(PEEK, SHOP, 1.2, 0.5, 1.78), dur: 5, fov: 20, ap: 0.5, x: 0.3, y: 0.05, ref: 2511, subject: 'me', cue: { az: 1.8, el: 0.3, k: 0.6, edge: 0.6, color: 0xd8e8d0, fill: 0.3 } }),
        place('g2', at(AT.barber, 0.5, 2.2, PI + 0.8), { pose: 'carryBody' }), place('sleeper', at(AT.barber, 0.5, 2.2, PI), { pose: 'carried' }), borne('sleeper', 'g2'),
        tread('g2', [B(2.0, 0, 0.6), B(2.0, 0, -1.6), B(0.2, 0, -2.6)], 'carryBody', { gait: 'carry', speed: 1.5 }), 3.4,
        // through the glass
        place('g2', 'bWork2', { pose: 'work' }), { actor: ['sleeper', { fixed: true, driven: false }] }, place('sleeper', 'chair', { pose: 'sleepSlump' }), turn('g1', 'chair'), turn('g2', 'chair'),
        shot(B(-0.9, 1.7, 7.5), B(-1.0, 1.75, 0), { to: B(-1.0, 1.7, 6.9), dur: 6, fov: 21, ap: 0.2, ref: 2515, cue: false, exp: 0.85 }), sfx('cloth', 'chair'), act('g2', 'push'), 1.6,
        talk('barber', { 1: [shot(B(-2.5, 1.6, -1.3), B(-1.75, 1.42, -3.5), { to: B(-2.4, 1.6, -1.55), dur: 5, fov: 30, ap: 0.6, roll: 0.04, cue: false, exp: 0.9 }), act('g1', 'reach'), later(1.2, act('g2', 'nod'))] }),
        place('me', HIDE), look('me', HIDE_EYE),
        on('me', 'cu', { abs: -1.7, h: 0.4, x: -0.15, y: 0.1, push: 0.1, dur: 3, ref: 2524, exp: 0.8, cue: { az: -1.4, el: 0.4, k: 0.8, edge: 0.5, fill: 0.3 } }), mood('me', 'tense'), 1.8, look('me', null),
        place('me', [-6.2, 0.14, -28, 0.3]),
      ),
      { ...sc.beats[2], path: ['d3', 'steps', 'doorF'], glance: [0], each: [[bgc('mv2', { h: 13.6 }, 7), sfx('groan', [12, 5, 0], 0.6)], [set('fdoor', 1, 0.6, { bg: true }), sfx('door', 'doorF')]] },
      film(
        place('me', [-3, 0, 12, 0.2]), shot(D(-3.5, 1.3, 11), D(-0.6, 2.4, 0), { to: D(-3.0, 1.4, 9.5), at2: D(-0.4, 3.6, 0), dur: 5, fov: 48, ap: 0.1 }),
        set('fdoor', 1, 0), place('schreber', at(AT.house, -0.6, 0.4, PI, 0.36)), 0.5,
        ghost('schreber', 1, 0.5), 0.5, hide('schreber'), ghost('schreber', 0, 0), set('fdoor', 0, 0.5), sfx('doorClose', 'doorF'),
        // the house stirs
        sfx('groan', 'doorF', 0.7), shake(0.2), fx('grit', D(0, 7, 0.5), 3), fx('dust', D(-3, 0.3, 1), 3), 1.6,
      ),
    ],
  }),

  'goodwins/confront': sc => {
    const b = sc.beats, J = 'me', S = 'schreber';
    // Both stand along the front of the house, so that each has its stonework and windows behind them.
    const dc = (size, o) => on(S, size, { to: J, a: -0.85, ...o }), jn = (size, o) => on(J, size, { to: S, a: 0.55, cue: { az: -1.1, el: 0.35, k: 1.2 }, ...o });
    const tall = (size, o) => on(J, size, { to: S, a: 0.6, up: -0.3, ...o });
    const HEAR = [8.6, 0.14, 20.6, 2.1];
    const grow = { fn(g, t) {
      const u = g.things.grow.v;
      if (u < 0.3) { const k = u / 0.3; return { pos: mix([-2.5, 1.2, 9], [-2, 1.4, 11], k), at: [0, 3.5 + k, 27], fov: 50, ap: 0, roll: 0.04 * k }; }
      if (u < 0.72) { const k = (u - 0.3) / 0.42; return { pos: mix([7, 0.8, 13], [5, 1.2, 10], k), at: [0, 4 + k * 8, 27], fov: 62, ap: 0, roll: -0.08 + 0.05 * k }; }
      const k = (u - 0.72) / 0.28; return { pos: mix([-1.5, 3.5, 6], [-0.8, 2.2, 9], k), at: [0, 9 - k * 4, 27], fov: 55, ap: 0 };
    } };
    const fury = { fn(g, t) {
      const v = g.things.rage.v, a = g.me.p, c = g.actor(S).p, m = mix(a, c, 0.5), yaw = 2.9 + v * 0.4, d = 3.6 - v * 1.2;
      return { pos: [m[0] + Math.sin(yaw) * d, 0.8 + v * 0.3, m[2] + Math.cos(yaw) * d], at: [m[0], 1.4, m[2]], fov: 40 - v * 6, ap: 0.3, roll: 0.03 + v * 0.1, subject: g.me.id, cue: { k: 0.8, spread: 1.4 } };
    } };
    return {
      ...sc,
      cast: { ...sc.cast, ...sleepers, s2: hid('stranger3', 'portal2') },
      init: [{ chaos: 0.35, churn: 0 }, set('works', 0.5, 0), set('grow', 0, 0), hide(S)],
      beats: [
        film(
          place(J, [-5.5, 0.14, 4.5, 0.3]), grow, sfx('groan'), shake(0.3), 0.4,
          set('grow', 1, T.houseGrowSec, { bg: true, ease: 'linear' }), sfx('transform'),
          later(1, sfx('grind'), shake(0.4)), later(2.6, sfx('rise'), shake(0.5), debris([0, 6, 26], 'brick', 14, 0.3)), later(5.6, sfx('grind', null, 0.7)), later(7.4, sfx('settle'), shake(0.3)),
          { until: g => g.things.grow.v >= 1 }, set('grow', 1, 0), 0.8,
          shot(D(2.6, 1.0, 9.5), D(0, 2.6, 0), { to: D(2.2, 1.1, 8.6), dur: 5, fov: 48, ap: 0.2 }),
          set('fdoor', 1, 0.7), sfx('door', 'doorF'), show(S, at(AT.house, 0, 0.3, 0, 0.72)), ghost(S, 1, 0), ghost(S, 0, 0.4),
          walk(S, 'steps', { gait: 'limp', speed: 1.3, direct: true }), later(1.2, set('fdoor', 0, 0.6), sfx('doorClose', 'doorF')), 3.2,
        ),
        { ...b[1], pre: [walk(S, 'steps', { gait: 'limp', direct: true })] },
        film(
          // the doctor comes away from the steps and hears his name
          place(S, P(Q.doc, 2.6)), place(J, [4.4, 0.14, 25.1, 2.6]), mood(S, 'fear'), mood(J, 'angry'), eyes(S, [7, 1.6, 17]),
          talk('confront', {
            1: [eyes(S, [7, 1.6, 17]), on(S, 'ms', { abs: -2.9, h: 0.95, x: -0.35, y: 0.3, push: 0.06, dur: 4, exp: 0.75, cue: { az: -1.2, k: 0.9 } }), after(1.0, look(S, J))],
            2: [place(J, JOHN), turn(S, J), turn(J, S), eyes(S, J), dc('cu', { push: 0.15, dur: 2 }), act(S, 'startle')],
            3: [ots(J, S, { s: 1, h: 0.65 })],
            4: [dc('mcu', { up: 0.1, h: 0.62 }), act(S, 'recoil')],
            5: [place(J, ASIDE), turn(J, S), jn('cu', { a: 0.62, h: 0.5, exp: 0.7, up: -0.06, roll: 0.03 }), act(J, 'point', { at: S })],
            6: [place(J, NEAR), dc('cu', { up: 0.05, h: 0.46 }), look(S, [7, 1.8, 16]), after(1.0, look(S, null))],
            7: [two(J, S, { abs: PI + 0.2, d: 3.4, up: -0.15, drop: 0.12, fov: 26, roll: -0.05, push: 0.12, cue: { spread: 1.3 } }), act(J, 'shove', { at: S })],
            8: [ots(S, J, { s: -1, up: 0.05, h: 0.65 }), act(S, 'lookAround'), look(S, null)],
            9: [jn('cu', { a: 0.5, h: 0.42, y: 0.1, up: -0.08, push: 0.15, dur: 4, roll: 0.04, roll2: 0.1, drift: 1, cue: { az: -1.15, el: 0.35, k: 1.2 } }), strain(J, 0.3), sfx('riser', null, 0.6), pose(S, 'cower')],
          }),
          look(S, null),
        ),
        { ...b[3], cam: fury, drive: 'rage', pre: [pose(S, 'cower')],
          steps: [[fx('ripple', J, 1.5), sfx('tuneCharge'), { actor: [S, { tremble: 1 }] }], [fx('paper', up(Q.doc, 0.3), 1.5), sfx('glassDust', null, 0.5), shake(0.3), debris(up(Q.doc, 0.2), 'stone', 8, 0.08)]] },
        film(
          place(J, NEAR), place(S, DOC), turn(S, J), turn(J, 'thrown'),
          shot([5.6, 1.0, 17.4], [5.2, 1.4, 22.6], { to: [6.2, 1.0, 17.4], at2: [8.8, 1.0, 21.3], dur: 1.4, fov: 50, ap: 0.1, roll: 0.08, cue: false }),
          act(J, 'tuneBurst'), strain(J, 0), hold(S), { actor: [S, { tremble: 0 }] }, shake(T.rageShake + 0.2), flash(0.25, 0xc8dcff), { slowmo: 0.5 },
          fx('shockwave', J, 2.5, { dir: [0.95, 0, -0.3] }), fx('dust', up(Q.doc, 0.2), 3), set('blast', 1, 0.8, { bg: true, ease: 'out' }),
          pose(S, 'dazed'), show('specs'), show('bag'),
          g => { g.things.specs.pos = up(Q.doc, 1.5); g.things.bag.pos = up(Q.doc, 0.7); },
          shift('specs', SPECS, 0.9, { arc: 1.2, bg: true, ease: 'linear', yaw: 5 }), shift('bag', BAG, 0.8, { arc: 0.8, bg: true, ease: 'linear' }),
          glide(S, 'thrown', T.throwSec, { arc: 0.9, ease: 'out', land: true }),
          act(S, 'knockdown'), sfx('bodyFall', S), fx('dust', 'thrown', 1.5), fx('splash', 'thrown', 0.6), 0.9,
          set('rage', 0, 0), set('blast', 0, 0),
          place(S, 'thrown', { pose: 'sitGround' }), turn(S, J),
          talk('thrown', {
            // low, past John's coat, to the doctor under the lamp
            1: [place(J, [STAND[0], 0.14, STAND[1], 0]), turn(J, S), turn(S, J), shot(LOW, LOWAIM, { to: mix(LOW, LOWAIM, 0.04), dur: 6, fov: LOWFOV, ap: 0.3, focus: 3.7, subject: S, cue: { az: -1.2, el: 0.5, k: 1.0 } })],
            2: [tall('cu', { up: -0.15 }), act(J, 'gasp'), mood(J, 'confused')],
          }),
        ),
        b[5],
        film(
          place(J, HEAR), turn(J, S), turn(S, J),
          talk('explain', {
            1: [ots(S, J, { s: 1, h: 0.7, back: 0.9 }), act(S, 'reach', { at: J })],
            2: [bgc('tw1', { h: 120, twist: 1.2 }, 8), bgc('tw0', { h: 110, twist: -0.8 }, 8), shot([6.0, 0.7, 17.5], up(Q.thrown, 1.2), { to: [5.8, 0.8, 17.2], at2: [30, 20, 50], dur: 6, fov: 55, ap: 0.1, cue: false })],
            3: [on(S, 'cu', { to: J, a: 0.55, h: 0.48, up: 0.28, push: 0.12, roll: -0.05, exp: 0.8, cue: { az: 1.3, el: 0.45, k: 0.85 } })],
            4: [ots(S, J, { s: -1, h: 0.7, back: 1.1, up: -0.15, edge: 1.4, fit: false, exp: 0.8 }), act(S, 'reach', { at: J })],
          }),
        ),
        { ...b[7], cam: two(J, S, { abs: 2.9, d: 4.0, up: 0.1, drop: 0.2, fov: 32, cue: { spread: 1.4 } }), opts: [
          { ...b[7].opts[0], cmds: cmds(talk('refuse', { 1: [tall('cu', { a: 0.5, up: -0.4 }), act(J, 'shake')], 2: [on(S, 'cu', { to: J, a: 0.5, up: 0.3, push: 0.15 })] })) },
          { ...b[7].opts[1], cmds: cmds(tall('cu', { a: 0.4, up: -0.2, push: 0.12, dur: 3 }), b[7].opts[1].cmds) },
        ] },
        film(
          keep(b[8].cmds, 'clue'), pose(S, 'kneel'), turn(S, 'specs'), place(J, [6.5, 0.14, 20.5, 1.5]),
          talk('glasses', { 1: [shot([8.3, 0.45, 19.6], up(Q.thrown, 0.9), { to: [8.45, 0.47, 19.8], dur: 5, fov: 40, ap: 0.6, subject: S }), act(S, 'reach')] }),
          sfx('creak', 'pdoor'), turn(J, 'pdoor'), on(J, 'cu', { to: 'pdoor', a: 0.5, push: 0.1, dur: 2 }), act(J, 'startle'), 1.1,
          '#gate', open(), 1.6,
          show('hand', at(AT.gate, 0, -3.5)), show('s1', at(AT.gate, -0.4, -5)), show('s2', at(AT.gate, 0.4, -6)),
          path('hand', ['portal'], { gait: 'glide', speed: 1.8, yaw: PI + 1.0 }), path('s1', [G(-0.3, 0, 0.5), 'portal2'], { gait: 'glide', speed: 2.2, yaw: PI + 1.0 }), path('s2', [G(0.3, 0, 0.5), G(-1.4, 0, 1.6)], { gait: 'glide', speed: 2.2, yaw: PI + 1.0 }),
          music('chase'), 2.2,
          place(J, [1.0, 0, 16.5, PI]),
        ),
        { ...b[9], via: ['via1', 'via2'], r: 6, pre: [walk('hand', [2.4, 0.14, 20.6], { speed: 1.6 }), walk('s2', [4.8, 0, 18.6], { speed: 1.6 })],
          each: [[bgc('mv0', { h: 30 }, 5), sfx('rise', [-10, 2, -14], 0.7), fx('riseDust', [-8, 0, -14], 4), shake(0.3)], [bgc('mv1', { h: 34, morph: 1 }, 5), sfx('groan', [10, 2, -24], 0.7), debris([8, 10, -24], 'stone', 10, 0.3)]] },
      ],
    };
  },

  'goodwins/lie': sc => {
    const S = 'schreber', K = P(Q.thrown, -1.9), M = [8.6, 0.14, 20.8, 1.2];
    const wide = shot([4.5, 1.2, 16.5], [9.4, 1.6, 21.5], { to: [5.0, 1.25, 17.0], dur: 10, fov: 32, ap: 0.2, cue: false });
    return {
      ...sc,
      cast: { schreber: ['schreber', K, 'kneel'], hand: ['hand', M], s1: ['stranger', [11.6, 0.14, 21.6, -2.0]], s2: ['stranger3', [12.6, 0.14, 20.6, -1.8]], z4: ['man2', 'cabSeat', { pose: 'sitDrive', fixed: true }] },
      init: [show('pdoor'), set('pdoor', 1, 0), show('bag'), g => { g.things.bag.pos = [10.5, 0.15, 21.9]; }],
      beats: [{ ...sc.beats[0], points: [{ ...sc.beats[0].points[0], cam: wide, cmds: cmds(
        turn(S, 'hand'), turn('hand', S),
        talk('lie', {
          1: [ots(S, 'hand', { s: 1, h: 0.58, back: 0.9, edge: 1.2, exp: 0.6, cue: { az: 1.3, el: 0.4, k: 0.8 } }), act(S, 'shake')],
          2: [on('hand', 'cu', { to: S, a: 0.55, h: 0.56, y: 0.05, up: -0.15, roll: -0.04, exp: 0.6, cue: { az: 1.2, el: 0.1, k: 0.9, rig: { key: 1.5, shadow: 0.5, soft: 1.6 } } }), look('hand', [12, 1.8, 16]), after(1.6, look('hand', null))],
          3: [on(S, 'cu', { to: 'hand', a: -0.5, up: 0.3, push: 0.1 }), act(S, 'sigh')],
        }),
        look('hand', null),
        // Mr Hand leads them off, the others under the lamp behind him
        place('hand', off(-0.55, 2.9)), place('s1', off(0.3, 5.4)), place('s2', off(-0.15, 4.8)),
        shot(OFF, OFFAIM, { to: mix(OFF, OFFAIM, -0.08), dur: 4, fov: OFFFOV, ap: 0.3, focus: 2.6, ref: 2788, subject: 'hand', cue: { az: 1.2, el: 0.1, k: 1.0, rig: { key: 1.4, shadow: 0.5 } } }),
        path('hand', [off(-0.8, 1.4), G(0, 0, 3), G(0, 0, -5)], { gait: 'glide', speed: 0.9 }), path('s1', [G(-0.3, 0, 3), G(-0.3, 0, -5)], { gait: 'glide', speed: 1.6 }), path('s2', [G(0.4, 0, 3), G(0.4, 0, -5)], { gait: 'glide', speed: 1.6 }),
        pose(S), hide('bag'), hold(S, 'doctorBag'), path(S, [G(0, 0, 3), G(0, 0, -5)], { gait: 'limp', speed: 1.6 }), 2.2,
        // nearer, as the last of them goes in
        place('hand', at(AT.gate, 0, -2)), place('s1', at(AT.gate, -0.3, 0.5)), place('s2', at(AT.gate, 0.4, 1.5)), place(S, at(AT.gate, 0.2, 3.6, PI)),
        shot(G(-3.5, 1.3, 8.5), G(0, 1.5, 0), { to: G(-3, 1.35, 7.8), dur: 6, fov: 34, ap: 0.2, cue: false }),
        path('hand', [G(0, 0, -6)], { gait: 'glide', speed: 1.8 }), path('s1', [G(-0.3, 0, -6)], { gait: 'glide', speed: 1.8 }), path('s2', [G(0.4, 0, -6)], { gait: 'glide', speed: 1.8 }), path(S, [G(0.2, 0, -5)], { gait: 'limp', speed: 1.7 }),
        4.2, hide(['hand', 's1', 's2', S]), shut(), 0.6,
      ) }] }],
    };
  },
};

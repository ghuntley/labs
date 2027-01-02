// Staging beneath and on top of the Shell Beach sign.
import { cam, set, ease, sfx, fx, act, pose, place, face, hold, walk, move, show, hide, side, post, shake, flash, music, debris, glide, say } from '../../../core/dsl.js';
import { edit, shot, C, cuts, handheld } from '../stage.js';
import { ROOF } from '../billboard.js';

const { Y, D, SZ, piv } = ROOF;
const at = (x, y, z) => [x, D + y, z];
const on = (x, z, yaw = 0) => [x, D, z, yaw];
const [mx, mz] = ROOF.mid, [hx, hz] = ROOF.hand, [ax, az] = ROOF.p1, [qx, qz] = ROOF.quick, [jx, jz] = ROOF.me, [cx, cz] = ROOF.clips;

// John and Mr. Hand face each other along the foot of the sign.
const johnFace = shot(at(mx - 1.25, 1.62, mz + 0.55), at(mx, 1.62, mz), 32, { ap: 0.5 });
const handFace = shot(at(hx + 1.3, 1.55, hz + 0.5), at(hx, 1.68, hz), 32, { ap: 0.5 });
const handLow = shot(at(hx + 1.5, 0.9, hz + 0.8), at(hx, 1.65, hz), 40, { roll: -0.08, ap: 0.4 });
const wide = shot(at(-1.5, 1.0, 7.5), at(-1.5, 3.6, SZ), 52, { push: 0.8 });
const lurk = shot(at(mx + 0.6, 0.7, mz + 1.9), at(hx + 0.6, 1.25, hz), 40, { roll: 0.05, push: 0.2 });
const overJohn = shot(at(mx + 0.9, 1.75, mz + 0.6), at(hx, 1.6, hz), 34, { ap: 0.4 });

// Keeps both John and what he is forcing in frame, from out in front of the sign.
const both = (target, o = {}) => { let st; return { dur: 6, fn(g, t) {
  const p = g.me.p, m = [(p[0] + target[0]) / 2, (p[1] + 1.3 + target[1]) / 2, (p[2] + target[2]) / 2];
  if (!st || t < st.t) st = { m, t };
  st.t = t; for (let i = 0; i < 3; i++) st.m[i] += (m[i] - st.m[i]) * 0.08;
  const span = Math.hypot(p[0] - target[0], p[2] - target[2]), d = (o.d || 5) + span * 0.6;
  return { pos: [st.m[0] + (o.dx || 0), D + (o.up || 2.5), Math.max(st.m[2] + d, 1)], at: st.m, fov: o.fov || 48, ap: 0.15, roll: o.roll || 0 };
} }; };

export default {
  'billboard/roof': edit((e, s) => {
    s.secrets = s.secrets.map(q => ({ ...q, at: [7.6, D, -3.6] }));
    e.beat(0).cmds = [cam('main'), sfx('creak', 'arm', 0.7), 2.6, sfx('wind', null, 0.5), 1.6, C([-1.5, Y + 1.2, 8.6], [3.5, Y + 1.6, 6.2], 50, { push: 0.4, dur: 3 }), walk('me', [1.2, Y, 5.6], { gait: 'walk' }), 2.0];
    e.set(1, { via: [[-2.2, Y, 5], 'land', 'deck'] });

    e.beat(2).cmds.unshift(place('me', on(-1, 3.55, 0)));
    e.cover('view', { 1: cuts([3.2, 'city'], [6, shot(at(-0.2, 1.7, 5.2), at(-1, 1.6, 3.6), 34, { ap: 0.5 })]) });

    // the clippings
    e.item('mid', (c, it) => {
      it.act = null;
      const clue = c.find(x => x?.clue);
      return [place('me', on(mx, mz, 0.2)), cam(shot(at(mx + 0.9, 1.6, mz + 1.7), at(mx, 1.4, mz), 38)), act('me', 'reach'), sfx('cloth'), 0.7, sfx('tear'), sfx('paper'), hold('me', 'papers'), pose('me', 'examine'), music('dread'),
        say('clippings:1-2', { on: { 1: [cam(shot(at(mx + 0.9, 1.7, mz + 1.5), at(mx, 1.45, mz + 0.15), 38, { ap: 0.45 }))], 2: [cam(shot(at(mx + 0.3, 1.6, mz + 1.0), at(mx, 1.64, mz), 30, { ap: 0.55, roll: 0.06 })), { vision: 'a1clips', inset: true }, side(3.2, { vision: null })] } }),
        { vision: null }, clue,
        cam(shot(at(cx + 0.3, 0.75, cz + 0.75), at(cx, 0, cz), 42, { ap: 0.4 })), hold('me'), show('clips'), sfx('paper'), 1.1,
        place('me', on(mx, mz, 0.2), { pose: 'kneel' }), post({ dread: 0.7 }), ease('gloom', 0.5, 2),
        say('clippings:3', { on: { 1: [cam(shot(at(mx + 0.7, 2.3, mz + 1.5), at(mx, 1.0, mz + 0.2), 38, { roll: 0.1, push: 0.3 }))] } })];
    });

    // Mr. Hand
    e.before({ show: 'hand' }, cam(lurk));
    e.cover('hand:1', { 1: cuts([1.8, lurk], [5, handFace]) });
    e.after({ face: ['me', 'hand'] }, place('me', on(mx, mz, -Math.PI / 2)), act('me', 'startle'));
    e.cover('hand:2-3', { 1: johnFace, 2: cuts([2.2, wide], [5, overJohn]) });
    e.before('hand:4', cam(handLow), ease('gloom', 1, 1), 0.5);
    e.cover('hand:4', { 1: shot(at(hx + 1.0, 1.6, hz + 0.3), at(hx, 1.7, hz), 30, { ap: 0.55, push: 0.25, dur: 3 }) });
    e.set(5, { cam: handheld(shot(at(mx - 1.5, 1.35, mz + 1.0), at(mx, 1.55, mz), 36, { to: at(mx - 1.0, 1.5, mz + 0.6), dur: 5, roll: 0.04, roll2: 0.12, ap: 0.5 }), 1.5) });

    e.after({ beam: null }, ease('gloom', 0, 0.6));
    e.cover('resist', { 1: [shot(at(mx - 1.1, 1.2, mz + 0.5), at(mx, 1.65, mz), 36, { roll: -0.06, ap: 0.5 }), pose('me', 'tuneStrain')] });
    e.swap({ move: ['hand', 'p1'] }, [pose('me'), cam(shot(at(1.5, 3.2, 5.5), at(ax + 1, 0.6, az - 1), 50)), hold('hand', 'knife'), move('hand', 'p1', { gait: 'run' }), face('hand', 'me')]);
    e.drop(0.6);
    e.set(7, { to: 0.45, cam: both(at(ax, 0.5, az), { up: 3.4, d: 4.5, dx: 1.5 }) });

    // the fall
    const b8 = e.beat(8), clue8 = b8.cmds.find(x => x?.clue);
    b8.cmds = [cam(shot(at(ax + 3.2, 2.6, az + 3.4), at(ax, 0.2, az), 46, { roll: 0.06 })), place('hand', 'p1'), set('planks1', 1, 0), debris('planks1', 'wood', 20), fx('splinters', 'planks1', 1.5), fx('dust', at(ax, 0, az), 1.5), shake(0.5),
      act('hand', 'fallBack'), glide('hand', [ax, Y, az], 0.7, { ease: 'in' }), hide('hand'), hold('hand'), sfx('bodyFall'), fx('dust', [ax, Y + 0.5, az], 1.5), 0.5,
      place('quick', on(5.5, -2.6, -1.4)), face('quick', 'me'), say('fall', { on: { 1: [cam(shot(at(4.1, 1.5, -1.9), at(5.5, 1.65, -2.6), 34, { ap: 0.5, roll: 0.06 }))] } }), clue8];

    const f = e.beat(9); f.traps[0].cmds = [set('planks2', 1, 0), debris('planks2', 'wood', 20), fx('dust', 'planks2', 1.5), hide('wall'), sfx('bodyFall')];

    // the arm
    e.beat(10).cmds = [place('quick', 'underArm'), place('me', on(jx, jz, 2.2)), face('quick', 'me')];
    e.set(11, { cam: both([piv[0] - 1, D + 4, SZ], { up: 1.6, d: 5, dx: -2.5, fov: 58, roll: 0.05 }), steps: [[sfx('groan', 'arm'), fx('sparks', piv, 1.5)], [sfx('grind', 'arm'), fx('sparks', piv, 2)]] });
    const b12 = e.beat(12), clue12 = b12.cmds.find(x => x?.clue);
    const lie = at(qx - 1.4, 0, qz + 1.2), head = [lie[0] + 0.7, D + 0.25, lie[2]];
    b12.cmds = [cam(shot(at(-3.5, 1.0, 1.5), at(1.0, 2.6, SZ), 55, { roll: -0.07, push: 0.4, dur: 2 })), { slowmo: 0.8 }, place('quick', on(qx, qz, -Math.PI / 2)),
      set('strike', 1, 0.35, { ease: 'in' }), sfx('crash'), sfx('woodBreak', piv), shake(0.8), fx('splinters', at(qx, 1.6, qz), 2), fx('sparks', piv, 3), debris(at(qx, 1.8, qz - 0.3), 'wood', 12),
      act('quick', 'knockdown', { hold: true }), ease('arm', 0, 2), ease('strike', 0.6, 2.5), glide('quick', lie, 0.5, { land: true }), 0.9, place('quick', [...lie, -Math.PI / 2], { pose: 'lie' }),
      cam(shot([head[0] + 0.6, D + 1.5, head[2] + 1.6], [head[0] - 0.2, head[1], head[2]], 42, { ap: 0.4, push: 0.3 })), 0.4,
      fx('alienDeath', head, 1, { color: 0x60a0ff }), sfx('alienSqueal'), flash(0.4, 0x80b0ff), shake(0.4), 1.8,
      place('sleep', on(-6.8, -2.4, 1.2), { pose: 'nervous' }), cam(shot(at(-5.0, 1.15, -1.6), at(-6.8, 0.95, -2.4), 38, { ap: 0.45 })), act('sleep', 'recoil'), 1.1,
      place('me', on(jx, jz, 2.2)), say('creature:1', { on: { 1: [cam(shot(at(jx + 1.0, 1.5, jz - 0.9), at(jx, 1.62, jz), 34, { ap: 0.5, roll: 0.05 })), pose('me', 'nervous')] } }), clue12, pose('me'),
      ease('gloom', 0.8, 1), face('me', 'flee')];
    e.set(13, { pre: [side(0.3, sfx('hiss', 'arm'), fx('sparks', piv, 2), 1.2, fx('sparks', piv, 1.5))] });
  }),
};

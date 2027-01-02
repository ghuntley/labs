// Staging in Bumstead's apartment.
import { cam, set, sfx, act, pose, place, hold, show, say, music } from '../../../core/dsl.js';
import { edit, shot, cuts } from '../stage.js';
import { FLAT } from '../flat.js';

const [px, pz] = FLAT.play, [bx, , bz] = FLAT.board, [tx, ty, tz] = FLAT.phone, [sx, sz] = FLAT.shelf;
const P = (x, y, z) => [px + x, y, pz + z];
const hands = shot(P(0.8, 1.5, 1.6), P(0.1, 1.35, 0.3), 36, { ap: 0.5 });
const profile = shot(P(1.5, 1.72, 0.1), P(0, 1.68, 0.05), 30, { ap: 0.55, push: 0.2 });

export default {
  'inspector/flat': edit(e => {
    e.beat(0).cmds = [cam(shot([sx - 0.75, 1.42, sz - 0.1], [sx - 0.15, 1.36, sz - 0.45], 34, { to: [sx - 0.75, 1.42, sz + 0.25], at2: [sx - 0.15, 1.34, sz + 0.05], dur: 4, ap: 0.5 })), 3.2];
    e.set('rhythm', { cam: 'wide', cues: [[0.3, cam(hands)], [0.5, cam(shot(P(-1.6, 1.2, 2.4), P(0, 1.3, 0), 40, { push: 0.4, dur: 5 }))], [0.72, cam(profile)]] });
    e.beat(2).cmds = [hold('me'), show('accordion'), pose('me'), place('me', [px - 0.3, 0, pz + 0.9, -1.2]), music('investigation')];

    e.item('photos', (c, it) => { it.act = null; return [place('me', [bx + 1.5, 0, bz - 0.2, -Math.PI / 2]),
      say('photos', { on: { 1: [cam(cuts([3.4, 'photos'], [6, shot([bx + 0.75, 1.75, bz + 0.75], [bx + 1.5, 1.7, bz - 0.2], 32, { ap: 0.55 })]))] } }), c.find(x => x?.clue)]; });
    e.item('shelf', (c, it) => { it.act = null; return [place('me', 'shelf'), cam(shot([sx - 2.0, 1.6, sz + 1.3], [sx - 0.4, 1.4, sz], 40)), act('me', 'reach'), 0.8, ...c]; });

    e.item('phone', (c, it) => { it.act = null; return [{ hush: true }, place('me', [tx - 0.7, 0, tz - 0.1, 1.9]), cam(shot([tx - 0.6, ty + 0.35, tz - 0.45], [tx, ty + 0.08, tz], 36, { ap: 0.5 })), 0.4,
      sfx('phonePick'), set('phone', 1, 0.1), hold('me', 'phone'), place('me', [tx - 0.8, 0, tz - 0.1, -2.2], { pose: 'holdPhone' }),
      say('ring', { on: { 1: [cam(shot([tx - 1.5, 1.62, tz - 1.25], [tx - 0.8, 1.68, tz - 0.1], 32, { ap: 0.55, push: 0.15 }))] } }), 1.0, pose('me'), hold('me'), set('phone', 0, 0)]; });
  }),
};

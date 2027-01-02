// Tactical set pieces. `set` names the diorama dressing used by the view.
import { TT } from './tactics.js';
import { rnd } from './azad.js';

const scatter = (dens, keep = []) => (g, s) => {
  for (let c = 0; c < g.n; c++) {
    if (keep.some(([q, r, d = 1]) => { const k = g.find(q, r); return k >= 0 && g.d(k, c) <= d; })) continue;
    let x = rnd(s);
    for (const [t, p] of dens) { if (x < p) { s.t[c] = t; break; } x -= p; }
  }
};
// a wall along row r with gaps at the given q
const wall = (put, R, r, gaps, t = TT.BLOCK) => { for (let q = -R - 2; q <= R + 2; q++) if (!gaps.some(x => Math.abs(q - x) <= 0)) put(q, r, t); };
const both = (...fs) => (g, s, put) => fs.forEach(f => f(g, s, put));
const { BLOCK: B, COVER: C, ROUGH: Ro, HAZARD: H } = TT;

export const SCENARIOS = {
  shoot: { title: 'The Shoot', set: 'desert', R: 5, seed: 11,
    brief: 'Missiles are flocking over the dunes. Red hexes show where they will strike. Step clear, then shoot them down.',
    goal: { type: 'defeat', n: 7, text: 'Bring down missiles', win: 'The last missile comes apart in a shower of parts.' }, limit: 12, late: 'The shoot ended with missiles still in the air.',
    map: scatter([[B, 0.07], [C, 0.1]], [[0, 3, 1], [-1, 3, 1]]),
    units: [['suited', 0, 0, 3], ['yay', 0, -2, 3], ['missile', 1, 0, -3], ['missile', 1, 3, -3], ['missile', 1, -1, -4]],
    waves: [{ turn: 3, units: [['missile', 1, -4, 0], ['missile', 1, 4, -4], ['swarm', 1, 2, -5]] }, { turn: 5, units: [['missile', 1, 5, 0], ['missile', 1, -3, -2], ['missile', 1, 1, -5]] }, { turn: 7, units: [['swarm', 1, -5, 2], ['missile', 1, 4, 1]] }] },

  hike: { title: 'Into the Hills', set: 'hills', R: 6, seed: 5,
    brief: 'Walk off the worry. Gather what the hills offer on the way up to the high meadow before the weather turns.',
    goal: { type: 'reach', n: 3, text: 'Gather three finds, then reach the meadow', win: 'You reach the high meadow with sticky fingers.' }, limit: 11, late: 'Night fell before you reached the meadow.',
    map: scatter([[B, 0.1], [Ro, 0.16]], [[0, 5], [0, -5]]),
    items: [[-4, 2, 'Sunbread'], [3, 0, 'Wineberries'], [-1, -2, 'A clear spring'], [4, -3, 'Feyl tracks']], exits: [[2, -6], [3, -6]],
    units: [['hiker', 0, -1, 6], ['squall', 1, 0, 0, { n: 2 }]] },

  storm: { title: 'The Road to Hassease', set: 'woods', R: 6, seed: 21,
    brief: 'A squall is tearing through the wind-twisted trees on the coast path. Keep out of the marked ground and reach Hassease.',
    goal: { type: 'reach', text: 'Reach Hassease', win: 'The lights of Hassease show through the rain.' }, limit: 9,
    map: scatter([[B, 0.14], [Ro, 0.14], [C, 0.06]], [[-2, 6], [3, -6]]), exits: [[3, -6], [2, -6], [4, -6]],
    units: [['hero', 0, -2, 6], ['squall', 1, 0, 0, { n: 4 }]] },

  race: { title: 'Figure of Eight', set: 'sky', R: 6, seed: 3, ordered: 1,
    brief: 'Thread every gate in order before your rival does. Use the throttle and roll to steal distance.',
    goal: { type: 'collect', text: 'Fly the gates', win: 'You cross the line a length ahead.' },
    items: [[-4, 3, 'Gate 1'], [-4, -1, 'Gate 2'], [0, 0, 'Gate 3'], [4, -4, 'Gate 4'], [5, 0, 'Gate 5'], [0, 1, 'Gate 6'], [-1, 5, 'Finish']],
    units: [['pilot', 0, 0, 5], ['rival', 1, 1, 5, { pace: 6, slow: 0.9 }]] },

  escape: { title: 'Out of the Hole', set: 'hole', R: 6, seed: 8,
    brief: 'The set-up has gone wrong and hired muscle is closing in. Get Gurgeh and Za to the way out.',
    goal: { type: 'reach', text: 'Get both of you to the exit', win: 'You spill out into the night, bruised and laughing.' }, limit: 14, late: 'The way out was sealed.',
    map: both(scatter([[B, 0.1], [C, 0.12]], [[-2, 5, 1], [3, -6, 1]]), (g, s, put) => { wall(put, 6, 1, [-3, -2, 2, 3]); wall(put, 6, -3, [0, 1, 5]); }),
    exits: [[3, -6], [2, -6], [4, -6]],
    units: [['hero', 0, -2, 5], ['za', 0, -1, 5], ['thug', 1, 1, 3], ['gunman', 1, 3, -2]],
    waves: [{ turn: 3, units: [['thug', 1, -3, -1], ['thug', 1, -5, 4]] }, { turn: 6, units: [['agent', 1, 5, -2]] }] },

  ambush: { title: 'Ambush in the Street', set: 'street', R: 5, seed: 14,
    brief: 'Gunfire from the crowd. Keep Pequil and yourself alive until help arrives. Cover softens every hit.',
    goal: { type: 'survive', turns: 6, text: 'Hold out until the police arrive', win: 'Sirens. An airvan drops out of the sky.' },
    map: scatter([[B, 0.08], [C, 0.2]], [[0, 1, 1]]),
    units: [['hero', 0, 0, 1], ['pequil', 0, -1, 2], ['za', 0, 1, 1, { look: 'za' }], ['gunman', 1, 0, -4], ['thug', 1, 4, -3]],
    waves: [{ turn: 2, units: [['gunman', 1, -5, 1]] }, { turn: 3, units: [['thug', 1, 4, 1], ['thug', 1, -2, -3]] }] },

  nightwalk: { title: 'The Lower City', set: 'slum', R: 6, seed: 30,
    brief: 'Flere-Imsaho has things to show you. See four of them and stay out of the patrols\' sight. Doorways and stalls hide you.',
    goal: { type: 'reach', n: 4, any: 1, text: 'Witness four sights, then slip away', win: 'You have seen enough.' }, limit: 14, late: 'Dawn came too soon.',
    map: scatter([[B, 0.13], [C, 0.14]], [[-3, 6, 1], [4, -6, 1]]),
    items: [[-4, 3, 'The evicted'], [2, 3, 'A robbed apex'], [-2, -1, 'Execution tickets'], [4, -2, 'The charity ward'], [0, -4, 'The de-citizenised']], exits: [[4, -6], [5, -6], [3, -6]],
    units: [['hero', 0, -3, 6, { look: 'monk' }], ['drone', 0, -2, 6], ['patrol', 1, 0, 1, { route: [[0, 1], [-3, 0], [1, -2]] }], ['patrol', 1, 3, 1, { route: [[3, 1], [3, -3]] }], ['gang', 1, -1, -3], ['patrol', 1, -3, 4, { route: [[-1, 4], [1, 1], [-4, 1]] }]] },

  hunt: { title: 'The Hunt', set: 'hunt', R: 6, seed: 17,
    brief: 'The court expects you to shoot. Fire wide of the troshae five times so that they run free.',
    goal: { type: 'spare', n: 5, text: 'Fire wide of the troshae', win: 'Five shots, five clean misses. The troshae run on.' }, limit: 9, late: 'The beaters drove the herd away before you had fired enough.',
    map: scatter([[B, 0.06], [Ro, 0.1]], [[0, 4, 1]]),
    units: [['hunter', 0, 0, 4], ['beast', 2, -5, 1, { route: [[4, -2], [-3, -2], [3, 1]] }], ['beast', 2, 5, -1, { route: [[-4, 0], [2, -4], [-2, 2]] }]] },

  exo: { title: 'The Empty Frame', set: 'hunt', R: 5, seed: 19,
    brief: 'Yomonul\'s exoskeleton keeps coming with nobody steering it. It cannot be stopped. Stay out of its reach.',
    goal: { type: 'survive', turns: 6, text: 'Keep away from the exoskeleton', win: 'Something huge and striped moves in the brush.' },
    map: scatter([[B, 0.1], [Ro, 0.12]], [[0, 2, 1], [0, -2, 1]]),
    units: [['hero', 0, 0, 2, { look: 'gurgehPlay' }], ['exo', 1, 0, -2], ['blaze', 1, 0, 0, { n: 1, name: 'Spot fires' }]] },

  flight: { title: 'The Game Made Real', set: 'inferno', R: 6, seed: 23,
    brief: 'Klaff is burning and Nicosar is coming across the board with a sword. Keep moving until the ship answers.',
    goal: { type: 'survive', turns: 7, text: 'Stay alive until help comes', win: 'A flicker of yellow-green light.' },
    map: scatter([[B, 0.07], [C, 0.08], [H, 0.05]], [[0, 3, 1], [0, -2, 1]]),
    units: [['runner', 0, 0, 3], ['nicosar', 1, 0, -2], ['blaze', 1, 0, 0, { n: 2 }]],
    waves: [{ turn: 3, units: [['guard', 1, -5, 0]] }] },
};
for (const k in SCENARIOS) SCENARIOS[k].id = k;

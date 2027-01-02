// How each character carries itself.
import { CHARACTERS } from '../core/ids.js';

// weight: heaviness of the gait. bounce, sway, swing, stride, cadence scale the walk.
// stoop: resting forward bend. chest: resting puff. energy scales gestures. wide: stance.
const BASE = { weight: 1, bounce: 1, sway: 1, swing: 1, stride: 1, cadence: 1, stoop: 0.03, chin: 0, energy: 1, wide: 0.03, out: 0, idle: 'plain', fidgets: ['look', 'shift', 'scratch', 'stretch', 'face', 'shake'], talk: 'plain', stiff: 0, lead: 1 };

const S = {
  ogre: { weight: 1.6, bounce: 0.8, sway: 1.8, swing: 0.9, cadence: 0.9, stoop: 0.1, wide: 0.08, out: 0.04, energy: 0.9, idle: 'heavy', fidgets: ['scratch', 'belly', 'shift', 'look', 'stretch', 'shake', 'yawn'], talk: 'gruff', lead: 3 },
  hero: { weight: 0.95, stoop: -0.03, chin: -0.04, idle: 'easy', fidgets: ['hair', 'shift', 'look', 'dust', 'shake'], talk: 'plain', lead: 3 },
  lady: { weight: 0.9, sway: 1.2, swing: 0.8, stride: 0.85, stoop: -0.02, wide: -0.02, idle: 'poised', fidgets: ['shift', 'look', 'clasp', 'dust'], talk: 'poised', lead: 0 },
  ogress: { weight: 1.2, sway: 1.3, swing: 0.9, stride: 0.9, stoop: 0.02, idle: 'poised', fidgets: ['hips', 'shift', 'look', 'stretch', 'dust'], talk: 'poised', lead: 0 },
  cat: { weight: 0.6, bounce: 1.2, sway: 1.5, swing: 1.1, stoop: -0.06, chin: -0.08, wide: 0.1, out: 0.08, energy: 1.25, idle: 'swagger', fidgets: ['hat', 'hips', 'look', 'claws'], talk: 'suave', lead: 3 },
  prince: { weight: 0.95, sway: 1.2, swing: 1.1, stoop: -0.08, chin: -0.1, energy: 1.2, idle: 'preen', fidgets: ['hair', 'hips', 'nails', 'dust'], talk: 'grand', lead: 3 },
  fairy: { weight: 0.7, bounce: 1.2, stoop: -0.04, chin: -0.05, energy: 1.15, idle: 'prim', fidgets: ['look', 'clasp'], talk: 'prim', lead: 1, float: true },
  king: { weight: 1.2, bounce: 1.1, sway: 1.4, stride: 0.8, cadence: 1.15, stoop: -0.05, chin: -0.06, energy: 1.1, idle: 'fussy', fidgets: ['fuss', 'shift', 'look', 'face'], talk: 'fussy', lead: 2 },
  queen: { weight: 0.9, sway: 0.8, swing: 0.6, stride: 0.8, stoop: -0.05, chin: -0.06, energy: 0.8, idle: 'regal', fidgets: ['look', 'shift'], talk: 'poised', lead: 0 },
  cookie: { weight: 0.4, bounce: 2.2, sway: 1.4, swing: 1.4, cadence: 1.1, energy: 1.4, out: 0.25, wide: 0.1, idle: 'perky', fidgets: ['hop', 'look', 'hips'], talk: 'lively', stiff: 0.5 },
  puppet: { weight: 0.6, bounce: 1.5, sway: 1.2, swing: 1.2, energy: 1.2, out: 0.12, idle: 'loose', fidgets: ['shift', 'look', 'fuss'], talk: 'lively', stiff: 0.7 },
  wolf: { weight: 1.1, stoop: 0.14, swing: 0.6, energy: 0.6, idle: 'slouch', fidgets: ['scratch', 'yawn', 'shift', 'stretch'], talk: 'flat' },
  pig: { weight: 1.1, bounce: 1.5, sway: 2, swing: 1.1, cadence: 1.15, out: 0.1, wide: 0.1, energy: 1.2, idle: 'perky', fidgets: ['belly', 'look', 'hop'], talk: 'lively' },
  mouse: { weight: 0.4, bounce: 1.6, cadence: 1.2, energy: 1.3, out: 0.15, idle: 'perky', fidgets: ['look', 'sniff'], talk: 'lively' },
  giant: { weight: 3, bounce: 0.7, sway: 2.2, swing: 0.8, cadence: 0.8, stoop: 0.06, wide: 0.12, out: 0.2, energy: 0.9, idle: 'heavy', fidgets: ['look', 'shift'], talk: 'gruff', stiff: 0.6, lead: 3 },
  guard: { weight: 1.3, bounce: 0.7, sway: 0.8, swing: 0.8, stoop: -0.04, chin: -0.04, wide: 0.1, energy: 0.8, idle: 'attention', fidgets: ['shift', 'look'], stiff: 0.4, lead: 2 },
  brute: { weight: 1.5, sway: 1.6, bounce: 0.8, wide: 0.12, out: 0.1, stoop: 0.06, energy: 0.8, idle: 'heavy', fidgets: ['shift', 'knuckles'], talk: 'gruff', lead: 2 },
  heavy: { weight: 1.35, sway: 1.6, bounce: 0.9, wide: 0.08, out: 0.06, idle: 'heavy', fidgets: ['belly', 'shift', 'look', 'scratch', 'yawn'], lead: 2 },
  small: { weight: 0.7, bounce: 1.5, sway: 1.4, cadence: 1.1, energy: 1.2, out: 0.06, idle: 'perky', fidgets: ['look', 'shift', 'hop', 'scratch', 'shake'], talk: 'lively' },
  man: { lead: 2 },
  woman: { weight: 0.9, sway: 1.2, swing: 0.8, stride: 0.88, wide: -0.01, idle: 'poised', talk: 'poised', lead: 0 },
  showy: { energy: 1.4, bounce: 1.3, talk: 'grand', idle: 'preen', lead: 1 },
};

const OF = { puss: 'cat', charming: 'prince', godmother: 'fairy', harold: 'king', lillian: 'queen', gingy: 'cookie', pinocchio: 'puppet', wolf: 'wolf', pig: 'pig', mouse: 'mouse',
  mongo: 'giant', guard: 'guard', henchman: 'brute', cyclops: 'brute', treant: 'brute', doris: 'heavy', reporter: 'showy', herald: 'guard', hook: 'prince', elf: 'small', tiny: 'cookie' };
// Captured gait set per style (g_<set>_walk, _run, _sprint).
const GAIT = { ogre: 'ogre', hero: 'hero', lady: 'lady', ogress: 'ogress', cat: 'cat', prince: 'prince', fairy: 'queen', king: 'king', queen: 'queen', cookie: 'cookie', puppet: 'puppet',
  wolf: 'wolf', pig: 'pig', mouse: 'cookie', giant: 'giant', guard: 'guard', brute: 'brute', heavy: 'heavy', small: 'small', man: 'man', woman: 'woman', showy: 'prince' };
const BUILD = { m: 'man', f: 'woman', heavy: 'heavy', small: 'small' };
const cache = {};

export function styleOf(id, look = '') {
  let k = OF[id] || BUILD[CHARACTERS[id]?.build] || 'man';
  if (id === 'shrek') k = look.startsWith('human') ? 'hero' : 'ogre';
  if (id === 'fiona') k = look === 'human' || look === 'ball' ? 'lady' : 'ogress';
  return (cache[k] ||= { ...BASE, ...S[k], name: k, gait: GAIT[k] || 'man', fem: ['lady', 'ogress', 'fairy', 'queen', 'woman', 'showy'].includes(k) });
}

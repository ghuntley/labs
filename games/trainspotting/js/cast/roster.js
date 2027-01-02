// Which built model stands for each id in core/roster.js, and stand-ins for animation not yet made.
import { personOf } from '../core/roster.js';

// Ids with their own assets/cast/<id>.bin. The cast owner adds to this.
export const BUILT = new Set(['renton', 'spud', 'sickboy', 'begbie', 'tommy', 'dog', 'kitten']);
const F = new Set(['allison', 'lizzy', 'gail', 'mum', 'mrsmurphy', 'mrshouston', 'panel3', 'woman', 'woman2', 'woman3', 'oldwoman', 'londoner2', 'hostess', 'nurse', 'hiker2', 'clubber2', 'clubber4']);
const FIXED = { renton: 0, spud: 1, sickboy: 2, begbie: 3, tommy: 4, swanney: 5, mikey: 6, dad: 7, gav: 8, guard: 9 };
export function fileFor(id) {
  if (BUILT.has(id)) return id;
  const p = personOf(id); if (BUILT.has(p)) return p;
  let h = 0; for (const c of p) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return F.has(p) ? `_f${h % 6}` : `_m${FIXED[p] ?? h % 12}`;
}

export const ALIAS2 = {
  lieFront: 'lie', sleep: 'lieSide', sprawl: 'lie', cue: 'lean', drink: 'eat', smoke: 'think', cower: 'crouch', guard: 'angry', swim: 'lie', tread: 'idle',
  crawl: 'sneak', drag: 'push', stagger: 'nervous', bonnet: 'recline', mourn: 'sad', clap: 'cheer', punch: 'swing', punch2: 'swing', headbutt: 'hit', shove: 'push',
  kick: 'swing', tackle: 'fall', dive: 'fall', header: 'air', save: 'air', jump: 'air', vault: 'air', roll: 'air', dodge: 'hit', stumble: 'hit', pot: 'push',
  slap: 'swing', toast: 'cheer', shake: 'reach', grab: 'reach', sprint: 'run', swagger: 'walk',
};
export const MORE_POSES = {};

// How carried things sit in the hand. In the T-pose the right hand points along -X.
const H = Math.PI / 2;
export const GRIP = {
  default: { bone: 'handR', off: [-0.08, -0.05, 0.02], rot: [H, 0, 0], clasp: 1.1 },
  book: { bone: 'handR', off: [-0.08, -0.04, 0.03], rot: [0, -H, 0] },
  holdall: { bone: 'handR', off: [-0.4, -0.04, 0], rot: [0, 0, -H], clasp: 1.2 },
  suitcase: { bone: 'handR', off: [-0.4, -0.04, 0], rot: [0, 0, -H], clasp: 1.2 },
  briefcase: { bone: 'handR', off: [-0.4, -0.04, 0], rot: [0, 0, -H], clasp: 1.2 },
};
// Things carried in both arms in front of the body.
export const ARMFUL = new Set(['tv', 'flattv', 'crate', 'blankets', 'bedding', 'football']);

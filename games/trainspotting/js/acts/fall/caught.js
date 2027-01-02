import { chapter, scene } from '../../core/script.js';
import lines from './lines/caught.js';

// Placeholder.
export default chapter({ id: 'caught', lines, scenes: [
  scene({ id: 'one', title: 'Caught', set: 'shop', look: 'day', music: 'title', me: ['renton', 'start'], cast: { spud: 'mid2' },
    *run(g) { yield g.say('open'); yield g.goto('mid', 'Walk over to Spud'); yield g.play('timing', { goal: 'Try your luck', n: 2 }); } }),
] });

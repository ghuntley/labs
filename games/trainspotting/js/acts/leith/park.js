import { chapter, scene } from '../../core/script.js';
import lines from './lines/park.js';

// Placeholder.
export default chapter({ id: 'park', lines, scenes: [
  scene({ id: 'one', title: 'Having It', set: 'park', look: 'day', music: 'title', me: ['renton', 'start'], cast: { spud: 'mid2' },
    *run(g) { yield g.say('open'); yield g.goto('mid', 'Walk over to Spud'); yield g.play('timing', { goal: 'Try your luck', n: 2 }); } }),
] });

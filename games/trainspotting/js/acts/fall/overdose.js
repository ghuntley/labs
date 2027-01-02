import { chapter, scene } from '../../core/script.js';
import lines from './lines/overdose.js';

// Placeholder.
export default chapter({ id: 'overdose', lines, scenes: [
  scene({ id: 'one', title: 'Over the Wall', set: 'yard', look: 'day', music: 'title', me: ['renton', 'start'], cast: { spud: 'mid2' },
    *run(g) { yield g.say('open'); yield g.goto('mid', 'Walk over to Spud'); yield g.play('timing', { goal: 'Try your luck', n: 2 }); } }),
] });

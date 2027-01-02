import { chapter, scene } from '../../core/script.js';
import lines from './lines/withdrawal.js';

// Placeholder.
export default chapter({ id: 'withdrawal', lines, scenes: [
  scene({ id: 'one', title: 'Cold Turkey', set: 'bedroom', look: 'day', music: 'title', me: ['renton', 'start'], cast: { spud: 'mid2' },
    *run(g) { yield g.say('open'); yield g.goto('mid', 'Walk over to Spud'); yield g.play('timing', { goal: 'Try your luck', n: 2 }); } }),
] });

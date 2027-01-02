// PLACEHOLDER
import lines from './lines/cold-open.js';

export default {
  id: 'cold-open', lines, places: ['yard'], cast: ['tracy'],
  scenes: [
    { id: 'start', title: "Five Hours to Go", place: 'yard', script: [1, 46], async run(g) {
      g.lead('tracy', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

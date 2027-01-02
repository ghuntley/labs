// PLACEHOLDER
import lines from './lines/fitting.js';

export default {
  id: 'fitting', lines, places: ['yard'], cast: ['doug'],
  scenes: [
    { id: 'start', title: "Brothers Now", place: 'yard', script: [47, 176], async run(g) {
      g.lead('doug', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

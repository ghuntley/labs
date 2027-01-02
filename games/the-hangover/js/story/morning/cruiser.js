// PLACEHOLDER
import lines from './lines/cruiser.js';

export default {
  id: 'cruiser', lines, places: ['yard'], cast: ['phil'],
  scenes: [
    { id: 'start', title: "Your Car, Officers", place: 'yard', script: [958, 1032], async run(g) {
      g.lead('phil', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

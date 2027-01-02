// PLACEHOLDER
import lines from './lines/footage.js';

export default {
  id: 'footage', lines, places: ['yard'], cast: ['phil'],
  scenes: [
    { id: 'start', title: "Caught on Camera", place: 'yard', script: [2050, 2133], async run(g) {
      g.lead('phil', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

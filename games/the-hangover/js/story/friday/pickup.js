// PLACEHOLDER
import lines from './lines/pickup.js';

export default {
  id: 'pickup', lines, places: ['yard'], cast: ['phil'],
  scenes: [
    { id: 'start', title: "The Getaway", place: 'yard', script: [177, 295], async run(g) {
      g.lead('phil', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

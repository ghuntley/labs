// PLACEHOLDER
import lines from './lines/trunk.js';

export default {
  id: 'trunk', lines, places: ['yard'], cast: ['phil'],
  scenes: [
    { id: 'start', title: "Something in the Trunk", place: 'yard', script: [1658, 1822], async run(g) {
      g.lead('phil', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

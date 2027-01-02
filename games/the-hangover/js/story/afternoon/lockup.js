// PLACEHOLDER
import lines from './lines/lockup.js';

export default {
  id: 'lockup', lines, places: ['yard'], cast: ['phil'],
  scenes: [
    { id: 'start', title: "Cut a Deal", place: 'yard', script: [1462, 1657], async run(g) {
      g.lead('phil', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

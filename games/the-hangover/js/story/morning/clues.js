// PLACEHOLDER
import lines from './lines/clues.js';

export default {
  id: 'clues', lines, places: ['yard'], cast: ['phil'],
  scenes: [
    { id: 'start', title: "Empty Your Pockets", place: 'yard', script: [872, 957], async run(g) {
      g.lead('phil', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

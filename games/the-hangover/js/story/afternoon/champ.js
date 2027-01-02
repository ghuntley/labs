// PLACEHOLDER
import lines from './lines/champ.js';

export default {
  id: 'champ', lines, places: ['yard'], cast: ['phil'],
  scenes: [
    { id: 'start', title: "Uninvited Guest", place: 'yard', script: [1823, 1922], async run(g) {
      g.lead('phil', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

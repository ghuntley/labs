// PLACEHOLDER
import lines from './lines/hospital.js';

export default {
  id: 'hospital', lines, places: ['yard'], cast: ['phil'],
  scenes: [
    { id: 'start', title: "Bedside Manner", place: 'yard', script: [1033, 1121], async run(g) {
      g.lead('phil', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

// PLACEHOLDER
import lines from './lines/rooftop.js';

export default {
  id: 'rooftop', lines, places: ['yard'], cast: ['phil'],
  scenes: [
    { id: 'start', title: "The Wolf Pack", place: 'yard', script: [610, 753], async run(g) {
      g.lead('phil', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

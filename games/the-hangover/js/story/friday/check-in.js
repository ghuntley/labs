// PLACEHOLDER
import lines from './lines/check-in.js';

export default {
  id: 'check-in', lines, places: ['yard'], cast: ['phil'],
  scenes: [
    { id: 'start', title: "The Villa", place: 'yard', script: [424, 609], async run(g) {
      g.lead('phil', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

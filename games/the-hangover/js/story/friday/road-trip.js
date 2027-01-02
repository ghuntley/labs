// PLACEHOLDER
import lines from './lines/road-trip.js';

export default {
  id: 'road-trip', lines, places: ['yard'], cast: ['doug'],
  scenes: [
    { id: 'start', title: "Vegas, Baby", place: 'yard', script: [296, 423], async run(g) {
      g.lead('doug', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

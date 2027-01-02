// PLACEHOLDER
import lines from './lines/race-home.js';

export default {
  id: 'race-home', lines, places: ['yard'], cast: ['phil'],
  scenes: [
    { id: 'start', title: "Three and a Half Hours", place: 'yard', script: [2701, 2732], async run(g) {
      g.lead('phil', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

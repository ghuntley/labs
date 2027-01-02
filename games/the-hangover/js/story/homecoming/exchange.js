// PLACEHOLDER
import lines from './lines/exchange.js';

export default {
  id: 'exchange', lines, places: ['yard'], cast: ['stu'],
  scenes: [
    { id: 'start', title: "Big Rock", place: 'yard', script: [2379, 2546], async run(g) {
      g.lead('stu', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

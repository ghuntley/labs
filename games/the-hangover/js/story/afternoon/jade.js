// PLACEHOLDER
import lines from './lines/jade.js';

export default {
  id: 'jade', lines, places: ['yard'], cast: ['stu'],
  scenes: [
    { id: 'start', title: "Meet the Wife", place: 'yard', script: [1362, 1461], async run(g) {
      g.lead('stu', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

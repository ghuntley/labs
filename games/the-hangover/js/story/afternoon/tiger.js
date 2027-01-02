// PLACEHOLDER
import lines from './lines/tiger.js';

export default {
  id: 'tiger', lines, places: ['yard'], cast: ['stu'],
  scenes: [
    { id: 'start', title: "Precious Cargo", place: 'yard', script: [1923, 2049], async run(g) {
      g.lead('stu', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

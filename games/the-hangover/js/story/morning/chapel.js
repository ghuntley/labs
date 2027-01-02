// PLACEHOLDER
import lines from './lines/chapel.js';

export default {
  id: 'chapel', lines, places: ['yard'], cast: ['stu'],
  scenes: [
    { id: 'start', title: "Just Married", place: 'yard', script: [1122, 1361], async run(g) {
      g.lead('stu', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

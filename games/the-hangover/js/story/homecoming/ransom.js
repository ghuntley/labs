// PLACEHOLDER
import lines from './lines/ransom.js';

export default {
  id: 'ransom', lines, places: ['yard'], cast: ['stu'],
  scenes: [
    { id: 'start', title: "Eighty Grand", place: 'yard', script: [2134, 2296], async run(g) {
      g.lead('stu', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

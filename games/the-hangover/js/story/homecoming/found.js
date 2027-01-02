// PLACEHOLDER
import lines from './lines/found.js';

export default {
  id: 'found', lines, places: ['yard'], cast: ['stu'],
  scenes: [
    { id: 'start', title: "Look Up", place: 'yard', script: [2547, 2700], async run(g) {
      g.lead('stu', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

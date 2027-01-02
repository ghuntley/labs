// PLACEHOLDER
import lines from './lines/wedding.js';

export default {
  id: 'wedding', lines, places: ['yard'], cast: ['stu'],
  scenes: [
    { id: 'start', title: "The Reception", place: 'yard', script: [2733, 2900], async run(g) {
      g.lead('stu', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

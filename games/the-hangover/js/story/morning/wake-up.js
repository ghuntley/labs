// PLACEHOLDER
import lines from './lines/wake-up.js';

export default {
  id: 'wake-up', lines, places: ['yard'], cast: ['stu'],
  scenes: [
    { id: 'start', title: "The Morning After", place: 'yard', script: [754, 871], async run(g) {
      g.lead('stu', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

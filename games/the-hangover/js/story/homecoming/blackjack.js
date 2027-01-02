// PLACEHOLDER
import lines from './lines/blackjack.js';

export default {
  id: 'blackjack', lines, places: ['yard'], cast: ['alan'],
  scenes: [
    { id: 'start', title: "Counting Cards", place: 'yard', script: [2297, 2378], async run(g) {
      g.lead('alan', 'start');
      await g.say('intro.1');
      await g.reach('c', 'Walk to the marker');
    } },
  ],
};

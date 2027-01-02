// PLACEHOLDER
import lines from './lines/storybook.js';
export default {
  id: 'storybook', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Once Upon a Time", film: [0,215], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    { const l = lines['book.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('book.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

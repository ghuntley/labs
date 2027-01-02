// PLACEHOLDER
import lines from './lines/keep.js';
export default {
  id: 'keep', lines, sets: ['meadow'], cast: ['donkey'],
  scenes: [{ id: 'start', title: "Looking for Stairs", film: [1810,2040], set: 'meadow', async play(g) {
    g.hero('donkey', 'start');
    { const l = lines['enter.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('enter.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

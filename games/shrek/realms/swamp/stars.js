// PLACEHOLDER
import lines from './lines/stars.js';
export default {
  id: 'stars', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Stories in the Stars", film: [2660,2960], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    { const l = lines['advice.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('advice.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

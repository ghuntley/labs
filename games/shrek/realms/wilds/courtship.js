// PLACEHOLDER
import lines from './lines/courtship.js';
export default {
  id: 'courtship', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Swamp Romance", film: [3500,3620], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    { const l = lines['tree.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('tree.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

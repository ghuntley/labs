// PLACEHOLDER
import lines from './lines/duloc.js';
export default {
  id: 'duloc', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Welcome to DuLoc", film: [1060,1190], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    { const l = lines['arrive.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('arrive.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

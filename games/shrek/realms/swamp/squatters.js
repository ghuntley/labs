// PLACEHOLDER
import lines from './lines/squatters.js';
export default {
  id: 'squatters', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Get Out of My Swamp", film: [640,830], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    { const l = lines['noise.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('noise.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

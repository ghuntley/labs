// PLACEHOLDER
import lines from './lines/apology.js';
export default {
  id: 'apology', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Half a Swamp", film: [4470,4650], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    { const l = lines['wall.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('wall.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

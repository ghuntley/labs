// PLACEHOLDER
import lines from './lines/escape.js';
export default {
  id: 'escape', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Run!", film: [2230,2440], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    { const l = lines['woo.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('woo.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

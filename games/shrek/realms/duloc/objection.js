// PLACEHOLDER
import lines from './lines/objection.js';
export default {
  id: 'objection', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "I Object", film: [4650,4830], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    { const l = lines['fly.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('fly.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

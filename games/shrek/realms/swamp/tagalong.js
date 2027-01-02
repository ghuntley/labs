// PLACEHOLDER
import lines from './lines/tagalong.js';
export default {
  id: 'tagalong', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "An Unwanted Friend", film: [440,640], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    { const l = lines['thanks.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('thanks.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

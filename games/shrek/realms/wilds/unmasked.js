// PLACEHOLDER
import lines from './lines/unmasked.js';
export default {
  id: 'unmasked', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Take Off the Helmet", film: [2440,2660], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    { const l = lines['praise.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('praise.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

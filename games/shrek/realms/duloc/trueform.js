// PLACEHOLDER
import lines from './lines/trueform.js';
export default {
  id: 'trueform', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Love's True Form", film: [4830,4990], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    { const l = lines['reason.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('reason.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

// PLACEHOLDER
import lines from './lines/supper.js';
export default {
  id: 'supper', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Supper at the Windmill", film: [3620,3830], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    { const l = lines['view.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('view.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

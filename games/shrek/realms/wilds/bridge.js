// PLACEHOLDER
import lines from './lines/bridge.js';
export default {
  id: 'bridge', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "Over the Lava", film: [1620,1810], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    { const l = lines['fumes.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('fumes.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

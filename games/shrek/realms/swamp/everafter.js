// PLACEHOLDER
import lines from './lines/everafter.js';
export default {
  id: 'everafter', lines, sets: ['meadow'], cast: ['donkey'],
  scenes: [{ id: 'start', title: "Happily Ever After", film: [4990,5100], set: 'meadow', async play(g) {
    g.hero('donkey', 'start');
    { const l = lines['vows.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('vows.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

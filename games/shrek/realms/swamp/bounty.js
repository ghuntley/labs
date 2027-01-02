// PLACEHOLDER
import lines from './lines/bounty.js';
export default {
  id: 'bounty', lines, sets: ['meadow'], cast: ['donkey'],
  scenes: [{ id: 'start', title: "Fairy Tales for Sale", film: [290,440], set: 'meadow', async play(g) {
    g.hero('donkey', 'start');
    { const l = lines['sale.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('sale.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

// PLACEHOLDER
import lines from './lines/arrow.js';
export default {
  id: 'arrow', lines, sets: ['meadow'], cast: ['fiona'],
  scenes: [{ id: 'start', title: "Blue Flower, Red Thorns", film: [3300,3500], set: 'meadow', async play(g) {
    g.hero('fiona', 'start');
    { const l = lines['where.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('where.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

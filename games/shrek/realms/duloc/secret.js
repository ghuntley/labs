// PLACEHOLDER
import lines from './lines/secret.js';
export default {
  id: 'secret', lines, sets: ['meadow'], cast: ['donkey'],
  scenes: [{ id: 'start', title: "Fiona's Secret", film: [3830,4110], set: 'meadow', async play(g) {
    g.hero('donkey', 'start');
    { const l = lines['enter.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('enter.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

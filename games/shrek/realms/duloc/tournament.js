// PLACEHOLDER
import lines from './lines/tournament.js';
export default {
  id: 'tournament', lines, sets: ['meadow'], cast: ['shrek'],
  scenes: [{ id: 'start', title: "The Tournament", film: [1190,1450], set: 'meadow', async play(g) {
    g.hero('shrek', 'start');
    { const l = lines['speech.1']; if (l.to && l.to !== 'dragon' && !g.actor(l.to)) g.add(l.to, 'c'); }
    await g.say('speech.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

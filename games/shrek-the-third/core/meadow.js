// A fixed test chapter used by automated checks. Not part of the story.
import lines from '../play/lines/meadow.js';
export default {
  id: 'meadow', mode: true, sets: ['meadow'], cast: ['shrek', 'donkey', 'pirate'],
  lines,
  beats: [
    { id: 'walk', title: 'Stroll', set: 'meadow', async run(g) {
      const s = g.hero('shrek', 'start'); g.spawn('donkey', 'friend', { follow: s });
      g.coinLine([0, 0, -3], [0, 0, 3], 5);
      await g.reach([0, 0, 4], 'Walk to the marker');
      await g.use(null, 'Begin');
      g.vars.pick = await g.choose(['Take the left path', 'Take the right path'], { prompt: 'Which way?' });
      await g.scene(async () => { await g.talk('m'); });
      g.vars.qte = await g.qte({ action: 'jump', label: 'Leap', window: 6 });
    } },
    { id: 'brawl', title: 'Brawl', set: 'meadow', async run(g) {
      g.hero('shrek', [0, 0, 0, 0], { kit: 'ogre' });
      await g.brawl({ text: 'Bonk the pirate', foes: [{ type: 'pirate', at: [0, 0, 4, Math.PI], hp: 60 }] });
    } },
  ],
};

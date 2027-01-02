// Fixed course for automated browser tests. Not part of the story.
const L = (who, text) => ({ who, text, mood: 'cheerful', power: 0.5, dir: 'test' });
export default {
  id: 'trial', mode: true, stages: ['meadow'], cast: ['shrek', 'donkey', 'villager'],
  lines: { 't.1': L('donkey', 'Welcome to the practice meadow!'), 't.2': L('shrek', 'Right. Let us get this over with.') },
  scenes: [
    { id: 'walk', title: 'Walk', stage: 'meadow', async run(g) {
      g.hero('shrek', [0, 0, 0, 0]); g.spawn('donkey', [2.5, 0, 5, Math.PI]);
      await g.reach([0, 0, 5], 'Walk to the marker');
      await g.use(null, 'Begin');
      g.vars.pick = await g.choose(['Left path', 'Right path'], { prompt: 'Choose a path' });
      await g.cinema(() => g.talk('t'));
      g.vars.timing = await g.timing({ action: 'jump', label: 'Jump', window: 6 });
    } },
    { id: 'brawl', title: 'Brawl', stage: 'meadow', async run(g) {
      g.hero('shrek', [0, 0, 0, 0], { kit: 'auto' });
      await g.brawl({ text: 'Bonk the troublemaker', foes: [{ type: 'villager', at: [0, 0, 3, Math.PI], hp: 60 }] });
    } },
  ],
};

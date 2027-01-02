// A fixed proving ground used by browser tests. Not part of the campaign.
const L = (who, text) => ({ who, text, emo: 'calm', int: 0.5, dir: 'test' });
export default {
  id: 'range', mode: true, sets: ['construct'], cast: ['neo', 'morpheus'],
  lines: { 'r.1': L('morpheus', 'This is the proving ground. Take your time.'), 'r.2': L('neo', 'Show me what it can do.') },
  beats: [
    { id: 'walk', title: 'Walk', set: 'construct', async run(g) {
      g.hero('neo', [0, 0, 0, 0], { kit: 'awakened' }); g.spawn('morpheus', 'morpheus', [3, 0, 6, Math.PI]);
      await g.reach([0, 0, 6], 'Walk to the marker');
      await g.interact(null, 'Begin');
      g.vars.pick = await g.choose(['Left path', 'Right path'], { prompt: 'Choose' });
      await g.scene(async () => { await g.talk('r'); });
      g.vars.qte = await g.qte({ action: 'jump', label: 'Leap', window: 6 });
    } },
    { id: 'fight', title: 'Fight', set: 'construct', async run(g) {
      g.hero('neo', [0, 0, 0, 0], { kit: 'awakened' });
      await g.fight({ text: 'Defeat the program', foes: [{ type: 'thug', at: [0, 0, 3, Math.PI], hp: 80 }] });
    } },
  ],
};

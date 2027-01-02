// Standalone combat modes (sparring, survival, live arena). Same shape as chapters.
export const sets = {};
export const chapters = {
  arena: async () => ({ default: {
    id: 'arena', lines: {}, sets: ['dojo'], cast: ['neo', 'morpheus'], mode: true,
    beats: [{ id: 'fight', title: 'Sparring', set: 'dojo', async run(g) {
      g.hero('neo:dojo', 'neo', { kit: 'hero' });
      await g.fight({ text: 'Defeat your opponents', waves: [{ foes: [{ type: 'sparring', at: 'morpheus' }] }, { foes: [{ type: 'thug', at: ['a', 'b'], n: 2 }] }] });
    } }],
  } }),
};

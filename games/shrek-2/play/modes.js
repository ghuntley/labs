// Standalone modes, same shape as chapters. Pure data.
export const stages = {};
export const MODES = { brawl: { title: 'Swamp Brawl', blurb: 'Knock down waves of troublemakers.' } };
export const chapters = {
  brawl: async () => ({ default: { id: 'brawl', mode: true, lines: {}, stages: ['meadow'], cast: ['shrek', 'villager', 'guard'], scenes: [{ id: 'fight', title: 'Brawl', stage: 'meadow', async run(g) {
    g.hero('shrek', 'start', { kit: 'auto' });
    await g.brawl({ text: 'Clear the meadow', waves: [{ foes: [{ type: 'villager', at: ['a', 'b'], n: 2 }] }, { foes: [{ type: 'guard', at: ['a', 'b', 'c'], n: 3 }] }] });
  } }] } }),
};

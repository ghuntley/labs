// Standalone modes listed in the menu. Same shape as chapters.
// A mode may set g.vars.result = { won, title, text, stats: [[label, value], ...] }.
export const sets = {};
export const models = {};
export const MODES = { skirmish: { title: 'Skirmish', blurb: 'A quick brawl in the meadow.' } };
export const HELP = ['Chain attacks, then finish with a heavy blow.', 'Landing hits fills your power meter for a special move.'];
// Where the title backdrop and the live modes take place (open, flat ground around center). The play owner may point these at its own sets.
export const LIVE = { title: { set: 'meadow', center: [0, 0, 0], stage: { look: 'golden' } }, brawl: { set: 'meadow', center: [0, 0, 0], radius: 14 }, rush: { set: 'meadow', center: [0, 0, 0], radius: 16 } };
export const chapters = {
  skirmish: async () => ({ default: { id: 'skirmish', mode: true, lines: {}, sets: ['meadow'], cast: ['shrek', 'pirate'], beats: [{ id: 'fight', title: 'Skirmish', set: 'meadow', async run(g) {
    g.hero('shrek', 'start', { kit: 'ogre' }); g.music('brawl');
    await g.brawl({ text: 'Bonk the pirates', waves: [{ foes: [{ type: 'pirate', at: ['a', 'b'], n: 2 }] }, { foes: [{ type: 'pirate', at: ['a', 'b', 'c'], n: 3 }, { type: 'brute', at: 'c' }] }] });
  } }] } }),
};

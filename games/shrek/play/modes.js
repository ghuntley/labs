// Standalone modes outside the story. Same shape as chapters.
import { arenaChapter } from './arena.js';
export const sets = {};
export const MODES = {};

const L = (who, text) => ({ who, text, mood: 'warm', power: 0.5, dir: 'Testing line.' });
export const chapters = {
  arena: async () => ({ default: arenaChapter({ solo: true, sets: (await import('../engine/registry.js')).SETS }) }),
  // Fixed course used by automated tests.
  trial: async () => ({ default: { id: 'trial', mode: true, sets: ['glade'], cast: ['shrek', 'donkey'], lines: { 't.1': L('donkey', 'Ready when you are, big green.'), 't.2': L('shrek', 'Then stop talking and follow me.') }, scenes: [
    { id: 'walk', title: 'Walk', set: 'glade', async play(g) {
      g.hero('shrek', [0, 0, -4, 0]); g.add('donkey', [2.5, 0, 2, Math.PI]);
      await g.reach([0, 0, 1], 'Walk to the marker');
      await g.use(null, 'Begin');
      g.vars.pick = await g.choose(['The muddy way', 'The muddier way'], { ask: 'Which way?' });
      await g.film(async () => { await g.talk('t'); });
      g.vars.prompt = await g.prompt({ action: 'jump', label: 'Hop', window: 6 });
    } },
    { id: 'fight', title: 'Fight', set: 'glade', async play(g) { g.hero('shrek', [0, 0, 0, 0], { kit: 'ogre' }); await g.brawl({ text: 'Flatten the knight', foes: [{ type: 'brawler', at: [0, 0, 3, Math.PI], hp: 40 }] }); } },
  ] } }),
};

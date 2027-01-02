// Standalone modes outside the story. Same shape as chapters.
export const sets = {};
export const MODES = { tourney: { title: 'Endless Tournament', blurb: 'Hold the arena against wave after wave of knights.' } };

const L = (who, text) => ({ who, text, mood: 'warm', power: 0.5, dir: 'Testing line.' });
export const chapters = {
  tourney: async () => ({ default: { id: 'tourney', mode: true, lines: {}, sets: ['glade'], cast: ['shrek', 'donkey', 'knight'], scenes: [{ id: 'fight', title: 'Tournament', set: 'glade', async play(g) {
    const who = g.vars.who || 'shrek'; g.hero(who, 'start'); g.vars.cleared = 0;
    const kinds = ['brawler', 'knight', 'guard', 'lancer', 'merryman', 'archer', 'acrobat', 'brute'];
    await g.brawl({ text: 'Win the tournament', noFail: true, teach: true, until: (g) => !g.player.up, max: 5,
      waves: Array.from({ length: 30 }, (_, i) => ({ text: `Round ${i + 1}`, foes: Array.from({ length: 3 + Math.min(6, i) }, (_, k) => ({ type: kinds[(i + k * 3) % Math.min(kinds.length, 3 + i)], at: ['a', 'b', 'c', 'd', 'e'][k % 5], dmgMul: 1 + i * 0.08 })), end: g => { g.vars.cleared = i + 1; g.sys.heal(35); g.title(`Round ${i + 1} won`, '', 1.5); } })) });
    await g.wait(1.5); g.vars.result = { title: `${g.vars.cleared} rounds won`, text: 'The crowd will be talking about that for weeks.' };
  } }] } }),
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

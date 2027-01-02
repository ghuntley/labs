// Sample options for every shared minigame, staged in the meadow.
export const SAMPLE = {
  aim: { targets: ['a', 'b'] }, steer: {}, ride: {}, fly: { path: [[0, 8, 0], [0, 10, 100], [20, 12, 200]] }, collect: { items: ['a', 'b'] }, chase: { target: 'donkey', path: ['c', 'd'] },
  sneak: { goal: 'c', guards: [{ path: ['a', 'b'] }] }, persuade: { rounds: [{ ask: 'x.1', options: [{ line: 'x.2' }, { line: 'x.1', good: true, reply: 'x.2' }] }] },
  smash: { props: ['crate1', 'crate2'] }, escape: { goal: 'c', chaser: 'donkey' }, defend: { at: 'center', dur: 8, foes: [{ type: 'pirate', at: 'a' }] }, juggle: { dur: 10, spots: [{ at: 'a', label: 'A' }, { at: 'b', label: 'B' }] },
};
export const fixture = kinds => ({ id: 'fixture', mode: true, sets: ['meadow'], cast: ['shrek', 'donkey', 'pirate', 'knight'], lines: { 'x.1': { who: 'shrek', text: 'Hello there, friend.', emo: 'calm' }, 'x.2': { who: 'donkey', text: 'Well hello yourself.', emo: 'happy' } },
  beats: kinds.map(k => ({ id: k, title: k, set: 'meadow', async run(g) { g.hero('shrek', 'start'); g.spawn('donkey', [0, 0, -12]); const r = await g.game(k, { text: k, ...SAMPLE[k] }); g.vars[k] = r.score; } })) });

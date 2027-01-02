import lines from './lines/lobby.js';
// PLACEHOLDER
export default {
  id: 'lobby', lines, sets: ['greybox'], cast: ['neo'],
  beats: [{ id: 'start', title: "The Lobby", film: [6064,6355], set: 'greybox', async run(g) {
    g.hero('neo', 'start');
    await g.say('intro.1');
    await g.reach('c', 'Walk to the marker');
  } }],
};

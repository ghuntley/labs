import lines from './lines/diary.js';
// PLACEHOLDER
export default { id: 'diary', lines, stages: ['meadow'], cast: ['shrek'], scenes: [
  { id: 'start', title: "Dear Diary", film: [1740, 1880], stage: 'meadow', async run(g) {
    g.hero('shrek', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };

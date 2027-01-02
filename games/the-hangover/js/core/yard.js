// A fixed test ground for automated checks. Not part of the story.
import { lines } from './lines.js';
export default {
  id: 'yard', test: true, places: ['yard'], cast: ['phil', 'stu'],
  clues: [{ id: 'k1', title: 'A test clue', text: 'Nothing to see.', scene: 0 }],
  lines: lines(`
    # hi
    stu (anxious): Is this the right place?
    phil (smug): Relax. It's always the right place.
  `),
  scenes: [
    { id: 'walk', title: 'Walk', place: 'yard', async run(g) {
      g.pack(['phil', 'stu'], 'start');
      await g.reach('c', 'Walk to the marker');
      await g.use(null, 'Begin');
      await g.choose(['Left', 'Right'], { title: 'Choose', key: 'pick' });
      await g.cut(() => g.talk('hi'));
      await g.react({ label: 'Go', sec: 6 });
    } },
    { id: 'search', title: 'Search', place: 'yard', async run(g) {
      g.pack(['phil', 'stu'], 'start');
      await g.gather({ one: { at: 'a', label: 'Check', clue: 'k1' }, two: { at: 'b', label: 'Inspect', need: 'stu' } }, { text: 'Search the yard' });
      await g.play('timing', { label: 'Steady' });
    } },
  ],
};

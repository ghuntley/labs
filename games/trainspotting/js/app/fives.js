// The live five-a-side match, dressed as a one-scene chapter.
import { chapter, scene } from '../core/script.js';
export const liveChapter = () => chapter({ id: 'live', live: true, lines: {}, scenes: [
  scene({ id: 'match', title: 'Five-a-side', set: 'pitch', look: 'floodlit', music: 'swagger', me: ['renton_kit', 'start'],
    *run(g) { for (;;) { const r = yield g.play('football', { goal: 'Win the match', live: true, soft: true }); g.emit('round', r); } } }),
] });

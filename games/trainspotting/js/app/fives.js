// The live five-a-side match, dressed as a one-scene chapter. It starts offline at once
// and moves onto the hub's pitch as soon as a seat comes through.
import { chapter, scene } from '../core/script.js';
import { NET } from '../play/wire.js';
const MATES = ['sickboy_kit', 'begbie_kit', 'tommy_kit'], RIVALS = ['rival', 'rival2', 'rival', 'rival2', 'skinhead'];
export const liveChapter = link => chapter({ id: 'live', live: true, lines: {}, scenes: [
  scene({ id: 'match', title: 'Five-a-side', set: 'pitch', look: 'floodlit', music: 'swagger', amb: 'crowd', card: false, me: ['renton_kit', 'start'], extra: ['spud_kit', ...MATES, ...RIVALS], need: ['g_ball'],
    *run(g) { yield g.play('football', { goal: 'Win the match', live: true, net: link, sec: NET.matchSec, keeper: 'spud_kit', mates: MATES, rivals: RIVALS, soft: true, weight: 0 }); yield () => false; } }),
] });

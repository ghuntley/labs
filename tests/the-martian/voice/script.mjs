// Writes every spoken line with its direction and acoustic setting.
// node tests/the-martian/voice/script.mjs > script.json
import { raw } from '../story/compile.mjs';
import { direct } from './direct.mjs';

const CREW = new Set(['watney', 'lewis', 'martinez', 'johanssen', 'vogel', 'beck']);
const FAMILY = new Set(['robert', 'helena', 'marissa', 'dad']);

// Where a voice is heard from: dry, room, suit (inside a helmet), radio or synth.
// Only speech that really travels over a link gets the radio treatment.
function setting(b, s, kind) {
  if (s.who === 'narr' || s.fx === 'dry') return 'dry';
  if (s.fx) return s.fx;
  if (s.who === 'lander') return 'synth';
  if (FAMILY.has(s.who) || s.who === 'control') return 'radio';
  if (!b || kind === 'note' || kind === 'end') return 'dry';
  if (b.look === 'chat') return 'dry';
  if (!CREW.has(s.who)) return 'room';
  if (b.kind === 'fly' || (b.set === 'space' && b.kind !== 'talk')) return s.who === b.pov ? 'suit' : 'radio';
  if (b.set === 'base' || b.set === 'trail') {
    if (s.who !== b.pov) return 'radio';
    return b.kind === 'drive' ? 'room' : 'suit';
  }
  return 'room';
}

const chapters = raw();
const lines = direct(chapters);
const beats = new Map(chapters.flatMap((c) => c.beats.map((b) => [b.id, b])));
for (const l of lines) for (const s of l.segs) { s.fx = setting(beats.get(l.beat), s, l.kind); delete s.directed; }
console.log(JSON.stringify(lines));

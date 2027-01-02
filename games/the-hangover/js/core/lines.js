// Dialogue is written as plain text, one spoken line per row:
//
//   # wake
//   stu (panicked 3, fast and cracking on "tooth") {gasp >phil}: My tooth! Where is my tooth?
//   alan (deadpan): Huh. Classic.
//
// `# name` starts a group; rows are numbered name.1, name.2 ... or name them with `=key`.
// (mood [1-3][, direction for the voice actor])
// {extras}: a gesture clip, >listener, @actor, ~phone, ~radio, ^off (off screen), cam=close, face=grin, as="Label", sfx=thud, voice=m2, song=lullaby
import { TUNE } from './tuning.js';

const ROW = /^(?:=([\w-]+)\s+)?([a-z_0-9]+)\s*(?:\(([^)]*)\))?\s*(?:\{([^}]*)\})?\s*:\s*(.+)$/;

export function lines(src) {
  const out = {}; let group = 'misc', n = 0;
  for (let row of src.split('\n')) {
    row = row.trim();
    if (!row || row.startsWith('//')) continue;
    if (row[0] === '#') { group = row.slice(1).trim(); n = 0; continue; }
    const m = ROW.exec(row);
    if (!m) throw new Error(`cannot read line: ${row}`);
    const [, key, who, how = 'neutral', extra = '', text] = m;
    const comma = how.indexOf(','), head = (comma < 0 ? how : how.slice(0, comma)).trim().split(/\s+/);
    const l = { who, text: text.trim(), mood: head[0] || 'neutral', power: clampInt(head[1]), dir: comma < 0 ? '' : how.slice(comma + 1).trim() };
    for (const tok of extra.match(/[\w]+=("[^"]*"|\S+)|\S+/g) || []) {
      const eq = tok.indexOf('=');
      if (eq > 0) { const k = tok.slice(0, eq), v = tok.slice(eq + 1).replace(/^"|"$/g, ''); l[k === 'as' ? 'name' : k] = v; }
      else if (tok[0] === '>') l.to = tok.slice(1);
      else if (tok[0] === '@') l.actor = tok.slice(1);
      else if (tok === '~phone') l.phone = true;
      else if (tok === '^off') l.off = true;
      else if (tok === '~radio') l.radio = true;
      else l.gesture = tok;
    }
    const id = `${group}.${key || ++n}`;
    if (out[id]) throw new Error(`duplicate line ${id}`);
    out[id] = l;
  }
  return out;
}
const clampInt = v => Math.max(1, Math.min(3, Math.round(+v || 2)));
export const readTime = text => Math.max(TUNE.lineMinSec, text.length / TUNE.charsPerSec + TUNE.linePadSec);

// Dialogue format, one line per row:
//   # group
//   who[/fx] mood: spoken text // acting direction
// fx: phone, radio, pa, echo, mind (inner voice), far, wall (muffled).
import { hash } from '../core/util.js';

export const voiceKey = (who, text) => hash(who + '|' + text).toString(36) + hash(text + '#' + who).toString(36).slice(0, 4);

export function parse(src, chapter) {
  const groups = {};
  let cur = null, g = '';
  for (const raw of src.split('\n')) {
    const row = raw.trim();
    if (!row || row.startsWith('//')) continue;
    if (row[0] === '#') { g = row.slice(1).trim(); cur = groups[g] = []; continue; }
    const m = /^([a-z_0-9]+)(?:\/([a-z]+))?\s+([a-z]+):\s*(.+?)(?:\s+\/\/\s*(.+))?$/.exec(row);
    if (!m || !cur) throw new Error(`${chapter}: bad line "${row}"`);
    const [, who, fx, mood, text, dir] = m;
    cur.push({ id: `${g}.${cur.length + 1}`, group: g, who, fx: fx || '', mood, text, dir: dir || '', key: voiceKey(who, text) });
  }
  return groups;
}

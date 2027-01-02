// The spoken script of a chapter.
//
//   #rug                                   starts a block, played with g.talk('rug')
//   walter [pompous | grave, building to a sermon]: That was a valued rug.
//   ~ 1.2                                  a held beat, in seconds (default 1)
//   *dude [wry | dry, unbothered]: ...     the player lands this line on the beat
//   >walter [outraged | barging in]: ...   the player cuts in over the line before
//   +donny [innocent | blurting]: ...      overlaps the line before by itself
//   =dude [flat | ...]: ...                follows with no gap
//   @slam                                  runs the cue `slam` given to g.talk
//   !close walter                          camera: !close id, !tight id, !mid id, !full id, !two a b, !over a b, !low id, !wide, !react id, !punch id, !hold, !auto, !cam name
//   brandt/phone [flustered | ...]: ...    heard through phone, tv, radio, door, echo or tape
//   // a comment
//
// A leading [sighs], [laughs], [chuckles], [gasps], [groans] or [clears throat] inside the note is performed first:
//   dude [weary | [sighs] long-suffering]: ...
import { ROLES, MODELS } from './roster.js';
import { MOODS } from './moods.js';

export function hash(s) {
  let h1 = 0x811c9dc5, h2 = 0x1b873593;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 0x5bd1e995) ^ (h2 >>> 13); }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36).slice(0, 4);
}
export const keyOf = (role, text) => hash(role + '|' + text);
export const FILTERS = ['phone', 'tv', 'radio', 'door', 'echo', 'tape'];
export const SHOTS = ['close', 'two', 'wide', 'react', 'punch', 'hold', 'auto', 'cam', 'low', 'over', 'tight', 'mid', 'full'];

const HEAD = /^([*+>=]?)\s*([a-z][a-z0-9_]*)(?:\/([a-z]+))?\s*\[/;

function parseLine(src, where) {
  const m = HEAD.exec(src);
  if (!m) throw new Error(`${where}: cannot read "${src.slice(0, 60)}"`);
  let depth = 1, i = m[0].length;
  for (; i < src.length && depth; i++) { if (src[i] === '[') depth++; else if (src[i] === ']') depth--; }
  const inner = src.slice(m[0].length, i - 1), rest = src.slice(i).trim();
  if (depth || rest[0] !== ':') throw new Error(`${where}: expected "]:" in "${src.slice(0, 60)}"`);
  const bar = inner.indexOf('|'), mood = (bar < 0 ? inner : inner.slice(0, bar)).trim(), note = bar < 0 ? '' : inner.slice(bar + 1).trim();
  const text = rest.slice(1).trim(), who = m[2], role = ROLES[who] ? who : MODELS[who];
  if (!role) throw new Error(`${where}: unknown speaker ${who}`);
  if (!MOODS[mood]) throw new Error(`${where}: unknown mood "${mood}"`);
  if (m[3] && !FILTERS.includes(m[3])) throw new Error(`${where}: unknown filter ${m[3]}`);
  if (!text) throw new Error(`${where}: empty line`);
  const l = { k: 'say', who, role, mood, note, text, key: keyOf(role, text) };
  if (m[3]) l.fx = m[3];
  const how = { '*': 'cue', '>': 'cut', '+': 'over', '=': 'quick' }[m[1]];
  if (how) l.how = how;
  return l;
}

// Parses a script into { block: [entries] }.
export function script(src, name = 'script') {
  const blocks = {}; let cur = null, id = '';
  src.split('\n').forEach((raw, n) => {
    const s = raw.trim(), where = `${name}:${n + 1}`;
    if (!s || s.startsWith('//')) return;
    if (s[0] === '#') { id = s.slice(1).trim(); if (blocks[id]) throw new Error(`${where}: block ${id} twice`); cur = blocks[id] = []; return; }
    if (!cur) throw new Error(`${where}: line before any #block`);
    if (s[0] === '~') cur.push({ k: 'beat', sec: parseFloat(s.slice(1)) || 1 });
    else if (s[0] === '@') cur.push({ k: 'do', id: s.slice(1).trim() });
    else if (s[0] === '!') {
      const [shot, ...args] = s.slice(1).trim().split(/\s+/);
      if (!SHOTS.includes(shot)) throw new Error(`${where}: unknown shot ${shot}`);
      cur.push({ k: 'cam', shot, args });
    } else cur.push({ ...parseLine(s, where), block: id });
  });
  return blocks;
}

// Every distinct spoken line of a parsed script, in order.
export function allLines(blocks) {
  const seen = new Map();
  for (const id in blocks) for (const l of blocks[id]) if (l.k === 'say' && !seen.has(l.key)) seen.set(l.key, l);
  return [...seen.values()];
}

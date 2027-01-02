// Compiles the chapter scripts in this folder into games/adolescence-of-p1/js/story/.
//   node tests/adolescence-of-p1/story/compile.mjs [lines.json]
//
// # 3 | Title | Blurb
// == scene | set | look | music | Place and date
// @greg mark [pose]            the character you play
// &billy mark [pose] [model]   someone else in the scene
// greg.joke(acting note) Words spoken aloud.  {laughs} is heard but not shown.
// greg>.think(note) Words typed at a terminal.   mac~.firm(note) by telephone.
// ! sfx clack                  a stage cue
// walk Objective               explore until the exit
// * mark | Label               must be done first      (lines follow, ended by a blank line or the next item)
// + mark | Label               optional detail
// > mark | Label               the way on
// end
// play kind level | Objective  a challenge; lines after it play during it, ended by `end`
// ? Prompt
// - id | Choice                lines follow
// end
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '../../../games/adolescence-of-p1/js/story');
const moods = JSON.parse(readFileSync(join(here, '../voice/moods.json')));
const cast = JSON.parse(readFileSync(join(here, '../voice/cast.json')));
export const ALIAS = JSON.parse(readFileSync(join(here, '../voice/alias.json')));

export function key(s) {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 0x85ebca6b) ^ (b >>> 13); }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36).padStart(7, '0');
}

const chapters = [], lines = {}, firstMood = new Map();
const LINE = /^([a-z0-9]+)([>~^]?)\.([a-z]+)(?:\(([^)]*)\))? (.+)$/;
for (const file of readdirSync(here).filter(f => f.endsWith('.txt')).sort()) {
  let ch, sc, stack = [], walk = null, choose = null, n = 0;
  const fail = m => { throw new Error(`${file}:${n} ${m}`); };
  const top = () => stack[stack.length - 1];
  const push = s => top().push(s);
  for (const raw of readFileSync(join(here, file), 'utf8').split('\n')) {
    n++; const l = raw.trim();
    if (!l || l.startsWith('//')) continue;
    const f = l.slice(l.indexOf(' ') + 1).split('|').map(s => s.trim());
    let m;
    if (l.startsWith('# ')) { ch = { n: +f[0], title: f[1], blurb: f[2], scenes: [] }; chapters.push(ch); lines[ch.n] = []; sc = null; continue; }
    if (l.startsWith('== ')) {
      if (stack.length > 1) fail('unclosed block');
      const [id, set, look, music, place] = l.slice(3).split('|').map(s => s.trim());
      sc = { id: `${ch.n}.${id}`, set, look, music, place, cast: [], steps: [] }; ch.scenes.push(sc); stack = [sc.steps]; continue;
    }
    if (l[0] === '@' || l[0] === '&') {
      const [who, at, pose = 'idle', model] = l.slice(1).split(/\s+/);
      if (l[0] === '@') sc.me = { who, at, pose, ...(model && { model }) }; else sc.cast.push({ who, at, pose, ...(model && { model }) });
      continue;
    }
    if (l.startsWith('! ')) { if (!top() && walk) { walk[l.slice(2)] = true; continue; } push({ cue: l.slice(2) }); continue; }
    if (l.startsWith('walk ')) { walk = { walk: l.slice(5), items: [] }; push(walk); stack.push(null); continue; }
    if (/^[*+>] /.test(l)) {
      if (!walk) fail('item outside walk');
      if (stack.length > 2) stack.pop();
      const [at, label] = l.slice(2).split('|').map(s => s.trim());
      const it = { k: { '*': 'need', '+': 'see', '>': 'go' }[l[0]], at, label, steps: [] }; walk.items.push(it); stack.push(it.steps); continue;
    }
    if (l.startsWith('play ')) {
      const [what, goal] = l.slice(5).split('|').map(s => s.trim()); const [kind, level] = what.split(' ');
      const s = { play: kind, level, goal, during: [] }; push(s); stack.push(s.during); continue;
    }
    if (l.startsWith('? ')) { choose = { ask: l.slice(2), opts: [] }; push(choose); stack.push(null); continue; }
    if (l.startsWith('- ')) {
      if (!choose) fail('choice outside ?');
      if (stack[stack.length - 1] !== null) stack.pop();
      const [id, label] = l.slice(2).split('|').map(s => s.trim());
      const o = { id, label, steps: [] }; choose.opts.push(o); stack.push(o.steps); continue;
    }
    if (l === 'end') {
      if (stack.length > 1 && top() !== null) stack.pop();
      if (top() === null) { stack.pop(); if (choose) choose = null; else walk = null; }
      continue;
    }
    if ((m = LINE.exec(l))) {
      const [, who, how, mood, note = '', say] = m;
      if (!moods[mood]) fail('mood ' + mood);
      if (!cast[ALIAS[who] || who]) fail('speaker ' + who);
      if (!top()) fail('line outside item');
      const t = say.replace(/\{[a-z]+\}\s*/g, '').replace(/\s+/g, ' ').trim();
      // The same words in another mood get a recording of their own.
      let v = key(who + how + '|' + t);
      if (!firstMood.has(v)) firstMood.set(v, mood); else if (firstMood.get(v) !== mood) v = key(who + how + '|' + t + '|' + mood);
      lines[ch.n].push({ v, w: who, how, m: mood, note, say, t });
      push({ w: who, t, v, m: mood, ...(how && { how }) });
      continue;
    }
    fail('cannot read: ' + l);
  }
  if (stack.length > 1) fail('unclosed block at end');
}
export const compiled = chapters;
const parts = [[1, 5], [6, 12], [13, 19], [20, 26], [27, 31], [32, 38]];
export const files = Object.fromEntries(parts.map(([a, b], i) => [`part${i + 1}.js`, '// Generated by tests/adolescence-of-p1/story/compile.mjs\nexport default ' + JSON.stringify(chapters.filter(c => c.n >= a && c.n <= b)).replace(/\{"id":"(\d+\.)/g, '\n{"id":"$1') + ';\n']));
files['index.js'] = parts.map((_, i) => `import p${i} from './part${i + 1}.js';`).join('\n') + `\nexport const CHAPTERS = [${parts.map((_, i) => `...p${i}`).join(', ')}];\n`;
export const script = lines;
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(out, { recursive: true });
  for (const [f, s] of Object.entries(files)) writeFileSync(join(out, f), s);
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(lines));
  const all = Object.values(lines).flat();
  const words = all.reduce((s, l) => s + l.t.split(' ').length, 0);
  console.log(`${chapters.length} chapters, ${chapters.reduce((s, c) => s + c.scenes.length, 0)} scenes, ${all.length} lines, ${words} words, ~${(words / 150).toFixed(0)} min`);
}

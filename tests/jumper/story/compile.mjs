// Compiles the chapter scripts in this folder into games/jumper/story/.
//   node tests/jumper/story/compile.mjs [lines.json]
//
// One statement per line:
//   # 1 | Title | Part
//   @about One-line summary
//   ## Scene title | set=house look=dusk music=dread at=bed [pose=sit] [carry=case] [flags]
//   @cast who mark [sit|lie|follow]
//   @do verb args...                      sfx, look, pose, hide, leave, walk, fade
//   who mood (acting note): Spoken text   N is Davy narrating; mood is a key of ../voice/moods.json
//   >kind key=value ... | Goal            a playable task, closed by <
//   @0.5 who mood: text                   spoken partway through the task
//   ? prompt   * option ... <             a choice
//   = Title | Journal entry
// Marks are names. Each set binds the ones it knows and places the rest itself.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = new URL('./', import.meta.url);
const out = new URL('../../../games/jumper/story/', import.meta.url);
export const CAST = JSON.parse(readFileSync(new URL('cast.json', here), 'utf8'));
export const MOODS = JSON.parse(readFileSync(new URL('../voice/moods.json', here), 'utf8'));
export const KINDS = ['go', 'use', 'escape', 'recall', 'sneak', 'fetch', 'carry', 'jump', 'gather', 'hold', 'mark', 'take',
  'ride', 'wait', 'climb', 'evade', 'haunt', 'fall', 'drop', 'drill', 'scatter', 'bait', 'catch', 'throw'];
const LINE = /^([A-Za-z0-9]+) ([a-z]+)(?: \(([^)]*)\))?: (.+)$/;
const ALWAYS_REMOTE = new Set(['news', 'monitor', 'robo', 'morgan', 'editor', 'official', 'metaxos', 'guide']);
export const voiceId = (who, mood, text) => createHash('sha1').update(`${CAST[who][1]}|${who === 'N' ? 'n' : ''}|${mood}|${text}`).digest('hex').slice(0, 10);

const pairs = s => Object.fromEntries(s.trim().split(/\s+/).filter(Boolean).map(p => {
  const [k, v = '1'] = p.split('='); return [k, /^\d+$/.test(v) ? +v : v];
}));

function effect(who, note, present) {
  if (/memory/.test(note) && who !== 'N') return 'memory';
  if (/muffled|down the hall/.test(note)) return 'muffled';
  if (/reading a letter|writing/.test(note)) return 'letter';
  if (who === 'news') return 'tv';
  if (who === 'guide') return 'radio';
  if (/phone|recording/.test(note) && who !== 'davy') return 'phone';
  if (ALWAYS_REMOTE.has(who) || (who !== 'N' && !who.startsWith('captor') && who !== 'davy' && !present.has(who) && !present.has('*'))) return 'phone';
  return '';
}

export function parse(src, file = '?') {
  const ch = { scenes: [] }; let sc = null, task = null, ask = null, present = new Set();
  src.split('\n').forEach((raw, i) => {
    const t = raw.trim(); if (!t) return;
    const die = m => { throw new Error(`${file}:${i + 1}: ${m}: ${t}`); };
    const line = s => {
      const m = LINE.exec(s); if (!m) die('bad line');
      const [, w, mood, note = '', text] = m;
      if (!CAST[w]) die('unknown speaker'); if (!MOODS[mood]) die('unknown mood');
      const o = { w, m: mood, t: text, v: voiceId(w, mood, text) };
      const fx = effect(w, note, present); if (fx) o.fx = fx;
      Object.defineProperty(o, 'note', { value: note, enumerable: false });
      return o;
    };
    const body = () => (ask ? ask.opts.at(-1)?.body || die('outside an option') : sc.steps);
    if (t.startsWith('# ')) { const [n, title, part] = t.slice(2).split('|').map(s => s.trim()); Object.assign(ch, { n: +n, title, part }); }
    else if (t.startsWith('@about ')) ch.about = t.slice(7);
    else if (t.startsWith('## ')) {
      if (task || ask) die('unclosed block');
      const [title, cfg] = t.slice(3).split('|');
      sc = { title: title.trim(), ...pairs(cfg), steps: [] }; ch.scenes.push(sc); present = new Set();
      if (!sc.set || !sc.at) die('scene needs set and at');
    } else if (!sc) die('outside a scene');
    else if (t.startsWith('@cast ')) { const [who, at, pose] = t.slice(6).split(/\s+/); if (!CAST[who]) die('unknown cast'); present.add(who); body().push({ c: 'cast', who, at, ...(pose && { pose }) }); }
    else if (t.startsWith('@do ')) { const [c, ...a] = t.slice(4).split(/\s+/); body().push({ c, a }); }
    else if (t.startsWith('>')) {
      const [head, goal] = t.slice(1).split('|').map(s => s.trim()); const [k, ...rest] = head.split(/\s+/);
      if (!KINDS.includes(k) || !goal) die('bad task');
      task = { k, ...pairs(rest.join(' ')), goal, cues: [] }; body().push(task);
      if (['drop', 'scatter', 'evade'].includes(k)) present.add('*');
    } else if (t.startsWith('@')) { if (!task) die('cue outside a task'); const sp = t.indexOf(' '); const l = line(t.slice(sp + 1)); l.at = +t.slice(1, sp); task.cues.push(l); }
    else if (t === '<') { if (task) task = null; else if (ask) ask = null; else die('nothing to close'); }
    else if (t.startsWith('? ')) { ask = { ask: t.slice(2), opts: [] }; sc.steps.push(ask); }
    else if (t.startsWith('* ')) { if (!ask) die('option outside a choice'); ask.opts.push({ label: t.slice(2), body: [] }); }
    else if (t.startsWith('= ')) { const [title, text] = t.slice(2).split('|').map(s => s.trim()); body().push({ c: 'note', title, text }); }
    else { if (task) die('line inside a task needs @'); body().push(line(t)); }
  });
  if (task || ask) throw new Error(`${file}: unclosed block`);
  return ch;
}

export function* steps(body) { for (const s of body) { yield s; if (s.opts) for (const o of s.opts) yield* steps(o.body); } }
export function* lines(ch) { for (const sc of ch.scenes) for (const s of steps(sc.steps)) { if (s.v) yield s; else if (s.cues) yield* s.cues; } }
export const compileAll = () => readdirSync(here).filter(f => /^c\d+\.txt$/.test(f)).sort().map(f => parse(readFileSync(new URL(f, here), 'utf8'), f));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = compileAll(); mkdirSync(out, { recursive: true });
  const head = '// Generated by tests/jumper/story/compile.mjs. Do not edit.\n';
  const voice = {}; let words = 0, count = 0;
  for (const ch of all) {
    writeFileSync(new URL(`c${ch.n}.js`, out), `${head}export default ${JSON.stringify(ch)};\n`);
    const seen = new Set(); voice[ch.n] = [];
    for (const l of lines(ch)) {
      if (seen.has(l.v)) continue; seen.add(l.v);
      voice[ch.n].push({ v: l.v, w: l.w, voice: CAST[l.w][1], m: l.m, t: l.t, note: l.note, fx: l.fx || '' });
      words += l.t.split(/\s+/).length; count++;
    }
  }
  const names = Object.fromEntries(Object.entries(CAST).map(([k, v]) => [k, v[0]]));
  const index = all.filter(c => c.n).map(c => ({ n: c.n, title: c.title, part: c.part, about: c.about, scenes: c.scenes.map(s => s.title) }));
  writeFileSync(new URL('index.js', out), `${head}export const NAMES = ${JSON.stringify(names)};\nexport const CHAPTERS = ${JSON.stringify(index)};\n`);
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(voice));
  console.log(`${index.length} chapters, ${count} lines, ${words} words (~${Math.round(words / 150)} min)`);
}

// Compiles the chapter scripts in this folder into games/gravitys-rainbow/js/story/.
//   node tests/gravitys-rainbow/story/compile.mjs [lines.json]
//
//   # 1 | Title | Part
//   @about One-line summary
//   ## Scene title | set=roof as=pirate at=start music=dawn
//   @cast who mark [pose]
//   @do verb args...
//   who mood (acting note) [fx]: Spoken text
//   >kind key=value ... | Goal        a playable task, closed by <
//   @0.5 who mood: text               spoken partway through the task
//   + mark | Label                    a target inside the task; lines under it play when it is reached
//   ? prompt   * option ... <         a choice
//   = Title | Dossier entry
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = new URL('./', import.meta.url);
const out = new URL('../../../games/gravitys-rainbow/js/story/', import.meta.url);
export const CAST = JSON.parse(readFileSync(new URL('cast.json', here), 'utf8'));
export const MOODS = JSON.parse(readFileSync(new URL('../voice/moods.json', here), 'utf8'));
export const KINDS = ['go', 'find', 'link', 'song', 'sneak', 'grid', 'lure', 'ride', 'fling', 'circuit', 'seance', 'dodge'];
const LINE = /^([A-Za-z0-9]+) ([a-z]+)(?: \(([^)]*)\))?(?: \[([a-z]+)\])?: (.+)$/;
export const voiceId = (who, mood, text) => createHash('sha1').update(`${CAST[who][1]}|${who === 'N' ? 'n' : ''}|${mood}|${text}`).digest('hex').slice(0, 10);
const pairs = s => Object.fromEntries(s.trim().split(/\s+/).filter(Boolean).map(p => {
  const [k, v = '1'] = p.split('='); return [k, /^\d+(\.\d+)?$/.test(v) ? +v : v];
}));

export function parse(src, file = '?') {
  const ch = { scenes: [] }; let sc = null, task = null, ask = null, item = null;
  src.split('\n').forEach((raw, i) => {
    const t = raw.trim(); if (!t || t.startsWith('//')) return;
    const die = m => { throw new Error(`${file}:${i + 1}: ${m}: ${t}`); };
    const line = s => {
      const m = LINE.exec(s); if (!m) die('bad line');
      const [, w, mood, note = '', fx0, text] = m;
      if (!CAST[w]) die('unknown speaker'); if (!MOODS[mood]) die('unknown mood');
      const o = { w, m: mood, t: text, v: voiceId(w, mood, text) };
      const fx = fx0 || CAST[w][2] || (sc.fx && w !== 'N' ? sc.fx : ''); if (fx) o.fx = fx;
      Object.defineProperty(o, 'note', { value: note, enumerable: false });
      return o;
    };
    const body = () => (ask ? ask.opts.at(-1)?.body || die('outside an option') : sc.steps);
    if (t.startsWith('# ')) { const [n, title, part] = t.slice(2).split('|').map(s => s.trim()); Object.assign(ch, { n: +n, title, part }); }
    else if (t.startsWith('@about ')) ch.about = t.slice(7);
    else if (t.startsWith('## ')) {
      if (task || ask) die('unclosed block');
      const [title, cfg] = t.slice(3).split('|');
      sc = { title: title.trim(), ...pairs(cfg), steps: [] }; ch.scenes.push(sc);
      if (!sc.set || !sc.at) die('scene needs set and at');
    } else if (!sc) die('outside a scene');
    else if (t.startsWith('@cast ')) { const [who, at, pose] = t.slice(6).split(/\s+/); if (!CAST[who]) die('unknown cast'); body().push({ c: 'cast', who, at, ...(pose && { pose }) }); }
    else if (t.startsWith('@do ')) { const [c, ...a] = t.slice(4).split(/\s+/); (task ? (item ? item.say : die('do in task')) : body()).push({ c, a }); }
    else if (t.startsWith('>')) {
      const [head, goal] = t.slice(1).split('|').map(s => s.trim()); const [k, ...rest] = head.split(/\s+/);
      if (!KINDS.includes(k) || !goal) die('bad task');
      task = { k, ...pairs(rest.join(' ')), goal, cues: [], items: [] }; body().push(task);
    } else if (t.startsWith('+ ')) {
      if (!task) die('item outside a task');
      const [at, label, extra] = t.slice(2).split('|').map(s => s.trim());
      item = { at, label, say: [], ...(extra && pairs(extra)) }; task.items.push(item);
    } else if (t.startsWith('@')) { if (!task) die('cue outside a task'); const sp = t.indexOf(' '); const l = line(t.slice(sp + 1)); l.at = +t.slice(1, sp); task.cues.push(l); }
    else if (t === '<') { if (task) { task = item = null; } else if (ask) ask = null; else die('nothing to close'); }
    else if (t.startsWith('? ')) { ask = { ask: t.slice(2), opts: [] }; sc.steps.push(ask); }
    else if (t.startsWith('* ')) { if (!ask) die('option outside a choice'); ask.opts.push({ label: t.slice(2), body: [] }); }
    else if (t.startsWith('= ')) { const [title, text] = t.slice(2).split('|').map(s => s.trim()); body().push({ c: 'note', title, text }); }
    else if (task) { if (!item) die('line inside a task needs @ or +'); item.say.push(line(t)); }
    else body().push(line(t));
  });
  if (task || ask) throw new Error(`${file}: unclosed block`);
  return ch;
}

export function* steps(body) { for (const s of body) { yield s; if (s.opts) for (const o of s.opts) yield* steps(o.body); } }
export function* lines(ch) {
  for (const sc of ch.scenes) for (const s of steps(sc.steps)) {
    if (s.v) yield s;
    else if (s.cues) { yield* s.cues; for (const it of s.items) for (const l of it.say) if (l.v) yield l; }
  }
}
export const compileAll = () => readdirSync(here).filter(f => /^c\d+\.txt$/.test(f)).sort().map(f => parse(readFileSync(new URL(f, here), 'utf8'), f));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = compileAll(); mkdirSync(out, { recursive: true });
  const head = '// Generated by tests/gravitys-rainbow/story/compile.mjs. Do not edit.\n';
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
  const index = all.filter(c => c.n).map(c => ({ n: c.n, title: c.title, part: c.part, about: c.about, set: c.scenes[0].set, scenes: c.scenes.map(s => s.title) }));
  writeFileSync(new URL('index.js', out), `${head}export const NAMES = ${JSON.stringify(names)};\nexport const CHAPTERS = ${JSON.stringify(index)};\n`);
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(voice));
  console.log(`${index.length} chapters, ${count} lines, ${words} words (~${Math.round(words / 150)} min)`);
}

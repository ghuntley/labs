// Compiles the campaign script into games/electric-sheep-fps/core/story.js.
//   node compile.mjs [--lines lines.json]
//
//   # 3 | Title | Blurb
//   @set level:variant mark player | Caption | kit=full look=day music=calm
//   + who=look@mark:pose other@mark
//   who.mood(acting note): Spoken line          n = narrator, who~.mood = inner voice, who^.mood = over a phone or screen
//   >go mark | Objective        >use mark | Objective        >seek a,b,c | Objective
//   >fight drone*3 gunner*2 @zone | Objective
//   >test id | Objective        >task kind n @mark | Objective        >fly route | Objective
//   ~who.mood: line spoken while the action above is under way
//   *mark | Label               optional thing to inspect; its lines follow, indented
//   ? Prompt   then   - option   with indented lines, closed by a lone .
//   >test id verdict | Objective   followed by  = strong|weak|flat|late|wild  blocks of indented lines, closed by .
//   !cmd args                   stage direction
//   {sigh} {laugh}              a sound inside a line, left out of the subtitle
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '../../../games/electric-sheep-fps/core/story.js');

function hash(s) {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b); b ^= b >>> 13; }
  return ((a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')).slice(0, 10);
}

const chapters = [], lines = [];
const files = fs.readdirSync(here).filter(f => /^(part\d|extra)\.txt$/.test(f)).sort();
for (const file of files) {
  let ch, sc, act, look, choice, opt, quiz, n = 0;
  const err = m => { throw new Error(`${file}:${n}: ${m}`); };
  const bar = s => s.split('|').map(x => x.trim());
  for (const raw of fs.readFileSync(path.join(here, file), 'utf8').split('\n')) {
    n++;
    const line = raw.trim(); if (!line || line.startsWith('//')) continue;
    const indented = /^\s/.test(raw);
    let m;
    if ((m = /^# (\d+) \| (.+?) \| (.+)$/.exec(line))) { ch = { n: +m[1], title: m[2], blurb: m[3], scenes: [] }; chapters.push(ch); sc = act = look = choice = opt = null; continue; }
    if (line.startsWith('@set ')) {
      const [head, cap, o = ''] = bar(line.slice(5)); const [lv, at, me] = head.split(/\s+/); const [level, variant = ''] = lv.split(':');
      if (!me) err('bad @set');
      sc = { level, variant, at, me, cap, cast: [], looks: [], steps: [], ...Object.fromEntries(o.split(/\s+/).filter(Boolean).map(kv => kv.split('='))) };
      ch.scenes.push(sc); act = look = choice = opt = null; continue;
    }
    if (!sc) err('outside a scene');
    if (!indented && !line.startsWith('-') && !line.startsWith('= ') && line !== '.') { if (choice || quiz) err('unclosed block'); look = null; }
    const into = opt ? opt.steps : look ? look.steps : sc.steps;

    if ((m = /^(~?)([a-z0-9]+)([~^]?)\.([a-z]+)(?:\(([^)]*)\))?!?: (.+)$/.exec(line))) {
      const [, bg, who, mode, mood, note = '', say] = m;
      const peak = /\)!: |\.[a-z]+!: /.test(line.slice(0, line.indexOf(': ') + 2));
      const text = say.replace(/\{[a-z]+\}\s*/g, '').trim();
      const id = hash(`${ch.n}|${who}|${mood}|${note}|${say}`);
      const s = { t: 'say', id, who, text };
      if (mode === '~') s.inner = 1; if (mode === '^') s.wire = 1;
      if (!lines.some(l => l.id === id)) lines.push({ id, ch: ch.n, who, mood, note, say, text, mode: mode === '~' ? 'inner' : mode === '^' ? 'wire' : '', peak });
      if (bg) { if (!act) err('no action for this line'); (act.bg ||= []).push(s); } else into.push(s);
      continue;
    }
    if (line.startsWith('+ ')) {
      for (const c of line.slice(2).split(/\s+/)) {
        if (!(m = /^(\w+)(?:=(\w+))?@(\w+)(?::(\w+))?$/.exec(c))) err('bad cast ' + c);
        sc.cast.push({ id: m[1], look: m[2] || m[1], at: m[3], pose: m[4] || '' });
      }
      continue;
    }
    if (line.startsWith('!')) { const [cmd, ...args] = line.slice(1).split(/\s+/); into.push({ t: 'do', cmd, args }); continue; }
    if (line.startsWith('*')) { const [at, label] = bar(line.slice(1)); look = { at, label, steps: [] }; sc.looks.push(look); continue; }
    if (line.startsWith('?')) { choice = { t: 'choose', text: line.slice(1).trim(), opts: [] }; sc.steps.push(choice); opt = null; continue; }
    if (line.startsWith('= ')) { if (!quiz) err('stray reading'); opt = { read: line.slice(2).trim(), steps: [] }; quiz.qs.push(opt); continue; }
    if (line.startsWith('- ')) { if (!choice) err('stray option'); opt = { text: line.slice(2), steps: [] }; choice.opts.push(opt); continue; }
    if (line === '.') { if (quiz) { quiz = opt = null; continue; } if (!choice) err('stray .'); choice = opt = null; continue; }
    if ((m = /^>(go|use|seek|fight|test|task|fly) ([^|]+)\| (.+)$/.exec(line))) {
      const [, t, head, label] = m; const a = head.trim().split(/\s+/);
      const at = a.find(x => x[0] === '@')?.slice(1), rest = a.filter(x => x[0] !== '@');
      act = { t, label: label.trim() };
      if (t === 'go' || t === 'use') act.at = rest[0];
      if (t === 'seek') act.at = rest[0].split(',');
      if (t === 'fight') { act.foes = rest.flatMap(x => { const [k, c = 1] = x.split('*'); return Array(+c).fill(k); }); if (at) act.zone = at; }
      if (t === 'test' || t === 'fly') act.kind = rest[0];
      if (t === 'test') { act.verdict = rest[1]; act.qs = []; quiz = act; }
      if (t === 'task') { act.kind = rest[0]; act.n = +(rest[1] || 1); if (at) act.at = at; }
      into.push(act); continue;
    }
    err('cannot read: ' + line);
  }
  if (choice) err('unclosed choice');
}
chapters.sort((a, b) => a.n - b.n);
const i = process.argv.indexOf('--lines');
if (i > 0) fs.writeFileSync(process.argv[i + 1], JSON.stringify(lines, null, 0).replace(/},{/g, '},\n{'));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, '// Generated by tests/electric-sheep-fps/story/compile.mjs. Edit the script there.\nexport const STORY = ' + JSON.stringify(chapters).replace(/\{"n":/g, '\n{"n":') + ';\n');
const per = {};
for (const l of lines) per[l.ch] = (per[l.ch] || 0) + l.text.split(/\s+/).length;
console.log(lines.length, 'lines,', Object.values(per).reduce((a, b) => a + b, 0), 'words');
console.log(Object.entries(per).map(([k, v]) => `${k}:${v}`).join(' '));

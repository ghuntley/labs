// Compiles the chapter scripts in tests/time-enough-for-love/script into
// games/time-enough-for-love/js/story/cNN.js and an index.
//   node tests/time-enough-for-love/compile.mjs
//
// Script grammar, one directive per line:
//   # 3 | Title | Date line
//   @about Summary shown in chapter select
//   @narr speaker            default narrator
//   ## Scene title | set=x mood=y music=z me=who pages=44-47
//   @cast who mark [pose] [key=val]
//   @do cmd args...          staging cue run in sequence
//   N emo: narration         who emo: dialogue      who emo[acting note]: dialogue
//   {laugh} {sigh} ...       sounds heard but not printed
//   ~who emo: inner thought  ^who emo: over the radio
//   @alias Name              the name Lazarus goes by in this scene
//   = Title | notebook entry unlocked here
//   >explore goal="..."      then *Label | mark | flags  followed by lines, closed by <
//   >parley with=who need=3 goal="..."
//      ? who emo: opening line
//      + approach | my line | who emo: reply     (+ good, - bad, ~ mixed)
//      ! who emo: reply used when an option gives none
//   >play kind key=val ...   then @0.4 who emo: line spoken at that progress
//   >> kind key=val          a short game inside an explore spot
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, 'script');
const out = path.join(here, '../../games/time-enough-for-love/js/story');

export const EMOS = 'calm warm joy wry angry cold sad grief fear awe tense urgent weary grave sly tender curious fierce hushed pain plain joke cross proud shock hope gruff story'.split(' ');
export const APPROACH = ['quip', 'yarn', 'dodge', 'bluff', 'deal', 'plain', 'mum'];
const SOUNDS = ['laugh', 'sigh', 'gasp', 'breath', 'hm', 'cough', 'um', 'groan'];

export function attrs(s) {
  const o = {};
  for (const m of s.matchAll(/(\w+)=("([^"]*)"|\S+)/g)) {
    const v = m[3] ?? m[2];
    o[m[1]] = m[3] === undefined && /^-?\d*\.?\d+$/.test(v) ? Number(v) : v;
  }
  return o;
}
export const lineId = (who, emo, fx, text) => crypto.createHash('sha1').update(`${who}|${emo}|${fx}|${text}`).digest('hex').slice(0, 10);

export function parse(text, file = '?') {
  const ch = { scenes: [], notes: [] };
  let sc = null, blk = null, cur = null, round = null, ln = 0;
  const die = m => { throw new Error(`${file}:${ln}: ${m}`); };
  const line = s => {
    const m = s.match(/^([~^]?)(\w+)(?:\.(\w+))?(?: (\w+))?(?:\[([^\]]+)\])?: (.+)$/);
    if (!m) die(`cannot read "${s}"`);
    const who = m[2] === 'N' ? ch.narr : m[2], emo = m[4] || 'calm';
    if (!EMOS.includes(emo)) die(`unknown emotion ${emo}`);
    const fx = m[1] === '~' ? 'mind' : m[1] === '^' ? 'radio' : '';
    const say = m[6].trim();
    for (const k of say.matchAll(/\{(\w+)\}/g)) if (!SOUNDS.includes(k[1])) die(`unknown sound ${k[1]}`);
    const l = { t: 'say', w: who, e: emo, x: say.replace(/\s*\{\w+\}\s*/g, ' ').trim(), id: lineId(who, emo, fx, (m[5] || '') + say) };
    if (say !== l.x) Object.defineProperty(l, 'say', { value: say });
    if (m[5]) Object.defineProperty(l, 'note', { value: m[5] });
    if (m[2] === 'N') l.n = 1;
    if (fx) l.fx = fx;
    if (m[3]) l.as = m[3];
    return l;
  };
  for (const raw of text.split('\n')) {
    ln++;
    const s = raw.trim();
    if (!s || s.startsWith('//')) continue;
    if (s.startsWith('# ')) { const [n, title, date] = s.slice(2).split('|').map(v => v.trim()); Object.assign(ch, { n: +n, title, date }); continue; }
    if (s.startsWith('@about ')) { ch.about = s.slice(7); continue; }
    if (s.startsWith('@narr ')) { ch.narr = s.slice(6); continue; }
    if (s.startsWith('@kind ')) { ch.kind = s.slice(6); continue; }
    if (s.startsWith('## ')) {
      if (blk) die('unclosed block');
      const [title, a] = s.slice(3).split('|');
      sc = { title: title.trim(), ...attrs(a || ''), cast: [], steps: [] };
      if (!sc.set) die('scene needs a set');
      ch.scenes.push(sc); cur = sc.steps; continue;
    }
    if (!sc) die('text before first scene');
    if (s.startsWith('@alias ')) { sc.alias = s.slice(7); continue; }
    if (s.startsWith('@cast ')) {
      const [who, at, ...rest] = s.slice(6).split(/\s+/);
      const c = { w: who, at, ...attrs(rest.join(' ')) };
      const pose = rest.find(r => !r.includes('=')); if (pose) c.pose = pose;
      sc.cast.push(c); continue;
    }
    if (s.startsWith('@do ')) { const [c, ...a] = s.slice(4).split(/\s+/); cur.push({ t: 'do', c, a }); continue; }
    if (s.startsWith('= ')) {
      const [title, x] = s.slice(2).split('|').map(v => v.trim());
      if (!x) die('note needs text');
      const id = `${ch.n}.${ch.notes.length}`;
      ch.notes.push({ id, title, x, sc: ch.scenes.length - 1, v: lineId('justin', 'note', '', x) }); cur.push({ t: 'note', id }); continue;
    }
    if (s.startsWith('>> ')) { const [k, ...r] = s.slice(3).split(/\s+/); cur.push({ t: 'play', k, ...attrs(r.join(' ')), barks: [] }); continue; }
    if (s.startsWith('>')) {
      if (blk) die('nested block');
      const [, kind, a = ''] = s.match(/^>(\w+)\s*(.*)$/) || die('bad block');
      if (kind === 'explore') blk = { t: 'explore', ...attrs(a), spots: [] };
      else if (kind === 'parley') blk = { t: 'parley', ...attrs(a), rounds: [] };
      else if (kind === 'play') { const [k, ...r] = a.split(/\s+/); blk = { t: 'play', k, ...attrs(r.join(' ')), barks: [] }; }
      else die(`unknown block ${kind}`);
      sc.steps.push(blk); cur = []; round = null; continue;
    }
    if (s === '<') { if (!blk) die('stray <'); blk = null; cur = sc.steps; continue; }
    if (blk?.t === 'explore' && s.startsWith('*')) {
      const [label, at, flags = ''] = s.slice(1).split('|').map(v => v.trim());
      const spot = { label, at, steps: [] };
      for (const f of flags.split(/\s+/).filter(Boolean)) { if (f === 'opt') spot.opt = 1; else if (f === 'last') spot.last = 1; else Object.assign(spot, attrs(f)); }
      blk.spots.push(spot); cur = spot.steps; continue;
    }
    if (blk?.t === 'parley') {
      if (s.startsWith('? ')) { round = { q: line(s.slice(2)), o: [] }; blk.rounds.push(round); continue; }
      if (s.startsWith('! ')) { blk.no = line(s.slice(2)); continue; }
      if (s.startsWith('^ ')) { blk.yes = line(s.slice(2)); continue; }
      const m = s.match(/^([+\-~]) (\w+) \| (.+)$/);
      if (!m || !round) die(`bad parley line "${s}"`);
      if (!APPROACH.includes(m[2])) die(`unknown approach ${m[2]}`);
      const [mine, ...rep] = m[3].split('|').map(v => v.trim());
      const o = { g: m[1] === '+' ? 1 : m[1] === '-' ? -1 : 0, a: m[2] };
      const em = mine.match(/^(\w+)(\[[^\]]+\])?: (.+)$/), ok = em && EMOS.includes(em[1]);
      if (m[2] === 'mum' || mine.startsWith('(')) o.label = mine.replace(/^\(|\)$/g, '');
      else o.say = line(`${blk.me || sc.me || 'laz'} ${ok ? em[1] + (em[2] || '') : 'calm'}: ${ok ? em[3] : mine}`);
      o.r = rep.filter(Boolean).map(line);
      blk.rounds.at(-1).o.push(o); continue;
    }
    if (blk?.t === 'play') {
      const m = s.match(/^@(\d*\.?\d+|\w+) (.+)$/) || die(`bad bark "${s}"`);
      blk.barks.push({ at: isNaN(+m[1]) ? m[1] : +m[1], ...line(m[2]) }); continue;
    }
    if (blk?.t === 'explore' && !blk.spots.length) die('line outside a spot');
    cur.push(line(s));
  }
  if (blk) die('unclosed block');
  return ch;
}

export function* lines(ch) {
  const walk = function* (steps) {
    for (const s of steps) {
      if (s.t === 'say') yield s;
      else if (s.t === 'explore') for (const p of s.spots) yield* walk(p.steps);
      else if (s.t === 'play') yield* s.barks;
      else if (s.t === 'parley') {
        if (s.no) yield s.no; if (s.yes) yield s.yes;
        for (const r of s.rounds) { yield r.q; for (const o of r.o) { if (o.say) yield o.say; yield* o.r; } }
      }
    }
  };
  for (const sc of ch.scenes) yield* walk(sc.steps);
}

// The main activity of a scene, for the chapter list.
function kindOf(sc) {
  const plays = sc.steps.filter(s => s.t === 'play'), big = plays.find(s => s.k !== 'rite');
  if (big) return big.k === 'trek' && big.wagon ? 'wagon' : big.k === 'fly' && big.space ? 'space' : big.k;
  return sc.steps.find(s => s.t === 'parley')?.t || sc.steps.find(s => s.t === 'explore')?.t || (plays.length ? 'rite' : 'talk');
}

// Notebook entries are read aloud by the archivist.
const NOTE_TONE = [[/Notebook: cats|knafn|decimal clock|lazy man|Low profile|Scheherazade|Macdougal|Behind the lines|Arabelle|Many names|Tinkers|New Canaveral|Roping down|Happy Valley|Dragons|Buck$/, 'wry'],
  [/Buck's stone|wild goose/, 'sad'], [/No man's land|clipping|slacker|Guns of August|Howard Foundation|Calibration/, 'grave'],
  [/Andy Libby|Gramp|Ira Johnson|One candle|rooftop|Electric Park|Noisy|Ishtar/, 'warm'], [/Lopers/, 'tense'], [/Choosing when|Hopeless Pass|Hold number/, 'awe']];
export const readings = ch => ch.notes.map(n => ({ t: 'say', w: 'justin', e: NOTE_TONE.find(([r]) => r.test(n.title))?.[1] || 'story', x: n.x, id: n.v, n: 1 }));

export function load() {
  return fs.readdirSync(src).filter(f => f.endsWith('.txt')).sort().map(f => parse(fs.readFileSync(path.join(src, f), 'utf8'), f));
}

export function compile(all = load()) {
  const files = {};
  const index = all.map(ch => {
    const f = `c${String(ch.n).padStart(2, '0')}`;
    files[f + '.js'] = `// Generated by tests/time-enough-for-love/compile.mjs\nexport default ${JSON.stringify(ch)};\n`;
    return { n: ch.n, f, title: ch.title, date: ch.date, about: ch.about, kind: ch.kind || 'frame', scenes: ch.scenes.map(s => s.title), kinds: ch.scenes.map(kindOf), notes: ch.notes.map(({ id, title, x, v }) => [id, title, x, v]) };
  });
  files['index.js'] = `// Generated by tests/time-enough-for-love/compile.mjs\nexport const CHAPTERS = ${JSON.stringify(index)};\nexport const loadChapter = f => import(\`./\${f}.js\`).then(m => m.default);\n`;
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = load();
  if (process.argv[2] === '--lines') { fs.writeFileSync(process.argv[3], JSON.stringify(all.flatMap(ch => [...lines(ch), ...readings(ch)].map(l => ({ ...l, say: l.say || l.x, note: l.note || '', ch: ch.n }))))); process.exit(0); }
  fs.mkdirSync(out, { recursive: true });
  for (const [f, text] of Object.entries(compile(all))) fs.writeFileSync(path.join(out, f), text);
  let words = 0, count = 0;
  for (const ch of all) for (const l of lines(ch)) { words += l.x.split(/\s+/).length; count++; }
  console.log(`${all.length} chapters, ${all.reduce((a, c) => a + c.scenes.length, 0)} scenes, ${count} lines, ${words} words, ${all.reduce((a, c) => a + c.notes.length, 0)} notes`);
}

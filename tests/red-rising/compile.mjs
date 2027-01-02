// Compiles the chapter scripts in tests/red-rising/script into
// games/red-rising/js/story/cNN.js and an index.
//   node tests/red-rising/compile.mjs [--lines out.json]
//
// Script grammar, one directive per line:
//   # 3 | Title
//   @about Summary shown in chapter select
//   ## Scene title | set=x mood=y music=z
//   % 24                     source page of what follows (see the coverage map)
//   @cast who mark [pose] [key=val]
//   @do cmd args...          staging cue run in sequence
//   N emo: narration         who emo: dialogue        who.alias emo: shown under another name
//   who emo!: line           a key line, given extra takes
//   who emo{note}: line      a specific acting direction
//   ^who emo: over a comm    ~who emo: from a broadcast
//   = Title | codex entry unlocked here
//   >explore goal="..."      then *Label | mark | flags  followed by lines, closed by <
//   >parley with=who need=2 goal="..."
//      ? who emo: opening line
//      + emo: my line | who emo: reply     (+ good, - bad, ~ mixed; "(label)" instead of a spoken line)
//      ! who emo: reply used when a bad option gives none
//   >play kind key=val ...   then @0.4 who emo: line spoken at that progress
//   >> kind key=val          a short game inside an explore spot
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, 'script');
const out = path.join(here, '../../games/red-rising/js/story');

export const EMOS = 'calm warm joy laugh wry proud angry cold scorn sad grief fear dread awe tense urgent weary grave sly tender curious fierce resolve hushed pain shock command triumph think sing smug plead'.split(' ');
export const PARTS = [[1, 'I', 'Slave'], [7, 'II', 'Reborn'], [20, 'III', 'Gold'], [34, 'IV', 'Reaper']];
export const partOf = n => PARTS.filter(p => p[0] <= n).at(-1);

export function attrs(s) {
  const o = {};
  for (const m of s.matchAll(/(\w+)=("([^"]*)"|\S+)/g)) {
    const v = m[3] ?? m[2];
    o[m[1]] = m[3] === undefined && /^-?\d*\.?\d+$/.test(v) ? Number(v) : v;
  }
  return o;
}
export const lineId = (who, emo, fx, text) => crypto.createHash('sha1').update(`${who}|${emo}|${fx}|${text}`).digest('hex').slice(0, 10);
const LINE = /^([~^]?)(\w+)(?:\.(\w+))? (\w+)(!?)(?:\{([^}]*)\})?: (.+)$/;

export function parse(text, file = '?') {
  const all = [];
  let ch = null, sc = null, blk = null, cur = null, round = null, ln = 0, page = 0, turned = false;
  const die = m => { throw new Error(`${file}:${ln}: ${m}`); };
  const line = s => {
    const m = s.match(LINE);
    if (!m) die(`cannot read "${s}"`);
    const who = m[2] === 'N' ? 'darrow' : m[2], emo = m[4], x = m[7].trim();
    if (!EMOS.includes(emo)) die(`unknown emotion ${emo}`);
    if (/[0-9]/.test(x)) die(`spell out numbers: "${x}"`);
    const fx = m[1] === '~' ? 'holo' : m[1] === '^' ? 'radio' : '';
    const l = { t: 'say', w: who, e: emo, x, id: lineId(who, emo, fx, x), p: page };
    if (m[2] === 'N') l.n = 1;
    if (fx) l.fx = fx;
    if (m[3]) l.as = m[3];
    // direction stays out of the shipped script
    Object.defineProperty(l, 'dir', { value: { key: !!m[5], note: m[6] || '' }, enumerable: false });
    return l;
  };
  for (const raw of text.split('\n')) {
    ln++;
    const s = raw.trim();
    if (!s || s.startsWith('//')) continue;
    if (s.startsWith('% ')) { page = +s.slice(2); if (!page) die('bad page'); turned = true; continue; }
    if (s.startsWith('# ')) {
      if (blk) die('unclosed block');
      const [n, title] = s.slice(2).split('|').map(v => v.trim());
      ch = { n: +n, title, scenes: [], notes: [] }; all.push(ch); sc = null; continue;
    }
    if (s.startsWith('@about ')) { ch.about = s.slice(7); continue; }
    if (s.startsWith('## ')) {
      if (blk) die('unclosed block');
      const [title, a] = s.slice(3).split('|');
      sc = { title: title.trim(), ...attrs(a || ''), cast: [], steps: [], p0: page }; turned = false;
      if (!sc.set) die('scene needs a set');
      ch.scenes.push(sc); cur = sc.steps; continue;
    }
    if (!sc) die('text before first scene');
    if (turned && !blk && !sc.steps.length && !s.startsWith('@cast')) sc.p0 = page;
    turned = false;
    sc.p1 = page;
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
      ch.notes.push({ id, title, x, sc: ch.scenes.length - 1, p: page }); cur.push({ t: 'note', id }); continue;
    }
    if (s.startsWith('>> ')) { const [k, ...r] = s.slice(3).split(/\s+/); cur.push({ t: 'play', k, ...attrs(r.join(' ')), barks: [], p: page }); continue; }
    if (s.startsWith('>')) {
      if (blk) die('nested block');
      const [, kind, a = ''] = s.match(/^>(\w+)\s*(.*)$/) || die('bad block');
      if (kind === 'explore') blk = { t: 'explore', ...attrs(a), spots: [], p: page };
      else if (kind === 'parley') blk = { t: 'parley', ...attrs(a), rounds: [], p: page };
      else if (kind === 'play') { const [k, ...r] = a.split(/\s+/); blk = { t: 'play', k, ...attrs(r.join(' ')), barks: [], p: page }; }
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
      const m = s.match(/^([+\-~]) (.+)$/);
      if (!m || !round) die(`bad parley line "${s}"`);
      const [mine, ...rep] = m[2].split('|').map(v => v.trim());
      const o = { g: m[1] === '+' ? 1 : m[1] === '-' ? -1 : 0 };
      if (mine.startsWith('(')) o.label = mine.replace(/^\(|\)$/g, '');
      else o.say = line(`darrow ${/^\w+!?(\{[^}]*\})?: /.test(mine) ? mine : 'calm: ' + mine}`);
      o.r = rep.filter(Boolean).map(line);
      round.o.push(o); continue;
    }
    if (blk?.t === 'play') {
      const m = s.match(/^@(\d*\.?\d+) (.+)$/) || die(`bad bark "${s}"`);
      const l = line(m[2]); l.at = +m[1]; blk.barks.push(l); continue;
    }
    if (blk?.t === 'explore' && !blk.spots.length) die('line outside a spot');
    cur.push(line(s));
  }
  if (blk) die('unclosed block');
  return all;
}

export function* lines(ch) {
  const walk = function* (steps) {
    for (const s of steps) {
      if (s.t === 'say') yield s;
      else if (s.t === 'explore') for (const p of s.spots) yield* walk(p.steps);
      else if (s.t === 'play') yield* s.barks;
      else if (s.t === 'parley') {
        for (const r of s.rounds) { yield r.q; for (const o of r.o) { if (o.say) yield o.say; yield* o.r; } }
        if (s.no) yield s.no;
      }
    }
  };
  for (const sc of ch.scenes) yield* walk(sc.steps);
}
export function* steps(list) {
  for (const s of list) { yield s; if (s.t === 'explore') for (const p of s.spots) yield* steps(p.steps); }
}

// The main activity of a scene, for the chapter list.
function kindOf(sc) {
  const all = [...steps(sc.steps)], plays = all.filter(s => s.t === 'play'), big = plays.find(s => s.k !== 'rite');
  if (big) return big.k === 'run' ? big.by || 'foot' : big.k === 'fight' && big.boss && !big.n ? 'duel' : big.k;
  return all.find(s => s.t === 'parley')?.t || all.find(s => s.t === 'explore')?.t || (plays.length ? 'rite' : 'talk');
}

export function load() {
  return fs.readdirSync(src).filter(f => f.endsWith('.txt')).sort().flatMap(f => parse(fs.readFileSync(path.join(src, f), 'utf8'), f));
}

export function compile(all = load()) {
  const files = {};
  const index = all.map(ch => {
    const f = `c${String(ch.n).padStart(2, '0')}`;
    files[f + '.js'] = `// Generated by tests/red-rising/compile.mjs\nexport default ${JSON.stringify(ch)};\n`;
    return { n: ch.n, f, title: ch.title, part: partOf(ch.n)[1], about: ch.about, scenes: ch.scenes.map(s => s.title), kinds: ch.scenes.map(kindOf), notes: ch.notes.map(({ id, title, x }) => [id, title, x]) };
  });
  files['index.js'] = `// Generated by tests/red-rising/compile.mjs\nexport const PARTS = ${JSON.stringify(PARTS)};\nexport const CHAPTERS = ${JSON.stringify(index)};\nexport const loadChapter = f => import(\`./\${f}.js\`).then(m => m.default);\n`;
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = load();
  if (process.argv[2] === '--lines') { fs.writeFileSync(process.argv[3], JSON.stringify(all.flatMap(ch => [...lines(ch)].map(l => ({ ...l, ...l.dir, ch: ch.n }))))); process.exit(0); }
  fs.mkdirSync(out, { recursive: true });
  for (const [f, text] of Object.entries(compile(all))) fs.writeFileSync(path.join(out, f), text);
  let words = 0, count = 0;
  for (const ch of all) for (const l of lines(ch)) { words += l.x.split(/\s+/).length; count++; }
  console.log(`${all.length} chapters, ${all.reduce((a, c) => a + c.scenes.length, 0)} scenes, ${count} lines, ${words} words, ${all.reduce((a, c) => a + c.notes.length, 0)} notes`);
}

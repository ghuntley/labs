// Compiles the episode scripts in tests/feed/script into games/feed/js/story/cNN.js and an index.
//   node tests/feed/compile.mjs
//
// One directive per line:
//   # 3 | Title | Part
//   @about Summary for the chapter list
//   ## Scene title | set=x mood=y music=z src=5,f3 feed=on pct=87.3
//        src names the novel's chapters (f3 is the third feed interlude).
//   //= What this scene carries over from the novel (kept for the coverage map only).
//   @cast who mark [pose] [key=val]
//   @do cmd args...
//   N mood/acting note: narration by Titus
//   who mood/acting note: spoken aloud
//   ~who mood: m-chat          ^who mood: feed broadcast          *who mood: recorded message or memory
//   who.alias mood: the same voice under another name
//   = Title | entry for the notebook
//   >explore goal="..."      *Label | mark | opt last who=x     then lines, closed by <
//   >chat with=who goal="..."
//      ? who mood: opening line
//      + own | mood: my line | who mood: reply     (+ good, - poor, ~ mixed; (text) is an unspoken action)
//   >play kind key=val ...   @0.4 who mood: line at that progress     % item | item   items for the game
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, 'script');
const out = path.join(here, '../../games/feed/js/story');

export const MOODS = Object.keys(JSON.parse(fs.readFileSync(path.join(here, 'voice/moods.json'), 'utf8')));
export const VOICES = Object.keys(JSON.parse(fs.readFileSync(path.join(here, 'voice/cast.json'), 'utf8')));
export const APPROACH = ['own', 'feed', 'crew', 'quiet'];
export const SOUNDS = ['laugh', 'sigh', 'gasp', 'breath', 'hm', 'cough', 'um'];

export function attrs(s) {
  const o = {};
  for (const m of s.matchAll(/(\w+)=("([^"]*)"|\S+)/g)) {
    const v = m[3] ?? m[2];
    o[m[1]] = m[3] === undefined && m[1] !== 'src' && /^-?\d*\.?\d+$/.test(v) ? Number(v) : v;
  }
  return o;
}
export const lineId = (who, emo, fx, text) => crypto.createHash('sha1').update(`${who}|${emo}|${fx}|${text}`).digest('hex').slice(0, 10);
const clean = t => t.replace(/\{[a-z]+\}\s*/g, '').replace(/\s+/g, ' ').trim();

export function parse(text, file = '?') {
  const ch = { scenes: [], notes: [] };
  let sc = null, blk = null, cur = null, round = null, ln = 0;
  const die = m => { throw new Error(`${file}:${ln}: ${m}`); };
  const line = s => {
    const m = s.match(/^([~^*]?)(\w+)(?:\.(\w+))? (\w+)(?:\/([^:]+))?: (.+)$/);
    if (!m) die(`cannot read "${s}"`);
    const who = m[2] === 'N' ? 'titus' : m[2], emo = m[4];
    if (!VOICES.includes(who)) die(`unknown voice ${who}`);
    if (!MOODS.includes(emo)) die(`unknown mood ${emo}`);
    const fx = { '~': 'chat', '^': 'feed', '*': 'mem' }[m[1]] || '';
    const say = m[6].trim();
    for (const [, k] of say.matchAll(/\{([a-z]+)\}/g)) if (!SOUNDS.includes(k)) die(`unknown sound ${k}`);
    const x = clean(say);
    const l = { t: 'say', w: who, e: emo, x, id: lineId(who, emo, fx, say) };
    if (m[2] === 'N') l.n = 1;
    if (fx) l.fx = fx;
    if (m[3]) l.as = m[3];
    Object.defineProperty(l, 'dir', { value: { say, note: (m[5] || '').trim() }, enumerable: false });
    return l;
  };
  for (const raw of text.split('\n')) {
    ln++;
    const s = raw.trim();
    if (s.startsWith('//=') && sc) { sc.cover = (sc.cover ? sc.cover + ' ' : '') + s.slice(3).trim(); continue; }
    if (!s || s.startsWith('//')) continue;
    if (s.startsWith('# ')) { const [n, title, part] = s.slice(2).split('|').map(v => v.trim()); Object.assign(ch, { n: +n, title, part }); continue; }
    if (s.startsWith('@about ')) { ch.about = s.slice(7); continue; }
    if (s.startsWith('## ')) {
      if (blk) die('unclosed block');
      const [title, a] = s.slice(3).split('|');
      sc = { title: title.trim(), ...attrs(a || ''), cast: [], steps: [] };
      if (!sc.set) die('scene needs a set');
      if (!sc.src) die('scene needs src');
      ch.scenes.push(sc); cur = sc.steps; continue;
    }
    if (!sc) die('text before first scene');
    if (s.startsWith('@cast ')) {
      const [who, at, ...rest] = s.slice(6).split(/\s+/);
      const c = { w: who, at, ...attrs(rest.join(' ')) };
      const pose = rest.find(r => !r.includes('=')); if (pose) c.pose = pose;
      sc.cast.push(c); cur = sc.steps; continue;
    }
    if (s.startsWith('@do ')) { const [c, ...a] = s.slice(4).split(/\s+/); cur.push({ t: 'do', c, a }); continue; }
    if (s.startsWith('= ')) {
      const [title, x] = s.slice(2).split('|').map(v => v.trim());
      if (!x) die('note needs text');
      const id = `${ch.n}.${ch.notes.length}`;
      ch.notes.push({ id, title, x, sc: ch.scenes.length - 1 }); cur.push({ t: 'note', id }); continue;
    }
    if (s.startsWith('>')) {
      if (blk) die('nested block');
      const [, kind, a = ''] = s.match(/^>(\w+)\s*(.*)$/) || die('bad block');
      if (kind === 'explore') blk = { t: 'explore', ...attrs(a), spots: [] };
      else if (kind === 'chat') blk = { t: 'chat', ...attrs(a), rounds: [] };
      else if (kind === 'play') { const [k, ...r] = a.split(/\s+/); blk = { t: 'play', k, ...attrs(r.join(' ')), barks: [] }; }
      else die(`unknown block ${kind}`);
      sc.steps.push(blk); cur = []; round = null; continue;
    }
    if (s === '<') { if (!blk) die('stray <'); blk = null; cur = sc.steps; continue; }
    if (blk?.t === 'explore' && /^\*[A-Z(]/.test(s)) {
      const [label, at, flags = ''] = s.slice(1).split('|').map(v => v.trim());
      const spot = { label, at, steps: [] };
      for (const f of flags.split(/\s+/).filter(Boolean)) { if (f === 'opt') spot.opt = 1; else if (f === 'last') spot.last = 1; else Object.assign(spot, attrs(f)); }
      blk.spots.push(spot); cur = spot.steps; continue;
    }
    if (blk?.t === 'chat') {
      if (s.startsWith('? ')) { round = { q: line(s.slice(2)), o: [] }; blk.rounds.push(round); continue; }
      const m = s.match(/^([+\-~]) (\w+) \| (.+)$/);
      if (!m || !round) die(`bad chat line "${s}"`);
      if (!APPROACH.includes(m[2])) die(`unknown approach ${m[2]}`);
      const [mine, ...rep] = m[3].split('|').map(v => v.trim());
      const o = { g: m[1] === '+' ? 1 : m[1] === '-' ? -1 : 0, a: m[2] };
      if (mine.startsWith('(')) o.label = mine.replace(/^\(|\)$/g, '');
      else {
        const me = blk.me || sc.me || 'titus', pre = /^[~^]/.test(mine) ? mine[0] : (round.q.fx === 'chat' ? '~' : '');
        o.say = line(`${pre}${me} ${mine.replace(/^[~^]/, '')}`);
      }
      o.r = rep.filter(Boolean).map(line);
      round.o.push(o); continue;
    }
    if (blk?.t === 'play') {
      if (s.startsWith('% ')) { (blk.items ||= []).push(s.slice(2).split('|').map(v => v.trim())); continue; }
      const m = s.match(/^@(\d*\.?\d+) (.+)$/) || die(`bad bark "${s}"`);
      blk.barks.push(Object.assign(line(m[2]), { at: +m[1] })); continue;
    }
    if (blk?.t === 'explore' && !blk.spots.length) die('line outside a spot');
    cur.push(line(s));
  }
  if (blk) die('unclosed block');
  return ch;
}

export function* lines(ch) {
  const walk = function* (steps, where) {
    for (const s of steps) {
      if (s.t === 'say') yield Object.defineProperty({ ...s, where }, 'dir', { value: s.dir });
      else if (s.t === 'explore') for (const p of s.spots) yield* walk(p.steps, `${p.opt ? 'optional' : 'objective'}: ${p.label}`);
      else if (s.t === 'play') yield* walk(s.barks, `during ${s.k}`);
      else if (s.t === 'chat') for (const r of s.rounds) { yield* walk([r.q], 'conversation'); for (const o of r.o) yield* walk([...(o.say ? [o.say] : []), ...o.r], 'conversation choice'); }
    }
  };
  for (const sc of ch.scenes) yield* walk(sc.steps, 'scene');
}

function kindOf(sc) {
  const plays = sc.steps.filter(s => s.t === 'play'), big = plays.find(s => s.k !== 'rite');
  if (big) return big.k;
  return sc.steps.find(s => s.t === 'chat')?.t || sc.steps.find(s => s.t === 'explore')?.t || (plays.length ? 'rite' : 'talk');
}

export function load() {
  return fs.readdirSync(src).filter(f => f.endsWith('.txt')).sort().map(f => parse(fs.readFileSync(path.join(src, f), 'utf8'), f));
}

export function compile(all = load()) {
  const files = {};
  const index = all.map(ch => {
    const f = `c${String(ch.n).padStart(2, '0')}`;
    const body = { ...ch, scenes: ch.scenes.map(({ cover, ...s }) => s) };
    files[f + '.js'] = `// Generated by tests/feed/compile.mjs\nexport default ${JSON.stringify(body)};\n`;
    if (!ch.n) return null;
    return { n: ch.n, f, title: ch.title, part: ch.part, about: ch.about, scenes: ch.scenes.map(s => s.title), kinds: ch.scenes.map(kindOf), notes: ch.notes.map(({ id, title, x }) => [id, title, x]) };
  }).filter(Boolean);
  files['index.js'] = `// Generated by tests/feed/compile.mjs\nexport const CHAPTERS = ${JSON.stringify(index)};\nexport const loadChapter = f => import(\`./\${f}.js\`).then(m => m.default);\n`;
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = load();
  if (process.argv[2] === '--lines') {
    const book = {}, seen = new Set();
    for (const ch of all) book[ch.n] = [...lines(ch)].filter(l => !seen.has(l.id) && seen.add(l.id)).map(l => ({ v: l.id, w: l.w, t: l.x, m: l.e, fx: l.fx || (l.n ? 'n' : ''), say: l.dir.say, note: l.dir.note }));
    fs.writeFileSync(process.argv[3], JSON.stringify(book)); process.exit(0);
  }
  fs.mkdirSync(out, { recursive: true });
  for (const [f, text] of Object.entries(compile(all))) fs.writeFileSync(path.join(out, f), text);
  let words = 0, count = 0;
  for (const ch of all) for (const l of lines(ch)) { words += l.x.split(/\s+/).length; count++; }
  console.log(`${all.length} episodes, ${all.reduce((a, c) => a + c.scenes.length, 0)} scenes, ${count} lines, ${words} words (~${Math.round(words / 155)} min), ${all.reduce((a, c) => a + c.notes.length, 0)} notes`);
}

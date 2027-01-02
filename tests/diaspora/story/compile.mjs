// Compiles the directed script in this folder into games/diaspora/story/.
//   node tests/diaspora/story/compile.mjs [lines.json]
// With a path, also writes the list of spoken lines for the voice studio.
//
// Format
//   # n | Title | Place and date | Summary
//   == id | Scene title
//   set NAME / music NAME / body LOOK / cast WHO LOOK SPOT [POSE]
//   talk ... end                         spoken lines and cues
//   who:mood/acting note | Text          {laugh} {sigh} {gasp} {hm} are performed, not shown
//   ! cue ARGS / ! sfx NAME
//   roam Objective ... end               need|see|then SPOT | Label ... done, follow WHO N, slices N, hazard NAME, rush SEC
//   play ENGINE VARIANT | Objective ... end
//   @0.4 who:mood/note | Text            a line spoken partway through a challenge
//   ask Prompt ... > Option ... end
//   bark KEY who:mood/note | Text
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = new URL('./', import.meta.url);
const out = new URL('../../../games/diaspora/story/', here);
const moods = JSON.parse(readFileSync(new URL('../voice/moods.json', here)));
const LINE = /^([a-z0-9]+):([a-z]+)(?:\/([^|]*?))?\s*\|\s*(.+)$/;

export function compile(src, file = '?') {
  const rows = src.split('\n').map((t, i) => [t.trim(), i + 1]).filter(([t]) => t && !t.startsWith('//'));
  let i = 0;
  const fail = (m, r = rows[Math.min(i, rows.length - 1)]) => { throw new Error(`${file}:${r[1]} ${m}: ${r[0]}`); };
  const split = t => t.split('|').map(s => s.trim());
  const head = split(rows[i++][0].replace(/^# /, ''));
  const ch = { n: +head[0], title: head[1], where: head[2], blurb: head[3], scenes: [] };
  const lines = [];
  const line = (t, r) => {
    const m = LINE.exec(t); if (!m) fail('bad line', r);
    const [, w, mood, note = '', say] = m;
    if (!moods[mood]) fail('unknown mood', r);
    const text = say.replace(/\{[a-z]+\}\s*/g, '').trim();
    const v = createHash('sha1').update(`${w}|${mood}|${note}|${say}`).digest('hex').slice(0, 10);
    lines.push({ v, w, m: mood, note, say, t: text });
    return { k: 'say', w, m: mood, t: text, v };
  };
  const item = r => {
    const t = r[0];
    if (t.startsWith('! ')) { const [k, ...a] = t.slice(2).split(/\s+/); return { k, a }; }
    return line(t, r);
  };
  const block = stop => { const b = []; while (i < rows.length && !stop(rows[i][0])) b.push(item(rows[i++])); return b; };
  const close = () => { if (rows[i]?.[0] !== 'end') fail('missing end'); i++; };
  const timed = () => {
    const at = [];
    while (rows[i][0].startsWith('@')) { const r = rows[i++]; const m = /^@([\d.]+) (.+)$/.exec(r[0]); at.push({ at: +m[1], ...line(m[2], r) }); }
    return at;
  };
  while (i < rows.length) {
    const r = rows[i++];
    if (!r[0].startsWith('== ')) fail('expected scene', r);
    const [id, title] = split(r[0].slice(3));
    const sc = { id, title, cast: [], steps: [] };
    ch.scenes.push(sc);
    while (i < rows.length && !rows[i][0].startsWith('== ')) {
      const r = rows[i++], [cmd, ...rest] = r[0].split(' '), arg = rest.join(' ');
      if (cmd === 'set' || cmd === 'music' || cmd === 'body') sc[cmd] = arg;
      else if (cmd === 'cast') sc.cast.push(rest);
      else if (cmd === 'talk') { sc.steps.push({ k: 'talk', b: block(t => t === 'end') }); close(); }
      else if (cmd === 'bark') sc.steps.push({ ...line(rest.slice(1).join(' '), r), k: 'bark', key: rest[0] });
      else if (cmd === 'play') { const [ev, goal] = split(arg); const [eng, v] = ev.split(' '); sc.steps.push({ k: 'play', eng, v, goal, at: timed() }); close(); }
      else if (cmd === 'ask') {
        const st = { k: 'ask', q: arg, o: [] };
        while (rows[i][0].startsWith('> ')) { const t = rows[i++][0].slice(2); st.o.push({ t, b: block(t => t === 'end' || t.startsWith('> ')) }); }
        close(); sc.steps.push(st);
      } else if (cmd === 'roam') {
        const st = { k: 'roam', goal: arg, spots: [] };
        while (rows[i][0] !== 'end') {
          const r = rows[i++], [c, ...a] = r[0].split(' ');
          if (c === 'slices') st.slices = +a[0];
          else if (c === 'hazard') st.hazard = a[0];
          else if (c === 'follow') { st.follow = { who: a[0], n: +a[1], at: timed() }; }
          else if (c === 'need' || c === 'see' || c === 'then') {
            const [id, label] = split(a.join(' '));
            const sp = { id, label, kind: c };
            if (rows[i][0].startsWith('rush ')) sp.rush = +rows[i++][0].split(' ')[1];
            sp.b = block(t => t === 'done');
            if (rows[i]?.[0] !== 'done') fail('missing done'); i++;
            st.spots.push(sp);
          } else fail('bad roam command', r);
        }
        close(); sc.steps.push(st);
      } else fail('unknown command', r);
    }
  }
  return { ch, lines };
}

export function all() {
  return readdirSync(here).filter(f => /^ch\d+\.txt$/.test(f)).sort().map(f => compile(readFileSync(new URL(f, here), 'utf8'), f));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(out, { recursive: true });
  const book = {}, index = [];
  let words = 0, count = 0;
  for (const { ch, lines } of all()) {
    book[ch.n] = lines; count += lines.length; words += lines.reduce((s, l) => s + l.t.split(/\s+/).length, 0);
    writeFileSync(new URL(`ch${ch.n}.js`, out), `export default ${JSON.stringify(ch)};\n`);
    index.push({ n: ch.n, title: ch.title, where: ch.where, blurb: ch.blurb, scenes: ch.scenes.map(s => ({ id: s.id, title: s.title, set: s.set })) });
  }
  writeFileSync(new URL('index.js', out), `// Generated by tests/diaspora/story/compile.mjs\nexport const CHAPTERS = ${JSON.stringify(index, null, 1)};\n`);
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(book));
  console.log(`${index.length} chapters, ${count} lines, ${words} words, about ${Math.round(words / 150)} minutes`);
}

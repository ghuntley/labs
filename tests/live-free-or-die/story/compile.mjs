// Compiles the chapter scripts here into games/live-free-or-die/story/.
//   node tests/live-free-or-die/story/compile.mjs [lines.json]
//
//   # 3 | Title | Summary | part
//   == id | Scene title
//   set <stage>            music <track>
//   2.4 ty:wry/acting note | Spoken line
//        2.4 is the book section (chapter index.scene) the line adapts; 2.4-2.6 covers several.
//        A leading * marks a key line. {laugh} {sigh} {gasp} {chuckle} {scoff} {groan} {cough} {breath}
//        are heard but not shown. "calm, then angry" turns the delivery partway through.
//   ! fx <name>            a staging cue
//   ? prompt               * choice label [+effect]   ...lines   end?
//   play <mission> | Title
//     @start|@half|@late|@win|@lose|<event> <line>     (a line without a source keeps the previous one)
//   end
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SPEAKERS } from './speakers.mjs';

const here = new URL('./', import.meta.url);
const out = new URL('../../../games/live-free-or-die/story/', import.meta.url);
export const MOODS = 'warm tender joy excite triumph joke wry smug sly scorn menace cold flat angry annoy bitter command resolve grand solemn awe shock curious think brisk confuse doubt nervous fear urgent plead sad grief weary pain relief hope tense dread whisper tipsy news'.split(' ');
export const SOUNDS = ['laugh', 'sigh', 'gasp', 'chuckle', 'scoff', 'groan', 'cough', 'breath'];
const LINE = /^(\*?)(\d+)\.(\d+)(?:-(\d+)\.(\d+))?\s+([a-z0-9]+):([a-z]+)(?:\/([^|]+?))?\s*\|\s*(.+)$/;
export const voiceId = (who, text) => createHash('sha1').update(who + '|' + text).digest('hex').slice(0, 10);
export const clean = t => t.replace(/\{[a-z]+\}\s*/g, '').replace(/\s+/g, ' ').trim();

export function parse(src, file = '?') {
  const rows = src.split('\n').map((t, i) => ({ t: t.trim(), i: i + 1 })).filter(r => r.t && !r.t.startsWith('//'));
  const ch = { scenes: [] }; let sc = null, k = 0, last = '0.1';
  const die = (r, m) => { throw new Error(`${file}:${r?.i}: ${m}: ${r?.t}`); };
  const line = (r, t = r.t) => {
    if (!/^\*?\d/.test(t)) t = t.startsWith('*') ? '*' + last + ' ' + t.slice(1) : last + ' ' + t;
    const m = LINE.exec(t); if (!m) die(r, 'bad line');
    last = `${m[2]}.${m[3]}`;
    if (!SPEAKERS[m[6]]) die(r, 'unknown speaker');
    if (!MOODS.includes(m[7])) die(r, 'unknown mood');
    const say = m[9].trim();
    for (const [, s] of say.matchAll(/\{([a-z]+)\}/g)) if (!SOUNDS.includes(s)) die(r, 'unknown sound');
    const o = { w: m[6], m: m[7], t: clean(say), v: voiceId(m[6], say) };
    Object.defineProperty(o, 'dir', { value: { say, note: m[8]?.trim() || '', key: !!m[1], src: `${m[2]}.${m[3]}`, src2: m[4] ? `${m[4]}.${m[5]}` : null }, enumerable: false });
    return o;
  };
  const talk = () => { let s = sc.steps.at(-1); if (s?.k !== 'talk') sc.steps.push(s = { k: 'talk', body: [] }); return s.body; };
  const block = stops => {
    const body = [];
    while (k < rows.length) {
      const r = rows[k]; if (stops(r.t)) return body; k++;
      if (r.t.startsWith('!')) { const [c, ...a] = r.t.slice(1).trim().split(/\s+/); body.push({ c, a }); } else body.push(line(r));
    }
    die(rows.at(-1), 'unterminated');
  };
  while (k < rows.length) {
    const r = rows[k++], [w, ...a] = r.t.split(/\s+/), rest = r.t.slice(w.length).trim();
    if (w === '#') { const [n, title, sub, part] = rest.split('|').map(s => s.trim()); Object.assign(ch, { n: +n, title, sub, part: +part }); continue; }
    if (w === '==') { const [id, title] = rest.split('|').map(s => s.trim()); ch.scenes.push(sc = { id, title, set: 'earth', music: 'calm', steps: [] }); continue; }
    if (!sc) die(r, 'outside scene');
    if (w === 'set') { if (sc.steps.length) talk().push({ c: 'set', a }); else sc.set = a[0]; }
    else if (w === 'music') { if (sc.steps.length) talk().push({ c: 'music', a }); else sc.music = a[0]; }
    else if (w === '!') talk().push({ c: a[0], a: a.slice(1) });
    else if (w === '?') {
      const q = { ask: rest, opts: [] };
      while (rows[k]?.t.startsWith('* ')) {
        let label = rows[k++].t.slice(2).trim(), fx;
        const m = /\s*\[([^\]]+)\]$/.exec(label); if (m) { fx = m[1]; label = label.slice(0, m.index); }
        q.opts.push({ label, fx, body: block(t => t.startsWith('* ') || t === 'end?') });
      }
      if (rows[k]?.t !== 'end?') die(r, 'unterminated choice'); k++; talk().push(q);
    } else if (w === 'play') {
      const [id, title] = rest.split('|').map(s => s.trim()); const st = { k: 'play', id, title, cues: {} };
      for (;;) {
        const q = rows[k++]; if (!q) die(r, 'unterminated play'); if (q.t === 'end') break;
        const m = /^@(\w+)\s+(.+)$/.exec(q.t); if (!m) die(q, 'bad cue');
        (st.cues[m[1]] ||= []).push(line(q, m[2]));
      }
      sc.steps.push(st);
    } else talk().push(line(r));
  }
  return ch;
}

export function* lines(ch) {
  for (const sc of ch.scenes) for (const st of sc.steps) {
    const at = `${ch.n}.${sc.id}`;
    if (st.k === 'talk') for (const b of st.body) {
      if (b.t) yield { ...b, dir: b.dir, where: at, sc };
      else if (b.opts) for (const o of b.opts) for (const l of o.body) if (l.t) yield { ...l, dir: l.dir, where: `${at} (choice “${o.label}”)`, sc };
    } else for (const [e, ls] of Object.entries(st.cues)) for (const l of ls) yield { ...l, dir: l.dir, where: `${at} during “${st.title}”`, sc, mission: st };
  }
}

// Shared gameplay reactions: `@group line`.
export function barks() {
  const src = readFileSync(new URL('barks.txt', here), 'utf8').replace(/@([\w.]+)/g, (_, g) => `@${g.replace(/\./g, '__')}`);
  const ch = parse(`# 0 | b | b | 0\n== b | b\nplay b | b\n${src}\nend`, 'barks.txt');
  return Object.fromEntries(Object.entries(ch.scenes[0].steps[0].cues).map(([g, l]) => [g.replace(/__/g, '.'), l]));
}

export const compileAll = () => readdirSync(here).filter(f => /^c\d+\.txt$/.test(f)).sort().map(f => parse(readFileSync(new URL(f, here), 'utf8'), f));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = compileAll(); mkdirSync(out, { recursive: true });
  const head = '// Generated by tests/live-free-or-die/story/compile.mjs. Do not edit.\n';
  let words = 0, count = 0; const voice = {};
  for (const ch of all) {
    writeFileSync(new URL(`c${ch.n}.js`, out), `${head}export default ${JSON.stringify(ch)};\n`);
    const ids = new Set(), list = [];
    for (const l of lines(ch)) if (!ids.has(l.v)) {
      ids.add(l.v); count++; words += l.t.split(/\s+/).length;
      list.push({ v: l.v, w: l.w, voice: SPEAKERS[l.w].voice, look: SPEAKERS[l.w].look, t: l.t, m: l.m, say: l.dir.say, note: l.dir.note, key: l.dir.key });
    }
    voice[ch.n] = list;
  }
  const B = barks(); voice[0] = Object.values(B).flat().map(l => { count++; words += l.t.split(/\s+/).length; return { v: l.v, w: l.w, voice: SPEAKERS[l.w].voice, look: SPEAKERS[l.w].look, t: l.t, m: l.m, say: l.dir.say, note: l.dir.note, key: false }; });
  writeFileSync(new URL('c0.js', out), `${head}export default ${JSON.stringify(B)};\n`);
  const index = all.map(c => ({ n: c.n, title: c.title, sub: c.sub, part: c.part, scenes: c.scenes.map(s => ({ id: s.id, title: s.title, set: s.set, play: s.steps.filter(x => x.k === 'play').map(x => x.id) })) }));
  const sp = Object.fromEntries(Object.entries(SPEAKERS).map(([k, s]) => [k, [s.name, s.look, s.voice]]));
  writeFileSync(new URL('index.js', out), `${head}export const SPEAKERS = ${JSON.stringify(sp)};\nexport const CHAPTERS = ${JSON.stringify(index)};\n`);
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(voice));
  console.log(`${all.length} chapters, ${count} lines, ${words} words (~${Math.round(words / 150)} min)`);
}

// Joins the story with direction.txt into a list of spoken parts.
// node tests/hyperion/voice/script.mjs > script.json
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CHAPTERS } from '../../../games/hyperion/js/story.js';
import { CAST } from '../../../games/hyperion/js/cast.js';

export const EMOTIONS = 'warm joy excite triumph joke wry smug sly menace anger annoy disgust command resolve solemn awe surprise curious think confuse nervous fear urgent plead sad grief guilt bitter weary pain tender relief hope tense dread cold calm flat'.split(' ');
const MODS = 'whisper soft loud shout slow fast breath sigh laugh gasp'.split(' ');
const ALIAS = { archer: 'kassad', chrome: 'kassad', satyr: 'silenus' };
export const canon = w => ALIAS[w] || w || 'narr';

function dir(s, where) {
  const [head, ...mods] = s.trim().split(/\s+/);
  const m = /^(?:(\w+):)?([a-z]+)([123])$/.exec(head);
  if (!m || !EMOTIONS.includes(m[2])) throw new Error(`${where}: bad direction "${s}"`);
  if (m[1] && m[1] !== 'narr' && !CAST[m[1]]) throw new Error(`${where}: unknown speaker ${m[1]}`);
  const o = { who: m[1] && canon(m[1]), emo: m[2], k: +m[3], mods: [] };
  for (const x of mods) {
    if (x.startsWith('emph=')) o.emph = x.slice(5);
    else if (MODS.includes(x)) o.mods.push(x);
    else throw new Error(`${where}: bad modifier ${x}`);
  }
  return o;
}

export function directions() {
  const out = new Map(); let scene;
  readFileSync(new URL('./direction.txt', import.meta.url), 'utf8').split('\n').forEach((raw, i) => {
    const line = raw.trim(), where = `direction.txt:${i + 1}`;
    if (!line || line[0] === '#') return;
    if (line[0] === '@') { scene = line.slice(1); return; }
    const sp = line.indexOf(' '), id = `${scene}.${line.slice(0, sp)}`, rest = line.slice(sp + 1).trim();
    if (out.has(id)) throw new Error(`${where}: ${id} twice`);
    if (rest[0] === '=') {
      const parts = [...rest.slice(1).matchAll(/([^{}/]+?)\s*\{([^}]+)\}/g)].map(m => {
        const [text, note = ''] = m[2].split('|');
        return { ...dir(m[1], where), text: text.trim(), note: note.trim() };
      });
      if (!parts.length || parts.some(p => !p.who)) throw new Error(`${where}: every part needs a speaker`);
      out.set(id, { parts });
    } else {
      const [d, note = ''] = rest.split('|');
      out.set(id, { ...dir(d, where), note: note.trim() });
    }
  });
  return out;
}

// Every line the game can show, in story order.
export function lines() {
  const out = [];
  for (const c of CHAPTERS) for (const s of c.scenes) s.beats.forEach((b, i) => {
    const id = `${s.id}.${i}`, base = { ch: c.id, scene: s.id, mode: s.mode };
    if (b.q) {
      out.push({ ...base, id: id + 'q', kind: 'q', who: 'narr', text: b.q });
      if (b.quiz) out.push({ ...base, id: id + 'a', kind: 'a', who: canon(s.who), text: b.quiz[0] });
      else b.opts.forEach((o, j) => out.push({ ...base, id: `${id}r${j}`, kind: 'r', who: 'narr', text: o[1], choice: o[0] }));
    } else if (b.t) out.push({ ...base, id, kind: 't', who: canon(b.s), text: b.t });
  });
  return out;
}

export function script() {
  const D = directions(), L = lines();
  const res = L.map(l => {
    const d = D.get(l.id); if (!d) throw new Error(`no direction for ${l.id}: ${l.text}`);
    D.delete(l.id);
    const parts = d.parts || [{ ...d, who: d.who || l.who, text: l.text }];
    return { ...l, parts };
  });
  if (D.size) throw new Error(`directions without lines: ${[...D.keys()].join(' ')}`);
  return res;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(script(), null, 0).replace(/\},\{"ch"/g, '},\n{"ch"'));

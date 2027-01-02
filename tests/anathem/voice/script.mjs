// Applies the performance script (voice/script/*.txt) to the parsed story.
// Each line of the script directs one entry:
//   * Title | wry                          the narrator reads the entry as written
//   * Title | {wry} He waits. {@:joy} Hi!  rewritten as segments; @ is the entry's character
//   ~ & ! > =                              intro, praxis brief, outro, epigraph, part blurb
//   ? smug dry                             one mood per Dialog question
// directions.txt adds a note for single segments. A leading [laughs] or [sighs]
// there adds that sound before the words.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ACTS } from '../../../games/anathem/core/acts.js';

const dir = new URL('./script/', import.meta.url);
export const MOODS = JSON.parse(readFileSync(new URL('./moods.json', import.meta.url), 'utf8'));
export const VOICES = readFileSync(new URL('./cast.txt', import.meta.url), 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => l.split('|')[0].trim());
export const EXTRA = { narrator: 'Narrator', stranger: 'A stranger', radio: 'Ground control' };
const known = new Set([...VOICES, 'zhvaern']);

export const clipId = (...a) => createHash('sha1').update(a.filter(Boolean).join('|')).digest('hex').slice(0, 12);

function segments(spec, text, owner, at) {
  const check = (who, mood, t) => {
    if (!MOODS[mood]) throw new Error(`${at}: unknown mood ${mood}`);
    if (!known.has(who)) throw new Error(`${at}: no voice for ${who}`);
    if (!t) throw new Error(`${at}: empty segment`);
    return { who, mood, text: t, id: clipId(who, mood, t) };
  };
  if (!spec.includes('{')) return [check('narrator', spec.trim(), text)];
  if (!spec.startsWith('{')) throw new Error(`${at}: text before first direction`);
  return [...spec.matchAll(/\{(?:([\w@]+):)?(\w+)\}\s*([^{]*)/g)].map(([, w, m, t]) => check(w === '@' ? owner : w || 'narrator', m, t.trim()));
}

function direct(lines, mine) {
  for (const l of readFileSync(new URL('./directions.txt', import.meta.url), 'utf8').split('\n')) {
    if (!l.trim() || l[0] === '#') continue;
    const [, key, i, tag, note] = /^(\S+)\.(\d+) (?:\[([^\]]+)\] )?(.+)$/.exec(l) || [];
    if (!key) throw new Error('bad direction: ' + l);
    if (!mine(key)) continue;
    const s = lines[key]?.[+i]; if (!s) throw new Error('no such line: ' + l);
    s.dir = note.trim(); if (tag) s.tag = tag;
    s.id = clipId(s.who, s.mood, s.text, s.dir, s.tag);
  }
  return lines;
}
// Lore whose words lean on its title: the narrator says the title first.
const TITLED = new Set('2.1 4.0 5.0 6.2 7.0 7.1 9.0 9.1 9.2 9.3 12.0 12.1 12.2 13.0 17.0 17.1 18.0 18.2 19.0 21.0 22.0 23.0 23.1 24.0 24.1 25.0 25.1 26.0 28.2 29.1 30.0 30.2 30.3 31.0 32.2 33.0 34.0 35.0 35.1 36.3 40.2 42.0 44.1 46.0 47.0 47.1 48.0 49.0 49.2 50.4 51.0 52.2 57.0 57.2'.split(' '));
const titled = t => (/[.!?]$/.test(t) ? t : t + '.');
const inStory = k => /^(c\d+\.|p\d+$)/.test(k);
// What the reader sees: speech in quotation marks.
export const shown = segs => segs.map(s => (s.who === 'narrator' ? s.text : `"${s.text}"`)).join(' ');

function read() {
  const parts = [], chs = [];
  for (const f of readdirSync(dir).filter(f => f.endsWith('.txt')).sort()) {
    let c;
    for (const l of readFileSync(new URL(f, dir), 'utf8').split('\n')) {
      if (!l.trim()) continue;
      const k = l[0], v = l.slice(2).trim();
      if (k === '=') parts.push(v);
      else if (k === '#') chs.push(c = { title: v, src: {}, lore: {} });
      else if (k === '*' || k === '+') { const i = v.indexOf(' | '); c[k === '*' ? 'src' : 'lore'][v.slice(0, i)] = v.slice(i + 3); }
      else c[k] = v;
    }
  }
  return { parts, chs };
}

function dialog() {
  const out = {};
  for (const l of readFileSync(new URL('./dialog.txt', import.meta.url), 'utf8').split('\n')) {
    if (!l.trim() || l[0] === '#') continue;
    const [k, q, a] = l.split('|').map(s => s.trim()); out[k] = [q, a];
  }
  return out;
}

// Rewrites story text in place and returns every voiced entry by key.
export function perform({ parts, chapters }) {
  const S = read(), lines = {}, D = dialog();
  const put = (key, spec, text, owner) => {
    if (!spec) throw new Error(`no direction for ${key}`);
    const segs = lines[key] = segments(spec, text, owner, key);
    return spec.includes('{') ? shown(segs) : text;
  };
  parts.forEach((p, i) => { p.blurb = put(`p${p.n}`, S.parts[i], p.blurb); });
  for (const c of chapters) {
    const d = S.chs[c.id]; if (!d || d.title !== c.title) throw new Error(`script out of step at ${c.title}`);
    const k = `c${c.id}.`;
    if (c.epi) { c.epi[1] = put(k + 'e', d['>'], c.epi[1]); const s = lines[k + 'e'][0]; s.text = `${c.epi[0]}. ${s.text}`; s.head = true; s.id = clipId(s.who, s.mood, s.text); }
    c.intro = put(k + 'i', d['~'], c.intro);
    c.outro = put(k + 'o', d['!'], c.outro);
    put(k + 'b', d['&'], ACTS[c.id].brief);
    c.src.forEach((s, i) => { s[2] = put(k + 's' + i, d.src[s[1]], s[2], s[0]); delete d.src[s[1]]; });
    c.lore.forEach((s, i) => {
      const key = k + 'l' + i; s[1] = put(key, d.lore[s[0]], s[1]); delete d.lore[s[0]];
      if (!TITLED.has(`${c.id}.${i}`)) return;
      const f = lines[key][0];
      if (f.who === 'narrator') { f.text = `${titled(s[0])} ${f.text}`; f.id = clipId(f.who, f.mood, f.text); f.head = true; }
      else lines[key].unshift(...segments('intrigue', titled(s[0]), '', key));
    });
    const left = [...Object.keys(d.src), ...Object.keys(d.lore)]; if (left.length) throw new Error(`${c.title}: unknown ${left}`);
    const moods = (d['?'] || '').split(' '); if (moods.length !== c.qs.length) throw new Error(`${c.title}: need ${c.qs.length} question moods`);
    c.qs.forEach((q, i) => {
      const [dq, da] = D[`${c.id}.${i}`] || []; delete D[`${c.id}.${i}`]; if (dq) q[0] = dq; if (da) q[4] = da;
      lines[k + 'q' + i] = segments(`{${c.rival}:${moods[i]}} ${q[0].replace(/"/g, "'")}`, '', c.rival, k + 'q' + i);
      const after = { smug: 'smug', cold: 'cold', stern: 'stern', sly: 'sly', dry: 'dry', calm: 'calm', grave: 'grave', nervous: 'think', eager: 'eager', wry: 'wry', proud: 'proud', tender: 'tender', hope: 'hope', surprise: 'wonder' }[moods[i]] || 'warm';
      lines[k + 'a' + i] = segments(`{${c.rival}:${after}} ${q[4].replace(/"/g, "'")}`, '', c.rival, k + 'a' + i);
    });
  }
  if (Object.keys(D).length) throw new Error('unknown dialog ' + Object.keys(D));
  return direct(lines, inStory);
}

export function barks() {
  const out = {};
  for (const l of readFileSync(new URL('./barks.txt', import.meta.url), 'utf8').split('\n')) {
    if (!l.trim() || l[0] === '#') continue;
    const [k, who, mood, text] = l.split(' | ').map(s => s.trim());
    out[k] = segments(`{${who}:${mood}} ${text}`, '', who, k);
  }
  return direct(out, k => !inStory(k));
}

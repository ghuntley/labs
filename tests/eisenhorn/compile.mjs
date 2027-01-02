// Compiles tests/eisenhorn/story/*.txt into games/eisenhorn/story/*.json.
//   node tests/eisenhorn/compile.mjs            write the JSON

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const OUT = path.join(HERE, '../../games/eisenhorn/story');
export const BOOKS = [
  { id: 'xenos', title: 'Xenos', kind: 'Novel', years: '240–241.M41', files: ['xenos-a', 'xenos-b', 'xenos-c'], blurb: 'A hunt on the frozen world of Hubris leads to House Glaw, the alien saruthi and the Necroteuch.' },
  { id: 'mia', title: 'Missing in Action', kind: 'Short story', years: '241.M41', files: ['mia'], blurb: 'Ritual murders in Urbitane, and veterans who never stopped fighting.' },
  { id: 'malleus', title: 'Malleus', kind: 'Novel', years: '338–345.M41', files: ['malleus-a', 'malleus-b', 'malleus-c'], blurb: 'A century on, atrocity at the Thracian Triumph sets Eisenhorn against the heretic Quixos.' },
  { id: 'backcloth', title: 'Backcloth for a Crown Additional', kind: 'Short story', years: '355.M41', files: ['backcloth'], blurb: 'Impossible deaths on Gudrun and a fairground photographer.' },
  { id: 'hereticus', title: 'Hereticus', kind: 'Novel', years: '386.M41', files: ['hereticus-a', 'hereticus-b', 'hereticus-c'], blurb: 'A Chaos Titan, the unthinkable, and the price of every bargain.' },
];
export const TYPES = ['talk', 'search', 'probe', 'fight', 'duel', 'sneak', 'run', 'rite', 'deduce'];
const LEVERS = ['proof', 'will', 'seal', 'guile', 'mercy'];

const split = s => s.split('|').map(x => x.trim());
const list = s => s.split(',').map(x => x.trim()).filter(Boolean);
const line = s => {
  if (s.startsWith('>') || s.startsWith(' ')) return ['', s.replace(/^>\s*/, '').trim()];
  const m = s.match(/^([^:]{1,40}):\s*(.*)$/);
  return m ? [m[1].trim(), m[2].trim()] : null;
};

export function parse(text, file = '?') {
  const chapters = []; let ch = null, b = null, acted = false;
  const err = (n, msg) => { throw new Error(`${file}:${n + 1}: ${msg}`); };
  text.split('\n').forEach((raw, n) => {
    const s = raw.trim();
    if (!s) return;
    if (s.startsWith('# ')) {
      const [id, title, date, world] = split(s.slice(2));
      ch = { id, title, date, world, sub: [], beats: [] }; chapters.push(ch); b = null; return;
    }
    if (s.startsWith('= ')) { ch.sub = s.slice(2).split(' / ').map(x => x.trim()); return; }
    if (s.startsWith('@ ')) {
      const [head, place, goal] = split(s.slice(2));
      const [pg, type, em] = head.split(/\s+/);
      const [p0, p1] = pg.split('-').map(Number);
      const [env, mood] = em.split(':');
      if (!TYPES.includes(type)) err(n, 'bad type ' + type);
      if (!place || !goal || !env || !mood) err(n, 'bad beat header');
      b = { pg: [p0, p1 || p0], type, env, mood, place, goal, pre: [], post: [] };
      if (ch.hero) b.hero = ch.hero;
      ch.beats.push(b); acted = false; return;
    }
    let m;
    if ((m = s.match(/^(with|who|mode|set|foes|boss|hero|unlock):\s*(.*)$/))) {
      const [, k, v] = m;
      if (!b) { if (k === 'hero') { ch.hero = v; return; } err(n, 'key outside beat'); }
      if (k === 'with' || k === 'set') b[k] = list(v);
      else if (k === 'foes') b.foes = v.split('/').map(w => list(w).map(f => { const [t, c] = f.split(/\s+/); return [t, +c || 1]; }));
      else if (k === 'boss') { const [name, arch, tier] = split(v); b.boss = { name, arch, tier: +tier }; }
      else b[k] = v;
      return;
    }
    if (!b) err(n, 'text outside beat: ' + s);
    if (s.startsWith('!')) { (b.notes ||= []).push(s.slice(1).trim()); return; }
    if (s.startsWith('&')) { (b.lore ||= []).push(split(s.slice(1))); return; }
    if (s.startsWith('>>')) { const l = line(s.slice(2)); if (!l) err(n, 'bad line'); b.post.push(l); return; }
    if (s.startsWith('*')) {
      const hidden = s[1] === '?';
      const [t, d] = split(s.slice(hidden ? 2 : 1));
      const pm = t.match(/^(.*?)\s*\[(\w+)\]$/);
      if (d === undefined) err(n, 'clue without text');
      const c = { t: pm ? pm[1] : t, d };
      if (pm) c.p = pm[2];
      if (hidden) c.h = 1;
      (b.clues ||= []).push(c); acted = true; return;
    }
    if (s.startsWith('^')) {
      const [k, a, r] = split(s.slice(1));
      if (!LEVERS.includes(k) || !r) err(n, 'bad lever');
      (b.levers ||= []).push({ k, a, r }); acted = true; return;
    }
    if (s.startsWith('?')) {
      const [q, ...rest] = split(s.slice(1));
      const why = rest.pop();
      if (rest.length < 2) err(n, 'bad question');
      (b.qs ||= []).push({ q, a: rest, why }); acted = true; return;
    }
    if (s.startsWith('~')) {
      if (s[1] === ' ') { b.choice = { q: s.slice(2).trim(), o: [] }; if (b.type !== 'talk') b.choice.early = acted ? 0 : 1; acted = true; return; }
      const [a, r] = split(s.slice(2));
      if (!b.choice || !'prn'.includes(s[1])) err(n, 'bad choice');
      b.choice.o.push({ k: s[1], a, r: r || '' }); return;
    }
    const l = line(s);
    if (!l) err(n, 'unparsed: ' + s);
    if (!acted) b.pre.push(l);
    else if (b.type === 'talk' || b.type === 'fight' || b.type === 'duel' || b.type === 'run') b.post.push(l);
    else (b.mid ||= []).push(l);
  });
  for (const c of chapters) for (const x of c.beats) {
    if (!x.pre.length) delete x.pre;
    if (!x.post.length) delete x.post;
    if (x.choice && !x.choice.early) delete x.choice.early;
  }
  return chapters;
}

export function compile() {
  return BOOKS.map(({ files, ...book }) => ({ ...book, chapters: files.flatMap(f => parse(fs.readFileSync(path.join(HERE, 'story', f + '.txt'), 'utf8'), f)) }));
}

export function outputs() {
  const books = compile(), out = {};
  const index = books.map(bk => ({ ...bk, chapters: bk.chapters.map(c => ({ id: c.id, title: c.title, date: c.date, world: c.world, n: c.beats.length })) }));
  out['index.json'] = JSON.stringify(index);
  for (const bk of books) {
    const clean = bk.chapters.map(({ hero, ...c }) => ({ ...c, beats: c.beats.map(({ notes, ...b }) => b) }));
    out[bk.id + '.json'] = JSON.stringify(clean);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [f, body] of Object.entries(outputs())) fs.writeFileSync(path.join(OUT, f), body);
  console.log('compiled');
}

// Joins the Chronicle with its direction (d1..d5.txt) into the list of lines to voice.
//   node tests/foundation/voice/build.mjs > script.json
//
// Direction format, one line per beat:
//   @Who                      the character "you" play from here on
//   page: item | item | ...   items in reading order: lines, task, prompt, then
//                             each choice as `speech > outcome` (or just `outcome`)
// Each item has one token per spoken piece: `mood` or `Who:mood`.
// details.txt names the speakers of quotations inside examinable details.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import SOURCE from '../../../games/foundation/core/book.js';
import { loadBook } from '../../../games/foundation/core/story.js';
import { beatItems, detailItems, taskLine, EPILOGUE, VERDICTS, GALAXY_LINES, blurb } from '../../../games/foundation/core/cues.js';
import { makeTask } from '../../../games/foundation/core/chronicle.js';
import { PIECES } from '../../../games/foundation/core/pieces.js';
import { SECTORS } from '../../../games/foundation/core/galaxy.js';
import { CRISES, ACTS } from '../../../games/foundation/core/sim.js';

const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
export const CAST = JSON.parse(read('./cast.json'));
export const MOODS = JSON.parse(read('./moods.json'));
const ALIAS = { 'Haut Rodric': 'Rodric', 'Grand Master': 'Master', 'Tech-man': 'Tech' };
const ORD = ['', 'One', 'Two', 'Three', 'Four', 'Five'];
const INTRO = ['', 'wonder', 'tense', 'grave', 'sly', 'ominous'];
const OUTRO = ['', 'wonder', 'triumph', 'epic', 'smug', 'epic'];

// The colour a detail takes from the page it sits on.
const ASIDE = { wry: 'wry', joke: 'wry', laugh: 'wry', pomp: 'wry', smug: 'sly', sly: 'sly', wonder: 'wonder', epic: 'muse', grave: 'grave', sad: 'grave', sigh: 'grave',
  ominous: 'grave', menace: 'grave', cold: 'grave', tense: 'muse', urgent: 'muse', hush: 'hush', warm: 'warm', joy: 'warm', triumph: 'warm', muse: 'muse' };
const DONE = { fall: 'grave', crisis: 'muse', faith: 'muse', empire: 'ominous', future: 'wonder' };

export function script() {
  const book = loadBook(SOURCE), out = [], errs = [];
  const quotes = {}, asides = {};
  for (const row of read('./details.txt').split('\n')) {
    let m = /^(\d+): (.*)$/.exec(row);
    if (m) quotes[m[1]] = m[2].trim().split(/\s+/);
    else if ((m = /^(\d+)=(\w+)$/.exec(row))) asides[m[1]] = m[2];
  }
  const add = (pack, key, i, who, mood, t, extra = {}) => {
    if (!CAST[who]) errs.push(`${pack}/${key}: unknown speaker ${who}`);
    if (!MOODS[mood]) errs.push(`${pack}/${key}: unknown mood ${mood}`);
    out.push({ id: `${pack}.${key}.${i}`, pack, key, i, who, mood, t, ...extra });
  };
  for (const P of book.parts) {
    const rows = read(`./d${P.n}.txt`).split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
    let you = '', r = 0;
    const alias = w => ALIAS[w] || (w === 'Sutt' && P.n === 5 ? 'Sutt5' : P.n >= 3 && (w === 'Hardin' || w === 'Lee') ? w + '3' : w);
    for (const ch of P.chapters) {
      const pack = 'c' + String(ch.i).padStart(2, '0');
      add(pack, 'title', 0, 'N', 'title', `Chapter ${ch.n}. ${ch.title}.`);
      ch.beats.forEach((b, bi) => {
        while (rows[r]?.startsWith('@')) you = rows[r++].slice(1);
        const row = rows[r++] || '', at = `d${P.n} p.${b.page}`;
        const m = /^(\d+): (.*)$/.exec(row);
        if (!m || +m[1] !== b.page) { errs.push(`${at}: found "${row}"`); return; }
        const items = beatItems(b), groups = m[2].split('|').map(s => s.trim()), toks = [];
        for (const g of groups) toks.push(...g.split('>').map(s => s.trim().split(/\s+/)));
        if (toks.length !== items.length) { errs.push(`${at}: ${toks.length} directions for ${items.map(i => i.k).join(',')}`); return; }
        items.forEach((it, n) => {
          const tk = toks[n];
          if (tk.length !== it.segs.length) { errs.push(`${at} ${it.k}: ${tk.length} for ${JSON.stringify(it.segs.map(s => s.t))}`); return; }
          it.segs.forEach((s, i) => {
            const [a, c] = tk[i].split(':'), mood = c || a;
            let who = c ? a : it.who ? alias(it.who) : !s.q ? 'N' : s.who ? alias(s.who) : it.k[0] === 'c' ? you : '';
            if (!who) { errs.push(`${at} ${it.k}: who says "${s.t}"?`); return; }
            if (!s.q && who !== 'N') errs.push(`${at} ${it.k}: ${who} on narration`);
            if (P.n >= 3 && (who === 'Hardin' || who === 'Lee')) who += '3';
            add(pack, `${bi}.${it.k}`, i, who, mood, s.t, { kind: it.k[0] === 'l' ? (who === 'N' ? 'narration' : 'dialogue') : who !== 'N' ? 'dialogue' : it.k[0] === 'r' ? 'outcome' : 'prompt' });
          });
        });
        const t = makeTask(b.task);
        if (t) {
          const mood = t.kind === 'play' ? PIECES[t.piece].mood : t.kind === 'proj' ? DONE[t.focus] || 'wonder' : t.kind === 'act' ? ['hush', 'triumph', 'grave'][P.n - 3] : t.kind === 'goto' ? 'tell' : 'calm';
          add(pack, `${bi}.done`, 0, 'N', mood, taskLine(t, SECTORS, ACTS), { kind: 'outcome' });
          if (t.kind === 'play') for (const [k, [who, m, line]] of Object.entries(PIECES[t.piece].say)) add(pack, `${bi}.s_${k}`, 0, who, m, line, { kind: 'dialogue' });
        }
        const page = out.find(o => o.pack === pack && o.key.startsWith(bi + '.l') && o.who === 'N') || out.find(o => o.pack === pack && o.key.startsWith(bi + '.'));
        for (const it of detailItems(b)) it.segs.forEach((s, i) => {
          const k = `${bi}.${it.k}`;
          if (!s.q) return add(pack, k, i, 'N', asides[b.page] || (it.title.startsWith('Encyclopedia') ? 'lore' : ASIDE[page?.mood] || 'lore'), s.t, { kind: 'detail' });
          const [who, mood] = (quotes[b.page]?.shift() || '').split(':');
          if (!mood) return errs.push(`${at} ${k}: who says "${s.t}"?`);
          add(pack, k, i, alias(who), mood, s.t, { kind: 'aside' });
        });
      });
    }
    if (r !== rows.length) errs.push(`d${P.n}: ${rows.length - r} extra rows`);
    add('common', 'intro' + P.n, 0, 'N', 'title', `Part ${ORD[P.n]}. ${P.title}.`);
    add('common', 'intro' + P.n, 1, 'N', INTRO[P.n], blurb(P), { kind: 'narration' });
    add('common', 'end' + P.n, 0, 'N', OUTRO[P.n], EPILOGUE[P.n], { kind: 'narration' });
  }
  for (const p in quotes) if (quotes[p].length) errs.push(`details p.${p}: unused ${quotes[p]}`);
  ['', 'regret', 'warm', 'triumph'].forEach((m, i) => i && add('common', 'grade' + i, 0, 'N', m, VERDICTS[i], { kind: 'outcome' }));
  for (const [k, [m, t]] of Object.entries(GALAXY_LINES)) add('galaxy', k, 0, 'N', m, t, { kind: 'galaxy' });
  CRISES.forEach((c, i) => add('galaxy', 'crisis' + i, 0, 'N', i === 4 ? 'fear' : 'ominous', `A Seldon Crisis. ${c.name}. ${c.text}`, { kind: 'galaxy' }));
  if (errs.length) throw new Error(errs.join('\n'));
  return out.map(o => ({ kind: 'title', ...o }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { console.log(JSON.stringify(script())); } catch (e) { console.error(e.message); process.exit(1); }
}

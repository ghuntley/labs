// Compiles the story scripts in this folder into games/tomb-of-annihilation/story/*.js
// and lists every spoken line for the voice studio.
//   node compile.mjs [lines.json]
//
// Format
//   # chapter | Title | subtitle
//   = site | Title | theme | pages | key=value ...
//   @ spot | Label | look | key=value ...        (spot "enter" runs on arrival)
//   who.mood: line            who.mood(direction): line      who/Shown Name.mood: line
//   ? Choice text [ath 12] [if cond] [once] {effects}
//     ...success branch
//     ~                       failure branch follows, at the same indent
//   >cond ...  /  >else ...   conditional blocks
//   ! effects                 ! fight zombie*3 ghoul   ! play race   ! go site   ! end (leave open)   ! stop (finish)   ! jump spot
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, '../../../games/tomb-of-annihilation/story');
const CAST = JSON.parse(fs.readFileSync(path.join(HERE, '../voice/cast.json'), 'utf8'));
const MOODS = JSON.parse(fs.readFileSync(path.join(HERE, '../voice/moods.json'), 'utf8'));

export function hash(s) {
  let a = 0x811c9dc5, b = 0x1234567;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b + c, 2246822519) ^ (b >>> 13); }
  return ((a >>> 0).toString(36) + (b >>> 0).toString(36)).slice(0, 10);
}

const opts = (s = '') => Object.fromEntries([...s.matchAll(/([\w-]+)(?:=("[^"]*"|\S+))?/g)].map(m => [m[1], m[2] === undefined ? true : m[2].replace(/"/g, '')]));

export function compile(files) {
  const chapters = [], lines = {}, errors = [];
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8').split('\n');
    let ch, site, spot, rows = [];
    const flush = () => { if (spot) { spot.body = block(rows, 0, rows.length, 0); } rows = []; };
    const err = (r, m) => errors.push(`${path.basename(file)}:${r.n}: ${m}`);
    function block(rs, i, end, ind) {
      const out = [];
      const sub = (j) => { let k = j; while (k < end && rs[k].ind > rs[j - 1].ind) k++; return k; };
      while (i < end) {
        const r = rs[i], t = r.t;
        if (t.startsWith('?')) {
          const choices = [];
          while (i < end && rs[i].t.startsWith('?') && rs[i].ind === r.ind) {
            const c = rs[i]; let k = sub(i + 1);
            let label = c.t.slice(1).trim(); const o = { l: '' };
            label = label.replace(/\{([^}]*)\}/, (_, e) => { o.fx = e.trim(); return ''; });
            label = label.replace(/\[([^\]]*)\]/g, (_, e) => {
              let m;
              if ((m = e.match(/^cost (\d+)$/))) o.cost = +m[1];
              else if ((m = e.match(/^(\w+) (\d+)$/))) o.ck = [m[1], +m[2]];
              else if ((m = e.match(/^if (.+)$/))) o.if = m[1];
              else if (e === 'heart') o.heart = 1;
              else if (e === 'leave') o.leave = 1;
              else err(c, 'bad tag ' + e);
              return '';
            });
            o.l = label.trim();
            let f = -1; for (let j = i + 1; j < k; j++) if (rs[j].t === '~' && rs[j].ind === rs[i + 1].ind) { f = j; break; }
            o.ok = block(rs, i + 1, f < 0 ? k : f);
            if (f >= 0) o.no = block(rs, f + 1, k);
            if (o.ck && !o.no) err(c, 'check without failure branch');
            choices.push(o); i = k;
          }
          out.push({ c: choices }); continue;
        }
        if (t.startsWith('>')) {
          const k = sub(i + 1); const cond = t.slice(1).trim();
          const body = block(rs, i + 1, k);
          if (cond === 'else') { const p = out[out.length - 1]; if (!p || !p.if) err(r, 'else without if'); else p.no = body; }
          else out.push({ if: cond, ok: body });
          i = k; continue;
        }
        if (t.startsWith('!')) {
          const [cmd, ...rest] = t.slice(1).trim().split(/\s+/);
          if (cmd === 'fight') out.push({ fight: rest.join(' ') });
          else if (cmd === 'play') {
            const k = sub(i + 1); const o = { play: rest.join(' ') };
            if (k > i + 1) o.no = block(rs, i + 1, k);
            out.push(o); i = k; continue;
          }
          else if (cmd === 'go') out.push({ go: rest[0] });
          else if (cmd === 'jump') out.push({ jump: rest[0] });
          else if (cmd === 'end') out.push({ end: 1 });
          else if (cmd === 'stop') out.push({ end: 2 });
          else if (cmd === 'ui') out.push({ ui: rest.join(' ') });
          else if (cmd === 'fx') out.push({ vfx: rest.join(' ') });
          else out.push({ fx: [cmd, ...rest].join(' ') });
          i++; continue;
        }
        const m = t.match(/^(\w+)(?:\/([^.]+))?\.(\w+)(?:\(([^)]*)\))?:\s*(.+)$/);
        if (!m) { err(r, 'cannot read: ' + t); i++; continue; }
        const [, w, as, mood, note = '', say] = m;
        if (!CAST[w]) err(r, 'unknown voice ' + w);
        if (!MOODS[mood]) err(r, 'unknown mood ' + mood);
        const text = say.replace(/\{[a-z]+\}\s*/g, '').trim();
        const v = hash(w + '|' + say);
        const o = { w, v, t: text, m: mood };
        if (as) o.as = as;
        out.push(o);
        (lines[ch.id] ||= []);
        if (!lines[ch.id].some(l => l.v === v)) lines[ch.id].push({ v, w, m: mood, note, say, t: text, site: site.id, spot: spot.id });
        i++;
      }
      return out;
    }
    src.forEach((raw, idx) => {
      if (!raw.trim() || raw.trim().startsWith('//')) return;
      const ind = raw.match(/^ */)[0].length, t = raw.trim(), r = { n: idx + 1, ind, t };
      const parts = () => t.slice(1).split('|').map(s => s.trim());
      if (t.startsWith('# ')) { flush(); spot = null; const [id, title, sub] = parts(); ch = { id, title, sub, sites: [] }; chapters.push(ch); }
      else if (t.startsWith('= ')) { flush(); spot = null; const [id, title, theme, pages, o] = parts(); site = { id, title, theme, pages, ...opts(o), spots: [] }; ch.sites.push(site); }
      else if (t.startsWith('@ ')) { flush(); const [id, label = '', look = '', o] = parts(); spot = { id, label, look, ...opts(o) }; site.spots.push(spot); }
      else if (!spot) err(r, 'text outside a spot');
      else rows.push(r);
    });
    flush();
  }
  return { chapters, lines, errors };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = fs.readdirSync(HERE).filter(f => f.endsWith('.txt')).sort().map(f => path.join(HERE, f));
  const { chapters, lines, errors } = compile(files);
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  for (const c of chapters) fs.writeFileSync(path.join(OUT, c.id + '.js'), 'export default ' + JSON.stringify(c) + ';\n');
  const meta = {};
  for (const c of chapters) for (const s of c.sites) {
    const m = { ch: c.id, t: s.title, th: s.theme };
    for (const k of ['x', 'y', 'lvl']) if (s[k] !== undefined) m[k] = +s[k];
    for (const k of ['known', 'hub', 'hidden']) if (s[k]) m[k] = 1;
    if (s.god) m.god = s.god;
    meta[s.id] = m;
  }
  fs.writeFileSync(path.join(OUT, 'index.js'), `export const CHAPTERS = ${JSON.stringify(chapters.map(c => ({ id: c.id, title: c.title, sub: c.sub, sites: c.sites.map(s => s.id) })))};\n` +
    `export const SITES = ${JSON.stringify(meta)};\n` +
    `export const load = { ${chapters.map(c => `${c.id}: () => import('./${c.id}.js')`).join(', ')} };\n`);
  const cast = Object.fromEntries(Object.entries(CAST).map(([k, c]) => [k, c.name]));
  fs.writeFileSync(path.join(OUT, 'cast.js'), 'export const NAMES = ' + JSON.stringify(cast) + ';\n');
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(lines));
  let n = 0, w = 0;
  for (const [c, ls] of Object.entries(lines)) { const k = ls.reduce((a, l) => a + l.t.split(/\s+/).length, 0); n += ls.length; w += k; console.log(c.padEnd(10), ls.length, 'lines', k, 'words'); }
  console.log('total', n, 'lines', w, 'words, ~', Math.round(w / 150), 'min');
}

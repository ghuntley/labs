// Compiles tests/hyperion/story/*.txt into games/hyperion/js/story.js.
//   = id | Title | Subtitle | player          chapter
//   @ id | place | mode | player | Title      scene
//   > key=value                               scene option; before=N and after=N hold lines
//                                             back to be spoken before or after the action
//   page[*]|speaker|line|title|detail         one beat; * marks a required stop
//   ? prompt | choice => reply | ...          a choice
//   ! question | right | wrong | wrong        a deduction
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = new URL('./story/', import.meta.url), out = new URL('../../games/hyperion/js/story.js', import.meta.url);
const LISTS = new Set(['cast', 'follow', 'foes', 'allies']);

export function compile() {
  const chapters = [], front = [];
  for (const f of readdirSync(dir).filter(f => f.endsWith('.txt')).sort()) {
    let ch, sc;
    readFileSync(new URL(f, dir), 'utf8').split('\n').forEach((raw, i) => {
      const line = raw.trim(), where = `${f}:${i + 1}`;
      if (!line || line.startsWith('//')) return;
      const parts = s => s.split('|').map(x => x.trim());
      if (line[0] === '=') { const [id, title, sub, who] = parts(line.slice(1)); ch = { id, title, sub, who, scenes: [] }; chapters.push(ch); sc = null; }
      else if (line[0] === '@') { const [id, env, mode, who, title] = parts(line.slice(1)); sc = { id, env, mode, who, title, o: {}, beats: [] }; ch.scenes.push(sc); }
      else if (line[0] === '>') {
        const k = line.indexOf('='), key = line.slice(1, k).trim(), v = line.slice(k + 1).trim();
        if (key === 'lore') return;
        sc.o[key] = LISTS.has(key) ? v.split(',').filter(Boolean) : /^\d+$/.test(v) ? +v : v;
      } else if (line[0] === '?') {
        const [q, ...opts] = parts(line.slice(1));
        sc.beats.push({ q, opts: opts.map(o => o.split('=>').map(x => x.trim())) });
      } else if (line[0] === '!') { const [q, ...a] = parts(line.slice(1)); sc.beats.push({ q, quiz: a }); }
      else {
        const p = line.split('|');
        if (p.length !== 5) throw new Error(`${where}: expected 5 fields`);
        const b = { p: parseInt(p[0]), s: p[1] === '-' ? '' : p[1], t: p[2], h: p[3], d: p[4] };
        if (p[0].endsWith('*')) b.k = 1;
        if (!b.p || !b.h || !b.d) throw new Error(`${where}: incomplete beat`);
        (sc ? sc.beats : front).push(b);
      }
    });
  }
  return { chapters, front };
}
export const source = () => {
  const { chapters, front } = compile();
  const j = JSON.stringify;
  return '// Generated from tests/hyperion/story by tests/hyperion/compile.mjs. Do not edit.\n' +
    `export const FRONT = ${j(front)};\nexport const CHAPTERS = [\n` +
    chapters.map(c => `{${['id', 'title', 'sub', 'who'].map(k => `"${k}":${j(c[k])}`).join(',')},"scenes":[\n` +
      c.scenes.map(s => `{${['id', 'env', 'mode', 'who', 'title', 'o'].map(k => `"${k}":${j(s[k])}`).join(',')},"beats":[\n${s.beats.map(b => j(b)).join(',\n')}]}`).join(',\n') + ']}').join(',\n') + '\n];\n';
};
if (process.argv[1] === fileURLToPath(import.meta.url)) { writeFileSync(out, source()); console.log('wrote story.js'); }

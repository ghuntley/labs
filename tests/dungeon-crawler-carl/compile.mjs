// Compiles the story scripts in story/*.txt into games/dungeon-crawler-carl/story/chapters.js.
// Run `node tests/dungeon-crawler-carl/compile.mjs` after editing them.
//
//   # n | Title | set | key=val ...
//   @npc id[:look] spot [flag]   @prop p spot   @donut spot   @ally id   @crowd look n
//   == pages type [arg ...] [key=val] | objective
//   who: text        before the objective (in order for talk beats)
//   ^who: / ^!cmd    on entering the beat
//   +!cmd            in sequence among the opening lines
//   ~who:            barked during the objective. In fights, cue= times each one (share of the fight won, or
//                    hit, kill, blast, weak), live=1 drops unheard ones and tough= scales enemy health
//   >who: / >!cmd    after it. Bare !cmd in an action beat also runs after.
//   * Label | who: text      one target of a `use` beat
//   - hype | answer | who: reply
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = new URL('./story/', import.meta.url);
export const OUT = new URL('../../games/dungeon-crawler-carl/story/chapters.js', import.meta.url);

const TEXT = new Set(['codex', 'card', 'ach', 'box', 'dbox', 'fill']);
const TIERS = ['bronze', 'silver', 'gold', 'platinum', 'legendary', 'celestial'];
const num = v => (v !== '' && !isNaN(+v) ? +v : v);
const tokens = s => [...s.matchAll(/(\w+)=("[^"]*"|\S+)|("[^"]*"|\S+)/g)].map(m => m[1] ? [m[1], num(m[2].replace(/"/g, ''))] : (m[3].replace(/"/g, '')));
const split = s => s.split('|').map(x => x.trim());
const items = s => s ? s.split(',').map(x => { const [id, n] = x.trim().split('*'); return [id, +(n || 1)]; }) : [];
const box = (s, it) => { const [tier, ...kind] = s.trim().split(' '); if (!TIERS.includes(tier)) throw new Error('tier ' + s); return { tier, kind: kind.join(' '), items: items(it) }; };

function cmd(s) {
  const sp = s.indexOf(' '), c = sp < 0 ? s : s.slice(0, sp), rest = sp < 0 ? '' : s.slice(sp + 1).trim();
  if (TEXT.has(c)) {
    const f = split(rest);
    if (c === 'codex' || c === 'card') return [c, f[0], f.slice(1).join(' | ')];
    if (c === 'ach') return [c, f[0], f[1], f[2] ? box(f[2], f[3]) : null];
    return [c, box(f[0], f[1])];
  }
  const out = [c], o = {};
  for (const t of tokens(rest)) if (Array.isArray(t)) o[t[0]] = t[1]; else out.push(num(t));
  if (Object.keys(o).length) out.push(o);
  return out;
}
function line(s, where) {
  const m = /^([a-z0-9]+): (.*)$/.exec(s);
  if (!m) throw new Error(`${where}: cannot read "${s}"`);
  if (m[1] === 'card') return cmd('card ' + m[2]);
  return ['say', m[1], m[2]];
}

export function parse() {
  const chapters = [];
  let ch, b;
  for (const f of readdirSync(src).filter(f => f.endsWith('.txt')).sort()) {
    readFileSync(new URL(f, src), 'utf8').split('\n').forEach((raw, i) => {
      const l = raw.trim(), where = `${f}:${i + 1}`;
      if (!l) return;
      try {
        if (l.startsWith('# ')) {
          const [n, title, set, opts] = split(l.slice(2));
          ch = { n: +n, title, set, lay: 'room', donut: 'follow', clock: '', lvl: 1, floor: 1, music: 'explore', safe: 0, hud: 1, cast: [], beats: [] };
          for (const t of tokens(opts || '')) ch[t[0]] = t[1];
          chapters.push(ch); b = null; return;
        }
        if (l[0] === '@') { b = null; ch.cast.push(cmd(l.slice(1))); return; }
        if (l.startsWith('== ')) {
          const bar = l.indexOf('|'), head = tokens(l.slice(3, bar < 0 ? undefined : bar));
          const [p0, p1] = head.shift().split('-').map(Number);
          b = { p: [p0, p1 || p0], t: head.shift(), a: [], o: {}, goal: bar < 0 ? '' : l.slice(bar + 1).trim(), pre: [], mid: [], post: [] };
          for (const t of head) if (Array.isArray(t)) b.o[t[0]] = t[1]; else b.a.push(t);
          ch.beats.push(b); return;
        }
        if (l[0] === '*') { const k = l.indexOf('|'); (b.tg ||= []).push([l.slice(1, k).trim(), line(l.slice(k + 1).trim(), where)]); return; }
        if (l[0] === '-') { const [h, label, ...r] = split(l.slice(1)); (b.ch ||= []).push([+h, label, line(r.join(' | '), where)]); return; }
        const mod = '^~>+'.includes(l[0]) ? l[0] : '', body = mod ? l.slice(1) : l;
        const isCmd = body[0] === '!', c = isCmd ? cmd(body.slice(1)) : line(body, where);
        const seq = b.t === 'talk' || b.t === 'show';
        if (mod === '^') (b.start ||= []).push(c);
        else if (mod === '~') b.mid.push(c);
        else if (mod === '>') b.post.push(c);
        else if (mod === '+' || seq || (!isCmd && !b.ch)) b.pre.push(c);
        else b.post.push(c);
      } catch (e) { throw new Error(`${where}: ${e.message}`); }
    });
  }
  for (const c of chapters) for (const b of c.beats) {
    for (const k of ['pre', 'mid', 'post', 'a']) if (!b[k].length) delete b[k];
    if (!Object.keys(b.o).length) delete b.o;
    if (!b.goal) delete b.goal;
  }
  return chapters;
}

export function compile() {
  const chs = parse();
  return '// Generated by tests/dungeon-crawler-carl/compile.mjs from the story scripts beside it.\nexport const CHAPTERS = [\n' +
    chs.map(c => { const { beats, ...h } = c; return JSON.stringify(h).slice(0, -1) + ',"beats":[\n' + beats.map(b => JSON.stringify(b)).join(',\n') + ']}'; }).join(',\n') + '\n];\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) { writeFileSync(OUT, compile()); console.log('compiled', parse().length, 'chapters'); }

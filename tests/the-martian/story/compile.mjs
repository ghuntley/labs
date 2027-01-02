// Compiles the chapter scripts in this folder into games/the-martian/story/chapters.js.
// Run: node tests/the-martian/story/compile.mjs [--map out.json]
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { direct } from '../voice/direct.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '../../../games/the-martian/story/chapters.js');
const KINDS = ['talk', 'field', 'calc', 'build', 'proc', 'drive', 'scan', 'code', 'fly'];
const VERBS = ['look', 'work', 'sweep', 'dig', 'fix', 'plant', 'cut', 'go', 'haul', 'find', 'brace', 'talk'];

export function compile(files) {
  const chapters = [];
  const state = new Set();
  let ch, beat, choice;
  const applyState = (s) => { for (const f of s.split(',').filter(Boolean)) f[0] === '-' ? state.delete(f.slice(1)) : state.add(f.replace(/^\+/, '')); };
  const close = () => { if (beat?.after) { applyState(beat.after); beat.post = [...state]; delete beat.after; } beat = null; choice = null; };
  for (const { name, text } of files) {
    text.split('\n').forEach((raw, i) => {
      const line = raw.trim();
      if (!line || line.startsWith('//')) return;
      const err = (m) => { throw new Error(`${name}:${i + 1}: ${m}\n  ${line}`); };
      const f = (s) => s.split(/\s\|(?!\|)\s?/).map((x) => x.trim());
      const pg = (s) => { if (!/^\d+(-\d+)?$/.test(s)) err('bad page ' + s); return s; };
      if (line.startsWith('## ')) {
        close();
        const [head, title, params = ''] = f(line.slice(3));
        const [kind, id] = head.split(/\s+/);
        if (!KINDS.includes(kind)) err('kind ' + kind);
        beat = { kind, id: `${ch.n}.${id}`, title, items: [], notes: [] };
        for (const kv of params.split(/\s+/).filter(Boolean)) {
          const [k, v] = kv.split('=');
          if (v === undefined) err('param ' + kv);
          if (k === 'st') applyState(v);
          else beat[k] = /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
        }
        beat.st = [...state];
        if (beat.flash !== undefined) { beat.st = String(beat.flash).split(',').filter((x) => x !== 'none'); delete beat.flash; beat.flashback = true; }
        if (!beat.set) err('no set');
        if (ch.beats.some((b) => b.id === beat.id)) err('dup id');
        ch.beats.push(beat);
        return;
      }
      if (line.startsWith('# ')) {
        close();
        const [n, title, span, where] = f(line.slice(2));
        ch = { n: Number(n), title, span, where, beats: [] };
        if (ch.n !== chapters.length + 1) err('chapter order');
        chapters.push(ch);
        return;
      }
      const tag = line[0];
      const body = line.slice(1).trim();
      if (tag === '=') { ch.summary = body; return; }
      if (!beat) err('outside beat');
      if (tag === '>') { beat.brief = body; return; }
      if (tag === 'K') { beat.labels = f(body); return; }
      if (tag === 'X') { beat.after = body; return; }
      if (tag === 'R') { beat.res = Object.fromEntries(body.split(/\s+/).map((kv) => { const [k, v] = kv.split('='); if (isNaN(+v)) err('res'); return [k, +v]; })); return; }
      if (tag === 'S') { beat.sol_ = Object.fromEntries(body.split(/\s+/).map((kv) => { const [k, v] = kv.split('='); return [k, +v]; })); return; }
      if (tag === 'D') { const [label, why] = f(body); (beat.decoys ??= []).push({ label, why }); return; }
      if (tag === 'V') {
        const [head, label, spec, unit = '', hint = ''] = f(body);
        const v = { id: head, label, unit, hint };
        let m;
        if ((m = spec.match(/^(-?[\d.]+)\.\.(-?[\d.]+)\/([\d.]+)=(-?[\d.]+)$/))) Object.assign(v, { type: 'range', min: +m[1], max: +m[2], step: +m[3], init: +m[4] });
        else if ((m = spec.match(/^toggle=([01])$/))) Object.assign(v, { type: 'toggle', init: +m[1] });
        else if (spec.startsWith('pick ')) {
          v.type = 'pick';
          v.opts = spec.slice(5).split(';').map((o) => { const mm = o.trim().match(/^[^=]+=(.*):(-?[\d.]+)$/); if (!mm) err('opt ' + o); return [mm[1].trim(), +mm[2]]; });
          v.init = v.opts[0][1];
        } else err('spec');
        (beat.vars ??= []).push(v);
        return;
      }
      if (tag === 'O') { const [id, label, expr, unit = ''] = f(body); (beat.outs ??= []).push({ id, label, expr, unit }); return; }
      if ('+-~'.includes(tag)) {
        if (!choice) err('option without ?');
        const [text, who, reply] = f(body);
        if (!reply) err('option needs reply');
        choice.opts.push({ q: tag === '+' ? 2 : tag === '~' ? 1 : 0, text, who, reply });
        return;
      }
      const m = body.match(/^(\S+)\s+(.*)$/);
      if (!m) err('syntax');
      const p = pg(m[1]);
      const rest = m[2];
      choice = null;
      switch (tag) {
        case 'N': { const [title, text] = f(rest); if (!text) err('note'); beat.notes.push({ p, title, text }); break; }
        case 'E': beat.end = { p, text: rest }; break;
        case 'L': { const [who, text] = f(rest); if (!text) err('line'); beat.items.push({ t: 'say', p, who, text }); break; }
        case '?': choice = { t: 'ask', p, text: rest, opts: [] }; beat.items.push(choice); break;
        case 'T': {
          const [head, label, text] = f(rest);
          const [verb, where] = head.split(/\s+/);
          if (!VERBS.includes(verb) || !where || !text) err('task');
          const [path, n = '1'] = where.split('*');
          const [at, to] = path.split('>');
          if ((verb === 'haul') !== !!to) err('haul');
          beat.items.push({ p, verb, at, ...(to ? { to } : {}), n: +n, label, text });
          break;
        }
        case 'B': { const [pick, label, text] = f(rest); if (!text) err('build'); beat.items.push({ p, pick, label, text }); break; }
        case 'G': { const [expr, label] = f(rest); if (!label) err('goal'); beat.items.push({ p, expr, label }); break; }
        case 'W': { const [label, text] = f(rest); if (!text) err('wp'); beat.items.push({ p, label, text }); break; }
        case 'F': { const [where, label, text] = f(rest); const [x, y] = where.split(',').map(Number); if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1) || !text) err('find'); beat.items.push({ p, x, y, label, text }); break; }
        default: err('unknown tag');
      }
    });
  }
  close();
  for (const c of chapters) for (const b of c.beats) {
    if (b.sol_) { b.answer = b.sol_; delete b.sol_; }
    const bad = (m) => { throw new Error(`${b.id}: ${m}`); };
    if (b.kind === 'calc' && (!b.vars || !b.answer || !b.items.length)) bad('calc incomplete');
    if (b.kind === 'proc' && !b.labels) bad('proc labels');
    if (['talk', 'field', 'build', 'drive', 'scan'].includes(b.kind) && !b.items.length) bad('empty');
    if (b.kind === 'build' && b.items.length + (b.decoys?.length ?? 0) < 3) bad('few options');
    for (const it of b.items) if (it.t === 'ask' && !it.opts.some((o) => o.q > 0)) bad('no good option');
    if (!pagesOf(b).length) bad('no pages');
  }
  return chapters;
}

export function pagesOf(b) {
  const all = [...b.items, ...b.notes, ...(b.end ? [b.end] : [])].map((x) => x.p);
  const set = new Set();
  for (const p of all) { const [a, z = a] = p.split('-').map(Number); for (let i = a; i <= z; i++) set.add(i); }
  return [...set].sort((a, b) => a - b);
}

export const raw = () => compile(readdirSync(here).filter((f) => f.endsWith('.txt')).sort().map((name) => ({ name, text: readFileSync(join(here, name), 'utf8') })));
export const load = () => { const c = raw(); direct(c); return c; };
export const emit = (chs) => `// Generated by tests/the-martian/story/compile.mjs. Do not edit.\nexport const CHAPTERS = ${JSON.stringify(chs)};\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const chs = load();
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, emit(chs));
  const seen = new Set(chs.flatMap((c) => c.beats.flatMap(pagesOf)));
  const max = Math.max(...seen);
  const missing = []; for (let i = 1; i <= max; i++) if (!seen.has(i)) missing.push(i);
  console.log(`${chs.length} chapters, ${chs.reduce((a, c) => a + c.beats.length, 0)} beats, pages to ${max}, missing: ${missing.join(',') || 'none'}`);
}

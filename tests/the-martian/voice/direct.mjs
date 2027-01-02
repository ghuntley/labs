// Applies the voice direction in ./direction/*.txt to the compiled story and
// lists every line that is spoken.
//
//   # 6                      chapter
//   s dread                  chapter summary
//   ## memorial grim         beat, with an optional default mood
//   b tell                   briefing          e relief      outcome
//   i0 @watney joke          item              n0 explain    note
//   o2.0 firm                option            r2.0 cold     reply
//   d0 wry                   decoy             c40 @lewis urgent = Hold on!   cue at 40% progress
//   i joke wry focus         one mood per item, in order (also n, d)
//
// A spec is [@speaker] mood[+|-] [#radio|#dry] [!word] [= new text | ^split here] [> spoken form].
// Segments of one line are joined with " // ". @none leaves an option unspoken.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FINALE } from '../../../games/the-martian/core/voice.js';

const here = dirname(fileURLToPath(import.meta.url));
export const MOODS = ['tell', 'explain', 'warm', 'joke', 'wry', 'smug', 'proud', 'joy', 'excited', 'relief', 'hope', 'awe', 'tender', 'sad', 'grief',
  'grim', 'weary', 'tense', 'urgent', 'panic', 'angry', 'annoyed', 'firm', 'cold', 'shock', 'surprise', 'curious', 'doubt', 'nervous', 'pain',
  'focus', 'resolve', 'dread', 'flat', 'plead', 'sheepish', 'sincere', 'disgust', 'think'];
export { FINALE };
// Body language that goes with a mood in conversation.
const GESTURE = { angry: 'hot', panic: 'hot', joy: 'up', excited: 'up', sad: 'low', grief: 'low', weary: 'low', dread: 'low', grim: 'low', tender: 'low', cold: 'low', think: 'muse', doubt: 'muse' };

function parseSpec(src, err) {
  return src.split(/\s\/\/\s/).map((part) => {
    const m = part.trim().match(/^((?:[@!#]\S+\s+)*[a-z]+[+-]?(?:\s+[@!#]\S+)*)?\s*(?:([=^>])\s*(.*))?$/);
    if (!m || (!m[1] && !m[2])) err('bad spec: ' + part);
    const seg = { emph: [] };
    for (const t of (m[1] || '').split(/\s+/).filter(Boolean)) {
      if (t[0] === '@') seg.who = t.slice(1);
      else if (t[0] === '!') seg.emph.push(t.slice(1).replace(/_/g, ' '));
      else if (t[0] === '#') seg.fx = t.slice(1);
      else { const mood = t.replace(/[+-]$/, ''); if (!MOODS.includes(mood)) err('unknown mood ' + t); seg.mood = mood; seg.k = t.endsWith('+') ? 1.3 : t.endsWith('-') ? 0.7 : 1; }
    }
    if (m[2]) {
      let [t, say] = m[2] === '>' ? [m[3]] : m[3].split(/\s>\s/);
      seg[{ '=': 'text', '^': 'cut', '>': 'say' }[m[2]]] = t.trim();
      if (say) seg.say = say.trim();
    }
    return seg;
  });
}

export function readDirection(dir = join(here, 'direction')) {
  const D = { beats: {}, sums: {}, extra: {} };
  if (!existsSync(dir)) return D;
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.txt')).sort()) {
    let ch, b;
    readFileSync(join(dir, f), 'utf8').split('\n').forEach((raw, i) => {
      const line = raw.trim(); if (!line || line.startsWith('//')) return;
      const err = (m) => { throw new Error(`${f}:${i + 1}: ${m}\n  ${line}`); };
      const sp = line.indexOf(' '), key = sp < 0 ? line : line.slice(0, sp), rest = sp < 0 ? '' : line.slice(sp + 1).trim();
      if (key === '#') { ch = rest; b = null; return; }
      if (key === '##') { const [id, ...d] = rest.split(/\s+/); b = D.beats[`${ch}.${id}`] = { lines: {}, cues: [], def: d.length ? parseSpec(d.join(' '), err)[0] : null, err }; return; }
      if (key === 's') { D.sums[ch] = { segs: parseSpec(rest, err), err }; return; }
      if (key === 'x') { const [id, ...r] = rest.split(' '); D.extra[id] = { segs: parseSpec(r.join(' '), err), err }; return; }
      if (!b) err('outside beat');
      if (/^[ind]$/.test(key)) { rest.split(/\s+/).forEach((t, k) => { if (t !== '.') b.lines[key + k] = { segs: parseSpec(t.replace(/^(\w+):/, '@$1 '), err), err }; }); return; }
      if (/^c\d+$/.test(key)) { b.cues.push({ at: +key.slice(1) / 100, segs: parseSpec(rest, err), err }); return; }
      if (!/^([be]|[ind]\d+|[or]\d+\.\d+)$/.test(key)) err('bad key');
      if (b.lines[key]) err('duplicate');
      b.lines[key] = { segs: parseSpec(rest, err), err };
    });
  }
  return D;
}

// Resolves one directed line into segments [{who, mood, k, text, say, emph, fx}].
function resolve(text, entry, who, def) {
  const segs = entry ? entry.segs : [{}];
  const out = [];
  let pos = 0;
  segs.forEach((s, i) => {
    const next = segs[i + 1];
    let t = s.text;
    if (t === undefined) {
      let end = text.length;
      if (next?.cut) { end = text.indexOf(next.cut, pos + 1); if (end < 0) entry.err('cut not found: ' + next.cut); }
      else if (next) entry.err('segment needs text');
      t = text.slice(pos, end).trim(); pos = end;
    }
    const w = s.who || (i ? out[i - 1].who : who);
    const base = s.mood ? s : i ? out[i - 1] : def || { mood: 'tell', k: 1 };
    for (const e of s.emph || []) if (!(s.say || t).includes(e)) entry.err('emphasis not found: ' + e);
    out.push({ who: w, mood: base.mood, k: base.k, text: t, say: s.say || t, emph: s.emph || [], fx: s.fx, directed: !!(s.mood || i) });
  });
  return out;
}

const join2 = (segs) => segs.map((s) => s.text).join(' ');

// Mutates chapters with rewritten text and speakers; returns the list of spoken lines.
export function direct(chapters, D = readDirection()) {
  const lines = [];
  const add = (ch, id, kind, segs, beat) => { if (segs[0].who !== 'none') lines.push({ ch, id, kind, beat, segs }); };
  const tag = (o, segs, def) => {
    o.text = join2(segs);
    if (segs.length > 1) o.parts = segs.map((s) => [s.who, s.text]);
    else if (segs[0].who !== def) o.by = segs[0].who;
  };
  const used = new Set();
  for (const c of chapters) {
    const segs = resolve(c.summary, D.sums[c.n], 'narr'); c.summary = join2(segs); add(c.n, `${c.n}/s`, 'summary', segs);
    for (const b of c.beats) {
      const B = D.beats[b.id] || { lines: {}, cues: [] }; used.add(b.id);
      const seen = new Set();
      const get = (key, kind, text, who = 'narr') => {
        seen.add(key);
        const def = B.def && (who === 'narr' || B.def.who === who || !B.def.who) ? B.def : null;
        const s = resolve(text, B.lines[key], (who === 'narr' && B.def?.who && kind === 'item') ? B.def.who : who, def);
        add(c.n, `${b.id}/${key}`, kind, s, b.id);
        const g = b.kind === 'talk' && (kind === 'say' || kind === 'opt' || kind === 'reply') && s.find((q) => q.who !== 'narr');
        if (g && GESTURE[g.mood] && g.k >= 1) (b.gest ||= {})[key] = GESTURE[g.mood];
        return s;
      };
      if (b.brief) { const s = get('b', 'brief', b.brief), o = {}; tag(o, s, 'narr'); b.brief = o.text; if (o.by || o.parts) b.briefBy = o.parts || [[o.by, o.text]]; }
      b.items.forEach((it, i) => {
        if (it.t === 'say') { const s = get('i' + i, 'say', it.text, it.who); it.text = join2(s); if (s[0].who !== it.who) { it.as = it.who; it.who = s[0].who; } if (s.length > 1) it.parts = s.map((q) => [q.who, q.text]); }
        else if (it.t === 'ask') {
          const s = get('i' + i, 'ask', it.text); it.text = join2(s);
          it.opts.forEach((o, j) => {
            const q = get(`o${i}.${j}`, 'opt', o.text, b.pov); o.text = join2(q); o.by = q[0].who; if (q.length > 1) o.parts = q.map((z) => [z.who, z.text]);
            const r = get(`r${i}.${j}`, 'reply', o.reply, o.who); o.reply = join2(r); if (r[0].who !== o.who) { o.as = o.who; o.who = r[0].who; } if (r.length > 1) o.rparts = r.map((z) => [z.who, z.text]);
          });
        } else if (it.text) tag(it, get('i' + i, 'item', it.text), 'narr');
      });
      (b.decoys || []).forEach((d, i) => { const o = {}; tag(o, get('d' + i, 'decoy', d.why), 'narr'); d.why = o.text; if (o.by) d.by = o.by; if (o.parts) d.parts = o.parts; });
      if (b.end) tag(b.end, get('e', 'end', b.end.text), 'narr');
      b.notes.forEach((n, i) => tag(n, get('n' + i, 'note', n.text), 'narr'));
      B.cues.forEach((q, i) => { const s = resolve('', q, 'narr', B.def); (b.cues ??= []).push({ at: q.at, who: s[0].who, text: join2(s) }); add(c.n, `${b.id}/c${i}`, 'cue', s, b.id); });
      for (const k in B.lines) if (!seen.has(k)) B.lines[k].err(`no line ${k} in ${b.id}`);
    }
  }
  for (const k in D.beats) if (!used.has(k)) D.beats[k].err('no beat ' + k);
  for (const [id, e] of Object.entries(D.extra)) add(0, id, 'extra', resolve(id === 'finale' ? FINALE : '', e, 'narr'));
  return lines;
}

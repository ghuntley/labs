// Every spoken line in a chapter, and the key its recording is filed under.
import { hashStr } from './util.js';

export const lineKey = (who, text) => hashStr(`${who || 'N'}|${text}`).toString(36);

// A choice written in quotes is something Mandella says aloud.
export const spoken = o => /"([^"]+)"$/.exec(o.t)?.[1] || null;

export function chapterLines(ch) {
  const out = [], seen = new Set();
  const add = (who, text, kind, ctx = '') => {
    if (!text || !/[a-z0-9]/i.test(text)) return;
    who = who || 'N'; const key = lineKey(who, text);
    if (seen.has(key)) return;
    seen.add(key); out.push({ key, who, text, kind, ctx });
  };
  const walk = (lines, ctx) => {
    for (const raw of lines || []) {
      const l = typeof raw === 'string' ? { w: raw.split('|')[0], t: raw.split('|').slice(1).join('|') } : raw;
      add(l.w, l.t, 'talk', ctx);
      for (const o of l.opts || []) { add('M', spoken(o), 'choice', ctx); walk(o.re, ctx); }
    }
  };
  let ctx = '';
  for (const b of ch.beats) {
    if (b.k === 'scene') ctx = `${b.map}/${b.music || ''}${(b.body || '').startsWith('suit') ? '/suit' : ''}`;
    if (b.k === 'vista') ctx = 'space';
    const here = b.k === 'ride' ? `ride:${b.course}` : ctx;
    if (b.k === 'talk') walk(b.lines, ctx);
    if (b.k === 'card') add(b.by, b.text, 'card', ctx);
    for (const [, w, t] of b.radio || []) add(w, t, 'radio', here);
    for (const [w, t] of Object.values(b.onWave || {})) add(w, t, 'radio', here);
    if (b.slip) add(b.slipBy, b.slip, 'radio', here);
    for (const it of b.items || []) { add('N', it.note, 'note', ctx); walk(it.say, ctx); }
  }
  for (const [, title, text, by] of ch.log || []) add(by, text, 'log', title);
  return out;
}

// A long passage in pages short enough to sit along the bottom edge.
// Each page is { text, at }, where `at` is its share of the way through, 0..1.
export function pages(text, max = 170) {
  if (!text || text.length <= max) return [{ text: text || '', at: 0 }];
  const cut = (t, re) => { const out = []; let a = 0; for (const m of t.matchAll(re)) { const b = m.index + m[0].length; out.push(t.slice(a, b)); a = b; } if (a < t.length) out.push(t.slice(a)); return out; };
  const parts = [];
  for (const s of cut(text, /[.!?]+["']?\s+/g)) {
    if (parts.length && /\b(Dr|Mr|Mrs|Lt|Sgt|Capt|Col|Gen|St)\.\s+$/.test(parts[parts.length - 1])) parts[parts.length - 1] += s; else parts.push(s);
  }
  const bits = parts.flatMap(s => (s.length > max ? cut(s, /[,;:]\s+/g) : [s]));
  // the split into the fewest pages that evens them out
  const n = Math.ceil(text.length / (max * 0.85)), goal = text.length / n, out = [];
  let cur = '', pos = 0, start = 0;
  for (const s of bits) {
    if (cur && (cur.length + s.length > max || (cur.length + s.length / 2 > goal && out.length < n - 1))) { out.push({ text: cur.trim(), at: start / text.length }); cur = ''; start = pos; }
    cur += s; pos += s.length;
  }
  if (cur.trim()) out.push({ text: cur.trim(), at: start / text.length });
  return out;
}

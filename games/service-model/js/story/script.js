// Every spoken line of a chapter, with the character who says it.
import { lines } from './dsl.js';
import { CAST, VOICES } from './cast.js';
import { strHash } from '../util.js';

// Bodies and channels that share one performer.
const SAME = { stranger: 'wonk', wonkR: 'wonk', wonkU: 'wonk', V: 'wonk', RADIO: 'wonk', masterDressed: 'master', GOD: 'god', KING: 'king', ubot: 'king', micrubot: 'usurper', valet: 'C', guard: 'orderly', soldier2: 'soldier', rebel2: 'rebel', haulerF: 'hauler', haulerC: 'hauler', haulerB: 'hauler', clan2: 'clan', escort: 'trooper', DOC: 'doctor' };
const NAMED = { Adam: 'adam', 'Undesignated Filing Unit': 'filer', 'Undesignated Haulage Unit': 'haulage', 'Hauler Eleven': 'hauler', 'Hauler Fourteen': 'haulerB', 'Hauler Forty-Nine': 'haulerC', 'Hauler Seventy': 'haulerD', 'Hauler Ninety-Four': 'haulerE' };
export const performer = (k, name) => NAMED[name] || SAME[k] || k;
// Stable id of a line within its chapter.
export const lineKey = (who, text) => strHash(who + '|' + text).toString(36);

export function script(ch) {
  const kinds = {}, names = {}, out = [], seen = new Set();
  for (const [id, c] of Object.entries(ch.cast || {})) { kinds[id] = Array.isArray(c) ? c[0] : c; if (c[2]?.name) names[id] = c[2].name; }
  const cmd = c => {
    for (const one of String(c || '').split(';')) {
      const [op, a, b, ...rest] = one.trim().split(/\s+/);
      if (op === 'spawn' || op === 'kind') kinds[a] = b;
      else if (op === 'name') names[a] = [b, ...rest].join(' ');
      else if (op === 'crowd') { const [pre, ks] = a.split(':'), k = ks.split(','); for (let i = 0; i < +b; i++) kinds[pre + i] = k[i % k.length]; }
    }
  };
  const add = (who, text, o = {}) => {
    const key = lineKey(who, text); if (seen.has(key)) return; seen.add(key);
    const kind = who === 'N' || who === 'C' || who === 'I' || who === 'R' ? who : kinds[who] || who;
    const K = CAST[kind] || VOICES[kind];
    out.push({ key, who, kind, cast: performer(kind, names[who]), name: names[who] || K?.name || who, text, ...o });
  };
  const L = (l, o) => { if (!l) return; for (const q of typeof l === 'string' ? lines(l) : l) { if (q.cmd) cmd(q.cmd); else add(q.who, q.text, { ...(q.em ? { em: q.em } : {}), ...(q.pose ? { pose: q.pose } : {}), ...o }); } };
  cmd(ch.setup);
  ch.steps.forEach((s, i) => {
    const o = { i, t: s.t };
    s.pre.forEach(cmd); L(s.bark, { ...o, bark: 1 }); L(s.intro, o);
    if (s.t === 'ask') { L(s.q, o); for (const a of s.opts) { a.post.forEach(cmd); L(a.reply, { ...o, ...(a.ok || s.free ? {} : { wrong: 1 }) }); } }
    if (s.t === 'order') L([{ who: s.who || 'I', text: s.q }], o);
    if (s.items && s.t === 'gather') for (const it of s.items) { it.post.forEach(cmd); L(it.say, o); }
    if (s.mid) L(s.mid, { ...o, bark: 1 });
    if (s.marks) for (const m of Object.values(s.marks)) { if (Array.isArray(m)) { cmd(m[2]); L(m[1], { ...o, bark: 1 }); } else if (typeof m === 'string') L(m, { ...o, bark: 1 }); else { cmd(m.fx); L(m.bark, { ...o, bark: 1 }); } }
    L(s.say, o); s.post.forEach(cmd);
  });
  for (const r of ch.rec) add('R', r.text, { rec: 1, title: r.title });
  return out;
}

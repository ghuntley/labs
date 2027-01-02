// A small vocabulary for writing chapters.

// "KEY: words", "KEY(pose): words" or "KEY[mood]: words", one per line. "> command" runs an effect.
// A line without a key is narration.
export function lines(src) {
  if (Array.isArray(src)) return src;
  const out = [];
  for (let l of String(src).split('\n')) {
    l = l.trim(); if (!l) continue;
    if (l[0] === '>') { out.push({ cmd: l.slice(1).trim() }); continue; }
    const m = /^([A-Za-z][\w]*)(?:\(([\w,]*)\))?(?:\[(\w+)\])?:\s*(.*)$/.exec(l);
    if (m) { const o = { who: m[1], pose: m[2] || null, text: m[4] }; if (m[3]) o.em = m[3]; out.push(o); } else out.push({ who: 'N', pose: null, text: l });
  }
  return out;
}
const L = s => (s ? lines(s) : null);
const cmds = c => (c == null ? [] : Array.isArray(c) ? c : String(c).split(';').map(s => s.trim()).filter(Boolean));
// `pre` runs as the step starts, `arrive` once its task is done but before `say`, `post` last of all.
const base = (t, { arrive, ...o } = {}) => {
  const say = L(o.say), now = cmds(arrive).map(cmd => ({ cmd }));
  return { t, ...o, pre: cmds(o.pre), post: now.length && !say ? [...now.map(q => q.cmd), ...cmds(o.post)] : cmds(o.post), say: now.length && say ? [...now, ...say] : say, intro: L(o.intro), bark: L(o.bark) };
};

export const say = (src, o) => ({ ...base('say', o), say: lines(src) });
export const bark = (src, o) => ({ ...base('bark', o), bark: lines(src) });
export const fx = (c, o) => ({ ...base('fx', o), pre: cmds(c) });
export const wait = (s, o) => ({ ...base('wait', o), s });
export const card = (title, sub = '', o) => ({ ...base('card', o), title, sub });
export const shot = (at, s = 2.6, o) => ({ ...base('shot', o), at, s });
export const go = (at, text, o) => ({ ...base('go', o), at, text });
export const use = (at, text, o) => ({ ...base('use', o), at, text });
export const talk = (who, text, src, o) => ({ ...base('use', { verb: 'Talk', ...o }), at: '@' + who, text, say: lines(src) });
export const chore = (at, text, n = 3, o) => ({ ...base('use', o), at, text, chore: n });
// several targets in any order: each is a place or [place, label, lines, cmds]
export const gather = (items, text, o) => ({ ...base('gather', o), text, items: items.map(i => (Array.isArray(i) && typeof i[0] !== 'number' ? { at: i[0], label: i[1], say: L(i[2]), post: cmds(i[3]) } : typeof i === 'object' && !Array.isArray(i) ? { ...i, say: L(i.say), post: cmds(i.post) } : { at: i, post: [] })) });
export const collect = (items, text, o) => gather(items, text, { pick: true, ...o });
export const carry = (from, to, item, text, o) => ({ ...base('carry', o), from, to, item, text });
// options: [[text, reply, cmds?], ...]; the first is right unless o.free
export const ask = (q, opts, o) => ({ ...base('ask', o), q: lines(q), opts: opts.map((a, i) => (typeof a === 'string' ? { text: a, ok: i === 0, reply: null, post: [] } : { text: a[0], reply: L(a[1]), post: cmds(a[2]), ok: a[3] ?? i === 0 })) });
export const follow = (who, path, text, o) => ({ ...base('follow', o), who, path, text });
export const flee = (to, text, o) => ({ ...base('flee', o), to, text });
export const endure = (s, text, o) => ({ ...base('endure', o), s, text });
export const ride = (who, path, text, o) => ({ ...base('ride', o), who, path, text });
export const resist = (text, o) => ({ ...base('resist', o), text });
// choose the items in the given order
export const order = (q, items, o) => ({ ...base('order', o), q, items });
// a run of steps tagged with the page of the book they come from
export const pg = (page, ...steps) => steps.flat().map(s => ({ ...s, pg: s.pg ?? page }));

export function chapter(c) {
  c.steps = c.steps.flat();
  c.rec = (c.rec || []).map(([at, title, text, page]) => ({ at, title, text, pg: page }));
  return c;
}

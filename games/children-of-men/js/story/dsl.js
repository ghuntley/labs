// Authoring helpers for the script. Everything they return is plain data.

import { parseLine } from '../core/director.js';

export const NAMES = {
  theo: 'Theo', boy: 'Theo', theo_y: 'Theo', xan: 'Xan', xanboy: 'Xan', xan_y: 'Xan', xancoat: 'Xan', xanwood: 'Xan',
  julian: 'Julian', julianw: 'Julian', julianc: 'Julian', julians: 'Julian', julianm: 'Julian', rolf: 'Rolf', rolfw: 'Rolf', miriam: 'Miriam', luke: 'Luke', gascoigne: 'Gascoigne',
  jasper: 'Jasper', hilda: 'Hilda', helena: 'Helena', rupert: 'Rupert', rawlings: 'Rawlings', cathcart: 'Cathcart', carl: 'Carl Inglebach', martin: 'Martin Woolvington',
  felicia: 'Felicia Rankin', harriet: 'Harriet Marwood', hedges: 'Hedges', grenadier: 'Grenadier', ssp: 'State Security Police', omega: 'Painted Face', omega2: 'Painted Face',
  omegaf: 'Omega', omegam: 'Omega', priest: 'The priest', chaplain: 'Chaplain', mother: 'Mother', father: 'Father', george: 'Sir George', serena: 'Aunt Serena',
  woman: 'Woman', woman2: 'Woman', woman3: 'Woman', oldwoman: 'Old woman', robed: 'Woman in white', man: 'Man', man2: 'Man', oldman: 'Old man', don: 'Daniel Hurstfield',
  henry: 'Henry', sojourner: 'Sojourner', nurse: 'Nurse', bandsman: 'Bandsman', radio: 'State Radio Service', tv: 'Television', voice: 'Voice',
};

// "who: text" per line. No speaker means narration. "who!mood: text" sets an expression.
export function lines(src) {
  if (Array.isArray(src)) return src;
  return src.split('\n').map(l => l.trim()).filter(Boolean).map(parseLine);
}

export const say = (src, o) => ({ k: 'say', lines: lines(src), ...o });
// Lines that play over the action without taking control.
export const over = (src, o) => ({ k: 'over', lines: lines(src), ...o });
export const card = (title, text, o) => ({ k: 'card', title, text, ...o });
export const doc = (title, text, o) => ({ k: 'doc', title, text, ...o });
export const go = (at, goal, o) => ({ k: 'go', at, goal, ...o });
// items: [at, label, lines?, opts?]
const item = ([at, label, src, o]) => ({ at, label, lines: src ? lines(src) : [], ...o });
export const explore = (goal, items, o) => ({ k: 'explore', goal, items: items.map(item), ...o });
export const gather = (goal, items, o) => ({ k: 'explore', goal, items: items.map(item), take: true, ...o });
// rounds: [who, question, [[answer, quality, reply], ...]]
export const debate = (title, rounds, o) => ({ k: 'debate', title, rounds: rounds.map(([who, q, opts]) => ({ who, q, o: opts })), ...o });
export const choose = (q, opts, o) => ({ k: 'choose', q, opts: opts.map(([text, src, flag]) => ({ text, lines: src ? lines(src) : [], flag })), ...o });
export const act = (kind, goal, o) => ({ k: 'act', kind, goal, ...o });
export const drive = (goal, o) => ({ k: 'drive', goal, ...o });
export const stealth = (goal, o) => ({ k: 'stealth', goal, ...o, items: (o.items || []).map(item) });
export const follow = (who, path, goal, o) => ({ k: 'follow', who, path, goal, ...o });
export const surf = (at, goal, o) => ({ k: 'surf', at, goal, ...o });
export const hide = (at, goal, o) => ({ k: 'hide', at, goal, ...o });
export const aim = (goal, o) => ({ k: 'aim', goal, ...o });
export const fx = (o) => ({ k: 'do', ...o });
export const wait = s => ({ k: 'do', wait: s });
export const move = (who, to, o) => ({ k: 'do', move: [who, to], ...o });

// cast: { id: [model, anchor, anim?, opts?] } or { id: anchor }
export function scene(set, look, o, steps) {
  const cast = {};
  for (const id in o.cast || {}) {
    let c = o.cast[id]; if (typeof c === 'string') c = [id, c];
    else if (c.length && !c[1]) c = [id, c[0]];
    cast[id] = { model: c[0], at: c[1], anim: c[2] || 'idle', ...(c[3] || {}) };
  }
  return { set, look, ...o, cast, steps };
}
export const chapter = (n, title, date, scenes, o) => ({ n, title, date, scenes, ...o });

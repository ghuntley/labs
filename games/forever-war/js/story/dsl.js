// Shorthand for writing chapters. `pg` records the pages of the novel a beat covers.
export const CAST = {
  M: ['Mandella', 'mandella'], MG: ['Marygay', 'marygay'], C: ['Sgt. Cortez', 'cortez'], S: ['Capt. Stott', 'stott'], R: ['Rogers', 'rogers'],
  N: ['', null], W: ['Doc Wilson', 'wilson'], J: ['Doc Jones', 'trooper'], H: ['Dr. Harmony', 'harmony'], K: ['Commodore', 'commodore'],
  B: ['Mother', 'mother'], Carl: ['Carl', 'carl'], Rh: ['Rhonda Wilder', 'rhonda'], Ri: ['Richard Potter', 'richard'], Ap: ['April Potter', 'april'],
  Ch: ['Charlie Moore', 'charlie'], Hi: ['Lt. Hilleboe', 'hilleboe'], D: ['Dr. Diana Alsever', 'diana'], A: ['Commodore Antopol', 'antopol'], Ky: ['Col. Kynock', 'kynock'],
  Man: ['Man', 'man'], Man2: ['Man', 'man_f'], Trooper: ['Trooper', 'trooper'], Trooper2: ['Trooper', 'trooper_f'], T1: ['Private', 'trooper'], T2: ['Private', 'trooper_f'],
};

// Lines: 'M|text' or ['M', 'text'] or a choice.
const line = l => (typeof l === 'string' ? (([w, ...t]) => ({ w, t: t.join('|') }))(l.split('|')) : l);
export const say = (pg, ...lines) => ({ k: 'talk', pg, lines: lines.map(line) });
// ask(who, prompt, [[text, fx, ...replyLines], ...])
export const ask = (w, t, opts) => ({ w, t, opts: opts.map(([ot, fx = {}, ...re]) => ({ t: ot, fx, re: re.map(line) })) });
// A line shown only when a condition on the save holds.
export const when = (cond, l) => ({ ...line(l), if: cond });

export const scene = (map, o = {}) => ({ k: 'scene', map, ...o });
export const card = (pg, title, sub, text, o = {}) => ({ k: 'card', pg, title, sub, text, ...o });
export const act = (pg, text, o) => ({ k: 'do', pg, text, ...o });
export const go = (pg, text, at, o = {}) => act(pg, text, { t: 'go', at, ...o });
export const use = (pg, text, items, o = {}) => act(pg, text, { t: 'use', items: items.map(i => (Array.isArray(i) ? { at: i[0], label: i[1], ...(i[2] || {}) } : i)), ...o });
export const roam = (pg, text, items, o = {}) => use(pg, text, items, { t: 'free', ...o });
export const carry = (pg, text, from, to, o = {}) => act(pg, text, { t: 'carry', from, to, ...o });
export const fight = (pg, text, waves, o = {}) => act(pg, text, { t: 'fight', waves, ...o });
export const survive = (pg, text, time, waves, o = {}) => act(pg, text, { t: 'survive', time, waves, ...o });
export const hold = (pg, text, o = {}) => act(pg, text, { t: 'hold', ...o });
export const escort = (pg, text, who, route, o = {}) => act(pg, text, { t: 'escort', who, route, ...o });
export const wait = (pg, text, time, o = {}) => act(pg, text, { t: 'wait', time, ...o });
export const task = (pg, kind, title, text, o = {}) => ({ k: 'task', pg, kind, title, text, ...o });
export const ride = (pg, course, text, o = {}) => ({ k: 'ride', pg, course, text, ...o });
export const jump = (pg, from, to, years, subj, o = {}) => ({ k: 'transit', pg, from, to, years, subj, ...o });
export const cmd = (pg, title, text, waves, o = {}) => ({ k: 'cmd', pg, title, text, waves, ...o });
export const fx = (o) => ({ k: 'fx', ...o });
// A space vista behind the following card or lines.
export const vista = (env, ships, o = {}) => ({ k: 'vista', env, ships, ...o });

// Cast entries for a scene.
export const npc = (who, at, o = {}) => ({ who, at, body: o.body || CAST[who]?.[1] || 'trooper', ...o });
// Someone who steps up beside the player for a conversation.
export const by = (who, o = {}) => ({ who, body: o.body || CAST[who]?.[1] || 'trooper', near: true, ...o });
export const pal = (who, o = {}) => ({ who, body: o.body || CAST[who]?.[1] || 'trooper', follow: true, ...o });
export const squad = (n, body = 'suit', o = {}) => Array.from({ length: n }, (_, i) => ({ who: 'sq' + i, body: Array.isArray(body) ? body[i % body.length] : body, follow: true, fights: true, extra: true, ...o }));
export const crowd = (n, bodies, at, r = 6, o = {}) => Array.from({ length: n }, (_, i) => ({ who: 'cr' + (o.tag || '') + i, body: bodies[i % bodies.length], at, d: [Math.sin(i * 2.4) * r * Math.sqrt((i + 0.5) / n), Math.cos(i * 2.4) * r * Math.sqrt((i + 0.5) / n)], extra: true, idle: ['idle', 'idle2', 'idle3'][i % 3], ...o }));
export const ranks = (rows, cols, bodies, at, gap = 1.6, o = {}) => Array.from({ length: rows * cols }, (_, i) => ({ who: 'rk' + i, body: bodies[i % bodies.length], at, d: [((i % cols) - (cols - 1) / 2) * gap, Math.floor(i / cols) * gap], extra: true, fixed: true, ...o }));

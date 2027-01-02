// Shorthand for writing puzzles.

/** 'id:Name:look' -> object */
export const O = (spec, more = {}) => { const [id, name, look, st] = spec.split(':'); return { id, name: name || id, look: look || id, ...(st ? { st } : {}), ...more }; };
export const objs = (...l) => l.map(x => (typeof x === 'string' ? O(x) : x));
/** 'id:Name:look[:role]' */
export const tools = (...l) => l.map(x => { const [id, name, look, role] = x.split(':'); return { id, name, look: look || id, ...(role ? { role: +role } : {}) }; });

/** Steps that must happen in the order given. Each is [do, say, extra]. */
export const seq = (...l) => l.map(([k, say, x], i) => ({ do: k, say, id: 's' + i, ...(i ? { if: 's' + (i - 1) } : {}), ...x }));
/** Steps in any order. */
export const any = (...l) => l.map(([k, say, x], i) => ({ do: k, say, id: 'a' + i, ...x }));
export const ask = (q, a, x = {}) => ({ q, a, ...x });

export const P = (title, brief, ...stages) => {
  const o = stages[0] && !stages[0].k ? stages.shift() : {};
  return { title, brief, ...o, stages };
};
const mk = k => (goal, d) => ({ goal, ...d, k });
export const talk = (goal, rounds, d = {}) => ({ k: 'talk', goal, rounds, ...d });
export const lab = mk('lab'), dial = mk('dial'), scan = mk('scan'), path = mk('path'), fly = mk('fly'), beat = mk('beat'), grow = mk('grow');

export const echo = (w, x) => ({ k: 'echo', w, ...x });
export const hear = (w, opts, x) => ({ k: 'hear', w, opts, ...x });
export const speak = (w, ask, pal, x) => ({ k: 'speak', w, ask, pal, ...x });
export const make = (w, ask, pal, x) => ({ k: 'make', w, ask, pal, ...x });
export const count = (n, opts, x) => ({ k: 'count', n, opts, ...x });
export const write = (n, x) => ({ k: 'write', n, ...x });

/** Independent dials, each read on its own gauge: [name, min, max, at, unit, scale, offset] */
export const bank = (...l) => ({
  dials: l.map(([name, min, max, at, , , , role]) => ({ name, min, max, at, role })),
  gauges: l.map(([name, , , , unit, k = 1, b = 0]) => ({ name, mix: l.map(x => (x[0] === name ? k : 0)), base: b, unit })),
});

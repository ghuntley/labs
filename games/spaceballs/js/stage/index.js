// Data for the rebuilt act sets. Pure data and simulation only.
// `sets[id]` replaces a set's data or adjusts it: an object is merged over the original (marks, props, shots and
// variants merge by name), a function `(def) => def` may rewrite it. Keep every mark, prop, state channel and shot.
export const sets = {};
// Extra or replaced model data: { id: { size, ground, st, marks } }.
export const models = {};
export const extra = {};

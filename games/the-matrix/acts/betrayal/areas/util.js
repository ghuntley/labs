// Builders for the data in this folder.
export const cone = (a, b, r, color, k, o = {}) => ({ type: 'cone', pos: a, target: b, radius: r, r0: 0.12, color, intensity: k, soft: 0.8, falloff: 1.4, ...o });
export const slab = (a, b, w, h, color, k, o = {}) => ({ type: 'shaft', pos: a, target: b, size: [w, h], color, intensity: k, ...o });
/** Keep-out box that bars every layer of shared dressing. */
export const all = box => ({ box, what: 'all' });

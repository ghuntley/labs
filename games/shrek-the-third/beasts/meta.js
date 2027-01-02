// Clip timing overrides and additions. Pure data, read by the simulation.
// Same shape as CLIPS in core/vocab.js: { dur, loop, hold, upper, hits: [sec] }.
// Keep contact times of shared clips close to the defaults; add new clips freely.
export const CLIP_META = {};
// Extra characters, costumes and effects: { CAST: {id: [name, height, body, [costumes], 'beasts']}, COSTUMES: {id: [..]}, BODY_FX: [], FACES: [] }
export const EXTRA = { CAST: {}, COSTUMES: {}, BODY_FX: [], FACES: ['wink', 'shout', 'yawn'] };

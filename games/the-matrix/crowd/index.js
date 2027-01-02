// Background crowds. See README.md.
//
// createCrowds(R, cast, V) -> hooks, all optional:
//   preload(chapter, sets)   before a chapter's sets are built; may be async. `sets` are set definitions
//   make(n, o)               synchronous. Same contract as cast.crowd(n, o); return null to use the cast's own crowd,
//                            which stays reachable as V.crowds.legacy(n, o)
//   apply(ctx, S)            after a set is built and dressed, before lighting; may return {update(dt, rdt, g), dispose()}
//   event(e, g)  update(dt, rdt, g)  clear()  trim()  settle()
export async function createCrowds() { return {}; }

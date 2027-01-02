// Hair, beards and brows laid over the cast's figures. See README.md.
//
// install(R, cast) is called once, right after createCast(R) and before any figure exists; may be async.
// It may wrap cast.create, cast.ctx.assemble(rec, body, head, FP, k, from), cast.ctx.dress(fig, rec) and
// cast.ctx.release(A). Return hooks, all optional: preload(chapter, sets), update(dt, rdt, g), clear(), trim(), settle().
// Leaving a figure alone, or throwing here, keeps the cast's own hair.
export async function install() { return {}; }

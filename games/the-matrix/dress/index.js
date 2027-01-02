// Shared set dressing: decals, procedural clutter and geometry detail.
// The view creates one instance as V.dress and passes it to every set's build() as ctx.dress.
//
// createDress(R) may be async. Members the view calls (all optional):
//   apply(ctx, set)   after the set's build() and props, before R.endSet; may be async.
//                     ctx = {V, R, THREE, root, def, variant, g, q, opts, dress}. Return {update(dt, rdt, g), dispose()} or nothing.
//   trim(keep)        between chapters
export function createDress(R) { return {}; }

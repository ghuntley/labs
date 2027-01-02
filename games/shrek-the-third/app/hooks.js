// Seams between the character runtime (beasts/rt) and the motion layer (motion/). Every hook is optional.
// motion/index.js fills HOOKS when it is installed; the runtime calls them if present.
//
//   clip(fig, name, own)                     -> replacement clip for `own` (same shape as LIB entries in beasts/rt/clips.js), or nothing
//   loco(fig, P, gs, st, c)                  -> true when it wrote the locomotion pose into P (gs: {G, gname, speed, dx, dz, t, dt, gp})
//   talk(fig, P, line, w, c, moving)         -> true when it performed the conversational acting
//   pose(fig, P, a, ctx, dt, fresh)          edit the final pose vector before the skeleton is solved
//   solve(fig, P, a, ctx, dt, fresh)         edit the solved skeleton fig.S (contact, foot locking, partners) before the face runs
//   face(fig, fs, a, ctx, dt, fresh)         edit the face state before fig.face.update
//   post(fig, P, a, ctx, dt, fresh)          after face, body effects and springs, before bones are flushed
//   mount(fig)  unmount(fig)  teleport(fig)
export const HOOKS = {};

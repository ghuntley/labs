# Figures

`js/cast/fig/` builds the people `js/cast/actor.js` moves. `actor.fig` is a `Figure`.

## Body shape
`fig.shape` describes the outer surface of the dressed body, for placing hands and keeping bodies apart. It is measured from the skin and the clothing over it the first time it is read (a few milliseconds, shared between figures in the same outfit). Loose cloth (coat tails, skirts) and hair are left out.

- Inside the animator, before bones are written: `const s = an.host.fig.shape.follow(P)` (or `shape.pose(B, S.wp, S.wq)` with `B` from `anim/skeleton.js`). Queries then answer in the poser's model space until `shape.sync()`. Call `follow(P)` again after changing the pose.
- Otherwise queries take and return world-space points, as Vector3 or `[x, y, z]`. The pose is read from the bones once per frame; call `shape.sync()` after moving bones within a frame.
- `distance(p, only?)` signed distance in metres, negative inside.
- `closest(p, only?, out?)` → `{d, point, normal, part, bone}`.
- `raycast(from, dir, max = 2, only?, out?)` → the same plus `t`, or null.
- `push(p, r = 0, only?)` moves `p` out to `r` from the surface and returns how far.
- `only` limits a query to one part, a list of parts, `'torso'`, or a predicate on part names. Parts are named after their bones: `hips spine chest upperChest neck head` and `upperArm foreArm hand thigh shin foot` + `L`/`R`.
- `at(name, out?)` → a named place: `chest belly back lowerBack throat nape crown backOfHead mouth chin nose brow`, and with `L`/`R`: `cheek ear shoulder blade waist hip seat neck palm handBack elbow knee lap sole`.
- In bone space, with no pose: `shape.local(part, p, out?)`, `shape.points[name]` = `{bone, p, n}` (usable with `P.on(bone, ...p)`), and `shape.capsules` = `[{part, bone, a, b, r}]` for simple collision. `shape.parts[i].mean` is the mean radius and `.cloth` the thickness clothing adds.

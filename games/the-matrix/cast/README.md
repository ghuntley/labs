# cast

Characters, hand props and crowds. `await createCast(R)` returns `{preload, create, prop, crowd, ready, list, dispose}`.

- `create(id, {seed, hero, lod})` → Figure with every member of the contract. `id` is `'neo'` or `'neo:coat'`.
- `setFace({expr: w, blink})` accepts all `FACES` plus `jaw`, `browUp`. Without a `blink` key the figure blinks by itself.
- `setMouth(open, viseme)` accepts `sil A E I O U M F L S C` and common Oculus names. With no viseme it cycles shapes.
- Eye darts are added on top of whatever rotation the animator writes to `eyeL`/`eyeR`. `jaw` is driven by the figure.
- `setEffect(name, v)` supports every `BODY_FX`, plus `coatOpen` (0..1) and `glowColor`.
- `setWind(v)` takes a number, `[x,y,z]` or Vector3 in m/s; `null` returns to `ctx.wind`.
- `setLod(n)` fixes LOD 0..2; `null` restores automatic selection.
- `prop(id)` → Object3D for every `HAND_PROPS` id. Attached through `fig.attach`, it seats itself in the hand.
- `crowd(n, {kind, anim, seed, colors, lanes, area, shadow})` → `{object, count, set(i, pos, yaw, phase), update(dt), anim(i, clip), show(i, on), get(i), frozen, dispose}`.
  `kind`: `city business market club`. `anim`: `idle walk run dance dance2 talk`. `phase` is radians. With `lanes: [{a, b, w, still}]` or `area: [x0,z0,x1,z1]` the crowd places and moves itself.

Preview: `tests/the-matrix/cast/viewer.html` and `shoot.mjs`.

# stage

Rebuilt versions of the sets and props that belong to single acts. The first versions stay in `js/acts/*/view.js` and `sets.js` as the fallback and as the reference for layout.

- `index.js` (pure): `sets[id]` adjusts a set's data, `models[id]` adds model data.
- `view.js`: `sets[id](B, def, original)` replaces a builder, `models[id]` a model factory, `dress[id](B, def, out)` adds to a set, `shape(V, prop)` dresses props that would be plain shapes.

## How a rebuilt set works

Each set is modelled and path traced offline by `tests/spaceballs/stage/` (see its README). `world.js` loads the result from `assets/stage/` and `sets/<id>.js` drives its moving parts and lights.

- `built(id, o, (S, B, def) => ({ props, update, reset, hooks, dispose }))` wraps a builder. If the files fail to load, the first version stands in.
- `S.prop(id, (dt, p, parts, V) => …)` hands the parts modelled for a set prop to that prop. `S.move`, `S.slide` and `S.show` move other parts.
- `S.glow(channel, k, r, g, b)` controls glowing surfaces. `S.tint`, `S.level` and `S.gain` scale the baked light, which also follows `R.dim`.
- `S.lamps` are the live `B.light`s for the cast. `S.lightAt(pos)` reads the baked irradiance volume.
- A variant with its own lighting (`temple-night`) is chosen from `B.variant`.

## Light and the renderer

Surfaces carry their own direct and bounced light in lightmaps and per vertex, with a dominant direction for normal maps and highlights. `shader.js` hosts this in a `MeshStandardMaterial` passed through `adopt(mat, 'stage')`.

- Materials are flagged `userData.baked = true` and `userData.sbOwnFill = true`. They gather their light privately, so indirect light added by the renderer does not double up. `userData.bake.albedo` gives an outside baker a mean colour.
- Lamps declared by the set (`l.own = true`) add only highlights, masked by the bake. Other point lights, such as flashes and blades, add in full. Lights the renderer adds outside the standard loop are let through by `B.baked.uniforms.stExtra` (0 by default).
- Indoors the key light only casts the shadows of bodies onto the bake. Outdoors the renderer's sun lights the set, masked by baked visibility.
- `B.lighting({ fresh: true, box })` is set. `B.baked` offers `{ stage, keys, sources, lamps, sun, sample(pos, out), uniforms }`. `sources` lists the strongest baked sources; they are also declared as `B.light`s with `bake: 'only'`. The loaded set is `B.out.built`.
- Behind a gameplay camera that names no subject, the shot rig is lent the player (`look.play`, 0 turns it off).
- Moving parts are flagged `mesh.userData.bake = false`.

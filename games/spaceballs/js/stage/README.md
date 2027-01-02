# stage

Rebuilt versions of the sets and props that belong to single acts. The first versions stay in `js/acts/*/view.js` and `sets.js` as the fallback and as the reference for layout.

- `index.js` (pure): `sets[id]` adjusts a set's data, `models[id]` adds model data.
- `view.js`: `sets[id](B, def, original)` replaces a builder, `models[id]` a model factory, `dress[id](B, def, out)` adds to a set, `shape(V, prop)` dresses props that would be plain shapes.

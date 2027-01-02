# swamp

Ten chapters set in Shrek's swamp, the forest, the road and the clifftop camp. Each `<chapter>.js` scripts its scenes; dialogue is in `lines/`. `index.js` registers sets, models and chapter loaders.

Sets live in `sets/` (`swamp-book`, `swamp-home`, `swamp-hut`, `swamp-village`, `swamp-woods`, `swamp-fields`, `swamp-cliff`). Their models are built by `tests/shrek/swamp/*.py`, which also write colliders, lights and props to `gen/`.

`kit/` holds the helpers every realm shares. See [kit/README.md](kit/README.md).

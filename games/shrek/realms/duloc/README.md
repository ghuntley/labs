# duloc

Eight chapters in DuLoc, at the windmill and in the cathedral. Each `<chapter>.js` scripts its scenes with the helpers in `../swamp/kit/`; dialogue is in `lines/`. `index.js` registers sets, models and chapter loaders.

- Sets in `sets/`: `duloc-dungeon`, `duloc-town`, `duloc-arena`, `duloc-mill`, `duloc-millin`, `duloc-palace`, `duloc-sky`, `duloc-church`. Models are built by `tests/shrek/duloc/*.py`.
- `duloc-arena` has the `arena` mark and `tourney` variant used by the co-op tournament.
- `common.js` has beats shared inside this realm.

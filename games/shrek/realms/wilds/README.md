# wilds

Nine chapters covering the dragon's keep and the road home. Each `<chapter>.js` scripts its scenes with the helpers in `../swamp/kit/`; dialogue is in `lines/`. `index.js` registers sets, models and chapter loaders.

- Sets in `sets/`: `wilds-crater`, `wilds-keep`, `wilds-tower`, `wilds-lair`, `wilds-passage`, `wilds-slope`, `wilds-woods`, `wilds-meadow`. Models are built by `tests/shrek/wilds/*.py`.
- `common.js` has beats shared inside this realm: points on the rope bridge, Dragon's stalking, fire and close conversation, companions running in convoy, and carrying two friends.
- The crater's bridge is the simulated fx bridge, driven with `bridge(g, cmd, u)`.

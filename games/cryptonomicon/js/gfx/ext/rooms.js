// Interiors, furnishings and indoor dressing.
// Hooks called by the engine; see ext/index.js for what each one receives.
import * as R from '../rooms/index.js';

export default {
  models: [],   // extra vertex-coloured model packs under assets/, e.g. 'ext/rooms/models.bin'; names replace older models
  props: ['ext/rooms/furn', 'ext/rooms/deco', 'ext/rooms/works'],    // extra textured prop packs: 'ext/rooms/props' loads props.bin, props.webp, props_n.webp, props_r.webp
  load() {},                       // once at start, and again after a change of quality tier
  prepare(S, spec) { R.prepare(S, spec); },             // before a set is built: may load per-set assets (wrap promises in track())
  build(S) { R.build(S); },                     // after the set's own builder, before its geometry is batched
  built(S) {},                     // after batching; S.root and S.built exist
  stage(world, S) {},              // the set is on stage and lit
  clear(world) {},                 // the stage is being torn down
  tick(world, dt) {},              // every frame, before it is drawn
};

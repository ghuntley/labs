// Exteriors, nature, vehicles and the driving courses.
// Hooks called by the engine; see ext/index.js for what each one receives.
import { deferGroves, mergeGroves } from '../nature.js';
import { sow, outside } from '../land/cover.js';

export default {
  models: [],   // extra vertex-coloured model packs under assets/, e.g. 'ext/land/models.bin'; names replace older models
  props: [],    // extra textured prop packs: 'ext/land/props' loads props.bin, props.webp, props_n.webp, props_r.webp
  load() {},                       // once at start, and again after a change of quality tier
  prepare(S, spec) { deferGroves(true); },
  build(S) { if (!S.indoor) sow(S); },
  built(S) { deferGroves(false); mergeGroves(S.root, (x, z) => outside(S.bounds, x, z)); },
  stage(world, S) {},              // the set is on stage and lit
  clear(world) {},                 // the stage is being torn down
  tick(world, dt) {},              // every frame, before it is drawn
};

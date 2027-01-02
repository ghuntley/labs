// Exteriors, nature, vehicles and the driving courses.
// Hooks called by the engine; see ext/index.js for what each one receives.
import { deferGroves, mergeGroves } from '../nature.js';
import { sow, outside } from '../land/cover.js';
import { dressStreet } from '../land/street.js';
import { claim, fill } from '../land/heroes.js';

export default {
  models: [],   // extra vertex-coloured model packs under assets/, e.g. 'ext/land/models.bin'; names replace older models
  props: ['ext/land/street'],    // extra textured prop packs: 'ext/land/props' loads props.bin, props.webp, props_n.webp, props_r.webp
  load() {},
  prepare(S, spec) { deferGroves(true); if (typeof document !== 'undefined') claim(S); },
  build(S) { if (S.indoor) return; sow(S); dressStreet(S); },
  built(S) {
    deferGroves(false); mergeGroves(S.root, (x, z) => outside(S.bounds, x, z));
    if (S.fronts) S.root.add(S.fronts.build());
  },
  stage(world, S) { return fill(S); },
  clear(world) {},
  tick(world, dt) {},
};

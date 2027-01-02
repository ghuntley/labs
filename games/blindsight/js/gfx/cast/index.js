// Human characters: bodies, faces, hair, clothing and their shading.
// Owned by `cast`. See tests/blindsight/CONTRACT.md and tests/blindsight/cast/README.md.
import * as THREE from '../three.js';
import { addSystem } from '../core/hub.js';
import { look } from '../actors.js';
import { BODIES } from './manifest.js';
import { loadBody, trim } from './load.js';
import { createPerson } from './person.js';
import { TUNING } from './tuning.js';
import { FRAME, PIXEL } from './shade.js';

export async function install(hub, reg) {
  const live = new Set(), used = new Set();
  const env = { fill: { value: new THREE.Color() }, rim: { value: new THREE.Color() }, drop: b => live.delete(b) };
  const create = (def, o = {}) => { const b = createPerson(def.cast, o, env); live.add(b); used.add(def.cast); return b; };
  const load = async name => ({ cast: await loadBody(name) });
  const entry = { owner: 'cast', minLevel: 1, load, create };
  for (const name of Object.keys(BODIES)) reg.bodies[name] = entry;
  const sync = () => { FRAME.value = (FRAME.value + 1) % 64; const cv = hub.R?.r?.domElement; if (cv?.height) PIXEL.value = 2 / cv.height; env.fill.value.copy(look.fill.value).multiplyScalar(TUNING.fillGain); env.rim.value.copy(look.rim.value).multiplyScalar(TUNING.rimGain); };
  addSystem({
    setup() {
      sync();
      const now = new Set([...live].map(b => b.cast));
      for (const d of used) if (!now.has(d)) { trim(d); used.delete(d); }
    },
    beforeRender: sync,
  });
  return { list: () => Object.keys(BODIES), has: n => n in BODIES, load, create, figures: live, tuning: TUNING };
}

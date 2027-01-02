// Rorschach inside and out, and the scramblers.
// Owned by `alien`. See tests/blindsight/CONTRACT.md.
import { addSystem, addSet } from '../core/hub.js';
import { loadScrambler, Scrambler, live, ground } from './scrambler.js';
import { loadGut } from './gut.js';
import * as tuning from './tuning.js';

export async function install(hub, reg) {
  reg.bodies.scrambler = { owner: 'alien', minLevel: 1, load: () => loadScrambler(), create: (def, o) => new Scrambler(def, o) };
  addSet('alien', 'rorschach', loadGut);
  addSystem({
    setup(view, g) { ground.net = g.L.net || null; },
    teardown() { ground.net = null; },
  });
  return { tuning, scramblers: live, ground };
}

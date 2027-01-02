// Scanned ground and paving of the outdoor builders' own (assets/outdoors, from art/outdoors_ground.py).
// Each loads the first time a place uses it and then stands in for a shared surface by name.
import { lib, DEPTH } from './models.js';

// name: [relief depth in metres, mean colour, laid in courses]
const OWN = {
  setts: [0.025, [0.5, 0.47, 0.43], 1], slabs: [0.018, [0.54, 0.51, 0.47], 1], fan: [0.022, [0.47, 0.45, 0.42], 1],
  turf: [0.02, [0.34, 0.34, 0.21]], sward: [0.025, [0.37, 0.35, 0.23]], trail: [0.025, [0.44, 0.37, 0.29]], arena: [0.02, [0.62, 0.53, 0.42]],
  beach: [0.02, [0.62, 0.56, 0.47]], shingle: [0.03, [0.47, 0.44, 0.4]], bedrock: [0.045, [0.47, 0.42, 0.37]], snow: [0.03, [0.8, 0.82, 0.86]], litter: [0.03, [0.34, 0.29, 0.23]],
};
for (const [n, [d, avg]] of Object.entries(OWN)) {
  const k = '../outdoors/' + n; DEPTH[k] = d; if (lib.avg) lib.avg[k] = avg;
}
/** The name under which the shared loaders find a surface. */
export const tex = n => (OWN[n] ? '../outdoors/' + n : n);
/** Options the shared ground material needs for one of these. */
export const groundOpts = n => (OWN[n] ? { keep: !!OWN[n][2], matte: OWN[n][2] ? 0.2 : 0.35 } : {});

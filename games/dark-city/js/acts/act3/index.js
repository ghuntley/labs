// Refinements for act 3. See the contract in tests/dark-city/ACTS.md.
import * as roofs from './roofs.js';
import * as aquarium from './aquarium.js';
import sRoofs from './stage-roofs.js';
import sNeptune from './stage-neptune.js';

const SETS = { roofs, aquarium };
const pick = f => Object.fromEntries(Object.entries(SETS).filter(([, m]) => m[f]).map(([id, m]) => [id, m[f]]));

export default { sets: {}, defs: pick('def'), dress: pick('dress'), scenes: { ...sRoofs, ...sNeptune }, images: {}, extra: [] };

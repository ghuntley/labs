// Refinements for act 3. See the contract in tests/dark-city/ACTS.md.
import * as roofs from './roofs.js';
import * as aquarium from './aquarium.js';
import * as subway from './subway.js';
import * as karl from './karl.js';
import sRoofs from './stage-roofs.js';
import sNeptune from './stage-neptune.js';
import sSubway from './stage-subway.js';
import sKarl from './stage-karl.js';

const SETS = { roofs, aquarium, subway, karl };
const pick = f => Object.fromEntries(Object.entries(SETS).filter(([, m]) => m[f]).map(([id, m]) => [id, m[f]]));

export default { sets: {}, defs: pick('def'), dress: pick('dress'), scenes: { ...sRoofs, ...sNeptune, ...sSubway, ...sKarl }, images: {}, extra: [] };

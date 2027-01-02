// Refinements for act 3. See the contract in tests/dark-city/ACTS.md.
import * as roofs from './roofs.js';
import sRoofs from './stage-roofs.js';

const SETS = { roofs };
const pick = f => Object.fromEntries(Object.entries(SETS).filter(([, m]) => m[f]).map(([id, m]) => [id, m[f]]));

export default { sets: {}, defs: pick('def'), dress: pick('dress'), scenes: { ...sRoofs }, images: {}, extra: [] };

// Refinements for act 3. See the contract in tests/dark-city/ACTS.md.
import * as roofs from './roofs.js';
import * as aquarium from './aquarium.js';
import * as subway from './subway.js';
import * as karl from './karl.js';
import * as neptuneSt from './neptunest.js';
import * as climb from './climb.js';
import * as river from './river.js';
import * as shore from './shore.js';
import sRoofs from './stage-roofs.js';
import sNeptune from './stage-neptune.js';
import sSubway from './stage-subway.js';
import sKarl from './stage-karl.js';
import sGate from './stage-gate.js';
import sClimb from './stage-climb.js';
import sRiver from './stage-river.js';
import sShore from './stage-shore.js';
import sImprint from './stage-imprint.js';
import sStreet from './stage-street.js';
import sRooms from './stage-rooms.js';

const SETS = { roofs, aquarium, subway, karl, neptuneSt, climb, river, shore };
const pick = f => Object.fromEntries(Object.entries(SETS).map(([id, m]) => [id, f(m)]).filter(([, v]) => v));

export default {
  sets: pick(m => m.build && (base => ({ ...base, build: m.build }))),
  defs: pick(m => m.def), dress: pick(m => m.dress),
  scenes: { ...sRoofs, ...sNeptune, ...sSubway, ...sKarl, ...sGate, ...sClimb, ...sRiver, ...sShore, ...sImprint, ...sStreet, ...sRooms },
  images: {}, extra: [],
};

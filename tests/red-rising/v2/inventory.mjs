#!/usr/bin/env node
// Regenerates every inventory in tests/red-rising/v2/inventory/.
//   node tests/red-rising/v2/inventory.mjs
import * as voices from './voices.mjs';
import * as cast from './cast.mjs';
import * as sets from './sets.mjs';
import * as names from './names.mjs';

for (const m of [voices, cast, sets, names]) m.main();

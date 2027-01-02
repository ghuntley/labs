// Loads every clip definition and every performed replacement.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
const here = join(import.meta.dirname, '..');
for (const f of ['loco', 'fight', 'strikes', 'react', 'pairs', 'stunts', 'guns', 'act', 'gesture']) await import(`../clips/${f}.mjs`);
for (const f of ['combat', 'stunts', 'act', 'loco', 'more']) if (existsSync(join(here, 'perf', f + '.mjs'))) await import(`../perf/${f}.mjs`);

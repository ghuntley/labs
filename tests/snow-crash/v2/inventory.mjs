// Regenerates every inventory in order.
//   node tests/snow-crash/v2/inventory.mjs
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { HERE } from './common.mjs';

for (const s of ['screentime', 'voice', 'sets', 'cast', 'names']) {
  console.log(`== ${s}`);
  execFileSync(process.execPath, [path.join(HERE, `${s}.mjs`)], { stdio: 'inherit' });
}

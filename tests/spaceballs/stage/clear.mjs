// Records where actors walk in each rebuilt set, for stage.test.mjs.
//   node tests/spaceballs/stage/clear.mjs <set>=<chapter,chapter> ...
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { usage } from './usage.mjs';
const F = new URL('./clear.json', import.meta.url);
const out = existsSync(F) ? JSON.parse(readFileSync(F, 'utf8')) : {};
for (const a of process.argv.slice(2)) {
  const [id, chs] = a.split('='), U = (await usage(chs.split(',')))[id];
  // half-metre cells where someone stood or walked upright
  const cells = new Set();
  for (const [x, y, z, loop] of U.actors) if (!/sit|lie|sleep|lay|kneel|crouch|crawl|dead|down|fall|carry|carried|prone|seat|faint|ko|bed|recline|aloft/i.test(loop || '')) cells.add(`${Math.round(x * 2) / 2},${Math.round(y * 4) / 4},${Math.round(z * 2) / 2}`);
  out[id] = [...cells].sort().join(' ');
  console.log(id, cells.size, [...new Set(U.actors.map(a => a[3]))].join(' '));
}
writeFileSync(F, JSON.stringify(out, null, 0).replace(/","/g, '",\n"') + '\n');

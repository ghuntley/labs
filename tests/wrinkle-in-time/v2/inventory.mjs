#!/usr/bin/env node
// Regenerates every inventory in ./inventory/.
//   node tests/wrinkle-in-time/v2/inventory.mjs [voices screentime cast sets names]
const ALL = ['voices', 'screentime', 'cast', 'sets', 'names'];
const want = process.argv.slice(2).filter(a => !a.startsWith('--'));
for (const n of want.length ? want : ALL) {
  if (!ALL.includes(n)) { console.error(`unknown inventory ${n}; choose from ${ALL.join(' ')}`); process.exit(1); }
  await (await import(`./${n}.mjs`)).main();
}

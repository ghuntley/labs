// Tests kept by each area of the look, in tests/the-dark-forest/<area>/*.test.mjs.
import { readdirSync, existsSync } from 'node:fs';
for (const a of ['people', 'motion', 'space', 'rooms', 'land', 'town']) {
  const d = new URL(a + '/', import.meta.url); if (!existsSync(d)) continue;
  for (const f of readdirSync(d).filter(f => f.endsWith('.test.mjs')).sort()) await import(new URL(f, d));
}

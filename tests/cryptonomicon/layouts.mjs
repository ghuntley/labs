// Exports the layout of every set the story visits: collision, walkable area, marks, lights and openings.
//   CHROME=... OUT=/tmp/layouts.json node tests/cryptonomicon/layouts.mjs
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { CHAPTERS } from '../../games/cryptonomicon/core/story.js';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const specs = new Map();
for (const ch of CHAPTERS) for (const sc of ch.scenes) { const k = JSON.stringify([sc.set, sc.v, ch.era]); if (!specs.has(k)) specs.set(k, { set: sc.set, v: sc.v, era: ch.era, seed: sc.seed, ch: ch.id }); }
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const p = await b.newPage(); p.setDefaultTimeout(600000);
await p.goto((process.env.CRYPTO_URL ?? 'http://localhost:8766/games/cryptonomicon/') + '?trailer=1&q=min');
await p.waitForFunction(() => window.__TRAILER__);
const out = await p.evaluate(list => list.map(s => ({ ch: s.ch, ...window.__TRAILER__.layout(s) })), [...specs.values()]);
writeFileSync(process.env.OUT || 'layouts.json', JSON.stringify(out));
console.log(out.length, 'layouts'); await b.close();

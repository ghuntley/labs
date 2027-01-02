import { readFileSync } from 'node:fs';
import { chronicle } from '../../games/stormlight/core/rpg.js';
import { BOOKS } from '../../games/stormlight/core/data.js';
const rd = f => JSON.parse(readFileSync(new URL(`../../games/stormlight/data/${f}.json`, import.meta.url), 'utf8'));
export const index = rd('index');
export const C = chronicle(index);
export const chapters = Object.fromEntries(BOOKS.flatMap(b => rd(b.id)).map(c => [c.id, c]));
export const codex = rd('codex');

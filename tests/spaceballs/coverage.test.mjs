// The whole film is playable: scenes cover its running time, dialogue is heard and every chapter hides merch.
import './tools/fresh.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { check } from './tools/play.mjs';
import { CHAPTERS, content } from '../../games/spaceballs/js/core/content.js';

for (const c of CHAPTERS) test(`${c.id} covers its stretch of the film`, async () => {
  let merch = 0, played = 0;
  const r = await check(c.id, { onEvent: (e, g) => { if (e.type === 'play' && e.on) played++; if (e.type === 'qte' || e.type === 'choice' || e.type === 'goal') played++; if (e.type === 'merch' || g.zones.length) merch++; } });
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.unused, [], 'dialogue nobody hears');
  const S = r.ch.scenes;
  assert.ok(Math.abs(S[0].film[0] - c.film[0]) <= 5 && Math.abs(S.at(-1).film[1] - c.film[1]) <= 5, `film range ${S[0].film[0]}-${S.at(-1).film[1]}`);
  for (let i = 1; i < S.length; i++) assert.ok(Math.abs(S[i].film[0] - S[i - 1].film[1]) <= 5, `gap before ${S[i].id}`);
  const src = readFileSync(new URL(`../../games/spaceballs/js/acts/${c.act}/${c.id}.js`, import.meta.url), 'utf8');
  assert.ok(merch || /merch/i.test(src), 'no merch');
  assert.ok(played > 0, 'nothing to play');
  for (const m of r.ch.models || []) assert.ok(content.models[m] || existsSync(new URL(`../../games/spaceballs/assets/${m}.bin`, import.meta.url)), `model ${m}`);
});

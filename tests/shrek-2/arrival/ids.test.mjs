// Every literal id used by the act's scenes exists in the shared vocabulary.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as I from '../../../games/shrek-2/core/ids.js';
import { MODEL_NAMES } from '../../../games/shrek-2/acts/arrival/lib/models.js';
import { stages } from '../../../games/shrek-2/acts/arrival/index.js';

const dir = new URL('../../../games/shrek-2/acts/arrival/', import.meta.url);
const files = [...readdirSync(dir).filter(f => f.endsWith('.js')), ...readdirSync(new URL('lib/', dir)).map(f => 'lib/' + f)];
const has = (set, v) => (Array.isArray(set) ? set.includes(v) : v in set);
const RULES = [
  [/\bg\.sound\(\s*'(\w+)'/g, I.SOUNDS], [/\b(?:sound|bumpSound|sfx)\s*[:(]\s*(?:g,\s*)?'(\w+)'/g, I.SOUNDS], [/\bblip\(g,\s*(?:o\.sound \|\| )?'(\w+)'/g, I.SOUNDS],
  [/\bg\.fx\(\s*'(\w+)'/g, I.EFFECTS], [/\b(?:fx|bumpFx):\s*'(\w+)'/g, [...I.EFFECTS, ...I.EMITTERS, ...I.BODY_FX]], [/\bg\.emit\(\s*'(\w+)'/g, I.EMITTERS],
  [/\bg\.music\(\s*'(\w+)'/g, I.MUSIC], [/\bmusic:\s*'(\w+)'/g, I.MUSIC], [/\bg\.ambience\(\s*'(\w+)'/g, I.AMBIENCE], [/\bg\.light\(\s*'(\w+)'/g, I.LIGHTING],
  [/\.(?:play|idle)\(\s*'(\w+)'/g, I.MOVES], [/\b(?:act|over)\(\w+,\s*'(\w+)'/g, I.MOVES], [/\bheld:\s*'(\w+)'/g, I.HAND_PROPS], [/\b(?:pose|move):\s*'(\w+)'/g, I.MOVES], [/\.emote\(\s*'(\w+)'/g, I.FACES], [/\bface:\s*'(\w+)'/g, I.FACES],
  [/\.hold\(\s*'(\w+)'/g, I.HAND_PROPS], [/hand_[rl]:\s*'(\w+)'/g, I.HAND_PROPS], [/\.effect\(\s*'(\w+)'/g, I.BODY_FX],
  [/\bprop\(g,\s*[^,]+,\s*'(\w+)'/g, MODEL_NAMES], [/\b(?:low|high):\s*'(\w+)'/g, MODEL_NAMES], [/\btype:\s*'(\w+)'/g, I.FOES],
];
test('literal ids are known', () => {
  const bad = [];
  for (const f of files) { const src = readFileSync(new URL(f, dir), 'utf8'); for (const [re, set] of RULES) for (const m of src.matchAll(re)) if (!has(set, m[1])) bad.push(`${f}: ${m[0]}`); }
  for (const s of Object.values(stages)) for (const v of [s, ...Object.values(s.variants || {})]) for (const e of v.emitters || []) if (!I.EMITTERS.includes(e.fx)) bad.push(`${s.id}: ${e.fx}`);
  assert.deepEqual(bad, []);
});

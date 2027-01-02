// Writes castlist.json: who each character is, from the voice casting and the built cast.
//   node tests/dark-city/castlist.mjs
import fs from 'node:fs';
import { CAST } from '../../games/dark-city/js/core/vocab.js';
const read = p => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const V = read('./voice/cast.json'), K = read('../../games/dark-city/assets/cast/kit.json');
const AGE = { john_teen: 15, emma_young: 24, karl_young: 50, girl: 7, jane: 10, jane_rich: 10, matthew: 9, matthew_rich: 9, mother: 35, father: 38, newsvendor: 55 };
const out = {};
for (const [id, c] of Object.entries(K.cast)) {
  const [name, voice, height] = CAST[id] || [id, '', c.h || 1.75], f = K.faces[c.face], ins = V[voice]?.instruct || '';
  const age = AGE[id] || +(ins.match(/(\d+)-year-old/)?.[1] || (f.fr === 'k' ? 9 : 40));
  const who = ['anna', 'emma_young'].includes(id) ? 'emma' : id.split('_')[0];
  const e = out[who] ||= { name, age, minor: age < 18, sex: f.fr === 'f' || (f.fr === 'k' && /girl|jane/.test(id)) ? 'f' : 'm', height, build: c.girth > 0.4 ? 'heavy' : c.girth < -0.2 ? 'slight' : 'average', alien: !!c.alien, voice: ins.split('. Clean')[0], costumes: {} };
  e.costumes[id] = { age, minor: age < 18, height, hair: c.hair ? `${c.hair[0]} #${c.hair[1]}` : 'none', wear: c.wear.map(w => w[0]) };
}
fs.writeFileSync(new URL('./castlist.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log(Object.entries(out).flatMap(([, e]) => Object.entries(e.costumes)).filter(([, c]) => c.minor).map(([i]) => i).join(' '));

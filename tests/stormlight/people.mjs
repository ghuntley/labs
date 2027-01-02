// Gathers what the cast notes of every chapter say about recurring people, so
// that each keeps one appearance throughout. Run `node tests/stormlight/people.mjs`.
import { writeFileSync } from 'node:fs';
import { chapters, index } from './load.mjs';
import { traitsIn } from '../../games/stormlight/core/traits.js';

// Roles filled by different people in different places.
const ROLE = /guard|soldier|servant|ardent|scribe|messenger|scout|captain|merchant|beggar|cook|woman|\bman\b|girl|boy|child|urchin|officer|healer|surgeon|maid|doorkeeper|sailor|porter|farmer|villager|refugee|prisoner|thief|stranger|voice|leader|apprentice|steward|attendant|clerk|shopkeeper|innkeeper|barkeep|cultist|initiate|recruit|bridgeman|windrunner|skybreaker|radiant|spren|fused|singer|listener|parsh|worker|laborer|noble|lighteyes|darkeyes|squire|runner|courier|herald|assassin|thug|bandit|deserter|caravan|driver|elder|priest|vizier|scion|acolyte|scholar|student|patient|nurse|matron|mother|father|wife|husband|son\b|daughter|brother|sister|figure|speaker|envoy|ambassador|general|commander|lieutenant|sergeant|squadleader|highlord|brightlord|brightness|citylord|lord\b|lady\b|king\b|queen\b|prince|warden|keeper|watcher|sentry|lookout|pilot|helmsman|quartermaster|engineer|smith|carpenter|tailor|baker|butcher|vendor|hawker|peddler|trader|moneylender|gambler|drunk|patron|customer|guest|host|actor|musician|overseer|apothecary|artist|painter|writer|reader|narrator|crowd|mob|others|both|all\b/i;
const seen = new Map();
for (const e of index) for (const c of chapters[e.id].cast) {
  if (ROLE.test(c.name) || /spren|wisp|creature|cryptic/.test(c.look)) continue;
  const s = seen.get(c.name) || { n: 0, t: new Set() }; seen.set(c.name, s); s.n++;
  for (const t of traitsIn(c.note)) s.t.add(t);
}
const out = {};
for (const [name, s] of [...seen].sort(([a], [b]) => (a < b ? -1 : 1))) {
  if (s.n < 2 || !s.t.size) continue;
  for (const [a, b] of [['old', 'young'], ['stout', 'thin'], ['tall', 'short'], ['shaven', 'beard'], ['longbeard', 'beard'], ['brown', 'dark'], ['dark', 'pale']]) if (s.t.has(a)) s.t.delete(b);
  out[name] = [...s.t].sort().join(' ');
}
const body = Object.entries(out).map(([k, v]) => `  ${JSON.stringify(k)}: '${v}',`).join('\n');
writeFileSync(new URL('../../games/stormlight/core/people.js', import.meta.url), `// Lasting features of recurring people, gathered from every chapter's cast notes by tests/stormlight/people.mjs.\nexport const PEOPLE = {\n${body}\n};\n`);
console.log(Object.keys(out).length, 'people');

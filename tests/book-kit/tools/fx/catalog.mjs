#!/usr/bin/env node
// Prints the effect catalogue as Markdown tables.  node tools/fx/catalog.mjs
import { CATALOG, ALIASES, WEATHER_ALIASES } from '../../runtime/fx/catalog.js';
const groups = {};
for (const c of Object.values(CATALOG)) (groups[c.group] ||= []).push(c);
let out = '';
for (const [g, list] of Object.entries(groups)) {
  out += `\n### ${g}\n\n| Name | Kind | Size m | Seconds | Params | What |\n| --- | --- | --- | --- | --- | --- |\n`;
  for (const c of list) out += `| \`${c.name}\` | ${c.kind} | ${c.size} | ${c.loop ? '∞' : c.dur} | ${c.params.join(', ')} | ${c.desc} |\n`;
}
const al = a => Object.entries(a).map(([k, v]) => `\`${k}\`→\`${v}\``).join(', ');
out += `\n### Aliases\n\n${al(ALIASES)}\n\nFor \`fx.weather\` only: ${al(WEATHER_ALIASES)}\n`;
console.log(out);

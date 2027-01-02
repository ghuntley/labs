#!/usr/bin/env node
// Exports the attire catalogue.  node tools/attire/catalog.mjs [--md | --json]
import { CATALOG } from '../../runtime/attire/catalog.js';
import { FABRICS, HAIR_COLORS } from '../../runtime/attire/fabrics.js';

const all = Object.values(CATALOG);
if (!process.argv.includes('--md')) {
  console.log(JSON.stringify({ v: 1, items: CATALOG, fabrics: FABRICS, hairColors: HAIR_COLORS }, null, 1));
  process.exit(0);
}
const any = all.some(e => e.ready);
const f = e => (any && e.ready ? `**\`${e.id}\`**` : `\`${e.id}\``) + (e.child ? 'ᶜ' : '');
const group = (list, key) => { const g = {}; for (const e of list) (g[key(e)] ||= []).push(e); return g; };
const out = [];
if (any) out.push('Bold ids are built. The others are planned for the full delivery.\n');
out.push('### Hairstyles\n', '| texture | ids (length) |', '| --- | --- |');
for (const [k, l] of Object.entries(group(all.filter(e => e.kind === 'hair'), e => e.texture))) out.push(`| ${k} | ${l.map(e => `${f(e)} (${e.length})`).join(', ')} |`);
out.push('', '### Beards and brows\n', all.filter(e => e.kind === 'beard').map(f).join(', '), '', all.filter(e => e.kind === 'brows').map(f).join(', '));
out.push('', '### Garments and accessories\n', 'ᶜ also fitted for children.\n', '| setting | slot | ids |', '| --- | --- | --- |');
for (const [k, l] of Object.entries(group(all.filter(e => e.kind === 'wear'), e => `${e.setting} | ${e.slot}`))) out.push(`| ${k} | ${l.map(f).join(', ')} |`);
out.push('', '### Outfits\n', '| id | setting | items |', '| --- | --- | --- |');
for (const e of all.filter(e => e.kind === 'outfit')) out.push(`| ${f(e)} | ${e.setting} | ${e.items.join(', ')} |`);
out.push('', '### Fabrics\n', '| id | class | roughness | sheen | metal |', '| --- | --- | --- | --- | --- |');
for (const [k, v] of Object.entries(FABRICS)) out.push(`| \`${k}\` | ${v.cls} | ${v.rough} | ${v.sheen} | ${v.metal} |`);
out.push('', '### Hair colours\n', Object.keys(HAIR_COLORS).map(k => `\`${k}\``).join(', '));
console.log(out.join('\n'));

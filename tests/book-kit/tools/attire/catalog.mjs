#!/usr/bin/env node
// Exports the attire catalogue.  node tools/attire/catalog.mjs [--md | --json | --sync]
// --sync rewrites py/attire/catalog.json, which the offline tools read.
import fs from 'node:fs';
import { CATALOG, MINOR_SWAP, MINOR_OUTFIT_SWAP } from '../../runtime/attire/catalog.js';
import { FABRICS, HAIR_COLORS, WEAVES, CLASSES } from '../../runtime/attire/fabrics.js';
import { MODEST_LIMITS } from '../../runtime/attire/recipe.js';

export const dump = () => JSON.stringify({ v: 1, items: CATALOG, fabrics: FABRICS, weaves: WEAVES, classes: CLASSES, hairColors: HAIR_COLORS,
  minorSwap: MINOR_SWAP, minorOutfitSwap: MINOR_OUTFIT_SWAP, modestLimits: MODEST_LIMITS });
if (process.argv.includes('--sync')) { fs.writeFileSync(new URL('../../py/attire/catalog.json', import.meta.url), dump() + '\n'); process.exit(0); }

const all = Object.values(CATALOG);
if (!process.argv.includes('--md')) {
  console.log(JSON.stringify(JSON.parse(dump()), null, 1));
  process.exit(0);
}
const any = all.some(e => e.ready);
const f = e => (any && e.ready ? `**\`${e.id}\`**` : `\`${e.id}\``) + (e.minor && (e.kind === 'wear' || e.kind === 'outfit') ? '†' : '');
const group = (list, key) => { const g = {}; for (const e of list) (g[key(e)] ||= []).push(e); return g; };
const out = [];
if (any) out.push('Bold ids are built. The others are planned for the full delivery.\n');
out.push('### Hairstyles\n', '| texture | ids (length) |', '| --- | --- |');
for (const [k, l] of Object.entries(group(all.filter(e => e.kind === 'hair'), e => e.texture))) out.push(`| ${k} | ${l.map(e => `${f(e)} (${e.length})`).join(', ')} |`);
out.push('', '### Beards\n', all.filter(e => e.kind === 'beard').map(f).join(', '));
out.push('', '### Garments and accessories\n', '† suitable for figures under 18.\n', '| setting | slot | ids |', '| --- | --- | --- |');
for (const [k, l] of Object.entries(group(all.filter(e => e.kind === 'wear'), e => `${e.setting} | ${e.slot}`))) out.push(`| ${k} | ${l.map(f).join(', ')} |`);
out.push('', '### Outfits\n', '| id | setting | items |', '| --- | --- | --- |');
for (const e of all.filter(e => e.kind === 'outfit')) out.push(`| ${f(e)} | ${e.setting} | ${e.items.join(', ')} |`);
out.push('', '### Fabrics\n', '| id | class | roughness | sheen | metal |', '| --- | --- | --- | --- | --- |');
for (const [k, v] of Object.entries(FABRICS)) out.push(`| \`${k}\` | ${v.cls} | ${v.rough} | ${v.sheen} | ${v.metal} |`);
out.push('', '### Hair colours\n', Object.keys(HAIR_COLORS).map(k => `\`${k}\``).join(', '));
console.log(out.join('\n'));

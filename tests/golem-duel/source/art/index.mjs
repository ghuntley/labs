// Writes game/models.blood: the list of model files and a constant for each.
import fs from 'node:fs';
const names = fs.readdirSync('assets/models').filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)).sort();
let s = '/// Written by art/index.mjs.\nnamespace game\n\n';
names.forEach((n, i) => { s += `const M_${n.toUpperCase()}: u32 = ${i}\n`; });
s += `\nfn model_files() -> Vec<str> {\n    [${names.map((n) => `"models/${n}.glb"`).join(',\n     ')}]\n}\n`;
fs.writeFileSync('game/models.blood', s);

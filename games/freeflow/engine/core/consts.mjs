// Regenerates engine/js/consts.js from src/defs.rs.
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('./src/defs.rs', import.meta.url), 'utf8');
const names = { ctrl: 'CTRL', st: 'ST', btn: 'BTN', kind: 'KIND', flag: 'FLAG', slot: 'SLOT', role: 'ROLE', stage: 'STAGE', until: 'UNTIL', sflag: 'SFLAG', ev: 'EV', release: 'RELEASE', domain: 'DOMAIN', versus: 'VERSUS' };
const camel = s => s.toLowerCase().replace(/_([a-z])/g, (_, c) => c.toUpperCase());
let out = '// Generated from engine/core/src/defs.rs by engine/core/build.sh. Do not edit.\n';
for (const [, mod, body] of src.matchAll(/pub mod (\w+) \{([\s\S]*?)\n\}/g)) {
  const items = [...body.matchAll(/pub const (\w+): \w+ = (\d+);/g)].filter(m => m[1] !== 'COUNT');
  out += `export const ${names[mod]} = Object.freeze({ ${items.map(m => `${camel(m[1])}: ${m[2]}`).join(', ')} });\n`;
}
writeFileSync(new URL('../js/consts.js', import.meta.url), out);

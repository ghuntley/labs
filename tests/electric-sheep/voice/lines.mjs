// node tests/electric-sheep/voice/lines.mjs out.json   — every line that needs a recording.
import fs from 'node:fs';
import { gather, wedgeLines } from '../walk.mjs';
const lines = await gather(60, wedgeLines());
fs.writeFileSync(process.argv[2] || 'lines.json', JSON.stringify(lines));
console.log(lines.length, 'lines,', lines.reduce((a, l) => a + l.text.split(/\s+/).length, 0), 'words');

// Compiles script.txt into games/azad/js/script.js. With --json prints the directed lines for the recorder.
import fs from 'node:fs';
const here = new URL('.', import.meta.url);
const src = fs.readFileSync(new URL('script.txt', here), 'utf8');
const out = {}, lines = [];
// How each mood is carried by the body: g glad, h heated, s sorrowful, c cold, q startled, t thoughtful.
const BODY = {};
for (const [k, list] of Object.entries({ g: 'joke tease smug gloat warm fond content relief joy excite eager lively proud', h: 'taunt command shout urgent annoy indig angry fury', s: 'sad wistful weary guilt plead worry shy', c: 'cold menace sneer bitter disgust scheme firm', q: 'surprise shock fear panic nervous', t: 'muse curious confuse awe realize mystery' })) for (const m of list.split(' ')) BODY[m] = k;
let ch = '', sc = '', n = 0;
for (const raw of src.split('\n')) {
  const l = raw.trim();
  if (!l || (l.startsWith('#') && !ch)) continue;
  if (l.startsWith('@ ')) { ch = l.slice(2); out[ch] = {}; continue; }
  if (l.startsWith('# ')) { sc = l.slice(2); n = 0; out[ch][sc] = []; continue; }
  const [head, dir, text] = l.split(' | ');
  if (!text) throw new Error('bad line: ' + l);
  const [who, mood] = head.split(' ');
  const id = `${ch}.${sc}.${n++}`;
  const shown = text.replace(/\[[^\]]*\]\s*|\{[a-z ]+\}\s*/g, '').trim();
  out[ch][sc].push([who, shown, BODY[mood] || '']);
  lines.push({ id, ch, who, mood, dir, text, shown });
}
if (process.argv.includes('--json')) console.log(JSON.stringify(lines));
else {
  const body = Object.entries(out).map(([c, s]) => `  ${c}: {\n${Object.entries(s).map(([k, v]) => `    ${k}: ${JSON.stringify(v)},`).join('\n')}\n  },`).join('\n');
  fs.writeFileSync(new URL('../../../games/azad/js/script.js', here), `// Generated from tests/azad/story/script.txt. chapter -> scene -> [[speaker, text, bearing]]\nexport const SCRIPT = {\n${body}\n};\n`);
  console.log(lines.length, 'lines');
}

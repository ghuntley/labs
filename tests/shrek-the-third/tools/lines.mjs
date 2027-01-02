// Export dialogue for voicing. node tools/lines.mjs <owner|chapter|all|barks> [--out dir] [--check]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { CHAPTERS, OWNERS } from '../../../games/shrek-the-third/core/chapters.js';
import { CAST, VOICES, EMOTIONS, speakerName } from '../../../games/shrek-the-third/core/vocab.js';
import '../../../games/shrek-the-third/core/known.js';
import { args, GAME, STORE } from './lib.mjs';

export function packs() {
  const out = [];
  for (const [owner, dir] of [...OWNERS.map(o => [o, `story/${o}/lines`]), ['play', 'play/lines']]) {
    if (!existsSync(join(GAME, dir))) continue;
    for (const f of readdirSync(join(GAME, dir)).filter(f => f.endsWith('.js')).sort()) out.push({ owner, id: f.slice(0, -3), file: join(GAME, dir, f) });
  }
  return out;
}
export const readPack = async p => (await import(pathToFileURL(p.file).href)).default;
export function problems(lines) {
  const bad = [];
  for (const [id, l] of Object.entries(lines)) {
    const e = m => bad.push(`${id}: ${m}`);
    if (!/^[\w-]+(\.[\w-]+)+$/.test(id)) e('id should look like group.n');
    if (!CAST[l.who] && !VOICES[l.who]) e(`unknown speaker ${l.who}`);
    if (!l.text || typeof l.text !== 'string') { e('no text'); continue; }
    if (l.text.length > 240) e(`too long (${l.text.length} chars, max 240)`);
    if (!EMOTIONS.includes(l.emo)) e(`unknown emo ${l.emo}`);
    if (!(l.int >= 0 && l.int <= 1)) e('int must be 0..1');
    if (!l.dir || l.dir.length < 8 && l.dir !== 'placeholder') e('needs a performance direction in dir');
    if (/[<>{}[\]_*#]/.test(l.text)) e('markup in text');
  }
  return bad;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = args(), want = a._[0] || 'all', out = a.out || join(STORE, 'lines'); let bad = 0, total = 0;
  if (!a.check) mkdirSync(out, { recursive: true });
  for (const p of packs()) {
    if (want !== 'all' && want !== p.owner && want !== p.id) continue;
    const L = await readPack(p), errs = problems(L), ids = Object.keys(L);
    if (ids.some(i => L[i].dir === 'placeholder')) { console.log(`skip ${p.id} (placeholder)`); continue; }
    for (const e of errs) console.log(`  ${p.id} ${e}`); bad += errs.length;
    const lines = ids.map(id => { const l = L[id]; return { id, ...l, name: l.name || speakerName(l.who), hash: createHash('sha1').update([l.voice || l.who, l.say || l.text, l.emo, l.int, l.dir].join('|')).digest('hex').slice(0, 10) }; });
    const sec = Math.round(lines.reduce((s, l) => s + l.text.length / 15 + 0.3, 0)); total += sec;
    console.log(`${p.id}: ${lines.length} lines, ~${sec}s`);
    if (!a.check && !errs.length) { const f = join(out, p.id + '.json'), body = JSON.stringify({ chapter: p.id, owner: p.owner, title: CHAPTERS.find(c => c.id === p.id)?.title || p.id, seconds: sec, lines }, null, 1); if (!existsSync(f) || readFileSync(f, 'utf8') !== body) writeFileSync(f, body); }
  }
  console.log(`total ~${Math.round(total / 60)} min`); process.exit(bad ? 1 : 0);
}

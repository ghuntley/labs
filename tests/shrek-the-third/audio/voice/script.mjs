// Turns exported dialogue into recording jobs' input.
// node script.mjs [dir with <chapter>.json ...] > script.json      (default: the lines in the repo)
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { packs, readPack } from '../../tools/lines.mjs';

const CAST = JSON.parse(readFileSync(new URL('./cast.json', import.meta.url), 'utf8'));
// game emotion -> [director emotion, modifiers, intensity shift]
export const EMO = {
  neutral: ['calm', [], -1], calm: ['calm'], warm: ['warm'], tender: ['tender'], happy: ['joy'], excited: ['excite'], amused: ['joke'], joking: ['joke'],
  silly: ['silly'], smug: ['smug'], sly: ['sly'], proud: ['proud'], theatrical: ['grand'], bored: ['bored'], annoyed: ['annoy'], sarcastic: ['wry'], menacing: ['menace'],
  angry: ['anger'], furious: ['anger', [], 1], afraid: ['fear'], panicked: ['panic'], nervous: ['nervous'], awkward: ['awkward'], embarrassed: ['awkward', [], 0, 'embarrassed'],
  sad: ['sad'], heartbroken: ['grief'], crying: ['cry'], desperate: ['plead', [], 1], awed: ['awe'], surprised: ['surprise'], confused: ['confuse'], determined: ['resolve'],
  commanding: ['command'], urgent: ['urgent'], weary: ['weary'], pained: ['pain'], disgusted: ['disgust'], whisper: ['calm', ['whisper']], shouting: ['urgent', ['shout']],
  triumphant: ['triumph'], pleading: ['plead'], dreamy: ['dreamy'], singing: ['sing'],
};
const CUE = [[/\bwhisper/i, 'whisper'], [/\b(shout|yell|scream|bellow|holler|roar)/i, 'shout'], [/\b(slow(ly)?|drawn[- ]out|unhurried|dragging)\b/i, 'slow'], [/\b(fast|quick(ly)?|rapid|rapid-fire|rushed|hurried|breathless rush|rattl)/i, 'fast'],
  [/\b(breathless|panting|out of breath|winded)\b/i, 'breath'], [/\bsigh(s|ing)?\b/i, 'sigh'], [/\b(laugh(s|ing)?|chuckl\w*|giggl\w*|cackl\w*)\b/i, 'laugh'], [/\bgasp/i, 'gasp'], [/\b(softly|quietly|hushed|gently)\b/i, 'soft']];

export function voiceOf(l) {
  const v = (l.voice || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (CAST[v]) return v;
  if (l.who === 'chorus' && /frog/i.test(l.name || '')) return 'frogchoir';
  let w = CAST[l.who] ? l.who : 'man';
  const tag = `${l.name || ''} ${l.actor || ''} ${v}`.toLowerCase();
  if (w === 'student') w = /girl|cheer|she\b/.test(tag) ? 'girl' : 'boy';
  if (w === 'actor' && /actress|princess|maiden|woman/.test(tag)) w = 'woman';
  if (w === 'tree' && /steve|2|two/.test(tag)) return 'tree2';
  if (w === 'pig' && /dieter|2|two/.test(tag)) return 'pig2';
  if (w === 'pig' && /heimie|3|three/.test(tag)) return 'pig3';
  if (w === 'knight' || w === 'townsman' || w === 'townswoman' || w === 'villain') w = CAST[w].from;
  if (v || (['man', 'woman', 'guard', 'pirate', 'witch', 'boy', 'girl', 'pig'].includes(w) && /\d/.test(l.actor || ''))) {
    const h = createHash('sha1').update(v || l.actor).digest()[0];
    if (CAST[w + '2'] && (v ? true : h % 2)) return w + '2';
  }
  return w;
}
function clean(note) {
  let n = String(note || '').replace(/[\[\]<>{}]/g, ' ').replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
  n = n.replace(/\.$/, ''); if (n.length > 150) n = n.slice(0, 150).replace(/[,;.]?\s+\S*$/, '');
  return /^[A-Z][a-z]/.test(n) && !/^(I|Shrek|Donkey|Fiona|Artie|Puss|Merlin|Charming)\b/.test(n) ? n[0].toLowerCase() + n.slice(1) : n;
}
export function direct(l) {
  const [emo, m0 = [], dk = 0, extra] = EMO[l.emo] || EMO.neutral, i = l.int ?? 0.6;
  let k = Math.max(1, Math.min(3, (i < 0.4 ? 1 : i < 0.8 ? 2 : 3) + dk));
  const d = l.dir || '', mods = new Set(m0);
  for (const [re, m] of CUE) if (re.test(d) && !new RegExp(`(no|not|without|never|n't|holding back|suppress\\w*|stifl\\w*)\\W+(\\w+\\W+)?${re.source}`, 'i').test(d)) mods.add(m);
  if (mods.has('whisper')) { mods.delete('shout'); mods.delete('soft'); }
  if (mods.has('fast') && mods.has('slow')) { mods.delete('fast'); mods.delete('slow'); }
  if (emo === 'sing') mods.clear();
  if (l.emo === 'whisper' && /urgent|alarm|warn|panic|hurr|danger|tense|scared|afraid|fear/i.test(d)) return direct({ ...l, emo: 'nervous', dir: 'whispering, ' + d });
  if (/^\W*(ha|haha|heh|hah)\b/i.test(l.text)) mods.delete('laugh');
  // Only lead with a sound when the note puts it first or the feeling invites it.
  for (const m of ['laugh', 'sigh', 'gasp']) if (mods.has(m) && !new RegExp(`^\\W*(\\w+\\W+){0,3}(${m === 'laugh' ? 'laugh|chuckl|giggl|cackl' : m})`, 'i').test(d)) mods.delete(m);
  let emph; const q = /(?:stress\w*|punch\w*|emphasi\w*|hitt?\w*|lean\w* on|land\w* on|on)\s+(?:on\s+)?(?:the word\s+)?["“'‘]([\w' -]{2,24})["”'’]/i.exec(d);
  if (q) { const hit = new RegExp(`\\b${q[1].replace(/[^\w' -]/g, '')}\\b`, 'i').exec(l.say || l.text); if (hit) emph = hit[0]; }
  let note = clean(d); if (extra && !note.includes(extra)) note = `${extra}, ${note}`;
  const who = voiceOf(l), manner = (CAST[who].manner ?? CAST[CAST[who].from]?.manner) || '';
  return { who, emo, k, mods: [...mods], text: l.say || l.text, orig: l.text, note, manner, ...(emph ? { emph } : {}), ...(l.key ? { key: 1 } : {}) };
}
export function entry(ch, id, l) {
  const p = direct(l), g = CAST[p.who].group;
  const parts = g ? g.slice(0, 3).map((who, n) => ({ ...p, who, manner: '', mix: n })) : [p];
  const h = createHash('sha1').update(JSON.stringify([parts.map(x => [x.who, x.text, x.emo, x.k, x.mods, x.note, x.emph])])).digest('hex').slice(0, 8);
  return { ch, scene: id.split('.')[0], line: id, id: `${ch}__${id}__${h}`, who: p.who, text: l.text, filter: l.filter || '', kind: ch === 'barks' ? 'bark' : 't', parts };
}
export async function script(dirs = []) {
  const out = [], seen = new Set();
  for (const d of dirs) if (existsSync(d)) for (const f of readdirSync(d).filter(f => f.endsWith('.json')).sort()) {
    const P = JSON.parse(readFileSync(join(d, f), 'utf8')); seen.add(P.chapter);
    for (const l of P.lines) out.push(entry(P.chapter, l.id, l));
  }
  for (const p of packs()) { if (seen.has(p.id)) continue; for (const [id, l] of Object.entries(await readPack(p))) if (l.dir !== 'placeholder') out.push(entry(p.id, id, l)); }
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(await script(process.argv.slice(2))).replace(/\},\{"ch"/g, '},\n{"ch"'));

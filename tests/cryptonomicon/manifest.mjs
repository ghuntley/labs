// Writes two references for anyone reworking the cast or the faces:
//   lines.jsonl  every voiced line and where its clip lies in assets/voice
//   cast.json    each speaking character's age, build, appearance, hair and costumes
// node tests/cryptonomicon/manifest.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CHAPTERS, POV } from '../../games/cryptonomicon/core/story.js';
import { packCues, speaker } from '../../games/cryptonomicon/core/voice.js';
import { lookFor, heroLook } from '../../games/cryptonomicon/core/cast.js';
import { parseVoicePack } from '../../games/cryptonomicon/js/voice.js';

const here = f => new URL(f, import.meta.url), game = f => new URL('../../games/cryptonomicon/' + f, import.meta.url);
const hex = c => (c == null ? null : '#' + c.toString(16).padStart(6, '0'));

export function lines() {
  const notes = new Map();
  for (const f of readdirSync(here('story/script/')).filter(f => f.endsWith('.txt'))) for (const l of readFileSync(here('story/script/' + f), 'utf8').split('\n')) {
    let a = l.trim().split('|'); if (f === 'barks.txt') a = [a[0], ...a.slice(2)]; if (a.length === 4) notes.set(a[2], a[3]);
  }
  const out = [];
  for (const key of [...CHAPTERS.map(c => c.id), 'barks']) {
    const file = `assets/voice/${key}.bin`, b = readFileSync(game(file)), p = parseVoicePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    for (const c of packCues(key)) {
      const e = p.index[c.id]; if (!e) continue;
      out.push({ id: `${key}:${c.id}`, file, byteOffset: p.off + e[0], byteLength: e[1], duration: e[2], text: c.text, speaker: speaker(c.who), voice: c.who, kind: c.kind, mood: c.mood, direction: notes.get(c.text) || c.mood, ...(c.via ? { via: c.via } : {}) });
    }
  }
  return out;
}

const NOTES = {
  shaftoe: ['Broad-shouldered, hard and wiry Marine from Wisconsin', 'short light-brown crop'], lawrence: ['Tall, gangling, absent-looking mathematician', 'short fair hair'],
  randy: ['Heavyset programmer', 'dark hair and a full beard'], avi: ['Tall, lean, intense founder', 'short dark hair, trimmed beard'], root: ['Ageless, composed priest', 'red hair going grey, short beard'],
  oldroot: ['The same man, older and greyer', 'white hair and beard'], goto: ['Sturdy, earnest Japanese engineer', 'short black hair'], oldgoto: ['Frail, dignified elder', 'white hair'],
  amy: ['Athletic, sun-browned salvage diver', 'brown hair tied back'], doug: ['Big, weathered former SEAL', 'greying hair and stubble'], alan: ['Lean English mathematician', 'dark, untidy hair'],
  rudy: ['Tall, elegant German aristocrat', 'neat light-brown hair'], bischoff: ['Dashing, sardonic U-boat captain', 'under a naval cap'], comstock: ['Heavy, blustering Army officer', 'thinning hair'],
  macarthur: ['Tall, commanding general', 'dark hair under a peaked cap'], glory: ['Young Filipina nursing student', 'long black hair'], mary: ['Small, freckled Qwghlmian', 'red hair'],
  cantrell: ['Lean, bearded cryptographer', 'brown hair and beard'], tom: ['Big, quiet engineer', 'receding hair'], eb: ['Tall German mathematician', 'light-brown hair'],
  beryl: ['Brisk finance chief', 'short brown hair'], kepler: ['Wealthy, watchful investor', 'grey hair'], chester: ['Heavy, cheerful engineer', 'dark hair'], loeb: ['Thin, intense lawyer', 'longish brown hair'],
  julieta: ['Young Finnish-Estonian woman', 'short blonde hair'], otto: ['Thickset, gruff smuggler', 'bald'], chattan: ['Upright British officer', 'short hair'], wing: ['Strong Chinese prisoner and ally', 'short black hair'],
  noda: ['Stern Japanese captain', 'short black hair'],
};

export function cast() {
  const seen = new Map(), count = {};
  const add = (name, ch, l) => {
    if (!seen.has(name)) seen.set(name, []);
    const list = seen.get(name), c = { body: l.body, head: l.head, top: hex(l.top), bottom: hex(l.bot), hat: l.hat || null, hair: hex(l.hair), height: +(l.h || 1).toFixed(2), width: l.w || 1 };
    const k = JSON.stringify(c), hit = list.find(x => x.k === k);
    if (hit) { if (!hit.chapters.includes(ch.id)) hit.chapters.push(ch.id); } else list.push({ k, era: ch.era, ...c, chapters: [ch.id] });
  };
  for (const ch of CHAPTERS) {
    add(POV[ch.pov].name, ch, heroLook(ch.pov, ch.id));
    for (const s of ch.scenes) for (const n of s.cast) add(n, ch, lookFor(n, ch.era, ch.id));
    for (const c of packCues(ch.id)) count[c.who] = (count[c.who] || 0) + 1;
  }
  return readFileSync(here('voice/cast.txt'), 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('|')).filter(a => a[0] !== 'narr').map(([id, name, sa, design, manner]) => {
    const age = +sa.slice(1), all = seen.get(name) || [], elder = id.startsWith('old'), two = id === 'root' || id === 'goto';
    const costumes = all.filter(c => (elder ? c.era === 90 : two ? c.era === 40 : true)).map(({ k, era, ...c }) => c), c0 = costumes[0] || {};
    const [look, hair] = NOTES[id] || [design.startsWith('=') ? '' : design.split('.')[0], c0.hair ? `dyed ${c0.hair}` : 'as modelled'];
    return { id, name, sex: sa[0] === 'f' ? 'female' : 'male', age, build: c0.width > 1.07 ? 'heavy' : c0.width < 0.97 ? 'slight' : 'average', appearance: look, hair, manner, lines: count[id] || 0, costumes };
  }).sort((a, b) => b.lines - a.lines);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const L = lines(), C = cast();
  writeFileSync(here('lines.jsonl'), L.map(l => JSON.stringify(l)).join('\n') + '\n');
  writeFileSync(here('cast.json'), JSON.stringify(C, null, 1) + '\n');
  console.log(L.length, 'lines,', C.length, 'characters');
}

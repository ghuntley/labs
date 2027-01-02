// Turns exported dialogue into directed parts for the voice studio.
//   node script.mjs [dir with <chapter>.json] > script.json      (no dir: read the game itself)
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { CHAPTERS } from '../../../../games/the-hangover/js/core/chapters.js';

const CAST = JSON.parse(readFileSync(new URL('./cast.json', import.meta.url)));
const FIX = existsSync(new URL('./fixes.json', import.meta.url)) ? JSON.parse(readFileSync(new URL('./fixes.json', import.meta.url))) : {};

// mood -> [emotion, modifiers]
export const MOOD = {
  neutral: ['plain'], calm: ['calm'], warm: ['warm'], tender: ['tender'], amused: ['joke'], joking: ['joke'], deadpan: ['deadpan'], smug: ['smug'],
  sarcastic: ['sarcasm'], sheepish: ['sheepish'], awkward: ['awkward'], earnest: ['earnest'], excited: ['excite'], giddy: ['giddy'], proud: ['proud'],
  triumphant: ['triumph'], confused: ['confuse'], surprised: ['surprise'], awed: ['awe'], annoyed: ['annoy'], exasperated: ['annoy'], angry: ['anger'],
  furious: ['anger'], scared: ['fear'], panicked: ['panic'], anxious: ['nervous'], desperate: ['plead'], pleading: ['plead'], sad: ['sad'], weary: ['weary'],
  pained: ['pain'], disgusted: ['disgust'], suspicious: ['suspect'], menacing: ['menace'], cold: ['cold'], determined: ['resolve'], urgent: ['urgent'],
  whispering: ['tense', 'whisper'], shouting: ['anger', 'shout'], singing: ['sing'], drunk: ['drunk'],
};
const MODS = [['whisper', /whisper/i], ['soft', /\b(softly|soft voice|quiet|hush|murmur|under (his|her|their) breath|mutter)/i], ['shout', /\b(shout|yell|scream|bellow|holler)/i],
  ['loud', /\b(loud|booming|calling out)/i], ['slow', /\b(slow|drawn out|drawl|unhurried)/i], ['fast', /\b(fast|rapid|rushed|rushing|hurried|quickly|rambl|babbl)/i],
  ['breath', /\b(breathless|out of breath|panting|winded)/i], ['sigh', /\bsigh/i], ['laugh', /\b(laugh|chuckl|giggl|cackl)/i], ['gasp', /\bgasp/i]];
const POOL = { man: ['m1', 'm2', 'm3', 'm4'], woman: ['f1', 'f2', 'f3'], kid: ['kid1'], teen: ['teen1', 'teen2'] };
const h = s => createHash('sha1').update(s).digest();

export function voiceOf(ch, l) {
  if (l.voice && CAST[l.voice]) return l.voice;
  if (CAST[l.who]) return l.who;
  const pool = POOL[l.who] || POOL.man;
  return pool[h(`${ch}/${l.actor || l.name || l.who}`)[0] % pool.length];
}

export function part(ch, l) {
  const fix = FIX[`${ch}/${l.id}`] || {};
  l = { ...l, ...fix };
  let [emo, ...mods] = MOOD[l.mood] || ['plain'];
  let k = l.power || 2, note = String(l.dir || '').replace(/[\[\]()<>"]/g, '').trim();
  if (l.mood === 'furious') k = 3;
  if (l.mood === 'amused' && k === 1) emo = 'wry';
  if (l.mood === 'exasperated' && !/exasperat/i.test(note)) note = note ? `exasperated, ${note}` : 'exasperated';
  if (l.mood === 'desperate' && !/desperat/i.test(note)) note = note ? `desperate, ${note}` : 'desperate';
  if (l.mood === 'shouting') {
    const all = note + ' ' + l.text;
    emo = /excit|cheer|celebrat|glee|joy|thrill|whoop|elat|happy|here we come|woo|let's go|paging/i.test(all) ? 'excite'
      : /panic|scar|terrif|afraid|horrif|freak|crack|splutter|alarm/i.test(all) ? 'panic'
      : /urgen|warn|hang on|floor|look out|watch out|mind the|hurry|run|go!/i.test(all) ? 'urgent'
      : /angr|furi|rage|mad|outrag/i.test(note) ? 'anger' : 'command';
  }
  if (l.mood === 'whispering') emo = /fret|nerv|worr|anx/i.test(note) ? 'nervous' : /confiden|secret|conspir|sly|aside|leaning/i.test(note) ? 'sly' : /grave|solemn/i.test(note) ? 'solemn' : 'tense';
  // Staging notes say nothing about the voice.
  note = note.split(/,\s*/).filter(n => n && !/^(from |out the |reaching|holding|patting|not looking|looking|pointing|turning to|turning$|walking|grabbing|handing|opening|sitting|standing|leaning|storming|rubbing|checking|glancing|nodding|shrugging|beckoning|snapping|flooring|calling up|admiring|guarding|to \w+$)/i.test(n)).join(', ');
  for (const [m, re] of MODS) if (re.test(note) && !mods.includes(m)) mods.push(m);
  if (mods.includes('shout') || mods.includes('whisper')) mods = mods.filter(m => m !== 'loud' && m !== 'soft');
  if (emo === 'sing') {
    mods = mods.filter(m => m === 'soft' || m === 'loud' || m === 'slow');
    const how = { chant: 'chanting rhythmically', ballad: 'singing a rock ballad', lullaby: 'singing a slow piano ballad' }[l.song] || 'singing melodically';
    note = note ? `${how}, ${note}` : how;
  }
  if (note.length > 70) note = note.slice(0, 70).replace(/[,; ]+\S*$/, '');
  return { who: voiceOf(ch, l), emo: fix.emo || emo, k, mods: fix.mods || mods.slice(0, 2), note: fix.note || note, text: l.text, ...(emo === 'sing' && l.song ? { song: l.song } : {}) };
}

export function build(chapters) {
  const out = [], seen = new Map();
  for (const { chapter, lines } of chapters) for (const l of lines) {
    const p = part(chapter, l);
    // The id follows the content, so an edited line is recorded afresh and an unchanged one is reused,
    // even when the same words come back in a later chapter.
    const key = h(JSON.stringify([CAST[p.who].from || p.who, p.emo, p.k, p.mods, p.note, p.text])).toString('hex').slice(0, 10);
    if (!seen.has(key)) seen.set(key, `${chapter}.${key}`);
    out.push({ ch: chapter, line: l.id, id: seen.get(key), who: l.who, text: l.text, parts: [p] });
  }
  return out;
}

export async function fromGame() {
  const { loadChapter } = await import('../../../../games/the-hangover/js/core/registry.js');
  const out = [];
  for (const c of CHAPTERS) out.push({ chapter: c.id, lines: Object.entries((await loadChapter(c.id)).lines || {}).map(([id, l]) => ({ id, ...l })) });
  return out;
}
export const fromDir = dir => CHAPTERS.filter(c => existsSync(`${dir}/${c.id}.json`)).map(c => JSON.parse(readFileSync(`${dir}/${c.id}.json`, 'utf8')));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = build(process.argv[2] ? fromDir(process.argv[2]) : await fromGame());
  console.log('[\n' + s.map(l => JSON.stringify(l)).join(',\n') + '\n]');
}

// Every recorded line as JSON lines for the lip sync tools.
//   node tests/snow-crash/v2/voice.mjs [--out dir] [--extract dir] [--face file]
// Each assets/voice/NN.bin is constant-bitrate MP3 (40 kbit/s, no headers) laid end
// to end, so a clip's start in seconds is its byte offset / 5000. `file` is relative
// to the repository root. --extract also writes one MP3 per line outside the repo.
// --face writes the same lines in the face tools' own terms: byte ranges (there
// `offset` counts from the start of the clip), one part per change of mood, and
// free alignment for chanted syllables.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { HERE, REPO, OUT, game, args, write, r3 } from './common.mjs';

const BYTES_PER_S = 5000;

// The recording script's mood families -> face expressions and strength.
const FACE = {
  flat: ['neutral', 0.2], rage: ['rage', 0.9], shout: ['urgent', 0.9], fear: ['afraid', 0.8], anger: ['angry', 0.7], joy: ['joy', 0.7],
  show: ['joy', 0.8], shock: ['surprised', 0.7], urgent: ['urgent', 0.7], sad: ['sad', 0.7], weary: ['tired', 0.6], pain: ['pain', 0.7],
  hush: ['tense', 0.4], tender: ['tender', 0.6], dream: ['tender', 0.5], wistful: ['sad', 0.35], menace: ['cold', 0.8], dread: ['dread', 0.5],
  grave: ['solemn', 0.7], worry: ['worried', 0.6], annoy: ['angry', 0.4], scorn: ['contempt', 0.6], mock: ['smug', 0.7], joke: ['amused', 0.7],
  wry: ['wry', 0.6], deadpan: ['deadpan', 0.6], cocky: ['smug', 0.6], drama: ['determined', 0.6], awe: ['awe', 0.7], command: ['stern', 0.6],
  warm: ['warm', 0.6], admire: ['warm', 0.7], curious: ['curious', 0.6], realize: ['surprised', 0.5], sheepish: ['shy', 0.5],
  casual: ['warm', 0.3], brisk: ['focus', 0.4], think: ['thinking', 0.5], tell: ['neutral', 0.5],
};
const DELIVERY = { rage: ['shout'], shout: ['shout'], hush: ['whisper'], tender: ['soft'], dream: ['soft'], pain: ['strained'] };

const PY = `
import json, sys
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])
import build, speak, moods
def turns(l):
    t = moods.sentences(l['text'])
    cue = sorted(moods.cues(l['d'], len(t)).items())
    return [[a, w, f] for a, w, f in l['d']['parts']], [[' '.join(t[k:(cue[i + 1][0] if i + 1 < len(cue) else len(t))]), w, f] for i, (k, (w, f)) in enumerate(cue)]
out = {'lines': [dict(id=l['id'], role=l['role'], fam=l['fam'], dir=l['dir'], sound=l['d']['sound'], stress=l['d']['stress'],
                      turns=turns(l)[0], split=turns(l)[1], chant=l.get('check') is False, say=l['say'], text=l['text']) for l in build.script()],
       'cast': {k: dict(sex=g, age=a, voice=d, manner=m, calm=k in build.CALM) for k, (g, a, d, t, m) in build.CAST.items()},
       'words': speak.WORDS, 'phrases': speak.PHRASES}
json.dump(out, sys.stdout)
`;
let cached;
// The directed recording script from tests/snow-crash/voice.
export const script = () => cached ||= JSON.parse(execFileSync('python3', ['-B', '-c', PY, path.join(HERE, '../voice')], { encoding: 'utf8', maxBuffer: 64e6 }));

export async function voiceLines() {
  const { CHAPTERS } = await game('story/chapters.js'), { chapterClips } = await game('core/voice.js');
  const S = new Map(script().lines.map(l => [l.id, l])), out = [];
  for (const c of CHAPTERS) {
    const C = chapterClips(c.n), nn = String(c.n).padStart(2, '0');
    c.beats.forEach((b, bi) => b.lines.forEach(([page, who, text], i) => {
      const id = `${c.n}.${bi}.${i}`, k = C?.beats[bi]?.[i]; if (!k) return;
      const s = S.get(id); if (!s || s.text !== text) throw new Error('recording script out of step at ' + id);
      // the family leads, so voice-config.json's mood table always finds a match
      const direction = [s.fam, s.dir, s.sound && `[${s.sound}]`, s.stress.length && `stress on ${s.stress.join(', ')}`].filter(Boolean).join('; ');
      const o = { id, file: `games/snow-crash/assets/voice/${nn}.bin`, offset: r3(k.at / BYTES_PER_S), duration: k.dur, text, speaker: s.role,
        direction, group: nn, family: s.fam, scene: `${c.n}.${bi}`, set: b.set, mode: b.mode, page, at: k.at, len: k.len };
      if (who[0] === '~') o.card = who.slice(1); else if (who !== s.role) o.label = who;
      if (s.say !== text) o.spoken = s.say;
      const d = [...(DELIVERY[s.fam] || [])];
      if (s.sound && /laugh|chuckl/.test(s.sound)) d.push('laugh');
      if (d.length) o.delivery = d;
      const look = (fam, dir) => (/trance/.test(dir) ? ['trance', 0.7] : FACE[fam]);
      if (s.chant) {
        o.chant = true;
        // A chant after a few plain words keeps its alignment, so those words still land.
        if (/^[a-z]/.test(text)) { o.align = 'free'; [o.mood, o.k] = look(s.fam, s.dir); }
      }
      if (s.turns.length > 1) o.turns = s.split.map(([text, dir, fam]) => { const [mood, k] = look(fam, dir); return { text, direction: dir, mood, k }; });
      // Sentences split only before capitals, so a chant sticks to the sentence ahead of it.
      const tail = s.chant && o.turns?.length > 1 && o.turns.at(-1), m = tail && /(?<=[.!?] )(?:[a-z]{1,4} ){5,}/.exec(tail.text);
      if (m) { o.turns.at(-2).text += ' ' + tail.text.slice(0, m.index).trim(); tail.text = tail.text.slice(m.index); }
      out.push(o);
    }));
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { opt } = args(), dir = opt.out || OUT, L = await voiceLines(), S = script();
  write(path.join(dir, 'voice.jsonl'), L.map(l => JSON.stringify(l)).join('\n') + '\n');
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  write(path.join(dir, 'voice-config.json'), {
    moods: Object.fromEntries(Object.entries(FACE).map(([f, [expr, k]]) => [f, { expr, k, ...(DELIVERY[f] ? { delivery: DELIVERY[f] } : {}) }])),
    lexicon: { ...S.words, YT: 'why tee' },
    replace: [...S.phrases.map(([a, b]) => [esc(a), b]), ["Y\\.T\\.'s", "YT's"], ['Y\\.T\\.', 'YT']],
    speakers: Object.fromEntries(Object.entries(S.cast).filter(([, c]) => c.calm).map(([n]) => [n, { gain: 0.8 }])),
  });
  if (opt.face) write(opt.face, L.map(({ at, len, turns, ...l }) => JSON.stringify({ ...l, offset: 0, byteOffset: at, byteLength: len, ...(turns?.length > 1 ? { parts: turns } : {}) })).join('\n') + '\n');
  if (opt.extract) {
    fs.mkdirSync(opt.extract, { recursive: true });
    const packs = {};
    for (const l of L) fs.writeFileSync(path.join(opt.extract, `${l.id}.mp3`), (packs[l.file] ||= fs.readFileSync(path.join(REPO, l.file))).subarray(l.at, l.at + l.len));
  }
  console.log(`${L.length} lines, ${(L.reduce((a, l) => a + l.duration, 0) / 60).toFixed(1)} min, ${new Set(L.map(l => l.speaker)).size} speakers`);
}

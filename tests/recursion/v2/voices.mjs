// Every voiced line, as JSON lines for the kit's lip sync builder.
//   node tests/recursion/v2/voices.mjs [--out dir] [--split <dir outside the repo>]
//
// Each clip is a self-contained MP3 stored inside its chapter's pack:
//   file + byteOffset + byteLength locate it; offset and duration are seconds within that clip.
// Also writes face-config.json (mood mapping and pronunciations) for `face.build --config`.
// --split writes one .mp3 per line into a scratch directory.
import fs from 'node:fs';
import path from 'node:path';
import { compileAll, compileSide, MOODS, SPEAKERS } from '../story/compile.mjs';
import { walk } from '../../../games/recursion/core/game.js';
import { CAST } from '../../../games/recursion/core/cast.js';
import { REPO, GAME, voiceIndex, write, isMain, arg, rel } from './lib.mjs';

// The game's 35 moods on the kit's expressions: [expression, intensity].
export const MOOD_MAP = {
  warm: ['warm', 0.6], tender: ['tender', 0.65], joy: ['joy', 0.75], joke: ['amused', 0.65], tease: ['wry', 0.7], wonder: ['awe', 0.65],
  curious: ['curious', 0.6], think: ['thinking', 0.5], firm: ['determined', 0.6], brave: ['determined', 0.7], urgent: ['urgent', 0.7],
  fear: ['afraid', 0.7], dread: ['dread', 0.7], sad: ['sad', 0.65], grief: ['grief', 0.75], angry: ['angry', 0.7], cross: ['stern', 0.7],
  scorn: ['contempt', 0.7], surprise: ['surprised', 0.7], solemn: ['solemn', 0.65], eerie: ['dread', 0.5], cold: ['cold', 0.7],
  sly: ['sly', 0.6], weary: ['tired', 0.65], hope: ['relieved', 0.7], whisper: { expr: 'tense', k: 0.45, delivery: ['whisper'] },
  grand: ['proud', 0.8], plead: ['pleading', 0.75], proud: ['proud', 0.65], shy: ['shy', 0.6], confused: ['confused', 0.65],
  dry: ['wry', 0.5], tense: ['tense', 0.6], calm: ['neutral', 0.5], noir: ['solemn', 0.5],
};
const REPLACE = [['\\bMr\\.', 'Mister'], ['\\bDr\\.', 'Doctor'], ['\\bFMS\\b', 'F M S'], ['\\bNYPD\\b', 'N Y P D'], ['\\bMEG\\b', 'M E G'], ['\\bH\\. M\\.', 'H M'], ['\\bDARPA\\b', 'Darpa']];
const LEXICON = { 'Jee-woon': 'jee woon', Chercover: 'cher ko ver', Behrman: 'bear mun', Fawkes: 'fawks', NoHo: 'no ho', Spiti: 'spee tee', saguaros: 'suh wah rose', saguaro: 'suh wah ro', rancheros: 'ran chair ose', 'déjà': 'day zhah', Timoney: 'tim uh nee' };
const SHARED_VOICE = { stranger: 'slade', franny: 'guest', rachel: 'lenore', courier: 'man', pilot: 'cop', alert: 'comp' };
const OFFSCREEN = new Set(['phone', 'radio', 'intercom', 'echo']);

function* linesOf(ch) {
  for (const sc of ch.scenes) {
    const looks = { [sc.play.who]: sc.play.look };
    for (const c of sc.cast) looks[c.who] = c.look;
    const body = function* (b, kind) {
      for (const x of walk(b)) {
        if (x.c === 'enter') { const [w, l] = x.a[0].split('/'); looks[w] = l || w; }
        else if (x.t) yield { l: x, sc, kind, look: looks[x.w] };
      }
    };
    for (const st of sc.steps) {
      if (st.k === 'talk') yield* body(st.body, 'talk');
      if (st.k === 'explore') { yield* body(st.pre, 'talk'); yield* body(st.barks, 'bark'); for (const s of st.spots) yield* body(s.body, 'talk'); }
      if (st.k === 'game') { yield* body(st.cues, st.engine); yield* body(st.asks, st.engine); yield* body(st.bits.filter(b => b.line).map(b => b.line), st.engine); }
    }
  }
}

export function voiceLines() {
  const out = [], seen = new Map();
  for (const ch of [...compileAll(), compileSide()]) {
    const idx = voiceIndex(ch.n), file = rel(path.join(GAME, `assets/voice/ch${ch.n}.bin`));
    for (const { l, sc, kind, look } of linesOf(ch)) {
      const scene = `${ch.n}.${sc.id}`;
      if (seen.has(l.v)) { const o = seen.get(l.v); if (!o.also?.includes(scene) && o.scene !== scene) (o.also ||= []).push(scene); continue; }
      const [byteOffset, byteLength, duration] = idx[l.v];
      const away = ['run', 'map', 'sneak'].includes(kind);
      // How the line reaches the screen: 'face' (lips move), 'thought' (face in shot, lips still), 'screen' (on a TV), 'voice' (unseen).
      let shown = 'voice', on = look;
      if (ch.n && !away) {
        if (l.fx === 'tv') { if (CAST[l.w]) { shown = 'screen'; on = l.w === 'helena' ? 'helena5' : l.w; } }
        else if (look && !OFFSCREEN.has(l.fx)) shown = l.fx === 'inner' ? 'thought' : 'face';
      }
      const o = {
        id: l.v, file, offset: 0, duration, text: l.dir.say, speaker: l.w === 'n' ? 'narrator' : l.w,
        direction: l.dir.note ? `${l.m}: ${l.dir.note}` : l.m,
        byteOffset, byteLength, group: `ch${ch.n}`,
        tag: l.m, note: l.dir.note, name: SPEAKERS[l.w] || 'Narrator', voice: SHARED_VOICE[l.w] || l.w,
        ...(l.fx ? { fx: l.fx } : {}), shown, ...(shown === 'thought' ? { silent: true } : {}), ...(shown !== 'voice' ? { look: on } : {}), kind, scene, set: `${sc.set}:${sc.look}`,
      };
      seen.set(l.v, o); out.push(o);
    }
  }
  return out;
}

export const faceConfig = () => {
  for (const m of Object.keys(MOODS)) if (!MOOD_MAP[m]) throw new Error('unmapped mood ' + m);
  return { moods: MOOD_MAP, lexicon: LEXICON, replace: REPLACE };
};

if (isMain(import.meta.url)) {
  const all = voiceLines(), split = arg('split');
  if (split) {
    const dir = path.resolve(split); if (dir.startsWith(REPO + path.sep)) throw new Error('keep generated audio out of the repo');
    fs.mkdirSync(dir, { recursive: true }); const packs = {};
    for (const l of all) fs.writeFileSync(path.join(dir, `${l.id}.mp3`), (packs[l.file] ||= fs.readFileSync(path.join(REPO, l.file))).subarray(l.byteOffset, l.byteOffset + l.byteLength));
    console.log(`split ${all.length} clips into ${dir}`);
  } else {
    write('voices.jsonl', all.map(l => JSON.stringify(l)).join('\n') + '\n');
    write('face-config.json', faceConfig());
    const by = {}; for (const l of all) { const b = by[l.shown] ||= [0, 0]; b[0]++; b[1] += l.duration; }
    console.log(all.length, 'lines', Object.entries(by).map(([k, [n, s]]) => `${k} ${n} (${(s / 60).toFixed(1)} min)`).join(', '));
  }
}

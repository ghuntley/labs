// Plays chapters headless with the recorded line lengths and reports what would be heard:
// unvoiced or cut-off lines, unknown sounds, footsteps, music, ambience and reverb.
// node tests/shrek/audio/listen.mjs [chapter|realm|all] [--cues FILE]   --cues writes the cue list for offline mixing
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { autoplay } from '../../../games/shrek/engine/autoplay.js';
import { CHAPTERS } from '../../../games/shrek/engine/chapters.js';
import { createAudio } from '../../../games/shrek/audio/index.js';
import { TUNE } from '../../../games/shrek/audio/tune.js';
import { Steps, EMITTER_SOUNDS, waterSounds } from '../../../games/shrek/audio/world.js';
import { spaceFor } from '../../../games/shrek/audio/space.js';

const a = process.argv.slice(2), ci = a.indexOf('--cues'), sel = a.find((x, i) => !x.startsWith('--') && (ci < 0 || i !== ci + 1)) || 'all';
const DIR = resolve(import.meta.dirname, '../../../games/shrek/assets/audio');
const fetch = async p => { const b = readFileSync(resolve(DIR, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const count = (m, k) => m.set(k, (m.get(k) || 0) + 1), top = (m, n = 8) => [...m].sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => `${k}:${v}`).join(' ');
let bad = 0; const all = [];
for (const c of CHAPTERS.filter(c => sel === 'all' || c.id === sel || c.realm === sel)) {
  const A = createAudio({ capture: true, fetch }); await A.load(c.id); await A.load('barks');
  const sounds = new Map(), steps = new Map(), missing = new Set(), unvoiced = [], cut = [], music = [], spaces = new Set(), loops = new Set();
  let said = 0, barks = 0, n = 0, gen = -1, quiet = 0; const dt = 1 / 20;
  const S = new Steps(TUNE, (k, o) => { count(steps, o.surface && k.startsWith('step') && k !== 'step_heavy' ? o.surface : k); if (!A.locate('sound', k, o.surface)) missing.add(k); });
  const r = await autoplay(c.id, { dt, limit: 600, env: { voice: (ch, id) => A.length(ch, id), mouth: l => A.mouth(l) },
    before(g) { g.tap = e => {
      if (e.type === 'line') {
        const L = A.locate('line', e.line.id, e.chapter);
        if (!L || !A.length(e.chapter, e.line.id)) unvoiced.push(e.line.id); else if (e.line.bark) barks++; else said++;
        A.say(e.chapter, e.line);
      } else if (e.type === 'lineEnd') { if (e.line.t < e.line.dur - 0.3 && !e.line.bark) cut.push(`${e.line.id}(${(e.line.dur - e.line.t).toFixed(1)}s)`); }
      else if (e.type === 'sound') { count(sounds, e.name); if (!A.locate('sound', e.name, e.o?.surface)) missing.add(e.name); }
      else if (e.type === 'music') { if (music.at(-1) !== e.id) music.push(e.id); if (e.id !== 'none' && !A.locate('music', e.id)) missing.add('music:' + e.id); }
      else if (e.type === 'ambience') { if (e.id !== 'none' && !A.locate('ambience', e.id)) missing.add('amb:' + e.id); }
      if (ci >= 0 && /^(sound|line|lineEnd|music|energy|ambience)$/.test(e.type)) all.push({ ch: c.id, t: +g.clock.toFixed(3), type: e.type, id: e.name || e.id || e.line?.id, chapter: e.chapter, vol: e.o?.vol, rate: e.o?.rate, energy: e.energy ?? e.v });
    }; },
    each(g) {
      if (g.gen !== gen) { gen = g.gen; S.clear(); }
      S.update(dt, g, g.player?.pos || g.cam.pos);
      if (!g.musicId || g.musicId === 'none') quiet += dt;
      if (++n % 20) return;
      spaces.add(`${g.ambId}/${spaceFor(g.set, g.ambId, g.lightId).kind}`);
      for (const e of [...g.emitters.values(), ...waterSounds(g.world?.water, g.player?.pos || g.cam.pos)]) if (EMITTER_SOUNDS[e.name]) loops.add(e.name);
    } });
  bad += missing.size;
  console.log(`${c.id} ${r.state} ${r.time.toFixed(0)}s  voiced ${said} barks ${barks}  no music ${quiet.toFixed(0)}s`);
  console.log(`  music: ${music.join(' > ')}\n  space: ${[...spaces].join(' ')}${loops.size ? '  loops: ' + [...loops].join(' ') : ''}\n  steps: ${top(steps)}\n  sounds: ${top(sounds, 10)}`);
  if (unvoiced.length) console.log(`  UNVOICED ${unvoiced.length}: ${unvoiced.slice(0, 12).join(' ')}`);
  if (cut.length) console.log(`  cut short: ${cut.join(' ')}`);
  if (missing.size) console.log(`  MISSING: ${[...missing].join(' ')}`);
}
if (ci >= 0) writeFileSync(a[ci + 1], JSON.stringify(all));
process.exit(bad ? 1 : 0);

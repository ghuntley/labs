# Audio

Voices, layered score, sound effects and ambience. `index.js` exports `createAudio({ capture, assets })` with the interface the engine expects, and imports cleanly in node.

## Files

| File | Role |
| --- | --- |
| `index.js` | Buses, ducking, placement, voices, effects, loops, ambience |
| `tuning.js` | `MIX`: every gain, time and distance. `LIPS`: lip sync blending |
| `music.js` | Layered cues, intensity, beat sync |
| `space.js` | Reverb rooms and voice filters |
| `steps.js` | Automatic footsteps and body colouring |
| `world.js` | Emitter loops, vehicles, sound classes |
| `lips.js` | Mouth envelope, blended visemes and emphasis |
| `bank.js`, `opus.js` | Fetching and decoding (bundled libopus, so iOS Safari decodes the same samples) |
| `lines.js`, `cues.js`, `extra.js` | Generated tables |

Assets live in `assets/audio/{voice,music,sfx,amb}`. Builders and tests are in `tests/shrek-2/audio/`.

## Voices

Each chapter is one Ogg Opus stream plus a JSON lip track, fetched by `load(chapter)` and freed by `unload(chapter)`. `barks` stay resident.

- Filters: `mirror intercom magic memory muffled far`.
- Barks: `g.emitEvent('line', { chapter: 'barks', line })` or `V.audio.bark(id, actor)`. A bark is dropped while a story line plays and fades when one starts. Ids missing from a chapter fall back to `barks`.

### Lip sync

Tracks come from phonemes aligned to each recording (`tests/shrek-2/audio/voice/lips.sh`). Voiced lines carry:

- `line.visemes`: weights for `A E I O U M F L S C T R W`, each 0..1 and summing to at most 1; the rest is a neutral mouth. They already include coarticulation, anticipation and loudness. The object is reused every frame.
- `line.stress`: emphasis 0..1 now. `line.beats` lists every stressed syllable ahead of time as `[[seconds, strength], …]`.
- `line.words`: `[[seconds, word], …]`.
- `line.viseme`: one of `A E I O U M F` for simpler faces (`M` closed, `F` lip under teeth). `actor.mouth` is 0..1.

`L` is l, `S` s z t d n k g, `C` ch sh j, `T` th, `R` r and er, `W` w and qu. `lips.js` exports `VISEMES` and `LEGACY`. `V.audio.lips(line, t)` samples any moment of a line.

## Music

`g.music(id, { level, fade, vol, restart, sync, bpm, at })`. `level` and `g.intensity(v)` run 0..1; 0.5 is the normal mix. Layers change on the next bar. `g.music('none', { fade })` cuts to silence.

`TEMPO` in `extra.js` gives beats per minute per cue. `sync: true` starts on the downbeat at that instant; `bpm` stretches playback to another tempo. While a `rhythm` challenge runs, the music keeps to its beat. `V.audio.beat()` returns `{ id, t, bpm, beat }`.

After a brawl that raised intensity without naming a cue, the level returns to what it was.

## Effects

`g.sound(name, { at, vol, rate, surface, delay })`. `g.sound(name, { loop: true, key, at })` starts a loop and `g.sound(name, { stop: key })` ends it; loops also end with the scene.

Footsteps come from actor movement, surface and body size. `actor.data.silent = true` mutes them. `land`, `jump`, `grunt`, `hurt` and `ko` adapt to the actor given in `at`. Fire, water and other emitters sound on their own, and moving carriages rumble (`data.silent` opts a prop out). Extra ids are listed in `extra.js`.

## Ambience and reverb

`g.ambience(id, { fade, vol })`. Reverb follows the stage's ambience and `env.interior`. Override with `env.reverb`: `none outdoor forest street room cottage hall cathedral cave dungeon factory barn carriage magic`, a number 0..1, or `{ kind, wet }`.

## Offline mixing

`find(kind, id, chapter)` returns `{ url, start, dur }` or null. Kinds: `voice`/`line`, `bark`, `sound`/`sfx`, `music`, `ambience`. Music also carries `bpm`, `loop` and `layers: [{ url, gain }]`; in capture mode `url` becomes a mixed WAV once ready (`mixed: true`).

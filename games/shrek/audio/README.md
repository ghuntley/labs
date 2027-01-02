# Audio

Voices, layered score, ambience and sound effects on one Web Audio mixer. Scenes use the engine calls (`g.say`, `g.sound`, `g.music`, `g.energy`, `g.ambience`); `app/` drives the interface below.

## For scene authors

**Dialogue.** Every line in `realms/*/lines/` has a recording. Each recording carries a measured speech track for `engine/speech.js`, so `actor.line.speech` and `actor.line.lips` follow the real phonemes, stress, loudness and pitch. `actor.line.viseme` is one of `A E I O U M F L rest` and `actor.mouth` is 0..1. `actor.line.words` lists `[[seconds, word], ...]`. A line whose text changed after recording stays silent, with subtitles, until it is recorded again. `fx` (`muffled`, `echo`, `magic`, `crowd`) is baked into the recording. `key: true` asks for extra takes. Combat barks play a little under story dialogue and never over it.

**Songs.** `sung: true` lines carry their own accompaniment and push the score well down. Consecutive lines of one song keep time with each other. A song in the tempo of a running rhythm game or the playing cue (`party`, `folkdance`) starts on its beat.

| Song | Tempo |
| --- | --- |
| `duloc` `song.*` | 200 bpm in 3/4 (one bar every 0.9 s) |
| `merrymen` `song.*` | 120 bpm, as `folkdance` |
| `everafter` `song.*` | 120 bpm, as `party` |

**Music.** `g.music(id, { energy, fade, vol, restart, sync, bpm })`.
- `g.energy(0..1)`: 0.5 is the normal mix. Layered cues bring in their extra parts between 0.3 and 0.85, on the next bar. Below 0.3 the mix softens.
- `fade` sets the crossfade in seconds; `g.music('none', { fade: 0.1 })` cuts out. A cue left less than 20 s ago resumes where it was unless `restart` is set.
- `sync: true` lands a downbeat 1.5 s later, where `g.games.rhythm` puts its first note. `g.games.rhythm({ music, bpm: TEMPO[music] })` does this for you. `TEMPO` and `METER` in `cues.js` are pure data, safe in simulation code.

**Sounds.** `g.sound(name, { at | pos | actor, vol, rate, surface, delay, variant })`.
- Loops: `g.sound(name, { loop: true, key, at })` and `g.sound(name, { stop: key, fade })`. They end with the scene. Besides any effect, the seamless loops are `loop_fire loop_torch loop_falls loop_fountain loop_rain loop_flies loop_roarfire loop_lava loop_steam loop_bubbles loop_drips loop_magic`.
- Footsteps, landings of other characters and Dragon's wingbeats are automatic, from movement, body and `actor.surface` or water. `actor.data.silent = true` mutes one actor. An explicit `step`, `step_run`, `step_heavy` or `hoof` takes over for a second.
- Emitters (`fire campfire hearth torch waterfall_mist fountain ale_gush rain flies gnats dragon_fire lava_spatter steam magic_swirl bubbles drips`), streams, waterfalls and lava make sound by themselves. `quiet: true` on the emitter or water silences it.

**Reverb.** Chosen from the ambience, the light and `env.interior`. Override with `env.reverb`: `none outdoor forest canyon street room cottage hall cathedral cave dungeon barn arena magic`, a number 0..1, or `{ kind, wet }`.

## Interface

`createAudio({ capture, assets })` in `index.js`.

| Call | Does |
| --- | --- |
| `attach(ctx, out)` | Builds the mixer on an AudioContext. |
| `volumes({ master, music, sfx, voice })` | Bus levels 0..1. |
| `load(chapter)`, `unload(chapter)` | Fetches or frees a chapter's voice pack. `barks` stays. |
| `length(chapter, id)` | Seconds of a recorded line, or 0. |
| `say(chapter, line)`, `hush(line?)` | Starts or ends a line. `hush()` ends all lines and loops. |
| `mouth(line)` | Mouth opening now; also writes `line.viseme` and `line.heard`, the playback time in seconds. |
| `speech(line)` | The measured track `{ dur, segs, words, beats, phrases, fps, loud, pitch }`, or null. `segs` use ARPAbet phonemes. The same object comes back for the same line. Pass `{ id, chapter, text }` to read a line that isn't playing. |
| `sound(name, o)`, `music(id, o)`, `energy(v)`, `ambience(id)` | As above. |
| `update(dt, { pos, fwd }, { speed, g })` | Once a frame. |
| `pause(on)`, `stopAll()` | Holds speech and muffles music; clears everything. |
| `locate(kind, id, chapter)` | For offline mixing: `{ url, start, dur, offset, bytes, loop, bpm, layer }`. `kind` is `line`, `music`, `ambience` or `sound`. `start` is seconds into the whole file; `offset` and `bytes` cut out that clip as a standalone MP3. For a footstep, `chapter` may name the surface. |
| `tune`, `debug()` | Live tuning values and mixer state. |

With `capture`, nothing plays but lengths, lips, speech tracks and `locate` work.

## Inside

- `tune.js`: every level, time and limit, and an `on` switch per behaviour.
- `index.js`: buses (voice, music, effects, ambience, interface), ducking, voice limits, caches.
- `pack.js`: pack format, speech tracks, panning, layer mix. `space.js`: reverb. `world.js`: footsteps and emitters. `bank.js`: how each effect behaves.
- Phones decode at a lower rate and keep fewer sounds and cues in memory.

Assets live in `assets/audio/`: `voice/<chapter>.mp3`, `sfx.mp3`, `amb.mp3` and `music/<cue>.mp3` with `<cue>.hi.mp3` for the intensity layer. A pack is MP3 clips end to end followed by a JSON index, its length and the tag `SHRK`.

## Score

| Cue | BPM | Layer | Feel |
| --- | --- | --- | --- |
| `title` | 96 |  | Main theme, warm orchestra with a wink |
| `fairytale` | 84 |  | Storybook waltz, harp and celesta |
| `romp` | 124 | yes | Rowdy pop-rock for Shrek's morning |
| `mischief` | 112 | yes | Plucky, sly comedy |
| `swamp` | 88 |  | Lazy, muddy blues-folk |
| `sneaky` | 100 | yes | Tiptoe pizzicato and bassoon |
| `chase` | 152 | yes | Frantic comic pursuit |
| `whimsy` | 132 |  | Bustling fairy-tale creatures |
| `villain` | 92 | yes | Pompous, sinister march for Farquaad |
| `gameshow` | 128 |  | Cheesy brassy TV theme |
| `duloc` | 120 |  | Clockwork music-box waltz in 3/4 |
| `fanfare` | 112 |  | Royal brass |
| `brawl` | 140 | yes | Wrestling-arena rock and brass |
| `travel` | 108 | yes | Sunny acoustic road trip |
| `dread` | 60 |  | Low, ominous |
| `peril` | 132 | yes | Urgent danger |
| `dragon_theme` | 76 | yes | Huge, smoky, a little sultry |
| `escape` | 156 | yes | Full orchestral flight from the keep |
| `romance_comic` | 138 |  | Overblown tango-ish swoon |
| `tender` | 72 |  | Gentle love theme |
| `stars` | 66 |  | Hushed wonder under the night sky |
| `morning` | 96 |  | Birdsong flutes and strings |
| `folkdance` | 120 | yes | Accordion and fiddle jig (each beat is a dotted crotchet) |
| `kungfu` | 136 | yes | Martial-arts pastiche |
| `courtship` | 104 | yes | Breezy folk-pop falling in love |
| `longing` | 70 |  | Wistful |
| `sorrow` | 60 |  | Sparse and sad |
| `resolve` | 84 | yes | Gathering courage |
| `flight` | 120 | yes | Soaring on dragonback |
| `wedding` | 80 |  | Stately organ and choir |
| `suspense` | 90 | yes | Ticking tension |
| `triumph` | 116 |  | Victorious |
| `party` | 120 | yes | Soul-pop celebration |
| `lullaby` | 72 |  | Music box |

## Rebuilding

The tools are in `tests/shrek/audio/`; see its `README.md`. `node --test tests/shrek/audio/audio.test.mjs` checks the module and its packs, and `node tests/shrek/audio/browser.mjs` drives the mixer in Chrome.

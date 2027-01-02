# Audio

Web Audio mixer for voiced dialogue, a layered score, ambience and effects. `app/view.js` forwards simulation events here, so chapters normally only call `g.say`, `g.sfx`, `g.music`, `g.intensity` and `g.ambience`.

Voices: Built with Fish Audio.

## Runtime

`createAudio({capture, assets})` returns the object below. The module imports in node and every method is safe before `attach`.

| Method | Notes |
| --- | --- |
| `attach(ctx, out)` | Builds the graph. Music, ambience and dialogue requested earlier start now. |
| `setVolumes({master, music, sfx, voice})` | Each 0..1. |
| `loadChapter(id)` / `unloadChapter(id)` | Fetches that chapter's compressed voice pack plus `barks`, which stays resident. Waits at most 12 s. |
| `voiceDur(ch, id)` | Seconds, or 0 when the line has no recording. |
| `say(ch, line)` / `stopVoice(line)` | `line.radio` routes through a telephone filter. |
| `mouth(line)` | Openness 0..1 from the recorded envelope, or `null` when unvoiced. Also writes `line.viseme`. |
| `viseme(line)` | `A E I O U M F` or `sil`. |
| `bark(line)` | Combat chatter on its own channel, placed at `line.actorRef` or `line.pos`. `say('barks', line)` does the same. |
| `sfx(name, o)` | See below. |
| `music(id, {level, fade, vol, offset})` | Crossfades. Repeating the current id only updates the level. |
| `intensity(0..1)` | Fades the upper layer of a layered cue in on the next half bar. |
| `ambience(id, {fade, vol})` | Crossfades the bed. |
| `reverb(r)` | Override the room until `reverb(null)`. |
| `update(dt, {pos, fwd}, {scale})` | Listener, slow motion, footsteps. Music streaming and ducking run on their own clock, so the title screen needs no `update`. |
| `pause(on)` / `stopAll()` | Pausing holds the current line and resumes it in place. |
| `locate(kind, id, ch)` / `mixdown(cues, length)` | Offline mixing for trailers. |
| `state` | Snapshot for debugging: what is playing, decoder in use, decoded memory, missing names. |
| `dispose()` | Releases everything. |

## Effects

`g.sfx(name, {pos | at, vol, rate, delay, variant, surface, who})`.

- `step`, `step_run` and `land` pick a variant from `surface` (any SURFACES or MATERIALS id), the ground under `pos`, or the set floor.
- `impact` picks `impact_*` from `surface`. `grunt` and `hurt` follow the speaker's voice from `who`, the actor at `pos`, or the hero when unplaced.
- `{loop: true, id}` starts a loop. Call again with the same `id` to move it or change `vol` and `rate`, and `{stop: true, id}` to end it. Loops end with their beat.
- Extra names: `lightning_rifle`, `bullets_drop`, `radio_click`, `impact`, and the loops `loop_fire loop_steam loop_rain loop_electric loop_water loop_wind loop_flies`.
- `phone_pickup` silences ringing. `minigun` is a short burst meant to be fired once every four rounds.
- `typing` and `breath` may be fired on every tap of a set piece; the copy already playing carries on.

Handled automatically: footsteps for walking actors (from `V.anim.onStep` when present), `slow_in` and `slow_out` on sustained slow motion, `bullet_slow` for rounds passing the hero in slow motion, looping beds on the nearest fire, steam, rain, arc and waterfall emitters, `bullets_drop` when stopped rounds land, and scattered spot sounds over ambience. Each can be switched off in `tuning.js`.

## Music

Most cues have two synchronised layers. The base always plays and the upper layer fades in as intensity rises. Each cue has its own range, fitted to how scenes use it: quiet cues such as `mystery` open up between 0.15 and 0.55, `chase` between 0.45 and 0.9. `action`, `action_big` and `lobby` are single full-strength layers; in the other single-layer cues intensity moves the level by up to 4 dB. A fight without its own cue raises the intensity while foes are alive.

Music, ambience and effects duck under dialogue. A gentle compressor on the effects bus holds busy fights together, and a limiter guards the output.

## Reverb

Chosen from the ambience, look and set bounds. Set `env.reverb` on a set to override it with a preset, a 0..1 amount or `{preset, wet}`.
Presets: `dry small room office wood corridor hall tile tunnel metal cabin outdoor open cave shaft void`. Common aliases such as `street`, `alley`, `car`, `sewer`, `ship` and `elevator` work too.

## Devices and memory

- Every file is Ogg Opus, decoded by a bundled libopus build (`assets/audio/opus.wasm`) on every browser. Output is identical on iOS Safari, Android and desktop and does not depend on the browser's Ogg support. If WebAssembly is unavailable, the browser's decoder is used, with the packets moved into a CAF container for older Safari.
- Files stay compressed in memory. Lines and effects decode on demand into small caches, and the next few lines decode ahead. Music and ambience stream a few seconds ahead of the playhead. Phones and tablets get smaller caches (`memMobile` in `tuning.js`), about 20 MB of decoded audio at most.
- `games/audio-session.js` creates and unlocks the context. After an interruption the runtime retries resuming, drops one-shots fired meanwhile, and rejoins the current line where its subtitles are.

## Trailers

With `capture: true` nothing is decoded. `locate('voice', id, chapter)`, `locate('sfx', name)`, `locate('music', id, level)` and `locate('ambience', id)` return `{url, path, start, dur, gain}` in seconds, with `layers` for music. `await mixdown(cues, length)` turns the list from `__TRAILER__.cues()` into clips `{t, kind, id, url, path, start, dur, gain, rate, loop, fade}`, where `loop` is the loop length.

## Files

- `index.js` runtime, `stream.js` gapless streaming, `codec.js` Ogg Opus decoding, `tuning.js` mix values, `catalog.js` per-sound rules, `space.js` reverb and surfaces, `bank.js` generated index.
- `assets/audio/voice/<chapter>.ogg` and `.json`: `{hz, lines: {id: [start, dur, envelope, visemes]}}`. The envelope is one base-32 digit per 1/30 s and visemes run at half that rate.
- `assets/audio/music/<cue>.ogg` holds a cue's layers end to end. `assets/audio/sfx/sfx.ogg` holds every effect.

## Rebuilding

Scripts live in `tests/the-matrix/audio/`. Everything is built under `$MXA_WORK` (default `/tmp/a`). They need `ffmpeg` with libopus.

```
# voices: export lines, render on any number of machines, pick and pack
node tests/the-matrix/tools/lines.mjs /tmp/lines
bash tests/the-matrix/audio/voice/setup.sh
cd tests/the-matrix/audio/voice
python director.py schedule --lines /tmp/lines --queue Q     # one good take per line, key chapters first
bash setup.sh run Q NAME &                                   # one per machine; touch Q/STOP to end them
python retake.py --lines /tmp/lines --queue Q                # extra takes for key and weak lines, then stops the workers
python choose.py --lines /tmp/lines --queue Q && python pack.py --lines /tmp/lines --budget 29.5

# score, effects, ambience
cd ../sound
python sources.py && python score.py && python sfx.py && python amb.py && python credits.py
python bank.py                                               # encodes and writes bank.js; `--only none` just reindexes voices
bash opus-wasm.sh                                            # the decoder
```

Lines are keyed by a hash of speaker, text and direction, so editing a line re-renders only that line. `voice/notes.py` holds hand-written direction for key lines. `voice/voices/` keeps each character's reference clip, which every rebuild needs to keep the same voices.

`choose.py` scores takes on word accuracy, speaker similarity, predicted naturalness, pitch, pace and fit to the intended feeling. `hear.py` has Whisper check the transcript of every leading take; when the recognisers disagree, a third hearing decides. A lost negation, a wrong name, a disputed word in a short line or a clipped ending rules a take out. To force a take, map `"chapter/id"` to `["phase", index]` in `voice/picks.json`, or to `"keep"` to protect the shipped take.

`voice/polish.py` runs a timed follow-up round on an existing queue. `polish.py hold` records the shipped takes in `held.json`, and `polish.py run --minutes 90` queues batches for the weakest lines first, with reworded direction from `again.py`. A new take replaces a shipped one only when it is clearly better and still plays through uncut in its chapter (`fits.mjs`).

## Tests

```
node --test tests/the-matrix/audio/*.test.mjs                 # runtime behaviour and shipped assets
MXA_STRICT=1 node --test tests/the-matrix/audio/assets.test.mjs   # also fail on any unvoiced line
node tests/the-matrix/audio/browser.mjs [--webkit] [--phone] [--ch trace]
node tests/the-matrix/audio/replay.mjs lobby --from 30 --sec 30 --stems   # render a stretch of play to WAV
(cd tests/the-matrix/audio/voice && python -m unittest test_queue test_choose)   # render queue and take selection
```
